/** The network of lanes that cars and people use, built from the street plan, and the height of the road along them. */
import { or } from '../../../core/must'
import { contours, edt, type Field, type P2, pathLength, type Plateau, resample, signedArea, smoothLoop } from './grid'

export interface RoadNode {
  id: number
  x: number
  y: number
  z: number
  /** Lanes that leave from here. */
  out: Array<Lane>
  degree: number
  /** Lanes that arrive here, for the lights. */
  arms: Array<Lane>
  /** Has traffic lights. Elsewhere the smaller road gives way. */
  lights: boolean
}

/** How important a street is: it decides its width, its trees and who uses it. */
export type Rank = 'avenue' | 'street' | 'lane' | 'ramp' | 'motorway'

export interface Edge {
  id: number
  a: number
  b: number
  path: Array<P2>
  /** Height at each point of the path. */
  zs: Array<number>
  length: number
  half: number
  oneWay: boolean
  /** Off the ground: on a bridge or a ramp. */
  bridge: boolean
  plateau: number
  z: number
  rank: Rank
  name: string
  /** Shut until this moment, in seconds of the city's life. */
  shut: number
}

/** One direction of travel along an edge: a polyline shifted to the right-hand side. */
export interface Lane {
  id: number
  edge: Edge
  from: number
  to: number
  path: Array<P2>
  zs: Array<number>
  at: Array<number>
  length: number
  z: number
  bridge: boolean
}

export interface Draft {
  pts: Array<P2>
  closed: boolean
  oneWay: boolean
  half: number
  bridge?: boolean
  plateau: number
  z: number
  /** Only for ramps. */
  zs?: Array<number>
  rank?: Rank
  name?: string
}

export interface Water {
  loops: Array<Array<P2>>
  /** Drawn as far as this instead, under banks that rise out of it. */
  wide?: Array<Array<P2>>
  z: number
  area: number
  center: P2
  river: boolean
  plateau: number
  cells: Array<number>
}

export const lineSample = (
  path: Array<P2>,
  at: Array<number>,
  s: number,
  out: { x: number; y: number; dx: number; dy: number },
) => {
  let lo = 0
  let hi = at.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (at[mid]! <= s) {
      lo = mid
    } else {
      hi = mid
    }
  }
  const [ax, ay] = path[lo]!
  const [bx, by] = path[hi]!
  const len = at[hi]! - at[lo]! !== 0 ? at[hi]! - at[lo]! : 1e-6
  const t = Math.min(1, Math.max(0, (s - at[lo]!) / len))
  out.x = ax + (bx - ax) * t
  out.y = ay + (by - ay) * t
  out.dx = (bx - ax) / len
  out.dy = (by - ay) / len
  return out
}

/** Height at `s` along a path. */
export const heightOn = (zs: Array<number>, at: Array<number>, s: number) => {
  let lo = 0
  let hi = at.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (at[mid]! <= s) {
      lo = mid
    } else {
      hi = mid
    }
  }
  const t = Math.min(1, Math.max(0, (s - at[lo]!) / (at[hi]! - at[lo]! !== 0 ? at[hi]! - at[lo]! : 1e-6)))
  return zs[lo]! + (zs[hi]! - zs[lo]!) * t
}

export const cumulative = (path: Array<P2>) => {
  const at = [0]
  for (let i = 1; i < path.length; i++) {
    at.push(at[i - 1]! + Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1]))
  }
  return at
}

export const offsetPath = (path: Array<P2>, d: number, closed = false): Array<P2> =>
  path.map(([x, y], i) => {
    const a = path[i > 0 ? i - 1 : closed ? path.length - 1 : 0]!
    const b = path[i < path.length - 1 ? i + 1 : closed ? 0 : i]!
    const l = or(Math.hypot(b[0] - a[0], b[1] - a[1]), 1)
    return [x + ((b[1] - a[1]) / l) * d, y - ((b[0] - a[0]) / l) * d]
  })

export class RoadNet {
  nodes: Array<RoadNode> = []
  edges: Array<Edge> = []
  lanes: Array<Lane> = []
  drafts: Array<Draft> = []

  add(d: Draft) {
    if (d.pts.length > 2) {
      this.drafts.push(d)
    }
  }

  /** Streets that already know where they meet. `shift` is how far from the middle each lane runs. */
  adopt(
    nodes: Array<{ x: number; y: number; z: number }>,
    edges: Array<{
      a: number
      b: number
      path: Array<P2>
      zs: Array<number>
      half: number
      shift: number
      rank: Rank
      name: string
      bridge: boolean
      plateau: number
    }>,
  ) {
    this.nodes = nodes.map((n, id) => ({ id, ...n, out: [], arms: [], degree: 0, lights: false }))
    for (const d of edges) {
      const e: Edge = {
        id: this.edges.length,
        a: d.a,
        b: d.b,
        path: d.path,
        zs: d.zs,
        length: pathLength(d.path),
        half: d.half,
        oneWay: false,
        bridge: d.bridge,
        plateau: d.plateau,
        z: d.zs[0]!,
        rank: d.rank,
        name: d.name,
        shut: 0,
      }
      this.edges.push(e)
      this.nodes[e.a]!.degree++
      this.nodes[e.b]!.degree++
      for (const back of [false, true]) {
        const zs = back ? [...e.zs].reverse() : e.zs
        const path = offsetPath(back ? [...e.path].reverse() : e.path, d.shift)
        const at = cumulative(path)
        const l: Lane = {
          id: this.lanes.length,
          edge: e,
          from: back ? e.b : e.a,
          to: back ? e.a : e.b,
          path,
          zs,
          at,
          length: at[at.length - 1]!,
          z: e.z,
          bridge: e.bridge,
        }
        this.lanes.push(l)
        this.nodes[l.from]!.out.push(l)
        this.nodes[l.to]!.arms.push(l)
      }
    }
  }

  /** Cut every draft where it meets another, and join the pieces into a graph. */
  build() {
    const cuts = this.drafts.map(() => new Array<{ s: number; node: number }>())
    const ats = this.drafts.map((d) => cumulative(d.closed ? [...d.pts, d.pts[0]!] : d.pts))
    const pts = this.drafts.map((d) => (d.closed ? [...d.pts, d.pts[0]!] : d.pts))
    const high = (i: number, s: number) =>
      this.drafts[i]!.zs ? heightOn(this.drafts[i]!.zs, ats[i]!, s) : this.drafts[i]!.z
    const node = (x: number, y: number, z: number) => {
      const near = this.nodes.find((n) => Math.abs(n.z - z) < 0.5 && Math.hypot(n.x - x, n.y - y) < 1.3)
      if (near) {
        return near.id
      }
      this.nodes.push({ id: this.nodes.length, x, y, z, out: [], arms: [], degree: 0, lights: false })
      return this.nodes.length - 1
    }
    // Segments by the 4 mm square they start in, so only neighbours are compared.
    const c = 4
    const bins = new Map<number, Array<[number, number]>>()
    const key = (x: number, y: number) => Math.floor(x / c) * 4096 + Math.floor(y / c)
    const cross = (i: number, a: number, j: number, b: number) => {
      const p = pts[i]!
      const q = pts[j]!
      const [x1, y1] = p[a - 1]!
      const [x2, y2] = p[a]!
      const [x3, y3] = q[b - 1]!
      const [x4, y4] = q[b]!
      const den = (x2 - x1) * (y4 - y3) - (y2 - y1) * (x4 - x3)
      if (Math.abs(den) < 1e-9) {
        return
      }
      const t = ((x3 - x1) * (y4 - y3) - (y3 - y1) * (x4 - x3)) / den
      const u = ((x3 - x1) * (y2 - y1) - (y3 - y1) * (x2 - x1)) / den
      if (t < 0 || t > 1 || u < 0 || u > 1) {
        return
      }
      const s = ats[i]![a - 1]! + t * (ats[i]![a]! - ats[i]![a - 1]!)
      const r = ats[j]![b - 1]! + u * (ats[j]![b]! - ats[j]![b - 1]!)
      if (Math.abs(high(i, s) - high(j, r)) > 0.45) {
        return
      }
      const id = node(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, high(i, s))
      cuts[i]!.push({ s, node: id })
      cuts[j]!.push({ s: r, node: id })
    }
    for (let i = 0; i < pts.length; i++) {
      for (let a = 1; a < pts[i]!.length; a++) {
        const [x, y] = pts[i]![a - 1]!
        for (let u = -1; u <= 1; u++) {
          for (let v = -1; v <= 1; v++) {
            for (const [j, b] of bins.get(key(x + u * c, y + v * c)) ?? []) {
              cross(i, a, j, b)
            }
          }
        }
      }
      for (let a = 1; a < pts[i]!.length; a++) {
        const k = key(...pts[i]![a - 1]!)
        const l = bins.get(k)
        if (l) {
          l.push([i, a])
        } else {
          bins.set(k, [[i, a]])
        }
      }
    }
    // Loose ends snap to the nearest other road.
    pts.forEach((p, i) => {
      if (this.drafts[i]!.closed) {
        return
      }
      for (const end of [0, 1]) {
        const s = end !== 0 ? ats[i]![ats[i]!.length - 1]! : 0
        if (cuts[i]!.some((c) => Math.abs(c.s - s) < 1.6)) {
          continue
        }
        const [x, y] = end !== 0 ? p[p.length - 1]! : p[0]!
        let best = 2.2
        let hit: { j: number; s: number } | null = null
        for (const [j, q] of pts.entries()) {
          if (j === i || (!this.drafts[j]!.zs && Math.abs(high(i, s) - this.drafts[j]!.z) > 0.5)) {
            continue
          }
          for (const [k, v] of q.entries()) {
            const d = Math.hypot(v[0] - x, v[1] - y)
            if (d < best && (!this.drafts[j]!.zs || Math.abs(high(j, ats[j]![k]!) - high(i, s)) < 0.5)) {
              best = d
              hit = { j, s: ats[j]![k]! }
            }
          }
        }
        if (hit) {
          const { j, s: sj } = hit
          const o = lineSample(pts[j]!, ats[j]!, sj, { x: 0, y: 0, dx: 0, dy: 0 })
          const id = node(o.x, o.y, high(i, s))
          cuts[j]!.push({ s: sj, node: id })
          cuts[i]!.push({ s, node: id })
        } else {
          cuts[i]!.push({ s, node: node(x, y, high(i, s)) })
        }
      }
    })
    this.drafts.forEach((d, i) => {
      const total = ats[i]![ats[i]!.length - 1]!
      let list = cuts[i]!.sort((a, b) => a.s - b.s).filter((c, k, all) => k === 0 || c.node !== all[k - 1]!.node)
      if (d.closed && list.length > 1 && list[0]!.node === list[list.length - 1]!.node) {
        list = list.slice(0, -1)
      }
      if (list.length === 0) {
        list = [{ s: 0, node: node(d.pts[0]![0], d.pts[0]![1], d.z) }]
      }
      const spans: Array<[(typeof list)[0], (typeof list)[0], number, number]> = []
      for (let k = 1; k < list.length; k++) {
        spans.push([list[k - 1]!, list[k]!, list[k - 1]!.s, list[k]!.s])
      }
      if (d.closed) {
        const last = list[list.length - 1]!
        spans.push([last, list[0]!, last.s, list[0]!.s + total])
      }
      for (const [a, b, s0, s1] of spans) {
        if (s1 - s0 < 0.8) {
          continue
        }
        const n = Math.max(2, Math.round((s1 - s0) / 0.4))
        const path: Array<P2> = []
        const zs: Array<number> = []
        const o = { x: 0, y: 0, dx: 0, dy: 0 }
        for (let k = 0; k <= n; k++) {
          const s = (s0 + ((s1 - s0) * k) / n) % (total + 1e-6)
          lineSample(pts[i]!, ats[i]!, s, o)
          path.push([o.x, o.y])
          zs.push(high(i, s))
        }
        // Meet exactly at the shared node.
        path[0] = [this.nodes[a.node]!.x, this.nodes[a.node]!.y]
        path[path.length - 1] = [this.nodes[b.node]!.x, this.nodes[b.node]!.y]
        const edge: Edge = {
          id: this.edges.length,
          a: a.node,
          b: b.node,
          path,
          length: pathLength(path),
          half: d.half,
          oneWay: d.oneWay,
          bridge: !!d.bridge,
          plateau: d.plateau,
          z: d.z,
          zs,
          rank: d.rank ?? 'street',
          name: d.name ?? 'Datum Way',
          shut: 0,
        }
        this.edges.push(edge)
        this.nodes[a.node]!.degree++
        this.nodes[b.node]!.degree++
      }
    })
    for (const e of this.edges) {
      const lane = (path: Array<P2>, zs: Array<number>, from: number, to: number) => {
        const shifted = e.oneWay ? path : offsetPath(path, e.half * 0.46)
        const at = cumulative(shifted)
        const l: Lane = {
          id: this.lanes.length,
          edge: e,
          from,
          to,
          path: shifted,
          zs,
          at,
          length: at[at.length - 1]!,
          z: e.z,
          bridge: e.bridge,
        }
        this.lanes.push(l)
        this.nodes[from]!.out.push(l)
        this.nodes[to]!.arms.push(l)
      }
      lane(e.path, e.zs, e.a, e.b)
      if (!e.oneWay) {
        lane([...e.path].reverse(), [...e.zs].reverse(), e.b, e.a)
      }
    }
    for (const n of this.nodes) {
      n.lights = n.degree > 3 || (n.degree === 3 && n.arms.some((l) => l.edge.rank === 'avenue'))
    }
  }
}
/** Loops that follow the plateau's outline `d` inside it. */
export const ringLoops = (f: Field, p: Plateau, d: number, blocked?: (n: number) => boolean) =>
  contours(f, (n) => (f.comp[n] === p.id + 1 && !blocked?.(n) ? f.dist[n]! : 0), d, p)
    .filter((l) => Math.abs(signedArea(l)) > 3)
    .map((l) => smoothLoop(resample(l, 0.4, true), 8))

/** Dips no deeper than `deep` between banks of one plateau: canals, basins, grooves. */
export const findWater = (f: Field, p: Plateau, reach = 4.6, deep = 5): Array<Water> => {
  const { nx, c } = f
  // Banks at the same height belong together, even with the river between them.
  const banks = f.plateaus.filter((q) => Math.abs(q.z - p.z) < 0.05 && q.area > 20)
  const ids = new Set(banks.map((q) => q.id + 1))
  const pad = Math.ceil(reach / c) + 3
  const x0 = Math.min(...banks.map((q) => q.x0)) - pad
  const y0 = Math.min(...banks.map((q) => q.y0)) - pad
  const w = Math.max(...banks.map((q) => q.x1)) + pad - x0 + 1
  const h = Math.max(...banks.map((q) => q.y1)) + pad - y0 + 1
  const cell = (x: number, y: number) => {
    const i = x + x0
    const j = y + y0
    return i < 0 || j < 0 || i >= nx || j >= f.ny ? -1 : i + nx * j
  }
  const out = new Uint8Array(w * h)
  // Grow the banks by `reach`, shrink them back, and what stayed filled is a dip between them.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = cell(x, y)
      out[x + w * y] = n >= 0 && ids.has(f.comp[n]!) ? 0 : 1
    }
  }
  const away = edt(out, w, h)
  const grown = new Uint8Array(w * h)
  for (let i = 0; i < grown.length; i++) {
    grown[i] = away[i]! * c <= reach ? 1 : 0
  }
  const deepIn = edt(grown, w, h)
  const wet = new Uint8Array(nx * f.ny)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = cell(x, y)
      if (n < 0) {
        continue
      }
      const drop = p.z - f.height[n]!
      if (drop > 0.4 && drop < deep && deepIn[x + w * y]! * c > reach - 0.6) {
        wet[n] = 1
      }
    }
  }
  // Let it run on to the lip where it opens over a drop.
  let front = [...wet.keys()].filter((n) => (wet[n] ?? 0) !== 0)
  for (let step = 0; step < 18; step++) {
    const next: Array<number> = []
    for (const n of front) {
      for (const m of [n - 1, n + 1, n - nx, n + nx]) {
        const drop = p.z - f.height[m]!
        if ((wet[m] ?? 0) === 0 && drop > 0.4 && drop < deep) {
          wet[m] = 1
          next.push(m)
        }
      }
    }
    front = next
  }
  const all = { ...p, x0: 0, y0: 0, x1: nx, y1: f.ny }
  const list: Array<Water> = []
  const seen = new Uint8Array(wet.length)
  for (let s = 0; s < wet.length; s++) {
    if ((wet[s] ?? 0) === 0 || (seen[s] ?? 0) !== 0) {
      continue
    }
    const cells = [s]
    seen[s] = 1
    let sx = 0
    let sy = 0
    for (let i = 0; i < cells.length; i++) {
      const n = cells[i]!
      sx += f.px(n % nx)
      sy += f.py(Math.floor(n / nx))
      for (const m of [n - 1, n + 1, n - nx, n + nx]) {
        if ((wet[m] ?? 0) !== 0 && (seen[m] ?? 0) === 0) {
          seen[m] = 1
          cells.push(m)
        }
      }
    }
    const area = cells.length * c * c
    if (area < 60) {
      continue
    }
    const own = new Uint8Array(wet.length)
    for (const n of cells) {
      own[n] = 1
    }
    // It has to end at a bank or at a drop. Anything else is a sheet hanging over somebody's street.
    let shore = 0
    let hanging = 0
    for (const n of cells) {
      for (const m of [n - 1, n + 1, n - nx, n + nx]) {
        if ((own[m] ?? 0) !== 0) {
          continue
        }
        shore++
        const drop = p.z - f.height[m]!
        if (drop > 0.4 && drop < deep) {
          hanging++
        }
      }
    }
    if (hanging > shore * 0.04) {
      continue
    }
    const loops = contours(f, (n) => own[n]!, 0.5, all).map((l) => smoothLoop(l, 3))
    // A basin is mostly one big blob; a river is long, thin and has two separate banks.
    const river =
      banks.filter((q) => q.area > 60).length > 1 &&
      !f.plateaus.some((q) => q.area > 100 && (own[f.at(q.spot[0], q.spot[1])] ?? 0) !== 0)
    list.push({
      loops,
      z: p.z - 0.32,
      area,
      center: [sx / cells.length, sy / cells.length],
      river,
      plateau: p.id,
      cells,
    })
  }
  return list
}
