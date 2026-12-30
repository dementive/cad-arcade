/* Everything on the water: who sails, rows, swims and jumps, and what they leave behind on it. */
import { keysOf, must, or } from '../../../core/must'
import {
  type BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three'
import type { Biome } from '../biomes/biome'
import { pack } from '../biomes/kits'
import { crew } from '../biomes/kits/rolling'
import type { Level } from '../plan/build'
import { edt, type P2, resample, type Rng } from '../streets/grid'
import { moverMaterial, type Uniforms } from '../render/shaders'
import { paint } from '../render/kit'
import type { Actor } from './life'
import { boatGeometry } from '../render/models'
import { inSight } from './sight'
import { cumulative, lineSample } from '../streets/roads'
import type { Sea } from '../water'
import type { Icy } from '../water/frost'
import { Rink } from '../water/rink'
import { rowing, punt, dinghy, swanBoat, steamer, floater, fish, whale, coil, serpentHead } from '../render/boats'
import { TAU } from '../sim/geom'
const m_ = new Matrix4()
const NONE = new Matrix4().makeScale(0, 0, 0)
const q_ = new Quaternion()
const r_ = new Quaternion()
const p_ = new Vector3()
const s_ = new Vector3()
const Z = new Vector3(0, 0, 1)
const Y = new Vector3(0, 1, 0)
const X = new Vector3(1, 0, 0)
// ---------------------------------------------------------------- what they leave on the water

/** Drops thrown up by whatever lands in the water. */
class Drops {
  mesh: InstancedMesh
  private readonly all = Array.from({ length: 140 }, () => ({
    p: new Vector3(),
    v: new Vector3(),
    t: 0,
    size: 0,
    low: 0,
  }))
  private next = 0
  constructor(material: Material) {
    this.mesh = new InstancedMesh(paint(new IcosahedronGeometry(1, 0), '#e6f4f8'), material, this.all.length)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.frustumCulled = false
  }
  splash(x: number, y: number, z: number, big: number) {
    const n = Math.round(10 + big * 14)
    for (let i = 0; i < n; i++) {
      const o = this.all[this.next++ % this.all.length]!
      const a = (i / n) * TAU + Math.random()
      const v = (0.12 + Math.random() * 0.3) * (0.7 + big * 0.35)
      o.p.set(x, y, z + 0.01)
      o.v.set(Math.cos(a) * v, Math.sin(a) * v, (0.7 + Math.random() * 0.9) * (0.7 + big * 0.5))
      o.size = (0.005 + Math.random() ** 2 * 0.011) * (0.8 + big * 0.3)
      o.low = z - 0.05
      o.t = 1
    }
  }
  update(dt: number) {
    const was = this.mesh.visible
    this.mesh.visible = this.all.some((o) => o.t !== 0)
    if (!was && !this.mesh.visible) {
      return
    }
    this.all.forEach((o, i) => {
      if (o.t !== 0) {
        o.v.z -= 4.6 * dt
        o.p.addScaledVector(o.v, dt)
        if (o.p.z < o.low) {
          o.t = 0
        }
      }
      // Drawn out along the way it flies.
      const v = o.v.length()
      q_.setFromUnitVectors(Z, v !== 0 ? s_.copy(o.v).divideScalar(v) : Z)
      this.mesh.setMatrixAt(
        i,
        m_.compose(o.p, q_, o.t !== 0 ? s_.set(o.size, o.size, o.size * (1 + v * 1.4)) : s_.setScalar(0)),
      )
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
}
// ---------------------------------------------------------------- who is out there

/** The city's own eight, and whatever the biomes bring along: those are called `biome:name`. */
type Kind = 'trawler' | 'rowing' | 'punt' | 'dinghy' | 'swan' | 'steamer' | 'swimmer' | 'floater' | (string & {})
/** Half as long as it is, how fast, how quickly it turns, how strong a wake. */
const CRAFT: Record<
  Kind,
  {
    half: number
    v: number
    turn: number
    wake: number
    size: number
    model: () => BufferGeometry
    colors: ReadonlyArray<string>
  }
> = {
  trawler: {
    half: 0.55,
    v: 0.42,
    turn: 0.5,
    wake: 0.8,
    size: 0.55,
    model: boatGeometry,
    colors: ['#b63a2e', '#2f6e7e', '#e9e2d2', '#3f7d5a', '#d99a34', '#34405a'],
  },
  rowing: {
    half: 0.42,
    v: 0.24,
    turn: 0.6,
    wake: 0.25,
    size: 1,
    model: rowing,
    colors: ['#3f7d9a', '#d8523c', '#f0e4c8', '#4f8a5a'],
  },
  punt: { half: 0.42, v: 0.16, turn: 0.4, wake: 0.1, size: 1, model: punt, colors: ['#5a7a4a', '#7a5a3c', '#3f6a80'] },
  dinghy: {
    half: 0.56,
    v: 0.5,
    turn: 0.55,
    wake: 0.55,
    size: 1,
    model: dinghy,
    colors: ['#d8432e', '#2f6fb0', '#e8b23a', '#3f9a6a', '#8a4fa0'],
  },
  swan: { half: 0.5, v: 0.2, turn: 0.5, wake: 0.25, size: 0.95, model: swanBoat, colors: ['#ffffff'] },
  steamer: { half: 1.2, v: 0.4, turn: 0.26, wake: 1, size: 1, model: steamer, colors: ['#f7f3e8'] },
  swimmer: {
    half: 0.14,
    v: 0.11,
    turn: 1.4,
    wake: 0,
    size: 1.1,
    model: floater,
    colors: ['#d8432e', '#2f6fb0', '#f0d24a', '#ffffff'],
  },
  floater: {
    half: 0.18,
    v: 0.02,
    turn: 0.2,
    wake: 0,
    size: 1.1,
    model: floater,
    colors: ['#e2452f', '#2f8fc0', '#f0b52e', '#e86aa0'],
  },
}
/** They have somewhere to go. */
const GOES = new Set<Kind>(['rowing', 'dinghy', 'swan', 'steamer', 'trawler'])
/** Half as wide as it is, oars and all. */
const beam = (k: Kind) => CRAFT[k]!.half * (k === 'rowing' ? 0.85 : k === 'swan' ? 0.62 : bathes(k) ? 1 : 0.42)
/** In the water rather than on it: they stay near the bank. */
const bathes = (k: Kind) => CRAFT[k]!.half < 0.2
/** Where people like to get wet. */
const WARM = new Set<Biome>(['downtown', 'coast', 'desert', 'savanna', 'jungle', 'blossom', 'autumn'])
const NEEDS_BEAST = new Set<Kind>(['rowing'])
interface Craft {
  kind: Kind
  x: number
  y: number
  z: number
  a: number
  v: number
  tx: number
  ty: number
  rest: number
  phase: number
  size: number
  lake: Lake
  heel: number
  /** How long it has been in somebody's way; below nothing it goes astern. */
  held?: number | undefined
  /** In from the weather. */
  home?: boolean | undefined
  dry?: number | undefined
  who?: Afloat['bathers'][0] | undefined
  /** Whoever was in it has gone ashore. */
  empty?: boolean | undefined
  /** On a small lake: the way round it, and how far along that. */
  course?: Course | undefined
  s: number
  /** The way it had before the ice came, and how far it still is from it now that it is back. */
  round?: Course | undefined
  off?: { x: number; y: number; a: number } | undefined
  /** Which way it went a moment ago, and how sharply it turns. */
  was?: number | undefined
  bend?: number | undefined
}
/** A way round a lake that ends where it starts. `v`: how fast everybody on it goes. */
interface Course {
  path: Array<P2>
  at: Array<number>
  v: number
}
interface Lake {
  mind: (x: number, y: number, r: number) => void
  z: number
  most: number
  room: (x: number, y: number) => number
  spot: (least: number, up?: number) => P2 | null
  cells: number
  all: Array<Craft>
  mid?: P2 | undefined
  icy?: Icy | undefined
  /** Too cold to be out on it. */
  laid?: boolean | undefined
}
export class Afloat implements Actor {
  group = new Group()
  private readonly drops: Drops
  private readonly stir: Sea['stir']
  /** Who comes out once it bears. */
  readonly rink: Rink
  /** Whoever swims by itself. */
  birds: ReadonlyArray<{
    x: number
    y: number
    z: number
    a: number
    v: number
    w: number
    air: boolean
    under: number
  }> = []
  /** Whoever is in the water, for those who draw people. `there`: 0 is at home. */
  readonly bathers: Array<{
    x: number
    y: number
    z: number
    a: number
    hue: string
    there: number
    does: 'swim' | 'float'
  }> = []
  private readonly lanes: Array<{
    path: Array<P2>
    at: Array<number>
    s: number
    v: number
    z: number
    size: number
    loop: boolean
    icy?: Icy | undefined
    x: number
    y: number
  }> = []
  private readonly lakes: Array<Lake> = []
  private crafts: Array<Craft> = []
  private readonly kinds = new Map<
    Kind,
    {
      mesh: InstancedMesh
      gait?: InstancedBufferAttribute | undefined
      list: Array<Craft>
      from: number
      bare?: InstancedMesh | undefined
    }
  >()
  private readonly jumps: Array<{ lake: Lake; x: number; y: number; a: number; t: number }> = []
  private readonly fish?: InstancedMesh
  private readonly serpent?: {
    lake: Lake
    coils: InstancedMesh
    head: InstancedMesh
    x: number
    y: number
    r: number
    was: boolean
  }
  private readonly whale?: {
    lake: Lake
    mesh: InstancedMesh
    x: number
    y: number
    a: number
    n: number
    was: boolean
    blown: boolean
  }
  /** What nobody wants to be near: a ring round a place, or the place itself, and how far to keep from it. */
  private readonly shy: Array<{ lake: Lake; x: number; y: number; ring: number; keep: number }> = []
  /** Seconds between two looks at whatever lives down there. */
  rare = 85
  /** How foul it is at a place, 0 to 1: then boats lie by the bank and nobody swims. */
  rough: (x: number, y: number) => number = () => 0
  /** Stands still when the city does. */
  private clock = 0
  private readonly world: Level['biomes']
  readonly u: Uniforms
  readonly rng: Rng
  constructor(
    level: Level,
    material: Material,
    u: Uniforms,
    rng: Rng,
    top: (x: number, y: number) => number,
    waders: ReadonlyArray<{ x: number; y: number; z: number }>,
    water: Sea,
  ) {
    this.u = u
    this.rng = rng
    this.stir = water.stir
    this.world = level.biomes
    /** Where no boat of ours goes about, but skaters might. */
    const others: Array<Lake> = []
    const { frost } = water
    for (const w of level.waters) {
      if (w.river && this.river(level, w)) {
        others.push({ ...this.lake(level, w.cells, w.z, top, 0), icy: frost.all.find((q) => q.loops === w.loops) })
        continue
      }
      this.lakes.push({
        ...this.lake(level, w.cells, w.z, top, w.river ? 0.12 : 0),
        icy: frost.all.find((q) => q.loops === w.loops),
      })
    }
    for (const b of level.berths) {
      this.lanes.push({
        path: [
          [b.x, b.y],
          [b.x + Math.cos(b.angle) * 0.6, b.y + Math.sin(b.angle) * 0.6],
        ],
        at: [0, 0.6],
        s: 0,
        v: 0.05,
        z: b.z,
        size: 0.5,
        loop: true,
        x: b.x,
        y: b.y,
      })
    }
    // Bears stand where they stand: no boat comes near.
    for (const q of waders) {
      for (const l of this.lakes) {
        if (Math.abs(l.z - q.z) < 1) {
          l.mind(q.x, q.y, 0.5)
        }
      }
    }
    for (const q of level.adrift) {
      for (const l of this.lakes) {
        if (Math.abs(l.z - q.z) < 1) {
          l.mind(q.x, q.y, q.r)
        }
      }
    }
    for (const l of this.lakes) {
      this.launch(l)
    }
    for (const b of this.lanes) {
      const [x, y] = b.path[b.path.length >> 1]!
      b.icy = frost.of(x, y, b.z)
    }
    for (const l of this.lakes) {
      if (l.icy?.cold) {
        this.lay(l, true)
      }
    }
    const beasts = moverMaterial(u, { beast: true })
    const c = new Color()
    const make = (kind: Kind, n: number, list: Array<Craft>, from: number) => {
      const g = CRAFT[kind]!.model()
      const mesh = new InstancedMesh(g, NEEDS_BEAST.has(kind) ? beasts : material, n)
      let gait: InstancedBufferAttribute | undefined
      let bare: BufferGeometry | undefined
      if (list.some((q) => q.lake.icy?.freezes)) {
        crew.aboard = false
        bare = CRAFT[kind]!.model()
        crew.aboard = true
        if (bare.getAttribute('position').count === g.getAttribute('position').count) {
          bare = undefined
        }
      }
      if (NEEDS_BEAST.has(kind)) {
        gait = new InstancedBufferAttribute(new Float32Array(n * 4), 4)
        gait.setUsage(DynamicDrawUsage)
        g.setAttribute('aGait', gait)
        bare?.setAttribute('aGait', gait)
      }
      for (let i = 0; i < n; i++) {
        mesh.setColorAt(i, c.set(rng.pick(CRAFT[kind]!.colors)))
      }
      mesh.name = `boat-${kind}`
      this.add(mesh)
      // The same boat with nobody in it, for the ice.
      let empty: InstancedMesh | undefined
      if (bare) {
        empty = new InstancedMesh(bare, mesh.material, n)
        for (let i = 0; i < n; i++) {
          mesh.getColorAt(i, c)
          empty.setColorAt(i, c)
        }
        empty.visible = false
        this.add(empty)
      }
      this.kinds.set(kind, { mesh, gait, list, from, bare: empty })
      if (kind === 'swimmer' || kind === 'floater') {
        for (const o of list) {
          this.bathers.push(
            (o.who = {
              x: o.x,
              y: o.y,
              z: o.z,
              a: o.a,
              hue: rng.pick(['#d8432e', '#2f6fb0', '#f0a83a', '#2f8f7a', '#d9568a', '#33415a']),
              there: 0,
              does: kind === 'swimmer' ? 'swim' : 'float',
            }),
          )
        }
      }
      if (kind === 'swimmer') {
        mesh.visible = false
      }
    }
    for (const kind of keysOf(CRAFT)) {
      const list = this.crafts.filter((q) => q.kind === kind)
      const from = kind === 'trawler' ? this.lanes.length : 0
      if (list.length + from !== 0) {
        make(kind, list.length + from, list, from)
      }
    }
    const good = this.lakes.filter((l) => l.most > 1)
    for (const lake of good) {
      for (let i = 0; i < Math.min(3, 1 + Math.floor(lake.cells / 60)); i++) {
        this.jumps.push({ lake, x: 0, y: 0, a: 0, t: -rng.range(1, 9) })
      }
    }
    if (this.jumps.length !== 0) {
      this.fish = new InstancedMesh(fish(), material, this.jumps.length)
      this.add(this.fish)
    }
    const deep = [...this.lakes].sort((a, b) => a.most - b.most)
    const loch = deep.find((l) => l.most >= 2.1 && this.inside(l) > 0.85)
    if (loch) {
      const at = this.middle(loch)
      this.serpent = {
        lake: loch,
        coils: new InstancedMesh(coil(), material, 30),
        head: new InstancedMesh(serpentHead(), material, 1),
        x: at[0],
        y: at[1],
        r: Math.min(2.4, this.inside(loch)),
        was: false,
      }
      this.add(this.serpent.coils)
      this.add(this.serpent.head)
    }
    const sea = deep[deep.length - 1]
    if (sea && sea !== loch && sea.most >= 4) {
      this.whale = {
        lake: sea,
        mesh: new InstancedMesh(whale(), material, 1),
        x: 0,
        y: 0,
        a: 0,
        n: -1,
        was: false,
        blown: false,
      }
      this.add(this.whale.mesh)
    }
    this.drops = new Drops(material)
    for (const w of [...level.moats, ...(level.lake ? [level.lake] : [])]) {
      const icy = frost.all.find((q) => q.loops === w.loops)
      if (icy?.freezes && icy.wide > 1.4) {
        others.push({ ...this.lake(level, this.cells(level, w.loops), w.z, top, 0), icy })
      }
    }
    this.rink = new Rink(
      [...this.lakes, ...others].map((l) => {
        const [x, y] = this.middle(l)
        return {
          z: l.z,
          most: l.most,
          area: l.cells,
          x,
          y,
          room: l.room,
          spot: l.spot,
          icy: l.icy,
          boats: l.all.length !== 0 ? l.all : this.lanes.filter((q) => q.icy === l.icy),
        }
      }),
      material,
      u,
      rng,
    )
    this.group.add(this.drops.mesh, this.rink.group)
  }
  /** In before the ice comes, and out again after it. `now`: they have been in for long. */
  private lay(l: Lake, now = false) {
    l.laid = !!l.icy?.cold
    for (const o of l.all) {
      o.rest = o.rest === Infinity ? Infinity : -1
      o.held = 0
      if (l.laid && o.course) {
        o.round = o.course
        o.course = undefined
      }
      if (!l.laid || !now || bathes(o.kind)) {
        continue
      }
      const need = CRAFT[o.kind]!.half + 0.2
      for (let k = 0; k < 14; k++) {
        const p = l.spot(need, need + 0.3)
        if (
          !p ||
          l.all.some(
            (q) => q !== o && Math.hypot(q.x - p[0], q.y - p[1]) < CRAFT[o.kind]!.half + CRAFT[q.kind]!.half + 0.1,
          )
        ) {
          continue
        }
        ;[o.x, o.y] = p
        o.v = 0
        break
      }
    }
  }
  /** How thick the ice is there. The same as `iceOver` in water/surface.ts says. */
  private ice(o: { x: number; y: number }, l: Lake) {
    const q = l.icy
    return !q || q.ice < 0.01 ? 0 : Math.max(0, q.ice * 1.62 - (l.room(o.x, o.y) / Math.max(0.6, q.wide)) * 0.56)
  }
  /** Who is out there now, for the ducks. */
  get boats(): ReadonlyArray<{ x: number; y: number; z: number; half: number }> {
    return this.crafts.map((o) => ({ x: o.x, y: o.y, z: o.z, half: CRAFT[o.kind]!.half }))
  }
  splash(x: number, y: number, z: number, big: number) {
    this.drops.splash(x, y, z, big)
    this.stir.ring(x, y, big)
  }
  private add(mesh: InstancedMesh) {
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    this.group.add(mesh)
  }
  /** A straight river has two lanes. False when it bends, or something is in the way. */
  private river(level: Level, w: Level['waters'][number]) {
    const { rng } = this
    const f = level.field
    const loop = [...w.loops].sort((a, b) => b.length - a.length)[0]
    if (!loop) {
      return true
    }
    const wet = new Set(w.cells)
    const clear = (x: number, y: number, r: number) => {
      for (let a = 0; a < 6.28; a += 0.5) {
        if (!wet.has(f.at(x + Math.cos(a) * r, y + Math.sin(a) * r))) {
          return false
        }
      }
      return true
    }
    const [xs, ys] = [loop.map((p) => p[0]), loop.map((p) => p[1])]
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const wide = x1 - x0 > y1 - y0
    const m: P2 = [(x0 + x1) / 2, (y0 + y1) / 2]
    const [from, to]: [P2, P2] = wide
      ? [
          [x0 + 2.4, m[1]],
          [x1 - 1.6, m[1]],
        ]
      : [
          [m[0], y0 + 2.4],
          [m[0], y1 - 1.6],
        ]
    if (!resample([from, to], 0.5).every((p) => clear(p[0], p[1], 0.9))) {
      return false
    }
    for (let i = 0; i < 5; i++) {
      const j = ((i % 2) - 0.5) * 1.1
      const a: P2 = wide ? [x0 + 2.4, m[1] + j] : [m[0] + j, y0 + 2.4]
      const b: P2 = wide ? [x1 - 1.6, m[1] + j] : [m[0] + j, y1 - 1.6]
      const path = i % 2 !== 0 ? resample([a, b], 1) : resample([b, a], 1)
      const at = cumulative(path)
      this.lanes.push({
        path,
        at,
        s: (at[at.length - 1]! / 5) * i + rng.range(0, 3),
        v: 0.7,
        z: w.z,
        size: 0.55,
        loop: false,
        x: a[0],
        y: a[1],
      })
    }
    return true
  }
  /** Which bits of the map lie between these banks. */
  private cells(level: Level, loops: Array<Array<P2>>) {
    const f = level.field
    const cells: Array<number> = []
    const ys = loops.flatMap((l) => l.map((p) => p[1]))
    for (
      let j = Math.max(0, Math.floor((Math.min(...ys) - f.oy) / f.c));
      j < Math.min(f.ny, Math.ceil((Math.max(...ys) - f.oy) / f.c));
      j++
    ) {
      const y = f.py(j)
      const cut = loops
        .flatMap((l) =>
          l.flatMap((p, i) => {
            const q = l[(i + 1) % l.length]!
            return p[1] > y !== q[1] > y ? [p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0])] : []
          }),
        )
        .sort((a, b) => a - b)
      for (let k = 0; k + 1 < cut.length; k += 2) {
        for (let i = Math.max(0, Math.ceil((cut[k]! - f.ox) / f.c - 0.5)); i < f.nx && f.px(i) < cut[k + 1]!; i++) {
          cells.push(i + f.nx * j)
        }
      }
    }
    return cells
  }
  /** How far it is to the bank from every bit of water, or to anything that stands in it or hangs over it. */
  private lake(
    level: Level,
    cells: ReadonlyArray<number>,
    z: number,
    top: (x: number, y: number) => number,
    less: number,
  ): Lake {
    const f = level.field
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
    for (const n of cells) {
      const [x, y] = [n % f.nx, Math.floor(n / f.nx)]
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
    const [w, h] = [x1 - x0 + 3, y1 - y0 + 3]
    const open = new Uint8Array(w * h)
    for (const n of cells) {
      const [x, y] = [n % f.nx, Math.floor(n / f.nx)]
      if (
        top(f.px(x), f.py(y)) < z + 1.4 &&
        !level.berths.some(
          (b) => Math.hypot(b.x + Math.cos(b.angle) * 0.3 - f.px(x), b.y + Math.sin(b.angle) * 0.3 - f.py(y)) < 0.75,
        )
      ) {
        open[x - x0 + 1 + w * (y - y0 + 1)] = 1
      }
    }
    const d = edt(open, w, h)
    let most = 0
    for (let i = 0; i < d.length; i++) {
      d[i] = Math.max(0, d[i]! * f.c - less)
      most = Math.max(most, d[i]!)
    }
    const room = (x: number, y: number) => {
      const [a, b] = [(x - f.ox) / f.c - 0.5 - x0 + 1, (y - f.oy) / f.c - 0.5 - y0 + 1]
      const [i, j] = [Math.floor(a), Math.floor(b)]
      if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) {
        return 0
      }
      const [u, v, n] = [a - i, b - j, i + w * j]
      return (d[n]! * (1 - u) + d[n + 1]! * u) * (1 - v) + (d[n + w]! * (1 - u) + d[n + w + 1]! * u) * v
    }
    const spot = (least: number, up = Infinity): P2 | null => {
      for (let i = 0; i < 90; i++) {
        const n = cells[Math.floor(this.rng.next() * cells.length)]!
        const [x, y] = [f.px(n % f.nx), f.py(Math.floor(n / f.nx))]
        const r = room(x, y)
        if (r >= least && r <= up) {
          return [x, y]
        }
      }
      return null
    }
    const mind = (x: number, y: number, r: number) => {
      for (const n of cells) {
        const [i, j] = [n % f.nx, Math.floor(n / f.nx)]
        const k = i - x0 + 1 + w * (j - y0 + 1)
        d[k] = Math.min(d[k]!, Math.max(0, Math.hypot(f.px(i) - x, f.py(j) - y) - r))
      }
    }
    return { mind, z, most, room, spot, cells: cells.length * f.c * f.c, all: [] }
  }
  private middle(l: Lake): P2 {
    if (l.mid) {
      return l.mid
    }
    let most = -1
    for (let i = 0; i < 400; i++) {
      const p = l.spot(0)
      if (p && l.room(...p) > most) {
        most = l.room(...p)
        l.mid = p
      }
    }
    return (l.mid ??= [0, 0])
  }
  private launch(l: Lake) {
    const { rng } = this
    const put = (kind: Kind, n: number) => {
      const c = CRAFT[kind]!
      for (let i = 0; i < n; i++) {
        const swims = bathes(kind)
        let p: P2 | null = null
        for (let k = 0; k < 12 && !p; k++) {
          const q = swims ? l.spot(0.3, 0.52) : l.spot(c.half + 0.3)
          if (q && l.all.every((o) => Math.hypot(o.x - q[0], o.y - q[1]) > c.half + CRAFT[o.kind]!.half + 0.2)) {
            p = q
          }
        }
        if (!p) {
          return
        }
        const o: Craft = {
          kind,
          x: p[0],
          y: p[1],
          z: l.z,
          a: rng.range(0, TAU),
          v: 0,
          tx: p[0],
          ty: p[1],
          rest: 0,
          phase: rng.range(0, 6),
          size: c.size * rng.range(0.94, 1.06),
          lake: l,
          heel: 0,
          s: 0,
        }
        l.all.push(o)
        this.crafts.push(o)
      }
    }
    const a = l.cells
    // The boats of the country the lake is in, when it has any and they have been fetched. Downtown has the city's own as well.
    const home = this.world.zones.length !== 0 ? this.world.at(...this.middle(l), l.z) : 'downtown'
    const native = pack(home)?.boats ?? []
    for (const b of [...native].sort((p, q) => q.half - p.half)) {
      const kind = `${home}:${b.name}`
      CRAFT[kind] ??= b
      if (b.v >= 0.12) {
        GOES.add(kind)
      }
      put(kind, Math.min(b.most, Math.round(a / b.each)))
    }
    const own = home === 'downtown' || native.length === 0
    if (!own && a > 9 && !l.all.some((o) => !bathes(o.kind))) {
      const b = [...native].filter((q) => q.v >= 0.12).sort((p, q) => p.half - q.half)[0]
      if (b) {
        put(`${home}:${b.name}`, 1)
      }
    }
    if (own && l.most > 2.6 && a > 70) {
      put('steamer', a > 500 ? 2 : 1)
    }
    if (own && a > 9) {
      put('punt', 1)
      put('dinghy', Math.min(6, Math.round(a / 32)))
      put('rowing', Math.min(4, 1 + Math.floor(a / 60)))
    }
    if (own && a > 26) {
      put('swan', Math.min(3, 1 + Math.floor(a / 160)))
    }
    if (own && a > 150) {
      put('trawler', Math.min(5, Math.floor(a / 120)))
    }
    if (WARM.has(home) && a > 14) {
      put('swimmer', Math.min(6, 2 + Math.floor(a / 60)))
      put('floater', Math.min(4, 1 + Math.floor(a / 70)))
    }
    // Where there is little room they would all meet in the middle: there they go round, one behind the other.
    if (a > 260) {
      return
    }
    const all = l.all.filter((o) => GOES.has(o.kind)).sort((p, q) => CRAFT[q.kind]!.v - CRAFT[p.kind]!.v)
    const ways = [this.course(l, 1), l.most > 3.9 ? this.course(l, 2.3) : null].filter((q) => q !== null)
    const gone = new Set<Craft>()
    ways.forEach((course, w) => {
      const len = course.at[course.at.length - 1]!
      // The fast ones have the outer way to themselves when there are two.
      const mine = (ways.length > 1 ? all.filter((_, i) => (i < all.length / 2 ? 0 : 1) === w) : all).filter(
        (o) => CRAFT[o.kind]!.half < 1,
      )
      const few = mine.slice(0, Math.max(1, Math.floor(len / 3.4)))
      course.v = few.reduce((n, o) => n + CRAFT[o.kind]!.v, 0) / Math.max(1, few.length)
      few.forEach((o, i) => {
        o.course = course
        o.s = ((i + rng.range(-0.12, 0.12)) / few.length) * len
        this.follow(o, 0)
      })
    })
    for (const o of all) {
      if (!o.course && (ways.length !== 0 || all.indexOf(o) >= Math.max(1, Math.floor(a / 40)))) {
        gone.add(o)
      }
    }
    // Whoever fishes, does so where nobody comes by.
    if (ways.length !== 0) {
      for (const o of l.all) {
        if (o.kind === 'punt') {
          const p = ways.length > 1 || l.most < 2 ? l.spot(0.5, 0.56) : this.middle(l)
          if (p && l.room(...p) >= 0.5) {
            ;[o.x, o.y] = p
            o.tx = p[0]
            o.ty = p[1]
            o.rest = Infinity
          }
          if (Math.abs(l.room(o.x, o.y) - 1) < 0.7) {
            gone.add(o)
          }
        }
      }
    }
    // No way round and hardly any room: one boat, and rather one that goes somewhere.
    if (ways.length === 0 && l.most < 3.2) {
      for (const o of l.all
        .filter((q) => !bathes(q.kind) && !gone.has(q))
        .sort((p, q) => +(p.kind === 'punt') - +(q.kind === 'punt'))
        .slice(1)) {
        gone.add(o)
      }
    }
    l.all = l.all.filter((o) => !gone.has(o))
    this.crafts = this.crafts.filter((o) => !gone.has(o))
  }
  /** All the way round, this far from the bank. Null where the lake is no such shape. */
  private course(l: Lake, off: number): Course | null {
    if (l.most < off + 0.25) {
      return null
    }
    const [mx, my] = this.middle(l)
    const N = 120
    let r = Array.from({ length: N }, (_, i) => {
      const a = (i / N) * TAU
      let d = 0
      while (d < 60 && l.room(mx + Math.cos(a) * d, my + Math.sin(a) * d) >= off) {
        d += 0.06
      }
      return d
    })
    for (let k = 0; k < 4; k++) {
      r = r.map((_, i) => {
        let v = 0
        for (let j = -4; j <= 4; j++) {
          v += r[(i + j + N) % N]!
        }
        return v / 9
      })
    }
    const path = Array.from({ length: N + 1 }, (_, i): P2 => {
      const a = (i / N) * TAU
      return [mx + Math.cos(a) * r[i % N]!, my + Math.sin(a) * r[i % N]!]
    })
    if (path.some(([x, y]) => l.room(x, y) < off * 0.8)) {
      return null
    }
    const at = cumulative(path)
    return at[N]! < 6 ? null : { path, at, v: 0 }
  }
  /** The widest ring round the middle that keeps clear of every boat's course. */
  private inside(l: Lake) {
    const [x, y] = this.middle(l)
    const all = [...new Set(l.all.map((o) => o.course ?? o.round))].filter((q) => !!q).flatMap((q) => q.path)
    return all.length !== 0 ? Math.min(...all.map((p) => Math.hypot(p[0] - x, p[1] - y))) - 0.68 : l.most * 0.56
  }
  /** Along its course. In a hurry when something comes up from below. */
  private follow(o: Craft, dt: number) {
    const { path, at, v } = must(o.course, 'course')
    const len = at[at.length - 1]!
    const want = this.rough(o.x, o.y) > 0.5 ? 0 : v * (this.shy.some((q) => q.lake === o.lake) ? 1.7 : 1)
    o.v += ((dt !== 0 ? want : v) - o.v) * (dt !== 0 ? Math.min(1, dt * 0.7) : 1)
    o.s = (o.s + o.v * dt) % len
    // Looks a little ahead and behind, as a hull does: it turns before the bend.
    const [p, q] = [
      { x: 0, y: 0, dx: 1, dy: 0 },
      { x: 0, y: 0, dx: 1, dy: 0 },
    ]
    lineSample(path, at, (o.s + 0.3) % len, p)
    lineSample(path, at, (o.s - 0.3 + len) % len, q)
    const a = Math.atan2(p.y - q.y, p.x - q.x)
    const bend = Math.atan2(Math.sin(a - o.a), Math.cos(a - o.a))
    if (dt !== 0) {
      o.heel += (Math.max(-1, Math.min(1, bend / dt / CRAFT[o.kind]!.turn)) - o.heel) * Math.min(1, dt * 1.5)
    }
    o.a = a
    o.x = (p.x + q.x) / 2
    o.y = (p.y + q.y) / 2
    if (!o.off) {
      return
    }
    const keep = Math.exp(-dt * 0.9)
    o.off.x *= keep
    o.off.y *= keep
    o.off.a *= keep
    o.x += o.off.x
    o.y += o.off.y
    o.a += o.off.a
    if (Math.hypot(o.off.x, o.off.y) < 0.01) {
      o.off = undefined
    }
  }
  /** Back to the way it had, where there is room on it. */
  /** Back on its course, if it can: false when something is in the way. */
  private back(o: Craft) {
    const { path, at } = must(o.round, 'round')
    let [best, d] = [0, 1e9]
    path.forEach(([x, y], i) => {
      const q = Math.hypot(x - o.x, y - o.y)
      if (q < d) {
        d = q
        best = i
      }
    })
    const [tx, ty] = path[best]!
    o.tx = tx
    o.ty = ty
    if (
      d > 0.5 ||
      o.lake.all.some(
        (q) =>
          q.course === o.round && Math.hypot(q.x - o.x, q.y - o.y) < CRAFT[q.kind]!.half + CRAFT[o.kind]!.half + 0.5,
      )
    ) {
      return false
    }
    const [x, y, a] = [o.x, o.y, o.a]
    o.course = o.round
    o.round = undefined
    o.s = at[best]!
    this.follow(o, 0)
    o.v = 0.05
    o.off = { x: x - o.x, y: y - o.y, a: Math.atan2(Math.sin(a - o.a), Math.cos(a - o.a)) }
    ;[o.x, o.y, o.a] = [x, y, a]
    return true
  }
  /** Somewhere by the bank, not far, where nobody lies yet. */
  private berth(o: Craft, need: number): P2 | null {
    let [best, d]: [P2 | null, number] = [null, 1e9]
    for (let i = 0; i < 14; i++) {
      const p = o.lake.spot(need, need + 0.4)
      if (
        !p ||
        o.lake.all.some(
          (q) =>
            q !== o &&
            Math.min(Math.hypot(q.x - p[0], q.y - p[1]), Math.hypot(q.tx - p[0], q.ty - p[1])) <
              CRAFT[q.kind]!.half + CRAFT[o.kind]!.half + 0.15,
        )
      ) {
        continue
      }
      const e = Math.hypot(p[0] - o.x, p[1] - o.y)
      if (e < d) {
        d = e
        best = p
      }
    }
    return best
  }
  private steer(o: Craft, dt: number) {
    // Fast in the ice.
    if (this.ice(o, o.lake) > 0.2) {
      o.v = 0
      o.heel *= 1 - Math.min(1, dt)
      return
    }
    if (o.course) {
      this.follow(o, dt)
      return
    }
    if (o.round && !o.lake.laid) {
      if (this.back(o)) {
        return
      }
      o.rest = 5
    }
    // Fishing.
    if (o.rest === Infinity) {
      return
    }
    const { rng } = this
    const c = CRAFT[o.kind]!
    const l = o.lake
    const swims = bathes(o.kind)
    const need = swims ? 0.26 : c.half + 0.2
    o.rest -= dt
    const home = !swims && (!!l.laid || this.rough(o.x, o.y) > (o.home ? 0.35 : 0.5))
    if (home !== !!o.home) {
      o.home = home
      o.rest = -1
    }
    const far = Math.hypot(o.tx - o.x, o.ty - o.y)
    if (o.rest < 0 || (far < c.half + 0.3 && o.kind !== 'punt' && !home && !o.round)) {
      const p = swims ? l.spot(0.3, 0.52) : ((home ? this.berth(o, need) : null) ?? l.spot(need + 0.1))
      if (p && (!swims || Math.hypot(p[0] - o.x, p[1] - o.y) < 2.5)) {
        ;[o.tx, o.ty] = p
      }
      // Whoever fishes, sits.
      o.rest = home ? 60 : o.kind === 'punt' ? rng.range(25, 60) : rng.range(12, 30)
    }
    let a = Math.atan2(o.ty - o.y, o.tx - o.x)
    const ahead = c.half + 0.35 + o.v * 0.6
    const space = (g: number) => l.room(o.x + Math.cos(g) * ahead, o.y + Math.sin(g) * ahead)
    let slow = (o.kind === 'punt' || home) && far < 0.4 ? 0 : 1
    if (space(a) < need) {
      // Along the bank instead, on the side that has more water.
      let best = -1
      for (const t of [0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3]) {
        const s = Math.min(space(o.a + t), need * 1.4) - Math.abs(t) * 0.08
        if (s > best) {
          best = s
          a = o.a + t
        }
      }
    }
    for (const q of l.all) {
      if (q === o) {
        continue
      }
      const [dx, dy] = [q.x - o.x, q.y - o.y]
      const d = Math.hypot(dx, dy) - CRAFT[q.kind]!.half - c.half
      if (d > 0.9) {
        continue
      }
      const side = Math.atan2(Math.sin(Math.atan2(dy, dx) - o.a), Math.cos(Math.atan2(dy, dx) - o.a))
      if (Math.abs(side) > 1.9) {
        continue
      }
      // Keep right; the smaller one waits.
      a = o.a - (side >= -0.2 ? 0.9 : -0.9)
      if (Math.abs(side) < 0.9) {
        slow = Math.min(slow, Math.max(0.04, (d - 0.1) / 0.8))
      } else if (d < 0.35) {
        slow = Math.min(slow, 0.5)
      }
    }
    // Out of the way of whatever comes up, on the side that has the water for it.
    let hurry = 1
    for (const q of this.shy) {
      if (q.lake !== l) {
        continue
      }
      const [dx, dy] = [o.x - q.x, o.y - q.y]
      const d = or(Math.hypot(dx, dy), 0.01)
      const keep = c.half + q.keep
      const gap = Math.abs(d - q.ring) - keep
      if (gap > 0.5) {
        continue
      }
      let out = d >= q.ring ? 1 : -1
      const on = (s: number) => l.room(q.x + (dx / d) * (q.ring + s * keep), q.y + (dy / d) * (q.ring + s * keep))
      if (on(out) < need * 0.8 && q.ring !== 0 && on(-out) > on(out)) {
        out = -out
      }
      a = Math.atan2(dy * out, dx * out)
      hurry = 2.4
      slow = 1
      if (gap > 0) {
        continue
      }
      const push = Math.min(-gap, dt * 0.5) * out
      const [x, y] = [o.x + (dx / d) * push, o.y + (dy / d) * push]
      if (l.room(x, y) > need * 0.6) {
        o.x = x
        o.y = y
      }
    }
    // Bow to bow with somebody, or up against the bank: after a moment one goes astern and tries another way.
    if (!swims && hurry === 1) {
      o.held = o.v < 0.06 && slow > 0 ? (o.held ?? 0) + dt : Math.min(o.held ?? 0, 0)
      if (o.held > 2 + (o.phase % 1) * 2) {
        o.held = -2.6
        o.rest = 0
      }
      if (o.held < 0) {
        o.held = Math.min(0, o.held + dt)
        const [bx, by] = [o.x - Math.cos(o.a) * 0.26 * dt, o.y - Math.sin(o.a) * 0.26 * dt]
        const clear = l.all.every(
          (q) =>
            q === o ||
            Math.hypot(q.x - bx, q.y - by) > Math.min(CRAFT[q.kind]!.half + c.half, Math.hypot(q.x - o.x, q.y - o.y)),
        )
        if (clear && l.room(bx, by) >= Math.min(need * 0.85, l.room(o.x, o.y))) {
          o.x = bx
          o.y = by
        }
        o.a += c.turn * 0.6 * dt
        o.v = 0
        return
      }
    }
    const turn = Math.atan2(Math.sin(a - o.a), Math.cos(a - o.a))
    const bend = Math.max(-c.turn, Math.min(c.turn, turn * 1.6))
    o.a += bend * dt * hurry
    o.heel += (bend / c.turn - o.heel) * Math.min(1, dt * 1.5)
    const want =
      c.v *
      hurry *
      slow *
      (0.35 + 0.65 * Math.max(0, Math.cos(turn))) *
      Math.min(1, Math.max(0.12, (space(o.a) - need * 0.5) / (need * 0.5)))
    // It gathers way slowly, and backs water at once.
    o.v += (want - o.v) * Math.min(1, dt * (want < o.v ? 2.6 : 0.8) * hurry)
    const [nx, ny] = [o.x + Math.cos(o.a) * o.v * dt, o.y + Math.sin(o.a) * o.v * dt]
    // Never closer to the bank than it has room for, unless it is on the way out.
    if (l.room(nx, ny) >= Math.min(need * 0.85, l.room(o.x, o.y))) {
      o.x = nx
      o.y = ny
    } else {
      o.v *= 0.9
    }
  }
  update(dt: number, time: number, night: number) {
    dt = Math.min(dt, 0.05)
    this.clock += dt
    this.shy.length = 0
    for (const l of this.lakes) {
      if (l.icy && l.laid !== l.icy.cold) {
        this.lay(l)
      }
    }
    const { serpent: w, whale: b } = this
    if (w && !w.lake.laid) {
      const t = ((this.clock + this.rare - 14) % this.rare) - 1
      // They see it coming a few seconds ahead: rings where nothing is.
      if (t > this.rare - 7 || t < 15) {
        this.shy.push({ lake: w.lake, x: w.x, y: w.y, ring: w.r, keep: 0.34 })
      }
      if (t > this.rare - 6 && this.rng.chance(dt * 1.6)) {
        this.stir.ring(w.x + w.r + this.rng.range(-0.2, 0.2), w.y + this.rng.range(-0.2, 0.2), this.rng.range(0.4, 0.9))
      }
    }
    if (b?.was) {
      this.shy.push({ lake: b.lake, x: b.x, y: b.y, ring: 0, keep: 1.7 })
    }
    for (const o of this.crafts) {
      this.steer(o, dt)
    }
    // Too close all the same: they drift apart.
    for (const l of this.lakes) {
      for (let i = 1; i < l.all.length; i++) {
        for (let k = 0; k < i; k++) {
          const [p, q] = [l.all[i]!, l.all[k]!]
          const [dx, dy] = [p.x - q.x, p.y - q.y]
          const d = or(Math.hypot(dx, dy), 0.01)
          // A boat is longer than it is wide.
          const reach = (o: Craft) => {
            const f = (dx * Math.cos(o.a) + dy * Math.sin(o.a)) / d
            const w = beam(o.kind)
            return Math.sqrt((CRAFT[o.kind]!.half * f) ** 2 + w * w * (1 - f * f))
          }
          const over = (reach(p) + reach(q)) * 1.04 - d
          if (over <= 0) {
            continue
          }
          const by = Math.min(over * 0.5, dt * 0.5) / d
          for (const [o, s] of [
            [p, by],
            [q, -by],
          ] as const) {
            if (
              !o.course &&
              l.room(o.x + dx * s, o.y + dy * s) >= Math.min(CRAFT[o.kind]!.half * 0.6, l.room(o.x, o.y))
            ) {
              o.x += dx * s
              o.y += dy * s
            }
          }
        }
      }
    }
    // Nobody swims at night.
    const day = Math.max(0, 1 - night * 1.6)
    for (const [kind, k] of this.kinds) {
      const c = CRAFT[kind]!
      k.list.forEach((o, i) => {
        o.phase += dt * (kind === 'rowing' ? 0.6 + (o.v / c.v) * 2.6 : 5)
        const swims = kind === 'swimmer' || kind === 'floater'
        // Nothing rocks in the ice; it lies as it was when that came.
        const free = 1 - Math.min(1, this.ice(o, o.lake) * 5)
        const roll =
          (Math.sin(time * 1.3 + i * 2) * 0.045 + (kind === 'dinghy' ? 0.17 - o.heel * 0.12 : 0)) * free +
          Math.sin(i * 5.3 + o.size * 90) * 0.06 * (1 - free)
        const nod = Math.sin(time * 1.05 + i * 1.3) * 0.03 * free
        if (swims) {
          o.dry =
            (o.dry ?? 1) + ((o.lake.laid || this.rough(o.x, o.y) > 0.3 ? 0 : 1) - (o.dry ?? 1)) * Math.min(1, dt * 0.7)
        }
        const size = swims ? o.size * day * must(o.dry, 'dry') : o.size
        q_.setFromAxisAngle(Z, o.a).multiply(r_.setFromAxisAngle(X, roll)).multiply(r_.setFromAxisAngle(Y, nod))
        // The crew goes home when nobody is looking.
        if (k.bare) {
          const ice = o.lake.icy?.ice ?? 0
          if (o.empty ? ice < 0.12 : ice > 0.4 && (ice > 0.95 || !inSight(o.x, o.y, o.z))) {
            o.empty = !o.empty
          }
        }
        m_.compose(p_.set(o.x, o.y, o.z + 0.015 + Math.sin(time * 1.1 + i) * 0.012 * free), q_, s_.setScalar(size))
        if (o.who) {
          Object.assign(o.who, { x: o.x, y: o.y, z: p_.z, a: o.a, there: day * must(o.dry, 'dry') })
        }
        k.mesh.setMatrixAt(k.from + i, o.empty ? NONE : m_)
        k.bare?.setMatrixAt(k.from + i, o.empty ? m_ : NONE)
        k.gait?.setXYZW(i, o.phase, 0, 0, kind === 'rowing' ? 0.55 * Math.min(1, o.v / c.v + 0.15) * free : 1)
      })
      k.mesh.instanceMatrix.needsUpdate = true
      if (k.bare) {
        k.bare.visible = k.list.some((o) => o.empty)
        k.bare.instanceMatrix.needsUpdate = k.bare.visible
        k.mesh.visible = k.from > 0 || k.list.some((o) => !o.empty)
      }
      if (k.gait) {
        k.gait.needsUpdate = true
      }
    }
    const o = { x: 0, y: 0, dx: 1, dy: 0 }
    const lanes = this.kinds.get('trawler')
    this.lanes.forEach((b, i) => {
      const len = b.at[b.at.length - 1]!
      const free = 1 - Math.min(1, (b.icy?.ice ?? 0) * 3)
      b.s += b.v * dt * free
      const lap = b.loop ? len * 2 : len
      const s = b.s % lap
      const back = s > len
      lineSample(b.path, b.at, back ? len * 2 - s : s, o)
      b.x = o.x
      b.y = o.y
      const fade = b.loop ? 1 : Math.min(1, Math.min(s, len - s) / 1.5)
      q_.setFromAxisAngle(Z, Math.atan2(o.dy, o.dx)).multiply(
        r_.setFromAxisAngle(X, Math.sin(time * 1.3 + i * 2) * 0.05 * free),
      )
      must(lanes, 'lanes').mesh.setMatrixAt(
        i,
        m_.compose(
          p_.set(o.x, o.y, b.z + 0.02 + Math.sin(time * 1.1 + i) * 0.02 * free),
          q_,
          s_.setScalar(b.size * fade),
        ),
      )
    })
    for (const o of this.crafts) {
      const c = CRAFT[o.kind]!
      const bend =
        o.v > 0.02 && dt !== 0
          ? Math.atan2(Math.sin(o.a - (o.was ?? o.a)), Math.cos(o.a - (o.was ?? o.a))) / (o.v * dt)
          : 0
      o.bend = (o.bend ?? 0) + (Math.max(-0.8, Math.min(0.8, bend)) - (o.bend ?? 0)) * Math.min(1, dt * 1.5)
      o.was = o.a
      this.stir.wake(o.x, o.y, o.a, o.v, c.half, bathes(o.kind) ? 0.35 * (o.dry ?? 1) : 0.35 + 0.65 * c.wake, o.bend)
    }
    for (const b of this.birds) {
      if (!b.air && b.v > 0.02 && b.under < 0.1) {
        this.stir.wake(b.x, b.y, b.a, b.v, 0.1, 0.3, Math.max(-0.8, Math.min(0.8, b.w / b.v)))
      }
    }
    this.rink.update(dt, night)
    this.leap(dt)
    this.deep(this.clock)
    this.drops.update(dt)
  }
  private leap(dt: number) {
    if (!this.fish) {
      return
    }
    this.jumps.forEach((j, i) => {
      const was = j.t
      j.t += dt
      if (was < 0 && j.t >= 0) {
        const p = j.lake.spot(0.45)
        if (
          !p ||
          j.lake.icy?.cold ||
          j.lake.all.some((q) => Math.hypot(q.x - p[0], q.y - p[1]) < CRAFT[q.kind]!.half + 0.6)
        ) {
          j.t = -1
        } else {
          ;[j.x, j.y] = p
          j.a = this.rng.range(0, TAU)
          this.stir.ring(p[0] - Math.cos(j.a) * 0.24, p[1] - Math.sin(j.a) * 0.24, 0.35)
        }
      }
      const T = 0.85
      if (j.t < 0 || j.t > T) {
        if (was >= 0 && was <= T && j.t > T) {
          this.splash(j.x + Math.cos(j.a) * 0.24, j.y + Math.sin(j.a) * 0.24, j.lake.z, 0.4)
        }
        if (j.t > T) {
          j.t = -this.rng.range(3, 13)
        }
        must(this.fish, 'fish').setMatrixAt(i, m_.makeScale(0, 0, 0))
        return
      }
      const q = j.t / T
      const slope = Math.atan2((1 - 2 * q) * 4 * 0.4, 0.5)
      q_.setFromAxisAngle(Z, j.a).multiply(r_.setFromAxisAngle(Y, -slope))
      must(this.fish, 'fish').setMatrixAt(
        i,
        m_.compose(
          p_.set(
            j.x + Math.cos(j.a) * (q - 0.5) * 0.5,
            j.y + Math.sin(j.a) * (q - 0.5) * 0.5,
            j.lake.z - 0.08 + 4 * 0.42 * q * (1 - q),
          ),
          q_,
          s_.setScalar(1.05),
        ),
      )
    })
    this.fish.instanceMatrix.needsUpdate = true
  }
  /** Blink and you miss it. */
  private deep(time: number) {
    const w = this.serpent
    if (w) {
      const t = ((time + this.rare - 14) % this.rare) - 1
      const on = t > 0 && t < 15 && !w.lake.laid
      if (on !== w.was) {
        w.was = on
        w.coils.visible = w.head.visible = on
      }
      if (on) {
        const up = Math.min(1, t / 2.2) * Math.min(1, (15 - t) / 2.2)
        const ease = up * up * (3 - 2 * up)
        const gap = 0.17
        for (let i = 0; i <= w.coils.count; i++) {
          // Round the lake; the first few are the neck.
          const s = t * 0.62 - i * gap
          const a = s / w.r
          const neck = Math.max(0, 1 - i / 6)
          const lift = (q: number) =>
            Math.max(0, 1 - q / 6) ** 1.2 * 0.62 +
            Math.sin(q * 0.62 + 0.4) * 0.3 * Math.min(1, q / 5) -
            0.14 -
            (q / 30) ** 2 * 0.3
          const z = w.lake.z + lift(i) - (1 - ease) * 1.3
          const pitch = Math.atan2(lift(i - 0.5) - lift(i + 0.5), gap)
          const r = w.r + Math.sin(a * 3) * 0.12
          q_.setFromAxisAngle(Z, a + Math.PI / 2).multiply(
            r_.setFromAxisAngle(Y, i !== 0 ? -pitch : 0.12 + Math.sin(time * 1.1) * 0.08),
          )
          p_.set(w.x + Math.cos(a) * r, w.y + Math.sin(a) * r, z)
          const thin = 1 - 0.75 * (i / w.coils.count) ** 2 - neck * 0.12
          if (i === 0) {
            w.head.setMatrixAt(0, m_.compose(p_, q_, s_.setScalar(1)))
          } else {
            w.coils.setMatrixAt(i - 1, m_.compose(p_, q_, s_.set(1, thin, thin)))
          }
          if (i % 5 === 1 && Math.abs(z - w.lake.z) < 0.1 && this.rng.chance(0.05)) {
            this.stir.ring(p_.x, p_.y, 0.5)
          }
        }
        w.coils.instanceMatrix.needsUpdate = w.head.instanceMatrix.needsUpdate = true
      }
    }
    const b = this.whale
    if (b) {
      const lap = Math.floor((time + 20) / 62)
      const t = (time + 20) % 62
      const on = t < 5.2 && lap > 0 && !b.lake.laid
      if (on !== b.was) {
        b.was = on
        b.mesh.visible = on
        b.blown = false
        if (on) {
          // Where nobody is.
          let p = b.lake.spot(2.3) ?? this.middle(b.lake)
          for (
            let i = 0;
            i < 25 && b.lake.all.some((o) => Math.hypot(o.x - p[0], o.y - p[1]) < 2.2 + CRAFT[o.kind]!.half);
            i++
          ) {
            p = b.lake.spot(2.3) ?? p
          }
          ;[b.x, b.y] = p
          b.a = this.rng.range(0, TAU)
        }
      }
      if (on) {
        const q = t / 5.2
        const [x, y] = [b.x + Math.cos(b.a) * (q - 0.5) * 2.6, b.y + Math.sin(b.a) * (q - 0.5) * 2.6]
        const slope = Math.cos(q * Math.PI) * 0.62
        const z = b.lake.z - 0.95 + Math.sin(q * Math.PI) * 0.92
        b.mesh.setMatrixAt(
          0,
          m_.compose(
            p_.set(x, y, z),
            q_.setFromAxisAngle(Z, b.a).multiply(r_.setFromAxisAngle(Y, -slope)),
            s_.setScalar(1),
          ),
        )
        b.mesh.instanceMatrix.needsUpdate = true
        if (!b.blown && q > 0.36) {
          b.blown = true
          this.splash(x + Math.cos(b.a) * 0.8, y + Math.sin(b.a) * 0.8, b.lake.z + 0.5, 3)
        }
        if (this.rng.chance(0.08)) {
          this.stir.ring(x, y, 1.4, 3.2)
        }
      }
    }
  }
}
