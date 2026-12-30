/** Water on a part: moats, lakes, harbours, canals and the rivers that run off flat ground. */
import { or } from '../../../core/must'
import { distanceTo, GRASS, type Mayor, quad, sizeOf } from '../plan/build'
import { overLake } from '../bridges/plan'
import { contours, edt, type Field, type P2, type Plateau, resample, smoothLoop } from '../streets/grid'
import * as H from './houses'
import { RIBS, lamp } from '../render/kit'
import { dress } from './climb'
import { cumulative, findWater, type Water } from '../streets/roads'
import * as S from './structures'
import { type Ledge, setLot, scatter, ledge, cottages } from './ledges'
import { TAU } from '../sim/geom'

/** A groove filled to the brim, nearly. Ships go round it. */
export const moat = (m: Mayor, p: Plateau) => {
  const { f, level } = m
  level.served.add(p.id)
  const cells: Array<number> = []
  for (let y = p.y0; y <= p.y1; y++) {
    for (let x = p.x0; x <= p.x1; x++) {
      const n = x + f.nx * y
      if (f.comp[n] === p.id + 1) {
        cells.push(n)
        m.occ[n] = m.wet[n] = 1
      }
    }
  }
  const own = (n: number) => (f.comp[n] === p.id + 1 ? 1 : 0)
  const water: Water = {
    loops: contours(f, own, 0.5, p).map((l) => smoothLoop(l, 3)),
    z: p.z + p.rise * 0.62,
    area: cells.length * f.c * f.c,
    center: p.spot,
    river: true,
    plateau: p.id,
    cells,
  }
  level.waters.push(water)
  spill(m, water)
  if (!level.sights.some((s) => s.id === 'port')) {
    level.sights.push({
      id: 'port',
      label: 'Harbor',
      icon: 'anchor',
      at: [p.spot[0], p.spot[1], water.z],
      from: [0, 0],
      far: 34,
      lift: 0.62,
    })
  }
}
/** The same shore without its narrow corners: where not even a rowing boat fits there is no water. */
const roomy = (f: Field, p: Plateau, rim: (n: number) => number) => {
  const [w, h] = [p.x1 - p.x0 + 5, p.y1 - p.y0 + 5]
  const at = (n: number) => (n % f.nx) - p.x0 + 2 + w * (Math.floor(n / f.nx) - p.y0 + 2)
  const wet = new Uint8Array(w * h)
  for (let y = p.y0; y <= p.y1; y++) {
    for (let x = p.x0; x <= p.x1; x++) {
      const n = x + f.nx * y
      if (rim(n) > 0) {
        wet[at(n)] = 1
      }
    }
  }
  const tight = Uint8Array.from(edt(wet, w, h), (d) => (d * f.c > 0.6 ? 0 : 1))
  const off = edt(tight, w, h)
  return (n: number) => Math.min(rim(n), 0.9 - (off[at(n)] ?? 9) * f.c)
}
/** A pocket floor full of water, with a beach on the inside corners. */
export const lake = (m: Mayor, l: Ledge, place: number, name: string, open: boolean) => {
  const { p } = l
  const { f, level, rng } = m
  const k = level.kit
  level.served.add(p.id)
  setLot(m, p, 0.05)
  const shore = Math.min(2.2, p.inradius * 0.38)
  const own = (n: number) => f.comp[n] === p.id + 1
  const rim = roomy(f, p, (n) =>
    own(n)
      ? f.dist[n]! - shore - 0.5 * Math.sin(f.px(n % f.nx) * 0.45) - 0.4 * Math.cos(f.py(Math.floor(n / f.nx)) * 0.38)
      : -1,
  )
  level.plates.add(
    contours(
      f,
      m.laid((n) => (own(n) ? Math.min(m.lot[n]!, 0.3 - rim(n)) : -1)),
      0,
      m.round(p),
    ),
    p.z + 0.1,
    GRASS,
    0,
    2,
  )
  // Nothing under the water: from afar the beach would shine through it.
  level.plates.add(
    contours(f, (n) => (own(n) ? Math.min(rim(n) + 0.55, 0.45 - rim(n)) : -1), 0, p),
    p.z + 0.115,
    '#e0cf9f',
    0,
    2,
  )
  const cells: Array<number> = []
  for (let y = p.y0; y <= p.y1; y++) {
    for (let x = p.x0; x <= p.x1; x++) {
      const n = x + f.nx * y
      if (rim(n) > 0) {
        cells.push(n)
      }
      if (rim(n) > -0.3) {
        m.occ[n] = 1
      }
    }
  }
  const loops = contours(f, rim, 0, p).map((l) => smoothLoop(l, 3))
  if (loops.length === 0 || cells.length < 40) {
    return
  }
  level.waters.push({
    loops,
    z: p.z + 0.14,
    area: cells.length * f.c * f.c,
    center: p.spot,
    river: false,
    plateau: p.id,
    cells,
  })
  level.lake ??= { loops: [], z: p.z + 0.14, x: p.spot[0], y: p.spot[1] }
  m.spot('landmark', p.spot[0], p.spot[1], p.z, Math.min(6, p.inradius * 0.6), 0.4, name, { use: 'park', place })
  if (!level.sights.some((s) => s.id === 'lake')) {
    level.sights.push({
      id: 'lake',
      label: name,
      icon: 'sailboat',
      at: [p.spot[0], p.spot[1], p.z],
      from: [0, 0],
      far: Math.max(16, p.inradius * 3.4),
      lift: 0.8,
    })
  }
  if (open) {
    for (const loop of l.loops) {
      dress(m, loop, l.z, l.wide)
    }
  }
  overLake(m, p, rim)
  // Beach huts and umbrellas, then trees behind them.
  scatter(m, p, p.area * 1.1, (x, y) => {
    const n = f.at(x, y)
    if (rim(n) > -0.9 && rng.chance(0.5)) {
      if (m.claim(x, y, 0, 0.42, 0.42, p, 0.1)) {
        k.at(x, y, p.z + 0.115, 0, rng.next())
          .put('box', 0, 0, 0, 0.02, 0.02, 0.4, '#e9e2d2')
          .put('cone', 0, 0, 0.3, 0.46, 0.46, 0.14, rng.pick(['#e2674a', '#f0c04f', '#4aa3a2', '#f7f2ea']))
      }
    } else {
      const s = rng.range(0.5, 1)
      if (m.claim(x, y, 0, s * 0.42, s * 0.42, p, 0.1)) {
        m.nursery.tree(x, y, p.z + 0.1, s, rng.chance(0.3))
      }
    }
  })
}
/** How far the water of a harbour is from its walls, and the quay between the two. */
const basin = (m: Mayor, p: Plateau, quay: number) => {
  const { f } = m
  const own = (n: number) => f.comp[n] === p.id + 1
  const wall = distanceTo(f, (n) => !own(n) && f.height[n]! > p.z + 1)
  // At the corners of a ledge the wall is far enough away too, but a puddle on a corner is no harbour.
  const seen = new Set<number>()
  const wet = (n: number) => (own(n) ? wall[n]! - quay : -1)
  for (let y = p.y0; y <= p.y1; y++) {
    for (let x = p.x0; x <= p.x1; x++) {
      const s = x + f.nx * y
      if (seen.has(s) || !(wet(s) > 0)) {
        continue
      }
      const all = [s]
      seen.add(s)
      for (let q = 0; q < all.length; q++) {
        for (const o of [all[q]! - 1, all[q]! + 1, all[q]! - f.nx, all[q]! + f.nx]) {
          if (!seen.has(o) && wet(o) > 0) {
            seen.add(o)
            all.push(o)
          }
        }
      }
      if (all.length * f.c * f.c < 40) {
        for (const n of all) {
          wall[n] = quay - 0.3
        }
      }
    }
  }
  return { own, wall, wet }
}
export const quayside = (m: Mayor, p: Plateau, quay: number): Ledge => {
  const { f } = m
  const { own, wet } = basin(m, p, quay)
  for (let y = p.y0; y <= p.y1; y++) {
    for (let x = p.x0; x <= p.x1; x++) {
      const n = x + f.nx * y
      if (own(n)) {
        m.lot[n] = Math.min(f.dist[n]! - 0.05, -wet(n), m.road[n]!)
      }
    }
  }
  return ledge(m, p, p.z + 0.424, 0.55, 0.6, (n) =>
    own(n) && (m.occ[n] ?? 0) === 0 ? Math.min(f.dist[n]! - 0.05, -wet(n)) : -1,
  )
}
/** An open pocket: quays along its walls, water in the middle, and over the edge where it is open. */
export const harbour = (m: Mayor, l: Ledge, place: number, quay: number, open: boolean) => {
  const { f, level, rng } = m
  const { p } = l
  const k = level.kit
  level.served.add(p.id)
  const { own, wall, wet } = basin(m, p, quay)
  const z = p.z + 0.42
  const cells: Array<number> = []
  for (let y = p.y0; y <= p.y1; y++) {
    for (let x = p.x0; x <= p.x1; x++) {
      const n = x + f.nx * y
      if (!own(n)) {
        continue
      }
      m.lot[n] = Math.min(f.dist[n]! - 0.05, -wet(n), m.road[n]!)
      if (wet(n) > 0) {
        cells.push(n)
      }
    }
  }
  level.plates.add(
    contours(
      f,
      m.laid((n) => (own(n) && (m.occ[n] ?? 0) === 0 ? Math.min(f.dist[n]! - 0.05, -wet(n)) : -1)),
      0,
      m.round(p),
    ),
    z,
    '#aaa396',
    0.42,
    2,
    '#7d766b',
  )
  const loops = contours(f, (n) => Math.min(wet(n), f.dist[n]! + 0.1), 0, p).map((l) => smoothLoop(l, 2))
  const water: Water = {
    loops,
    z: p.z + 0.2,
    area: cells.length * f.c * f.c,
    center: p.spot,
    river: false,
    plateau: p.id,
    cells,
  }
  level.waters.push(water)
  spill(m, water)
  if (open) {
    for (const loop of l.loops) {
      dress(m, loop, l.z, l.wide)
    }
  }
  const place2 = (
    w: number,
    d: number,
    tries: number,
    most: number,
    fn: (x: number, y: number, a: number) => void,
    need = 0.3,
  ) => {
    let n = 0
    for (let i = 0; i < tries && n < most; i++) {
      const [x, y] = [rng.range(f.px(p.x0), f.px(p.x1)), rng.range(f.py(p.y0), f.py(p.y1))]
      const c = f.at(x, y)
      if (c < 0 || !own(c)) {
        continue
      }
      // Square to the nearest wall.
      const e = 1
      const gx = f.sample(wall, x + e, y) - f.sample(wall, x - e, y)
      const gy = f.sample(wall, x, y + e) - f.sample(wall, x, y - e)
      const a = Math.atan2(gy, gx) + Math.PI / 2
      if (!m.claim(x, y, a, w, d, p, need)) {
        continue
      }
      k.at(x, y, z, a, rng.next())
      fn(x, y, a)
      level.glows.push({ x, y, z, a: 0.7 })
      n++
    }
  }
  // Ship-to-shore cranes at the water's edge, booms over the basin.
  let cranes = 0
  for (const loop of loops) {
    for (const [x, y] of resample(loop, 6.5, true)) {
      const [gx, gy] = [
        f.sample(wall, x + 1, y) - f.sample(wall, x - 1, y),
        f.sample(wall, x, y + 1) - f.sample(wall, x, y - 1),
      ]
      const a = Math.atan2(gy, gx)
      const [qx, qy] = [x - Math.cos(a) * 0.95, y - Math.sin(a) * 0.95]
      if (cranes > 5 || !m.claim(qx, qy, a, 1, 1.1, p, 0.1)) {
        continue
      }
      cranes++
      const c = rng.pick(['#a5483a', '#3f6478', '#b08a3c'])
      k.at(qx, qy, z, a, rng.next())
      for (const u of [-0.4, 0.4]) {
        for (const v of [-0.5, 0.5]) {
          k.put('box', u, v, 0, 0.1, 0.1, 2.3, c)
        }
      }
      for (const u of [-0.4, 0.4]) {
        k.put('box', u, 0, 2.2, 0.12, 1.1, 0.12, c)
      }
      for (const v of [-0.5, 0.5]) {
        k.bar('box', [-0.4, v, 0.1], [0.4, v, 2.2], 0.05, c)
          .bar('box', [0.4, v, 0.1], [-0.4, v, 2.2], 0.05, c)
          .put('box', 0, v, 1.1, 0.8, 0.07, 0.07, c)
      }
      k.put('box', -0.5, 0, 2.42, 0.6, 0.4, 0.34, '#d9d6cd', RIBS).put('box', 1.9, 0.0, 2.32, 0.3, 0.26, 0.2, '#e4e2da')
      for (let u = -0.8; u < 2.7; u += 0.35) {
        k.bar('box', [u, 0.07, 2.32], [u + 0.18, -0.07, 2.44], 0.025, c)
      }
      k.put('box', 0.8, 0.08, 2.3, 4, 0.035, 0.16, c)
        .put('box', 0.8, -0.08, 2.3, 4, 0.035, 0.16, c)
        .bar('box', [0, 0, 3.1], [2.6, 0, 2.4], 0.045, c)
        .bar('box', [0, 0, 3.1], [-1, 0, 2.4], 0.045, c)
        .put('box', 0, 0, 2.3, 0.1, 0.1, 0.85, c)
        .put('box', 0, 0, 2.24, 0.3, 1.1, 0.06, c)
      k.put('box', 1.9, 0, 2.1, 0.22, 0.2, 0.18, '#e8e4d8')
        .put('box', 1.9, 0, 1.2, 0.02, 0.02, 0.9, '#3a3d44')
        .put(
          'box',
          1.9,
          0,
          1,
          0.8,
          0.3,
          0.26,
          rng.pick(['#8e4a3a', '#3f6478', '#5f7a56', '#b08246']),
          RIBS,
          Math.PI / 2,
        )
      k.put('ball', 0, 0, 3.15, 0.12, 0.12, 0.12, '#ff3b30', lamp(9, 0.1))
      m.spot('landmark', qx, qy, z, 0.8, 3, `Port of Coolant, crane ${cranes}`, { use: 'quay', place })
    }
  }
  H.district('harbour')
  if (open) {
    // Warehouses first, facing the walk, then whoever works in them.
    const long = l.loops.reduce((q, loop) => q + cumulative([...loop, loop[0]!])[loop.length]!, 0)
    cottages(
      m,
      l,
      place,
      'Quayside',
      Math.max(26, Math.min(64, Math.round(long / 9))),
      () => H.district('harbour'),
      () => rng.range(1.2, 2.3),
    )
    // And trees along the walk, on its inside.
    for (const loop of l.loops) {
      resample(loop, 2.7, true).forEach(([x, y], i, all) => {
        const [u, v] = all[(i + 1) % all.length]!
        const far = or(Math.hypot(u - x, v - y), 1)
        const [a, b, size] = [
          x - ((v - y) / far) * (l.wide / 2 + 0.5),
          y + ((u - x) / far) * (l.wide / 2 + 0.5),
          rng.range(0.65, 1.05),
        ]
        if (rng.chance(0.8) && m.claim(a, b, 0, 0.5, 0.5, p, 0.05)) {
          m.nursery.tree(a, b, z, size, rng.chance(0.2))
        }
      })
    }
  }
  place2(1.75, 1.25, 400, 9, () => S.containers(k, rng), 0.12)
  scatter(m, p, 220, (x, y) => {
    if (m.claim(x, y, 0, 0.3, 0.3, p, 0.2)) {
      if (rng.chance(0.4)) {
        m.lampAt(x, y, z, rng.range(0, 6), 0.7)
      } else {
        k.at(x, y, z, rng.range(0, 6), rng.next()).put(
          'cyl',
          0,
          0,
          0,
          0.2,
          0.2,
          0.26,
          rng.pick(['#c0503c', '#3b7ea1', '#8a6544']),
        )
      }
    }
  })
  level.sights.push({
    id: 'port',
    label: 'Harbor',
    icon: 'anchor',
    at: [p.spot[0], p.spot[1], p.z],
    from: [0, 0],
    far: Math.max(24, p.inradius * 3.6),
    lift: 0.62,
  })
}
/** Water falls wherever it looks over a drop. */
const spill = (m: Mayor, w: Water) => {
  const { f, level } = m
  const wet = new Set(w.cells)
  for (const n of w.cells) {
    for (const [d, ex, ey] of [
      [1, 1, 0],
      [-1, -1, 0],
      [f.nx, 0, 1],
      [-f.nx, 0, -1],
    ] as const) {
      const q = n + d
      if (wet.has(q) || !(f.height[q]! < w.z - 4)) {
        continue
      }
      const [x, y] = [f.px(n % f.nx) + (ex * f.c) / 2, f.py(Math.floor(n / f.nx)) + (ey * f.c) / 2]
      const h = f.c / 2
      const low = f.heightAt(x + ex * 1.2, y + ey * 1.2)
      level.falls.push({
        a: [x - ey * h, y + ex * h],
        b: [x + ey * h, y - ex * h],
        top: w.z,
        bottom: Number.isFinite(low) ? low : Math.max(m.part.min.z - 6, w.z - 30),
        out: [ex, ey],
      })
    }
  }
}
/** A groove between two banks: a canal if it is shallow. */
export const canals = (m: Mayor, p: Plateau) => {
  const { f, level } = m
  const out = findWater(f, p).filter((w) => w.area > 60 && !w.cells.some((n) => (m.occ[n] ?? 0) !== 0))
  for (const w of out) {
    level.waters.push(w)
    const deep = p.z - f.height[w.cells[w.cells.length >> 1]!]!
    const place = m.place(
      `slot, ${m.mm(deep)} deep, ${m.mm(Math.sqrt(w.area))} mm of it at least`,
      w.river ? 'the river. It had a bed already' : 'a canal',
      ...w.center,
      w.z,
      4,
    )
    for (const n of w.cells) {
      m.occ[n] = m.wet[n] = 1
    }
    for (const q of f.plateaus) {
      if (w.cells.includes(f.at(q.spot[0], q.spot[1]))) {
        level.served.add(q.id)
      }
    }
    const c = w.cells[w.cells.length >> 1]!
    const at: P2 = [f.px(c % f.nx), f.py(Math.floor(c / f.nx))]
    m.spot('landmark', at[0], at[1], w.z - 0.2, 1.6, 0.4, 'River Kerf', { use: 'park', place })
    if (!level.sights.some((s) => s.id === 'river')) {
      level.sights.push({
        id: 'river',
        label: 'The river',
        icon: 'boat',
        at: [at[0], at[1], w.z],
        from: [0, 0],
        far: 30,
        lift: 0.7,
      })
    }
    spill(m, w)
  }
  return out
}
/** Trees and lamps on both banks. Only once the town has its place: until then nobody knows what grows here. */
export const banksOf = (m: Mayor, loops: Array<Array<P2>>, z: number) => {
  const { f, level, rng } = m
  const k = level.kit
  for (const l of loops) {
    resample(l, 1.6, true).forEach(([x, y], i, all) => {
      const [bx, by] = all[(i + 1) % all.length]!
      const len = or(Math.hypot(bx - x, by - y), 1)
      const [ox, oy] = [x + ((by - y) / len) * 0.5, y - ((bx - x) / len) * 0.5]
      const q = f.at(ox, oy)
      // Not only the spot itself: a crown is wider than that, and a house may begin right beside it.
      if (
        q < 0 ||
        (m.occ[q] ?? 0) !== 0 ||
        Math.abs(f.height[q]! - z) > 0.1 ||
        m.plots.hits(quad(ox, oy, 0, 0.5, 0.5), z)
      ) {
        return
      }
      if (i % 3 === 0) {
        m.sticks.push({ x: ox, y: oy, z, ball: k.many('ball'), box: k.many('box') })
      }
      if (i % 3 === 0) {
        k.at(ox, oy, z, 0, rng.next())
          .put('ball', 0, 0, 0.3, 0.12, 0.12, 0.12, '#ffd08a', lamp(7, 0.1))
          .put('box', 0, 0, 0, 0.03, 0.03, 0.3, '#3a3d44')
      } else if (rng.chance(0.5)) {
        m.nursery.tree(ox, oy, z, rng.range(0.5, 0.8))
      }
      if (i % 3 === 0) {
        level.glows.push({ x: ox, y: oy, z, a: 0.6 })
      }
    })
  }
}
/** Big flat ground with no water of its own gets a lake, and a river that finds the edge. */
export const stream = (m: Mayor, p: Plateau) => {
  const { f, level, rng } = m
  const ids = new Set(f.plateaus.filter((q) => Math.abs(q.z - p.z) < 0.06).map((q) => q.id + 1))
  const [cx, cy] = p.spot
  const reach = Math.sqrt(p.area)
  const rad = Math.min(8.5, p.inradius * 0.26)
  let best: { path: Array<P2>; lake: P2; score: number } | null = null
  for (let t = 0; t < 140; t++) {
    const a0 = rng.range(0, TAU)
    const off = rng.range(0.1, 0.26) * reach
    const lake: P2 = [cx + Math.cos(a0) * off, cy + Math.sin(a0) * off]
    if (f.sample(f.dist, ...lake) < rad + 11) {
      continue
    }
    const a = a0 + rng.range(-1.1, 1.1)
    const [w1, w2, bend] = [rng.range(0, 6), rng.range(0, 6), rng.range(0.3, 0.6)]
    let [x, y] = lake
    const path: Array<P2> = [lake]
    let score = rng.range(0, 14)
    let end = false
    for (let s = 0; s < reach * 1.6; s += 0.5) {
      const g = a + bend * Math.sin(s * 0.085 + w1) + 0.25 * Math.sin(s * 0.21 + w2)
      x += Math.cos(g) * 0.5
      y += Math.sin(g) * 0.5
      const n = f.at(x, y)
      path.push([x, y])
      if (n < 0 || !ids.has(f.comp[n]!)) {
        // Room to fall: not down a hole hardly wider than itself, where it would only stand round the rim.
        end = (
          [
            [0, 0],
            [3, 0],
            [6, 0],
            [2, 2.5],
            [2, -2.5],
          ] as const
        ).every(
          ([u, v]) =>
            !(f.heightAt(x + Math.cos(g) * u - Math.sin(g) * v, y + Math.sin(g) * u + Math.cos(g) * v) > p.z - 4),
        )
        break
      }
      // Straight at the edge, not along it.
      if (f.dist[n]! < 5 && s > rad) {
        score -= 0.6
      }
      if ((m.occ[n] ?? 0) !== 0 && !level.rail) {
        score -= 5
      }
    }
    if (!end) {
      continue
    }
    // It has to come off the edge squarely, and clear of a corner.
    score += Math.min(path.length * 0.5, 60) * 0.35
    if (!best || score > best.score) {
      best = { path, lake, score }
    }
  }
  if (!best) {
    return false
  }
  const { path, lake } = best
  const line = resample(path, 0.5)
  const near = new Float32Array(f.nx * f.ny).fill(9)
  const at = (x: number, y: number, r: number) => {
    const w = r + 3
    for (let j = Math.floor((y - w - f.oy) / f.c); j <= (y + w - f.oy) / f.c; j++) {
      for (let i = Math.floor((x - w - f.ox) / f.c); i <= (x + w - f.ox) / f.c; i++) {
        if (i < 0 || j < 0 || i >= f.nx || j >= f.ny) {
          continue
        }
        const n = i + f.nx * j
        near[n] = Math.min(near[n]!, Math.hypot(f.px(i) - x, f.py(j) - y) - r)
      }
    }
  }
  line.forEach(([x, y], i) => at(x, y, 1.35 + 0.35 * Math.sin(i * 0.05) + Math.min(0.9, (i / line.length) * 0.9)))
  for (let a = 0; a < TAU; a += 0.35) {
    at(
      lake[0] + Math.cos(a) * rad * 0.42 * (1 + 0.4 * Math.sin(a * 2 + 1)),
      lake[1] + Math.sin(a) * rad * 0.36,
      rad * 0.58,
    )
  }
  const cells: Array<number> = []
  for (let n = 0; n < near.length; n++) {
    if (!ids.has(f.comp[n]!) || near[n]! > 0.12) {
      continue
    }
    m.occ[n] = m.wet[n] = 1
    if (near[n]! <= 0) {
      cells.push(n)
    }
  }
  const loops = contours(f, (n) => (ids.has(f.comp[n]!) ? -near[n]! : -1), 0).map((l) => smoothLoop(l, 2))
  if (loops.length === 0) {
    return false
  }
  const w: Water = {
    loops,
    z: p.z + 0.05,
    area: cells.length * f.c * f.c,
    center: lake,
    river: true,
    plateau: p.id,
    cells,
  }
  level.waters.push(w)
  const place = m.place(
    `${sizeOf(m, p)} of dead flat face`,
    'somewhere for the coolant to run off. It chose this way',
    ...lake,
    p.z,
    rad,
  )
  m.spot('landmark', lake[0], lake[1], p.z, rad * 0.8, 0.3, 'Lake Coolant', { use: 'park', place })
  const q = line[Math.floor(line.length * 0.6)]!
  m.spot('landmark', q[0], q[1], p.z, 1.4, 0.3, 'River Kerf', { use: 'park', place })
  level.sights.push({
    id: 'river',
    label: 'Lake Coolant',
    icon: 'sailboat',
    at: [lake[0], lake[1], p.z + 0.5],
    from: [0, 0],
    far: 34,
    lift: 0.6,
  })
  spill(m, w)
  return true
}
