import type { Leafage } from './leaves'
import { once, TOUCH } from '../../../core/phone'
import { must } from '../../../core/must'
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataArrayTexture,
  DataTexture,
  DynamicDrawUsage,
  Float32BufferAttribute,
  FloatType,
  Frustum,
  GLSL3,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  NearestFilter,
  NoBlending,
  type Object3D,
  OrthographicCamera,
  type PerspectiveCamera,
  RepeatWrapping,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Sphere,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { type Kit, LEAFY, type ShapeName, type Uniforms } from '../render/kit'
import type { Steps } from '../plan/pace'
import { relight } from '../render/shade'
import { type Shades, STILL } from '../render/shadows'
import { BARK, BARKS } from './bark'
import { CAST_F, CAST_V, FAR_F, FAR_V, HALF_F, HALF_V, NEAR_F, NEAR_V, SHOT_F, SHOT_V } from './glsl'
import { type Kind, type KindName, KINDS, NAMES } from './kinds'
import { LINE, Nursery, type Stock } from './nursery'
import { FLOATS } from './sprout'

/*
 * Everything that grows, on every side of the part, in two draws. Near ones are drawn leaf by leaf, fewer and larger ones the further off they are; far ones are one square each,
 * with pictures on it that were taken from the near ones while loading, with depth and slopes, so that sun, snow and mist work on both alike.
 * What stands where, and what a leaf looks like, the graphics chip looks up by number: a tree costs a line in a list, not a draw.
 */

/** Squares that are drawn in one go. */
const LOT = 32
/** Views across, and up. */
const GRID = 5
/** What the old round shapes of a kit stand for. */
const PLAIN: Partial<Record<ShapeName, KindName>> = {
  leaf: 'clump',
  oak: 'crown',
  poplar: 'column',
  fir: 'cone',
  palm: 'fronds',
  tuft: 'tuft',
  agave: 'rosette',
  banana: 'leaves',
  weep: 'strands',
}

interface Box {
  mid: Array<number>
  wide: number
  half: number
}
type Form = Stock['forms'][number] & { far: number; /** What its picture has to hold. */ box: Box }
/** What the shaders of the forest share, from the first kit on. */
interface Own {
  uPlants: { value: DataTexture }
  uTrees: { value: DataTexture }
  uForms: { value: DataTexture }
  uLeaf: { value: DataTexture }
  uLie: { value: DataTexture }
  uBark: { value: DataArrayTexture }
  uLeafSize: { value: Vector2 }
  uShotA: { value: Texture | null }
  uShotB: { value: Texture | null }
  uShotSize: { value: Vector2 }
}
interface Tree {
  m: Array<number>
  b: Array<number>
  c: Array<number>
  second: number
  bark: number
  snow: number
  glow: number
  kind: KindName
  plain: boolean
  owner: Object3D | null
}

const c_ = new Color()
const m_ = new Matrix4()
const f_ = new Frustum()
const hash = (s: number, k: number) => {
  const v = Math.sin(s * 127.1 + k * 311.7) * 43758.5453
  return v - Math.floor(v)
}

const floats = (data: Float32Array, w: number, h: number) => {
  const t = new DataTexture(data, w, h, RGBAFormat, FloatType)
  t.minFilter = t.magFilter = NearestFilter
  t.generateMipmaps = false
  t.needsUpdate = true
  return t
}
/** The leaves at half the size: four points become one. Their colors are weighed by how solid they are already. */
const smaller = ({ color, lie, wide, high }: Leafage): Leafage => {
  const [w, h] = [wide / 2, high / 2]
  const half = (from: Uint8Array) => {
    const to = new Uint8Array(w * h * 4)
    for (let y = 0, o = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const a = (y * 2 * wide + x * 2) * 4
        const b = a + wide * 4
        for (let k = 0; k < 4; k++, o++) {
          to[o] = (from[a + k]! + from[a + 4 + k]! + from[b + k]! + from[b + 4 + k]! + 2) >> 2
        }
      }
    }
    return to
  }
  return { color: half(color), lie: half(lie), wide: w, high: h }
}
/** A picture that is looked at from near and far. */
const picture = <T extends DataTexture | DataArrayTexture>(t: T) => {
  t.format = RGBAFormat
  t.minFilter = LinearMipmapLinearFilter
  t.magFilter = LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

/** How many of its leaves are drawn when it is so many pixels high, and how much larger each is for it. */
const thinned = (plant: Form['plant'], high: number): [keep: number, grown: number] => {
  if (!plant.thin) {
    return [1, 1]
  }
  const keep = Math.min(1, (high / 460) ** 0.75 * Math.max(0.6, 1500 / plant.leaves))
  return [keep, Math.min(2.1, keep ** -0.42)]
}

/** How many pieces of its wood are worth a line then: none that are thinner than a third of a pixel, or two thirds among leaves. */
const stout = (plant: Form['plant'], high: number) => {
  const fine = ((plant.leaves > 300 ? 1.3 : 0.6) * plant.half) / high
  let [lo, hi] = [0, plant.wood]
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (plant.thick[m]! > fine) {
      lo = m + 1
    } else {
      hi = m
    }
  }
  return lo
}

/** The few leaves of a small tree are larger, and reach further out. */
const roomFor = ({ plant, at }: Stock['forms'][number], far: number, data: Float32Array): Box => {
  const {
    mid: [x, y, z],
    half,
  } = plant
  const [keep, grown] = thinned(plant, far * 0.82)
  let [wide, lo, hi] = [plant.wide, z - half, z + half]
  const from = (at + plant.wood) * FLOATS
  for (let i = from; i < from + Math.ceil(plant.leaves * keep) * FLOATS; i += 16) {
    wide = Math.max(wide, Math.hypot(data[i]! + data[i + 4]! * grown - x, data[i + 1]! + data[i + 5]! * grown - y))
    const h = data[i + 2]! + data[i + 6]! * grown
    lo = Math.min(lo, h)
    hi = Math.max(hi, h)
  }
  return { mid: [x, y, (lo + hi) / 2], wide, half: (hi - lo) / 2 }
}

export class Forest {
  readonly group = new Group()
  private trees: Array<Tree> = []
  private forms: Array<Form> = []
  private boxes = new Map<Form, [number, number, number, number]>()
  /** The sides of the part things grow on. */
  private sides: Array<Object3D> = []
  private near!: Mesh<InstancedBufferGeometry, ShaderMaterial>
  private far!: Mesh<InstancedBufferGeometry, ShaderMaterial>
  private shots?: WebGLRenderTarget
  private own?: Own
  /** Where the trees stand on their sheet, as the shaders read it. */
  private table = new Float32Array(0)
  private pickData = new Float32Array(4 * 4096)
  private moreData = new Float32Array(2 * 4096)
  private spotData = new Float32Array(2)
  private pick = new InstancedBufferAttribute(this.pickData, 4)
  private more = new InstancedBufferAttribute(this.moreData, 2)
  private spots = new InstancedBufferAttribute(this.spotData, 2)
  /** For every tree: its middle, how far it reaches, how high it is, which form, how large. */
  private where = new Float64Array(0)
  private readonly was = new Matrix4()
  private seen = ''
  /** What stands where: the kind of every tree, and the table of where they stand as the graphics chip reads it (none before they are planted). */
  standing(): { trees: ReadonlyArray<{ kind: string }>; table: Float32Array | undefined } {
    return { trees: this.trees, table: this.own === undefined ? undefined : this.table }
  }
  private readonly asked = new Set<KindName>()
  /** Raises the plants beside the page, from the first kit on. */
  private helper?: Worker | undefined
  /** `alone`: without a helper, for whoever cannot wait. */
  readonly u: Uniforms
  private readonly alone: boolean
  constructor(u: Uniforms, alone = false) {
    this.u = u
    this.alone = alone
    this.group.name = STILL
  }

  /** Everything that grows in a kit. Before the kit is built: that throws it away. `owner`: the side of the part it is on. */
  take(k: Kit, owner: Object3D | null = null) {
    for (const name of LEAFY) {
      const { m, b, c, s } = k.bins[name]
      for (let i = 0; i < b.length / 4; i++) {
        const plain = name !== 'plant'
        const style = plain ? [0, 0, 0x5d4a3a, 0] : s.slice(i * 4, i * 4 + 4)
        this.trees.push({
          m: m.slice(i * 16, i * 16 + 16),
          b: b.slice(i * 4, i * 4 + 4),
          c: c.slice(i * 3, i * 3 + 3),
          owner,
          plain,
          kind: plain ? PLAIN[name]! : NAMES[style[0]!]!,
          second: plain ? c_.setRGB(c[i * 3]!, c[i * 3 + 1]!, c[i * 3 + 2]!).getHex() : style[1]!,
          bark: style[2]!,
          snow: style[3]! % 1,
          glow: Math.floor(style[3]!) / 20,
        })
      }
    }
    const fresh = [...new Set(this.trees.map((t) => t.kind))].filter((n) => !this.asked.has(n))
    if (this.alone || fresh.length === 0) {
      return
    }
    for (const n of fresh) {
      this.asked.add(n)
    }
    this.helper ??= new Worker(new URL('./nursery.worker.ts', import.meta.url), { type: 'module' })
    this.helper.postMessage(fresh)
  }
  /** Everything the helper has raised, or nothing if it did not come to work. */
  private async fetch() {
    const { helper } = this
    if (!helper) {
      return null
    }
    const stock = await new Promise<Stock | null>((done) => {
      helper.onmessage = ({ data }: MessageEvent<Stock>) => done(data)
      helper.onerror = () => done(null)
      helper.postMessage(null)
    })
    helper.terminate()
    this.helper = undefined
    return stock
  }

  /** Grows one of everything that is wanted, and says where all of them stand. */
  *open(shades?: Shades): Steps {
    const { trees, u } = this
    const kinds = [...new Set(trees.map((t) => t.kind))]
    this.sides = [...new Set(trees.map((t) => t.owner))].filter((o): o is Object3D => !!o)
    yield 'Planting trees…'
    const fetched: Array<Stock | null> = []
    if (this.helper) {
      yield this.fetch().then((q) => {
        fetched.push(q)
      })
    }
    let stock = fetched[0] ?? null
    if (!stock) {
      const own = new Nursery()
      yield* own.raise(kinds)
      stock = own.pack()
    }
    const { forms: list, plants, bark } = stock
    const leaves = TOUCH ? smaller(stock.leaves) : stock.leaves
    this.forms = list.map((f) => {
      const far = Math.round(((KINDS[f.name] as Kind).far ?? 0) * 0.78)
      return { ...f, far, box: far !== 0 ? roomFor(f, far, plants) : f.plant }
    })
    const first = new Map<KindName, number>()
    for (const [i, f] of list.entries()) {
      if (!first.has(f.name)) {
        first.set(f.name, i)
      }
    }
    yield
    const n = trees.length
    const wide = 1024
    const table = new Float32Array(Math.max(1, Math.ceil((n * 8) / wide)) * wide * 4)
    this.where = new Float64Array(n * 8)
    this.table = table
    for (const [i, t] of trees.entries()) {
      if (i % 500 === 499) {
        yield
      }
      const kind = KINDS[t.kind] as Kind
      const seed = t.b[3]! % 1
      const g = must(first.get(t.kind)) + Math.floor(hash(seed + i * 0.0137, 3) * kind.seeds)
      const { plant } = this.forms[g]!
      const m = t.m
      // Kits speak of boxes one wide; a plant has its own width.
      for (let k = 0; k < 8; k++) {
        m[k]! /= kind.w
      }
      const l = [0, 4, 8].map((k) => Math.hypot(m[k]!, m[k + 1]!, m[k + 2]!))
      const size = Math.cbrt(l[0]! * l[1]! * l[2]!)
      const q = i * 32
      const [d, e, h] = [hash(seed, 1) - 0.5, hash(seed, 2) - 0.5, hash(seed, 5) - 0.5]
      // No two of a kind have quite the same green.
      const tint = [1 + d * 0.2 + e * 0.16, 1 + d * 0.2, 1 + d * 0.2 - e * 0.2]
      table.set([m[0]!, m[4]!, m[8]!, m[12]!, m[1]!, m[5]!, m[9]!, m[13]!, m[2]!, m[6]!, m[10]!, m[14]!], q)
      table.set([t.c[0]! * tint[0]!, t.c[1]! * tint[1]!, t.c[2]! * tint[2]!, seed], q + 12)
      c_.setHex(t.second)
      table.set([c_.r * (1 + h * 0.16), c_.g * (1 + h * 0.16), c_.b * (1 + h * 0.16), t.snow], q + 16)
      c_.setHex(t.bark)
      table.set([c_.r, c_.g, c_.b, size], q + 20)
      table.set(t.b, q + 24)
      const c = plant.mid
      const mid = [0, 1, 2].map((k) => m[12 + k]! + m[k]! * c[0] + m[4 + k]! * c[1] + m[8 + k]! * c[2])
      const reach = Math.hypot(Math.max(l[0]!, l[1]!) * plant.wide, l[2]! * plant.half)
      table.set([t.glow, g, kind.soft ?? 1, Math.max(0.05, l[2]! * (plant.mid[2] + plant.half))], q + 28)
      this.where.set(
        [...mid, reach, 2 * Math.max(Math.max(l[0]!, l[1]!) * plant.wide, l[2]! * plant.half), g, size, 0],
        i * 8,
      )
    }
    yield
    const forms = new Float32Array(this.forms.length * 16)
    const rind = once(picture(new DataArrayTexture(bark, BARK, BARK, BARKS.length)))
    rind.wrapS = rind.wrapT = RepeatWrapping
    const own: Own = {
      uPlants: { value: once(floats(plants, (LINE * FLOATS) / 4, plants.length / LINE / FLOATS)) },
      uTrees: { value: floats(table, wide, table.length / 4 / wide) },
      uForms: { value: floats(forms, this.forms.length * 4, 1) },
      uLeaf: { value: once(picture(new DataTexture(leaves.color, leaves.wide, leaves.high))) },
      uLie: { value: once(picture(new DataTexture(leaves.lie, leaves.wide, leaves.high))) },
      uBark: { value: rind },
      uLeafSize: { value: new Vector2(leaves.wide, leaves.high) },
      uShotA: { value: null },
      uShotB: { value: null },
      uShotSize: { value: new Vector2(1, 1) },
    }
    this.own = own
    this.lay(forms)
    const make = (vertexShader: string, fragmentShader: string, more: object = {}) => {
      const s = { uniforms: {} satisfies Record<string, { value: unknown }>, vertexShader, fragmentShader }
      relight(s, u, 'vec4(0.)')
      Object.assign(s.uniforms, own)
      return new ShaderMaterial({ ...s, side: 2, blending: NoBlending, ...more })
    }
    const lot = new InstancedBufferGeometry()
    lot.setAttribute(
      'position',
      new Float32BufferAttribute(Array.from({ length: LOT * 4 }, (_, i) => [i % 4, i >> 2, 0]).flat(), 3),
    )
    lot.setIndex(Array.from({ length: LOT }, (_, i) => [0, 1, 2, 2, 1, 3].map((k) => i * 4 + k)).flat())
    this.near = new Mesh(lot, make(NEAR_V, NEAR_F, { alphaToCoverage: true }))
    this.lists(4096)
    const one = this.square()
    this.spotData = new Float32Array(Math.max(1, n) * 2)
    this.spots = new InstancedBufferAttribute(this.spotData, 2)
    this.spots.setUsage(DynamicDrawUsage)
    one.setAttribute('aFar', this.spots)
    this.far = new Mesh(one, make(FAR_V, FAR_F, { alphaToCoverage: true }))
    for (const m of [this.near, this.far]) {
      m.frustumCulled = false
      m.geometry.instanceCount = 1
      m.name = 'forest'
    }
    this.group.add(this.near, this.far)
    if (shades) {
      yield* this.cast(shades)
    }
    if (n === 0) {
      this.group.visible = false
    }
    this.trees = trees.map((t) => ({ ...t, m: [], b: [], c: [] }))
  }
  private square() {
    const g = new InstancedBufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    return g
  }
  private lists(n: number) {
    const [a, b] = [new Float32Array(n * 4), new Float32Array(n * 2)]
    a.set(this.pickData.subarray(0, a.length))
    b.set(this.moreData.subarray(0, b.length))
    this.pickData = a
    this.moreData = b
    this.pick = new InstancedBufferAttribute(a, 4).setUsage(DynamicDrawUsage)
    this.more = new InstancedBufferAttribute(b, 2).setUsage(DynamicDrawUsage)
    const g = this.near.geometry
    g.setAttribute('aPick', this.pick)
    g.setAttribute('aMore', this.more)
  }

  // ---------------------------------------------------------------- pictures for far off

  /** Where the pictures of every plant go on the sheet. */
  private lay(forms: Float32Array) {
    const W = 2048
    let [x, y, row] = [0, 0, 0]
    const boxes = new Map<Form, [number, number, number, number]>()
    for (const f of this.forms.filter((q) => q.far !== 0).sort((a, b) => b.far - a.far)) {
      const { wide, half } = f.box
      const h = Math.round(f.far * (TOUCH ? 0.6 : 1))
      const w = Math.max(12, Math.ceil(h * Math.min(1, wide / Math.max(half, wide * 0.8))))
      if (x + w * GRID > W) {
        x = 0
        y += row
        row = 0
      }
      boxes.set(f, [x, y, w, h])
      x += w * GRID
      row = Math.max(row, h * GRID)
    }
    const H = Math.max(16, y + row)
    must(this.own, 'own').uShotSize.value.set(W, H)
    this.forms.forEach((f, i) => {
      const { mid, wide, half } = f.box
      const [a, b, w, h] = boxes.get(f) ?? [0, 0, 1, 1]
      forms.set([...mid, wide, half, 0, w / W, h / H, a / W, b / H, w, h], i * 16)
    })
    this.boxes = boxes
  }
  /** Takes a picture of every kind of tree from twenty-five sides: what it is made of, not how it is lit. */
  *bake(gl: WebGLRenderer): Steps {
    const { forms } = this
    const own = must(this.own, 'own')
    const size = own.uShotSize.value
    const target = (w: number, h: number, mips: boolean, depth: boolean) =>
      new WebGLRenderTarget(w, h, {
        count: 2,
        depthBuffer: depth,
        generateMipmaps: mips,
        minFilter: mips ? LinearMipmapLinearFilter : LinearFilter,
        magFilter: LinearFilter,
      })
    const shots = (this.shots = target(size.x, size.y, true, false))
    own.uShotA.value = shots.textures[0]!
    own.uShotB.value = shots.textures[1]!
    // One at a time: together they would hold up the page.
    for (const k of ['uPlants', 'uLeaf', 'uLie', 'uBark'] as const) {
      gl.initTexture(own[k].value)
      yield
    }
    const list = forms.filter((f) => f.far !== 0)
    if (list.length === 0) {
      return
    }
    const [tw = 0, th = 0] = [0, 1].map((k) => Math.max(...list.map((f) => must(this.boxes.get(f))[2 + k]!)) * GRID * 2)
    const big = target(tw, th, false, true)
    const uniforms = {
      ...own,
      uForm0: { value: new Vector4() },
      uTall: { value: 1 },
      uPx: { value: 1 },
      uKeep: { value: new Vector2(1, 1) },
    }
    const shot = new ShaderMaterial({
      glslVersion: GLSL3,
      uniforms,
      vertexShader: SHOT_V,
      fragmentShader: SHOT_F,
      side: 2,
      blending: NoBlending,
    })
    const part = new Vector2()
    const half = new ShaderMaterial({
      glslVersion: GLSL3,
      uniforms: { uA: { value: big.textures[0] }, uB: { value: big.textures[1] }, uPart: { value: part } },
      vertexShader: HALF_V,
      fragmentShader: HALF_F,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    })
    const most = Math.max(...list.map((f) => Math.ceil((f.plant.wood + f.plant.leaves) / LOT) + 1)) * GRID * GRID
    const pickData = new Float32Array(most * 4)
    const picks = new InstancedBufferAttribute(pickData, 4).setUsage(DynamicDrawUsage)
    const g = new InstancedBufferGeometry()
    g.setAttribute('position', this.near.geometry.getAttribute('position'))
    g.setIndex(this.near.geometry.getIndex())
    g.setAttribute('aPick', picks)
    const full = new BufferGeometry()
    full.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    const [a, b] = [new Mesh(g, shot), new Mesh(full, half)]
    a.frustumCulled = b.frustumCulled = false
    const [one, two] = [new Scene(), new Scene()]
    one.add(a)
    two.add(b)
    const eye = new OrthographicCamera()
    const was = {
      target: gl.getRenderTarget(),
      color: gl.getClearColor(new Color()),
      alpha: gl.getClearAlpha(),
      auto: gl.autoClear,
    }
    gl.autoClear = false
    gl.setClearColor(0, 0)
    gl.setRenderTarget(shots)
    gl.clear(true, false, false)
    for (const t of shots.textures) {
      t.generateMipmaps = false
    }
    for (const [k, f] of list.entries()) {
      const { plant } = f
      const [x, y, w, h] = must(this.boxes.get(f))
      // Just what the near one still has when this takes over.
      const [keep, grown] = thinned(plant, f.far * 0.82)
      uniforms.uKeep.value.set(keep, grown)
      const parts = [
        [f.at, stout(plant, f.far * 0.82)],
        [f.at + plant.wood, Math.ceil(plant.leaves * keep)],
      ]
      const p = pickData
      let n = 0
      for (const [from = 0, some = 0] of parts) {
        for (let i = 0; i < some; i += LOT) {
          for (let v = 0; v < GRID * GRID; v++) {
            p.set([0, from + i, Math.min(LOT, some - i), v], n++ * 4)
          }
        }
      }
      picks.needsUpdate = true
      g.instanceCount = n
      uniforms.uForm0.value.set(f.box.mid[0]!, f.box.mid[1]!, f.box.mid[2]!, f.box.wide)
      uniforms.uTall.value = f.box.half
      uniforms.uPx.value = h * 2
      big.viewport.set(0, 0, w * GRID * 2, h * GRID * 2)
      gl.setRenderTarget(big)
      gl.clear()
      gl.render(one, eye)
      part.set((w * GRID * 2) / tw, (h * GRID * 2) / th)
      shots.viewport.set(x, y, w * GRID, h * GRID)
      if (k === list.length - 1) {
        for (const t of shots.textures) {
          t.generateMipmaps = true
        }
      }
      gl.setRenderTarget(shots)
      gl.render(two, eye)
      if (k < list.length - 1) {
        gl.setRenderTarget(was.target)
        yield
      }
    }
    gl.setRenderTarget(was.target)
    gl.setClearColor(was.color, was.alpha)
    gl.autoClear = was.auto
    big.dispose()
    shot.dispose()
    half.dispose()
    g.dispose()
    full.dispose()
    this.seen = ''
  }

  // ---------------------------------------------------------------- shade

  /** Two triangles a tree, with holes where the sun gets through. */
  private *cast(shades: Shades): Steps {
    const material = new ShaderMaterial({
      uniforms: { ...this.u, ...must(this.own, 'own') },
      vertexShader: CAST_V,
      fragmentShader: CAST_F,
      side: 2,
      colorWrite: false,
      blending: NoBlending,
    })
    const { where } = this
    const tiles = new Map<string, Array<number>>()
    for (let i = 0; i < where.length / 8; i++) {
      if (this.forms[where[i * 8 + 5]!]!.far === 0) {
        continue
      }
      const o = i * 8
      for (const key of [
        `${Math.floor(where[o]! / 22)},${Math.floor(where[o + 1]! / 22)},${Math.floor(where[o + 2]! / 40)}`,
        `all${Math.floor(i / 1500)}`,
      ]) {
        const l = tiles.get(key)
        if (l) {
          l.push(i)
        } else {
          tiles.set(key, [i])
        }
      }
    }
    for (const [key, ids] of tiles) {
      yield
      const g = this.square()
      g.setAttribute('aFar', new InstancedBufferAttribute(new Float32Array(ids.flatMap((i) => [i, 1])), 2))
      g.instanceCount = ids.length
      const box = new Sphere()
      const pts = ids.map((i) => new Vector3(where[i * 8], where[i * 8 + 1], where[i * 8 + 2]))
      box.setFromPoints(pts)
      shades.add(
        new Mesh(g, material),
        box.center,
        box.radius + Math.max(...ids.map((i) => where[i * 8 + 3]!)),
        2,
        key.startsWith('all'),
      )
    }
  }

  // ---------------------------------------------------------------- every frame

  /** For Build: where every one stands and how wide it is, and to take one away or put it back. */
  get feet() {
    const t = this.table
    return t.length !== 0
      ? Array.from({ length: this.trees.length }, (_, i) => ({
          x: t[i * 32 + 3]!,
          y: t[i * 32 + 7]!,
          z: t[i * 32 + 11]!,
          r: this.where[i * 8 + 3]!,
          h: this.where[i * 8 + 4]!,
        }))
      : []
  }
  private readonly felled = new Map<number, { row: Array<number>; high: number }>()
  fell(i: number, gone: boolean) {
    const map = must(this.own, 'own').uTrees.value
    const t = this.table
    const was = this.felled.get(i)
    if (gone === !!was) {
      return
    }
    if (was) {
      t.set(was.row, i * 32)
      this.where[i * 8 + 4] = was.high
      this.felled.delete(i)
    } else {
      this.felled.set(i, { row: Array.from(t.slice(i * 32, i * 32 + 12)), high: this.where[i * 8 + 4]! })
      for (const k of [0, 1, 2, 4, 5, 6, 8, 9, 10]) {
        t[i * 32 + k] = 0
      }
      this.where[i * 8 + 4] = 0
    }
    map.needsUpdate = true
    this.seen = ''
  }
  private readonly heads = new Int32Array(96)
  private next = new Int32Array(0)
  /** Who is near, who is far, and who is not in the picture at all. */
  update(camera: PerspectiveCamera) {
    const { where, trees, forms, near, far, u } = this
    const n = trees.length
    if (n === 0) {
      return
    }
    const px = u.uPixel.value
    m_.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const seen = this.sides.reduce((s, o) => s + (o.visible ? '1' : '0'), `${px} `)
    if (m_.equals(this.was) && this.seen === seen) {
      return
    }
    this.was.copy(m_)
    this.seen = seen
    f_.setFromProjectionMatrix(m_)
    const e = camera.matrixWorld.elements
    const [ex, ey, ez] = [e[12], e[13], e[14]]
    const { planes } = f_
    const { heads, spots } = this
    if (this.next.length < n) {
      this.next = new Int32Array(n)
    }
    const { next } = this
    heads.fill(-1)
    const farList = this.spotData
    let away = 0
    // Rows of the same distance, nearest first: what is hidden is not worked out.
    for (let i = 0; i < n; i++) {
      const o = i * 8
      const owner = trees[i]!.owner
      if (owner && !owner.visible) {
        continue
      }
      const [x, y, z, r] = [where[o]!, where[o + 1]!, where[o + 2]!, where[o + 3]!]
      let out = false
      for (let k = 0; k < 6; k++) {
        const q = planes[k]!
        if (q.normal.x * x + q.normal.y * y + q.normal.z * z + q.constant < -r * 1.1) {
          out = true
          break
        }
      }
      if (out) {
        continue
      }
      const d = Math.max(0.3, Math.sqrt((x - ex) ** 2 + (y - ey) ** 2 + (z - ez) ** 2))
      const high = where[o + 4]! / (d * px)
      if (high < 1.6) {
        continue
      }
      where[o + 7] = high
      const b = Math.min(95, Math.max(0, Math.floor(Math.log2(d) * 9)))
      next[i] = heads[b]!
      heads[b] = i
    }
    let count = 0
    let [pick, more] = [this.pickData, this.moreData]
    for (let b = 0; b < 96; b++) {
      for (let i = heads[b]!; i >= 0; i = next[i]!) {
        const o = i * 8
        const high = where[o + 7]!
        const f = forms[where[o + 5]!]!
        const { plant } = f
        // The picture is as sharp as the real thing up to about its own size.
        const near =
          f.far !== 0 ? Math.min(1, Math.max(0, (high - f.far * 0.74) / (f.far * 0.16))) : Math.min(1, (high - 1.6) / 5)
        if (f.far !== 0 && near < 1) {
          farList[away * 2] = i
          farList[away++ * 2 + 1] = near > 0 ? 1 - near : 1
        }
        if (near <= 0) {
          continue
        }
        const [keep, grown] = thinned(plant, high)
        const lo = stout(plant, high)
        const leaves = Math.ceil(plant.leaves * keep)
        for (const [from, some] of [
          [f.at, lo],
          [f.at + plant.wood, leaves],
        ] as const) {
          for (let q = 0; q < some; q += LOT) {
            if ((count + 1) * 4 > pick.length) {
              this.lists(this.pick.count * 2)
              pick = this.pickData
              more = this.moreData
            }
            const p = count * 4
            pick[p] = i
            pick[p + 1] = from + q
            pick[p + 2] = Math.min(LOT, some - q)
            pick[p + 3] = keep
            more[count * 2] = near
            more[count++ * 2 + 1] = grown
          }
        }
      }
    }
    for (const [a, k] of [
      [this.pick, count],
      [this.more, count],
      [spots, away],
    ] satisfies Array<[InstancedBufferAttribute, number]>) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, k * a.itemSize)
      a.needsUpdate = true
    }
    near.geometry.instanceCount = count
    far.geometry.instanceCount = away
    near.visible = count > 0
    far.visible = away > 0
  }
  dispose() {
    this.helper?.terminate()
    this.shots?.dispose()
    const { own } = this
    if (own) {
      for (const t of [own.uPlants, own.uTrees, own.uForms, own.uLeaf, own.uLie, own.uBark, own.uShotA, own.uShotB]) {
        t.value?.dispose()
      }
    }
  }
}
