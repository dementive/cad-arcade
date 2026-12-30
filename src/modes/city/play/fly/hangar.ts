/** The big things in the sky: airships, balloons, and small props like rings, crates, magnets and rockets. */

import { or } from '../../../../core/must'
import { paint } from '../../render/kit'
import { faces, box, merge, slab } from '../../render/models'
import { type Geo, type P3, ball, both, tube, wing, fin, rod, GLASS, screw, DARK, WHITE, STEEL } from './hangar-parts'
import {
  TorusGeometry,
  SphereGeometry,
  Vector3,
  ConeGeometry,
  Quaternion,
  LatheGeometry,
  Vector2,
  CylinderGeometry,
  Color,
} from 'three'

// ---------------------------------------------------------------- things that hang in the sky

/** A long bag along x: how thick where, with seams and stripes. */
const bag = (long: number, r: number, colors: Array<string>, o: { y?: number; z?: number; n?: number } = {}) => {
  const n = o.n ?? 24
  const shape = (t: number) => r * Math.sqrt(Math.max(0, 1 - Math.abs(t * 2 - 1) ** 2.6)) * (1 - 0.12 * t)
  const rows = 14
  const out: Array<Geo> = []
  for (let k = 0; k < colors.length; k++) {
    const pos: Array<P3> = []
    const f: Array<Array<number>> = []
    for (let i = 0; i < n; i++) {
      if (i % colors.length !== k) {
        continue
      }
      for (let j = 0; j < rows; j++) {
        const at = (a: number, b: number): P3 => {
          const [q, t] = [(a / n) * Math.PI * 2, 1 - (1 - b / rows) ** 1.1]
          const s = shape(t)
          return [long * (0.5 - t), Math.cos(q) * s + (o.y ?? 0), Math.sin(q) * s + (o.z ?? 0)]
        }
        const m = pos.length
        pos.push(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1))
        f.push([m, m + 1, m + 2, m + 3])
      }
    }
    const g = faces(pos, f, colors[k]!)
    // Smooth across the seams: it is a bag, not a lantern.
    const [p, v] = [g.getAttribute('position'), g.getAttribute('normal')]
    for (let i = 0; i < p.count; i++) {
      const [y, z] = [p.getY(i) - (o.y ?? 0), p.getZ(i) - (o.z ?? 0)]
      const l = or(Math.hypot(y, z), 1)
      const x = p.getX(i) / long
      const s = Math.sign(x) * Math.abs(x * 2) ** 5
      const q = Math.hypot(1, s)
      v.setXYZ(i, s / q, y / l / q, z / l / q)
    }
    out.push(g)
  }
  return out
}
const lamp = (x: number, y: number, z: number, c = '#ffd58a', r = 0.07) => ball(x, y, z, r, c, { n: 8, glow: 2.6 })
const rows = (x0: number, x1: number, y: number, z: number, step = 0.5, w = 0.24) =>
  both((s) =>
    Array.from({ length: Math.max(1, Math.round((x1 - x0) / step)) }, (_, i) =>
      box(x0 + step * (i + 0.5), s * y, z, w, 0.04, 0.2, '#ffcf87', 0.5),
    ),
  )

export interface Big {
  body: Geo
  props?: { geo: Geo; at: Array<P3> }
  long: number
  r: number
}
/** Yours. 15 long, with a deck slung below where the plane goes in at the back and out at the front. */
export const goodEnough = (): Big => ({
  long: 16,
  r: 2.9,
  body: merge([
    ...bag(16, 2.7, ['#e07a3f', '#f3e7cf', '#e07a3f', '#d06a30'], { z: 2.6 }),
    tube(
      [
        [7.2, 1.15],
        [7.7, 0.75],
        [8.05, 0.1],
        [8.06, 0],
      ],
      '#8d949a',
      { z: 2.6 },
    ),
    ...[-4.5, -1.5, 1.5, 4.5].map((x) =>
      paint(
        new TorusGeometry(2.72 * Math.sqrt(1 - Math.abs(x / 8) ** 2.6) * (1 - 0.12 * (0.5 - x / 16)), 0.06, 6, 36)
          .rotateY(Math.PI / 2)
          .translate(x, 0, 2.6),
        '#6e4a30',
      ),
    ),
    ...both((s) => [
      wing(s, -5, [0.7, 3.2], [2.2, 1.4], 1.3, [2.6, 2.7], '#d06a30', 0.1),
      box(-6.7, s * 1.9, 2.68, 1.2, 1.9, 0.1, '#f3e7cf'),
    ]),
    fin(-5, -7.2, -6.3, -7.7, [4.4, 6.3], '#d06a30', 0, 0.06),
    fin(-6.7, -7.5, -6.95, -7.72, [5, 6.3], '#f3e7cf', 0, 0.066),
    fin(-5.2, -7.2, -6.4, -7.4, [0.9, -0.6], '#d06a30', 0, 0.06),
    // The deck: a tunnel one can fly through.
    box(0, 0, -2.55, 7, 3, 0.14, '#8a6242'),
    ...both((s) => [
      box(0, s * 1.5, -2.4, 7, 0.12, 0.55, '#a5764f'),
      box(0, s * 1.5, -0.62, 7, 0.12, 0.5, '#a5764f'),
      ...[-3.4, -1.7, 0, 1.7, 3.4].map((x) => box(x, s * 1.5, -2.4, 0.14, 0.16, 2.3, '#6e4a30')),
      rod([-3, s * 1.4, -0.1], [-3.6, s * 1.5, 1.2], 0.05, '#5b4a3c'),
      rod([3, s * 1.4, -0.1], [3.6, s * 1.5, 1.2], 0.05, '#5b4a3c'),
      lamp(-3.5, s * 1.4, -0.75),
      lamp(3.5, s * 1.4, -0.75),
      ...[-2.6, -0.9, 0.9, 2.6].map((x) => box(x, s * 0.02, -2.4, 0.7, 0.05, 0.012, '#f3e7cf')),
    ]),
    box(0, 0, -0.16, 7, 3.1, 0.16, '#8a6242'),
    slab(2.3, 0, 0, 2.2, 1.7, 1.8, 1.4, 0.75, '#f3e7cf'),
    ...rows(1.4, 3.2, 0.8, 0.28),
    slab(3.42, 0, 0.26, 0.1, 1.2, 0.06, 1, 0.34, GLASS),
    slab(-2.2, 0, 0, 1.6, 1.4, 1.3, 1.1, 0.6, '#d9c7a4'),
    ...rows(-2.9, -1.5, 0.66, 0.2),
    ...both((s) => [
      rod([-0.4, s * 1.4, 0.3], [-0.4, s * 2.9, 0.6], 0.06, '#5b4a3c'),
      tube(
        [
          [-0.7, 0.08],
          [-0.3, 0.26],
          [0.4, 0.28],
          [0.6, 0.18],
        ],
        '#6b7178',
        { x: -0.4, y: s * 2.95, z: 0.6 },
      ),
    ]),
  ]),
  props: {
    geo: screw(0.95, 3, '#4a3a2c'),
    at: [
      [-1.2, 2.95, 0.6],
      [-1.2, -2.95, 0.6],
    ],
  },
})
/** Freight: slow, round, friendly. */
export const freighter = (): Big => ({
  long: 12,
  r: 2.3,
  body: merge([
    ...bag(12, 2.1, ['#3f7d8f', '#f3e7cf', '#3f7d8f'], { z: 2 }),
    ...both((s) => [
      wing(s, -4, [0.5, 2.4], [1.6, 1], 1, [2, 2], '#2f6577', 0.08),
      rod([-1.6, s * 0.7, 0], [-2, s * 1, 1], 0.04, '#5b4a3c'),
      rod([1.6, s * 0.7, 0], [2, s * 1, 1], 0.04, '#5b4a3c'),
    ]),
    fin(-4, -5.6, -5, -6, [3.4, 4.8], '#2f6577', 0, 0.05),
    fin(-4, -5.6, -5, -5.8, [0.8, -0.2], '#2f6577', 0, 0.05),
    box(0, 0, -1, 4.4, 1.5, 0.95, '#a5764f'),
    box(0, 0, -0.1, 4.6, 1.7, 0.1, '#6e4a30'),
    ...[-1.5, 0, 1.5].flatMap((x) => [
      box(x, 0, -1.6, 1.1, 1.1, 0.6, ['#c9a05a', '#8fbfc4', '#d9553f'][Math.round(x / 1.5) + 1]!),
      rod([x, 0, -1], [x, 0, -0.9], 0.05, DARK),
    ]),
    slab(2.6, 0, -0.8, 0.8, 1.1, 0.4, 0.9, 0.7, '#f3e7cf'),
    ...rows(-1.9, 1.9, 0.76, -0.62, 0.6),
    ...both((s) => [
      tube(
        [
          [-0.4, 0.05],
          [0, 0.2],
          [0.4, 0.16],
        ],
        '#6b7178',
        { x: -2.4, y: s * 1.5, z: -0.2 },
      ),
      rod([-2.4, s * 0.8, -0.3], [-2.4, s * 1.5, -0.2], 0.05, DARK),
    ]),
  ]),
  props: {
    geo: screw(0.7),
    at: [
      [-1.9, 1.5, -0.2],
      [-1.9, -1.5, -0.2],
    ],
  },
})

/** A pirate airship, `n` bags on top of each other. Long, dark, with a hole through the middle of its hull big enough to regret. */
export const warship = (
  n: number,
  long: number,
  a: string,
  b: string,
): Big & {
  guns: Array<P3>
  engines: Array<P3>
  hangar: { z: number; half: number; high: number; from: number; to: number }
} => {
  const r = long * 0.115
  const hull = long * 0.44
  const [w, h] = [2.1, 3.1]
  const top = h / 2 + 0.3
  const gunsAt: Array<P3> = []
  const engines: Array<P3> = []
  const out: Array<Geo> = []
  for (let k = 0; k < n; k++) {
    const l = long * (1 - k * 0.17)
    const z = top + 0.5 + r + k * r * 1.62
    out.push(...bag(l, r * (1 - k * 0.1), k % 2 !== 0 ? [b, a] : [a, a, b, a], { z }))
    out.push(
      tube(
        [
          [l * 0.455, r * 0.4],
          [l * 0.485, r * 0.24],
          [l * 0.53, 0.05],
          [l * 0.6, 0],
        ],
        '#8d949a',
        { z },
      ),
    )
    for (const x of [-0.3, 0, 0.3]) {
      out.push(
        paint(
          new TorusGeometry(
            r * (1 - k * 0.1) * Math.sqrt(1 - Math.abs(x * 2) ** 2.6) * (1 - 0.12 * (0.5 - x)) + 0.03,
            0.07,
            6,
            32,
          )
            .rotateY(Math.PI / 2)
            .translate(x * l, 0, z),
          DARK,
        ),
      )
    }
  }
  const zt = top + 0.5 + r
  out.push(
    ...both((s) => [
      wing(s, -long * 0.32, [r * 0.3, r * 1.7], [long * 0.13, long * 0.08], long * 0.08, [zt, zt], b, 0.12),
    ]),
    fin(
      -long * 0.3,
      -long * 0.44,
      -long * 0.4,
      -long * 0.49,
      [zt + (n - 1) * r * 1.62 + r * 0.6, zt + (n - 1) * r * 1.62 + r * 1.8],
      b,
      0,
      0.08,
    ),
  )
  // The hull: floor, roof, and two walls with ports.
  out.push(
    box(0, 0, -h / 2 - 0.2, hull, w * 2 + 0.5, 0.2, '#3a3f47'),
    box(0, 0, h / 2, hull, w * 2 + 0.5, 0.25, '#3a3f47'),
    slab(hull * 0.36, 0, top - 0.06, hull * 0.2, 2.6, hull * 0.15, 2.1, 0.7, '#4a505a'),
    ...rows(hull * 0.28, hull * 0.44, 1.22, top + 0.18, 0.5),
  )
  out.push(
    ...both((s) => [
      box(0, s * (w + 0.12), -h / 2, hull, 0.24, h * 0.36, '#59606b'),
      box(0, s * (w + 0.12), h * 0.2, hull, 0.24, h * 0.3, '#59606b'),
      ...[-0.5, -0.25, 0, 0.25, 0.5].map((t) => box(t * (hull - 0.3), s * (w + 0.12), -h / 2, 0.3, 0.3, h, '#3a3f47')),
      box(0, s * (w + 0.26), -h / 2 + 0.2, hull * 0.98, 0.05, 0.14, b),
    ]),
  )
  for (const x of [-hull / 2, hull / 2]) {
    out.push(
      paint(
        new TorusGeometry(1, 0.1, 4, 4)
          .rotateZ(Math.PI / 4)
          .scale((w + 0.1) * 1.4142, (h / 2 + 0.05) * 1.4142, 1)
          .rotateX(Math.PI / 2)
          .rotateZ(Math.PI / 2)
          .translate(x, 0, 0),
        '#ffb52e',
        2.2,
      ),
    )
  }
  for (const s of [1, -1]) {
    for (const x of n > 1 ? [-0.36, -0.12, 0.12, 0.36] : [-0.3, 0.3]) {
      gunsAt.push([x * hull, s * (w + 0.55), n > 1 ? 0.15 : 0])
    }
  }
  if (n > 1) {
    gunsAt.push([0, 0, top + 0.55 + r * 2 + (n - 1) * r * 1.6], [hull * 0.1, 0, -h / 2 - 0.45])
  }
  for (const s of [1, -1]) {
    for (const x of n > 1 ? [-0.4, 0.05] : [-0.25]) {
      engines.push([x * long * 0.62, s * (w + 1.9), top + 0.25])
      out.push(rod([x * long * 0.62, s * w, top], [x * long * 0.62, s * (w + 1.6), top + 0.25], 0.09, DARK))
    }
  }
  out.push(lamp(hull / 2, 0, h / 2 + 0.4, '#ff5a3a', 0.12), lamp(-long * 0.48, 0, zt, '#ff5a3a', 0.12))
  return {
    body: merge(out),
    long,
    r: r * 1.8,
    guns: gunsAt,
    engines,
    hangar: { z: 0, half: w, high: h / 2, from: -hull / 2, to: hull / 2 },
  }
}
/** A turret on its side: base and barrel are one, it points along x. */
export const turret = () =>
  merge([
    ball(0, 0, 0, 0.42, '#6b7178', { n: 12 }),
    box(0.1, 0, -0.1, 0.5, 0.5, 0.2, DARK),
    ...both((s) => [
      rod([0.2, s * 0.13, 0.05], [1, s * 0.13, 0.05], 0.06, DARK),
      rod([0.92, s * 0.13, 0.05], [1.06, s * 0.13, 0.05], 0.085, '#15171a'),
    ]),
    box(-0.1, 0, 0.36, 0.2, 0.2, 0.1, '#ffb52e', 2.3),
  ])
export const nacelle = () =>
  merge([
    tube(
      [
        [-1, 0.1],
        [-0.5, 0.42],
        [0.5, 0.46],
        [0.8, 0.3],
        [0.82, 0],
      ],
      '#6b7178',
    ),
    tube(
      [
        [0.2, 0.48],
        [0.4, 0.485],
      ],
      '#ffb52e',
    ),
    box(-0.1, 0, 0.4, 0.7, 0.2, 0.16, DARK),
  ])
export const bigScrew = () => screw(1, 4, '#3a3f47')

/** A drone: a burr with a lamp. */
export const drone = () =>
  merge([
    paint(new SphereGeometry(0.2, 10, 7), '#3a3f47'),
    ...Array.from({ length: 12 }, (_, i) => {
      const [a, b] = [i * 2.4, Math.acos(1 - (2 * (i + 0.5)) / 12)]
      const d = new Vector3(Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a), Math.cos(b))
      return paint(
        new ConeGeometry(0.07, 0.24, 4)
          .translate(0, 0.27, 0)
          .applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d)),
        '#9aa2a8',
      )
    }),
    ball(0.17, 0, 0, 0.085, '#ff4a2e', { n: 8, glow: 3 }),
  ])
/** Hot air. White takes a colour. */
export const balloon = () => {
  const pear: Array<[number, number]> = [
    [0, 0.28],
    [0.35, 0.62],
    [0.9, 1.05],
    [1.5, 1.28],
    [2.1, 1.22],
    [2.55, 0.86],
    [2.8, 0.42],
    [2.88, 0],
  ]
  const half = (k: number, c: string) => {
    const g = new LatheGeometry(
      pear.map(([z, r]) => new Vector2(r, z)),
      2,
      (k * Math.PI) / 8,
      Math.PI / 8,
    )
    return paint(g.rotateX(Math.PI / 2), c)
  }
  return merge([
    ...Array.from({ length: 16 }, (_, k) => half(k, k % 4 < 2 ? WHITE : '#f5ecd8')),
    ...(
      [
        [0.2, 0.2],
        [0.2, -0.2],
        [-0.2, 0.2],
        [-0.2, -0.2],
      ] as const
    ).map(([x, y]) => rod([x, y, -0.5], [x * 1.3, y * 1.3, 0.05], 0.012, '#5b4a3c')),
    box(0, 0, -0.86, 0.46, 0.46, 0.36, '#9a6b3f'),
    box(0, 0, -0.52, 0.52, 0.52, 0.05, '#6e4a30'),
    ball(0, 0, -0.2, 0.08, '#ffb52e', { n: 8, glow: 2.4 }),
  ])
}
/** Small, on a string: to be popped. */
export const toy = () =>
  merge([
    ball(0, 0, 0, 0.42, WHITE, { s: [1, 1, 1.18] }),
    paint(new ConeGeometry(0.08, 0.12, 8).rotateX(Math.PI / 2).translate(0, 0, -0.54), WHITE),
    rod([0, 0, -0.6], [0, 0, -1.6], 0.008, '#e8e2d2', 4),
  ])
/** A ring to fly through, facing x. White takes a colour. */
export const ring = (r = 1.9, t = 0.09) =>
  merge([
    paint(new TorusGeometry(r, t, 8, 40).rotateY(Math.PI / 2), WHITE, 2.1),
    ...Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2 + 0.39
      return paint(
        new CylinderGeometry(t * 1.7, t * 1.7, 0.3, 8)
          .rotateX(a)
          .translate(0, 0, 0)
          .applyQuaternion(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), a - Math.PI / 2))
          .translate(0, Math.cos(a) * r, Math.sin(a) * r),
        '#3a3f47',
      )
    }),
  ])
export const crate = () =>
  merge([
    box(0, 0, -0.26, 0.52, 0.52, 0.52, '#c9a05a'),
    ...both((s) => [
      box(0, s * 0.262, -0.27, 0.54, 0.02, 0.09, '#8a6242'),
      box(0, s * 0.262, 0.19, 0.54, 0.02, 0.09, '#8a6242'),
      box(s * 0.262, 0, -0.27, 0.02, 0.54, 0.09, '#8a6242'),
      box(s * 0.262, 0, 0.19, 0.02, 0.54, 0.09, '#8a6242'),
    ]),
    box(0, 0, 0.26, 0.2, 0.2, 0.06, STEEL),
    box(0, 0, 0.32, 0.1, 0.1, 0.06, '#ffb52e', 2.3),
  ])
export const magnet = () =>
  merge([
    tube(
      [
        [-0.05, 0.2],
        [0.05, 0.2],
      ],
      '#d9342b',
      { n: 14 },
    ).rotateY(Math.PI / 2),
    paint(new CylinderGeometry(0.22, 0.22, 0.1, 14).rotateX(Math.PI / 2).translate(0, 0, -0.06), STEEL),
    box(0, 0, 0.05, 0.08, 0.08, 0.12, '#ffb52e'),
  ])
export const rocket = () =>
  merge([
    tube(
      [
        [-0.2, 0.03],
        [-0.16, 0.045],
        [0.12, 0.045],
        [0.24, 0],
      ],
      '#e8e2d2',
      { n: 8 },
    ),
    tube(
      [
        [0.04, 0.047],
        [0.1, 0.047],
      ],
      '#d9342b',
      { n: 8 },
    ),
    ...both((s) => [box(-0.16, s * 0.06, 0, 0.08, 0.08, 0.012, '#d9342b')]),
    box(-0.16, 0, 0, 0.08, 0.012, 0.16, '#d9342b'),
  ])
export const tint = (c: string) => new Color(c)
/** The doors of a warship, striped so that nobody walks into them. */
export const door = (w: number, h: number) =>
  merge([
    box(0, 0, -h, 0.16, w * 2, h * 2, '#4a505a'),
    ...[-0.75, -0.25, 0.25, 0.75].map((k) => box(0, k * w, -h, 0.2, w * 0.2, h * 2, '#ffb52e')),
    box(0, 0, -0.06, 0.24, w * 2, 0.12, '#2b2f36'),
  ])
/** Where the gunner sits: a basket on the nose, two barrels, a plate with a slit. Points along x. */
export const nest = () =>
  merge([
    ...both((s) => [
      rod([0.1, s * 0.3, -0.05], [1.7, s * 0.3, -0.02], 0.05, DARK),
      rod([1.5, s * 0.3, -0.02], [1.78, s * 0.3, -0.02], 0.075, '#15171a'),
      box(0.35, s * 0.3, -0.16, 0.6, 0.16, 0.2, '#6b7178'),
      slab(0.42, s * 0.62, -0.42, 0.06, 0.62, 0.05, 0.5, 0.5, '#d06a30', 0, 0),
    ]),
    box(0.1, 0, -0.3, 0.5, 0.5, 0.12, '#6e4a30'),
    box(0.44, 0, -0.42, 0.06, 0.5, 0.16, '#d06a30'),
  ])
