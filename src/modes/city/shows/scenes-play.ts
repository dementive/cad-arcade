/** Park scenes of play: a kite on a string and a playground. */

import { TAU } from './strokes'
import { type Object3D, Vector3 } from 'three'
import { sitting } from '../people/still'
import { C, Cloth, hue, type Made, Mk, type Piece, place, type Scene, Strand, type V3 } from './scenes-kit'
import { bench, bush, face, flowers } from './scenes-props'

// ---------------------------------------------------------------- the playground

const playground: Scene = {
  id: 'playground',
  r: 1.2,
  make: () => {
    const mk = new Mk()
    const [steel, red, yellow, blue] = ['#b9c0c6', '#c9432f', '#e3b53a', '#3a74b8']
    // A soft floor of bark chips and a low kerb round it.
    mk.cyl(0, 0, 0, 1.0, 0.007, '#8f6b45', 1.0, 0, 28)
    mk.ring(0, 0, 0.007, 1.0, 0.01, '#6e6a62', 'z', 0, 36)
    // The swing frame: two A-frames and a top bar; the seats are pieces.
    const sx = -0.55
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) {
        mk.rod([sx + k * 0.085, s * 0.22, 0], [sx, s * 0.22, 0.38], 0.007, red, 0.006, 0, 8)
      }
    }
    mk.rod([sx, -0.235, 0.38], [sx, 0.235, 0.38], 0.0085, red)
    for (const s of [-1, 1]) {
      mk.ball(sx, s * 0.225, 0.38, 0.011, 0.011, 0.011, C.dark, 0, 7)
    }
    // The slide: ladder, platform, a rail round it, the slope and a curl at the bottom.
    mk.at(0.42, 0.5, 0, -0.6, () => {
      const h = 0.25
      for (const [x, y] of [
        [-0.06, -0.05],
        [0.06, -0.05],
        [0.06, 0.05],
        [-0.06, 0.05],
      ] as const) {
        mk.rod([x, y, 0], [x, y, h], 0.0055, steel)
      }
      mk.box(0, 0, h, 0.14, 0.12, 0.008, yellow, 0, 0.003)
      for (const [x, y, w, d] of [
        [-0.065, 0, 0.005, 0.12],
        [0, 0.057, 0.14, 0.005],
      ] satisfies Array<[number, number, number, number]>) {
        mk.box(x, y, h + 0.008, w, d, 0.07, C.white, 0, 0.002)
      }
      mk.rod([-0.065, -0.057, h + 0.07], [-0.065, 0.057, h + 0.07], 0.004, red)
      for (let i = 1; i <= 5; i++) {
        mk.rod([-0.08, -0.04, i * 0.04], [-0.08, 0.04, i * 0.04], 0.0038, steel)
      }
      for (const s of [-1, 1]) {
        mk.rod([-0.08, s * 0.04, 0], [-0.065, s * 0.04, h + 0.06], 0.004, steel)
      }
      mk.plank([0.07, 0, h + 0.004], [0.4, 0, 0.026], 0.07, 0.005, blue, 0, 0.002)
      for (const s of [-1, 1]) {
        mk.plank([0.07, s * 0.038, h + 0.012], [0.4, s * 0.038, 0.034], 0.004, 0.014, hue(blue, '#000', 0.25), 0, 0.001)
      }
      mk.plank([0.4, 0, 0.026], [0.46, 0, 0.016], 0.07, 0.005, blue, 0, 0.002)
    })
    // The sandpit: a frame, sand, a bucket and a spade.
    mk.at(-0.3, 0.62, 0, 0.2, () => {
      mk.box(0, 0, 0, 0.34, 0.3, 0.025, '#a47a50', 0, 0.004)
      mk.box(0, 0, 0.004, 0.31, 0.27, 0.02, '#e2d0a2', 0, 0.003)
      mk.cyl(0.07, -0.05, 0.022, 0.014, 0.022, red, 0.011, 0, 10)
      mk.rod([-0.06, 0.07, 0.024], [-0.02, 0.09, 0.04], 0.0025, C.wood)
      mk.box(-0.075, 0.063, 0.024, 0.02, 0.018, 0.003, blue, 0, 0.001)
      for (let i = 0; i < 3; i++) {
        mk.cyl(0.02 + i * 0.002, 0.05, 0.02 + i * 0.012, 0.025 - i * 0.007, 0.012, '#e2d0a2', 0.02 - i * 0.007, 0, 10)
      }
    })
    bench(mk, 0.1, 0.8, -Math.PI / 2, 0.36)
    bush(mk, -0.9, -0.4, 0.07, C.leaf, 5, 2)
    // Pieces: the swings, the seesaw and the roundabout; kids carved onto them.
    const hang = (kid: boolean, y: number, shirt: string): Piece => {
      const g = new Mk()
      for (const s of [-1, 1]) {
        g.rod([0, s * 0.046, 0], [0, s * 0.046, -0.265], 0.0013, C.steel, 0.0013, 0, 4)
      }
      g.box(0, 0, -0.285, 0.05, 0.1, 0.012, yellow, 0, 0.004)
      if (kid) {
        g.raw(
          sitting(0.0, 0, -0.285 + 0.011, shirt, {
            size: 0.62,
            rows: true,
            holds: [
              [0.03, 0.046, -0.18],
              [0.03, -0.046, -0.18],
            ],
          }),
        )
      }
      return {
        geo: g.geometry(),
        at: [sx, y, 0.38],
        run: (o, t) =>
          place(
            o,
            sx,
            y,
            0.38,
            0,
            (kid ? 0.55 : 0.1) *
              Math.sin(t.time * 2.7 + (kid ? 0 : 1.7)) *
              (kid ? 1 : 0.5 + 0.5 * Math.sin(t.time * 0.31)),
          ),
      }
    }
    const see = new Mk()
    see.box(0, 0, 0.0, 0.54, 0.05, 0.013, '#d4a23c', 0, 0.004)
    for (const s of [-1, 1]) {
      see.box(s * 0.24, 0, 0.013, 0.012, 0.05, 0.026, C.dark, 0, 0.002)
      see.rod([s * 0.2, -0.027, 0.014], [s * 0.2, 0.027, 0.014], 0.003, C.steel)
      see.raw(sitting(s * 0.2 - 0.0, 0, 0.0132, s > 0 ? '#d9534a' : '#3f8a5a', { size: 0.6, rows: false }))
    }
    const spin = new Mk()
    spin.cyl(0, 0, 0, 0.17, 0.012, '#c9432f', 0.17, 0, 26)
    spin.cyl(0, 0, 0.012, 0.15, 0.003, '#e8e0cc', 0.15, 0, 26)
    spin.ring(0, 0, 0.1, 0.14, 0.004, steel, 'z', 0, 26)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU
      spin.rod([0.0, 0.0, 0.1], [Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0.1], 0.0035, steel)
      spin.rod(
        [Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0.01],
        [Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0.1],
        0.003,
        steel,
      )
    }
    spin.cyl(0, 0, 0, 0.012, 0.11, C.dark, 0.012, 0, 8)
    for (const [i, c] of ['#e3b53a', '#3a74b8'].entries()) {
      const a = i * 2.9 + 0.4
      spin.raw(
        sitting(Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0.014, c, {
          size: 0.58,
          holds: [
            [Math.cos(a) * 0.14 + 0.0, Math.sin(a) * 0.14 + 0.02, 0.1],
            [Math.cos(a) * 0.14, Math.sin(a) * 0.14 - 0.02, 0.1],
          ],
        }),
      )
    }
    mk.cyl(0.52, -0.32, 0, 0.02, 0.016, C.dark, 0.02, 0, 10)
    const pieces: Array<Piece> = [
      hang(true, 0.1, '#e07a2c'),
      hang(false, -0.1, ''),
      {
        geo: see.geometry(),
        at: [-0.1, -0.65, 0.06],
        run: (o, t) => place(o, -0.1, -0.65, 0.065, 0.3, 0.21 * Math.sin(t.time * 1.5)),
      },
      { geo: spin.geometry(), at: [0.52, -0.32, 0.016], run: (o, t) => place(o, 0.52, -0.32, 0.016, t.time * 0.9) },
    ]
    mk.box(-0.1, -0.65, 0, 0.02, 0.08, 0.06, C.dark, 0, 0.003)
    const people: Made['people'] = [
      { x: -0.4, y: 0.1, h: 0.05, does: 'wave', who: 'kid she', ink: { top: '#9a4f9a' } },
      { x: -0.3, y: 0.62, z: 0.0, h: 0.5, does: 'dig', who: 'kid he', ink: { top: '#3f7fd0' } },
      { x: 0.97, y: 0.48, h: Math.PI + 0.7, does: 'cheer', who: 'kid he', ink: { top: '#d9a82a' } },
      { x: 0.05, y: 0.5, h: face(0.05, 0.5, 0.1, 0.2) + 0.5, does: 'phone', ink: { top: '#4a5a7a' }, who: 'she' },
    ]
    return {
      mk,
      people,
      pieces,
      hit: { at: [0, 0, 0.15], size: 1.0 },
      card: {
        icon: 'baby-carriage',
        tone: 'green',
        title: 'Playground',
        sub: 'Swings, a seesaw, one roundabout',
        text: 'The roundabout runs at 0.9 rad/s, as drawn. The parent has been on the same call since the sandpit was a lawn.',
      },
    }
  },
}

// ---------------------------------------------------------------- kites

const kiteShape = () => {
  const mk = new Mk()
  // A diamond kite about 0.6 wide: four quarters in four colors, each in three bands going out, spars and a bridle.
  const [w, top, bot] = [0.3, 0.4, -0.3]
  const P: Record<'top' | 'bot' | 'l' | 'r' | 'mid', V3> = {
    top: [0, 0, top],
    bot: [0, 0, bot],
    l: [-w, 0, 0],
    r: [w, 0, 0],
    mid: [0, 0, 0],
  }
  const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, 0, a[2] + (b[2] - a[2]) * t]
  const quarters: Array<[V3, V3, string]> = [
    [P.top, P.l, '#d9322f'],
    [P.top, P.r, '#f2b705'],
    [P.bot, P.l, '#1f78c8'],
    [P.bot, P.r, '#2fa24a'],
  ]
  for (const [tip, side, c] of quarters) {
    for (let i = 0; i < 3; i++) {
      const [t0, t1] = [i / 3, (i + 1) / 3]
      const col = i === 0 ? hue(c, '#ffffff', 0.78) : i === 1 ? c : hue(c, '#102030', 0.28)
      // Band i: the strip between the two lines parallel to the outer edge.
      const [a0, a1, b0, b1] = [
        lerp(P.mid, tip, t0),
        lerp(P.mid, tip, t1),
        lerp(P.mid, side, t0),
        lerp(P.mid, side, t1),
      ]
      mk.flat(a0, a1, b1, b0, col)
    }
  }
  mk.rod([0, 0.004, top], [0, 0.004, bot], 0.005, '#d8c8a0', 0.005, 0, 5)
  mk.rod([-w, 0.004, 0], [w, 0.004, 0], 0.005, '#d8c8a0', 0.005, 0, 5)
  // The bridle: two lines from the spar to where the string ties on, out in front.
  mk.rod([0, 0.004, 0.16], [0, 0.07, -0.02], 0.0025, '#efe9d6', 0.0025, 0, 4)
  mk.rod([0, 0.004, -0.16], [0, 0.07, -0.02], 0.0025, '#efe9d6', 0.0025, 0, 4)
  return mk.geometry()
}

const kite: Scene = {
  id: 'kite',
  r: 1.0,
  hours: [7.5, 19.5],
  make: () => {
    const mk = new Mk()
    // A hill-top lawn: a spool dropped, a satchel, a hat; two kids and somebody older.
    mk.ball(0.12, -0.3, 0.025, 0.035, 0.024, 0.025, '#b8703a', 0, 8)
    mk.cyl(-0.2, 0.34, 0.0, 0.018, 0.02, '#c9a56e', 0.018, 0, 10)
    mk.cyl(-0.2, 0.34, 0.012, 0.016, 0.004, C.dark, 0.016, 0, 10)
    flowers(mk, 0.45, 0.4, 0.06, 7, ['#f4efe0', '#e8b84a'], 0.04)
    const hand: V3 = [0.0, 0.0, 0.3]
    const tail = new Cloth(0.03, 1.1, 1, 22, (_, j) => ['#d9322f', '#f6efd8', '#f2b705', '#1f78c8', '#2fa24a'][j % 5]!)
    const cord = new Strand(18, 0.0032, '#f2ecd8')
    const K = { a: 0, d: 1.25, ang: 0 }
    const here: V3 = [0, 0, 0]
    const base = new Vector3()
    const kiteMesh: Array<Object3D> = []
    const pieces: Array<Piece> = [
      {
        geo: kiteShape(),
        at: [0, 0, 0],
        run: (o, t) => {
          kiteMesh[0] = o
          // Downwind of the kid, up in the air; calm days it hangs lower and wobbles more.
          const calm = 1 - Math.min(1, t.wind * 1.6)
          const want = Math.atan2(t.wy, t.wx)
          if (K.a === 0) {
            K.a = want
            K.ang = want
          }
          K.ang += (((want - K.ang + 9.4248) % TAU) - Math.PI) * Math.min(1, t.dt * 0.4)
          const up = 1.0 - 0.3 * calm + 0.05 * Math.sin(t.time * 0.9)
          const reach = (0.8 + 0.35 * (1 - calm)) * Math.cos(0.55 - 0.3 * calm)
          here[0] = hand[0] + Math.cos(K.ang) * reach + 0.05 * Math.sin(t.time * 0.7)
          here[1] = hand[1] + Math.sin(K.ang) * reach + 0.05 * Math.sin(t.time * 0.53)
          here[2] = hand[2] + up
          const [ux, uy] = [hand[0] - here[0], hand[1] - here[1]]
          place(
            o,
            here[0],
            here[1],
            here[2],
            Math.atan2(ux, -uy),
            0.18 * Math.sin(t.time * 1.9) * (0.4 + calm),
            -0.55 + 0.12 * Math.sin(t.time * 1.3),
          )
        },
      },
      {
        geo: tail.geo,
        at: [0, 0, 0],
        run: (o, t) => {
          // The tail hangs from the bottom of the kite and streams out downwind.
          const ko = kiteMesh[0]
          if (!ko) {
            return
          }
          base.set(0, 0, -0.3).applyEuler(ko.rotation).add(ko.position)
          place(o, base.x, base.y, base.z, K.ang, -0.25 - 0.55 * Math.min(1, t.wind * 1.3))
          tail.wave(t.time * 1.8, 1.0 + t.wind * 1.6, 1, 0, 2)
        },
      },
      {
        geo: cord.geo,
        at: [0, 0, 0],
        run: (o, t) => {
          o.position.set(0, 0, 0)
          o.rotation.set(0, 0, 0)
          const calm = 1 - Math.min(1, t.wind * 1.6)
          const n = 18
          for (let i = 0; i < n; i++) {
            const u = i / (n - 1)
            cord.set(
              i,
              hand[0] + (here[0] - hand[0]) * u,
              hand[1] + (here[1] - hand[1]) * u,
              hand[2] + (here[2] - 0.03 - hand[2]) * u - Math.sin(u * Math.PI) * (0.03 + 0.12 * calm) + 0.0,
            )
          }
          cord.update()
        },
      },
    ]
    return {
      mk,
      pieces,
      hit: { at: [0.3, 0, 0.9], size: 1.0 },
      people: [
        { x: 0, y: 0, h: 0.3, does: 'cheer', who: 'kid she', ink: { top: '#e8553a' } },
        { x: -0.16, y: -0.22, h: 0.7, does: 'wave', who: 'kid he', ink: { top: '#3a74b8' } },
        { x: -0.45, y: 0.18, h: 0.4, does: 'stand', who: 'old he', ink: { top: '#7a8a5a' } },
      ],
      card: {
        icon: 'wind',
        tone: 'sky',
        title: 'Kite',
        sub: 'Delta 0.12, flying at a good angle of attack',
        text: 'It is well balanced about both axes. The string is not rated for the kid.',
      },
    }
  },
}

export { kite, playground }
