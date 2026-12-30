/** Street scenes of play: a hot dog stand, a soapbox, a dog walker and a sailor with a parrot. */

import { TAU } from './strokes'
import { sitting } from '../people/still'
import { dog } from './scenes-park'
import { C, type Folk, ink, Mk, type Piece, place, type Scene, Strand } from './scenes-kit'
import { bucket, crate, parasol } from './scenes-props'

// ---------------------------------------------------------------- hot dogs

const DOGS = ink(256, 90, (c, w, h) => {
  c.fillStyle = '#c9322a'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#f6eed6'
  c.textAlign = 'center'
  c.font = '800 46px Georgia, serif'
  c.fillText('HOT DOGS', w / 2, 52)
  c.font = 'italic 600 19px Georgia, serif'
  c.fillText('cut to length', w / 2, 78)
})

export const hotDog: Scene = {
  id: 'hotdog',
  r: 0.9,
  make: () => {
    const mk = new Mk()
    const steel = '#c9d0d6'
    // The cart: a steel box on two wheels, with a steam tray, a grill, bottles and a bin.
    mk.box(0, 0, 0.075, 0.32, 0.17, 0.1, steel, 0, 0.008)
    mk.box(0, 0, 0.175, 0.33, 0.18, 0.008, '#aeb6bc', 0, 0.003)
    mk.box(0, 0, 0.083, 0.34, 0.185, 0.006, '#8f979d', 0, 0.002)
    for (const s of [-1, 1]) {
      for (const x of [-0.13, 0.13]) {
        mk.rod([x, s * 0.07, 0.075], [x, s * 0.07, 0.0], 0.005, C.dark)
      }
      mk.rod([0.0, s * 0.105, 0.075], [0.0, s * 0.115, 0.075], 0.075, C.rubber, 0.075, 0, 18)
      mk.rod([0.0, s * 0.116, 0.075], [0.0, s * 0.119, 0.075], 0.05, '#c9ccd0', 0.05, 0, 14)
      mk.rod([0, s * 0.119, 0.075], [0, s * 0.122, 0.075], 0.012, C.dark)
      mk.rod([-0.16, s * 0.05, 0.14], [-0.3, s * 0.05, 0.19], 0.005, C.dark)
    }
    mk.rod([-0.3, -0.06, 0.19], [-0.3, 0.06, 0.19], 0.006, C.dark)
    mk.box(0.05, 0.04, 0.182, 0.1, 0.07, 0.004, '#6a7278', 0, 0.001)
    for (let i = 0; i < 4; i++) {
      mk.rod(
        [0.03 + i * 0.01, 0.012, 0.19],
        [0.03 + i * 0.01, 0.068, 0.19],
        0.0065,
        ['#c9654a', '#b8523c', '#c9654a', '#d07a56'][i]!,
        0.0065,
        0,
        8,
      )
    }
    for (let i = 0; i < 3; i++) {
      mk.box(0.05 + i * 0.025, -0.05, 0.183, 0.02, 0.04, 0.014, '#dba85e', 0, 0.005)
      mk.box(0.05 + i * 0.025, -0.05, 0.197, 0.02, 0.003, 0.003, '#f0d9a0', 0, 0)
    }
    mk.cyl(-0.1, -0.04, 0.183, 0.008, 0.045, '#d9322a', 0.006, 0, 9)
    mk.cyl(-0.1, -0.04, 0.228, 0.004, 0.01, '#d9322a', 0.002, 0, 7)
    mk.cyl(-0.12, 0.02, 0.183, 0.008, 0.045, '#e6b422', 0.006, 0, 9)
    mk.cyl(-0.12, 0.02, 0.228, 0.004, 0.01, '#e6b422', 0.002, 0, 7)
    mk.cyl(-0.08, 0.055, 0.183, 0.01, 0.03, '#f6eed6', 0.01, 0, 9)
    mk.sign(DOGS, [0.1715, 0, 0.125], [1, 0, 0], 0.16, 0.057)
    parasol(mk, -0.02, -0.1, 0.34, 0.5, '#d9322a', '#f6eed6', 12)
    bucket(mk, 0.4, 0.34, 0.035, 0.1, '#4a6a52')
    crate(mk, -0.34, 0.26, 0.4, 0.1, 0.08, 0.06)
    return {
      mk,
      hit: { at: [0, 0, 0.2], size: 0.7 },
      people: [
        { x: 0.0, y: 0.19, h: -Math.PI / 2, does: 'dig', ink: { top: '#f6eed6', legs: '#2a3a52' }, who: 'he' },
        { x: 0.2, y: -0.3, h: Math.PI / 2 + 0.4, does: 'wait', ink: { top: '#4a7a9a' }, who: 'she' },
        { x: 0.38, y: -0.2, h: Math.PI / 2 + 0.7, does: 'phone', ink: { top: '#8a5a3a' }, who: 'he' },
      ],
      card: {
        icon: 'hamburger',
        tone: 'rose',
        title: 'Hot Dogs',
        sub: 'Mustard, ketchup, cut to length',
        text: 'Every dog is cut to length within 0.02. The bun is the one with the real tolerance problem.',
      },
      update: (t) => {
        t.puff('grill', 0.05, 0.04, 0.2, t.dt * 3)
        t.puff('cup', -0.05, 0.0, 0.2, t.dt * 1.2)
      },
    }
  },
}

// ---------------------------------------------------------------- the soapbox race

const START = ink(200, 50, (c, w, h) => {
  c.fillStyle = '#f2efe6'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#16181c'
  for (let i = 0; i < 20; i++) {
    for (let j = 0; j < 5; j++) {
      if ((i + j) % 2 !== 0) {
        c.fillRect(i * 10, j * 10, 10, 10)
      }
    }
  }
})
const BANNER = ink(220, 56, (c, w, h) => {
  c.fillStyle = '#1f4a7a'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#f6eed6'
  c.textAlign = 'center'
  c.font = '800 34px Georgia, serif'
  c.fillText('SOAPBOX START', w / 2, 38)
})

const wheel = (mk: Mk, x: number, y: number, z: number, r: number, c = '#c9ccd0') => {
  mk.rod([x, y - 0.006, z], [x, y + 0.006, z], r, C.rubber, r, 0, 12)
  mk.rod([x, y - 0.0065, z], [x, y + 0.0065, z], r * 0.6, c, r * 0.6, 0, 10)
}

export const soapbox: Scene = {
  id: 'soapbox',
  r: 1.05,
  hours: [9, 19],
  make: () => {
    const mk = new Mk()
    // The ramp: a wooden start that falls away towards +x, with a checkered line and a banner.
    mk.at(-0.7, 0, 0, 0, () => {
      mk.plank([0, 0, 0.17], [0.9, 0, 0.03], 0.82, 0.02, '#a8794a', 0, 0.004)
      for (const s of [-1, 1]) {
        mk.plank([0, s * 0.41, 0.17], [0.9, s * 0.41, 0.03], 0.012, 0.045, '#d9322a', 0, 0.002)
      }
      for (const x of [0.05, 0.4, 0.8]) {
        for (const s of [-1, 1]) {
          mk.rod([x, s * 0.37, 0.17 - 0.14 * (x / 0.9) - 0.012], [x, s * 0.37, 0.0], 0.007, C.woodDark)
        }
      }
      mk.box(0.2, 0, 0.1445, 0.04, 0.8, 0.004, '#f2efe6', 0, 0.0005)
      mk.sign(START, [0.2, 0, 0.1486], [0, 0, 1], 0.8, 0.04)
      for (const s of [-1, 1]) {
        mk.rod([0.0, s * 0.42, 0.17], [0.0, s * 0.42, 0.5], 0.008, C.woodDark)
      }
      mk.box(0.0, 0, 0.45, 0.012, 0.88, 0.1, '#1f4a7a', 0, 0.003)
      mk.sign(BANNER, [0.0066, 0, 0.5], [1, 0, 0], 0.78, 0.2)
      mk.sign(BANNER, [-0.0066, 0, 0.5], [-1, 0, 0], 0.78, 0.2)
    })
    for (const [x, y, a] of [
      [0.5, 0.52, 0.1],
      [0.78, 0.5, -0.1],
      [0.6, -0.52, 0.05],
    ] satisfies Array<[number, number, number]>) {
      mk.at(x, y, 0, a, () => {
        mk.box(0, 0, 0, 0.14, 0.07, 0.06, '#d8b865', 0, 0.01)
        for (let i = 0; i < 4; i++) {
          mk.box(0, -0.03 + i * 0.02, 0.06, 0.13, 0.002, 0.001, '#a8883a', 0, 0)
        }
      })
    }
    parasol(mk, -0.95, -0.5, 0.2, 0.34, '#1f4a7a', '#f6eed6', 8)
    mk.box(-0.95, -0.5, 0, 0.12, 0.08, 0.1, '#8a6a42', 0, 0.004)
    mk.cyl(-0.95, -0.5, 0.1, 0.012, 0.012, '#f1efe9', 0.01, 0, 10)
    // Two carts waiting on the ramp. A drill chuck on a plank frame and a crate with a plywood bonnet; the third racer is a bathtub, a piece of its own.
    mk.at(-0.42, -0.22, 0.12, 0.0, () => {
      mk.box(0, 0, 0.03, 0.3, 0.1, 0.012, '#a8794a', 0, 0.004)
      for (const s of [-1, 1]) {
        for (const x of [-0.1, 0.1]) {
          mk.rod([x, s * 0.05, 0.036], [x, s * 0.05, 0.022], 0.004, C.dark)
          wheel(mk, x, s * 0.062, 0.022, 0.022, '#d9322a')
        }
      }
      mk.cyl(0.075, 0, 0.042, 0.06, 0.05, '#4a5058', 0.058, 0, 20)
      mk.ring(0.075, 0, 0.092, 0.058, 0.0035, C.chrome, 'z', 0, 24)
      mk.cyl(0.075, 0, 0.092, 0.018, 0.004, '#2a2d31', 0.018, 0, 10)
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.5
        mk.box(0.075 + Math.cos(a) * 0.036, Math.sin(a) * 0.036, 0.092, 0.022, 0.018, 0.04, '#9aa1a7', 0, 0.003)
        mk.box(0.075 + Math.cos(a) * 0.044, Math.sin(a) * 0.044, 0.092, 0.008, 0.012, 0.045, '#c0c6cb', 0, 0.002)
      }
      mk.rod([0.075, -0.06, 0.07], [0.075, -0.09, 0.07], 0.006, C.chrome)
      mk.box(-0.07, 0, 0.042, 0.08, 0.08, 0.008, '#c9432f', 0, 0.003)
      mk.raw(
        sitting(-0.085, 0, 0.05, '#2a8a6a', {
          size: 0.85,
          holds: [
            [0.05, 0.03, 0.1],
            [0.05, -0.03, 0.1],
          ],
        }),
      )
    })
    mk.at(-0.42, 0.0, 0.12, 0.0, () => {
      mk.box(0, 0, 0.03, 0.26, 0.1, 0.012, '#7a5a3a', 0, 0.003)
      for (const s of [-1, 1]) {
        for (const x of [-0.09, 0.09]) {
          mk.rod([x, s * 0.05, 0.036], [x, s * 0.05, 0.022], 0.004, C.dark)
          wheel(mk, x, s * 0.062, 0.022, 0.022, '#e6b422')
        }
      }
      mk.box(-0.06, 0, 0.042, 0.1, 0.1, 0.07, '#c9a46a', 0, 0.004)
      mk.box(0.07, 0, 0.042, 0.1, 0.09, 0.04, '#d9322a', 0, 0.01)
      mk.ball(0.12, 0, 0.065, 0.012, 0.05, 0.008, '#f6eed6', 0, 8)
      mk.ring(0.0, 0, 0.12, 0.022, 0.003, C.dark, 'x')
      mk.raw(
        sitting(-0.05, 0, 0.082, '#d9a82a', {
          size: 0.85,
          holds: [
            [0.0, 0.03, 0.12],
            [0.0, -0.03, 0.12],
          ],
        }),
      )
    })
    const bath = new Mk()
    bath.lathe(
      0,
      0,
      0.03,
      [
        [0.0, 0.0],
        [0.06, 0.0],
        [0.075, 0.03],
        [0.078, 0.06],
        [0.072, 0.06],
        [0.07, 0.034],
        [0.056, 0.008],
        [0, 0.006],
      ],
      '#f2f2ee',
      0,
      18,
    )
    bath.box(0.0, 0, 0.032, 0.16, 0.1, 0.02, '#f2f2ee', 0, 0.01)
    bath.ball(0, 0, 0.065, 0.1, 0.06, 0.03, '#f2f2ee', 0, 12)
    for (const s of [-1, 1]) {
      for (const x of [-0.07, 0.07]) {
        bath.rod([x, s * 0.05, 0.03], [x, s * 0.05, 0.02], 0.004, C.dark)
        wheel(bath, x, s * 0.062, 0.022, 0.022)
      }
    }
    bath.cyl(0.098, 0.0, 0.085, 0.006, 0.014, C.chrome, 0.006, 0, 8)
    bath.ring(0.12, 0, 0.098, 0.018, 0.003, C.chrome, 'x')
    bath.raw(
      sitting(-0.01, 0, 0.07, '#e07a2c', {
        size: 0.85,
        holds: [
          [0.08, 0.02, 0.105],
          [0.08, -0.02, 0.105],
        ],
      }),
    )
    const pieces: Array<Piece> = [
      {
        geo: bath.geometry(),
        at: [0, 0, 0],
        run: (o, t) => {
          // Waits at the gate, runs down the slope, rolls to a stop at the hay, is shrunk away and comes back at the top.
          const k = (t.time % 26) / 26
          const roll = k < 0.25 ? 0 : k < 0.62 ? (k - 0.25) / 0.37 : 1
          const s = roll * roll * (roll < 1 ? 1 : 1) * 1.15
          const fade = k < 0.04 ? k / 0.04 : k > 0.92 ? Math.max(0.01, (1 - k) / 0.08) : 1
          place(o, -0.42 + s, 0.22, 0.12 - (s / 0.9) * 0.14, 0, roll > 0 && roll < 1 ? -0.12 : 0)
          o.scale.setScalar(Math.max(0.01, fade))
        },
      },
    ]
    return {
      mk,
      pieces,
      hit: { at: [0, 0, 0.12], size: 1.0 },
      people: [
        { x: -0.45, y: 0.5, h: -0.4, does: 'wave', ink: { top: '#2a6a4a' }, who: 'she' },
        { x: -0.7, y: -0.1, h: 0.0, does: 'think', ink: { top: '#7a8a9a' }, who: 'old he' },
        { x: 0.4, y: 0.7, h: -2.2, does: 'cheer', ink: { top: '#d9a82a' }, who: 'kid he' },
        { x: 0.55, y: -0.72, h: 2.2, does: 'cheer', ink: { top: '#c9453a' }, who: 'kid she' },
        { x: -0.95, y: -0.34, h: 0.5, does: 'wait', ink: { top: '#e8e1cc' }, who: 'he' },
      ],
      card: {
        icon: 'flag-checkered',
        tone: 'sky',
        title: 'Soapbox Start',
        sub: 'A bathtub, a chuck and a crate',
        text: 'Entries are judged on speed, style and runout. The chuck has less of the last than it looks.',
      },
    }
  },
}

// ---------------------------------------------------------------- the cat on the wall

export const dogWalker: Scene = {
  id: 'dogwalker',
  r: 1.05,
  make: () => {
    const mk = new Mk()
    // A little lawn for them to go round: a bench, a water bowl, a bin with a bag dispenser, a tree stump with a stick on it.
    mk.at(0.0, 0.0, 0.0, 0, () => {
      mk.cyl(0, 0, 0, 0.1, 0.012, '#6a7a52', 0.1, 0, 20)
      mk.ring(0, 0, 0.012, 0.1, 0.006, '#7a8a5c')
    })
    mk.cyl(0.0, 0.0, 0.012, 0.03, 0.01, '#d8d4c8', 0.03, 0, 12)
    mk.cyl(0.0, 0.0, 0.02, 0.026, 0.002, '#4a8ab8', 0.026, 0, 12)
    mk.cyl(-0.9, 0.5, 0, 0.035, 0.065, '#37513f', 0.03, 0, 12)
    mk.cyl(-0.9, 0.5, 0.065, 0.033, 0.005, '#26372c', 0.033, 0, 12)
    mk.box(-0.9, 0.465, 0.04, 0.02, 0.006, 0.02, '#e6b422', 0, 0.002)
    mk.cyl(0.85, -0.5, 0, 0.05, 0.05, '#7a5a3a', 0.046, 0, 12)
    mk.rod([0.83, -0.51, 0.052], [0.9, -0.47, 0.058], 0.004, '#8a6a42', 0.003, 0, 5)
    // The dogs: five, each of its own size and coat.
    const coats: Array<[string, string, number]> = [
      ['#c88c47', '#e3c58f', 1.0],
      ['#2f2a28', '#6a625c', 1.25],
      ['#e8dcc6', '#ffffff', 0.7],
      ['#8a6a4a', '#d9c49a', 0.9],
      ['#b8b2a8', '#e8e4dc', 1.1],
    ]
    const D = coats.map(([c, ch]) => dog(c, ch))
    const R = 0.68
    const walker = { th: 0, x: 0, y: 0, h: 0 }
    const side = [0.07, -0.09, 0.16, -0.17, 0.0]
    const lead = [0.2, 0.17, 0.12, 0.1, 0.3]
    const where = (i: number, t: number) => {
      const a = walker.th + 0.0
      const [fx, fy] = [-Math.sin(a), Math.cos(a)]
      const [lx, ly] = [-fy, fx]
      const wob = 0.02 * Math.sin(t * 1.3 + i * 2)
      return {
        x: walker.x + fx * (lead[i]! + wob) + lx * side[i]!,
        y: walker.y + fy * (lead[i]! + wob) + ly * side[i]!,
        a: Math.atan2(fy + ly * side[i]! * 0.4, fx + lx * side[i]! * 0.4),
      }
    }
    const step = (time: number) => {
      walker.th = time * 0.38
      walker.x = Math.cos(walker.th) * R
      walker.y = Math.sin(walker.th) * R
      walker.h = walker.th + Math.PI / 2
    }
    const pieces: Array<Piece> = []
    coats.forEach(([, , sc], i) => {
      const gait = 11 + i
      const bob = (t: number) => 0.006 * sc * Math.abs(Math.sin(t * gait * 0.5))
      pieces.push(
        {
          geo: D[i]!.body,
          at: [0, 0, 0],
          run: (o, t) => {
            step(t.time)
            const w = where(i, t.time)
            place(o, w.x, w.y, 0.0 + bob(t.time), w.a)
            o.scale.setScalar(sc)
          },
        },
        {
          geo: D[i]!.front,
          at: [0, 0, 0],
          run: (o, t) => {
            const w = where(i, t.time)
            place(
              o,
              w.x + Math.cos(w.a) * 0.05 * sc,
              w.y + Math.sin(w.a) * 0.05 * sc,
              0.075 * sc + bob(t.time) * 1.0,
              w.a,
              0.7 * Math.sin(t.time * gait * 0.5),
            )
            o.scale.setScalar(sc)
          },
        },
        {
          geo: D[i]!.hind,
          at: [0, 0, 0],
          run: (o, t) => {
            const w = where(i, t.time)
            place(
              o,
              w.x - Math.cos(w.a) * 0.045 * sc,
              w.y - Math.sin(w.a) * 0.045 * sc,
              0.075 * sc + bob(t.time),
              w.a,
              0.7 * Math.sin(t.time * gait * 0.5 + 1.2),
            )
            o.scale.setScalar(sc)
          },
        },
      )
    })
    // The leads: from the hand to every collar, with a sag.
    const cord = new Strand(5 * 4 + 1, 0.0028, '#c9322a')
    pieces.push({
      geo: cord.geo,
      at: [0, 0, 0],
      run: (o, t) => {
        o.position.set(0, 0, 0)
        o.rotation.set(0, 0, 0)
        const hx = walker.x - Math.sin(walker.th) * 0.04 + Math.cos(walker.th) * -0.05
        const hy = walker.y + Math.cos(walker.th) * 0.04 + Math.sin(walker.th) * -0.05
        let n = 0
        cord.set(n++, hx, hy, 0.16)
        for (let i = 0; i < 5; i++) {
          const w = where(i, t.time)
          const [dx, dy] = [w.x + Math.cos(w.a) * 0.03 * coats[i]![2], w.y + Math.sin(w.a) * 0.03 * coats[i]![2]]
          const dz = 0.105 * coats[i]![2]
          cord.set(n++, hx + (dx - hx) * 0.5, hy + (dy - hy) * 0.5, (0.16 + dz) / 2 - 0.02)
          cord.set(n++, dx, dy, dz)
          cord.set(n++, hx + (dx - hx) * 0.5, hy + (dy - hy) * 0.5, (0.16 + dz) / 2 - 0.02)
          cord.set(n++, hx, hy, 0.16)
        }
        cord.update()
      },
    })
    return {
      mk,
      pieces,
      hit: { at: [0, 0, 0.1], size: 1.0 },
      people: [{ x: R, y: 0, h: Math.PI / 2, does: 'walk', ink: { top: '#3a7a9a', legs: '#3a3a42' }, who: 'she' }],
      walk: (t, folk: Array<Folk>) => {
        step(t.time)
        folk[0]!.x = walker.x
        folk[0]!.y = walker.y
        folk[0]!.h = walker.h
        folk[0]!.does = 'walk'
      },
      card: {
        icon: 'dog',
        tone: 'orange',
        title: 'Dog Walker',
        sub: 'Five dogs, five leads, one loop',
        text: 'All five leads are the same length. The dogs have not been told.',
      },
    }
  },
}

// ---------------------------------------------------------------- the sailor and his parrot

export const sailor: Scene = {
  id: 'parrot',
  r: 0.85,
  make: () => {
    const mk = new Mk()
    // A sea chest, a barrel, a coil of rope, a ship's wheel on a post.
    mk.box(0.22, -0.2, 0, 0.16, 0.09, 0.07, '#7a4a2a', 0, 0.008)
    mk.box(0.22, -0.2, 0.07, 0.16, 0.09, 0.012, '#6a3e22', 0, 0.01)
    for (const x of [0.16, 0.28]) {
      mk.box(x, -0.2, 0.0, 0.01, 0.092, 0.082, C.dark, 0, 0.002)
    }
    mk.box(0.3, -0.2, 0.04, 0.006, 0.02, 0.016, C.brass, 0, 0.001)
    mk.lathe(
      -0.3,
      0.25,
      0,
      [
        [0.0, 0.0],
        [0.035, 0.0],
        [0.045, 0.04],
        [0.047, 0.07],
        [0.043, 0.11],
        [0.034, 0.11],
        [0, 0.108],
      ],
      '#8a5a32',
      0,
      14,
    )
    for (const z of [0.015, 0.095]) {
      mk.ring(-0.3, 0.25, z, 0.043, 0.003, C.dark)
    }
    mk.ring(0.35, 0.18, 0.006, 0.03, 0.007, '#c9a46a')
    mk.ring(0.35, 0.18, 0.013, 0.022, 0.007, '#d8b87a')
    mk.rod([-0.4, -0.32, 0.0], [-0.4, -0.32, 0.17], 0.01, '#6a3e22', 0.008, 0, 8)
    mk.ring(-0.4, -0.32, 0.17, 0.038, 0.004, '#8a5a32', 'y')
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU
      mk.rod(
        [-0.4, -0.32 - 0.0, 0.17],
        [-0.4 + Math.cos(a) * 0.052, -0.32, 0.17 + Math.sin(a) * 0.052],
        0.004,
        '#8a5a32',
        0.0045,
        0,
        6,
      )
    }
    mk.ball(-0.4, -0.32, 0.17, 0.011, 0.011, 0.011, C.brass, 0, 8)
    mk.at(0.0, 0.0, 0.0, 0.0, () => {
      mk.box(-0.15, 0.3, 0, 0.001, 0.001, 0.001, C.dark, 0, 0)
    })
    // The parrot, on the right shoulder of the man; his head bobs, now and then he spreads a wing.
    const green = '#2f9a4a'
    const bird = new Mk()
    bird.ball(0, 0, 0.0, 0.014, 0.011, 0.02, green, 0, 10)
    bird.ball(0.0, 0, 0.022, 0.011, 0.01, 0.011, '#d9322a', 0, 8)
    bird.ball(0.008, 0, 0.023, 0.006, 0.0075, 0.007, '#f4efe0', 0, 6)
    bird.ball(0.012, 0, 0.0285, 0.0022, 0.0022, 0.0022, '#16181c', 0, 4)
    bird.ball(0.014, 0, 0.022, 0.0065, 0.0055, 0.008, '#f0c030', 0, 6)
    bird.ball(0.021, 0, 0.019, 0.004, 0.003, 0.005, '#16181c', 0, 5)
    for (const s of [-1, 1]) {
      bird.ball(-0.002, s * 0.0105, 0.001, 0.005, 0.0035, 0.015, '#1f78c8', 0, 6)
    }
    bird.plank([-0.004, 0, -0.012], [-0.03, 0, -0.045], 0.011, 0.002, '#d9322a', 0, 0.0008)
    bird.plank([-0.004, 0.003, -0.012], [-0.028, 0.006, -0.046], 0.008, 0.002, '#1f78c8', 0, 0.0008)
    const me = { x: 0.0, y: 0.0 }
    const pieces: Array<Piece> = [
      {
        geo: bird.geometry(),
        at: [0, 0, 0],
        run: (o, t) => {
          const k = (t.time % 13) / 13
          const flap = k > 0.9 ? Math.sin(((k - 0.9) / 0.1) * Math.PI) : 0
          place(
            o,
            me.x,
            me.y,
            0.328 + 0.006 * flap,
            0.5 * Math.sin(t.time * 0.8) * 0.4 + 2.1,
            0.12 * Math.sin(t.time * 3.1) * 0.5,
            0.35 * flap * Math.sin(t.time * 26),
          )
        },
      },
    ]
    me.x = -0.045
    me.y = -0.022
    return {
      mk,
      pieces,
      hit: { at: [0, 0, 0.2], size: 0.6 },
      people: [
        {
          x: 0.0,
          y: 0.0,
          h: 0.4,
          does: 'talk',
          ink: { top: '#2a3a6a', legs: '#e8e1cc', hat: '#1c1e24' },
          who: 'old he',
        },
        { x: 0.28, y: 0.34, h: -2.4, does: 'think', ink: { top: '#c9a43a' }, who: 'kid he' },
      ],
      card: {
        icon: 'bird',
        tone: 'green',
        title: 'Old Sailor',
        sub: 'One parrot, no ship',
        text: 'The parrot repeats everything said within 0.02 of the part. It is the only inspector on site.',
      },
    }
  },
}
