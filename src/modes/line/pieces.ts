import { flip } from './base'
import { or } from '../../core/must'
import {
  cellAt,
  contours,
  distances,
  even,
  type Flat,
  flats,
  ground,
  type Line,
  mix,
  NONE,
  type Sheet,
  solid,
} from './terrain'

/*
 * What a road can be made of on one part. Curves follow what is there: the foot of a wall or post, the crest of a wall or
 * the rim of a hole, a ledge bolted to the side of either, a turn round a pin, a way through a window. Links go from one to
 * the next without a corner: straight lines that touch both, over whatever is in between, or from a crest onto its ledge.
 */

type Kind = 'foot' | 'crest' | 'ledge' | 'pin' | 'gate' | 'helix'
export interface Curve {
  id: number
  kind: Kind
  /** Level it is on; a ledge starts there and goes down. */
  z: number
  pts: Line
  tan: Line
  closed: boolean
  /** 1 where a road can be. */
  ok: Uint8Array
  /** How far down a ledge can go. */
  low: Float32Array | null
  /** Heights where a ledge can be joined. */
  stops: Array<number>
  /** The wall is inside the bend, as round a post; or outside, as in a pocket. */
  boss: boolean
  c: [number, number]
  /** Mean distance to the middle in u, and 1 for a circle. */
  r: number
  round: number
  /** The ledge below a crest and the crest above a ledge: which sample is nearest, or -1. */
  pair: { curve: number; near: Int32Array } | null
  /** A way through that was drilled for the road: the part has none of its own. */
  bored?: boolean
}
export type Span = 'level' | 'bridge' | 'ramp' | 'fall' | 'blend' | 'hump'
export interface Link {
  /** Curve and sample it leaves from and arrives at, with the way round each. */
  a: number
  b: number
  i: number
  j: number
  da: 1 | -1
  db: 1 | -1
  za: number
  zb: number
  len: number
  kind: Span
  /** Longest stretch with nothing close under it, and how deep that is, in u. */
  gap: number
  deep: number
}
export interface Kit {
  s: Sheet
  u: number
  /** Between samples of a curve. */
  h: number
  levels: Array<number>
  flats: Array<Flat>
  of: Int32Array
  curves: Array<Curve>
  /** By oriented curve: id * 2 + (backwards ? 1 : 0). */
  links: Array<Array<Link>>
}

/** The head room a road needs, and how steep it may be. */
const HEAD = 1.75
export const STEEP = 0.34
/** From a wall to the middle of a road beside it, and from an edge. */
const BESIDE = 0.8
const SQUEEZE = 0.63
const INSET = 0.64
const HANG = 0.72

const bend = (pts: Line, closed: boolean): Line =>
  pts.map((_, i) => {
    const N = pts.length
    const [a, b] = closed
      ? [pts[(i + N - 1) % N]!, pts[(i + 1) % N]!]
      : [pts[Math.max(0, i - 1)]!, pts[Math.min(N - 1, i + 1)]!]
    const l = or(Math.hypot(b[0] - a[0], b[1] - a[1]), 1)
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
  })

/** Runs of 1 shorter than `least` are not worth having; gaps shorter than `most` are bridged. */
const tidy = (ok: Uint8Array, closed: boolean, least: number, most: number) => {
  const N = ok.length
  const pass = (v: number, max: number) => {
    let start = 0
    if (closed) {
      while (start < N && ok[start] === v) {
        start++
      }
      if (start === N) {
        return
      }
    }
    for (let i = 0; i < N;) {
      const k = (start + i) % N
      if (ok[k] !== v) {
        i++
        continue
      }
      let n = 0
      while (i + n < N && ok[(start + i + n) % N] === v) {
        n++
      }
      const inner = closed || (i > 0 && i + n < N)
      if (n < max && (inner || v === 1)) {
        for (let q = 0; q < n; q++) {
          ok[(start + i + q) % N] = 1 - v
        }
      }
      i += n
    }
  }
  pass(0, most)
  pass(1, least)
}

export const gather = (s: Sheet, u: number, r: () => number): Kit => {
  const { nx, ny, g } = s
  const total = nx * ny
  const h = 0.25 * u
  const { list, of } = flats(s, 2.2 * u * u)
  const levels: Array<number> = []
  for (const f of [...list].sort((a, b) => b.area - a.area)) {
    if (levels.length < 9 && f.half > 0.24 * u && levels.every((z) => Math.abs(z - f.z) > 0.3 * u)) {
      levels.push(f.z)
    }
  }
  levels.sort((a, b) => b - a)
  const curves: Array<Curve> = []
  const add = (
    kind: Kind,
    z: number,
    line: Line,
    closed: boolean,
    test: (x: number, y: number, i: number) => boolean,
    low: Float32Array | null,
    soft: number,
    boss?: boolean,
  ) => {
    const pts = neat(low ? line : even(line, h, closed, soft), closed, u)
    if (pts.length < 10) {
      return null
    }
    const ok = Uint8Array.from(pts, ([x, y], i) => (test(x, y, i) ? 1 : 0))
    tidy(ok, closed, 8, 3)
    if (!ok.some((x) => x)) {
      return null
    }
    let [cx, cy, area, len] = [0, 0, 0, 0]
    pts.forEach(([x, y], i) => {
      const q = pts[(i + 1) % pts.length]!
      cx += x / pts.length
      cy += y / pts.length
      area += (x * q[1] - q[0] * y) / 2
      if (closed || i + 1 < pts.length) {
        len += Math.hypot(q[0] - x, q[1] - y)
      }
    })
    let mean = 0
    for (const [x, y] of pts) {
      mean += Math.hypot(x - cx, y - cy) / pts.length / u
    }
    const c: Curve = {
      id: curves.length,
      kind,
      z,
      pts,
      tan: bend(pts, closed),
      closed,
      ok,
      low,
      stops: [z],
      boss: boss ?? area < 0,
      c: [cx, cy],
      r: mean,
      round: closed ? Math.min(1, (4 * Math.PI * Math.abs(area)) / (len * len)) : 0,
      pair: null,
    }
    curves.push(c)
    return c
  }
  const shut = (l: Line) =>
    l.length > 3 && Math.hypot(l[0]![0] - l[l.length - 1]![0], l[0]![1] - l[l.length - 1]![1]) < g * 1.5

  const gates = doors(s, u)
  const own = gates.length
  // Next to nothing to go round or through: drill it.
  if (own === 0 && s.round === 0 && !holed(s, u) && list.filter((f) => f.half > 0.24 * u).length < 3) {
    gates.push(...drill(s, u, levels[0]!))
  }
  const up = new Uint8Array(total)
  const down = new Uint8Array(total)
  const under = new Uint8Array(total)
  for (const z of levels) {
    const base = new Float32Array(total)
    for (let k = 0; k < total; k++) {
      up[k] = solid(s, k, z + 0.15 * u, z + HEAD * u) ? 1 : 0
      base[k] = ground(s, k, z + 0.12 * u)
      down[k] = (up[k] ?? 0) === 0 && base[k]! < z - 0.35 * u ? 1 : 0
      under[k] = solid(s, k, z - 0.9 * u, z - 0.12 * u) ? 1 : 0
    }
    const dUp = distances(up, nx, ny, g)
    const dDown = distances(down, nx, ny, g)
    const dUnder = distances(under, nx, ny, g)
    const here = (x: number, y: number) => {
      const k = cellAt(s, x, y)
      return k >= 0 && (up[k] ?? 0) === 0 && (down[k] ?? 0) === 0
    }
    const half = 0.5 * g
    // Along the foot of whatever stands on this level.
    for (const line of contours(s, dUp, BESIDE * u + half)) {
      add('foot', z, line, shut(line), here, null, 12)
    }
    // Down the middle of a gap that only just has room for a road, as between two teeth.
    for (const line of contours(s, dUp, SQUEEZE * u + half)) {
      const tight = (x: number, y: number) => {
        let most = 0
        for (let a = 0; a < 8; a++) {
          most = Math.max(most, mix(s, dUp, x + Math.cos(a * 0.7854) * 0.5 * u, y + Math.sin(a * 0.7854) * 0.5 * u))
        }
        return most < 0.98 * u
      }
      add('foot', z, line, shut(line), (x, y) => here(x, y) && tight(x, y), null, 12)
    }
    // Along the edge of each thing that is lower; in the middle where a wall is too thin for that.
    const drops = areas(down, nx, ny, (0.8 * u * u) / (g * g)).slice(0, 14)
    const other = new Uint8Array(total)
    for (const drop of drops) {
      other.set(down)
      const self = new Uint8Array(total)
      for (const k of drop) {
        ;[self[k], other[k]] = [1, 0]
      }
      const mine = distances(self, nx, ny, g)
      const rest = distances(other, nx, ny, g)
      const f = new Float32Array(total)
      for (let k = 0; k < total; k++) {
        f[k] = mine[k]! - half - Math.min(INSET * u, Math.max(0.3 * g, (mine[k]! + rest[k]! - g) / 2))
      }
      for (const line of contours(s, f, 0)) {
        add(
          'crest',
          z,
          line,
          shut(line),
          (x, y) => here(x, y) && mix(s, dUp, x, y) > 0.62 * u && mix(s, mine, x, y) + mix(s, rest, x, y) > 0.5 * u,
          null,
          12,
        )
      }
    }
    // Bolted to the side of it.
    for (const raw of contours(s, dUnder, HANG * u + half)) {
      const closed = shut(raw)
      const line = even(raw, h, closed, 12)
      const low = new Float32Array(line.length).fill(1e9)
      const c = add(
        'ledge',
        z,
        line,
        closed,
        (x, y, i) => {
          if (mix(s, dUp, x, y) < 0.62 * u) {
            return false
          }
          const k = cellAt(s, x, y)
          // The wall beside it: straight back to the metal.
          const e = g
          const [gx, gy] = [
            mix(s, dUnder, x + e, y) - mix(s, dUnder, x - e, y),
            mix(s, dUnder, x, y + e) - mix(s, dUnder, x, y - e),
          ]
          const l = or(Math.hypot(gx, gy), 1)
          const far = mix(s, dUnder, x, y) + g * 0.8
          const w = cellAt(s, x - (gx / l) * far, y - (gy / l) * far)
          if (w < 0) {
            return false
          }
          let end = NONE
          for (let q = s.from[w]!; q < s.from[w + 1]!; q++) {
            if (s.hi[q]! > z - 0.6 * u && s.lo[q]! < z - 0.5 * u) {
              end = s.lo[q]!
            }
          }
          if (end === NONE) {
            return false
          }
          const floor = k < 0 ? NONE : ground(s, k, z + 0.1 * u)
          low[i] = Math.max(floor, end + 0.35 * u)
          return low[i] < z - 1.2 * u
        },
        low,
        0,
      )
      let end = 1e9
      for (let i = 0; i < line.length; i++) {
        if ((c?.ok[i] ?? 0) !== 0) {
          end = Math.min(end, low[i]!)
        }
      }
      // Down a tall wall there is somewhere to stop on the way, and at the bottom.
      const steps =
        z - end > 4 * u
          ? [
              end + 0.05 * u,
              ...Array.from(
                { length: Math.min(6, Math.floor((z - end) / (3.2 * u))) },
                (_, i) => z - (i + 1) * 3.2 * u,
              ),
            ]
          : []
      if (c) {
        c.stops = [...levels, ...gates.map((d) => d.z), ...steps].filter(
          (q, i, all) => q <= z + 1e-6 && all.findIndex((o) => Math.abs(o - q) < 0.05 * u) === i,
        )
      }
    }
    // Turns where there is nothing to turn round.
    const spots: Array<{ x: number; y: number; R: number; v: number }> = []
    for (let q = 0; q < 1400 && spots.length < 260; q++) {
      const k = Math.floor(r() * total)
      const R = (1.4 + r() * r() * 1.3) * u
      if ((up[k] ?? 0) !== 0 || (down[k] ?? 0) !== 0 || dUp[k]! < R + 0.9 * u || dDown[k]! < R + 0.75 * u) {
        continue
      }
      spots.push({
        x: s.x0 + ((k % nx) + 0.5) * g,
        y: s.y0 + (Math.floor(k / nx) + 0.5) * g,
        R,
        v: Math.min(dUp[k]!, dDown[k]!) - R,
      })
    }
    spots.sort((a, b) => a.v - b.v)
    const pins: typeof spots = []
    for (const p of spots) {
      if (pins.length < 16 && pins.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > 2.2 * u)) {
        pins.push(p)
      }
    }
    for (const p of pins) {
      add('pin', z, circle(p.x, p.y, p.R, h), true, here, null, 0, true)
    }
  }
  // Through a wall, and the turns in front of it and behind it.
  for (const [n, { x, y, ax, ay, z, len }] of gates.entries()) {
    const line = Array.from(
      { length: Math.max(10, Math.round((len + 1.6 * u) / h)) },
      (_, i, all = Math.max(10, Math.round((len + 1.6 * u) / h)) - 1) => {
        const d = (i / all - 0.5) * (len + 1.6 * u)
        return [x + ax * d, y + ay * d] satisfies [number, number]
      },
    )
    const c = add('gate', z, line, false, () => true, null, 0, false)
    if (c) {
      c.bored = n >= own
    }
    for (const e of [-1, 1]) {
      for (const side of [-1, 1]) {
        for (const R of [1.3 * u, 1.9 * u]) {
          for (const d of [len / 2 + HANG * u - R, len / 2 + 1.1 * u, len / 2 + 2.6 * u]) {
            const [cx, cy] = [x + ax * e * d - ay * side * R, y + ay * e * d + ax * side * R]
            add(
              'pin',
              z,
              circle(cx, cy, R, h),
              true,
              (px, py) => {
                const l = Math.hypot(px - cx, py - cy)
                return free(s, px, py, z, -(py - cy) / l, (px - cx) / l, u)
              },
              null,
              0,
              true,
            )
          }
        }
      }
    }
  }
  // Round and round a shaft.
  if (s.round !== 0) {
    for (const f of list) {
      const xs = f.cells.map((k) => k % nx)
      const [x0, x1] = [s.x0 + Math.min(...xs) * g + 0.75 * u, s.x0 + (Math.max(...xs) + 1) * g - 0.75 * u]
      if (x1 - x0 < 2.5 * u || f.area < 6 * u * u) {
        continue
      }
      const wide = ny * g
      // Round a thin end, on its thread, turn lies next to turn until it runs out.
      const thin = f.z < s.round / Math.PI / 4
      for (const pitch of thin ? [1.45 * u, 1.9 * u] : [3.1 * u, 4.2 * u]) {
        for (const way of [1, -1]) {
          const rise = (pitch * way) / s.round
          for (let from = -Math.abs(rise) * wide; from < x1 - x0; from += 1.6 * u) {
            const line: Line = []
            for (let y = 0; y < wide; y += h) {
              const x = way > 0 ? x0 + from + rise * y : x1 - from + rise * y
              if (x >= x0 && x <= x1) {
                line.push([x, y])
              }
            }
            if (line.length * h > 6 * u) {
              add(
                'helix',
                f.z,
                line,
                false,
                (x, y) => of[cellAt(s, x, y)] === f.id && free(s, x, y, f.z, 0, 1, u),
                null,
                0,
                false,
              )
            }
          }
        }
      }
    }
  }
  for (const c of curves) {
    if (c.kind === 'crest') {
      marry(
        c,
        curves.filter((o) => o.kind === 'ledge' && o.z === c.z),
        u,
      )
    }
  }
  const kit: Kit = { s, u, h, levels, flats: list, of, curves, links: [] }
  kit.links = connect(kit)
  return kit
}
/** What is nearly a circle is one. */
const neat = (pts: Line, closed: boolean, u: number): Line => {
  if (!closed) {
    return pts
  }
  const n = pts.length
  const mid = (e: 0 | 1) => (Math.min(...pts.map((p) => p[e])) + Math.max(...pts.map((p) => p[e]))) / 2
  const [cx, cy] = [mid(0), mid(1)]
  const far = pts.map(([x, y]) => Math.hypot(x - cx, y - cy))
  const R = far.reduce((a, b) => a + b, 0) / n
  if (far.some((d) => Math.abs(d - R) > Math.max(0.03 * R, 0.16 * u))) {
    return pts
  }
  const [a0, way] = [
    Math.atan2(pts[0]![1] - cy, pts[0]![0] - cx),
    pts.reduce((a, [x, y], i) => a + x * pts[(i + 1) % n]![1] - pts[(i + 1) % n]![0] * y, 0) > 0 ? 1 : -1,
  ]
  return pts.map((_, i) => [
    cx + Math.cos(a0 + (way * i * Math.PI * 2) / n) * R,
    cy + Math.sin(a0 + (way * i * Math.PI * 2) / n) * R,
  ])
}
interface Door {
  x: number
  y: number
  ax: number
  ay: number
  z: number
  len: number
}
/** Holes and windows one can walk through: something overhead, open at both ends. */
const doors = (s: Sheet, u: number): Array<Door> => {
  const { nx, ny, g } = s
  const sill = new Float32Array(nx * ny).fill(NONE)
  for (let k = 0; k < nx * ny; k++) {
    for (let i = s.from[k]!; i + 1 < s.from[k + 1]!; i++) {
      if (s.lo[i]! - s.hi[i + 1]! > 1.5 * u) {
        sill[k] = s.hi[i + 1]!
      }
    }
  }
  const seen = new Uint8Array(nx * ny)
  const out: Array<Door> = []
  for (let k0 = 0; k0 < sill.length; k0++) {
    if ((seen[k0] ?? 0) !== 0 || sill[k0] === NONE) {
      continue
    }
    const cells = [k0]
    seen[k0] = 1
    for (let q = 0; q < cells.length; q++) {
      for (const m of [cells[q]! - 1, cells[q]! + 1, cells[q]! - nx, cells[q]! + nx]) {
        if (
          m >= 0 &&
          m < sill.length &&
          (seen[m] ?? 0) === 0 &&
          sill[m]! > NONE &&
          Math.abs(sill[m]! - sill[cells[q]!]!) < g * 2
        ) {
          seen[m] = 1
          cells.push(m)
        }
      }
    }
    if (cells.length * g * g < 0.6 * u * u) {
      continue
    }
    const [cx, cy] = [
      cells.reduce((a, k) => a + (k % nx), 0) / cells.length,
      cells.reduce((a, k) => a + Math.floor(k / nx), 0) / cells.length,
    ]
    const [x, y] = [s.x0 + (cx + 0.5) * g, s.y0 + (cy + 0.5) * g]
    let best: Door | null = null
    for (let a = 0; a < 12; a++) {
      const [ax, ay] = [Math.cos((a * Math.PI) / 12), Math.sin((a * Math.PI) / 12)]
      const covered = (d: number, e: number) => {
        const k = cellAt(s, x + ax * d - ay * e, y + ay * d + ax * e)
        return k >= 0 && sill[k]! > NONE ? sill[k] : null
      }
      if (covered(0, 0) === null) {
        continue
      }
      let [lo, hi] = [0, 0]
      while (covered(lo, 0) !== null && lo > -40 * u) {
        lo -= g
      }
      while (covered(hi, 0) !== null && hi < 40 * u) {
        hi += g
      }
      const len = hi - lo
      if (best && best.len <= len) {
        continue
      }
      // High enough that both shoulders are on the sill.
      let z = NONE
      for (let d = lo + g; d < hi; d += g) {
        for (const e of [-0.5, 0, 0.5]) {
          z = Math.max(z, covered(d, e * u) ?? NONE)
        }
      }
      z += 0.02 * u
      const mid = (lo + hi) / 2
      let good = true
      for (let d = -len / 2 - 1.3 * u; d <= len / 2 + 1.3 * u && good; d += 0.35 * u) {
        good = free(s, x + ax * (mid + d), y + ay * (mid + d), z, ax, ay, u)
      }
      if (good) {
        best = { x: x + ax * mid, y: y + ay * mid, ax, ay, z, len }
      }
    }
    if (best) {
      out.push(best)
    }
  }
  return out.slice(0, 10)
}

/** Whether there is a hole right through it. */
const holed = (s: Sheet, u: number) => {
  const none = Uint8Array.from(s.top, (z) => (z > NONE ? 0 : 1))
  return areas(none, s.nx, s.ny, (0.5 * u * u) / (s.g * s.g)).length > 1
}
/** Straight through solid metal from one outer wall to the other, a few places and heights. */
const drill = (s: Sheet, u: number, top: number): Array<Door> => {
  const { nx, ny, g } = s
  let [x0, x1, y0, y1, low] = [1e9, -1e9, 1e9, -1e9, 1e9]
  for (let k = 0; k < nx * ny; k++) {
    if (s.top[k]! > NONE) {
      ;[x0, x1, y0, y1] = [
        Math.min(x0, k % nx),
        Math.max(x1, k % nx),
        Math.min(y0, Math.floor(k / nx)),
        Math.max(y1, Math.floor(k / nx)),
      ]
      low = Math.min(low, s.lo[s.from[k + 1]! - 1]!)
    }
  }
  const out: Array<Door> = []
  for (let z = top - 3.1 * u, n = 0; z > low + 0.4 * u && n < 4; z -= 3.1 * u, n++) {
    for (const f of [0.5, 0.27, 0.73]) {
      for (const [ax, ay] of [
        [1, 0],
        [0, 1],
      ] as const) {
        const [a, b] = ax !== 0 ? [x0, x1] : [y0, y1]
        const across = ax !== 0 ? s.y0 + (y0 + (y1 - y0) * f) * g : s.x0 + (x0 + (x1 - x0) * f) * g
        const at = (d: number, e: number) => cellAt(s, ax !== 0 ? d : across + e, ax !== 0 ? across + e : d)
        const metal = (d: number) =>
          [-0.8, 0, 0.8].every((e) => {
            const k = at(d, e * u)
            if (k < 0) {
              return false
            }
            for (let q = s.from[k]!; q < s.from[k + 1]!; q++) {
              if (s.lo[q]! < z - 0.25 * u && s.hi[q]! > z + 2 * u) {
                return true
              }
            }
            return false
          })
        let [from, to] = [(ax !== 0 ? s.x0 : s.y0) + (a + 0.5) * g, (ax !== 0 ? s.x0 : s.y0) + (b + 0.5) * g]
        while (from < to && !metal(from)) {
          from += g
        }
        while (to > from && !metal(to)) {
          to -= g
        }
        const len = to - from + g
        if (len < 4 * u || len > 24 * u) {
          continue
        }
        let good = true
        for (let d = from; d <= to && good; d += g) {
          good = metal(d)
        }
        const mid = (from + to) / 2
        const [x, y] = ax !== 0 ? [mid, across] : [across, mid]
        for (const e of [-1, 1]) {
          for (let d = len / 2 + 0.4 * u; d < len / 2 + 2.6 * u && good; d += 0.4 * u) {
            good = free(s, x + ax * e * d, y + ay * e * d, z, ax, ay, u)
          }
        }
        if (good) {
          out.push({ x, y, ax, ay, z, len })
        }
      }
    }
  }
  return out.slice(0, 14)
}

/** Patches of marked cells, the largest first. */
const areas = (mark: Uint8Array, nx: number, ny: number, least: number) => {
  const seen = new Uint8Array(nx * ny)
  const out: Array<Array<number>> = []
  for (let i = 0; i < seen.length; i++) {
    if ((seen[i] ?? 0) !== 0 || (mark[i] ?? 0) === 0) {
      continue
    }
    const cells = [i]
    seen[i] = 1
    for (let q = 0; q < cells.length; q++) {
      const k = cells[q]!
      const x = k % nx
      for (const m of [x > 0 ? k - 1 : -1, x < nx - 1 ? k + 1 : -1, k - nx, k + nx]) {
        if (m >= 0 && m < seen.length && (seen[m] ?? 0) === 0 && (mark[m] ?? 0) !== 0) {
          seen[m] = 1
          cells.push(m)
        }
      }
    }
    if (cells.length >= least) {
      out.push(cells)
    }
  }
  return out.sort((a, b) => b.length - a.length)
}
const circle = (x: number, y: number, R: number, h: number): Line => {
  const n = Math.max(12, Math.round((Math.PI * 2 * R) / h))
  return Array.from({ length: n }, (_, i) => [
    x + Math.cos((i / n) * Math.PI * 2) * R,
    y + Math.sin((i / n) * Math.PI * 2) * R,
  ])
}
/** Finds the ledge under each bit of a crest. */
const marry = (c: Curve, ledges: Array<Curve>, u: number) => {
  let [best, most] = [null as Curve | null, 0]
  let near = new Int32Array(0)
  for (const l of ledges) {
    let n = 0
    const at = Int32Array.from(c.pts, ([x, y], i) => {
      if ((c.ok[i] ?? 0) === 0) {
        return -1
      }
      let [k, d] = [-1, 1.75 * u]
      for (let j = 0; j < l.pts.length; j++) {
        if ((l.ok[j] ?? 0) === 0) {
          continue
        }
        const e = Math.hypot(l.pts[j]![0] - x, l.pts[j]![1] - y)
        if (e < d) {
          ;[k, d] = [j, e]
        }
      }
      if (k >= 0) {
        n++
      }
      return k
    })
    // One crest can be over two walls: the longer stretch wins, the ledges find their own way back.
    if (n > most) {
      ;[best, most, near] = [l, n, at]
    }
    if (n > 8) {
      const back = new Int32Array(l.pts.length).fill(-1)
      at.forEach((j, i) => j >= 0 && (back[j] = i))
      const first = back.slice()
      for (let j = 0; j < back.length; j++) {
        if (first[j]! < 0) {
          for (const e of [1, -1, 2, -2, 3, -3]) {
            const q = first[(j + e + back.length) % back.length]!
            if (q < 0) {
              continue
            }
            back[j] = q
            break
          }
        }
      }
      if (!l.pair || back.filter((x) => x >= 0).length > l.pair.near.filter((x) => x >= 0).length) {
        l.pair = { curve: c.id, near: back }
      }
    }
  }
  if (best && most > 8) {
    c.pair = { curve: best.id, near }
  }
}

/** Whether a road fits at a place: nothing in the way of it or of those who walk on it. */
export const free = (s: Sheet, x: number, y: number, z: number, tx: number, ty: number, u: number) => {
  for (const e of [0, -0.58, 0.58]) {
    const k = cellAt(s, x - ty * e * u, y + tx * e * u)
    if (k >= 0 && solid(s, k, z + 0.13 * u, z + HEAD * u)) {
      return false
    }
  }
  return true
}
export interface Run {
  kind: Span
  z: Array<number>
  gap: number
  deep: number
  /** Where it goes straight down, as a share of the way. */ drop: number
}
/** A straight line from one height to another: level, over a gap, up a ramp, or straight down a wall. */
export const span = (
  s: Sheet,
  u: number,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
): Run | null => {
  const len = Math.hypot(x1 - x0, y1 - y0)
  const n = Math.max(2, Math.ceil(len / (0.3 * u)))
  const [tx, ty] = [(x1 - x0) / (len !== 0 ? len : 1), (y1 - y0) / (len !== 0 ? len : 1)]
  const least = Math.min(z0, z1)
  const base: Array<number> = []
  for (let i = 0; i <= n; i++) {
    const [x, y] = [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]
    let b = NONE
    for (const e of [0, -0.4, 0.4]) {
      const k = cellAt(s, x - ty * e * u, y + tx * e * u)
      if (k >= 0) {
        b = Math.max(b, ground(s, k, Math.max(z0, z1) + 0.12 * u))
      }
    }
    base.push(b)
  }
  const dz = Math.abs(z1 - z0)
  // As low as the ground and the slope allow, but never down into a gap.
  const step = (len / n) * STEEP
  const z = base.map((b) => Math.max(b, least))
  ;[z[0], z[n]] = [z0, z1]
  if (dz > 0.05 * u) {
    for (let i = 1; i <= n; i++) {
      z[i] = Math.max(z[i]!, z[i - 1]! - step)
    }
    for (let i = n - 1; i >= 0; i--) {
      z[i] = Math.max(z[i]!, z[i + 1]! - step)
    }
    if (z[0] > z0 + 0.12 * u || z[n] > z1 + 0.12 * u) {
      return fall(s, u, x0, y0, z0, x1, y1, z1, base)
    }
  }
  let [gap, deep, run] = [0, 0, 0]
  for (let i = 0; i <= n; i++) {
    const t = i / n
    if (z[i]! > Math.max(z0, z1) + 0.12 * u || !free(s, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z[i]!, tx, ty, u)) {
      return null
    }
    const d = z[i]! - base[i]!
    if (d > 0.5 * u) {
      run += len / n
      gap = Math.max(gap, run)
      deep = Math.max(deep, Math.min(30 * u, d))
    } else {
      run = 0
    }
  }
  return { kind: dz > 0.3 * u ? 'ramp' : gap > 1.2 * u ? 'bridge' : 'level', z, gap: gap / u, deep: deep / u, drop: 0 }
}
/** Over the edge and straight down (or up): only square to the wall, and once. */
const fall = (
  s: Sheet,
  u: number,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  base: Array<number>,
): Run | null => {
  const h = Math.abs(z1 - z0)
  const n = base.length - 1
  const len = Math.hypot(x1 - x0, y1 - y0)
  if (h < 1 * u || h > 11 * u || len < 3 * u) {
    return null
  }
  const [hi, lo] = [Math.max(z0, z1), Math.min(z0, z1)]
  let at = -1
  for (let i = 0; i <= n; i++) {
    const above = Math.abs(base[i]! - hi) < 0.15 * u
    const below = Math.abs(base[i]! - lo) < 0.15 * u
    if (!above && !below) {
      return null
    }
    const first = z0 > z1 ? above : below
    if (at < 0 ? !first : first) {
      if (at >= 0) {
        return null
      }
      at = i
    }
  }
  if (at < 0) {
    return null
  }
  const drop = (at - 0.5) / n
  if (drop * len < 1.3 * u || (1 - drop) * len < 1.3 * u) {
    return null
  }
  // Both shoulders go over at the same moment, or it is not square.
  const [tx, ty] = [(x1 - x0) / len, (y1 - y0) / len]
  const cross = [-0.5, 0.5].map((e) => {
    for (let d = drop * len - 0.6 * u; d <= drop * len + 0.6 * u; d += s.g * 0.5) {
      const k = cellAt(s, x0 + tx * d - ty * e * u, y0 + ty * d + tx * e * u)
      const b = k < 0 ? NONE : ground(s, k, hi + 0.12 * u)
      if (Math.abs(b - (z0 > z1 ? lo : hi)) < 0.15 * u) {
        return d
      }
    }
    return NONE
  })
  if (cross.includes(NONE) || Math.abs(cross[0]! - cross[1]!) > 0.22 * u) {
    return null
  }
  const z = base.map((_, i) => (i < at ? z0 : z1))
  for (let i = 0; i <= n; i++) {
    if (
      !free(s, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, Math.abs(i - at + 0.5) < 2.6 ? hi : z[i]!, tx, ty, u)
    ) {
      return null
    }
  }
  return { kind: 'fall', z, gap: 0, deep: h / u, drop: (cross[0]! + cross[1]!) / 2 / len }
}

/** All ways from one curve to another that touch both, and the same ways back. */
const connect = (kit: Kit) => {
  const { s, u, curves } = kit
  const links: Array<Array<Link>> = Array.from({ length: curves.length * 2 }, () => [])
  const [near, far] = [(0.4 * u) ** 2, (34 * u) ** 2]
  // Every other sample where there are plenty.
  const flat = curves.map((c) => {
    const step = c.kind === 'pin' ? 1 : 2
    const ids: Array<number> = []
    for (let i = 0; i < c.pts.length; i += step) {
      if ((c.ok[i] ?? 0) !== 0) {
        ids.push(i)
      }
    }
    return { ids, v: Float64Array.from(ids.flatMap((i) => [...c.pts[i]!, ...c.tan[i]!])) }
  })
  for (const A of curves) {
    for (const B of curves) {
      if (B.id <= A.id) {
        continue
      }
      const pairs = A.stops
        .flatMap((za) => B.stops.map((zb) => [za, zb] as const))
        .filter(([za, zb]) => A.kind !== 'ledge' || B.kind !== 'ledge' || Math.abs(za - zb) < 0.3 * u)
      if (pairs.length === 0) {
        continue
      }
      const [p, q] = [flat[A.id]!, flat[B.id]!]
      const found: Array<Array<{ i: number; j: number; e: number; len: number }>> = [[], [], [], []]
      for (let i = 0; i < p.ids.length; i++) {
        const [x, y, tx, ty] = [p.v[i * 4]!, p.v[i * 4 + 1]!, p.v[i * 4 + 2]!, p.v[i * 4 + 3]!]
        for (let j = 0; j < q.ids.length; j++) {
          const vx = q.v[j * 4]! - x
          const vy = q.v[j * 4 + 1]! - y
          const l2 = vx * vx + vy * vy
          if (l2 < near || l2 > far) {
            continue
          }
          const a = vx * ty - vy * tx
          if (a * a > l2 * 0.012) {
            continue
          }
          const b = vx * q.v[j * 4 + 3]! - vy * q.v[j * 4 + 2]!
          if (b * b > l2 * 0.012) {
            continue
          }
          const len = Math.sqrt(l2)
          const way = (vx * tx + vy * ty > 0 ? 0 : 1) + (vx * q.v[j * 4 + 2]! + vy * q.v[j * 4 + 3]! > 0 ? 0 : 2)
          found[way]!.push({ i: p.ids[i]!, j: q.ids[j]!, e: (Math.abs(a) + Math.abs(b)) / len + len / u / 400, len })
        }
      }
      found.forEach((list, way) => {
        const [da, db] = [way % 2 !== 0 ? -1 : 1, way > 1 ? -1 : 1] as const
        list.sort((f, o) => f.e - o.e)
        const kept: typeof list = []
        let tries = 0
        for (const f of list) {
          if (kept.length > 5 || tries > 40) {
            break
          }
          if (kept.some((o) => Math.abs(o.i - f.i) < 12 && Math.abs(o.j - f.j) < 12)) {
            continue
          }
          tries++
          kept.push(f)
          const [[x0, y0], [x1, y1]] = [A.pts[f.i]!, B.pts[f.j]!]
          let any = false
          for (const [za, zb] of pairs) {
            if ((A.low && A.low[f.i]! > za + 0.12 * u) || (B.low && B.low[f.j]! > zb + 0.12 * u)) {
              continue
            }
            const run = span(s, u, x0, y0, za, x1, y1, zb)
            if (!run || run.gap > 16) {
              continue
            }
            any = true
            const one = { len: f.len / u, kind: run.kind, gap: run.gap, deep: run.deep }
            links[A.id * 2 + (da < 0 ? 1 : 0)]!.push({ a: A.id, b: B.id, i: f.i, j: f.j, da, db, za, zb, ...one })
            links[B.id * 2 + (db < 0 ? 0 : 1)]!.push({
              a: B.id,
              b: A.id,
              i: f.j,
              j: f.i,
              da: flip(db),
              db: flip(da),
              za: zb,
              zb: za,
              ...one,
            })
          }
          if (!any) {
            kept.pop()
          }
        }
      })
    }
  }
  return links
}
