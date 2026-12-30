/*
 * Ways on foot between things: a path to the nearest pavement, and stairs, footbridges and lifts between one height
 * and the next. Nothing here is built unless both ends arrive somewhere.
 */
import { must, or } from '../../../core/must'
import { Vector3 } from 'three'
import { raycast } from '../../../core/surface'
import { inPolygon, type Mayor, overlap, PLAZA, quad } from '../plan/build'
import { route, smoothOpen } from '../plan/highway'
import { contours, type P2, pathLength, type Plateau, resample, type Rng, smoothLoop } from '../streets/grid'
import { snapTo } from '../biomes/snap'
import { face } from './houses'
import { BLOCKS, lamp, MATTE, PLANKS } from '../render/kit'
import { along, nearest, type Rail } from '../streets/mapper'
import type { Pt } from '../streets/streetmap'
import * as S from './structures'
/**
 * Let something green down a wall from height `top`: it keeps to the metal, round the edge and under a lip, and stops where
 * the wall falls back. False when there is not enough wall to hold on to.
 */
export const drape = (m: Mayor, p: S.WallPoint, top: number, len: number, rng: Rng) => {
  const way: Array<S.WallPoint & { z: number }> = []
  for (let d = 0.02; d < len; d += 0.26) {
    const q = snap(m, p.x + p.nx * 2.2, p.y + p.ny * 2.2, top - d, -p.nx, -p.ny, 5)
    const b = way[way.length - 1]
    if (!q || (b && Math.hypot(q.x - b.x, q.y - b.y) > 0.3)) {
      break
    }
    way.push({ ...q, z: top - d })
  }
  if (way.length < 3) {
    return false
  }
  S.vine(m.level.kit, way, rng)
  return true
}
/** From a point in the air, straight at a wall. */
export const snap = (m: Mayor, x: number, y: number, z: number, dx: number, dy: number, far: number) =>
  snapTo(m.part, x, y, z, dx, dy, far)

/** Something leans out over a lift shaft on this wall: it can bulge between the heights where it was measured. */
export const blocked = (m: Mayor, w: S.WallPoint, from: number, to: number) =>
  [-0.38, 0, 0.38].some((u) =>
    [0.24, 0.91].some((v) =>
      raycast(
        m.part,
        new Vector3(w.x + w.nx * v - w.ny * u, w.y + w.ny * v + w.nx * u, from),
        new Vector3(0, 0, 1),
        to - from,
      ),
    ),
  )

interface PathOpts {
  wide?: number | undefined
  far?: number | undefined
  from?: ((r: Rail) => boolean) | undefined
  color?: string | undefined
  kind?: Rail['kind'] | undefined
  /** Only ask whether it could be done. */
  dry?: boolean | undefined
  /** This close to the start nothing is in the way: it is our own landing. */
  own?: number | undefined
  /** Not across these: something is about to stand there. */
  avoid?: Array<Array<P2>> | undefined
}
/** A footpath from a node to the nearest pavement or path. Paves it and keeps it free. Straight if it can be. */
export const pathTo = (m: Mayor, node: number, opts: PathOpts = {}): Rail | true | null => {
  const { map, f, level } = m
  const { wide = 0.34, far = 16, color = PLAZA, own = 0, avoid = [] } = opts
  const a = map.nodes[node]!
  const near: Array<{ r: Rail; s: number; d: number }> = []
  for (const r of map.rails) {
    if (
      r.dead ||
      !['pavement', 'path', 'square', 'platform'].includes(r.kind) ||
      r.more.tunnel ||
      r.a === node ||
      r.b === node ||
      (opts.from && !opts.from(r))
    ) {
      continue
    }
    const q = nearest(r.path, a.x, a.y)
    if (q.d <= far && Math.abs(along(r.path, q.s).z - a.z) < 0.6) {
      near.push({ r, ...q })
    }
  }
  /** Is this somewhere a path may go? */
  const free = (n: number, x: number, y: number) => {
    if (Math.hypot(x - a.x, y - a.y) < own) {
      return true
    }
    if (n < 0 || m.occ[n] === 1 || m.lot[n]! < -0.12 || avoid.some((q) => inPolygon(x, y, q))) {
      return false
    }
    const p = f.plateaus[f.comp[n]! - 1]
    return !!p && Math.abs(p.z - a.z) < 0.7
  }
  /** Lay it: the last stretch is on somebody else's paving already. */
  const lay = (pts: Array<P2>, r: Rail, s: number) => {
    const b = along(r.path, s)
    const all = resample([...pts, [b.x, b.y]], 0.4)
    const quads: Array<Array<P2>> = []
    const mine: Array<Array<P2>> = []
    for (let i = 1; i < all.length; i++) {
      const [p, q] = [all[i - 1]!, all[i]!]
      ;(nearest(r.path, ...q).d < r.width / 2 + 0.06 || Math.hypot(q[0] - a.x, q[1] - a.y) < own ? mine : quads).push(
        quad(
          (p[0] + q[0]) / 2,
          (p[1] + q[1]) / 2,
          Math.atan2(q[1] - p[1], q[0] - p[0]),
          Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.98,
          wide,
        ),
      )
    }
    if (quads.some((q) => m.plots.hits(q, a.z) || avoid.some((v) => overlap(q, v)))) {
      return null
    }
    if (opts.dry) {
      return true
    }
    const end = map.cut(r, s)
    const e = map.nodes[end]!
    const len = or(pathLength(all), 1)
    let t = 0
    const rail = map.rail(
      node,
      end,
      all.map((p, i): Pt => {
        if (i !== 0) {
          t += Math.hypot(p[0] - all[i - 1]![0], p[1] - all[i - 1]![1])
        }
        return [p[0], p[1], a.z + ((e.z - a.z) * t) / len]
      }),
      opts.kind ?? 'path',
      wide,
    )
    for (const q of [...mine, ...quads]) {
      m.take(q, a.z)
    }
    // As far as the other's edge, and one step on, so there is no gap.
    const shown = all.slice(0, all.findLastIndex((q) => nearest(r.path, ...q).d > r.width / 2 - 0.12) + 2)
    if (shown.length > 1) {
      level.plates.strip(shown, a.z + 0.03, wide / 2, 0.03, color)
    }
    return rail
  }
  const list: Array<{ r: Rail; s: number; d: number; x: number; y: number }> = []
  for (const { r, s: at } of near) {
    for (const ds of [0, 1.2, -1.2, 3, -3, 6, -6]) {
      const s = Math.min(r.path.length, Math.max(0, at + ds))
      const o = along(r.path, s)
      const d = Math.hypot(o.x - a.x, o.y - a.y)
      if (d <= far) {
        list.push({ r, s, d, x: o.x, y: o.y })
      }
    }
  }
  list.sort((p, q) => p.d - q.d)
  for (const q of list.slice(0, 60)) {
    const [dx, dy] = [(q.x - a.x) / (q.d !== 0 ? q.d : 1), (q.y - a.y) / (q.d !== 0 ? q.d : 1)]
    const stop = q.d - q.r.width / 2 - 0.02
    let ok = true
    for (let s = 0.1; s <= stop && ok; s += 0.2) {
      for (const t of [-wide / 2, 0, wide / 2]) {
        const [x, y] = [a.x + dx * s - dy * t, a.y + dy * s + dx * t]
        if (!free(f.at(x, y), x, y)) {
          ok = false
          break
        }
      }
    }
    const got = ok ? lay([[a.x, a.y]], q.r, q.s) : null
    if (got !== null) {
      return got
    }
  }
  // Round the corner, then.
  const goal = new Map<number, { r: Rail; s: number }>()
  for (const { r } of near) {
    for (let s = 0; s <= r.path.length; s += 0.2) {
      const o = along(r.path, s)
      if (Math.hypot(o.x - a.x, o.y - a.y) > far) {
        continue
      }
      for (const t of [-1, 0, 1]) {
        const n = f.at(o.x - o.dy * t * r.width * 0.5, o.y + o.dx * t * r.width * 0.5)
        if (n >= 0 && !goal.has(n)) {
          goal.set(n, { r, s })
        }
      }
    }
  }
  const start = f.at(a.x, a.y)
  if (goal.size === 0 || start < 0) {
    return null
  }
  const cost = (n: number) => {
    if (n < 0 || n >= f.comp.length) {
      return Infinity
    }
    const [x, y] = [f.px(n % f.nx), f.py(Math.floor(n / f.nx))]
    if (Math.hypot(x - a.x, y - a.y) > far + 3) {
      return Infinity
    }
    if (goal.has(n)) {
      return 1
    }
    if (!free(n, x, y) || ((m.occ[n] ?? 0) !== 0 && Math.hypot(x - a.x, y - a.y) >= own)) {
      return Infinity
    }
    // Keep off other people's walls.
    return [1, -1, f.nx, -f.nx, 1 + f.nx, 1 - f.nx, -1 + f.nx, -1 - f.nx].some((d) => (m.occ[n + d] ?? 0) !== 0)
      ? 6
      : f.dist[n]! < 0.35
        ? 4
        : 1
  }
  const way = route(f, cost, start, (n) => goal.has(n))
  if (!way || way.length < 2) {
    return null
  }
  way.reverse()
  const end = must(goal.get(f.at(...way[way.length - 1]!)))
  way[0] = [a.x, a.y]
  for (const rounds of [4, 1]) {
    const got = lay(smoothOpen(way, rounds), end.r, end.s)
    if (got !== null) {
      return got
    }
  }
  return null
}

/** Ground at one height, as far as somebody on foot cares. */
export interface Ground {
  ps: Array<Plateau>
  z: number
  core?: P2 | undefined
  /** Where feet go: this much above the ground. */
  up?: number | undefined
}

/** The top end of anything that comes up a wall: level across the edge, or over the railway on a footbridge. */
const landing = (m: Mayor, w: S.WallPoint, z: number, ids: Set<number>) => {
  const { f, level } = m
  const at = (d: number): P2 => [w.x - w.nx * d, w.y - w.ny * d]
  const open = (d: number) =>
    [-0.35, 0, 0.35].every((t) => {
      const [x, y] = at(d)
      const n = f.at(x - w.ny * t, y + w.nx * t)
      return n >= 0 && ids.has(f.comp[n]! - 1) && (m.occ[n] ?? 0) === 0 && m.lot[n]! > -0.1
    })
  if ([0.45, 0.7, 0.95].every(open)) {
    return { over: false, end: at(0.75), far: 0.75, lift: 0 }
  }
  if (level.rail && Math.abs(level.railZ - z) < 0.1) {
    const track = level.rail.some(([x, y]) => Math.hypot(x - at(1)[0], y - at(1)[1]) < 0.8)
    if (track && [1.9, 2.2, 2.6, 3, 3.4, 3.7].every(open)) {
      return { over: true, end: at(3.6), far: 3.6, lift: 1.36 }
    }
  }
  return null
}
/** Build that top end, and say which node the wall side of it is. */
const arrive = (m: Mayor, w: S.WallPoint, z: number, plan: NonNullable<ReturnType<typeof landing>>, end: number) => {
  const { map, level } = m
  const k = level.kit
  const top = map.walkNode(w.x + w.nx * 0.75, w.y + w.ny * 0.75, z + plan.lift)
  const angle = Math.atan2(-w.ny, -w.nx)
  if (!plan.over) {
    map.rail(
      top,
      end,
      [
        [0, 0, 0],
        [w.x, w.y, z],
        [0, 0, 0],
      ],
      'path',
      0.6,
      { hung: true },
    )
    // Nobody builds right up to it.
    const back = Math.hypot(plan.end[0] - w.x, plan.end[1] - w.y)
    m.take(quad((plan.end[0] + w.x) / 2, (plan.end[1] + w.y) / 2, angle, back + 0.2, 0.76), z)
    k.at(w.x, w.y, z, angle, 0.5).put('box', 0.42, 0, -0.03, 0.9, 0.9, 0.045, '#ab8e66', PLANKS)
    return top
  }
  // Over the line: deck, piers, and steps down on the town side.
  const at = (d: number): Pt => [w.x - w.nx * d, w.y - w.ny * d, z + plan.lift]
  const head = map.walkNode(...at(1.85))
  map.rail(top, head, [at(0), at(1), at(1.85)], 'bridge', 0.6)
  map.rail(head, end, [at(1.85), at(3.6)], 'stairs', 0.6)
  k.at(w.x, w.y, z + plan.lift, angle, 0.5).put('box', 0.92, 0, -0.09, 1.95, 0.76, 0.09, '#8d8f8b', MATTE)
  for (const s of [-1, 1]) {
    k.put('box', 0.92, s * 0.37, 0.3, 1.95, 0.025, 0.025, '#3a4046').put(
      'box',
      0.92,
      s * 0.37,
      0.02,
      1.95,
      0.015,
      0.24,
      '#6d7f78',
    )
    for (const u of [0.3, 1.8]) {
      k.put('box', u, s * 0.33, -plan.lift - 0.35, 0.07, 0.07, plan.lift + 0.35, '#59626a')
    }
  }
  const [sx, sy] = at(3.45)
  S.stairs(k, [sx, sy, z + 0.02], at(1.88), 0.66)
  return top
}

/** Only paths that belong to this ground. Another at the same height may lead nowhere. */
const on = (m: Mayor, g: Ground) => (r: Rail) => {
  const ids = g.ps.map((p) => p.id)
  return [0.5, 0.1, 0.9].some((t) => {
    const q = along(r.path, r.path.length * t)
    return ids.includes(m.f.plateauAt(q.x, q.y))
  })
}

/** Join two grounds on foot, the lower to the higher: steps if it is not far, a lift if it is. False if there is no way. */
export const climb = (m: Mayor, low: Ground, high: Ground): boolean => {
  const { f, level, map } = m
  const rise = high.z - low.z
  if (rise < 0.25 || rise > 70) {
    return false
  }
  const upper = new Set(high.ps.map((p) => p.id))
  const [here, there] = [on(m, low), on(m, high)]
  const [zl, zh] = [low.z + (low.up ?? 0.12), high.z + (high.up ?? 0.12)]
  interface Try {
    x: number
    y: number
    ox: number
    oy: number
    score: number
  }
  const tries: Array<Try> = []
  for (const p of low.ps) {
    let rim = m.rims.get(p.id)
    if (!rim) {
      m.rims.set(
        p.id,
        (rim = contours(
          f,
          (n) => (f.comp[n] === p.id + 1 ? f.dist[n]! : 0),
          Math.min(0.5, p.inradius * 0.6),
          p,
        ).flatMap((l) => {
          const pts = smoothLoop(resample(l, 0.6, true), 3)
          return pts.map(([x, y], i): [number, number, number, number] => {
            const [a, b] = [pts[(i + pts.length - 1) % pts.length]!, pts[(i + 1) % pts.length]!]
            const len = or(Math.hypot(b[0] - a[0], b[1] - a[1]), 1)
            return [x, y, (b[1] - a[1]) / len, -(b[0] - a[0]) / len]
          })
        })),
      )
    }
    for (const [x, y, ox, oy] of rim) {
      if (![1.5, 1.9, 2.6].some((d) => upper.has(f.plateauAt(x + ox * d, y + oy * d)))) {
        continue
      }
      const score =
        -(low.core ? Math.hypot(x - low.core[0], y - low.core[1]) : 0) -
        (high.core ? Math.hypot(x - high.core[0], y - high.core[1]) : 0) -
        level.lifts.reduce((n, q) => n + Math.max(0, 25 - Math.hypot(q.x - x, q.y - y)), 0)
      tries.push({ x, y, ox, oy, score })
    }
  }
  tries.sort((a, b) => b.score - a.score)
  const clear = (x: number, y: number, a: number, w: number, d: number) => {
    const [c, s] = [Math.cos(a), Math.sin(a)]
    for (let u = -w / 2; u <= w / 2 + 0.01; u += w / Math.ceil(w / 0.24)) {
      for (let v = -d / 2; v <= d / 2 + 0.01; v += d / Math.ceil(d / 0.24)) {
        const n = f.at(x + u * c - v * s, y + u * s + v * c)
        if (
          n < 0 ||
          (m.occ[n] ?? 0) !== 0 ||
          m.lot[n]! < -0.1 ||
          m.roof[n]! < rise ||
          Math.abs(f.height[n]! - low.z) > 0.8
        ) {
          return false
        }
      }
    }
    return !m.plots.hits(quad(x, y, a, w, d), low.z)
  }
  let asked = 0
  for (const t of tries) {
    if (asked > 40) {
      break
    }
    const w = snap(m, t.x - t.ox * 0.6, t.y - t.oy * 0.6, low.z + rise * 0.5, t.ox, t.oy, 3.4)
    if (!w) {
      continue
    }
    const [w0, w1] = [0.2, 0.85].map((q) => snap(m, w.x + w.nx, w.y + w.ny, low.z + rise * q, -w.nx, -w.ny, 2))
    if (!w0 || !w1 || Math.hypot(w0.x - w.x, w0.y - w.y) > 0.2 || Math.hypot(w1.x - w.x, w1.y - w.y) > 0.2) {
      continue
    }
    const top = landing(m, w, high.z, upper)
    if (!top) {
      continue
    }
    const [tx, ty] = [-w.ny, w.nx]
    const turn = Math.atan2(ty, tx)
    // Steps along the wall, if there is wall enough on one side.
    if (rise + top.lift < 3) {
      const run = (rise + top.lift) / 0.72
      for (const s of [1, -1]) {
        const at = (u: number, v: number): P2 => [w.x + tx * s * u + w.nx * v, w.y + ty * s * u + w.ny * v]
        if (
          ![0.5, run * 0.6, run + 0.6].every((u) => {
            const q = snap(m, ...at(u, 1), low.z + rise * 0.5, -w.nx, -w.ny, 1.8)
            return q && Math.abs((q.x - w.x) * w.nx + (q.y - w.y) * w.ny) < 0.16
          })
        ) {
          continue
        }
        const mid = at(run / 2 + 0.2, 0.52)
        if (!clear(...mid, turn, run + 1.4, 0.84)) {
          continue
        }
        asked++
        const foot = map.walkNode(...at(run + 0.85, 0.52), zl)
        const flight = quad(...at(run / 2 + 0.05, 0.52), turn, run + 0.7, 0.8)
        const ok = pathTo(m, foot, { dry: true, own: 0.4, from: here, avoid: [flight] })
        const end = map.walkNode(...top.end, zh)
        if (ok === null || pathTo(m, end, { dry: true, own: 0.5, from: there }) === null) {
          map.drop(end)
          map.drop(foot)
          continue
        }
        if (
          pathTo(m, foot, { own: 0.4, from: here, avoid: [flight] }) === null ||
          pathTo(m, end, { own: 0.5, from: there }) === null
        ) {
          continue
        }
        m.take(quad(...mid, turn, run + 1.4, 0.84), low.z)
        const head = arrive(m, w, zh, top, end)
        const h = map.nodes[head]!
        ;[h.x, h.y] = at(0, 0.52)
        map.fix(head)
        const z1 = zh + top.lift
        map.rail(
          foot,
          head,
          [
            [0, 0, 0],
            [0, 0, 0],
          ],
          'stairs',
          0.62,
        )
        S.stairs(level.kit, [...at(run + 0.42, 0.52), zl], [...at(0.42, 0.52), z1], 0.66)
        // A landing on stone, and the wall under the steps.
        level.kit
          .at(...at(0, 0.5), zl - 0.1, turn, 0.5)
          .put('box', 0, 0, 0, 0.9, 0.94, z1 - zl + 0.1, '#a89e8c', BLOCKS)
        for (const u of [0.3, 0.6]) {
          level.kit
            .at(...at(0.42 + run * u, 0.5), zl - 0.1, turn, 0.5)
            .put('box', 0, 0, 0, 0.16, 0.5, (z1 - zl) * (1 - u) + 0.02, '#a89e8c', BLOCKS)
        }
        level.glows.push({ x: w.x + w.nx, y: w.y + w.ny, z: low.z, a: 0.7 })
        return true
      }
      if (rise < 1.4) {
        continue
      }
    }
    const pad: P2 = [w.x + w.nx * 0.95, w.y + w.ny * 0.95]
    if (!clear(...pad, turn, 1.6, 1.3)) {
      continue
    }
    asked++
    if (blocked(m, w, low.z + 0.3, high.z + top.lift + 0.6)) {
      continue
    }
    const foot = map.walkNode(w.x + w.nx * 1.45, w.y + w.ny * 1.45, zl)
    if (pathTo(m, foot, { dry: true, own: 0.7, from: here }) === null) {
      map.drop(foot)
      continue
    }
    const end = map.walkNode(...top.end, zh)
    if (pathTo(m, end, { dry: true, own: 0.5, from: there }) === null) {
      map.drop(end)
      map.drop(foot)
      continue
    }
    if (pathTo(m, foot, { own: 0.7, from: here }) === null || pathTo(m, end, { own: 0.5, from: there }) === null) {
      continue
    }
    m.take(quad(...pad, turn, 1.72, 1.6), low.z)
    const head = arrive(m, w, zh, top, end)
    const cabin = map.walkNode(w.x + w.nx * 0.75, w.y + w.ny * 0.75, zl)
    map.rail(
      foot,
      cabin,
      [
        [0, 0, 0],
        [0, 0, 0],
      ],
      'path',
      0.6,
    )
    map.rail(
      cabin,
      head,
      [
        [0, 0, 0],
        [0, 0, 0],
      ],
      'lift',
      0.6,
    )
    lift(m, w, zl, zh + top.lift, high.z - low.z)
    return true
  }
  return false
}

/** Where nothing can go up the outside, a passage into the rock and a lift inside it, with a small house on top. */
export const shaft = (m: Mayor, low: Ground, high: Ground): boolean => {
  const { f, map, level, part } = m
  const k = level.kit
  const rise = high.z - low.z
  if (rise < 2.2 || rise > 90) {
    return false
  }
  const upper = new Set(high.ps.map((p) => p.id))
  const [here, there] = [on(m, low), on(m, high)]
  const zl = low.z + (low.up ?? 0.12)
  const tries: Array<{ x: number; y: number; ox: number; oy: number; qx: number; qy: number; score: number }> = []
  for (const p of low.ps) {
    for (const [x, y, ox, oy] of m.rims.get(p.id) ?? []) {
      for (const far of [4, 6, 9, 12, 16]) {
        const [qx, qy] = [x + ox * far, y + oy * far]
        if (!upper.has(f.plateauAt(qx, qy)) || f.dist[f.at(qx, qy)]! < 0.9) {
          continue
        }
        const score =
          -far -
          (high.core ? Math.hypot(qx - high.core[0], qy - high.core[1]) * 0.3 : 0) -
          (low.core ? Math.hypot(x - low.core[0], y - low.core[1]) * 0.3 : 0)
        tries.push({ x, y, ox, oy, qx, qy, score })
      }
    }
  }
  tries.sort((a, b) => b.score - a.score)
  let asked = 0
  for (const t of tries) {
    if (asked > 30) {
      break
    }
    const w = snap(m, t.x - t.ox * 0.6, t.y - t.oy * 0.6, low.z + 0.5, t.ox, t.oy, 3)
    if (!w || w.nx * t.ox + w.ny * t.oy > -0.94) {
      continue
    }
    const above = snap(m, w.x + w.nx, w.y + w.ny, low.z + 1.3, -w.nx, -w.ny, 1.5)
    if (!above || Math.hypot(above.x - w.x, above.y - w.y) > 0.15) {
      continue
    }
    const turn = Math.atan2(w.nx, -w.ny)
    const front = quad(w.x + w.nx * 0.5, w.y + w.ny * 0.5, turn, 1.3, 1)
    const c = f.at(w.x + w.nx * 0.9, w.y + w.ny * 0.9)
    if (c < 0 || (m.occ[c] ?? 0) !== 0 || m.plots.hits(front, low.z)) {
      continue
    }
    // Rock all the way: along the passage, and up to the grass.
    const [dx, dy] = [t.qx - w.x, t.qy - w.y]
    const l = Math.hypot(dx, dy)
    const out = raycast(
      part,
      new Vector3(w.x + dx * 0.02, w.y + dy * 0.02, low.z + 0.5),
      new Vector3(dx / l, dy / l, 0),
      l + 0.8,
    )
    const up = raycast(part, new Vector3(t.qx, t.qy, low.z + 0.5), new Vector3(0, 0, 1), 100)
    if (out || !up || up.normal.z < 0.9 || Math.abs(up.point.z - high.z) > 0.2) {
      continue
    }
    asked++
    const top = kiosk(m, t.qx, t.qy, turn, high, upper, there)
    if (!top) {
      continue
    }
    const foot = map.walkNode(w.x + w.nx * 0.9, w.y + w.ny * 0.9, zl)
    if (pathTo(m, foot, { dry: true, own: 0.5, from: here }) === null) {
      map.drop(foot)
      continue
    }
    pathTo(m, foot, { own: 0.5, from: here })
    const head = top()
    if (head < 0) {
      continue
    }
    m.take(front, low.z)
    const a0 = map.walkNode(t.qx, t.qy, zl)
    map.rail(
      foot,
      a0,
      [
        [0, 0, 0],
        [w.x, w.y, zl],
        [0, 0, 0],
      ],
      'path',
      0.5,
      { tunnel: true },
    )
    map.rail(
      a0,
      head,
      [
        [0, 0, 0],
        [0, 0, 0],
      ],
      'lift',
      0.6,
    )
    S.portal(k, { x: w.x, y: w.y, nx: w.nx, ny: w.ny }, low.z + 0.42, 0.46, false)
    k.at(w.x + w.nx * 0.02, w.y + w.ny * 0.02, zl, turn, 0.5).put('box', 0, 0, 0, 0.8, 0.03, 0.75, '#1a1c20')
    level.glows.push({ x: w.x + w.nx, y: w.y + w.ny, z: low.z, a: 0.8 })
    return true
  }
  return false
}

/** A small house with a lift in it, and a path from its door. Asks first; call the answer to build it, for the node inside. */
const kiosk = (
  m: Mayor,
  x: number,
  y: number,
  turn: number,
  g: Ground,
  ids: Set<number>,
  from: (r: Rail) => boolean,
) => {
  const { f, map, level } = m
  const zg = g.z + (g.up ?? 0.12)
  let lost = 0
  for (const a of [0, 1, 2, 3].map((i) => turn + (i * Math.PI) / 2)) {
    const [hx, hy] = [Math.sin(a), -Math.cos(a)]
    const house = quad(x, y, a, 1.2, 1.2)
    const n = f.at(x + hx, y + hy)
    if (
      n < 0 ||
      (m.occ[n] ?? 0) !== 0 ||
      m.plots.hits(house, g.z) ||
      house.some(([u, v]) => {
        const c = f.at(u, v)
        return c < 0 || !((m.occ[c] ?? 0) === 0) || m.lot[c]! < -0.05 || !ids.has(f.comp[c]! - 1)
      })
    ) {
      continue
    }
    const opts: PathOpts = { own: 0.3, avoid: [house], from }
    const test = map.walkNode(x + hx * 0.95, y + hy * 0.95, zg)
    const ok = pathTo(m, test, { ...opts, dry: true })
    map.drop(test)
    // No way from this side: the other side hardly ever helps.
    if (ok === null && ++lost > 1) {
      return null
    }
    if (ok === null) {
      continue
    }
    return () => {
      const end = map.walkNode(x + hx * 0.95, y + hy * 0.95, zg)
      if (pathTo(m, end, opts) === null) {
        map.drop(end)
        return -1
      }
      m.take(house, g.z)
      const head = map.walkNode(x, y, zg)
      map.rail(
        head,
        end,
        [
          [0, 0, 0],
          [0, 0, 0],
        ],
        'path',
        0.5,
      )
      const k = level.kit
      k.at(x, y, g.z + 0.1, a, 0.5)
        .put('box', 0, 0, 0, 1.2, 1.2, 0.05, '#a89e8c', BLOCKS)
        .put('house', 0, 0.06, 0.05, 1, 0.95, 0.95, '#8b5040', face(4, 2, 0.95, 0.36, 0.5))
        .put('roof', 0, 0.06, 1, 1.15, 1.1, 0.42, '#4d5966')
      k.put('box', 0, -0.43, 0.05, 0.5, 0.05, 0.62, '#2a3038').put(
        'box',
        0,
        -0.44,
        0.72,
        0.6,
        0.04,
        0.12,
        '#f3e6c4',
        lamp(1.4, 0.2),
      )
      level.glows.push({ x: x + hx, y: y + hy, z: g.z, a: 0.8 })
      return head
    }
  }
  return null
}

/** A path to a hole in the ground with a show in it, and a box office beside the gate. Answers where, for the register. */
export const boxOffice = (
  m: Mayor,
  q: { x: number; y: number; z: number; r: number },
): { poly: Array<P2>; door: P2; rail: Rail } | null => {
  const { map, level } = m
  const ways = map.rails.filter(
    (r) => !r.dead && !r.more.tunnel && !r.more.hung && Math.abs(along(r.path, 0).z - q.z) < 0.6,
  )
  if (ways.length === 0) {
    return null
  }
  const R = q.r + 0.75
  const gates = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8)
    .map((g) => {
      const [x, y] = [q.x + Math.cos(g) * R, q.y + Math.sin(g) * R]
      return { g, x, y, d: Math.min(...ways.map((r) => nearest(r.path, x, y).d)) }
    })
    .sort((a, b) => a.d - b.d)
  for (const { g, x, y, d } of gates.slice(0, 9)) {
    for (const side of [1, -1]) {
      // Its counter looks at the gate.
      const a = g + side * (1.3 / R)
      const [hx, hy] = [q.x + Math.cos(a) * (R + 0.8), q.y + Math.sin(a) * (R + 0.8)]
      const turn = Math.atan2(x - hx, -(y - hy))
      const house = quad(hx, hy, turn, 1.1, 0.9)
      const p = m.f.plateaus[m.f.plateauAt(hx, hy)]
      if (!p || Math.abs(p.z - q.z) > 0.5 || !m.claim(hx, hy, turn, 1.1, 0.9, p, 0, false)) {
        continue
      }
      const node = map.walkNode(x, y, q.z + 0.12)
      const rail = pathTo(m, node, { far: Math.min(110, d + 25), wide: 0.5, own: 0.3, avoid: [house] })
      if (rail === null || rail === true) {
        map.drop(node)
        continue
      }
      m.take(house, q.z)
      level.kit
        .at(hx, hy, q.z + 0.1, turn, 0.5)
        .put('house', 0, 0, 0, 1, 0.8, 0.8, '#8b3f4a', face(3, 1, 0.8, 0.4, 0.4))
        .put('roof', 0, 0, 0.8, 1.16, 0.96, 0.4, '#2f4b57')
        .put('box', 0, -0.42, 0.26, 0.6, 0.05, 0.3, '#2a3038')
        .put('box', 0, -0.45, 0.24, 0.7, 0.12, 0.04, '#cfc8ba')
        .put('box', 0, -0.44, 0.62, 0.7, 0.04, 0.14, '#f3e6c4', lamp(1.4, 0.2))
      return { poly: house, door: [hx + Math.sin(turn) * 0.46, hy - Math.cos(turn) * 0.46], rail }
    }
  }
  return null
}

/** Places for such a house, spread over a piece of ground. */
const perches = (m: Mayor, g: Ground) => {
  const { f } = m
  const out: Array<P2> = []
  for (const p of g.ps) {
    const step = Math.max(6, Math.ceil(Math.sqrt(p.area / 130) / f.c))
    for (let y = p.y0; y <= p.y1; y += step) {
      for (let x = p.x0; x <= p.x1; x += step) {
        // The best cell of each square, so that a narrow ring is not missed.
        let [best, at] = [0.9, -1]
        for (let j = 0; j < step; j += 2) {
          for (let i = 0; i < step; i += 2) {
            const n = x + i + f.nx * (y + j)
            if (f.comp[n] === p.id + 1 && (m.occ[n] ?? 0) === 0 && f.dist[n]! > best) {
              best = f.dist[n]!
              at = n
            }
          }
        }
        if (at >= 0) {
          out.push([f.px(at % f.nx), f.py(Math.floor(at / f.nx))])
        }
      }
    }
  }
  return out
}

/** The old way under a harbour: a lift down, a passage through the rock, and a lift up again. */
export const under = (m: Mayor, a: Ground, b: Ground): boolean => {
  const { map, part } = m
  const [pa, pb] = [perches(m, a), perches(m, b)]
  const pairs: Array<{ p: P2; q: P2; d: number }> = []
  for (const p of pa) {
    for (const q of pb) {
      const d = Math.hypot(p[0] - q[0], p[1] - q[1])
      if (d > 2.5 && d < 64) {
        pairs.push({ p, q, d })
      }
    }
  }
  pairs.sort((v, w) => v.d - w.d)
  const up = new Vector3(0, 0, 1)
  // Rock from down there up to the ground above? The same two hundred places are asked about over and over.
  const known = new Map<P2, Map<number, boolean>>()
  const solid = (p: P2, z: number, g: Ground) => {
    let mine = known.get(p)
    if (mine === undefined) {
      mine = new Map<number, boolean>()
      known.set(p, mine)
    }
    let v = mine.get(z)
    if (v === undefined) {
      mine.set(z, (v = rock(p, z, g)))
    }
    return v
  }
  const rock = ([x, y]: P2, z: number, g: Ground) => {
    const h = raycast(part, new Vector3(x, y, z), up, 120)
    return !!h && h.normal.z > 0.9 && Math.abs(h.point.z - g.z) < 0.2
  }
  const ida = new Set(a.ps.map((p) => p.id))
  const idb = new Set(b.ps.map((p) => p.id))
  let asked = 0
  const bad = new Set<P2>()
  for (let i = 0; i < pairs.length && asked < 14 && i < 400; i++) {
    const { p, q, d } = pairs[i]!
    if (bad.has(p) || bad.has(q)) {
      continue
    }
    const deep = [1.4, 3.4, 6, 10, 16]
      .map((v) => Math.min(a.z, b.z) - v)
      .find(
        (z) =>
          solid(p, z + 0.4, a) &&
          solid(q, z + 0.4, b) &&
          !raycast(part, new Vector3(p[0], p[1], z + 0.5), new Vector3((q[0] - p[0]) / d, (q[1] - p[1]) / d, 0), d),
      )
    if (deep === undefined) {
      continue
    }
    asked++
    const turn = Math.atan2(q[1] - p[1], q[0] - p[0])
    const one = kiosk(m, p[0], p[1], turn, a, ida, on(m, a))
    const two = one && kiosk(m, q[0], q[1], turn, b, idb, on(m, b))
    if (!one) {
      bad.add(p)
    } else if (!two) {
      bad.add(q)
    }
    if (!one || !two) {
      continue
    }
    const n = one()
    if (n < 0) {
      continue
    }
    const o = two()
    if (o < 0) {
      continue
    }
    const [n0, o0] = [map.walkNode(p[0], p[1], deep), map.walkNode(q[0], q[1], deep)]
    map.rail(
      n0,
      n,
      [
        [0, 0, 0],
        [0, 0, 0],
      ],
      'lift',
      0.6,
    )
    map.rail(
      n0,
      o0,
      [
        [0, 0, 0],
        [0, 0, 0],
      ],
      'path',
      0.6,
      { tunnel: true },
    )
    map.rail(
      o0,
      o,
      [
        [0, 0, 0],
        [0, 0, 0],
      ],
      'lift',
      0.6,
    )
    return true
  }
  return false
}

/** Two pieces of ground at one height, with a way across that somebody only has to pave. */
export const stroll = (m: Mayor, rails: Array<Rail>, a: Ground, b: Ground): boolean => {
  const { map } = m
  const [mine, theirs] = [on(m, a), on(m, b)]
  const others = map.rails.filter((r) => !r.dead && !r.more.tunnel && theirs(r))
  if (others.length === 0) {
    return false
  }
  // From where they are closest together; if those do not work the rest will not either.
  const tries = rails.filter(mine).flatMap((r) =>
    Array.from({ length: Math.ceil(r.path.length / 5) }, (_, i) => {
      const o = along(r.path, i * 5)
      return { r, s: i * 5, o, d: Math.min(...others.map((q) => nearest(q.path, o.x, o.y).d)) }
    }),
  )
  for (const { r, s, o } of tries
    .filter((t) => t.d < 16)
    .sort((p, q) => p.d - q.d)
    .slice(0, 6)) {
    const node = map.walkNode(o.x, o.y, o.z)
    const ok = pathTo(m, node, { dry: true, from: theirs, own: r.width })
    map.drop(node)
    if (ok !== null && pathTo(m, map.cut(r, s), { from: theirs, own: r.width }) !== null) {
      return true
    }
  }
  return false
}

/** Rails, landings and a cabin: the thing itself. */
/** `held`: how far down there is wall behind it. Below that it hangs from its own rails. */
export const lift = (m: Mayor, w: S.WallPoint, low: number, high: number, tall = high - low, held = low) => {
  const { level } = m
  S.liftRails(level.kit, w, low, high)
  level.lifts.push({ x: w.x, y: w.y, nx: w.nx, ny: w.ny, low, high })
  m.spot('landmark', w.x + w.nx * 0.4, w.y + w.ny * 0.4, held - 0.12, 0.8, high - held, 'The Z-Axis (an elevator)', {
    bracket: true,
    use: 'cliff',
    place: m.place(
      `${m.mm(tall)} mm ${held > low ? 'straight down, past the wall and out the other side' : 'of vertical wall'}`,
      'where the elevator goes. The stairs were voted down',
      w.x,
      w.y,
      low,
      1,
    ),
  })
  if (!level.sights.some((s) => s.id === 'lift')) {
    level.sights.push({
      id: 'lift',
      label: 'The Z-Axis',
      icon: 'cable-car',
      at: [w.x, w.y, (low + high) / 2],
      from: [w.nx, w.ny],
      far: Math.max(14, (high - low) * 1.5),
      lift: 0.3,
    })
  }
  level.glows.push({ x: w.x + w.nx, y: w.y + w.ny, z: low, a: 0.8 })
}

/** A path all the way round something, as two links between two nodes. Only the walk: paint it with `dress`. */
export const loopRail = (m: Mayor, loop: Array<P2>, z: number, wide: number): Array<Rail> => {
  const { map } = m
  const h = loop.length >> 1
  const [a, b] = [map.walkNode(...loop[0]!, z), map.walkNode(...loop[h]!, z)]
  const pts = (l: Array<P2>) => l.map(([x, y]): Pt => [x, y, z])
  return [
    map.rail(a, b, pts(loop.slice(0, h + 1)), 'path', wide),
    map.rail(b, a, pts([...loop.slice(h), loop[0]!]), 'path', wide),
  ]
}
/** Pave a loop and keep it clear. */
export const dress = (m: Mayor, loop: Array<P2>, z: number, wide: number, color = PLAZA) => {
  loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length]!
    m.take(
      quad(
        (p[0] + q[0]) / 2,
        (p[1] + q[1]) / 2,
        Math.atan2(q[1] - p[1], q[0] - p[0]),
        Math.hypot(q[0] - p[0], q[1] - p[1]),
        wide,
      ),
      z,
    )
  })
  m.level.plates.strip(loop, z + 0.004, wide / 2, 0.03, color, true)
}
export { landing, arrive }
