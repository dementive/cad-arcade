/*
 * What happens where nobody built: country. The biome map says which (see biomes/map.ts). First the big things in the landscape, each where it has the most room; then the shape of
 * the ground, which is one with the ground across the road; then water, which only runs downhill; then what grows there.
 */
import { must, or } from '../../../core/must'
import { along } from '../streets/mapper'
import type { Steps } from '../plan/pace'
import { paddies } from './paddies'
import { Vector3 } from 'three'
import { raycast } from '../../../core/surface'
import type { Biome } from '../biomes/biome'
import type { Model } from '../biomes/kits'
import type { Country } from '../biomes/map'
import { type Form, FORMS, HIGH, RELIEF, smooth } from '../biomes/relief'
import { noise } from '../biomes/soil'
import { LAKES, WONDERS } from '../biomes/words'
import type { Mayor } from '../plan/build'
import { contours, edt, type Field, type P2, type Plateau, resample, type Rng } from '../streets/grid'
import * as G from './flora'
import { type Kit, SMOOTH } from '../render/kit'
import { outline, type Pond, type Sheet, shoreOf } from './land'
import type { IconName } from '../../../core/icons'
import { TAU } from '../sim/geom'
const mixed = (a: number, b: number, t: number) => a + (b - a) * t
const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}

/** A form of the ground, water, one of the old sights, or whatever the kit of the biome has to show. */
export type Want = Form | 'lake' | 'giant' | 'arch' | 'henge' | 'geyser' | 'wonder'
const isForm = (want: Want): want is Form => want in FORMS
interface Site {
  x: number
  y: number
  r: number
  zone: Country
  what: Want
  seed: number
  high: number
  t?: Model | undefined
}
/** What a biome is known for, the best first. */
const WANTS: Record<Biome, Array<Want>> = {
  downtown: ['lake', 'giant', 'wonder', 'henge', 'hill', 'wonder', 'lake', 'wonder'],
  alps: ['mount', 'wonder', 'lake', 'wonder', 'mount', 'wonder', 'mount', 'lake'],
  desert: ['mesa', 'wonder', 'lake', 'arch', 'wonder', 'mesa', 'wonder', 'mesa'],
  savanna: ['lake', 'wonder', 'wonder', 'hill', 'wonder', 'lake', 'hill'],
  jungle: ['wonder', 'lake', 'giant', 'wonder', 'hill', 'lake', 'wonder', 'hill'],
  swamp: ['wonder', 'wonder', 'wonder'],
  coast: ['lake', 'wonder', 'wonder', 'lake', 'wonder'],
  blossom: ['terraces', 'wonder', 'lake', 'wonder', 'wonder', 'terraces', 'lake'],
  autumn: ['hill', 'lake', 'wonder', 'wonder', 'henge', 'hill', 'lake'],
  tundra: ['lake', 'berg', 'wonder', 'wonder', 'wonder', 'berg', 'lake'],
  redwood: ['wonder', 'lake', 'wonder', 'wonder'],
  rice: ['hill', 'wonder', 'hill', 'lake', 'wonder'],
  highland: ['lake', 'wonder', 'hill', 'wonder', 'lake', 'wonder'],
  volcano: ['volcano', 'geyser', 'wonder', 'wonder', 'wonder'],
  glow: ['wonder', 'lake', 'wonder', 'hill'],
  swarf: ['heap', 'wonder', 'lake', 'wonder', 'wonder', 'heap', 'heap'],
}
/** The room each takes, at least and at most, as a radius. */
const ROOM: Record<Exclude<Want, 'wonder'>, [number, number]> = {
  mount: [4.2, 11.4],
  volcano: [4.2, 10],
  mesa: [3.4, 8.6],
  hill: [3, 7],
  terraces: [3.4, 8],
  heap: [2.9, 6.6],
  berg: [3.4, 8],
  lake: [2.7, 10],
  giant: [2.5, 5],
  arch: [2.7, 4.8],
  henge: [2.5, 4.2],
  geyser: [2.9, 5.4],
}
/** One of each on the whole part. */
const ONCE = new Set<Want>(['giant', 'henge', 'geyser', 'arch', 'volcano'])
/** How much stone shows on a slope. */
const STONY: Record<Biome, number> = {
  downtown: 0.4,
  alps: 1,
  desert: 0.95,
  savanna: 0.5,
  jungle: 0.5,
  swamp: 0.25,
  coast: 0.4,
  blossom: 0.2,
  autumn: 0.4,
  tundra: 0.8,
  volcano: 0.9,
  glow: 0.9,
  swarf: 0,
  redwood: 0.3,
  rice: 0.1,
  highland: 0.7,
}
const RED = ['#ad6a4c', '#b97a58', '#a05f45', '#c08e68']
const SLICK = 0.1

export interface Wild {
  /** Cell bounds, and the lawn it grows out of. */
  box: Plateau
  z: number
  /** 1 where it may go, 2 where it may if there is a lot of it, 0 where not. */
  open: (n: number) => number
  /** Walls all round: no wind, and more rain. */
  sheltered: boolean
  place: number
  size: string
}

/** Let the free ground of one piece of the part go wild. */
export function* wild(m: Mayor, o: Wild): Steps {
  const { f, level, rng } = m
  const k = level.kit
  const { land, biomes } = level
  const { zones } = biomes
  const { c } = f
  const [bx, by] = [Math.max(0, o.box.x0 - 2), Math.max(0, o.box.y0 - 2)]
  const [w, h] = [Math.min(f.nx, o.box.x1 + 3) - bx, Math.min(f.ny, o.box.y1 + 3) - by]
  const cell = (i: number, j: number) => i + bx + f.nx * (j + by)
  const free = new Uint8Array(w * h)
  // Where the ground was built up level, its edge is a wall, and what lies on it ends before that.
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const n = cell(i, j)
      if (
        (m.occ[n] ?? 0) === 0 &&
        (m.wet[n] ?? 0) === 0 &&
        m.lot[n]! > ((f.lift[n] ?? 0) !== 0 ? 1 : 0.42) &&
        m.roof[n]! > 1.5
      ) {
        free[i + w * j] = o.open(n)
      }
    }
  }
  // A path is hardly wider than a cell, and one that runs across the grid misses some.
  for (const r of m.map.rails) {
    if (r.kind === 'path' && !r.dead && !r.more.tunnel && !r.more.hung) {
      for (let s = 0, e = r.width / 2 + 0.16; s <= r.path.length; s += c / 2) {
        const { x, y, z } = along(r.path, s)
        if (Math.abs(z - o.z) > 0.8) {
          continue
        }
        for (let j = Math.max(0, Math.ceil((y - e - f.oy) / c - 0.5) - by); j < h && f.py(j + by) <= y + e; j++) {
          for (let i = Math.max(0, Math.ceil((x - e - f.ox) / c - 0.5) - bx); i < w && f.px(i + bx) <= x + e; i++) {
            if (Math.hypot(f.px(i + bx) - x, f.py(j + by) - y) < e) {
              free[i + w * j] = 0
            }
          }
        }
      }
    }
  }
  yield
  roomy()
  yield
  const room = edt(free, w, h)
  yield
  for (let i = 0; i < room.length; i++) {
    room[i]! *= c
  }
  // Scraps between houses are gardens, not country.
  {
    const seen = new Uint8Array(w * h)
    for (let s = 0; s < free.length; s++) {
      if ((free[s] ?? 0) === 0 || (seen[s] ?? 0) !== 0) {
        continue
      }
      const all = [s]
      seen[s] = 1
      let wide = 0
      for (let i = 0; i < all.length; i++) {
        const q = all[i]!
        wide = Math.max(wide, room[q]!)
        for (const p of [q - 1, q + 1, q - w, q + w]) {
          if ((free[p] ?? 0) !== 0 && (seen[p] ?? 0) === 0) {
            seen[p] = 1
            all.push(p)
          }
        }
      }
      if (wide < 1.5 || all.length * c * c < 16) {
        for (const q of all) {
          free[q] = 0
          room[q] = 0
        }
      }
    }
  }
  const at = (x: number, y: number) => {
    const [i, j] = [Math.floor((x - f.ox) / c) - bx, Math.floor((y - f.oy) / c) - by]
    return i < 0 || j < 0 || i >= w || j >= h ? 0 : room[i + w * j]!
  }
  yield
  /** Whose ground every four by four cells are, or -1 where two countries mix. */
  const [cw, ch] = [Math.ceil(w / 4), Math.ceil(h / 4)]
  const whose = new Int8Array(cw * ch).fill(-2)
  const zoneOf = (i: number, j: number) => {
    const q = (i >> 2) + cw * (j >> 2)
    if (whose[q]! > -2) {
      return whose[q]!
    }
    let one = -2
    for (const [u, v] of [
      [-2, -2],
      [6, -2],
      [-2, 6],
      [6, 6],
      [2, 2],
    ] as const) {
      const [a, , t] = biomes.blend(f.px((i >> 2) * 4 + u + bx), f.py((j >> 2) * 4 + v + by), o.z)
      if (t > 0.004 || (one >= 0 && a !== one)) {
        one = -1
      } else if (one === -2) {
        one = a
      }
    }
    return (whose[q] = one)
  }

  // ---- places worth something
  const tops: Array<{ v: number; x: number; y: number; zone: number }> = []
  const wide = new Float64Array(zones.length)
  for (let j = 1; j < h; j += 3) {
    for (let i = 1; i < w; i += 3) {
      if (i === 1) {
        yield
      }
      const v = room[i + w * j]!
      if (v <= 0) {
        continue
      }
      const [x, y] = [f.px(i + bx), f.py(j + by)]
      const one = zoneOf(i, j)
      const zone = one >= 0 ? one : biomes.blend(x, y, o.z)[0]
      wide[zone]! += 9 * c * c
      if (v > 1.4) {
        tops.push({ v: v + hash(i, j) * 0.4, x, y, zone })
      }
    }
  }
  if (tops.length === 0) {
    return
  }
  tops.sort((a, b) => b.v - a.v)
  const sites: Array<Site> = []
  const have = m.wonders
  for (const zone of zones) {
    if ((wide[zone.id] ?? 0) === 0) {
      continue
    }
    yield
    const mine = tops.filter((q) => q.zone === zone.id)
    const pack = m.nursery.packs.get(zone.biome)
    const list = m.wants.get(zone.id) ?? [...WANTS[zone.biome]]
    m.wants.set(zone.id, list)
    const show = (pack?.kit.wonders ?? []).filter((t) => t.on === 'flat' || t.on === 'slope') as Array<Model>
    let left = 1 + wide[zone.id]! / 150
    for (const want of list.slice()) {
      if (left < 1) {
        break
      }
      if (ONCE.has(want) && have.has(want)) {
        list.splice(list.indexOf(want), 1)
        continue
      }
      // The biggest that still fits, if it is something to look at.
      const some = want === 'wonder' ? show.filter((t) => !have.has(t.name)).sort((a, b) => b.r - a.r) : [undefined]
      let got = null as Site | null
      for (const t of some) {
        const room: [number, number] | undefined = t
          ? [t.r + 0.7, t.r + 1.3]
          : want === 'wonder'
            ? undefined
            : ROOM[want]
        if (!room) {
          continue
        }
        const [need, most] = room
        for (const q of mine) {
          if (q.v < need) {
            break
          }
          const v = at(q.x, q.y)
          const r = Math.min(most, v)
          // All of it in one country.
          if (
            r < need ||
            biomes.inland(q.x, q.y) < Math.min(r, t ? t.r + 1 : r * 0.8) ||
            sites.some((s) => Math.hypot(s.x - q.x, s.y - q.y) < (s.r + r) * 0.98)
          ) {
            continue
          }
          const over = m.roof[f.at(q.x, q.y)]!
          if (over < (t ? t.h + 0.6 : want === 'mount' ? r : want === 'giant' ? 6 : 3)) {
            continue
          }
          const high = isForm(want) ? Math.min(r * HIGH[want][0], HIGH[want][1], over - 1.5) : 0
          got = { x: q.x, y: q.y, r, zone, what: want, seed: rng.range(0, 90), high, t }
          break
        }
        if (got) {
          break
        }
      }
      if (!got) {
        continue
      }
      sites.push(got)
      have.add(got.t?.name ?? want)
      list.splice(list.indexOf(want), 1)
      left -= 0.5 + got.r / 8
    }
  }

  yield
  /** Something level to stand on: how wide, and how high. */
  const flat = (s: Site) =>
    s.what === 'geyser'
      ? { r: s.r * 0.56, h: 0.42 }
      : s.what === 'henge'
        ? { r: s.r * 0.66, h: 0.5 }
        : s.what === 'giant'
          ? { r: Math.min(2, s.r * 0.4), h: 0.6 }
          : s.what === 'arch'
            ? { r: s.r * 0.7, h: 0.4 }
            : s.t
              ? { r: s.t.r * 0.96, h: 0.22 }
              : null
  // ---- water
  /** Whatever stands somewhere keeps its feet dry: water has as much room as there is up to the nearest of it. A hill may have a spring. */
  const stands = sites
    .filter((s) => s.what !== 'lake' && s.what !== 'mount' && s.what !== 'hill')
    .map((s) => ({ x: s.x, y: s.y, r: Math.max(flat(s)?.r ?? s.r * 0.8, s.t?.r ?? 0) }))
  const bay = (x: number, y: number) =>
    stands.reduce((v, s) => Math.min(v, Math.hypot(s.x - x, s.y - y) - s.r), at(x, y))
  const ponds: Array<Pond> = []
  const pond = (x: number, y: number, r: number, kind: Pond['kind'], z = o.z + SLICK): Pond => {
    // As long as the ground lets it be.
    let [long, way] = [1, rng.range(0, 3.1)]
    for (const e of kind === 'lake' ? [2, 1.7, 1.45, 1.25] : [1.4, 1.2]) {
      for (let i = 0; i < 12 && long === 1; i++) {
        const a = way + (i / 12) * Math.PI
        let ok = true
        for (const t of [-1, -0.7, 0.7, 1]) {
          const [u, v] = [x + Math.cos(a) * r * e * t, y + Math.sin(a) * r * e * t]
          if (
            at(u, v) < r * (Math.abs(t) > 0.8 ? 0.42 : 1) + 1 ||
            sites.some((s) => s.what !== 'lake' && Math.hypot(s.x - u, s.y - v) < s.r + r * 0.5)
          ) {
            ok = false
          }
        }
        if (ok) {
          long = e
          way = a
        }
      }
    }
    const p: Pond = { x, y, r, long, turn: way, seed: rng.range(0, 6), z, kind }
    ponds.push(p)
    return p
  }
  const mere = new Map<Pond, Country>()
  for (const s of sites) {
    if (s.what === 'lake') {
      mere.set(pond(s.x, s.y, Math.min(s.zone.biome === 'coast' ? 7.4 : 6.2, s.r * 0.62), 'lake'), s.zone)
    }
  }
  const springs = o.sheltered || level.main.z > o.z ? wells(m, o, bay, ponds, pond) : []
  // What comes down from a drain higher up needs somewhere to go.
  for (const w of level.falls) {
    if (
      !w.out ||
      w.top < o.z + 2 ||
      w.bottom > o.z + 1.5 ||
      springs.some((p) => p.z === w.bottom && Math.hypot(p.x - w.a[0], p.y - w.a[1]) < 4)
    ) {
      continue
    }
    const [x, y] = [(w.a[0] + w.b[0]) / 2 + w.out[0] * 1.2, (w.a[1] + w.b[1]) / 2 + w.out[1] * 1.2]
    const r = Math.min(1.5, bay(x, y) * 0.66)
    const wall = {
      x: -w.out[0],
      y: -w.out[1],
      far: 1.3,
      half: Math.min(r * 0.8, Math.max(0.5, Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) / 2 + 0.12)),
    }
    if (
      !(r > 0.8) ||
      ponds.some((p) => shoreOf(p, x, y) < r + 0.8) ||
      !held(f, bay, o.z, x, y, r, wall) ||
      taken(level.kit, x, y, o.z, r, wall)
    ) {
      // No room for a pool: it breaks on stones.
      const [dx, dy] = [w.b[0] - w.a[0], w.b[1] - w.a[1]]
      const n = Math.max(3, Math.round(Math.hypot(dx, dy) / 0.32))
      if (w.bottom > o.z - 0.6 && at(x, y) > 0.7) {
        for (let i = 0; i <= n; i++) {
          G.rock(
            level.kit,
            w.a[0] + (dx * i) / n + w.out[0] * rng.range(0.1, 0.5),
            w.a[1] + (dy * i) / n + w.out[1] * rng.range(0.1, 0.5),
            o.z - 0.03,
            rng.range(0.34, 0.6),
            rng,
            ['#87877f', '#76786f', '#6c7a58'],
          )
        }
      }
      continue
    }
    const p = pond(x, y, r, 'plunge')
    p.long = 1
    p.wall = wall
    shut(level.kit, wall, x, y, o.z, rng)
    w.bottom = p.z
    springs.push(p)
  }

  // Little hot springs round the geyser, each on a level bit of its own.
  const baths: Array<{ x: number; y: number; r: number }> = []
  for (const s of sites) {
    if (s.what === 'geyser') {
      for (let i = 0; i < 5; i++) {
        const [a, d] = [s.seed + i * 1.31, s.r * rng.range(0.6, 0.78)]
        const [x, y] = [s.x + Math.cos(a) * d, s.y + Math.sin(a) * d]
        if (at(x, y) > 1.3) {
          baths.push({ x, y, r: rng.range(0.24, 0.46) })
        }
      }
    }
  }

  yield
  // ---- the shape of the ground
  const lift = new Float32Array(w * h).fill(NaN)
  // Cells make stairs of a slanting edge, and a bank along it would have teeth: the distance to it is smoothed first.
  let soft = room
  for (const d of [1, w, 2, 2 * w]) {
    yield
    const next = Float32Array.from(soft)
    for (let n = 2 * w; n < w * (h - 2); n++) {
      if (room[n]! > 0 && room[n]! < 4) {
        next[n] = (soft[n - d]! + 2 * soft[n]! + soft[n + d]!) / 4
      }
    }
    soft = next
  }
  const shape = (i: number, j: number) => {
    const [x, y, wide_] = [f.px(i + bx), f.py(j + by), soft[i + w * j]!]
    const one = zoneOf(i, j)
    let v = 0
    if (one >= 0) {
      v = RELIEF[zones[one]!.biome](x, y, wide_, m.luck)
    } else {
      const s = biomes.shares(x, y, o.z)
      for (let q = 0; q < zones.length; q++) {
        if (s[q]! > 0.004) {
          v += s[q]! * RELIEF[zones[q]!.biome](x, y, wide_, m.luck)
        }
      }
    }
    for (const s of sites) {
      const [dx, dy] = [x - s.x, y - s.y]
      const d = Math.hypot(dx, dy)
      if (d > s.r * 1.1 + 0.4) {
        continue
      }
      if (isForm(s.what)) {
        v = FORMS[s.what](dx, dy, s.r, s.high, s.seed, v)
      }
      const e = flat(s)
      if (e) {
        v = mixed(
          e.h + (s.what === 'giant' ? 0.25 * (1 - d / s.r) : 0),
          v,
          smooth(e.r, e.r + Math.min(1.8, Math.max(0.6, s.r - e.r)), d),
        )
      }
    }
    for (const q of baths) {
      const d = Math.hypot(x - q.x, y - q.y)
      if (d < q.r * 1.5 + 1.2) {
        v = mixed(0.34, v, smooth(q.r * 1.5 + 0.35, q.r * 1.5 + 1.2, d))
      }
    }
    v = -0.12 + smooth(0.24, 1.6, wide_) * (v + 0.12)
    // Down to the water, and never below it on land.
    let [near, wet] = [9, 0]
    for (const p of ponds) {
      if (Math.hypot(x - p.x, y - p.y) < p.r * p.long * 1.3 + 3.4) {
        const q = shoreOf(p, x, y)
        if (q < near) {
          near = q
          wet = p.z - o.z
        }
      }
    }
    if (near >= 0 && near < 2.8) {
      v = Math.max(mixed(wet + near * 0.2, v, smooth(0.1, 2.8, near)), wet + 0.05 * smooth(0, 0.35, near))
    }
    if (near < 0) {
      v = Math.min(v, Math.max(-0.3, wet + near * 0.42))
    }
    return v
  }
  // Every second cell; those between only where the ground is steep.
  for (let j = 0; j < h; j += 2) {
    yield
    for (let i = 0; i < w; i += 2) {
      if ((free[i + w * j] ?? 0) !== 0) {
        lift[i + w * j] = shape(i, j)
      }
    }
  }
  for (let j = 0; j < h; j++) {
    if (j % 4 === 0) {
      yield
    }
    for (let i = 0; i < w; i++) {
      const n = i + w * j
      if ((free[n] ?? 0) === 0 || (i % 2 === 0 && j % 2 === 0)) {
        continue
      }
      const [i0, i1, j0, j1] = [i & ~1, Math.min(w - 1, (i + 1) & ~1), j & ~1, Math.min(h - 1, (j + 1) & ~1)]
      const [p, q, r, s] = [lift[i0 + w * j0]!, lift[i1 + w * j0]!, lift[i0 + w * j1]!, lift[i1 + w * j1]!]
      const [lo, hi] = [Math.min(p, q, r, s), Math.max(p, q, r, s)]
      lift[n] = !(hi - lo < 0.3) || lo < 0.14 ? shape(i, j) : (p + q + r + s) / 4
    }
  }
  yield
  // Low ground in a swamp stands under water, and no arm of that is too narrow for a boat.
  const pools: Array<{ cells: Array<number>; x: number; y: number; deep: number }> = []
  /** How far it is from the edge of those pools, in units and below 0 in the water: they have no shape that could be worked out. */
  let bank: Float32Array | null = null
  if (zones.some((z) => z.biome === 'swamp' && (wide[z.id] ?? 0) !== 0)) {
    const bog = (n: number) => {
      const [i, j] = [n % w, Math.floor(n / w)]
      const one = zoneOf(i, j)
      return zones[one >= 0 ? one : biomes.blend(f.px(i + bx), f.py(j + by), o.z)[0]]!.biome === 'swamp'
    }
    // The lowest third of it, in big round shapes.
    const deep = new Float32Array(w * h).fill(9)
    const all: Array<number> = []
    for (let n = 0; n < free.length; n++) {
      if ((free[n] ?? 0) === 0 || room[n]! < 1.7) {
        continue
      }
      if (n % 64 === 0) {
        yield
      }
      const [x, y] = [f.px((n % w) + bx), f.py(Math.floor(n / w) + by)]
      if (
        !bog(n) ||
        ponds.some((p) => Math.hypot(x - p.x, y - p.y) < p.r * p.long * 1.3 + 1.6) ||
        sites.some((q) => q.what !== 'lake' && Math.hypot(x - q.x, y - q.y) < q.r * 0.9 + 0.6)
      ) {
        continue
      }
      deep[n] =
        noise(x * 0.09 + m.luck, y * 0.09 + 7) * 0.65 +
        noise(x * 0.21 + 3, y * 0.21 + m.luck) * 0.35 +
        0.3 * smooth(4.5, 1.7, room[n]!)
      all.push(deep[n]!)
    }
    all.sort((p, q) => p - q)
    const mark = all[Math.floor(all.length * 0.5)] ?? 0
    const low = Uint8Array.from(deep, (v) => (v < mark ? 1 : 0))
    yield
    const boat = 0.85 / c
    const core = edt(low, w, h)
    yield
    const off = edt(
      Uint8Array.from(core, (v) => (v > boat ? 0 : 1)),
      w,
      h,
    )
    yield
    const on = Uint8Array.from(off, (v) => (v < boat ? 1 : 0))
    const [out, into] = [
      edt(
        Uint8Array.from(on, (v) => 1 - v),
        w,
        h,
      ),
      edt(on, w, h),
    ]
    yield
    bank = Float32Array.from(on, (v, n) => (v !== 0 ? 0.5 - Math.min(40, into[n]!) : Math.min(40, out[n]!) - 0.5) * c)
    // Round off what the cells left square.
    for (let pass = 0; pass < 2; pass++) {
      for (const [d, len] of [
        [1, w],
        [w, h],
      ] as const) {
        const was = bank.slice()
        for (let n = 0; n < was.length; n++) {
          const q = d === 1 ? n % w : Math.floor(n / w)
          if (q > 1 && q < len - 2) {
            bank[n] = (was[n - 2 * d]! + was[n - d]! * 2 + was[n]! * 2 + was[n + d]! * 2 + was[n + 2 * d]!) / 8
          }
        }
        yield
      }
    }
    const seen = new Uint8Array(w * h)
    for (let s = 0; s < bank.length; s++) {
      if ((seen[s] ?? 0) !== 0 || bank[s]! >= 0) {
        continue
      }
      const all = [s]
      seen[s] = 1
      for (let q = 0; q < all.length; q++) {
        for (const p of [all[q]! - 1, all[q]! + 1, all[q]! - w, all[q]! + w]) {
          if (bank[p]! < 0 && (seen[p] ?? 0) === 0) {
            seen[p] = 1
            all.push(p)
          }
        }
      }
      if (all.length * c * c < 9) {
        for (const n of all) {
          bank[n] = 0.05
        }
        continue
      }
      const best = all.reduce((p, q) => (must(bank, 'bank')[q]! < must(bank, 'bank')[p]! ? q : p))
      pools.push({ cells: all, x: f.px((best % w) + bx), y: f.py(Math.floor(best / w) + by), deep: -0.3 })
    }
    for (let n = 0; n < lift.length; n++) {
      if ((free[n] ?? 0) !== 0) {
        const d = bank[n]!
        if (d < 0) {
          lift[n] = Math.max(-0.3, SLICK + d * 0.42)
        } else if (d < 2.2) {
          lift[n] = Math.max(mixed(SLICK + d * 0.2, lift[n]!, smooth(0.1, 2.2, d)), SLICK + 0.05 * smooth(0, 0.35, d))
        }
      }
    }
    if (pools.length === 0) {
      bank = null
    }
  }
  const height = (x: number, y: number) => {
    const [u, v] = [(x - f.ox) / c - 0.5 - bx, (y - f.oy) / c - 0.5 - by]
    const [i, j] = [Math.floor(u), Math.floor(v)]
    if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) {
      return NaN
    }
    const [a, b, n] = [u - i, v - j, i + w * j]
    return (lift[n]! * (1 - a) + lift[n + 1]! * a) * (1 - b) + (lift[n + w]! * (1 - a) + lift[n + w + 1]! * a) * b
  }

  yield
  // ---- streams: from high up to the nearest water, cutting their own bed
  const beds: Array<{ path: Array<[number, number, number]>; half: Array<number> }> = []
  /** `out`: it comes out of a pool, as wide as it goes on, instead of starting as a trickle. */
  function run(
    from: P2,
    to: Pond,
    wide: number,
    keep: Array<Pond> = [],
    out = false,
  ): Array<[number, number, number]> | null {
    for (let t = 0; t < 14; t++) {
      const [w1, amp] = [rng.range(0, 6), rng.range(0.4, 1.7) * (1 - t / 16)]
      const [dx, dy] = [to.x - from[0], to.y - from[1]]
      const len = Math.hypot(dx, dy)
      const pts = resample(
        Array.from({ length: Math.ceil(len / 0.4) + 1 }, (_, i, l = Math.ceil(len / 0.4)): P2 => {
          const q = i / l
          const side = Math.sin(q * len * 0.55 + w1) * amp * Math.sin(Math.PI * Math.min(1, q * 1.15))
          return [from[0] + dx * q - (dy / len) * side, from[1] + dy * q + (dx / len) * side]
        }),
        0.3,
      )
      const end = pts.findIndex(([x, y]) => shoreOf(to, x, y) < -0.35)
      const way = end > 0 ? pts.slice(0, end + 1) : pts
      if (
        way.length < 6 ||
        way.some(([x, y], i) => i > 2 && bay(x, y) < wide + 0.75) ||
        way.some(([x, y]) => keep.some((p) => p !== to && shoreOf(p, x, y) < 0.8))
      ) {
        continue
      }
      let z = Infinity
      const path = way.map(([x, y]): [number, number, number] => {
        z = Math.max(to.z - o.z + 0.012, Math.min(z - 0.006, height(x, y) - 0.1))
        return [x, y, z]
      })
      const half = path.map(
        (_, i) =>
          wide *
          (out
            ? 0.85 + 0.15 * smooth(0, 0.5, i / path.length)
            : (0.55 + 0.45 * smooth(0, 0.5, i / path.length)) * smooth(-1.5, 4, i)),
      )
      // The bed: down to the water, and banks a little above it.
      const near = (a: 0 | 1, end: 1 | -1) =>
        (end * Math.max(...path.map((q) => end * q[a])) + end * (wide + 2) - (a !== 0 ? f.oy : f.ox)) / c -
        (a !== 0 ? by : bx)
      for (let j = Math.max(0, Math.floor(near(1, -1))); j < Math.min(h, near(1, 1)); j++) {
        for (let i = Math.max(0, Math.floor(near(0, -1))); i < Math.min(w, near(0, 1)); i++) {
          const n = i + w * j
          if ((free[n] ?? 0) === 0) {
            continue
          }
          const [x, y] = [f.px(i + bx), f.py(j + by)]
          let [best, bz, bw] = [2.2, 0, 0]
          for (let q = 0; q < path.length; q++) {
            const e = Math.hypot(path[q]![0] - x, path[q]![1] - y) - half[q]!
            if (e < best) {
              best = e
              bz = path[q]![2]
              bw = half[q]!
            }
          }
          if (best >= 1.6 || bw === 0) {
            continue
          }
          // Through the rim of a pool it cuts, but it builds no banks in the water.
          if (
            best >= 0 &&
            ponds.some((p) => Math.hypot(x - p.x, y - p.y) < p.r * p.long * 1.3 + 1 && shoreOf(p, x, y) < 0.06)
          ) {
            continue
          }
          lift[n] =
            best < 0
              ? Math.min(lift[n]!, bz + Math.max(-0.16, best * 0.7))
              : Math.max(
                  mixed(bz + best * 0.34, lift[n]!, smooth(0.1, 1.6, best)),
                  Math.min(bz + 0.05 * smooth(0, 0.3, best), bz + best),
                )
        }
      }
      beds.push({ path, half })
      land.streams.push({ path: path.map(([x, y, q]) => [x, y, o.z + q]), half })
      return path
    }
    return null
  }
  const lake = ponds.filter((p) => p.kind === 'lake')
  for (const s of sites) {
    if (s.what === 'mount' || s.what === 'hill') {
      const to = lake.map((p) => ({ p, d: Math.hypot(p.x - s.x, p.y - s.y) })).sort((a, b) => a.d - b.d)[0]
      if (!to || to.d > s.r * 2 + 16) {
        continue
      }
      const a = Math.atan2(to.p.y - s.y, to.p.x - s.x)
      for (const q of [0, 0.3, -0.3]) {
        if (run([s.x + Math.cos(a + q) * s.r * 0.34, s.y + Math.sin(a + q) * s.r * 0.34], to.p, 0.4, ponds)) {
          break
        }
      }
    }
  }
  for (const s of springs) {
    const to = lake
      .map((p) => ({ p, d: Math.hypot(p.x - s.x, p.y - s.y) }))
      .filter((v) => v.d < 34)
      .sort((a, b) => a.d - b.d)[0]
    if (!to) {
      continue
    }
    const a = Math.atan2(to.p.y - s.y, to.p.x - s.x)
    let d = 0
    while (d < s.r * 1.4 && shoreOf(s, s.x + Math.cos(a) * (d + 0.25), s.y + Math.sin(a) * (d + 0.25)) < 0) {
      d += 0.05
    }
    run(
      [s.x + Math.cos(a) * d, s.y + Math.sin(a) * d],
      to.p,
      0.32,
      ponds.filter((p) => p !== s),
      true,
    )
  }
  // A lake that nothing runs into yet has a brook from the nearest hill.
  for (const p of lake) {
    if (beds.some((b) => shoreOf(p, b.path[b.path.length - 1]![0], b.path[b.path.length - 1]![1]) < 0.2)) {
      continue
    }
    let best: { q: P2; v: number } | null = null
    for (let i = 0; i < 60; i++) {
      const [a, d] = [rng.range(0, TAU), rng.range(p.r + 2.4, p.r * p.long + 9)]
      const q: P2 = [p.x + Math.cos(a) * d, p.y + Math.sin(a) * d]
      const v = height(...q)
      if (v > 0.55 && at(...q) > 1.2 && shoreOf(p, ...q) > 2 && (!best || v > best.v)) {
        best = { q, v }
      }
    }
    if (best && run(best.q, p, 0.3, ponds)) {
      G.rocks(k, best.q[0], best.q[1], o.z + height(...best.q) - 0.05, 0.6, rng)
    }
  }

  // Where water tumbles down, stones on both sides: they hide the corners of the ground, and it looks wetter.
  for (const { path, half } of beds) {
    for (let i = 2, last = -9; i < path.length - 2; i++) {
      const [[x0, y0, z0], [x, y, q], [x1, y1, z1]] = [path[i - 1]!, path[i]!, path[i + 1]!]
      const l = or(Math.hypot(x1 - x0, y1 - y0), 1)
      if ((z0 - z1) / l < 0.3 || i - last < 2) {
        continue
      }
      last = i
      for (const side of [-1, 1]) {
        const e = half[i]! + rng.range(0.1, 0.2)
        const [u, v] = [x - ((y1 - y0) / l) * e * side, y + ((x1 - x0) / l) * e * side]
        G.rock(k, u, v, o.z + Math.min(q + 0.02, or(height(u, v), q)) - 0.06, rng.range(0.3, 0.52), rng, [
          '#87877f',
          '#76786f',
          '#9a978d',
        ])
      }
    }
  }
  yield
  land.ponds.push(...ponds)
  const reach = beds.map((b) => {
    const [xs, ys] = [b.path.map((q) => q[0]), b.path.map((q) => q[1])]
    return [Math.min(...xs) - 3, Math.max(...xs) + 3, Math.min(...ys) - 3, Math.max(...ys) + 3]
  })
  const dry = (x: number, y: number) => {
    let d = 9
    for (const p of ponds) {
      if (Math.hypot(p.x - x, p.y - y) < p.r * p.long * 1.3 + 4) {
        d = Math.min(d, shoreOf(p, x, y))
      }
    }
    beds.forEach((b, i) => {
      const r = reach[i]!
      if (x > r[0]! && x < r[1]! && y > r[2]! && y < r[3]!) {
        b.path.forEach((q, e) => {
          d = Math.min(d, Math.hypot(q[0] - x, q[1] - y) - b.half[e]!)
        })
      }
    })
    if (bank) {
      const [i, j] = [Math.floor((x - f.ox) / c) - bx, Math.floor((y - f.oy) / c) - by]
      if (i >= 0 && j >= 0 && i < w && j < h) {
        d = Math.min(d, bank[i + w * j]!)
      }
    }
    return d
  }
  // It is drawn in squares of two cells, and of one by the water and where it is steep. What falls between the corners lies on the line from one to the next, for whoever stands there too.
  const step = 2
  const small = new Int8Array(w * h).fill(-1)
  const get = (i: number, j: number) => {
    const v = i < 0 || j < 0 || i >= w || j >= h ? NaN : lift[i + w * j]!
    return Number.isNaN(v) ? sunk : v
  }
  // Under the lawn, and under the metal where the lawn ends.
  const sunk = -0.45
  const fine = (i: number, j: number) => {
    if (i < 0 || j < 0 || i + step >= w || j + step >= h) {
      return false
    }
    const n = i + w * j
    if (small[n]! >= 0) {
      return small[n] === 1
    }
    let v =
      (free[n] ?? 0) !== 0 ||
      (free[n + step] ?? 0) !== 0 ||
      (free[n + w * step] ?? 0) !== 0 ||
      (free[n + step + w * step] ?? 0) !== 0
    if (v) {
      const all = [lift[n]!, lift[n + step]!, lift[n + w * step]!, lift[n + step + w * step]!]
      v = Math.max(...all) - Math.min(...all) > 0.4 || Math.abs(dry(f.px(i + 1 + bx), f.py(j + 1 + by)) - 0.1) < 0.7
    }
    small[n] = v ? 1 : 0
    return v
  }
  for (let j = 0; j + step < h; j += step) {
    for (let i = 0; i + step < w; i += step) {
      if (i === 0) {
        yield
      }
      if (fine(i, j)) {
        continue
      }
      const [a, b, d, e] = [get(i, j), get(i + step, j), get(i + step, j + step), get(i, j + step)]
      const set = (x: number, y: number, v: number) => {
        if ((free[x + w * y] ?? 0) !== 0) {
          lift[x + w * y] = v
        }
      }
      const [s_, e_, n_, w_] = [fine(i, j - step), fine(i + step, j), fine(i, j + step), fine(i - step, j)]
      if (!s_) {
        set(i + 1, j, (a + b) / 2)
      }
      if (!w_) {
        set(i, j + 1, (a + e) / 2)
      }
      if (!s_ && !e_ && !n_ && !w_) {
        set(i + 1, j + 1, Math.abs(a - d) < Math.abs(b - e) ? (a + d) / 2 : (b + e) / 2)
      }
    }
  }

  yield
  // ---- now it is there: say so, and draw it
  for (let n = 0; n < free.length; n++) {
    if ((free[n] ?? 0) !== 0) {
      const q = cell(n % w, Math.floor(n / w))
      land.top[q] = o.z + lift[n]!
      m.occ[q] = 1
    }
  }
  land.sheets.push(yield* sheet())
  yield
  for (const p of ponds) {
    const loops = [outline(p, 0)]
    const wide_ = [outline(p, p.kind === 'plunge' ? 0.5 : 0.45)]
    const cells: Array<number> = []
    const far = p.r * p.long * 1.3
    for (let y = p.y - far; y <= p.y + far; y += c) {
      for (let x = p.x - far; x <= p.x + far; x += c) {
        if (shoreOf(p, x, y) < 0) {
          const n = f.at(x, y)
          if (n >= 0) {
            cells.push(n)
            m.wet[n] = 1
          }
        }
      }
    }
    if (p.kind === 'lake') {
      level.waters.push({
        loops,
        wide: wide_,
        z: p.z,
        area: cells.length * c * c,
        center: [p.x, p.y],
        river: false,
        plateau: f.plateauAt(p.x, p.y),
        cells,
      })
    } else {
      level.moats.push({ loops, wide: wide_, z: p.z })
    }
  }
  for (const q of pools) {
    yield
    const [is, js] = [q.cells.map((n) => n % w), q.cells.map((n) => Math.floor(n / w))]
    const [i0 = 0, i1 = 0, j0 = 0, j1 = 0] = [is, js].flatMap((l) => [
      l.reduce((a, b) => Math.min(a, b)),
      l.reduce((a, b) => Math.max(a, b)),
    ])
    const own = new Set(q.cells)
    // Another pool close by is not this one.
    const near = (over: number) =>
      contours(
        f,
        (n) => {
          const [i, j] = [(n % f.nx) - bx, Math.floor(n / f.nx) - by]
          const e = i + w * j
          return i < 0 || j < 0 || i >= w || j >= h
            ? -1
            : own.has(e) || must(bank, 'bank')[e]! >= 0
              ? over - must(bank, 'bank')[e]!
              : -0.2
        },
        0,
        { ...o.box, x0: i0 + bx - 4, x1: i1 + bx + 4, y0: j0 + by - 4, y1: j1 + by + 4 },
      ).filter((l) => l.length > 5)
    // Drawn a little under its banks.
    const [loops, wide] = [near(0), near(0.4)]
    const cells = q.cells.map((n) => cell(n % w, Math.floor(n / w)))
    for (const n of cells) {
      m.wet[n] = 1
    }
    const area = cells.length * c * c
    if (area > 14) {
      level.waters.push({
        loops,
        wide,
        z: o.z + SLICK,
        area,
        center: [q.x, q.y],
        river: false,
        plateau: f.plateauAt(q.x, q.y),
        cells,
      })
    } else {
      level.moats.push({ loops, wide, z: o.z + SLICK })
    }
  }
  yield
  // Rice wants level ground. It keeps off the water, and leaves whatever people come to see where it is.
  const fields = yield* paddies(m, {
    w,
    h,
    bx,
    by,
    z: Float32Array.from(lift, (v) => o.z + v),
    free: Uint8Array.from(free, (v, n) => {
      if (v === 0 || room[n]! < 0.7) {
        return 0
      }
      const [x, y] = [f.px((n % w) + bx), f.py(Math.floor(n / w) + by)]
      return dry(x, y) > 1.3 && stands.every((s) => Math.hypot(s.x - x, s.y - y) > s.r + 0.9) ? 1 : 0
    }),
    foot: (x, y) => {
      const z = height(x, y)
      return !Number.isNaN(z) ? o.z + z : o.z
    },
  })
  yield
  wonders()
  yield
  yield* m.nursery.grow(soil())
  return

  /** Lawns behind houses stay lawns, unless they are so big that nobody would mow them. */
  function roomy() {
    const wide = 2.5 / c
    const d = edt(free, w, h)
    const rest = Uint8Array.from(d, (v) => (v >= wide ? 0 : 1))
    const near = edt(rest, w, h)
    for (let n = 0; n < free.length; n++) {
      if (free[n] === 2) {
        free[n] = near[n]! < wide || (rest[n] ?? 0) === 0 ? 1 : 0
      }
    }
  }

  function* sheet(): Steps<Sheet> {
    const s: Sheet = { pos: [], nor: [], mix: [], index: [], low: o.z + 0.3 }
    const id = new Int32Array(w * h).fill(-1)
    const corner = (i: number, j: number) => {
      const n = i + w * j
      if (id[n]! >= 0) {
        return id[n]!
      }
      const [x, y] = [f.px(i + bx), f.py(j + by)]
      const v = get(i, j)
      const [gx, gy] = [(get(i - 2, j) - get(i + 2, j)) / (4 * c), (get(i, j - 2) - get(i, j + 2)) / (4 * c)]
      const l = Math.hypot(gx, gy, 1)
      s.pos.push(x, y, o.z + v)
      s.nor.push(gx / l, gy / l, 1 / l)
      let [snow, stone, stony] = [0, 0, 0]
      const one = zoneOf(i, j)
      if (one >= 0) {
        stony = STONY[zones[one]!.biome]
      } else {
        const q = biomes.shares(x, y, o.z)
        for (let e = 0; e < zones.length; e++) {
          stony += q[e]! * STONY[zones[e]!.biome]
        }
      }
      for (const e of sites) {
        const d = Math.hypot(x - e.x, y - e.y) / e.r
        if (d > 1.05) {
          continue
        }
        if (e.what === 'mount') {
          snow = Math.max(snow, smooth(0.3, 0.55, v / e.high))
          stone = Math.max(stone, 0.4 * smooth(0.12, 0.3, v / e.high))
        } else if (e.what === 'berg') {
          snow = Math.max(snow, smooth(0.35, 0.6, v / e.high))
        } else if (e.what === 'mesa') {
          stone = Math.max(stone, 0.3 * smooth(0.95, 0.75, d))
        } else if (e.what === 'volcano') {
          stone = Math.max(stone, 0.5 * smooth(0.6, 0.35, d))
        }
      }
      // At the edge it is the lawn next door.
      const e = 1 - smooth(1.5, 0.35, room[n]!)
      s.mix.push(smooth(1.15, 0.3, dry(x, y)) * e, snow * e, stone * e, stony * smooth(0.5, 1.4, room[n]!))
      return (id[n] = s.pos.length / 3 - 1)
    }
    for (let j = 0; j + step < h; j += step) {
      for (let i = 0; i + step < w; i += step) {
        if (i === 0) {
          yield
        }
        if (
          (free[i + w * j] ?? 0) === 0 &&
          (free[i + step + w * j] ?? 0) === 0 &&
          (free[i + w * (j + step)] ?? 0) === 0 &&
          (free[i + step + w * (j + step)] ?? 0) === 0
        ) {
          continue
        }
        const [a, b, d, e] = [corner(i, j), corner(i + step, j), corner(i + step, j + step), corner(i, j + step)]
        // By the water every cell counts; next to that, all the way round from the middle, so that no gap opens between the two.
        const own = fine(i, j)
        const [s_, e_, n_, w_] = [fine(i, j - step), fine(i + step, j), fine(i, j + step), fine(i - step, j)]
        if (own || s_ || e_ || n_ || w_) {
          const ring = [
            a,
            ...(own || s_ ? [corner(i + 1, j)] : []),
            b,
            ...(own || e_ ? [corner(i + step, j + 1)] : []),
            d,
            ...(own || n_ ? [corner(i + 1, j + step)] : []),
            e,
            ...(own || w_ ? [corner(i, j + 1)] : []),
          ]
          const mid = corner(i + 1, j + 1)
          ring.forEach((q, t) => s.index.push(mid, q, ring[(t + 1) % ring.length]!))
          continue
        }
        // Along the shorter diagonal, so ridges stay ridges.
        if (Math.abs(get(i, j) - get(i + step, j + step)) < Math.abs(get(i + step, j) - get(i, j + step))) {
          s.index.push(a, b, d, a, d, e)
        } else {
          s.index.push(a, b, e, b, d, e)
        }
      }
    }
    return s
  }

  /** The ground as the nursery wants to know it. */
  function soil() {
    const list: Array<number> = []
    for (let n = 0; n < free.length; n++) {
      if ((free[n] ?? 0) !== 0 && room[n]! > 0.35 && (fields?.[n] ?? 0) === 0) {
        list.push(n)
      }
    }
    const busy = fields?.slice() ?? new Uint8Array(w * h)
    // Keep off the middle of whatever people come to look at, and off the ice.
    const keep = (x: number, y: number, r: number) => {
      for (let j = Math.max(0, Math.floor((y - r - f.oy) / c) - by); j < h && f.py(j + by) < y + r; j++) {
        for (let i = Math.max(0, Math.floor((x - r - f.ox) / c) - bx); i < w && f.px(i + bx) < x + r; i++) {
          if (Math.hypot(f.px(i + bx) - x, f.py(j + by) - y) < r) {
            busy[i + w * j] = 1
          }
        }
      }
    }
    for (const s of sites) {
      if (s.what !== 'lake') {
        keep(
          s.x,
          s.y,
          s.t
            ? s.t.r + 0.9
            : s.what === 'mount'
              ? s.r * 0.36
              : s.what === 'volcano'
                ? s.r * 0.55
                : s.what === 'geyser'
                  ? s.r * 0.52
                  : s.what === 'giant'
                    ? 1.7
                    : s.what === 'henge'
                      ? s.r * 0.72
                      : s.what === 'arch'
                        ? s.r * 0.62
                        : s.what === 'heap'
                          ? s.r * 0.3
                          : 0,
        )
      }
    }
    const steep = (x: number, y: number) => {
      const g = (a: number, b: number) => (Number.isNaN(a) || Number.isNaN(b) ? 0 : a - b)
      return Math.hypot(g(height(x + c, y), height(x - c, y)), g(height(x, y + c), height(x, y - c))) / (2 * c)
    }
    return {
      area: list.length * c * c,
      water: o.z + SLICK,
      spot: () => {
        const n = list[Math.floor(rng.next() * list.length)]!
        return {
          x: f.px((n % w) + bx) + rng.range(-0.12, 0.12),
          y: f.py(Math.floor(n / w) + by) + rng.range(-0.12, 0.12),
          room: room[n]!,
        }
      },
      z: (x: number, y: number) => o.z + or(height(x, y), 0),
      steep,
      dry,
      claim: (x: number, y: number, r: number) => {
        const [i0, j0, i1, j1] = [
          Math.floor((x - r - f.ox) / c) - bx,
          Math.floor((y - r - f.oy) / c) - by,
          Math.floor((x + r - f.ox) / c) - bx,
          Math.floor((y + r - f.oy) / c) - by,
        ]
        for (let j = j0; j <= j1; j++) {
          for (let i = i0; i <= i1; i++) {
            if (i < 0 || j < 0 || i >= w || j >= h || (busy[i + w * j] ?? 0) !== 0) {
              return false
            }
          }
        }
        for (let j = j0; j <= j1; j++) {
          for (let i = i0; i <= i1; i++) {
            busy[i + w * j] = 1
          }
        }
        return true
      },
    }
  }

  // ---- the things people come to see
  function wonders() {
    const big = (
      id: string,
      label: string,
      icon: IconName,
      what: string,
      is: string,
      s: { x: number; y: number; r: number },
      tall: number,
      far: number,
      lift_ = 0.42,
      from: P2 = [0, 0],
    ) => {
      const z = o.z + or(height(s.x, s.y), 0)
      const place = m.place(what, is, s.x, s.y, z, s.r)
      // A hill is its own height already.
      const foot = id === 'mount' || id === 'volcano' || id === 'mesa' ? z - tall * 0.8 : z - 0.1
      m.spot('landmark', s.x, s.y, foot, Math.min(s.r * 0.6, 4), tall, label, { use: 'park', place })
      if (!level.sights.some((q) => q.id === id)) {
        level.sights.push({
          id,
          label,
          icon,
          at: [s.x, s.y, foot + Math.max(0.4, tall * 0.45)],
          from,
          far,
          lift: lift_,
        })
      }
    }
    const mm = (v: number) => m.mm(v)
    for (const s of sites) {
      const z = (dx: number, dy: number) => o.z + or(height(s.x + dx, s.y + dy), 0)
      const first = !level.sights.some((q) => q.id === s.what)
      if (s.t) {
        const a = m.nursery.facing(s.x, s.y)
        m.nursery.put(s.zone, s.t, s.x, s.y, z(0, 0) - 0.02, a)
        const [icon, is] = WONDERS[s.t.name] ?? ['star', 'something to see. Nobody has written it up yet']
        big(
          s.t.name.toLowerCase().replace(/[^a-z]+/g, '-'),
          s.t.name,
          icon,
          `${o.size} of face, level where it had to be`,
          is,
          s,
          s.t.h,
          Math.max(8, s.t.h * 2.5, s.t.r * 4.4),
          0.36,
          [Math.sin(a), -Math.cos(a)],
        )
        level.glows.push({ x: s.x, y: s.y, z: z(0, 0) + 0.6, a: 1.4 })
      }
      if (s.what === 'mount') {
        const y = m.lochs % 2
        if (first) {
          big(
            'mount',
            'Mount Burr',
            'mountains',
            `${o.size} of face, and ${mm(s.r * 2)} mm of it empty`,
            'a mountain. Everything the deburring left behind had to go somewhere',
            s,
            s.high,
            s.r * 4.2,
            0.36,
          )
        } else {
          m.spot(
            'landmark',
            s.x,
            s.y,
            z(0, 0) - s.high * 0.8,
            Math.min(s.r * 0.6, 4),
            s.high,
            ['Mount Backlash', 'Peak Load', 'The Burrhorn', 'Mount Tolerance'][(m.peaks++ + y) % 4],
            { use: 'park', place: o.place },
          )
        }
        k.at(s.x, s.y, z(0, 0), 0.4, 0.5)
          .put('cyl', 0, 0, -0.1, 0.03, 0.03, 0.6, '#d8d2c4')
          .put('box', 0.12, 0, 0.36, 0.22, 0.012, 0.13, '#d8452e')
        land.roosts.push({ x: s.x, y: s.y, z: z(0, 0) + 2, r: s.r * 0.9 })
      }
      if (s.what === 'volcano') {
        // Nearly up to the rim, so that it can be seen from the side as well.
        const lz = o.z + s.high * 0.84 + 0.2
        land.lava.push({ x: s.x, y: s.y, z: lz, r: s.r * 0.26 })
        level.glows.push({ x: s.x, y: s.y, z: lz, a: 5 })
        big(
          'volcano',
          'Mount Chatter',
          'fire',
          `${mm(s.r * 2)} mm across, and it shakes`,
          'a volcano. It rumbles at the pitch of a long end mill',
          { ...s },
          s.high,
          s.r * 3.6,
          0.62,
        )
      }
      if (s.what === 'geyser') {
        const r = s.r * 0.42
        const base = o.z + 0.42
        G.TERRACES.forEach((color, i) => {
          const p: Pond = { x: s.x, y: s.y, r: r * (1 - i * 0.14), long: 1, turn: 0, seed: s.seed, z: 0, kind: 'pond' }
          level.plates.add([outline(p, 0)], base + 0.012 + i * 0.011, color, 0.04, 0, color)
        })
        const p: Pond = { x: s.x, y: s.y, r: r * 0.36, long: 1, turn: 0, seed: s.seed, z: base + 0.075, kind: 'pond' }
        level.moats.push({ loops: [outline(p, 0)], z: p.z })
        land.geysers.push({ x: s.x, y: s.y, z: p.z, high: Math.min(6, 2.2 + s.r * 0.55), every: 38 })
        // Little ones around it, each its own color.
        baths.forEach(({ x, y, r: q }, i) => {
          const low = o.z + height(x, y)
          k.at(x, y, low - 0.05, i, 0.5)
            .put('tube', 0, 0, 0, q * 2.7, q * 2.4, 0.07, '#e4d6ae')
            .put('tube', 0, 0, 0.05, q * 2.1, q * 1.85, 0.035, ['#d8702f', '#d9a04a', '#c9b23c'][i % 3]!)
            .put('tube', 0, 0, 0.07, q * 1.6, q * 1.4, 0.022, ['#3fa7b8', '#4fb48a', '#2f8fb0'][i % 3]!, SMOOTH)
          land.steam.push({ x, y, z: low + 0.1, r: q })
        })
        land.steam.push({ x: s.x, y: s.y, z: p.z, r: p.r })
        for (let i = 0; i < 9; i++) {
          const a = s.seed + i * 2.4
          G.rock(
            k,
            s.x + Math.cos(a) * r * 1.16,
            s.y + Math.sin(a) * r * 1.16,
            z(Math.cos(a) * r * 1.16, Math.sin(a) * r * 1.16),
            rng.range(0.16, 0.34),
            rng,
            ['#cfc3a2', '#bfae86'],
          )
        }
        big(
          'geyser',
          'Old Flood Coolant',
          'drop',
          `a warm spot, ${mm(r * 2)} mm across`,
          'a geyser. It goes off every forty seconds and nobody has found the M9',
          s,
          0.6,
          Math.max(9, s.r * 3),
          0.55,
        )
      }
      if (s.what === 'giant') {
        const h_ = Math.min(10.5, 4.4 + s.r * 0.95, m.roof[f.at(s.x, s.y)]! - 1)
        G.giantTree(k, s.x, s.y, z(0, 0), h_, rng)
        level.glows.push({ x: s.x, y: s.y, z: z(0, 0) + 1, a: 1.6 })
        big(
          'giant',
          'The Old Datum',
          'tree',
          `${o.size} of face with one fixed point`,
          'the oldest tree. Every distance in the city is measured from it',
          s,
          h_,
          h_ * 2.7,
          0.3,
        )
        land.sparks.push({ x: s.x, y: s.y, z: z(0, 0) + 1.6, r: h_ * 0.34 })
        land.roosts.push({ x: s.x, y: s.y, z: z(0, 0) + h_ + 1, r: h_ * 0.6 })
      }
      if (s.what === 'arch') {
        const span = Math.min(4.4, s.r * 0.92)
        G.rockArch(k, (x, y) => o.z + or(height(x, y), 0), s.x, s.y, s.seed, span, rng, RED)
        big(
          'arch',
          'Fillet Arch',
          'hexagon',
          `inside radius ${mm(span * 0.32)} mm`,
          'an arch. No one modeled it; the wind just ran the contour again',
          s,
          span * 0.9,
          span * 4.4,
          0.24,
        )
      }
      if (s.what === 'mesa' && first) {
        big(
          'mesa',
          'Stepdown Canyon',
          'cactus',
          `three steps of ${mm(s.high / 3)} mm`,
          'a mesa. The river did it in one roughing pass and never came back to finish',
          s,
          s.high,
          s.r * 3.4,
          0.4,
        )
      }
      if (s.what === 'terraces' && first) {
        big(
          'terraces',
          'The Stepover',
          'tea-bag',
          `steps of ${mm(0.4)} mm, all of them`,
          'tea terraces. The scallop height is a family secret',
          s,
          s.high,
          s.r * 3.4,
          0.42,
        )
      }
      if (s.what === 'heap' && first) {
        big(
          'heap',
          'Mount Swarf',
          'mountains',
          `${mm(s.high)} mm of chips`,
          'a mountain of chips. It was going to be recycled on Friday',
          s,
          s.high,
          s.r * 3.8,
          0.36,
        )
      }
      if (s.what === 'berg' && first) {
        big(
          'berg',
          'The Cold Start',
          'cube',
          `${mm(s.r * 2)} mm of ice`,
          'a glacier. It feeds at two microns a year and has never missed a shift',
          s,
          s.high,
          s.r * 3.4,
          0.36,
        )
      }
      if (s.what === 'henge') {
        G.henge(k, (x, y) => o.z + or(height(x, y), 0), s.x, s.y, Math.min(2.6, s.r * 0.56), rng)
        big(
          'henge',
          'Gauge Block Henge',
          'hexagon',
          'the flattest spot for miles',
          'gauge blocks, stood on end by people we know nothing about. Still in calibration',
          s,
          1.6,
          Math.max(9, s.r * 3),
          0.42,
        )
      }
      if (s.what === 'hill' && ['jungle', 'autumn'].includes(s.zone.biome)) {
        land.sparks.push({ x: s.x, y: s.y, z: z(0, 0) + 0.6, r: s.r })
      }
    }
    lake.forEach((p) => {
      const zone = mere.get(p)
      const [name = '', icon, is, id] = LAKES[zone?.biome ?? 'downtown'].find(([name]) => !have.has(name)) ?? [
        ['Minimum Quantity Mere', 'Slurry Tarn', 'Coolant Water'][m.lochs % 3],
        'boat',
        'a lake, topped up at every shift change',
        `loch${m.lochs}`,
      ]
      m.lochs++
      have.add(name)
      big(
        id,
        name,
        icon,
        `${mm(p.r * 2 * p.long)} x ${mm(p.r * 2)} mm of flat face`,
        is,
        p,
        0.4,
        Math.max(13, p.r * p.long * 3.1),
        0.42,
      )
      const whale =
        zone && p.r > 3
          ? (m.nursery.packs.get(zone.biome)?.kit.wonders.find((t) => t.on === 'water' && !have.has(t.name)) as
              Model | undefined)
          : undefined
      if (zone && whale && p.r > whale.r + 0.6) {
        have.add(whale.name)
        m.nursery.put(zone, whale, p.x, p.y, p.z, rng.range(0, 6))
        m.spot('landmark', p.x, p.y, p.z, whale.r * 0.7, whale.h, whale.name, {
          use: 'park',
          place: m.place(
            'deep water, by the look of it',
            WONDERS[whale.name]?.[1] ?? 'something in the water',
            p.x,
            p.y,
            p.z,
            whale.r,
          ),
        })
      }
      drain(m, o, p)
    })
    const big_ = [...pools].sort((a, b) => b.cells.length - a.cells.length)[0]
    if (big_ && !have.has('marsh')) {
      have.add('marsh')
      const r = Math.min(8, Math.sqrt((big_.cells.length * c * c) / 3))
      big(
        'marsh',
        'The Sump',
        'paw-print',
        `low ground, ${mm(r * 2)} mm of it`,
        'a swamp. All coolant ends up here, and something in it has teeth on both sides',
        { x: big_.x, y: big_.y, r },
        0.8,
        Math.max(12, r * 3),
        0.42,
      )
    }
    for (const q of pools.slice(0, 6)) {
      land.sparks.push({ x: q.x, y: q.y, z: o.z + 0.6, r: 3 })
    }
  }
}

/** Whether a pool at the foot of a wall keeps its water: room for a bank all round but on the way to the wall, and there the wall itself, right across. */
const held = (
  f: Field,
  at: (x: number, y: number) => number,
  z: number,
  x: number,
  y: number,
  r: number,
  wall: NonNullable<Pond['wall']>,
) => {
  for (let i = 0; i < 32; i++) {
    const [u, v] = [Math.cos((i / 32) * TAU), Math.sin((i / 32) * TAU)]
    const [on, off] = [u * wall.x + v * wall.y, Math.abs(v * wall.x - u * wall.y)]
    if (on > 0 && off * r * 1.2 < wall.half + 0.1) {
      continue
    }
    if (at(x + u * (r * 1.2 + 0.2), y + v * (r * 1.2 + 0.2)) < 0.12) {
      return false
    }
  }
  for (let t = -1; t <= 1; t += 0.25) {
    const [u, v] = [x - wall.y * wall.half * t, y + wall.x * wall.half * t]
    if (![0.4, 0.8].every((e) => f.heightAt(u + wall.x * (wall.far + e), v + wall.y * (wall.far + e)) > z + 0.8)) {
      return false
    }
    for (let d = 0; d < wall.far - 0.75; d += 0.15) {
      if (!(at(u + wall.x * d, v + wall.y * d) > 0)) {
        return false
      }
    }
  }
  return true
}

/** Whether something stands there already: a lamp, a tree along the wall, a bench. */
const taken = (k: Kit, x: number, y: number, z: number, r: number, wall: NonNullable<Pond['wall']>) => {
  for (const b of Object.values(k.bins)) {
    for (let i = 12; i < b.m.length; i += 16) {
      const [dx, dy, h] = [b.m[i]! - x, b.m[i + 1]! - y, b.m[i + 2]! - z]
      if (h < -0.8 || h > 1.5 || Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        continue
      }
      const [on, off] = [dx * wall.x + dy * wall.y, Math.abs(dy * wall.x - dx * wall.y)]
      if (Math.hypot(dx, dy) < r * 1.2 + 0.4 || (on > 0 && on < wall.far + 0.2 && off < wall.half + 0.4)) {
        return true
      }
    }
  }
  return false
}

/** Stones on both sides of the way to the wall: the country stops a little short of any wall, and they close the gap. */
const shut = (k: Kit, wall: NonNullable<Pond['wall']>, x: number, y: number, z: number, rng: Rng) => {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const [u, v, s] =
        i < 4
          ? [side * (wall.half + i * 0.24), rng.range(0.05, 0.3), rng.range(0.34, 0.6) * (1 - i * 0.14)]
          : [side * (wall.half + 0.12), 0.54, 0.44]
      G.rock(k, x + wall.x * (wall.far - v) - wall.y * u, y + wall.y * (wall.far - v) + wall.x * u, z - 0.03, s, rng, [
        '#87877f',
        '#76786f',
        '#6c7a58',
      ])
    }
  }
}

/** Springs high in a wall, each with a pool at its foot. Only where the wall is plain and nothing hangs in the way. */
const wells = (
  m: Mayor,
  o: Wild,
  at: (x: number, y: number) => number,
  ponds: Array<Pond>,
  pond: (x: number, y: number, r: number, kind: Pond['kind']) => Pond,
) => {
  const { f, level, rng } = m
  const out: Array<Pond> = []
  const hung = [
    ...level.spots
      .filter((s) => s.bracket === true || s.kind === 'cliff')
      .map((s) => ({ x: s.x, y: s.y, r: s.r + 1.4 })),
    ...level.lifts.map((l) => ({ x: l.x, y: l.y, r: 2 })),
    ...level.shafts.map((s) => ({ x: s.x, y: s.y, r: s.r + 1.5 })),
  ]
  const tries: Array<{ x: number; y: number; nx: number; ny: number; top: number; score: number }> = []
  for (let y = o.box.y0; y <= o.box.y1; y += 3) {
    for (let x = o.box.x0; x <= o.box.x1; x += 3) {
      const n = x + f.nx * y
      if (o.open(n) === 0 || f.dist[n]! > 0.9 || (m.occ[n] ?? 0) !== 0) {
        continue
      }
      const [px, py] = [f.px(x), f.py(y)]
      let [gx, gy] = [0, 0]
      for (let a = 0; a < TAU; a += 0.5236) {
        if (f.heightAt(px + Math.cos(a) * 1.3, py + Math.sin(a) * 1.3) > o.z + 7) {
          gx += Math.cos(a)
          gy += Math.sin(a)
        }
      }
      const l = Math.hypot(gx, gy)
      if (l < 1.2) {
        continue
      }
      const [nx, ny] = [-gx / l, -gy / l]
      const [cx, cy] = [px + nx * 1.7, py + ny * 1.7]
      if (at(cx, cy) < 1.15 || hung.some((q) => Math.hypot(q.x - px, q.y - py) < q.r + 0.8)) {
        continue
      }
      const over = Math.min(m.roof[f.at(cx, cy)]!, m.roof[n]!) - 1.4
      const wall = f.heightAt(px - nx * 1.6, py - ny * 1.6) - o.z
      const top = Math.min(over, wall - 1.6, 15)
      if (top < 4) {
        continue
      }
      tries.push({ x: px, y: py, nx, ny, top, score: top + at(cx, cy) * 1.4 + rng.range(0, 3) })
    }
  }
  tries.sort((a, b) => b.score - a.score)
  for (const t of tries) {
    if (out.length > 3) {
      break
    }
    if (out.some((q) => Math.hypot(q.x - t.x, q.y - t.y) < 24)) {
      continue
    }
    // The wall itself, where the water comes out and all the way down.
    const from = (h: number, u: number) =>
      raycast(
        m.part,
        new Vector3(t.x + t.nx * 1.5 - t.ny * u, t.y + t.ny * 1.5 + t.nx * u, o.z + h),
        new Vector3(-t.nx, -t.ny, 0),
        4,
      )
    const [a, b, c] = [from(t.top, 0), from(t.top, 0.6), from(t.top, -0.6)]
    if (
      !a ||
      !b ||
      !c ||
      Math.abs(a.normal.z) > 0.1 ||
      Math.abs(b.distance - c.distance) > 0.5 ||
      Math.abs((b.distance + c.distance) / 2 - a.distance) > 0.12
    ) {
      continue
    }
    let clear = true
    for (let h = 0.6; h < t.top && clear; h += 0.8) {
      const q = from(h, 0)
      if (q && q.distance < a.distance - 0.15) {
        clear = false
      }
    }
    if (!clear) {
      continue
    }
    const n = a.normal.clone().setZ(0).normalize()
    const r = Math.min(1.5, at(t.x + n.x * 1.9, t.y + n.y * 1.9) * 0.85)
    const [px, py] = [a.point.x + n.x * (r + 0.35), a.point.y + n.y * (r + 0.35)]
    if (r < 0.9 || ponds.some((p) => shoreOf(p, px, py) < r + 0.8)) {
      continue
    }
    const wall = { x: -n.x, y: -n.y, far: r + 0.35, half: r * 0.6 }
    if (!held(f, at, o.z, px, py, r * 0.78, wall) || taken(level.kit, px, py, o.z, r * 0.78, wall)) {
      continue
    }
    const p = pond(px, py, r * 0.78, 'plunge')
    p.long = 1
    p.wall = wall
    out.push(p)
    G.spring(level.kit, a.point, n, 1.05, rng)
    shut(level.kit, wall, px, py, o.z, rng)
    const [ux, uy] = [-n.y * 0.42, n.x * 0.42]
    const [ex, ey] = [a.point.x + n.x * 0.1, a.point.y + n.y * 0.1]
    level.falls.push({
      a: [ex - ux, ey - uy],
      b: [ex + ux, ey + uy],
      top: a.point.z + 0.08,
      bottom: p.z,
      out: [n.x, n.y],
    })
    level.glows.push({ x: a.point.x + n.x, y: a.point.y + n.y, z: a.point.z - 0.5, a: 1.2 })
    if (!level.sights.some((s) => s.id === 'wallfall')) {
      const place = m.place(
        `wall, ${m.mm(f.heightAt(a.point.x - n.x * 1.4, a.point.y - n.y * 1.4) - o.z)} mm high`,
        'a waterfall. Somebody drilled through into the coolant line, and it was so pretty they left it',
        px,
        py,
        o.z,
        2,
      )
      m.spot('landmark', px, py, o.z, 1.2, 1, 'Through-Spindle Falls', { use: 'park', place })
      level.sights.push({
        id: 'wallfall',
        label: 'Through-Spindle Falls',
        icon: 'drop',
        tone: 'sky',
        at: [px, py, o.z + t.top * 0.42],
        from: [n.x, n.y],
        far: t.top * 1.5 + 4,
        lift: 0.2,
      })
    }
  }
  return out
}

/** A lake near the edge runs off: under the walk in a culvert, and out through the wall. */
const drain = (m: Mayor, o: Wild, p: Pond) => {
  const { f, level } = m
  const k = level.kit
  let best: { a: number; s: number; e: number } | null = null
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU
    const [c, s] = [Math.cos(a), Math.sin(a)]
    let shore = 0
    while (shore < 20 && shoreOf(p, p.x + c * shore, p.y + s * shore) < 0) {
      shore += 0.1
    }
    for (let d = shore; d < shore + 13; d += 0.25) {
      const z = f.heightAt(p.x + c * d, p.y + s * d)
      if (z > o.z - 0.6) {
        if (z > o.z + 0.4) {
          break
        }
        continue
      }
      // Over the edge: a clean drop, all the way.
      const low = Math.max(
        f.heightAt(p.x + c * (d + 1.4), p.y + s * (d + 1.4)),
        f.heightAt(p.x + c * (d + 0.6), p.y + s * (d + 0.6)),
      )
      if (low < o.z - 9 && (!best || d - shore < best.e - best.s)) {
        best = { a, s: shore, e: d }
      }
      break
    }
  }
  if (!best) {
    return
  }
  const [c, s] = [Math.cos(best.a), Math.sin(best.a)]
  const z = o.z - 2.1
  const hit = raycast(m.part, new Vector3(p.x + c * (best.e + 3), p.y + s * (best.e + 3), z), new Vector3(-c, -s, 0), 6)
  if (!hit || Math.abs(hit.normal.z) > 0.08) {
    return
  }
  const n = hit.normal.clone().setZ(0).normalize()
  const q = hit.point
  const wide = 2.6
  if (
    level.spots.some(
      (t) => (t.bracket === true || t.kind === 'cliff') && Math.hypot(t.x - q.x, t.y - q.y) < t.r + wide,
    ) ||
    level.lifts.some((l) => Math.hypot(l.x - q.x, l.y - q.y) < wide)
  ) {
    return
  }
  G.outfall(k, q, n)
  // Its mouth to the water.
  G.culvert(k, p.x + c * (best.s + 0.2), p.y + s * (best.s + 0.2), p.z - 0.02, best.a - Math.PI / 2)
  const [ux, uy] = [-n.y * 0.34, n.x * 0.34]
  const [ex, ey] = [q.x + n.x * 0.42, q.y + n.y * 0.42]
  const low = f.heightAt(q.x + n.x * 1.3, q.y + n.y * 1.3)
  level.falls.push({
    a: [ex - ux, ey - uy],
    b: [ex + ux, ey + uy],
    top: q.z - 0.12,
    bottom: Number.isFinite(low) ? low : Math.max(m.part.min.z - 6, q.z - 26),
    out: [n.x, n.y],
  })
}
