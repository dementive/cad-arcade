import type { Group } from 'three'
import { Color } from 'three'
import { ball, box, clock, hoop, HUES, lathe, lump, MAT, rod, solids, TAU, wire, type XYZ } from '../kit'
import type { Tier } from '../tables'
import type { Model } from './kit'
import { Bolts, CYAN, DARK, GUN, HUE, Kit, LIE, RED, STEEL, bar, ringAt, round } from './kit'

/** Electrodes that need no wire, over the coil that made them so. */
export const choir = (tier: Tier): Model => {
  const k = new Kit(HUE.choir, tier)
  const b = new Bolts(k)
  const plated = tier >= 2
  const ring = plated ? '#f1f5ff' : '#b8c2e0'
  const floats: Array<{ o: Group; i: number; z: number }> = []
  const float = (i: number, at: XYZ, r: number, kind = i % 4) => {
    const o = k.group(at)
    const c = HUES[(i * 3 + 4) % 8]!.clone().lerp(new Color('#cfe2ff'), 0.45)
    k.mesh([lump(solids[kind]!(r), `#${c.getHexString()}`)], MAT.pearl, o)
    floats.push({ o, i, z: at[2] })
  }
  /** Copper on ceramic. */
  const coil = (x: number, y: number, z: number, r: number, turns: number, step: number) => {
    b.paint.push(lump(rod(r * 0.8, turns * step + 0.06), '#e9dcc8', [x, y, z + (turns * step) / 2]))
    b.metal.push(
      ...Array.from({ length: turns }, (_, i) =>
        lump(hoop(r, step * 0.42, 24), '#e08a4a', [x, y, z + step * (i + 0.5)]),
      ),
    )
  }
  /** Ribbed, brown, and all that stands between that and you. */
  const insulator = (x: number, y: number, z: number, n: number, r = 0.07) =>
    b.paint.push(
      ...Array.from({ length: n }, (_, i) =>
        lump(
          lathe(
            [
              [0.02, 0],
              [r, 0.01],
              [r * 0.5, 0.05],
              [0.02, 0.05],
            ],
            18,
          ),
          i % 2 !== 0 ? '#8a4a2e' : '#a35a38',
          [x, y, z + i * 0.05],
        ),
      ),
    )
  if (tier === 5) {
    const H = 0.86
    b.paint.push(
      ...[-1, 1].map((y) => lump(box(0.34, 0.07, 0.56, 0.02), GUN, [-0.14, y * 0.33, 0.5])),
      lump(box(0.24, 0.3, 0.22, 0.03), DARK, [-0.62, 0, H - 0.3]),
    )
    b.glow.push(lump(box(0.01, 0.2, 0.12), CYAN, [-0.745, 0, H - 0.28]))
    float(0, [-0.18, 0, H], 0.3, 2)
    b.metal.push(
      ringAt(0.33, 0.035, ring, [-0.18, 0, H], 40),
      ringAt(0.24, 0.04, '#e08a4a', [0.12, 0, H], 32),
      bar(0.1, 1.0, '#5c647f', [0.14, 0, H]),
      bar(0.16, 0.12, ring, [1.08, 0, H], 24, 0.12),
    )
    b.paint.push(
      ...Array.from({ length: 6 }, (_, i) =>
        lump(
          rod(0.17 - i * 0.006, 0.045, 0.12 - i * 0.006, 24),
          i % 2 !== 0 ? '#8a4a2e' : '#a35a38',
          [0.26 + i * 0.1, 0, H],
          LIE,
        ),
      ),
    )
    b.glow.push(lump(ball(0.085, 14), '#dcecff', [1.2, 0, H]))
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        b.paint.push(lump(rod(0.09, 0.36), '#31416e', [-0.36 + i * 0.2, s * 0.52, 0.32]))
        b.glow.push(lump(rod(0.05, 0.02), '#9cc8ff', [-0.36 + i * 0.2, s * 0.52, 0.51]))
      }
    }
    b.metal.push(
      lump(
        wire(
          [
            [-0.36, 0.52, 0.5],
            [-0.4, 0.4, 0.8],
            [-0.2, 0.26, 1.05],
          ],
          0.02,
          12,
        ),
        STEEL,
      ),
      lump(
        wire(
          [
            [-0.36, -0.52, 0.5],
            [-0.4, -0.4, 0.8],
            [-0.2, -0.26, 1.05],
          ],
          0.02,
          12,
        ),
        STEEL,
      ),
    )
    b.scope([0, 0.0, H + 0.42], 0.4, 0.075)
    b.metal.push(lump(rod(0.025, 0.14), STEEL, [0.1, 0, H + 0.3]))
    k.muzzle.position.set(1.24, 0, H)
  } else {
    const tall = tier === 4 ? 10 : 7
    coil(0, 0, 0.16, 0.13, tall, 0.06)
    const top = 0.16 + tall * 0.06
    b.metal.push(lump(hoop(0.2, 0.07, 36), ring, [0, 0, top + 0.09]), lump(ball(0.1, 16), ring, [0, 0, top + 0.12]))
    b.glow.push(lump(ball(0.05, 10), '#dcecff', [0, 0, top + 0.24]))
    k.muzzle.position.set(0, 0, top + 0.24)
    const n = [3, 5, 8, 11, 18][tier]!
    for (let i = 0; i < n; i++) {
      const row = i < 8 ? 0 : 1
      const inRow = row !== 0 ? i - 8 : i
      const a = (inRow / (row !== 0 ? n - 8 : Math.min(8, n))) * TAU + row * 0.3
      const r = row !== 0 ? 0.34 : 0.42 + (n > 5 ? 0.04 : 0)
      float(i, [Math.cos(a) * r, Math.sin(a) * r, top + 0.12 + row * 0.34 + (i % 2) * 0.1], 0.12 - row * 0.015)
    }
    if (tier >= 1) {
      // Twelve small ones round the big one, or four times that.
      const rows =
        tier === 4
          ? [
              [24, 0.4],
              [24, 0.55],
            ]
          : [[12, 0.4]]
      for (const [m = 0, r = 0] of rows) {
        for (const [x, y] of round(m, r)) {
          const w = tier === 4 ? 0.032 : 0.055
          b.metal.push(lump(rod(w, 0.16, undefined, 10), '#e08a4a', [x, y, 0.22]))
          b.glow.push(lump(ball(w * 0.55, 6), '#9cc8ff', [x, y, 0.32]))
        }
      }
      for (const s of tier === 4 ? [-1, 0, 1] : [0]) {
        const [x, y] = [Math.cos(Math.PI + s * 0.75) * 0.72, Math.sin(Math.PI + s * 0.75) * 0.72]
        b.paint.push(
          ...[-0.11, 0, 0.11].map((d) =>
            lump(rod(0.06, 0.42), '#31416e', [x + d * -Math.sin(s * 0.75), y + d * Math.cos(s * 0.75), 0.24]),
          ),
        )
        b.glow.push(
          ...[-0.11, 0, 0.11].map((d) =>
            lump(rod(0.035, 0.02), '#9cc8ff', [x + d * -Math.sin(s * 0.75), y + d * Math.cos(s * 0.75), 0.46]),
          ),
        )
      }
    }
    if (tier >= 2) {
      for (const a of tier === 4 ? [0, 2.1, -2.1] : [2.35]) {
        // It looks for them by itself.
        const [x, y] = [Math.cos(a) * 0.6, Math.sin(a) * 0.6]
        b.metal.push(
          lump(rod(0.02, 1.35), STEEL, [x, y, 0.72]),
          ...[0.8, 0.98, 1.16, 1.34].map((z, i) => lump(box(0.02, 0.26 - i * 0.05, 0.02), STEEL, [x, y, z], [0, 0, a])),
        )
        b.glow.push(lump(ball(0.04, 10), RED, [x, y, 1.42]))
      }
    }
    if (tier >= 3) {
      for (const a of tier === 4 ? [1.05, -1.05] : [0.8, -0.8]) {
        insulator(Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0.06, 8)
      }
    }
    if (tier === 3) {
      b.paint.push(lump(box(0.16, 0.3, 0.3, 0.02), DARK, [0.66, 0, 0.26], [0, -0.25, 0]))
      b.glow.push(
        ...[0, 1, 2, 3, 4, 5, 6].map((i) =>
          lump(
            box(0.012, 0.03, 0.05 + ((i * 5) % 7) * 0.02),
            i % 3 !== 0 ? CYAN : '#ffd34d',
            [0.755, -0.108 + i * 0.036, 0.3],
            [0, -0.25, 0],
          ),
        ),
      )
      b.metal.push(
        lump(
          wire(
            [
              [0.1, 0.5, 0.2],
              [0.3, 0.42, 0.4],
              [0, 0.24, 0.5],
              [-0.24, 0, 0.44],
              [0, -0.24, 0.38],
              [0.3, -0.42, 0.36],
              [0.1, -0.5, 0.2],
            ],
            0.028,
            44,
          ),
          '#ffe9a8',
        ),
      )
    }
  }
  k.moves.push((m) => {
    const beat = (clock.value % 0.5) / 0.5
    const go = Math.exp(-m.since * 4.5)
    for (const { o, i, z } of floats) {
      o.position.z = z + Math.sin(clock.value * 2.2 + i * 1.1) * 0.03
      o.rotation.z += (0.7 + (i % 3) * 0.3 + go * 9) * m.dt
      o.rotation.x += 0.5 * m.dt
      o.scale.setScalar(1 + go * 0.35 + (1 - beat) ** 4 * 0.06)
    }
  })
  return b.done()
}
