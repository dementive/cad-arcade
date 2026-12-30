/** Draw a hidden thing in the current object's axes. All fit in a 1.5 square. */
import { BLOCKS, type Kit, lamp, MATTE, METAL, PLANKS, SMOOTH } from '../render/kit'
export const drawFind = (k: Kit, id: string) => {
  if (id === 'gary') {
    // He himself is one of the people: see living.ts. A caliper about twice his size, on a lamp post.
    k.put('cyl', 0.42, -0.42, 0, 0.07, 0.07, 0.95, '#3a3d44').put(
      'ball',
      0.42,
      -0.42,
      0.98,
      0.16,
      0.16,
      0.16,
      '#ffdca0',
      lamp(6, 0.1),
    )
    k.put('box', 0.3, -0.24, 0.22, 0.95, 0.03, 0.07, '#d5dade', METAL)
      .put('box', 0.35, -0.38, 0.2, 0.045, 0.3, 0.11, '#c3c9ce', METAL)
      .put('box', 0.49, -0.38, 0.2, 0.045, 0.3, 0.11, '#c3c9ce', METAL)
    k.put('box', 0.1, -0.24, 0.2, 0.2, 0.06, 0.11, '#23262e', SMOOTH)
      .put('box', 0.1, -0.209, 0.235, 0.13, 0.006, 0.05, '#9dffb0', lamp(2, 0.4))
      .put('cyl', 0.0, -0.24, 0.31, 0.03, 0.03, 0.02, '#c3c9ce', METAL)
    k.put('box', 0.3, -0.223, 0.235, 0.6, 0.004, 0.012, '#4a4f58')
  }
  if (id === 'socket') {
    const c = '#dfe4e8'
    k.put('tube', 0, 0, 0, 1.15, 1.15, 0.72, c, [0, 0, 0.16, 0.95])
      .put('tube', 0, 0, 0.72, 1.02, 1.02, 0.06, '#9aa1a8', METAL)
      .put('tube', 0, 0, 0.78, 1.18, 1.18, 0.86, c, [0, 0, 0.16, 0.95])
    for (let i = 0; i < 6; i++) {
      k.put(
        'box',
        Math.cos(i * 1.047) * 0.2,
        Math.sin(i * 1.047) * 0.2,
        1.6,
        0.36,
        0.42,
        0.05,
        '#1c1f24',
        MATTE,
        i * 1.047,
      )
    }
    for (let i = 0; i < 7; i++) {
      k.put(
        'box',
        Math.cos(i * 0.9) * 0.585,
        Math.sin(i * 0.9) * 0.585,
        0.95 + (i % 3) * 0.2,
        0.04,
        0.13,
        0.14,
        '#ffb765',
        lamp(2.4, 0.05),
        i * 0.9,
      )
    }
    k.put('box', 0, -0.58, 0, 0.2, 0.05, 0.3, '#7a4a2e', PLANKS).put(
      'box',
      0,
      -0.62,
      0.32,
      0.3,
      0.14,
      0.02,
      '#3a3d44',
      SMOOTH,
    )
  }
  if (id === 'cat') {
    const c = '#e08a3c'
    k.put('leaf', 0, 0, -0.1, 1.5, 1.15, 0.85, c).put('leaf', -0.35, 0.1, -0.05, 0.95, 1, 0.7, c)
    k.put('ball', 0.52, -0.3, 0.32, 0.56, 0.52, 0.48, c)
    for (const y of [-0.45, -0.15]) {
      k.put('spire', 0.55, y, 0.48, 0.17, 0.14, 0.24, '#c9742b')
    }
    k.put('ball', 0.79, -0.32, 0.28, 0.16, 0.24, 0.16, '#f6e3cc').put(
      'ball',
      0.86,
      -0.32,
      0.33,
      0.06,
      0.08,
      0.05,
      '#d9705c',
    )
    for (const y of [-0.42, -0.2]) {
      k.put('box', 0.76, y, 0.39, 0.03, 0.1, 0.015, '#3a2418')
    }
    for (let i = 0; i < 4; i++) {
      k.put('box', -0.45 + i * 0.24, 0, 0.62 + (i % 2) * 0.05, 0.07, 0.62, 0.05, '#b8622a')
    }
    for (let i = 0; i < 9; i++) {
      const a = 2.6 + i * 0.27
      k.put('ball', Math.cos(a) * 0.78 - 0.04, Math.sin(a) * 0.66, 0.1, 0.24, 0.24, 0.22, i > 6 ? '#f6e3cc' : c)
    }
  }
  if (id === 'washer') {
    k.put('tube', 0, 0, 0, 1.45, 1.45, 0.1, '#cfd5da', METAL).put('tube', 0, 0, 0.101, 0.5, 0.5, 0.004, '#26282d')
    let s = 9
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 70; i++) {
      const a = r() * 6.283
      const q = 0.32 + r() * 0.35
      const h = 0.03 + r() * r() * 0.3
      k.put(
        'box',
        Math.cos(a) * q,
        Math.sin(a) * q,
        0.1,
        0.05,
        0.05,
        h,
        ['#e6c79c', '#d98f74', '#9fc0d2', '#f4efe4'][i % 4]!,
        lamp(0.8),
        a,
      )
    }
    // And yes, a banana.
    k.put('ball', 0.45, 0.1, 0.2, 0.26, 0.07, 0.07, '#ffd23e', lamp(0.4))
  }
  if (id === 'chip') {
    k.put('box', 0, 0, 0, 0.9, 0.9, 0.14, '#b9b09f', BLOCKS).put('box', 0, 0, 0.14, 0.7, 0.7, 0.12, '#dcd4c3')
    let last: [number, number, number] | null = null
    for (let i = 0; i <= 44; i++) {
      const a = i * 0.42
      const q = 0.34 - i * 0.004
      const p: [number, number, number] = [Math.cos(a) * q, Math.sin(a) * q, 0.3 + i * 0.03]
      if (last) {
        k.bar('box', last, p, 0.11, '#e8b23a', [0.5, 0.06, 0.2, 0.9])
      }
      last = p
    }
    for (const [x, y] of [
      [-0.4, -0.4],
      [0.4, -0.4],
      [0.4, 0.4],
      [-0.4, 0.4],
    ] as const) {
      k.put('ball', x, y, 0.16, 0.08, 0.08, 0.08, '#ffd08a', lamp(6, 0.1))
    }
  }
  if (id === 'parking') {
    k.put('box', 0, 0, 0, 1.4, 0.95, 0.015, '#4c4d52')
    for (const x of [-0.42, 0.42]) {
      k.put('box', x, 0, 0.016, 0.04, 0.85, 0.006, '#f4f1e6', [0.4, 0, 0.6, 0])
    }
    k.put('box', 0, 0.42, 0.016, 0.84, 0.04, 0.006, '#f4f1e6', [0.4, 0, 0.6, 0])
    k.put('box', 0.6, 0.38, 0, 0.05, 0.05, 1.1, '#8d9196').put(
      'box',
      0.6,
      0.35,
      1,
      0.42,
      0.05,
      0.42,
      '#2a6fd6',
      lamp(1.6, 0.15),
    )
    k.put('box', 0.53, 0.315, 1.07, 0.06, 0.03, 0.28, '#ffffff', lamp(2, 0.2))
      .put('box', 0.61, 0.315, 1.29, 0.16, 0.03, 0.06, '#ffffff', lamp(2, 0.2))
      .put('box', 0.61, 0.315, 1.18, 0.16, 0.03, 0.05, '#ffffff', lamp(2, 0.2))
      .put('box', 0.67, 0.315, 1.2, 0.05, 0.03, 0.14, '#ffffff', lamp(2, 0.2))
    k.put('pool', 0, 0, 0.03, 1.8, 1.8, 1, '#8fc4ff', [0.8, 0.05, 0, 0])
  }
  if (id === 'door') {
    // Somebody left the light on in there.
    k.put('box', 0, 0.1, 0, 0.9, 0.3, 0.95, '#c9ccd0', METAL)
      .put('box', 0, -0.06, 0.02, 0.5, 0.04, 0.76, '#2b2e35')
      .put('box', 0, -0.085, 0.03, 0.44, 0.02, 0.72, '#ffe2a0', lamp(3, 0.4))
    k.put('box', -0.2, -0.3, 0.03, 0.04, 0.44, 0.72, '#d1432f').put(
      'ball',
      -0.24,
      -0.46,
      0.38,
      0.06,
      0.06,
      0.06,
      '#ffd23e',
      METAL,
    )
    k.put('box', 0, -0.07, 0.82, 0.42, 0.03, 0.09, '#ffd23e', lamp(1, 0.1)).put(
      'pool',
      0,
      -0.4,
      0.03,
      1.2,
      1.2,
      1,
      '#ffd28a',
      [0.8, 0.1, 0, 0],
    )
    // His bucket.
    k.put('cyl', 0.34, -0.36, 0, 0.18, 0.18, 0.2, '#3f7fd0')
  }
  if (id === 'shim') {
    k.put('box', 0, 0, 0, 1.1, 0.7, 0.05, '#d9b25a', METAL)
      .put('box', 0.03, 0.02, 0.05, 1.06, 0.66, 0.03, '#c79d45', METAL, 0.05)
      .put('box', -0.02, 0, 0.08, 0.98, 0.6, 0.05, '#e5c676', METAL, -0.04)
    // The corner post of something that would rather not move.
    k.put('box', 0.1, 0.05, 0.13, 0.4, 0.4, 0.85, '#8b8f96', BLOCKS).put(
      'box',
      0.1,
      0.05,
      0.98,
      0.6,
      0.6,
      0.1,
      '#6f747c',
      BLOCKS,
    )
    for (const [x, y] of [
      [-0.7, -0.5],
      [0.7, -0.5],
      [0.7, 0.5],
      [-0.7, 0.5],
    ] as const) {
      k.put('cyl', x, y, 0, 0.05, 0.05, 0.36, '#c9a24a', METAL).put(
        'ball',
        x,
        y,
        0.35,
        0.08,
        0.08,
        0.08,
        '#c9a24a',
        METAL,
      )
    }
    for (const [a, b] of [
      [
        [-0.7, -0.5],
        [0.7, -0.5],
      ],
      [
        [0.7, -0.5],
        [0.7, 0.5],
      ],
      [
        [-0.7, 0.5],
        [0.7, 0.5],
      ],
      [
        [-0.7, -0.5],
        [-0.7, 0.5],
      ],
    ] as const) {
      k.bar('box', [a[0], a[1], 0.28], [b[0], b[1], 0.28], 0.035, '#b3262b', MATTE)
    }
  }
}
