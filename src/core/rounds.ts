// Finds the round holes and posts of a part from its shape alone.
import { Vector3 } from 'three'
import type { Part } from './part'
import type { ShopFeature } from './shop'
import { raycast } from './surface'

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)

/** A round hole or a round post, found from the shape alone. */
export interface Round {
  hole: boolean
  /** Middle of the end that is easiest to see, the way out of it, and the radius. */
  mouth: Vector3
  axis: Vector3
  r: number
  depth: number
  through: boolean
  /** The same hole or boss as the Toolpath API has it, if it does. */
  feature?: ShopFeature | undefined
}

/** What finding the rounds reads of a part: its mesh, its search tree, its scale and the regions. */
export type Rounded = Pick<Part, 'geometry' | 'bvh' | 'scale' | 'shop'> & {
  model: { regions: ReadonlyArray<{ triangles: { start: number; end: number } }> }
}

/** Every full cylinder in the part, biggest first. */
export const findRounds = (part: Rounded): Array<Round> => {
  const pos = part.geometry.getAttribute('position').array
  const found: Array<{
    axis: Vector3
    c: Vector3
    r: number
    lo: number
    hi: number
    hole: boolean
    turn: number
    feature?: ShopFeature | undefined
  }> = []
  const p = V()
  const q = V()
  const w = V()
  for (const [index, region] of part.model.regions.entries()) {
    const { start, end } = region.triangles
    if (end - start < 6 || end - start > 4000) {
      continue
    }
    const normals: Array<Vector3> = []
    for (let k = start; k < end; k++) {
      p.fromArray(pos, k * 9)
      q.fromArray(pos, k * 9 + 3).sub(p)
      w.fromArray(pos, k * 9 + 6).sub(p)
      const m = V().crossVectors(q, w)
      if (m.lengthSq() > 1e-12) {
        normals.push(m.normalize())
      }
    }
    if (normals.length < 6) {
      continue
    }
    // The axis is square to every normal.
    const axis = V()
    for (const m of normals) {
      w.crossVectors(normals[0]!, m)
      if (w.lengthSq() > axis.lengthSq()) {
        axis.copy(w)
      }
    }
    if (axis.lengthSq() < 0.2) {
      continue
    }
    axis.normalize()
    if (normals.some((m) => Math.abs(m.dot(axis)) > 0.02)) {
      continue
    }
    const u = V()
      .crossVectors(axis, Math.abs(axis.z) < 0.9 ? V(0, 0, 1) : V(1, 0, 0))
      .normalize()
    const v = V().crossVectors(axis, u)
    // Fit a circle to the corners.
    let [sx, sy, sxx, syy, sxy, sxz, syz, sz, n] = [0, 0, 0, 0, 0, 0, 0, 0, 0]
    let lo = Infinity
    let hi = -Infinity
    const o = V().fromArray(pos, start * 9)
    for (let k = start * 3; k < end * 3; k++) {
      p.fromArray(pos, k * 3).sub(o)
      const [x, y] = [p.dot(u), p.dot(v)]
      const z = x * x + y * y
      sx += x
      sy += y
      sxx += x * x
      syy += y * y
      sxy += x * y
      sxz += x * z
      syz += y * z
      sz += z
      n++
      const d = p.dot(axis)
      lo = Math.min(lo, d)
      hi = Math.max(hi, d)
    }
    const [a11, a12, a22] = [sxx - (sx * sx) / n, sxy - (sx * sy) / n, syy - (sy * sy) / n]
    const [b1, b2] = [(sxz - (sx * sz) / n) / 2, (syz - (sy * sz) / n) / 2]
    const det = a11 * a22 - a12 * a12
    if (Math.abs(det) < 1e-9) {
      continue
    }
    const [cx, cy] = [(b1 * a22 - b2 * a12) / det, (b2 * a11 - b1 * a12) / det]
    const c = o.clone().addScaledVector(u, cx).addScaledVector(v, cy)
    let worst = 0
    const radii: Array<number> = []
    for (let k = start * 3; k < end * 3; k++) {
      p.fromArray(pos, k * 3).sub(c)
      radii.push(p.addScaledVector(axis, -p.dot(axis)).length())
    }
    const r = radii.reduce((x, y) => x + y, 0) / radii.length
    for (const x of radii) {
      worst = Math.max(worst, Math.abs(x - r))
    }
    if (r > 60 || r < 0.6 || worst > 0.04 * r + 0.02) {
      continue
    }
    // How much of a turn, and which way the metal is.
    const bins = new Uint8Array(24)
    for (const m of normals) {
      bins[Math.floor(((Math.atan2(m.dot(v), m.dot(u)) / (2 * Math.PI) + 1) % 1) * 24)] = 1
    }
    p.fromArray(pos, start * 9).sub(c)
    const out = normals[0]!.dot(p)
    const known = part.shop?.of[index]
    const width = known?.diameter
    const feature =
      known !== undefined && width !== undefined && width !== 0 && Math.abs((width * part.scale) / r / 2 - 1) < 0.08
        ? known
        : undefined
    found.push({ axis, c, r, lo, hi, hole: out < 0, feature, turn: bins.reduce((x, y) => x + y, 0) / 24 })
  }
  // Halves of one cylinder belong together.
  const joined: typeof found = []
  for (const f of found) {
    const same = joined.find((g) => {
      if (g.hole !== f.hole || Math.abs(g.r - f.r) > 0.05 * g.r || Math.abs(g.axis.dot(f.axis)) < 0.999) {
        return false
      }
      p.subVectors(f.c, g.c)
      return p.addScaledVector(g.axis, -p.dot(g.axis)).length() < 0.05 * g.r + 0.05
    })
    if (same) {
      same.turn += f.turn
      same.feature ??= f.feature
      const d = p.subVectors(f.c, same.c).dot(same.axis)
      const flip = same.axis.dot(f.axis) < 0
      same.lo = Math.min(same.lo, d + (flip ? -f.hi : f.lo))
      same.hi = Math.max(same.hi, d + (flip ? -f.lo : f.hi))
    } else {
      joined.push({ ...f })
    }
  }
  const rounds: Array<Round> = []
  for (const f of joined) {
    if (f.turn < 0.7 || f.hi - f.lo < 0.4) {
      continue
    }
    const free = [f.hi, f.lo].map((d, i) => {
      const way = f.axis.clone().multiplyScalar(i !== 0 ? -1 : 1)
      const from = f.c.clone().addScaledVector(f.axis, d).addScaledVector(way, -0.2)
      const hit = raycast(part, from, way, 60)
      return { way, from, room: hit ? hit.distance : 60 }
    })
    const best = free[0]!.room >= free[1]!.room ? 0 : 1
    if (f.hole && free[best]!.room < 2) {
      continue
    }
    rounds.push({
      hole: f.hole,
      mouth: free[best]!.from.addScaledVector(free[best]!.way, 0.2),
      axis: free[best]!.way,
      r: f.r,
      depth: f.hi - f.lo,
      through: f.hole && free[1 - best]!.room > 2,
      feature: f.feature,
    })
  }
  return rounds.sort((a, b) => b.r - a.r)
}
