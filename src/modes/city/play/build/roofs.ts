/** Roofs of a house: the covering, the ridge, gables, dormers and flat roofs. */

import { type Trade, round } from './house'
import { type Item, type Site, global } from './item'
import { type Mason, hash, type V3 } from './mason'
import { M, type Code } from './matter'
import { UP, type Shape, onSide, GABLE, EAVE, FRAMES } from './shape'
import { topColor, DOORS } from './style'
import { roofCode, type Dress, windowAt, bulbs, pot } from './trim'

/** Snow, where the last sun has not got to it: thick at the ridge, ragged at the eave, gone in places. */
const blanket = (
  k: Mason,
  a: number,
  b: number,
  high: number,
  lo: (v: number) => number,
  hi: (v: number) => number,
  seed: number,
  lift: number,
) => {
  const wave = (x: number, f: number, n: number) => {
    const i = Math.floor(x * f)
    const t = x * f - i
    const e = t * t * (3 - 2 * t)
    return hash(i, seed + n) * (1 - e) + hash(i + 1, seed + n) * e
  }
  const step = k.coarse ? 0.5 : 0.15
  const n = Math.max(1, Math.ceil((b - a) / step))
  /** How far down it still lies: a line that wanders. */
  const foot = (x: number) => Math.max(0.02, high * (0.05 + 0.5 * wave(x, 0.8, 21) ** 1.6 + 0.12 * wave(x, 3.1, 22)))
  const thick = (x: number, v: number, f: number) =>
    lift + 0.09 * Math.min(1, Math.max(0, v - f) / 0.16) ** 0.5 * (0.7 + 0.5 * wave(x, 1.7, 23))
  k.of(M.snow, '#f2f6fb')
  for (let i = 0; i < n; i++) {
    const [u0, u1] = [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n]
    const [f0, f1] = [foot(u0), foot(u1)]
    const rows = k.coarse ? [0, 1] : [0, 0.05, 0.16, 0.5, 1]
    for (let r = 0; r + 1 < rows.length; r++) {
      const at = (u: number, f: number, t: number): V3 => {
        const v = f + (high - f) * t
        return [Math.min(hi(v), Math.max(lo(v), u)), v, r === 0 && t === 0 ? lift - 0.01 : thick(u, v, f)]
      }
      const p: Array<V3> = [
        at(u0, f0, rows[r]!),
        at(u1, f1, rows[r]!),
        at(u1, f1, rows[r + 1]!),
        at(u0, f0, rows[r + 1]!),
      ]
      if (p[1]![0] - p[0]![0] < 0.004 && p[2]![0] - p[3]![0] < 0.004) continue
      k.quad(
        p[0]!,
        p[1]!,
        p[2]!,
        p[3]!,
        [p[0]![0], p[0]![1], p[1]![0], p[1]![1], p[2]![0], p[2]![1], p[3]![0], p[3]![1]],
        r === 0 ? [0, -0.75, 0.66] : [0, r === 1 ? -0.3 : 0, 1],
      )
    }
  }
}
/** Tiles, reeds, slates or sheets on a slope. Axes: along the eave, up the slope, out of it. `lo` and `hi` are how far it goes at each height. */
export const cover = (
  k: Mason,
  key: string,
  look: Item['look'],
  len: [number, number],
  high: number,
  lo: (v: number) => number,
  hi: (v: number) => number,
  seed: number,
  flip = false,
  delay = 0,
) => {
  const code = roofCode(look.top)
  const color = topColor(look)
  const strip = 1.05
  const [x0, x1] = len
  // Counted from the end that stays while somebody pulls at the other.
  const n = Math.max(1, Math.ceil((x1 - x0) / strip - 0.02))
  for (let s = 0; s < n; s++) {
    const [a, b] = flip
      ? [Math.max(x0, x1 - (s + 1) * strip), x1 - s * strip]
      : [x0 + s * strip, Math.min(x1, x0 + (s + 1) * strip)]
    if (b - a < 0.01) continue
    k.piece(`${key}${s}`, (a + b) / 2, high * 0.4, 0, delay + s * 0.02)
    const clip = (x: number, v: number) => Math.min(hi(v), Math.max(lo(v), x))
    if (k.snow) blanket(k, a, b, high, lo, hi, seed, look.top === 'thatch' ? 0.13 : 0.035)
    if (k.coarse || look.top === 'copper') {
      const m = look.top === 'thatch' ? 3 : k.coarse && lo(high) === lo(0) ? 1 : 4
      k.of(look.top === 'copper' ? M.copper : look.top === 'thatch' ? M.thatch : M.roof, color)
      for (let i = 0; i < m; i++) {
        const [v0, v1] = [(i / m) * high, ((i + 1) / m) * high]
        const t = look.top === 'thatch' ? 0.13 : 0.03
        const p: Array<V3> = [
          [clip(a, v0), v0, t],
          [clip(b, v0), v0, t],
          [clip(b, v1), v1, t],
          [clip(a, v1), v1, t],
        ]
        if (p[1]![0] - p[0]![0] < 0.001 && p[2]![0] - p[3]![0] < 0.001) continue
        k.quad(p[0]!, p[1]!, p[2]!, p[3]!, [p[0]![0], v0, p[1]![0], v0, p[2]![0], v1, p[3]![0], v1], UP)
      }
      const [e0, e1] = [clip(a, 0), clip(b, 0)]
      const t = look.top === 'thatch' ? 0.13 : 0.03
      k.quad([e0, 0, -0.02], [e1, 0, -0.02], [e1, 0, t], [e0, 0, t], [e0, 0, e1, 0, e1, 0.1, e0, 0.1], [0, -1, 0])
      if (look.top === 'copper' && !k.coarse)
        for (let x = Math.ceil(a / 0.42 - 0.5) * 0.42 + 0.21; x < b; x += 0.42) {
          let top = high
          while (top > 0.1 && (lo(top) > x || hi(top) < x)) top -= 0.08
          if (lo(0) < x && hi(0) > x) k.box(x, top / 2, 0.02, 0.022, top, 0.05)
        }
      continue
    }
    if (look.top === 'thatch') {
      // Three thick layers, cut off square at the foot, combed.
      const rows = Math.max(2, Math.round(high / 0.62))
      for (let i = 0; i < rows; i++) {
        const [v0, v1] = [(i / rows) * high, ((i + 1) / rows) * high + 0.06]
        const m = 5
        for (let j = 0; j < m; j++) {
          const [u0, u1] = [a + ((b - a) * j) / m, a + ((b - a) * (j + 1)) / m]
          const droop = (u: number) => -0.05 * hash(Math.round(u * 9.5), seed + i) + (i ? 0 : -0.02)
          const [p, q] = [v0 + droop(u0), v0 + droop(u1)]
          const t = 0.17 - i * 0.012
          k.of(M.thatch, color, 0.9 + 0.2 * hash(s * 7 + j, seed + i * 3) - (i ? 0 : 0.05))
          const v: Array<V3> = [
            [clip(u0, v0), p, t],
            [clip(u1, v0), q, t],
            [clip(u1, v1), v1, t - 0.05],
            [clip(u0, v1), v1, t - 0.05],
          ]
          if (v[1]![0] - v[0]![0] < 0.001 && v[2]![0] - v[3]![0] < 0.001) continue
          k.quad(
            v[0]!,
            v[1]!,
            v[2]!,
            v[3]!,
            [u0, v0, u1, v0, u1, v1, u0, v1],
            [
              [0, -0.35, 1],
              [0, -0.35, 1],
              [0, 0.05, 1],
              [0, 0.05, 1],
            ],
          )
          k.of(M.straw, color, 0.72).quad(
            [v[0]![0], p + 0.03, i ? t - 0.08 : -0.03],
            [v[1]![0], q + 0.03, i ? t - 0.08 : -0.03],
            [v[1]![0], q, t],
            [v[0]![0], p, t],
            [u0, 0, u1, 0, u1, 0.2, u0, 0.2],
            [0, -1, 0.1],
          )
        }
      }
      continue
    }
    const flat = look.top !== 'tile'
    const [w, step] = flat ? [0.175, 0.17] : [0.21, 0.2]
    const cols = Math.round(strip / w)
    const wide = strip / cols
    const rows = Math.ceil(high / step - 0.15)
    const wood = look.top === 'shingle'
    // Felt under them: nobody sees the sky through a roof.
    k.of(M.dirt, '#2b2523')
    for (let i = 0; i < 4; i++) {
      const [v0, v1] = [Math.max(0.02, (i / 4) * high), ((i + 1) / 4) * high]
      const p: Array<V3> = [
        [clip(a, v0), v0, -0.004],
        [clip(b, v0), v0, -0.004],
        [clip(b, v1), v1, -0.004],
        [clip(a, v1), v1, -0.004],
      ]
      if (p[1]![0] - p[0]![0] > 0.001 || p[2]![0] - p[3]![0] > 0.001)
        k.quad(p[0]!, p[1]!, p[2]!, p[3]!, [0, 0, 1, 0, 1, 1, 0, 1], UP)
    }
    for (let r = 0; r < rows; r++) {
      const v0 = r * step
      const v1 = Math.min(high + 0.02, v0 + step * 1.28)
      const off = r % 2 ? wide / 2 : 0
      for (let c = -1; c <= cols; c++) {
        const base = flip ? x1 - s * strip - (c + 1) * wide + off : x0 + s * strip + c * wide + off
        // Half ones at the strip's own ends belong to it.
        let u0 = Math.max(base, a),
          u1 = Math.min(base + wide, b)
        if (u1 - u0 < 0.012) continue
        const id = Math.round(base * 50) + r * 577
        const g = hash(id, seed)
        const e0 = lo(v0 + step * 0.5)
        const e1 = hi(v0 + step * 0.5)
        if (u1 <= e0 || u0 >= e1) continue
        u0 = Math.max(u0, e0 - 0.02)
        u1 = Math.min(u1, e1 + 0.02)
        const slip = (g - 0.5) * 0.028 - (g > 0.985 ? 0.05 : 0)
        const t = (flat ? 0.03 : 0.052) + hash(id, seed + 2) * 0.014
        const tilt = (hash(id, seed + 3) - 0.5) * 0.022
        const gap = 0.006
        k.of(wood ? M.wood : code, color, 0.78 + 0.44 * hash(id, seed + 1))
        const p: Array<V3> = [
          [u0 + gap, v0 + slip, t + tilt * 0.4],
          [u1 - gap, v0 + slip - tilt, t - tilt * 0.4],
          [u1 - gap, v1, 0.006],
          [u0 + gap, v1, 0.006],
        ]
        const q = g * 7
        const uv: [number, number, number, number, number, number, number, number] = wood
          ? [q, u0, q, u1, q + step, u1, q + step, u0]
          : [u0, v0 + q, u1, v0 + q, u1, v1 + q, u0, v1 + q]
        if (flat) k.quad(p[0]!, p[1]!, p[2]!, p[3]!, uv, [tilt * 3, -0.12, 1])
        else
          k.quad(p[0]!, p[1]!, p[2]!, p[3]!, uv, [
            [-0.5, -0.16, 1],
            [0.5, -0.16, 1],
            [0.5, -0.1, 1],
            [-0.5, -0.1, 1],
          ])
        k.quad(
          [p[0]![0], p[0]![1] + 0.004, -0.01],
          [p[1]![0], p[1]![1] + 0.004, -0.01],
          p[1]!,
          p[0]!,
          [u0, 0, u1, 0, u1, 0.05, u0, 0.05],
          [0, -1, 0],
        )
      }
    }
  }
}

/** Round caps along a ridge or a hip, from one end to the other. */
export const ridge = (k: Mason, key: string, look: Item['look'], a: V3, b: V3, seed: number, delay = 0.2, w = 0.11) => {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const l = Math.hypot(...d)
  if (l < 0.05) return
  const e: V3 = [d[0] / l, d[1] / l, d[2] / l]
  const s: V3 = (() => {
    const q: V3 = [e[1], -e[0], 0]
    const m = Math.hypot(...q) || 1
    return [q[0] / m, q[1] / m, 0]
  })()
  const u: V3 = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]]
  k.piece(key, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, delay)
  const thatch = look.top === 'thatch'
  const code =
    look.top === 'copper' ? M.copper : thatch ? M.straw : look.top === 'shingle' ? M.wood : roofCode(look.top)
  const step = k.coarse ? l : thatch ? 0.34 : 0.25
  const n = Math.max(1, Math.round(l / step))
  const r = thatch ? w * 1.7 : w
  const arc = [-1.25, -0.6, 0, 0.6, 1.25]
  for (let i = 0; i < n; i++) {
    const [t0, t1] = [(i / n) * l - 0.01, ((i + 1) / n) * l + 0.02]
    const big = 1.1 - 0.02 * hash(i, seed)
    k.of(code, topColor(look), (thatch ? 0.78 : 0.8) + 0.35 * hash(i, seed + 4))
    const at = (g: number, t: number, q: number): V3 => {
      const [x, z] = [Math.sin(g) * r * q, (Math.cos(g) - 0.55) * r * q * (thatch ? 0.8 : 0.9)]
      return [
        a[0] + e[0] * t + s[0] * x + u[0] * z,
        a[1] + e[1] * t + s[1] * x + u[1] * z,
        a[2] + e[2] * t + s[2] * x + u[2] * z,
      ]
    }
    const nn = (g: number): V3 => [
      s[0] * Math.sin(g) + u[0] * Math.cos(g),
      s[1] * Math.sin(g) + u[1] * Math.cos(g),
      s[2] * Math.sin(g) + u[2] * Math.cos(g),
    ]
    for (let j = 0; j + 1 < arc.length; j++)
      k.quad(
        at(arc[j]!, t0, big),
        at(arc[j + 1]!, t0, big),
        at(arc[j + 1]!, t1, 0.94),
        at(arc[j]!, t1, 0.94),
        [t0, j * 0.05, t0, j * 0.05 + 0.05, t1, j * 0.05 + 0.05, t1, j * 0.05],
        [nn(arc[j]!), nn(arc[j + 1]!), nn(arc[j + 1]!), nn(arc[j]!)].map((v) => [-v[0], -v[1], v[2]] as V3) as never,
      )
  }
}

/** The wall under the roof at one end, its boards and its beams. */
export const gable = (
  k: Mason,
  it: Item,
  site: Site,
  s: Shape,
  e: number,
  d: Dress,
  color: string,
  code: Code,
  half: boolean,
  trade: Trade,
) => {
  const dir = e ? 1 : -1
  const { jut } = s
  const [hl, hd] = [it.l / 2 + jut, it.d / 2 + jut]
  const { look, seed } = it
  const z = s.eave
  const cutZ = half ? 0.58 : 1
  onSide(k, e ? 1 : 3, hl, () => {
    k.piece(`e${e}`, 0, 0.05, z, 0.12, true)
    k.of(code, color)
    const y = (t: number) => hd * (1 - t)
    const top = s.rise * cutZ
    k.quad(
      [-hd, 0, z],
      [hd, 0, z],
      [y(cutZ), 0, z + top],
      [-y(cutZ), 0, z + top],
      [-hd, z + 3, hd, z + 3, y(cutZ), z + top + 3, -y(cutZ), z + top + 3],
      [0, -1, 0],
    )
    // Boards along the slope.
    const lift = 0.03
    const g = GABLE
    k.of(M.wood, look.wall === 'timber' || look.wall === 'log' || look.wall === 'plank' ? d.beam : d.trim)
    const foot = EAVE
    for (const q of [-1, 1])
      k.bar(
        [q * (hd + foot), -g + 0.01, z - foot * s.pitch - 0.05 + lift],
        [q * hd * (1 - cutZ), -g + 0.01, z + top - 0.05 + lift],
        0.035,
        look.top === 'thatch' ? 0.1 : 0.14,
      )
    // Under the end of the roof.
    for (const q of [-1, 1])
      k.of(M.plank, '#6a5038').quad(
        [q * hd, 0, z - 0.03],
        [q * hd * (1 - cutZ), 0, z + top - 0.03],
        [q * hd * (1 - cutZ), -g, z + top - 0.03],
        [q * hd, -g, z - 0.03],
        [0, 0, 1, 0, 1, g, 0, g],
        [-q * 0.5, 0, -1],
      )
    if (!half) {
      k.of(M.wood, d.beam).box(0, -g + 0.01, z + top - 0.24, 0.05, 0.05, 0.42, 0.3)
      if (hash(seed, 95) < 0.4)
        k.bar([-hd * 0.3, -g + 0.02, z + top * 0.7 - 0.03], [hd * 0.3, -g + 0.02, z + top * 0.7 - 0.03], 0.04, 0.05)
    }
    if (look.wall === 'timber') {
      k.of(M.wood, d.beam)
      k.box(0, 0, z - 0.04, hd * 2, 0.075, 0.1)
      const m = top * 0.52
      k.box(0, 0, z + m, y(m / s.rise) * 2 - 0.04, 0.07, 0.075)
      for (const u of [-hd * 0.42, 0, hd * 0.42])
        if (u || top < 1.1) k.box(u, 0.004, z, 0.075, 0.065, Math.min(m, s.rise * (1 - Math.abs(u) / hd)), 0, true)
      if (!half) k.box(0, 0.004, z + m, 0.075, 0.065, top - m - 0.05, 0, true)
      for (const q of [-1, 1])
        k.bar([q * hd * 0.86, 0, z + 0.06], [q * hd * 0.46, 0, z + m - 0.02], 0.045, 0.07, [0, -1, 0], false)
    } else if (!k.coarse && (look.wall === 'plank' || look.wall === 'log'))
      k.of(M.wood, d.trim).box(0, 0, z - 0.03, hd * 2, 0.045, 0.08)
    if (s.rise > 0.72 && !(trade.sign === 'mill')) {
      const [gx, gy] = global(it, dir * (hl + 0.2), 0)
      if (!site.solid(gx, gy, it.z + z + 0.4)) {
        const arch = d.shape === 'arch' || hash(seed, 96) < 0.3
        windowAt(
          k,
          `o${e}`,
          { u: 0, v: z + 0.2, w: 0.3, h: Math.min(0.46, s.rise * 0.42) },
          { ...d, shape: arch ? 'arch' : 'plain', shut: s.rise > 1 ? d.shut : null },
          { delay: 0.2 },
        )
        if (hash(seed + e, 97) < 0.3 && s.rise > 1.35 && !half) {
          k.piece(`oc${e}`, 0, 0, z + s.rise * 0.72, 0.3)
          k.of(M.wood, d.trim).lathe(0, 0, 0, [], 1)
          round(k, 0, z + s.rise * 0.7, 0.1, hash(seed, 98), d.trim)
        }
      }
    }
  })
}

export const dormers = (k: Mason, it: Item, site: Site, s: Shape, d: Dress, color: string, code: Code) => {
  if (s.rise < 0.85 || it.l < 2.1) return
  const n = Math.max(1, Math.floor((it.l - 0.7) / 1.25))
  const { seed, look } = it
  const inset = look.roof === 'hip' ? 0.9 : 0.35
  for (const side of [0, 2])
    for (let i = 0; i < n; i++) {
      if (hash(seed + i * 5, side + 100) > (n === 1 ? 0.62 : 0.55)) continue
      const x = n === 1 ? 0 : -it.l / 2 + inset + 0.35 + (i / (n - 1)) * (it.l - inset * 2 - 0.7)
      const [w, h] = [0.52, 0.4]
      const hd = it.d / 2 + s.jut
      const y0 = hd - 0.18
      const sill = (hd - y0) * s.pitch
      if (sill + h + 0.32 > s.rise) continue
      const [gx, gy] = global(it, x, side ? y0 + 0.4 : -y0 - 0.4)
      if (site.solid(gx, gy, it.z + s.eave + 0.4)) continue
      onSide(k, side, y0, () => {
        const u = side ? -x : x
        const z = s.eave + sill - 0.05 + (look.top === 'thatch' ? 0.15 : 0)
        const back = (h + 0.1) / s.pitch
        k.piece(`m${side}${i}`, u, 0.2, z, 0.3)
        k.of(code, color)
        k.quad(
          [u - w / 2, 0, z],
          [u + w / 2, 0, z],
          [u + w / 2, 0, z + h + 0.05],
          [u - w / 2, 0, z + h + 0.05],
          [0, 4, w, 4, w, 4 + h, 0, 4 + h],
          [0, -1, 0],
        )
        const rise = 0.27
        k.tri([u - w / 2, 0, z + h + 0.05], [u + w / 2, 0, z + h + 0.05], [u, 0, z + h + rise], 0, 4)
        for (const q of [-1, 1]) {
          const a: V3 = [u + (q * w) / 2, 0, z]
          const b: V3 = [u + (q * w) / 2, back, z + h + 0.05]
          const c: V3 = [u + (q * w) / 2, 0, z + h + 0.05]
          k.quad(a, b, c, c, [0, 4, back, 4 + h, 0, 4 + h, 0, 4 + h], [q, 0, 0])
        }
        const o = 0.09
        const slope = (rise - 0.05) / (w / 2)
        for (const q of [-1, 1]) {
          const e = w / 2 + o
          const long = back + 0.42
          const [p0, p1]: [V3, V3] = [
            [u + q * e, -o, z + h + 0.05 - o * slope],
            [u + q * e, long * 0.62, z + h + 0.05 - o * slope],
          ]
          const [r0, r1]: [V3, V3] = [
            [u, -o, z + h + rise + 0.01],
            [u, long + 0.1, z + h + rise + 0.01],
          ]
          k.of(look.top === 'thatch' ? M.thatch : look.top === 'copper' ? M.copper : M.roof, topColor(look))
          const lift = (v: V3, t: number): V3 => [v[0], v[1], v[2] + t]
          const pts: Array<V3> = q > 0 ? [p0, p1, r1, r0] : [p1, p0, r0, r1]
          k.flat(lift(pts[0]!, 0.04), lift(pts[1]!, 0.04), lift(pts[2]!, 0.04), lift(pts[3]!, 0.04))
          k.of(M.wood, d.trim).bar(
            [u + q * e, -o - 0.01, z + h + 0.05 - o * slope],
            [u, -o - 0.01, z + h + rise + 0.01],
            0.025,
            0.06,
          )
        }
        windowAt(
          k,
          `n${side}${i}`,
          { u, v: z + 0.07, w: 0.32, h: h - 0.06 },
          { ...d, shut: null, shape: d.shape === 'arch' ? 'arch' : 'plain' },
          { delay: 0.36 },
        )
      })
    }
}

/** Flat, with a wall round it, and a life of its own. */
export const flatRoof = (k: Mason, it: Item, site: Site, s: Shape, d: Dress, color: string, code: Code) => {
  const { jut } = s
  const [hl, hd] = [it.l / 2 + jut, it.d / 2 + jut]
  const z = s.eave
  k.piece('ff', 0, 0, z, 0.15)
  k.of(M.tile, '#b98a5c').quad(
    [-hl, -hd, z + 0.04],
    [hl, -hd, z + 0.04],
    [hl, hd, z + 0.04],
    [-hl, hd, z + 0.04],
    [-hl, -hd, hl, -hd, hl, hd, -hl, hd],
    UP,
  )
  for (let side = 0; side < 4; side++) {
    const w = (side % 2 ? hd : hl) * 2
    const n = Math.max(1, Math.round(w / 0.95))
    onSide(k, side, side % 2 ? hl : hd, () => {
      for (let i = 0; i < n; i++) {
        const u = -w / 2 + ((i + 0.5) / n) * w
        const [a, b] = FRAMES[side]!
        const half = side % 2 ? hl : hd
        const [gx, gy] = global(it, -b[0] * (half + 0.12) + a[0] * u, -b[1] * (half + 0.12) + a[1] * u)
        // Where the neighbor goes on at the same height, one roof goes on into the other.
        if (site.solid(gx, gy, it.z + z - 0.1) && !site.solid(gx, gy, it.z + z + 0.5)) continue
        k.piece(`p${side}${i}`, u, 0.05, z, 0.18, true)
        k.of(code, color).box(u, 0.06, z, w / n + 0.005, 0.12, 0.26)
        k.of(M.ashlar, d.trim).box(u, 0.06, z + 0.26, w / n + 0.005, 0.18, 0.05)
      }
    })
  }
  const g = (n: number) => hash(it.seed, n)
  const [gx, gy] = global(it, 0, 0)
  if (site.solid(gx, gy, it.z + z + 0.5)) return
  if (it.l * it.d > 6) {
    // The way up, and shade over a table.
    const sx = (g(110) < 0.5 ? -1 : 1) * (hl - 0.5)
    k.piece('fh', sx, 0, z, 0.25, true)
    k.of(code, color).box(sx, hd - 0.5, z, 0.7, 0.7, 0.78)
    k.of(M.ashlar, d.trim).box(sx, hd - 0.5, z + 0.78, 0.8, 0.8, 0.05)
    k.on([sx, hd - 0.85, z + 0.04], [1, 0, 0], [0, 1, 0], UP, () => {
      k.of(M.plank, DOORS[Math.floor(g(111) * DOORS.length)]!).quad(
        [-0.16, -0.01, 0],
        [0.16, -0.01, 0],
        [0.16, -0.01, 0.6],
        [-0.16, -0.01, 0.6],
        [0, 0, 0, 0.32, 0.6, 0.32, 0.6, 0],
        [0, -1, 0],
      )
    })
    const tx = -sx * 0.55
    k.piece('fa', tx, -hd * 0.2, z, 0.32)
    const [aw, ad, ah] = [Math.min(1.5, hl), Math.min(1.2, hd), 0.72]
    k.of(M.wood, d.beam)
    for (const q of [-1, 1])
      for (const r of [-1, 1])
        k.box(tx + (q * aw) / 2, -hd * 0.2 + (r * ad) / 2, z, 0.045, 0.045, ah + (r > 0 ? 0.08 : 0))
    // Lamps on strings, for the evening.
    for (const q of [-1, 1]) {
      const y = q * (hd - 0.1)
      k.piece(`fm${q}`, -Math.sign(sx) * (hl - 0.1), y, z + 0.3, 0.4)
      k.of(M.wood, d.beam).box(-Math.sign(sx) * (hl - 0.1), y, z + 0.28, 0.045, 0.045, 0.85)
    }
    bulbs(k, 'fb0', [sx - Math.sign(sx) * 0.3, hd - 0.75, z + 0.8], [-Math.sign(sx) * (hl - 0.1), hd - 0.1, z + 1.11])
    bulbs(
      k,
      'fb1',
      [sx - Math.sign(sx) * 0.3, hd - 0.85, z + 0.8],
      [-Math.sign(sx) * (hl - 0.1), -hd + 0.1, z + 1.11],
      0.5,
    )
    const cloth = ['#c65b3f', '#e8d9b0', '#5f8f94', '#d99a3f'][Math.floor(g(112) * 4)]!
    for (let i = 0; i < 6; i++) {
      k.of(M.cloth, i % 2 ? '#efe6cf' : cloth)
      const [a, b] = [tx - aw / 2 - 0.06 + (i / 6) * (aw + 0.12), tx - aw / 2 - 0.06 + ((i + 1) / 6) * (aw + 0.12)]
      k.quad(
        [a, -hd * 0.2 - ad / 2 - 0.08, z + ah + 0.01],
        [b, -hd * 0.2 - ad / 2 - 0.08, z + ah + 0.01],
        [b, -hd * 0.2 + ad / 2 + 0.05, z + ah + 0.09],
        [a, -hd * 0.2 + ad / 2 + 0.05, z + ah + 0.09],
        [a, 2, b, 2, b, 2, a, 2],
      )
    }
    k.of(M.wood, '#8a6a48')
      .box(tx, -hd * 0.2, z + 0.28, 0.5, 0.36, 0.03)
      .box(tx, -hd * 0.2, z + 0.04, 0.05, 0.05, 0.25)
    for (const q of [-1, 1])
      k.box(tx + q * 0.4, -hd * 0.2, z + 0.16, 0.17, 0.17, 0.02).box(
        tx + q * 0.4,
        -hd * 0.2,
        z + 0.04,
        0.04,
        0.04,
        0.13,
      )
  }
  for (let i = 0; i < 3; i++)
    if (g(115 + i) < 0.7) {
      k.piece(`ft${i}`, 0, 0, z, 0.35)
      pot(k, (g(118 + i) - 0.5) * (it.l - 0.5), (i % 2 ? 1 : -1) * (hd - 0.28), z + 0.04, 1.1, g(121 + i), d.green)
    }
  k.mark('ridge', [0, -hd + 0.05, z + 0.33], 0, it.l * 0.6)
}
