import type { Look } from './look'
import { named } from '../ui/words'
import type { Lower, Palette, Shape, Upper } from './figure'
import type { Sort } from './frame'
import type { Way } from './moves'

/* From what somebody looks like in words (`Look`) to what has to be made. What a look leaves open is settled by a chance that comes out the same every time. */

const dice = (seed: number) => {
  let s = (Math.floor(seed) % 2147483646) + 1
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  r()
  r()
  return r
}
const hash = (s: string) => {
  let h = 7
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) % 2147483629
  }
  return h
}
const pick = <T>(r: () => number, l: ReadonlyArray<T>) => l[Math.floor(r() * l.length)]!
const light = (c: string) => {
  const n = parseInt(c.slice(1), 16)
  return (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11
}
const GRAY = ['#8d8f93', '#d8d4cc']
export interface Person {
  shape: Shape
  palette: Palette
  way: Way
  wide: number
  tall: number
}

export const person = (k: Look): Person => {
  const r = dice(hash(`${k.skin}${k.hair}${k.cut}${k.top}${k.legs}`))
  const beard = k.face
  const [a, b, c, d, e, g, h] = [r(), r(), r(), r(), r(), r(), r()]
  // Whoever is that small is a child.
  const small = !k.sort && (k.tall ?? 1) < 0.82
  const sort: Sort =
    k.sort ??
    (small
      ? 'kid'
      : beard || k.cut === 8 || k.cut === 0 || k.tie || k.hat === 'top'
        ? 'he'
        : [3, 4, 5, 9, 12, 13].includes(k.cut)
          ? 'she'
          : k.cut === 6
            ? a < 0.6
              ? 'she'
              : 'he'
            : a < 0.2
              ? 'she'
              : 'he')
  const old = k.old ?? (GRAY.includes(k.hair) && b < 0.75)
  const she = sort === 'she'
  // The same cut, a little different on everybody.
  const cut = k.sort
    ? k.cut
    : she
      ? k.cut === 1 || k.cut === 7
        ? 13
        : k.cut === 2
          ? 13
          : k.cut === 5 && c < 0.35
            ? 9
            : k.cut
      : k.cut === 1
        ? pick(r, [1, 1, 16, 11])
        : k.cut === 2
          ? pick(r, [2, 2, 15])
          : k.cut === 6 && light(k.hair) < 60
            ? pick(r, [6, 10])
            : k.cut
  const over = k.over
  const smart = over === 'suit' || !!k.tie
  const lower: Lower =
    k.lower ??
    (over === 'overall' || over === 'hivis'
      ? 'jeans'
      : smart
        ? 'trousers'
        : she
          ? pick(r, ['jeans', 'slim', 'trousers', 'skirt', 'dress', 'jeans'])
          : pick(r, ['jeans', 'trousers', 'trousers']))
  const upper: Upper =
    k.upper ??
    (smart
      ? 'shirt'
      : over === 'overall'
        ? 'tee'
        : over === 'jacket' || over === 'cardigan'
          ? she
            ? pick(r, ['blouse', 'turtle', 'tee'])
            : pick(r, ['shirt', 'shirt', 'turtle'])
          : over === 'coat'
            ? pick(r, ['sweater', 'turtle'])
            : over === 'apron' || over === 'vest'
              ? pick(r, ['shirt', 'shirt', 'tee'])
              : lower === 'dress' || lower === 'gown'
                ? pick(r, ['tee', 'blouse'])
                : she
                  ? pick(r, ['blouse', 'sweater', 'tee', 'shirt'])
                  : pick(r, ['shirt', 'tee', 'sweater', 'hoodie']))
  const robe = lower === 'dress' || lower === 'gown'
  const shape: Shape = {
    sort,
    face: k.like ?? Math.floor(d * 30),
    old,
    cut,
    upper,
    lower,
    feet:
      k.feet ??
      (over === 'overall' || over === 'hivis' || over === 'coat'
        ? 'boot'
        : smart
          ? she
            ? 'flat'
            : 'shoe'
          : robe || lower === 'skirt'
            ? pick(r, ['flat', 'flat', 'boot'])
            : she
              ? pick(r, ['sneaker', 'flat', 'boot'])
              : light(k.shoes) > 120
                ? 'sneaker'
                : pick(r, ['shoe', 'boot'])),
  }
  // Only what is there gets a name: two people who look the same are the same to whoever makes them.
  if (beard) {
    shape.beard = beard
  }
  if (over) {
    shape.over = over
  }
  if (k.hat) {
    shape.hat = k.hat
  }
  if (k.glasses) {
    shape.glasses = k.glasses
  }
  if (k.tie && upper === 'shirt') {
    shape.tie = true
  }
  if (k.scarf) {
    shape.scarf = true
  }
  if (k.bag) {
    shape.bag = k.bag
  }
  if (she && e < 0.4 && !shape.hat) {
    shape.rings = true
  }
  const one = over === 'suit' || over === 'overall'
  const dark = light(k.skin) < 110
  return {
    shape,
    palette: {
      skin: k.skin,
      hair: k.hair,
      eyes:
        k.eyes ??
        (dark
          ? pick(r, ['#4a2c18', '#3a2214', '#5c3a20'])
          : pick(r, ['#5a7f9c', '#5f8a6a', '#6b4a2c', '#7a5a34', '#4f6f8f', '#76804a'])),
      top: k.top,
      legs:
        over === 'overall' ? (k.denim ?? k.overColor ?? k.legs) : robe ? k.top : one ? (k.overColor ?? k.legs) : k.legs,
      shoes: k.shoes,
      over:
        (over === 'overall' ? k.denim : undefined) ??
        k.overColor ??
        (over === 'apron' ? '#c9a06a' : over === 'vest' ? '#2b2622' : over === 'hivis' ? '#d8e23a' : k.top),
      hat: k.hatColor ?? '#3a4a5a',
      extra: k.tie ?? k.scarf ?? '#a3425a',
      bag: k.bagColor ?? '#7a5236',
    },
    way: { old: old ? 0.8 : 0, kid: +(sort === 'kid'), she: +she, lively: g, id: h },
    wide: k.wide ?? 0.94 + b * 0.18,
    tall: (k.tall ?? 1) * (small ? 1.42 : 1),
  }
}
const SKINS = ['#f1c9a5', '#e8b890', '#e2ab82', '#c98d63', '#b57a50', '#a56b45', '#7c4c30', '#58351f']
const HAIRS = ['#2a1d16', '#4b2f1e', '#7a4a26', '#b57a3a', '#dcb06a', '#a23c1e', '#1c1c22', '#33241c']
const TOPS = [
  '#c8553d',
  '#3f7d6a',
  '#d9a441',
  '#3f6d8f',
  '#8a4a6a',
  '#e4ddce',
  '#6b7f4a',
  '#7f5fa8',
  '#d97a5a',
  '#2f4858',
  '#9cc3cf',
  '#e8c9a8',
  '#4a4f8a',
  '#b8433f',
]
const LEGS = ['#2b3a48', '#3d5273', '#4a4238', '#5a6f8c', '#6b5a44', '#38383e', '#7a6a58', '#46554a']
/** Somebody new, with all of it settled. */
const stranger = (seed: number, more: Partial<Look> = {}): Look => {
  const r = dice(seed * 7919 + 13)
  const she = more.sort ? more.sort === 'she' : r() < 0.5
  const skin = pick(r, SKINS)
  const dark = light(skin) < 125
  const old = more.old ?? r() < 0.14
  const hair = old ? pick(r, GRAY) : dark ? pick(r, ['#1c1512', '#1c1c22', '#2a1d16', '#33241c']) : pick(r, HAIRS)
  const cut =
    more.sort === 'kid'
      ? pick(r, [1, 3, 6, 7, 9, 12, 13, 2])
      : she
        ? dark
          ? pick(r, [6, 10, 12, 14, 4, 5, 9])
          : pick(r, [3, 4, 5, 9, 13, 12, 6, 5])
        : old
          ? pick(r, [8, 8, 2, 0, 15])
          : dark
            ? pick(r, [16, 1, 10, 14, 6, 0])
            : pick(r, [1, 2, 11, 7, 6, 15, 16])
  const face =
    !she && more.sort !== 'kid' && r() < 0.5
      ? pick(r, ['beard', 'stubble', 'stache', 'goatee', 'full', 'stubble'] as const)
      : undefined
  const over = r() < 0.4 ? pick(r, ['jacket', 'cardigan', 'vest', 'jacket'] as const) : undefined
  return {
    sort: she ? 'she' : 'he',
    old,
    like: Math.floor(r() * 5),
    skin,
    hair,
    cut,
    face,
    top: pick(r, TOPS),
    legs: pick(r, LEGS),
    shoes: pick(r, ['#2a221c', '#4a2f1e', '#7a5230', '#e8e2d6', '#a33b30', '#33383f']),
    over,
    overColor: over && pick(r, ['#6d4a34', '#33415a', '#55604a', '#7d4a4a', '#3a3a42', '#8a7a5c']),
    glasses: r() < 0.22 ? pick(r, ['round', 'square'] as const) : undefined,
    tall: 0.94 + r() * 0.12,
    wide: 0.92 + r() * 0.24,
    ...more,
  }
}
const SHE = new Set([
  'Dolly',
  'Collette',
  'Reema',
  'Millie',
  'Faye',
  'Carbida',
  'Gwen',
  'Nell',
  'Ingrid',
  'Yuki',
  'Priya',
  'Bronagh',
  'Abena',
  'Sigrid',
  'Wanda',
  'Philippa',
  'Rowena',
  'Hexa',
  'Rosalind',
  'Tilde',
  'Marguerite',
  'Pim',
])
/** Going by the name they have (see words.ts). */
export const isShe = (id: number) => SHE.has(named(id, 0).split(' ')[0]!)
/** Five who want to live here: all in overalls, no two alike. */
export const newcomers = (seed: number): Array<{ look: Look; seed: number }> => {
  const r = dice(seed + 5)
  const [denims, skins, cuts] = [
    ['#5a6f8c', '#8a4f3a', '#4f6b55', '#b98a3a', '#3b4252', '#7a5a78', '#c9bfae'],
    [...SKINS],
    { she: [3, 4, 5, 6, 9, 10, 12, 13, 14], he: [1, 2, 6, 7, 10, 11, 14, 15, 16] },
  ]
  const take = <T>(l: Array<T>) => l.splice(Math.floor(r() * l.length), 1)[0]!
  const first = r() < 0.5
  const called = new Set<string>()
  return [0, 1, 2, 3, 4].map((i) => {
    const she = (i % 2 === 0) === first
    let n = Math.floor(r() * 1e6)
    while (isShe(n) !== she || called.has(named(n, n).split(' ')[0]!)) {
      n++
    }
    called.add(named(n, n).split(' ')[0]!)
    const skin = take(skins)
    const dark = light(skin) < 125
    const own = cuts[she ? 'she' : 'he']
    let cut = take(own)
    while (own.length !== 0 && (dark ? [2, 3, 7, 11] : [10, 14]).includes(cut)) {
      cut = take(own)
    }
    const denim = take(denims)
    return {
      seed: n,
      look: stranger(n, {
        sort: she ? 'she' : 'he',
        old: i === 4 && r() < 0.6,
        skin,
        cut,
        denim,
        over: 'overall',
        overColor: '#5a6f8c',
        legs: '#5a6f8c',
        lower: 'jeans',
        upper: pick(
          r,
          she
            ? (['tee', 'sweater', 'turtle', 'shirt', 'tank', 'blouse'] as const)
            : (['tee', 'shirt', 'sweater', 'tank', 'hoodie', 'turtle'] as const),
        ),
        scarf: r() < 0.25 ? pick(r, ['#c8553d', '#d9a441', '#3f7d6a']) : undefined,
        bag: r() < 0.2 ? 'side' : undefined,
        feet: pick(r, ['boot', 'sneaker', 'boot'] as const),
        tall: 0.95 + r() * 0.1,
        wide: 0.94 + r() * 0.2,
      }),
    }
  })
}
