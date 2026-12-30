/** Everything with a number in it. One unit is one tile: as wide as the machine and a bit. Down is positive. */

import { must } from '../../core/must'
export const W = 64
export const H = 262
/** Samples of the ground per tile, each way. */
export const N = 8
/** Radius of the machine as far as walls are concerned. */
export const R = 0.34

export const OPEN = 0
export const STOCK = 1
/** Too close to the part to drive into: its stock falls off when the tile next door goes. */
export const SHELL = 2
/** The vise, the table and the pad. Nothing gets through. */
export const HARD = 3
export const TAP = 4
export const COOLANT = 5
export const HOT = 6
export const RUBBLE = 7
export const canDrill = (kind: number) => kind === STOCK || (kind >= COOLANT && kind <= RUBBLE)

/** Where the parts lie in the bar: one in each metal, and how big it may be. The first is just under the shop. */
export const ROOMS = [
  { top: 6, high: 25, wide: 36 },
  { top: 42, high: 37, wide: 42 },
  { top: 90, high: 41, wide: 44 },
  { top: 143, high: 45, wide: 46 },
  { top: 200, high: 41, wide: 46 },
]
/** This much of what can be got at has to be laid bare; then the rest falls off by itself. */
export const CLEAN = 0.8
/** What Deb pays for a clean one. */
export const PRIZE = [90, 750, 3600, 11000, 30000]

export interface Layer {
  name: string
  top: number
  hard: number
  color: string
  say: string
}
export const LAYERS: Array<Layer> = [
  { name: 'Machinable wax', top: 0, hard: 1, color: '#2f9a86', say: 'WAX' },
  { name: 'Aluminum 6061', top: 38, hard: 1.75, color: '#a9b4c2', say: 'ALUMINUM' },
  { name: 'Brass C360', top: 86, hard: 2.9, color: '#c9952f', say: 'BRASS' },
  { name: 'Steel 4140', top: 138, hard: 4.8, color: '#5d7090', say: 'STEEL' },
  { name: 'Titanium 6Al-4V', top: 196, hard: 7.8, color: '#8a6a86', say: 'TITANIUM' },
]
export const layerAt = (y: number) => {
  let i = LAYERS.length - 1
  while (i > 0 && y < LAYERS[i]!.top) {
    i--
  }
  return i
}

/** `shape` is which model it gets. Values are what one is worth, weights are in loads: a stock hold takes 8. */
export interface Good {
  name: string
  value: number
  weight: number
  from: number
  best: number
  to: number
  much: number
  color: string
}
export const GOODS: Array<Good> = [
  { name: 'Aluminum slug', value: 16, weight: 1, from: -8, best: 6, to: 46, much: 1.15, color: '#dfe7ef' },
  { name: 'Copper slug', value: 30, weight: 1, from: 8, best: 28, to: 62, much: 1, color: '#e8794a' },
  { name: 'Brass nut', value: 58, weight: 1.1, from: 26, best: 54, to: 88, much: 1, color: '#ffc845' },
  { name: 'Bronze bush', value: 100, weight: 1.2, from: 48, best: 78, to: 112, much: 0.9, color: '#c9763a' },
  { name: 'HSS blank', value: 175, weight: 1.2, from: 76, best: 104, to: 140, much: 1, color: '#7fa4d8' },
  { name: 'Cobalt drill', value: 300, weight: 1.3, from: 100, best: 132, to: 168, much: 0.9, color: '#d9b26a' },
  { name: 'Carbide insert', value: 520, weight: 1.4, from: 130, best: 164, to: 200, much: 1, color: '#ffd94a' },
  { name: 'Inconel slug', value: 860, weight: 1.6, from: 158, best: 192, to: 226, much: 0.9, color: '#b48cff' },
  { name: 'PCD insert', value: 1400, weight: 1.5, from: 188, best: 220, to: 262, much: 1, color: '#6ff0ff' },
  { name: 'Diamond dresser', value: 2600, weight: 1.6, from: 212, best: 252, to: 300, much: 0.6, color: '#ffffff' },
]

export type UpKey = 'drill' | 'tank' | 'hold' | 'jets' | 'armour' | 'lights'
export interface Upgrade {
  key: UpKey
  name: string
  steps: Array<{ name: string; v: number; price: number; note: string }>
}
/** Step 0 is what the machine comes with. */
export const UPGRADES: Array<Upgrade> = [
  {
    key: 'drill',
    name: 'Drill',
    steps: [
      { name: 'Hardware store bit', v: 1, price: 0, note: 'Came in a set of 99.' },
      { name: 'HSS, sharpened by Ron', v: 1.75, price: 190, note: 'Bites into aluminum.' },
      { name: 'Cobalt, 135° split point', v: 3, price: 1800, note: 'Goes through brass like brass.' },
      { name: 'Solid carbide', v: 5, price: 8000, note: 'Eats steel. Do not drop it.' },
      { name: 'Carbide, TiAlN, through coolant', v: 8.2, price: 23000, note: 'Titanium starts to listen.' },
      { name: 'The one from the locked drawer', v: 13.5, price: 65000, note: 'Signed out to you. Personally.' },
    ],
  },
  {
    key: 'tank',
    name: 'Fuel tank',
    steps: [
      { name: 'Tank, 20 L', v: 20, price: 0, note: 'Mostly full.' },
      { name: 'Tank, 30 L', v: 30, price: 170, note: 'Half as much again.' },
      { name: 'Tank, 45 L', v: 45, price: 1650, note: 'A drum with ambitions.' },
      { name: 'Tank, 66 L', v: 66, price: 7000, note: 'Was the coolant sump.' },
      { name: 'Tank, 95 L', v: 95, price: 21500, note: 'Was the other coolant sump.' },
      { name: 'Tank, 135 L', v: 135, price: 60000, note: 'Do not weld near it.' },
    ],
  },
  {
    key: 'hold',
    name: 'Hold',
    steps: [
      { name: 'Hold, 8', v: 8, price: 0, note: 'A lunch box.' },
      { name: 'Hold, 13', v: 13, price: 150, note: 'Two lunch boxes.' },
      { name: 'Hold, 20', v: 20, price: 1450, note: 'A proper chip bin.' },
      { name: 'Hold, 30', v: 30, price: 6000, note: 'A chip bin with a chip bin on top.' },
      { name: 'Hold, 44', v: 44, price: 18500, note: 'Needs the forklift, on level ground.' },
      { name: 'Hold, 62', v: 62, price: 52000, note: 'Has its own echo.' },
    ],
  },
  {
    key: 'jets',
    name: 'Thrusters',
    steps: [
      { name: 'Two air guns', v: 1, price: 0, note: 'Zip-tied open.' },
      { name: 'Shop air, 7 bar', v: 1.28, price: 150, note: 'Somebody turned the regulator.' },
      { name: 'High pressure coolant, 70 bar', v: 1.62, price: 1450, note: 'Lifts a full bin and complains less.' },
      { name: 'The big compressor', v: 2.05, price: 6000, note: 'The lights dim when you take off.' },
      { name: 'Waterjet pump', v: 2.6, price: 18500, note: '4,000 bar. Mind the ceiling.' },
      { name: 'Two spindles, no guards', v: 3.3, price: 52000, note: 'Faster up than down.' },
    ],
  },
  {
    key: 'armour',
    name: 'Armor',
    steps: [
      { name: 'Paint', v: 40, price: 0, note: 'Two coats.' },
      { name: 'Sheet metal', v: 65, price: 120, note: 'Folded, mostly on purpose.' },
      { name: 'Way covers', v: 105, price: 1150, note: 'Takes a proper knock.' },
      { name: '10 mm plate', v: 170, price: 5000, note: 'Rocks bounce. So do you.' },
      { name: 'Hardox', v: 270, price: 15000, note: 'What the bucket people use.' },
      { name: 'Surface plate, grade AA', v: 420, price: 42000, note: 'Flat to 1.5 microns. Do not scratch it.' },
    ],
  },
  {
    key: 'lights',
    name: 'Lights',
    steps: [
      { name: 'Phone torch', v: 3.1, price: 0, note: '14 % battery.' },
      { name: 'Machine lamp', v: 4.4, price: 110, note: 'See what is in the next wall.' },
      { name: 'LED strip, cool white', v: 5.9, price: 1100, note: 'Finds things before you hit them.' },
      { name: 'Inspection lamp', v: 7.6, price: 4500, note: 'Quality would like it back.' },
      { name: 'Car park floodlight', v: 9.6, price: 14000, note: 'The car park is dark now.' },
      { name: 'The sun, 1:87', v: 12, price: 39000, note: 'Wear the glasses.' },
    ],
  },
]
export type Levels = Record<UpKey, number>
export const NEW: Levels = { drill: 0, tank: 0, hold: 0, jets: 0, armour: 0, lights: 0 }
export const step = (levels: Levels, key: UpKey) => must(UPGRADES.find((u) => u.key === key)).steps[levels[key]]!
export const priceOf = (levels: Levels, key: UpKey) =>
  must(UPGRADES.find((u) => u.key === key)).steps[levels[key] + 1]?.price

export type ItemKey = 'can' | 'charge' | 'g28'
export interface Item {
  key: ItemKey
  name: string
  code: string
  cap: string
  price: (levels: Levels) => number
  most: number
  note: string
}
const tier = (l: Levels) => Object.values(l).reduce((a, b) => a + b, 0)
/** They get dearer with the machine, so they stay a decision. */
const dearer = (base: number) => (l: Levels) => Math.round((base * 1.19 ** tier(l)) / 5) * 5
export const ITEMS: Array<Item> = [
  {
    key: 'can',
    name: 'Spare fuel',
    code: 'KeyF',
    cap: 'F',
    price: dearer(35),
    most: 3,
    note: 'Half a tank, any time.',
  },
  {
    key: 'charge',
    name: 'Charge',
    code: 'KeyC',
    cap: 'C',
    price: dearer(45),
    most: 5,
    note: 'Clears a room. Also broken taps.',
  },
  {
    key: 'g28',
    name: 'G28',
    code: 'KeyG',
    cap: 'G',
    price: dearer(70),
    most: 2,
    note: 'Sends it home. Does not look.',
  },
]

/** Feel. Tiles and seconds. */
export const G = 17
export const FEEL = {
  drive: 6.2,
  driveUp: 34,
  driveDown: 40,
  air: 19,
  airMax: 7.2,
  airDrag: 1.6,
  /** Upward push at thrusters 1 with nothing on board, and how fast it may climb. */
  lift: 30,
  climb: 7.4,
  spool: 9,
  fall: 17,
  /** Landing harder than this hurts. */
  hard: 11.2,
  hurt: 2.6,
  /** Seconds for one tile of wax with the first drill. */
  dig: 0.62,
  digMin: 0.13,
  /** Above this many times too hard, the drill only squeals. */
  refuse: 2.3,
}
/** Litres per second. Better pumps and drills drink more, so a bigger tank never goes out of fashion. */
export const BURN = { idle: 0.07, drive: 0.08, drill: 0.2, lift: 0.44 }
export const burnLift = (jets: number, gary = false) => BURN.lift * jets * (gary ? 1.45 : 1)
export const burnDrill = (power: number) => BURN.drill * power ** 0.55
/** `full` is the share of the hold in use. Gary and his sockets weigh nearly two machines. */
export const liftOf = (jets: number, full: number, gary = false) =>
  (FEEL.lift * (1 + (jets - 1) * 0.55)) / (1 + 0.45 * full + (gary ? 1.85 : 0))
export const climbOf = (jets: number, full: number, gary = false) =>
  (FEEL.climb * jets ** 0.72) / (1 + 0.3 * full + (gary ? 0.45 : 0))
export const hardAt = (y: number) => {
  const i = layerAt(y)
  const end = LAYERS[i + 1]?.top ?? H
  return LAYERS[i]!.hard * (1 + 0.3 * ((y - LAYERS[i]!.top) / (end - LAYERS[i]!.top)))
}

/** Tow: a share of what is in the till, never more than a set amount per upgrade bought. */
export const towFee = (cash: number, levels: Levels) =>
  Math.round(Math.min(cash, Math.max(20, Math.min(cash * 0.25, 60 * 1.24 ** tier(levels)))))

/** Every hazard starts at its own depth, a while after the one before it. */
export const HAZARD = { coolant: 46, hot: 94, rubble: 144, tap: 200 }
