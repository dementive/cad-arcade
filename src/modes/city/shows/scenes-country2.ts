import { sitting } from '../people/still'
import { TAU } from './strokes'
import { C, Cloth, hue, ink, Mk, type Piece, place, type Scene } from './scenes-kit'
import { bucket, crate, parasol, table } from './scenes-props'
import { tent } from './scenes-country'

/* Jungle and swamp, the coast, and the blossom country. */
const MOSS = '#5a8a3a'

// ---------------------------------------------------------------- jungle and swamp

const MAP = ink(120, 90, (c, w, h) => {
  c.fillStyle = '#e8d6a0'
  c.fillRect(0, 0, w, h)
  c.strokeStyle = '#6a3a1a'
  c.lineWidth = 2
  c.setLineDash([6, 4])
  c.beginPath()
  c.moveTo(14, 70)
  c.bezierCurveTo(30, 20, 60, 80, 100, 24)
  c.stroke()
  c.setLineDash([])
  c.strokeStyle = '#2a5a8a'
  c.beginPath()
  c.moveTo(0, 40)
  c.bezierCurveTo(30, 60, 60, 30, 120, 50)
  c.stroke()
  c.fillStyle = '#c9322a'
  c.font = '800 24px Georgia, serif'
  c.fillText('X', 96, 28)
})

const fern = (mk: Mk, x: number, y: number, s: number, seed: number, c = '#3f8a3a') => {
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + seed
    mk.tube(
      [
        [x, y, 0.01],
        [x + Math.cos(a) * 0.5 * s, y + Math.sin(a) * 0.5 * s, 0.1 * s],
        [x + Math.cos(a) * s, y + Math.sin(a) * s, 0.06 * s],
      ],
      0.006 * s,
      hue(c, '#9ac03a', 0.15 * (i % 3)),
      0,
      8,
      4,
    )
  }
}
const vine = (mk: Mk, x: number, y: number, h: number) =>
  mk.tube(
    [
      [x, y, h],
      [x + 0.02, y, h * 0.7],
      [x - 0.015, y + 0.01, h * 0.4],
      [x + 0.01, y, h * 0.1],
    ],
    0.004,
    '#3f6a2a',
    0,
    10,
    4,
  )

const explorers: Scene = {
  id: 'explorers',
  r: 1.0,
  biomes: ['jungle', 'swamp'],
  make: () => {
    const mk = new Mk()
    // A hex bolt head as big as a hut, standing in the moss and looking at you: chamfer, eyes, mouth, a washer under it and the thread where the earth gave way.
    mk.at(0.5, 0.0, 0, 3.14, () => {
      mk.cyl(0, 0, 0, 0.22, 0.024, hue(C.stone, MOSS, 0.35), 0.22, 0, 24)
      mk.cyl(0, 0, 0.024, 0.18, 0.28, hue(C.stone, MOSS, 0.22), 0.18, 0, 6)
      mk.cyl(0, 0, 0.3, 0.18, 0.026, hue(C.stone, MOSS, 0.3), 0.14, 0, 6)
      mk.cyl(0, 0, 0.325, 0.14, 0.004, hue(C.stone, MOSS, 0.4), 0.14, 0, 24)
      mk.ring(0, 0, 0.32, 0.105, 0.005, hue(C.stone, '#222', 0.3), 'z', 0, 24)
      // The face is on the +x flat: eyes and a mouth.
      for (const s of [-1, 1]) {
        mk.ball(0.166, s * 0.06, 0.2, 0.014, 0.026, 0.024, '#1c2418', 0, 8)
        mk.ball(0.166, s * 0.06, 0.2, 0.01, 0.015, 0.014, '#f2e8a0', 0.5, 6)
        mk.ball(0.172, s * 0.06, 0.2, 0.004, 0.006, 0.006, C.black, 0, 5)
      }
      mk.box(0.168, 0, 0.1, 0.012, 0.1, 0.02, '#1c2418', 0, 0.004)
      for (let i = 0; i < 5; i++) {
        mk.box(0.172, -0.04 + i * 0.02, 0.1, 0.006, 0.01, 0.014, '#cfc9ae', 0, 0.001)
      }
      mk.box(0.15, 0, 0.17, 0.03, 0.026, 0.05, hue(C.stone, MOSS, 0.2), 0, 0.01)
      // Moss on the top, roots over one corner.
      for (let i = 0; i < 6; i++) {
        mk.ball(Math.cos(i * 2) * 0.1, Math.sin(i * 2) * 0.1, 0.33, 0.05, 0.04, 0.012, MOSS, 0, 6)
      }
      for (let i = 0; i < 3; i++) {
        mk.tube(
          [
            [-0.1, 0.2 - i * 0.04, 0.3],
            [-0.14, 0.18 - i * 0.04, 0.14],
            [-0.1, 0.16 - i * 0.04, 0.0],
          ],
          0.007,
          '#5a4028',
          0,
          10,
          5,
        )
      }
      // The thread, half buried, a nut that did not make it.
      mk.cyl(-0.28, 0.05, 0.0, 0.05, 0.12, '#8a8a78', 0.05, 0, 12)
      for (let i = 0; i < 6; i++) {
        mk.ring(-0.28, 0.05, 0.015 + i * 0.018, 0.05, 0.004, '#6a6a5a', 'z', 0, 14)
      }
    })
    // The camp table with a map and a magnifier, a stack of cases, a pith helmet and a lantern.
    table(mk, -0.25, -0.3, 0.3, 0.3, 0.2, '#8a6a42', 0.13)
    mk.at(-0.25, -0.3, 0.13, 0.3, () => {
      mk.box(0, 0, 0, 0.2, 0.15, 0.002, '#e8d6a0', 0, 0.0005)
      mk.sign(MAP, [0, 0, 0.0025], [0, 0, 1], 0.19, 0.14)
      mk.ring(0.08, 0.04, 0.003, 0.012, 0.0022, C.brass, 'z', 0, 10)
      mk.rod([0.092, 0.04, 0.003], [0.12, 0.05, 0.003], 0.0025, C.brass)
      mk.cyl(-0.08, -0.05, 0.002, 0.011, 0.03, C.brass, 0.01, 0.6, 8)
      mk.cyl(-0.08, -0.05, 0.032, 0.007, 0.01, C.brass, 0.0, 0, 8)
    })
    crate(mk, -0.55, -0.55, 0.2, 0.13, 0.09, 0.07, '#7a6a42')
    crate(mk, -0.55, -0.55, 0.3, 0.1, 0.08, 0.06, '#6a7a4a')
    mk.box(-0.55, -0.55, 0.13, 0.1, 0.08, 0.06, '#6a7a4a', 0, 0.004)
    tent(mk, -0.7, 0.45, -0.4, 0.34, 0.26, 0.22, '#6a8a4a')
    // The jungle round it: ferns, big leaves and hanging vines.
    for (const [x, y, s, c] of [
      [0.0, 0.72, 0.16, 0],
      [0.8, 0.55, 0.13, 1],
      [0.85, -0.5, 0.15, 2],
      [-0.2, -0.78, 0.12, 3],
      [-0.95, 0.0, 0.14, 4],
    ] satisfies Array<[number, number, number, number]>) {
      fern(mk, x, y, s, c)
    }
    for (const [x, y] of [
      [0.3, 0.2],
      [0.7, 0.3],
      [0.35, -0.2],
    ] as const) {
      vine(mk, x, y, 0.4)
    }
    return {
      mk,
      hit: { at: [0.5, 0, 0.2], size: 0.8 },
      people: [
        {
          x: -0.05,
          y: -0.1,
          h: 0.2,
          does: 'think',
          ink: { top: '#c9b46a', hat: '#d8c89a', legs: '#6a6a4a' },
          who: 'he',
        },
        { x: 0.15, y: 0.18, h: -0.3, does: 'wave', ink: { top: '#7a8a5a', hat: '#d8c89a' }, who: 'she' },
        { x: -0.28, y: -0.1, h: 1.4, does: 'talk', ink: { top: '#e8e1cc', hat: '#d8c89a' }, who: 'old he' },
      ],
      card: {
        icon: 'map-trifold',
        tone: 'green',
        title: 'Lost Temple',
        sub: 'An expedition, a map and a very big bolt',
        text: 'The stone head is an M300 hex bolt. The map says X. The map is out by 0.02, which is the jungle.',
      },
      update: (t) => {
        if (t.night > 0.4) {
          t.puff('firefly', 0.3, 0.1, 0.12, t.dt * 0.6)
        } else {
          t.puff('dragonfly', 0.1, 0.3, 0.14, t.dt * 0.15)
        }
      },
    }
  },
}

const hammock: Scene = {
  id: 'hammock',
  r: 0.95,
  biomes: ['jungle', 'swamp'],
  make: () => {
    const mk = new Mk()
    // Two weathered posts, leaning a little, with rope wound at the hammock height; a coconut and a cocktail on a stump.
    const post = (x: number, lean: number) => {
      mk.tube(
        [
          [x, 0, 0],
          [x + lean * 0.4, 0, 0.2],
          [x + lean, 0, 0.42],
        ],
        0.02,
        '#8d7a64',
        0,
        12,
        7,
      )
      mk.tube(
        [
          [x, 0.004, 0.0],
          [x + lean * 0.4, 0.004, 0.2],
          [x + lean, 0.004, 0.42],
        ],
        0.008,
        '#6e5d4b',
        0,
        6,
        5,
      )
      for (let i = 0; i < 4; i++) {
        mk.ring(x + lean * 0.4, 0, 0.19 + i * 0.008, 0.021, 0.0025, '#d9cfae', 'z', 0, 9)
      }
      mk.box(x + lean, 0, 0.42, 0.05, 0.05, 0.008, '#7a6a56', 0, 0.002)
    }
    post(-0.5, -0.03)
    post(0.5, 0.03)
    // The hammock: a net of cord and a canvas bed, hung from the trunks; the whole thing is a piece that sways.
    const net = new Mk()
    const sag = (u: number) => 0.2 + -0.17 * (1 - (2 * u - 1) ** 2)
    const [xa, xb] = [-0.4, 0.4]
    for (let i = 0; i < 18; i++) {
      const [u0, u1] = [i / 18, (i + 1) / 18]
      net.plank(
        [xa + (xb - xa) * u0, 0, sag(u0)],
        [xa + (xb - xa) * u1, 0, sag(u1)],
        0.085,
        0.004,
        i % 3 === 1 ? '#e8d6a0' : i % 3 !== 0 ? '#c9532a' : '#2a7a8a',
        0,
        0.002,
      )
      for (const s of [-1, 1]) {
        net.rod(
          [xa + (xb - xa) * u0, s * 0.042, sag(u0)],
          [xa + (xb - xa) * u1, s * 0.042, sag(u1)],
          0.003,
          '#f4efe0',
          0.003,
          0,
          4,
        )
      }
    }
    for (const s of [-1, 1]) {
      for (const [x, z] of [
        [xa, 0.2],
        [xb, 0.2],
      ] satisfies Array<[number, number]>) {
        net.rod([x, s * 0.042, z], [x * 1.25, 0, 0.23], 0.002, '#e8dcc0', 0.002, 0, 4)
      }
    }
    // A woman in it (a seated pose reading), a bowl of fruit and a drink on the stump.
    net.raw(sittingIn())
    mk.cyl(0.0, 0.22, 0.0, 0.035, 0.06, '#8a6a42', 0.032, 0, 10)
    mk.lathe(
      0.0,
      0.22,
      0.06,
      [
        [0, 0],
        [0.011, 0],
        [0.003, 0.008],
        [0.003, 0.022],
        [0.012, 0.045],
        [0.0105, 0.045],
        [0.0006, 0.023],
        [0.0006, 0.009],
        [0, 0.007],
      ],
      '#e6eef0',
      0,
      9,
    )
    mk.ball(0.0, 0.22, 0.095, 0.007, 0.007, 0.007, '#f08a2a', 0, 5)
    mk.rod([0.003, 0.22, 0.11], [0.012, 0.22, 0.118], 0.0012, '#e0405a', 0.0012, 0, 4)
    mk.ball(-0.3, 0.3, 0.012, 0.03, 0.02, 0.012, '#3f8a3a', 0, 6)
    for (const [x, y, c] of [
      [0.2, -0.3, '#f0c030'],
      [0.23, -0.29, '#e8602a'],
      [0.21, -0.32, '#e0405a'],
    ] satisfies Array<[number, number, string]>) {
      mk.ball(x, y, 0.01, 0.014, 0.014, 0.012, c, 0, 6)
    }
    const pieces: Array<Piece> = [
      { geo: net.geometry(), at: [0, 0, 0], run: (o, t) => place(o, 0, 0, 0, 0, 0, 0.03 * Math.sin(t.time * 0.9)) },
    ]
    return {
      mk,
      pieces,
      hit: { at: [0, 0, 0.1], size: 0.8 },
      people: [{ x: 0.0, y: 0.0, z: 0.0, h: 1.5, does: 'float', ink: { top: '#e07a2c', hat: '#e8e1cc' }, who: 'she' }],
      card: {
        icon: 'plant',
        tone: 'green',
        title: 'Hammock',
        sub: 'Two posts, one rope, no plans',
        text: 'Catenary, to within 0.02 of the textbook. The lunch break is not in the textbook.',
      },
      update: (t) => {
        if (Math.random() < t.dt * 0.5) {
          t.puff('green', -0.4, 0.0, 0.5, 1, { size: 0.5 })
        }
      },
    }
  },
}
const sittingIn = () => sitting(0.0, 0, 0.065, '#e07a2c', { size: 0.9, rows: false })

const swampFisher: Scene = {
  id: 'dock',
  r: 1.0,
  biomes: ['swamp', 'jungle'],
  make: () => {
    const mk = new Mk()
    // A pond (dark, a ring of mud), a dock on piles, lily pads with flowers, cattails, a heron standing in the shallows.
    mk.cyl(0, 0, 0.0, 0.7, 0.003, '#3a3a22', 0.7, 0, 28)
    mk.cyl(0, 0, 0.003, 0.62, 0.003, '#3f5a52', 0.62, 0, 28)
    mk.at(-0.65, 0, 0, 0, () => {
      for (const y of [-0.06, 0.06]) {
        for (const x of [0.0, 0.3, 0.6]) {
          mk.rod([x, y, -0.02], [x, y, 0.08], 0.008, '#4a3a28')
        }
      }
      for (let i = 0; i < 10; i++) {
        mk.box(0.03 + i * 0.065, 0, 0.08, 0.06, 0.16, 0.01, hue('#8a6a42', '#4a3a28', 0.1 + 0.1 * (i % 3)), 0, 0.002)
      }
      mk.cyl(0.62, 0.06, 0.09, 0.008, 0.012, '#c9a46a', 0.008, 0, 7)
    })
    for (const [x, y] of [
      [0.1, 0.2],
      [0.25, -0.2],
      [-0.1, -0.3],
      [0.3, 0.1],
      [-0.3, 0.2],
      [0.0, -0.05],
    ] as const) {
      mk.cyl(x, y, 0.006, 0.04, 0.002, '#3f8a3a', 0.04, 0, 10)
      if (x + y > 0.2 || x < -0.2) {
        mk.ball(x, y, 0.012, 0.01, 0.01, 0.01, '#f4a8c4', 0, 6)
      }
    }
    for (let i = 0; i < 9; i++) {
      const a = 0.8 + i * 0.25
      const [x, y] = [Math.cos(a) * 0.6 + 0.0, -Math.sin(a) * 0.6]
      mk.rod([x, y, 0.0], [x + 0.005, y, 0.16 + 0.03 * (i % 3)], 0.0028, '#6a8a3a', 0.0028, 0, 4)
      if (i % 2 !== 0) {
        mk.cyl(x + 0.005, y, 0.12 + 0.03 * (i % 3), 0.007, 0.03, '#6a3a22', 0.006, 0, 6)
      }
    }
    // The heron: grey, long legs, S-neck; a piece for its head striking now and then.
    const heron = new Mk()
    heron.rod([0, 0.006, 0], [0.002, 0.006, 0.09], 0.0022, '#c9a46a', 0.002, 0, 4)
    heron.rod([0, -0.006, 0], [0.002, -0.006, 0.09], 0.0022, '#c9a46a', 0.002, 0, 4)
    heron.ball(0, 0, 0.11, 0.032, 0.014, 0.017, '#9aa4ae', 0, 9)
    heron.plank([-0.02, 0, 0.12], [-0.06, 0, 0.096], 0.012, 0.003, '#9aa4ae', 0, 0.001)
    const neck = new Mk()
    neck.tube(
      [
        [0, 0, 0],
        [0.012, 0, 0.012],
        [0.003, 0, 0.03],
        [0.016, 0, 0.046],
      ],
      0.0045,
      '#e8ecee',
      0,
      10,
      5,
    )
    neck.ball(0.021, 0, 0.052, 0.009, 0.006, 0.006, '#e8ecee', 0, 6)
    neck.rod([0.028, 0, 0.052], [0.06, 0, 0.045], 0.0028, '#e8b63a', 0.0004, 0, 4)
    neck.rod([0.02, -0.002, 0.0575], [0.008, -0.002, 0.07], 0.0012, C.black, 0.0008, 0, 3)
    const [hx, hy] = [0.25, 0.4]
    const frog = new Mk()
    frog.ball(0, 0, 0.007, 0.012, 0.009, 0.007, '#6aa83a', 0, 7)
    frog.ball(0.009, 0, 0.012, 0.007, 0.007, 0.006, '#6aa83a', 0, 6)
    for (const s of [-1, 1]) {
      frog.ball(0.012, s * 0.005, 0.0165, 0.0035, 0.0035, 0.0035, '#f0f0b0', 0, 4)
      frog.rod([-0.006, s * 0.008, 0.004], [-0.018, s * 0.012, 0.002], 0.003, '#5a983a', 0.0025, 0, 4)
    }
    const pieces: Array<Piece> = [
      { geo: heron.geometry(), at: [0, 0, 0], run: (o) => place(o, hx, hy, 0.004, -1.9) },
      {
        geo: neck.geometry(),
        at: [0, 0, 0],
        run: (o, t) => {
          const k = (t.time % 9) / 9
          const strike = k > 0.85 ? Math.sin(((k - 0.85) / 0.15) * Math.PI) : 0
          place(o, hx + 0.0, hy + 0.0, 0.12, -1.9, 0.9 * strike + 0.05 * Math.sin(t.time))
          o.position.z = 0.12
        },
      },
      {
        geo: frog.geometry(),
        at: [0, 0, 0],
        run: (o, t) => {
          const k = (t.time % 7) / 7
          const j = k > 0.7 ? (k - 0.7) / 0.3 : 0
          const x = 0.1 + 0.1 * (j > 0 ? 1 : 0) * Math.min(1, j * 1.4)
          place(o, x, 0.2 + 0.0, 0.01 + 0.04 * Math.sin(Math.min(1, j) * Math.PI) * (j > 0 && j < 1 ? 1 : 0), 0.3)
        },
      },
    ]
    return {
      mk,
      pieces,
      hit: { at: [-0.2, 0, 0.1], size: 0.9 },
      people: [
        { x: -0.1, y: 0.0, z: 0.09, h: 0.0, does: 'sit', ink: { top: '#a8452c', hat: '#d8c89a' }, who: 'old he' },
        { x: -0.55, y: 0.34, h: -1.2, does: 'think', ink: { top: '#3f6a8a' }, who: 'kid she' },
      ],
      card: {
        icon: 'fish',
        tone: 'green',
        title: 'The Dock',
        sub: 'One rod, one heron, one frog',
        text: 'The heron and the fisherman have the same plan. The frog has an alibi.',
      },
      update: (t) => {
        if (t.night > 0.4) {
          t.puff('firefly', 0.0, 0.0, 0.1, t.dt * 0.7)
        }
      },
    }
  },
}

// ---------------------------------------------------------------- the coast

const SAND = '#e8d6a2'
const SANDD = '#c9b07a'
const castleSign = ink(120, 40, (c, w, h) => {
  c.fillStyle = '#f4ecd8'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#2a4a6a'
  c.textAlign = 'center'
  c.font = '800 16px Georgia, serif'
  c.fillText('BUILT TO PRINT', w / 2, 18)
  c.font = 'italic 600 12px Georgia, serif'
  c.fillText('scale 1:5000', w / 2, 34)
})

const sandcastle: Scene = {
  id: 'sandcastle',
  r: 0.95,
  biomes: ['coast'],
  make: () => {
    const mk = new Mk()
    // A moat (a ring of damp sand with a little water), a curtain wall with crenels, four round towers with cone roofs, a keep with gear-tooth top.
    mk.cyl(0, 0, 0.0, 0.62, 0.003, hue(SAND, '#5a4a2a', 0.2), 0.62, 0, 30)
    mk.ring(0, 0, 0.004, 0.52, 0.04, '#5a8aa8', 'z', 0, 30)
    mk.cyl(0, 0, 0, 0.46, 0.04, SAND, 0.5, 0, 30)
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU
      if (i % 2 !== 0) {
        continue
      }
      mk.at(Math.cos(a) * 0.34, Math.sin(a) * 0.34, 0.12, a, () => mk.box(0, 0, 0, 0.022, 0.04, 0.026, SAND, 0, 0.004))
    }
    mk.cyl(0, 0, 0.0, 0.34, 0.12, SAND, 0.34, 0, 30)
    mk.cyl(0, 0, 0.116, 0.32, 0.01, SANDD, 0.33, 0, 30)
    for (let i = 0; i < 4; i++) {
      const a = i * (TAU / 4) + 0.785
      const [x, y] = [Math.cos(a) * 0.34, Math.sin(a) * 0.34]
      mk.cyl(x, y, 0.0, 0.065, 0.2, SAND, 0.058, 0, 14)
      mk.cyl(x, y, 0.2, 0.07, 0.012, SANDD, 0.07, 0, 14)
      mk.cyl(x, y, 0.212, 0.06, 0.07, SAND, 0.0, 0, 14)
      mk.rod([x, y, 0.28], [x, y, 0.34], 0.0015, C.wood)
      mk.flat(
        [x, y, 0.34],
        [x, y, 0.315],
        [x + 0.03, y, 0.322],
        [x + 0.03, y, 0.335],
        ['#d9322a', '#2f6fb0', '#e6b422', '#3a9a4a'][i]!,
      )
      for (const k of [0.3, 0.5, 0.7]) {
        mk.box(x + 0.058, y + (k - 0.5) * 0.02, 0.1 + k * 0.05, 0.004, 0.008, 0.022, C.dark, 0, 0.001)
      }
    }
    // Keep: a gear, 16 teeth around a core; the bucket-made shape.
    mk.cyl(0, 0, 0.12, 0.16, 0.12, SAND, 0.15, 0, 24)
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU
      mk.at(Math.cos(a) * 0.162, Math.sin(a) * 0.162, 0.2, a, () =>
        mk.box(0, 0, 0, 0.026, 0.028, 0.044, SAND, 0, 0.004),
      )
    }
    mk.cyl(0, 0, 0.2, 0.06, 0.04, SANDD, 0.06, 0, 16)
    mk.sign(castleSign, [0.34 + 0.0, 0.0, 0.07], [1, 0, 0.1], 0.1, 0.034)
    // The gate: an arch in the wall on the +x side, with a plank bridge over the moat.
    mk.at(0.33, 0, 0, 0, () => {
      mk.box(0.0, 0, 0.0, 0.02, 0.06, 0.07, '#4a3a22', 0, 0.01)
      mk.box(0.01, 0, 0.0, 0.02, 0.05, 0.05, '#2a2418', 0, 0.01)
    })
    mk.plank([0.34, 0, 0.012], [0.66, 0, 0.0], 0.05, 0.006, '#a8794a', 0, 0.002)
    // Shells pressed round the keep, a flag, a bucket and a spade, a kid's sandals.
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU
      mk.ball(
        Math.cos(a) * 0.24,
        Math.sin(a) * 0.24,
        0.127,
        0.011,
        0.01,
        0.005,
        i % 2 !== 0 ? '#f0d8d0' : '#f4e8d8',
        0,
        5,
      )
    }
    mk.at(0.78, -0.25, 0, 0.4, () => {
      mk.lathe(
        0,
        0,
        0,
        [
          [0.024, 0.0],
          [0.03, 0.05],
          [0.027, 0.05],
          [0.021, 0.0],
        ],
        '#d9322a',
        0,
        12,
      )
      mk.rod([0.0, 0.0, 0.0], [0.07, 0, 0.0], 0.0, '#000', 0.0, 0, 3)
    })
    mk.rod([0.7, 0.3, 0.0], [0.78, 0.36, 0.012], 0.003, '#c9a46a')
    mk.box(0.8, 0.38, 0.011, 0.03, 0.026, 0.003, '#2f6fb0', 0, 0.001)
    mk.box(-0.78, 0.4, 0.0, 0.03, 0.012, 0.006, '#e6b422', 0, 0.002)
    mk.box(-0.76, 0.42, 0.0, 0.03, 0.012, 0.006, '#e6b422', 0, 0.002)
    // The crab walks round the moat.
    const crab = new Mk()
    crab.ball(0, 0, 0.007, 0.012, 0.015, 0.006, '#d9503a', 0, 8)
    for (const s of [-1, 1]) {
      crab.ball(0.0, s * 0.026, 0.01, 0.007, 0.0045, 0.0045, '#d9503a', 0, 5)
      crab.ball(0.009, s * 0.006, 0.0135, 0.002, 0.002, 0.003, C.black, 0, 4)
      for (let i = 0; i < 3; i++) {
        crab.rod(
          [0.004 - i * 0.005, s * 0.012, 0.006],
          [0.01 - i * 0.008, s * 0.03, 0.0],
          0.0013,
          '#c9402c',
          0.001,
          0,
          3,
        )
      }
    }
    const pieces: Array<Piece> = [
      {
        geo: crab.geometry(),
        at: [0, 0, 0],
        run: (o, t) => {
          const a = -t.time * 0.2
          const [x, y] = [Math.cos(a) * 0.52, Math.sin(a) * 0.52]
          place(o, x, y, 0.036, a - Math.PI / 2 + 0.0, 0, 0.12 * Math.sin(t.time * 13))
          o.rotation.x = 0.12 * Math.sin(t.time * 13)
        },
      },
    ]
    return {
      mk,
      pieces,
      hit: { at: [0, 0, 0.15], size: 0.8 },
      people: [
        { x: 0.58, y: -0.58, h: 2.4, does: 'dig', ink: { top: '#d9322a', hat: '#e6b422' }, who: 'kid he' },
        { x: -0.7, y: -0.5, h: 0.7, does: 'wave', ink: { top: '#3f8aa8', hat: '#e8e1cc' }, who: 'she' },
        { x: 0.78, y: 0.2, h: 3.1, does: 'think', ink: { top: '#7a5a3a' }, who: 'old he' },
      ],
      card: {
        icon: 'house-simple',
        tone: 'gold',
        title: 'Sandcastle',
        sub: 'Built to print, scale 1:5000',
        text: 'The keep is a 16-tooth gear, module 20. It will not survive the tide, or the first inspection.',
      },
    }
  },
}

const volley: Scene = {
  id: 'volley',
  r: 1.05,
  biomes: ['coast'],
  make: () => {
    const mk = new Mk()
    // The court: boundary lines in white tape, two posts with a net (a mesh of lines) and a band on top, antenna rods.
    for (const s of [-1, 1]) {
      mk.box(0, s * 0.6, 0.0, 1.3, 0.01, 0.004, '#f4efe0', 0, 0.001)
    }
    for (const s of [-1, 1]) {
      mk.box(s * 0.65, 0, 0.0, 0.01, 1.2, 0.004, '#f4efe0', 0, 0.001)
    }
    for (const s of [-1, 1]) {
      mk.cyl(0, s * 0.45, 0, 0.011, 0.5, '#c9ccd0', 0.009, 0, 8)
      mk.box(0, s * 0.45, 0.5, 0.012, 0.012, 0.01, '#d9322a', 0, 0.002)
    }
    mk.box(0, 0, 0.44, 0.004, 0.9, 0.07, '#f4efe0', 0, 0.001)
    for (let i = 0; i < 40; i++) {
      mk.rod([0, -0.45 + i * 0.0225, 0.2], [0, -0.45 + i * 0.0225, 0.44], 0.0007, '#16181c', 0.0007, 0, 3)
    }
    for (let j = 0; j < 8; j++) {
      mk.rod([0, -0.45, 0.22 + j * 0.03], [0, 0.45, 0.22 + j * 0.03], 0.0007, '#16181c', 0.0007, 0, 3)
    }
    mk.rod([0, -0.45, 0.5], [0, 0.45, 0.5], 0.0012, '#16181c', 0.0012, 0, 3)
    // A water bottle, towels, a speaker, a scoreboard of flip numbers.
    mk.cyl(0.5, 0.7, 0.0, 0.01, 0.04, '#4aa8d8', 0.01, 0, 8)
    mk.box(-0.4, 0.75, 0.0, 0.14, 0.07, 0.004, '#d9322a', 0, 0.001)
    mk.box(-0.4, 0.75, 0.004, 0.14, 0.03, 0.001, '#f4efe0', 0, 0.0005)
    mk.box(0.15, -0.75, 0.0, 0.05, 0.04, 0.05, '#2a2d31', 0, 0.006)
    mk.ball(0.15, -0.75, 0.04, 0.012, 0.012, 0.004, '#6a7278', 0, 5)
    mk.rod([-0.7, -0.7, 0.0], [-0.7, -0.7, 0.2], 0.004, C.woodDark)
    mk.box(-0.7, -0.7, 0.2, 0.012, 0.1, 0.07, '#f4efe0', 0, 0.003)
    mk.box(-0.7, -0.7, 0.2, 0.014, 0.04, 0.05, '#2f6fb0', 0, 0.002)
    // The ball is hit across the net every 2.6 seconds, up high in an arc that goes properly over it.
    const ball = new Mk()
      .ball(0, 0, 0, 0.021, 0.021, 0.021, '#f4efe0', 0, 10)
      .ring(0, 0, 0, 0.0205, 0.0014, '#2f6fb0', 'x', 0, 14)
      .ring(0, 0, 0, 0.0205, 0.0014, '#e6b422', 'y', 0, 14)
      .geometry()
    const SPOTS: Array<[number, number]> = [
      [-0.38, -0.2],
      [-0.4, 0.22],
      [0.38, 0.2],
      [0.4, -0.2],
    ]
    const T = 1.3
    const pieces: Array<Piece> = [
      {
        geo: ball,
        at: [0, 0, 0],
        run: (o, t) => {
          const n = Math.floor(t.time / T)
          const u = (t.time / T) % 1
          // 0: from the left to the right; 1: back, from another player to another.
          const side = n % 2
          const from = SPOTS[side * 2 + ((n % 4 < 2 ? 0 : 1) % 2) === 0 ? (side !== 0 ? 2 : 0) : side !== 0 ? 3 : 1]!
          const to = SPOTS[(1 - side) * 2 + ((n + 1) % 4 < 2 ? 0 : 1)]!
          const x = from[0] + (to[0] - from[0]) * u
          const y = from[1] + (to[1] - from[1]) * u
          const z = 0.2 + 0.5 * 4 * u * (1 - u)
          place(o, x, y, z + 0.021, 0, t.time * 5)
        },
      },
    ]
    return {
      mk,
      pieces,
      hit: { at: [0, 0, 0.3], size: 1.0 },
      people: [
        { x: -0.38, y: -0.2, h: 0.1, does: 'cheer', ink: { top: '#e8e1cc', legs: '#d9322a' }, who: 'he' },
        { x: -0.4, y: 0.22, h: -0.1, does: 'ball', ink: { top: '#2f6fb0', legs: '#f4efe0' }, who: 'she' },
        { x: 0.38, y: 0.2, h: Math.PI - 0.1, does: 'ball', ink: { top: '#e6b422', legs: '#2a2d31' }, who: 'she' },
        { x: 0.4, y: -0.2, h: Math.PI + 0.1, does: 'cheer', ink: { top: '#3a9a4a', legs: '#e8e1cc' }, who: 'he' },
        { x: -0.35, y: 0.8, h: -1.3, does: 'wait', ink: { top: '#c9a43a' }, who: 'old she' },
      ],
      card: {
        icon: 'volleyball',
        tone: 'sky',
        title: 'Beach Volleyball',
        sub: 'Net height 2.43 m, to 0.02',
        text: "The ball clears the net by a projectile's margin. The score is kept by whoever remembers it.",
      },
    }
  },
}

const sunbathers: Scene = {
  id: 'sunbathers',
  r: 1.0,
  biomes: ['coast'],
  make: () => {
    const mk = new Mk()
    const lounger = (x: number, y: number, a: number, c1: string) =>
      mk.at(x, y, 0, a, () => {
        for (let i = 0; i < 6; i++) {
          mk.box(
            -0.07 + i * 0.026,
            0,
            0.032 + (i > 3 ? (i - 3) * 0.0 : 0),
            0.024,
            0.075,
            0.006,
            i % 2 !== 0 ? c1 : '#f4efe0',
            0,
            0.002,
          )
        }
        mk.plank([-0.07, 0, 0.038], [-0.14, 0, 0.1], 0.075, 0.006, '#f4efe0', 0, 0.002)
        mk.plank([-0.09, 0, 0.044], [-0.14, 0, 0.1], 0.075, 0.003, c1, 0, 0.001)
        for (const s of [-1, 1]) {
          mk.rod([0.12, s * 0.04, 0.0], [0.12, s * 0.04, 0.03], 0.004, C.steel)
          mk.rod([-0.02, s * 0.04, 0.0], [-0.02, s * 0.04, 0.03], 0.004, C.steel)
          mk.rod([-0.07, s * 0.04, 0.036], [0.13, s * 0.04, 0.036], 0.004, C.steel)
        }
      })
    lounger(-0.3, 0.0, 0.3, '#2f8aa8')
    lounger(0.2, -0.38, 0.0, '#d9503a')
    parasol(mk, -0.3, 0.0, 0.3, 0.42, '#f08a2a', '#f4efe0', 12)
    // A towel on the sand with a book and sunglasses, a cooler, a bucket, flip-flops, a ball, a rolled mat.
    mk.box(0.45, 0.35, 0.0, 0.2, 0.12, 0.003, '#2f6fb0', 0, 0.001)
    for (let i = 0; i < 4; i++) {
      mk.box(0.45, 0.35 - 0.04 + i * 0.027, 0.003, 0.2, 0.01, 0.001, '#f4efe0', 0, 0)
    }
    mk.box(0.52, 0.36, 0.004, 0.04, 0.03, 0.007, '#d9322a', 0, 0.001)
    mk.ring(0.4, 0.36, 0.006, 0.008, 0.0012, C.dark, 'z', 0, 8)
    mk.ring(0.425, 0.36, 0.006, 0.008, 0.0012, C.dark, 'z', 0, 8)
    mk.box(0.12, -0.15, 0.0, 0.1, 0.07, 0.06, '#d9322a', 0, 0.008)
    mk.box(0.12, -0.15, 0.06, 0.104, 0.074, 0.01, '#f4efe0', 0, 0.003)
    mk.ball(-0.6, -0.35, 0.021, 0.021, 0.021, 0.021, '#e6b422', 0, 8)
    for (const x of [0.62, 0.66]) {
      mk.box(x, -0.45, 0.0, 0.016, 0.034, 0.005, '#e8509a', 0, 0.002)
    }
    bucket(mk, 0.72, 0.0, 0.025, 0.04, '#2f6fb0')
    // A lifebuoy leaning on a post, a seagull on top.
    mk.rod([-0.75, 0.4, 0.0], [-0.75, 0.4, 0.2], 0.007, '#c9a46a')
    mk.ring(-0.75, 0.38, 0.14, 0.04, 0.012, '#d9322a', 'y', 0, 16)
    mk.ball(-0.75, 0.4, 0.21, 0.02, 0.012, 0.012, '#f2f2f0', 0, 7)
    mk.ball(-0.735, 0.4, 0.22, 0.01, 0.009, 0.009, '#f2f2f0', 0, 6)
    mk.rod([-0.724, 0.4, 0.22], [-0.71, 0.4, 0.218], 0.003, '#e6b422', 0.0006, 0, 4)
    mk.plank([-0.76, 0.4, 0.21], [-0.8, 0.4, 0.208], 0.012, 0.002, '#9aa4ae', 0, 0.001)
    return {
      mk,
      hit: { at: [0, 0, 0.12], size: 0.9 },
      people: [
        { x: -0.3, y: 0.0, z: 0.03, h: 0.3, does: 'fan', ink: { top: '#e8509a', legs: '#2f8aa8' }, who: 'she' },
        { x: 0.2, y: -0.38, z: 0.03, h: 0.0, does: 'sit', ink: { top: '#e8e1cc', legs: '#2f6fb0' }, who: 'he' },
        { x: 0.7, y: 0.25, h: 2.8, does: 'dig', ink: { top: '#e6b422' }, who: 'kid she' },
      ],
      card: {
        icon: 'umbrella',
        tone: 'orange',
        title: 'Sunbathers',
        sub: 'SPF 50, parasol 1.2 m, two loungers',
        text: 'Both are being heat treated: 30 minutes a side, then quench in the sea. Nobody is within 0.02 of done.',
      },
      update: (t) => t.puff('glint', -0.3, 0.0, 0.1, t.dt * 0.06),
    }
  },
}

const GUARD = ink(110, 44, (c, w, h) => {
  c.fillStyle = '#d9322a'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#f4efe0'
  c.textAlign = 'center'
  c.font = '800 20px Georgia, serif'
  c.fillText('LIFEGUARD', w / 2, 20)
  c.font = '600 12px Georgia, serif'
  c.fillText('swim between the flags', w / 2, 38)
})
const lifeguard: Scene = {
  id: 'lifeguard',
  r: 1.0,
  biomes: ['coast'],
  make: () => {
    const mk = new Mk()
    const wood = '#e8e1cc'
    // The tower chair: four legs braced, a ladder, a platform with a rail, a back, a canopy. Platform at 0.3.
    mk.at(0.0, 0.0, 0, 0.0, () => {
      for (const [x, y] of [
        [-0.09, -0.09],
        [0.09, -0.09],
        [0.09, 0.09],
        [-0.09, 0.09],
      ] as const) {
        mk.rod([x * 1.4, y * 1.4, 0], [x, y, 0.3], 0.009, wood, 0.008, 0, 6)
      }
      for (const z of [0.1, 0.19]) {
        for (const s of [-1, 1]) {
          mk.rod([-0.13 + 0.0, s * 0.125, z], [0.13, s * 0.125, z], 0.004, '#c9322a')
          mk.rod([s * 0.125, -0.13, z], [s * 0.125, 0.13, z], 0.004, '#c9322a')
        }
      }
      mk.box(0, 0, 0.3, 0.26, 0.26, 0.012, '#c9a46a', 0, 0.004)
      for (const s of [-1, 1]) {
        mk.box(-0.1, s * 0.12, 0.31, 0.012, 0.012, 0.1, wood, 0, 0.002)
        mk.box(0.1, s * 0.12, 0.31, 0.012, 0.012, 0.08, wood, 0, 0.002)
      }
      mk.box(0.12, 0, 0.36, 0.01, 0.26, 0.012, wood, 0, 0.002)
      mk.box(-0.12, 0, 0.35, 0.01, 0.26, 0.06, wood, 0, 0.003)
      for (const s of [-1, 1]) {
        mk.rod([0.16 + 0.0, s * 0.045, 0.0], [0.14, s * 0.045, 0.3], 0.004, wood)
      }
      for (let i = 0; i < 7; i++) {
        mk.rod([0.162 - i * 0.003, -0.045, 0.04 + i * 0.037], [0.162 - i * 0.003, 0.045, 0.04 + i * 0.037], 0.004, wood)
      }
      mk.box(0.0, 0, 0.3, 0.26, 0.26, 0.001, '#a8794a', 0, 0)
      for (const [x, y] of [
        [-0.12, -0.12],
        [-0.12, 0.12],
      ] as const) {
        mk.rod([x, y, 0.31], [x, y, 0.66], 0.004, wood)
      }
      for (const [x, y] of [
        [0.12, -0.12],
        [0.12, 0.12],
      ] as const) {
        mk.rod([x, y, 0.31], [x, y, 0.62], 0.004, wood)
      }
      mk.flat([-0.16, -0.16, 0.66], [-0.16, 0.16, 0.66], [0.16, 0.16, 0.62], [0.16, -0.16, 0.62], '#d9322a')
      mk.box(0.0, 0, 0.64, 0.34, 0.34, 0.006, '#f4efe0', 0, 0.002)
      mk.sign(GUARD, [0.1625, 0, 0.1], [1, 0, 0], 0.22, 0.09)
    })
    mk.ring(0.18, 0.2, 0.14, 0.04, 0.011, '#d9322a', 'y', 0, 16)
    mk.rod([0.17, 0.2, 0.0], [0.17, 0.2, 0.2], 0.005, wood)
    // Surfboards upright in a rack of two rails, with fins.
    mk.at(-0.55, -0.45, 0, 0.5, () => {
      for (const s of [-1, 1]) {
        mk.rod([s * 0.18, 0, 0], [s * 0.18, 0, 0.18], 0.006, '#6a4a2a')
      }
      mk.rod([-0.18, 0, 0.14], [0.18, 0, 0.14], 0.006, '#6a4a2a')
      mk.rod([-0.18, 0, 0.06], [0.18, 0, 0.06], 0.006, '#6a4a2a')
      for (const [i, c] of ['#f0c030', '#2fa8c8', '#e8509a', '#f4efe0', '#3a9a4a'].entries()) {
        mk.at(-0.15 + i * 0.075, 0.0, 0.02, 0.05 * (i - 2), () => {
          mk.ball(0, 0, 0.17, 0.021, 0.006, 0.19, c, 0, 8)
          mk.box(0.0, 0.0065, 0.17, 0.004, 0.0008, 0.3, hue(c, '#000', 0.4), 0, 0)
          mk.prism(
            [
              [0, 0],
              [0.012, 0],
              [0.0, 0.026],
            ],
            0.0,
            0.002,
            hue(c, '#000', 0.3),
            0,
            0.0004,
          )
        })
      }
    })
    // The flag: a red one on a pole; waves.
    const flag = new Cloth(0.09, 0.055, 6, 3, (i) => (i % 2 !== 0 ? '#d9322a' : '#f0c030'))
    mk.rod([0.6, 0.35, 0.0], [0.6, 0.35, 0.48], 0.005, C.woodDark)
    mk.ball(0.6, 0.35, 0.49, 0.008, 0.008, 0.008, C.brass, 0, 6)
    const pieces: Array<Piece> = [
      {
        geo: flag.geo,
        at: [0, 0, 0],
        run: (o, t) => {
          place(o, 0.6 + 0.045, 0.35, 0.46, 0)
          flag.wave(t.time, 0.4 + t.wind * 1.4, t.wx, t.wy, 3)
        },
      },
    ]
    return {
      mk,
      pieces,
      hit: { at: [0, 0, 0.25], size: 0.9 },
      people: [
        {
          x: 0.0,
          y: 0.0,
          z: 0.3,
          h: -0.1,
          does: 'sit',
          ink: { top: '#d9322a', legs: '#f4efe0', hat: '#e8e1cc' },
          who: 'he',
        },
        { x: 0.55, y: -0.1, h: 2.5, does: 'talk', ink: { top: '#2fa8c8', legs: '#16181c' }, who: 'she' },
        { x: 0.4, y: 0.55, h: -1.0, does: 'think', ink: { top: '#e6b422', legs: '#2f6fb0' }, who: 'kid he' },
      ],
      card: {
        icon: 'lifebuoy',
        tone: 'rose',
        title: 'Lifeguard',
        sub: 'Chair 3, flag red, five boards',
        text: 'Swim between the flags: the flags are spaced to 0.02 of the tide table. He has never needed the buoy.',
      },
    }
  },
}

// ---------------------------------------------------------------- the blossom country

const lantern = (mk: Mk, x: number, y: number) => {
  mk.cyl(x, y, 0, 0.026, 0.01, '#8a8a82', 0.03, 0, 6)
  mk.cyl(x, y, 0.01, 0.012, 0.05, '#9a9a92', 0.012, 0, 6)
  mk.cyl(x, y, 0.06, 0.03, 0.008, '#9a9a92', 0.026, 0, 6)
  mk.cyl(x, y, 0.068, 0.018, 0.026, '#9a9a92', 0.018, 0, 6)
  mk.box(x, y, 0.074, 0.012, 0.012, 0.014, '#ffd88a', 1.6, 0.002)
  mk.cyl(x, y, 0.094, 0.034, 0.008, '#8a8a82', 0.008, 0, 6)
  mk.ball(x, y, 0.104, 0.008, 0.008, 0.008, '#8a8a82', 0, 5)
}

const teaCeremony: Scene = {
  id: 'tea',
  r: 0.95,
  biomes: ['blossom'],
  make: () => {
    const mk = new Mk()
    // Tatami mats with a cloth border, a low table, a brazier and kettle, a whisk and bowls; a red parasol and a stone lantern.
    mk.box(0, 0, 0.0, 0.8, 0.6, 0.012, '#b8c07a', 0, 0.002)
    for (let i = 0; i < 2; i++) {
      mk.box(-0.2 + i * 0.4, 0, 0.012, 0.38, 0.58, 0.003, i !== 0 ? '#a8b068' : '#b4bc74', 0, 0.001)
    }
    for (let i = 0; i < 5; i++) {
      mk.box(0.0, -0.26 + i * 0.13, 0.014, 0.78, 0.003, 0.002, '#7a8a4a', 0, 0)
    }
    mk.box(0, 0, 0.0145, 0.8, 0.02, 0.003, '#3a4a6a', 0, 0.001)
    table(mk, 0.0, 0.0, 0, 0.22, 0.14, '#5a3a22', 0.05)
    mk.at(0.0, 0.0, 0.05 + 0.012, 0, () => {
      mk.lathe(
        -0.04,
        0,
        0,
        [
          [0, 0],
          [0.026, 0],
          [0.034, 0.016],
          [0.026, 0.034],
          [0.0, 0.034],
        ],
        '#1c1d22',
        0,
        16,
      )
      mk.lathe(
        -0.04,
        0,
        0.034,
        [
          [0, 0],
          [0.012, 0.004],
          [0.022, 0.014],
          [0.014, 0.026],
          [0.003, 0.03],
          [0, 0.03],
        ],
        '#2a2d31',
        0,
        14,
      )
      mk.tube(
        [
          [-0.06, 0, 0.04],
          [-0.04, 0, 0.065],
          [-0.02, 0, 0.04],
        ],
        0.003,
        C.dark,
        0,
        10,
        4,
      )
      mk.cyl(0.05, 0.03, 0, 0.018, 0.016, '#2f6a7a', 0.012, 0, 12)
      mk.cyl(0.05, -0.03, 0, 0.018, 0.016, '#c9322a', 0.012, 0, 12)
      mk.rod([0.075, 0.0, 0.0], [0.075, 0.0, 0.03], 0.0035, '#d8c89a', 0.007, 0, 8)
      mk.box(0.0, 0.06, 0.0, 0.04, 0.012, 0.012, '#e8d6a0', 0, 0.002)
    })
    for (const [x, y, a, c] of [
      [0.0, 0.36, 0.0, '#c9322a'],
      [0.0, -0.36, 3.14, '#2f6a7a'],
      [0.5, 0.0, 1.57, '#d9a82a'],
    ] satisfies Array<[number, number, number, string]>) {
      mk.at(x, y, 0.012, a, () => {
        mk.box(0, 0, 0, 0.1, 0.1, 0.012, c, 0, 0.005)
        mk.box(0, 0, 0.012, 0.09, 0.09, 0.002, hue(c, '#fff', 0.2), 0, 0.001)
      })
    }
    parasol(mk, 0.0, 0.52, 0.28, 0.42, '#d9322a', '#f4efe0', 16)
    lantern(mk, -0.7, -0.35)
    lantern(mk, 0.75, 0.35)
    for (let i = 0; i < 18; i++) {
      mk.ball(Math.cos(i * 2.1) * 0.5, Math.sin(i * 3.3) * 0.4, 0.014, 0.008, 0.006, 0.0015, '#f6b8cc', 0, 4)
    }
    return {
      mk,
      hit: { at: [0, 0, 0.1], size: 0.8 },
      people: [
        {
          x: 0.0,
          y: 0.36,
          z: 0.0,
          h: -Math.PI / 2,
          does: 'sit',
          ink: { top: '#7a2a4a', legs: '#7a2a4a' },
          who: 'old she',
        },
        { x: 0.0, y: -0.36, z: 0.0, h: Math.PI / 2, does: 'sit', ink: { top: '#2a4a6a', legs: '#2a4a6a' }, who: 'he' },
        { x: 0.5, y: 0.0, z: 0.0, h: Math.PI, does: 'fan', ink: { top: '#3a7a5a', legs: '#3a7a5a' }, who: 'she' },
      ],
      card: {
        icon: 'flower-lotus',
        tone: 'rose',
        title: 'Tea Ceremony',
        sub: 'Three bowls, 18 whisks',
        text: 'The water is held at 80 degrees, within 0.02. The whisk is not held at all.',
      },
      update: (t) => {
        t.puff('cup', -0.04, 0.0, 0.1, t.dt * 1.2)
        t.puff('petals', -0.3, 0.3, 0.7, t.dt * 0.5, { size: 0.4 })
      },
    }
  },
}

const hanami: Scene = {
  id: 'hanami',
  r: 0.95,
  biomes: ['blossom'],
  make: () => {
    const mk = new Mk()
    mk.at(0, 0, 0, 0.3, () => {
      mk.box(0, 0, 0, 0.7, 0.5, 0.004, '#e87aa0', 0, 0.001)
      for (let i = 0; i < 7; i++) {
        mk.box(-0.3 + i * 0.1, 0, 0.004, 0.04, 0.5, 0.001, '#f6d6e0', 0, 0)
      }
      // Bento boxes in lacquer with rice, fish and pickles; sake cups, a bottle.
      for (const [x, y] of [
        [-0.12, 0.05],
        [0.12, -0.05],
        [0.0, 0.14],
      ] as const) {
        mk.box(x, y, 0.004, 0.08, 0.06, 0.03, '#1c1d22', 0, 0.006)
        mk.box(x - 0.02, y, 0.034, 0.03, 0.05, 0.004, '#f6f6f0', 0, 0.002)
        mk.box(x + 0.02, y + 0.012, 0.034, 0.025, 0.02, 0.004, '#e87a4a', 0, 0.002)
        mk.box(x + 0.02, y - 0.014, 0.034, 0.025, 0.018, 0.004, '#4a8a3a', 0, 0.002)
      }
      mk.lathe(
        0.22,
        0.12,
        0.004,
        [
          [0, 0],
          [0.014, 0],
          [0.012, 0.03],
          [0.005, 0.055],
          [0.005, 0.08],
          [0.008, 0.085],
          [0, 0.085],
        ],
        '#d8e8f0',
        0,
        10,
      )
      for (const [x, y] of [
        [0.1, 0.04],
        [0.08, 0.0],
      ] as const) {
        mk.lathe(
          x,
          y,
          0.004,
          [
            [0, 0],
            [0.008, 0],
            [0.011, 0.012],
            [0.0, 0.012],
          ],
          '#f4efe0',
          0,
          9,
        )
      }
      for (let i = 0; i < 3; i++) {
        mk.cyl(-0.28, -0.1 + i * 0.03, 0.004, 0.011, 0.014, '#f4efe0', 0.009, 0, 8)
      }
    })
    for (let i = 0; i < 30; i++) {
      mk.ball(
        Math.cos(i * 1.7) * (0.2 + 0.0025 * i * 4),
        Math.sin(i * 2.3) * 0.45,
        0.006,
        0.008,
        0.006,
        0.0014,
        '#f6b8cc',
        0,
        4,
      )
    }
    return {
      mk,
      hit: { at: [0, 0, 0.1], size: 0.8 },
      people: [
        { x: -0.15, y: 0.1, z: 0, h: 0.4, does: 'sit', ink: { top: '#3a5a8a' }, who: 'he' },
        { x: 0.15, y: -0.1, z: 0, h: 3.3, does: 'fan', ink: { top: '#c9322a' }, who: 'she' },
        { x: 0.5, y: 0.5, h: -2.2, does: 'twirl', ink: { top: '#f0c030' }, who: 'kid she' },
        { x: -0.4, y: -0.1, z: 0, h: 0.0, does: 'sit', ink: { top: '#5a7a4a' }, who: 'old he' },
      ],
      card: {
        icon: 'flower',
        tone: 'rose',
        title: 'Hanami',
        sub: 'Blossom for one week, picnic for the other',
        text: "The blossom peaks on a Thursday, within 0.02 of nobody's schedule. It is attended anyway.",
      },
      update: (t) => t.puff('petals', 0.0, 0.0, 0.8, t.dt * 1.8, { size: 0.45 }),
    }
  },
}

export const COUNTRY_B: Array<Scene> = [
  explorers,
  hammock,
  swampFisher,
  sandcastle,
  volley,
  sunbathers,
  lifeguard,
  teaCeremony,
  hanami,
]
