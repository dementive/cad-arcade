/** The register of buildings: outlines, heights, who fits in, and putting one up to measure what was really built. */
import { type Mayor, quad, type Use } from '../plan/build'
import { type P2 } from './grid'
import * as H from '../places/houses'
import { type ShapeName } from '../render/shapes'
import type { Model } from '../biomes/kits'
import type { Country } from '../biomes/map'
import { nearest, type Rail } from './mapper'
import type { Building, Use as Job } from './streetmap'

/** How much bigger than drawn a building is, so that its storeys are 3 m. */
export const ZOOM = 1.4
/** Where anybody would plow. */
export const FIELDS = new Set(['downtown', 'savanna', 'autumn', 'blossom'])
export const JOB: Partial<Record<Use, Job>> = {
  industry: 'factory',
  school: 'school',
  farm: 'farm',
  square: 'civic',
  market: 'fun',
  landmark: 'fun',
  park: 'fun',
  circuit: 'fun',
}
/** Put a building in the register: outline, height, who fits in, and which way out. */
export const enrol = (
  m: Mayor,
  b: {
    use: Job
    name: string
    poly: Array<P2>
    z: number
    height: number
    room: number
    door: P2
    rail: Rail
    s?: number
  },
) => {
  const { map } = m
  const s = b.s ?? nearest(b.rail.path, ...b.door).s
  const q: Building = {
    id: map.buildings.length,
    use: b.use,
    name: b.name,
    footprint: b.poly,
    z: b.z,
    height: b.height,
    room: Math.max(1, Math.round(b.room)),
    door: { x: b.door[0], y: b.door[1], z: b.z, link: -1, s: 0 },
  }
  map.buildings.push(q)
  b.rail.pins.push({
    s,
    set: (link, at) => {
      q.door.link = link
      q.door.s = at
    },
  })
  return q
}
export interface Raised extends H.Built {
  poly: Array<P2>
  w: number
  d: number
}
/** Put a building up, measure what was really built, porch and all, and take it down again if it touches anything. */
export const putUp = (
  m: Mayor,
  x: number,
  y: number,
  z: number,
  a: number,
  zoom: number,
  put: () => H.Built,
): Raised | null => {
  const { f, level } = m
  const k = level.kit
  const mark = k.mark()
  k.at(x, y, z, a, m.rng.next(), level.spots.length, zoom)
  const own = k.base[3]
  const built = put()
  // Whatever it was made of belongs to this address: its windows light up when somebody is in.
  ;(Object.keys(k.bins) as Array<ShapeName>).forEach((n, i) => {
    const q = k.bins[n].b
    for (let j = mark[i] * 4 + 3; j < q.length; j += 4) q[j] = own
  })
  const [a0, a1, b0, b1] = k.extent(mark, x, y, a)
  const [c, s] = [Math.cos(a), Math.sin(a)]
  const [u, v] = [(a0 + a1) / 2, (b0 + b1) / 2]
  const [mx, my, w, d] = [x + u * c - v * s, y + u * s + v * c, a1 - a0, b1 - b0]
  const poly = quad(mx, my, a, w, d)
  const p = f.plateaus[f.plateauAt(x, y)]
  if (!p || Math.abs(p.z - z) > 0.6 || !m.ground(mx, my, a, w - 0.02, d - 0.02, p, 0) || m.plots.hits(poly, z)) {
    k.undo(mark)
    return null
  }
  m.take(poly, z)
  return { ...built, h: built.h * zoom, poly, w, d }
}
/** A house the way they build them in this country. */
export const local = (m: Mayor, c: Country, t: Model, x: number, y: number, z: number, a: number): Raised | null => {
  const got = putUp(m, x, y, z, a, ZOOM, () => {
    t.put(m.level.kit, x, y, z, a, ZOOM, m.rng)
    return { h: t.h }
  })
  if (got) m.nursery.note(c, t, x, y, z, a, ZOOM)
  return got
}
/** The front door of something that faces -y. */
export const doorOf = (x: number, y: number, a: number, d: number): P2 => [
  x + Math.sin(a) * (d / 2 + 0.05),
  y - Math.cos(a) * (d / 2 + 0.05),
]
