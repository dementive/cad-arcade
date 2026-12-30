import { type BufferGeometry, Mesh } from 'three'
import { box, glassMaterial, hoop, lathe, lump, MAT, rod, solids, tesseract } from '../kit'
import type { Tier } from '../tables'
import type { Model } from './kit'
import { BRASS, Bolts, CYAN, DARK, FROST, GUN, HUE, Kit, LIE, STEEL, bar, ringAt, round } from './kit'

/** A cannon with a box in it that has one side too many. */
export const regret = (tier: Tier): Model => {
  const k = new Kit(HUE.regret, tier)
  const b = new Bolts(k)
  const H = 0.8
  const skin = tier === 0 ? STEEL : tier === 1 ? '#aab4d2' : tier === 5 ? '#6a7290' : '#f0b840'
  // Two cheeks hold the breech.
  b.paint.push(
    ...[-1, 1].map((y) => lump(box(0.3, 0.06, 0.5, 0.02), GUN, [-0.12, y * 0.26, 0.5])),
    lump(rod(0.24, 0.16, 0.2), DARK, [-0.12, 0, 0.24]),
  )
  const core = k.group([-0.16, 0, H])
  const r = tier >= 4 ? 0.3 : 0.25
  const glass = k.mesh([lump(solids[2]!(r), '#fff')], k.adopt(glassMaterial(0, 1.15)), core)
  k.spin(glass, 0.5, 0.31, 0.7)
  const t = tesseract(r * 0.66, r * 0.05)
  k.own.push(t.m)
  k.geometry.push(t.g)
  core.add(new Mesh(t.g, t.m))
  k.moves.push((m) => core.scale.setScalar(1 + 0.3 * Math.exp(-m.since * 5) * Math.cos(m.since * 26)))
  b.metal.push(ringAt(r + 0.02, 0.03, BRASS, [-0.16, 0, H], 32), ringAt(0.2, 0.035, GUN, [0.08, 0, H]))
  const guns = k.group([0.1, 0, H])
  k.moves.push((m) => (guns.position.x = 0.1 - 0.13 * Math.exp(-m.since * 9)))
  if (tier === 5) {
    // Two rails, and the coils that push along them.
    const L = 1.05
    k.mesh(
      [
        ...[-1, 1].map((z) => lump(box(L, 0.13, 0.06, 0.015), skin, [L / 2, 0, z * 0.095])),
        ...Array.from({ length: 6 }, (_, i) =>
          lump(box(0.07, 0.24, 0.3, 0.02), i % 2 !== 0 ? BRASS : GUN, [0.1 + i * 0.165, 0, 0]),
        ),
        lump(box(0.1, 0.2, 0.26, 0.03), DARK, [L, 0, 0]),
      ],
      MAT.metal,
      guns,
    )
    k.mesh([lump(box(L + 0.06, 0.05, 0.06), '#ff7be0', [L / 2 + 0.03, 0, 0])], MAT.glow, guns)
    b.scope([-0.1, 0, 1.28], 0.5, 0.085)
    b.metal.push(...[-1, 0, 1].map((y) => ringAt(0.045, 0.014, BRASS, [0.45, y * 0.12, 1.4 - Math.abs(y) * 0.07], 14)))
    b.belt([-0.2, 0.44, 0.42], [-0.1, 0.16, H], '#ff5bd1')
    b.trigger([-0.5, 0, 0.62])
    k.muzzle.position.set(1.2, 0, H)
    return b.done()
  }
  const wheel = k.group([0, 0, 0], guns)
  const L = tier >= 4 ? 0.62 : 0.6
  const barrels: Array<BufferGeometry> = []
  const mouths: Array<BufferGeometry> = []
  const one = (y: number, z: number, w: number, len = L) => {
    barrels.push(bar(w, len, skin, [0, y, z], 12), bar(w * 1.35, 0.07, tier >= 2 ? BRASS : GUN, [len - 0.05, y, z], 12))
    mouths.push(lump(rod(w * 0.72, 0.012, undefined, 10), '#05030c', [len + 0.025, y, z], LIE))
  }
  if (tier === 0) {
    one(0, 0, 0.115, 0.55)
  } else {
    round(8, 0.15).forEach(([y, z]) => one(y, z, 0.05))
  }
  if (tier === 4) {
    round(16, 0.27).forEach(([y, z]) => one(y, z, 0.043, 0.52))
  }
  if (tier !== 0) {
    barrels.push(ringAt(0.2, 0.022, GUN, [0.42, 0, 0]), bar(0.07, 0.5, DARK, [0, 0, 0]))
  }
  k.mesh(barrels, MAT.metal, wheel)
  k.mesh(mouths, MAT.void, wheel)
  if (tier !== 0) {
    k.moves.push((m) => (wheel.rotation.x += (0.25 + 16 * Math.exp(-m.since * 2.2)) * m.dt))
  }
  k.muzzle.position.set(0.78, 0, H)
  if (tier >= 1) {
    b.belt([-0.16, 0.46, 0.4], [-0.02, 0.16, H], '#ff5bd1')
  }
  if (tier === 4) {
    b.belt([-0.16, -0.46, 0.4], [-0.02, -0.16, H], '#ff5bd1')
  }
  if (tier >= 2) {
    // Nine lenses in a frame, or three frames of nine.
    const frames = tier === 4 ? [-0.27, 0, 0.27] : [0]
    for (const y of frames) {
      const turn = y * -0.9
      b.paint.push(lump(box(0.05, 0.27, 0.27, 0.02), DARK, [0.02 - Math.abs(y) * 0.3, y, 1.38], [0, 0, turn]))
      for (let i = 0; i < 9; i++) {
        b.glow.push(
          lump(
            rod(0.032, 0.02, undefined, 12),
            i % 2 !== 0 ? '#ffb3ec' : CYAN,
            [0.055 - Math.abs(y) * 0.3, y + ((i % 3) - 1) * 0.082, 1.38 + (Math.floor(i / 3) - 1) * 0.082],
            [0, Math.PI / 2, turn],
          ),
        )
      }
    }
    b.metal.push(lump(rod(0.03, 0.26), STEEL, [0, 0, 1.13]))
  }
  if (tier === 4) {
    b.metal.push(
      lump(
        lathe(
          [
            [0.3, 0],
            [0.46, 0.2],
            [0.43, 0.2],
            [0.28, 0.02],
          ],
          30,
        ),
        '#e07a2c',
        [0.62, 0, H],
        LIE,
      ),
    )
  }
  if (tier >= 3) {
    b.tank([-0.12, -0.36, tier === 4 ? 1.06 : 0.62], [0.2, -0.16, H + 0.1])
    b.legs(4, 0.57)
    if (tier === 3) {
      b.trigger([-0.5, 0, 0.62])
      b.paint.push(ringAt(0.225, 0.045, FROST, [0.24, 0, H], 30))
      const gyro = k.group([-0.16, 0, H])
      k.mesh([lump(hoop(0.37, 0.016, 44), STEEL)], MAT.metal, gyro)
      k.spin(gyro, 1.6, 2.3, 0)
    }
  }
  return b.done()
}
