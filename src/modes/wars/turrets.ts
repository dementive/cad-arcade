import type { IconName } from '../../core/icons'
import { COST, powerOf, r5 } from './roster'

/** What can be bought into a slot of the shop. Three of each age: a quick one, one for crowds, one that reaches far. */

export type Job = 'quick' | 'splash' | 'long'
export type TurretId =
  | 'rivet'
  | 'bucket'
  | 'drill'
  | 'grease'
  | 'hoist'
  | 'tailstock'
  | 'jet'
  | 'air'
  | 'bar'
  | 'setter'
  | 'edm'
  | 'waterjet'
  | 'screw'
  | 'pallet'
  | 'laser'

export interface Turret {
  id: TurretId
  age: number
  job: Job
  name: string
  /** What the button says. */
  use: string
  bio: string
  cost: number
  dmg: number
  /** From the gate, in millimeters of road. */
  reach: number
  /** Seconds between two goes. */
  every: number
  /** Missile speed; 0 is there at once. */
  speed: number
  splash: number
  shove: number
  /** Through the first and into whoever is behind. */
  pierce?: boolean
}

/** What each slot costs, in order. The same in every age. */
export const SLOTS = [50, 125, 250]
/** What a turret fetches when it is sold. */
export const SELL = 0.5

const BASE: Record<Job, Omit<Turret, 'id' | 'age' | 'job' | 'name' | 'use' | 'bio'>> = {
  quick: { cost: 60, dmg: 11.6, reach: 48, every: 0.42, speed: 130, splash: 0, shove: 0 },
  splash: { cost: 95, dmg: 62, reach: 44, every: 3.6, speed: 60, splash: 7.5, shove: 8 },
  long: { cost: 115, dmg: 78, reach: 74, every: 2.7, speed: 190, splash: 0, shove: 4 },
}
type Bits = Partial<typeof BASE.quick & { pierce: boolean }>
const make = (id: TurretId, age: number, job: Job, name: string, use: string, bio: string, more: Bits = {}): Turret => {
  const k = { ...BASE[job], ...more }
  return { id, age, job, name, use, bio, ...k, cost: r5(k.cost * COST[age]), dmg: k.dmg * powerOf(age) }
}

export const TURRETS: Array<Turret> = [
  make('rivet', 0, 'quick', 'Rivet Gun', 'Fast and light', 'Meant for a fence. The fence is still in the van.'),
  make('bucket', 0, 'splash', 'Scrap Bucket', 'Slow, lands on a crowd', 'Forty pounds of swarf. Free to a good home.'),
  make('drill', 0, 'long', 'Drill Bow', 'Slow, reaches far', 'Fires 12xD drills. They wander a little.'),

  make(
    'grease',
    1,
    'quick',
    'Grease Gun',
    'Fast, and they slip',
    'Lithium. In the machine you hit one nipple in five.',
    { dmg: 9.5, speed: 105 },
  ),
  make('hoist', 1, 'splash', 'Hoist', 'Drops a vise on a crowd', 'Rated for half a ton. The vise was not asked.', {
    dmg: 116,
    every: 8,
    reach: 37,
    speed: 0,
    splash: 8,
    shove: 10,
  }),
  make('tailstock', 1, 'long', 'Tailstock Cannon', 'Far, knocks them back', 'Dead center, every time.', {
    shove: 22,
    dmg: 71,
  }),

  make('jet', 2, 'quick', 'Coolant Turret', 'A steady jet', 'Eight per cent. Somebody checks it on Fridays.'),
  make(
    'air',
    2,
    'splash',
    'Air Blast',
    'Blows a crowd back',
    'Off a very large compressor. Hold on to your drawings.',
    { dmg: 36, every: 5.2, reach: 34, speed: 0, splash: 30, shove: 36 },
  ),
  make(
    'bar',
    2,
    'long',
    'Bar Feeder',
    'Far, through two more',
    'Twelve feet of bar. Nobody looked behind the machine.',
    { pierce: true, dmg: 55, every: 2.9 },
  ),

  make(
    'setter',
    3,
    'quick',
    'Laser Tool Setter',
    'Flickers, never misses',
    'Measures you, disagrees, measures you again.',
    { speed: 0, dmg: 9.8, every: 0.36 },
  ),
  make('edm', 3, 'splash', 'Spark Eroder', 'Lightning into a crowd', 'Removes them slowly, to within a tenth.', {
    speed: 0,
    every: 3.2,
    dmg: 52,
    shove: 0,
  }),
  make('waterjet', 3, 'long', 'Waterjet', 'Far, hurts machines', 'Sixty thousand psi. Also does the dishes.', {
    speed: 0,
    every: 2.4,
    dmg: 64,
  }),

  make('screw', 4, 'quick', 'Screwdriving Robot', 'Very fast, very cheerful', 'M3. Always M3. Nobody ordered M3.', {
    every: 0.24,
    dmg: 7.0,
    speed: 170,
  }),
  make('pallet', 4, 'splash', 'Pallet Launcher', 'Three pallets at a time', 'Same day delivery. Please stand still.', {
    every: 4.4,
    dmg: 34,
    splash: 5.5,
    speed: 66,
  }),
  make('laser', 4, 'long', 'Fiber Laser', 'Far, burns a whole line', 'Twelve kilowatts. The window is for show.', {
    speed: 0,
    every: 3,
    dmg: 67,
    pierce: true,
  }),
]
export const turret = Object.fromEntries(TURRETS.map((t) => [t.id, t])) as Record<TurretId, Turret>
export const turretsOf = [0, 1, 2, 3, 4].map((a) => TURRETS.filter((t) => t.age === a))
export const JOB: Record<Job, { icon: IconName; name: string }> = {
  quick: { icon: 'lightning', name: 'Quick' },
  splash: { icon: 'explosion', name: 'Crowds' },
  long: { icon: 'crosshair', name: 'Far' },
}
/** Never past the middle of the road, however short it is. */
export const reachOf = (t: Turret, L: number) => Math.min(t.reach, L * 0.47)
/** Where the slots are, from the gate: along the road, across it (away from whoever is watching is up), and how high. */
export const SLOT_AT: Array<{ s: number; t: number; h: number }> = [
  { s: -2.4, t: -9.4, h: 19 },
  { s: -2.4, t: 9.4, h: 19 },
  { s: -3.4, t: 0, h: 25 },
]
