import type { Biome } from '../../biomes/biome'
import { channel, GRASS, type Mayor } from '../../plan/build'
import { contours, type P2, type Plateau, smoothLoop } from '../../streets/grid'
import { hills } from '../../ground/hills'
import { Mapper } from '../../streets/mapper'
import { type Want, wild } from '../../ground/nature'
import type { Steps } from '../../plan/pace'
import { canals, land, moat, sizeOf, stream } from '../../places/places'
import { noStreets } from '../../streets/streetplan'

/*
 * The part before anybody came: ground, water, woods and weather of its own, and room. No streets, no houses, nothing anybody made.
 */

/** One or two big things a country, and none of them made by hand. */
const SIGHTS: Record<Biome, Array<Want>> = {
  downtown: ['lake', 'giant', 'hill'],
  alps: ['mount', 'lake'],
  desert: ['mesa', 'arch', 'lake'],
  savanna: ['lake', 'hill'],
  jungle: ['giant', 'lake', 'hill'],
  swamp: [],
  coast: ['lake', 'hill'],
  blossom: ['hill', 'lake'],
  autumn: ['hill', 'lake'],
  tundra: ['berg', 'lake'],
  redwood: ['lake'],
  rice: ['hill', 'lake'],
  highland: ['hill', 'lake'],
  volcano: ['volcano', 'geyser'],
  glow: ['lake', 'hill'],
  swarf: ['heap', 'lake'],
}
const ring = (x: number, y: number, r: number, n = 60) =>
  Array.from({ length: n }, (_, i): P2 => [
    x + Math.cos((i / n) * Math.PI * 2) * r,
    y + Math.sin((i / n) * Math.PI * 2) * r,
  ])

/** Grass from wall to wall, and what grows on it. */
function* country(m: Mayor, p: Plateau): Steps {
  const { f, level, rng } = m
  level.served.add(p.id)
  for (let y = p.y0; y <= p.y1; y++)
    for (let x = p.x0; x <= p.x1; x++) {
      const n = x + f.nx * y
      if (f.comp[n] === p.id + 1) m.lot[n] = f.dist[n]! - 0.12
    }
  const z = p.z + 0.08
  level.plates.add(
    contours(
      f,
      m.laid((n) => (f.comp[n] === p.id + 1 && !m.wet[n] ? m.lot[n]! : -1)),
      0,
      m.round(p),
    ),
    z,
    GRASS,
    p.step ? 1.75 : 0.08,
    2,
    '#a89a80',
  )
  yield
  if (!p.step && p.inradius > 1.7)
    yield* wild(m, {
      box: p,
      z,
      open: (n) => (f.comp[n] === p.id + 1 ? 1 : 0),
      sheltered: p.walled > 0.6,
      place: -1,
      size: sizeOf(m, p),
    })
  // On a narrow one a tree here and there, and room between them.
  else
    for (let i = 0; i < p.area * 0.12; i++) {
      const [x, y, s] = [rng.range(f.px(p.x0), f.px(p.x1)), rng.range(f.py(p.y0), f.py(p.y1)), rng.range(0.5, 1)]
      if (f.plateauAt(x, y) === p.id && m.claim(x, y, 0, s * 0.42, s * 0.42, p, 0.12))
        m.nursery.tree(x, y, z, s, rng.chance(0.25))
    }
}

/** A pocket that has rained full, with a beach all round. */
const mere = (m: Mayor, p: Plateau) => {
  const { f, level } = m
  const shore = Math.min(3.4, p.inradius * 0.36)
  const own = (n: number) => f.comp[n] === p.id + 1
  const rim = (n: number) =>
    own(n)
      ? f.dist[n]! - shore - 0.6 * Math.sin(f.px(n % f.nx) * 0.45) - 0.5 * Math.cos(f.py(Math.floor(n / f.nx)) * 0.38)
      : -1
  const cells: Array<number> = []
  for (let y = p.y0; y <= p.y1; y++)
    for (let x = p.x0; x <= p.x1; x++) {
      const n = x + f.nx * y
      if (rim(n) > 0) cells.push(n)
    }
  const loops = contours(f, rim, 0, p).map((l) => smoothLoop(l, 3))
  if (!loops.length || cells.length < 60) return false
  level.served.add(p.id)
  for (const n of cells) m.occ[n] = m.wet[n] = 1
  level.plates.add(
    contours(
      f,
      m.laid((n) => (own(n) ? Math.min(f.dist[n]!, 0.3 - rim(n)) : -1)),
      0,
      m.round(p),
    ),
    p.z + 0.1,
    GRASS,
    0,
    2,
  )
  level.plates.add(
    contours(f, (n) => (own(n) ? Math.min(rim(n) + 0.7, 0.45 - rim(n)) : -1), 0, p),
    p.z + 0.115,
    '#e0cf9f',
    0,
    2,
  )
  level.waters.push({
    loops,
    z: p.z + 0.14,
    area: cells.length * f.c * f.c,
    center: p.spot,
    river: false,
    plateau: p.id,
    cells,
  })
  for (let i = 0; i < p.area * 0.05; i++) {
    const [x, y, s] = [m.rng.range(f.px(p.x0), f.px(p.x1)), m.rng.range(f.py(p.y0), f.py(p.y1)), m.rng.range(0.5, 1)]
    if (f.plateauAt(x, y) === p.id && rim(f.at(x, y)) < -0.6 && m.claim(x, y, 0, s * 0.42, s * 0.42, p, 0.1))
      m.nursery.tree(x, y, p.z + 0.1, s, m.rng.chance(0.3))
  }
  return true
}

export function* bareLand(m: Mayor): Steps {
  const { f, level } = m
  const main = level.main
  for (const z of level.biomes.zones) m.wants.set(z.id, [...SIGHTS[z.biome]])
  // Nothing in the woods that somebody made.
  for (const [b, p] of m.nursery.packs)
    m.nursery.packs.set(b, { ...p, kit: { ...p.kit, props: [], wonders: [], houses: [] } })
  level.core = [main.spot]
  yield
  // Deep blind bores hold water. All others stay what they are: holes.
  for (const q of m.features) {
    if (
      !q.r ||
      q.up.z < 0.999 ||
      !['blind hole', 'counterbore', 'threaded hole'].includes(q.kind) ||
      q.through ||
      q.r < 2.2 ||
      q.depth < 1.6
    )
      continue
    const floor = f.heightAt(q.at.x, q.at.y)
    if (!(floor > -Infinity) || floor > q.at.z - 1.2) continue
    if (f.plateaus.some((p) => p.area > 420 && f.plateauAt(q.at.x, q.at.y) === p.id)) continue
    const z = Math.max(floor + 0.5, q.at.z - Math.min(1.6, q.depth * 0.35))
    level.moats.push({ loops: [ring(q.at.x, q.at.y, q.r + 0.02)], z })
    m.keep(q.at.x, q.at.y, q.r + 0.2)
  }
  const rivers = main.step ? [] : canals(m, main)
  if (!rivers.length && !main.step && main.walled < 0.6 && main.area > 5200 && main.inradius > 17) stream(m, main)
  yield 'Letting the woods grow back…'
  let [wet, dry] = [0, 0]
  for (const p of [...f.plateaus].sort((a, b) => b.area - a.area)) {
    if (level.served.has(p.id) || p.area < 6 || p.inradius < 0.5) continue
    yield
    if (p !== main && channel(p) && p.area > 300) {
      level.served.add(p.id)
      moat(m, p)
      wet++
      continue
    }
    // Every other pocket is a lake.
    if (p !== main && !p.step && p.walled > 0.6 && p.area > 260 && p.inradius > 4 && wet <= dry && mere(m, p)) {
      wet++
      continue
    }
    if (p !== main && p.walled > 0.6 && p.area > 260) dry++
    yield* country(m, p)
  }
  yield
  yield* m.nursery.drape()
  yield* hills(m)
  land(m)
  level.sights.length = level.places.length = level.spots.length = level.finds.length = 0
  m.streets = noStreets()
  m.map = new Mapper(m.streets)
  level.map = m.map.finish()
}
