/** What the generator keeps in its head while laying out one side of a part (the Mayor), the shapes of its results (the Level), and the small geometry it shares. Roads over open ground and the airport are in highway.ts. */
import { must, or } from '../../../core/must'
import type { Steps } from './pace'
import { Vector3 } from 'three'
import type { Part } from '../../../core/part'
import { raycast } from '../../../core/surface'
import type { Biome } from '../biomes/biome'
import { World } from '../biomes/map'
import { Nursery } from '../biomes/place'
import type { Fallen } from '../biomes/soil'
import type { Feature } from './features'
import {
  type Field,
  contours,
  edt,
  type P2,
  pathLength,
  type Plateau,
  resample,
  Rng,
  signedArea,
} from '../streets/grid'
import { Plates } from '../ground/ground'
import { Kit } from '../render/kit'
import { Land } from '../ground/land'
import { RoadNet, type Water } from '../streets/roads'
import type { StreetMap } from '../streets/streetmap'
import { Mapper } from '../streets/mapper'
import { noStreets, type Streets } from '../streets/streetplan'
import type { Notice } from './meaning'
import type { Trade } from './trade'
import type { Bridge } from '../bridges/span'
import type { Want } from '../ground/nature'
import type { IconName, Tone } from '../../../core/icons'

/** `village`: out in the country, where houses stand in clusters and the land goes on between them. */
export type Use =
  | 'downtown'
  | 'village'
  | 'midrise'
  | 'houses'
  | 'oldtown'
  | 'park'
  | 'square'
  | 'market'
  | 'industry'
  | 'farm'
  | 'wood'
  | 'landmark'
  | 'site'
  | 'graves'
  | 'circuit'
  | 'school'
  | 'quay'
  | 'cliff'
  | 'hill'
export interface Spot {
  kind: 'home' | 'office' | 'shop' | 'landmark' | 'cliff'
  x: number
  y: number
  z: number
  /** Half the footprint, and the height, for picking. */
  r: number
  h: number
  name?: string | undefined
  use?: Use | undefined
  /** Which entry of `Level.places` explains it. */
  place?: number | undefined
  /** Held up by a bracket on a wall, not by the ground. */
  bracket?: boolean | undefined
  /** Where its door meets the street. */
  door?: P2 | undefined
  /** The nearest street. */
  edge?: number | undefined
}
interface Walk {
  a: [number, number, number]
  b: [number, number, number]
  speed: number
  phase: number
}
export interface Glow {
  x: number
  y: number
  z: number
  a: number
}
export interface Island {
  x: number
  y: number
  r: number
  z: number
  kind?: number | undefined
}
interface Signal {
  node: number
  lane: number
  x: number
  y: number
  z: number
  angle: number
}
interface Runway {
  /** From one threshold to the other, along the middle. */
  a: P2
  b: P2
  z: number
  /** Unit vector toward the terminal. */
  side: P2
}
/** A bit of the part, what the city made of it, and why. */
interface Place {
  /** What a machinist calls it, with its real size. */
  what: string
  /** What it is now. */
  is: string
  x: number
  y: number
  z: number
  r: number
  /** A flag flies here: how high, and its color. */
  flag?: [number, string] | undefined
}
/** A cabin that goes up and down a wall. */
interface Lift {
  x: number
  y: number
  nx: number
  ny: number
  low: number
  high: number
}
/** A train that goes through the part. */
interface Shuttle {
  a: Vector3
  b: Vector3
  /** Where the holes start and stop, as distances from `a`. */
  into: number
  outof: number
  r: number
  /** How many cars it has, and what it runs over, if not through the part. */
  cars?: number | undefined
  name?: string | undefined
}
export interface Level {
  field: Field
  /** What kind of country every place is in. */
  biomes: World
  /** Plateaus somebody built on. */
  served: Set<number>
  /** Round holes worth looking into: centre, radius, rim height and depth. */
  shafts: Array<{ x: number; y: number; r: number; z: number; low: number }>
  kit: Kit
  plates: Plates
  /** What was never built on. */
  land: Land
  /** The streets as everything that moves should see them. The ground is drawn from it too. */
  map: StreetMap
  /** The streets as a network of lanes, for everything that drives or walks along them. */
  net: RoadNet
  high: RoadNet
  waters: Array<Water>
  moats: Array<{
    loops: Array<Array<P2>>
    wide?: Array<Array<P2>> | undefined
    z: number
    /** One stands in it up to the ankles: a field of rice. */ shallow?: true | undefined
  }>
  falls: Array<{ a: P2; b: P2; top: number; bottom: number; out?: P2 | undefined }>
  /** The boards of each theater. */
  stages: Array<{ x: number; y: number; z: number; r: number }>
  walks: Array<Walk>
  spots: Array<Spot>
  places: Array<Place>
  glows: Array<Glow>
  islands: Array<Island>
  /** Podiums the city put up itself, where the part has no bosses. */
  pads: Array<Island & { floor: number }>
  posts: Array<Island>
  signals: Array<Signal>
  cranes: Array<{ x: number; y: number; z: number; h: number }>
  chimneys: Array<[number, number, number]>
  /** Who hangs on the walls: where, and which way the wall looks. */
  climbers: Array<{ x: number; y: number; z: number; nx: number; ny: number }>
  turbines: Array<{ x: number; y: number; z: number; h: number; s: number }>
  cows: Array<{ x: number; y: number; z: number }>
  berths: Array<{ x: number; y: number; z: number; angle: number }>
  lifts: Array<Lift>
  shuttles: Array<Shuttle>
  /** Everything that crosses something: see `bridges/`. */
  bridges: Array<Bridge>
  /** What holds the road on the wall tops up: a pillar from the ground (`foot` is where it stands) or two struts from a wall. */
  /** The kerb pieces along the road on the wall tops: from, to, and the edge they belong to. */
  kerbs: Array<[number, number, number, number, number]>
  pillars: Array<{
    x: number
    y: number
    z: number
    foot: number
    angle: number
    kind: 'pillar' | 'strut'
    w: number
    d: number
  }>
  /** `room`: how far out they can fly before something is in the way; `roost`: how far up they sleep. */
  bats: Array<{ x: number; y: number; z: number; room: number; roost: number }>
  dock: { x: number; y: number; z: number; angle: number } | null
  /** A race track, once round. */
  circuit: { path: Array<P2>; z: number } | null
  gantry: { a: [number, number, number]; b: [number, number, number] } | null
  stops: Array<{
    x: number
    y: number
    z: number
    edge: number
    s: number
    side: number
    name: string
    shelter?: [number, number, number] | undefined
  }>
  stations: Array<{ x: number; y: number; z: number; s: number; angle: number; name: string }>
  lake: { loops: Array<Array<P2>>; z: number; x: number; y: number } | null
  rail: Array<P2> | null
  railZ: number
  runway: Runway | null
  /** What a biome has put on its ground, big enough to look at. */
  grown: Array<{ x: number; y: number; z: number; size: number; biome: Biome }>
  /** What the trees have dropped below them. */
  fallen: Array<Fallen>
  /** And in its water: boats and skaters go round it. */
  adrift: Array<{ x: number; y: number; z: number; r: number }>
  main: Plateau
  /** The middle of downtown first, then lesser middles. */
  core: Array<P2>
  shelfZ: number | null
  farm: P2 | null
  finds: Array<{ id: string; x: number; y: number; z: number; /** Which way it is turned. */ a: number }>
  market: P2 | null
  /** Things to write on boards, and buildings with a name over the door. Only where the Toolpath API had a look. */
  notices: Array<Notice>
  titled: Map<number, string>
  /** Slots for lines about features and operations, from the Toolpath API's data. */
  talk: Record<string, string | undefined>
  /** Anything worth a button of its own. */
  /** The middles of the villages, and how many houses stand round each. */
  hearts: Array<{ x: number; y: number; z: number; n: number }>
  sights: Array<{
    id: string
    label: string
    icon: IconName
    tone?: Tone | undefined
    at: [number, number, number]
    from: P2
    far: number
    lift: number
  }>
}
/** Boats at anchor on round water: each in a part of its own, along the shore, so that they never swing into each other. */
export const anchor = (level: Level, x: number, y: number, z: number, r: number, n: number, rng: Rng) => {
  let first = 0
  for (let i = 0; i < n; i++) {
    const [far, off, way] = [rng.range(0.3, 0.42) * r, rng.range(-0.25, 0.25), rng.range(0, 6)]
    if (i === 0) {
      first = way
    }
    const a = first + (i / n) * Math.PI * 2 + off
    level.berths.push({ x: x + Math.cos(a) * far, y: y + Math.sin(a) * far, z, angle: a + (way > 3 ? 1.57 : -1.57) })
  }
}
export const ASPHALT = '#56534f'
export const PAVE = '#c2bbad'
export const GRASS = '#7f9f4c'
export const PLAZA = '#d2c19f'
/** Round things standing up out of a plateau. Round holes do not count. */
export const bosses = (f: Field, p: Plateau): Array<Island> => {
  const out: Array<Island> = []
  for (const loop of contours(f, (n) => (f.comp[n] === p.id + 1 ? 1 : 0), 0.5, p)) {
    const area = -signedArea(loop)
    const len = pathLength(loop, true)
    if (area < 60 || area > 500 || (4 * Math.PI * area) / (len * len) < 0.72) {
      continue
    }
    let x = 0
    let y = 0
    for (const q of loop) {
      x += q[0] / loop.length
      y += q[1] / loop.length
    }
    let z = -Infinity
    let above = 0
    let all = 0
    const r = Math.sqrt(area / Math.PI)
    for (let a = 0; a < 6.28; a += 0.2) {
      for (let q = r * 0.97; q > 0; q -= 0.5) {
        const h = f.heightAt(x + Math.cos(a) * q, y + Math.sin(a) * q)
        z = Math.max(z, h)
        if (q > r * 0.9) {
          all++
          if (h > p.z + 0.3) {
            above++
          }
        }
      }
    }
    if (above > all * 0.7) {
      out.push({ x, y, r, z })
    }
  }
  return out
}
/** The ground the biggest district goes on. Something harmless if there is none. */
/** A long, narrow, shallow groove: that is for water, not for houses. */
export const channel = (p: Plateau) =>
  p.walled > 0.85 && p.rise > 1.4 && p.rise < 5 && p.inradius < 4.2 && p.area > p.inradius * p.inradius * 60
const mainOf = (f: Field): Plateau =>
  [...f.plateaus]
    .filter((p) => p.inradius > 2.4 && !(channel(p) && f.plateaus.some((q) => q.inradius > 4 && q.area > 600)))
    .sort((a, b) => b.area - a.area)[0] ??
  [...f.plateaus].sort((a, b) => b.area - a.area)[0] ?? {
    id: -7,
    z: or(Math.max(0, f.heightAt(f.px(f.nx >> 1), f.py(f.ny >> 1))), 0),
    area: 0,
    x0: 0,
    y0: 0,
    x1: 0,
    y1: 0,
    inradius: 0,
    spot: [f.px(f.nx >> 1), f.py(f.ny >> 1)] satisfies P2,
    walled: 0,
    rise: 0,
    step: false,
  }
/** A rectangle's corners, anticlockwise. */
/** "42 x 31 mm": the flat size of a bit of ground. */
export const sizeOf = (m: Mayor, p: Plateau) => {
  const { f } = m
  const [w, h] = [(p.x1 - p.x0 + 1) * f.c, (p.y1 - p.y0 + 1) * f.c]
  return `${m.mm(Math.max(w, h))} x ${m.mm(Math.min(w, h))} mm`
}
export const quad = (x: number, y: number, angle: number, w: number, d: number): Array<P2> => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  return (
    [
      [-w / 2, -d / 2],
      [w / 2, -d / 2],
      [w / 2, d / 2],
      [-w / 2, d / 2],
    ] as const
  ).map(([u, v]): P2 => [x + u * c - v * s, y + u * s + v * c])
}
export const inPolygon = (x: number, y: number, p: Array<P2>) => {
  let hit = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[i]!
    const [bx, by] = p[j]!
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
      hit = !hit
    }
  }
  return hit
}
/** Do two convex outlines share more than `slack` of ground? */
export const overlap = (p: Array<P2>, q: Array<P2>, slack = 0.006) => {
  for (const poly of [p, q]) {
    for (let i = 0; i < poly.length; i++) {
      const [ax, ay] = poly[i]!
      const [bx, by] = poly[(i + 1) % poly.length]!
      const l = Math.hypot(bx - ax, by - ay)
      if (l < 1e-6) {
        continue
      }
      const [nx, ny] = [(by - ay) / l, -(bx - ax) / l]
      let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity]
      for (const [x, y] of p) {
        const v = x * nx + y * ny
        if (v < a0) {
          a0 = v
        }
        if (v > a1) {
          a1 = v
        }
      }
      for (const [x, y] of q) {
        const v = x * nx + y * ny
        if (v < b0) {
          b0 = v
        }
        if (v > b1) {
          b1 = v
        }
      }
      if (a1 < b0 + slack || b1 < a0 + slack) {
        return false
      }
    }
  }
  return true
}
/** Outlines on the ground, found quickly. */
class Plots {
  private readonly bins = new Map<number, Array<{ p: Array<P2>; z: number }>>()
  private keys(p: Array<P2>) {
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const [x, y] of p) {
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
    const out: Array<number> = []
    for (let i = Math.floor(x0 / 2.5); i <= Math.floor(x1 / 2.5); i++) {
      for (let j = Math.floor(y0 / 2.5); j <= Math.floor(y1 / 2.5); j++) {
        out.push(i * 65536 + j)
      }
    }
    return out
  }
  add(p: Array<P2>, z: number) {
    const v = { p, z }
    for (const k of this.keys(p)) {
      const l = this.bins.get(k)
      if (l) {
        l.push(v)
      } else {
        this.bins.set(k, [v])
      }
    }
  }
  hits(p: Array<P2>, z: number) {
    for (const k of this.keys(p)) {
      for (const v of this.bins.get(k) ?? []) {
        if (Math.abs(v.z - z) < 1.2 && overlap(p, v.p)) {
          return true
        }
      }
    }
    return false
  }
}
/** What the generator keeps in its head while laying out one side of the part. */
export class Mayor {
  level: Level
  f: Field
  rng: Rng
  occ: Uint8Array
  /** Taken by water: streets may cross it on a bridge. */
  wet: Uint8Array
  /** Landmarks still to be handed out. */
  kinds: Array<number>
  /** Distance to the edge of the nearest street, up to 5 mm. */
  road: Float32Array
  /** Free height above the ground, where something passes overhead. */
  roof: Float32Array
  /** Positive inside building blocks: how far from the kerb. */
  lot: Float32Array
  label: Int32Array
  streets: Streets = noStreets()
  map: Mapper = new Mapper(this.streets)
  /** Where to stand at the edge of each piece of ground, and which way is out. */
  rims = new Map<number, Array<[number, number, number, number]>>()
  /** Everything that takes up ground, by its real outline. */
  plots = new Plots()
  /** Shows in the ground that want a way in and somebody to sell the tickets. */
  shows: Array<{ x: number; y: number; z: number; r: number; name: string }> = []
  /** Low walls along an edge, stone by stone: which box of the kit each is, where, and which way it runs. Where a path comes through later there is a gap. */
  /** Small lamps set out before the streets were known: which ball and which box of the kit each is. */
  sticks: Array<{ x: number; y: number; z: number; ball: number; box?: number | undefined }> = []
  copings: Array<{ box: number; x: number; y: number; z: number; dx: number; dy: number }> = []
  /** One mountain is enough, and so on; and how many lakes have a name. */
  wonders = new Set<string>()
  lochs = 0
  peaks = 0
  /** What each country still hopes for: see `nature.ts`. */
  wants = new Map<number, Array<Want>>()
  /** Something that differs from part to part, for the shape of the hills. */
  luck: number
  /** Who knows what grows and stands in which country. */
  readonly nursery = new Nursery(this)
  /** What the Toolpath API says about the part, if it was asked. */
  trade: Trade | null = null
  /** What stands where: feature of the topmost face. */
  readonly featureAt: (n: number) => Feature | null
  readonly part: Part
  readonly features: Array<Feature>
  readonly hidden: Array<string>
  constructor(
    part: Part,
    f: Field,
    seed: number,
    features: Array<Feature>,
    patchStarts: Array<[number, number, number]>,
    hidden: Array<string> = [],
  ) {
    this.part = part
    this.features = features
    this.hidden = hidden
    this.f = f
    this.rng = new Rng(seed)
    this.luck = ((seed >>> 0) % 997) / 11
    const n = f.nx * f.ny
    this.occ = new Uint8Array(n)
    this.wet = new Uint8Array(n)
    this.kinds = this.rng.chance(0.5) ? [0, 1, 2, 3, 4] : [3, 0, 2, 1, 4]
    this.road = new Float32Array(n).fill(5)
    this.roof = new Float32Array(n).fill(99)
    this.lot = new Float32Array(n).fill(-1)
    this.label = new Int32Array(n)
    // Triangle to feature, by way of the faces.
    const of = new Int32Array(part.geometry.getAttribute('position').count / 3).fill(-1)
    const by = new Map<number, number>()
    features.forEach((q, i) => q.regions.forEach((r) => by.set(r, i)))
    for (const [start, end, i] of patchStarts) {
      if (by.has(i)) {
        of.fill(must(by.get(i)), start, end)
      }
    }
    this.featureAt = (c) => (c >= 0 && f.tri[c]! >= 0 && of[f.tri[c]!]! >= 0 ? features[of[f.tri[c]!]!]! : null)
    this.level = {
      field: f,
      biomes: new World(f),
      served: new Set(),
      shafts: [],
      stages: [],
      kit: new Kit(),
      plates: new Plates(),
      land: new Land(f),
      map: this.map.finish(),
      net: new RoadNet(),
      high: new RoadNet(),
      waters: [],
      moats: [],
      falls: [],
      walks: [],
      spots: [],
      places: [],
      glows: [],
      islands: [],
      pads: [],
      posts: [],
      signals: [],
      cranes: [],
      chimneys: [],
      climbers: [],
      turbines: [],
      cows: [],
      berths: [],
      lifts: [],
      shuttles: [],
      bridges: [],
      pillars: [],
      kerbs: [],
      bats: [],
      grown: [],
      fallen: [],
      adrift: [],
      dock: null,
      circuit: null,
      gantry: null,
      stops: [],
      stations: [],
      lake: null,
      rail: null,
      railZ: 0,
      runway: null,
      main: mainOf(f),
      core: [],
      shelfZ: null,
      farm: null,
      market: null,
      finds: [],
      notices: [],
      titled: new Map(),
      talk: {},
      sights: [],
      hearts: [],
    }
  }
  /** Real millimetres, as a drawing would say it. */
  mm = (v: number) => {
    const q = v / this.part.scale
    return q >= 100 ? q.toFixed(0) : q >= 10 ? q.toFixed(1).replace(/\.0$/, '') : q.toFixed(1)
  }
  place(what: string, is: string, x: number, y: number, z: number, r: number) {
    return this.level.places.push({ what, is, x, y, z, r }) - 1
  }
  /** Mark a disc as taken. */
  keep(x: number, y: number, r: number) {
    const { f } = this
    for (let v = -r; v <= r; v += f.c) {
      for (let u = -r; u <= r; u += f.c) {
        const n = f.at(x + u, y + v)
        if (n >= 0 && Math.hypot(u, v) <= r) {
          this.occ[n] = 1
        }
      }
    }
  }

  /** For cells of wall right beside flat ground, or leaning up from it: which cell of that ground it is. Past a brink the same, as -2 less that cell. */
  private foot = new Int32Array(0)
  private rim = new Uint8Array(0)
  /** And how far from there the brink really is, as a part of a cell. */
  private readonly brink = new Map<number, number>()
  /** The same for the last cell of ground itself. */
  private readonly last = new Map<number, number>();
  /** Finds the foot of every wall. */
  *walls(): Steps {
    const { nx, ny, comp, height } = this.f
    const foot = (this.foot = new Int32Array(nx * ny).fill(-1))
    const rim = (this.rim = new Uint8Array(nx * ny))
    const wall: Array<number> = []
    const round = [1, -1, nx, -nx, nx + 1, nx - 1, 1 - nx, -1 - nx]
    const thick = (q: number, z: number) => round.every((e) => height[q + e]! > z - 0.3)
    const near = [1, -1, nx, -nx]
    let edge: Array<number> = []
    for (let n = nx; n < nx * (ny - 1); n++) {
      if (n % 40_000 === 0) {
        yield
      }
      if ((comp[n] ?? 0) !== 0 && near.some((d) => comp[n + d] !== comp[n])) {
        edge.push(n)
      }
    }
    // Up a fillet until it is well above the ground, and then into the wall.
    for (let far = 0; far < 7 && edge.length !== 0; far++) {
      yield
      const next: Array<number> = []
      for (const n of edge) {
        const from = far !== 0 ? foot[n]! : n
        for (const d of near) {
          const q = n + d
          if (q < nx || q >= nx * (ny - 1) || foot[q] !== -1 || comp[q] === comp[from]) {
            continue
          }
          const up = height[q]! - height[from]!
          if (!(up > -0.06)) {
            if (far === 0) {
              foot[q] = -2 - from
            }
          } else if (up > 0.3) {
            if (thick(q, height[from]!)) {
              foot[q] = from
              wall.push(q)
            }
          } else if ((comp[q] ?? 0) === 0 && up > -0.05) {
            foot[q] = from
            next.push(q)
          }
        }
      }
      if (far === 0) {
        for (const n of edge) {
          if (near.some((d) => foot[n + d] !== -1 && comp[n + d] !== comp[n])) {
            rim[n] = 1
          }
        }
      }
      edge = next
    }
    // The brink itself lies anywhere between two cells: a look back at it from just outside, a hair below the ground.
    const at = new Vector3()
    const way = new Vector3()
    for (let q = nx, done = 0; q < nx * (ny - 1); q++) {
      if (foot[q]! > -2) {
        continue
      }
      const id = comp[-2 - foot[q]!]
      let [sum, all] = [0, 0]
      for (const d of near) {
        if (comp[q + d] !== id) {
          continue
        }
        const hit = raycast(
          this.part,
          at.set(this.f.px(q % nx), this.f.py(Math.floor(q / nx)), height[q + d]! - 0.04),
          way.set(d === 1 ? 1 : d === -1 ? -1 : 0, d === nx ? 1 : d === -nx ? -1 : 0, 0),
          this.f.c,
        )
        const t = hit ? 1 - hit.distance / this.f.c : 0.6
        this.last.set(q + d, Math.min(t, this.last.get(q + d) ?? 1))
        sum += t
        all++
      }
      if (all !== 0) {
        this.brink.set(q, sum / all)
      }
      if (++done % 1500 === 0) {
        yield
      }
    }
    // And a second step, because corners are cut when the line is smoothed.
    for (const n of wall) {
      for (const e of round) {
        const [q, z] = [n + e, height[foot[n]!]!]
        if (q > nx && q < nx * (ny - 1) - 1 && foot[q] === -1 && height[q]! > z + 0.3 && thick(q, z)) {
          foot[q] = foot[n]!
        }
      }
    }
  }
  /** Something that lies on the ground, for `contours`: it runs on a little under the wall it ends at. It stops a hand short of a brink: the part has the same ground on it, and a cleaner edge. */
  laid = (value: (n: number) => number) => (n: number) => {
    const [v, by] = [value(n), this.foot[n]!]
    // The last cell of ground, right at the wall or the brink: it counts as covered as long as nothing else is in the way.
    const [short, end] = [0.1, this.last.get(n)]
    if (end !== undefined && v > -0.2) {
      return end * this.f.c - short
    }
    if ((this.rim[n] ?? 0) !== 0 && v > -0.2) {
      return Math.max(v, 0.12)
    }
    if (by === -1) {
      return v
    }
    const u = value(by < 0 ? -2 - by : by)
    if (u <= -0.2) {
      return v
    }
    if (by > 0) {
      return Math.max(v, 0.35)
    }
    return Math.max(v, ((this.brink.get(n) ?? 0.6) - 1) * this.f.c - short)
  }
  /** Room for that. */
  round = <T extends { x0: number; y0: number; x1: number; y1: number }>(b: T): T => ({
    ...b,
    x0: Math.max(0, b.x0 - 8),
    y0: Math.max(0, b.y0 - 8),
    x1: Math.min(this.f.nx - 1, b.x1 + 8),
    y1: Math.min(this.f.ny - 1, b.y1 + 8),
  })

  stamp(path: Array<P2>, half: number, closed = false) {
    const { f } = this
    const reach = half + 2.6
    for (const [x, y] of resample(path, 0.45, closed)) {
      const i0 = Math.max(0, Math.floor((x - reach - f.ox) / f.c))
      const i1 = Math.min(f.nx - 1, Math.ceil((x + reach - f.ox) / f.c))
      const j0 = Math.max(0, Math.floor((y - reach - f.oy) / f.c))
      const j1 = Math.min(f.ny - 1, Math.ceil((y + reach - f.oy) / f.c))
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const d = Math.hypot(f.px(i) - x, f.py(j) - y) - half
          const n = i + f.nx * j
          if (d < this.road[n]!) {
            this.road[n] = d
          }
        }
      }
    }
  }

  /** Is all of a rectangle on free ground of one piece? Things already built are the plots' business. */
  ground(x: number, y: number, angle: number, w: number, d: number, plateau: Plateau, need = 0) {
    const { f } = this
    const [c, s] = [Math.cos(angle), Math.sin(angle)]
    const [n, m] = [Math.max(1, Math.ceil(w / 0.24)), Math.max(1, Math.ceil(d / 0.24))]
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= m; j++) {
        const [u, v] = [(i / n - 0.5) * w, (j / m - 0.5) * d]
        const q = f.at(x + u * c - v * s, y + u * s + v * c)
        if (q < 0 || this.occ[q] === 1 || f.comp[q] !== plateau.id + 1 || f.dist[q]! < 0.22 || this.lot[q]! < need) {
          return false
        }
      }
    }
    return true
  }
  /** Does a rectangle fit here? Takes the ground if so. */
  claim(x: number, y: number, angle: number, w: number, d: number, plateau: Plateau, need = 0.05, take = true) {
    const p = quad(x, y, angle, w, d)
    if (!this.ground(x, y, angle, w, d, plateau, need) || this.plots.hits(p, plateau.z)) {
      return false
    }
    if (take) {
      this.take(p, plateau.z)
    }
    return true
  }
  /** This ground is spoken for. */
  take(p: Array<P2>, z: number) {
    this.plots.add(p, z)
    const { f } = this
    const [x0, x1, y0, y1] = [
      Math.min(...p.map((q) => q[0])),
      Math.max(...p.map((q) => q[0])),
      Math.min(...p.map((q) => q[1])),
      Math.max(...p.map((q) => q[1])),
    ]
    for (let y = y0; y <= y1 + f.c; y += f.c) {
      for (let x = x0; x <= x1 + f.c; x += f.c) {
        const n = f.at(x, y)
        if (n >= 0 && (this.occ[n] ?? 0) === 0 && inPolygon(f.px(n % f.nx), f.py(Math.floor(n / f.nx)), p)) {
          this.occ[n] = 2
        }
      }
    }
  }

  roofAt = (x: number, y: number) => {
    const n = this.f.at(x, y)
    return n < 0 ? 0 : this.roof[n]!
  }

  spot(
    kind: Spot['kind'],
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    name?: string,
    more: Partial<Spot> = {},
  ) {
    const s: Spot = { kind, x, y, z, r, h, name, ...more }
    this.level.spots.push(s)
    return s
  }

  lampAt(x: number, y: number, z: number, angle: number, h?: number) {
    this.nursery.lamp(x, y, z, angle, h)
  }
}
/** Distance, in mm, to the nearest cell where `solid` is true. */
export const distanceTo = (f: Field, solid: (n: number) => boolean) => {
  const open = new Uint8Array(f.nx * f.ny)
  for (let n = 0; n < open.length; n++) {
    open[n] = solid(n) ? 0 : 1
  }
  const d = edt(open, f.nx, f.ny)
  for (let n = 0; n < d.length; n++) {
    d[n]! *= f.c
  }
  return d
}
export const flood = (f: Field, start: Array<number>, pass: (n: number) => boolean) => {
  const seen = new Uint8Array(f.nx * f.ny)
  const stack = start.filter(pass)
  for (const n of stack) {
    seen[n] = 1
  }
  while (stack.length !== 0) {
    const n = must(stack.pop())
    const x = n % f.nx
    for (const m of [x > 0 ? n - 1 : -1, x < f.nx - 1 ? n + 1 : -1, n - f.nx, n + f.nx]) {
      if (m >= 0 && m < seen.length && (seen[m] ?? 0) === 0 && pass(m)) {
        seen[m] = 1
        stack.push(m)
      }
    }
  }
  return seen
}
export const borderCells = (f: Field) => {
  const out: Array<number> = []
  for (let x = 0; x < f.nx; x++) {
    out.push(x, x + f.nx * (f.ny - 1))
  }
  for (let y = 0; y < f.ny; y++) {
    out.push(f.nx * y, f.nx - 1 + f.nx * y)
  }
  return out
}
export const seedOf = (part: Part) => {
  const a = part.geometry.getAttribute('position').array
  let h = 7
  for (let i = 0; i < a.length; i += 97) {
    h = (Math.imul(h, 31) + Math.round(a[i]! * 100)) | 0
  }
  return h
}
