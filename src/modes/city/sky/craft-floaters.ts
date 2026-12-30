/* Things lighter than air: balloons, airships and what hangs under them. */
import { ConeGeometry, CylinderGeometry, LatheGeometry, SphereGeometry, TorusGeometry, Vector2 } from 'three'
import { paint } from '../render/kit'
import { box, faces, merge, slab } from '../render/models'
import type { Geo, Model, P3 } from './craft-parts'
import { GLASS, RED, STEEL, ball, both, crew, fin, prop, rod, tube, wing } from './craft-parts'

// ---------------------------------------------------------------- lighter than air

const gores = (profile: Array<[number, number]>, colors: Array<string>, n = 12) =>
  Array.from({ length: n }, (_, k) =>
    paint(
      new LatheGeometry(
        profile.map(([r, z]) => new Vector2(r, z)),
        2,
        (k / n) * 6.2832,
        6.2832 / n,
      ).rotateX(Math.PI / 2),
      colors[k % colors.length]!,
      0.36,
    ),
  )
const basket = (z = -3.5) => [
  box(0, 0, z, 0.62, 0.62, 0.48, '#8a6544'),
  box(0, 0, z + 0.46, 0.68, 0.68, 0.07, '#5b4a3c'),
  ...(
    [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const
  ).map(([a, b]) => rod([a * 0.28, b * 0.28, z + 0.5], [a * 0.34, b * 0.34, z + 1.3], 0.014, '#5b4a3c')),
  box(0, 0, z + 0.9, 0.16, 0.16, 0.2, '#ffb14a', 1.99),
  ...crew(0.02, 0.1, z + 0.25, '#3f7d8f'),
  ...crew(-0.06, -0.14, z + 0.24, '#b25a8e', '#d8b25a'),
]
const PEAR: Array<[number, number]> = [
  [0.35, -2.4],
  [0.9, -1.8],
  [1.7, -0.8],
  [2.15, 0.4],
  [2, 1.4],
  [1.35, 2.3],
  [0.5, 2.75],
  [0, 2.8],
]
const balloon =
  (...c: Array<string>) =>
  (): Model => ({ size: 3.4, body: merge([...gores(PEAR, c), ...basket()]) })
/** Six sides and a hole: the one shape everybody here can name. */
const nutBalloon = (): Model => ({
  size: 3.4,
  body: merge([
    ...Array.from({ length: 6 }, (_, i) => {
      const [a, b] = [(i / 6) * 6.2832, ((i + 1) / 6) * 6.2832]
      const p = (t: number, r: number, y: number): P3 => [Math.cos(t) * r, y, Math.sin(t) * r + 0.4]
      return faces(
        [
          p(a, 2.3, -0.9),
          p(b, 2.3, -0.9),
          p(b, 2.3, 0.9),
          p(a, 2.3, 0.9),
          p(a, 1.05, -0.95),
          p(b, 1.05, -0.95),
          p(b, 1.05, 0.95),
          p(a, 1.05, 0.95),
        ],
        [
          [0, 3, 2, 1],
          [4, 5, 6, 7],
          [0, 1, 5, 4],
          [3, 7, 6, 2],
        ],
        i % 2 !== 0 ? '#c9ced2' : '#aab1b7',
        0.36,
      )
    }),
    ...basket(-3.4),
  ]),
})
/** An indexable insert, gold as they come. */
const insertBalloon = (): Model => ({
  size: 3.4,
  body: merge([
    ...[1, -1].map((s) =>
      faces(
        [
          [2.4, s * 0.55, 0.4],
          [0, s * 0.8, 2.5],
          [-2.4, s * 0.55, 0.4],
          [0, s * 0.8, -1.7],
        ],
        s > 0 ? [[0, 1, 2, 3]] : [[3, 2, 1, 0]],
        '#e0b13a',
        0.36,
      ),
    ),
    faces(
      [
        [2.4, 0.55, 0.4],
        [0, 0.8, 2.5],
        [-2.4, 0.55, 0.4],
        [0, 0.8, -1.7],
        [2.4, -0.55, 0.4],
        [0, -0.8, 2.5],
        [-2.4, -0.55, 0.4],
        [0, -0.8, -1.7],
      ],
      [
        [4, 5, 1, 0],
        [5, 6, 2, 1],
        [6, 7, 3, 2],
        [7, 4, 0, 3],
      ],
      '#c9942a',
      0.36,
    ),
    paint(new TorusGeometry(0.55, 0.16, 8, 20).rotateX(Math.PI / 2).translate(0, 0.76, 0.4), '#8a6420'),
    paint(new TorusGeometry(0.55, 0.16, 8, 20).rotateX(Math.PI / 2).translate(0, -0.76, 0.4), '#8a6420'),
    ...basket(-3.3),
  ]),
})
const bulbBalloon = (): Model => ({
  size: 3.4,
  body: merge([
    ...gores(
      [
        [0.7, -1.5],
        [0.85, -0.9],
        [1.5, 0],
        [2.05, 1.1],
        [1.9, 2],
        [1.2, 2.75],
        [0, 3],
      ],
      ['#ffe9a0', '#ffdf80'],
      10,
    ),
    ...[0, 1, 2, 3].map((i) => paint(new TorusGeometry(0.72, 0.13, 6, 16).translate(0, 0, -1.6 - i * 0.24), '#aab1b7')),
    ...basket(-3.6),
  ]),
})
const mugBalloon = (): Model => ({
  size: 3.4,
  body: merge([
    ...gores(
      [
        [0, -1.7],
        [1.5, -1.7],
        [1.62, -1.4],
        [1.62, 1.9],
        [1.45, 1.95],
        [1.4, 1.5],
        [0, 1.5],
      ],
      ['#d9553f', '#d9553f', '#f5e6c8'],
      12,
    ),
    paint(new CylinderGeometry(1.42, 1.42, 0.05, 20).rotateX(Math.PI / 2).translate(0, 0, 1.52), '#4a2c1a'),
    paint(
      new TorusGeometry(0.85, 0.24, 8, 16, Math.PI * 1.1)
        .rotateX(Math.PI / 2)
        .rotateY(Math.PI * 0.45)
        .translate(1.65, 0, 0.2),
      '#d9553f',
      0.36,
    ),
    ...basket(-3.4),
  ]),
})
const cowBalloon = (): Model => ({
  size: 3.4,
  body: merge([
    ball(0, 0, 0.5, 1.7, '#f7f4ea', { s: [1.35, 1, 1], glow: 0.36, n: 18 }),
    ball(2.5, 0, 1.4, 0.85, '#f7f4ea', { s: [1.1, 0.9, 0.95], glow: 0.36, n: 14 }),
    ball(3.2, 0, 1.15, 0.5, '#e8a79a', { s: [0.8, 1.1, 0.8], glow: 0.36, n: 10 }),
    ...(
      [
        [-0.6, 1.2, 1.2],
        [0.9, -1.2, 1],
        [-1.4, -0.9, 0.9],
        [0.4, 1.4, 0.2],
      ] as const
    ).map(([x, y, z]) => ball(x, y, z, 0.62, '#2b2622', { s: [1.1, 0.5, 0.9], n: 10 })),
    ...both((s) => [
      ball(2.3, s * 0.95, 1.7, 0.3, '#2b2622', { s: [0.6, 1.4, 0.5], n: 8 }),
      ball(3, s * 0.42, 1.65, 0.12, '#17130f', { n: 8 }),
      rod([2.3, s * 0.35, 2.1], [2.35, s * 0.6, 2.6], 0.1, '#e9dfc8'),
      tube(
        [
          [-1.6, 0.3],
          [0, 0.36],
        ],
        '#f7f4ea',
        { n: 8 },
      )
        .rotateY(Math.PI / 2)
        .translate(1.1, s * 0.8, -1.1),
      tube(
        [
          [-1.6, 0.3],
          [0, 0.36],
        ],
        '#f7f4ea',
        { n: 8 },
      )
        .rotateY(Math.PI / 2)
        .translate(-1.2, s * 0.8, -1.1),
    ]),
    ...basket(-3.5),
  ]),
})
const duckBalloon = (): Model => ({
  size: 3.4,
  body: merge([
    ball(-0.2, 0, 0, 1.6, '#f7d23a', { s: [1.3, 1, 0.9], glow: 0.36, n: 18 }),
    ball(1.1, 0, 1.8, 0.95, '#f7d23a', { glow: 0.36, n: 16 }),
    ball(2.1, 0, 1.65, 0.45, '#e8792b', { s: [1.1, 1, 0.42], glow: 0.36, n: 10 }),
    paint(new ConeGeometry(0.6, 1.2, 10).rotateZ(1.1).translate(-2.2, 0, 0.7), '#f7d23a', 0.36),
    ...both((s) => [
      ball(1.75, s * 0.55, 2.1, 0.15, '#17130f', { n: 8 }),
      ball(-0.4, s * 1.5, 0.2, 0.8, '#eec22a', { s: [1.2, 0.35, 0.7], glow: 0.36, n: 10 }),
    ]),
    ...basket(-3.2),
  ]),
})
export const FLEET = [
  balloon('#d9553f', '#f5e6c8', '#e3a93c'),
  nutBalloon,
  balloon('#3f7d8f', '#f5e6c8', '#8fbfc4'),
  duckBalloon,
  insertBalloon,
  balloon('#b25a8e', '#f3d9a0', '#5a4f8f'),
  mugBalloon,
  bulbBalloon,
  cowBalloon,
  balloon('#7f9d49', '#f5efe0', '#e07a3f'),
]
export const airship = (): Model => ({
  size: 7.4,
  body: merge([
    ...Array.from({ length: 8 }, (_, i) =>
      paint(
        new SphereGeometry(3, 8, 20, (i / 8) * 6.2832, 6.2832 / 8).rotateZ(Math.PI / 2).scale(2.35, 1, 1),
        i % 2 !== 0 ? '#f2ead8' : '#c8553d',
      ),
    ),
    slab(0.2, 0, -3.72, 2.3, 0.8, 2.7, 1, 0.5, '#3a3d44'),
    box(0.2, 0, -3.36, 2.3, 0.96, 0.24, GLASS, 0.5),
    slab(0.2, 0, -3.14, 2.7, 1, 2.2, 0.7, 0.3, '#3a3d44'),
    fin(-6.9, -5, -7.1, -6, [0.6, 3.3], '#c8553d', 0, 0.08),
    fin(-7.1, -6, -6.9, -5, [-3.2, -0.5], '#c8553d', 0, 0.08),
    ...both((s) => [
      wing(s, -6.9, [0.6, 3.2], [1.9, 1.1], 0.2, [0, 0], '#c8553d', 0.15),
      rod([-1, s * 0.5, -3.3], [-1, s * 1.3, -3.1], 0.05, STEEL),
      tube(
        [
          [-1.5, 0.08],
          [-1.2, 0.22],
          [-0.6, 0.24],
          [-0.5, 0.1],
        ],
        '#8d9196',
        { y: s * 1.4, z: -3.1, n: 10 },
      ),
    ]),
    box(7.02, 0, -0.05, 0.12, 0.12, 0.12, RED, 1.99),
    box(0, 0, 2.95, 0.12, 0.12, 0.12, RED, 1.99),
  ]),
  parts: [
    prop(
      [
        [-1.6, 1.4, -3.1],
        [-1.6, -1.4, -3.1],
      ],
      0.6,
      3,
      5,
    ),
  ],
})
/** The house went up. The mortgage did not come down. */
export const house = (): Model => {
  const out: Array<Geo> = [
    box(0, 0, -1.1, 1.5, 1.2, 0.9, '#e8c66a'),
    faces(
      [
        [-0.85, -0.7, -0.2],
        [0.85, -0.7, -0.2],
        [0.85, 0.7, -0.2],
        [-0.85, 0.7, -0.2],
        [-0.85, 0, 0.45],
        [0.85, 0, 0.45],
      ],
      [
        [0, 1, 5, 4],
        [2, 3, 4, 5],
        [1, 2, 5],
        [3, 0, 4],
      ],
      '#a4503c',
    ),
    box(0.4, 0.2, 0, 0.22, 0.22, 0.6, '#8a5a48'),
    box(0.76, 0, -1.1, 0.03, 0.3, 0.55, '#4f7d8c'),
    box(0.9, 0, -1.14, 0.3, 0.7, 0.06, '#c9b28a'),
    ...both((s) => [
      box(0.76, s * 0.38, -0.8, 0.03, 0.24, 0.3, '#ffe2a0', 0.5),
      box(0, s * 0.61, -0.8, 0.5, 0.03, 0.32, '#ffe2a0', 0.5),
    ]),
  ]
  const colors = ['#d9342b', '#f0c64a', '#3f8fc4', '#7fb84a', '#e27aa8', '#f28c38', '#8a62b8', '#f7f4ea']
  let s = 5
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 74; i++) {
    const a = i * 2.4
    const h = 1 - (2 * (i + 0.5)) / 74
    const k = Math.sqrt(1 - h * h) * (0.6 + 0.4 * r())
    out.push(
      ball(Math.cos(a) * k * 1.7, Math.sin(a) * k * 1.7, 3.4 + h * 1.6, 0.34, colors[i % 8]!, {
        n: 8,
        s: [1, 1, 1.15],
      }),
    )
    if (i % 6 === 0) {
      out.push(rod([0.4, 0.2, 0.55], [Math.cos(a) * k * 1.5, Math.sin(a) * k * 1.5, 2.6 + h], 0.008, '#e6e2d8', 3))
    }
  }
  return { size: 3.2, body: merge(out) }
}
export const sonde = (): Model => ({
  size: 1.6,
  body: merge([
    ball(0, 0, 1, 0.8, '#f4f1ea', { s: [1, 1, 1.15], n: 16 }),
    rod([0, 0, 0.1], [0, 0, -1], 0.012, '#d9dde0', 3),
    box(0, 0, -1.25, 0.28, 0.22, 0.26, '#f7f7f4'),
    box(0.145, 0, -1.2, 0.01, 0.14, 0.12, '#d9342b'),
  ]),
})
const chute = (a: string, b: string, load: Array<Geo>): Model => ({
  size: 1.3,
  body: merge([
    ...Array.from({ length: 10 }, (_, k) =>
      paint(
        new SphereGeometry(1, 2, 6, (k / 10) * 6.2832, 0.62832, 0, 1.25)
          .rotateX(Math.PI / 2)
          .scale(1, 1, 0.8)
          .translate(0, 0, 0.9),
        k % 2 !== 0 ? a : b,
      ),
    ),
    ...Array.from({ length: 5 }, (_, k) =>
      rod([Math.cos(k * 1.2566) * 0.94, Math.sin(k * 1.2566) * 0.94, 1.15], [0, 0, 0.1], 0.007, '#e6e2d8', 3),
    ),
    ...load,
  ]),
})
export const crate = () =>
  chute('#f4f4f0', '#e2553a', [
    box(0, 0, -0.5, 0.6, 0.5, 0.5, '#a87a48'),
    box(0, 0, -0.505, 0.08, 0.51, 0.51, '#6b4a2e'),
    box(0, 0, -0.505, 0.61, 0.08, 0.51, '#6b4a2e'),
  ])
export const lantern = (): Model => ({
  size: 0.5,
  body: merge([
    paint(new CylinderGeometry(0.3, 0.2, 0.55, 10, 1, true).rotateX(Math.PI / 2), '#ffae4d', 2.1),
    paint(
      new SphereGeometry(0.3, 10, 4, 0, 6.2832, 0, 1.5708)
        .rotateX(Math.PI / 2)
        .scale(1, 1, 0.5)
        .translate(0, 0, 0.27),
      '#ff9a3a',
      2,
    ),
    box(0, 0, -0.32, 0.12, 0.12, 0.05, '#ffe9b0', 2.9),
  ]),
})
