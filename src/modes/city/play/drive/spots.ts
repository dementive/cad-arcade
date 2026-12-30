/** Where things can go on the part: finding level ground for cars, parcels and lights, and laying them out along the roads. */

import type { Steps } from '../../plan/pace'
import { must } from '../../../../core/must'
import { type Kind, SPECS } from './rides'
import { Vector3 } from 'three'
import { M } from './eye'
import { Bag } from './bits'
import type { Ramp } from './rig'
import type { Drive } from './drive'

const a_ = new Vector3()

/** Whether there is a place for one of these near `p`, and where. */
export const placeOn = (game: Drive, kind: Kind, p: Vector3): { p: Vector3; h: number } | null => {
  if (kind === 'train') {
    if (!game.rail) {
      return null
    }
    const s = game.rail.nearest(p.x, p.y)
    return { p: game.rail.spot(s, new Vector3()).clone(), h: 0 }
  }
  if (kind === 'boat') {
    let best: { p: Vector3; h: number } | null = null
    const { min, max } = game.world.part
    const far = Math.hypot(max.x - min.x, max.y - min.y)
    for (let r = 0.8; r < far && !best; r += r < 12 ? 0.6 : 1.6) {
      for (let i = 0, n = Math.max(10, Math.round(r * 2.4)); i < n; i++) {
        const a = (i / n) * Math.PI * 2
        const [x, y] = [p.x + Math.cos(a) * r, p.y + Math.sin(a) * r]
        const w = game.solid.water(x, y)
        if (!Number.isFinite(w) || w < min.z - 1.5) {
          continue
        }
        // Room all round, and nothing over it.
        let ok = true
        for (let k = 0; k < 8 && ok; k++) {
          const b = (k * Math.PI) / 4
          const g = game.solid.ground(x + Math.cos(b) * 0.8, y + Math.sin(b) * 0.8, w + 0.1, 2)
          if (g?.what !== 'water') {
            ok = false
          }
        }
        if (ok && game.solid.free(a_.set(x, y, w + 0.35), 0.25, 0.03)) {
          best = { p: new Vector3(x, y, w), h: a }
          break
        }
      }
    }
    return best
  }
  if (kind === 'heli') {
    for (let r = 0.6; r < 14; r += 0.5) {
      for (let i = 0; i < 14; i++) {
        const a = i * 0.45 + r
        const [x, y] = [p.x + Math.cos(a) * r, p.y + Math.sin(a) * r]
        const g = game.solid.ground(x, y, p.z + 0.4, 3)
        if (g && g.what !== 'water' && g.nz > 0.95) {
          const z = g.z
          if (game.solid.free(a_.set(x, y, z + 0.6), 0.5, 0.03) && game.solid.free(a_.set(x, y, z + 1.6), 0.5, 0.03)) {
            return { p: new Vector3(x, y, z), h: a }
          }
        }
      }
    }
    return { p: p.clone().setZ(p.z + 1.5), h: 0 }
  }
  if (kind !== 'bike' && kind !== 'snow') {
    const l = game.lane(p)
    if (l && l.d < 70) {
      return l
    }
  }
  const r = (SPECS[kind].len * M) / 2
  // All of it on the same floor, not half of it over an edge.
  const level = (x: number, y: number, z: number) => {
    for (let k = 0; k < 8; k++) {
      const b = (k * Math.PI) / 4
      const g = game.solid.ground(x + Math.cos(b) * r * 1.2, y + Math.sin(b) * r * 1.2, z + 0.2, 1)
      if (!g || g.what === 'water' || Math.abs(g.z - z) > 0.16) {
        return false
      }
    }
    return true
  }
  for (let d = 0; d < 6; d += 0.35) {
    for (let i = 0; i < (d !== 0 ? 12 : 1); i++) {
      const a = i * 0.5236 + d
      const [x, y] = [p.x + Math.cos(a) * d, p.y + Math.sin(a) * d]
      const g = game.solid.ground(x, y, p.z + 0.2, 1.5)
      if (g && g.what !== 'water' && game.solid.free(a_.set(x, y, g.z + 0.12 + r), r, 0.03) && level(x, y, g.z)) {
        const q = new Vector3(x, y, g.z)
        return { p: q, h: game.face(q) }
      }
    }
  }
  return game.solid.ground(p.x, p.y, p.z + 0.2, 1.5) ? { p: p.clone(), h: 0 } : null
}

/** Places to bring something to, `from` to `to` away: by the road, on the water, on roofs, at stations, as it suits. */
export const findSpots = (
  game: Drive,
  kind: Kind,
  mid: Vector3,
  n: number,
  from: number,
  to: number,
  seed = Math.random() * 1e6,
): Array<Vector3> => {
  let q = (Math.floor(seed) % 2147483646) + 1
  const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647
  const out: Array<Vector3> = []
  const { sim } = game.near(mid)
  const { net, map } = sim
  const at = { x: 0, y: 0, z: 0, dx: 1, dy: 0 }
  if (kind === 'train') {
    const l = game.world.top.stations.map((s) => new Vector3(s.x, s.y, must(game.rail, 'rail').z))
    const r = must(game.rail, 'rail')
    const near = (p: Vector3) => (((r.nearest(p.x, p.y) - r.nearest(mid.x, mid.y) + r.len) % r.len) + r.len - 6) % r.len
    for (const p of l) {
      r.spot(r.nearest(p.x, p.y), p)
    }
    if (l.length === 0) {
      for (let i = 1; i <= 3; i++) {
        l.push(r.spot(r.nearest(mid.x, mid.y) + (r.len * i) / 3.2, new Vector3()).clone())
      }
    }
    l.sort((a, b) => near(a) - near(b))
    return l.slice(0, n)
  }
  // Where there are no roads, the footpaths will have to do.
  const walks = net.walks.filter((w) => !w.shut && !['crossing', 'lift', 'stairs'].includes(w.link.kind))
  const boatly = kind === 'boat' || kind === 'heli'
  let last = mid
  // No road here: then not over one either, as there may be a wall in between.
  const lane = net.nearLane(mid.x, mid.y, mid.z, (l) => !l.turn && l.ok && !net.dark(l))
  const road =
    lane.id >= 0 &&
    (must(net.lanes[lane.id], 'lane').t.at(lane.s, at), Math.hypot(at.x - mid.x, at.y - mid.y, (at.z - mid.z) * 3) < 5)
  for (let i = road || boatly ? 0 : 1200; i < 6000 && out.length < n; i++) {
    const foot = i >= 1200 && walks.length > 0
    const loose = 1 + (i % 1200) / 1500
    let p: Vector3 | null = null
    if (kind === 'boat') {
      const a = rnd() * Math.PI * 2
      const r = from + rnd() * (to - from) * loose
      const [x, y] = [last.x + Math.cos(a) * r, last.y + Math.sin(a) * r]
      const w = game.solid.water(x, y)
      if (Number.isFinite(w) && Math.abs(w - mid.z) < 1.5) {
        const g = game.solid.ground(x, y, w + 0.1, 2)
        if (g?.what === 'water' && game.solid.free(a_.set(x, y, w + 0.4), 0.3, 0.03)) {
          p = new Vector3(x, y, w)
        }
      }
    } else if (kind === 'heli' && rnd() < 0.65) {
      const b = must(map.buildings[Math.floor(rnd() * map.buildings.length)], 'building')
      let [x, y] = [0, 0]
      for (const [u, v] of b.footprint) {
        x += u / b.footprint.length
        y += v / b.footprint.length
      }
      const g = game.solid.ground(x, y, b.z + b.height + 1.5, 3)
      if (g && g.nz > 0.97 && b.height > 1) {
        const z = g.z
        if (game.solid.free(a_.set(x, y, z + 0.6), 0.45, 0.04)) {
          p = new Vector3(x, y, z)
        }
      }
    } else {
      const l = foot ? null : net.lanes[Math.floor(rnd() * net.lanes.length)]
      if (!foot && (!l || l.turn || !l.ok || net.dark(l))) {
        continue
      }
      const { t } = must(l ?? walks[Math.floor(rnd() * walks.length)], 'way')
      const o = t.at(rnd() * t.length, at)
      p = new Vector3(o.x, o.y, o.z)
    }
    if (!p) {
      continue
    }
    const d = p.distanceTo(last)
    if (d < from / loose || d > to * loose || out.some((e) => e.distanceTo(p) < 3)) {
      continue
    }
    if (foot && !boatly && !game.roadsAt(last).foot(last, p)) {
      continue
    }
    // Near, but all the way round: not for a parcel.
    if (!foot && !boatly) {
      const way = game.roadsAt(last).line(last, p)
      if (!way) {
        continue
      }
      let long = 0
      for (let k = 1; k < way.length; k++) {
        long += way[k]!.distanceTo(way[k - 1]!)
      }
      if (long > d * 3 * loose + 4) {
        continue
      }
    }
    out.push(p)
    last = p
  }
  return out
}

/** Wooden wedges where there is a run up and somewhere to come down. */
export function* layOut(game: Drive, mids: Array<Vector3>, n = 9): Steps {
  let seed = 11
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const far = mids.length > 1 ? 26 : Math.min(70, game.world.part.size.length() * 0.4)
  // All of them in one heap: two things to draw, not twenty.
  const b = new Bag()
  for (let i = 0; i < 6000 && game.ramps.length < n; i++) {
    const mid = mids[i % mids.length]!
    const a = rnd() * Math.PI * 2
    const r = 5 + Math.sqrt(rnd()) * far
    const [x, y, h] = [mid.x + Math.cos(a) * r, mid.y + Math.sin(a) * r, rnd() * Math.PI * 2]
    if (game.ramps.some((q) => Math.hypot(q.x - x, q.y - y) < 9)) {
      continue
    }
    const g = game.solid.ground(x, y, mid.z + 6, 14)
    if (!g || !['grass', 'soil', 'country', 'metal', 'paving'].includes(g.what) || g.nz < 0.98) {
      continue
    }
    yield
    const z = g.z
    const [c, s] = [Math.cos(h), Math.sin(h)]
    let ok = true
    for (let u = -2.6; u <= 4.6 && ok; u += 0.6) {
      for (const w of [-0.26, 0, 0.26]) {
        const q = game.solid.ground(x + c * u - s * w, y + s * u + c * w, z + 0.4, 3)
        if (
          !q ||
          q.what === 'water' ||
          (Math.abs(u) < 0.95 && q.what === 'street') ||
          (u < 1 && Math.abs(q.z - z) > 0.1)
        ) {
          ok = false
          break
        }
        if (
          !game.solid.free(
            a_.set(x + c * u - s * w, y + s * u + c * w, Math.max(z, q.z) + 0.3 + (u > 0 ? 0.3 : 0)),
            0.17,
            0.05,
          )
        ) {
          ok = false
          break
        }
      }
    }
    if (!ok) {
      continue
    }
    const big = i % 3 === 0
    const q: Ramp = { x, y, z, h, l: big ? 1.7 : 1.2, w: 0.95, t: big ? 0.52 : 0.33 }
    game.ramps.push(q)
    b.at(x, y, z, h)
    for (let k = 0; k < 8; k++) {
      const f = (e: number) => q.t * (0.35 * e + 0.65 * e * e)
      const [k0, k1] = [k / 8, (k + 1) / 8]
      const l = q.l / 8
      b.box(
        -q.l / 2 + (k + 0.5) * l,
        0,
        (f(k0) + f(k1)) / 2 - 0.028,
        Math.hypot(l, f(k1) - f(k0)) + 0.004,
        q.w,
        0.028,
        k % 2 !== 0 ? '#c99a63' : '#bd8c55',
        'matte',
        { r: 0.004, ry: -Math.atan2(f(k1) - f(k0), l) },
      )
    }
    for (const w of [-1, 1]) {
      b.box(q.l / 2 - 0.05, w * (q.w / 2 - 0.05), 0, 0.05, 0.05, q.t - 0.03, '#8a6242', 'matte', { r: 0.004 }).box(
        q.l * 0.15,
        w * (q.w / 2 - 0.05),
        0,
        0.05,
        0.05,
        q.t * 0.42,
        '#8a6242',
        'matte',
        { r: 0.004 },
      )
    }
    // Arrows up the middle.
    for (const e of [0.35, 0.62]) {
      const zz = q.t * (0.35 * e + 0.65 * e * e)
      b.box((e - 0.5) * q.l, 0, zz + 0.002, 0.1, 0.34, 0.012, '#ff8f3f', 'glow', {
        r: 0,
        ry: -Math.atan(((0.35 + 1.3 * e) * q.t) / q.l),
        k: 0.9,
      })
    }
  }
  yield
  if (game.ramps.length !== 0) {
    game.root.add(b.done(true, 1))
  }
}
