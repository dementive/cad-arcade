/** Things that hang under the city, right way up: lanterns, roots, gardens in trays on stone posts, and the dock of an airship. */
import type { Rng } from '../streets/grid'
import { face, LEAVES, ROOFS } from './houses'
import { BLOCKS, GREENS, held, type Kit, lamp, METAL, PLANKS, SLATES, SMOOTH } from '../render/kit'
import { CORBEL, FLIP, IRON, hanger, FLOWERS, lantern } from './cliffwork'

/** Columns under a road deck. */
export const pier = (k: Kit, x: number, y: number, low: number, high: number, angle: number, w: number) => {
  if (high - low < 0.25) {
    return
  }
  k.at(x, y, low, angle, 0.4)
  k.put('box', 0, 0, -0.1, 0.3, Math.min(0.8, w), high - low - 0.2, '#a5a098', SMOOTH).put(
    'box',
    0,
    0,
    high - low - 0.42,
    0.42,
    w * 1.7,
    0.22,
    '#aea99f',
    SMOOTH,
  )
}
// ------------------------------------------------------------ hanging things, for under the city

export const lanterns = (k: Kit, x: number, y: number, z: number, len: number, rng: Rng) => {
  k.at(x, y, z, 0, rng.next())
  k.put('box', 0, 0, -len, 0.09, 0.09, len + 0.05, '#6b6f78', held()).put(
    'taper',
    0,
    0,
    0.05,
    0.8,
    0.8,
    0.5,
    CORBEL,
    held(BLOCKS),
    FLIP,
  )
  for (let q = len; q > 1; q -= rng.range(1.6, 2.6)) {
    k.put('box', 0, 0, -q + 0.5, 0.6, 0.6, 0.07, IRON).put(
      'ball',
      0,
      0,
      -q + 0.2,
      0.62,
      0.62,
      0.7,
      rng.pick(['#ffb765', '#ffd08a', '#ff8f5a', '#ffe2a8']),
      lamp(6, 0.35),
    )
  }
}
export const roots = (k: Kit, x: number, y: number, z: number, len: number, rng: Rng) => {
  k.at(x, y, z, rng.range(0, 6), rng.next())
  let p: [number, number, number] = [0, 0, 0.1]
  const n = 5
  for (let i = 0; i < n; i++) {
    const q: [number, number, number] = [p[0] + rng.range(-0.3, 0.3), p[1] + rng.range(-0.3, 0.3), p[2] - len / n]
    k.bar('cyl', p, q, 0.42 * (1 - i / n) + 0.08, '#6a523a', held())
    if (i !== 0) {
      k.put('leaf', q[0], q[1], q[2], 0.4, 0.4, 0.36, rng.pick(LEAVES))
    }
    p = q
  }
}
/** Where the four posts of a garden stand, and how stout they are: as stout as the tray is wide. */
export const gardenPosts = (w: number) => {
  const t = 0.3 + w * 0.035
  return { t, u: w * 0.5 - t * 0.4, v: w * 0.35 - t * 0.4 }
}
/** A garden in a tray, right way up, on four stone posts that come down out of the rock. `rock`: how much higher than `z` that is over each of them, and between each pair. */
export const hangingGarden = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  drop: number,
  w: number,
  turn: number,
  rock: (u: number, v: number) => number | null,
  rng: Rng,
) => {
  k.at(x, y, z - drop, turn, rng.next())
  k.put('block', 0, 0, -0.4, w, w * 0.7, 0.4, '#8a6a48', PLANKS)
    .put('box', 0, 0, 0, w * 0.94, w * 0.64, 0.05, '#66803a', GREENS)
    .put('box', 0, 0, 0.03, w * 0.96, 0.32, 0.03, '#b9a888')
  // The path runs out between them at both ends.
  const { t, u, v } = gardenPosts(w)
  for (const a of [-u, u]) {
    k.put('block', a, 0, -0.52, t * 1.2, w * 0.74, 0.3, CORBEL, held(BLOCKS))
    for (const b of [-v, v]) {
      hanger(k, a, b, -0.5, drop + (rock(a, b) ?? 0), t)
    }
    // Arms between each pair, well over anybody's head.
    const mid = rock(a, 0)
    if (drop > 2.6 && mid !== null && Math.abs(mid) < 0.8) {
      for (const s of [-1, 1]) {
        k.bar('box', [a, s * v, Math.max(1.5, drop - v * 1.3)], [a, 0, drop + mid + 0.05], t * 0.55, CORBEL, held())
      }
    }
  }
  for (let i = 0; i < w * 3; i++) {
    const [u, v] = [rng.range(-0.42, 0.42) * w, rng.range(-0.27, 0.27) * w]
    const s = rng.range(0.4, 0.95)
    if (Math.abs(v) > 0.22) {
      k.put('cyl', u, v, 0, s * 0.14, s * 0.14, s * 0.5, '#5d4937', held()).put(
        i % 3 !== 0 ? 'leaf' : 'poplar',
        u,
        v,
        i % 3 !== 0 ? s * 0.32 : s * 0.1,
        s * (i % 3 !== 0 ? 0.78 : 0.6),
        s * (i % 3 !== 0 ? 0.78 : 0.6),
        s * (i % 3 !== 0 ? 0.78 : 1.25),
        rng.pick(LEAVES),
      )
    }
  }
  // It spills over the edge, each strand from the soil down.
  for (let i = 0; i < 16; i++) {
    const [side, long] = [i % 2 !== 0 ? -1 : 1, rng.range(0.8, 1.7)]
    const [u, v] =
      i < 12
        ? [((i >> 1) / 5 - 0.5) * w * 0.9, side * 0.345 * w]
        : [side * 0.495 * w, ((i >> 1) % 2 !== 0 ? 0.17 : -0.17) * w]
    const c = i % 5 !== 0 ? rng.pick(LEAVES) : rng.pick(FLOWERS)
    k.put('leaf', u, v, -0.24, 0.5, 0.42, 0.42, c).put(
      'leaf',
      u,
      v + (i < 12 ? side * 0.05 : 0),
      0.06 - long,
      0.34,
      0.24,
      long,
      c,
    )
  }
  // A summer house nobody has the ladder for.
  for (const [u, v] of [
    [-0.3, -0.3],
    [0.3, -0.3],
    [0.3, 0.3],
    [-0.3, 0.3],
  ] as const) {
    k.put('cyl', u, v, 0.05, 0.04, 0.04, 0.6, '#e4ddcf')
  }
  k.put('cone', 0, 0, 0.65, 0.95, 0.95, 0.4, ROOFS[0]!, SLATES)
  lantern(k, w * 0.4, 0, 0.04, 0.6)
}
/** Rails under the ceiling for the inspection cradle. */
export const gantryRails = (k: Kit, a: [number, number, number], b: [number, number, number]) => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  k.at(a[0], a[1], a[2], Math.atan2(b[1] - a[1], b[0] - a[0]), 0.5)
  for (const s of [-0.8, 0.8]) {
    k.put('block', len / 2, s, -0.52, len, 0.16, 0.18, '#b9883a', held())
  }
  for (let u = 0; u <= len; u += 2.4) {
    for (const s of [-0.8, 0.8]) {
      k.put('box', u, s, -0.4, 0.26, 0.26, 0.45, CORBEL, held(BLOCKS))
    }
  }
}
/** A mooring arm out from under the edge, with a waiting room that somebody regrets. */
export const airshipDock = (k: Kit, x: number, y: number, z: number, angle: number, len: number) => {
  k.at(x, y, z, angle, 0.5)
  k.put('block', len / 2, 0, -1.47, len, 0.9, 0.07, '#a88a62', PLANKS).put(
    'block',
    len / 2,
    0,
    -1.74,
    len,
    0.42,
    0.27,
    '#59626a',
    held(METAL),
  )
  // Two trusses, tied back to the rock at the root of it.
  const tip = [len, -1.3] as const
  const chord = (u: number) => tip[1] * (u / tip[0]) ** 1.4 - 0.02
  for (const s of [-0.56, 0.56]) {
    k.put('box', len / 2, s, -1.08, len, 0.024, 0.024, IRON).put(
      'block',
      len / 2,
      s,
      -1.6,
      len,
      0.16,
      0.2,
      '#59626a',
      held(METAL),
    )
    for (const u of [0.1, 2.5]) {
      hanger(k, u, s, -1.6, 0, 0.3)
    }
    for (let u = 0, i = 0; u < len - 0.1; u += 1.25, i++) {
      const v = Math.min(len, u + 1.25)
      k.bar('box', [u, s, chord(u)], [v, s, chord(v)], 0.16, '#59626a', held(METAL))
      if (u > 2.5) {
        k.bar('box', [u, s, -1.5], [u, s, chord(u)], 0.1, '#59626a', held(METAL)).bar(
          'box',
          [u, s, chord(u)],
          [v, s, -1.5],
          0.08,
          '#59626a',
          held(METAL),
        )
      }
    }
  }
  for (let u = 2.4; u < len; u += 2.4) {
    lantern(k, u, 0.36, -1.4, 0.6)
  }
  k.put('house', 1.4, 0, -1.4, 1.6, 0.8, 0.8, '#4d7079', face(0, 6, 0.8, 0.32, 0.6)).put(
    'roof',
    1.4,
    0,
    -0.6,
    1.7,
    0.92,
    0.32,
    '#4d5966',
  )
  k.put('cone', len, 0, -1.4, 0.5, 0.5, 0.8, '#a83f33').put(
    'ball',
    len,
    0,
    -0.55,
    0.16,
    0.16,
    0.16,
    '#ff3b30',
    lamp(9, 0.2),
  )
}
