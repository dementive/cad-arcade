/** The city's building blocks: the palette of surfaces and the kit that collects every little box of the town and draws each shape in one call. Shaders and materials are in shaders.ts, the shapes in shapes.ts and the detail that fades with distance in lods.ts. */
import { keysOf, mapRecord, must } from '../../../core/must'
import type { Steps } from '../plan/pace'
import {
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  type ColorRepresentation,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { type Shades, STILL } from './shadows'
import { type KindName, KINDS, NAMES } from '../trees/kinds'
import { type ShapeName, SHAPES, LEAFY, FAR, DOTS, SIZES, TILE, SWAP } from './shapes'
import type { Materials } from './shaders'
import type { Lods, Lod } from './lods'
export { makeUniforms, moverMaterial, makeMaterials, beamMaterial, ALIVE } from './shaders'
export type { Uniforms, Materials } from './shaders'
export { LEAFY } from './shapes'
export type { ShapeName } from './shapes'
export { Lods, nearness } from './lods'

const m_ = new Matrix4()
const q_ = new Quaternion()
const p_ = new Vector3()
const s_ = new Vector3()
const c_ = new Color()
const Z = new Vector3(0, 0, 1)
/** Style of a plain part: glow at night, glow always, roughness, metalness. */
export type Style = [number, number, number, number]
export const MATTE: Style = [0, 0, 0, 0]
export const METAL: Style = [0, 0, 0.35, 0.8]
export const lamp = (night: number, always = 0): Style => [night, always, 0.6, 0]
/** Patterned surfaces, see PLAIN. */
export const TILES: Style = [0, 0, 1.78, 0]
export const SOLAR: Style = [0, 0, 2.1, 0]
export const STRIPES: Style = [0, 0, 3.8, 0]
export const RIBS: Style = [0, 0, 4.55, 0.2]
export const SLATES: Style = [0, 0, 5.6, 0]
export const PLANKS: Style = [0, 0, 6.8, 0]
export const GREENS: Style = [0, 0, 7.9, 0]
export const BLOCKS: Style = [0, 0, 9.85, 0]
export const STRAW: Style = [0, 0, 10.9, 0]
/** A heap of what comes off a part. */
export const CHIPS: Style = [0, 0, 13.36, 0.6]
const THATCH: Style = [0, 0, 12.9, 0]
/** Window glass, lit from inside after dark in the color of the part. */
export const LIT: Style = [1.5, 0, 11.12, 0]
export const SMOOTH: Style = [0, 0, 0.81, 0]
/** The same, for whatever holds something else up: drawn from any distance. */
export const held = (s: Style = MATTE): Style => [s[0], s[1], s[2], s[3] + 2]
const FLAT = new Set<ShapeName>(['box', 'block', 'roof', 'hip', 'barn', 'wedge', 'taper', 'spire', 'vault', 'eaves'])
const OVER = new Quaternion(1, 0, 0, 0)
interface Bin {
  m: Array<number>
  c: Array<number>
  b: Array<number>
  s: Array<number>
}
/** A building's dice, with the number of its household in front: 0 for none. */
const dice = (seed: number, home?: number) => Math.min(0.998, Math.max(0, seed)) + (home === undefined ? 0 : home + 1)
/** Somebody who is part of a place. `day`: goes home at night. */
export interface Idler {
  does: 'sit' | 'stand' | 'cheer'
  x: number
  y: number
  z: number
  h: number
  shirt: string
  size: number
  legs?: string
  skin?: string
  day?: boolean
}
/** Collects thousands of little boxes and draws each shape in one call. */
export class Kit {
  bins = mapRecord(SHAPES, (): Bin => ({ m: [], c: [], b: [], s: [] }))
  /** The ground point and dice of whatever is being built: its parts rise and fall together. */
  base: [number, number, number, number] = [0, 0, 0, 0]
  /** Where the current object's own axes sit. */
  frame = new Matrix4()
  /** How much bigger than drawn: storeys and window bays grow with it. */
  zoom = 1
  /** Both ends of everything one can climb. */
  steps: Array<[[number, number, number], [number, number, number]]> = []
  /** Stones and other low things a chair cannot stand in, and how far they reach. */
  stones: Array<[number, number, number]> = []
  /** Trees and how big: signs keep out of their shade. */
  trees: Array<[number, number, number]> = []
  /** Where smoke or steam comes out, and how thick. */
  fumes: Array<[number, number, number, number]> = []
  /** Where steam comes out of a roof pipe: the same, but not smoke. */
  vents: Array<[number, number, number, number]> = []
  /** Whoever belongs to it: they are drawn with the people in the street. */
  folk: Array<Idler> = []
  /** Whatever is big enough to stand in the way of a picture: where, and half how big. Known once it is all built. */
  big: Array<number> = []
  /** Start an object at a ground point, turned by `angle` about up. */
  /** Whatever is put down leans this way: with the slope it grows on. */
  lean: Quaternion | null = null
  at(x: number, y: number, z: number, angle = 0, seed = 0, home?: number, zoom = 1) {
    this.base = [x, y, z, dice(seed, home)]
    this.zoom = zoom
    this.frame.compose(
      p_.set(x, y, z),
      this.lean ? q_.setFromAxisAngle(Z, angle).premultiply(this.lean) : q_.setFromAxisAngle(Z, angle),
      s_.set(zoom, zoom, zoom),
    )
    return this
  }
  /** Remember how much there is, to look at only what comes after, or to take it back. */
  mark() {
    return [
      ...keysOf(this.bins).map((k) => this.bins[k].b.length / 4),
      this.fumes.length,
      this.vents.length,
      this.folk.length,
    ]
  }
  undo(mark: Array<number>) {
    keysOf(this.bins).forEach((k, i) => {
      const [b, n] = [this.bins[k], mark[i]!]
      b.m.length = n * 16
      b.c.length = n * 3
      b.b.length = n * 4
      b.s.length = n * 4
    })
    this.fumes.length = mark[mark.length - 3]!
    this.vents.length = mark[mark.length - 2]!
    this.folk.length = mark[mark.length - 1]!
  }
  /** The box, in axes turned by `angle` about a point, round everything solid put down since a mark. Plants and light do not count. */
  extent(mark: Array<number>, x: number, y: number, angle: number): [number, number, number, number] {
    const [c, s] = [Math.cos(angle), Math.sin(angle)]
    const out: [number, number, number, number] = [Infinity, -Infinity, Infinity, -Infinity]
    keysOf(this.bins).forEach((k, i) => {
      if (k === 'pool' || LEAFY.has(k)) {
        return
      }
      const { m, b } = this.bins[k]
      for (let n = mark[i]!; n < b.length / 4; n++) {
        const o = n * 16
        const [px, py] = [m[o + 12]! - x, m[o + 13]! - y]
        for (const [u, v] of [
          [-0.5, -0.5],
          [0.5, -0.5],
          [0.5, 0.5],
          [-0.5, 0.5],
        ] as const) {
          for (const w of [0, 1]) {
            const [qx, qy] = [
              px + m[o]! * u + m[o + 4]! * v + m[o + 8]! * w,
              py + m[o + 1]! * u + m[o + 5]! * v + m[o + 9]! * w,
            ]
            const [p, q] = [qx * c + qy * s, -qx * s + qy * c]
            if (p < out[0]) {
              out[0] = p
            }
            if (p > out[1]) {
              out[1] = p
            }
            if (q < out[2]) {
              out[2] = q
            }
            if (q > out[3]) {
              out[3] = q
            }
          }
        }
      }
    })
    return out
  }
  /** Start an object anywhere, the right way up for its own bit of ground. */
  stand(p: Vector3, x: Vector3, up: Vector3, seed = 0, home?: number) {
    this.base = [p.x, p.y, p.z, dice(seed, home)]
    this.zoom = 1
    this.frame.makeBasis(x, p_.crossVectors(up, x), up).setPosition(p)
    return this
  }
  /** One part, in the current object's axes: its bottom centre and its size. */
  put(
    shape: ShapeName,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    color: ColorRepresentation,
    style: ReadonlyArray<number> = MATTE,
    turn: Quaternion | number = 0,
  ) {
    let q = typeof turn === 'number' ? q_.setFromAxisAngle(Z, turn) : turn
    // Less than nothing high: it hangs from z, upside down. (Only turning a box inside out would show its back.)
    if (sz < 0) {
      ;[q, sz] = [q_.copy(q).multiply(OVER), -sz]
    }
    // On flat slopes straw runs down to the eaves, on round ones down from the tip.
    if (style === STRAW && FLAT.has(shape)) {
      style = THATCH
    }
    if (shape === 'ball' && sx + sy + sz - Math.max(sx, sy, sz) - Math.min(sx, sy, sz) > 0.5) {
      shape = 'globe'
    }
    m_.compose(p_.set(x, y, z), q, s_.set(sx, sy, sz)).premultiply(this.frame)
    this.raw(shape, m_, color, style)
    return this
  }
  /** A real person, in the current object's axes: `a` is where they look, along x at 0. Whoever sits has the seat at `z`. */
  person(
    does: Idler['does'],
    x: number,
    y: number,
    z: number,
    a: number,
    shirt: string,
    o: { size?: number; legs?: string; skin?: string; day?: boolean } = {},
  ) {
    const p = p_.set(x, y, z).applyMatrix4(this.frame)
    const e = this.frame.elements
    this.folk.push({
      ...o,
      does,
      shirt,
      x: p.x,
      y: p.y,
      z: p.z,
      h: a + Math.atan2(e[1], e[0]),
      size: (o.size ?? 1) * this.zoom,
    })
    return this
  }
  /** Smoke or steam, from a point in the current object's axes. */
  fume(x: number, y: number, z: number, size = 0.34) {
    const p = p_.set(x, y, z).applyMatrix4(this.frame)
    this.fumes.push([p.x, p.y, p.z, size * this.zoom])
    return this
  }
  /** Steam from a pipe, from a point in the current object's axes. */
  vent(x: number, y: number, z: number, size = 0.1) {
    const p = p_.set(x, y, z).applyMatrix4(this.frame)
    this.vents.push([p.x, p.y, p.z, size * this.zoom])
    return this
  }
  raw(shape: ShapeName, m: Matrix4, color: ColorRepresentation, style: ReadonlyArray<number> = MATTE) {
    if (!Number.isFinite(m.elements.reduce((a, b) => a + b, 0))) {
      return
    }
    const bin = this.bins[shape]
    bin.m.push(...m.elements)
    c_.set(color)
    // A bare roof gets tiles if it is red and slates if it is not.
    if (style === MATTE && (shape === 'roof' || shape === 'hip' || shape === 'barn')) {
      style = c_.r > c_.b * 1.9 ? TILES : SLATES
    }
    bin.c.push(c_.r, c_.g, c_.b)
    bin.b.push(...this.base)
    // A storey is a storey, whatever size the house was drawn at.
    if (this.zoom !== 1 && (shape === 'house' || shape === 'drum') && style[1]! > 0) {
      bin.s.push(style[0]!, style[1]! * this.zoom, style[2]! < 90 ? style[2]! * this.zoom : style[2]!, style[3]!)
    } else {
      bin.s.push(style[0]!, style[1]!, style[2]!, style[3]!)
    }
  }
  /** How many of these there are so far. */
  many(shape: ShapeName) {
    return this.bins[shape].b.length / 4
  }
  /** Takes some of them away again, by number. */
  drop(shape: ShapeName, gone: Set<number>) {
    if (gone.size === 0) {
      return
    }
    const bin = this.bins[shape]
    for (const [k, n] of [
      ['m', 16],
      ['c', 3],
      ['b', 4],
      ['s', 4],
    ] as const) {
      bin[k] = bin[k].filter((_, i) => !gone.has(Math.floor(i / n)))
    }
  }
  /**
   * Something that grows, `h` high, with its foot at a point of the current object's axes. `wide`: how much wider than its kind is by itself. `second`: blossom, fruit,
   * or what some of the leaves turn into. `snow`: how much lies on it all year round. `glow`: how much it shines at night.
   */
  plant(
    kind: KindName,
    x: number,
    y: number,
    z: number,
    h: number,
    main: ColorRepresentation,
    o: {
      second?: ColorRepresentation
      bark?: ColorRepresentation
      wide?: number
      turn?: Quaternion | number
      snow?: number
      glow?: number
    } = {},
  ) {
    const w = KINDS[kind].w * h * (o.wide ?? 1)
    const second = c_.set(o.second ?? main).getHex()
    return this.put(
      'plant',
      x,
      y,
      z,
      w,
      w,
      h,
      main,
      [
        NAMES.indexOf(kind),
        second,
        c_.set(o.bark ?? '#5d4a3a').getHex(),
        Math.min(0.99, o.snow ?? 0) + Math.round((o.glow ?? 0) * 20),
      ],
      o.turn ?? 0,
    )
  }
  /** A thin bar between two points of the current object's axes. */
  bar(
    shape: ShapeName,
    a: [number, number, number],
    b: [number, number, number],
    thick: number,
    color: ColorRepresentation,
    style: ReadonlyArray<number> = MATTE,
  ) {
    const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const len = d.length()
    const q = new Quaternion().setFromUnitVectors(Z, d.divideScalar(len !== 0 ? len : 1))
    return this.put(shape, a[0], a[1], a[2], thick, thick, len, color, style, q)
  }
  /** Every bracket put down so far: the middle of its top, which way it points, its size. Say how deep it may go. */
  corbels(
    room: (x: number, y: number, z: number, nx: number, ny: number, out: number, wide: number, deep: number) => number,
  ) {
    const { m, s, b } = this.bins.wedge
    for (let i = 0; i < b.length / 4; i++) {
      const o = i * 16
      // Upside down and carrying.
      if (s[i * 4 + 3]! < 1.5 || m[o + 10]! > 0) {
        continue
      }
      const [out, deep] = [Math.hypot(m[o + 4]!, m[o + 5]!), -m[o + 10]!]
      const d = Math.max(
        0.02,
        room(
          m[o + 12]!,
          m[o + 13]!,
          m[o + 14]!,
          -m[o + 4]! / out,
          -m[o + 5]! / out,
          out,
          Math.hypot(m[o]!, m[o + 1]!),
          deep,
        ),
      )
      if (d < deep) {
        m[o + 10] = -d
      }
    }
  }
  get count() {
    return Object.values(this.bins).reduce((n, b) => n + b.b.length / 4, 0)
  }
  *build(materials: Materials, lods: Lods, shades?: Shades): Steps<Group> {
    const group = new Group()
    group.name = STILL
    const key = (x: number, y: number, z: number, t: number) =>
      `${Math.floor(x / t)},${Math.floor(y / t)},${Math.floor(z / t)}`
    for (const name of keysOf(this.bins)) {
      const bin = this.bins[name]
      // What grows is drawn all together: see trees/forest.ts.
      const count = LEAFY.has(name) ? 0 : bin.b.length / 4
      if (count === 0) {
        continue
      }
      yield
      const facade = name === 'house' || name === 'drum'
      // Corners that are the same are worked out once.
      const lean = (g: BufferGeometry) => {
        g.deleteAttribute('uv')
        return g.index ? g : mergeVertices(g, 1e-4)
      }
      const shape = lean(SHAPES[name]())
      const [poor, dot] = [FAR, DOTS].map((l) => l[name] && lean(l[name]()))
      const side: Array<number> = [0, 0, 0]
      const sizes = Uint8Array.from({ length: count }, (_, i) => {
        const o = i * 16
        for (let c = 0; c < 3; c++) {
          side[c] = Math.hypot(bin.m[o + c * 4]!, bin.m[o + c * 4 + 1]!, bin.m[o + c * 4 + 2]!)
        }
        side.sort((x, y) => x - y)
        const lit = bin.s[i * 4]! > 2 || bin.s[i * 4 + 1]! > 0.09
        const middle = name === 'pool' ? 0.3 : side[1]! * (lit && !facade ? 2.3 : 1)
        return !facade && bin.s[i * 4 + 3]! > 1.5 ? SIZES.length - 1 : SIZES.findIndex((q) => middle < q.side)
      })
      yield
      // Asking for one more thing to be drawn costs as much as a few thousand corners: a tile with next to nothing in it joins its neighbours.
      const place = (i: number, t: number) => key(bin.b[i * 4]!, bin.b[i * 4 + 1]!, bin.b[i * 4 + 2]!, t)
      const fit = (size: number, t: number) => {
        const own = [...sizes.keys()].filter((i) => sizes[i] === size)
        for (; t < 500; t *= 1.6) {
          if ((own.length * must(shape.index, 'index').count) / 3 / new Set(own.map((i) => place(i, t))).size > 5000) {
            return t
          }
        }
        return Infinity
      }
      const few = TILE[name] ?? 999
      const fits = SIZES.map(({ tile }, size) =>
        size < 2 ? [fit(size, Math.min(tile, few))] : [fit(size, tile), few < tile ? fit(size, few) : Infinity],
      )
      const tiles = new Map<string, { size: number; ids: Array<number>; level: number; up?: string | undefined }>()
      for (let i = 0; i < count; i++) {
        const size = sizes[i]!
        // Small tiles while near, in big ones, in one for the whole side: from afar a side is a handful of draws.
        const [t = 0, small = 0] = fits[size]!
        const big = `${size}:${t === Infinity ? 'all' : place(i, t)}`
        const levels =
          size < 2 || t === Infinity ? [big] : [`${size}:all`, big, ...(small < t ? [`${big}:${place(i, small)}`] : [])]
        levels.forEach((id, level) => {
          const q = tiles.get(id)
          if (q) {
            q.ids.push(i)
          } else {
            tiles.set(id, { size, ids: [i], level: size < 2 ? -1 : level, up: levels[level - 1]! })
          }
        })
      }
      yield
      const made = new Map<string, Lod>()
      // Deepest first, so that every tile knows what is in it.
      for (const [id, { size, ids, level, up }] of [...tiles].reverse()) {
        yield
        const kids = [...made.values()].filter((l) => l.up === id)
        // One tile in one tile: the outer one adds nothing.
        if (kids.length === 1) {
          kids[0]!.up = up
          continue
        }
        const n = ids.length
        const m = new Float32Array(n * 16)
        const c = new Float32Array(n * 3)
        const b = new Float32Array(n * 4)
        const st = new Float32Array(n * 4)
        const box = new Box3()
        let reach = 0
        ids.forEach((i, j) => {
          for (let q = 0; q < 16; q++) {
            m[j * 16 + q] = bin.m[i * 16 + q]!
          }
          for (let q = 0; q < 3; q++) {
            c[j * 3 + q] = bin.c[i * 3 + q]!
          }
          for (let q = 0; q < 4; q++) {
            b[j * 4 + q] = bin.b[i * 4 + q]!
            st[j * 4 + q] = bin.s[i * 4 + q]!
          }
          const o = i * 16
          box.expandByPoint(p_.set(bin.m[o + 12]!, bin.m[o + 13]!, bin.m[o + 14]))
          reach = Math.max(
            reach,
            Math.hypot(bin.m[o]!, bin.m[o + 1]!, bin.m[o + 2]!),
            Math.hypot(bin.m[o + 4]!, bin.m[o + 5]!, bin.m[o + 6]!),
            Math.hypot(bin.m[o + 8]!, bin.m[o + 9]!, bin.m[o + 10]!),
          )
        })
        const with_ = (from: BufferGeometry) => {
          const g = new BufferGeometry()
          for (const a of ['position', 'normal']) {
            g.setAttribute(a, from.getAttribute(a))
          }
          if (from.index) {
            g.setIndex(from.index)
          }
          g.setAttribute('aBase', base)
          g.setAttribute('aStyle', style)
          // One pair of numbers for all of them.
          if (poor || dot) {
            g.setAttribute('aDoor', new InstancedBufferAttribute(new Float32Array([0, 1]), 2, false, 1e6))
          }
          return g
        }
        const base = new InstancedBufferAttribute(b, 4)
        const style = new InstancedBufferAttribute(st, 4)
        // The very small ones have the simpler shape from the start.
        const steps = [
          { from: 0, g: with_(size === 0 ? (poor ?? shape) : shape) },
          ...(poor && size !== 0 ? [{ from: SWAP[name] ?? 16, g: with_(poor) }] : []),
          ...(dot ? [{ from: 170, g: with_(dot) }] : []),
        ]
        const near = steps[0]!.g
        const still = name === 'pool' ? materials.pool : facade ? materials.facade : materials.plain
        const mesh = new InstancedMesh(near, still, n)
        mesh.instanceMatrix.array.set(m)
        mesh.instanceColor = new InstancedBufferAttribute(c, 3)
        if (name === 'pool') {
          mesh.renderOrder = 3
        } else {
          mesh.receiveShadow = true
        }
        mesh.name = `${name}${size}`
        group.add(mesh)
        let twin: InstancedMesh | null = null
        if (steps.length > 1) {
          twin = new InstancedMesh(near, facade ? materials.doors.facade : materials.doors.plain, 0)
          twin.instanceMatrix = mesh.instanceMatrix
          twin.instanceColor = mesh.instanceColor
          twin.count = n
          twin.receiveShadow = true
          twin.name = `${mesh.name}~`
          group.add(twin)
        }
        const center = box.getCenter(new Vector3())
        const lod: Lod = {
          mesh,
          center,
          radius: box.getSize(s_).length() / 2 + reach,
          away: SIZES[size]!.away,
          steps,
          now: 0,
          before: 0,
          since: 0,
          still,
          twin,
          seen: 0,
          night: name === 'pool',
          owner: null,
        }
        lod.up = up
        if (kids.length !== 0) {
          lod.kids = kids
          // A little sooner than its first change of shape, so that the small ones are done with it before one big one takes their place.
          lod.split = Math.max(level === 0 ? 72 : 0, (SWAP[name] ?? 16) * 1.15)
        }
        made.set(id, lod)
        lods.add(lod)
        if (!shades || name === 'pool') {
          continue
        }
        // The sun sees the smallest tiles close up, and one lot of simple shapes for the whole part.
        const cast = (from: BufferGeometry, wide: boolean) => {
          const twin = new InstancedMesh(with_(from), materials.cast, 0)
          twin.instanceMatrix = mesh.instanceMatrix
          twin.count = n
          shades.add(twin, center, lod.radius, Math.min(2, size), wide)
        }
        if (kids.length === 0) {
          cast(poor ?? shape, false)
        }
        if (!up && size >= 2) {
          cast(poor ?? shape, true)
        }
      }
      const { m } = this.bins[name]
      for (let i = 0; i < m.length; i += 16) {
        const [a, b, c] = [
          Math.hypot(m[i]!, m[i + 1]!, m[i + 2]!),
          Math.hypot(m[i + 4]!, m[i + 5]!, m[i + 6]!),
          Math.hypot(m[i + 8]!, m[i + 9]!, m[i + 10]!),
        ]
        // A long thin thing hides no more than the two widest sides of it.
        const r = Math.sqrt((a * b * c) / Math.min(a, b, c)) / 2
        if (r <= 0.3) {
          continue
        }
        // A mast is a row of points, or nobody would notice that it crosses the picture.
        const long = Math.max(a, b, c)
        const k = Math.min(14, Math.max(1, Math.round(long / r / 1.6)))
        const o = long === c ? 8 : long === b ? 4 : 0
        for (let j = 0; j < k; j++) {
          const t = (j + 0.5) / k - 0.5
          this.big.push(
            m[i + 12]! + m[i + 8]! / 2 + m[i + o]! * t,
            m[i + 13]! + m[i + 9]! / 2 + m[i + o + 1]! * t,
            m[i + 14]! + m[i + 10]! / 2 + m[i + o + 2]! * t,
            r / Math.sqrt(k),
          )
        }
      }
      // The checks want to know what was really built.
      if (Reflect.get(globalThis, '__keepKit') !== true) {
        this.bins[name] = { m: [], c: [], b: [], s: [] }
      }
    }
    // A thousand tiles that never move need no new places every frame.
    const was = new Matrix4()
    let placed = false
    group.updateMatrixWorld = () => {
      group.updateWorldMatrix(false, false)
      if (placed && was.equals(group.matrixWorld)) {
        return
      }
      placed = true
      was.copy(group.matrixWorld)
      for (const c of group.children) {
        c.matrixWorld.copy(was)
      }
    }
    return group
  }
}
/** What is in a kit so far: how many pieces, and how many triangles from close by and from further off. For the gallery and the checks. */
export const weigh = (k: Kit) => {
  let [parts, near, far] = [0, 0, 0]
  const tris = (g: BufferGeometry) => {
    const n = (g.index?.count ?? g.getAttribute('position').count) / 3
    g.dispose()
    return n
  }
  for (const name of keysOf(k.bins)) {
    const n = k.bins[name].b.length / 4
    if (n === 0 || LEAFY.has(name)) {
      continue
    }
    const full = tris(SHAPES[name]())
    parts += n
    near += n * full
    far += n * (FAR[name] ? tris(FAR[name]()) : full)
  }
  return { parts, near, far }
}
/** Paint every vertex of a geometry one colour, for merging small models. `glow` is stored in alpha. */
export const paint = (g: BufferGeometry, color: ColorRepresentation, glow = 0) => {
  const n = g.getAttribute('position').count
  const a = new Float32Array(n * 4)
  c_.set(color)
  for (let i = 0; i < n; i++) {
    a.set([c_.r, c_.g, c_.b, glow], i * 4)
  }
  g.setAttribute('paint', new BufferAttribute(a, 4))
  g.deleteAttribute('uv')
  return g.index ? g.toNonIndexed() : g
}
export const boxes = (list: Array<[number, number, number, number, number, number, string, number?]>) =>
  mergeGeometries(
    list.map(([x, y, z, w, d, h, c, glow]) => paint(new BoxGeometry(w, d, h).translate(x, y, z + h / 2), c, glow ?? 0)),
  )
/** A flat fan of light on the road ahead. It multiplies what it falls on, so the road stays a road. */
export const beamGeometry = (l: number, w: number, z = 0.03) => {
  const g = new BufferGeometry()
  g.setAttribute(
    'position',
    new BufferAttribute(
      new Float32Array([0, -w * 0.14, z, l, -w / 2, z, l, w / 2, z, 0, -w * 0.14, z, l, w / 2, z, 0, w * 0.14, z]),
      3,
    ),
  )
  g.setAttribute(
    'color',
    new BufferAttribute(new Float32Array([3.4, 3, 2.3, 0, 0, 0, 0, 0, 0, 3.4, 3, 2.3, 0, 0, 0, 3.4, 3, 2.3]), 3),
  )
  return g
}
