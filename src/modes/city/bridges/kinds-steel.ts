/* Steel bridges: trusses, arches, suspension and cable-stayed. */
import { lamp, METAL, PLANKS, SMOOTH } from '../render/kit'
import { beam, flat, mix, type Model, round, type V3 } from './model'
import {
  abutment,
  along,
  arc,
  BRIGHT,
  CONCRETE,
  deck,
  fences,
  foot,
  GLASS,
  hang,
  IRON,
  lamps,
  type Line,
  PAINT,
  pier,
  planks,
  track,
  WOODS,
} from './shapes'
import type { Kind, Span, Works } from './span'
import { bow, clamp, over, sin2, steel, steps } from './kind-tools'

// ---------------------------------------------------------------- steel

const PANEL = 1.15
/** Two walls of triangles with the way between them. `low`: they end below your chin. */
const trussWork = (m: Model, s: Span, z: Line, x0: number, x1: number, high: number, color: string, roof: boolean) => {
  const n = Math.max(2, Math.round((x1 - x0) / PANEL / 2) * 2)
  const at = (i: number) => x0 + ((x1 - x0) * i) / n
  const y = s.half + 0.08
  for (const e of [-y, y]) {
    m.sweep(along(z, x0, x1, e, -0.06), flat(0.11, 0.13), color, PAINT)
    m.sweep(along(z, at(1), at(n - 1), e, high), flat(0.12, 0.12), color, PAINT)
    const [low, top] = [(i: number): V3 => [at(i), e, z(at(i)) - 0.02], (i: number): V3 => [at(i), e, z(at(i)) + high]]
    m.bar(low(0), top(1), 0.12, 0.12, color, PAINT).bar(low(n), top(n - 1), 0.12, 0.12, color, PAINT)
    for (let i = 1; i < n; i++) {
      m.bar(low(i), top(i), 0.07, 0.07, color, PAINT)
      if (i < n - 1 && i < n / 2) {
        m.bar(top(i), low(i + 1), 0.055, 0.075, color, PAINT)
      }
      if (i > 1 && i > n / 2) {
        m.bar(top(i), low(i - 1), 0.055, 0.075, color, PAINT)
      }
      m.near(() => {
        for (const [p, k] of [
          [low(i), 1],
          [top(i), -1],
        ] as const) {
          m.box(
            p[0] - 0.13,
            p[0] + 0.13,
            e - 0.075,
            e + 0.075,
            p[2] + (k > 0 ? -0.1 : -0.12),
            p[2] + (k > 0 ? 0.14 : 0.08),
            color,
            PAINT,
          )
        }
      })
    }
    m.near(() => {
      for (let i = 1; i < n; i++) {
        for (const [h, u] of [
          [0.05, 0.08],
          [0.05, -0.08],
          [high - 0.06, 0.08],
          [high - 0.06, -0.08],
        ] as const) {
          m.box(
            at(i) + u - 0.014,
            at(i) + u + 0.014,
            e - 0.088,
            e + 0.088,
            z(at(i)) + h - 0.014,
            z(at(i)) + h + 0.014,
            '#cfd3d2',
            METAL,
          )
        }
      }
    })
  }
  for (let i = 0; i <= n; i++) {
    m.sweep(
      [
        [at(i), -y, z(at(i)) - 0.12],
        [at(i), y, z(at(i)) - 0.12],
      ],
      beam(0.09, 0.14),
      color,
      PAINT,
    )
  }
  if (roof) {
    for (let i = 1; i < n; i++) {
      m.bar([at(i), -y, z(at(i)) + high], [at(i), y, z(at(i)) + high], 0.07, 0.07, color, PAINT)
    }
    m.near(() => {
      for (let i = 1; i < n - 1; i++) {
        for (const e of [-1, 1]) {
          m.bar([at(i), -y * e, z(at(i)) + high], [at(i + 1), y * e, z(at(i + 1)) + high], 0.03, 0.03, color, PAINT)
        }
      }
    })
    // The portals: whoever is too high finds out here.
    for (const i of [1, n - 1]) {
      for (const e of [-1, 1]) {
        m.bar(
          [at(i), e * y, z(at(i)) + high * 0.76],
          [at(i), e * (y - high * 0.24), z(at(i)) + high],
          0.06,
          0.06,
          color,
          PAINT,
        )
      }
    }
  }
}
export const truss: Kind = {
  id: 'truss',
  icon: 'bridge',
  names: ['Truss Me Bridge', 'Web Clearance Bridge', 'Rigid Setup Bridge'],
  loads: ['road', 'rail', 'feet'],
  long: [4, 26],
  deep: [0, 60],
  home: {
    downtown: 1,
    swarf: 1.4,
    desert: 1.1,
    coast: 0.7,
    swamp: 0.8,
    tundra: 1.1,
    volcano: 1.2,
    savanna: 0.9,
    highland: 0.8,
    else: 0.7,
  },
  rise: (t, s) => (s.load === 'rail' ? 0 : sin2(Math.min(0.4, s.long * 0.03))(t)),
  legs: (s) => ({ ways: s.long > 17 ? steps(s, 15) : [[]], pair: false, wide: 0.5 }),
  draw: (w, s, z) => {
    const m = w.still
    const color = steel(s)
    const roof = s.load !== 'feet' || s.long > 9
    const high = roof ? Math.max(over(s) + 0.16, s.long * 0.085) : 0.42
    abutment(m, s, s.half + 0.1)
    const cuts = [0, ...w.at, s.long]
    for (const x of w.at) {
      pier(w, s, x, 0.44, s.half * 2 + 0.3, z(x) - 0.2)
    }
    for (let i = 1; i < cuts.length; i++) {
      trussWork(m, s, z, cuts[i - 1]! + 0.03, cuts[i]! - 0.03, high, color, roof)
    }
    if (s.load === 'feet') {
      deck(m, s, (x) => z(x) - 0.05, 0, s.long, 0.05, IRON)
      planks(m, z, 0, s.long, s.half, WOODS)
    } else {
      deck(m, s, z, 0, s.long, 0.09, '#6f7476')
    }
    if (s.load === 'rail' && !s.laid) {
      track(m, z, 0, s.long)
    }
    fences(m, s, z, 0, s.long, 'cable', color)
    if (s.load !== 'rail') {
      lamps(w, s, z, 0.4, s.long - 0.4, color, roof ? over(s) - 0.1 : 0.62, 2.8, s.half + 0.01)
    }
  },
}
export const tied: Kind = {
  id: 'tied',
  icon: 'rainbow',
  names: ['Tangent Arch', 'Constant Radius Arch', 'G02 Bridge'],
  loads: ['road', 'feet', 'rail'],
  long: [4.5, 30],
  deep: [0, 60],
  home: { downtown: 1.4, coast: 1.4, glow: 1, blossom: 0.7, savanna: 0.9, tundra: 0.8, swarf: 0.7, else: 0.6 },
  rise: (t, s) => (s.load === 'rail' ? 0 : sin2(Math.min(0.45, s.long * 0.035))(t)),
  draw: (w, s, z) => {
    const m = w.still
    const color = s.biome === 'downtown' || s.biome === 'coast' ? '#e9ebe8' : steel(s)
    const high = clamp(s.long * 0.2, 0.9, 4.2)
    const y = s.half + 0.12
    const rib = (x: number) => bow(high)(x / s.long)
    abutment(m, s, s.half + 0.16)
    deck(m, s, z, 0, s.long, 0.13, '#b9b5aa')
    // The ribs lean towards each other a little.
    const lean = (x: number, e: number) => e * (y - rib(x) * (rib(s.long / 2) > over(s) + 0.4 ? 0.1 : 0))
    for (const e of [-1, 1]) {
      const n = Math.max(10, Math.round(s.long / 0.5))
      m.sweep(
        Array.from({ length: n + 1 }, (_, i): V3 => {
          const x = (s.long * i) / n
          return [x, lean(x, e), rib(x) + z(x) * 0.6 - 0.04]
        }),
        flat(0.15, 0.2),
        color,
        PAINT,
      )
      m.sweep(along(z, 0, s.long, e * y, -0.1), flat(0.15, 0.2), color, PAINT)
      for (let x = 0.75; x < s.long - 0.5; x += 0.6) {
        if (rib(x) > 0.22) {
          m.box(
            x - 0.012,
            x + 0.012,
            lean(x, e) * 0.5 + e * y * 0.5 - 0.012,
            lean(x, e) * 0.5 + e * y * 0.5 + 0.012,
            z(x),
            rib(x) + z(x) * 0.6,
            '#c9ced0',
            METAL,
          )
        }
      }
      for (const x of [0, s.long]) {
        m.box(x - 0.2, x + 0.2, e * y - 0.14, e * y + 0.14, -0.3, 0.02, CONCRETE, SMOOTH)
      }
      for (let i = 1; i < 12; i++) {
        m.bulb(
          (s.long * i) / 12,
          lean((s.long * i) / 12, e),
          rib((s.long * i) / 12) + z((s.long * i) / 12) * 0.6 + 0.09,
          0.035,
          '#ffe6b4',
          5,
          0.05,
        )
      }
    }
    for (let x = s.long * 0.1; x <= s.long * 0.9 + 0.01; x += Math.max(0.8, s.long * 0.1)) {
      if (rib(x) - 0.1 > over(s)) {
        m.sweep(
          [
            [x, lean(x, -1), rib(x) + z(x) * 0.6],
            [x, lean(x, 1), rib(x) + z(x) * 0.6],
          ],
          round(0.05),
          color,
          PAINT,
          { soft: true },
        )
      }
    }
    if (s.load === 'rail' && !s.laid) {
      track(m, z, 0, s.long)
    }
    if (s.load === 'feet') {
      planks(m, (x) => z(x) + 0.015, 0, s.long, s.half, ['#a88d68', '#b09670', '#9d835f'])
    }
    fences(m, s, z, 0, s.long, 'bars', '#c7ccca')
    for (let x = 1; x < s.long; x += 2.4) {
      w.light(x, 0, z(x), 1.4)
    }
  },
}
export const deckArch: Kind = {
  id: 'deckarch',
  icon: 'bridge',
  names: ['Radius Gauge Arch', 'Undercut Arch', 'Fillet Arch'],
  loads: ['road', 'feet', 'rail'],
  long: [5, 30],
  deep: [2.4, 90],
  home: { alps: 1.6, desert: 1.5, downtown: 1, volcano: 1.3, highland: 1, jungle: 0.6, else: 0.8 },
  rise: () => 0,
  walls: (s) => clamp(s.long * 0.2, 0.9, 4) + 0.5,
  draw: (w, s, z) => {
    const m = w.still
    const color = steel(s)
    const high = clamp(s.long * 0.2, 0.9, 4)
    // It leans on the walls, as far down as it is high.
    const a = -Math.max(0, s.wall(0, -high - 0.4) ?? 0)
    const b = s.long + Math.max(0, s.wall(1, -high - 0.4) ?? 0)
    const line = arc(a, b, -high - 0.4, -0.34, Math.max(12, Math.round(s.long * 1.4)))
    const rib = (x: number) => {
      let i = 1
      while (i < line.length - 1 && line[i]![0] < x) {
        i++
      }
      const [p, q] = [line[i - 1]!, line[i]!]
      return p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0] !== 0 ? q[0] - p[0] : 1)
    }
    const y = s.half * 0.72
    deck(m, s, z, 0, s.long, 0.1, CONCRETE)
    for (const e of [-y, y]) {
      m.sweep(
        line.map(([x, h]): V3 => [x, e, h]),
        flat(0.16, 0.24),
        color,
        PAINT,
      )
      m.sweep(along(z, 0, s.long, e, -0.17), beam(0.12, 0.14), color, PAINT)
      const n = Math.max(4, Math.round(s.long / 0.95))
      for (let i = 1; i < n; i++) {
        const x = (s.long * i) / n
        if (-0.24 - rib(x) > 0.16) {
          m.box(x - 0.035, x + 0.035, e - 0.035, e + 0.035, rib(x), -0.2, color, PAINT)
        }
      }
      for (const [x, k] of [
        [a, 1],
        [b, -1],
      ] as const) {
        m.box(x - 0.3, x + 0.3, e - 0.2, e + 0.2, -high - 0.85, -high - 0.16, CONCRETE, SMOOTH)
        w.leg(x - k * 0.05, e, -high - 0.5, 'wall')
      }
    }
    const n = Math.max(6, Math.round(s.long / 1.1))
    for (let i = 0; i <= n; i++) {
      const x = a + 0.25 + ((b - a - 0.5) * i) / n
      m.bar([x, -y, rib(x)], [x, y, rib(x)], 0.06, 0.08, color, PAINT)
      if (i < n) {
        m.near(() => {
          const u = a + 0.25 + ((b - a - 0.5) * (i + 1)) / n
          for (const e of [-1, 1]) {
            m.bar([x, -y * e, rib(x)], [u, y * e, rib(u)], 0.03, 0.03, color, PAINT)
          }
        })
      }
    }
    abutment(m, s, s.half, CONCRETE, SMOOTH, 0.8)
    if (s.load === 'feet') {
      planks(m, (x) => z(x) + 0.015, 0, s.long, s.half, WOODS)
    }
    if (s.load === 'rail' && !s.laid) {
      track(m, z, 0, s.long)
    }
    fences(m, s, z, 0, s.long, 'bars', color)
    if (s.load !== 'rail') {
      lamps(w, s, z, 0.5, s.long - 0.5)
    }
  },
}
/** A tower of two legs, over the way. Its feet are where they were told to be. */
const portal = (w: Works, s: Span, x: number, tall: number, color: string, z: Line, thick = 0.26) => {
  const m = w.still
  const y = s.half + 0.24
  const low = [-y, y].map((e) => foot(w, s, x, e, thick + 0.1, thick + 0.06))
  const leg = (h: number) => 1 - 0.28 * ((h + 1) / (tall + 1))
  ;[-y, y].forEach((e, i) => {
    m.cone(
      [x, e, low[i]! - 0.02],
      [x, e, tall],
      (thick / Math.SQRT2) * 1.12,
      (thick / Math.SQRT2) * leg(tall),
      color,
      PAINT,
      4,
    )
    m.box(x - thick * 0.5, x + thick * 0.5, e - thick * 0.5, e + thick * 0.5, tall - 0.02, tall + 0.09, color, PAINT)
    m.bulb(x, e, tall + 0.17, 0.075, '#ff4a35', 8, 0.25)
  })
  const deep = Math.min(...low)
  // Under the deck: a cross in every panel. Over it: beams with rounded corners, so that a bus gets through.
  if (z(x) - deep > 1.6) {
    const n = Math.max(1, Math.round((z(x) - deep) / 3))
    const h = (i: number) => deep + 0.1 + ((z(x) - 0.3 - deep - 0.1) * i) / n
    for (let i = 0; i < n; i++) {
      for (const e of [-1, 1]) {
        m.bar([x, -y * e, h(i)], [x, y * e, h(i + 1)], 0.07, 0.07, color, PAINT)
      }
      if (i !== 0) {
        m.bar([x, -y, h(i)], [x, y, h(i)], 0.1, 0.12, color, PAINT)
      }
    }
  }
  m.box(x - 0.12, x + 0.12, -y, y, z(x) - 0.32, z(x) - 0.14, color, PAINT)
  const free = over(s) + 0.12
  for (let h = z(x) + free; h < tall - 0.1; h += Math.max(0.75, (tall - free) / 3)) {
    m.across(
      [
        [-y, h],
        [y, h],
        [y, h + 0.16],
        [-y, h + 0.16],
      ],
      x - 0.08,
      x + 0.08,
      color,
      PAINT,
    )
  }
  for (const e of [-1, 1]) {
    m.across(
      [
        [e * (y - 0.08), z(x) + free - 0.4],
        [e * (y - 0.08), z(x) + free + 0.02],
        [e * (y - 0.5), z(x) + free + 0.02],
        [e * (y - 0.2), z(x) + free - 0.12],
      ],
      x - 0.06,
      x + 0.06,
      color,
      PAINT,
    )
  }
  m.across(
    [
      [-y, tall - 0.2],
      [y, tall - 0.2],
      [y, tall],
      [-y, tall],
    ],
    x - 0.09,
    x + 0.09,
    color,
    PAINT,
  )
  return y
}
export const suspension: Kind = {
  id: 'suspension',
  icon: 'bridge',
  names: ['Clearance Bridge (H7/g6)', 'Loose Fit Bridge (H11/c11)', 'Sliding Fit Bridge (H7/h6)'],
  loads: ['road', 'feet'],
  long: [9, 60],
  deep: [1.2, 60],
  home: { downtown: 1.4, coast: 1.5, alps: 0.9, tundra: 0.8, savanna: 0.8, else: 0.7 },
  rise: (t, s) => sin2(Math.min(0.25, s.long * 0.012))(t),
  // Down to the floor if there is a place for both towers, and otherwise on the banks.
  legs: (s) => ({
    ways: [0.2, 0.17, 0.23, 0.14, 0.26, 0.11]
      .flatMap((t) =>
        [
          [t, 1 - t],
          [t, 1 - t - 0.04],
          [t + 0.04, 1 - t],
        ].map((q) => q.map((v) => v * s.long)),
      )
      .concat([
        [-0.42, s.long + 0.42],
        [-0.6, s.long + 0.6],
      ]),
    pair: true,
    wide: 0.62,
  }),
  draw: (w, s, z) => {
    const m = w.still
    const color = s.biome === 'coast' || s.biome === 'downtown' || s.biome === 'swarf' ? '#c4452f' : steel(s)
    const [t0 = 0, t1 = 0] = w.at
    const main = t1 - t0
    const tall = clamp(over(s) + 0.5 + main * 0.12, 2, 5)
    let y = 0
    for (const t of [t0, t1]) {
      y = portal(w, s, t, tall, color, z)
    }
    deck(m, s, z, 0, s.long, 0.1, '#8f938f')
    for (const e of [-1, 1]) {
      m.sweep(along(z, 0, s.long, e * (s.half + 0.02), -0.09), flat(0.09, 0.22), color, PAINT)
    }
    m.near(() => {
      for (let x = 0.4; x < s.long; x += 0.55) {
        m.bar([x, -s.half, z(x) - 0.16], [x, s.half, z(x) - 0.16], 0.05, 0.08, color, PAINT)
      }
    })
    const out = Math.max(1.3, t0 > 0.5 ? 0 : 1.7)
    for (const e of [-y, y]) {
      hang(m, [t0, e, tall], [t1, e, tall], z(s.long / 2) + 0.34, 0.045, color, PAINT, { z, step: 0.52, bulbs: true })
      // The ends go down to the banks, into blocks as heavy as they look.
      for (const [from, to] of [
        [t0, t0 > 0.5 ? 0.05 : t0 - out],
        [t1, t1 < s.long - 0.5 ? s.long - 0.05 : t1 + out],
      ] as const) {
        m.tube(
          [
            [from, e, tall],
            [from + (to - from) * 0.5, e, tall * 0.45],
            [to, e, 0.08],
          ],
          0.045,
          color,
          PAINT,
        )
        m.box(to - 0.28, to + 0.28, e - 0.17, e + 0.17, -0.4, 0.16, CONCRETE, SMOOTH)
        const k = Math.round(Math.abs(to - from) / 0.52)
        if (t0 > 0.5) {
          for (let i = 1; i < k; i++) {
            const t = i / k
            const h = t < 0.5 ? tall - tall * 0.55 * t * 2 : tall * 0.45 - (tall * 0.45 - 0.08) * (t - 0.5) * 2
            const x = from + (to - from) * t
            if (h > z(x) + 0.1) {
              m.box(x - 0.011, x + 0.011, e - 0.011, e + 0.011, z(x) - 0.04, h, color, PAINT)
            }
          }
        }
      }
    }
    abutment(m, s)
    if (s.load === 'feet') {
      planks(m, (x) => z(x) + 0.015, 0, s.long, s.half, WOODS)
    }
    fences(m, s, z, 0, s.long, 'bars', '#7f8685')
    for (let x = 1; x < s.long; x += 1.8) {
      w.light(x, 0, z(x), 1.6)
    }
  },
}
export const stayed: Kind = {
  id: 'stayed',
  icon: 'sailboat',
  names: ['Leaning Quill Bridge', 'Rake Angle Bridge', 'Tool Tilt Bridge'],
  loads: ['road', 'feet'],
  long: [7, 34],
  deep: [0, 90],
  home: { downtown: 1.8, coast: 1.5, glow: 1.2, swarf: 0.9, tundra: 0.7, else: 0.5 },
  rise: (t, s) => sin2(Math.min(0.4, s.long * 0.022))(t),
  // One tower, on one bank: nothing has to stand in the gap at all.
  legs: (s) => ({
    ways: [-0.55, -0.9, -1.3]
      .flatMap((x) => [[x], [s.long - x]])
      .concat([[s.long * 0.12], [s.long * 0.88], [s.long * 0.2], [s.long * 0.8]]),
    pair: true,
    wide: 0.62,
  }),
  draw: (w, s, z) => {
    const m = w.still
    const x = w.at[0]!
    const way = x < s.long / 2 ? 1 : -1
    const far = way > 0 ? s.long : 0
    const y = s.half + 0.26
    // Its two legs stand beside the way and go straight up until the highest of all loads is under them. Only then do they lean together.
    const knee = over(s) + 0.14
    const meet = knee + y * 1.1
    const tall = Math.max(clamp(s.long * 0.42, 2.4, 8), meet + 1.3)
    const lean = -way * tall * 0.24
    const white = '#eceeea'
    const top: V3 = [x + lean, 0, tall]
    const back = (h: number) => x + (lean * h) / tall
    deck(m, s, z, 0, s.long, 0.13, '#c6c8c4')
    for (const e of [-1, 1]) {
      m.sweep(along(z, 0, s.long, e * (s.half + 0.03), -0.08), flat(0.1, 0.2), white, PAINT)
    }
    // One mast from there on. It leans away from the way, and what it weighs holds the way up: nothing has to go down to the bank behind it.
    const joint: V3 = [back(meet), 0, meet]
    for (const e of [-y, y]) {
      const low = foot(w, s, x, e, 0.36, 0.36)
      m.sweep(
        [
          [back(low), e, low],
          [back(knee), e, knee],
          [back(knee + (meet - knee) * 0.35), e * 0.72, knee + (meet - knee) * 0.35],
          joint,
        ],
        flat(0.24, 0.34),
        white,
        PAINT,
        { size: (t) => 1.15 - 0.4 * t },
      )
    }
    m.sweep(
      [
        [back(knee + 0.1), -y, knee + 0.1],
        [back(knee + 0.1), y, knee + 0.1],
      ],
      flat(0.13, 0.12),
      white,
      PAINT,
    )
    m.sweep([mix(joint, top, -0.12), top], flat(0.34, 0.4), white, PAINT, { size: (t) => 1 - 0.5 * t })
    m.bulb(top[0], 0, tall + 0.1, 0.085, '#ff4a35', 8, 0.25)
    const n = Math.max(6, Math.round(s.long / 1.1))
    for (let i = 0; i < n; i++) {
      const from = mix(joint, top, 0.12 + (0.82 * i) / (n - 1))
      const to = x + (far - x) * (0.2 + (0.76 * i) / (n - 1))
      // Each goes to a bracket outside the deck, so that it comes down beside whatever drives on it.
      for (const e of [-1, 1]) {
        m.rod(from, [to, e * (s.half + 0.2), z(to) - 0.02], 0.016, '#dfe4e4', METAL, 4).bar(
          [to, e * s.half, z(to) - 0.1],
          [to, e * (s.half + 0.24), z(to) - 0.04],
          0.05,
          0.06,
          white,
          PAINT,
        )
      }
    }
    abutment(m, s)
    if (s.load === 'feet') {
      m.sweep(along(z, 0, s.long, 0, 0.005), flat(s.half * 1.9, 0.012), '#c9b391', PLANKS)
    }
    fences(m, s, z, 0, s.long, 'glass', '#d5dad8')
    for (const e of [-1, 1]) {
      m.near(() => {
        for (let q = 0.3; q < s.long; q += 0.9) {
          m.bulb(q, e * (s.half - 0.03), z(q) + 0.05, 0.028, '#bfe6ff', 4)
        }
      })
    }
    for (let q = 1; q < s.long; q += 2) {
      w.light(q, 0, z(q), 1.4)
    }
  },
}
export const glass: Kind = {
  id: 'glass',
  icon: 'binoculars',
  names: ['Glass Scale Bridge', 'Linear Encoder Bridge'],
  loads: ['feet'],
  long: [3, 18],
  deep: [1.4, 90],
  home: { downtown: 1.8, glow: 1.8, coast: 1.1, tundra: 0.9, swarf: 1.1, volcano: 1, else: 0.35 },
  rise: () => 0,
  draw: (w, s, z) => {
    const m = w.still
    for (const e of [-1, 1]) {
      m.sweep(
        [
          [0, e * (s.half + 0.02), -0.09],
          [s.long, e * (s.half + 0.02), -0.09],
        ],
        beam(0.12, 0.22),
        '#c9d0d3',
        BRIGHT,
      )
    }
    const n = Math.round(s.long / 0.8)
    for (let i = 0; i < n; i++) {
      const [a, b] = [(s.long * i) / n, (s.long * (i + 1)) / n]
      m.box(a + 0.01, b - 0.01, -s.half + 0.02, s.half - 0.02, -0.035, 0, i % 2 !== 0 ? '#7fb2bf' : '#8bbcc7', GLASS)
      m.box(a - 0.02, a + 0.02, -s.half, s.half, -0.16, -0.036, '#8f989c', METAL)
    }
    // The lines of a scale, every fifth one longer, and a light that runs along under them.
    m.near(() => {
      for (let i = 0, k = Math.round(s.long / 0.1); i <= k; i++) {
        const x = (s.long * i) / k
        m.box(
          x - 0.006,
          x + 0.006,
          s.half - (i % 10 !== 0 ? (i % 5 !== 0 ? 0.09 : 0.14) : 0.22),
          s.half - 0.03,
          0,
          0.004,
          '#1d2a30',
        )
      }
    })
    for (const e of [-1, 1]) {
      m.box(0, s.long, e * (s.half - 0.05) - 0.012, e * (s.half - 0.05) + 0.012, -0.06, -0.04, '#8fe9ff', lamp(6, 0.25))
    }
    fences(m, s, z, 0, s.long, 'glass', '#cfd6d8', BRIGHT, 0.25)
    abutment(m, s, s.half, '#9ea4a4')
    for (let x = 0.8; x < s.long; x += 2) {
      w.light(x, 0, 0, 1.2)
    }
  },
}
