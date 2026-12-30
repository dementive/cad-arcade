/** Through roads over open ground, and the runway on a long thin shelf. */
import { or } from '../../../core/must'
import type { Steps } from './pace'
import {
  type Field,
  contours,
  type P2,
  pathLength,
  type Plateau,
  resample,
  signedArea,
  smoothLoop,
} from '../streets/grid'
import { lamp, METAL } from '../render/kit'
import type { Pt } from '../streets/streetmap'
import type { Mayor } from './build'
import { distanceTo, quad, GRASS } from './build'

/** Scratch paper for `route`, wiped after use. */
let desk = { dist: new Float64Array(0), price: new Float64Array(0), back: new Int32Array(0) }
/** Cheapest way from any `from` cell to a `to` cell, preferring the middle of the ground. */
export const route = (
  f: Field,
  cost: (n: number) => number,
  from: number,
  to: (n: number) => boolean,
): Array<P2> | null => {
  const size = f.nx * f.ny
  if (desk.dist.length < size) {
    desk = {
      dist: new Float64Array(size).fill(Infinity),
      price: new Float64Array(size).fill(-1),
      back: new Int32Array(size),
    }
  }
  const { dist, price, back } = desk
  const used = [from]
  dist[from] = 0
  back[from] = -1
  const way = search()
  for (const n of used) {
    dist[n] = Infinity
    price[n] = -1
  }
  return way
  function search() {
    const buckets: Array<Array<number>> = [[from]]
    for (let b = 0; b < buckets.length; b++) {
      for (const n of buckets[b] ?? []) {
        if (Math.floor(dist[n]! * 4) !== b) {
          continue
        }
        if (to(n)) {
          const path: Array<P2> = []
          for (let m = n; m >= 0; m = back[m]!) {
            path.push([f.px(m % f.nx), f.py(Math.floor(m / f.nx))])
          }
          return path
        }
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ] as const) {
          const m = n + dx + f.nx * dy
          if (m < 0 || m >= size) {
            continue
          }
          if (price[m]! < 0) {
            price[m] = cost(m)
            used.push(m)
          }
          const c = price[m]!
          if (c === Infinity) {
            continue
          }
          const d = dist[n]! + c * (dx !== 0 && dy !== 0 ? Math.SQRT2 : 1)
          if (d < dist[m]! - 1e-6) {
            dist[m] = d
            back[m] = n
            const i = Math.floor(d * 4)
            ;(buckets[i] ??= []).push(m)
          }
        }
      }
      if (b > 60000) {
        break
      }
      for (let i = b + 1; i < buckets.length; i++) {
        buckets[i] ??= []
      }
    }
    return null
  }
}
export const smoothOpen = (path: Array<P2>, rounds: number) => {
  let p = resample(path, 0.4)
  for (let r = 0; r < rounds; r++) {
    p = p.map((q, i) =>
      i === 0 || i === p.length - 1
        ? q
        : [(p[i - 1]![0] + 2 * q[0] + p[i + 1]![0]) / 4, (p[i - 1]![1] + 2 * q[1] + p[i + 1]![1]) / 4],
    )
  }
  return p
}
/** The motorway on the wall tops, and where it crosses from one to the next. What it stands on: see `bridges/high.ts`. */
/** The road to a bridge is straight for this far, and turns into line over the stretch before it. */
const APPROACH = [2.2, 8]
/** A road that ends at a bridge, turned so that it runs in the bridge's direction `u` for the last stretch, in one curve. */
const meet = (s: Array<P2>, end: P2, u: P2): Array<P2> => {
  let run = 0
  let q = s.length - 1
  while (q > 0 && run < APPROACH[1]!) {
    q--
    run += Math.hypot(s[q + 1]![0] - s[q]![0], s[q + 1]![1] - s[q]![1])
  }
  if (q < 2) {
    return s
  }
  const l = or(
    Math.hypot(
      s[q + 2 > s.length - 1 ? s.length - 1 : q + 2]![0] - s[q - 2 < 0 ? 0 : q - 2]![0],
      s[q + 2 > s.length - 1 ? s.length - 1 : q + 2]![1] - s[q - 2 < 0 ? 0 : q - 2]![1],
    ),
    1,
  )
  const [a, b] = [s[Math.max(0, q - 2)]!, s[Math.min(s.length - 1, q + 2)]!]
  const t: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
  // Coming from the wrong side altogether: leave it.
  if (t[0] * u[0] + t[1] * u[1] < -0.3) {
    return s
  }
  const p0: P2 = [end[0] - u[0] * APPROACH[0]!, end[1] - u[1] * APPROACH[0]!]
  const h = Math.hypot(p0[0] - s[q]![0], p0[1] - s[q]![1]) * 0.45
  const [c1, c2]: [P2, P2] = [
    [s[q]![0] + t[0] * h, s[q]![1] + t[1] * h],
    [p0[0] - u[0] * h, p0[1] - u[1] * h],
  ]
  const n = Math.max(4, Math.ceil((Math.hypot(p0[0] - s[q]![0], p0[1] - s[q]![1]) * 1.2) / 0.4))
  const curve = Array.from({ length: n }, (_, i): P2 => {
    const k = (i + 1) / n
    const w = [(1 - k) ** 3, 3 * (1 - k) ** 2 * k, 3 * (1 - k) * k * k, k ** 3]
    return [
      w[0]! * s[q]![0] + w[1]! * c1[0] + w[2]! * c2[0] + w[3]! * p0[0],
      w[0]! * s[q]![1] + w[1]! * c1[1] + w[2]! * c2[1] + w[3]! * p0[1],
    ]
  })
  const m = Math.max(2, Math.ceil(APPROACH[0]! / 0.4))
  const line = Array.from({ length: m }, (_, i): P2 => [
    p0[0] + ((end[0] - p0[0]) * (i + 1)) / m,
    p0[1] + ((end[1] - p0[1]) * (i + 1)) / m,
  ])
  return [...s.slice(0, q + 1), ...curve, ...line]
}
export function* highway(m: Mayor, shelf: Plateau): Steps {
  const { f, level } = m
  const z = shelf.z + 1.35
  // Anything much higher is a cliff; ignore small posts standing on the shelf.
  const high = (n: number) => f.height[n]! > shelf.z + 3 || f.height[n] === -Infinity
  const seen = new Uint8Array(f.nx * f.ny)
  const cliff = new Uint8Array(f.nx * f.ny)
  for (let s = 0; s < seen.length; s++) {
    if ((seen[s] ?? 0) !== 0 || !high(s)) {
      continue
    }
    const blobSeen: Array<number> = [s]
    seen[s] = 1
    for (let i = 0; i < blobSeen.length; i++) {
      const n = blobSeen[i]!
      for (const q of [n - 1, n + 1, n - f.nx, n + f.nx]) {
        if (q >= 0 && q < seen.length && (seen[q] ?? 0) === 0 && high(q)) {
          seen[q] = 1
          blobSeen.push(q)
        }
      }
    }
    if (blobSeen.length * f.c * f.c > 150) {
      for (const n of blobSeen) {
        cliff[n] = 1
      }
    }
  }
  yield
  const away = distanceTo(f, (n) => !((cliff[n] ?? 0) === 0))
  const loops = contours(f, (n) => away[n]!, 1.75)
    .map((l) => smoothLoop(resample(l, 0.4, true), 26))
    .sort((a, b) => pathLength(b, true) - pathLength(a, true))
  yield
  const ring = loops[0]
  if (!ring || pathLength(ring, true) < 60) {
    return
  }
  // The loop has to run on the shelf for most of its way.
  if (
    ring.filter(([x, y]) => Math.abs(f.heightAt(x, y) - shelf.z) < 0.1 || f.heightAt(x, y) > shelf.z - 9).length <
    ring.length * 0.7
  ) {
    return
  }
  level.shelfZ = shelf.z
  const net = level.high
  const half = 0.6
  net.add({ pts: ring, closed: true, oneWay: false, half, plateau: shelf.id, z })
  const isShelf = (n: number) => f.comp[n] === shelf.id + 1
  const onRoad = new Uint8Array(f.nx * f.ny)
  const mark = (path: Array<P2>) => {
    for (const [x, y] of resample(path, 0.2)) {
      const n = f.at(x, y)
      if (n >= 0) {
        onRoad[n] = 1
      }
    }
  }
  mark([...ring, ring[0]!])
  // Bridge ends: points of the shelf close in a straight line but far on foot.
  const pts: Array<P2> = contours(f, (n) => (isShelf(n) ? f.dist[n]! : 0), 0.85, shelf).flatMap((l) =>
    Math.abs(signedArea(l)) > 1 ? resample(l, 1.1, true) : [],
  )
  const step = 4
  const walkDist = (from: P2) => {
    const w = Math.ceil(f.nx / step)
    const h = Math.ceil(f.ny / step)
    const d = new Float32Array(w * h).fill(Infinity)
    const ok = (i: number, j: number) => {
      for (let a = 0; a < step; a++) {
        for (let b = 0; b < step; b++) {
          if (isShelf(i * step + a + f.nx * (j * step + b))) {
            return true
          }
        }
      }
      return false
    }
    const s = f.at(from[0], from[1])
    const s0 = Math.floor((s % f.nx) / step) + w * Math.floor(Math.floor(s / f.nx) / step)
    const queue = [s0]
    d[s0] = 0
    for (let q = 0; q < queue.length; q++) {
      const n = queue[q]!
      const i = n % w
      const j = Math.floor(n / w)
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const a = i + dx
        const b = j + dy
        if (a < 0 || b < 0 || a >= w - 1 || b >= h - 1 || d[a + w * b]! < Infinity || !ok(a, b)) {
          continue
        }
        d[a + w * b] = d[n]! + step * f.c
        queue.push(a + w * b)
      }
    }
    return (p: P2) => {
      const n = f.at(p[0], p[1])
      return d[Math.floor((n % f.nx) / step) + w * Math.floor(Math.floor(n / f.nx) / step)]!
    }
  }
  const pairs: Array<{ a: P2; b: P2; d: number; i: number }> = []
  for (const [i, a] of pts.entries()) {
    yield
    for (let j = i + 1; j < pts.length; j++) {
      const b = pts[j]!
      const d = Math.hypot(a[0] - b[0], a[1] - b[1])
      if (d < 5 || d > 24) {
        continue
      }
      let deep = 0
      let blocked = false
      for (let t = 0.06; t < 1; t += 0.06) {
        const h = f.heightAt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
        if (h > shelf.z + 0.5) {
          blocked = true
        }
        if (h < shelf.z - 6) {
          deep++
        }
      }
      if (blocked || deep < 9) {
        continue
      }
      pairs.push({ a, b, d, i })
    }
  }
  pairs.sort((p, q) => p.d - q.d)
  const chosen: typeof pairs = []
  const walks = new Map<number, ReturnType<typeof walkDist>>()
  const near = (p: P2, q: P2) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 13
  for (const p of pairs) {
    if (chosen.length >= 7) {
      break
    }
    if (chosen.some((c) => (near(c.a, p.a) && near(c.b, p.b)) || (near(c.a, p.b) && near(c.b, p.a)))) {
      continue
    }
    if (!walks.has(p.i)) {
      yield
    }
    const known = walks.get(p.i) ?? walkDist(p.a)
    walks.set(p.i, known)
    if (known(p.b) <= p.d * 2.5 + 14) {
      continue
    }
    chosen.push(p)
  }
  const cost = (n: number) =>
    isShelf(n)
      ? 1 + 2.2 / (0.15 + f.dist[n]! ** 2)
      : f.height[n]! > shelf.z - 9 && f.height[n]! < shelf.z && f.height[n]! > shelf.z - 7
        ? 5
        : Infinity
  for (const c of chosen) {
    for (const end of [c.a, c.b]) {
      yield
      const path = route(f, cost, f.at(end[0], end[1]), (n) => !((onRoad[n] ?? 0) === 0))
      if (!path || path.length < 3) {
        continue
      }
      path[path.length - 1] = end
      let s = smoothOpen(path, 14)
      // It arrives in the bridge's own direction, straight for the last stretch and eased into it before that, so that road and
      // bridge are one ribbon with no corner between them.
      const other = end === c.a ? c.b : c.a
      const long = or(Math.hypot(other[0] - end[0], other[1] - end[1]), 1)
      s = meet(s, end, [(other[0] - end[0]) / long, (other[1] - end[1]) / long])
      net.add({ pts: s, closed: false, oneWay: false, half, plateau: shelf.id, z })
      mark(s)
    }
    const line = resample([c.a, c.b], 0.4)
    net.add({ pts: line, closed: false, oneWay: false, half, bridge: true, plateau: shelf.id, z })
    for (const [x, y] of line) {
      for (let i = -6; i <= 6; i++) {
        for (let j = -6; j <= 6; j++) {
          m.roof[f.at(x + i * 0.25, y + j * 0.25)] = 0
        }
      }
    }
    for (const [x, y] of line) {
      for (let i = -6; i <= 6; i++) {
        for (let j = -6; j <= 6; j++) {
          const n = f.at(x + i * 0.25, y + j * 0.25)
          m.roof[n] = z - f.height[n]! - 0.8
        }
      }
    }
  }
  yield
  net.build()
}
const airQuad = ([x, y]: P2, long: boolean, w: number, d: number) => quad(x, y, long ? 0 : Math.PI / 2, w, d)
const airTake = (m: Mayor, p: P2, long: boolean, w: number) => m.take(airQuad(p, long, w, 1.9), m.f.heightAt(...p))
/** A runway on a long, thin, open shelf. */
export const airport = (m: Mayor, p: Plateau) => {
  const { f, level, rng } = m
  const k = level.kit
  const long = p.x1 - p.x0 > p.y1 - p.y0
  let x0 = f.px(p.x0)
  let x1 = f.px(p.x1)
  let y0 = f.py(p.y0)
  let y1 = f.py(p.y1)
  // As wide as it is nearly everywhere, not as wide as its widest corner: terminals do not go inside walls.
  const lows: Array<number> = []
  const highs: Array<number> = []
  const [u0, u1, v0, v1] = long ? [p.x0, p.x1, p.y0, p.y1] : [p.y0, p.y1, p.x0, p.x1]
  for (let u = Math.round(u0 + (u1 - u0) * 0.06); u <= u1 - (u1 - u0) * 0.06; u++) {
    let [a, b] = [Infinity, -Infinity]
    for (let v = v0; v <= v1; v++) {
      if (f.comp[long ? u + f.nx * v : v + f.nx * u] === p.id + 1) {
        a = Math.min(a, v)
        b = v
      }
    }
    if (b > a) {
      lows.push(a)
      highs.push(b)
    }
  }
  if (lows.length !== 0) {
    lows.sort((a, b) => b - a)
    highs.sort((a, b) => a - b)
    const [a, b] = [lows[Math.floor(lows.length * 0.12)]!, highs[Math.floor(highs.length * 0.12)]!]
    if (long) {
      ;[y0, y1] = [f.py(a), f.py(b)]
    } else {
      ;[x0, x1] = [f.px(a), f.px(b)]
    }
  }
  // Which long side has the wall?
  const mid: P2 = [(x0 + x1) / 2, (y0 + y1) / 2]
  const probe = (s: number) =>
    long ? f.heightAt(mid[0], s > 0 ? y1 + 1.5 : y0 - 1.5) : f.heightAt(s > 0 ? x1 + 1.5 : x0 - 1.5, mid[1])
  const s = probe(1) > probe(-1) ? 1 : -1
  const width = long ? y1 - y0 : x1 - x0
  // Local axes: u along the runway, v toward the terminal.
  const angle = long ? 0 : Math.PI / 2
  const len = long ? x1 - x0 : y1 - y0
  const side: P2 = long ? [0, s] : [s, 0]
  const at = (u: number, v: number): P2 => (long ? [mid[0] + u, mid[1] + v * s] : [mid[0] + v * s, mid[1] + u])
  const z = p.z
  const rv = -width / 2 + 2.6
  const put = (u: number, v: number, a = 0, seed = 0.5) => {
    const [x, y] = at(u, v)
    return k.at(x, y, z + 0.02, angle + a, seed)
  }
  level.plates.add([quad(...mid, angle, len - 1.4, width - 1)], z + 0.04, GRASS, 0.04, 0)
  // Silos and the like were here first: the runway keeps to the longest piece without one.
  const stops = level.spots
    .filter((q) => q.kind === 'landmark' && !q.bracket && Math.abs(q.z - z) < 1.5)
    .map((q) => {
      const [dx, dy] = [q.x - mid[0], q.y - mid[1]]
      return { u: long ? dx : dy, v: (long ? dy : dx) * s, r: q.r }
    })
    .filter((q) => Math.abs(q.v - rv) < q.r + 2.1 && Math.abs(q.u) < len / 2)
    .sort((a, b) => a.u - b.u)
  const cuts = [-len / 2, ...stops.flatMap((q) => [q.u - q.r, q.u + q.r]), len / 2]
  let [ra, rb] = [cuts[0]!, cuts[1]!]
  for (let i = 0; i < cuts.length; i += 2) {
    if (cuts[i + 1]! - cuts[i]! > rb - ra) {
      ;[ra, rb] = [cuts[i]!, cuts[i + 1]!]
    }
  }
  const [rc, rl] = [(ra + rb) / 2, rb - ra]
  put(rc, rv).put('box', 0, 0, 0.02, rl - 3, 3.4, 0.015, '#454850', [0, 0, 0.9, 0])
  const tv = rv + 3.1
  put(0, tv).put('box', 0, 0, 0.02, len - 14, 1.2, 0.015, '#50535b', [0, 0, 0.9, 0])
  for (const u of [-0.42, -0.2, 0.2, 0.42]) {
    put(u * (len - 16), (rv + tv) / 2).put('box', 0, 0, 0.02, 1.2, 1.8, 0.014, '#50535b', [0, 0, 0.9, 0])
  }
  const white = [0.05, 0, 0.7, 0]
  for (let u = ra + 9; u < rb - 9; u += 2.4) {
    put(u, rv).put('box', 0, 0, 0.036, 1.3, 0.1, 0.006, '#eeeadc', white)
  }
  for (const e of [-1, 1]) {
    for (let i = -4; i <= 4; i++) {
      if (i !== 0) {
        put(rc + e * (rl / 2 - 3.3), rv + i * 0.34).put('box', 0, 0, 0.036, 1.8, 0.16, 0.006, '#eeeadc', white)
      }
    }
  }
  for (let u = ra + 1.8; u < rb - 1.6; u += 1.5) {
    for (const v of [-1.85, 1.85]) {
      const end = Math.abs(u - rc) > rl / 2 - 4
      put(u, rv + v).put('ball', 0, 0, 0.05, 0.11, 0.11, 0.11, end ? '#ff4433' : '#ffe9b8', lamp(8, 0.15))
      put(u, rv + v).put('pool', 0, 0, 0.05, 1, 1, 1, end ? '#ff4433' : '#ffc070', [0.5, 0, 0, 0])
    }
  }
  for (let u = -len / 2 + 8; u < len / 2 - 8; u += 1.5) {
    put(u, tv + 0.68).put('ball', 0, 0, 0.05, 0.08, 0.08, 0.08, '#4a7bff', lamp(9, 0.2))
  }
  const [gx, gy] = at(0, rv)
  for (let u = -len / 2; u < len / 2; u += 6) {
    level.glows.push({ x: long ? gx + u : gx, y: long ? gy : gy + u, z, a: 1.1 })
  }
  // Terminal, tower and hangars against the wall.
  const wv = width / 2 - 1.15
  const face = s > 0 ? 0 : Math.PI
  const big = put(0, wv, face)
  big.put('house', 0, 0, 0, 15, 1.4, 1, '#dfe3e2', [1, 1, 0.42, 1.1])
  big.put('tube', 0, 0.02, 0.72, 15.4, 1.6, 0.4, '#f3f1ea')
  for (let i = -5; i <= 5; i++) {
    big.put('box', i * 1.35, -0.72, 0.95, 0.07, 0.12, 0.4, '#c8553d')
  }
  big.put('box', 0, -0.76, 1.16, 6.6, 0.07, 0.42, '#1f2c44')
  const [bx, by] = at(0, wv)
  m.spot('landmark', bx, by, z, 3, 1.4, 'Zero-Zero International (G54)')
  const tw = put(10.4, wv, face)
  tw.put('cyl', 0, 0, 0, 0.7, 0.7, 3.4, '#e6e2d6')
  tw.put('drum', 0, 0, 3.4, 1.5, 1.5, 0.6, '#cfd8da', [-1, 0.6, 0.3, 1.2])
  tw.put('tube', 0, 0, 4, 1.7, 1.7, 0.14, '#c8553d')
  tw.put('cyl', 0, 0, 4.1, 0.05, 0.05, 1, '#c9ccd1')
  tw.put('ball', 0, 0, 5.1, 0.16, 0.16, 0.16, '#ff3b30', lamp(9, 0.3))
  const [cx, cy] = at(10.4, wv)
  m.spot('landmark', cx, cy, z, 0.9, 4.4, 'Control Tower: "climb mill to 60 mm"')
  for (const u of [-13, -17, -21, 15.5, 19.5, 23.5]) {
    if (Math.abs(u) > len / 2 - 4) {
      continue
    }
    const hg = put(u, wv, face)
    hg.put('house', 0, 0, 0, 3.2, 1.7, 0.7, '#b8bec0', [2, 0.9, 0.7, 0.4])
    hg.put('tube', 0, 0, 0.7, 3.2, 1.7, 0.001, '#b8bec0')
    hg.put('dome', 0, 0, 0.7, 3.3, 1.75, 1.4, rng.pick(['#9fb1b8', '#b1a58d', '#8fa29a']), METAL)
    hg.put('box', 0, -0.86, 0, 2.2, 0.04, 0.7, '#ffcf85', lamp(0.9))
  }
  for (let u = -len / 2 + 3; u < len / 2 - 3; u += 1.1) {
    if (Math.abs(u) > 26 && rng.chance(0.75)) {
      const [x, y] = at(u, wv + rng.range(-0.6, 0.5))
      if (Math.abs(f.heightAt(x, y) - z) < 0.05) {
        m.nursery.tree(x, y, z + 0.02, rng.range(0.5, 1.1), rng.chance(0.4))
      }
    }
  }
  // What stands there is taken, and a walk runs along the front of it.
  for (const [u = 0, w = 0] of [
    [0, 15.6],
    [10.4, 1.8],
    ...[-13, -17, -21, 15.5, 19.5, 23.5].filter((u) => Math.abs(u) <= len / 2 - 4).map((u) => [u, 3.4]),
  ]) {
    airTake(m, at(u, wv), long, w)
  }
  const walk = Array.from({ length: Math.ceil(len - 8) + 1 }, (_, i): Pt => {
    const [x, y] = at(-len / 2 + 4 + (i * (len - 8)) / Math.ceil(len - 8), wv - 1.15)
    return [x, y, z + 0.06]
  })
  const rail = m.map.rail(m.map.walkNode(...walk[0]!), m.map.walkNode(...walk[walk.length - 1]!), walk, 'path', 0.6)
  put(0, wv - 1.15).put('box', 0, 0, 0.02, len - 7.6, 0.62, 0.016, '#a9a69d')
  level.runway = { a: at(ra + 3, rv), b: at(rb - 3, rv), z: z + 0.056, side }
  return { rail, terminal: { door: at(0, wv - 0.86), poly: airQuad(at(0, wv), long, 15.4, 1.7), z: z + 0.02 } }
}
