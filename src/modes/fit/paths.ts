// Roads over the metal between neighbouring places, and the shape of bridges between bodies.
import { must, or } from '../../core/must'
import { Vector3 } from 'three'
import type { FitMap, Link } from './map'

/** A road over the metal: places close together, and the way up at each. */
export interface Road {
  at: Array<Vector3>
  up: Array<Vector3>
  /** Length up to each place. */
  far: Array<number>
  length: number
  /** The border, as a share of the length. */
  gate: number
}

/** Short roads between neighbours, each worked out the first time that somebody walks it. */
export class Roads {
  private readonly known = new Map<number, Road>()
  private readonly hit = { point: new Vector3(), distance: 0, faceIndex: 0 }
  readonly map: FitMap
  constructor(map: FitMap) {
    this.map = map
  }
  /** From the middle of one cell over the shared border to the middle of the next. */
  get(from: number, to: number): Road {
    const key = from * 4096 + to
    let road = this.known.get(key)
    if (!road) {
      const link = this.map.cells[from]!.links.find((l) => l.a === to || l.b === to)
      road = link ? this.build(from, to, link) : this.straight([this.map.cells[from]!.p, this.map.cells[to]!.p])
      this.known.set(key, road)
    }
    return road
  }
  private straight(via: Array<Vector3>, arch?: ReturnType<typeof archOf>): Road {
    const { part } = this.map
    const nor = part.geometry.getAttribute('normal').array
    const at: Array<Vector3> = []
    const up: Array<Vector3> = []
    via.forEach((p, i) => {
      if (i === 0) {
        return
      }
      for (let k = at.length !== 0 ? 1 : 0; k <= 4; k++) {
        const q = via[i - 1]!.clone().lerp(p, k / 4)
        const h = must(part.bvh.closestPointToPoint(q, this.hit))
        at.push(h.point.clone())
        up.push(new Vector3(nor[h.faceIndex * 9], nor[h.faceIndex * 9 + 1], nor[h.faceIndex * 9 + 2]))
      }
    })
    if (arch) {
      // Over the strap instead of along the metal.
      at.splice(0, at.length, via[0]!.clone())
      up.splice(0, up.length, arch.up.clone())
      for (let k = 0; k <= 10; k++) {
        at.push(arch.point(k / 10))
        up.push(arch.up.clone())
      }
      at.push(via[via.length - 1]!.clone())
      up.push(arch.up.clone())
    }
    // The way up turns over a few steps, so nobody snaps round a corner.
    const old = up.map((u) => u.clone())
    for (let i = 1; i < up.length - 1; i++) {
      up[i]!.copy(old[i]!)
        .multiplyScalar(1.2)
        .add(old[i - 1]!)
        .add(old[i + 1]!)
        .normalize()
    }
    const far = [0]
    for (let i = 1; i < at.length; i++) {
      far.push(far[i - 1]! + at[i]!.distanceTo(at[i - 1]!))
    }
    const total = or(far[far.length - 1] ?? 0, 1)
    return {
      at,
      up,
      far,
      length: total,
      gate: far[Math.min(far.length - 1, arch ? 1 : 4)]! / total,
    }
  }
  private build(from: number, to: number, link: Link): Road {
    const [a, b] = [this.map.cells[from]!, this.map.cells[to]!]
    if (link.bridge) {
      const [p, q] = link.a === from ? link.bridge : [link.bridge[1], link.bridge[0]]
      return this.straight([a.p, b.p], archOf(p, q, a.n, b.n))
    }
    return this.straight([a.p, link.gate, b.p])
  }
}

/** The shape of a bridge between two bodies. */
export const archOf = (p: Vector3, q: Vector3, u: Vector3, v: Vector3) => {
  const d = p.distanceTo(q)
  const up = u.clone().add(v)
  const along = q.clone().sub(p).normalize()
  up.addScaledVector(along, -up.dot(along))
  if (up.lengthSq() < 0.05) {
    up.crossVectors(along, Math.abs(along.z) < 0.9 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0))
  }
  up.normalize()
  const h = Math.min(14, 2.5 + d * 0.18)
  return {
    up,
    length: d + h,
    point: (t: number) =>
      p
        .clone()
        .lerp(q, t)
        .addScaledVector(up, Math.sin(t * Math.PI) * h),
  }
}

/** The place `s` along a road (0 to 1), its way up and its way on. */
export const along = (road: Road, s: number, p: Vector3, up: Vector3, on: Vector3) => {
  const d = Math.max(0, Math.min(1, s)) * road.length
  let k = 0
  while (k < road.far.length - 2 && road.far[k + 1]! <= d) {
    k++
  }
  const t = (d - road.far[k]!) / Math.max(1e-6, road.far[k + 1]! - road.far[k]!)
  p.lerpVectors(road.at[k]!, road.at[k + 1]!, t)
  up.lerpVectors(road.up[k]!, road.up[k + 1]!, t).normalize()
  on.subVectors(road.at[k + 1]!, road.at[k]!)
  on.addScaledVector(up, -on.dot(up)).normalize()
}
