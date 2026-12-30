/** Lays out the town on one piece of ground: its blocks, what each block is for, and the buildings, gardens and people along every street. Regions, the register of buildings and the things beside a street live in regions.ts, registry.ts and streetside.ts. */
import { must, or } from '../../../core/must'
import type { Steps } from './pace'
import { anchor, GRASS, type Mayor, PLAZA, quad, sizeOf, type Spot, type Use } from './build'
import { contours, edt, type P2, type Plateau, pathLength, resample, smoothLoop } from '../streets/grid'
import { drawFind } from '../places/hidden'
import * as G from '../ground/gardens'
import * as H from '../places/houses'
import * as Work from '../places/workplaces'
import { BLOCKS, lamp, MATTE, METAL } from '../render/kit'
import type { Country } from '../biomes/map'
import { LOOK } from '../biomes/soil'
import { pathTo, snap } from '../places/climb'
import { beside, CIRCLE, nearest, type Rail } from '../streets/mapper'
import { wild } from '../ground/nature'
import { facesOf, marks, pave } from '../streets/pave'
import { heightOn, lineSample } from '../streets/roads'
import type { Pt, Use as Job } from '../streets/streetmap'
import { DEEP, HEAD, lineOf, ROAD, type SEdge, WIDTH } from '../streets/streetplan'
import * as S from '../places/structures'
import type { Region } from '../streets/regions'
import { FIELDS, putUp, doorOf, enrol, JOB, ZOOM, local } from '../streets/registry'
import { LANDMARKS, raceway, busStops, yard, carParks, sidewalks } from './streetside'
export type { Region } from '../streets/regions'

export interface Block {
  /** First and last column, first and last row. */
  box: [number, number, number, number]
  id: number
  area: number
  x: number
  y: number
  value: number
  deep: number
  use: Use
  /** Everything in one block shares these. */
  height: number
  terrace: boolean
  angle: number
  /** Whose land it is, and whether that is the middle of town. */
  zone: Country
  town: boolean
  /** So big that it lies in more than one country: then every spot in it goes by its own. */
  vast: boolean
  fronts: Array<Front>
}
/** One side of a street, from the point of view of the block behind it. */
interface Front {
  e: SEdge
  /** 1 is the left of the street's own direction. */ side: number
  s0: number
  s1: number
  rail: Rail
}
/** Which ground is whose: how far everything is from the back of the nearest pavement. Before anything is built. */
export function* prepare(m: Mayor, r: Region): Steps {
  const { f, map } = m
  for (const e of map.net.edges) {
    if (e.region === r.index && !e.tunnel) {
      m.stamp(e.path, lineOf(e.cls))
      yield
    }
  }
  for (const n of map.net.nodes) {
    if (n.region === r.index && (n.kind === 'head' || n.kind === 'round')) {
      m.stamp(
        [
          [n.x, n.y],
          [n.x + 0.02, n.y],
        ],
        n.kind === 'round' ? CIRCLE.kerb + 0.55 : n.arms[0]!.e.cls === 'lane' ? 0.8 : HEAD + WIDTH.street.pave,
      )
    }
  }
  for (const q of map.rails) {
    if (q.kind === 'pavement' && Math.abs(q.path.pts[0]![2] - r.z) < 0.4) {
      const pts = resample(
        q.path.pts.map(([x, y]): P2 => [x, y]),
        q.more.street ? 0.9 : 0.35,
      )
      for (let i = 1; i < pts.length; i++) {
        m.plots.add(
          quad(
            (pts[i]![0] + pts[i - 1]![0]) / 2,
            (pts[i]![1] + pts[i - 1]![1]) / 2,
            Math.atan2(pts[i]![1] - pts[i - 1]![1], pts[i]![0] - pts[i - 1]![0]),
            Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]),
            q.width - 0.09,
          ),
          r.z,
        )
      }
    }
  }
  // Corners are cut rounder than the streets that make them.
  for (const q of map.rails) {
    if (q.kind === 'pavement' && !q.more.street && Math.abs(q.path.pts[0]![2] - r.z) < 0.4) {
      yield
      m.stamp(
        q.path.pts.map(([x, y]): P2 => [x, y]),
        q.width / 2,
      )
    }
  }
  yield
  for (let y = r.box.y0; y <= r.box.y1; y++) {
    for (let x = r.box.x0; x <= r.box.x1; x++) {
      const n = x + f.nx * y
      if (r.inside(n)) {
        m.lot[n] = Math.min(m.road[n]!, f.dist[n]! - 0.12)
      }
    }
  }
  for (const p of r.ps) {
    m.level.served.add(p.id)
  }
}
/** Where a road goes into the ground: an arch in the wall, or under a bank of grass until it is deep enough. */
export const mouths = (m: Mayor) => {
  const { map, level, f } = m
  const k = level.kit
  for (const e of map.net.edges) {
    if (e.tunnel) {
      for (const [n, back] of [
        [e.a, false],
        [e.b, true],
      ] as const) {
        const node = map.net.nodes[n]!
        const at = (s: number, side = 0) => beside(e, back ? e.len - s : s, side)
        const z = (s: number) => heightOn(e.zs, e.at, back ? e.len - s : s) + ROAD
        const [p, q] = [at(0), at(0.6)]
        const a = Math.atan2(q[1] - p[1], q[0] - p[0])
        if (f.heightAt(...at(3)) > node.z + 1.2) {
          const w = snap(m, p[0] - Math.cos(a) * 3, p[1] - Math.sin(a) * 3, node.z + 0.6, Math.cos(a), Math.sin(a), 5)
          if (w) {
            S.portal(k, w, node.z + 0.3, 0.92)
          }
          continue
        }
        // How far until the lawn closes over it.
        let len = 0
        while (len < 14 && z(len) > node.z - DEEP + 0.02) {
          len += 0.4
        }
        for (let s = 0; s < len; s += 0.4) {
          const [x, y] = at(s + 0.2)
          const [x1, y1] = at(s + 0.4)
          const [x0, y0] = at(s)
          const h = z(s) + 0.78 - node.z - 0.07
          k.at(x, y, node.z + 0.07, Math.atan2(y1 - y0, x1 - x0), 0.5)
          if (h < 0.05) {
            break
          }
          k.put('box', 0, 0, 0, 0.42, 1.56, h, s < 0.3 ? '#b5ab99' : '#a89e8c', BLOCKS).put(
            'box',
            0,
            0,
            h,
            0.42,
            1.5,
            0.05,
            '#7f9f4c',
          )
        }
        m.take(quad(...at(len / 2), a, len, 1.7), node.z)
        for (let s = 0; s <= len; s += 0.25) {
          for (const t of [-0.8, 0, 0.8]) {
            const c = f.at(...at(s, t))
            if (c >= 0) {
              m.occ[c] = 1
            }
          }
        }
        // The front of it: dark inside, stone round it.
        k.at(p[0], p[1], node.z + 0.07, a + Math.PI / 2, 0.5)
          .put('box', 0, -0.02, 0.03, 1.3, 0.06, 0.68, '#14161a')
          .put('box', 0, -0.05, 0.71, 1.7, 0.16, 0.2, '#cfc6b3', BLOCKS)
        for (const s of [-1, 1]) {
          k.put('box', s * 0.75, -0.05, 0, 0.2, 0.18, 0.8, '#cfc6b3', BLOCKS)
        }
      }
    }
  }
}
/** Kerbs, blocks, what each block is for, and then lot by lot. */
export function* build(m: Mayor, r: Region, opts: { finds: number }): Steps {
  const { f, level, rng, map } = m
  const k = level.kit
  const z = r.z + 0.11
  const faces = facesOf(map, r.index)
  const mine = map.net.edges.filter((e) => e.region === r.index && !e.tunnel)
  const cells: Array<number> = []
  for (let y = r.box.y0; y <= r.box.y1; y++) {
    for (let x = r.box.x0; x <= r.box.x1; x++) {
      if (r.inside(x + f.nx * y)) {
        cells.push(x + f.nx * y)
      }
    }
  }
  level.plates.add(
    contours(
      f,
      m.laid((n) => (r.inside(n) ? f.dist[n]! - 0.05 : -1)),
      0,
      m.round(r.box),
    ),
    r.z + 0.07,
    r.style === 'oldtown' ? '#b9a489' : '#aaa291',
    r.ps.some((p) => p.step) ? 1.75 : 0.07,
    2,
    '#8f897e',
  )
  yield
  const avenues = pave(m, map, faces, r.z, r.index)
  yield

  // ---- blocks
  const blocks: Array<Block> = []
  const by = new Map<number, Block>()
  const base = 1000 * (r.ps[0]!.id + 1)
  /** Whoever has most of it, and whether anybody else has some. */
  const owner = (all: Array<number>): [Country, boolean] => {
    const has = new Map<number, number>()
    for (let i = 0; i < all.length; i += 24) {
      const a = level.biomes.blend(f.px(all[i]! % f.nx), f.py(Math.floor(all[i]! / f.nx)), r.z)[0]
      has.set(a, (has.get(a) ?? 0) + 1)
    }
    return [level.biomes.zones[[...has].reduce((a, b) => (b[1] > a[1] ? b : a))[0]]!, has.size > 1]
  }
  const grounds: Array<Array<number>> = []
  for (const s of cells) {
    if (m.lot[s]! <= 0.05 || (m.label[s] ?? 0) !== 0) {
      continue
    }
    yield
    const id = base + blocks.length + 1
    const all = [s]
    m.label[s] = id
    for (let i = 0; i < all.length; i++) {
      const n = all[i]!
      for (const q of [n - 1, n + 1, n - f.nx, n + f.nx]) {
        if (r.inside(q) && m.lot[q]! > 0.05 && (m.label[q] ?? 0) === 0) {
          m.label[q] = id
          all.push(q)
        }
      }
    }
    let best = all[0]!
    let [sx, sy] = [0, 0]
    const box: Block['box'] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const n of all) {
      const [u, v] = [n % f.nx, Math.floor(n / f.nx)]
      if (u < box[0]) {
        box[0] = u
      }
      if (u > box[1]) {
        box[1] = u
      }
      if (v < box[2]) {
        box[2] = v
      }
      if (v > box[3]) {
        box[3] = v
      }
      if (m.lot[n]! > m.lot[best]!) {
        best = n
      }
      sx += f.px(n % f.nx)
      sy += f.py(Math.floor(n / f.nx))
    }
    // The middle of the deepest part, not the first deep cell found.
    let [mx, my, mc] = [0, 0, 0]
    for (const n of all) {
      if (m.lot[n]! > m.lot[best]! - 0.3) {
        mx += f.px(n % f.nx)
        my += f.py(Math.floor(n / f.nx))
        mc++
      }
    }
    let [x, y] = [mx / mc, my / mc]
    if (m.label[f.at(x, y)] !== id || m.lot[f.at(x, y)]! < m.lot[best]! * 0.8) {
      ;[x, y] = [f.px(best % f.nx), f.py(Math.floor(best / f.nx))]
    }
    const [zone, more] = owner(all)
    const b: Block = {
      id,
      box,
      zone,
      town: zone.biome === 'downtown',
      vast: all.length * f.c * f.c > 420 && more,
      area: all.length * f.c * f.c,
      x,
      y,
      value: r.value(sx / all.length, sy / all.length),
      deep: m.lot[best]!,
      use: 'houses',
      height: 0,
      terrace: rng.chance(0.45),
      angle: r.angle,
      fronts: [],
    }
    blocks.push(b)
    by.set(id, b)
    grounds.push(all)
  }
  yield
  // The town ends at a street. What that leaves of a country may be too little, and goes to the one next door.
  yield* level.biomes.settle(
    r.z,
    r.box,
    (n) => {
      const b = by.get(m.label[n]!)
      return b && !b.vast ? { id: b.zone.id, town: b.town } : null
    },
    [...r.sites, ...level.spots.filter((s) => s.kind === 'landmark' && s.r > 1.5 && Math.abs(s.z - r.z) < 1.5)],
  )
  avenues()
  blocks.forEach((b, i) => {
    const [zone, more] = owner(grounds[i]!)
    b.zone = zone
    b.town = zone.biome === 'downtown'
    b.vast &&= more
  })
  yield
  // Which street each block looks at.
  for (const e of mine) {
    for (const side of [1, -1]) {
      yield
      let run = null as { id: number; s0: number } | null
      const rail = must(map.paveOf.get(e))[side > 0 ? 0 : 1]
      const end = (s1: number) => {
        if (run && s1 - run.s0 > 1) {
          by.get(run.id)?.fronts.push({ e, side, s0: run.s0, s1, rail })
        }
      }
      for (let s = 0; s <= e.len; s += 0.2) {
        const [x, y] = beside(e, s, side * (lineOf(e.cls) + 0.3))
        const n = f.at(x, y)
        const id = n >= 0 && r.inside(n) ? (m.label[n] ?? 0) : 0
        if (id !== (run?.id ?? 0)) {
          end(s)
          run = id !== 0 ? { id, s0: s } : null
        }
      }
      end(e.len)
    }
  }
  yield
  // ---- land use, by what the land is worth
  if (r.empty) {
    for (const b of blocks) {
      b.use = 'wood'
    }
  }
  const free = new Set(r.empty ? [] : blocks)
  const urban = (b: Block) => b.town && wide(b)
  const take = (use: Use, n: number, test: (b: Block) => boolean, score: (b: Block) => number) => {
    const got: Array<Block> = []
    while (got.length < n) {
      let best: Block | null = null
      let top = -Infinity
      for (const b of free) {
        if (!test(b)) {
          continue
        }
        const s = score(b) - got.reduce((q, o) => q + 26 / (4 + Math.hypot(o.x - b.x, o.y - b.y)), 0)
        if (s > top) {
          top = s
          best = b
        }
      }
      if (!best) {
        break
      }
      best.use = use
      free.delete(best)
      got.push(best)
    }
    return got
  }
  const total = blocks.reduce((n, b) => n + (b.town ? b.area : 0), 0)
  // Thin strips outside the ring are a promenade or a row of houses, never a district.
  const wide = (b: Block) => b.deep > 1.7 && b.area > 22 && b.area < 560 && b.fronts.length > 0
  for (const s of r.sites) {
    const b = by.get(m.label[f.at(s.x, s.y)]!)
    if (b) {
      b.use = 'landmark'
      free.delete(b)
    }
    if (m.kinds.length === 0) {
      continue
    }
    const kind = must(m.kinds.shift())
    const h = kind === 1 || kind === 2 ? 0.34 : 0.9
    level.islands.push({ x: s.x, y: s.y, r: s.r, z: r.z + h, kind })
    level.pads.push({ x: s.x, y: s.y, r: s.r, z: r.z + h, floor: r.z })
    m.keep(s.x, s.y, s.r * 1.06)
  }
  yield
  const city = r.style === 'city' && !r.empty
  // Only the middle of town is a town. Everything else is country, with villages in it.
  const n = blocks.filter(urban).length
  if (city && n > 4) {
    take('square', 1, urban, (b) => b.value * 60 - Math.abs(b.area - 70) * 0.1 - Math.max(0, 3 - b.deep) * 30)
  }
  if (n > 5 && !r.empty) {
    take(
      r.style === 'suburb' ? 'park' : 'market',
      1,
      (b) => urban(b) && b.deep < 5.9 && b.area < 240,
      (b) => b.value * (city ? 18 : 50) - Math.abs(b.area - 60) * 0.12,
    )
  }
  const central = take(
    'park',
    city && n > 26 ? 1 : 0,
    (b) => urban(b) && b.area > 60,
    (b) => b.area * 0.12 - Math.abs(b.value - 0.45) * 60,
  )
  take(
    'park',
    Math.round(n * 0.055) + (n > 4 ? 1 : 0) - central.length,
    urban,
    (b) => rng.range(0, 14) - Math.abs(b.value - 0.18) * 14,
  )
  if (city) {
    let area = 0
    for (const b of [...free].filter(urban).sort((a, c) => c.value - a.value)) {
      if (area > total * 0.11 || b.value < 0.42) {
        break
      }
      b.use = 'downtown'
      free.delete(b)
      area += b.area
    }
    if (r.dirty) {
      const d = r.dirty
      take(
        'industry',
        Math.min(6, Math.round(blocks.filter((b) => wide(b) && (b.town || b.zone.biome === 'swarf')).length * 0.1)),
        (b) => wide(b) && (b.zone.biome === 'swarf' || (b.town && b.value < 0.22)),
        (b) => (b.town ? 0 : 60) - Math.hypot(b.x - d[0], b.y - d[1]) * 0.7,
      )
    }
    if (n > 14) {
      take(
        'site',
        1,
        (b) => b.deep > 2 && b.area < 190 && urban(b),
        (b) => b.value * 40 + rng.range(0, 6),
      )
    }
    if (n > 12) {
      take(
        'graves',
        1,
        (b) => urban(b) && b.area < 170 && b.value < 0.3,
        () => rng.range(0, 9),
      )
    }
    if (n > 6) {
      take(
        'school',
        1,
        (b) => urban(b) && b.value < 0.4,
        (b) => b.value * 10 + rng.range(0, 9),
      )
    }
    area = 0
    for (const b of [...free].filter((q) => q.town && q.deep > 1.2).sort((a, c) => c.value - a.value)) {
      if (area > total * 0.24 || b.value < 0.1) {
        break
      }
      b.use = 'midrise'
      free.delete(b)
      area += b.area
    }
    // The edge of town, on the side away from the works.
    const far = r.dirty
      ? (b: Block) => Math.hypot(b.x - must(r.dirty, 'dirty')[0], b.y - must(r.dirty, 'dirty')[1]) * 0.4 - b.value * 50
      : (b: Block) => -b.value * 60
    const fields = blocks.filter((b) => FIELDS.has(b.zone.biome) && wide(b)).length
    const farms = take(
      'farm',
      Math.round(fields * 0.1),
      (b) => FIELDS.has(b.zone.biome) && wide(b) && b.area < 300 && b.value < 0.12,
      (b) => far(b) + b.area * 0.03,
    )
    if (farms[0]) {
      level.farm ??= [farms[0].x, farms[0].y]
    }
    take(
      'wood',
      Math.round(n * 0.05),
      (b) => urban(b) && b.value < 0.2,
      (b) => far(b) * 0.6 + rng.range(0, 12),
    )
  } else if (r.style === 'oldtown' && !r.empty) {
    for (const b of Array.from(free)) {
      if (b.town) {
        b.use = 'oldtown'
        free.delete(b)
      }
    }
  }
  yield
  // A long leftover nobody could give a street: racing.
  const long = [...free].filter((b) => b.area > 560 && b.deep > 2 && b.deep < 11).sort((a, c) => c.area - a.area)
  if (long[0] && !level.circuit) {
    long[0].use = 'circuit'
    free.delete(long[0])
  }
  for (const b of free) {
    if (!b.town) {
      b.use = 'village'
    }
  }
  for (const b of blocks) {
    b.height = b.use === 'midrise' ? 0.6 * Math.round(rng.range(3, 4.2) + b.value * 4) : rng.range(1.1, 1.3)
  }
  // Round a turning head the green comes up to the pavement.
  const ends = map.net.nodes.filter((n) => n.region === r.index && n.kind === 'head')
  const quiet = (q: number) => {
    const [x, y] = [f.px(q % f.nx), f.py(Math.floor(q / f.nx))]
    return 1.9 * Math.min(1, Math.max(0, ...ends.map((n) => (HEAD + 3.6 - Math.hypot(n.x - x, n.y - y)) / 1.2)))
  }
  /** `side`: only behind the paving along the street (1), or only that paving (-1). */
  // The last cells before a wall or a kerb are too narrow to stand on, but the grass goes on to the end.
  const edge = new Map<number, number>()
  for (const n of cells) {
    if ((m.label[n] ?? 0) === 0) {
      const id = or(or(or(m.label[n - 1] ?? 0, m.label[n + 1] ?? 0), m.label[n - f.nx] ?? 0), m.label[n + f.nx] ?? 0)
      if (id !== 0) {
        edge.set(n, id)
      }
    }
  }
  const lawn = (uses: Array<Use>, inset: number, color: string, side = 0) => {
    const some = blocks.filter((b) => uses.includes(b.use))
    const ids = new Set(some.map((b) => b.id))
    const box = {
      ...r.box,
      x0: Math.min(...some.map((b) => b.box[0])),
      x1: Math.max(...some.map((b) => b.box[1])),
      y0: Math.min(...some.map((b) => b.box[2])),
      y1: Math.max(...some.map((b) => b.box[3])),
    }
    if (ids.size !== 0) {
      level.plates.add(
        contours(
          f,
          m.laid((q) =>
            ids.has((m.label[q] ?? 0) !== 0 ? m.label[q]! : (edge.get(q) ?? 0)) && r.inside(q)
              ? Math.min(
                  m.lot[q]! - inset,
                  side !== 0 ? side * (m.road[q]! - 2.3 + (m.road[q]! < 6 ? quiet(q) : 0)) : 9,
                )
              : -1,
          ),
          0,
          m.round(box),
        ),
        z + 0.016,
        color,
      )
    }
  }
  lawn(['houses', 'school', 'village'], 0.02, '#8dab58')
  yield
  lawn(['park', 'graves', 'circuit'], 0.02, GRASS)
  yield
  lawn(['wood'], 0.02, '#5f8140')
  yield
  lawn(['farm'], 0.02, '#94a656')
  yield
  // Paved along the street, and green behind.
  lawn(['midrise'], 0.02, '#aaa291', -1)
  yield
  lawn(['midrise'], 0.02, GRASS, 1)
  yield
  lawn(['downtown', 'square'], 0.02, '#d9d0bd')
  yield
  lawn(['market'], 0.02, PLAZA)
  yield
  lawn(['landmark'], 0.02, GRASS)
  yield
  for (const s of level.pads) {
    if (Math.abs(s.floor - r.z) < 0.01) {
      level.plates.add(
        [
          Array.from({ length: 48 }, (_, i): P2 => [
            s.x + Math.cos(i * 0.1309) * (s.r + 1.1),
            s.y + Math.sin(i * 0.1309) * (s.r + 1.1),
          ]),
        ],
        z + 0.034,
        PLAZA,
        0,
        0,
      )
    }
  }
  lawn(['industry'], 0.02, '#8e8a82')
  yield
  lawn(['site'], 0.02, '#a08763')
  yield
  lawn(['oldtown'], 0.02, '#b9a488')
  yield

  const ids = map.edgeId
  /** Places a lot of people come out of: they get the zebras. */
  const busy: Array<P2> = []
  let stacks: Array<[number, number, number]> = []
  const o = { x: 0, y: 0, dx: 0, dy: 0 }
  for (const b of blocks) {
    // Square to its longest street, not to the map.
    const q = [...b.fronts].sort((p, s) => s.s1 - s.s0 - (p.s1 - p.s0))[0]
    if (q) {
      lineSample(q.e.path, q.e.at, (q.s0 + q.s1) / 2, o)
      b.angle = Math.atan2(o.dy, o.dx)
    } else {
      b.angle = r.angle
    }
  }
  const claim = (x: number, y: number, a: number, w: number, d: number, need = 0.05) => {
    // A region may be several pieces of ground at one height.
    const p = f.plateaus[f.plateauAt(x, y)]
    return !!p && Math.abs(p.z - r.z) < 0.3 && m.claim(x, y, a, w, d, p, need)
  }
  const rand = (b: Block): P2 => {
    const s = Math.sqrt(b.area) * 1.1
    return [b.x + rng.range(-s, s), b.y + rng.range(-s, s)]
  }
  const own = (b: Block, x: number, y: number) => m.label[f.at(x, y)] === b.id
  const at = (x: number, y: number, a = 0, zoom = 1) => k.at(x, y, z, a, rng.next(), undefined, zoom)
  const spot = (
    kind: Spot['kind'],
    b: Block,
    x: number,
    y: number,
    rad: number,
    h: number,
    name: string,
    more: Partial<Spot> = {},
  ) => m.spot(kind, x, y, z, rad, h, name, { use: b.use, place: r.place, ...more })
  const raise = (x: number, y: number, a: number, zoom: number, put: () => H.Built) => putUp(m, x, y, z, a, zoom, put)
  /** The way from a door to the pavement: slabs. */
  const slabs = (door: P2, a: number, len: number, wide = 0.22) => {
    if (len > 0.1) {
      k.at(door[0] + Math.sin(a) * (len / 2), door[1] - Math.cos(a) * (len / 2), z + 0.016, a, 0.5).put(
        'box',
        0,
        0,
        0,
        wide,
        len,
        0.008,
        '#cfc6b4',
      )
    }
  }
  /** Room for something this big, facing a street of this block. */
  const lotFor = function* (b: Block, w: number, d: number, front: number) {
    for (const q of [...b.fronts].sort(
      (p, s) => (s.e.cls === 'avenue' ? 9 : 0) + s.s1 - s.s0 - (p.e.cls === 'avenue' ? 9 : 0) - (p.s1 - p.s0),
    )) {
      const mid = (q.s0 + q.s1) / 2
      for (let i = 0; i < 24; i++) {
        const s = mid + (i % 2 !== 0 ? 1 : -1) * Math.ceil(i / 2) * 0.6
        if (s - w / 2 < q.s0 - 0.6 || s + w / 2 > q.s1 + 0.6) {
          continue
        }
        const [x, y] = beside(q.e, s, q.side * (lineOf(q.e.cls) + front + d / 2))
        lineSample(q.e.path, q.e.at, s, o)
        const p = f.plateaus[f.plateauAt(x, y)]
        if (p && m.claim(x, y, Math.atan2(o.dy, o.dx), w, d, p, 0, false)) {
          yield { x, y, a: Math.atan2(o.dy, o.dx) + (q.side > 0 ? 0 : Math.PI), q, s }
        }
      }
    }
  }
  /** One of the buildings everybody knows, with its door on a street. */
  const known = (
    b: Block,
    w: number,
    d: number,
    front: number,
    zoom: number,
    put: () => H.Built,
    name: string,
    room: number,
    kind: Spot['kind'] = 'landmark',
  ) => {
    let tries = 0
    for (const p of lotFor(b, w, d, front)) {
      const t = raise(p.x, p.y, p.a, zoom, put)
      if (!t) {
        if (tries++ > 12) {
          return null
        }
        continue
      }
      const door = doorOf(p.x, p.y, p.a, d)
      slabs(door, p.a, front, 0.5)
      spot(kind, b, p.x, p.y, Math.max(w, d) * 0.45, t.h, t.name ?? name, { door, edge: ids.get(p.q.e) })
      enrol(m, {
        use: JOB[b.use] ?? 'office',
        name: t.name ?? name,
        poly: t.poly,
        z,
        height: t.h,
        room,
        door,
        rail: p.q.rail,
      })
      level.glows.push({ x: p.x, y: p.y, z, a: 1.4 })
      return { ...p, ...t, door }
    }
    return null
  }
  /** A round path with ways in from the streets: round a pond, a plaza, a landmark. */
  const circuitOf = (
    b: Block,
    x: number,
    y: number,
    rad: number,
    wide: number,
    kind: 'path' | 'square' = 'path',
    most = 4,
  ) => {
    const gates: Array<{ g: number; rail: Rail; s: number; d: number }> = []
    for (const q of b.fronts) {
      for (const t of [0.5, 0.3, 0.7]) {
        const p = beside(q.e, q.s0 + (q.s1 - q.s0) * t, q.side * (lineOf(q.e.cls) - WIDTH[q.e.cls].pave / 2))
        gates.push({
          g: Math.atan2(p[1] - y, p[0] - x),
          rail: q.rail,
          s: nearest(q.rail.path, ...p).s,
          d: Math.hypot(p[0] - x, p[1] - y),
        })
      }
    }
    gates.sort((p, q) => p.d - q.d)
    const got: Array<{ g: number; node: number }> = []
    const level_ = z + 0.018
    for (const q of gates) {
      if (got.length >= most) {
        break
      }
      if (got.some((t) => Math.abs(((t.g - q.g + 9.42478) % 6.28319) - 3.14159) < 0.8)) {
        continue
      }
      const node = map.walkNode(x + Math.cos(q.g) * rad, y + Math.sin(q.g) * rad, level_)
      if (pathTo(m, node, { from: (t) => t === q.rail, wide: Math.min(wide, 0.5) }) !== null) {
        got.push({ g: q.g, node })
      } else {
        map.drop(node)
      }
    }
    // Out in the country: a long walk from whatever path there is.
    if (got.length === 0 && kind === 'square') {
      for (const g of Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6)
        .map((g) => ({
          g,
          d: Math.min(
            ...map.rails
              .filter((q) => !q.dead && !q.more.tunnel && !q.more.hung)
              .map((q) => nearest(q.path, x + Math.cos(g) * rad, y + Math.sin(g) * rad).d),
          ),
        }))
        .sort((p, q) => p.d - q.d)
        .slice(0, 5)) {
        const node = map.walkNode(x + Math.cos(g.g) * rad, y + Math.sin(g.g) * rad, level_)
        if (pathTo(m, node, { far: 75, wide: Math.min(wide, 0.5) }) !== null) {
          got.push({ g: g.g, node })
          break
        }
        map.drop(node)
      }
    }
    if (got.length === 0) {
      return null
    }
    if (got.length === 1) {
      got.push({
        g: got[0]!.g + Math.PI,
        node: map.walkNode(x - Math.cos(got[0]!.g) * rad, y - Math.sin(got[0]!.g) * rad, level_),
      })
    }
    got.sort((p, q) => p.g - q.g)
    const rails = got.map((p, i) => {
      const q = got[(i + 1) % got.length]!
      const s = (q.g - p.g + 12.56637) % 6.28319 !== 0 ? (q.g - p.g + 12.56637) % 6.28319 : 6.28319
      const n = Math.max(3, Math.ceil((s * rad) / 0.4))
      const pts = Array.from({ length: n + 1 }, (_, j): Pt => [
        x + Math.cos(p.g + (s * j) / n) * rad,
        y + Math.sin(p.g + (s * j) / n) * rad,
        level_,
      ])
      for (let j = 1; j < pts.length; j++) {
        m.take(
          quad(
            (pts[j]![0] + pts[j - 1]![0]) / 2,
            (pts[j]![1] + pts[j - 1]![1]) / 2,
            Math.atan2(pts[j]![1] - pts[j - 1]![1], pts[j]![0] - pts[j - 1]![0]),
            Math.hypot(pts[j]![0] - pts[j - 1]![0], pts[j]![1] - pts[j - 1]![1]),
            wide * 0.9,
          ),
          z,
        )
      }
      return map.rail(p.node, q.node, pts, kind, wide)
    })
    level.plates.strip(
      Array.from({ length: 48 }, (_, i): P2 => [x + Math.cos(i * 0.1309) * rad, y + Math.sin(i * 0.1309) * rad]),
      level_ + 0.003,
      wide / 2,
      0,
      PLAZA,
      true,
    )
    return rails
  }
  /** Trees where there is room left, never on a path. */
  const plant = (b: Block, n: number, lo: number, hi: number, pine = 0.15) => {
    for (let i = 0; i < n; i++) {
      const [x, y] = rand(b)
      const s = rng.range(lo, hi)
      if (own(b, x, y) && claim(x, y, 0, s * 0.42, s * 0.42, 0.12)) {
        m.nursery.tree(x, y, z, s, rng.chance(pine))
      }
    }
  }

  yield
  // ---- the special blocks first
  for (const b of blocks) {
    yield
    const [ca, sa] = [Math.cos(b.angle), Math.sin(b.angle)]
    if (b.use === 'landmark') {
      const s = r.sites.find((q) => own(b, q.x, q.y))
      if (!s) {
        continue
      }
      const rails = circuitOf(b, s.x, s.y, s.r + 0.62, 0.7, 'square')
      const isle = level.islands.find((i) => Math.hypot(i.x - s.x, i.y - s.y) < 0.1)
      if (rails && isle) {
        const g = b.angle - Math.PI / 2
        const door: P2 = [s.x + Math.cos(g) * (s.r + 0.2), s.y + Math.sin(g) * (s.r + 0.2)]
        const rail = rails.reduce((p, q) => (nearest(q.path, ...door).d < nearest(p.path, ...door).d ? q : p))
        enrol(m, {
          use: 'fun',
          name: LANDMARKS[isle.kind ?? 0]!,
          poly: Array.from({ length: 16 }, (_, i): P2 => [
            s.x + Math.cos(i * 0.3927) * s.r * 1.02,
            s.y + Math.sin(i * 0.3927) * s.r * 1.02,
          ]),
          z,
          height: 4,
          room: 160,
          door,
          rail,
        })
        busy.push([s.x, s.y])
      }
      for (let a = 0; a < 6.283; a += 0.42) {
        const [x, y] = [s.x + Math.cos(a) * (s.r + 1.2), s.y + Math.sin(a) * (s.r + 1.2)]
        if (own(b, x, y) && claim(x, y, 0, 0.12, 0.12)) {
          m.lampAt(x, y, z, a + Math.PI, 0.72)
        }
      }
      if (b.area <= 560) {
        plant(b, b.area * 0.9, 0.8, 1.35)
      }
      continue
    }
    if (b.use === 'square') {
      const hall = known(b, 5.4, 3.5, 0.9, 1.35, () => S.townHall(k), 'City Hall', 60)
      if (hall) {
        level.sights.push({
          id: 'hall',
          label: 'City Hall',
          icon: 'bank',
          at: [hall.x, hall.y, z + 2.2],
          from: [Math.sin(hall.a), -Math.cos(hall.a)],
          far: 19,
          lift: 0.36,
        })
      }
      // The rest is a square: a monument with a walk round it.
      const c = clearing(b, 2.2)
      if (c) {
        circuitOf(b, c[0], c[1], 1.7, 0.6, 'square')
        monument(c[0], c[1])
      }
      for (let i = 0; i < 260; i++) {
        const [x, y] = rand(b)
        if (own(b, x, y) && claim(x, y, 0, 0.5, 0.5, 0.2)) {
          if (rng.chance(0.75)) {
            m.nursery.tree(x, y, z, rng.range(0.7, 1))
          } else {
            m.lampAt(x, y, z, rng.range(0, 6))
          }
        }
      }
    }
    if (b.use === 'market') {
      level.market ??= [b.x, b.y]
      if (r.style === 'oldtown') {
        known(b, 4.3, 2.2, 0.5, 1.35, () => Work.church(k, rng), 'Our Lady of Perpetual Rework', 40)
      }
      const c = clearing(b, 2)
      if (c) {
        circuitOf(b, c[0], c[1], 1.6, 0.6, 'square')
        monument(c[0], c[1])
        spot('landmark', b, c[0], c[1], 0.8, 1.7, 'Monument to the First End Mill')
      }
      busy.push([b.x, b.y])
      // Stalls in rows, with room to walk.
      for (let u = -11; u <= 11; u += 1.05) {
        for (let v = -11; v <= 11; v += 1.5) {
          const [x, y] = [b.x + u * ca - v * sa, b.y + u * sa + v * ca]
          if (rng.chance(0.14) || !own(b, x, y) || !claim(x, y, b.angle, 0.74, 0.58, 0.3)) {
            continue
          }
          at(x, y, b.angle)
          const c = rng.pick(['#d9553f', '#3f8f86', '#e3a93c', '#5676b8', '#b25a8e'])
          for (const [p, q] of [
            [-0.27, -0.2],
            [0.27, -0.2],
            [0.27, 0.2],
            [-0.27, 0.2],
          ] as const) {
            k.put('box', p, q, 0, 0.03, 0.03, 0.42, '#7a6248')
          }
          k.put('box', 0, 0, 0.14, 0.5, 0.3, 0.05, rng.pick(['#d98b3a', '#8aa84a', '#c0503c', '#e8cf7a']))
          for (let s = 0; s < 4; s++) {
            k.put('roof', (s - 1.5) * 0.17, 0, 0.42, 0.17, 0.54, 0.16, s % 2 !== 0 ? '#f5efe2' : c, lamp(0.12))
          }
          level.glows.push({ x, y, z, a: 0.5 })
        }
      }
    }
    if (b.use === 'circuit') {
      // Nobody's footpath crosses a race track.
      const open = new Uint8Array(f.nx * f.ny)
      for (let n = 0; n < open.length; n++) {
        open[n] = m.label[n] === b.id && (m.occ[n] ?? 0) === 0 ? 1 : 0
      }
      const clear = edt(open, f.nx, f.ny)
      const loop = contours(
        f,
        (n) => (n >= 0 && (open[n] ?? 0) !== 0 ? Math.min(m.lot[n]!, clear[n]! * f.c) : -1),
        Math.max(1.35, Math.min(b.deep * 0.56, 2.6)),
        r.box,
      )
        .map((l) => smoothLoop(resample(l, 0.4, true), 24))
        .sort((a, c) => pathLength(c, true) - pathLength(a, true))[0]
      if (loop && pathLength(loop, true) > 40) {
        raceway(m, loop, z)
        level.circuit = { path: loop, z: z + 0.05 }
        const [x, y] = loop[0]!
        const [ax, ay] = loop[4]!
        const l = or(Math.hypot(ax - x, ay - y), 1)
        spot('landmark', b, x, y, 2, 1.2, 'Runout Raceway')
        level.sights.push({
          id: 'circuit',
          label: 'Runout Raceway',
          icon: 'flag-checkered',
          at: [x, y, z + 0.6],
          from: [(x - ax) / l, (y - ay) / l],
          far: 17,
          lift: 0.42,
        })
      }
    }
    if (b.use === 'graves') {
      let first = true
      for (let u = -11; u <= 11; u += 0.6) {
        for (let v = -11; v <= 11; v += 0.75) {
          const [x, y] = [b.x + u * ca - v * sa, b.y + u * sa + v * ca]
          if (Math.abs(u) < 0.5 || rng.chance(0.2) || !own(b, x, y) || !claim(x, y, b.angle, 0.26, 0.3, 0.5)) {
            continue
          }
          at(x, y, b.angle + rng.range(-0.08, 0.08))
          const s = rng.next()
          k.put('box', 0, 0, 0, 0.22, 0.07, 0.24, '#b9b8b3')
          if (s < 0.4) {
            k.put('dome', 0, 0, 0.24, 0.22, 0.07, 0.2, '#b9b8b3')
          } else if (s < 0.75) {
            k.put('cyl', 0, 0, 0.1, 0.09, 0.09, 0.34, '#d8b24a', METAL)
          }
          if (rng.chance(0.2)) {
            k.put('ball', 0, -0.13, 0.03, 0.07, 0.07, 0.07, '#ffb04a', lamp(5, 0.2))
          }
          if (first) {
            spot('landmark', b, b.x, b.y, 1.8, 0.5, 'Cemetery of Broken Taps')
          }
          first = false
        }
      }
    }
    if (b.use === 'site') {
      const [w, d, floors] = [rng.range(3, 3.6), rng.range(2.6, 3.2), rng.int(6, 12)]
      const got = known(
        b,
        w,
        d,
        0.8,
        1,
        () => {
          Work.buildingSite(k, w, d, floors, rng)
          return { h: floors * 0.5 }
        },
        'Phase 2 (delayed since Phase 1)',
        20,
      )
      if (got) {
        for (let i = 0; i < 90; i++) {
          const [x, y] = [got.x + rng.range(-4.2, 4.2), got.y + rng.range(-4.2, 4.2)]
          if (!own(b, x, y) || !claim(x, y, 0, 0.75, 0.75, 0.1)) {
            continue
          }
          const h = floors * 0.5 + rng.range(2, 4)
          if (h > m.roofAt(x, y)) {
            continue
          }
          at(x, y)
          Work.craneMast(k, h)
          level.cranes.push({ x, y, z, h })
          break
        }
      }
    }
    if (b.use === 'school') {
      const s = known(b, 4.7, 3.7, 0.5, 1.5, () => S.school(k), 'Tolerance Primary School', 240)
      if (s) {
        busy.push(s.door, s.door)
      }
    }
    if (b.use === 'farm') {
      const got = known(
        b,
        2.9,
        2,
        0.9,
        1.35,
        () => S.barn(k),
        `${rng.pick(['Fillet', 'Burr Hill', 'Lower Datum', 'Old MacMillan'])} Farm`,
        8,
      )
      if (got) {
        for (const u of [2.4, -2.4, 3.2]) {
          const [x, y] = [got.x + u * Math.cos(got.a), got.y + u * Math.sin(got.a)]
          if (own(b, x, y) && claim(x, y, 0, 1.1, 1.1, 0.1)) {
            S.silo(k, x, y, z, 0.42, rng.range(1.8, 2.6))
            break
          }
        }
      }
      // Fields in rows, one crop each, and one for the cows.
      const [fw, fd] = [3.7, 2.5]
      for (let u = -5; u <= 5; u++) {
        for (let v = -6; v <= 6; v++) {
          const [a, c] = [u * (fw + 0.3), v * (fd + 0.3)]
          let [w, d] = [fw, fd]
          const [x, y] = [b.x + a * ca - c * sa, b.y + a * sa + c * ca]
          if (!own(b, x, y)) {
            continue
          }
          let ok = false
          for (const s of [1, 0.78, 0.55]) {
            if (claim(x, y, b.angle, fw * s, fd * s, 0.15)) {
              ok = true
              w = fw * s
              d = fd * s
              break
            }
          }
          if (!ok) {
            continue
          }
          if (rng.chance(0.24)) {
            for (let i = 0; i < 4; i++) {
              level.cows.push({ x: x + rng.range(-w, w) * 0.36, y: y + rng.range(-d, d) * 0.36, z })
            }
            at(x, y, b.angle)
            for (const s of [-1, 1]) {
              k.put('box', 0, (s * d) / 2, 0.1, w, 0.03, 0.05, '#e9e2d2').put(
                'box',
                (s * w) / 2,
                0,
                0.1,
                0.03,
                d,
                0.05,
                '#e9e2d2',
              )
            }
          } else {
            at(x, y, b.angle)
            const c2 = rng.pick([
              ['#c9a83f', 0.13],
              ['#6b8f3a', 0.08],
              ['#d0b45a', 0.16],
              ['#8e6fae', 0.09],
              ['#b7c15a', 0.07],
              ['#5f8a3a', 0.12],
            ] satisfies Array<[string, number]>)
            S.crops(k, w, d, c2[0], c2[1])
          }
        }
      }
    }
    if (b.use === 'industry') {
      for (let i = 0; i < 9; i++) {
        const big = i < 2
        const [w, d] = big ? [5, 3] : [rng.range(3, 3.8), 2.4]
        const got = known(
          b,
          w,
          d,
          0.7,
          ZOOM,
          () => {
            if (!big) {
              return Work.warehouse(k, w / ZOOM, d / ZOOM, rng)
            }
            const t = S.factory(k, w / ZOOM, d / ZOOM, rng)
            stacks = t.stacks
            return t
          },
          big
            ? rng.pick([
                'Chatter & Sons, Fine Vibrations',
                'Swarf Refinery No. 2',
                'Amalgamated Shim',
                'Helix Works',
                'The Anodising Works (still open)',
              ])
            : rng.pick([
                'Chip Conveyor & Sons',
                'Swarf Recycling Co-op',
                'Deburr It Yourself (closed)',
                'Bonded Collet Warehouse',
              ]),
          big ? 60 : 24,
          'office',
        )
        if (!got) {
          continue
        }
        const [c, s] = [Math.cos(got.a) * ZOOM, Math.sin(got.a) * ZOOM]
        for (const q of stacks.splice(0)) {
          level.chimneys.push([got.x + q[0] * c - q[1] * s, got.y + q[0] * s + q[1] * c, z + q[2] * ZOOM])
        }
      }
      for (let i = 0; i < 14; i++) {
        const [x, y] = rand(b)
        if (own(b, x, y) && claim(x, y, b.angle, 1.85, 1.3, 0.2)) {
          at(x, y, b.angle)
          S.containers(k, rng)
        }
      }
    }
    if (b.use === 'park') {
      park(b)
    }
    if (b.use === 'wood') {
      if (!r.empty) {
        circuitOf(b, b.x, b.y, Math.max(1.2, b.deep * 0.5), 0.3)
      }
      plant(b, b.area * 3.4, 0.8, 1.5, 0.55)
    }
  }

  // Things for you to find, well apart.
  for (let i = 0, made = 0; i < 4000 && made < opts.finds && m.hidden.length !== 0; i++) {
    const c = f.at(rng.range(f.px(r.box.x0), f.px(r.box.x1)), rng.range(f.py(r.box.y0), f.py(r.box.y1)))
    const b = c >= 0 ? by.get(m.label[c]!) : undefined
    if (
      !b ||
      b.use === 'landmark' ||
      (i < 1500 && !['houses', 'park', 'oldtown', 'midrise', 'market'].includes(b.use))
    ) {
      continue
    }
    const [x, y] = [f.px(c % f.nx), f.py(Math.floor(c / f.nx))]
    // Behind the houses, not instead of one.
    if (
      level.finds.some((o) => Math.hypot(o.x - x, o.y - y) < 18 - i / 260) ||
      !claim(x, y, b.angle, 1.5, 1.5, i < 2500 && b.deep > 3.6 ? 2.9 : 0.1)
    ) {
      continue
    }
    const id = must(m.hidden.shift())
    const a = b.angle + (rng.chance(0.5) ? Math.PI : 0)
    at(x, y, a)
    drawFind(k, id)
    level.finds.push({ id, x, y, z, a })
    made++
  }

  yield
  // ---- lots along every street, front doors to the street
  /** Every use has its own builders, and neighbours share them. */
  const builders = (b: Block, use: Use, x: number, y: number) => {
    if (H.country(level.biomes.at(x, y, r.z))) {
      return
    }
    if (use === 'downtown') {
      H.district((['modern', 'brick', 'modern', 'sandstone', 'brick'] as const)[b.id % 5]!)
    } else if (use === 'midrise') {
      H.quarter(x, y, r.z, 7, ['old', 'brick', 'sandstone', 'modern', 'harbour'], 26)
    } else if (use === 'oldtown') {
      H.quarter(
        x,
        y,
        r.z,
        11,
        r.ps[0]!.id % 2 !== 0 ? ['whitewash', 'sandstone', 'old'] : ['old', 'harbour', 'old', 'sandstone'],
        22,
      )
    } else {
      H.quarter(
        x,
        y,
        r.z,
        3,
        b.terrace ? ['brick', 'harbour', 'old'] : ['garden', 'old', 'whitewash', 'garden', 'harbour', 'modern'],
        30,
      )
    }
  }
  busStops(m, r, mine, blocks, ids)
  yield
  yield* villages()
  const numbers = new Map<string, number>()
  for (const b of blocks) {
    yield
    if (!['downtown', 'midrise', 'houses', 'oldtown', 'circuit'].includes(b.use)) {
      continue
    }
    for (const q of [...b.fronts].sort((p, s) =>
      WIDTH[s.e.cls].half - WIDTH[p.e.cls].half !== 0
        ? WIDTH[s.e.cls].half - WIDTH[p.e.cls].half
        : s.s1 - s.s0 - (p.s1 - p.s0),
    )) {
      const { e, side, rail } = q
      let row = 0
      for (let s = q.s0; s < q.s1 - 0.7;) {
        // A vast block is a town where it is dear, and houses further out.
        const use: Use = b.vast && b.use === 'houses' && r.value(...beside(e, s, 0)) > 0.3 ? 'midrise' : b.use
        // Width, depth, garden in front, gap to the neighbour.
        const terrace = use === 'circuit' || (use === 'houses' && b.terrace)
        const [w, d, front, gap]: [number, number, number, number] =
          use === 'downtown'
            ? [rng.range(2.5, 3.6), rng.range(2.6, 3.3), 0.55, rng.range(0.25, 0.6)]
            : use === 'midrise'
              ? [rng.range(1.9, 2.8), 2.2, 0.34, 0]
              : use === 'oldtown'
                ? [rng.range(1.15, 1.6), rng.range(1.5, 1.8), 0.42, 0]
                : terrace
                  ? [1.15, 1.7, 0.72, 0]
                  : [rng.range(1.7, 2.1), rng.range(1.5, 1.8), 1, 0.75]
        // A gap in the row every so often: the way to the back.
        if (gap === 0 && ++row > (terrace ? 6 : 5)) {
          row = 0
          s += 0.5
          continue
        }
        lineSample(e.path, e.at, Math.min(e.len, s + w / 2), o)
        if (
          b.vast &&
          level.biomes.at(...beside(e, Math.min(e.len, s + w / 2), side * (lineOf(e.cls) + 1.5)), r.z) !== 'downtown'
        ) {
          row = 0
          s += 0.6
          continue
        }
        const turn = Math.atan2(o.dy, o.dx) + (side > 0 ? 0 : Math.PI)
        // Party walls only where the street is straight: round a bend every plot is a wedge, and houses stand apart.
        const o2 = lineSample(e.path, e.at, Math.min(e.len, s + w + 0.4), { x: 0, y: 0, dx: 0, dy: 0 })
        const bent = Math.abs(o.dx * o2.dy - o.dy * o2.dx) > 0.02
        const line = lineOf(e.cls)
        let done = false
        for (const small of use === 'oldtown' || terrace ? [1] : [1, 0.76]) {
          const [ww, dd] = [w * small, d * small]
          const [x, y] = beside(e, s + ww / 2, side * (line + front + dd / 2))
          const p = f.plateaus[f.plateauAt(x, y)]
          if (!p || !m.claim(x, y, turn, ww - 0.02, dd, p, 0, false)) {
            continue
          }
          const room =
            Math.min(m.roofAt(x, y), m.roofAt(x + 1, y), m.roofAt(x - 1, y), m.roofAt(x, y + 1), m.roofAt(x, y - 1)) - 1
          const v = r.value(x, y)
          builders(b, use, b.x, b.y)
          let kind = 'home' as Spot['kind']
          let job = 'home' as Job
          let people = 4
          const [lw, ld] = [ww / ZOOM, dd / ZOOM]
          const tight = gap === 0
          // Now and then one that everybody knows.
          const known_ =
            use !== 'circuit' && b.town && rng.chance(0.14)
              ? m.nursery.house(b.zone, lw + 0.25, ld + 0.25, (room + 1) / ZOOM)
              : undefined
          let own_: ReturnType<typeof m.nursery.job> | null = null
          if (known_) {
            own_ = m.nursery.job(known_)
            kind = own_.kind
            job = own_.use
            people = own_.room
          }
          const got = known_
            ? local(m, b.zone, known_, x, y, z, turn)
            : raise(x, y, turn, ZOOM, () => {
                if (use === 'downtown') {
                  // One peak, with shoulders: tallest in the middle, each a little different.
                  const peak = Math.min(17, 7 + Math.sqrt(r.area) * 0.075)
                  const h = 3 + peak * Math.max(0, (v - 0.3) / 0.7) ** 1.25 * rng.range(0.72, 1.15)
                  if (h > 4.6 && ww > 2.2) {
                    kind = job = 'office'
                    people = (h / 0.6) * ww * dd * 0.8
                    return Work.tower(k, lw, ld, Math.min(room, h) / ZOOM, rng)
                  }
                  kind = job = rng.chance(0.6) ? 'office' : 'home'
                  people = (h / 0.6) * ww * dd * (job === 'office' ? 0.8 : 0.6)
                  return H.block(k, lw, ld, Math.min(room, Math.max(2.4, h)) / ZOOM, rng)
                }
                if (use === 'midrise') {
                  const h = Math.min(
                    room,
                    (use === b.use ? b.height : 0.6 * Math.round(3.4 + v * 5)) + rng.pick([0, 0, 0.6, -0.6]),
                  )
                  people = (h / 0.6) * ww * dd * 0.6
                  if (e.cls !== 'street' ? rng.chance(0.6) : rng.chance(0.15)) {
                    kind = 'shop'
                    job = rng.chance(0.3) ? 'cafe' : 'shop'
                  }
                  return H.block(k, lw, ld, h / ZOOM, rng, undefined, tight)
                }
                if (use === 'oldtown') {
                  if (rng.chance(0.2)) {
                    kind = 'shop'
                    job = rng.chance(0.4) ? 'cafe' : 'shop'
                  }
                  return H.house(
                    k,
                    lw,
                    ld,
                    Math.min(room, b.height + rng.pick([0, 0, 0.6])) / ZOOM,
                    rng,
                    undefined,
                    tight,
                  )
                }
                return H.house(k, lw, ld, Math.min(room, b.height) / ZOOM, rng, undefined, tight)
              })
          if (!got) {
            continue
          }
          done = true
          const door = doorOf(x, y, turn, dd)
          slabs(door, turn, front - 0.06)
          // The pots smoke where they stand on the roof (houses.ts); this draw stays so that no town changes.
          if (got.h > 0.8 && use !== 'downtown') {
            rng.chance(0.14)
          }
          level.glows.push({ x, y, z, a: 0.3 + v })
          const number = numbers.get(`${e.name}${side}`) ?? (side > 0 ? 1 : 2)
          numbers.set(`${e.name}${side}`, number + 2)
          const name = own_?.name ?? `${number} ${e.name}`
          spot(kind, b, x, y, Math.max(ww, dd) / 2, got.h, name, { door, edge: ids.get(e) })
          const home = enrol(m, {
            use: job,
            name,
            poly: got.poly,
            z,
            height: got.h,
            room: !own_ && (job === 'shop' || job === 'cafe') ? 12 : people,
            door,
            rail,
          })
          if (job === 'shop' && rng.chance(0.06)) {
            busy.push(door)
          }
          if (use === 'houses' && !terrace) {
            yard(m, b, home.id, x, y, turn, ww, dd, front, e, side, rail, claim, z)
          } else if (use === 'houses') {
            // A low wall and a hedge, front and back.
            const [c, s1] = [Math.cos(turn), Math.sin(turn)]
            k.at(x + s1 * (dd / 2 + front - 0.07), y - c * (dd / 2 + front - 0.07), z + 0.016, turn, 0.5)
              .put('box', -ww * 0.3, 0, 0, ww * 0.36, 0.05, 0.14, '#96705a')
              .put('box', ww * 0.3, 0, 0, ww * 0.36, 0.05, 0.14, '#96705a')
            if (rng.chance(0.5)) {
              const [bx, by2] = [x - s1 * (dd / 2 + 1.1), y + c * (dd / 2 + 1.1)]
              if (own(b, bx, by2) && claim(bx, by2, turn, 0.3, 0.3)) {
                m.nursery.tree(bx, by2, z, rng.range(0.6, 0.95), rng.chance(0.2))
              }
            }
          }
          s += ww + (bent && gap === 0 ? 0.16 : gap)
          break
        }
        if (!done) {
          row = 0
          s += 0.3
        }
      }
    }
  }
  carParks(m, r, blocks, z)
  // Out there everything is country, and in town the big gaps are; what lies between houses is gardens.
  const country = new Set(
    blocks
      .filter(
        (b) =>
          b.use === 'wood' ||
          b.use === 'village' ||
          b.vast ||
          (!b.town && ['circuit', 'landmark'].includes(b.use)) ||
          (['houses', 'circuit'].includes(b.use) && b.deep > 3 && b.area > 90) ||
          (b.use === 'landmark' && b.area > 560),
      )
      .map((b) => b.id),
  )
  const sheltered = r.ps[0]!.walled > 0.6
  // At the foot of a wall too: that is where water comes down. And big lawns that nobody uses.
  const unused = new Set(
    blocks
      .filter((b) =>
        ['houses', 'midrise', 'oldtown', 'downtown', 'landmark', 'circuit', 'park', 'industry'].includes(b.use),
      )
      .map((b) => b.id),
  )
  yield
  yield* wild(m, {
    box: r.box,
    z: z + 0.016,
    open: (n) =>
      !r.inside(n)
        ? 0
        : country.has(m.label[n]!)
          ? 1
          : !unused.has(m.label[n]!)
            ? 0
            : sheltered && f.dist[n]! < 5
              ? 1
              : 2,
    sheltered,
    place: r.place,
    size: sizeOf(m, r.ps[0]!),
  })
  yield
  // Nothing stays empty for long.
  const fill: Partial<Record<Use, Array<[number, number, number, (w: number, d: number) => void]>>> = {
    downtown: [
      [4, 1.7, 1.7, (w, d) => G.formal(k, w, d, rng)],
      [3, 1.5, 1.3, (w, d) => G.pitchUp(k, w, d, rng)],
      [2, 0.9, 0.5, (w, d) => G.flowerbed(k, w, d, rng)],
    ],
    midrise: [
      [3, 2.1, 1.5, (w, d) => G.playground(k, w, d, rng)],
      [3, 2, 1.1, (w, d) => G.court(k, w, d, rng)],
      [3, 1.7, 1.5, (w, d) => G.formal(k, w, d, rng)],
      [2, 0.9, 0.5, (w, d) => G.flowerbed(k, w, d, rng)],
    ],
    houses: [
      [5, 2.4, 1.5, (w, d) => G.allotments(k, w, d, rng)],
      [2, 2.1, 1.5, (w, d) => G.playground(k, w, d, rng)],
      [1, 2, 1.1, (w, d) => G.court(k, w, d, rng)],
      [4, 1.9, 1.5, (w, d) => G.orchard(k, w, d, rng)],
      [2, 1.5, 1, (w, d) => G.pool(k, w, d, rng)],
      [3, 1.2, 0.95, (w, d) => G.allotments(k, w, d, rng)],
      [2, 1.5, 1.2, (w, d) => G.picnic(k, w, d, rng)],
      [2, 0.9, 0.5, (w, d) => G.flowerbed(k, w, d, rng)],
    ],
    oldtown: [
      [3, 1.5, 1.3, (w, d) => G.pitchUp(k, w, d, rng)],
      [3, 1.6, 1.4, (w, d) => G.formal(k, w, d, rng)],
      [2, 1.2, 0.95, (w, d) => G.allotments(k, w, d, rng)],
      [2, 0.9, 0.5, (w, d) => G.flowerbed(k, w, d, rng)],
    ],
    park: [
      [2, 2.3, 1.6, (w, d) => G.playground(k, w, d, rng)],
      [2, 1.8, 1.8, () => G.bandstand(k)],
      [2, 2, 1.1, (w, d) => G.court(k, w, d, rng)],
      [2, 1.9, 1.7, (w, d) => G.formal(k, w, d, rng)],
      [3, 1.5, 1.2, (w, d) => G.picnic(k, w, d, rng)],
      [3, 1, 0.5, (w, d) => G.flowerbed(k, w, d, rng)],
    ],
    industry: [
      [3, 2.6, 1.3, (w, d) => G.yard(k, w, d, rng)],
      [2, 1.75, 1.25, () => S.containers(k, rng)],
      [2, 1.3, 1.3, (w, d) => G.yard(k, w, d, rng)],
    ],
    school: [
      [2, 2, 1.1, (w, d) => G.court(k, w, d, rng)],
      [2, 2.1, 1.5, (w, d) => G.playground(k, w, d, rng)],
      [1, 1.2, 0.95, (w, d) => G.allotments(k, w, d, rng)],
    ],
    square: [
      [1, 1, 0.5, (w, d) => G.flowerbed(k, w, d, rng)],
      [1, 1.5, 1.3, (w, d) => G.pitchUp(k, w, d, rng)],
    ],
    circuit: [
      [3, 1.5, 1.3, (w, d) => G.pitchUp(k, w, d, rng)],
      [2, 1.9, 1.3, (w, d) => G.grandstand(k, w, d, rng)],
      [2, 1.5, 1.2, (w, d) => G.picnic(k, w, d, rng)],
      [2, 0.9, 0.5, (w, d) => G.flowerbed(k, w, d, rng)],
    ],
    landmark: [
      [2, 1.9, 1.7, (w, d) => G.formal(k, w, d, rng)],
      [3, 1.5, 1.2, (w, d) => G.picnic(k, w, d, rng)],
      [3, 1, 0.5, (w, d) => G.flowerbed(k, w, d, rng)],
      [2, 1.5, 1.3, (w, d) => G.pitchUp(k, w, d, rng)],
      [2, 2.3, 1.6, (w, d) => G.playground(k, w, d, rng)],
    ],
    farm: [
      [2, 1.9, 1.5, (w, d) => G.orchard(k, w, d, rng)],
      [1, 2, 1, (w, d) => S.greenhouse(k, w, d)],
      [1, 1.2, 0.95, (w, d) => G.allotments(k, w, d, rng)],
    ],
  }
  const share: Partial<Record<Use, number>> = {
    park: 0.3,
    square: 0.2,
    farm: 0.5,
    circuit: 0.35,
    landmark: 0.2,
    houses: 0.3,
    midrise: 0.3,
    downtown: 0.4,
  }
  for (const b of blocks) {
    yield
    const list = fill[b.use]
    if (!list) {
      continue
    }
    const bag = list.flatMap((q) => Array.from({ length: q[0] }, () => q))
    let left = b.area * (share[b.use] ?? 0.5)
    let last: unknown = null
    for (let i = 0; i < Math.min(260, 40 + b.area * 1.6) && left > 0; i++) {
      const [x, y] = rand(b)
      if (!own(b, x, y)) {
        continue
      }
      const pick = rng.pick(bag)
      // Big things first, and never the same thing twice running.
      if (pick === last || (i < 60 && pick[1] < 1.4)) {
        continue
      }
      const a = b.angle + rng.pick([0, 1, 2, 3]) * (Math.PI / 2)
      if (!claim(x, y, a, pick[1] + 0.16, pick[2] + 0.16, 0.12)) {
        continue
      }
      last = pick
      left -= pick[1] * pick[2]
      H.quarter(x, y, r.z)
      at(x, y, a)
      pick[3](pick[1], pick[2])
      level.glows.push({ x, y, z, a: 0.5 })
    }
  }
  yield
  // Courtyards get a few trees; empty corners get one, never a crowd.
  for (const b of blocks) {
    if (['midrise', 'houses', 'oldtown', 'downtown', 'circuit'].includes(b.use)) {
      plant(b, b.area * (b.use === 'midrise' ? 0.4 : b.use === 'houses' ? 0.6 : 0.25), 0.7, 1.2)
    }
  }
  sidewalks(m, r, mine)
  // Paint a zebra where a lot of people cross and nobody has lights.
  for (const [x, y] of busy) {
    const near = map.crossings
      .filter((c) => c.kind === 'plain' && c.e.region === r.index && map.net.nodes[c.node]!.kind === 'junction')
      .map((c) => ({ c, d: Math.hypot(map.nodes[c.rail.a]!.x - x, map.nodes[c.rail.a]!.y - y) }))
      .sort((p, q) => p.d - q.d)[0]
    if (near && near.d < 15) {
      near.c.kind = 'zebra'
      near.c.rail.more.marked = true
    }
  }
  // People who are only out for a stroll.
  for (const b of blocks) {
    if (!['park', 'square', 'market', 'landmark'].includes(b.use)) {
      continue
    }
    for (let i = 0, made = 0; i < 200 && made < Math.min(26, b.area * 0.16); i++) {
      const [x, y] = rand(b)
      const a = rng.range(0, 6.28)
      const l = rng.range(0.8, 3.5)
      let ok = true
      for (let t = 0; t <= 1 && ok; t += 0.17) {
        const q = f.at(x + Math.cos(a) * l * t, y + Math.sin(a) * l * t)
        if (q < 0 || (m.occ[q] ?? 0) !== 0 || m.label[q] !== b.id || m.lot[q]! < 0.1) {
          ok = false
        }
      }
      if (!ok) {
        continue
      }
      made++
      level.walks.push({
        a: [x, y, z + 0.02],
        b: [x + Math.cos(a) * l, y + Math.sin(a) * l, z + 0.02],
        speed: rng.range(0.15, 0.4),
        phase: rng.next(),
      })
    }
  }
  marks(m, map, r.index, r.z)

  /**
   * Villages, the way they build them there: a middle with whatever a village needs and a place to meet, houses round it that thin out, and then nothing but land until the next one.
   */
  function* villages(): Steps {
    // A race track takes the middle of its block; there is room along the streets round it.
    const some = blocks.filter((b) => b.use === 'village' || (b.vast && (b.town || b.use === 'circuit')))
    // Where one could be: anywhere along a street, best where several meet.
    const spots: Array<{ x: number; y: number; zone: Country; near: number }> = []
    for (const b of some) {
      for (const q of b.fronts) {
        for (let s = q.s0 + 1; s < q.s1; s += 2.5) {
          const [x, y] = beside(q.e, s, q.side * (lineOf(q.e.cls) + 1.2))
          const zone = level.biomes.zoneAt(x, y, r.z)
          if (zone.biome !== 'downtown') {
            spots.push({ x, y, zone, near: 0 })
          }
        }
      }
    }
    yield
    for (const q of spots) {
      q.near =
        spots.reduce((n, o) => n + (o.zone === q.zone && Math.hypot(o.x - q.x, o.y - q.y) < 8 ? 1 : 0), 0) +
        rng.range(0, 4)
    }
    const middles: Array<{ x: number; y: number; r: number }> = []
    for (const zone of level.biomes.zones) {
      const mine = spots.filter((q) => q.zone === zone).sort((a, b) => b.near - a.near)
      const most = Math.min(6, 1 + Math.floor(mine.length / 18))
      let made = 0
      for (const q of mine) {
        if (made < most && !middles.some((o) => Math.hypot(o.x - q.x, o.y - q.y) < 25)) {
          middles.push({ x: q.x, y: q.y, r: rng.range(8.5, 12) })
          made++
        }
      }
      yield
    }
    let number = 1
    for (const round of [0, 1]) {
      for (const b of some) {
        for (const q of b.fronts) {
          yield
          const { e, side, rail } = q
          for (let s = q.s0 + 0.4; s < q.s1 - 1.2;) {
            const [hx, hy] = beside(e, s + 0.9, side * (lineOf(e.cls) + 1.6))
            const c = level.biomes.zoneAt(hx, hy, r.z)
            const v = middles.reduce((n, o) => Math.max(n, 1 - Math.hypot(o.x - hx, o.y - hy) / o.r), 0)
            // The church and the shop first, then who lives there. Now and then somebody who does not like neighbours.
            // Round the outside of a race track they live all along the road: there is no land behind it to keep empty.
            if (
              c.biome === 'downtown' ||
              (round !== 0
                ? !rng.chance(Math.max(b.use === 'circuit' ? 0.9 : 0.03, v > 0 ? 0.35 + 1.1 * v : 0))
                : v < 0.5)
            ) {
              s += 1
              continue
            }
            const tall = (m.roofAt(hx, hy) - 1) / ZOOM
            // How far back the ground goes: on a narrow rim only the shallow ones fit.
            let deep = 0
            while (deep < 9) {
              const [px, py] = beside(e, s + 0.9, side * (lineOf(e.cls) + 0.8 + deep))
              if (!own(b, px, py) || (m.occ[f.at(px, py)] ?? 0) !== 0) {
                break
              }
              deep += 0.3
            }
            let wide_ = 0
            for (let go = 0; go < 3 && wide_ === 0; go++) {
              const t = m.nursery.house(
                c,
                (q.s1 - s) / ZOOM,
                Math.min(deep / ZOOM, go !== 0 ? 1.4 : Infinity),
                tall,
                round === 0,
              )
              // On a rim there is only room for a cottage right by the road.
              if (!t && !(round !== 0 && deep > 1.4 && H.country(c.biome))) {
                break
              }
              const [w, d] = t
                ? [(t.w ?? t.r * 2) * ZOOM, (t.d ?? t.r * 2) * ZOOM]
                : [rng.range(1.3, 1.8), Math.min(1.5, deep - 0.3)]
              const front = t ? rng.range(0.45, 1.1) : 0.26
              const [x, y] = beside(e, Math.min(e.len, s + w / 2), side * (lineOf(e.cls) + front + d / 2))
              lineSample(e.path, e.at, Math.min(e.len, s + w / 2), o)
              const turn = Math.atan2(o.dy, o.dx) + (side > 0 ? 0 : Math.PI) + rng.range(-0.09, 0.09)
              const p = f.plateaus[f.plateauAt(x, y)]
              if (!own(b, x, y) || !p || !m.claim(x, y, turn, w - 0.02, d, p, 0, false)) {
                continue
              }
              const got = t
                ? local(m, c, t, x, y, z, turn)
                : raise(x, y, turn, ZOOM, () =>
                    H.house(k, w / ZOOM, d / ZOOM, Math.min(tall, rng.pick([0.45, 0.45, 0.85])), rng),
                  )
              if (!got) {
                continue
              }
              wide_ = w
              const job: ReturnType<typeof m.nursery.job> = t
                ? m.nursery.job(t)
                : { kind: 'home', use: 'home', room: 6 }
              const door = doorOf(x, y, turn, d)
              k.at(
                door[0] + Math.sin(turn) * (front / 2),
                door[1] - Math.cos(turn) * (front / 2),
                z + 0.016,
                turn,
                0.5,
              ).put('box', 0, 0, 0, 0.26, front + 0.1, 0.008, LOOK[c.biome].pave)
              const name = job.name ?? `${number++} ${e.name}`
              spot(job.kind, b, x, y, Math.max(w, d) / 2, got.h, name, { door, edge: ids.get(e) })
              enrol(m, { use: job.use, name, poly: got.poly, z, height: got.h, room: job.room, door, rail })
              level.glows.push({ x, y, z, a: 0.6 })
              if (job.use === 'school' || job.use === 'fun') {
                busy.push(door)
              }
              // What they left in the yard.
              const [co, si] = [Math.cos(turn), Math.sin(turn)]
              for (const [u, v] of [
                [w / 2 + 0.5, -d * 0.3],
                [w * 0.2, d / 2 + 0.6],
              ] as const) {
                const [px, py] = [x + u * co - v * si, y + u * si + v * co]
                if (rng.chance(0.4) && own(b, px, py)) {
                  m.nursery.prop(c, px, py, z, turn + rng.range(-0.4, 0.4), 0.42, (r2) =>
                    claim(px, py, turn, r2 * 1.6, r2 * 1.6, 0.1),
                  )
                }
              }
            }
            s += wide_ !== 0 ? wide_ + rng.range(0.4, 1.3) : 0.6
          }
        }
      }
    }
    for (const v of middles) {
      level.hearts.push({
        x: v.x,
        y: v.y,
        z: r.z,
        n: level.spots.filter(
          (q) => q.kind !== 'landmark' && Math.abs(q.z - r.z) < 1 && Math.hypot(q.x - v.x, q.y - v.y) < v.r,
        ).length,
      })
    }
    // The place in the middle: a well, a stall, somewhere to sit, all of it within a few steps.
    for (const v of middles) {
      yield
      for (let i = 0, made = 0; i < 70 && made < 7; i++) {
        const [a, d] = [i * 2.4, 0.4 + i * 0.05]
        const [x, y] = [v.x + Math.cos(a) * d, v.y + Math.sin(a) * d]
        if (
          m.nursery.prop(
            level.biomes.zoneAt(x, y, r.z),
            x,
            y,
            z,
            m.nursery.facing(x, y),
            0.8,
            (r2) => claim(x, y, 0, r2 * 1.9, r2 * 1.9, 0.12),
            true,
          )
        ) {
          made++
        }
      }
    }
  }
  /** The biggest free circle near the middle of a block. */
  function clearing(b: Block, rad: number): P2 | null {
    for (let i = 0; i < 140; i++) {
      const far = (i / 140) * Math.max(4, b.deep * 1.6)
      const [x, y] = [b.x + Math.cos(i * 2.4) * far, b.y + Math.sin(i * 2.4) * far]
      const p = f.plateaus[f.plateauAt(x, y)]
      if (own(b, x, y) && p && m.claim(x, y, b.angle, rad * 2, rad * 2, p, 0, false)) {
        return [x, y]
      }
    }
    return null
  }
  function monument(x: number, y: number) {
    if (!claim(x, y, 0, 1.5, 1.5, 0)) {
      return
    }
    k.at(x, y, z, 0, 0.3)
    k.put('tube', 0, 0, 0, 1.5, 1.5, 0.16, '#cfc6b4')
      .put('tube', 0, 0, 0.16, 1.3, 1.3, 0.02, '#58b7c4', [0.5, 0.05, 0.1, 0.2])
      .put('cyl', 0, 0, 0, 0.2, 0.2, 0.7, '#cfc6b4')
      .put('tube', 0, 0, 0.6, 0.6, 0.6, 0.08, '#cfc6b4')
    k.put('cyl', 0, 0, 0.68, 0.17, 0.17, 0.95, '#c08a3e', [0.4, 0, 0.3, 0.9])
  }
  /** Grass, a pond or a pitch, a path round it, trees in clumps. */
  function park(b: Block) {
    const rad = Math.min(4.2, b.deep - 1.3)
    const pond =
      rad > 1.5 &&
      (!level.lake || rng.chance(0.6)) &&
      (m.occ[f.at(b.x, b.y)] ?? 0) === 0 &&
      !Array.from({ length: 14 }, (_, i) =>
        f.at(b.x + Math.cos(i * 0.45) * (rad + 0.6), b.y + Math.sin(i * 0.45) * (rad + 0.6)),
      ).some((n) => (m.wet[n] ?? 0) !== 0)
    if (pond) {
      const loop: Array<P2> = []
      for (let a = 0; a < 6.283; a += 0.15) {
        const q = rad * (0.88 + 0.08 * Math.sin(a * 2 + 1) + 0.05 * Math.sin(a * 3))
        loop.push([b.x + Math.cos(a) * q, b.y + Math.sin(a) * q * 0.92])
      }
      const water = { loops: [loop], z: z + 0.06, x: b.x, y: b.y }
      if (!level.lake) {
        level.lake = water
      } else {
        level.moats.push(water)
      }
      level.plates.add(
        [loop.map(([x, y]) => [b.x + (x - b.x) * 1.07, b.y + (y - b.y) * 1.07] satisfies P2)],
        z + 0.04,
        '#dccb9f',
        0,
        0,
      )
      m.keep(b.x, b.y, rad * 1.02)
      m.spot('landmark', b.x, b.y, z, rad, 0.3, level.lake === water ? 'Lake Coolant' : 'Drip Tray Pond', {
        use: 'park',
        place: r.place,
      })
      anchor(level, b.x, b.y, z + 0.06, rad, 3, rng)
    } else {
      const c = clearing(b, 1.9)
      if (c && claim(c[0], c[1], b.angle, 3, 1.9, 0.1)) {
        k.at(c[0], c[1], z + 0.02, b.angle, 0.5).put('box', 0, 0, 0, 3, 1.9, 0.015, '#6fa04c')
        const line = [0.2, 0.02, 0.8, 0]
        for (const s of [-1, 1]) {
          k.put('box', 0, s * 0.85, 0.015, 2.8, 0.04, 0.006, '#fff', line)
            .put('box', s * 1.4, 0, 0.015, 0.04, 1.7, 0.006, '#fff', line)
            .put('box', s * 1.42, 0, 0.015, 0.04, 0.5, 0.24, '#fff')
        }
        k.put('box', 0, 0, 0.015, 0.04, 1.7, 0.006, '#fff', line)
        m.spot('landmark', c[0], c[1], z, 1.4, 0.3, 'Home of FC Runout', { use: 'park', place: r.place })
      }
    }
    const ring = pond ? rad + 0.42 : Math.min(b.deep - 0.5, 2.5)
    if (ring > 0.8) {
      circuitOf(b, b.x, b.y, ring, 0.44)
    }
    for (let g = 0; g < 6.28; g += 0.7) {
      const [x, y] = [b.x + Math.cos(g) * (ring + 0.36), b.y + Math.sin(g) * (ring + 0.36)]
      if (own(b, x, y) && claim(x, y, 0, 0.1, 0.1, 0)) {
        m.lampAt(x, y, z, g + Math.PI, 0.62)
      }
    }
    // Clumps.
    for (let c = 0; c < Math.max(5, b.area / 9); c++) {
      const [cx, cy] = rand(b)
      const pine = rng.chance(0.25)
      for (let i = 0; i < 9; i++) {
        const [x, y] = [cx + rng.range(-1.5, 1.5), cy + rng.range(-1.5, 1.5)]
        const t = rng.range(0.8, 1.4)
        if (own(b, x, y) && claim(x, y, 0, t * 0.4, t * 0.4, 0.15)) {
          m.nursery.tree(x, y, z, t, pine)
        }
      }
    }
    for (let i = 0; i < b.area * 0.1; i++) {
      const [x, y] = rand(b)
      if (own(b, x, y) && claim(x, y, 0, 0.35, 0.35, 0.1)) {
        k.at(x, y, z, rng.range(0, 6), rng.next())
          .put('box', 0, 0, 0.08, 0.3, 0.1, 0.03, '#8a5a38')
          .put('box', 0, 0.05, 0.1, 0.3, 0.02, 0.12, '#8a5a38')
      }
    }
  }
}
/** A stone edge along every drop, so the council sleeps at night. */
export const parapet = (m: Mayor, p: Plateau) => {
  const { f, level } = m
  const k = level.kit
  for (const l of contours(f, (n) => (f.comp[n] === p.id + 1 ? f.dist[n]! : 0), 0.14, p)) {
    if (pathLength(l, true) < 12) {
      continue
    }
    const pts = resample(l, 1.1, true)
    pts.forEach(([x, y], i) => {
      const [bx, by] = pts[(i + 1) % pts.length]!
      const len = Math.hypot(bx - x, by - y)
      const [nx, ny] = [(by - y) / len, -(bx - x) / len]
      const [mx, my] = [(x + bx) / 2, (y + by) / 2]
      if (
        f.heightAt(mx + nx * 0.9, my + ny * 0.9) > p.z - 1.5 ||
        f.heightAt(mx + nx * 0.45, my + ny * 0.45) > p.z - 0.6
      ) {
        return
      }
      const n = f.at(mx, my)
      if (n >= 0 && m.roof[n]! < 3) {
        return
      }
      if (
        level.kit.steps.some(
          ([a, b]) =>
            Math.abs(b[2] - p.z) < 2 &&
            Math.hypot((a[0] + b[0]) / 2 - mx, (a[1] + b[1]) / 2 - my) < 9 &&
            [a, b].some((q) => Math.hypot(q[0] - mx, q[1] - my) < 1.7),
        )
      ) {
        return
      }
      m.copings.push({ box: k.many('box'), x: mx, y: my, z: p.z, dx: (bx - x) / 2, dy: (by - y) / 2 })
      k.at(mx, my, p.z, Math.atan2(by - y, bx - x), 0.5).put(
        'box',
        0,
        0,
        0,
        len + 0.03,
        0.12,
        0.3,
        level.biomes.at(mx, my, p.z) === 'downtown' ? '#d3c9b5' : LOOK[level.biomes.at(mx, my, p.z)].pave,
        MATTE,
      )
    })
  }
}
