/** How a car swings into and out of a parking place: the gentlest path that misses whoever stands in the places around. */
import type { ParkingPlace } from '../streets/streetmap.ts'
import { clamp, overlaps, type Point, point, wrap } from './geom.ts'
import type { Cars, Moves, Vehicle } from './cars.ts'

/** What of a vehicle decides whether it fits a place. */
export type Footprint = Pick<Vehicle, 'back' | 'base' | 'kind' | 'len' | 'wid'>

const p_: Point = point()
const q_: Point = point()

/** The gentlest way that misses whoever stands in the places around. */
export const work = (sim: Cars, p: ParkingPlace, v: Footprint): Moves | null => {
  const { M } = sim
  const near = sim.net.map.parking.filter(
    (q) => q.id !== p.id && Math.hypot(q.x - p.x, q.y - p.y) < 11 * M && Math.abs(q.z - p.z) < 0.5,
  )
  const free = (m: Moves) => {
    const mid = v.len / 2 - v.back
    for (let i = 0; i <= m.n; i += 2) {
      const h = m.pts[i * 3 + 2]!
      const [x, y] = [m.pts[i * 3]! + Math.cos(h) * mid, m.pts[i * 3 + 1]! + Math.sin(h) * mid]
      for (const q of near) {
        if (
          overlaps(
            x,
            y,
            h,
            v.len / 2 + (v.kind === 'van' ? 0.02 : 0),
            v.wid / 2 + (v.kind === 'van' ? 0.015 : 0),
            q.x,
            q.y,
            q.heading,
            2.2 * M,
            0.95 * M,
          ) > 0
        ) {
          return false
        }
      }
    }
    return true
  }
  let first: Moves | null = null
  for (const [back, tight] of [
    [0.75, 1],
    [0.5, 1],
    [0.9, 0.85],
    [0.5, 0.8],
    [0.7, 0.72],
    [0.4, 0.72],
    [0.2, 0.72],
    [0, 0.72],
  ] as const) {
    const m = path(sim, p, v, back, tight)
    if (!m) {
      continue
    }
    if (free(m)) {
      return m
    }
    first ??= m
    if (!m.straight) {
      break
    }
  }
  return v.kind === 'car' || v.kind === 'bike' ? first : null
}

export const path = (sim: Cars, p: ParkingPlace, v: Footprint, back: number, tight: number): Moves | null => {
  const { M, net } = sim
  const l = net.lanes[p.lane]
  if (!l || l.turn) {
    return null
  }
  const bike = v.kind === 'bike'
  const ax = p.x - Math.cos(p.heading) * (v.len / 2 - v.back)
  const ay = p.y - Math.sin(p.heading) * (v.len / 2 - v.back)
  const near = l.t.nearest(ax, ay)
  l.t.at(near.s, p_)
  const side = (ax - p_.x) * -p_.dy + (ay - p_.y) * p_.dx
  const d = Math.abs(side)
  if (d > 9 * M) {
    return null
  }
  const phi = wrap(p.heading - Math.atan2(p_.dy, p_.dx))
  const R = (bike ? 1.6 : v.len > 5 * M ? (Math.abs(phi) < 0.5 ? 9 : 5.2) : 4.15) * M * tight
  const ds = 0.15 * M
  // x along the lane, y to its left, heading against it.
  const seg: Array<{ g: number; x: number; y: number; h: number }> = [{ g: 1, x: 0, y: side, h: phi }]
  const run = (gear: number, dist: number, turn: number) => {
    const n = Math.max(1, Math.round(Math.abs(dist) / ds))
    for (let i = 0; i < n; i++) {
      const a = seg[seg.length - 1]!
      const h = a.h + turn / n
      const m = (a.h + h) / 2
      seg.push({
        g: gear,
        x: a.x + (gear * Math.cos(m) * Math.abs(dist)) / n,
        y: a.y + (gear * Math.sin(m) * Math.abs(dist)) / n,
        h,
      })
    }
  }
  const straight = Math.abs(phi) < 0.5
  if (straight) {
    // Along the kerb: back a touch, then out in an S.
    if (!bike && back !== 0) {
      run(-1, back * M, 0)
    }
    const y = Math.abs(seg[seg.length - 1]!.y)
    const th = Math.acos(clamp(1 - y / (2 * R), -0.2, 1))
    const s = side < 0 ? 1 : -1
    run(1, R * th, s * th - phi)
    run(1, R * th, -s * th)
  } else if (Math.abs(phi) < 2.7) {
    const out = Math.sign(Math.sin(phi)) === Math.sign(side) ? -1 : 1
    const al = Math.abs(phi)
    const need = R * (1 - Math.cos(al))
    const r = need > d ? d / (1 - Math.cos(al)) : R
    if (r < 2.6 * M) {
      return null
    }
    run(out, (d - r * (1 - Math.cos(al))) / Math.max(0.3, Math.sin(al)), 0)
    run(out, r * al, -phi)
  } else {
    return null
  }
  const n = seg.length - 1
  // What is left over is spread along the way, so it ends exactly on the lane.
  const last = seg[n]!
  const end = near.s + last.x
  const front = end + v.len - v.back
  if (end - v.back < 0.05 || front > l.stopAt + 0.02) {
    return null
  }
  l.t.at(end, p_)
  l.t.at(end + v.base, q_)
  const chord = Math.atan2(q_.y - p_.y, q_.x - p_.x)
  const base = Math.atan2(p_.dy, p_.dx)
  const pts = new Float32Array((n + 1) * 3)
  const gear = new Int8Array(n + 1)
  let [low, high, free, wide] = [Infinity, -Infinity, n + 1, 0]
  seg.forEach((q, i) => {
    const k = i / n
    const y = q.y - last.y * k
    l.t.at(near.s + q.x, p_)
    pts[i * 3] = p_.x - p_.dy * y
    pts[i * 3 + 1] = p_.y + p_.dx * y
    pts[i * 3 + 2] = Math.atan2(p_.dy, p_.dx) + q.h + (wrap(chord - base) - last.h) * k
    gear[i] = q.g
    let sticks = false
    for (const f of [-v.back, (v.len - 2 * v.back) / 2, v.len - v.back]) {
      for (const w of [-v.wid / 2, v.wid / 2]) {
        const cy = y + Math.sin(q.h) * f + Math.cos(q.h) * w
        wide = Math.max(wide, -Math.sign(side) * cy)
        if (Math.abs(cy) > (l.lane.width !== 0 ? l.lane.width : 3 * M) / 2 - 0.05 * M) {
          continue
        }
        const cx = near.s + q.x + Math.cos(q.h) * f - Math.sin(q.h) * w
        low = Math.min(low, cx)
        high = Math.max(high, cx)
        sticks = true
      }
    }
    if (sticks && free > i) {
      free = i
    }
  })
  // Not over the middle of the road.
  if (low === Infinity || wide > Math.max(2.2 * M, (l.lane.width !== 0 ? l.lane.width : 3 * M) - 1.2 * M)) {
    return null
  }
  return { n, ds, pts, gear, s: front, low, high, free, straight }
}
