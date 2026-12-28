// What a race is made of: items, racers, classes, the state of every kart and the events a game sends out.
import type { Vector3 } from 'three'
import type { Spot, Hazard } from './track'

export type ItemId = 'banana' | 'nut' | 'coolant' | 'feed' | 'feed3' | 'chips' | 'coating' | 'estop'
export const ITEMS: Record<ItemId, { name: string; note: string }> = {
  banana: { name: 'Banana', note: 'For scale. And for spinning people out.' },
  nut: { name: 'Homing Nut', note: 'M5, self-locking, holds a grudge.' },
  coolant: { name: 'Coolant Slick', note: 'Flood coolant: ON.' },
  feed: { name: 'Rapid Feed', note: 'G0. Do not look at the feed rate.' },
  feed3: { name: 'Triple Rapid', note: 'G0 G0 G0' },
  chips: { name: 'Chip Storm', note: 'Everybody ahead forgot their safety glasses.' },
  coating: { name: 'TiN Coating', note: 'Gold, hard, unstoppable.' },
  estop: { name: 'E-Stop', note: 'Somebody hit the big red button.' },
}

export interface Racer {
  id: string
  name: string
  what: string
  color: string
  accent: string
}
export const RACERS: Array<Racer> = [
  { id: 'hex', name: 'Hexter', what: 'Hex nut', color: '#ff3b5c', accent: '#ffd23f' },
  { id: 'mill', name: 'Millie', what: 'End mill', color: '#7c5cff', accent: '#ffc24b' },
  { id: 'drill', name: 'Twist', what: 'Drill bit', color: '#12b886', accent: '#f8f9fa' },
  { id: 'chip', name: 'Chip', what: 'Actual chip', color: '#1c9dff', accent: '#ff8a3d' },
  { id: 'bolt', name: 'Sir Bolt', what: 'Cap screw', color: '#5a68b0', accent: '#ff5fa2' },
  { id: 'sink', name: 'Countess Sink', what: 'Countersink', color: '#ff7ac6', accent: '#7cf5ff' },
  { id: 'edge', name: 'Edgar Finder', what: 'Edge finder', color: '#ffb300', accent: '#2f3e8f' },
  { id: 'burr', name: 'Burr', what: 'Never deburred', color: '#ff7b1c', accent: '#b6ff3d' },
]

export const CLASSES = [
  { name: '1 000 RPM', note: 'Finishing pass', speed: 40, skill: 0.865, assist: 0.62, band: 0.2 },
  { name: '8 000 RPM', note: 'Roughing', speed: 47, skill: 0.95, assist: 0.45, band: 0.16 },
  { name: '24 000 RPM', note: 'Chatter guaranteed', speed: 54, skill: 0.995, assist: 0.3, band: 0.11 },
]

export interface Controls {
  gas: number
  steer: number
  drift: boolean
  item: boolean
  back: boolean
}

/** Everybody drives in road coordinates: `s` along, `t` to the right, `a` the heading to the right of straight on. */
export interface Kart {
  index: number
  racer: Racer
  human: boolean
  /** Which road it is on: 0 is the main road, 1.. the forks. */
  path: number
  /** Distance along that road, mm. */
  s: number
  /** Sideways from its middle, mm. */
  t: number
  /** Angle between where it points and where the road goes. */
  a: number
  alt: number
  altV: number
  speed: number
  /** Where the wheels would touch, up there, and the travel direction. */
  pos: Vector3
  normal: Vector3
  forward: Vector3
  /** `normal` eased, for drawing. */
  up: Vector3
  /** Main road covered since the start line, mm; negative on the grid. */
  progress: number
  lap: number
  place: number
  rough: boolean
  flying: boolean
  steer: number
  /** -1, 0, 1 while drifting, how long it has been charged, and which level that is. */
  drift: number
  charge: number
  level: number
  boost: number
  boostPower: number
  spin: number
  safe: number
  slick: number
  stun: number
  chips: number
  gold: number
  trick: number
  tricked: boolean
  tow: number
  item: ItemId | null
  uses: number
  roulette: number
  /** Sideways knock, mm/s. */
  knock: number
  squash: number
  squashV: number
  yaw: number
  roll: number
  twirl: number
  lapStart: number
  laps: Array<number>
  finished: number
  skill: number
  lane: number
  think: number
  wheel: number
  /** Seconds since it went over the edge, or -1; then being carried back, seconds left. */
  falling: number
  carried: number
  sink: number
  fromPos: Vector3
  /** Which forks it takes this lap. */
  mind: number
}

export interface Thing extends Spot {
  id: number
  kind: 'banana' | 'nut' | 'coolant'
  pos: Vector3
  up: Vector3
  forward: Vector3
  owner: number
  target: number
  age: number
  life: number
  /** Height it is thrown from. */
  alt: number
}

export interface Box extends Spot {
  pos: Vector3
  up: Vector3
  forward: Vector3
  /** Seconds until it is back; 0 is there. */
  gone: number
}

export interface Mover extends Hazard {
  /** Where it is now: mm along the road and sideways, and its radius. */
  s: number
  t: number
  r: number
  on: boolean
  way: number
  phase: number
}

export type GameEvent =
  | { type: 'count'; n: number }
  | {
      type:
        | 'hop'
        | 'land'
        | 'driftStart'
        | 'driftLevel'
        | 'miniturbo'
        | 'pad'
        | 'trick'
        | 'trickLand'
        | 'hit'
        | 'slip'
        | 'wall'
        | 'pick'
        | 'roulette'
        | 'gotItem'
        | 'lap'
        | 'finish'
        | 'stall'
        | 'rocket'
        | 'fall'
        | 'carry'
        | 'shortcut'
        | 'coating'
        | 'coatingBump'
        | 'leap'
        | 'jet'
        | 'clack'
      kart: Kart
      level?: number
    }
  | { type: 'sign'; kart: Kart; name: string; note: string }
  | { type: 'bump'; kart: Kart; other: Kart; force: number }
  | { type: 'use'; kart: Kart; item: ItemId }
  | { type: 'box'; kart: Kart; box: Box }
  | { type: 'pop'; thing: Thing }
