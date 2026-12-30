/** The lanes, turns and crossings of the street map as the simulation sees them, and which turns touch which. */
import { must } from '../../../core/must.ts'
import { atOnce, type Steps } from '../plan/pace.ts'
import type { DriveLane, Junction, StreetMap, WalkLink } from '../streets/streetmap.ts'
import { clamp, hash, Heap, type Point, point, Track } from './geom.ts'

/** A stretch of one turn that another turn touches: [a0, a1] on mine, [b0, b1] on the other. */
interface Zone {
  other: number
  a0: number
  a1: number
  b0: number
  b1: number
  /** Both go the same way here, so one can follow the other. Then `a = b + shift`. */
  along: boolean
  shift: number
}
interface Crossing {
  walk: number
  from: number
  to: number
  /** Where on the walk link this lane passes. */ at: number
  /** Not a crossing at all: the pavement runs over this bit of road, as at a drive. Whoever walks goes first. */ soft?:
    boolean | undefined
}
/** Bars in the way, while a bridge is open. */
export interface Gate {
  shut: boolean
}
interface Gated {
  from: number
  to: number
  gate: Gate
}
export interface LaneX {
  gates?: Array<Gated> | undefined
  id: number
  lane: DriveLane
  t: Track
  /** The fastest one can be going at each step of the track and still make the bends ahead on it. */
  env: Float32Array
  turn: boolean
  junction: Junction | null
  stopAt: number
  next: Array<number>
  prev: Array<number>
  crossings: Array<Crossing>
  /** Same, for a long vehicle too. */
  zones: [Array<Zone>, Array<Zone>]
  /** Turns only: lanes I give way to. */
  yields: Array<number>
  shut: boolean
  ok: boolean
  /** Sheep stand here. Until they are done, so does everybody else. */
  herd?: { from: number; to: number } | null
}
export interface WalkX {
  gates?: Array<Gated> | undefined
  id: number
  link: WalkLink
  t: Track
  shut: boolean
  /** How much slower than on the flat. */
  slow: number
  signals: boolean
  /** Lanes under a crossing, and where on it they pass. */
  over: Array<{ lane: number; from: number; to: number; at: number }>
}
export interface Tree {
  dist: Float32Array
  via: Int32Array
  link: number
  s: number
}

/** Comfortable sideways pull in a bend, and braking, in m/s2. */
const SIDE = 2.1
const BRAKE = 2

const p_: Point = point()
const o_: Point = point()

/** Everything that can be worked out about the streets before anybody moves. */
export class Net {
  map: StreetMap
  M: number
  lanes!: Array<LaneX>
  walks!: Array<WalkX>
  /** Links at each walk node, by index. */
  at!: Array<Array<number>>
  nodeOf!: Map<number, number>
  notes: Array<string> = []
  /** The part of the walk network everybody can reach. */
  town!: Uint8Array
  private readonly trees = new Map<string, Tree>()
  private readonly drives = new Map<string, Float32Array>()
  /** `later`: laid with `lay`, a bit at a time. */
  constructor(map: StreetMap, later = false) {
    this.map = map
    this.M = map.metre
    if (!later) {
      atOnce(this.lay())
    }
  }
  *lay(): Steps {
    const { map } = this
    this.lanes = []
    for (const lane of map.lanes) {
      yield
      const t = new Track(lane.path)
      this.lanes.push({
        id: lane.id,
        lane,
        t,
        env: this.envelope(t, lane.speed),
        turn: lane.kind === 'turn',
        junction: lane.junction >= 0 ? map.junctions[lane.junction]! : null,
        stopAt: Math.min(lane.stopAt !== 0 ? lane.stopAt : t.length, t.length),
        next: lane.next,
        prev: lane.prev,
        crossings: [],
        zones: [[], []],
        yields: lane.conflicts.filter((c) => c.yields).map((c) => c.lane),
        shut: false,
        ok: true,
      })
    }
    this.walks = []
    for (const link of map.walks) {
      yield
      this.walks.push({
        id: link.id,
        link,
        t: new Track(link.path),
        shut: false,
        slow: link.kind === 'stairs' ? 1.7 : link.kind === 'lift' ? 1 : 1,
        signals:
          link.kind === 'crossing' &&
          link.junction >= 0 &&
          map.junctions[link.junction]?.control === 'signals' &&
          map.junctions[link.junction]!.phases.some((p) => p.walks.includes(link.id)),
        over: [],
      })
    }
    yield
    for (const l of this.lanes) {
      for (const c of l.lane.crossings) {
        yield
        const w = this.walks[c.walk]
        if (!w) {
          continue
        }
        l.t.at((c.from + c.to) / 2, p_)
        const at = w.t.nearest(p_.x, p_.y).s
        l.crossings.push({ ...c, at })
        w.over.push({ lane: l.id, from: c.from, to: c.to, at })
      }
    }
    yield* this.overlaps()
    for (const l of this.lanes) {
      l.crossings.sort((a, b) => a.from - b.from)
    }
    for (const j of map.junctions) {
      this.regroup(j)
      yield
      this.meet(j)
      yield
    }
    this.nodeOf = new Map(map.walkNodes.map((n, i) => [n.id, i]))
    this.at = map.walkNodes.map((n) => n.links)
    yield
    this.town = this.biggest()
    yield
    this.whole()
  }

  /** Pavements that run across a lane where nobody drew a crossing, such as round the end of a dead end. */
  private *overlaps(): Steps {
    const { M } = this
    const cell = 1
    const grid = new Map<number, Array<number>>()
    const key = (x: number, y: number) => Math.floor(x / cell) * 65536 + Math.floor(y / cell)
    const deep = new Set(this.map.roads?.filter((r) => r.tunnel).map((r) => r.id))
    for (const l of this.lanes) {
      if (!deep.has(l.lane.road)) {
        for (let i = 0; i <= l.t.n; i += 3) {
          const k = key(l.t.p[i * 3]!, l.t.p[i * 3 + 1]!)
          const q = grid.get(k)
          if (!q) {
            grid.set(k, [l.id])
          } else if (q[q.length - 1] !== l.id) {
            q.push(l.id)
          }
        }
      }
    }
    for (const w of this.walks) {
      yield
      if (w.link.kind === 'crossing' || w.link.kind === 'lift' || w.link.kind === 'stairs' || w.link.tunnel) {
        continue
      }
      const runs = new Map<number, { from: number; to: number; d: number; at: number; s: number }>()
      const close = (id: number) => {
        const r = must(runs.get(id))
        runs.delete(id)
        this.lanes[id]!.crossings.push({
          walk: w.id,
          from: Math.max(0, r.from - 0.2),
          to: r.to + 0.2,
          at: r.at,
          soft: true,
        })
      }
      for (let s = 0; s <= w.t.length; s += 0.12) {
        w.t.at(s, p_)
        const seen = new Set<number>()
        for (const dx of [-1, 0, 1]) {
          for (const dy of [-1, 0, 1]) {
            for (const id of grid.get(key(p_.x + dx * cell, p_.y + dy * cell)) ?? []) {
              if (seen.has(id)) {
                continue
              }
              seen.add(id)
              const l = this.lanes[id]!
              const q = l.t.nearest(p_.x, p_.y, p_.z)
              if (q.d > (l.lane.width !== 0 ? l.lane.width : 3 * M) / 2 - 0.1) {
                continue
              }
              let r = runs.get(id)
              if (r && (s - r.s > 0.4 || q.s < r.from - 0.5 || q.s > r.to + 0.5)) {
                close(id)
                r = undefined
              }
              if (!r) {
                runs.set(id, { from: q.s, to: q.s, d: q.d, at: s, s })
              } else {
                r.s = s
                r.from = Math.min(r.from, q.s)
                r.to = Math.max(r.to, q.s)
                if (q.d < r.d) {
                  r.d = q.d
                  r.at = s
                }
              }
            }
          }
        }
      }
      for (const id of Array.from(runs.keys())) {
        close(id)
      }
    }
  }
  /** Lanes from which the rest of the town can be reached, and back again. */
  private whole() {
    const n = this.lanes.length
    const reach = (from: number, back: boolean) => {
      const on = new Uint8Array(n)
      const todo = [from]
      on[from] = 1
      while (todo.length !== 0) {
        for (const q of back ? this.lanes[must(todo.pop())]!.prev : this.lanes[must(todo.pop())]!.next) {
          if ((on[q] ?? 0) === 0) {
            on[q] = 1
            todo.push(q)
          }
        }
      }
      return on
    }
    const done = new Uint8Array(n)
    this.parts = []
    for (const l of this.lanes) {
      if ((done[l.id] ?? 0) !== 0) {
        continue
      }
      const [a, b] = [reach(l.id, false), reach(l.id, true)]
      const ids: Array<number> = []
      for (let i = 0; i < n; i++) {
        if ((a[i] ?? 0) !== 0 && (b[i] ?? 0) !== 0 && (done[i] ?? 0) === 0) {
          done[i] = 1
          ids.push(i)
        }
      }
      done[l.id] = 1
      this.parts.push(ids)
    }
    this.parts.sort((a, b) => b.length - a.length)
    const main = new Set(this.parts[0] ?? [])
    for (const l of this.lanes) {
      l.ok = main.has(l.id)
    }
  }
  /** Lanes that hang together, biggest lot first. */
  parts: Array<Array<number>> = []

  private biggest() {
    const { map } = this
    const seen = new Int32Array(map.walkNodes.length).fill(-1)
    let [best, most] = [-1, 0]
    let k = 0
    for (let i = 0; i < seen.length; i++) {
      if (seen[i]! >= 0) {
        continue
      }
      const todo = [i]
      seen[i] = k
      let n = 0
      while (todo.length !== 0) {
        const q = must(todo.pop())
        n++
        for (const l of this.at[q]!) {
          const w = map.walks[l]!
          for (const e of [w.a, w.b]) {
            const m = must(this.nodeOf.get(e))
            if (seen[m]! < 0) {
              seen[m] = k
              todo.push(m)
            }
          }
        }
      }
      if (n > most) {
        most = n
        best = k
      }
      k++
    }
    return Uint8Array.from(seen, (q) => (q === best ? 1 : 0))
  }

  /** Bend by bend, how fast it can be driven. */
  private envelope(t: Track, top: number) {
    const { M } = this
    const n = t.n
    const env = new Float32Array(n + 1)
    const k = Math.max(1, Math.round((1.4 * M) / t.ds))
    for (let i = 0; i <= n; i++) {
      const [a, b] = [Math.max(0, i - k), Math.min(n, i + k)]
      t.at(a * t.ds, p_)
      t.at(b * t.ds, o_)
      const turn = Math.abs(Math.atan2(p_.dx * o_.dy - p_.dy * o_.dx, p_.dx * o_.dx + p_.dy * o_.dy))
      const bend = turn / Math.max(t.ds, (b - a) * t.ds)
      env[i] = Math.min(top, Math.max(1.2 * M, bend > 1e-3 ? Math.sqrt((SIDE * M) / bend) : Infinity))
    }
    for (let i = n - 1; i >= 0; i--) {
      env[i] = Math.min(env[i]!, Math.sqrt(env[i + 1]! ** 2 + 2 * BRAKE * M * 0.8 * t.ds))
    }
    return env
  }

  /** Lights for streets with one lane each way: those opposite one another go together, and whoever turns left waits for a gap. Fewer turns of the lights, so less standing about. */
  private regroup(j: Junction) {
    if (j.control !== 'signals' || j.phases.length === 0) {
      return
    }
    const into = [...new Set(j.turns.flatMap((t) => this.lanes[t]!.prev))]
    if (!into.some((l) => j.phases.filter((p) => p.turns.some((t) => this.lanes[t]!.prev.includes(l))).length > 1)) {
      return
    }
    const way = (l: number) => {
      const { t } = this.lanes[l]!
      t.at(t.length, p_)
      return Math.atan2(p_.dy, p_.dx)
    }
    const left = into.map((l) => ({ l, h: way(l) }))
    const phases: Junction['phases'] = []
    while (left.length !== 0) {
      const a = must(left.shift())
      let k = -1
      let top = 0.6
      left.forEach((b, i) => {
        const d = Math.abs(Math.PI - Math.abs(Math.atan2(Math.sin(a.h - b.h), Math.cos(a.h - b.h))))
        if (d < top) {
          top = d
          k = i
        }
      })
      const both = k >= 0 ? [a.l, left.splice(k, 1)[0]!.l] : [a.l]
      phases.push({
        turns: j.turns.filter((t) => this.lanes[t]!.prev.some((l) => both.includes(l))),
        walks: [],
        seconds: both.length > 1 ? 9 : 6,
      })
      for (const l of both) {
        for (const t of j.turns) {
          if (this.lanes[t]!.prev.includes(l) && this.lanes[t]!.lane.turn === 'left') {
            this.lanes[t]!.yields = j.turns.filter(
              (o) =>
                both.some((q) => q !== l && this.lanes[o]!.prev.includes(q)) && this.lanes[o]!.lane.turn !== 'left',
            )
          }
        }
      }
    }
    const walks = [
      ...new Set([
        ...j.phases.flatMap((p) => p.walks),
        ...this.map.walks.filter((w) => w.kind === 'crossing' && w.junction === j.id).map((w) => w.id),
      ]),
    ]
    if (walks.length !== 0) {
      phases.push({ turns: [], walks, seconds: 5 })
    }
    j.phases = phases
    // Everything else about the lights is settled by the phases.
    for (const p of phases) {
      for (const t of p.turns) {
        if (this.lanes[t]!.lane.turn !== 'left') {
          this.lanes[t]!.yields = []
        }
      }
    }
  }
  /** Where the turns of a junction touch each other. */
  private meet(j: Junction) {
    const turns = j.turns.flatMap((t) => {
      const l = this.lanes[t]
      return l ? [l] : []
    })
    for (const long of [0, 1]) {
      const W = (long !== 0 ? 3.9 : 2.5) * this.M
      for (const a of turns) {
        for (const b of turns) {
          if (a === b) {
            continue
          }
          const [A, B] = [a.t, b.t]
          /** The stretch being followed, if there is one: in a list, as it is set and cleared in other functions. */
          const live: Array<{ a0: number; a1: number; b0: number; b1: number; dot: number; n: number }> = []
          const close = () => {
            const run = live.pop()
            if (run === undefined) {
              return
            }
            const start = run.a0 < 0.05 && run.b0 < 0.05 && a.prev.some((q) => b.prev.includes(q))
            const end = run.a1 > A.length - 0.1 && run.b1 > B.length - 0.1 && a.next.some((q) => b.next.includes(q))
            const along = start || end || run.dot / run.n > 0.5
            a.zones[long]!.push({
              other: b.id,
              a0: run.a0,
              a1: run.a1,
              b0: run.b0,
              b1: run.b1,
              along,
              shift: end && !start ? A.length - B.length : run.a0 - run.b0,
            })
          }
          const step = Math.max(1, Math.round(0.1 / A.ds))
          for (let i = 0; i <= A.n + step - 1; i += step) {
            const s = Math.min(A.n, i) * A.ds
            A.at(s, p_)
            let [best, bs] = [Infinity, 0]
            let [lo, hi] = [Infinity, -Infinity]
            for (let k = 0; k <= B.n; k++) {
              const d = Math.hypot(B.p[k * 3]! - p_.x, B.p[k * 3 + 1]! - p_.y)
              if (d < best) {
                best = d
                bs = k * B.ds
              }
              if (d < W) {
                lo = Math.min(lo, k * B.ds)
                hi = Math.max(hi, k * B.ds)
              }
            }
            if (best >= W) {
              close()
              continue
            }
            B.at(bs, o_)
            const dot = p_.dx * o_.dx + p_.dy * o_.dy
            const same = dot > 0.5
            const run = (live[0] ??= { a0: s, a1: s, b0: same ? bs : lo, b1: same ? bs : hi, dot: 0, n: 0 })
            run.a1 = s
            run.b0 = Math.min(run.b0, same ? bs : lo)
            run.b1 = Math.max(run.b1, same ? bs : hi)
            run.dot += dot
            run.n++
          }
          close()
        }
      }
    }
  }

  // -------------------------------------------------------------- on foot

  /** The time to walk from every corner to one place, and the way. In units of distance on the flat. */
  tree(link: number, s: number): Tree {
    const key = `${link}:${Math.round(s * 4)}`
    const old = this.trees.get(key)
    if (old) {
      return old
    }
    const { map, walks, at, nodeOf } = this
    const dist = new Float32Array(map.walkNodes.length).fill(Infinity)
    const via = new Int32Array(map.walkNodes.length).fill(-1)
    const heap = new Heap()
    const w = walks[link]!
    const [a, b] = [must(nodeOf.get(w.link.a)), must(nodeOf.get(w.link.b))]
    dist[a] = s
    dist[b] = w.t.length - s
    heap.push(dist[a], a)
    heap.push(dist[b], b)
    for (let i = heap.pop(); i >= 0; i = heap.pop()) {
      if (heap.key > dist[i]! + 1e-3) {
        continue
      }
      for (const l of at[i]!) {
        const q = walks[l]!
        if (q.shut) {
          continue
        }
        const e = must(nodeOf.get(q.link.a)) === i ? must(nodeOf.get(q.link.b)) : must(nodeOf.get(q.link.a))
        const d =
          dist[i]! +
          q.t.length * q.slow +
          (q.link.kind === 'crossing' ? (q.signals ? 4 : 0.9) : q.link.kind === 'lift' ? 2.5 : 0)
        if (d < dist[e]!) {
          dist[e] = d
          via[e] = l
          heap.push(d, e)
        }
      }
    }
    const t = { dist, via, link, s }
    if (this.trees.size > 1400) {
      this.trees.clear()
    }
    this.trees.set(key, t)
    return t
  }
  /** How far on foot. Infinity when there is no way. */
  far(link: number, s: number, to: Tree) {
    if (link < 0) {
      return Infinity
    }
    const w = this.walks[link]!
    const [a, b] = [must(this.nodeOf.get(w.link.a)), must(this.nodeOf.get(w.link.b))]
    const d = Math.min(to.dist[a]! + s, to.dist[b]! + w.t.length - s)
    return link === to.link ? Math.min(d, Math.abs(s - to.s)) : d
  }
  /** The way on foot, as stretches of links. */
  way(link: number, s: number, to: Tree): Array<{ link: number; from: number; to: number }> | null {
    const out: Array<{ link: number; from: number; to: number }> = []
    const w = this.walks[link]!
    const [a, b] = [must(this.nodeOf.get(w.link.a)), must(this.nodeOf.get(w.link.b))]
    const [da, db] = [to.dist[a]! + s, to.dist[b]! + w.t.length - s]
    if (link === to.link && Math.abs(s - to.s) <= Math.min(da, db) + 1e-3) {
      return [{ link, from: s, to: to.s }]
    }
    let i = da < db ? a : b
    if (!Number.isFinite(Math.min(da, db))) {
      return null
    }
    out.push({ link, from: s, to: i === a ? 0 : w.t.length })
    for (let n = 0; n < 4000; n++) {
      const l = to.via[i]!
      if (l < 0) {
        break
      }
      const q = this.walks[l]!
      const back = must(this.nodeOf.get(q.link.b)) === i
      out.push({ link: l, from: back ? q.t.length : 0, to: back ? 0 : q.t.length })
      i = must(this.nodeOf.get(back ? q.link.a : q.link.b))
    }
    const last = this.walks[to.link]!
    out.push({ link: to.link, from: must(this.nodeOf.get(last.link.a)) === i ? 0 : last.t.length, to: to.s })
    return out
  }
  shutChanged() {
    this.trees.clear()
    this.drives.clear()
  }

  // -------------------------------------------------------------- on wheels

  /** Seconds from the start of every lane to a place on one, on empty streets. */
  drive(lane: number, s: number, long = false): Float32Array {
    const key = `${lane}:${Math.round(s)}${long ? 'L' : ''}`
    const old = this.drives.get(key)
    if (old) {
      return old
    }
    const cost = new Float32Array(this.lanes.length).fill(Infinity)
    const heap = new Heap()
    const top = this.lanes[lane]!
    cost[lane] = s / top.lane.speed
    heap.push(cost[lane], lane)
    for (let i = heap.pop(); i >= 0; i = heap.pop()) {
      if (heap.key > cost[i]! + 1e-3) {
        continue
      }
      for (const p of this.lanes[i]!.prev) {
        const q = this.lanes[p]!
        if (q.shut) {
          continue
        }
        const d = cost[i]! + this.seconds(q, long)
        if (d < cost[p]!) {
          cost[p] = d
          heap.push(d, p)
        }
      }
    }
    if (this.drives.size > 3000) {
      this.drives.clear()
    }
    this.drives.set(key, cost)
    return cost
  }
  /** Seconds by road from one spot to another. What is behind you on your own street is all the way round. */
  between(a: number, as: number, b: number, bs: number, long = false): number {
    const to = this.drive(b, bs, long)
    const A = this.lanes[a]!
    if (a !== b || bs >= as) {
      return to[a]! - as / A.lane.speed
    }
    return (A.t.length - as) / A.lane.speed + Math.min(Infinity, ...A.next.map((n) => to[n]!))
  }
  /** Turning circles are too tight for anything `long`: only when there is no other way. */
  private seconds(l: LaneX, long = false) {
    return (
      (long && l.lane.turn === 'back' ? 120 : 0) +
      l.t.length / (l.lane.speed * 0.85) +
      (l.turn
        ? (l.junction?.control === 'signals' ? 9 : 2) + (l.lane.turn === 'left' ? 1 : l.lane.turn === 'back' ? 4 : 0)
        : 0)
    )
  }
  /** Lanes to take after this one, quickest first as this driver sees it. Null when there is no way. */
  route(
    from: number,
    s: number,
    to: number,
    end: number,
    who: number,
    load: (lane: number) => number,
    long = false,
  ): Array<number> | null {
    if (from === to && end >= s) {
      return []
    }
    const { lanes } = this
    // What is left at best tells which way to look first.
    const left = this.drive(to, end, long)
    const cost = new Map<number, number>()
    const via = new Map<number, number>()
    const heap = new Heap()
    const done = new Set<number>()
    const step = (l: number) => this.seconds(lanes[l]!, long) * (0.88 + 0.24 * hash(l, who)) * (1 + load(l))
    const look = (n: number, base: number, back: number) => {
      if (lanes[n]!.shut || left[n] === Infinity) {
        return
      }
      const d = base + step(n)
      if (d < (cost.get(n) ?? Infinity)) {
        cost.set(n, d)
        via.set(n, back)
        heap.push(d + Math.max(0, left[n]! - this.seconds(lanes[n]!, long)) * 0.88, n)
      }
    }
    for (const n of lanes[from]!.next) {
      look(n, 0, -1)
    }
    for (let i = heap.pop(); i >= 0; i = heap.pop()) {
      if (done.has(i)) {
        continue
      }
      done.add(i)
      if (i === to) {
        const out = [i]
        for (let q = must(via.get(i)); q >= 0; q = must(via.get(q))) {
          out.push(q)
        }
        return out.reverse()
      }
      for (const n of lanes[i]!.next) {
        if (!done.has(n)) {
          look(n, must(cost.get(i)), i)
        }
      }
    }
    return null
  }
  private deep?: Set<number>
  /** In a tunnel. That is for the city's own cars: there is nothing in there, not even a floor. */
  dark(l: LaneX) {
    return (this.deep ??= new Set(this.map.roads?.filter((r) => r.tunnel).map((r) => r.id))).has(l.lane.road)
  }
  /** The nearest lane or walk link to somewhere. */
  nearLane(x: number, y: number, z: number, ok: (l: LaneX) => boolean = (l) => !l.turn && l.ok) {
    let best = { id: -1, s: 0, d: Infinity }
    for (const l of this.lanes) {
      if (!ok(l)) {
        continue
      }
      const q = l.t.nearest(x, y, z)
      if (q.d < best.d) {
        best = { id: l.id, ...q }
      }
    }
    return best
  }
  nearWalk(x: number, y: number, z: number, ok: (w: WalkX) => boolean = () => true) {
    let best = { id: -1, s: 0, d: Infinity }
    for (const w of this.walks) {
      if (!ok(w)) {
        continue
      }
      const p = w.t.p
      const m = w.t.length
      if (Math.hypot(p[0]! - x, p[1]! - y) > m + best.d) {
        continue
      }
      const q = w.t.nearest(x, y, z)
      if (q.d < best.d) {
        best = { id: w.id, ...q }
      }
    }
    return best
  }
  inTown(link: number) {
    return !!this.walks[link] && !((this.town[must(this.nodeOf.get(this.walks[link].link.a))] ?? 0) === 0)
  }
}
export { clamp }
