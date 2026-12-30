// The road as a line of points with their frames, and the math that joins runs of road into one smooth path over the part.
import { must } from '../../core/must'
import { Vector3 } from 'three'
import type { Part } from '../../core/part'
import { raycast } from '../../core/surface'

/** Distance between road samples, mm. */
export const DS = 1
export const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
export const mod = (i: number, n: number) => ((i % n) + n) % n
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
export const ease = (f: number) => f * f * (3 - 2 * f)

export type P3 = [number, number, number]
/**
 * One stretch of a course, on one flat face of the part.
 *
 * Two runs that share a point are folded over the edge there. Two that do not are joined by a plate through `via`,
 * or by a flight if the second says `jump`.
 */
export interface Run {
  /** Which way is up. */
  up: P3
  /** Corner points; a fourth number is the radius of the bend there. */
  pts: Array<[number, number, number, number?]>
  /** A smooth line through every point instead of straights and arcs. */
  curve?: boolean
  /** Half the width of the road. */
  w?: number
  /** Radius of the fold from the run before. */
  fold?: number
  /** Places the plate from the run before goes through. */
  via?: Array<{ p: P3; up?: P3; w?: number }>
  /** Leave the ground at the end of the run before: height of the ramp there. */
  jump?: number
  /** Fence along the drops: both unless said otherwise. */
  rail?: 'both' | 'left' | 'right' | 'none'
  /** The place name on the sign, and what it says under it. */
  name?: string
  note?: string
}

const PAINT = 0
export const PLATE = 1
export const AIR = 2

export interface Path {
  id: number
  closed: boolean
  n: number
  ds: number
  length: number
  /** Centre line, travel direction, up and right at each sample. */
  C: Array<Vector3>
  T: Array<Vector3>
  N: Array<Vector3>
  S: Array<Vector3>
  half: Float32Array
  /** PAINT on the metal, PLATE over a gap, AIR in a jump. */
  kind: Uint8Array
  /** Bend to the right per mm, and bend upward per mm. */
  bend: Float32Array
  pitch: Float32Array
  /** How far a kart's middle can go to the [left, right], and whether it falls off there or hits something. */
  edge: [Float32Array, Float32Array]
  drop: [Uint8Array, Uint8Array]
  /** 1 where there is a fence on that side. */
  rail: [Uint8Array, Uint8Array]
  /** Named stretches: where each begins, mm. */
  signs: Array<{ s: number; name: string; note: string }>
  notes: Array<string>
}

export interface Raw {
  p: Vector3
  n: Vector3
  w: number
  run: number
  air: boolean
}

const vec = (p: P3 | [number, number, number, number?]) => V(p[0], p[1], p[2])
export const slerp = (a: Vector3, b: Vector3, f: number) => {
  const angle = a.angleTo(b)
  if (angle < 1e-4) {
    return a.clone()
  }
  if (angle > 3.1) {
    return a.clone().lerp(b, f).normalize()
  }
  const s = Math.sin(angle)
  return a
    .clone()
    .multiplyScalar(Math.sin((1 - f) * angle) / s)
    .addScaledVector(b, Math.sin(f * angle) / s)
    .normalize()
}

/** Straights and arcs, or a smooth curve, through the points of a run. */
const flat = (run: Run): Array<Vector3> => {
  const pts = run.pts.map((p) => vec(p))
  const out: Array<Vector3> = []
  if (run.curve) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i]!, pts[i + 1]!]
      const before = pts[i - 1] ?? a.clone().multiplyScalar(2).sub(b)
      const after = pts[i + 2] ?? b.clone().multiplyScalar(2).sub(a)
      const m = Math.max(4, Math.ceil(a.distanceTo(b) * 2))
      for (let k = 0; k < m; k++) {
        out.push(spline(before, a, b, after, k / m))
      }
    }
    out.push(pts[pts.length - 1]!)
    return out
  }
  out.push(pts[0]!)
  for (let i = 1; i + 1 < pts.length; i++) {
    const a = pts[i]!.clone().sub(pts[i - 1]!)
    const b = pts[i + 1]!.clone().sub(pts[i]!)
    const la = a.length()
    const lb = b.length()
    a.divideScalar(la)
    b.divideScalar(lb)
    const angle = a.angleTo(b)
    if (angle < 0.02) {
      out.push(pts[i]!)
      continue
    }
    const t = Math.tan(angle / 2)
    const r = Math.min(
      run.pts[i]![3] ?? 10,
      (la * (i === 1 ? 1 : 0.5)) / t,
      (lb * (i + 2 === pts.length ? 1 : 0.5)) / t,
    )
    const start = pts[i]!.clone().addScaledVector(a, -r * t)
    const inward = b.clone().addScaledVector(a, -Math.cos(angle)).divideScalar(Math.sin(angle))
    const middle = start.clone().addScaledVector(inward, r)
    const m = Math.max(3, Math.ceil((angle * r) / 0.5))
    for (let k = 0; k <= m; k++) {
      const f = (angle * k) / m
      out.push(
        middle
          .clone()
          .addScaledVector(inward, -r * Math.cos(f))
          .addScaledVector(a, r * Math.sin(f)),
      )
    }
  }
  out.push(pts[pts.length - 1]!)
  return out
}

/** Centripetal Catmull-Rom between b and c. */
const spline = (a: Vector3, b: Vector3, c: Vector3, d: Vector3, f: number) => {
  const step = (p: Vector3, q: Vector3) => Math.max(1e-4, Math.sqrt(p.distanceTo(q)))
  const t1 = step(a, b)
  const t2 = t1 + step(b, c)
  const t3 = t2 + step(c, d)
  const t = t1 + (t2 - t1) * f
  const mix = (p: Vector3, q: Vector3, from: number, to: number) =>
    p
      .clone()
      .multiplyScalar((to - t) / (to - from))
      .addScaledVector(q, (t - from) / (to - from))
  const a1 = mix(a, b, 0, t1)
  const a2 = mix(b, c, t1, t2)
  const a3 = mix(c, d, t2, t3)
  return mix(mix(a1, a2, 0, t2), mix(a2, a3, t1, t3), t1, t2)
}

const lengthOf = (p: Array<Vector3>) => p.reduce((sum, q, i) => sum + (i !== 0 ? q.distanceTo(p[i - 1]!) : 0), 0)
/** Cuts `d` mm off the end of a line. */
const trimEnd = (p: Array<Vector3>, d: number) => {
  while (p.length > 2 && d > 0) {
    const l = p[p.length - 1]!.distanceTo(p[p.length - 2]!)
    if (l > d) {
      break
    }
    p.pop()
    d -= l
  }
  if (d > 0) {
    const [a, b] = [p[p.length - 2]!, p[p.length - 1]!]
    p[p.length - 1] = b.clone().addScaledVector(a.clone().sub(b).normalize(), Math.min(d, a.distanceTo(b) - 1e-3))
  }
}
const trimStart = (p: Array<Vector3>, d: number) => {
  p.reverse()
  trimEnd(p, d)
  p.reverse()
}

const hermite = (a: Vector3, ta: Vector3, b: Vector3, tb: Vector3, f: number) => {
  const g = f * f
  const h = g * f
  return a
    .clone()
    .multiplyScalar(2 * h - 3 * g + 1)
    .addScaledVector(ta, h - 2 * g + f)
    .addScaledVector(b, 3 * g - 2 * h)
    .addScaledVector(tb, h - g)
}

/** Turns a list of runs into a line of points with an up at each. */
export const joinUp = (runs: Array<Run>, closed: boolean, notes: Array<string>): Array<Raw> => {
  const n = runs.length
  const lines = runs.map(flat)
  const ups = runs.map((r) => vec(r.up).normalize())
  const endDir = (i: number) =>
    lines[i]![lines[i]!.length - 1]!.clone()
      .sub(lines[i]![lines[i]!.length - 2]!)
      .normalize()
  const startDir = (i: number) => lines[i]![1]!.clone().sub(lines[i]![0]!).normalize()
  const joins: Array<Array<Raw>> = []
  const W = (i: number) => runs[i]!.w ?? 4.2
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    joins.push([])
    if (!closed && i === n - 1) {
      continue
    }
    const next = runs[j]!
    const a = lines[i]![lines[i]!.length - 1]!
    const b = lines[j]![0]!
    const ta = endDir(i)
    const tb = startDir(j)
    if (a.distanceTo(b) < 0.02) {
      const angle = ta.angleTo(tb)
      if (angle < 0.01) {
        continue
      }
      const convex = tb.dot(ups[i]!) < 0
      const t = Math.tan(angle / 2)
      const room = Math.min(lengthOf(lines[i]!) * 0.96, lengthOf(lines[j]!) * 0.6)
      let r = next.fold ?? (convex ? 4 : 7)
      if (r * t > room) {
        notes.push(`${next.name ?? j}: fold ${r} cut to ${(room / t).toFixed(1)}`)
        r = room / t
      }
      trimEnd(lines[i]!, r * t)
      trimStart(lines[j]!, r * t)
      const from = lines[i]![lines[i]!.length - 1]!
      const inward = tb.clone().addScaledVector(ta, -Math.cos(angle)).divideScalar(Math.sin(angle))
      const middle = from.clone().addScaledVector(inward, r)
      const m = Math.max(4, Math.ceil((angle * r) / 0.4))
      for (let k = 1; k < m; k++) {
        const f = (angle * k) / m
        joins[i]!.push({
          p: middle
            .clone()
            .addScaledVector(inward, -r * Math.cos(f))
            .addScaledVector(ta, r * Math.sin(f)),
          n: slerp(ups[i]!, ups[j]!, k / m),
          w: W(i) + (W(j) - W(i)) * (k / m),
          run: j,
          air: false,
        })
      }
      continue
    }
    // A plate or a flight.
    const stops: Array<{ p: Vector3; up: Vector3 | null; w: number | null }> = [
      { p: a, up: ups[i]!, w: W(i) },
      ...(next.via ?? []).map((v) => ({ p: vec(v.p), up: v.up ? vec(v.up).normalize() : null, w: v.w ?? null })),
      { p: b, up: ups[j]!, w: W(j) },
    ]
    const last = stops.length - 1
    const tangent = stops.map((s, k) => {
      if (k === 0) {
        return ta.clone()
      }
      if (k === last) {
        return tb.clone()
      }
      const back = s.p.distanceTo(stops[k - 1]!.p)
      const on = s.p.distanceTo(stops[k + 1]!.p)
      return s.p
        .clone()
        .sub(stops[k - 1]!.p)
        .divideScalar(back * back)
        .addScaledVector(stops[k + 1]!.p.clone().sub(s.p), 1 / (on * on))
        .normalize()
    })
    for (let k = 1; k < last; k++) {
      stops[k]!.w ??= must(stops[k - 1]!.w, 'w') + (W(j) - must(stops[k - 1]!.w, 'w')) / (last - k + 1)
      if (stops[k]!.up) {
        continue
      }
      let q = k + 1
      while (!stops[q]!.up) {
        q++
      }
      stops[k]!.up = slerp(must(stops[k - 1]!.up, 'up'), must(stops[q]!.up, 'up'), 1 / (q - k + 1))
    }
    if (next.jump !== undefined) {
      const span = a.distanceTo(b)
      tangent[0]!.addScaledVector(ups[i]!, Math.min(0.5, next.jump / 9)).normalize()
      tangent[last]!.addScaledVector(ups[j]!, -Math.min(0.4, span / 90 + 0.1)).normalize()
      stops[0]!.p = a.clone().addScaledVector(ups[i]!, next.jump)
    }
    for (let k = 0; k < last; k++) {
      const d = stops[k]!.p.distanceTo(stops[k + 1]!.p)
      const m = Math.max(2, Math.ceil(d / 0.4))
      for (let q = k !== 0 ? 0 : 1; q < m; q++) {
        const f = q / m
        joins[i]!.push({
          p: hermite(
            stops[k]!.p,
            tangent[k]!.clone().multiplyScalar(d),
            stops[k + 1]!.p,
            tangent[k + 1]!.clone().multiplyScalar(d),
            f,
          ),
          n: slerp(must(stops[k]!.up, 'up'), must(stops[k + 1]!.up, 'up'), ease(f)),
          w: must(stops[k]!.w, 'w') + (must(stops[k + 1]!.w, 'w') - must(stops[k]!.w, 'w')) * f,
          run: j,
          air: next.jump !== undefined,
        })
      }
    }
  }
  const raw: Array<Raw> = []
  for (let i = 0; i < n; i++) {
    const line = lines[i]!
    const total = lengthOf(line)
    const ramp = (closed || i < n - 1 ? runs[(i + 1) % n]!.jump : 0) ?? 0
    let at = 0
    line.forEach((p, k) => {
      const step = k !== 0 ? p.distanceTo(line[k - 1]!) : 0
      const fill = Math.max(1, Math.ceil(step / 0.8))
      for (let q = k !== 0 ? 1 : fill; q <= fill; q++) {
        const f = q / fill
        const lip = ramp !== 0 ? Math.max(0, 1 - (total - at - step * f) / 9) ** 2 * ramp : 0
        raw.push({
          p: (k !== 0 ? line[k - 1]!.clone().lerp(p, f) : p.clone()).addScaledVector(ups[i]!, lip),
          n: ups[i]!.clone(),
          w: W(i),
          run: i,
          air: false,
        })
      }
      at += step
    })
    raw.push(...joins[i]!)
  }
  return raw
}

/** Evenly spaced places along a line. */
export const resample = (points: Array<Vector3>, closed: boolean, ds: number) => {
  const n = points.length
  const pos = [0]
  const m = closed ? n : n - 1
  for (let i = 0; i < m; i++) {
    pos.push(pos[i]! + points[i]!.distanceTo(points[(i + 1) % n]!))
  }
  const length = pos[m]!
  const count = Math.max(8, Math.round(length / ds))
  const out: Array<{ i: number; j: number; f: number }> = []
  let i = 0
  for (let k = 0; k < (closed ? count : count + 1); k++) {
    const s = Math.min(length - 1e-6, (k / count) * length)
    while (i < m - 1 && pos[i + 1]! < s) {
      i++
    }
    out.push({ i, j: (i + 1) % n, f: clamp((s - pos[i]!) / Math.max(1e-6, pos[i + 1]! - pos[i]!), 0, 1) })
  }
  return out
}

/** Gaussian smoothing along a line, `sigma` in samples. The ends of an open line stay put. */
export const smooth = (points: Array<Vector3>, sigma: number, closed: boolean) => {
  const n = points.length
  const r = Math.ceil(sigma * 2.6)
  const w = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)))
  return points.map((_, i) => {
    const p = V()
    let sum = 0
    const reach = closed ? r : Math.min(r, i, n - 1 - i)
    for (let k = -reach; k <= reach; k++) {
      p.addScaledVector(points[mod(i + k, n)]!, w[k + r]!)
      sum += w[k + r]!
    }
    return p.divideScalar(sum)
  })
}
export const smooth1 = (v: ArrayLike<number>, sigma: number, closed: boolean) =>
  smooth(
    Array.from(v, (x) => V(x)),
    sigma,
    closed,
  ).map((p) => p.x)

/** Height of the ground at `q` along `up`: positive is in the way. Null: none within `down`. Infinity: inside the metal. */
const ground = (part: Part, q: Vector3, up: Vector3, down = 30, over = 3): number | null => {
  const from = q.clone().addScaledVector(up, over)
  const hit = raycast(part, from, up.clone().negate(), over + down)
  if (hit && hit.normal.dot(up) < -0.05) {
    return Infinity
  }
  return hit ? over - hit.distance : null
}

export const frames = (C: Array<Vector3>, N: Array<Vector3>, closed: boolean) => {
  const n = C.length
  const T: Array<Vector3> = []
  const S: Array<Vector3> = []
  for (let i = 0; i < n; i++) {
    const a = closed ? mod(i - 1, n) : Math.max(0, i - 1)
    const b = closed ? (i + 1) % n : Math.min(n - 1, i + 1)
    T.push(C[b]!.clone().sub(C[a]!).normalize())
    N[i]!.addScaledVector(T[i]!, -N[i]!.dot(T[i]!)).normalize()
    S.push(V().crossVectors(T[i]!, N[i]!))
  }
  return { T, S }
}

export interface Line {
  C: Array<Vector3>
  N: Array<Vector3>
  half: Array<number>
  air: Array<boolean>
  /** No fence on this side: [left, right]. */
  bare: Array<[boolean, boolean]>
  signs: Array<{ i: number; name: string; note: string }>
}

/** Lays a line on the part: lifts it clear of the metal, and works out where the edges are. */
export const layPath = (part: Part, line: Line, closed: boolean, notes: Array<string>, id = 0): Path => {
  let { C } = line
  const { N, half, air } = line
  const n = C.length
  let { T, S } = frames(C, N, closed)
  const idx = (i: number) => (closed ? mod(i, n) : clamp(i, 0, n - 1))
  const place = (i: number) =>
    `${i} (${line.signs.findLast((s) => s.i <= i)?.name ?? 'undefined'}) at ${C[i]!.toArray()
      .map((x) => x.toFixed(0))
      .join(',')}`
  for (let pass = 0; pass < 4; pass++) {
    const need = C.map((p, i) => {
      if (air[i]) {
        return 0
      }
      let top = 0
      for (let t = -1; t <= 1.001; t += 0.25) {
        const y = ground(part, p.clone().addScaledVector(S[i]!, t * half[i]!), N[i]!, 3)
        if (y === null) {
          continue
        }
        if (y === Infinity) {
          if (pass === 3) {
            notes.push(`blocked ${place(i)} t ${(t * half[i]!).toFixed(1)}`)
          }
          continue
        }
        top = Math.max(top, y + 0.05)
      }
      return top
    })
    const r = pass !== 0 ? 1 : 3
    const wide = need.map((_, i) => {
      let m = 0
      for (let k = -r; k <= r; k++) {
        m = Math.max(m, need[idx(i + k)]!)
      }
      return m
    })
    const lift = smooth1(wide, pass !== 0 ? 1.2 : 2.2, closed)
    C = C.map((p, i) => p.clone().addScaledVector(N[i]!, lift[i]!))
    ;({ T, S } = frames(C, N, closed))
  }
  const kind = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    if (air[i]) {
      kind[i] = AIR
      continue
    }
    let gaps = 0
    for (const t of [-0.8, -0.4, 0, 0.4, 0.8]) {
      const y = ground(part, C[i]!.clone().addScaledVector(S[i]!, t * half[i]!), N[i]!, 1.2)
      if (y === null || y < -0.28) {
        gaps++
      }
    }
    kind[i] = gaps >= 2 ? PLATE : PAINT
  }
  // No single odd samples.
  for (let i = 1; i + 1 < n; i++) {
    if (kind[i] !== AIR && kind[i - 1] === kind[i + 1] && kind[i - 1] !== AIR) {
      kind[i] = kind[i - 1]!
    }
  }
  const edge: [Float32Array, Float32Array] = [new Float32Array(n), new Float32Array(n)]
  const drop: [Uint8Array, Uint8Array] = [new Uint8Array(n), new Uint8Array(n)]
  const rail: [Uint8Array, Uint8Array] = [new Uint8Array(n), new Uint8Array(n)]
  for (let i = 0; i < n; i++) {
    for (const side of [0, 1] as const) {
      const sign = side !== 0 ? 1 : -1
      const h = half[i]!
      if (air[i]) {
        edge[side][i] = h + 6
        continue
      }
      // Walls first: how far sideways is it clear?
      const from = C[i]!.clone().addScaledVector(N[i]!, 1.1)
      const hit = raycast(part, from, S[i]!.clone().multiplyScalar(sign), h + 6)
      const wall = hit ? hit.distance - 1 : Infinity
      // Then ground: does it go on beside the road?
      let run = h
      while (run < h + 4.5) {
        const y = ground(part, C[i]!.clone().addScaledVector(S[i]!, sign * (run + 0.5)), N[i]!, 1.2, 1)
        if (y === null || y === Infinity || y < -0.7) {
          break
        }
        run += 0.5
      }
      if (wall <= run + 0.6) {
        edge[side][i] = wall
        if (wall < h - 1.4) {
          notes.push(`tight ${place(i)} side ${side}: ${wall.toFixed(1)} of ${h.toFixed(1)}`)
        }
      } else if (run > h + 1) {
        edge[side][i] = run - 0.6
      } else {
        edge[side][i] = h + 0.45
        drop[side][i] = 1
      }
    }
  }
  // Fences on the drops, unless the run wants none.
  for (const side of [0, 1] as const) {
    for (let i = 0; i < n; i++) {
      if ((drop[side][i] ?? 0) !== 0 && !line.bare[i]![side]) {
        rail[side][i] = 1
      }
    }
    let size = 0
    for (let i = 0; i <= n; i++) {
      if (i < n && (rail[side][i] ?? 0) !== 0) {
        size++
      } else {
        // Short ones only look odd.
        if (size !== 0 && size < 5) {
          for (let k = i - size; k < i; k++) {
            rail[side][k] = 0
          }
        }
        size = 0
      }
    }
    for (let i = 0; i < n; i++) {
      if ((rail[side][i] ?? 0) !== 0) {
        drop[side][i] = 0
        edge[side][i] = half[i]! - 0.85
      }
    }
    // Nobody is caught by one narrow sample.
    const soft = smooth1(edge[side], 1.5, closed)
    for (let i = 0; i < n; i++) {
      edge[side][i] = Math.max(0.3, Math.min(soft[i]!, edge[side][i]! + 1))
    }
  }
  let length = 0
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    length += C[i]!.distanceTo(C[(i + 1) % n]!)
  }
  const ds = length / (closed ? n : n - 1)
  const bend = new Float32Array(n)
  const pitch = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const d = T[idx(i + 2)]!.clone()
      .sub(T[idx(i - 2)]!)
      .divideScalar(4 * ds)
    bend[i] = d.dot(S[i]!)
    pitch[i] = d.dot(N[i]!)
  }
  return {
    id,
    closed,
    n,
    ds,
    length,
    C,
    T,
    N,
    S,
    half: Float32Array.from(half),
    kind,
    bend,
    pitch,
    edge,
    drop,
    rail,
    signs: line.signs.map((s) => ({ s: s.i * ds, name: s.name, note: s.note })),
    notes,
  }
}

export const buildPath = (part: Part, runs: Array<Run>, closed: boolean, id = 0): Path => {
  const notes: Array<string> = []
  const raw = joinUp(runs, closed, notes)
  const all = resample(
    raw.map((r) => r.p),
    closed,
    DS,
  ).map(({ i, j, f }) => ({ a: raw[i]!, b: raw[j]!, f }))
  const run = all.map(({ a, b, f }) => (f < 0.5 ? a.run : b.run))
  const signs: Line['signs'] = []
  run.forEach((r, i) => {
    if (runs[r]!.name && !signs.some((s) => s.name === runs[r]!.name)) {
      signs.push({ i, name: runs[r]!.name, note: runs[r]!.note ?? '' })
    }
  })
  const line: Line = {
    C: smooth(
      all.map(({ a, b, f }) => a.p.clone().lerp(b.p, f)),
      1.6 / DS,
      closed,
    ),
    N: smooth(
      all.map(({ a, b, f }) => slerp(a.n, b.n, f)),
      1.4 / DS,
      closed,
    ),
    half: smooth1(
      all.map(({ a, b, f }) => a.w + (b.w - a.w) * f),
      5 / DS,
      closed,
    ),
    air: all.map(({ a, b }) => a.air && b.air),
    bare: run.map((r) => {
      const rail = runs[r]!.rail ?? 'both'
      return [rail === 'none' || rail === 'right', rail === 'none' || rail === 'left']
    }),
    signs,
  }
  return layPath(part, line, closed, notes, id)
}

/** A place on a path: `s` mm along and `t` mm to the right. */
export const at = (
  path: Path,
  s: number,
  t: number,
  pos: Vector3,
  normal?: Vector3,
  forward?: Vector3,
  side?: Vector3,
) => {
  const { n } = path
  const w = path.closed ? mod(s / path.ds, n) : clamp(s / path.ds, 0, n - 1.0001)
  const i = Math.floor(w) % n
  const j = (i + 1) % n
  const f = w - Math.floor(w)
  pos
    .copy(path.C[i]!)
    .addScaledVector(path.S[i]!, t)
    .multiplyScalar(1 - f)
  pos.addScaledVector(path.C[j]!, f).addScaledVector(path.S[j]!, t * f)
  normal?.copy(path.N[i]!).lerp(path.N[j]!, f).normalize()
  forward?.copy(path.T[i]!).lerp(path.T[j]!, f).normalize()
  side?.copy(path.S[i]!).lerp(path.S[j]!, f).normalize()
  return pos
}
export const index = (path: Path, s: number) =>
  path.closed ? mod(Math.round(s / path.ds), path.n) : clamp(Math.round(s / path.ds), 0, path.n - 1)
