/*
 * What grows and lies about where nobody built. Everything stands on its own ground point: `z` is the soil, and roots go a little way in.
 */
import { Quaternion, Vector3 } from 'three'
import type { Rng } from '../streets/grid'
import { BLOCKS, type Kit, lamp, MATTE, PLANKS, RIBS, SMOOTH } from '../render/kit'
import { TAU } from '../sim/geom'
const Y = new Vector3(0, 1, 0)
const tip = (a: number, by: number) => new Quaternion().setFromAxisAngle(new Vector3(-Math.sin(a), Math.cos(a), 0), by)
const start = (k: Kit, x: number, y: number, z: number, rng: Rng) => k.at(x, y, z, rng.range(0, TAU), rng.next())

const FOREST = ['#47693a', '#53763c', '#5d7f3f', '#3f6136']
/** Needles. Any darker, and in the shade of a wall a spruce is a black hole. */
export const PINE = ['#4d734a', '#577d4c', '#456a4a']

export const oak = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  s: number,
  rng: Rng,
  colors: ReadonlyArray<string> = FOREST,
) => start(k, x, y, z, rng).plant('oak', 0, 0, 0, s * 1.14, rng.pick(colors), { bark: '#6a5a48' })
export const pine = (k: Kit, x: number, y: number, z: number, s: number, rng: Rng, snow = 0) =>
  start(k, x, y, z, rng).plant('spruce', 0, 0, 0, s * 1.43, rng.pick(PINE), {
    bark: '#5b4636',
    snow: snow > rng.next() ? 0.8 : 0,
    wide: rng.range(0.9, 1.15),
  })
/** White trunk, small bright leaves, usually a few together. */
export const birch = (k: Kit, x: number, y: number, z: number, s: number, rng: Rng) =>
  start(k, x, y, z, rng).plant('birch', 0, 0, 0, s * 1.4, rng.pick(['#8fa548', '#a8ab45', '#b9a83f', '#c9a13a']), {
    bark: '#ece8dc',
  })
export const blossom = (k: Kit, x: number, y: number, z: number, s: number, rng: Rng) =>
  start(k, x, y, z, rng).plant('cherry', 0, 0, 0, s * 1.05, '#7d6a3e', {
    second: rng.pick(['#f0b2c8', '#f4c6d4', '#f7dbe3', '#ea9fbc']),
    bark: '#4d3a35',
  })
/** Flat on top, bare below. */
export const acacia = (k: Kit, x: number, y: number, z: number, s: number, rng: Rng) =>
  start(k, x, y, z, rng).plant('acacia', 0, 0, 0, s * 1.05, rng.pick(['#7f8c3e', '#8a8f45', '#6f8038']), {
    bark: '#6d5540',
  })
export const palm = (k: Kit, x: number, y: number, z: number, s: number, rng: Rng) =>
  start(k, x, y, z, rng).plant('coconut', 0, 0, 0, s * 1.35, rng.pick(['#64863c', '#587c38', '#728f42']), {
    second: '#a98d58',
    bark: '#9a8a74',
  })
/** A tall one out of the jungle: roots like fins, a bare trunk, and all its leaves at the top. */
export const kapok = (k: Kit, x: number, y: number, z: number, s: number, rng: Rng) =>
  start(k, x, y, z, rng).plant('kapok', 0, 0, 0, s * 1.55, rng.pick(['#2f6b34', '#3b7a38', '#28592f']), {
    bark: '#9c917c',
  })
/** Stands in the water on its own legs. */
export const mangrove = (k: Kit, x: number, y: number, z: number, s: number, rng: Rng) =>
  start(k, x, y, z, rng).plant('mangrove', 0, 0, -0.06, s * 1.1, rng.pick(['#4d7a3a', '#5a8240', '#436c38']), {
    bark: '#7a6450',
  })
/** Hangs its hair in the water. */
export const willow = (k: Kit, x: number, y: number, z: number, s: number, rng: Rng) =>
  start(k, x, y, z, rng).plant('willow', 0, 0, 0, s * 1.2, rng.pick(['#93a650', '#86a04c', '#a0ad58']), {
    bark: '#6a5742',
  })
export const saguaro = (k: Kit, x: number, y: number, z: number, s: number, rng: Rng) =>
  start(k, x, y, z, rng).plant('saguaro', 0, 0, 0, s * 1.05, '#5a7a48', {
    bark: rng.pick(['#5f8450', '#6b8e58', '#567a4c']),
    wide: 1.1,
  })
export const barrel = (k: Kit, x: number, y: number, z: number, s: number, rng: Rng) => {
  start(k, x, y, z, rng)
    .put('ball', 0, 0, s * 0.4, s, s, s, '#5f8a4c', RIBS)
    .put('bloom', 0, 0, s * 0.72, s * 0.5, s * 0.5, s * 0.26, rng.pick(['#e0567c', '#f0b440', '#e8743c']))
}
const ROCKS = ['#8f8c84', '#9c978c', '#7e7b75']
export const rock = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  s: number,
  rng: Rng,
  colors: ReadonlyArray<string> = ROCKS,
) => {
  k.stones.push([x, y, s * 0.6])
  start(k, x, y, z, rng).put(
    'rock',
    0,
    0,
    -s * 0.12,
    s * rng.range(0.8, 1.3),
    s * rng.range(0.7, 1.05),
    s * rng.range(0.55, 0.95),
    rng.pick(colors),
  )
}
export const rocks = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  s: number,
  rng: Rng,
  colors: ReadonlyArray<string> = ROCKS,
) => {
  k.stones.push([x, y, s * 0.95])
  const c = rng.pick(colors)
  start(k, x, y, z, rng)
    .put('rock', 0, 0, -s * 0.14, s, s * 0.8, s * 0.8, c)
    .put('rock', s * 0.55, s * 0.12, -s * 0.1, s * 0.5, s * 0.46, s * 0.4, c)
    .put('rock', -s * 0.3, s * 0.46, -s * 0.1, s * 0.42, s * 0.36, s * 0.3, c, MATTE, 1.4)
}
export const grass = (k: Kit, x: number, y: number, z: number, s: number, rng: Rng, color = '#7f9a48') =>
  start(k, x, y, z, rng).plant(rng.chance(0.75) ? 'grass' : 'meadow', 0, 0, -0.03, s * rng.range(0.7, 1.05), color, {
    second: '#c8bc78',
    wide: 0.85,
  })
export const reeds = (k: Kit, x: number, y: number, z: number, s: number, rng: Rng) =>
  start(k, x, y, z, rng).plant('reeds', 0, 0, -0.12, s * 1.7, rng.pick(['#7c8d48', '#8c9a50', '#6f8342']), {
    second: '#6b4526',
  })
export const fern = (k: Kit, x: number, y: number, z: number, s: number, rng: Rng, color = '#4f7f38') =>
  start(k, x, y, z, rng).plant('fern', 0, 0, -0.03, s * 0.52, color)
const FLOWERS = ['daisies', 'tulips', 'daisies', 'lupins'] as const
const PETALS = ['#e8d24a', '#e86a4a', '#d65a8f', '#f1ece0', '#8a6fd0', '#5a8ad8', '#e89a3a']
/** Green below, one sort of flower above. */
export const flowers = (k: Kit, x: number, y: number, z: number, s: number, rng: Rng, color?: string) => {
  const c = color ?? rng.pick(PETALS)
  return start(k, x, y, z, rng).plant(rng.pick(FLOWERS), 0, 0, -0.03, s * 0.62, '#6f9142', {
    second: c,
    bark: '#d8a020',
  })
}
export const toadstool = (k: Kit, x: number, y: number, z: number, s: number, rng: Rng) => {
  start(k, x, y, z, rng)
  for (const [px, py, q] of [
    [0, 0, 1],
    [0.6, 0.3, 0.6],
    [-0.3, 0.6, 0.45],
  ] as const) {
    k.put('cyl', px * s, py * s, -0.03, s * 0.2 * q, s * 0.2 * q, s * 0.5 * q + 0.03, '#efe6d2').put(
      'dome',
      px * s,
      py * s,
      s * 0.42 * q,
      s * 0.75 * q,
      s * 0.75 * q,
      s * 0.7 * q,
      '#c0392b',
    )
  }
}
export const log = (k: Kit, x: number, y: number, z: number, s: number, rng: Rng) => {
  start(k, x, y, z, rng)
    .put(
      'cyl',
      -s * 0.5,
      0,
      s * 0.09,
      s * 0.22,
      s * 0.22,
      s,
      '#6a5340',
      MATTE,
      new Quaternion().setFromAxisAngle(Y, Math.PI / 2),
    )
    .put('leaf', 0, 0, s * 0.1, s * 0.5, s * 0.22, s * 0.14, '#6c8a44')
    .plant('fern', s * 0.3, s * 0.1, -0.02, s * 0.3, '#5f8a3e')
}
export const lilies = (k: Kit, x: number, y: number, z: number, rng: Rng) => {
  start(k, x, y, z, rng)
  for (let i = 0; i < 6; i++) {
    const [px, py, s] = [
      Math.cos(i * 1.9) * (0.1 + i * 0.075),
      Math.sin(i * 1.9) * (0.1 + i * 0.075),
      rng.range(0.14, 0.24),
    ]
    k.put('cyl', px, py, -0.01, s, s, 0.022, i % 2 !== 0 ? '#5f8f45' : '#6f9d4c')
    if (i % 3 === 0) {
      k.put('bloom', px, py, 0.0, s * 0.6, s * 0.6, 0.07, i !== 0 ? '#f0dbe4' : '#e98fb0')
    }
  }
}

// ---------------------------------------------------------------- one of each

/** The tree everything is measured from: roots, forks, a stair round the trunk and a house in the crown. */
export const giantTree = (k: Kit, x: number, y: number, z: number, h: number, rng: Rng) => {
  k.at(x, y, z, rng.range(0, TAU), rng.next())
  const t = h * 0.075
  k.plant('giant', 0, 0, -0.03 * h, h * 1.02, rng.pick(['#567f3e', '#5b8a3e']), { bark: '#6b5540' })
  // Planks let into the bark, once and a half round, up to the first fork.
  const steps = Math.round((h * 0.3) / 0.09)
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * TAU * 1.5
    k.put(
      'box',
      Math.cos(a) * (t + 0.12),
      Math.sin(a) * (t + 0.12),
      0.1 + i * 0.09,
      0.34,
      0.16,
      0.03,
      '#a5835a',
      PLANKS,
      a,
    )
    if (i % 4 === 0) {
      k.put(
        'box',
        Math.cos(a) * (t + 0.27),
        Math.sin(a) * (t + 0.27),
        0.1 + i * 0.09,
        0.02,
        0.02,
        0.24,
        '#8a6a48',
        MATTE,
        a,
      )
    }
  }
  const deck = 0.1 + steps * 0.09
  k.put('tube', 0, 0, deck, t * 2 + 1.1, t * 2 + 1.1, 0.06, '#a5835a', PLANKS)
  for (let i = 0; i < 12; i++) {
    k.put(
      'box',
      Math.cos((i / 12) * TAU) * (t + 0.5),
      Math.sin((i / 12) * TAU) * (t + 0.5),
      deck + 0.05,
      0.025,
      0.025,
      0.2,
      '#8a6a48',
      MATTE,
      (i / 12) * TAU,
    )
  }
  const a = 0.6
  k.put(
    'house',
    Math.cos(a) * (t + 0.22),
    Math.sin(a) * (t + 0.22),
    deck + 0.05,
    0.42,
    0.44,
    0.4,
    '#b98a58',
    [60, 0.4, 0.22, 0.9],
    a,
  ).put('roof', Math.cos(a) * (t + 0.22), Math.sin(a) * (t + 0.22), deck + 0.45, 0.56, 0.58, 0.24, '#7a4a35', MATTE, a)
  for (let i = 0; i < 6; i++) {
    k.bar(
      'box',
      [Math.cos(i * 1.05) * t * 2.2, Math.sin(i * 1.05) * t * 2.2, h * 0.6],
      [Math.cos(i * 1.05) * t * 2.2, Math.sin(i * 1.05) * t * 2.2, h * 0.42],
      0.012,
      '#3a3a34',
    ).put(
      'ball',
      Math.cos(i * 1.05) * t * 2.2,
      Math.sin(i * 1.05) * t * 2.2,
      h * 0.42,
      0.12,
      0.12,
      0.14,
      '#ffcf80',
      lamp(6, 0.15),
    )
  }
}

/** Red stone, worn through: two feet and a back, each lump sunk well into the next. */
export const rockArch = (
  k: Kit,
  at: (x: number, y: number) => number,
  x: number,
  y: number,
  turn: number,
  span: number,
  rng: Rng,
  colors: ReadonlyArray<string>,
) => {
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  const n = 11
  const h = span * 0.86
  let last: [number, number] | null = null
  k.at(x, y, at(x, y), turn, rng.next())
  const z0 = Math.min(at(x - (c * span) / 2, y - (s * span) / 2), at(x + (c * span) / 2, y + (s * span) / 2)) - at(x, y)
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const a = Math.PI * (1 - t)
    const px = (Math.cos(a) * span) / 2
    const pz = z0 - 0.35 + Math.sin(a) ** 0.72 * h
    // Fat feet, a thin back.
    const w = span * (0.2 + 0.12 * Math.abs(Math.cos(a)) ** 2) * rng.range(0.95, 1.08)
    // Beds of stone: one color at one height.
    if (last) {
      k.bar(
        'rock',
        [last[0] + (last[0] - px) * 0.45, 0, last[1] + (last[1] - pz) * 0.45],
        [px + (px - last[0]) * 0.45, 0, pz + (pz - last[1]) * 0.45],
        w,
        colors[Math.max(0, Math.floor(((pz + last[1]) / 2 / span) * 7 + 4)) % colors.length]!,
      )
    }
    last = [px, pz]
  }
  // What fell off it lies about, each on its own bit of ground.
  for (const e of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const [u, v] = [e * span * rng.range(0.46, 0.74), rng.range(-0.3, 0.3) * span]
      k.put(
        'rock',
        u,
        v,
        at(x + u * c - v * s, y + u * s + v * c) - at(x, y) - span * 0.05,
        span * 0.18,
        span * 0.16,
        span * 0.16,
        colors[i % colors.length]!,
        MATTE,
        i,
      )
    }
  }
}
/** Gauge blocks, stood on end long before anybody had a calliper. */
export const henge = (k: Kit, at: (x: number, y: number) => number, x: number, y: number, r: number, rng: Rng) => {
  const n = Math.max(7, Math.round(r * 3.2))
  const steel = ['#a9adb0', '#9fa4a8', '#b3b6b7']
  const h = 1.5
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU
    return { a, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r }
  })
  const low = Math.min(...pts.map((p) => at(p.x, p.y)))
  for (const [i, p] of pts.entries()) {
    k.at(p.x, p.y, low, p.a, rng.next())
    // One lies where it fell.
    if (i === 2) {
      k.put('box', 0.2, 0.1, at(p.x, p.y) - low - 0.04, 0.26, h, 0.5, steel[i % 3]!, SMOOTH, 0.4)
      continue
    }
    k.put('box', 0, 0, -0.2, 0.26, 0.5, h + 0.2, steel[i % 3]!, [0, 0, 0.45, 0.45])
    const q = pts[(i + 1) % n]!
    if (i === 1 || i === 2 || i % 2 !== 0) {
      continue
    }
    const [mx, my] = [(p.x + q.x) / 2, (p.y + q.y) / 2]
    k.at(mx, my, low, Math.atan2(q.y - p.y, q.x - p.x), 0.5).put(
      'box',
      0,
      0,
      h,
      Math.hypot(q.x - p.x, q.y - p.y) + 0.5,
      0.28,
      0.24,
      steel[(i + 1) % 3]!,
      [0, 0, 0.45, 0.45],
    )
  }
  k.at(x, y, at(x, y), 0.3, 0.5)
    .put('box', 0, 0, -0.1, 0.9, 0.5, 0.36, steel[1]!, SMOOTH)
    .put('cyl', 0, 0, 0.25, 0.1, 0.1, 0.16, '#d8b24a', [0.4, 0, 0.3, 0.9])
    .put('ball', 0, 0, 0.44, 0.16, 0.16, 0.16, '#d8452e', lamp(3, 0.1))
}

/** Where the water comes out of a wall: a mouth in broken stone, with something glowing in it. `p` is on the wall, `n` points out of it. */
export const spring = (k: Kit, p: Vector3, n: Vector3, w: number, rng: Rng) => {
  k.at(p.x, p.y, p.z, Math.atan2(n.y, n.x) - Math.PI / 2 + Math.PI, rng.next())
  // Local axes: -y is out of the wall.
  k.put('box', 0, 0, 0, w * 1.05, 0.05, w * 0.8, '#0e1216', SMOOTH)
  for (let i = 0; i < 13; i++) {
    const a = (i / 12) * Math.PI
    const s = w * rng.range(0.3, 0.42)
    k.put(
      'rock',
      Math.cos(a) * w * 0.62,
      -0.03,
      Math.sin(a) * w * 0.8 - s * 0.4,
      s,
      s * 0.8,
      s,
      rng.pick(['#8f8c84', '#7e7b75', '#9c978c']),
      MATTE,
      i,
    )
  }
  k.put('rock', 0, 0.02, -w * 0.34, w * 1.2, w * 0.6, w * 0.36, '#7e7b75')
  for (let i = 0; i < 7; i++) {
    const u = rng.range(-0.42, 0.42) * w
    k.put(
      'spire',
      u,
      -0.04,
      0.02,
      0.07,
      0.07,
      rng.range(0.14, 0.34) * w,
      rng.pick(['#67e0ff', '#8f7bff', '#5affc9']),
      lamp(4, 0.35),
      tip(rng.range(0, 6), 0.18),
    )
  }
  for (const e of [-1, 1]) {
    k.put('leaf', e * w * 0.7, -0.08, w * 0.15, w * 0.6, w * 0.34, w * 0.42, '#5d8a3e').put(
      'leaf',
      e * w * 0.42,
      -0.1,
      w * 0.7,
      w * 0.5,
      w * 0.3,
      w * 0.34,
      '#4f7f38',
    )
  }
}

/** A little stone vault over the end of a stream. */
export const culvert = (k: Kit, x: number, y: number, z: number, turn: number) => {
  k.at(x, y, z, turn, 0.5)
    .put('box', 0, 0, -0.2, 1.2, 0.5, 0.62, '#b9b0a0', BLOCKS)
    .put('box', 0, 0, 0.42, 1.34, 0.6, 0.08, '#cfc6b4')
    .put('box', 0, -0.25, -0.1, 0.66, 0.03, 0.4, '#12161a', SMOOTH)
}
/** Where it comes out again: a pipe through the wall, which carries it clear of the houses below. */
export const outfall = (k: Kit, p: Vector3, n: Vector3) => {
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), n)
  k.at(p.x, p.y, p.z, 0, 0.5)
    .put('tube', -n.x * 0.1, -n.y * 0.1, 0, 1.25, 1.25, 0.24, '#b9b0a0', BLOCKS, q)
    .put('tube', -n.x * 0.1, -n.y * 0.1, 0, 0.92, 0.92, 0.6, '#7d8488', RIBS, q)
    .put('tube', n.x * 0.49, n.y * 0.49, 0, 0.78, 0.78, 0.02, '#1b2a30', SMOOTH, q)
}
/** Round a hot spring: colored crusts, each a little smaller than the last. */
export const TERRACES = ['#e9dcb2', '#d9a04a', '#d8702f', '#e0b43c', '#8fb45a']
