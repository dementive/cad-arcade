/** Numbers of the game. Lengths in u (see route.ts), times in seconds. No three.js in here: the checks run it in Node. */

export type ArmId = 'regret' | 'tide' | 'tuesday' | 'shy' | 'choir' | 'needle'
export const ARMS: Array<ArmId> = ['regret', 'tide', 'tuesday', 'shy', 'choir', 'needle']

/** Levels 1 to 4, then the two final forms. */
export type Tier = 0 | 1 | 2 | 3 | 4 | 5

export interface Stat {
  /** To get here from the one before; both final forms come from tier 3. */
  cost: number
  range: number
  reload: number
  dmg: number
  /** Splash radius, pull radius or hop length. */
  area?: number
  /** Damage to those near the target. */
  splash?: number
  /** Targets, hops or dots. */
  many?: number
  /** Push back, in u. */
  push?: number
  /** Seconds away, or held. */
  hold?: number
  /** Speed left, 0..1, and for how long. */
  slow?: number
  slowFor?: number
  /** Goes through armor. */
  pierce?: boolean
  /** Works all the time on everything near. */
  aura?: boolean
}

/** Whatever changes from one level to the next is what SPECS in words.ts bolts on for it. */
export const STATS: Record<ArmId, Array<Stat>> = {
  regret: [
    { cost: 240, range: 3.4, reload: 1.5, dmg: 16, splash: 12, area: 1.15 },
    { cost: 190, range: 3.4, reload: 1.5, dmg: 29, splash: 22, area: 1.3 },
    { cost: 380, range: 3.9, reload: 1.5, dmg: 52, splash: 39, area: 1.4 },
    { cost: 720, range: 3.9, reload: 1.15, dmg: 78, splash: 57, area: 1.65 },
    { cost: 1700, range: 4.3, reload: 1.1, dmg: 100, splash: 82, area: 3 },
    { cost: 1700, range: 4.4, reload: 1.15, dmg: 500, splash: 0, area: 0, pierce: true },
  ],
  tide: [
    { cost: 280, range: 3, reload: 6.5, dmg: 7, push: 2.6 },
    { cost: 220, range: 3, reload: 6.5, dmg: 14, push: 3.5 },
    { cost: 400, range: 3.6, reload: 6.5, dmg: 28, push: 3.5 },
    { cost: 700, range: 3.6, reload: 4.8, dmg: 42, push: 4.8 },
    { cost: 1500, range: 5.2, reload: 13, dmg: 260, push: 13 },
    { cost: 1500, range: 3.6, reload: 0.25, dmg: 14, slow: 0.42, slowFor: 0.4, aura: true },
  ],
  tuesday: [
    { cost: 200, range: 3.4, reload: 2.3, dmg: 3, many: 1, hold: 0.8, slow: 0.5, slowFor: 2.3 },
    { cost: 180, range: 3.4, reload: 2.3, dmg: 6, many: 2, hold: 0.8, slow: 0.5, slowFor: 2.5 },
    { cost: 340, range: 3.9, reload: 2.3, dmg: 10, many: 3, hold: 0.8, slow: 0.5, slowFor: 2.8 },
    { cost: 620, range: 3.9, reload: 1.8, dmg: 10, many: 5, hold: 1, slow: 0.4, slowFor: 3 },
    { cost: 1500, range: 4.4, reload: 1.6, dmg: 24, many: 4, hold: 0.9, slow: 0.5, slowFor: 2.5, push: 18 },
    { cost: 1500, range: 4.2, reload: 0.25, dmg: 3, slow: 0.38, slowFor: 0.5, aura: true },
  ],
  shy: [
    { cost: 320, range: 3, reload: 8, dmg: 9, area: 1.7, many: 1, hold: 2.2 },
    { cost: 240, range: 3, reload: 8, dmg: 17, area: 1.8, many: 1, hold: 2.8 },
    { cost: 420, range: 3.6, reload: 8, dmg: 32, area: 1.9, many: 1, hold: 2.8 },
    { cost: 760, range: 3.6, reload: 6.4, dmg: 50, area: 2.5, many: 1, hold: 2.8 },
    { cost: 1800, range: 4, reload: 5.8, dmg: 75, area: 2.5, many: 2, hold: 3.2 },
    { cost: 1800, range: 3.6, reload: 6.4, dmg: 720, area: 2.8, many: 1, hold: 2.2 },
  ],
  choir: [
    { cost: 260, range: 3.3, reload: 1, dmg: 9, many: 3, area: 2 },
    { cost: 210, range: 3.3, reload: 1, dmg: 15, many: 4, area: 2.1 },
    { cost: 400, range: 3.8, reload: 1, dmg: 25, many: 5, area: 2.2 },
    { cost: 740, range: 3.8, reload: 1, dmg: 37, many: 7, area: 2.4 },
    { cost: 1800, range: 4.2, reload: 1, dmg: 46, many: 16, area: 3 },
    { cost: 1700, range: 4.6, reload: 1.5, dmg: 520, many: 1, area: 0, pierce: true },
  ],
  needle: [
    { cost: 290, range: 6.5, reload: 2.2, dmg: 30 },
    { cost: 230, range: 6.5, reload: 2.2, dmg: 52 },
    { cost: 420, range: 7.8, reload: 2.2, dmg: 92 },
    { cost: 780, range: 7.8, reload: 1.7, dmg: 134 },
    { cost: 1900, range: 99, reload: 1.7, dmg: 460, pierce: true },
    { cost: 1800, range: 8.4, reload: 0.25, dmg: 52 },
  ],
}
/** Beats of the music: the choir fires on them. */
export const BEAT = 0.5
/** What reaches things that fly, and how well. Of the timeline weapons only the railcannon does. */
export const AIR: Record<ArmId, number> = { regret: 0, tide: 0, tuesday: 1, shy: 0, choir: 1.6, needle: 1.5 }
/** How much armor counts against a weapon, where it is not all of it. Lightning finds its way in. */
export const THROUGH: Partial<Record<ArmId, number>> = { choir: 0.5 }
/** What each jump of lightning is worth when it has run out of aliens. */
export const LEFTOVER = 0.2

export type AlienId = 'grey' | 'marine' | 'blob' | 'bit' | 'saucer' | 'cloak' | 'tripod' | 'mother'
export interface Kind {
  hp: number
  speed: number
  /** Taken off every hit that does not pierce. */
  armor: number
  cash: number
  /** Lives when it gets through. */
  leak: number
  /** Half its width, in u. */
  size: number
  fly?: boolean
  boss?: boolean
}
export const KINDS: Record<AlienId, Kind> = {
  grey: { hp: 20, speed: 1.6, armor: 0, cash: 7, leak: 1, size: 0.3 },
  marine: { hp: 56, speed: 1.1, armor: 6, cash: 18, leak: 1, size: 0.38 },
  blob: { hp: 80, speed: 1.25, armor: 0, cash: 14, leak: 2, size: 0.45 },
  bit: { hp: 18, speed: 1.6, armor: 0, cash: 4, leak: 1, size: 0.25 },
  saucer: { hp: 44, speed: 1.75, armor: 0, cash: 15, leak: 1, size: 0.42, fly: true },
  cloak: { hp: 40, speed: 1.4, armor: 0, cash: 15, leak: 1, size: 0.3 },
  tripod: { hp: 1900, speed: 0.66, armor: 7.5, cash: 260, leak: 8, size: 0.8, boss: true },
  mother: { hp: 1600, speed: 0.66, armor: 1.5, cash: 500, leak: 12, size: 1.1, fly: true, boss: true },
}

export interface Group {
  kind: AlienId
  count: number
  /** Between one and the next. */
  gap: number
  /** After the start of the wave. */
  at: number
}
export const WAVES = 30
const g = (kind: AlienId, count: number, gap: number, at = 0): Group => ({ kind, count, gap, at })
const BOOK: Array<Array<Group>> = [
  [g('grey', 8, 1)],
  [g('grey', 14, 0.8)],
  [g('grey', 10, 0.8), g('marine', 3, 2, 4)],
  [g('grey', 26, 0.36)],
  [g('saucer', 5, 1.7), g('grey', 12, 0.7, 3)],
  [g('marine', 8, 1.3), g('grey', 12, 0.6, 5)],
  [g('blob', 7, 1.7)],
  [g('cloak', 8, 1.1), g('grey', 16, 0.5, 4)],
  [g('saucer', 9, 1.1), g('marine', 8, 1.3, 2)],
  [g('tripod', 1, 1), g('grey', 20, 0.7, 5)],
  [g('grey', 46, 0.24)],
  [g('marine', 11, 1.1), g('blob', 6, 1.7, 5)],
  [g('saucer', 9, 1), g('cloak', 9, 1, 3)],
  [g('blob', 15, 1)],
  [g('marine', 16, 0.85), g('grey', 36, 0.3, 4)],
  [g('cloak', 15, 0.75), g('saucer', 8, 1.2, 3)],
  [g('grey', 74, 0.18)],
  [g('blob', 12, 1), g('marine', 15, 0.9, 3)],
  [g('saucer', 18, 0.7), g('grey', 30, 0.4, 3)],
  [g('mother', 1, 1), g('saucer', 10, 1.3, 6)],
  [g('marine', 30, 0.55), g('cloak', 16, 0.6, 5)],
  [g('blob', 24, 0.65), g('saucer', 14, 0.8, 4)],
  [g('grey', 100, 0.14), g('marine', 12, 1, 5)],
  [g('cloak', 34, 0.4), g('blob', 14, 0.9, 5)],
  [g('tripod', 2, 9), g('marine', 28, 0.6, 4)],
  [g('saucer', 38, 0.42), g('grey', 50, 0.24, 4)],
  [g('blob', 34, 0.5), g('marine', 26, 0.6, 5)],
  [g('cloak', 34, 0.38), g('saucer', 26, 0.5, 4), g('grey', 40, 0.3, 8)],
  [g('marine', 44, 0.38), g('grey', 90, 0.16, 5)],
  [g('mother', 2, 16, 1), g('tripod', 2, 13, 3), g('grey', 80, 0.22, 7), g('saucer', 18, 0.8, 14)],
]
/** After the thirtieth it goes on for as long as you do. */
export const waveOf = (n: number): Array<Group> => {
  if (n <= BOOK.length) {
    return BOOK[n - 1]!
  }
  const k = n - WAVES
  if (n % 10 === 0) {
    return [
      g('mother', 1 + Math.floor(k / 20), 14),
      g('tripod', 2 + Math.floor(k / 10), 9, 3),
      g('grey', 70 + k * 2, 0.2, 6),
    ]
  }
  const pairs: Array<[AlienId, AlienId]> = [
    ['grey', 'marine'],
    ['blob', 'saucer'],
    ['cloak', 'marine'],
    ['grey', 'blob'],
    ['saucer', 'cloak'],
    ['marine', 'blob'],
  ]
  const [a, b] = pairs[k % pairs.length]!
  const many = (id: AlienId) => Math.round((id === 'grey' ? 76 : 24) * (1 + k * 0.03))
  return [g(a, many(a), a === 'grey' ? 0.16 : 0.4), g(b, many(b), b === 'grey' ? 0.16 : 0.45, 5)]
}
/** Health, compared with the first wave. */
export const tough = (n: number, kind = 1) => {
  // The first dozen waves are for finding out how it all works.
  const learn = Math.min(1, (n - 1) / 12)
  return hard(n) * (0.8 + 0.2 * learn) * (n < 2 ? 1 / 0.8 : 1 + (kind - 1) * (kind > 1 ? learn : 1))
}
const hard = (n: number) => 1 + (n - 1) * 0.07 + 0.0102 * (n - 1) ** 2 + (n > WAVES ? 1.115 ** (n - WAVES) * 6 - 6 : 0)
export const armorOf = (n: number) => 1 + (n - 1) * 0.085
/** Cash for getting through a wave. */
export const bonus = (n: number) => 130 + n * 13
export const LIVES = 20
export const CASH = 700
