/** What goes on ground that nobody built on. Each is drawn round the current object's origin, `w` along x and `d` along y. */
import type { Rng } from '../streets/grid'
import { LEAVES, treeParts, TRIM } from '../places/houses'
import { BLOCKS, GREENS, type Kit, lamp, METAL, PLANKS, RIBS, SMOOTH, STRIPES } from '../render/kit'
const HEDGE = ['#4c6a34', '#56743a', '#466230']
const WOOD = '#7d6345'
const IRON = '#3a4046'
const BLOOM = ['#b8504a', '#c98a9a', '#d2a348', '#8f7bb0', '#e4ddcf', '#c0703c']
const PAINT = [0.2, 0.02, 0.8, 0]
const SOIL = '#6d5238'

const hedge = (k: Kit, x: number, y: number, w: number, d: number, h = 0.15, c = HEDGE[0]!) =>
  k.put('box', x, y, 0, w, d, h, c, GREENS)
/** A hedge all round with a gap at the front. */
const hedged = (k: Kit, w: number, d: number, c: string, gap = 0.3) => {
  const t = 0.07
  hedge(k, 0, d / 2 - t / 2, w, t, 0.15, c)
  for (const s of [-1, 1]) {
    hedge(k, s * (w / 2 - t / 2), 0, t, d, 0.15, c)
    hedge(k, s * (w / 4 + gap / 4), -d / 2 + t / 2, w / 2 - gap / 2, t, 0.15, c)
  }
}
const bench = (k: Kit, x: number, y: number, turn = 0) => {
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  k.put('box', x, y, 0.08, 0.3, 0.09, 0.02, '#9a7a52', PLANKS, turn).put(
    'box',
    x - s * 0.045,
    y + c * 0.045,
    0.1,
    0.3,
    0.018,
    0.1,
    '#9a7a52',
    PLANKS,
    turn,
  )
  for (const e of [-0.12, 0.12]) {
    k.put('box', x + c * e, y + s * e, 0, 0.018, 0.08, 0.08, IRON, SMOOTH, turn)
  }
}
const bed = (k: Kit, x: number, y: number, w: number, d: number, rng: Rng) => {
  k.put('box', x, y, 0, w, d, 0.05, SOIL)
  const n = Math.max(2, Math.round(Math.max(w, d) / 0.13))
  const c = [rng.pick(BLOOM), rng.pick(BLOOM), rng.pick(LEAVES)]
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n - 0.5
    if (i % 3 === 2) {
      k.put(
        'leaf',
        x + (w > d ? t * w : 0),
        y + (w > d ? 0 : t * d),
        0.03,
        w > d ? 0.17 : w,
        w > d ? d : 0.17,
        0.13,
        c[2]!,
      )
    } else {
      k.plant(
        i % 2 !== 0 ? 'tulips' : 'daisies',
        x + (w > d ? t * w : 0),
        y + (w > d ? 0 : t * d),
        0.03,
        0.12,
        '#5f8a42',
        {
          second: c[i % 3]!,
          bark: '#d8a020',
          turn: i * 1.3,
        },
      )
    }
  }
}
const fence = (k: Kit, x: number, y: number, len: number, turn: number, h: number, c = '#66716f') => {
  const [a, b] = [Math.cos(turn), Math.sin(turn)]
  for (const z of [h, h * 0.5]) {
    k.put('box', x, y, z, len, 0.012, 0.014, c, SMOOTH, turn)
  }
  const n = Math.max(1, Math.round(len / 0.45))
  for (let i = 0; i <= n; i++) {
    k.put('box', x + a * len * (i / n - 0.5), y + b * len * (i / n - 0.5), 0, 0.022, 0.022, h + 0.02, c)
  }
}
const CARS = ['#9c3a30', '#d9d6cd', '#2f4858', '#4a6f8c', '#8f9499', '#3f5f50', '#b89a56', '#22272c', '#c9c4b8']
export const playground = (k: Kit, w: number, d: number, _rng: Rng) => {
  k.put('box', 0, 0, 0, w, d, 0.02, '#c9a878').put(
    'tube',
    w * 0.24,
    -d * 0.12,
    0.012,
    d * 0.62,
    d * 0.62,
    0.014,
    '#4a7272',
  )
  // A tower with a slide, swings, a roundabout, a sandpit.
  const [tx, ty] = [-w * 0.3, d * 0.2]
  for (const [a, b] of [
    [-0.13, -0.13],
    [0.13, -0.13],
    [0.13, 0.13],
    [-0.13, 0.13],
  ] as const) {
    k.put('box', tx + a, ty + b, 0, 0.03, 0.03, 0.62, WOOD)
  }
  k.put('box', tx, ty, 0.3, 0.3, 0.3, 0.03, '#a88a62', PLANKS)
    .put('spire', tx, ty, 0.62, 0.38, 0.38, 0.22, '#b8504a')
    .bar('box', [tx + 0.15, ty, 0.32], [tx + 0.62, ty, 0.04], 0.1, '#d2a348', METAL)
  for (let i = 0; i < 4; i++) {
    k.put('box', tx - 0.17, ty, 0.06 + i * 0.07, 0.02, 0.18, 0.018, WOOD)
  }
  const sy = -d * 0.28
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      k.bar('cyl', [-w * 0.2 + s * 0.34, sy + t * 0.16, 0], [-w * 0.2 + s * 0.34, sy, 0.46], 0.026, '#3f6c78')
    }
  }
  k.bar('cyl', [-w * 0.2 - 0.36, sy, 0.46], [-w * 0.2 + 0.36, sy, 0.46], 0.026, '#3f6c78')
  for (const s of [-0.16, 0.16]) {
    k.put('box', -w * 0.2 + s, sy, 0.12, 0.11, 0.06, 0.014, '#22272c')
      .put('box', -w * 0.2 + s - 0.045, sy, 0.12, 0.006, 0.006, 0.34, IRON)
      .put('box', -w * 0.2 + s + 0.045, sy, 0.12, 0.006, 0.006, 0.34, IRON)
  }
  k.put('cyl', w * 0.24, -d * 0.12, 0.03, 0.46, 0.46, 0.05, '#b8504a')
  for (let i = 0; i < 4; i++) {
    k.bar(
      'cyl',
      [w * 0.24, -d * 0.12, 0.08],
      [w * 0.24 + Math.cos(i * 1.57) * 0.19, -d * 0.12 + Math.sin(i * 1.57) * 0.19, 0.2],
      0.016,
      '#d8d6cf',
    )
  }
  k.put('box', w * 0.3, d * 0.3, 0, 0.6, 0.42, 0.06, WOOD).put(
    'box',
    w * 0.3,
    d * 0.3,
    0.04,
    0.52,
    0.34,
    0.03,
    '#dcc792',
  )
  fence(k, 0, d / 2, w, 0, 0.2)
  for (const s of [-1, 1]) {
    fence(k, (s * w) / 2, 0, d, Math.PI / 2, 0.2)
  }
  bench(k, w * 0.02, d * 0.36)
}
/** Tennis or basketball, whichever fits the paint they had. */
export const court = (k: Kit, w: number, d: number, rng: Rng) => {
  const tennis = rng.chance(0.55)
  const [out, inn] = rng.pick([
    ['#4a6b52', '#8a5240'],
    ['#3f6478', '#4f7f96'],
    ['#8a5240', '#4a6b52'],
  ])
  k.put('box', 0, 0, 0, w, d, 0.014, out).put('box', 0, 0, 0.004, w * 0.84, d * 0.74, 0.016, inn)
  const z = 0.02
  for (const s of [-1, 1]) {
    k.put('box', 0, s * d * 0.36, z, w * 0.82, 0.022, 0.005, '#fff', PAINT).put(
      'box',
      s * w * 0.41,
      0,
      z,
      0.022,
      d * 0.73,
      0.005,
      '#fff',
      PAINT,
    )
  }
  if (tennis) {
    for (const s of [-1, 1]) {
      k.put('box', 0, s * d * 0.27, z, w * 0.82, 0.016, 0.005, '#fff', PAINT)
        .put('box', s * w * 0.21, 0, z, 0.016, d * 0.54, 0.005, '#fff', PAINT)
        .put('cyl', 0, s * d * 0.41, 0, 0.028, 0.028, 0.2, IRON)
    }
    k.put('box', 0, 0, z, w * 0.42, 0.016, 0.005, '#fff', PAINT).put(
      'box',
      0,
      0,
      0.03,
      0.012,
      d * 0.82,
      0.14,
      '#d8d6cf',
      RIBS,
    )
  } else {
    k.put('box', 0, 0, z, 0.018, d * 0.73, 0.005, '#fff', PAINT)
      .put('tube', 0, 0, z - 0.002, 0.34, 0.34, 0.006, '#fff', PAINT)
      .put('tube', 0, 0, z, 0.3, 0.3, 0.006, inn)
    for (const s of [-1, 1]) {
      k.put('cyl', s * w * 0.46, 0, 0, 0.035, 0.035, 0.5, IRON)
        .put('box', s * (w * 0.46 - 0.025), 0, 0.42, 0.02, 0.24, 0.16, '#e4e2da')
        .put('tube', s * (w * 0.46 - 0.08), 0, 0.44, 0.09, 0.09, 0.012, '#c0703c')
    }
  }
  for (const s of [-1, 1]) {
    fence(k, (s * w) / 2, 0, d, Math.PI / 2, 0.36, '#50625a')
  }
  fence(k, 0, d / 2, w, 0, 0.36, '#50625a')
  for (const [a, b] of [
    [-1, 1],
    [1, -1],
  ] as const) {
    k.put('cyl', a * w * 0.5, b * d * 0.5, 0, 0.035, 0.035, 0.95, '#8d9396').put(
      'box',
      a * w * 0.47,
      b * d * 0.46,
      0.93,
      0.16,
      0.1,
      0.04,
      '#fff2d8',
      lamp(6, 0.02),
    )
  }
}
/** Strips of vegetables, each with a shed and a different idea. */
export const allotments = (k: Kit, w: number, d: number, rng: Rng) => {
  const n = Math.max(2, Math.round(w / 0.62))
  const pw = w / n
  k.put('box', 0, 0, 0, w, d, 0.012, '#a08f6a')
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * pw - w / 2
    k.put('box', x, -d * 0.1, 0, pw * 0.86, d * 0.72, 0.03, SOIL)
    const rows = Math.max(3, Math.round((d * 0.7) / 0.16))
    const what = rng.next()
    for (let j = 0; j < rows; j++) {
      const y = -d * 0.1 + ((j + 0.5) / rows - 0.5) * d * 0.68
      if (what < 0.3) {
        k.put('cone', x, y, 0.03, pw * 0.7, 0.05, 0.24, '#5f7a3e')
      } else {
        for (let q = 0; q < 3; q++) {
          k.plant(
            j % 3 === 2 ? 'tulips' : what < 0.6 ? 'fern' : 'grass',
            x + (q - 1) * pw * 0.26,
            y,
            0.02,
            what < 0.6 ? 0.1 : 0.14,
            rng.pick(LEAVES),
            { ...(j % 3 === 2 && { second: rng.pick(BLOOM) }), turn: q * 2 + j, wide: what < 0.6 ? 0.8 : 1 },
          )
        }
      }
    }
    if (rng.chance(0.7)) {
      k.put(
        'box',
        x,
        d * 0.4,
        0,
        pw * 0.56,
        d * 0.15,
        0.22,
        rng.pick(['#8a6f4e', '#5f7f86', '#7a4a3c', '#6f7f5a']),
        PLANKS,
      ).put('roof', x, d * 0.4, 0.22, pw * 0.64, d * 0.19, 0.09, '#59646d')
    } else {
      k.put('box', x, d * 0.4, 0, pw * 0.6, d * 0.16, 0.14, '#9fbab2', [0.2, 0.02, 0.12, 0.3])
    }
    if (i !== 0) {
      k.put('box', x - pw / 2, 0, 0, 0.018, d * 0.96, 0.1, '#8f7a58', PLANKS)
    }
  }
  k.put('cyl', w * 0.46, -d * 0.44, 0, 0.13, 0.13, 0.17, '#3f6c78')
} /** Four beds, crossing paths and something in the middle. */
export const formal = (k: Kit, w: number, d: number, rng: Rng) => {
  k.put('box', 0, 0, 0, w, d, 0.012, '#c8b88f')
  hedged(k, w, d, rng.pick(HEDGE), 0.36)
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      k.put('box', (s * w) / 4.4, (t * d) / 4.4, 0, w * 0.32, d * 0.32, 0.03, '#6f8a42', GREENS)
      bed(k, (s * w) / 4.4, (t * d) / 4.4, w * 0.24, 0.12, rng)
      k.plant('clipped', s * w * 0.4, t * d * 0.36, 0, 0.42, '#3f5f34', { wide: 0.42, turn: s + t })
    }
  }
  if (rng.chance(0.5)) {
    k.put('tube', 0, 0, 0, 0.44, 0.44, 0.1, '#b9b0a0', SMOOTH)
      .put('tube', 0, 0, 0.1, 0.36, 0.36, 0.01, '#3f8794', [0.2, 0.03, 0.08, 0.2])
      .put('cyl', 0, 0, 0, 0.08, 0.08, 0.3, '#b9b0a0', SMOOTH)
      .put('tube', 0, 0, 0.28, 0.2, 0.2, 0.04, '#b9b0a0', SMOOTH)
  } else {
    k.put('box', 0, 0, 0, 0.2, 0.2, 0.2, '#b9b0a0', SMOOTH).put('cone', 0, 0, 0.2, 0.13, 0.13, 0.36, '#4f8577')
  }
  for (const s of [-1, 1]) {
    bench(k, s * w * 0.2, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2)
  }
}
export const orchard = (k: Kit, w: number, d: number, rng: Rng) => {
  const [n, m] = [Math.max(2, Math.round(w / 0.55)), Math.max(2, Math.round(d / 0.55))]
  const c = rng.pick(['#64802f', '#5a7a34'])
  const fruit = rng.pick(['#b8403a', '#d2a348', '#d9a9b4'])
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      const [x, y] = [((i + 0.5) / n - 0.5) * w, ((j + 0.5) / m - 0.5) * d]
      const s = rng.range(0.42, 0.54)
      k.plant('apple', x, y, 0, s * 1.05, c, { second: fruit, bark: '#5d4937', turn: rng.range(0, 6) })
    }
  }
  k.put('box', w * 0.4, -d * 0.44, 0, 0.18, 0.13, 0.09, '#9a7a52', PLANKS)
}
export const pool = (k: Kit, w: number, d: number, rng: Rng) => {
  k.put('box', 0, 0, 0, w, d, 0.03, '#cfc6b2', BLOCKS).put(
    'box',
    -w * 0.08,
    0,
    0.022,
    w * 0.66,
    d * 0.52,
    0.014,
    '#3f98ab',
    [0.6, 0.02, 0.06, 0.1],
  )
  for (const s of [-1, 1]) {
    k.put('box', -w * 0.08, s * d * 0.27, 0.03, w * 0.7, 0.04, 0.014, '#e8e4da')
  }
  for (let i = 0; i < 3; i++) {
    k.put('box', w * 0.38, (i - 1) * d * 0.28, 0.06, 0.24, 0.1, 0.02, '#e4ddcf').put(
      'box',
      w * 0.38 + 0.1,
      (i - 1) * d * 0.28,
      0.06,
      0.05,
      0.1,
      0.09,
      '#e4ddcf',
    )
  }
  k.put('cyl', w * 0.36, d * 0.14, 0, 0.016, 0.016, 0.36, '#d8d6cf').put(
    'cone',
    w * 0.36,
    d * 0.14,
    0.3,
    0.4,
    0.4,
    0.1,
    rng.pick(['#b8504a', '#3f6c78', '#d2a348']),
    STRIPES,
  )
}
/** An open-air kitchen: a van, tables, bulbs on a string. */
export const pitchUp = (k: Kit, w: number, d: number, rng: Rng) => {
  k.put('box', 0, 0, 0, w, d, 0.014, '#b5a88f', BLOCKS)
  const c = rng.pick(['#b8504a', '#4d7079', '#c08a3c'])
  k.put('box', 0, d * 0.3, 0.07, 0.86, 0.36, 0.36, c, RIBS)
    .put('box', 0, d * 0.3 - 0.185, 0.22, 0.54, 0.012, 0.16, '#ffe2a8', lamp(2.4, 0.03))
    .put('wedge', 0, d * 0.3 - 0.28, 0.38, 0.6, 0.2, 0.07, '#efe8da', STRIPES)
  for (const u of [-0.28, 0.28]) {
    k.put('cyl', u, d * 0.3 - 0.16, 0, 0.12, 0.05, 0.12, '#1a1c1f')
  }
  for (let i = 0; i < 4; i++) {
    const [x, y] = [((i % 2) - 0.5) * w * 0.56, -d * (0.08 + 0.26 * (i >> 1))]
    k.put('cyl', x, y, 0, 0.03, 0.03, 0.15, IRON).put('cyl', x, y, 0.15, 0.2, 0.2, 0.016, '#a88a62', PLANKS)
    for (const t of [0, 2.1, 4.2]) {
      k.put(
        'cyl',
        x + Math.cos(t + i) * 0.16,
        y + Math.sin(t + i) * 0.16,
        0,
        0.07,
        0.07,
        0.09,
        i % 2 !== 0 ? c : '#4a5158',
      )
    }
  }
  for (const s of [-1, 1]) {
    k.put('cyl', s * w * 0.46, -d * 0.44, 0, 0.022, 0.022, 0.62, IRON).put(
      'cyl',
      s * w * 0.46,
      d * 0.44,
      0,
      0.022,
      0.022,
      0.62,
      IRON,
    )
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 6; i++) {
      k.put(
        'ball',
        s * w * 0.46 * (1 - (i / 6) * 2),
        (i / 6 - 0.5) * d * 0.88,
        0.6 - Math.sin((i / 6) * Math.PI) * 0.13,
        0.035,
        0.035,
        0.035,
        '#ffd890',
        lamp(5, 0.02),
      )
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const at = (n: number): [number, number, number] => [
        s * w * 0.46 * (1 - (n / 6) * 2),
        (n / 6 - 0.5) * d * 0.88,
        0.605 - Math.sin((n / 6) * Math.PI) * 0.13,
      ]
      k.bar('box', at(i), at(i + 1), 0.01, IRON)
    }
  }
}
export const bandstand = (k: Kit) => {
  k.put('tube', 0, 0, 0, 1.5, 1.5, 0.08, '#b9b0a0', BLOCKS).put('tube', 0, 0, 0.08, 1.2, 1.2, 0.12, '#a88a62', PLANKS)
  for (let i = 0; i < 8; i++) {
    const a = i * 0.785 + 0.39
    k.put('cyl', Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0.2, 0.035, 0.035, 0.62, '#2f5a54')
    if (i !== 5) {
      k.bar(
        'box',
        [Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0.36],
        [Math.cos(a + 0.785) * 0.52, Math.sin(a + 0.785) * 0.52, 0.36],
        0.018,
        '#2f5a54',
      )
    }
  }
  k.put('tube', 0, 0, 0.82, 1.18, 1.18, 0.04, TRIM)
    .put('cone', 0, 0, 0.86, 1.3, 1.3, 0.34, '#4f8577', [0, 0, 0.6, 0.2])
    .put('ball', 0, 0, 1.18, 0.09, 0.09, 0.12, '#d6b25e', METAL)
    .put('ball', 0, 0, 0.78, 0.09, 0.09, 0.09, '#ffd9a0', lamp(5, 0.02))
}
export const flowerbed = (k: Kit, w: number, d: number, rng: Rng) => {
  k.put('box', 0, 0, 0, w, d, 0.02, '#6f8a42', GREENS)
  bed(k, 0, 0, w * 0.86, d * 0.6, rng)
}
/** A lawn with a cloth, a few people's things and one good tree. */
export const picnic = (k: Kit, w: number, d: number, rng: Rng) => {
  treeParts(k, w * 0.28, d * 0.2, rng.range(0.9, 1.2), rng)
  k.put('box', -w * 0.2, -d * 0.12, 0, 0.5, 0.4, 0.008, rng.pick(['#b8504a', '#3f6c78', '#d2a348']), STRIPES).put(
    'box',
    -w * 0.2,
    -d * 0.12,
    0.008,
    0.12,
    0.1,
    0.08,
    '#9a7a52',
    PLANKS,
  )
  bench(k, w * 0.05, d * 0.36)
}
/** Trucks, drums and a heap of something. */
export const yard = (k: Kit, w: number, d: number, rng: Rng) => {
  k.put('box', 0, 0, 0, w, d, 0.012, '#6d6a65')
  const n = Math.max(1, Math.floor(w / 0.62))
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * w
    if (rng.chance(0.62)) {
      const c = rng.pick(CARS)
      k.put('box', x, d * 0.12, 0.09, 0.32, 0.86, 0.34, rng.pick(['#d9d6cd', '#c9c4b8', '#4a6f8c', '#a5703a']), RIBS)
        .put('box', x, -d * 0.12 - 0.26, 0.07, 0.3, 0.24, 0.28, c, [0, 0, 0.35, 0.1])
        .put('box', x, -d * 0.12 - 0.385, 0.2, 0.26, 0.012, 0.11, '#1f2a33', METAL)
      for (const v of [-0.28, 0.2, 0.36]) {
        k.put('box', x, v, 0, 0.33, 0.12, 0.12, '#1a1c1f')
      }
    } else if (rng.chance(0.5)) {
      for (let q = 0; q < 6; q++) {
        k.put(
          'cyl',
          x - 0.14 + (q % 3) * 0.14,
          (q > 2 ? 0.14 : 0) - 0.1,
          0,
          0.12,
          0.12,
          0.18,
          rng.pick(['#3f6478', '#b8504a', '#8f9499']),
        )
      }
    } else {
      k.put('cone', x, 0, 0, 0.52, 0.62, 0.3, rng.pick(['#8f8a80', '#a5835a', '#6d7478']))
    }
  }
  fence(k, 0, d / 2, w, 0, 0.26)
}
/** Rows of seats under a roof, looking at -y. */
export const grandstand = (k: Kit, w: number, d: number, rng: Rng) => {
  const n = 4
  for (let i = 0; i < n; i++) {
    const y = -d / 2 + ((i + 0.5) / n) * d * 0.8
    k.put('box', 0, y, 0, w, (d * 0.8) / n, 0.14 + i * 0.13, '#a5a098', SMOOTH)
    for (let u = -w / 2 + 0.1; u < w / 2; u += 0.17) {
      if (rng.chance(0.62)) {
        k.person(
          rng.chance(0.14) ? 'cheer' : 'sit',
          u,
          y - (d * 0.4) / n + 0.085,
          0.14 + i * 0.13,
          -Math.PI / 2,
          rng.pick(['#a8503f', '#3f6c78', '#b88a3e', '#e4ddcf', '#4f5f86']),
          { day: true },
        )
      }
    }
  }
  k.put('box', 0, d * 0.42, 0, w, 0.06, 1.05, '#4d7079', RIBS)
  for (const u of [-0.48, 0, 0.48]) {
    k.put('box', u * w, d * 0.38, 0, 0.05, 0.05, 1.1, IRON).bar(
      'box',
      [u * w, d * 0.38, 0.8],
      [u * w, -d * 0.3, 1.12],
      0.035,
      IRON,
    )
  }
  k.put('wedge', 0, 0, 1.06, w * 1.04, d * 0.95, 0.1, '#d9d3c4', STRIPES, Math.PI)
}
