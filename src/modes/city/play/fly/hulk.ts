import { or } from '../../../../core/must'
import { Quaternion, Vector3 } from 'three'
import type { Hit, More, What } from '../solid'

/* Solid things that are not the city: airships that drift, gates that hang. A few boxes and a few fat lines each, in their own space. */
const a_ = new Vector3()
const b_ = new Vector3()
const i_ = new Quaternion()
export type Slab = [cx: number, cy: number, cz: number, hx: number, hy: number, hz: number]
export type Fat = [ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number]

export class Hulk implements More {
  readonly p = new Vector3()
  readonly q = new Quaternion()
  /** How far from `p` anything of it is. */
  private readonly reach: number = 0
  readonly boxes: Array<Slab>
  readonly fats: Array<Fat>
  readonly what: What
  constructor(boxes: Array<Slab>, fats: Array<Fat> = [], what: What = 'built') {
    this.boxes = boxes
    this.fats = fats
    this.what = what
    for (const [x, y, z, a, b, c] of boxes) {
      this.reach = Math.max(this.reach, Math.hypot(Math.abs(x) + a, Math.abs(y) + b, Math.abs(z) + c))
    }
    for (const [x, y, z, u, v, w, r] of fats) {
      this.reach = Math.max(this.reach, Math.hypot(x, y, z) + r, Math.hypot(u, v, w) + r)
    }
  }
  /** Into its own space. */
  inside(p: Vector3, out: Vector3) {
    return out.copy(p).sub(this.p).applyQuaternion(i_.copy(this.q).conjugate())
  }
  outside(p: Vector3, out: Vector3) {
    return out.copy(p).applyQuaternion(this.q).add(this.p)
  }
  ray(from: Vector3, dir: Vector3, max: number, out: Hit) {
    const [mx, my, mz] = [this.p.x - from.x, this.p.y - from.y, this.p.z - from.z]
    const along = mx * dir.x + my * dir.y + mz * dir.z
    if (
      along < -this.reach ||
      along > max + this.reach ||
      mx * mx + my * my + mz * mz - along * along > this.reach ** 2
    ) {
      return false
    }
    i_.copy(this.q).conjugate()
    const o = a_.set(-mx, -my, -mz).applyQuaternion(i_)
    const d = b_.copy(dir).applyQuaternion(i_)
    let [best, nx, ny, nz] = [max, 0, 0, 0]
    for (const [x, y, z, a, b, c] of this.boxes) {
      let [t0, t1, ax, s] = [0, best, -1, 0]
      const [ox, oy, oz] = [o.x - x, o.y - y, o.z - z]
      let miss = false
      for (let k = 0; k < 3; k++) {
        const [w, v, h] = k === 0 ? [ox, d.x, a] : k === 1 ? [oy, d.y, b] : [oz, d.z, c]
        if (Math.abs(v) < 1e-9) {
          if (Math.abs(w) > h) {
            miss = true
            break
          }
          continue
        }
        const [p, q] = v > 0 ? [(-h - w) / v, (h - w) / v] : [(h - w) / v, (-h - w) / v]
        if (p > t0) {
          t0 = p
          ax = k
          s = v > 0 ? -1 : 1
        }
        t1 = Math.min(t1, q)
        if (t0 > t1) {
          miss = true
          break
        }
      }
      if (miss || ax < 0 || t0 >= best) {
        continue
      }
      best = t0
      nx = ax === 0 ? s : 0
      ny = ax === 1 ? s : 0
      nz = ax === 2 ? s : 0
    }
    // Fat lines: walk up to them.
    for (const f of this.fats) {
      let t = 0
      for (let k = 0; k < 24; k++) {
        const g = this.off(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t, f)
        if (g < 0.02) {
          if (k !== 0 && t < best) {
            best = t
            nx = N.x
            ny = N.y
            nz = N.z
          }
          break
        }
        t += g
        if (t >= best) {
          break
        }
      }
    }
    if (best >= max) {
      return false
    }
    this.write(out, best, nx, ny, nz)
    out.x = from.x + dir.x * best
    out.y = from.y + dir.y * best
    out.z = from.z + dir.z * best
    return true
  }
  private off(x: number, y: number, z: number, [ax, ay, az, bx, by, bz, r]: Fat) {
    const [ux, uy, uz] = [bx - ax, by - ay, bz - az]
    const t = Math.min(
      1,
      Math.max(
        0,
        ((x - ax) * ux + (y - ay) * uy + (z - az) * uz) /
          (ux * ux + uy * uy + uz * uz !== 0 ? ux * ux + uy * uy + uz * uz : 1),
      ),
    )
    N.set(x - ax - ux * t, y - ay - uy * t, z - az - uz * t)
    const l = N.length()
    if (l > 1e-6) {
      N.divideScalar(l)
    } else {
      N.set(0, 0, 1)
    }
    return l - r
  }
  private write(out: Hit, d: number, x: number, y: number, z: number) {
    N.set(x, y, z).applyQuaternion(this.q)
    out.d = d
    out.nx = N.x
    out.ny = N.y
    out.nz = N.z
    out.what = this.what
  }
  near(px: number, py: number, pz: number, max: number, out: Hit) {
    if (Math.hypot(px - this.p.x, py - this.p.y, pz - this.p.z) > this.reach + max) {
      return false
    }
    const o = a_.set(px - this.p.x, py - this.p.y, pz - this.p.z).applyQuaternion(i_.copy(this.q).conjugate())
    let [best, nx, ny, nz] = [max, 0, 0, 0]
    for (const [cx, cy, cz, a, b, c] of this.boxes) {
      const [x, y, z] = [o.x - cx, o.y - cy, o.z - cz]
      const [ex, ey, ez] = [Math.abs(x) - a, Math.abs(y) - b, Math.abs(z) - c]
      if (ex > best || ey > best || ez > best) {
        continue
      }
      if (ex < 0 && ey < 0 && ez < 0) {
        const m = Math.max(ex, ey, ez)
        if (m >= best) {
          continue
        }
        best = m
        nx = m === ex ? Math.sign(x) : 0
        ny = m === ey && m !== ex ? Math.sign(y) : 0
        nz = nx === 0 && ny === 0 ? or(Math.sign(z), 1) : 0
        continue
      }
      const [qx, qy, qz] = [
        ex > 0 ? ex * Math.sign(x) : 0,
        ey > 0 ? ey * Math.sign(y) : 0,
        ez > 0 ? ez * Math.sign(z) : 0,
      ]
      const l = Math.hypot(qx, qy, qz)
      if (l >= best) {
        continue
      }
      best = l
      nx = qx / (l !== 0 ? l : 1)
      ny = qy / (l !== 0 ? l : 1)
      nz = qz / (l !== 0 ? l : 1)
    }
    for (const f of this.fats) {
      const d = this.off(o.x, o.y, o.z, f)
      if (d < best) {
        best = d
        nx = N.x
        ny = N.y
        nz = N.z
      }
    }
    if (best >= max) {
      return false
    }
    this.write(out, best, nx, ny, nz)
    out.x = px - out.nx * best
    out.y = py - out.ny * best
    out.z = pz - out.nz * best
    return true
  }
}
const N = new Vector3()
