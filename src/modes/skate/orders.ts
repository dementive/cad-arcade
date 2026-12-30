// The shop's work order for a part: stops to skate to, one after the other, found from the part's features, and the progress through them.

import { must } from '../../core/must'
import { Vector3 } from 'three'
import type { Part } from '../../core/part'
import type { Op, Shop, ShopFeature } from '../../core/shop'
import {
  faceOf,
  isHole,
  isPocket,
  kindOf,
  longOnes,
  nameOf,
  placeOf,
  say,
  tightOnes,
  workOf,
} from '../../core/shopfacts'
import { closest } from '../../core/surface'
import type { Park, Rail } from './park'
import { railPoint } from './rails'
import type { Sim } from './sim'

/** One line of the traveler, as something to skate. */
export interface Stop {
  /** The operations it stands for; none on a part without a plan. */
  ops: Array<Op>
  /** 'Op 20', or the feature. */
  name: string
  /** What the shop did here. */
  work: string
  /** What you do here. */
  how: string
  kind: 'grind' | 'flip' | 'manual' | 'wall' | 'over' | 'thread'
  /** Where the sign hangs. */
  at: Vector3
  features: Array<ShopFeature>
  rails: Array<Rail>
  /** Park units, for a grind. */
  need: number
  /** What to jump over or squeeze through. */
  spots: Array<{ center: Vector3; radius: number }>
}

/** What a kind of stop says about itself: the rest is filled in from the operation or feature. */
type Made = Pick<Stop, 'kind' | 'how' | 'at'> & Partial<Stop>

const p = new Vector3()
const q = new Vector3()
/** Which face of the part is under, or right behind, a place in the park. */
const faceNear = (park: Park, at: Vector3, most = 2.5) => {
  const hit = closest(park.part, p.copy(at).divideScalar(park.k))
  return hit.distance * park.k < most ? faceOf(park.part, hit.triangle) : -1
}
const on = (list: Array<ShopFeature>, face: number) => face >= 0 && list.some((f) => f.faces.includes(face))

/** The faces on both sides of an edge, a step at a time. */
const besides = new WeakMap<Rail, Array<Set<number>>>()
const beside = (park: Park, rail: Rail) => {
  const known = besides.get(rail)
  if (known) {
    return known
  }
  const step = Math.max(3, rail.length / 40)
  const list: Array<Set<number>> = []
  for (let d = 1; d < rail.length; d += step) {
    railPoint(rail, d, q)
    list.push(
      new Set(
        (
          [
            [1.5, 0],
            [-1.5, 0],
            [0, 1.5],
            [0, -1.5],
          ] as const
        ).map(([x, y]) => faceNear(park, new Vector3(q.x + x, q.y + y, q.z - 0.5))),
      ),
    )
  }
  besides.set(rail, list)
  return list
}
/** How much of an edge is an edge of these. */
const share = (park: Park, rail: Rail, list: Array<ShopFeature>) => {
  const steps = beside(park, rail)
  return steps.filter((s) => [...s].some((f) => on(list, f))).length / (steps.length !== 0 ? steps.length : 1)
}
/** How far up from the nearest floor you can stand on, or Infinity. */
export const above = (park: Pick<Park, 'floor'>, at: Vector3, apart = 14) => {
  let best = Infinity
  for (const f of park.floor) {
    if (Math.hypot(f.x - at.x, f.y - at.y) < apart) {
      best = Math.min(best, Math.abs(at.z - f.z))
    }
  }
  return best
}
export const reachable = (park: Pick<Park, 'floor'>, rail: Rail) =>
  [0.2, 0.5, 0.8].filter((t) => above(park, railPoint(rail, rail.length * t, q), 24) < 11).length > 1

/** Whether something round this wide is that very feature, and not the bigger step above it. */
const fits = (f: ShopFeature, mm: number) =>
  f.diameter !== undefined && f.diameter !== 0
    ? Math.abs(f.diameter / mm - 1) < 0.04
    : /fillet$/.test(f.type) && f.radius !== undefined && f.radius !== 0 && Math.abs((f.radius * 2) / mm - 1) < 0.04
/** 'Ø13.34 Boss Hop' for something round, by the feature it really is. */
export const roundName = (part: Part, face: number, post: boolean, mm: number) => {
  const list = part.shop?.features.filter((x) => x.faces.includes(face)) ?? []
  const f = list.find((x) => fits(x, mm))
  // Neither hole nor boss: the round corner of a pocket.
  if (!f) {
    return list.some(isPocket) ? `R${say(Math.round(mm * 5) / 10)} Corner ${post ? 'Hop' : 'Gap'}` : undefined
  }
  const name = nameOf(f).replace(/(^| )[a-z]/g, (c) => c.toUpperCase())
  return `${name} ${post ? 'Hop' : 'Gap'}`
}

/** A tight spot with room for a skateboard, if there is one. */
const squeeze = (park: Park, shop: Shop) => {
  for (const f of tightOnes(shop)) {
    if (f.dir.z < 0.9) {
      continue
    }
    const spots = f.pinches
      .map((x) => ({ d: x.d, center: x.at.clone().multiplyScalar(park.k) }))
      .filter(
        ({ center: c }) =>
          above(park, c, 24) < 6 && park.field.xyz(c.x, c.y, c.z + 3) > 2.4 && park.field.xyz(c.x, c.y, c.z + 6) > 3.4,
      )
    if (spots.length !== 0) {
      return {
        f,
        gap: must(f.gap, 'gap'),
        spots: spots.map(({ center, d }) => ({ center, radius: Math.max(5, (d * park.part.scale * park.k) / 2) })),
      }
    }
  }
  return undefined
}

/** Gaps worth asking for: on a part that is known, only things on it that are low enough to clear. */
export const callable = (park: Park) =>
  park.part.shop
    ? park.gaps.filter((g) => g.over && (!/^(bore|post)/.test(g.id) || above(park, g.over.center) < 11))
    : park.gaps

/** 'Adaptive rough, Ø3.97 and Ø3.18' */
const workOn = (ops: Array<Op>) =>
  [ops.map(workOf), ops.map((o) => `Ø${say(o.tool.diameter ?? 0)}`)]
    .map((l, i) => [...new Set(l)].map((w, j) => (j !== 0 && i === 0 ? w.toLowerCase() : w)).join(' and '))
    .join(', ')

/** The gaps over real things that are low enough to get over, one of each name, easiest first. */
export const lowGaps = (park: Park) =>
  park.gaps
    .filter(
      (g, i, all) =>
        g.over &&
        /^(bore|post)/.test(g.id) &&
        above(park, g.over.center) < 11 &&
        all.findIndex((o) => o.name === g.name) === i,
    )
    .sort((a, b) => a.base - b.base)

/** The plan, as far as a skateboard can follow it. */
const stopsOf = (park: Park): Array<Stop> => {
  const { shop } = park.part
  if (!shop || park.stations) {
    return []
  }
  const rails = park.rails.filter(
    (r) => /^the (Rim|Ledge|Block|Curb)$/.test(r.name) && r.length > 20 && reachable(park, r),
  )
  const floor = park.floor.map((at) => ({ at, face: faceNear(park, at) }))
  const tight = squeeze(park, shop)
  const middle = (list: Array<Vector3>) => {
    const c = list.reduce((t, x) => t.add(x), new Vector3()).divideScalar(list.length)
    return list.reduce((a, b) => (b.distanceToSquared(c) < a.distanceToSquared(c) ? b : a)).clone()
  }
  /** Every ring on top of something round is its edge: nobody can tell them apart at speed. */
  const crowns = (list: Array<ShopFeature>, r: Rail) =>
    r.closed &&
    park.posts.some((b) => {
      const { face } = b
      if (face === undefined || !list.some((f) => f.faces.includes(face)) || Math.abs(r.z - b.center.z) > 4) {
        return false
      }
      return r.points.every((x) => Math.hypot(x.x - b.center.x, x.y - b.center.y) < b.radius + 1)
    })
  const railsOf = (list: Array<ShopFeature>, not: Array<ShopFeature> = []) =>
    rails.filter(
      (r) => crowns(list, r) || (share(park, r, list) > 0.6 && (not.length === 0 || share(park, r, not) < 0.3)),
    )
  const where = (list: Array<ShopFeature>) => floor.filter((x) => on(list, x.face)).map((x) => x.at)
  const walls = (list: Array<ShopFeature>) =>
    park.walls.filter((w) => Math.abs(w.normal.z) < 0.5 && on(list, faceNear(park, w.point, 5))).map((w) => w.point)
  const round = (list: Array<ShopFeature>) =>
    [...park.bores, ...park.posts].filter((b) => {
      const { face } = b
      return (
        face !== undefined &&
        list.some((f) => f.faces.includes(face) && fits(f, (b.radius * 2) / park.k / park.part.scale)) &&
        b.radius >= 2.6 &&
        above(park, b.center) < 11
      )
    })
  const thing = (list: Array<ShopFeature>) => {
    const f = list[0]!
    const name = nameOf(f)
    if (name === 'outside' || !list.every((o) => nameOf(o) === name)) {
      return 'top'
    }
    if (name !== 'face') {
      return name
    }
    const { x, y, z } = f.dir
    return Math.abs(z) > 0.7
      ? 'top'
      : `${Math.abs(x) > Math.abs(y) ? (x > 0 ? 'east' : 'west') : y > 0 ? 'north' : 'south'} side`
  }

  const grind = (list: Array<ShopFeature>, fine: boolean, not?: Array<ShopFeature>): Made | undefined => {
    const some = railsOf(list, not)
    if (some.length === 0) {
      return undefined
    }
    const best = some.reduce((a, b) => (b.length > a.length ? b : a))
    const need = Math.min(fine ? 42 : 26, best.length * 0.5)
    const mm = say(Math.round((need / park.k / park.part.scale) * 10) / 10)
    return {
      kind: 'grind',
      rails: some,
      need,
      how: `Grind ${mm} mm of ${kindOf(list[0]!) === 'outside' ? ((not?.length ?? 0) !== 0 ? 'any other edge' : 'the outside edge') : isPocket(list[0]!) ? `the ${thing(list)} rim` : `${list.length > 1 && (list[0]!.diameter ?? 0) !== 0 ? 'a' : 'the'} ${thing(list).replace(' side', '')} edge`}`,
      at: railPoint(best, best.length / 2, new Vector3()),
    }
  }
  const over = (list: Array<ShopFeature>): Made | undefined => {
    const some = round(list)
    if (some.length !== 0) {
      return {
        kind: 'over',
        spots: some.map((b) => ({ center: b.center, radius: b.radius })),
        how: `Jump over ${some.length > 1 ? 'a' : 'the'} ${thing(list)}`,
        at: some[0]!.center.clone(),
      }
    }
    return undefined
  }
  const flat = (list: Array<ShopFeature>, kind: 'flip' | 'manual'): Made | undefined => {
    const some = where(list)
    if (some.length > 8) {
      return {
        kind,
        how: `${kind === 'flip' ? 'Land a flip' : 'Hold a manual'} ${thing(list) === 'top' ? 'on top of the part' : `${isPocket(list[0]!) ? 'in' : 'on'} the ${thing(list)}`}`,
        at: middle(some),
      }
    }
    return undefined
  }
  const wall = (list: Array<ShopFeature>): Made | undefined => {
    const some = walls(list)
    if (some.length > 2) {
      return {
        kind: 'wall',
        how: `Ride up ${list.length > 1 ? 'a' : 'the'} ${thing(list)}${isPocket(list[0]!) ? ' wall' : ''}`,
        at: middle(some),
      }
    }
    return undefined
  }
  const blank = {
    features: new Array<ShopFeature>(),
    rails: [],
    need: 0,
    spots: new Array<Stop['spots'][number]>(),
    ops: new Array<Op>(),
  }

  if (shop.ops.length === 0) {
    // No plan, so the inspector's round: one of each kind of thing that can be got to.
    const up = shop.main.filter((f) => f.dir.z > 0.9 && f.depth > 0.6)
    const list: Array<Stop> = []
    const add = (test: (f: ShopFeature) => boolean, make: (list: Array<ShopFeature>) => Made | undefined) => {
      for (const f of up.filter(test)) {
        const same = (f.diameter ?? 0) !== 0 ? up.filter((o) => nameOf(o) === nameOf(f)) : [f]
        const how = make(same)
        if (!how) {
          continue
        }
        const name = nameOf(f)
        list.push({
          ...blank,
          name: name[0]!.toUpperCase() + name.slice(1),
          work:
            isHole(f) && f.type === 'through_hole'
              ? 'through'
              : `${say(f.depth)} ${(f.diameter ?? 0) !== 0 && !isHole(f) ? 'high' : 'deep'}`,
          features: same,
          ...how,
        })
        return
      }
    }
    add(
      (f) => f.type === 'pocket',
      (l) => flat(l, 'manual'),
    )
    add(isPocket, (l) => wall(l))
    add(
      (f) => kindOf(f) === 'boss',
      (l) => over(l),
    )
    add(
      (f) => kindOf(f) === 'boss',
      (l) => grind(l, false),
    )
    add(
      (f) => isHole(f) || f.counterbore,
      (l) => over(l),
    )
    return list
  }

  const list: Array<Stop> = []
  for (const op of shop.ops) {
    const mine = op.features
    const f = mine[0]
    if (!f) {
      continue
    }
    const rough = /Rough/.test(op.intent)
    const walled = /Wall/.test(op.intent)
    const last = list[list.length - 1]
    let how: Made | undefined
    if (isHole(f)) {
      how = over(mine)
    } else if (
      tight &&
      mine.includes(tight.f) &&
      op.tool.diameter !== undefined &&
      op.tool.diameter < tight.gap &&
      rough
    ) {
      how = {
        kind: 'thread',
        how: `Skate through the ${say(tight.gap)} mm gap`,
        spots: tight.spots,
        at: tight.spots[0]!.center.clone(),
      }
    } else if (walled) {
      how = grind(mine, true, last?.kind === 'grind' ? last.features : undefined) ?? grind(mine, true) ?? wall(mine)
    } else {
      how = flat(mine, rough ? 'flip' : 'manual') ?? grind(mine, !rough)
    }
    if (!how) {
      continue
    }
    // Two in a row that ask for the same thing in the same place are one.
    if (last && last.kind === how.kind && last.how === how.how && last.ops[0]!.setup === op.setup) {
      last.ops.push(op)
      last.name = `Op ${last.ops.map((o) => o.n).join(last.ops.length > 2 ? ', ' : ' and ')}`
      last.work = workOn(last.ops)
      continue
    }
    list.push({ ...blank, ops: [op], name: `Op ${op.n}`, work: workOn([op]), features: mine, ...how })
  }
  return list
}

/** Follows somebody round the stops, one after the other. */
export class Orders {
  readonly stops: Array<Stop>
  /** The next one; all done when it is past the last. */
  next = 0
  private run = 0
  /** The longest grind on each edge in this run. */
  private readonly best = new Map<Rail, number>()
  private ground = 0
  private last: Rail | null = null
  private readonly was = new Vector3()
  private flipped = false
  private air = false
  private over = false
  private held = 0
  readonly park: Park
  constructor(park: Park) {
    this.park = park
    this.stops = stopsOf(park)
  }
  reset() {
    this.next = 0
    this.best.clear()
    this.clear()
  }
  private clear() {
    this.run = this.held = 0
    this.flipped = this.over = false
  }
  get stop(): Stop | undefined {
    return this.stops[this.next]
  }
  /** How many stops the first setup has. */
  get first() {
    const other = this.stops.findIndex((s) => s.ops[0] && s.ops[0].setup !== this.stops[0]!.ops[0]!.setup)
    return other < 0 ? this.stops.length : other
  }
  longest(rails: Array<Rail>) {
    return Math.max(0, ...rails.map((r) => this.best.get(r) ?? 0))
  }
  /** Call often. Gives the stop that has just been finished. */
  step(sim: Sim, dt: number): Stop | undefined {
    const moved = Math.min(4, this.was.distanceTo(sim.p))
    if (sim.rail !== this.last) {
      this.ground = 0
    }
    this.last = sim.rail
    if (sim.mode === 'grind' && sim.rail) {
      this.best.set(sim.rail, Math.max(this.best.get(sim.rail) ?? 0, (this.ground += moved)))
    } else {
      this.ground = 0
    }
    const s = this.stop
    if (!s) {
      return void this.was.copy(sim.p)
    }
    let done = false
    const landed = this.air && sim.mode !== 'air' && sim.mode !== 'bail'
    if (sim.mode === 'bail') {
      this.clear()
    }
    if (s.kind === 'grind') {
      // A rough pass and a finish pass on one edge are two grinds.
      if (sim.mode === 'grind' && sim.rail && s.rails.includes(sim.rail)) {
        this.run += moved
      } else {
        this.run = 0
      }
      done = this.run >= s.need
    } else if (s.kind === 'flip') {
      if (sim.mode === 'air' && sim.flip) {
        this.flipped = true
      }
      if (landed) {
        done = this.flipped && on(s.features, faceNear(this.park, sim.p, 4))
        this.flipped = false
      }
    } else if (s.kind === 'manual') {
      this.held = sim.manual && on(s.features, faceNear(this.park, sim.p, 4)) ? this.held + dt : 0
      done = this.held > 0.35
    } else if (s.kind === 'wall') {
      this.held =
        (sim.mode === 'ride' && sim.normal.z < 0.72) || sim.plant || sim.time - sim.plantDone < 0.3
          ? on(s.features, faceNear(this.park, sim.p, 6))
            ? this.held + dt
            : 0
          : 0
      done = this.held > 0.05
    } else if (s.kind === 'thread') {
      done =
        sim.mode !== 'bail' &&
        s.spots.some(
          (g) =>
            Math.hypot(sim.p.x - g.center.x, sim.p.y - g.center.y) < g.radius && Math.abs(sim.p.z - g.center.z) < 14,
        )
    } else {
      if (
        sim.mode === 'air' &&
        s.spots.some(
          (g) => Math.hypot(sim.p.x - g.center.x, sim.p.y - g.center.y) < g.radius && sim.p.z > g.center.z + 0.6,
        )
      ) {
        this.over = true
      }
      if (landed || sim.mode === 'ride') {
        done = this.over
        this.over = false
      }
    }
    this.air = sim.mode === 'air'
    this.was.copy(sim.p)
    if (!done) {
      return
    }
    this.clear()
    // The same edge again needs a new grind.
    if (s.kind === 'grind') {
      this.run = -1e3
    }
    this.next++
    return s
  }
}

/** Says what you are skating on, the first time in a run, when there is something to say. */
export class Spots {
  private readonly seen = new Set<string>()
  private wait = 5
  private left = 6
  readonly park: Park
  constructor(park: Park) {
    this.park = park
  }
  reset() {
    this.seen.clear()
    this.wait = 5
    this.left = 6
  }
  step(sim: Sim, dt: number): ShopFeature | undefined {
    const { shop } = this.park.part
    this.wait -= dt
    if (!shop || this.left === 0 || this.wait > 0 || sim.mode !== 'ride' || sim.tricks.length !== 0) {
      return
    }
    this.wait = 0.15
    const f = shop.of[faceNear(this.park, sim.p, 4)]
    if (!f || !SPOTS.test(f.type) || this.seen.has(f.type)) {
      return
    }
    this.seen.add(f.type)
    this.wait = 13
    this.left--
    return f
  }
}
const SPOTS = /hole|pocket|circular_wall|undercut|fillet|chamfer|slanted/

/** Floor nearest the narrowest place and nearest the longest reach, for things worth finding. */
export const hiding = (part: Part, k: number, floor: Array<Vector3>, clear: (at: Vector3) => boolean) => {
  const { shop } = part
  const found: Array<{ at: Vector3; says: string }> = []
  if (!shop) {
    return found
  }
  const near = (to: Vector3, most: number) => {
    let best: Vector3 | undefined
    let far = most
    for (const f of floor) {
      const d = Math.hypot(f.x - to.x, f.y - to.y)
      if (d < far && Math.abs(f.z - to.z) < 40 && clear(f)) {
        ;[best, far] = [f, d]
      }
    }
    return best
  }
  for (const f of tightOnes(shop)) {
    if (f.dir.z < 0.9 || f.depth < 1) {
      continue
    }
    const at = f.pinches.map((x) => near(x.at.clone().multiplyScalar(k), 16)).find((x) => x)
    if (!at) {
      continue
    }
    found.push({ at, says: `by the ${say(must(f.gap, 'gap'))} mm gap` })
    break
  }
  for (const f of longOnes(shop)) {
    if (!isHole(f) || f.dir.z < 0.9) {
      continue
    }
    const at = near(placeOf(part, f).at.multiplyScalar(k), 16)
    if (!at || found.some((o) => o.at.distanceTo(at) < 30)) {
      continue
    }
    found.push({ at, says: `by the ${nameOf(f)}, ${say(f.reach)} mm of reach` })
    break
  }
  return found
}
