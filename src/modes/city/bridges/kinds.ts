import type { Kind } from './span'
import { bascule, caliper, girder, swing } from './kinds-moving'
import { bamboo, boards, covered, ice, log, moon, roots, rope, trestle } from './kinds-nature'
import { deckArch, glass, stayed, suspension, tied, truss } from './kinds-steel'
import { aqueduct, stoneBridge, viaduct } from './kinds-stone'
import { blocks, chain, dial, parallel } from './kinds-toolbox'

/*
 * Every kind of bridge there is. Lengths in play units: five meters each, so a lane is 0.6 wide, a bus 0.55 high and a person 0.35.
 * `long` and `deep` say where a kind can go, `home` where it belongs, `legs` where it wants to stand. What has no legs needs none.
 */

export const KINDS: Array<Kind> = [
  stoneBridge,
  viaduct,
  aqueduct,
  truss,
  tied,
  deckArch,
  suspension,
  stayed,
  glass,
  covered,
  rope,
  moon,
  log,
  roots,
  ice,
  bamboo,
  boards,
  trestle,
  blocks,
  parallel,
  chain,
  dial,
  bascule,
  swing,
  caliper,
  girder,
]
