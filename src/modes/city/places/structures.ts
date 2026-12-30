/** Ground works of the city: platforms, tunnel mouths, stations and the buildings that go with them. The cliff-side and hanging pieces are in cliffwork.ts and hanging.ts, and everything is re-exported from here. */
import { Quaternion, Vector3 } from 'three'
import type { Rng } from '../streets/grid'
import { face, ROOFS, TRIM } from './houses'
import { BLOCKS, GREENS, type Kit, lamp, METAL, PLANKS, RIBS, SLATES, SMOOTH } from '../render/kit'
import { STONE, IRON, type WallPoint, facing, WOOD, clock, COPPER } from './cliffwork'
import { TAU } from '../sim/geom'
export * from './cliffwork'
export * from './hanging'

/** A platform beside a track along +x, from `u0` to `u1`, on the -y side: boards, a glazed roof, a bench, its name. */
export const halt = (k: Kit, u0: number, u1: number) => {
  const [mid, len] = [(u0 + u1) / 2, u1 - u0]
  k.put('block', mid, -0.95, -0.16, len, 0.95, 0.32, STONE, BLOCKS)
    .put('box', mid, -0.95, 0.16, len, 0.95, 0.03, '#ab8e66', PLANKS)
    .put('box', mid, -0.52, 0.19, len, 0.05, 0.008, '#d8b24a')
  k.put('wedge', mid, -1, 0.98, len * 0.8, 1.05, 0.16, '#5c6d75', RIBS, Math.PI).put(
    'box',
    mid,
    -0.48,
    0.9,
    len * 0.8,
    0.02,
    0.1,
    TRIM,
  )
  const n = Math.max(2, Math.round((len * 0.8) / 1.1))
  for (let i = 0; i <= n; i++) {
    const u = mid + (i / n - 0.5) * len * 0.76
    k.put('cyl', u, -1.2, 0.19, 0.05, 0.05, 0.8, '#2f5a54').put('box', u, -1.41, 0.16, 0.022, 0.022, 0.32, IRON)
    if (i < n) {
      k.put('box', u + (len * 0.38) / n, -0.95, 0.96, 0.3, 0.07, 0.03, '#ffe2a8', lamp(3.4, 0.05))
        .put('box', u + (len * 0.38) / n, -1.3, 0.28, 0.44, 0.12, 0.03, '#a88a62', PLANKS)
        .put('box', u + (len * 0.38) / n, -1.35, 0.3, 0.44, 0.02, 0.14, '#a88a62', PLANKS)
        .put('box', u + (len * 0.38) / n, -1.3, 0.19, 0.3, 0.08, 0.09, IRON)
    }
  }
  for (const s of [-0.4, 0.4]) {
    k.put('box', mid + s, -1.4, 0.16, 0.03, 0.03, 0.62, IRON)
  }
  k.put('box', mid, -1.41, 0.46, len * 0.8, 0.018, 0.022, IRON)
    .put('box', mid, -1.39, 0.66, 0.9, 0.02, 0.17, '#27474e')
    .put('box', mid, -1.375, 0.69, 0.76, 0.02, 0.1, '#f3e6c4', lamp(1.4, 0.05))
}
/** The mouth of a tunnel, seen from in front: `n` points out of the hill. */
export const portal = (k: Kit, p: WallPoint, z: number, r: number, name = true) => {
  k.at(p.x, p.y, z, facing(p.nx, p.ny), 0.5)
  const n = Math.max(20, Math.round(r * 9) & ~1)
  // As long as the ring is at their outer edge, so no wall shows between them; every other one stands out a little.
  const long = (rad: number) => (TAU * rad * 1.01) / n
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU - Math.PI / 2
    if (Math.sin(a) < -0.72) {
      continue
    }
    const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -a)
    const key = i === n / 2
    // Wedge stones, laid by their middles; the one at the top sticks out.
    const at = (rad: number, l: number): [number, number] => [
      Math.cos(a) * rad + (Math.sin(a) * l) / 2,
      Math.sin(a) * rad - (Math.cos(a) * l) / 2,
    ]
    const l = long(r * 1.08 + 0.17)
    const [u, v] = at(r * 1.08, l)
    k.put(
      'box',
      u,
      i % 2 !== 0 ? -0.1 : -0.115,
      v,
      key ? 0.5 : 0.34,
      key ? 0.56 : 0.42,
      l,
      key ? '#cfc6b3' : i % 2 !== 0 ? '#b5ab99' : '#a89e8c',
      SMOOTH,
      q,
    )
    const l2 = long(r * 1.08 + 0.235)
    const [u2, v2] = at(r * 1.08 + 0.2, l2)
    k.put('box', u2, i % 2 !== 0 ? -0.14 : -0.15, v2, 0.07, 0.5, l2, '#cfc6b3', SMOOTH, q)
  }
  if (name && r < 7) {
    k.put('box', 0, -0.17, r * 1.3, r * 0.7, 0.3, r * 0.2, '#27474e').put(
      'box',
      0,
      -0.325,
      r * 1.37,
      r * 0.6,
      0.03,
      r * 0.1,
      '#f3e6c4',
      lamp(1.6, 0.3),
    )
    for (const s of [-1, 1]) {
      k.bar('box', [s * r * 0.85, 0, r * 0.98], [s * r * 0.85, -0.45, r * 1.02], 0.05, IRON)
        .put('box', s * r * 0.85, -0.45, r * 1.02 - 0.23, 0.12, 0.12, 0.15, '#ffd9a0', lamp(8, 0.1))
        .put('cone', s * r * 0.85, -0.45, r * 1.02 - 0.08, 0.18, 0.18, 0.08, IRON)
    }
  }
}
/** Rows of seats round a counterbore, with a stage over the hole in the middle. */
export const amphitheatre = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  wide: number,
  inner: number,
  depth: number,
  rng: Rng,
) => {
  k.at(x, y, z, 0, 0.5)
  const rows = Math.max(3, Math.min(14, Math.round((wide - inner) / 0.34)))
  const drop = Math.min(depth, rows * 0.32)
  for (let i = 0; i < rows; i++) {
    const r = wide - 0.1 - ((i + 0.5) / rows) * (wide - inner)
    const low = -drop * ((i + 1) / rows)
    // On the edge, legs over it.
    const front = r - (wide - inner) / rows / 2 + 0.085
    const n = Math.max(16, Math.round(r * 7))
    for (let j = 0; j < n; j++) {
      const a = (j / n) * TAU
      if (j % Math.round(n / 7) === 0) {
        continue
      }
      // Well into the floor: it slopes, and it is not where the drawing says it is.
      k.put(
        'box',
        Math.cos(a) * r,
        Math.sin(a) * r,
        -depth - 0.7,
        (wide - inner) / rows + 0.02,
        (TAU * r) / n - 0.02,
        depth + 0.7 + low + 0.16,
        i % 2 !== 0 ? '#cdc3b0' : '#bbb09b',
        SMOOTH,
        a,
      )
      if (rng.chance(0.3)) {
        k.person(
          'sit',
          Math.cos(a) * front,
          Math.sin(a) * front,
          low + 0.16,
          a + Math.PI,
          rng.pick(['#a8503f', '#3f6c78', '#b88a3e', '#e4ddcf', '#4f5f86']),
          { day: true },
        )
      }
    }
  }
  k.put('tube', 0, 0, -depth - 0.7, inner * 2, inner * 2, Math.max(0.1, depth - drop + 0.12) + 0.7, '#8a6a48', PLANKS)
  k.put('tube', 0, 0, -drop + 0.12, inner * 1.8, inner * 1.8, 0.05, '#a5835a', PLANKS)
  k.put('box', 0, inner * 0.6, -drop + 0.15, inner * 1.2, 0.12, inner * 0.7, '#6b2a30', RIBS).put(
    'pool',
    0,
    0,
    -drop + 0.2,
    inner * 3,
    inner * 3,
    1,
    '#ffd9a0',
    [1.4, 0.1, 0, 0],
  )
  for (const s of [-1, 1]) {
    k.put('cyl', s * inner * 0.7, -inner * 0.5, -drop + 0.1, 0.04, 0.04, 0.3, IRON).put(
      'ball',
      s * inner * 0.7,
      -inner * 0.5,
      -drop + 0.4,
      0.14,
      0.14,
      0.14,
      '#fff0c8',
      lamp(8, 0.2),
    )
  }
  return z - drop + 0.17
}
/** A road that screws itself down a hole. In a threaded one it follows the thread. */
export const carPark = (k: Kit, x: number, y: number, z: number, r: number, depth: number, rng: Rng) => {
  k.at(x, y, z, 0, 0.5)
  const turns = Math.max(1, Math.floor(depth / 1.1))
  const n = Math.max(14, Math.round(r * 9))
  const w = Math.min(1.3, r * 0.45)
  for (let i = 0; i < turns * n; i++) {
    const a = (i / n) * TAU
    const h = -((i + 0.5) / n) * (depth / turns)
    k.put(
      'box',
      Math.cos(a) * (r - w / 2),
      Math.sin(a) * (r - w / 2),
      h - 0.1,
      w,
      (TAU * r) / n + 0.05,
      0.1,
      '#8d8a83',
      SMOOTH,
      a,
    )
    k.put(
      'box',
      Math.cos(a) * (r - w),
      Math.sin(a) * (r - w),
      h,
      0.05,
      (TAU * (r - w)) / n + 0.03,
      0.16,
      '#c9c2b4',
      SMOOTH,
      a,
    )
    if (i % 2 !== 0 && rng.chance(0.7)) {
      const c = rng.pick(['#9c3a30', '#d9d6cd', '#2f4858', '#4a6f8c', '#8f9499', '#3f5f50', '#b89a56'])
      k.put(
        'box',
        Math.cos(a) * (r - w * 0.42),
        Math.sin(a) * (r - w * 0.42),
        h + 0.05,
        w * 0.62,
        0.34,
        0.13,
        c,
        SMOOTH,
        a,
      ).put(
        'box',
        Math.cos(a) * (r - w * 0.42),
        Math.sin(a) * (r - w * 0.42),
        h + 0.18,
        w * 0.36,
        0.3,
        0.09,
        '#1f2c38',
        METAL,
        a,
      )
    }
    if (i % 6 === 0) {
      k.put(
        'ball',
        Math.cos(a) * (r - 0.06),
        Math.sin(a) * (r - 0.06),
        h + 0.62,
        0.1,
        0.1,
        0.1,
        '#ffe2a8',
        lamp(6, 0.1),
      )
    }
  }
  k.put('box', r + 0.4, 0.5, 0, 0.1, 0.1, 1.5, IRON)
    .put('box', r + 0.4, 0.5, 1.2, 0.08, 0.7, 0.7, '#2456b8', lamp(1.6, 0.05))
    .put('box', r + 0.35, 0.5, 1.36, 0.06, 0.12, 0.42, '#ffffff', lamp(2, 0.1))
}
/** A gas holder: it stands in its hole and goes up and down with demand. */
export const gasHolder = (k: Kit, x: number, y: number, z: number, r: number, up: number) => {
  k.at(x, y, z, 0, 0.5)
  k.put('tube', 0, 0, -1, r * 1.84, r * 1.84, 1 + up * r, '#6f8a80', RIBS).put(
    'dome',
    0,
    0,
    up * r,
    r * 1.84,
    r * 1.84,
    r * 0.34,
    '#7d968c',
    [0, 0, 0.5, 0.3],
  )
  for (const q of [0.33, 0.66, 1]) {
    k.put('tube', 0, 0, up * r * q - 0.05, r * 1.88, r * 1.88, 0.06, '#566f66')
  }
  const n = 10
  const h = r * 1.7
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU
    const b = a + TAU / n
    const at = (t: number, z2: number, s = 1.08): [number, number, number] => [
      Math.cos(t) * r * s,
      Math.sin(t) * r * s,
      z2,
    ]
    k.put('cyl', ...at(a, 0), 0.11, 0.11, h, '#8d4a38').put('ball', ...at(a, h), 0.16, 0.16, 0.16, '#8d4a38')
    for (const q of [0.34, 0.67, 1]) {
      k.bar('box', at(a, h * q), at(b, h * q), 0.05, '#8d4a38')
    }
    k.bar('box', at(a, h * 0.34), at(b, h * 0.67), 0.02, '#8d4a38').bar(
      'box',
      at(a, h * 0.67),
      at(b, h * 0.34),
      0.02,
      '#8d4a38',
    )
  }
}
export const silo = (k: Kit, x: number, y: number, z: number, r: number, h: number, c = '#b9b8b0', deep = 0.4) => {
  k.at(x, y, z, 0, 0.5)
  k.put('tube', 0, 0, -deep, r * 2, r * 2, h + deep, c, RIBS).put(
    'dome',
    0,
    0,
    h,
    r * 2.04,
    r * 2.04,
    r * 0.8,
    '#9aa3a6',
    METAL,
  )
  for (let q = 0.5; q < h; q += 0.8) {
    k.put('tube', 0, 0, q, r * 2.05, r * 2.05, 0.05, '#8d8f8b')
  }
  for (const s of [-0.09, 0.09]) {
    k.put('box', r * 1.06, s, 0, 0.022, 0.022, h + 0.2, IRON)
  }
  for (let q = 0.2; q < h; q += 0.24) {
    k.put('box', r * 1.06, 0, q, 0.018, 0.18, 0.018, IRON)
  }
}
/** A parapet, a roof on posts, a bucket. For holes too small for anything grander. */
export const well = (k: Kit, x: number, y: number, z: number, r: number, water: number) => {
  k.at(x, y, z, 0, 0.5)
  const n = Math.max(10, Math.round(r * 12))
  for (let i = 0; i < n; i++) {
    k.put(
      'box',
      Math.cos((i / n) * TAU) * (r + 0.12),
      Math.sin((i / n) * TAU) * (r + 0.12),
      0,
      0.22,
      (TAU * (r + 0.12)) / n + 0.03,
      0.3,
      i % 2 !== 0 ? '#b5ab99' : '#a89e8c',
      SMOOTH,
      (i / n) * TAU,
    )
  }
  k.put('tube', 0, 0, -water - 0.1, r * 1.96, r * 1.96, 0.1, '#2f7484', [0.2, 0.02, 0.1, 0.2])
  if (r < 1.5) {
    for (const s of [-1, 1]) {
      k.put('box', s * (r + 0.12), 0, 0, 0.09, 0.09, 1.15, WOOD)
    }
    k.put('roof', 0, 0, 1.1, r * 2.7, r * 1.7, 0.45, ROOFS[0]!)
  } else {
    for (let i = 0; i < 6; i++) {
      k.put(
        'ball',
        Math.cos((i / 6) * TAU) * (r + 0.12),
        Math.sin((i / 6) * TAU) * (r + 0.12),
        0.36,
        0.13,
        0.13,
        0.13,
        '#ffd08a',
        lamp(6, 0.1),
      )
    }
  }
}
export const busStop = (k: Kit, x: number, y: number, z: number, angle: number) => {
  // Open side to -y, the road.
  k.at(x, y, z, angle, 0.5)
  k.put('box', 0, 0.16, 0.05, 1, 0.02, 0.44, '#8fb0b8', [0.35, 0, 0.12, 0.3])
    .put('box', 0, 0.01, 0.5, 1.1, 0.42, 0.03, '#39464c')
    .put('box', 0, 0.01, 0.49, 0.9, 0.05, 0.012, '#fff0d0', lamp(3, 0.02))
  for (const s of [-0.5, 0, 0.5]) {
    k.put('box', s, 0.17, 0, 0.026, 0.026, 0.5, IRON)
  }
  k.put('box', 0, 0.09, 0.11, 0.7, 0.1, 0.022, '#a88a62', PLANKS).put(
    'box',
    0.46,
    0.0,
    0.08,
    0.02,
    0.26,
    0.38,
    '#f0e8d8',
    lamp(1.1, 0.03),
  )
  k.put('cyl', 0.72, -0.12, 0, 0.026, 0.026, 0.78, IRON).put(
    'box',
    0.72,
    -0.12,
    0.64,
    0.02,
    0.18,
    0.18,
    '#a83f33',
    lamp(1.2, 0.05),
  )
  k.put('pool', 0, -0.1, 0.02, 1.7, 1.2, 1, '#ffd9a0', [0.6, 0, 0, 0])
}
/** Platform along +x, tracks on the -y side. */
export const station = (k: Kit, x: number, y: number, z: number, angle: number, len: number, inside = true) => {
  k.at(x, y, z, angle, 0.5)
  k.put('box', 0, 0, 0, len, 0.95, 0.2, STONE, BLOCKS)
    .put('box', 0, 0, 0.2, len, 0.95, 0.02, '#a39c8e')
    .put('box', 0, -0.4, 0.22, len, 0.05, 0.008, '#d8b24a')
    .put('box', 0, -0.46, 0.2, len, 0.05, 0.026, '#cfc8ba')
  // Iron columns, a glazed canopy with a sawn valance.
  k.put('wedge', 0, 0.12, 1.16, len * 0.72, 1.2, 0.2, '#5c6d75', RIBS)
    .put('box', 0, -0.49, 1.08, len * 0.72, 0.02, 0.1, TRIM)
    .put('box', 0, 0.12, 1.13, len * 0.72, 1.18, 0.03, '#d9d3c4', PLANKS)
  for (let u = -len * 0.33; u <= len * 0.34; u += len * 0.11) {
    k.put('cyl', u, 0.2, 0.22, 0.06, 0.06, 0.92, '#2f5a54').put('cyl', u, 0.2, 0.22, 0.11, 0.11, 0.1, '#2f5a54')
    for (const s of [-1, 1]) {
      k.bar('box', [u, 0.2, 0.9], [u, 0.2 + s * 0.28, 1.13], 0.03, '#2f5a54')
    }
    k.put('box', u, 0.0, 1.09, 0.3, 0.07, 0.03, '#ffe2a8', lamp(3.4, 0.05)).put(
      'pool',
      u,
      0,
      0.24,
      2,
      1.5,
      1,
      '#ffc27a',
      [0.7, 0, 0, 0],
    )
    k.put('box', u + len * 0.055, 0.3, 0.32, 0.5, 0.12, 0.03, '#a88a62', PLANKS)
      .put('box', u + len * 0.055, 0.35, 0.34, 0.5, 0.02, 0.14, '#a88a62', PLANKS)
      .put('box', u + len * 0.055, 0.3, 0.2, 0.34, 0.08, 0.13, IRON)
  }
  for (const s of [-1, 1]) {
    k.put('box', s * len * 0.41, 0.2, 0.22, 0.04, 0.04, 0.6, IRON)
      .put('box', s * len * 0.41, 0.2, 0.78, 0.7, 0.03, 0.17, '#27474e')
      .put('box', s * len * 0.41, 0.18, 0.81, 0.6, 0.02, 0.1, '#f3e6c4', lamp(1.4, 0.05))
  }
  if (inside) {
    // Brick, stone bands, two gables and a clock.
    const c = '#96594a'
    k.put('box', 0, 1.25, 0, 3.5, 1.4, 0.1, STONE, BLOCKS)
    k.put('house', 0, 1.25, 0.08, 3.4, 1.3, 1.42, c, face(3, 2, 0.75, 0.42, 0.9))
      .put('box', 0, 1.25, 1.5, 3.52, 1.42, 0.06, TRIM)
      .put('roof', 0, 1.25, 1.55, 3.4, 1.5, 0.66, '#4d5966')
    for (const s of [-1, 1]) {
      k.put('house', s * 1.25, 1.25, 0.08, 0.8, 1.46, 1.7, c, face(3, 2, 0.8, 0.4, 0.9))
        .put('roof', s * 1.25, 1.25, 1.78, 1.52, 0.8, 0.5, c, SMOOTH, Math.PI / 2)
        .put('roof', s * 1.25, 1.25, 1.8, 1.46, 0.92, 0.54, '#4d5966', SLATES, Math.PI / 2)
      k.put('cyl', s * 0.75, 1.5, 1.9, 0.14, 0.14, 0.55, c, BLOCKS)
    }
    k.put('house', 0, 1.2, 0, 0.8, 0.8, 2.5, c, face(3, 2, 1.25, 0.42, 0.54)).put(
      'box',
      0,
      1.2,
      2.5,
      0.9,
      0.9,
      0.07,
      TRIM,
    )
    for (const [a, b, t] of [
      [0, 0.8, 0],
      [0, 1.6, Math.PI],
      [0.4, 1.2, Math.PI / 2],
      [-0.4, 1.2, -Math.PI / 2],
    ] as const) {
      clock(k, a, b, 2.16, 0.42, t)
    }
    k.put('spire', 0, 1.2, 2.57, 0.84, 0.84, 1, COPPER, [0, 0, 0.6, 0.2]).put(
      'ball',
      0,
      1.2,
      3.52,
      0.09,
      0.09,
      0.12,
      '#d6b25e',
      METAL,
    )
  }
}
export const barn = (k: Kit) => {
  k.put('box', 0, 0, 0, 2.04, 1.29, 0.12, '#8f867a', BLOCKS)
  k.put('house', 0, 0, 0.1, 2, 1.25, 0.7, '#8b3f30', face(5, 6, 0.8, 0.6, 0.3))
    .put('barn', 0, 0, 0.8, 2, 1.23, 0.72, '#8b3f30', PLANKS)
    .put('barn', 0, 0, 0.815, 1.94, 1.38, 0.75, '#6a6f70', RIBS)
  // Doors with a white cross, the hatch for hay.
  k.put('box', 0, -0.63, 0.04, 0.72, 0.03, 0.66, '#7a3428', PLANKS)
  for (const u of [-0.36, 0, 0.36]) {
    k.put('box', u, -0.65, 0.04, 0.035, 0.02, 0.66, '#e4ddcf')
  }
  for (const z of [0.04, 0.67]) {
    k.put('box', 0, -0.65, z, 0.75, 0.02, 0.035, '#e4ddcf')
  }
  for (const s of [-1, 1]) {
    k.bar('box', [s * 0.02, -0.65, 0.06], [s * 0.34, -0.65, 0.68], 0.026, '#e4ddcf')
      .put('box', s * 0.7, -0.64, 0.36, 0.2, 0.02, 0.2, '#e8d9b0', lamp(1.2, 0.03))
      .put('cyl', s * 0.78, -0.86, 0, 0.26, 0.26, 0.2, '#c0a45a', PLANKS)
  }
  k.put('tube', 0.5, 0, 1.5, 0.16, 0.16, 0.14, '#8d9396', METAL).put(
    'cone',
    0.5,
    0,
    1.64,
    0.2,
    0.2,
    0.1,
    '#8d9396',
    METAL,
  )
  return { h: 1.55 }
}
/** Rows of something, along x. */
export const crops = (k: Kit, w: number, d: number, color: string, tall = 0.09) => {
  k.put('box', 0, 0, 0, w, d, 0.03, '#74593b')
  const n = Math.max(2, Math.round(d / 0.24))
  for (let i = 0; i < n; i++) {
    k.put(
      'box',
      0,
      ((i + 0.5) / n - 0.5) * d,
      0.03,
      w - 0.16,
      (d / n) * 0.62,
      tall * (i % 3 !== 0 ? 1 : 0.86),
      color,
      GREENS,
    )
  }
}
export const vineRow = (k: Kit, w: number, rng: Rng) => {
  const c = rng.pick(['#56743a', '#4c6a34', '#66803a'])
  for (let u = -w / 2 + 0.14; u < w / 2; u += 0.27) {
    k.put('leaf', u, 0, 0.1, 0.36, 0.19, rng.range(0.24, 0.32), c)
  }
  for (const s of [-1, 1]) {
    k.put('box', (s * w) / 2, 0, 0, 0.03, 0.03, 0.42, WOOD)
  }
  k.put('box', 0, 0, 0.36, w, 0.01, 0.01, IRON)
}
export const greenhouse = (k: Kit, w: number, d: number) => {
  const glass = [0.35, 0.02, 0.1, 0.35]
  k.put('box', 0, 0, 0, w, d, 0.09, '#96594a', BLOCKS)
    .put('box', 0, 0, 0.09, w * 0.98, d * 0.98, 0.28, '#7fa39c', glass)
    .put('roof', 0, 0, 0.37, w * 0.98, d, 0.3, '#8fb3ab', glass)
  for (let u = -w / 2; u <= w / 2 + 0.01; u += w / Math.max(2, Math.round(w / 0.4))) {
    for (const s of [-1, 1]) {
      k.put('box', u, (s * d) / 2, 0, 0.022, 0.022, 0.37, '#e4e2da').bar(
        'box',
        [u, (s * d) / 2, 0.37],
        [u, 0, 0.68],
        0.022,
        '#e4e2da',
      )
    }
  }
  k.put('box', 0, 0, 0.665, w, 0.03, 0.025, '#e4e2da')
  return { h: 0.7 }
}
export const containers = (k: Kit, rng: Rng) => {
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 3; j++) {
      const h = rng.int(1, 4)
      for (let l = 0; l < h; l++) {
        const [x, y] = [(i - 0.5) * 0.86, (j - 1) * 0.38]
        k.put(
          'box',
          x,
          y,
          l * 0.32,
          0.8,
          0.32,
          0.3,
          rng.pick(['#8e4a3a', '#3f6478', '#5f7a56', '#b08246', '#64566e', '#c9c6bc', '#35585c']),
          RIBS,
        )
          .put('box', x - 0.402, y, l * 0.32 + 0.02, 0.01, 0.28, 0.26, '#4a5158')
          .put('box', x, y, l * 0.32 + 0.295, 0.81, 0.33, 0.012, '#5b6268')
      }
    }
  }
}
export const factory = (k: Kit, w: number, d: number, rng: Rng) => {
  const c = rng.pick(['#8f5a47', '#87513f', '#9a7a5a'])
  k.put('box', 0, 0, 0, w * 1.01, d * 1.01, 0.14, '#8f867a', BLOCKS)
  k.put('house', w * 0.12, 0, 0.1, w * 0.76, d, 1.3, c, face(4, 2, 1.2, 0.6, 0.6)).put(
    'box',
    w * 0.12,
    0,
    1.4,
    w * 0.78,
    d * 1.03,
    0.06,
    TRIM,
  )
  const n = Math.max(2, Math.round((w * 0.76) / 0.62))
  for (let i = 0; i < n; i++) {
    k.put(
      'wedge',
      w * 0.12 + (-0.5 + (i + 0.5) / n) * w * 0.76,
      0,
      1.46,
      d * 0.96,
      (w * 0.76) / n,
      0.4,
      '#59646d',
      SLATES,
      Math.PI / 2,
    )
  }
  // Offices, tanks and a pipe bridge at the other end.
  k.put('house', -w * 0.38, -d * 0.2, 0, w * 0.22, d * 0.58, 2, c, face(0, 2, 0.5, 0.34, 0.6)).put(
    'box',
    -w * 0.38,
    -d * 0.2,
    2,
    w * 0.24,
    d * 0.62,
    0.07,
    TRIM,
  )
  for (const s of [-1, 1]) {
    k.put('tube', -w * 0.38 + s * 0.2, d * 0.02, 0, 0.32, 0.32, 0.9, '#aeb4b4', METAL).put(
      'dome',
      -w * 0.38 + s * 0.2,
      d * 0.02 + 0.14,
      0.9,
      0.32,
      0.32,
      0.1,
      '#aeb4b4',
      METAL,
    )
  }
  k.bar('cyl', [-w * 0.3, -d * 0.5 - 0.03, 0.9], [w * 0.46, -d * 0.5 - 0.03, 0.9], 0.07, '#a5703a', METAL).bar(
    'cyl',
    [-w * 0.3, -d * 0.5 - 0.015, 1.02],
    [w * 0.46, -d * 0.5 - 0.015, 1.02],
    0.045,
    '#8d9396',
    METAL,
  )
  for (const s of [-0.3, -0.12]) {
    k.put('cyl', w * s, d * 0.3, 0, 0.36, 0.36, 1.7, c, BLOCKS).put(
      'cyl',
      w * s,
      d * 0.3,
      1.7,
      0.29,
      0.29,
      2.5,
      c,
      BLOCKS,
    )
    for (const z of [3.6, 3.9]) {
      k.put('cyl', w * s, d * 0.3, z, 0.305, 0.305, 0.14, '#ddd6c8')
    }
    k.put('cyl', w * s, d * 0.3, 4.2, 0.36, 0.36, 0.08, '#6d4a3c').put(
      'ball',
      w * s + 0.16,
      d * 0.3,
      4.1,
      0.06,
      0.06,
      0.06,
      '#ff3b30',
      lamp(8, 0.1),
    )
  }
  return {
    h: 2,
    stacks: [
      [w * -0.3, d * 0.3, 4.3],
      [w * -0.12, d * 0.3, 4.3],
    ] satisfies Array<[number, number, number]>,
  }
}
export const townHall = (k: Kit) => {
  const c = '#cfc3a9'
  k.put('box', 0, 0, 0, 4, 2.4, 0.09, '#aaa08e', BLOCKS).put('box', 0, 0, 0.09, 3.8, 2.2, 0.09, '#b5ab99', BLOCKS)
  k.put('house', 0, 0.14, 0.18, 3.5, 1.6, 1.9, c, face(3, 3, 0.95, 0.44, 0.9))
  for (const s of [-1, 1]) {
    k.put('house', s * 1.5, 0.12, 0.18, 0.7, 1.84, 2.05, c, face(3, 3, 1, 0.36, 0.9))
      .put('taper', s * 1.5, 0.12, 2.29, 0.74, 1.9, 0.5, COPPER, [0, 0, 0.6, 0.2])
      .put('box', s * 1.5, 0.12, 2.22, 0.8, 1.94, 0.07, TRIM)
  }
  k.put('box', 0, 0.14, 2.08, 2.5, 1.72, 0.08, TRIM).put('hip', 0, 0.14, 2.16, 2.4, 1.7, 0.5, '#4d5966')
  // Portico, flags, steps.
  for (let i = 0; i < 6; i++) {
    const u = (i - 2.5) * 0.4
    k.put('cyl', u, -0.95, 0.18, 0.14, 0.14, 1.5, '#ddd4c2', SMOOTH)
      .put('box', u, -0.95, 0.18, 0.2, 0.2, 0.06, TRIM)
      .put('box', u, -0.95, 1.64, 0.2, 0.2, 0.07, TRIM)
  }
  k.put('box', 0, -0.9, 1.7, 2.4, 0.46, 0.16, TRIM).put('roof', 0, -0.9, 1.86, 2.4, 0.44, 0.42, c, SMOOTH)
  for (let i = 0; i < 4; i++) {
    k.put('box', 0, -1.2 - i * 0.07, 0, 2.3, 0.12, 0.18 - i * 0.045, '#c3baa9')
  }
  for (const s of [-1, 1]) {
    k.put('cyl', s * 1.5, -1.12, 0, 0.03, 0.03, 2.1, '#d8d6cf').put(
      'box',
      s * 1.5 + 0.2,
      -1.12,
      1.76,
      0.38,
      0.015,
      0.25,
      s > 0 ? '#a83f33' : '#3f6478',
    )
  }
  // The tower.
  k.put('house', 0, 0.14, 2.2, 0.86, 0.86, 1.6, c, face(3, 3, 0.8, 0.42, 0.54)).put(
    'box',
    0,
    0.14,
    3.8,
    0.96,
    0.96,
    0.07,
    TRIM,
  )
  for (const [a, b, t] of [
    [0, -0.29, 0],
    [0, 0.57, Math.PI],
    [0.43, 0.14, Math.PI / 2],
    [-0.43, 0.14, -Math.PI / 2],
  ] as const) {
    clock(k, a, b, 3.48, 0.46, t)
  }
  for (let i = 0; i < 8; i++) {
    k.put(
      'cyl',
      Math.cos(i * 0.785 + 0.39) * 0.32,
      0.14 + Math.sin(i * 0.785 + 0.39) * 0.32,
      3.87,
      0.07,
      0.07,
      0.46,
      '#ddd4c2',
      SMOOTH,
    )
  }
  k.put('tube', 0, 0.14, 4.33, 0.82, 0.82, 0.06, TRIM)
    .put('dome', 0, 0.14, 4.39, 0.76, 0.76, 0.5, COPPER, [0, 0, 0.6, 0.2])
    .put('spire', 0, 0.14, 4.86, 0.12, 0.12, 0.5, '#d6b25e', METAL)
  return { h: 5.2 }
}
export const school = (k: Kit) => {
  const c = '#96594a'
  k.put('house', 0, 0.36, 0, 3, 0.88, 1.3, c, face(0, 2, 0.62, 0.36, 0.7)).put(
    'hip',
    0,
    0.36,
    1.3,
    3.1,
    1,
    0.42,
    '#4d5966',
  )
  k.put('house', 0, 0.26, 0, 0.8, 1.06, 1.6, c, face(3, 2, 0.8, 0.36, 0.7)).put(
    'roof',
    0,
    0.26,
    1.6,
    1.12,
    0.86,
    0.4,
    '#4d5966',
    SLATES,
    Math.PI / 2,
  )
  // The bell, the yard with its games painted on, a climbing frame.
  k.put('box', 0, 0.3, 1.94, 0.28, 0.28, 0.24, TRIM)
    .put('ball', 0, 0.3, 2.02, 0.13, 0.13, 0.14, '#d6b25e', METAL)
    .put('spire', 0, 0.3, 2.16, 0.36, 0.36, 0.34, COPPER, [0, 0, 0.6, 0.2])
  k.put('box', -0.72, -0.72, 0, 1.5, 0.9, 0.016, '#4a7272')
  const line = [0.2, 0.02, 0.8, 0]
  for (const u of [-1.38, -0.72, -0.06]) {
    k.put('box', u, -0.72, 0.016, 0.02, 0.74, 0.006, '#fff', line)
  }
  for (const v of [-1.09, -0.35]) {
    k.put('box', -0.72, v, 0.016, 1.32, 0.02, 0.006, '#fff', line)
  }
  k.put('tube', -0.72, -0.72, 0.014, 0.36, 0.36, 0.008, '#c07a3c')
  for (let i = 0; i < 6; i++) {
    k.put('box', 0.24 + i * 0.13, -1.0, 0, 0.11, 0.15, 0.012, ['#c98a4a', '#5f8f8b', '#d2a348'][i % 3]!)
  }
  for (const u of [0.55, 0.95, 1.35]) {
    for (const v of [-0.7, -0.4]) {
      k.put('cyl', u, v, 0, 0.025, 0.025, 0.42, '#b8504a')
    }
  }
  for (const v of [-0.7, -0.4]) {
    k.put('box', 0.95, v, 0.41, 0.82, 0.025, 0.025, '#b8504a')
  }
  for (let i = 0; i < 6; i++) {
    k.put('box', 0.55 + i * 0.16, -0.55, 0.41, 0.02, 0.3, 0.02, '#3f6c78')
  }
  return { h: 1.7 }
}
