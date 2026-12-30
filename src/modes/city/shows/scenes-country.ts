import { LatheGeometry, Vector2 } from 'three'
import { TAU } from './strokes'
import { sitting } from '../people/still'
import { dog } from './scenes-park'
import { C, Cloth, hue, ink, Mk, type Piece, place, type Scene, type V3 } from './scenes-kit'
import { bucket, crate, stool, table } from './scenes-props'

/*
 * Scenes that stand only in their own country: snow and ice, desert and savanna. The scene frame is the same as everywhere: z up, a person 0.35 tall.
 */
const SNOW = '#f1f6fb'
const SNOW2 = '#d7e3ef'

/** An A-frame tent facing +x, floor `l` x `w`, ridge `h` high. */
export const tent = (
  mk: Mk,
  x: number,
  y: number,
  a: number,
  l: number,
  w: number,
  h: number,
  color: string,
  trim = '#f4efe0',
) =>
  mk.at(x, y, 0, a, () => {
    const [fl, fr, bl, br]: [V3, V3, V3, V3] = [
      [l / 2, -w / 2, 0],
      [l / 2, w / 2, 0],
      [-l / 2, -w / 2, 0],
      [-l / 2, w / 2, 0],
    ]
    const [rf, rb]: [V3, V3] = [
      [l / 2, 0, h],
      [-l / 2, 0, h],
    ]
    mk.flat(fl, rf, rb, bl, color)
    mk.flat(fr, br, rb, rf, hue(color, '#ffffff', 0.12))
    mk.flat(fl, fr, rf, rf, hue(color, '#000000', 0.45))
    mk.flat(bl, rb, br, br, color)
    mk.rod([l / 2, 0, h], [-l / 2, 0, h], 0.004, trim, 0.004, 0, 5)
    mk.rod([l / 2, 0, h], [l / 2 + 0.03, 0, 0], 0.003, trim)
    for (const s of [-1, 1]) {
      mk.rod([l / 2, (s * w) / 2, 0.0], [l / 2 + 0.05, s * w * 0.8, 0.0], 0.002, '#e6d8b8')
      mk.rod([l / 2 + 0.05, s * w * 0.8, 0.0], [l / 2 + 0.05, s * w * 0.8, 0.012], 0.003, C.woodDark)
    }
  })
/** A fire in a ring of stones, flames glowing; the flames are separate pieces' business, this is the ring and the logs. */
export const firering = (mk: Mk, x: number, y: number, r: number) => {
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU
    mk.ball(
      x + Math.cos(a) * r,
      y + Math.sin(a) * r,
      0.012,
      0.016,
      0.014,
      0.013,
      hue(C.stone, '#444444', 0.2 + 0.1 * (i % 3)),
      0,
      6,
    )
  }
  mk.cyl(x, y, 0.0, r * 0.9, 0.006, '#2a2420', r * 0.9, 0, 12)
  mk.rod([x - r * 0.5, y - r * 0.3, 0.018], [x + r * 0.5, y + r * 0.2, 0.022], 0.009, '#4a3320', 0.008, 0, 7)
  mk.rod([x - r * 0.3, y + r * 0.5, 0.018], [x + r * 0.3, y - r * 0.5, 0.024], 0.008, '#3a2818', 0.008, 0, 7)
}
/** A flame shape: three cones of one color, for a piece that flickers. */
export const flame = (c1 = '#ffb028', c2 = '#ff5a1c') => {
  const m = new Mk()
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3
    m.rod(
      [Math.cos(a) * 0.012, Math.sin(a) * 0.012, 0.0],
      [Math.cos(a) * 0.004, Math.sin(a) * 0.004, 0.05 + 0.012 * (i % 3)],
      0.011,
      i % 2 !== 0 ? c1 : c2,
      0.0,
      1.9,
      6,
    )
  }
  m.ball(0, 0, 0.012, 0.012, 0.012, 0.012, '#fff2b0', 2.4, 6)
  return m.geometry()
}

// ---------------------------------------------------------------- snow

const snowman: Scene = {
  id: 'snowman',
  r: 0.9,
  biomes: ['alps', 'tundra'],
  make: () => {
    const mk = new Mk()
    // The snowman: three balls, coal, a carrot, a top hat, buttons, stick arms. The scarf end is a piece.
    mk.ball(0, 0, 0.065, 0.085, 0.085, 0.07, SNOW, 0, 14)
    mk.ball(0, 0, 0.15, 0.062, 0.062, 0.055, SNOW, 0, 14)
    mk.ball(0, 0, 0.215, 0.044, 0.044, 0.042, SNOW, 0, 14)
    for (const s of [-1, 1]) {
      mk.ball(0.036, s * 0.016, 0.228, 0.004, 0.004, 0.004, C.black, 0, 5)
    }
    mk.rod([0.04, 0, 0.215], [0.105, 0, 0.205], 0.006, '#e87a24', 0.0004, 0, 6)
    for (let i = 0; i < 5; i++) {
      mk.ball(
        0.036 - Math.abs(i - 2) * 0.0,
        (i - 2) * 0.007 + 0.0,
        0.205 - 0.0 * i + (i === 2 ? 0.0 : 0.0) - 0.002 * Math.abs(i - 2),
        0.0028,
        0.0028,
        0.0028,
        C.black,
        0,
        4,
      )
    }
    for (let i = 0; i < 3; i++) {
      mk.ball(0.06, 0, 0.17 - i * 0.03, 0.006, 0.006, 0.006, C.black, 0, 5)
    }
    mk.lathe(
      0,
      0,
      0.246,
      [
        [0, 0],
        [0.056, 0],
        [0.056, 0.004],
        [0.032, 0.006],
        [0.031, 0.05],
        [0.0, 0.05],
      ],
      '#1c1d22',
      0,
      14,
    )
    mk.ring(0, 0, 0.253, 0.032, 0.004, '#c9322a')
    for (const s of [-1, 1]) {
      mk.rod([0, s * 0.055, 0.155], [0.01, s * 0.14, 0.21], 0.004, '#4a3320', 0.0025, 0, 5)
      mk.rod([0.006, s * 0.1, 0.18], [0.03, s * 0.12, 0.2], 0.002, '#4a3320', 0.0015, 0, 4)
    }
    mk.ring(0, 0, 0.185, 0.04, 0.0085, '#c9322a', 'z', 0, 16)
    // A snowball in the making: the big one, rolled, with a track behind it; a heap of small ones; a shovel.
    mk.ball(0.55, -0.35, 0.05, 0.055, 0.055, 0.05, SNOW, 0, 12)
    for (let i = 0; i < 12; i++) {
      mk.ball(0.55 - 0.1 - i * 0.06, -0.35 + 0.01 * Math.sin(i * 0.7), 0.003, 0.05, 0.034, 0.004, SNOW2, 0, 6)
    }
    for (let i = 0; i < 6; i++) {
      mk.ball(
        -0.4 + (i % 3) * 0.028,
        0.32 + Math.floor(i / 3) * 0.028,
        0.014 + Math.floor(i / 3) * 0.002,
        0.014,
        0.014,
        0.014,
        SNOW,
        0,
        7,
      )
    }
    mk.rod([-0.5, -0.45, 0.01], [-0.4, -0.38, 0.12], 0.005, C.woodDark)
    mk.box(-0.55, -0.48, 0.0, 0.05, 0.04, 0.006, '#c9432f', 0, 0.002)
    // Spare coal, a mitten, a spare carrot on the snow.
    mk.rod([0.15, 0.3, 0.004], [0.2, 0.3, 0.004], 0.005, '#e87a24', 0.0004, 0, 6)
    mk.ball(0.1, -0.2, 0.004, 0.012, 0.01, 0.006, '#2f6fb0', 0, 6)
    const scarf = new Cloth(0.016, 0.1, 1, 6, (_, j) => (j % 2 !== 0 ? '#f4efe0' : '#c9322a'))
    const pieces: Array<Piece> = [
      {
        geo: scarf.geo,
        at: [0, 0, 0],
        run: (o, t) => {
          place(o, -0.01, 0.036, 0.19, 1.57)
          scarf.wave(t.time, 0.4 + t.wind * 2, t.wx, t.wy, 1)
        },
      },
    ]
    return {
      mk,
      pieces,
      hit: { at: [0, 0, 0.15], size: 0.6 },
      people: [
        { x: 0.42, y: -0.35, h: 0.4, does: 'push', ink: { top: '#d9322a', hat: '#2f6fb0' }, who: 'kid he' },
        { x: 0.18, y: 0.17, h: -2.0, does: 'dig', ink: { top: '#2f6fb0', hat: '#d9322a' }, who: 'kid she' },
        { x: -0.28, y: 0.0, h: 0.0, does: 'think', ink: { top: '#3a5a42', hat: '#c9a43a' }, who: 'he' },
      ],
      card: {
        icon: 'snowflake',
        tone: 'sky',
        title: 'Snowman',
        sub: 'Three spheres, one carrot',
        text: 'The spheres are not concentric. The carrot is the only part within 0.02 of the drawing.',
      },
      update: (t) => t.puff('breath', 0.42, -0.35, 0.3, t.dt * 0.4),
    }
  },
}

const sledRun: Scene = {
  id: 'sled',
  r: 1.05,
  biomes: ['alps', 'tundra'],
  make: () => {
    const mk = new Mk()
    // A little hill of packed snow, a groove down it, two gate flags, a hay-less finish; spare sleds.
    mk.put(
      new LatheGeometry(
        [
          [0.0, 0.17],
          [0.12, 0.165],
          [0.25, 0.14],
          [0.4, 0.1],
          [0.52, 0.05],
          [0.6, 0.0],
        ].map(([r, z]) => new Vector2(r, z)),
        28,
      )
        .rotateX(Math.PI / 2)
        .translate(-0.5, 0, 0),
      SNOW,
    )
    mk.plank([-0.5, 0, 0.17], [0.4, 0, 0.0], 0.1, 0.004, SNOW2, 0, 0.001)
    for (const [x, c] of [
      [0.0, '#d9322a'],
      [0.1, '#2f6fb0'],
    ] satisfies Array<[number, string]>) {
      for (const s of [-1, 1]) {
        mk.rod([x, s * 0.1, 0.0], [x, s * 0.1, 0.2], 0.004, C.woodDark)
        mk.flat([x, s * 0.1, 0.2], [x, s * 0.1, 0.16], [x + 0.06, s * 0.1, 0.16], [x + 0.06, s * 0.1, 0.2], c)
      }
    }
    for (const [x, y, a] of [
      [0.45, 0.5, 0.4],
      [0.55, 0.38, -0.3],
    ] satisfies Array<[number, number, number]>) {
      mk.at(x, y, 0, a, () => {
        mk.box(0, 0, 0.018, 0.16, 0.06, 0.008, '#a8794a', 0, 0.002)
        for (const s of [-1, 1]) {
          mk.rod([-0.07, s * 0.03, 0.0], [0.08, s * 0.03, 0.0], 0.004, '#c9322a')
          mk.rod([0.08, s * 0.03, 0.0], [0.11, s * 0.03, 0.024], 0.004, '#c9322a')
          mk.rod([-0.04, s * 0.03, 0.0], [-0.04, s * 0.03, 0.02], 0.003, '#c9322a')
          mk.rod([0.05, s * 0.03, 0.0], [0.05, s * 0.03, 0.02], 0.003, '#c9322a')
        }
      })
    }
    // The sled with two children on it.
    const sled = new Mk()
    sled.box(0, 0, 0.02, 0.18, 0.07, 0.008, '#a8794a', 0, 0.002)
    for (let i = 0; i < 4; i++) {
      sled.box(-0.07 + i * 0.045, 0, 0.0285, 0.012, 0.066, 0.002, hue('#a8794a', '#5a3a1c', 0.3), 0, 0)
    }
    for (const s of [-1, 1]) {
      sled.tube(
        [
          [-0.07, s * 0.034, 0.0],
          [0.06, s * 0.034, 0.0],
          [0.105, s * 0.034, 0.012],
          [0.11, s * 0.034, 0.03],
        ],
        0.004,
        '#c9322a',
        0,
        12,
        5,
      )
      sled.rod([-0.06, s * 0.034, 0.0], [-0.06, s * 0.034, 0.02], 0.003, '#c9322a')
      sled.rod([0.05, s * 0.034, 0.0], [0.05, s * 0.034, 0.02], 0.003, '#c9322a')
    }
    sled.tube(
      [
        [0.11, -0.03, 0.03],
        [0.14, -0.01, 0.04],
        [0.14, 0.01, 0.04],
        [0.11, 0.03, 0.03],
      ],
      0.0022,
      '#efe9d6',
      0,
      8,
      4,
    )
    sled.raw(
      sitting(-0.03, 0, 0.0285, '#d9322a', {
        size: 0.62,
        holds: [
          [0.1, 0.02, 0.04],
          [0.1, -0.02, 0.04],
        ],
      }),
    )
    sled.raw(sitting(-0.07, 0, 0.0285, '#2f6fb0', { size: 0.62 }))
    const pieces: Array<Piece> = [
      {
        geo: sled.geometry(),
        at: [0, 0, 0],
        run: (o, t) => {
          // Waits at the top, goes down the slope and stops past the flags, shrinks away, and is back at the top again.
          const k = (t.time % 16) / 16
          const u = k < 0.2 ? 0 : k < 0.7 ? (k - 0.2) / 0.5 : 1
          const s = u * u
          const fade = k < 0.06 ? k / 0.06 : k > 0.93 ? Math.max(0.01, (1 - k) / 0.07) : 1
          const x = -0.35 + s * 0.8
          const z = Math.max(0, 0.17 * (1 - (x + 0.5) / 0.9))
          place(o, x, 0, z + 0.004, 0, -Math.atan2(0.17, 0.9) * (x < 0.4 ? 1 : 0))
          o.scale.setScalar(Math.max(0.01, fade))
        },
      },
    ]
    return {
      mk,
      pieces,
      hit: { at: [-0.1, 0, 0.1], size: 0.9 },
      people: [
        { x: -0.42, y: 0.1, z: 0.16, h: -0.2, does: 'wave', ink: { top: '#e8a33a', hat: '#2f6fb0' }, who: 'kid he' },
        { x: 0.5, y: -0.2, h: -2.6, does: 'cheer', ink: { top: '#3a5a42', hat: '#d9322a' }, who: 'she' },
        { x: 0.3, y: 0.42, h: -1.4, does: 'wait', ink: { top: '#7a3a5a', hat: '#e8e1cc' }, who: 'kid she' },
      ],
      card: {
        icon: 'mountains',
        tone: 'sky',
        title: 'Sled Run',
        sub: 'One slope, two children, no brakes',
        text: 'The run has a slope of 10 degrees and a coefficient of friction nobody will admit to.',
      },
    }
  },
}

const FONDUE = ink(150, 60, (c, w, h) => {
  c.fillStyle = '#f4ecd8'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#7a2a1a'
  c.textAlign = 'center'
  c.font = 'italic 800 28px Georgia, serif'
  c.fillText('Fondue', w / 2, 30)
  c.font = '600 14px Georgia, serif'
  c.fillText('no double dipping', w / 2, 50)
})
const fondue: Scene = {
  id: 'fondue',
  r: 0.9,
  biomes: ['alps'],
  make: () => {
    const mk = new Mk()
    table(mk, 0, 0, 0, 0.5, 0.26, '#8a5a32', 0.15)
    mk.at(0, 0, 0.15, 0, () => {
      // The pot on its burner: red enamel, a ring of forks, bread cubes and a basket.
      mk.cyl(0, 0, 0, 0.03, 0.014, '#2a2d31', 0.03, 0, 12)
      mk.lathe(
        0,
        0,
        0.014,
        [
          [0.0, 0.0],
          [0.034, 0.0],
          [0.044, 0.025],
          [0.046, 0.044],
          [0.042, 0.044],
          [0.04, 0.026],
          [0.032, 0.006],
          [0, 0.005],
        ],
        '#c9322a',
        0,
        16,
      )
      mk.cyl(0, 0, 0.052, 0.04, 0.003, '#f0c75a', 0.04, 0, 16)
      mk.ring(0, 0, 0.058, 0.047, 0.003, '#2a2d31', 'z', 0, 18)
      for (let i = 0; i < 4; i++) {
        const a = i * 1.57 + 0.4
        mk.rod(
          [Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0.056],
          [Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.1],
          0.0018,
          '#c6ccd1',
          0.0018,
          0,
          4,
        )
        mk.ball(Math.cos(a) * 0.044, Math.sin(a) * 0.044, 0.05, 0.007, 0.007, 0.007, '#d8b074', 0, 5)
      }
      mk.cyl(0.14, 0.07, 0.0, 0.04, 0.03, '#9aa1a7', 0.036, 0, 12)
      for (let i = 0; i < 7; i++) {
        mk.box(
          0.14 + 0.02 * Math.cos(i * 2.1),
          0.07 + 0.02 * Math.sin(i * 2.1),
          0.03 + (i > 3 ? 0.012 : 0),
          0.013,
          0.013,
          0.012,
          '#e0bb7e',
          0,
          0.002,
        )
      }
      mk.lathe(
        -0.15,
        -0.06,
        0.0,
        [
          [0.0, 0.0],
          [0.014, 0.0],
          [0.014, 0.012],
          [0.006, 0.06],
          [0.005, 0.088],
          [0.007, 0.092],
          [0.006, 0.096],
          [0, 0.098],
        ],
        '#3a5a2a',
        0,
        10,
      )
      for (const [x, y] of [
        [-0.12, 0.08],
        [-0.2, 0.04],
        [0.19, -0.08],
      ] as const) {
        mk.lathe(
          x,
          y,
          0.0,
          [
            [0.0, 0.0],
            [0.008, 0.0],
            [0.0012, 0.003],
            [0.0012, 0.018],
            [0.007, 0.034],
            [0.0062, 0.034],
            [0.0008, 0.019],
            [0, 0.003],
          ],
          '#e6eef0',
          0,
          9,
        )
      }
      mk.sign(FONDUE, [0.0, 0.14, 0.005], [0, 0, 1], 0.1, 0.04)
    })
    // Log benches, four seats, and a lantern post.
    for (const [x, y, a] of [
      [0, 0.26, 0],
      [0, -0.26, Math.PI],
      [0.38, 0.0, Math.PI / 2],
      [-0.38, 0.0, -Math.PI / 2],
    ] satisfies Array<[number, number, number]>) {
      mk.at(x, y, 0, a, () => {
        mk.rod([-0.12, 0, 0.065], [0.12, 0, 0.065], 0.032, '#7a5a3a', 0.032, 0, 10)
        mk.ball(0.12, 0, 0.065, 0.032, 0.032, 0.002, '#c9a46a', 0, 6)
        mk.cyl(-0.09, 0, 0, 0.012, 0.03, '#5a3a1c', 0.012, 0, 6)
        mk.cyl(0.09, 0, 0, 0.012, 0.03, '#5a3a1c', 0.012, 0, 6)
      })
    }
    mk.rod([0.62, 0.35, 0.0], [0.62, 0.35, 0.3], 0.006, C.dark)
    mk.box(0.62, 0.35, 0.3, 0.04, 0.04, 0.006, '#2a2d31', 0, 0.002)
    mk.box(0.62, 0.35, 0.306, 0.03, 0.03, 0.034, '#ffd88a', 1.9, 0.002)
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      mk.rod(
        [0.62 + x * 0.016, 0.35 + y * 0.016, 0.3],
        [0.62 + x * 0.016, 0.35 + y * 0.016, 0.34],
        0.002,
        '#2a2d31',
        0.002,
        0,
        4,
      )
    }
    mk.box(0.62, 0.35, 0.34, 0.044, 0.044, 0.006, '#2a2d31', 0, 0.002)
    for (const [x, y] of [
      [-0.6, -0.4],
      [-0.7, -0.15],
    ] as const) {
      mk.ball(x, y, 0.02, 0.06, 0.045, 0.02, SNOW, 0, 8)
    }
    const fl = flame('#ff9a28', '#ff5a1c')
    const pieces: Array<Piece> = [
      {
        geo: fl,
        at: [0, 0, 0],
        run: (o, t) => {
          place(o, 0, 0, 0.164, t.time * 2)
          o.scale.set(
            0.55 + 0.1 * Math.sin(t.time * 17),
            0.55 + 0.1 * Math.sin(t.time * 17),
            0.35 + 0.08 * Math.sin(t.time * 23 + 1),
          )
        },
      },
    ]
    return {
      mk,
      pieces,
      hit: { at: [0, 0, 0.18], size: 0.7 },
      people: [
        { x: 0, y: 0.26, z: 0, h: -Math.PI / 2, does: 'sit', ink: { top: '#c9322a', hat: '#2f6fb0' }, who: 'he' },
        { x: 0, y: -0.26, z: 0, h: Math.PI / 2, does: 'fan', ink: { top: '#3a5a8a', hat: '#e8e1cc' }, who: 'she' },
        { x: 0.38, y: 0, z: 0, h: Math.PI, does: 'sit', ink: { top: '#e8a33a' }, who: 'old he' },
        { x: -0.38, y: 0.0, z: 0, h: 0, does: 'talk', ink: { top: '#7a3a5a' }, who: 'old she' },
      ],
      card: {
        icon: 'cooking-pot',
        tone: 'gold',
        title: 'Fondue',
        sub: 'Gruyere, a pot, four forks',
        text: 'The cheese is held at 60 degrees, within 0.02 of molten. Dropping the bread costs a round.',
      },
      update: (t) => {
        t.lamp(0, 0, 0.3, '#ff9a3a', 0.12 + 0.12 * t.night, 1.4)
        t.lamp(0.62, 0.35, 0.33, '#ffc070', 0.05 + 0.25 * t.night, 0.9)
        t.puff('cup', 0, 0, 0.23, t.dt * 0.8)
      },
    }
  },
}

const igloo: Scene = {
  id: 'igloo',
  r: 1.0,
  biomes: ['alps', 'tundra'],
  make: () => {
    const mk = new Mk()
    // Dome of snow blocks: stacked rings of bevelled blocks, a vaulted tunnel, a window of ice.
    const rows = 7
    for (let j = 0; j < rows; j++) {
      const phi = (j / rows) * (Math.PI / 2 - 0.1)
      const [r, z] = [0.42 * Math.cos(phi), 0.42 * Math.sin(phi)]
      const n = Math.max(5, Math.round((TAU * r) / 0.09))
      for (let i = 0; i < n; i++) {
        const a = ((i + (j % 2) * 0.5) / n) * TAU
        if (a > 5.45 && a < 6.83 - TAU + TAU && j < 3 && (a > 5.5 || a < 0.78) && Math.cos(a) > 0.82) {
          continue
        }
        mk.at(Math.cos(a) * r, Math.sin(a) * r, z, a, () =>
          mk.box(
            0,
            0,
            0,
            0.045,
            ((TAU * r) / n) * 1.02,
            0.07 * Math.cos(phi) + 0.02,
            hue(SNOW, SNOW2, 0.15 + (0.2 * ((i * 7 + j * 3) % 4)) / 4),
            0,
            0.012,
          ),
        )
      }
    }
    mk.ball(0, 0, 0.375, 0.1, 0.1, 0.05, SNOW, 0, 10)
    // Entrance: two walls, a low vault of blocks.
    mk.at(0.42, 0, 0, 0, () => {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          for (let k = 0; k < 3; k++) {
            mk.box(
              0.1 + i * 0.05,
              s * 0.095,
              k * 0.04,
              0.05,
              0.06,
              0.04,
              hue(SNOW, SNOW2, 0.1 + 0.15 * ((i + k + (s > 0 ? 1 : 0)) % 3)),
              0,
              0.008,
            )
          }
        }
      }
      for (let i = 0; i < 4; i++) {
        mk.box(0.1 + i * 0.05, 0, 0.12, 0.05, 0.2, 0.04, hue(SNOW, SNOW2, 0.1 + 0.12 * (i % 2)), 0, 0.008)
      }
      mk.cyl(0.0, 0.0, 0.0, 0.07, 0.003, '#2a3a52', 0.07, 1.6, 14)
    })
    mk.ball(0.2, 0.28, 0.2, 0.025, 0.03, 0.025, '#bfe6f6', 0.5, 8)
    // A sled, a pair of skis in the snow, a fishing hole nearby, a dish for the husky.
    mk.at(-0.15, -0.7, 0, 0.3, () => {
      for (const s of [-1, 1]) {
        mk.rod([-0.14, s * 0.012, 0.01], [0.14, s * 0.012, 0.01], 0.004, '#4a3320')
      }
      mk.rod([-0.1, 0, 0.02], [0.1, 0, 0.02], 0.004, '#4a3320')
    })
    mk.cyl(0.62, 0.35, 0.0, 0.025, 0.012, '#9aa1a7', 0.02, 0, 10)
    const pieces: Array<Piece> = []
    const h = dog('#a8aeb6', '#f4f6f8')
    const parts = [h.body, h.front, h.hind]
    parts.forEach((g, i) =>
      pieces.push({
        geo: g,
        at: [0, 0, 0],
        run: (o, t) => {
          const [d, w] = [0.01 * Math.sin(t.time * 0.9), 0.0]
          place(
            o,
            0.62 - 0.08,
            0.35 - 0.1,
            i !== 0 ? 0.07 : 0.0,
            0.6 + w,
            i === 1 ? 0.05 * Math.sin(t.time * 1.1) : 0.0 + d,
          )
        },
      }),
    )
    return {
      mk,
      pieces,
      hit: { at: [0, 0, 0.15], size: 0.9 },
      people: [
        { x: 0.95, y: -0.15, h: Math.PI, does: 'wave', ink: { top: '#c9322a', hat: '#3a2a22' }, who: 'kid she' },
        { x: 0.75, y: 0.25, h: -2.8, does: 'talk', ink: { top: '#2f6fb0', hat: '#e8e1cc' }, who: 'he' },
      ],
      card: {
        icon: 'house-simple',
        tone: 'sky',
        title: 'Igloo',
        sub: 'Fifty blocks, one dome',
        text: 'Every block was cut to 0.02 of its neighbor. The dome is catenary. The dog is not impressed.',
      },
      update: (t) => t.puff('breath', 0.95, -0.15, 0.3, t.dt * 0.3),
    }
  },
}

const iceFishing: Scene = {
  id: 'icefish',
  r: 0.85,
  biomes: ['tundra'],
  make: () => {
    const mk = new Mk()
    // A hole in the ice with a rim of slush, a tent behind, a stool, a bucket of fish, an auger.
    mk.cyl(0, 0, 0, 0.055, 0.004, '#aac8dc', 0.055, 0, 20)
    mk.cyl(0, 0, 0.002, 0.038, 0.003, '#0f1f2e', 0.038, 0, 20)
    mk.ring(0, 0, 0.004, 0.046, 0.007, SNOW2, 'z', 0, 18)
    tent(mk, -0.45, 0.15, 0.3, 0.3, 0.24, 0.2, '#e8a33a')
    stool(mk, -0.1, -0.12, 0.08, '#c9432f', 0.04)
    bucket(mk, 0.14, -0.08, 0.04, 0.07, '#4a8ab8')
    for (let i = 0; i < 3; i++) {
      mk.ball(0.14 + 0.01 * i, -0.08 + 0.008 * i, 0.07, 0.022, 0.0065, 0.008, hue('#9aa4ac', '#d9a050', 0.3 * i), 0, 6)
    }
    mk.rod([0.3, 0.3, 0.0], [0.3, 0.3, 0.22], 0.005, '#c9322a')
    mk.rod([0.3, 0.3, 0.22], [0.36, 0.3, 0.2], 0.012, '#9aa1a7', 0.012, 0, 6)
    mk.box(0.3, 0.36, 0.0, 0.025, 0.012, 0.04, '#2a2d31', 0, 0.002)
    const rod = new Mk()
    rod.rod([0, 0, 0], [0.2, 0, 0.1], 0.0035, '#2a2d31', 0.0012, 0, 5)
    rod.ring(0.0, 0, -0.0, 0.006, 0.002, C.chrome, 'y')
    const [bx, by] = [-0.05, -0.1]
    const bob = new Mk()
      .ball(0, 0, 0, 0.008, 0.008, 0.008, '#e6402a', 0, 6)
      .ball(0, 0, 0.007, 0.0045, 0.0045, 0.005, '#f4efe0', 0, 5)
    const pieces: Array<Piece> = [
      {
        geo: rod.geometry(),
        at: [0, 0, 0],
        run: (o, t) => place(o, bx - 0.02, by, 0.17, 0.0, 0.0 - 0.18 * Math.sin(t.time * 0.3)),
      },
      {
        geo: bob.geometry(),
        at: [0, 0, 0],
        run: (o, t) => {
          const k = (t.time % 11) / 11
          const dip = k > 0.8 ? Math.sin(((k - 0.8) / 0.2) * Math.PI * 3) * 0.006 : 0
          place(o, 0.0, 0.0, 0.006 - dip)
        },
      },
    ]
    return {
      mk,
      pieces,
      hit: { at: [0, 0, 0.1], size: 0.6 },
      people: [
        { x: bx, y: by, z: 0, h: 0.8, does: 'sit', ink: { top: '#c9322a', hat: '#2a3a52' }, who: 'old he' },
        { x: 0.2, y: 0.28, h: -2.2, does: 'wait', ink: { top: '#3a7a9a', hat: '#e8e1cc' }, who: 'she' },
      ],
      card: {
        icon: 'fish',
        tone: 'sky',
        title: 'Ice Fishing',
        sub: 'One hole, 150 mm, patience',
        text: 'The hole is round to within 0.02. The fish have heard about it.',
      },
      update: (t) => t.puff('breath', bx, by, 0.3, t.dt * 0.4),
    }
  },
}

// ---------------------------------------------------------------- desert and savanna

const rug = (mk: Mk, x: number, y: number, a: number, l: number, w: number) =>
  mk.at(x, y, 0, a, () => {
    mk.box(0, 0, 0, l, w, 0.004, '#8a2a2a', 0, 0.001)
    mk.box(0, 0, 0.004, l - 0.04, w - 0.04, 0.0015, '#1f3a6a', 0, 0.0005)
    mk.box(0, 0, 0.0055, l - 0.08, w - 0.08, 0.0012, '#d9a82a', 0, 0.0004)
    mk.box(0, 0, 0.0067, l - 0.12, w - 0.12, 0.0012, '#8a2a2a', 0, 0.0004)
    for (let i = 0; i < 3; i++) {
      mk.ball(((i - 1) * l) / 4, 0, 0.0085, 0.025, 0.02, 0.0015, '#e8d8a0', 0, 5)
    }
    for (let i = 0; i < 24; i++) {
      for (const s of [-1, 1]) {
        mk.rod(
          [s * (l / 2), -w / 2 + (i + 0.5) * (w / 24), 0.002],
          [s * (l / 2 + 0.018), -w / 2 + (i + 0.5) * (w / 24), 0.002],
          0.0012,
          '#e8dcc0',
          0.0012,
          0,
          3,
        )
      }
    }
  })
const teapot = (mk: Mk, x: number, y: number, z: number, a: number) =>
  mk.at(x, y, z, a, () => {
    mk.lathe(
      0,
      0,
      0,
      [
        [0, 0],
        [0.018, 0],
        [0.024, 0.012],
        [0.024, 0.026],
        [0.014, 0.036],
        [0.008, 0.039],
        [0, 0.039],
      ],
      C.brass,
      0,
      14,
    )
    mk.rod([0.02, 0, 0.012], [0.052, 0, 0.044], 0.004, C.brass, 0.0028, 0, 6)
    mk.tube(
      [
        [-0.02, 0, 0.032],
        [-0.04, 0, 0.034],
        [-0.038, 0, 0.012],
        [-0.022, 0, 0.008],
      ],
      0.0028,
      C.brass,
      0,
      8,
      5,
    )
    mk.ball(0, 0, 0.044, 0.005, 0.005, 0.005, C.brass, 0, 5)
  })
const glass = (mk: Mk, x: number, y: number, z = 0) =>
  mk.lathe(
    x,
    y,
    z,
    [
      [0, 0],
      [0.006, 0],
      [0.0075, 0.005],
      [0.0095, 0.024],
      [0.0085, 0.024],
      [0.0065, 0.006],
      [0, 0.003],
    ],
    '#d9a050',
    0.4,
    9,
  )
const cushion = (mk: Mk, x: number, y: number, a: number, c: string) =>
  mk.at(x, y, 0.004, a, () => {
    mk.ball(0, 0, 0.012, 0.045, 0.04, 0.014, c, 0, 8)
    for (const [dx, dy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      mk.ball(dx * 0.04, dy * 0.035, 0.012, 0.004, 0.004, 0.004, '#d9a82a', 0, 4)
    }
  })

const teaCamp: Scene = {
  id: 'teacamp',
  r: 1.0,
  biomes: ['desert'],
  make: () => {
    const mk = new Mk()
    rug(mk, 0, 0, 0.2, 0.62, 0.42)
    teapot(mk, 0.0, 0.0, 0.004, 0.5)
    mk.cyl(0, 0, 0.004, 0.07, 0.02, '#c9a24a', 0.065, 0, 16)
    mk.cyl(0, 0, 0.024, 0.068, 0.002, '#e8d8a0', 0.068, 0, 16)
    mk.at(0, 0, 0.026, 0.5, () => {
      mk.lathe(
        0,
        0,
        0,
        [
          [0, 0],
          [0.018, 0],
          [0.024, 0.012],
          [0.024, 0.026],
          [0.014, 0.036],
          [0.008, 0.039],
          [0, 0.039],
        ],
        C.brass,
        0,
        14,
      )
      mk.rod([0.02, 0, 0.012], [0.052, 0, 0.044], 0.004, C.brass, 0.0028, 0, 6)
      mk.tube(
        [
          [-0.02, 0, 0.032],
          [-0.04, 0, 0.034],
          [-0.038, 0, 0.012],
          [-0.022, 0, 0.008],
        ],
        0.0028,
        C.brass,
        0,
        8,
        5,
      )
    })
    for (const [x, y] of [
      [0.1, -0.03],
      [0.07, 0.07],
      [-0.1, 0.06],
      [-0.08, -0.07],
    ] as const) {
      glass(mk, x, y, 0.026)
    }
    cushion(mk, -0.3, 0.0, 0.2, '#c9322a')
    cushion(mk, 0.28, 0.12, 2.9, '#2a7a8a')
    cushion(mk, 0.22, -0.18, 3.3, '#d9a82a')
    // A shade: cloth on four poles, bleached stripes.
    for (const [x, y] of [
      [-0.5, -0.35],
      [-0.5, 0.35],
      [0.1, -0.35],
      [0.1, 0.35],
    ] as const) {
      mk.rod([x, y, 0], [x, y, 0.3 + (x > 0 ? -0.04 : 0.02)], 0.005, C.woodDark)
    }
    for (let i = 0; i < 6; i++) {
      const y0 = -0.35 + i * (0.7 / 6)
      mk.flat(
        [-0.5, y0, 0.32],
        [-0.5, y0 + 0.7 / 6, 0.32],
        [0.1, y0 + 0.7 / 6, 0.26],
        [0.1, y0, 0.26],
        i % 2 !== 0 ? '#efe6cd' : '#b8452c',
      )
    }
    crate(mk, 0.55, -0.4, 0.4, 0.1, 0.07, 0.07, '#8a6a42')
    mk.lathe(
      0.45,
      0.4,
      0.0,
      [
        [0, 0],
        [0.03, 0],
        [0.036, 0.04],
        [0.026, 0.08],
        [0.012, 0.09],
        [0.012, 0.1],
        [0.02, 0.105],
        [0.02, 0.11],
        [0, 0.11],
      ],
      '#a8643a',
      0,
      12,
    )
    return {
      mk,
      hit: { at: [0, 0, 0.1], size: 0.9 },
      people: [
        {
          x: -0.3,
          y: 0.0,
          z: 0,
          h: 0.2 + Math.PI,
          does: 'sit',
          ink: { top: '#e8e1cc', hat: '#2a3a6a' },
          who: 'old he',
        },
        { x: 0.28, y: 0.12, z: 0, h: 2.9 + Math.PI, does: 'fan', ink: { top: '#2a7a8a', hat: '#e8e1cc' }, who: 'she' },
        { x: 0.22, y: -0.18, z: 0, h: 3.3 + Math.PI, does: 'sit', ink: { top: '#c9322a', hat: '#e8e1cc' }, who: 'he' },
      ],
      card: {
        icon: 'cactus',
        tone: 'orange',
        title: 'Desert Tea',
        sub: 'Tea for three, in the shade',
        text: 'Three sugars is a tolerance. The teapot holds a thread pitch of 0.02, and a grudge.',
      },
      update: (t) => {
        t.puff('cup', 0.0, 0.0, 0.07, t.dt * 1.0)
      },
    }
  },
}

// A dinosaur of wrenches.
const dino = (mk: Mk) => {
  const steel = '#aeb5bb'
  const S = (i: number): V3 => {
    const u = i / 15
    return [-0.32 + u * 0.7, 0, 0.1 + 0.07 * Math.sin(u * Math.PI) - 0.05 * u]
  }
  for (let i = 0; i < 16; i++) {
    const [x, y, z] = S(i)
    mk.cyl(
      x,
      y,
      z - 0.014,
      0.022 - 0.0007 * i * (i > 10 ? 0.6 : 0.3),
      0.02,
      hue(steel, '#c9a46a', 0.05 * (i % 3)),
      0.0225 - 0.0007 * i * (i > 10 ? 0.6 : 0.3),
      0,
      6,
    )
  }
  for (let i = 1; i < 12; i++) {
    const [x, , z] = S(i)
    for (const s of [-1, 1]) {
      const [ex, ey, ez] = [x + 0.012, s * (0.06 - 0.003 * Math.abs(i - 5)), z - 0.065 + 0.01 * Math.abs(i - 5)]
      mk.rod([x, s * 0.008, z], [ex, ey, ez], 0.0065, hue(steel, '#ffffff', 0.1), 0.006, 0, 6)
      mk.ring(ex, ey, ez, 0.012, 0.004, steel, 'x', 0, 10)
    }
  }
  // Skull: an adjustable wrench with its jaws open.
  const [sx, , sz] = S(15)
  mk.at(sx + 0.03, 0, sz + 0.0, 0, () => {
    mk.plank([0, 0, 0.0], [0.07, 0, 0.0], 0.026, 0.01, '#9aa1a7', 0, 0.003)
    mk.ring(0.085, 0, 0.0, 0.017, 0.006, steel, 'y', 0, 12)
    mk.plank([0.08, 0, 0.03], [0.12, 0, 0.012], 0.018, 0.008, steel, 0, 0.002)
    mk.plank([0.09, 0, -0.026], [0.13, 0, -0.012], 0.018, 0.008, steel, 0, 0.002)
    mk.ball(0.05, 0.016, 0.006, 0.004, 0.003, 0.004, C.dark, 0, 4)
    mk.ball(0.05, -0.016, 0.006, 0.004, 0.003, 0.004, C.dark, 0, 4)
  })
  // The tail: socket wrenches, diminishing.
  for (let i = 0; i < 6; i++) {
    mk.rod(
      [-0.32 - i * 0.03, 0, 0.1 - 0.004 * i],
      [-0.35 - i * 0.03, 0, 0.1 - 0.004 * i - 0.004],
      0.011 - 0.0014 * i,
      steel,
      0.0105 - 0.0014 * i,
      0,
      8,
    )
  }
  // Legs: two long box-end wrenches each.
  for (const [i, s] of [
    [4, -1],
    [4, 1],
    [10, -1],
    [10, 1],
  ] satisfies Array<[number, number]>) {
    const [x, , z] = S(i)
    mk.rod([x, s * 0.03, z - 0.01], [x + 0.02, s * 0.04, 0.012], 0.005, steel, 0.0045, 0, 6)
    mk.ring(x + 0.02, s * 0.04, 0.012, 0.01, 0.0035, steel, 'z', 0, 8)
  }
}
const SANDY = '#d7b46f'
const digSite: Scene = {
  id: 'dig',
  r: 1.0,
  biomes: ['desert', 'savanna'],
  make: () => {
    const mk = new Mk()
    // The pit: a sunken rectangle (dark soil, banks), a string grid on pegs, the skeleton lying in it, a sieve on a tripod, buckets.
    mk.box(0, 0, 0.0, 0.9, 0.5, 0.004, '#8a6a42', 0, 0.001)
    for (const s of [-1, 1]) {
      mk.box(0, s * 0.265, 0, 0.92, 0.03, 0.03, hue(SANDY, '#5a3a1c', 0.2), 0, 0.012)
      mk.box(s * 0.465, 0, 0, 0.03, 0.5, 0.03, hue(SANDY, '#5a3a1c', 0.2), 0, 0.012)
    }
    mk.at(0.0, 0.0, 0.004, 0.0, () => dino(mk))
    for (let i = 0; i < 5; i++) {
      for (const [x, y] of [
        [-0.45 + i * 0.225, -0.25],
        [-0.45 + i * 0.225, 0.25],
      ] as const) {
        mk.rod([x, y, 0.0], [x, y, 0.05], 0.003, C.woodDark)
      }
    }
    for (let i = 0; i < 5; i++) {
      mk.rod([-0.45 + i * 0.225, -0.25, 0.045], [-0.45 + i * 0.225, 0.25, 0.045], 0.0007, '#e8e0c8', 0.0007, 0, 3)
    }
    for (let j = 0; j < 3; j++) {
      mk.rod([-0.45, -0.25 + j * 0.25, 0.045], [0.45, -0.25 + j * 0.25, 0.045], 0.0007, '#e8e0c8', 0.0007, 0, 3)
    }
    // A sieve on a tripod, buckets, a brush, a pith helmet on a crate, a little canopy.
    mk.at(0.62, 0.38, 0, 0.8, () => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU
        mk.rod([Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0], [0, 0, 0.14], 0.004, C.woodDark)
      }
      mk.ring(0, 0, 0.14, 0.05, 0.004, C.woodDark, 'z', 0, 14)
      mk.cyl(0, 0, 0.13, 0.05, 0.003, '#6a6a60', 0.05, 0, 14)
    })
    bucket(mk, 0.45, -0.4, 0.035, 0.06, '#c9432f')
    bucket(mk, 0.55, -0.34, 0.03, 0.05, '#2f6fb0')
    crate(mk, -0.62, -0.38, 0.3, 0.1, 0.08, 0.06)
    mk.lathe(
      -0.62,
      -0.38,
      0.06,
      [
        [0, 0.0],
        [0.034, 0.0],
        [0.04, 0.003],
        [0.026, 0.012],
        [0.014, 0.03],
        [0, 0.032],
      ],
      '#d8c89a',
      0,
      12,
    )
    for (const [x, y] of [
      [-0.7, 0.45],
      [-0.2, 0.5],
    ] as const) {
      mk.rod([x, y, 0], [x, y, 0.3], 0.005, C.woodDark)
    }
    mk.flat([-0.7, 0.45, 0.3], [-0.2, 0.5, 0.3], [-0.2, 0.56, 0.24], [-0.7, 0.5, 0.24], '#e8e1cc')
    mk.at(-0.5, 0.5, 0, 0.2, () => {
      table(mk, 0, 0, 0, 0.2, 0.1, C.pine, 0.12)
      mk.box(0.0, 0, 0.12, 0.1, 0.07, 0.002, '#efe7d4', 0, 0.0005)
    })
    for (const [x, y] of [
      [0.1, -0.35],
      [-0.3, -0.35],
    ] as const) {
      mk.ball(x, y, 0.01, 0.025, 0.02, 0.012, SANDY, 0, 6)
    }
    return {
      mk,
      hit: { at: [0, 0, 0.1], size: 0.9 },
      people: [
        { x: -0.3, y: 0.34, h: -1.57, does: 'dig', ink: { top: '#7a8a5a', hat: '#d8c89a' }, who: 'he' },
        { x: 0.35, y: -0.34, h: 1.57, does: 'dig', ink: { top: '#c9a43a', hat: '#d8c89a' }, who: 'she' },
        { x: 0.66, y: 0.2, h: Math.PI, does: 'wave', ink: { top: '#e8e1cc', hat: '#d8c89a' }, who: 'old he' },
        { x: -0.5, y: 0.34, h: -1.0, does: 'think', ink: { top: '#2a6a8a', hat: '#d8c89a' }, who: 'old she' },
      ],
      card: {
        icon: 'bone',
        tone: 'orange',
        title: 'Dig',
        sub: 'Wrenchosaurus rex, nearly complete',
        text: 'Spine: sixteen hex nuts. Ribs: box-end, metric. Missing: one 10 mm, as always.',
      },
      update: (t) => t.puff('powder', -0.3, 0.34, 0.03, t.dt * 0.5, { size: 0.5 }),
    }
  },
}

const SUN = ink(160, 56, (c, w, h) => {
  c.fillStyle = '#f4ecd8'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#7a2a1a'
  c.textAlign = 'center'
  c.font = '800 26px Georgia, serif'
  c.fillText('SOLAR OVEN', w / 2, 28)
  c.font = 'italic 600 15px Georgia, serif'
  c.fillText('no fuel, no problem', w / 2, 48)
})
const solarCooker: Scene = {
  id: 'solar',
  r: 0.9,
  biomes: ['desert', 'savanna'],
  make: () => {
    const mk = new Mk()
    // A parabolic dish of mirror foil, tilted at the sun, on a three-legged stand; the pot at its focus.
    const tilt = 0.9
    const prof: Array<Vector2> = []
    for (let i = 0; i <= 12; i++) {
      const r = (i / 12) * 0.2
      prof.push(new Vector2(r, (r * r) / (4 * 0.12)))
    }
    // The dish: a paraboloid of mirror foil about its own axis (z), then tipped so that the axis points at the sun.
    const mid = new Mk()
    mid.put(
      new LatheGeometry(
        [...prof, new Vector2(0.2, 0.0832 + 0.004)]
          .map((q) => q)
          .reverse()
          .reverse(),
        36,
      )
        .rotateX(Math.PI / 2)
        .rotateY(Math.PI / 2 - tilt),
      '#e4eaee',
      0,
    )
    const rim = new Mk()
    rim.ring(0, 0, 0.0832, 0.2, 0.003, '#6a7278', 'z', 0, 24)
    mid.put(rim.geometry().rotateY(Math.PI / 2 - tilt), '#6a7278', 0)
    const D = mid.geometry()
    mk.rod([0, 0, 0.0], [0, 0.0, 0.2], 0.006, '#2a2d31')
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.4
      mk.rod([Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0], [0, 0, 0.2], 0.0045, '#2a2d31', 0.0045, 0, 5)
    }
    mk.ball(0, 0, 0.2, 0.014, 0.014, 0.014, '#6a7278', 0, 8)
    // The pot arm: out along the axis to the focus.
    const f = 0.12
    const focus: V3 = [Math.cos(tilt) * f, 0, 0.2 + Math.sin(tilt) * f]
    mk.rod([0, 0, 0.2], [focus[0] + 0.0, 0, focus[2] - 0.04], 0.002, C.dark)
    mk.rod([0, 0, 0.2], [focus[0], 0, focus[2] - 0.0], 0.0016, C.dark)
    mk.cyl(focus[0], 0, focus[2] - 0.03, 0.022, 0.04, '#16181c', 0.02, 0, 12)
    mk.cyl(focus[0], 0, focus[2] + 0.01, 0.023, 0.003, '#2a2d31', 0.023, 0, 12)
    // Camp: a rug, a kettle, a tray of bread; a sign.
    rug(mk, 0.4, 0.45, 0.5, 0.36, 0.26)
    teapot(mk, 0.4, 0.45, 0.004, 0.2)
    glass(mk, 0.45, 0.4, 0.004)
    glass(mk, 0.35, 0.5, 0.004)
    mk.cyl(0.38, 0.38, 0.004, 0.03, 0.006, '#c9a24a', 0.028, 0, 12)
    for (let i = 0; i < 3; i++) {
      mk.ball(0.37 + 0.012 * i, 0.38, 0.014, 0.012, 0.01, 0.005, '#d8b074', 0, 5)
    }
    mk.rod([-0.5, -0.4, 0.0], [-0.5, -0.4, 0.2], 0.004, C.woodDark)
    mk.box(-0.5, -0.4, 0.2, 0.012, 0.18, 0.07, '#efe6cd', 0, 0.003)
    mk.sign(SUN, [-0.4935, -0.4, 0.2355], [1, 0, 0], 0.17, 0.06)
    stool(mk, -0.3, 0.4, 0.09, C.wood)
    const pieces: Array<Piece> = [
      { geo: D, at: [0, 0, 0.2], run: (o, t) => place(o, 0, 0, 0.2, 0.04 * Math.sin(t.time * 0.05)) },
    ]
    return {
      mk,
      pieces,
      hit: { at: [0.1, 0, 0.3], size: 0.7 },
      people: [
        { x: 0.25, y: -0.05, h: Math.PI, does: 'think', ink: { top: '#c9a43a', hat: '#e8e1cc' }, who: 'old she' },
        { x: 0.4, y: 0.42, z: 0, h: -2.0, does: 'sit', ink: { top: '#2a6a8a', hat: '#e8e1cc' }, who: 'he' },
        { x: -0.25, y: 0.1, h: 0.6, does: 'wait', ink: { top: '#c9322a' }, who: 'kid he' },
      ],
      card: {
        icon: 'sun',
        tone: 'gold',
        title: 'Solar Oven',
        sub: 'A parabola, a pot, no gas',
        text: 'Focal length 120 mm, within 0.02. That is the whole recipe. Dinner is in about nine hours.',
      },
      update: (t) => {
        t.puff('cup', focus[0], 0, focus[2] + 0.03, t.dt * 1.4)
        if (Math.random() < t.dt * 2) {
          t.puff('glint', focus[0], 0, focus[2], 1, { size: 0.5 })
        }
      },
    }
  },
}

const jeep: Scene = {
  id: 'jeep',
  r: 1.05,
  biomes: ['savanna'],
  make: () => {
    const mk = new Mk()
    const body = '#b9a468'
    // An open safari jeep: boxy body, wheels with tread, a roll bar, spare wheel, a jerry can, windscreen frame.
    mk.at(0, 0, 0, 0.0, () => {
      mk.box(0, 0, 0.05, 0.6, 0.26, 0.07, body, 0, 0.01)
      mk.box(0.2, 0, 0.1, 0.22, 0.26, 0.05, body, 0, 0.012)
      mk.box(0.31, 0, 0.12, 0.04, 0.22, 0.018, '#6a6a60', 0, 0.004)
      mk.box(-0.03, 0, 0.12, 0.34, 0.26, 0.016, body, 0, 0.006)
      for (const s of [-1, 1]) {
        mk.box(-0.03, s * 0.128, 0.12, 0.34, 0.01, 0.06, body, 0, 0.003)
        for (const x of [0.2, -0.2]) {
          mk.rod([x, s * 0.14, 0.055], [x, s * 0.16, 0.055], 0.062, C.rubber, 0.062, 0, 16)
          mk.rod([x, s * 0.162, 0.055], [x, s * 0.17, 0.055], 0.038, '#6a6a62', 0.038, 0, 10)
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * TAU
            mk.box(
              x + Math.cos(a) * 0.062,
              s * 0.15,
              0.055 + Math.sin(a) * 0.062,
              0.012,
              0.03,
              0.012,
              '#0f1012',
              0,
              0.002,
            )
          }
        }
      }
      mk.box(0.16, 0, 0.17, 0.008, 0.25, 0.06, '#bfe6f6', 0.3, 0.002)
      for (const s of [-1, 1]) {
        mk.rod([0.16, s * 0.125, 0.12], [0.16, s * 0.125, 0.23], 0.005, C.dark)
        mk.rod([-0.14, s * 0.12, 0.13], [-0.14, s * 0.12, 0.27], 0.005, C.dark)
      }
      mk.rod([-0.14, -0.12, 0.27], [-0.14, 0.12, 0.27], 0.005, C.dark)
      mk.rod([0.16, -0.125, 0.23], [-0.14, -0.12, 0.27], 0.004, C.dark)
      mk.rod([0.16, 0.125, 0.23], [-0.14, 0.12, 0.27], 0.004, C.dark)
      mk.rod([-0.31, 0.03, 0.09], [-0.32, 0.03, 0.09], 0.05, C.rubber, 0.05, 0, 14)
      mk.rod([-0.321, 0.03, 0.09], [-0.325, 0.03, 0.09], 0.03, '#6a6a62', 0.03, 0, 10)
      mk.box(-0.29, -0.08, 0.1, 0.03, 0.07, 0.08, '#6a7a42', 0, 0.006)
      for (const s of [-1, 1]) {
        mk.ball(0.31, s * 0.08, 0.11, 0.012, 0.012, 0.012, '#fff1cf', 1.4, 8)
      }
      mk.box(-0.03, 0, 0.088, 0.1, 0.22, 0.02, '#3a2a1c', 0, 0.006)
      mk.box(-0.15, 0, 0.1, 0.03, 0.22, 0.045, '#3a2a1c', 0, 0.01)
    })
    // The camp table: a map, binoculars, two mugs; folding chairs; a zebra-striped cool box; a tent; a flag.
    table(mk, 0.1, 0.55, 0.2, 0.22, 0.14, '#7a5a3a', 0.13)
    mk.at(0.1, 0.55, 0.13, 0.2, () => {
      mk.box(0, 0, 0, 0.14, 0.1, 0.002, '#efe2b4', 0, 0.0005)
      mk.rod([-0.05, -0.03, 0.003], [0.02, 0.03, 0.003], 0.0007, '#8a2a2a', 0.0007, 0, 3)
      mk.rod([0.0, 0.0, 0.003], [0.05, -0.02, 0.003], 0.0007, '#2a6a8a', 0.0007, 0, 3)
      mk.cyl(0.07, 0.05, 0, 0.007, 0.012, '#e8e1cc', 0.006, 0, 8)
      mk.cyl(0.06, -0.05, 0, 0.007, 0.012, '#c9322a', 0.006, 0, 8)
    })
    mk.box(0.4, -0.5, 0, 0.12, 0.07, 0.07, '#f4efe0', 0, 0.006)
    for (let i = 0; i < 5; i++) {
      mk.box(0.4 - 0.05 + i * 0.025, -0.5, 0.0, 0.01, 0.0714, 0.0714, C.black, 0, 0.001)
    }
    tent(mk, -0.7, 0.45, 0.3, 0.34, 0.26, 0.24, '#7a8a52')
    mk.rod([0.7, 0.2, 0.0], [0.7, 0.2, 0.44], 0.005, C.woodDark)
    mk.flat([0.7, 0.2, 0.44], [0.7, 0.2, 0.38], [0.62, 0.2, 0.37], [0.62, 0.2, 0.43], '#c9322a')
    return {
      mk,
      hit: { at: [0, 0, 0.12], size: 0.95 },
      people: [
        { x: 0.02, y: 0.0, z: 0.1, h: 0.4, does: 'think', ink: { top: '#7a8a5a', hat: '#d8c89a' }, who: 'he' },
        { x: 0.16, y: 0.38, h: -1.3, does: 'talk', ink: { top: '#c9a43a', hat: '#d8c89a' }, who: 'she' },
        { x: 0.3, y: 0.62, h: 3.4, does: 'phone', ink: { top: '#2a6a8a' }, who: 'old he' },
      ],
      card: {
        icon: 'binoculars',
        tone: 'gold',
        title: 'Safari Stop',
        sub: 'One jeep, one map, no lions',
        text: 'The map has a scale of 1:50000 and a coffee ring of 0.02 which has been accepted as a lake.',
      },
      update: (t) => t.puff('cup', 0.1, 0.55, 0.2, t.dt * 0.4),
    }
  },
}

export const COUNTRY_A: Array<Scene> = [
  snowman,
  sledRun,
  fondue,
  igloo,
  iceFishing,
  teaCamp,
  digSite,
  solarCooker,
  jeep,
]
