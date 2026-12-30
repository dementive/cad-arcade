/* The pieces aircraft are made of: colors, tubes, wings, fins, propellers and rotors. */
import { sitting } from '../people/still'
import {
  type BufferGeometry,
  CylinderGeometry,
  LatheGeometry,
  Quaternion,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three'
import { paint } from '../render/kit'
import { box, faces, merge, slab } from '../render/models'

/*
 * What flies. Every model points along x with z up, and its moving parts are models of their own: propellers, rotors, wings.
 * Colors are paint, dark blue is glass, `WHITE` takes the color of whoever flies it.
 */
export type P3 = [number, number, number]
export type Geo = BufferGeometry
export interface Moving {
  geo: Geo
  at: Array<P3>
  axis: 'x' | 'y' | 'z'
  /** Turns a second. */ spin?: number
  swing?: (t: number, i: number) => number
}
export interface Model {
  body: Geo
  parts?: Array<Moving>
  /** Half its longest side. */ size: number
}

export const WHITE = '#ffffff'
export const GLASS = '#0a1426'
export const STEEL = '#9aa2a8'
export const DARK = '#2b2f36'
export const RED = '#ff3b30'
const GREEN = '#38ff6a'
export const LAMP = '#fff4d6'

/** A round body along x: how thick it is where. */
export const tube = (
  pts: Array<[number, number]>,
  color: string,
  o: { n?: number; y?: number; z?: number; wide?: number; high?: number; glow?: number } = {},
) =>
  paint(
    new LatheGeometry(
      pts.map(([x, r]) => new Vector2(r, x)),
      o.n ?? 14,
    )
      .rotateZ(-Math.PI / 2)
      .scale(1, o.wide ?? 1, o.high ?? 1)
      .translate(0, o.y ?? 0, o.z ?? 0),
    color,
    o.glow ?? 0,
  )
/** A half of a wing: where it starts and ends, how deep it is there, how far back the tip is. */
export const wing = (
  s: number,
  x: number,
  y: [number, number],
  deep: [number, number],
  back: number,
  z: [number, number],
  color: string,
  t = 0.06,
) =>
  faces(
    [
      [x, s * y[0], z[0]],
      [x + deep[0], s * y[0], z[0]],
      [x - back + deep[1], s * y[1], z[1]],
      [x - back, s * y[1], z[1]],
      [x + deep[0] * 0.05, s * y[0], z[0] + t],
      [x + deep[0] * 0.8, s * y[0], z[0] + t],
      [x - back + deep[1] * 0.8, s * y[1], z[1] + t * 0.5],
      [x - back + deep[1] * 0.05, s * y[1], z[1] + t * 0.5],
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
/** Straight up: a tail fin. From `a` to `b` at the foot, from `c` to `d` at the top. */
export const fin = (a: number, b: number, c: number, d: number, z: [number, number], color: string, y = 0, t = 0.03) =>
  faces(
    [
      [a, y - t, z[0]],
      [b, y - t, z[0]],
      [d, y - t * 0.4, z[1]],
      [c, y - t * 0.4, z[1]],
      [a, y + t, z[0]],
      [b, y + t, z[0]],
      [d, y + t * 0.4, z[1]],
      [c, y + t * 0.4, z[1]],
    ],
    [
      [0, 1, 2, 3],
      [7, 6, 5, 4],
      [5, 6, 2, 1],
      [6, 7, 3, 2],
      [7, 4, 0, 3],
    ],
    color,
  )
export const rod = (a: P3, b: P3, r: number, color: string, n = 5) => {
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
    new SphereGeometry(r, o.n ?? 12, Math.ceil((o.n ?? 12) * 0.7))
      .scale(...(o.s ?? ([1, 1, 1] satisfies P3)))
      .translate(x, y, z),
    color,
    o.glow ?? 0,
  )
export const tire = (x: number, y: number, z: number, r: number, w = 0.05) => [
  paint(new CylinderGeometry(r, r, w, 12).translate(x, y, z), '#1d1f23'),
  paint(new CylinderGeometry(r * 0.5, r * 0.5, w + 0.006, 8).translate(x, y, z), '#c9cdd0'),
]
/** Sitting, looking ahead. */
export const crew = (x: number, y: number, z: number, shirt: string, hat = '#5b3b28') => [
  sitting(x, y, z + 0.05, shirt, { hair: hat, size: 1.35 }),
]
export const tips = (x: number, y: number, z: number) => [
  box(x, y, z, 0.09, 0.03, 0.04, GREEN, 1.9),
  box(x, -y, z, 0.09, 0.03, 0.04, RED, 1.9),
]
export const screw = (r: number, n = 2, color = '#33302d', w = 0.055): Geo =>
  merge([
    ...Array.from({ length: n }, (_, i) =>
      paint(slab(0, r * 0.5, -w / 2, 0.02, r, 0.02, r * 0.9, w, color).rotateX((i / n) * 6.2832), color),
    ),
    tube(
      [
        [-0.05, 0.045],
        [0.03, 0.04],
        [0.09, 0],
      ],
      '#c8c9c4',
      { n: 8 },
    ),
  ])
/** Blades that turn overhead. */
const rotor = (r: number, n = 4, w = 0.075, color = '#2b2f36'): Geo =>
  merge([
    ...Array.from({ length: n }, (_, i) =>
      paint(box(r * 0.52, 0, 0, r * 0.98, w, 0.016, color).rotateZ((i / n) * 6.2832), color),
    ),
    ...Array.from({ length: n }, (_, i) =>
      paint(box(r * 0.96, 0, -0.001, r * 0.08, w, 0.018, '#e9c33c').rotateZ((i / n) * 6.2832), '#e9c33c'),
    ),
    paint(new CylinderGeometry(0.07, 0.09, 0.08, 8).rotateX(Math.PI / 2), STEEL),
  ])
export const prop = (at: Array<P3>, r: number, n = 2, spin = 9, color?: string): Moving => ({
  geo: screw(r, n, color),
  at,
  axis: 'x',
  spin,
})
export const lift = (at: Array<P3>, r: number, n = 4, spin = 5): Moving => ({ geo: rotor(r, n), at, axis: 'z', spin })
