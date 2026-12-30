/* Bridges built from blocks, digits, chains and dials: the toolbox kinds. */
import { lamp, MATTE, METAL, SMOOTH, type Style } from '../render/kit'
import { beam, flat, type Model, round, type V2, type V3 } from './model'
import { abutment, along, BRIGHT, CONCRETE, deck, fences, foot, PAINT, planks, WOODS } from './shapes'
import type { Kind } from './span'
import { TAU, bow, clamp, over, sin2, steps } from './kind-tools'

// ---------------------------------------------------------------- the toolbox

/** A block with crisp edges, lapped so flat that it shines. */
const lapped = (m: Model, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, i = 0) =>
  m.box(x0, x1, y0, y1, z0, z1, ['#c3c9cd', '#b3babf', '#ccd1d4', '#a9b1b7'][Math.abs(i) % 4]!, BRIGHT)
export const blocks: Kind = {
  id: 'blocks',
  icon: 'wall',
  names: ['Gauge Block Bridge (Grade 0)', 'Wrung Together Bridge', 'Stack-Up Bridge'],
  loads: ['road', 'feet'],
  long: [3, 16],
  deep: [0, 12],
  home: { swarf: 4, downtown: 1, glow: 0.6, volcano: 0.5, else: 0.25 },
  rise: () => 0,
  legs: (s) => ({ ways: s.long < 5.2 && s.deep < 2 ? [[s.long / 2], []] : steps(s, 3.4), pair: false, wide: 0.7 }),
  draw: (w, s, z) => {
    const m = w.still
    const at = [0, ...w.at, s.long]
    // Long blocks from pier to pier, each with its size on it.
    for (let i = 1; i < at.length; i++) {
      const [a, b] = [at[i - 1]! - (i === 1 ? 0.35 : 0), at[i]! + (i === at.length - 1 ? 0.35 : 0)]
      lapped(m, a + 0.008, b - 0.008, -s.half, s.half, -0.32, -0.022, i)
      for (const e of [-1, 1]) {
        lapped(m, a + 0.008, b - 0.008, e * (s.half + 0.07) - 0.07, e * (s.half + 0.07) + 0.07, -0.42, 0.2, i + 2)
        m.near(() => digits(m, (a + b) / 2, e * (s.half + 0.142), -0.2, e, (((b - a) * 5) / 1).toFixed(3), 0.2))
      }
    }
    // The piers: whatever adds up to the right height, down to one thin one.
    for (const x of w.at) {
      let low = foot(w, s, x, 0, 0.6, s.half * 2 - 0.2, '#8f979c', BRIGHT)
      const top = -0.32
      const sizes = [2.2, 1.6, 1.1, 0.8, 0.5, 0.35, 0.22, 0.12, 0.07]
      for (let i = 0; top - low > 0.01 && i < 40; i++) {
        const h = Math.min(top - low, sizes.find((q) => q <= top - low + 1e-6) ?? top - low)
        const o = 0.03 * Math.sin(i * 4.1 + x)
        lapped(m, x - 0.3 + o, x + 0.3 + o, -s.half + 0.12, s.half - 0.12, low + 0.004, low + h - 0.004, i)
        if (h > 0.3) {
          m.near(() => {
            for (const e of [-1, 1]) {
              digits(
                m,
                x + o,
                e * (s.half - 0.118),
                low + h / 2 - 0.05,
                e,
                (h * 5).toFixed(h > 1 ? 1 : 3),
                Math.min(0.16, h * 0.34),
              )
            }
          })
        }
        low += h
      }
    }
    if (s.load === 'feet') {
      m.box(0, s.long, -s.half + 0.03, s.half - 0.03, -0.021, 0, '#8d979d', [0, 0, 0.5, 0.5])
    }
    for (const x of [0.2, ...w.at, s.long - 0.2]) {
      for (const e of [-1, 1]) {
        m.box(
          x - 0.05,
          x + 0.05,
          e * (s.half + 0.07) - 0.05,
          e * (s.half + 0.07) + 0.05,
          0.2,
          0.26,
          '#fff2cf',
          lamp(6, 0.15),
        )
        w.light(x, e * s.half * 0.6, z(x), 1.4)
      }
    }
  },
}
/** Figures like on a drawing: seven bars each. `side`: which way they look, -1 to the right of the way and 1 to the left. */
const SEGMENTS: Record<string, string> = {
  0: 'abcdef',
  1: 'bc',
  2: 'abged',
  3: 'abgcd',
  4: 'fgbc',
  5: 'afgcd',
  6: 'afgedc',
  7: 'abc',
  8: 'abcdefg',
  9: 'abcdfg',
  '-': 'g',
}
export const digits = (
  m: Model,
  x: number,
  y: number,
  z: number,
  side: number,
  text: string,
  high: number,
  color = '#20272b',
  style: Readonly<Style> = MATTE,
) => {
  const w = high * 0.5
  const t = high * 0.12
  const wide = Array.from(text).reduce((n, c) => n + (c === '.' ? 0.3 : 0.78) * high, 0)
  let at = -wide / 2
  for (const c of text) {
    if (c === '.') {
      bit(at + 0.06 * high, 0, t, t)
      at += 0.3 * high
      continue
    }
    for (const g of SEGMENTS[c] ?? '') {
      if (g === 'a') {
        bit(at, high - t, w, t)
      }
      if (g === 'g') {
        bit(at, (high - t) / 2, w, t)
      }
      if (g === 'd') {
        bit(at, 0, w, t)
      }
      if (g === 'f') {
        bit(at, high / 2, t, high / 2)
      }
      if (g === 'e') {
        bit(at, 0, t, high / 2)
      }
      if (g === 'b') {
        bit(at + w - t, high / 2, t, high / 2)
      }
      if (g === 'c') {
        bit(at + w - t, 0, t, high / 2)
      }
    }
    at += 0.78 * high
  }
  function bit(u: number, v: number, a: number, b: number) {
    const [p, q] = side < 0 ? [x + u, x + u + a] : [x - u - a, x - u]
    const e = y + side * 0.003
    if (side < 0) {
      m.quad([p, e, z + v], [q, e, z + v], [q, e, z + v + b], [p, e, z + v + b], color, style)
    } else {
      m.quad([q, e, z + v], [p, e, z + v], [p, e, z + v + b], [q, e, z + v + b], color, style)
    }
  }
}
export const parallel: Kind = {
  id: 'clamp',
  icon: 'pipe-wrench',
  names: ['Parallel Crossing', "Toolmaker's Crossing"],
  loads: ['road', 'feet'],
  long: [3.6, 15],
  deep: [0, 60],
  home: { swarf: 3.4, downtown: 0.9, volcano: 0.5, desert: 0.35, else: 0.22 },
  rise: (t, s) => sin2(Math.min(0.2, s.long * 0.015))(t),
  draw: (w, s, z) => {
    const m = w.still
    const high = over(s) + 0.42
    const y = s.half + 0.16
    // Two jaws lie along the bridge, one on each side, with the noses cut off at one end. Two screws hold them together, high enough for a bus.
    const jaw: Array<V2> = [
      [-0.35, -0.3],
      [s.long + 0.35, -0.3],
      [s.long + 0.35, 0.12],
      [s.long - 0.5, 0.5],
      [s.long * 0.8, high],
      [s.long * 0.08, high],
      [-0.35, high * 0.62],
    ]
    const steelBlue = s.biome === 'swarf' ? '#8f9aa3' : '#77838c'
    const n = Math.max(1, Math.round(s.long / 2.6))
    const holes = Array.from({ length: n }, (_, i): Array<V2> => {
      const c = s.long * 0.16 + (s.long * 0.56 * (i + 0.5)) / n
      const r = Math.min((s.long * 0.56) / n / 2 - 0.12, high * 0.3)
      return Array.from({ length: 18 }, (_, k): V2 => [
        c + Math.cos((k / 18) * TAU) * r,
        high * 0.46 + Math.sin((k / 18) * TAU) * Math.min(r, high * 0.3),
      ])
    })
    for (const e of [-1, 1]) {
      m.slab(jaw, e * y - 0.1, e * y + 0.1, steelBlue, BRIGHT, { holes, edge: '#a5aeb5', inside: '#5b666e' })
      m.near(() => digits(m, s.long * 0.9, e * (y + 0.102), 0.02, e, '6', 0.2))
      for (const x of [0, s.long]) {
        m.box(x - 0.26, x + 0.26, e * y - 0.16, e * y + 0.16, -0.6, -0.28, CONCRETE, SMOOTH)
      }
    }
    const screws: Array<[number, number]> = [
      [s.long * 0.13, 1],
      [s.long * 0.76, -1],
    ]
    for (const [x, e] of screws) {
      const h = high - 0.16
      m.rod([x, -y - 0.35, h], [x, y + 0.35, h], 0.062, '#9ba3a8', BRIGHT, 10)
      m.near(() => {
        for (let q = -y + 0.14; q < y - 0.12; q += 0.045) {
          m.rod([x, q, h], [x, q + 0.02, h], 0.076, '#7f888e', BRIGHT, 10)
        }
      })
      // The knob, with a knurl, and a pin through it.
      m.cone([x, e * (y + 0.28), h], [x, e * (y + 0.86), h], 0.17, 0.17, '#59636b', [0, 0, 4.4, 0.5], 14).cone(
        [x, e * (y + 0.86), h],
        [x, e * (y + 0.93), h],
        0.17,
        0.12,
        '#8b959c',
        BRIGHT,
        14,
      )
      m.rod([x - 0.32, e * (y + 0.62), h], [x + 0.32, e * (y + 0.62), h], 0.026, '#c3c9cc', BRIGHT, 6)
      m.ball(x - 0.32, e * (y + 0.62), h, 0.045, '#c3c9cc', BRIGHT).ball(
        x + 0.32,
        e * (y + 0.62),
        h,
        0.045,
        '#c3c9cc',
        BRIGHT,
      )
      m.bulb(x, 0, h - 0.12, 0.07, '#ffe2a8', 8)
      w.light(x, 0, z(x), 2)
    }
    deck(m, s, z, 0, s.long, 0.12, '#6d7479')
    for (let x = 0.5; x < s.long; x += 0.9) {
      m.sweep(
        [
          [x, -y, z(x) - 0.2],
          [x, y, z(x) - 0.2],
        ],
        beam(0.1, 0.14),
        '#59636b',
        PAINT,
      )
    }
    if (s.load === 'feet') {
      planks(m, (x) => z(x) + 0.012, 0, s.long, s.half, WOODS)
    }
    fences(m, s, z, 0.1, s.long - 0.1, 'cable', '#4a545b')
    for (let x = 1; x < s.long; x += 2.2) {
      w.light(x, 0, z(x), 1.1)
    }
    abutment(m, s)
  },
}
export const chain: Kind = {
  id: 'chain',
  icon: 'link',
  names: ['Master Link Bridge', 'Roller Chain Bridge (40-1)'],
  loads: ['feet', 'road'],
  long: [5, 26],
  deep: [1, 90],
  home: { swarf: 3.4, downtown: 0.8, volcano: 1.3, desert: 0.5, glow: 0.4, else: 0.3 },
  rise: (t, s) => (s.load === 'road' ? sin2(0.15)(t) : -bow(Math.min(0.5, s.long * 0.03))(t)),
  draw: (w, s, z) => {
    const m = w.still
    const y = s.half + 0.16
    const r = clamp(0.4 + s.long * 0.022, 0.45, 0.85)
    const high = over(s) * 0.55 + r
    const low = Math.max(z(s.long / 2) + 0.24, high - s.long * 0.16)
    const at = hangLine([0, high + r], [s.long, high + r], low)
    // Links of equal length along the curve.
    const pitch = clamp(s.long * 0.05, 0.3, 0.46)
    const pins: Array<V2> = [at(0)]
    for (let t = 0; t < 1;) {
      const p = pins[pins.length - 1]!
      while (t < 1 && Math.hypot(at(t)[0] - p[0], at(t)[1] - p[1]) < pitch) {
        t += 0.0015
      }
      pins.push(at(Math.min(1, t)))
    }
    const plate = (a: V2, b: V2, k: number, e: number, c: string) => {
      const [dx, dz] = [(b[0] - a[0]) / pitch, (b[1] - a[1]) / pitch]
      const g = pitch * 0.36
      const side = (q: number): Array<V2> =>
        (
          [
            [a[0], a[1]],
            [b[0], b[1]],
          ] as const
        ).flatMap(([u, v], i) =>
          Array.from({ length: 6 }, (_, j): V2 => {
            const t = Math.PI / 2 + (i !== 0 ? Math.PI : 0) + (j / 5) * Math.PI
            const [p, o] = [Math.cos(t) * q, Math.sin(t) * q]
            return [u + p * dx - o * dz, v + p * dz + o * dx]
          }),
        )
      m.slab(side(g), e + k - 0.016, e + k + 0.016, c, BRIGHT)
    }
    for (const e of [-y, y]) {
      for (let i = 0; i + 1 < pins.length; i++) {
        const out = i % 2 !== 0 ? 0.125 : 0.085
        for (const k of [-out, out]) {
          plate(pins[i]!, pins[i + 1]!, k, e, i % 2 !== 0 ? '#8b949a' : '#6f7a82')
        }
      }
      for (const [i, [x, h]] of pins.entries()) {
        m.rod([x, e - 0.08, h], [x, e + 0.08, h], pitch * 0.26, '#b9c0c4', BRIGHT, 10).rod(
          [x, e - 0.155, h],
          [x, e + 0.155, h],
          pitch * 0.12,
          '#cfd4d6',
          BRIGHT,
          7,
        )
        if (i !== 0 && i < pins.length - 1 && h - z(x) > 0.1) {
          m.rod([x, e, z(x) - 0.08], [x, e, h - pitch * 0.2], 0.017, '#8d979d', METAL, 5)
          if (i % 2 !== 0) {
            m.bulb(x, e + Math.sign(e) * 0.18, h, 0.034, '#ffe2a8', 5, 0.1)
          }
        }
      }
      // It ends on a wheel at each bank, with teeth, on a stand of its own.
      for (const x of [0, s.long]) {
        const t = Math.round((TAU * r) / pitch)
        const gear = Array.from({ length: t * 4 }, (_, i): V2 => {
          const a = ((i + 0.5) / (t * 4)) * TAU
          const q = r - pitch * 0.2 + (i % 4 === 1 || i % 4 === 2 ? pitch * 0.3 : 0)
          return [x + Math.cos(a) * q, high + Math.sin(a) * q]
        })
        const hole = (cx: number, cz: number, q: number) =>
          Array.from({ length: 12 }, (_, i): V2 => [
            cx + Math.cos((i / 12) * TAU) * q,
            cz + Math.sin((i / 12) * TAU) * q,
          ])
        m.slab(gear, e - 0.07, e + 0.07, '#a4602c', [0, 0, 0.4, 0.5], {
          holes: [0, 1, 2, 3, 4].map((i) =>
            hole(x + Math.cos(i * 1.257 + 0.3) * r * 0.52, high + Math.sin(i * 1.257 + 0.3) * r * 0.52, r * 0.17),
          ),
          edge: '#c58a4a',
        })
        m.rod([x, e - 0.17, high], [x, e + 0.17, high], 0.1, '#d3d8da', BRIGHT, 12)
        for (const k of [-0.13, 0.13]) {
          m.slab(
            [
              [x - 0.4, -0.05],
              [x + 0.4, -0.05],
              [x + 0.09, high + 0.12],
              [x - 0.09, high + 0.12],
            ],
            e + k - 0.025,
            e + k + 0.025,
            '#4c565d',
            PAINT,
          )
        }
        m.box(x - 0.5, x + 0.5, e - 0.22, e + 0.22, -0.45, -0.03, CONCRETE, SMOOTH)
      }
    }
    deck(m, s, z, 0, s.long, 0.08, '#5e686f', PAINT)
    for (let x = 0.3; x < s.long; x += 0.5) {
      m.bar([x, -y, z(x) - 0.12], [x, y, z(x) - 0.12], 0.06, 0.07, '#4c565d', PAINT)
    }
    if (s.load === 'feet') {
      planks(m, (x) => z(x) + 0.012, 0, s.long, s.half, ['#7f8a91', '#8a959b', '#75808a'])
    }
    fences(m, s, z, 0.5, s.long - 0.5, 'cable', '#5e686f')
    for (let x = 0.8; x < s.long; x += 2) {
      w.light(x, 0, z(x), 1.3)
    }
  },
}
/** The same curve as `hang`, flat. */
const hangLine = (a: V2, b: V2, low: number) => {
  const [p, q] = [Math.sqrt(Math.max(0, a[1] - low)), Math.sqrt(Math.max(0, b[1] - low))]
  return (t: number): V2 => {
    const v = t * (p + q) - p
    return [a[0] + (b[0] - a[0]) * t, low + v * v]
  }
}

export const dial: Kind = {
  id: 'dial',
  icon: 'target',
  names: ['Dial It In Bridge', 'Total Indicator Bridge (TIR 0.01)'],
  loads: ['road', 'feet'],
  long: [7, 30],
  deep: [0, 90],
  home: { swarf: 3, downtown: 1.1, glow: 0.7, coast: 0.4, else: 0.2 },
  rise: (t, s) => sin2(Math.min(0.35, s.long * 0.02))(t),
  legs: (s) => ({
    ways: [[s.long / 2], [s.long * 0.44], [s.long * 0.56], [-0.5], [s.long + 0.5]],
    pair: true,
    wide: 0.62,
  }),
  draw: (w, s, z) => {
    const m = w.still
    const x = w.at[0]!
    const r = clamp(s.half + 0.12, 0.75, 1.75)
    const y = s.half + 0.22
    const c = over(s) + 0.36 + r + Math.max(0, z(x))
    // The stem comes down past the road on both sides, and stands on its points.
    for (const e of [-1, 1]) {
      const low = foot(w, s, x, e * y, 0.34, 0.34, '#8d979d', BRIGHT)
      m.cone([x, e * y, low], [x, e * y, low + 0.24], 0.05, 0.15, '#d9dee0', BRIGHT, 12)
      m.rod([x, e * y, low + 0.22], [x, e * y, Math.max(low + 0.3, z(x) - 0.3)], 0.11, '#b9c1c6', BRIGHT, 12)
      m.rod(
        [x, e * y, Math.max(low + 0.3, z(x) - 0.3) - 0.02],
        [x, e * Math.min(y, r * 0.86), c - r * 0.35],
        0.16,
        '#8d979e',
        BRIGHT,
        12,
      )
    }
    // The clock: a rim you can turn, a white face on both sides, and a needle that shows how much is going over.
    m.cone([x - 0.17, 0, c], [x + 0.17, 0, c], r, r, '#99a2a8', BRIGHT, 36)
    for (const e of [-1, 1]) {
      m.sweep(
        Array.from({ length: 37 }, (_, i): V3 => [
          x + e * 0.18,
          Math.cos((i / 36) * TAU) * r * 0.97,
          c + Math.sin((i / 36) * TAU) * r * 0.97,
        ]),
        round(0.06, 5),
        '#c9cfd3',
        BRIGHT,
        { soft: true, open: true },
      )
      m.cone([x + e * 0.17, 0, c], [x + e * 0.185, 0, c], r * 0.93, r * 0.92, '#f6f3ea', lamp(0.9, 0.05), 36)
      const mark = (a: number, r0: number, r1: number, t: number, col: string) => {
        const [cs, sn] = [Math.sin(a), Math.cos(a)]
        m.bar([x + e * 0.19, cs * r0, c + sn * r0], [x + e * 0.19, cs * r1, c + sn * r1], 0.006, t, col, MATTE, [
          e,
          0,
          0,
        ])
      }
      for (let i = 0; i < 50; i++) {
        if (i % 5 === 0) {
          mark((i / 50) * TAU, r * 0.7, r * 0.88, r * 0.03, '#1c2226')
        }
      }
      m.near(() => {
        for (let i = 0; i < 50; i++) {
          if (i % 5 !== 0) {
            mark((i / 50) * TAU, r * 0.79, r * 0.88, r * 0.014, '#1c2226')
          }
        }
      })
      mark(0.35, r * 0.9, r * 1.04, r * 0.07, '#d8402c')
      mark(-0.35, r * 0.9, r * 1.04, r * 0.07, '#d8402c')
      for (let i = 1; i < 6; i++) {
        m.bulb(x + e * 0.2, Math.cos((i / 6) * Math.PI) * r, c + Math.sin((i / 6) * Math.PI) * r, 0.03, '#fff2cf', 5)
      }
    }
    const needle = w.part(
      ...[0, Math.PI].map((round) => ({
        how: 'needle' as const,
        at: [x + (round !== 0 ? -0.21 : 0.21), 0, c] satisfies V3,
        far: -1,
        round,
      })),
    )
    needle
      .bar([0, 0, -r * 0.2], [0, 0, r * 0.76], r * 0.05, 0.014, '#161b1f', MATTE, [1, 0, 0])
      .rod([-0.02, 0, 0], [0.02, 0, 0], r * 0.075, '#c23a28', PAINT, 12)
    m.rod([x, 0, c + r - 0.05], [x, 0, c + r + 0.42], 0.1, '#b9c1c6', BRIGHT, 12)
      .ball(x, 0, c + r + 0.46, 0.13, '#c23a28', PAINT, 10)
      .bulb(x, 0, c + r + 0.64, 0.06, '#ff4a35', 8, 0.25)
    // Stays from the rim to the deck, on both sides of it.
    deck(m, s, z, 0, s.long, 0.12, '#7a848a', PAINT)
    for (const [end, k] of [
      [s.long, 1],
      [0, -1],
    ] as const) {
      const n = Math.max(0, Math.round(Math.abs(end - x) / 1.15))
      for (let i = 1; i <= n; i++) {
        const t = x + (end - x) * (i / (n + 0.3))
        const a = 0.25 + (0.95 * i) / n
        for (const e of [-1, 1]) {
          m.rod(
            [x + k * 0.1, e * Math.cos(a) * r, c + Math.sin(a) * r],
            [t, e * (s.half + 0.04), z(t)],
            0.016,
            '#cdd3d6',
            METAL,
            4,
          )
        }
      }
    }
    for (const e of [-1, 1]) {
      m.sweep(along(z, 0, s.long, e * (s.half + 0.04), -0.08), flat(0.1, 0.18), '#8d979e', BRIGHT)
    }
    abutment(m, s)
    if (s.load === 'feet') {
      planks(m, (q) => z(q) + 0.012, 0, s.long, s.half, WOODS)
    }
    fences(m, s, z, 0, s.long, 'cable', '#5d676e')
    for (let q = 1; q < s.long; q += 2) {
      w.light(q, 0, z(q), 1.4)
    }
  },
}
