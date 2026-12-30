import {
  BufferAttribute,
  BufferGeometry,
  Color,
  type ColorRepresentation,
  DoubleSide,
  InstancedBufferAttribute,
  type IUniform,
  Matrix4,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { shine } from '../render/resolve'
import { Pass } from '../sky/pass'
import type { Here } from './here'

/* Small things for the shows that are built of many thin parts: tubes, lattice, and a few shaders that only add light. */

/** Smoothstep: 0 up to `a`, 1 from `b`, an eased ramp between. */
export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export type V3 = [number, number, number]
const c_ = new Color()
const a_ = new Vector3()
const b_ = new Vector3()
const u_ = new Vector3()
const v_ = new Vector3()

/** Many thin parts in one geometry, painted like the city's own models (`glow`: see `paint` in kit.ts). */
export class Mesher {
  private readonly p: Array<number> = []
  private readonly n: Array<number> = []
  private readonly c: Array<number> = []
  /** A prism between two points, open at the ends. */
  tube(a: V3, b: V3, r: number, color: ColorRepresentation, glow = 0, sides = 5) {
    a_.set(...a)
    b_.set(...b)
    u_.copy(b_).sub(a_)
    if (u_.lengthSq() < 1e-12) {
      return this
    }
    u_.normalize()
    const tall = Math.abs(u_.z) > 0.9
    v_.set(tall ? 1 : 0, 0, tall ? 0 : 1)
    // Two directions across the tube.
    const s = new Vector3().crossVectors(u_, v_).normalize()
    const t = new Vector3().crossVectors(u_, s).normalize()
    c_.set(color)
    const ring = (i: number): [number, number, number] => {
      const q = (i / sides) * Math.PI * 2
      return [Math.cos(q), Math.sin(q), 0]
    }
    for (let i = 0; i < sides; i++) {
      const [c0, s0] = ring(i)
      const [c1, s1] = ring(i + 1)
      const d0 = [s.x * c0 + t.x * s0, s.y * c0 + t.y * s0, s.z * c0 + t.z * s0]
      const d1 = [s.x * c1 + t.x * s1, s.y * c1 + t.y * s1, s.z * c1 + t.z * s1]
      const P = (d: Array<number>, e: V3): V3 => [e[0] + d[0]! * r, e[1] + d[1]! * r, e[2] + d[2]! * r]
      const v: Array<[V3, Array<number>]> = [
        [P(d0, a), d0],
        [P(d0, b), d0],
        [P(d1, b), d1],
        [P(d0, a), d0],
        [P(d1, b), d1],
        [P(d1, a), d1],
      ]
      for (const [q, d] of v) {
        this.p.push(...q)
        this.n.push(d[0]!, d[1]!, d[2]!)
        this.c.push(c_.r, c_.g, c_.b, glow)
      }
    }
    return this
  }
  /** An upright or lying box truss: four chords and zigzag braces on every face. `w` is how wide across. */
  truss(a: V3, b: V3, w: number, color: ColorRepresentation, o: { r?: number; pitch?: number; glow?: number } = {}) {
    const [r, pitch] = [o.r ?? w * 0.085, o.pitch ?? w * 0.95]
    const ax = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const len = ax.length()
    ax.normalize()
    const up = Math.abs(ax.z) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1)
    const s = new Vector3()
      .crossVectors(ax, up)
      .normalize()
      .multiplyScalar(w / 2)
    const t = new Vector3()
      .crossVectors(ax, s)
      .normalize()
      .multiplyScalar(w / 2)
    const corner = (k: number, at: number): V3 => {
      const [i = 0, j = 0] = [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
      ][k % 4]!
      return [
        a[0] + ax.x * at + s.x * i + t.x * j,
        a[1] + ax.y * at + s.y * i + t.y * j,
        a[2] + ax.z * at + s.z * i + t.z * j,
      ]
    }
    const n = Math.max(1, Math.round(len / pitch))
    for (let k = 0; k < 4; k++) {
      this.tube(corner(k, 0), corner(k, len), r, color, o.glow ?? 0)
    }
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [(i / n) * len, ((i + 1) / n) * len]
      for (let k = 0; k < 4; k++) {
        this.tube(
          corner(i % 2 !== 0 ? k + 1 : k, x0),
          corner(i % 2 !== 0 ? k : k + 1, x1),
          r * 0.62,
          color,
          o.glow ?? 0,
          4,
        )
      }
    }
    return this
  }
  build() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3))
    g.setAttribute('paint', new BufferAttribute(new Float32Array(this.c), 4))
    return g
  }
}
/** Geometries that carry `paint` (and no uv) into one. */
export const join = (list: Array<BufferGeometry>) =>
  mergeGeometries(
    list.map((g) => {
      g.deleteAttribute('uv')
      return g.index ? g.toNonIndexed() : g
    }),
  )

/** Value noise in space, for glsl. */
export const NOISE = /* glsl */ `
float hash3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y); }
float fbm2(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vnoise2(p); p = p * 2.03 + vec2(1.7, 9.2); a *= .5; } return s; }
`
/** Something that only adds light and writes no depth. */
export const glowing = <U extends Record<string, IUniform>>(
  uniforms: U,
  vertexShader: string,
  fragmentShader: string,
) =>
  shine(
    new Pass({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      uniforms,
      vertexShader,
      fragmentShader,
    }),
  )

/** A static piece that comes and goes through the city's own dither, so that nothing pops: `fade(k)`, 0 none of it, 1 all of it. Add `mesh` to the group. */
export const faded = (h: Here, g: BufferGeometry) => {
  const a = new InstancedBufferAttribute(new Float32Array(1), 1)
  g.setAttribute('aFade', a)
  const mesh = h.many(g, 1)
  mesh.setMatrixAt(0, new Matrix4())
  mesh.castShadow = false
  let last = -1
  const fade = (k: number) => {
    const v = k >= 0.999 ? 0 : Math.max(1e-4, k)
    if (v === last) {
      return
    }
    last = v
    a.setX(0, v)
    a.needsUpdate = true
    mesh.visible = k > 0.001
    mesh.castShadow = k > 0.5
  }
  fade(0)
  return { mesh, fade }
}

/** The numbers of an attribute that holds floats, if it does. */
export const floats = (a: { array: ArrayLike<number> } | null | undefined): Float32Array | undefined => {
  const array = a?.array
  return array instanceof Float32Array ? array : undefined
}
