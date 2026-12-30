import {
  BackSide,
  type BufferGeometry,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  type Object3D,
  Raycaster,
  SkinnedMesh,
  Vector3,
} from 'three'
import { isMesh } from '../../../core/surface'

/*
 * What lies straight under a place, of all that is drawn. It finds what three's `Raycaster` finds for a ray that goes straight
 * down, but keeps the triangles of every shape that face up and looks first at how far aside a shape is. A town has some
 * hundred thousand triangles, and a scene asks at forty places before it stands somewhere.
 */

/** The triangles of a shape that face up, ten numbers each: three corners, and how much it faces up (1 is flat). */
interface Tops {
  from: ArrayLike<number>
  count: number
  list: Float32Array
  /** The middle of the box around them, and how far it is to its corners. */
  mid: Vector3
  reach: number
  /** For many of them: which lie over each of `N` by `N` fields. */
  field?: { x: number; y: number; dx: number; dy: number; cells: Array<Array<number>> }
}
const MANY = 200
const N = 64
/** Nobody asks for anything steeper. */
const FLAT = 0.4
const SIZE = 10
const kept = new WeakMap<BufferGeometry, Tops>()
const topsOf = (g: BufferGeometry): Tops => {
  const position = g.getAttribute('position')
  const { index, drawRange } = g
  const from = Math.max(0, drawRange.start)
  const to = Math.min(index?.count ?? position.count, drawRange.start + drawRange.count)
  const known = kept.get(g)
  if (known?.from === position.array && known.count === to - from) {
    return known
  }
  const list: Array<number> = []
  const [lo, hi] = [new Vector3(Infinity, Infinity, Infinity), new Vector3(-Infinity, -Infinity, -Infinity)]
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
  for (let i = from; i + 2 < to; i += 3) {
    a.fromBufferAttribute(position, index ? index.getX(i) : i)
    b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1)
    c.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2)
    const up = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
    if (!(up > 0)) {
      continue
    }
    const nx = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y)
    const ny = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z)
    const much = up / Math.sqrt(nx * nx + ny * ny + up * up)
    if (much > FLAT) {
      list.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, much)
      lo.min(a).min(b).min(c)
      hi.max(a).max(b).max(c)
    }
  }
  const made: Tops = {
    from: position.array,
    count: to - from,
    list: Float32Array.from(list),
    mid: lo.clone().add(hi).multiplyScalar(0.5),
    reach: lo.distanceTo(hi) / 2,
  }
  if (list.length > MANY * SIZE) {
    const field = {
      x: lo.x,
      y: lo.y,
      dx: N / Math.max(hi.x - lo.x, 1e-6),
      dy: N / Math.max(hi.y - lo.y, 1e-6),
      cells: Array.from({ length: N * N }, (): Array<number> => []),
    }
    const at = (v: number) => Math.min(N - 1, Math.max(0, Math.floor(v)))
    for (let i = 0; i < list.length; i += SIZE) {
      const [ax, ay, bx, by, cx, cy] = [list[i]!, list[i + 1]!, list[i + 3]!, list[i + 4]!, list[i + 6]!, list[i + 7]!]
      const [x0, x1] = [
        at((Math.min(ax, bx, cx) - field.x) * field.dx),
        at((Math.max(ax, bx, cx) - field.x) * field.dx),
      ]
      const [y0, y1] = [
        at((Math.min(ay, by, cy) - field.y) * field.dy),
        at((Math.max(ay, by, cy) - field.y) * field.dy),
      ]
      for (let v = y0; v <= y1; v++) {
        for (let u = x0; u <= x1; u++) {
          field.cells[v * N + u]!.push(i)
        }
      }
    }
    made.field = field
  }
  kept.set(g, made)
  return made
}

const m_ = new Matrix4()
const own_ = new Matrix4()
const from_ = new Vector3()
const DOWN = new Vector3(0, 0, -1)
const caster = new Raycaster()

/**
 * The highest thing under `(x, y, high)` that faces up by more than `flat` in its own shape and lies above `low`, or null.
 * `still`: only what stands where it is, not what comes in numbers or moves its limbs.
 */
export const topUnder = (
  roots: Iterable<Object3D>,
  x: number,
  y: number,
  high: number,
  low: number,
  flat: number,
  still = false,
): number | null => {
  let best = -Infinity
  /** One shape where `m` puts it. */
  const look = (tops: Tops, m: Matrix4, both: boolean) => {
    const e = m.elements
    const { mid, list } = tops
    const scale = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]))
    const far = tops.reach * scale + 1e-3
    const [dx, dy] = [
      e[0] * mid.x + e[4] * mid.y + e[8] * mid.z + e[12] - x,
      e[1] * mid.x + e[5] * mid.y + e[9] * mid.z + e[13] - y,
    ]
    const z = e[2] * mid.x + e[6] * mid.y + e[10] * mid.z + e[14]
    if (list.length === 0 || dx * dx + dy * dy > far * far || z - far > high || z + far < Math.max(low, best)) {
      return
    }
    const turned = m.determinant() < 0 ? -1 : 1
    // Most stand upright: then the place is one field of theirs.
    const { field } = tops
    let few: Array<number> | undefined
    const flatly = e[0] * e[5] - e[1] * e[4]
    if (field && e[2] === 0 && e[6] === 0 && e[8] === 0 && e[9] === 0 && flatly !== 0) {
      const [gx, gy] = [x - e[12], y - e[13]]
      const u = Math.floor(((gx * e[5] - gy * e[4]) / flatly - field.x) * field.dx)
      const v = Math.floor(((gy * e[0] - gx * e[1]) / flatly - field.y) * field.dy)
      few = field.cells[Math.min(N - 1, Math.max(0, v)) * N + Math.min(N - 1, Math.max(0, u))]!
    }
    const many = few ? few.length : list.length / SIZE
    for (let q = 0; q < many; q++) {
      const i = few ? few[q]! : q * SIZE
      const [px, py, pz] = [list[i]!, list[i + 1]!, list[i + 2]!]
      const [qx, qy, qz] = [list[i + 3]!, list[i + 4]!, list[i + 5]!]
      const [rx, ry, rz] = [list[i + 6]!, list[i + 7]!, list[i + 8]!]
      const ax = e[0] * px + e[4] * py + e[8] * pz + e[12] - x
      const bx = e[0] * qx + e[4] * qy + e[8] * qz + e[12] - x
      const cx = e[0] * rx + e[4] * ry + e[8] * rz + e[12] - x
      if ((ax > 0 && bx > 0 && cx > 0) || (ax < 0 && bx < 0 && cx < 0)) {
        continue
      }
      const ay = e[1] * px + e[5] * py + e[9] * pz + e[13] - y
      const by = e[1] * qx + e[5] * qy + e[9] * qz + e[13] - y
      const cy = e[1] * rx + e[5] * ry + e[9] * rz + e[13] - y
      if ((ay > 0 && by > 0 && cy > 0) || (ay < 0 && by < 0 && cy < 0) || list[i + 9]! <= flat) {
        continue
      }
      // How much of each corner there is in the place asked about.
      const u = bx * cy - by * cx
      const v = cx * ay - cy * ax
      const w = ax * by - ay * bx
      const all = u + v + w
      if (all === 0 || (all * turned < 0 && !both) || u * all < 0 || v * all < 0 || w * all < 0) {
        continue
      }
      const at =
        (u * (e[2] * px + e[6] * py + e[10] * pz) +
          v * (e[2] * qx + e[6] * qy + e[10] * qz) +
          w * (e[2] * rx + e[6] * ry + e[10] * rz)) /
          all +
        e[14]
      if (at > best && at <= high && at >= low) {
        best = at
      }
    }
  }
  const visit = (o: Object3D) => {
    if (isMesh(o) && (o.layers.mask & 1) !== 0) {
      const many = o instanceof InstancedMesh
      const { material } = o
      if (still && (many || o instanceof SkinnedMesh)) {
        // Not asked for.
      } else if (o instanceof SkinnedMesh || Array.isArray(material)) {
        caster.set(from_.set(x, y, high), DOWN)
        caster.far = high - low
        for (const hit of caster.intersectObject(o, false)) {
          if ((hit.face?.normal.z ?? 0) > flat) {
            best = Math.max(best, hit.point.z)
          }
        }
      } else if (material.side !== BackSide) {
        const tops = topsOf(o.geometry)
        const both = material.side === DoubleSide
        if (many) {
          for (let i = 0; i < o.count; i++) {
            o.getMatrixAt(i, own_)
            look(tops, m_.multiplyMatrices(o.matrixWorld, own_), both)
          }
        } else {
          look(tops, o.matrixWorld, both)
        }
      }
    }
    for (const child of o.children) {
      visit(child)
    }
  }
  for (const root of roots) {
    visit(root)
  }
  return best === -Infinity ? null : best
}
