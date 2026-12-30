/*
 * The camera along a railway. A train cannot leave its rails, so everything that will ever be in the way is known before it sets off: for every bit of the loop the best
 * place is looked for once, with the places before and after in mind, and then it is all ironed out. What is left while it runs is to read off where to be. So nothing
 * flicks: it rises before the tunnel, not in it, and posts, wires and leaves are no reason to go anywhere.
 */
import { must } from '../../../core/must'
import { Vector3 } from 'three'
import { THIN, turned } from './lens'
import { atOnce, pace, type Steps } from '../plan/pace'
import type { Solid } from '../play/solid'
import type { World } from '../world/world'
import { clamp } from '../sim/geom'
/** Round the back of it: this far to the outside of the loop (below zero: to the inside), that much from above, that close. */
const SIDES = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05]
const UPS = [0.12, 0.42, 0.72, 1.1]
const FARS = [1, 0.68, 0.42]
const STATES = SIDES.flatMap((a) =>
  UPS.flatMap((p) =>
    FARS.map((f) => ({
      a,
      p,
      f: Math.log(f),
      cost: (a - 0.4) ** 2 * 0.6 + (p - 0.42) ** 2 * 1.6 + Math.log(f) ** 2 * 0.7,
    })),
  ),
)
/** What it costs to go from one to the other within a bit of the way. */
const TURN = STATES.map((q) =>
  Float32Array.from(STATES, (r) => (q.a - r.a) ** 2 * 5 + (q.p - r.p) ** 2 * 7 + (q.f - r.f) ** 2 * 5),
)

export class Track {
  readonly len: number
  private readonly n: number
  private readonly h: number
  private readonly x: Float64Array
  private readonly y: Float64Array
  /** Which way it goes, counted on all the way round. */
  private readonly yaw: Float64Array
  private side = new Float64Array(0)
  private up = new Float64Array(0)
  private near = new Float64Array(0)
  private readonly raw: [Float64Array, Float64Array]
  /** Once round, in radians. */
  private readonly once: number
  /** How many bits of the way are blocked all the same. */
  blocked = 0
  readonly solid: Solid
  readonly path: ReadonlyArray<readonly [number, number]>
  readonly z: number
  readonly far: number
  readonly lift: number
  constructor(solid: Solid, path: ReadonlyArray<readonly [number, number]>, z: number, far = 9.5, lift = 0.75) {
    this.solid = solid
    this.path = path
    this.z = z
    this.far = far
    this.lift = lift
    const at = [0]
    for (let i = 1; i <= path.length; i++) {
      at.push(
        at[i - 1]! +
          Math.hypot(path[i % path.length]![0] - path[i - 1]![0], path[i % path.length]![1] - path[i - 1]![1]),
      )
    }
    this.len = at[path.length]!
    const n = (this.n = Math.max(16, Math.round(this.len / 2)))
    const h = (this.h = this.len / n)
    const [x, y] = [new Float64Array(n), new Float64Array(n)]
    for (let i = 0, k = 0; i < n; i++) {
      const s = i * h
      while (k < path.length - 1 && at[k + 1]! < s) {
        k++
      }
      const t = (s - at[k]!) / (at[k + 1]! - at[k]! !== 0 ? at[k + 1]! - at[k]! : 1)
      const [a, b] = [path[k]!, path[(k + 1) % path.length]!]
      x[i] = a[0] + (b[0] - a[0]) * t
      y[i] = a[1] + (b[1] - a[1]) * t
    }
    this.x = iron(x, 2.2 / h)
    this.y = iron(y, 2.2 / h)
    // Where it is going, over the length of a few wagons and a bit ahead.
    const yaw = new Float64Array(n)
    const [back, on] = [Math.max(1, Math.round(5 / h)), Math.max(1, Math.round(9 / h))]
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i - back + n) % n, (i + on) % n]
      const w = Math.atan2(this.y[b]! - this.y[a]!, this.x[b]! - this.x[a]!)
      yaw[i] = i !== 0 ? yaw[i - 1]! + turned(w - yaw[i - 1]!) : w
    }
    this.once = Math.round((yaw[n - 1]! + turned(yaw[0]! - yaw[n - 1]!) - yaw[0]!) / (Math.PI * 2)) * Math.PI * 2
    this.yaw = iron(yaw, 5 / h, this.once)
    this.raw = [x, y]
  }
  /** Looks for the best places. A third of a second in all, a bit at a time. */
  *lay(): Steps {
    const { n, h } = this
    const [x, y] = this.raw
    // Outside is to the right of a loop that turns left.
    const out = this.once < 0 ? -1 : 1
    const costs = yield* this.look(x, y, out)
    const line = yield* this.best(costs)
    let least = Infinity
    ;[this.side, this.up, this.near] = [new Float64Array(n), new Float64Array(n), new Float64Array(n)]
    for (const w of [9, 6, 4]) {
      const now: [Float64Array<ArrayBuffer>, Float64Array<ArrayBuffer>, Float64Array<ArrayBuffer>] = [
        iron(
          Float64Array.from(line, (q) => STATES[q]!.a * out),
          w / h,
        ),
        iron(
          Float64Array.from(line, (q) => STATES[q]!.p),
          w / h,
        ),
        iron(
          Float64Array.from(line, (q) => STATES[q]!.f),
          w / h,
        ),
      ]
      const was: [Float64Array<ArrayBuffer>, Float64Array<ArrayBuffer>, Float64Array<ArrayBuffer>] = [
        this.side,
        this.up,
        this.near,
      ]
      ;[this.side, this.up, this.near] = now
      const bad = this.count(x, y)
      if (bad < least) {
        least = bad
        if (bad === 0) {
          break
        }
      } else {
        ;[this.side, this.up, this.near] = was
      }
    }
    this.blocked = least
  }
  /** What is wrong with every place at every bit of the way. */
  private *look(x: Float64Array, y: Float64Array, out: number): Steps<Float32Array> {
    const { n, h, solid, z, lift } = this
    const all = new Float32Array(n * STATES.length)
    const [eye, to, at] = [new Vector3(), new Vector3(), new Vector3()]
    const tail = Math.max(1, Math.round(5 / h))
    for (let i = 0; i < n; i++) {
      yield
      at.set(this.x[i]!, this.y[i]!, z + lift)
      const t = (i - tail + n) % n
      const [nose, wagon] = [new Vector3(x[i], y[i], z + 0.9), new Vector3(x[t], y[t], z + 0.9)]
      for (const [k, q] of STATES.entries()) {
        this.set(eye, at, this.yaw[i]!, q.a * out, q.p, q.f)
        let cost = q.cost
        for (const [p, much] of [
          [nose, 3],
          [wagon, 1.2],
        ] as const) {
          to.subVectors(eye, p)
          const l = to.length()
          const b = solid.ray(p, to.divideScalar(l), l, 0.45, true)
          if (b) {
            cost += b.what === 'leaves' ? much * 0.15 : much
          }
        }
        const g = solid.near(eye, 0.8, THIN, true)
        if (g) {
          cost += g.what === 'leaves' ? 0.3 : g.d < 0.35 ? 4 : 0.8
        }
        all[i * STATES.length + k] = cost
      }
    }
    return all
  }
  /** The cheapest way through all of it, once round and into itself again. */
  private *best(cost: Float32Array): Steps<Uint8Array> {
    const { n } = this
    const S = STATES.length
    const from = new Uint8Array(n * S)
    let sum = new Float32Array(S)
    for (let lap = 0; lap < 2; lap++) {
      for (let i = 0; i < n; i++) {
        if (i % 40 === 0) {
          yield
        }
        const next = new Float32Array(S)
        for (let k = 0; k < S; k++) {
          let [least, who] = [Infinity, 0]
          const t = TURN[k]!
          for (let j = 0; j < S; j++) {
            const c = sum[j]! + t[j]!
            if (c < least) {
              least = c
              who = j
            }
          }
          next[k] = least + cost[i * S + k]!
          from[i * S + k] = who
        }
        sum = next
      }
    }
    const line = new Uint8Array(n)
    let k = sum.indexOf(Math.min(...sum))
    // Back round twice: the second time it ends as it began.
    for (let lap = 0; lap < 2; lap++) {
      for (let i = n - 1; i >= 0; i--) {
        line[i] = k
        k = from[i * S + k]!
      }
    }
    return line
  }
  private count(x: Float64Array, y: Float64Array) {
    const [eye, at, to] = [new Vector3(), new Vector3(), new Vector3()]
    let bad = 0
    for (let i = 0; i < this.n; i++) {
      this.pose(i * this.h, 1, eye, at)
      to.set(x[i]!, y[i]!, this.z + 0.9)
      const g = this.solid.near(eye, 0.4, THIN)
      if ((g && g.d < 0.25) || !this.solid.sees(to, eye, 0.6)) {
        bad++
      }
    }
    return bad
  }
  private set(eye: Vector3, at: Vector3, yaw: number, side: number, up: number, near: number, zoom = 1) {
    const d = this.far * Math.exp(near) * zoom
    const a = yaw + Math.PI + side
    return eye.set(
      at.x + Math.cos(a) * Math.cos(up) * d,
      at.y + Math.sin(a) * Math.cos(up) * d,
      at.z + Math.sin(up) * d,
    )
  }
  /** Where the camera is and what it looks at when the front of the train is at `s`. `turn` and `tip`: what somebody has added by hand. */
  pose(s: number, zoom: number, eye: Vector3, at: Vector3, turn = 0, tip = 0) {
    const u = (((s / this.h) % this.n) + this.n) % this.n
    at.set(read(this.x, u), read(this.y, u), this.z + this.lift)
    this.set(
      eye,
      at,
      read(this.yaw, u, this.once),
      read(this.side, u) + turn,
      clamp(read(this.up, u) + tip, -0.1, 1.45),
      read(this.near, u),
      zoom,
    )
  }
}

/** Every value becomes the mean of those around it, `w` of them wide. `once`: how much more it is after one time round. */
const iron = (v: Float64Array, w: number, once = 0) => {
  const n = v.length
  const r = Math.min(n, Math.ceil(w * 3))
  const k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-(((i - r) / w) ** 2) / 2))
  const all = k.reduce((a, b) => a + b, 0)
  return Float64Array.from(v, (_, i) => {
    let s = 0
    for (let j = -r; j <= r; j++) {
      const q = i + j
      const lap = Math.floor(q / n)
      s += (v[q - lap * n]! + lap * once) * k[j + r]!
    }
    return s / all
  })
}
/** Between them, without a corner anywhere. */
const read = (v: Float64Array, u: number, once = 0) => {
  const n = v.length
  const i = Math.floor(u)
  const t = u - i
  const at = (q: number) => {
    const lap = Math.floor(q / n)
    return v[q - lap * n]! + lap * once
  }
  const f = 1 - t
  return (
    (f * f * f * at(i - 1) +
      (3 * t * t * t - 6 * t * t + 4) * at(i) +
      (-3 * t * t * t + 3 * t * t + 3 * t + 1) * at(i + 1) +
      t * t * t * at(i + 2)) /
    6
  )
}

const known = new WeakMap<Solid, Track>()
/** The one along the rim of this city, worked out once: beforehand with `layTrack`, or at once if somebody is quicker than that. */
export const trackOf = (solid: Solid, { top }: World) => {
  let t = known.get(solid)
  if (!t) {
    t = new Track(solid, must(top.rail, 'rail'), top.railZ)
    atOnce(t.lay())
    known.set(solid, t)
  }
  return t
}
export const layTrack = async (solid: Solid, { top, trains }: World) => {
  if (!top.rail || !trains || known.has(solid)) {
    return
  }
  const t = new Track(solid, top.rail, top.railZ)
  await pace(
    t.lay(),
    () => {},
    () => known.has(solid),
    4,
  )
  if (!known.has(solid)) {
    known.set(solid, t)
  }
}
