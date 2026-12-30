import { or } from '../../../../core/must'
import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry } from 'three'

/*
 * What animals are made of. x is forward, z is up, feet at z = 0. One mesh per animal, and every corner says which part of the
 * body it belongs to and what that part turns about; `hide.ts` moves them. Lengths in play units: a person is about 0.36 tall,
 * and animals are a little larger than life, or nobody would ever see them.
 */

export type V3 = [number, number, number]
/** One color, or one for every place: how far along (0 to 1), how far up and how far to the left (-1 to 1). */
export type Coat = string | ((along: number, up: number, side: number) => string)
/** Middle of a slice, and half its width and height. */
export type Ring = [x: number, y: number, z: number, wide: number, high: number]

/** Legs are 1 to 4 (front left, front right, back left, back right), `LEGS` the many legs of a crab. */
export const [BODY, NECK, WING, FACE, TAIL, LEGS] = [0, 5, 6, 7, 8, 9]
/** Paint alpha for bare metal. */
export const STEEL = -20
export const MARKS = { patches: 1, stripes: 2, rings: 3, net: 4, spots: 5, hair: 6, wool: 7 }

/** Where the joints are, for whoever poses it. */
export interface Bones {
  /** Front and back hips along x, and their height. */
  fore: number
  hind: number
  hip: number
  neck: [number, number]
  skull: [number, number]
  nose: [number, number]
  /** The lowest the belly gets. */
  belly: number
  /** How upright a bird stands. In the air it lies flat. */
  lean?: number
}

const c_ = new Color()
const known = new Map<string, V3>()
const linear = (hex: string): V3 => {
  let c = known.get(hex)
  if (!c) {
    c_.set(hex)
    known.set(hex, (c = [c_.r, c_.g, c_.b]))
  }
  return c
}
/** Somewhere between two colors. */
export const blend = (a: string, b: string, t: number) => {
  const q = Math.round(Math.min(1, Math.max(0, t)) * 12) / 12
  return q <= 0 ? a : q >= 1 ? b : `#${new Color(a).lerp(new Color(b), q).getHexString()}`
}
/** Dark above and light below, as most of them are. */
export const under =
  (top: string, belly: string, from = -0.35, soft = 0.35): Coat =>
  (_l, up) =>
    blend(belly, top, (up - from) / soft + 0.5)

const unit = (x: number, y: number, z: number): V3 => {
  const l = or(Math.hypot(x, y, z), 1)
  return [x / l, y / l, z / l]
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

export class Clay {
  private readonly pos: Array<number> = []
  private readonly nor: Array<number> = []
  private readonly col: Array<number> = []
  private readonly joints: Array<number> = []
  private parts: Array<number> = []
  private readonly index: Array<number> = []
  part = BODY
  joint: [number, number, number, number] = [0, 0, 0, 0]
  /** Paint alpha: above 0 it glows after dark, from 2 always. */
  glow = 0
  /** What is drawn on the coat, in which color and how fine: `hide.ts` works it out for every pixel, so that it stays sharp. */
  mark: { what: keyof typeof MARKS; color: string; fine: number } | null = null
  /** A joint of its own for every corner, by where it is: for what bends instead of turning. */
  flow: ((x: number, y: number, z: number) => [number, number, number, number]) | null = null
  bones: Bones = { fore: 0.1, hind: -0.1, hip: 0.1, neck: [0, 0], skull: [0, 0], nose: [0, 0], belly: 0 }
  /** `far`: as few corners as it takes to be known from afar. */
  readonly far: boolean
  constructor(far = false) {
    this.far = far
  }

  /** Whatever is made in there has this drawn on it. */
  marked(mark: Clay['mark'], make: () => void) {
    const was = this.mark
    this.mark = mark
    make()
    this.mark = was
    return this
  }
  /** Whatever is made in there belongs to this part. */
  on(part: number, joint: [number, number, number, number], make: () => void) {
    const was = [this.part, this.joint] as const
    this.part = part
    this.joint = joint
    make()
    ;[this.part, this.joint] = was
    return this
  }
  /**
   * Wings, made spread out and kept folded along the flanks: that is how their shadow falls on the ground. `hide.ts` opens them again.
   * `root`: where they grow, `hinge`: how far from the middle, `lean`: how far the body is tipped up.
   */
  wings(root: [number, number], hinge: number, span: number, lean: number, make: () => void) {
    const from = this.pos.length / 3
    this.on(WING, [0, 0, 0, 0], make)
    for (let i = from; i < this.pos.length / 3; i++) {
      const [x, y, z] = [this.pos[i * 3]! - root[0], this.pos[i * 3 + 1]!, this.pos[i * 3 + 2]! - root[1]]
      const out = Math.max(0, Math.abs(y) - hinge)
      this.joints.splice(i * 4, 4, hinge, span, out, x)
      this.parts[i * 3 + 2] = lean
      const [c, s, u, v] = [Math.cos(lean), Math.sin(lean), x * 0.4 - out * 0.8, x * 0.55 - out * 0.06]
      this.pos.splice(
        i * 3,
        3,
        root[0] + u * c - v * s,
        Math.sign(y) * (hinge + 0.006 - out * 0.03 + z),
        root[1] + u * s + v * c,
      )
    }
    return this
  }
  lit(glow: number, make: () => void) {
    const was = this.glow
    this.glow = glow
    make()
    this.glow = was
    return this
  }
  /** Only worth it from close by. */
  fine(make: () => void) {
    if (!this.far) {
      make()
    }
    return this
  }
  /** Left and right. */
  both(make: (side: 1 | -1) => void) {
    make(1)
    make(-1)
    return this
  }

  private corner(p: V3, n: V3, color: string) {
    this.pos.push(...p)
    this.nor.push(...n)
    this.col.push(...linear(color), this.glow)
    this.joints.push(...(this.flow ? this.flow(...p) : this.joint))
    const m = this.mark
    if (m) {
      const [r = 0, g = 0, b = 0] = [0, 2, 4].map((i) => parseInt(m.color.slice(1 + i, 3 + i), 16))
      this.parts.push(this.part, r * 65536 + g * 256 + b, MARKS[m.what] * 1000 + m.fine)
    } else {
      this.parts.push(this.part, 0, 0)
    }
    return this.pos.length / 3 - 1
  }
  /** Skin over a row of slices. Smooth, closed at both ends. */
  loft(rings: Array<Ring>, coat: Coat, sides = 10) {
    if (this.far) {
      sides = Math.max(4, Math.min(6, sides - 4))
      if (rings.length > 5) {
        rings = rings.filter((_, i) => i === 0 || i === rings.length - 1 || i % 2 === 1)
      }
    }
    const n = rings.length
    const paint = typeof coat === 'string' ? () => coat : coat
    const at = this.pos.length / 3
    const way = rings.map((_, i): V3 => {
      const [a, b] = [rings[Math.max(0, i - 1)]!, rings[Math.min(n - 1, i + 1)]!]
      return unit(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    })
    const p = (i: number, k: number): V3 => {
      const [x, y, z, w, h] = rings[i]!
      const t = way[i]!
      const s: V3 = Math.abs(t[1]) > 0.97 ? [1, 0, 0] : unit(-t[0] * t[1], 1 - t[1] * t[1], -t[2] * t[1])
      const u = cross(t, s)
      const a = (k / sides) * Math.PI * 2
      const [c, d] = [Math.cos(a) * w, Math.sin(a) * h]
      return [x + s[0] * c + u[0] * d, y + s[1] * c + u[1] * d, z + s[2] * c + u[2] * d]
    }
    // Up stays up, whichever way along it was made.
    const flip = way.map((t) => (Math.abs(t[1]) < 0.97 && t[0] < 0 ? -1 : 1))
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < sides; k++) {
        // Out from the middle line, tipped where the body gets thinner.
        const a = (k / sides) * Math.PI * 2
        const [q, back, on, l, r] = [
          p(i, k),
          p(Math.max(0, i - 1), k),
          p(Math.min(n - 1, i + 1), k),
          p(i, (k + sides - 1) % sides),
          p(i, (k + 1) % sides),
        ]
        let m = cross([r[0] - l[0], r[1] - l[1], r[2] - l[2]], [on[0] - back[0], on[1] - back[1], on[2] - back[2]])
        m = unit(...m)
        if (m[0] * (q[0] - rings[i]![0]) + m[1] * (q[1] - rings[i]![1]) + m[2] * (q[2] - rings[i]![2]) < 0) {
          m = [-m[0], -m[1], -m[2]]
        }
        this.corner(q, m, paint(i / (n - 1), Math.sin(a) * flip[i]!, Math.cos(a)))
      }
    }
    for (let i = 0; i + 1 < n; i++) {
      for (let k = 0; k < sides; k++) {
        const [a, b, c, d] = [
          at + i * sides + k,
          at + i * sides + ((k + 1) % sides),
          at + (i + 1) * sides + ((k + 1) % sides),
          at + (i + 1) * sides + k,
        ]
        this.index.push(a, b, c, a, c, d)
      }
    }
    for (const [i, s] of [
      [0, -1],
      [n - 1, 1],
    ] as const) {
      const [x, y, z, w, h] = rings[i]!
      const t = way[i]!
      const e = Math.min(w, h) * 0.35 * s
      const m = this.corner(
        [x + t[0] * e, y + t[1] * e, z + t[2] * e],
        [t[0] * s, t[1] * s, t[2] * s],
        paint(i !== 0 ? 1 : 0, 0, 0),
      )
      for (let k = 0; k < sides; k++) {
        const [a, b] = [at + i * sides + k, at + i * sides + ((k + 1) % sides)]
        this.index.push(m, s > 0 ? a : b, s > 0 ? b : a)
      }
    }
    return this
  }
  /** An egg: length, width and height. `lean` tips its nose up. */
  ball(x: number, y: number, z: number, l: number, w: number, h: number, coat: Coat, lean = 0, detail = 1) {
    const g = new IcosahedronGeometry(1, this.far ? 0 : detail)
    const q = g.getAttribute('position')
    const at = this.pos.length / 3
    const paint = typeof coat === 'string' ? () => coat : coat
    const [c, s] = [Math.cos(lean), Math.sin(lean)]
    const swell = this.far ? 1.08 : 1
    const seen = new Map<string, number>()
    for (let i = 0; i < q.count; i++) {
      const [u, v, e] = [q.getX(i), q.getY(i), q.getZ(i)]
      const key = `${u.toFixed(3)},${v.toFixed(3)},${e.toFixed(3)}`
      let k = seen.get(key)
      if (k === undefined) {
        const [a, b, d] = [(u * l * swell) / 2, (v * w * swell) / 2, (e * h * swell) / 2]
        const m = unit(u / l, v / w, e / h)
        k =
          this.corner(
            [x + a * c - d * s, y + b, z + a * s + d * c],
            [m[0] * c - m[2] * s, m[1], m[0] * s + m[2] * c],
            paint((u + 1) / 2, e, v),
          ) - at
        seen.set(key, k)
      }
      this.index.push(at + k)
    }
    g.dispose()
    return this
  }
  /** A round bar, or with nothing at the end a spike. */
  rod(a: V3, b: V3, r0: number, r1: number, coat: Coat, sides = 6) {
    return this.loft(
      [
        [...a, r0, r0],
        [...b, Math.max(r1, 0.0008), Math.max(r1, 0.0008)],
      ],
      coat,
      this.far ? 8 : sides,
    )
  }
  /** A bent bar through some places, thinner and thinner. */
  horn(way: Array<V3>, r0: number, r1: number, coat: Coat, sides = 6) {
    return this.loft(
      way.map((p, i): Ring => {
        const r = r0 + (r1 - r0) * (i / (way.length - 1))
        return [...p, r, r]
      }),
      coat,
      this.far ? 8 : sides,
    )
  }
  /** Something flat with straight edges: an ear, a fin, a feather. Seen from both sides. */
  sheet(p: Array<V3>, color: string) {
    const [a, b, c] = [p[0]!, p[1]!, p[2]!]
    const m = unit(...cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]))
    const at = this.pos.length / 3
    for (const q of p) {
      this.corner(q, m, color)
    }
    for (let i = 1; i + 1 < p.length; i++) {
      this.index.push(at, at + i, at + i + 1)
    }
    return this
  }
  /** A box, its top smaller than its foot or not. */
  slab(
    x: number,
    y: number,
    z: number,
    l0: number,
    w0: number,
    l1: number,
    w1: number,
    h: number,
    color: string,
    push = 0,
  ) {
    const v = (
      [
        [l0, w0, 0, 0],
        [l1, w1, h, push],
      ] as const
    ).flatMap(([l, w, up, px]) =>
      (
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ] as const
      ).map(([i, j]): V3 => [x + px + (i * l) / 2, y + (j * w) / 2, z + up]),
    )
    for (const f of [
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7],
      [4, 5, 6, 7],
      [3, 2, 1, 0],
    ]) {
      this.sheet(
        f.map((i) => v[i]!),
        color,
      )
    }
    return this
  }
  /** Everything since `from` turned about a place. For parts that are easier made straight. */
  turn(from: number, at: V3, axis: 'x' | 'y' | 'z', a: number) {
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const [i = 0, j = 0] = { x: [1, 2], y: [2, 0], z: [0, 1] }[axis]
    for (let k = from * 3; k < this.pos.length; k += 3) {
      for (const [l, o] of [
        [this.pos, at],
        [this.nor, [0, 0, 0]],
      ] as const) {
        const [u, v] = [l[k + i]! - o[i]!, l[k + j]! - o[j]!]
        l[k + i] = o[i]! + u * c - v * s
        l[k + j] = o[j]! + u * s + v * c
      }
    }
    return this
  }
  get corners() {
    return this.pos.length / 3
  }

  geometry() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3))
    g.setAttribute('paint', new BufferAttribute(new Float32Array(this.col), 4))
    g.setAttribute('aJoint', new BufferAttribute(new Float32Array(this.joints), 4))
    g.setAttribute('aPart', new BufferAttribute(new Float32Array(this.parts), 3))
    g.setIndex(this.index)
    return g
  }
}
