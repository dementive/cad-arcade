/** The stalls of the night market: their counters, wares and lanterns. */

import { paint } from '../render/kit'
import { faces, box } from '../render/models'
import { Mesher, type V3, join } from './bits'
import {
  IcosahedronGeometry,
  LatheGeometry,
  Vector2,
  type BufferGeometry,
  CylinderGeometry,
  SphereGeometry,
} from 'three'

export const LENGTH = 140
export const DEPTH = 0.46
export const WIDTH = 0.62
export const COUNTER = 0.18

const CANVAS: Array<[string, string]> = [
  ['#c8402c', '#f2e8d4'],
  ['#e08a2c', '#f2e8d4'],
  ['#b9502e', '#efe0c2'],
  ['#d6a432', '#f4ecd8'],
  ['#a6452f', '#e9dcc0'],
  ['#cf6a2a', '#f2e8d4'],
  ['#8f3a2c', '#efe0c2'],
]
const WOOD = ['#6b4a30', '#7a5636', '#5a3f2a']
const FRUIT: Array<[string, string]> = [
  ['#e8832a', '#d86a1c'],
  ['#c63a2c', '#a82a22'],
  ['#b8c040', '#8fa634'],
  ['#f0c23a', '#e0a82a'],
]
export const FLAGS = ['#c8402c', '#e8a02c', '#f2e8d4', '#2f7f8f', '#d9483a', '#e8627a']
export const LANTERNS = ['#e2412e', '#f08a2c', '#f2b43a', '#e8627a', '#f4e2b4']
export const KINDS = [
  'fruit',
  'noodles',
  'lanterns',
  'pottery',
  'fish',
  'tools',
  'grill',
  'cloth',
  'fruit',
  'noodles',
  'pottery',
  'tools',
  'grill',
  'lanterns',
  'fish',
] as const
export type Kind = (typeof KINDS)[number]

export const ball = (x: number, y: number, z: number, r: number, color: string, glow = 0, detail = 1) =>
  paint(new IcosahedronGeometry(r, detail).translate(x, y, z), color, glow)
export const lathe = (pts: Array<[number, number]>, x: number, y: number, z: number, color: string, glow = 0) =>
  paint(
    new LatheGeometry(
      pts.map(([r, h]) => new Vector2(r, h)),
      14,
    )
      .rotateX(Math.PI / 2)
      .translate(x, y, z),
    color,
    glow,
  )
const VASE: Array<[number, number]> = [
  [0.001, 0],
  [0.016, 0],
  [0.02, 0.008],
  [0.027, 0.028],
  [0.03, 0.048],
  [0.022, 0.07],
  [0.013, 0.085],
  [0.015, 0.098],
  [0.02, 0.104],
  [0.015, 0.106],
]
const JUG: Array<[number, number]> = [
  [0.001, 0],
  [0.018, 0],
  [0.026, 0.014],
  [0.027, 0.034],
  [0.018, 0.052],
  [0.012, 0.062],
  [0.015, 0.07],
  [0.011, 0.07],
]
export const BOWL: Array<[number, number]> = [
  [0.001, 0],
  [0.012, 0],
  [0.026, 0.01],
  [0.034, 0.028],
  [0.037, 0.034],
  [0.034, 0.034],
]

/** One stall, its front towards +y, centred on x = 0, y = 0. */
export const stall = (kind: Kind, k: number, rng: () => number) => {
  const [c1, c2] = CANVAS[k % CANVAS.length]!
  const g: Array<BufferGeometry> = []
  const m = new Mesher()
  const wood = WOOD[k % 3]!
  // Posts, taller at the back, so that the roof falls towards the lane.
  for (const sx of [-1, 1]) {
    m.tube(
      [sx * (WIDTH / 2 - 0.012), DEPTH / 2 + 0.035, 0],
      [sx * (WIDTH / 2 - 0.012), DEPTH / 2 + 0.035, 0.47],
      0.0085,
      wood,
      0,
      6,
    )
    m.tube(
      [sx * (WIDTH / 2 - 0.012), -DEPTH / 2 + 0.012, 0],
      [sx * (WIDTH / 2 - 0.012), -DEPTH / 2 + 0.012, 0.56],
      0.0085,
      wood,
      0,
      6,
    )
    m.tube(
      [sx * (WIDTH / 2 - 0.012), -DEPTH / 2 + 0.012, 0.5],
      [sx * (WIDTH / 2 - 0.012), DEPTH / 2 + 0.035, 0.465],
      0.004,
      wood,
      0,
      4,
    )
  }
  // The roof: stripes of canvas that sag between the poles and billow towards the middle, and a scalloped edge at the front.
  const [zb, zf, yb, yf, sag, n] = [0.575, 0.49, -DEPTH / 2 - 0.02, DEPTH / 2 + 0.085, 0.03, 10]
  const half = 0.318 // Just under half the pitch: roofs that overlap in one plane flicker.
  const z = (x: number, t: number) => {
    const u = x / half
    return zb + (zf - zb) * t - sag * (1 - u * u) * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 1.1)))
  }
  for (let i = 0; i < n; i++) {
    const [x0, x1] = [-half + (i / n) * 2 * half, -half + ((i + 1) / n) * 2 * half]
    const col = i % 2 !== 0 ? c2 : c1
    const rows = [0, 0.5, 1].flatMap((t) => [
      [x0, yb + (yf - yb) * t, z(x0, t)],
      [x1, yb + (yf - yb) * t, z(x1, t)],
    ]) as Array<V3>
    g.push(
      faces(
        rows,
        [
          [0, 1, 3, 2],
          [2, 3, 5, 4],
        ],
        col,
      ),
    )
    const xm = (x0 + x1) / 2
    g.push(
      faces(
        [
          [x0, yf, z(x0, 1)],
          [x1, yf, z(x1, 1)],
          [xm, yf + 0.004, z(xm, 1) - 0.042],
        ],
        [[0, 1, 2]],
        i % 2 !== 0 ? c1 : c2,
      ),
    )
  }
  // Under it: a back of cloth, a counter with a skirt and a plank on top, and warm bulbs.
  g.push(box(0, -DEPTH / 2 + 0.014, 0, WIDTH - 0.02, 0.012, 0.54, k % 2 !== 0 ? '#5a3a2e' : '#3f4f4a'))
  g.push(
    box(0, DEPTH / 2 - 0.05, 0, WIDTH - 0.04, 0.1, COUNTER - 0.012, c1 === '#d6a432' ? '#7b5a2e' : '#6a3b2a'),
    box(0, DEPTH / 2 - 0.045, COUNTER - 0.012, WIDTH - 0.02, 0.115, 0.012, '#b3834f'),
  )
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.2
    g.push(
      paint(
        new CylinderGeometry(0.002, 0.002, 0.03, 4)
          .rotateX(Math.PI / 2)
          .translate(x, DEPTH / 2 + 0.04, z(x, 0.9) - 0.013),
        '#2b2b2b',
      ),
      ball(x, DEPTH / 2 + 0.04, z(x, 0.9) - 0.04, 0.012, '#ffe0a0', 3, 1),
      box(x, DEPTH / 2 + 0.04, z(x, 0.9) - 0.03, 0.012, 0.012, 0.01, '#3a3a3a'),
    )
  }
  const ct = COUNTER
  const fy = DEPTH / 2 - 0.05
  if (kind === 'fruit') {
    for (let i = 0; i < 3; i++) {
      const cx = (i - 1) * 0.18
      const [a, b] = FRUIT[(k + i) % FRUIT.length]!
      g.push(box(cx, fy, ct, 0.15, 0.1, 0.03, '#9b7248'))
      const r = 0.0125
      for (let L = 0; L < 3; L++) {
        const nn = 3 - L
        for (let p = 0; p < nn; p++) {
          for (let q = 0; q < nn; q++) {
            g.push(
              ball(
                cx + (p - (nn - 1) / 2) * r * 2.05,
                fy + (q - (nn - 1) / 2) * r * 2.05,
                ct + 0.03 + r + L * r * 1.55,
                r * (0.92 + rng() * 0.16),
                (p + q) % 2 !== 0 ? a : b,
                0,
                1,
              ),
            )
          }
        }
      }
    }
    // Crates behind, and a hanging bunch of bananas.
    g.push(box(-0.2, -0.03, ct, 0.16, 0.12, 0.08, '#8a6238'), box(0.2, -0.03, ct, 0.16, 0.12, 0.08, '#8a6238'))
    for (let i = 0; i < 6; i++) {
      g.push(
        ball(-0.2 + ((i % 3) - 1) * 0.04, -0.03 + (Math.floor(i / 3) - 0.5) * 0.05, ct + 0.095, 0.014, '#c63a2c', 0, 1),
        ball(0.2 + ((i % 3) - 1) * 0.04, -0.03 + (Math.floor(i / 3) - 0.5) * 0.05, ct + 0.095, 0.014, '#8fa634', 0, 1),
      )
    }
    for (let i = 0; i < 6; i++) {
      m.tube(
        [0.02 + i * 0.011, 0.07, 0.43],
        [0.02 + i * 0.011 + 0.004, 0.07, 0.36 - (i % 3) * 0.008],
        0.0045,
        '#e6c43a',
        0,
        4,
      )
    }
  } else if (kind === 'noodles') {
    g.push(box(-0.14, fy, ct, 0.2, 0.1, 0.03, '#2b2b2e'), box(-0.14, fy, ct + 0.03, 0.16, 0.07, 0.004, '#ff7a2a', 2.2))
    g.push(
      lathe(
        [
          [0.001, 0],
          [0.04, 0.0],
          [0.05, 0.04],
          [0.052, 0.06],
          [0.047, 0.06],
        ],
        -0.14,
        fy,
        ct + 0.04,
        '#3a3c40',
      ),
      lathe(
        [
          [0.001, 0.045],
          [0.048, 0.045],
          [0.05, 0.05],
          [0.001, 0.05],
        ],
        -0.14,
        fy,
        ct + 0.04,
        '#e0b878',
      ),
    )
    for (let i = 0; i < 4; i++) {
      g.push(
        lathe(
          BOWL,
          0.08 + (i % 2) * 0.075,
          fy - 0.01 + Math.floor(i / 2) * 0.04,
          ct + 0.012,
          i % 2 !== 0 ? '#e8e2d4' : '#3d6a8f',
        ),
        lathe(
          [
            [0.001, 0.03],
            [0.028, 0.03],
            [0.03, 0.032],
            [0.001, 0.034],
          ],
          0.08 + (i % 2) * 0.075,
          fy - 0.01 + Math.floor(i / 2) * 0.04,
          ct + 0.012,
          '#e0b878',
        ),
      )
    }
    for (let i = 0; i < 9; i++) {
      m.tube([-0.15 + i * 0.018, -0.09, 0.44], [-0.15 + i * 0.018 + 0.002, -0.09, 0.3], 0.0028, '#e8d9a8', 0, 3)
    }
    m.tube([-0.17, -0.09, 0.44], [0.02, -0.09, 0.44], 0.004, wood, 0, 4)
    g.push(box(0.2, -0.04, ct, 0.12, 0.1, 0.05, '#8a6238'), ball(0.2, -0.04, ct + 0.07, 0.02, '#c63a2c'))
  } else if (kind === 'lanterns') {
    for (let i = 0; i < 9; i++) {
      const [x, y] = [-0.24 + (i % 5) * 0.12 + (i > 4 ? 0.06 : 0), 0.1 - Math.floor(i / 5) * 0.1]
      const zz = z(x, 0.5 + (0.5 - y) * 0.5) - 0.05 - (i % 3) * 0.045
      m.tube([x, y, zz + 0.04], [x, y, z(x, 0.5 + (0.5 - y) * 0.5)], 0.0015, '#3a3a3a', 0, 3)
      g.push(
        paint(
          new SphereGeometry(0.034 + (i % 3) * 0.006, 12, 8).scale(1, 1, 0.9).translate(x, y, zz),
          LANTERNS[i % LANTERNS.length]!,
          2.6,
        ),
        paint(new CylinderGeometry(0.012, 0.012, 0.006, 8).rotateX(Math.PI / 2).translate(x, y, zz + 0.036), '#3a2a1a'),
      )
    }
    for (let i = 0; i < 6; i++) {
      g.push(
        paint(
          new SphereGeometry(0.022, 10, 6).scale(1, 1, 0.9).translate(-0.2 + i * 0.08, fy, ct + 0.025),
          LANTERNS[(i + 2) % LANTERNS.length]!,
          2.6,
        ),
        paint(
          new CylinderGeometry(0.01, 0.01, 0.004, 8).rotateX(Math.PI / 2).translate(-0.2 + i * 0.08, fy, ct + 0.003),
          '#3a2a1a',
        ),
      )
    }
  } else if (kind === 'pottery') {
    for (const [y, zz] of [
      [-0.12, 0.3],
      [-0.12, 0.42],
    ] as const) {
      g.push(box(0, y, zz, WIDTH - 0.08, 0.07, 0.008, '#8a6238'))
    }
    const colors = ['#b5613a', '#3d6a8f', '#e2d3b0', '#5d7f4f', '#a2452f']
    for (let i = 0; i < 7; i++) {
      g.push(
        lathe(i % 3 === 1 ? JUG : VASE, -0.24 + i * 0.08, -0.12, 0.308 + (i % 2) * 0.0, colors[(i + k) % 5]!),
        lathe(i % 2 !== 0 ? BOWL : VASE, -0.22 + i * 0.07, -0.12, 0.428, colors[(i * 2 + k) % 5]!),
      )
    }
    for (let i = 0; i < 6; i++) {
      g.push(
        lathe(i % 2 !== 0 ? BOWL : JUG, -0.22 + i * 0.09, fy + (i % 2) * 0.01, ct + 0.012, colors[(i + k + 1) % 5]!),
      )
    }
    g.push(lathe(VASE, 0.22, fy + 0.02, ct + 0.012, '#d8cfb8'), lathe(VASE, 0.26, fy - 0.01, ct + 0.012, '#3d6a8f'))
  } else if (kind === 'fish') {
    g.push(box(0, fy, ct, 0.5, 0.1, 0.035, '#c9d3d8'))
    for (let i = 0; i < 40; i++) {
      g.push(
        ball(
          -0.22 + rng() * 0.44,
          fy - 0.045 + rng() * 0.09,
          ct + 0.035 + rng() * 0.012,
          0.01 + rng() * 0.006,
          rng() > 0.5 ? '#e8f2f6' : '#c4dae4',
          0,
          0,
        ),
      )
    }
    for (let i = 0; i < 7; i++) {
      const [x, y, a] = [-0.2 + i * 0.065, fy + ((i % 2) - 0.5) * 0.04, ((i % 3) - 1) * 0.35 + (i % 2) * 0.12]
      const body = join([
        paint(new IcosahedronGeometry(1, 1).scale(0.036, 0.011, 0.012).translate(0, 0, 0), '#9fb4c0'),
        paint(new IcosahedronGeometry(1, 1).scale(0.033, 0.0105, 0.007).translate(0, 0, 0.007), '#56707f'),
        ball(0.026, 0.008, 0.002, 0.0028, '#15171a', 0, 0),
        faces(
          [
            [-0.034, 0, 0],
            [-0.055, 0.0, 0.016],
            [-0.055, 0.0, -0.014],
          ],
          [
            [0, 1, 2],
            [2, 1, 0],
          ],
          '#7f97a5',
        ),
      ])
      g.push(body.rotateZ(Math.PI / 2 + a).translate(x, y, ct + 0.052 + (i % 3) * 0.002))
    }
    g.push(box(-0.22, -0.05, ct, 0.14, 0.1, 0.06, '#27506b'), box(0.2, -0.05, ct, 0.14, 0.1, 0.06, '#27506b'))
    m.tube([0.12, -0.08, 0.5], [0.12, -0.08, 0.37], 0.002, '#3a3a3a', 0, 3)
    m.tube([0.07, -0.08, 0.37], [0.17, -0.08, 0.37], 0.003, '#a8adb0', 0, 4)
    g.push(
      paint(new CylinderGeometry(0.02, 0.016, 0.006, 10).rotateX(Math.PI / 2).translate(0.07, -0.08, 0.325), '#a8adb0'),
      paint(new CylinderGeometry(0.02, 0.016, 0.006, 10).rotateX(Math.PI / 2).translate(0.17, -0.08, 0.325), '#a8adb0'),
    )
  } else if (kind === 'tools') {
    // Pegboard, end mills hung by the dozen, a balance for weighing them, a crate of mixed ones.
    g.push(box(0, -DEPTH / 2 + 0.024, 0.2, WIDTH - 0.06, 0.008, 0.3, '#5c6168'))
    const coat = ['#d9b13c', '#7a4a9a', '#2b2b2f', '#cfd3d6', '#c4852f', '#d9b13c']
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < 12; i++) {
        const [x, zt] = [-0.245 + i * 0.045, 0.46 - r * 0.115]
        const c = coat[(i + r * 2 + k) % coat.length]!
        m.tube([x, -DEPTH / 2 + 0.04, zt], [x, -DEPTH / 2 + 0.04, zt - 0.03], 0.0034, '#c0c4c8', 0, 5)
        m.tube([x, -DEPTH / 2 + 0.04, zt - 0.03], [x, -DEPTH / 2 + 0.04, zt - 0.085], 0.0048, c, 0, 6)
        m.tube([x, -DEPTH / 2 + 0.034, zt + 0.004], [x, -DEPTH / 2 + 0.04, zt], 0.0012, '#2b2b2b', 0, 3)
      }
    }
    m.tube([-0.05, 0.0, 0.55], [-0.05, 0.0, 0.44], 0.002, '#3a3a3a', 0, 3)
    m.tube([-0.15, 0.0, 0.44], [0.05, 0.0, 0.44], 0.0035, '#a8adb0', 0, 5)
    for (const x of [-0.15, 0.05]) {
      g.push(paint(new CylinderGeometry(0.026, 0.02, 0.007, 12).rotateX(Math.PI / 2).translate(x, 0, 0.4), '#a8adb0'))
      for (const a of [0, 2.1, 4.2]) {
        m.tube([x, 0, 0.44], [x + Math.cos(a) * 0.022, Math.sin(a) * 0.022, 0.404], 0.0012, '#3a3a3a', 0, 3)
      }
    }
    g.push(
      paint(new CylinderGeometry(0.009, 0.009, 0.012, 8).rotateX(Math.PI / 2).translate(0.05, 0, 0.411), '#2b2b2f'),
      paint(new CylinderGeometry(0.01, 0.01, 0.01, 8).rotateX(Math.PI / 2).translate(0.045, 0.004, 0.411), '#2b2b2f'),
    )
    g.push(
      box(-0.14, fy, ct, 0.2, 0.1, 0.07, '#8a6238'),
      box(0.12, fy, ct, 0.18, 0.1, 0.05, '#27506b'),
      box(0.25, fy - 0.03, ct, 0.07, 0.05, 0.1, '#6a3b2a'),
    )
    for (let i = 0; i < 28; i++) {
      const [x, y] = [-0.22 + rng() * 0.16, fy - 0.04 + rng() * 0.08]
      const t = (rng() - 0.5) * 0.5
      m.tube(
        [x, y, ct + 0.06],
        [x + Math.sin(t) * 0.035, y, ct + 0.06 + Math.cos(t) * 0.035],
        0.0034,
        coat[i % 6]!,
        0,
        5,
      )
    }
    for (let i = 0; i < 12; i++) {
      m.tube(
        [0.09 + (i % 6) * 0.025, fy - 0.025 + Math.floor(i / 6) * 0.05, ct + 0.035],
        [0.09 + (i % 6) * 0.025, fy - 0.025 + Math.floor(i / 6) * 0.05, ct + 0.07],
        0.004,
        coat[(i + 1) % 6]!,
        0,
        5,
      )
    }
    // A few weights on the counter.
    for (let i = 0; i < 4; i++) {
      g.push(
        paint(
          new CylinderGeometry(0.008 + i * 0.002, 0.012 + i * 0.002, 0.012 + i * 0.004, 8)
            .rotateX(Math.PI / 2)
            .translate(0.18 + i * 0.03, fy + 0.03, ct + 0.007 + i * 0.002),
          '#5a5e66',
        ),
      )
    }
  } else if (kind === 'grill') {
    g.push(box(-0.05, fy, ct, 0.34, 0.09, 0.04, '#2b2b2e'), box(-0.05, fy, ct + 0.04, 0.3, 0.07, 0.006, '#ff6a2a', 2.2))
    for (let i = 0; i < 9; i++) {
      m.tube(
        [-0.185 + i * 0.034, fy - 0.045, ct + 0.06],
        [-0.185 + i * 0.034 + 0.004, fy + 0.05, ct + 0.06],
        0.0016,
        '#d0b890',
        0,
        3,
      )
    }
    for (let i = 0; i < 10; i++) {
      g.push(
        ball(
          -0.19 + i * 0.034,
          fy - 0.01 + ((i * 7) % 3) * 0.01,
          ct + 0.068,
          0.0085,
          i % 2 !== 0 ? '#8a3a1e' : '#b5602c',
          0,
          0,
        ),
      )
    }
    g.push(box(0.2, -0.04, ct, 0.12, 0.1, 0.1, '#9b7248'), box(0.2, -0.04, ct + 0.1, 0.1, 0.08, 0.004, '#d0b890'))
    for (let i = 0; i < 5; i++) {
      m.tube([-0.2 + i * 0.03, -0.1, 0.4], [-0.2 + i * 0.03, -0.1, 0.33 + (i % 2) * 0.03], 0.004, '#8a3a1e', 0, 4)
    }
    g.push(
      paint(
        new CylinderGeometry(0.02, 0.02, 0.07, 8).translate(0.22, 0.02, ct + 0.035).rotateX(Math.PI / 2),
        '#3a3a3a',
      ),
    )
  } else {
    // Bolts of cloth.
    const bolts = ['#c63a2c', '#2f6f8f', '#e0b83a', '#4d7a4a', '#8f4f8f', '#e8e0d0', '#d86a1c', '#3a4a8f']
    for (let i = 0; i < 8; i++) {
      const [x, zz] = [-0.22 + (i % 4) * 0.147, ct + 0.02 + Math.floor(i / 4) * 0.045]
      g.push(
        paint(
          new CylinderGeometry(0.02, 0.02, 0.13, 10).rotateZ(Math.PI / 2).translate(x, fy, zz),
          bolts[(i + k) % 8]!,
        ),
      )
    }
    for (let i = 0; i < 5; i++) {
      const c = bolts[(i * 3 + k) % 8]!
      g.push(
        faces(
          [
            [-0.22 + i * 0.11, -0.1, 0.46],
            [-0.18 + i * 0.11, -0.1, 0.46],
            [-0.17 + i * 0.11, -0.095, 0.26],
            [-0.215 + i * 0.11, -0.09, 0.24],
          ],
          [
            [0, 1, 2, 3],
            [3, 2, 1, 0],
          ],
          c,
        ),
      )
    }
    m.tube([-0.25, -0.1, 0.46], [0.25, -0.1, 0.46], 0.004, wood, 0, 5)
  }
  g.push(m.build())
  return join(g)
}
