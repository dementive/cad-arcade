import { C, type Folk, hue, Mk, type Piece, place, type Scene } from './scenes-kit'
import { TAU } from './strokes'
import { stool } from './scenes-props'
import { firering, flame, tent } from './scenes-country'

/* Autumn and redwood, volcano and rice. */

// ---------------------------------------------------------------- autumn and redwood

const log = (mk: Mk, x: number, y: number, a: number, l = 0.22, r = 0.022, c = '#6a4a2c') =>
  mk.at(x, y, 0, a, () => {
    mk.rod([-l / 2, 0, r], [l / 2, 0, r], r, c, r, 0, 9)
    mk.ball(l / 2, 0, r, 0.002, r * 0.95, r * 0.95, '#d8b87a', 0, 8)
    mk.ball(-l / 2, 0, r, 0.002, r * 0.95, r * 0.95, '#d8b87a', 0, 8)
  })

const camp: Scene = {
  id: 'camp',
  r: 1.0,
  biomes: ['autumn', 'redwood'],
  make: () => {
    const mk = new Mk()
    tent(mk, -0.5, 0.25, 0.25, 0.4, 0.3, 0.26, '#c9602a')
    firering(mk, 0.2, 0.0, 0.1)
    for (const [x, y, a] of [
      [0.2, 0.26, 0.0],
      [0.2, -0.26, 0.0],
      [0.46, 0.0, 1.57],
    ] satisfies Array<[number, number, number]>) {
      log(mk, x, y, a, 0.2, 0.024)
    }
    // The pot on a tripod over the fire, mugs, a skillet, a lantern, a guitar leaning on a log.
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.3
      mk.rod([0.2 + Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.0], [0.2, 0.0, 0.2], 0.0035, '#2a2d31', 0.0035, 0, 5)
    }
    mk.tube(
      [
        [0.2, 0, 0.2],
        [0.2, 0, 0.16],
      ],
      0.0012,
      C.dark,
      0,
      4,
      3,
    )
    mk.lathe(
      0.2,
      0,
      0.1,
      [
        [0, 0],
        [0.022, 0],
        [0.03, 0.012],
        [0.03, 0.045],
        [0.025, 0.046],
        [0.0, 0.044],
      ],
      '#1c1d22',
      0,
      14,
    )
    mk.ring(0.2, 0, 0.145, 0.03, 0.0022, C.dark)
    for (const [x, y, c] of [
      [0.1, -0.32, '#e8e1cc'],
      [0.14, -0.34, '#2f6fb0'],
    ] satisfies Array<[number, number, string]>) {
      mk.cyl(x, y, 0.024, 0.008, 0.016, c, 0.007, 0, 8)
    }
    mk.at(0.36, 0.32, 0.0, 0.7, () => {
      mk.cyl(0, 0, 0.0, 0.009, 0.026, '#3a5a8a', 0.009, 0.0, 8)
      mk.cyl(0, 0, 0.026, 0.007, 0.006, '#c9a46a', 0.007, 0.0, 8)
    })
    mk.at(-0.15, -0.25, 0.0, 0.0, () => {
      mk.ball(0, 0, 0.03, 0.023, 0.008, 0.032, '#b8723a', 0, 10)
      mk.ball(0, 0, 0.065, 0.015, 0.008, 0.02, '#b8723a', 0, 8)
      mk.ball(0, 0, 0.032, 0.006, 0.0085, 0.006, C.dark, 0, 5)
      mk.rod([0, 0, 0.07], [0.0, 0.0, 0.13], 0.004, '#4a3320', 0.0035, 0, 5)
    })
    // Backpacks and sleeping bags, a sign on a post, trees round the edge.
    mk.ball(-0.2, 0.5, 0.045, 0.04, 0.03, 0.045, '#2f6a8a', 0, 8)
    mk.ball(-0.2, 0.5, 0.065, 0.032, 0.025, 0.03, '#3a7a9a', 0, 7)
    mk.rod([-0.85, -0.3, 0.0], [-0.85, -0.3, 0.3], 0.005, C.woodDark)
    for (let i = 0; i < 3; i++) {
      mk.plank(
        [-0.85, -0.3, 0.24 - i * 0.045],
        [-0.85 + (i % 2 !== 0 ? -0.07 : 0.07), -0.3, 0.24 - i * 0.045],
        0.03,
        0.004,
        '#a8794a',
        0,
        0.001,
      )
    }
    for (let i = 0; i < 20; i++) {
      mk.ball(
        Math.cos(i * 2.7) * 0.85,
        Math.sin(i * 1.9) * 0.85,
        0.004,
        0.012,
        0.01,
        0.002,
        i % 3 !== 0 ? '#e8742a' : '#e8c03a',
        0,
        4,
      )
    }
    const F = flame()
    const pieces: Array<Piece> = [
      {
        geo: F,
        at: [0, 0, 0],
        run: (o, t) => {
          const k = 0.9 + 0.2 * Math.sin(t.time * 9) * Math.sin(t.time * 5.3 + 1)
          place(o, 0.2, 0.0, 0.02, t.time * 1.7)
          o.scale.set(1.4 * k, 1.4 * k, 1.5 + 0.35 * Math.sin(t.time * 13))
        },
      },
      {
        geo: F,
        at: [0, 0, 0],
        run: (o, t) => {
          place(o, 0.215, 0.012, 0.02, -t.time * 1.3)
          o.scale.set(0.9, 0.9, 1.0 + 0.3 * Math.sin(t.time * 11 + 2))
        },
      },
    ]
    return {
      mk,
      pieces,
      hit: { at: [0.2, 0, 0.15], size: 0.9 },
      people: [
        { x: 0.2, y: 0.26, z: 0, h: -Math.PI / 2, does: 'sit', ink: { top: '#c9322a', hat: '#2a3a52' }, who: 'he' },
        { x: 0.2, y: -0.26, z: 0, h: Math.PI / 2, does: 'sit', ink: { top: '#3a6a8a' }, who: 'she' },
        { x: 0.46, y: 0.0, z: 0, h: Math.PI, does: 'fan', ink: { top: '#e8a33a' }, who: 'kid he' },
        { x: -0.15, y: 0.1, h: 0.2, does: 'talk', ink: { top: '#7a8a4a' }, who: 'old she' },
      ],
      card: {
        icon: 'campfire',
        tone: 'orange',
        title: 'Campfire',
        sub: 'One tent, one pot, three stories',
        text: 'The fire is a 2:1 ratio of oak to optimism. The marshmallow is held within 0.02 of burnt.',
      },
      update: (t) => {
        t.lamp(0.2, 0.0, 0.1, '#ff9030', 0.35 + 0.9 * t.night + 0.1 * Math.sin(t.time * 19), 1.8 + 0.7 * t.night)
        t.puff('ember', 0.2, 0.0, 0.08, t.dt * 3)
        t.puff('chimney', 0.2, 0.0, 0.18, t.dt * 1.2, { size: 0.6 })
      },
    }
  },
}

const leafPile: Scene = {
  id: 'leaves',
  r: 0.95,
  biomes: ['autumn', 'redwood'],
  make: () => {
    const mk = new Mk()
    // A heap of leaves: hundreds of colored flakes in a mound, a rake, a bag, a wheelbarrow, a maple at the edge.
    for (let i = 0; i < 170; i++) {
      const a = i * 2.39996
      const r = 0.2 * Math.sqrt((i + 0.5) / 170) * 1.5
      const h = 0.1 * Math.max(0, 1 - (r / 0.3) ** 2)
      mk.ball(
        Math.cos(a) * r,
        Math.sin(a) * r,
        0.004 + h + (0.006 * ((i * 7) % 5)) / 5,
        0.017,
        0.012,
        0.003,
        ['#e8742a', '#c23a22', '#e8a33a', '#d9542a', '#b8862a', '#8a4a1c'][i % 6],
        0,
        4,
      )
    }
    mk.ball(0, 0, 0.03, 0.2, 0.2, 0.05, '#c27a2a', 0, 9)
    mk.rod([0.5, 0.35, 0.0], [0.62, 0.45, 0.21], 0.004, C.wood)
    mk.plank([0.5, 0.35, 0.004], [0.46, 0.31, 0.004], 0.06, 0.003, '#8a6a42', 0, 0.001)
    for (let i = 0; i < 7; i++) {
      mk.rod(
        [0.48 + 0.004 * i, 0.34 + 0.004 * (i - 3), 0.004],
        [0.43 + 0.004 * i, 0.3 + 0.004 * (i - 3), 0.0],
        0.0014,
        '#8a6a42',
        0.0012,
        0,
        3,
      )
    }
    mk.ball(-0.45, 0.4, 0.06, 0.05, 0.04, 0.06, '#3a6a3a', 0, 8)
    mk.ball(-0.45, 0.4, 0.12, 0.03, 0.025, 0.02, '#2f5a2f', 0, 6)
    mk.at(0.1, -0.55, 0.0, 0.4, () => {
      mk.plank([-0.01, 0, 0.065], [-0.1, 0, 0.1], 0.12, 0.004, '#3a7a5a', 0, 0.001)
      mk.box(0.03, 0, 0.056, 0.14, 0.09, 0.004, '#2f6a4a', 0, 0.002)
      for (const s of [-1, 1]) {
        mk.plank([-0.04, s * 0.052, 0.08], [0.1, s * 0.044, 0.06], 0.004, 0.035, '#3a7a5a', 0, 0.001)
        mk.rod([-0.05, s * 0.032, 0.058], [-0.22, s * 0.04, 0.1], 0.004, C.wood)
      }
      mk.rod([0.13, -0.028, 0.032], [0.13, 0.028, 0.032], 0.03, C.rubber, 0.03, 0, 12)
    })
    for (const [x, y] of [
      [-0.55, -0.2],
      [0.8, -0.3],
    ] as const) {
      for (let i = 0; i < 8; i++) {
        mk.ball(
          x + Math.cos(i * 2.4) * 0.06,
          y + Math.sin(i * 2.4) * 0.05,
          0.004,
          0.015,
          0.011,
          0.003,
          ['#e8742a', '#e8c03a', '#c23a22'][i % 3],
          0,
          4,
        )
      }
    }
    // The kid: runs from the left, jumps and lands in the pile, lies there laughing, gets up and goes back for another go.
    const T = 9
    const KID = 0
    return {
      mk,
      hit: { at: [0, 0, 0.06], size: 0.8 },
      people: [
        { x: -0.9, y: 0.0, z: 0, h: 0.0, does: 'run', ink: { top: '#2f6fb0', legs: '#c9a43a' }, who: 'kid he' },
        { x: 0.55, y: 0.25, h: -2.6, does: 'dig', ink: { top: '#7a4a2a' }, who: 'she' },
        { x: 0.6, y: -0.2, h: 2.6, does: 'cheer', ink: { top: '#c9322a' }, who: 'old he' },
      ],
      walk: (t, folk: Array<Folk>) => {
        const k = (t.time % T) / T
        const f = folk[KID]!
        // 0 to 0.22: run in; 0.22 to 0.3: the jump; 0.3 to 0.6: down in the leaves; 0.6 to 0.72: up; 0.72 to 1: back to the start.
        if (k < 0.22) {
          f.x = -0.9 + (0.6 / 0.22) * k
          f.y = 0
          f.z = 0
          f.h = 0
          f.does = 'run'
        } else if (k < 0.3) {
          const u = (k - 0.22) / 0.08
          f.x = -0.3 + 0.35 * u
          f.y = 0
          f.z = 0.18 * 4 * u * (1 - u) + 0.0
          f.h = 0
          f.does = 'cheer'
        } else if (k < 0.6) {
          f.x = 0.05
          f.y = 0
          f.z = 0.02
          f.h = 0.0
          f.does = 'fell'
        } else if (k < 0.72) {
          f.x = 0.05
          f.y = 0
          f.z = 0.02
          f.h = 0
          f.does = 'wave'
        } else {
          const u = (k - 0.72) / 0.28
          f.x = 0.05 - 0.95 * u
          f.y = 0
          f.z = 0
          f.h = Math.PI
          f.does = 'walk'
        }
      },
      card: {
        icon: 'leaf',
        tone: 'orange',
        title: 'Leaf Pile',
        sub: 'One rake, nine minutes, one jump',
        text: 'It took 40 minutes to rake. It takes the child 1.2 seconds to restore it to unorganized stock.',
      },
      update: (t) => {
        const k = (t.time % T) / T
        if (k > 0.295 && k < 0.31) {
          t.puff('leaf', 0.05, 0, 0.06, 8, { size: 0.8 })
        }
        t.puff('leaves', 0.2, 0, 0.8, t.dt * 0.6, { size: 0.6 })
      },
    }
  },
}

const chopper: Scene = {
  id: 'chopper',
  r: 0.9,
  biomes: ['autumn', 'redwood'],
  make: () => {
    const mk = new Mk()
    // The chopping block, the axe stuck in it, split logs in a rack, a saw horse, bark and chips on the ground, a kettle on a stump.
    mk.rod([0, 0, 0.0], [0, 0, 0.1], 0.06, '#7a5a3a', 0.058, 0, 14)
    mk.cyl(0, 0, 0.1, 0.058, 0.002, '#d8b87a', 0.058, 0, 14)
    mk.at(0.0, 0.0, 0.1, 0.0, () => {
      mk.rod([0, 0.0, 0.002], [0, 0, 0.1], 0.004, C.wood)
      mk.box(0, 0.0, 0.092, 0.012, 0.052, 0.04, '#9aa1a7', 0, 0.003)
    })
    for (let r = 0; r < 4; r++) {
      for (let i = 0; i < 6 - (r > 1 ? 1 : 0); i++) {
        mk.at(0.5, -0.45 + i * 0.06 + (r > 1 ? 0.03 : 0), 0.025 + r * 0.045, 0, () => {
          mk.rod([-0.1, 0, 0.0], [0.1, 0, 0.0], 0.022, hue('#7a5a3a', '#c9a46a', 0.15 * ((i + r) % 3)), 0.022, 0, 8)
          mk.ball(0.1, 0, 0, 0.002, 0.021, 0.021, '#d8b87a', 0, 7)
        })
      }
    }
    for (const _s of [-1, 1]) {
      mk.rod([0.45, -0.5, 0.0], [0.45, -0.5, 0.26], 0.007, C.woodDark)
    }
    mk.rod([0.45, 0.2, 0.0], [0.45, 0.2, 0.2], 0.007, C.woodDark)
    mk.rod([0.64, -0.5, 0.0], [0.64, -0.5, 0.26], 0.007, C.woodDark)
    mk.rod([0.64, 0.2, 0.0], [0.64, 0.2, 0.2], 0.007, C.woodDark)
    mk.at(-0.45, 0.45, 0, 0.5, () => {
      for (const x of [-0.07, 0.07]) {
        mk.plank([x - 0.04, -0.04, 0.0], [x, 0, 0.1], 0.012, 0.012, C.wood)
      }
      mk.rod([-0.1, 0, 0.1], [0.1, 0, 0.1], 0.012, C.wood)
      mk.rod([-0.1, 0.04, 0.0], [-0.1, 0, 0.1], 0.008, C.wood)
    })
    for (let i = 0; i < 40; i++) {
      mk.ball(
        Math.cos(i * 2.4) * (0.1 + 0.2 * Math.sqrt(i / 40)),
        Math.sin(i * 2.4) * (0.1 + 0.2 * Math.sqrt(i / 40)),
        0.004,
        0.015,
        0.007,
        0.0018,
        hue('#d8b87a', '#8a5a2a', (i % 4) / 4),
        0,
        4,
      )
    }
    for (const [x, y, a] of [
      [0.3, 0.3, 0.6],
      [-0.3, -0.2, 2.0],
      [-0.1, 0.5, 4.0],
    ] satisfies Array<[number, number, number]>) {
      log(mk, x, y, a, 0.14, 0.02)
    }
    return {
      mk,
      hit: { at: [0, 0, 0.12], size: 0.7 },
      people: [
        {
          x: 0.12,
          y: -0.04,
          h: Math.PI,
          does: 'dig',
          ink: { top: '#a8452c', legs: '#3a4a6a', hat: '#d9322a' },
          who: 'he',
        },
        { x: -0.25, y: -0.4, h: 1.0, does: 'wait', ink: { top: '#2a6a8a' }, who: 'kid she' },
        { x: 0.3, y: 0.5, h: -2.0, does: 'talk', ink: { top: '#c9a43a', hat: '#2a3a52' }, who: 'old he' },
      ],
      card: {
        icon: 'axe',
        tone: 'orange',
        title: 'Wood Chopper',
        sub: 'A cord a day, split along the grain',
        text: 'Each log is cut square to within 0.02 and the pile is stacked to a drawing nobody has seen.',
      },
      update: (t) => {
        const k = (t.time % 2.4) / 2.4
        if (k > 0.48 && k < 0.5) {
          t.puff('bit', 0.05, 0, 0.12, 3, { size: 0.5, v: [0.25, 0.2, 0.5], tint: '#d8b87a' })
        }
        t.puff('grit', 0.0, 0.0, 0.1, 0)
      },
    }
  },
}

// ---------------------------------------------------------------- volcano

const silver = (top = '#cfd6dc'): { top: string; legs: string; hat: string; shoes: string } => ({
  top,
  legs: top,
  hat: '#e4e9ed',
  shoes: '#9aa1a7',
})
const crack = (mk: Mk, x: number, y: number, a: number, l: number, glow = 1.9) =>
  mk.at(x, y, 0, a, () => {
    let [px, py] = [-l / 2, 0]
    for (let i = 0; i < 7; i++) {
      const [nx, ny] = [px + l / 7, 0.03 * Math.sin(i * 2.2 + x * 9) + py * 0.3]
      mk.plank(
        [px, py, 0.003],
        [nx, ny, 0.003],
        0.012 + 0.008 * ((i * 3) % 3),
        0.003,
        i % 2 !== 0 ? '#ff8a1c' : '#ffb028',
        glow,
        0.001,
      )
      px = nx
      py = ny
    }
  })

const scientists: Scene = {
  id: 'scientists',
  r: 1.0,
  biomes: ['volcano'],
  make: () => {
    const mk = new Mk()
    // Dark basalt with glowing cracks, a seismometer on a tripod, a probe on a long pole in a vent, silver sample cases, a drone on the ground.
    for (const [x, y, a, s] of [
      [0.2, 0.1, 0.4, 0.6],
      [-0.4, -0.2, -0.3, 0.5],
      [0.45, -0.4, 1.0, 0.45],
    ] satisfies Array<[number, number, number, number]>) {
      crack(mk, x, y, a, s)
    }
    mk.cyl(0.2, 0.1, 0.0, 0.06, 0.004, '#ff8a1c', 0.06, 1.8, 14)
    for (let i = 0; i < 6; i++) {
      mk.ball(
        Math.cos(i * 1.1) * 0.5,
        Math.sin(i * 2.3) * 0.5,
        0.012,
        0.05,
        0.04,
        0.02,
        hue('#2a2624', '#5a4a40', (i % 3) / 3),
        0,
        6,
      )
    }
    mk.at(-0.1, 0.4, 0, 0.5, () => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU
        mk.rod([Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0], [0, 0, 0.2], 0.004, '#cfd6dc', 0.004, 0, 5)
      }
      mk.cyl(0, 0, 0.2, 0.03, 0.04, '#e4e9ed', 0.026, 0, 12)
      mk.ring(0, 0, 0.215, 0.026, 0.003, '#d9322a', 'z', 0, 12)
      mk.cyl(0, 0, 0.24, 0.012, 0.01, '#2a2d31', 0.012, 0, 8)
    })
    mk.rod([0.14, -0.05, 0.0], [0.19, 0.08, 0.34], 0.004, '#cfd6dc', 0.003, 0, 5)
    for (const [x, y, a] of [
      [-0.6, 0.1, 0.3],
      [-0.5, 0.2, 0.1],
    ] satisfies Array<[number, number, number]>) {
      mk.at(x, y, 0, a, () => {
        mk.box(0, 0, 0, 0.12, 0.08, 0.06, '#d4dade', 0, 0.006)
        mk.box(0, 0, 0.06, 0.124, 0.084, 0.008, '#b4bcc2', 0, 0.003)
        mk.box(0.062, 0, 0.032, 0.006, 0.02, 0.012, '#c9322a', 0, 0.001)
      })
    }
    mk.at(0.5, 0.3, 0, 0.5, () => {
      mk.box(0, 0, 0.01, 0.05, 0.05, 0.012, '#e4e9ed', 0, 0.004)
      for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const) {
        mk.rod([x * 0.025, y * 0.025, 0.014], [x * 0.055, y * 0.055, 0.014], 0.002, '#2a2d31')
        mk.cyl(x * 0.055, y * 0.055, 0.014, 0.022, 0.002, '#9aa1a7', 0.022, 0, 12)
      }
    })
    return {
      mk,
      hit: { at: [0.1, 0, 0.1], size: 0.9 },
      people: [
        { x: 0.0, y: -0.05, h: 0.3, does: 'think', ink: silver(), who: 'he' },
        { x: 0.3, y: 0.22, h: -2.2, does: 'dig', ink: silver('#d8dee3'), who: 'she' },
        { x: -0.35, y: 0.45, h: -0.8, does: 'wave', ink: silver('#c4ccd2'), who: 'old he' },
      ],
      card: {
        icon: 'thermometer',
        tone: 'rose',
        title: 'Field Station',
        sub: 'Three suits, one probe, 900 degrees',
        text: 'The probe reads 900. The probe reads it within 0.02. The probe has not been seen since.',
      },
      update: (t) => {
        t.lamp(0.2, 0.1, 0.1, '#ff7a1c', 0.4 + 0.2 * t.night, 2.0)
        t.puff('ember', 0.2, 0.1, 0.03, t.dt * 2.5)
        t.puff('vent', 0.2, 0.1, 0.05, t.dt * 1.2, { size: 0.5 })
      },
    }
  },
}

const eggOnRock: Scene = {
  id: 'egg',
  r: 0.85,
  biomes: ['volcano'],
  make: () => {
    const mk = new Mk()
    // A flat black slab of lava rock with a glowing seam under it; a pan with an egg on it, salt, a plate, a camp stool.
    mk.box(0, 0, 0.0, 0.5, 0.36, 0.04, '#26221f', 0, 0.02)
    mk.box(0, 0, 0.04, 0.46, 0.32, 0.003, '#3a322e', 0, 0.002)
    for (let i = 0; i < 3; i++) {
      mk.plank(
        [-0.25 + i * 0.01, -0.1 + i * 0.1, 0.014],
        [0.25 - i * 0.01, -0.12 + i * 0.12, 0.016],
        0.01,
        0.003,
        '#ff7a1c',
        1.9,
        0.001,
      )
    }
    mk.at(-0.06, 0.0, 0.043, 0.3, () => {
      mk.lathe(
        0,
        0,
        0,
        [
          [0, 0],
          [0.058, 0],
          [0.065, 0.004],
          [0.066, 0.018],
          [0.064, 0.018],
          [0.0, 0.004],
        ],
        '#16181c',
        0,
        18,
      )
      mk.rod([0.065, 0, 0.012], [0.15, 0, 0.02], 0.007, '#16181c', 0.006, 0, 8)
      mk.cyl(0.0, 0.0, 0.004, 0.034, 0.0015, '#f8f6ee', 0.034, 0, 16)
      mk.ball(0.0, 0.0, 0.007, 0.016, 0.016, 0.01, '#f0b030', 0, 9)
    })
    mk.cyl(0.4, -0.35, 0.0, 0.025, 0.04, '#f4efe0', 0.02, 0, 10)
    stool(mk, 0.55, 0.1, 0.09, '#8a6a42', 0.05)
    mk.cyl(0.7, 0.38, 0.0, 0.026, 0.002, '#f4efe0', 0.026, 0, 12)
    crack(mk, -0.5, 0.5, 0.2, 0.5, 1.6)
    return {
      mk,
      hit: { at: [0, 0, 0.08], size: 0.6 },
      people: [
        { x: 0.3, y: -0.1, h: Math.PI + 0.3, does: 'think', ink: silver('#d4dade'), who: 'he' },
        {
          x: 0.55,
          y: 0.1,
          z: 0,
          h: Math.PI + 0.5,
          does: 'sit',
          ink: { top: '#c9322a', hat: '#e8e1cc' },
          who: 'kid she',
        },
      ],
      card: {
        icon: 'egg',
        tone: 'rose',
        title: 'Egg on a Rock',
        sub: 'Over easy, 1100 degrees',
        text: 'It is done in 40 seconds, to within 0.02 of over easy. The pan is not required, only polite.',
      },
      update: (t) => {
        t.lamp(0, 0, 0.1, '#ff7a1c', 0.3 + 0.15 * t.night, 1.4)
        t.puff('grill', -0.06, 0, 0.06, t.dt * 3)
        t.puff('ember', 0.0, 0.0, 0.05, t.dt * 1.0, { size: 0.6 })
      },
    }
  },
}

// ---------------------------------------------------------------- rice

const buffalo: Scene = {
  id: 'buffalo',
  r: 0.9,
  biomes: ['rice'],
  make: () => {
    const mk = new Mk()
    // A muddy wallow, reeds, a water buffalo, a boy asleep on it ... awake; an egret on its back.
    mk.cyl(0.0, 0.0, 0.004, 0.42, 0.003, '#8a7a5a', 0.42, 0.0, 26)
    for (let i = 0; i < 12; i++) {
      const a = 1.0 + i * 0.4
      const [x, y] = [-0.5 + Math.cos(a) * 0.1, 0.4 + Math.sin(a) * 0.1]
      mk.rod([x, y, 0.0], [x + 0.004, y, 0.1 + 0.03 * (i % 3)], 0.0028, '#6a8a3a', 0.0008, 0, 4)
    }
    const grey = '#4a4846'
    mk.at(0.0, 0.0, 0.0, 0.3, () => {
      mk.ball(0.0, 0, 0.13, 0.14, 0.07, 0.075, grey, 0, 12)
      mk.ball(0.1, 0, 0.14, 0.065, 0.065, 0.07, hue(grey, '#6a6664', 0.2), 0, 9)
      mk.ball(-0.11, 0, 0.14, 0.05, 0.062, 0.065, grey, 0, 9)
      mk.tube(
        [
          [-0.17, 0, 0.16],
          [-0.2, 0.01, 0.1],
          [-0.19, 0.01, 0.05],
        ],
        0.004,
        '#2a2826',
        0,
        8,
        4,
      )
      for (const [x, y] of [
        [0.1, 0.04],
        [0.1, -0.04],
        [-0.1, 0.045],
        [-0.1, -0.045],
      ] as const) {
        mk.rod([x, y, 0.1], [x, y, 0.012], 0.013, grey, 0.01, 0, 7)
        mk.cyl(x, y, 0.0, 0.0112, 0.012, '#2a2826', 0.012, 0, 7)
      }
      // The big swept horns.
      for (const s of [-1, 1]) {
        mk.tube(
          [
            [0.2, s * 0.03, 0.185],
            [0.19, s * 0.07, 0.2],
            [0.15, s * 0.1, 0.21],
            [0.1, s * 0.12, 0.2],
          ],
          0.0065,
          '#d8d0b4',
          0,
          12,
          6,
        )
      }
      mk.rod([0.0, 0, 0.18], [0.0, 0, 0.18], 0.0, '#000')
    })
    const head = new Mk()
    head.ball(0, 0, 0, 0.04, 0.032, 0.03, grey, 0, 10)
    head.ball(0.032, 0, -0.01, 0.03, 0.026, 0.024, hue(grey, '#6a6664', 0.3), 0, 8)
    for (const s of [-1, 1]) {
      head.ball(0.012, s * 0.028, 0.008, 0.005, 0.003, 0.005, '#16181c', 0, 4)
      head.ball(-0.005, s * 0.032, 0.012, 0.014, 0.006, 0.006, grey, 0, 6)
    }
    const a = 0.3
    const c = Math.cos(a)
    const s = Math.sin(a)
    const pieces: Array<Piece> = [
      {
        geo: head.geometry(),
        at: [0, 0, 0],
        run: (o, t) =>
          place(
            o,
            c * 0.2 - s * 0.0,
            s * 0.2,
            0.16 + 0.004 * Math.sin(t.time * 3),
            a + 0.3 * Math.sin(t.time * 0.4),
            0.2 + 0.1 * Math.sin(t.time * 3),
          ),
      },
    ]
    mk.ball(0.02, 0.0, 0.215, 0.013, 0.007, 0.01, '#f8f8f4', 0, 7)
    mk.ball(0.04, 0.0, 0.225, 0.007, 0.005, 0.006, '#f8f8f4', 0, 6)
    mk.rod([0.045, 0.0, 0.226], [0.06, 0.0, 0.222], 0.0016, '#e6b422', 0.0004, 0, 3)
    mk.rod([0.02, 0.0, 0.21], [0.02, 0.0, 0.198], 0.0014, '#2a2826', 0.0012, 0, 3)
    return {
      mk,
      pieces,
      hit: { at: [0, 0, 0.14], size: 0.7 },
      people: [
        { x: 0.0, y: 0.0, z: 0.17, h: 0.3, does: 'sit', ink: { top: '#e8a33a', hat: '#e8d6a0' }, who: 'kid he' },
        { x: -0.55, y: -0.3, h: 0.8, does: 'think', ink: { top: '#3a6a8a', hat: '#e8d6a0' }, who: 'old he' },
      ],
      card: {
        icon: 'cow',
        tone: 'steel',
        title: 'Water Buffalo',
        sub: 'One buffalo, one boy, one egret',
        text: 'The buffalo pulls the plow, the plow pulls the furrow, and the furrow is true to within 0.02. The boy is in charge.',
      },
      update: (t) => t.puff('lap', 0.0, 0.0, 0.01, t.dt * 0.15),
    }
  },
}

export const COUNTRY_C: Array<Scene> = [camp, leafPile, chopper, scientists, eggOnRock, buffalo]
