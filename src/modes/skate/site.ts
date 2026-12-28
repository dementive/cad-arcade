// Gathers what the page needs once a park is ready: its goals, orders, paint and workshop.

import type { Mesh, MeshStandardMaterial } from 'three'
import { breathe } from '../../core/Loading'
import type { Ready } from './crossing'
import { type Goal, goalsFor } from './goals'
import { graffiti, type ParkUniforms, parkUniforms } from './look'
import { Orders } from './orders'
import { type Bench, benchOf } from './shop'

/** Between two things to make: lets the page draw when it has waited long enough. */
export type Pause = () => Promise<void>
const pauses = (): Pause => {
  let since = performance.now()
  return async () => {
    if (performance.now() - since < 20) return
    await breathe()
    since = performance.now()
  }
}

/** A park with everything in it that has to be made on the page itself, ready to put up. */
export interface Site {
  park: Ready
  uniforms: ParkUniforms
  orders: Orders | null
  goals: Array<Goal>
  paint: Array<Mesh>
  /** Not in the feel lab. */
  bench: Bench | null
}
export const makeSite = async (park: Ready): Promise<Site> => {
  const pause = pauses()
  const lab = !!park.stations
  const uniforms = parkUniforms(park)
  await pause()
  const orders = lab ? null : new Orders(park)
  await pause()
  const goals = orders ? goalsFor(park, orders) : []
  await pause()
  const paint = await graffiti(park, uniforms, pause)
  const bench = lab ? null : await benchOf(park, uniforms, pause)
  return { park, uniforms, orders, goals, paint, bench }
}
export const clearSite = ({ uniforms, paint, bench }: Site) => {
  uniforms.uField.value.dispose()
  uniforms.uNoise.value.dispose()
  for (const m of paint) {
    const material = m.material as MeshStandardMaterial
    m.geometry.dispose()
    material.map?.dispose()
    material.dispose()
  }
  bench?.dispose()
}
