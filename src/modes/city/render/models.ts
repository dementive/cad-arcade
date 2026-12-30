/*
 * Everything that moves, as geometry with its own paint (see `moverMaterial`). x is forward, z is up, wheels at z = 0.
 * White paint takes the instance's colour, GLASS shines like glass, and CABIN is glass with a light on behind it at night.
 */
import { must } from '../../../core/must'
import { standing } from '../people/still'
import {
  BufferAttribute,
  BufferGeometry,
  type ColorRepresentation,
  CylinderGeometry,
  LatheGeometry,
  Quaternion,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { GEAR } from '../world/flight'
import { paint } from './kit'
const Z = new Vector3(0, 0, 1)
const WHITE = '#ffffff'
const GLASS = '#121a28'
/** Paint alpha for windows of things with people in them. */
const CABIN = 0.5
const RUBBER = '#17181b'
const STEEL = '#8f969b'

export const merge = (l: Array<BufferGeometry>) =>
  mergeVertices(
    mergeGeometries(
      l.map((g) => {
        g.deleteAttribute('uv')
        return g.index ? g.toNonIndexed() : g
      }),
    ),
    1e-4,
  )
export const faces = (
  v: Array<[number, number, number]>,
  f: Array<Array<number>>,
  color: ColorRepresentation,
  glow = 0,
) => {
  const g = new BufferGeometry()
  g.setAttribute(
    'position',
    new BufferAttribute(
      new Float32Array(
        f
          .flatMap((q) => Array.from({ length: q.length - 2 }, (_, i) => [q[0]!, q[i + 1]!, q[i + 2]!]).flat())
          .flatMap((i) => must(v[i], 'corner')),
      ),
      3,
    ),
  )
  g.computeVertexNormals()
  return paint(g, color, glow)
}
/** A block whose top may be smaller than its foot and pushed along x. */
export const slab = (
  x: number,
  y: number,
  z: number,
  l0: number,
  w0: number,
  l1: number,
  w1: number,
  h: number,
  color: ColorRepresentation,
  glow = 0,
  push = 0,
) => {
  const [a, b, c, d] = [l0 / 2, w0 / 2, l1 / 2, w1 / 2]
  return faces(
    [
      [x - a, y - b, z],
      [x + a, y - b, z],
      [x + a, y + b, z],
      [x - a, y + b, z],
      [x + push - c, y - d, z + h],
      [x + push + c, y - d, z + h],
      [x + push + c, y + d, z + h],
      [x + push - c, y + d, z + h],
    ],
    [
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7],
      [4, 5, 6, 7],
      [3, 2, 1, 0],
    ],
    color,
    glow,
  )
}
export const box = (
  x: number,
  y: number,
  z: number,
  l: number,
  w: number,
  h: number,
  color: ColorRepresentation,
  glow = 0,
) => slab(x, y, z, l, w, l, w, h, color, glow)
/** A profile (y, z) pulled along x, each end scaled. */
export const pull = (
  profile: Array<[number, number]>,
  stations: Array<[number, number, number, number]>,
  color: ColorRepresentation,
  glow = 0,
) => {
  const n = profile.length
  const v = stations.flatMap(([x, sy, sz, dz]) =>
    profile.map(([y, z]): [number, number, number] => [x, y * sy, z * sz + dz]),
  )
  const f: Array<Array<number>> = []
  for (let s = 0; s + 1 < stations.length; s++) {
    for (let i = 0; i < n; i++) {
      f.push([s * n + i, (s + 1) * n + i, (s + 1) * n + ((i + 1) % n), s * n + ((i + 1) % n)])
    }
  }
  f.push(
    Array.from({ length: n }, (_, i) => i),
    Array.from({ length: n }, (_, i) => (stations.length - 1) * n + n - 1 - i),
  )
  return faces(v, f, color, glow)
}
const wheel = (x: number, y: number, r: number, w = 0.05) => [
  paint(new CylinderGeometry(r, r, w, 10).translate(x, y, r), RUBBER),
  paint(new CylinderGeometry(r * 0.55, r * 0.55, w + 0.008, 6).translate(x, y, r), '#a8adb0'),
]
const wheels = (l: number, w: number, r = 0.075) =>
  (
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const
  ).flatMap(([a, b]) => wheel(a * l, b * w, r))
/** Paint alphas for lights that go on and off: see `moverMaterial`. */
const [LEFT, RIGHT, BRAKE, BLUE, BLUE2, HEAD] = [-11, -12, -13, -14, -15, -16]
const AMBER = '#8a4210'
const lights = (x: number, y: number, z: number, back: number) => [
  ...[-1, 1].map((s) => box(x, s * y, z, 0.02, 0.075, 0.04, '#fff0cc', HEAD)),
  ...[-1, 1].map((s) => box(back, s * y, z + 0.015, 0.02, 0.075, 0.035, '#d8261a', BRAKE)),
  ...[-1, 1].flatMap((s) => [
    box(x - 0.008, s * (y + 0.047), z + 0.004, 0.026, 0.026, 0.032, AMBER, s > 0 ? LEFT : RIGHT),
    box(back + 0.004, s * (y + 0.047), z + 0.018, 0.026, 0.026, 0.032, AMBER, s > 0 ? LEFT : RIGHT),
  ]),
]

/** A saloon. `extra` rides on the roof. */
const saloon = (color: string, extra: Array<BufferGeometry> = [], hatch = false) =>
  merge([
    slab(0, 0, 0.055, 0.8, 0.34, 0.86, 0.38, 0.06, '#2b2d31'),
    slab(0, 0, 0.1, 0.88, 0.385, 0.85, 0.36, 0.075, color),
    // Bonnet and boot fall away a little.
    slab(0.02, 0, 0.175, 0.83, 0.36, 0.74, 0.33, 0.022, color),
    slab(
      hatch ? -0.1 : -0.045,
      0,
      0.195,
      hatch ? 0.6 : 0.52,
      0.33,
      hatch ? 0.44 : 0.3,
      0.27,
      0.1,
      GLASS,
      0,
      hatch ? -0.03 : -0.02,
    ),
    slab(hatch ? -0.13 : -0.065, 0, 0.293, hatch ? 0.45 : 0.31, 0.275, hatch ? 0.41 : 0.27, 0.25, 0.016, color),
    // Door posts.
    ...[-1, 1].map((s) => slab(-0.06, s * 0.151, 0.195, 0.03, 0.032, 0.03, 0.032, 0.1, color, 0, -0.01)),
    box(0.435, 0, 0.115, 0.012, 0.18, 0.035, '#1b1d20'),
    ...[-1, 1].map((s) => box(0.13, s * 0.2, 0.2, 0.03, 0.03, 0.025, color)),
    ...lights(0.43, 0.135, 0.13, -0.432),
    ...wheels(0.265, 0.17),
    ...extra,
  ])
export const carGeometry = () => saloon(WHITE)
export const hatchGeometry = () => saloon(WHITE, [], true)
export const taxiGeometry = () =>
  saloon('#e8b02a', [
    box(-0.07, 0, 0.308, 0.07, 0.16, 0.045, '#fff0a8', 1.7),
    ...[-1, 1].map((s) => box(-0.05, s * 0.191, 0.135, 0.42, 0.006, 0.02, '#1b1d20')),
  ])
export const vanGeometry = () =>
  merge([
    box(0, 0, 0.055, 1.06, 0.38, 0.05, '#2b2d31'),
    slab(-0.11, 0, 0.1, 0.84, 0.42, 0.82, 0.39, 0.4, WHITE),
    slab(0.42, 0, 0.1, 0.24, 0.41, 0.2, 0.4, 0.12, WHITE, 0, -0.02),
    slab(0.36, 0, 0.22, 0.22, 0.4, 0.08, 0.36, 0.19, GLASS, 0, -0.06),
    slab(0.29, 0, 0.41, 0.08, 0.37, 0.05, 0.35, 0.07, WHITE, 0, -0.02),
    ...[-1, 1].map((s) => box(-0.14, s * 0.207, 0.24, 0.5, 0.008, 0.07, '#dcd6c8')),
    box(-0.525, 0, 0.12, 0.012, 0.01, 0.34, '#4b4e52'),
    ...lights(0.53, 0.14, 0.13, -0.528),
    ...wheels(0.33, 0.18, 0.08),
  ])
/** A van with a stripe, a cross and blue lights. */
export const ambulanceGeometry = () =>
  merge([
    vanGeometry(),
    ...[-1, 1].flatMap((s) => [
      box(-0.1, s * 0.213, 0.2, 0.86, 0.008, 0.055, '#e0641e'),
      box(-0.14, s * 0.214, 0.33, 0.13, 0.008, 0.04, '#c62d24'),
      box(-0.14, s * 0.214, 0.29, 0.04, 0.008, 0.12, '#c62d24'),
    ]),
    box(0.2, 0.09, 0.485, 0.07, 0.12, 0.04, '#2a6bff', BLUE),
    box(0.2, -0.09, 0.485, 0.07, 0.12, 0.04, '#2a6bff', BLUE2),
    box(-0.48, 0.1, 0.5, 0.05, 0.08, 0.03, '#2a6bff', BLUE2),
    box(-0.48, -0.1, 0.5, 0.05, 0.08, 0.03, '#2a6bff', BLUE),
  ])
/** The bin lorry: a cab, a hopper that slopes, and somebody's sofa. */
export const lorryGeometry = () =>
  merge([
    box(0, 0, 0.06, 1.34, 0.36, 0.06, '#2b2d31'),
    slab(0.52, 0, 0.1, 0.34, 0.43, 0.32, 0.41, 0.2, '#e8e2d2'),
    slab(0.53, 0, 0.3, 0.32, 0.4, 0.26, 0.38, 0.15, GLASS, 0, -0.02),
    slab(0.5, 0, 0.45, 0.28, 0.4, 0.26, 0.38, 0.03, '#e8e2d2'),
    slab(-0.12, 0, 0.12, 0.86, 0.43, 0.82, 0.42, 0.44, '#3f7d5a'),
    slab(-0.6, 0, 0.1, 0.18, 0.42, 0.06, 0.4, 0.42, '#356b4c', 0, 0.05),
    ...[-1, 1].map((s) => box(-0.12, s * 0.217, 0.3, 0.6, 0.008, 0.1, '#e8e2d2')),
    box(-0.62, 0, 0.12, 0.08, 0.3, 0.1, '#1b1d20'),
    box(0.42, 0.12, 0.485, 0.05, 0.05, 0.04, '#ffb02e', 2.2),
    box(0.42, -0.12, 0.485, 0.05, 0.05, 0.04, '#ffb02e', 2.2),
    ...lights(0.69, 0.14, 0.13, -0.7),
    ...wheels(0.46, 0.185, 0.095),
    ...[-1, 1].flatMap((s) => wheel(-0.24, s * 0.185, 0.095)),
  ])
/** 1.8 m of bicycle. */
export const bikeGeometry = () =>
  merge([
    ...[-0.11, 0.11].map((x) =>
      paint(new TorusGeometry(0.058, 0.007, 4, 14).rotateX(Math.PI / 2).translate(x, 0, 0.065), RUBBER),
    ),
    slab(0.0, 0, 0.1, 0.16, 0.012, 0.17, 0.012, 0.012, WHITE, 0, 0.0),
    slab(-0.055, 0, 0.065, 0.1, 0.01, 0.02, 0.01, 0.05, WHITE, 0, 0.03),
    slab(-0.02, 0, 0.06, 0.05, 0.012, 0.02, 0.012, 0.05, WHITE, 0, -0.03),
    slab(0.1, 0, 0.065, 0.014, 0.014, 0.014, 0.014, 0.105, WHITE, 0, -0.025),
    box(0.078, 0, 0.168, 0.014, 0.1, 0.01, '#23262b'),
    box(-0.045, 0, 0.145, 0.05, 0.028, 0.012, '#23262b'),
    box(-0.043, 0, 0.11, 0.012, 0.012, 0.04, STEEL),
    box(0.115, 0, 0.13, 0.016, 0.02, 0.018, '#fff4d0', HEAD),
    box(-0.1, 0, 0.13, 0.012, 0.02, 0.018, '#d8261a', BRAKE),
  ])
export const busGeometry = () => {
  // The line's own colour.
  const red = WHITE
  const deck = (z: number) => [
    box(0, 0, z, 1.86, 0.425, 0.13, GLASS, CABIN),
    ...[-0.62, -0.31, 0, 0.31, 0.62].map((x) => box(x, 0, z, 0.03, 0.436, 0.13, red)),
  ]
  return merge([
    box(0, 0, 0.05, 1.84, 0.4, 0.05, '#2b2d31'),
    slab(0, 0, 0.09, 1.9, 0.435, 1.92, 0.44, 0.13, red),
    ...deck(0.22),
    box(0, 0, 0.35, 1.92, 0.44, 0.08, red),
    box(0, 0, 0.375, 1.925, 0.444, 0.02, '#e9dfc8'),
    ...deck(0.43),
    slab(0, 0, 0.56, 1.92, 0.44, 1.8, 0.37, 0.05, red),
    box(0.955, 0, 0.36, 0.012, 0.26, 0.055, '#ffcf6a', 1.5),
    ...lights(0.96, 0.16, 0.12, -0.958),
    ...wheels(0.62, 0.195, 0.09),
  ])
}

const wagonShape: Array<[number, number]> = [
  [-0.22, 0.1],
  [0.22, 0.1],
  [0.25, 0.18],
  [0.25, 0.46],
  [0.2, 0.56],
  [0.1, 0.6],
  [-0.1, 0.6],
  [-0.2, 0.56],
  [-0.25, 0.46],
  [-0.25, 0.18],
]
/** One carriage, 1.75 long. The livery is the instance's colour. */
export const wagonGeometry = () =>
  merge([
    pull(
      wagonShape,
      [
        [-0.88, 1, 1, 0],
        [0.88, 1, 1, 0],
      ],
      WHITE,
    ),
    ...[-1, 1].flatMap((s) => [
      ...[-0.6, -0.3, 0, 0.3, 0.6].map((x) => box(x, s * 0.249, 0.32, 0.22, 0.012, 0.13, GLASS, CABIN)),
      ...[-0.45, 0.45].map((x) => box(x, s * 0.25, 0.16, 0.05, 0.012, 0.3, '#d8d2c4')),
      box(0, s * 0.25, 0.235, 1.74, 0.01, 0.03, '#e9e3d5'),
    ]),
    box(0, 0, 0.59, 1.2, 0.2, 0.045, STEEL),
    box(0.94, 0, 0.18, 0.14, 0.3, 0.34, '#24262a'),
    ...[-0.55, 0.55].flatMap((x) => [
      box(x, 0, 0.03, 0.42, 0.34, 0.08, '#24262a'),
      ...[-0.12, 0.12].flatMap((o) => [-1, 1].flatMap((s) => wheel(x + o, s * 0.17, 0.055, 0.03).slice(0, 1))),
    ]),
  ])
/** The streamlined front of a train. */
export const noseGeometry = () =>
  merge([
    pull(
      wagonShape,
      [
        [-0.1, 1, 1, 0],
        [0.12, 0.98, 0.98, 0.002],
        [0.3, 0.88, 0.8, 0.02],
        [0.42, 0.66, 0.52, 0.04],
        [0.48, 0.4, 0.3, 0.06],
      ],
      '#e6e0d2',
    ),
    pull(
      [
        [-0.18, 0.4],
        [0.18, 0.4],
        [0.14, 0.56],
        [-0.14, 0.56],
      ],
      [
        [0.1, 1, 1, 0.012],
        [0.31, 0.9, 0.8, 0.045],
      ],
      GLASS,
    ),
    ...[-1, 1].map((s) => box(0.44, s * 0.1, 0.17, 0.03, 0.06, 0.035, '#fff4d6', 1.9)),
  ])
/** A little working boat: hull in the instance's colour, wheelhouse, mast, funnel. */
export const boatGeometry = () => {
  const ribs: Array<[number, number, number, number]> = [
    [-0.82, 0.21, 0.27, -0.03],
    [-0.6, 0.27, 0.25, -0.06],
    [-0.1, 0.29, 0.24, -0.06],
    [0.35, 0.26, 0.26, -0.06],
    [0.72, 0.14, 0.31, -0.04],
    [1, 0.012, 0.37, 0.06],
  ]
  const v: Array<[number, number, number]> = ribs.flatMap(([x, w, top, low]): Array<[number, number, number]> => [
    [x, -w, top],
    [x, -w * 0.72, low],
    [x, w * 0.72, low],
    [x, w, top],
  ])
  const f: Array<Array<number>> = [[0, 3, 2, 1]]
  for (let r = 0; r + 1 < ribs.length; r++) {
    for (let i = 0; i < 3; i++) {
      f.push([r * 4 + i, r * 4 + i + 1, (r + 1) * 4 + i + 1, (r + 1) * 4 + i])
    }
  }
  const deck = ribs.map(([x, w, top]): [number, number, number, number] => [x, w * 0.9, top - 0.035, 0])
  const dv: Array<[number, number, number]> = deck.flatMap(([x, w, z]): Array<[number, number, number]> => [
    [x, -w, z],
    [x, w, z],
  ])
  return merge([
    faces(v, f, WHITE),
    faces(
      v.map(([x, y, z]) => [x * 1.004, y * 1.03, z]),
      ribs.slice(0, -1).flatMap((_, r) => [
        [r * 4, r * 4 + 4, r * 4 + 4, r * 4],
        [r * 4 + 3, r * 4 + 3, r * 4 + 7, r * 4 + 7],
      ]),
      '#efe8d8',
    ),
    faces(
      dv,
      ribs.slice(0, -1).map((_, r) => [r * 2, r * 2 + 2, r * 2 + 3, r * 2 + 1]),
      '#b08d62',
    ),
    ...[-1, 1].map((s) => slab(-0.05, s * 0.285, 0.235, 0.9, 0.02, 0.9, 0.02, 0.025, '#efe8d8')),
    slab(-0.36, 0, 0.21, 0.56, 0.36, 0.54, 0.34, 0.13, '#f0eadc'),
    box(-0.36, 0, 0.34, 0.53, 0.33, 0.1, GLASS, CABIN),
    ...[-0.6, -0.44, -0.28, -0.12].map((x) => box(x, 0, 0.34, 0.02, 0.34, 0.1, '#f0eadc')),
    slab(-0.36, 0, 0.44, 0.62, 0.4, 0.56, 0.34, 0.03, '#b5503a'),
    paint(new CylinderGeometry(0.05, 0.055, 0.2, 8).rotateX(Math.PI / 2).translate(-0.52, 0, 0.56), '#2f3338'),
    paint(new CylinderGeometry(0.053, 0.053, 0.05, 8).rotateX(Math.PI / 2).translate(-0.52, 0, 0.6), '#d9d2c3'),
    paint(new CylinderGeometry(0.012, 0.018, 0.8, 5).rotateX(Math.PI / 2).translate(0.22, 0, 0.62), '#8a7050'),
    slab(0.36, 0, 0.72, 0.3, 0.012, 0.3, 0.012, 0.012, '#8a7050'),
    box(0.22, 0, 1.02, 0.05, 0.05, 0.05, '#fff0c8', 1.9),
    box(0.5, 0, 0.24, 0.16, 0.14, 0.07, '#8d6a45'),
    box(0.99, 0, 0.36, 0.03, 0.03, 0.04, '#6be08a', 1.6),
  ])
}

/** Somebody. Legs and arms are marked so they swing (paint alpha -1 to -4). About 0.36 tall. */
export const personGeometry = () => merge([standing(WHITE)])
/** A dog with a person's leg length, to be drawn at a third of the size: its legs swing the same way. */
export const dogGeometry = () =>
  merge([
    ...(
      [
        [0.13, 0.04, -1],
        [0.13, -0.04, -2],
        [-0.13, 0.04, -2],
        [-0.13, -0.04, -1],
      ] as const
    ).map(([x, y, w]) =>
      paint(new CylinderGeometry(0.026, 0.02, 0.16, 5).rotateX(Math.PI / 2).translate(x, y, 0.08), WHITE, w),
    ),
    slab(0, 0, 0.14, 0.36, 0.11, 0.38, 0.13, 0.13, WHITE),
    slab(0.2, 0, 0.2, 0.1, 0.09, 0.12, 0.09, 0.14, WHITE, 0, 0.03),
    slab(0.28, 0, 0.28, 0.15, 0.1, 0.13, 0.1, 0.11, WHITE),
    box(0.37, 0, 0.29, 0.07, 0.06, 0.05, '#3a2c22'),
    ...[-1, 1].map((s) => slab(0.25, s * 0.045, 0.38, 0.05, 0.03, 0.02, 0.02, 0.06, '#5a4030')),
    slab(-0.21, 0, 0.23, 0.05, 0.03, 0.03, 0.02, 0.14, WHITE, 0, -0.05),
  ])
/** Up against the rain. The hand that holds it is at 0.2. */
export const brollyGeometry = () => {
  const g = new BufferGeometry()
  const [r, top, rim] = [0.17, 0.5, 0.435]
  const p = Array.from(
    { length: 8 },
    (_, i) => [Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r] as const,
  )
  g.setAttribute(
    'position',
    new BufferAttribute(
      new Float32Array(
        p.flatMap(([x, y], i) => {
          const [u, v] = p[(i + 1) % 8]!
          return [
            x * 0.6,
            y * 0.6,
            0.485,
            u * 0.6,
            v * 0.6,
            0.485,
            0,
            0,
            top,
            x,
            y,
            rim,
            u,
            v,
            rim,
            u * 0.6,
            v * 0.6,
            0.485,
            x,
            y,
            rim,
            u * 0.6,
            v * 0.6,
            0.485,
            x * 0.6,
            y * 0.6,
            0.485,
          ]
        }),
      ),
      3,
    ),
  )
  g.computeVertexNormals()
  return merge([paint(g, WHITE), box(0, 0, 0.2, 0.01, 0.01, 0.29, '#2b2e35')])
}
/** An airliner, 3.9 across. The tail takes the airline's colour (paint it over white). */
export const planeGeometry = () => {
  const skin = '#ece9e1'
  const wing = (
    x: number,
    y0: number,
    y1: number,
    c0: number,
    c1: number,
    sweep: number,
    z0: number,
    z1: number,
    t: number,
    s: number,
  ) =>
    faces(
      [
        [x, s * y0, z0],
        [x + c0, s * y0, z0],
        [x - sweep + c1, s * y1, z1],
        [x - sweep, s * y1, z1],
        [x, s * y0, z0 + t],
        [x + c0, s * y0, z0 + t],
        [x - sweep + c1, s * y1, z1 + t * 0.4],
        [x - sweep, s * y1, z1 + t * 0.4],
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
      '#d5d9da',
    )
  return merge([
    paint(
      new LatheGeometry(
        [
          [0, -2.25],
          [0.06, -2.2],
          [0.16, -1.7],
          [0.25, -1.15],
          [0.27, -0.8],
          [0.27, 1.05],
          [0.24, 1.32],
          [0.16, 1.55],
          [0.07, 1.66],
          [0, 1.69],
        ].map(([r, y]) => new Vector2(r, y)),
        16,
      )
        .rotateZ(-Math.PI / 2)
        .translate(0, 0, 0),
      skin,
    ),
    ...[-1, 1].flatMap((s) => [
      wing(-0.25, 0.18, 1.95, 0.75, 0.24, 0.55, -0.16, -0.02, 0.07, s),
      wing(-1.98, 0.08, 0.72, 0.4, 0.17, 0.26, 0.12, 0.16, 0.04, s),
      paint(
        new CylinderGeometry(0.115, 0.09, 0.42, 12).rotateZ(-Math.PI / 2).translate(0.3, s * 0.78, -0.24),
        '#c4c9cb',
      ),
      paint(
        new CylinderGeometry(0.09, 0.09, 0.425, 12).rotateZ(-Math.PI / 2).translate(0.303, s * 0.78, -0.24),
        '#24272b',
      ),
      box(0.1, s * 0.253, 0.05, 1.9, 0.03, 0.055, GLASS, CABIN),
      box(0.05, s * 0.255, -0.03, 2.2, 0.03, 0.03, WHITE),
      box(-0.75, s * 1.95, -0.02, 0.1, 0.03, 0.04, s > 0 ? '#38ff6a' : '#ff3b30', 1.9),
    ]),
    faces(
      [
        [-2.12, -0.03, 0.12],
        [-1.55, -0.03, 0.2],
        [-2, -0.012, 0.86],
        [-2.28, -0.012, 0.86],
        [-2.12, 0.03, 0.12],
        [-1.55, 0.03, 0.2],
        [-2, 0.012, 0.86],
        [-2.28, 0.012, 0.86],
      ],
      [
        [0, 1, 2, 3],
        [7, 6, 5, 4],
        [5, 6, 2, 1],
        [6, 7, 3, 2],
        [7, 4, 0, 3],
      ],
      WHITE,
    ),
    slab(1.42, 0, 0.09, 0.22, 0.3, 0.1, 0.2, 0.09, GLASS, 0, -0.06),
    box(1.5, 0, -0.17, 0.05, 0.12, 0.05, '#fff4d6', 1.9),
    ...(
      [
        [1.1, 0],
        [-0.2, 0.3],
        [-0.2, -0.3],
      ] as const
    ).flatMap(([x, y]) => [
      box(x, y, -0.4, 0.045, 0.045, 0.2, STEEL),
      ...(y !== 0 ? [-0.045, 0.045] : [0]).flatMap((v) =>
        wheel(x, y + v, 0.07, 0.05).map((g) => g.translate(0, 0, -GEAR.down)),
      ),
    ]),
  ])
}

/** The part of a tower crane that turns, mast top at the origin, hook under x = 3. */
export const jibGeometry = () => {
  const y = '#c79a3c'
  const parts = [
    box(2.05, -0.07, 0, 5, 0.03, 0.03, y),
    box(2.05, 0.07, 0, 5, 0.03, 0.03, y),
    box(2, 0, 0.24, 4.8, 0.03, 0.03, y),
    box(-1.1, 0, 0, 1.7, 0.18, 0.05, y),
    box(-1.72, 0, -0.33, 0.42, 0.3, 0.36, '#9d9a92'),
    box(0, 0, -0.08, 0.34, 0.34, 0.1, '#5a5e63'),
    box(0.24, -0.16, -0.02, 0.24, 0.2, 0.24, '#ece6d8'),
    box(0.345, -0.16, 0.06, 0.05, 0.17, 0.13, GLASS, CABIN),
    slab(0, 0, 0, 0.12, 0.12, 0.04, 0.04, 1.05, y),
    box(4.5, 0, 0.27, 0.07, 0.07, 0.07, '#ff3b30', 1.99),
    box(3, 0, -0.05, 0.2, 0.18, 0.05, '#5a5e63'),
    box(3, 0, -2.2, 0.012, 0.012, 2.2, '#3a3d44'),
    box(3, 0, -2.4, 0.7, 0.24, 0.14, '#a5673f'),
  ]
  const bar = (a: [number, number, number], b: [number, number, number], t: number) => {
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
    const l = Math.hypot(b[0] - a[0], b[2] - a[2])
    return paint(
      new CylinderGeometry(t, t, l, 4)
        .rotateZ(-Math.PI / 2)
        .rotateY(-Math.atan2(b[2] - a[2], b[0] - a[0]))
        .translate(m[0]!, m[1]!, m[2]!),
      y,
    )
  }
  for (let i = 0; i < 16; i++) {
    parts.push(
      bar([i * 0.3 - 0.3, (i % 2 !== 0 ? 1 : -1) * 0.05, 0.015], [i * 0.3, 0, 0.25], 0.011),
      bar([i * 0.3, 0, 0.25], [i * 0.3 + 0.3, (i % 2 !== 0 ? 1 : -1) * 0.05, 0.015], 0.011),
    )
  }
  // Stays from the peak.
  parts.push(bar([0, 0, 1.03], [3.4, 0, 0.26], 0.01), bar([0, 0, 1.03], [-1.8, 0, 0.05], 0.01))
  return merge(parts)
}

/** A gondola of the big wheel, hanging from the origin. */
export const gondolaGeometry = () =>
  merge([
    slab(0, 0, -0.66, 0.44, 0.44, 0.6, 0.6, 0.12, WHITE),
    box(0, 0, -0.54, 0.6, 0.6, 0.07, WHITE),
    box(0, 0, -0.47, 0.54, 0.54, 0.2, GLASS, CABIN),
    ...(
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const
    ).map(([x, y]) => box(x * 0.27, y * 0.27, -0.47, 0.03, 0.03, 0.2, WHITE)),
    slab(0, 0, -0.27, 0.66, 0.66, 0.36, 0.36, 0.1, WHITE),
    box(0, 0, -0.17, 0.05, 0.05, 0.17, STEEL),
    box(0, 0, -0.03, 0.06, 0.8, 0.05, STEEL),
  ])
/** The rim of the big wheel: a ring that catches the light. */
export const ringGeometry = (r: number, t: number, y: number, color: string) =>
  paint(new TorusGeometry(r, t, 6, 64).rotateX(Math.PI / 2).translate(0, y, 0), color)

/** Cars and carriages from a distance: a body, dark windows, lights. */
export const farCar = (color = WHITE) =>
  merge([
    slab(0, 0, 0.03, 0.88, 0.38, 0.84, 0.35, 0.16, color),
    slab(-0.05, 0, 0.19, 0.54, 0.33, 0.34, 0.27, 0.11, GLASS),
    box(0.43, 0, 0.12, 0.02, 0.3, 0.04, '#fff0cc', HEAD),
    box(-0.43, 0, 0.13, 0.02, 0.3, 0.035, '#d8261a', BRAKE),
  ])
export const farVan = () =>
  merge([
    slab(-0.02, 0, 0.04, 1.06, 0.41, 0.98, 0.39, 0.44, WHITE),
    box(0.525, 0, 0.12, 0.02, 0.32, 0.04, '#fff0cc', HEAD),
    box(-0.53, 0, 0.13, 0.02, 0.32, 0.035, '#d8261a', BRAKE),
  ])
export const farLorry = () =>
  merge([
    slab(0.52, 0, 0.05, 0.34, 0.43, 0.3, 0.4, 0.42, '#e8e2d2'),
    slab(-0.17, 0, 0.05, 0.98, 0.43, 0.88, 0.42, 0.51, '#3f7d5a'),
    box(0.695, 0, 0.12, 0.02, 0.32, 0.04, '#fff0cc', HEAD),
    box(-0.69, 0, 0.13, 0.02, 0.32, 0.035, '#d8261a', BRAKE),
  ])
export const farBus = () =>
  merge([
    box(0, 0, 0.05, 1.92, 0.44, 0.17, WHITE),
    box(0, 0, 0.22, 1.9, 0.43, 0.13, GLASS, CABIN),
    box(0, 0, 0.35, 1.92, 0.44, 0.08, WHITE),
    box(0, 0, 0.43, 1.9, 0.43, 0.13, GLASS, CABIN),
    box(0, 0, 0.56, 1.88, 0.42, 0.05, WHITE),
  ])
export const farWagon = () =>
  merge([
    box(0, 0, 0.08, 1.76, 0.5, 0.22, WHITE),
    box(0, 0, 0.3, 1.74, 0.49, 0.16, GLASS, CABIN),
    box(0, 0, 0.46, 1.76, 0.46, 0.12, WHITE),
  ])

/** A round bar from one place to another. */
export const bar = (
  a: [number, number, number],
  b: [number, number, number],
  r0: number,
  r1: number,
  color: string,
  code = 0,
  sides = 6,
) => {
  const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const l = d.length()
  return paint(
    new CylinderGeometry(r1, r0, l, sides)
      .rotateX(Math.PI / 2)
      .translate(0, 0, l / 2)
      .applyQuaternion(new Quaternion().setFromUnitVectors(Z, d.divideScalar(l)))
      .translate(...a),
    color,
    code,
  )
}
