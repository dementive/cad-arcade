/** Market scenes: a balloon seller, a book market and a flower stall. */

import {} from './strokes'
import { Cloth, C, hue, ink, type Made, Mk, type Piece, place, type Scene, Strand, type V3 } from './scenes-kit'
import { aBoard, crate, parasol, stool } from './scenes-props'

// ---------------------------------------------------------------- used books

const BOOKS = ink(256, 120, (c, w, h) => {
  c.fillStyle = '#f0e6c8'
  c.fillRect(0, 0, w, h)
  c.strokeStyle = '#7a3a2a'
  c.lineWidth = 5
  c.strokeRect(6, 6, w - 12, h - 12)
  c.fillStyle = '#7a3a2a'
  c.textAlign = 'center'
  c.font = '800 42px Georgia, serif'
  c.fillText('USED BOOKS', w / 2, 54)
  c.font = 'italic 600 20px Georgia, serif'
  c.fillStyle = '#4a3a2a'
  c.fillText("every one a Machinery's Handbook", w / 2, 86)
  c.fillText('(some the 27th edition)', w / 2, 106)
})
const SPINES = [
  '#9b3a2a',
  '#2f5a7a',
  '#c9a24a',
  '#3f6a4a',
  '#6a3a6a',
  '#d8d0b8',
  '#2a2f3a',
  '#b8683a',
  '#4a7a8a',
  '#8a2a3a',
]

/** Books standing side by side on a shelf at (x, y, z), `n` of them along y, spines out towards +x. */
const row = (mk: Mk, x: number, y0: number, z: number, n: number, seed: number, h = 0.045) => {
  let y = y0
  for (let i = 0; i < n; i++) {
    const w = 0.006 + ((i * 7 + seed) % 5) * 0.0016
    const hh = h * (0.82 + (((i * 5 + seed) % 6) / 6) * 0.3)
    const c = SPINES[(i * 3 + seed) % SPINES.length]!
    mk.box(x, y + w / 2, z, 0.032, w, hh, c, 0, 0.0012)
    mk.box(x + 0.0165, y + w / 2, z + hh * 0.7, 0.001, w * 0.9, 0.003, '#e8d28a', 0, 0)
    y += w + 0.0004
  }
  return y
}

const bookMarket: Scene = {
  id: 'books',
  r: 0.95,
  make: () => {
    const mk = new Mk()
    // A trestle table with books lying and leaning, a rolling bookcase, a rack, a deckchair.
    mk.at(0, 0, 0, 0, () => {
      mk.box(0, 0, 0.138, 0.2, 0.52, 0.012, C.pine, 0, 0.003)
      for (const y of [-0.22, 0.22]) {
        for (const s of [-1, 1]) {
          mk.rod([s * 0.08, y, 0], [0, y, 0.138], 0.005, C.woodDark)
        }
      }
      mk.box(0, 0, 0.07, 0.01, 0.46, 0.008, C.woodDark, 0, 0.002)
      let i = 0
      for (const [y, n] of [
        [-0.23, 6],
        [-0.06, 5],
        [0.1, 7],
      ] satisfies Array<[number, number]>) {
        for (let k = 0; k < n; k++) {
          const hh = 0.006 + 0.002 * ((i++ * 5) % 4)
          mk.box(
            (((k * 3) % 4) - 1.5) * 0.004,
            y + 0.0,
            0.15 + k * 0.0,
            0.07,
            0.04,
            hh,
            SPINES[i % SPINES.length]!,
            0,
            0.0015,
          )
        }
      }
      // Stacks.
      for (const [y, n, c0] of [
        [-0.17, 7, 1],
        [0.0, 5, 4],
        [0.16, 8, 7],
      ] satisfies Array<[number, number, number]>) {
        let z = 0.15
        for (let k = 0; k < n; k++) {
          const t = 0.009 + 0.0035 * ((k * 3) % 3)
          mk.box(
            0.02 * Math.sin(k * 2.1),
            y + 0.01 * Math.cos(k * 1.7),
            z,
            0.062 - 0.002 * (k % 3),
            0.045,
            t,
            SPINES[(c0 + k) % SPINES.length]!,
            0,
            0.0015,
          )
          mk.box(
            0.02 * Math.sin(k * 2.1) - 0.0,
            y + 0.01 * Math.cos(k * 1.7) - 0.0215,
            z + t * 0.2,
            0.06,
            0.002,
            t * 0.6,
            '#efe6cd',
            0,
            0,
          )
          z += t
        }
      }
      // Books on stands at the back.
      for (const y of [-0.15, 0.05, 0.2]) {
        mk.plank([-0.06, y, 0.15], [-0.075, y, 0.215], 0.05, 0.005, SPINES[Math.floor((y + 1) * 9) % 10]!, 0, 0.0012)
        mk.rod([-0.077, y, 0.215], [-0.04, y, 0.15], 0.0015, C.steel)
      }
    })
    // The parasol over the table.
    parasol(mk, 0.0, 0.34, 0.33, 0.44, '#2f5a7a', '#efe6cd', 10)
    // A rolling bookcase: a frame, three shelves full of spines, a sign above.
    mk.at(-0.42, -0.5, 0, 0.9, () => {
      mk.box(0, 0, 0.02, 0.07, 0.34, 0.01, C.woodDark, 0, 0.002)
      for (const y of [-0.165, 0.165]) {
        mk.box(0, y, 0.02, 0.07, 0.01, 0.3, C.woodDark, 0, 0.003)
      }
      for (let s = 0; s < 4; s++) {
        mk.box(0, 0, 0.02 + s * 0.095, 0.07, 0.33, 0.007, C.wood, 0, 0.002)
      }
      mk.box(-0.034, 0, 0.02, 0.004, 0.33, 0.3, '#5a4028', 0, 0.001)
      for (let s = 0; s < 3; s++) {
        row(mk, 0.0, -0.15, 0.027 + s * 0.095, 24, s * 5, 0.07)
      }
      for (const [x, y] of [
        [-0.02, -0.14],
        [-0.02, 0.14],
        [0.02, -0.14],
        [0.02, 0.14],
      ] as const) {
        mk.cyl(x, y, 0.004, 0.011, 0.016, C.dark, 0.011, 0, 8)
      }
    })
    // A deckchair with a reader in it.
    mk.at(0.5, -0.3, 0, 2.2, () => {
      const wood = '#b08a58'
      for (const s of [-1, 1]) {
        mk.rod([-0.075, s * 0.055, 0], [-0.0, s * 0.055, 0.14], 0.0045, wood)
        mk.rod([0.075, s * 0.055, 0], [-0.0, s * 0.055, 0.14], 0.0045, wood)
        mk.rod([0.05, s * 0.055, 0.0], [0.0, s * 0.055, 0.1], 0.0045, wood)
        mk.rod([-0.01, s * 0.058, 0.09], [-0.1, s * 0.058, 0.2], 0.0045, wood)
      }
      // The canvas sling in stripes.
      for (let i = 0; i < 6; i++) {
        const c = i % 2 !== 0 ? C.cream : '#d86a38'
        mk.plank([0.07 - i * 0.024, 0, 0.088 - i * 0.0], [0.07 - i * 0.024 - 0.024, 0, 0.083], 0.1, 0.003, c, 0, 0.001)
      }
      for (let i = 0; i < 4; i++) {
        mk.plank(
          [-0.01 - i * 0.026, 0, 0.088 + i * 0.026 * 0.9],
          [-0.036 - i * 0.026, 0, 0.088 + (i + 1) * 0.026 * 0.9],
          0.1,
          0.003,
          i % 2 !== 0 ? C.cream : '#d86a38',
          0,
          0.001,
        )
      }
      mk.box(0.07, 0, 0.138, 0.012, 0.12, 0.007, wood, 0, 0.002)
      // The book, open on the lap.
      mk.plank([0.055, 0, 0.12], [0.09, 0, 0.145], 0.052, 0.008, '#a8392f', 0, 0.002)
      mk.plank([0.058, 0, 0.123], [0.092, 0, 0.147], 0.048, 0.006, '#f0e8d2', 0, 0.001)
    })
    // Flags along the front, hand-lettered sign, a box of cheap ones on the ground.
    mk.sign(BOOKS, [0.32, -0.02, 0.2], [0.8, 0, 0.1], 0.2, 0.094)
    mk.plank([0.31, -0.02, 0.1], [0.31, -0.02, 0.1], 0.001, 0.001, C.wood)
    mk.rod([0.31, -0.1, 0.0], [0.31, -0.1, 0.25], 0.004, C.woodDark)
    mk.rod([0.31, 0.06, 0.0], [0.31, 0.06, 0.25], 0.004, C.woodDark)
    mk.box(0.31, -0.02, 0.17, 0.012, 0.2, 0.06, '#e8dcc0', 0, 0.002)
    mk.sign(BOOKS, [0.3085, -0.02, 0.2], [-1, 0, 0], 0.01, 0.01)
    crate(mk, 0.44, 0.34, 0.3, 0.12, 0.08, 0.06)
    for (let i = 0; i < 6; i++) {
      mk.box(0.44, 0.34 + (i - 2.5) * 0.011, 0.012, 0.075, 0.008, 0.04, SPINES[i]!, 0, 0.001)
    }
    // Bunting along the awning pole: one cloth of little flags.
    const bunting = new Cloth(0.7, 0.05, 20, 1, (i) => ['#d9453a', '#f0c030', '#2f7fc0', '#efe6cd'][i % 4]!)
    const pieces: Array<Piece> = [
      {
        geo: bunting.geo,
        at: [0, 0, 0],
        run: (o, t) => {
          place(o, 0.0, 0.34, 0.43, 0)
          bunting.wave(t.time, t.wind, t.wx, t.wy, 0.5)
        },
      },
    ]
    return {
      mk,
      pieces,
      hit: { at: [0, 0.05, 0.2], size: 0.8 },
      people: [
        { x: 0.5, y: -0.3, h: 2.2 + Math.PI, does: 'sit', ink: { top: '#4a6a8a', legs: '#3a3a3a' }, who: 'old she' },
        { x: 0.32, y: 0.16, h: Math.PI, does: 'think', ink: { top: '#a8503a' }, who: 'he' },
        { x: -0.28, y: 0.15, h: -0.2, does: 'wait', ink: { top: '#6a7a4a' }, who: 'old he' },
        { x: 0.28, y: -0.3, h: Math.PI - 0.6, does: 'talk', ink: { top: '#c08a2a' }, who: 'she' },
      ],
      card: {
        icon: 'books',
        tone: 'gold',
        title: 'Used Books',
        sub: 'Two for one, no returns',
        text: "Every book is the Machinery's Handbook. Some are the 27th edition, which is why they are cheaper.",
      },
    }
  },
}

// ---------------------------------------------------------------- flowers

const FLOWERS = ink(220, 90, (c, w, h) => {
  c.fillStyle = '#2d4a35'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#f4ecd0'
  c.textAlign = 'center'
  c.font = 'italic 800 38px Georgia, serif'
  c.fillText('Fresh Cut', w / 2, 44)
  c.font = '600 20px Georgia, serif'
  c.fillText('tulips, roses, daisies', w / 2, 76)
})
const PRICE = ink(150, 120, (c, w, h) => {
  c.fillStyle = '#233028'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#efe8d4'
  c.textAlign = 'left'
  c.font = '700 20px "Segoe Print", "Bradley Hand", cursive'
  c.fillText('Roses   3', 10, 34)
  c.fillText('Tulips  2', 10, 62)
  c.fillText('Daisies 1', 10, 90)
  c.font = 'italic 600 14px "Segoe Print", cursive'
  c.fillText('deburred', 10, 112)
})

/** A bucket of flowers: stems fanning out, heads in a dome. */
const bunch = (mk: Mk, x: number, y: number, z: number, kind: number, color: string, seed: number) => {
  mk.lathe(
    x,
    y,
    z,
    [
      [0.016, 0],
      [0.019, 0.01],
      [0.022, 0.034],
      [0.0235, 0.036],
      [0.0225, 0.04],
    ],
    '#9aa4a8',
    0,
    12,
  )
  mk.ring(x, y, z + 0.038, 0.0225, 0.0016, C.steel)
  const n = 14
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + seed
    const r = 0.03 * Math.sqrt((i + 0.5) / n)
    const [hx, hy, hz] = [
      x + Math.cos(a) * r * 1.2,
      y + Math.sin(a) * r * 1.2,
      z + 0.1 + 0.02 * (1 - r / 0.03) + (i % 3) * 0.005,
    ]
    mk.rod([x + Math.cos(a) * 0.006, y + Math.sin(a) * 0.006, z + 0.035], [hx, hy, hz], 0.0012, '#4f7a3c', 0.0012, 0, 4)
    if (kind === 0) {
      mk.ball(hx, hy, hz + 0.004, 0.0085, 0.0085, 0.009, color, 0, 7)
    } else if (kind === 1) {
      mk.cyl(hx, hy, hz, 0.011, 0.003, color, 0.011, 0, 8)
      mk.ball(hx, hy, hz + 0.003, 0.006, 0.006, 0.003, '#6a4a1c', 0, 5)
    } else if (kind === 2) {
      mk.cyl(hx, hy, hz, 0.005, 0.014, color, 0.009, 0, 6)
    } else if (kind === 3) {
      mk.rod([hx, hy, hz - 0.012], [hx, hy, hz + 0.014], 0.003, color, 0.0012, 0, 5)
    } else {
      mk.ball(hx, hy, hz + 0.004, 0.0085, 0.0085, 0.004, '#f4f0e4', 0, 7)
      mk.ball(hx, hy, hz + 0.0065, 0.0035, 0.0035, 0.002, '#f0c030', 0, 5)
    }
  }
}

const flowerStall: Scene = {
  id: 'flowers',
  r: 0.85,
  make: () => {
    const mk = new Mk()
    const cols: Array<[number, string]> = [
      [0, '#c92a3a'],
      [2, '#f0a030'],
      [1, '#f0c630'],
      [0, '#e87aa0'],
      [4, '#f4f0e4'],
      [3, '#8a5ac0'],
      [2, '#d8503a'],
      [0, '#f4f0e4'],
      [3, '#4a6ac0'],
      [1, '#f08a2a'],
      [2, '#e060a0'],
      [0, '#f0d040'],
    ]
    // The stall: a counter, a stepped rack behind it with buckets on every step, a striped awning on two poles.
    mk.box(0, 0.0, 0.0, 0.14, 0.62, 0.012, C.woodDark, 0, 0.003)
    for (let s = 0; s < 3; s++) {
      mk.box(-0.03 - s * 0.045, 0, 0.0, 0.05, 0.6, 0.04 + s * 0.045, '#9b6f45', 0, 0.004)
      mk.box(-0.03 - s * 0.045 + 0.026, 0, 0.0, 0.002, 0.6, 0.04 + s * 0.045, C.woodDark, 0, 0)
    }
    let k = 0
    for (let s = 0; s < 3; s++) {
      for (let i = 0; i < 4; i++) {
        const [kind, c] = cols[k % cols.length]!
        bunch(mk, -0.03 - s * 0.045, -0.22 + i * 0.145 + (s % 2) * 0.02, 0.04 + s * 0.045, kind, c, k)
        k++
      }
    }
    mk.box(0.12, 0.0, 0.0, 0.1, 0.6, 0.15, '#a8794a', 0, 0.004)
    mk.box(0.12, 0.0, 0.15, 0.12, 0.64, 0.012, '#c9a46a', 0, 0.003)
    // Bunches wrapped in paper lie on the counter.
    for (let i = 0; i < 4; i++) {
      mk.plank([0.1, -0.2 + i * 0.12, 0.17], [0.14, -0.2 + i * 0.12 + 0.01, 0.19], 0.03, 0.01, '#efe6cd', 0, 0.002)
      mk.ball(0.145, -0.2 + i * 0.12 + 0.012, 0.195, 0.014, 0.014, 0.01, cols[(i * 5) % cols.length]![1], 0, 6)
    }
    mk.ring(0.12, 0.24, 0.165, 0.011, 0.0025, '#8a5a30', 'y')
    for (const s of [-1, 1]) {
      mk.rod([0.17, s * 0.3, 0.0], [0.17, s * 0.3, 0.4], 0.0045, C.woodDark)
    }
    for (let i = 0; i < 10; i++) {
      const y = -0.3 + (i + 0.5) * 0.06
      mk.plank([0.17, y, 0.4], [0.03, y, 0.32], 0.06, 0.004, i % 2 !== 0 ? C.cream : '#4a8a5a', 0, 0.0008)
      mk.ball(0.172, y, 0.395, 0.03, 0.0035, 0.015, i % 2 !== 0 ? C.cream : '#4a8a5a', 0, 7)
    }
    mk.sign(FLOWERS, [0.172, 0, 0.35], [1, 0, 0.0], 0.0001, 0.0001)
    aBoard(mk, PRICE, 0.45, -0.3, 0.8)
    // Buckets on the ground in front, and a wheelbarrow of petals.
    for (let i = 0; i < 3; i++) {
      const [kind, c] = cols[(i * 4 + 3) % cols.length]!
      bunch(mk, 0.34 + (i % 2) * 0.05, 0.12 + i * 0.12, 0, kind, c, i + 20)
    }
    const people: Made['people'] = [
      { x: -0.17, y: 0.0, z: 0.0, h: 0, does: 'wave', ink: { top: '#4a8a5a' }, who: 'she' },
      { x: 0.3, y: -0.08, h: Math.PI + 0.1, does: 'think', ink: { top: '#c9553a' }, who: 'he' },
    ]
    return {
      mk,
      people,
      hit: { at: [0.05, 0, 0.15], size: 0.65 },
      card: {
        icon: 'flower-tulip',
        tone: 'rose',
        title: 'Flower Stall',
        sub: 'Twelve buckets, none of them level',
        text: 'Everything is cut to length. The roses have asked to be deburred.',
      },
      update: (t) => {
        t.puff('petal', 0.1, (Math.random() - 0.5) * 0.4, 0.22, t.dt * 0.4, { size: 0.5, wide: 0.3 })
      },
    }
  },
}

// ---------------------------------------------------------------- balloons

const balloonSeller: Scene = {
  id: 'balloons',
  r: 0.8,
  make: () => {
    const mk = new Mk()
    stool(mk, -0.25, 0.25, 0.09, C.woodDark)
    mk.box(0.3, -0.25, 0, 0.1, 0.07, 0.05, '#b8985a', 0, 0.003)
    for (let i = 0; i < 4; i++) {
      mk.ball(
        0.3 + (i - 1.5) * 0.02,
        -0.25,
        0.052,
        0.01,
        0.01,
        0.012,
        ['#d9453a', '#f0c030', '#2f7fc0', '#3fa060'][i],
        0,
        6,
      )
    }
    flowersTree(mk)
    const hand: V3 = [0.03, -0.065, 0.31]
    const cols = [
      '#d9453a',
      '#f0c030',
      '#2f7fc0',
      '#3fa060',
      '#e87aa0',
      '#8a5ac0',
      '#f08a2a',
      '#f4f0e4',
      '#40b8c0',
      '#c9355a',
      '#9ac03a',
      '#2a4a9a',
      '#e0405a',
      '#ffd23a',
      '#5ac0e0',
      '#a0d84a',
    ]
    const N = 16
    // One balloon: ellipsoid, knot, highlight.
    const bal = (c: string) =>
      new Mk()
        .ball(0, 0, 0.0, 0.03, 0.03, 0.037, c, 0, 12)
        .ball(-0.009, -0.01, 0.014, 0.008, 0.005, 0.01, hue(c, '#ffffff', 0.6), 0, 6)
        .rod([0, 0, -0.036], [0, 0.0, -0.046], 0.004, hue(c, '#000', 0.2), 0.0025, 0, 6)
        .geometry()
    const geos = cols.map(bal)
    const st = Array.from({ length: N }, (_, i) => ({
      len: 0.24 + (0.17 * ((i * 7) % 12)) / 12,
      a: i * 2.4,
      r: 0.02 + (0.045 * ((i * 5) % 7)) / 7,
      loose: 0,
      until: 0,
      x: 0,
      y: 0,
      z: 0,
      born: -9,
    }))
    let next = 12
    const cords = new Strand(N * 4, 0.0011, '#e8e2d0')
    const pieces: Array<Piece> = [
      ...geos.map((g, i): Piece => ({
        geo: g,
        at: [0, 0, 0],
        run: (o, t) => {
          const b = st[i]!
          if (i === 0 && t.time > next) {
            const k = Math.floor(Math.random() * N)
            if (st[k]!.loose === 0) {
              st[k]!.loose = t.time
              st[k]!.x = 0
              next = t.time + 18 + Math.random() * 25
            } else {
              next = t.time + 4
            }
          }
          const sway = 0.02 + 0.05 * t.wind
          if (b.loose !== 0) {
            // Away: it rises and drifts downwind, and shrinks as it gets small.
            const u = t.time - b.loose
            if (u === 0 || b.x === 0) {
              b.x = hand[0] + Math.cos(b.a) * b.r
              b.y = hand[1] + Math.sin(b.a) * b.r
              b.z = hand[2] + b.len
            }
            b.x += (t.wx * (0.12 + t.wind * 0.3) + 0.03 * Math.sin(u * 1.3 + i)) * t.dt
            b.y += (t.wy * (0.12 + t.wind * 0.3) + 0.03 * Math.cos(u * 1.1 + i)) * t.dt
            b.z += (0.1 + 0.03 * u) * t.dt
            const s = Math.max(0.02, Math.min(1, (14 - u) / 3))
            place(o, b.x, b.y, b.z, u * 0.3)
            o.scale.setScalar(s)
            if (u > 14) {
              b.loose = 0
              b.x = 0
              b.born = t.time
            }
            return
          }
          const grow = Math.min(1, (t.time - b.born) / 1.5)
          o.scale.setScalar(Math.max(0.02, grow * grow * (3 - 2 * grow)))
          const a = b.a + 0.12 * Math.sin(t.time * 0.9 + i)
          const x = hand[0] + Math.cos(a) * b.r + t.wx * sway * 0.6 + 0.012 * Math.sin(t.time * 1.4 + i * 2)
          const y = hand[1] + Math.sin(a) * b.r + t.wy * sway * 0.6 + 0.012 * Math.cos(t.time * 1.1 + i)
          const z = hand[2] + b.len * (0.98 - 0.02 * t.wind)
          place(o, x, y, z, 0, 0.1 * Math.sin(t.time * 1.2 + i), 0.1 * Math.sin(t.time * 0.9 + i * 3))
          b.x = x
          b.y = y
          b.z = z
        },
      })),
      {
        geo: cords.geo,
        at: [0, 0, 0],
        run: (o) => {
          o.position.set(0, 0, 0)
          o.rotation.set(0, 0, 0)
          o.scale.set(1, 1, 1)
          // Each cord, from the hand to the balloon: four points.
          for (let i = 0; i < N; i++) {
            const b = st[i]!
            const [tx, ty, tz] = b.loose !== 0 ? [hand[0], hand[1], hand[2]] : [b.x, b.y, b.z - 0.046]
            for (let k = 0; k < 4; k++) {
              const u = k / 3
              cords.set(
                i * 4 + k,
                hand[0] + (tx - hand[0]) * u,
                hand[1] + (ty - hand[1]) * u,
                hand[2] + (tz - hand[2]) * u,
              )
            }
          }
          cords.update()
        },
      },
    ]
    return {
      mk,
      pieces,
      hit: { at: [0, -0.05, 0.4], size: 0.5 },
      people: [
        { x: 0, y: 0, h: 0, does: 'wave', ink: { top: '#e8c63a' }, who: 'old he' },
        { x: 0.28, y: 0.12, h: Math.PI + 0.3, does: 'cheer', ink: { top: '#d9453a' }, who: 'kid she' },
      ],
      card: {
        icon: 'balloon',
        tone: 'rose',
        title: 'Balloons',
        sub: 'Sixteen, helium, one at a time',
        text: 'One gets away about every half minute. Nobody has ever been seen to notice.',
      },
    }
  },
}
const flowersTree = (_mk: Mk) => {}

export { balloonSeller, bookMarket, flowerStall }
