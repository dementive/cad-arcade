/** Quieter ground: paths along the edge of a plateau, houses on them, and streets cleared through whatever stood in their way. */
import { keysOf } from '../../../core/must'
import type { Steps } from '../plan/pace'
import { GRASS, type Mayor, sizeOf } from '../plan/build'
import { contours, type P2, pathLength, type Plateau, resample, signedArea, smoothLoop } from '../streets/grid'
import * as G from '../ground/gardens'
import * as H from './houses'
import { dress, loopRail } from './climb'
import { nearest, type Rail } from '../streets/mapper'
import { wild } from '../ground/nature'
import { doorOf, enrol, local, putUp, ZOOM } from '../streets/registry'
import { parapet } from '../plan/planner'
import { cumulative, lineSample, ringLoops } from '../streets/roads'
import type { Pt } from '../streets/streetmap'
import * as S from './structures'

export const setLot = (m: Mayor, p: Plateau, inset: number) => {
  const { f } = m
  for (let y = p.y0; y <= p.y1; y++) {
    for (let x = p.x0; x <= p.x1; x++) {
      const n = x + f.nx * y
      if (f.comp[n] === p.id + 1) {
        m.lot[n] = Math.min(f.dist[n]! - inset, m.road[n]!)
      }
    }
  }
}
export const scatter = (m: Mayor, p: Plateau, tries: number, fn: (x: number, y: number) => void) => {
  const { f, rng } = m
  for (let i = 0; i < tries; i++) {
    const [x, y] = [rng.range(f.px(p.x0), f.px(p.x1)), rng.range(f.py(p.y0), f.py(p.y1))]
    if (f.plateauAt(x, y) === p.id) {
      fn(x, y)
    }
  }
}
const lie = (p: Plateau) => (p.step ? 1.75 : 0.08)
/** Ground with a way round it. The way comes first, then a way up to it, and only then anything else. */
export interface Ledge {
  p: Plateau
  /** Where feet go. */
  z: number
  loops: Array<Array<P2>>
  rails: Array<Rail>
  wide: number
}
/** A path along the edge of some ground. `inside` says how far a cell is from where the path may not go. */
export const ledge = (
  m: Mayor,
  p: Plateau,
  z: number,
  inset = 0.62,
  wide = 0.5,
  inside?: (n: number) => number,
): Ledge => {
  const { f } = m
  if (!inside) {
    setLot(m, p, 0.12)
  }
  const d = Math.min(inset, p.inradius * 0.62)
  const loops = (
    inside
      ? contours(f, inside, d, p)
          .filter((l) => Math.abs(signedArea(l)) > 3)
          .map((l) => smoothLoop(resample(l, 0.4, true), 8))
      : ringLoops(f, p, d)
  )
    .filter((l) => pathLength(l, true) > 6)
    .sort((a, b) => pathLength(b, true) - pathLength(a, true))
    .slice(0, 1)
  return { p, z, loops, rails: loops.flatMap((l) => loopRail(m, l, z, wide)), wide }
}
/** Nobody can get there: the path stays, the people do not. */
export const strand = (l: Ledge) => {
  for (const r of l.rails) {
    r.dead = true
  }
}
/** Houses along a path, on its inner side, looking out over it at the view. */
export const cottages = (
  m: Mayor,
  l: Ledge,
  place: number,
  street: string,
  most: number,
  style: () => void,
  height: () => number,
) => {
  const { f, level, rng } = m
  const k = level.kit
  let number = 1
  for (const loop of l.loops) {
    const path = [...loop, loop[0]!]
    const at = cumulative(path)
    const len = at[at.length - 1]!
    const o = { x: 0, y: 0, dx: 0, dy: 0 }
    // Where the way is much longer than the row, short rows all along it instead of one long one at its start.
    const gap = Math.max(0, len - most * 2.4) / Math.ceil(most / 9)
    for (const view of [true, false]) {
      for (let s = 0.4; s < len - 1.4 && number <= most;) {
        const w = rng.range(1.15, 1.6) * (level.biomes.at(l.p.spot[0], l.p.spot[1], l.z) === 'downtown' ? 1 : 1.35)
        const d = Math.min(w > 1.6 ? 2.2 : 1.7, Math.max(1.15, l.p.inradius * 0.8))
        lineSample(path, at, s + w / 2, o)
        // Anticlockwise, so the drop is on the right.
        const [nx, ny] = [o.dy, -o.dx]
        const drop = f.heightAt(o.x + nx * 1.5, o.y + ny * 1.5) < l.p.z - 0.8
        const a = Math.atan2(ny, nx) + Math.PI / 2
        const off = l.wide / 2 + 0.16 + d / 2
        const [x, y] = [o.x - nx * off, o.y - ny * off]
        if (drop !== view || !m.claim(x, y, a, w, d, l.p, 0.05, false)) {
          s += 0.5
          continue
        }
        const c = m.nursery.here(x, y, l.z)
        const t = c.biome === 'downtown' ? undefined : m.nursery.house(c, w / ZOOM, d / ZOOM)
        if (c.biome !== 'downtown' && !t) {
          s += 0.9
          continue
        }
        style()
        const got = t
          ? local(m, c, t, x, y, l.z, a)
          : putUp(m, x, y, l.z, a, ZOOM, () => H.house(k, w / ZOOM, d / ZOOM, height() / ZOOM, rng, undefined, true))
        if (!got) {
          s += 0.4
          continue
        }
        const door = doorOf(x, y, a, d)
        const name = `${number++} ${street}`
        const rail = l.rails.reduce((p, q) => (nearest(q.path, ...door).d < nearest(p.path, ...door).d ? q : p))
        m.spot('home', x, y, l.z, w / 2, got.h, name, { use: 'hill', place, door })
        enrol(m, { use: 'home', name, poly: got.poly, z: l.z, height: got.h, room: 4, door, rail })
        level.glows.push({ x, y, z: l.z, a: 0.6 })
        s += w + (rng.chance(0.25) ? 0.5 : 0.05) + (number % 9 === 1 ? gap : 0)
      }
    }
  }
}
/** Hillsides and narrow ledges: a path, a row of houses with their backs to the hill, vines or a promenade. */
export function* terrace(m: Mayor, l: Ledge, place: number, how: 'vines' | 'houses' | 'promenade' | 'green'): Steps {
  const { f, level, rng } = m
  const { p } = l
  const k = level.kit
  level.served.add(p.id)
  const z = p.z + 0.08
  level.plates.add(
    contours(
      f,
      m.laid((n) => (f.comp[n] === p.id + 1 ? m.lot[n]! : -1)),
      0,
      m.round(p),
    ),
    z,
    how === 'promenade' ? '#d2c4a6' : how === 'houses' ? '#93a860' : how === 'vines' ? '#a3925c' : GRASS,
    lie(p),
    2,
    '#a89a80',
  )
  if (how !== 'green') {
    for (const loop of l.loops) {
      dress(m, loop, l.z, l.wide)
    }
  }
  if (how === 'houses') {
    cottages(
      m,
      l,
      place,
      p.step ? 'Hillside Terrace' : 'Ledge Terrace',
      60,
      () => H.quarter(...p.spot, p.z, 5, ['whitewash', 'old', 'sandstone', 'harbour']),
      () => rng.range(0.9, 1.4),
    )
  }
  // What they grow, in lines up the hill.
  const rows: Array<{ loop: Array<P2>; how: 'vines' | 'orchard' | 'fields' | 'walk' }> = []
  if (how === 'promenade' || how === 'green') {
    for (const loop of l.loops) {
      rows.push({ loop, how: 'walk' })
    }
  }
  // Nothing grows in rows on ice or in the dunes.
  else if (['downtown', 'savanna', 'autumn', 'blossom'].includes(level.biomes.at(...p.spot, p.z))) {
    for (let d = how === 'vines' ? 1.5 : 3.2, i = 0; d < p.inradius - 0.3; d += 3.4, i++) {
      for (const loop of ringLoops(f, p, d)) {
        rows.push({ loop, how: (['vines', 'orchard', 'fields'] as const)[(i + (how === 'vines' ? 0 : 1)) % 3]! })
      }
    }
  }
  const o = { x: 0, y: 0, dx: 0, dy: 0 }
  for (const { loop, how: kind } of rows) {
    const path = [...loop, loop[0]!]
    const at = cumulative(path)
    const len = at[at.length - 1]!
    for (let s = 0.5; s < len - 0.5;) {
      lineSample(path, at, s, o)
      const [nx, ny] = [o.dy, -o.dx]
      const face = Math.atan2(ny, nx) + Math.PI / 2
      if (kind === 'orchard' || kind === 'fields') {
        const [w, d] = kind === 'orchard' ? [2, 1.6] : [2.8, 1.9]
        if (m.claim(o.x, o.y, face, w, d, p, 0.1)) {
          k.at(o.x, o.y, z, face, rng.next())
          if (kind === 'orchard') {
            G.orchard(k, w, d, rng)
          } else if (rng.chance(0.7)) {
            S.crops(k, w, d, rng.pick(['#a9924a', '#5f7a38', '#7f6a9a', '#8f9a4c']), rng.range(0.07, 0.14))
          } else {
            G.allotments(k, w, d, rng)
          }
          s += w + 0.3
        } else {
          s += 0.6
        }
      } else if (kind === 'vines') {
        for (const q of [0, -0.62, 0.62, -1.24, 1.24]) {
          if (m.claim(o.x + nx * q, o.y + ny * q, face, 1.1, 0.28, p, 0.1)) {
            S.vineRow(k.at(o.x + nx * q, o.y + ny * q, z, face, rng.next()), 1.1, rng)
          }
        }
        s += 1.3
      } else {
        // Lamps, trees, and benches that look at the view, on the inside of the walk.
        const i = Math.round(s / 1.2)
        const off = how === 'green' ? 0 : l.wide / 2 + 0.2
        const [x, y] = [o.x - nx * off, o.y - ny * off]
        if (m.claim(x, y, 0, 0.3, 0.3, p, 0.05)) {
          if (i % 4 === 0) {
            m.lampAt(x, y, z, face - Math.PI / 2, 0.7)
          } else if (i % 2 !== 0) {
            m.nursery.tree(x, y, z, rng.range(0.6, how === 'green' ? 1.1 : 0.85), how === 'green' && rng.chance(0.4))
          } else if (how === 'promenade') {
            k.at(x, y, z, face, rng.next())
              .put('box', 0, 0, 0.08, 0.34, 0.1, 0.03, '#8a5a38')
              .put('box', 0, 0.05, 0.1, 0.34, 0.02, 0.12, '#8a5a38')
          }
        }
        s += 1.2
      }
    }
  }
  yield
  if (!p.step && p.inradius > 1.7) {
    yield* wild(m, {
      box: p,
      z,
      open: (n) => (f.comp[n] === p.id + 1 ? 1 : 0),
      sheltered: p.walled > 0.6,
      place,
      size: sizeOf(m, p),
    })
  }
  if (p.inradius > 1.3) {
    scatter(m, p, p.area * (how === 'green' ? 0.9 : 0.35), (x, y) => {
      const s = rng.range(0.45, 0.95)
      if (m.claim(x, y, 0, s * 0.42, s * 0.42, p, 0.12)) {
        m.nursery.tree(x, y, z, s, rng.chance(0.25))
      }
    })
  }
  if (!p.step) {
    parapet(m, p)
  }
}
/**
 * Where a street or a path came to a place that had something on it already, that goes: a tree on a bank stands where a bridge comes down later, and cars would
 * drive through it. Last of all, when every lane and every path is known.
 */
export const clearWays = (m: Mayor) => {
  const { level } = m
  const k = level.kit
  const grid = new Map<number, Array<[number, number, number, number]>>()
  const key = (x: number, y: number) => (Math.floor(x) + 4096) * 8192 + Math.floor(y) + 4096
  const way = (pts: Array<Pt>, half: number) => {
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1]!, pts[i]!]
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2))
      for (let j = 0; j <= n; j++) {
        const p: [number, number, number, number] = [
          a[0] + ((b[0] - a[0]) * j) / n,
          a[1] + ((b[1] - a[1]) * j) / n,
          a[2] + ((b[2] - a[2]) * j) / n,
          half,
        ]
        const q = key(p[0], p[1])
        const l = grid.get(q)
        if (l) {
          l.push(p)
        } else {
          grid.set(q, [p])
        }
      }
    }
  }
  for (const l of level.map.lanes) {
    way(l.path.pts, 0.31)
  }
  for (const l of level.high.lanes) {
    way(
      l.path.map(([x, y], i): Pt => [x, y, l.zs[i]!]),
      0.31,
    )
  }
  for (const l of level.map.walks) {
    way(l.path.pts, 0.11)
  }
  if (level.rail) {
    way(
      [...level.rail, level.rail[0]!].map(([x, y]): Pt => [x, y, level.railZ]),
      0.34,
    )
  }
  /** How far in it is, and which way is out. */
  const wayOut = (x: number, y: number, z: number, r: number) => {
    let [far, ox, oy] = [0, 0, 0]
    for (let u = -1; u <= 1; u++) {
      for (let v = -1; v <= 1; v++) {
        for (const p of grid.get(key(x + u, y + v)) ?? []) {
          if (Math.abs(p[2] - z) > 0.6) {
            continue
          }
          const d = Math.hypot(x - p[0], y - p[1])
          if (p[3] + r - d > far) {
            ;[far, ox, oy] = [p[3] + r - d, (x - p[0]) / (d !== 0 ? d : 1), (y - p[1]) / (d !== 0 ? d : 1)]
          }
        }
      }
    }
    return { far, ox, oy }
  }
  const inWay = (x: number, y: number, z: number, r: number) => wayOut(x, y, z, r).far > 0
  // Of a tree only the trunk is in the way, of a bush most of it. What hangs in it or stands under it goes with it.
  const { m: at, b: foot } = k.bins.plant
  const whole = new Set<number>()
  const aside = new Map<number, { to: P2; plant: number }>()
  const late = { ball: new Set<number>(), box: new Set<number>() }
  /** Everything of one object says the same place for its foot. */
  const name = (b: Array<number>, i: number) =>
    Math.imul(Math.round(b[i * 4]! * 1000), 73856093) ^
    Math.imul(Math.round(b[i * 4 + 1]! * 1000), 19349663) ^
    Math.imul(Math.round(b[i * 4 + 2]! * 1000), 83492791)
  const gone = new Set<number>()
  for (let i = 0; i < at.length; i += 16) {
    const [w, h] = [Math.hypot(at[i]!, at[i + 1]!, at[i + 2]!), Math.hypot(at[i + 8]!, at[i + 9]!, at[i + 10]!)]
    const [x, y, z, r] = [at[i + 12]!, at[i + 13]!, at[i + 14]!, h > 0.95 ? 0.06 : w * 0.42]
    let q = wayOut(x, y, z, r)
    if (q.far === 0) {
      continue
    }
    const alone = Math.hypot(x - foot[i / 4]!, y - foot[i / 4 + 1]!) < 0.15
    // A step to the side is enough for most of them, if there is ground to stand on.
    const to: P2 = [0, 0]
    for (let t = 0; t < 3 && q.far !== 0; t++) {
      to[0] += q.ox * (q.far + 0.02)
      to[1] += q.oy * (q.far + 0.02)
      q = wayOut(x + to[0], y + to[1], z, r)
    }
    if (
      alone &&
      q.far === 0 &&
      Math.hypot(...to) < 1.1 &&
      m.f.at(x + to[0], y + to[1]) >= 0 &&
      Math.abs(m.f.heightAt(x + to[0], y + to[1]) - m.f.heightAt(x, y)) < 0.03
    ) {
      aside.set(name(foot, i / 16), { to, plant: i / 16 })
      continue
    }
    gone.add(i / 16)
    if (alone) {
      whole.add(name(foot, i / 16))
    }
  }
  for (const shape of keysOf(k.bins)) {
    const { m: a, b } = k.bins[shape]
    // Unless it is a plant in front of something large.
    for (let i = 0; i < a.length / 16; i++) {
      if (
        shape !== 'plant' &&
        Math.max(
          Math.hypot(a[i * 16]!, a[i * 16 + 1]!, a[i * 16 + 2]!),
          Math.hypot(a[i * 16 + 4]!, a[i * 16 + 5]!, a[i * 16 + 6]!),
        ) > 1.3
      ) {
        const q = name(b, i),
          o = aside.get(q)
        whole.delete(q)
        if (o) {
          gone.add(o.plant)
          aside.delete(q)
        }
      }
    }
  }
  for (const shape of keysOf(k.bins)) {
    const { m: a, b } = k.bins[shape]
    const some = shape === 'plant' ? gone : new Set<number>()
    if (whole.size + aside.size !== 0) {
      for (let i = 0; i < b.length / 4; i++) {
        const q = name(b, i),
          to = aside.get(q)?.to
        if (whole.has(q)) {
          some.add(i)
        } else if (to) {
          a[i * 16 + 12]! += to[0]
          a[i * 16 + 13]! += to[1]
          b[i * 4]! += to[0]
          b[i * 4 + 1]! += to[1]
        }
      }
    }
    if (shape !== 'ball' && shape !== 'box') {
      k.drop(shape, some)
    } else {
      late[shape] = some
    }
  }
  const out = m.sticks.filter((q) => inWay(q.x, q.y, q.z, 0.05))
  k.drop('ball', new Set([...late.ball, ...out.map((q) => q.ball)]))
  // And their light on the ground.
  for (const q of out) {
    const i = level.glows.findIndex((g) => g.x === q.x && g.y === q.y)
    if (i >= 0) {
      level.glows.splice(i, 1)
    }
  }
  const open = m.copings.filter((q) =>
    [-0.8, -0.4, 0, 0.4, 0.8].some((t) => inWay(q.x + q.dx * t, q.y + q.dy * t, q.z, 0.12)),
  )
  k.drop('box', new Set([...late.box, ...[...out, ...open].flatMap((q) => q.box ?? [])]))
}
