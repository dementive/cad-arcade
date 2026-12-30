import { Mesh, type Object3D } from 'three'
import { detail } from './kit'
import type { ArmId, Tier } from './tables'
import type { Model } from './arms/kit'
import { regret } from './arms/regret'
import { tide } from './arms/tide'
import { tuesday } from './arms/tuesday'
import { shy } from './arms/shy'
import { choir } from './arms/choir'
import { needle } from './arms/needle'

/* The six weapons as models. A model takes longer than a frame to make, so finished ones are lent out and taken back. */

export { HUE } from './arms/kit'
export type { Model } from './arms/kit'
export { holeRing } from './arms/shy'

/** The biggest ones are drawn in a little: neighbours may stand close. */
const TRIM: Partial<Record<ArmId, Partial<Record<Tier, number>>>> = {
  tide: { 3: 0.9, 4: 0.8 },
  shy: { 3: 0.93, 4: 0.93, 5: 0.82 },
  choir: { 1: 0.92, 2: 0.92, 3: 0.9, 4: 0.85 },
  needle: { 4: 0.9 },
}
/** Drawn from life for the cards, and then standing about in the world: cut a little coarser than it could be. */
const DETAIL = 0.72
/** What each mesh cast before it was lent out. */
const shadows = new WeakMap<Object3D, boolean>()
const makeArm = (id: ArmId, tier: Tier): Model => {
  detail.k = DETAIL
  const m = { regret, tide, tuesday, shy, choir, needle }[id](tier)
  detail.k = 1
  m.head.scale.setScalar(TRIM[id]?.[tier] ?? 1)
  return m
}
/** Making one takes longer than a frame, so those that are not needed any more wait for the next time. */
const spare = new Map<string, Array<Model>>()
const keys = new WeakMap<Model, string>()
export const lend = (id: ArmId, tier: Tier): Model => {
  const key = `${id}${tier}`
  const m = spare.get(key)?.pop() ?? makeArm(id, tier)
  keys.set(m, key)
  m.root.position.set(0, 0, 0)
  m.root.traverse((o) => {
    if (!(o instanceof Mesh)) {
      return
    }
    const casts = shadows.get(o) ?? o.castShadow
    shadows.set(o, casts)
    o.castShadow = casts
  })
  return m
}
export const giveBack = (m: Model) => {
  const key = keys.get(m)
  m.root.removeFromParent()
  if (key === undefined) {
    m.dispose()
    return
  }
  const list = spare.get(key) ?? []
  spare.set(key, list)
  if (list.length < 6) {
    list.push(m)
  } else {
    m.dispose()
  }
}
/** Their shapes stay, but not on a graphics chip that is gone. */
export const freeSpares = () => {
  for (const list of spare.values()) {
    for (const m of list) {
      m.dispose()
    }
  }
}
