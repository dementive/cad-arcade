/** Turns a part into the plan of a city: finds the ground, lays streets and bridges, and has each region built, one step at a time. */
import { must } from '../../../core/must'
import type { Part } from '../../../core/part'
import { chart } from '../biomes/map'
import { highBridges, highroad } from '../bridges/high'
import { bridged, draw, footbridges, grand, leap, pondBridges, streetBridges } from '../bridges/plan'
import { airport, highway } from './highway'
import { channel, type Level, Mayor, seedOf, sizeOf } from './build'
import { type Feature, recognise } from './features'
import { Field, type Plateau } from '../streets/grid'
import { boxOffice, climb, type Ground, shaft, stroll, under } from '../places/climb'
import { hills } from '../ground/hills'
import { banksOf, canals, harbour, lake, moat, quayside, stream } from '../places/shores'
import { bores } from '../places/places'
import { clearWays, ledge, strand, terrace } from '../places/ledges'
import { cliffs } from '../places/cliffs'
import { holdUp, land, underside } from '../places/underside'
import { railway, stations } from '../places/rails'
import { tunnels } from '../places/tunnels'
import { build, mouths, parapet, prepare } from './planner'
import { enrol } from '../streets/registry'
import { type Region, regionOf, reserve } from '../streets/regions'
import { Mapper, type Rail } from '../streets/mapper'
import type { Steps } from './pace'
import type { RoadNet } from '../streets/roads'
import { layout, noStreets, streetsOn, type SEdge, tunnel, WIDTH } from '../streets/streetplan'
import { cards, loreSite } from './lore'
import { meaning, nameAlley } from './meaning'
import { findsFor } from '../ui/stories'
import { type Patch, survey } from '../streets/survey'
import { trade } from './trade'
import { bareLand } from '../play/build/bare'

export interface Plan {
  part: Part
  seed: number
  patches: Array<Patch>
  features: Array<Feature>
  /** There is one down, so there is one city. */
  levels: Array<Level>
  hidden: Array<string>
  /** Without streets, houses and people: for Build. */
  bare: boolean
  /** How long it took, in milliseconds. */
  ms: number
}

/** Lay the whole city out, a step at a time, so the page can say what it is doing. */
/** `bare`: the part with its land and water, and nobody living there (for Build). */
export function* planCity(part: Part, bare = false): Steps<Plan> {
  const start = performance.now()
  yield 'Surveying the part, evicting the burrs…'
  const seed = seedOf(part)
  const patches = yield* survey(part)
  yield
  const features = yield* recognise(part, patches)
  yield `Found ${features.length} features. Zoning them…`
  const hidden = findsFor(part.name)
  const field = new Field(part)
  yield* field.look()
  yield
  const m = new Mayor(
    part,
    field,
    seed,
    features,
    patches.map((p, i) => [p.start, p.end, i]),
    [...hidden],
  )
  const { f, level, rng } = m
  yield* m.walls()
  const town = (m.trade = trade(part))
  cards.clear()
  if (town) {
    level.talk = town.talk
  }
  if (level.main.area === 0) {
    throw new Error('nowhere to build')
  }
  yield 'Asking the part what the weather is like at each end…'
  level.biomes = yield* chart(part, f, level.main, features, m.featureAt, seed)
  yield* m.nursery.fetch()
  if (bare) {
    yield* bareLand(m)
    return { part, seed, patches, features, levels: [level], hidden, bare, ms: Math.round(performance.now() - start) }
  }

  // ---- who gets what: from the shape of the ground
  const main = level.main
  const flat = (a: Plateau, b: Plateau) => Math.abs(a.z - b.z) < 0.06
  const taken = new Set<Plateau>([main])
  yield
  bores(m)
  yield 'Digging canals. Mostly they were there already…'
  const dug = level.waters.length
  const rivers = main.step ? [] : canals(m, main)
  const mates = f.plateaus.filter(
    (p) => p !== main && flat(p, main) && p.inradius > 3.6 && p.area > 250 && !level.served.has(p.id),
  )
  for (const p of mates) {
    taken.add(p)
  }
  const rest = f.plateaus
    .filter(
      (p) =>
        !taken.has(p) &&
        !level.served.has(p.id) &&
        p.area > 14 &&
        p.inradius > 0.55 &&
        !level.islands.some((i) => Math.hypot(i.x - p.spot[0], i.y - p.spot[1]) < i.r),
    )
    .sort((a, b) => b.area - a.area)
  const pocket = (p: Plateau) => p.walled > 0.6
  const what = (p: Plateau, name: string) =>
    `${name}, ${sizeOf(m, p)}${p.rise > 0.5 && p.walled > 0.2 ? `, ${m.mm(p.rise)} deep` : ''}`

  const runway = rest.find((p) => {
    const [w, h] = [(p.x1 - p.x0) * f.c, (p.y1 - p.y0) * f.c]
    return (
      !p.step &&
      p.area > 400 &&
      Math.max(w, h) > 60 &&
      Math.max(w, h) / Math.min(w, h) > 5 &&
      p.area / (w * h) > 0.75 &&
      Math.min(w, h) > 7 &&
      p.walled < 0.7
    )
  })
  if (runway) {
    taken.add(runway)
  }
  // Wall tops with a long way round: a motorway.
  const shelf = rest.find(
    (p) => !taken.has(p) && !p.step && p.area > 900 && p.inradius < 4 && p.z > main.z + 8 && p.walled > 0.1,
  )

  const regions: Array<Region> = []
  const cityName = pocket(main) ? 'the city, out of the wind' : 'the city. Flat ground, best view'
  const open = !pocket(main) && main.inradius > 7
  const railed = open && railway(m, main)
  yield loreSite('streets', town?.talk) ?? 'Drawing streets, arguing about parking…'
  yield
  if (rivers.length === 0 && open && main.area > 5200 && main.inradius > 17) {
    stream(m, main)
  }
  const shores = level.waters.slice(dug)
  yield
  let top = yield* regionOf(
    m,
    [main, ...mates],
    main.area > 1300 && main.inradius > 6 ? 'city' : 'suburb',
    m.place(
      what(main, pocket(main) ? 'closed pocket floor' : main.walled > 0.2 ? 'open pocket floor' : 'top face'),
      cityName,
      ...main.spot,
      main.z,
      main.inradius,
    ),
  )
  regions.push(top)
  level.core = [top.core]
  if (railed && level.rail) {
    // The works go where the line runs furthest from the town hall.
    top.dirty = level.rail.reduce((a, b) =>
      Math.hypot(b[0] - top.core[0], b[1] - top.core[1]) > Math.hypot(a[0] - top.core[0], a[1] - top.core[1]) ? b : a,
    )
  } else {
    top.dirty = f.plateaus.length > 1 || open ? [f.px(main.x1), f.py(main.y0)] : null
  }
  const sites = new Map<Region, number>([
    [
      top,
      Math.max(
        0,
        (main.area > 11000
          ? 5
          : main.area > 6500
            ? 4
            : main.area > 3800
              ? 3
              : main.area > 1700
                ? 2
                : main.area > 700
                  ? 1
                  : 0) - reserve(m, top),
      ),
    ],
  ])
  if (shelf) {
    yield* highway(m, shelf)
    taken.add(shelf)
    level.served.add(shelf.id)
  }

  // ---- everything else, biggest first
  /** Quieter ground: first a way round it, then a way to it, and then what goes there. */
  interface Job {
    ground: Ground
    lay: () => { rails: Array<Rail>; after: (open: boolean) => Steps | undefined }
  }
  const jobs: Array<Job> = []
  const ground = (p: Plateau, up: number): Ground => ({ ps: [p], z: p.z, core: p.spot, up })
  let old = 0
  let lakes = 0
  let port = false
  for (const p of rest) {
    if (taken.has(p) || level.served.has(p.id)) {
      continue
    }
    const [cx, cy] = p.spot
    const at: [number, number, number, number] = [cx, cy, p.z, p.inradius]
    if (channel(p) && p.area > 400) {
      m.place(what(p, 'round channel'), 'the harbor. Ships go round until somebody lets them out', ...at)
      moat(m, p)
      taken.add(p)
      continue
    }
    if (p.area > 420 && p.inradius > 4.2 && !p.step) {
      const twins = rest.filter((q) => q !== p && !taken.has(q) && flat(p, q) && q.area > 420 && q.inradius > 4.2)
      if (pocket(p)) {
        const shallow = p.rise < 4.2
        // Twins take turns, so no two pockets in a row are the same.
        if (!shallow && old <= lakes && p.inradius > 6) {
          old++
          const r = yield* regionOf(
            m,
            [p],
            'oldtown',
            m.place(what(p, 'closed pocket floor'), 'the old town. Sheltered, and nobody could leave', ...at),
          )
          reserve(m, r)
          regions.push(r)
          level.core.push(r.core)
          taken.add(p)
          continue
        }
        lakes++
        const place = m.place(
          what(p, `${shallow ? 'shallow' : 'deep'} pocket`),
          shallow
            ? 'a lake with a beach: it was going to fill up anyway'
            : 'the reservoir. A pocket is only a lake that has not rained yet',
          ...at,
        )
        const name = lakes > 1 && !shallow ? 'Lower Reservoir' : 'Pocket Lake'
        jobs.push({
          ground: ground(p, 0.12),
          lay: () => {
            const l = ledge(m, p, p.z + 0.12, 0.6, 0.44)
            return {
              rails: l.rails,
              after: (open) => {
                lake(m, l, place, name, open)
              },
            }
          },
        })
        taken.add(p)
        continue
      }
      if (p.walled > 0.14 && p.z < main.z - 1.5 && !port && p.area > 700) {
        port = true
        const place = m.place(
          what(p, 'open pocket floor'),
          'the harbor. Open to the sky on one side, so ships came',
          ...at,
        )
        const quay = Math.min(5.2, p.inradius * 0.62)
        jobs.push({
          ground: ground(p, 0.424),
          lay: () => {
            const l = quayside(m, p, quay)
            return {
              rails: l.rails,
              after: (open) => {
                harbour(m, l, place, quay, open)
              },
            }
          },
        })
        taken.add(p)
        continue
      }
      yield
      const r = yield* regionOf(
        m,
        [p, ...twins.filter((q) => !pocket(q))],
        'suburb',
        m.place(
          what(p, p.walled > 0.14 ? 'step' : 'raised face'),
          p.z > main.z ? 'the heights. People who moved up' : 'the lower town',
          ...at,
        ),
      )
      for (const q of r.ps) {
        taken.add(q)
      }
      if (!level.rail && p.walled < 0.1 && p.inradius > 6) {
        railway(m, p)
      }
      regions.push(r)
      level.core.push(r.core)
      continue
    }
    // A way leads round it if somebody lives there, or if it is a long ledge with a view. A small piece of ground is only green.
    const rows = ['downtown', 'savanna', 'autumn', 'blossom'].includes(level.biomes.at(cx, cy, p.z))
    const long = !p.step && p.area > 60 && p.inradius > 1.5 && p.area / p.inradius > 60
    if (long || (p.inradius > 2 && p.area > (p.step ? 220 : 110))) {
      const how = p.step
        ? rows && rng.chance(0.5)
          ? 'vines'
          : 'houses'
        : p.inradius > 2 && rng.chance(0.6)
          ? 'houses'
          : 'promenade'
      const place = m.place(
        what(p, p.step ? 'gentle slope' : p.area / Math.max(1, p.inradius) > 260 ? 'narrow rim' : 'ledge'),
        how === 'vines'
          ? 'a vineyard. South-ish slope, good drainage'
          : how === 'houses'
            ? 'terraced houses with their backs to the hill'
            : 'a promenade',
        ...at,
      )
      jobs.push({
        ground: ground(p, 0.09),
        lay: () => {
          const l = ledge(m, p, p.z + 0.09)
          return { rails: l.rails, after: (open) => terrace(m, l, place, open || how === 'vines' ? how : 'green') }
        },
      })
      taken.add(p)
    } else if (p.area > 14) {
      jobs.push({
        ground: ground(p, 0.09),
        lay: () => {
          const l = ledge(m, p, p.z + 0.09)
          strand(l)
          return { rails: [], after: () => terrace(m, l, -1, 'green') }
        },
      })
      taken.add(p)
    }
  }
  // Ground that no street crosses into is a village of its own.
  for (const r of Array.from(regions)) {
    if (r.ps.length < 2) {
      continue
    }
    const on = yield* streetsOn(m, r)
    const cut = r.ps.filter((p) => !on.has(p.id) && p !== main)
    if (cut.length === 0 || cut.length === r.ps.length) {
      continue
    }
    const [i, keep] = [regions.indexOf(r), r.ps.filter((p) => !cut.includes(p))]
    const same = yield* regionOf(m, keep, r.style, r.place)
    same.dirty = r.dirty
    regions[i] = same
    const site = sites.get(r)
    if (site !== undefined) {
      sites.set(same, site)
    }
    for (const p of cut) {
      if (p.area > 420 && p.inradius > 4.2) {
        const v = yield* regionOf(m, [p], 'suburb', r.place)
        regions.push(v)
        level.core.push(v.core)
      } else {
        jobs.push({
          ground: ground(p, 0.09),
          lay: () => {
            const l = ledge(m, p, p.z + 0.09)
            return { rails: l.rails, after: (open) => terrace(m, l, r.place, open ? 'houses' : 'green') }
          },
        })
      }
    }
  }
  top = regions[0]!
  yield
  yield* connect(m, regions, sites)
  yield
  if (town) {
    nameAlley(m, town)
  }
  yield loreSite('skyline', town?.talk) ?? 'Raising the skyline, one shim at a time…'
  const later: Array<() => Steps | undefined> = []
  for (const r of regions) {
    yield* prepare(m, r)
  }
  for (const w of shores) {
    banksOf(m, w.loops, main.z)
  }
  mouths(m)
  yield* highBridges(m)
  yield* footbridges(m, regions)
  yield* grand(m)
  // What no car reaches is reached by stairs or a lift, from whatever is joined already.
  const joined: Array<Ground> = regions.filter((r) => r === top || !(r.carless === true || r.style === 'oldtown'))
  const far: Array<{
    ground: Ground
    rails?: Array<Rail> | undefined
    after?: (open: boolean) => Steps | undefined
    region?: Region | undefined
  }> = regions.filter((r) => !joined.includes(r)).map((r) => ({ ground: r, region: r }))
  function* link(): Steps {
    for (let again = true; again;) {
      again = false
      for (const q of Array.from(far)) {
        yield
        const near = joined
          .map((g) => ({ g, d: Math.abs(g.z - q.ground.z) }))
          .sort((a, b) => a.d - b.d)
          .slice(0, 8)
        const up = near.filter((v) => v.d > 0.25)
        const mine =
          q.rails ??
          (q.region
            ? m.streets.edges
                .filter((e) => e.region === must(q.region, 'region').index)
                .flatMap((e) => m.map.paveOf.get(e) ?? [])
            : [])
        // On the level, up some stairs, in a lift, or through the rock: whichever works first.
        let g = undefined as (typeof near)[number] | undefined
        for (const [list, go] of [
          [near.filter((v) => v.d < 0.1), (h: Ground) => bridged(m, q.ground, h)],
          [near.filter((v) => v.d < 0.5), (h: Ground) => stroll(m, mine, q.ground, h)],
          [near.filter((v) => v.d < 0.1), (h: Ground) => leap(m, q.ground, h)],
          [up, (h: Ground) => (h.z < q.ground.z ? climb(m, h, q.ground) : climb(m, q.ground, h))],
          [up, (h: Ground) => (h.z < q.ground.z ? shaft(m, h, q.ground) : shaft(m, q.ground, h))],
          [near, (h: Ground) => under(m, h, q.ground)],
        ] satisfies Array<[typeof near, (h: Ground) => boolean]>) {
          for (const v of list) {
            if (g) {
              break
            }
            yield
            if (go(v.g)) {
              g = v
            }
          }
        }
        if (!g) {
          continue
        }
        joined.push(q.ground)
        far.splice(far.indexOf(q), 1)
        if (q.after) {
          const { after } = q
          later.push(() => after(true))
        }
        again = true
      }
    }
  }
  yield* link()
  // Trains only stop where somebody can get off.
  if (level.rail && joined.some((g) => Math.abs(g.z - level.railZ) < 0.1)) {
    stations(m, f.plateaus.find((p) => Math.abs(p.z - level.railZ) < 0.05 && p.area > 300) ?? main, top.core)
  }
  yield
  if (runway) {
    level.served.add(runway.id)
    m.place(
      what(runway, 'long narrow flat'),
      'the runway. It had the length',
      ...runway.spot,
      runway.z,
      runway.inradius,
    )
    for (let y = runway.y0; y <= runway.y1; y++) {
      for (let x: number = runway.x0; x <= runway.x1; x++) {
        const n = x + f.nx * y
        if (f.comp[n] === runway.id + 1) {
          m.lot[n] = f.dist[n]!
        }
      }
    }
    const { rail, terminal } = airport(m, runway)
    far.push({
      ground: { ps: [runway], z: runway.z, core: terminal.door, up: 0.06 },
      rails: [rail],
      after: (open) => {
        if (open) {
          enrol(m, {
            use: 'station',
            name: 'Zero-Zero International (G54)',
            poly: terminal.poly,
            z: terminal.z,
            height: 1.6,
            room: 120,
            door: terminal.door,
            rail,
          })
        }
      },
    })
  }
  yield
  for (const j of jobs) {
    far.push({ ground: j.ground, ...j.lay() })
    yield
  }
  yield* link()
  for (const q of far) {
    for (const r of q.rails ?? []) {
      if (!r.dead) {
        m.map.kill(r)
      }
    }
    if (q.region) {
      q.region.empty = true
      for (const e of m.streets.edges) {
        if (e.region === q.region.index) {
          m.map.kill(must(m.map.paveOf.get(e))[0])
        }
      }
    }
    if (q.after) {
      const { after } = q
      later.push(() => after(false))
    }
  }
  yield 'Hanging things on brackets. Upright…'
  for (const s of m.shows) {
    const at = boxOffice(m, s)
    if (at) {
      enrol(m, {
        use: 'fun',
        name: s.name,
        poly: at.poly,
        z: s.z + 0.1,
        height: 0.8,
        room: 160,
        door: at.door,
        rail: at.rail,
      })
    }
  }
  tunnels(m)
  yield
  yield* cliffs(m)
  yield loreSite('trees', town?.talk) ?? 'Planting trees, then moving them…'
  for (const r of regions) {
    yield* build(m, r, { finds: r === top ? 4 : 1 })
    yield
  }
  for (const j of later) {
    const more = j()
    if (more) {
      yield* more
    }
    yield
  }
  for (const r of regions) {
    for (const p of r.ps) {
      if (p.walled < 0.9 && !(level.rail && Math.abs(level.railZ - p.z) < 0.05)) {
        parapet(m, p)
      }
    }
  }
  yield 'Building bridges. Checking the fit…'
  yield* pondBridges(m)
  yield* highroad(m)
  yield* draw(m)
  underside(m)
  yield
  if (town) {
    meaning(m, town, regions, seed)
  }
  yield
  holdUp(m)
  yield
  yield* m.nursery.drape()
  yield* hills(m)
  land(m)
  yield
  level.map = m.map.finish()
  clearWays(m)
  return { part, seed, patches, features, levels: [level], hidden, bare, ms: Math.round(performance.now() - start) }
}

/** Streets for every piece of ground, and road tunnels between them. What no car can reach is for walking. */
function* connect(m: Mayor, regions: Array<Region>, sites: Map<Region, number>): Steps {
  const { level } = m
  const top = regions[0]!
  /** Which ground each one is joined to, or null for ground without cars. */
  const joined = new Map<Region, Region | null>(
    regions.map((r) => [r, r === top || r.style === 'oldtown' ? null : top]),
  )
  for (let round = 0; round < 5; round++) {
    m.streets = noStreets()
    const wants = (r: Region) => [...joined.values()].filter((q) => q === r).length + (joined.get(r) ? 1 : 0)
    const joints = new Map<Region, Array<{ node: number; dir: [number, number]; wall: boolean }>>()
    for (const r of regions) {
      r.sites.length = 0
      r.index = m.streets.regions
      yield
      joints.set(r, (yield* layout(m, r, m.streets, { sites: sites.get(r) ?? 0, mouths: wants(r) })).joints)
    }
    let again = false
    for (const [r, to] of joined) {
      if (!to) {
        continue
      }
      const mine = must(joints.get(r))
      const theirs = must(joints.get(to))
      let made = null as SEdge | null
      let used: { a: (typeof mine)[number]; b: (typeof theirs)[number] } | null = null
      for (const a of mine) {
        for (const b of theirs) {
          if (made) {
            break
          }
          made = r.z < to.z ? tunnel(m, m.streets, a, b, 'The Undercut') : tunnel(m, m.streets, b, a, 'The Undercut')
          if (made) {
            used = { a, b }
          }
        }
      }
      if (used !== null) {
        mine.splice(mine.indexOf(used.a), 1)
        theirs.splice(theirs.indexOf(used.b), 1)
      }
      if (made) {
        continue
      }
      again = true
      // Try the next nearest, then give up and leave the car at home.
      const at = regions.indexOf(to)
      const next = regions
        .slice(at + 1)
        .find((q) => q !== r && q.style !== 'oldtown' && joined.get(q) !== r && joined.get(q) !== null)
      joined.set(r, round < 2 && next ? next : null)
      if (!joined.get(r)) {
        r.carless = true
      }
    }
    if (!again && [...joints.values()].every((q) => q.length === 0)) {
      break
    }
    // Nobody came through this door: draw it again without.
    if (!again) {
      for (const [r, q] of joints) {
        if (q.length !== 0) {
          r.doors = wants(r) - q.length
        }
      }
    }
  }
  // A way out that leads nowhere is the end of the street.
  for (const n of m.streets.nodes) {
    if (n.kind === 'mouth' && n.arms.length < 2) {
      n.kind = 'head'
    }
  }
  streetBridges(m)
  yield
  m.map = new Mapper(m.streets)
  yield
  m.map.drive()
  yield
  adopt(m, level.net)
}

/** The same streets, for the traffic that was here before the map. */
const adopt = (m: Mayor, net: RoadNet) => {
  const cars = m.streets.edges.filter((e) => WIDTH[e.cls].speed !== 0 && !e.tunnel)
  const nodes = m.streets.nodes.filter((n) => n.arms.some((a) => cars.includes(a.e)))
  const at = new Map(nodes.map((n, i) => [n.id, i]))
  net.adopt(
    nodes,
    cars.map((e, i) => {
      m.map.edgeId.set(e, i)
      const w = WIDTH[e.cls]
      return {
        a: must(at.get(e.a)),
        b: must(at.get(e.b)),
        path: e.path,
        zs: e.zs.map((z) => z + 0.07),
        half: w.half,
        shift: (w.half + w.median) / 2,
        rank: e.cls === 'avenue' ? ('avenue' as const) : ('street' as const),
        name: e.name,
        bridge: !!e.bridge,
        plateau: m.f.plateauAt(...e.path[0]!),
      }
    }),
  )
}
