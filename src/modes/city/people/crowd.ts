import { keysOf, must } from '../../../core/must'
import {
  BufferAttribute,
  DataTexture,
  DynamicDrawUsage,
  FloatType,
  type Group,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  type Material,
  Matrix4,
  Mesh,
  NearestFilter,
  type Object3D,
  PerspectiveCamera,
  RGBAFormat,
  ShaderMaterial,
  Vector3,
  Vector4,
} from 'three'
import { nearness } from '../render/kit'
import { hash } from '../sim/geom'
import { bake, type Lines, lite, type Move, type Moves } from './bake'
import { CASTS, type Role } from './casts'
import { join, order, pieces, ready } from './closet'
import { type Cutout, type Palette, type Slot, SLOTS, STUFF } from './figure'
import { FRAMES, joints, type Sort } from './frame'
import { matter } from './matter'
import { MOVED, SKIN } from './moved'
import { BONE } from './rig'

/*
 * People by the thousand. Everybody is made of one of the CASTS, in colors of their own, and takes their moves from one picture (see bake.ts). Near by it is the same body as in
 * Live; further off there are fewer and fewer corners, and while one hands over to the next both are drawn, each with holes where the other is.
 */

const { min, max, abs, sqrt } = Math
/** Up to which distance each will do: three that are cut from the clay, one of plain tubes, and one of hardly anything. */
const SWAPS = [1.7, 4.5, 10.5, 31]
const PLAIN = 3
/** Units to a meter. */
const METRE = 0.2
const SORTS: Array<Sort> = ['he', 'she', 'kid']
const FLOATS = 28

let moves: (Moves & { picture: DataTexture; many: Record<string, { value: unknown }>; dark: ShaderMaterial }) | null =
  null
const learnt = () => {
  if (moves) {
    return moves
  }
  const m = bake()
  const picture = new DataTexture(m.data, m.width, m.height, RGBAFormat, FloatType)
  picture.minFilter = picture.magFilter = NearestFilter
  picture.needsUpdate = true
  const many = {
    uMoves: { value: picture },
    uShut: { value: Array.from({ length: 18 }, (_, i) => new Vector4().fromArray(m.shut, i * 4)) },
  }
  const dark = new ShaderMaterial({
    colorWrite: false,
    uniforms: many,
    vertexShader: `${SKIN}\nvoid main(){ vec3 cP = position, objectNormal = vec3(0., 0., 1.), pWay = vec3(0.); ${MOVED} gl_Position = projectionMatrix * modelViewMatrix * vec4(cP, 1.); }`,
    fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }',
  })
  return (moves = { ...m, picture, many, dark })
}

// ---------------------------------------------------------------- what they are made of

type Parts = Record<'position' | 'normal' | 'aTone' | 'aStuff' | 'aFlow' | 'aBones' | 'aHold', BufferAttribute> & {
  index: BufferAttribute
}
const made = new Map<string, Parts | null>()
const waiting: Array<{ name: string; cast: number; rough: number }> = []
const parts = (m: Cutout): Parts => {
  const N = m.p.length / 3
  return {
    position: new BufferAttribute(m.p, 3),
    normal: new BufferAttribute(m.n, 4, true),
    aTone: new BufferAttribute(m.tone, 4, true),
    aStuff: new BufferAttribute(m.stuff, 4),
    aFlow: new BufferAttribute(m.flow, 3),
    aBones: new BufferAttribute(m.ids, 4),
    aHold: new BufferAttribute(m.ws, 4, true),
    index: new BufferAttribute(N < 65536 ? new Uint16Array(m.i) : m.i, 1),
  }
}
const stuffOf = (slot: number) =>
  slot === SLOTS.skin
    ? STUFF.skin
    : slot === SLOTS.hair
      ? STUFF.hair
      : slot === SLOTS.shoes
        ? STUFF.leather
        : STUFF.cotton
const plainOf = (sort: Sort, skirt: boolean, mote: boolean): Parts => {
  const m = lite(sort, skirt, mote ? 0 : 1)
  const N = m.p.length / 3
  const four = <T extends Int8Array | Uint8Array>(o: T, f: (i: number, k: number) => number) => {
    for (let i = 0; i < N; i++) {
      for (let k = 0; k < 4; k++) {
        o[i * 4 + k] = Math.round(f(i, k))
      }
    }
    return o
  }
  return parts({
    p: new Float32Array(m.p),
    n: four(new Int8Array(N * 4), (i, k) => (k < 3 ? m.n[i * 3 + k]! * 127 : 0)),
    tone: four(new Uint8Array(N * 4), (i, k) => (k < 3 ? 159 : m.slot[i]!)),
    stuff: four(new Uint8Array(N * 4), (i, k) => (k !== 0 ? 0 : stuffOf(m.slot[i]!))),
    flow: new Float32Array(N * 3).fill(0.01),
    ids: new Uint8Array(m.ids),
    ws: four(new Uint8Array(N * 4), (i, k) => m.ws[i * 4 + k]! * 255),
    i: new Uint32Array(m.i),
  })
}
/** One of them a frame, so that nobody notices; and which ones are wanted. */
let last = 0
const unpack = (now: number) => {
  if (now === last || waiting.length === 0) {
    return
  }
  last = now
  const w = must(waiting.shift())
  made.set(w.name, parts(join(pieces(CASTS[w.cast]!.shape, w.rough))))
}
const want = (cast: number, rough: number, soon: number) => {
  const name = `${rough}|${cast}`
  const m = made.get(name)
  if (m !== undefined) {
    return m
  }
  made.set(name, null)
  const { shape } = CASTS[cast]!
  if (ready(shape, rough)) {
    waiting.push({ name, cast, rough })
  } else {
    order(shape, rough, soon, () => waiting.push({ name, cast, rough }))
  }
  return null
}

// ---------------------------------------------------------------- one of them

const names = keysOf(SLOTS).filter((k): k is Exclude<Slot, 'white'> => k !== 'white')
const number = (c: string) => {
  const h = c.length === 4 ? `#${c[1]!}${c[1]!}${c[2]!}${c[2]!}${c[3]!}${c[3]!}` : c
  return parseInt(h.slice(1, 7), 16)
}
const inks = (c: Palette, cast: number) => {
  const { shape } = CASTS[cast]!
  const o = new Float32Array(13)
  names.forEach((s, i) => {
    o[i] = number(c[s])
  })
  const outer =
    shape.over && shape.over !== 'apron' && shape.over !== 'overall' && shape.over !== 'vest' && shape.over !== 'gilet'
  o[10] = outer ? o[SLOTS.over - 1]! : o[SLOTS.top - 1]!
  o[11] = shape.over === 'overall' ? o[SLOTS.over - 1]! : o[SLOTS.legs - 1]!
  // From afar a hat is hair of another color.
  o[12] = shape.hat ? o[SLOTS.hat - 1]! : shape.cut === 0 || shape.cut === 8 ? o[0]! : o[1]!
  return o
}
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
/** Somebody in the street, and how far they are in what they do. */
export class Someone {
  readonly sort: Sort
  readonly ink: Float32Array
  /** Sideways and up, in units to the meter. */
  readonly wide: number
  readonly high: number
  private walked = 0
  private step = NaN
  private h = 0
  /** How much of it is walking. */
  private going = 0
  private now: Move | null = null
  private was: Move = 'stand'
  private fresh = 1
  private wink = 0
  row = new Float32Array(8)
  quick = 0
  /** Smaller than they are, for whoever is just coming out of a door. */
  grown = 1
  /** `tall`: against a man of 1.8 meters. */
  readonly id: number
  readonly cast: number
  constructor(id: number, cast: number, ink: Palette, tall: number) {
    this.id = id
    this.cast = cast
    this.sort = CASTS[cast]!.shape.sort
    this.ink = inks(ink, cast)
    const k = this.sort === 'kid' ? (tall * 1.784) / 1.26 : this.sort === 'she' ? tall * 0.965 : tall
    this.high = k * METRE
    this.wide = this.high * (0.95 + 0.17 * hash(id, 61) ** 1.5)
    this.walked = hash(id, 67)
  }
  static of(id: number, r: Role, tall: number) {
    return new Someone(id, r.cast, r.ink, tall)
  }
  private line(m: Move, u: number, at: number) {
    const l = learnt().at[this.sort][m]
    const q = (u - Math.floor(u)) * l.n
    const i = Math.floor(q) % l.n
    this.row[at] = l.at + i
    this.row[at + 1] = l.at + ((i + 1) % l.n)
    this.row[at + 2] = q - Math.floor(q)
  }
  /** How often they have been through a move by now. */
  moment(m: Move, time: number) {
    const l: Lines = learnt().at[this.sort][m]
    return time / (l.long * (0.92 + 0.16 * hash(this.id, 71))) + hash(this.id, 73)
  }
  /** `step`: how far they have walked; `v` how fast, in units. What they do when they do not walk, and how they walk. */
  go(dt: number, time: number, step: number, v: number, h: number, still: Move, walk: Move) {
    const far = !Number.isNaN(this.step) ? min(0.4, abs(step - this.step)) : 0
    const turn = !Number.isNaN(this.step) ? abs(wrap(h - this.h)) : 0
    this.step = step
    this.h = h
    const { going, high } = this
    const want = v > 0.012 ? min(1, sqrt(v / (1.15 * high))) : dt > 0 ? min(0.45, (turn / dt) * 0.22) : 0
    this.going += (want - going) * min(1, dt * 9)
    if (this.going < 0.004) {
      this.going = 0
    }
    this.walked += (far + turn * 0.03) / (learnt().at[this.sort][walk].far * high * max(0.3, this.going))
    if (still !== this.now) {
      this.was = this.now ?? still
      this.fresh = this.now ? 0 : 1
      this.now = still
    }
    this.fresh = min(1, this.fresh + dt / 0.6)
    if (this.going < 0.06 && this.fresh < 1) {
      this.line(this.was, this.moment(this.was, time), 0)
      this.line(still, this.moment(still, time), 4)
      this.row[3] = this.fresh * this.fresh * (3 - 2 * this.fresh)
    } else {
      this.line(walk, this.walked, 0)
      this.line(still, this.moment(still, time), 4)
      this.row[3] = 1 - this.going
    }
    this.wink -= dt
    if (this.wink < 0) {
      this.wink = 1.4 + Math.random() * 4
    }
    this.row[7] = SORTS.indexOf(this.sort) + (this.wink < 0.15 ? 0.98 * Math.sin((this.wink / 0.15) * Math.PI) : 0)
    this.quick = min(0.75, v * 1.1)
  }
  /** Busy with something that is not walking, however fast they go: on skates, in the water. */
  busy(dt: number, time: number, m: Move) {
    if (m !== this.now) {
      this.was = this.now ?? m
      this.fresh = this.now ? 0 : 1
      this.now = m
    }
    this.fresh = min(1, this.fresh + dt / 0.45)
    this.line(this.was, this.moment(this.was, time), 0)
    this.line(m, this.moment(m, time), 4)
    this.row[3] = this.fresh * this.fresh * (3 - 2 * this.fresh)
    this.wink -= dt
    if (this.wink < 0) {
      this.wink = 1.4 + Math.random() * 4
    }
    this.row[7] = SORTS.indexOf(this.sort) + (this.wink < 0.15 ? 0.98 * Math.sin((this.wink / 0.15) * Math.PI) : 0)
  }
  /** Feet on the pedals, hands on the oars: `u` is how far round, in turns. */
  turn(m: Move, u: number) {
    this.line(m, u, 0)
    this.row[3] = 0
    this.row[7] = SORTS.indexOf(this.sort)
    this.now = null
  }
}

// ---------------------------------------------------------------- all of them

class Pool {
  readonly mesh: Mesh<InstancedBufferGeometry, Material>
  private buffer!: InstancedInterleavedBuffer
  data!: Float32Array
  most = 0
  n = 0
  constructor(p: Parts, material: Material, group: Group, first: number) {
    const g = new InstancedBufferGeometry()
    const { index, ...rest } = p
    for (const [k, a] of Object.entries(rest)) {
      g.setAttribute(k, a)
    }
    g.setIndex(index)
    this.mesh = new Mesh(g, material)
    this.grow(first)
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.customDepthMaterial = learnt().dark
    group.add(this.mesh)
  }
  grow(most: number) {
    const was = this.data as Float32Array | undefined
    this.most = most
    this.data = new Float32Array(most * FLOATS)
    if (was) {
      this.data.set(was)
    }
    this.buffer = new InstancedInterleavedBuffer(this.data, FLOATS)
    this.buffer.setUsage(DynamicDrawUsage)
    ;['aPlace', 'aForm', 'aMove', 'aAlso', 'aInkA', 'aInkB', 'aInkC'].forEach((k, i) =>
      this.mesh.geometry.setAttribute(k, new InterleavedBufferAttribute(this.buffer, 4, i * 4)),
    )
  }
  done(shade: boolean) {
    const { n, mesh } = this
    mesh.visible = n > 0
    mesh.castShadow = shade
    mesh.geometry.instanceCount = n
    if (n !== 0) {
      this.buffer.clearUpdateRanges()
      this.buffer.addUpdateRange(0, n * FLOATS)
      this.buffer.needsUpdate = true
    }
    this.n = 0
  }
}
const a_ = new Matrix4()
const b_ = new Matrix4()
/** Where the head of the old, simple people was, whose hats are still worn; and the hand with the umbrella. */
const fits = new Map<Sort, { hat: Matrix4; grip: Vector3 }>()
const fitOf = (sort: Sort) => {
  let f = fits.get(sort)
  if (!f) {
    const k = { he: [1.632, 0.156], she: [1.611, 0.155], kid: [1.123, 0.14] }[sort]
    const s = k[1]! / 0.0365
    const j = joints(FRAMES[sort], -1)
    const l = 0.075 * FRAMES[sort].hand
    fits.set(
      sort,
      (f = {
        hat: new Matrix4()
          .makeTranslation(-0.032, 0, k[0]!)
          .multiply(a_.makeScale(s, s, s))
          .multiply(b_.makeTranslation(0.007, 0, -0.352)),
        grip: new Vector3(j.wrist[0] + j.along[0] * l, j.wrist[1] + j.along[1] * l, j.wrist[2] + j.along[2] * l),
      }),
    )
  }
  return f
}

export class Crowd {
  private readonly pools = new Map<string, Pool>()
  private readonly material: Material
  private readonly since = new Map<string, number>()
  private time = 0
  private readonly group: Group
  constructor(u: object, group: Group, warm = 0) {
    this.group = group
    this.material = matter(u, { many: learnt().many, warm })
  }
  /** Everybody from now on. */
  begin(time: number, eye?: Object3D) {
    this.time = time
    unpack(time)
    this.lens = eye instanceof PerspectiveCamera ? Math.tan((eye.fov * Math.PI) / 360) / eye.zoom / 0.364 : 1
  }
  /** Looking closer counts as being nearer. */
  private lens = 1
  private has(level: number, cast: number, d: number) {
    if (level >= PLAIN) {
      return 1
    }
    if (!want(cast, level, /* What is made fastest first. */ d < SWAPS[level]! ? 2.1 + level * 0.2 : 0.5)) {
      return 0
    }
    const k = `${level}|${cast}`
    let t = this.since.get(k)
    if (t === undefined) {
      this.since.set(k, (t = this.time))
    }
    return min(1, max(0.02, (this.time - t) / 0.7))
  }
  /** The nearest there is to that level, and how much of it has arrived. */
  private best(level: number, cast: number, d: number): [number, number] {
    for (let l = level; ; l++) {
      const k = this.has(l, cast, d)
      if (k !== 0) {
        return [l, k]
      }
    }
  }
  /** `d`: how far from the eye. `there`: how much of them is still there, where they are too far off to be seen soon. */
  put(o: Someone, x: number, y: number, z: number, h: number, d: number, there = 1) {
    if (there <= 0) {
      return
    }
    d *= this.lens
    let level = 0
    let share = 1
    for (; level < SWAPS.length; level++) {
      share = nearness(d, SWAPS[level]!)
      if (share > 0) {
        break
      }
    }
    if (level === SWAPS.length) {
      share = 1
    }
    const [a, k] = this.best(level, o.cast, d)
    if (share < 1) {
      const [b] = this.best(level + 1, o.cast, d)
      if (a === b) {
        this.one(a, o, x, y, z, h, 0)
      } else {
        this.one(a, o, x, y, z, h, share)
        this.one(b, o, x, y, z, h, share - 1)
      }
    } else if (k < 1) {
      const [b] = this.best(a + 1, o.cast, d)
      this.one(a, o, x, y, z, h, k)
      this.one(b, o, x, y, z, h, k - 1)
    } else {
      this.one(a, o, x, y, z, h, there < 1 ? there : 0)
    }
  }
  private one(level: number, o: Someone, x: number, y: number, z: number, h: number, fade: number) {
    const c = CASTS[o.cast]!
    const key = level < PLAIN ? `${level}|${o.cast}` : `${level}|${o.sort}|${String(c.skirt)}`
    let p = this.pools.get(key)
    if (!p) {
      this.pools.set(
        key,
        (p = new Pool(
          level < PLAIN
            ? must(made.get(key))
            : (made.get(key) ?? (made.set(key, plainOf(o.sort, c.skirt, level > PLAIN)), must(made.get(key)))),
          this.material,
          this.group,
          level < PLAIN ? 8 : 128,
        )),
      )
    }
    if (p.n >= p.most) {
      p.grow(p.most * 2)
    }
    const { data } = p
    const i = p.n++ * FLOATS
    data[i] = x
    data[i + 1] = y
    data[i + 2] = z
    data[i + 3] = h
    data[i + 4] = o.wide * o.grown
    data[i + 5] = o.high * o.grown
    data[i + 6] = fade
    data[i + 7] = o.quick
    data.set(o.row, i + 8)
    for (let q = 0; q < 12; q++) {
      data[i + 16 + q] = o.ink[q]!
    }
    if (level >= PLAIN) {
      data[i + 17] = o.ink[12]!
    }
  }
  done(shade: boolean) {
    for (const p of this.pools.values()) {
      p.done(shade)
    }
  }
  /** Bone `b` of somebody who stands there, as the skin sees it. */
  static bone(o: Someone, b: number, x: number, y: number, z: number, h: number, out: Matrix4) {
    const { data, width } = learnt()
    const { row } = o
    const e = b_.elements
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        const at = (q: number) => data[(row[q]! * width + b * 3 + r) * 4 + c]!
        e[c * 4 + r] =
          (at(0) * (1 - row[2]!) + at(1) * row[2]!) * (1 - row[3]!) +
          ((row[3] ?? 0) !== 0 ? (at(4) * (1 - row[6]!) + at(5) * row[6]!) * row[3]! : 0)
      }
    }
    e[3] = e[7] = e[11] = 0
    e[15] = 1
    return out
      .makeRotationZ(h)
      .setPosition(x, y, z)
      .multiply(a_.makeScale(o.wide * o.grown, o.wide * o.grown, o.high * o.grown))
      .multiply(b_)
  }
  /** Where a hat goes that was made for a head at 0.34. */
  static hat(o: Someone, x: number, y: number, z: number, h: number, out: Matrix4) {
    return Crowd.bone(o, BONE.HEAD, x, y, z, h, out).multiply(fitOf(o.sort).hat)
  }
  /** What the right hand has hold of. */
  static grip(o: Someone, x: number, y: number, z: number, h: number, out: Vector3) {
    return out.copy(fitOf(o.sort).grip).applyMatrix4(Crowd.bone(o, BONE.HAND + 1, x, y, z, h, c_))
  }
  /** All of the city, or of the village, in the coarser two, when there is nothing better to do. */
  static ahead(village = false) {
    CASTS.forEach((c, i) => {
      if (c.tag.startsWith('village') === village) {
        want(i, 2, 1.2)
        want(i, 1, 0.8)
      }
    })
  }
  dispose() {
    for (const p of this.pools.values()) {
      p.mesh.geometry.dispose()
    }
    this.material.dispose()
  }
}
const c_ = new Matrix4()
