// The part's outside as a graph of points, and the closed loop found through it that a course is built on.
import { must } from '../../core/must'
import type { Vector3 } from 'three'
import type { Part } from '../../core/part'
import { raycast } from '../../core/surface'
import type { Field } from './field'
import { ease, frames, mod, resample, slerp, smooth, smooth1, V } from './path'

export type Pause = () => Promise<void>

/** Half the width of the road on the part. */
export const HALF = 3.5
/** The road is planned on this level of the rolled field, for a ball of this radius. */
const LEVEL = 2.2
export const BALL = 5
export const DS = 1.5

export interface Graph {
  n: number
  pos: Array<Vector3>
  nor: Array<Vector3>
  rough: Float32Array
  start: Int32Array
  to: Int32Array
  cost: Float32Array
  usable: Uint8Array
  /** Bridges from one loose body to another. */
  links: Map<number, Array<{ to: number; cost: number }>>
  bodies: number
}

/** The part's outside as a graph of points floating just above it. */
export const makeGraph = async (road: Field, solid: Field, pause: Pause): Promise<Graph> => {
  const { nx, ny, h, o, v } = road
  const idOf = new Int32Array(v.length).fill(-1)
  const cells: Array<number> = []
  for (let p = 0; p < v.length; p++) {
    if (v[p]! >= LEVEL && v[p]! < LEVEL + h) {
      idOf[p] = cells.length
      cells.push(p)
    }
  }
  const n = cells.length
  const pos = cells.map((p) =>
    V(o.x + ((p % nx) + 0.5) * h, o.y + ((((p / nx) | 0) % ny) + 0.5) * h, o.z + (((p / (nx * ny)) | 0) + 0.5) * h),
  )
  const nor = pos.map((p) => road.gradient(p, V(), 2))
  await pause()
  const steps: Array<[number, number, number]> = []
  for (let k = -1; k <= 1; k++) {
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        if (i !== 0 || j !== 0 || k !== 0) {
          steps.push([i, j, k])
        }
      }
    }
  }
  const stride = steps.map(([i, j, k]) => i + nx * (j + ny * k))
  const dirs = steps.map(([i, j, k]) => V(i, j, k).normalize())
  const len = steps.map(([i, j, k]) => Math.hypot(i, j, k) * h)
  const start = new Int32Array(n + 1)
  const to: Array<number> = []
  const cost: Array<number> = []
  const rough = new Float32Array(n)
  const s = V()
  const a = V()
  const ga = V()
  for (let i = 0; i < n; i++) {
    if (i % 2000 === 1999) {
      await pause()
    }
    start[i] = to.length
    let worst = 0
    // Filled-in places cost more than real ground.
    const gap = Math.max(0, solid.read(pos[i]!) - LEVEL - 1)
    // How far the ground tips over to each of eight sides, shared by opposite directions.
    const tips = new Map<number, number>()
    for (let e = 0; e < 26; e++) {
      const q = cells[i]! + stride[e]!
      const j = q >= 0 && q < idOf.length ? idOf[q]! : -1
      if (j < 0) {
        continue
      }
      const pair = Math.min(e, 25 - e)
      let bad = tips.get(pair)
      if (bad === undefined) {
        s.crossVectors(dirs[e]!, nor[i]!)
        if (s.lengthSq() < 0.05) {
          bad = 9
        } else {
          s.normalize()
          bad = 0
          for (const side of [-HALF, HALF]) {
            a.copy(pos[i]!).addScaledVector(s, side)
            road.gradient(a, ga, 2)
            bad = Math.max(bad, 1 - ga.dot(nor[i]!) + Math.abs(road.read(a) - LEVEL) / HALF)
          }
        }
        tips.set(pair, bad)
      }
      if (bad >= 9) {
        continue
      }
      worst = Math.max(worst, bad)
      to.push(j)
      cost.push(len[e]! * (1 + 4 * bad + 0.25 * gap + 1.2 * (1 - nor[i]!.dot(nor[j]!))))
    }
    rough[i] = worst
  }
  start[n] = to.length
  await pause()
  // Connected pieces: the biggest, and any others worth a visit.
  const piece = new Int32Array(n).fill(-1)
  const sizes = new Map<number, number>()
  for (let i = 0; i < n; i++) {
    if (piece[i]! >= 0) {
      continue
    }
    const stack = [i]
    piece[i] = i
    let size = 0
    while (stack.length !== 0) {
      const p = must(stack.pop())
      size++
      for (let e = start[p]!; e < start[p + 1]!; e++) {
        if (piece[to[e]!]! < 0) {
          piece[to[e]!] = i
          stack.push(to[e]!)
        }
      }
    }
    sizes.set(i, size)
  }
  const most = Math.max(0, ...sizes.values())
  const kept = [...sizes]
    .filter(([, size]) => size > most * 0.08 && size > 250)
    .sort((x, y) => y[1] - x[1])
    .slice(0, 6)
    .map(([id]) => id)
  const links: Graph['links'] = new Map()
  const usable = Uint8Array.from(piece, (p) => (kept.includes(p) ? 1 : 0))
  const members = kept.map((id) => {
    const all: Array<number> = []
    for (let i = 0; i < n; i++) {
      if (piece[i] === id && nor[i]!.z > 0.6 && rough[i]! < 0.8) {
        all.push(i)
      }
    }
    return all.filter((_, k) => k % Math.max(1, Math.ceil(all.length / 260)) === 0)
  })
  // Each further body gets two bridges to what is already joined, well apart.
  const joined = [0]
  while (joined.length < kept.length) {
    let best: { x: number; y: number; d: number; k: number } | null = null
    for (let k = 1; k < kept.length; k++) {
      if (joined.includes(k)) {
        continue
      }
      for (const j of joined) {
        for (const x of members[j]!) {
          for (const y of members[k]!) {
            const d = pos[x]!.distanceTo(pos[y]!) + Math.abs(pos[x]!.z - pos[y]!.z) * 1.5
            if (!best || d < best.d) {
              best = { x, y, d, k }
            }
          }
        }
      }
    }
    if (!best) {
      break
    }
    const pairs = [best]
    let second: typeof best | null = null
    for (const j of joined) {
      for (const x of members[j]!) {
        for (const y of members[best.k]!) {
          if (pos[x]!.distanceTo(pos[best.x]!) < 16 || pos[y]!.distanceTo(pos[best.y]!) < 16) {
            continue
          }
          const d = pos[x]!.distanceTo(pos[y]!) + Math.abs(pos[x]!.z - pos[y]!.z) * 1.5
          if (!second || d < second.d) {
            second = { x, y, d, k: best.k }
          }
        }
      }
    }
    if (second) {
      pairs.push(second)
    }
    for (const { x, y } of pairs) {
      const c = pos[x]!.distanceTo(pos[y]!) * 1.6 + 10
      links.set(x, [...(links.get(x) ?? []), { to: y, cost: c }])
      links.set(y, [...(links.get(y) ?? []), { to: x, cost: c }])
    }
    joined.push(best.k)
    await pause()
  }
  return {
    n,
    pos,
    nor,
    rough,
    start,
    to: Int32Array.from(to),
    cost: Float32Array.from(cost),
    usable,
    links,
    bodies: joined.length,
  }
}

/** The cheapest way from one node to another. */
const route = (g: Graph, from: number, goal: number, extra: Float32Array) => {
  const dist = new Float64Array(g.n).fill(Infinity)
  const prev = new Int32Array(g.n).fill(-1)
  const keys: Array<number> = []
  const vals: Array<number> = []
  const push = (key: number, val: number) => {
    let i = keys.length
    keys.push(key)
    vals.push(val)
    while (i > 0) {
      const p = (i - 1) >> 1
      if (keys[p]! <= key) {
        break
      }
      keys[i] = keys[p]!
      vals[i] = vals[p]!
      i = p
    }
    keys[i] = key
    vals[i] = val
  }
  const pop = () => {
    const top = vals[0]!
    const key = must(keys.pop())
    const val = must(vals.pop())
    const n = keys.length
    if (n !== 0) {
      let i = 0
      for (;;) {
        let c = 2 * i + 1
        if (c >= n) {
          break
        }
        if (c + 1 < n && keys[c + 1]! < keys[c]!) {
          c++
        }
        if (keys[c]! >= key) {
          break
        }
        keys[i] = keys[c]!
        vals[i] = vals[c]!
        i = c
      }
      keys[i] = key
      vals[i] = val
    }
    return top
  }
  const relaxTo = (p: number, q: number, next: number) => {
    if (next < dist[q]!) {
      dist[q] = next
      prev[q] = p
      push(next, q)
    }
  }
  dist[from] = 0
  push(0, from)
  while (keys.length !== 0) {
    const d = keys[0]!
    const p = pop()
    if (d > dist[p]!) {
      continue
    }
    if (p === goal) {
      break
    }
    for (let e = g.start[p]!; e < g.start[p + 1]!; e++) {
      relaxTo(p, g.to[e]!, d + g.cost[e]! * (1 + extra[g.to[e]!]!))
    }
    for (const l of g.links.get(p) ?? []) {
      relaxTo(p, l.to, d + l.cost)
    }
  }
  const path: Array<number> = []
  for (let p = goal; p >= 0; p = prev[p]!) {
    path.push(p)
  }
  return path.reverse()
}

interface Dot {
  p: Vector3
  /** On a bridge: nothing pulls it down to the ground. */
  free: boolean
}
const even = (dots: Array<Dot>): Array<Dot> =>
  resample(
    dots.map((d) => d.p),
    true,
    DS,
  ).map(({ i, j, f }) => ({ p: dots[i]!.p.clone().lerp(dots[j]!.p, f), free: f < 0.5 ? dots[i]!.free : dots[j]!.free }))

/** Pulls a loop straight like a rubber band while keeping it on the ground. */
const relax = async (road: Field, dots: Array<Dot>, rounds: number, pause: Pause) => {
  let list = dots
  const g = V()
  for (let t = 0; t < rounds; t++) {
    const n = list.length
    list = list.map((d, i) => {
      const next = d.p.clone().multiplyScalar(0.4)
      next.addScaledVector(list[mod(i - 1, n)]!.p, 0.2).addScaledVector(list[mod(i + 1, n)]!.p, 0.2)
      next.addScaledVector(list[mod(i - 2, n)]!.p, 0.1).addScaledVector(list[mod(i + 2, n)]!.p, 0.1)
      if (!d.free) {
        for (let k = 0; k < 2; k++) {
          next.addScaledVector(road.gradient(next, g, 1.5), LEVEL - road.read(next))
        }
      }
      return { p: next, free: d.free }
    })
    if (t % 10 === 9) {
      list = even(list)
      await pause()
    }
  }
  return even(list)
}

/** A loop over the part through places spread all over it. */
export const loopOver = async (g: Graph, road: Field, stops: number, random: () => number, pause: Pause) => {
  const calm: Array<number> = []
  for (let i = 0; i < g.n; i++) {
    if ((g.usable[i] ?? 0) !== 0 && g.rough[i]! < 0.5) {
      calm.push(i)
    }
  }
  if (calm.length < 30) {
    for (let i = 0; i < g.n; i++) {
      if ((g.usable[i] ?? 0) !== 0) {
        calm.push(i)
      }
    }
  }
  if (calm.length < 30) {
    return null
  }
  const few = calm.filter(() => random() < 2600 / calm.length)
  const far = (a: number, b: number) => g.pos[a]!.distanceTo(g.pos[b]!) + 26 * (1 - g.nor[a]!.dot(g.nor[b]!))
  const top = few.reduce(
    (b, i) => (g.nor[i]!.z * 40 + g.pos[i]!.z > g.nor[b]!.z * 40 + g.pos[b]!.z ? i : b),
    few[Math.floor(random() * few.length)]!,
  )
  const picked = [top]
  const least = few.map((i) => far(i, top))
  while (picked.length < stops) {
    // One of the furthest, not always the very furthest, so every course is another one.
    let best = -1
    let score = 0
    for (let k = 0; k < few.length; k++) {
      const x = least[k]! * (0.72 + 0.28 * random()) * (1 - 0.35 * g.rough[few[k]!]!)
      if (x > score) {
        score = x
        best = k
      }
    }
    if (best < 0 || least[best]! < 20) {
      break
    }
    picked.push(few[best]!)
    for (let k = 0; k < few.length; k++) {
      least[k] = Math.min(least[k]!, far(few[k]!, few[best]!))
    }
  }
  if (picked.length < 3) {
    return null
  }
  // The shortest order: nearest first, then untangle.
  const order = [picked[0]!]
  const rest = picked.slice(1)
  while (rest.length !== 0) {
    const last = order[order.length - 1]!
    rest.sort((a, b) => far(last, a) - far(last, b))
    order.push(must(rest.shift(), 'next stop'))
  }
  const m = order.length
  for (let round = 0; round < 12; round++) {
    for (let i = 0; i < m - 1; i++) {
      for (let j = i + 2; j < m; j++) {
        const [a, b, c, d] = [order[i]!, order[i + 1]!, order[j]!, order[(j + 1) % m]!]
        if (a !== d && far(a, c) + far(b, d) < far(a, b) + far(c, d) - 1e-6) {
          order.splice(i + 1, j - i, ...order.slice(i + 1, j + 1).reverse())
        }
      }
    }
  }
  const extra = new Float32Array(g.n)
  const dots: Array<Dot> = []
  for (let k = 0; k < m; k++) {
    const path = route(g, order[k]!, order[(k + 1) % m]!, extra)
    await pause()
    if (path[0] !== order[k]) {
      return null
    }
    for (let i = 0; i + 1 < path.length; i++) {
      dots.push({ p: g.pos[path[i]!]!.clone(), free: false })
      const [a, b] = [g.pos[path[i]!]!, g.pos[path[i + 1]!]!]
      const gap = a.distanceTo(b)
      if (gap > 8) {
        for (let q = 1; q < gap / 1.5; q++) {
          dots.push({ p: a.clone().lerp(b, (q * 1.5) / gap), free: true })
        }
      }
    }
    // Later legs keep clear of this one.
    const tail = g.pos[path[path.length - 1]!]!
    const marks = path.filter((_, i) => i % 3 === 0)
    const reach = 2.9 * HALF
    for (let i = 0; i < g.n; i++) {
      if ((g.usable[i] ?? 0) === 0 || extra[i]! > 20) {
        continue
      }
      const p = g.pos[i]!
      for (const q of marks) {
        if (g.pos[q]!.distanceToSquared(p) > reach * reach || g.nor[q]!.dot(g.nor[i]!) < -0.3) {
          continue
        }
        extra[i] = tail.distanceTo(p) < 14 ? 2 : 26
        break
      }
    }
    await pause()
  }
  return relax(road, even(dots), 90, pause)
}

/** The same loop as a line with an up at each place, lifted over itself where it crosses. */
export const toLine = (road: Field, dots: Array<Dot>) => {
  const n = dots.length
  const free = dots.map((d) => d.free)
  let N = dots.map((d) => road.gradient(d.p, V(), 2))
  for (let i = 0; i < n; i++) {
    if (!free[i] || free[mod(i - 1, n)]) {
      continue
    }
    let size = 0
    while (free[(i + size) % n] && size < n) {
      size++
    }
    const [a, b] = [N[mod(i - 1, n)]!, N[(i + size) % n]!]
    for (let k = 0; k < size; k++) {
      N[(i + k) % n] = slerp(a, b, ease((k + 1) / (size + 1)))
    }
  }
  let C = smooth(
    dots.map((d) => d.p),
    4.2 / DS,
    true,
  )
  N = smooth(N, 4.4 / DS, true)
  // Down from the level it was planned on to just above the ground.
  C = C.map((c, i) => c.addScaledVector(N[i]!.normalize(), -(LEVEL - 0.3)))
  return { C, N, free }
}

/** Lays the line flat on the real surface wherever that is close under it, so the road is painted on. */
export const settle = (part: Part, C: Array<Vector3>, N: Array<Vector3>, off: (i: number) => boolean) => {
  const n = C.length
  const { S } = frames(
    C,
    N.map((x) => x.clone()),
    true,
  )
  const down = new Float32Array(n)
  const sure = new Float32Array(n)
  const flat = N.map((x) => x.clone())
  for (let i = 0; i < n; i++) {
    if (off(i)) {
      continue
    }
    const way = N[i]!.clone().negate()
    const sum = V()
    let mid = 0
    let hits = 0
    for (const t of [-2.6, 0, 2.6]) {
      const hit = raycast(part, C[i]!.clone().addScaledVector(N[i]!, 4).addScaledVector(S[i]!, t), way, 9)
      if (!hit || hit.normal.dot(N[i]!) < 0.8) {
        break
      }
      sum.add(hit.normal)
      if (t === 0) {
        mid = hit.distance - 4
      }
      hits++
    }
    if (hits < 3 || sum.length() < 2.9) {
      continue
    }
    down[i] = mid - 0.1
    sure[i] = 1
    flat[i] = sum.normalize()
  }
  // Only where it holds for a while, easing in and out.
  const hold = Array.from(sure, (_, i) => {
    for (let k = -3; k <= 3; k++) {
      if ((sure[mod(i + k, n)] ?? 0) === 0) {
        return 0
      }
    }
    return 1
  })
  const soft = smooth1(hold, 2.4, true)
  const near = smooth1(
    Array.from(down, (d, i) => ((sure[i] ?? 0) !== 0 ? d : 0)),
    1.2,
    true,
  )
  return {
    C: C.map((c, i) => c.clone().addScaledVector(N[i]!, -((hold[i] ?? 0) !== 0 ? down[i]! : near[i]!) * soft[i]!)),
    N: N.map((x, i) => (soft[i]! > 0.01 && (sure[i] ?? 0) !== 0 ? slerp(x, flat[i]!, Math.min(1, soft[i]!)) : x)),
  }
}

export interface Shape {
  C: Array<Vector3>
  N: Array<Vector3>
}
/** Where a loop meets itself: [earlier, later, how square they cross]. */
export const meets = ({ C, N }: Shape) => {
  const n = C.length
  const { T } = frames(
    C,
    N.map((x) => x.clone()),
    true,
  )
  const out: Array<[number, number, number]> = []
  for (let i = 0; i < n; i += 2) {
    for (let j = i + Math.ceil(34 / DS); j < n; j += 2) {
      if (n - (j - i) < 34 / DS) {
        break
      }
      if (N[i]!.dot(N[j]!) < 0.2 || C[i]!.distanceToSquared(C[j]!) > (2 * HALF + 0.6) ** 2) {
        continue
      }
      out.push([i, j, Math.sqrt(Math.max(0, 1 - T[i]!.dot(T[j]!) ** 2))])
    }
  }
  return out
}
