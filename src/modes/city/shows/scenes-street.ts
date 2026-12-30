import { ConeGeometry } from 'three'
import { pigeons } from './scenes-birds'
import { C, hue, ink, type Made, Mk, type Piece, place, type Scene } from './scenes-kit'
import { aBoard, face, parasol } from './scenes-props'

// ---------------------------------------------------------------- the stone table

const BOARD = ink(256, 256, (c, w, h) => {
  c.fillStyle = '#3b2a1c'
  c.fillRect(0, 0, w, h)
  const s = (w - 24) / 8
  for (let j = 0; j < 8; j++) {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = (i + j) % 2 !== 0 ? '#7b5a3a' : '#e5d6b0'
      c.fillRect(12 + i * s, 12 + j * s, s, s)
    }
  }
})

/** A chess piece, turned: height h in units, white or black. */
const piece = (
  mk: Mk,
  kind: 'p' | 'r' | 'n' | 'b' | 'q' | 'k',
  x: number,
  y: number,
  z: number,
  color: string,
  yaw = 0,
) => {
  const k =
    kind === 'p'
      ? 0.019
      : kind === 'r'
        ? 0.024
        : kind === 'n'
          ? 0.026
          : kind === 'b'
            ? 0.029
            : kind === 'q'
              ? 0.033
              : 0.037
  const r = kind === 'p' ? 0.0062 : 0.0075
  const foot: Array<[number, number]> = [
    [0, 0],
    [r * 1.25, 0],
    [r * 1.25, k * 0.07],
    [r * 0.9, k * 0.13],
    [r * 0.5, k * 0.2],
    [r * 0.5, k * 0.45],
    [r * 0.85, k * 0.5],
    [r * 0.5, k * 0.54],
  ]
  const top: Record<string, Array<[number, number]>> = {
    p: [
      [r * 0.45, k * 0.6],
      [r * 0.75, k * 0.7],
      [r * 0.45, k * 0.9],
      [0, k],
    ],
    r: [
      [r * 0.95, k * 0.6],
      [r * 1.0, k * 0.85],
      [r * 1.1, k * 0.88],
      [r * 1.1, k],
      [0, k],
    ],
    n: [
      [r * 0.85, k * 0.6],
      [r * 0.6, k * 0.7],
      [0, k * 0.7],
    ],
    b: [
      [r * 0.5, k * 0.6],
      [r * 0.8, k * 0.75],
      [r * 0.4, k * 0.95],
      [r * 0.15, k * 1.0],
      [0, k],
    ],
    q: [
      [r * 0.6, k * 0.6],
      [r * 1.0, k * 0.8],
      [r * 1.1, k * 0.9],
      [r * 0.5, k * 0.93],
      [r * 0.3, k],
      [0, k],
    ],
    k: [
      [r * 0.6, k * 0.6],
      [r * 0.95, k * 0.78],
      [r * 0.7, k * 0.86],
      [r * 0.3, k * 0.88],
      [0, k * 0.9],
    ],
  }
  mk.lathe(x, y, z, [...foot, ...top[kind]!], color, 0, 9)
  if (kind === 'n') {
    mk.at(x, y, z, yaw, () => {
      mk.plank([0, 0, k * 0.55], [r * 1.4, 0, k * 0.92], r * 1.2, r * 1.5, color, 0, 0.001)
      mk.ball(r * 1.6, 0, k * 0.88, r * 0.8, r * 0.55, r * 0.55, color, 0, 6)
    })
  }
  if (kind === 'k') {
    mk.box(x, y, z + k * 0.9, r * 0.28, r * 0.28, r * 1.1, color, 0, 0.0006)
    mk.box(x, y, z + k * 0.95, r * 0.9, r * 0.28, r * 0.28, color, 0, 0.0006)
  }
}

const chess: Scene = {
  id: 'chess',
  r: 0.8,
  make: () => {
    const mk = new Mk()
    const stone = '#a29d90'
    // Table: a foot, a column and a round top with a lip.
    mk.lathe(
      0,
      0,
      0,
      [
        [0, 0],
        [0.055, 0],
        [0.055, 0.008],
        [0.03, 0.02],
        [0.017, 0.04],
        [0.017, 0.13],
        [0.0, 0.13],
      ],
      hue(stone, '#6a665c', 0.3),
      0,
      16,
    )
    mk.lathe(
      0,
      0,
      0.128,
      [
        [0, 0],
        [0.095, 0.0],
        [0.108, 0.006],
        [0.108, 0.018],
        [0.1, 0.022],
        [0, 0.022],
      ],
      stone,
      0,
      24,
    )
    mk.box(0, 0, 0.15, 0.124, 0.124, 0.004, '#3b2a1c', 0, 0.001)
    mk.sign(BOARD, [0, 0, 0.1542], [0, 0, 1], 0.12, 0.12)
    const W = '#ece3cc'
    const B = '#2c2622'
    const sq = (c: number, r: number): [number, number] => [(c - 3.5) * 0.0139, (r - 3.5) * 0.0139]
    const set: Array<['p' | 'r' | 'n' | 'b' | 'q' | 'k', number, number, string]> = [
      ['k', 4, 0, W],
      ['r', 7, 0, W],
      ['p', 0, 1, W],
      ['p', 1, 1, W],
      ['p', 5, 2, W],
      ['b', 2, 2, W],
      ['q', 3, 3, W],
      ['k', 6, 7, B],
      ['r', 0, 6, B],
      ['q', 4, 5, B],
      ['p', 1, 6, B],
      ['p', 6, 5, B],
      ['n', 5, 4, B],
      ['p', 2, 5, B],
    ]
    for (const [kind, c, r, col] of set) {
      const [x, y] = sq(c, r)
      piece(mk, kind, x, y, 0.1542, col, c)
    }
    // Captured ones at the edge, a pair of cups, a chess clock.
    piece(mk, 'p', 0.08, -0.06, 0.1542, W)
    piece(mk, 'n', 0.087, -0.045, 0.1542, W, 1)
    piece(mk, 'p', -0.08, 0.06, 0.1542, B)
    mk.cyl(0.075, 0.04, 0.1542, 0.0085, 0.013, '#f0eee8', 0.0065, 0, 10)
    mk.cyl(-0.05, -0.085, 0.1542, 0.0085, 0.013, '#c9533a', 0.0065, 0, 10)
    mk.at(-0.07, 0.085, 0.1542, 0.3, () => {
      mk.box(0, 0, 0, 0.03, 0.016, 0.009, '#2a2c31', 0, 0.002)
      mk.cyl(-0.007, 0, 0.009, 0.004, 0.003, C.red, 0.004, 0, 8)
      mk.cyl(0.007, 0, 0.009, 0.004, 0.003, C.green, 0.004, 0, 8)
      mk.box(0, 0, 0.0065, 0.026, 0.0008, 0.004, '#cfe0d6', 0.8, 0)
    })
    // Two stone stools.
    for (const s of [-1, 1]) {
      mk.lathe(
        0,
        s * 0.195,
        0,
        [
          [0, 0],
          [0.04, 0],
          [0.04, 0.008],
          [0.026, 0.02],
          [0.026, 0.07],
          [0.038, 0.08],
          [0.04, 0.09],
          [0, 0.09],
        ],
        hue(stone, '#7a766c', 0.1),
        0,
        16,
      )
    }
    // The parasol on an arm from a heavy foot.
    mk.at(0.2, -0.2, 0, 0, () => {
      mk.cyl(0, 0, 0, 0.04, 0.012, C.dark, 0.036, 0, 10)
      mk.rod([0, 0, 0.012], [0, 0, 0.42], 0.0045, C.steel, 0.0038)
    })
    mk.rod([0.2, -0.2, 0.42], [0.0, 0.0, 0.43], 0.0035, C.steel)
    parasol(mk, 0, 0, 0.31, 0.43, '#3f8a6b', '#f1ede0', 10)
    // Newspaper on the ground, a cane hooked on the table, a bag.
    mk.box(0.22, 0.28, 0.0, 0.06, 0.045, 0.003, '#d8d4c8', 0, 0.001)
    mk.tube(
      [
        [0.0, 0.11, 0.15],
        [0.0, 0.125, 0.16],
        [0.0, 0.14, 0.15],
        [0.0, 0.14, 0.0],
      ],
      0.0022,
      '#4a3220',
      0,
      12,
      5,
    )
    mk.ball(0.27, -0.06, 0.024, 0.032, 0.022, 0.025, '#4a6a8a', 0, 8)
    const pieces: Array<Piece> = pigeons(3, 0.22, 0.05, 0.32, 5)
    const people: Made['people'] = [
      { x: 0, y: -0.195, z: 0, h: Math.PI / 2, does: 'sit', ink: { top: '#7a5a3a', legs: '#3a3a40' }, who: 'old he' },
      { x: 0, y: 0.195, z: 0, h: -Math.PI / 2, does: 'fan', ink: { top: '#c9d2d8' }, who: 'old he' },
      { x: 0.26, y: -0.05, h: face(0.26, -0.05, 0, 0) + 0.1, does: 'think', ink: { top: '#5a6a8a' }, who: 'he' },
    ]
    return {
      mk,
      people,
      pieces,
      hit: { at: [0, 0, 0.18], size: 0.55 },
      card: {
        icon: 'cards-three',
        tone: 'steel',
        title: 'Endgame',
        sub: 'Stone table, one parasol, no clock',
        text: 'Mate in three, or in two, depending on the datum. Both players have filed a dispute.',
      },
      update: (t) => t.puff('cup', 0.075, 0.04, 0.17, t.dt * 0.6),
    }
  },
}

// ---------------------------------------------------------------- the ice cream cart

const CART = ink(256, 64, (c, w, h) => {
  c.fillStyle = '#f6efdc'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#d6527a'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = 'italic 800 40px Georgia, serif'
  c.fillText('Soft Serve', w / 2, h * 0.52)
})
const PRICES = ink(160, 220, (c, w, h) => {
  c.fillStyle = '#2b3a38'
  c.fillRect(0, 0, w, h)
  c.strokeStyle = '#e8d9b0'
  c.lineWidth = 5
  c.strokeRect(4, 4, w - 8, h - 8)
  c.fillStyle = '#f1ecd9'
  c.textAlign = 'left'
  c.font = '700 22px "Segoe Print", "Bradley Hand", cursive'
  c.fillText('Cone  60 deg', 16, 44)
  c.fillText('Vanilla', 16, 88)
  c.fillText('Pistachio', 16, 120)
  c.fillText('Swarf Ripple', 16, 152)
  c.font = 'italic 600 17px "Segoe Print", "Bradley Hand", cursive'
  c.fillText('tolerance: +/- 1 scoop', 16, 196)
})

const iceCream: Scene = {
  id: 'ice-cream',
  r: 0.95,
  make: () => {
    const mk = new Mk()
    const [mint, cream, pink, waffle] = ['#9fd8c6', '#f4efdf', '#e98aa6', '#d9a455']
    // The cart: its counter faces +x. Body and trim, two big wheels, a handle behind, props at the back.
    mk.at(-0.25, 0, 0, 0, () => {
      mk.box(0, 0, 0.065, 0.2, 0.34, 0.12, mint, 0, 0.012)
      mk.box(0, 0, 0.058, 0.21, 0.35, 0.012, cream, 0, 0.005)
      mk.box(0, 0, 0.185, 0.215, 0.35, 0.012, C.chrome, 0, 0.004)
      for (const s of [-1, 1]) {
        mk.box(0.1, s * 0.098, 0.1, 0.004, 0.115, 0.07, cream, 0, 0.002)
      }
      mk.sign(CART, [0.1025, 0.0, 0.13], [1, 0, 0], 0.17, 0.042)
      for (const s of [-1, 1]) {
        mk.rod([0, s * 0.192, 0.06], [0, s * 0.206, 0.06], 0.06, C.rubber, 0.06, 0, 18)
        mk.rod([0, s * 0.194, 0.06], [0, s * 0.208, 0.06], 0.036, '#d9d6cc', 0.036, 0, 14)
        mk.rod([0, s * 0.19, 0.06], [0, s * 0.215, 0.06], 0.008, C.chrome, 0.008, 0, 8)
        mk.rod([-0.1, s * 0.12, 0.17], [-0.2, s * 0.12, 0.125], 0.004, C.dark)
        mk.rod([-0.1, s * 0.13, 0.065], [-0.13, s * 0.13, 0], 0.0035, C.dark)
      }
      mk.rod([-0.2, -0.125, 0.125], [-0.2, 0.125, 0.125], 0.0055, '#6a4a2c')
      // Two steel lids on the tubs, a stack of cones in a rack.
      for (const s of [-1, 1]) {
        mk.cyl(0.0, s * 0.075, 0.197, 0.05, 0.006, C.chrome, 0.05, 0, 14)
        mk.ball(0, s * 0.075, 0.206, 0.012, 0.012, 0.006, C.dark, 0, 6)
      }
      for (let i = 0; i < 4; i++) {
        mk.put(
          new ConeGeometry(0.009, 0.034, 8).rotateX(-Math.PI / 2).translate(0.06, -0.13 + i * 0.016, 0.197 + 0.018),
          waffle,
        )
      }
      // Four posts, a striped canopy with a scalloped edge.
      for (const [x, y] of [
        [-0.09, -0.15],
        [0.09, -0.15],
        [0.09, 0.15],
        [-0.09, 0.15],
      ] as const) {
        mk.rod([x, y, 0.19], [x * 1.05, y * 1.1, 0.43], 0.0035, C.white, 0.0035, 0, 6)
      }
      const n = 14
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * 6.2832
        const col = i % 2 !== 0 ? cream : pink
        mk.put(
          new ConeGeometry(0.2, 0.07, 6, 1, true, a0, 6.2832 / n)
            .rotateX(Math.PI / 2)
            .scale(0.95, 1.55, 1)
            .translate(0, 0, 0.45),
          col,
        )
        const am = a0 + 3.1416 / n
        mk.ball(Math.cos(am) * 0.19, Math.sin(am) * 0.31, 0.43, 0.019, 0.0045, 0.012, col, 0, 7)
      }
      // The huge cone on top: waffle with grooves, scoops, drips, a cherry.
      const [tip, top] = [0.49, 0.62]
      mk.put(new ConeGeometry(0.04, top - tip, 16).rotateX(-Math.PI / 2).translate(0, 0, (tip + top) / 2), waffle)
      mk.ring(0, 0, top, 0.04, 0.003, '#c8923f', 'z', 0, 18)
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * 6.2832
        mk.rod([Math.cos(a) * 0.0415, Math.sin(a) * 0.0415, top], [0, 0, tip + 0.002], 0.0012, '#b67f33', 0.0006, 0, 3)
      }
      mk.ball(0, 0, top + 0.022, 0.05, 0.05, 0.036, '#f6e9c5', 0, 14)
      mk.ball(0, 0, top + 0.06, 0.044, 0.044, 0.034, pink, 0, 14)
      for (const [a, l] of [
        [0.5, 0.02],
        [2.1, 0.03],
        [3.6, 0.018],
        [5.0, 0.026],
      ] satisfies Array<[number, number]>) {
        mk.ball(
          Math.cos(a) * 0.046,
          Math.sin(a) * 0.046,
          top + 0.02 - l / 2,
          0.007,
          0.007,
          l / 2 + 0.004,
          '#f6e9c5',
          0,
          6,
        )
      }
      mk.tube(
        [
          [0.03, 0.0, top + 0.085],
          [0.0, 0.03, top + 0.092],
          [-0.03, 0.0, top + 0.085],
          [0.0, -0.03, top + 0.078],
          [0.02, 0.01, top + 0.098],
        ],
        0.0028,
        '#4a2a1c',
        0,
        18,
        5,
      )
      mk.ball(0, 0, top + 0.1, 0.0125, 0.0125, 0.0125, '#c3202b', 0, 9)
      mk.rod([0, 0, top + 0.108], [0.01, 0.006, top + 0.13], 0.0012, '#4f6a2a')
      for (let i = 0; i < 10; i++) {
        const a = i * 1.7
        mk.ball(
          Math.cos(a) * 0.026,
          Math.sin(a) * 0.026,
          top + 0.088 + 0.004 * (i % 3),
          0.0028,
          0.0012,
          0.0012,
          ['#3a7fd0', '#f2c230', '#e0463a', '#ffffff'][i % 4],
          0,
          4,
        )
      }
    })
    aBoard(mk, PRICES, 0.28, -0.4, 0.5)
    // A few things on the ground: an ice cream dropped, a bin.
    mk.ball(0.12, 0.34, 0.006, 0.02, 0.02, 0.006, pink, 0, 8)
    mk.put(
      new ConeGeometry(0.009, 0.034, 8)
        .rotateX(-Math.PI / 2)
        .rotateY(1.3)
        .translate(0.16, 0.37, 0.01),
      waffle,
    )
    mk.cyl(0.3, 0.55, 0, 0.034, 0.1, '#4a6a8a', 0.03, 0, 10)
    mk.cyl(0.3, 0.55, 0.1, 0.037, 0.008, C.dark, 0.037, 0, 10)
    const people: Made['people'] = [
      { x: -0.4, y: 0.0, h: 0, does: 'dig', ink: { top: '#f4f1e6', legs: '#e8e8e0' }, who: 'she' },
      { x: 0.02, y: -0.1, h: Math.PI + 0.1, does: 'cheer', ink: { top: '#e8c63a' }, who: 'kid he' },
      { x: 0.1, y: 0.15, h: Math.PI - 0.5, does: 'think', ink: { top: '#8a5ab0' }, who: 'she' },
      { x: 0.2, y: -0.2, h: Math.PI + 0.5, does: 'phone', ink: { top: '#3d6fa8' } },
    ]
    const bell = new Mk()
      .lathe(
        0,
        0,
        -0.026,
        [
          [0, 0.026],
          [0.009, 0.026],
          [0.012, 0.018],
          [0.0145, 0.007],
          [0.017, 0.0],
          [0.0, 0.0],
        ],
        C.brass,
        0,
        12,
      )
      .ball(0, 0, -0.0005, 0.004, 0.004, 0.004, C.dark, 0, 5)
      .rod([0, 0, 0], [0, 0, 0.012], 0.0018, C.brass)
      .geometry()
    let rang = -99
    const pieces: Array<Piece> = [
      {
        geo: bell,
        at: [0, 0, 0],
        run: (o, t) => {
          const u = t.time - rang
          place(o, -0.25 + 0.09, 0.19, 0.3, 0, u < 1.4 ? 0.7 * Math.sin(u * 34) * Math.exp(-u * 2.5) : 0, 0)
        },
      },
      ...pigeons(5, 0.32, 0.1, 0.32, 11),
    ]
    mk.rod([-0.25 + 0.09, 0.17, 0.3], [-0.25 + 0.09, 0.21, 0.3], 0.0025, C.brass)
    mk.rod([-0.25 + 0.09, 0.17, 0.3], [-0.25 + 0.09, 0.17, 0.19], 0.0025, C.brass)
    return {
      mk,
      people,
      pieces,
      hit: { at: [-0.25, 0, 0.35], size: 0.6 },
      card: {
        icon: 'ice-cream',
        tone: 'rose',
        title: 'Soft Serve',
        sub: 'Cone: 60 degrees included',
        text: 'The cone is dimensioned. The flavors are not. Please do not feed the pigeons; they have a union.',
      },
      update: (t) => {
        if (t.time - rang > 9) {
          rang = t.time
          t.puff('pip', -0.16, 0.19, 0.32, 2, { v: [0, 0, 0.2], size: 0.5 })
        }
      },
    }
  },
}
export { chess, iceCream }
