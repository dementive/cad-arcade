import { Vector3 } from 'three'
import { raycast } from '../../../core/surface'
import type { Mayor } from '../plan/build'
import { snapTo } from './snap'
import * as G from '../ground/flora'
import * as H from '../places/houses'
import type { Steps } from '../plan/pace'
import type { Biome, Thing } from './biome'
import { load, type Model, type Pack } from './kits'
import type { Country } from './map'
import { smooth } from './relief'
import { noise, shed } from './soil'
import { WONDERS } from './words'

declare global {
  /** Set by the checks to hear what was put where. */
  var __named: Array<unknown> | undefined
}

/*
 * Where the models of a biome go: which house on a plot, which tree along a street, what grows on a hillside, by the water and on the walls.
 * What a thing is and what it looks like is the business of its kit (`kits/<biome>.ts`).
 */

/** How much stands in the open, for every square unit: trees, what grows below them, and rocks. `glade`: from which level of chance a wood begins, so high means few and small ones. */
const WILD: Record<
  Biome,
  { trees: number; plants: number; rocks: number; props: number; glade: number; tight: number }
> = {
  downtown: { trees: 0.1, plants: 0.2, rocks: 0.008, props: 0.004, glade: 0.46, tight: 1 },
  alps: { trees: 0.24, plants: 0.07, rocks: 0.04, props: 0.006, glade: 0.47, tight: 0.74 },
  desert: { trees: 0.03, plants: 0.07, rocks: 0.02, props: 0.003, glade: 0.52, tight: 1.2 },
  savanna: { trees: 0.032, plants: 0.2, rocks: 0.016, props: 0.003, glade: 0.44, tight: 1.1 },
  jungle: { trees: 0.34, plants: 0.24, rocks: 0.018, props: 0.004, glade: 0.32, tight: 0.56 },
  swamp: { trees: 0.13, plants: 0.13, rocks: 0.035, props: 0.006, glade: 0.38, tight: 0.8 },
  coast: { trees: 0.055, plants: 0.12, rocks: 0.025, props: 0.012, glade: 0.52, tight: 0.9 },
  blossom: { trees: 0.17, plants: 0.13, rocks: 0.02, props: 0.008, glade: 0.44, tight: 0.8 },
  autumn: { trees: 0.27, plants: 0.11, rocks: 0.018, props: 0.006, glade: 0.41, tight: 0.66 },
  tundra: { trees: 0.04, plants: 0.09, rocks: 0.05, props: 0.005, glade: 0.52, tight: 1 },
  redwood: { trees: 0.15, plants: 0.16, rocks: 0.02, props: 0.006, glade: 0.4, tight: 0.9 },
  rice: { trees: 0.06, plants: 0.12, rocks: 0.01, props: 0.008, glade: 0.5, tight: 0.8 },
  highland: { trees: 0.05, plants: 0.16, rocks: 0.05, props: 0.006, glade: 0.55, tight: 0.9 },
  volcano: { trees: 0.04, plants: 0.03, rocks: 0.09, props: 0.004, glade: 0.5, tight: 1 },
  glow: { trees: 0.12, plants: 0.14, rocks: 0.05, props: 0.01, glade: 0.42, tight: 0.8 },
  swarf: { trees: 0.12, plants: 0.14, rocks: 0.06, props: 0.01, glade: 0.46, tight: 0.8 },
}

/** Ground that may be planted: `spot` is somewhere on it, and how far that is from its edge. */
export interface Soil {
  area: number
  spot: () => { x: number; y: number; room: number }
  z: (x: number, y: number) => number
  steep: (x: number, y: number) => number
  /** How far it is to the water, below nothing in it, and how high that is. */
  dry: (x: number, y: number) => number
  water: number
  claim: (x: number, y: number, r: number) => boolean
  /** On a hillside: how high it is there, for whoever asks what country that is; and what makes the next thing lean with the slope, that much of the way. */
  level?: (x: number, y: number) => number
  tip?: (x: number, y: number, much: number) => void
}

const CAFE = /dry run|juice|noodle|tea house|fish and chips|juke|gumbo|diner|donut|deli|pie|caravan|hotel|lodge/i
const SHOP = /trading|shop|store|dairy|bakery|bait|bank|laundromat|press|mill|loft|crib|office/i
const FUN =
  /church|chapel|mission|shrine|museum|aquarium|palace|bath|sauna|club|haunted|witch|station|rescue|tank|machine|inspection|medicine/i

export class Nursery {
  readonly packs = new Map<Biome, Pack>()
  /** How many of what there are in one zone already. */
  private readonly had = new Map<string, number>()
  readonly m: Mayor
  constructor(m: Mayor) {
    this.m = m
  }

  /** Send for the models of every biome on this part, as far as they are not here yet. */
  *fetch(): Steps {
    const list = [...new Set(this.m.level.biomes.zones.map((z) => z.biome))].filter((b) => !this.packs.has(b))
    yield Promise.all(
      list.map((b) =>
        load(b).then((p) => {
          this.packs.set(b, p)
        }),
      ),
    )
  }

  /** In which country something stands. Where two mix, once in the one and once in the other. */
  here(x: number, y: number, z: number): Country {
    const { biomes } = this.m.level
    const [a, b, t] = biomes.blend(x, y, z)
    return biomes.zones[t > 0 && this.m.rng.next() < t ? b : a]!
  }
  /** The models of that country, but not in the middle of town: that has its own. */
  wild(c: Country) {
    return c.biome === 'downtown' ? undefined : this.packs.get(c.biome)
  }

  count = (c: Country, t: Thing) => this.had.get(`${c.id} ${t.name}`) ?? 0
  /** One of a list, the common ones more often, and never more of one than it says. `where`: near each other the same sorts come up. */
  pick(
    c: Country,
    list: ReadonlyArray<Thing>,
    ok: (t: Thing) => boolean = () => true,
    where?: number,
  ): Model | undefined {
    const some = list.filter((t) => ok(t) && this.count(c, t) < (t.most ?? Infinity))
    const all = some.reduce((n, t) => n + t.weight, 0)
    if (all === 0) {
      return undefined
    }
    let v = (where === undefined ? this.m.rng.next() : (((where * 2.6 + this.m.rng.next() * 0.3) % 1) + 1) % 1) * all
    for (const t of some) {
      if ((v -= t.weight) < 0) {
        return t
      }
    }
    return some[some.length - 1]
  }
  put(c: Country, t: Model, x: number, y: number, z: number, a: number, s = 1) {
    // A rock lies in the ground, not on it.
    if ((t.on === 'slope' || t.on === 'flat') && this.packs.get(c.biome)?.kit.rocks.includes(t)) {
      z -= Math.min(0.13, t.h * s * 0.14)
    }
    t.put(this.m.level.kit, x, y, z, a, s, this.m.rng)
    this.note(c, t, x, y, z, a, s)
    const color = t.h > 0.9 && (t.on === 'flat' || t.on === 'slope') ? shed(t.name) : undefined
    if (color !== undefined && color !== '') {
      this.m.level.fallen.push({ x, y, z, r: t.r * s * 1.5, color })
    }
  }
  /** That there is one more of these, and where its lamps are. */
  note(c: Country, t: Model, x: number, y: number, z: number, a: number, s: number) {
    const { level } = this.m
    // The checks want to know what it was.
    globalThis.__named?.push([
      t.name,
      t.on,
      x,
      y,
      z,
      t.r * s,
      t.h * s,
      c.biome,
      (['trees', 'rocks', 'plants', 'props', 'houses', 'wonders'] as const).find((row) =>
        this.packs.get(c.biome)?.kit[row].includes(t),
      ),
    ])
    if ((t.on === 'flat' || t.on === 'slope') && t.h * s > 0.16 && t.h * s <= 0.7) {
      level.kit.stones.push([x, y, t.r * s])
    }
    if ((t.on === 'flat' || t.on === 'slope') && t.h * s > 0.7) {
      level.grown.push({ x, y, z, size: Math.min(3, t.h * s), biome: c.biome })
    }
    if (t.on === 'water') {
      level.adrift.push({ x, y, z, r: t.r * s })
    }
    this.had.set(`${c.id} ${t.name}`, this.count(c, t) + 1)
    const [co, si] = [Math.cos(a), Math.sin(a)]
    for (const q of t.shine ?? []) {
      level.glows.push({ x: x + (q.x * co - q.y * si) * s, y: y + (q.x * si + q.y * co) * s, z: z + q.z * s, a: q.a })
    }
  }

  // ---------------------------------------------------------------- in town

  /** A tree of the country on a lawn, `s` as big as the trees of the town are. */
  tree(x: number, y: number, z: number, s: number, conifer = false) {
    const { level, rng } = this.m
    const c = this.here(x, y, z)
    const pack = this.packs.get(c.biome)
    if (c.biome === 'downtown' && (!pack || rng.chance(0.75))) {
      H.tree(level.kit, x, y, z, s, rng, conifer)
      return
    }
    const t = pack && this.pick(c, pack.kit.trees, (t) => t.on === 'slope' || t.on === 'flat', noise(x / 9, y / 9))
    if (t) {
      this.put(c, t, x, y, z, rng.range(0, 6.28), s * Math.min(1, 0.62 / t.r))
    }
  }
  /** One in a row along the street: small enough to walk under. */
  street(x: number, y: number, z: number, s: number) {
    const { level, rng } = this.m
    const c = this.here(x, y, z)
    const pack = this.packs.get(c.biome)
    if (c.biome === 'downtown' && (!pack || rng.chance(0.6))) {
      H.streetTree(level.kit, x, y, z, s, rng)
      return
    }
    const t =
      pack &&
      this.pick(
        c,
        [...pack.kit.trees, ...pack.kit.plants.filter((p) => p.h > 0.5)],
        (t) => (t.on === 'slope' || t.on === 'flat') && t.r < 0.75,
        noise(x / 14, y / 14),
      )
    if (t) {
      this.put(c, t, x, y, z, rng.range(0, 6.28), Math.min(1, 0.4 / t.r))
    }
  }
  /** The lamp they light the way with here. */
  lamp(x: number, y: number, z: number, angle: number, h?: number) {
    const { level, rng } = this.m
    const c = this.here(x, y, z)
    const t = this.wild(c)
      ?.kit.props.filter((p): p is Model => p.r < 0.26 && !!(p as Model).shine && (p.most ?? 0) === 0)
      .sort((a, b) => b.weight - a.weight)[0]
    if (!t) {
      H.lampPost(level.kit, x, y, z, angle, rng, h)
    } else {
      t.put(level.kit, x, y, z, angle, h !== undefined && h !== 0 ? Math.max(0.85, h / 0.78) : 1, rng)
    }
    level.glows.push({ x, y, z, a: 1 })
  }
  /** What stands on a plot here, with its front on the street. `only`: one of those that a village has one or two of. */
  house(c: Country, wide = Infinity, deep = Infinity, tall = Infinity, only = false): Model | undefined {
    const pack = this.packs.get(c.biome)
    return (
      pack &&
      this.pick(c, pack.kit.houses, (t) => {
        const q = t as Model
        if (q.on !== 'flat' || (only && (q.most ?? 0) === 0)) {
          return false
        }
        return (q.w ?? q.r * 2) <= wide && (q.d ?? q.r * 2) <= deep && q.h <= tall
      })
    )
  }
  /** What goes on inside, by what it says over the door. */
  job(t: Thing): {
    kind: 'home' | 'shop' | 'landmark'
    use: 'home' | 'cafe' | 'shop' | 'fun' | 'school'
    room: number
    name?: string
  } {
    if (/school/i.test(t.name)) {
      return { kind: 'landmark', use: 'school', room: 80, name: t.name }
    }
    if (CAFE.test(t.name)) {
      return { kind: 'shop', use: 'cafe', room: 14, name: t.name }
    }
    if (FUN.test(t.name)) {
      return { kind: 'landmark', use: 'fun', room: 24, name: t.name }
    }
    if (SHOP.test(t.name)) {
      return { kind: 'shop', use: 'shop', room: 12, name: t.name }
    }
    return { kind: 'home', use: 'home', room: /compound|hotel|long|pueblo|row|tower/i.test(t.name) ? 26 : 11 }
  }
  /** Something for the yard or the roadside, its front to `a`. */
  prop(c: Country, x: number, y: number, z: number, a: number, most: number, ok: (r: number) => boolean, only = false) {
    const pack = this.packs.get(c.biome)
    const t =
      pack &&
      this.pick(
        c,
        only ? pack.kit.props : [...pack.kit.props, ...pack.kit.plants, ...pack.kit.rocks],
        (t) => (t.on === 'flat' || t.on === 'slope') && t.r <= most,
      )
    if (!t || !ok(t.r)) {
      return undefined
    }
    this.put(c, t, x, y, z, a)
    return t
  }

  // ---------------------------------------------------------------- in the open

  /** Woods with clearings, undergrowth, rocks where it is steep, reeds by the water, and now and then something somebody left there. */
  *grow(g: Soil): Steps {
    const { level, rng } = this.m
    const z0 = g.water
    const land = (x: number, y: number) => this.here(x, y, g.level ? g.level(x, y) : z0)
    for (let i = 0; i < g.area * 0.8; i++) {
      if (i % 32 === 0) {
        yield
      }
      const { x, y, room } = g.spot()
      const c = land(x, y)
      const w = WILD[c.biome]
      const wood = this.wood(c, x, y)
      if (room < 0.55 || rng.next() * 0.8 > w.trees * (0.03 + 1.6 * wood)) {
        continue
      }
      const [d, steep] = [g.dry(x, y), g.steep(x, y)]
      const pack = this.wild(c)
      if (!pack) {
        if (d > 0.4 && steep < 1) {
          this.oldTree(x, y, g, d)
        }
        continue
      }
      const t = this.pick(
        c,
        pack.kit.trees,
        (t) =>
          t.on === 'shore'
            ? d > -0.3 && d < 1
            : (t.on === 'slope' || t.on === 'flat') && d > 0.35 && steep < (t.on === 'flat' ? 0.4 : 1.15),
        noise(x / 8, y / 8),
      )
      if (!t) {
        continue
      }
      const s = rng.range(0.82, 1.3) * (1 - 0.35 * smooth(0.6, 1.2, steep))
      if (t.h * s > this.m.roofAt(x, y) - 0.4 || !g.claim(x, y, t.r * s * w.tight * 0.62)) {
        continue
      }
      this.put(c, t, x, y, (d < 0 ? Math.max(g.z(x, y), z0 - 0.12) : g.z(x, y)) - 0.02, rng.range(0, 6.28), s)
    }
    for (let i = 0; i < g.area * 0.9; i++) {
      if (i % 32 === 0) {
        yield
      }
      const { x, y, room } = g.spot()
      const c = land(x, y)
      const w = WILD[c.biome]
      const [d, steep] = [g.dry(x, y), g.steep(x, y)]
      const pack = this.wild(c)
      const luck = rng.next() * 0.9
      if (d < 0) {
        const t =
          luck < 0.16 && pack
            ? this.pick(c, [...pack.kit.plants, ...pack.kit.rocks, ...pack.kit.props], (t) =>
                t.on === 'water' ? d < -t.r - 0.12 : t.on === 'shore' && d > -0.3,
              )
            : undefined
        if (t && g.claim(x, y, t.r * 0.8)) {
          this.put(
            c,
            t,
            x,
            y,
            t.on === 'water' ? z0 : Math.max(g.z(x, y), z0 - 0.1),
            rng.range(0, 6.28),
            t.on === 'water' ? rng.range(0.7, 1.15) : 1,
          )
        } else if (!pack && luck < 0.05 && d < -0.4 && g.claim(x, y, 0.4)) {
          G.lilies(level.kit, x, y, z0, rng)
        }
        continue
      }
      if (room < 0.4) {
        continue
      }
      if (!pack) {
        this.oldPlant(x, y, g, d, luck / 0.9)
        continue
      }
      const by = (list: ReadonlyArray<Thing>) =>
        this.pick(
          c,
          list,
          (t) =>
            t.on === 'shore'
              ? d < 0.5
              : d > 0.3 && (t.on === 'slope' ? steep < 1.3 : t.on === 'flat' && steep < 0.22 && room > t.r + 0.3),
          noise(x / 5 + 40, y / 5),
        )
      // Below the trees, and in patches out in the open; the rest is meadow, sand or snow and nothing else.
      const lush = Math.max(this.wood(c, x, y) * 1.1, 1.9 * smooth(0.6, 0.74, noise(x / 4.2 + 20, y / 4.2)), 0.05)
      const heap = 0.12 + 2.4 * smooth(0.58, 0.74, noise(x / 5.5 + 60, y / 5.5))
      const by_road = this.m.road[this.m.f.at(x, y)]! < 2.6
      // Reeds stand close; what lies about on its own is rare.
      const near = d < 0.5 ? 0.3 : 0
      const kind =
        luck < near
          ? 'plants'
          : luck < near + w.plants * lush
            ? 'plants'
            : luck < near + w.plants * lush + w.rocks * (heap + 2.5 * smooth(0.3, 0.9, steep))
              ? 'rocks'
              : luck > 0.9 - w.props * (by_road ? 5 : 0.5)
                ? 'props'
                : null
      if (!kind) {
        continue
      }
      const t = by(pack.kit[kind])
      if (!t) {
        continue
      }
      // A heap of leaves is under a tree that dropped them.
      if (/lea(f|ves)\b/i.test(t.name) && !level.fallen.some((q) => Math.hypot(q.x - x, q.y - y) < q.r)) {
        continue
      }
      const s = kind === 'props' ? 1 : rng.range(0.8, 1.25)
      if (t.h * s > this.m.roofAt(x, y) - 0.2 || !g.claim(x, y, t.r * s * (kind === 'plants' ? 0.6 : 0.85))) {
        continue
      }
      if (kind !== 'props') {
        g.tip?.(x, y, 0.7)
      }
      this.put(c, t, x, y, g.z(x, y) - 0.02, kind === 'props' ? this.facing(x, y) : rng.range(0, 6.28), s)
      level.kit.lean = null
    }
  }
  /** How much of a wood it is here, 0 to 1. */
  private wood(c: Country, x: number, y: number) {
    const { glade } = WILD[c.biome]
    return smooth(glade, glade + 0.14, noise(x / 7.5 + c.id * 9, y / 7.5) * 0.74 + noise(x / 2.6, y / 2.6 + 3) * 0.26)
  }
  /** Which way to turn so that the front looks at the nearest street. */
  facing(x: number, y: number) {
    const { road, f, rng } = this.m
    let [best, a] = [Infinity, rng.range(0, 6.28)]
    for (let i = 0; i < 16; i++) {
      for (const d of [1.5, 3, 4.5]) {
        const g = (i / 16) * Math.PI * 2
        const n = f.at(x + Math.cos(g) * d, y + Math.sin(g) * d)
        if (n >= 0 && road[n]! + d * 0.4 < best && road[n]! < 2.4) {
          best = road[n]! + d * 0.4
          a = g
        }
      }
    }
    return a + Math.PI / 2
  }
  /** Parkland in the middle of town: the trees and flowers a town plants. */
  private oldTree(x: number, y: number, g: Soil, d: number) {
    const {
      level: { kit: k },
      rng,
    } = this.m
    const s = rng.range(0.85, 1.4)
    const r = rng.next()
    if (!g.claim(x, y, s * 0.26)) {
      return
    }
    ;(d < 1 && r < 0.4 ? G.willow : r < 0.5 ? G.oak : r < 0.72 ? G.pine : G.birch)(k, x, y, g.z(x, y), s, rng)
  }
  private oldPlant(x: number, y: number, g: Soil, d: number, r: number) {
    const {
      level: { kit: k },
      rng,
    } = this.m
    if (r > 0.24 || g.steep(x, y) > 1.1 || !g.claim(x, y, 0.15)) {
      return
    }
    const z = g.z(x, y)
    if (d < 0.3) {
      G.reeds(k, x, y, z, rng.range(0.28, 0.5), rng)
    } else if (r < 0.012) {
      G.rocks(k, x, y, z, rng.range(0.16, 0.4), rng)
    } else if (r < 0.1) {
      G.flowers(
        k,
        x,
        y,
        z,
        rng.range(0.26, 0.46),
        rng,
        PATCH[Math.floor(noise(x * 0.3, y * 0.3) * 1.6 * PATCH.length) % PATCH.length],
      )
    } else {
      G.grass(k, x, y, z, rng.range(0.2, 0.36), rng, '#7f9648')
    }
  }

  // ---------------------------------------------------------------- on the walls

  /** Ivy, icicles, moss: what hangs on the walls of a country, thickest where the wall is dull. And if it has something carved into the rock, that. */
  *drape(): Steps {
    const { m } = this
    const { f, level, rng } = m
    if (
      ![...this.packs.values()].some((p) =>
        [...p.kit.plants, ...p.kit.rocks, ...p.kit.wonders].some((t) => t.on === 'cliff'),
      )
    ) {
      return
    }
    const carved = new Set<number>()
    const hung: Array<{ x: number; y: number; z: number; r: number }> = [
      ...level.spots
        .filter((s) => s.bracket === true || s.kind === 'cliff')
        .map((s) => ({ x: s.x, y: s.y, z: s.z + s.h / 2, r: s.r + s.h / 2 + 0.5 })),
      ...level.lifts.map((l) => ({ x: l.x, y: l.y, z: (l.low + l.high) / 2, r: 99 })),
      ...level.falls.map((w) => ({ x: (w.a[0] + w.b[0]) / 2, y: (w.a[1] + w.b[1]) / 2, z: w.top, r: 99 })),
    ]
    const free = (x: number, y: number, z: number, r: number) =>
      !hung.some((q) => {
        const d = Math.hypot(q.x - x, q.y - y)
        return d < (q.r > 90 ? 1.6 : q.r) + r && (q.r > 90 || Math.abs(q.z - z) < q.r + r)
      })
    for (let j = 6; j < f.ny - 6; j += 11) {
      for (let i = 6; i < f.nx - 6; i += 11) {
        if (i < 17) {
          yield
        }
        const n = i + f.nx * j
        if ((f.comp[n] ?? 0) === 0 || f.dist[n]! > 3.4 || rng.next() > 0.55) {
          continue
        }
        const [x, y, low] = [f.px(i), f.py(j), f.height[n]!]
        // Which way the wall is.
        let [gx, gy] = [0, 0]
        for (let a = 0; a < 6.28; a += 0.3927) {
          if (f.heightAt(x + Math.cos(a) * 3.6, y + Math.sin(a) * 3.6) > low + 3.5) {
            gx += Math.cos(a)
            gy += Math.sin(a)
          }
        }
        if (Math.hypot(gx, gy) < 1.5) {
          continue
        }
        const at = snapTo(m.part, x, y, low + 2, gx, gy, 5)
        if (!at) {
          continue
        }
        const c = this.here(x, y, low)
        const pack = this.packs.get(c.biome)
        if (!pack) {
          continue
        }
        const top = f.heightAt(at.x - at.nx * 1.2, at.y - at.ny * 1.2) - low
        // Nothing in front of somebody's window.
        if (top < 1.5 || (m.occ[f.at(at.x + at.nx * 0.5, at.y + at.ny * 0.5)] ?? 0) !== 0) {
          continue
        }
        const big = carved.has(c.id)
          ? undefined
          : (pack.kit.wonders.find((t) => t.on === 'cliff' && !m.wonders.has(t.name)) as Model | undefined)
        if (
          big &&
          top > big.h + 1 &&
          f.dist[f.at(at.x + at.nx * 3, at.y + at.ny * 3)]! > 1.2 &&
          free(at.x, at.y, low + big.h / 2, big.r) &&
          this.flat(at, low + 0.2, big.r * 0.9, big.h, 0.16)
        ) {
          carved.add(c.id)
          m.wonders.add(big.name)
          hung.push({ x: at.x, y: at.y, z: low + big.h / 2, r: big.r + 0.6 })
          this.put(c, big, at.x, at.y, low, Math.atan2(at.nx, -at.ny))
          const [icon, is] = WONDERS[big.name]!
          const id = big.name.toLowerCase().replace(/[^a-z]+/g, '-')
          m.spot('landmark', at.x + at.nx * 0.6, at.y + at.ny * 0.6, low, big.r * 0.7, big.h, big.name, {
            use: 'park',
            place: m.place(`a wall ${m.mm(top)} mm high, and plain`, is, at.x, at.y, low, big.r),
          })
          level.sights.push({
            id,
            label: big.name,
            icon,
            at: [at.x + at.nx * 0.4, at.y + at.ny * 0.4, low + big.h * 0.5],
            from: [at.nx, at.ny],
            far: big.h * 2.6,
            lift: 0.22,
          })
          continue
        }
        const list = [...pack.kit.plants, ...pack.kit.rocks].filter((t) => t.on === 'cliff')
        const t = this.pick(c, list)
        if (!t || top < t.h + 1.6) {
          continue
        }
        const s = rng.range(0.9, 1.7)
        const h =
          low +
          (rng.chance(0.4)
            ? rng.range(0.6, Math.min(2, top - t.h * s - 0.5))
            : rng.range(1, Math.max(1.2, top - t.h * s - 0.4)))
        if (!free(at.x, at.y, h + (t.h * s) / 2, t.r * s) || !this.flat(at, h, t.r * s * 0.8, t.h * s)) {
          continue
        }
        hung.push({ x: at.x, y: at.y, z: h + (t.h * s) / 2, r: t.r * s * 0.9 })
        this.put(c, t, at.x, at.y, h, Math.atan2(at.nx, -at.ny), s)
      }
    }
  }
  /** Below the part: one thing to go and see, with a village of huts hanging round it, and stone and lights in clusters. `taken` says how much room there is. */
  hang(
    spots: Array<{ x: number; y: number; z: number }>,
    taken: Array<{ x: number; y: number; r: number }>,
    ok: (at: { x: number; y: number }, r: number) => boolean,
  ) {
    const { level, rng, part } = this.m
    const c = level.biomes.zones[level.biomes.cave]
    const pack = c && this.packs.get(c.biome)
    if (!pack) {
      return
    }
    const up = new Vector3(0, 0, 1)
    const low = part.min.z - 5
    /** The rock overhead, when it is level as far as this thing reaches. */
    const roof = (x: number, y: number, r: number) => {
      const all = (
        [
          [0, 0],
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const
      ).map(([u, v]) => raycast(part, new Vector3(x + u * r, y + v * r, low), up))
      return all.every((q) => q && q.normal.z < -0.96 && Math.abs(q.point.z - all[0]!.point.z) < 0.12)
        ? all[0]!.point.z
        : null
    }
    const put = (t: Model | undefined, x: number, y: number, s: number) => {
      if (!t || taken.some((q) => Math.hypot(q.x - x, q.y - y) < q.r + t.r * s + 0.15) || !ok({ x, y }, t.r * s)) {
        return null
      }
      const z = roof(x, y, t.r * s)
      if (z === null) {
        return null
      }
      taken.push({ x, y, r: t.r * s })
      this.put(c, t, x, y, z, rng.range(0, 6.28), s)
      return z
    }
    const all = [...pack.kit.trees, ...pack.kit.plants, ...pack.kit.rocks, ...pack.kit.props].filter(
      (t) => t.on === 'under',
    )
    const huts = pack.kit.houses.filter((t) => t.on === 'under')
    const best = pack.kit.wonders.filter((t) => t.on === 'under') as Array<Model>
    let villages = 0
    for (const q of spots) {
      if (villages < 3) {
        const t = best[villages]
        const z = put(t ?? this.pick(c, huts), q.x, q.y, 1.5)
        if (z !== null) {
          villages++
          if (t) {
            const [icon, is] = WONDERS[t.name] ?? ['bird', 'hanging on. It has been doing that for years']
            level.spots.push({
              kind: 'landmark',
              x: q.x,
              y: q.y,
              z: z - t.h * 1.5,
              r: t.r * 1.5,
              h: t.h * 1.5,
              name: t.name,
              bracket: true,
              use: 'cliff',
              place: this.m.place('the face nobody machined', is, q.x, q.y, z - t.h, t.r),
            })
            level.sights.push({
              id: t.name.toLowerCase().replace(/[^a-z]+/g, '-'),
              label: t.name,
              icon,
              at: [q.x, q.y, z - t.h * 0.75],
              from: [0, 0],
              far: t.h * 4.4,
              lift: -0.16,
            })
          }
          for (let i = 0; i < 40; i++) {
            const [a, d] = [i * 2.4, 2.6 + Math.sqrt(i) * 1.15]
            put(
              this.pick(c, i % 5 < 3 ? huts : all),
              q.x + Math.cos(a) * d + rng.range(-0.3, 0.3),
              q.y + Math.sin(a) * d + rng.range(-0.3, 0.3),
              i % 5 < 3 ? 1.4 : 1.2,
            )
          }
          continue
        }
      }
      if (rng.chance(0.45)) {
        continue
      }
      const t = this.pick(c, all)
      for (let i = 0, n = rng.int(3, 7); i < n; i++) {
        put(
          i % 3 !== 0 ? t : this.pick(c, all),
          q.x + rng.range(-2.4, 2.4),
          q.y + rng.range(-2.4, 2.4),
          rng.range(0.9, 1.7),
        )
      }
    }
  }
  /** Whether a wall is plain this far to both sides and up. */
  flat(at: { x: number; y: number; nx: number; ny: number }, z: number, half: number, h: number, most = 0.09) {
    const { part } = this.m
    for (const u of [-1, 0, 1]) {
      for (const v of [0.1, 0.9]) {
        const hit = raycast(
          part,
          new Vector3(at.x + at.nx - at.ny * u * half, at.y + at.ny + at.nx * u * half, z + h * v),
          new Vector3(-at.nx, -at.ny, 0),
          2,
        )
        if (!hit || Math.abs(hit.distance - 1) > most) {
          return false
        }
      }
    }
    return true
  }
}
const PATCH = ['#e8d24a', '#e86a4a', '#d65a8f', '#f1ece0', '#8a6fd0', '#5a8ad8', '#e89a3a', '#d8453a']
