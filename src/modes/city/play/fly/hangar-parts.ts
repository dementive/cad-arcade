/** The pieces aircraft are built from: tubes, wings, fins, rods, balls, wheels and guns, and the colors they share. */

import { paint } from '../../render/kit'
import { faces, merge, box, slab } from '../../render/models'
import { beside, pilot } from './flyer'
import {
  type BufferGeometry,
  LatheGeometry,
  Vector2,
  Vector3,
  CylinderGeometry,
  Quaternion,
  SphereGeometry,
} from 'three'

export /* What flies here, as geometry with its own paint: x is forward, y is left, z is up. Dark blue is glass, white takes the colour of whoever flies it, and paint over 2 glows. */
type P3 = [number, number, number]
export type Geo = BufferGeometry
export const GLASS = '#0a1426'
export const STEEL = '#a7aeb4'
export const DARK = '#2b2f36'
export const WHITE = '#ffffff'

export const tube = (
  pts: Array<[number, number]>,
  color: string,
  o: { n?: number; x?: number; y?: number; z?: number; wide?: number; high?: number; glow?: number } = {},
) =>
  paint(
    new LatheGeometry(
      pts.map(([x, r]) => new Vector2(r, x)),
      o.n ?? 16,
    )
      .rotateZ(-Math.PI / 2)
      .scale(1, o.wide ?? 1, o.high ?? 1)
      .translate(o.x ?? 0, o.y ?? 0, o.z ?? 0),
    color,
    o.glow ?? 0,
  )
/** Half a wing: `x` its front edge at the root, `y` from root to tip, how deep there, how far the tip is back, its height. */
export const wing = (
  s: number,
  x: number,
  y: [number, number],
  deep: [number, number],
  back: number,
  z: [number, number],
  color: string,
  t = 0.05,
) =>
  faces(
    [
      [x - deep[0], s * y[0], z[0]],
      [x, s * y[0], z[0]],
      [x - back, s * y[1], z[1]],
      [x - back - deep[1], s * y[1], z[1]],
      [x - deep[0] * 0.95, s * y[0], z[0] + t],
      [x - deep[0] * 0.18, s * y[0], z[0] + t],
      [x - back - deep[1] * 0.2, s * y[1], z[1] + t * 0.55],
      [x - back - deep[1] * 0.95, s * y[1], z[1] + t * 0.55],
    ],
    s > 0
      ? [
          [3, 2, 1, 0],
          [4, 5, 6, 7],
          [1, 2, 6, 5],
          [2, 3, 7, 6],
          [3, 0, 4, 7],
        ]
      : [
          [0, 1, 2, 3],
          [7, 6, 5, 4],
          [5, 6, 2, 1],
          [6, 7, 3, 2],
          [7, 4, 0, 3],
        ],
    color,
  )
export const both = (f: (s: 1 | -1) => Array<Geo>) => [...f(1), ...f(-1)]
/** Straight up: from `a` back to `b` at the foot, from `c` to `d` at the top. */
export const fin = (a: number, b: number, c: number, d: number, z: [number, number], color: string, y = 0, t = 0.025) =>
  faces(
    [
      [b, y - t, z[0]],
      [a, y - t, z[0]],
      [c, y - t * 0.5, z[1]],
      [d, y - t * 0.5, z[1]],
      [b, y + t, z[0]],
      [a, y + t, z[0]],
      [c, y + t * 0.5, z[1]],
      [d, y + t * 0.5, z[1]],
    ],
    [
      [0, 1, 2, 3],
      [7, 6, 5, 4],
      [1, 5, 6, 2],
      [3, 2, 6, 7],
      [4, 0, 3, 7],
    ],
    color,
  )
export const rod = (a: P3, b: P3, r: number, color: string, n = 6) => {
  const [v, w] = [new Vector3(...a), new Vector3(...b)]
  const d = w.clone().sub(v)
  return paint(
    new CylinderGeometry(r, r, d.length(), n)
      .applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()))
      .translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2),
    color,
  )
}
export const ball = (
  x: number,
  y: number,
  z: number,
  r: number,
  color: string,
  o: { n?: number; s?: P3; glow?: number } = {},
) =>
  paint(
    new SphereGeometry(r, o.n ?? 14, Math.ceil((o.n ?? 14) * 0.7))
      .scale(...(o.s ?? ([1, 1, 1] satisfies P3)))
      .translate(x, y, z),
    color,
    o.glow ?? 0,
  )
/** A stick with two hands on it, and whoever has it. */
export const aboard = (body: Geo, who: number, x: number, z: number, size: number, scarf: string) =>
  beside(
    body,
    merge([rod([x + 0.3 * size, 0, z - 0.2 * size], [x + 0.29 * size, 0, z - 0.02 * size], 0.02 * size, DARK, 6)]),
    pilot(who, x, z, size, scarf),
  )
export const lights = (x: number, y: number, z: number) => [
  box(x, y, z, 0.07, 0.03, 0.03, '#ff3b30', 2.4),
  box(x, -y, z, 0.07, 0.03, 0.03, '#38ff6a', 2.4),
]
/** Three blades; and what is seen of them when they turn. */
export const screw = (r: number, n = 3, color = '#33302d') =>
  merge([
    ...Array.from({ length: n }, (_, i) =>
      paint(slab(0, r * 0.5, -0.02, 0.02, r, 0.012, r * 0.9, 0.05, color).rotateX((i / n) * 6.2832), color),
    ),
    ...Array.from({ length: n }, (_, i) =>
      paint(box(0, r * 0.94, -0.022, 0.022, r * 0.12, 0.052, '#ffd23e').rotateX((i / n) * 6.2832), '#ffd23e'),
    ),
    tube(
      [
        [-0.05, 0.05],
        [0.04, 0.045],
        [0.13, 0.015],
        [0.14, 0],
      ],
      STEEL,
      { n: 10 },
    ),
  ])
export const wheels = (x: number, y: number, z: number, r = 0.07) =>
  both((s) => [
    slab(x, s * y, z - 0.02, 0.2, 0.07, 0.1, 0.05, 0.12, DARK),
    paint(new CylinderGeometry(r, r, 0.05, 12).translate(x, s * y, z - 0.03), '#1d1f23'),
  ])
export const guns = (x: number, y: number, z: number) =>
  both((s) => [
    rod([x - 0.16, s * y, z], [x + 0.12, s * y, z], 0.016, DARK),
    rod([x + 0.1, s * y, z], [x + 0.15, s * y, z], 0.022, '#15171a'),
  ])

export interface Craft {
  body: Geo
  /** Turns about x: where they sit. */
  props?: { geo: Geo; at: Array<P3> }
  /** Where flames come out. */
  jets?: Array<P3>
  /** Half the span, where the tips are. */
  tip: P3
  guns: Array<P3>
}
