import { or } from '../../../core/must'
import type { Biome } from '../biomes/biome'
import type { Level } from '../plan/build'
import { Rng } from '../streets/grid'
import type { Steps } from '../plan/pace'
import type { Forest } from '../trees/forest'
import type { Stand } from './motes'

/* Where in the city something smokes, steams, sparks, falls or glows for as long as it stands. All of it is read off the city that is there. */

/** Petals of a cherry, leaves of a maple: by the name of the tree. */
const SHEDS: Record<string, ['petal' | 'leaf' | 'green', 'petals' | 'leaves' | null]> = {
  cherry: ['petal', 'petals'],
  apple: ['petal', null],
  maple: ['leaf', 'leaves'],
  momiji: ['leaf', 'leaves'],
  ginkgo: ['leaf', 'leaves'],
  birch: ['green', null],
  willow: ['green', null],
  linden: ['green', null],
}
const GOLD = '#ffe08a'

/** The highest thing at a place. */
type Top = (x: number, y: number) => number

export function* town(level: Level, forest: Forest, top: Top, seed: number): Steps<Array<Stand>> {
  const rng = new Rng(seed)
  const out: Array<Stand> = []
  const add = (kind: Stand['kind'], x: number, y: number, z: number, n: number, o: Partial<Stand> = {}) => {
    if (n >= 1) {
      out.push({ kind, at: [x, y, z], n: Math.round(n), ...o })
    }
  }
  const f = level.field
  const ground = (x: number, y: number) => {
    const z = level.land.at(x, y)
    return !Number.isNaN(z) ? z : f.heightAt(x, y)
  }

  // Beside the railway nothing smokes or blows: up on the rim one sees no house and no hill it could come from.
  const byRail = (x: number, y: number, gap: number) =>
    (level.rail ?? []).some((q) => Math.hypot(q[0] - x, q[1] - y) < gap)

  // ---- chimneys, factories, roofs
  // Only where something stands that smokes: the stacks of a works, and the pots on the roofs and the mills (`kit.fumes`). Of those only a few, far enough apart, so that a street has two to four plumes. They work in two shifts (see live.ts).
  const taken: Array<[number, number, number]> = []
  // Not hanging in the air above whatever it is meant to come out of.
  const stands = (x: number, y: number, z: number) => {
    const t = top(x, y)
    return !Number.isFinite(t) || z - t < 0.45
  }
  const apart = (x: number, y: number, z: number, gap: number) =>
    !taken.some((q) => Math.hypot(q[0] - x, q[1] - y) < gap && Math.abs(q[2] - z) < 6)
  const smoke = (x: number, y: number, z: number, gap: number, kind: 'chimney' | 'plume', n: number, size: number) => {
    if (!stands(x, y, z) || !apart(x, y, z, gap) || byRail(x, y, 3.5)) {
      return false
    }
    taken.push([x, y, z])
    add(kind, x, y, z, n, { size, of: `smoke ${taken.length % 2}` })
    return true
  }
  for (const [i, [x, y, z]] of level.chimneys.entries()) {
    if (i < 24) {
      smoke(
        x,
        y,
        z,
        i % 4 !== 0 ? 4 : 9,
        i % 4 !== 0 ? 'chimney' : 'plume',
        i % 4 !== 0 ? 7 : 18,
        i % 4 !== 0 ? 0.8 : 1,
      )
    }
  }
  const pots = level.kit.fumes.map((q, i) => ({ q, k: Math.sin(i * 91.7 + seed) })).sort((a, b) => a.k - b.k)
  let lit = 0
  for (const {
    q: [x, y, z, size],
  } of pots) {
    if (lit < 48 && smoke(x, y, z, 11, 'chimney', 7, Math.min(1.1, Math.max(0.6, size * 3)))) {
      lit++
    }
  }
  const { buildings } = level.map
  const middle = (b: (typeof buildings)[number]) => {
    const n = b.footprint.length !== 0 ? b.footprint.length : 1
    return b.footprint.reduce(([x, y], p) => [x + p[0] / n, y + p[1] / n], [0, 0])
  }
  const works = buildings.filter((b) => b.use === 'factory')
  // Not every town has a factory. Somebody always works on something.
  const benches = [
    ...works,
    ...buildings
      .filter((b) => b.use === 'office' && b.room > 12)
      .filter((_, i) => i % 6 === 0)
      .slice(0, 5),
  ]
  for (const [i, b] of benches.slice(0, 10).entries()) {
    if (b.footprint.length < 3) {
      continue
    }
    const [x, y] = middle(b)
    // Beside a wall, where one can see it.
    const [p, q] = [b.footprint[i % b.footprint.length]!, b.footprint[(i + 1) % b.footprint.length]!]
    const [mx, my] = [p[0] + (q[0] - p[0]) * 0.72, p[1] + (q[1] - p[1]) * 0.72]
    const l = or(Math.hypot(mx - x, my - y), 1)
    const [nx, ny] = [(mx - x) / l, (my - y) / l]
    const [wx, wy] = [mx + nx * 0.16, my + ny * 0.16]
    const z = ground(wx, wy)
    if (!Number.isFinite(z) || Math.abs(z - b.z) > 1) {
      continue
    }
    if (i % 2 !== 0) {
      add('grind', wx, wy, z + 0.24, 90, { v: [nx * 0.6 + ny * 1.9, ny * 0.6 - nx * 1.9, 1.1], floor: z + 0.02 })
    } else {
      add('weld', wx, wy, z + 0.16, 40, { floor: z + 0.02 })
      add('arc', wx, wy, z + 0.17, 3)
      add('fume', wx, wy, z + 0.22, 6)
    }
    // And one on the roof.
    const [rx, ry] = [x + rng.range(-0.3, 0.3), y + rng.range(-0.3, 0.3)]
    const rz = top(rx, ry)
    if (i % 3 === 0 && rz < b.z + b.height + 0.6) {
      add('weld', rx, ry, rz + 0.12, 34, { floor: rz + 0.02 })
      add('arc', rx, ry, rz + 0.14, 3)
      add('fume', rx, ry, rz + 0.2, 5)
    }
  }
  // Steam out of the pipes that stand on the roofs.
  let vents = 0
  for (const [x, y, z] of level.kit.vents) {
    if (vents < 8 && stands(x, y, z) && apart(x, y, z, 14)) {
      taken.push([x, y, z])
      vents++
      add('vent', x, y, z, 5, { size: 0.9 })
    }
  }
  yield
  // ---- food and drink
  for (const [i, b] of buildings
    .filter((q) => q.use === 'cafe')
    .slice(0, 40)
    .entries()) {
    const [x, y] = middle(b)
    const l = or(Math.hypot(b.door.x - x, b.door.y - y), 1)
    const [nx, ny] = [(b.door.x - x) / l, (b.door.y - y) / l]
    const at = (u: number, v: number): [number, number] => [b.door.x + nx * u - ny * v, b.door.y + ny * u + nx * v]
    add('cup', ...at(0.12, 0.3), b.door.z + 0.24, 4)
    add('cup', ...at(0.12, -0.34), b.door.z + 0.24, 4)
    if (i % 3 === 0) {
      const [gx, gy] = at(0.05, 0.62)
      add('grill', gx, gy, b.door.z + 0.26, 10)
      add('coal', gx, gy, b.door.z + 0.22, 9)
    }
  }
  // ---- steam out of the street
  let far = 9
  let n = 0
  for (const lane of level.map.lanes) {
    const { pts } = lane.path
    for (let i = 1; i < pts.length && n < 12; i++) {
      const [a, b] = [pts[i - 1]!, pts[i]!]
      far -= Math.hypot(b[0] - a[0], b[1] - a[1])
      if (far > 0) {
        continue
      }
      far = rng.range(60, 110)
      // In a road that lies on the ground: not on a bridge, and not under one.
      const z = b[2]
      if (Math.abs(z - ground(b[0], b[1])) > 0.6 || top(b[0], b[1]) > z + 1.5 || !apart(b[0], b[1], z, 6)) {
        continue
      }
      n++
      taken.push([b[0], b[1], z])
      add('manhole', b[0], b[1], z + 0.03, 8, { size: rng.range(0.8, 1.1) })
    }
  }
  // ---- leisure
  for (const p of level.stages) {
    for (let i = 0; i < 2; i++) {
      add('note', p.x + rng.range(-0.5, 0.5) * p.r, p.y + rng.range(-0.5, 0.5) * p.r, p.z + 0.5, 5, { size: 1.6 })
    }
  }
  for (const [i, b] of buildings
    .filter((q) => q.use === 'fun' || q.use === 'school')
    .slice(0, 12)
    .entries()) {
    add('bubble', b.door.x, b.door.y, b.door.z + 0.34, 9)
    if (i % 3 === 0) {
      add('note', b.door.x + 0.2, b.door.y + 0.2, b.door.z + 0.42, 3)
    }
  }
  for (const i of level.islands) {
    if (i.kind === 1) {
      for (let k = 0; k < 3; k++) {
        const a = k * 2.1
        add('bubble', i.x + Math.cos(a) * i.r * 0.5, i.y + Math.sin(a) * i.r * 0.5, i.z + 0.6, 12)
      }
      add('grill', i.x + i.r * 0.6, i.y - i.r * 0.3, i.z + 0.9, 12)
      add('coal', i.x + i.r * 0.6, i.y - i.r * 0.3, i.z + 0.8, 8)
      add('note', i.x - i.r * 0.4, i.y, i.z + 1.6, 5, { size: 1.6 })
    }
    if (i.kind === 4) {
      for (let k = 0; k < 4; k++) {
        add('spa', i.x + Math.cos(k * 1.57) * 1.4, i.y + Math.sin(k * 1.57) * 1.4, i.z - 2.4, 11)
      }
    }
  }
  yield

  // ---- hot ground
  for (const q of level.land.steam) {
    add('spa', q.x, q.y, q.z, q.r > 0.7 ? 9 : 5, {
      size: Math.min(0.8, 0.22 + q.r * 0.3),
      wide: Math.min(1, q.r * 0.4),
    })
  }
  for (const q of level.land.lava) {
    add('murk', q.x, q.y, q.z + 0.3, 22, { size: 0.75, wide: Math.max(0.6, q.r * 0.6) })
    add('ember', q.x, q.y, q.z + 0.1, 46, { wide: Math.max(0.8, q.r * 0.9) })
  }

  // ---- water that falls
  for (const [i, q] of level.falls.entries()) {
    const [x, y] = [(q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2]
    const wide = Math.max(0.5, Math.hypot(q.a[0] - q.b[0], q.a[1] - q.b[1]))
    const [ox, oy] = q.out ?? [0, 0]
    const of = `fall ${i}`
    const high = Math.min(40, q.top - q.bottom)
    const lands = Number.isFinite(q.bottom) && q.bottom > -900
    const reach = 0.12 + Math.min(0.24 * Math.sqrt(high), 0.8)
    if (lands) {
      add('mist', x + ox * reach, y + oy * reach, q.bottom + 0.1, Math.min(20, 7 + high * 0.6), {
        of,
        size: Math.min(1, 0.26 + high * 0.035),
        wide: Math.min(2.4, 0.5 + wide * 0.4),
        v: [ox * 0.3, oy * 0.3, 0.1],
      })
      add('drops', x + ox * reach, y + oy * reach, q.bottom + 0.05, Math.min(44, 14 + high * 1.6), {
        of,
        wide: Math.min(1.8, 0.6 + wide * 0.3),
        v: [ox * 0.4, oy * 0.4, 0],
      })
    }
    // A long one comes apart on the way down.
    if (high > 7) {
      for (const t of lands ? [0.7] : [0.55, 0.85]) {
        add('mist', x + ox * (reach + 0.3), y + oy * (reach + 0.3), q.top - high * t, 7, {
          of,
          size: 0.4 + t * 0.35,
          wide: 0.7 + wide * 0.2,
          v: [ox * 0.2, oy * 0.2, -1.1],
        })
      }
    }
  }
  yield

  // ---- what trees let go of
  const where = forest['where']
  const forms = forest['forms'] as Array<{ name: string }>
  const groves = new Map<string, { x: number; y: number; z: number; n: number; kind: string }>()
  for (let i = 0; i < where.length; i += 8) {
    const kind = forms[where[i + 5]!]?.name
    if (kind === undefined || SHEDS[kind] === undefined) {
      continue
    }
    // A tree on the underside lets go of nothing that falls up.
    const [x, y, z] = [where[i]!, where[i + 1]!, where[i + 2]!]
    const key = `${kind},${Math.floor(x / 7)},${Math.floor(y / 7)}`
    const g = groves.get(key) ?? { x: 0, y: 0, z: 0, n: 0, kind }
    g.x += x
    g.y += y
    g.z += z
    g.n++
    groves.set(key, g)
  }
  const many = [...groves.values()]
    .map((g) => ({ ...g, x: g.x / g.n, y: g.y / g.n, z: g.z / g.n }))
    .filter((g) => g.z > level.main.z - 40 && Number.isFinite(ground(g.x, g.y)) && g.z > ground(g.x, g.y) - 0.5)
    .sort((a, b) => b.n - a.n)
  for (const [i, g] of many.slice(0, 70).entries()) {
    const [near, wide] = SHEDS[g.kind]!
    const o = { floor: ground(g.x, g.y) + 0.02, ...(g.kind === 'ginkgo' && { tint: GOLD }) }
    add(near, g.x, g.y, g.z - 0.4, near === 'green' ? 7 : Math.min(80, 26 + g.n * 7), o)
    if (wide && i < 22 && g.n > 2) {
      add(wide, g.x, g.y, g.z + 0.6, 90, o)
    }
  }
  yield

  for (const q of level.land.sparks) {
    add('firefly', q.x, q.y, q.z, Math.min(40, 14 + q.r * 4), { wide: Math.max(0.5, q.r / 3) })
  }

  // ---- each biome its own air
  const spots = (biome: Biome, most: number, apart: number) => {
    const got: Array<[number, number, number]> = []
    for (let k = 0; k < most * 70 && got.length < most; k++) {
      const [x, y] = [
        f.px(0) + rng.next() * (f.px(f.nx - 1) - f.px(0)),
        f.py(0) + rng.next() * (f.py(f.ny - 1) - f.py(0)),
      ]
      const z = ground(x, y)
      if (
        !Number.isFinite(z) ||
        level.biomes.at(x, y, z) !== biome ||
        got.some((g) => Math.hypot(g[0] - x, g[1] - y) < apart)
      ) {
        continue
      }
      got.push([x, y, z])
    }
    return got
  }
  for (const biome of new Set(level.biomes.zones.map((z) => z.biome))) {
    const area = level.biomes.zones.filter((z) => z.biome === biome).reduce((s, z) => s + z.area, 0)
    const room = Math.min(1, area / 900)
    const at = (most: number, apart = 5) => spots(biome, Math.max(2, Math.round(most * room)), apart)
    if (['jungle', 'swamp', 'autumn', 'rice', 'redwood', 'blossom'].includes(biome)) {
      for (const [x, y, z] of at(9)) {
        add('firefly', x, y, z + 0.15, biome === 'swamp' || biome === 'jungle' ? 22 : 13)
      }
    }
    if (biome === 'glow') {
      for (const [x, y, z] of at(16)) {
        add('spore', x, y, z + 0.1, 20)
        add('firefly', x, y, z + 0.2, 7, { tint: '#8affff' })
      }
    }
    if (['downtown', 'highland', 'savanna', 'blossom', 'rice'].includes(biome)) {
      for (const [i, [x, y, z]] of at(12).entries()) {
        add('pollen', x, y, z + 0.1, 16)
        if (i % 2 !== 0) {
          add('seed', x, y, z + 0.25, 7, { floor: z })
        }
      }
    }
    if (biome === 'swamp' || biome === 'rice') {
      for (const [x, y, z] of at(8)) {
        add('dragonfly', x, y, z + 0.25, 4)
      }
    }
    if (biome === 'desert' || biome === 'savanna') {
      for (const [x, y, z] of at(biome === 'desert' ? 14 : 5, 6)) {
        add('sand', x, y, z + 0.05, 12, { floor: z })
        add('grain', x, y, z + 0.05, 34, { floor: z })
      }
    }
    if (biome === 'volcano') {
      for (const [x, y, z] of at(9)) {
        add('ash', x, y, z, 26, { floor: z + 0.02 })
        add('ember', x, y, z + 0.1, 5, { size: 0.7, wide: 3 })
      }
    }
    if (biome === 'swarf') {
      for (const [x, y, z] of at(9)) {
        add('chip', x, y, z, 14, { floor: z + 0.03 })
        add('glint', x, y, z + 0.05, 10)
      }
    }
    if (biome === 'alps' || biome === 'tundra') {
      for (const [x, y, z] of at(12)) {
        add('frost', x, y, z + 0.03, 16)
        add('diamond', x, y, z, 12, { floor: z })
      }
      // Snow blows off the steep sides of a hill of snow. Not off the edge of the metal: there it looks like smoke out of nothing.
      const edges = spots(biome, 60, 2.5)
        .filter(([x, y, z]) => z > f.heightAt(x, y) + 1.2 && !byRail(x, y, 5))
        .map((q) => ({
          q,
          drop:
            q[2] -
            Math.min(
              ...[0, 1.57, 3.14, 4.71].map((a) => {
                const h = ground(q[0] + Math.cos(a) * 2, q[1] + Math.sin(a) * 2)
                return Number.isFinite(h) ? h : q[2] - 9
              }),
            ),
        }))
        .sort((a, b) => b.drop - a.drop)
      for (const {
        q: [x, y, z],
      } of edges.slice(0, Math.round(11 * room) + 2)) {
        add('spindrift', x, y, z + 0.1, 16)
      }
    }
    if (biome === 'coast') {
      for (const [x, y, z] of at(5)) {
        add('mist', x, y, z, 4, { size: 0.35 })
      }
    }
    yield
  }
  for (const p of level.land.ponds.slice(0, 10)) {
    const a = rng.range(0, 6.28)
    add('lap', p.x + Math.cos(a) * p.r * 0.8, p.y + Math.sin(a) * p.r * 0.8, p.z + 0.05, 5)
  }
  return out
}
