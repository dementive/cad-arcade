import { must, or } from '../../core/must'
import { DoubleSide, Vector3 } from 'three'
import type { SerializedBVH } from 'three-mesh-bvh'
import type { Part } from '../../core/part'
import { findRounds, type Round } from '../../core/rounds'
import type { Graph } from './spread'
import { refine, Spread, MANY, rivals, tidy, ray, openness, noise } from './spread'

type Three = [number, number, number]

/** One piece of the part: the smallest thing anybody can own. */
export interface Cell {
  /** What can be seen of it in mm², and the same with 1 for an average one. */
  area: number
  size: number
  /** The best place on it to stand, the way up there, and how far that is from the border. */
  p: Vector3
  n: Vector3
  room: number
  center: Vector3
  /** Farthest that any of it is from `center`. */
  radius: number
  /** Average way it faces, shorter than 1 the more it bends. */
  facing: Vector3
  /** How much sky it sees on average: 1 on an open face, less down in a pocket. */
  sky: number
  /** CAD face that most of it is on. */
  face: number
  links: Array<Link>
}
export interface Link {
  a: number
  b: number
  kind: 'edge' | 'hole' | 'bridge'
  /** Millimetres of shared border, and how much of that runs along a sharp edge of the part, 0 to 1. */
  length: number
  sharp: number
  /** Middle of the border. */
  gate: Vector3
  bridge?: [Vector3, Vector3]
}
/** A through hole that joins two sides of the part. */
interface Hole {
  r: number
  depth: number
  ends: [{ p: Vector3; n: Vector3; cell: number }, { p: Vector3; n: Vector3; cell: number }]
}

/** Everything about a map as plain numbers, so that it can be worked out in a worker. */
export interface Plain {
  /** The surface cut along the borders: loose triangles, each in one cell. */
  position: Float32Array
  normal: Int8Array
  shade: Uint8Array
  /** Per triangle. */
  owner: Uint16Array
  /** Per corner: tenths of a millimetre... `FINE` steps to the mm, to the borders with the four nearest neighbours, and per triangle who they are. */
  near: Uint16Array
  side: Uint16Array
  /** Edges of the part where it really bends: two ends each. */
  creases: Float32Array
  cells: Array<{
    area: number
    p: Three
    n: Three
    room: number
    center: Three
    radius: number
    facing: Three
    sky: number
    face: number
  }>
  links: Array<{
    a: number
    b: number
    kind: Link['kind']
    length: number
    sharp: number
    gate: Three
    bridge?: [Three, Three]
  }>
  holes: Array<{
    r: number
    depth: number
    ends: [{ p: Three; n: Three; cell: number }, { p: Three; n: Three; cell: number }]
  }>
  /** The cut surface sorted for looking up what is under the mouse, when a worker has done that already. */
  tree?: SerializedBVH
  ms: Record<string, number>
}
export interface FitMap extends Omit<Plain, 'cells' | 'links' | 'holes'> {
  part: Part
  cells: Array<Cell>
  links: Array<Link>
  holes: Array<Hole>
  /** Total of all `area`, and the width of an average cell. */
  area: number
  wide: number
}
/** Steps per millimetre in `near`, and the most it can say. */
export const FINE = 500
export const NONE = 65535

/** What the map needs to know of a part. */
export type Shape = Pick<Part, 'geometry' | 'bvh' | 'min' | 'max' | 'center' | 'size' | 'scale'> & {
  model: { regions: Array<{ triangles: { start: number; end: number } }> }
}

/** As many cells as give each about this many mm². */
const EACH = 200
const [FEW, MOST] = [420, 640]

/** Splits a part into cells. Always the same ones for the same part. */
export const makeMap = (part: Shape, step: (what: string, done: number) => void = () => {}): Plain => {
  const ms: Record<string, number> = {}
  let clock = performance.now()
  const lap = (what: string, next: string, done: number) => {
    const now = performance.now()
    ms[what] = Math.round(now - clock)
    clock = now
    step(next, done)
  }
  const pos = part.geometry.getAttribute('position').array
  let whole = 0
  /** Long and short way across each triangle, to see beforehand how many pieces a cut makes. */
  const spans = new Float32Array((pos.length / 9) * 2)
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
  for (let i = 0; i < pos.length; i += 9) {
    a.fromArray(pos, i)
    b.fromArray(pos, i + 3).sub(a)
    c.fromArray(pos, i + 6).sub(a)
    const long = Math.max(b.length(), c.length(), a.copy(c).sub(b).length())
    const twice = b.cross(c).length()
    whole += twice / 2
    spans[(i / 9) * 2] = long
    spans[(i / 9) * 2 + 1] = twice / (long !== 0 ? long : 1)
  }
  const guess = Math.min(MOST, Math.max(FEW, whole / EACH))
  let limit = Math.sqrt(whole / guess) / 3.3
  for (; limit < 24; limit *= 1.12) {
    let pieces = 0
    for (let i = 0; i < spans.length; i += 2) {
      pieces += Math.max(1, (spans[i]! / limit) * 1.5) * Math.max(1, (spans[i + 1]! / limit) * 1.5)
    }
    if (pieces - spans.length / 2 < 42000) {
      break
    }
  }
  let mesh = refine(part, limit)
  // Many thin triangles make more pieces than anybody would guess.
  for (let k = 0; k < 3 && mesh.face.length > spans.length / 2 + 62000; k++) {
    mesh = refine(part, (limit *= 1.25))
  }
  ms.limit = +limit.toFixed(1)
  ms.pieces = mesh.face.length
  ms.given = spans.length / 2
  lap('refine', 'Finding the edges', 0.12)

  // Nodes: a corner counts once for every CAD face it is on, so that turning a sharp edge can cost something.
  const T = mesh.face.length
  const nodeOf = new Map<number, number>()
  const corner = new Int32Array(T * 3)
  const at: Array<number> = []
  const up: Array<number> = []
  const face: Array<number> = []
  const vertex: Array<number> = []
  const faces = part.model.regions.length
  for (let i = 0; i < T * 3; i++) {
    const f = mesh.face[(i / 3) | 0]!
    const v = mesh.tri[i]!
    const key = v * faces + f
    let n = nodeOf.get(key)
    if (n === undefined) {
      n = face.length
      nodeOf.set(key, n)
      at.push(mesh.xs[v * 3]!, mesh.xs[v * 3 + 1]!, mesh.xs[v * 3 + 2]!)
      up.push(0, 0, 0)
      face.push(f)
      vertex.push(v)
    }
    corner[i] = n
  }
  const N = face.length
  const area = new Float32Array(N)
  for (let t = 0; t < T; t++) {
    const [i, j, k] = [corner[t * 3]! * 3, corner[t * 3 + 1]! * 3, corner[t * 3 + 2]! * 3]
    b.set(at[j]! - at[i]!, at[j + 1]! - at[i + 1]!, at[j + 2]! - at[i + 2]!)
    c.set(at[k]! - at[i]!, at[k + 1]! - at[i + 1]!, at[k + 2]! - at[i + 2]!)
    b.cross(c)
    const size = b.length() / 2
    for (const n of [i, j, k]) {
      up[n]! += b.x
      up[n + 1]! += b.y
      up[n + 2]! += b.z
      area[n / 3]! += size / 3
    }
  }
  for (let n = 0; n < N; n++) {
    const l = or(Math.hypot(up[n * 3]!, up[n * 3 + 1]!, up[n * 3 + 2]!), 1)
    up[n * 3]! /= l
    up[n * 3 + 1]! /= l
    up[n * 3 + 2]! /= l
  }

  // What can be seen from outside counts; the inside of a sealed box does not.
  const sky = new Float32Array(N)
  {
    const cell = 5
    const known = new Map<string, number>()
    const [p, n] = [new Vector3(), new Vector3()]
    for (let i = 0; i < N; i++) {
      const k = `${Math.floor(at[i * 3]! / cell)},${Math.floor(at[i * 3 + 1]! / cell)},${Math.floor(at[i * 3 + 2]! / cell)},${Math.round(up[i * 3]! * 1.4)},${Math.round(up[i * 3 + 1]! * 1.4)},${Math.round(up[i * 3 + 2]! * 1.4)}`
      let s = known.get(k)
      if (s === undefined) {
        known.set(k, (s = openness(part, p.fromArray(at, i * 3), n.fromArray(up, i * 3))))
      }
      sky[i] = s
    }
  }
  const weight = new Float32Array(N)
  let total = 0
  for (let i = 0; i < N; i++) {
    total += weight[i] = area[i]! * Math.min(1, Math.max(0.02, sky[i]! * 5))
  }
  const wanted = Math.round(Math.min(MOST, Math.max(FEW, total / EACH)))
  /** Radius of an average cell. */
  const reach = Math.sqrt(total / wanted / Math.PI)
  // Dear enough that borders like to run along the sharp edges of the part.
  const toll = reach * 1.05
  lap('sky', 'Surveying', 0.34)

  const pairs: Array<number> = []
  const costs: Array<number> = []
  const join = (i: number, j: number, w: number) => {
    pairs.push(i, j, j, i)
    costs.push(w, w)
  }
  const seenEdge = new Set<number>()
  const wall = new Map<number, number>()
  /** The first triangle on each edge, to see how sharp it is once the second turns up. */
  const firstOn = new Map<number, number>()
  const creases: Array<number> = []
  const flat = new Float32Array(T * 3)
  for (let t = 0; t < T; t++) {
    const [i, j, k] = [mesh.tri[t * 3]! * 3, mesh.tri[t * 3 + 1]! * 3, mesh.tri[t * 3 + 2]! * 3]
    b.set(mesh.xs[j]! - mesh.xs[i]!, mesh.xs[j + 1]! - mesh.xs[i + 1]!, mesh.xs[j + 2]! - mesh.xs[i + 2]!)
    c.set(mesh.xs[k]! - mesh.xs[i]!, mesh.xs[k + 1]! - mesh.xs[i + 1]!, mesh.xs[k + 2]! - mesh.xs[i + 2]!)
    b.cross(c)
      .normalize()
      .toArray(flat, t * 3)
  }
  const bent = (s: number, t: number) =>
    flat[s * 3]! * flat[t * 3]! + flat[s * 3 + 1]! * flat[t * 3 + 1]! + flat[s * 3 + 2]! * flat[t * 3 + 2]! < 0.87
  for (let t = 0; t < T; t++) {
    for (let k = 0; k < 3; k++) {
      const [i, j] = [corner[t * 3 + k]!, corner[t * 3 + ((k + 1) % 3)]!]
      const key = Math.min(i, j) * N + Math.max(i, j)
      if (!seenEdge.has(key)) {
        seenEdge.add(key)
        join(i, j, 0)
      }
      const [u, v] = [vertex[i]!, vertex[j]!]
      const e = Math.min(u, v) * 0x4000000 + Math.max(u, v)
      wall.set(e, (wall.get(e) ?? 0) + 1)
      const o = firstOn.get(e)
      if (o === undefined) {
        firstOn.set(e, t)
      } else if (bent(o, t)) {
        creases.push(
          mesh.xs[u * 3]!,
          mesh.xs[u * 3 + 1]!,
          mesh.xs[u * 3 + 2]!,
          mesh.xs[v * 3]!,
          mesh.xs[v * 3 + 1]!,
          mesh.xs[v * 3 + 2]!,
        )
      }
    }
  }
  const same = new Map<number, Array<number>>()
  for (let n = 0; n < N; n++) {
    const list = same.get(vertex[n]!)
    if (list) {
      list.push(n)
    } else {
      same.set(vertex[n]!, [n])
    }
  }
  for (const list of same.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const [p, q] = [list[i]! * 3, list[j]! * 3]
        const bend = up[p]! * up[q]! + up[p + 1]! * up[q + 1]! + up[p + 2]! * up[q + 2]!
        // Nothing for running on into a fillet, all of it from about 45 degrees.
        join(list[i]!, list[j]!, 0.01 + toll * Math.min(1, Math.max(0, (0.97 - bend) / 0.27)))
      }
    }
  }
  // Seams that should have been one edge but are not, in files that were never quite sound.
  const open = new Set<number>()
  for (const [e, n] of wall) {
    if (n !== 1) {
      continue
    }
    open.add(Math.floor(e / 0x4000000))
    open.add(e % 0x4000000)
  }
  if (open.size !== 0) {
    const cell = 0.7
    const near = new Map<string, Array<number>>()
    const key = (x: number, y: number, z: number) =>
      `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`
    for (const v of open) {
      const k = key(mesh.xs[v * 3]!, mesh.xs[v * 3 + 1]!, mesh.xs[v * 3 + 2]!)
      const list = near.get(k)
      if (list) {
        list.push(v)
      } else {
        near.set(k, [v])
      }
    }
    for (const v of open) {
      const [x, y, z] = [mesh.xs[v * 3]!, mesh.xs[v * 3 + 1]!, mesh.xs[v * 3 + 2]!]
      for (let q = 0; q < 27; q++) {
        for (const w of near.get(
          key(x + ((q % 3) - 1) * cell, y + ((((q / 3) | 0) % 3) - 1) * cell, z + (((q / 9) | 0) - 1) * cell),
        ) ?? []) {
          if (w <= v || Math.hypot(mesh.xs[w * 3]! - x, mesh.xs[w * 3 + 1]! - y, mesh.xs[w * 3 + 2]! - z) > cell) {
            continue
          }
          join(must(same.get(v))[0]!, must(same.get(w))[0]!, 0.5)
        }
      }
    }
  }

  // Loose bodies. Small ones go with whatever they are closest to, big ones get a bridge.
  const root = Int32Array.from({ length: N }, (_, i) => i)
  const find = (i: number): number => {
    while (root[i] !== i) {
      i = root[i] = root[root[i]!]!
    }
    return i
  }
  for (let i = 0; i < pairs.length; i += 4) {
    root[find(pairs[i]!)] = find(pairs[i + 1]!)
  }
  const bodies = new Map<number, { nodes: Array<number>; weight: number }>()
  for (let i = 0; i < N; i++) {
    const r = find(i)
    let body = bodies.get(r)
    if (!body) {
      bodies.set(r, (body = { nodes: [], weight: 0 }))
    }
    body.nodes.push(i)
    body.weight += weight[i]!
  }
  const order = [...bodies.values()].sort((x, y) => y.weight - x.weight)
  // Two bodies with a face in exactly the same place: the smaller one lies on top, and what is under it is worth nothing.
  const raise = new Float32Array(N)
  if (order.length > 1 && order.length < 60) {
    const rank = new Int32Array(N)
    order.forEach((q, k) =>
      q.nodes.forEach((n) => {
        rank[n] = k
        raise[n] = Math.min(4, k) * 0.05
      }),
    )
    const ofFace = new Map<number, number>()
    for (let i = 0; i < N; i++) {
      ofFace.set(face[i]!, rank[i]!)
    }
    const starts = part.model.regions.map((q) => q.triangles.start)
    const rankOf = (t: number) => {
      let [lo, hi] = [0, starts.length - 1]
      while (lo < hi) {
        const m = (lo + hi + 1) >> 1
        if (starts[m]! <= t) {
          lo = m
        } else {
          hi = m - 1
        }
      }
      return ofFace.get(lo) ?? 0
    }
    const n = new Vector3()
    for (let i = 0; i < N; i++) {
      if (sky[i]! < 0.05) {
        continue
      }
      n.fromArray(up, i * 3)
      ray.origin.fromArray(at, i * 3).addScaledVector(n, 0.4)
      ray.direction.copy(n).negate()
      const covered = part.bvh
        .raycast(ray, DoubleSide, 0, 0.5)
        .some(
          (h) =>
            h.distance > 0.34 &&
            h.distance < 0.46 &&
            rankOf(must(h.faceIndex, 'faceIndex')) > rank[i]! &&
            Math.abs(must(h.face, 'face').normal.dot(n)) > 0.95,
        )
      if (!covered) {
        continue
      }
      total -= weight[i]! * 0.98
      weight[i]! *= 0.02
      sky[i] = 0
    }
  }
  const share = total / wanted
  const big = order.filter((q, i) => i === 0 || (q.weight > share * 0.9 && i < 40))
  const bridges: Array<[number, number]> = []
  if (order.length > 1) {
    const some = (list: Array<number>, most: number) => {
      const step = Math.max(1, Math.floor(list.length / most))
      const seen = list.filter((n, i) => i % step === 0 && sky[n]! > 0.04)
      return seen.length !== 0 ? seen : list.filter((_, i) => i % step === 0)
    }
    const nearest = (xs: Array<number>, ys: Array<number>): [number, number, number] => {
      let best: [number, number, number] = [xs[0]!, ys[0]!, Infinity]
      for (const i of xs) {
        for (const j of ys) {
          const d =
            (at[i * 3]! - at[j * 3]!) ** 2 +
            (at[i * 3 + 1]! - at[j * 3 + 1]!) ** 2 +
            (at[i * 3 + 2]! - at[j * 3 + 2]!) ** 2
          if (d < best[2]) {
            best = [i, j, d]
          }
        }
      }
      return best
    }
    const close = (xs: Array<number>, ys: Array<number>): [number, number, number] => {
      const [i, j] = nearest(some(xs, 300), some(ys, 300))
      const by = (list: Array<number>, o: number) =>
        list.filter(
          (n) =>
            Math.hypot(at[n * 3]! - at[o * 3]!, at[n * 3 + 1]! - at[o * 3 + 1]!, at[n * 3 + 2]! - at[o * 3 + 2]!) <
            reach * 2,
        )
      const [xs2, ys2] = [by(xs, i).slice(0, 700), by(ys, j).slice(0, 700)]
      return nearest(xs2.length !== 0 ? xs2 : [i], ys2.length !== 0 ? ys2 : [j])
    }
    // The closest pair first, then whatever is closest to what is already joined.
    const best = big.map((_, i) => ({
      to: 0,
      pair: i !== 0 ? close(big[0]!.nodes, big[i]!.nodes) : (null as [number, number, number] | null),
    }))
    const left = new Set(big.keys())
    left.delete(0)
    while (left.size !== 0) {
      let k = -1
      for (const i of left) {
        if (k < 0 || must(best[i]!.pair, 'pair')[2] < must(best[k]!.pair, 'pair')[2]) {
          k = i
        }
      }
      bridges.push([must(best[k]!.pair, 'pair')[0], must(best[k]!.pair, 'pair')[1]])
      left.delete(k)
      for (const i of left) {
        const pair = close(big[k]!.nodes, big[i]!.nodes)
        if (pair[2] < must(best[i]!.pair, 'pair')[2]) {
          best[i] = { to: k, pair }
        }
      }
    }
    const land = some(
      big.flatMap((q) => q.nodes),
      1800,
    )
    const isBig = new Set(big)
    for (const q of order) {
      if (isBig.has(q)) {
        continue
      }
      const [i, j] = nearest(land, some(q.nodes, 60))
      join(i, j, toll)
    }
  }

  // Borders are straight where the nodes seem to be. Moving those about a little makes them bend like real ones.
  const warp = Float32Array.from(at)
  {
    const wave = reach * 4.4
    for (let i = 0; i < N; i++) {
      const [x, y, z] = [at[i * 3]! / wave, at[i * 3 + 1]! / wave, at[i * 3 + 2]! / wave]
      for (let k = 0; k < 3; k++) {
        warp[i * 3 + k]! += reach * (0.85 * noise(x, y, z, k + 1) + 0.24 * noise(x * 2.3, y * 2.3, z * 2.3, k + 7))
      }
    }
  }
  const graph = pack(N, at, warp, up, face, pairs, costs, area)
  lap('graph', 'Marking out the borders', 0.46)

  // Seeds: as far apart as possible, then each to the middle of its own land, evening out the sizes on the way.
  const spread = new Spread(graph)
  const good = (i: number) => sky[i]! > 0.1
  let seeds: Array<number> = big.map((q) => q.nodes.reduce((x, y) => (weight[y]! > weight[x]! ? y : x)))
  {
    const far = new Float32Array(N).fill(Infinity)
    const take = (s: number) => {
      spread.run([s], undefined, far)
      for (let i = 0; i < N; i++) {
        if (spread.dist[i]! < far[i]!) {
          far[i] = spread.dist[i]!
        }
      }
    }
    for (const s of seeds) {
      take(s)
    }
    while (seeds.length < wanted) {
      let best = -1
      for (let i = 0; i < N; i++) {
        if (good(i) && far[i]! < 1e9 && (best < 0 || far[i]! > far[best]!)) {
          best = i
        }
      }
      if (best < 0 || far[best]! < reach * 0.5) {
        break
      }
      seeds.push(best)
      take(best)
    }
  }
  lap('seeds', 'Marking out the borders', 0.6)
  let sizes = new Float32Array(0)
  let lead = Float32Array.from(seeds, (_, i) => noise(i * 0.37, i * 0.71, 0.5, 3) * reach * 0.3)
  const measure = () => {
    spread.run(seeds, lead)
    sizes = new Float32Array(seeds.length)
    for (let i = 0; i < N; i++) {
      if (spread.label[i]! >= 0) {
        sizes[spread.label[i]!]! += weight[i]!
      }
    }
  }
  for (let round = 0; round < 5; round++) {
    measure()
    const mid = new Float64Array(seeds.length * 4)
    for (let i = 0; i < N; i++) {
      const l = spread.label[i]! * 4
      if (l < 0) {
        continue
      }
      const w = weight[i]! + 1e-6
      mid[l]! += at[i * 3]! * w
      mid[l + 1]! += at[i * 3 + 1]! * w
      mid[l + 2]! += at[i * 3 + 2]! * w
      mid[l + 3]! += w
    }
    const best = new Float32Array(seeds.length).fill(Infinity)
    const next = [...seeds]
    for (let i = 0; i < N; i++) {
      const l = spread.label[i]!
      if (l < 0 || !good(i)) {
        continue
      }
      const o = l * 4
      const w = mid[o + 3]!
      const d =
        (at[i * 3]! - mid[o]! / w) ** 2 +
        (at[i * 3 + 1]! - mid[o + 1]! / w) ** 2 +
        (at[i * 3 + 2]! - mid[o + 2]! / w) ** 2
      if (d < best[l]!) {
        best[l] = d
        next[l] = i
      }
    }
    seeds = next
    const mean = total / seeds.length
    lead = lead.map(
      (l, i) => Math.max(-0.7, Math.min(0.7, l / reach + (Math.sqrt(sizes[i]! / mean) - 1) * 0.3)) * reach,
    )
  }
  // Slivers give up, and their neighbours take the land. The last cell of a body stays.
  for (let round = 0; round < 4; round++) {
    measure()
    const mean = total / seeds.length
    const members = new Map<number, number>()
    for (const s of seeds) {
      members.set(find(s), (members.get(find(s)) ?? 0) + 1)
    }
    const keep = seeds.map((s, i) => {
      if (sizes[i]! > mean * (0.2 + round * 0.06) || (members.get(find(s)) ?? 2) < 2) {
        return true
      }
      members.set(find(s), (members.get(find(s)) ?? 0) - 1)
      return false
    })
    if (keep.every(Boolean)) {
      break
    }
    lead = lead.filter((_, i) => keep[i])
    seeds = seeds.filter((_, i) => keep[i])
  }
  spread.run(seeds, lead)
  const label = spread.label
  // Anything never reached goes with the first: it can only be a stray speck.
  for (let i = 0; i < N; i++) {
    if (label[i]! < 0) {
      label[i] = 0
    }
  }
  lap('settle', 'Cutting along the lines', 0.7)

  const close = rivals(graph, seeds, lead, spread.dist, limit * 2.2)
  tidy(graph, close, weight)
  for (let i = 0; i < N; i++) {
    if ((close.full[i] ?? 0) !== 0) {
      label[i] = close.label[i * MANY]!
    }
  }
  let soft: Float32Array = sky.slice()
  for (let pass = 0; pass < 8; pass++) {
    const next = new Float32Array(N)
    for (let i = 0; i < N; i++) {
      let sum = soft[i]!
      let n = 1
      for (let e = graph.start[i]!; e < graph.start[i + 1]!; e++) {
        if (graph.cost[e] === 0) {
          sum += soft[graph.to[e]!]!
          n++
        }
      }
      next[i] = sum / n
    }
    soft = next
  }
  const cut = slice(mesh, corner, label, close, soft, raise, bent)
  lap('slice', 'Measuring everything', 0.82)
  const rest = describe(part, graph, label, cut, seeds, bridges, weight, sky, reach)
  lap('describe', 'Handing out flags', 0.95)
  return { ...rest, creases: Float32Array.from(creases), ms }
}

const pack = (
  count: number,
  at: Array<number>,
  warp: Float32Array,
  up: Array<number>,
  face: Array<number>,
  pairs: Array<number>,
  costs: Array<number>,
  area: Float32Array,
): Graph => {
  const start = new Uint32Array(count + 1)
  for (let i = 0; i < pairs.length; i += 2) {
    start[pairs[i]! + 1]!++
  }
  for (let i = 0; i < count; i++) {
    start[i + 1]! += start[i]!
  }
  const fill = start.slice()
  const to = new Uint32Array(pairs.length / 2)
  const cost = new Float32Array(pairs.length / 2)
  for (let i = 0; i < pairs.length; i += 2) {
    const e = fill[pairs[i]!]!++
    to[e] = pairs[i + 1]!
    cost[e] = costs[i / 2]!
  }
  return {
    count,
    at: Float32Array.from(at),
    warp,
    up: Float32Array.from(up),
    face: Int32Array.from(face),
    start,
    to,
    cost,
    area,
  }
}

interface Cut {
  position: Array<number>
  normal: Array<number>
  shade: Array<number>
  owner: Array<number>
  /** Pieces of border, nine numbers each: x y z, x y z, the two owners, and 1 when it runs along a sharp edge. */
  walls: Array<number>
}

/** Cuts every triangle where one cell ends and the next begins. */
const slice = (
  mesh: ReturnType<typeof refine>,
  corner: Int32Array,
  label: Int32Array,
  close: ReturnType<typeof rivals>,
  soft: Float32Array,
  raise: Float32Array,
  bent: (s: number, t: number) => boolean,
): Cut => {
  const out: Cut = { position: [], normal: [], shade: [], owner: [], walls: [] }
  const T = mesh.face.length
  /** By mesh edge: who has which piece of it, on each side. */
  const sides = new Map<number, Array<[number, number, number, number]>>()
  /** How far it is to somebody from there: at least as far as the farthest one known there, if they are not known at all. */
  const distance = (node: number, who: number) => {
    const n = close.full[node]!
    for (let k = 0; k < n; k++) {
      if (close.label[node * MANY + k] === who) {
        return close.dist[node * MANY + k]!
      }
    }
    return n !== 0 ? close.dist[node * MANY + n - 1]! : 0
  }
  /** Where the border between two neighbors crosses the way from one to the other, 0 to 1. Only the two ends count, so both triangles at an edge agree. */
  const crossing = (a: number, b: number) => {
    const [p, q] = [label[a]!, label[b]!]
    const [f, g] = [distance(a, q) - distance(a, p), distance(b, p) - distance(b, q)]
    return f + g > 1e-9 ? Math.min(0.96, Math.max(0.04, f / (f + g))) : 0.5
  }
  const point = (t: number, w: Three) => {
    const r = [0, 0, 0, 0, 0, 0]
    let s = 0
    const h = raise[corner[t * 3]!]!
    for (let k = 0; k < 3; k++) {
      const v = mesh.tri[t * 3 + k]!
      s += soft[corner[t * 3 + k]!]! * w[k]!
      for (let x = 0; x < 3; x++) {
        r[x]! += mesh.xs[v * 3 + x]! * w[k]!
        r[x + 3]! += mesh.nrm[t * 9 + k * 3 + x]! * w[k]!
      }
    }
    const l = or(Math.hypot(r[3]!, r[4]!, r[5]!), 1)
    return [
      r[0]! + (r[3]! / l) * h,
      r[1]! + (r[4]! / l) * h,
      r[2]! + (r[5]! / l) * h,
      r[3]! / l,
      r[4]! / l,
      r[5]! / l,
      s,
    ]
  }
  /** The point in a triangle that is as far from all three. */
  const meet = (n: Array<number>, has: Array<number>): Three => {
    const across = (o: number) => n.map((c) => distance(c, has[0]!) - distance(c, has[o]!))
    const [a, b] = [across(1), across(2)]
    // Both differences are straight lines across the triangle; they cross where both are 0.
    const w = [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!]
    const sum = w[0]! + w[1]! + w[2]!
    if (Math.abs(sum) < 1e-9 || w.some((x) => x / sum < 0.05)) {
      return [1 / 3, 1 / 3, 1 / 3]
    }
    return [w[0]! / sum, w[1]! / sum, w[2]! / sum]
  }
  for (let t = 0; t < T; t++) {
    const n = [corner[t * 3]!, corner[t * 3 + 1]!, corner[t * 3 + 2]!]
    // A place has a corner of the triangle or nothing of it: whatever is one piece from corner to corner is one piece on the part.
    const has = n.map((c) => label[c]!)
    const cut = [0, 1, 2].map((k): Three | null => {
      const l = (k + 1) % 3
      if (has[k] === has[l]) {
        return null
      }
      const at = crossing(n[k]!, n[l]!)
      const w: Three = [0, 0, 0]
      w[k] = 1 - at
      w[l] = at
      return w
    })
    const corner3 = (k: number): Three => [k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0]
    // tag: what the side from this corner to the next one is: a side of the triangle, or a border with somebody.
    const polys: Array<{ me: number; poly: Array<{ w: Three; tag: number }> }> = []
    if (cut[0] && cut[1] && cut[2]) {
      const middle = meet(n, has)
      for (let k = 0; k < 3; k++) {
        const [l, m] = [(k + 1) % 3, (k + 2) % 3]
        polys.push({
          me: has[k]!,
          poly: [
            { w: corner3(k), tag: -k - 1 },
            { w: cut[k]!, tag: has[l]! },
            { w: middle, tag: has[m]! },
            { w: cut[m]!, tag: -m - 1 },
          ],
        })
      }
    } else {
      // The corner that stands alone, if there is one.
      const k = [0, 1, 2].find((i) => cut[i] && cut[(i + 2) % 3])
      if (k === undefined) {
        polys.push({ me: has[0]!, poly: [0, 1, 2].map((i) => ({ w: corner3(i), tag: -i - 1 })) })
      } else {
        const [l, m] = [(k + 1) % 3, (k + 2) % 3]
        polys.push({
          me: has[k]!,
          poly: [
            { w: corner3(k), tag: -k - 1 },
            { w: cut[k]!, tag: has[l]! },
            { w: cut[m]!, tag: -m - 1 },
          ],
        })
        polys.push({
          me: has[l]!,
          poly: [
            { w: corner3(l), tag: -l - 1 },
            { w: corner3(m), tag: -m - 1 },
            { w: cut[m]!, tag: has[k]! },
            { w: cut[k]!, tag: -k - 1 },
          ],
        })
      }
    }
    for (const { me, poly } of polys) {
      const pts = poly.map((p) => point(t, p.w))
      for (let i = 0; i < poly.length; i++) {
        const { w, tag } = poly[i]!
        const q = poly[(i + 1) % poly.length]!.w
        const [p0, p1] = [pts[i]!, pts[(i + 1) % poly.length]!]
        if (tag >= 0) {
          if (me < tag) {
            out.walls.push(p0[0]!, p0[1]!, p0[2]!, p1[0]!, p1[1]!, p1[2]!, me, tag, 0)
          }
        } else {
          const k = -tag - 1
          const [u, v] = [mesh.tri[t * 3 + k]!, mesh.tri[t * 3 + ((k + 1) % 3)]!]
          const key = Math.min(u, v) * 0x4000000 + Math.max(u, v)
          let [s0, s1] = [w[(k + 1) % 3]!, q[(k + 1) % 3]!]
          if (u > v) {
            ;[s0, s1] = [1 - s1, 1 - s0]
          }
          if (s1 - s0 < 1e-6) {
            continue
          }
          const had = sides.get(key)
          if (had) {
            had.push([t, s0, s1, me])
          } else {
            sides.set(key, [[t, s0, s1, me]])
          }
        }
      }
      for (let i = 1; i + 1 < poly.length; i++) {
        for (const j of [0, i, i + 1]) {
          const p = pts[j]!
          out.position.push(p[0]!, p[1]!, p[2]!)
          out.normal.push(p[3]!, p[4]!, p[5]!)
          out.shade.push(p[6]!)
        }
        out.owner.push(me)
      }
    }
  }
  // Borders that run along a side of the triangles, which is what every sharp edge is.
  for (const [key, list] of sides) {
    if (list.length < 2) {
      continue
    }
    const [u, v] = [Math.floor(key / 0x4000000), key % 0x4000000]
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const [p, q] = [list[i]!, list[j]!]
        if (p[0] === q[0] || p[3] === q[3]) {
          continue
        }
        const [s0, s1] = [Math.max(p[1], q[1]), Math.min(p[2], q[2])]
        if (s1 - s0 < 1e-4) {
          continue
        }
        const at = (s: number) =>
          [0, 1, 2].map((x) => mesh.xs[u * 3 + x]! + (mesh.xs[v * 3 + x]! - mesh.xs[u * 3 + x]!) * s)
        out.walls.push(...at(s0), ...at(s1), Math.min(p[3], q[3]), Math.max(p[3], q[3]), bent(p[0], q[0]) ? 1 : 0)
      }
    }
  }
  return out
}

/** A border that crosses a hundred thin triangles is a hundred small pieces in one line: makes one of every such run. */
const straighten = (walls: Array<number>): Array<number> => {
  const out: Array<number> = []
  const by = new Map<number, Array<number>>()
  for (let w = 0; w < walls.length; w += 9) {
    const key = (walls[w + 6]! * 1024 + walls[w + 7]!) * 2 + walls[w + 8]!
    const list = by.get(key)
    if (list) {
      list.push(w)
    } else {
      by.set(key, [w])
    }
  }
  for (const list of by.values()) {
    // Which pieces meet where.
    const at = new Map<number, Array<number>>()
    const keyOf = (o: number) =>
      (Math.round((walls[o]! + 600) * 50) * 65536 + Math.round((walls[o + 1]! + 600) * 50)) * 65536 +
      Math.round((walls[o + 2]! + 600) * 50)
    const ends = list.map((w) => [keyOf(w), keyOf(w + 3)])
    ends.forEach((e, i) => {
      if (e[0] !== e[1]) {
        for (const k of e) {
          const l = at.get(k)
          if (l) {
            l.push(i)
          } else {
            at.set(k, [i])
          }
        }
      }
    })
    const used = new Uint8Array(list.length)
    for (let i = 0; i < list.length; i++) {
      if ((used[i] ?? 0) !== 0 || ends[i]![0] === ends[i]![1]) {
        continue
      }
      used[i] = 1
      // Both ways from here, as far as only one piece follows.
      const run: Array<number> = [list[i]!, list[i]! + 3]
      for (const way of [1, 0]) {
        for (let k = ends[i]![way]!; ;) {
          const more = must(at.get(k))
          const j = more.length === 2 ? more.find((x) => (used[x] ?? 0) === 0) : undefined
          if (j === undefined) {
            break
          }
          used[j] = 1
          const far = ends[j]![0] === k ? 1 : 0
          if (way !== 0) {
            run.push(list[j]! + far * 3)
          } else {
            run.unshift(list[j]! + far * 3)
          }
          k = ends[j]![far]!
        }
      }
      const same = walls.slice(list[i]! + 6, list[i]! + 9)
      let from = 0
      for (let to = 2; to <= run.length; to++) {
        if (to < run.length && to - from < 60) {
          // Is everything in between on the line?
          const [a, b] = [run[from]!, run[to]!]
          const d = [walls[b]! - walls[a]!, walls[b + 1]! - walls[a + 1]!, walls[b + 2]! - walls[a + 2]!]
          const l = or(d[0]! ** 2 + d[1]! ** 2 + d[2]! ** 2, 1e-12)
          let on = true
          for (let m = from + 1; m < to && on; m++) {
            const p = [
              walls[run[m]!]! - walls[a]!,
              walls[run[m]! + 1]! - walls[a + 1]!,
              walls[run[m]! + 2]! - walls[a + 2]!,
            ]
            const t = Math.max(0, Math.min(1, (p[0]! * d[0]! + p[1]! * d[1]! + p[2]! * d[2]!) / l))
            on = (p[0]! - d[0]! * t) ** 2 + (p[1]! - d[1]! * t) ** 2 + (p[2]! - d[2]! * t) ** 2 < 0.0025
          }
          if (on) {
            continue
          }
        }
        const [a, b] = [run[from]!, run[to - 1]!]
        out.push(walls[a]!, walls[a + 1]!, walls[a + 2]!, walls[b]!, walls[b + 1]!, walls[b + 2]!, ...same)
        from = to - 1
      }
    }
  }
  return out
}

const describe = (
  part: Shape,
  graph: Graph,
  label: Int32Array,
  cut: Cut,
  seeds: Array<number>,
  bridges: Array<[number, number]>,
  weight: Float32Array,
  sky: Float32Array,
  reach: number,
): Omit<Plain, 'ms' | 'creases'> => {
  const count = seeds.length
  const walls = Float64Array.from(straighten(cut.walls))
  const away = (x: number, y: number, z: number, w: number) => {
    const o = w * 9
    const [ax, ay, az] = [walls[o]!, walls[o + 1]!, walls[o + 2]!]
    const [dx, dy, dz] = [walls[o + 3]! - ax, walls[o + 4]! - ay, walls[o + 5]! - az]
    const [px, py, pz] = [x - ax, y - ay, z - az]
    const l = dx * dx + dy * dy + dz * dz
    const s = l > 0 ? Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / l)) : 0
    return (px - dx * s) ** 2 + (py - dy * s) ** 2 + (pz - dz * s) ** 2
  }
  // The border of each cell, by neighbour.
  const shared = Array.from({ length: count }, () => new Map<number, Array<number>>())
  for (let w = 0; w < walls.length / 9; w++) {
    const [p, q] = [walls[w * 9 + 6], walls[w * 9 + 7]]
    for (const [me = 0, other = 0] of [
      [p, q],
      [q, p],
    ] as const) {
      const list = shared[me]!.get(other)
      if (list) {
        list.push(w)
      } else {
        shared[me]!.set(other, [w])
      }
    }
  }
  // The same place on the same cell is one corner, however many triangles meet there.
  const ids = Array.from({ length: count }, () => new Map<number, number>())
  const spot: Array<number> = []
  const known = new Map<number, number>()
  const idOf = (x: number, y: number, z: number, me: number) => {
    const key =
      (Math.round((x + 600) * 100) * 131072 + Math.round((y + 600) * 100)) * 131072 + Math.round((z + 600) * 100)
    let id = ids[me]!.get(key)
    if (id === undefined) {
      ids[me]!.set(key, (id = spot.length / 3))
      spot.push(x, y, z)
    }
    return id
  }
  // A border is many small pieces: in bundles of eight that lie together, each with a box around it. Whoever is far from
  // the box is far from everything in it.
  const boxOf = (list: Array<number>) => {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
    for (const w of list) {
      for (let k = 0; k < 6; k++) {
        const v = walls[w * 9 + k]!
        if (v < b[k % 3]!) {
          b[k % 3] = v
        }
        if (v > b[(k % 3) + 3]!) {
          b[(k % 3) + 3] = v
        }
      }
    }
    return b
  }
  const fences = shared.map(
    (by) =>
      new Map(
        [...by].map(([who, list]) => {
          const box = boxOf(list)
          const k = [0, 1, 2].reduce((p, q) => (box[q + 3]! - box[q]! > box[p + 3]! - box[p]! ? q : p))
          const sorted = [...list].sort((p, q) => walls[p * 9 + k]! - walls[q * 9 + k]!)
          const bundles: Array<{ box: Array<number>; list: Array<number> }> = []
          for (let i = 0; i < sorted.length; i += 8) {
            const some = sorted.slice(i, i + 8)
            bundles.push({ box: boxOf(some), list: some })
          }
          return [who, { box, bundles }] as const
        }),
      ),
  )
  type Fence = { box: Array<number>; bundles: Array<{ box: Array<number>; list: Array<number> }> }
  const toBox = (b: Array<number>, x: number, y: number, z: number) => {
    const dx = Math.max(0, b[0]! - x, x - b[3]!)
    const dy = Math.max(0, b[1]! - y, y - b[4]!)
    const dz = Math.max(0, b[2]! - z, z - b[5]!)
    return dx * dx + dy * dy + dz * dz
  }
  /** Square of the distance to a border, or `d` when it is no closer than that. */
  const toFence = (f: Fence, x: number, y: number, z: number, d = Infinity) => {
    if (toBox(f.box, x, y, z) >= d) {
      return d
    }
    for (const { box, list } of f.bundles) {
      if (toBox(box, x, y, z) < d) {
        for (const w of list) {
          const e = away(x, y, z, w)
          if (e < d) {
            d = e
          }
        }
      }
    }
    return d
  }
  /** Distance from a corner to the border with `who`. */
  const reachOf = (id: number, me: number, who: number) => {
    const key = id * 1024 + who
    let d = known.get(key)
    if (d === undefined) {
      const f = must(fences[me]!.get(who))
      const [x, y, z] = [spot[id * 3]!, spot[id * 3 + 1]!, spot[id * 3 + 2]!]
      d = toBox(f.box, x, y, z)
      if (d < 81) {
        d = toFence(f, x, y, z)
      }
      known.set(key, (d = Math.sqrt(d)))
    }
    return d
  }
  // Between two corners the picture draws distances as a straight line. Where that is far off near a border, such as from
  // one point of a border to another across a bay, there has to be a corner in between.
  const slack = reach * 0.25
  const off = (a: number, b: number, me: number) => {
    const [ax, ay, az, bx, by, bz] = [
      spot[a * 3]!,
      spot[a * 3 + 1]!,
      spot[a * 3 + 2]!,
      spot[b * 3]!,
      spot[b * 3 + 1]!,
      spot[b * 3 + 2]!,
    ]
    const [x, y, z] = [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2]
    if (Math.hypot(ax - x, ay - y, az - z) < 0.4) {
      return false
    }
    for (const [who, f] of fences[me]!) {
      const o = f.box
      // Neither end is anywhere near this border.
      if (
        (ax < o[0]! - slack ||
          ax > o[3]! + slack ||
          ay < o[1]! - slack ||
          ay > o[4]! + slack ||
          az < o[2]! - slack ||
          az > o[5]! + slack) &&
        (bx < o[0]! - slack ||
          bx > o[3]! + slack ||
          by < o[1]! - slack ||
          by > o[4]! + slack ||
          bz < o[2]! - slack ||
          bz > o[5]! + slack)
      ) {
        continue
      }
      const [da, db] = [reachOf(a, me, who), reachOf(b, me, who)]
      if (Math.min(da, db) > slack) {
        continue
      }
      if (Math.abs(Math.sqrt(toFence(f, x, y, z)) - (da + db) / 2) > reach * 0.065) {
        return true
      }
    }
    return false
  }
  const done: Pick<Cut, 'position' | 'normal' | 'shade' | 'owner'> = { position: [], normal: [], shade: [], owner: [] }
  for (let pass = 0; pass < 4; pass++) {
    const next: Pick<Cut, 'position' | 'normal' | 'shade' | 'owner'> = {
      position: [],
      normal: [],
      shade: [],
      owner: [],
    }
    for (let t = 0; t < cut.owner.length; t++) {
      const me = cut.owner[t]!
      type Corner = [number, number, number, number, number, number, number]
      const v = [0, 1, 2].map((k): Corner => {
        const o = (t * 3 + k) * 3
        return [
          cut.position[o]!,
          cut.position[o + 1]!,
          cut.position[o + 2]!,
          cut.normal[o]!,
          cut.normal[o + 1]!,
          cut.normal[o + 2]!,
          cut.shade[t * 3 + k]!,
        ]
      })
      const id = v.map((c) => idOf(c[0], c[1], c[2], me))
      const mid = [0, 1, 2].map((k): Corner | null => {
        const [a, b] = [v[k]!, v[(k + 1) % 3]!]
        if (!off(id[k]!, id[(k + 1) % 3]!, me)) {
          return null
        }
        const half = (i: number) => (a[i]! + b[i]!) / 2
        const c: Corner = [half(0), half(1), half(2), half(3), half(4), half(5), half(6)]
        const l = or(Math.hypot(c[3], c[4], c[5]), 1)
        for (let i = 3; i < 6; i++) {
          c[i]! /= l
        }
        return c
      })
      const cuts = mid.filter(Boolean).length
      const put = (...corners: Array<Corner>) => {
        // What is whole stays whole: only the pieces of what was cut are looked at again.
        const to = cuts !== 0 ? next : done
        for (const c of corners) {
          to.position.push(c[0], c[1], c[2])
          to.normal.push(c[3], c[4], c[5])
          to.shade.push(c[6])
        }
        to.owner.push(me)
      }
      if (cuts === 0) {
        put(v[0]!, v[1]!, v[2]!)
      } else if (cuts === 3) {
        put(v[0]!, mid[0]!, mid[2]!)
        put(v[1]!, mid[1]!, mid[0]!)
        put(v[2]!, mid[2]!, mid[1]!)
        put(mid[0]!, mid[1]!, mid[2]!)
      } else if (cuts === 1) {
        const k = mid.findIndex(Boolean)
        put(v[k]!, mid[k]!, v[(k + 2) % 3]!)
        put(mid[k]!, v[(k + 1) % 3]!, v[(k + 2) % 3]!)
      } else {
        const k = mid.findIndex((m) => !m)
        const [a, b, c] = [v[k]!, v[(k + 1) % 3]!, v[(k + 2) % 3]!]
        const [bc, ca] = [mid[(k + 1) % 3]!, mid[(k + 2) % 3]!]
        put(c, ca, bc)
        put(a, b, bc)
        put(a, bc, ca)
      }
    }
    Object.assign(cut, next)
    if (next.owner.length === 0) {
      break
    }
  }
  for (const k of ['position', 'normal', 'shade', 'owner'] as const) {
    for (const v of cut[k]) {
      done[k].push(v)
    }
  }
  Object.assign(cut, done)
  const owner = Uint16Array.from(cut.owner)
  const position = Float32Array.from(cut.position)
  const near = new Uint16Array(owner.length * 12).fill(NONE)
  const side = new Uint16Array(owner.length * 4).fill(NONE)
  for (let i = 0; i < owner.length; i++) {
    // The four nearest neighbours of this bit of metal, and how far each corner is from them.
    const found: Array<{ who: number; least: number; d: Three }> = []
    const id = [0, 3, 6].map((k) =>
      idOf(position[i * 9 + k]!, position[i * 9 + k + 1]!, position[i * 9 + k + 2]!, owner[i]!),
    )
    for (const who of shared[owner[i]!]!.keys()) {
      const d: Three = [
        reachOf(id[0]!, owner[i]!, who),
        reachOf(id[1]!, owner[i]!, who),
        reachOf(id[2]!, owner[i]!, who),
      ]
      const least = Math.min(...d)
      if (found.length === 4 && least >= found[3]!.least) {
        continue
      }
      found.push({ who, least, d })
      found.sort((p, q) => p.least - q.least)
      if (found.length > 4) {
        found.pop()
      }
    }
    found.forEach(({ who, d }, k) => {
      side[i * 4 + k] = who
      for (let c = 0; c < 3; c++) {
        near[i * 12 + c * 4 + k] = Math.min(NONE - 1, Math.round(d[c]! * FINE))
      }
    })
  }

  // Each cell: how big, where, and the best place on it to stand.
  const cells: Plain['cells'] = Array.from({ length: count }, () => ({
    area: 0,
    p: [0, 0, 0],
    n: [0, 0, 1],
    room: 0,
    center: [0, 0, 0],
    radius: 0,
    facing: [0, 0, 0],
    sky: 0,
    face: 0,
  }))
  const nodes: Array<Array<number>> = Array.from({ length: count }, () => [])
  for (let i = 0; i < graph.count; i++) {
    const t = cells[label[i]!]!
    const w = weight[i]!
    nodes[label[i]!]!.push(i)
    t.area += w
    t.sky += sky[i]! * w
    for (let k = 0; k < 3; k++) {
      t.center[k]! += graph.at[i * 3 + k]! * w
      t.facing[k]! += graph.up[i * 3 + k]! * w
    }
  }
  cells.forEach((t, id) => {
    const w = t.area !== 0 ? t.area : 1
    t.sky /= w
    const by = new Map<number, number>()
    for (let k = 0; k < 3; k++) {
      t.center[k]! /= w
      t.facing[k]! /= w
    }
    let best = -Infinity
    const around = [...fences[id]!.values()]
    for (const i of nodes[id]!) {
      by.set(graph.face[i]!, (by.get(graph.face[i]!) ?? 0) + graph.area[i]!)
      const [x, y, z] = [graph.at[i * 3]!, graph.at[i * 3 + 1]!, graph.at[i * 3 + 2]!]
      t.radius = Math.max(t.radius, Math.hypot(x - t.center[0], y - t.center[1], z - t.center[2]))
    }
    t.face = [...by].reduce((p, q) => (q[1] > p[1] ? q : p), [0, -1])[0]
    for (const i of nodes[id]!) {
      const [x, y, z] = [graph.at[i * 3]!, graph.at[i * 3 + 1]!, graph.at[i * 3 + 2]!]
      let room = 1e4
      for (const f of around) {
        room = toFence(f, x, y, z, room)
      }
      room = Math.sqrt(room)
      const s = Math.min(room, reach) / reach + sky[i]! * 0.7 + (graph.face[i] === t.face ? 0.15 : 0)
      if (s <= best) {
        continue
      }
      best = s
      t.room = room
      t.p = [x, y, z]
      t.n = [graph.up[i * 3]!, graph.up[i * 3 + 1]!, graph.up[i * 3 + 2]!]
    }
  })

  // Neighbours.
  const links: Plain['links'] = []
  const spare: Plain['links'] = []
  const length = (w: number) =>
    Math.hypot(
      walls[w * 9 + 3]! - walls[w * 9]!,
      walls[w * 9 + 4]! - walls[w * 9 + 1]!,
      walls[w * 9 + 5]! - walls[w * 9 + 2]!,
    )
  shared.forEach((map, me) =>
    map.forEach((list, other) => {
      if (other < me) {
        return
      }
      let [sum, sharp] = [0, 0]
      const mid = [0, 0, 0]
      for (const w of list) {
        const l = length(w) + 1e-6
        sum += l
        sharp += l * walls[w * 9 + 8]!
        for (let k = 0; k < 3; k++) {
          mid[k]! += ((walls[w * 9 + k]! + walls[w * 9 + k + 3]!) / 2) * l
        }
      }
      // On the border itself, as near its middle as possible.
      let gate: Three = [0, 0, 0]
      let least = Infinity
      for (const w of list) {
        const edge = (k: number) => (walls[w * 9 + k]! + walls[w * 9 + k + 3]!) / 2
        const q: Three = [edge(0), edge(1), edge(2)]
        const d = Math.hypot(q[0] - mid[0]! / sum, q[1] - mid[1]! / sum, q[2] - mid[2]! / sum)
        if (d < least) {
          least = d
          gate = q
        }
      }
      ;(sum > reach * 0.22 ? links : spare).push({
        a: me,
        b: other,
        kind: 'edge',
        length: sum,
        sharp: sharp / sum,
        gate,
      })
    }),
  )
  // Both ends of a through hole.
  const rounds = (() => {
    try {
      return findRounds(part).filter((r: Round) => r.hole && r.through)
    } catch {
      return []
    }
  })()
  const nearestNode = (q: Vector3, r: Round, way: Vector3) => {
    let best = -1
    let d = Infinity
    for (let i = 0; i < graph.count; i++) {
      const e = Math.hypot(graph.at[i * 3]! - q.x, graph.at[i * 3 + 1]! - q.y, graph.at[i * 3 + 2]! - q.z)
      // On the face the hole comes out of, not down inside it.
      if (
        e < d &&
        e > r.r * 0.9 &&
        graph.up[i * 3]! * way.x + graph.up[i * 3 + 1]! * way.y + graph.up[i * 3 + 2]! * way.z > 0.3
      ) {
        d = e
        best = i
      }
    }
    return d < r.r * 1.8 + 6 ? best : -1
  }
  const holes: Plain['holes'] = []
  for (const r of rounds.slice(0, 60)) {
    if (r.r > reach * 1.3 || r.r < 0.8) {
      continue
    }
    const back = r.mouth.clone().addScaledVector(r.axis, -r.depth)
    const behind = r.axis.clone().negate()
    const [i, j] = [nearestNode(r.mouth, r, r.axis), nearestNode(back, r, behind)]
    if (i < 0 || j < 0 || label[i] === label[j]) {
      continue
    }
    const [ta, tb] = [label[i]!, label[j]!]
    holes.push({
      r: r.r,
      depth: r.depth,
      ends: [
        { p: r.mouth.toArray(), n: r.axis.toArray(), cell: ta },
        { p: back.toArray(), n: behind.toArray(), cell: tb },
      ],
    })
    if (links.some((l) => (l.a === ta && l.b === tb) || (l.a === tb && l.b === ta))) {
      continue
    }
    links.push({
      a: Math.min(ta, tb),
      b: Math.max(ta, tb),
      kind: 'hole',
      length: Math.max(reach * 0.5, r.r * 5),
      sharp: 1,
      gate: r.mouth
        .clone()
        .addScaledVector(r.axis, -r.depth / 2)
        .toArray(),
    })
  }
  for (const [i, j] of bridges) {
    const [ta, tb] = [label[i]!, label[j]!]
    if (ta === tb) {
      continue
    }
    const at = (k: number): Three => [graph.at[k * 3]!, graph.at[k * 3 + 1]!, graph.at[k * 3 + 2]!]
    const p = at(i)
    const q = at(j)
    const mid: Three = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]
    // Bodies that touch need no bridge: you can step across.
    const touch = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1.5
    links.push({
      a: ta,
      b: tb,
      kind: touch ? 'edge' : 'bridge',
      length: reach,
      sharp: 1,
      gate: touch ? p : mid,
      ...(touch ? {} : { bridge: pair(p, q) }),
    })
  }
  // One map: where two halves only touch at a point, that point will do.
  const root = Int32Array.from({ length: count }, (_, i) => i)
  const find = (i: number): number => {
    while (root[i] !== i) {
      i = root[i] = root[root[i]!]!
    }
    return i
  }
  for (const l of links) {
    root[find(l.a)] = find(l.b)
  }
  for (const l of spare.sort((x, y) => y.length - x.length)) {
    if (find(l.a) === find(l.b)) {
      continue
    }
    root[find(l.a)] = find(l.b)
    links.push({ ...l, length: reach * 0.4 })
  }
  // Two bodies that are joined to nothing at all: a bridge between the places that are closest.
  for (;;) {
    const lost = cells.map((_, i) => i).filter((i) => find(i) !== find(0))
    if (lost.length === 0) {
      break
    }
    let best: [number, number, number] = [0, lost[0]!, Infinity]
    for (const t of lost) {
      for (let o = 0; o < count; o++) {
        if (find(o) === find(t)) {
          continue
        }
        const d = Math.hypot(...cells[o]!.p.map((v, k) => v - cells[t]!.p[k]!))
        if (d < best[2]) {
          best = [o, t, d]
        }
      }
    }
    const [o, t] = best
    links.push({
      a: o,
      b: t,
      kind: 'bridge',
      length: reach,
      sharp: 1,
      gate: [
        (cells[o]!.p[0] + cells[t]!.p[0]) / 2,
        (cells[o]!.p[1] + cells[t]!.p[1]) / 2,
        (cells[o]!.p[2] + cells[t]!.p[2]) / 2,
      ],
      bridge: [cells[o]!.p, cells[t]!.p],
    })
    root[find(t)] = find(o)
  }
  return {
    position,
    normal: four(cut.normal),
    shade: Uint8Array.from(cut.shade, (v) => Math.round(Math.max(0, Math.min(1, v)) * 255)),
    owner,
    near,
    side,
    cells,
    links,
    holes,
  }
}

/** Three numbers a corner to four bytes, which is how a graphics chip likes them. */
const four = (n: Array<number>) => {
  const out = new Int8Array((n.length / 3) * 4)
  for (let i = 0; i < n.length; i++) {
    out[((i / 3) | 0) * 4 + (i % 3)] = Math.round(n[i]! * 127)
  }
  return out
}

const v3 = (p: Three) => new Vector3(p[0], p[1], p[2])
const pair = (p: Three, q: Three): [Three, Three] => [p, q]
const end = (e: Plain['holes'][number]['ends'][number]) => ({ p: v3(e.p), n: v3(e.n), cell: e.cell })
/** Puts the numbers back into things to work with. */
export const openMap = (part: Part, plain: Plain): FitMap => {
  const area = plain.cells.reduce((s, c) => s + c.area, 0)
  const mean = area / plain.cells.length
  const cells = plain.cells.map((c): Cell => ({
    ...c,
    size: Math.max(0.08, c.area / mean),
    p: v3(c.p),
    n: v3(c.n),
    center: v3(c.center),
    facing: v3(c.facing),
    links: [],
  }))
  const links = plain.links.map(({ bridge, ...l }): Link => ({
    ...l,
    gate: v3(l.gate),
    ...(bridge ? { bridge: [v3(bridge[0]), v3(bridge[1])] } : {}),
  }))
  for (const l of links) {
    cells[l.a]!.links.push(l)
    cells[l.b]!.links.push(l)
  }
  const holes = plain.holes.map((h): Hole => ({
    ...h,
    ends: [end(h.ends[0]), end(h.ends[1])],
  }))
  return { ...plain, part, cells, links, holes, area, wide: Math.sqrt(mean) }
}
