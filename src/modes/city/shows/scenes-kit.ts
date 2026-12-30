import { TOUCH } from '../../../core/phone'
import { must } from '../../../core/must'
import {
  BoxGeometry,
  BufferAttribute,
  Color,
  BufferGeometry,
  CatmullRomCurve3,
  type ColorRepresentation,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Matrix4,
  type Mesh,
  type Object3D,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { paint } from '../render/kit'
import type { Move } from '../people/bake'
import type { Palette } from '../people/figure'
import type { Picked } from '../world/world'
import type { Here } from './here'
import type { Biome } from '../biomes/biome'

/*
 * Small things, carved: bevelled boxes, turned parts, bent tubes. Everything is drawn in a frame that `at` moves and turns, z up, a person being 0.35 tall, a metre 0.2.
 * Every piece gets position, normal and paint, so that any number of them join into one geometry.
 */
export type V3 = [number, number, number]
const Z = new Vector3(0, 0, 1)

export class Mk {
  readonly all: Array<BufferGeometry> = []
  /** Lettering and pictures: quads with uv in the shared atlas; `lit` ones keep their brightness at night. */
  readonly decals: Array<{ g: BufferGeometry; lit: boolean }> = []
  private readonly stack: Array<Matrix4> = [new Matrix4()]
  private get m(): Matrix4 {
    return must(this.stack[this.stack.length - 1], 'frame')
  }
  /** Draws what `f` draws in a frame at (x, y, z), turned by `a` about z, scaled by `s`. */
  at(x: number, y: number, z: number, a: number, f: () => void, s = 1) {
    this.stack.push(
      this.m
        .clone()
        .multiply(
          new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(Z, a), new Vector3(s, s, s)),
        ),
    )
    f()
    this.stack.pop()
    return this
  }
  /** Any geometry, painted and put in the current frame. */
  put(g: BufferGeometry, color: ColorRepresentation, glow = 0) {
    const p = paint(g, color, glow)
    p.applyMatrix4(this.m)
    this.all.push(p)
    return this
  }
  /** Geometry that has its own paint already (the carved people of still.ts), put in the current frame. */
  raw(g: BufferGeometry) {
    g.applyMatrix4(this.m)
    this.all.push(g)
    return this
  }
  /** A block with a bevel: centre (x, y), foot at z. */
  box(
    x: number,
    y: number,
    z: number,
    l: number,
    w: number,
    h: number,
    color: ColorRepresentation,
    glow = 0,
    r = 0.005,
  ) {
    const k = Math.min(r, l / 2.2, w / 2.2, h / 2.2)
    return this.put(
      (k > 0.0008 ? new RoundedBoxGeometry(l, w, h, 1, k) : new BoxGeometry(l, w, h)).translate(x, y, z + h / 2),
      color,
      glow,
    )
  }
  /** A bar from one corner to the other, e.g. a plank at a slant: `l` along x, `w` across, `h` thick, from a to b. */
  plank(a: V3, b: V3, w: number, h: number, color: ColorRepresentation, glow = 0, r = 0.003) {
    const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const l = d.length()
    const side = new Vector3().crossVectors(Z, d).normalize()
    if (side.lengthSq() < 0.5) {
      side.set(0, 1, 0)
    }
    const up = new Vector3().crossVectors(d, side).normalize()
    const q = new Matrix4()
      .makeBasis(d.clone().normalize(), side, up)
      .setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
    const k = Math.min(r, l / 2.2, w / 2.2, h / 2.2)
    return this.put(
      (k > 0.0008 ? new RoundedBoxGeometry(l, w, h, 1, k) : new BoxGeometry(l, w, h)).applyMatrix4(q),
      color,
      glow,
    )
  }
  /** Upright cylinder or cone, foot at z. */
  cyl(x: number, y: number, z: number, r: number, h: number, color: ColorRepresentation, r1 = r, glow = 0, sides = 14) {
    return this.put(new CylinderGeometry(r1, r, h, sides).rotateX(Math.PI / 2).translate(x, y, z + h / 2), color, glow)
  }
  /** A round bar from a to b; `r1` the radius at b. */
  rod(a: V3, b: V3, r: number, color: ColorRepresentation, r1 = r, glow = 0, sides = 7) {
    const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.clone().normalize())
    return this.put(
      new CylinderGeometry(r1, r, d.length(), sides)
        .applyQuaternion(q)
        .translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2),
      color,
      glow,
    )
  }
  /** An ellipsoid round (x, y, z). */
  ball(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry = rx,
    rz = ry,
    color: ColorRepresentation = '#fff',
    glow = 0,
    seg = 12,
  ) {
    return this.put(
      new SphereGeometry(1, seg, Math.max(5, seg - 3))
        .rotateX(Math.PI / 2)
        .scale(rx, ry, rz)
        .translate(x, y, z),
      color,
      glow,
    )
  }
  /** Turned on a lathe: profile of [radius, height] from the bottom up, foot at z. */
  lathe(
    x: number,
    y: number,
    z: number,
    profile: Array<[number, number]>,
    color: ColorRepresentation,
    glow = 0,
    seg = 16,
  ) {
    return this.put(
      new LatheGeometry(
        profile.map(([r, h]) => new Vector2(r, h)),
        seg,
      )
        .rotateX(Math.PI / 2)
        .translate(x, y, z),
      color,
      glow,
    )
  }
  /** A ring: its axis is z, x or y. */
  ring(
    x: number,
    y: number,
    z: number,
    R: number,
    r: number,
    color: ColorRepresentation,
    axis: 'x' | 'y' | 'z' = 'z',
    glow = 0,
    seg = 20,
  ) {
    const g = new TorusGeometry(R, r, 7, seg)
    if (axis === 'x') {
      g.rotateY(Math.PI / 2)
    }
    if (axis === 'y') {
      g.rotateX(Math.PI / 2)
    }
    return this.put(g.translate(x, y, z), color, glow)
  }
  /** A bent tube through points. */
  tube(pts: Array<V3>, r: number, color: ColorRepresentation, glow = 0, segs = 24, sides = 5) {
    return this.put(
      new TubeGeometry(
        new CatmullRomCurve3(
          pts.map((p) => new Vector3(...p)),
          false,
          'centripetal',
        ),
        segs,
        r,
        sides,
        false,
      ),
      color,
      glow,
    )
  }
  /** A flat outline (x, y) stood up `h`, foot at z, with a slight bevel. */
  prism(pts: Array<[number, number]>, z: number, h: number, color: ColorRepresentation, glow = 0, bevel = 0.003) {
    const s = new Shape(pts.map(([x, y]) => new Vector2(x, y)))
    const b = Math.min(bevel, h / 3)
    return this.put(
      new ExtrudeGeometry(s, {
        depth: Math.max(0.001, h - 2 * b),
        bevelEnabled: b > 0.0005,
        bevelThickness: b,
        bevelSize: b * 0.8,
        bevelSegments: 1,
        curveSegments: 10,
      }).translate(0, 0, z + b),
      color,
      glow,
    )
  }
  /** A flat quad with two faces and no thickness, corners in order. */
  flat(a: V3, b: V3, c: V3, d: V3, color: ColorRepresentation, glow = 0) {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array([...a, ...b, ...c, ...a, ...c, ...d]), 3))
    g.computeVertexNormals()
    return this.put(g, color, glow)
  }
  /** A picture or lettering on a flat quad: corner `o`, `u` along its width, `v` along its height. Put it 0.0015 off what it lies on. */
  decal(i: Ink, o: V3, u: V3, v: V3, lit = false) {
    const g = new BufferGeometry()
    const corners: [V3, V3, V3, V3] = [
      o,
      [o[0] + u[0], o[1] + u[1], o[2] + u[2]],
      [o[0] + u[0] + v[0], o[1] + u[1] + v[1], o[2] + u[2] + v[2]],
      [o[0] + v[0], o[1] + v[1], o[2] + v[2]],
    ]
    const [a, b, c, d] = corners
    g.setAttribute('position', new BufferAttribute(new Float32Array([...a, ...b, ...c, ...a, ...c, ...d]), 3))
    g.setAttribute(
      'uv',
      new BufferAttribute(
        new Float32Array([i.u0, i.v0, i.u1, i.v0, i.u1, i.v1, i.u0, i.v0, i.u1, i.v1, i.u0, i.v1]),
        2,
      ),
    )
    g.computeVertexNormals()
    g.applyMatrix4(this.m)
    this.decals.push({ g, lit })
    return this
  }
  /** Lettering or a picture on a surface: centred at `c`, facing along `n`, `w` x `h` big, right way up. */
  sign(i: Ink, c: V3, n: V3, w: number, h: number, lit = false) {
    const nn = new Vector3(...n).normalize()
    const u = new Vector3().crossVectors(Z, nn).normalize()
    if (u.lengthSq() < 0.5) {
      u.set(1, 0, 0)
    }
    const v = new Vector3().crossVectors(nn, u).normalize()
    const o = new Vector3(...c)
      .addScaledVector(u, -w / 2)
      .addScaledVector(v, -h / 2)
      .addScaledVector(nn, 0.0015)
    return this.decal(i, [o.x, o.y, o.z], [u.x * w, u.y * w, u.z * w], [v.x * h, v.y * h, v.z * h], lit)
  }
  geometry() {
    return mergeGeometries(this.all, false)
  }
  dispose() {
    for (const g of this.all) {
      g.dispose()
    }
  }
}

/** Joins what `Mk` made. */
export const join = (l: Array<BufferGeometry>) => mergeGeometries(l, false)

/** Mix two colors, 0 to 1. */
export const hue = (a: string, b: string, t: number) => {
  const [x, y] = [parseInt(a.slice(1), 16), parseInt(b.slice(1), 16)]
  const ch = (s: number) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t)
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`
}

/** Colors that go together. */
export const C = {
  steel: '#9aa1a7',
  dark: '#26292e',
  rubber: '#1b1c1f',
  chrome: '#c6ccd1',
  brass: '#b8903f',
  wood: '#8a6240',
  woodDark: '#5d4129',
  pine: '#c9a46a',
  cream: '#efe7d4',
  paper: '#f2ecde',
  red: '#b83a2c',
  teal: '#2f7f86',
  mustard: '#d9a42b',
  blue: '#35588f',
  navy: '#26324a',
  green: '#4f7a3c',
  leaf: '#5f9444',
  grass: '#6f9a4a',
  stone: '#8d8a84',
  stoneDark: '#6b6964',
  skin: '#e0b08a',
  skinDark: '#9c6a46',
  white: '#f1efe9',
  black: '#141517',
  pink: '#e08aa0',
  orange: '#e07a2c',
  purple: '#6c4a8a',
  sky: '#7fb4d6',
  glass: '#16212e',
}

// ---------------------------------------------------------------- what a scene is made of

/** Where a scene stands: its middle on the ground, and which way its x points. */
export class Spot {
  c = 1
  s = 0
  x: number
  y: number
  z: number
  a: number
  constructor(x = 0, y = 0, z = 0, a = 0) {
    this.x = x
    this.y = y
    this.z = z
    this.a = a
    this.turn(a)
  }
  turn(a: number) {
    this.a = a
    this.c = Math.cos(a)
    this.s = Math.sin(a)
  }
  wx(lx: number, ly: number) {
    return this.x + this.c * lx - this.s * ly
  }
  wy(lx: number, ly: number) {
    return this.y + this.s * lx + this.c * ly
  }
}
/** What a scene is told every frame while somebody is near. */
export interface Tick {
  spot: Spot
  time: number
  dt: number
  /** 0 to 1, here. */
  wind: number
  /** Which way the wind blows, in the scene's own frame. */
  wx: number
  wy: number
  night: number
  hour: number
  /** From the eye. */
  d: number
  /** Something in the air, at a place in the scene's frame. */
  puff: (
    kind: Parameters<Here['motes']['burst']>[0],
    lx: number,
    ly: number,
    lz: number,
    n: number,
    o?: Parameters<Here['motes']['burst']>[5],
  ) => void
  /** A light at a place in the scene's frame. */
  lamp: (lx: number, ly: number, lz: number, color: string, much: number, reach: number) => void
}
/** Something that moves by itself: its own mesh, drawn only while one is near. `at` is where its pivot is, in the scene's frame. */
export interface Piece {
  geo: BufferGeometry
  at: V3
  run: (o: Mesh, t: Tick) => void
}
interface Person {
  x: number
  y: number
  z?: number | undefined
  h: number
  does: Move
  who?: string | undefined
  ink?: Partial<Palette> | undefined
}
/** Somebody who walks about: where they are in the scene's frame, set every frame while one is near. */
export interface Folk {
  x: number
  y: number
  z: number
  h: number
  does: Move
}
export interface Made {
  mk: Mk
  people: Array<Person>
  card: Picked['card']
  /** Where a click counts: in the scene's frame, and how far round it. */
  hit?: { at: V3; size: number }
  pieces?: Array<Piece>
  update?: (t: Tick) => void
  /** Moves the people of the scene about: `folk` is `people` in the same order. */
  walk?: (t: Tick, folk: Array<Folk>) => void
  /** Called when the scene is shown or put away. */
  show?: (on: boolean) => void
}
export interface Scene {
  id: string
  /** How far round its middle it reaches. */
  r: number
  /** Only between these hours (by the clock). */
  hours?: [number, number]
  /** Only stands in these countries (biomes); without, it stands in town and the mild lands. */
  biomes?: Array<Biome>
  make: (rng: () => number) => Made
}

// ---------------------------------------------------------------- lettering

/** Something drawn on the shared atlas: `w` x `h` pixels, drawn once when the scenes are raised. */
export interface Ink {
  w: number
  h: number
  draw: (c: CanvasRenderingContext2D, w: number, h: number) => void
  u0: number
  v0: number
  u1: number
  v1: number
}
const INKS: Array<Ink> = []
export const ink = (w: number, h: number, draw: Ink['draw']): Ink => {
  const i = { w, h, draw, u0: 0, v0: 0, u1: 1, v1: 1 }
  INKS.push(i)
  return i
}
/** Draws them all on one canvas. */
export const atlas = () => {
  const size = 2048
  const fine = TOUCH ? 0.5 : 1
  const c = document.createElement('canvas')
  c.width = c.height = size * fine
  const x = must(c.getContext('2d'))
  x.scale(fine, fine)
  let [px, py, row] = [2, 2, 0]
  for (const i of INKS) {
    if (px + i.w + 2 > size) {
      px = 2
      py += row + 4
      row = 0
    }
    x.save()
    x.translate(px, py)
    x.beginPath()
    x.rect(0, 0, i.w, i.h)
    x.clip()
    i.draw(x, i.w, i.h)
    x.restore()
    // Canvas y goes down, uv y goes up.
    ;[i.u0, i.u1, i.v1, i.v0] = [px / size, (px + i.w) / size, 1 - py / size, 1 - (py + i.h) / size]
    px += i.w + 4
    row = Math.max(row, i.h)
  }
  return c
}

/** Where a moving piece is: position, then turned about z, then tipped about y and rolled about x. */
export const place = (o: Object3D, x: number, y: number, z: number, yaw = 0, pitch = 0, roll = 0) => {
  o.position.set(x, y, z)
  o.rotation.set(roll, pitch, yaw, 'ZYX')
}

// ---------------------------------------------------------------- things that bend

const c_ = new Color()
/**
 * A cloth hanging from its left edge (u = 0) or from its top: a grid of `nx` x `ny` squares, `w` along x and `h` along z, one color per square from `color(i, j)`.
 * `wave` moves its points: the free parts follow the wind.
 */
export class Cloth {
  readonly geo = new BufferGeometry()
  private readonly pos: Float32Array
  private readonly nx: number
  private readonly ny: number
  private readonly w: number
  private readonly h: number
  constructor(w: number, h: number, nx: number, ny: number, color: (i: number, j: number) => string) {
    this.w = w
    this.h = h
    this.nx = nx
    this.ny = ny
    const n = (nx + 1) * (ny + 1)
    this.pos = new Float32Array(n * 3)
    const col = new Float32Array(n * 4)
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        c_.set(color(Math.min(i, nx - 1), Math.min(j, ny - 1)))
        col.set([c_.r, c_.g, c_.b, 0], (i + j * (nx + 1)) * 4)
      }
    }
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(35048))
    this.geo.setAttribute('paint', new BufferAttribute(col, 4))
    const idx: Array<number> = []
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i
        idx.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1)
      }
    }
    this.geo.setIndex(idx)
    this.geo.setAttribute('normal', new BufferAttribute(new Float32Array(n * 3), 3))
    this.wave(0, 0, 1, 0, 0)
  }
  /** `lift`: how far it stands out sideways (the wind). Direction of the wind (dx, dy) in the cloth's frame, which hangs along x with its face to y. */
  wave(time: number, wind: number, dx: number, dy: number, seed: number) {
    const { nx, ny, w, h, pos } = this
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const [u, v] = [i / nx, j / ny]
        // Free at the bottom, tied at the top: the wave grows with how far it hangs and with the wind.
        const free = v * v * (0.25 + wind)
        const ph = time * (2.2 + wind * 3.5) - u * 4.1 + seed
        const out = free * (0.016 * Math.sin(ph) + 0.01 * Math.sin(ph * 2.3 + u * 3 + 1))
        const side = wind * v * 0.05 * dy
        const k = (i + j * (nx + 1)) * 3
        pos[k] = (u - 0.5) * w + wind * v * 0.02 * dx
        pos[k + 1] = out + side
        pos[k + 2] = -v * h * (1 - 0.06 * wind * v)
      }
    }
    this.geo.getAttribute('position').needsUpdate = true
    // Cloth shifts slowly: new normals every third time are enough.
    if (this.turn++ % 3 === 0 || time === 0) {
      this.geo.computeVertexNormals()
    }
  }
  private turn = 0
}
/** A thin cord or ribbon of `n` points; set the points, call `update`. Three-sided, so it costs little. */
export class Strand {
  readonly geo = new BufferGeometry()
  private readonly pos: Float32Array
  private readonly r: number
  constructor(n: number, r: number, color: string) {
    this.r = r
    this.pos = new Float32Array(n * 3 * 3)
    const col = new Float32Array(n * 3 * 4)
    c_.set(color)
    for (let i = 0; i < n * 3; i++) {
      col.set([c_.r, c_.g, c_.b, 0], i * 4)
    }
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(35048))
    this.geo.setAttribute('paint', new BufferAttribute(col, 4))
    this.geo.setAttribute('normal', new BufferAttribute(new Float32Array(n * 3 * 3), 3))
    const idx: Array<number> = []
    for (let i = 0; i < n - 1; i++) {
      for (let k = 0; k < 3; k++) {
        const [a, b] = [i * 3 + k, i * 3 + ((k + 1) % 3)]
        idx.push(a, b, a + 3, b, b + 3, a + 3)
      }
    }
    this.geo.setIndex(idx)
  }
  /** Point i at (x, y, z) in the local frame of the mesh. */
  set(i: number, x: number, y: number, z: number) {
    const { pos, r } = this
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * 6.2832
      const o = (i * 3 + k) * 3
      pos[o] = x + Math.cos(a) * r
      pos[o + 1] = y + Math.sin(a) * r
      pos[o + 2] = z
    }
  }
  private turn = 0
  update() {
    this.geo.getAttribute('position').needsUpdate = true
    // The light changes slowly along a thin cord: new normals every third time are enough.
    if (this.turn++ % 3 === 0) {
      this.geo.computeVertexNormals()
    }
  }
}
