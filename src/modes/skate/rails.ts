// Finds what can be skated on the part itself: grindable edges, lips and the round holes and pegs.

import { must, or } from '../../core/must'
import { surfaceCreases } from '@toolpath/viewer'
import { Vector3 } from 'three'
import type { Part } from '../../core/part'
import type { Field } from './field'
import type { Park, Rail } from './park'

export interface Bore {
  center: Vector3
  radius: number
  /** The face it was found on, by place in `part.model.regions`. */
  face?: number
}

export const railOf = (points: Array<Vector3>): Rail => {
  const at = [0]
  for (let i = 1; i < points.length; i++) {
    at.push(at[i - 1]! + points[i]!.distanceTo(points[i - 1]!))
  }
  return { id: 0, points, at, length: at[at.length - 1]!, closed: false, z: points[0]!.z, name: '' }
}

const known = new WeakMap<Part, ReturnType<typeof surfaceCreases>>()
export const creasesOf = (part: Part) => {
  if (!known.has(part)) {
    known.set(part, surfaceCreases(part.geometry, part.model))
  }
  return must(known.get(part))
}

export const findRails = (part: Part, k: number, field: Field): Array<Rail> => {
  const creases = creasesOf(part)
  const nodes = new Map<string, { p: Vector3; next: Array<{ key: string; seg: number }> }>()
  const probe = new Vector3()
  const node = (o: number) => {
    const p = new Vector3().fromArray(creases.positions, o)
    const key = `${Math.round(p.x * 200)},${Math.round(p.y * 200)},${Math.round(p.z * 200)}`
    let n = nodes.get(key)
    if (!n) {
      nodes.set(key, (n = { p: p.multiplyScalar(k), next: [] }))
    }
    return { key, n }
  }
  const usable = (p: Vector3) => {
    if (Math.abs(field.at(p)) > 0.75) {
      return false
    }
    return field.xyz(p.x, p.y, p.z + 3) > 1.4
  }
  const segments: Array<[string, string]> = []
  for (let i = 0; i < creases.count; i++) {
    if ((creases.concave[i] ?? 0) !== 0 || creases.angles[i]! < 35) {
      continue
    }
    const a = node(i * 6)
    const b = node(i * 6 + 3)
    if (a.key === b.key) {
      continue
    }
    const d = b.n.p.clone().sub(a.n.p)
    if (Math.abs(d.z) > d.length() * 0.35) {
      continue
    }
    if (!usable(a.n.p) || !usable(b.n.p) || !usable(probe.addVectors(a.n.p, b.n.p).multiplyScalar(0.5))) {
      continue
    }
    a.n.next.push({ key: b.key, seg: segments.length })
    b.n.next.push({ key: a.key, seg: segments.length })
    segments.push([a.key, b.key])
  }
  const used = new Set<number>()
  const rails: Array<Rail> = []
  const walk = (start: string, second: { key: string; seg: number }) => {
    const chain = [start, second.key]
    used.add(second.seg)
    for (;;) {
      const last = must(nodes.get(chain[chain.length - 1]!))
      const dir = last.p
        .clone()
        .sub(must(nodes.get(chain[chain.length - 2]!)).p)
        .normalize()
      let best: { key: string; seg: number } | null = null
      let straight = 0.55
      for (const n of last.next) {
        if (used.has(n.seg)) {
          continue
        }
        const d = must(nodes.get(n.key)).p.clone().sub(last.p).normalize().dot(dir)
        if (d > straight) {
          straight = d
          best = n
        }
      }
      if (!best) {
        return chain
      }
      used.add(best.seg)
      chain.push(best.key)
      if (best.key === start) {
        return chain
      }
    }
  }
  segments.forEach(([a, b], seg) => {
    if (used.has(seg)) {
      return
    }
    let chain = walk(a, { key: b, seg })
    if (chain[0] !== chain[chain.length - 1]) {
      const back = must(nodes.get(a)).next.find((n) => {
        if (used.has(n.seg)) {
          return false
        }
        const p = must(nodes.get(a)).p
        return (
          must(nodes.get(n.key))
            .p.clone()
            .sub(p)
            .normalize()
            .dot(
              p
                .clone()
                .sub(must(nodes.get(b)).p)
                .normalize(),
            ) > 0.55
        )
      })
      if (back) {
        chain = [...walk(a, back).reverse(), ...chain.slice(1)]
      }
    }
    const points = chain.map((key) => must(nodes.get(key)).p)
    const at = [0]
    for (let i = 1; i < points.length; i++) {
      at.push(at[i - 1]! + points[i]!.distanceTo(points[i - 1]!))
    }
    const length = at[at.length - 1]!
    const closed = chain[0] === chain[chain.length - 1]
    // Screw holes are no fun to grind.
    if (length < (closed ? 26 : 7.5)) {
      return
    }
    rails.push({
      id: rails.length,
      points,
      at,
      length,
      closed,
      z: points.reduce((t, p) => t + p.z, 0) / points.length,
      name: '',
    })
  })
  return rails
}

/**
 * Lips the drawing has no edge for, because it rounds them or the concrete made them: traced round the top of every
 * level, just under it, wherever a wall you can ride goes down from there.
 */
export const findLips = (field: Field, heights: Float32Array, rails: Array<Rail>, low: number): Array<Rail> => {
  const { nx, ny, cell, origin } = field
  // The levels there are, by how much of the plan is on them.
  const bins = new Map<number, number>()
  for (const h of heights) {
    if (h > low + 2) {
      bins.set(Math.round(h * 2), (bins.get(Math.round(h * 2)) ?? 0) + 1)
    }
  }
  const levels = [...bins]
    .filter(([b, n]) => n > 40 && n >= (bins.get(b - 1) ?? 0) && n > (bins.get(b + 1) ?? 0))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
  const taken = (p: Vector3) =>
    rails.some((r) => {
      if (Math.abs(r.z - p.z) > 8) {
        return false
      }
      for (let i = 1; i < r.points.length; i++) {
        const a = r.points[i - 1]!
        const b = r.points[i]!
        const [dx, dy] = [b.x - a.x, b.y - a.y]
        const t = Math.min(
          1,
          Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy !== 0 ? dx * dx + dy * dy : 1)),
        )
        if (Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y) < 1.8 && Math.abs(a.z + (b.z - a.z) * t - p.z) < 1.5) {
          return true
        }
      }
      return false
    })
  const found: Array<Rail> = []
  const n = new Vector3()
  for (const [bin] of levels) {
    let [sum, count] = [0, 0]
    for (const h of heights) {
      if (Math.round(h * 2) === bin) {
        sum += h
        count++
      }
    }
    const top = sum / count
    const z = top - 0.3
    // Where the skin crosses each side of each grid square, joined up square by square.
    const links = new Map<number, Array<number>>()
    const at = new Map<number, Vector3>()
    const join = (a: number, b: number) => {
      ;(links.get(a) ?? must(links.set(a, []).get(a))).push(b)
      ;(links.get(b) ?? must(links.set(b, []).get(b))).push(a)
    }
    const slice = new Float32Array(nx * ny)
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        slice[x + nx * y] = field.xyz(origin.x + x * cell, origin.y + y * cell, z)
      }
    }
    for (let y = 1; y < ny - 2; y++) {
      for (let x = 1; x < nx - 2; x++) {
        const i = x + nx * y
        const inside = [slice[i]! <= 0, slice[i + 1]! <= 0, slice[i + nx + 1]! <= 0, slice[i + nx]! <= 0]
        const cuts: Array<number> = []
        for (const [s, [p, q, key]] of (
          [
            [i, i + 1, i * 2],
            [i + 1, i + nx + 1, (i + 1) * 2 + 1],
            [i + nx, i + nx + 1, (i + nx) * 2],
            [i, i + nx, i * 2 + 1],
          ] as const
        ).entries()) {
          const [a = 0, b = 0] = [
            [0, 1],
            [1, 2],
            [3, 2],
            [0, 3],
          ][s]!
          if (inside[a] === inside[b]) {
            continue
          }
          if (!at.has(key)) {
            const t = slice[p]! / (slice[p]! - slice[q]!)
            at.set(
              key,
              new Vector3(
                origin.x + ((p % nx) + (key % 2 !== 0 ? 0 : t)) * cell,
                origin.y + (((p / nx) | 0) + (key % 2 !== 0 ? t : 0)) * cell,
                top,
              ),
            )
          }
          cuts.push(key)
        }
        if (cuts.length === 2) {
          join(cuts[0]!, cuts[1]!)
        }
      }
    }
    const good = new Set<number>()
    for (const [key, p] of at) {
      field.normal(n.set(p.x, p.y, z), n).setZ(0)
      if (n.lengthSq() < 0.3) {
        continue
      }
      n.normalize()
      // A deck behind, air above, a wall below, and floor within reach at the bottom of it.
      if (Math.abs(field.xyz(p.x - n.x * 1.6, p.y - n.y * 1.6, top)) > 0.45 || field.xyz(p.x, p.y, top + 3) < 1.4) {
        continue
      }
      if (field.xyz(p.x + n.x * 0.5, p.y + n.y * 0.5, top - 2) < 0.1) {
        continue
      }
      let drop = 0
      while (drop < 15 && field.xyz(p.x + n.x * 2.4, p.y + n.y * 2.4, top - drop) > 0.1) {
        drop += 0.5
      }
      if (drop < 1.5 || drop >= 15 || taken(p)) {
        continue
      }
      good.add(key)
    }
    const seen = new Set<number>()
    const follow = (key: number) => {
      const chain: Array<number> = []
      for (
        let k: number | undefined = key;
        k !== undefined;
        k = must(links.get(k)).find((o) => good.has(o) && !seen.has(o))
      ) {
        seen.add(k)
        chain.push(k)
      }
      return chain
    }
    for (const key of good) {
      if (seen.has(key)) {
        continue
      }
      const chain = follow(key)
      const back = must(links.get(key)).find((o) => good.has(o) && !seen.has(o))
      const all = back === undefined ? chain : [...follow(back).reverse(), ...chain]
      const closed = all.length > 12 && must(links.get(all[0]!)).includes(all[all.length - 1]!)
      let points = all.map((k) => must(at.get(k)).clone())
      if (closed) {
        points.push(points[0]!.clone())
      }
      // The grid's steps, ironed out.
      for (let pass = 0; pass < 6; pass++) {
        const last = points.length - 1
        points = points.map((p, i) => {
          if (!closed && (i === 0 || i === last)) {
            return p
          }
          const a = points[i === 0 ? last - 1 : i - 1]!
          const b = points[i === last ? 1 : i + 1]!
          return p.clone().multiplyScalar(0.5).addScaledVector(a, 0.25).addScaledVector(b, 0.25)
        })
      }
      points = simple(points, 0.12)
      const steps = [0]
      for (let i = 1; i < points.length; i++) {
        steps.push(steps[i - 1]! + points[i]!.distanceTo(points[i - 1]!))
      }
      const length = steps[steps.length - 1]!
      if (length < (closed ? 26 : 7.5)) {
        continue
      }
      found.push({ id: 0, points, at: steps, length, closed, z: top, name: '', traced: true })
    }
  }
  return found
}
/** An edge without the ends that the pour has swallowed. */
export const aboveGround = (field: Field, edge: Array<Vector3>) => {
  const trim = (points: Array<Vector3>) => {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1]!, points[i]!]
      const length = a.distanceTo(b)
      for (let d = 0; d < length; d += 0.5) {
        const p = a.clone().lerp(b, d / length)
        if (field.at(p) > -0.9) {
          return [p, ...points.slice(i)]
        }
      }
    }
    return []
  }
  return trim(trim(edge).reverse()).reverse()
}
/** Fewer points for the same line. */
const simple = (points: Array<Vector3>, off: number): Array<Vector3> => {
  if (points.length < 3) {
    return points
  }
  const [a, b] = [points[0]!, points[points.length - 1]!]
  const ab = b.clone().sub(a)
  let [worst, at] = [0, 0]
  for (let i = 1; i < points.length - 1; i++) {
    const t = Math.min(1, Math.max(0, points[i]!.clone().sub(a).dot(ab) / or(ab.lengthSq(), 1)))
    const d = points[i]!.distanceTo(a.clone().addScaledVector(ab, t))
    if (d > worst) {
      ;[worst, at] = [d, i]
    }
  }
  return worst < off ? [a, b] : [...simple(points.slice(0, at + 1), off).slice(0, -1), ...simple(points.slice(at), off)]
}

/** Upright round faces, by fitting a circle: works for whole cylinders and for the halves CAD likes to cut them into. */
export const findRound = (part: Part, k: number, field: Field) => {
  const bores: Array<Bore> = []
  const posts: Array<Bore> = []
  const position = part.geometry.getAttribute('position')
  const normal = part.geometry.getAttribute('normal')
  const v = new Vector3()
  const n = new Vector3()
  for (const [face, region] of part.model.regions.entries()) {
    if (region.shapeKind === 'Plane') {
      continue
    }
    const from = region.triangles.start * 3
    const to = region.triangles.end * 3
    if (to - from < 18) {
      continue
    }
    let [sx, sy, sz, sxx, syy, sxy, sxz, syz, count, tilt, top] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -Infinity]
    const every = Math.max(1, Math.floor((to - from) / 1500))
    for (let i = from; i < to; i += every) {
      v.fromBufferAttribute(position, i)
      tilt = Math.max(tilt, Math.abs(normal.getZ(i)))
      top = Math.max(top, v.z)
      const z = v.x * v.x + v.y * v.y
      sx += v.x
      sy += v.y
      sz += z
      sxx += v.x * v.x
      syy += v.y * v.y
      sxy += v.x * v.y
      sxz += v.x * z
      syz += v.y * z
      count++
    }
    if (tilt > 0.08) {
      continue
    }
    const A = sxx - (sx * sx) / count
    const B = sxy - (sx * sy) / count
    const C = syy - (sy * sy) / count
    const D = (sxz - (sx * sz) / count) / 2
    const E = (syz - (sy * sz) / count) / 2
    const det = A * C - B * B
    if (Math.abs(det) < 1e-6) {
      continue
    }
    const cx = (D * C - E * B) / det
    const cy = (A * E - B * D) / det
    let r = 0
    for (let i = from; i < to; i += every) {
      r += Math.hypot(position.getX(i) - cx, position.getY(i) - cy)
    }
    r /= count
    let miss = 0
    let facing = 0
    let arc = 0
    for (let i = from; i < to; i += every) {
      v.fromBufferAttribute(position, i)
      n.fromBufferAttribute(normal, i)
      miss = Math.max(miss, Math.abs(Math.hypot(v.x - cx, v.y - cy) - r))
      facing += (v.x - cx) * n.x + (v.y - cy) * n.y
      arc |= 1 << Math.floor(((Math.atan2(v.y - cy, v.x - cx) + Math.PI) / 6.2832) * 7.99)
    }
    const radius = r * k
    // Round, a fair part of the way round, and big enough to notice.
    const arcs = arc.toString(2).replaceAll('0', '').length
    if (miss > r * 0.06 || arcs < 3 || radius < 2.2 || radius > 60) {
      continue
    }
    const center = new Vector3(cx * k, cy * k, top * k)
    const list = facing < 0 ? bores : posts
    if (facing < 0 && field.xyz(center.x, center.y, center.z + 4) < 2) {
      continue
    }
    if (facing > 0 && Math.abs(field.at(center)) > 1.5) {
      continue
    }
    const twin = list.find((b) => Math.hypot(b.center.x - center.x, b.center.y - center.y) < 2)
    if (twin) {
      if (radius > twin.radius) {
        ;[twin.radius, twin.face] = [radius, face]
      }
      twin.center.z = Math.max(twin.center.z, center.z)
    } else {
      list.push({ center, radius, face })
    }
  }
  return { bores, posts }
}

/** Where `d` along the rail is; loops wrap. */
export const railPoint = (rail: Rail, d: number, target = new Vector3(), direction?: Vector3) => {
  if (rail.closed) {
    d = ((d % rail.length) + rail.length) % rail.length
  } else {
    d = Math.min(rail.length, Math.max(0, d))
  }
  let lo = 0
  let hi = rail.at.length - 2
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (rail.at[mid]! <= d) {
      lo = mid
    } else {
      hi = mid - 1
    }
  }
  const a = rail.points[lo]!
  const b = rail.points[lo + 1]!
  direction?.subVectors(b, a).normalize()
  return target.lerpVectors(
    a,
    b,
    (d - rail.at[lo]!) / (rail.at[lo + 1]! - rail.at[lo]! !== 0 ? rail.at[lo + 1]! - rail.at[lo]! : 1),
  )
}

/** The nearest rail to `p` within `reach`, with preference for travelling along it. */
export const nearestRail = (
  park: Park,
  p: Vector3,
  reach: number,
  velocity: Vector3,
  skip?: Rail | null,
  extra?: Rail,
  fussy?: number,
) => {
  let best: { rail: Rail; d: number; distance: number } | null = null
  // Without `fussy` (the Old preset) the reach shrinks for a rail across the way. With it, it does not, but of two the one along the way wins.
  let score = fussy === undefined ? reach : Infinity
  const ab = new Vector3()
  const ap = new Vector3()
  for (const rail of extra ? [...park.rails, extra] : park.rails) {
    if (rail === skip || Math.abs(rail.z - p.z) > reach + 6) {
      continue
    }
    for (let i = 0; i < rail.points.length - 1; i++) {
      const a = rail.points[i]!
      if (
        Math.abs(a.x - p.x) > reach + 1 &&
        Math.abs(rail.points[i + 1]!.x - p.x) > reach + 1 &&
        (a.x - p.x) * (rail.points[i + 1]!.x - p.x) > 0
      ) {
        continue
      }
      ab.subVectors(rail.points[i + 1]!, a)
      ap.subVectors(p, a)
      const len = rail.at[i + 1]! - rail.at[i]!
      if (len < 1e-4) {
        continue
      }
      const t = Math.min(1, Math.max(0, ap.dot(ab) / (len * len)))
      const distance = ap.addScaledVector(ab, -t).length()
      const along = Math.abs(ab.dot(velocity)) / (len * (velocity.length() + 1))
      if (fussy !== undefined && distance > reach) {
        continue
      }
      const s = fussy === undefined ? distance * (1.35 - 0.35 * along) : distance * (1 + fussy - fussy * along)
      if (s < score) {
        score = s
        best = { rail, d: rail.at[i]! + t * len, distance }
      }
    }
  }
  return best
}
