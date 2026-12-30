// Chooses which sim class a tune needs.

import { OldSim } from './old'
import type { Park } from './park'
import { Sim } from './sim'
import type { Toys } from './toys'
import { compile, type Feel, PRESETS } from './tune'

/** The sim the tune asks for: `OldSim` when its `classic` knob is on, the regular `Sim` otherwise. */
export const makeSim = (park: Park, toys?: Toys, k: Feel = compile(PRESETS['Arcade'])) =>
  k.classic !== 0 ? new OldSim(park, toys, k) : new Sim(park, toys, k)
