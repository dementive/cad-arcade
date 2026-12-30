/** The hulls of everything that floats or swims, built from boxes and paint: rowing boats, dinghies, a paddle steamer, swans, fish, a serpent and a whale. */
import { sitting } from '../people/still'
import { type BufferGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, TorusGeometry } from 'three'
import { crew } from '../biomes/kits/rolling'
import { paint } from './kit'
import { bar, box, faces, merge, slab } from './models'
import { hinged, lump } from '../world/wildlife'
import { TAU } from '../sim/geom'
const WHITE = '#ffffff'

/** An open boat: ribs along x, each half as wide as its second number. White where it takes a color. */
const hull = (
  ribs: Array<[x: number, half: number, top: number, low: number]>,
  inside: string,
  floor: number,
  trim: string,
) => {
  const v = ribs.flatMap(([x, w, top, low]): Array<[number, number, number]> => [
    [x, -w, top],
    [x, -w * 0.62, low],
    [x, w * 0.62, low],
    [x, w, top],
  ])
  const side: Array<Array<number>> = [[0, 3, 2, 1]]
  const inner: Array<Array<number>> = [[1, 2, 3, 0]]
  for (let r = 0; r + 1 < ribs.length; r++) {
    for (let i = 0; i < 3; i++) {
      side.push([r * 4 + i, r * 4 + i + 1, (r + 1) * 4 + i + 1, (r + 1) * 4 + i])
      inner.push([r * 4 + i, (r + 1) * 4 + i, (r + 1) * 4 + i + 1, r * 4 + i + 1])
    }
  }
  const rim = [-1, 1].flatMap((s) =>
    ribs
      .slice(1)
      .map(([x, w, top], i) =>
        bar([ribs[i]![0], s * ribs[i]![1], ribs[i]![2]], [x, s * w, top], 0.012, 0.012, trim, 0, 4),
      ),
  )
  return [
    faces(v, side, WHITE),
    faces(
      v.map(([x, y, z]) => [x * 0.97, y * 0.9, Math.max(z, floor)]),
      inner,
      inside,
    ),
    ...rim,
  ]
}
/** Somebody sitting down, looking along x. */
const sitter = (x: number, y: number, z: number, shirt: string, hat = '') =>
  !crew.aboard
    ? []
    : [
        sitting(x, y, z, shirt),
        ...(hat
          ? [
              paint(
                new CylinderGeometry(0.066, 0.07, 0.01, 14).rotateX(Math.PI / 2).translate(x - 0.004, y, z + 0.208),
                hat,
              ),
              paint(
                new CylinderGeometry(0.026, 0.034, 0.034, 12).rotateX(Math.PI / 2).translate(x - 0.004, y, z + 0.226),
                hat,
              ),
            ]
          : []),
      ]
const SKIFF: Array<[number, number, number, number]> = [
  [-0.36, 0.11, 0.13, -0.02],
  [-0.2, 0.15, 0.12, -0.04],
  [0.05, 0.16, 0.12, -0.04],
  [0.26, 0.1, 0.14, -0.03],
  [0.4, 0.012, 0.18, 0.05],
]
export const rowing = () =>
  merge([
    ...[
      ...hull(SKIFF, '#a8794c', 0.02, '#e9dcc0'),
      box(-0.02, 0, 0.07, 0.07, 0.24, 0.015, '#c99c66'),
      box(-0.25, 0, 0.07, 0.08, 0.2, 0.015, '#c99c66'),
      // The rower looks back, whoever steers looks ahead.
      sitting(0, 0, 0.085, '#d8523c', { rows: true }).rotateZ(Math.PI),
      ...sitter(-0.26, 0, 0.085, '#f0e4c8', '#e6cf8f'),
    ].map((g) => hinged(g)),
    ...[-1, 1]
      .flatMap((s) => [
        bar([-0.05, s * 0.05, 0.17], [-0.03, s * 0.42, 0.05], 0.008, 0.008, '#d9b27c', -7, 4),
        slab(-0.03, s * 0.46, 0.028, 0.055, 0.11, 0.05, 0.11, 0.012, '#d9b27c', -7),
      ])
      .map((g) => hinged(g, -0.04, 0.155)),
  ])
export const punt = () =>
  merge([
    ...hull(SKIFF, '#8a6238', 0.02, '#d9c8a4'),
    box(-0.16, 0, 0.07, 0.08, 0.23, 0.015, '#c99c66'),
    ...sitter(-0.16, 0, 0.085, '#6b8a4a', '#e6cf8f'),
    bar([-0.08, 0.03, 0.17], [0.46, 0.1, 0.5], 0.006, 0.003, '#5a4028', 0, 4),
    bar([0.46, 0.1, 0.5], [0.6, 0.12, -0.02], 0.002, 0.002, '#e9e9e4', 0, 3),
    paint(new IcosahedronGeometry(0.018, 0).translate(0.6, 0.12, 0.005), '#e2402e'),
    box(0.12, 0, 0.02, 0.1, 0.13, 0.08, '#5b86b0'),
  ])
/** A dinghy with the wind on its side. */
export const dinghy = () => {
  const sail = (v: Array<[number, number, number]>, color: string) => [
    faces(v, [[0, 1, 2]], color),
    faces(v, [[2, 1, 0]], color),
  ]
  return merge([
    ...hull(
      [
        [-0.5, 0.15, 0.14, 0],
        [-0.3, 0.19, 0.13, -0.04],
        [0.05, 0.2, 0.13, -0.05],
        [0.36, 0.11, 0.16, -0.03],
        [0.56, 0.012, 0.2, 0.06],
      ],
      '#c49a66',
      0.05,
      '#f4efe2',
    ),
    bar([0.12, 0, 0.02], [0.12, 0, 1.32], 0.014, 0.008, '#d9c8a4', 0, 5),
    bar([0.12, 0, 0.27], [-0.46, 0.13, 0.29], 0.01, 0.008, '#d9c8a4', 0, 5),
    ...sail(
      [
        [0.105, 0, 0.3],
        [-0.45, 0.13, 0.31],
        [0.11, 0, 1.28],
      ],
      '#fbf8ef',
    ),
    ...sail(
      [
        [0.55, 0, 0.22],
        [0.15, 0.05, 0.26],
        [0.13, 0, 1.12],
      ],
      '#fbf8ef',
    ),
    // One broad stripe in the color of the hull.
    faces(
      [
        [0.106, 0.004, 0.62],
        [-0.3, 0.1, 0.62],
        [-0.22, 0.08, 0.76],
        [0.107, 0.004, 0.76],
      ],
      [
        [0, 1, 2, 3],
        [3, 2, 1, 0],
      ],
      WHITE,
    ),
    ...sitter(-0.24, -0.06, 0.09, '#e0a030'),
  ])
}
export const swanBoat = () =>
  merge([
    lump(0, 0, 0.09, 0.78, 0.44, 0.32, '#fbfaf5'),
    lump(-0.36, 0, 0.2, 0.24, 0.2, 0.16, '#fbfaf5', 0, -0.6),
    ...[-1, 1].map((s) => lump(-0.06, s * 0.2, 0.2, 0.5, 0.09, 0.2, '#ffffff', 0, -0.2)),
    box(0, 0, 0.18, 0.34, 0.3, 0.06, '#c98a9a'),
    ...sitter(-0.02, 0.075, 0.22, '#3f7d9a'),
    ...sitter(-0.02, -0.075, 0.22, '#d8523c'),
    bar([0.3, 0, 0.14], [0.42, 0, 0.32], 0.06, 0.045, '#fbfaf5'),
    bar([0.42, 0, 0.32], [0.36, 0, 0.52], 0.045, 0.038, '#fbfaf5'),
    bar([0.36, 0, 0.52], [0.42, 0, 0.6], 0.038, 0.036, '#fbfaf5'),
    lump(0.45, 0, 0.61, 0.15, 0.09, 0.09, '#fbfaf5'),
    bar([0.5, 0, 0.6], [0.6, 0, 0.56], 0.028, 0.012, '#e0702a', 0, 5),
    ...[-1, 1].map((s) => lump(0.48, s * 0.04, 0.635, 0.02, 0.012, 0.02, '#1c1a18', 0, 0, 0)),
  ])
/** A paddle steamer: two decks, two wheels, one funnel. */
export const steamer = () => {
  const ribs: Array<[number, number, number, number]> = [
    [-1.1, 0.2, 0.22, 0.02],
    [-0.8, 0.3, 0.2, -0.05],
    [0.5, 0.3, 0.2, -0.05],
    [0.9, 0.16, 0.24, -0.03],
    [1.16, 0.012, 0.3, 0.06],
  ]
  const deck = ribs.flatMap(([x, w, top]): Array<[number, number, number]> => [
    [x, -w * 0.96, top - 0.02],
    [x, w * 0.96, top - 0.02],
  ])
  const windows = (x0: number, x1: number, z: number, y: number) =>
    Array.from({ length: Math.round((x1 - x0) / 0.14) }, (_, i) =>
      box(x0 + 0.07 + i * 0.14, 0, z, 0.07, y, 0.08, '#8fb4c4', 0.5),
    )
  return merge([
    ...hull(ribs, '#e9dcc0', 0.1, '#c9402e'),
    faces(
      deck,
      ribs.slice(1).map((_, r) => [r * 2, r * 2 + 2, r * 2 + 3, r * 2 + 1]),
      '#c49a66',
    ),
    box(-0.1, 0, 0.18, 1.36, 0.42, 0.16, '#f7f3e8'),
    ...windows(-0.76, 0.56, 0.22, 0.424),
    box(-0.1, 0, 0.34, 1.56, 0.56, 0.025, '#e6dcc6'),
    box(-0.14, 0, 0.365, 1, 0.34, 0.14, '#f7f3e8'),
    ...windows(-0.62, 0.34, 0.4, 0.344),
    box(-0.14, 0, 0.505, 1.16, 0.44, 0.022, '#c9402e'),
    box(0.2, 0, 0.527, 0.2, 0.22, 0.12, '#f7f3e8'),
    box(0.31, 0, 0.55, 0.01, 0.18, 0.06, '#8fb4c4', 0.5),
    box(0.2, 0, 0.647, 0.26, 0.28, 0.018, '#c9402e'),
    paint(new CylinderGeometry(0.055, 0.06, 0.34, 10).rotateX(Math.PI / 2).translate(-0.2, 0, 0.69), '#22262b'),
    paint(new CylinderGeometry(0.061, 0.061, 0.07, 10).rotateX(Math.PI / 2).translate(-0.2, 0, 0.77), '#e8b23a'),
    ...[-1, 1].flatMap((s) => [
      paint(
        new CylinderGeometry(0.25, 0.25, 0.1, 16, 1, false, 0, Math.PI)
          .rotateZ(0)
          .rotateY(Math.PI / 2)
          .translate(-0.12, s * 0.35, 0.12),
        '#c9402e',
      ),
      paint(new CylinderGeometry(0.2, 0.2, 0.09, 8).translate(-0.12, s * 0.352, 0.1), '#8a3a2c'),
    ]),
    ...Array.from({ length: 11 }, (_, i) =>
      [-1, 1].map((s) => box(-0.84 + i * 0.148, s * 0.27, 0.365, 0.012, 0.012, 0.075, '#f7f3e8')),
    ).flat(),
    ...[-1, 1].map((s) => box(-0.1, s * 0.27, 0.44, 1.5, 0.012, 0.012, '#f7f3e8')),
    bar([0.86, 0, 0.2], [0.86, 0, 0.62], 0.01, 0.006, '#8a7050', 0, 4),
    box(0.86, 0, 0.6, 0.04, 0.04, 0.04, '#fff0c8', 1.9),
  ])
}
/** Whoever is in it is one of the people: see `bathers`. */
export const floater = () =>
  merge([
    paint(new TorusGeometry(0.115, 0.042, 12, 28).translate(0, 0, 0.025), WHITE),
    ...[0, 1, 2, 3].map((i) =>
      paint(new TorusGeometry(0.115, 0.0432, 12, 6, 0.5).rotateZ(i * 1.571).translate(0, 0, 0.025), '#fbf8ef'),
    ),
  ])
export const fish = () =>
  merge([
    lump(0, 0, 0, 0.24, 0.05, 0.08, '#c9d4d8'),
    lump(0.01, 0, 0.018, 0.2, 0.044, 0.05, '#5f8a8a'),
    faces(
      [
        [-0.1, 0, 0],
        [-0.18, 0, 0.055],
        [-0.155, 0, 0],
        [-0.18, 0, -0.055],
      ],
      [
        [0, 1, 2],
        [2, 1, 0],
        [0, 2, 3],
        [3, 2, 0],
      ],
      '#e07a4a',
    ),
    faces(
      [
        [0.03, 0, 0.035],
        [-0.05, 0, 0.075],
        [-0.05, 0, 0.03],
      ],
      [
        [0, 1, 2],
        [2, 1, 0],
      ],
      '#e07a4a',
    ),
  ])
/** One pitch of the serpent: round, with a sharp ridge. */
export const coil = () =>
  merge([
    paint(new CylinderGeometry(0.15, 0.15, 0.2, 12).rotateZ(Math.PI / 2), '#4f9a72'),
    paint(new CylinderGeometry(0.15, 0.205, 0.07, 12, 1, true).rotateZ(Math.PI / 2).translate(-0.035, 0, 0), '#3b7f5f'),
    paint(new CylinderGeometry(0.205, 0.15, 0.07, 12, 1, true).rotateZ(Math.PI / 2).translate(0.035, 0, 0), '#6cb88a'),
    paint(new ConeGeometry(0.05, 0.13, 4).rotateX(Math.PI / 2).translate(0, 0, 0.24), '#e8a33c'),
  ])
export const serpentHead = () =>
  merge([
    lump(0.1, 0, 0.02, 0.44, 0.32, 0.28, '#5aa87c'),
    lump(0.33, 0, -0.03, 0.3, 0.26, 0.16, '#66b688'),
    lump(0.27, 0, -0.1, 0.34, 0.2, 0.09, '#d9e0a8'),
    ...[-1, 1].flatMap((s) => [
      lump(0.18, s * 0.1, 0.14, 0.12, 0.09, 0.12, '#f7f3e2', 0, 0, 2),
      lump(0.23, s * 0.115, 0.15, 0.05, 0.05, 0.07, '#17130f'),
      lump(0.46, s * 0.06, 0.03, 0.05, 0.04, 0.03, '#2f6248'),
      paint(
        new ConeGeometry(0.05, 0.24, 5)
          .rotateX(Math.PI / 2)
          .rotateY(-0.7)
          .translate(-0.06, s * 0.12, 0.2),
        '#e8a33c',
      ),
    ]),
  ])
export const whale = () => {
  const ribs: Array<[number, number, number]> = [
    [1.25, 0.16, 0.02],
    [1.1, 0.34, 0.02],
    [0.7, 0.44, 0],
    [0.1, 0.46, 0],
    [-0.5, 0.34, 0],
    [-1, 0.17, 0.03],
    [-1.35, 0.07, 0.05],
  ]
  const parts: Array<BufferGeometry> = []
  for (let i = 0; i + 1 < ribs.length; i++) {
    const [[x0, r0, z0], [x1, r1, z1]] = [ribs[i]!, ribs[i + 1]!]
    const n = 14
    const v = (
      [
        [x0, r0, z0],
        [x1, r1, z1],
      ] as const
    ).flatMap(([x, r, z]) =>
      Array.from({ length: n }, (_, k): [number, number, number] => [
        x,
        Math.cos((k / n) * TAU) * r,
        z + Math.sin((k / n) * TAU) * r * 0.9,
      ]),
    )
    for (let k = 0; k < n; k++) {
      parts.push(
        faces(
          v,
          [[k, (k + 1) % n, n + ((k + 1) % n), n + k]].map((q) => q.reverse()),
          Math.sin(((k + 0.5) / n) * TAU) < -0.25 ? '#dfe6e8' : '#4d6b80',
        ),
      )
    }
  }
  return merge([
    ...parts,
    lump(1.24, 0, 0.02, 0.2, 0.32, 0.29, '#4d6b80'),
    lump(-0.45, 0, 0.32, 0.3, 0.04, 0.2, '#41596b', 0, -0.4),
    ...[-1, 1].flatMap((s) => [
      lump(0.45, s * 0.55, -0.16, 0.26, 0.5, 0.06, '#41596b'),
      lump(-1.5, s * 0.22, 0.06, 0.3, 0.46, 0.05, '#41596b'),
      lump(1, s * 0.33, 0.04, 0.05, 0.04, 0.05, '#17130f'),
    ]),
  ])
}
