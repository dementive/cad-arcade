import { hash } from '../../sim/geom'
import type { World } from '../map'
import { type Clothes, type Pack, pack, type Ride } from './index'

/*
 * Who belongs to which biome: what a vehicle that lives somewhere looks like, and what the people there have on.
 * The answer depends on where they are at home and on their number, never on where they are now: nobody changes on the way.
 */

/** The pack of the biome at a spot, if it has been fetched. */
const packAt = (w: World, x: number, y: number, z: number): Pack | undefined =>
  w.zones.length !== 0 ? pack(w.at(x, y, z)) : undefined

/** The model for a vehicle whose home is here, or null for the city's own. In town those are the locals, and a patrol car or a hot dog on wheels is one in thirty. */
export const rideAt = (w: World, v: { id: number; kind: string; x: number; y: number; z: number }): Ride | null => {
  const from = packAt(w, v.x, v.y, v.z)
  if (!from || hash(v.id, 41) > (from.kit.biome === 'downtown' ? 0.035 : 0.65)) {
    return null
  }
  const list = from.rides.filter((r) => r.as === v.kind)
  if (list.length === 0) {
    return null
  }
  let n = hash(v.id, 43) * list.reduce((q, r) => q + r.weight, 0)
  return list.find((r) => (n -= r.weight) < 0) ?? list[0]!
}
export const paintOf = (r: Ride, id: number) => r.colors[Math.floor(hash(id, 11) * r.colors.length)]!

export interface Outfit {
  shirt: string
  hat: Clothes['hats'][number] | null
  color: string
}
/** What somebody who lives here wears, or null for what everybody wears in town. */
export const outfitAt = (w: World, id: number, x: number, y: number, z: number, share = 0.75): Outfit | null => {
  const c = packAt(w, x, y, z)?.clothes
  if (!c || hash(id, 47) > share) {
    return null
  }
  let n = hash(id, 53)
  const hat = c.hats.find((h) => (n -= h.share) < 0) ?? null
  return {
    shirt: c.shirts[Math.floor(hash(id, 31) * c.shirts.length)]!,
    hat,
    color: hat ? hat.colors[Math.floor(hash(id, 59) * hat.colors.length)]! : '#ffffff',
  }
}
