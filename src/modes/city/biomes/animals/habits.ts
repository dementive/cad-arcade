import type { Pose } from './cast'
import type { Around, Being, Herd, Way } from './mind'
import type { Trunk } from './terrain'
import { coop, crow, plop, rummage, wallow } from './habits-farm'
import { dive, flock, herd, hover, round } from './habits-field'
import { climb, lurk, ride } from './habits-tree'

/*
 * What only one kind does: up a tree, along on somebody's back, round the hill one way. Everything else they do like everybody, in mind.ts;
 * a habit steps in at a few places there and says true where it has taken care of things itself.
 */
export type HabitName =
  | 'climb'
  | 'lurk'
  | 'ride'
  | 'wallow'
  | 'coop'
  | 'plop'
  | 'crow'
  | 'hover'
  | 'rummage'
  | 'herd'
  | 'flock'
  | 'dive'
  | 'round'

export interface Habit {
  /** Once, before anything else. */
  begin?: (h: Herd) => void
  /** All of them together, every time. */
  live?: (h: Herd, dt: number, around: Around) => void
  /** Time to go somewhere. */
  go?: (h: Herd, around: Around) => boolean
  /** One of them, every time. */
  step?: (h: Herd, b: Being, dt: number, around: Around) => boolean
  /** One of them is done with what it was doing. */
  next?: (h: Herd, b: Being, around: Around) => boolean
  flee?: (h: Herd, from: { x: number; y: number; z: number }, around: Around) => boolean
  /** To where they hide. */
  home?: (h: Herd, b: Being, run: boolean) => boolean
  draw?: (h: Herd, b: Being, p: Pose, time: number) => void
}
/** Something one of them, or all of them, are in the middle of. */
export interface Job {
  what: string
  t: number
  trunk?: Trunk
  host?: Being
  a?: number
  from?: [number, number, number]
  z?: number
  to?: number
  v?: [number, number, number]
  way?: Way
  lift?: number
}

export const HABITS: Record<HabitName, Habit> = {
  climb,
  lurk,
  ride,
  wallow,
  coop,
  plop,
  crow,
  hover,
  rummage,
  herd,
  flock,
  dive,
  round,
}
