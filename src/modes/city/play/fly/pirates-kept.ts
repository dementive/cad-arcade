/** What the pirates game keeps and counts: the saved state, the specials, tunes and speed medals, and the shapes of what flies about. */

import { iconHtml, type IconName, type Tone } from '../../../../core/icons'
import type { Bounty } from './bounty'
import type { Gap } from './chart'
import type { Lens } from './chase'
import type { PlaneId } from './hangar-planes'
import type { Airship } from './ships'
import type { Target, Wing } from './wing'
import type { Vector3 } from 'three'
import { Color } from 'three'

export const LENS: Lens = { back: 4.7, high: 1.2, ahead: 9, fov: 58, rush: 20, lean: 0.36, tight: 5.2 }
export const [COIN, SHIELD, GAS] = [
  iconHtml('coins', 'gold', 24),
  iconHtml('shield', 'orange', 22),
  iconHtml('lightning', 'sky', 22),
]
export const MINE = new Color(5, 3.4, 1.2)
export const THEIRS = new Color(5, 1.1, 0.5)
export const SHELL = new Color(5, 2, 0.4)
export type Special = 'rockets' | 'coil' | 'flak'
export const SPECIALS: Record<
  Special,
  { name: string; price: number; wait: number; note: string; icon: IconName; tone: Tone }
> = {
  rockets: { name: 'Magnet rockets', price: 0, wait: 9, note: 'They find steel', icon: 'magnet', tone: 'rose' },
  coil: { name: 'EDM coil', price: 1400, wait: 10, note: 'Jumps to the next one', icon: 'lightning', tone: 'gold' },
  flak: { name: 'Swarf flak', price: 2200, wait: 8, note: 'Stringy, everywhere', icon: 'spiral', tone: 'steel' },
}
export type Tune = 'primer' | 'carbide' | 'coolant'
export const TUNES: Record<Tune, { icon: IconName; tone: Tone; name: string; note: string; price: Array<number> }> = {
  primer: { icon: 'paint-bucket', tone: 'orange', name: 'Primer', note: 'Thicker paint', price: [500, 1400, 3200] },
  carbide: { icon: 'diamond', tone: 'violet', name: 'Carbide', note: 'Harder rounds', price: [600, 1700, 3800] },
  coolant: { icon: 'drop', tone: 'sky', name: 'Coolant', note: 'Longer boost', price: [400, 1200, 2800] },
}
export interface Kept {
  cash: number
  earned: number
  plane: PlaneId
  own: Array<PlaneId>
  special: Special
  specials: Array<Special>
  tune: Record<Tune, number>
  done: Record<string, number>
  zones: Array<string>
  shots: Record<string, string>
  pops: number
  downs: number
  won: boolean
  secs: number
  hats: number
  /** The fastest through each narrow place. */ best: Record<string, number>
  board: Array<Bounty>
  heat: number
  paid: number
  turned: number
}
/** Medals for speed: every narrow place has four of them, and the last one wants a jet. */
export const MEDALS: Array<{ v: number; name: string; pay: number; color: string }> = [
  { v: 16.5, name: 'Bronze', pay: 60, color: '#c07a3e' },
  { v: 22, name: 'Silver', pay: 160, color: '#d5dee6' },
  { v: 27.5, name: 'Gold', pay: 400, color: '#ffc53a' },
  { v: 38, name: 'Rapid', pay: 1000, color: '#7fd0ff' },
]
export const medal = (v: number) => MEDALS.filter((m) => v >= m.v).length
export const kmh = (v: number) => `${Math.round((v * 9) / 5) * 5} km/h`
export const FRESH: Kept = {
  cash: 0,
  earned: 0,
  plane: 'burr',
  own: ['burr'],
  special: 'rockets',
  specials: ['rockets'],
  tune: { primer: 0, carbide: 0, coolant: 0 },
  done: {},
  zones: [],
  shots: {},
  pops: 0,
  downs: 0,
  won: false,
  secs: 0,
  hats: 0,
  best: {},
  board: [],
  heat: 0,
  paid: 0,
  turned: 0,
}

export interface Zone {
  name: string
  size: string
  at: Vector3
  dir: Vector3
  r: number
  path: Array<Vector3>
  mid: number
  pay: number
  gap?: Gap
  last: number
}
export interface Aim {
  p: Vector3 | (() => Vector3)
  text: string
  kind: 'fly' | 'shoot' | 'near'
}
export interface Friend extends Target {
  hurt: (n: number) => void
}
export interface Bullet {
  p: Vector3
  v: Vector3
  life: number
  foe: boolean
  dmg: number
  shell: boolean
  by: Wing | Airship | null
  /** Whizzed by the pilot once already. */
  by2?: boolean
}
export interface Rocket {
  p: Vector3
  v: Vector3
  to: Target | null
  life: number
  foe: boolean
  dmg: number
}
export interface Toy extends Target {
  color: Color
  pay: number
  job: boolean
  bob: number
  at: Vector3
  back: number
}
/** Whether a target is one of the rubber toys. */
export const isToy = (t: Target): t is Toy => 'bob' in t
/** Whether a target has a job to do for somebody: a toy that is part of one. */
export const hasJob = (t: Target): t is Toy => 'job' in t
/** Whether a target is a drone. */
export const isDrone = (t: Target): t is Drone => 'spin' in t
/** Whether a target can be hurt by what it is hit with. */
export const isFriend = (t: Target): t is Friend => 'hurt' in t && typeof t.hurt === 'function'
export interface Drone extends Target {
  v: Vector3
  hp: number
  aim: () => Target | null
  speed: number
  hurts: number
  spin: number
}
export interface Hoop {
  p: Vector3
  dir: Vector3
  r: number
}
export interface Crate {
  p: Vector3
  v: Vector3
  on: boolean
  done: boolean
}
export const HOT = new Color(1, 0.2, 0.02)
export const PALE = new Color(0.62, 0.5, 0.36)
/** Flown through: in the color of the medal. */
export const RINGS = [
  new Color(0.2, 0.26, 0.3),
  new Color(0.5, 0.2, 0.06),
  new Color(0.62, 0.68, 0.74),
  new Color(1, 0.62, 0.06),
  new Color(0.16, 0.6, 1),
]
/** Head on. A machinist calls it finding the edge. */
export const OUCH = ['Touch-off', 'Edge found', 'Zero set', 'Spindle crash', 'Wall: confirmed', 'Hard stop']
export const LAST: Array<[string, string]> = [
  ['Pirate', 'I just had it painted!'],
  ['Pirate', 'It was running a bit rough anyway.'],
  ['Pirate', 'Tell my toolbox I love it!'],
  ['Pirate', 'Floating down. Nice view.'],
  ['Pirate', 'That was a rental!'],
  ['Shim', 'One less burr.'],
  ['Shim', 'Smooth.'],
  ['Dot', 'Parachute. Good. They still owe me money.'],
]
export const ORANGE = new Color('#f08a3a')
export const TEAL = new Color('#3f9f98')
