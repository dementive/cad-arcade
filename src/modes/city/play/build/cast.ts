import {
  Color,
  DynamicDrawUsage,
  Euler,
  type Group,
  InstancedBufferAttribute,
  InstancedMesh,
  type MeshStandardMaterial,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three'
import { Clay, Mason } from './mason'
import { M } from './matter'

/** What moves about, but for the people (see people/crowd.ts): small figures, all cut from the same stuff as the houses. +x is ahead, except for what hangs on a wall: that looks to -y. */

type Limb = (which: number, x: number, y: number, z: number, draw: () => void) => void
const model = (draw: (k: Mason, limb: Limb) => void) => {
  const clay = new Clay()
  const k = new Mason(clay, new Map(), 1, -1)
  const cuts: Array<[number, number, number, number, number, number]> = []
  draw(k, (which, x, y, z, fn) => {
    const a = clay.n
    fn()
    cuts.push([a, clay.n, x, y, z, which])
  })
  k.close()
  for (let i = 0; i < clay.n; i++) clay.piv[i * 4 + 3] = 0
  for (const [a, b, x, y, z, w] of cuts)
    for (let i = a; i < b; i++) {
      clay.piv[i * 4] = x
      clay.piv[i * 4 + 1] = y
      clay.piv[i * 4 + 2] = z
      clay.piv[i * 4 + 3] = w
    }
  const g = clay.geometry()
  g.setAttribute('normal', g.getAttribute('aNor'))
  return g
}
const [HUE, HUE2] = ['#ffffff', '#fefefe']

/** What somebody has in a hand: it hangs from there. The light is for the night. */
const lantern = model((k, limb) =>
  limb(11, 0, 0, 0, () => {
    k.of(M.metal, '#332f2b')
      .bar([0, 0, 0], [0, 0, -0.03], 0.005)
      .box(0, 0, -0.036, 0.03, 0.03, 0.006)
      .box(0, 0, -0.088, 0.03, 0.03, 0.006)
    k.of(M.lamp, '#ffc46b').box(0, 0, -0.082, 0.024, 0.024, 0.046)
  }),
)
const board = model((k) => {
  k.of(M.plank, '#b98d56').box(0.004, 0, -0.052, 0.005, 0.056, 0.074)
  k.of(M.paint, '#f7f5ee').box(-0.001, 0, -0.048, 0.004, 0.048, 0.062)
})
const catAt = (sits: boolean) =>
  model((k, limb) => {
    k.of(M.cloth, HUE)
    if (sits) {
      k.ball(0, 0, 0.05, 0.045, 0.036, 0.05, 0, 0, 7).ball(0.024, 0, 0.09, 0.03, 0.028, 0.04, 0, 0, 7)
      for (const e of [1, -1]) k.bar([0.04, e * 0.014, 0.07], [0.048, e * 0.014, 0], 0.014, 0.014)
    } else {
      k.ball(0, 0, 0.085, 0.075, 0.034, 0.034, 0, 0, 7)
      for (const [x, e, w] of [
        [0.05, 1, 1],
        [0.05, -1, 2],
        [-0.05, 1, 2],
        [-0.05, -1, 1],
      ] as const)
        limb(w, x, e * 0.018, 0.07, () => {
          k.bar([x, e * 0.018, 0.075], [x, e * 0.018, 0], 0.016, 0.016)
        })
    }
    const [x, z] = sits ? [0.045, 0.142] : [0.085, 0.118]
    k.ball(x, 0, z, 0.032, 0.03, 0.028, 0, 0, 7)
    for (const e of [1, -1]) {
      k.lathe(
        x - 0.002,
        e * 0.018,
        z + 0.018,
        [
          [0.012, 0],
          [0, 0.026],
        ],
        4,
        false,
      )
      k.of(M.paint, '#1c2a1a')
        .box(x + 0.029, e * 0.011, z + 0.001, 0.005, 0.007, 0.008)
        .of(M.cloth, HUE)
    }
    limb(8, sits ? -0.04 : -0.07, 0, sits ? 0.02 : 0.1, () => {
      if (sits)
        k.bar([-0.04, 0, 0.015], [-0.12, 0.03, 0.012], 0.016, 0.016).bar(
          [-0.12, 0.03, 0.012],
          [-0.15, 0.08, 0.02],
          0.014,
          0.014,
        )
      else k.bar([-0.07, 0, 0.1], [-0.12, 0, 0.16], 0.015, 0.015).bar([-0.12, 0, 0.16], [-0.125, 0, 0.21], 0.013, 0.013)
    })
  })
const hen = model((k, limb) => {
  k.of(M.cloth, HUE).ball(0, 0, 0.075, 0.055, 0.04, 0.042, 0, 0, 7).ball(-0.05, 0, 0.105, 0.028, 0.012, 0.034, 0, 0, 5)
  for (const e of [1, -1]) k.of(M.wood, '#d8913a').box(0.004, e * 0.016, 0, 0.012, 0.01, 0.045)
  limb(5, 0.03, 0, 0.08, () => {
    k.of(M.cloth, HUE)
      .bar([0.036, 0, 0.085], [0.054, 0, 0.13], 0.026, 0.026)
      .ball(0.057, 0, 0.138, 0.021, 0.018, 0.019, 0, 0, 6)
    k.of(M.paint, '#d3332a').box(0.057, 0, 0.15, 0.03, 0.007, 0.018)
    k.of(M.paint, '#e0a030').lathe(
      0.08,
      0,
      0.132,
      [
        [0.008, 0],
        [0, 0.012],
      ],
      4,
    )
  })
})
const duck = model((k, limb) => {
  k.of(M.cloth, HUE).ball(0, 0, 0.026, 0.07, 0.045, 0.036, 0, 0, 7).ball(-0.065, 0, 0.05, 0.024, 0.018, 0.018, 0, 0, 5)
  limb(5, 0.04, 0, 0.04, () => {
    k.of(M.paint, '#2c6b4a')
      .bar([0.048, 0, 0.04], [0.056, 0, 0.09], 0.024, 0.024)
      .ball(0.06, 0, 0.1, 0.026, 0.021, 0.021, 0, 0, 6)
    k.of(M.paint, '#e8b030').box(0.092, 0, 0.09, 0.03, 0.02, 0.008)
  })
})
const bird = model((k, limb) => {
  k.of(M.cloth, HUE)
    .ball(0, 0, 0.04, 0.045, 0.024, 0.026, 0, 0, 6)
    .ball(0.036, 0, 0.066, 0.02, 0.018, 0.018, 0, 0, 6)
    .box(-0.055, 0, 0.032, 0.05, 0.022, 0.008)
  k.of(M.paint, '#e0a030').box(0.06, 0, 0.062, 0.018, 0.008, 0.007)
  for (const e of [1, -1])
    limb(e > 0 ? 6 : 7, 0, e * 0.016, 0.052, () => {
      k.of(M.cloth, HUE2).flat(
        [0.026, e * 0.016, 0.052],
        [0.012, e * 0.12, 0.052],
        [-0.03, e * 0.12, 0.052],
        [-0.034, e * 0.016, 0.052],
      )
    })
})
const horse = model((k, limb) => {
  k.of(M.cloth, HUE).ball(0, 0, 0.3, 0.2, 0.09, 0.095, 0, 0, 8)
  for (const [x, e, w] of [
    [0.14, 1, 1],
    [0.14, -1, 2],
    [-0.14, 1, 2],
    [-0.14, -1, 1],
  ] as const)
    limb(w, x, e * 0.05, 0.28, () => {
      k.of(M.cloth, HUE).bar([x, e * 0.05, 0.3], [x, e * 0.05, 0.03], 0.045, 0.045)
      k.of(M.paint, '#2a221c').box(x, e * 0.05, 0, 0.05, 0.05, 0.035)
    })
  k.of(M.cloth, HUE).bar([0.15, 0, 0.32], [0.27, 0, 0.5], 0.085, 0.11).bar([0.25, 0, 0.5], [0.385, 0, 0.43], 0.07, 0.08)
  k.of(M.cloth, '#f1e6d2').box(0.383, 0, 0.405, 0.03, 0.055, 0.055)
  for (const e of [1, -1])
    k.of(M.cloth, HUE).lathe(
      0.255,
      e * 0.025,
      0.53,
      [
        [0.015, 0],
        [0, 0.045],
      ],
      4,
      false,
    )
  k.of(M.cloth, '#f1e6d2').bar([0.12, 0, 0.42], [0.235, 0, 0.57], 0.03, 0.05)
  limb(8, -0.19, 0, 0.34, () => {
    k.of(M.cloth, '#f1e6d2').bar([-0.19, 0, 0.35], [-0.25, 0, 0.16], 0.045, 0.05)
  })
  k.of(M.wood, '#6b4a30')
    .bar([0.06, 0.1, 0.28], [-0.5, 0.12, 0.26], 0.022)
    .bar([0.06, -0.1, 0.28], [-0.5, -0.12, 0.26], 0.022)
  k.of(M.cloth, '#8a3b2c')
    .lathe(0, 0, 0, [[0, 0]], 3, false)
    .box(0.02, 0, 0.392, 0.13, 0.14, 0.012)
})
const spokes = (k: Mason, x: number, y: number, z: number, r: number, wide: number) => {
  for (let i = 0; i < 12; i++) {
    const [a, b] = [(i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2]
    k.of(M.wood, '#6a4a2e').bar(
      [x + Math.cos(a) * r, y, z + Math.sin(a) * r],
      [x + Math.cos(b) * r, y, z + Math.sin(b) * r],
      wide,
      r * 0.18,
      [0, 1, 0],
    )
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI
    k.bar(
      [x - Math.cos(a) * r, y, z - Math.sin(a) * r],
      [x + Math.cos(a) * r, y, z + Math.sin(a) * r],
      wide * 0.6,
      r * 0.12,
      [0, 1, 0],
    )
  }
}
/** Its axle is at 0; the horse goes 0.52 before it. */
const cart = model((k, limb) => {
  k.of(M.plank, '#9a744a').box(-0.02, 0, 0.2, 0.52, 0.32, 0.03)
  for (const e of [1, -1]) k.of(M.plank, HUE2).box(-0.02, e * 0.16, 0.22, 0.52, 0.02, 0.11)
  k.of(M.plank, HUE2).box(-0.28, 0, 0.22, 0.02, 0.32, 0.11)
  for (const e of [1, -1]) limb(9, -0.02, e * 0.19, 0.16, () => spokes(k, -0.02, e * 0.19, 0.16, 0.16, 0.035))
  // What it brings: sacks, a round of bar stock, and something in a crate.
  k.of(M.cloth, '#d9c79a')
    .ball(-0.16, 0.06, 0.29, 0.075, 0.07, 0.085, 0, 0, 7)
    .ball(-0.15, -0.075, 0.285, 0.07, 0.065, 0.08, 0, 0, 7)
  k.of(M.plank, '#b98d56').box(0.03, 0.04, 0.23, 0.14, 0.14, 0.13)
  k.of(M.metal, '#c9ced6').bar([-0.24, -0.02, 0.37], [0.19, -0.05, 0.26], 0.035)
  k.of(M.plank, '#8a6844').box(0.17, 0, 0.23, 0.1, 0.34, 0.02)
})
const hull = (k: Mason, l: number, w: number, h: number, code: string, inside: string) => {
  const rib = (t: number): [number, number, number] => {
    const x = (t - 0.5) * l
    const q = Math.sin((Math.min(1, (1 - t) * 1.9 + 0.02) * Math.PI) / 2) * (t < 0.12 ? 0.78 + t * 1.8 : 1)
    return [x, (w / 2) * q, h * (0.82 + 0.5 * (t - 0.4) ** 2)]
  }
  const n = 8
  for (let i = 0; i < n; i++) {
    const [a, b] = [rib(i / n), rib((i + 1) / n)]
    for (const e of [1, -1]) {
      const p = (r: [number, number, number], low: boolean): [number, number, number] =>
        low ? [r[0] * 0.92, e * r[1] * 0.55, -0.1] : [r[0], e * r[1], r[2]]
      k.of(M.plank, code)
      if (e > 0) k.flat(p(b, true), p(a, true), p(a, false), p(b, false))
      else k.flat(p(a, true), p(b, true), p(b, false), p(a, false))
      k.of(M.wood, '#e6dcc4').bar(p(a, false), p(b, false), 0.03, 0.03)
    }
    k.of(M.plank, inside).flat(
      [a[0], -a[1] * 0.9, 0.05],
      [b[0], -b[1] * 0.9, 0.05],
      [b[0], b[1] * 0.9, 0.05],
      [a[0], a[1] * 0.9, 0.05],
    )
  }
  const a = rib(0)
  k.of(M.plank, code).flat(
    [a[0], a[1], a[2]],
    [a[0], -a[1], a[2]],
    [a[0] * 0.92, -a[1] * 0.55, -0.1],
    [a[0] * 0.92, a[1] * 0.55, -0.1],
  )
}
/** With two oars, and room for whoever has them. */
const rowing = model((k, limb) => {
  hull(k, 1.05, 0.42, 0.17, HUE, '#a9845a')
  k.of(M.plank, '#8a6844').box(-0.05, 0, 0.1, 0.11, 0.34, 0.02).box(0.28, 0, 0.1, 0.09, 0.26, 0.02)
  for (const e of [1, -1])
    limb(3, 0.05, e * 0.2, 0.17, () => {
      k.of(M.wood, '#c9a56e')
        .bar([0.03, e * 0.06, 0.24], [0.08, e * 0.52, 0.0], 0.02)
        .box(0.085, e * 0.54, -0.06, 0.05, 0.13, 0.02)
    })
})
const sailing = model((k, limb) => {
  hull(k, 1.7, 0.62, 0.27, HUE, '#a9845a')
  k.of(M.plank, HUE2).box(-0.5, 0, 0.12, 0.42, 0.36, 0.2)
  k.of(M.plank, '#7a5a3c').box(-0.5, 0, 0.32, 0.5, 0.44, 0.03)
  k.of(M.wood, '#8a6844').lathe(
    0.12,
    0,
    0,
    [
      [0.028, 0],
      [0.018, 1.75],
    ],
    7,
  )
  limb(12, 0.12, 0, 0.4, () => {
    k.of(M.wood, '#8a6844').bar([0.1, 0, 0.46], [-0.72, 0, 0.5], 0.03)
    for (let i = 0; i < 6; i++) {
      const [a, b] = [i / 6, (i + 1) / 6]
      const p = (t: number, s: number): [number, number, number] => [
        0.09 - 0.8 * (1 - t) * s,
        0.12 * Math.sin(s * 3) * (1 - t),
        0.5 + 1.18 * t,
      ]
      for (let j = 0; j < 4; j++)
        k.of(M.cloth, i % 2 ? '#f3ead6' : HUE).flat(p(a, j / 4), p(a, (j + 1) / 4), p(b, (j + 1) / 4), p(b, j / 4))
    }
    k.of(M.cloth, '#f3ead6').flat([0.16, 0, 0.42], [0.78, 0, 0.36], [0.17, 0, 1.45], [0.17, 0, 1.45])
  })
  k.of(M.cloth, '#d3472f').flat([0.12, 0, 1.76], [-0.1, 0, 1.79], [0.12, 0, 1.84], [0.12, 0, 1.84])
})
/** One wing's length is 1. */
const sails = model((k, limb) =>
  limb(9, 0, 0, 0, () => {
    k.of(M.wood, '#4d3826').lathe(
      0,
      0,
      -0.07,
      [
        [0.09, 0],
        [0.09, 0.14],
      ],
      8,
    )
    for (let q = 0; q < 4; q++) {
      const a = (q * Math.PI) / 2
      const [c, s] = [Math.cos(a), Math.sin(a)]
      k.on([0, 0, 0], [c, 0, s], [0, 1, 0], [-s, 0, c], () => {
        k.of(M.wood, '#6a4c30').bar([0, 0, 0], [1, 0, 0], 0.045)
        k.of(M.cloth, '#f1e8d4')
        for (let i = 0; i < 3; i++)
          k.flat(
            [0.2 + i * 0.265, 0.01, 0.02],
            [0.2 + (i + 1) * 0.265, 0.01, 0.02],
            [0.2 + (i + 1) * 0.265, 0.045, 0.25],
            [0.2 + i * 0.265, 0.045, 0.25],
          )
        k.of(M.wood, '#6a4c30')
        for (let i = 0; i <= 4; i++) k.bar([0.2 + i * 0.199, 0, 0.02], [0.2 + i * 0.199, 0.045, 0.26], 0.016)
        k.bar([0.2, 0.045, 0.255], [1, 0.045, 0.255], 0.018)
      })
    }
  }),
)
/** Under a stream: its radius is 1. */
const wheel = model((k, limb) =>
  limb(9, 0, 0, 0, () => {
    for (const y of [-0.14, 0.14]) spokes(k, 0, y, 0, 0.92, 0.05)
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      k.on([0, 0, 0], [Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)], () =>
        k.of(M.plank, '#7d5c3a').box(0.92, 0, -0.012, 0.2, 0.34, 0.025),
      )
    }
    k.of(M.wood, '#4d3826').bar([0, -0.24, 0], [0, 0.3, 0], 0.09)
  }),
)
const saw = model((k, limb) =>
  limb(9, 0, 0, 0, () => {
    k.of(M.metal, '#d5dade')
    for (let i = 0; i < 18; i++) {
      const [a, b, c] = [(i / 18) * Math.PI * 2, ((i + 1) / 18) * Math.PI * 2, ((i + 0.35) / 18) * Math.PI * 2]
      for (const y of [-0.006, 0.006])
        k.tri([0, y, 0], [Math.cos(a) * 0.2, y, Math.sin(a) * 0.2], [Math.cos(b) * 0.2, y, Math.sin(b) * 0.2]).tri(
          [Math.cos(a) * 0.2, y, Math.sin(a) * 0.2],
          [Math.cos(c) * 0.235, y, Math.sin(c) * 0.235],
          [Math.cos(b) * 0.2, y, Math.sin(b) * 0.2],
        )
    }
  }),
)
/** Two hands on a dial of radius 1: minutes are the instance itself, one mesh for each. */
const hand = model((k) => {
  k.of(M.metal, '#2a2622').bar([0, 0, -0.12], [0, 0, 0.92], 0.09, 0.03)
})
/** The first good part: a flange, bored and drilled, shining. */
const good = model((k) => {
  const ring = (z: number, r: number, h: number) =>
    k.lathe(
      0,
      0,
      z,
      [
        [r, 0],
        [r, h],
        [r - 0.03, h + 0.03],
        [0.16, h + 0.03],
        [0.16, 0],
      ],
      28,
      false,
    )
  k.of(M.metal, '#d8dde4')
  ring(-0.2, 0.42, 0.13)
  ring(-0.05, 0.27, 0.3)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    k.of(M.metal, '#3b3f46').lathe(
      Math.cos(a) * 0.345,
      Math.sin(a) * 0.345,
      -0.036,
      [
        [0.045, 0],
        [0, 0.002],
      ],
      10,
    )
  }
})
const bell = model((k, limb) =>
  limb(1, 0, 0, 0.12, () => {
    k.of(M.metal, '#b98a3a').lathe(
      0,
      0,
      -0.1,
      [
        [0.13, 0],
        [0.105, 0.05],
        [0.075, 0.14],
        [0.05, 0.19],
        [0, 0.2],
      ],
      12,
      false,
    )
    k.of(M.metal, '#4a4038').bar([0, 0, 0], [0, 0, -0.12], 0.03)
  }),
)
const butterfly = model((k, limb) => {
  k.of(M.paint, '#2a2622').box(0, 0, 0, 0.03, 0.006, 0.006)
  for (const e of [1, -1])
    limb(e > 0 ? 6 : 7, 0, 0, 0, () =>
      k
        .of(M.cloth, HUE)
        .flat([0.022, 0, 0.003], [0.026, e * 0.034, 0.003], [-0.012, e * 0.03, 0.003], [-0.016, 0, 0.003]),
    )
})

const MODELS = {
  lantern: () => lantern,
  board: () => board,
  cat: () => catAt(true),
  prowl: () => catAt(false),
  hen: () => hen,
  duck: () => duck,
  bird: () => bird,
  horse: () => horse,
  cart: () => cart,
  rowing: () => rowing,
  sailing: () => sailing,
  sails: () => sails,
  wheel: () => wheel,
  saw: () => saw,
  hand: () => hand,
  good: () => good,
  bell: () => bell,
  butterfly: () => butterfly,
}
export type Role = keyof typeof MODELS
export const ROLES = Object.keys(MODELS) as Array<Role>
const ROOM: Partial<Record<Role, number>> = { lantern: 160, bird: 90, hen: 60, duck: 40, butterfly: 40, hand: 48 }

const _p = new Vector3()
const _q = new Quaternion()
const _s = new Vector3()
const _m = new Matrix4()
const _e = new Euler(0, 0, 0, 'ZYX')
const _c = new Color()

/** Everybody who is on stage this frame. */
export class Cast {
  private lots = new Map<
    Role,
    { mesh: InstancedMesh; gait: InstancedBufferAttribute; hue: InstancedBufferAttribute; n: number }
  >()
  readonly group: Group
  readonly material: MeshStandardMaterial
  constructor(group: Group, material: MeshStandardMaterial) {
    this.group = group
    this.material = material
  }
  begin() {
    for (const l of this.lots.values()) l.n = 0
  }
  /** `z` turn, `tip` up and down, `roll` to the side. */
  add(
    role: Role,
    x: number,
    y: number,
    z: number,
    turn: number,
    size: number,
    hue: string,
    phase = 0,
    much = 0,
    pose = 0,
    seed = 0,
    tip = 0,
    roll = 0,
  ) {
    let l = this.lots.get(role)
    if (!l) {
      const room = ROOM[role] ?? 24
      const mesh = new InstancedMesh(MODELS[role]().clone(), this.material, room)
      mesh.frustumCulled = false
      mesh.castShadow = role !== 'butterfly' && role !== 'hand'
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      const gait = new InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(DynamicDrawUsage)
      const tint = new InstancedBufferAttribute(new Float32Array(room * 3), 3).setUsage(DynamicDrawUsage)
      mesh.geometry.setAttribute('aGait', gait)
      mesh.geometry.setAttribute('aHue', tint)
      this.group.add(mesh)
      this.lots.set(role, (l = { mesh, gait, hue: tint, n: 0 }))
    }
    if (l.n >= l.gait.count) return
    const i = l.n++
    l.mesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(roll, tip, turn)), _s.setScalar(size)))
    l.gait.setXYZW(i, phase, much, pose, seed)
    _c.set(hue)
    l.hue.setXYZ(i, _c.r, _c.g, _c.b)
  }
  end() {
    for (const l of this.lots.values()) {
      l.mesh.count = l.n
      l.mesh.visible = l.n > 0
      if (l.n)
        for (const a of [l.mesh.instanceMatrix, l.gait, l.hue]) {
          a.clearUpdateRanges()
          a.addUpdateRange(0, l.n * a.itemSize)
          a.needsUpdate = true
        }
    }
  }
  dispose() {
    for (const l of this.lots.values()) {
      l.mesh.geometry.dispose()
      l.mesh.dispose()
      this.group.remove(l.mesh)
    }
    this.lots.clear()
  }
}
