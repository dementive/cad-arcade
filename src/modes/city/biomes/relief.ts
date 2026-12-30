import type { Biome } from './biome'
import { noise, rough } from './soil'

/*
 * The lie of the land, biome by biome: how high the ground is anywhere, before water and roads have their say. In coordinates of the part, so that two pieces of the same
 * country on both sides of a road belong to the same dune. `room`: how far it is to the edge of the wild. `s`: something that differs from part to part.
 */

export const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const mixed = (a: number, b: number, t: number) => a + (b - a) * t

type Shape = (x: number, y: number, room: number, s: number) => number

/** Dunes across the wind: a long way up, a short way down, and crests that wander. */
const dunes = (x: number, y: number, s: number, long: number, wind: number) => {
  const [c, d] = [Math.cos(wind), Math.sin(wind)]
  const [u, v] = [x * c + y * d, -x * d + y * c]
  const p = u / long + noise(v / (long * 1.5) + s, u / (long * 3)) * 1.7 + noise(v / 3.1, u / 5.3 + s) * 0.14
  const t = p - Math.floor(p)
  const up = t < 0.7 ? smooth(-0.1, 0.78, t) : 1 - smooth(0.7, 1, t)
  // No two alike, and here and there none at all.
  return up * smooth(0.18, 0.75, noise(x / 11 + s * 3, y / 11))
}
const ridge = (x: number, y: number) => 1 - Math.abs(noise(x, y) * 2 - 1)

export const RELIEF: Record<Biome, Shape> = {
  downtown: (x, y, room) =>
    0.1 + 0.55 * Math.max(0, rough(x * 0.13 + 40, y * 0.13) * 1.7 - 0.45) * smooth(0.5, 5, room),
  alps: (x, y, room, s) =>
    0.16 +
    (1.9 * ridge(x * 0.12 + s, y * 0.12) ** 2.4 +
      0.9 * ridge(x * 0.31, y * 0.31 + s) ** 2 * noise(x * 0.09, y * 0.09)) *
      smooth(0.5, 5, room),
  desert: (x, y, room, s) => 0.12 + 2.5 * dunes(x, y, s, 7.4, 0.5 + s * 0.1) * smooth(0.4, 4.6, room),
  savanna: (x, y, room, s) =>
    0.1 +
    0.7 * smooth(0.35, 0.8, noise(x * 0.085 + s, y * 0.085)) * smooth(0.5, 6, room) +
    0.12 * noise(x * 0.4, y * 0.4),
  jungle: (x, y, room, s) =>
    0.16 + (1.5 * ridge(x * 0.13 + s, y * 0.1) ** 1.6 + 0.35 * noise(x * 0.6, y * 0.6)) * smooth(0.5, 5, room),
  // Mostly at the height of the water, so what is lower is a pool.
  swamp: (x, y, room, s) => 0.16 + 1.7 * (rough(x * 0.17 + s, y * 0.17) - 0.5) * smooth(0.9, 2.6, room),
  coast: (x, y, room, s) => 0.1 + 0.8 * dunes(x, y, s + 4, 9, 1.9) ** 1.4 * smooth(0.6, 4, room),
  blossom: (x, y, room, s) =>
    0.12 + steps(1.9 * smooth(0.35, 0.85, noise(x * 0.1 + s, y * 0.1)) * smooth(0.6, 5, room), 0.34),
  autumn: (x, y, room, s) =>
    0.12 +
    1.35 * smooth(0.25, 0.9, noise(x * 0.11 + s, y * 0.11)) * smooth(0.5, 5, room) +
    0.14 * noise(x * 0.5, y * 0.5),
  tundra: (x, y, room, s) =>
    0.12 +
    (0.5 * smooth(0.5, 0.62, rough(x * 0.16 + s, y * 0.16)) + 0.25 * noise(x * 0.2, y * 0.2)) * smooth(0.5, 4, room),
  // A soft floor of needles, and gullies between the mounds.
  redwood: (x, y, room, s) =>
    0.1 +
    (0.95 * smooth(0.28, 0.72, noise(x * 0.11 + s, y * 0.11)) + 0.18 * noise(x * 0.42, y * 0.42)) *
      smooth(0.5, 5, room),
  // Long soft slopes: the fields make steps of them.
  rice: (x, y, room, s) =>
    0.1 +
    2.6 *
      smooth(0.22, 0.86, noise(x * 0.062 + s, y * 0.062) * 0.8 + noise(x * 0.15, y * 0.15 + s) * 0.2) *
      smooth(0.4, 7, room),
  // Long swells of moor, and crags that stick out of them with one steep side.
  highland: (x, y, room, s) =>
    0.12 +
    (1.5 * noise(x * 0.075 + s, y * 0.075) +
      0.7 * smooth(0.55, 0.62, rough(x * 0.13 + s + 50, y * 0.13)) +
      0.22 * noise(x * 0.4, y * 0.4)) *
      smooth(0.5, 6, room),
  volcano: (x, y, room, s) =>
    0.14 + (0.9 * dunes(x, y, s + 9, 5, 2.4) + 0.5 * ridge(x * 0.34, y * 0.34) ** 3) * smooth(0.5, 4, room),
  glow: (x, y, room) => 0.12 + 0.5 * noise(x * 0.2, y * 0.2) * smooth(0.5, 4, room),
  // What the conveyor dropped, one heap beside the other.
  swarf: (x, y, room, s) => 0.12 + heaps(x, y, s) * smooth(0.4, 3.6, room),
}

/** Flat, then up, then flat again: terraces, one `h` high each. */
const steps = (v: number, h: number) => {
  const b = v / h
  const i = Math.floor(b)
  return (i + smooth(0.62, 0.98, b - i)) * h
}
/** Cones with their feet in each other. */
const heaps = (x: number, y: number, s: number) => {
  const c = 5.2
  let v = 0
  const [i, j] = [Math.floor(x / c), Math.floor(y / c)]
  for (let b = -1; b <= 1; b++) {
    for (let a = -1; a <= 1; a++) {
      const [u, w] = [
        noise((i + a) * 7.3 + s + 0.5, (j + b) * 3.1 + 0.5),
        noise((i + a) * 2.9 + 0.5, (j + b) * 8.7 + s + 0.5),
      ]
      const [r, h] = [1.8 + 2.2 * u, 0.5 + 1.5 * w * u]
      const d = Math.hypot(x - (i + a + 0.2 + 0.6 * w) * c, y - (j + b + 0.2 + 0.6 * u) * c) / r
      if (d < 1) {
        v = Math.max(v, h * (1 - d) ** 1.25 * (1 - 0.25 * smooth(0.25, 0, d)))
      }
    }
  }
  return v + 0.1 * noise(x * 0.9, y * 0.9)
}

/** Big things in the landscape, each round its own middle: `q` is 0 there and 1 at its foot. The height it adds, given what was there. */
export type Form = 'mount' | 'volcano' | 'mesa' | 'hill' | 'terraces' | 'heap' | 'berg'
/** How high it gets for how wide it is, and at most. */
export const HIGH: Record<Form, [number, number]> = {
  mount: [1.04, 12],
  volcano: [0.72, 7.6],
  mesa: [0.62, 4.6],
  hill: [0.36, 3],
  terraces: [0.5, 4],
  heap: [0.66, 5],
  berg: [0.42, 2.8],
}
export const FORMS: Record<Form, (dx: number, dy: number, r: number, high: number, s: number, was: number) => number> =
  {
    mount: (dx, dy, r, high, s, was) => {
      const [d, a] = [Math.hypot(dx, dy), Math.atan2(dy, dx)]
      const q = d / r
      const fold = ridge(dx * 0.42 + s, dy * 0.42 + s)
      const spur = 0.5 + 0.5 * Math.cos(a * 5 + s + 1.4 * Math.sin(a * 2))
      // A summit, a shoulder on one side of it, and spurs between gullies.
      const main = Math.max(0, 1 - q * (1 + 0.34 * spur)) ** 1.32 * (0.74 + 0.42 * fold)
      const side =
        0.62 *
        Math.max(0, 1 - Math.hypot(dx - Math.cos(s * 7) * r * 0.38, dy - Math.sin(s * 7) * r * 0.38) / (r * 0.58)) **
          1.25 *
        (0.7 + 0.5 * fold)
      return (
        mixed(was, was * 0.5, smooth(1, 0.5, q)) +
        high * Math.max(main, side) * (1 + 0.12 * (noise(dx * 1.3, dy * 1.3 + s) - 0.5))
      )
    },
    volcano: (dx, dy, r, high, s, was) => {
      const q = Math.hypot(dx, dy) / r
      const lip = 0.3
      const gully = 1 - 0.13 * (0.5 + 0.5 * Math.cos(Math.atan2(dy, dx) * 11 + s)) * smooth(lip, 0.5, q)
      return q > lip
        ? was * smooth(0.6, 1, q) + high * Math.max(0, (1 - q) / (1 - lip)) ** 1.5 * gully
        : high * (0.66 + 0.34 * smooth(lip * 0.45, lip, q)) + 0.2
    },
    // Cut in steps by whoever roughed it out, with rubble at the foot of each.
    mesa: (dx, dy, r, high, s, was) => {
      const a = Math.atan2(dy, dx)
      const q =
        (Math.hypot(dx, dy) / r) *
          (1 + 0.16 * Math.sin(a * 2 + s) + 0.12 * Math.sin(a * 3 + s * 2.3) + 0.07 * Math.sin(a * 7 + s)) +
        0.1 * (noise(dx * 0.8 + s, dy * 0.8) - 0.5)
      const w = Math.min(0.11, 0.42 / r)
      let v = 0
      for (const [at, h, foot] of [
        [0.42, 0.36, 0.07],
        [0.6, 0.34, 0.08],
        [0.8, 0.3, 0.16],
      ] as const) {
        v += h * (0.8 * smooth(at + w, at, q) + 0.2 * smooth(at + w + foot, at + w * 0.5, q))
      }
      return mixed(was, was * 0.25, smooth(1, 0.8, q)) + high * v
    },
    hill: (dx, dy, r, high, s, was) => {
      const q = Math.hypot(dx, dy) / r + 0.16 * (noise(dx * 0.35 + s, dy * 0.35) - 0.5)
      return was + high * smooth(1, 0.12, q)
    },
    terraces: (dx, dy, r, high, s, was) => {
      const q = Math.hypot(dx, dy) / r + 0.22 * (noise(dx * 0.3 + s, dy * 0.3) - 0.5)
      return mixed(was, 0.12, smooth(1.02, 0.9, q)) + steps(high * Math.max(0, 1 - q * q * 1.02), 0.4)
    },
    heap: (dx, dy, r, high, s, was) => {
      const q = Math.hypot(dx, dy) / r
      const second =
        0.55 * Math.max(0, 1 - Math.hypot(dx - Math.cos(s) * r * 0.44, dy - Math.sin(s) * r * 0.44) / (r * 0.5)) ** 1.15
      return (
        was * smooth(0.5, 1, q) +
        high *
          Math.max(Math.max(0, 1 - q) ** 1.2 * (1 - 0.12 * smooth(0.16, 0, q)), second) *
          (1 + 0.1 * (noise(dx * 1.1, dy * 1.1 + s) - 0.5))
      )
    },
    // A tongue of ice: flat on top, split by crevasses, and a cliff in front.
    berg: (dx, dy, r, high, s, was) => {
      const [c, d] = [Math.cos(s), Math.sin(s)]
      const [u, v] = [(dx * c + dy * d) / r, (-dx * d + dy * c) / (r * 0.72)]
      const q =
        Math.hypot(Math.max(0, u + 0.25) * 1.2 + Math.min(0, u + 0.25), v) +
        0.12 * (noise(dx * 0.6 + s, dy * 0.6) - 0.5)
      const crack = smooth(0.12, 0.02, Math.abs(noise(u * 5 + v * 1.6 + s, v * 1.4) - 0.5)) * smooth(0.9, 0.5, q)
      return (
        mixed(was, was * 0.3, smooth(1, 0.8, q)) +
        high * (smooth(0.98, 0.82, q) * (0.72 + 0.28 * smooth(0.5, -0.8, u))) * (1 - 0.34 * crack)
      )
    },
  }
