/* The map of countries over a part: which country has how much of every place, kept as a grid of cells. */
import type { Field } from '../streets/grid'
import type { Steps } from '../plan/pace'
import type { Biome, BiomeMap, Zone } from './biome'
import { smooth } from './relief'

/** The eight ways to the neighbors of a cell. */
export const WAYS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const

const bell = (v: number, at: number, wide: number) => Math.exp(-(((v - at) / wide) ** 2))
export const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}
export const noise = (x: number, y: number) => {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  const [a, b] = [x - i, y - j]
  const [u, v] = [a * a * (3 - 2 * a), b * b * (3 - 2 * b)]
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v
}

/** Field cells to one cell of the map, each way: the map thinks in units of ground. */
export const STEP = 4
/** Smallest share of the ground that can be a country of its own. */
export const LEAST = 0.12
/** Half as wide as ground has to be to stand in it and see nothing else. */
export const NARROW = 4
/** Up to here a difference in height is something to walk over. */
export const EASY = 0.95

/** How warm each biome is. Over open ground neighbors differ by two at most, and hot never touches cold, not even over a wall; null goes anywhere. */
export const HEAT: Record<Biome, number | null> = {
  desert: 2,
  savanna: 1,
  jungle: 2,
  swamp: 1,
  coast: 1,
  blossom: 0,
  downtown: 0,
  autumn: -1,
  alps: -2,
  tundra: -2,
  volcano: 2,
  swarf: null,
  glow: null,
  redwood: -1,
  rice: 1,
  highland: -1,
}
/** Pieces smaller than this go to their neighbor: shares of all ground, for what lies open and for what walls close in. */
const SCRAP = [0.022, 0.055]
const HOT = (b: Biome) => (HEAT[b] ?? 0) > 1
const COLD = (b: Biome) => (HEAT[b] ?? 0) < -1
/** Came later. A part is given to the others first, as it always was; these then take the places that ask for them, and everything round those stays what it is. */
export const LATE: ReadonlyArray<Biome> = ['redwood', 'rice', 'highland']

/** What decides about a place. Means over a country once there are countries. */
export interface Climate {
  /** -1 cold to 1 hot, and 0 dry to 1 wet. */
  warm: number
  wet: number
  /** Above the main floor, or below it, as a share of the part's height. */
  up: number
  /** How much of the sky the walls take away. */
  shut: number
  /** Shares of its ground: steps and slopes, big bores, small drains, slots and threads, shallow pockets. */
  steps: number
  pits: number
  drains: number
  slots: number
  shallow: number
  /** On the main floor, and how near its middle. */
  main: number
  mid: number
}
export const KEYS = ['warm', 'wet', 'up', 'shut', 'steps', 'pits', 'drains', 'slots', 'shallow', 'main', 'mid'] as const

export interface Country extends Zone {
  climate: Climate
  share: number
  /** The biomes it touches, over open ground or over a wall. */ next: Array<{
    zone: number
    open: number
    wall: number
  }>
}

/** How much each biome wants a place. About 1 is a perfect match. */
export const WANTS: Record<Biome, (c: Climate, share: number) => number> = {
  downtown: (c) => 0.55 * c.main * bell(c.warm, 0, 0.6) + 0.55 * c.mid,
  alps: (c) =>
    1.25 * smooth(0.1, 0.42, c.up) * smooth(0.55, -0.25, c.warm) +
    0.95 * bell(c.warm, -0.95, 0.45) * (1 - 0.8 * c.shut),
  desert: (c) =>
    1.15 * smooth(0.12, 0.55, c.warm) * smooth(0.68, 0.36, c.wet) * (1 - 0.7 * c.shut) * (1 - 0.4 * c.steps),
  savanna: (c) =>
    0.88 * smooth(0, 0.38, c.warm) * (1 - 0.35 * smooth(0.6, 1, c.warm)) * bell(c.wet, 0.42, 0.34) * (1 - 0.5 * c.shut),
  jungle: (c) =>
    1.1 * smooth(-0.05, 0.4, c.warm) * smooth(0.36, 0.7, c.wet) * (0.62 + 0.38 * smooth(0.25, 0.7, c.shut)),
  swamp: (c) =>
    1.32 *
    (1 - 0.6 * smooth(0.15, 0.5, c.slots)) *
    (0.14 + 0.62 * smooth(-0.03, -0.3, c.up) + 0.3 * smooth(0.3, 0.7, c.shut) + 0.6 * c.drains) *
    smooth(0.35, 0.65, c.wet) *
    smooth(-0.45, 0.05, c.warm),
  coast: (c) => (0.55 + 0.6 * c.shallow) * bell(c.warm, 0.3, 0.6) * smooth(0.22, 0.5, c.wet),
  blossom: (c) =>
    (0.42 + 0.75 * c.steps) * bell(c.warm, 0, 0.55) * bell(c.wet, 0.5, 0.4) * (1 - 0.8 * smooth(0.1, 0.45, c.slots)),
  autumn: (c) =>
    0.8 * bell(c.warm, -0.48, 0.42) * (0.72 + 0.28 * smooth(0.1, 0.5, c.shut)) * (1 - smooth(0.2, 0.5, c.up)),
  tundra: (c) => 0.86 * smooth(-0.2, -0.68, c.warm) * (1 - 0.55 * c.shut) * (1 - 0.35 * smooth(0.15, 0.45, c.up)),
  // Trees as high as towers want walls round them; shade and damp.
  redwood: (c) =>
    1.35 *
    bell(c.warm, -0.45, 0.62) *
    smooth(0.2, 0.52, c.shut) *
    smooth(0.36, 0.6, c.wet) *
    (1 - 0.5 * smooth(0.12, 0.45, c.up)) *
    (1 - 0.6 * smooth(0.3, 0.9, c.steps)),
  // Whatever is round, tipped or in steps, where it is warm: level fields come of it all by themselves.
  rice: (c) =>
    1.6 *
    smooth(-0.2, 0.25, c.warm) *
    smooth(0.1, 0.55, c.steps) *
    smooth(0.08, 0.38, c.wet) *
    (1 - 0.4 * smooth(0.6, 1, c.shut)) *
    (1 - 0.7 * c.shallow) *
    (1 - 0.8 * smooth(0.2, 0.45, c.pits)),
  // Bare, windy and damp. A little snow is no reason to move.
  highland: (c) =>
    (0.95 + 0.3 * smooth(0.1, 0.6, c.steps) + 0.4 * smooth(0.02, 0.2, c.up)) *
    bell(c.warm, -0.55, 0.42) *
    smooth(0.26, 0.46, c.wet) *
    (1 - 0.8 * smooth(0.2, 0.6, c.shut)) *
    (1 - 0.6 * smooth(0.3, 0.6, c.up)),
  volcano: (c, share) => 1.25 * smooth(0.12, 0.6, c.pits) * smooth(0.42, 0.24, share) * (1 - 0.5 * c.mid),
  swarf: (c, share) => 1.75 * smooth(0.06, 0.34, c.slots) * smooth(0.5, 0.32, share) * (1 - 0.2 * c.mid),
  glow: (c) => 0.95 * smooth(0.86, 1, c.shut) * smooth(-0.12, -0.4, c.up),
}

/** The world of a part: `BiomeMap`, and what the ground needs to know besides. */
export class World implements BiomeMap {
  zones: Array<Country> = []
  /** Cells each way, and by the cell: height of the ground (NaN: none), and whose it is. */
  readonly w: number
  readonly h: number
  readonly z: Float32Array
  readonly zone: Uint8Array
  /** How much every country has of a cell, country after country: 1 and nothing else, but for a band along the borders. */
  share = new Float32Array(0)
  /** Distance over open ground to the nearest neighbor, and to the nearest wall or edge, in units. */
  readonly border: Float32Array
  readonly room: Float32Array
  readonly c: number
  /** What is below the part and inside it. */
  cave = -1
  /** Which cells slope, and which belong to a block of the town (1) or of the country (2). */
  readonly slope: Uint8Array
  readonly paved: Uint8Array
  /** Makes another country the town, and asks all others again what they want to be. */
  crown: (id: number) => void = () => {}
  readonly f: Field
  constructor(f: Field) {
    this.f = f
    this.c = f.c * STEP
    this.w = Math.ceil(f.nx / STEP)
    this.h = Math.ceil(f.ny / STEP)
    const n = this.w * this.h
    this.z = new Float32Array(n).fill(NaN)
    this.zone = new Uint8Array(n)
    this.border = new Float32Array(n).fill(99)
    this.room = new Float32Array(n)
    this.slope = new Uint8Array(n)
    this.paved = new Uint8Array(n)
  }
  /** Whether one can walk from one cell to the next. */
  open = (a: number, b: number) =>
    Math.abs(this.z[a]! - this.z[b]!) < ((this.slope[a] ?? 0) !== 0 && (this.slope[b] ?? 0) !== 0 ? 2.6 : EASY)
  /** Below the ground here: the underside of the part, or a hollow in it. */
  under = (x: number, y: number, z: number) => this.cave >= 0 && z < this.f.heightAt(x, y) - 2.2

  /** How much every country has of a place. Read it before the next question: it is always the same list. */
  shares(x: number, y: number, z: number, cave = true): Float32Array {
    const { f, w, h, c, zones, share, own } = this
    own.fill(0)
    if (cave && this.under(x, y, z)) {
      own[this.cave] = 1
      return own
    }
    const near = this.cell(x, y)
    const k = zones.length
    const u = (x - f.ox) / c - 0.5
    const v = (y - f.oy) / c - 0.5
    const i = Math.floor(u)
    const j = Math.floor(v)
    let all = 0
    for (let q = 0; q < 4; q++) {
      const p = i + (q & 1)
      const r = j + (q >> 1)
      if (p < 0 || r < 0 || p >= w || r >= h) {
        continue
      }
      const n = p + w * r
      // Only ground on the same level: the floor knows nothing of the deck above it.
      if (!(Math.abs(this.z[n]! - z) < 2.2)) {
        continue
      }
      const s = ((q & 1) !== 0 ? u - i : 1 - u + i) * (q >> 1 !== 0 ? v - j : 1 - v + j)
      for (let b = 0; b < k; b++) {
        own[b]! += share[n * k + b]! * s
      }
      all += s
    }
    if (all > 0.1) {
      for (let b = 0; b < k; b++) {
        own[b]! /= all
      }
      return own
    }
    own.fill(0)
    // At the foot or the brink of a wall: the nearest ground on this level, or else simply the nearest.
    let [best, d] = [near, 99]
    const [ni, nj] = [near % w, Math.floor(near / w)]
    for (let b = -2; b <= 2; b++) {
      for (let a = -2; a <= 2; a++) {
        const n = near + a + w * b
        if (
          ni + a < 0 ||
          ni + a >= w ||
          nj + b < 0 ||
          nj + b >= h ||
          !(Math.abs(this.z[n]! - z) < 2.2) ||
          a * a + b * b >= d
        ) {
          continue
        }
        best = n
        d = a * a + b * b
      }
    }
    own[this.zone[best]!] = 1
    return own
  }
  private readonly own = new Float32Array(16)
  /** The two that have most of a place, and the share of the second. */
  blend(x: number, y: number, z: number): [number, number, number] {
    const s = this.shares(x, y, z)
    let a = 0
    let b = -1
    for (let k = 1; k < this.zones.length; k++) {
      if (s[k]! > s[a]!) {
        b = a
        a = k
      } else if (b < 0 || s[k]! > s[b]!) {
        b = k
      }
    }
    return b < 0 || (s[b] ?? 0) === 0 ? [a, a, 0] : [a, b, s[b]! / (s[a]! + s[b]!)]
  }
  /**
   * What the planner made of it: the town ends at a street, and across the street something else begins. `who` says whose block a cell of the field is in,
   * and whether that is a block of the town; null for streets, which go with the nearest block. A border goes round `sites`, never across.
   */
  *settle(
    z: number,
    box: { x0: number; y0: number; x1: number; y1: number },
    who: (n: number) => { id: number; town: boolean } | null,
    sites: Array<{ x: number; y: number; r: number }> = [],
  ): Steps {
    const { f, w, h, zones, zone, share, paved } = this
    const k = zones.length
    if (k < 2) {
      return
    }
    const say = new Int16Array(w * h).fill(-1)
    const queue: Array<number> = []
    const far = new Uint8Array(w * h)
    for (let j = Math.floor(box.y0 / STEP); j <= Math.min(h - 1, Math.floor(box.y1 / STEP)); j++) {
      for (let i = Math.floor(box.x0 / STEP); i <= Math.min(w - 1, Math.floor(box.x1 / STEP)); i++) {
        const n = i + w * j
        if (!(Math.abs(this.z[n]! - z) < 1)) {
          continue
        }
        const votes = new Map<number, number>()
        for (let b = 0; b < STEP; b++) {
          for (let a = 0; a < STEP; a++) {
            const [x, y] = [i * STEP + a, j * STEP + b]
            const q = x < f.nx && y < f.ny ? who(x + f.nx * y) : null
            if (q) {
              const v = q.id * 2 + (q.town ? 1 : 0)
              votes.set(v, (votes.get(v) ?? 0) + 1)
            }
          }
        }
        const best = [...votes].sort((a, b) => b[1] - a[1])[0]
        if (best) {
          say[n] = best[0]
          queue.push(n)
        }
      }
    }
    yield
    for (let q = 0; q < queue.length; q++) {
      const n = queue[q]!
      if (far[n]! > 5) {
        continue
      }
      for (const p of [n - 1, n + 1, n - w, n + w]) {
        if (p >= 0 && p < w * h && say[p]! < 0 && Math.abs(this.z[p]! - z) < 1) {
          say[p] = say[n]!
          far[p] = far[n]! + 1
          queue.push(p)
        }
      }
    }
    yield
    let moved = false
    for (const n of queue) {
      const [id, town] = [say[n]! >> 1, say[n]! & 1]
      paved[n] = town !== 0 ? 1 : 2
      let to = town !== 0 ? id : -1
      if (town === 0) {
        for (let b = 0; b < k; b++) {
          if (
            zones[b]!.biome !== 'downtown' &&
            share[n * k + b]! > 0.02 &&
            (to < 0 || share[n * k + b]! > share[n * k + to]!)
          ) {
            to = b
          }
        }
      }
      if (to < 0) {
        to = id
      }
      if (zone[n] !== to) {
        zone[n] = to
        moved = true
      }
    }
    for (const s of sites) {
      const all: Array<number> = []
      const votes = zones.map(() => 0)
      const [i0, j0, far] = [(s.x - f.ox) / this.c - 0.5, (s.y - f.oy) / this.c - 0.5, (s.r + 2.5) / this.c]
      for (let j = Math.max(0, Math.ceil(j0 - far)); j <= Math.min(h - 1, j0 + far); j++) {
        for (let i = Math.max(0, Math.ceil(i0 - far)); i <= Math.min(w - 1, i0 + far); i++) {
          if (Math.hypot(i - i0, j - j0) <= far && Math.abs(this.z[i + w * j]! - z) < 1) {
            all.push(i + w * j)
            votes[zone[i + w * j]!]!++
          }
        }
      }
      const to = votes.indexOf(Math.max(...votes))
      for (const n of all) {
        if (zone[n] !== to) {
          zone[n] = to
          paved[n] = zones[to]!.biome === 'downtown' ? 1 : 2
          moved = true
        }
      }
    }
    yield
    if (!moved) {
      return
    }
    yield* this.mend()
    yield* this.done()
  }
  /** The borders are final: how the countries mix, and how big they are. */
  *done(): Steps {
    yield* this.part()
    yield* this.bands(this.zones.length)
    const area = this.zones.map(() => 0)
    let all = 0
    for (let n = 0; n < this.zone.length; n++) {
      if (!Number.isNaN(this.z[n])) {
        area[this.zone[n]!]! += this.c ** 2
        all += this.c ** 2
      }
    }
    this.zones.forEach((q, i) => {
      if (i !== this.cave) {
        q.area = area[i]!
        q.share = area[i]! / all
      }
    })
  }
  /** Where hot and cold meet at a corner, whoever is between them takes the corner. */
  *part(): Steps {
    const { w, h, z, zone, zones } = this
    const size = w * h
    const kind = zones.map((q, i) => (i === this.cave ? 0 : HOT(q.biome) ? 1 : COLD(q.biome) ? -1 : 0))
    if (!kind.includes(1) || !kind.includes(-1)) {
      return
    }
    const wide = 7
    const near = [1, -1].map((side) => {
      const d = new Float32Array(size).fill(1e9)
      const from: Array<number> = []
      for (let n = 0; n < size; n++) {
        if (!Number.isNaN(z[n]) && kind[zone[n]!] === side) {
          d[n] = 0
          from.push(n)
        }
      }
      spread(
        w,
        h,
        from,
        d,
        () => 1,
        () => {},
        wide + 1,
      )
      return d
    })
    yield
    const strip: Array<number> = []
    for (let n = 0; n < size; n++) {
      if (!Number.isNaN(z[n]) && (kind[zone[n]!] ?? 0) !== 0 && near[0]![n]! + near[1]![n]! < wide) {
        strip.push(n)
      }
    }
    if (strip.length === 0) {
      return
    }
    const on = new Set(strip)
    const d = new Float32Array(size).fill(1e9)
    const from: Array<number> = []
    for (let n = 0; n < size; n++) {
      if (!Number.isNaN(z[n]) && (kind[zone[n]!] ?? 0) === 0) {
        d[n] = 0
        from.push(n)
      }
    }
    const by = Int32Array.from(zone)
    spread(
      w,
      h,
      from,
      d,
      () => 1,
      (m, n) => {
        by[m] = by[n]!
      },
      60,
    )
    for (const n of on) {
      if (d[n]! < 60 && (kind[by[n]!] ?? 0) === 0) {
        zone[n] = by[n]!
        if ((this.paved[n] ?? 0) !== 0) {
          this.paved[n] = zones[by[n]!]!.biome === 'downtown' ? 1 : 2
        }
      }
    }
    yield
    yield* this.mend()
  }
  /**
   * A country is whole. Pieces of it that are too small to be anything go to whoever has most of the ground round them, the smallest first:
   * those on open ground, and then whatever is small even with everything up and down the walls around it. Walls go with the nearest ground.
   */
  *mend(): Steps {
    const { w, h, z, zone, paved } = this
    const size = w * h
    let ground = 0
    for (let n = 0; n < size; n++) {
      if (!Number.isNaN(z[n])) {
        ground++
      }
    }
    const seen = new Uint8Array(size)
    for (const wall of [0, 1]) {
      for (let more = 6; more > 0; more--) {
        yield
        seen.fill(0)
        const small: Array<{ cells: Array<number>; to: Map<number, number> }> = []
        for (let s = 0; s < size; s++) {
          if ((seen[s] ?? 0) !== 0 || Number.isNaN(z[s])) {
            continue
          }
          const cells = [s]
          const to = new Map<number, number>()
          seen[s] = 1
          for (let q = 0; q < cells.length; q++) {
            const n = cells[q]!
            for (let side = 0; side < 4; side++) {
              for (let e = 1; e < (wall !== 0 ? 5 : 2); e++) {
                const i = (n % w) + (side === 0 ? e : side === 1 ? -e : 0)
                const m = n + (side === 0 ? e : side === 1 ? -e : side === 2 ? e * w : -e * w)
                if (i < 0 || i >= w || m < 0 || m >= size) {
                  break
                }
                if (Number.isNaN(z[m])) {
                  continue
                }
                if (wall === 0 && !this.open(n, m)) {
                  break
                }
                if (zone[m] !== zone[n]) {
                  to.set(zone[m]!, (to.get(zone[m]!) ?? 0) + 1)
                } else if ((seen[m] ?? 0) === 0) {
                  seen[m] = 1
                  cells.push(m)
                }
                break
              }
            }
          }
          const long = [...to.values()].reduce((a, b) => a + b, 0)
          if (cells.length < SCRAP[wall]! * ground && long > (wall !== 0 ? 0 : 1)) {
            small.push({ cells, to })
          }
        }
        if (small.length === 0) {
          break
        }
        small.sort((a, b) => a.cells.length - b.cells.length)
        // One at a time where they touch: what a neighbor takes in may make it big enough.
        const taken = new Set<number>()
        for (const { cells, to } of small) {
          const id = zone[cells[0]!]!
          const into = [...to].filter(([o]) => !taken.has(o)).sort((a, b) => b[1] - a[1])[0]?.[0]
          if (into === undefined) {
            continue
          }
          for (const n of cells) {
            zone[n] = into
            if ((paved[n] ?? 0) !== 0) {
              paved[n] = this.zones[into]?.biome === 'downtown' ? 1 : 2
            }
          }
          taken.add(id)
        }
      }
    }
    const d = new Float32Array(size).fill(1e9)
    const from: Array<number> = []
    for (let n = 0; n < size; n++) {
      if (!Number.isNaN(z[n])) {
        d[n] = 0
        from.push(n)
      }
    }
    spread(
      w,
      h,
      from,
      d,
      () => 1,
      (m, n) => {
        zone[m] = zone[n]!
      },
    )
  }
  /** How far to the next one, and how much of each is where: they mix over a wide band, but not over a wall, nor over the street where the town ends. */
  *bands(k: number): Steps {
    const { w, h, c, z, zone, border, paved } = this
    const size = w * h
    const share = (this.share = new Float32Array(size * k))
    border.fill(1e9)
    let ground = 0
    const edge: Array<Array<number>> = Array.from({ length: k }, () => [])
    const lone: Array<number> = []
    const meets = (a: number, b: number) =>
      this.open(a, b) && !((paved[a] ?? 0) !== 0 && (paved[b] ?? 0) !== 0 && paved[a] !== paved[b])
    for (let n = w; n < size - w; n++) {
      if (Number.isNaN(z[n])) {
        continue
      }
      ground++
      let [any, soft] = [false, false]
      for (const m of [n - 1, n + 1, n - w, n + w]) {
        if (zone[m] !== zone[n] && this.open(n, m)) {
          any = true
          if (meets(n, m)) {
            soft = true
            break
          }
        }
      }
      if (any) {
        border[n] = 0.5
        lone.push(n)
      }
      if (soft) {
        edge[zone[n]!]!.push(n)
      }
    }
    spread(
      w,
      h,
      lone,
      border,
      (a, b) => (this.open(a, b) && zone[a] === zone[b] ? 1 : Infinity),
      () => {},
      40,
    )
    yield
    const here = new Set(zone).size
    const band = Math.min(14, Math.max(6, 0.2 * Math.sqrt((ground * c * c) / here))) / c
    const own = new Float32Array(size).fill(1e9)
    for (const l of edge) {
      for (const n of l) {
        own[n] = 0.5
      }
    }
    spread(
      w,
      h,
      edge.flat(),
      own,
      (a, b) => (meets(a, b) && zone[a] === zone[b] ? 1 : Infinity),
      () => {},
      band + 1,
    )
    const d = new Float32Array(size)
    for (let i = 0; i < k; i++) {
      yield
      d.fill(1e9)
      for (const n of edge[i]!) {
        d[n] = 0
      }
      spread(
        w,
        h,
        edge[i]!.slice(),
        d,
        (a, b) => (meets(a, b) && zone[b] !== i ? 1 : Infinity),
        () => {},
        band + 1,
      )
      for (let n = 0; n < size; n++) {
        share[n * k + i] =
          zone[n] === i
            ? smooth(band, -band, -Math.min(99, own[n]!))
            : d[n]! < 1e8
              ? smooth(band, -band, d[n]! - 0.5)
              : 0
      }
    }
    for (let n = 0; n < size; n++) {
      let s = 0
      for (let i = 0; i < k; i++) {
        s += share[n * k + i]!
      }
      for (let i = 0; i < k; i++) {
        share[n * k + i]! /= s
      }
      border[n] = Math.min(40, border[n]!) * c
    }
  }
  zoneAt = (x: number, y: number, z: number) => this.zones[this.blend(x, y, z)[0]]!
  at = (x: number, y: number, z: number) => this.zoneAt(x, y, z).biome
  mix = (x: number, y: number, z: number): [Biome, Biome, number] => {
    const [a, b, t] = this.blend(x, y, z)
    return [this.zones[a]!.biome, this.zones[b]!.biome, t]
  }
  /** How far it is from here to another country, over open ground. */
  inland = (x: number, y: number) => this.border[this.cell(x, y)]!
  private cell(x: number, y: number) {
    const [i, j] = [Math.floor((x - this.f.ox) / this.c), Math.floor((y - this.f.oy) / this.c)]
    return Math.min(this.w - 1, Math.max(0, i)) + this.w * Math.min(this.h - 1, Math.max(0, j))
  }
}

/** Shortest ways over the map from many places at once. `cost` of a step from one cell to its neighbor, or Infinity. */
export const spread = (
  w: number,
  h: number,
  from: Array<number>,
  d: Float32Array,
  cost: (a: number, b: number) => number,
  take: (to: number, by: number) => void,
  most = Infinity,
) => {
  const lists: Array<Array<number>> = [[]]
  for (const n of from) {
    ;(lists[Math.floor(d[n]!)] ??= []).push(n)
  }
  for (let b = 0; b < lists.length; b++) {
    for (let q = 0; q < (lists[b]?.length ?? 0); q++) {
      const n = lists[b]![q]!
      if (Math.floor(d[n]!) !== b) {
        continue
      }
      const x = n % w
      for (const [dx, dy] of WAYS) {
        if (x + dx < 0 || x + dx >= w) {
          continue
        }
        const m = n + dx + w * dy
        if (m < 0 || m >= w * h) {
          continue
        }
        const e = d[n]! + cost(n, m) * (dx !== 0 && dy !== 0 ? Math.SQRT2 : 1)
        if (e < d[m]! - 1e-5 && e < most) {
          d[m] = e
          take(m, n)
          ;(lists[Math.floor(e)] ??= []).push(m)
        }
      }
    }
  }
}
