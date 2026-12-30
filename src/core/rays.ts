// Rays against a mesh that stays as it is. Finds what `MeshBVH.raycast` and `raycastFirst` find with both sides of every
// triangle, hit for hit, several times faster: levels are measured with hundreds of thousands of rays before they start.
import { type BufferGeometry, type Ray, Vector3 } from 'three'
import type { MeshBVH } from 'three-mesh-bvh'

export interface Hit {
  point: Vector3
  distance: number
  /** Of the geometry, as `faceIndex` is. */
  triangle: number
  /** Out of the solid: the triangle's own, whichever side was hit. */
  normal: Vector3
}

/** The library's tree as it lies in memory. A node is 32 bytes: its box, then where its triangles are or how many nodes on its second child is. */
interface Tree {
  roots: Array<{ f32: Float32Array; u32: Uint32Array; u16: Uint16Array }>
  /** The corners of the triangles in the order of the tree, nine numbers each. */
  corners: Float32Array
  /** Which triangle of the geometry each of them is. */
  names: ArrayLike<number> | null
}

const trees = new WeakMap<MeshBVH, Tree>()
const treeOf = (bvh: MeshBVH) => {
  let tree = trees.get(bvh)
  if (!tree) {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the library's own fields, which its typings leave out
    const inner = bvh as unknown as {
      _roots: Array<ArrayBuffer>
      _indirectBuffer: Uint16Array | Uint32Array | null
      geometry: BufferGeometry
    }
    const { geometry, _roots: roots, _indirectBuffer: order } = inner
    const position = geometry.getAttribute('position')
    const { index } = geometry
    const triangles = (index?.count ?? position.count) / 3
    const count = order?.length ?? triangles
    const corners = new Float32Array(count * 9)
    for (let i = 0, o = 0; i < count; i++) {
      const t = (order ? order[i]! : i) * 3
      for (let k = 0; k < 3; k++) {
        const v = index ? index.getX(t + k) : t + k
        corners[o++] = position.getX(v)
        corners[o++] = position.getY(v)
        corners[o++] = position.getZ(v)
      }
    }
    tree = {
      roots: roots.map((b) => ({ f32: new Float32Array(b), u32: new Uint32Array(b), u16: new Uint16Array(b) })),
      corners,
      names: order,
    }
    trees.set(bvh, tree)
  }
  return tree
}

/** Nodes still to look at. A tree is never nearly this deep. */
const stack = new Int32Array(256)
/** What the last cast found: which triangle in the order of the tree, and how far along the ray. */
let best = -1
let bestT = 0

/**
 * The first hit between `near` and `far` into `best` and `bestT`, or all of them into `all`. One long loop that calls nothing,
 * because that is what makes it quick. Boxes are tested as `intersectRay` of the library does it and triangles as
 * `Ray.intersectTriangle` of three did it before version 186, in the same order.
 */
const cast = (tree: Tree, ray: Ray, near: number, far: number, all: Array<number> | null) => {
  const { x: ox, y: oy, z: oz } = ray.origin
  const { x: dx, y: dy, z: dz } = ray.direction
  const ix = 1 / dx
  const iy = 1 / dy
  const iz = 1 / dz
  // Where in a box the side is that the ray comes to first, and the other one.
  const x0 = ix >= 0 ? 0 : 3
  const x1 = 3 - x0
  const y0 = iy >= 0 ? 1 : 4
  const y1 = 5 - y0
  const z0 = iz >= 0 ? 2 : 5
  const z1 = 7 - z0
  const tris = tree.corners
  best = -1
  for (const { f32, u32, u16 } of tree.roots) {
    let top = 0
    // The root is taken as met, as the library does.
    let n = 0
    for (;;) {
      if (u16[n * 2 + 15] === 0xffff) {
        const from = u32[n + 6]!
        const to = from + u16[n * 2 + 14]!
        for (let i = from, o = from * 9; i < to; i++, o += 9) {
          const ax = tris[o]!
          const ay = tris[o + 1]!
          const az = tris[o + 2]!
          const e1x = tris[o + 3]! - ax
          const e1y = tris[o + 4]! - ay
          const e1z = tris[o + 5]! - az
          const e2x = tris[o + 6]! - ax
          const e2y = tris[o + 7]! - ay
          const e2z = tris[o + 8]! - az
          const nx = e1y * e2z - e1z * e2y
          const ny = e1z * e2x - e1x * e2z
          const nz = e1x * e2y - e1y * e2x
          let d = dx * nx + dy * ny + dz * nz
          let sign = 1
          if (d < 0) {
            sign = -1
            d = -d
          } else if (!(d > 0)) {
            continue
          }
          const qx = ox - ax
          const qy = oy - ay
          const qz = oz - az
          const u = sign * (dx * (qy * e2z - qz * e2y) + dy * (qz * e2x - qx * e2z) + dz * (qx * e2y - qy * e2x))
          if (u < 0) {
            continue
          }
          const v = sign * (dx * (e1y * qz - e1z * qy) + dy * (e1z * qx - e1x * qz) + dz * (e1x * qy - e1y * qx))
          if (v < 0 || u + v > d) {
            continue
          }
          const q = -sign * (qx * nx + qy * ny + qz * nz)
          if (q < 0) {
            continue
          }
          const t = q / d
          const lx = ox - (ox + dx * t)
          const ly = oy - (oy + dy * t)
          const lz = oz - (oz + dz * t)
          const long = Math.sqrt(lx * lx + ly * ly + lz * lz)
          if (long < near || long > far) {
            continue
          }
          if (all) {
            all.push(i, t)
          } else if (best === -1 || long < far) {
            best = i
            bestT = t
            // Nothing behind this one counts any more.
            far = long
          }
        }
      } else {
        // The side the ray comes from first; for all hits, the library's order.
        const axis = u32[n + 7]!
        const straight = all !== null || (axis === 0 ? dx : axis === 1 ? dy : dz) >= 0
        const right = n + u32[n + 6]! * 8
        stack[top++] = straight ? right : n + 8
        stack[top++] = straight ? n + 8 : right
      }
      // The next one whose box the ray meets.
      let met = false
      while (top > 0 && !met) {
        n = stack[--top]!
        let lo = (f32[n + x0]! - ox) * ix
        let hi = (f32[n + x1]! - ox) * ix
        const ylo = (f32[n + y0]! - oy) * iy
        const yhi = (f32[n + y1]! - oy) * iy
        if (lo > yhi || ylo > hi) {
          continue
        }
        if (ylo > lo || Number.isNaN(lo)) {
          lo = ylo
        }
        if (yhi < hi || Number.isNaN(hi)) {
          hi = yhi
        }
        const zlo = (f32[n + z0]! - oz) * iz
        const zhi = (f32[n + z1]! - oz) * iz
        if (lo > zhi || zlo > hi) {
          continue
        }
        if (zlo > lo || Number.isNaN(lo)) {
          lo = zlo
        }
        if (zhi < hi || Number.isNaN(hi)) {
          hi = zhi
        }
        met = lo <= far && hi >= near
      }
      if (!met) {
        break
      }
    }
  }
}

const hitOf = (tree: Tree, { origin, direction }: Ray, i: number, t: number): Hit => {
  const o = i * 9
  const c = tree.corners
  const [bx, by, bz] = [c[o + 3]!, c[o + 4]!, c[o + 5]!]
  const [px, py, pz] = [c[o + 6]! - bx, c[o + 7]! - by, c[o + 8]! - bz]
  const [qx, qy, qz] = [c[o]! - bx, c[o + 1]! - by, c[o + 2]! - bz]
  const normal = new Vector3(py * qz - pz * qy, pz * qx - px * qz, px * qy - py * qx)
  const l = normal.lengthSq()
  const point = origin.clone().addScaledVector(direction, t)
  return {
    point,
    distance: origin.distanceTo(point),
    triangle: tree.names ? tree.names[i]! : i,
    normal: l > 0 ? normal.multiplyScalar(1 / Math.sqrt(l)) : normal.set(0, 0, 0),
  }
}

/** The first hit of either side of a triangle, or null. */
export const firstHit = (bvh: MeshBVH, ray: Ray, near = 0, far = Infinity): Hit | null => {
  const tree = treeOf(bvh)
  cast(tree, ray, near, far, null)
  return best === -1 ? null : hitOf(tree, ray, best, bestT)
}

/** Every hit of either side of a triangle, in no order. */
export const allHits = (bvh: MeshBVH, ray: Ray, near = 0, far = Infinity): Array<Hit> => {
  const tree = treeOf(bvh)
  const all: Array<number> = []
  cast(tree, ray, near, far, all)
  const out: Array<Hit> = []
  for (let k = 0; k < all.length; k += 2) {
    out.push(hitOf(tree, ray, all[k]!, all[k + 1]!))
  }
  return out
}
