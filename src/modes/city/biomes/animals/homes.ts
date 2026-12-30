import { must } from '../../../../core/must'
import type { Rng } from '../../streets/grid'
import type { Steps } from '../../plan/pace'
import type { Biome, BiomeMap } from '../biome'
import type { Frame } from './cast'
import type { Kind } from './kind'
import { BURROW, COOP, EGRET, KINDS, SHEEPDOG, TRASH, TUMBLEWEED } from './kinds'
import type { Nest } from './mind'
import { COUNTRY, FULL, LAWN, ROAD, SHALLOW, type Terrain, TOWN, WATER, Yard } from './terrain'

/*
 * Who lives where. Every zone gets one or two groups on the ground and one on the water or in the air, each where it belongs and with
 * empty land around it: one comes across animals, one does not see them everywhere. Where there is no room for a group to look right, there is none.
 */

/** How far apart two groups of one sort of bird are, at the least, and any two groups on the ground. */
const [SAME, OTHER] = [60, 14]
/** How many animals a part has, birds and all: the fewest and the most, and how much ground there is to one of them. */
const [FEW, MANY, GROUND] = [40, 62, 270]
/** Nice to have, but one has seen them before. */
const PLAIN = new Set(['rabbit', 'sheep', 'horse', 'hen', 'duck', 'deer', 'swallow', 'cow', 'bat', 'pony'])

/** Where there is somebody to feed a cat, and something in the trash. */
const HOMES = new Set<string>(['home', 'shop', 'cafe'])

interface Region {
  biome: Biome
  cells: Array<[number, number]>
  area: number
  fit?: Map<string, Array<[number, number]>>
  land: number
  other: number
  /** Somebody lives there all alone. */ loner?: boolean
  /** It has ground of its own to walk on, not just bare metal. */ wild?: boolean
}

/** The ground of every zone, looked at every `step` units. Where there are no zones, whatever hangs together is one. */
function* regions(
  t: Terrain,
  map: BiomeMap,
  step: number,
  zoneAt?: (x: number, y: number, z: number) => { id: number; biome: Biome },
): Steps<Array<Region>> {
  const { field: f } = t.l
  const [w, h] = [Math.ceil((f.nx * f.c) / step), Math.ceil((f.ny * f.c) / step)]
  const what: Array<Biome | null> = new Array<Biome | null>(w * h).fill(null)
  const zones = new Map<number, Region>()
  const at = (n: number): [number, number] => [f.ox + ((n % w) + 0.5) * step, f.oy + (Math.floor(n / w) + 0.5) * step]
  for (let n = 0; n < w * h; n++) {
    if (n % (w * 30) === 0) {
      yield
    }
    const [x, y] = at(n)
    if (t.is(x, y) === 0) {
      continue
    }
    if (!zoneAt) {
      what[n] = map.at(x, y, t.z(x, y))
      continue
    }
    const { id, biome } = zoneAt(x, y, t.z(x, y))
    let r = zones.get(id)
    if (!r) {
      zones.set(id, (r = { biome, cells: [], area: 0, land: 0, other: 0 }))
    }
    r.cells.push([x, y])
    r.area += step * step
  }
  const out = [...zones.values()]
  for (let s = 0; s < what.length; s++) {
    const biome = what[s]
    if (!biome) {
      continue
    }
    const list = [s]
    what[s] = null
    for (let k = 0; k < list.length; k++) {
      const n = list[k]!
      for (const m of [n % w !== 0 ? n - 1 : -1, n % w < w - 1 ? n + 1 : -1, n - w, n + w]) {
        if (m >= 0 && m < what.length && what[m] === biome) {
          what[m] = null
          list.push(m)
        }
      }
    }
    out.push({ biome, cells: list.map(at), area: list.length * step * step, land: 0, other: 0 })
  }
  return out.sort((a, b) => b.area - a.area)
}

/** On the ground, or in the trees, the air and the water. */
const onLand = (k: Kind) => k.home !== 'sky' && k.home !== 'tree' && k.home !== 'water'

/** `had`: how many groups of each kind the part has already. `inland`: how far it is to the next biome. */
export function* settle(
  t: Terrain,
  map: BiomeMap,
  rng: Rng,
  top: (x: number, y: number) => number,
  had: Map<string, number>,
  frameOf: (k: Kind) => Frame,
  inland: (x: number, y: number) => number,
  zoneAt?: (x: number, y: number, z: number) => { id: number; biome: Biome },
  cave?: { x: number; y: number; z: number; r: number },
): Steps<Array<Nest>> {
  const { l } = t
  const nests: Array<Nest> = []
  const land = (n: Nest) => !n.air && onLand(n.kind) && n.kind.how !== 'still'
  /** How far it is to the nearest other group: those on the ground keep out of each other's sight, those above only out of each other's way. */
  const lone = (k: Kind, x: number, y: number) =>
    nests.reduce(
      (d, n) =>
        n.kind.how === 'still' ? d : Math.min(d, Math.hypot(n.x - x, n.y - y) + (onLand(k) === land(n) ? 0 : 6)),
      99,
    )
  const alone = (k: Kind, x: number, y: number) =>
    nests.every((n) => n.kind.id !== k.id || Math.hypot(n.x - x, n.y - y) > SAME)
  let count = 0
  const add = (n: Nest) => {
    nests.push(n)
    had.set(n.kind.id, (had.get(n.kind.id) ?? 0) + 1)
    if (n.kind.how !== 'still' && n.kind.how !== 'roll') {
      count += n.n
    }
  }
  const on = {
    country: (s: number) => s === COUNTRY || s === LAWN,
    town: (s: number) => s === TOWN || s === LAWN,
    water: (s: number) => s === WATER || s === SHALLOW,
    bank: (s: number) => s === COUNTRY || s === LAWN || s === SHALLOW,
    any: (s: number) => s === COUNTRY || s === LAWN || s === TOWN,
  }

  // The cows are the farm's, and it is the farm that says where. Nobody keeps cows in a desert, or on the ice.
  const { cows } = l
  if (cows.length !== 0) {
    const stock =
      { desert: 'camel', tundra: 'reindeer', highland: 'coo', rice: 'buffalo' }[
        map.at(cows[0]!.x, cows[0]!.y, cows[0]!.z) as string
      ] ?? 'cow'
    const kind = must(KINDS.find((k) => k.id === stock))
    const [x, y] = [cows.reduce((v, c) => v + c.x, 0) / cows.length, cows.reduce((v, c) => v + c.y, 0) / cows.length]
    const yard = new Yard(t, cows[0]!.x, cows[0]!.y, 3.4, 0.2, on.any)
    if (yard.area > 4) {
      add({
        kind,
        n: Math.min(cows.length, 4),
        x: Math.hypot(x - cows[0]!.x, y - cows[0]!.y) < 3 && yard.on(x, y) ? x : cows[0]!.x,
        y: yard.on(x, y) ? y : cows[0]!.y,
        z: cows[0]!.z,
        yard,
        farm: true,
      })
    }
    if (yard.area > 4) {
      company(nests[nests.length - 1]!)
    }
  }
  yield

  const zones = (yield* regions(t, map, 1, zoneAt)).filter((r, i) => r.area >= 60 || (r.area >= 7 && i < 6))
  for (const r of zones) {
    r.wild =
      !['swarf', 'glow', 'volcano'].includes(r.biome) ||
      r.cells.filter(([x, y]) => on.country(t.is(x, y))).length > Math.max(40, r.cells.length * 0.12)
  }
  yield
  const ground = zones.reduce((v, r) => v + r.area, 0)
  const most = Math.round(Math.min(MANY, Math.max(FEW, FEW * 0.5 + ground / GROUND)))
  for (const n of nests) {
    const r = zones.find((q) => q.cells.some(([x, y]) => Math.hypot(x - n.x, y - n.y) < 1.5))
    if (r) {
      r.land++
    }
  }
  // Below the part it is always night, and lamps drift about.
  const jelly = cave && KINDS.find((k) => k.id === 'jelly')
  if (cave && jelly) {
    const r = Math.min(9, cave.r * 0.8)
    add({
      kind: jelly,
      n: rng.int(3, 4),
      x: cave.x,
      y: cave.y,
      z: cave.z - 4,
      air: { r, low: cave.z - 6.5, high: cave.z - 2.2 },
      cave: true,
    })
  }
  // Somebody on the ground for every zone, then somebody above it or in its water, and for as long as there is something left a second group and, where it is wide, a third.
  for (const [turn, lands] of [
    [1, true],
    [1, false],
    [2, true],
    [3, true],
  ] satisfies Array<[number, boolean]>) {
    for (const r of zones) {
      if ((lands ? r.land : r.other) >= turn || most - count < 1) {
        continue
      }
      if (r.area < (turn === 1 ? (lands ? 7 : 120) : turn === 2 ? 700 : Math.max(2200, ground * 0.25))) {
        continue
      }
      const nest = yield* another(r, lands)
      if (!nest) {
        continue
      }
      if (lands) {
        r.land++
      } else {
        r.other++
      }
      r.loner ||= nest.n < 2
      add(nest)
      const { kind: k, yard } = nest
      if (k.id === 'coyote' && rng.chance(0.6)) {
        add({ kind: TUMBLEWEED, n: 1, x: nest.x, y: nest.y, z: nest.z, yard })
      }
      company(nest)
      // A hole or two in the middle of it, or a can by the wall that somebody left the lid off.
      if (k.den === 'burrow') {
        add({ kind: BURROW, n: 2, x: nest.x, y: nest.y, z: nest.z, yard })
      }
      if (k.den === 'trash' && yard) {
        const far = (n: number) =>
          Math.hypot(yard.px(n) - nest.x, yard.py(n) - nest.y) + yard.clear(yard.px(n), yard.py(n)) * 3
        const n = yard.spots.reduce((a, b) => (far(b) < far(a) ? b : a))
        add({ kind: TRASH, n: 1, x: yard.px(n), y: yard.py(n), z: nest.z, yard })
      }
    }
  }
  return nests

  /** Who comes along with them, and what the farm has built for them. */
  function company(nest: Nest) {
    const { kind: k, yard } = nest
    if (!yard) {
      return
    }
    if (k.pal === 'egret') {
      add({ kind: EGRET, n: Math.min(2, nest.n), x: nest.x, y: nest.y, z: nest.z, yard })
    }
    if (k.pal === 'sheepdog') {
      add({ kind: SHEEPDOG, n: 1, x: nest.x, y: nest.y, z: nest.z, yard })
      nest.led = true
      cross(nest)
    }
    if (k.den === 'coop') {
      coop(nest)
    }
  }
  /** A shed at the edge of it, with its door to the middle. */
  function coop(nest: Nest) {
    const yard = must(nest.yard, 'yard')
    const { field: f } = l
    const fit = yard.spots
      .map((n) => ({ x: yard.px(n), y: yard.py(n) }))
      .filter(({ x, y }) => {
        const d = Math.hypot(x - nest.x, y - nest.y)
        return d > 1.2 && d < 6 && yard.clear(x, y) > 0.3 && (t.is(x, y) === COUNTRY || t.is(x, y) === LAWN)
      })
    for (let k = 0; k < 40 && fit.length !== 0; k++) {
      const { x, y } = rng.pick(fit)
      const a = Math.atan2(nest.y - y, nest.x - x) + rng.range(-0.5, 0.5)
      const [c, s] = [Math.cos(a), Math.sin(a)]
      const z = t.z(x, y)
      const under: Array<number> = []
      let flat = true
      for (let u = -0.3; u <= 0.5; u += f.c * 0.7) {
        for (let v = -0.26; v <= 0.26; v += f.c * 0.7) {
          const [px, py] = [x + c * u - s * v, y + s * u + c * v]
          if (!(Math.abs(t.z(px, py) - z) < 0.07) || t.is(px, py) === WATER) {
            flat = false
          }
          under.push(f.at(px, py))
        }
      }
      if (!flat) {
        continue
      }
      const was = under.map((n) => t.sort[n])
      for (const n of under) {
        t.sort[n] = FULL
      }
      const next = yard.again()
      let d = 0.5
      while (d < 1.1 && !next.on(x + c * d, y + s * d)) {
        d += 0.05
      }
      if (d < 1.1 && next.area > yard.area * 0.6) {
        nest.yard = next
        add({ kind: COOP, n: 1, x, y, z, yard: next, a, door: d })
        return
      }
      under.forEach((n, i) => {
        t.sort[n] = was[i]!
      })
    }
  }
  /** The road next to a pasture: where they would cross it, and the lanes that have to wait. */
  function cross(nest: Nest) {
    const own = must(nest.yard, 'yard')
    const wide = new Yard(
      t,
      own.x,
      own.y,
      9,
      own.body * 0.8,
      (s) => s === COUNTRY || s === LAWN || s === TOWN || s === ROAD,
    )
    const roads = l.map.lanes.filter((q) => q.kind === 'road' && q.path.length > 5)
    let [at, side, low] = [null as ReadonlyArray<number> | null, { x: 0, y: 0 }, 2.4]
    for (const { path } of roads) {
      path.pts.forEach((p, i) => {
        const [x, y] = p
        if (
          path.at[i]! < 2.2 ||
          path.at[i]! > path.length - 2.2 ||
          Math.hypot(x - own.x, y - own.y) > 12 ||
          !wide.on(x, y)
        ) {
          return
        }
        // By the shortest way over from the grass, and for that not at the far end of the pasture.
        for (const n of own.spots) {
          const [px, py] = [own.px(n), own.py(n)]
          const d = Math.hypot(x - px, y - py) + Math.hypot(px - nest.x, py - nest.y) * 0.08
          if (d < low) {
            low = d
            at = p
            side = { x: px, y: py }
          }
        }
      })
    }
    if (!at) {
      return
    }
    const [x = 0, y = 0] = at
    const lanes = roads.flatMap(({ id, path }) => {
      let [s, d] = [0, 0.9]
      path.pts.forEach(([px, py], i) => {
        const e = Math.hypot(px - x, py - y)
        if (e < d) {
          d = e
          s = path.at[i]!
        }
      })
      return d < 0.9 ? [{ id, from: s - 1.1, to: s + 1.1 }] : []
    })
    // In the middle of it, where it does the most good.
    const mid = lanes.map(({ id, from }) => {
      const { path } = must(l.map.lanes.find((q) => q.id === id))
      return path.pts.reduce((b, q, i) =>
        Math.abs(path.at[i]! - from - 1.1) < Math.abs(path.at[path.pts.indexOf(b)]! - from - 1.1) ? q : b,
      )
    })
    const [mx, my] = [mid.reduce((v, q) => v + q[0], 0) / mid.length, mid.reduce((v, q) => v + q[1], 0) / mid.length]
    nest.road = { yard: wide, ...(wide.on(mx, my) ? { x: mx, y: my } : { x, y }), side, lanes }
  }

  /** One more group for a zone: whoever is at home nowhere else first, and nobody who is on the part already. Only birds come twice. */
  function* another(r: Region, lands: boolean): Steps<Nest | null> {
    const own = KINDS.filter(
      (k) => (k.biome === r.biome || k.also?.includes(r.biome)) && k.id !== 'tumbleweed' && onLand(k) === lands,
    )
    const free = own.filter(
      (k) =>
        ((had.get(k.id) ?? 0) === 0 || (k.home === 'sky' && (had.get(k.id) ?? 0) < 2)) &&
        !(k.den === 'burrow' && ((had.get('burrow') ?? 0) !== 0 || rng.chance(0.6))) &&
        (k.rare === undefined || rng.chance(k.rare)),
    )
    const order = free
      .map((k) => ({
        k,
        v:
          rng.next() +
          (k.biome === r.biome ? 0 : 0.8) +
          (PLAIN.has(k.id) ? (k.id === 'duck' ? 0.3 : 0.7) : 0) +
          ((had.get(k.id) ?? 0) !== 0 ? 1.5 : 0) +
          (r.loner && k.many[1] < 2 ? 0.7 : 0),
      }))
      .sort((a, b) => a.v - b.v)
    for (const { k } of order) {
      const nest = find(k, r)
      yield
      if (nest) {
        return nest
      }
    }
    return null
  }
  function find(k: Kind, r: Region): Nest | null {
    const f = frameOf(k)
    const pool = places(k, r)
    if (pool.length === 0) {
      return null
    }
    const spots = Array.from({ length: Math.min(k.home === 'cliff' ? 120 : 46, pool.length * 3) }, () => rng.pick(pool))
    // The higher up the better, for those who climb.
    if (k.home === 'cliff') {
      spots.sort((a, b) => t.z(...b) - t.z(...a))
    }
    const least = Math.max(1, k.many[0] - 1)
    // Where there are few zones the groups are larger.
    const want = Math.min(most / zones.length > 11 ? k.many[1] : rng.int(...k.many), Math.max(most - count, least))
    if (want > most - count + 1) {
      return null
    }
    // Low over the water, and never far from it.
    if (k.habit === 'hover') {
      for (const [x, y] of spots.slice(0, 24)) {
        if (!alone(k, x, y) || lone(k, x, y) < 7) {
          continue
        }
        const yard = new Yard(t, x, y, k.room, 0.14, (s) => on.water(s) || on.country(s))
        if (yard.area > 5) {
          return { kind: k, n: want, x: yard.px(yard.spots[0]!), y: yard.py(yard.spots[0]!), z: t.z(x, y), yard }
        }
      }
      return null
    }
    if (k.home === 'sky' || k.home === 'tree') {
      for (const [x, y] of spots.slice(0, 14)) {
        if (!alone(k, x, y) || lone(k, x, y) < 12) {
          continue
        }
        const near = t.perches.filter(
          (p) => Math.hypot(p.x - x, p.y - y) < Math.min(k.room, 8) && map.at(p.x, p.y, p.z) === r.biome,
        )
        if (k.home === 'tree') {
          const seats = near.flatMap((p) =>
            p.r > 0.45 && f.long < 0.4
              ? [p, { ...p, x: p.x + p.r * 0.62, y: p.y + p.r * 0.2, z: p.z - (p.z - p.low) * 0.2 }]
              : [p],
          )
          if (k.id === 'sloth') {
            const p = near.find((q) => q.z - q.low > 0.6 && q.low > t.z(q.x, q.y) + 0.3)
            if (!p) {
              continue
            }
            const s = { x: p.x + p.r * 0.75, y: p.y, z: p.low - 0.1, r: 0.1, low: p.low }
            return { kind: k, n: 1, x: s.x, y: s.y, z: s.z, perches: [s] }
          }
          if (near.length < 3 || seats.length < want + 2) {
            continue
          }
          return { kind: k, n: want, x, y, z: near[0]!.z, perches: seats.slice(0, 24) }
        }
        // Who flies at night has to hang somewhere by day.
        if (k.awake === 'night' && near.length < want) {
          continue
        }
        const z = t.z(x, y)
        const high = around(x, y, Math.min(k.room, 9)) + (k.id === 'butterfly' ? 0.3 : k.id === 'jelly' ? 1 : 1.6)
        // Under a roof there is nothing to soar in.
        if (!(high < z + 24)) {
          continue
        }
        const yard = near.length >= want ? undefined : new Yard(t, x, y, 5, 0.2, on.country)
        return {
          kind: k,
          n: want,
          x,
          y,
          z,
          air: { r: k.room * 0.72, low: high, high: high + (k.many[1] <= 3 ? 4 : 2.2) },
          perches: near.length >= want ? near.slice(0, 20) : undefined,
          yard: yard && yard.area > 6 ? yard : undefined,
        }
      }
      return null
    }
    const long = f.long
    const body = Math.min(0.24, long * 0.3)
    const where =
      k.home === 'water'
        ? on.water
        : k.home === 'street'
          ? on.town
          : k.wades
            ? on.bank
            : k.den === 'burrow'
              ? on.country
              : r.wild
                ? on.country
                : on.any
    const steep = k.home === 'cliff' ? 1.05 : k.steep || k.home === 'hill' ? 0.85 : 0.5
    let [best, high]: [Nest | null, number] = [null, 0]
    let tries = 12
    for (const [x, y] of spots) {
      const s = t.is(x, y)
      if (!where(s)) {
        continue
      }
      if (!alone(k, x, y) || lone(k, x, y) < OTHER + k.room * 0.4) {
        continue
      }
      // Well inside its own country: a penguin has no business in the dunes next door.
      const deep = inland(x, y)
      if (deep < Math.min(2.5, Math.sqrt(r.area) * 0.12)) {
        continue
      }
      if (k.home === 'wood' && t.perches.length !== 0 && !t.perches.some((p) => Math.hypot(p.x - x, p.y - y) < 5)) {
        continue
      }
      if (k.home === 'street' && !people(k, x, y)) {
        continue
      }
      if (--tries < 0) {
        break
      }
      const yard = new Yard(
        t,
        x,
        y,
        Math.min(k.room, 10),
        body,
        where,
        steep,
        k.wades ? Math.min(0.09, f.tall * 0.4) : 0,
      )
      if (yard.area < 1) {
        continue
      }
      // Not in single file along a verge or a ledge.
      if (k.home !== 'street' && !k.den && yard.wide < Math.min(1.6, k.room * 0.25)) {
        continue
      }
      // Water to swim in, not a puddle to turn round in.
      if (k.home === 'water' && yard.wide < Math.max(0.8, long * 1.6)) {
        continue
      }
      // Room to move, or nobody at all: a pasture of some body lengths, more for every one of them.
      const each = Math.max(0.5, (long * 2.3) ** 2)
      const need = Math.max((long * 4.2) ** 2, k.home === 'street' ? 1.5 : 4)
      if (yard.area < need) {
        continue
      }
      const n = Math.min(want, Math.floor(yard.area / each))
      if (n < least) {
        continue
      }
      // The roomiest place near by may be across the border.
      const m = middle(yard, x, y)
      if (map.at(m.x, m.y, m.z) !== r.biome) {
        continue
      }
      let score =
        Math.min(1, yard.area / (k.room * k.room * 1.6)) +
        Math.min(1, deep / 8) * 0.35 +
        Math.min(1, lone(k, x, y) / 40) * 0.5 +
        rng.next() * 0.3
      // As steep as its legs are made for.
      if (k.home === 'hill') {
        score +=
          1 -
          Math.min(1, Math.abs(Math.hypot(t.z(x + 1, y) - t.z(x - 1, y), t.z(x, y + 1) - t.z(x, y - 1)) / 2 - 0.32) * 4)
      }
      if (k.home === 'cliff') {
        const slope = Math.abs(t.z(x + 1, y) - t.z(x - 1, y)) + Math.abs(t.z(x, y + 1) - t.z(x, y - 1))
        score += Math.min(1.4, slope) + Math.min(2.5, Math.max(0, t.z(x, y) - t.l.field.heightAt(x, y)) * 0.5)
      }
      const nest: Nest = { kind: k, n, ...m, yard }
      if (k.habit === 'climb' || k.habit === 'lurk') {
        nest.trunks = t.trunks.filter(
          (q) =>
            Math.hypot(q.x - yard.x, q.y - yard.y) < k.room &&
            (k.habit === 'climb' || q.r > 0.12) &&
            [0, 1, 2, 3, 4, 5].some((i) =>
              yard.on(q.x + Math.cos(i * 1.05) * (q.r + body + 0.25), q.y + Math.sin(i * 1.05) * (q.r + body + 0.25)),
            ),
        )
        // Without anything to stand behind it would be seen, and that must not happen.
        if (k.habit === 'lurk' && nest.trunks.length < 3) {
          continue
        }
        score += Math.min(1, nest.trunks.length * 0.25)
      }
      if (score > high) {
        high = score
        best = nest
      }
    }
    return best
  }
  /** The part of a region that is worth a look: by the water, under trees, at a door, or where it is steep. */
  function places(k: Kind, r: Region): Array<[number, number]> {
    const what =
      k.home === 'street'
        ? k.id
        : k.dry && t.wet.size === 0
          ? 'open'
          : k.home === 'shore' && k.steep
            ? 'brink'
            : k.habit === 'hover' && t.wet.size !== 0
              ? 'shore'
              : k.home
    r.fit ??= new Map()
    let list = r.fit.get(what)
    if (list) {
      return list
    }
    const near = (x: number, y: number, far: number) =>
      t.perches.some((p) => Math.abs(p.x - x) < far && Math.abs(p.y - y) < far)
    const rise = ([x, y]: [number, number]) => Math.hypot(t.z(x + 1, y) - t.z(x - 1, y), t.z(x, y + 1) - t.z(x, y - 1))
    if (what === 'shore') {
      list = r.cells.filter(([x, y]) => t.wet.size !== 0 && on.bank(t.is(x, y)) && shore(x, y))
    } else if (what === 'brink') {
      const wet = r.cells.filter(([x, y]) => t.is(x, y) === COUNTRY && shore(x, y, 9))
      const high = wet.filter(([x, y]) => shore(x, y, 9, 0.3))
      list = high.length > 8 ? high : wet
    } else if (what === 'hill') {
      list = r.cells.filter((q) => {
        const v = rise(q)
        return t.is(...q) === COUNTRY && v > 0.3 && v < 1.5
      })
    } else if (what === 'water') {
      list = r.cells.filter(([x, y]) => t.wet.size !== 0 && on.water(t.is(x, y)))
    } else if (what === 'tree') {
      list = r.cells.filter(([x, y]) => near(x, y, 3))
    } else if (what === 'cliff') {
      const steep = r.cells.filter((q) => rise(q) > 0.5)
      list = steep.length > 12 ? steep : r.cells
    } else if (k.home === 'street') {
      list = r.cells.filter(([x, y]) => on.town(t.is(x, y)) && people(k, x, y))
    } else {
      list = r.cells
    }
    r.fit.set(what, list)
    return list
  }
  /** The place with the most room round it, near the middle. */
  function middle(yard: Yard, x: number, y: number) {
    let [bx, by, v] = [yard.px(yard.spots[0]!), yard.py(yard.spots[0]!), -1]
    for (const n of yard.spots) {
      const [px, py] = [yard.px(n), yard.py(n)]
      const q = Math.min(1.5, yard.clear(px, py)) - Math.hypot(px - x, py - y) * 0.1
      if (q > v) {
        v = q
        ;[bx, by] = [px, py]
      }
    }
    return { x: bx, y: by, z: yard.z(bx, by) }
  }
  /** Water within a few steps, and not at the bottom of a pit. */
  function shore(x: number, y: number, high = 1.2, least = -1.2) {
    const z = t.z(x, y)
    for (let a = 0; a < 6.28; a += 0.78) {
      for (const d of [1, 2.2]) {
        const [u, v] = [x + Math.cos(a) * d, y + Math.sin(a) * d]
        const up = z - t.z(u, v)
        if (t.is(u, v) === WATER && up < high && up > least) {
          return true
        }
      }
    }
    return false
  }
  /** Pigeons where somebody drops crumbs, cats by somebody's door, raccoons round the back. */
  function people(k: Kind, x: number, y: number) {
    const { buildings } = l.map
    if (k.id === 'pigeon') {
      return buildings.some(
        (b) => (b.use === 'cafe' || b.use === 'shop') && Math.hypot(b.door.x - x, b.door.y - y) < 3.5,
      )
    }
    const door = Math.min(...buildings.map((b) => (HOMES.has(b.use) ? Math.hypot(b.door.x - x, b.door.y - y) : 99)))
    return k.id === 'cat' ? door < 2.2 : door > 1.4 && door < 4.5
  }
  function around(x: number, y: number, r: number) {
    let z = -Infinity
    for (let i = -r; i <= r; i += 1.5) {
      for (let j = -r; j <= r; j += 1.5) {
        if (Math.hypot(i, j) <= r) {
          z = Math.max(z, top(x + i, y + j))
        }
      }
    }
    return z
  }
}
