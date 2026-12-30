import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, UnsignedByteType } from 'three'
import type { Steps } from '../plan/pace'

/*
 * What the small things in the air look like: one picture with all of them, painted once. Red and green say which way a spot looks, so that the sun lights a puff of smoke on
 * the side it stands on; blue is the drawing itself, or how long a wisp of it lasts; alpha is the shape.
 */
export const PICS = {
  puff: 0,
  glow: 5,
  star: 6,
  petal: 7,
  leaf: 8,
  snow: 9,
  ring: 10,
  bubble: 11,
  heart: 12,
  note: 13,
  paper: 14,
  feather: 15,
  drop: 16,
  wisp: 17,
  balloon: 19,
  seed: 20,
  check: 21,
  nut: 22,
  maple: 23,
} as const
export const ACROSS = 6
export const DOWN = 4
const N = 128

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
let seed = 5
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const lattice = Float32Array.from({ length: 4096 }, rand)
const noise = (x: number, y: number) => {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  let [f, g] = [x - i, y - j]
  f *= f * (3 - 2 * f)
  g *= g * (3 - 2 * g)
  const at = (a: number, b: number) => lattice[((a & 63) + (b & 63) * 64) & 4095]!
  return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g
}
const billow = (x: number, y: number) =>
  noise(x, y) * 0.5 +
  noise(x * 2.1 + 7, y * 2.1 + 3) * 0.28 +
  noise(x * 4.3 + 1, y * 4.3 + 9) * 0.15 +
  noise(x * 8.7, y * 8.7 + 5) * 0.07

/** How much of it there is at a place, which way it looks there, and how it is drawn. `x`, `y` from -1 to 1. */
type Paint = (x: number, y: number) => [much: number, nx: number, ny: number, tone: number]

/** Many round heaps grown into one. */
const puff = (n: number, wide: number, flat = 1): Paint => {
  const heaps = Array.from({ length: n }, (_, i) => {
    const [a, d] = [i * 2.4 + rand(), Math.sqrt((i + 0.4) / n) * wide]
    const r = (0.42 - d * 0.22) * (0.75 + rand() * 0.5)
    return [Math.cos(a) * d, Math.sin(a) * d * flat, r, rand() * 0.3]
  })
  const off = rand() * 50
  return (x, y) => {
    // The edge wanders before the heaps are looked up, so that none of them is a ball.
    const [u, v] = [
      x + (billow(x * 2.6 + off, y * 2.6) - 0.5) * 0.34,
      y + (billow(x * 2.6, y * 2.6 + off) - 0.5) * 0.34,
    ]
    let [high, nx, ny, all] = [0, 0, 0, 0]
    for (const [hx = 0, hy = 0, r = 0, up = 0] of heaps) {
      const [dx, dy] = [(u - hx) / r, (v - hy) / r]
      const d = dx * dx + dy * dy
      if (d >= 1.7) {
        continue
      }
      const h = Math.exp(-d * 1.9)
      const w = h * h * (1 + up)
      nx += dx * w
      ny += dy * w
      all += w
      high += h * r
    }
    const far = Math.hypot(x, y)
    const fine = billow(x * 4 + off, y * 4 - off)
    return [
      (1 - Math.exp(-high * 4.6)) * smooth(0.96, 0.6, far) * smooth(0.02, 0.2, high),
      (nx / (all + 0.02)) * 0.8 + x * 0.35,
      (ny / (all + 0.02)) * 0.8 + y * 0.35,
      clamp(fine * 0.75 + (1 - far) * 0.42),
    ]
  }
}
/** Long thin threads, for steam. */
const wisp = (): Paint => {
  const off = rand() * 50
  return (x, y) => {
    const bend = (billow(y * 1.3 + off, 2) - 0.5) * 1.1
    const thread = billow((x - bend) * 3.4 + off, y * 1.1 - off)
    const body = Math.exp(-(((x - bend) / 0.36) ** 2)) * smooth(0.98, 0.35, Math.abs(y))
    return [
      clamp(body * (0.25 + 1.5 * smooth(0.32, 0.7, thread))) * smooth(1, 0.75, Math.abs(x)),
      (x - bend) * 1.4,
      y * 0.3,
      thread,
    ]
  }
}
const edge = (d: number, soft = 0.035) => smooth(soft, -soft, d)
const heart: Paint = (x, y) => {
  const [u, v] = [x * 1.28, y * 1.28 + 0.14]
  const q = u * u + v * v - 0.62
  const d = q * q * q - u * u * v * v * v
  return [edge(d * 3, 0.06), x * 0.9, y * 0.9, 0.72 + 0.4 * Math.exp(-((x + 0.32) ** 2 + (y - 0.34) ** 2) * 18)]
}
const note: Paint = (x, y) => {
  const head = (hx: number, hy: number) => {
    const [dx, dy] = [x - hx, y - hy]
    const [u, v] = [dx * 0.94 + dy * 0.34, -dx * 0.34 + dy * 0.94]
    return Math.hypot(u / 0.25, v / 0.18) - 1
  }
  const stem = (sx: number, lo: number, hi: number) => Math.max(Math.abs(x - sx) - 0.045, lo - y, y - hi)
  const top = 0.62 + x * 0.16
  const beam = Math.max(Math.abs(y - top) - 0.09, Math.abs(x - 0.06) - 0.43)
  return [
    edge(
      Math.min(head(-0.55, -0.5) * 0.2, head(0.3, -0.38) * 0.2, stem(-0.33, -0.5, 0.56), stem(0.49, -0.38, 0.7), beam),
      0.03,
    ),
    0,
    0,
    0.92,
  ]
}
/** Points on the edge of a leaf like a hand. */
const maple: Paint = (x, y) => {
  const [r, a] = [Math.hypot(x, y + 0.12), Math.atan2(x, y + 0.12)]
  const lobes = Math.max(
    ...(
      [
        [0, 0.92, 2.6],
        [1.05, 0.82, 3],
        [-1.05, 0.82, 3],
        [2.05, 0.56, 3.4],
        [-2.05, 0.56, 3.4],
      ] as const
    ).map(([at, long, thin]) => long * (1 - Math.min(1, Math.abs(a - at) * thin * 0.42) ** 0.8) + 0.24),
  )
  const d = Math.min(
    r - lobes * (0.93 + 0.07 * Math.sin(a * 26)),
    Math.max(Math.abs(x) - 0.03, Math.abs(y + 0.62) - 0.34),
  )
  const vein = Math.min(
    ...[0, 1.05, -1.05, 2.05, -2.05].map((at) => Math.abs(Math.sin(a - at)) * r + (Math.cos(a - at) < 0 ? 1 : 0)),
  )
  return [edge(d, 0.04), x * 0.3, y * 0.3, 0.66 + 0.3 * smooth(0, 0.06, vein)]
}
const PAINT: Array<Paint> = [
  puff(17, 0.52),
  puff(23, 0.56),
  puff(14, 0.46),
  puff(20, 0.58, 0.8),
  puff(26, 0.5),
  // A light with no edge.
  (x, y) => {
    const d = Math.hypot(x, y)
    return [Math.exp(-d * d * 7) * 0.55 * smooth(1, 0.5, d) + Math.exp(-d * d * 60) * 0.45, 0, 0, 1]
  },
  // A glint: four long arms and a heart.
  (x, y) => {
    const d = Math.hypot(x, y)
    const arm = (a: number, b: number) =>
      Math.exp(-Math.abs(a) * 34 * (0.35 + Math.abs(b) * 1.6)) * Math.max(0, 1 - Math.abs(b)) ** 2
    return [clamp(arm(x, y) + arm(y, x) + Math.exp(-d * d * 60)), 0, 0, 1]
  },
  (x, y) => {
    const v = (y + 0.86) / 1.7
    const wide = v < 0 || v > 1 ? 0 : 0.62 * Math.sin(Math.PI * v ** 0.72) ** 0.8
    const notch = Math.max(0, 0.16 - Math.abs(x)) * 1.6
    return [
      edge(Math.max(Math.abs(x) - wide, y - 0.8 + notch), 0.05),
      x * 0.6,
      y * 0.3,
      0.74 + 0.26 * v - 0.1 * Math.exp(-((x * 9) ** 2)),
    ]
  },
  (x, y) => {
    const v = (y + 0.84) / 1.72
    const wide = v < 0 || v > 1 ? 0 : 0.46 * Math.sin(Math.PI * v ** 0.8)
    const vein = Math.min(Math.abs(x), Math.abs(((v * 7 + Math.abs(x) * 3) % 1) - 0.5) * 0.3 + 0.02)
    return [
      edge(Math.min(Math.abs(x) - wide, Math.max(Math.abs(x) - 0.03, Math.abs(y + 0.86) - 0.12)), 0.045),
      x * 0.7,
      0,
      0.68 + 0.3 * smooth(0, 0.05, vein),
    ]
  },
  // A flake of snow: six arms with twigs.
  (x, y) => {
    const r = Math.hypot(x, y)
    let a = Math.abs(((Math.atan2(y, x) + Math.PI * 3) % (Math.PI / 3)) - Math.PI / 6)
    a = Math.PI / 6 - a
    const [u, v] = [Math.cos(a) * r, Math.sin(a) * r]
    const twig = (at: number, l: number) => {
      const [p, q] = [u - at, v]
      const s = clamp((p * 0.55 + q * 0.83) / l) * l
      return Math.hypot(p - s * 0.55, q - s * 0.83)
    }
    return [edge(Math.min(u > 0.88 ? 9 : v, twig(0.34, 0.26), twig(0.58, 0.2)) - 0.045, 0.05), 0, 0, 1]
  },
  (x, y) => {
    const d = Math.hypot(x, y)
    return [Math.exp(-(((d - 0.78) / 0.085) ** 2)) + 0.18 * smooth(0.5, 0.78, d) * smooth(0.95, 0.78, d), 0, 0, 1]
  },
  // Soap: thin in the middle, bright at the rim, a window in it.
  (x, y) => {
    const d = Math.hypot(x, y)
    const pane = edge(Math.max(Math.abs(x + 0.36 + y * 0.12) - 0.12, Math.abs(y - 0.4 + x * 0.12) - 0.15), 0.05)
    return [
      clamp(
        (0.1 + 0.62 * smooth(0.5, 0.9, d) ** 2) * edge(d - 0.93, 0.03) +
          pane * 0.8 +
          0.4 * Math.exp(-((x - 0.42) ** 2 + (y + 0.44) ** 2) * 60),
      ),
      x,
      y,
      clamp(0.35 + pane + 0.5 * d),
    ]
  },
  heart,
  note,
  (x, y) => [edge(Math.max(Math.abs(x) - 0.62, Math.abs(y) - 0.9), 0.05), 0, 0, 0.88 + 0.12 * y],
  // A feather, a little bent.
  (x, y) => {
    const u = x - 0.2 * y * y + 0.08
    const v = (y + 0.92) / 1.8
    const wide =
      v < 0.12 || v > 1
        ? 0
        : 0.3 * Math.sin(Math.PI * ((v - 0.12) / 0.88) ** 0.7) * (0.86 + 0.14 * Math.sin(v * 60 + Math.abs(u) * 26))
    return [
      Math.max(edge(Math.abs(u) - wide, 0.05) * 0.92, edge(Math.max(Math.abs(u) - 0.02, Math.abs(y) - 0.92), 0.03)),
      u,
      0,
      0.8 + 0.2 * smooth(0, 0.05, Math.abs(u)),
    ]
  },
  (x, y) => {
    const d = Math.hypot(x, y)
    return [edge(d - 0.72, 0.16), x * 1.2, y * 1.2, 0.72 + 0.6 * Math.exp(-((x + 0.26) ** 2 + (y - 0.3) ** 2) * 26)]
  },
  wisp(),
  wisp(),
  // A balloon, its knot and its string.
  (x, y) => {
    const [u, v] = [x / 0.5, (y - 0.4) / 0.56]
    const w = u * (1 + 0.16 * Math.min(0, v))
    const d = Math.hypot(w, v)
    const line = Math.max(Math.abs(x - 0.03 * Math.sin(y * 9)) - 0.014, y + 0.16, -0.98 - y)
    const knot = Math.max(Math.abs(x) - 0.07 * clamp((-0.1 - y) / 0.08), y + 0.1, -0.2 - y)
    return [
      Math.max(edge((d - 1) * 0.5, 0.03), edge(knot, 0.02), edge(line, 0.02) * 0.7),
      w,
      v,
      line < 0.01 && y < -0.2 ? 0.5 : 0.8 + 0.7 * Math.exp(-((x + 0.2) ** 2 + (y - 0.62) ** 2) * 50),
    ]
  },
  // What blows off a dandelion.
  (x, y) => {
    const a = Math.atan2(x, y - 0.05)
    const r = Math.hypot(x, y - 0.05)
    const ray = Math.abs((((a * 13) / Math.PI) % 1) - 0.5) * r * 0.24
    const hair = r < 0.86 && Math.abs(a) < 1.75 ? Math.exp(-ray * 60) * (0.55 + 0.45 * smooth(0.6, 0.86, r)) : 0
    return [
      Math.max(
        hair,
        edge(Math.max(Math.abs(x) - 0.02, Math.abs(y + 0.4) - 0.46), 0.03),
        edge(Math.max(Math.abs(x) - 0.05, Math.abs(y + 0.84) - 0.1), 0.04),
      ),
      0,
      0,
      y < -0.7 ? 0.5 : 1,
    ]
  },
  // In tolerance.
  (x, y) => {
    const seg = (ax: number, ay: number, bx: number, by: number) => {
      const [dx, dy] = [bx - ax, by - ay]
      const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))
      return Math.hypot(x - ax - dx * t, y - ay - dy * t)
    }
    const tick = Math.min(seg(-0.42, 0.02, -0.12, -0.3), seg(-0.12, -0.3, 0.46, 0.36))
    return [Math.max(edge(Math.hypot(x, y) - 0.88, 0.04) * 0.94, 0), 0, 0, tick < 0.12 ? 1.4 : 0.55]
  },
  // A hex nut, from above.
  (x, y) => {
    const d = Math.max(Math.abs(y), Math.abs(y * 0.5 + x * 0.866), Math.abs(y * 0.5 - x * 0.866))
    const r = Math.hypot(x, y)
    return [
      edge(Math.max(d - 0.8, 0.42 - r), 0.04),
      x * 0.4,
      y * 0.4,
      0.7 + 0.3 * smooth(0.5, 0.42, r) + 0.2 * smooth(0.66, 0.8, d),
    ]
  },
  maple,
]

export function* atlas(): Steps<DataTexture> {
  const [w, h] = [N * ACROSS, N * DOWN]
  const data = new Uint8Array(w * h * 4)
  for (const [k, paint] of PAINT.entries()) {
    const [ox, oy] = [(k % ACROSS) * N, Math.floor(k / ACROSS) * N]
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        // A little room round each, or the small copies would show their neighbors.
        const [much, nx, ny, tone] = paint((((i + 0.5) / N) * 2 - 1) * 1.12, (((j + 0.5) / N) * 2 - 1) * 1.12)
        const l = Math.max(1, Math.hypot(nx, ny) / 0.96)
        data.set(
          [127.5 + (nx / l) * 127, 127.5 + (ny / l) * 127, clamp(tone / 1.5) * 255, clamp(much) * 255],
          (ox + i + w * (oy + j)) * 4,
        )
      }
    }
    yield
  }
  const t = new DataTexture(data, w, h, RGBAFormat, UnsignedByteType)
  t.minFilter = LinearMipmapLinearFilter
  t.magFilter = LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 2
  t.needsUpdate = true
  return t
}
