import { must, or } from '../../core/must'
import { flip } from './base'
import { type Curve, free, type Kit, type Link, type Span, span, STEEP } from './pieces'
import { cellAt, distances, ground, NONE, solid } from './terrain'

/*
 * Looks for the best trip along the curves of a part. A trip goes along a curve, takes a link to the next, and so on. It is
 * worth what is on the way: a spiral down a bore, a bridge over its own road, a slalom between posts. Plain road is only
 * there to get from one to the next. Lengths in `u` unless it says otherwise.
 */

/** Steepest a ledge gets, and how far over another road a road has to be. */
const LEDGE = 0.25
const OVER = 2.25
const CLEAR = 1.95
/** How long a trip should be. */
const LONG = [88, 125]

export interface Leg {
  /** Curve it follows, or -1 for a link. */
  curve: number
  dir: 1 | -1
  /** First and last sample on the curve, counted on from the first. */
  i: number
  n: number
  z0: number
  z1: number
  link: Link | null
  span: Span | null
  /** Where in the trip it starts and ends, in samples. */
  from: number
  to: number
  /** Through metal, in a hole drilled for it. */
  bored?: boolean | undefined
}
export type Feat =
  | 'spiral'
  | 'bore'
  | 'plunge'
  | 'mountain'
  | 'lap'
  | 'slalom'
  | 'canyon'
  | 'shelf'
  | 'rim'
  | 'hole'
  | 'bridge'
  | 'over'
  | 'fall'
  | 'summit'
  | 'gate'
  | 'drill'
  | 'helix'
  | 'thread'
  | 'teeth'
  | 'shoulder'
const FEATS: Array<Feat> = [
  'spiral',
  'bore',
  'plunge',
  'mountain',
  'lap',
  'slalom',
  'canyon',
  'shelf',
  'rim',
  'hole',
  'bridge',
  'over',
  'fall',
  'summit',
  'gate',
  'drill',
  'helix',
  'thread',
  'teeth',
  'shoulder',
]
/** What every block has: an outside, an edge and a step. */
const COMMON = new Set<Feat>(['mountain', 'rim', 'shelf', 'summit', 'helix', 'bridge'])
interface Piece {
  type: Feat
  value: number
  from: number
  to: number
  /** What it goes along, for telling maps apart. */ what: string
}
/** What was measured of a trip, for judging it and for telling people about it. */
export interface Notes {
  length: number
  value: number
  plain: number
  pins: number
  short: number
  apart: number
  overs: number
  spread: number
  passed: number
  rim: number
  bends: number
  straight: number
  circle: number
  own: number
  cover?: number
  px?: number
  start?: number
  end?: number
  bare?: number
  floats?: number
  clips?: number
}
export interface Trip {
  x: Array<number>
  y: Array<number>
  z: Array<number>
  /** Where the wall faces while it goes straight down one; else NaN. */
  w: Array<number>
  legs: Array<Leg>
  pieces: Array<Piece>
  score: number
  notes: Notes
}
interface State {
  x: Array<number>
  y: Array<number>
  z: Array<number>
  w: Array<number>
  legs: Array<Leg>
  curve: number
  dir: 1 | -1
  i: number
  at: number
  /** Bounds of every two dozen samples. */ box: Array<number>
}

const step = (c: Curve, i: number, k: number) =>
  c.closed ? (((i + k) % c.pts.length) + c.pts.length) % c.pts.length : i + k

export class Tours {
  private readonly reach: Array<Int32Array>
  /** How big the part is on this sheet, in play units. */
  private readonly extent: [number, number]
  readonly marks: Array<{ x: number; y: number; r: number }> = []
  private readonly far: Float32Array
  /** Next to nothing on it: round the outside is all there is. */
  readonly bare: boolean
  private readonly outside = (x: number, y: number) => {
    const k = cellAt(this.kit.s, x, y)
    return k < 0 || this.far[k]! < 1.7 * this.kit.u
  }
  readonly kit: Kit
  readonly r: () => number
  constructor(kit: Kit, r: () => number) {
    this.kit = kit
    this.r = r
    const { nx, top, g } = kit.s
    let [x0, x1, y0, y1] = [1e9, -1e9, 1e9, -1e9]
    for (let k = 0; k < top.length; k++) {
      if (top[k]! > NONE) {
        ;[x0, x1, y0, y1] = [
          Math.min(x0, k % nx),
          Math.max(x1, k % nx),
          Math.min(y0, Math.floor(k / nx)),
          Math.max(y1, Math.floor(k / nx)),
        ]
      }
    }
    this.extent = [(x1 - x0) * g, kit.s.round !== 0 ? kit.s.round : (y1 - y0) * g]
    const { u } = kit
    const { ny } = kit.s
    // What is small enough to go round, once each.
    for (const c of kit.curves) {
      if (c.kind === 'pin' || !c.closed || c.r > 6.5 || c.round < 0.5) {
        continue
      }
      if (this.marks.every((m) => Math.hypot(m.x - c.c[0], m.y - c.c[1]) > 1.2 * u)) {
        this.marks.push({ x: c.c[0], y: c.c[1], r: (c.r + 1.6) * u })
      }
    }
    const none = Uint8Array.from(top, (z) => (z > NONE ? 0 : 1))
    // A hole is not outside.
    const out = new Uint8Array(none.length)
    const stack = [0]
    out[0] = 1
    while (stack.length !== 0) {
      const k = must(stack.pop())
      const x = k % nx
      for (const m of [x > 0 ? k - 1 : -1, x < nx - 1 ? k + 1 : -1, k - nx, k + nx]) {
        if (m >= 0 && m < nx * ny && (none[m] ?? 0) !== 0 && (out[m] ?? 0) === 0) {
          out[m] = 1
          stack.push(m)
        }
      }
    }
    this.far = distances(out, nx, ny, g)
    let hole = 0
    for (let k = 0; k < none.length; k++) {
      if ((none[k] ?? 0) !== 0 && (out[k] ?? 0) === 0) {
        hole += g * g
      }
    }
    this.bare =
      this.marks.length === 0 &&
      hole < u * u &&
      !kit.curves.some((c) => c.kind === 'gate' && !c.bored) &&
      kit.curves.filter((c) => c.kind !== 'pin' && c.kind !== 'gate').length < 6
    // How far on one can go from each sample, both ways.
    this.reach = kit.curves.flatMap((c) =>
      ([1, -1] as const).map((dir) => {
        const N = c.pts.length
        const out = new Int32Array(N)
        let run = 0
        for (let q = 0; q < N * 2; q++) {
          const k = dir > 0 ? (((N - 1 - q) % N) + N) % N : q % N
          if (q === N && !c.closed) {
            break
          }
          run = (c.ok[k] ?? 0) !== 0 ? run + 1 : 0
          out[k] = Math.min(run, N * 4)
        }
        if (c.closed && c.ok.every((x) => x)) {
          out.fill(N * 4)
        }
        return out
      }),
    )
  }

  private boxes(s: State) {
    const { box } = s
    while ((box.length / 4 + 1) * 24 <= s.x.length) {
      const k = box.length * 6
      let [a, b, c, d] = [1e9, -1e9, 1e9, -1e9]
      for (let i = k; i < k + 24; i++) {
        a = Math.min(a, s.x[i]!)
        b = Math.max(b, s.x[i]!)
        c = Math.min(c, s.y[i]!)
        d = Math.max(d, s.y[i]!)
      }
      box.push(a, b, c, d)
    }
    return box
  }
  /** Whether new road would run into what is there. `need`, if given, gets the height it would have to be at instead. */
  private hits(s: State, x: Array<number>, y: Array<number>, z: Array<number>, need?: Float64Array) {
    const {
      u,
      h,
      s: { round },
    } = this.kit
    const near = (CLEAR * u) ** 2
    const [over, wide] = [OVER * u, CLEAR * u]
    const n = s.x.length
    const back = Math.round((3.4 * u) / h)
    const [X, Y, Z] = [s.x, s.y, s.z]
    let any = false
    let [x0, x1, y0, y1] = [1e9, -1e9, 1e9, -1e9]
    for (let a = 0; a < x.length; a++) {
      ;[x0, x1, y0, y1] = [Math.min(x0, x[a]!), Math.max(x1, x[a]!), Math.min(y0, y[a]!), Math.max(y1, y[a]!)]
    }
    const S = 24
    const box = this.boxes(s)
    const pair = (a: number, qx: number, qy: number, qz: number) => {
      const dx = qx - x[a]!
      if (dx > wide || dx < -wide) {
        return false
      }
      let dy = qy - y[a]!
      if (round !== 0) {
        dy -= Math.round(dy / round) * round
      }
      if (dx * dx + dy * dy > near || Math.abs(qz - z[a]!) > over) {
        return false
      }
      if (!need) {
        return true
      }
      need[a] = Math.max(need[a]!, qz + over + 0.05 * u)
      any = true
      return false
    }
    for (let k = 0; k * S < n; k++) {
      if (
        round === 0 &&
        k * 4 + 3 < box.length &&
        (box[k * 4]! > x1 + wide ||
          box[k * 4 + 1]! < x0 - wide ||
          box[k * 4 + 2]! > y1 + wide ||
          box[k * 4 + 3]! < y0 - wide)
      ) {
        continue
      }
      for (let b = k * S; b < Math.min(n, (k + 1) * S); b += 3) {
        for (let a = Math.max(0, b - n + back + 1); a < x.length; a += 2) {
          if (pair(a, X[b]!, Y[b]!, Z[b]!)) {
            return true
          }
        }
      }
    }
    for (let a = back; a < x.length; a += 2) {
      for (let b = 0; b < a - back; b += 3) {
        if (pair(a, x[b]!, y[b]!, z[b]!)) {
          return true
        }
      }
    }
    return any
  }

  start(curve: number, dir: 1 | -1, i: number, z: number): State {
    const c = this.kit.curves[curve]!
    return { x: [c.pts[i]![0]], y: [c.pts[i]![1]], z: [z], w: [NaN], legs: [], curve, dir, i, at: z, box: [] }
  }

  /** Along the curve to a sample `n` on, and to another height. */
  private ride(s: State, n: number, z1: number): boolean {
    if (n === 0) {
      return Math.abs(z1 - s.at) < 1e-3
    }
    const { u, h, curves } = this.kit
    const c = curves[s.curve]!
    if (this.reach[s.curve * 2 + (s.dir < 0 ? 1 : 0)]![s.i]! <= n) {
      return false
    }
    if (Math.abs(z1 - s.at) > n * h * LEDGE) {
      return false
    }
    const [x, y, z]: [Array<number>, Array<number>, Array<number>] = [[], [], []]
    for (let k = 1; k <= n; k++) {
      const j = step(c, s.i, k * s.dir)
      if (j < 0 || j >= c.pts.length) {
        return false
      }
      const t = k / n
      const v = s.at + (z1 - s.at) * t
      if (c.low && c.low[j]! > v + 0.12 * u) {
        return false
      }
      x.push(c.pts[j]![0])
      y.push(c.pts[j]![1])
      z.push(v)
    }
    if (this.hits(s, x, y, z)) {
      return false
    }
    this.put(s, x, y, z, {
      curve: s.curve,
      dir: s.dir,
      i: s.i,
      n,
      z0: s.at,
      z1,
      link: null,
      span: null,
      bored: c.bored,
    })
    s.i = step(c, s.i, n * s.dir)
    s.at = z1
    return true
  }
  private put(
    s: State,
    x: Array<number>,
    y: Array<number>,
    z: Array<number>,
    leg: Omit<Leg, 'from' | 'to'>,
    w?: Array<number>,
  ) {
    const from = s.x.length - 1
    s.x.push(...x)
    s.y.push(...y)
    s.z.push(...z)
    s.w.push(...(w ?? x.map(() => NaN)))
    s.legs.push({ ...leg, from, to: s.x.length - 1 })
  }
  private cross(s: State, l: Link): boolean {
    const { u, h, curves, s: sheet } = this.kit
    const [[x0, y0], [x1, y1]] = [curves[l.a]!.pts[l.i]!, curves[l.b]!.pts[l.j]!]
    const run = span(sheet, u, x0, y0, l.za, x1, y1, l.zb)
    if (!run) {
      return false
    }
    const len = Math.hypot(x1 - x0, y1 - y0)
    const n = Math.max(1, Math.round(len / h))
    const x: Array<number> = []
    const y: Array<number> = []
    const z: Array<number> = []
    const w: Array<number> = []
    const m = run.z.length - 1
    const flatAt = (t: number) => {
      const f = Math.min(m - 1e-6, t * m)
      return run.z[Math.floor(f)]! * (1 - (f % 1)) + run.z[Math.floor(f) + 1]! * (f % 1)
    }
    if (run.kind === 'fall') {
      const put = (t: number, v: number, side: number) => {
        x.push(x0 + (x1 - x0) * t)
        y.push(y0 + (y1 - y0) * t)
        z.push(v)
        w.push(side)
      }
      const a = Math.atan2(y1 - y0, x1 - x0)
      const face = l.za > l.zb ? a : a + Math.PI
      const before = Math.floor((run.drop * len) / h)
      for (let k = 1; k <= before; k++) {
        put((k * h) / len, l.za, NaN)
      }
      const steps = Math.max(2, Math.round(Math.abs(l.zb - l.za) / h))
      for (let k = 0; k <= steps; k++) {
        put(run.drop, l.za + ((l.zb - l.za) * k) / steps, face)
      }
      const after = Math.max(1, Math.round(((1 - run.drop) * len) / h))
      for (let k = 1; k <= after; k++) {
        put(run.drop + ((1 - run.drop) * k) / after, l.zb, NaN)
      }
    } else {
      for (let k = 1; k <= n; k++) {
        x.push(x0 + ((x1 - x0) * k) / n)
        y.push(y0 + ((y1 - y0) * k) / n)
        z.push(flatAt(k / n))
        w.push(NaN)
      }
    }
    let kind: Span = run.kind
    if (this.hits(s, x, y, z)) {
      // In the way of its own road: over it, if there is the length to climb.
      if (run.kind === 'fall' || len < 9 * u) {
        return false
      }
      const need = new Float64Array(x.length).fill(NONE)
      this.hits(s, x, y, z, need)
      const lift = (len / n) * STEEP
      const top = Array.from(z, (v, k) => Math.max(v, need[k]!))
      for (let k = 1; k < n; k++) {
        top[k] = Math.max(top[k]!, top[k - 1]! - lift)
      }
      for (let k = n - 2; k >= 0; k--) {
        top[k] = Math.max(top[k]!, top[k + 1]! - lift)
      }
      if (top[0]! > z[0]! + 0.1 * u || top[n - 1]! > z[n - 1]! + 0.02 * u) {
        return false
      }
      const [tx, ty] = [(x1 - x0) / len, (y1 - y0) / len]
      for (let k = 0; k < n; k += 2) {
        if (!free(sheet, x[k]!, y[k]!, top[k]!, tx, ty, u)) {
          return false
        }
      }
      top.forEach((v, k) => (z[k] = v))
      if (this.hits(s, x, y, z)) {
        return false
      }
      kind = 'hump'
    }
    this.put(s, x, y, z, { curve: -1, dir: 1, i: 0, n: x.length, z0: l.za, z1: l.zb, link: l, span: kind }, w)
    Object.assign(s, { curve: l.b, dir: l.db, i: l.j, at: l.zb })
    return true
  }
  /** From a crest onto its ledge or back up. */
  private blend(s: State): boolean {
    const { u, h, curves } = this.kit
    const A = curves[s.curve]!
    if (!A.pair) {
      return false
    }
    const B = curves[A.pair.curve]!
    if (Math.abs(s.at - B.z) > 0.02 * u) {
      return false
    }
    const n = Math.round((4.4 * u) / h)
    const [x, y, z]: [Array<number>, Array<number>, Array<number>] = [[], [], []]
    let last = -1
    let way = 0
    for (let k = 1; k <= n; k++) {
      const i = step(A, s.i, k * s.dir)
      if (i < 0 || i >= A.pts.length || (A.ok[i] ?? 0) === 0) {
        return false
      }
      const j = A.pair.near[i]!
      if (j < 0) {
        return false
      }
      const t = k / n
      const e = t * t * (3 - 2 * t)
      x.push(A.pts[i]![0] * (1 - e) + B.pts[j]![0] * e)
      y.push(A.pts[i]![1] * (1 - e) + B.pts[j]![1] * e)
      z.push(s.at)
      way += A.tan[i]![0] * B.tan[j]![0] + A.tan[i]![1] * B.tan[j]![1]
      last = j
    }
    if ((B.ok[last] ?? 0) === 0 || this.hits(s, x, y, z)) {
      return false
    }
    const db = way > 0 ? s.dir : flip(s.dir)
    this.put(s, x, y, z, { curve: -1, dir: 1, i: 0, n, z0: s.at, z1: s.at, link: null, span: 'blend' })
    Object.assign(s, { curve: B.id, dir: db, i: last })
    return true
  }

  /** One more curve and link. */
  private grow(s: State): boolean {
    const { curves, links, h, u } = this.kit
    const { r } = this
    const c = curves[s.curve]!
    const N = c.pts.length
    const can = this.reach[s.curve * 2 + (s.dir < 0 ? 1 : 0)]![s.i]!
    const left = Math.round(((LONG[1]! - this.length(s)) * u * this.thin(s)) / h)
    if (left < 8) {
      return false
    }
    const ways: Array<{ n: number; l: Link | null; w: number }> = []
    if (c.pair && r() < 0.75) {
      const n = Math.floor((r() < 0.4 ? 0 : r() * r()) * Math.min(can, left, (30 * u * this.thin(s)) / h))
      ways.push({ n, l: null, w: c.kind === 'crest' ? 5 : 2 })
    }
    for (const l of links[s.curve * 2 + (s.dir < 0 ? 1 : 0)]!) {
      let n = (l.i - s.i) * s.dir
      if (c.closed) {
        n = ((n % N) + N) % N
      }
      if (n < 0) {
        continue
      }
      const need = Math.abs(l.za - s.at) / LEDGE / h
      while (c.closed && c.kind === 'ledge' && n < need) {
        n += N
      }
      if (
        c.kind === 'ledge' &&
        c.closed &&
        N * h < 60 * u &&
        n < N * 0.7 &&
        r() < 0.4 &&
        Math.abs(l.za - s.at) > 2.4 * u
      ) {
        n += N
      }
      if (n >= can || n > left || n < need) {
        continue
      }
      const some = curves[l.b]!
      let w = { level: 1, bridge: 3, ramp: 2.2, fall: 2.5, blend: 1, hump: 1 }[l.kind]
      if (some.kind === 'gate' || c.kind === 'gate') {
        w *= 6
      }
      if (some.kind === 'helix') {
        w *= 1.6
      }
      if (some.kind === 'pin') {
        w *= 0.45
      }
      if (some.kind === 'ledge') {
        w *= 2
      }
      if (some.kind === 'foot' && some.boss) {
        w *= 1.6
      }
      if (c.kind === 'pin' && n * h > c.r * u * 4.4) {
        w *= 0.3
      }
      w *= 1 / (1 + l.len * 0.05)
      if (n * h < 0.8 * u && s.legs.length !== 0) {
        w *= 0.4
      }
      ways.push({ n, l, w })
    }
    for (let tries = 0; tries < 7 && ways.length !== 0; tries++) {
      const all = ways.reduce((a, b) => a + b.w, 0)
      let q = r() * all
      let k = 0
      while (k < ways.length - 1 && (q -= ways[k]!.w) > 0) {
        k++
      }
      const way = ways.splice(k, 1)[0]!
      const mark = this.save(s)
      if (
        this.ride(s, way.n, way.l ? way.l.za : c.kind === 'ledge' ? c.z : s.at) &&
        (way.l ? this.cross(s, way.l) : this.blend(s))
      ) {
        return true
      }
      this.undo(s, mark)
    }
    return false
  }
  private readonly save = (s: State) => ({
    n: s.x.length,
    legs: s.legs.length,
    curve: s.curve,
    dir: s.dir,
    i: s.i,
    at: s.at,
  })
  private undo(s: State, m: ReturnType<Tours['save']>) {
    s.x.length = s.y.length = s.z.length = s.w.length = m.n
    s.legs.length = m.legs
    s.box.length = Math.min(s.box.length, Math.floor(m.n / 24) * 4)
    Object.assign(s, { curve: m.curve, dir: m.dir, i: m.i, at: m.at })
  }
  private readonly length = (s: State) => {
    const {
      u,
      h,
      s: { round },
    } = this.kit
    if (round === 0) {
      return ((s.x.length - 1) * h) / u
    }
    // The sheet of a shaft is true to size at one radius: round a thin end it is shorter than it looks.
    const r = round / Math.PI / 2
    let sum = 0
    for (let i = 1; i < s.x.length; i++) {
      sum += Math.hypot(s.x[i]! - s.x[i - 1]!, ((s.y[i]! - s.y[i - 1]!) * s.z[i]!) / r)
    }
    return sum / u
  }

  /** How much longer than it is a way round looks here. */
  private readonly thin = (s: State) =>
    this.kit.s.round !== 0 ? Math.max(1, this.kit.s.round / Math.PI / 2 / Math.max(1, s.at)) : 1

  /** On along the last curve as far as is good. */
  private finish(s: State) {
    const { h, u, curves } = this.kit
    const c = curves[s.curve]!
    const most = Math.min(
      this.reach[s.curve * 2 + (s.dir < 0 ? 1 : 0)]![s.i]! - 1,
      Math.round(((LONG[1]! - this.length(s)) * u * this.thin(s)) / h),
      c.pts.length - 1,
    )
    for (let n = Math.floor(most * (0.4 + this.r() * 0.6)); n > 4; n = Math.floor(n * 0.7)) {
      // A ledge ends lower, where there is something to stand on.
      const low = c.stops.filter((z) => z < s.at - 1e-3 && s.at - z < n * h * LEDGE)
      const mark = this.save(s)
      if (this.ride(s, n, c.kind === 'ledge' && low.length !== 0 ? low[Math.floor(this.r() * low.length)]! : s.at)) {
        return
      }
      this.undo(s, mark)
    }
  }
  private walk(s: State) {
    while (s.legs.length < 40 && this.length(s) < LONG[0]! && this.grow(s)) {
      // Each step is a leg more.
    }
    this.finish(s)
    return s
  }

  /** How much each kind is liked at the moment: every group of trips is after something else. */
  private taste: Partial<Record<Feat, number>> = {}
  /** Best trips so far; the next group stays away from them. */
  private readonly found: Array<Trip> = []

  search(groups: number, tries: number, rounds: number): Array<Trip> {
    const { r, found } = this
    const { u } = this.kit
    const open = this.kit.curves.filter((c) => c.kind !== 'pin')
    if (open.length === 0) {
      return []
    }
    for (let g = 0; g < groups; g++) {
      this.taste = Object.fromEntries(FEATS.map((f) => [f, r() < 0.4 ? 0.35 : 0.6 + r() * 1.3]))
      const far = (t: Trip) => found.reduce((a, o) => Math.max(a, alike(o, t)), 0)
      let pool: Array<{ t: Trip; v: number }> = []
      const least = () => (pool.length < 24 ? -1e9 : pool[23]!.v)
      const keep = (t: Trip | null, from?: { t: Trip; v: number }) => {
        if (!t) {
          return
        }
        const v = t.score - Math.max(0, far(t) - 0.25) * 45
        // A better version of the same trip takes its place.
        if (from && v > from.v && pool.includes(from)) {
          pool[pool.indexOf(from)] = { t, v }
        } else if (pool.length < 24 || v > pool[pool.length - 1]!.v) {
          pool.push({ t, v })
        } else {
          return
        }
        pool.sort((a, b) => b.v - a.v)
        pool = pool.slice(0, 24)
      }
      for (let k = 0; k < tries; k++) {
        const c = open[Math.floor(r() * open.length)]!
        const i = Math.floor(r() * c.pts.length)
        const z = c.stops[Math.floor(r() * c.stops.length)]!
        if ((c.ok[i] ?? 0) === 0 || (c.low && c.low[i]! > z + 0.1 * u)) {
          continue
        }
        keep(this.rate(this.walk(this.start(c.id, r() < 0.5 ? 1 : -1, i, z)), least()))
      }
      // Back to somewhere on the way, and on from there differently; or the other way round first.
      for (let k = 0; k < rounds && pool.length !== 0; k++) {
        const o = pool[Math.floor(r() ** 1.6 * pool.length)]!
        const s = this.cut(r() < 0.4 ? this.turn(o.t) : o.t, r())
        if (s) {
          keep(this.rate(this.walk(s), least()), o)
        }
      }
      this.taste = {}
      if (pool.length === 0) {
        continue
      }
      // What it is worth to anybody.
      const t = this.rate({ ...pool[0]!.t, curve: 0, dir: 1, i: 0, at: 0, box: [] })
      if (t) {
        found.push(t)
      }
    }
    return found.sort((a, b) => b.score - a.score)
  }
  /** The first part of a trip, ready to go on. */
  private cut(t: Pick<Trip, 'x' | 'y' | 'z' | 'w' | 'legs'>, share: number): State | null {
    const at = t.legs.map((l, i) => (l.curve < 0 && i !== 0 ? i : -1)).filter((i) => i > 0)
    if (at.length === 0) {
      return null
    }
    const k = at[Math.floor(share * at.length)]!
    const l = t.legs[k]!
    const next = t.legs[k + 1]
    const s: State = {
      x: t.x.slice(0, l.to + 1),
      y: t.y.slice(0, l.to + 1),
      z: t.z.slice(0, l.to + 1),
      w: t.w.slice(0, l.to + 1),
      legs: t.legs.slice(0, k + 1),
      curve: 0,
      dir: 1,
      i: 0,
      at: l.z1,
      box: [],
    }
    if (l.link) {
      Object.assign(s, { curve: l.link.b, dir: l.link.db, i: l.link.j })
    } else if (next && next.curve >= 0) {
      Object.assign(s, { curve: next.curve, dir: next.dir, i: next.i })
    } else {
      return null
    }
    return s
  }
  private turn(t: Trip): Pick<Trip, 'x' | 'y' | 'z' | 'w' | 'legs'> {
    const n = t.x.length - 1
    const { curves } = this.kit
    return {
      x: [...t.x].reverse(),
      y: [...t.y].reverse(),
      z: [...t.z].reverse(),
      w: [...t.w].reverse(),
      legs: [...t.legs].reverse().map((l) => ({
        ...l,
        dir: flip(l.dir),
        i: l.curve < 0 ? 0 : step(curves[l.curve]!, l.i, l.n * l.dir),
        z0: l.z1,
        z1: l.z0,
        from: n - l.to,
        to: n - l.from,
        link: l.link && {
          ...l.link,
          a: l.link.b,
          b: l.link.a,
          i: l.link.j,
          j: l.link.i,
          da: flip(l.link.db),
          db: flip(l.link.da),
          za: l.link.zb,
          zb: l.link.za,
        },
      })),
    }
  }

  /** What is on the way, and what it is all worth. */
  rate(s: State, least = -1e9): Trip | null {
    const { kit } = this
    const { u, h, curves, s: sheet } = kit
    const length = this.length(s)
    if (length < 40) {
      return null
    }
    const pieces: Array<Piece> = []
    const add = (type: Feat, value: number, from: number, to: number, what: string) =>
      value > 0 && pieces.push({ type, value, from, to, what })
    const legs = s.legs
    // Nobody lands in a hole, and nobody lives in one.
    if ([legs[0], legs[legs.length - 1]].some((l) => l && l.curve >= 0 && curves[l.curve]!.kind === 'gate')) {
      return null
    }
    const what = (c: Curve) => `${Math.round(c.c[0] / u / 1.5)},${Math.round(c.c[1] / u / 1.5)},${Math.round(c.r)}`
    let plain = 0
    let pins = 0
    let short = 0
    let bends = 0
    let stale = 0
    const seen = new Set<string>()
    const levels = new Set<number>()
    let chain: Array<{ side: number; c: Curve; leg: Leg }> = []
    const slalom = () => {
      if (chain.length > 1 && new Set(chain.map((x) => what(x.c))).size > 1) {
        add(
          'slalom',
          3 + chain.length * 2.6,
          chain[0]!.leg.from,
          chain[chain.length - 1]!.leg.to,
          chain.map((x) => what(x.c)).join('+'),
        )
      }
      chain = []
    }
    for (const l of legs) {
      const len = ((l.to - l.from) * h) / u
      if (l.curve < 0) {
        // Beside a wall it is a ledge, whatever is below.
        if (
          l.span === 'bridge' &&
          must(l.link, 'link').gap > 2 &&
          must(l.link, 'link').deep > 0.9 &&
          this.sides(l, s, -0.8)[2] > 0.5
        ) {
          plain += len * 0.8
        } else if (l.span === 'bridge' && must(l.link, 'link').gap > 2 && must(l.link, 'link').deep > 0.9) {
          add(
            'bridge',
            this.bare
              ? 1
              : 3.5 +
                  Math.min(5, must(l.link, 'link').gap * 0.5) +
                  Math.min(2, must(l.link, 'link').deep * 0.3) -
                  Math.max(0, must(l.link, 'link').gap - 11) * 0.5,
            l.from,
            l.to,
            'b',
          )
        } else if (l.span === 'fall') {
          add('fall', 5 + Math.min(4, must(l.link, 'link').deep * 0.5), l.from, l.to, 'f')
        } else if (l.span === 'hump') {
          add('bridge', 6, l.from, l.to, 'h')
        } else if (l.span === 'level') {
          plain += len
        }
        continue
      }
      const c = curves[l.curve]!
      const turn = this.angle(c, l)
      const rise = Math.abs(l.z1 - l.z0) / u
      if (l.n * h < 0.7 * u) {
        short++
      }
      if (c.kind !== 'pin' && Math.abs(turn) > 1.4) {
        bends += Math.min(2, Math.abs(turn) / 2.6)
      }
      if (c.kind === 'pin') {
        pins++
        plain += len
        const last = chain[chain.length - 1]
        if (last && last.side !== Math.sign(turn)) {
          continue
        }
        slalom()
        continue
      }
      if (len > 2.5) {
        seen.add(what(c))
        levels.add(Math.round(l.z1 / u))
      }
      if (c.kind === 'gate') {
        slalom()
        add(c.bored ? 'drill' : 'gate', c.bored ? 11 : 12, l.from, l.to, what(c))
        continue
      }
      if (c.kind === 'helix') {
        slalom()
        if (len > 8) {
          add('helix', Math.min(9, len * 0.16), l.from, l.to, what(c))
        } else {
          plain += len
        }
        continue
      }
      if (c.kind === 'ledge') {
        slalom()
        if (sheet.round !== 0) {
          if (rise > 1.2) {
            add('shoulder', Math.min(10, len * 0.3 + rise), l.from, l.to, what(c))
          } else {
            plain += len * 0.7
          }
        } else if (rise > 1.2 && c.boss && c.r < 9 && c.r * u < 0.3 * Math.min(...this.extent)) {
          add('spiral', Math.min(15, (Math.abs(turn) / 6.28) * 9 + rise * 0.6), l.from, l.to, what(c))
        } else if (rise > 1.2 && !c.boss && c.r < 6) {
          add(
            c.round > 0.8 ? 'bore' : 'plunge',
            Math.min(17, (Math.abs(turn) / 6.28) * 10 + rise * 0.6),
            l.from,
            l.to,
            what(c),
          )
        } else if (!c.boss) {
          if (rise > 1.5) {
            add('plunge', Math.min(9, len * 0.25 + rise * 0.9), l.from, l.to, what(c))
          } else {
            plain += len * 0.7
          }
        } else if (rise > 1.5) {
          add(
            'mountain',
            Math.min(this.bare ? 18 : 10, len * 0.2 + rise * 0.7 + Math.abs(turn) * 0.5),
            l.from,
            l.to,
            what(c),
          )
        } else {
          plain += len * 0.8
        }
        continue
      }
      // Round something: a full lap, or one gate of a slalom.
      const round = c.boss && c.r < 7
      if (round && Math.abs(turn) > 4.2) {
        slalom()
        add(c.kind === 'crest' ? 'hole' : 'lap', 3.5 + Math.min(3, Math.abs(turn) * 0.4), l.from, l.to, what(c))
        continue
      }
      if (round && Math.abs(turn) > 0.9) {
        const last = chain[chain.length - 1]
        if (last && last.side === Math.sign(turn)) {
          slalom()
        }
        chain.push({ side: Math.sign(turn), c, leg: l })
        continue
      }
      slalom()
      const [wall, drop] = this.sides(l, s)
      if (c.kind === 'foot') {
        if (wall * len > 6) {
          add('canyon', Math.min(18, wall * len * 0.5), l.from, l.to, what(c))
        } else if (drop * len > 5) {
          add('shelf', Math.min(6, drop * len * 0.3), l.from, l.to, what(c))
        } else {
          plain += len * 0.6
        }
      } else if (drop * len > 5) {
        add('rim', Math.min(6, drop * len * 0.3), l.from, l.to, what(c))
      } else {
        plain += len * 0.7
      }
    }
    slalom()
    // Over the teeth of a gear, or a thread.
    if (sheet.rough) {
      for (let i = 0, from = -1, gone = 0; i < s.x.length; i += 2) {
        const k = cellAt(sheet, s.x[i]!, s.y[i]!)
        if (k >= 0 && (sheet.rough[k] ?? 0) !== 0 && Math.abs(sheet.top[k]! - s.z[i]!) < 0.4 * u) {
          if (from < 0) {
            from = i
          }
          gone = 0
          if (i + 2 < s.x.length) {
            continue
          }
        } else if (from < 0 || (++gone < 8 && i + 2 < s.x.length)) {
          continue
        }
        const len = ((i - from) * h) / u
        if (len > 5) {
          let deep = 0
          for (let q = from; q < i; q += 2) {
            if (sheet.rough[Math.max(0, cellAt(sheet, s.x[q]!, s.y[q]!))]! > 1) {
              deep++
            }
          }
          // On a thread, or over the teeth of a gear: there is only one part like that.
          const [type, most] = deep * 2 > (i - from) * 0.12 ? (['teeth', 16] as const) : (['thread', 30] as const)
          add(type, Math.min(most, 9 + len * 0.3), from, i, `${Math.round(s.z[from]! / u)}`)
          for (let q = pieces.length - 1; q >= 0; q--) {
            if (
              pieces[q]!.type === 'helix' &&
              (pieces[q]!.from + pieces[q]!.to) / 2 >= from &&
              (pieces[q]!.from + pieces[q]!.to) / 2 <= i
            ) {
              pieces.splice(q, 1)
            }
          }
        }
        from = -1
      }
    }
    // Not worth a closer look, whatever else is good about it.
    if (pieces.reduce((a, p) => a + p.value * Math.max(1, this.taste[p.type] ?? 1), 0) + 75 < least) {
      return null
    }
    // Over itself: a bridge with road below it is the best kind of bridge.
    let overs = 0
    const low = Math.min(...s.z) + OVER * u * 0.98
    this.boxes(s)
    for (const l of legs) {
      let over = false
      let [x0, x1, y0, y1, top] = [1e9, -1e9, 1e9, -1e9, -1e9]
      for (let i = l.from; i <= l.to; i++) {
        ;[x0, x1, y0, y1, top] = [
          Math.min(x0, s.x[i]!),
          Math.max(x1, s.x[i]!),
          Math.min(y0, s.y[i]!),
          Math.max(y1, s.y[i]!),
          Math.max(top, s.z[i]!),
        ]
      }
      if (top < low) {
        continue
      }
      const w = 0.4 * u
      for (let k = 0; k * 24 < s.x.length && !over; k++) {
        if (
          k * 4 + 3 < s.box.length &&
          (s.box[k * 4]! > x1 + w ||
            s.box[k * 4 + 1]! < x0 - w ||
            s.box[k * 4 + 2]! > y1 + w ||
            s.box[k * 4 + 3]! < y0 - w)
        ) {
          continue
        }
        for (let j = k * 24; j < Math.min(s.x.length, k * 24 + 24) && !over; j += 2) {
          for (let i = l.from; i <= l.to; i += 3) {
            if (s.z[i]! - s.z[j]! < OVER * u * 0.98 || (s.x[i]! - s.x[j]!) ** 2 + (s.y[i]! - s.y[j]!) ** 2 > w * w) {
              continue
            }
            // Across it, not along it.
            const [a, b, c, d] = [
              Math.max(0, i - 2),
              Math.min(s.x.length - 1, i + 2),
              Math.max(0, j - 2),
              Math.min(s.x.length - 1, j + 2),
            ]
            const [ax, ay, bx, by] = [s.x[b]! - s.x[a]!, s.y[b]! - s.y[a]!, s.x[d]! - s.x[c]!, s.y[d]! - s.y[c]!]
            if (Math.abs(ax * by - ay * bx) < 0.45 * Math.hypot(ax, ay) * Math.hypot(bx, by)) {
              continue
            }
            over = true
            break
          }
        }
      }
      if (!over) {
        continue
      }
      overs++
      const bridge = pieces.find((p) => p.type === 'bridge' && p.from === l.from)
      if (bridge) {
        bridge.type = 'over'
        bridge.value += 5
      }
    }
    // Up and down again over nothing: what was under it is gone.
    for (let k = pieces.length - 1; k >= 0; k--) {
      if (pieces[k]!.what === 'h' && pieces[k]!.type === 'bridge') {
        pieces.splice(k, 1)
        stale++
      }
    }
    // Long straight stretches are dull, whatever they go over.
    let straight = 0
    for (let i = 0, from = 0, a0 = NaN; i + 6 < s.x.length; i += 6) {
      const a = Math.atan2(s.y[i + 6]! - s.y[i]!, s.x[i + 6]! - s.x[i]!)
      if (Math.abs(Math.atan2(Math.sin(a - a0), Math.cos(a - a0))) < 0.16) {
        if (i + 12 < s.x.length) {
          continue
        }
      }
      straight += Math.max(0, ((i - from) * h) / u - (this.bare ? 13 : 9))
      from = i
      a0 = a
    }
    // The second of a kind is worth less.
    const counts = new Map<Feat, number>()
    let value = 0
    for (const p of [...pieces].sort((a, b) => b.value - a.value)) {
      const n = counts.get(p.type) ?? 0
      counts.set(p.type, n + 1)
      value += p.value * (this.taste[p.type] ?? 1) * [1, 0.55, 0.25, 0.1, 0][Math.min(4, n)]!
    }
    const last = s.x.length - 1
    const apart = Math.hypot(s.x[last]! - s.x[0]!, s.y[last]! - s.y[0]!) / u
    let score =
      value +
      counts.size * 1.5 +
      Math.min(6, seen.size) * 0.7 +
      Math.min(4, levels.size) * (sheet.round !== 0 ? 4 : 1.2)
    score -=
      Math.max(0, plain - length * 0.22) * 0.45 +
      Math.max(0, pins - 2) * 1.3 +
      short * 0.8 +
      Math.max(0, legs.length - 18) * 0.6
    score -= Math.max(0, LONG[0]! - length) * 0.4 + Math.max(0, 7 - apart) * 0.6
    if (pieces.length < 3) {
      score -= 6
    }
    score += Math.min(9, bends) * 1.6 - straight * 0.8 - stale * 9
    // Much of the part, not one corner of it.
    let [x0, x1, y0, y1] = [1e9, -1e9, 1e9, -1e9]
    for (let i = 0; i < s.x.length; i += 3) {
      ;[x0, x1, y0, y1] = [Math.min(x0, s.x[i]!), Math.max(x1, s.x[i]!), Math.min(y0, s.y[i]!), Math.max(y1, s.y[i]!)]
    }
    const [px, py] = this.extent
    const spread = (Math.min(1, (x1 - x0) / px) + Math.min(1, (y1 - y0) / py)) / 2
    score += Math.min(1, spread / 0.85) ** 1.5 * (sheet.round !== 0 ? 34 : 16)
    // Everything small that it passes: posts, bosses, bores. That is what makes a part this part.
    let passed = 0
    let rim = 0
    for (const m of this.marks) {
      for (let i = 0; i < s.x.length; i += 4) {
        if (
          Math.abs(s.x[i]! - m.x) < m.r &&
          Math.abs(s.y[i]! - m.y) < m.r &&
          (s.x[i]! - m.x) ** 2 + (s.y[i]! - m.y) ** 2 < m.r ** 2
        ) {
          passed++
          break
        }
      }
    }
    // Round the outside of everything is a road for any part.
    for (let i = 0; i < s.x.length; i += 4) {
      if (this.outside(s.x[i]!, s.y[i]!)) {
        rim += 4 / s.x.length
      }
    }
    score += Math.min(9, passed) * 2.2 - (this.bare ? 0 : Math.max(0, rim - 0.38) * (this.marks.length !== 0 ? 60 : 24))
    // Round and round the same thing is one idea, however long.
    const lap = new Map<string, number>()
    for (const l of legs) {
      if (l.curve >= 0 && curves[l.curve]!.closed) {
        lap.set(what(curves[l.curve]!), (lap.get(what(curves[l.curve]!)) ?? 0) + l.to - l.from)
      }
    }
    const circle = Math.max(0, ...lap.values()) / s.x.length
    score -= Math.max(0, circle - 0.4) * 60
    // Could it be on any other part? Not where it goes through, round or over something of this one.
    const mine = new Uint8Array(s.x.length)
    for (const p of pieces) {
      if (!COMMON.has(p.type)) {
        mine.fill(1, p.from, p.to + 1)
      }
    }
    const own = mine.reduce((a, b) => a + b, 0) / mine.length
    score += (Math.min(0.85, own) - 0.45) * (this.bare ? 10 : 30)
    // Room to land and room for the base.
    const room = [0, last].map((i) => this.room(s, i))
    score += room[0]! * 4 + room[1]! * 6
    const notes: Notes = {
      length,
      value,
      plain,
      pins,
      short,
      apart,
      overs,
      spread,
      passed,
      rim,
      bends,
      straight,
      circle,
      own,
    }
    if (score + 13 < least) {
      return null
    }
    if (score > 24 || sheet.round !== 0) {
      const cover = Math.max(this.cover(s), this.close(s))
      notes.cover = cover
      score += Math.max(-8, Math.min(13, (cover - 10.5) * 1.4))
    } else {
      score -= 4
    }
    return { x: s.x, y: s.y, z: s.z, w: s.w, legs: s.legs, pieces, score, notes }
  }
  /** Share of the ground round a place that is free, and level with it. */
  private room(s: State, i: number) {
    const { u, s: sheet } = this.kit
    let n = 0
    for (let a = 0; a < 8; a++) {
      const k = cellAt(sheet, s.x[i]! + Math.cos(a * 0.7854) * 1.25 * u, s.y[i]! + Math.sin(a * 0.7854) * 1.25 * u)
      if (k < 0 || solid(sheet, k, s.z[i]! + 0.2 * u, s.z[i]! + 1.5 * u)) {
        continue
      }
      n += Math.abs(ground(sheet, k, s.z[i]! + 0.2 * u) - s.z[i]!) < 0.25 * u ? 1 : 0.2
    }
    return n / 8
  }
  private angle(c: Curve, l: Leg) {
    let a = 0
    for (let k = 0; k < l.n; k++) {
      const [p, q] = [c.tan[step(c, l.i, k * l.dir)]!, c.tan[step(c, l.i, (k + 1) * l.dir)]!]
      a += Math.atan2(p[0] * q[1] - p[1] * q[0], p[0] * q[0] + p[1] * q[1])
    }
    return a
  }
  /** Share of a stretch with walls close on both sides, with a drop on one, and with a wall on one; `at` is how high it looks. */
  private sides(l: Leg, s: State, at = 0.7): [number, number, number] {
    const { u, s: sheet } = this.kit
    let [both, drop, one, n] = [0, 0, 0, 0]
    for (let i = l.from + 1; i < l.to; i += 4) {
      const [tx, ty] = [s.x[i + 1]! - s.x[i - 1]!, s.y[i + 1]! - s.y[i - 1]!]
      const d = or(Math.hypot(tx, ty), 1)
      const side = (e: number) => {
        let out = 0
        for (const f of [1.0, 1.5, 2.1]) {
          const k = cellAt(sheet, s.x[i]! - (ty / d) * e * f * u, s.y[i]! + (tx / d) * e * f * u)
          if (k >= 0 && solid(sheet, k, s.z[i]! + (at - 0.1) * u, s.z[i]! + (at + 0.1) * u)) {
            return 1
          }
          if ((k < 0 ? NONE : ground(sheet, k, s.z[i]! + 0.2 * u)) < s.z[i]! - 0.9 * u) {
            out = -1
          }
        }
        return out
      }
      const [a, b] = [side(1), side(-1)]
      n++
      if (a > 0 && b > 0) {
        both++
      }
      if (a > 0 || b > 0) {
        one++
      }
      if (a < 0 || b < 0) {
        drop++
      }
    }
    return n !== 0 ? [both / n, drop / n, one / n] : [0, 0, 0]
  }
  /** How much road is near the best few places of the road itself, for weapons bolted to walls. */
  private close(s: Pick<Trip, 'x' | 'y' | 'z'>) {
    const {
      u,
      h,
      s: { round },
    } = this.kit
    const turn = (d: number) => (round !== 0 ? d - Math.round(d / round) * round : d)
    const n = s.x.length
    const all: Array<[number, number]> = []
    for (let i = 0; i < n; i += 8) {
      let sum = 0
      for (let j = 0; j < n; j += 6) {
        if ((s.x[i]! - s.x[j]!) ** 2 + turn(s.y[i]! - s.y[j]!) ** 2 + (s.z[i]! - s.z[j]!) ** 2 < (4.1 * u) ** 2) {
          sum += (6 * h) / u
        }
      }
      all.push([sum, i])
    }
    all.sort((a, b) => b[0] - a[0])
    const taken: Array<number> = []
    let total = 0
    for (const [v, i] of all) {
      if (
        taken.some(
          (j) => (s.x[i]! - s.x[j]!) ** 2 + (s.y[i]! - s.y[j]!) ** 2 + (s.z[i]! - s.z[j]!) ** 2 < (2.6 * u) ** 2,
        )
      ) {
        continue
      }
      taken.push(i)
      total += v
      if (taken.length === 8) {
        break
      }
    }
    return total / 8
  }
  /** How much road the best few places for weapons reach. */
  cover(s: Pick<Trip, 'x' | 'y' | 'z'>) {
    const { u, h, s: sheet } = this.kit
    const g = 1.3 * u
    const [ox, oy] = [Math.min(...s.x) - 5 * u, Math.min(...s.y) - 5 * u]
    const [w, tall] = [
      Math.ceil((Math.max(...s.x) + 5 * u - ox) / g) + 1,
      Math.ceil((Math.max(...s.y) + 5 * u - oy) / g) + 1,
    ]
    const cells = new Float32Array(w * tall)
    const high = new Float32Array(w * tall)
    for (let b = 0; b < tall; b++) {
      for (let a = 0; a < w; a++) {
        const k = cellAt(sheet, ox + (a + 0.5) * g, oy + (b + 0.5) * g)
        high[a + w * b] = k < 0 ? NONE : sheet.top[k]!
      }
    }
    const reach = (4 * u) ** 2
    const every = 4
    for (let i = 0; i < s.x.length; i += every) {
      const [a, b] = [Math.floor((s.x[i]! - ox) / g), Math.floor((s.y[i]! - oy) / g)]
      for (let q = Math.max(0, b - 3); q <= Math.min(tall - 1, b + 3); q++) {
        for (let p = Math.max(0, a - 3); p <= Math.min(w - 1, a + 3); p++) {
          const key = p + w * q
          const top = high[key]!
          if (top === NONE) {
            continue
          }
          const d2 = (ox + (p + 0.5) * g - s.x[i]!) ** 2 + (oy + (q + 0.5) * g - s.y[i]!) ** 2
          if (d2 < u * u && Math.abs(top - s.z[i]!) < 1.5 * u) {
            cells[key] = -1e9
          } else if (d2 + (top + u - s.z[i]!) ** 2 < reach) {
            cells[key]! += (every * h) / u
          }
        }
      }
    }
    const list: Array<[number, number]> = []
    cells.forEach((v, key) => v > 3 && list.push([key, v]))
    list.sort((a, b) => b[1] - a[1])
    const taken: Array<[number, number]> = []
    let sum = 0
    for (const [key, v] of list) {
      const [a, b] = [key % w, Math.floor(key / w)]
      if (taken.some(([p, q]) => (p - a) ** 2 + (q - b) ** 2 < 3.5)) {
        continue
      }
      taken.push([a, b])
      sum += v
      if (taken.length === 8) {
        break
      }
    }
    return sum / 8
  }
}

/** How much two trips on one sheet share, 0 to 1. */
export const alike = (a: Trip, b: Trip) => {
  const A = new Set(a.legs.filter((l) => l.curve >= 0 && l.n > 8).map((l) => l.curve))
  const B = new Set(b.legs.filter((l) => l.curve >= 0 && l.n > 8).map((l) => l.curve))
  let same = 0
  for (const x of A) {
    if (B.has(x)) {
      same++
    }
  }
  return same / Math.max(1, Math.min(A.size, B.size))
}
