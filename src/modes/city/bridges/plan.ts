import { must, or } from '../../../core/must'
import { Matrix4, Vector3 } from 'three'
import { type Glow, inPolygon, type Mayor, overlap, PLAZA, quad } from '../plan/build'
import { type Ground, pathTo, snap } from '../places/climb'
import { cumulative, lineSample } from '../streets/roads'
import { contours, edt, type P2, type Plateau, resample, Rng, smoothLoop } from '../streets/grid'
import { BLOCKS } from '../render/kit'
import { cards } from '../plan/lore'
import { along } from '../streets/mapper'
import { atOnce, type Steps } from '../plan/pace'
import type { Region } from '../plan/planner'
import { lineOf } from '../streets/streetplan'
import type { Pt } from '../streets/streetmap'
import { halt, stairs } from '../places/structures'
import { KINDS } from './kinds'
import { dress, make } from './make'
import { Model } from './model'
import { SLENDER } from './shapes'
import type { Bridge, Kind, Load, On, Span } from './span'
import { SIGNS } from './words'

/*
 * Where bridges go, what kind each of them is, and what they stand on. A bridge is chosen by what it has to do: how far, how
 * high, for whom, and in what country. Its legs are looked for before it is: if there is no place for them, it is a kind
 * that has none.
 */

/** A crossing that wants a bridge: the deck runs from `a` to `b` at height `z`. */
export interface Ask {
  a: P2
  b: P2
  z: number
  half: number
  road?: number | undefined
  load: Load
  /** The ground at its ends is this far below the deck. */
  up: number
  /** How much straight water there is on either side, so that a boat could come by and have it opened. */
  opens?: [number, number] | undefined
  /** Rails lie there already. */
  laid?: boolean | undefined
  street?: Bridge['street'] | undefined
  /** Not this kind. */
  not?: Array<string> | undefined
  only?: Array<string> | undefined
}
interface Planned {
  ask: Ask
  kind: Kind
  span: Span
  at: Array<number>
  bridge: Bridge
  seed: number
}
interface State {
  planned: Array<Planned>
  used: Map<string, number>
  rng: Rng
  water: Float32Array
  seen: number
  levels?: Array<Level> | undefined
}
const known = new WeakMap<Mayor, State>()
const stateOf = (m: Mayor): State => {
  let s = known.get(m)
  if (!s) {
    known.set(
      m,
      (s = {
        planned: [],
        used: new Map(),
        rng: new Rng(m.luck * 1000 + 17),
        water: new Float32Array(m.occ.length).fill(-Infinity),
        seen: 0,
      }),
    )
  }
  return s
}

/** How high the water stands at a cell, wherever there is some by now. */
const waterAt = (m: Mayor, n: number) => {
  const s = stateOf(m)
  const { f, level } = m
  const all = [...level.waters, ...level.moats]
  if (all.length !== s.seen) {
    s.seen = all.length
    s.water.fill(-Infinity)
    for (const w of level.waters) {
      for (const c of w.cells) {
        s.water[c] = w.z
      }
    }
    for (const w of level.moats) {
      const pts = w.loops.flat()
      const [x0, x1, y0, y1] = [
        Math.min(...pts.map((p) => p[0])),
        Math.max(...pts.map((p) => p[0])),
        Math.min(...pts.map((p) => p[1])),
        Math.max(...pts.map((p) => p[1])),
      ]
      for (let y = y0; y <= y1; y += f.c) {
        for (let x = x0; x <= x1; x += f.c) {
          const c = f.at(x, y)
          if (c >= 0 && w.loops.reduce((q, l) => q !== inPolygon(x, y, l), false)) {
            s.water[c] = w.z
          }
        }
      }
    }
  }
  return s.water[n]!
}
/** What is under a place: the part, or the water on it. Null beside the part, where nothing is. */
export const under = (m: Mayor, x: number, y: number): { z: number; on: On; bed?: number | undefined } | null => {
  const n = m.f.at(x, y)
  if (n < 0 || m.f.height[n] === -Infinity) {
    return null
  }
  const w = waterAt(m, n)
  return w > m.f.height[n]! - 0.02 ? { z: w, on: 'water', bed: m.f.height[n]! } : { z: m.f.height[n]!, on: 'ground' }
}

const frame = ({
  a,
  b,
}: {
  a: readonly [number, number, ...Array<number>]
  b: readonly [number, number, ...Array<number>]
}) => {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1])
  const [dx, dy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long]
  return {
    long,
    dx,
    dy,
    angle: Math.atan2(dy, dx),
    to: (x: number, y: number): P2 => [a[0] + dx * x - dy * y, a[1] + dy * x + dx * y],
  }
}
const FAR = 88
const spanOf = (m: Mayor, q: Ask, seed: number): Span => {
  const { long, dx, dy, to } = frame(q)
  const down = (x: number, y: number) => {
    const g = under(m, ...to(x, y))
    return g
      ? { z: g.z - q.z, on: g.on, bed: g.bed === undefined ? undefined : g.bed - q.z }
      : { z: -FAR, on: 'ground' as const }
  }
  let deep = 0
  for (let x = Math.min(0.8, long / 3); x <= long - Math.min(0.8, long / 3) + 1e-6; x += 0.4) {
    for (const y of [-q.half * 0.8, 0, q.half * 0.8]) {
      deep = Math.max(deep, -down(x, y).z)
    }
  }
  const mid = down(long / 2, 0)
  const biome = m.level.biomes.at(...to(-0.6, 0), q.z)
  return {
    long,
    half: q.half,
    road: q.road ?? 0,
    deep: Math.min(FAR, deep),
    load: q.load,
    biome,
    laid: q.laid,
    water: mid.on === 'water' ? mid.z : null,
    size: m.mm(long),
    rng: new Rng(seed),
    down,
    wall: (end, z) => {
      const way = end !== 0 ? 1 : -1
      // Over the whole width: a wall is not always square to the bridge.
      const at = [-q.half, 0, q.half].map((y) => {
        const [x0, y0] = to(long / 2, y)
        const hit = snap(m, x0, y0, q.z + z, dx * way, dy * way, long / 2 + 2.5)
        return hit ? ((hit.x - x0) * dx + (hit.y - y0) * dy) * way - long / 2 : 99
      })
      return Math.max(...at) - Math.min(...at) < 0.8 ? Math.max(...at) : null
    },
  }
}

/** How far a point is from a stretch of line. */
const fromLine = (p: P2, a: ReadonlyArray<number>, b: ReadonlyArray<number>) => {
  const [x, y] = [b[0]! - a[0]!, b[1]! - a[1]!]
  const t = Math.max(
    0,
    Math.min(1, ((p[0] - a[0]!) * x + (p[1] - a[1]!) * y) / (x * x + y * y !== 0 ? x * x + y * y : 1)),
  )
  return Math.hypot(a[0]! + x * t - p[0], a[1]! + y * t - p[1])
}
/**
 * Can something stand here? `w` along the bridge and `d` across it. On level ground nobody else has, and not in a road, against a
 * house or in front of its windows; or in water, away from where the boats lie.
 */
export const stands = (m: Mayor, q: Ask, x: number, y: number, w: number, d: number) => {
  const { f, level } = m
  const { to, angle } = frame(q)
  const mid = under(m, ...to(x, y))
  if (!mid || mid.z > q.z + 0.02) {
    return false
  }
  const [i, j] = [Math.max(1, Math.ceil(w / 0.22)), Math.max(1, Math.ceil(d / 0.22))]
  for (let a = 0; a <= i; a++) {
    for (let b = 0; b <= j; b++) {
      const [px, py] = to(x + (a / i - 0.5) * w, y + (b / j - 0.5) * d)
      const g = under(m, px, py)
      const n = f.at(px, py)
      if (!g || g.on !== mid.on || Math.abs(g.z - mid.z) > 0.12) {
        return false
      }
      if (g.on === 'ground' && ((m.occ[n] ?? 0) !== 0 || m.road[n]! < 0.1 || (m.lot[n] !== -1 && m.lot[n]! < -0.1))) {
        return false
      }
    }
  }
  const p = to(x, y)
  // Nor under the wheels of whoever drives along the wall tops.
  if (
    level.high.edges.some(
      (e) =>
        mid.z > e.z - 3 &&
        (!e.bridge || mid.z > e.z - 0.5) &&
        e.path.some(([u, v]) => Math.hypot(u - p[0], v - p[1]) < 0.94),
    )
  ) {
    return false
  }
  const plot = quad(...p, angle, w + 0.3, d + 0.3)
  if (
    m.plots.hits(plot, mid.z) ||
    m.streets.edges.some(
      (e) =>
        !e.tunnel &&
        Math.abs(e.zs[0]! - mid.z) < 1 &&
        e.path.some(([u, v]) => Math.hypot(u - p[0], v - p[1]) < lineOf(e.cls) + Math.max(w, d) / 2 + 0.05),
    )
  ) {
    return false
  }
  // Some paths are on the map before they are on the ground.
  if (
    m.map.rails.some(
      (r) =>
        !r.dead &&
        r.path.pts.some(
          ([u, v, h], i, all) =>
            Math.abs(h - mid.z) < 0.7 &&
            Math.abs(u - p[0]) < 4 &&
            Math.abs(v - p[1]) < 4 &&
            fromLine(p, [u, v], all[i + 1] ?? [u, v]) < r.width / 2 + Math.max(w, d) / 2,
        ),
    )
  ) {
    return false
  }
  if (level.berths.some((v) => Math.hypot(v.x - p[0], v.y - p[1]) < 1.4)) {
    return false
  }
  // Things that hang on the walls, and whatever goes up and down them.
  const r = Math.max(w, d) / 2 + 0.3
  if (
    level.spots.some(
      (s) => s.bracket && s.z < q.z + 1 && s.z + s.h > mid.z && Math.hypot(s.x - p[0], s.y - p[1]) < s.r + r,
    )
  ) {
    return false
  }
  return !level.lifts.some((l) => Math.hypot(l.x + l.nx * 0.6 - p[0], l.y + l.ny * 0.6 - p[1]) < 1.1 + r)
}

/**
 * Can a pillar stand here and be one? Not too thin for its height, and not beside a wall that comes up as high as the deck,
 * which would carry it with no pillar at all.
 */
const sensible = (m: Mayor, q: Ask, s: Span, x: number, y: number, wide: number) => {
  const drop = -s.down(x, y).z
  if (drop <= 0.8) {
    return true
  }
  if (drop > wide * SLENDER) {
    return false
  }
  if (drop < 3) {
    return true
  }
  const [px, py] = frame(q).to(x, y)
  for (let i = 0; i < 8; i++) {
    for (const d of [0.7, 1.4]) {
      if (m.f.heightAt(px + Math.cos(i * 0.785) * d, py + Math.sin(i * 0.785) * d) > q.z - 1.2) {
        return false
      }
    }
  }
  return true
}

/** Picks the kind, by what is asked of it and by what stands near by already. */
const choose = (m: Mayor, q: Ask, s: Span): { kind: Kind; at: Array<number> } | null => {
  const st = stateOf(m)
  const [mx, my] = frame(q).to(s.long / 2, 0)
  const near = st.planned
    .filter((b) => Math.hypot((b.bridge.a[0] + b.bridge.b[0]) / 2 - mx, (b.bridge.a[1] + b.bridge.b[1]) / 2 - my) < 50)
    .map((b) => b.kind.id)
  const list = KINDS.filter(
    (k) =>
      k.loads.includes(s.load) &&
      s.long >= k.long[0] &&
      s.long <= k.long[1] &&
      s.deep >= k.deep[0] &&
      s.deep <= k.deep[1] &&
      (k.wet !== true || s.water !== null) &&
      (k.opens !== true ||
        (q.opens !== undefined &&
          Math.min(...q.opens) > (k.id === 'swing' ? Math.max(1.7, s.long / 2 - s.half) : 1.7))) &&
      !q.not?.includes(k.id) &&
      (q.only === undefined || q.only.includes(k.id)),
  )
    .map((k) => ({
      k,
      w:
        ((k.home[s.biome] ?? k.home.else ?? 0) *
          (k.opens ? (st.planned.some((b) => b.kind.opens) ? 1.6 : 7) : 1) *
          (near.includes(k.id) ? 0.01 : 1) *
          st.rng.range(0.7, 1.3)) /
        (1 + (st.used.get(k.id) ?? 0)) ** 2,
    }))
    .filter((v) => v.w > 0 || q.only !== undefined)
    .sort((a, b) => b.w - a.w)
  for (const { k } of list) {
    if (
      (k.bank ?? 0) !== 0 &&
      [-(k.bank ?? 0), s.long + (k.bank ?? 0)].some((x) => {
        const g = s.down(x, 0)
        return g.on !== 'ground' || g.z < -0.8 || g.z > 0.3
      })
    ) {
      continue
    }
    let walled = true
    if (k.walls) {
      const deep = k.walls(s)
      walled = !(
        deep > s.deep - 0.2 ||
        ([0, 1] as const).some((e) => {
          const [p, r] = [s.wall(e, -deep), s.wall(e, -deep * 0.6)]
          return p === null || r === null || p < -0.5 || p > 1.8 || Math.abs(p - r) > 0.8
        })
      )
      if (!walled && !k.piered) {
        continue
      }
    }
    if (!k.legs) {
      return { kind: k, at: [] }
    }
    const { ways, pair, wide } = k.legs(s)
    for (const at of ways) {
      // An arch without pillars needs the walls.
      if (!walled && at.length === 0) {
        continue
      }
      const ok = at.every((x) =>
        pair
          ? [-1, 1].every(
              (e) =>
                stands(m, q, x, e * (s.half + 0.22), wide + 0.2, wide + 0.2) &&
                sensible(m, q, s, x, e * (s.half + 0.22), wide),
            )
          : stands(m, q, x, 0, wide + 0.24, s.half * 2 + 0.3) && sensible(m, q, s, x, 0, wide),
      )
      if (ok) {
        return { kind: k, at }
      }
    }
  }
  return null
}

/** Decides on a bridge and takes the ground it stands on. It is drawn when everything else is there: see `draw`. */
export const plan = (m: Mayor, q: Ask): Bridge | null => {
  const st = stateOf(m)
  const seed = st.planned.length * 7919 + Math.round((q.a[0] * 13 + q.a[1] * 7) * 10)
  const s = spanOf(m, q, seed)
  // Not through the shaft of a lift.
  if (
    m.level.lifts.some((l) => {
      const { dx, dy, long } = frame(q)
      const [x, y] = [l.x + l.nx * 0.6 - q.a[0], l.y + l.ny * 0.6 - q.a[1]]
      const u = x * dx + y * dy
      return u > -1 && u < long + 1 && Math.abs(y * dx - x * dy) < q.half + 0.8 && l.high > q.z - 1 && l.low < q.z + 2
    })
  ) {
    return null
  }
  const got = choose(m, q, s)
  if (!got) {
    return null
  }
  const { kind, at } = got
  const { angle, to } = frame(q)
  const used = st.used.get(kind.id) ?? 0
  st.used.set(kind.id, used + 1)
  const n = kind.names.length
  const z = (x: number) => (x <= 0 || x >= s.long ? 0 : kind.rise(x / s.long, s))
  const bridge: Bridge = {
    id: st.planned.length,
    kind: kind.id,
    name: used < n ? kind.names[used]! : `${kind.names[used % n]!}, Op ${Math.floor(used / n) + 1}0`,
    icon: kind.icon,
    load: q.load,
    a: [...q.a, q.z],
    b: [...q.b, q.z],
    long: s.long,
    half: q.half,
    road: q.road ?? 0,
    deep: s.deep,
    top: 0,
    biome: s.biome,
    place: new Matrix4().makeRotationZ(angle).setPosition(q.a[0], q.a[1], q.z),
    z,
    still: new Model(),
    moving: [],
    legs: [],
    gap: kind.opens ? [-0.55, s.long + 0.55] : null,
    sail: kind.opens
      ? {
          from: -q.half - must(q.opens, 'opens')[0] + 0.8,
          to: q.half + must(q.opens, 'opens')[1] - 0.8,
          lane: s.long * (kind.id === 'swing' ? 0.25 : kind.id === 'caliper' ? 0.66 : 0.5),
          water: s.water ?? -s.deep,
        }
      : undefined,
    street: q.street,
    rails: [],
  }
  const legs = kind.legs?.(s)
  if (legs) {
    for (const x of at) {
      for (const e of legs.pair ? [-1, 1] : [0]) {
        const [p, wide] = [to(x, e * (s.half + 0.22)), legs.wide + 0.4]
        const deep = legs.pair ? wide : s.half * 2 + 0.3
        m.take(quad(...p, angle, wide, deep), under(m, ...p)?.z ?? q.z)
        // No path goes through a pier.
        for (let u = -wide / 2; u <= wide / 2; u += m.f.c * 0.7) {
          for (let v = -deep / 2; v <= deep / 2; v += m.f.c * 0.7) {
            const c = m.f.at(...to(x + u, e * (s.half + 0.22) + v))
            if (c >= 0) {
              m.occ[c] = 1
            }
          }
        }
      }
    }
  }
  // Under it there is only so much room.
  for (let x = 0; x <= s.long; x += 0.2) {
    for (let y = -q.half - 0.3; y <= q.half + 0.3; y += 0.2) {
      const c = m.f.at(...to(x, y))
      if (c >= 0) {
        m.roof[c] = Math.min(m.roof[c]!, q.z + z(x) - m.f.height[c]! - 0.7)
      }
    }
  }
  st.planned.push({ ask: q, kind, span: s, at, bridge, seed })
  return bridge
}

/** Draws every bridge that was decided on, now that the water is in and everybody has moved in. */
export function* draw(m: Mayor): Steps {
  const { level } = m
  for (const { ask, kind, at, bridge: b, seed } of stateOf(m).planned) {
    yield
    const span = spanOf(m, ask, seed)
    const made = make(kind, { ...span, biome: b.biome }, at, b.z)
    // High up, the ends need something under them too.
    if (ask.up > 0.5) {
      for (const [x, k] of [
        [0, 1],
        [span.long, -1],
      ] as const) {
        const g = span.down(x - k * 0.3, 0)
        if (g.z > -6) {
          made.still.box(
            Math.min(x - k * 0.62, x + k * 0.1),
            Math.max(x - k * 0.62, x + k * 0.1),
            -b.half - 0.34,
            b.half + 0.34,
            g.z - 0.15,
            -0.3,
            '#a9a69d',
            BLOCKS,
          )
          made.legs.push({ x: x - k * 0.3, y: 0, z: g.z, on: g.on })
        }
      }
    }
    Object.assign(b, { still: made.still, moving: made.moving, legs: made.legs, top: made.still.high() })
    const [ax, ay, az] = b.a
    const angle = Math.atan2(b.b[1] - ay, b.b[0] - ax)
    dress(level.kit, made, ax, ay, az, angle)
    const { to } = frame(ask)
    for (const l of made.lights) {
      level.glows.push({
        x: to(l.x, l.y)[0],
        y: to(l.x, l.y)[1],
        z: az + l.z,
        a: Math.min(1, l.wide * 0.5),
      } satisfies Glow)
    }
    const [x, y] = to(b.long / 2, 0)
    const place = m.place(
      `${b.deep > 1 && (span.water ?? 0) === 0 ? 'gap' : 'slot'}, ${span.size} mm across${b.deep > 1 && b.deep < FAR ? `, ${m.mm(b.deep)} deep` : ''}`,
      `${b.name}. Somebody measured first`,
      x,
      y,
      az,
      Math.max(2, b.long / 2),
    )
    m.spot(
      'landmark',
      x,
      y,
      az + b.z(b.long / 2) - 0.4,
      Math.max(1, Math.min(3, b.long * 0.3)),
      Math.min(5, b.top + 0.6),
      b.name,
      { use: 'park', place, bracket: true },
    )
    cards.set(b.name, SIGNS[b.kind]!)
    level.bridges.push(b)
  }
  for (const b of level.bridges) {
    if (b.sail) {
      fairway(m, b)
      yield
    }
  }
  // The best of them get a button, one of a kind.
  const worth = (b: Bridge) =>
    b.long * 0.6 +
    b.top * 2 +
    Math.min(12, b.deep) * 0.5 +
    (b.gap ? 9 : 0) +
    (['caliper', 'dial', 'clamp', 'chain', 'blocks', 'ice', 'roots', 'covered', 'moon'].includes(b.kind) ? 6 : 0)
  const seen = new Set<string>()
  for (const b of [...level.bridges].sort((p, q) => worth(q) - worth(p))) {
    if (seen.size >= 7 || seen.has(b.kind) || b.kind === 'girder') {
      continue
    }
    seen.add(b.kind)
    const [dx, dy] = [(b.b[0] - b.a[0]) / b.long, (b.b[1] - b.a[1]) / b.long]
    const [x, y] = [(b.a[0] + b.b[0]) / 2, (b.a[1] + b.b[1]) / 2]
    // From the side where there is more to see, a little from the end.
    const open = (s: number) => {
      let n = 0
      for (let d = 2; d < 16; d += 2) {
        const h = m.f.heightAt(x - dy * s * d, y + dx * s * d)
        if (!(h > b.a[2] + 1)) {
          n++
        }
      }
      return n
    }
    const s = open(1) >= open(-1) ? 1 : -1
    level.sights.push({
      id: seen.size === 1 ? 'bridge' : `bridge-${b.kind}`,
      label: b.name,
      icon: b.icon,
      at: [x, y, b.a[2] + b.z(b.long / 2) + Math.min(1.2, b.top * 0.3)],
      from: [-dy * s + dx * 0.55, dx * s + dy * 0.55],
      far: Math.max(6, b.long * 1.15 + b.top),
      lift: 0.26,
    })
  }
}

/** By now there may be a jetty, a boardwalk or a slipway in the water: the boat turns before it, or the bridge stays shut. */
const fairway = (m: Mayor, b: Bridge) => {
  const sail = must(b.sail, 'sail')
  const water = b.a[2] + sail.water
  const { dx, dy } = frame(b)
  const local = (x: number, y: number) => [(x - b.a[0]) * dx + (y - b.a[1]) * dy, (y - b.a[1]) * dx - (x - b.a[0]) * dy]
  const block = (x: number, y: number, along: number, across: number) => {
    const [u = 0, v = 0] = local(x, y)
    if (Math.abs(u - sail.lane) > along + 0.35 || Math.abs(v) < b.half + 0.5) {
      return
    }
    if (v > 0) {
      sail.to = Math.min(sail.to, v - across - 0.9)
    } else {
      sail.from = Math.max(sail.from, v + across + 0.9)
    }
  }
  for (const [shape, { m: at }] of Object.entries(m.level.kit.bins)) {
    if (shape === 'pool') {
      continue
    }
    for (let i = 0; i < at.length; i += 16) {
      const [z, h] = [at[i + 14]!, at[i + 10]!]
      if (Math.max(z, z + h) < water + 0.15 || Math.min(z, z + h) > water + 2) {
        continue
      }
      const [ax, ay, bx, by] = [at[i]!, at[i + 1]!, at[i + 4]!, at[i + 5]!]
      block(
        at[i + 12]!,
        at[i + 13]!,
        (Math.abs(ax * dx + ay * dy) + Math.abs(bx * dx + by * dy)) / 2,
        (Math.abs(ay * dx - ax * dy) + Math.abs(by * dx - bx * dy)) / 2,
      )
    }
  }
  for (const r of m.map.rails) {
    if (!r.dead && !b.rails.includes(r.id)) {
      for (let s = 0; s <= r.path.length; s += 0.4) {
        const p = along(r.path, s)
        if (Math.abs(p.z - water) < 1.2) {
          block(p.x, p.y, r.width / 2, r.width / 2)
        }
      }
    }
  }
  // And a river does not go straight on for ever.
  const wet = (v: number) =>
    [-0.3, 0, 0.3].every(
      (u) => under(m, b.a[0] + dx * (sail.lane + u) - dy * v, b.a[1] + dy * (sail.lane + u) + dx * v)?.on === 'water',
    )
  for (let v = b.half + 0.3; v < sail.to + 0.8; v += 0.2) {
    if (!wet(v)) {
      sail.to = v - 0.9
      break
    }
  }
  for (let v = -b.half - 0.3; v > sail.from - 0.8; v -= 0.2) {
    if (!wet(v)) {
      sail.from = v + 0.9
      break
    }
  }
  if (sail.to < b.half + 0.8 || sail.from > -b.half - 0.8) {
    b.sail = undefined
  }
}

// ------------------------------------------------------------------ streets

/** Every bridge in a street gets its kind, and the street goes up and down with it. */
export const streetBridges = (m: Mayor) => {
  const o = { x: 0, y: 0, dx: 0, dy: 0 }
  for (const [i, e] of m.streets.edges.entries()) {
    if (!e.bridge) {
      continue
    }
    const wide = lineOf(e.cls) + 0.1
    const z = e.zs[0]!
    // Only as long as it has to be: from where one side of it would get its feet wet.
    const low = (s: number) => {
      lineSample(e.path, e.at, s, o)
      return [-wide, -wide / 2, 0, wide / 2, wide].some((t) => {
        const g = under(m, o.x - o.dy * t, o.y + o.dx * t)
        return !g || g.on === 'water' || g.z < z - 0.35
      })
    }
    let [s0, s1] = e.bridge
    while (s0 < s1 - 1 && !low(s0 + 0.3)) {
      s0 += 0.1
    }
    while (s1 > s0 + 1 && !low(s1 - 0.3)) {
      s1 -= 0.1
    }
    e.bridge = [s0, s1]
    const at = (s: number): P2 => {
      lineSample(e.path, e.at, s, o)
      return [o.x, o.y]
    }
    const [a, b] = [at(s0), at(s1)]
    const cls = e.cls
    const b0 = plan(m, {
      a,
      b,
      z: z + (cls === 'lane' ? 0.126 : 0.1),
      half: wide,
      road: cls === 'lane' ? 0 : lineOf(cls) - 0.92,
      load: cls === 'lane' ? 'feet' : 'road',
      up: 0.1,
      opens: channel(m, a, b, wide),
      street: { edge: i, from: s0 },
    })
    if (!b0) {
      continue
    }
    e.over = b0
    // More points, so that the street bends as the deck does.
    e.path = e.path.flatMap((p, k): Array<P2> => {
      const q = e.path[k + 1]
      if (!q) {
        return [p]
      }
      const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.4)
      return Array.from({ length: Math.max(1, n) }, (_, j): P2 =>
        j !== 0 ? [p[0] + ((q[0] - p[0]) * j) / n, p[1] + ((q[1] - p[1]) * j) / n] : p,
      )
    })
    e.at = cumulative(e.path)
    e.zs = e.at.map((s) => z + (s > s0 && s < s1 ? b0.z(((s - s0) / (s1 - s0)) * b0.long) : 0))
  }
}

/** How much straight water there is on both sides of a bridge, for a boat that comes through it somewhere in the middle. */
const channel = (m: Mayor, a: P2, b: P2, half: number): [number, number] => {
  const { long, to } = frame({ a, b })
  const [x, y] = to(long / 2, 0)
  // The line has a bridge of its own, and that one does not open.
  const line = (m.level.rail ?? []).filter((p) => Math.hypot(p[0] - x, p[1] - y) < 18 + long)
  const wet = (y: number) =>
    [0.34, 0.5, 0.66].every((x) => {
      const p = to(long * x, y)
      return under(m, ...p)?.on === 'water' && !line.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1.6)
    })
  const reach = (s: number) => {
    let d = 0
    while (d < 12 + half && wet(s * d)) {
      d += 0.25
    }
    return Math.max(0, d - half)
  }
  return [reach(-1), reach(1)]
}

// ------------------------------------------------------------------ on foot

/** Ground with an edge, and what lies beyond it. */
type Box = { x0: number; y0: number; x1: number; y1: number }
/** All the ground at one height, and what is known about its edges once somebody asked. */
interface Level {
  z: number
  ps: Array<Plateau>
  area: number
  seen?: { d: Float32Array | Float64Array; rim: Array<P2> } | undefined
}
interface Banks {
  level?: Level | undefined

  inside: (n: number) => boolean
  /** Water or lower ground: a bridge could cross it. */
  low: (n: number) => boolean
  box: Box
  z: number
  /** Feet are this far above the ground. */
  up: number
  core?: P2 | undefined
  most: number
  long: number
  /** For something other than feet: how far back from the brink there has to be free ground, and how far to its sides besides the way itself. Which of these a chord meets is in its `fits`. */
  needs?: Array<{ room: number; beside: Array<number> }> | undefined
  /** Good enough even where the way round is short. */
  sight?: boolean | undefined
}
interface Chord {
  a: P2
  b: P2
  long: number
  score: number
  /** Up some stairs first, and over the railway along the brink. */ over?: boolean | undefined
  fits?: Array<boolean> | undefined
}
/** Under a bridge over the railway there is room for a train. */
const OVER = 1.5
/** How long its stairs are, and how far behind the brink they end. */
const [RUN, BACK] = [2.2, 1.25]

/** Every straight way from one bank to another that is not too far. */
function* chords(m: Mayor, g: Banks): Steps<Array<Chord>> {
  const { f } = m
  const pad = 3
  const [x0, y0] = [g.box.x0 - pad, g.box.y0 - pad]
  const [w, h] = [g.box.x1 - g.box.x0 + 1 + 2 * pad, g.box.y1 - g.box.y0 + 1 + 2 * pad]
  const cell = (n: number) => {
    const [i, j] = [(n % f.nx) - x0, Math.floor(n / f.nx) - y0]
    return i < 0 || j < 0 || i >= w || j >= h ? -1 : i + w * j
  }
  const inland = () => {
    const free = new Uint8Array(w * h)
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const [x, y] = [i + x0, j + y0]
        if (x >= 0 && y >= 0 && x < f.nx && y < f.ny && g.inside(x + f.nx * y)) {
          free[i + w * j] = 1
        }
      }
    }
    return edt(free, w, h)
  }
  const d = g.level?.seen?.d ?? inland()
  yield
  const gap = (n: number) => {
    const c = n < 0 ? -1 : cell(n)
    return c < 0 ? 0 : d[c]! * f.c
  }
  const at = (x: number, y: number) => gap(f.at(x, y))
  const smooth = (x: number, y: number) =>
    (at(x + 0.13, y + 0.13) + at(x - 0.13, y + 0.13) + at(x + 0.13, y - 0.13) + at(x - 0.13, y - 0.13)) / 4
  const out = (x: number, y: number): P2 => {
    const [u, v] = [smooth(x - 0.4, y) - smooth(x + 0.4, y), smooth(x, y - 0.4) - smooth(x, y + 0.4)]
    const l = or(Math.hypot(u, v), 1)
    return [u / l, v / l]
  }
  const rim =
    g.level?.seen?.rim ??
    contours(f, gap, 0.42, g.box)
      .filter((l) => l.length > 10)
      .flatMap((l) => smoothLoop(resample(l, 1, true), 2))
  if (g.level) {
    g.level.seen = { d, rim }
  }
  yield
  const track = m.level.rail && Math.abs(m.level.railZ - g.z) < 1 ? m.level.rail : []
  const landing = (x: number, y: number, dx: number, dy: number, room = 1.2, beside: Array<number> = []) => {
    // Room to step off it. The first half step is a bank, which is nobody's as long as it is not the railway's.
    for (let s = 0; s <= room; s += 0.24) {
      for (const t of [-0.36, 0, 0.36, ...beside]) {
        const n = f.at(x - dx * s - dy * t, y - dy * s + dx * t)
        if (
          n < 0 ||
          !g.inside(n) ||
          ((m.occ[n] ?? 0) !== 0 && (s > 0.4 || m.occ[n] === 2)) ||
          (m.lot[n] !== -1 && m.lot[n]! < -0.1)
        ) {
          return false
        }
      }
    }
    return (
      !track.some(([u, v]) => Math.abs(u - x) < 1.1 && Math.abs(v - y) < 1.1) &&
      !m.plots.hits(quad(x - dx * 0.6, y - dy * 0.6, Math.atan2(dy, dx), 1.2, 0.8), g.z)
    )
  }
  /** Room for stairs behind the railway. */
  const behind = (x: number, y: number, dx: number, dy: number) => {
    for (let s = 0; s <= BACK + RUN + 0.9; s += 0.24) {
      for (const t of [-0.5, -0.2, 0.2, 0.5]) {
        const n = f.at(x - dx * s - dy * t, y - dy * s + dx * t)
        if (
          n < 0 ||
          !g.inside(n) ||
          (s > BACK - 0.15 && ((m.occ[n] ?? 0) !== 0 || (m.lot[n] !== -1 && m.lot[n]! < -0.1)))
        ) {
          return false
        }
      }
    }
    if (
      track.some(([u, v]) => {
        const [a, b] = [u - x + dx * (BACK + 0.3), v - y + dy * (BACK + 0.3)]
        const s = -a * dx - b * dy
        return s > -0.6 && s < RUN + 1.2 && Math.abs(-a * dy + b * dx) < 0.9
      })
    ) {
      return false
    }
    return !m.plots.hits(quad(x - dx * 1.9, y - dy * 1.9, Math.atan2(dy, dx), 4, 1.1), g.z)
  }
  // Not through the screen of an open-air theater, nor over a match.
  const busy = [...m.shows, ...m.level.islands].filter((q) => Math.abs(q.z - g.z) < 4)
  const found: Array<Chord> = []
  let k = 0
  for (const [x, y] of rim) {
    if (++k % 60 === 0) {
      yield
    }
    const [nx, ny] = out(x, y)
    for (const turn of [0, 0.3, -0.3, 0.6, -0.6]) {
      const [c, s] = [Math.cos(turn), Math.sin(turn)]
      const [dx, dy] = [nx * c - ny * s, nx * s + ny * c]
      let [wet, end] = [false, 0]
      for (let q = 0.3; q < g.long; q += 0.3) {
        const [px, py] = [x + dx * q, y + dy * q]
        const n = f.at(px, py)
        const v = gap(n)
        if (v >= 0.42 && (wet || q > 1.6)) {
          end = wet ? q : 0
          break
        }
        if (v > 0.05) {
          continue
        }
        // Over water or a drop, and nothing taller in the way of whoever walks here, on either side.
        const over = [-0.5, 0, 0.5].map((t) => f.at(px - dy * t, py + dx * t))
        // A rounded edge is neither here nor there.
        if (
          !over.every((c) => c < 0 || g.inside(c) || g.low(c) || ((f.comp[c] ?? 0) === 0 && f.height[c]! < g.z + 0.05))
        ) {
          break
        }
        if (over.every((c) => c < 0 || g.low(c))) {
          wet = true
        }
      }
      // On to more level ground straight ahead: then it is so to the left and right as well.
      if (turn === 0 && !wet) {
        break
      }
      if (
        end < 1.9 ||
        busy.some((q) => {
          const s = Math.max(0, Math.min(end, (q.x - x) * dx + (q.y - y) * dy))
          return Math.hypot(x + dx * s - q.x, y + dy * s - q.y) < q.r + 0.4
        })
      ) {
        continue
      }
      const b: P2 = [x + dx * end, y + dy * end]
      const [ux, uy] = out(...b)
      // It has to arrive as straight as it left.
      if (-(ux * dx + uy * dy) < 0.72) {
        continue
      }
      if (g.needs) {
        const fits = g.needs.map(
          ({ room, beside }) => landing(x, y, dx, dy, room, beside) && landing(...b, -dx, -dy, room, beside),
        )
        if (!fits.some(Boolean)) {
          continue
        }
        found.push({ a: [x, y], b, long: end, score: 0, fits })
        break
      }
      const plain = landing(x, y, dx, dy) && landing(...b, -dx, -dy)
      if (
        !plain &&
        !(track.length !== 0 && end + 2 * BACK < g.long && behind(x, y, dx, dy) && behind(...b, -dx, -dy))
      ) {
        continue
      }
      found.push(
        plain
          ? { a: [x, y], b, long: end, score: 0 }
          : {
              a: [x - dx * BACK, y - dy * BACK],
              b: [b[0] + dx * BACK, b[1] + dy * BACK],
              long: end + 2 * BACK,
              score: 0,
              over: true,
            },
      )
      break
    }
  }
  if (found.length === 0 || g.needs) {
    return found
  }
  // What it saves: the way round, as far as anybody would walk.
  const step = 4
  const [cw, ch] = [Math.ceil(w / step), Math.ceil(h / step)]
  const open = new Uint8Array(cw * ch)
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      if (d[i + w * j]! > 1) {
        open[Math.floor(i / step) + cw * Math.floor(j / step)] = 1
      }
    }
  }
  const small = (p: P2) => {
    const c = cell(f.at(...p))
    return Math.floor((c % w) / step) + cw * Math.floor(Math.floor(c / w) / step)
  }
  const walk = (from: P2) => {
    const far = new Float32Array(cw * ch).fill(Infinity)
    const queue = [small(from)]
    far[queue[0]!] = 0
    for (let i = 0; i < queue.length; i++) {
      const n = queue[i]!
      if (far[n]! > 90) {
        break
      }
      for (const e of [1, -1, cw, -cw]) {
        const q = n + e
        if (
          q >= 0 &&
          q < far.length &&
          (open[q] ?? 0) !== 0 &&
          far[q] === Infinity &&
          Math.abs((q % cw) - (n % cw)) < 2
        ) {
          far[q] = far[n]! + step * f.c
          queue.push(q)
        }
      }
    }
    return far
  }
  const thin = found
    .sort((a, b) => a.long - b.long)
    .filter(
      (c, i) =>
        found.findIndex(
          (v) =>
            Math.hypot(v.a[0] - c.a[0], v.a[1] - c.a[1]) < 1.6 && Math.hypot(v.b[0] - c.b[0], v.b[1] - c.b[1]) < 1.6,
        ) === i,
    )
  const best: Array<Chord> = []
  for (const c of thin.slice(0, 160)) {
    yield
    const round = Math.min(90, walk(c.a)[small(c.b)]!)
    if (round < c.long * 1.5 + 5 && !g.sight) {
      continue
    }
    best.push({
      ...c,
      score:
        (c.over ? -6 : 0) +
        Math.min(55, round - c.long) * 0.5 +
        Math.min(16, c.long) * 1.4 -
        (g.core ? Math.hypot((c.a[0] + c.b[0]) / 2 - g.core[0], (c.a[1] + c.b[1]) / 2 - g.core[1]) * 0.07 : 0),
    })
  }
  return best.sort((a, b) => b.score - a.score)
}

/** Kinds that need nothing from the ground at their ends but a pier. */
const TALL = ['truss', 'tied', 'suspension', 'stayed', 'glass', 'clamp', 'chain', 'dial', 'covered']
/** Lays a footbridge with a path at both ends, or nothing. */
const footbridge = (m: Mayor, a: P2, b: P2, z: number, up: number, more: Partial<Ask> = {}, over = false) => {
  const { map, level } = m
  const { long, dx, dy, to } = frame({ a, b })
  const off = over ? RUN + 0.6 : 0.5
  const ends: Array<P2> = [to(-off, 0), to(long + off, 0)]
  const [n0 = 0, n1 = 0] = ends.map(([x, y]) => map.walkNode(x, y, z + up))
  const back = () => {
    map.drop(n1)
    map.drop(n0)
    return null
  }
  // Not through another one that is there already.
  const flat = quad(...to(long / 2, 0), Math.atan2(dy, dx), long + 1, 1.1)
  if (
    stateOf(m).planned.some(({ ask, bridge: q }) => {
      const o = frame(ask)
      return (
        Math.abs(q.a[2] - z) < 2 && overlap(flat, quad(...o.to(q.long / 2, 0), o.angle, q.long + 1, q.half * 2 + 0.4))
      )
    })
  ) {
    return back()
  }
  // Both ends lead somewhere, or it is not built.
  if (![n0, n1].every((n) => pathTo(m, n, { dry: true, own: 0.9, far: 18 }) !== null)) {
    return back()
  }
  const high = over ? OVER : up + 0.03
  const bridge = plan(m, {
    a,
    b,
    z: z + high,
    half: 0.36,
    load: 'feet',
    up: high,
    ...more,
    ...(over ? { only: TALL, opens: undefined } : {}),
  })
  if (!bridge) {
    return back()
  }
  const n = Math.max(2, Math.ceil(long / 0.35))
  const deck = Array.from({ length: n + 1 }, (_, i): Pt => {
    const x = (long * i) / n
    return [...to(x, 0), z + high - 0.03 + bridge.z(x)]
  })
  const step = (x: number, s: number): Array<Pt> =>
    over
      ? [
          [...to(x - s * (RUN + 0.1), 0), z + up],
          [...to(x - s * 0.1, 0), z + high - 0.03],
        ]
      : []
  const rail = map.rail(
    n0,
    n1,
    [[0, 0, 0], ...step(0, 1), ...deck, ...step(long, -1).reverse(), [0, 0, 0]],
    'bridge',
    0.5,
  )
  bridge.rails.push(rail.id)
  for (const [node = 0, x, s] of [
    [n0, 0, 1],
    [n1, long, -1],
  ] as const) {
    m.take(quad(...to(x - s * off, 0), Math.atan2(dy, dx), 1.2, 0.9), z)
    if (over) {
      m.take(quad(...to(x - s * (RUN / 2 + 0.3), 0), Math.atan2(dy, dx), RUN + 0.7, 1), z)
      stairs(level.kit, [...to(x - s * (RUN + 0.1), 0), z + 0.02], [...to(x - s * 0.08, 0), z + high], 0.62)
      level.plates.strip([to(x - s * (RUN + 0.9), 0), to(x - s * (RUN + 0.05), 0)], z + up + 0.03, 0.24, 0.03, PLAZA)
    } else {
      level.plates.strip([to(x - s * 0.8, 0), to(x + s * 0.05, 0)], z + up + 0.03, 0.24, 0.03, PLAZA)
    }
    if (pathTo(m, node, { own: 0.9, far: 18 }) === null) {
      rail.dead = true
      break
    }
  }
  return bridge
}

/** Finds the crossings this ground is waiting for and builds the best of them, none too close to another. */
function* cross(m: Mayor, g: Banks): Steps<number> {
  let made = 0
  const list = yield* chords(m, g)
  const st = stateOf(m)
  let tries = 0
  for (const c of list) {
    if (made >= g.most || tries > 24) {
      break
    }
    const mid: P2 = [(c.a[0] + c.b[0]) / 2, (c.a[1] + c.b[1]) / 2]
    if (
      st.planned.some(({ bridge: { a, b, long } }) => {
        const other: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
        return (
          Math.hypot(other[0] - mid[0], other[1] - mid[1]) < 7 + (long + c.long) * 0.18 ||
          overlap(
            quad(...other, Math.atan2(b[1] - a[1], b[0] - a[0]), long + 2, 4),
            quad(...mid, Math.atan2(c.b[1] - c.a[1], c.b[0] - c.a[0]), c.long + 2, 1.5),
          )
        )
      })
    ) {
      continue
    }
    tries++
    yield
    if (footbridge(m, c.a, c.b, g.z, g.up, { opens: c.over ? undefined : channel(m, c.a, c.b, 0.4) }, c.over)) {
      made++
    }
  }
  return made
}

/** Where the railway comes to water it gets a bridge as well. */
const railBridges = (m: Mayor) => {
  const { rail, railZ } = m.level
  if (!rail) {
    return
  }
  const n = rail.length
  const wet = rail.map(([x, y]) => {
    const g = under(m, x, y)
    return !g || g.on === 'water' || g.z < railZ - 0.3
  })
  const from = wet.indexOf(false)
  if (from < 0) {
    return
  }
  for (let i = 0; i < n; i++) {
    const a = (from + i) % n
    if (wet[a] || !wet[(a + 1) % n]) {
      continue
    }
    let k = 1
    while (wet[(a + k) % n] && k < n) {
      k++
    }
    i += k - 1
    // The rails are there already, and where they bend the bridge does not: it is as much wider as they leave the straight line.
    const [p, q] = [rail[a]!, rail[(a + k) % n]!]
    const wide = Math.max(...Array.from({ length: k }, (_, j) => fromLine(rail[(a + j) % n]!, p, q)))
    plan(m, { a: p, b: q, z: railZ + 0.04, half: 0.5 + wide, load: 'rail', up: 0.04, laid: true })
  }
}

/** Over a lake, from beach to beach. `rim`: how far out in the water a cell is. */
export const overLake = (m: Mayor, p: Plateau, rim: (n: number) => number) => {
  atOnce(
    cross(m, {
      inside: (n) => m.f.comp[n] === p.id + 1 && rim(n) < -0.32,
      low: (n) => m.f.comp[n] === p.id + 1,
      box: p,
      z: p.z,
      up: 0.12,
      core: p.spot,
      most: p.area > 2600 ? 2 : 1,
      long: 34,
      sight: true,
    }),
  )
}

/** Footbridges in every town: over its river, its slots and its pockets. */
export function* footbridges(m: Mayor, regions: Array<Region>): Steps {
  const { f } = m
  railBridges(m)
  // Neighbors that are level with each other count as one: the best bridges join two towns.
  for (const level of levels(m)) {
    const rs = regions.filter((r) => Math.abs(r.z - level.z) < 0.06)
    if (rs.length === 0) {
      continue
    }
    const area = rs.reduce((n, r) => n + r.ps.reduce((n, p) => n + p.area, 0), 0)
    yield* cross(m, {
      ...groundOf(m, level),
      low: (n) => !((m.wet[n] ?? 0) === 0) || f.height[n]! < level.z - 0.35,
      up: 0.12,
      core: rs[0]!.core,
      most: Math.min(8, Math.max(2, Math.round(area / 1300))),
      long: 34,
    })
  }
}
const levels = (m: Mayor): Array<Level> => {
  const st = stateOf(m)
  if (st.levels) {
    return st.levels
  }
  const all: Array<Level> = []
  for (const p of m.f.plateaus) {
    if (p.area < 30 || p.step) {
      continue
    }
    const g = all.find((q) => Math.abs(q.z - p.z) < 0.06)
    if (g) {
      g.ps.push(p)
      g.area += p.area
    } else {
      all.push({ z: p.z, ps: [p], area: p.area })
    }
  }
  return (st.levels = all.sort((a, b) => b.area - a.area))
}
const groundOf = (m: Mayor, level: Level) => {
  const ids = new Set(level.ps.map((p) => p.id + 1))
  return {
    level,
    z: level.z,
    box: around(level.ps),
    inside: (n: number) => n >= 0 && ids.has(m.f.comp[n]!) && (m.wet[n] ?? 0) === 0,
  }
}
const around = (all: Array<Box>): Box => ({
  x0: Math.min(...all.map((p) => p.x0)),
  y0: Math.min(...all.map((p) => p.y0)),
  x1: Math.max(...all.map((p) => p.x1)),
  y1: Math.max(...all.map((p) => p.y1)),
})

/** Over the pond in a park, from one side of the round path to the other, and over a hole full of water. */
export function* pondBridges(m: Mayor): Steps {
  const { level } = m
  const ponds: Array<{ x: number; y: number; z: number; r: number }> = level.spots
    .filter((s) => /^(Lake Coolant|Drip Tray Pond)/.test(s.name ?? '') && s.r > 1.6 && s.r < 4.3)
    .map((s) => ({ x: s.x, y: s.y, z: s.z, r: s.r - 0.28 }))
  let made = 0
  for (const p of ponds) {
    if (made > 3) {
      return
    }
    for (let i = 0; i < 8; i++) {
      yield
      const t = ((i % 2 !== 0 ? -1 : 1) * Math.ceil(i / 2) * Math.PI) / 8 + m.luck * 3
      const [dx, dy] = [Math.cos(t) * p.r, Math.sin(t) * p.r]
      if (footbridge(m, [p.x - dx, p.y - dy], [p.x + dx, p.y + dy], p.z, 0.05)) {
        made++
        break
      }
    }
  }
}

/** Is there a footbridge between these two already? */
export const bridged = (m: Mayor, g: Ground, h: Ground) => {
  const on = (q: Ground, [x, y]: P2) => {
    const id = m.f.plateauAt(x, y)
    return q.ps.some((p) => p.id === id)
  }
  return stateOf(m).planned.some(({ ask, bridge }) => {
    if (ask.load !== 'feet' || !bridge.rails.some((id) => m.map.rails.some((r) => r.id === id && !r.dead))) {
      return false
    }
    const { to, long } = frame(ask)
    const [a, b] = [to(-0.4, 0), to(long + 0.4, 0)]
    return (on(g, a) && on(h, b)) || (on(g, b) && on(h, a))
  })
}

/** From ground that nothing leads to yet straight over to some that is joined, if they are level. */
export const leap = (m: Mayor, g: Ground, h: Ground) => {
  const { f } = m
  if (Math.abs(g.z - h.z) > 0.1) {
    return false
  }
  const [mine, theirs] = [new Set(g.ps.map((p) => p.id)), new Set(h.ps.map((p) => p.id))]
  const free = (x: number, y: number, dx: number, dy: number, ids: Set<number>) => {
    for (let s = 0.1; s <= 1; s += 0.24) {
      for (const t of [-0.3, 0, 0.3]) {
        const n = f.at(x - dx * s - dy * t, y - dy * s + dx * t)
        if (n < 0 || !ids.has(f.comp[n]! - 1) || m.occ[n] === 1 || (m.lot[n] !== -1 && m.lot[n]! < -0.1)) {
          return false
        }
      }
    }
    return true
  }
  const tries: Array<{ a: P2; b: P2; long: number }> = []
  for (const p of g.ps) {
    const rim = contours(f, (n) => (f.comp[n] === p.id + 1 ? f.dist[n]! : 0), Math.min(0.4, p.inradius * 0.5), p)
      .filter((l) => l.length > 8)
      .flatMap((l) =>
        smoothLoop(resample(l, 0.8, true), 2).map((q, i, all): [P2, P2] => {
          const [a, b] = [all[(i + all.length - 1) % all.length]!, all[(i + 1) % all.length]!]
          const d = or(Math.hypot(b[0] - a[0], b[1] - a[1]), 1)
          return [q, [(b[1] - a[1]) / d, -(b[0] - a[0]) / d]]
        }),
      )
    for (const [[x, y], [nx, ny]] of rim) {
      for (const turn of [0, 0.35, -0.35, 0.7, -0.7]) {
        const [c, s] = [Math.cos(turn), Math.sin(turn)]
        const [dx, dy] = [nx * c - ny * s, nx * s + ny * c]
        let [end, open] = [0, false]
        for (let q = 0.4; q < 30; q += 0.24) {
          const id = f.plateauAt(x + dx * q, y + dy * q)
          if (theirs.has(id) && f.sample(f.dist, x + dx * q, y + dy * q) > 0.4) {
            end = open ? q : 0
            break
          }
          if (theirs.has(id) || (mine.has(id) && !open)) {
            continue
          }
          if (
            ![-0.45, 0, 0.45].every((t) => {
              const n = f.at(x + dx * q - dy * t, y + dy * q + dx * t)
              return n < 0 || f.height[n]! < g.z - 0.3 || theirs.has(f.comp[n]! - 1) || mine.has(f.comp[n]! - 1)
            })
          ) {
            break
          }
          if (f.heightAt(x + dx * q, y + dy * q) < g.z - 0.3) {
            open = true
          }
        }
        const b: P2 = [x + dx * end, y + dy * end]
        if (end > 1.8 && free(x, y, dx, dy, mine) && free(...b, -dx, -dy, theirs)) {
          tries.push({ a: [x, y], b, long: end })
        }
      }
    }
  }
  tries.sort((p, q) => p.long - q.long)
  const [z, up] = [Math.max(g.z, h.z), Math.max(g.up ?? 0.12, h.up ?? 0.12)]
  // The shortest first, and then others well away from it.
  const seen: Array<P2> = []
  for (const t of tries) {
    if (seen.length > 7) {
      break
    }
    if (seen.some((q) => Math.hypot(q[0] - t.a[0], q[1] - t.a[1]) < 2.5)) {
      continue
    }
    seen.push(t.a)
    if (footbridge(m, t.a, t.b, z, up)) {
      return true
    }
  }
  return false
}

/** Two long ones for a part with pockets deep enough: a train from rim to rim, and water that takes the high way. */
export function* grand(m: Mayor): Steps {
  const { f, level } = m
  let [train, water] = [false, false]
  for (const g of levels(m).slice(0, 4)) {
    if (train && water) {
      break
    }
    yield
    const banks: Banks = {
      ...groundOf(m, g),
      low: (n) => f.height[n]! > -Infinity && f.height[n]! < g.z - 2,
      up: 0.1,
      most: 1,
      long: 58,
      needs: [
        { room: 4.6, beside: [-1.4, -1, -0.65, 0.6] },
        { room: 1.7, beside: [-0.6, 0.6] },
      ],
    }
    const all = yield* chords(m, banks)
    if (all.length === 0) {
      continue
    }
    const clear = (c: Chord) =>
      !stateOf(m).planned.some(({ bridge: { a, b, long } }) =>
        overlap(
          quad((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(b[1] - a[1], b[0] - a[0]), long + 2, 4),
          quad(
            (c.a[0] + c.b[0]) / 2,
            (c.a[1] + c.b[1]) / 2,
            Math.atan2(c.b[1] - c.a[1], c.b[0] - c.a[0]),
            c.long + 2,
            2.4,
          ),
        ),
      )
    if (!train) {
      const list = all.filter((c) => must(c.fits, 'fits')[0] && c.long > 7 && clear(c)).sort((a, b) => b.long - a.long)
      for (const c of list.slice(0, 12)) {
        yield
        const b = plan(m, { a: c.a, b: c.b, z: g.z + 0.1, half: 0.5, load: 'rail', up: 0.1, not: ['girder', 'truss'] })
        if (!b) {
          continue
        }
        train = true
        const { to, long, angle } = frame(c)
        const k = level.kit
        for (const [x, turn] of [
          [0, Math.PI],
          [long, 0],
        ] as const) {
          k.at(...to(x, 0), g.z + 0.1, angle + turn, 0.5)
          k.put('box', 2.3, 0, -0.12, 4.6, 0.9, 0.12, '#8d8272').put('box', 4.5, 0, 0, 0.12, 0.7, 0.24, '#b63a2e')
          for (const s of [-0.2, 0.2]) {
            k.put('box', 2.3, s, 0.02, 4.4, 0.045, 0.05, '#c3c7cc', [0, 0, 0.35, 0.7])
          }
          for (let u = 0.2; u < 4.4; u += 0.4) {
            k.put('box', u, 0, -0.01, 0.09, 0.66, 0.03, '#6a5140')
          }
          halt(k, 0.9, 4.4)
          m.take(quad(...to(x + (turn !== 0 ? -2.3 : 2.3), turn !== 0 ? 0.4 : -0.4), angle, 4.8, 2.2), g.z)
        }
        level.shuttles.push({
          a: new Vector3(...to(-4.3, 0), g.z + 0.12),
          b: new Vector3(...to(long + 4.3, 0), g.z + 0.12),
          into: 0,
          outof: 1,
          r: 0.62,
          cars: 2,
          name: b.name,
        })
        break
      }
    }
    if (!water) {
      const list = all
        .filter((c) => must(c.fits, 'fits')[1] && c.long > 6 && clear(c))
        .sort((a, b) => Math.abs(a.long - 18) - Math.abs(b.long - 18))
      for (const c of list.slice(0, 12)) {
        yield
        if (!plan(m, { a: c.a, b: c.b, z: g.z + 0.32, half: 0.42, load: 'water', up: 0.32 })) {
          continue
        }
        water = true
        const { to, long, angle } = frame(c)
        for (const x of [-0.85, long + 0.85]) {
          m.take(quad(...to(x, 0), angle, 1.7, 1.5), g.z)
        }
        break
      }
    }
  }
}
