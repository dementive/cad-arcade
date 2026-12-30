import { must } from '../../../core/must'
import {
  Box2,
  DataTexture,
  LinearFilter,
  RGBAFormat,
  UnsignedByteType,
  Vector2,
  type Vector3,
  Vector4,
  type WebGLRenderer,
} from 'three'
import type { Level } from '../plan/build'
import type { Steps } from '../plan/pace'
import type { Uniforms } from '../render/kit'

/*
 * What snow and sand have to know about the ground, as a picture from above: r how far it is to the middle of the nearest lane, g how close to
 * the foot of a wall, a house or an edge, b what a plow has pushed aside. Read by `skyCover`.
 */

/** So much of r is one unit. */
const REACH = 1.275
/** Half of what a plow clears. */
const BLADE = 0.3
/** The picture changes a small square at a time: a bigger bite would send all of it again. */
const BLOCK = 32

export class Ways {
  private w = 4
  private h = 4
  private c = 1
  private texture: DataTexture | null = null
  private data = new Uint8Array(0)
  /** Squares a plow has been in, and when they were last looked at. */
  private readonly plowed = new Map<number, number>()
  /** Squares that look different by now. */
  private readonly changed = new Set<number>()
  private readonly patch = new DataTexture(
    new Uint8Array(BLOCK * BLOCK * 4),
    BLOCK,
    BLOCK,
    RGBAFormat,
    UnsignedByteType,
  )
  private readonly part = new Box2(new Vector2(0, 0), new Vector2(0, 0))
  private readonly to = new Vector2()
  private time = 0
  private sent = false
  private readonly u: Uniforms
  private readonly min: Vector3
  private readonly max: Vector3
  constructor(u: Uniforms, min: Vector3, max: Vector3) {
    this.u = u
    this.min = min
    this.max = max
  }
  /** `lines`: the middles of all lanes. `top`: the highest thing at a place. */
  *open(
    level: Level,
    lines: Array<ReadonlyArray<ReadonlyArray<number>>>,
    top: (x: number, y: number) => number,
  ): Steps {
    const { min, max } = this
    const pad = 2
    const [x0, y0] = [min.x - pad, min.y - pad]
    const [long, wide] = [max.x - min.x + pad * 2, max.y - min.y + pad * 2]
    const c = (this.c = Math.max(0.15, Math.max(long, wide) / 1536))
    const [w, h] = [(this.w = Math.ceil(long / c)), (this.h = Math.ceil(wide / c))]
    const far = new Float32Array(w * h).fill(REACH)
    const line = (ax: number, ay: number, bx: number, by: number, slim = 1) => {
      const r = REACH * slim
      const [dx, dy] = [bx - ax, by - ay]
      const l = dx * dx + dy * dy !== 0 ? dx * dx + dy * dy : 1
      const [i0, i1] = [
        Math.max(0, Math.floor((Math.min(ax, bx) - r - x0) / c)),
        Math.min(w - 1, Math.ceil((Math.max(ax, bx) + r - x0) / c)),
      ]
      const [j0, j1] = [
        Math.max(0, Math.floor((Math.min(ay, by) - r - y0) / c)),
        Math.min(h - 1, Math.ceil((Math.max(ay, by) + r - y0) / c)),
      ]
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const [x, y] = [x0 + (i + 0.5) * c - ax, y0 + (j + 0.5) * c - ay]
          const t = Math.min(1, Math.max(0, (x * dx + y * dy) / l))
          const d = Math.hypot(x - dx * t, y - dy * t) / slim
          const n = i + w * j
          if (d < far[n]!) {
            far[n] = d
          }
        }
      }
    }
    let k = 0
    for (const pts of lines) {
      // Short bits joined up: a bend needs no more than that.
      let a = pts[0]!
      for (let i = 1; i < pts.length; i++) {
        if (i < pts.length - 1 && Math.hypot(pts[i]![0]! - a[0]!, pts[i]![1]! - a[1]!) < 0.4) {
          continue
        }
        line(a[0]!, a[1]!, pts[i]![0]!, pts[i]![1]!)
        a = pts[i]!
        if (k++ % 120 === 119) {
          yield
        }
      }
    }
    // Airliners are wider.
    if (level.runway) {
      line(...level.runway.a, ...level.runway.b, 3)
    }
    yield
    // The foot of whatever stands there, and the rim of whatever ends there.
    const [gw, gh] = [Math.ceil(long) + 1, Math.ceil(wide) + 1]
    let foot = new Float32Array(gw * gh)
    for (let j = 0; j < gh; j++) {
      if (j % 8 === 7) {
        yield
      }
      for (let i = 0; i < gw; i++) {
        const [x, y] = [x0 + i, y0 + j]
        const own = level.field.heightAt(x, y)
        if (!Number.isFinite(own)) {
          continue
        }
        let v = 0
        for (let e = -1; e < 2; e++) {
          for (let f = -1; f < 2; f++) {
            const up = top(x + e, y + f) - own
            v = Math.max(v, up > 0 ? Math.min(1, up / 1.6) : up < -1.5 ? 0.5 : 0)
          }
        }
        foot[i + gw * j] = v
      }
    }
    const soft = new Float32Array(gw * gh)
    for (let j = 0; j < gh; j++) {
      for (let i = 0; i < gw; i++) {
        if (i === 0 && j % 32 === 31) {
          yield
        }
        let [sum, n] = [0, 0]
        for (let e = -1; e < 2; e++) {
          for (let f = -1; f < 2; f++) {
            const [a, b] = [i + e, j + f]
            if (a >= 0 && b >= 0 && a < gw && b < gh) {
              const q = e !== 0 && f !== 0 ? 1 : e !== 0 || f !== 0 ? 2 : 4
              sum += foot[a + gw * b]! * q
              n += q
            }
          }
        }
        soft[i + gw * j] = sum / n
      }
    }
    foot = soft
    yield
    const data = (this.data = new Uint8Array(w * h * 4))
    for (let j = 0, n = 0; j < h; j++) {
      if (j % 24 === 23) {
        yield
      }
      const v = Math.min(gh - 1.001, (j + 0.5) * c)
      const b = Math.floor(v)
      for (let i = 0; i < w; i++, n++) {
        const u = Math.min(gw - 1.001, (i + 0.5) * c)
        const a = Math.floor(u)
        const o = a + gw * b
        data[n * 4] = (far[n]! / REACH) * 255
        data[n * 4 + 1] =
          ((foot[o]! * (1 - u + a) + foot[o + 1]! * (u - a)) * (1 - v + b) +
            (foot[o + gw]! * (1 - u + a) + foot[o + gw + 1]! * (u - a)) * (v - b)) *
          255
      }
    }
    const t = (this.texture = new DataTexture(data, w, h, RGBAFormat, UnsignedByteType))
    t.minFilter = t.magFilter = LinearFilter
    t.onUpdate = () => {
      this.sent = true
    }
    t.needsUpdate = true
    this.u.uWay.value = t
    this.u.uWayBox.value = new Vector4(x0, y0, 1 / (w * c), 1 / (h * c))
  }
  /** A blade went over this place. */
  plow(x: number, y: number) {
    const { texture: t, data, w, h, c, min } = this
    if (!t || !this.sent) {
      return
    }
    const [u, v] = [(x - min.x + 2) / c - 0.5, (y - min.y + 2) / c - 0.5]
    const r = BLADE / c + 0.5
    const [i0, i1] = [Math.max(0, Math.ceil(u - r)), Math.min(w - 1, Math.floor(u + r))]
    if (i1 < i0) {
      return
    }
    const [j0, j1] = [Math.max(0, Math.ceil(v - r)), Math.min(h - 1, Math.floor(v + r))]
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const n = (i + w * j) * 4 + 2
        data[n] = Math.max(data[n]!, Math.min(1, r - Math.hypot(i - u, j - v)) * 255)
      }
    }
    const wide = Math.ceil(w / BLOCK)
    for (let b = Math.floor(j0 / BLOCK); b <= Math.floor(j1 / BLOCK); b++) {
      for (let a = Math.floor(i0 / BLOCK); a <= Math.floor(i1 / BLOCK); a++) {
        this.changed.add(a + wide * b)
        if (!this.plowed.has(a + wide * b)) {
          this.plowed.set(a + wide * b, this.time)
        }
      }
    }
  }
  /** It fills up again while more comes down: `falls` from 0 to 1. Two small squares a frame. */
  update(gl: WebGLRenderer, dt: number, falls: number) {
    const { texture: t, data, w, h, plowed, changed, patch, part, to } = this
    this.time += dt * (0.25 + falls)
    if (!t || !this.sent) {
      return
    }
    const wide = Math.ceil(w / BLOCK)
    // Only the one that has been lying longest, and only once it has lain long enough.
    const oldest = plowed.entries().next()
    if (!oldest.done) {
      const [k, last] = oldest.value
      const less = Math.floor((this.time - last) * 3)
      if (less >= 6) {
        plowed.delete(k)
        let left = false
        const [x, y] = [(k % wide) * BLOCK, Math.floor(k / wide) * BLOCK]
        for (let j = y; j < Math.min(h, y + BLOCK); j++) {
          for (let i = x; i < Math.min(w, x + BLOCK); i++) {
            const n = (i + w * j) * 4 + 2
            if ((data[n] ?? 0) !== 0) {
              data[n] = Math.max(0, data[n]! - less)
              left ||= data[n] > 0
            }
          }
        }
        if (left) {
          plowed.set(k, this.time)
        }
        changed.add(k)
      }
    }
    let n = 0
    for (const k of changed) {
      changed.delete(k)
      const [x, y] = [(k % wide) * BLOCK, Math.floor(k / wide) * BLOCK]
      part.max.set(Math.min(BLOCK, w - x), Math.min(BLOCK, h - y))
      for (let j = 0; j < part.max.y; j++) {
        must(patch.image.data, 'data').set(
          data.subarray((x + w * (y + j)) * 4, (x + part.max.x + w * (y + j)) * 4),
          j * BLOCK * 4,
        )
      }
      gl.copyTextureToTexture(patch, t, part, to.set(x, y))
      if (++n > 1) {
        break
      }
    }
  }
  dispose() {
    this.texture?.dispose()
  }
}
