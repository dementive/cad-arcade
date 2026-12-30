// The tools makeMap cuts a part up with: refining the mesh, spreading distances from seeds, settling the borders and measuring how open a place is.
import { must, or } from '../../core/must'
import { DoubleSide, type Intersection, Ray, Vector3 } from 'three'
import type { MeshBVH, MeshBVHOptions } from 'three-mesh-bvh'
import type { Shape } from './map'

/** Corners of the fine mesh, one per CAD face they are on, and what they touch. */
export interface Graph {
  count: number
  /** xyz per node, and the same a little out of place: distances are measured there, which bends the borders. */
  at: Float32Array
  warp: Float32Array
  up: Float32Array
  face: Int32Array
  start: Uint32Array
  to: Uint32Array
  cost: Float32Array
  area: Float32Array
}

export const DOWN = new Vector3(0, 0, 1)

/** A tree of triangles. The installed typings leave out its `indirect` option. */
export const indirect = (more: MeshBVHOptions = {}): MeshBVHOptions & { indirect: boolean } => ({
  ...more,
  indirect: true,
})

/** The first thing a ray hits: the BVH answers null for none, which its typings do not say. */
export const first = (bvh: MeshBVH, ray: Ray): Intersection | null => bvh.raycastFirst(ray, DoubleSide)

/** Cuts the part's triangles until no side is longer than `limit`. Neighbours stay joined corner to corner. */
export const refine = (part: Shape, limit: number) => {
  const pos = part.geometry.getAttribute('position').array
  const nor = part.geometry.getAttribute('normal').array
  const cell = 0.02
  const grid = new Map<number, number>()
  const xs: Array<number> = []
  const key3 = (i: number, j: number, k: number) => ((i + 16384) * 32768 + j + 16384) * 32768 + k + 16384
  const weld = (x: number, y: number, z: number) => {
    const [i, j, k] = [Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell)]
    const same = (v: number | undefined) =>
      v !== undefined &&
      Math.abs(xs[v * 3]! - x) < cell &&
      Math.abs(xs[v * 3 + 1]! - y) < cell &&
      Math.abs(xs[v * 3 + 2]! - z) < cell
    const here = grid.get(key3(i, j, k))
    if (same(here)) {
      return must(here, 'here')
    }
    for (let a = 0; a < 27; a++) {
      const v = grid.get(key3(i + (a % 3) - 1, j + (((a / 3) | 0) % 3) - 1, k + ((a / 9) | 0) - 1))
      if (same(v)) {
        return must(v, 'v')
      }
    }
    const v = xs.length / 3
    xs.push(x, y, z)
    grid.set(key3(i, j, k), v)
    return v
  }
  // Corners of the triangles (three joined corners each), their normals and their CAD face.
  let tri: Array<number> = []
  let nrm: Array<number> = []
  let face: Array<number> = []
  part.model.regions.forEach((r, f) => {
    for (let t = r.triangles.start; t < r.triangles.end; t++) {
      const v = [0, 1, 2].map((c) => weld(pos[t * 9 + c * 3]!, pos[t * 9 + c * 3 + 1]!, pos[t * 9 + c * 3 + 2]!))
      if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) {
        continue
      }
      tri.push(...v)
      for (let c = 0; c < 9; c++) {
        nrm.push(nor[t * 9 + c]!)
      }
      face.push(f)
    }
  })
  const long = (a: number, b: number) =>
    (xs[a * 3]! - xs[b * 3]!) ** 2 + (xs[a * 3 + 1]! - xs[b * 3 + 1]!) ** 2 + (xs[a * 3 + 2]! - xs[b * 3 + 2]!) ** 2
  for (let pass = 0; pass < 12; pass++) {
    const mids = new Map<number, number>()
    const BIG = 0x4000000
    // Split what is long now; a long thin triangle loses its long sides first.
    const cut = (a: number, b: number, most: number) => {
      const l = long(a, b)
      if (l <= limit * limit || l < most * 0.45) {
        return -1
      }
      const key = a < b ? a * BIG + b : b * BIG + a
      let m = mids.get(key)
      if (m === undefined) {
        m = xs.length / 3
        xs.push(
          (xs[a * 3]! + xs[b * 3]!) / 2,
          (xs[a * 3 + 1]! + xs[b * 3 + 1]!) / 2,
          (xs[a * 3 + 2]! + xs[b * 3 + 2]!) / 2,
        )
        mids.set(key, m)
      }
      return m
    }
    // An edge is cut when either of its triangles wants it cut: ask everybody first.
    for (let t = 0; t < tri.length; t += 3) {
      const [a, b, c] = [tri[t]!, tri[t + 1]!, tri[t + 2]!]
      const most = Math.max(long(a, b), long(b, c), long(c, a))
      cut(a, b, most)
      cut(b, c, most)
      cut(c, a, most)
    }
    if (mids.size === 0) {
      break
    }
    const mid = (a: number, b: number) => mids.get(a < b ? a * BIG + b : b * BIG + a) ?? -1
    const [tri2, nrm2, face2]: [Array<number>, Array<number>, Array<number>] = [[], [], []]
    for (let t = 0; t < tri.length; t += 3) {
      const v = [tri[t]!, tri[t + 1]!, tri[t + 2]!]
      const n = [0, 1, 2].map((c) => [nrm[t * 3 + c * 3]!, nrm[t * 3 + c * 3 + 1]!, nrm[t * 3 + c * 3 + 2]!])
      const m = [mid(v[0]!, v[1]!), mid(v[1]!, v[2]!), mid(v[2]!, v[0]!)]
      const half = (i: number, j: number) => {
        const s = [n[i]![0]! + n[j]![0]!, n[i]![1]! + n[j]![1]!, n[i]![2]! + n[j]![2]!]
        const l = or(Math.hypot(...s), 1)
        return [s[0]! / l, s[1]! / l, s[2]! / l]
      }
      const put = (a: number, na: Array<number>, b: number, nb: Array<number>, c: number, nc: Array<number>) => {
        tri2.push(a, b, c)
        nrm2.push(...na, ...nb, ...nc)
        face2.push(face[t / 3]!)
      }
      const cuts = m.filter((x) => x >= 0).length
      if (cuts === 0) {
        put(v[0]!, n[0]!, v[1]!, n[1]!, v[2]!, n[2]!)
      } else if (cuts === 3) {
        const h = [half(0, 1), half(1, 2), half(2, 0)]
        put(v[0]!, n[0]!, m[0]!, h[0]!, m[2]!, h[2]!)
        put(v[1]!, n[1]!, m[1]!, h[1]!, m[0]!, h[0]!)
        put(v[2]!, n[2]!, m[2]!, h[2]!, m[1]!, h[1]!)
        put(m[0]!, h[0]!, m[1]!, h[1]!, m[2]!, h[2]!)
      } else if (cuts === 1) {
        const i = m.findIndex((x) => x >= 0)
        const [a, b, c] = [i, (i + 1) % 3, (i + 2) % 3]
        const h = half(a, b)
        put(v[a]!, n[a]!, m[i]!, h, v[c]!, n[c]!)
        put(m[i]!, h, v[b]!, n[b]!, v[c]!, n[c]!)
      } else {
        // The one side left whole is a-b, opposite corner c.
        const i = m.findIndex((x) => x < 0)
        const [a, b, c] = [i, (i + 1) % 3, (i + 2) % 3]
        const [p, q] = [m[b]!, m[c]!]
        const [hp, hq] = [half(b, c), half(c, a)]
        put(v[c]!, n[c]!, q, hq, p, hp)
        if (long(v[a]!, p) < long(v[b]!, q)) {
          put(v[a]!, n[a]!, v[b]!, n[b]!, p, hp)
          put(v[a]!, n[a]!, p, hp, q, hq)
        } else {
          put(v[a]!, n[a]!, v[b]!, n[b]!, q, hq)
          put(v[b]!, n[b]!, p, hp, q, hq)
        }
      }
    }
    tri = tri2
    nrm = nrm2
    face = face2
  }
  return { xs, tri: Uint32Array.from(tri), nrm: Float32Array.from(nrm), face: Uint32Array.from(face) }
}

/** A heap of nodes by how far they are. */
class Heap {
  private key = new Float32Array(1 << 16)
  private val = new Int32Array(1 << 16)
  size = 0
  push(k: number, v: number) {
    if (this.size === this.key.length) {
      const [a, b] = [new Float32Array(this.size * 2), new Int32Array(this.size * 2)]
      a.set(this.key)
      b.set(this.val)
      this.key = a
      this.val = b
    }
    let i = this.size++
    while (i > 0) {
      const p = (i - 1) >> 1
      if (this.key[p]! <= k) {
        break
      }
      this.key[i] = this.key[p]!
      this.val[i] = this.val[p]!
      i = p
    }
    this.key[i] = k
    this.val[i] = v
  }
  top = 0
  pop() {
    const v = this.val[0]!
    this.top = this.key[0]!
    const n = --this.size
    const [k, w] = [this.key[n]!, this.val[n]!]
    let i = 0
    for (;;) {
      let c = i * 2 + 1
      if (c >= n) {
        break
      }
      if (c + 1 < n && this.key[c + 1]! < this.key[c]!) {
        c++
      }
      if (this.key[c]! >= k) {
        break
      }
      this.key[i] = this.key[c]!
      this.val[i] = this.val[c]!
      i = c
    }
    this.key[i] = k
    this.val[i] = w
    return v
  }
}
const heap = new Heap()

/**
 * How far every node is from the nearest seed. The distance is measured in a straight line from the last corner that had
 * to be turned, not along the mesh, so borders come out as clean curves.
 */
export class Spread {
  dist: Float32Array
  label: Int32Array
  private readonly pivot: Int32Array
  private readonly base: Float32Array
  readonly g: Graph
  constructor(g: Graph) {
    this.g = g
    this.dist = new Float32Array(g.count)
    this.label = new Int32Array(g.count)
    this.pivot = new Int32Array(g.count)
    this.base = new Float32Array(g.count)
  }
  run(seeds: ArrayLike<number>, lead?: ArrayLike<number>, allow?: Float32Array) {
    const { g, dist, label, pivot, base } = this
    dist.fill(Infinity)
    label.fill(-1)
    heap.size = 0
    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i]!
      dist[s] = base[s] = lead?.[i] ?? 0
      label[s] = i
      pivot[s] = s
      heap.push(dist[s], s)
    }
    const { warp, up, face, start, to, cost } = g
    while (heap.size !== 0) {
      const u = heap.pop()
      if (heap.top > dist[u]!) {
        continue
      }
      const p = pivot[u]!
      for (let e = start[u]!; e < start[u + 1]!; e++) {
        const v = to[e]!
        if (dist[v]! <= dist[u]!) {
          continue
        }
        const straight =
          cost[e] === 0 &&
          face[v] === face[p] &&
          up[v * 3]! * up[p * 3]! + up[v * 3 + 1]! * up[p * 3 + 1]! + up[v * 3 + 2]! * up[p * 3 + 2]! > 0.95
        const from = straight ? p : u
        const start0 = straight ? base[u]! : dist[u]!
        // Rounded as it is stored, or the same way in would look shorter for ever.
        const d = Math.fround(
          Math.max(
            dist[u]! + 1e-4,
            start0 +
              cost[e]! +
              Math.hypot(
                warp[v * 3]! - warp[from * 3]!,
                warp[v * 3 + 1]! - warp[from * 3 + 1]!,
                warp[v * 3 + 2]! - warp[from * 3 + 2]!,
              ),
          ),
        )
        if (d < dist[v]! && (!allow || d < allow[v]!)) {
          dist[v] = d
          label[v] = label[u]!
          pivot[v] = cost[e] === 0 ? from : v
          base[v] = cost[e] === 0 ? start0 : d
          heap.push(d, v)
        }
      }
    }
    return this
  }
}

/** For each node the few seeds that come closest, as long as they are not much farther than the closest. */
export const MANY = 6
export const rivals = (
  g: Graph,
  seeds: ArrayLike<number>,
  lead: ArrayLike<number>,
  best: Float32Array,
  slack: number,
) => {
  const { count, warp, up, face, start, to, cost } = g
  const label = new Int32Array(count * MANY).fill(-1)
  const dist = new Float32Array(count * MANY).fill(Infinity)
  const pivot = new Int32Array(count * MANY)
  const base = new Float32Array(count * MANY)
  const full = new Uint8Array(count)
  // On the heap: which offer. An offer is final when it is taken off.
  const offer: Array<number> = []
  heap.size = 0
  const put = (d: number, v: number, l: number, p: number, b: number) => {
    offer.push(v, l, p, b)
    heap.push(d, offer.length / 4 - 1)
  }
  for (let i = 0; i < seeds.length; i++) {
    put(lead[i]!, seeds[i]!, i, seeds[i]!, lead[i]!)
  }
  while (heap.size !== 0) {
    const o = heap.pop() * 4
    const d = heap.top
    const [u, l, p, b] = [offer[o]!, offer[o + 1]!, offer[o + 2]!, offer[o + 3]!]
    const n = full[u]!
    let had = n >= MANY
    for (let k = 0; k < n && !had; k++) {
      had = label[u * MANY + k] === l
    }
    if (had) {
      continue
    }
    label[u * MANY + n] = l
    dist[u * MANY + n] = d
    pivot[u * MANY + n] = p
    base[u * MANY + n] = b
    full[u]!++
    for (let e = start[u]!; e < start[u + 1]!; e++) {
      const v = to[e]!
      if (full[v]! >= MANY) {
        continue
      }
      let known = false
      for (let k = 0; k < full[v]! && !known; k++) {
        known = label[v * MANY + k] === l
      }
      if (known) {
        continue
      }
      const straight =
        cost[e] === 0 &&
        face[v] === face[p] &&
        up[v * 3]! * up[p * 3]! + up[v * 3 + 1]! * up[p * 3 + 1]! + up[v * 3 + 2]! * up[p * 3 + 2]! > 0.95
      const from = straight ? p : u
      const start0 = straight ? b : d
      const far = Math.max(
        d + 1e-4,
        start0 +
          cost[e]! +
          Math.hypot(
            warp[v * 3]! - warp[from * 3]!,
            warp[v * 3 + 1]! - warp[from * 3 + 1]!,
            warp[v * 3 + 2]! - warp[from * 3 + 2]!,
          ),
      )
      if (far < best[v]! + slack) {
        put(far, v, l, cost[e] === 0 ? from : v, cost[e] === 0 ? start0 : far)
      }
    }
  }
  return { label, dist, full }
}

/** Every cell in one piece: a speck of it in the middle of somebody else's land goes to them. */
export const tidy = (g: Graph, close: ReturnType<typeof rivals>, weight: Float32Array) => {
  const { label, dist, full } = close
  for (let round = 0; round < 5; round++) {
    const piece = new Int32Array(g.count).fill(-1)
    const pieces: Array<{ label: number; weight: number }> = []
    for (let i = 0; i < g.count; i++) {
      if (piece[i]! >= 0 || (full[i] ?? 0) === 0) {
        continue
      }
      const l = label[i * MANY]!
      const me = pieces.push({ label: l, weight: 0 }) - 1
      const list = [i]
      piece[i] = me
      for (let q = 0; q < list.length; q++) {
        const u = list[q]!
        pieces[me]!.weight += weight[u]! + 1e-6
        for (let e = g.start[u]!; e < g.start[u + 1]!; e++) {
          const v = g.to[e]!
          if (piece[v]! < 0 && (full[v] ?? 0) !== 0 && label[v * MANY] === l) {
            piece[v] = me
            list.push(v)
          }
        }
      }
    }
    const main = new Map<number, number>()
    pieces.forEach((p, i) => {
      const m = main.get(p.label)
      if (m === undefined || p.weight > pieces[m]!.weight) {
        main.set(p.label, i)
      }
    })
    let gone = 0
    for (let i = 0; i < g.count; i++) {
      if (full[i]! < 2 || main.get(label[i * MANY]!) === piece[i]) {
        continue
      }
      gone++
      for (let k = 1; k < full[i]!; k++) {
        label[i * MANY + k - 1] = label[i * MANY + k]!
        dist[i * MANY + k - 1] = dist[i * MANY + k]!
      }
      full[i]!--
    }
    if (gone === 0) {
      return
    }
  }
}

const RAYS = Array.from({ length: 20 }, (_, i) => {
  const z = 1 - (2 * i + 1) / 40
  const a = i * 2.39996
  const r = Math.sqrt(1 - z * z)
  return new Vector3(Math.cos(a) * r, Math.sin(a) * r, z)
})
export const ray = new Ray()
/** Share of the sky that a place on the surface can see, 0 to 1. */
export const openness = (part: Shape, p: Vector3, n: Vector3) => {
  const u = new Vector3().crossVectors(n, Math.abs(n.z) < 0.9 ? DOWN : new Vector3(1, 0, 0)).normalize()
  const v = new Vector3().crossVectors(n, u)
  let free = 0
  let all = 0
  ray.origin.copy(p).addScaledVector(n, 0.05)
  for (const d of RAYS) {
    ray.direction.set(0, 0, 0).addScaledVector(u, d.x).addScaledVector(v, d.y).addScaledVector(n, d.z)
    const w = d.z + 0.15
    all += w
    if (!first(part.bvh, ray)) {
      free += w
    }
  }
  return free / all
}

/** Soft random numbers in space, -1 to 1. */
export const noise = (x: number, y: number, z: number, seed: number) => {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  const s = (t: number) => t * t * (3 - 2 * t)
  const [u, v, w] = [s(x - i), s(y - j), s(z - k)]
  const at = (a: number, b: number, c: number) => {
    let h =
      Math.imul(i + a, 374761393) ^
      Math.imul(j + b, 668265263) ^
      Math.imul(k + c, 2147483647) ^
      Math.imul(seed, 1274126177)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1
  }
  const mix = (a: number, b: number, t: number) => a + (b - a) * t
  return mix(
    mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v),
    mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v),
    w,
  )
}
