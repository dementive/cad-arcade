/** Plans the streets of a part: which ground will take one, how wide each is, where they meet and where they end, and the tunnels between mouths. The patterns they follow (grid, rings and spokes, a single street) are in patterns.ts. */
import { must, or } from '../../../core/must'
import type { Steps } from '../plan/pace'
import { Vector3 } from 'three'
import { raycast } from '../../../core/surface'
import type { Mayor } from '../plan/build'
import { edt, type P2, pathLength, resample } from './grid'
import type { Region } from './regions'
import { cumulative, lineSample } from './roads'
import type { Bridge } from '../bridges/span'
import { street } from '../ui/words'
import type { Draft } from './patterns'
import { line, grid, round, wheel, single, survey, NEED, bend } from './patterns'
import { TAU } from '../sim/geom'

/*
 * Where the streets go: one plan for each piece of ground, laid out like a town and not like a crack in a plate.
 * On most ground a grid turned to suit its longest edge, on round ground rings and spokes. Every crossing is square by
 * construction, blocks are deep enough for two rows of houses, and what the ground cannot take is simply left out.
 */

/** City units to a metre of its own small world. A car is 4.5 m, a lane 3 m, a storey 3 m, a person 1.75 m. */
export const METRE = 0.2
/** Heights above the ground: asphalt, then pavement a kerb higher. */
export const ROAD = 0.1
export const PAVED = 0.126
export type Class = 'avenue' | 'collector' | 'street' | 'lane'
export interface Width {
  /** From the middle to the kerb at a junction. */
  half: number
  /** Kerb parking between junctions, each side. */
  bay: number
  pave: number
  /** Half of the strip in the middle. */
  median: number
  /** City units a second. */
  speed: number
}
export const WIDTH: Record<Class, Width> = {
  avenue: { half: 0.97, bay: 0.46, pave: 0.62, median: 0.32, speed: 2.8 },
  collector: { half: 0.65, bay: 0.46, pave: 0.54, median: 0, speed: 2.2 },
  street: { half: 0.6, bay: 0.44, pave: 0.48, median: 0, speed: 1.7 },
  // No cars: the whole width is for walking.
  lane: { half: 0.55, bay: 0, pave: 0, median: 0, speed: 0 },
}
/** From the middle of the street to where the gardens start. */
export const lineOf = (c: Class) => WIDTH[c].half + WIDTH[c].bay + WIDTH[c].pave
const ORDER: Array<Class> = ['lane', 'street', 'collector', 'avenue']
const lesser = (a: Class, b: Class) => (ORDER.indexOf(a) < ORDER.indexOf(b) ? a : b)
/** Anything shorter is a drive, not a street. */
const SHORT = 10.2
/** How far a turning head reaches: kerb, and back of the pavement. */
export const HEAD = 1.5
export interface Arm {
  e: SEdge
  /** This node is where the edge starts. */
  out: boolean
  /** Which way it leaves. */
  angle: number
  /** How far out the kerbs are straight again. */
  t: number
}
export interface SNode {
  id: number
  x: number
  y: number
  z: number
  /** `mouth` is where a tunnel starts, `head` a turning head. */
  kind: 'junction' | 'round' | 'head' | 'mouth'
  region: number
  arms: Array<Arm>
}
export interface SEdge {
  id: number
  a: number
  b: number
  cls: Class
  name: string
  path: Array<P2>
  zs: Array<number>
  at: Array<number>
  len: number
  /** Where along it the kerb parking runs. */
  bays: [number, number] | null
  /** Where along it there is nothing under it. */
  bridge: [number, number] | null
  /** The bridge itself. */
  over?: Bridge
  tunnel: boolean
  region: number
}
/** Every street of the city. */
export interface Streets {
  nodes: Array<SNode>
  edges: Array<SEdge>
  /** How many pieces of ground have streets so far. */
  regions: number
  names: Set<string>
}
export const noStreets = (): Streets => ({ nodes: [], edges: [], regions: 0, names: new Set() })
export interface RawNode {
  x: number
  y: number
  head?: boolean
  mouth?: boolean
}
export interface RawEdge {
  a: number
  b: number
  path: Array<P2>
  line: string
  cls: Class
  bridge: [number, number] | null
  gap: number
  gone?: boolean
  mouth?: boolean
}
/** What the ground is like, as far as a street cares. */
export interface Ground {
  /** Distance to the nearest place a street cannot go. */
  gap: (x: number, y: number) => number
  /** Lower ground, or water: a bridge could cross it. */
  low: (x: number, y: number) => boolean
}
const known = new WeakMap<Region, Ground>()
const groundOf = (m: Mayor, r: Region): Ground => {
  const old = known.get(r)
  if (old) {
    return old
  }
  const { f } = m
  const pad = 4
  const [x0, y0] = [r.box.x0 - pad, r.box.y0 - pad]
  const [w, h] = [r.box.x1 - r.box.x0 + 1 + 2 * pad, r.box.y1 - r.box.y0 + 1 + 2 * pad]
  const free = new Uint8Array(w * h)
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const [x, y] = [i + x0, j + y0]
      if (x < 0 || y < 0 || x >= f.nx || y >= f.ny) {
        continue
      }
      free[i + w * j] = r.inside(x + f.nx * y) ? 1 : 0
    }
  }
  const d = edt(free, w, h)
  const cell = (x: number, y: number) => {
    const i = Math.floor((x - f.ox) / f.c) - x0
    const j = Math.floor((y - f.oy) / f.c) - y0
    return i < 0 || j < 0 || i >= w || j >= h ? -1 : i + w * j
  }
  const made: Ground = {
    gap: (x, y) => {
      const c = cell(x, y)
      return c < 0 ? 0 : d[c]! * f.c
    },
    low: (x, y) => {
      const n = f.at(x, y)
      return n < 0 || !((m.wet[n] ?? 0) === 0) || ((m.occ[n] ?? 0) === 0 && f.height[n]! < r.z - 0.35)
    },
  }
  known.set(r, made)
  return made
}
/** Which plateaus of a region its streets would reach. */
export function* streetsOn(m: Mayor, r: Region): Steps<Set<number>> {
  const g = groundOf(m, r)
  const [p, q] = r.style === 'oldtown' ? [9.5, 12] : [12.4, 19.5]
  const one = yield* grid(g, r, r.angle, [p, q])
  const d = [one, yield* grid(g, r, r.angle, [q, p])].sort((a, b) => b.value - a.value)[0]!.d
  const main = d.pieces()[0]
  return new Set(main ? [...main.nodes].map((n) => m.f.plateauAt(d.nodes[n]!.x, d.nodes[n]!.y)) : r.ps.map((p) => p.id))
}
/** Streets for one piece of ground. Landmarks get their room here too, by leaving a street out. */
export function* layout(
  m: Mayor,
  r: Region,
  all: Streets,
  opts: { sites: number; mouths: number },
): Steps<{ joints: Array<{ node: number; dir: P2; wall: boolean }> }> {
  const { rng, level } = m
  const g = groundOf(m, r)
  const car = r.style !== 'oldtown' && !r.carless
  const mouths = Math.min(opts.mouths, r.doors ?? 9)
  const index = all.regions++
  // ---- lines
  const circle = car ? round(m, r) : null
  let d: Draft
  if (circle) {
    d = wheel(g, circle.c, circle.rad, r.angle, 12.4)
  } else {
    const [p, q] = car ? [12.4, 19.5] : [9.5, 12]
    const one = yield* grid(g, r, r.angle, [p, q])
    const tries = [one, yield* grid(g, r, r.angle, [q, p])].sort((a, b) => b.value - a.value)
    d = tries[0]!.d
  }
  // The town goes where the map wants it. If there is hardly a street to be had there, it changes places with whoever has the good ground.
  const { biomes } = level
  if (r.style === 'city') {
    const whose = (p: { nodes: Set<number>; length: number }) => {
      const n = new Map<number, number>()
      for (const q of p.nodes) {
        const z = biomes.zoneAt(d.nodes[q]!.x, d.nodes[q]!.y, r.z).id
        n.set(z, (n.get(z) ?? 0) + 1)
      }
      return [...n].reduce((a, b) => (b[1] > a[1] ? b : a))[0]
    }
    const list = d.pieces().map((p) => ({ length: p.length, zone: biomes.zones[whose(p)]! }))
    const here = list.find((p) => p.zone.biome === 'downtown')
    const old = biomes.zones.filter((z) => z.biome === 'downtown').sort((a, b) => b.area - a.area)[0]
    if (list[0] && old && Math.abs(old.z - r.z) < 1 && (here?.length ?? 0) < list[0].length * 0.5) {
      const { zone } = list[0]
      biomes.crown(zone.id)
      // That gives other countries another biome too, and those have models of their own.
      yield* m.nursery.fetch()
      // And its middle with it: everything that is dear is near this point, so it is moved, not replaced.
      const nodes = [...d.pieces()[0]!.nodes]
        .map((n) => d.nodes[n]!)
        .filter((q) => biomes.zoneAt(q.x, q.y, r.z) === zone)
      const [mx, my] = [
        nodes.reduce((v, q) => v + q.x, 0) / nodes.length,
        nodes.reduce((v, q) => v + q.y, 0) / nodes.length,
      ]
      const q = nodes.reduce((a, b) => (Math.hypot(b.x - mx, b.y - my) < Math.hypot(a.x - mx, a.y - my) ? b : a))
      r.core[0] = q.x
      r.core[1] = q.y
    }
  }
  const worth = (p: { nodes: Set<number>; length: number }) =>
    p.length *
    (1 +
      (2.5 * [...p.nodes].filter((n) => biomes.at(d.nodes[n]!.x, d.nodes[n]!.y, r.z) === 'downtown').length) /
        p.nodes.size)
  const order = (list: ReturnType<Draft['pieces']>) => list.sort((a, b) => worth(b) - worth(a))
  const pieces = order(d.pieces())
  if (pieces.length === 0 || pieces[0]!.length < 16) {
    d = single(g, r)
  }
  // The biggest piece is the town. A small one cut off from it stays a field; a big one gets its own way in.
  const parts = order(d.pieces())
  const keep = new Set(parts.slice(0, 1).flatMap((p) => [...p.nodes]))
  for (const e of d.edges) {
    if (!keep.has(e.a)) {
      e.gone = true
    }
  }
  if (!d.edges.some((e) => !e.gone)) {
    return { joints: [] }
  }

  yield
  // ---- what each line is worth
  const lines = new Map<string, { len: number; near: number }>()
  for (const e of d.edges) {
    if (!e.gone) {
      const l = lines.get(e.line) ?? { len: 0, near: Infinity }
      l.len += pathLength(e.path)
      for (const [x, y] of e.path) {
        l.near = Math.min(l.near, Math.hypot(x - r.core[0], y - r.core[1]))
      }
      lines.set(e.line, l)
    }
  }
  const rank = new Map<string, Class>()
  const big = r.style === 'city' && r.area > 5200
  for (const axis of ['u', 'v', 's', 'r']) {
    const mine = [...lines].filter(([k]) => k[0] === axis)
    if (mine.length === 0) {
      continue
    }
    const main = mine.sort((a, b) => b[1].len - b[1].near * 1.4 - (a[1].len - a[1].near * 1.4))[0]!
    if (axis === 'u' || axis === 'v') {
      const at = Number(main[0].slice(1))
      for (const [k, l] of mine) {
        const i = Number(k.slice(1)) - at
        if (i === 0) {
          rank.set(k, big ? 'avenue' : 'collector')
        } else if (big && Math.abs(i) % 3 === 0 && l.len > 24) {
          rank.set(k, 'collector')
        }
      }
    } else if (axis === 's') {
      const at = Number(main[0].slice(1))
      for (const [k] of mine) {
        if ((Number(k.slice(1)) - at + 2880) % 1440 === 0) {
          rank.set(k, big ? 'avenue' : 'collector')
        }
      }
    } else {
      const last = Math.max(...mine.map(([k]) => Number(k.slice(1))))
      if (last > 0) {
        rank.set(`r${last}`, 'collector')
      }
    }
  }
  for (const e of d.edges) {
    const want = car ? (rank.get(e.line) ?? 'street') : 'lane'
    e.cls = want === 'avenue' && e.gap < lineOf('avenue') + 0.1 ? 'collector' : want
  }

  // ---- ways out to other ground: the end of a street that would otherwise be nothing
  const joints: Array<{ node: number; dir: P2; wall: boolean }> = []
  const { f } = m
  const mid = (e: RawEdge) => e.path[e.path.length >> 1]!
  const cut: Array<P2> = []
  const apart = (p: P2, far: number) => cut.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > far)
  const live = (n: number) => keep.has(n) && d.degree(n) > 0
  if (car && mouths !== 0) {
    interface Way {
      from: number
      path: Array<P2>
      cls: Class
      wall: boolean
      score: number
      drop?: RawEdge
    }
    const ways: Array<Way> = []
    for (const t of d.tails) {
      if (!live(t.from) || d.degree(t.from) < 2 || d.degree(t.from) > 3) {
        continue
      }
      const s = survey(g, t.path, NEED)
      const at = cumulative(t.path)
      const o = lineSample(t.path, at, 0.1, { x: 0, y: 0, dx: 0, dy: 0 })
      const [x, y] = [t.path[0]![0], t.path[0]![1]]
      // Up to a wall, square on?
      let hit = 0
      for (let q = 3.4; q < 16; q += 0.25) {
        if (f.heightAt(x + o.dx * q, y + o.dy * q) > r.z + 1.5) {
          hit = q
          break
        }
      }
      if (hit > 4 && s.clear > hit - 2.6) {
        const w = raycast(m.part, new Vector3(x + o.dx * 2, y + o.dy * 2, r.z + 0.6), new Vector3(o.dx, o.dy, 0), 16)
        if (w && Math.abs(w.normal.z) < 0.1 && w.normal.x * o.dx + w.normal.y * o.dy < -0.86) {
          const far = w.distance + 2
          const flat = [-1, 1].every((k) => {
            const v = raycast(
              m.part,
              new Vector3(x + o.dx * 2 - o.dy * k, y + o.dy * 2 + o.dx * k, r.z + 0.6),
              new Vector3(o.dx, o.dy, 0),
              16,
            )
            return v && Math.abs(v.distance - w.distance) < 0.75
          })
          if (flat && far < 15 && f.heightAt(x + o.dx * (far + 2), y + o.dy * (far + 2)) > r.z + 1.4) {
            ways.push({
              from: t.from,
              path: line([x, y], [x + o.dx * (far - 0.05), y + o.dy * (far - 0.05)]),
              cls: 'street',
              wall: true,
              score: 30 - far,
            })
          }
        }
      }
      if (s.clear > 10.4) {
        ways.push({
          from: t.from,
          path: line([x, y], [x + o.dx * 4, y + o.dy * 4]),
          cls: 'street',
          wall: false,
          score: 8,
        })
      }
    }
    for (const e of d.edges) {
      if (!e.gone && e.cls === 'street' && !e.bridge && pathLength(e.path) > 11.5 && d.spare(e)) {
        for (const back of [false, true]) {
          const p = back ? [...e.path].reverse() : e.path
          const [x, y] = p[0]!
          const l = Math.hypot(p[8]![0] - x, p[8]![1] - y)
          const dir: P2 = [(p[8]![0] - x) / l, (p[8]![1] - y) / l]
          ways.push({
            from: back ? e.b : e.a,
            path: line([x, y], [x + dir[0] * 3.6, y + dir[1] * 3.6]),
            cls: 'street',
            wall: false,
            score: 12 - r.value(...mid(e)) * 20 + rng.next(),
            drop: e,
          })
        }
      }
    }
    // A lone street has nothing but its ends.
    if (ways.length === 0) {
      for (const e of d.edges) {
        if (!e.gone) {
          for (const n of [e.a, e.b]) {
            if (d.nodes[n]!.head) {
              const p = n === e.b ? e.path : [...e.path].reverse()
              if (pathLength(p) < 17) {
                continue
              }
              const at = cumulative(p)
              const len = at[at.length - 1]! - 6.2
              const o = lineSample(p, at, len, { x: 0, y: 0, dx: 0, dy: 0 })
              const short = [...p.filter((_, i) => at[i]! < len - 0.1), [o.x, o.y] satisfies P2]
              e.path = n === e.b ? short : short.reverse()
              d.nodes[n] = { x: o.x, y: o.y, mouth: true }
              joints.push({ node: n, dir: [o.dx, o.dy], wall: false })
              break
            }
          }
        }
      }
    }
    ways.sort((a, b) => b.score - a.score)
    for (const w of ways) {
      if (joints.length >= mouths) {
        break
      }
      const end = w.path[w.path.length - 1]!
      if (!apart(end, 26) || (w.drop && !d.spare(w.drop))) {
        continue
      }
      if (!w.drop && d.degree(w.from) > 3) {
        continue
      }
      if (w.drop) {
        w.drop.gone = true
      }
      d.nodes.push({ x: end[0], y: end[1], mouth: true })
      const n = d.nodes.length - 1
      keep.add(n)
      d.edges.push({ a: w.from, b: n, path: w.path, line: `m${n}`, cls: w.cls, bridge: null, gap: NEED, mouth: true })
      const p = w.path
      const l = pathLength(p)
      joints.push({ node: n, dir: [(end[0] - p[0]![0]) / l, (end[1] - p[0]![1]) / l], wall: w.wall })
      cut.push(end)
    }
  }

  // ---- room for the landmarks: two blocks made one
  for (let i = 0; i < opts.sites; i++) {
    let best: RawEdge | null = null
    let top = -Infinity
    for (const e of d.edges) {
      if (e.gone || e.cls !== 'street' || e.bridge || pathLength(e.path) < 14.5 || !d.spare(e)) {
        continue
      }
      const [x, y] = mid(e)
      if (g.gap(x, y) < 8 || !apart([x, y], 25) || level.islands.some((q) => Math.hypot(q.x - x, q.y - y) < q.r + 14)) {
        continue
      }
      const v =
        -Math.abs(r.value(x, y) - 0.25) * 30 +
        rng.range(0, 9) +
        Math.min(40, ...r.sites.map((q) => Math.hypot(q.x - x, q.y - y))) * 0.4
      if (v > top) {
        top = v
        best = e
      }
    }
    if (!best) {
      break
    }
    best.gone = true
    const [x, y] = mid(best)
    cut.push([x, y])
    r.sites.push({ x, y, r: Math.min(rng.range(5, 5.8), pathLength(best.path) / 2 - 2.6) })
  }

  // ---- fewer streets where nobody needs one, and some that stop half way
  const heads: Array<number> = []
  const stop = (from: number, path: Array<P2>, len: number, name: string) => {
    const at = cumulative(path)
    // The turning head comes after a straight bit.
    const way = (s: number) => {
      const v = lineSample(path, at, s, { x: 0, y: 0, dx: 0, dy: 0 })
      return Math.atan2(v.dy, v.dx)
    }
    const want = len
    while (
      len > SHORT + 0.3 &&
      [0.1, 1, 2, 3].some((u) => Math.cos(way(len - u) - way(Math.max(0, len - 0.05))) < 0.992)
    ) {
      len -= 0.3
    }
    if (len <= SHORT + 0.3) {
      len = want
    }
    const p = path.filter((_, i) => at[i]! < len - 0.2)
    const o = lineSample(path, at, len, { x: 0, y: 0, dx: 0, dy: 0 })
    p.push([o.x, o.y])
    d.nodes.push({ x: o.x, y: o.y, head: true })
    keep.add(d.nodes.length - 1)
    heads.push(d.nodes.length - 1)
    d.edges.push({
      a: from,
      b: d.nodes.length - 1,
      path: p,
      line: name,
      cls: car ? 'street' : 'lane',
      bridge: null,
      gap: NEED,
    })
  }
  const loose = d.edges.filter((e) => !e.gone && (e.cls === 'street' || e.cls === 'lane') && !e.bridge && !e.mouth)
  for (const e of loose) {
    const long = pathLength(e.path)
    // Out in the country hardly any: the land is what people come for.
    // Only where both sides of it are country, or the block behind it would be half a town.
    const [[x0, y0], [x1, y1]] = [mid(e), e.path[Math.min(e.path.length - 1, (e.path.length >> 1) + 3)]!]
    const l = or(Math.hypot(x1 - x0, y1 - y0), 1)
    const wild = [-7, 0, 7].every((q) => {
      const [x, y] = [x0 - ((y1 - y0) / l) * q, y0 + ((x1 - x0) / l) * q]
      return !r.inside(m.f.at(x, y)) || m.level.biomes.at(x, y, r.z) !== 'downtown'
    })
    if (!rng.chance(wild ? 0.9 : r.style === 'suburb' ? 0.34 : 0.24) || !apart(mid(e), wild ? 8 : 15) || !d.spare(e)) {
      continue
    }
    e.gone = true
    cut.push(mid(e))
    if (car && long > 15 && rng.chance(0.6)) {
      const back = rng.chance(0.5)
      stop(back ? e.b : e.a, back ? [...e.path].reverse() : e.path, long * 0.58, e.line)
    }
  }
  // Ends of the grid with a good stretch of empty ground beyond them.
  for (const t of d.tails) {
    if (!live(t.from) || heads.length > 14) {
      continue
    }
    const k = d.degree(t.from)
    if (k > 3 || k < 2) {
      continue
    }
    const s = survey(g, t.path, NEED)
    const at = cumulative(t.path)
    let len = Math.min(s.bridge ? s.bridge[0] - 1 : s.clear, 15)
    while (len > 8) {
      const o = lineSample(t.path, at, len, { x: 0, y: 0, dx: 0, dy: 0 })
      if (g.gap(o.x, o.y) > (car ? HEAD + 0.75 : 1.2)) {
        break
      }
      len -= 0.5
    }
    if (len < SHORT) {
      continue
    }
    // Not all the same length: somebody ran out of money.
    if (len > SHORT + 3 && rng.chance(0.5)) {
      len -= rng.range(1, 2.6)
    }
    const o = lineSample(t.path, at, len, { x: 0, y: 0, dx: 0, dy: 0 })
    // Not up against another street.
    if (
      d.edges.some(
        (e) => !e.gone && e.a !== t.from && e.b !== t.from && e.path.some(([x, y]) => Math.hypot(x - o.x, y - o.y) < 6),
      ) ||
      !apart([o.x, o.y], 9)
    ) {
      continue
    }
    stop(t.from, t.path, len, t.line)
    cut.push([o.x, o.y])
  }
  // Two streets over each other where there was no room for a crossing: only one of them can have it.
  const boxOf = (l: Array<P2>) => [
    Math.min(...l.map((q) => q[0])),
    Math.max(...l.map((q) => q[0])),
    Math.min(...l.map((q) => q[1])),
    Math.max(...l.map((q) => q[1])),
  ]
  const across = (l: Array<P2>, k: Array<P2>) =>
    l.some(
      (p, i) =>
        i > 0 &&
        k.some((u, j) => {
          if (j === 0) {
            return false
          }
          const [q, v] = [l[i - 1]!, k[j - 1]!]
          const on = (a: P2, b: P2, c: P2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
          return on(q, p, v) * on(q, p, u) <= 0 && on(v, u, q) * on(v, u, p) <= 0
        }),
    )
  const laid = d.edges.filter((e) => !e.gone).map((e) => ({ e, b: boxOf(e.path) }))
  laid.forEach((p, i) =>
    laid.slice(i + 1).forEach((q) => {
      if (p.e.gone || q.e.gone || p.b[0]! > q.b[1]! || q.b[0]! > p.b[1]! || p.b[2]! > q.b[3]! || q.b[2]! > p.b[3]!) {
        return
      }
      if ([p.e.a, p.e.b].some((n) => n === q.e.a || n === q.e.b) || !across(p.e.path, q.e.path)) {
        return
      }
      const worth = (e: RawEdge) => ORDER.indexOf(e.cls) * 10 - (e.bridge ? 5 : 0) + (e.mouth ? 100 : 0)
      // The lesser one goes, unless that cuts the town in two and the other one does not.
      const pair = worth(p.e) < worth(q.e) ? [p.e, q.e] : [q.e, p.e]
      ;(pair.find((e) => d.spare(e, 1)) ?? pair[0]!).gone = true
    }),
  )
  // What is cut off all the same is a field again.
  const rest = d.pieces().slice(1)
  for (const e of d.edges) {
    if (rest.some((q) => q.nodes.has(e.a))) {
      e.gone = true
    }
  }
  for (let i = joints.length; i-- !== 0;) {
    if (rest.some((q) => q.nodes.has(joints[i]!.node))) {
      joints.splice(i, 1)
    }
  }
  // Dead ends of the grid itself.
  for (let again = true; again;) {
    again = false
    d.nodes.forEach((q, n) => {
      if (q.head || q.mouth) {
        return
      }
      const at = d.at(n)
      if (at.length !== 1) {
        return
      }
      const e = at[0]!
      const len = pathLength(e.path)
      const other = e.a === n ? e.b : e.a
      if (len > SHORT && len < 24 && !e.bridge && g.gap(q.x, q.y) > (car ? HEAD + 0.75 : 1.2) && d.degree(other) > 1) {
        q.head = true
        e.cls = car ? 'street' : 'lane'
      } else if (
        len >= 24 &&
        d.degree(other) > 1 &&
        (!e.bridge || (e.a === n ? len - e.bridge[1] : e.bridge[0]) - 2.4 > SHORT)
      ) {
        e.gone = true
        stop(
          other,
          e.a === n ? [...e.path].reverse() : e.path,
          Math.min(20, e.bridge ? (e.a === n ? len - e.bridge[1] : e.bridge[0]) - 2.4 : 20),
          e.line,
        )
      } else if (d.edges.filter((v) => !v.gone).length > 1) {
        e.gone = true
        again = true
      } else {
        q.head = true
      }
    })
  }

  // A ring and nothing else has nowhere to turn round: it becomes a horseshoe.
  if (car && d.nodes.every((_q, n) => d.degree(n) !== 1 && d.degree(n) < 3)) {
    // A turning head needs a straight bit of street before it.
    const calm = (e: RawEdge, n: number) => {
      const p = e.a === n ? e.path : [...e.path].reverse()
      const [a, b] = [p[Math.min(1, p.length - 1)]!, p[Math.min(8, p.length - 1)]!]
      const [u, v] = [Math.atan2(a[1] - p[0]![1], a[0] - p[0]![0]), Math.atan2(b[1] - p[0]![1], b[0] - p[0]![0])]
      return Math.cos(u - v) > 0.995
    }
    const e = d.edges
      .filter((e) => !e.gone)
      .map((e) => ({
        e,
        v: pathLength(e.path) + [e.a, e.b].filter((n) => d.at(n).some((q) => q !== e && !calm(q, n))).length * 100,
      }))
      .sort((a, b) => a.v - b.v)[0]!.e
    e.gone = true
    for (const n of [e.a, e.b]) {
      d.nodes[n]!.head = true
    }
  }

  // ---- crossings that are only a bend are a bend
  interface Chain {
    a: number
    b: number
    path: Array<P2>
    cls: Class
    line: string
  }
  let chains: Array<Chain> = d.edges
    .filter((e) => !e.gone)
    .map((e) => ({ a: e.a, b: e.b, path: e.path, cls: e.cls, line: e.line }))
  d.nodes.forEach((q, n) => {
    if (q.head || q.mouth) {
      return
    }
    const at = chains.filter((e) => e.a === n || e.b === n)
    if (at.length !== 2 || at[0] === at[1]) {
      return
    }
    const [p, s] = [at[0]!, at[1]!]
    if (chains.length < 3 && p.a + p.b === s.a + s.b) {
      return
    }
    const first = p.b === n ? p.path : [...p.path].reverse()
    const then = s.a === n ? s.path : [...s.path].reverse()
    const [a, b] = [p.b === n ? p.a : p.b, s.a === n ? s.b : s.a]
    // A ring with nothing on it keeps two joints.
    if (a === b) {
      return
    }
    chains = chains.filter((e) => e !== p && e !== s)
    chains.push({
      a,
      b,
      path: bend(first, then, 3.4, d.nodes[a]!.head ? 3.2 : 0.6, d.nodes[b]!.head ? 3.2 : 0.6),
      cls: lesser(p.cls, s.cls),
      line: p.line,
    })
  })

  // ---- where the two big streets meet, a roundabout if there is room for one
  let circus = -1
  let least = Infinity
  if (car) {
    d.nodes.forEach((q, n) => {
      const at = chains.filter((e) => e.a === n || e.b === n)
      if (
        q.head ||
        q.mouth ||
        at.length < 3 ||
        at.filter((e) => e.cls === 'avenue' || e.cls === 'collector').length < 3 ||
        g.gap(q.x, q.y) < 5.5 ||
        at.some((e) => pathLength(e.path) < 9.4)
      ) {
        return
      }
      const v = Math.hypot(q.x - r.core[0], q.y - r.core[1])
      if (v < least) {
        least = v
        circus = n
      }
    })
  }

  // ---- into the one plan of the whole city
  const ids = new Map<number, number>()
  const node = (n: number) => {
    const had = ids.get(n)
    if (had !== undefined) {
      return had
    }
    const q = d.nodes[n]!
    all.nodes.push({
      id: all.nodes.length,
      x: q.x,
      y: q.y,
      z: r.z,
      kind: q.head ? 'head' : q.mouth ? 'mouth' : n === circus ? 'round' : 'junction',
      region: index,
      arms: [],
    })
    ids.set(n, all.nodes.length - 1)
    return all.nodes.length - 1
  }
  // One line across town is one street, with one name.
  const names = new Map<string, string>()
  const called = (line: string) => {
    let name = names.get(line)
    for (let i = 0; !name; i++) {
      const q = street(rng)
      if (i > 40 || !all.names.has(q)) {
        name = q
        all.names.add(q)
        names.set(line, q)
      }
    }
    return name
  }
  for (const c of chains) {
    const path = resample(c.path, 0.5)
    path[0] = [d.nodes[c.a]!.x, d.nodes[c.a]!.y]
    path[path.length - 1] = [d.nodes[c.b]!.x, d.nodes[c.b]!.y]
    const s = survey(g, path, NEED - 0.2)
    addEdge(all, {
      a: node(c.a),
      b: node(c.b),
      cls: c.cls,
      name: called(c.line),
      path,
      zs: path.map(() => r.z),
      bridge: s.bridge,
      tunnel: false,
      region: index,
    })
  }
  return { joints: joints.filter((j) => ids.has(j.node)).map((j) => ({ ...j, node: must(ids.get(j.node)) })) }
}
const addEdge = (all: Streets, e: Omit<SEdge, 'id' | 'at' | 'len' | 'bays'>) => {
  const at = cumulative(e.path)
  const edge: SEdge = { ...e, id: all.edges.length, at, len: at[at.length - 1]!, bays: null }
  all.edges.push(edge)
  const angle = (p: Array<P2>) => {
    const q = p[Math.min(2, p.length - 1)]!
    return Math.atan2(q[1] - p[0]![1], q[0] - p[0]![0])
  }
  all.nodes[e.a]!.arms.push({ e: edge, out: true, angle: angle(e.path), t: 0 })
  all.nodes[e.b]!.arms.push({ e: edge, out: false, angle: angle([...e.path].reverse()), t: 0 })
  return edge
}
// ---------------------------------------------------------------- from one level to another

const mod = (a: number) => ((a % TAU) + TAU) % TAU
/** Shortest way from one heading to another with a car's turning circle, plus as many loops as it takes to climb. */
const drive = (
  a: { x: number; y: number; h: number },
  b: { x: number; y: number; h: number },
  rad: number,
  least: number,
  climb = 0,
): Array<Array<P2>> => {
  const out: Array<Array<P2>> = []
  for (const s of [1, -1]) {
    for (const e of [1, -1]) {
      // Circle to the left (1) or right (-1) of each pose, and the tangent between them.
      const [ax, ay] = [a.x - Math.sin(a.h) * rad * s, a.y + Math.cos(a.h) * rad * s]
      const [bx, by] = [b.x - Math.sin(b.h) * rad * e, b.y + Math.cos(b.h) * rad * e]
      const dist = Math.hypot(bx - ax, by - ay)
      const dir = Math.atan2(by - ay, bx - ax)
      let head = dir
      let straight = dist
      if (s !== e) {
        if (dist < 2 * rad) {
          continue
        }
        straight = Math.sqrt(dist * dist - 4 * rad * rad)
        head = dir + s * Math.asin((2 * rad) / dist)
      }
      const t0 = mod(s * (head - a.h))
      let t1 = mod(e * (b.h - head))
      const base = t0 * rad + straight + t1 * rad
      const loops = Math.max(0, Math.ceil((least - base) / (TAU * rad)), Math.ceil((climb - t1 * rad) / (TAU * rad)))
      t1 += loops * TAU
      const path: Array<P2> = []
      const arc = (cx: number, cy: number, h: number, sweep: number, k: number) => {
        const n = Math.max(1, Math.ceil((sweep * rad) / 0.6))
        for (let i = 0; i <= n; i++) {
          const g = h + k * ((sweep * i) / n)
          path.push([cx + Math.sin(g) * rad * k, cy - Math.cos(g) * rad * k])
        }
      }
      arc(ax, ay, a.h, t0, s)
      arc(bx, by, head, t1, e)
      out.push(resample(path, 0.6))
    }
  }
  return out.sort((p, q) => pathLength(p) - pathLength(q))
}
/** Steepest a tunnel gets. */
const GRADE = 0.09
/** How far under its shed a tunnel has to be before the lawn starts. */
export const DEEP = 0.62
/** A road tunnel between two mouths: down under the lawn or into the wall, round and round inside the rock, and out. */
export const tunnel = (
  m: Mayor,
  all: Streets,
  from: { node: number; dir: P2; wall: boolean },
  to: { node: number; dir: P2; wall: boolean },
  name: string,
) => {
  const { part } = m
  const [a, b] = [all.nodes[from.node]!, all.nodes[to.node]!]
  const [low, high] = [a.z, b.z]
  const pose = (n: SNode, d: P2, back: boolean) => ({
    x: n.x + d[0] * 6,
    y: n.y + d[1] * 6,
    h: Math.atan2(d[1], d[0]) + (back ? Math.PI : 0),
  })
  const found: { best: { path: Array<P2>; zs: Array<number> } | null } = { best: null }
  const up = new Vector3(0, 0, 1)
  // Into a wall it can go level, or duck under whatever lies behind. It climbs all the way, or at the far end.
  const deep = DEEP + 0.5
  const dipB = to.wall && low > high ? 0 : deep
  for (const dipA of from.wall && high > low ? [0, deep] : [deep]) {
    for (const late of [false, true]) {
      if (found.best) {
        break
      }
      const least = Math.abs(high - dipB - (low - dipA)) / GRADE + dipA / GRADE + dipB / GRADE + 6
      for (const rad of [4.2, 5.5, 7.5, 3.6, 10]) {
        for (const ways of drive(
          pose(a, from.dir, false),
          pose(b, to.dir, true),
          rad,
          least - 12,
          late ? Math.abs(high - dipB - (low - dipA)) / GRADE - 6 : 0,
        )) {
          const path = resample([[a.x, a.y], ...ways, [b.x, b.y]], 0.6)
          const at = cumulative(path)
          const len = at[at.length - 1]!
          // Down, along, and up again, with the corners taken off.
          const [d0, d1] = [dipA / GRADE + (dipA !== 0 ? 1.2 : 2), dipB / GRADE + (dipB !== 0 ? 1.2 : 2)]
          const rise = high - dipB - low + dipA
          const start = late ? Math.max(d0, len - d1 - Math.abs(rise) / GRADE) : d0
          let zs = at.map((s) => {
            if (s < d0) {
              return low - dipA * Math.max(0, (s - (dipA !== 0 ? 1.2 : 2)) / (d0 - (dipA !== 0 ? 1.2 : 2)))
            }
            if (len - s < d1) {
              return high - dipB * Math.max(0, (len - s - (dipB !== 0 ? 1.2 : 2)) / (d1 - (dipB !== 0 ? 1.2 : 2)))
            }
            return low - dipA + rise * Math.max(0, (s - start) / (len - start - d1))
          })
          for (let k = 0; k < 3; k++) {
            zs = zs.map((z, i) => (i !== 0 && i < zs.length - 1 ? (zs[i - 1]! + 2 * z + zs[i + 1]!) / 4 : z))
          }
          if (zs.some((z, i) => i !== 0 && Math.abs(z - zs[i - 1]!) > 0.1 * (at[i]! - at[i - 1]!) + 1e-4)) {
            continue
          }
          // In the rock all the way? Straight up has to come out through a face from behind.
          let bad = false
          for (let i = 0; i < path.length && !bad; i += 4) {
            if (Math.min(at[i]!, len - at[i]!) < 6) {
              continue
            }
            const hit = raycast(part, new Vector3(path[i]![0], path[i]![1], zs[i]! + 0.3), up)
            if (!hit || hit.normal.z < 0.02) {
              bad = true
            }
          }
          if (!bad && (!found.best || path.length < found.best.path.length)) {
            found.best = { path, zs }
          }
        }
        if (found.best) {
          break
        }
      }
    }
  }
  const got = found.best
  if (!got) {
    return null
  }
  return addEdge(all, {
    a: a.id,
    b: b.id,
    cls: 'street',
    name,
    path: got.path,
    zs: got.zs,
    bridge: null,
    tunnel: true,
    region: -1,
  })
}
