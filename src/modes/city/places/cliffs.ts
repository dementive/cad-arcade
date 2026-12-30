/** Where ground ends in a drop: streets on brackets, houses with their backs to the wall, rooms cut into the rock, and vines and climbers on its face. */
import { must, or } from '../../../core/must'
import type { Steps } from '../plan/pace'
import { Vector3 } from 'three'
import { raycast } from '../../../core/surface'
import { type Mayor, quad } from '../plan/build'
import { contours, type P2, pathLength, resample, smoothLoop } from '../streets/grid'
import * as H from './houses'
import { PLANKS, lamp } from '../render/kit'
import { arrive, blocked, drape, landing, lift, pathTo, snap } from './climb'
import { cards, loreCard } from '../plan/lore'
import { nearest } from '../streets/mapper'
import { doorOf, enrol } from '../streets/registry'
import type { Pt } from '../streets/streetmap'
import * as S from './structures'

/** Walls stay mostly bare. A few upright things hang on where the wall is high enough. */
const CLIFF = [
  'a cliff. Rents are lower the further down you look',
  'a cliff. Upright houses only, by law and by physics',
  'a cliff. The gardens are mostly vertical',
  'a cliff. Deliveries by basket',
  'a cliff. The brackets were extra',
  'a cliff. The goats were here first',
]
export function* cliffs(m: Mayor): Steps {
  const { f, level, rng, part } = m
  const k = level.kit
  // Where does ground end in a drop? Walk along every such edge.
  interface Edge {
    x: number
    y: number
    nx: number
    ny: number
    top: number
    low: number
    run: number
  }
  const edges: Array<Edge> = []
  let run = 0
  for (const p of f.plateaus) {
    if (p.area < 25) {
      continue
    }
    for (const l of contours(f, (n) => (f.comp[n] === p.id + 1 ? 1 : 0), 0.5, p)) {
      if (pathLength(l, true) < 9) {
        continue
      }
      const pts = smoothLoop(resample(l, 0.8, true), 3)
      run++
      pts.forEach(([x, y], i) => {
        const [a, b] = [pts[(i + pts.length - 1) % pts.length]!, pts[(i + 1) % pts.length]!]
        const len = or(Math.hypot(b[0] - a[0], b[1] - a[1]), 1)
        const [nx, ny] = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len]
        let low = f.heightAt(x + nx * 1.6, y + ny * 1.6)
        if (low > p.z - 4) {
          run += 0.001
          return
        }
        if (!Number.isFinite(low)) {
          low = part.min.z
        }
        if (p.z - low > 4) {
          edges.push({ x, y, nx, ny, top: p.z, low, run })
        }
      })
      run = Math.ceil(run) + 1
    }
  }
  if (edges.length === 0) {
    return
  }
  const length = edges.length * 0.8
  const point = (e: Edge, z: number, far = 5) => snap(m, e.x + e.nx * 2.2, e.y + e.ny * 2.2, z, -e.nx, -e.ny, far)
  const used: Array<{ x: number; y: number; z: number; r: number }> = []
  const clear = (x: number, y: number, z: number, r: number) =>
    !used.some((u) => Math.hypot(u.x - x, u.y - y) < u.r + r && Math.abs(u.z - z) < 5) &&
    !level.falls.some((u) => Math.hypot(u.a[0] - x, u.a[1] - y) < r + 0.8) &&
    !level.lifts.some((u) => Math.hypot(u.x - x, u.y - y) < r + 1.4)
  /** What the Toolpath API says about the wall behind a point. */
  const wall = (p: S.WallPoint, z: number) => {
    const hit = m.trade && raycast(part, new Vector3(p.x + p.nx, p.y + p.ny, z), new Vector3(-p.nx, -p.ny, 0), 2)
    const r = hit ? must(m.trade, 'trade').regionAt(hit.triangle) : -1
    return r < 0 ? null : { cut: must(m.trade, 'trade').under(r), ops: must(m.trade, 'trade').opsAt(r) }
  }
  const place = (e: Edge, p?: S.WallPoint, z = 0, covered = false) => {
    const w = p && wall(p, z)
    const under = covered ? w?.cut : null
    const [what, is] = [`vertical wall, ${m.mm(e.top - e.low)} mm high`, rng.pick(CLIFF)]
    return m.place(
      under
        ? `${under.type.replace(/_/g, ' ').replace('tslot', 'T-slot')}${under.dir.z > 0.9 ? '' : ', seen from the side'}`
        : what,
      (under ? 'a covered arcade' : is) + (w && w.ops.length !== 0 ? `. ${must(m.trade, 'trade').est(w.ops)}` : ''),
      e.x,
      e.y,
      e.top,
      6,
    )
  }

  // ---- streets on brackets, houses with their backs to the wall
  const strip = (i0: number, n: number, z: number, own = false, far = 5) => {
    const pts: Array<S.WallPoint> = []
    for (let i = i0; i < i0 + n && i < edges.length && i >= 0; i++) {
      const e = edges[i]!
      if (e.run !== edges[i0]!.run) {
        break
      }
      const p = z - e.low > 2.4 && e.top - z > 2.8 ? point(e, z, far) : null
      const q = p && point(e, z + 1.6, far)
      const u = p && point(e, z - 1, far)
      if (!p || !q || !u || Math.hypot(q.x - p.x, q.y - p.y) > 0.12 || Math.hypot(u.x - p.x, u.y - p.y) > 0.12) {
        break
      }
      const b = pts[pts.length - 1]
      if (b && (Math.hypot(b.x - p.x, b.y - p.y) > 1.3 || b.nx * p.nx + b.ny * p.ny < 0.9)) {
        break
      }
      // Nothing opposite within reach: a bracket needs air.
      if (raycast(part, new Vector3(p.x + p.nx * 0.1, p.y + p.ny * 0.1, z + 0.5), new Vector3(p.nx, p.ny, 0), 4)) {
        break
      }
      if (!own && !clear(p.x, p.y, z, 1.4)) {
        break
      }
      pts.push(p)
    }
    return pts.length < 8 ? null : pts
  }
  let shown = 0
  /** Where a way up starts or ends, no house and no railing. */
  const row = (
    pts: Array<S.WallPoint>,
    z: number,
    top: number,
    street: string,
    whitewash: boolean,
    why: number,
    doors: Array<number>,
    open: Array<number>,
    covered = false,
  ) => {
    const out = 1.75
    const { map } = m
    const way = pts.map((p): Pt => [p.x + p.nx * 1.3, p.y + p.ny * 1.3, z])
    const rail = map.rail(map.walkNode(...way[0]!), map.walkNode(...way[way.length - 1]!), way, 'path', 0.6)
    rail.more.hung = true
    if (!H.country(level.biomes.at(...way[way.length >> 1]!))) {
      H.district(whitewash ? 'whitewash' : rng.pick(['old', 'harbour', 'sandstone']))
    } else {
      whitewash = false
    }
    S.gallery(k, pts, z, out, open)
    S.corbels(k, pts, z, out)
    const mid = pts[pts.length >> 1]!
    used.push({ x: mid.x, y: mid.y, z, r: pts.length * 0.45 + 1 })
    let number = 1
    for (let s = 0.6; s < pts.length - 1.4;) {
      const w = rng.range(0.95, 1.4)
      const i = Math.min(pts.length - 1, Math.round((s + w / 2) / 0.8))
      if ((s + w) / 0.8 > pts.length - 1) {
        break
      }
      const p = pts[i]!
      const [x, y] = [p.x + p.nx * 0.47, p.y + p.ny * 0.47]
      const gap = rng.chance(0.16)
      if (doors.some((d) => Math.hypot(pts[d]!.x - p.x, pts[d]!.y - p.y) < w / 2 + 1)) {
        s += 0.4
        continue
      }
      if (!gap) {
        const h = rng.range(1, Math.min(2.2, top - z - 1))
        const a = Math.atan2(p.ny, p.nx) + Math.PI / 2
        const mark = k.mark()
        k.at(x, y, z, a, rng.next(), level.spots.length, 1.25)
        const b =
          whitewash && rng.chance(0.8)
            ? H.cube(k, w / 1.25, 0.69, h / 1.25, rng, undefined, true)
            : H.house(k, w / 1.25, 0.69, h / 1.25, rng, undefined, true)
        const [a0, a1, b0, b1] = k.extent(mark, x, y, a)
        const [c, sn, u, v] = [Math.cos(a), Math.sin(a), (a0 + a1) / 2, (b0 + b1) / 2]
        const poly = quad(x + u * c - v * sn, y + u * sn + v * c, a, a1 - a0, b1 - b0)
        // Round a bend the houses stand further apart.
        // Nor in the shaft of a lift that passes by.
        const shaft = map.rails.some((q) => {
          const [e, g] = [q.path.pts[0]!, q.path.pts[q.path.pts.length - 1]!]
          return (
            q.kind === 'lift' &&
            !q.dead &&
            Math.hypot(e[0] - x, e[1] - y) < w / 2 + 0.6 &&
            Math.min(e[2], g[2]) < z + h + 0.5 &&
            Math.max(e[2], g[2]) > z
          )
        })
        if (shaft || m.plots.hits(poly, z)) {
          k.undo(mark)
          s += 0.25
          continue
        }
        const door = doorOf(x, y, a, 0.86)
        const name = `${number++} ${street}`
        m.spot('cliff', x, y, z, w / 2, b.h * 1.25, name, { bracket: true, use: 'cliff', place: why, door })
        m.plots.add(poly, z)
        enrol(m, { use: 'home', name, poly, z, height: b.h * 1.25, room: 3, door, rail })
        level.glows.push({ x: x + p.nx, y: y + p.ny, z, a: 0.8 })
      } else {
        drape(m, p, z + 1.4, 1.3, rng)
      }
      s += w + (gap ? 0 : rng.range(0.03, 0.2))
    }
    // Under an undercut the street has a roof of its own: arches, and an awning from house to house.
    if (covered) {
      for (let i = 1; i < pts.length - 1; i++) {
        if ([...doors, ...open].some((d) => Math.hypot(pts[d]!.x - pts[i]!.x, pts[d]!.y - pts[i]!.y) < 1.7)) {
          continue
        }
        const [p, a] = [pts[i]!, Math.atan2(pts[i]!.ny, pts[i]!.nx) + Math.PI / 2]
        k.at(p.x + p.nx * 1.34, p.y + p.ny * 1.34, z, a, 0.5)
          .put('box', 0, 0, 1.02, 0.83, 0.86, 0.05, i % 2 !== 0 ? '#c8553d' : '#efe6d2')
          .put('box', 0, -0.41, 0.92, 0.83, 0.04, 0.12, i % 2 !== 0 ? '#a5432f' : '#d8cdb4')
        if (i % 2 !== 0) {
          k.put('box', 0, -0.38, 0, 0.06, 0.06, 0.95, '#6d5a45')
            .bar('box', [0, -0.38, 0.7], [0.36, -0.38, 0.95], 0.045, '#6d5a45')
            .bar('box', [0, -0.38, 0.7], [-0.36, -0.38, 0.95], 0.045, '#6d5a45')
            .bar('box', [0, -0.38, 0.9], [0.24, -0.2, 0.92], 0.025, '#6d5a45')
            .put('ball', 0.24, -0.2, 0.86, 0.08, 0.08, 0.1, '#ffd9a0', lamp(7, 0.1))
        }
      }
    }
    for (let i = 0; i + 2 < pts.length; i += 2) {
      const [a, b] = [pts[i]!, pts[i + 2]!]
      if (rng.chance(0.75)) {
        level.walks.push({
          a: [a.x + a.nx * 1.3, a.y + a.ny * 1.3, z],
          b: [b.x + b.nx * 1.3, b.y + b.ny * 1.3, z],
          speed: rng.range(0.15, 0.4),
          phase: rng.next(),
        })
      }
      if (i % 4 === 0) {
        H.lampParts(k.at(a.x + a.nx * 1.6, a.y + a.ny * 1.6, z, Math.atan2(-a.ny, -a.nx), rng.next()), 0.62)
        level.glows.push({ x: a.x + a.nx * 1.3, y: a.y + a.ny * 1.3, z: z + 0.1, a: 1.1 })
      }
    }
    return rail
  }
  const want = Math.max(2, Math.min(15, Math.round(length / 52)))
  let made = 0
  // Walls of an undercut that stand back under the part get the first streets: shops like a roof.
  const above = (p: S.WallPoint, z: number, d = 1.3) =>
    raycast(part, new Vector3(p.x + p.nx * d, p.y + p.ny * d, z + 0.1), new Vector3(0, 0, 1), 30)?.distance ?? Infinity
  const hidden = new Map<number, Array<number>>()
  if (m.trade?.talk.undercuts) {
    for (let i = 0; i < edges.length; i += 6) {
      const e = edges[i]!
      const z = Array.from({ length: 6 }, (_, k) => e.top - 6 - k * 4).filter((v) => {
        const p = v > e.low + 3 ? point(e, v, 12) : null
        return (
          p !== null &&
          (e.x - p.x) * p.nx + (e.y - p.y) * p.ny > 1.8 &&
          above(p, v) > 3 &&
          above(p, v) < 30 &&
          (wall(p, v)?.cut ?? null) !== null
        )
      })
      if (z.length !== 0) {
        hidden.set(i, z)
      }
    }
  }
  const inside = [...hidden.keys()]
  for (let t = 0; t < 900 && made < want; t++) {
    yield
    const covered = inside.length > 0 && t < 120 && made < 3
    const i0 = covered ? rng.pick(inside) : Math.floor(rng.next() * edges.length)
    const e0 = edges[i0]!
    const tall = e0.top - e0.low
    if (tall < 7.5) {
      continue
    }
    const z = covered ? rng.pick(must(hidden.get(i0))) : e0.top - rng.range(3.4, Math.min(tall - 3, 14))
    const deepest = covered ? 14 : 5
    const pts = strip(i0, rng.int(10, 26), z, false, deepest)
    if (!pts) {
      continue
    }
    const roof = covered ? z + Math.min(...pts.map((p) => above(p, z))) : e0.top
    if (covered && !(roof > z + 2.9 && roof < e0.top)) {
      continue
    }
    // How do they get there? By lift from the top, or not at all.
    // Under a roof the lift hangs from the edge above, and a jetty leads in from it.
    const [front, high] = [pts[1]!, e0.top + 0.12]
    const first = covered ? point(edges[i0 + 1]!, e0.top - 0.5) : front
    if (!first || first.nx * front.nx + first.ny * front.ny < 0.97) {
      continue
    }
    const back = (first.x - front.x) * front.nx + (first.y - front.y) * front.ny
    if (covered && (back < 1.8 || back > 10.5 || [0.3, 0.75, 1.5].some((d) => above(first, z, d) < 30))) {
      continue
    }
    const ids = new Set(f.plateaus.filter((q) => Math.abs(q.z - e0.top) < 0.06).map((q) => q.id))
    const up: P2 = [first.x + first.nx * 0.75, first.y + first.ny * 0.75]
    const through = m.map.buildings.some((b) => {
      const c = b.footprint.reduce(
        (o, q) => [o[0] + q[0] / b.footprint.length, o[1] + q[1] / b.footprint.length],
        [0, 0],
      )
      return Math.hypot(c[0] - up[0], c[1] - up[1]) < 1.2 && b.z < high && b.z + b.height > z
    })
    const top =
      through ||
      blocked(m, first, z + 0.05, high + 0.6) ||
      level.lifts.some((q) => Math.hypot(q.x - first.x, q.y - first.y) < 3)
        ? null
        : landing(m, first, e0.top, ids)
    if (!top) {
      continue
    }
    const end = m.map.walkNode(...top.end, high)
    if (pathTo(m, end, { own: 0.5, ...(covered ? { far: 150 } : null) }) === null) {
      m.map.drop(end)
      continue
    }
    made++
    const why = place(e0, pts[pts.length >> 1], z, covered)
    const behind = wall(pts[pts.length >> 1]!, z)
    const [plain, whitewash] = [
      rng.pick(['Overhang Row', 'Cantilever Street', 'Bracket Lane', 'Datum B Terrace', 'Vertical Close']),
      rng.chance(0.7),
    ]
    const street = covered
      ? 'Undercut Arcade'
      : behind && behind.ops.length !== 0
        ? `${plain} (Setup ${behind.ops[0]!.setup + 1})`
        : plain
    if (covered && m.trade) {
      m.trade.talk.arcade = 'yes'
      cards.set(street, loreCard('arcade', m.trade.talk))
      const mid = pts[pts.length >> 1]!
      // Its roof is what can be asked about; the doors below answer for themselves.
      m.spot('landmark', mid.x + mid.nx * 1.3, mid.y + mid.ny * 1.3, z + 1, 1.6, 0.5, street, {
        bracket: true,
        use: 'cliff',
        place: why,
      })
      if (!level.sights.some((q) => q.id === 'arcade')) {
        level.sights.push({
          id: 'arcade',
          label: street,
          icon: 'buildings',
          at: [mid.x, mid.y, z + 0.6],
          from: [mid.nx, mid.ny],
          far: 9,
          lift: 0.3,
        })
      }
    }
    // On a high wall one street leads to the next: down the steps, always the last ones lit.
    const streets = [{ pts, z, i0, doors: [1], open: covered ? [1] : [] }]
    const steps: Array<{ up: number; from: number; to: number }> = []
    for (let deep = 1; deep < 4 && z - deep * 4 - e0.low > 5 && rng.chance(0.85); deep++) {
      const above = streets[deep - 1]!
      const z2 = above.z - 4
      const i1 = above.i0 + rng.int(1, 5)
      const more = strip(i1, rng.int(12, 24), z2, true, deepest)
      if (!more) {
        break
      }
      // The steps leave the end of the upper street and arrive 4.6 further back on the lower one.
      const u = above.pts.length - 2
      const a = above.pts[u]!
      const v = more.reduce(
        (q, c, i) =>
          Math.abs(Math.hypot(c.x - a.x, c.y - a.y) - 5) < Math.abs(Math.hypot(more[q]!.x - a.x, more[q]!.y - a.y) - 5)
            ? i
            : q,
        0,
      )
      const gap = Math.hypot(more[v]!.x - a.x, more[v]!.y - a.y)
      if (gap < 4 || gap > 6.5 || a.nx * more[v]!.nx + a.ny * more[v]!.ny < 0.97) {
        break
      }
      // Not down through somebody's house on the next wall.
      const [sx, sy] = [
        (a.x + a.nx * 2.15 + more[v]!.x + more[v]!.nx * 2.15) / 2,
        (a.y + a.ny * 2.15 + more[v]!.y + more[v]!.ny * 2.15) / 2,
      ]
      if (
        m.map.buildings.some(
          (b) =>
            b.z < above.z &&
            b.z + b.height > z2 &&
            Math.min(...b.footprint.map((q) => Math.hypot(q[0] - sx, q[1] - sy))) < 2,
        )
      ) {
        break
      }
      above.open.push(u)
      streets.push({ pts: more, z: z2, i0: i1, doors: [], open: [v] })
      steps.push({ up: deep - 1, from: u, to: v })
    }
    const deep = streets.length
    const rails = streets.map((q, i) =>
      row(
        q.pts,
        q.z,
        i !== 0 ? streets[i - 1]!.z - 0.3 : roof,
        i !== 0 ? `Lower ${street}` : street,
        whitewash,
        why,
        q.doors,
        q.open,
        covered,
      ),
    )
    const start = m.map.walkNode(first.x + first.nx * 0.75, first.y + first.ny * 0.75, z)
    const on = nearest(rails[0]!.path, front.x + front.nx * 1.3, front.y + front.ny * 1.3)
    m.map.rail(
      start,
      m.map.cut(rails[0]!, on.s),
      [
        [0, 0, 0],
        [0, 0, 0],
      ],
      'path',
      0.6,
      { hung: true },
    )
    m.map.rail(
      start,
      arrive(m, first, high, top, end),
      [
        [0, 0, 0],
        [0, 0, 0],
      ],
      'lift',
      0.6,
    )
    let held = z
    if (covered) {
      for (held = e0.top - 0.5; held - 0.5 > z; held -= 0.5) {
        const w = point(edges[i0 + 1]!, held - 0.5)
        if (!w || Math.hypot(w.x - first.x, w.y - first.y) > 0.3) {
          break
        }
      }
    }
    lift(m, first, z, high + top.lift, e0.top - z, held)
    if (covered) {
      S.jetty(k, front, z, 1.7, back + 0.05, (d) => above(front, z, d))
    }
    for (const q of steps) {
      const [a, b] = [streets[q.up]!.pts[q.from]!, streets[q.up + 1]!.pts[q.to]!]
      const [za, zb] = [streets[q.up]!.z, streets[q.up + 1]!.z]
      const pa: Pt = [a.x + a.nx * 2.15, a.y + a.ny * 2.15, za]
      const pb: Pt = [b.x + b.nx * 2.15, b.y + b.ny * 2.15, zb]
      const [na, nb] = [m.map.walkNode(...pa), m.map.walkNode(...pb)]
      m.map.rail(nb, na, [pb, pa], 'stairs', 0.6)
      for (const [r, n, w] of [
        [rails[q.up]!, na, a],
        [rails[q.up + 1]!, nb, b],
      ] as const) {
        const s = nearest(r.path, w.x + w.nx * 1.3, w.y + w.ny * 1.3).s
        m.map.rail(
          m.map.cut(r, s),
          n,
          [
            [0, 0, 0],
            [0, 0, 0],
          ],
          'path',
          0.6,
          { hung: true },
        )
        // A landing outside the street, for the steps to leave from.
        S.outrigger(k.at(w.x, w.y, r === rails[q.up] ? za : zb, Math.atan2(w.ny, w.nx) + Math.PI / 2, 0.5), 2.38)
        k.at(
          w.x + w.nx * 2.05,
          w.y + w.ny * 2.05,
          r === rails[q.up] ? za : zb,
          Math.atan2(w.ny, w.nx) + Math.PI / 2,
          0.5,
        )
          .put('block', 0, 0, -0.07, 0.95, 0.72, 0.07, '#ab8e66', PLANKS)
          .put('box', 0, -0.35, 0.28, 0.95, 0.03, 0.03, '#3a4046')
          .put('box', -0.46, -0.35, 0, 0.03, 0.03, 0.3, '#3a4046')
          .put('box', 0.46, -0.35, 0, 0.03, 0.03, 0.3, '#3a4046')
      }
      const l = Math.hypot(pa[0] - pb[0], pa[1] - pb[1])
      const [ux, uy] = [((pa[0] - pb[0]) / l) * 0.42, ((pa[1] - pb[1]) / l) * 0.42]
      S.stairs(k, [pb[0] + ux, pb[1] + uy, zb], [pa[0] - ux, pa[1] - uy, za], 0.6)
    }
    const mid = pts[pts.length >> 1]!
    // Best is a village with room to stand back from it.
    const far = 17 + deep * 5
    const air =
      raycast(
        part,
        new Vector3(mid.x + mid.nx * 3, mid.y + mid.ny * 3, z + 0.6),
        new Vector3(mid.nx, mid.ny, 0.2).normalize(),
        far,
      )?.distance ?? far
    const show = deep * 10 + pts.length - (far - air) * 4
    if (show > shown || shown === 0) {
      shown = show
      level.sights = level.sights.filter((q) => q.id !== 'cliff')
      level.sights.push({
        id: 'cliff',
        label: street,
        icon: 'person-simple-hike',
        at: [mid.x, mid.y, z + 0.6 - (deep - 1) * 1.8],
        from: [mid.nx, mid.ny],
        far: Math.max(9, Math.min(far, air)),
        lift: 0.2,
      })
    }
  }
  // One grand front, where a wall is high enough to deserve it.
  for (let t = 0; t < 120; t++) {
    yield
    const e = rng.pick(edges)
    if (e.top - e.low < 24) {
      continue
    }
    const z = e.top - rng.range(11, 14)
    const p = point(e, z)
    const ok =
      p &&
      [-3, 3].every((u) =>
        [-2.7, 0, 7].every((v) => {
          const q = snap(m, p.x - p.ny * u + p.nx * 2, p.y + p.nx * u + p.ny * 2, z + v, -p.nx, -p.ny, 3)
          return q && Math.abs((q.x - p.x) * p.nx + (q.y - p.y) * p.ny) < 0.12
        }),
      )
    if (!p || !ok || !clear(p.x, p.y, z + 3, 3.6) || !clear(p.x, p.y, z - 2, 3.6)) {
      continue
    }
    S.facade(k, p, z)
    for (const u of [-2.9, -1.4, 0, 1.4, 2.9]) {
      for (const v of [0.6, 3.6]) {
        level.glows.push({
          x: p.x - p.ny * u + p.nx * 1.1,
          y: p.y + p.nx * u + p.ny * 1.1,
          z: z + v,
          a: v > 1 ? 1 : 1.2,
        })
      }
    }
    used.push({ x: p.x, y: p.y, z: z + 3, r: 3.6 })
    m.spot('landmark', p.x + p.nx * 0.5, p.y + p.ny * 0.5, z, 2.6, 6.6, 'The Treasury of Scrap Value', {
      bracket: true,
      use: 'cliff',
      place: place(e),
    })
    level.sights.push({
      id: 'treasury',
      label: 'The Treasury',
      icon: 'jar',
      at: [p.x, p.y, z + 3],
      from: [p.nx, p.ny],
      far: 22,
      lift: 0.16,
    })
    break
  }
  // ---- rooms cut into the rock, vines from the edge, and those who climb for fun
  const some = (n: number, fn: (e: Edge) => boolean) => {
    for (let i = 0, k2 = 0; i < n * 14 && k2 < n; i++) {
      if (fn(rng.pick(edges))) {
        k2++
      }
    }
  }
  some(Math.min(26, Math.round(length / 26)), (e) => {
    if (e.top - e.low < 5) {
      return false
    }
    const z = e.top - rng.range(1.9, Math.min(e.top - e.low - 1, 9))
    const p = point(e, z)
    if (!p || !clear(p.x, p.y, z, 1.4)) {
      return false
    }
    const n = rng.int(3, 5)
    // As far as the wall is straight.
    if (
      [-1, 1].some((s) =>
        [0.1, 1].some((up) => {
          const u = s * (n * 0.41 + 0.3)
          const q = snap(m, p.x - p.ny * u + p.nx * 2, p.y + p.nx * u + p.ny * 2, z + up, -p.nx, -p.ny, 3)
          return !q || Math.abs((q.x - p.x) * p.nx + (q.y - p.y) * p.ny) > 0.07
        }),
      )
    ) {
      return false
    }
    used.push({ x: p.x, y: p.y, z, r: 1.2 })
    S.caves(k, p, z, n, rng)
    m.spot('cliff', p.x, p.y, z, n * 0.3, 0.7, `${rng.int(1, 80)} Inside Wall`, {
      bracket: true,
      use: 'cliff',
      place: place(e),
    })
    level.glows.push({ x: p.x + p.nx, y: p.y + p.ny, z, a: 0.5 })
    return true
  })
  some(Math.min(110, Math.round(length / 5)), (e) => {
    const p = point(e, e.top - 0.5)
    if (!p || !clear(p.x, p.y, e.top - 1, 0.5)) {
      return false
    }
    return drape(m, p, e.top, rng.range(1, Math.min(5, (e.top - e.low) * 0.5)), rng)
  })
  some(Math.min(9, Math.round(length / 50)), (e) => {
    if (e.top - e.low < 7) {
      return false
    }
    const z = e.top - rng.range(2, Math.min(12, (e.top - e.low) * 0.7))
    const p = point(e, z)
    if (!p || !clear(p.x, p.y, z, 0.8)) {
      return false
    }
    used.push({ x: p.x, y: p.y, z, r: 0.6 })
    S.climber(k, p, z, e.top, rng)
    m.level.climbers.push({ x: p.x, y: p.y, z, nx: p.nx, ny: p.ny })
    return true
  })
}
