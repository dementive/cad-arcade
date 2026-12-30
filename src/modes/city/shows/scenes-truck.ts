/** A chip truck under strings of bulbs, with a few people waiting for chips. */

import { C, ink, type Made, Mk, type Scene, type V3 } from './scenes-kit'
import { crate, face, sack } from './scenes-props'

const SIGN = ink(640, 130, (c, w, h) => {
  c.fillStyle = '#f3ead2'
  c.fillRect(0, 0, w, h)
  c.strokeStyle = '#a8352a'
  c.lineWidth = 9
  c.strokeRect(10, 10, w - 20, h - 20)
  c.fillStyle = '#a8352a'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = '800 74px Georgia, "Times New Roman", serif'
  c.fillText('CHIP TRUCK', w / 2, h * 0.43)
  c.font = 'italic 600 26px Georgia, serif'
  c.fillStyle = '#4a3a2a'
  c.fillText('hand cut daily  -  real chips not included', w / 2, h * 0.82)
})
const MENU = ink(220, 360, (c, w, h) => {
  c.fillStyle = '#20282a'
  c.fillRect(0, 0, w, h)
  c.strokeStyle = '#8a6a44'
  c.lineWidth = 10
  c.strokeRect(5, 5, w - 10, h - 10)
  c.fillStyle = '#ece7d8'
  c.textAlign = 'center'
  c.font = '700 40px "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive'
  c.fillText('TODAY', w / 2, 62)
  c.textAlign = 'left'
  c.font = '600 28px "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive'
  const rows: Array<[string, string]> = [
    ['6061', '2'],
    ['Brass', '3'],
    ['Copper', '4'],
    ['Steel', '3'],
    ['Titanium', '9'],
  ]
  rows.forEach(([a, b], i) => {
    c.fillText(a, 22, 120 + i * 42)
    c.textAlign = 'right'
    c.fillText(b, w - 22, 120 + i * 42)
    c.textAlign = 'left'
  })
  c.font = 'italic 600 22px "Segoe Print", "Bradley Hand", cursive'
  c.fillText('stringy: +1', 22, 336)
})

/** A wheel with its axle along y, at (x, y), `w` wide. */
const wheel = (mk: Mk, x: number, y: number, r: number, w: number, hub = C.chrome) => {
  mk.rod([x, y - w / 2, r], [x, y + w / 2, r], r, C.rubber, r, 0, 16)
  mk.rod([x, y - w / 2 - 0.001, r], [x, y + w / 2 + 0.001, r], r * 0.56, hub, r * 0.56, 0, 12)
  mk.rod([x, y - w / 2 - 0.003, r], [x, y + w / 2 + 0.003, r], r * 0.2, C.dark, r * 0.2, 0, 8)
}

/** A bulb on a string. */
const bulbs = (mk: Mk, a: V3, b: V3, n: number, sag: number, color = '#ffe2a0') => {
  const pts: Array<V3> = Array.from({ length: n + 2 }, (_, i) => {
    const t = i / (n + 1)
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - Math.sin(t * Math.PI) * sag]
  })
  mk.tube(pts, 0.0016, C.black, 0, n * 3, 4)
  for (let i = 1; i <= n; i++) {
    const p = pts[i]!
    mk.ball(p[0], p[1], p[2] - 0.012, 0.007, 0.007, 0.009, color, 2.2, 7)
  }
}

/** An A-board with the day's menu. */
const aBoard = (mk: Mk, x: number, y: number, a: number) =>
  mk.at(x, y, 0, a, () => {
    for (const s of [-1, 1]) {
      mk.plank([s * 0.05, 0, 0.001], [0.0, 0, 0.2], 0.125, 0.007, s > 0 ? '#20282a' : C.woodDark, 0, 0.002)
    }
    mk.box(0, 0, 0.198, 0.016, 0.13, 0.012, C.wood)
    mk.sign(MENU, [0.0255 + 0.0035 * 0.97, 0, 0.1], [0.97, 0, 0.24], 0.107, 0.175)
    mk.box(0.0, 0.065, 0.0, 0.1, 0.006, 0.004, C.woodDark, 0, 0.001)
  })

/** Real chips not included. */
const truckBody = (mk: Mk) => {
  const [T, T2, CR] = [C.teal, '#256a70', C.cream]
  // Chassis, wheels and arches.
  mk.box(0, 0, 0.055, 0.96, 0.34, 0.045, C.dark)
  for (const s of [-1, 1]) {
    for (const x of [0.3, -0.27]) {
      mk.rod([x, s * 0.19, 0.075], [x, s * 0.205, 0.075], 0.088, C.dark, 0.088, 0, 14)
      wheel(mk, x, s * 0.2 + s * 0.016, 0.07, 0.05)
    }
  }
  // Rear box with a hole in its long side: a window you can buy through.
  mk.box(-0.16, -0.19, 0.09, 0.6, 0.02, 0.43, T, 0, 0.01)
  mk.box(-0.45, 0, 0.09, 0.02, 0.4, 0.43, T, 0, 0.01)
  mk.box(0.125, 0, 0.09, 0.02, 0.4, 0.43, T, 0, 0.01)
  mk.box(-0.16, 0.19, 0.09, 0.6, 0.02, 0.17, T, 0, 0.01)
  mk.box(-0.16, 0.19, 0.43, 0.6, 0.02, 0.1, T, 0, 0.01)
  mk.box(-0.41, 0.19, 0.26, 0.09, 0.02, 0.17, T, 0, 0.008)
  mk.box(0.09, 0.19, 0.26, 0.07, 0.02, 0.17, T, 0, 0.008)
  // A cream belt round the middle, and a rubbing strip low down.
  for (const s of [-1, 1]) {
    mk.box(-0.16, s * 0.2, 0.235, 0.6, 0.006, 0.022, CR, 0, 0.002)
    mk.box(-0.16, s * 0.2, 0.1, 0.6, 0.006, 0.014, T2, 0, 0.002)
  }
  mk.box(-0.45 - 0.003, 0, 0.235, 0.006, 0.4, 0.022, CR, 0, 0.002)
  // Roof: cream, a little domed, with a rim.
  mk.box(-0.16, 0, 0.515, 0.64, 0.42, 0.025, CR, 0, 0.012)
  mk.box(-0.16, 0, 0.535, 0.56, 0.34, 0.01, '#e4dbc4', 0, 0.006)
  // Inside: a floor, a warm back wall, a fryer and a shelf.
  mk.box(-0.16, 0, 0.1, 0.58, 0.38, 0.012, '#5a4a3a', 0, 0.002)
  mk.box(-0.16, -0.176, 0.27, 0.52, 0.004, 0.2, '#f8dca4', 1.5, 0.001)
  mk.box(-0.14, -0.1, 0.112, 0.34, 0.15, 0.13, C.steel, 0, 0.008)
  mk.box(-0.14, -0.1, 0.242, 0.34, 0.15, 0.008, C.chrome, 0, 0.003)
  for (const x of [-0.22, -0.1]) {
    mk.box(x, -0.1, 0.25, 0.08, 0.09, 0.012, '#2e3033', 0, 0.003)
    mk.rod([x, -0.1 + 0.02, 0.262], [x, -0.1 + 0.07, 0.29], 0.003, C.dark)
  }
  for (const [x, z, c] of [
    [-0.3, 0.37, C.red],
    [-0.2, 0.37, C.mustard],
    [-0.1, 0.37, C.cream],
    [0, 0.37, C.red],
  ] satisfies Array<[number, number, string]>) {
    mk.box(x, -0.15, z, 0.07, 0.03, 0.045, c, 0, 0.004)
  }
  mk.box(-0.16, -0.155, 0.355, 0.5, 0.025, 0.01, C.wood, 0, 0.002)
  for (let i = 0; i < 6; i++) {
    mk.rod([-0.38 + i * 0.05, -0.16, 0.48], [-0.38 + i * 0.05, -0.16, 0.455 - (i % 2) * 0.03], 0.002, C.steel)
  }
  // The counter, a steel ledge, and a till.
  mk.box(-0.16, 0.23, 0.262, 0.5, 0.075, 0.014, C.chrome, 0, 0.004)
  mk.box(-0.16, 0.265, 0.248, 0.5, 0.012, 0.03, C.steel, 0, 0.003)
  mk.box(-0.3, 0.2, 0.276, 0.06, 0.05, 0.04, '#3d3f44', 0, 0.006)
  mk.box(-0.3, 0.2, 0.276 + 0.04, 0.05, 0.03, 0.012, '#9fd0b6', 1.2, 0.002)
  // A tray of chips and a stack of paper cones on the ledge.
  mk.box(-0.1, 0.225, 0.276, 0.1, 0.05, 0.018, '#b8813a', 0, 0.004)
  for (let i = 0; i < 9; i++) {
    mk.box(
      -0.13 + (i % 3) * 0.028,
      0.21 + Math.floor(i / 3) * 0.015,
      0.292 + (i % 2) * 0.004,
      0.026,
      0.006,
      0.006,
      '#e6bb56',
      0,
      0.001,
    )
  }
  for (let i = 0; i < 3; i++) {
    mk.cyl(0.0 + i * 0.005, 0.24, 0.276 + i * 0.012, 0.016, 0.03, C.paper, 0.006, 0, 8)
  }
  // Cab: doors, glass, a roof, a bonnet that goes forward, a face.
  mk.box(0.245, 0, 0.09, 0.22, 0.4, 0.23, T, 0, 0.015)
  mk.box(0.245, 0, 0.22, 0.222, 0.404, 0.02, CR, 0, 0.003)
  mk.box(0.245, 0, 0.32, 0.2, 0.38, 0.095, C.glass, 0, 0.006)
  for (const [x, y] of [
    [0.15, 0.19],
    [0.15, -0.19],
    [0.335, 0.19],
    [0.335, -0.19],
  ] as const) {
    mk.box(x, y, 0.32, 0.016, 0.014, 0.1, T, 0, 0.003)
  }
  mk.box(0.24, 0, 0.318, 0.012, 0.384, 0.016, T, 0, 0.003)
  mk.box(0.245, 0, 0.415, 0.24, 0.41, 0.02, CR, 0, 0.01)
  mk.box(0.31, 0, 0.09, 0.18, 0.38, 0.19, T, 0, 0.02)
  mk.box(0.32, 0, 0.278, 0.2, 0.37, 0.016, T2, 0, 0.007)
  mk.box(0.4, 0, 0.1, 0.12, 0.36, 0.14, T, 0, 0.02)
  for (const s of [-1, 1]) {
    mk.box(0.3, s * 0.205, 0.13, 0.17, 0.03, 0.04, T, 0, 0.014)
    mk.box(0.245, s * 0.2, 0.26, 0.014, 0.007, 0.034, C.chrome)
    mk.ball(0.44, s * 0.12, 0.2, 0.03, 0.03, 0.03, '#fff1cf', 1.8, 10)
    mk.ring(0.468, s * 0.12, 0.2, 0.03, 0.005, C.chrome, 'x')
  }
  mk.box(0.468, 0, 0.12, 0.012, 0.15, 0.1, C.chrome, 0, 0.003)
  for (let i = -3; i <= 3; i++) {
    mk.box(0.475, i * 0.02, 0.125, 0.004, 0.006, 0.09, C.dark)
  }
  mk.box(0.482, 0, 0.088, 0.03, 0.4, 0.026, C.chrome, 0, 0.008)
  mk.box(0.466, 0.0, 0.215, 0.01, 0.05, 0.016, C.red, 0, 0.003)
  mk.box(-0.457, 0, 0.09, 0.02, 0.4, 0.03, C.chrome, 0, 0.006)
  for (const s of [-1, 1]) {
    mk.box(-0.462, s * 0.15, 0.2, 0.006, 0.034, 0.016, C.red, 1.2, 0.002)
  }
  // The roof: an extractor, a pipe, a pair of gas bottles lying down.
  mk.cyl(-0.31, -0.06, 0.545, 0.034, 0.05, C.steel, 0.028, 0, 12)
  mk.cyl(-0.31, -0.06, 0.595, 0.042, 0.012, C.chrome, 0.042, 0, 12)
  mk.cyl(-0.31, -0.06, 0.607, 0.02, 0.012, C.dark, 0.02, 0, 8)
  for (const y of [-0.1, -0.06]) {
    mk.rod([-0.05, y - 0.07, 0.56], [0.06, y - 0.07, 0.56], 0.018, C.red, 0.018)
  }
  // The sign on the roof.
  mk.box(-0.13, 0.04, 0.54, 0.44, 0.024, 0.1, '#a8352a', 0, 0.006)
  mk.box(-0.13, 0.052, 0.55, 0.4, 0.004, 0.08, CR, 0.9, 0.003)
  mk.sign(SIGN, [-0.13, 0.054, 0.59], [0, 1, 0], 0.39, 0.0795, true)
  mk.sign(SIGN, [-0.13, 0.026, 0.59], [0, -1, 0], 0.39, 0.0795, false)
  for (const x of [-0.31, 0.05]) {
    mk.box(x, 0.04, 0.535, 0.014, 0.014, 0.012, C.dark)
  }
}

/** The awning over the window: red and cream stripes, scalloped, held up by two poles. */
const awning = (mk: Mk) => {
  const [y0, y1, z0, z1] = [0.2, 0.43, 0.54 - 0.065, 0.37]
  const stripes = 13
  const [x0, x1] = [-0.46, 0.1]
  const w = (x1 - x0) / stripes
  for (let i = 0; i < stripes; i++) {
    const c = i % 2 !== 0 ? C.cream : C.red
    const x = x0 + w * (i + 0.5)
    mk.plank([x, y0, z0 + 0.04], [x, y1, z1], w, 0.004, c, 0, 0.0008)
    // The scallop that hangs from the edge.
    mk.ball(x, y1 + 0.004, z1 - 0.012, (w / 2) * 1.02, 0.0025, 0.02, c, 0, 8)
  }
  for (const x of [x0 + 0.02, x1 - 0.02]) {
    mk.rod([x, y1 - 0.004, z1 - 0.005], [x, y1 - 0.004, 0.09], 0.0045, C.steel)
    mk.ball(x, y1 - 0.004, 0.092, 0.012, 0.012, 0.005, C.dark, 0, 6)
  }
  // Little arms from the wall.
  for (const x of [x0 + 0.04, x1 - 0.04]) {
    mk.rod([x, y0, z0 + 0.02], [x, y1 - 0.01, z1 - 0.01], 0.003, C.steel)
  }
}

const chipTruck: Scene = {
  id: 'chip-truck',
  r: 1.2,
  make: () => {
    const mk = new Mk()
    mk.at(-0.15, -0.14, 0, -Math.PI / 2, () => {
      truckBody(mk)
      awning(mk)
    })
    // Bulbs under the awning and across the street.
    mk.at(-0.15, -0.14, 0, -Math.PI / 2, () => bulbs(mk, [-0.44, 0.405, 0.376], [0.08, 0.405, 0.376], 10, 0.004))
    for (const y of [-0.5, 0.52]) {
      mk.cyl(0.62, y, 0, 0.007, 0.5, C.dark, 0.005, 0, 6)
      mk.cyl(0.62, y, 0, 0.018, 0.014, C.stoneDark, 0.018, 0, 8)
    }
    bulbs(mk, [0.62, -0.5, 0.5], [0.62, 0.52, 0.5], 12, 0.05)
    bulbs(mk, [0.62, -0.5, 0.5], [0.27, -0.64, 0.525], 5, 0.02)
    aBoard(mk, 0.5, -0.38, 0.55)
    // A bin, a crate of potatoes, a sack.
    mk.cyl(0.78, -0.18, 0, 0.034, 0.1, C.green, 0.03, 0, 10)
    mk.cyl(0.78, -0.18, 0.1, 0.037, 0.008, C.dark, 0.037, 0, 10)
    crate(mk, -0.3, 0.52, 0.2, 0.14, 0.1, 0.06)
    for (let i = 0; i < 11; i++) {
      mk.ball(
        -0.3 + ((i % 4) - 1.5) * 0.03 + 0.012 * Math.sin(i),
        0.52 + (Math.floor(i / 4) - 1) * 0.035,
        0.05 + (i % 3) * 0.004,
        0.017 + 0.003 * (i % 2),
        0.013,
        0.012,
        i % 3 !== 0 ? '#b9955f' : '#a58250',
        0,
        6,
      )
    }
    sack(mk, -0.1, 0.56, 0.05)
    // Where they stand.
    const q: Array<[number, number, V3, 'wait' | 'phone' | 'talk' | 'stand', string]> = [
      [0.34, 0.0, [0, 0, 0], 'stand', '#c04a3a'],
      [0.42, 0.21, [0, 0, 0], 'phone', '#3d6fa8'],
      [0.54, 0.39, [0, 0, 0], 'talk', '#d1a62b'],
      [0.7, 0.52, [0, 0, 0], 'wait', '#4f8a5a'],
    ]
    const people: Made['people'] = q.map(([x, y, , does, top], i) => ({
      x,
      y,
      h: i !== 0 ? face(x, y, q[i - 1]![0], q[i - 1]![1]) + (i === 3 ? 0.5 : 0) : Math.PI,
      does,
      ink: { top },
      who: i === 2 ? 'she' : undefined,
    }))
    people.push({ x: -0.15, y: -0.14 + 0.16, z: 0.1, h: 0, does: 'wait', ink: { top: '#f1efe9' } })
    return {
      mk,
      people,
      hit: { at: [0.05, 0, 0.25], size: 0.75 },
      card: {
        icon: 'truck',
        tone: 'orange',
        title: 'Chip Truck',
        sub: 'Open until the coolant runs out',
        text: 'Menu: 6061 chips, brass chips, one long stringy steel chip. Real chips not included.',
      },
      update: (t) => {
        t.puff('grill', -0.46, 0.05, 0.6, t.dt * 3.2 + 0.02, { v: [0, 0, 0.35], size: 0.7 })
        t.puff('cup', -0.12, -0.06, 0.34, t.dt * 1.4, { v: [0, 0, 0.12] })
        t.lamp(0.1, 0, 0.3, '#ffb868', 0.5 + 0.9 * t.night, 3.4)
      },
    }
  },
}

export { chipTruck }
