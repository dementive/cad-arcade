import { must } from '../../../../core/must'
import { Vector3 } from 'three'
import type { Feature } from '../../plan/features'
import type { Steps } from '../../plan/pace'
import type { World } from '../../world/world'
import type { Solid } from '../solid'
import { clamp } from './wings'

/*
 * The map of the air. Where there is room and how much, the way from anywhere to anywhere, and every place where something narrow can be flown through:
 * bores, slots, canyons, under bridges, down streets. All of it is measured in the part and the city as they stand; nothing is known beforehand.
 */
type GapKind = 'bore' | 'canyon' | 'bridge' | 'street' | 'arch' | 'tunnel'
export interface Gap {
  id: number
  kind: GapKind
  name: string
  /** Its real width, as a drawing says it. */
  size: string
  at: Vector3
  dir: Vector3
  /** Half as wide as the tightest bit. */
  r: number
  /** From well before it to well after it, right through the middle. */
  path: Array<Vector3>
  /** Which of those is the tightest. */
  mid: number
  score: number
  feature?: Feature | undefined
}

const p_ = new Vector3()
const q_ = new Vector3()
const d_ = new Vector3()
const u_ = new Vector3()
const w_ = new Vector3()

export class Chart {
  /** How far off the nearest wall is, by the cell; at most `FAR`. */
  clear!: Float32Array
  c = 3
  nx = 0
  ny = 0
  nz = 0
  readonly lo = new Vector3()
  readonly hi = new Vector3()
  gaps: Array<Gap> = []
  /** The middle of it all and how far one may go from it. */
  readonly middle = new Vector3()
  wide = 100
  static FAR = 7
  readonly world: World
  readonly solid: Solid
  constructor(world: World, solid: Solid) {
    this.world = world
    this.solid = solid
    const { min, max } = world.part
    this.lo.set(min.x - 26, min.y - 26, min.z - 14)
    this.hi.set(max.x + 26, max.y + 26, max.z + 40)
    const size = p_.subVectors(this.hi, this.lo)
    this.c = Math.max(2.6, Math.cbrt((size.x * size.y * size.z) / 80_000))
    this.nx = Math.ceil(size.x / this.c)
    this.ny = Math.ceil(size.y / this.c)
    this.nz = Math.ceil(size.z / this.c)
    this.middle.copy(world.part.center)
    this.wide = Math.max(size.x, size.y) * 0.62
  }
  private cellAt(i: number, j: number, k: number, out: Vector3) {
    return out.set(this.lo.x + (i + 0.5) * this.c, this.lo.y + (j + 0.5) * this.c, this.lo.z + (k + 0.5) * this.c)
  }
  cell(p: Vector3) {
    const i = clamp(Math.floor((p.x - this.lo.x) / this.c), 0, this.nx - 1)
    const j = clamp(Math.floor((p.y - this.lo.y) / this.c), 0, this.ny - 1)
    const k = clamp(Math.floor((p.z - this.lo.z) / this.c), 0, this.nz - 1)
    return i + this.nx * (j + this.ny * k)
  }
  *measure(): Steps {
    const { nx, ny, nz, solid, world } = this
    const clear = (this.clear = new Float32Array(nx * ny * nz))
    const part = world.part
    let n = 0
    // Four cells a side at once: most of the sky is empty, and one look says so.
    const B = 4
    const over = (B * this.c * Math.sqrt(3)) / 2 - (this.c * Math.sqrt(3)) / 2
    clear.fill(Chart.FAR)
    for (let k0 = 0; k0 < nz; k0 += B) {
      for (let j0 = 0; j0 < ny; j0 += B) {
        for (let i0 = 0; i0 < nx; i0 += B) {
          const mid = (B - 1) / 2
          this.cellAt(i0 + mid, j0 + mid, k0 + mid, p_)
          const all = solid.near(p_, Chart.FAR + over, 0.16)
          if (++n % 120 === 0) {
            yield
          }
          if (!all && !this.maybe(p_, part)) {
            continue
          }
          for (let k = k0; k < Math.min(nz, k0 + B); k++) {
            for (let j = j0; j < Math.min(ny, j0 + B); j++) {
              for (let i = i0; i < Math.min(nx, i0 + B); i++) {
                this.cellAt(i, j, k, p_)
                const h = solid.near(p_, Chart.FAR, 0.16)
                let d = h ? h.d : Chart.FAR
                if (this.maybe(p_, part) && this.within(p_)) {
                  d = -1
                } else {
                  const up = this.over(p_)
                  if (up < 9) {
                    d = up < 0 ? -1 : Math.min(d, up + 0.3)
                  }
                }
                clear[i + nx * (j + ny * k)] = d
                if (++n % 120 === 0) {
                  yield
                }
              }
            }
          }
        }
      }
    }
    this.ready = true
    yield
    yield* this.search()
  }
  /** There is a way to be found from here on, gaps or no gaps. */
  ready = false
  /** How high over the water, if there is any: negative in it. Over 9: no water that matters. */
  private over(p: Vector3) {
    const w = this.solid.water(p.x, p.y)
    return !Number.isNaN(w) && p.z > w - 5 ? p.z - w : 99
  }
  /** Nobody flies with the wheels in the river. */
  private dry(p: Vector3) {
    const o = this.over(p)
    if (o < 1.15) {
      p.z += 1.15 - o
    }
    return p
  }
  private maybe(p: Vector3, { min, max }: { min: Vector3; max: Vector3 }) {
    return p.x > min.x && p.x < max.x && p.y > min.y && p.y < max.y && p.z > min.z && p.z < max.z
  }
  /** Is this inside the part? */
  private within(p: Vector3) {
    const h = this.solid.ray(p, UP, 500, 0.16)
    if (!h) {
      return false
    }
    // Out through the top of something: its face looks the way we go.
    return h.what === 'metal' && this.back(p)
  }
  private back(p: Vector3) {
    // The nearest metal, seen from here: from behind or from in front?
    const f = this.world.part.bvh.closestPointToPoint(p)
    if (!f || f.distance < 1e-3) {
      return true
    }
    const a = this.world.part.geometry.getAttribute('position').array
    const k = f.faceIndex * 9
    const [ux, uy, uz, vx, vy, vz] = [
      a[k + 3]! - a[k]!,
      a[k + 4]! - a[k + 1]!,
      a[k + 5]! - a[k + 2]!,
      a[k + 6]! - a[k]!,
      a[k + 7]! - a[k + 1]!,
      a[k + 8]! - a[k + 2]!,
    ]
    return (
      (uy * vz - uz * vy) * (p.x - f.point.x) +
        (uz * vx - ux * vz) * (p.y - f.point.y) +
        (ux * vy - uy * vx) * (p.z - f.point.z) <
      0
    )
  }
  room(p: Vector3) {
    return this.clear[this.cell(p)]!
  }
  /** Straight from here to there, for something that thick? */
  open(a: Vector3, b: Vector3, r: number, least = 0.16) {
    d_.subVectors(b, a)
    const l = d_.length()
    if (l < 1e-3) {
      return true
    }
    d_.divideScalar(l)
    if (this.solid.ray(a, d_, l, least)) {
      return false
    }
    for (let s = 0; s <= l;) {
      q_.copy(a).addScaledVector(d_, s)
      const h = this.solid.near(q_, r * 3, least)
      if (h && h.d < r) {
        return false
      }
      s += h ? Math.max(r * 0.7, h.d * 0.8) : r * 2.8
    }
    return true
  }

  // -------------------------------------------------------------- the way there

  /** What one search knows of each cell; `mark` tells one search from the next, so nothing has to be wiped. */
  private cost = new Float32Array(0)
  private came = new Int32Array(0)
  private mark = new Int32Array(0)
  private turn = 0
  /** From here to there round everything, with that much room. Null if there is none. */
  way(from: Vector3, to: Vector3, r = 1.2): Array<Vector3> | null {
    if (this.open(from, to, r)) {
      return [from.clone(), to.clone()]
    }
    const { nx, ny, nz, clear } = this
    const [a, b] = [this.free(from), this.free(to)]
    if (a < 0 || b < 0) {
      return null
    }
    if (this.cost.length !== clear.length) {
      this.cost = new Float32Array(clear.length)
      this.came = new Int32Array(clear.length)
      this.mark = new Int32Array(clear.length)
    }
    const { cost, came, mark } = this
    // Even: seen. Odd: done with.
    const seen = (this.turn += 2)
    cost[a] = 0
    came[a] = -1
    mark[a] = seen
    const heap: Array<[number, number]> = [[0, a]]
    const push = (f: number, n: number) => {
      heap.push([f, n])
      let i = heap.length - 1
      while (i !== 0) {
        const p = (i - 1) >> 1
        if (heap[p]![0] <= heap[i]![0]) {
          break
        }
        ;[heap[p], heap[i]] = [heap[i]!, heap[p]!]
        i = p
      }
    }
    const pop = () => {
      const t = must(heap[0], 'heap top')
      const l = must(heap.pop())
      if (heap.length !== 0) {
        heap[0] = l
        let i = 0
        for (;;) {
          let m = i
          const [x, y] = [i * 2 + 1, i * 2 + 2]
          if (x < heap.length && heap[x]![0] < heap[m]![0]) {
            m = x
          }
          if (y < heap.length && heap[y]![0] < heap[m]![0]) {
            m = y
          }
          if (m === i) {
            break
          }
          ;[heap[m], heap[i]] = [heap[i]!, heap[m]!]
          i = m
        }
      }
      return t
    }
    const [bi, bj, bk] = [b % nx, Math.floor(b / nx) % ny, Math.floor(b / nx / ny)]
    const far = (n: number) => Math.hypot((n % nx) - bi, (Math.floor(n / nx) % ny) - bj, Math.floor(n / nx / ny) - bk)
    let tries = 0
    while (heap.length !== 0 && tries++ < 14000) {
      const [, n] = pop()
      if (n === b) {
        break
      }
      if (mark[n] === seen + 1) {
        continue
      }
      mark[n] = seen + 1
      const [i, j, k] = [n % nx, Math.floor(n / nx) % ny, Math.floor(n / nx / ny)]
      const g = cost[n]!
      for (let dk = -1; dk <= 1; dk++) {
        for (let dj = -1; dj <= 1; dj++) {
          for (let di = -1; di <= 1; di++) {
            if (di === 0 && dj === 0 && dk === 0) {
              continue
            }
            const [x, y, z] = [i + di, j + dj, k + dk]
            if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) {
              continue
            }
            const m = x + nx * (y + ny * z)
            const q = clear[m]!
            if (q < r && m !== b) {
              continue
            }
            const v = g + Math.hypot(di, dj, dk) * (1 + 1.6 / Math.max(0.5, q) + Math.abs(dk) * 0.15)
            if (mark[m]! < seen || (mark[m] === seen && v < cost[m]!)) {
              cost[m] = v
              came[m] = n
              mark[m] = seen
              push(v + far(m), m)
            }
          }
        }
      }
    }
    if (mark[b]! < seen || a === b) {
      return null
    }
    const back: Array<Vector3> = [to.clone()]
    for (let n = came[b]!; n >= 0 && n !== a; n = came[n]!) {
      back.push(this.cellAt(n % nx, Math.floor(n / nx) % ny, Math.floor(n / nx / ny), new Vector3()))
    }
    back.push(from.clone())
    back.reverse()
    // Pulled tight.
    const out = [back[0]!]
    for (let i = 0; i < back.length - 1;) {
      let j = Math.min(back.length - 1, i + 12)
      while (j > i + 1 && !this.open(back[i]!, back[j]!, Math.min(r, 1.1))) {
        j--
      }
      out.push(back[j]!)
      i = j
    }
    return out
  }
  /** The nearest cell with room. */
  free(p: Vector3, r = 1) {
    const n = this.cell(p)
    if (this.clear[n]! >= r) {
      return n
    }
    const { nx, ny, nz } = this
    const [i, j, k] = [n % nx, Math.floor(n / nx) % ny, Math.floor(n / nx / ny)]
    let [best, far] = [-1, 99]
    for (let s = 1; s < 6 && best < 0; s++) {
      for (let dk = -s; dk <= s; dk++) {
        for (let dj = -s; dj <= s; dj++) {
          for (let di = -s; di <= s; di++) {
            if (Math.max(Math.abs(di), Math.abs(dj), Math.abs(dk)) !== s) {
              continue
            }
            const [x, y, z] = [i + di, j + dj, k + dk]
            if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) {
              continue
            }
            const m = x + nx * (y + ny * z)
            const d = Math.hypot(di, dj, dk)
            if (this.clear[m]! >= r && d < far) {
              far = d
              best = m
            }
          }
        }
      }
    }
    return best
  }
  /** The middle of the nearest cell with room. */
  freeAt(p: Vector3, r = 1.5, out = new Vector3()) {
    const n = this.free(p, r)
    return n < 0
      ? out.copy(p)
      : this.cellAt(n % this.nx, Math.floor(n / this.nx) % this.ny, Math.floor(n / this.nx / this.ny), out)
  }

  // -------------------------------------------------------------- what can be flown through

  /**
   * How closed in one is, going that way: how many of twelve looks to the side end soon, and how near the walls that face each other are, above and below or left and right.
   * A lamp or a post is no wall: a step on, there has to be more of it.
   */
  private walls(p: Vector3, t: Vector3, reach: number) {
    u_.set(0, 0, 1)
    if (Math.abs(t.z) > 0.9) {
      u_.set(1, 0, 0)
    }
    w_.crossVectors(t, u_).normalize()
    u_.crossVectors(w_, t).normalize()
    const far: Array<number> = []
    let n = 0
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      d_.set(0, 0, 0).addScaledVector(w_, Math.cos(a)).addScaledVector(u_, Math.sin(a))
      let d = 0
      let k = 0
      for (const s of [0, 0.9, -0.9]) {
        q_.copy(p).addScaledVector(t, s)
        const h = this.solid.ray(q_, d_, reach, 0.3)
        if (h) {
          k++
          d = Math.max(d, h.d)
        }
      }
      far.push(k > 1 ? d : 99)
      if (k > 1) {
        n++
      }
    }
    let [side, high] = [99, 99]
    for (const i of [0, 1, 5]) {
      side = Math.min(side, far[i]! + far[i + 6]!)
    }
    for (const i of [2, 3, 4]) {
      high = Math.min(high, far[i]! + far[i + 6]!)
    }
    return { n, side, high }
  }
  /** Goes on from there along `t`, staying in the middle of whatever is round it. Null where it gets too tight or ends at a wall. */
  private follow(from: Vector3, t: Vector3, long: number, least: number, out: Array<Vector3>) {
    const p = from.clone()
    const d = t.clone()
    let tight = 99
    let clear = 0
    for (let s = 0; s < long; s += 0.7) {
      q_.copy(p)
      p.addScaledVector(d, 0.7)
      let r = 3.6
      for (let k = 0; k < 2; k++) {
        const h = this.solid.near(p, 3.6, 0.16)
        this.dry(p)
        if (!h) {
          r = 3.6
          break
        }
        r = h.d
        if (k !== 0) {
          break
        }
        const along = h.nx * d.x + h.ny * d.y + h.nz * d.z
        const by = Math.min(0.45, (3.6 - h.d) * 0.22)
        p.x += (h.nx - along * d.x) * by
        p.y += (h.ny - along * d.y) * by
        p.z += (h.nz - along * d.z) * by
      }
      if (r < least || this.solid.ray(p, d, 1.2, 0.16)) {
        return null
      }
      tight = Math.min(tight, r)
      q_.subVectors(p, q_).normalize()
      d.lerp(q_, 0.35).normalize()
      if (d.dot(t) < 0.2) {
        return null
      }
      out.push(p.clone())
      clear = r >= 3.6 ? clear + 1 : 0
      if (clear > 7) {
        break
      }
    }
    return tight
  }
  /** Tries a place and a way through it. */
  private attempt(
    at: Vector3,
    dir: Vector3,
    least: number,
    hint?: Partial<Pick<Gap, 'kind' | 'name' | 'feature'>>,
  ): Gap | null {
    const p = at.clone()
    // To the middle of it first.
    for (let i = 0; i < 14; i++) {
      const h = this.solid.near(p, 5, 0.16)
      if (!h) {
        return null
      }
      const along = h.nx * dir.x + h.ny * dir.y + h.nz * dir.z
      const by = Math.min(0.3, 1.2 / (1 + i))
      p.x += (h.nx - along * dir.x) * by
      p.y += (h.ny - along * dir.y) * by
      p.z += (h.nz - along * dir.z) * by
      this.dry(p)
    }
    const here = this.solid.near(p, 6, 0.16)
    if (!here || here.d < least) {
      return null
    }
    const w = this.walls(p, dir, 6.5)
    const round = w.n >= 11
    const over = w.high < 8.5
    const between = w.side < 8.5 && w.n >= 5
    if (!round && !over && !between) {
      return null
    }
    const [a, b]: [Array<Vector3>, Array<Vector3>] = [[], []]
    const f = this.follow(p, dir, 15, least * 0.92, a)
    if (f === null || a.length < 8) {
      return null
    }
    const g = this.follow(p, d_.copy(dir).negate().clone(), 15, least * 0.92, b)
    if (g === null || b.length < 8) {
      return null
    }
    const r = Math.min(f, g, here.d)
    if (r > 4.2) {
      return null
    }
    const path = [...b.reverse(), p.clone(), ...a]
    // Where is it tightest?
    let [mid, thin] = [b.length, 99]
    path.forEach((q, i) => {
      if (i < 5 || i > path.length - 6) {
        return
      }
      const d = this.solid.near(q, 6, 0.16)?.d ?? 6
      if (d < thin - 0.05 || (d < thin + 0.05 && Math.abs(i - b.length) < Math.abs(mid - b.length))) {
        thin = Math.min(d, thin)
        mid = i
      }
    })
    const kind: GapKind =
      hint?.kind ?? (round && Math.abs(dir.z) > 0.7 ? 'bore' : round ? 'tunnel' : over ? 'arch' : 'canyon')
    const score =
      (w.n / 12) * 2 +
      clamp(2.6 - r, 0, 2) * 0.9 +
      (hint?.feature ? 0.9 : 0) +
      (kind === 'bore' ? 1.4 : kind === 'tunnel' ? 1.2 : kind === 'bridge' ? 0.8 : kind === 'arch' ? 0.8 : 0) +
      Math.min(1, path.length / 50) +
      clamp(1.6 - Math.min(w.side, w.high) / 5, 0, 1.4) -
      (path[mid]!.z < this.world.part.min.z + 1.5 && kind !== 'bore' ? 2 : 0)
    if (score < 2.2) {
      return null
    }
    return {
      id: 0,
      kind,
      name: hint?.name ?? '',
      size: '',
      at: path[mid]!.clone(),
      dir: p_
        .subVectors(path[Math.min(path.length - 1, mid + 2)]!, path[Math.max(0, mid - 2)]!)
        .normalize()
        .clone(),
      r: thin,
      path,
      mid,
      score,
      feature: hint?.feature,
    }
  }

  private *search(): Steps {
    const { world, solid } = this
    const { top, plan, part } = world
    const found: Array<Gap> = []
    const LEAST = 0.5
    const add = (g: Gap | null) => {
      if (g) {
        found.push(g)
      }
    }
    const flat = Array.from(
      { length: 8 },
      (_, i) => new Vector3(Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8), 0),
    )
    // Everything with a hole in it.
    for (const f of plan.features) {
      yield
      if (/hole|bore|shaft|undercut/.test(f.kind) && f.r > LEAST) {
        const p = f.at.clone().addScaledVector(f.up, -Math.min(f.depth !== 0 ? f.depth : 2, 40) * 0.5)
        if (f.through) {
          add(this.attempt(p, f.up, LEAST, { kind: 'bore', feature: f }))
        }
      } else if (/slot|pocket|ledge|rib|wall/.test(f.kind) && Math.max(f.length, f.width) > 7) {
        for (const h of [1.6, 3.4]) {
          for (const d of flat) {
            if (Math.abs(d.dot(f.up)) < 0.5) {
              add(this.attempt(p_.copy(f.at).addScaledVector(f.up, h).clone(), d, LEAST, { feature: f }))
              yield
            }
          }
        }
      }
    }
    yield
    // Under every bridge, and between its towers.
    for (const b of top.bridges) {
      const along = new Vector3(b.b[0] - b.a[0], b.b[1] - b.a[1], 0).normalize()
      const across = new Vector3(-along.y, along.x, 0)
      for (const t of [0.5, 0.3, 0.7, 0.18, 0.82]) {
        for (const h of [-1.4, -2.6, -4.5]) {
          yield
          if (-h > b.deep) {
            continue
          }
          const s = b.long * t
          const p = new Vector3(b.a[0] + along.x * s, b.a[1] + along.y * s, b.a[2] + b.z(s) + h)
          add(this.attempt(p, across, LEAST, { kind: 'bridge', name: b.name }))
        }
      }
      if (b.top > 1.6) {
        for (const t of [0.5, 0.3]) {
          add(
            this.attempt(
              new Vector3(b.a[0] + along.x * b.long * t, b.a[1] + along.y * b.long * t, b.a[2] + b.z(b.long * t) + 1.1),
              along,
              LEAST,
              { kind: 'arch', name: b.name },
            ),
          )
        }
      }
    }
    // Down the streets, where houses stand close.
    const lanes = top.map.lanes.filter(
      (l) => l.kind === 'road' && l.path.length > 5 && !top.map.roads?.some((r) => r.tunnel && r.id === l.road),
    )
    for (let i = 0; i < lanes.length; i += Math.max(1, Math.floor(lanes.length / 90))) {
      yield
      const { pts } = lanes[i]!.path
      const k = Math.floor(pts.length / 2)
      const [a, b] = [pts[Math.max(0, k - 1)]!, pts[Math.min(pts.length - 1, k + 1)]!]
      d_.set(b[0] - a[0], b[1] - a[1], 0)
      if (d_.length() < 0.1) {
        continue
      }
      const g = this.attempt(new Vector3(pts[k]![0], pts[k]![1], pts[k]![2] + 1.3), d_.normalize().clone(), LEAST, {
        kind: 'street',
      })
      if (g && g.r < 2.2) {
        add(g)
      }
    }
    // And anywhere else there is little room.
    const tight: Array<number> = []
    this.clear.forEach((d, n) => {
      if (d > 0.7 && d < 2.8) {
        tight.push(n)
      }
    })
    const dirs = [
      ...flat,
      new Vector3(0, 0, 1),
      ...flat
        .filter((_, i) => i % 2 === 0)
        .flatMap((d) => [new Vector3(d.x, d.y, 0.8).normalize(), new Vector3(-d.x, -d.y, 0.8).normalize()]),
    ]
    let seed = 7
    const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < Math.min(1500, tight.length); i++) {
      if (i % 4 === 0) {
        yield
      }
      const n = tight[Math.floor(dice() * tight.length)]!
      const p = this.cellAt(
        n % this.nx,
        Math.floor(n / this.nx) % this.ny,
        Math.floor(n / this.nx / this.ny),
        new Vector3(),
      )
      let [best, long] = [-1, 9]
      for (let k = 0; k < dirs.length; k++) {
        const d = dirs[k]!
        const l = Math.min(solid.ray(p, d, 30, 0.16)?.d ?? 30, solid.ray(p, q_.copy(d).negate(), 30, 0.16)?.d ?? 30)
        if (l > long + 0.5) {
          long = l
          best = k
        }
      }
      if (best < 0 || found.some((f) => f.at.distanceTo(p) < 5 && Math.abs(f.dir.dot(dirs[best]!)) > 0.8)) {
        continue
      }
      const g = this.attempt(p, dirs[best]!, LEAST)
      if (g && (g.r < 2.6 || g.kind === 'bore' || g.kind === 'tunnel') && g.at.z > part.min.z - 6) {
        add(g)
      }
    }
    yield
    // The best of them, not two in one place.
    found.sort((a, b) => b.score - a.score)
    const kept: Array<Gap> = []
    for (const g of found) {
      if (kept.length >= 40) {
        break
      }
      if (
        kept.some(
          (k) =>
            k.at.distanceTo(g.at) < 9 ||
            (k.at.distanceTo(g.at) < 22 && k.path.some((q, i) => i % 6 === 0 && q.distanceTo(g.at) < 5)),
        )
      ) {
        continue
      }
      kept.push(g)
    }
    this.gaps = kept
    this.name()
  }
  /** What it says on the drawing, and what the pilots call it. */
  private name() {
    const { part, top } = this.world
    const used = new Set<string>()
    const pick = (list: Array<string>, i: number) => {
      for (let k = 0; k < list.length; k++) {
        const n = list[(i + k) % list.length]!
        if (!used.has(n)) {
          used.add(n)
          return n
        }
      }
      const n = `${list[i % list.length]!} ${used.size}`
      used.add(n)
      return n
    }
    const { seed } = this.world.plan
    this.gaps.forEach((g, i) => {
      g.id = i
      const mm = (g.r * 2) / part.scale
      const s = mm < 10 ? mm.toFixed(1) : mm.toFixed(0)
      g.size = g.kind === 'bore' && g.feature ? `Ø${((g.feature.r * 2) / part.scale).toFixed(1)} THRU` : `${s} mm`
      if (g.name && !used.has(g.name)) {
        used.add(g.name)
        return
      }
      const near = top.places.find((p) => Math.hypot(p.x - g.at.x, p.y - g.at.y) < p.r + 3 && /^[A-Z]/.test(p.is))
      if (near && g.kind !== 'street' && !used.has(near.is) && near.is.length < 26) {
        used.add(near.is)
        g.name = near.is
        return
      }
      g.name = pick(NAMES[g.kind], (seed >>> 3) + i * 7)
    })
  }
}
const UP = new Vector3(0, 0, 1)
const NAMES: Record<GapKind, Array<string>> = {
  bore: [
    'The Big Bore',
    'Go Gauge',
    'The Plunge Rough',
    'Reamer’s Regret',
    'Through All',
    'The Drain',
    'Bull’s Eye',
    'The Pilot Hole',
  ],
  tunnel: ['The Boring Bar', 'Coolant Line', 'The Throat', 'Gun Drill', 'The Undercut', 'Letterbox', 'The Keyhole'],
  canyon: [
    'Chatter Canyon',
    'The Slot',
    'Pocket Change',
    'Wall to Wall',
    'The Finishing Pass',
    'Burr Alley',
    'The Kerf',
    'Narrow Escape',
    'Two Thou Gorge',
    'The Vise',
    'Deflection Gap',
    'The Dovetail',
  ],
  bridge: ['Under the Bridge', 'The Low Road', 'Troll Clearance', 'Mind the Deck', 'The Underpass', 'Keel Haul'],
  street: [
    'Main Street',
    'Laundry Lane',
    'Rush Hour',
    'Window Shopping',
    'Shortcut',
    'Door to Door',
    'The Milk Run',
    'Gutter Ball',
  ],
  arch: ['The Overhang', 'Low Ceiling', 'Duck', 'The Lintel', 'Under the Table', 'Headroom', 'The Eaves'],
}
