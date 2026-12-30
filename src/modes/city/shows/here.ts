/** What an event or a fixture is, and what the city offers to one that wants to be put in it. */

import { or } from '../../../core/must'
import {
  type BufferGeometry,
  type Camera,
  type Group,
  HalfFloatType,
  InstancedMesh,
  type Material,
  Mesh,
  type Object3D,
  type Ray,
  type Scene,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import type { IconName, Tone } from '../../../core/icons'
import { Rng } from '../streets/grid'
import type { Motes } from '../motes/motes'
import type { Show } from '../motes/show'
import type { Picked, World } from '../world/world'

type Steps<T = void> = Generator<Promise<unknown> | undefined, T, void>
export interface Clearing {
  x: number
  y: number
  /** The highest ground there: a floor goes on top of it. */ z: number
  /** The lowest: walls and floors reach down to it, and what stands loose stands on `ground`. */ low: number
  /** This far round it nothing stands. */ r: number
  /** Trees that make room for it as long as it is held: numbers of `forest.feet`. */ trees?: Array<number>
}

/** Something that is going on. */
export interface Playing {
  /** Where the camera goes when somebody asks for it from the menu. `up`: how steeply it looks down, 0 level to 1.5. `turn`: from which side, if it has a front: the direction from it to the camera, in radians. */
  /** From where to look at it. `along`: it goes somewhere, and the camera with it, on the side that `dir` points away from. Null once it is over. */
  see?: {
    target: Vector3
    distance: number
    up?: number
    turn?: number
    along?: () => { p: Vector3; dir: Vector3 } | null
  }
  /** Once a frame; `dt` is 0 while the city is paused. False when it is over. */
  update: (dt: number, time: number, eye: Vector3) => boolean
  pick?: ((ray: Ray, wall: number) => Picked | null) | undefined
  /** Clean up what is not in `group`. */
  end?: () => void
}
/** Something that happens now and then, by itself or because somebody asked for it. */
export interface Event {
  id: string
  label: string
  icon: IconName
  tone: Tone | `#${string}`
  /** By the clock, when it may begin by itself. [20, 4] goes through midnight. */
  hours: [number, number]
  /** To what hour the clock goes when it is asked for outside of these. */
  at: number
  /** How often, next to the others (1 is usual). 0: only when asked for. */
  weight: number
  /** In rain, snow or a storm as well. */
  wet?: boolean
  /** The least room it can do with: how wide a clearing, from its middle. It is only offered where there is one, with trees or without. */
  room?: number
  /** Not on this part: no water, no street. Without it: everywhere. */
  can?: (h: Here) => boolean
  /** Builds it, a piece at a time: `yield` after every few milliseconds of work. Null: no room after all. `group` is empty, in the scene, and thrown away afterwards. */
  open: (h: Here, group: Group) => Steps<Playing | null>
}
/** Something that stands there for good. Raised once, while the city loads. */
export interface Fixture {
  id: string
  /** What it is called under Places, if it is worth a visit of its own (it needs `see`). */
  label?: string
  raise: (h: Here, group: Group) => Steps<Playing | null>
}

/** The city as somebody sees it who wants to put something in it. */
export class Here {
  readonly rng: Rng
  readonly motes: Motes
  readonly show: Show
  private readonly cell = 0.5
  private nx = 0
  private ny = 0
  private x0 = 0
  private y0 = 0
  /** How far it is from here to the next thing that stands, or to the edge of the level ground. */
  private room = new Float32Array(0)
  /** The same as if there were no trees. */
  private bare = new Float32Array(0)
  private trees: World['forest']['feet'] = []
  private wet = new Float32Array(0)
  private wetZ = new Float32Array(0)
  private taken: Array<Clearing> = []
  readonly w: World
  readonly mover: Material
  readonly above: (x: number, y: number) => number
  constructor(w: World, mover: Material, above: (x: number, y: number) => number, seed: number) {
    this.w = w
    this.mover = mover
    this.above = above
    this.rng = new Rng(seed)
    this.motes = w.motes
    this.show = w.live.show
  }
  get u() {
    return this.w.u
  }
  get top() {
    return this.w.top
  }
  get part() {
    return this.w.part
  }
  get hour() {
    return this.w.hour
  }
  /** 0 by day, 1 at night. */
  get night() {
    return this.w.u.uNight.value
  }
  /** What the weather is like at a place: `rain`, `snow`, `wind`, `storm`, `heat`, `temp`… 0 to 1. */
  weather(x: number, y: number) {
    return this.w.air.at(x, y)
  }
  /** Real news in the ticker. One short line. */
  say(text: string) {
    this.w.tell(text)
  }
  /** Set by the city once it is drawn. */
  screen: { gl: WebGLRenderer; scene: Scene; camera: Camera } | null = null
  private tiny: WebGLRenderTarget | null = null;
  /** Before anything with a material of its own is shown: `yield* h.ready(thing)`. Without it the picture stops while its shader is made. (Not needed for `mover`, nor in a fixture.) */
  *ready(o: Object3D): Steps {
    const s = this.screen
    if (!s) {
      return
    }
    this.tiny ??= new WebGLRenderTarget(1, 1, { type: HalfFloatType })
    const was = s.gl.getRenderTarget()
    s.gl.setRenderTarget(this.tiny)
    const done = s.gl.compileAsync(o, s.camera, s.scene)
    s.gl.setRenderTarget(was)
    yield done
  }
  any<T>(l: ReadonlyArray<T>): T {
    return l[Math.floor(this.rng.next() * l.length) % l.length]!
  }

  /** Measures the ground once. */
  *survey(): Steps {
    const { top, part, w } = this
    const f = top.field
    const c = this.cell
    this.x0 = part.min.x
    this.y0 = part.min.y
    const nx = (this.nx = Math.ceil(part.size.x / c))
    const ny = (this.ny = Math.ceil(part.size.y / c))
    const z = new Float32Array(nx * ny).fill(NaN)
    this.wetZ = new Float32Array(nx * ny).fill(NaN)
    const each = (x: number, y: number, r: number, go: (n: number) => void) => {
      const [i0, i1, j0, j1] = [
        Math.floor((x - r - this.x0) / c),
        Math.ceil((x + r - this.x0) / c),
        Math.floor((y - r - this.y0) / c),
        Math.ceil((y + r - this.y0) / c),
      ]
      for (let j = Math.max(0, j0); j <= Math.min(ny - 1, j1); j++) {
        for (let i = Math.max(0, i0); i <= Math.min(nx - 1, i1); i++) {
          if (Math.hypot(this.x0 + (i + 0.5) * c - x, this.y0 + (j + 0.5) * c - y) <= r + c * 0.4) {
            go(i + nx * j)
          }
        }
      }
    }
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const [x, y] = [this.x0 + (i + 0.5) * c, this.y0 + (j + 0.5) * c]
        const g = this.ground(x, y)
        // Nothing on it, and nothing over it. Trees are asked about later.
        if (g !== null && this.above(x, y) < g + 0.4) {
          z[i + nx * j] = g
        }
      }
      if (j % 40 === 0) {
        yield
      }
    }
    for (const m of top.waters) {
      for (const k of m.cells) {
        const [x, y] = [f.px(k % f.nx), f.py(Math.floor(k / f.nx))]
        const n = Math.floor((x - this.x0) / c) + nx * Math.floor((y - this.y0) / c)
        if (n >= 0 && n < z.length) {
          z[n] = NaN
          this.wetZ[n] = m.z
        }
      }
    }
    yield
    const bar = (x: number, y: number, r: number) =>
      each(x, y, r, (n) => {
        z[n] = NaN
      })
    for (const s of top.spots) {
      bar(s.x, s.y, s.r + 0.3)
    }
    for (const q of top.islands) {
      bar(q.x, q.y, q.r + 0.3)
    }
    for (const q of top.places) {
      if (q.flag) {
        bar(q.x, q.y, 0.6)
      }
    }
    for (const q of top.grown) {
      bar(q.x, q.y, q.size)
    }
    for (const [x, y, r] of top.kit.stones) {
      bar(x, y, r)
    }
    for (const q of [...top.turbines, ...top.cranes, ...top.pillars, ...top.stops, ...top.stations]) {
      bar(q.x, q.y, 1)
    }
    yield
    const along = (pts: ReadonlyArray<ReadonlyArray<number>>, r: number) => {
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = [pts[i - 1]!, pts[i]!]
        const n = or(Math.ceil(Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!) / 0.6), 1)
        for (let k = 0; k <= n; k++) {
          bar(a[0]! + ((b[0]! - a[0]!) * k) / n, a[1]! + ((b[1]! - a[1]!) * k) / n, r)
        }
      }
    }
    for (const q of top.map.lanes) {
      along(q.path.pts, 0.5)
    }
    for (const q of top.map.walks) {
      along(q.path.pts, 0.25)
    }
    if (top.rail) {
      along(top.rail, 1)
    }
    if (top.circuit) {
      along([...top.circuit.path, top.circuit.path[0]!], 1)
    }
    if (top.runway) {
      along([top.runway.a, top.runway.b], 1.8)
    }
    for (const s of top.land.streams) {
      along(s.path, 0.8)
    }
    yield
    // A step in the ground is an edge too.
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const n = i + nx * j
        if (!Number.isNaN(z[n])) {
          for (const m of [n + 1, n + nx]) {
            if (Math.abs(z[m]! - z[n]!) > 0.3) {
              z[n] = NaN
              break
            }
          }
        }
      }
    }
    this.bare = this.spread((n) => !Number.isNaN(z[n]))
    yield
    this.trees = w.forest.feet
    for (const t of this.trees) {
      bar(t.x, t.y, Math.min(0.8, t.r * 0.6))
    }
    this.room = this.spread((n) => !Number.isNaN(z[n]))
    yield
    this.wet = this.spread((n) => !Number.isNaN(this.wetZ[n]))
  }
  /** How far every cell is from the next one that is not free. */
  private spread(free: (n: number) => boolean) {
    const { nx, ny, cell: c } = this
    const d = new Float32Array(nx * ny)
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const n = i + nx * j
        d[n] = free(n) && i !== 0 && j !== 0 && i < nx - 1 && j < ny - 1 ? 1e6 : 0
      }
    }
    const go = (n: number, m: number, k: number) => {
      if (d[m]! + k < d[n]!) {
        d[n] = d[m]! + k
      }
    }
    const [a, b] = [c, c * Math.SQRT2]
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const n = i + nx * j
        go(n, n - 1, a)
        go(n, n - nx, a)
        go(n, n - nx - 1, b)
        go(n, n - nx + 1, b)
      }
    }
    for (let j = ny - 2; j > 0; j--) {
      for (let i = nx - 2; i > 0; i--) {
        const n = i + nx * j
        go(n, n + 1, a)
        go(n, n + nx, a)
        go(n, n + nx + 1, b)
        go(n, n + nx - 1, b)
      }
    }
    return d
  }
  private find(
    room: Float32Array,
    r: number,
    many: number,
    apart: number,
    level: (x: number, y: number) => { z: number; low: number } | null,
  ): Array<Clearing> {
    const all: Array<Clearing & { k: number }> = []
    const mid = this.top.core[0] ?? this.top.main.spot
    const long = Math.max(this.part.size.x, this.part.size.y)
    for (let n = 0; n < room.length; n++) {
      if (room[n]! >= r) {
        const [x, y] = [
          this.x0 + ((n % this.nx) + 0.5) * this.cell,
          this.y0 + (Math.floor(n / this.nx) + 0.5) * this.cell,
        ]
        // Room enough is enough; near the town rather than out in the country, and not always the same place.
        all.push({
          x,
          y,
          z: 0,
          low: 0,
          r: room[n]!,
          k:
            Math.min(room[n]!, r * 1.5) / r - (Math.hypot(x - mid[0], y - mid[1]) / long) * 1.2 + this.rng.next() * 0.5,
        })
      }
    }
    all.sort((a, b) => b.k - a.k)
    const out: Array<Clearing> = []
    for (const q of all) {
      if (out.length >= many) {
        break
      }
      if (
        [...out, ...this.taken].some(
          (o) => Math.hypot(o.x - q.x, o.y - q.y) < Math.max(apart, 0) + (this.taken.includes(o) ? o.r + r : r),
        )
      ) {
        continue
      }
      const at = level(q.x, q.y)
      if (at) {
        out.push({ x: q.x, y: q.y, ...at, r: q.r })
      }
    }
    return out
  }
  /** Bare ground where a thing `r` wide (from its middle) fits without touching a house, a street, a tree or an edge. Level places first, then gentle slopes. The best first; often empty for r over 2. With `fell`, trees may stand there and it may slope a little more: the trees are gone while it is held (big things only). */
  clearings(r: number, many = 1, apart = 0, fell = false) {
    const all: Array<Clearing> = []
    for (const steep of fell ? [0.06, 0.12, 0.2] : [0.06, 0.12]) {
      if (all.length >= many) {
        break
      }
      const more = this.find(fell ? this.bare : this.room, r, many, apart, (x, y) => {
        // A lawn that rises a little at every step is a slope in the end, and there may be a ledge right at the edge.
        let [low, high] = [Infinity, -Infinity]
        for (let i = 0; i < 33; i++) {
          const [a, d] = i < 20 ? [i * 0.31416, r * 1.02] : i < 32 ? [i * 0.5236, r * 0.6] : [0, 0]
          const z = this.ground(x + Math.cos(a) * d, y + Math.sin(a) * d)
          if (z === null) {
            return null
          }
          low = Math.min(low, z)
          high = Math.max(high, z)
        }
        if (high - low > 0.1 + r * steep) {
          return null
        }
        // Then every bump in between: a floor goes on the highest of them.
        for (let i = -r; i <= r; i += this.cell) {
          for (let j = -r; j <= r; j += this.cell) {
            if (i * i + j * j < r * r) {
              const z = this.ground(x + i, y + j)
              if (z === null) {
                return null
              }
              low = Math.min(low, z)
              high = Math.max(high, z)
            }
          }
        }
        return high - low < 0.2 + r * steep * 1.3 ? { z: high, low } : null
      })
      all.push(...more.filter((q) => !all.some((o) => Math.hypot(o.x - q.x, o.y - q.y) < Math.max(apart, 0) + r)))
    }
    all.length = Math.min(all.length, many)
    if (fell) {
      for (const q of all) {
        q.trees = this.trees.flatMap((t, i) => (Math.hypot(t.x - q.x, t.y - q.y) < r + t.r * 0.7 ? [i] : []))
      }
    }
    return all
  }
  /** Before anything is put up for good: the two widest places stay free for what comes and goes. Gives back how to open them. */
  reserve() {
    const kept: Array<Clearing> = []
    for (let i = 0; i < 2; i++) {
      for (const r of i !== 0 ? [3, 2.6, 2.2, 1.8] : [4.5, 4, 3.6, 3.2, 2.8, 2.4, 2, 1.7]) {
        const [q] = this.clearings(r, 1, 0, true)
        if (!q) {
          continue
        }
        // Only as much of it as was asked for: on a wide field there is room for more.
        const mine = { ...q, r }
        this.taken.push(mine)
        kept.push(mine)
        break
      }
    }
    return () => {
      this.taken = this.taken.filter((q) => !kept.includes(q))
    }
  }
  /** Open water, `r` from every shore; `z` is its surface. Empty on many parts. */
  waters(r: number, many = 1, apart = 0) {
    return this.find(this.wet, r, many, apart, (x, y) => {
      const z = this.wetZ[Math.floor((x - this.x0) / this.cell) + this.nx * Math.floor((y - this.y0) / this.cell)]!
      return { z, low: z }
    })
  }
  /** Nobody else gets this place while it is held, or only as much of it as `r`. Fixtures keep theirs; an event gives it back when it ends. */
  hold(q: Clearing, r = q.r) {
    const mine = { ...q, r }
    const all = (gone: boolean) => {
      for (const i of q.trees ?? []) {
        this.w.forest.fell(i, gone)
      }
    }
    this.taken.push(mine)
    all(true)
    return () => {
      this.taken = this.taken.filter((o) => o !== mine)
      all(false)
    }
  }
  /** How high the ground is there, of the part or of the country on it. Null beside the part. */
  ground(x: number, y: number): number | null {
    const { field: f, land } = this.top
    const n = f.at(x, y)
    if (n < 0) {
      return null
    }
    const z = land.top[n]!
    if (!Number.isNaN(z)) {
      return z
    }
    const h = f.heightAt(x, y)
    return Number.isFinite(h) ? h : null
  }
  /** The tallest things that are flat enough on top to stand on, tallest first: `z` is the roof, `r` half its width. */
  roofs(many = 8) {
    return this.top.spots
      .filter((s) => (s.kind === 'office' || s.kind === 'home') && s.use !== 'cliff' && s.h > 2)
      .sort((a, b) => b.z + b.h - a.z - a.h)
      .slice(0, many)
      .map((s) => ({ x: s.x, y: s.y, z: s.z + s.h, r: s.r, name: s.name ?? '' }))
  }
  /** Beside the part: at angle `a`, `out` from its edge, `up` above its top. */
  rim(a: number, out: number, up = 0) {
    const { center, size, max } = this.part
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const k = Math.min(size.x / 2 / Math.max(1e-3, Math.abs(c)), size.y / 2 / Math.max(1e-3, Math.abs(s))) + out
    return new Vector3(center.x + c * k, center.y + s * k, max.z + up)
  }
  /** The longest ways through the town along its streets, each in small steps: for whatever goes along a street. Empty where there is no street. */
  streets(many = 3): Array<Array<[number, number, number]>> {
    const { lanes } = this.w.sim.net
    const plain = lanes.filter((q) => !q.turn)
    const out: Array<{ pts: Array<[number, number, number]>; long: number }> = []
    for (let t = 0; t < 24; t++) {
      const seen = new Set<number>()
      let at = plain[Math.floor(this.rng.next() * plain.length) % plain.length]?.id ?? -1
      const pts: Array<[number, number, number]> = []
      let long = 0
      while (at >= 0 && !seen.has(at) && long < 90) {
        seen.add(at)
        const lane = lanes[at]!
        for (const p of lane.lane.path.pts) {
          pts.push([p[0], p[1], p[2]])
        }
        long += lane.lane.path.length
        const next = lane.next.filter((i) => !seen.has(i))
        // Straight on where that is possible.
        at =
          next.length !== 0
            ? next
                .map((i) => ({ i, k: lanes[i]!.lane.path.length + this.rng.next() * 3 }))
                .sort((a, b) => b.k - a.k)[0]!.i
            : -1
      }
      if (pts.length > 1) {
        out.push({ pts, long })
      }
    }
    return out
      .sort((a, b) => b.long - a.long)
      .slice(0, many)
      .map((q) => q.pts)
  }

  /** One thing with the city's light, shadow and weather on it. Colors are painted into the shape (`paint`, `box`… of kit.ts and models.ts). */
  thing(g: BufferGeometry) {
    const m = new Mesh(g, this.mover)
    m.castShadow = m.receiveShadow = true
    return m
  }
  /** The same thing `n` times, each with a matrix of its own (and `setColorAt`, which colors whatever is painted white). */
  many(g: BufferGeometry, n: number) {
    const m = new InstancedMesh(g, this.mover, n)
    m.castShadow = m.receiveShadow = true
    m.frustumCulled = false
    return m
  }
  /** A light at a place for this frame; say it every frame. It lights what is within `reach`. The eight strongest in the city are drawn, so keep `much` honest: a bonfire 1.5, a rocket's burst 3. */
  lamp(x: number, y: number, z: number, color: string, much: number, reach: number) {
    this.motes.lamp(x, y, z, color, much, reach)
  }
  /** Real people, standing or sitting about, until they are sent home again. `h` is which way they look, `z` the ground (or the seat). */
  gather(list: Parameters<World['towns'][0]['gather']>[0]) {
    return this.w.towns[0]!.gather(list)
  }
}
