/** The landmarks a part turns into (a stadium, a fair, a spaceport, a temple, a spa) and the machines that move on them. */
import { Quaternion, Vector3 } from 'three'
import type { Island, Level } from '../plan/build'
import type { Rng } from '../streets/grid'
import { BLOCKS, GREENS, type Kit, lamp, MATTE, METAL, PLANKS, RIBS, SLATES, SMOOTH, STRIPES } from '../render/kit'

/** What a landmark needs animated. */
export interface Machine {
  kind: 'wheel' | 'rocket' | 'beacon' | 'carousel' | 'crowd'
  x: number
  y: number
  z: number
  s: number
  /** Stadium: how much higher each row sits. */
  step?: number | undefined
}

const arc = (n: number, fn: (a: number, i: number) => void) => {
  for (let i = 0; i < n; i++) {
    fn((i / n) * Math.PI * 2, i)
  }
}
const X = new Vector3(1, 0, 0)

const stadium = (k: Kit, i: Island, floor: number): Array<Machine> => {
  const R = i.r
  k.at(i.x, i.y, i.z, 0, 0.42)
  const pitch = floor - i.z
  // Pitch at the bottom of the bore, seats up its sides and above the lip.
  k.put('tube', 0, 0, pitch + 0.02, R * 1.42, R * 1.42, 0.06, '#557d3c', GREENS)
  for (let s = 0; s < 6; s++) {
    k.put('box', (s - 2.5) * 0.92, 0, pitch + 0.08, 0.46, 4.6 - Math.abs(s - 2.5) * 0.5, 0.012, '#648f48', GREENS)
  }
  const white: Array<number> = [0.3, 0.05, 0.8, 0]
  const line = (x: number, y: number, w: number, d: number) =>
    k.put('box', x, y, pitch + 0.094, w, d, 0.008, '#f4f1e6', white)
  line(0, 1.7, 5, 0.05)
  line(0, -1.7, 5, 0.05)
  line(-2.5, 0, 0.05, 3.4)
  line(2.5, 0, 0.05, 3.4)
  line(0, 0, 0.05, 3.4)
  arc(20, (a) => line(Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.12, 0.05))
  for (const s of [-1, 1]) {
    line(s * 2.1, 0.7, 0.8, 0.05)
    line(s * 2.1, -0.7, 0.8, 0.05)
    line(s * 1.7, 0, 0.05, 1.4)
    k.put('box', s * 2.52, 0, pitch + 0.08, 0.04, 0.6, 0.3, '#ffffff', lamp(0.4))
  }
  // Tiers of seats, some of them taken.
  const tiers = 13
  for (let t = 0; t < tiers; t++) {
    const r = R * (0.62 + t * 0.031)
    const z = pitch + 0.5 + t * ((1.9 - pitch) / tiers)
    arc(64, (a, q) => {
      if (q % 8 === 0) {
        return
      }
      const c = (t + (q >> 3)) % 2 !== 0 ? '#a8453a' : '#d9d2c4'
      k.put('box', Math.cos(a) * r, Math.sin(a) * r, z - 0.42, 0.24, (r * 6.283) / 64 + 0.02, 0.42, '#9b9690', MATTE, a)
      k.put('box', Math.cos(a) * r, Math.sin(a) * r, z, 0.12, (r * 6.283) / 64 - 0.05, 0.08, c, [0.08, 0, 0.8, 0], a)
    })
  }
  // The outside: two storeys of stone arches, then a light roof on ribs that leans in over the seats.
  const slope = new Quaternion()
  arc(48, (a, q) => {
    const [c, n] = [Math.cos(a), Math.sin(a)]
    const wide = (R * 6.283) / 48
    k.put('house', c * R, n * R, 0, 0.3, wide + 0.03, 2.1, '#d2c8b4', [33, 1.02, 0.42, 0.54], a)
    k.put('box', c * R * 1.028, n * R * 1.028, 1.0, 0.1, wide + 0.04, 0.07, '#e4dccb', SMOOTH, a)
    k.put('box', c * R, n * R, 2.1, 0.44, wide + 0.05, 0.08, '#e4dccb', SMOOTH, a)
    slope
      .setFromAxisAngle(new Vector3(0, 0, 1), a)
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.16))
    k.put(
      'box',
      c * R * 0.91,
      n * R * 0.91,
      2.78,
      1.5,
      wide * 0.93,
      0.03,
      q % 4 === 3 ? '#b9c3c6' : '#e6e3da',
      SMOOTH,
      slope,
    )
    if (q % 2 !== 0) {
      return
    }
    k.bar('box', [c * R * 1.03, n * R * 1.03, 1.9], [c * R * 0.99, n * R * 0.99, 3.2], 0.05, '#6f777d', SMOOTH)
    k.bar('box', [c * R * 0.99, n * R * 0.99, 3.2], [c * R * 0.82, n * R * 0.82, 2.74], 0.025, '#6f777d', SMOOTH)
    if (q % 8 === 0) {
      k.put('box', c * R * 1.01, n * R * 1.01, 2.8, 0.02, 0.02, 0.7, '#8f8674').put(
        'box',
        c * R * 1.01 + 0.17,
        n * R * 1.01,
        3.26,
        0.32,
        0.015,
        0.2,
        q % 16 !== 0 ? '#b5503f' : '#3f6d7f',
      )
    }
  })
  arc(4, (a) => {
    const g = a + 0.785
    const at = (f: number): [number, number] => [Math.cos(g) * R * f, Math.sin(g) * R * f]
    for (const s of [-0.12, 0.12]) {
      k.bar(
        'box',
        [at(1.06)[0] - Math.sin(g) * s, at(1.06)[1] + Math.cos(g) * s, 0],
        [at(1.03)[0], at(1.03)[1], 4.3],
        0.05,
        '#8b9298',
        SMOOTH,
      )
    }
    k.put('box', ...at(1.02), 4.1, 0.08, 1.1, 0.62, '#4b5157', SMOOTH, g)
    for (let u = 0; u < 5; u++) {
      for (let v = 0; v < 3; v++) {
        k.put(
          'box',
          at(1.013)[0] - Math.sin(g) * (u - 2) * 0.2,
          at(1.013)[1] + Math.cos(g) * (u - 2) * 0.2,
          4.15 + v * 0.19,
          0.06,
          0.13,
          0.13,
          '#f7fbff',
          lamp(4.4, 0.12),
          g,
        )
      }
    }
  })
  k.put('pool', 0, 0, pitch + 0.11, R * 2, R * 2, 1, '#dff0d8', [0.42, 0, 0, 0])
  return [{ kind: 'crowd', x: i.x, y: i.y, z: i.z + pitch + 0.58, s: R, step: (1.9 - pitch) / tiers }]
}

const fair = (k: Kit, i: Island): Array<Machine> => {
  const R = i.r
  k.at(i.x, i.y, i.z, 0, 0.61)
  k.put('tube', 0, 0, 0.0, R * 2.04, R * 2.04, 0.12, '#b9a98c', BLOCKS)
  for (const y of [-0.85, 0.85]) {
    k.bar('box', [-1.6, y, 0.1], [0, y, 5.3], 0.13, '#ddd8cb', SMOOTH)
    k.bar('box', [1.6, y, 0.1], [0, y, 5.3], 0.13, '#ddd8cb', SMOOTH)
  }
  k.bar('cyl', [0, -1, 5.3], [0, 1, 5.3], 0.35, '#b5503f', SMOOTH)
  const colors = ['#b5503f', '#3f7d76', '#cf9f45', '#50689b', '#94567c']
  arc(9, (a, q) => {
    if (Math.abs(Math.sin(a)) < 0.45) {
      return
    }
    const r = R * 0.72
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    // Little booths with something hanging in them.
    k.put('box', x, y, 0.12, 0.8, 0.7, 0.16, colors[(q + 1) % 5]!, PLANKS, a)
    for (const [u, v] of [
      [-0.36, -0.3],
      [0.36, -0.3],
      [0.36, 0.3],
      [-0.36, 0.3],
    ] as const) {
      k.put(
        'box',
        x + Math.cos(a) * u - Math.sin(a) * v,
        y + Math.sin(a) * u + Math.cos(a) * v,
        0.12,
        0.035,
        0.035,
        0.56,
        '#d9d2c3',
        MATTE,
        a,
      )
    }
    k.put('box', x, y, 0.5, 0.75, 0.63, 0.03, '#ffdca0', lamp(2.6, 0.05), a)
    k.put('spire', x, y, 0.64, 1.0, 0.9, 0.42, colors[q % 5]!, STRIPES, a)
    k.put('box', x, y, 1.04, 0.02, 0.02, 0.26, '#7a6248')
    k.put('box', x + 0.09, y, 1.2, 0.17, 0.012, 0.09, colors[(q + 2) % 5]!)
  })
  // A roller coaster all the way round the edge.
  const N = 96
  const track = (q: number): [number, number, number] => {
    const a = (q / N) * 6.2832
    const r = R * (0.9 + 0.035 * Math.sin(a * 3))
    return [
      Math.cos(a) * r,
      Math.sin(a) * r,
      1.55 + 1.05 * Math.sin(a * 2 + 0.6) * Math.cos(a * 1 + 2) + 0.55 * Math.sin(a * 5),
    ]
  }
  for (let q = 0; q < N; q++) {
    const [p, t] = [track(q), track(q + 1)]
    const l = Math.hypot(p[0], p[1])
    const [nx, ny] = [(p[0] / l) * 0.09, (p[1] / l) * 0.09]
    for (const s of [-1, 1]) {
      k.bar('box', [p[0] + nx * s, p[1] + ny * s, p[2]], [t[0] + nx * s, t[1] + ny * s, t[2]], 0.03, '#c9553f', SMOOTH)
    }
    k.put('box', p[0], p[1], p[2] - 0.05, 0.24, 0.035, 0.03, '#d9d2c3', MATTE, Math.atan2(p[1], p[0]))
    if (q % 3 === 0) {
      k.bar('box', [p[0] - nx, p[1] - ny, 0.1], [p[0], p[1], p[2] - 0.05], 0.035, '#d9d2c3', SMOOTH).bar(
        'box',
        [p[0] + nx * 3, p[1] + ny * 3, 0.1],
        [p[0], p[1], p[2] - 0.05],
        0.03,
        '#d9d2c3',
        SMOOTH,
      )
    }
  }
  for (let c = 0; c < 5; c++) {
    const [p, t] = [track(21 + c * 0.62), track(21.3 + c * 0.62)]
    k.put(
      'box',
      p[0],
      p[1],
      p[2],
      0.3,
      0.19,
      0.16,
      c !== 0 ? '#3f6d7f' : '#cf9f45',
      SMOOTH,
      Math.atan2(t[1] - p[1], t[0] - p[0]),
    )
  }
  // A string of bulbs round the edge.
  arc(48, (a, q) => {
    const hang = (n: number) => 0.95 + 0.25 * Math.cos(n * (Math.PI / 2))
    const z = hang(q)
    const b = a + (Math.PI * 2) / 48
    k.bar(
      'box',
      [Math.cos(a) * R, Math.sin(a) * R, z + 0.02],
      [Math.cos(b) * R, Math.sin(b) * R, hang(q + 1) + 0.02],
      0.014,
      '#5b554c',
    )
    k.put(
      'ball',
      Math.cos(a) * R,
      Math.sin(a) * R,
      z,
      0.07,
      0.07,
      0.07,
      ['#ffcf6b', '#ff6b6b', '#6be0ff', '#a6ff6b'][q % 4]!,
      lamp(5, 0.25),
    )
    if (q % 4 === 0) {
      k.put('box', Math.cos(a) * R, Math.sin(a) * R, 0.1, 0.025, 0.025, 1.12, '#5b554c')
    }
  })
  return [
    { kind: 'wheel', x: i.x, y: i.y, z: i.z + 5.3, s: 4.6 },
    { kind: 'carousel', x: i.x + R * 0.68, y: i.y, z: i.z + 0.12, s: 1 },
    { kind: 'carousel', x: i.x - R * 0.68, y: i.y, z: i.z + 0.12, s: 1 },
  ]
}

const spaceport = (k: Kit, i: Island): Array<Machine> => {
  const R = i.r
  k.at(i.x, i.y, i.z, 0, 0.27)
  k.put('tube', 0, 0, 0, R * 1.9, R * 1.9, 0.14, '#a19f99', BLOCKS)
  k.put('tube', 0, 0, 0.14, 2.9, 2.9, 0.05, '#4a4e57')
  arc(24, (a, q) =>
    k.put(
      'box',
      Math.cos(a) * 1.75,
      Math.sin(a) * 1.75,
      0.14,
      0.3,
      0.42,
      0.03,
      q % 2 !== 0 ? '#f0b429' : '#2b2e35',
      MATTE,
      a,
    ),
  )
  // The gantry.
  for (const x of [-0.25, 0.25]) {
    for (const y of [-0.25, 0.25]) {
      k.put('box', -2 + x, y, 0.1, 0.09, 0.09, 7.4, '#ad4a3a')
    }
  }
  for (let z = 0.4; z < 7; z += 0.6) {
    k.put('box', -2, 0, z, 0.6, 0.6, 0.05, '#ad4a3a')
    k.bar('box', [-2.25, -0.26, z], [-1.75, -0.26, z + 0.6], 0.045, '#ad4a3a')
    k.bar('box', [-1.75, 0.26, z], [-2.25, 0.26, z + 0.6], 0.045, '#ad4a3a')
  }
  for (const z of [2.76, 4.56]) {
    k.put('box', -1.2, 0, z, 1.5, 0.2, 0.12, '#e9e2d2')
  }
  k.put('cyl', -2, 0, 7, 0.05, 0.05, 0.6, '#ad4a3a').put('ball', -2, 0, 7.6, 0.2, 0.2, 0.2, '#ff3b30', lamp(9, 0.4))
  for (const [x, y] of [
    [3.2, 2.6],
    [3.9, 1.4],
    [3.3, -2.8],
  ] as const) {
    k.put('ball', x, y, 0.8, 1.1, 1.1, 1.1, '#e4e6e3', [0, 0, 0.35, 0.1])
    k.put('tube', x, y, 0.76, 1.13, 1.13, 0.05, '#9aa1a6', METAL)
    arc(6, (a) =>
      k.bar(
        'cyl',
        [x + Math.cos(a) * 0.5, y + Math.sin(a) * 0.5, 0.1],
        [x + Math.cos(a) * 0.45, y + Math.sin(a) * 0.45, 0.8],
        0.05,
        '#9aa1a6',
        METAL,
      ),
    )
  }
  k.bar('cyl', [3.2, 2.6, 0.24], [1.2, 0.9, 0.24], 0.07, '#b9803f', METAL).bar(
    'cyl',
    [3.9, 1.4, 0.24],
    [1.3, 0.6, 0.24],
    0.07,
    '#9aa1a6',
    METAL,
  )
  // Slabs, the crawler's path, lightning masts.
  for (const y of [-0.55, 0.55]) {
    k.put('box', -R * 0.52, y, 0.141, R * 0.8, 0.34, 0.012, '#6d6f70', BLOCKS)
  }
  const [mast, back] = [Math.min(1, (R * 0.86) / 5.2), Math.min(1, (R * 0.86) / 4.4)]
  for (const [x, y] of [
    [-3, 3],
    [3 * mast, -4.2 * mast],
    [-3, -3.2],
  ] as const) {
    k.put('box', x, y, 0.1, 0.4, 0.4, 0.12, '#a5a29a')
      .bar('box', [x - 0.1, y, 0.2], [x, y, 5.6], 0.04, '#b4b8bb', SMOOTH)
      .bar('box', [x + 0.1, y, 0.2], [x, y, 5.6], 0.04, '#b4b8bb', SMOOTH)
      .put('ball', x, y, 5.6, 0.09, 0.09, 0.09, '#ff3b30', lamp(8, 0.2))
  }
  // Assembly hall and launch control.
  k.put('house', 0, 4.5, 0.12, 2.6, 1.1, 1.3, '#cfd4d5', [55, 1.3, 0.4, 0])
  k.put('vault', 0, 4.5, 1.42, 2.62, 1.12, 0.4, '#a9b2b5', RIBS)
  k.put('box', -0.7, 3.94, 0.12, 0.9, 0.03, 1.2, '#7f8a90', RIBS).put('box', 0.7, 3.94, 0.7, 0.7, 0.02, 0.4, '#3f5f86')
  k.put('house', 1.9, 4.1, 0.12, 0.9, 0.7, 0.9, '#d9dee0', [2, 0.45, 0.35, 1.05])
  k.put('dome', 1.9, 4.1, 1.02, 0.56, 0.56, 0.3, '#dfe3e2', SMOOTH)
  // Trucks waiting well back.
  for (const [x, y, c] of [
    [1.6 * back, -3.9 * back, '#cf9f45'],
    [0.7 * back, -4.1 * back, '#d9d2c3'],
  ] as const) {
    k.put('box', x + 0.1, y, 0.13, 0.8, 0.22, 0.08, '#22272c')
      .put('box', x, y, 0.2, 0.7, 0.28, 0.24, c, SMOOTH)
      .put('box', x + 0.44, y, 0.2, 0.18, 0.27, 0.17, '#2d3640', SMOOTH)
  }
  arc(10, (a) => {
    k.put('ball', Math.cos(a) * R * 0.88, Math.sin(a) * R * 0.88, 0.2, 0.13, 0.13, 0.13, '#fff1cf', lamp(7, 0.1))
    k.put('pool', Math.cos(a) * R * 0.8, Math.sin(a) * R * 0.8, 0.16, 2.4, 2.4, 1, '#ffd0a0', [0.4, 0, 0, 0])
  })
  return [{ kind: 'rocket', x: i.x, y: i.y, z: i.z + 0.2, s: 1 }]
}

const spa = (k: Kit, i: Island, floor: number, rng: Rng): Array<Machine> => {
  const R = i.r
  k.at(i.x, i.y, i.z, 0, 0.77)
  const d = floor - i.z
  // Tiled terraces in the bore, warm green coolant in the middle.
  k.put('tube', 0, 0, d, R * 1.24, R * 1.24, 2.2, '#4fb596', [0.55, 0.05, 0.07, 0])
  arc(44, (a, q) => {
    k.put(
      'box',
      Math.cos(a) * R * 0.68,
      Math.sin(a) * R * 0.68,
      d + 1.9,
      0.8,
      (R * 0.68 * 6.283) / 44 + 0.05,
      0.42,
      q % 2 !== 0 ? '#d9cfba' : '#cfc3a9',
      BLOCKS,
      a,
    )
    k.put(
      'box',
      Math.cos(a) * R * 0.88,
      Math.sin(a) * R * 0.88,
      -0.6,
      1.5,
      (R * 0.9 * 6.283) / 44 + 0.05,
      0.68,
      q % 2 !== 0 ? '#d6cbb5' : '#dcd3bf',
      BLOCKS,
      a,
    )
  })
  arc(16, (a, q) => {
    const r = R * 0.9
    const c = ['#b5603f', '#cfa04a', '#4f8f8c', '#e4ddce'][q % 4]!
    k.put('box', Math.cos(a) * r, Math.sin(a) * r, 0.08, 0.03, 0.03, 0.75, '#8a6b4c')
    k.put('cone', Math.cos(a) * r, Math.sin(a) * r, 0.7, 0.85, 0.85, 0.2, c, STRIPES)
    k.put('box', Math.cos(a + 0.12) * r, Math.sin(a + 0.12) * r, 0.1, 0.55, 0.2, 0.07, '#f6f1e4', MATTE, a)
    if (q % 2 !== 0) {
      k.put('ball', Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86, 0.12, 0.14, 0.14, 0.14, '#ffd08a', lamp(6, 0.1))
    }
  })
  // Slides.
  for (const s of [1, -1]) {
    const n = 26
    let last: [number, number, number] | null = null
    for (let q = 0; q <= n; q++) {
      const a = q * 0.42 * s + (s > 0 ? 0 : 2.4)
      const r = R * 0.6 - q * 0.02
      const p: [number, number, number] = [
        s * R * 0.45 + Math.cos(a) * r * 0.32,
        Math.sin(a) * r * 0.32,
        3.6 - (q / n) * 4.6,
      ]
      if (last) {
        k.bar('cyl', last, p, 0.24, s > 0 ? '#cf9f45' : '#b5503f', SMOOTH)
      }
      last = p
    }
    k.put('box', s * R * 0.45, 0, -1.6, 0.14, 0.14, 5.2, '#8d9196')
    k.put('tube', s * R * 0.45, 0, 3.5, 1.1, 1.1, 0.1, '#f3ecdc')
    k.put('cone', s * R * 0.45, 0, 4.1, 1.3, 1.3, 0.5, '#3f8f86')
    for (const [u, v] of [
      [0.4, 0],
      [-0.4, 0],
      [0, 0.4],
      [0, -0.4],
    ] as const) {
      k.put('box', s * R * 0.45 + u, v, 3.6, 0.04, 0.04, 0.52, '#8d9196')
    }
  }
  arc(9, () => {
    const a = rng.range(0, 6.28)
    const r = rng.range(0.3, 0.5) * R
    k.put(
      'tube',
      Math.cos(a) * r,
      Math.sin(a) * r,
      d + 2.18,
      0.38,
      0.38,
      0.09,
      rng.pick(['#ff7b7b', '#ffd35e', '#ff9ecb', '#ffffff']),
    )
  })
  return []
}

const temple = (k: Kit, i: Island): Array<Machine> => {
  const R = i.r
  k.at(i.x, i.y, i.z, 0, 0.13)
  for (let s = 0; s < 4; s++) {
    k.put(
      'tube',
      0,
      0,
      s * 0.16,
      (R - s * 0.45) * 2,
      (R - s * 0.45) * 2,
      0.16,
      s % 2 !== 0 ? '#d3cab6' : '#dad2bf',
      BLOCKS,
    )
  }
  arc(16, (a) => {
    const r = R * 0.62
    k.put('cyl', Math.cos(a) * r, Math.sin(a) * r, 0.64, 0.34, 0.34, 3, '#ddd5c4', SMOOTH)
    k.put('box', Math.cos(a) * r, Math.sin(a) * r, 0.64, 0.56, 0.56, 0.14, '#d9ceb6', MATTE, a)
    k.put('box', Math.cos(a) * r, Math.sin(a) * r, 3.56, 0.56, 0.56, 0.14, '#d9ceb6', MATTE, a)
    k.put('cone', Math.cos(a) * r, Math.sin(a) * r, 3.3, 0.5, 0.5, 0.01, '#d9ceb6')
    k.put('ball', Math.cos(a) * r * 1.13, Math.sin(a) * r * 1.13, 0.72, 0.13, 0.13, 0.13, '#ffd08a', lamp(7, 0.05))
  })
  k.put('tube', 0, 0, 3.7, R * 1.42, R * 1.42, 0.22, '#cfc6b2', BLOCKS).put(
    'tube',
    0,
    0,
    3.92,
    R * 1.5,
    R * 1.5,
    0.1,
    '#ddd5c4',
    SMOOTH,
  )
  // The holy surface plate, on three points of course.
  k.put('box', 0, 0, 0.94, 1.5, 1.1, 0.2, '#3c4348', [0, 0, 0.25, 0.2])
  for (const [x, y] of [
    [-0.5, -0.35],
    [0.5, -0.35],
    [0, 0.35],
  ] as const) {
    k.put('cyl', x, y, 0.64, 0.12, 0.12, 0.3, '#8c9297', METAL)
  }
  k.put('drum', 0, 0, 4.0, R * 1.2, R * 1.2, 0.5, '#d6cdba', [-33, 0.5, 0.45, 0.54])
  k.put('dome', 0, 0, 4.5, R * 1.16, R * 1.16, R * 0.62, '#5a8d80', [0, 0, 0.6, 0.1])
  // The holy datum symbol: a square frame, an A, and its triangle.
  const g: Array<number> = [2.2, 0.35, 0.25, 0.7]
  const t = 4.5 + R * 0.6
  const gold = '#ffc14d'
  k.put('box', 0, 0, t, 0.2, 0.2, 0.9, gold, g)
  for (const s of [-1, 1]) {
    k.put('box', s * 0.95, 0, t + 0.9, 0.17, 0.2, 2.07, gold, g)
    k.put('box', 0, 0, t + 0.9 + (s > 0 ? 1.9 : 0), 2.07, 0.2, 0.17, gold, g)
    k.bar('box', [s * 0.6, 0, t + 1.04], [0, 0, t + 2.7], 0.19, gold, g)
  }
  k.put('box', 0, 0, t + 1.68, 0.62, 0.17, 0.16, gold, g)
  return []
}

const lighthouse = (k: Kit, i: Island): Array<Machine> => {
  k.at(i.x, i.y, i.z, 0, 0.2)
  k.put('tube', 0, 0, 0, i.r * 1.9, i.r * 1.9, 0.3, '#a59d8d', BLOCKS)
  k.put('tube', 0, 0, 0.3, 2.5, 2.5, 0.25, '#bdb4a2', BLOCKS)
  const n = 12
  for (let s = 0; s < n; s++) {
    const w = 1.9 - 1 * (s / n) ** 0.8
    k.put('tube', 0, 0, 0.5 + s * 0.575, w, w, 0.58, (s >> 1) % 2 !== 0 ? '#a8453a' : '#e4ded0', [0, 0, 0.72, 0])
    if (s % 3 === 1) {
      k.put('box', 0, -w / 2, 0.66 + s * 0.575, 0.14, 0.06, 0.24, '#ffd9a0', lamp(1.5))
    }
  }
  k.put('box', 0, -0.95, 0.5, 0.3, 0.1, 0.5, '#3f5f56', PLANKS)
  k.put('tube', 0, 0, 7.36, 1.5, 1.5, 0.1, '#3a3d44', SMOOTH)
  arc(14, (a) => k.put('box', Math.cos(a) * 0.71, Math.sin(a) * 0.71, 7.46, 0.02, 0.02, 0.26, '#3a3d44'))
  arc(28, (a) => k.put('box', Math.cos(a) * 0.71, Math.sin(a) * 0.71, 7.71, 0.02, 0.17, 0.02, '#3a3d44', MATTE, a))
  k.put('tube', 0, 0, 7.46, 0.86, 0.86, 0.14, '#e4ded0', SMOOTH)
  arc(8, (a) => k.put('box', Math.cos(a) * 0.4, Math.sin(a) * 0.4, 7.6, 0.035, 0.035, 0.85, '#3a3d44'))
  k.put('ball', 0, 0, 7.98, 0.5, 0.5, 0.6, '#fff3c4', lamp(9, 0.35))
  k.put('dome', 0, 0, 8.44, 1, 1, 0.46, '#a8453a', SMOOTH).put('ball', 0, 0, 8.94, 0.12, 0.12, 0.12, '#cfc7b6')
  // The keeper lives next door.
  k.put('house', 1.55, 0.5, 0.3, 0.9, 0.62, 0.5, '#e4ded0', [10, 0.42, 0.34, 0.5], 0.3)
    .put('roof', 1.55, 0.5, 0.8, 0.96, 0.74, 0.36, '#5b6770', SLATES, 0.3)
    .put('box', 1.3, 0.55, 1, 0.1, 0.1, 0.3, '#8a5a48')
  return [{ kind: 'beacon', x: i.x, y: i.y, z: i.z + 8, s: 1 }]
}
const clock = (k: Kit, i: Island): Array<Machine> => {
  k.at(i.x, i.y, i.z, 0, 0.31)
  const [c, trim] = ['#c9b489', '#ddd0b2']
  k.put('box', 0, 0, 0, i.r * 1.6, i.r * 1.6, 0.2, '#a89a7c', BLOCKS).put(
    'box',
    0,
    0,
    0.2,
    2.9,
    2.9,
    0.2,
    '#b5a685',
    BLOCKS,
  )
  k.put('house', 0, 0, 0.4, 2.1, 2.1, 6.2, c, [33, 1.24, 0.42, 0.54])
  for (const z of [1.62, 2.86, 4.1, 5.34, 6.5]) {
    k.put('box', 0, 0, z, 2.2, 2.2, 0.07, trim, SMOOTH)
  }
  for (const [x, y] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    k.put('box', x * 1.03, y * 1.03, 0.3, 0.24, 0.24, 8.7, '#bda878', BLOCKS)
      .put('box', x * 1.03, y * 1.03, 9, 0.3, 0.3, 0.08, trim)
      .put('spire', x * 1.03, y * 1.03, 9.08, 0.26, 0.26, 0.9, '#4f7a72', SMOOTH)
      .put('ball', x * 1.03, y * 1.03, 9.95, 0.08, 0.08, 0.08, '#d6b25e', METAL)
  }
  k.put('box', 0, 0, 6.6, 2.3, 2.3, 2.1, c, BLOCKS).put('box', 0, 0, 8.68, 2.46, 2.46, 0.12, trim, SMOOTH)
  for (let s = 0; s < 4; s++) {
    const a = (s * Math.PI) / 2
    const q = new Quaternion()
      .setFromAxisAngle(new Vector3(0, 0, 1), a)
      .multiply(new Quaternion().setFromAxisAngle(X, Math.PI / 2))
    const at = (r: number, z: number, u = 0): [number, number, number] => [
      Math.sin(a) * r + Math.cos(a) * u,
      -Math.cos(a) * r + Math.sin(a) * u,
      z,
    ]
    k.put('tube', ...at(1.14, 7.65), 1.86, 1.86, 0.05, '#7d6a42', SMOOTH, q)
    k.put('tube', ...at(1.17, 7.65), 1.68, 1.68, 0.05, '#f4ead0', lamp(1.3, 0.04), q)
    for (let h = 0; h < 12; h++) {
      k.put(
        'box',
        ...at(1.225, 7.62 + Math.cos(h * 0.5236) * 0.7, Math.sin(h * 0.5236) * 0.7),
        h % 3 !== 0 ? 0.03 : 0.06,
        0.015,
        h % 3 !== 0 ? 0.06 : 0.1,
        '#2a2c30',
        MATTE,
        a,
      )
    }
    k.put('box', ...at(1.24, 7.63), 0.05, 0.02, 0.6, '#2a2c30', MATTE, a)
    k.put('box', ...at(1.24, 7.62, 0.2), 0.42, 0.02, 0.06, '#2a2c30', MATTE, a)
    k.put('box', ...at(1.1, 0.4), 0.5, 0.1, 0.9, '#4d3526', PLANKS, a)
    k.put('roof', ...at(1.1, 8.8), 1, 0.3, 0.5, c, SMOOTH, a + Math.PI / 2)
  }
  k.put('taper', 0, 0, 8.8, 2.3, 2.3, 0.9, '#56645f', SLATES)
  k.put('box', 0, 0, 9.7, 1.5, 1.5, 0.06, trim)
    .put('house', 0, 0, 9.76, 1.2, 1.2, 0.7, c, [33, 0.7, 0.3, 1.2])
    .put('box', 0, 0, 10.46, 1.36, 1.36, 0.06, trim)
  k.put('spire', 0, 0, 10.5, 1.3, 1.3, 2, '#4f7a72', SLATES)
  k.put('ball', 0, 0, 12.45, 0.14, 0.14, 0.14, '#d6b25e', METAL)
  return []
}
const castle = (k: Kit, i: Island): Array<Machine> => {
  k.at(i.x, i.y, i.z, 0, 0.55)
  const [st, light] = ['#a09a8c', '#b0aa9b']
  const r = i.r * 0.8
  k.put('tube', 0, 0, 0, i.r * 1.9, i.r * 1.9, 0.12, '#66803a', GREENS)
  arc(6, (a, q) => {
    const [x, y] = [Math.cos(a) * r, Math.sin(a) * r]
    const h = 2.3 + (q % 2) * 0.8
    k.put('drum', x, y, 0.1, 0.78, 0.78, h, st, [-33, 0.76, 0.8, 0.5])
    k.put('tube', x, y, h, 0.94, 0.94, 0.16, light, BLOCKS)
    arc(8, (g) =>
      k.put('box', x + Math.cos(g) * 0.42, y + Math.sin(g) * 0.42, h + 0.16, 0.08, 0.17, 0.13, light, MATTE, g),
    )
    k.put('cone', x, y, h + 0.16, 0.76, 0.76, 1.1, q % 2 !== 0 ? '#4b5d78' : '#87473a', SLATES)
    k.put('box', x, y, h + 1.2, 0.02, 0.02, 0.4, '#5b4a3c').put(
      'box',
      x + 0.12,
      y,
      h + 1.44,
      0.24,
      0.012,
      0.13,
      q % 2 !== 0 ? '#cf9f45' : '#3f5f86',
    )
    const b = a + Math.PI / 6
    const w = r
    const [mx, my] = [Math.cos(b) * r * 0.87, Math.sin(b) * r * 0.87]
    k.put('box', mx, my, 0.1, 0.22, w, 1.45, light, BLOCKS, b)
    k.put('box', mx, my, 1.55, 0.3, w, 0.05, '#bcb6a6', SMOOTH, b)
    for (let u = 0; u < 7; u++) {
      k.put(
        'box',
        mx * 1.06 - Math.sin(b) * (u / 7 - 0.43) * w,
        my * 1.06 + Math.cos(b) * (u / 7 - 0.43) * w,
        1.6,
        0.07,
        0.12,
        0.14,
        light,
        MATTE,
        b,
      )
    }
    if (q === 4) {
      k.put('box', mx * 1.08, my * 1.08, 0.1, 0.05, 0.46, 0.7, '#4d3526', PLANKS, b).put(
        'box',
        mx * 1.32,
        my * 1.32,
        0.13,
        0.6,
        0.44,
        0.04,
        '#6d5138',
        PLANKS,
        b,
      )
    }
  })
  k.put('house', 0, 0, 0.1, 1.4, 1.4, 3.6, st, [33, 0.9, 0.46, 0.54])
  k.put('box', 0, 0, 3.6, 1.6, 1.6, 0.18, light, BLOCKS)
  for (const s of [-1, 1]) {
    for (let u = 0; u < 4; u++) {
      k.put('box', s * 0.74, (u / 3 - 0.5) * 1.4, 3.78, 0.1, 0.2, 0.17, light).put(
        'box',
        (u / 3 - 0.5) * 1.4,
        s * 0.74,
        3.78,
        0.2,
        0.1,
        0.17,
        light,
      )
    }
  }
  k.put('house', 0, 0, 3.7, 0.9, 0.9, 1, st, [33, 0.9, 0.44, 0.54]).put(
    'spire',
    0,
    0,
    4.7,
    1.06,
    1.06,
    1.6,
    '#4b5d78',
    SLATES,
  )
  k.put('box', 0, 0, 6.2, 0.03, 0.03, 0.9, '#5b4a3c').put('box', 0.26, 0, 6.74, 0.5, 0.015, 0.3, '#cf9f45')
  for (const a of [0.5, 2.6, 4.4]) {
    k.put('leaf', Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0.1, 0.4, 0.4, 0.46, '#55732f')
  }
  return []
}
const mast = (k: Kit, i: Island): Array<Machine> => {
  k.at(i.x, i.y, i.z, 0, 0.83)
  k.put('drum', 0, 0, 0, i.r * 1.6, i.r * 1.6, 0.9, '#b5a58c', [-12, 0.45, 0.4, 0.5]).put(
    'tube',
    0,
    0,
    0.9,
    i.r * 1.66,
    i.r * 1.66,
    0.06,
    '#d9d2c3',
    SMOOTH,
  )
  for (let s = 0; s < 11; s++) {
    const w0 = 0.9 - s * 0.075
    const w1 = 0.9 - (s + 1) * 0.075
    const z = 0.9 + s * 0.9
    const c = s % 2 !== 0 ? '#ddd8cb' : '#ad4a3a'
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      k.bar('box', [x * w0, y * w0, z], [x * w1, y * w1, z + 0.9], 0.07, c, SMOOTH)
    }
    k.bar('box', [-w0, -w0, z], [w1, -w1, z + 0.9], 0.03, c, SMOOTH)
    k.bar('box', [w0, w0, z], [-w1, w1, z + 0.9], 0.03, c, SMOOTH)
    k.bar('box', [-w0, w0, z], [-w1, -w1, z + 0.9], 0.03, c, SMOOTH)
    k.bar('box', [w0, -w0, z], [w1, w1, z + 0.9], 0.03, c, SMOOTH)
    if (s % 3 === 2) {
      for (const [x, y] of [
        [-1, -1],
        [1, 1],
      ] as const) {
        k.put('ball', x * w0, y * w0, z, 0.16, 0.16, 0.16, '#ff3b30', lamp(9, 0.3))
      }
    }
  }
  for (const a of [0.4, 2.3, 4.2]) {
    k.put(
      'dome',
      Math.cos(a) * 0.7,
      Math.sin(a) * 0.7,
      6,
      0.9,
      0.9,
      0.25,
      '#eef0ee',
      MATTE,
      new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(-Math.cos(a), -Math.sin(a), 0)),
    )
  }
  k.put('cyl', 0, 0, 10.6, 0.07, 0.07, 2.6, '#f1ece0').put(
    'ball',
    0,
    0,
    13.2,
    0.24,
    0.24,
    0.24,
    '#ff3b30',
    lamp(11, 0.5),
  )
  return []
}
const observatory = (k: Kit, i: Island): Array<Machine> => {
  k.at(i.x, i.y, i.z, 0.6, 0.95)
  k.put('drum', 0, 0, 0, i.r * 1.7, i.r * 1.7, 1.5, '#d9d2c2', [-13, 0.75, 0.5, 0.5])
  k.put('tube', 0, 0, 1.5, i.r * 1.8, i.r * 1.8, 0.14, '#c8bfae')
  k.put('dome', 0, 0, 1.64, i.r * 1.55, i.r * 1.55, i.r * 0.82, '#d5dadb', [0, 0, 0.45, 0.35])
  const q = new Quaternion().setFromAxisAngle(X, 0.75)
  k.put('box', 0, -i.r * 0.42, 1.8, 0.56, 0.5, 1.4, '#1c2130', MATTE, q)
  for (const x of [-0.34, 0.34]) {
    k.put('box', x, -i.r * 0.43, 1.8, 0.09, 0.56, 1.5, '#c3c9cb', SMOOTH, q)
  }
  k.put('cyl', 0, -0.7, 2.2, 0.4, 0.4, 2, '#d9d5c9', SMOOTH, q).put(
    'cyl',
    0,
    -0.7 - 1.3,
    3.6,
    0.44,
    0.44,
    0.14,
    '#8a7a55',
    METAL,
    q,
  )
  return []
}

/** Put a landmark on every round island and a tower on every post. Returns what moves. */
export const landmarks = (level: Level, rng: Rng, offset = 0): Array<Machine> => {
  const k = level.kit
  const out: Array<Machine> = []
  const f = level.field
  const names = ['Bearing Bowl', 'Bearing Fair', 'Spindle Aerospace', 'Temple of Datum A', 'Coolant Springs']
  const order = [0, 1, 2, 3, 4]
  level.islands.forEach((i, n) => {
    const kind = (i.kind ??= order[(n + offset * 3) % order.length]!)
    const pad = level.pads.find((q) => Math.hypot(q.x - i.x, q.y - i.y) < 1)
    const floor = pad ? pad.floor + 0.1 : f.heightAt(i.x, i.y)
    if (pad) {
      // No boss here, so the city poured its own.
      const h = i.z - pad.floor
      const hollow = kind === 0 || kind === 4
      k.at(i.x, i.y, pad.floor, 0, 0.5)
      if (hollow) {
        arc(56, (a) =>
          k.put(
            'box',
            Math.cos(a) * i.r * 0.99,
            Math.sin(a) * i.r * 0.99,
            0,
            0.5,
            (i.r * 6.283) / 56 + 0.04,
            h,
            '#b9b09f',
            BLOCKS,
            a,
          ),
        )
      } else {
        k.put('tube', 0, 0, 0, i.r * 2.02, i.r * 2.02, h, '#b9b09f', BLOCKS)
      }
      arc(28, (a) => k.put('leaf', Math.cos(a) * i.r * 1.07, Math.sin(a) * i.r * 1.07, 0, 0.5, 0.5, 0.45, '#7f9d49'))
    }
    if (kind === 0) {
      out.push(...stadium(k, i, Math.max(floor, i.z - 1.75)))
    }
    if (kind === 1) {
      out.push(...fair(k, i))
    }
    if (kind === 2) {
      out.push(...spaceport(k, i))
    }
    if (kind === 3) {
      out.push(...temple(k, i))
    }
    if (kind === 4) {
      out.push(...spa(k, i, pad ? i.z - 2.7 : Math.max(floor, i.z - 5), rng))
    }
    level.glows.push({ x: i.x, y: i.y, z: i.z, a: 14 })
    level.spots.push({ kind: 'landmark', x: i.x, y: i.y, z: i.z - 1, r: i.r * 0.8, h: 4, name: names[kind]! })
  })
  const towers = [clock, castle, mast, lighthouse, observatory]
  const tn = ['Big Bore', 'Castle Counterbore', 'Radio Chatter 88.2', 'Deburr Island Light', 'Edge Finder Observatory']
  level.posts.forEach((p, n) => {
    out.push(...towers[(p.kind ??= (n + offset) % 5)]!(k, p))
    level.spots.push({ kind: 'landmark', x: p.x, y: p.y, z: p.z, r: p.r * 0.7, h: 6, name: tn[p.kind ?? 0]! })
    level.glows.push({ x: p.x, y: p.y, z: p.z, a: 2 })
  })
  return out
}
