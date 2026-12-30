import { or } from '../../../../core/must'
import { BufferAttribute, BufferGeometry, Color, Sphere, Uint32BufferAttribute, Vector3 } from 'three'
import { clock, type Code, M } from './matter'

/** Puts corners down, four at a time. Everything in Build is made with it, anew every time something near it changes. */

export type V3 = [number, number, number]

/** All of them use the same list of which corners make which triangles. */
let shared = new Uint32BufferAttribute(new Uint32Array(0), 1)
const indexFor = (quads: number) => {
  if (shared.count < quads * 6) {
    const n = Math.max(20000, Math.ceil(quads * 1.5))
    const a = new Uint32Array(n * 6)
    for (let i = 0; i < n; i++) {
      const [o, v] = [i * 6, i * 4]
      a[o] = v
      a[o + 1] = v + 1
      a[o + 2] = v + 2
      a[o + 3] = v
      a[o + 4] = v + 2
      a[o + 5] = v + 3
    }
    shared = new Uint32BufferAttribute(a, 1)
  }
  return shared
}

const L: [V3, V3, V3, V3] = [
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
]
const WHOLE: [number, number, number, number, number, number, number, number] = [0, 0, 1, 0, 1, 1, 0, 1]
/** What comes out: corners, in the world's own places. */
export class Clay {
  n = 0
  pos = new Float32Array(3 * 4096)
  nor = new Int8Array(4 * 4096)
  col = new Uint8Array(4 * 4096)
  uv = new Float32Array(2 * 4096)
  piv = new Float32Array(4 * 4096)
  room(more: number) {
    if ((this.n + more) * 3 <= this.pos.length) return
    const n = Math.max(this.n + more, Math.floor((this.pos.length / 3) * 1.8))
    const grow = <T extends Float32Array | Int8Array | Uint8Array>(a: T, k: number): T => {
      const b = new (a.constructor as new (n: number) => T)(n * k)
      b.set(a.subarray(0, this.n * k) as never)
      return b
    }
    this.pos = grow(this.pos, 3)
    this.nor = grow(this.nor, 4)
    this.col = grow(this.col, 4)
    this.uv = grow(this.uv, 2)
    this.piv = grow(this.piv, 4)
  }
  geometry(still = false): BufferGeometry {
    const g = new BufferGeometry()
    const { n } = this
    g.setAttribute('position', new BufferAttribute(this.pos.slice(0, n * 3), 3))
    g.setAttribute('aNor', new BufferAttribute(this.nor.slice(0, n * 4), 4, true))
    g.setAttribute('aCol', new BufferAttribute(this.col.slice(0, n * 4), 4, true))
    g.setAttribute('aUv', new BufferAttribute(this.uv.slice(0, n * 2), 2))
    if (!still) g.setAttribute('aPiv', new BufferAttribute(this.piv.slice(0, n * 4), 4))
    g.setIndex(indexFor(n / 4))
    g.setDrawRange(0, (n / 4) * 6)
    g.boundingSphere = this.ball()
    return g
  }
  /** One copy is enough: from now on it is the same as what is drawn. */
  share(g: BufferGeometry) {
    this.pos = g.getAttribute('position').array as Float32Array<ArrayBuffer>
    this.nor = g.getAttribute('aNor').array as Int8Array<ArrayBuffer>
    this.col = g.getAttribute('aCol').array as Uint8Array<ArrayBuffer>
    this.uv = g.getAttribute('aUv').array as Float32Array<ArrayBuffer>
    this.piv = new Float32Array(0)
  }
  ball() {
    const lo = new Vector3(Infinity, Infinity, Infinity)
    const hi = new Vector3(-Infinity, -Infinity, -Infinity)
    for (let i = 0; i < this.n * 3; i += 3) {
      lo.x = Math.min(lo.x, this.pos[i]!)
      hi.x = Math.max(hi.x, this.pos[i]!)
      lo.y = Math.min(lo.y, this.pos[i + 1]!)
      hi.y = Math.max(hi.y, this.pos[i + 1]!)
      lo.z = Math.min(lo.z, this.pos[i + 2]!)
      hi.z = Math.max(hi.z, this.pos[i + 2]!)
    }
    return this.n
      ? new Sphere(lo.clone().add(hi).multiplyScalar(0.5), lo.distanceTo(hi) / 2 + 0.2)
      : new Sphere(new Vector3(), 0)
  }
  /** Everything of another one as well. `still`: grown up. */
  take(o: { n: number; pos: Float32Array; nor: Int8Array; col: Uint8Array; uv: Float32Array }) {
    this.room(o.n)
    const { n } = this
    this.pos.set(o.pos.subarray(0, o.n * 3), n * 3)
    this.nor.set(o.nor.subarray(0, o.n * 4), n * 4)
    this.col.set(o.col.subarray(0, o.n * 4), n * 4)
    this.uv.set(o.uv.subarray(0, o.n * 2), n * 2)
    this.n += o.n
  }
}

const known = new Map<string, [number, number, number]>()
const _c = new Color()
/** A color as it is written, in three bytes. */
const rgb = (c: string): [number, number, number] => {
  let v = known.get(c)
  if (!v) {
    const h = _c.set(c).getHex()
    known.set(c, (v = [(h >> 16) & 255, (h >> 8) & 255, h & 255]))
  }
  return v
}
export const hash = (a: number, b = 0) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return v - Math.floor(v)
}

/** When every piece of a thing was born, by its name. What was there before stays as it is; what is new grows. */
export type Births = Map<string, number>

export interface Range {
  key: string
  from: number
  to: number
}

export class Mason {
  /** Where the current axes sit: three columns and a place. */
  private f = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]
  private stack: Array<Array<number>> = []
  private c: [number, number, number] = [255, 255, 255]
  private m = 0
  private p: [number, number, number, number] = [0, 0, 0, 0]
  private up = 0
  /** Bends everything a little, in the axes of the whole thing. */
  bend: ((p: V3, out: V3) => void) | null = null
  readonly ranges: Array<Range> = []
  readonly seen = new Set<string>()
  /** In front of every name: two houses in one do not share them. */
  tag = ''
  /** Fewer corners: it is far away. */
  coarse = false
  /** It snows here, and it stays. */
  snow = 0
  /** Smoke, light, water, seats: whatever lives on it wants to know where. */
  readonly marks: Array<{ kind: string; at: V3; dir: number; more?: number | undefined }> = []
  readonly out: Clay
  readonly births: Births
  readonly now: number
  readonly rush: number
  constructor(out: Clay, births: Births, now = clock.value, rush = 0) {
    this.out = out
    this.births = births
    this.now = now
    this.rush = rush
  }

  // ---------------------------------------------------------------- where
  /** Everything put down in `fn` is in axes of its own: moved, then turned about up. */
  at(x: number, y: number, z: number, turn: number, fn: () => void) {
    const f = this.f
    this.stack.push(f)
    const [c, s] = [Math.cos(turn), Math.sin(turn)]
    this.f = [
      f[0]! * c + f[3]! * s,
      f[1]! * c + f[4]! * s,
      f[2]! * c + f[5]! * s,
      -f[0]! * s + f[3]! * c,
      -f[1]! * s + f[4]! * c,
      -f[2]! * s + f[5]! * c,
      f[6]!,
      f[7]!,
      f[8]!,
      f[0]! * x + f[3]! * y + f[6]! * z + f[9]!,
      f[1]! * x + f[4]! * y + f[7]! * z + f[10]!,
      f[2]! * x + f[5]! * y + f[8]! * z + f[11]!,
    ]
    fn()
    this.f = this.stack.pop()!
  }
  /** In axes given by where x, y and z go. */
  on(o: V3, x: V3, y: V3, z: V3, fn: () => void) {
    const f = this.f
    this.stack.push(f)
    const d = (v: V3): V3 => [
      f[0]! * v[0] + f[3]! * v[1] + f[6]! * v[2],
      f[1]! * v[0] + f[4]! * v[1] + f[7]! * v[2],
      f[2]! * v[0] + f[5]! * v[1] + f[8]! * v[2],
    ]
    const q = d(o)
    this.f = [...d(x), ...d(y), ...d(z), q[0] + f[9]!, q[1] + f[10]!, q[2] + f[11]!]
    fn()
    this.f = this.stack.pop()!
  }
  /** The first axes: of the whole thing, before the bend. */
  base: { x: number; y: number; z: number; c: number; s: number } = { x: 0, y: 0, z: 0, c: 1, s: 0 }
  world(p: V3): V3 {
    const f = this.f
    const q: V3 = [
      f[0]! * p[0] + f[3]! * p[1] + f[6]! * p[2] + f[9]!,
      f[1]! * p[0] + f[4]! * p[1] + f[7]! * p[2] + f[10]!,
      f[2]! * p[0] + f[5]! * p[1] + f[8]! * p[2] + f[11]!,
    ]
    if (this.bend) this.bend(q, q)
    const b = this.base
    return [b.x + q[0] * b.c - q[1] * b.s, b.y + q[0] * b.s + q[1] * b.c, b.z + q[2]]
  }
  private mine = new Float64Array(12)
  private bent: V3 = [0, 0, 0]
  private ofF: unknown = null
  private ofB: unknown = null
  /** Both in one: where it is, and where the whole thing is. */
  private whole() {
    const { f, base: b, mine: m } = this
    if (this.ofF === f && this.ofB === b) return m
    this.ofF = f
    this.ofB = b
    for (let i = 0; i < 12; i += 3) {
      m[i] = f[i]! * b.c - f[i + 1]! * b.s
      m[i + 1] = f[i]! * b.s + f[i + 1]! * b.c
      m[i + 2] = f[i + 2]!
    }
    m[9]! += b.x
    m[10]! += b.y
    m[11]! += b.z
    return m
  }
  // ---------------------------------------------------------------- what of
  of(code: Code, color: string, shade = 1) {
    const c = rgb(color)
    this.c = shade === 1 ? c : [Math.min(255, c[0] * shade), Math.min(255, c[1] * shade), Math.min(255, c[2] * shade)]
    this.m = code
    return this
  }
  /** Raw numbers instead of a color, for glass. */
  raw(code: Code, a: number, b: number, c = 0) {
    this.c = [a * 255, b * 255, c * 255]
    this.m = code
    return this
  }
  /** What comes now belongs together under this name, and grows from this place once it is new. `tall`: it rises instead of swelling. */
  piece(key: string, x: number, y: number, z: number, delay = 0, tall = false) {
    this.close()
    if (this.tag) key = this.tag + key
    this.seen.add(key)
    let born = this.births.get(key)
    if (born === undefined) {
      born = this.rush < 0 ? 0 : this.now + delay * or(this.rush, 1)
      this.births.set(key, born)
    }
    const grown = born === 0 || this.now - born > 0.6
    const w = grown ? [0, 0, 0] : this.world([x, y, z])
    this.p = [w[0]!, w[1]!, w[2]!, grown ? 0 : born]
    this.up = tall ? 127 : 0
    this.ranges.push({ key, from: this.out.n, to: -1 })
  }
  close() {
    const r = this.ranges[this.ranges.length - 1]
    if (r && r.to < 0) r.to = this.out.n
  }

  // ---------------------------------------------------------------- corners
  /** Four corners, anticlockwise from outside, with their places in the pattern. */
  quad(
    a: V3,
    b: V3,
    c: V3,
    d: V3,
    uv: [number, number, number, number, number, number, number, number],
    n?: V3 | [V3, V3, V3, V3],
  ) {
    // The innermost of everything, a hundred thousand times a house: nothing is made here that has to be thrown away.
    const o = this.out
    if (o.n * 3 + 12 > o.pos.length) o.room(4)
    const m = this.whole()
    const { pos, nor, col, uv: tex, piv } = o
    const { c: ink, p: root, m: code, up, bend, base, f: h, bent: t } = this
    const i = o.n
    let x: number, y: number, z: number
    const four = n !== undefined && typeof n[0] !== 'number'
    if (n === undefined) {
      const ux = c[0] - a[0],
        uy = c[1] - a[1],
        uz = c[2] - a[2]
      const vx = d[0] - b[0],
        vy = d[1] - b[1],
        vz = d[2] - b[2]
      x = uy * vz - uz * vy
      y = uz * vx - ux * vz
      z = ux * vy - uy * vx
    } else {
      x = n[0] as number
      y = n[1] as number
      z = n[2] as number
    }
    let nx = 0,
      ny = 0,
      nz = 0
    for (let k = 0; k < 4; k++) {
      const q = k === 0 ? a : k === 1 ? b : k === 2 ? c : d
      const w = i + k
      const p3 = w * 3,
        p4 = w * 4
      if (bend) {
        const e = q[0],
          f = q[1],
          g = q[2]
        t[0] = h[0]! * e + h[3]! * f + h[6]! * g + h[9]!
        t[1] = h[1]! * e + h[4]! * f + h[7]! * g + h[10]!
        t[2] = h[2]! * e + h[5]! * f + h[8]! * g + h[11]!
        bend(t, t)
        pos[p3] = base.x + t[0] * base.c - t[1] * base.s
        pos[p3 + 1] = base.y + t[0] * base.s + t[1] * base.c
        pos[p3 + 2] = base.z + t[2]
      } else {
        const e = q[0],
          f = q[1],
          g = q[2]
        pos[p3] = m[0]! * e + m[3]! * f + m[6]! * g + m[9]!
        pos[p3 + 1] = m[1]! * e + m[4]! * f + m[7]! * g + m[10]!
        pos[p3 + 2] = m[2]! * e + m[5]! * f + m[8]! * g + m[11]!
      }
      if (four) {
        const e = (n as [V3, V3, V3, V3])[k]!
        x = e[0]
        y = e[1]
        z = e[2]
      }
      if (four || k === 0) {
        nx = m[0]! * x + m[3]! * y + m[6]! * z
        ny = m[1]! * x + m[4]! * y + m[7]! * z
        nz = m[2]! * x + m[5]! * y + m[8]! * z
        const l = 127 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1)
        nx *= l
        ny *= l
        nz *= l
      }
      nor[p4] = nx
      nor[p4 + 1] = ny
      nor[p4 + 2] = nz
      nor[p4 + 3] = up
      col[p4] = ink[0]
      col[p4 + 1] = ink[1]
      col[p4 + 2] = ink[2]
      col[p4 + 3] = code
      tex[w * 2] = uv[k * 2]!
      tex[w * 2 + 1] = uv[k * 2 + 1]!
      piv[p4] = root[0]
      piv[p4 + 1] = root[1]
      piv[p4 + 2] = root[2]
      piv[p4 + 3] = root[3]
    }
    o.n += 4
    return this
  }
  /** A flat piece: the pattern runs from the first corner to the second, and on to the last. `u`, `v`: where it starts. */
  flat(a: V3, b: V3, c: V3, d: V3, u = 0, v = 0, n?: V3 | [V3, V3, V3, V3]) {
    const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const w2 = Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2])
    const h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2])
    const h2 = Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2])
    const mid = (w - w2) / 2
    return this.quad(a, b, c, d, [u, v, u + w, v, u + mid + w2, v + h2, u + mid, v + h], n)
  }
  tri(a: V3, b: V3, c: V3, u = 0, v = 0) {
    const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const h = Math.abs(c[2] - a[2]) || w * 0.7
    return this.quad(a, b, c, c, [u, v, u + w, v, u + w / 2, v + h, u + w / 2, v + h])
  }
  /** A box on its foot, x and y its middle. `tip`: how much narrower at the top; grain along the longest side. `open`: without a bottom. */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, tip = 0, open = false, u = 0) {
    const [a, b] = [sx / 2, sy / 2]
    const [p, q] = [a * (1 - tip), b * (1 - tip)]
    const t = z + sz
    const v: Array<V3> = [
      [x - a, y - b, z],
      [x + a, y - b, z],
      [x + a, y + b, z],
      [x - a, y + b, z],
      [x - p, y - q, t],
      [x + p, y - q, t],
      [x + p, y + q, t],
      [x - p, y + q, t],
    ]
    const tall = sz > sx && sz > sy
    const side = (i: number, j: number, w: number) =>
      tall && this.m === M.wood
        ? this.quad(v[i]!, v[j]!, v[j + 4]!, v[i + 4]!, [z + u, 0, z + u, w, t + u, w, t + u, 0])
        : this.quad(v[i]!, v[j]!, v[j + 4]!, v[i + 4]!, [u, z, u + w, z, u + w, t, u, t])
    side(0, 1, sx)
    side(1, 2, sy)
    side(2, 3, sx)
    side(3, 0, sy)
    const wide = sx >= sy
    this.quad(
      v[4]!,
      v[5]!,
      v[6]!,
      v[7]!,
      wide ? [u, 0, u + sx, 0, u + sx, sy, u, sy] : [u, 0, u, sx, u + sy, sx, u + sy, 0],
    )
    if (!open)
      this.quad(
        v[3]!,
        v[2]!,
        v[1]!,
        v[0]!,
        wide ? [u, 0, u + sx, 0, u + sx, sy, u, sy] : [u, 0, u, sx, u + sy, sx, u + sy, 0],
      )
    return this
  }
  /** A beam from one place to another, `w` wide and `h` high as seen along it. */
  bar(a: V3, b: V3, w: number, h = w, up: V3 = [0, 0, 1], ends = true) {
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const l = Math.hypot(...d) || 1e-6
    d[0] /= l
    d[1] /= l
    d[2] /= l
    if (Math.abs(d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) > 0.98) up = [0, 1, 0.01]
    let s: V3 = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]]
    const k = Math.hypot(...s) || 1
    s = [s[0] / k, s[1] / k, s[2] / k]
    const t: V3 = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]]
    const c = (o: V3, i: number, j: number): V3 => [
      o[0] + s[0] * w * i + t[0] * h * j,
      o[1] + s[1] * w * i + t[1] * h * j,
      o[2] + s[2] * w * i + t[2] * h * j,
    ]
    const u = hash(a[0] * 3 + b[2], a[1] * 5 + b[0]) * 9
    const ring = [
      [-0.5, -0.5],
      [0.5, -0.5],
      [0.5, 0.5],
      [-0.5, 0.5],
    ]
    for (let i = 0; i < 4; i++) {
      const [p, q] = [ring[i]!, ring[(i + 1) % 4]!]
      const e = i % 2 ? h : w
      this.quad(c(a, p[0]!, p[1]!), c(a, q[0]!, q[1]!), c(b, q[0]!, q[1]!), c(b, p[0]!, p[1]!), [
        u,
        i,
        u,
        i + e,
        u + l,
        i + e,
        u + l,
        i,
      ])
    }
    if (ends) {
      this.quad(c(b, -0.5, -0.5), c(b, 0.5, -0.5), c(b, 0.5, 0.5), c(b, -0.5, 0.5), [0, 0, w, 0, w, h, 0, h])
      this.quad(c(a, -0.5, 0.5), c(a, 0.5, 0.5), c(a, 0.5, -0.5), c(a, -0.5, -0.5), [0, 0, w, 0, w, h, 0, h])
    }
    return this
  }
  /** Turned on a lathe: radius and height, from the foot up. */
  lathe(
    x: number,
    y: number,
    z: number,
    line: Array<[number, number]>,
    n = 12,
    cap = true,
    sharp = false,
    from = 0,
    to = Math.PI * 2,
  ) {
    if (line.length < 2) return this
    if (this.coarse) n = Math.max(6, Math.round(n * 0.6))
    let v = 0
    const full = to - from > 6.28
    for (let i = 0; i + 1 < line.length; i++) {
      const [[r0, h0], [r1, h1]] = [line[i]!, line[i + 1]!]
      const l = Math.hypot(r1 - r0, h1 - h0)
      const [nr, nz] = l ? [(h1 - h0) / l, (r0 - r1) / l] : [1, 0]
      const big = Math.max(r0, r1)
      for (let k = 0; k < n; k++) {
        const [a, b] = [from + (k / n) * (to - from), from + ((k + 1) / n) * (to - from)]
        const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)]
        const g = (a + b) / 2
        const norm: [V3, V3, V3, V3] = sharp
          ? [
              [Math.cos(g) * nr, Math.sin(g) * nr, nz],
              [Math.cos(g) * nr, Math.sin(g) * nr, nz],
              [Math.cos(g) * nr, Math.sin(g) * nr, nz],
              [Math.cos(g) * nr, Math.sin(g) * nr, nz],
            ]
          : [
              [ca * nr, sa * nr, nz],
              [cb * nr, sb * nr, nz],
              [cb * nr, sb * nr, nz],
              [ca * nr, sa * nr, nz],
            ]
        this.quad(
          [x + ca * r0, y + sa * r0, z + h0],
          [x + cb * r0, y + sb * r0, z + h0],
          [x + cb * r1, y + sb * r1, z + h1],
          [x + ca * r1, y + sa * r1, z + h1],
          [
            a * big,
            v + (v ? 0 : h0),
            b * big,
            v + (v ? 0 : h0),
            b * big,
            v + (v ? 0 : h0) + l,
            a * big,
            v + (v ? 0 : h0) + l,
          ],
          norm,
        )
      }
      v += l + (v ? 0 : h0)
    }
    const [r, h] = line[line.length - 1]!
    if (cap && r > 0.001 && full)
      for (let k = 0; k < n; k += 2) {
        const p = (i: number): V3 => {
          const a = ((i % n) / n) * Math.PI * 2
          return [x + Math.cos(a) * r, y + Math.sin(a) * r, z + h]
        }
        const [a, b, c] = [p(k), p(k + 1), p(k + 2)]
        this.quad([x, y, z + h], a, b, c, [0, 0, a[0] - x, a[1] - y, b[0] - x, b[1] - y, c[0] - x, c[1] - y], [0, 0, 1])
      }
    return this
  }
  /** Something round: a ball squeezed to size, lumpy if you like. */
  ball(x: number, y: number, z: number, rx: number, ry = rx, rz = rx, lumps = 0, seed = 0, n = 7) {
    const [m, k] = this.coarse ? [3, 5] : [Math.max(3, Math.round(n * 0.62)), n]
    const at = (i: number, j: number): V3 => {
      const [a, b] = [(j / k) * Math.PI * 2, (i / m) * Math.PI]
      const q = 1 + lumps * (hash(Math.round(i * 7 + (j % k) * 13), seed) - 0.5) * (i && i < m ? 1 : 0)
      return [Math.cos(a) * Math.sin(b) * q, Math.sin(a) * Math.sin(b) * q, -Math.cos(b) * q]
    }
    const put = (v: V3): V3 => [x + v[0] * rx, y + v[1] * ry, z + v[2] * rz]
    const nn = (v: V3): V3 => [v[0] / rx, v[1] / ry, v[2] / rz]
    for (let i = 0; i < m; i++)
      for (let j = 0; j < k; j++) {
        const [a, b, c, d] = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]
        this.quad(
          put(a),
          put(b),
          put(c),
          put(d),
          [j, i, j + 1, i, j + 1, i + 1, j, i + 1],
          [nn(a), nn(b), nn(c), nn(d)],
        )
      }
    return this
  }
  /** Leaves in a heap: each its own corners, all of them lit like the ball they make. */
  leaves(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    n: number,
    size: number,
    seed: number,
    colors: Array<string>,
    code: Code = M.leaf,
  ) {
    if (this.coarse) {
      n = Math.ceil(n * 0.35)
      size *= 1.6
    }
    for (let i = 0; i < n; i++) {
      const a = hash(i, seed) * 6.283,
        b = Math.acos(hash(i, seed + 1) * 2 - 1),
        q = 0.72 + 0.32 * hash(i, seed + 2)
      const o: V3 = [Math.cos(a) * Math.sin(b), Math.sin(a) * Math.sin(b), Math.cos(b)]
      this.leaf(
        [x + o[0] * rx * q, y + o[1] * ry * q, z + o[2] * rz * q],
        o,
        size * (0.75 + 0.5 * hash(i, seed + 3)),
        hash(i, seed + 4) * 6.283,
        colors[Math.floor(hash(i, seed + 5) * colors.length)]!,
        code,
        0.8 + 0.4 * hash(i, seed + 6),
      )
    }
    return this
  }
  /** One leaf that lies more or less across `n`. */
  leaf(p: V3, n: V3, s: number, spin: number, color: string, code: Code = M.leaf, shade = 1) {
    this.of(code, color, shade)
    const up = Math.abs(n[2]) > 0.9
    let tx = up ? 0 : n[1],
      ty = up ? n[2] : -n[0],
      tz = up ? -n[1] : 0
    const l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1
    tx /= l
    ty /= l
    tz /= l
    const bx = n[1] * tz - n[2] * ty,
      by = n[2] * tx - n[0] * tz,
      bz = n[0] * ty - n[1] * tx
    const c = Math.cos(spin) * s,
      d = Math.sin(spin) * s
    const at = (o: V3, u: number, v: number, w: number) => {
      const e = u * c - v * d,
        f = u * d + v * c,
        g = w * s
      o[0] = p[0] + tx * e + bx * f + n[0] * g
      o[1] = p[1] + ty * e + by * f + n[1] * g
      o[2] = p[2] + tz * e + bz * f + n[2] * g
    }
    at(L[0], 0, -0.6, 0)
    at(L[1], 0.42, 0, 0.35)
    at(L[2], 0, 0.6, 0.1)
    at(L[3], -0.42, 0, 0.35)
    this.quad(L[0], L[1], L[2], L[3], WHOLE, n)
  }
  /** Somebody wants to know where this is: smoke, a lamp, a perch. */
  mark(kind: string, p: V3, dir = 0, more?: number) {
    this.marks.push({ kind, at: this.world(p), dir: dir + Math.atan2(this.base.s, this.base.c), more })
  }
}
