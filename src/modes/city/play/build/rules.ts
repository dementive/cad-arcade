import { must } from '../../../../core/must'
import type { Biome } from '../../biomes/biome'
import type { Ground, Spot } from './ground'
import { type Item, local } from './item'

import { KINDS } from './pieces'
import { type Aim, type Seat, settle } from './place'
import { lookFor } from './style'
import { reachOf, type Town } from './town'
import type { IconName } from '../../../../core/icons'

/*
 * What everything thinks of everything else. A piece brings points for what is round it when it is put down, and never again.
 * The part counts as much as the neighbors: a boss, a bore, a rim, a wall, a slope is the best place for something.
 */

export type Trait =
  'boss' | 'hole' | 'pocket' | 'edge' | 'high' | 'slope' | 'water' | 'trees' | 'cliff' | 'thread' | 'land'
export interface Rule {
  base: number
  /** How far it looks. */
  reach: number
  with: Partial<Record<string, number>>
  site?: Partial<Record<Trait, number>>
  /** Where it feels at home. */
  lands?: Array<Biome>
  says: string
}
export const GROUPS: Record<string, Array<string>> = {
  homes: ['house', 'ledge', 'manor', 'cabin', 'farm', 'inn', 'hanging'],
  works: ['smithy', 'sawmill', 'tannery', 'brewery'],
  greens: ['garden', 'orchard', 'field', 'terrace'],
}
export const GROUP_NAMES: Record<string, string> = { homes: 'homes', works: 'workshops', greens: 'greenery' }

export const RULES: Record<string, Rule> = {
  house: {
    base: 1,
    reach: 6,
    with: { house: 1, well: 2, market: 3, bakery: 3, garden: 2, tannery: -4, smithy: -2 },
    says: 'Likes company',
  },
  cabin: {
    base: 1,
    reach: 6,
    with: { homes: -1, cabin: -1, sawmill: 3 },
    site: { trees: 6 },
    lands: ['redwood', 'alps', 'tundra', 'autumn'],
    says: 'Likes trees, not people',
  },
  farm: {
    base: 2,
    reach: 7,
    with: { field: 3, orchard: 3, mill: 3, farm: -2, tannery: -4 },
    lands: ['savanna', 'highland', 'rice'],
    says: 'Likes fields',
  },
  field: {
    base: 2,
    reach: 6,
    with: { field: 1, farm: 3, mill: 3, homes: -1 },
    site: { water: 2 },
    lands: ['savanna', 'rice', 'autumn'],
    says: 'Likes a farm and flat land',
  },
  orchard: {
    base: 2,
    reach: 6,
    with: { orchard: 2, farm: 3, brewery: 2, tannery: -4 },
    lands: ['blossom', 'autumn', 'highland'],
    says: 'Likes farms',
  },
  terrace: {
    base: 1,
    reach: 6,
    with: { terrace: 2, inn: 3, brewery: 2 },
    site: { slope: 8, thread: 6 },
    lands: ['highland', 'rice', 'coast'],
    says: 'Wants a slope, or a thread',
  },
  mill: {
    base: 3,
    reach: 8,
    with: { field: 2, bakery: 5, farm: 2, mill: -5, hall: -3, tower: -3, lighthouse: -3 },
    site: { edge: 6, high: 4 },
    says: 'Wants wind: near an edge',
  },
  sawmill: {
    base: 3,
    reach: 7,
    with: { cabin: 3, homes: -1, sawmill: -5 },
    site: { trees: 7, water: 4 },
    says: 'Wants trees and water',
  },
  smithy: {
    base: 3,
    reach: 7,
    with: { works: 3, market: 3, homes: -1, harbor: 4, chapel: -3 },
    site: { hole: 6 },
    lands: ['volcano', 'swarf'],
    says: 'Every bore wants deburring',
  },
  tannery: {
    base: 14,
    reach: 9,
    with: { homes: -3, works: 2, inn: -4, garden: -3, bakery: -4, bath: -6 },
    lands: ['swamp', 'swarf', 'volcano'],
    says: 'Smells. Keep it away',
  },
  brewery: {
    base: 3,
    reach: 7,
    with: { inn: 5, field: 2, well: 4, harbor: 3, brewery: -5 },
    says: 'Likes inns and wells',
  },
  well: {
    base: 2,
    reach: 6,
    with: { homes: 1, well: -5, garden: 2, tannery: -4 },
    site: { hole: 10 },
    says: 'Wants a bore',
  },
  bakery: {
    base: 2,
    reach: 7,
    with: { homes: 1, mill: 5, market: 4, bakery: -6, tannery: -4 },
    says: 'Likes homes and a mill',
  },
  market: {
    base: 2,
    reach: 8,
    with: { homes: 1, bakery: 3, smithy: 2, harbor: 5, hall: 5, market: -9 },
    says: 'Wants to be in the middle',
  },
  inn: {
    base: 3,
    reach: 7,
    with: { market: 4, harbor: 4, brewery: 4, homes: 1, inn: -5, tannery: -5 },
    site: { edge: 2 },
    says: 'Likes traffic and a view',
  },
  manor: {
    base: 2,
    reach: 7,
    with: { garden: 4, manor: -2, hall: 4, works: -4, orchard: 2 },
    site: { high: 5, boss: 5 },
    says: 'Likes gardens, looks down',
  },
  garden: {
    base: 2,
    reach: 6,
    with: { homes: 1, manor: 3, hall: 3, garden: 1, bath: 3, chapel: 3, works: -2 },
    says: 'Everybody likes it',
  },
  chapel: {
    base: 3,
    reach: 8,
    with: { homes: 1, garden: 2, chapel: -8, tannery: -4, inn: -1 },
    site: { boss: 7, high: 5 },
    says: 'Likes to be up high',
  },
  hall: {
    base: 5,
    reach: 10,
    with: { homes: 1, market: 6, monument: 5, hall: -15, tannery: -5 },
    site: { boss: 5 },
    says: 'Wants a town round it',
  },
  harbor: {
    base: 4,
    reach: 9,
    with: { market: 4, fisher: 3, lighthouse: 5, works: 2, harbor: -7 },
    site: { water: 7 },
    lands: ['coast'],
    says: 'Wants a lot of water',
  },
  fisher: {
    base: 2,
    reach: 6,
    with: { harbor: 4, fisher: 2, homes: 1, tannery: -4 },
    site: { water: 4 },
    lands: ['coast', 'swamp'],
    says: 'Likes water and a harbor',
  },
  lighthouse: {
    base: 4,
    reach: 10,
    with: { harbor: 6, fisher: 2, lighthouse: -10, observatory: -4 },
    site: { boss: 9, edge: 4, high: 5, water: 3 },
    lands: ['coast'],
    says: 'Wants the top of a boss',
  },
  tower: {
    base: 3,
    reach: 8,
    with: { tower: -4, smithy: 2, harbor: 3 },
    site: { edge: 4, high: 5, thread: 5, hole: 3 },
    says: 'Inspects bores and edges',
  },
  hanging: { base: 2, reach: 5, with: { hanging: 2, tannery: -4 }, site: { cliff: 5 }, says: 'Wants a bare wall' },
  bath: {
    base: 3,
    reach: 7,
    with: { garden: 3, homes: 1, inn: 3, bath: -7, tannery: -6 },
    site: { pocket: 9, water: 3 },
    lands: ['volcano', 'tundra', 'alps'],
    says: 'Wants the floor of a pocket',
  },
  observatory: {
    base: 4,
    reach: 9,
    with: { homes: -1, lighthouse: -4, observatory: -9, hall: 2 },
    site: { boss: 8, high: 8 },
    lands: ['desert', 'alps'],
    says: 'Wants height and darkness',
  },
  monument: {
    base: 3,
    reach: 9,
    with: { homes: 1, hall: 6, market: 4, garden: 3, monument: -12 },
    site: { boss: 4, hole: 3 },
    says: 'Likes to be looked at',
  },
}
/** A house that hangs on a wall is a house: the same card, and the same to its neighbors. */
RULES.ledge = { ...must(RULES.house, 'house'), base: 2, site: { cliff: 4 } }
export const cardOf = (kind: string) => (kind === 'ledge' ? 'house' : kind)
export const TRAITS: Record<Trait, [string, IconName]> = {
  boss: ['on a boss', 'caret-double-up'],
  hole: ['at a bore', 'circle'],
  pocket: ['in a pocket', 'square'],
  edge: ['near an edge', 'angle'],
  high: ['up high', 'mountains'],
  slope: ['on a slope', 'arrow-up-right'],
  water: ['water', 'drop'],
  trees: ['trees', 'tree-evergreen'],
  cliff: ['high on a wall', 'person-simple-hike'],
  thread: ['on a thread', 'nut'],
  land: ['this country', 'house-line'],
}

/** One reason, where it comes from, and what it is worth. */
export interface Point {
  v: number
  x: number
  y: number
  z: number
  from: number
  why: string
}

const nearSpot = (land: Ground, i: Item, kind: Spot['kind'], far: number, ok = (_s: Spot) => true) => {
  let best: Spot | null = null
  let d = far
  for (const s of land.spots) {
    if (s.kind !== kind || !ok(s) || Math.abs(s.z - i.z) > 6) continue
    const q = Math.max(0, Math.hypot(s.x - i.x, s.y - i.y) - s.r - Math.min(i.l, i.d) / 2)
    if (q < d) {
      d = q
      best = s
    }
  }
  return best
}

export const points = (town: Town, i: Item, seat: Seat | null, at: Aim | null): Array<Point> => {
  const r = RULES[i.kind]
  if (!r) return []
  const { land } = town
  const out: Array<Point> = [{ v: r.base, x: i.x, y: i.y, z: i.z + 1, from: -1, why: '' }]
  for (const o of town.near(i.x, i.y, r.reach + Math.max(i.l, i.d) / 2, i.id)) {
    // From edge to edge, more or less: a long one has more neighbors.
    if (
      Math.hypot(o.x - i.x, o.y - i.y) - reachOf(o) * 0.75 - Math.max(i.l, i.d) * 0.4 > r.reach - 1 ||
      Math.abs(o.z - i.z) > 7
    )
      continue
    let v = r.with[cardOf(o.kind)]
    if (v === undefined)
      for (const [g, list] of Object.entries(GROUPS))
        if (r.with[g] !== undefined && list.includes(o.kind)) v = r.with[g]
    if (v) out.push({ v, x: o.x, y: o.y, z: o.z + 1.6, from: o.id, why: KINDS[o.kind]!.name })
  }
  // A path goes by: one more, as for those that get theirs later.
  if (!KINDS[i.kind]!.noDoor && !KINDS[i.kind]!.thin)
    for (const w of town.waysNear(i.x, i.y, reachOf(i) + 1.9))
      if (
        w.kind === 'path' &&
        town.course(w.id)?.steps.some((q) => {
          const [u, v] = local(i, q.x, q.y)
          return Math.max(Math.abs(u) - i.l / 2, Math.abs(v) - i.d / 2) < 1.6 && Math.abs(q.z - i.z) < 0.5
        })
      ) {
        out.push({ v: 1, x: i.x, y: i.y, z: i.z + 0.8, from: -1, why: 'path' })
        break
      }
  const s = r.site ?? {}
  const add = (t: Trait, v: number, x = i.x, y = i.y, z = i.z) => {
    const n = Math.round(v)
    if (n) out.push({ v: n, x, y, z: z + 0.8, from: -1, why: TRAITS[t][0] })
  }
  if (s.boss) {
    const q = land.spots.find(
      (b) => b.kind === 'boss' && Math.abs(b.z - i.z) < 1.5 && Math.hypot(b.x - i.x, b.y - i.y) < b.r + 0.6,
    )
    if (q) add('boss', s.boss, q.x, q.y, i.z)
  }
  if (s.hole) {
    const q = nearSpot(land, i, 'hole', 2.6)
    if (q) add('hole', s.hole, q.x, q.y, q.z)
  }
  if (s.thread) {
    const q = land.spots.find((b) => b.thread && Math.hypot(b.x - i.x, b.y - i.y) < b.r + 4.5)
    if (q) add('thread', s.thread, q.x, q.y, i.z)
  }
  if (s.pocket) {
    const q = land.spots.find(
      (b) =>
        b.kind === 'pocket' &&
        Math.abs(b.z - i.z) < 1.2 &&
        land.world.top.field.plateauAt(i.x, i.y) === land.world.top.field.plateauAt(b.x, b.y),
    )
    if (q) add('pocket', s.pocket)
  }
  const mid = (a: Float32Array) => land.of(a, i.x, i.y) - Math.min(i.l, i.d) / 2
  if (s.edge) {
    const d = mid(land.brink)
    if (d < 3) add('edge', s.edge * (d < 1.2 ? 1 : 0.5))
  }
  if (s.high) add('high', s.high * land.rank(i.z))
  if (s.slope && seat) add('slope', s.slope * Math.min(1, seat.slope / 1.1))
  if (s.water) {
    let n = 0
    const all = 40
    for (let k = 0; k < all; k++) {
      const [a, q] = [k * 2.39996, r.reach * Math.sqrt((k + 0.5) / all)]
      const w = land.water(i.x + Math.cos(a) * q, i.y + Math.sin(a) * q)
      if (w === w && w < i.z + 1.5 && w > i.z - 4) n++
    }
    add('water', s.water * Math.min(1, n / all / 0.4))
  }
  if (s.trees) add('trees', s.trees * Math.min(1, town.nature.trees(i.x, i.y, r.reach, i.z) / 9))
  if (s.cliff && at?.cliff) add('cliff', s.cliff * Math.min(1, Math.min(at.cliff.top - at.cliff.foot, 60) / 16))
  if (r.lands?.includes(land.biome(i.x, i.y))) add('land', 3)
  return out
}
export const total = (p: Array<Point>) => p.reduce((s, q) => s + q.v, 0)

// ------------------------------------------------------------------ packs
export interface Pack {
  id: string
  name: string
  icon: string
  gives: Array<[string, number]>
  from: number
  needs?: 'shore' | 'cliff' | 'slope' | 'boss' | 'pocket'
}
export const PACKS: Array<Pack> = [
  {
    id: 'settle',
    name: 'Settlers',
    icon: 'house',
    gives: [
      ['house', 5],
      ['well', 1],
    ],
    from: 0,
  },
  {
    id: 'farm',
    name: 'Farmers',
    icon: 'farm',
    gives: [
      ['farm', 1],
      ['field', 4],
      ['house', 1],
    ],
    from: 0,
  },
  {
    id: 'wood',
    name: 'Woodcutters',
    icon: 'cabin',
    gives: [
      ['cabin', 3],
      ['sawmill', 1],
      ['house', 2],
    ],
    from: 0,
  },
  {
    id: 'fish',
    name: 'Fishing folk',
    icon: 'fisher',
    gives: [
      ['fisher', 3],
      ['house', 3],
    ],
    from: 0,
    needs: 'shore',
  },
  {
    id: 'bread',
    name: 'Bread',
    icon: 'mill',
    gives: [
      ['mill', 1],
      ['bakery', 1],
      ['field', 2],
      ['house', 2],
    ],
    from: 1,
  },
  { id: 'cliff', name: 'Cliff dwellers', icon: 'hanging', gives: [['hanging', 5]], from: 1, needs: 'cliff' },
  {
    id: 'trade',
    name: 'Market day',
    icon: 'market',
    gives: [
      ['market', 1],
      ['house', 3],
      ['inn', 1],
    ],
    from: 2,
  },
  {
    id: 'burr',
    name: 'Second shift',
    icon: 'smithy',
    gives: [
      ['smithy', 2],
      ['house', 3],
      ['well', 1],
    ],
    from: 2,
  },
  {
    id: 'vine',
    name: 'Vintners',
    icon: 'terrace',
    gives: [
      ['terrace', 4],
      ['inn', 1],
    ],
    from: 2,
  },
  {
    id: 'fruit',
    name: 'Orchards',
    icon: 'orchard',
    gives: [
      ['orchard', 4],
      ['farm', 1],
      ['garden', 1],
    ],
    from: 2,
  },
  {
    id: 'port',
    name: 'Waterfront',
    icon: 'harbor',
    gives: [
      ['harbor', 1],
      ['fisher', 2],
      ['house', 2],
    ],
    from: 3,
    needs: 'shore',
  },
  {
    id: 'look',
    name: 'Quality control',
    icon: 'tower',
    gives: [
      ['tower', 2],
      ['house', 3],
    ],
    from: 3,
  },
  {
    id: 'rich',
    name: 'Old money',
    icon: 'manor',
    gives: [
      ['manor', 2],
      ['garden', 3],
    ],
    from: 3,
  },
  {
    id: 'cool',
    name: 'Coolant contract',
    icon: 'tannery',
    gives: [
      ['tannery', 1],
      ['smithy', 1],
      ['house', 3],
    ],
    from: 4,
    needs: 'shore',
  },
  {
    id: 'light',
    name: 'Keeper of the light',
    icon: 'lighthouse',
    gives: [
      ['lighthouse', 1],
      ['fisher', 1],
      ['house', 3],
    ],
    from: 4,
  },
  {
    id: 'spa',
    name: 'Taking the waters',
    icon: 'bath',
    gives: [
      ['bath', 1],
      ['garden', 3],
      ['inn', 1],
    ],
    from: 4,
  },
  {
    id: 'beer',
    name: 'Closing time',
    icon: 'brewery',
    gives: [
      ['brewery', 1],
      ['inn', 1],
      ['field', 2],
      ['house', 2],
    ],
    from: 4,
  },
  {
    id: 'soul',
    name: 'Sunday',
    icon: 'chapel',
    gives: [
      ['chapel', 1],
      ['garden', 1],
      ['house', 4],
    ],
    from: 5,
  },
  {
    id: 'star',
    name: 'Stargazers',
    icon: 'observatory',
    gives: [
      ['observatory', 1],
      ['cabin', 2],
      ['orchard', 2],
    ],
    from: 6,
  },
  {
    id: 'town',
    name: 'Town charter',
    icon: 'hall',
    gives: [
      ['hall', 1],
      ['house', 4],
      ['garden', 1],
    ],
    from: 6,
  },
  {
    id: 'proud',
    name: 'First article',
    icon: 'monument',
    gives: [
      ['monument', 1],
      ['manor', 1],
      ['house', 3],
    ],
    from: 7,
  },
]
/** How far the part has come. */
export const RANKS = ['Rough stock', 'Roughed out', 'Semi-finished', 'Finished', 'Deburred', 'Inspected', 'Shipped']
export const rankOf = (packs: number) => Math.min(RANKS.length - 1, Math.floor(packs / 3))
/** Two packs in and one is somewhere; this many and the part has passed. */
export const PASS = 15
/** Points from one pack to the next. */
const stepOf = (n: number) => Math.round((8 + 3.5 * n + 0.07 * n * n) * (1 + 0.036 * n))

export interface Round {
  deck: Array<[string, number]>
  score: number
  goal: number
  from: number
  packs: number
  offer: Array<string> | null
  over: boolean
  passed: boolean
  linked: Array<number>
  dice: number
}
export const fresh = (dice: number): Round => ({
  deck: [],
  score: 0,
  goal: 0,
  from: 0,
  packs: 0,
  offer: null,
  over: false,
  passed: false,
  linked: [],
  dice,
})
/** Which packs this part has room for. */
export const fitting = (land: Ground, town: Town) => {
  const has = { shore: false, cliff: false, slope: true, boss: true, pocket: true }
  const f = land.world.top.field
  for (let i = 0; i < f.nx * f.ny; i += 7) {
    if (land.shore[i]! > 0.3 && land.shore[i]! < 1 && land.brink[i]! > 1) has.shore = true
    if (land.wall[i]! > 0 && land.wall[i]! < 0.6) has.cliff = true
  }
  if (!has.cliff) has.cliff = land.max.z - land.min.z > 6
  // Water that nothing can stand at is no shore.
  let q = 7
  const roll = () => (q = (q * 16807) % 2147483647) / 2147483647
  if (has.shore && !['fisher', 'harbor'].every((k) => seek(town, k, 1500, roll, false))) has.shore = false
  return PACKS.filter((p) => !p.needs || has[p.needs])
}
export const offerTwo = (r: Round, list: Array<Pack>, last: Array<string>): [Array<string>, number] => {
  let dice = r.dice
  const roll = () => {
    dice = (dice * 16807 + 11) % 2147483647
    return dice / 2147483647
  }
  const can = list.filter((p) => p.from <= r.packs && !last.includes(p.id))
  const out: Array<string> = []
  while (out.length < 2 && can.length) {
    // The newer ones come a little sooner.
    const w = can.map((p) => 1 + (r.packs - p.from < 3 ? 1.2 : 0) + (r.packs === 0 && p.id === 'settle' ? 9 : 0))
    let q = roll() * w.reduce((a, b) => a + b, 0)
    let k = 0
    while (k < w.length - 1 && (q -= w[k]!) > 0) k++
    out.push(can.splice(k, 1)[0]!.id)
  }
  return [out, dice]
}
export const deal = (r: Round, id: string): Round => {
  const p = PACKS.find((q) => q.id === id)!
  const deck = r.deck.map(([k, n]): [string, number] => [k, n])
  for (const [k, n] of p.gives) {
    const e = deck.find((d) => d[0] === k)
    if (e) e[1] += n
    else deck.push([k, n])
  }
  return { ...r, deck, offer: null, packs: r.packs + 1, from: r.goal, goal: r.goal + stepOf(r.packs) }
}

/** Is there room for one of these anywhere? The best of so many tries, for the bot and for the end. */
export const seek = (
  town: Town,
  kind: string,
  tries: number,
  roll: () => number,
  best: boolean,
  near = 0.7,
  round?: { x: number; y: number; r: number },
): { i: Item; v: number } | null => {
  const { land } = town
  const k = KINDS[kind]!
  const { min, max } = land
  const list = [...town.items.values()]
  let out: { i: Item; v: number } | null = null
  for (let n = 0; n < tries; n++) {
    let [x, y] = [min.x + roll() * (max.x - min.x), min.y + roll() * (max.y - min.y)]
    if (round) {
      const [a, r] = [roll() * 6.283, Math.sqrt(roll()) * round.r]
      x = round.x + Math.cos(a) * r
      y = round.y + Math.sin(a) * r
    }
    const from = !round && list.length && roll() < near ? list[Math.floor(roll() * list.length)] : null
    if (from) {
      const a = roll() * 6.283
      const r = reachOf(from) + 1 + roll() * 3.4
      x = from.x + Math.cos(a) * r
      y = from.y + Math.sin(a) * r
    } else if (k.on === 'hole' && land.spots.length && roll() < 0.5) {
      const s = land.spots[Math.floor(roll() * land.spots.length)]!
      x = s.x
      y = s.y
    }
    const turn = from && !k.round && roll() < 0.6 ? from.turn : roll() * 6.283
    let i: Item = {
      id: 0,
      kind,
      x,
      y,
      z: 0,
      turn,
      l: k.l[0],
      d: k.d[0],
      h: k.h[0],
      look: lookFor('downtown', 0),
      seed: roll(),
    }
    let at: Aim | null = null
    if (k.on === 'cliff') {
      at = cliffAt(land, x, y, roll)
      if (!at?.cliff) continue
      i = {
        ...i,
        x: at.x + (at.cliff.nx * i.d) / 2,
        y: at.y + (at.cliff.ny * i.d) / 2,
        turn: Math.atan2(at.cliff.ny, at.cliff.nx) + Math.PI / 2,
      }
    } else if (!(land.at(x, y) > -Infinity)) continue
    i = fitHole(land, i)
    const seat = settle(town, i, false, at)
    if (!seat.ok) continue
    i.z = seat.z
    const v = total(points(town, i, seat, at))
    if (!out || v > out.v) out = { i, v }
    if (!best) break
  }
  return out
}
/** From a place outward to the nearest bare wall. */
const cliffAt = (land: Ground, x: number, y: number, roll: () => number): Aim | null => {
  const a = roll() * 6.283
  let was = land.over(x, y)
  for (let t = 0.2; t < 30; t += 0.2) {
    const [px, py] = [x + Math.cos(a) * t, y + Math.sin(a) * t]
    const h = land.over(px, py)
    if (was > -Infinity && (h < was - 3.2 || !(h > -Infinity))) {
      let [gx, gy] = [0, 0]
      for (let k = 0; k < 24; k++) {
        const g = (k / 24) * 6.2832
        const q = land.over(px + Math.cos(g) * 0.7, py + Math.sin(g) * 0.7)
        if (!(q > was - 1.5)) {
          gx += Math.cos(g)
          gy += Math.sin(g)
        }
      }
      const l = Math.hypot(gx, gy)
      if (l < 0.5) return null
      const foot = h > -Infinity ? h : land.min.z
      const z = Math.max(foot + 1.6, was - 1.2 - roll() * Math.min(12, was - foot - 2.4))
      return { x: px, y: py, z, item: null, cliff: { nx: gx / l, ny: gy / l, top: was, foot } }
    }
    was = h
  }
  return null
}
/** A well takes the size of the bore it is put on. */
export const fitHole = (land: Ground, i: Item): Item => {
  if (KINDS[i.kind]!.on !== 'hole') return i
  for (const s of land.spots)
    if (s.kind === 'hole' && s.r < 3.1 && Math.hypot(s.x - i.x, s.y - i.y) < s.r + 1.8)
      return { ...i, x: s.x, y: s.y, z: s.z, l: Math.max(1.4, s.r * 2 + 0.5), d: Math.max(1.4, s.r * 2 + 0.5) }
  return i
}
