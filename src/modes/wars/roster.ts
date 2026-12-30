import type { IconName } from '../../core/icons'
import { must } from '../../core/must'
import { byId } from './maths'
/** Who fights, what they cost and what they do. Lengths in play millimeters, times in seconds. */

export type Role = 'cheap' | 'ranged' | 'heavy'
export type KindId =
  | 'apprentice'
  | 'punch'
  | 'oldhand'
  | 'handwheel'
  | 'oilcan'
  | 'kneemill'
  | 'button'
  | 'coolant'
  | 'vmc'
  | 'programmer'
  | 'probe'
  | 'trunnion'
  | 'cobot'
  | 'drone'
  | 'cell'

export interface Kind {
  id: KindId
  age: number
  role: Role
  name: string
  /** What the button says under the name. */
  use: string
  /** For the paperwork. */
  bio: string
  cost: number
  hp: number
  dmg: number
  reach: number
  /** From starting the swing to contact, and from contact to being ready again. */
  wind: number
  rest: number
  speed: number
  r: number
  mass: number
  /** Seconds before another can be hired. */
  cool: number
  /** Everybody within this of the blow. */
  splash?: number
  /** Splash is round the worker itself. */
  round?: boolean
  /** Missile speed; without one the blow lands at once. */
  shot?: number
  /** Missile goes over heads. */
  lob?: boolean
  fly?: boolean
  robot?: boolean
  /** How hard it shoves, on top of what the damage does. */
  shove?: number
  /** The upgrade, and what it costs. */
  twist: { name: string; what: string; cost: number }
}

export const COST = [1, 1.55, 2.4, 3.7, 5.7]
const POWER = [1, 1.68, 2.8, 4.65, 7.6]
/** Everybody takes this much more than the numbers below say: long enough in the fight for a crowd to build up. */
const TOUGH = 2
export const r5 = (v: number) => Math.round(v / 5) * 5

type Base = Omit<Kind, 'cost' | 'hp' | 'dmg'> & { cost: number; hp: number; dmg: number }
const scaled = (k: Base): Kind => ({
  ...k,
  cost: r5(k.cost * COST[k.age]!),
  hp: Math.round(k.hp * TOUGH * POWER[k.age]!),
  dmg: k.dmg * POWER[k.age]!,
})

const LIST: Array<Base> = [
  {
    id: 'apprentice',
    age: 0,
    role: 'cheap',
    name: 'Apprentice',
    use: 'Quick, cheap, keen',
    bio: 'Second week. Has been sent for a long weight.',
    cost: 20,
    hp: 66,
    dmg: 10,
    reach: 5,
    wind: 0.34,
    rest: 0.62,
    speed: 15,
    r: 2.1,
    mass: 1,
    cool: 1.3,
    twist: { name: 'Sent back for a sky hook', what: 'Every Apprentice gets up again once.', cost: 90 },
  },
  {
    id: 'punch',
    age: 0,
    role: 'ranged',
    name: 'Punch Thrower',
    use: 'Throws center punches',
    bio: 'Automatic center punches. The throwing is manual.',
    cost: 42,
    hp: 38,
    dmg: 10.5,
    reach: 42,
    wind: 0.5,
    rest: 1.05,
    speed: 11,
    r: 2.1,
    mass: 1,
    cool: 2.4,
    shot: 78,
    twist: { name: 'Ricochet', what: 'Every punch bounces on to a second target.', cost: 100 },
  },
  {
    id: 'oldhand',
    age: 0,
    role: 'heavy',
    name: 'Old Hand',
    use: 'Big hammer, clears a crowd',
    bio: 'Forty years in. Nine fingers. Knows what the tenth was for.',
    cost: 90,
    hp: 290,
    dmg: 34,
    reach: 7.5,
    wind: 0.85,
    rest: 1.2,
    speed: 8,
    r: 3,
    mass: 3.4,
    cool: 6,
    splash: 6.5,
    shove: 16,
    twist: {
      name: 'We have always done it this way',
      what: 'The first blow of an Old Hand hits three times as hard.',
      cost: 120,
    },
  },

  {
    id: 'handwheel',
    age: 1,
    role: 'cheap',
    name: 'Handwheel Hand',
    use: 'Swings a handwheel',
    bio: 'Never uses the power feed. It is a matter of principle.',
    cost: 20,
    hp: 72,
    dmg: 10,
    reach: 5.4,
    wind: 0.36,
    rest: 0.6,
    speed: 14.5,
    r: 2.1,
    mass: 1.1,
    cool: 1.4,
    twist: { name: 'Backlash', what: 'Every fourth swing goes all the way round and hits everybody near.', cost: 130 },
  },
  {
    id: 'oilcan',
    age: 1,
    role: 'ranged',
    name: 'Oil Can Marksman',
    use: 'Slippery shots slow them',
    bio: 'Way oil, 68 weight. Can hit a grease nipple at nine meters.',
    cost: 42,
    hp: 42,
    dmg: 9.5,
    reach: 44,
    wind: 0.42,
    rest: 1.05,
    speed: 11,
    r: 2.1,
    mass: 1,
    cool: 2.5,
    shot: 70,
    lob: true,
    twist: {
      name: 'Leaves a puddle',
      what: 'Shots leave oil on the floor. Walking on it is slow and undignified.',
      cost: 130,
    },
  },
  {
    id: 'kneemill',
    age: 1,
    role: 'heavy',
    name: 'Knee Mill',
    use: 'Tough, drills what is ahead',
    bio: '1974. Three owners, one of them reasonable.',
    cost: 95,
    hp: 350,
    dmg: 38,
    reach: 8,
    wind: 0.9,
    rest: 1.1,
    speed: 7.5,
    r: 3.6,
    mass: 5,
    cool: 7,
    splash: 5.5,
    shove: 10,
    twist: { name: 'Lock the knee', what: 'Below half health it locks everything and takes half damage.', cost: 150 },
  },

  {
    id: 'button',
    age: 2,
    role: 'cheap',
    name: 'Button Pusher',
    use: 'Fast hands, no questions',
    bio: 'Presses the green one. Has never asked about the others.',
    cost: 20,
    hp: 80,
    dmg: 9.2,
    reach: 5.6,
    wind: 0.2,
    rest: 0.4,
    speed: 16.5,
    r: 2.1,
    mass: 1,
    cool: 1.3,
    twist: { name: 'Override to 150%', what: 'Speeds up with every hit, until something stops him.', cost: 170 },
  },
  {
    id: 'coolant',
    age: 2,
    role: 'ranged',
    name: 'Coolant Gunner',
    use: 'A jet that pushes back',
    bio: '70 bar through the spindle. The spindle was optional.',
    cost: 44,
    hp: 44,
    dmg: 4.4,
    reach: 40,
    wind: 0.24,
    rest: 0.42,
    speed: 10.5,
    r: 2.2,
    mass: 1.2,
    cool: 2.6,
    shot: 110,
    shove: 3,
    twist: {
      name: 'Through-spindle',
      what: 'The jet goes through the first in line and hits the next two.',
      cost: 180,
    },
  },
  {
    id: 'vmc',
    age: 2,
    role: 'heavy',
    name: 'Machining Center',
    use: 'Walks in, closes the door',
    bio: '40 taper, 24 tools, no idea it is supposed to be bolted down.',
    cost: 100,
    hp: 400,
    dmg: 38,
    reach: 8.5,
    wind: 0.95,
    rest: 1.05,
    speed: 7,
    r: 4.2,
    mass: 7,
    cool: 8,
    splash: 6.5,
    shove: 14,
    twist: {
      name: 'Door interlock',
      what: 'The door stays shut: a third of the damage from anything thrown or sprayed.',
      cost: 200,
    },
  },

  {
    id: 'programmer',
    age: 3,
    role: 'cheap',
    name: 'Programmer',
    use: 'Slow start, then devastating',
    bio: 'Needs another ten minutes. Has needed them since Tuesday.',
    cost: 22,
    hp: 80,
    dmg: 30,
    reach: 10.5,
    wind: 1.7,
    rest: 0.9,
    speed: 13.5,
    r: 2.1,
    mass: 1,
    cool: 1.6,
    splash: 5.5,
    shove: 14,
    twist: { name: 'M99', what: 'The programme loops: every run is followed by a second one at once.', cost: 230 },
  },
  {
    id: 'probe',
    age: 3,
    role: 'ranged',
    name: 'Probe Sniper',
    use: 'Longest reach there is',
    bio: 'Repeats within one micron. So do the complaints.',
    cost: 50,
    hp: 38,
    dmg: 21,
    reach: 58,
    wind: 1.05,
    rest: 1.35,
    speed: 10.5,
    r: 2.1,
    mass: 1,
    cool: 3,
    shot: 260,
    twist: { name: 'Touch off', what: 'Three times the damage to anybody who has not been hit yet.', cost: 240 },
  },
  {
    id: 'trunnion',
    age: 3,
    role: 'heavy',
    name: 'Trunnion',
    use: 'Hits everybody around it',
    bio: 'Reaches five sides in one setup. You are on one of them.',
    cost: 105,
    hp: 530,
    dmg: 34,
    reach: 10.5,
    wind: 0.7,
    rest: 0.85,
    speed: 9.5,
    r: 4,
    mass: 6,
    cool: 8,
    splash: 12,
    round: true,
    shove: 10,
    twist: { name: 'Work holding', what: 'Every spin drags in whoever was trying to stay away.', cost: 260 },
  },

  {
    id: 'cobot',
    age: 4,
    role: 'cheap',
    name: 'Cobot',
    use: 'Better next to another Cobot',
    bio: 'Certified safe around people. The certificate has expired.',
    cost: 20,
    hp: 86,
    dmg: 11.5,
    reach: 6.4,
    wind: 0.3,
    rest: 0.5,
    speed: 15,
    r: 2.2,
    mass: 1.4,
    cool: 1.4,
    robot: true,
    twist: { name: 'Hand guiding', what: 'Cobots side by side work half as fast again.', cost: 300 },
  },
  {
    id: 'drone',
    age: 4,
    role: 'ranged',
    name: 'Pallet Drone',
    use: 'Flies, bombs from above',
    bio: 'Delivers pallets. Has not been told where.',
    cost: 52,
    hp: 38,
    dmg: 10.5,
    reach: 34,
    wind: 0.5,
    rest: 1.25,
    speed: 13,
    r: 2.4,
    mass: 1,
    cool: 2.8,
    splash: 4.5,
    shot: 60,
    lob: true,
    fly: true,
    robot: true,
    twist: {
      name: 'Return to sender',
      what: 'A Drone that is shot down lands its whole pallet on somebody.',
      cost: 310,
    },
  },
  {
    id: 'cell',
    age: 4,
    role: 'heavy',
    name: 'The Cell',
    use: 'A whole factory, on tracks',
    bio: 'Runs all night. Nobody has the password.',
    cost: 115,
    hp: 440,
    dmg: 43,
    reach: 10,
    wind: 0.8,
    rest: 1.0,
    speed: 6.5,
    r: 4.8,
    mass: 9,
    cool: 9,
    splash: 7,
    shove: 16,
    robot: true,
    twist: {
      name: 'Self-replicating',
      what: 'Builds a Cobot every twelve seconds. Free. Nobody signed for it.',
      cost: 350,
    },
  },
]

export const KINDS: Array<Kind> = LIST.map(scaled)
export const kind = byId<KindId, Kind>(KINDS)
/** Cheap, ranged, heavy of each age. */
export const CREWS: Array<[Kind, Kind, Kind]> = [0, 1, 2, 3, 4].map((a) => {
  const [cheap, ranged, heavy] = KINDS.filter((k) => k.age === a)
  return [must(cheap), must(ranged), must(heavy)]
})

/** Who has the better of whom. */
export const EDGE = 1.6
export const beats = (a: Role, b: Role) =>
  (a === 'cheap' && b === 'ranged') || (a === 'ranged' && b === 'heavy') || (a === 'heavy' && b === 'cheap')

export type SpecialId = 'taps' | 'key' | 'rapid' | 'simul' | 'dark'
interface Special {
  id: SpecialId
  name: string
  what: string
  icon: IconName
  shout: string
}
export interface Age {
  name: string
  /** XP and money it takes to get here. */
  xp: number
  cost: number
  income: number
  walls: number
  special: Special
  /** Announced when a shop gets here. */
  line: string
}
export const AGES: Array<Age> = [
  {
    name: 'Hand Tools',
    xp: 0,
    cost: 0,
    income: 14,
    walls: 8500,
    line: 'Everything is a file if you are patient.',
    special: {
      id: 'taps',
      name: 'Rain of broken taps',
      what: 'On the crowd nearest your shop',
      icon: 'cloud-rain',
      shout: 'That is every tap we broke this year!',
    },
  },
  {
    name: 'Manual Mills',
    xp: 380,
    cost: 500,
    income: 19.5,
    walls: 13000,
    line: 'Now with three axes. You turn all of them.',
    special: {
      id: 'key',
      name: 'Flying chuck key',
      what: 'Down the whole lane. Everybody falls over',
      icon: 'wrench',
      shout: 'Who left the key in the chuck?!',
    },
  },
  {
    name: 'CNC',
    xp: 1250,
    cost: 950,
    income: 28,
    walls: 20500,
    line: 'The machine does the work. You do the paperwork.',
    special: {
      id: 'rapid',
      name: 'Rapid traverse',
      what: 'A spindle crosses the lane. It does not stop',
      icon: 'arrows-horizontal',
      shout: 'G0. No clearance plane.',
    },
  },
  {
    name: 'Five-Axis',
    xp: 3100,
    cost: 1700,
    income: 41,
    walls: 32500,
    line: 'Two more axes. Four more meetings.',
    special: {
      id: 'simul',
      name: 'Simultaneous',
      what: 'All your people at double speed',
      icon: 'lightning',
      shout: 'All five axes! At once! On purpose!',
    },
  },
  {
    name: 'Lights-Out',
    xp: 6900,
    cost: 3000,
    income: 60,
    walls: 50000,
    line: 'Nobody works here any more. Output is up.',
    special: {
      id: 'dark',
      name: 'Lights out',
      what: 'Total darkness. Only robots can see',
      icon: 'moon-stars',
      shout: 'Good night.',
    },
  },
]
/** What the insurance pays, in Apprentices or whatever they are called by then, when a third of the shop is gone. */
export const CLAIM = 14
/** Seconds a special takes to be ready by itself; fighting makes it quicker. */
export const CHARGE = 75

export const powerOf = (age: number) => POWER[age]! * TOUGH * 0.9

export type PerkId = 'income' | 'walls' | 'start'
export const PERKS: Array<{
  id: PerkId
  name: string
  icon: IconName
  what: (n: number) => string
  costs: Array<number>
}> = [
  {
    id: 'income',
    name: 'Better payment terms',
    icon: 'money',
    what: (n) => `Money comes in ${n * 4}% faster`,
    costs: [50, 90, 150, 230, 330],
  },
  {
    id: 'walls',
    name: 'Thicker walls',
    icon: 'wall',
    what: (n) => `Your shop takes ${n * 10}% more`,
    costs: [40, 80, 130, 200, 290],
  },
  {
    id: 'start',
    name: 'Deposit up front',
    icon: 'bank',
    what: (n) => `Start with $${n * 25} more`,
    costs: [40, 70, 110, 170, 250],
  },
]

/** Everything a shop has bought between battles. The rivals shop from the same list. */
export interface Upgrades {
  income: number
  walls: number
  start: number
  twists: Array<KindId>
}
export const NONE: Upgrades = { income: 0, walls: 0, start: 0, twists: [] }

export type LevelId = 'easy' | 'normal' | 'hard'
export interface Level {
  id: LevelId
  name: string
  what: string
  pay: number
}
export const LEVELS: Array<Level> = [
  { id: 'easy', name: 'Prototype', what: 'They think slowly', pay: 0.8 },
  { id: 'normal', name: 'Production', what: 'They know the trade', pay: 1 },
  { id: 'hard', name: 'Aerospace', what: 'They have a checklist', pay: 1.4 },
]

const isKind = (id: string): id is KindId => KINDS.some((k) => k.id === id)
/** The counts by kind, as pairs, in the order they were first set. */
export const kindEntries = (of: Partial<Record<KindId, number>>): Array<[KindId, number]> =>
  Object.entries(of).flatMap(([id, n]): Array<[KindId, number]> => (isKind(id) ? [[id, n]] : []))
