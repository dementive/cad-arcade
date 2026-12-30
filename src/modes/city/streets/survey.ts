/** Understands each face of the part well enough to lay streets on it. */
import type { Steps } from '../plan/pace'
import { Vector3 } from 'three'
import type { Part } from '../../../core/part'

/** One face of the part, understood well enough to lay streets on it. */
export interface Patch {
  start: number
  end: number
  area: number
  form: 'plane' | 'round' | 'free'
  /** What it turns round, or the way its streets are stacked. */
  axis: Vector3
  /** A point on the axis, for round faces. */
  center: Vector3
  radius: number
  /** The radius hardly changes: a cylinder, not a cone or a thread. */
  even: boolean
  /** Normals point at the axis: the inside of a hole. */
  inward: boolean
  /** How much of a full turn it covers, 0 to 1. */
  turn: number
  /** Mean |normal · axis|. */
  lean: number
  normal: Vector3
  /** Lowest and highest upness of its normals. */
  up: [number, number]
  /** Extent along the axis. */
  low: number
  high: number
  /** Size of its box, corner to corner. */
  reach: number
}

/** Eigenvectors of a symmetric 3x3, smallest value first (Jacobi). */
interface Eigen {
  value: number
  vector: Vector3
}
const eigen = (m: Array<Array<number>>): [Eigen, Eigen, Eigen] => {
  const a = m.map((r) => [...r])
  const v = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ]
  for (let sweep = 0; sweep < 12; sweep++) {
    for (const [p, q] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ] as const) {
      if (Math.abs(a[p]![q]!) < 1e-14) {
        continue
      }
      const t0 = (a[q]![q]! - a[p]![p]!) / (2 * a[p]![q]!)
      const t = Math.sign(t0 !== 0 ? t0 : 1) / (Math.abs(t0) + Math.sqrt(t0 * t0 + 1))
      const c = 1 / Math.sqrt(t * t + 1)
      const s = t * c
      for (let k = 0; k < 3; k++) {
        const [x, y] = [a[k]![p]!, a[k]![q]!]
        a[k]![p] = c * x - s * y
        a[k]![q] = s * x + c * y
      }
      for (let k = 0; k < 3; k++) {
        const [x, y] = [a[p]![k]!, a[q]![k]!]
        a[p]![k] = c * x - s * y
        a[q]![k] = s * x + c * y
      }
      for (let k = 0; k < 3; k++) {
        const [x, y] = [v[k]![p]!, v[k]![q]!]
        v[k]![p] = c * x - s * y
        v[k]![q] = s * x + c * y
      }
    }
  }
  const sorted = [0, 1, 2]
    .map((i) => ({ value: a[i]![i]!, vector: new Vector3(v[0]![i], v[1]![i], v[2]![i]).normalize() }))
    .sort((x, y) => x.value - y.value)
  return [sorted[0]!, sorted[1]!, sorted[2]!]
}

const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)]
const snap = (v: Vector3) => {
  for (const a of AXES) {
    if (Math.abs(a.dot(v)) > 0.996) {
      return a.clone()
    }
  }
  return v.z < -1e-6 || (Math.abs(v.z) < 1e-6 && v.x < 0) ? v.negate() : v
}

export function* survey(part: Part): Steps<Array<Patch>> {
  const pos = part.geometry.getAttribute('position').array
  const nor = part.geometry.getAttribute('normal').array
  const out: Array<Patch> = []
  const a = new Vector3()
  const b = new Vector3()
  const c = new Vector3()
  const n = new Vector3()
  for (const region of part.model.regions) {
    yield
    const { start, end } = region.triangles
    let area = 0
    const mean = new Vector3()
    const co = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ]
    const lo = new Vector3(1e9, 1e9, 1e9)
    const hi = lo.clone().negate()
    const up: [number, number] = [1, -1]
    const weights: Array<number> = []
    for (let t = start; t < end; t++) {
      const i = t * 9
      a.fromArray(pos, i)
      b.fromArray(pos, i + 3)
      c.fromArray(pos, i + 6)
      lo.min(a).min(b).min(c)
      hi.max(a).max(b).max(c)
      const w = n.crossVectors(b.sub(a), c.sub(a)).length() / 2
      weights.push(Number.isFinite(w) ? w : 0)
      if (!(w > 1e-9)) {
        continue
      }
      area += w
      for (let k = 0; k < 3; k++) {
        n.fromArray(nor, i + k * 3)
        if (!Number.isFinite(n.x + n.y + n.z)) {
          continue
        }
        mean.addScaledVector(n, w / 3)
        up[0] = Math.min(up[0], n.z)
        up[1] = Math.max(up[1], n.z)
        const v = [n.x, n.y, n.z]
        for (let p = 0; p < 3; p++) {
          for (let q = 0; q < 3; q++) {
            co[p]![q]! += (v[p]! * v[q]! * w) / 3
          }
        }
      }
    }
    const reach = hi.distanceTo(lo)
    if (!(area > 1.5) || !Number.isFinite(reach)) {
      continue
    }
    mean.divideScalar(area)
    const mv = [mean.x, mean.y, mean.z]
    for (let p = 0; p < 3; p++) {
      for (let q = 0; q < 3; q++) {
        co[p]![q] = co[p]![q]! / area - mv[p]! * mv[q]!
      }
    }
    const [e0, e1, e2] = eigen(co)
    const base = {
      start,
      end,
      area,
      radius: 0,
      even: false,
      inward: false,
      turn: 0,
      up,
      reach,
      center: lo.clone().add(hi).multiplyScalar(0.5),
      normal: mean.clone().normalize(),
    }
    const range = (axis: Vector3) => {
      let low = Infinity
      let high = -Infinity
      let lean = 0
      for (let t = start; t < end; t++) {
        for (let k = 0; k < 3; k++) {
          const s = axis.dot(a.fromArray(pos, t * 9 + k * 3))
          low = Math.min(low, s)
          high = Math.max(high, s)
          lean += (Math.abs(axis.dot(n.fromArray(nor, t * 9 + k * 3))) * weights[t - start]!) / 3
        }
      }
      return { low, high, lean: lean / area }
    }
    /** Streets stacked up z on anything steep, across the longer way on anything flat. */
    const stacked = (): Vector3 => {
      if (Math.abs(base.normal.z) < 0.93 && !(e2.value > 0.05 && Math.abs(base.normal.z) > 0.8)) {
        return AXES[2]!.clone()
      }
      return hi.x - lo.x > hi.y - lo.y ? AXES[1]!.clone() : AXES[0]!.clone()
    }
    if (e2.value < 2e-4) {
      const axis = stacked()
      out.push({ ...base, form: 'plane', axis, ...range(axis) })
      continue
    }
    // Normals on a circle: their thinnest direction is what the face turns round.
    let axis: Vector3 | null = null
    if (e1.value < 0.03 * e2.value) {
      axis = mean.clone().normalize().cross(e2.vector).normalize()
    } else if (e0.value < 0.012) {
      axis = e0.vector.clone()
    }
    if (axis && Number.isFinite(axis.x)) {
      axis = snap(axis)
      const u = new Vector3().crossVectors(Math.abs(axis.z) > 0.9 ? AXES[0]! : AXES[2]!, axis).normalize()
      const v = new Vector3().crossVectors(axis, u)
      let m00 = 0,
        m01 = 0,
        m11 = 0,
        r0 = 0,
        r1 = 0
      const list: Array<[number, number, number, number, number]> = []
      for (let t = start; t < end; t++) {
        for (let k = 0; k < 3; k++) {
          a.fromArray(pos, t * 9 + k * 3)
          n.fromArray(nor, t * 9 + k * 3)
          let nx = n.dot(u)
          let ny = n.dot(v)
          const l = Math.hypot(nx, ny)
          if (!(l > 0.05)) {
            continue
          }
          nx /= l
          ny /= l
          const w = weights[t - start]!
          const [x, y] = [a.dot(u), a.dot(v)]
          list.push([x, y, nx, ny, w])
          m00 += w * (1 - nx * nx)
          m01 -= w * nx * ny
          m11 += w * (1 - ny * ny)
          r0 += w * ((1 - nx * nx) * x - nx * ny * y)
          r1 += w * (-nx * ny * x + (1 - ny * ny) * y)
        }
      }
      const det = m00 * m11 - m01 * m01
      if (list.length > 5 && det > 1e-9) {
        const cx = (r0 * m11 - r1 * m01) / det
        const cy = (m00 * r1 - m01 * r0) / det
        let sum = 0,
          rs = 0,
          rr = 0,
          inward = 0,
          miss = 0
        const angles: Array<number> = []
        for (const [x, y, nx, ny, w] of list) {
          const dx = x - cx
          const dy = y - cy
          const r = Math.hypot(dx, dy)
          sum += w
          rs += w * r
          rr += w * r * r
          const along = dx * nx + dy * ny
          inward += w * Math.sign(along)
          miss += w * Math.abs(r - Math.abs(along))
          angles.push(Math.atan2(dy, dx))
        }
        angles.sort((x, y) => x - y)
        let gap = angles[0]! + Math.PI * 2 - angles[angles.length - 1]!
        for (let i = 1; i < angles.length; i++) {
          gap = Math.max(gap, angles[i]! - angles[i - 1]!)
        }
        const radius = rs / sum
        const dev = Math.sqrt(Math.max(0, rr / sum - radius * radius))
        if (radius < 2000 && miss / sum < 0.04 * radius + 0.05) {
          const r = range(axis)
          const center = u
            .clone()
            .multiplyScalar(cx)
            .addScaledVector(v, cy)
            .addScaledVector(axis, (r.low + r.high) / 2)
          out.push({
            ...base,
            form: 'round',
            axis,
            ...r,
            center,
            radius,
            even: dev < 0.03 * radius + 0.05 && r.lean < 0.12,
            inward: inward < 0,
            turn: 1 - gap / (Math.PI * 2),
          })
          continue
        }
      }
    }
    axis = stacked()
    out.push({ ...base, form: 'free', axis, ...range(axis) })
  }
  return out
}
