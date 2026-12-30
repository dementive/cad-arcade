import type { Steps } from '../plan/pace'

/*
 * What a cloud is before the noise gets at it: a heap of ellipsoids that run into each other, as a rough block of distances.
 * After Cloud Lab by Lovis Odin (MIT, see cloud-lab-license.txt); here z is up, and the sheets fit onto themselves.
 * Lengths are kilometers of cloud: how large one is in the city is up to whoever places it.
 */

export interface Form {
  /** 0 heap, 1 tower with an anvil, 2 deck, 3 pouches under an anvil, 4 sea of clouds, 5 anything smooth, 6 a storm that turns, 7 waves seen from below, 8 a shelf in front of a storm, 9 breakers, 10 ice falling out of a small one, 11 a roll. */
  kind: number
  /** Goes on for ever: fits onto itself on all four sides. */
  round?: boolean
  /** How torn its edges are, 0 to 1. */
  fray: number
  /** A veil over its head: where, and how wide it is. */
  cap?: [x: number, y: number, z: number, r: number]
  seed: number
  /** Across and up, and how high the middle of the block is over the foot of the cloud. */
  wide: number
  high: number
  mid: number
  /** How thick it is: what a kilometer of it swallows. */
  thick: number
  build: (b: Builder) => void
}
interface Builder {
  puff: (x: number, y: number, z: number, rx: number, ry: number, rz: number, k?: number) => void
  /** Nothing yet, but there may be some: the noise makes something of it. */
  room: (x: number, y: number, z: number, rx: number, ry: number, rz: number) => void
  rand: () => number
  jitter: (n: number) => number
  wide: number
}

/** Cells across and up in the rough block. */
export const ROUGH = [96, 64] as const

const dice = (seed: number) => {
  let n = seed >>> 0
  return () => {
    n = (n + 0x6d2b79f5) >>> 0
    let v = Math.imul(n ^ (n >>> 15), 1 | n)
    v ^= v + Math.imul(v ^ (v >>> 7), 61 | v)
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296
  }
}

/** A round head and the small ones that grow out of it. */
const head = ({ puff, rand }: Builder, x: number, y: number, z: number, r: number, d: number, h: number, n: number) => {
  puff(x, y, z, r, d, h)
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2
    const v = rand() * 1.44 - 0.52
    const u = Math.sqrt(1 - v * v)
    const size = 0.19 + rand() * 0.34
    const out = 1 - size * 0.67 + rand() * 0.23
    const b = r * size
    puff(
      x + r * out * u * Math.cos(a),
      y + d * u * Math.sin(a) * out,
      z + h * v * out,
      b,
      b * (0.84 + rand() * 0.3),
      b * (0.78 + rand() * 0.51),
      0.063,
    )
  }
}
type Head = [x: number, y: number, z: number, r: number, d: number, h: number, n: number]
/** A shelf low down, updrafts of all ages on it, rags round the foot. `size` across, `lift` how high it has grown. */
const heap =
  (heads: Array<Head>, size = 1, lift = 1) =>
  (b: Builder) => {
    const { puff, rand, jitter } = b
    const [tilt, crown] = [jitter(0.17), jitter(0.42)]
    puff(0, 0.05, 0.48, 2.9 * size, 1.9 * size, 0.63 * Math.min(1, lift))
    for (let i = 0; i < 23; i++) {
      const x = jitter(3.12)
      const r = 0.38 + rand() * 0.65
      const y = jitter(1.6) * Math.sqrt(1 - (x / 3.5) ** 2)
      puff(
        x * size,
        y * size,
        0.32 + rand() * 0.28,
        r * 1.33 * size,
        r * 1.05 * size,
        (0.36 + r * 0.25) * Math.min(1, lift),
      )
    }
    for (const [x, y, z, r, d, h, n] of heads) {
      const s = 1 + jitter(0.135)
      head(
        b,
        (x + jitter(0.23) + tilt * z) * size,
        (y + jitter(0.26) + crown * Math.max(0, z - 1) * 0.5) * size,
        (z + jitter(0.15)) * lift,
        r * s * size,
        d * s * size,
        h * s * lift,
        n,
      )
    }
    for (let i = 0; i < 26; i++) {
      const a = rand() * Math.PI * 2
      const q = 0.16 + 0.43 * rand()
      puff(
        (3.57 * Math.cos(a) + jitter(0.46)) * size,
        (2.2 * Math.sin(a) + jitter(0.32)) * size,
        rand() * 0.76,
        q,
        q * 0.7,
        0.47 * q,
      )
    }
  }
const GREAT: Array<Head> = [
  [-2.47, 0.07, 0.84, 0.83, 0.83, 0.68, 13],
  [-1.84, 0.35, 1.27, 0.85, 0.89, 0.84, 12],
  [-1.25, -0.61, 1.18, 0.77, 0.83, 0.9, 13],
  [-0.72, 0.11, 1.87, 1.16, 1.15, 1.46, 19],
  [-0.58, 0.22, 3, 1.02, 0.97, 1.12, 18],
  [0.47, 0.43, 1.85, 1.27, 1.34, 1.54, 18],
  [0.75, 0.53, 2.78, 0.86, 0.98, 0.91, 15],
  [0.17, -1.03, 1.21, 1.03, 0.89, 1.14, 17],
  [1.51, -0.44, 1.5, 1.06, 0.96, 1.11, 17],
  [2.3, 0.3, 1, 0.88, 0.72, 0.89, 14],
  [3.1, 0.25, 0.6, 0.62, 0.57, 0.48, 8],
]
const LONG: Array<Head> = [
  [-3, -0.2, 0.7, 0.7, 0.7, 0.55, 12],
  [-2.1, 0.5, 1.1, 0.95, 0.9, 0.9, 15],
  [-1.5, -0.7, 1.5, 0.9, 0.9, 1.1, 16],
  [-0.4, 0.2, 1.1, 1.1, 1.1, 0.9, 14],
  [0.9, 0.7, 1.2, 1, 0.9, 0.85, 14],
  [1.7, -0.3, 1.9, 1.15, 1.1, 1.35, 19],
  [2, 0.1, 2.9, 0.8, 0.85, 0.9, 16],
  [2.9, 0.5, 1, 0.75, 0.75, 0.75, 12],
]
const ROUND: Array<Head> = [
  [-1.6, 1.2, 0.9, 0.95, 0.95, 0.8, 14],
  [-1.7, -0.7, 1.2, 0.95, 1, 0.95, 15],
  [-0.2, 0.3, 2, 1.35, 1.3, 1.5, 20],
  [0.1, -1.4, 1, 0.9, 0.9, 0.85, 14],
  [0.4, 0.5, 3.1, 0.95, 0.95, 1, 18],
  [1.3, -0.6, 1.7, 1.05, 1, 1.2, 17],
  [1.5, 1.1, 1.1, 0.95, 0.9, 0.9, 14],
  [2.5, 0.1, 0.8, 0.7, 0.7, 0.6, 10],
]
const FLAT: Array<Head> = [
  [-2.2, 0.2, 0.55, 0.85, 0.8, 0.5, 12],
  [-1.1, -0.5, 0.85, 0.95, 0.9, 0.7, 14],
  [-0.3, 0.6, 0.75, 0.9, 0.9, 0.65, 14],
  [0.8, 0, 1, 1.05, 1, 0.85, 16],
  [1.7, -0.6, 0.7, 0.8, 0.8, 0.6, 12],
  [2.4, 0.4, 0.55, 0.75, 0.7, 0.45, 10],
]
/** Several small ones that only just know each other. */
const flock = (b: Builder) => {
  const { puff, rand, jitter } = b
  for (const [cx, cy, s] of [
    [-2.1, 1.3, 1],
    [1.4, -1.5, 1.15],
    [2.3, 1.9, 0.72],
    [-1.7, -2.2, 0.62],
    [0.2, 0.7, 0.5],
  ] as const) {
    puff(cx, cy, 0.3, 1.1 * s, 0.85 * s, 0.32 * s)
    for (let i = 0; i < 5; i++) {
      head(
        b,
        cx + jitter(0.85) * s,
        cy + jitter(0.6) * s,
        (0.4 + rand() * 0.62) * s,
        (0.42 + rand() * 0.28) * s,
        (0.4 + rand() * 0.25) * s,
        (0.4 + rand() * 0.25) * s,
        9,
      )
    }
    for (let i = 0; i < 9; i++) {
      const a = rand() * 6.3
      const q = 0.12 + rand() * 0.2
      puff(cx + Math.cos(a) * 1.35 * s, cy + Math.sin(a) * 1.05 * s, rand() * 0.4, q, q * 0.8, q * 0.5)
    }
  }
}
/** Plumes shoot up until they meet the lid of the weather, and their ice runs out along it with the wind. The strongest goes right through. */
const tower = (b: Builder) => {
  const { puff, rand, jitter } = b
  const shear = 0.86 + jitter(0.4)
  puff(-0.72, 0, 0.91, 4.6, 3.3, 1.19)
  for (let i = 0; i < 38; i++) {
    const h = 0.75 + rand() ** 2 * 3.57
    puff(jitter(4.3), jitter(2.5), 0.61 * h, 0.72 + rand(), 0.67 + rand(), 0.63 * h)
  }
  for (let i = 0; i < 17; i++) {
    const a = i * 2.399
    const w = rand() * 2.2
    const [x, y] = [-1.9 + w * Math.cos(a), w * Math.sin(a)]
    const h = 8.69 - w * 0.84 + jitter(1.26)
    const r = 1.03 + jitter(0.34)
    puff(x + shear * 0.5, y, h * 0.51, r, r, h * 0.51)
    for (let j = 0; j < 14; j++) {
      const z = 1.06 + rand() * (h - 0.72)
      const q = 0.46 + rand() * 0.69
      puff(x + shear * z * 0.137 + jitter(r), y + jitter(r), z, q, q, q * 1.21, 0.17)
    }
  }
  // Far out downwind and a little way against it: thick over the plumes, thin as a blade at its rim.
  puff(1.1, 0.3, 8.75, 8.6, 5.6, 0.62, 0.2)
  puff(0, 0.1, 8.5, 5.2, 3.9, 0.95, 0.25)
  for (let i = 0; i < 34; i++) {
    const r = rand() * 0.91 + 0.53
    const [x, y] = [jitter(6.8) + 1.2, jitter(4)]
    if (Math.hypot((x - 1.2) / 7.6, y / 5) < 1) {
      puff(x, y, 8.6 + jitter(0.22), r * 2.2, r * 1.5, r * 0.36, 0.14)
    }
  }
  for (const [x, y, r] of [
    [-1.5, -0.2, 1.7],
    [-2.6, 0.7, 1.05],
    [-0.6, 0.9, 1.1],
    [-1.9, -1.2, 0.9],
  ] as const) {
    head(b, x, y, 9.2, r, r * 0.95, r * 0.85, 12)
  }
}
/** The mother of all storms: a stack of plates that turns, and a lower one that hangs out of its foot. */
const mother = ({ puff, rand, jitter }: Builder) => {
  puff(-0.53, 0, 3.7, 3.9, 3.7, 3)
  puff(0.24, 0.34, 6.3, 8.64, 6.23, 1.45)
  puff(-1.21, -0.6, 1.23, 2.07, 1.86, 1.14)
  for (let i = 0; i < 90; i++) {
    const a = i * 0.37
    const h = 0.5 + rand() * 5.32
    const w = 1.19 + h * 0.9 + jitter(0.43)
    const q = 0.51 + rand() * 1.04
    puff(-1 + h * 0.22 + Math.cos(a) * w, Math.sin(a) * w * 0.83, h, q * 1.36, q * 1.23, q * 0.53, 0.12)
  }
  for (let i = 0; i < 22; i++) {
    const a = i * 0.22
    puff(-0.48 + 2.97 * Math.cos(a), 2.67 * Math.sin(a), 1.15 + jitter(0.43), 0.77, 0.81, 0.46 + rand() * 0.51)
  }
  // The wall cloud, and its tail that points into the rain.
  puff(-1.6, -0.9, 0.1, 1.25, 1.1, 0.85, 0.2)
  for (let i = 0; i < 8; i++) {
    puff(-1.6 + i * 0.42, -0.9 - i * 0.12, -0.1 + i * 0.09, 0.5 - i * 0.035, 0.42, 0.32 - i * 0.022, 0.14)
  }
}
/** What a storm pushes ahead of itself: a bow of cloud miles long. The steps in it come from the noise, a roll goes in front. */
const shelf = ({ puff, room, rand, jitter }: Builder) => {
  const R = 13
  const at = (a: number, r: number) => [r * Math.cos(a) - 9.5, r * Math.sin(a)] as const
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60 - 0.5) * 1.5
    const thin = 1 - Math.abs(i / 30 - 1) ** 4
    const [x, y] = at(a, R + 1.15 + jitter(0.08))
    puff(x, y, 0.62 + 0.1 * Math.sin(i * 0.4), 0.42 * thin + 0.05, 0.62, 0.36 * thin + 0.05, 0.2)
    for (const [r, z, w] of [
      [-0.6, 1.1, 0.8],
      [-1.7, 1.9, 1.2],
      [-3, 2.8, 1.5],
    ] as const) {
      const [u, v] = at(a, R + r)
      room(u, v, z, w * 1.2, w * 1.2, w)
    }
  }
  for (let i = 0; i < 46; i++) {
    const [x, y] = at((rand() - 0.5) * 1.35, R - 2.4 - rand() * 2.6)
    const r = 0.7 + rand() * 0.8
    puff(x, y, 3.2 + rand() * 1.1, r * 1.3, r * 1.3, r * 0.75)
  }
}
/** Air that waves over a mountain leaves plates where it goes up, one on top of the other. */
const lens = ({ puff, rand, jitter }: Builder) => {
  const n = 5
  const slide = 0.25 + jitter(0.3)
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    const r = [3.1, 4.3, 3.5, 3.9, 2.3][i]! + jitter(0.2)
    const [x, z] = [slide * (i - 1) + jitter(0.2), 0.9 + 2.5 * t]
    puff(x, jitter(0.24), z, r, r * 0.72, 0.27 + (1 - t) * 0.08)
    puff(x + 0.12, jitter(0.15), z - 0.12, r * 0.84, r * 0.6, 0.21)
    if (rand() < 0.5) {
      puff(x - r * 0.3, 0.2, z + 0.16, r * 0.5, r * 0.4, 0.16)
    }
  }
}
/** One alone, as clean as if it had been turned. Somebody always calls the paper. */
const saucer = ({ puff }: Builder) => {
  puff(0, 0, 1, 3.7, 3.1, 0.34, 0.05)
  puff(0.1, 0, 1.2, 2.5, 2.1, 0.4, 0.1)
  puff(0.2, 0.05, 1.62, 1.45, 1.2, 0.27, 0.08)
  puff(0, 0, 0.62, 2.7, 2.2, 0.13, 0.03)
}
/** Wind blows over still air and the edge between them breaks like surf. */
const breakers = ({ room }: Builder) => {
  for (let i = 0; i < 12; i++) {
    room(-5.5 + i, 0, 0.85, 1.1, 1.7, 1.05)
  }
}
/** One long roll from horizon to horizon, and smaller ones that come after it. */
const roll = ({ puff, jitter }: Builder) => {
  for (const [x, z, r] of [
    [2.6, 0.95, 0.86],
    [-1.6, 1.05, 0.6],
    [-5, 1.15, 0.42],
  ] as const) {
    for (let i = 0; i < 64; i++) {
      const y = (i / 63 - 0.5) * 21
      const end =
        (1 - Math.abs(i / 31.5 - 1) ** 3) * (0.84 + 0.2 * Math.sin(y * 0.9 + x * 2) + 0.1 * Math.sin(y * 2.3 + x))
      puff(
        x + 0.8 * Math.sin(y * 0.3 + x) + 0.22 * Math.sin(y * 1.1) + jitter(0.1),
        y,
        z + 0.14 * Math.sin(y * 0.7 + x) + jitter(0.07),
        r * end + 0.04,
        0.75,
        r * 0.86 * end + 0.04,
        0.25,
      )
    }
  }
}
/** A tower of heads that grows faster than it can lean. */
const TALL: Array<Head> = [
  [-1.5, 0.2, 0.9, 1, 1, 0.85, 14],
  [1.4, -0.3, 0.85, 0.95, 0.9, 0.8, 13],
  [-0.5, -0.6, 1.5, 1.2, 1.15, 1.2, 17],
  [0.5, 0.5, 1.9, 1.15, 1.1, 1.3, 17],
  [0, 0, 2.9, 1.2, 1.15, 1.3, 19],
  [0.35, 0.1, 4, 1.05, 1, 1.2, 18],
  [0.1, -0.2, 4.9, 0.95, 0.95, 1, 18],
  [0.5, 0.15, 5.7, 0.72, 0.72, 0.75, 14],
]
/** Towers in a row on one wall: rain by the evening. */
const castles = (b: Builder) => {
  const { puff, rand, jitter } = b
  for (let i = 0; i < 26; i++) {
    puff(-4 + i * 0.32, jitter(0.22), 0.3 + rand() * 0.1, 0.55, 0.42 + rand() * 0.2, 0.2)
  }
  for (let i = 0; i < 9; i++) {
    const [x, y, r] = [-3.8 + i * 0.95 + jitter(0.18), jitter(0.2), 0.3 + rand() * 0.16]
    const h = (0.5 + rand() * 1.5) * (1 - ((i - 4) / 7) ** 2)
    for (let z = 0.35, k = 0; z < 0.4 + h; z += r * 0.75, k++) {
      head(b, x + jitter(0.07), y + jitter(0.07), z, r * (1 - k * 0.05), r * (1 - k * 0.05), r * 0.9, 7)
    }
  }
}
/** Rain or ice that is gone again before it gets anywhere. The noise draws it out. */
const virga = (b: Builder) => {
  const { puff, room, rand, jitter } = b
  for (let i = 0; i < 16; i++) {
    const a = rand() * 6.3
    const q = rand() ** 0.5 * 1.9
    head(
      b,
      1.2 + q * Math.cos(a) * 1.3,
      q * Math.sin(a),
      3.5 + jitter(0.12),
      0.42 + rand() * 0.3,
      0.4 + rand() * 0.25,
      0.3 + rand() * 0.14,
      8,
    )
  }
  puff(1.2, 0, 3.4, 2.3, 1.7, 0.2)
  for (let i = 0; i < 7; i++) {
    room(1.1 - i * i * 0.075, 0, 3.1 - i * 0.55, 2.4, 2, 0.6)
  }
}
/** Air that spins as it goes up over a warm field: a horseshoe, for a minute or two. */
const horseshoe = ({ puff, jitter }: Builder) => {
  for (let i = 0; i <= 44; i++) {
    const a = (i / 44) * Math.PI
    const thin = 0.45 + 0.55 * Math.sin(a)
    puff(
      1.45 * Math.cos(a) + jitter(0.03),
      0.35 * Math.sin(a) + jitter(0.03),
      0.5 + 1.25 * Math.sin(a) + 0.3 * (1 - Math.sin(a)),
      0.17 * thin,
      0.17 * thin,
      0.15 * thin,
      0.12,
    )
  }
}
/** Two lines of small heaps along the wind, from one end of the square to the other. */
const street = (b: Builder) => {
  const { puff, rand, jitter } = b
  for (const y of [-2.35, 2.35]) {
    for (let i = 0; i < 17; i++) {
      const x = -4.5 + i * 0.56 + jitter(0.2)
      const r = (0.34 + rand() * 0.42) * (1 - 0.35 * Math.abs(Math.sin(i * 0.9 + y)))
      puff(x, y + jitter(0.12), 0.26, r * 1.25, r * 1.1, 0.26)
      if (rand() < 0.86) {
        head(b, x + jitter(0.15), y + jitter(0.24), 0.3 + r * 0.5, r, r * 0.95, r * (0.7 + rand() * 0.55), 10)
      }
    }
  }
}
/** A handful of tiny ones, new this morning. */
const lambs = (b: Builder) => {
  const { puff, rand, jitter } = b
  for (let i = 0; i < 11; i++) {
    const [x, y, r] = [jitter(3.6), jitter(3.6), 0.26 + rand() * 0.34]
    puff(x, y, 0.22, r * 1.5, r * 1.2, 0.2)
    for (let j = 0; j < 3; j++) {
      head(b, x + jitter(r), y + jitter(r * 0.7), 0.25 + r * 0.5 * rand(), r * 0.7, r * 0.65, r * 0.6, 7)
    }
  }
}
/** Two plates with nothing in between, and a smaller one that has got loose. */
const plates = ({ puff, jitter }: Builder) => {
  for (const [x, y, z, r] of [
    [0, 0, 0.7, 4.4],
    [0.6, 0.2, 1.55, 3.1],
    [2.4, 1.3, 2.35, 1.6],
  ] as const) {
    puff(x, y, z, r, r * 0.6, 0.27, 0.05)
    puff(x + 0.2, y + jitter(0.1), z + 0.1, r * 0.66, r * 0.42, 0.3, 0.08)
  }
}
/** Rags. */
const scud = ({ puff, rand, jitter }: Builder) => {
  for (let i = 0; i < 9; i++) {
    const [x, y, s] = [jitter(3.3), jitter(3), 0.45 + rand() * 0.6]
    for (let j = 0; j < 9; j++) {
      const q = (0.16 + rand() * 0.3) * s
      puff(x + jitter(1.2) * s, y + jitter(0.7) * s, 0.5 + jitter(0.35) * s, q * 1.7, q * 1.1, q * 0.7)
    }
  }
}
/** Shallow cells in rows with clear slots between them. */
const deck = ({ puff, rand, jitter, wide }: Builder) => {
  for (let i = 0; i < 10; i++) {
    for (let j = 0; j < 11; j++) {
      if (rand() < 0.17) {
        continue
      }
      const x = (i / 10) * wide + jitter(0.73)
      const y = (j / 11) * wide + 0.48 * Math.sin((x / wide) * Math.PI * 6 + j * 0.8) + jitter(0.23)
      const r = 0.7 + rand() * 0.84
      puff(x, y, 0.83 + jitter(0.13), 1.36 * r, 0.8 * r, 0.54 * r, 0.14)
      puff(x - 0.63, y + 0.16, 0.94 + jitter(0.24), r, 0.62 * r, 0.47 * r)
    }
  }
}
/** Pouches that hang from a canopy. */
const pouches = ({ puff, rand, jitter, wide }: Builder) => {
  for (let j = 0; j < 14; j++) {
    for (let i = 0; i < 13; i++) {
      const r = 0.72 + rand() * 0.4
      const h = 1.17 + rand() * 1.09
      const [x, y] = [((i + 0.5 * (j & 1)) / 13) * wide + jitter(0.34), (j / 14) * wide + jitter(0.39)]
      puff(x, y, 4.5, 2, 2, 0.9)
      puff(x, y, 3.29 + jitter(0.23), r, r * 0.96, h, 0.14)
      if (rand() < 0.32) {
        puff(x + 0.57, y - 0.51, 3.18, r * 0.58, r * 0.52, h * 0.78, 0.15)
      }
    }
  }
}
/** Waves of the air itself, under a closed sky: the noise makes them. */
const swell = ({ room, wide }: Builder) => {
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 6; j++) {
      room(((i + 0.5) / 6) * wide, ((j + 0.5) / 6) * wide, 2.2, 3, 3, 2)
    }
  }
}
/** Long swell comes from the noise. These break its surface. */
const sea = ({ puff, rand, wide }: Builder) => {
  for (let i = 0; i < 120; i++) {
    const [x, y] = [rand() * wide, rand() * wide]
    const r = 0.34 + rand() * 1.42
    const h = 0.52 + rand() ** 3 * 1.74
    puff(x, y, 1.05, r, r, h, 0.21)
    puff(x + 0.59, y + 0.34, 1.08 + h * 0.35, r * 0.61, r * 0.6, h * 0.59)
  }
}

const HEAP = { kind: 0, wide: 9.6, high: 6.6, mid: 2.4, thick: 36, fray: 1 }
/** Which is which. The first seven stand about in the squares of cells.ts, the others are put up one by one (see cast.ts). */
export const SLOT = {
  great: 0,
  long: 1,
  round: 2,
  flat: 3,
  tall: 4,
  flock: 5,
  full: 6,
  anvil: 7,
  mother: 8,
  shelf: 9,
  lens: 10,
  saucer: 11,
  breakers: 12,
  roll: 13,
  pileus: 14,
  castles: 15,
  virga: 16,
  horseshoe: 17,
  tower: 18,
  scud: 19,
  street: 20,
  street2: 21,
  lambs: 22,
  plates: 23,
} as const
export type Shape = keyof typeof SLOT
/** All that stand alone, in the order of `SLOT`. */
export const HEAPS: Array<Form> = [
  { ...HEAP, seed: 18, build: heap(GREAT) },
  { ...HEAP, seed: 7, build: heap(LONG) },
  { ...HEAP, seed: 41, build: heap(ROUND) },
  { ...HEAP, seed: 5, build: heap(FLAT, 1.05, 0.95) },
  { ...HEAP, seed: 77, build: heap(FLAT, 0.9, 1.35) },
  { ...HEAP, seed: 12, build: flock },
  { ...HEAP, seed: 93, build: heap(ROUND, 0.95, 1.12) },
  { kind: 1, seed: 3, wide: 21, high: 13.4, mid: 5.2, thick: 24, fray: 1, build: tower },
  { kind: 6, seed: 8, wide: 23, high: 12, mid: 3.3, thick: 27, fray: 0.8, build: mother },
  { kind: 8, seed: 15, wide: 22, high: 7, mid: 2.4, thick: 24, fray: 0.45, build: shelf },
  { kind: 5, seed: 29, wide: 12, high: 5.4, mid: 2, thick: 19, fray: 0, build: lens },
  { kind: 5, seed: 30, wide: 9, high: 3, mid: 1, thick: 24, fray: 0, build: saucer },
  { kind: 9, seed: 31, wide: 13, high: 3.4, mid: 0.9, thick: 13, fray: 1, build: breakers },
  { kind: 11, seed: 32, wide: 22, high: 3.4, mid: 1, thick: 18, fray: 1, build: roll },
  { ...HEAP, seed: 51, high: 9.4, mid: 3.7, cap: [-0.3, -0.72, 3.94, 1.72], build: heap(TALL, 1, 0.88) },
  { ...HEAP, seed: 52, high: 4.2, mid: 1.4, fray: 0.85, build: castles },
  { kind: 10, seed: 53, wide: 9.6, high: 6.4, mid: 1.7, thick: 20, fray: 0.5, build: virga },
  { kind: 5, seed: 54, wide: 5, high: 3.4, mid: 1.1, thick: 22, fray: 0.3, build: horseshoe },
  { ...HEAP, seed: 55, high: 9.4, mid: 3.7, build: heap(TALL, 1.02, 1.05) },
  { ...HEAP, seed: 56, high: 3.4, mid: 0.8, thick: 20, build: scud },
  { ...HEAP, seed: 57, high: 3.6, mid: 1.1, build: street },
  { ...HEAP, seed: 58, high: 3.6, mid: 1.1, build: street },
  { ...HEAP, seed: 59, high: 3.2, mid: 0.9, build: lambs },
  { kind: 5, seed: 60, wide: 12, high: 4.4, mid: 1.4, thick: 22, fray: 0, build: plates },
]
/** Those that go on for ever, and how wide a square of clouds is in their kilometers. */
export const LID = { deck: 0, pouches: 1, sea: 2, swell: 3 } as const
export type Lid = keyof typeof LID
export const LID_WIDE: Record<Lid, number> = { deck: 11, pouches: 19, sea: 9, swell: 11 }
export const SHEETS: Array<Form> = [
  { kind: 2, round: true, seed: 9, wide: 21, high: 5, mid: 1.1, thick: 20, fray: 1, build: deck },
  { kind: 3, round: true, seed: 21, wide: 21, high: 7.4, mid: 2.9, thick: 19, fray: 0.35, build: pouches },
  { kind: 4, round: true, seed: 33, wide: 21, high: 6.4, mid: 1.5, thick: 21, fray: 1, build: sea },
  { kind: 7, round: true, seed: 34, wide: 21, high: 5.4, mid: 2.2, thick: 12, fray: 0.15, build: swell },
]

/** The rough block of one: 127.5 is its skin, more is inside. `far`: how far from it one is in the air around it, coarser. `box`: middle and half the size of what there is. */
export interface Rough {
  data: Uint8Array<ArrayBuffer>
  far: Uint8Array<ArrayBuffer>
  off: [number, number, number]
  box: [number, number, number, number, number, number]
}
/** Cells across and up in `far`, and how many kilometers 255 is. */
export const AIRY = [ROUGH[0] / 2, ROUGH[1] / 2] as const
export const MOST = 3
/** Kept, since every part has the same clouds over it. */
const kept = new Map<Form, Rough>()
export function* rough(form: Form): Steps<Rough> {
  const old = kept.get(form)
  if (old) {
    return old
  }
  const [n, nz] = ROUGH
  const data = new Uint8Array(n * n * nz)
  const rand = dice(form.seed)
  const round = !!form.round
  const list: Array<number> = []
  const off: [number, number, number] = [rand(), rand(), rand()]
  const spare: Array<number> = []
  form.build({
    puff: (x, y, z, rx, ry, rz, k = 0.095) => list.push(x, y, z, rx, ry, rz, k),
    room: (...q) => spare.push(...q),
    rand,
    jitter: (a) => (2 * rand() - 1) * a,
    wide: form.wide,
  })
  const [s, sz] = [n / form.wide, nz / form.high]
  const gain = 127.5 / 0.84
  for (let q = 0; q < list.length; q += 7) {
    if (q % 42 === 35) {
      yield
    }
    const [x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, k = 0] = list.slice(q, q + 7)
    const r = Math.min(rx, ry, rz)
    const far = 1 + Math.min(0.86, 0.49 / r)
    const [cx, cy, cz] = [
      x * s + (round ? 0 : n * 0.5) - 0.5,
      y * s + (round ? 0 : n * 0.5) - 0.5,
      (z - form.mid) * sz + nz * 0.5 - 0.5,
    ]
    const [ax, ay, az] = [rx * s, ry * s, rz * sz]
    let [x0, x1, y0, y1] = [
      Math.floor(cx - ax * far),
      Math.ceil(cx + ax * far) + 1,
      Math.floor(cy - ay * far),
      Math.ceil(cy + ay * far) + 1,
    ]
    if (!round) {
      x0 = Math.max(0, x0)
      x1 = Math.min(n, x1)
      y0 = Math.max(0, y0)
      y1 = Math.min(n, y1)
    }
    const [z0, z1] = [Math.max(0, Math.floor(cz - az * far)), Math.min(nz, Math.ceil(cz + az * far) + 1)]
    const width = k * gain
    for (let l = z0; l < z1; l++) {
      const dz = ((l - cz) / az) ** 2
      for (let j = y0; j < y1; j++) {
        const d = dz + ((j - cy) / ay) ** 2
        if (d > far * far) {
          continue
        }
        const row = (l * n + (((j % n) + n) % n)) * n
        for (let m = x0; m < x1; m++) {
          const e = d + ((m - cx) / ax) ** 2
          if (e > far * far) {
            continue
          }
          const i = row + (((m % n) + n) % n)
          const v = 127.5 + gain * r * (1 - Math.sqrt(e))
          const b = data[i]!
          const t = Math.max(0, width - Math.abs(b - v))
          data[i] = Math.min(255, Math.max(v, b) + (0.25 * t * t) / width + 0.5)
        }
      }
    }
  }
  yield
  const made = { data, off, ...(yield* around(form, data, spare)) }
  kept.set(form, made)
  return made
}
/** How far it is from every place to the nearest that may hold cloud. */
const around = function* (form: Form, data: Uint8Array, spare: Array<number>): Steps<Pick<Rough, 'far' | 'box'>> {
  const [n] = ROUGH
  const [m, mz] = AIRY
  const round = !!form.round
  const d = new Float32Array(m * m * mz).fill(MOST)
  const lo = [m, m, mz]
  const hi = [-1, -1, -1]
  for (let l = 0; l < mz; l++) {
    for (let j = 0; j < m; j++) {
      for (let i = 0; i < m; i++) {
        if (i + j === 0) {
          yield
        }
        let most = 0
        for (let q = 0; q < 8; q++) {
          most = Math.max(most, data[((l * 2 + (q >> 2)) * n + j * 2 + ((q >> 1) & 1)) * n + i * 2 + (q & 1)]!)
        }
        // Noise pushes the skin out by up to half a kilometer: that far from the rough one there may be some.
        if (most < 54) {
          const [x, y, z] = [
            ((i + 0.5) / m) * form.wide,
            ((j + 0.5) / m) * form.wide,
            ((l + 0.5) / mz - 0.5) * form.high + form.mid,
          ]
          let any = false
          for (let q = 0; q < spare.length && !any; q += 6) {
            let [u, v] = [x - spare[q]! - (round ? 0 : form.wide / 2), y - spare[q + 1]! - (round ? 0 : form.wide / 2)]
            if (round) {
              u -= Math.round(u / form.wide) * form.wide
              v -= Math.round(v / form.wide) * form.wide
            }
            any = (u / spare[q + 3]!) ** 2 + (v / spare[q + 4]!) ** 2 + ((z - spare[q + 2]!) / spare[q + 5]!) ** 2 < 1
          }
          // The veil over its head.
          if (form.cap) {
            const [a, b, c, r] = form.cap
            const e = Math.hypot(x - form.wide / 2 - a, y - form.wide / 2 - b, (z - c) / 0.62)
            any ||= Math.abs(e - r) < 0.35 && z > c - 0.3
          }
          if (!any) {
            continue
          }
        }
        d[(l * m + j) * m + i] = 0
        for (const [k, v] of [i, j, l].entries()) {
          lo[k] = Math.min(lo[k]!, v)
          hi[k] = Math.max(hi[k]!, v)
        }
      }
    }
  }
  const [s, sz] = [form.wide / m, form.high / mz]
  // There and back, each cell asks the ones before it.
  const near: Array<[number, number, number, number]> = []
  for (let z = -1; z <= 0; z++) {
    for (let y = -1; y <= 1; y++) {
      for (let x = -1; x <= 1; x++) {
        if (z < 0 || y < 0 || (y === 0 && x < 0)) {
          near.push([x, y, z, Math.hypot(x * s, y * s, z * sz)])
        }
      }
    }
  }
  for (let pass = 0; pass < (round ? 4 : 2); pass++) {
    const back = (pass & 1) !== 0 ? -1 : 1
    for (let c = 0; c < d.length; c++) {
      if (c % 6000 === 0) {
        yield
      }
      const at = back > 0 ? c : d.length - 1 - c
      if (d[at] === 0) {
        continue
      }
      const [i, j, l] = [at % m, Math.floor(at / m) % m, Math.floor(at / (m * m))]
      let v = d[at]!
      for (const [x, y, z, far] of near) {
        let [a, b] = [i + x * back, j + y * back]
        const e = l + z * back
        if (e < 0 || e >= mz) {
          continue
        }
        if (round) {
          a = (a + m) % m
          b = (b + m) % m
        } else if (a < 0 || b < 0 || a >= m || b >= m) {
          continue
        }
        const w = d[(e * m + b) * m + a]! + far
        if (w < v) {
          v = w
        }
      }
      d[at] = v
    }
  }
  // Half a cell more or less, and the way round corners is a little longer than it is.
  const far = new Uint8Array(d.length)
  for (let i = 0; i < d.length; i++) {
    far[i] = Math.min(255, Math.max(0, (d[i]! * 0.92 - s * 0.9) / MOST) * 255)
  }
  const box = [0, 1, 2].map((k) => {
    const [q, w] = k < 2 ? [s, form.wide] : [sz, form.high]
    const [a, b] = [Math.max(0, lo[k]! - 1) * q, Math.min(k < 2 ? m : mz, hi[k]! + 2) * q]
    return [(a + b) / 2 - w / 2 + (k < 2 ? 0 : form.mid), (b - a) / 2]
  })
  const wrap: Rough['box'] = [box[0]![0]!, box[1]![0]!, box[2]![0]!, box[0]![1]!, box[1]![1]!, box[2]![1]!]
  return { far, box: wrap }
}
