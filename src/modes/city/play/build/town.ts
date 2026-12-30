import { spare } from '../../../../core/spare'
import { must } from '../../../../core/must'
import { Group, Mesh, type MeshStandardMaterial, Sphere, Vector3 } from 'three'
import type { Biome } from '../../biomes/biome'
import type { World } from '../../world/world'
import type { Ground, Nature } from './ground'
import { roofOver, shapeOf } from './shape'
import { type Arch, type Door, type Item, local, type Site, type Way } from './item'
import { bonds, FLAGGED, LINE, spanOf } from './bonds'
import { type Births, Clay, Mason } from './mason'
import { clock } from './matter'
import { KINDS } from './pieces'
import { country } from './style'
import { type Course, path, STEP, survey } from './ways'
import { wall } from './ways-walls'

/*
 * Everything that has been built. A thing that changes is made anew, and so is whatever it touches, a few a frame. For a while it is a mesh of its own; when it has been
 * quiet it goes into a big one with its neighbors, near ones in full and far ones simpler.
 */

export type Mark = Mason['marks'][number]
interface Part {
  id: number
  item: Item | null
  way: Way | null
  clay: Clay
  mesh: Mesh | null
  births: Births
  ranges: Mason['ranges']
  marks: Array<Mark>
  quiet: number
  chunk: number
  held: Array<number>
  simple?: Clay | undefined
}
interface Slice {
  fine: [number, number]
  coarse: [number, number]
}
interface Chunk {
  key: number
  slices: Map<number, Slice>
  fine: Clay
  coarse: Clay
  near: Mesh | null
  far: Mesh | null
  shade: Mesh | null
  ball: Sphere
}
interface Dying {
  mesh: Mesh
  until: number
}
export type State = { items: Array<Item>; ways: Array<Way> }

const CHUNK = 12
/** So far from a path a house still turns its door to it. */
const BESIDE = 1.9
/** So wide an alley still gets a washing line. */
const ALLEY = 2.9
export const reachOf = (i: Item) => Math.hypot(i.l, i.d) / 2

export class Town {
  readonly group = new Group()
  readonly items = new Map<number, Item>()
  readonly ways = new Map<number, Way>()
  readonly courses = new Map<number, Course>()
  private signs = new Map<number, string>()
  private drawn = new Map<number, Way>()
  private parts = new Map<number, Part>()
  private chunks = new Map<number, Chunk>()
  private dying: Array<Dying> = []
  private grid = new Map<number, Set<number>>()
  private wayGrid = new Map<number, Set<number>>()
  readonly links = new Map<number, { doors: Array<Door>; arches: Array<Arch> }>()
  private dirty = new Set<number>()
  /** What somebody has in hand: is made first and at once. */
  hot: number | null = null
  private warm: number | null = null
  next = 1
  /** Something was put up, changed or taken away. */
  version = 0
  onBuilt?: (part: { marks: Array<Mark>; item: Item | null; way: Way | null }) => void
  /** How long the last rebuild took, for tests. */
  cost = 0
  private waited = false
  readonly world: World
  readonly land: Ground
  readonly nature: Nature
  readonly material: MeshStandardMaterial
  constructor(world: World, land: Ground, nature: Nature, material: MeshStandardMaterial) {
    this.world = world
    this.land = land
    this.nature = nature
    this.material = material
  }

  // ---------------------------------------------------------------- where things are
  private cells(x: number, y: number, r: number) {
    const out: Array<number> = []
    for (let i = Math.floor((x - r) / 6); i <= Math.floor((x + r) / 6); i++)
      for (let j = Math.floor((y - r) / 6); j <= Math.floor((y + r) / 6); j++) out.push(i * 8192 + j)
    return out
  }
  private enter(grid: Map<number, Set<number>>, id: number, cells: Array<number>) {
    for (const c of cells) {
      const s = grid.get(c)
      if (s) s.add(id)
      else grid.set(c, new Set([id]))
    }
  }
  /** Buildings whose reach touches this circle. */
  near(x: number, y: number, r: number, not = -1): Array<Item> {
    const out = new Set<Item>()
    for (const c of this.cells(x, y, r))
      for (const id of this.grid.get(c) ?? []) {
        if (id === not) continue
        const i = this.items.get(id)!
        if (Math.hypot(i.x - x, i.y - y) < r + reachOf(i)) out.add(i)
      }
    return [...out]
  }
  waysNear(x: number, y: number, r: number): Array<Way> {
    const out = new Set<Way>()
    for (const c of this.cells(x, y, r)) for (const id of this.wayGrid.get(c) ?? []) out.add(this.ways.get(id)!)
    return [...out]
  }
  /** Which building covers a place, with `far` round it. */
  inside(x: number, y: number, far = 0, not = -1) {
    let best: Item | null = null
    let d = Infinity
    // Asked for thousands of times a picture: nothing is gathered first.
    const [i0, i1, j0, j1] = [
      Math.floor((x - far) / 6),
      Math.floor((x + far) / 6),
      Math.floor((y - far) / 6),
      Math.floor((y + far) / 6),
    ]
    for (let a = i0; a <= i1; a++)
      for (let b = j0; b <= j1; b++) {
        const ids = this.grid.get(a * 8192 + b)
        if (ids?.size)
          for (const id of ids) {
            const i = this.items.get(id)
            if (!i || id === not) continue
            const [p, q] = [x - i.x, y - i.y]
            const r = i.l + i.d + far
            if (p > r || p < -r || q > r || q < -r) continue
            const [c, n] = [Math.cos(i.turn), Math.sin(i.turn)]
            const [u, v] = [p * c + q * n, q * c - p * n]
            const e = KINDS[i.kind]!.round
              ? Math.hypot(u, v) - i.l / 2
              : Math.max(Math.abs(u) - i.l / 2, Math.abs(v) - i.d / 2)
            if (e < far && e < d) {
              d = e
              best = i
            }
          }
      }
    return best
  }
  topOf(i: Item, x: number, y: number) {
    const [u, v] = local(i, x, y)
    const k = KINDS[i.kind]!
    return i.z + (k.top ? k.top(i, u, v) : roofOver(shapeOf(i), u, v))
  }
  private site(i: Item): Site {
    const link = this.links.get(i.id)
    const around = this.near(i.x, i.y, reachOf(i) + 3.6, i.id)
    const { land } = this
    const lines = this.waysNear(i.x, i.y, reachOf(i) + 1.6).flatMap((w) => {
      const r = w.w / 2 + 0.12
      return (this.courses.get(w.id)?.steps ?? [])
        .filter((s) => Math.hypot(s.x - i.x, s.y - i.y) < reachOf(i) + 1.8)
        .map((s) => [s.x, s.y, r] as const)
    })
    return {
      taken: (x, y) => lines.some(([a, b, r]) => Math.abs(a - x) < r && Math.abs(b - y) < r),
      ground: (x, y) => land.at(x, y),
      water: (x, y) => land.water(x, y),
      solid: (x, y, z) => {
        for (const o of around) {
          const [u, v] = local(o, x, y)
          if (Math.abs(u) > o.l / 2 + 0.3 || Math.abs(v) > o.d / 2 + 0.3) continue
          const k = KINDS[o.kind]!
          if (k.thin) continue
          const t = o.z + (k.top ? k.top(o, u, v) : roofOver(shapeOf(o), u, v, false))
          if (z < t && z > o.z - 0.2) return true
        }
        return false
      },
      over: (x, y) => {
        let t = -Infinity
        for (const o of around) t = Math.max(t, this.topOf(o, x, y))
        return t
      },
      doors: link?.doors ?? [],
      arches: link?.arches ?? [],
      biome: land.biome(i.x, i.y),
    }
  }

  // ---------------------------------------------------------------- changing it
  put(i: Item, quiet = false) {
    const was = this.items.get(i.id)
    if (was) this.leave(was)
    this.next = Math.max(this.next, i.id + 1)
    this.items.set(i.id, i)
    this.enter(this.grid, i.id, this.cells(i.x, i.y, reachOf(i)))
    this.touch(i, was)
    void quiet
  }
  private leave(i: Item) {
    for (const c of this.cells(i.x, i.y, reachOf(i))) this.grid.get(c)?.delete(i.id)
  }
  /** Whatever may look different now. */
  private touch(i: Item, was?: Item) {
    this.version++
    if (this.items.has(i.id)) this.dirty.add(i.id)
    for (const q of was ? [i, was] : [i]) {
      for (const o of this.near(q.x, q.y, reachOf(q) + (this.hot === i.id ? 0.9 : ALLEY), i.id)) this.dirty.add(o.id)
      for (const w of this.waysNear(q.x, q.y, reachOf(q) + 1)) this.route(w, -1, true)
    }
    if (this.items.has(i.id)) this.relinkOne(i.id)
    // A line of flags reaches further than an alley, and so do planks along a wall.
    if (this.hot !== i.id && (FLAGGED.has(i.kind) || KINDS[i.kind]!.on === 'cliff'))
      for (const o of this.near(i.x, i.y, LINE, i.id))
        if (FLAGGED.has(o.kind) || KINDS[o.kind]!.on === 'cliff') this.dirty.add(o.id)
  }
  remove(id: number) {
    const i = this.items.get(id)
    if (i) {
      this.leave(i)
      this.items.delete(id)
      this.links.delete(id)
      this.kill(id)
      this.touch(i)
      return
    }
    const w = this.ways.get(id)
    if (!w) return
    this.beside(id)
    for (const s of this.wayGrid.values()) s.delete(id)
    this.ways.delete(id)
    this.courses.delete(id)
    this.kill(id)
    this.version++
    this.relink(id)
    for (const o of this.ways.values()) if (this.meets(o, w)) this.route(o)
  }
  draw(w: Way) {
    this.next = Math.max(this.next, w.id + 1)
    const was = this.ways.get(w.id)
    if (was) for (const s of this.wayGrid.values()) s.delete(w.id)
    this.ways.set(w.id, w)
    const cells = new Set<number>()
    for (let i = 0; i < w.pts.length; i += 2) for (const c of this.cells(w.pts[i]!, w.pts[i + 1]!, 1.2)) cells.add(c)
    this.enter(this.wayGrid, w.id, [...cells])
    this.version++
    this.route(w)
    if (this.hot !== w.id) this.beside(w.id)
    for (const o of this.ways.values())
      if (o.id !== w.id && (this.meets(o, w) || (was && this.meets(o, was)))) this.route(o, w.id)
  }
  /** Pots and fences out of the way of a new line. */
  private beside(id: number) {
    const s = this.courses.get(id)?.steps ?? []
    for (let i = 0; i < s.length; i += 4) for (const o of this.near(s[i]!.x, s[i]!.y, 1.3)) this.dirty.add(o.id)
  }
  private meets(a: Way, b: Way) {
    if (a.kind === 'path' && b.kind === 'path') return false
    const box = (w: Way) => {
      let q = [Infinity, Infinity, -Infinity, -Infinity]
      for (let i = 0; i < w.pts.length; i += 2)
        q = [
          Math.min(q[0]!, w.pts[i]!),
          Math.min(q[1]!, w.pts[i + 1]!),
          Math.max(q[2]!, w.pts[i]!),
          Math.max(q[3]!, w.pts[i + 1]!),
        ]
      return q
    }
    const [p, q] = [box(a), box(b)]
    return p[0]! < q[2]! + 1 && q[0]! < p[2]! + 1 && p[1]! < q[3]! + 1 && q[1]! < p[3]! + 1
  }
  /** Walks a line again and says what it meets. */
  private route(w: Way, from = -1, same = false) {
    const { land } = this
    const c = survey(w, {
      at: (x, y) => land.at(x, y),
      water: (x, y) => land.water(x, y),
      inside: (x, y, far) => {
        const i = this.inside(x, y, far)
        return i ? { id: i.id, doors: !KINDS[i.kind]!.noDoor && !KINDS[i.kind]!.thin } : null
      },
      biome: (x, y) => land.biome(x, y),
    })
    for (const o of this.ways.values()) {
      if (o.id === w.id) continue
      const path = w.kind === 'path'
      const barrier = !path && w.kind !== 'stream'
      if ((barrier && o.kind === 'path') || (path && o.kind !== 'path')) {
        const oc = this.courses.get(o.id)
        if (!oc || !this.meets(w, o)) continue
        for (const [i, j] of crossing(c, oc))
          if (barrier)
            c.gates.push({
              s: i * STEP,
              w: o.w + (w.kind === 'wall' ? 0.25 : 0.35),
              z: oc.walk[Math.min(oc.walk.length - 1, Math.round(j))]!,
              way: o.id,
            })
        void path
      }
      if (w.kind === 'wall' && o.kind === 'wall' && this.meets(w, o)) {
        const oc = this.courses.get(o.id)
        if (!oc) continue
        const r = 0.52
        const add = (x: number, y: number, z: number, key: string) => {
          if (!c.towers.some((t) => Math.hypot(t.x - x, t.y - y) < 0.8)) c.towers.push({ x, y, z, r, key })
        }
        // The younger one builds the tower.
        if (w.id > o.id) {
          for (const [i] of crossing(c, oc)) {
            const s = c.steps[Math.round(i)]!
            add(s.x, s.y, s.z, `x${Math.round(i)}`)
          }
          for (const e of [0, c.steps.length - 1]) {
            const s = c.steps[e]!
            if (oc.steps.some((q) => Math.hypot(q.x - s.x, q.y - s.y) < 0.75)) add(s.x, s.y, s.z, e ? 'b' : 'a')
          }
          for (const q of [must(oc.steps[0], 'step'), must(oc.steps[oc.steps.length - 1], 'step')])
            if (c.steps.some((s) => Math.hypot(q.x - s.x, q.y - s.y) < 0.75))
              add(q.x, q.y, q.z, q === oc.steps[0] ? 'c' : 'd')
        }
      }
    }
    if (w.kind === 'wall') {
      // A sharp corner asks for one as well.
      const s = c.steps
      let last = -99
      for (let i = 6; i + 6 < s.length; i++) {
        const [a, b] = [
          Math.atan2(s[i]!.y - s[i - 5]!.y, s[i]!.x - s[i - 5]!.x),
          Math.atan2(s[i + 5]!.y - s[i]!.y, s[i + 5]!.x - s[i]!.x),
        ]
        const t = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)))
        if (t > 0.95 && i - last > 10) {
          let [m, best] = [i, t]
          for (let j = i; j < Math.min(i + 5, s.length - 6); j++) {
            const [p, q] = [
              Math.atan2(s[j]!.y - s[j - 5]!.y, s[j]!.x - s[j - 5]!.x),
              Math.atan2(s[j + 5]!.y - s[j]!.y, s[j + 5]!.x - s[j]!.x),
            ]
            const u = Math.abs(Math.atan2(Math.sin(q - p), Math.cos(q - p)))
            if (u > best) {
              best = u
              m = j
            }
          }
          last = m
          if (!c.towers.some((q) => Math.hypot(q.x - s[m]!.x, q.y - s[m]!.y) < 1.2))
            c.towers.push({ x: s[m]!.x, y: s[m]!.y, z: s[m]!.z, r: 0.5, key: `k${Math.round(m / 6)}` })
        }
      }
      // A closed ring as well.
      const [p, q] = [s[0]!, s[s.length - 1]!]
      if (
        s.length > 20 &&
        Math.hypot(p.x - q.x, p.y - q.y) < 1 &&
        !c.towers.some((t) => Math.hypot(t.x - p.x, t.y - p.y) < 1.2)
      )
        c.towers.push({ x: p.x, y: p.y, z: p.z, r: 0.55, key: 'o' })
    }
    const gone = this.courses.get(w.id)
    this.courses.set(w.id, c)
    const sign = `${this.ways.get(w.id) === w ? w.pts.length : 0}|${w.w}|${w.h}|${c.stretches.map((q) => `${q.kind[0]}${q.from}-${q.to}`).join()}|${[...c.ends, ...c.through].map((e) => e.id).join()}|${c.gates.map((q) => `${q.s.toFixed(1)}${q.z.toFixed(1)}`).join()}|${c.towers.map((q) => q.x.toFixed(1) + q.y.toFixed(1)).join()}|${runs(c)}`
    // It goes as it went: nothing to make anew.
    if (!gone || this.signs.get(w.id) !== sign || this.drawn.get(w.id) !== w) this.dirty.add(w.id)
    this.signs.set(w.id, sign)
    this.drawn.set(w.id, w)
    if (w.kind === 'path') {
      const ids = new Set([...(gone ? [...gone.ends, ...gone.through] : []), ...c.ends, ...c.through].map((e) => e.id))
      if (!same)
        for (const q of gone ? [c, gone] : [c])
          for (let i = 0; i < q.steps.length; i += 4)
            for (const o of this.near(q.steps[i]!.x, q.steps[i]!.y, BESIDE)) ids.add(o.id)
      for (const id of ids) this.relinkOne(id)
      for (const o of this.ways.values())
        if (o.id !== from && o.kind !== 'path' && this.meets(o, w)) this.route(o, w.id)
    }
  }
  private relink(way: number) {
    for (const [id, l] of this.links)
      if (l.doors.length || l.arches.length) {
        void way
        this.relinkOne(id)
      }
  }
  /** All doors and archways that paths want of one building. */
  private relinkOne(id: number) {
    const i = this.items.get(id)
    if (!i) return
    const link: { doors: Array<Door>; arches: Array<Arch> } = { doors: [], arches: [] }
    /** Which wall is nearest, and where along it. */
    const side = (x: number, y: number, dx = 0, dy = 0): { side: number; u: number } => {
      const [u, v] = local(i, x, y)
      const e = [-v - i.d / 2, u - i.l / 2, v - i.d / 2, -u - i.l / 2]
      // Coming at a corner, the wall it walks toward.
      const [c, s] = [Math.cos(i.turn), Math.sin(i.turn)]
      const [a, b] = [dx * c + dy * s, dy * c - dx * s]
      const to = [b, -a, -b, a]
      let best = 0
      for (let k = 1; k < 4; k++) if (e[k]! + to[k]! * 0.25 > e[best]! + to[best]! * 0.25) best = k
      return { side: best, u: [u, v, -u, -v][best]! }
    }
    for (const w of this.ways.values()) {
      const c = w.kind === 'path' && this.courses.get(w.id)
      if (!c) continue
      for (const e of c.ends)
        if (e.id === id) {
          const at = side(e.x, e.y)
          const m = (at.side % 2 ? i.d : i.l) / 2 - 0.3
          const u = Math.max(-m, Math.min(m, at.u))
          if (!link.doors.some((q) => q.side === at.side && Math.abs(q.u - u) < 0.6))
            link.doors.push({ side: at.side, u, lamp: true })
        }
      const k = KINDS[i.kind]!
      for (const e of c.through)
        if (e.id === id && !k.noDoor) {
          const [a, b] = [side(e.ax, e.ay, e.bx - e.ax, e.by - e.ay), side(e.bx, e.by, e.ax - e.bx, e.ay - e.by)]
          const w2 = Math.min(0.92, w.w + 0.12)
          const fit = (q: { side: number; u: number }) => {
            const m = (q.side % 2 ? i.d : i.l) / 2 - w2 / 2 - 0.1
            if (m < 0) return null
            return { side: q.side, u: Math.max(-m, Math.min(m, q.u)) }
          }
          const [p, q] = [fit(a), fit(b)]
          if (p && q && p.side !== q.side) link.arches.push({ a: p, b: q, w: w2 })
        }
    }
    // No path to the door, but one that goes by: the door turns to it, and a few stones lie on the way.
    if (!link.doors.length && !KINDS[i.kind]!.noDoor && !KINDS[i.kind]!.thin) {
      let best = BESIDE
      let at: Door | null = null
      const reach = reachOf(i) + BESIDE + 0.6
      for (const w of this.waysNear(i.x, i.y, reachOf(i) + BESIDE)) {
        const c = w.kind === 'path' && this.courses.get(w.id)
        if (!c) continue
        for (const s of c.steps) {
          if (!s.dry || Math.abs(s.x - i.x) > reach || Math.abs(s.y - i.y) > reach || Math.abs(s.z - i.z) > 0.5)
            continue
          const [u, v] = local(i, s.x, s.y)
          const e = [-v - i.d / 2, u - i.l / 2, v - i.d / 2, -u - i.l / 2]
          for (let k = 0; k < 4; k++) {
            const m = (k % 2 ? i.d : i.l) / 2 - 0.42
            const p = [u, v, -u, -v][k]!
            const d = e[k]! - w.w / 2
            if (d < 0.05 || d >= best || Math.abs(p) > m + 0.1) continue
            best = d
            at = {
              side: k,
              u: Math.max(-m, Math.min(m, Math.round(p * 5) / 5)),
              lamp: false,
              way: Math.round(d * 10) / 10,
            }
          }
        }
      }
      if (at) link.doors.push(at)
    }
    const was = this.links.get(id)
    if (JSON.stringify(was ?? { doors: [], arches: [] }) === JSON.stringify(link)) return
    this.links.set(id, link)
    this.dirty.add(id)
  }

  // ---------------------------------------------------------------- making it
  private build(id: number, clay: Clay, births: Births, coarse: boolean, rush = 0) {
    const item = this.items.get(id)
    const k = new Mason(clay, births, clock.value, rush)
    k.coarse = coarse
    if (item) {
      k.snow = country(this.land.biome(item.x, item.y)).snow
      const bridge = spanOf(this, item)
      KINDS[item.kind]!.build(k, item, { ...this.site(item), bridge: bridge?.side })
      bonds(k, item, this, bridge)
    } else {
      const w = this.ways.get(id)!
      const c = this.courses.get(id)!
      if (w.kind === 'path') path(k, w, c, this.lay)
      else if (w.kind !== 'stream') wall(k, w, c, this.lay)
    }
    k.close()
    return k
  }
  readonly lay = {
    at: (x: number, y: number) => this.land.at(x, y),
    water: (x: number, y: number) => this.land.water(x, y),
    inside: (x: number, y: number, far: number) => {
      const i = this.inside(x, y, far)
      return i ? { id: i.id, doors: true } : null
    },
    biome: (x: number, y: number): Biome => this.land.biome(x, y),
  }

  private make(id: number) {
    const start = performance.now()
    let p = this.parts.get(id)
    if (!p)
      this.parts.set(
        id,
        (p = {
          id,
          item: null,
          way: null,
          clay: new Clay(),
          mesh: null,
          births: new Map(),
          ranges: [],
          marks: [],
          quiet: 0,
          chunk: -1,
          held: [],
        }),
      )
    if (p.chunk >= 0) this.lift(p)
    const old = { clay: p.clay, ranges: p.ranges }
    const clay = new Clay()
    clay.room(Math.max(256, old.clay.n))
    const k = this.build(id, clay, p.births, false)
    p.item = this.items.get(id) ?? null
    p.way = this.ways.get(id) ?? null
    // What is not there any more shrinks away.
    if (p.mesh && old.clay.n) {
      const gone = old.ranges.filter((r) => !k.seen.has(r.key) && r.to > r.from)
      if (gone.length && gone.length < 60) this.fade(old.clay, gone)
    }
    for (const key of p.births.keys()) if (!k.seen.has(key)) p.births.delete(key)
    p.clay = clay
    p.ranges = k.ranges
    p.marks = k.marks
    p.quiet = 0
    p.simple = undefined
    if (p.mesh) {
      p.mesh.geometry.dispose()
      this.group.remove(p.mesh)
    }
    p.mesh = new Mesh(clay.geometry(), this.material)
    p.mesh.castShadow = true
    p.mesh.frustumCulled = true
    this.group.add(p.mesh)
    this.hold(p)
    this.onBuilt?.(p)
    this.cost = performance.now() - start
  }
  private fade(clay: Clay, ranges: Mason['ranges']) {
    const out = new Clay()
    for (const r of ranges) {
      const n = r.to - r.from
      const at = out.n
      out.take({
        n,
        pos: clay.pos.subarray(r.from * 3, r.to * 3),
        nor: clay.nor.subarray(r.from * 4, r.to * 4),
        col: clay.col.subarray(r.from * 4, r.to * 4),
        uv: clay.uv.subarray(r.from * 2, r.to * 2),
      })
      const c = [0, 0, 0]
      for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) c[a]! += out.pos[(at + i) * 3 + a]! / n
      for (let i = at; i < out.n; i++) {
        out.piv[i * 4] = c[0]!
        out.piv[i * 4 + 1] = c[1]!
        out.piv[i * 4 + 2] = c[2]!
        out.piv[i * 4 + 3] = -clock.value
        out.nor[i * 4 + 3] = 0
      }
    }
    if (!out.n) return
    const mesh = new Mesh(out.geometry(), this.material)
    this.group.add(mesh)
    this.dying.push({ mesh, until: clock.value + 0.24 })
  }
  private kill(id: number) {
    const p = this.parts.get(id)
    if (!p) return
    if (p.chunk >= 0) {
      this.lift(p)
      const clay = new Clay()
      p.clay = clay
    }
    if (p.mesh) {
      this.fade(p.clay, p.ranges)
      this.group.remove(p.mesh)
      p.mesh.geometry.dispose()
    }
    for (const n of p.held) this.nature.hold(n, -1)
    this.parts.delete(id)
    this.dirty.delete(id)
  }
  /** Trees and stones that stand where it stands make room. */
  private hold(p: Part) {
    const next: Array<number> = []
    if (p.item) {
      const i = p.item
      const far = reachOf(i) + 2
      const k = KINDS[i.kind]!
      for (const n of this.nature.near(i.x, i.y, far)) {
        const t = this.nature.get(n)
        const [u, v] = local(i, t.x, t.y)
        if (t.z > i.z + 3 || t.z < i.z - 2.2) continue
        const m = Math.min(0.55, t.r * 0.8) + (k.margin ?? 0.12)
        if (Math.abs(u) < i.l / 2 + m && Math.abs(v) < i.d / 2 + m) next.push(n)
      }
    } else if (p.way && p.way.kind !== 'stream') {
      const c = this.courses.get(p.way.id)!
      const seen = new Set<number>()
      for (let s = 0; s < c.steps.length; s += 2) {
        const q = c.steps[s]!
        for (const n of this.nature.near(q.x, q.y, 1.4)) {
          if (seen.has(n)) continue
          const t = this.nature.get(n)
          if (
            Math.abs(t.z - q.z) < 1.6 &&
            Math.hypot(t.x - q.x, t.y - q.y) <
              p.way.w / 2 +
                Math.min(0.4, t.r * 0.7) +
                (t.tree >= 0 && c.stretches.some((e) => e.kind !== 'path' && s >= e.from - 2 && s <= e.to + 2)
                  ? 0.7
                  : 0)
          )
            seen.add(n)
        }
      }
      next.push(...seen)
    }
    const was = new Set(p.held)
    for (const n of next) if (!was.delete(n)) this.nature.hold(n, 1)
    for (const n of was) this.nature.hold(n, -1)
    p.held = next
  }

  // ---------------------------------------------------------------- big meshes
  private chunkOf(p: Part) {
    const [x, y] = p.item
      ? [p.item.x, p.item.y]
      : (() => {
          const c = this.courses.get(p.id)!.steps
          const m = c[Math.floor(c.length / 2)]!
          return [m.x, m.y]
        })()
    return Math.floor(x / CHUNK) * 8192 + Math.floor(y / CHUNK) + 4096 * 8192
  }
  /** Out of the big one: its place there is left empty, and it is made for itself again. */
  private lift(p: Part) {
    const c = this.chunks.get(p.chunk)
    p.chunk = -1
    const s = c?.slices.get(p.id)
    if (!c || !s) return
    c.slices.delete(p.id)
    for (const [clay, mesh, [a, b]] of [
      [c.fine, c.near, s.fine],
      [c.coarse, c.far, s.coarse],
    ] as const) {
      const at = mesh?.geometry.getAttribute('position')
      if (at) {
        ;(at.array as Float32Array).fill(0, a * 3, b * 3)
        clay.pos.fill(0, a * 3, b * 3)
        ;(at as unknown as { addUpdateRange(a: number, b: number): void }).addUpdateRange(a * 3, (b - a) * 3)
        at.needsUpdate = true
      }
    }
    this.world.shades.stir()
  }
  private simple(id: number) {
    const c = new Clay()
    this.build(id, c, new Map(), true, -1)
    return c
  }
  /** One that has been quiet goes in, with everything else that is. */
  private pack(key: number, parts: Array<Part>) {
    let c = this.chunks.get(key)
    if (!c)
      this.chunks.set(
        key,
        (c = {
          key,
          slices: new Map(),
          fine: new Clay(),
          coarse: new Clay(),
          near: null,
          far: null,
          shade: null,
          ball: new Sphere(),
        }),
      )
    const [fine, coarse] = [new Clay(), new Clay()]
    const slices = new Map<number, Slice>()
    const cut = (from: Clay, [a, b]: [number, number]) => ({
      n: b - a,
      pos: from.pos.subarray(a * 3, b * 3),
      nor: from.nor.subarray(a * 4, b * 4),
      col: from.col.subarray(a * 4, b * 4),
      uv: from.uv.subarray(a * 2, b * 2),
    })
    fine.room(c.fine.n + parts.reduce((s, p) => s + p.clay.n, 0))
    for (const [id, s] of c.slices) {
      const [f, q] = [fine.n, coarse.n]
      fine.take(cut(c.fine, s.fine))
      coarse.take(cut(c.coarse, s.coarse))
      slices.set(id, { fine: [f, fine.n], coarse: [q, coarse.n] })
    }
    for (const p of parts) {
      const [f, q] = [fine.n, coarse.n]
      fine.take(p.clay)
      coarse.take(p.simple ?? this.simple(p.id))
      p.simple = undefined
      slices.set(p.id, { fine: [f, fine.n], coarse: [q, coarse.n] })
      p.chunk = key
      if (p.mesh) {
        this.group.remove(p.mesh)
        p.mesh.geometry.dispose()
        p.mesh = null
      }
      p.clay = new Clay()
      p.clay.pos = new Float32Array(0)
    }
    Object.assign(c, { slices, fine, coarse })
    for (const m of [c.near, c.far])
      if (m) {
        this.group.remove(m)
        m.geometry.dispose()
      }
    if (c.shade) this.world.shades.drop(c.shade)
    c.near = c.far = c.shade = null
    if (!slices.size) {
      this.chunks.delete(key)
      return
    }
    const [a, b] = [fine.geometry(true), coarse.geometry(true)]
    fine.share(a)
    coarse.share(b)
    c.ball = a.boundingSphere!.clone()
    c.near = new Mesh(a, this.material)
    c.far = new Mesh(b, this.material)
    c.far.visible = false
    this.group.add(c.near, c.far)
    c.shade = new Mesh(b, this.material)
    this.world.shades.add(c.shade, c.ball.center, c.ball.radius, 2)
    this.world.shades.stir()
  }

  /** Before every picture. */
  frame(camera: Vector3, busy: boolean, detail = 1) {
    this.dying = this.dying.filter((d) => {
      if (clock.value < d.until) return true
      this.group.remove(d.mesh)
      d.mesh.geometry.dispose()
      return false
    })
    if (this.hot !== null && this.dirty.delete(this.hot)) this.make(this.hot)
    // Out of the hand: now those across the alley may look as well.
    if (this.warm !== null && this.warm !== this.hot) {
      const i = this.items.get(this.warm)
      if (i) {
        this.dirty.add(i.id)
        for (const o of this.near(i.x, i.y, reachOf(i) + ALLEY, i.id)) this.dirty.add(o.id)
      } else this.beside(this.warm)
      if (i && (FLAGGED.has(i.kind) || KINDS[i.kind]!.on === 'cliff'))
        for (const o of this.near(i.x, i.y, LINE, i.id))
          if (FLAGGED.has(o.kind) || KINDS[o.kind]!.on === 'cliff') this.dirty.add(o.id)
    }
    this.warm = this.hot
    // Whatever is in hand comes first; if that took its time, the others wait for the next picture, but no longer.
    const late = this.hot !== null && this.cost > 6 && !this.waited
    this.waited = late && this.dirty.size > 0
    this.cost = 0
    const start = performance.now()
    if (!late || this.loading)
      for (const id of this.dirty) {
        this.dirty.delete(id)
        if (this.items.has(id) || this.ways.has(id)) this.make(id)
        if (performance.now() - start > (this.loading ? 24 : spare(5, 2))) break
      }
    const calm = new Map<number, Array<Part>>()
    let one = -1
    for (const p of this.parts.values()) {
      if (p.chunk >= 0 || !p.mesh) continue
      p.quiet++
      if (busy || p.id === this.hot || p.quiet < (this.loading ? 1 : 100) || this.dirty.has(p.id)) continue
      const key = this.chunkOf(p)
      if (one === -1) one = key
      if (key === one) {
        const l = calm.get(key)
        if (l) {
          if (l.length < 6) l.push(p)
        } else calm.set(key, [p])
      }
    }
    for (const [key, l] of calm) {
      // First each of them once more, simpler, one a picture; then all of them in one go.
      const bare = l.find((p) => !p.simple)
      if (bare && !this.loading) {
        bare.simple = this.simple(bare.id)
        break
      }
      this.pack(key, l)
    }
    if (this.loading && !this.dirty.size) this.loading = false
    for (const c of this.chunks.values())
      if (c.near && c.far) {
        const d = c.ball.center.distanceTo(camera) - c.ball.radius
        const near = d < 40 * detail
        c.near.visible = near
        c.far.visible = !near
      }
  }
  /** While a whole town is read back it is made as fast as it goes, and without the bounce. */
  loading = false
  get waiting() {
    return this.dirty.size
  }
  marks(): Array<{ id: number; item: Item | null; way: Way | null; marks: Array<Mark> }> {
    return [...this.parts.values()]
  }
  course(id: number) {
    return this.courses.get(id)
  }

  state(): State {
    return {
      items: [...this.items.values()].map((i) => ({ ...i, look: { ...i.look } })),
      ways: [...this.ways.values()].map((w) => ({ ...w, pts: [...w.pts], look: { ...w.look } })),
    }
  }
  /** Whatever is different is changed, the rest stays as it is. */
  restore(s: State) {
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
    const [items, ways] = [new Map(s.items.map((i) => [i.id, i])), new Map(s.ways.map((w) => [w.id, w]))]
    for (const id of [...this.items.keys()]) if (!items.has(id)) this.remove(id)
    for (const id of [...this.ways.keys()]) if (!ways.has(id)) this.remove(id)
    for (const i of items.values()) if (!same(this.items.get(i.id), i)) this.put({ ...i, look: { ...i.look } })
    for (const w of ways.values())
      if (!same(this.ways.get(w.id), w)) this.draw({ ...w, pts: [...w.pts], look: { ...w.look } })
  }
  dispose() {
    for (const c of this.chunks.values()) {
      c.near?.geometry.dispose()
      c.far?.geometry.dispose()
      if (c.shade) this.world.shades.drop(c.shade)
    }
    for (const p of this.parts.values()) {
      p.mesh?.geometry.dispose()
      for (const n of p.held) this.nature.hold(n, -1, true)
    }
    for (const d of this.dying) d.mesh.geometry.dispose()
    this.world.shades.stir()
  }
}

/** Where along it one is inside of something. */
const runs = (c: Course) => {
  let out = ''
  let was = -1
  for (const [i, s] of c.steps.entries())
    if (s.in !== was) {
      was = s.in
      out += `${i}:${was} `
    }
  return out
}
/** Where two lines cross: how many steps along each. */
const crossing = (a: Course, b: Course): Array<[number, number]> => {
  const out: Array<[number, number]> = []
  for (let i = 0; i + 1 < a.steps.length; i++)
    for (let j = 0; j + 1 < b.steps.length; j++) {
      const [p, q, r, s] = [a.steps[i]!, a.steps[i + 1]!, b.steps[j]!, b.steps[j + 1]!]
      if (Math.abs(p.x - r.x) > 0.7 || Math.abs(p.y - r.y) > 0.7) continue
      const d = (q.x - p.x) * (s.y - r.y) - (q.y - p.y) * (s.x - r.x)
      if (Math.abs(d) < 1e-9) continue
      const t = ((r.x - p.x) * (s.y - r.y) - (r.y - p.y) * (s.x - r.x)) / d
      const u = ((r.x - p.x) * (q.y - p.y) - (r.y - p.y) * (q.x - p.x)) / d
      if (t >= 0 && t < 1 && u >= 0 && u < 1 && !out.some(([e]) => Math.abs(e - i) < 5)) out.push([i + t, j + u])
    }
  return out
}
