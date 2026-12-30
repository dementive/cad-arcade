import { or } from '../../../core/must'
import type { Steps } from '../plan/pace'
import type { World } from '../world/world'
import { gather, bake, fill, build } from './solid-build'
import { Pile, no, LEAVES, NAMES } from './solid-kit'
import { type Matrix4, Vector3, Matrix3, type BufferGeometry } from 'three'

/*
 * What is solid in the city, for anything that flies, walks or drives. Everything that stands still is in one tree of boxes: the part, streets and lawns, the country,
 * bridges with all they are made of, houses, landmarks, signs, trees. Three-sided bits are kept as they are, whatever the kit put up as the planes that hold it in.
 *
 *   const solid = await solidOf(world)            // once per city, a few milliseconds at a time; the second caller gets the same one
 *   solid.ray(from, dir, max)                     // the first thing that way: { d, x, y, z, nx, ny, nz, what }, or null
 *   solid.ground(x, y, z)                         // the surface below: { z, nx, ny, nz, what }, or null over the edge. `what` is 'water' where that lies higher
 *   solid.push(p, r)                              // moves a ball out of whatever it is in, and says what that was, or null
 *   solid.move(p, step, r)                        // a ball goes along `step` and slides along what it meets
 *   solid.near(p, max)                            // how far off the nearest thing is, and which way
 *   solid.water(x, y)                             // the height of the water there, or NaN
 *
 * The answers of ray, push, move and near are one and the same object each time: take what you need before asking again.
 * `least`: whatever is thinner than this is air to you. A plane may not care about lamp posts, somebody on foot does. `soft`: leaves count too.
 */

export type What =
  | 'metal'
  | 'street'
  | 'paving'
  | 'grass'
  | 'soil'
  | 'country'
  | 'deck'
  | 'bridge'
  | 'house'
  | 'built'
  | 'roof'
  | 'sign'
  | 'trunk'
  | 'leaves'
  | 'water'

export interface Hit {
  d: number
  x: number
  y: number
  z: number
  nx: number
  ny: number
  nz: number
  what: What
}
const hit = (): Hit => ({ d: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1, what: 'metal' })
/** A sheet with air below it: solid from both sides. */
const OPEN = 98
const v_ = new Vector3()
const n_ = new Matrix3()

/** Something solid that came later, or moves: a ship, a gate. Both write into `out` and say true only when they are nearer than `max`. */
export interface More {
  ray: (from: Vector3, dir: Vector3, max: number, out: Hit) => boolean
  near: (x: number, y: number, z: number, max: number, out: Hit) => boolean
}

export class Solid {
  /** What is not part of the city, in the way all the same. */
  readonly more = new Set<More>()
  /** Corners of the triangles, nine numbers each, and planes, four each. */
  tri = new Pile(9 * 200_000)
  flat = new Pile(4 * 120_000)
  /** For every thing: its box, where its numbers are (planes: below zero), how many planes, what it is, how thin. */
  box = new Pile(6 * 200_000)
  at: Array<number> = []
  many: Array<number> = []
  is: Array<number> = []
  thin: Array<number> = []
  // The same once built.
  ref = new Int32Array(0)
  cnt = new Uint8Array(0)
  kind = new Uint8Array(0)
  wide = new Float32Array(0)
  /** The boxes of the tree, and what is in each: the first of two, or where its things start and how many (below zero). */
  node = new Float32Array(0)
  kids = new Int32Array(0)
  order = new Uint32Array(0)
  private readonly stack = new Int32Array(256)
  wet!: { z: Float32Array; x: number; y: number; nx: number; ny: number }
  private readonly hit = hit()
  private readonly floor = hit()
  private readonly slid = hit()
  /** How many things, and how long it took. */
  stats = { triangles: 0, blocks: 0, ms: 0 }

  // -------------------------------------------------------------- put together

  triangle(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
    what: number,
    open = false,
  ) {
    const [ux, uy, uz, vx, vy, vz] = [bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az]
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
    if (!(area > 1e-7)) {
      return
    }
    const long = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(cx - bx, cy - by, cz - bz))
    const { tri, box } = this
    tri.need(9)
    this.at.push(tri.n)
    tri.a[tri.n++] = ax
    tri.a[tri.n++] = ay
    tri.a[tri.n++] = az
    tri.a[tri.n++] = bx
    tri.a[tri.n++] = by
    tri.a[tri.n++] = bz
    tri.a[tri.n++] = cx
    tri.a[tri.n++] = cy
    tri.a[tri.n++] = cz
    this.many.push(0)
    this.is.push(what)
    this.thin.push(
      open ? OPEN : what === no('bridge') || what === no('sign') || what === no('built') ? area / long : 99,
    )
    box.need(6)
    box.a[box.n++] = Math.min(ax, bx, cx)
    box.a[box.n++] = Math.min(ay, by, cy)
    box.a[box.n++] = Math.min(az, bz, cz)
    box.a[box.n++] = Math.max(ax, bx, cx)
    box.a[box.n++] = Math.max(ay, by, cy)
    box.a[box.n++] = Math.max(az, bz, cz)
  }
  /** Something with flat sides, given by them in a measure of its own. `size`: its three sides there. */
  block(
    planes: ReadonlyArray<readonly [number, number, number, number]>,
    m: Matrix4,
    lo: Vector3,
    hi: Vector3,
    what: number,
    least = 0.22,
  ) {
    const e = m.elements
    const s = [0, 4, 8]
      .map((k, i) => Math.hypot(e[k]!, e[k + 1]!, e[k + 2]!) * (hi.getComponent(i) - lo.getComponent(i)))
      .sort((a, b) => a - b)
    if (s[2]! < least || s[1]! < 0.03) {
      return
    }
    const { flat, box } = this
    n_.getNormalMatrix(m)
    const q = n_.elements
    flat.need(planes.length * 4)
    this.at.push(flat.n)
    for (const [x, y, z, d] of planes) {
      const [a, b, c] = [q[0] * x + q[3] * y + q[6] * z, q[1] * x + q[4] * y + q[7] * z, q[2] * x + q[5] * y + q[8] * z]
      const l = or(Math.hypot(a, b, c), 1)
      flat.a[flat.n++] = a / l
      flat.a[flat.n++] = b / l
      flat.a[flat.n++] = c / l
      flat.a[flat.n++] = (d + a * e[12] + b * e[13] + c * e[14]) / l
    }
    this.many.push(planes.length)
    this.is.push(what)
    this.thin.push(s[1]!)
    box.need(6)
    for (let k = 0; k < 3; k++) {
      let [a, b] = [e[12 + k]!, e[12 + k]!]
      for (let i = 0; i < 3; i++) {
        const [u, v] = [e[i * 4 + k]! * lo.getComponent(i), e[i * 4 + k]! * hi.getComponent(i)]
        a += Math.min(u, v)
        b += Math.max(u, v)
      }
      box.a[box.n + k] = a
      box.a[box.n + 3 + k] = b
    }
    box.n += 6
  }

  *gather(world: World): Steps {
    return yield* gather(this, world)
  }
  public *baked(g: BufferGeometry, m: Matrix4, what: number): Steps {
    return yield* bake(this, g, m, what)
  }

  /** Where there is water, by the half unit. */
  public *fill(world: World): Steps {
    return yield* fill(this, world)
  }

  /** Sorts it all into boxes within boxes. */
  *build(): Steps {
    return yield* build(this)
  }

  // -------------------------------------------------------------- asked

  /** The first thing on the way. The normal looks back at you. */
  ray(from: Vector3, dir: Vector3, max = 400, least = 0, soft = false): Hit | null {
    let h = this.cast(from, dir, max, least, soft)
    if (this.more.size !== 0) {
      for (const m of this.more) {
        if (m.ray(from, dir, h ? h.d : max, this.hit)) {
          h = this.hit
        }
      }
    }
    return h
  }
  private cast(from: Vector3, dir: Vector3, max: number, least: number, soft: boolean): Hit | null {
    const [ox, oy, oz] = [from.x, from.y, from.z]
    const [dx, dy, dz] = [dir.x !== 0 ? dir.x : 1e-12, dir.y !== 0 ? dir.y : 1e-12, dir.z !== 0 ? dir.z : 1e-12]
    const [ix, iy, iz] = [1 / dx, 1 / dy, 1 / dz]
    const { node, kids, order, stack, cnt, ref, kind, wide } = this
    const [t9, p4] = [this.tri.a, this.flat.a]
    let best = max
    let who = -1
    let [bx, by, bz] = [0, 0, 1]
    let top = 0
    stack[top++] = 0
    while (top !== 0) {
      const me = stack[--top]!
      const o = me * 6
      const [ax = 0, cx = 0] = ix > 0 ? [node[o], node[o + 3]] : [node[o + 3], node[o]]
      let t0 = (ax - ox) * ix
      let t1 = (cx - ox) * ix
      const [ay = 0, cy = 0] = iy > 0 ? [node[o + 1], node[o + 4]] : [node[o + 4], node[o + 1]]
      t0 = Math.max(t0, (ay - oy) * iy)
      t1 = Math.min(t1, (cy - oy) * iy)
      const [az = 0, cz = 0] = iz > 0 ? [node[o + 2], node[o + 5]] : [node[o + 5], node[o + 2]]
      t0 = Math.max(t0, (az - oz) * iz, 0)
      t1 = Math.min(t1, (cz - oz) * iz, best)
      if (t0 > t1 + 1e-5) {
        continue
      }
      const n = kids[me * 2 + 1]!
      if (n > 0) {
        const a = kids[me * 2]!
        // The nearer one first: it is the one that saves the other.
        const [p, q] = [a * 6, a * 6 + 6]
        const near =
          (node[p]! + node[p + 3]! - node[q]! - node[q + 3]!) * dx +
            (node[p + 1]! + node[p + 4]! - node[q + 1]! - node[q + 4]!) * dy +
            (node[p + 2]! + node[p + 5]! - node[q + 2]! - node[q + 5]!) * dz <
          0
        stack[top++] = near ? a + 1 : a
        stack[top++] = near ? a : a + 1
        continue
      }
      for (let i = kids[me * 2]!, e = i - n; i < e; i++) {
        const id = order[i]!
        if (wide[id]! < least || (!soft && kind[id] === LEAVES)) {
          continue
        }
        const r = ref[id]!
        const planes = cnt[id] ?? 0
        if (planes !== 0) {
          let [u, v, k] = [-Infinity, best, -1]
          for (let q = r, f = r + planes * 4; q < f; q += 4) {
            const go = p4[q]! * dx + p4[q + 1]! * dy + p4[q + 2]! * dz
            const off = p4[q + 3]! - p4[q]! * ox - p4[q + 1]! * oy - p4[q + 2]! * oz
            if (go < 0) {
              const t = off / go
              if (t > u) {
                u = t
                k = q
              }
            } else if (go > 1e-12) {
              const t = off / go
              if (t < v) {
                v = t
              }
            } else if (off < 0) {
              v = -1
              break
            }
          }
          // Somebody who is in there already comes out of it.
          if (u < 0 || u >= v || k < 0) {
            continue
          }
          best = u
          who = id
          bx = p4[k]!
          by = p4[k + 1]!
          bz = p4[k + 2]!
          continue
        }
        const [e1x, e1y, e1z, e2x, e2y, e2z] = [
          t9[r + 3]! - t9[r]!,
          t9[r + 4]! - t9[r + 1]!,
          t9[r + 5]! - t9[r + 2]!,
          t9[r + 6]! - t9[r]!,
          t9[r + 7]! - t9[r + 1]!,
          t9[r + 8]! - t9[r + 2]!,
        ]
        const [hx, hy, hz] = [dy * e2z - dz * e2y, dz * e2x - dx * e2z, dx * e2y - dy * e2x]
        const det = e1x * hx + e1y * hy + e1z * hz
        if (det > -1e-10 && det < 1e-10) {
          continue
        }
        const f = 1 / det
        const [sx, sy, sz] = [ox - t9[r]!, oy - t9[r + 1]!, oz - t9[r + 2]!]
        const u = f * (sx * hx + sy * hy + sz * hz)
        if (u < -1e-6 || u > 1.000001) {
          continue
        }
        const [qx, qy, qz] = [sy * e1z - sz * e1y, sz * e1x - sx * e1z, sx * e1y - sy * e1x]
        const v = f * (dx * qx + dy * qy + dz * qz)
        if (v < -1e-6 || u + v > 1.000001) {
          continue
        }
        const t = f * (e2x * qx + e2y * qy + e2z * qz)
        if (t < 0 || t >= best) {
          continue
        }
        best = t
        who = id
        bx = e1y * e2z - e1z * e2y
        by = e1z * e2x - e1x * e2z
        bz = e1x * e2y - e1y * e2x
      }
    }
    if (who < 0) {
      return null
    }
    const h = this.hit
    const l = (bx * dx + by * dy + bz * dz > 0 ? -1 : 1) / or(Math.hypot(bx, by, bz), 1)
    h.d = best
    h.x = ox + dx * best
    h.y = oy + dy * best
    h.z = oz + dz * best
    h.nx = bx * l
    h.ny = by * l
    h.nz = bz * l
    h.what = this.named(kind[who]!, h.nz)
    return h
  }
  private named(k: number, up: number): What {
    const w = NAMES[k]!
    return up > 0.55 ? (w === 'bridge' ? 'deck' : w === 'house' || w === 'built' || w === 'sign' ? 'roof' : w) : w
  }
  /** Is there anything between the two? */
  sees(a: Vector3, b: Vector3, least = 0) {
    v_.subVectors(b, a)
    const l = v_.length()
    return !(l > 1e-6) || !this.ray(a, v_.divideScalar(l), l, least)
  }

  /** The surface below. A little above your feet, so that whoever sank in a bit still stands on it. Null: over the edge, and down it goes. */
  ground(x: number, y: number, z: number, max = 500): Hit | null {
    const h = this.ray(v_.set(x, y, z + 0.3), DOWN, max)
    const w = this.water(x, y)
    const f = this.floor
    if (h) {
      Object.assign(f, h)
    }
    if (!Number.isNaN(w) && w <= z + 0.3 && (!h || w > h.z - 0.02)) {
      f.d = z + 0.3 - w
      f.x = x
      f.y = y
      f.z = w
      f.nx = f.ny = 0
      f.nz = 1
      f.what = 'water'
    } else if (!h) {
      return null
    }
    f.d -= 0.3
    return f
  }
  /** The height of the water there. NaN where it is dry. Under a bridge or a house there can be some too. */
  water(x: number, y: number) {
    const { z, x: x0, y: y0, nx, ny } = this.wet
    const [i, j] = [Math.floor((x - x0) * 2), Math.floor((y - y0) * 2)]
    return i < 0 || j < 0 || i >= nx || j >= ny ? NaN : (z[i + nx * j] ?? NaN)
  }

  private find(px: number, py: number, pz: number, r: number, least: number, soft: boolean, out: Hit): boolean {
    let found = this.look(px, py, pz, r, least, soft, out)
    if (this.more.size !== 0) {
      for (const m of this.more) {
        if (m.near(px, py, pz, found ? out.d : r, out)) {
          found = true
        }
      }
    }
    return found
  }
  private look(px: number, py: number, pz: number, r: number, least: number, soft: boolean, out: Hit): boolean {
    const { node, kids, order, stack, cnt, ref, kind, wide } = this
    const [t9, p4] = [this.tri.a, this.flat.a]
    // The nearest flat bit, and how straight on it is: of two that share the nearest corner, that one knows inside from outside.
    let [near, face, tri] = [r, 0, -1]
    let [cx, cy, cz, fx, fy, fz] = [0, 0, 0, 0, 0, 1]
    let [deep, block, bx, by, bz] = [r, -1, 0, 0, 1]
    let top = 0
    stack[top++] = 0
    while (top !== 0) {
      const me = stack[--top]!
      const o = me * 6
      if (
        px + r < node[o]! ||
        px - r > node[o + 3]! ||
        py + r < node[o + 1]! ||
        py - r > node[o + 4]! ||
        pz + r < node[o + 2]! ||
        pz - r > node[o + 5]!
      ) {
        continue
      }
      const n = kids[me * 2 + 1]!
      if (n > 0) {
        stack[top++] = kids[me * 2]!
        stack[top++] = kids[me * 2]! + 1
        continue
      }
      for (let i = kids[me * 2]!, e = i - n; i < e; i++) {
        const id = order[i]!
        if (wide[id]! < least || (!soft && kind[id] === LEAVES)) {
          continue
        }
        const k = ref[id]!
        const planes = cnt[id] ?? 0
        if (planes !== 0) {
          let [s, w] = [-Infinity, k]
          for (let q = k, f = k + planes * 4; q < f; q += 4) {
            const d = p4[q]! * px + p4[q + 1]! * py + p4[q + 2]! * pz - p4[q + 3]!
            if (d > s) {
              s = d
              w = q
              if (s >= deep) {
                break
              }
            }
          }
          if (s < deep) {
            deep = s
            block = id
            bx = p4[w]!
            by = p4[w + 1]!
            bz = p4[w + 2]!
          }
          continue
        }
        // The nearest point of a triangle.
        const [ax, ay, az] = [t9[k]!, t9[k + 1]!, t9[k + 2]!]
        const [ux, uy, uz, vx, vy, vz] = [
          t9[k + 3]! - ax,
          t9[k + 4]! - ay,
          t9[k + 5]! - az,
          t9[k + 6]! - ax,
          t9[k + 7]! - ay,
          t9[k + 8]! - az,
        ]
        let [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
        const l = Math.sqrt(nx * nx + ny * ny + nz * nz)
        nx /= l
        ny /= l
        nz /= l
        const [wx, wy, wz] = [px - ax, py - ay, pz - az]
        const h = wx * nx + wy * ny + wz * nz
        if (h > near + 1e-5 || h < -near - 1e-5) {
          continue
        }
        const [d1, d2] = [ux * wx + uy * wy + uz * wz, vx * wx + vy * wy + vz * wz]
        const [uu, uv, vv] = [ux * ux + uy * uy + uz * uz, ux * vx + uy * vy + uz * vz, vx * vx + vy * vy + vz * vz]
        const det = uu * vv - uv * uv
        let a = (d1 * vv - d2 * uv) / det
        let b = (d2 * uu - d1 * uv) / det
        if (a < 0 || b < 0 || a + b > 1) {
          // On one of its edges, then.
          let [ea, eb, far] = [0, 0, Infinity]
          for (let g = 0; g < 3; g++) {
            const t =
              g === 0
                ? Math.min(1, Math.max(0, d1 / uu))
                : g === 1
                  ? Math.min(1, Math.max(0, d2 / vv))
                  : Math.min(1, Math.max(0, (d2 - uv - d1 + uu) / (uu - 2 * uv + vv)))
            const [p, q] = g === 0 ? [t, 0] : g === 1 ? [0, t] : [1 - t, t]
            const [x, y, z] = [wx - ux * p - vx * q, wy - uy * p - vy * q, wz - uz * p - vz * q]
            const d = x * x + y * y + z * z
            if (d < far) {
              far = d
              ea = p
              eb = q
            }
          }
          a = ea
          b = eb
        }
        const [qx, qy, qz] = [ax + ux * a + vx * b, ay + uy * a + vy * b, az + uz * a + vz * b]
        const d = Math.hypot(px - qx, py - qy, pz - qz)
        const straight = Math.abs(h) / (d !== 0 ? d : 1)
        if (d > near + 1e-4 || (d > near - 1e-4 && straight <= face)) {
          continue
        }
        near = Math.min(d, near)
        face = straight
        tri = id
        cx = qx
        cy = qy
        cz = qz
        fx = nx
        fy = ny
        fz = nz
        if (h < 0) {
          face = -straight
        }
        face = Math.abs(face)
        // Behind it: only metal, streets and country have an inside. Everything else is as good from both sides.
        if (h < 0 && (kind[id]! > 5 || wide[id] === OPEN)) {
          fx = -nx
          fy = -ny
          fz = -nz
        }
      }
    }
    if (tri < 0 && block < 0) {
      return false
    }
    let [t, nx, ny, nz] = [Infinity, 0, 0, 1]
    if (tri >= 0) {
      const [x, y, z] = [px - cx, py - cy, pz - cz]
      const inside = x * fx + y * fy + z * fz < -1e-6
      if (inside) {
        t = -near
        nx = fx
        ny = fy
        nz = fz
      } else if (near > 1e-5) {
        t = near
        nx = x / near
        ny = y / near
        nz = z / near
      } else {
        t = 0
        nx = fx
        ny = fy
        nz = fz
      }
    }
    if (block >= 0 && deep < t) {
      t = deep
      nx = bx
      ny = by
      nz = bz
      tri = block
    }
    out.d = t
    out.nx = nx
    out.ny = ny
    out.nz = nz
    out.x = px - nx * t
    out.y = py - ny * t
    out.z = pz - nz * t
    out.what = this.named(kind[tri]!, nz)
    return true
  }
  /** How far off the nearest thing is, and the way from it to you. Null: nothing within `max`. Below zero: you are in it. */
  near(p: Vector3, max: number, least = 0, soft = false): Hit | null {
    return this.find(p.x, p.y, p.z, max, least, soft, this.hit) ? this.hit : null
  }
  /** Room for a ball here? */
  free(p: Vector3, r: number, least = 0) {
    return !this.find(p.x, p.y, p.z, r, least, false, this.hit)
  }
  /** Moves a ball out of what it is in. Says what it touched deepest, `d` is how deep it was; null if it was free. */
  push(p: Vector3, r: number, least = 0, soft = false): Hit | null {
    let first = false
    for (let i = 0; i < 5; i++) {
      if (!this.find(p.x, p.y, p.z, r, least, soft, this.hit)) {
        break
      }
      const h = this.hit
      const by = r - h.d + 1e-4
      p.x += h.nx * by
      p.y += h.ny * by
      p.z += h.nz * by
      if (!first || by > this.slid.d) {
        const s = this.slid
        s.d = by
        s.x = h.x
        s.y = h.y
        s.z = h.z
        s.nx = h.nx
        s.ny = h.ny
        s.nz = h.nz
        s.what = h.what
      }
      first = true
    }
    return first ? this.slid : null
  }
  private readonly kept = hit()
  /** A ball goes as far as `step` and slides along what is in the way. Says what it ran into hardest; null if the way was free. */
  move(p: Vector3, step: Vector3, r: number, least = 0): Hit | null {
    const long = step.length()
    const n = Math.max(1, Math.ceil(long / (r * 0.8)))
    let met: Hit | null = null
    for (let i = 0; i < n; i++) {
      p.addScaledVector(step, 1 / n)
      const h = this.push(p, r, least)
      if (h && (!met || h.d > met.d)) {
        met = Object.assign(this.kept, h)
      }
    }
    return met
  }
}
const DOWN = new Vector3(0, 0, -1)

const made = new WeakMap<World, Promise<Solid>>()
/** What is solid in this city. Worked out once, beside the picture: a few milliseconds a frame. */
export const solidOf = (world: World, slice = 5): Promise<Solid> => {
  let p = made.get(world)
  if (!p) {
    p = (async () => {
      const s = new Solid()
      const from = performance.now()
      const work = (function* (): Steps {
        yield* s.gather(world)
        yield* s.build()
      })()
      for (let t = performance.now(); ;) {
        const { done } = work.next()
        if (done) {
          break
        }
        if (performance.now() - t > slice) {
          await new Promise((go) => setTimeout(go, 0))
          t = performance.now()
        }
      }
      s.stats.ms = Math.round(performance.now() - from)
      return s
    })()
    made.set(world, p)
  }
  return p
}
