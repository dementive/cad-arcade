/** How a paper-plane level is laid out: the land, the drawing sheets, the pickups and the orders. */

import { must, or } from '../../../../core/must'
import * as P from './props'
import { Vector3, Quaternion } from 'three'
import { Z, type Lift, DOWN, LENS, CAPTION, SETS, SHEETS, type Blower, type Order } from './paper-kit'
import type { Paperplane } from './paper'
import { Herd } from './air'
import * as H from './hangar'
import type { Feature } from '../../plan/features'
import { turnTo, clamp } from './wings'

const q_ = new Quaternion()
const v_ = new Vector3()

export const layLand = function* (game: Paperplane) {
  const { world, solid, chart } = game.air
  const { part, top, plan } = world
  let seed = or((plan.seed >>> 0) % 2147483647, 7)
  const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  yield* P.survey(world, solid, game.sites)
  const { sites } = game
  const middle = part.center
  // Where to throw from: the highest there is, and three more high ones far apart.
  const high = [...sites].filter((s) => s.what !== 'leaves' && s.what !== 'water').sort((a, b) => b.z - a.z)
  const name = (p: { x: number; y: number }, other: string) => {
    const s = top.places
      .filter((q) => /^[A-Z]/.test(q.is) && q.is.length < 26)
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]
    return s && Math.hypot(s.x - p.x, s.y - p.y) < s.r + 4 && !game.places.some((q) => q.name === s.is) ? s.is : other
  }
  const span = Math.max(part.size.x, part.size.y)
  for (const s of high) {
    if (game.places.length >= 4) {
      break
    }
    if (game.places.some((p) => Math.hypot(p.at.x - s.x, p.at.y - s.y) < span * 0.34)) {
      continue
    }
    const at = new Vector3(s.x, s.y, s.z + 1.1)
    if (!solid.free(at, 0.8, 0.16)) {
      continue
    }
    game.places.push({
      at,
      name: name(s, ['Highest roof', 'The other roof', 'The balcony', 'The crow’s nest'][game.places.length]!),
      yaw: Math.atan2(middle.y - s.y, middle.x - s.x),
    })
  }
  if (game.places.length === 0) {
    game.places.push({ at: new Vector3(middle.x, middle.y, part.max.z + 8), name: 'A cloud', yaw: 0 })
  }
  for (const p of game.places) {
    // Not with the nose on a mast: a step aside, where there is air all round.
    const { x, y } = p.at
    for (let i = 0; i < 33 && !game.air.solid.free(p.at, 1.25, 0.05); i++) {
      const r = 1.3 + Math.floor(i / 8) * 0.8
      p.at.set(x + Math.cos(i * 0.785) * r, y + Math.sin(i * 0.785) * r, p.at.z)
    }
    p.yaw = game.clear(p.at, p.yaw)
  }
  // Where the city is flat, no roof is high enough: then a balloon is moored there.
  const balloons: Array<Vector3> = []
  for (const [i, p] of game.places.entries()) {
    const round = sites
      .filter((s) => Math.hypot(s.x - p.at.x, s.y - p.at.y) < 38)
      .map((s) => s.z)
      .sort((a, b) => a - b)
    const low = round[Math.floor(round.length * 0.5)] ?? p.at.z - 20
    if (p.at.z - low > 13) {
      continue
    }
    const foot = p.at.z - 1.1
    const up = new Vector3(p.at.x, p.at.y, low + 20 + i)
    if (!solid.free(up, 4, 0.16)) {
      continue
    }
    balloons.push(up.clone())
    // The line runs off to one side: nobody looks through it.
    const to = new Vector3(p.at.x + Math.sin(p.yaw) * 5, p.at.y - Math.cos(p.yaw) * 5, foot)
    const from = new Vector3(up.x, up.y, up.z - 1.7)
    const rope = game.air.mesh(P.rope(from.distanceTo(to)))
    rope.position.copy(to)
    rope.quaternion.setFromUnitVectors(Z, from.clone().sub(to).normalize())
    game.air.stuff.add(rope)
    game.ropes.push({ mesh: rope, of: i })
    p.at.set(up.x + Math.cos(p.yaw) * 1.9, up.y + Math.sin(p.yaw) * 1.9, up.z - 4.3)
    p.name = ['The moored balloon', 'The other balloon', 'The third balloon', 'The spare balloon'][i]!
    yield
  }
  if (balloons.length !== 0) {
    const h = (game.moored = new Herd(H.balloon(), game.air.material, 4, true))
    h.begin()
    balloons.forEach((p, i) =>
      h.put(p, q_.identity(), 2.1, H.tint(['#e8622c', '#2e86ab', '#7a9e3c', '#8e5aa8'][i % 4]!)),
    )
    h.end()
    game.air.stuff.add(h.mesh)
  }
  if (game.kept.from >= game.places.length) {
    game.kept.from = 0
  }
  yield
  // Warm air: chimneys, vents, springs; and drums of burning chips wherever there is too little of it.
  const add = (l: Lift, apart = 13) => {
    if (
      game.lifts.length < 26 &&
      !game.lifts.some((q) => Math.hypot(q.x - l.x, q.y - l.y) < apart && Math.abs(q.z - l.z) < 20)
    ) {
      game.lifts.push(l)
      return true
    }
    return false
  }
  for (const s of top.land.lava) {
    add({ ...s, r: Math.min(4, s.r + 1), high: 26, push: 6, kind: 'Lava' })
  }
  for (const g of top.land.geysers) {
    add({ x: g.x, y: g.y, z: g.z, r: 2.4, high: 22, push: 6.5, kind: 'Geyser' })
  }
  for (const s of top.land.steam) {
    add({ ...s, r: Math.min(3.4, s.r + 1.2), high: 18, push: 5, kind: 'Steam' })
  }
  const some = <T>(a: Array<T>, n: number) => {
    const c = [...a]
    const o: Array<T> = []
    while (c.length !== 0 && o.length < n) {
      o.push(c.splice(Math.floor(dice() * c.length), 1)[0]!)
    }
    return o
  }
  for (const [x, y, z] of some(top.kit.fumes, 30)) {
    add({ x, y, z: z - 0.5, r: 2.6, high: 20, push: 5.4, kind: 'Factory' })
  }
  for (const [x, y, z] of some(top.chimneys, 30)) {
    if (game.lifts.length < 16) {
      add({ x, y, z: z - 1, r: 2.3, high: 17, push: 4.6, kind: 'Chimney' })
    }
  }
  yield
  // The wind that meets the part goes up its sides: whoever falls off the edge comes back up here, even from below.
  const { min, max } = part
  const tall = max.z - min.z + 20
  const sides: Array<[number, number]> = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ]
  for (const [ax, ay] of sides) {
    for (const k of [0.1, -0.22, 0.32, -0.38, 0]) {
      const [x, y] = [
        ax !== 0 ? middle.x + ax * (part.size.x / 2 + 5.5) : middle.x + k * part.size.x,
        ay !== 0 ? middle.y + ay * (part.size.y / 2 + 5.5) : middle.y + k * part.size.y,
      ]
      if (solid.ray(v_.set(x, y, min.z - 10), Z, tall, 0.3) || solid.near(v_.set(x, y, middle.z), 2.6, 0.3)) {
        continue
      }
      game.lifts.push({ x, y, z: min.z - 10, r: 3.2, high: tall, push: 8, kind: 'Edge', long: tall / 6.5 })
      break
    }
  }
  yield
  const flat = sites.filter((s) => s.flat && /grass|paving|soil|country|metal|roof|deck/.test(s.what))
  const drums: Array<Vector3> = []
  for (const s of some(flat, 400)) {
    if (game.lifts.length >= 22 || drums.length > 20) {
      break
    }
    if (
      top.map.lanes.some((l) => {
        const p = l.path.pts[Math.floor(l.path.pts.length / 2)]!
        return Math.hypot(p[0] - s.x, p[1] - s.y) < 1.6
      })
    ) {
      continue
    }
    if (add({ x: s.x, y: s.y, z: s.z, r: 2.7, high: 20, push: 5.4, kind: 'Bonfire' }, 19)) {
      drums.push(new Vector3(s.x, s.y, s.z))
    }
  }
  game.drums.begin()
  for (const p of drums) {
    game.drums.put(p, q_.identity(), 1.15)
  }
  game.drums.end()
  game.columns = new P.Columns(world.u, game.lifts, undefined, 0.3)
  game.air.stuff.add(game.columns.mesh)
  yield
  // Where to come down.
  const t = (s: P.Site | undefined, label: string, pay: number, from = -1) => {
    if (s) {
      game.targets.push({ at: new Vector3(s.x, s.y, s.z), r: 1.7, name: label, pay, from, beaten: false })
    }
  }
  const apart = (s: P.Site, d: number) =>
    !game.targets.some((q) => Math.hypot(q.at.x - s.x, q.at.y - s.y) < d) &&
    !game.lifts.some((q) => Math.hypot(q.x - s.x, q.y - s.y) < 6) &&
    Math.hypot(s.x - game.places[0]!.at.x, s.y - game.places[0]!.at.y) > 14
  const pick = (what: RegExp, d: number, least = 0): (typeof sites)[number] | undefined => {
    for (const s of some(
      sites.filter((q) => q.flat && what.test(q.what) && q.z > least),
      60,
    )) {
      if (apart(s, d) && solid.free(v_.set(s.x, s.y, s.z + 2.2), 1.6, 0.3)) {
        return s
      }
    }
    return undefined
  }
  game.places.forEach((p, i) => {
    if (i === 0) {
      return
    }
    // Beside each high place: come down here, and it is yours to throw from.
    const s = flat
      .filter((q) => Math.hypot(q.x - p.at.x, q.y - p.at.y) < 12 && q.what !== 'water')
      .sort((a, b) => b.z - a.z)[0]
    t(s ?? { x: p.at.x, y: p.at.y, z: p.at.z - 1.1, what: 'roof', flat: true }, p.name, 180, i)
  })
  t(pick(/roof/, 20), 'Sunday lunch', 220)
  t(pick(/grass|soil|country/, 24), 'Hole in one', 140)
  t(pick(/paving|deck|street/, 24), 'The mailbox', 160)
  t(pick(/metal/, 24), 'Surface plate', 160)
  t(pick(/roof/, 30), 'The helipad', 260)
  t(pick(/./, 30), 'Somebody’s picnic', 180)
  for (const q of game.targets) {
    if (q.name === 'The mailbox') {
      const m = game.air.mesh(P.mailbox())
      m.position.copy(q.at).add(v_.set(1.1, 0, 0))
      m.scale.setScalar(1.3)
      game.air.stuff.add(m)
    }
  }
  game.bulls.begin()
  game.targets.forEach((q) => game.bulls.put(q.at, q_.identity()))
  game.bulls.end()
  yield
  yield* game.easy()
  game.plant()
  game.state = 'aim'
  game.air.eager = true
  game.ready()
  // The rest needs the map of the air.
  while (!chart.ready) {
    yield
  }
  yield* game.hide()
  yield* game.scatter()
}

/** The very first throw: a trail of nuts right where it goes by itself, over something worth seeing, and a sheet at the end of it. */
export const layFirstThrow = function* (game: Paperplane) {
  const { solid } = game.air
  const p = game.places[0]!
  let [best, score] = [new Array<Vector3>(), -1e9]
  for (let i = 0; i < 20; i++) {
    yield
    const yaw = p.yaw + (i % 2 !== 0 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 10)
    const way = game.glide(p.at, yaw, 0.03, 8.4, 7.5, 1 / 24)
    if (way.length < 20) {
      continue
    }
    const end = way[way.length - 1]!
    const long = Math.hypot(end.x - p.at.x, end.y - p.at.y)
    const over =
      way.filter((q, k) => k % 8 === 0 && solid.ray(q, DOWN, 42, 0.3) !== null).length / Math.ceil(way.length / 8)
    const s =
      Math.min(48, long) +
      over * 95 +
      (solid.ray(end, DOWN, 34, 0.3) ? 25 : 0) +
      (solid.ray(p.at, v_.set(-Math.cos(yaw), -Math.sin(yaw), 0.2).normalize(), LENS.back + 1.2, 0.3) ? -22 : 0) -
      i * 0.6
    if (s > score) {
      score = s
      best = way
      p.yaw = yaw
    }
  }
  if (best.length < 20) {
    return
  }
  let [left, n] = [6, 0]
  let sheet = best[best.length - 1]!
  for (let i = 1; i < best.length; i++) {
    const l = best[i]!.distanceTo(best[i - 1]!)
    for (; left < l && n < 15; left += 2.7, n++) {
      const q = best[i - 1]!.clone().lerp(best[i]!, left / l)
      if (n < 14) {
        game.nuts.push({ p: q, got: -1 })
      } else {
        sheet = q
      }
    }
    left -= l
  }
  // Not on the ground, where the throw would end.
  const g = solid.ground(sheet.x, sheet.y, sheet.z + 0.5, 6)
  if (g && sheet.z < g.z + 1.7) {
    sheet.setZ(g.z + 1.7)
  }
  if (game.kept.rev === 0) {
    game.first = sheet.clone()
    game.show(game.first, 'The title block. Everything starts there')
  }
  game.trail = game.nuts.length
  game.tail = { at: sheet.clone(), yaw: p.yaw }
}

/** The sheets of the drawing, each at something that is on it: first the views, then the sections, and the details last, where it is tight. */
export const hideSheets = function* (game: Paperplane) {
  const { world, solid, chart } = game.air
  const { part, plan } = world
  const from = game.places[0]!.at
  const taken: Array<Vector3> = game.first ? [game.first] : []
  // Another revision, other places.
  let seed = 7 + game.kept.rev * 7919
  const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const mood = game.kept.rev !== 0 ? new Map(plan.features.map((f) => [f, dice() * 30])) : null
  const mm = (v: number) => {
    const s = v / part.scale
    return s < 10 ? s.toFixed(1) : s.toFixed(0)
  }
  const used = new Map<string, number>()
  const text = (f?: Feature) => {
    if (!f) {
      return 'Found between two notes'
    }
    const list = must(CAPTION.find(([r]) => r.test(f.kind)))[1]
    const k = used.get(list[0]!) ?? 0
    used.set(list[0]!, k + 1)
    const size =
      f.r > 0 && /hole|bore|boss|shaft/.test(f.kind)
        ? `Ø${mm(f.r * 2)}`
        : f.width > 0
          ? `${mm(f.length)} × ${mm(f.width)}`
          : ''
    return `${size !== '' ? `${size}. ` : ''}${list[k % list.length]!}`
  }
  // A good fold gets there from some roof, or from the top of some warm air.
  const tops = [...game.places.map((p) => p.at), ...game.lifts.map((l) => new Vector3(l.x, l.y, l.z + l.high - 4))]
  const inReach = (p: Vector3) => tops.some((q) => Math.hypot(q.x - p.x, q.y - p.y) * 1.2 + 3 < (q.z - p.z) * 7)
  /** Can it hang there? Then exactly where. */
  const put = (at: Vector3, again = false): Vector3 | null => {
    if (solid.near(at, 1.1, 0.16)) {
      at = chart.freeAt(at, 1.1, new Vector3())
    }
    // Over the water, not in it; and off the ground.
    let floor = -1e9
    for (const [a, b] of [
      [0, 0],
      [2, 0],
      [-2, 0],
      [0, 2],
      [0, -2],
    ] as const) {
      const w = solid.water(at.x + a, at.y + b)
      if (w > floor && w < at.z + 6) {
        floor = w
      }
    }
    const g = solid.ground(at.x, at.y, at.z + 0.5, 20)
    if (g) {
      floor = Math.max(floor, g.z)
    }
    if (at.z < floor + 2) {
      at.setZ(floor + 2)
    }
    // A round wall says where its middle is, and that may be far out in the sky.
    if (at.x < part.min.x - 5 || at.x > part.max.x + 5 || at.y < part.min.y - 5 || at.y > part.max.y + 5) {
      return null
    }
    if (
      at.distanceTo(from) < 16 ||
      at.z > from.z + 12 ||
      taken.some((q) => q.distanceTo(at) < 14) ||
      !solid.free(at, 0.7, 0.16) ||
      at.z < part.min.z - 2 ||
      !inReach(at)
    ) {
      return null
    }
    const way = chart.way(from, at, 1)
    if (!way || !solid.sees(way[way.length - 2]!, at, 0.1)) {
      return again
        ? null
        : put(at.clone().setZ((solid.ray(v_.set(at.x, at.y, part.max.z + 90), DOWN, 400, 0.16)?.z ?? at.z) + 2.2), true)
    }
    taken.push(at)
    return at
  }
  const worth = (f: Feature) =>
    (/hole|bore|thread|undercut/.test(f.kind)
      ? 40
      : /slot|pocket/.test(f.kind)
        ? 30
        : /boss|shaft|rib/.test(f.kind)
          ? 24
          : /wall/.test(f.kind)
            ? 12
            : /chamfer|fillet|slope/.test(f.kind)
              ? 8
              : 2) +
    Math.min(10, Math.sqrt(f.area) * 0.2) +
    (mood?.get(f) ?? 0)
  const count = new Map<string, number>()
  const first: Array<{ at: Vector3; f?: Feature }> = []
  const easy = SETS[0]! + SETS[1]! - game.lost.length
  for (const f of [...plan.features].sort((a, b) => worth(b) - worth(a)).slice(0, 90)) {
    if (first.length >= easy) {
      break
    }
    const n = count.get(f.kind) ?? 0
    if (n >= 3) {
      continue
    }
    yield
    const hole = /hole|bore|thread/.test(f.kind)
    const inside = hole && f.r > 1.3 ? -Math.min(f.depth * 0.45, 9) : 1.6
    const at = put(f.at.clone().addScaledVector(f.up, inside))
    if (at) {
      count.set(f.kind, n + 1)
      first.push({ at, f })
    }
  }
  // Not enough features: over places, and in warm air.
  for (const s of [...game.sites].sort(
    (a, b) =>
      ((((a.x * 7.3 + a.y * 3.1 + game.kept.rev * 0.37 * (a.x + 9)) % 1) + 1) % 1) -
      ((((b.x * 7.3 + b.y * 3.1 + game.kept.rev * 0.37 * (b.x + 9)) % 1) + 1) % 1),
  )) {
    if (s.flat && first.length < easy - 2) {
      yield
      const at = put(new Vector3(s.x, s.y, s.z + 3))
      if (at) {
        first.push({ at })
      }
    }
  }
  for (const l of [...game.lifts].sort((a, b) => b.z - a.z)) {
    yield
    if (first.length >= easy) {
      break
    }
    const at = put(new Vector3(l.x, l.y, l.z + l.high * 0.55))
    if (at) {
      first.push({ at })
    }
  }
  first.sort((a, b) => a.at.distanceTo(from) - b.at.distanceTo(from))
  for (const q of first) {
    game.show(q.at, text(q.f), q.f)
  }
  const charting = { waiting: true }
  void game.air.charted.then(() => {
    charting.waiting = false
  })
  while (charting.waiting) {
    yield
  }
  // The details: in the middle of what is narrow.
  for (const g of [...chart.gaps].filter((q) => q.r > 1).sort((a, b) => b.score - a.score)) {
    if (game.lost.length >= SHEETS) {
      break
    }
    yield
    const p = g.path[g.mid]!
    if (
      !inReach(p) ||
      p.z > from.z + 6 ||
      p.distanceTo(from) < 16 ||
      taken.some((q) => q.distanceTo(p) < 14) ||
      !chart.way(from, g.path[0]!, 0.9)
    ) {
      continue
    }
    taken.push(p)
    game.show(
      p.clone(),
      `${g.size}. ${['Fits. Do not ask twice', 'Detail B, scale 10:1', 'Clearance: yes', 'Go gauge goes', 'See detail A, inside detail B'][game.lost.length % 5]!}`,
      g.feature,
    )
  }
  // The rest over places: always the one farthest from all others, so that every corner of the city is worth a visit.
  const spare = game.sites.filter((s) => s.flat).map((s) => new Vector3(s.x, s.y, s.z + 2.4))
  const alone = (p: Vector3) => Math.min(60, p.distanceTo(from), ...taken.map((q) => q.distanceTo(p)))
  while (spare.length !== 0 && game.lost.length < SHEETS) {
    yield
    let best = 0
    for (let i = 1; i < spare.length; i++) {
      if (alone(spare[i]!) > alone(spare[best]!)) {
        best = i
      }
    }
    const at = put(spare.splice(best, 1)[0]!)
    if (at) {
      game.show(at, text())
    }
  }
  if (game.kept.sheets.length >= game.lost.length && game.lost.length !== 0) {
    game.raise()
  }
}

/** Small change along the good ways: through the gaps, up the warm air, and from the roof to all of them. */
export const scatterPickups = function* (game: Paperplane) {
  const { chart, solid, world } = game.air
  const put = (p: Vector3) => {
    if (
      game.nuts.length < 420 &&
      !game.nuts.some((n) => n.p.distanceTo(p) < 1.2) &&
      game.air.solid.free(p, 0.3, 0.16)
    ) {
      game.nuts.push({ p, got: -1 })
    }
  }
  // Behind the first sheet a ring, straight ahead, and nuts on towards the next one: whoever has just had a success is not let go.
  if (game.tail) {
    const { at, yaw } = game.tail
    const next = game.lost.filter((l) => l.at !== game.first && game.isOut(l)).map((l) => l.at)
    let [best, score] = [null as Blower | null, -1e9]
    for (let i = 0; i < 11; i++) {
      yield
      const a = yaw + (i % 2 !== 0 ? 1 : -1) * Math.ceil(i / 2) * 0.2
      const p = new Vector3(
        at.x + Math.cos(yaw + (a - yaw) * 0.4) * 6.5,
        at.y + Math.sin(yaw + (a - yaw) * 0.4) * 6.5,
        at.z + 0.3,
      )
      const dir = new Vector3(Math.cos(a), Math.sin(a), 0.34).normalize()
      const b: Blower = { p, dir, r: 1.7, to: p.clone().addScaledVector(dir, 12), at: -9, done: false }
      if (!solid.free(p, 1.8, 0.16) || !solid.sees(at, p) || !game.goes(b)) {
        continue
      }
      const near = next.reduce((m, q) => {
        const d = Math.hypot(q.x - p.x, q.y - p.y)
        return d < 8 ? m : Math.max(m, (1 - Math.abs(turnTo(a, Math.atan2(q.y - p.y, q.x - p.x))) * 1.5) * 20 - d * 0.1)
      }, -20)
      const s = near - i * 1.2
      if (s > score) {
        score = s
        best = b
      }
    }
    if (best) {
      game.blowers.push(best)
      const b = best
      const way = game.glide(
        b.p,
        Math.atan2(b.dir.y, b.dir.x),
        Math.asin(b.dir.z),
        game.plane.fold.speed * 1.2 + 4,
        5,
        1 / 20,
      )
      let [left, n] = [4, 0]
      for (let i = 1; i < way.length && n < 9; i++) {
        const l = way[i]!.distanceTo(way[i - 1]!)
        for (; left < l && n < 9; left += 3, n++) {
          put(way[i - 1]!.clone().lerp(way[i]!, left / l))
        }
        left -= l
      }
    }
  }
  // Shop air: in front of the good gaps a ring that blows through them. One sees it from afar, and it puts whoever dares on the right way.
  const high = Math.max(...game.places.map((p) => p.at.z))
  for (const g of [...chart.gaps].filter((q) => q.r > 0.82).sort((a, b) => b.score - a.score)) {
    if (game.blowers.length >= 11) {
      break
    }
    yield
    if (game.blowers.some((b) => b.p.distanceTo(g.at) < 16)) {
      continue
    }
    // From the end one comes from: the upper one.
    const turned = g.path[g.path.length - 1]!.z > g.path[0]!.z + 0.5
    const way = turned ? [...g.path].reverse() : g.path
    const mid = turned ? g.path.length - 1 - g.mid : g.mid
    for (const back of [15, 12, 18, 9]) {
      const i = mid - back
      if (i < 0) {
        continue
      }
      const p = way[i]!
      const dir = way[Math.min(way.length - 1, i + 7)]!.clone().sub(p).normalize()
      if (dir.z > 0.55 || p.z > high + 2) {
        continue
      }
      const d = solid.near(p, 3, 0.16)?.d ?? 3
      if (d < 1) {
        continue
      }
      const b: Blower = { p: p.clone(), dir, r: clamp(d * 0.92, 1, 1.9), to: way[mid]!.clone(), at: -9, done: false }
      yield
      if (!game.goes(b)) {
        continue
      }
      game.blowers.push(b)
      break
    }
  }
  for (const g of chart.gaps) {
    for (let i = Math.max(0, g.mid - 8), k = 0; i < Math.min(g.path.length, g.mid + 10) && k < 7; i += 3, k++) {
      put(g.path[i]!.clone())
    }
  }
  for (const l of game.lifts) {
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05
      put(new Vector3(l.x + Math.cos(a) * l.r * 0.55, l.y + Math.sin(a) * l.r * 0.55, l.z + 4 + (i * (l.high - 6)) / 6))
    }
  }
  for (const p of game.places) {
    const to = [
      ...game.lifts.map((l) => new Vector3(l.x, l.y, l.z + 7)),
      ...game.blowers.map((b) => b.p.clone()),
      ...chart.gaps.map((g) => must(g.path[0], 'gap path')),
      ...game.targets.map((t) => t.at.clone().setZ(t.at.z + 1.4)),
    ]
      .filter((q) => q.z < p.at.z + 2 && q.distanceTo(p.at) > 16)
      .sort((a, b) => a.distanceTo(p.at) - b.distanceTo(p.at))
    const dirs: Array<number> = p === game.places[0] && game.trail !== 0 ? [p.yaw] : []
    // One of the ways always leads to a ring.
    const ring = to.find((q) => game.blowers.some((b) => b.p.equals(q)))
    if (ring) {
      to.splice(to.indexOf(ring), 1)
      to.unshift(ring)
    }
    for (const q of to) {
      yield
      if (dirs.length >= 4) {
        break
      }
      const a = Math.atan2(q.y - p.at.y, q.x - p.at.x)
      if (dirs.some((d) => Math.abs(Math.atan2(Math.sin(d - a), Math.cos(d - a))) < 0.7)) {
        continue
      }
      const way = chart.way(p.at, q, 1)
      if (!way) {
        continue
      }
      dirs.push(a)
      // From a little way off, one every three units.
      let [left, n] = [9, 0]
      // Where the part has few narrow places, rings stand on the ways as well.
      if (game.blowers.length < 12 && !game.blowers.some((b) => b.p.equals(q))) {
        let ahead = 22 + (dirs.length % 2) * 7
        for (let i = 1; i < way.length; i++) {
          const l = way[i]!.distanceTo(way[i - 1]!)
          if (ahead > l) {
            ahead -= l
            continue
          }
          const at = way[i - 1]!.clone().lerp(way[i]!, ahead / l)
          const dir = way[i]!.clone()
            .sub(way[i - 1]!)
            .normalize()
          const b: Blower = { p: at, dir, r: 1.5, to: at.clone().addScaledVector(dir, 13), at: -9, done: false }
          if (solid.free(at, 1.7, 0.16) && !game.blowers.some((o) => o.p.distanceTo(at) < 18) && game.goes(b)) {
            game.blowers.push(b)
          }
          break
        }
      }
      for (let i = 1; i < way.length && n < 16; i++) {
        const l = way[i]!.distanceTo(way[i - 1]!)
        for (; left < l && n < 16; left += 2.8, n++) {
          put(
            way[i - 1]!.clone()
              .lerp(way[i]!, left / l)
              .add(v_.set(0, 0, 0.5 * Math.sin(n * 0.7))),
          )
        }
        left -= l
      }
    }
  }
  // Under the part: gold, a ring in the middle to keep going, and the wind at the far side brings one up again.
  const edges = game.lifts.filter((l) => l.kind === 'Edge')
  const under = world.part.min.z - 5.5
  const pairs = edges
    .flatMap((a, i) => edges.slice(i + 1).map((b) => [a, b] as const))
    .sort((a, b) => Math.hypot(b[0].x - b[1].x, b[0].y - b[1].y) - Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y))
  for (const [a, b] of pairs.slice(0, 2)) {
    yield
    const way = chart.way(new Vector3(a.x, a.y, under), new Vector3(b.x, b.y, under), 1.2)
    if (!way || way.some((q) => q.z > world.part.min.z + 4)) {
      continue
    }
    let long = 0
    for (let i = 1; i < way.length; i++) {
      long += way[i]!.distanceTo(way[i - 1]!)
    }
    let [left, n] = [4, 0]
    const apart = Math.max(4, long / 13)
    for (let i = 1; i < way.length && n < 13; i++) {
      const l = way[i]!.distanceTo(way[i - 1]!)
      for (; left < l && n < 13; left += apart, n++) {
        const q = way[i - 1]!.clone().lerp(way[i]!, left / l)
        if ((n === 1 || n === 6) && solid.free(q, 1.7, 0.16)) {
          const dir = way[i]!.clone()
            .sub(way[i - 1]!)
            .normalize()
          game.blowers.push({ p: q, dir, r: 1.7, to: q.clone().addScaledVector(dir, 14), at: -9, done: false })
        } else {
          game.nuts.push({ p: q, got: -1, gold: true })
        }
      }
      left -= l
    }
    break
  }
  game.fill()
  game.air.game.tell()
}

export const fillOrders = (game: Paperplane) => {
  const k = game.kept
  // What nobody fills goes to another shop.
  k.orders = k.orders.filter((o) => (o.age ?? 0) < 5)
  const { chart } = game.air
  const scale = 1 + k.filled * 0.16
  const pay = (n: number) => Math.round((n * scale) / 10) * 10
  const range = (game.plane.fold.glide / 5.8) * (1 + k.arm * 0.12)
  const r = Math.random
  const all: Array<() => Order | null> = [
    () => {
      const n = Math.round((110 * range * (0.9 + r() * 0.5)) / 10) * 10
      return { what: 'far', n, pay: pay(90), text: `Fly ${n} m in one throw` }
    },
    () => {
      const n = Math.round((22 * range * (0.9 + r() * 0.5)) / 5) * 5
      return { what: 'long', n, pay: pay(90), text: `Stay up for ${n} seconds` }
    },
    () => {
      const n = 10 + Math.round(k.filled * 1.2 + r() * 5)
      return { what: 'nuts', n: Math.min(60, n), pay: pay(70), text: `Pick up ${Math.min(60, n)} nuts` }
    },
    () => {
      const n = Math.min(12, 2 + Math.floor(k.filled / 3))
      return { what: 'gaps', n, pay: pay(100), text: `Through ${n} gaps in one throw` }
    },
    () => ({ what: 'tight', n: 1, pay: pay(130), text: 'One transition fit, or tighter' }),
    () => {
      const n = Math.min(6, 2 + Math.floor(k.filled / 5))
      return { what: 'lifts', n, pay: pay(90), text: `Ride ${n} columns of warm air` }
    },
    () => {
      const g = chart.gaps.filter((q) => q.r > 0.75 && !k.orders.some((o) => o.id === q.id))
      const q = g[Math.floor(r() * Math.min(g.length, 14))]
      return q
        ? {
            what: 'gap',
            n: 1,
            id: q.id,
            pay: pay(q.kind === 'bore' || q.kind === 'tunnel' ? 190 : 130),
            text: `Through ${q.name}, ${q.size}`,
          }
        : null
    },
    () => {
      const t = game.targets[Math.floor(r() * game.targets.length)]
      return t
        ? { what: 'land', n: 1, id: game.targets.indexOf(t), pay: pay(140), text: `Come down at ${t.name}` }
        : null
    },
    () => {
      const n = Math.min(5, 1.75 + Math.floor(k.filled / 4) * 0.5)
      return { what: 'mult', n, pay: pay(120), text: `Get to ×${n}` }
    },
    () => {
      const n = 20 + 10 * Math.min(8, Math.floor(k.filled / 2))
      return { what: 'brush', n, pay: pay(110), text: `Skim ${n} m along something` }
    },
    () =>
      game.blowers.length > 3
        ? {
            what: 'blown',
            n: Math.min(6, 2 + Math.floor(k.filled / 5)),
            pay: pay(110),
            text: `Through ${Math.min(6, 2 + Math.floor(k.filled / 5))} rings of shop air`,
          }
        : null,
    () => {
      const n = 14 + 4 * Math.min(6, Math.floor(k.filled / 3))
      return { what: 'climb', n, pay: pay(120), text: `Climb ${n} m after a dive` }
    },
    () => ({
      what: 'fast',
      n: Math.round(14 + k.clip * 1.5 + k.stock),
      pay: pay(80),
      text: `Get up to ${Math.round(14 + k.clip * 1.5 + k.stock)} m/s`,
    }),
  ]
  for (let i = 0; i < 40 && k.orders.length < 3; i++) {
    const o =
      all[
        k.filled === 0 && k.orders.length < 3 && i < 3 ? [2, 3, 0][k.orders.length]! : Math.floor(r() * all.length)
      ]!()
    if (o && !k.orders.some((q) => q.what === o.what)) {
      k.orders.push(o)
    }
  }
}
