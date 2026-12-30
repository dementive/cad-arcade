import { hash, type Mason, type V3 } from './mason'
import { type Code, M } from './matter'
import { DOORS, FLOWERS, type Top } from './style'

/** What a wall wears: windows, doors, flowers, lamps. In axes of the wall: along it to the right, into it, up. So whatever sticks out has less than nothing in the middle. */

export interface Pane {
  u: number
  v: number
  w: number
  h: number
}
export interface Dress {
  trim: string
  shut: string | null
  shape: 'cross' | 'arch' | 'plain'
  seed: number
  stone: boolean
  green: Array<string>
  beam: string
}

export const windowAt = (
  k: Mason,
  name: string,
  p: Pane,
  d: Dress,
  o: { box?: boolean; shut?: boolean; delay?: number } = {},
) => {
  const { u, v, w, h } = p
  const s = hash(d.seed, u * 3.1 + v * 7.7)
  k.piece(name, u, -0.02, v + h / 2, o.delay ?? 0)
  const arch = d.shape === 'arch'
  const t = 0.035
  // The pane, and curtains behind it.
  k.raw(M.glass, s, 0.12 + 0.4 * hash(s, 3))
  if (arch) {
    k.quad(
      [u - w / 2, -0.006, v],
      [u + w / 2, -0.006, v],
      [u + w / 2, -0.006, v + h - w / 2],
      [u - w / 2, -0.006, v + h - w / 2],
      [0.01, 0.01, 0.99, 0.01, 0.99, 0.7, 0.01, 0.7],
      [0, -1, 0],
    )
    const n = k.coarse ? 4 : 8
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * Math.PI, ((i + 1) / n) * Math.PI]
      const at = (g: number, r: number): V3 => [u + Math.cos(g) * r, -0.006, v + h - w / 2 + Math.sin(g) * r]
      k.raw(M.glass, s, 0.12 + 0.4 * hash(s, 3)).quad(
        [u, -0.006, v + h - w / 2],
        at(a, w / 2),
        at(b, w / 2),
        at(b, w / 2),
        [
          0.5,
          0.7,
          0.5 + Math.cos(a) / 2.1,
          0.7 + Math.sin(a) * 0.28,
          0.5 + Math.cos(b) / 2.1,
          0.7 + Math.sin(b) * 0.28,
          0.5 + Math.cos(b) / 2.1,
          0.7 + Math.sin(b) * 0.28,
        ],
        [0, -1, 0],
      )
      k.of(d.stone ? M.ashlar : M.paint, d.trim)
      const [r0, r1] = [w / 2, w / 2 + t + 0.02]
      k.quad(
        [at(a, r0)[0], -0.035, at(a, r0)[2]],
        [at(a, r1)[0], -0.035, at(a, r1)[2]],
        [at(b, r1)[0], -0.035, at(b, r1)[2]],
        [at(b, r0)[0], -0.035, at(b, r0)[2]],
        [a, 0, a, 0.05, b, 0.05, b, 0],
        [0, -1, 0],
      )
      if (!k.coarse) {
        k.quad(
          [at(b, r1)[0], -0.035, at(b, r1)[2]],
          [at(a, r1)[0], -0.035, at(a, r1)[2]],
          [at(a, r1)[0], 0, at(a, r1)[2]],
          [at(b, r1)[0], 0, at(b, r1)[2]],
          [0, 0, 0.1, 0, 0.1, 0.05, 0, 0.05],
        )
        k.quad(
          [at(a, r0)[0], -0.035, at(a, r0)[2]],
          [at(b, r0)[0], -0.035, at(b, r0)[2]],
          [at(b, r0)[0], 0, at(b, r0)[2]],
          [at(a, r0)[0], 0, at(a, r0)[2]],
          [0, 0, 0.1, 0, 0.1, 0.05, 0, 0.05],
        )
      }
    }
  } else
    k.quad(
      [u - w / 2, -0.006, v],
      [u + w / 2, -0.006, v],
      [u + w / 2, -0.006, v + h],
      [u - w / 2, -0.006, v + h],
      [0.01, 0.01, 0.99, 0.01, 0.99, 0.99, 0.01, 0.99],
      [0, -1, 0],
    )
  const high = arch ? h - w / 2 : h
  k.of(d.stone ? M.ashlar : M.paint, d.trim)
  k.box(u - w / 2 - t / 2, -0.016, v - 0.01, t, 0.044, high + 0.01)
  k.box(u + w / 2 + t / 2, -0.016, v - 0.01, t, 0.044, high + 0.01)
  if (!arch) k.box(u, -0.02, v + h, w + t * 2.6, 0.055, t * 1.15)
  k.box(u, -0.038, v - 0.035, w + 0.11, 0.085, 0.032)
  if (!k.coarse) {
    k.of(M.paint, d.stone ? '#efe6d2' : d.trim)
    k.box(u, -0.012, v, 0.016, 0.016, h - 0.01)
    if (d.shape !== 'plain' || h > 0.5) k.box(u, -0.012, v + high * 0.58, w, 0.016, 0.014)
    else k.box(u, -0.012, v + high * 0.5, w, 0.016, 0.014)
  }
  if (d.shut && o.shut !== false && w < 0.5) {
    k.of(M.plank, d.shut)
    const sw = w * 0.52
    for (const side of [-1, 1]) {
      const open = 0.12 + 0.3 * hash(s, side + 5)
      const hinge = u + side * (w / 2 + t + 0.005)
      const tip = hinge + side * sw * Math.cos(open)
      const out = -0.02 - sw * Math.sin(open)
      const [a, b] = side < 0 ? [tip, hinge] : [hinge, tip]
      const [oa, ob] = side < 0 ? [out, -0.02] : [-0.02, out]
      const z1 = v + h * (arch ? 0.94 : 1)
      k.quad([a, oa, v], [b, ob, v], [b, ob, z1], [a, oa, z1], [v, 0, v, sw, z1, sw, z1, 0])
      k.quad(
        [b, ob + 0.018, v],
        [a, oa + 0.018, v],
        [a, oa + 0.018, z1],
        [b, ob + 0.018, z1],
        [v, 0, v, sw, z1, sw, z1, 0],
      )
      if (!k.coarse) {
        k.quad(
          [tip, out, v],
          [tip, out + 0.018, v],
          [tip, out + 0.018, z1],
          [tip, out, z1],
          [0, 0, 0.02, 0, 0.02, 1, 0, 1],
        )
        k.quad([a, oa, z1], [b, ob, z1], [b, ob + 0.018, z1], [a, oa + 0.018, z1], [0, 0, sw, 0, sw, 0.02, 0, 0.02])
      }
    }
  }
  if (o.box) {
    k.piece(`${name}f`, u, -0.09, v - 0.06, (o.delay ?? 0) + 0.12)
    k.of(M.plank, d.beam).box(u, -0.095, v - 0.125, w + 0.06, 0.1, 0.085)
    const c = FLOWERS[Math.floor(s * 97) % FLOWERS.length]!
    const e = FLOWERS[Math.floor(s * 31) % FLOWERS.length]!
    k.leaves(u, -0.1, v - 0.03, w / 2 + 0.03, 0.07, 0.055, 26, 0.055, s * 90, d.green)
    k.leaves(u, -0.115, v - 0.005, w / 2 + 0.02, 0.07, 0.05, 15, 0.042, s * 70, [c, c, e], M.petal)
    k.leaves(u, -0.155, v - 0.09, w / 2, 0.02, 0.06, 10, 0.045, s * 50, [...d.green, c])
  }
}

export const doorAt = (
  k: Mason,
  name: string,
  u: number,
  v: number,
  d: Dress,
  o: { w?: number; h?: number; drop?: number; porch?: 'none' | 'hood' | 'posts'; top?: [Code, string] } = {},
) => {
  const [w, h] = [o.w ?? 0.36, o.h ?? 0.66]
  const c = DOORS[Math.floor(hash(d.seed, 77) * DOORS.length)]!
  const arch = hash(d.seed, 78) < 0.45
  k.piece(name, u, -0.02, v, 0.1)
  k.of(d.stone ? M.ashlar : M.wood, d.stone ? d.trim : d.beam)
  const t = 0.055
  k.box(u - w / 2 - t / 2, -0.02, v, t, 0.06, h)
  k.box(u + w / 2 + t / 2, -0.02, v, t, 0.06, h)
  k.of(M.plank, c)
  if (arch) {
    const n = 8
    const at = (a: number, r: number, y: number): V3 => [u + Math.cos(a) * r, y, v + h + Math.sin(a) * r * 0.5]
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * Math.PI, ((i + 1) / n) * Math.PI]
      k.of(M.plank, c).quad(
        [u, -0.012, v + h],
        at(a, w / 2, -0.012),
        at(b, w / 2, -0.012),
        at(b, w / 2, -0.012),
        [
          h,
          w / 2,
          h + 0.1,
          w / 2 + (Math.cos(a) * w) / 2,
          h + 0.1,
          w / 2 + (Math.cos(b) * w) / 2,
          h + 0.1,
          w / 2 + (Math.cos(b) * w) / 2,
        ],
        [0, -1, 0],
      )
      k.of(d.stone ? M.ashlar : M.wood, d.stone ? d.trim : d.beam)
      k.quad(
        at(a, w / 2, -0.05),
        at(a, w / 2 + t, -0.05),
        at(b, w / 2 + t, -0.05),
        at(b, w / 2, -0.05),
        [a * 0.2, 0, a * 0.2, t, b * 0.2, t, b * 0.2, 0],
        [0, -1, 0],
      )
      k.quad(
        at(b, w / 2 + t, -0.05),
        at(a, w / 2 + t, -0.05),
        at(a, w / 2 + t, 0),
        at(b, w / 2 + t, 0),
        [0, 0, 0.1, 0, 0.1, 0.05, 0, 0.05],
      )
    }
  } else k.of(d.stone ? M.ashlar : M.wood, d.stone ? d.trim : d.beam).box(u, -0.026, v + h, w + t * 2.6, 0.075, 0.065)
  k.of(M.plank, c).quad(
    [u - w / 2, -0.012, v],
    [u + w / 2, -0.012, v],
    [u + w / 2, -0.012, v + h],
    [u - w / 2, -0.012, v + h],
    [0, 0, 0, w, h, w, h, 0],
    [0, -1, 0],
  )
  k.of(M.metal, '#2c2a28')
  for (const z of [0.14, 0.5]) k.box(u - w * 0.16, -0.018, v + h * z + 0.03, w * 0.6, 0.012, 0.022)
  k.of(M.metal, '#c9a24a').ball(u + w * 0.32, -0.035, v + h * 0.46, 0.018, 0.018, 0.018, 0, 0, 5)
  k.mark('door', [u, -0.32, v], 0)
  // Steps down to wherever the ground is.
  const drop = Math.min(1.1, Math.max(0.02, o.drop ?? 0.1))
  const n = Math.max(1, Math.ceil(drop / 0.13))
  k.piece(`${name}s`, u, -0.1, v - drop, 0.16)
  k.of(M.ashlar, '#a59c8a')
  for (let i = 0; i < n; i++) {
    const top = v - (drop * i) / n - 0.005
    k.box(
      u + (hash(i, d.seed) - 0.5) * 0.02,
      -0.1 - i * 0.1,
      v - drop - 0.25,
      w + 0.16 + i * 0.05,
      0.2 + i * 0.06 + (n > 1 ? 0.06 : 0),
      top - (v - drop - 0.25),
    )
  }
  if (o.porch === 'hood' || o.porch === 'posts') {
    const far = o.porch === 'posts' ? 0.46 : 0.26
    const top = v + h + (arch ? 0.2 : 0.12)
    k.piece(`${name}p`, u, 0, top, 0.2)
    const wide = w / 2 + 0.17
    k.of(M.wood, d.beam)
    if (o.porch === 'posts')
      for (const s of [-1, 1])
        k.box(u + s * (wide - 0.05), -far + 0.05, v - drop - 0.05, 0.05, 0.05, top - v + drop + 0.05)
    else
      for (const s of [-1, 1])
        k.bar([u + s * (wide - 0.06), -0.02, top - 0.2], [u + s * (wide - 0.06), -far + 0.05, top + 0.02], 0.035)
    for (const s of [-1, 1])
      k.bar([u + s * (wide - 0.06), 0.02, top + 0.02], [u + s * (wide - 0.06), -far, top + 0.02], 0.04)
    // Two little slopes over it.
    const [code, color] = o.top ?? [M.tile, '#a24a36']
    const rise = wide * 0.75
    k.of(code === M.thatch ? M.thatch : M.roof, color)
    for (const s of [-1, 1]) {
      const [a, b, c2, e]: [V3, V3, V3, V3] =
        s > 0
          ? [
              [u + wide + 0.05, -far - 0.05, top],
              [u + wide + 0.05, 0.02, top],
              [u, 0.02, top + rise],
              [u, -far - 0.05, top + rise],
            ]
          : [
              [u - wide - 0.05, 0.02, top],
              [u - wide - 0.05, -far - 0.05, top],
              [u, -far - 0.05, top + rise],
              [u, 0.02, top + rise],
            ]
      k.flat(a, b, c2, e)
      k.flat(
        [a[0], a[1], a[2] - 0.045],
        [b[0], b[1], b[2] - 0.045],
        [c2[0], c2[1], c2[2] - 0.045],
        [e[0], e[1], e[2] - 0.045],
      )
    }
    k.of(M.wood, d.beam)
    for (const s of [-1, 1])
      k.bar([u + s * (wide + 0.05), -far - 0.055, top - 0.02], [u, -far - 0.055, top + rise - 0.02], 0.03, 0.055)
    k.of(M.plank, d.beam).quad(
      [u - wide, -far - 0.02, top],
      [u + wide, -far - 0.02, top],
      [u, -far - 0.02, top + rise - 0.03],
      [u, -far - 0.02, top + rise - 0.03],
      [0, 0, 1, 0, 0.5, 0.4, 0.5, 0.4],
    )
  }
}

/** A lantern on a bracket. */
export const lampAt = (k: Mason, name: string, u: number, v: number, out = 0.16) => {
  k.piece(name, u, 0, v, 0.25)
  k.of(M.metal, '#2b2b2d')
    .bar([u, 0, v + 0.1], [u, -out, v + 0.1], 0.016)
    .bar([u, 0, v], [u, -out * 0.7, v + 0.1], 0.012)
  k.box(u, -out, v + 0.07, 0.075, 0.075, 0.016, 0.5)
  k.box(u, -out, v - 0.045, 0.06, 0.06, 0.012)
  k.of(M.lamp, '#ffb45e').box(u, -out, v - 0.033, 0.048, 0.048, 0.1, -0.15)
  k.mark('lamp', [u, -out, v])
}

/** Lamps on a string from here to there. */
export const bulbs = (k: Mason, name: string, a: V3, b: V3, late = 0.4) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const m = Math.max(3, Math.round(l / 0.32))
  const at = (t: number): V3 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t - 0.07 * l * 4 * t * (1 - t),
  ]
  const hues = ['#ffc46e', '#ff9d6a', '#ffe2a0']
  k.piece(name, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2], late)
  for (let q = 0; q < m; q++) {
    k.of(M.metal, '#3b332c').bar(at(q / m), at((q + 1) / m), 0.012)
    if (q) {
      const p = at(q / m)
      k.of(M.lamp, hues[q % 3]!).lathe(
        p[0],
        p[1],
        p[2] - 0.075,
        [
          [0.012, 0],
          [0.034, 0.03],
          [0.026, 0.06],
          [0.008, 0.075],
        ],
        6,
      )
    }
  }
}
export const roofCode = (t: Top): Code =>
  t === 'thatch' ? M.thatch : t === 'copper' ? M.copper : t === 'slate' ? M.slate : M.tile

export const barrel = (k: Mason, x: number, y: number, z: number, s = 1) => {
  k.of(M.plank, '#7a5a3c').lathe(
    x,
    y,
    z,
    [
      [0.085 * s, 0],
      [0.108 * s, 0.09 * s],
      [0.108 * s, 0.13 * s],
      [0.085 * s, 0.22 * s],
    ],
    10,
  )
  k.of(M.metal, '#3a3835')
    .lathe(
      x,
      y,
      z + 0.055 * s,
      [
        [0.103 * s, 0],
        [0.106 * s, 0.016 * s],
      ],
      10,
      false,
    )
    .lathe(
      x,
      y,
      z + 0.15 * s,
      [
        [0.106 * s, 0],
        [0.103 * s, 0.016 * s],
      ],
      10,
      false,
    )
}
export const crate = (k: Mason, x: number, y: number, z: number, s = 0.2, turn = 0) =>
  k.at(x, y, z, turn, () => {
    k.of(M.plank, '#9a7a50').box(0, 0, 0, s, s, s * 0.9)
    k.of(M.wood, '#7a5c3a')
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const)
      k.box((a * s) / 2, (b * s) / 2, 0, 0.022, 0.022, s * 0.93)
  })
/** How high one sits. */
export const SEAT = 0.11
export const bench = (k: Mason, x: number, y: number, z: number, turn: number, w = 0.5) =>
  k.at(x, y, z, turn, () => {
    k.of(M.wood, '#80603f')
      .box(0, -0.03, SEAT - 0.02, w, 0.06, 0.02)
      .box(0, 0.045, SEAT - 0.02, w, 0.06, 0.02)
      .box(0, 0.09, 0.15, w, 0.018, 0.05)
      .box(0, 0.095, 0.215, w, 0.018, 0.045)
    k.of(M.metal, '#33312f')
    for (const s of [-1, 1])
      k.box((s * w) / 2.4, 0.01, 0, 0.024, 0.16, SEAT - 0.02).box((s * w) / 2.4, 0.09, 0, 0.024, 0.024, 0.255)
  })
export const pot = (k: Mason, x: number, y: number, z: number, s: number, seed: number, green: Array<string>) => {
  k.of(M.paint, ['#b5623c', '#a8583a', '#c9a98a', '#6f8a94'][Math.floor(seed * 7) % 4]!).lathe(
    x,
    y,
    z,
    [
      [0.055 * s, 0],
      [0.09 * s, 0.13 * s],
      [0.1 * s, 0.13 * s],
      [0.1 * s, 0.155 * s],
      [0.08 * s, 0.155 * s],
    ],
    10,
  )
  if (hash(seed, 1) < 0.4) {
    k.leaves(x, y, z + 0.32 * s, 0.11 * s, 0.11 * s, 0.17 * s, 44, 0.06 * s, seed * 50, green)
  } else {
    k.leaves(x, y, z + 0.2 * s, 0.13 * s, 0.13 * s, 0.09 * s, 30, 0.06 * s, seed * 50, green)
    k.leaves(
      x,
      y,
      z + 0.24 * s,
      0.12 * s,
      0.12 * s,
      0.08 * s,
      16,
      0.05 * s,
      seed * 20,
      [FLOWERS[Math.floor(seed * 13) % FLOWERS.length]!],
      M.petal,
    )
  }
}
