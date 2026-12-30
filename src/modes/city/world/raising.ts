/** Builds the town from its plan, step by step: ground, buildings, trees, water, the skyline, the flood and the rubber duck. */
import { isMesh } from '../../../core/surface'
import { must } from '../../../core/must'
import {
  type BufferGeometry,
  type Object3D,
  Box3,
  BoxGeometry,
  BufferAttribute,
  Color,
  ConeGeometry,
  Group,
  type InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from 'three'
import { point } from '../sim/geom'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { banana } from '../../../core/banana'
import type { Level } from '../plan/build'
import { contours, resample, Rng, smoothLoop } from '../streets/grid'
import { Fleet } from '../render/fleet'
import { glowMap } from '../ground/skylight'
import { type GroundUniforms, groundMaterial, Plates } from '../ground/ground'
import { machined } from '../ground/machining'
import { makeMaterials, moverMaterial } from '../render/shaders'
import { paint } from '../render/kit'
import { type Machine, landmarks } from '../places/landmarks'
import { casts, landMesh, lavaMesh } from '../ground/land'
import { cropMesh } from '../ground/paddies'
import { fallMesh, FROST, iced, middle, shoreMap, streamMesh, waterMaterial } from '../water'
import { soilMap } from '../biomes/soil'
import { Afloat } from './afloat'
import { hasGeometry, isInstanced, materialsOf } from './drawn'
import { survey } from '../biomes/animals/terrain'
import { Birds, geysers, Wildlife } from './wildlife'
import { Hangers, Machines, Racers, Trains } from './life'
import { Live } from '../motes/live'
import { Motes } from '../motes/motes'
import { town as airOf } from '../motes/town'
import type { Steps } from '../plan/pace'
import { FORECAST } from '../sky/forecast'
import { Streets } from '../sky/streets'
import { Ways } from '../sky/ways'
import { Traffic } from '../sky/traffic'
import { Living, Wheels } from './living'
import { climbers } from '../people/cliff'
import { raise } from '../bridges/make'
import { Spans } from '../bridges/run'
import { High } from '../sim/high'
import { Sim } from '../sim/sim'
import { factsOf } from '../../../core/shoptalk'
import { Signs } from '../ui/signs'
import { Stories } from '../ui/stories'
import { Here } from '../shows/here'
import { NEWS } from '../ui/words'
import type { World } from './world'

const at_ = point()

/** One of a list, picked by a number. */
/** The mesh that carries the signs. */
const signsMesh = (group: Object3D): Mesh => {
  const found = group.children.find((o) => o.name === 'signs')
  if (found !== undefined && isMesh(found)) {
    return found
  }
  throw new Error('The signs have no mesh')
}
export const pickOne = <T>(i: number, list: ReadonlyArray<T>): T => list[i % list.length]!
/** Free what the graphics card holds for a whole tree of objects, but not the geometry to `keep`. */
export const disposeTree = (root: Object3D, keep?: BufferGeometry) =>
  root.traverse((o) => {
    if (isInstanced(o)) {
      o.dispose()
    }
    if (!hasGeometry(o)) {
      return
    }
    if (o.geometry !== keep) {
      o.geometry.dispose()
    }
    o.customDepthMaterial?.dispose()
    for (const q of materialsOf(o)) {
      if (q instanceof MeshStandardMaterial) {
        q.map?.dispose()
      }
      q.dispose()
    }
  })

/** Puts everything up, a piece at a time. */
/** On their way while the town is planned: it does not wait for them. */
const shows = import('../shows')

export function* raiseTown(sim: World): Steps {
  const { plan, part, u, root } = sim
  const { seed, levels } = plan
  const hour = sim.clock
  u.uCenter.value.copy(part.center)
  root.add(sim.sky.group)
  sim.stories = new Stories(
    {
      name: part.name,
      x: part.size.x / part.scale,
      y: part.size.y / part.scale,
      z: part.size.z / part.scale,
      holes: plan.features.filter((q) => q.kind.includes('hole') || q.kind === 'counterbore').length,
      faces: part.model.regions.length,
      mm: 1 / part.scale,
      places: sim.top.places,
    },
    NEWS,
  )
  Object.assign(sim.stories, {
    now: () => ({ hour: sim.hour, rain: sim.air.part.rain > 0.3, chips: sim.air.part.chips > 0.3 }),
    talk: { ...factsOf(part), ...sim.top.talk },
  })

  yield 'Painting the houses…'
  const machines: Array<Array<Machine>> = levels.map((l) => landmarks(l, new Rng(seed + 5)))
  const mats = makeMaterials(u)
  const mover = moverMaterial(u)
  const wheels = moverMaterial(u, { lamps: true })
  yield
  const lamps = yield* glowMap(
    sim.top.glows.map((g) => ({ ...g, z: g.z + 1 })),
    part.min,
    part.size,
    part,
    sim.top.spots.filter((q) => q.kind === 'home' || q.kind === 'office' || q.kind === 'shop'),
  )
  const glow = (sim.glow = { ...lamps, ...(yield* soilMap(sim.top.biomes, sim.top.runway, sim.top.fallen)) })
  for (const k of ['uGlow', 'uGlowMin', 'uGlowSize'] as const) {
    Object.assign(u[k], glow[k])
  }

  yield
  // The part itself, untouched aluminium.
  const body = new Mesh(yield* machined(part, plan.patches), groundMaterial(u, glow, true))
  body.receiveShadow = true
  yield* sim.shades.solid(body.geometry, true)
  body.name = 'part'
  root.add(body)
  const paving = groundMaterial(u, glow)
  yield

  const count = levels.reduce((n, l) => n + l.kit.count, 0)
  const crowd = levels.map((l) => l.map.buildings.reduce((n, b) => n + (b.use === 'home' ? b.room : 0), 0))
  let top = (_x: number, _y: number) => -Infinity
  for (const [i, l] of levels.entries()) {
    const g = new Group()
    root.add(g)
    if (l.plates.pos.length !== 0) {
      const ground = new Mesh(yield* l.plates.geometry(), paving)
      ground.receiveShadow = true
      // Terraces have walls. Without them the shadows up there would fall right through.
      yield* sim.shades.solid(ground.geometry, true, (low, high) => high - low > 0.2)
      g.add(ground)
    }
    yield
    if (l.land.sheets.length !== 0) {
      const country = landMesh(l.land, u, glow)
      yield* sim.shades.solid(country.geometry, true, casts(l.land))
      g.add(country)
      if (l.land.streams.length !== 0) {
        g.add(streamMesh(l.land.streams, l.land.ponds, u, sim.sea, glow, (x, y, z) => sim.climate(l, x, y, z)))
      }
      if (l.land.lava.length !== 0) {
        g.add(lavaMesh(l.land.lava, u))
      }
      if (l.land.crops.index.length !== 0) {
        g.add(cropMesh(l.land.crops, u, glow))
      }
    }
    yield
    const from = sim.lods.list.length
    const ground = yield* survey(l)
    yield
    sim.forest.take(l.kit, g)
    g.add(yield* l.kit.build(mats, sim.lods, sim.shades))
    const over = yield* raise(l.bridges, mats, sim.shades)
    const spans = new Spans(l.bridges, over.moving, mats, sim.eye)
    sim.spans.push(spans)
    spans.onOpen = (b) => {
      if (Math.random() < 0.25) {
        sim.say(`${b.name} is open. So nobody can use it`)
      }
    }
    g.add(over.group, spans.group)
    yield
    for (const q of sim.lods.list.slice(from)) {
      q.owner = g
    }
    top = yield* skyline(sim)
    yield
    yield* water(sim, l, g, glow)
    if (l.climbers.length !== 0) {
      climbers(l.climbers, mover, g)
    }
    yield 'Waking everybody up…'
    // Three thousand at most, the biggest town first.
    const before = crowd.slice(0, i).reduce((n, q) => n + q, 0)
    if (i === 0 || (l.map.buildings.length > 2 && before < 2900)) {
      l.map.sights = l.spots
        .filter(
          (q) =>
            q.kind === 'landmark' &&
            q.name !== undefined &&
            q.name !== '' &&
            !/station|Halt|International|Dock|Control Tower|lift|elevator|crane/i.test(q.name),
        )
        .map((q) => ({ name: must(q.name, 'name'), x: q.x, y: q.y, z: q.z, r: q.r }))
      const people = new Sim(l.map, seed + 1 + i, { hour, most: Math.max(60, 3000 - before), later: true })
      yield* people.settle()
      yield
      const town = new Living(people, u, mover, wheels, i === 0, l.biomes)
      sim.towns.push(town)
      for (const f of l.finds) {
        if (f.id === 'gary') {
          const [c, n] = [Math.cos(f.a), Math.sin(f.a)]
          town.post(
            'site he',
            9900,
            { hat: '#ffffff', over: '#ff7a1a', legs: '#2f3a55', skin: '#e8b890', hair: '#8d8d8d' },
            'think',
            f.x + 0.09 * c + 0.03 * n,
            f.y + 0.09 * n - 0.03 * c,
            f.z,
            f.a - Math.PI / 2,
          )
        }
      }
      g.add(town.group)
      spans.meet(people)
      yield
    }
    if (l.kit.folk.length !== 0) {
      ;(sim.towns[i] ?? sim.towns.at(-1))?.invite(l.kit.folk)
    }
    const wild = yield* Wildlife.settle(l, ground, u, new Rng(seed + 19 + i), top, sim.wilds)
    wild.people = sim.towns[i]?.sim.feet.list ?? []
    wild.cars = sim.towns[i]?.sim.cars
    yield
    const afloat = new Afloat(l, mover, u, new Rng(seed + 9 + i), top, [...wild.waders, ...spans.lanes], sim.sea)
    yield
    sim.actors.push(spans)
    sim.wilds.push(wild)
    wild.onSplash = (x, y, z, big) => {
      afloat.splash(x, y, z, big)
      sim.motes.burst('spray', x, y, z + 0.05, 2 + big * 4, { size: 0.6 + big * 0.5 })
    }
    wild.onFeathers = (x, y, z) => sim.motes.burst('feather', x, y, z + 0.15, 3, { floor: z + 0.02 })
    wild.iced = (x, y, z) => sim.sea.frost.of(x, y, z)
    afloat.birds = wild.swimmers
    sim.afloat.push(afloat)
    ;(sim.towns[i] ?? sim.towns.at(-1))?.bathe(afloat.bathers)
    ;(sim.towns[i] ?? sim.towns.at(-1))?.freeze(afloat.rink)
    sim.actors.push({
      update: (dt, time, night) => {
        if (!g.visible) {
          return
        }
        afloat.update(dt, time, night)
        wild.eye.copy(sim.eye)
        wild.boats = afloat.boats
        wild.update(dt, time, night)
      },
    })
    g.add(afloat.group, wild.group)
    if (l.land.geysers.length !== 0) {
      sim.jets = geysers(l.land, u)
      g.add(sim.jets.mesh)
    }
    const m = new Machines(l, machines[i]!, mover, u)
    m.onLaunch = () => {
      sim.say('Spindle Aerospace launches. Astronaut forgot Z clearance.')
      sim.sound.roarLevel = 0.9
    }
    sim.machines.push(m)
    sim.actors.push({
      update: (dt, time, night) => {
        if (g.visible) {
          m.eye.copy(sim.eye)
          m.update(dt, time, night)
        }
      },
    })
    g.add(m.group)
    yield
  }
  yield* sim.forest.open(sim.shades)
  root.add(sim.forest.group)
  sim.sim = sim.towns[0]!.sim
  sim.high = new High(sim.top.high, sim.top.map.metre, seed + 2)
  yield
  sim.passing = new Wheels(wheels, 0.03)
  root.add(sim.passing.group)

  sim.hangers = new Hangers(sim.top, mover)
  const lifts = sim.top.lifts.map((q) => {
    let [best, far] = [-1, 1.6]
    for (const w of sim.sim.net.walks) {
      if (w.link.kind === 'lift') {
        w.t.at(0, at_)
        const d = Math.hypot(at_.x - q.x, at_.y - q.y)
        if (d < far) {
          far = d
          best = w.id
        }
      }
    }
    return best
  })
  sim.hangers.run = (i) =>
    lifts[i]! < 0 ? undefined : sim.sim.feet.lifts.get(lifts[i]!)?.(sim.sim.time - 0.1 * (1 - sim.alpha))
  sim.actors.push(sim.hangers)
  root.add(sim.hangers.group)
  let race: InstancedMesh | null = null
  if (sim.top.circuit) {
    const racers = new Racers(sim.top.circuit, mover)
    race = racers.mesh
    sim.actors.push(racers)
    root.add(racers.mesh)
  }
  yield
  if (sim.top.rail) {
    sim.trains = new Trains(sim.top.rail, sim.top.railZ, mover, sim.top)
    sim.trains.onHorn = () => sim.sound.train()
    sim.trains.sim = sim.sim
    sim.actors.push(sim.trains)
    root.add(sim.trains.group)
  }
  yield
  sim.signs = new Signs(u)
  yield* sim.signs.put(sim.top, factsOf(part), sim.top.map)
  root.add(sim.signs.group)
  yield* sim.shades.solid(signsMesh(sim.signs.group).geometry, true)
  yield
  const birds = new Birds(part.center, part.size, u, new Rng(seed + 3), top)
  sim.actors.push(birds)
  root.add(birds.group)

  yield
  sim.flood = yield* makeFlood(sim, glow)
  sim.flood.visible = false
  sim.duck = makeDuck(mover)
  root.add(sim.flood, sim.duck)

  yield* sim.sound.open()
  yield* sim.sky.open(top)
  sim.motes = new Motes(u, sim.air)
  yield* sim.motes.open()
  root.add(sim.motes.group)
  // Smoke, steam, sparks, petals, spray: whatever hangs in the air for good. No spray where the fall is ice.
  for (const [i, l] of levels.entries()) {
    sim.motes.stand(`level ${i}`, yield* airOf(l, sim.forest, top, seed + 41 + i))
  }
  sim.live = new Live(sim, race)
  sim.live.show.onPop = () => sim.sound.pop()
  for (const [i, o] of (sim.frozen.get(sim.top) ?? []).entries()) {
    const still = (q: typeof o) => sim.motes.turn(`fall ${i}`, Math.max(0, 1 - q.ice * 1.6))
    o.show.push(still)
    still(o)
  }
  yield
  for (const t of sim.towns) {
    t.air = (x, y) => sim.air.at(x, y)
  }
  sim.air.onArrive = (kind) => sim.say(pickOne(Math.floor(Math.random() * 99), FORECAST[kind].news))
  sim.sky.volume.stage.onShow = ({ news }) => {
    if (news) {
      sim.say(news)
    }
  }
  sim.sky.lights.onThunder = (after, near) => sim.sound.thunder(after, near)
  yield
  sim.traffic = new Traffic(
    sim.top,
    mover,
    u,
    part.min,
    part.max,
    top,
    sim.air,
    () => sim.hour,
    Math.floor(Math.random() * 1e9),
  )
  yield* sim.traffic.open()
  sim.traffic.onSay = (text) => sim.say(text)
  const here = new Here(sim, mover, top, seed + 97)
  // The bare part for Build has no life of its own.
  sim.lively = !plan.bare
  if (sim.lively) {
    yield* here.survey()
  }
  let made: Awaited<typeof shows> | undefined
  yield shows.then((m) => {
    made = m
  })
  sim.shows = new (must(made, 'shows').Shows)(here, sim)
  if (sim.lively) {
    yield* sim.shows.raise()
  }
  root.add(sim.shows.group)
  sim.traffic.way.iced = (x, y, z) => (sim.sea.frost.of(x, y, z)?.ice ?? 0) > 0.05
  let told = -99
  sim.sea.frost.turned = (what) => {
    if (sim.time > told + 40) {
      told = sim.time
      sim.say(pickOne(Math.floor(Math.random() * 99), FROST[what]))
    }
  }
  root.add(sim.traffic.group)
  for (const w of sim.wilds) {
    w.felt = (x, y) => {
      const q = sim.air.at(x, y)
      return { rain: q.rain, snow: q.snow, storm: Math.max(q.storm, q.hail, q.dust, q.chips), heat: q.heat }
    }
  }
  for (const a of sim.afloat) {
    a.rough = (x, y) => {
      const q = sim.air.at(x, y)
      return Math.max(q.storm, q.wind * 1.1 - 0.25, q.hail, q.snow, q.dust)
    }
  }
  yield
  sim.ways = new Ways(u, part.min, part.max)
  yield* sim.ways.open(
    sim.top,
    [
      ...levels.flatMap((l) => l.map.lanes.map((q) => q.path.pts)),
      ...sim.high.net.lanes.map((q) => q.lane.path.pts),
      ...(sim.top.circuit ? [[...sim.top.circuit.path, sim.top.circuit.path[0]!]] : []),
    ],
    top,
  )
  yield
  sim.streets = new Streets(
    sim.top,
    mover,
    u,
    sim.air,
    sim.traffic.way.smoke,
    [...sim.towns.map((t) => t.sim.cars), sim.high.cars],
    sim.towns.map((t) => t.sim.feet),
    sim.ways,
  )
  root.add(sim.streets.group)
  yield
  // Bits here are tumbling lit chunks; the ones brighter than white still glow.
  const chunk = new MeshStandardMaterial({ roughness: 0.7, flatShading: true })
  chunk.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = sim.u.uTime
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
        float id = float(gl_InstanceID), a = id * 2.4 + uTime * (3. + mod(id, 5.)), b = id * 1.7 + uTime * (2. + mod(id, 3.));
        transformed.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * transformed.xy;
        transformed.yz = mat2(cos(b), sin(b), -sin(b), cos(b)) * transformed.yz;`,
    )
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      'totalEmissiveRadiance += vColor.rgb * step(1.2, max(vColor.r, max(vColor.g, vColor.b)));',
    )
  }
  sim.bits.mesh.geometry.dispose()
  sim.bits.mesh.geometry = new BoxGeometry(1.3, 1.1, 0.8)
  materialsOf(sim.bits.mesh).forEach((m) => m.dispose())
  sim.bits.mesh.material = chunk
  root.add(sim.bits.mesh)

  void banana().then((g) => {
    const shape = new Mesh(g)
    const box3 = new Box3().setFromObject(shape)
    const size = box3.getSize(new Vector3())
    const mid = box3.getCenter(new Vector3())
    const s = 23 / Math.max(size.x, size.y, size.z)
    const holder = new Group()
    shape.position.sub(mid)
    const inner = new Group()
    inner.add(shape)
    inner.scale.setScalar(s)
    // Lay it down on its longest side.
    if (size.z >= size.x && size.z >= size.y) {
      inner.rotation.y = Math.PI / 2
    } else if (size.y >= size.x) {
      inner.rotation.z = Math.PI / 2
    }
    holder.add(inner)
    // The model has no material of its own: yellow skin, brown ends, a few spots.
    const skin = new MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.5,
      vertexColors: true,
      emissive: '#ff9a10',
      emissiveIntensity: 0,
    })
    sim.lit.push([skin, 0.16])
    holder.traverse((o) => {
      o.castShadow = true
      if (!isMesh(o)) {
        return
      }
      const m = o
      const p = m.geometry.getAttribute('position')
      const c = new Float32Array(p.count * 3)
      const [lo, hi] = [box3.min.z, box3.max.z]
      const col = new Color()
      const [yellow, brown, green] = [new Color('#ffc81e'), new Color('#4a2c12'), new Color('#b9c23a')]
      for (let i = 0; i < p.count; i++) {
        const t = (p.getZ(i) - lo) / (hi - lo)
        const end = Math.min(t, 1 - t)
        const spot = Math.sin(p.getX(i) * 0.9 + p.getZ(i) * 0.31) * Math.sin(p.getY(i) * 1.1 - p.getZ(i) * 0.47)
        col.copy(yellow).lerp(green, Math.max(0, 1 - end / 0.16) * 0.55)
        if (end < 0.035 || spot > 0.965) {
          col.copy(brown)
        }
        col.toArray(c, i * 3)
      }
      m.geometry.setAttribute('color', new BufferAttribute(c, 3))
      m.geometry.computeVertexNormals()
      m.material = skin
    })
    const b2 = new Box3().setFromObject(holder)
    inner.position.z -= b2.min.z
    sim.bananaModel = holder
  })
  yield
  // Anything that brought a simpler self along is drawn in two lots: the few near you, and the rest.
  const movers: Array<InstancedMesh> = []
  root.traverse((o) => {
    if (isInstanced(o) && o.userData.steps !== undefined) {
      movers.push(o)
    }
  })
  sim.fleets = movers.map((m) => new Fleet(m))
  for (const f of sim.top.finds) {
    sim.finds.push({ id: f.id, at: new Vector3(f.x, f.y, f.z + 0.5) })
  }
  sim.stats = {
    parts: count,
    homes: sim.top.spots.length,
    cars: sim.towns.reduce((n, t) => n + t.sim.cars.list.length, 0) + sim.high.cars.list.length,
    people: sim.population,
    places: sim.top.places.length,
    planMs: plan.ms,
    trains: sim.trains ? 2 : 0,
  }
}

/** The highest thing at any place on the part, whatever it is: metal, roofs, masts, trees, cranes. */
function* skyline(sim: World): Steps<(x: number, y: number) => number> {
  const { top } = sim
  const f = top.field
  const cell = 1
  const pad = 12
  const [x0, y0] = [sim.part.min.x - pad, sim.part.min.y - pad]
  const [nx, ny] = [Math.ceil((sim.part.size.x + pad * 2) / cell), Math.ceil((sim.part.size.y + pad * 2) / cell)]
  const high = new Float32Array(nx * ny).fill(-Infinity)
  const raise = (ax: number, ay: number, bx: number, by: number, z: number) => {
    for (let y = Math.max(0, Math.floor((ay - y0) / cell)); y <= Math.min(ny - 1, Math.floor((by - y0) / cell)); y++) {
      for (
        let x = Math.max(0, Math.floor((ax - x0) / cell));
        x <= Math.min(nx - 1, Math.floor((bx - x0) / cell));
        x++
      ) {
        if (high[x + nx * y]! < z) {
          high[x + nx * y] = z
        }
      }
    }
  }
  for (let y = 0; y < f.ny; y++) {
    for (let x = 0; x < f.nx; x++) {
      const z = f.height[x + f.nx * y]!
      if (z > -Infinity) {
        raise(f.px(x), f.py(y), f.px(x), f.py(y), z)
      }
    }
  }
  top.land.top.forEach((z, n) => {
    if (!Number.isNaN(z)) {
      const [x, y] = [f.px(n % f.nx), f.py(Math.floor(n / f.nx))]
      raise(x, y, x, y, z)
    }
  })
  const sets: Array<InstancedMesh> = []
  sim.root.traverse((o) => {
    if (isInstanced(o) && /^[a-z]+[0-3]$/.test(o.name) && !o.name.startsWith('pool')) {
      sets.push(o)
    }
  })
  for (const o of sets) {
    yield
    const m = o.instanceMatrix.array
    for (let i = 0; i < o.count * 16; i += 16) {
      const half = (k: number) => (Math.abs(m[i + k]!) + Math.abs(m[i + 4 + k]!) + Math.abs(m[i + 8 + k]!)) / 2
      const [x = 0, y = 0, z = 0] = [0, 1, 2].map((k) => m[i + 12 + k]! + m[i + 8 + k]! / 2)
      raise(x - half(0), y - half(1), x + half(0), y + half(1), z + half(2))
    }
  }
  const round = (x: number, y: number, r: number, z: number) => raise(x - r, y - r, x + r, y + r, z)
  for (const b of top.bridges) {
    for (let s = 0; s <= b.long; s += 0.7) {
      round(
        b.a[0] + ((b.b[0] - b.a[0]) * s) / b.long,
        b.a[1] + ((b.b[1] - b.a[1]) * s) / b.long,
        b.half,
        b.a[2] + b.top,
      )
    }
  }
  for (const c of top.cranes) {
    round(c.x, c.y, 5.2, c.z + c.h + 1.2)
  }
  for (const w of top.turbines) {
    round(w.x, w.y, w.s + 0.4, w.z + w.s + 0.2)
  }
  for (const i of top.islands) {
    if (i.kind === 1) {
      round(i.x, i.y, i.r, i.z + 14)
    }
  }
  return (x: number, y: number) => {
    const [i, j] = [Math.floor((x - x0) / cell), Math.floor((y - y0) / cell)]
    return i < 0 || j < 0 || i >= nx || j >= ny ? -Infinity : high[i + nx * j]!
  }
}

function* water(sim: World, top: Level, root: Group, glow: GroundUniforms): Steps {
  const { u } = sim
  const canal = new Plates()
  // Each in a color of its own: afterwards one sees which corner is whose.
  const lake = top.lake
  const all = [...top.waters, ...top.moats, ...(lake && lake.loops.length !== 0 ? [lake] : [])]
  for (const [i, w] of all.entries()) {
    canal.add(
      'wide' in w ? (w.wide ?? w.loops) : w.loops,
      w.z,
      new Color().setRGB(i, 0, 0),
      0,
      i < top.waters.length ? 1 : 0,
    )
  }
  if (canal.pos.length !== 0) {
    yield
    const g = yield* canal.geometry()
    const m = new Mesh(g, waterMaterial(u, sim.sea.look, glow, '#235f6e', 1, yield* shoreMap(all)))
    m.receiveShadow = true
    sim.sea.watch(m)
    root.add(m)
    const whose = g.getAttribute('color')
    const own: Array<Array<number>> = all.map(() => [])
    for (let k = 0; k < whose.count; k++) {
      own[Math.round(whose.getX(k))]!.push(k)
    }
    g.deleteAttribute('color')
    const show = iced(g)
    yield
    for (const [i, w] of all.entries()) {
      const [x, y, r] = middle(w.loops)
      // A big one has more than one country at its banks.
      const banks = r < 6 ? [] : w.loops.flatMap((l) => l.filter((_, k) => k % Math.ceil(l.length / 14) === 0))
      // It only freezes if it is cold at most of them.
      const felt = [[x, y], ...banks].map(([a = 0, b = 0]) => sim.climate(top, a, b, w.z)).sort((a, b) => a - b)
      const climate = felt[Math.floor((felt.length - 1) * 0.72)]!
      sim.sea.frost.add({ x, y, z: w.z, wide: r, climate, loops: w.loops }, show(own[i]!))
      yield
    }
  }
  if (top.falls.length === 0) {
    return
  }
  const { mesh, ice } = fallMesh(
    top.falls,
    (x, y) => top.field.heightAt(x, y),
    u,
    sim.sea,
    glow,
    (x, y, z) => sim.climate(top, x, y, z),
  )
  root.add(mesh)
  sim.frozen.set(top, ice)
}

function* makeFlood(sim: World, glow: GroundUniforms): Steps<Mesh> {
  const f = sim.top.field
  const main = sim.top.main
  const deep = main.walled > 0.45
  sim.floodDeep = deep ? 4.4 : 1.1
  const rise = main.z + sim.floodDeep + 0.8
  // Whatever is lower than the flood and connected to the main square gets wet.
  const wet = new Uint8Array(f.nx * f.ny)
  const stack = [f.at(main.spot[0], main.spot[1])]
  wet[stack[0]!] = 1
  while (stack.length !== 0) {
    const n = must(stack.pop())
    for (const m of [n - 1, n + 1, n - f.nx, n + f.nx]) {
      if (m >= 0 && m < wet.length && (wet[m] ?? 0) === 0 && f.height[m]! < rise && f.height[m]! > -Infinity) {
        wet[m] = 1
        stack.push(m)
      }
    }
  }
  sim.wet = Array.from(wet.keys()).filter((n) => wet[n] !== 0)
  const p = new Plates()
  p.add(
    contours(f, (n) => wet[n]!, 0.4).map((l) => smoothLoop(resample(l, 0.5, true), 2)),
    0,
    '#fff',
    deep ? 0 : 1.3,
    0,
  )
  const mesh = new Mesh(yield* p.geometry(), waterMaterial(sim.u, sim.sea.look, glow, '#4fc79a', 0.8))
  mesh.visible = false
  return mesh
}

const makeDuck = (material: ReturnType<typeof moverMaterial>) => {
  const y = '#ffcb2e'
  const g = mergeGeometries([
    paint(new SphereGeometry(1.5, 20, 14).scale(1.35, 1, 0.8).translate(0, 0, 0.7), y),
    paint(new SphereGeometry(0.95, 20, 14).translate(1.05, 0, 2.5), y),
    paint(new ConeGeometry(0.7, 1.4, 12).rotateZ(Math.PI / 2 - 0.0).translate(-2, 0, 1.3), y),
    paint(new SphereGeometry(0.42, 12, 8).scale(1.5, 1.1, 0.4).translate(2, 0, 2.35), '#f07a22'),
    paint(new SphereGeometry(0.15, 10, 8).translate(1.72, 0.5, 2.85), '#1c1e22'),
    paint(new SphereGeometry(0.15, 10, 8).translate(1.72, -0.5, 2.85), '#1c1e22'),
  ])
  const d = new Group()
  const m = new Mesh(g, material)
  m.castShadow = true
  d.add(m)
  d.visible = false
  return d
}
