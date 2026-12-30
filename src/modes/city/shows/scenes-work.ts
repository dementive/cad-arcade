/** Scenes of work and rest: stargazers, a film crew, a gardener, a surveyor, a broken-down car and washing on a line. */

import { TAU } from './strokes'
import { sitting } from '../people/still'
import { C, Cloth, ink, type Made, Mk, type Piece, place, type Scene, type V3 } from './scenes-kit'
import { campChair, stool, table } from './scenes-props'

// ---------------------------------------------------------------- stargazers

const CHART = ink(120, 90, (c, w, h) => {
  c.fillStyle = '#d8c8c0'
  c.fillRect(0, 0, w, h)
  c.strokeStyle = '#6a2a2a'
  c.lineWidth = 2
  c.beginPath()
  c.arc(w / 2, h / 2, 36, 0, TAU)
  c.stroke()
  c.fillStyle = '#4a1a1a'
  for (let i = 0; i < 30; i++) {
    c.fillRect(w / 2 + Math.cos(i * 2.4) * (i * 1.2), h / 2 + Math.sin(i * 2.4) * (i * 1.1), 2, 2)
  }
})
const stargazers: Scene = {
  id: 'stars',
  r: 0.95,
  hours: [20.7, 4.4],
  make: () => {
    const mk = new Mk()
    const white = '#eceae2'
    // A tripod: three legs, a head. The tube is a piece, so that it can follow the sky.
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5
      mk.rod([Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0], [0, 0, 0.27], 0.0045, '#2b2d31', 0.0035, 0, 6)
    }
    mk.ring(0, 0, 0.085, 0.073, 0.0022, C.steel)
    mk.box(0, 0, 0.255, 0.04, 0.03, 0.03, '#26292e', 0, 0.004)
    mk.cyl(0, 0, 0.27, 0.012, 0.018, C.steel, 0.012, 0, 8)
    const tube = new Mk()
    tube.lathe(
      0,
      0,
      0,
      [
        [0, 0],
        [0.0215, 0],
        [0.0215, 0.26],
        [0, 0.26],
      ],
      white,
      0,
      16,
    )
    tube.lathe(
      0,
      0,
      0.26,
      [
        [0.0275, 0],
        [0.0275, 0.075],
        [0.0225, 0.075],
        [0.0225, 0],
      ],
      '#1c1d21',
      0,
      16,
    )
    tube.ring(0, 0, 0.0, 0.0215, 0.003, C.steel)
    tube.ring(0, 0, 0.18, 0.023, 0.0025, '#2a5a9a')
    tube.cyl(0.0, 0.032, 0.05, 0.007, 0.15, '#26292e', 0.007, 0, 8)
    tube.rod([0, 0.0, 0.07], [0, 0.03, 0.07], 0.002, C.steel)
    tube.rod([0, 0.0, 0.17], [0, 0.03, 0.17], 0.002, C.steel)
    tube.cyl(0, 0, -0.04, 0.012, 0.04, C.dark, 0.012, 0, 8)
    tube.cyl(0.0, 0, -0.075, 0.0065, 0.035, C.steel, 0.0065, 0, 8)
    // The tube rests along +z in its own frame: tipped to point up and out.
    const tubeGeo = tube
      .geometry()
      .rotateY(Math.PI / 2 - 0.0)
      .rotateY(0)
    // A red lantern on a small folding table, with a star chart and a flask.
    table(mk, 0.34, -0.3, 0.2, 0.14, 0.1, '#5a6a72', 0.14)
    mk.at(0.34, -0.3, 0.14, 0.2, () => {
      mk.box(-0.03, 0.0, 0, 0.07, 0.05, 0.002, '#d8c8c0', 0, 0.0005)
      mk.sign(CHART, [-0.03, 0, 0.0024], [0, 0, 1], 0.07, 0.05, true)
      mk.cyl(0.04, 0.02, 0, 0.0095, 0.05, C.steel, 0.0095, 0, 8)
      mk.cyl(0.04, 0.02, 0.05, 0.0095, 0.01, '#7a2a2a', 0.0095, 0, 8)
      mk.cyl(0.04, -0.025, 0, 0.012, 0.03, '#a02a22', 0.011, 2.5, 10)
      mk.cyl(0.04, -0.025, 0.03, 0.013, 0.004, C.dark, 0.011, 0, 10)
      mk.cyl(0.04, -0.025, -0.004, 0.0135, 0.004, C.dark, 0.0135, 0, 10)
    })
    campChair(mk, -0.34, 0.3, -0.5, '#3a4a6a')
    mk.box(-0.3, 0.27, 0.075, 0.07, 0.085, 0.01, '#8a2a3a', 0, 0.004)
    mk.at(0.28, 0.35, 0, 0.5, () => {
      mk.box(0, 0, 0, 0.3, 0.22, 0.003, '#4a5a7a', 0, 0.001)
      mk.box(0.08, 0.06, 0.003, 0.05, 0.05, 0.02, '#c9b89a', 0, 0.003)
    })
    mk.rod([0.6, 0.0, 0.0], [0.6, 0.0, 0.0], 0.001, C.dark)
    const pieces: Array<Piece> = [
      {
        geo: tubeGeo,
        at: [0, 0, 0.28],
        run: (o, t) =>
          place(
            o,
            0,
            0,
            0.285,
            0.6 + 0.05 * Math.sin(t.time * 0.05) + t.time * 0.002,
            -0.0 - 0.02 * Math.sin(t.time * 0.07),
            0,
          ),
      },
    ]
    // The tube points along +x after the turn; tip it up: pitch is about y, negative raises +x.
    pieces[0]!.run = (o, t) => place(o, 0, 0, 0.285, 0.6 + t.time * 0.0015, -0.0, 0)
    pieces[0]!.geo = tube
      .geometry()
      .rotateY(Math.PI / 2)
      .rotateY(-0.95)
    let shoot = 10
    return {
      mk,
      pieces,
      hit: { at: [0, 0, 0.25], size: 0.65 },
      people: [
        { x: -0.1, y: -0.08, h: 0.6, does: 'think', ink: { top: '#2f3a52', legs: '#2a2a30' }, who: 'old he' },
        { x: 0.12, y: 0.2, h: 0.9, does: 'cheer', ink: { top: '#7a2a3a' }, who: 'kid she' },
        { x: -0.34, y: 0.3, z: 0, h: -0.5, does: 'sit', ink: { top: '#5a6a4a' }, who: 'she' },
        { x: 0.42, y: -0.08, h: 2.6, does: 'wait', ink: { top: '#4a3a5a' } },
      ],
      card: {
        icon: 'moon-stars',
        tone: 'violet',
        title: 'Stargazers',
        sub: 'Refractor, one red lamp, one flask',
        text: 'The telescope is collimated to 0.02. The sky has not been inspected.',
      },
      update: (t) => {
        t.lamp(0.38, -0.27, 0.2, '#ff2a18', 0.28 + 0.1 * t.night, 1.7)
        if (t.time > shoot) {
          shoot = t.time + 14 + Math.random() * 25
          const a = Math.random() * TAU
          t.puff('pip', Math.cos(a) * 0.5, Math.sin(a) * 0.5, 1.9, 1, {
            v: [-Math.sin(a) * 2.6, Math.cos(a) * 2.6, -1.1],
            size: 2.4,
          })
        }
      },
    }
  },
}

// ---------------------------------------------------------------- film

const SLATE = ink(120, 90, (c, w, h) => {
  c.fillStyle = '#16181c'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#e8e8e0'
  c.font = '700 14px ui-monospace, Menlo, monospace'
  c.fillText('SCENE 12', 8, 24)
  c.fillText('TAKE  14', 8, 46)
  c.fillText('TOL  0.02', 8, 68)
  c.fillStyle = '#e8e8e0'
  c.fillRect(0, h - 10, w, 2)
})
const CHAIR = ink(120, 28, (c, w, h) => {
  c.fillStyle = '#1c1d21'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#e8e4d8'
  c.textAlign = 'center'
  c.font = '800 18px Georgia, serif'
  c.fillText('DIRECTOR', w / 2, 21)
})

const filmCrew: Scene = {
  id: 'film',
  r: 1.15,
  hours: [8.0, 21.0],
  make: () => {
    const mk = new Mk()
    // Rails: two steel tracks on sleepers, along y.
    for (let i = 0; i < 17; i++) {
      mk.box(0.0, -0.42 + i * 0.052, 0, 0.11, 0.012, 0.008, C.woodDark, 0, 0.002)
    }
    for (const s of [-1, 1]) {
      mk.box(s * 0.04, 0, 0.008, 0.007, 0.9, 0.009, C.steel, 0, 0.0025)
    }
    // A coil of cable across the path, with a bit of tape on it.
    mk.tube(
      [
        [0.35, -0.3, 0.007],
        [0.42, -0.15, 0.007],
        [0.38, 0.0, 0.007],
        [0.46, 0.15, 0.007],
        [0.4, 0.32, 0.007],
      ],
      0.006,
      '#22242a',
      0,
      30,
      6,
    )
    for (const y of [-0.15, 0.15]) {
      mk.box(0.42 + (y > 0 ? 0.04 : 0), y, 0.0125, 0.02, 0.014, 0.001, '#f0c030', 0, 0)
    }
    // The softbox on its stand, aimed at the middle of the picture.
    mk.at(-0.6, 0.2, 0, -0.4, () => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU
        mk.rod([Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.004], [0, 0, 0.2], 0.0035, C.dark)
      }
      mk.rod([0, 0, 0.1], [0, 0, 0.42], 0.0045, C.steel)
      mk.box(0.05, 0, 0.4, 0.07, 0.12, 0.12, '#17181c', 0, 0.004)
      mk.box(0.088, 0, 0.405, 0.006, 0.105, 0.105, '#fff4dc', 1.6, 0.0015)
      mk.box(0.083, 0, 0.405, 0.004, 0.115, 0.115, '#d8d4c8', 0, 0.001)
    })
    // The director's chair: high, canvas, with the word on it.
    mk.at(-0.4, -0.5, 0, 0.7, () => {
      for (const s of [-1, 1]) {
        mk.rod([-0.04, s * 0.05, 0], [0.04, s * 0.05, 0.088], 0.0045, C.woodDark)
        mk.rod([0.04, s * 0.05, 0], [-0.04, s * 0.05, 0.088], 0.0045, C.woodDark)
        mk.rod([-0.04, s * 0.05, 0.088], [-0.04, s * 0.05, 0.18], 0.0045, C.woodDark)
        mk.box(0.0, s * 0.055, 0.135, 0.07, 0.008, 0.007, C.wood, 0, 0.002)
      }
      mk.plank([-0.04, 0, 0.09], [0.04, 0, 0.088], 0.11, 0.004, '#1c1d21', 0, 0.001)
      mk.box(-0.044, 0, 0.14, 0.004, 0.11, 0.04, '#1c1d21', 0, 0.001)
      mk.sign(CHAIR, [-0.0462, 0, 0.14], [-1, 0, 0], 0.11, 0.026)
    })
    // A c-stand with a boom pole and a fuzzy microphone over the middle.
    mk.at(0.3, -0.55, 0, 0.5, () => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU
        mk.rod([Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0.003], [0, 0, 0.05], 0.003, C.dark)
      }
      mk.rod([0, 0, 0.04], [0, 0, 0.5], 0.0045, C.steel)
      mk.rod([-0.12, 0, 0.5], [0.45, 0, 0.5], 0.004, '#2b2d31')
      mk.ball(0.41, 0, 0.485, 0.014, 0.011, 0.011, '#8a8a8e', 0, 8)
    })
    // Slate on a little table, its clapper a piece of its own.
    table(mk, -0.62, -0.1, 0.4, 0.12, 0.09, '#4a4d52', 0.12)
    mk.at(-0.62, -0.1, 0.122, 0.4, () => {
      mk.box(0, 0, 0, 0.07, 0.05, 0.004, '#16181c', 0, 0.001)
      mk.sign(SLATE, [0, 0, 0.0045], [0, 0, 1], 0.068, 0.048)
    })
    const clap = new Mk()
    for (let i = 0; i < 6; i++) {
      clap.box((i - 2.5) * 0.0115, 0, 0, 0.0115, 0.01, 0.007, i % 2 !== 0 ? '#f0f0e8' : '#16181c', 0, 0.0008)
    }
    // The dolly: a platform on four wheels with a post, a camera and a seat for the operator.
    const dolly = new Mk()
    dolly.box(0, 0, 0.022, 0.15, 0.12, 0.01, '#3a3d44', 0, 0.003)
    for (const [x, y] of [
      [-0.05, -0.04],
      [0.05, -0.04],
      [0.05, 0.04],
      [-0.05, 0.04],
    ] as const) {
      dolly.rod([x, y - 0.01, 0.016], [x, y + 0.01, 0.016], 0.016, C.rubber, 0.016, 0, 10)
    }
    dolly.cyl(0.02, 0, 0.032, 0.012, 0.09, C.steel, 0.012, 0, 8)
    dolly.box(0.02, 0, 0.12, 0.05, 0.06, 0.012, '#2a2c31', 0, 0.003)
    dolly.box(0.03, 0.0, 0.132, 0.1, 0.045, 0.05, '#2b2d33', 0, 0.006)
    dolly.cyl(0.095, 0, 0.14, 0.02, 0.03, '#1a1b1f', 0.019, 0, 12)
    dolly.rod([0.1, 0, 0.14], [0.11, 0, 0.14], 0.015, '#4a6a8a', 0.014, 0, 12)
    dolly.box(0.095, 0, 0.17, 0.05, 0.05, 0.004, '#1a1b1f', 0, 0.001)
    dolly.box(-0.015, 0, 0.19, 0.04, 0.022, 0.003, '#2b2d33', 0, 0.001)
    dolly.box(-0.02, 0, 0.16, 0.025, 0.02, 0.03, '#1c1c20', 0, 0.003)
    dolly.box(-0.019, 0, 0.19, 0.003, 0.02, 0.012, '#9fd0e0', 1.0, 0)
    // The operator sits beside it on the dolly's seat arm.
    dolly.rod([-0.03, 0.05, 0.03], [-0.07, 0.15, 0.03], 0.004, '#3a3d44')
    dolly.box(-0.07, 0.15, 0.03, 0.06, 0.06, 0.008, '#2a2c31', 0, 0.003)
    dolly.raw(
      sitting(-0.075, 0.152, 0.038, '#3a5a7a', {
        size: 0.95,
        rows: false,
        holds: [
          [0.02, 0.04, 0.16],
          [0.03, 0.0, 0.17],
        ],
      }),
    )
    const pieces: Array<Piece> = [
      {
        geo: dolly.geometry(),
        at: [0, 0, 0.008],
        run: (o, t) => {
          const u = Math.sin(t.time * 0.45)
          place(o, 0.0, 0.38 * u, 0.008, -Math.PI / 2 + 3.1416 * 0)
        },
      },
      {
        geo: clap.geometry(),
        at: [0, 0, 0],
        run: (o, t) => {
          const k = t.time % 9
          const open =
            k < 6 ? 0 : k < 7.4 ? -0.85 * Math.min(1, (k - 6) / 0.5) : -0.85 * Math.max(0, 1 - (k - 7.4) / 0.12)
          place(o, -0.62 + 0.0, -0.1, 0.122 + 0.0048 + 0.0, 0.4 + 0, open)
        },
      },
    ]
    pieces[0]!.run = (o, t) => place(o, 0.0, 0.36 * Math.sin(t.time * 0.45), 0.008, 0)
    // The slate arm hinges at one end: pivot at the table's edge.
    pieces[1]!.run = (o, t) => {
      const k = t.time % 9
      const open = k < 6 ? 0 : k < 7.4 ? 0.85 * Math.min(1, (k - 6) / 0.5) : 0.85 * Math.max(0, 1 - (k - 7.4) / 0.12)
      const [c, s] = [Math.cos(0.4), Math.sin(0.4)]
      place(o, -0.62 + c * -0.0 - s * 0.0, -0.1, 0.1265 + 0.0, 0.4 + 0, -open)
      o.position.x += c * 0.0
    }
    const people: Made['people'] = [
      { x: -0.4, y: -0.5, h: 0.7 + Math.PI, does: 'sit', ink: { top: '#c0453a' }, who: 'she' },
      { x: 0.52, y: 0.05, h: 2.0, does: 'fell', ink: { top: '#e8d8a0', legs: '#3a2a4a' }, who: 'he' },
      { x: 0.55, y: -0.65, h: 1.6, does: 'stand', ink: { top: '#2a2c31' }, who: 'he' },
      { x: -0.55, y: 0.45, h: -0.2, does: 'think', ink: { top: '#7a8a5a' }, who: 'she' },
      { x: -0.22, y: -0.62, h: 0.9, does: 'talk', ink: { top: '#5a4a7a' }, who: 'old she' },
    ]
    return {
      mk,
      pieces,
      people,
      hit: { at: [0.05, 0, 0.2], size: 0.9 },
      card: {
        icon: 'film-slate',
        tone: 'violet',
        title: 'On Location',
        sub: 'Scene 12, take 14',
        text: 'The actor tripped over the one cable that was taped down to within 0.02. The camera got it.',
      },
      update: (t) => t.lamp(-0.4, 0.15, 0.4, '#fff0d8', 0.35 + 0.9 * t.night, 2.8),
    }
  },
}

// ---------------------------------------------------------------- gardener

const BEDS = ink(100, 40, (c, w, h) => {
  c.fillStyle = '#efe6cd'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#3a4a2a'
  c.textAlign = 'center'
  c.font = '700 15px Georgia, serif'
  c.fillText('FLAT TO', w / 2, 17)
  c.fillText('0.02', w / 2, 34)
})

const gardener: Scene = {
  id: 'garden',
  r: 1.0,
  make: () => {
    const mk = new Mk()
    const soil = '#4a3223'
    const bed = (x: number, kind: number) =>
      mk.at(x, 0, 0, 0, () => {
        mk.box(0, 0, 0, 0.15, 0.62, 0.045, '#b08a58', 0, 0.004)
        mk.box(0, 0, 0.0, 0.134, 0.604, 0.05, soil, 0, 0.002)
        for (let i = 0; i < 6; i++) {
          const y = -0.26 + i * 0.104
          for (const dx of kind === 1 ? [0] : [-0.035, 0.035]) {
            const x0 = dx
            if (kind === 0) {
              mk.ball(x0, y, 0.066, 0.026, 0.026, 0.022, '#7aa88a', 0, 8)
              for (let k = 0; k < 4; k++) {
                const a = k * 1.6 + i
                mk.ball(x0 + Math.cos(a) * 0.026, y + Math.sin(a) * 0.026, 0.056, 0.022, 0.006, 0.014, '#5b8a62', 0, 6)
              }
            } else if (kind === 1) {
              for (let k = 0; k < 7; k++) {
                const a = k * 0.9 + i
                mk.rod(
                  [0, y, 0.05],
                  [Math.cos(a) * 0.022, y + Math.sin(a) * 0.022, 0.1],
                  0.0014,
                  '#5a9a3a',
                  0.001,
                  0,
                  4,
                )
              }
              mk.cyl(0.0, y + 0.01, 0.046, 0.0035, 0.01, '#e07a2a', 0.003, 0, 5)
              mk.cyl(0.02, y - 0.01, 0.046, 0.003, 0.008, '#e07a2a', 0.003, 0, 5)
            } else if (kind === 2) {
              mk.rod([x0, y, 0.045], [x0, y, 0.17], 0.002, C.wood)
              for (let k = 0; k < 4; k++) {
                mk.ball(
                  x0 + 0.01 * Math.sin(k * 2 + i),
                  y + 0.01 * Math.cos(k * 3),
                  0.08 + k * 0.02,
                  0.016,
                  0.016,
                  0.012,
                  '#4f8a3a',
                  0,
                  6,
                )
              }
              for (let k = 0; k < 3; k++) {
                mk.ball(
                  x0 + 0.014 * Math.cos(k * 2 + i * 1.3),
                  y + 0.014 * Math.sin(k * 2.5 + i),
                  0.074 + k * 0.025,
                  0.0085,
                  0.0085,
                  0.0085,
                  '#d93a2a',
                  0,
                  7,
                )
              }
            } else {
              for (let k = 0; k < 6; k++) {
                const a = k * 1.05 + i
                mk.ball(
                  x0 + Math.cos(a) * 0.014,
                  y + Math.sin(a) * 0.014,
                  0.054 + 0.002 * k,
                  0.017,
                  0.011,
                  0.007,
                  k % 2 !== 0 ? '#9ac05a' : '#7ab048',
                  0,
                  6,
                )
              }
            }
          }
        }
      })
    bed(-0.38, 0)
    bed(-0.12, 1)
    bed(0.14, 2)
    bed(0.4, 3)
    // A string line along the first bed, a plaque, a wheelbarrow.
    mk.rod([-0.465, -0.33, 0.07], [-0.465, 0.33, 0.07], 0.0008, '#e8e0c8')
    for (const y of [-0.33, 0.33]) {
      mk.rod([-0.465, y, 0], [-0.465, y, 0.08], 0.002, C.wood)
    }
    mk.box(0.58, -0.1, 0.0, 0.01, 0.1, 0.06, '#7a5a3a', 0, 0.002)
    mk.sign(BEDS, [0.5875, -0.1, 0.035], [1, 0, 0], 0.09, 0.036)
    mk.at(0.1, 0.7, 0, 3.5, () => {
      mk.plank([-0.01, 0, 0.065], [-0.1, 0, 0.1], 0.12, 0.004, '#c9432f', 0, 0.001)
      mk.box(0.03, 0, 0.056, 0.14, 0.09, 0.004, '#a83a28', 0, 0.002)
      for (const s of [-1, 1]) {
        mk.plank([-0.04, s * 0.052, 0.08], [0.1, s * 0.044, 0.06], 0.004, 0.035, '#c9432f', 0, 0.001)
        mk.rod([-0.05, s * 0.032, 0.058], [-0.22, s * 0.04, 0.1], 0.004, C.wood)
        mk.rod([0.08, s * 0.03, 0.056], [0.1, s * 0.035, 0.0], 0.003, C.dark)
      }
      mk.plank([0.1, 0, 0.07], [0.14, 0, 0.056], 0.09, 0.004, '#c9432f', 0, 0.001)
      mk.rod([0.13, -0.028, 0.032], [0.13, 0.028, 0.032], 0.03, C.rubber, 0.03, 0, 12)
      mk.rod([0.13, -0.029, 0.032], [0.13, 0.029, 0.032], 0.017, '#a8adb0', 0.017, 0, 8)
      for (let i = 0; i < 6; i++) {
        mk.ball(
          0.0 + (i % 3) * 0.03,
          -0.02 + (i % 2) * 0.04,
          0.086,
          0.017,
          0.015,
          0.012,
          ['#d93a2a', '#7aa88a', '#e07a2a'][i % 3],
          0,
          7,
        )
      }
    })
    // The scarecrow, with a crow on its arm.
    mk.at(-0.75, -0.5, 0, 0.4, () => {
      mk.rod([0, 0, 0], [0, 0, 0.3], 0.005, C.wood)
      mk.rod([0, -0.1, 0.24], [0, 0.1, 0.24], 0.004, C.wood)
      mk.box(0, 0, 0.14, 0.04, 0.06, 0.11, '#7a5a8a', 0, 0.008)
      mk.box(0, 0, 0.2, 0.05, 0.21, 0.04, '#6a4a7a', 0, 0.008)
      mk.ball(0, 0, 0.31, 0.03, 0.026, 0.032, '#d8c49a', 0, 9)
      mk.lathe(
        0,
        0,
        0.33,
        [
          [0.0, 0.0],
          [0.045, 0.0],
          [0.045, 0.004],
          [0.026, 0.005],
          [0.024, 0.03],
          [0, 0.031],
        ],
        '#6a4a2a',
        0,
        14,
      )
      for (const s of [-1, 1]) {
        for (let k = 0; k < 4; k++) {
          mk.rod(
            [0, s * (0.09 + k * 0.003), 0.235],
            [0.002 * k, s * (0.1 + k * 0.004), 0.205 - k * 0.006],
            0.0016,
            '#d8c49a',
            0.001,
            0,
            4,
          )
        }
      }
      mk.ball(0.0115, 0.0, 0.315, 0.004, 0.004, 0.004, C.dark, 0, 4)
    })
    const crow = new Mk()
    crow.ball(0, 0, 0.022, 0.026, 0.0135, 0.0135, '#1c1d24', 0, 8)
    crow.ball(0.022, 0, 0.034, 0.011, 0.01, 0.01, '#1c1d24', 0, 7)
    crow.rod([0.03, 0, 0.034], [0.045, 0, 0.031], 0.004, '#2a2a30', 0.0015, 0, 5)
    crow.plank([-0.018, 0, 0.022], [-0.06, 0, 0.012], 0.013, 0.003, '#1c1d24', 0, 0.001)
    crow.rod([0, 0.004, 0.012], [0, 0.004, 0.0], 0.0013, C.dark, 0.0013, 0, 4)
    crow.rod([0, -0.004, 0.012], [0, -0.004, 0.0], 0.0013, C.dark, 0.0013, 0, 4)
    const can = new Mk()
    can.lathe(
      0,
      0,
      0,
      [
        [0, 0],
        [0.017, 0],
        [0.019, 0.003],
        [0.019, 0.044],
        [0.017, 0.046],
        [0, 0.046],
      ],
      '#4a8a9a',
      0,
      12,
    )
    can.rod([0.01, 0, 0.012], [0.07, 0, 0.056], 0.0036, '#4a8a9a', 0.0028, 0, 6)
    can.cyl(0.07, 0, 0.056, 0.0075, 0.004, '#5a9aaa', 0.0075, 0, 8)
    can.tube(
      [
        [-0.016, 0, 0.044],
        [-0.032, 0, 0.034],
        [-0.03, 0, 0.012],
        [-0.016, 0, 0.004],
      ],
      0.0028,
      '#4a8a9a',
      0,
      10,
      5,
    )
    const pieces: Array<Piece> = [
      {
        geo: crow.geometry(),
        at: [0, 0, 0],
        run: (o, t) =>
          place(
            o,
            -0.75 + Math.cos(0.4) * 0.0 - Math.sin(0.4) * -0.095,
            -0.5 + Math.sin(0.4) * 0.0 + Math.cos(0.4) * -0.095,
            0.23,
            0.4 + 0.5 * Math.sin(t.time * 0.5) * Math.sin(t.time * 0.17),
            0.0,
          ),
      },
      {
        geo: can.geometry(),
        at: [0, 0, 0],
        run: (o, t) => {
          const k = t.time % 11
          const u = k < 7 ? 0 : k < 8 ? k - 7 : k < 10 ? 1 : 11 - k
          const tilt = 0.6 * Math.min(1, u)
          place(o, -0.62, 0.08, 0.1, 0, tilt)
          if (u > 0.9 && Math.random() < t.dt * 30) {
            t.puff('drops', -0.62 + 0.07, 0.08, 0.1 - 0.02, 1, { v: [0.5, 0, 0], size: 0.7 })
          }
        },
      },
    ]
    return {
      mk,
      pieces,
      hit: { at: [0, 0, 0.1], size: 1.0 },
      people: [
        { x: 0.62, y: 0.35, h: Math.PI + 0.3, does: 'dig', ink: { top: '#9a7a4a', legs: '#4a4a3a' }, who: 'old she' },
        { x: -0.7, y: 0.06, h: 0.0, does: 'wait', ink: { top: '#5a8a5a' }, who: 'he' },
      ],
      card: {
        icon: 'plant',
        tone: 'green',
        title: 'Vegetable Beds',
        sub: 'Four rows, flat to within 0.02',
        text: 'The slugs have not been consulted. The beds are in tolerance; the carrots are not.',
      },
    }
  },
}

// ---------------------------------------------------------------- surveyor

const surveyor: Scene = {
  id: 'surveyor',
  r: 0.85,
  make: () => {
    const mk = new Mk()
    // A tripod, an instrument on it with a telescope, circle and a plumb bob.
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.3
      mk.rod([Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0], [0, 0, 0.24], 0.0042, '#b8905a', 0.0035, 0, 6)
      mk.cyl(Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0, 0.004, 0.006, C.steel, 0.002, 0, 5)
    }
    mk.cyl(0, 0, 0.24, 0.022, 0.008, C.steel, 0.022, 0, 12)
    mk.cyl(0, 0, 0.248, 0.016, 0.028, '#c9c4b4', 0.016, 0, 14)
    mk.cyl(0, 0, 0.246, 0.026, 0.004, '#2a2c31', 0.026, 0, 16)
    mk.box(0, 0, 0.276, 0.02, 0.07, 0.04, '#d9d5c6', 0, 0.004)
    for (const s of [-1, 1]) {
      mk.box(0, s * 0.036, 0.278, 0.014, 0.006, 0.036, '#bdb9aa', 0, 0.002)
    }
    mk.rod([-0.03, 0, 0.3], [0.052, 0, 0.3], 0.0095, '#d9d5c6', 0.0095, 0, 10)
    mk.rod([0.05, 0, 0.3], [0.06, 0, 0.3], 0.011, '#1c1d21', 0.011, 0, 10)
    mk.rod([-0.03, 0, 0.3], [-0.045, 0, 0.3], 0.006, '#2a2c31', 0.006, 0, 8)
    mk.rod([0.0, 0, 0.246], [0, 0, 0.1], 0.0006, '#d8d0c0', 0.0006, 0, 3)
    mk.cyl(0, 0, 0.095, 0.0025, 0.01, C.brass, 0.0, 0, 6)
    // The staff: red and white, held by an assistant; a ranging pole with a flag; stakes with tape.
    mk.at(0.68, -0.06, 0, 0, () => {
      for (let i = 0; i < 12; i++) {
        mk.box(0, 0, i * 0.04, 0.012, 0.012, 0.04, i % 2 !== 0 ? '#f4efe0' : '#c9322a', 0, 0.001)
      }
      mk.box(0, 0, 0.48, 0.016, 0.016, 0.008, C.dark, 0, 0.001)
    })
    mk.rod([-0.45, 0.35, 0], [-0.45, 0.35, 0.6], 0.0045, '#d9453a', 0.0035, 0, 6)
    for (let i = 0; i < 6; i++) {
      mk.rod(
        [-0.45, 0.35, 0.05 + i * 0.1],
        [-0.45, 0.35, 0.1 + i * 0.1],
        0.0048,
        i % 2 !== 0 ? '#f4efe0' : '#d9453a',
        0.0048,
        0,
        6,
      )
    }
    for (const [x, y] of [
      [0.3, 0.4],
      [0.35, -0.38],
      [-0.4, -0.35],
      [-0.1, 0.55],
    ] as const) {
      mk.box(x, y, 0, 0.014, 0.014, 0.05, '#c9a46a', 0, 0.001)
      mk.box(x + 0.008, y, 0.04, 0.004, 0.024, 0.014, '#ff6ac0', 0.5, 0)
    }
    // The bump: a tiny mound, two centimetres tall, with a flag in it.
    mk.ball(-0.05, -0.32, 0.0, 0.07, 0.06, 0.012, '#6f9a4a', 0, 10)
    mk.rod([-0.05, -0.32, 0.0], [-0.05, -0.32, 0.09], 0.0018, C.wood)
    mk.flat([-0.05, -0.32, 0.09], [-0.05, -0.32, 0.068], [-0.1, -0.32, 0.078], [-0.1, -0.32, 0.08], '#f0c030')
    // A clipboard and a thermos on a folding stool, and a tape on the ground.
    stool(mk, 0.35, 0.18, 0.09, C.woodDark)
    mk.box(0.35, 0.18, 0.1, 0.05, 0.035, 0.003, '#c9a46a', 0, 0.001)
    mk.cyl(0.4, 0.2, 0.0, 0.011, 0.05, C.red, 0.011, 0, 9)
    mk.ring(-0.3, 0.1, 0.008, 0.026, 0.008, '#d9b02a', 'z')
    const flag = new Cloth(0.07, 0.05, 6, 3, (i) => (i % 2 !== 0 ? '#f4efe0' : '#d9453a'))
    const pieces: Array<Piece> = [
      {
        geo: flag.geo,
        at: [0, 0, 0],
        run: (o, t) => {
          place(o, -0.45 + 0.035, 0.35, 0.6, 0)
          flag.wave(t.time, 0.3 + t.wind, t.wx, t.wy, 1)
        },
      },
    ]
    return {
      mk,
      pieces,
      hit: { at: [0, 0, 0.2], size: 0.6 },
      people: [
        { x: -0.1, y: 0.0, h: 0.0, does: 'think', ink: { top: '#c9a43a', legs: '#4a4a3a' }, who: 'old he' },
        { x: 0.68, y: 0.02, h: Math.PI, does: 'wait', ink: { top: '#e07a2c' }, who: 'she' },
      ],
      card: {
        icon: 'ruler',
        tone: 'orange',
        title: 'Land Survey',
        sub: 'One lawn, measured nine times',
        text: 'It is flat to within 0.02. He is very concerned about the other 0.02.',
      },
    }
  },
}

// ---------------------------------------------------------------- the broken-down car

const brokenCar: Scene = {
  id: 'breakdown',
  r: 1.1,
  make: () => {
    const mk = new Mk()
    const body = '#6aa6c4'
    // The car sits along x, bonnet towards +x and open.
    mk.at(-0.2, 0, 0, 0, () => {
      mk.box(0, 0, 0.04, 0.86, 0.34, 0.03, C.dark, 0, 0.004)
      mk.box(-0.02, 0, 0.065, 0.86, 0.38, 0.11, body, 0, 0.02)
      mk.box(-0.14, 0, 0.17, 0.5, 0.34, 0.012, body, 0, 0.006)
      mk.box(-0.14, 0, 0.18, 0.46, 0.33, 0.09, C.glass, 0, 0.012)
      for (const [x, y] of [
        [0.09, 0.168],
        [0.09, -0.168],
        [-0.37, 0.168],
        [-0.37, -0.168],
        [-0.14, 0.168],
        [-0.14, -0.168],
      ] as const) {
        mk.box(x, y, 0.18, 0.016, 0.014, 0.09, body, 0, 0.003)
      }
      mk.box(-0.14, 0, 0.268, 0.5, 0.34, 0.016, '#e8e4d8', 0, 0.008)
      mk.box(-0.43, 0, 0.065, 0.016, 0.34, 0.07, '#d8d4c4', 0, 0.004)
      mk.box(0.43, 0, 0.055, 0.018, 0.36, 0.034, C.chrome, 0, 0.007)
      for (const s of [-1, 1]) {
        mk.ball(0.43, s * 0.13, 0.13, 0.016, 0.016, 0.016, '#fff1cf', 1.4, 8)
        mk.ball(-0.44, s * 0.14, 0.13, 0.012, 0.014, 0.012, '#b82a22', 0.6, 7)
      }
      for (const s of [-1, 1]) {
        for (const x of [0.3, -0.3]) {
          mk.rod([x, s * 0.19, 0.06], [x, s * 0.21, 0.06], 0.062, C.rubber, 0.062, 0, 16)
          mk.rod([x, s * 0.2, 0.06], [x, s * 0.22, 0.06], 0.035, '#c6ccd1', 0.035, 0, 10)
        }
      }
      // The bonnet, up on its prop; the engine under it; hoses, a battery, a radiator cap with steam.
      mk.box(0.31, 0.0, 0.14, 0.24, 0.36, 0.02, C.dark, 0, 0.004)
      mk.box(0.3, -0.07, 0.152, 0.13, 0.12, 0.06, '#7c8288', 0, 0.01)
      mk.box(0.36, 0.1, 0.152, 0.07, 0.06, 0.044, '#2a3a4a', 0, 0.005)
      mk.tube(
        [
          [0.28, 0.0, 0.17],
          [0.36, 0.03, 0.2],
          [0.42, 0.0, 0.17],
        ],
        0.006,
        '#26292e',
        0,
        10,
        5,
      )
      mk.cyl(0.4, -0.1, 0.152, 0.012, 0.02, C.chrome, 0.011, 0, 10)
      mk.cyl(0.4, -0.1, 0.172, 0.0125, 0.005, '#c9322a', 0.0125, 0, 10)
    })
    const hood = new Mk()
    hood.box(0.12, 0, 0.0, 0.24, 0.36, 0.012, body, 0, 0.007)
    hood.box(0.12, 0, 0.012, 0.2, 0.3, 0.006, '#4a7a96', 0, 0.003)
    // Sundry: warning triangle, spare tyre, tool box, a jack.
    mk.at(-1.2, 0.2, 0, 0.3, () => {
      mk.prism(
        [
          [0, 0],
          [0.09, 0],
          [0.045, 0.078],
        ],
        0.0,
        0.006,
        '#d12a22',
        0,
        0.001,
      )
      mk.prism(
        [
          [0.02, 0.01],
          [0.07, 0.01],
          [0.045, 0.054],
        ],
        0.007,
        0.001,
        '#f2e8d6',
        0,
        0,
      )
    })
    mk.rod([0.15, -0.55, 0.0], [0.15, -0.55, 0.0], 0.001, C.dark)
    mk.rod([0.28, -0.52, 0.054], [0.28, -0.45, 0.054], 0.054, C.rubber, 0.054, 0, 16)
    mk.rod([0.28, -0.51, 0.054], [0.28, -0.46, 0.054], 0.031, '#c6ccd1', 0.031, 0, 10)
    mk.box(0.5, 0.58, 0, 0.1, 0.05, 0.04, '#b8452c', 0, 0.004)
    mk.box(0.5, 0.58, 0.04, 0.1, 0.05, 0.004, C.chrome, 0, 0.001)
    for (let i = 0; i < 3; i++) {
      mk.rod([0.46 + i * 0.04, 0.54, 0.044], [0.46 + i * 0.04 + 0.02, 0.5, 0.049], 0.003, C.steel)
    }
    const blink = new Mk()
    for (const [x, y] of [
      [0.43, 0.16],
      [0.43, -0.16],
      [-0.44, 0.16],
      [-0.44, -0.16],
    ] as const) {
      blink.box(x - 0.2, y, 0.135, 0.014, 0.022, 0.02, '#f08a1a', 2.4, 0.002)
    }
    const pieces: Array<Piece> = [
      {
        geo: hood.geometry(),
        at: [0, 0, 0],
        run: (o) => {
          place(o, 0.0 - 0.2 + 0.18, 0, 0.2, 0, 0)
          o.rotation.set(0, -1.15, 0, 'ZYX')
          o.position.set(-0.2 + 0.195, 0, 0.17)
        },
      },
      {
        geo: blink.geometry(),
        at: [0, 0, 0],
        run: (o, t) => {
          o.position.set(0, 0, 0)
          o.visible = Math.sin(t.time * 8.8) > 0
        },
      },
    ]
    return {
      mk,
      pieces,
      hit: { at: [0.1, 0, 0.15], size: 0.8 },
      people: [
        { x: 0.55, y: -0.32, h: 2.3, does: 'think', ink: { top: '#7a6a4a' }, who: 'old he' },
        { x: 0.7, y: 0.02, h: Math.PI, does: 'talk', ink: { top: '#a8503a' }, who: 'he' },
        { x: 0.55, y: 0.34, h: -2.3, does: 'talk', ink: { top: '#4a7a5a' }, who: 'he' },
        { x: -0.45, y: 0.5, h: -1.0, does: 'phone', ink: { top: '#c9553a' }, who: 'she' },
      ],
      card: {
        icon: 'car',
        tone: 'rose',
        title: 'Breakdown',
        sub: 'Hazards on, bonnet up, three experts',
        text: 'Three experts, three diagnoses. All agree it needs more coolant.',
      },
      update: (t) => {
        t.puff('vent', 0.17, -0.1, 0.2, t.dt * 3.5, { v: [0, 0, 0.3], size: 0.8 })
      },
    }
  },
}

// ---------------------------------------------------------------- washing

const laundry: Scene = {
  id: 'washing',
  r: 1.0,
  make: () => {
    const mk = new Mk()
    // Two posts and two lines with a sag, pegs along them.
    const lines: Array<[number, number]> = [
      [-0.12, 0.47],
      [0.14, 0.43],
    ]
    for (const y of [-0.62, 0.62]) {
      mk.cyl(0.0, y, 0.0, 0.012, 0.006, C.stoneDark, 0.012, 0, 10)
      mk.rod([0, y, 0.0], [0, y, 0.54], 0.0065, '#6b5a48', 0.0045, 0, 7)
      mk.rod([-0.1, y, 0.5], [0.1, y, 0.5], 0.0045, '#6b5a48')
    }
    for (const [x, z] of lines) {
      mk.tube(
        Array.from({ length: 9 }, (_, i): V3 => {
          const u = i / 8
          return [x, -0.62 + 1.24 * u, z - Math.sin(u * Math.PI) * 0.03]
        }),
        0.0013,
        '#d8d0c0',
        0,
        20,
        4,
      )
    }
    mk.cyl(0.0, -0.62, 0.0, 0.0, 0.0, C.dark, 0.0, 0, 3)
    // A basket with the next lot, a bucket of pegs, a cat asleep on a crate.
    mk.at(0.3, -0.4, 0, 0.5, () => {
      mk.lathe(
        0,
        0,
        0,
        [
          [0.05, 0],
          [0.065, 0.012],
          [0.085, 0.07],
          [0.085, 0.072],
          [0.077, 0.072],
          [0.06, 0.016],
          [0.0, 0.01],
        ],
        '#b98a4a',
        0,
        14,
      )
      for (let i = 0; i < 6; i++) {
        mk.ball(
          ((i % 3) - 1) * 0.03,
          ((i / 3) | 0) * 0.04 - 0.02,
          0.07 + (i % 2) * 0.006,
          0.026,
          0.024,
          0.01,
          ['#f4efe0', '#8ab0d0', '#e8c8a0'][i % 3],
          0,
          7,
        )
      }
    })
    mk.box(-0.4, 0.4, 0, 0.12, 0.08, 0.06, C.pine, 0, 0.004)
    mk.ball(-0.4, 0.4, 0.083, 0.04, 0.024, 0.022, '#c98a4a', 0, 10)
    mk.ball(-0.355, 0.4, 0.088, 0.016, 0.014, 0.014, '#c98a4a', 0, 8)
    mk.ball(-0.357, 0.388, 0.1, 0.004, 0.003, 0.006, '#c98a4a', 0, 4)
    mk.ball(-0.357, 0.412, 0.1, 0.004, 0.003, 0.006, '#c98a4a', 0, 4)
    mk.tube(
      [
        [-0.44, 0.4, 0.075],
        [-0.48, 0.43, 0.066],
        [-0.5, 0.46, 0.07],
      ],
      0.004,
      '#b87a3a',
      0,
      8,
      5,
    )
    for (const c of ['#f4efe0', '#8ab0d0', '#e8c44a', '#d98aa0', '#f4efe0']) {
      mk.box(0.0, 0.0, 0, 0.0, 0.0, 0.0, c, 0, 0)
    }
    const sheet = (
      y: number,
      line: number,
      w: number,
      h: number,
      stripes: boolean,
      c0: string,
      c1: string,
      seed: number,
    ): Piece => {
      const cl = new Cloth(0.001, h, 1, 1, () => c0)
      cl.geo.dispose()
      const k = new Cloth(w, h, 10, 7, (_i, j) => (stripes && (j === 1 || j === 5) ? c1 : c0))
      return {
        geo: k.geo,
        at: [0, 0, 0],
        run: (o, t) => {
          place(
            o,
            lines[line]![0],
            y,
            lines[line]![1] - Math.sin(((y + 0.62) / 1.24) * Math.PI) * 0.03 - 0.002,
            Math.PI / 2,
          )
          k.wave(t.time, 0.12 + t.wind * 1.1, t.wx, t.wy, seed)
        },
      }
    }
    const pieces: Array<Piece> = [
      sheet(-0.45, 0, 0.22, 0.3, true, '#f4efe0', '#3a74b8', 0.3),
      sheet(-0.17, 0, 0.26, 0.34, false, '#e8d06a', '#e8d06a', 1.4),
      sheet(0.17, 0, 0.2, 0.25, true, '#8ab0d0', '#f4efe0', 2.5),
      sheet(0.45, 0, 0.18, 0.2, false, '#d98aa0', '#d98aa0', 0.9),
      sheet(-0.38, 1, 0.14, 0.17, false, '#c9553a', '#c9553a', 3.1),
      sheet(-0.12, 1, 0.14, 0.12, true, '#f4efe0', '#c9322a', 1.0),
      sheet(0.16, 1, 0.2, 0.26, false, '#f4efe0', '#f4efe0', 4.2),
      sheet(0.42, 1, 0.12, 0.14, true, '#3a4a6a', '#f4efe0', 2.2),
    ]
    return {
      mk,
      pieces,
      hit: { at: [0, 0, 0.35], size: 0.85 },
      people: [{ x: 0.35, y: 0.1, h: Math.PI, does: 'wave', ink: { top: '#8a5a7a' }, who: 'old she' }],
      card: {
        icon: 'shirt-folded',
        tone: 'sky',
        title: 'Washing Day',
        sub: 'Eight items, all deburred',
        text: "Everything on the line is within 0.02 of dry. The apron is within 0.02 of the neighbor's.",
      },
    }
  },
}

export { brokenCar, filmCrew, gardener, laundry, stargazers, surveyor }
