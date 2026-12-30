import type { Biome } from '../../biomes/biome'
import type { Way } from './item'
import { type Mason, hash, type V3 } from './mason'
import { M } from './matter'
import { country } from './style'
import { bench, SEAT } from './trim'
import { bridge, pier, stairs, zigzag } from './ways-bridges'

/*
 * What is drawn by hand: paths, walls, fences and hedges. A line is walked first, step by step, to find out what it meets; then every stretch becomes what it has to be there:
 * cobbles, steps, a bridge, a pier, a flight of stairs up a wall, a gate.
 */

export interface Step {
  x: number
  y: number
  z: number
  /** Along the line. */ s: number
  dry: boolean
  in: number
}
export interface Stretch {
  kind: 'path' | 'bridge' | 'pier' | 'stairs' | 'zigzag'
  from: number
  to: number
}
export interface Course {
  steps: Array<Step>
  stretches: Array<Stretch>
  length: number
  /** Buildings it ends at, and buildings it goes right through. */
  ends: Array<{ id: number; x: number; y: number; first: boolean }>
  through: Array<{ id: number; ax: number; ay: number; bx: number; by: number }>
  /** Where it goes through a wall, or a wall is gone through. */
  gates: Array<{ s: number; w: number; z: number; way: number }>
  /** Corners and meetings of walls. */
  towers: Array<{ x: number; y: number; z: number; r: number; key: string }>
  /** What people walk on: height by step. */
  walk: Array<number>
}
export interface Lay {
  at(x: number, y: number): number
  water(x: number, y: number): number
  inside(x: number, y: number, far: number): { id: number; doors: boolean } | null
  biome(x: number, y: number): Biome
}

export const STEP = 0.28
/** Points by hand, made even and smooth. */
export const even = (pts: Array<number>, step = STEP): Array<[number, number]> => {
  let p: Array<[number, number]> = []
  for (let i = 0; i < pts.length; i += 2) p.push([pts[i]!, pts[i + 1]!])
  if (p.length > 2)
    for (let r = 0; r < 2; r++) {
      const q: Array<[number, number]> = [p[0]!]
      for (let i = 0; i + 1 < p.length; i++) {
        const [a, b] = [p[i]!, p[i + 1]!]
        q.push(
          [a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25],
          [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75],
        )
      }
      q.push(p[p.length - 1]!)
      p = q
    }
  const out: Array<[number, number]> = [p[0]!]
  let left = step
  for (let i = 0; i + 1 < p.length; i++) {
    let [a, b] = [p[i]!, p[i + 1]!]
    let l = Math.hypot(b[0] - a[0], b[1] - a[1])
    while (l >= left) {
      const t = left / l
      a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
      out.push(a)
      l -= left
      left = step
    }
    left -= l
  }
  const [e, f] = [out[out.length - 1]!, p[p.length - 1]!]
  if (Math.hypot(e[0] - f[0], e[1] - f[1]) > step * 0.4) out.push(f)
  return out
}

/** What a line runs over does not change while houses do. */
const measured = new WeakMap<Array<number>, Array<Step>>()
export const survey = (w: Way, lay: Lay): Course => {
  let line = measured.get(w.pts)
  if (!line) {
    line = even(w.pts).map(([x, y], i) => {
      const g = lay.at(x, y)
      const q = lay.water(x, y)
      return { x, y, z: q === q ? q : g, s: i * STEP, dry: !(q === q) && g > -Infinity, in: -1 }
    })
    measured.set(w.pts, line)
  }
  const steps: Array<Step> = line.map((s) => {
    const b = lay.inside(s.x, s.y, 0.02)
    return { ...s, in: b ? b.id : -1 }
  })
  const n = steps.length
  const c: Course = {
    steps,
    stretches: [],
    length: (n - 1) * STEP,
    ends: [],
    through: [],
    gates: [],
    towers: [],
    walk: steps.map((s) => s.z),
  }
  if (w.kind !== 'path') return c
  // Buildings first: a line that ends in one ends at its door, one that comes out again goes through.
  let [a, b] = [0, n - 1]
  while (a < n && steps[a]!.in >= 0) a++
  while (b > a && steps[b]!.in >= 0) b--
  if (a >= n || b - a < 1) return c
  for (const first of [true, false]) {
    const i = first ? a : b
    const s = steps[i]!
    const near = (first ? a > 0 : b < n - 1) ? lay.inside(s.x, s.y, STEP * 1.6) : lay.inside(s.x, s.y, 0.62)
    if (near?.doors) c.ends.push({ id: near.id, x: s.x, y: s.y, first })
  }
  for (let i = a; i < b; i++)
    if (steps[i]!.in >= 0) {
      let j = i
      while (j < b && steps[j]!.in === steps[i]!.in) j++
      c.through.push({ id: steps[i]!.in, ax: steps[i - 1]!.x, ay: steps[i - 1]!.y, bx: steps[j]!.x, by: steps[j]!.y })
      for (let q = i; q < j; q++) {
        const t = (q - i + 1) / (j - i + 1)
        steps[q]!.z = steps[i - 1]!.z * (1 - t) + steps[j]!.z * t
        steps[q]!.dry = true
      }
      i = j
    }
  // Then the ground: as long as one can walk it is a path.
  const can = (i: number, j: number) => steps[j]!.dry && Math.abs(steps[j]!.z - steps[i]!.z) < 0.5
  let from = a
  while (from < b && !steps[from]!.dry) from++
  if (from > a && from < b) c.stretches.push({ kind: 'pier', from: a, to: from })
  let i = from
  const put = (kind: Stretch['kind'], p: number, q: number) => {
    if (q > p) c.stretches.push({ kind, from: p, to: q })
  }
  while (i < b) {
    if (can(i, i + 1)) {
      i++
      continue
    }
    put('path', from, i)
    const z = steps[i]!.z
    // Over there, at about the same height?
    let j = i + 1
    while (
      j <= b &&
      !(steps[j]!.dry && Math.abs(steps[j]!.z - z) < 0.7 + (j - i) * STEP * 0.16 && (j === b || can(j, j + 1)))
    )
      j++
    // Or is there somewhere to stand below, or above?
    let q = i + 1
    while (q < b && !(steps[q]!.dry && can(q, q + 1))) q++
    const flat = steps[q] && steps[q]!.dry && steps[q]!.z > -Infinity
    const wet = steps.slice(i + 1, Math.min(q, b) + 1).some((s) => !s.dry && s.z > -Infinity)
    if (j <= b && (j - i) * STEP < 46) {
      put('bridge', i, j)
      from = i = j
      continue
    }
    if (flat && Math.abs(steps[q]!.z - z) < 60 && (q - i) * STEP < 6 && !wet) {
      const high = Math.abs(steps[q]!.z - z)
      if (high < 4.6) {
        // A flight straight on: it begins far enough out to be walked.
        const run = Math.ceil((high * 1.15) / STEP)
        if (steps[q]!.z < z) {
          let e = Math.min(b, i + run)
          while (e > q && !(steps[e]!.dry && Math.abs(steps[e]!.z - steps[q]!.z) < 0.6)) e--
          put('stairs', i, e)
          from = i = e
        } else {
          const s0 = Math.max(from, i - run)
          const last = c.stretches[c.stretches.length - 1]
          if (last?.kind === 'path' && last.to === i) {
            if (s0 > last.from) last.to = s0
            else c.stretches.pop()
          }
          put('stairs', s0, q)
          from = i = q
        }
      } else {
        put('zigzag', i, q)
        from = i = q
      }
      continue
    }
    // Nothing but water, or nothing at all: as far as it was drawn, on piles.
    let e = i
    while (e < b && steps[e + 1]!.z > -Infinity && Math.abs(steps[e + 1]!.z - z) < 3 && !steps[e + 1]!.dry) e++
    if (e > i) put('pier', i, e)
    from = i = b
  }
  put('path', from, b)
  // How high one walks.
  for (const s of c.stretches) {
    const [p, q] = [steps[s.from]!, steps[s.to]!]
    const m = s.to - s.from
    if (s.kind === 'path') {
      for (let e = s.from; e <= s.to; e++) c.walk[e] = steps[e]!.z + 0.05
      continue
    }
    for (let e = s.from; e <= s.to; e++) {
      const t = (e - s.from) / m
      c.walk[e] =
        s.kind === 'pier'
          ? Math.max(p.dry ? p.z : q.z, steps[Math.min(s.to, s.from + 1)]!.z + 0.2)
          : p.z + (q.z - p.z) * t + 0.06 + (s.kind === 'bridge' ? arched(m * STEP) * 4 * t * (1 - t) : 0)
    }
  }
  return c
}
/** How far a bridge rises in its middle. */
const arched = (l: number) => (l < 9 ? Math.min(0.7, l * 0.13) : Math.min(0.9, l * 0.03))

const STONES = ['#a69c8a', '#b0a48e', '#9a9488']
const tone = (b: Biome) =>
  (
    ({
      desert: '#c9ad82',
      savanna: '#b89a70',
      coast: '#c2b596',
      tundra: '#a7a8aa',
      volcano: '#77706c',
      highland: '#9a978c',
      glow: '#8a90a0',
      swarf: '#8f8f92',
    }) as Partial<Record<Biome, string>>
  )[b] ?? '#a99c86'

/** Which way the line goes at a step. */
export const dirAt = (s: Array<Step>, i: number): [number, number] => {
  const [a, b] = [s[Math.max(0, i - 1)]!, s[Math.min(s.length - 1, i + 1)]!]
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1
  return [(b.x - a.x) / l, (b.y - a.y) / l]
}

export const path = (k: Mason, w: Way, c: Course, lay: Lay) => {
  const { steps } = c
  const lift = 0.045 + (w.id % 5) * 0.005
  const g = (n: number) => hash(w.seed, n)
  const half = w.w / 2
  for (const [si, s] of c.stretches.entries()) {
    if (s.kind === 'bridge') {
      bridge(k, w, c, s, lay)
      continue
    }
    if (s.kind === 'pier') {
      pier(k, w, c, s)
      continue
    }
    if (s.kind === 'stairs') {
      stairs(k, w, c, s)
      continue
    }
    if (s.kind === 'zigzag') {
      zigzag(k, w, c, s, lay)
      continue
    }
    // Cobbles, a hand wide at the edge more or less, and steps where it is steep.
    const biome = lay.biome(steps[s.from]!.x, steps[s.from]!.y)
    const color = tone(biome)
    const wild =
      biome === 'jungle' || biome === 'swamp' || biome === 'redwood' || biome === 'savanna' || biome === 'desert'
    const code = wild ? M.gravel : M.cobble
    const side = (i: number, q: number): V3 => {
      const p = steps[i]!
      const d = dirAt(steps, i)
      const e =
        half *
        (1 + (hash(Math.round(i / 2) + (q > 0 ? 50 : 0), w.seed) - 0.5) * 0.24) *
        (i === s.from || i === s.to ? 0.86 : 1)
      const [x, y] = [p.x - d[1] * q * e, p.y + d[0] * q * e]
      const h = lay.at(x, y)
      return [x, y, (Math.abs(h - p.z) < 0.5 ? h : p.z) + lift - Math.abs(q) ** 4 * 0.05]
    }
    const rows = [-1, -0.55, 0, 0.55, 1]
    for (let i = s.from; i < s.to; i++) {
      const [p, q] = [steps[i]!, steps[i + 1]!]
      if (i % 4 === 0 || i === s.from) k.piece(`p${si}${Math.floor(i / 4)}`, p.x, p.y, p.z, (i - s.from) * 0.012)
      const grade = Math.abs(q.z - p.z) / STEP
      if (grade > 0.42) {
        // Steps: stones laid across.
        const m = Math.max(1, Math.round(Math.abs(q.z - p.z) / 0.11))
        const d = dirAt(steps, i)
        for (let e = 0; e < m; e++) {
          const t = (e + 0.5) / m
          const z = Math.max(p.z, q.z) - (Math.abs(q.z - p.z) * (q.z > p.z ? m - 1 - e : e)) / m
          k.of(M.ashlar, color, 0.86 + 0.25 * hash(i * 3 + e, w.seed))
          k.at(
            p.x + (q.x - p.x) * t,
            p.y + (q.y - p.y) * t,
            z - 0.28,
            Math.atan2(d[1], d[0]) + (hash(i + e, 5) - 0.5) * 0.08,
            () => k.box(0, 0, 0, STEP / m + 0.07, w.w * (0.94 + 0.1 * hash(i + e, 7)), 0.33),
          )
        }
        continue
      }
      k.of(code, color)
      const v = i * STEP
      for (let r = 0; r + 1 < rows.length; r++) {
        const [a, b, e, f] = [
          side(i, rows[r + 1]!),
          side(i, rows[r]!),
          side(i + 1, rows[r]!),
          side(i + 1, rows[r + 1]!),
        ]
        k.quad(
          b,
          e,
          f,
          a,
          [rows[r]! * half, v, rows[r]! * half, v + STEP, rows[r + 1]! * half, v + STEP, rows[r + 1]! * half, v],
          [0, 0, 1],
        )
      }
      // Stones along the edge, and what grows between them.
      if (!k.coarse)
        for (const e of [-1, 1]) {
          const r = hash(i * 7 + e, w.seed)
          const [x, y, z] = side(i, e * 1.02)
          if (r < 0.3)
            k.of(M.stone, STONES[i % 3]!).ball(x, y, z - 0.01, 0.07 + r * 0.12, 0.06 + r * 0.1, 0.05, 0.5, i, 5)
          else if (r > 0.86) k.leaves(x, y, z + 0.02, 0.09, 0.09, 0.06, 9, 0.055, i + w.seed, country(biome).green)
        }
    }
    // Light every so often, a place to sit, and somebody's flowers.
    const every = 21
    for (let i = s.from + 8 + Math.floor(g(1) * 6); i < s.to - 4; i += every) {
      const e = (Math.floor(i / every) + w.id) % 2 ? 1 : -1
      const p = steps[i]!
      const d = dirAt(steps, i)
      const [x, y] = [p.x - d[1] * e * (half + 0.17), p.y + d[0] * e * (half + 0.17)]
      const h = lay.at(x, y)
      if (Math.abs(h - p.z) > 0.3 || lay.inside(x, y, 0.2) || lay.water(x, y) === lay.water(x, y)) continue
      k.piece(`pl${si}${Math.floor(i / every)}`, x, y, h, 0.25, true)
      lantern(k, x, y, h, Math.atan2(d[1], d[0]) + (e > 0 ? -Math.PI / 2 : Math.PI / 2))
      const r = hash(i, w.seed + 3)
      const [bx, by] = [p.x + d[0] * 0.75 + d[1] * e * (half + 0.24), p.y + d[1] * 0.75 - d[0] * e * (half + 0.24)]
      if (r < 0.5 && Math.abs(lay.at(bx, by) - p.z) < 0.2 && !lay.inside(bx, by, 0.35)) {
        k.piece(`pb${si}${Math.floor(i / every)}`, bx, by, p.z, 0.35)
        bench(k, bx, by, lay.at(bx, by), Math.atan2(d[1], d[0]) + (e > 0 ? Math.PI : 0))
        k.mark('seat', [bx, by, lay.at(bx, by) + SEAT], Math.atan2(d[1], d[0]) + (e > 0 ? Math.PI : 0))
      }
    }
  }
}

/** A post with a light on an arm. */
export const lantern = (k: Mason, x: number, y: number, z: number, turn: number, h = 0.95) =>
  k.at(x, y, z, turn, () => {
    k.of(M.wood, '#4e3b2c').box(0, 0, -0.1, 0.065, 0.065, h + 0.1, 0.2)
    k.on([0, 0, h - 0.18], [0, 1, 0], [-1, 0, 0], [0, 0, 1], () => {
      k.of(M.metal, '#2b2b2d').bar([0, 0, 0.14], [0, -0.19, 0.14], 0.018)
      k.box(0, -0.17, 0.09, 0.085, 0.085, 0.018, 0.5).box(0, -0.17, -0.04, 0.07, 0.07, 0.014)
      k.of(M.lamp, '#ffb45e').box(0, -0.17, -0.026, 0.055, 0.055, 0.115, -0.15)
      k.mark('lamp', [0, -0.17, 0.03])
    })
  })
