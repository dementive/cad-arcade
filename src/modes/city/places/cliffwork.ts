/** What a street on a cliff is built from: corbels, galleries, stairs, vines, windows cut into the rock, lift rails and jetties. */
import { Quaternion, Vector3 } from 'three'
import type { Rng } from '../streets/grid'
import { face, LEAVES, TRIM } from './houses'
import { BLOCKS, held, type Kit, lamp, METAL, PLANKS, RIBS, SLATES, SMOOTH, type Style } from '../render/kit'

/** Things a city builds because of the ground it was given: brackets, tunnels, terraces, stairs. All of it upright. */

export const STONE = '#b9b0a0'
export const WOOD = '#7d6345'
export const IRON = '#3a4046'
export const COPPER = '#4f8577'
export const FLOWERS = ['#b8504a', '#c98a9a', '#d2a348', '#8f7bb0', '#e4ddcf']
const X = new Vector3(1, 0, 0)
export interface WallPoint {
  x: number
  y: number
  /** Out of the wall. */
  nx: number
  ny: number
}
/** A lantern on a post, at the current object's axes. */
export const lantern = (k: Kit, x: number, y: number, z: number, h = 0.62) => {
  k.put('cyl', x, y, z, 0.028, 0.028, h, IRON)
    .put('box', x, y, z + h, 0.075, 0.075, 0.09, '#ffd9a0', lamp(7, 0.06))
    .put('cone', x, y, z + h + 0.09, 0.12, 0.12, 0.05, IRON)
}
/** A clock on a wall that faces `turn` (0 is -y), at ten past ten like all of them in the shop window. */
export const clock = (k: Kit, x: number, y: number, z: number, size: number, turn: number) => {
  const q = new Quaternion()
    .setFromAxisAngle(new Vector3(0, 0, 1), turn)
    .multiply(new Quaternion().setFromAxisAngle(X, Math.PI / 2))
  const [nx, ny] = [Math.sin(turn), -Math.cos(turn)]
  k.put('tube', x, y, z, size * 1.16, size * 1.16, 0.02, IRON, SMOOTH, q).put(
    'tube',
    x,
    y,
    z,
    size,
    size,
    0.03,
    '#f1e6c8',
    lamp(1.8, 0.05),
    q,
  )
  for (const [a, l] of [
    [-0.9, 0.3],
    [1.05, 0.42],
  ] as const) {
    k.bar(
      'box',
      [x + nx * 0.035, y + ny * 0.035, z],
      [
        x + nx * 0.035 + Math.cos(turn) * Math.sin(a) * size * l,
        y + ny * 0.035 + Math.sin(turn) * Math.sin(a) * size * l,
        z + Math.cos(a) * size * l,
      ],
      0.026,
      '#22272c',
    )
  }
}
/** A trough of flowers along x. */
const trough = (k: Kit, x: number, y: number, z: number, w: number, c: string) => {
  k.put('box', x, y, z, w, 0.09, 0.07, WOOD)
    .put('leaf', x - w * 0.24, y, z + 0.03, w * 0.55, 0.13, 0.13, '#56743a')
    .put('leaf', x + w * 0.24, y, z + 0.03, w * 0.55, 0.13, 0.14, c)
}
/** Stone that carries: a shade darker than what stands on it. */
export const CORBEL = '#8f867a'
/** Upside down, front still in front. */
export const FLIP = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI)
/** A bracket out of the wall behind (y = 0): flat on top at `z`, `out` long, `deep` at the wall and nothing at its tip. `holdUp` trims it where something is below. */
const corbel = (
  k: Kit,
  x: number,
  z: number,
  wide: number,
  out: number,
  deep: number,
  c = CORBEL,
  style: Style = BLOCKS,
) => k.put('wedge', x, 0.08 - (out + 0.08) / 2, z, wide, out + 0.08, deep, c, held(style), FLIP)
/** A post that grows out of the rock overhead: from `z` up to `top`, wide where it leaves the ceiling. */
export const hanger = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  top: number,
  thick: number,
  c = CORBEL,
  style: Style = BLOCKS,
) => {
  const root = Math.min(thick * 2.2, (top - z) * 0.45)
  k.put('box', x, y, z, thick, thick, top - z + 0.05, c, held(style))
    .put('taper', x, y, top + 0.05, thick * 1.45, thick * 1.45, root * 0.6, c, held(style), FLIP)
    .put('taper', x, y, top + 0.05, thick * 2.1, thick * 2.1, root * 0.35, c, held(style), FLIP)
}
export const facing = (nx: number, ny: number) => Math.atan2(ny, nx) + Math.PI / 2
/** Steps from a low point to a high one. */
export const stairs = (k: Kit, a: [number, number, number], b: [number, number, number], w = 0.7) => {
  const run = Math.hypot(b[0] - a[0], b[1] - a[1])
  const rise = b[2] - a[2]
  k.steps.push([a, b])
  const n = Math.max(2, Math.round(Math.abs(rise) / 0.14))
  k.at(a[0], a[1], a[2], Math.atan2(b[1] - a[1], b[0] - a[0]), 0.5)
  for (let i = 0; i < n; i++) {
    k.put(
      'box',
      ((i + 0.5) / n) * run,
      0,
      ((i + 1) / n) * rise - 0.05,
      run / n + 0.03,
      w,
      0.05,
      i % 2 !== 0 ? '#a88a62' : '#b2956c',
      PLANKS,
    )
  }
  for (const s of [-1, 1]) {
    k.bar('box', [0, s * w * 0.5, -0.1], [run, s * w * 0.5, rise - 0.12], 0.11, WOOD).bar(
      'box',
      [0, s * w * 0.52, 0.32],
      [run, s * w * 0.52, rise + 0.32],
      0.026,
      IRON,
    )
    const posts = Math.max(1, Math.round(run / 0.7))
    for (let i = 0; i <= posts; i++) {
      k.put('box', (i / posts) * run, s * w * 0.52, (i / posts) * rise - 0.04, 0.024, 0.024, 0.37, IRON)
    }
  }
}
/** One corbel under a platform, `out` from the wall behind. */
export const outrigger = (k: Kit, out: number, wide = 0.42, deep = 1.5) => corbel(k, 0, -0.07, wide, out, deep)
/** What holds a street up: a bank of stone along the wall, and a stout corbel every other house. */
export const corbels = (k: Kit, pts: Array<WallPoint>, z: number, out: number) =>
  pts.forEach((p, i) => {
    const o = pts[i < pts.length - 1 ? i + 1 : i - 1] ?? p
    const step = Math.hypot(o.x - p.x, o.y - p.y) + 0.04
    k.at(p.x, p.y, z, facing(p.nx, p.ny), 0.5)
    corbel(k, 0, -0.07, step * 1.1, out * 0.62, 0.62)
    if (i % 3 === 1 || (i === pts.length - 1 && i % 3 === 0)) {
      corbel(k, 0, -0.07, 0.42, out * 0.97, 1.5)
    }
  })
/** A street out from a wall. `pts` run along the wall about a unit apart. What it stands on: see `corbels`. */
export const gallery = (k: Kit, pts: Array<WallPoint>, z: number, out: number, open: Array<number> = []) => {
  pts.forEach((p, i) => {
    const q = pts[Math.min(pts.length - 1, i + 1)]!
    const o = i < pts.length - 1 ? q : (pts[i - 1] ?? p)
    const step = Math.hypot(o.x - p.x, o.y - p.y) + 0.04
    // Front is -y, out of the wall. Boards on joists, a stone kerb where the houses stand.
    k.at(p.x, p.y, z, facing(p.nx, p.ny), 0.5)
    k.put('block', 0, -out / 2 + 0.05, -0.07, step * 1.12, out + 0.1, 0.07, i % 3 !== 0 ? '#ab8e66' : '#a3865f', PLANKS)
    k.put('block', 0, -out + 0.02, -0.17, step * 1.12, 0.09, 0.15, WOOD)
    if (!open.includes(i)) {
      for (const h of [0.3, 0.16]) {
        k.put('box', 0, -out + 0.03, h, step * 1.05, h > 0.2 ? 0.032 : 0.014, h > 0.2 ? 0.028 : 0.014, IRON)
      }
    }
    for (const u of open.includes(i) ? [-0.5] : [-0.5, 0]) {
      k.put('box', u * step, -out + 0.03, 0, 0.022, 0.022, 0.31, IRON)
    }
    if (i % 4 === 1 && !open.includes(i)) {
      trough(k, 0, -out - 0.04, 0.12, step * 0.8, FLOWERS[(i * 7 + Math.floor(Math.abs(p.x))) % FLOWERS.length]!)
    }
  })
}
/** Something green that has let itself down a wall: `way` is where the wall is, from the edge down, about a hand apart. */
export const vine = (k: Kit, way: Array<WallPoint & { z: number }>, rng: Rng) => {
  const [first, last] = [way[0]!, way[way.length - 1]!]
  k.at(first.x, first.y, first.z, facing(first.nx, first.ny), rng.next())
  const base = k.base
  const c = rng.pick(LEAVES)
  const sway = rng.range(0.9, 1.6)
  const bloom = rng.chance(0.25) ? rng.pick(FLOWERS) : null
  const len = Math.max(0.5, first.z - last.z)
  // Thick over the edge, then strands that thin out.
  way.forEach((p, i) => {
    const t = (first.z - p.z) / len
    const s = (0.5 - 0.28 * Math.sqrt(t)) * rng.range(0.85, 1.25)
    k.at(p.x, p.y, p.z, facing(p.nx, p.ny))
    k.base = base
    k.put(
      'leaf',
      Math.sin(i * sway + first.x) * 0.1 * (1 - t * 0.6),
      -0.04,
      -s * 0.85,
      s * 1.05,
      s * 0.55,
      s * 1.5,
      bloom && i % 4 === 1 ? bloom : i % 3 !== 0 ? c : rng.pick(LEAVES),
    )
  })
}
/** The rope. Who hangs on it is in people/cliff.ts. */
export const climber = (k: Kit, p: WallPoint, z: number, top: number, rng: Rng) => {
  k.at(p.x, p.y, z, facing(p.nx, p.ny), rng.next())
  k.put('cyl', 0, -0.018, -0.5, 0.008, 0.008, top - z + 0.5, '#ddcfae')
}
/** Windows, balconies and now and then a front door, cut into the rock. */
export const caves = (k: Kit, p: WallPoint, z: number, n: number, rng: Rng) => {
  k.at(p.x, p.y, z, facing(p.nx, p.ny), rng.next())
  const c = rng.pick(['#d8c8a6', '#e6e0d2', '#c4a67c'])
  const shut = rng.pick(['#4d7079', '#7a4a3c', '#56704a'])
  const w = n * 0.82
  // One ledge for all, with a rail, and a carved band over the top.
  k.put('block', 0, -0.36, -0.07, w + 0.5, 0.78, 0.07, '#ab8e66', PLANKS)
  corbel(k, 0, -0.07, w + 0.4, 0.5, 0.42)
  for (const h of [0.27, 0.14]) {
    k.put('box', 0, -0.72, h, w + 0.5, 0.022, 0.02, IRON)
  }
  k.put('box', 0, -0.06, 1.0, w + 0.24, 0.18, 0.06, TRIM).put('box', 0, -0.03, 1.06, w + 0.1, 0.12, 0.08, c, SMOOTH)
  for (let u = -w / 2 - 0.22; u <= w / 2 + 0.25; u += 0.25) {
    k.put('box', u, -0.72, 0, 0.02, 0.02, 0.28, IRON)
  }
  for (const u of [-w / 2, 0, w / 2]) {
    corbel(k, u, -0.07, 0.3, 0.7, 0.95)
  }
  for (let i = 0; i < n; i++) {
    const u = (i - (n - 1) / 2) * 0.82
    const lit = rng.chance(0.7)
    const door = i === n >> 1
    // Stone surround, arched head, what is behind it.
    k.put('box', u, 0.02, door ? 0 : 0.22, 0.56, 0.12, door ? 0.64 : 0.46, c, SMOOTH).put(
      'cyl',
      u,
      0.08,
      door ? 0.62 : 0.66,
      0.56,
      0.56,
      0.12,
      c,
      SMOOTH,
      new Quaternion().setFromAxisAngle(X, Math.PI / 2),
    )
    if (door) {
      k.put('box', u, -0.03, 0, 0.34, 0.06, 0.62, shut, PLANKS).put(
        'cyl',
        u,
        0.0,
        0.62,
        0.34,
        0.34,
        0.06,
        '#2a3138',
        SMOOTH,
        new Quaternion().setFromAxisAngle(X, Math.PI / 2),
      )
    } else {
      k.put('box', u, -0.03, 0.28, 0.36, 0.05, 0.4, lit ? '#8d6c46' : '#2b3640', lamp(lit ? rng.range(1.2, 2.2) : 0, 0))
      k.put('box', u, -0.065, 0.28, 0.022, 0.02, 0.4, TRIM).put('box', u, -0.065, 0.47, 0.36, 0.02, 0.022, TRIM)
      for (const s of [-1, 1]) {
        k.put('box', u + s * 0.25, -0.06, 0.27, 0.12, 0.02, 0.42, shut, RIBS)
      }
      trough(k, u, -0.1, 0.18, 0.4, rng.pick(FLOWERS))
    }
    if (rng.chance(0.45)) {
      k.put('cyl', u + 0.36, -0.58, 0, 0.13, 0.13, 0.13, '#a5603f').put(
        'leaf',
        u + 0.36,
        -0.58,
        0.1,
        0.24,
        0.24,
        0.3,
        rng.pick(LEAVES),
      )
    }
  }
  lantern(k, w / 2 + 0.12, -0.62, 0, 0.5)
}
/** A great front cut straight out of the cliff. Nobody knows what is behind it. (Nothing is behind it.) */
export const facade = (k: Kit, p: WallPoint, z: number) => {
  const c = '#c79f6e'
  const d = '#b58a5b'
  const e = '#d3b082'
  k.at(p.x, p.y, z, facing(p.nx, p.ny), 0.5)
  k.put('block', 0, -0.75, -0.3, 6.4, 1.7, 0.3, '#a58a68', BLOCKS)
  corbel(k, 0, -0.3, 6.1, 1.1, 0.9, d)
  for (const u of [-2.5, 0, 2.5]) {
    corbel(k, u, -0.3, 0.8, 1.5, 2.4, c)
  }
  for (let i = 0; i < 4; i++) {
    k.put('box', 0, -0.62 - i * 0.12, 0.28 - i * 0.09, 5.4 + i * 0.1, 0.5, 0.09, d, SMOOTH)
  }
  const column = (u: number, y: number, low: number, h: number, r: number) => {
    k.put('box', u, y, low, r * 1.5, r * 1.5, r * 0.4, d, SMOOTH).put(
      'cyl',
      u,
      y,
      low + r * 0.4,
      r,
      r,
      h - r * 1.1,
      e,
      SMOOTH,
    )
    k.put('cone', u, y, low + h - r * 1.3, r * 1.1, r * 1.1, r * 0.4, d, SMOOTH)
      .put('box', u, y, low + h - r * 0.75, r * 1.6, r * 1.6, r * 0.28, e, SMOOTH)
      .put('box', u, y, low + h - r * 0.47, r * 1.35, r * 1.35, r * 0.47, d, SMOOTH)
  }
  /** Statue in a niche, or the door that has never been seen open. */
  const niche = (u: number, low: number, w: number, h: number, door: boolean) => {
    k.put('box', u, -0.13, low, w, 0.08, h, '#6d4d33', lamp(door ? 0.4 : 1.1, 0.02)).put(
      'box',
      u,
      -0.19,
      low + h,
      w * 1.25,
      0.12,
      0.08,
      e,
      SMOOTH,
    )
    if (door) {
      k.put('box', u, -0.18, low, w * 0.72, 0.05, h * 0.9, '#2e211a', PLANKS)
    } else {
      k.put('box', u, -0.24, low, w * 0.5, 0.16, 0.16, c, SMOOTH)
        .put('taper', u, -0.24, low + 0.16, w * 0.4, 0.13, h * 0.5, d, SMOOTH)
        .put('ball', u, -0.24, low + h * 0.5 + 0.16, 0.13, 0.13, 0.16, d, SMOOTH)
    }
  }
  // Below: six columns, a pediment over the middle four.
  k.put('box', 0, -0.04, 0.36, 5.3, 0.16, 2.75, d, BLOCKS)
  for (let i = 0; i < 6; i++) {
    column((i / 5 - 0.5) * 4.7, -0.36, 0.36, 2.5, 0.3)
  }
  for (let i = 0; i < 5; i++) {
    niche(((i + 0.5) / 5 - 0.5) * 4.7, 0.42, i === 2 ? 0.52 : 0.34, i === 2 ? 1.75 : 1.2, i === 2)
  }
  k.put('box', 0, -0.27, 2.86, 5.4, 0.66, 0.16, e, SMOOTH)
    .put('box', 0, -0.25, 3.02, 5.2, 0.56, 0.24, c, SMOOTH)
    .put('box', 0, -0.29, 3.26, 5.5, 0.74, 0.08, e, SMOOTH)
  for (let i = 0; i < 26; i++) {
    k.put('box', (i / 25 - 0.5) * 5.1, -0.55, 3.18, 0.08, 0.06, 0.08, e, SMOOTH)
  }
  k.put('roof', 0, -0.27, 3.34, 2.9, 0.62, 0.5, c, SMOOTH)
  // Above: a round temple between two halves of a broken pediment.
  k.put('box', 0, 0, 3.34, 4.7, 0.18, 2.3, d, BLOCKS)
  for (const s of [-1, 1]) {
    for (const u of [1.15, 1.95]) {
      column(s * u, -0.3, 3.5, 1.9, 0.24)
    }
    niche(s * 1.55, 3.7, 0.32, 1.05, false)
    k.put('box', s * 1.55, -0.26, 5.36, 1.4, 0.62, 0.2, e, SMOOTH).put(
      'wedge',
      s * 1.55,
      -0.26,
      5.56,
      0.6,
      1.4,
      0.55,
      c,
      SMOOTH,
      s > 0 ? Math.PI / 2 : -Math.PI / 2,
    )
  }
  k.put('drum', 0, -0.3, 3.6, 1.05, 1.05, 1.75, d, [-35, 1, 1, 0])
  for (let i = 0; i < 5; i++) {
    column(Math.sin((i - 2) * 0.62) * 0.56, -0.3 - Math.cos((i - 2) * 0.62) * 0.56, 3.6, 1.8, 0.16)
  }
  k.put('tube', 0, -0.3, 5.4, 1.42, 1.42, 0.2, e, SMOOTH)
    .put('cone', 0, -0.3, 5.6, 1.4, 1.4, 0.75, c, SLATES)
    .put('cyl', 0, -0.3, 6.3, 0.22, 0.22, 0.12, e, SMOOTH)
    .put('ball', 0, -0.3, 6.38, 0.36, 0.36, 0.42, '#d6a948', METAL)
  // Fire bowls, and light up the wall from the floor.
  for (const u of [-2.95, 2.95]) {
    k.put('cyl', u, -1.3, 0, 0.14, 0.14, 0.42, c, SMOOTH)
      .put('cone', u, -1.3, 0.36, 0.34, 0.34, 0.12, d, SMOOTH, new Quaternion().setFromAxisAngle(X, 0))
      .put('ball', u, -1.3, 0.46, 0.2, 0.2, 0.28, '#ff9d45', lamp(9, 0.4))
  }
  for (const u of [-1.9, -0.95, 0.95, 1.9]) {
    k.put('box', u, -0.98, 0.1, 0.16, 0.08, 0.05, '#ffd9a0', lamp(5, 0.02))
  }
}
/** Rails up a wall for a cabin that goes up and down it. The cabin itself is a mover. */
export const liftRails = (k: Kit, p: WallPoint, low: number, high: number) => {
  k.steps.push([
    [p.x + p.nx * 0.75, p.y + p.ny * 0.75, low],
    [p.x + p.nx * 0.75, p.y + p.ny * 0.75, high],
  ])
  k.at(p.x, p.y, low, facing(p.nx, p.ny), 0.5)
  for (const u of [-0.42, 0.42]) {
    k.put('box', u, -0.06, 0, 0.1, 0.12, high - low + 0.92, '#59626a', held(METAL)).put(
      'box',
      u,
      -0.12,
      0,
      0.14,
      0.02,
      high - low + 0.92,
      '#59626a',
      METAL,
    )
  }
  for (let z = 0.4, i = 0; z < high - low; z += 0.8, i++) {
    k.put('box', 0, -0.02, z, 0.84, 0.05, 0.05, IRON).bar(
      'box',
      [i % 2 !== 0 ? -0.4 : 0.4, -0.02, z],
      [i % 2 !== 0 ? 0.4 : -0.4, -0.02, Math.min(high - low, z + 0.8)],
      0.028,
      IRON,
    )
  }
  k.put('cyl', 0, -0.1, 0, 0.022, 0.022, high - low + 0.84, '#8a9196')
  // Landings, with a lamp and a rail.
  for (const z of [0, high - low]) {
    k.put('block', 0, -0.85, z - 0.08, 1.7, 1.7, 0.08, '#ab8e66', PLANKS)
    for (const s of [-1, 1]) {
      corbel(k, s * 0.65, z - 0.08, 0.3, 1.6, 1.7)
    }
    for (const s of [-1, 1]) {
      k.put('box', s * 0.83, -0.95, z + 0.28, 0.024, 1.5, 0.024, IRON)
        .put('box', s * 0.83, -1.66, z, 0.03, 0.03, 0.3, IRON)
        .put('box', s * 0.83, -0.9, z, 0.024, 0.024, 0.3, IRON)
    }
    lantern(k, 0.72, -1.55, z)
  }
  // The winding house.
  k.put('house', 0, -0.05, high - low + 0.84, 1.1, 0.6, 0.5, '#8b5040', face(4, 2, 0.5, 0.36, 0.5)).put(
    'roof',
    0,
    -0.05,
    high - low + 1.34,
    1.2,
    0.72,
    0.3,
    '#4d5966',
  )
  k.put(
    'cyl',
    0.2,
    -0.33,
    high - low + 1.1,
    0.34,
    0.34,
    0.05,
    IRON,
    METAL,
    new Quaternion().setFromAxisAngle(X, Math.PI / 2),
  )
}
/** A deck from a street under a roof out to the lift that hangs before it, from `a` to `b` away from the wall. */
export const jetty = (k: Kit, p: WallPoint, z: number, a: number, b: number, roof: (d: number) => number) => {
  k.at(p.x, p.y, z, facing(p.nx, p.ny), 0.5)
  const [mid, long] = [-(a + b) / 2, b - a]
  k.put('block', 0, mid, -0.075, 1.3, long + 0.06, 0.07, '#ab8e66', PLANKS)
  for (const s of [-0.6, 0.6]) {
    k.put('box', s, mid, 0.29, 0.024, long, 0.024, IRON).put(
      'block',
      s * 0.9,
      -b / 2,
      -0.25,
      0.18,
      b,
      0.18,
      WOOD,
      held(),
    )
    // Hung on posts from the rock overhead.
    for (let y = b - 0.4; y > a; y -= 2.6) {
      const h = roof(y)
      if (h < 30) {
        hanger(k, s * 1.14, -y, -0.25, h + 0.1, 0.22)
      }
    }
    for (let y = a + 0.1; y < b; y += 0.7) {
      k.put('box', s, -y, 0, 0.022, 0.022, 0.3, IRON)
    }
  }
}
