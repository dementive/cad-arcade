import { type Camera, Vector3 } from 'three'
import type { Ground } from './ground'
import { global, type Item, local } from './item'
import { KINDS } from './pieces'
import { reachOf, type Town } from './town'

/** Where the hand points, where a thing can stand, and which good places are near enough to click into. */

export interface Aim {
  x: number
  y: number
  z: number
  item: Item | null
  /** On the face of a wall: which way it looks, where its top is and where its foot. */ cliff: {
    nx: number
    ny: number
    top: number
    foot: number
  } | null
}
const [_o, _d] = [new Vector3(), new Vector3()]

export const aim = (town: Town, camera: Camera, nx: number, ny: number, items = true): Aim | null => {
  const { land } = town
  _o.setFromMatrixPosition(camera.matrixWorld)
  _d.set(nx, ny, 0.5).unproject(camera).sub(_o).normalize()
  const { min, max } = land
  const roof = max.z + 40
  let t = 0
  if (_o.z > roof && _d.z < 0) t = (roof - _o.z) / _d.z
  let hit: Aim | null = null
  let was = Infinity
  for (let n = 0; n < 2600 && t < 900; n++) {
    const [x, y, z] = [_o.x + _d.x * t, _o.y + _d.y * t, _o.z + _d.z * t]
    if (z < min.z - 5) break
    const inside = x > min.x - 1 && x < max.x + 1 && y > min.y - 1 && y < max.y + 1
    const h = inside ? land.over(x, y) : -Infinity
    if (z <= h) {
      // Back and forth until it is exact.
      let [a, b] = [t - was, t]
      for (let i = 0; i < 12; i++) {
        const m = (a + b) / 2
        if (_o.z + _d.z * m <= land.over(_o.x + _d.x * m, _o.y + _d.y * m)) b = m
        else a = m
      }
      const [px, py, pz] = [_o.x + _d.x * b, _o.y + _d.y * b, _o.z + _d.z * b]
      const top = land.over(px, py)
      let cliff: Aim['cliff'] = null
      if (top - pz > 0.7) {
        let [gx, gy, foot] = [0, 0, -Infinity]
        for (let i = 0; i < 24; i++) {
          const g = (i / 24) * 6.2832
          const [c, s] = [Math.cos(g), Math.sin(g)]
          const q = land.over(px + c * 0.7, py + s * 0.7)
          if (q < pz) {
            gx += c
            gy += s
            if (q > -Infinity) foot = Math.max(foot, q)
          }
        }
        const l = Math.hypot(gx, gy)
        if (l > 0.5) cliff = { nx: gx / l, ny: gy / l, top, foot }
      }
      hit = { x: px, y: py, z: cliff ? pz : top, item: null, cliff }
      break
    }
    was = h > -Infinity ? Math.max(0.08, Math.min(3, (z - h) * 0.5)) : Math.max(0.16, Math.min(3, inside ? 0.2 : 1))
    if (inside && !(h > -Infinity)) was = 0.2
    t += was
  }
  if (!items) return hit
  // Buildings: the box each stands in, and the slope of its roof.
  const far = hit ? _o.distanceTo(new Vector3(hit.x, hit.y, hit.z)) : 900
  let best: Item | null = null
  let near = far + 0.2
  for (const i of town.items.values()) {
    const r = reachOf(i) + 1
    const [cx, cy, cz] = [i.x - _o.x, i.y - _o.y, i.z + 1 - _o.z]
    const along = cx * _d.x + cy * _d.y + cz * _d.z
    if (along < 0 || cx * cx + cy * cy + cz * cz - along * along > (r + 3) ** 2) continue
    const k = KINDS[i.kind]!
    // The line of sight as the house sees it: only where it runs over the floor plan is there anything to look for.
    const c = Math.cos(i.turn),
      e = Math.sin(i.turn)
    const ox = -cx * c - cy * e,
      oy = cx * e - cy * c
    const dx = _d.x * c + _d.y * e,
      dy = -_d.x * e + _d.y * c
    let from = Math.max(0.1, along - r - 4),
      to = Math.min(near, along + r + 4)
    if (Math.abs(dx) > 1e-6) {
      const p = (-i.l / 2 - ox) / dx,
        q = (i.l / 2 - ox) / dx
      from = Math.max(from, Math.min(p, q))
      to = Math.min(to, Math.max(p, q))
    } else if (Math.abs(ox) > i.l / 2) continue
    if (Math.abs(dy) > 1e-6) {
      const p = (-i.d / 2 - oy) / dy,
        q = (i.d / 2 - oy) / dy
      from = Math.max(from, Math.min(p, q))
      to = Math.min(to, Math.max(p, q))
    } else if (Math.abs(oy) > i.d / 2) continue
    for (let s = from; s < to; s += 0.09) {
      const z = _o.z + _d.z * s
      if (z < i.z - 0.4) {
        if (_d.z < 0) break
        continue
      }
      const top = k.thin ? i.z + 0.3 : town.topOf(i, _o.x + _d.x * s, _o.y + _d.y * s)
      if (z < top) {
        near = s
        best = i
        break
      }
    }
  }
  if (best) return { x: _o.x + _d.x * near, y: _o.y + _d.y * near, z: _o.z + _d.z * near, item: best, cliff: null }
  return hit
}

export interface Seat {
  z: number
  ok: boolean
  why: string
  wet: number
  hang: number
  slope: number
  /** Who stands there already. */ by?: Item
}
/** How it would stand there: on what height, and whether it can. */
const SOIL = new Set(['field', 'terrace', 'orchard', 'garden'])
export const settle = (town: Town, i: Item, loose: boolean, at?: Aim | null): Seat => {
  const { land } = town
  const k = KINDS[i.kind]!
  const seat: Seat = { z: i.z, ok: true, why: '', wet: 0, hang: 0, slope: 0 }
  const no = (why: string) => {
    seat.ok = false
    if (!seat.why) seat.why = why
  }
  const g: Array<number> = []
  let [wet, level, off] = [0, -Infinity, 0]
  // What is all earth and green cannot have a brook run through it.
  const soil = SOIL.has(i.kind)
  const n = soil ? 9 : 5
  for (let a = 0; a < n; a++)
    for (let b = 0; b < n; b++) {
      const [u, v] = [((a + 0.5) / n - 0.5) * i.l * 0.96, ((b + 0.5) / n - 0.5) * i.d * 0.96]
      const [x, y] = global(i, u, v)
      const [h, w] = [land.at(x, y), land.water(x, y)]
      if (w === w) {
        wet++
        level = Math.max(level, w)
      } else if (h > -Infinity) g.push(h)
      else off++
    }
  const all = n * n
  seat.wet = wet / all
  g.sort((a, b) => b - a)
  if (k.on === 'cliff') {
    if (!at?.cliff) {
      no('Wants a bare wall')
      if (g.length) seat.z = g[Math.floor(g.length / 2)]!
      return seat
    }
    seat.z = Math.min(at.cliff.top - 0.9, Math.max(at.z, at.cliff.foot + 1.9)) - 0.4
    if (at.cliff.top - at.cliff.foot < 2.9) no('Wants a higher wall')
    // Rock behind all of it, and air before it.
    for (const u of [-0.46, 0, 0.46]) {
      const [bx, by] = global(i, u * i.l, i.d / 2 + 0.4)
      const [fx, fy] = global(i, u * i.l, 0)
      if (!(land.over(bx, by) > seat.z + 0.3) || land.over(fx, fy) > seat.z - 0.5) no('The wall bends here')
    }
    clash(town, i, seat, loose, no)
    return seat
  }
  if (k.on === 'hole') {
    const q = land.spots.find((b) => b.kind === 'hole' && Math.hypot(b.x - i.x, b.y - i.y) < 0.05)
    if (q) {
      seat.z = land.at(q.x + q.r + 0.35, q.y)
      if (!(Math.abs(seat.z - q.z) < 1)) seat.z = q.z + 0.08
      seat.z += 0.03
      clash(town, i, seat, loose, no)
      return seat
    }
  }
  let base = -Infinity
  for (const h of g) {
    const held = g.filter((q) => q <= h + 0.02 && q > h - 1.05).length
    if (held + (level > h - 1.4 && level < h + 0.3 ? wet : 0) >= all * 0.34) {
      base = h
      break
    }
  }
  if (base > -Infinity) {
    const same = g.filter((q) => Math.abs(q - base) < 1.05)
    seat.slope = same.length ? same[0]! - same[same.length - 1]! : 0
    // On a slope a little into it: the back in the hill, the door on the ground.
    base = Math.max(base - seat.slope * 0.35, same[Math.floor(same.length / 2)]!)
    if (wet > 2 && level > -Infinity) base = Math.max(base, level + 0.22)
    if (g.filter((q) => q > base + 1.5).length > all * 0.08) no('Too steep')
    else if (g.filter((q) => q > base + 0.7).length > all * 0.24) no('Too steep')
  } else if (wet > all * 0.4 && level > -Infinity) base = level + 0.3
  else {
    no(off > all * 0.5 ? 'Nothing below' : 'Too steep')
    base = g.length ? g[Math.floor(g.length / 2)]! : (at?.z ?? i.z)
  }
  seat.z = base + 0.03
  seat.hang = (g.filter((q) => q < base - 1.35).length + off) / all
  // Out on the water only next to something one can walk on.
  if (
    wet > all * 0.8 &&
    k.on !== 'shore' &&
    !town.near(i.x, i.y, reachOf(i) * 0.6 + 0.5, i.id).length &&
    !town
      .waysNear(i.x, i.y, reachOf(i))
      .some((w) => town.course(w.id)?.steps.some((s) => Math.hypot(s.x - i.x, s.y - i.y) < reachOf(i) + 0.8))
  )
    no('Too far out')
  if (k.on === 'shore' && (wet < 2 || wet > all * 0.92)) no('Wants the water’s edge')
  if (k.on === 'flat' && (seat.slope > 0.8 || seat.hang > 0.1)) no('Wants level ground')
  if (k.on !== 'shore' && k.thin && wet > all * 0.3) no('Too wet')
  if (soil && wet) no('Too wet')
  clash(town, i, seat, loose, no)
  return seat
}
const clash = (town: Town, i: Item, seat: Seat, loose: boolean, no: (why: string) => void) => {
  const k = KINDS[i.kind]!
  for (const o of town.near(i.x, i.y, reachOf(i), i.id)) {
    const q = KINDS[o.kind]!
    const up = (j: Item, kk = KINDS[j.kind]!) => (kk.top ? kk.top(j, 0, 0) : j.h * 0.98 + j.d * 0.4)
    if (seat.z > o.z + Math.max(0.6, up(o)) || o.z > seat.z + Math.max(0.6, up(i))) continue
    let hits = 0
    const n = 6
    const [small, big] = i.l * i.d < o.l * o.d ? [i, o] : [o, i]
    const round = KINDS[big.kind]!.round
    const m = KINDS[small.kind]!.round
    for (let a = 0; a < n; a++)
      for (let b = 0; b < n; b++) {
        const [cu, cv] = [(a + 0.5) / n - 0.5, (b + 0.5) / n - 0.5]
        if (m && Math.hypot(cu, cv) > 0.5) continue
        const [x, y] = global(small, cu * small.l, cv * small.d)
        const [u, v] = local(big, x, y)
        if (round ? Math.hypot(u, v) < big.l / 2 : Math.abs(u) < big.l / 2 && Math.abs(v) < big.d / 2) hits++
      }
    if (hits > (k.thin || q.thin || k.round || q.round ? 2 : loose ? 16 : 5)) {
      no('Something is in the way')
      seat.by = o
      return
    }
  }
  // Terraces are walls, one above the other: no path gets through those.
  if (i.kind === 'terrace')
    for (const w of town.waysNear(i.x, i.y, reachOf(i)))
      if (
        town.course(w.id)?.steps.some((s) => {
          const [u, v] = local(i, s.x, s.y)
          return Math.abs(u) < i.l / 2 - 0.15 && Math.abs(v) < i.d / 2 - 0.15
        })
      ) {
        no('A path runs here')
        return
      }
}

/** The nearest bare wall, up or down from a place: as if one had pointed at it. */
export const wallNear = (land: Ground, x: number, y: number, far = 11): Aim | null => {
  const z = land.over(x, y)
  let best: Aim | null = null
  let near = far
  for (let k = 0; k < 28; k++) {
    const [c, s] = [Math.cos((k / 28) * 6.2832), Math.sin((k / 28) * 6.2832)]
    let was = z
    for (let d = 0.2; d < near; d += 0.2) {
      const h = land.over(x + c * d, y + s * d)
      if (Math.abs(h - was) > 2.9 || (was > -Infinity && !(h > -Infinity))) {
        const [top, foot] = [Math.max(h, was), Math.min(h, was) > -Infinity ? Math.min(h, was) : land.min.z]
        if (top - foot < 2.9) break
        // Which way it looks: away from everything high.
        const [px, py] = [x + c * (d - 0.1), y + s * (d - 0.1)]
        let [gx, gy] = [0, 0]
        for (let e = 0; e < 24; e++) {
          const g = (e / 24) * 6.2832
          if (!(land.over(px + Math.cos(g) * 0.7, py + Math.sin(g) * 0.7) > top - 1.5)) {
            gx += Math.cos(g)
            gy += Math.sin(g)
          }
        }
        const l = Math.hypot(gx, gy)
        if (l > 0.5) {
          near = d
          best = {
            x: px,
            y: py,
            z: h > was ? foot + 2.4 : top - 1.7,
            item: null,
            cliff: { nx: gx / l, ny: gy / l, top, foot },
          }
        }
        break
      }
      was = h
    }
  }
  return best
}
/** On a wall, in the way that one hangs there. */
export const hung = (i: Item, at: Aim): Item =>
  at.cliff
    ? {
        ...i,
        turn: Math.atan2(at.cliff.ny, at.cliff.nx) + Math.PI / 2,
        x: at.x + (at.cliff.nx * i.d) / 2,
        y: at.y + (at.cliff.ny * i.d) / 2,
      }
    : i

const RINGS = [0.4, 0.8, 1.25, 1.75, 2.35, 3, 3.8, 4.7]
/** It does not fit like this: turned a little, then a step to the side, the nearest that will do. `was`: where it stepped the last time; it stays there while it can. */
export const sidestep = (
  town: Town,
  i: Item,
  loose: boolean,
  hit: Aim,
  free: boolean,
  was: { x: number; y: number; t: number } | null,
): { x: number; y: number; t: number; seat: Seat } | null => {
  const k = KINDS[i.kind]!
  const { land } = town
  const test = (x: number, y: number, t: number) => {
    const seat = settle(town, { ...i, x: i.x + x, y: i.y + y, turn: i.turn + t }, loose, hit)
    return seat.ok ? { x, y, t, seat } : null
  }
  if (was) {
    const e = test(was.x, was.y, was.t)
    if (e && Math.hypot(was.x, was.y) < 1.4) return e
  }
  if (free && !k.round)
    for (const t of [Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
      const e = test(0, 0, t)
      if (e) return e
    }
  const wet = land.water(i.x, i.y) === land.water(i.x, i.y)
  // At the water, or in it: to the shore, with its front to it.
  if (k.on === 'shore' || wet) {
    let best: ReturnType<typeof test> = null
    for (let r = 0.5; r < (k.on === 'shore' ? 9 : 7) && !best; r += 0.7)
      for (let q = 0; q < 18; q++) {
        const [x, y] = [Math.cos(q * 0.349) * r, Math.sin(q * 0.349) * r]
        const d = land.of(land.shore, i.x + x, i.y + y)
        if (d <= 0 || d > 1.2 || !(land.at(i.x + x, i.y + y) > -Infinity)) continue
        const e2 = 0.7
        const [gx, gy] = [
          land.of(land.shore, i.x + x + e2, i.y + y) - land.of(land.shore, i.x + x - e2, i.y + y),
          land.of(land.shore, i.x + x, i.y + y + e2) - land.of(land.shore, i.x + x, i.y + y - e2),
        ]
        const e = test(x, y, free && Math.hypot(gx, gy) > 0.3 ? Math.atan2(-gy, -gx) + Math.PI / 2 - i.turn : 0)
        if (e) {
          best = e
          break
        }
      }
    if (best) return best
  }
  const most = 2.6 + reachOf(i)
  for (const r of RINGS)
    if (r < most)
      for (let q = 0; q < (r > 2 ? 18 : 12); q++) {
        const a = q * (r > 2 ? 0.349 : 0.5236) + r
        const e =
          test(Math.cos(a) * r, Math.sin(a) * r, 0) ??
          (free && !k.round && r < 2 ? test(Math.cos(a) * r, Math.sin(a) * r, Math.PI / 2) : null)
        if (e) return e
      }
  return null
}

export interface Snap {
  x: number
  y: number
  turn: number
  /** Changes whenever it has clicked into something else. */ key: string
  lines: Array<[[number, number], [number, number]]>
}
const quarter = Math.PI / 2
const near4 = (a: number, to: number) => {
  const d = (a - to) / quarter
  return to + (d - Math.round(d)) * quarter
}

/** Pulls gently: along an edge, along a wall, onto the line of a neighbor, beside a path. `turnToo`: nobody has said how it should be turned. */
export const snap = (town: Town, i: Item, turnToo: boolean, hold: 'mid' | 'end' = 'mid'): Snap => {
  const { land } = town
  const out: Snap = { x: i.x, y: i.y, turn: i.turn, key: '', lines: [] }
  const k = KINDS[i.kind]!
  if (k.on === 'cliff') return out
  const r = Math.max(i.l, i.d) / 2
  // ---- which way
  let best = { cost: 1, turn: i.turn, key: '' }
  const offer = (turn: number, cost: number, key: string, face = false) => {
    let t = near4(turn, i.turn)
    // Its front to the path.
    if (face && turnToo) t = turn
    const d = Math.abs(t - i.turn)
    if (!turnToo && d > 0.24) return
    const c = cost + (turnToo ? 0 : d)
    if (c < best.cost) best = { cost: c, turn: t, key }
  }
  const around = town.near(i.x, i.y, r + 2.6, i.id).filter((o) => !KINDS[o.kind]!.round)
  for (const o of around) {
    const [u, v] = local(o, i.x, i.y)
    const gap = Math.max(Math.abs(u) - o.l / 2, Math.abs(v) - o.d / 2, 0) - Math.min(i.l, i.d) / 2
    if (gap < 1.6) offer(o.turn, Math.max(0, gap) * 0.32, `n${o.id}`)
  }
  let road: { x: number; y: number; a: number; d: number; w: number } | null = null
  for (const w of town.waysNear(i.x, i.y, r + 2.4)) {
    if (w.kind === 'stream') continue
    const c = town.course(w.id)
    if (!c) continue
    for (let s = 1; s + 1 < c.steps.length; s++) {
      const p = c.steps[s]!
      const d = Math.hypot(p.x - i.x, p.y - i.y)
      if (d < r + 2 && (!road || d < road.d) && Math.abs(c.walk[s]! - land.at(i.x, i.y)) < 1.4) {
        const [a, b] = [c.steps[Math.max(0, s - 3)]!, c.steps[Math.min(c.steps.length - 1, s + 3)]!]
        road = { x: p.x, y: p.y, a: Math.atan2(b.y - a.y, b.x - a.x), d, w: w.w }
      }
    }
  }
  if (road) {
    const face = Math.atan2(road.y - i.y, road.x - i.x) + quarter
    const t = Math.cos(road.a - face) > 0 ? road.a : road.a + Math.PI
    offer(t, Math.max(0, road.d - i.d / 2 - road.w / 2 - 0.5) * 0.24, 'p', true)
  }
  const slope = (a: Float32Array, x: number, y: number): [number, number] => {
    const e = 0.6
    return [land.of(a, x + e, y) - land.of(a, x - e, y), land.of(a, x, y + e) - land.of(a, x, y - e)]
  }
  for (const [a, id] of [
    [land.brink, 'b'],
    [land.wall, 'w'],
    [land.shore, 's'],
  ] as const) {
    const d = land.of(a, i.x, i.y)
    if (d > Math.min(i.d, i.l) / 2 + 1.3 || d < 0.3) continue
    const [gx, gy] = slope(a, i.x, i.y)
    const l = Math.hypot(gx, gy)
    // Outward is where it gets less.
    // But not with its face to a wall.
    if (l > 0.7)
      offer(
        Math.atan2(-gy / l, -gx / l) + (id === 'w' ? -quarter : quarter),
        0.1 + Math.max(0, d - i.d / 2) * 0.35,
        id,
        true,
      )
  }
  // On a slope along the hill, with the front downhill. Terraces want nothing else.
  if (turnToo && !k.round) {
    const e = Math.min(1.4, i.d / 2)
    const [a, b, c, d] = [land.at(i.x + e, i.y), land.at(i.x - e, i.y), land.at(i.x, i.y + e), land.at(i.x, i.y - e)]
    const [gx, gy] = [(a - b) / (2 * e), (c - d) / (2 * e)]
    const l = Math.hypot(gx, gy)
    if (l > 0.14 && l < 3) offer(Math.atan2(-gy, -gx) + quarter, i.kind === 'terrace' ? 0.02 : 0.42, 'h', true)
  }
  out.turn = best.turn
  out.key = best.key
  // ---- how far, in its own axes
  const [c, s] = [Math.cos(out.turn), Math.sin(out.turn)]
  const pull = { x: { by: 0, cost: 0.42, key: '' }, y: { by: 0, cost: 0.42, key: '' } }
  const want = (axis: 'x' | 'y', by: number, bias: number, key: string) => {
    const cost = Math.abs(by) + bias
    if (cost < pull[axis].cost) pull[axis] = { by, cost, key }
  }
  for (const o of around) {
    const t = o.turn - out.turn
    const sq = Math.abs(Math.sin(2 * t))
    if (sq > 0.07) continue
    const flip = Math.abs(Math.sin(t)) > 0.7
    const [ow, oh] = flip ? [o.d / 2, o.l / 2] : [o.l / 2, o.d / 2]
    const [dx, dy] = [(o.x - i.x) * c + (o.y - i.y) * s, (o.y - i.y) * c - (o.x - i.x) * s]
    const [hw, hh] = [i.l / 2, i.d / 2]
    const [gx, gy] = [Math.abs(dx) - ow - hw, Math.abs(dy) - oh - hh]
    if (Math.abs(o.z - land.over(i.x, i.y)) > 4) continue
    if (gy < 0.3 && hold === 'mid') want('x', Math.sign(dx) * (gx + 0.05), 0, `x${o.id}`)
    if (gx < 0.3) want('y', Math.sign(dy) * (gy + 0.05), 0, `y${o.id}`)
    if (gx < 1.6)
      for (const [e, p] of [
        [dy - oh + hh, 'f'],
        [dy + oh - hh, 'g'],
        [dy, 'm'],
      ] as const)
        want('y', e, p === 'm' ? 0.14 : 0.08, `${p}${o.id}`)
    if (gy < 1.6 && hold === 'mid')
      for (const [e, p] of [
        [dx - ow + hw, 'h'],
        [dx + ow - hw, 'i'],
        [dx, 'n'],
      ] as const)
        want('x', e, p === 'n' ? 0.14 : 0.08, `${p}${o.id}`)
  }
  if (road) {
    const [dx, dy] = [(road.x - i.x) * c + (road.y - i.y) * s, (road.y - i.y) * c - (road.x - i.x) * s]
    const along = Math.abs(Math.sin(road.a - out.turn))
    if (along < 0.2) want('y', Math.sign(dy) * (Math.abs(dy) - road.w / 2 - i.d / 2 - 0.32), 0.05, 'pp')
    else if (along > 0.98 && hold === 'mid')
      want('x', Math.sign(dx) * (Math.abs(dx) - road.w / 2 - i.l / 2 - 0.32), 0.05, 'pq')
  }
  for (const [side, ax] of [
    [0, 'y'],
    [1, 'x'],
    [2, 'y'],
    [3, 'x'],
  ] as const) {
    if (hold === 'end' && ax === 'x') continue
    const [nx, ny] = side === 0 ? [s, -c] : side === 1 ? [c, s] : side === 2 ? [-s, c] : [-c, -s]
    const half = ax === 'x' ? i.l / 2 : i.d / 2
    const z = land.over(i.x, i.y)
    // From inside out: where does it break off, or go up?
    for (let q = half - 0.55; q < half + 0.65; q += 0.06) {
      const h = land.over(i.x + nx * q, i.y + ny * q)
      if (h < z - 1 || h > z + 1 || land.water(i.x + nx * q, i.y + ny * q) === land.water(i.x + nx * q, i.y + ny * q)) {
        if (q > half - 0.5) {
          const by = q - half - (h > z + 1 ? -0.02 : 0.1)
          want(ax, side === 0 || side === 3 ? -by : by, 0.03, `e${side}`)
        }
        break
      }
    }
  }
  out.x += pull.x.by * c - pull.y.by * s
  out.y += pull.x.by * s + pull.y.by * c
  out.key += pull.x.key + pull.y.key
  // A short stroke of chalk along whatever it has found.
  const mark = (axis: 'x' | 'y') => {
    const p = pull[axis]
    if (!p.key) return
    const o = p.key.match(/^[xyfghimn](\d+)$/) ? town.items.get(+p.key.slice(1)) : null
    const [cx, cy] = [out.x, out.y]
    const span = Math.max(i.l, i.d) / 2 + 0.9
    if (axis === 'y') {
      const e =
        (p.by >= 0 ? 1 : -1) *
        (p.key[0] === 'm' ? 0 : 1) *
        (p.key[0] === 'f' ? -1 : p.key[0] === 'g' ? 1 : 1) *
        (i.d / 2)
      const ref = o ? local({ ...i, x: cx, y: cy, turn: out.turn }, o.x, o.y)[0] : 0
      const [a, b] = [Math.min(-span, ref - 1), Math.max(span, ref + 1)]
      const e2 = p.key[0] === 'f' ? -i.d / 2 : p.key[0] === 'g' ? i.d / 2 : e
      out.lines.push([
        [cx + a * c - e2 * s, cy + a * s + e2 * c],
        [cx + b * c - e2 * s, cy + b * s + e2 * c],
      ])
    } else {
      const e2 =
        p.key[0] === 'n'
          ? 0
          : p.key[0] === 'h'
            ? -i.l / 2
            : p.key[0] === 'i'
              ? i.l / 2
              : (p.by >= 0 ? 1 : -1) * (i.l / 2)
      const ref = o ? local({ ...i, x: cx, y: cy, turn: out.turn }, o.x, o.y)[1] : 0
      const [a, b] = [Math.min(-span, ref - 1), Math.max(span, ref + 1)]
      out.lines.push([
        [cx + e2 * c - a * s, cy + e2 * s + a * c],
        [cx + e2 * c - b * s, cy + e2 * s + b * c],
      ])
    }
  }
  mark('x')
  mark('y')
  return out
}
export type { Ground }
