/* What the sky writers and light shows spell and draw: a 4 by 5 dot font, the lines they use and the pictures many small lights make. */
import type { P2 } from '../streets/grid'

import { PI } from './errand-tools'

// ---------------------------------------------------------------- letters in the sky

const FONT: Record<string, string> = {
  A: '69f99',
  B: 'e9e9e',
  C: '78887',
  D: 'e999e',
  E: 'f8e8f',
  F: 'f8e88',
  G: '78b97',
  H: '99f99',
  I: 'e444e',
  J: '11196',
  K: '9aca9',
  L: '8888f',
  M: '9ff99',
  N: '9db99',
  O: '69996',
  P: 'e9e88',
  Q: '699b7',
  R: 'e9ea9',
  S: '7861e',
  T: 'e4444',
  U: '99996',
  V: '99966',
  W: '99ff9',
  X: '99699',
  Y: 'aa444',
  Z: 'f168f',
  0: '69996',
  1: '4c44e',
  2: 'e168f',
  3: 'e161e',
  4: '99f11',
  5: 'f8e1e',
  6: '68e96',
  7: 'f1244',
  8: '69696',
  9: '69716',
  '.': '00004',
  '?': 'e1604',
  '+': '04e40',
  '=': '0f0f0',
}
export const dots = (text: string) => {
  const out: Array<[number, number]> = []
  let x = 0
  for (const ch of text) {
    const g = FONT[ch]
    if (!g) {
      x += 3
      continue
    }
    let wide = 0
    for (let r = 0; r < 5; r++) {
      for (let b = 0; b < 4; b++) {
        if (((parseInt(g[r]!, 16) >> (3 - b)) & 1) !== 0) {
          out.push([x + b, r])
          wide = Math.max(wide, b)
        }
      }
    }
    x += Math.max(wide, 1) + 2
  }
  return { out, wide: x - 2 }
}
export const LINES = [
  'GARY WAS RIGHT',
  'HOME BY FIVE?',
  'CYCLE START',
  'NICE PART',
  'M30',
  'SEND REV C',
  'DATUM A',
  'SEE NOTE 4',
  'LUNCH',
  'G28',
  '0.02 OK',
]

/** What many small lights can be together: points in a square two wide. */
export const COUNT = 132
const outline = (f: (a: number) => P2, n: number) => Array.from({ length: n }, (_, i) => f((i / n) * 2 * PI))
export const PICTURES: Array<{ of: () => Array<P2>; color: string }> = [
  {
    color: '#ffb84a',
    of: () => [
      ...outline((a) => {
        const k = ((a * 8) / (2 * PI)) % 1
        const r = k < 0.5 ? 1 : 0.76
        return [Math.cos(a) * r, Math.sin(a) * r]
      }, 96),
      ...outline((a) => [Math.cos(a) * 0.34, Math.sin(a) * 0.34], 36),
    ],
  },
  {
    color: '#ff4a6a',
    of: () => [
      ...outline(
        (a) => [
          0.95 * Math.sin(a) ** 3,
          0.06 + 0.8 * Math.cos(a) - 0.31 * Math.cos(2 * a) - 0.12 * Math.cos(3 * a) - 0.06 * Math.cos(4 * a),
        ],
        84,
      ),
      ...outline(
        (a) => [0.55 * Math.sin(a) ** 3, 0.08 + 0.46 * Math.cos(a) - 0.18 * Math.cos(2 * a) - 0.07 * Math.cos(3 * a)],
        48,
      ),
    ],
  },
  {
    color: '#5ad0ff',
    of: () => [
      ...outline((a) => {
        const k = PI / 3
        const r = Math.cos(k / 2) / Math.cos((((a % k) + k) % k) - k / 2)
        return [Math.cos(a) * r, Math.sin(a) * r]
      }, 84),
      ...outline((a) => [Math.cos(a) * 0.5, Math.sin(a) * 0.5], 48),
    ],
  },
  {
    color: '#5aff8a',
    of: () => {
      const d = dots('OK').out.flatMap(([x, y]): Array<P2> => [
        [x, y],
        [x + 0.5, y],
        [x, y + 0.5],
        [x + 0.5, y + 0.5],
      ])
      return Array.from({ length: COUNT }, (_, i) => {
        const p = d[i % d.length]!
        return [(p[0] - 4.4) / 4.6, (2.2 - p[1]) / 4.6]
      })
    },
  },
  {
    color: '#c07aff',
    of: () =>
      Array.from({ length: COUNT }, (_, i) => {
        const [k, s] = [Math.floor(i / 2) / (COUNT / 2), i % 2]
        const a = k * 4 * PI + s * PI
        return [Math.sin(a) * 0.42, k * 2 - 1] satisfies P2
      }),
  },
]

// ---------------------------------------------------------------- the list
