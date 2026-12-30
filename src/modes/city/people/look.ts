/* What somebody looks like, as plain data: sort, age, face, hair and clothes. */
/** What somebody looks like. Colors as hex. No three.js in here. What is left out is settled in people/dress.ts, the same way every time. */
export interface Look {
  sort?: 'he' | 'she' | 'kid' | undefined
  old?: boolean | undefined
  /** Which of the few faces: a number. */
  like?: number | undefined
  eyes?: string | undefined
  skin: string
  hair: string
  /** 0 bald, 1 short, 2 parted, 3 bob, 4 bun, 5 long, 6 curls, 7 spikes, 8 ring of it, 9 ponytail, 10 afro, 11 quiff, 12 braids, 13 pixie, 14 dreads, 15 combed back, 16 buzz. */
  cut: number
  top: string
  legs: string
  shoes: string
  tall?: number | undefined
  wide?: number | undefined
  hat?:
    | 'own'
    | 'cap'
    | 'hard'
    | 'chef'
    | 'beanie'
    | 'top'
    | 'police'
    | 'straw'
    | 'visor'
    | 'bucket'
    | 'helmet'
    | 'shawl'
    | 'flat'
    | 'flyer'
    | undefined
  hatColor?: string | undefined
  /** What is worn over it. */
  over?:
    | 'apron'
    | 'coat'
    | 'jacket'
    | 'suit'
    | 'overall'
    | 'vest'
    | 'cardigan'
    | 'puffer'
    | 'rain'
    | 'hivis'
    | 'gilet'
    | undefined
  overColor?: string | undefined
  glasses?: 'round' | 'square' | 'shades' | 'safety' | 'goggles' | 'perched' | undefined
  face?: 'beard' | 'stache' | 'stubble' | 'goatee' | 'full' | undefined
  /** The color of their own overall, if it is not the usual one. */
  denim?: string | undefined
  tie?: string | undefined
  scarf?: string | undefined
  bag?: 'pack' | 'side' | undefined
  bagColor?: string | undefined
  upper?: 'shirt' | 'tee' | 'sweater' | 'turtle' | 'tank' | 'hoodie' | 'blouse' | undefined
  lower?: 'trousers' | 'jeans' | 'shorts' | 'skirt' | 'dress' | 'gown' | 'slim' | undefined
  feet?: 'sneaker' | 'shoe' | 'boot' | 'flat' | undefined
}

const rnd = (n: number) => {
  let s = n * 9301 + 49297
  return () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
}
/** Anybody at all, the same one for the same number. */
const TOPS = [
  '#b5503f',
  '#3f6d7f',
  '#c9973f',
  '#e4ddce',
  '#4d5f8f',
  '#6d7f4f',
  '#8f5575',
  '#40464f',
  '#35705f',
  '#d9cdb8',
  '#a34a5a',
  '#5f86a8',
]
export const anybody = (seed: number): Look => {
  const r = rnd(seed)
  r()
  const p = <T>(l: Array<T>) => l[Math.floor(r() * l.length)]!
  const maybe = <T>(l: ReadonlyArray<T>): T => l[Math.floor(r() * l.length)]!
  const over = maybe([undefined, undefined, undefined, 'jacket', 'vest', 'coat', 'overall', 'suit'] as const)
  return {
    skin: p(['#f1c9a5', '#e2ab82', '#c98d63', '#a56b45', '#7c4c30', '#58351f']),
    hair: p(['#2a1d16', '#4b2f1e', '#7a4a26', '#b57a3a', '#e0b566', '#a23c1e', '#8d8f93', '#1c1c22', '#d8d4cc']),
    cut: 1 + Math.floor(r() * 8),
    top: p(TOPS),
    legs: p(['#2b3a48', '#40464f', '#4a4238', '#2c3a58', '#5a4a3a', '#6b6f78']),
    shoes: p(['#2a221c', '#4a3a2c', '#e8e4da', '#8a3a30']),
    tall: 0.92 + r() * 0.15,
    wide: 0.88 + r() * 0.3,
    over,
    overColor: over ? p(['#3a3f55', '#5a4a3a', '#2f4d4a', '#6d3740', '#4d5f8f', '#7a6a4a']) : undefined,
    glasses: r() > 0.76 ? p(['round', 'square'] as const) : undefined,
    hat: r() > 0.84 ? p(['cap', 'beanie', 'straw'] as const) : undefined,
    hatColor: p(TOPS),
    face: r() > 0.85 ? p(['beard', 'stache', 'stubble'] as const) : undefined,
  }
}
