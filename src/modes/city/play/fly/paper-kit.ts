/** What the paper-plane game keeps and counts: the shop, the saved state, orders, and the shapes of what lies about the level. */

import { iconHtml, type IconName } from '../../../../core/icons'
import type { Feature } from '../../plan/features'
import type { Lens } from './chase'
import { clamp } from './wings'
import type { Mesh } from 'three'
import { Vector3 } from 'three'

export const LENS: Lens = { back: 2.7, high: 0.62, ahead: 3.4, fov: 58, rush: 16, lean: 0.3, tight: 5 }
export const SETS = [4, 5, 5]
export const SHEETS = 14
export const Z = new Vector3(0, 0, 1)
export const DOWN = new Vector3(0, 0, -1)
export const X = new Vector3(1, 0, 0)
export const STAND = { x: 0, y: 0, z: 0 }
export const [RULER, COIN, ORDER, HEIGHT] = [
  iconHtml('ruler', 'sky', 24),
  iconHtml('coins', 'gold', 24),
  iconHtml('clipboard-text', 'orange', 20),
  iconHtml('arrow-line-up', 'sky', 24),
]
export const NEAR: Record<string, string> = {
  grass: 'grass',
  country: 'field',
  soil: 'dirt',
  roof: 'roofs',
  leaves: 'trees',
  trunk: 'trees',
  metal: 'metal',
  paving: 'sidewalk',
  street: 'street',
  deck: 'bridge',
  bridge: 'bridge',
  built: 'houses',
}
export const CRUMPLED = [
  'Into a wall',
  'Filed under: wall',
  'Flat-packed',
  'Recycled',
  'Head-on. Origami',
  'Folded once more',
]
export type Track = 'stock' | 'fold' | 'clip' | 'trim' | 'wax' | 'band' | 'arm'
interface Line {
  id: Track
  name: string
  icon: IconName
  steps: Array<[label: string, price: number]>
}
export const SHOP: Array<Line> = [
  {
    id: 'stock',
    name: 'Paper',
    icon: 'file',
    steps: [
      ['Card', 220],
      ['Foil', 1100],
      ['Titanium sheet', 5200],
    ],
  },
  {
    id: 'fold',
    name: 'Fold',
    icon: 'paper-plane-tilt',
    steps: [
      ['Longer glide', 140],
      ['Wider wings', 520],
      ['Winglets', 1700],
      ['The Albatross', 4600],
    ],
  },
  {
    id: 'arm',
    name: 'Arm',
    icon: 'barbell',
    steps: [
      ['Follow through', 80],
      ['Shoulder in it', 320],
      ['Torque spec', 1100],
      ['Full send', 3200],
    ],
  },
  {
    id: 'trim',
    name: 'Trim',
    icon: 'scissors',
    steps: [
      ['Tabs', 120],
      ['Two degrees', 480],
      ['Deburred edges', 1700],
    ],
  },
  {
    id: 'clip',
    name: 'Paper clip',
    icon: 'paperclip',
    steps: [
      ['On the nose', 100],
      ['Two of them', 450],
      ['Tungsten', 1900],
    ],
  },
  {
    id: 'band',
    name: 'Rubber band',
    icon: 'infinity',
    steps: [
      ['1 burst', 400],
      ['2 bursts', 900],
      ['3 bursts', 2100],
      ['4 bursts', 4400],
    ],
  },
  {
    id: 'wax',
    name: 'Wax',
    icon: 'drop',
    steps: [
      ['Rainproof', 300],
      ['Skips on water', 1500],
    ],
  },
]
export type Kept = Record<Track, number> & {
  cash: number
  earned: number
  throws: number
  sheets: Array<number>
  from: number
  open: Array<number>
  best: number
  bestPay: number
  done: boolean
  hats: number
  orders: Array<Order>
  filled: number
  air: number
  gaps: number
  seen: number
  /** How far the best throw from each roof got, and where to. */ flags: Record<
    number,
    { x: number; y: number; z: number; far: number }
  >
  /** Which revision of the drawing is out there. */ rev: number
}
export const FRESH: Kept = {
  stock: 0,
  fold: 0,
  arm: 0,
  trim: 0,
  clip: 0,
  band: 0,
  wax: 0,
  cash: 0,
  earned: 0,
  throws: 0,
  sheets: [],
  from: 0,
  open: [0],
  best: 0,
  bestPay: 0,
  done: false,
  hats: 0,
  orders: [],
  filled: 0,
  air: 0,
  gaps: 0,
  seen: 0,
  flags: {},
  rev: 0,
}

export interface Order {
  what:
    | 'far'
    | 'long'
    | 'nuts'
    | 'brush'
    | 'blown'
    | 'gaps'
    | 'tight'
    | 'lifts'
    | 'gap'
    | 'land'
    | 'mult'
    | 'climb'
    | 'skim'
    | 'fast'
  n: number
  pay: number
  id?: number
  text: string
  /** Throws it has been waiting. */ age?: number
}
export const tired = (l: Lift) => 1 - clamp(((l.used ?? 0) - (l.long ?? 7)) / 5)
/** What a flag is worth. */
export const FLAGS: Array<[far: number, color: string]> = [
  [0, '#f4eedd'],
  [150, '#c07a3e'],
  [300, '#d5dee6'],
  [600, '#ffc53a'],
  [1200, '#7fd0ff'],
]
export interface Blower {
  p: Vector3
  dir: Vector3
  r: number
  /** Where it blows to. */ to: Vector3
  at: number
  done: boolean
}
export interface Lift {
  x: number
  y: number
  z: number
  r: number
  high: number
  push: number
  kind: string
  /** How many seconds it carries somebody in one throw. */ long?: number
  /** How long somebody rode it in this throw: it lasts some seconds. */ used?: number
}
export interface Target {
  at: Vector3
  r: number
  name: string
  pay: number
  from: number
  beaten: boolean
}
export interface Lost {
  at: Vector3
  text: string
  feature?: Feature | undefined
  mesh: Mesh
  got: boolean
  set: number
}

/** One throw. */
export const flightOf = () => ({
  far: 0,
  time: 0,
  nuts: 0,
  gaps: 0,
  tight: 0,
  lifts: 0,
  mult: 1,
  pay: 0,
  bonus: 0,
  sheets: 0,
  through: new Set<number>(),
  land: '',
  target: null as Target | null,
  bull: false,
  climb: 0,
  low: 1e9,
  skim: 0,
  fast: 0,
  brush: 0,
  blown: 0,
})
export type Flight = ReturnType<typeof flightOf>

export const CAPTION: Array<[RegExp, Array<string>]> = [
  [
    /thread/,
    ['Threads. Somebody did use a gauge', 'Class 3B. It was a long night', 'Right-hand. Do not ask how we know'],
  ],
  [
    /through hole/,
    ['THRU, and so were you', 'Drilled, reamed, flown through', 'It goes all the way. It was on the drawing'],
  ],
  [
    /hole|bore/,
    ['Blind hole. It did not see you coming', 'Flat bottom. The drill disagreed', 'Depth to full diameter, allegedly'],
  ],
  [
    /pocket|slot/,
    ['Corner radius: whatever the tool was', 'Pocket floor, ±nothing', 'Leave 0.2 for finishing. Nobody did'],
  ],
  [/boss|shaft/, ['Boss. The other kind', 'Turned between two arguments', 'Concentric to something']],
  [/wall|rib/, ['Thin wall. Please do not lean on it', 'Perpendicular, on a good day', 'Rib. Medium rare']],
  [/chamfer|fillet|slope/, ['Break all edges. All of them', 'C0.5, by feel', 'Radius by file']],
  [
    /./,
    [
      'Surface finish: yes',
      'See note 7. There is no note 7',
      'Third angle, first try',
      'Revision cloud with a silver lining',
      'Tolerance block. It was on the drawing',
    ],
  ],
]
