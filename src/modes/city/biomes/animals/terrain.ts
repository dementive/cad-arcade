import { entriesOf, must } from '../../../../core/must'
import type { Level } from '../../plan/build'
import { edt, type Rng } from '../../streets/grid'
import { LEAFY } from '../../render/kit'
import { type Pond, shoreOf } from '../../ground/land'
import type { Steps } from '../../plan/pace'

/*
 * The ground as an animal sees it: where it can stand, where it is wet, what is in the way and what one can sit on.
 * Looked at once, before the city's shapes are put away.
 */

const NOWHERE = 0
export const [COUNTRY, TOWN, WATER, FULL, SHALLOW, LAWN, ROAD] = [1, 2, 3, 4, 5, 6, 7]
/** The nursery's names for what grows, in its order: `NAMES` of trees/kinds. While there are none, all trunks are alike. */
const NAMES: ReadonlyArray<string> = []
/** How thick a trunk is and how far up it is bare, for one of height. Nobody climbs what is not in here. Bamboo is climbed from outside, all of it at once. */
const STEMS: Record<string, [number, number]> = {
  oak: [0.03, 0.22],
  maple: [0.027, 0.25],
  birch: [0.015, 0.34],
  beech: [0.03, 0.26],
  linden: [0.025, 0.28],
  street: [0.02, 0.42],
  plane: [0.03, 0.32],
  ginkgo: [0.02, 0.36],
  giant: [0.056, 0.38],
  redwood: [0.029, 0.36],
  spruce: [0.018, 0.3],
  larch: [0.018, 0.34],
  arolla: [0.028, 0.3],
  scots: [0.025, 0.42],
  parasol: [0.027, 0.42],
  palm: [0.031, 0.66],
  sabal: [0.03, 0.6],
  kapok: [0.03, 0.42],
  baobab: [0.1, 0.4],
  bamboo: [0.13, 0.42],
  snag: [0.03, 0.4],
  burnt: [0.045, 0.4],
}
/** Somewhere to sit: the top of a tree. `r`: how wide its crown is. */
export interface Perch {
  x: number
  y: number
  z: number
  r: number
  /** The foot of the crown. */ low: number
  taken?: boolean
}

/** The stem of a tree that stands upright: its foot, how thick it is and how far up there are no branches. */
export interface Trunk {
  x: number
  y: number
  z: number
  r: number
  top: number
  taken?: boolean
}

export class Terrain {
  /** What there is at every cell of the field. */
  readonly sort: Uint8Array
  /** How high the water is, where there is some. */
  readonly wet = new Map<number, number>()
  readonly perches: Array<Perch> = []
  readonly trunks: Array<Trunk> = []
  /** How high the paving is, or a lawn. */
  readonly deck: Float32Array
  readonly l: Level
  constructor(l: Level) {
    this.l = l
    this.sort = new Uint8Array(l.field.nx * l.field.ny)
    this.deck = new Float32Array(this.sort.length).fill(-Infinity)
  }

  /** Ground or water, whichever is higher. */
  z = (x: number, y: number) => {
    const { l } = this
    const n = l.field.at(x, y)
    if (n < 0) {
      return NaN
    }
    const [z, d] = [l.land.at(x, y), this.deck[n]!]
    const wet = this.wet.get(n)
    return wet !== undefined ? (z > wet ? z : wet) : z >= d ? z : d > -9e9 ? d : l.field.height[n]!
  }
  /** What one stands on in there, and never deeper in than that. */
  bed = (x: number, y: number, deep: number) => {
    const n = this.l.field.at(x, y)
    const wet = this.wet.get(n)
    const z = this.l.land.at(x, y)
    return wet === undefined || Number.isNaN(z) ? this.z(x, y) : Math.max(z, wet - deep)
  }
  is = (x: number, y: number) => {
    const n = this.l.field.at(x, y)
    return n < 0 ? NOWHERE : this.sort[n]!
  }
}

export function* survey(l: Level): Steps<Terrain> {
  const t = new Terrain(l)
  const { field: f, land } = l
  const { sort } = t
  for (let n = 0; n < sort.length; n++) {
    sort[n] = !Number.isNaN(land.top[n]) ? COUNTRY : l.served.has(f.comp[n]! - 1) ? TOWN : NOWHERE
  }
  yield
  // What is laid on top of it: paving, or grass.
  const { pos, nor, col } = l.plates
  for (let o = 0; o < pos.length; o += 9) {
    if (o % 90000 === 0) {
      yield
    }
    if (nor[o + 2]! < 0.5) {
      continue
    }
    const y = [pos[o + 1]!, pos[o + 4]!, pos[o + 7]!]
    const z = (pos[o + 2]! + pos[o + 5]! + pos[o + 8]!) / 3
    const green = col[o + 1]! > col[o]! * 1.08 && col[o + 1]! > col[o + 2]! * 1.3
    // Asphalt is for cars.
    const road = Math.max(col[o]!, col[o + 1]!, col[o + 2]!) < 0.13 && Math.abs(col[o]! - col[o + 2]!) < 0.03
    for (let j = Math.max(0, Math.ceil((Math.min(...y) - f.oy) / f.c - 0.5)); j < f.ny; j++) {
      const v = f.py(j)
      if (v > Math.max(...y)) {
        break
      }
      // From where to where this row of cells is inside it.
      let [a, b] = [Infinity, -Infinity]
      for (let e = 0; e < 3; e++) {
        const [p, q] = [e, (e + 1) % 3]
        if (y[p]! <= v === y[q]! <= v) {
          continue
        }
        const x = pos[o + p * 3]! + ((pos[o + q * 3]! - pos[o + p * 3]!) * (v - y[p]!)) / (y[q]! - y[p]!)
        a = Math.min(a, x)
        b = Math.max(b, x)
      }
      for (let i = Math.max(0, Math.ceil((a - f.ox) / f.c - 0.5)); i < f.nx && f.px(i) <= b; i++) {
        const n = i + f.nx * j
        if (z <= t.deck[n]! || Math.abs(z - f.height[n]!) > 1.2) {
          continue
        }
        t.deck[n] = z
        if (sort[n] !== NOWHERE && !(land.top[n]! > z)) {
          sort[n] = road ? ROAD : green ? LAWN : TOWN
        }
      }
    }
  }
  yield
  const pond = (p: Pond) => {
    const r = p.r * p.long * 1.3 + 0.5
    for (let y = p.y - r; y <= p.y + r; y += f.c) {
      for (let x = p.x - r; x <= p.x + r; x += f.c) {
        const n = f.at(x, y)
        if (n >= 0 && (sort[n] ?? 0) !== 0 && shoreOf(p, f.px(n % f.nx), f.py(Math.floor(n / f.nx))) < 0) {
          sort[n] = WATER
          t.wet.set(n, p.z)
        }
      }
    }
  }
  for (const w of l.waters) {
    for (const n of w.cells) {
      sort[n] = WATER
      t.wet.set(n, w.z)
    }
  }
  for (const p of land.ponds) {
    pond(p)
  }
  // A few steps in it is only up to the knees.
  for (const n of t.wet.keys()) {
    if (!Number.isNaN(land.top[n])) {
      for (const m of [n - 1, n + 1, n - f.nx, n + f.nx, n - 2, n + 2, n - 2 * f.nx, n + 2 * f.nx]) {
        if (sort[m] === COUNTRY || sort[m] === LAWN) {
          sort[n] = SHALLOW
          break
        }
      }
    }
  }
  // Nobody grazes in lava, nor in a hot spring.
  for (const q of [...land.lava, ...land.geysers.map((g) => ({ ...g, r: 2.2 }))]) {
    for (let y = -q.r; y <= q.r; y += f.c) {
      for (let x = -q.r; x <= q.r; x += f.c) {
        const n = f.at(q.x + x, q.y + y)
        if (n >= 0 && Math.hypot(x, y) <= q.r) {
          sort[n] = FULL
        }
      }
    }
  }
  for (const s of land.streams) {
    s.path.forEach(([x, y], i) => {
      const r = (s.half[i] ?? 0.2) + 0.12
      for (let v = -r; v <= r; v += f.c) {
        for (let u = -r; u <= r; u += f.c) {
          const n = f.at(x + u, y + v)
          if (n >= 0 && !t.wet.has(n)) {
            sort[n] = FULL
          }
        }
      }
    })
  }
  yield
  // Traffic, and a hand's width beside it.
  for (const lane of l.map.lanes) {
    const { pts } = lane.path
    const r = lane.width / 2 + 0.06
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1]!, pts[i]!]
      const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (f.c * 0.8)))
      for (let j = 0; j <= k; j++) {
        for (let v = -r; v <= r; v += f.c * 0.8) {
          for (let u = -r; u <= r; u += f.c * 0.8) {
            const n = f.at(a[0] + ((b[0] - a[0]) * j) / k + u, a[1] + ((b[1] - a[1]) * j) / k + v)
            if (n >= 0 && (sort[n] === TOWN || sort[n] === COUNTRY || sort[n] === LAWN)) {
              sort[n] = ROAD
            }
          }
        }
      }
    }
  }
  // Aircraft, race cars and trains: nobody sits on the tracks.
  const strip = (pts: ReadonlyArray<ReadonlyArray<number>>, half: number, z: number) => {
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1]!, pts[i]!]
      const k = Math.ceil(Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!) / f.c)
      for (let j = 0; j <= k; j++) {
        for (let v = -half; v <= half; v += f.c) {
          for (let u = -half; u <= half; u += f.c) {
            const n = f.at(
              a[0]! + ((b[0]! - a[0]!) * j) / (k !== 0 ? k : 1) + u,
              a[1]! + ((b[1]! - a[1]!) * j) / (k !== 0 ? k : 1) + v,
            )
            if (n >= 0 && (sort[n] ?? 0) !== 0 && Math.abs(f.height[n]! - z) < 1.2) {
              sort[n] = FULL
            }
          }
        }
      }
    }
  }
  if (l.runway) {
    const { a, b, z } = l.runway
    const [c, s] = [
      (b[0] - a[0]) / Math.hypot(b[0] - a[0], b[1] - a[1]),
      (b[1] - a[1]) / Math.hypot(b[0] - a[0], b[1] - a[1]),
    ]
    strip(
      [
        [a[0] - c * 5, a[1] - s * 5],
        [b[0] + c * 5, b[1] + s * 5],
      ],
      5.2,
      z,
    )
  }
  if (l.circuit) {
    strip([...l.circuit.path, l.circuit.path[0]!], 0.8, l.circuit.z)
  }
  if (l.rail) {
    strip([...l.rail, l.rail[0]!], 0.7, l.railZ)
  }
  if (l.dock) {
    strip(
      [
        [l.dock.x - 1, l.dock.y],
        [l.dock.x + 1, l.dock.y],
      ],
      5,
      l.dock.z,
    )
  }
  yield
  const crowns: Array<Perch> = []
  for (const [name, { m }] of entriesOf(l.kit.bins)) {
    if (['tuft', 'bloom', 'pool'].includes(name)) {
      continue
    }
    const leafy = LEAFY.has(name)
    for (let o = 0; o < m.length; o += 16) {
      if (o % 32000 === 0) {
        yield
      }
      const [x, y, low, h] = [m[o + 12]!, m[o + 13]!, m[o + 14]!, m[o + 10]!]
      const n = f.at(x, y)
      if (n < 0 || (sort[n] ?? 0) === 0) {
        continue
      }
      const wide = Math.hypot(m[o]!, m[o + 1]!)
      if (leafy && h > 0.3 && wide > 0.3) {
        crowns.push({ x, y, z: low + h * 0.93, r: wide / 2, low })
      }
      // They walk through grass and flowers, and under a tree: only its trunk is in the way.
      const trunk = name !== 'plant' ? 1 : h < 0.45 ? 0 : h > 0.9 ? 0.2 : 0.7
      if (trunk === 0) {
        continue
      }
      const z = t.z(x, y)
      // What hangs over their heads is no matter, nor a leaf by the wayside, nor paving.
      if (Number.isNaN(z) || low > z + (leafy ? 0.2 : 0.75) || low + h < z + 0.05 || (h < 0.06 && low < z + 0.12)) {
        continue
      }
      const [ax, ay, bx, by] = [m[o]! * trunk, m[o + 1]! * trunk, m[o + 4]! * trunk, m[o + 5]! * trunk]
      const [w, d] = [
        Math.max(1, Math.ceil((wide * trunk) / f.c) + 1),
        Math.max(1, Math.ceil(Math.hypot(bx, by) / f.c) + 1),
      ]
      for (let i = 0; i <= w; i++) {
        for (let j = 0; j <= d; j++) {
          const q = f.at(x + ax * (i / w - 0.5) + bx * (j / d - 0.5), y + ay * (i / w - 0.5) + by * (j / d - 0.5))
          if (q >= 0) {
            sort[q] = FULL
          }
        }
      }
    }
  }
  yield
  // Stems to climb, or to stand behind: a tree of the nursery by its height, one put together from pieces by its longest piece.
  for (const [name, { m, s }] of entriesOf(l.kit.bins)) {
    const whole = name === 'plant'
    if (!whole && name !== 'cyl' && name !== 'bole') {
      continue
    }
    for (let o = 0; o < m.length; o += 16) {
      const [h, wide] = [m[o + 10]!, Math.hypot(m[o]!, m[o + 1]!)]
      if (whole ? h < 1.8 : h < 0.7 || wide > 1.3 || h < wide * 2.5 || Math.hypot(m[o + 8]!, m[o + 9]!) > h * 0.12) {
        continue
      }
      const [x, y, low] = [m[o + 12]!, m[o + 13]!, m[o + 14]!]
      const z = t.z(x, y)
      const stem = !whole ? null : NAMES.length !== 0 ? STEMS[NAMES[s[o / 4]!]!] : [0.03, 0.36]
      if (whole && !stem) {
        continue
      }
      if (
        Number.isNaN(z) ||
        Math.abs(low - z) > 0.6 ||
        (!whole && !crowns.some((c) => Math.hypot(c.x - x, c.y - y) < 0.5 && c.z > low + h * 0.8))
      ) {
        continue
      }
      t.trunks.push({ x, y, z, r: stem ? h * stem[0]! : wide * 0.46, top: low + h * (stem ? stem[1]! : 0.9) })
    }
  }
  yield
  // One can sit on the top of a tree that stands free, not on what hangs down a wall.
  const at = new Map<number, Perch>()
  for (const c of crowns) {
    const d = c.r + 0.4
    if (
      (
        [
          [d, 0],
          [-d, 0],
          [0, d],
          [0, -d],
        ] as const
      ).some(([u, v]) => f.heightAt(c.x + u, c.y + v) > c.low + 0.1) ||
      c.low > t.z(c.x, c.y) + 6
    ) {
      continue
    }
    const k = Math.round(c.x * 3) * 100003 + Math.round(c.y * 3)
    const was = at.get(k)
    if (!was || was.z < c.z) {
      at.set(k, c)
    }
  }
  t.perches.push(...at.values())
  return t
}

/** A piece of ground a group has to itself: where its members may go, and how much room there is round every place in it. */
export class Yard {
  private readonly room: Float32Array
  private readonly w: number
  private readonly h: number
  private readonly ox: number
  private readonly oy: number
  private readonly c: number
  /** The places one can stand on, all of which can be reached from the middle. */
  readonly spots: Array<number> = []
  readonly area: number
  /** How far the roomiest of them is from everything: a verge is long and has none. */
  readonly wide: number
  /** The same piece of ground once more, after something has been put on it. */
  readonly again: () => Yard
  readonly t: Terrain
  readonly x: number
  readonly y: number
  readonly body: number
  wades: number
  constructor(
    t: Terrain,
    x: number,
    y: number,
    r: number,
    body: number,
    on: (sort: number) => boolean,
    steep = 0.5,
    /** How far in the water it goes, 0 for not at all. */ wades = 0,
  ) {
    this.t = t
    this.x = x
    this.y = y
    this.body = body
    this.wades = wades
    this.again = () => new Yard(t, x, y, r, body, on, steep, wades)
    const { field: f, land } = t.l
    this.c = f.c
    const half = Math.ceil(r / f.c)
    this.w = this.h = half * 2 + 3
    const [i0, j0] = [Math.floor((x - f.ox) / f.c) - half - 1, Math.floor((y - f.oy) / f.c) - half - 1]
    this.ox = f.ox + i0 * f.c
    this.oy = f.oy + j0 * f.c
    const { w, h } = this
    const free = new Uint8Array(w * h)
    // Water at the foot of a wall is not next to what is on top of it.
    const level = (n: number) => t.wet.get(n) ?? (!Number.isNaN(land.top[n]) ? land.top[n]! : f.height[n]!)
    for (let j = 1; j < h - 1; j++) {
      for (let i = 1; i < w - 1; i++) {
        const [u, v] = [i0 + i, j0 + j]
        if (u < 1 || v < 1 || u >= f.nx - 1 || v >= f.ny - 1 || Math.hypot(i - half - 1, j - half - 1) > half) {
          continue
        }
        const n = u + f.nx * v
        const s = t.sort[n]!
        if (!on(s)) {
          continue
        }
        if (s === COUNTRY) {
          const slope =
            Math.hypot(land.top[n + 1]! - land.top[n - 1]!, land.top[n + f.nx]! - land.top[n - f.nx]!) / (2 * f.c)
          if (!(slope < steep)) {
            continue
          }
        } else if ((s === TOWN || s === LAWN || s === ROAD) && Math.abs(f.height[n]! - f.heightAt(x, y)) > 0.05) {
          continue
        } else if (
          t.wet.has(n) &&
          [n - 1, n + 1, n - f.nx, n + f.nx].some((m) => Math.abs(level(m) - level(n)) > 1.5)
        ) {
          continue
        }
        free[i + w * j] = 1
      }
    }
    this.room = edt(free, w, h)
    for (let n = 0; n < this.room.length; n++) {
      this.room[n]! *= f.c
    }
    // What hangs together with the middle, or with the roomiest place near it.
    let first = -1
    for (let n = 0; n < this.room.length; n++) {
      if (this.room[n]! >= body) {
        const d = Math.hypot((n % w) - half - 1, Math.floor(n / w) - half - 1)
        if (
          first < 0 ||
          d - this.room[n]! < Math.hypot((first % w) - half - 1, Math.floor(first / w) - half - 1) - this.room[first]!
        ) {
          first = n
        }
      }
    }
    const seen = new Uint8Array(w * h)
    const next = first < 0 ? [] : [first]
    if (first >= 0) {
      seen[first] = 1
    }
    while (next.length !== 0) {
      const n = must(next.pop())
      this.spots.push(n)
      for (const m of [n - 1, n + 1, n - w, n + w]) {
        if ((seen[m] ?? 0) === 0 && this.room[m]! >= body) {
          seen[m] = 1
          next.push(m)
        }
      }
    }
    this.area = this.spots.length * f.c * f.c
    this.wide = this.spots.reduce((m, n) => Math.max(m, this.room[n]!), 0)
  }
  px = (n: number) => this.ox + ((n % this.w) + 0.5) * this.c
  py = (n: number) => this.oy + (Math.floor(n / this.w) + 0.5) * this.c
  /** How far it is from here to the nearest thing in the way. */
  clear = (x: number, y: number) => {
    const [i, j] = [Math.floor((x - this.ox) / this.c), Math.floor((y - this.oy) / this.c)]
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? 0 : this.room[i + this.w * j]!
  }
  z = (x: number, y: number) => (this.wades !== 0 ? this.t.bed(x, y, this.wades) : this.t.z(x, y))
  /** Some place, or some place no farther than `far` from another. */
  spot(rng: Rng, near?: { x: number; y: number }, far = 0, least = 0): [number, number] | null {
    for (let k = 0; k < (near ? 24 : 1) && this.spots.length !== 0; k++) {
      let x: number
      let y: number
      if (near && far < 3) {
        const [a, d] = [rng.range(0, 6.283), rng.range(least, far)]
        ;[x, y] = [near.x + Math.cos(a) * d, near.y + Math.sin(a) * d]
        if (!this.on(x, y)) {
          continue
        }
      } else {
        const n = rng.pick(this.spots)
        ;[x, y] = [this.px(n) + rng.range(-0.1, 0.1), this.py(n) + rng.range(-0.1, 0.1)]
        if (near) {
          const d = Math.hypot(x - near.x, y - near.y)
          if (d > far || d < least) {
            continue
          }
        }
      }
      return [x, y]
    }
    return null
  }
  private set?: Set<number>
  /** Is this one of the places? */
  on(x: number, y: number) {
    this.set ??= new Set(this.spots)
    const [i, j] = [Math.floor((x - this.ox) / this.c), Math.floor((y - this.oy) / this.c)]
    return i >= 0 && i < this.w && this.set.has(i + this.w * j)
  }
}
