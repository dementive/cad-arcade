/* Everything that can happen up in the sky: the kinds of errand, each with its hours, weather limits and flight plan. The lists live in `errands-*.ts`. */
import { AIRCRAFT } from './errands-aircraft'
import { CITY_ERRANDS } from './errands-city'
import { FABLES } from './errands-fables'
import { LEISURE } from './errands-leisure'
import type { Draft, Skyway } from './traffic'

/** Everybody who has something to do up there: when, in what weather, and what it is. */
export interface Errand {
  id: string
  /** From when to when, by the clock. */
  hours: [number, number]
  /** How often, next to the others. */
  weight: number
  /** The most it can take, 0 to 1. */
  wind?: number
  rain?: number
  snow?: number
  /** Only flies in a storm. */
  storm?: boolean
  months?: Array<number>
  /** Seconds before it may come again. */
  rest?: number
  plan: (w: Skyway) => Generator<unknown, Draft | null, void>
}

/** Everything that can happen in the sky, in the order they are drawn from. */
export const ERRANDS: Array<Errand> = [...AIRCRAFT, ...FABLES, ...CITY_ERRANDS, ...LEISURE]
