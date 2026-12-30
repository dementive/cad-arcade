/*
 * A house, drawn whole. It is made of bays and floors, and every part of it looks round before it is made: is somebody's wall here, is a path here, is there ground at all?
 * Axes: x along the ridge, y across, z up from the ground floor. Side 0 looks to -y, 1 to +x, 2 to +y, 3 to -x.
 */

import { free, landing, passage, footing, outside } from './grounds'
import { type Item, type Site, global } from './item'
import { hash, type Mason, type V3 } from './mason'
import { type Code, M } from './matter'
import { dormers, flatRoof, cover, ridge, gable } from './roofs'
import { shapeOf, FRAMES, STOREY, onSide, EAVE, GABLE, roofOver } from './shape'
import { TRIMS, DOORS, country, BEAMS, wallColor, topColor } from './style'
import { type Dress, doorAt, roofCode, lampAt, windowAt } from './trim'

/** The ways an item may be asked for something else than an ordinary house. */
export interface Trade {
  sign?: string
  ground?: 'open' | 'big'
  chimney?: number
  door?: number
  noDoor?: boolean
  dormers?: boolean
  ivy?: number
  under?: Item['look']['wall']
}

const dressOf = (it: Item, site: Site): Dress => {
  const g = (n: number) => hash(it.seed, n)
  const { wall } = it.look
  const stone = wall === 'stone' || wall === 'brick' || (wall === 'plaster' && g(21) < 0.45)
  return {
    trim: stone
      ? wall === 'brick'
        ? '#d8cbb0'
        : '#c2b79f'
      : wall === 'plaster' || wall === 'timber'
        ? TRIMS[Math.floor(g(22) * TRIMS.length)]!
        : g(22) < 0.6
          ? '#efe6d2'
          : TRIMS[Math.floor(g(23) * TRIMS.length)]!,
    shut: g(24) < (wall === 'timber' ? 0.6 : 0.72) ? DOORS[Math.floor(g(25) * DOORS.length)]! : null,
    shape: stone && g(26) < 0.4 ? 'arch' : g(26) < 0.75 ? 'cross' : 'plain',
    seed: it.seed,
    stone,
    green: country(site.biome).green,
    beam: BEAMS[Math.floor(g(27) * BEAMS.length)]!,
  }
}

export const house = (k: Mason, it: Item, site: Site, trade: Trade = {}) => {
  const s = shapeOf(it)
  const { look, seed } = it
  const g = (n: number) => hash(seed, n)
  const d = dressOf(it, site)
  const floors = it.h
  const color = wallColor(look)
  const { jut } = s
  const crooked = seed * 9
  // Nothing by hand is square: it leans by a hair, and the ridge hangs through.
  const sag = look.roof === 'flat' ? 0 : Math.min(0.11, 0.016 * it.l) * (0.4 + g(30))
  const [lean, lean2] = [(g(31) - 0.5) * 0.028, (g(32) - 0.5) * 0.028]
  const [c1, c2, c3, foot, high, across] = [
    crooked,
    crooked * 2,
    crooked * 3,
    s.eave - 0.1,
    Math.max(0.4, s.rise),
    1 / (s.l / 2 + 0.2),
  ]
  k.bend = (p, out) => {
    const x = p[0],
      y = p[1],
      z = p[2]
    const w = z > 0 ? z : 0
    const n = (Math.sin(x * 1.3 + c1) * Math.sin(y * 1.7 + c2) + Math.sin(z * 2.1 + x * 0.8 + c3)) * 0.006
    const roof = z <= foot ? 0 : z - foot >= high ? 1 : (z - foot) / high
    const e = x * across
    out[0] = x + lean * w + n
    out[1] = y + lean2 * w + n
    out[2] = z - (e * e < 1 ? sag * roof * (1 - e * e) : 0) + (w > 0.3 ? n : 0)
  }
  k.base = { x: it.x, y: it.y, z: it.z, c: Math.cos(it.turn), s: Math.sin(it.turn) }
  const wide = (side: number) => (side % 2 ? it.d : it.l)
  const deep = (side: number) => (side % 2 ? it.l : it.d) / 2
  const ground = (x: number, y: number) => {
    const [a, b] = global(it, x, y)
    return site.ground(a, b) - it.z
  }

  // ---- what lies against it
  /** How far the roof goes on beyond each end, to lie into somebody else's. */
  const reach = [0, 0]
  const shut = [false, false]
  if (!site.alone && look.roof !== 'flat')
    for (const e of [0, 1]) {
      const dir = e ? 1 : -1
      const at = (x: number, y: number, z: number) => {
        const [a, b] = global(it, x, y)
        return site.solid(a, b, it.z + z)
      }
      const x0 = dir * (it.l / 2 + 0.16)
      if (!at(x0, 0, s.eave - 0.15) && !at(x0, 0, s.eave * 0.5)) continue
      const top = s.eave + s.rise - 0.04
      for (let q = 0; q < 3.2; q += 0.1)
        if (at(x0 + dir * q, 0, top)) {
          reach[e] = q + 0.16
          shut[e] = true
          break
        }
    }

  // ---- walls
  const doors: Array<{ side: number; u: number; lamp: boolean }> = [...site.doors]
  if (!doors.length && !trade.noDoor) {
    // The best place for the one door: where one can get to it.
    let best = { side: 0, u: 0, w: -1 }
    for (const side of [0, 2, 1, 3]) {
      const n = Math.max(1, Math.round(wide(side) / 0.95))
      for (let i = 0; i < n; i++) {
        const u = -wide(side) / 2 + ((i + 0.5) / n) * wide(side)
        const [a, b] = FRAMES[side]!
        const [gx, gy] = [-b[0] * (deep(side) + 0.35) + a[0] * u, -b[1] * (deep(side) + 0.35) + a[1] * u]
        const drop = -ground(gx, gy)
        if (!(drop < 1) || drop < -0.4 || !free(it, site, side, deep(side), u, 0, 0.4, 0.8)) continue
        const [wx, wy] = global(it, gx, gy)
        const w =
          (side === (trade.door ?? 0) ? 1.5 : side % 2 ? 0.7 : 1) +
          hash(seed + i, side) * 0.45 -
          Math.abs(drop) * 0.8 -
          (site.water(wx, wy) === site.water(wx, wy) ? 3 : 0)
        if (w > best.w) best = { side, u, w }
      }
    }
    if (best.w > -1) doors.push({ side: best.side, u: best.u, lamp: g(40) < 0.6 })
  }
  const land = trade.noDoor || site.alone ? null : landing(it, site)
  if (land && !doors.some((q) => q.side === land.side && Math.abs(q.u - land.u) < 0.9))
    doors.push({ side: land.side, u: land.u, lamp: true })
  const groundWall: Item['look']['wall'] =
    trade.under ?? (look.wall === 'timber' && floors > 1 ? (g(33) < 0.6 ? 'stone' : 'plaster') : look.wall)
  const codeOf: Record<Item['look']['wall'], Code> = {
    timber: M.plaster,
    plaster: M.plaster,
    stone: M.stone,
    brick: M.brick,
    plank: M.plank,
    log: M.log,
  }
  const groundColor =
    groundWall === look.wall
      ? color
      : wallColor({ ...look, wall: groundWall, tint: groundWall === 'stone' ? Math.floor(g(34) * 5) : look.tint })
  const beam = d.beam

  for (let side = 0; side < 4; side++) {
    const w0 = wide(side)
    const bays = Math.max(1, Math.round(w0 / 0.95))
    for (let f = 0; f < floors; f++) {
      const out = f ? jut : 0
      const w = w0 + out * 2
      const half = deep(side) + out
      const [z0, z1] = [f * STOREY, (f + 1) * STOREY]
      const wall = f ? look.wall : groundWall
      const holes = f
        ? []
        : site.arches.flatMap((a) => [a.a, a.b].filter((e) => e.side === side).map((e) => ({ u: e.u, w: a.w })))
      const name = (i: number) => (side === 2 ? bays - 1 - i : i)
      onSide(k, side, half, () => {
        for (let i = 0; i < bays; i++) {
          const [u0, u1] = [-w / 2 + (i / bays) * w, -w / 2 + ((i + 1) / bays) * w]
          const mid = (u0 + u1) / 2
          const b = `${side}${f}${name(i)}`
          k.piece(`w${b}`, mid, 0.05, z0, f * 0.05 + i * 0.015, true)
          const parts: Array<[number, number]> = []
          let from = u0
          for (const h of [...holes].sort((p, q) => p.u - q.u)) {
            const [a, c] = [h.u - h.w / 2, h.u + h.w / 2]
            if (c <= from || a >= u1) continue
            if (a > from) parts.push([from, a])
            from = Math.max(from, c)
          }
          if (from < u1) parts.push([from, u1])
          k.of(codeOf[wall], f ? color : groundColor)
          for (const [a, c] of parts)
            if (c - a > 0.005)
              k.quad(
                [a, 0, z0 - (f ? 0 : 0.02)],
                [c, 0, z0 - (f ? 0 : 0.02)],
                [c, 0, z1],
                [a, 0, z1],
                [a, z0 + (f ? 3 : 0), c, z0 + (f ? 3 : 0), c, z1 + (f ? 3 : 0), a, z1 + (f ? 3 : 0)],
                [0, -1, 0],
              )
          const open = parts.length === 1 && parts[0]![1] - parts[0]![0] > (u1 - u0) * 0.96
          // Timber: posts, a rail, and a brace where there is room for one.
          if (wall === 'timber') {
            k.of(M.wood, beam)
            const t = 0.085
            const post = (u: number, z = z0, h = STOREY) => {
              if (!holes.some((q) => Math.abs(q.u - u) < q.w / 2 + 0.04))
                k.box(u, 0.005, z, t, 0.07, h, 0, true, hash(u, z) * 5)
            }
            post(u0 + (i ? 0 : t / 2))
            if (i === bays - 1) post(u1 - t / 2)
            if (open) {
              k.box(mid, 0, z0, u1 - u0, 0.075, 0.09, 0, false, hash(i, f) * 4)
              k.box(mid, 0, z1 - 0.09, u1 - u0, 0.075, 0.09, 0, false, hash(i, f + 3) * 4)
            }
          }
          // A window, a door, or nothing at all.
          const door = !f && doors.find((q) => q.side === side && q.u >= u0 - 0.01 && q.u < u1 + 0.01)
          const [ww, wh] = [
            d.shape === 'arch' ? 0.34 : 0.36 + 0.08 * g(50 + f),
            d.shape === 'arch' ? 0.56 : 0.46 + 0.08 * g(52),
          ]
          const sill = z0 + (f ? 0.3 : 0.34)
          const wind =
            !door &&
            open &&
            !(f === 0 && trade.ground === 'open' && side === (trade.door ?? 0)) &&
            free(it, site, side, half, mid, sill, ww + 0.1, wh)
          if (door) {
            const drop = (() => {
              const [a, c] = FRAMES[side]!
              return -ground(-c[0] * (half + 0.3) + a[0] * door.u, -c[1] * (half + 0.3) + a[1] * door.u)
            })()
            const porch = g(60) < 0.22 && w0 > 2 ? 'posts' : g(60) < 0.62 ? 'hood' : 'none'
            const du = Math.max(-w0 / 2 + 0.3, Math.min(w0 / 2 - 0.3, door.u))
            doorAt(k, `d${b}`, du, 0, d, {
              drop: drop === Infinity ? 0.1 : drop,
              porch: porch === 'none' || !free(it, site, side, half + 0.3, du, 0.5, 0.4, 0.6) ? 'none' : porch,
              top: [roofCode(look.top), topColor(look)],
            })
            if (door.lamp) lampAt(k, `l${b}`, du + (du > 0 ? -0.36 : 0.36), 0.66)
          } else if (wind) {
            const h = hash(seed + i * 3.3, side * 5 + f)
            if (h < (side % 2 ? 0.8 : 0.93) || floors === 1) {
              const balcony =
                f > 0 &&
                !(side % 2 === 1 && reach[side === 1 ? 1 : 0]! > 0) &&
                hash(seed + i, side + f * 7) < 0.13 &&
                w0 > 1.7 &&
                free(it, site, side, half + 0.4, mid, z0 - 0.1, 0.9, 0.9)
              // Low roof next to a tall wall: step out over it.
              const [fx, fy] = (() => {
                const [a, c] = FRAMES[side]!
                return global(it, -c[0] * (half + 0.45) + a[0] * mid, -c[1] * (half + 0.45) + a[1] * mid)
              })()
              const below = site.over(fx, fy) - it.z
              const step = f > 0 && below > z0 - 1.5 && below < z0 + 0.12
              if (balcony || (step && h < 0.6)) {
                const flush = step && below > z0 - 0.2
                windowAt(
                  k,
                  `v${b}`,
                  { u: mid, v: z0 + 0.03, w: 0.42, h: 0.72 },
                  { ...d, shape: d.shape === 'arch' ? 'arch' : 'cross' },
                  { shut: true, delay: 0.1 },
                )
                if (!flush) {
                  k.piece(`b${b}`, mid, 0, z0, 0.22)
                  const [bw, bd] = [Math.min(0.92, u1 - u0 - 0.04), 0.36]
                  k.of(M.wood, beam)
                  k.box(mid, -bd / 2, z0 - 0.045, bw, bd, 0.045)
                  for (const q of [-1, 1]) {
                    k.bar([mid + q * bw * 0.36, 0.02, z0 - 0.32], [mid + q * bw * 0.36, -bd + 0.05, z0 - 0.05], 0.045)
                    k.box(mid + q * (bw / 2 - 0.02), -bd + 0.02, z0, 0.04, 0.04, 0.34)
                  }
                  k.box(mid, -bd + 0.02, z0 + 0.32, bw + 0.03, 0.05, 0.03)
                  for (const q of [-1, 1]) k.box(mid + q * (bw / 2 - 0.02), -bd / 2, z0 + 0.32, 0.035, bd, 0.03)
                  if (!k.coarse)
                    for (let j = 1; j < 9; j++)
                      k.box(mid - bw / 2 + (j / 9) * bw, -bd + 0.02, z0, 0.018, 0.018, 0.32, 0, true)
                  if (h < 0.55) {
                    k.leaves(mid, -bd - 0.01, z0 + 0.3, bw * 0.45, 0.06, 0.07, 30, 0.055, seed + i, d.green)
                    k.leaves(
                      mid,
                      -bd - 0.03,
                      z0 + 0.31,
                      bw * 0.45,
                      0.06,
                      0.07,
                      18,
                      0.042,
                      seed + i + 3,
                      ['#e2554a', '#f3f0ea', '#e2554a'],
                      M.petal,
                    )
                  }
                }
              } else
                windowAt(k, `v${b}`, { u: mid, v: sill, w: ww, h: wh }, d, {
                  box: hash(seed + i * 1.7, side * 3 + f) < (f ? 0.28 : 0.42),
                  delay: 0.06 + f * 0.05 + i * 0.03,
                })
            } else if (wall === 'timber') {
              k.piece(`x${b}`, mid, 0, z0 + 0.5, 0.1)
              k.of(M.wood, beam)
              const e = (u1 - u0) / 2 - 0.05
              k.bar([mid - e, 0, z0 + 0.08], [mid + e, 0, z1 - 0.08], 0.05, 0.075, [0, -1, 0], false).bar(
                [mid + e, 0, z0 + 0.08],
                [mid - e, 0, z1 - 0.08],
                0.05,
                0.075,
                [0, -1, 0],
                false,
              )
            }
          }
          if (wall === 'timber' && wind) {
            k.piece(`y${b}`, mid, 0, z0 + 0.2, 0.08)
            k.of(M.wood, beam)
            const e = (u1 - u0) / 2
            if (hash(seed, 71 + f) < 0.5)
              for (const q of [-1, 1])
                k.bar(
                  [mid + q * (e - 0.03), 0.002, z0 + 0.3],
                  [mid + q * (e - 0.26), 0.002, z0 + 0.07],
                  0.045,
                  0.06,
                  [0, -1, 0],
                  false,
                )
            k.box(mid, 0.004, sill - 0.09, u1 - u0, 0.065, 0.055, 0, true, hash(i, 9) * 3)
          }
        }
        // What runs along it.
        k.piece(`c${side}${f}`, 0, 0, z0, 0.05, true)
        if (jut && f === 1) {
          k.of(M.wood, beam)
          k.box(0, 0.04, z0 - 0.05, w, 0.12, 0.09)
          if (!k.coarse) for (let u = -w / 2 + 0.12; u < w / 2; u += 0.3) k.box(u, 0.03, z0 - 0.12, 0.07, 0.2, 0.08)
        }
        if ((wall === 'brick' || (wall === 'plaster' && d.stone)) && f)
          k.of(M.ashlar, d.trim).box(0, 0, z0 - 0.045, w + 0.04, 0.06, 0.08)
        if (wall === 'plank' && !f) k.of(M.wood, d.trim).box(0, 0.002, 0, w, 0.04, 0.12)
      })
      // Corners.
      if (side < 4) {
        const sx = side === 0 || side === 3 ? -1 : 1
        const sy = side < 2 ? -1 : 1
        const [cx, cy] = [sx * (it.l / 2 + out), sy * (it.d / 2 + out)]
        k.piece(`q${side}${f}`, cx, cy, z0, 0.04, true)
        const quoin = wall === 'stone' || wall === 'brick' || (wall === 'plaster' && d.stone)
        if (quoin) {
          k.of(M.ashlar, wall === 'stone' ? groundColor : d.trim, wall === 'stone' ? 1.18 : 1)
          const n = k.coarse ? 1 : 6
          if (k.coarse) k.box(cx - sx * 0.07, cy - sy * 0.07, z0, 0.18, 0.18, STOREY)
          else
            for (let i = 0; i < n; i++) {
              const long = (i + f) % 2
              const [a, b] = long ? [0.3, 0.17] : [0.17, 0.3]
              const e = 0.018 + 0.012 * hash(i, seed + side)
              k.box(
                cx - sx * (a / 2 - e),
                cy - sy * (b / 2 - e),
                z0 + (i / n) * STOREY + 0.004,
                a,
                b,
                STOREY / n - 0.01,
              )
            }
        } else if (wall === 'log') {
          if (!k.coarse)
            for (let i = 0; i < 6; i++) {
              const z = z0 + i * 0.163
              k.of(M.wood, color, 0.8 + 0.3 * hash(i, seed + side))
              if (i % 2) k.bar([cx - sx * 0.1, cy, z + 0.08], [cx + sx * 0.13, cy, z + 0.08], 0.14, 0.14)
              else k.bar([cx, cy - sy * 0.1, z + 0.08], [cx, cy + sy * 0.13, z + 0.08], 0.14, 0.14)
            }
        } else
          k.of(M.wood, wall === 'plank' ? d.trim : beam).box(cx - sx * 0.03, cy - sy * 0.03, z0, 0.11, 0.11, STOREY)
      }
    }
  }
  for (const [i, a] of site.arches.entries())
    passage(
      k,
      it,
      a,
      i,
      groundWall === 'timber' || groundWall === 'plank' ? M.plank : codeOf[groundWall],
      groundColor,
      d,
    )

  // ---- the roof
  const [hl, hd] = [it.l / 2 + jut, it.d / 2 + jut]
  if (look.roof === 'flat') flatRoof(k, it, site, s, d, color, codeOf[look.wall])
  else {
    const c = 1 / Math.hypot(1, s.pitch)
    const sn = s.pitch * c
    const ov = EAVE
    const high = (hd + ov) / c
    const ends: [number, number] = [-hl - (shut[0] ? reach[0]! : GABLE), hl + (shut[1] ? reach[1]! : GABLE)]
    const hip = look.roof === 'hip'
    const half = look.roof === 'half'
    const p2 = s.pitch * (hip ? 1.1 : 1.15)
    /** How far in the slope is cut at a height along it. */
    const cut = (v: number, e: number) => {
      if (shut[e] || (!hip && !half)) return ends[e]! - 0
      const z = v * sn - ov * s.pitch
      const from = hip ? hl + ov : hl + GABLE
      const t = hip ? (z + ov * p2) / p2 : Math.max(0, (z - s.rise * 0.58) / p2 + GABLE)
      return (e ? 1 : -1) * Math.max(0, from - t)
    }
    if (hip) {
      if (!shut[0]) ends[0] = -hl - ov
      if (!shut[1]) ends[1] = hl + ov
    }
    for (const side of [0, 1]) {
      const flip = side === 1
      const o: V3 = [0, (flip ? 1 : -1) * (hd + ov), s.eave - ov * s.pitch]
      k.on(o, [flip ? -1 : 1, 0, 0], [0, flip ? -c : c, sn], [0, flip ? sn : -sn, c], () => {
        const [a, b] = flip ? [-ends[1], -ends[0]] : ends
        cover(
          k,
          `r${side}`,
          look,
          [a, b],
          high,
          flip ? (v) => -cut(v, 1) : (v) => cut(v, 0),
          flip ? (v) => -cut(v, 0) : (v) => cut(v, 1),
          seed + side,
          flip,
          0.1 + floors * 0.05,
        )
        // Boards below, and the ends of the rafters.
        k.piece(`s${side}`, 0, 0, 0, 0.12)
        k.of(M.plank, '#6a5038').quad(
          [b, 0.02, -0.03],
          [a, 0.02, -0.03],
          [a, (ov + 0.1) / c, -0.03],
          [b, (ov + 0.1) / c, -0.03],
          [0, 0, b - a, 0, b - a, 0.3, 0, 0.3],
          [0, 0, -1],
        )
        if (!k.coarse) {
          k.of(M.wood, beam)
          for (let u = Math.ceil(a / 0.36) * 0.36; u < b - 0.05; u += 0.36)
            k.box(u, ov / c / 2 + 0.03, -0.1, 0.055, ov / c, 0.07)
        }
      })
    }
    const top = s.eave + s.rise
    const [ra, rb] = [cut(high, 0), cut(high, 1)]
    ridge(k, 'rr', look, [Math.min(ra, 0), 0, top + 0.03], [Math.max(rb, 0), 0, top + 0.03], seed)
    for (const e of [0, 1]) {
      if (shut[e]) continue
      const dir = e ? 1 : -1
      if (hip || half) {
        const z0 = hip ? s.eave - ov * p2 : s.eave + s.rise * 0.58 - GABLE * 0
        const w0 = hip ? hd + ov : hd * 0.42 + 0.03
        const c2 = 1 / Math.hypot(1, p2)
        const run = hip ? Math.min(hl + ov, (s.rise + ov * p2) / p2) : (s.rise * 0.42) / p2
        const h2 = run / c2 + (hip ? 0 : 0.06)
        const from = hip ? hl + ov : hl + GABLE
        k.on(
          [dir * (from + (hip ? 0 : 0.04)), 0, z0 - (hip ? 0 : 0.05)],
          [0, dir, 0],
          [-dir * c2, 0, p2 * c2],
          [dir * p2 * c2, 0, c2],
          () =>
            cover(
              k,
              `h${e}`,
              look,
              [-w0, w0],
              h2,
              (v) => -w0 * (1 - v / h2),
              (v) => w0 * (1 - v / h2),
              seed + 5 + e,
              false,
              0.2,
            ),
        )
        const apex: V3 = [dir * (from - run), 0, top + 0.03]
        for (const q of [-1, 1])
          ridge(k, `g${e}${q}`, look, [dir * from, q * w0, z0 + 0.05], apex, seed + q, 0.25, 0.085)
      }
      if (!hip) gable(k, it, site, s, e, d, color, codeOf[look.wall], half, trade)
    }
    if (trade.dormers !== false) dormers(k, it, site, s, d, color, codeOf[look.wall])
    // Somebody cooks.
    const n = trade.chimney ?? (g(80) < 0.85 ? 1 : 2)
    for (let i = 0; i < n; i++) {
      const cx =
        (hl - 0.42) * (i ? -1 : 1) * (g(81) < 0.5 ? 1 : -1) * (it.l > 3 ? 0.55 + 0.45 * g(82 + i) : 1) * (hip ? 0.5 : 1)
      const cy = (g(84 + i) - 0.5) * it.d * 0.4
      const base = roofOver(s, cx, cy) - 0.35
      const [gx, gy] = global(it, cx, cy)
      if (site.solid(gx, gy, it.z + top + 0.2)) continue
      const h = top + 0.42 + g(86 + i) * 0.3 - base
      const cw = 0.27 + g(88) * 0.08
      k.piece(`k${i}`, cx, cy, base, 0.32, true)
      const stone = look.wall === 'stone' || look.wall === 'log' || g(89) < 0.4
      k.of(stone ? M.stone : M.brick, stone ? '#a59a88' : '#a55a42').box(cx, cy, base, cw, cw, h, 0.06, true)
      k.of(M.ashlar, '#b6ab98').box(cx, cy, base + h - 0.05, cw + 0.05, cw + 0.05, 0.05)
      k.of(M.tile, '#b4623f').lathe(
        cx,
        cy,
        base + h,
        [
          [0.075, 0],
          [0.06, 0.16],
          [0.075, 0.17],
        ],
        8,
        false,
      )
      if (g(90) < 0.4)
        k.lathe(
          cx + 0.0,
          cy + cw * 0.3,
          base + h,
          [
            [0.05, 0],
            [0.045, 0.1],
          ],
          7,
          false,
        )
      k.mark('smoke', [cx, cy, base + h + 0.2])
    }
    k.mark('ridge', [ra * 0.6, 0, top + 0.08], 0, Math.max(0.2, (rb - ra) * 0.6))
  }
  footing(k, it, site, d, beam)
  if (!site.alone || seed) outside(k, it, site, d, doors, trade)
}
/** A round window. */
export const round = (k: Mason, u: number, v: number, r: number, dice: number, trim: string) => {
  const n = 10
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * 6.2832, ((i + 1) / n) * 6.2832]
    const at = (g: number, q: number, y: number): V3 => [u + Math.cos(g) * q, y, v + Math.sin(g) * q]
    k.raw(M.glass, dice, 0).quad(
      [u, -0.008, v],
      at(a, r, -0.008),
      at(b, r, -0.008),
      at(b, r, -0.008),
      [
        0.5,
        0.5,
        0.5 + Math.cos(a) * 0.48,
        0.5 + Math.sin(a) * 0.48,
        0.5 + Math.cos(b) * 0.48,
        0.5 + Math.sin(b) * 0.48,
        0.5 + Math.cos(b) * 0.48,
        0.5 + Math.sin(b) * 0.48,
      ],
      [0, -1, 0],
    )
    k.of(M.ashlar, trim).quad(
      at(a, r, -0.035),
      at(a, r * 1.3 + 0.02, -0.035),
      at(b, r * 1.3 + 0.02, -0.035),
      at(b, r, -0.035),
      [a, 0, a, 0.05, b, 0.05, b, 0],
      [0, -1, 0],
    )
    k.quad(
      at(b, r * 1.3 + 0.02, -0.035),
      at(a, r * 1.3 + 0.02, -0.035),
      at(a, r * 1.3 + 0.02, 0),
      at(b, r * 1.3 + 0.02, 0),
      [0, 0, 0.1, 0, 0.1, 0.05, 0, 0.05],
    )
  }
  k.of(M.paint, trim)
    .box(u, -0.014, v - r, 0.016, 0.014, r * 2)
    .box(u, -0.014, v - 0.008, r * 2, 0.014, 0.016)
}
