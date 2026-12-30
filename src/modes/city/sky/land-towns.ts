import { TOUCH } from '../../../core/phone'
import { must } from '../../../core/must'
import type { Vector2 } from 'three'
import { NEAR, PROBE_SIZE } from './land-bake'

/** How many pixels the town map has across, and how many places one pixel of the small look at the land stands for. */
export const TOWN_SIZE = TOUCH ? 1024 : 2048
const N = PROBE_SIZE
const CELL = NEAR.span / N
const K = TOWN_SIZE / NEAR.span

const rng = (seed: number) => {
  let a = (seed * 2654435761) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type Spot = { x: number; y: number; big: boolean; angle: number; sea: number }
type Pt = [number, number]

/** A min-heap of [cost, node]: for the roads. */
class Heap {
  private readonly a: Array<[number, number]> = []
  get size() {
    return this.a.length
  }
  push(c: number, n: number) {
    const a = this.a
    a.push([c, n])
    let i = a.length - 1
    while (i > 0) {
      const p = (i - 1) >> 1
      if (a[p]![0] <= a[i]![0]) {
        break
      }
      ;[a[p], a[i]] = [a[i]!, a[p]!]
      i = p
    }
  }
  pop() {
    const a = this.a,
      top = must(a[0], 'top'),
      last = must(a.pop())
    if (a.length !== 0) {
      a[0] = last
      let i = 0
      for (;;) {
        const l = 2 * i + 1,
          r = l + 1
        let m = i
        if (l < a.length && a[l]![0] < a[m]![0]) {
          m = l
        }
        if (r < a.length && a[r]![0] < a[m]![0]) {
          m = r
        }
        if (m === i) {
          break
        }
        ;[a[m], a[i]] = [a[i]!, a[m]!]
        i = m
      }
    }
    return top
  }
}

/**
 * The villages and small towns of the near map, drawn as roofs and roads (red) and lamps (green) into one picture, 2048 across, rows from the south.
 * `probe` is the near map as height, slope x, slope y and water for each of N squared places; places are chosen on flat low ground close to the coast, nearest the part first.
 */
export const drawTowns = (
  probe: Float32Array,
  c: Vector2,
  seed: number,
): { data: Uint8Array; count: number; spots: Array<Spot> } => {
  const rnd = rng(seed + 11)
  const H = (i: number, j: number) =>
    probe[(Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))) * 4]!
  const S = (i: number, j: number) => {
    const o = (Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))) * 4
    return Math.hypot(probe[o + 1]!, probe[o + 2]!)
  }
  const Aw = (i: number, j: number) => probe[(j * N + i) * 4 + 3]!
  const toI = (x: number) => (x - c.x) / CELL + N / 2 - 0.5
  const toJ = (y: number) => (y - c.y) / CELL + N / 2 - 0.5
  const toX = (i: number) => c.x + (i + 0.5 - N / 2) * CELL
  const toY = (j: number) => c.y + (j + 0.5 - N / 2) * CELL
  /** The height at a place of the map, as the small look gives it. */
  const hAt = (x: number, y: number) => {
    const fi = toI(x),
      fj = toJ(y),
      i = Math.floor(fi),
      j = Math.floor(fj),
      a = fi - i,
      b = fj - j
    return (H(i, j) * (1 - a) + H(i + 1, j) * a) * (1 - b) + (H(i, j + 1) * (1 - a) + H(i + 1, j + 1) * a) * b
  }
  const sAt = (x: number, y: number) => S(Math.round(toI(x)), Math.round(toJ(y)))

  // How far each place of land is from the sea, in cells, up to a few.
  const sea = new Uint8Array(N * N).fill(20)
  let front: Array<number> = []
  for (let k = 0; k < N * N; k++) {
    if (probe[k * 4]! < 0.3) {
      sea[k] = 0
      front.push(k)
    }
  }
  for (let d = 1; d < 12 && front.length !== 0; d++) {
    const next: Array<number> = []
    for (const k of front) {
      const i = k % N,
        j = (k / N) | 0
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const a = i + di,
          b = j + dj
        if (a < 0 || b < 0 || a >= N || b >= N) {
          continue
        }
        const q = b * N + a
        if (sea[q]! > d) {
          sea[q] = d
          next.push(q)
        }
      }
    }
    front = next
  }
  const flat = (i: number, j: number) => H(i, j) > 0.5 && S(i, j) < 0.12
  // The best places: flat, low, near the coast, with room for a grid; nearer the part is better.
  const cand: Array<{ i: number; j: number; score: number }> = []
  for (let j = 3; j < N - 3; j++) {
    for (let i = 3; i < N - 3; i++) {
      const k = j * N + i,
        h = probe[k * 4]!
      if (h < 0.9 || h > 24 || S(i, j) > 0.11 || Aw(i, j) > 0.55 || sea[k]! < 1 || sea[k]! > 5) {
        continue
      }
      let n = 0
      for (let b = -2; b <= 2; b++) {
        for (let a = -2; a <= 2; a++) {
          if (flat(i + a, j + b)) {
            n++
          }
        }
      }
      if (n < 13) {
        continue
      }
      const r = Math.hypot(toX(i) - c.x, toY(j) - c.y)
      cand.push({ i, j, score: n / 25 + 0.6 * Math.exp(-r / 2600) + 0.35 * rnd() })
    }
  }
  cand.sort((a, b) => b.score - a.score)
  const spots: Array<Spot> = []
  const seaAngle = (i: number, j: number) => {
    // Which way the sea lies: the grid is turned to the coast.
    let vx = 0,
      vy = 0
    for (let b = -7; b <= 7; b++) {
      for (let a = -7; a <= 7; a++) {
        if (H(i + a, j + b) < 0.3) {
          vx += a
          vy += b
        }
      }
    }
    return Math.atan2(vy, vx)
  }
  for (const q of cand) {
    if (spots.length >= 24) {
      break
    }
    const x = toX(q.i),
      y = toY(q.j),
      bigs = spots.filter((s) => s.big).length
    const big = bigs < 2 && spots.length < 6 && spots.every((s) => !s.big || Math.hypot(s.x - x, s.y - y) > 1400)
    if (spots.some((s) => Math.hypot(s.x - x, s.y - y) < (big || s.big ? 700 : 360))) {
      continue
    }
    const angle = seaAngle(q.i, q.j)
    spots.push({ x, y, big, angle, sea: angle })
  }
  // Hamlets on the rugged coasts too, wherever there is a little flat ground at the water: every large island has lights.
  const rough: Array<{ i: number; j: number; score: number }> = []
  for (let j = 3; j < N - 3; j++) {
    for (let i = 3; i < N - 3; i++) {
      const k = j * N + i,
        h = probe[k * 4]!
      if (h < 0.9 || h > 40 || S(i, j) > 0.22 || Aw(i, j) > 0.8 || sea[k]! < 1 || sea[k]! > 4) {
        continue
      }
      let n = 0
      for (let b = -2; b <= 2; b++) {
        for (let a = -2; a <= 2; a++) {
          if (H(i + a, j + b) > 0.5 && S(i + a, j + b) < 0.2) {
            n++
          }
        }
      }
      if (n < 9) {
        continue
      }
      rough.push({ i, j, score: n / 25 + 0.5 * Math.exp(-Math.hypot(toX(i) - c.x, toY(j) - c.y) / 3000) + 0.4 * rnd() })
    }
  }
  rough.sort((a, b) => b.score - a.score)
  let more = 0
  for (const q of rough) {
    if (more >= 14) {
      break
    }
    const x = toX(q.i),
      y = toY(q.j)
    if (spots.some((s) => Math.hypot(s.x - x, s.y - y) < 420)) {
      continue
    }
    const angle = seaAngle(q.i, q.j)
    spots.push({ x, y, big: false, angle, sea: angle })
    more++
  }

  const mk = () => {
    const cv = document.createElement('canvas')
    cv.width = cv.height = TOWN_SIZE
    const g = must(cv.getContext('2d', { willReadFrequently: true }))
    g.fillStyle = '#000'
    g.fillRect(0, 0, TOWN_SIZE, TOWN_SIZE)
    g.setTransform(K, 0, 0, -K, TOWN_SIZE / 2 - c.x * K, TOWN_SIZE / 2 + c.y * K)
    return g
  }
  const day = mk(),
    lit = mk()
  const gray = (v: number) => `rgb(${v},${v},${v})`
  const lamp = (x: number, y: number, v = 0.85) => {
    lit.fillStyle = gray(Math.round(255 * Math.min(1, v)))
    lit.fillRect(x - 1.5, y - 1.5, 3, 3)
  }

  // The roads first, then the roofs on top of them.
  const stroke = (g: CanvasRenderingContext2D, pts: Array<Pt>, w: number, v: number) => {
    g.strokeStyle = gray(v)
    g.lineWidth = w
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.beginPath()
    pts.forEach(([x, y], i) => (i !== 0 ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.stroke()
  }
  // Roads between the places: the cheapest way over flat land, kept off the steep.
  const roadBetween = (a: Spot, b: Spot): Array<Pt> | null => {
    const ia = Math.round(toI(a.x)),
      ja = Math.round(toJ(a.y)),
      ib = Math.round(toI(b.x)),
      jb = Math.round(toJ(b.y))
    const lo = [Math.max(0, Math.min(ia, ib) - 24), Math.max(0, Math.min(ja, jb) - 24)],
      hi = [Math.min(N - 1, Math.max(ia, ib) + 24), Math.min(N - 1, Math.max(ja, jb) + 24)]
    const cost = new Float32Array(N * N).fill(1e9),
      from = new Int32Array(N * N).fill(-1),
      heap = new Heap()
    cost[ja * N + ia] = 0
    heap.push(0, ja * N + ia)
    while (heap.size !== 0) {
      const [cs, k] = heap.pop()
      if (cs > cost[k]!) {
        continue
      }
      if (k === jb * N + ib) {
        break
      }
      const i = k % N,
        j = (k / N) | 0
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (di === 0 && dj === 0) {
            continue
          }
          const x = i + di,
            y = j + dj
          if (x < lo[0]! || y < lo[1]! || x > hi[0]! || y > hi[1]!) {
            continue
          }
          const q = y * N + x,
            h = probe[q * 4]!,
            s = Math.hypot(probe[q * 4 + 1]!, probe[q * 4 + 2]!)
          if (h < 0.7 || s > 0.5) {
            continue
          }
          const step =
            (1 + 40 * s * s + (probe[q * 4 + 3]! > 0.7 ? 3 : 0) + (h > 50 ? 2 : 0) + (sea[q]! > 6 ? 0.6 : 0)) *
            (di !== 0 && dj !== 0 ? 1.414 : 1)
          if (cs + step < cost[q]!) {
            cost[q] = cs + step
            from[q] = k
            heap.push(cs + step, q)
          }
        }
      }
    }
    if (from[jb * N + ib]! < 0) {
      return null
    }
    let pts: Array<Pt> = []
    for (let k = jb * N + ib; k >= 0; k = from[k]!) {
      pts.push([toX(k % N), toY((k / N) | 0)])
    }
    pts.reverse()
    pts = [[a.x, a.y], ...pts, [b.x, b.y]]
    for (let r = 0; r < 3; r++) {
      const o: Array<Pt> = [pts[0]!]
      for (let i = 0; i < pts.length - 1; i++) {
        const [p, q] = [pts[i]!, pts[i + 1]!]
        o.push(
          [p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25],
          [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75],
        )
      }
      o.push(pts[pts.length - 1]!)
      pts = o
    }
    return pts
  }
  // Prim: each place is linked to the nearest of those already linked.
  const linked: Array<Spot> = spots.slice(0, 1)
  const pending = spots.slice(1)
  const roads: Array<Array<Pt>> = []
  while (pending.length !== 0) {
    let best = [0, 0, 1e12]
    pending.forEach((p, i) =>
      linked.forEach((l, j) => {
        const d = Math.hypot(p.x - l.x, p.y - l.y)
        if (d < best[2]!) {
          best = [i, j, d]
        }
      }),
    )
    const [pi = 0, li = 0, d = 0] = best,
      p = pending.splice(pi, 1)[0]!
    linked.push(p)
    if (d > 3200) {
      continue
    }
    const r = roadBetween(linked[li]!, p)
    if (r) {
      roads.push(r)
    }
  }
  for (const r of roads) {
    stroke(day, r, 2.6, 150)
    // Lamps along the road, every so often.
    let acc = 0
    for (let i = 1; i < r.length; i++) {
      const [x0, y0] = r[i - 1]!,
        [x1, y1] = r[i]!,
        d = Math.hypot(x1 - x0, y1 - y0)
      acc += d
      if (acc > 10 + 5 * rnd()) {
        acc = 0
        if (rnd() < 0.85 && hAt(x1, y1) > 0.6) {
          lamp(x1, y1, 0.55 + 0.3 * rnd())
        }
      }
    }
  }

  for (const s of spots) {
    const L = s.big ? 100 + 45 * rnd() : 34 + 26 * rnd(),
      sp = 16,
      th = s.angle + Math.PI / 2
    const cs = Math.cos(th),
      sn = Math.sin(th)
    const rot = (u: number, v: number): Pt => [s.x + u * cs - v * sn, s.y + u * sn + v * cs]
    const ok = (x: number, y: number) => {
      const h = hAt(x, y)
      return h > 0.8 && h < 45 && sAt(x, y) < 0.22
    }
    const n = Math.ceil(L / sp),
      wide = 1.5,
      deep = 0.75
    const block = (bi: number, bj: number) => {
      const u = bi * sp,
        v = bj * sp,
        e = (u / (L * wide)) ** 2 + (v / (L * deep)) ** 2
      return (e < 1 + 0.35 * (rnd() - 0.5) && ok(...rot(u, v))) || (bi === 0 && bj === 0 && hAt(s.x, s.y) > 0.6)
    }
    const keep = new Map<string, boolean>()
    for (let bj = -n; bj <= n; bj++) {
      for (let bi = -Math.ceil(n * wide); bi <= Math.ceil(n * wide); bi++) {
        keep.set(`${bi},${bj}`, block(bi, bj))
      }
    }
    const has = (bi: number, bj: number) => keep.get(`${bi},${bj}`) === true
    // Streets between blocks that are there.
    for (const [k] of keep) {
      const [bi = 0, bj = 0] = k.split(',').map(Number)
      if (!has(bi, bj)) {
        continue
      }
      if (has(bi + 1, bj)) {
        stroke(day, [rot((bi + 0.5) * sp, (bj - 0.5) * sp), rot((bi + 0.5) * sp, (bj + 0.5) * sp)], 2.4, 150)
      }
      if (has(bi, bj + 1)) {
        stroke(day, [rot((bi - 0.5) * sp, (bj + 0.5) * sp), rot((bi + 0.5) * sp, (bj + 0.5) * sp)], 2.4, 150)
      }
    }
    for (const [k] of keep) {
      const [bi = 0, bj = 0] = k.split(',').map(Number)
      if (!has(bi, bj)) {
        continue
      }
      // Two houses side by side in a block, now and then one missing; the grid is turned with the coast.
      for (let a = 0; a < 2; a++) {
        if (rnd() < 0.38) {
          continue
        }
        const [x, y] = rot(bi * sp + (a - 0.5) * 8.6 + (rnd() - 0.5) * 1.2, bj * sp + (rnd() - 0.5) * 5),
          w = 3.8 + 1.2 * rnd(),
          d = 3.2 + 1.0 * rnd()
        day.save()
        day.translate(x, y)
        day.rotate(th)
        day.fillStyle = gray(255)
        day.fillRect(-w / 2, -d / 2, w, d)
        day.restore()
        if (rnd() < 0.22) {
          lit.save()
          lit.translate(x, y)
          lit.rotate(th)
          lit.fillStyle = gray(Math.round(120 + 100 * rnd()))
          lit.fillRect(-1, -1, 2, 2)
          lit.restore()
        }
      }
      // A lamp at the corner of the block.
      if (has(bi + 1, bj) || has(bi, bj + 1)) {
        const [x, y] = rot((bi + 0.5) * sp, (bj + 0.5) * sp)
        if (rnd() < 0.6) {
          lamp(x, y, 0.8)
        }
      }
    }
    // A pier into the sea, straight out from the middle.
    const out = s.sea
    let x = s.x,
      y = s.y
    for (let i = 0; i < 40 && hAt(x, y) > 0.3; i++) {
      x += Math.cos(out) * 8
      y += Math.sin(out) * 8
    }
    const len = 14 + 10 * rnd(),
      x2 = x + Math.cos(out) * len,
      y2 = y + Math.sin(out) * len
    stroke(
      day,
      [
        [x - Math.cos(out) * 6, y - Math.sin(out) * 6],
        [x2, y2],
      ],
      2,
      255,
    )
    lamp(x2, y2, 0.9)
  }

  // Both pictures to one, one row after the other from the south.
  const a = day.getImageData(0, 0, TOWN_SIZE, TOWN_SIZE).data,
    b = lit.getImageData(0, 0, TOWN_SIZE, TOWN_SIZE).data
  const data = new Uint8Array(TOWN_SIZE * TOWN_SIZE * 2)
  for (let j = 0; j < TOWN_SIZE; j++) {
    const from = (TOWN_SIZE - 1 - j) * TOWN_SIZE * 4
    for (let i = 0; i < TOWN_SIZE; i++) {
      data[(j * TOWN_SIZE + i) * 2] = a[from + i * 4]!
      data[(j * TOWN_SIZE + i) * 2 + 1] = b[from + i * 4]!
    }
  }
  return { data, count: spots.length, spots }
}
