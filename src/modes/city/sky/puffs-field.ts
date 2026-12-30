/** The small cumulus of the far world, worked out on the CPU: a periodic field of ragged clouds, each a pile of round puffs on round puffs on round puffs. */
import { or } from '../../../core/must'
export type Rng = () => number

export const rng = (seed: number): Rng => {
  let a = or((Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) >>> 0, 1)
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const gauss = (r: Rng) => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2831853 * r())

/** Edge of the field in units, and the highest top a puff may reach (the shader scales both to the weather). */
export const FIELD = 5200
export const TOP = 126

/** Floats per puff: x, y, radius, height of its middle over the base, rank of its cloud (0 to 1). */
export const STRIDE = 5

/** The smallest puff there is, in units. */
const SMALLEST = 2.3

/** Puffs as they come: five floats each, in one growing buffer. */
class Out {
  data = new Float32Array(STRIDE * 1024)
  length = 0
  push(x: number, y: number, rad: number, z: number, rank: number) {
    if (this.length + STRIDE > this.data.length) {
      const d = new Float32Array(this.data.length * 2)
      d.set(this.data)
      this.data = d
    }
    const d = this.data,
      i = this.length
    d[i] = x
    d[i + 1] = y
    d[i + 2] = rad
    d[i + 3] = z
    d[i + 4] = rank
    this.length += STRIDE
  }
}

/**
 * Puffs on the upper side of a puff, and on those, down to the smallest. The big ones only place the small ones: they are put in the picture
 * lower and smaller than they are, so that no smooth dome shows between the puffs on them.
 */
const grow = (
  out: Out,
  r: Rng,
  x: number,
  y: number,
  rad: number,
  z: number,
  level: number,
  rank: number,
  budget: { left: number },
) => {
  if (rad < SMALLEST || budget.left <= 0) {
    return
  }
  budget.left--
  if (level <= 1) {
    out.push(x, y, rad * 0.82, z - rad * 0.22, rank)
  } else {
    out.push(x, y, rad * (0.92 + 0.12 * r()), z + (r() - 0.5) * rad * 0.2, rank)
  }
  const n = Math.round(
    level === 0 ? 5 + r() * 3 : level === 1 ? 4 + r() * 3 : level === 2 ? 3.5 + r() * 2.5 : 2.5 + r() * 2,
  )
  for (let i = 0; i < n; i++) {
    const a = r() * 6.2831853
    // Mostly up and out, never far down.
    const q = r(),
      up = q * (0.55 + 0.45 * q) * 1.25
    const dz = Math.cos(up),
      dr = Math.sin(up)
    const k = rad * (0.34 + 0.24 * r())
    const dist = rad - k * (0.4 + 0.4 * r())
    const cz = z + dz * dist
    if (cz < -0.4 * k) {
      continue
    }
    grow(out, r, x + Math.cos(a) * dr * dist, y + Math.sin(a) * dr * dist, k, cz, level + 1, rank, budget)
  }
}

/** One cloud, `w` long and longest along `turn`, its middle at (x, y): a broad low body all in one piece, and heads that stand up out of it where it is thickest. */
const cloud = (out: Out, r: Rng, x: number, y: number, w: number, turn: number, rank: number) => {
  const c = Math.cos(turn),
    s = Math.sin(turn)
  const top = Math.min(TOP * 0.95, w * (w < 70 ? 0.16 + 0.12 * r() : 0.2 + 0.16 * r()))
  const slim = 0.5 + 0.35 * r()
  const start = out.length
  const budget = { left: w < 70 ? 500 : 1500 + w * 14 }
  const lobe = (u: number, v: number, rad: number, reach: number) => {
    // Never a ball that stands on the ground: what is wide is cut off below.
    grow(out, r, x + u * c - v * s, y + u * s + v * c, rad, reach - rad, 0, rank, budget)
  }
  if (w < 45) {
    lobe(0, 0, w * (0.26 + 0.1 * r()), top)
  }
  // The body: wide lobes well into each other, lower towards the rim.
  const n = w < 45 ? Math.floor(r() * 2) : w < 110 ? 4 : w < 220 ? 7 : 11
  for (let i = 0; i < n; i++) {
    const a = r() * 6.2831853,
      q = Math.sqrt((i + 0.5) / n)
    const u = Math.cos(a) * q * 0.36 * w,
      v = Math.sin(a) * q * 0.36 * w * slim
    lobe(u, v, w * (0.2 - 0.09 * q + 0.05 * r()), top * (0.62 - 0.38 * q + 0.14 * r()))
  }
  // The heads, off the middle, close to each other.
  const heads = w < 90 ? 1 : w < 220 ? 2 : 3 + Math.floor(r() * 2)
  const [hu, hv] = [(r() - 0.5) * 0.3 * w, (r() - 0.5) * 0.3 * w * slim]
  for (let i = 0; i < heads; i++) {
    lobe(
      hu + gauss(r) * 0.09 * w,
      hv + gauss(r) * 0.07 * w,
      w * (0.1 + 0.06 * r()),
      top * (i !== 0 ? 0.62 + 0.3 * r() : 1),
    )
  }
  // Nothing higher than the top it was meant to have.
  const d = out.data
  let high = 0
  for (let i = start; i < out.length; i += STRIDE) {
    high = Math.max(high, d[i + 3]! + d[i + 2]!)
  }
  const f = Math.min(1, (top * 1.1) / high)
  if (f < 1) {
    for (let i = start; i < out.length; i += STRIDE) {
      d[i + 2]! *= f
      d[i + 3]! *= f
    }
  }
}

/** All the puffs of the field, with those near an edge once more on the far side of it, so that the texture joins up. */
export const puffField = (seed: number): Float32Array => {
  const r = rng(seed * 7 + 11)
  const raw = new Out()
  const wrap = (v: number) => ((v % FIELD) + FIELD) % FIELD
  const wind = Math.atan2(0.6, 0.8)
  // Families: a great one, a few of its size or less near it on one side, and shreds all round. No rows, no even gaps; what shows of them is up to `puffFull`.
  const middles: Array<[number, number, number]> = []
  const place = (room: number) => {
    let best: [number, number] = [0, 0],
      far = -1
    for (let i = 0; i < 7; i++) {
      const [x, y] = [r() * FIELD, r() * FIELD]
      const d = Math.min(
        1e9,
        ...middles.map(([a, b, q]) => {
          const [u, v] = [Math.abs(a - x), Math.abs(b - y)]
          return Math.hypot(Math.min(u, FIELD - u), Math.min(v, FIELD - v)) - q
        }),
      )
      if (d > far) {
        far = d
        best = [x, y]
      }
      if (d > room) {
        break
      }
    }
    middles.push([...best, room])
    return best
  }
  for (let f = 0; f < 17; f++) {
    // Few great ones, more small: 520 down to 90.
    const w = 90 + 430 * Math.pow(1 - (f + 0.5) / 17, 1.7) * (0.8 + 0.4 * r())
    const [x, y] = place(w * 1.3)
    const rank = (f * 0.618034 + r() * 0.05) % 1
    const near = (k: number) => Math.min(0.99, Math.max(0.01, rank + (r() - 0.35) * k))
    const turn = wind + gauss(r) * 0.8
    cloud(raw, r, x, y, w, turn, rank * 0.98 + 0.01)
    const side = r() * 6.2831853
    const mates = Math.floor(r() * (w > 200 ? 4.6 : 2.4))
    for (let i = 0; i < mates; i++) {
      const v = w * (0.22 + 0.4 * r() * r()),
        a = side + gauss(r) * 0.8,
        d = w * (0.55 + 0.55 * r()) + v * 0.4
      cloud(
        raw,
        r,
        wrap(x + Math.cos(a) * d),
        wrap(y + Math.sin(a) * d),
        Math.max(34, v),
        turn + gauss(r) * 0.6,
        near(0.25),
      )
    }
    const shreds = 2 + Math.floor(r() * (3 + w / 45))
    for (let i = 0; i < shreds; i++) {
      const a = side + gauss(r) * 1.5,
        d = w * (0.5 + 0.9 * r() * r()) + 25
      cloud(raw, r, wrap(x + Math.cos(a) * d), wrap(y + Math.sin(a) * d), 16 + 38 * r() * r(), r() * 6.28, near(0.4))
    }
  }
  const q = raw.data,
    all = new Out()
  for (let i = 0; i < raw.length; i += STRIDE) {
    const px = q[i]!,
      py = q[i + 1]!,
      rad = q[i + 2]!
    // Across an edge, once more on the other side.
    const lo = px - rad < 0 ? 1 : 0,
      hi = px + rad > FIELD ? 1 : 0,
      lo2 = py - rad < 0 ? 1 : 0,
      hi2 = py + rad > FIELD ? 1 : 0
    for (let a = -hi; a <= lo; a++) {
      for (let b = -hi2; b <= lo2; b++) {
        all.push(px + a * FIELD, py + b * FIELD, rad, q[i + 3]!, q[i + 4]!)
      }
    }
  }
  return all.data.subarray(0, all.length)
}
