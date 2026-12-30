/* The shape builder the bridge kinds draw with: one `Model` is a bridge, or its moving part, made of boxes, beams and rounds in the kit's materials. */
import { must, or } from '../../../core/must'
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  type ColorRepresentation,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  ShapeUtils,
  Sphere,
  Vector2,
} from 'three'
import { lamp, MATTE, type Materials, type Style } from '../render/kit'

export type V3 = [number, number, number]
/** A vector made of one number for each axis. */
const axes = (of: (axis: number) => number): V3 => [of(0), of(1), of(2)]
export type V2 = [number, number]

const known = new Map<ColorRepresentation, Color>()
const paint = (c: ColorRepresentation) => known.get(c) ?? (known.set(c, new Color(c)), must(known.get(c)))
const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V3): V3 => {
  const l = or(Math.hypot(...a), 1)
  return [a[0] / l, a[1] / l, a[2] / l]
}
export const mix = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]
const area = (p: Array<V2>) =>
  p.reduce((s, [x, y], i) => {
    const [u, v] = p[(i + 1) % p.length]!
    return s + x * v - u * y
  }, 0) / 2
/** A round section with `n` corners. */
export const round = (r: number, n = 6): Array<V2> =>
  Array.from({ length: n }, (_, i): V2 => [
    Math.cos(((i + 0.5) / n) * Math.PI * 2) * r,
    Math.sin(((i + 0.5) / n) * Math.PI * 2) * r,
  ])
/** A square one: how wide, and how high. */
export const flat = (w: number, h: number): Array<V2> => [
  [-w / 2, -h / 2],
  [w / 2, -h / 2],
  [w / 2, h / 2],
  [-w / 2, h / 2],
]
/** An I-beam. */
export const beam = (w: number, h: number, t = 0.03): Array<V2> => [
  [-w / 2, -h / 2],
  [w / 2, -h / 2],
  [w / 2, t - h / 2],
  [t / 2, t - h / 2],
  [t / 2, h / 2 - t],
  [w / 2, h / 2 - t],
  [w / 2, h / 2],
  [-w / 2, h / 2],
  [-w / 2, h / 2 - t],
  [-t / 2, h / 2 - t],
  [-t / 2, t - h / 2],
  [-w / 2, t - h / 2],
]

interface Sweep {
  /** Shade it round. */ soft?: boolean | undefined
  /** No ends. */ open?: boolean | undefined
  up?: V3 | undefined
  size?: ((t: number) => number) | undefined
}
const lot = () => ({
  pos: new Array<number>(),
  nor: new Array<number>(),
  col: new Array<number>(),
  sty: new Array<number>(),
})

/**
 * One bridge, or the part of it that moves, as a single shape: x along the way, y to the left, z up from the deck at its ends.
 * It is drawn with the material of the kit, so stone is stone and lamps are lamps, in one draw.
 */
export class Model {
  private readonly big = lot()
  private readonly small = lot()
  private on = this.big
  private place: Matrix4 | null = null
  get corners() {
    return (this.big.pos.length + this.small.pos.length) / 3
  }
  /** Bits that only show from close by. */
  near(draw: () => void) {
    const was = this.on
    this.on = this.small
    draw()
    this.on = was
    return this
  }
  /** The same, but standing somewhere else and turned about z. */
  at(x: number, y: number, z: number, turn: number, draw: () => void) {
    const was = this.place
    const here = new Matrix4().makeRotationZ(turn).setPosition(x, y, z)
    this.place = was ? was.clone().multiply(here) : here
    draw()
    this.place = was
    return this
  }
  private put(p: V3, n: V3, c: Color, s: Readonly<Style>) {
    const { on, place } = this
    if (place) {
      const e = place.elements
      on.pos.push(e[0] * p[0] + e[4] * p[1] + e[12], e[1] * p[0] + e[5] * p[1] + e[13], p[2] + e[14])
      on.nor.push(e[0] * n[0] + e[4] * n[1], e[1] * n[0] + e[5] * n[1], n[2])
    } else {
      on.pos.push(p[0], p[1], p[2])
      on.nor.push(n[0], n[1], n[2])
    }
    on.col.push(c.r, c.g, c.b)
    on.sty.push(s[0], s[1], s[2], s[3])
  }
  tri(a: V3, b: V3, c: V3, color: ColorRepresentation, style: Readonly<Style> = MATTE, na?: V3, nb?: V3, nc?: V3) {
    const n = na && nb && nc ? null : unit(cross(minus(b, a), minus(c, a)))
    const k = paint(color)
    this.put(a, na ?? must(n, 'n'), k, style)
    this.put(b, nb ?? must(n, 'n'), k, style)
    this.put(c, nc ?? must(n, 'n'), k, style)
    return this
  }
  /** Corners anticlockwise, seen from outside. */
  quad(a: V3, b: V3, c: V3, d: V3, color: ColorRepresentation, style: Readonly<Style> = MATTE) {
    return this.tri(a, b, c, color, style).tri(a, c, d, color, style)
  }
  box(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    color: ColorRepresentation,
    style: Readonly<Style> = MATTE,
  ) {
    const v = (i: number): V3 => [(i & 1) !== 0 ? x1 : x0, (i & 2) !== 0 ? y1 : y0, (i & 4) !== 0 ? z1 : z0]
    for (const [a, b, c, d] of [
      [0, 2, 3, 1],
      [4, 5, 7, 6],
      [0, 1, 5, 4],
      [2, 6, 7, 3],
      [0, 4, 6, 2],
      [1, 3, 7, 5],
    ] as const) {
      this.quad(v(a), v(b), v(c), v(d), color, style)
    }
    return this
  }
  /** A section pulled along a line. The section has its first number to the left of the way and its second up. */
  sweep(way: Array<V3>, section: Array<V2>, color: ColorRepresentation, style: Readonly<Style> = MATTE, o: Sweep = {}) {
    const n = section.length
    const k = paint(color)
    const rings = way.map((p, i) => {
      const t = unit(minus(way[Math.min(way.length - 1, i + 1)]!, way[Math.max(0, i - 1)]!))
      const u = unit(cross(o.up ?? (Math.abs(t[2]) > 0.96 ? [-1, 0, 0] : [0, 0, 1]), t))
      const v = cross(t, u)
      const s = o.size?.(i / (way.length - 1)) ?? 1
      return {
        t,
        p: section.map(([a, b]): V3 => axes((d) => p[d]! + (u[d]! * a + v[d]! * b) * s)),
        n: section.map(([a, b]): V3 => unit(axes((d) => u[d]! * a + v[d]! * b))),
      }
    })
    for (let i = 0; i + 1 < rings.length; i++) {
      for (let j = 0; j < n; j++) {
        const e = (j + 1) % n
        const [a, b] = [rings[i]!, rings[i + 1]!]
        if (o.soft) {
          for (const [r, q] of [
            [a, j],
            [a, e],
            [b, e],
            [a, j],
            [b, e],
            [b, j],
          ] as const) {
            this.put(r.p[q]!, r.n[q]!, k, style)
          }
        } else {
          this.quad(a.p[j]!, a.p[e]!, b.p[e]!, b.p[j]!, color, style)
        }
      }
    }
    if (o.open) {
      return this
    }
    // The ends, cut square. A section may have hollows, so it is cut into triangles properly.
    const cut = ShapeUtils.triangulateShape(
      section.map(([a, b]) => new Vector2(a, b)),
      [],
    )
    const [s, e] = [rings[0]!, rings[rings.length - 1]!]
    const back: V3 = [-s.t[0], -s.t[1], -s.t[2]]
    for (const [a = 0, b = 0, c = 0] of cut) {
      this.tri(s.p[a]!, s.p[c]!, s.p[b]!, color, style, back, back, back)
      this.tri(e.p[a]!, e.p[b]!, e.p[c]!, color, style, e.t, e.t, e.t)
    }
    return this
  }
  bar(a: V3, b: V3, w: number, h: number, color: ColorRepresentation, style: Readonly<Style> = MATTE, up?: V3) {
    return this.sweep([a, b], flat(w, h), color, style, { up })
  }
  rod(a: V3, b: V3, r: number, color: ColorRepresentation, style: Readonly<Style> = MATTE, n = 6) {
    return this.sweep([a, b], round(r, n), color, style, { soft: true, open: r < 0.045 })
  }
  tube(way: Array<V3>, r: number, color: ColorRepresentation, style: Readonly<Style> = MATTE, n = 6) {
    return this.sweep(way, round(r, n), color, style, { soft: true, open: r < 0.045 })
  }
  /** Round, and narrower at one end. */
  cone(a: V3, b: V3, r0: number, r1: number, color: ColorRepresentation, style: Readonly<Style> = MATTE, n = 12) {
    return this.sweep([a, b], round(1, n), color, style, { soft: true, size: (t) => r0 + (r1 - r0) * t })
  }
  /** Something cut out of plate: an outline in x and z, holes in it, and how far it goes from right to left. */
  slab(
    outline: Array<V2>,
    y0: number,
    y1: number,
    color: ColorRepresentation,
    style: Readonly<Style> = MATTE,
    o: {
      holes?: Array<Array<V2>> | undefined
      edge?: ColorRepresentation | undefined
      edgeStyle?: Readonly<Style> | undefined
      inside?: ColorRepresentation | undefined
      soft?: number | undefined
    } = {},
  ) {
    const loops = [outline, ...(o.holes ?? [])].map((l, i) => (area(l) > 0 === (i === 0) ? l : [...l].reverse()))
    const v = loops.map((l) => l.map(([x, z]) => new Vector2(x, z)))
    const all = loops.flat()
    const [front, back]: [V3, V3] = [
      [0, -1, 0],
      [0, 1, 0],
    ]
    for (const [a = 0, b = 0, c = 0] of ShapeUtils.triangulateShape(v[0]!, v.slice(1))) {
      const [p, q, r] = [all[a]!, all[b]!, all[c]!]
      const ccw = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0
      const [s, t] = ccw ? [q, r] : [r, q]
      this.tri([p[0], y0, p[1]], [s[0], y0, s[1]], [t[0], y0, t[1]], color, style, front, front, front)
      this.tri([p[0], y1, p[1]], [t[0], y1, t[1]], [s[0], y1, s[1]], color, style, back, back, back)
    }
    const soft = o.soft ?? 0.86
    loops.forEach((l, i) => {
      const c = i !== 0 && o.inside !== undefined ? o.inside : (o.edge ?? color)
      const out = l.map(([x, z], j): V3 => {
        const [u, w] = l[(j + 1) % l.length]!
        return unit([w - z, 0, x - u])
      })
      l.forEach(([x, z], j) => {
        const e = (j + 1) % l.length
        const [u, w] = l[e]!
        const [n, was, next] = [out[j]!, out[(j + l.length - 1) % l.length]!, out[e]!]
        const blend = (m: V3) => (n[0] * m[0] + n[2] * m[2] > soft ? unit([n[0] + m[0], 0, n[2] + m[2]]) : n)
        const [na, nb] = [blend(was), blend(next)]
        this.tri([x, y0, z], [x, y1, z], [u, y1, w], c, o.edgeStyle ?? style, na, na, nb)
        this.tri([x, y0, z], [u, y1, w], [u, y0, w], c, o.edgeStyle ?? style, na, nb, nb)
      })
    })
    return this
  }
  /** The same across the way: an outline in y and z, from `x0` to `x1`. */
  across(
    outline: Array<V2>,
    x0: number,
    x1: number,
    color: ColorRepresentation,
    style: Readonly<Style> = MATTE,
    o: Parameters<Model['slab']>[5] = {},
  ) {
    return this.at(0, 0, 0, Math.PI / 2, () => this.slab(outline, -x1, -x0, color, style, o))
  }
  ball(x: number, y: number, z: number, r: number, color: ColorRepresentation, style: Readonly<Style> = MATTE, n = 6) {
    const k = paint(color)
    const m = Math.max(3, n >> 1)
    const at = (i: number, j: number): V3 => {
      const [a, b] = [(i / m - 0.5) * Math.PI, (j / n) * Math.PI * 2]
      return [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)]
    }
    const put = (q: V3) => this.put([x + q[0] * r, y + q[1] * r, z + q[2] * r], q, k, style)
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < n; j++) {
        const [a, b, c, d] = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]
        if (i !== 0) {
          put(a)
          put(b)
          put(c)
        }
        if (i + 1 < m) {
          put(a)
          put(c)
          put(d)
        }
      }
    }
    return this
  }
  /** A light, and a small one shows from further off than a small thing would. */
  bulb(x: number, y: number, z: number, r = 0.05, color = '#ffe2a8', night = 5, always = 0.1) {
    return this.ball(x, y, z, r, color, lamp(night, always), 6)
  }

  /**
   * Nothing that stands on the deck goes past its ends, where the road goes on: what lies wholly beyond is left out and what
   * crosses is cut flush. Only what is low enough for a vehicle to meet, above the deck and not yet under a roof.
   */
  trim(long: number, above = 0.03, below = 0.8) {
    for (const l of [this.big, this.small]) {
      const keep = lot()
      for (let i = 0; i + 2 < l.pos.length / 3; i += 3) {
        const z = [2, 5, 8].map((k) => l.pos[i * 3 + k]!)
        const u = [0, 3, 6].map((k) => l.pos[i * 3 + k]!)
        const cut = Math.max(...z) > above && Math.min(...z) < below && u.some((v) => v < 0 || v > long)
        if (cut && (u.every((v) => v <= 0) || u.every((v) => v >= long))) {
          continue
        }
        for (let k = 0; k < 9; k++) {
          keep.pos.push(cut && k % 3 === 0 ? Math.min(long, Math.max(0, l.pos[i * 3 + k]!)) : l.pos[i * 3 + k]!)
        }
        for (let k = 0; k < 9; k++) {
          keep.nor.push(l.nor[i * 3 + k]!)
        }
        for (let k = 0; k < 9; k++) {
          keep.col.push(l.col[i * 3 + k]!)
        }
        for (let k = 0; k < 12; k++) {
          keep.sty.push(l.sty[i * 4 + k]!)
        }
      }
      Object.assign(l, keep)
    }
    return this
  }

  /** As something to draw. Only what is big comes first, so that from afar the rest can be left out. */
  /** The corners of what is always drawn. */
  get solid(): ReadonlyArray<number> {
    return this.big.pos
  }
  /** How high it goes. */
  high() {
    let z = 0
    for (const l of [this.big, this.small]) {
      for (let i = 2; i < l.pos.length; i += 3) {
        if (l.pos[i]! > z) {
          z = l.pos[i]!
        }
      }
    }
    return z
  }
  build() {
    const { big, small } = this
    const g = new BufferGeometry()
    const set = (name: string, k: 'pos' | 'nor' | 'col' | 'sty', n: number) => {
      const a = new Float32Array(big[k].length + small[k].length)
      a.set(big[k])
      a.set(small[k], big[k].length)
      g.setAttribute(name, new BufferAttribute(a, n))
    }
    set('position', 'pos', 3)
    set('normal', 'nor', 3)
    // The kit gives every piece a color and a style; here every corner has its own.
    set('instanceColor', 'col', 3)
    set('aStyle', 'sty', 4)
    g.computeBoundingSphere()
    return { geometry: g, big: big.pos.length / 3, all: this.corners }
  }
}

/** From how far off the small bits are left out. */
const AWAY = 95

/** The thing itself, at its place or places. `base`: where it grows out of. */
export const meshOf = (model: Model, materials: Materials, at: Array<Matrix4>, base: V3, name: string) => {
  const { geometry, big, all } = model.build()
  const mesh = new InstancedMesh(geometry, materials.plain, at.length)
  at.forEach((m, i) => mesh.setMatrixAt(i, m))
  mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(at.length * 3).fill(1), 3)
  geometry.setAttribute('aBase', new InstancedBufferAttribute(new Float32Array(at.flatMap(() => [...base, 0.5])), 4))
  mesh.name = `bridge-${name}`
  mesh.receiveShadow = true
  // What moves can be anywhere round where it is now.
  mesh.boundingSphere = new Sphere()
  mesh.boundingSphere.makeEmpty()
  const one = new Sphere()
  for (const m of at) {
    mesh.boundingSphere.union(one.copy(must(geometry.boundingSphere, 'boundingSphere')).applyMatrix4(m))
  }
  const { center, radius } = mesh.boundingSphere
  if (big < all) {
    mesh.onBeforeRender = (_gl, _scene, camera) => {
      const w = camera.matrixWorld.elements
      geometry.setDrawRange(
        0,
        Math.hypot(w[12] - center.x, w[13] - center.y, w[14] - center.z) - radius > AWAY ? big : all,
      )
    }
  }
  return mesh
}
