import { must, or } from '../../core/must'
import { Vector3 } from 'three'
import type { Part } from '../../core/part'
import type { Lane } from './sim'

/*
 * The road between the two shops. The part is read from above as a height map; a lot of smooth curves are tried
 * over it, and the one that needs the least building wins. The floor is then the lowest one that clears the metal
 * everywhere across the road and never climbs too steeply: where it meets metal it is painted on, elsewhere it is a
 * deck on legs. So there is a road on any part, and nobody can stand in metal or in the air.
 */

/** What stands behind each gate. */
export const PAD = 19
const HALF = 14.5
const PAD_HALF = 17
const STEEP = 0.36
const CELL = 1.5
const STEP_S = 2.5

export interface Heights {
  nx: number
  ny: number
  x0: number
  y0: number
  /** Highest metal in each cell, or -1e9. */
  top: Float32Array
  /** The same, spread one cell every way, so that nothing thin is missed. */
  fat: Float32Array
}
const heightsOf = (part: Part): Heights => {
  const pad = 40
  const [x0, y0] = [part.min.x - pad, part.min.y - pad]
  const nx = Math.ceil((part.size.x + pad * 2) / CELL)
  const ny = Math.ceil((part.size.y + pad * 2) / CELL)
  const top = new Float32Array(nx * ny).fill(-1e9)
  const p = part.geometry.getAttribute('position').array
  const put = (x: number, y: number, z: number) => {
    const i = Math.floor((x - x0) / CELL) + nx * Math.floor((y - y0) / CELL)
    if (z > top[i]!) {
      top[i] = z
    }
  }
  for (let o = 0; o < p.length; o += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [
      p[o]!,
      p[o + 1]!,
      p[o + 2]!,
      p[o + 3]!,
      p[o + 4]!,
      p[o + 5]!,
      p[o + 6]!,
      p[o + 7]!,
      p[o + 8]!,
    ]
    for (const [x1, y1, z1, x2, y2, z2] of [
      [ax, ay, az, bx, by, bz],
      [bx, by, bz, cx, cy, cz],
      [cx, cy, cz, ax, ay, az],
    ] as const) {
      const n = or(Math.ceil(Math.hypot(x2 - x1, y2 - y1) / (CELL * 0.6)), 1)
      for (let k = 0; k <= n; k++) {
        put(x1 + ((x2 - x1) * k) / n, y1 + ((y2 - y1) * k) / n, z1 + ((z2 - z1) * k) / n)
      }
    }
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    if (area < 1e-6) {
      continue
    }
    const i0 = Math.floor((Math.min(ax, bx, cx) - x0) / CELL)
    const i1 = Math.floor((Math.max(ax, bx, cx) - x0) / CELL)
    const j0 = Math.floor((Math.min(ay, by, cy) - y0) / CELL)
    const j1 = Math.floor((Math.max(ay, by, cy) - y0) / CELL)
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const [x, y] = [x0 + (i + 0.5) * CELL, y0 + (j + 0.5) * CELL]
        const u = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area
        const v = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area
        if (u < 0 || v < 0 || u + v > 1) {
          continue
        }
        const z = az + u * (bz - az) + v * (cz - az)
        if (z > top[i + nx * j]!) {
          top[i + nx * j] = z
        }
      }
    }
  }
  const fat = top.slice()
  for (let j = 1; j < ny - 1; j++) {
    for (let i = 1; i < nx - 1; i++) {
      let m = -1e9
      for (let b = -1; b < 2; b++) {
        for (let a = -1; a < 2; a++) {
          m = Math.max(m, top[i + a + nx * (j + b)]!)
        }
      }
      fat[i + nx * j] = m
    }
  }
  return { nx, ny, x0, y0, top, fat }
}
export const heightAt = (h: Heights, map: Float32Array, x: number, y: number) => {
  const i = Math.floor((x - h.x0) / CELL)
  const j = Math.floor((y - h.y0) / CELL)
  return i < 0 || j < 0 || i >= h.nx || j >= h.ny ? -1e9 : map[i + h.nx * j]!
}

/** Two ends and two handles. */
type Curve = [number, number, number, number, number, number, number, number]
interface Trace {
  x: Float64Array
  y: Float64Array
  /** Unit direction. */
  tx: Float64Array
  ty: Float64Array
  z: Float64Array
  n: number
  length: number
}

/** Points along a curve at even steps. */
const trace = (c: Curve, step: number): Trace | null => {
  const M = 60
  const px = new Float64Array(M + 1)
  const py = new Float64Array(M + 1)
  const at = new Float64Array(M + 1)
  for (let i = 0; i <= M; i++) {
    const u = i / M
    const v = 1 - u
    const [a, b, d, e] = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u]
    px[i] = a * c[0] + b * c[2] + d * c[4] + e * c[6]
    py[i] = a * c[1] + b * c[3] + d * c[5] + e * c[7]
    if (i !== 0) {
      at[i] = at[i - 1]! + Math.hypot(px[i]! - px[i - 1]!, py[i]! - py[i - 1]!)
    }
  }
  const length = at[M]!
  if (length < 90 || length > 330) {
    return null
  }
  const n = Math.round(length / step) + 1
  const x = new Float64Array(n)
  const y = new Float64Array(n)
  for (let k = 0, i = 1; k < n; k++) {
    const s = (length * k) / (n - 1)
    while (i < M && at[i]! < s) {
      i++
    }
    const f = (s - at[i - 1]!) / (at[i]! - at[i - 1]! !== 0 ? at[i]! - at[i - 1]! : 1)
    x[k] = px[i - 1]! + (px[i]! - px[i - 1]!) * f
    y[k] = py[i - 1]! + (py[i]! - py[i - 1]!) * f
  }
  const tx = new Float64Array(n)
  const ty = new Float64Array(n)
  for (let k = 0; k < n; k++) {
    const [a, b] = [Math.max(0, k - 1), Math.min(n - 1, k + 1)]
    const l = or(Math.hypot(x[b]! - x[a]!, y[b]! - y[a]!), 1)
    tx[k] = (x[b]! - x[a]!) / l
    ty[k] = (y[b]! - y[a]!) / l
  }
  return { x, y, tx, ty, z: new Float64Array(n), n, length }
}

/** The floor: clears `H` everywhere, flat under both shops, never steeper than allowed. */
const floor = (H: Float64Array, z: Float64Array, ds: number, pad: number) => {
  const n = H.length
  z.set(H)
  const sweep = () => {
    for (let i = 1; i < n; i++) {
      z[i] = Math.max(z[i]!, z[i - 1]! - STEEP * ds)
    }
    for (let i = n - 2; i >= 0; i--) {
      z[i] = Math.max(z[i]!, z[i + 1]! - STEEP * ds)
    }
  }
  for (let round = 0; round < 6; round++) {
    let moved = false
    for (const [a, b] of [
      [0, pad],
      [n - 1 - pad, n - 1],
    ] as const) {
      let m = -1e9
      for (let i = a; i <= b; i++) {
        m = Math.max(m, z[i]!)
      }
      for (let i = a; i <= b; i++) {
        if (z[i]! < m - 1e-6) {
          moved = true
        }
        z[i] = m
      }
    }
    sweep()
    if (!moved) {
      break
    }
  }
}

interface Cost {
  total: number
  build: number
  off: number
  climb: number
  length: number
  bend: number
  hidden: number
  side: 1 | -1
}

const BUILD = [-1, -0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8, 1]
/** What it takes to build a road along this curve. */
const price = (h: Heights, base: number, c: Curve): { t: Trace; cost: Cost } | null => {
  const t = trace(c, STEP_S)
  if (!t) {
    return null
  }
  const { n, length } = t
  const ds = length / (n - 1)
  // Bends too tight for a crowd, and curves that come back to themselves.
  let bend = 0
  let turn = 0
  for (let i = 1; i < n; i++) {
    const d = Math.abs(
      Math.atan2(t.tx[i - 1]! * t.ty[i]! - t.ty[i - 1]! * t.tx[i]!, t.tx[i - 1]! * t.tx[i]! + t.ty[i - 1]! * t.ty[i]!),
    )
    turn += d
    bend += Math.max(0, d / ds - 1 / 42) * 60
  }
  if (bend > 9) {
    return null
  }
  for (let i = 0; i < n; i += 4) {
    for (let j = i + Math.ceil(64 / ds); j < n; j += 4) {
      if (Math.hypot(t.x[i]! - t.x[j]!, t.y[i]! - t.y[j]!) < 42) {
        return null
      }
    }
  }
  const pad = Math.ceil(PAD / ds)
  const H = new Float64Array(n)
  const low = new Float64Array(n * BUILD.length)
  let off = 0
  for (let i = 0; i < n; i++) {
    const half = i <= pad || i >= n - 1 - pad ? PAD_HALF : HALF
    let m = base
    let missing = 0
    BUILD.forEach((u, k) => {
      const [x, y] = [t.x[i]! - t.ty[i]! * u * half, t.y[i]! + t.tx[i]! * u * half]
      const z = heightAt(h, h.fat, x, y)
      low[i * BUILD.length + k] = Math.max(base, z)
      if (z < base) {
        missing++
      }
      m = Math.max(m, z)
    })
    H[i] = m
    off += (missing / BUILD.length) * (i <= pad || i >= n - 1 - pad ? 1.7 : 1)
  }
  const G = H.slice()
  for (let i = 1; i < n - 1; i++) {
    G[i] = Math.max(H[i - 1]!, H[i]!, H[i + 1]!)
  }
  floor(G, t.z, ds, pad)
  let build = 0
  let climb = 0
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < BUILD.length; k++) {
      build += Math.min(1, (t.z[i]! - low[i * BUILD.length + k]!) / 14)
    }
    if (i !== 0) {
      climb += Math.abs(t.z[i]! - t.z[i - 1]!)
    }
  }
  build /= n * BUILD.length
  off /= n
  // Walls between the fight and whoever is watching it, on the better side.
  const hide = [1, -1].map((side) => {
    let sum = 0
    for (let i = pad; i < n - pad; i += 3) {
      let worst = 0
      for (let d = HALF + 3; d < 80; d += 5) {
        const z = heightAt(h, h.fat, t.x[i]! - t.ty[i]! * d * side, t.y[i]! + t.tx[i]! * d * side)
        worst = Math.max(worst, (z - t.z[i]! - 2) / d)
      }
      sum += Math.min(1.5, Math.max(0, worst - 0.45) * 2)
    }
    return sum / Math.ceil((n - 2 * pad) / 3)
  })
  const side: 1 | -1 = hide[0]! <= hide[1]! ? 1 : -1
  const hidden = Math.min(...hide)
  const short = Math.max(0, 205 - length) / 26
  const long = Math.max(0, length - 262) / 26
  const cost = {
    build: build * 2.6,
    off: off * 3.6,
    climb: Math.max(0, climb - 26) / 60 - Math.min(26, climb) / 95 + Math.abs(t.z[0]! - t.z[n - 1]!) / 170,
    length: short ** 2 + long ** 2,
    bend: bend * 0.5 + Math.max(0, turn - 0.75) * 0.55,
    hidden: hidden * 1.4,
    side: side,
    total: 0,
  }
  cost.total = cost.build + cost.off + cost.climb + cost.length + cost.bend + cost.hidden
  return { t, cost }
}

export interface Arena {
  lane: Lane
  L: number
  /** Even samples from the back of one shop to the back of the other; `s` = i * ds - PAD. */
  n: number
  ds: number
  C: Array<Vector3>
  /** Direction along the lane, level. */
  T: Array<Vector3>
  /** To the left when walking from shop 0. */
  N: Array<Vector3>
  half: Float32Array
  /** Metal under the left edge, middle and right edge, to stand legs on. */
  heights: Heights
  /** The side to look from: +1 left of the lane, -1 right. */
  side: 1 | -1
  bench: number
  cost: Cost
  ms: number
}

const rng = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647

/** Looks for the best road. Stops for breath now and then; `layRoad` does it all in one go. */
function* laying(part: Part): Generator<number, Arena> {
  const t0 = performance.now()
  const h = heightsOf(part)
  yield 0.1
  const bench = part.min.z
  const rnd = rng(part.model.regions.length * 97 + 12345)
  const { min, size } = part
  const roll = (): Curve => {
    const p = () => [min.x - 6 + rnd() * (size.x + 12), min.y - 6 + rnd() * (size.y + 12)]
    const [a, b] = [p(), p()]
    const [dx, dy] = [b[0]! - a[0]!, b[1]! - a[1]!]
    const bow = () => (rnd() - 0.5) * (rnd() < 0.4 ? 1.7 : 0.5)
    const [u, v] = [bow(), bow()]
    return [
      a[0]!,
      a[1]!,
      a[0]! + dx / 3 - dy * u,
      a[1]! + dy / 3 + dx * u,
      b[0]! - dx / 3 - dy * v,
      b[1]! - dy / 3 + dx * v,
      b[0]!,
      b[1]!,
    ]
  }
  let list: Array<{ c: Curve; t: Trace; cost: Cost }> = []
  const add = (c: Curve) => {
    const r = price(h, bench, c)
    if (r) {
      list.push({ c, ...r })
    }
  }
  for (let i = 0; i < 2600; i++) {
    add(roll())
    if (i % 60 === 59) {
      yield 0.1 + (0.6 * i) / 2600
    }
  }
  list.sort((a, b) => a.cost.total - b.cost.total)
  list = list.slice(0, 14)
  for (let round = 0; round < 7; round++) {
    const wide = 22 * 0.62 ** round
    for (const { c } of list.slice()) {
      for (let k = 0; k < 14; k++) {
        const j = () => (rnd() + rnd() - 1) * wide
        add([c[0] + j(), c[1] + j(), c[2] + j(), c[3] + j(), c[4] + j(), c[5] + j(), c[6] + j(), c[7] + j()])
      }
      yield 0.7 + (0.3 * round) / 7
    }
    list.sort((a, b) => a.cost.total - b.cost.total)
    list = list.slice(0, 14 - round)
  }
  const best = list[0]
  if (!best) {
    throw new Error('No room for a road')
  }
  // Shop 0, which is yours, on the left of the picture.
  const { cost, c } = best
  const side = cost.side
  const flip = side > 0
  // Seen from the left of the lane, walking forward goes to the left of the picture: walk it the other way then.
  const fine = must(trace(flip ? ([c[6], c[7], c[4], c[5], c[2], c[3], c[0], c[1]] satisfies Curve) : c, 1))
  const { n, length } = fine
  const ds = length / (n - 1)
  const pad = Math.ceil(PAD / ds)
  const H = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const w = (i <= pad || i >= n - 1 - pad ? PAD_HALF : HALF) + 1
    let m = bench
    for (let u = -w; u <= w; u += 1.1) {
      m = Math.max(m, heightAt(h, h.fat, fine.x[i]! - fine.ty[i]! * u, fine.y[i]! + fine.tx[i]! * u))
    }
    H[i] = m
  }
  const spread = (from: Float64Array, r: number, f: (list: Array<number>) => number) =>
    from.map((_, i) => f(Array.from({ length: r * 2 + 1 }, (_, k) => from[Math.max(0, Math.min(n - 1, i + k - r))]!)))
  floor(
    spread(H, 4, (l) => Math.max(...l)),
    fine.z,
    ds,
    pad + 3,
  )
  // Rounded off where a ramp starts and ends; it was widened first, so it still clears everything.
  const z = spread(fine.z, 3, (l) => l.reduce((a, b) => a + b, 0) / l.length)
  const L = length - 2 * PAD
  // A narrow place in the middle, where the metal is narrow anyway or the road is high up: somewhere to hold.
  const half = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const s = i * ds - PAD
    half[i] = s < 0 || s > L ? PAD_HALF : HALF
  }
  const C = Array.from({ length: n }, (_, i) => new Vector3(fine.x[i], fine.y[i], z[i]! + 0.35))
  const T = Array.from({ length: n }, (_, i) => new Vector3(fine.tx[i], fine.ty[i], 0))
  return {
    lane: { L, half: () => HALF - 1.2 },
    L,
    n,
    ds,
    C,
    T,
    N: T.map((v) => new Vector3(-v.y, v.x, 0)),
    half,
    heights: h,
    side: flip ? (-1 as const) : side,
    bench,
    cost,
    ms: performance.now() - t0,
  }
}

export const layRoad = (part: Part): Arena => {
  const work = laying(part)
  for (;;) {
    const { done, value } = work.next()
    if (done) {
      return value
    }
  }
}
export const findRoad = async (
  part: Part,
  pause: () => Promise<void>,
  tell: (done: number) => void,
): Promise<Arena> => {
  const work = laying(part)
  for (;;) {
    const { done, value } = work.next()
    if (done) {
      return value
    }
    tell(value)
    await pause()
  }
}

const mix = (a: Vector3, b: Vector3, f: number, out: Vector3) => out.copy(a).lerp(b, f)
const n_ = new Vector3()
/** A place on the road: `s` along it from the first gate, `t` to the left. */
export const place = (a: Arena, s: number, t: number, out = new Vector3()) => {
  const f = Math.max(0, Math.min(a.n - 1.001, (s + PAD) / a.ds))
  const i = Math.floor(f)
  mix(a.C[i]!, a.C[i + 1]!, f - i, out)
  return out.addScaledVector(mix(a.N[i]!, a.N[i + 1]!, f - i, n_).normalize(), t)
}
/** Angle of the road there, and how steeply it climbs. */
export const heading = (a: Arena, s: number) => {
  const i = Math.max(1, Math.min(a.n - 2, Math.round((s + PAD) / a.ds)))
  return { turn: Math.atan2(a.T[i]!.y, a.T[i]!.x), rise: (a.C[i + 1]!.z - a.C[i - 1]!.z) / (2 * a.ds) }
}
