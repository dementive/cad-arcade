import { must } from '../../../../core/must'
import { InstancedMesh, Vector3, type Mesh } from 'three'
import type { Biome } from '../../biomes/biome'
import type { Feature } from '../../plan/features'
import { edt, type P2 } from '../../streets/grid'
import { shoreOf } from '../../ground/land'
import type { World } from '../../world/world'

/** What Build stands on: how high, how wet, where it breaks off, and what the part has there. */

export interface Spot {
  kind: 'boss' | 'hole' | 'pocket' | 'lake' | 'wall' | 'rim'
  x: number
  y: number
  z: number
  r: number
  deep: number
  thread: boolean
}

/** Land counts as broken off from this much on. */
const DROP = 1.1

export class Ground {
  readonly nx: number
  readonly ny: number
  readonly c: number
  /** What one stands on; -Infinity off the part. */
  readonly z: Float32Array
  /** The water over it, or NaN. */
  readonly wet: Float32Array
  /** How far to where it breaks off, to where it goes up, and to the water. */
  readonly brink: Float32Array
  readonly wall: Float32Array
  readonly shore: Float32Array
  readonly spots: Array<Spot> = []
  readonly min: Vector3
  readonly max: Vector3
  readonly world: World
  constructor(world: World) {
    this.world = world
    const { field: f, land, waters, moats } = world.top
    this.nx = f.nx
    this.ny = f.ny
    this.c = f.c
    this.min = world.part.min
    this.max = world.part.max
    const n = f.nx * f.ny
    this.z = new Float32Array(n)
    this.wet = new Float32Array(n).fill(NaN)
    for (let i = 0; i < n; i++) {
      const t = land.top[i]!
      this.z[i] = t === t ? t : f.comp[i] ? f.height[i]! + 0.08 : f.height[i]!
    }
    // The hills and the meadows as they are drawn: every triangle of them.
    const lay = (pos: ArrayLike<number>, ia: number, ib: number, id: number) => {
      const [a, b, d] = [ia * 3, ib * 3, id * 3]
      const [x0, y0, x1, y1, x2, y2] = [pos[a]!, pos[a + 1]!, pos[b]!, pos[b + 1]!, pos[d]!, pos[d + 1]!]
      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
      if (area < 1e-7) return
      const j1 = Math.min(f.ny - 1, Math.floor((Math.max(y0, y1, y2) - f.oy) / f.c - 0.5 + 1e-6))
      for (let j = Math.max(0, Math.ceil((Math.min(y0, y1, y2) - f.oy) / f.c - 0.5 - 1e-6)); j <= j1; j++) {
        const y = f.oy + (j + 0.5) * f.c
        let [from, to] = [-Infinity, Infinity]
        // Between the three sides.
        for (const [px, py, qx, qy] of [
          [x0, y0, x1, y1],
          [x1, y1, x2, y2],
          [x2, y2, x0, y0],
        ] as const) {
          const e = qy - py
          if (Math.abs(e) < 1e-9) {
            if ((qx - px) * (y - py) < -1e-9) {
              from = Infinity
            }
            continue
          }
          const x = px + ((qx - px) * (y - py)) / e
          if (e > 0) to = Math.min(to, x)
          else from = Math.max(from, x)
        }
        const i1 = Math.min(f.nx - 1, Math.floor((to - f.ox) / f.c - 0.5 + 1e-4))
        for (let i = Math.max(0, Math.ceil((from - f.ox) / f.c - 0.5 - 1e-4)); i <= i1; i++) {
          const x = f.ox + (i + 0.5) * f.c
          const [v, w] = [
            ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / area,
            ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / area,
          ]
          const h = pos[a + 2]! * (1 - v - w) + pos[b + 2]! * v + pos[d + 2]! * w
          const q = i + f.nx * j
          if (h > this.z[q]! && h < this.z[q]! + 1.2) this.z[q] = h
        }
      }
    }
    for (const s of land.sheets)
      for (let t = 0; t < s.index.length; t += 3) lay(s.pos, s.index[t]!, s.index[t + 1]!, s.index[t + 2]!)
    world.root.traverse((o) => {
      const g = 'isMesh' in o && !('isInstancedMesh' in o) && !o.name ? (o as Mesh).geometry : null
      if (!g || !g.getAttribute('aKind') || !g.getAttribute('color') || !g.index) return
      const [pos, nor, index] = [g.getAttribute('position').array, g.getAttribute('normal').array, g.index.array]
      for (let t = 0; t < index.length; t += 3)
        if (nor[index[t]! * 3 + 2]! > 0.7) lay(pos, index[t]!, index[t + 1]!, index[t + 2]!)
    })
    for (const w of [...waters, ...moats]) this.fill(w.loops, w.z)
    // Where the sheet of water is, the ground is under it.
    for (let i = 0; i < n; i++) if (this.wet[i] === this.wet[i]) this.z[i] = Math.min(this.z[i]!, this.wet[i]! - 0.45)
    const f2 = world.top.field
    const cells = (x: number, y: number, r: number, fn: (n: number, x: number, y: number) => void) => {
      for (let j = Math.max(0, Math.floor((y - r - f2.oy) / f2.c)); j < Math.min(f2.ny, (y + r - f2.oy) / f2.c); j++)
        for (let i = Math.max(0, Math.floor((x - r - f2.ox) / f2.c)); i < Math.min(f2.nx, (x + r - f2.ox) / f2.c); i++)
          fn(i + f2.nx * j, f2.px(i), f2.py(j))
    }
    for (const p of land.ponds)
      cells(p.x, p.y, p.r * p.long * 1.3 + 1, (q, x, y) => {
        if (shoreOf(p, x, y) < 0.3 && this.z[q]! < p.z) this.wet[q] = p.z
      })
    for (const s of land.streams)
      for (const [i, [x, y, h]] of s.path.entries())
        cells(x, y, s.half[i]! + 0.3, (q, a, b) => {
          if (Math.hypot(a - x, b - y) < s.half[i]! && Math.abs(this.z[q]! - h) < 1.5)
            this.wet[q] = Math.max(h, this.z[q]! + 0.02)
        })
    // A pond in the country reaches under its banks: only where the ground is really lower is it wet.
    for (let i = 0; i < n; i++) if (this.wet[i] === this.wet[i] && this.z[i]! > this.wet[i]! + 0.02) this.wet[i] = NaN
    this.brink = new Float32Array(n)
    this.wall = new Float32Array(n)
    this.shore = new Float32Array(n)
    this.measure()
    this.features(world.plan.features)
  }
  private fill(loops: Array<Array<P2>>, z: number) {
    const { c, nx, ny } = this
    const { ox, oy } = this.world.top.field
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const l of loops)
      for (const [x, y] of l) {
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
    for (let j = Math.max(0, Math.floor((y0 - oy) / c)); j < Math.min(ny, (y1 - oy) / c); j++) {
      const y = oy + (j + 0.5) * c
      const cross: Array<number> = []
      for (const l of loops)
        for (let k = 0, p = l.length - 1; k < l.length; p = k++)
          if (l[k]![1] > y !== l[p]![1] > y)
            cross.push(((l[p]![0] - l[k]![0]) * (y - l[k]![1])) / (l[p]![1] - l[k]![1]) + l[k]![0])
      cross.sort((a, b) => a - b)
      for (let k = 0; k + 1 < cross.length; k += 2)
        for (
          let i = Math.max(0, Math.ceil((cross[k]! - ox) / c - 0.5));
          i < Math.min(nx, (cross[k + 1]! - ox) / c - 0.5);
          i++
        )
          this.wet[i + nx * j] = Math.max(z, this.wet[i + nx * j] || -Infinity)
    }
  }
  /** Anew after somebody dug a pond. */
  measure() {
    const { nx, ny, z, wet, c } = this
    const n = nx * ny
    const [a, b, w] = [new Uint8Array(n).fill(1), new Uint8Array(n).fill(1), new Uint8Array(n).fill(1)]
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const q = i + nx * j
        if (!(z[q]! > -Infinity)) {
          a[q] = 0
          b[q] = 0
          continue
        }
        if (wet[q] === wet[q]) w[q] = 0
        // Two cells off, so that a steep bank is no cliff.
        for (const d of [2, -2, 2 * nx, -2 * nx]) {
          const h = z[q + d]
          if (h === undefined) continue
          if (h < z[q]! - DROP) a[q] = 0
          else if (h > z[q]! + DROP) b[q] = 0
        }
      }
    for (const [from, to] of [
      [a, this.brink],
      [b, this.wall],
      [w, this.shore],
    ] as Array<[Uint8Array, Float32Array]>) {
      const d = edt(from, nx, ny)
      for (let q = 0; q < n; q++) to[q] = Math.min(60, d[q]! * c)
    }
  }
  private features(list: Array<Feature>) {
    const f = this.world.top.field
    for (const q of list) {
      if (q.up.z < 0.999) continue
      const thread = q.kind === 'threaded hole' || !!q.real?.some((r) => /thread/i.test(JSON.stringify(r)))
      if (q.r && ['through hole', 'blind hole', 'counterbore', 'threaded hole'].includes(q.kind)) {
        if ((q.wide?.r ?? q.r) > 0.35)
          this.spots.push({ kind: 'hole', x: q.at.x, y: q.at.y, z: q.at.z, r: q.wide?.r ?? q.r, deep: q.depth, thread })
      } else if (q.kind === 'boss' && q.r > 0.6)
        this.spots.push({ kind: 'boss', x: q.at.x, y: q.at.y, z: q.at.z, r: q.r, deep: q.depth, thread })
    }
    // Whatever stands alone above what is round it is as good as a boss; and floors with walls round them.
    for (const p of f.plateaus) {
      if (p.area < 12) continue
      const [x, y] = p.spot
      if (p.walled < 0.12 && p.area < 900 && p.inradius > 1.2) {
        let low = 0
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * 6.283
          const h = f.heightAt(x + Math.cos(a) * (p.inradius + 3), y + Math.sin(a) * (p.inradius + 3))
          if (h < p.z - 2) low++
        }
        if (low > 11 && !this.spots.some((s) => s.kind === 'boss' && Math.hypot(s.x - x, s.y - y) < s.r))
          this.spots.push({ kind: 'boss', x, y, z: p.z, r: p.inradius, deep: 3, thread: false })
      }
      if (p.walled > 0.55 && p.area > 60 && p.rise > 1)
        this.spots.push({ kind: 'pocket', x, y, z: p.z, r: p.inradius, deep: p.rise, thread: false })
    }
  }
  private levels: Float32Array | null = null
  /** How much of the part lies lower: 0 at the bottom, 1 on top. */
  rank(z: number) {
    if (!this.levels) {
      const l: Array<number> = []
      for (let i = 0; i < this.z.length; i += 5) if (this.z[i]! > -Infinity) l.push(this.z[i]!)
      this.levels = new Float32Array(l).sort()
    }
    const a = this.levels
    const [lo, hi] = [a[Math.floor(a.length * 0.02)]!, a[Math.floor(a.length * 0.995)]!]
    // A flat part has no heights to speak of.
    if (hi - lo < 1.2) return 0
    return Math.max(0, Math.min(1, (z - lo + 0.2) / (hi - lo)))
  }
  cell(x: number, y: number) {
    return this.world.top.field.at(x, y)
  }
  /** How high it is there. Between two cells on the level, their mean; at a brink, the one it is in. */
  at(x: number, y: number): number {
    const { ox, oy } = this.world.top.field
    const { nx, ny, c, z } = this
    const [u, v] = [(x - ox) / c - 0.5, (y - oy) / c - 0.5]
    const [i, j] = [Math.floor(u), Math.floor(v)]
    if (i < 0 || j < 0 || i >= nx - 1 || j >= ny - 1) return -Infinity
    const n = i + nx * j
    const [a, b] = [u - i, v - j]
    const [p, q, r, s] = [z[n]!, z[n + 1]!, z[n + nx]!, z[n + nx + 1]!]
    const [lo, hi] = [Math.min(p, q, r, s), Math.max(p, q, r, s)]
    if (!(hi - lo < 0.7)) return z[(a < 0.5 ? n : n + 1) + (b < 0.5 ? 0 : nx)]!
    return (p * (1 - a) + q * a) * (1 - b) + (r * (1 - a) + s * a) * b
  }
  /** The water there, or NaN. */
  water(x: number, y: number): number {
    const n = this.cell(x, y)
    return n < 0 ? NaN : this.wet[n]!
  }
  /** Ground or water, whichever is higher. */
  over(x: number, y: number) {
    const [g, w] = [this.at(x, y), this.water(x, y)]
    return !Number.isNaN(w) ? Math.max(g, w) : g
  }
  of(a: Float32Array, x: number, y: number): number {
    const n = this.cell(x, y)
    return n < 0 ? 0 : a[n]!
  }
  /** Rise over run. */
  steep(x: number, y: number, e = 0.5) {
    const g = (a: number, b: number) => (a > -Infinity && b > -Infinity ? a - b : 9)
    return Math.hypot(g(this.at(x + e, y), this.at(x - e, y)), g(this.at(x, y + e), this.at(x, y - e))) / (2 * e)
  }
  biome(x: number, y: number): Biome {
    const b = this.world.top.biomes
    return b.zones.length ? b.at(x, y, this.at(x, y)) : 'downtown'
  }
}

/** Trees, bushes and stones make room, and come back when what stood there is gone. */
export class Nature {
  private cells = new Map<number, Array<number>>()
  private things: Array<{
    x: number
    y: number
    z: number
    r: number
    h: number
    wide?: number
    tree: number
    at: Array<[InstancedMesh, number]>
    held: number
    was: Array<Float32Array>
  }> = []
  /** Who wants to know what went, for a puff of leaves. */
  onGone?: (x: number, y: number, z: number, r: number) => void
  readonly world: World
  constructor(world: World) {
    this.world = world
    world.forest.feet.forEach((t, i) =>
      this.add({
        x: t.x,
        y: t.y,
        z: t.z,
        r: Math.min(0.5, t.r * 0.35),
        h: t.h,
        wide: t.r,
        tree: i,
        at: [],
        held: 0,
        was: [],
      }),
    )
    const by = new Map<string, number>()
    world.root.traverse((o) => {
      const m = o as InstancedMesh
      const base =
        m.isInstancedMesh &&
        /^[a-z]+[0-3]$/.test(m.name) &&
        !m.name.startsWith('pool') &&
        m.geometry.getAttribute('aBase')
      if (!base) return
      for (let i = 0; i < m.count; i++) {
        const key = `${base.getX(i).toFixed(2)},${base.getY(i).toFixed(2)},${base.getZ(i).toFixed(1)}`
        const a = m.instanceMatrix.array
        const o = i * 16
        const r = Math.min(
          1.5,
          Math.hypot(a[o]!, a[o + 1]!) / 2 + Math.hypot(a[o + 12]! - base.getX(i), a[o + 13]! - base.getY(i)),
        )
        let n = by.get(key)
        if (n === undefined)
          by.set(
            key,
            (n = this.add({
              x: base.getX(i),
              y: base.getY(i),
              z: base.getZ(i),
              r,
              h: Math.abs(a[o + 10]!),
              tree: -1,
              at: [],
              held: 0,
              was: [],
            })),
          )
        const t = this.things[n]!
        t.r = Math.max(t.r, r)
        t.at.push([m, i])
      }
    })
  }
  private key = (x: number, y: number) => Math.floor(x / 4) * 4096 + Math.floor(y / 4)
  private add(t: (typeof this.things)[number]) {
    const n = this.things.push(t) - 1
    const k = this.key(t.x, t.y)
    const l = this.cells.get(k)
    if (l) l.push(n)
    else this.cells.set(k, [n])
    return n
  }
  /** Everything with its foot within `far` of a place. */
  near(x: number, y: number, far: number) {
    const out: Array<number> = []
    for (let i = Math.floor((x - far) / 4); i <= Math.floor((x + far) / 4); i++)
      for (let j = Math.floor((y - far) / 4); j <= Math.floor((y + far) / 4); j++)
        for (const n of this.cells.get(i * 4096 + j) ?? [])
          if (Math.hypot(this.things[n]!.x - x, this.things[n]!.y - y) < far) out.push(n)
    return out
  }
  trees(x: number, y: number, far: number, z: number) {
    let n = 0
    for (const i of this.near(x, y, far)) {
      const t = this.things[i]!
      if (t.tree >= 0 && !t.held && Math.abs(t.z - z) < 5) n++
    }
    return n
  }
  get(n: number) {
    return must(this.things[n], 'thing')
  }
  /** Is this place in a trunk or among the leaves? */
  leafy(x: number, y: number, z: number) {
    for (const n of this.near(x, y, 5)) {
      const t = this.things[n]!
      if (t.tree < 0 || t.held || z < t.z - 0.5 || z > t.z + t.h) continue
      const d = Math.hypot(t.x - x, t.y - y)
      if (d < (z > t.z + t.h * 0.35 ? 0.72 : 0.16) * (t.wide ?? 1)) return true
    }
    return false
  }
  gone(n: number) {
    return this.things[n]!.held > 0
  }
  /** One more, or one less, that stands on it. Says whether anything changed. */
  hold(n: number, by: 1 | -1, quiet = false) {
    const t = this.things[n]!
    const was = t.held > 0
    t.held += by
    if (t.held > 0 === was) return false
    if (t.tree >= 0) this.world.forest.fell(t.tree, !was)
    for (const [k, [m, i]] of t.at.entries()) {
      const a = m.instanceMatrix.array as Float32Array
      if (!was) {
        t.was[k] = a.slice(i * 16, i * 16 + 16)
        for (const e of [0, 1, 2, 4, 5, 6, 8, 9, 10]) a[i * 16 + e] = 0
      } else a.set(t.was[k]!, i * 16)
      m.instanceMatrix.needsUpdate = true
    }
    if (!was && !quiet) this.onGone?.(t.x, t.y, t.z, Math.max(t.r, t.h * 0.3))
    return true
  }
}
