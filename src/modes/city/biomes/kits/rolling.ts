import { sitting } from '../../people/still'
import { ConeGeometry, CylinderGeometry, IcosahedronGeometry, TorusGeometry } from 'three'
import { paint } from '../../render/kit'
import { bar, box, faces, merge, slab } from '../../render/models'

/* Pieces for whatever drives, floats or is worn: small geometries with their own paint, to be put together with `merge` from `models.ts`. */

/** Takes the color of whoever owns it. */
export const WHITE = '#ffffff'
const GLASS = '#121a28'
/** The tail of a call to `slab`: window glass. */
export const glassy: [string, number] = [GLASS, 0]
export const HEAD = -16
export const BRAKE = -13

const round = (x: number, y: number, r: number, w: number) => [
  paint(new CylinderGeometry(r, r, w, 10).translate(x, y, r), '#17181b'),
  paint(new CylinderGeometry(r * 0.5, r * 0.5, w + 0.008, 6).translate(x, y, r), '#a8adb0'),
]
/** Two on one axle. */
export const tires = (x: number, y: number, r = 0.075, w = 0.05) => [...round(x, y, r, w), ...round(x, -y, r, w)]
/** A wooden wheel with spokes. */
export const spoked = (x: number, y: number, r: number, c = '#8a6038') => [
  paint(new CylinderGeometry(r, r, 0.025, 14, 1, true).translate(x, y, r), c),
  paint(new CylinderGeometry(r * 0.2, r * 0.2, 0.05, 6).translate(x, y, r), c),
  ...[0, 1, 2].map((i) =>
    bar(
      [x + Math.cos(i * 1.047) * r, y, r + Math.sin(i * 1.047) * r],
      [x - Math.cos(i * 1.047) * r, y, r - Math.sin(i * 1.047) * r],
      0.01,
      0.01,
      c,
      0,
      4,
    ),
  ),
]
/** Front and rear lamps that the traffic code switches. */
export const lamps = (x: number, y: number, z: number, back: number) => [
  ...[-1, 1].map((s) => box(x, s * y, z, 0.02, 0.06, 0.045, '#fff0cc', HEAD)),
  ...[-1, 1].map((s) => box(back, s * (y + 0.02), z + 0.01, 0.02, 0.04, 0.045, '#d8261a', BRAKE)),
]
/** The same from far off: a body, a dark top, lights. */
export const farBody = (l: number, w: number, h: number, z = 0.04, c = WHITE) => {
  const g = [
    slab(0, 0, z, l, w, l * 0.96, w * 0.94, h * 0.55, c),
    slab(-l * 0.05, 0, z + h * 0.55, l * 0.6, w * 0.86, l * 0.44, w * 0.74, h * 0.4, GLASS),
    box(l / 2 - 0.01, 0, z + h * 0.2, 0.02, w * 0.8, 0.045, '#fff0cc', HEAD),
    box(-l / 2 + 0.01, 0, z + h * 0.2, 0.02, w * 0.8, 0.04, '#d8261a', BRAKE),
  ]
  return merge(g)
}
/** An open boat: ribs along x with half width, rim and keel. */
export const hullOf = (
  ribs: Array<[number, number, number, number]>,
  inside: string,
  floor: number,
  trim: string,
  skin = WHITE,
) => {
  const v = ribs.flatMap(([x, w, top, low]): Array<[number, number, number]> => [
    [x, -w, top],
    [x, -w * 0.62, low],
    [x, w * 0.62, low],
    [x, w, top],
  ])
  const [side, inner]: [Array<Array<number>>, Array<Array<number>>] = [[[0, 3, 2, 1]], [[1, 2, 3, 0]]]
  for (let r = 0; r + 1 < ribs.length; r++) {
    for (let i = 0; i < 3; i++) {
      side.push([r * 4 + i, r * 4 + i + 1, (r + 1) * 4 + i + 1, (r + 1) * 4 + i])
      inner.push([r * 4 + i, (r + 1) * 4 + i, (r + 1) * 4 + i + 1, r * 4 + i + 1])
    }
  }
  return [
    faces(v, side, skin),
    faces(
      v.map(([x, y, z]) => [x * 0.97, y * 0.9, Math.max(z, floor)]),
      inner,
      inside,
    ),
    ...[-1, 1].flatMap((s) =>
      ribs
        .slice(1)
        .map(([x, w, top], i) =>
          bar([ribs[i]![0], s * ribs[i]![1], ribs[i]![2]], [x, s * w, top], 0.012, 0.012, trim, 0, 4),
        ),
    ),
  ]
}
/** Both sides of a sail. */
export const sailOf = (v: Array<[number, number, number]>, color: string) => [
  faces(v, [v.map((_, i) => i)], color),
  faces(v, [v.map((_, i) => v.length - 1 - i)], color),
]
/** An awning on four posts. */
export const cloth = (x: number, y: number, z: number, l: number, w: number, color: string, h = 0.3) => [
  box(x, y, z + h, l, w, 0.015, color),
  ...(
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const
  ).map(([a, b]) => box(x + (a * l) / 2.1, y + (b * w) / 2.1, z, 0.012, 0.012, h, '#8a6a48')),
]
/** A pipe from one point to another. */
export const pipe = (
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  c = '#d8d2c2',
  r = 0.011,
  glow = 0,
) => bar([x0, y0, z0], [x1, y1, z1], r, r, c, glow, 5)
/** A drum round its middle, lying along x, y or z. */
export const can = (
  x: number,
  y: number,
  z: number,
  r: number,
  l: number,
  axis: 'x' | 'y' | 'z',
  c: string,
  n = 10,
  glow = 0,
  top = r,
) => {
  const g = new CylinderGeometry(top, r, l, n)
  if (axis === 'x') {
    g.rotateZ(-Math.PI / 2)
  }
  if (axis === 'z') {
    g.rotateX(Math.PI / 2)
  }
  return paint(g.translate(x, y, z), c, glow)
}
export const orb = (x: number, y: number, z: number, l: number, w: number, h: number, c: string, glow = 0) =>
  paint(new IcosahedronGeometry(0.5, 1).scale(l, w, h).translate(x, y, z), c, glow)
/** A cone that stands on z. */
export const peak = (x: number, y: number, z: number, r: number, h: number, c: string, n = 10, glow = 0) =>
  paint(new ConeGeometry(r, h, n).rotateX(Math.PI / 2).translate(x, y, z + h / 2), c, glow)
/** A ring round z. */
export const hoop = (x: number, y: number, z: number, r: number, t: number, c: string, n = 12) =>
  paint(new TorusGeometry(r, t, 4, n).translate(x, y, z), c)
/** Someone sitting: a trunk, a head, knees to the front. */
/** Whether models are made with somebody in them. Boats in the ice have nobody. */
export const crew = { aboard: true }
export const rider = (x: number, y: number, z: number, shirt = WHITE, skin?: string, ...holds: Array<At | null>) =>
  !crew.aboard
    ? []
    : [
        sitting(x, y, z, shirt, {
          ...(skin !== undefined && { skin }),
          ...(holds.length !== 0 && { holds: [holds[0] ?? null, holds[1] ?? null] satisfies [At | null, At | null] }),
        }),
      ]
type At = [number, number, number]
const along = (a: At, b: At, t: number): At => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]
/** Somebody with a paddle, on the left (`s` 1) or the right. It goes over the rim, which is `out` from the middle and `rim` high. */
export const paddler = (
  x: number,
  y: number,
  z: number,
  shirt: string,
  s: number,
  out: number,
  rim: number,
  o: { skin?: string; wood?: string; long?: number } = {},
) => {
  const [from, over]: [At, At] = [
    [x + 0.058, y + s * 0.004, z + 0.128],
    [x + 0.07, s * (out + 0.012), rim + 0.014],
  ]
  const t = Math.min(
    (from[2] + 0.07) / (from[2] - over[2]),
    (o.long ?? 0.42) / Math.hypot(over[0] - from[0], over[1] - from[1], over[2] - from[2]),
  )
  const [end, low, high, wood] = [
    along(from, over, t),
    along(from, over, 0.6),
    along(from, over, 0.05),
    o.wood ?? '#c89a64',
  ]
  return !crew.aboard
    ? []
    : [
        ...(s > 0 ? rider(x, y, z, shirt, o.skin, low, high) : rider(x, y, z, shirt, o.skin, high, low)),
        bar(from, end, 0.0075, 0.0075, wood, 0, 6),
        bar(along(from, over, t * 0.72), end, 0.009, 0.026, wood, 0, 4),
      ]
}
/** Somebody with a rod: from `foot`, which is in their lap, to `tip`. */
export const angler = (x: number, y: number, z: number, shirt: string, foot: At, tip: At, wood = '#c89a64') =>
  !crew.aboard
    ? []
    : [
        ...rider(x, y, z, shirt, undefined, along(foot, tip, 0.1), along(foot, tip, 0.03)),
        bar(foot, tip, 0.007, 0.003, wood, 0, 5),
      ]
