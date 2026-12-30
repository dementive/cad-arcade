/** The patterns a street plan follows: straight streets square to each other, rings and spokes, or one street alone, fitted to what the ground will take. */
import { must, or } from '../../../core/must'
import type { Steps } from '../plan/pace'
import type { Mayor } from '../plan/build'
import { contours, type P2, pathLength, resample, signedArea } from './grid'
import type { Region } from './regions'
import { cumulative, lineSample } from './roads'
import type { Ground, RawNode, RawEdge } from './streetplan'

/** Longest way across water, or across a gap in the ground. */
const SPAN = 15
/** Look along a line: which stretches will take a street, and where would it need a bridge? */
export const survey = (g: Ground, path: Array<P2>, need: number) => {
  const at = cumulative(path)
  const len = at[at.length - 1]!
  let gap = Infinity
  let bridge: [number, number] | null = null
  let clear = len
  for (let i = 0; i < path.length; i++) {
    const [x, y] = path[i]!
    const q = g.gap(x, y)
    if (q >= need) {
      if (!bridge || at[i]! > bridge[1] + 0.01) {
        gap = Math.min(gap, q)
      }
      continue
    }
    // Within the shadow of a bank, or over the water itself.
    let k = i
    let wet = false
    while (k < path.length && g.gap(path[k]![0], path[k]![1]) < need) {
      wet ||= g.low(path[k]![0], path[k]![1])
      k++
    }
    let dry = false
    for (let q2 = i; q2 < k; q2++) {
      if (g.gap(path[q2]![0], path[q2]![1]) < 0.05 && !g.low(path[q2]![0], path[q2]![1])) {
        dry = true
      }
    }
    const [s0, s1] = [at[Math.max(0, i - 1)]!, at[Math.min(path.length - 1, k)]!]
    if (!wet || dry || bridge || k >= path.length || s1 - s0 > SPAN || s0 < 3.6 || len - s1 < 3.6) {
      clear = at[Math.max(0, i - 1)]!
      break
    }
    // The banks have to be low on both sides of the deck too, not just in the middle.
    bridge = [s0, s1]
    i = k - 1
  }
  return { gap, bridge, clear, whole: clear >= len }
}
export const line = (a: P2, b: P2): Array<P2> => {
  const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5))
  return Array.from({ length: n + 1 }, (_, i): P2 => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n])
}
/** The best set of parallel lines: how much ground each serves, for the length it runs. */
const choose = (score: Float32Array, step: number, pitch: number, least: number, edge: number) => {
  const n = score.length
  const worth = (d: number, p: number) => d * (1 - 1.7 * ((d - p) / p) ** 2)
  const best = new Float32Array(n).fill(-Infinity)
  const from = new Int32Array(n).fill(-1)
  for (let i = 0; i < n; i++) {
    if (score[i]! < 9) {
      continue
    }
    best[i] = Math.max(0, worth(Math.min(i * step, edge * 1.6), edge)) * score[i]! * 0.5
    for (let j = i - Math.ceil(least / step); j >= 0; j--) {
      if (best[j] === -Infinity) {
        continue
      }
      // Either a block between the two, or a river, or whatever: then each has only its own frontage.
      const far = (i - j) * step
      const v =
        best[j]! +
        Math.max(
          worth(far, pitch) * Math.min(score[i]!, score[j]!),
          far > pitch * 1.6 ? worth(edge, edge) * (score[i]! + score[j]!) * 0.5 : 0,
        ) +
        score[i]! * 0.01
      if (v > best[i]!) {
        best[i] = v
        from[i] = j
      }
    }
  }
  let end = -1
  let top = -Infinity
  for (let i = 0; i < n; i++) {
    if (best[i] === -Infinity) {
      continue
    }
    const v = best[i]! + Math.max(0, worth(Math.min((n - 1 - i) * step, edge * 1.6), edge)) * score[i]! * 0.5
    if (v > top) {
      top = v
      end = i
    }
  }
  const out: Array<number> = []
  for (let i = end; i >= 0; i = from[i]!) {
    out.push(i)
  }
  return { lines: out.reverse(), value: top }
}
/** Lines, crossings and what hangs off the ends. */
export class Draft {
  nodes: Array<RawNode> = []
  edges: Array<RawEdge> = []
  tails: Array<{ from: number; path: Array<P2>; line: string }> = []
  degree(n: number) {
    let d = 0
    for (const e of this.edges) {
      if (!e.gone) {
        d += (e.a === n ? 1 : 0) + (e.b === n ? 1 : 0)
      }
    }
    return d
  }
  at(n: number) {
    return this.edges.filter((e) => !e.gone && (e.a === n || e.b === n))
  }
  /** Pieces that hang together, biggest first, as sets of nodes. */
  pieces() {
    const seen = new Set<number>()
    const out: Array<{ nodes: Set<number>; length: number }> = []
    this.nodes.forEach((_, i) => {
      if (seen.has(i) || this.at(i).length === 0) {
        return
      }
      const all = new Set([i])
      const todo = [i]
      let length = 0
      for (let t = 0; t < todo.length; t++) {
        for (const e of this.at(todo[t]!)) {
          length += pathLength(e.path) / 2
          for (const o of [e.a, e.b]) {
            if (!all.has(o)) {
              all.add(o)
              todo.push(o)
            }
          }
        }
      }
      all.forEach((n) => seen.add(n))
      out.push({ nodes: all, length })
    })
    return out.sort((a, b) => b.length - a.length)
  }
  /** Could the town do without this one? */
  spare(e: RawEdge, least = 3) {
    if (e.gone || this.degree(e.a) < least || this.degree(e.b) < least) {
      return false
    }
    e.gone = true
    const seen = new Set([e.a])
    const todo = [e.a]
    for (let t = 0; t < todo.length; t++) {
      for (const q of this.at(todo[t]!)) {
        for (const o of [q.a, q.b]) {
          if (!seen.has(o)) {
            seen.add(o)
            todo.push(o)
          }
        }
      }
    }
    e.gone = false
    return seen.has(e.b)
  }
}
export const NEED = 1.68
/** Straight streets, square to each other, turned to suit the ground. */
export function* grid(g: Ground, r: Region, turn: number, pitch: [number, number]): Steps<{ d: Draft; value: number }> {
  const [ca, sa] = [Math.cos(turn), Math.sin(turn)]
  const [cx, cy] = r.core
  const { f } = r
  let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity]
  for (let y = r.box.y0; y <= r.box.y1; y += 2) {
    for (let x = r.box.x0; x <= r.box.x1; x += 2) {
      if (!r.inside(x + f.nx * y)) {
        continue
      }
      const [a, b] = [f.px(x) - cx, f.py(y) - cy]
      const [u, v] = [a * ca + b * sa, -a * sa + b * ca]
      u0 = Math.min(u0, u)
      u1 = Math.max(u1, u)
      v0 = Math.min(v0, v)
      v1 = Math.max(v1, v)
    }
  }
  const world = (u: number, v: number): P2 => [cx + u * ca - v * sa, cy + u * sa + v * ca]
  const step = 0.5
  const [nu, nv] = [Math.max(2, Math.ceil((u1 - u0) / step)), Math.max(2, Math.ceil((v1 - v0) / step))]
  const ok = new Uint8Array(nu * nv)
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      if (j === 0) {
        yield
      }
      const [x, y] = world(u0 + i * step, v0 + j * step)
      ok[i + nu * j] = g.gap(x, y) >= NEED ? 1 : g.low(x, y) ? 2 : 0
    }
  }
  /** How much street a line would give, in stretches long enough to be one. */
  const worth = (n: number, m: number, at: (i: number, j: number) => number) => {
    const out = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      let run = 0
      let gap = 0
      const flush = () => {
        if (run * step >= 11) {
          out[i]! += run * step
        }
        run = 0
        gap = 0
      }
      for (let j = 0; j < m; j++) {
        const v = at(i, j)
        if (v === 1) {
          run++
          gap = 0
        } else if (run !== 0 && v === 2 && gap * step < SPAN) {
          gap++
        }
        // The bank's shadow is neither water nor street.
        else if (run !== 0 && gap * step < SPAN && gap > 0) {
          gap++
        } else if (run !== 0) {
          flush()
        }
      }
      flush()
    }
    return out
  }
  const us = choose(
    worth(nu, nv, (i, j) => ok[i + nu * j]!),
    step,
    pitch[0],
    9,
    5.9,
  )
  const vs = choose(
    worth(nv, nu, (j, i) => ok[i + nu * j]!),
    step,
    pitch[1],
    9,
    5.9,
  )
  const d = new Draft()
  const U = us.lines.map((i) => u0 + i * step)
  const V = vs.lines.map((j) => v0 + j * step)
  const id = U.map((u) =>
    V.map((v) => {
      const [x, y] = world(u, v)
      if (g.gap(x, y) < 2.5) {
        return -1
      }
      d.nodes.push({ x, y })
      return d.nodes.length - 1
    }),
  )
  const lay = (
    points: Array<{ s: number; n: number }>,
    at: (s: number) => P2,
    name: string,
    lo: number,
    hi: number,
  ) => {
    const real = points.filter((p) => p.n >= 0)
    real.forEach((p, i) => {
      const q = real[i + 1]
      if (q) {
        const path = line(at(p.s), at(q.s))
        const s = survey(g, path, NEED)
        if (s.whole) {
          d.edges.push({ a: p.n, b: q.n, path, line: name, cls: 'street', bridge: s.bridge, gap: s.gap })
          return
        }
        d.tails.push({ from: p.n, path, line: name })
        d.tails.push({ from: q.n, path: [...path].reverse(), line: name })
      } else if (hi - p.s > 4) {
        d.tails.push({ from: p.n, path: line(at(p.s), at(hi)), line: name })
      }
      if (i === 0 && p.s - lo > 4) {
        d.tails.push({ from: p.n, path: line(at(p.s), at(lo)), line: name })
      }
    })
  }
  U.forEach((u, i) =>
    lay(
      V.map((v, j) => ({ s: v, n: id[i]![j]! })),
      (s) => world(u, s),
      `u${i}`,
      v0,
      v1,
    ),
  )
  V.forEach((v, j) =>
    lay(
      U.map((u, i) => ({ s: u, n: id[i]![j]! })),
      (s) => world(s, v),
      `v${j}`,
      u0,
      u1,
    ),
  )
  // Where the ground is cut off at a corner, the street goes round it in one wide bend.
  U.forEach((u, i) =>
    V.forEach((v, j) => {
      if (id[i]![j]! >= 0) {
        return
      }
      for (const [di, dj] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ] as const) {
        const [p, q] = [id[i + di]?.[j] ?? -1, id[i]?.[j + dj] ?? -1]
        if (p < 0 || q < 0 || i + di < 0 || j + dj < 0) {
          continue
        }
        const [a, b] = [
          line([d.nodes[p]!.x, d.nodes[p]!.y], world(u, v)),
          line(world(u, v), [d.nodes[q]!.x, d.nodes[q]!.y]),
        ]
        const taken = (n: number, [x, y]: P2) =>
          d.edges.some((e) => (e.a === n || e.b === n) && e.path.some((c) => Math.hypot(c[0] - x, c[1] - y) < 0.8))
        if (taken(p, a[4]!) || taken(q, b[b.length - 5]!)) {
          continue
        }
        for (const radius of [4, 6, 8.5]) {
          if (Math.min(pathLength(a), pathLength(b)) < radius + 2.6) {
            break
          }
          const path = bend(a, b, radius)
          const s = survey(g, path, NEED)
          if (!s.whole || s.bridge) {
            continue
          }
          d.edges.push({ a: p, b: q, path, line: `v${j}`, cls: 'street', bridge: null, gap: s.gap })
          const [x, y] = world(u, v)
          d.tails = d.tails.filter(
            (t) => !((t.from === p || t.from === q) && t.path.some((c) => Math.hypot(c[0] - x, c[1] - y) < 0.6)),
          )
          return
        }
      }
    }),
  )
  return { d, value: us.value + vs.value }
}
/** Rings and spokes. */
export const wheel = (g: Ground, c: P2, far: number, turn: number, pitch: number): Draft => {
  const step = 0.5
  const n = Math.max(2, Math.ceil(far / step))
  const score = new Float32Array(n)
  for (let i = 12; i < n; i++) {
    const rad = i * step
    let ok = 0
    const m = Math.ceil(6.2832 * rad)
    for (let j = 0; j < m; j++) {
      if (g.gap(c[0] + Math.cos((j / m) * 6.2832) * rad, c[1] + Math.sin((j / m) * 6.2832) * rad) >= NEED) {
        ok++
      }
    }
    score[i] = ok > m * 0.4 ? (6.2832 * rad * ok) / m : 0
  }
  const rings = choose(score, step, pitch, 9, 6.2).lines.map((i) => i * step)
  const d = new Draft()
  if (rings.length === 0) {
    return d
  }
  let spokes = Math.max(4, 2 * Math.floor((6.2832 * rings[0]!) / 24))
  const on: Array<Map<number, number>> = rings.map((): Map<number, number> => new Map())
  const at = (rad: number, a: number): P2 => [c[0] + Math.cos(turn + a) * rad, c[1] + Math.sin(turn + a) * rad]
  // Angles in 1/4096ths of a turn, so the same spoke is the same number on every ring.
  const node = (i: number, k: number) => {
    const had = on[i]!.get(k)
    if (had !== undefined) {
      return had
    }
    const p = at(rings[i]!, (k / 5760) * 6.2832)
    if (g.gap(...p) < 2.5) {
      on[i]!.set(k, -1)
      return -1
    }
    d.nodes.push({ x: p[0], y: p[1] })
    on[i]!.set(k, d.nodes.length - 1)
    return d.nodes.length - 1
  }
  const counts: Array<number> = []
  rings.forEach((rad, i) => {
    if (i !== 0) {
      while ((6.2832 * rad) / (spokes * 2) > 11) {
        spokes *= 2
      }
    }
    counts.push(spokes)
    for (let k = 0; k < spokes; k++) {
      node(i, Math.round((k * 5760) / spokes))
    }
  })
  // The spokes between one ring and the next, then out to the edge.
  rings.forEach((rad, i) => {
    for (let k = 0; k < counts[i]!; k++) {
      const key = Math.round((k * 5760) / counts[i]!)
      const a = node(i, key)
      if (a < 0) {
        continue
      }
      const angle = (key / 5760) * 6.2832
      const name = `s${key % 2880}`
      if (i + 1 < rings.length) {
        const b = node(i + 1, key)
        const path = line(at(rad, angle), at(rings[i + 1]!, angle))
        const s = survey(g, path, NEED)
        if (b >= 0 && s.whole) {
          d.edges.push({ a, b, path, line: name, cls: 'street', bridge: s.bridge, gap: s.gap })
        } else {
          d.tails.push({ from: a, path, line: name })
        }
      } else {
        d.tails.push({ from: a, path: line(at(rad, angle), at(far + 4, angle)), line: name })
      }
      if (i === 0) {
        d.tails.push({ from: a, path: line(at(rad, angle), at(0.5, angle)), line: name })
      }
    }
  })
  rings.forEach((rad, i) => {
    const keys = [...on[i]!]
      .filter(([, v]) => v >= 0)
      .map(([k]) => k)
      .sort((a, b) => a - b)
    keys.forEach((k, q) => {
      const to = keys[(q + 1) % keys.length]!
      const [a0, a1] = [(k / 5760) * 6.2832, ((q + 1 < keys.length ? to : to + 5760) / 5760) * 6.2832]
      if (keys.length < 2) {
        return
      }
      const m = Math.max(4, Math.round(((a1 - a0) * rad) / 0.5))
      const path = Array.from({ length: m + 1 }, (_, j) => at(rad, a0 + ((a1 - a0) * j) / m))
      const s = survey(g, path, NEED)
      if (s.whole) {
        d.edges.push({
          a: must(on[i]!.get(k)),
          b: must(on[i]!.get(to)),
          path,
          line: `r${i}`,
          cls: 'street',
          bridge: s.bridge,
          gap: s.gap,
        })
      }
    })
  })
  return d
}
/** One street and nothing else, for ground that takes no more: the longest straight there is. */
export const single = (g: Ground, r: Region): Draft => {
  const d = new Draft()
  const { f } = r
  let best: { path: Array<P2>; len: number } | null = null
  for (let t = 0; t < 12; t++) {
    const a = r.angle + (t * Math.PI) / 12
    const [c, s] = [Math.cos(a), Math.sin(a)]
    for (let y = r.box.y0; y <= r.box.y1; y += 6) {
      for (let x = r.box.x0; x <= r.box.x1; x += 6) {
        if (!r.inside(x + f.nx * y)) {
          continue
        }
        const [px, py] = [f.px(x), f.py(y)]
        if (g.gap(px, py) < NEED + 0.4) {
          continue
        }
        const reach = (k: number) => {
          let q = 0
          while (q < 60 && g.gap(px + c * k * (q + 0.5), py + s * k * (q + 0.5)) >= NEED + 0.4) {
            q += 0.5
          }
          return q
        }
        const [p, q] = [reach(1), reach(-1)]
        if (p + q > (best?.len ?? 11) + 0.6) {
          best = { path: line([px - c * q, py - s * q], [px + c * p, py + s * p]), len: p + q }
        }
      }
    }
  }
  if (!best) {
    return d
  }
  const { path } = best
  d.nodes.push(
    { x: path[0]![0], y: path[0]![1], head: true },
    { x: path[path.length - 1]![0], y: path[path.length - 1]![1], head: true },
  )
  d.edges.push({ a: 0, b: 1, path, line: 'u0', cls: 'street', bridge: null, gap: NEED })
  return d
}
/** Is this ground a disc, or a ring? */
export const round = (m: Mayor, r: Region) => {
  const { f } = m
  const outer = contours(f, (n) => (r.inside(n) || r.room[n]! > 0.5 ? 1 : 0), 0.5, r.box).sort(
    (a, b) => signedArea(b) - signedArea(a),
  )[0]
  if (!outer) {
    return null
  }
  const p = resample(outer, 2, true)
  // Middle and radius that fit best, by least squares.
  let [sx, sy] = [0, 0]
  for (const [x, y] of p) {
    sx += x / p.length
    sy += y / p.length
  }
  let [cx, cy] = [sx, sy]
  let rad = 0
  for (let k = 0; k < 40; k++) {
    rad = p.reduce((q, [x, y]) => q + Math.hypot(x - cx, y - cy), 0) / p.length
    let [dx, dy] = [0, 0]
    for (const [x, y] of p) {
      const l = or(Math.hypot(x - cx, y - cy), 1)
      dx += ((l - rad) * (x - cx)) / l / p.length
      dy += ((l - rad) * (y - cy)) / l / p.length
    }
    cx += dx * 1.5
    cy += dy * 1.5
  }
  const off = Math.sqrt(p.reduce((q, [x, y]) => q + (Math.hypot(x - cx, y - cy) - rad) ** 2, 0) / p.length)
  return off < rad * 0.045 && rad > 12 ? { c: [cx, cy] satisfies P2, rad } : null
}
/** Round off the corner between two paths that end and start at the same point. */
export const bend = (a: Array<P2>, b: Array<P2>, radius: number, keepA = 0.6, keepB = 0.6): Array<P2> => {
  const [pa, pb] = [a[a.length - 2]!, a[a.length - 1]!]
  const pc = b[1]!
  const [t0, t1] = [Math.atan2(pb[1] - pa[1], pb[0] - pa[0]), Math.atan2(pc[1] - pb[1], pc[0] - pb[0])]
  const turn = ((t1 - t0 + 9.42478) % 6.28319) - 3.14159
  if (Math.abs(turn) < 0.04) {
    return [...a, ...b.slice(1)]
  }
  const [la, lb] = [pathLength(a), pathLength(b)]
  const t = Math.min(radius * Math.tan(Math.abs(turn) / 2), Math.max(1, la - keepA), Math.max(1, lb - keepB))
  const [ata, atb] = [cumulative(a), cumulative(b)]
  const o = lineSample(a, ata, la - t, { x: 0, y: 0, dx: 0, dy: 0 })
  const q = lineSample(b, atb, t, { x: 0, y: 0, dx: 0, dy: 0 })
  const k = (4 / 3) * Math.tan(Math.abs(turn) / 4) * (t / Math.tan(Math.abs(turn) / 2))
  const n = Math.max(4, Math.round((Math.abs(turn) * radius) / 0.35))
  const mid = Array.from({ length: n + 1 }, (_, i): P2 => {
    const s = i / n
    const [w0, w1, w2, w3] = [(1 - s) ** 3, 3 * s * (1 - s) ** 2, 3 * s * s * (1 - s), s ** 3]
    return [
      w0 * o.x + w1 * (o.x + o.dx * k) + w2 * (q.x - q.dx * k) + w3 * q.x,
      w0 * o.y + w1 * (o.y + o.dy * k) + w2 * (q.y - q.dy * k) + w3 * q.y,
    ]
  })
  return [...a.filter((_, i) => ata[i]! < la - t - 0.1), ...mid, ...b.filter((_, i) => atb[i]! > t + 0.1)]
}
