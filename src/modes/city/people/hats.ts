import { or } from '../../../core/must'
import { bone, Clay, egg, type Field, mix, type Shell, step, type V3 } from './clay.ts'
import type { Frame } from './frame.ts'
import type { Part } from './figure.ts'
import { wire } from './wire.ts'
import { EYE } from './head.ts'
import type { Cloth } from './wear.ts'

/* What goes on a head: hats, a shawl, glasses. In the head's own measure. */

/** `own`: whatever they wear where they come from, which is not made here; only room for it. */
export type Hat =
  | 'own'
  | 'cap'
  | 'hard'
  | 'chef'
  | 'beanie'
  | 'top'
  | 'police'
  | 'straw'
  | 'visor'
  | 'bucket'
  | 'helmet'
  | 'shawl'
  | 'flat'
  | 'flyer'
/** `perched`: goggles up on the cap. */
export type Glasses = 'round' | 'square' | 'shades' | 'safety' | 'goggles' | 'perched'
type Bit = Pick<Part, 'slot' | 'stuff' | 'tone' | 'cloth' | 'shell' | 'small'>
const { sqrt, abs, max, min, sin, cos, PI, atan2 } = Math
const C: V3 = [-0.016, 0, 0.187]
const R: V3 = [0.132, 0.119, 0.121]
const dome = (g: number, up = 0) => egg([C[0], 0, C[2] + up], [R[0] + g, R[1] + g, R[2] + g])
/** Where the edge of a hat runs: this high in front, sloping back. */
const RIM: Record<Hat, [number, number]> = {
  own: [0.226, 0.07],
  cap: [0.223, 0.06],
  hard: [0.222, 0.05],
  chef: [0.232, 0.12],
  beanie: [0.218, 0.2],
  top: [0.236, 0.08],
  police: [0.226, 0.08],
  straw: [0.226, 0.08],
  visor: [0.226, 0.08],
  bucket: [0.215, 0.06],
  helmet: [0.222, 0.1],
  shawl: [0.3, 0],
  flat: [0.228, 0.16],
  flyer: [0.3, 0],
}
const rim = (h: Hat, x: number) => RIM[h][0] + (x - 0.11) * RIM[h][1]
/** What of the hair has to go: all above the edge. */
export const hatline = (h: Hat): Field => (h === 'visor' ? (_, __, ___) => 1 : (x, _, z) => rim(h, x) + 0.004 - z)
const above =
  (h: Hat, off = 0): Field =>
  (x, _, z) =>
    rim(h, x) + off - z
const full = (clay: Clay, cell = 0.0105, r = 0.26, top = 0.5): Cloth => ({
  clay,
  from: [-r, -r, 0.13],
  to: [r, r, top],
  cell,
})
/** A brim from the edge of the hat out: how far, at an angle from the front, and how much it hangs. Its own few triangles, so that it stays thin. */
const brim = (h: Hat, out: (a: number) => number, droop: number, thick = 0.004, wide = PI): Shell => {
  const [p, q, idx]: [Array<number>, Array<number>, Array<number>] = [[], [], []]
  const [N, M] = [wide < PI ? 22 : 40, 5]
  const at = (a: number, t: number, side: number): V3 => {
    const far = out(a) * t - 0.012 * (1 - t)
    const [c, s] = [cos(a), sin(a)]
    const r = 1 / sqrt((c / (R[0] + 0.016)) ** 2 + (s / (R[1] + 0.016)) ** 2) + far
    const x = C[0] + r * c
    return [x, r * s, rim(h, x) + 0.006 - droop * max(0, far) ** 2 + side * thick * (1 - 0.5 * t)]
  }
  for (const side of [1, -1]) {
    for (let i = 0; i <= N; i++) {
      for (let j = 0; j <= M; j++) {
        const a = -wide + (i / N) * 2 * wide
        const t = j / M
        const o = at(a, t, side)
        const u = at(a + 0.02, t, side)
        const v = at(a, t + 0.02, side)
        const [d, e] = [
          [u[0] - o[0], u[1] - o[1], u[2] - o[2]],
          [v[0] - o[0], v[1] - o[1], v[2] - o[2]],
        ]
        const n = [e[1]! * d[2]! - e[2]! * d[1]!, e[2]! * d[0]! - e[0]! * d[2]!, e[0]! * d[1]! - e[1]! * d[0]!]
        const l = or(Math.hypot(n[0]!, n[1]!, n[2]!), 1)
        const w = n[2]! / l > 0 === side > 0 ? 1 / l : -1 / l
        p.push(...o)
        q.push(n[0]! * w, n[1]! * w, n[2]! * w)
      }
    }
  }
  const K = (N + 1) * (M + 1)
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < M; j++) {
      const [a, b] = [i * (M + 1) + j, (i + 1) * (M + 1) + j]
      idx.push(a, a + 1, b, b, a + 1, b + 1, K + a, K + b, K + a + 1, K + b, K + b + 1, K + a + 1)
    }
  }
  // The edge.
  for (let i = 0; i < N; i++) {
    const [a, b] = [i * (M + 1) + M, (i + 1) * (M + 1) + M]
    idx.push(a, K + a, b, b, K + a, K + b)
  }
  return { p: new Float32Array(p), n: new Float32Array(q), i: new Uint32Array(idx) }
}
const peak = (h: Hat, long: number, wide = 0.95) =>
  brim(h, (a) => long * max(0, 1 - (abs(a) / wide) ** 2.6), 2.6, 0.0036, wide)
const belt =
  (h: Hat, g: number, up: number, high: number, thick = 0.004): Field =>
  (x, y, z) => {
    const d = dome(g, 0.01)(x, y, z)
    return max(abs(d) - thick, abs(z - rim(h, x) - up) - high)
  }

export const hat = (h: Hat): Array<Bit> => {
  if (h === 'own') {
    return []
  }
  if (h === 'cap') {
    return [
      {
        slot: 'hat',
        stuff: 'cotton',
        cloth: full(
          new Clay()
            .add(dome(0.02, 0.008))
            .push((x, y) => {
              const a = atan2(y, x - C[0])
              return -0.0016 * max(0, 1 - abs(sin(a * 3)) * 9)
            })
            .keep(above('cap'))
            .add(egg([C[0], 0, 0.338], [0.012, 0.012, 0.007]), 0.003),
        ),
      },
      { slot: 'hat', tone: 0.72, stuff: 'cotton', shell: peak('cap', 0.088) },
    ]
  }
  if (h === 'beanie') {
    return [
      {
        slot: 'hat',
        stuff: 'knit',
        cloth: full(
          new Clay()
            .add(dome(0.023, 0.02))
            .push((x, y, z) => 0.0022 * sin(atan2(y, x - C[0]) * 30) * step(0.33, 0.28, z))
            .keep(above('beanie')),
        ),
      },
      {
        slot: 'hat',
        tone: 0.82,
        stuff: 'knit',
        cloth: full(
          new Clay().add((x, y, z) => {
            const d = dome(0.0265, 0.008)(x, y, z)
            const [p, q] = [abs(d) - 0.003, abs(z - rim('beanie', x) - 0.019) - 0.017]
            return sqrt(max(p, 0) ** 2 + max(q, 0) ** 2) + min(max(p, q), 0) - 0.005
          }),
          0.0095,
        ),
      },
    ]
  }
  if (h === 'hard') {
    return [
      {
        slot: 'hat',
        stuff: 'gloss',
        cloth: full(
          new Clay()
            .add(dome(0.029, 0.014))
            .add(bone([0.08, 0, 0.315], [-0.12, 0, 0.32], 0.022, 0.022), 0.012)
            .both((s) => bone([0.07, s * 0.045, 0.31], [-0.1, s * 0.045, 0.315], 0.012, 0.012), 0.01)
            .keep(above('hard')),
          0.0105,
        ),
      },
      {
        slot: 'hat',
        tone: 0.92,
        stuff: 'gloss',
        shell: brim('hard', (a) => 0.026 + 0.03 * max(0, cos(a)) ** 3, 2.2, 0.0045),
      },
    ]
  }
  if (h === 'chef') {
    const c = new Clay().add(bone([C[0] - 0.01, 0, 0.29], [C[0] - 0.014, 0, 0.36], 0.118, 0.122))
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 2 * PI + 0.2
      c.add(egg([C[0] - 0.016 + 0.082 * cos(a), 0.076 * sin(a), 0.405 + 0.01 * sin(i * 5)], [0.064, 0.064, 0.05]), 0.02)
    }
    c.add(egg([C[0] - 0.016, 0, 0.42], [0.09, 0.09, 0.05]), 0.03).keep((x, _, z) => 0.262 - z + x * 0)
    return [
      {
        slot: 'hat',
        stuff: 'cotton',
        cloth: { clay: c, from: [-0.2, -0.18, 0.24], to: [0.18, 0.18, 0.5], cell: 0.0125 },
      },
      {
        slot: 'hat',
        tone: 0.92,
        stuff: 'cotton',
        cloth: full(
          new Clay().add((x, y, z) => {
            const r = sqrt(((x - C[0] + 0.004) / 0.137) ** 2 + (y / 0.124) ** 2)
            return max(abs((r - 1) * 0.13) - 0.005, abs(z - 0.255 - x * 0.09) - 0.037)
          }),
          0.0105,
        ),
      },
    ]
  }
  if (h === 'top') {
    return [
      {
        slot: 'hat',
        stuff: 'silk',
        cloth: {
          ...full(
            new Clay()
              .add((x, y, z) => {
                const t = (z - 0.24) / 0.19
                const g = mix(1, 1.05, max(0, t) ** 2)
                const r = sqrt(((x - C[0]) / (0.136 * g)) ** 2 + (y / (0.124 * g)) ** 2)
                return max((r - 1) * 0.125, z - 0.43, rim('top', x) - z)
              })
              .push(() => 0.002),
            0.0115,
          ),
          to: [0.26, 0.26, 0.46],
        },
      },
      { slot: 'hat', stuff: 'silk', shell: brim('top', (a) => 0.045 + 0.008 * cos(2 * a), -3, 0.004) },
      {
        slot: 'hat',
        tone: 0.35,
        stuff: 'silk',
        cloth: full(
          new Clay().add((x, y, z) => {
            const r = sqrt(((x - C[0]) / 0.1385) ** 2 + (y / 0.1265) ** 2)
            return max(abs((r - 1) * 0.125) - 0.004, abs(z - rim('top', x) - 0.024) - 0.018)
          }),
          0.0095,
        ),
      },
    ]
  }
  if (h === 'police') {
    return [
      {
        slot: 'hat',
        stuff: 'cotton',
        cloth: full(
          new Clay()
            .add((x, y, z) => {
              const z0 = 0.292 + x * 0.16
              const r = sqrt(((x - C[0]) / 0.163) ** 2 + (y / 0.158) ** 2)
              const [p, q] = [(r - 1) * 0.155, abs(z - z0) - 0.012]
              return sqrt(max(p, 0) ** 2 + max(q, 0) ** 2) + min(max(p, q), 0) - 0.014
            })
            .add(egg([C[0], 0, 0.27], [0.142, 0.13, 0.03]), 0.02),
          0.0115,
        ),
      },
      {
        slot: 'hat',
        tone: 0.45,
        stuff: 'cotton',
        cloth: full(
          new Clay().add((x, y, z) => {
            const r = sqrt(((x - C[0]) / 0.147) ** 2 + (y / 0.134) ** 2)
            return max(abs((r - 1) * 0.135) - 0.005, abs(z - rim('police', x) - 0.018) - 0.022)
          }),
          0.0095,
        ),
      },
      { slot: 'white', tone: [0.012, 0.012, 0.014], stuff: 'gloss', shell: peak('police', 0.066) },
      {
        slot: 'white',
        tone: [0.72, 0.56, 0.2],
        stuff: 'metal',
        small: true,
        cloth: {
          clay: new Clay().add(egg([0.147, 0, 0.268], [0.008, 0.0155, 0.02])),
          from: [0.12, -0.03, 0.23],
          to: [0.17, 0.03, 0.3],
          cell: 0.006,
        },
      },
    ]
  }
  if (h === 'straw') {
    return [
      {
        slot: 'hat',
        stuff: 'knit',
        cloth: full(
          new Clay()
            .add(dome(0.018, 0.018))
            .add((x, y, z) => {
              const r = sqrt(((x - C[0]) / 0.105) ** 2 + (y / 0.095) ** 2)
              return max((r - 1) * 0.1, abs(z - 0.31) - 0.028)
            }, 0.03)
            .keep(above('straw')),
        ),
      },
      { slot: 'hat', tone: 0.96, stuff: 'knit', shell: brim('straw', (a) => 0.105 + 0.006 * sin(a * 3), 1.5, 0.0035) },
      { slot: 'extra', stuff: 'silk', cloth: full(new Clay().add(belt('straw', 0.0225, 0.022, 0.013)), 0.0095) },
    ]
  }
  if (h === 'bucket') {
    return [
      {
        slot: 'hat',
        stuff: 'cotton',
        cloth: full(
          new Clay()
            .add((x, y, z) => {
              const t = max(0, min(1, (0.335 - z) / 0.13))
              const g = mix(0.9, 1.04, t) + 0.24 * step(0.62, 1, t)
              const r = sqrt(((x - C[0]) / (0.142 * g)) ** 2 + (y / (0.129 * g)) ** 2)
              return max((r - 1) * 0.12, z - 0.33)
            })
            .push(() => 0.003)
            .keep((x, _, z) => rim('bucket', x) - 0.012 - z)
            .cut(dome(0.006, 0), 0.003),
          0.0115,
        ),
      },
    ]
  }
  if (h === 'helmet') {
    return [
      {
        slot: 'hat',
        stuff: 'gloss',
        cloth: full(
          new Clay()
            .add(dome(0.034, 0.012))
            .cut((x, y, z) => max(abs(abs(y) - 0.045) - 0.009, 0.285 - z, abs(x) - 0.09), 0.01)
            .cut((x, y, z) => max(abs(y) - 0.01, 0.285 - z, abs(x + 0.02) - 0.1), 0.01)
            .keep(above('helmet', -0.004), 0.012),
        ),
      },
      {
        slot: 'white',
        tone: [0.02, 0.02, 0.022],
        stuff: 'rubber',
        cloth: full(new Clay().add(dome(0.02, 0.01)).keep(above('helmet', 0.01))),
      },
    ]
  }
  if (h === 'flat') {
    return [
      {
        slot: 'hat',
        stuff: 'wool',
        cloth: full(
          new Clay()
            .add(dome(0.017, -0.006))
            .add((x, y, z) => egg([0.006, 0, 0.283 + x * 0.12], [0.162, 0.146, 0.036])(x, y, z), 0.035)
            .push((x, y, z) => 0.0015 * sin(atan2(y, x - C[0]) * 8) * step(0.27, 0.31, z))
            .keep(above('flat')),
          0.0115,
        ),
      },
      { slot: 'hat', tone: 0.78, stuff: 'wool', shell: peak('flat', 0.05, 0.85) },
    ]
  }
  if (h === 'flyer') {
    return [
      { slot: 'hat', stuff: 'leather', cloth: flyer() },
      {
        slot: 'hat',
        tone: 0.72,
        stuff: 'leather',
        cloth: {
          clay: new Clay()
            .both((s) => egg([-0.012, s * 0.128, 0.104], [0.036, 0.015, 0.042]))
            .both((s) => bone([0.0, s * 0.118, 0.07], [0.052, s * 0.05, -0.006], 0.0075, 0.0075), 0.012)
            .add(bone([0.052, 0.05, -0.006], [0.052, -0.05, -0.006], 0.0075, 0.0075), 0.006),
          from: [-0.07, -0.16, -0.03],
          to: [0.09, 0.16, 0.16],
          cell: 0.0095,
        },
      },
    ]
  }
  // A visor: a band, and a peak.
  return [
    {
      slot: 'hat',
      stuff: 'cotton',
      cloth: full(
        new Clay().add((x, y, z) => {
          const r = sqrt(((x - C[0]) / 0.146) ** 2 + (y / 0.133) ** 2)
          return max(abs((r - 1) * 0.135) - 0.005, abs(z - rim('visor', x) - 0.012) - 0.016)
        }),
        0.009,
      ),
    },
    { slot: 'hat', tone: 0.8, stuff: 'cotton', shell: peak('visor', 0.092) },
  ]
}

/** Cloth over the hair and round the neck, the face free. */
export const shawl = (f: Frame): Cloth => {
  const k = f.sort === 'kid' ? 0.86 : 1
  const c = new Clay()
    .add(dome(0.019, 0.004))
    .add(egg([-0.006, 0, 0.11], [0.112, 0.121, 0.12]), 0.05)
    .add(bone([-0.012, 0, 0.03], [-0.012, 0, -0.06], 0.088 * k, 0.086 * k), 0.05)
    .add(egg([0.006, 0, -0.095], [0.122 * k, 0.15 * k, 0.062]), 0.05)
  c.cut(egg([0.15, 0, 0.118], [0.112, 0.083, 0.119]), 0.012)
  c.push(
    (x, y, z) =>
      0.0028 * sin(z * 95 + y * 40 + 2.4 * sin(y * 16 + x * 9)) * step(0.05, -0.02, z) +
      0.0018 * sin((z + abs(y) * 1.4) * 110) * step(0.02, -0.06, x),
  )
  return { clay: c, from: [-0.2, -0.2, -0.2], to: [0.18, 0.2, 0.36], cell: 0.0115 }
}

/** Leather all round, down over the ears and the back of the neck, the face free. */
export const flyer = (): Cloth => {
  const c = new Clay()
    .add(dome(0.014, 0.002))
    .add(egg([-0.014, 0, 0.1], [0.117, 0.121, 0.118]), 0.05)
    .cut(egg([0.15, 0, 0.108], [0.115, 0.09, 0.13]), 0.01)
  // Sewn from three pieces.
  c.push((_, y, z) => 0.003 * Math.exp(-(((abs(y) - 0.045) / 0.006) ** 2)) * step(0.2, 0.24, z))
  return { clay: c, from: [-0.18, -0.17, -0.06], to: [0.15, 0.17, 0.35], cell: 0.0105 }
}
/** Two panes in rings and a strap round the cap. */
const goggles = (f: Frame, up: boolean): Array<Bit> => {
  const [t, z0] = up ? [0.72, 0.268] : [0.02, EYE[2]]
  const r = 0.0345
  // The strap lies on the cap, wherever that is.
  const cap = flyer().clay.field
  const strap = Array.from({ length: 19 }, (_, i): V3 => {
    const a = (up ? 0.62 : 0.86) + (i / 18) * (2 * PI - (up ? 1.24 : 1.72))
    let [n, m] = [0.05, 0.2]
    const at = (q: number): V3 => {
      const x = C[0] + q * cos(a)
      return [x, q * sin(a), z0 + (up ? -0.16 : 0.1) * (0.06 - x)]
    }
    for (let k = 0; k < 12; k++) {
      const q = (n + m) / 2
      if (cap(...at(q)) < 0) {
        n = q
      } else {
        m = q
      }
    }
    return at(n + 0.003)
  })
  const l: Array<Bit> = [{ slot: 'white', tone: [0.05, 0.032, 0.022], stuff: 'leather', shell: wire(strap, 0.0095) }]
  for (const s of [1, -1]) {
    const [a, b] = [s * 0.24, t]
    const n: V3 = [cos(a) * cos(b), sin(a) * cos(b), sin(b)]
    const [u, v]: [V3, V3] = [
      [-sin(a), cos(a), 0],
      [-cos(a) * sin(b), -sin(a) * sin(b), cos(b)],
    ]
    const o: V3 = up ? [0.066, s * 0.043, z0 + 0.018] : [EYE[0] + f.eye + 0.007, s * 0.0465, z0]
    const at = (k: number, w: number, d: number): V3 => {
      const [c, q] = [cos(k) * w, sin(k) * w * 0.86]
      return [
        o[0] + u[0] * c + v[0] * q + n[0] * d,
        o[1] + u[1] * c + v[1] * q + n[1] * d,
        o[2] + u[2] * c + v[2] * q + n[2] * d,
      ]
    }
    const m = 18
    const loop = Array.from({ length: m }, (_, i) => at((i / m) * 2 * PI, r, 0.004))
    const [p, q, i]: [Array<number>, Array<number>, Array<number>] = [[...at(0, 0, 0.012)], [...n], []]
    loop.forEach((_, k) => {
      const w = at((k / m) * 2 * PI, r, 0.004)
      p.push(...w)
      q.push(...[0, 1, 2].map((e) => n[e]! + (w[e]! - o[e]!) * 7))
      i.push(0, k + 1, ((k + 1) % m) + 1)
    })
    l.push(
      { slot: 'white', tone: [0.62, 0.44, 0.17], stuff: 'metal', shell: wire(loop, 0.0068, true) },
      {
        slot: 'white',
        tone: [0.03, 0.055, 0.075],
        stuff: 'gloss',
        shell: { p: new Float32Array(p), n: new Float32Array(q), i: new Uint32Array(i) },
      },
    )
    // The cup it sits in.
    l.push({
      slot: 'white',
      tone: [0.06, 0.038, 0.026],
      stuff: 'leather',
      shell: wire(
        Array.from({ length: m }, (_, k) => at((k / m) * 2 * PI, r * 0.98, -0.007)),
        0.0085,
        true,
      ),
    })
  }
  l.push({
    slot: 'white',
    tone: [0.05, 0.032, 0.022],
    stuff: 'leather',
    shell: wire(
      up
        ? [
            [0.083, 0.02, z0 + 0.022],
            [0.087, 0, z0 + 0.024],
            [0.083, -0.02, z0 + 0.022],
          ]
        : [
            [EYE[0] + f.eye + 0.01, 0.017, z0 + 0.006],
            [EYE[0] + f.eye + 0.018, 0, z0 + 0.01],
            [EYE[0] + f.eye + 0.01, -0.017, z0 + 0.006],
          ],
      0.005,
    ),
  })
  return l
}

export const specs = (f: Frame, g: Glasses): Array<Bit> => {
  if (g === 'goggles' || g === 'perched') {
    return goggles(f, g === 'perched')
  }
  const r = f.eye * 1.36
  const flat = g === 'shades' || g === 'safety' ? 0.78 : g === 'square' ? 0.8 : 1
  const n = g === 'round' ? 1 : 0.5
  // Bent round the face a little.
  const X = (y: number) => EYE[0] + f.eye + 0.0135 - y * y * 3.4
  const w = g === 'round' ? 0.0021 : g === 'safety' ? 0.0022 : 0.0034
  const l: Array<Bit> = []
  const ink: Bit = {
    tone: g === 'round' ? [0.42, 0.31, 0.13] : g === 'safety' ? [0.5, 0.52, 0.55] : [0.02, 0.014, 0.012],
    stuff: g === 'round' ? 'metal' : 'gloss',
    slot: 'white',
  }
  const m = 28
  for (const s of [1, -1]) {
    const loop = Array.from({ length: m }, (_, i): V3 => {
      const a = (i / m) * 2 * PI
      const [c, q] = [cos(a), sin(a)]
      const y = EYE[1] + 0.001 + Math.sign(c) * abs(c) ** n * r * (n < 1 ? 1.06 : 1)
      return [X(y), s * y, EYE[2] - 0.002 + Math.sign(q) * abs(q) ** n * r * flat]
    })
    l.push(
      { ...ink, shell: wire(loop, w, true) },
      {
        ...ink,
        shell: wire(
          [
            [X(0.09) - 0.001, s * 0.0905, EYE[2] + 0.007],
            [0.06, s * 0.105, EYE[2] + 0.008],
            [0.02, s * 0.115, EYE[2] + 0.007],
            [-0.014, s * 0.122, EYE[2] + 0.002],
          ],
          0.0024,
        ),
      },
    )
    if (g === 'shades') {
      const p: Array<number> = [X(EYE[1]), s * EYE[1], EYE[2]]
      const q: Array<number> = [1, 0, 0]
      const i: Array<number> = []
      loop.forEach((v, k) => {
        p.push(...v)
        q.push(0.96, (v[1] - s * EYE[1]) * 6, (v[2] - EYE[2]) * 6)
        const [a, b] = [k + 1, ((k + 1) % m) + 1]
        if (s > 0) {
          i.push(0, a, b)
        } else {
          i.push(0, b, a)
        }
      })
      l.push({
        slot: 'white',
        tone: [0.016, 0.018, 0.024],
        stuff: 'gloss',
        shell: { p: new Float32Array(p), n: new Float32Array(q), i: new Uint32Array(i) },
      })
    }
  }
  const y = EYE[1] - r * 0.98
  l.push({
    ...ink,
    shell: wire(
      [
        [X(y), -y, EYE[2] + 0.008],
        [X(0) + 0.002, 0, EYE[2] + 0.012],
        [X(y), y, EYE[2] + 0.008],
      ],
      w,
    ),
  })
  return l
}
