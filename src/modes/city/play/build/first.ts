import { must } from '../../../../core/must'
import { sunSide } from '../../render/sky'
import type { Biome } from '../../biomes/biome'
import type { Ground, Nature } from './ground'

/** Where it begins: a sunny piece of level ground with something lovely behind it, and from which side one looks at it. */

export interface First {
  x: number
  y: number
  yaw: number
  tilt: number
  far: number
  hour: number
}

/** Where the sun is at that hour: which way, and how much higher with every step. */
const sunAt = (hour: number): [number, number, number] => {
  const [x, y] = sunSide(hour)
  const flat = Math.hypot(x, y) || 1
  return [x / flat, y / flat, Math.max(0.2, Math.max(0, Math.sin(((hour - 6) / 13) * Math.PI)) ** 0.8 * 1.03) / flat]
}
const LIKED: Partial<Record<Biome, number>> = {
  downtown: 8,
  highland: 7,
  autumn: 8,
  blossom: 9,
  coast: 8,
  redwood: 3,
  savanna: 4,
  rice: 4,
}

export const first = (land: Ground, nature: Nature, hours: Array<number>): First => {
  const { min, max } = land
  const mid = { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2 }
  /** Does the sun get to it? */
  const lit = (x: number, y: number, z: number, [sx, sy, sz = 0]: [number, number, number]) => {
    const top = (max.z - z) / sz
    for (let d = 0.9; d < Math.min(150, top); d += d < 12 ? 0.9 : 2.2)
      if (land.at(x + sx * d, y + sy * d) > z + sz * d + 0.3) return false
    return true
  }
  // The best level places, no two of them close together.
  const all: Array<{ x: number; y: number; z: number; s: number }> = []
  for (let i = 0; i < 5000; i++) {
    const [x, y] = [min.x + ((i * 0.754877) % 1) * (max.x - min.x), min.y + ((i * 0.56984) % 1) * (max.y - min.y)]
    const z = land.at(x, y)
    if (!(z > -Infinity)) continue
    const s =
      Math.min(8, land.of(land.brink, x, y)) +
      Math.min(9, land.of(land.wall, x, y)) +
      Math.min(5, land.of(land.shore, x, y)) -
      land.steep(x, y) * 9 +
      land.rank(z) * 7 +
      (LIKED[land.biome(x, y)] ?? 0)
    all.push({ x, y, z, s })
  }
  all.sort((a, b) => b.s - a.s)
  const few: typeof all = []
  for (const a of all) {
    if (few.length >= 70) break
    if (!few.some((b) => Math.hypot(a.x - b.x, a.y - b.y) < 5)) few.push(a)
  }
  let best = { x: mid.x, y: mid.y, yaw: 0.5, tilt: 0.6, far: 26, hour: hours[0]!, s: -Infinity }
  for (const [n, hour] of hours.entries()) {
    const suns = [0.1, 0.9, 1.9].map((h) => sunAt(hour + h))
    for (const p of few) {
      let sun = 0
      for (let k = 0; k < 9; k++) {
        const [x, y] = [p.x + Math.cos(k * 2.4) * k * 0.9, p.y + Math.sin(k * 2.4) * k * 0.9]
        const z = land.over(x, y)
        if (z > -Infinity) for (const q of suns) if (lit(x, y, z, q)) sun += 1 / 27
      }
      const s0 = p.s + sun * 38 - n * 3
      if (s0 + 44 < best.s) continue
      for (let k = 0; k < 16; k++) {
        const yaw = (k / 16) * 6.2832
        const [bx, by] = [Math.sin(yaw), -Math.cos(yaw)]
        const [tilt, far] = [0.56, 25]
        // Nothing between the eye and it.
        let clear = true
        for (let d = 1; clear && d < far * 0.85 + 2; d += 0.8)
          if (land.over(p.x + bx * d, p.y + by * d) > p.z + 0.4 + d * Math.tan(tilt) * 0.96) clear = false
        if (!clear) continue
        // From behind, the sun a little to the side: the fronts are lit, and the shades have length.
        let s = s0 + 9 * (1 - Math.abs(bx * suns[0]![0] + by * suns[0]![1] - 0.5))
        let [bright, water, wall, deep, seen] = [0, 0, 0, 0, 0]
        for (const [d = 0, wide] of [
          [-6, 4],
          [4, 6],
          [11, 9],
          [20, 14],
          [34, 20],
        ] as const)
          for (const e of [-1, -0.35, 0.35, 1]) {
            const [x, y] = [p.x - bx * d - by * wide * e, p.y - by * d + bx * wide * e]
            const h = land.over(x, y)
            seen++
            if (!(h > -Infinity) || h < p.z - 4) {
              deep++
              continue
            }
            if (h > p.z + d * 0.6 + 4) {
              wall++
              continue
            }
            const w = land.water(x, y)
            if (!Number.isNaN(w)) water++
            if (lit(x, y, h, must(suns[0], 'sun'))) bright++
          }
        s += (bright / seen) * 24 + Math.min(3, water) * 2.6 + Math.min(4, deep) * 1.3 - wall * 1.4
        s +=
          Math.min(8, nature.trees(p.x - bx * 13, p.y - by * 13, 9, p.z)) * 0.7 -
          Math.min(9, nature.trees(p.x, p.y, 4.5, p.z)) * 1.1 -
          Math.min(9, nature.trees(p.x + bx * 11, p.y + by * 11, 6, p.z)) * 0.8
        if (s > best.s) best = { x: p.x, y: p.y, yaw, tilt, far, hour, s }
      }
    }
  }
  return best
}
