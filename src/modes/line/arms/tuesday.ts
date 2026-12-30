import { must } from '../../../core/must'
import { Mesh, MeshBasicMaterial, AdditiveBlending } from 'three'
import { ball, box, hoop, lathe, lump, MAT, rod, wire, type XYZ } from '../kit'
import type { Tier } from '../tables'
import type { Model } from './kit'
import { BRASS, Bolts, CYAN, DARK, FROST, GUN, HUE, Kit, LIE, SIDE, STEEL, bar, ringAt, round } from './kit'

/** A carbine whose moving parts are also still where they were a moment ago. */
export const tuesday = (tier: Tier): Model => {
  const k = new Kit(HUE.tuesday, tier)
  const b = new Bolts(k)
  const plated = tier >= 2
  const body = plated ? '#8fa9e8' : '#5a617c'
  const late = k.adopt(
    new MeshBasicMaterial({
      color: '#ffb84a',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  )
  const echo = (o: Mesh, axis: 'x' | 'z') => {
    const then = new Mesh(o.geometry, late)
    then.position.copy(o.position)
    then.scale.setScalar(1.07)
    must(o.parent, 'parent').add(then)
    const log: Array<number> = []
    k.moves.push(() => {
      log.push(o.rotation[axis])
      if (log.length > 26) {
        then.rotation[axis] = must(log.shift())
      }
    })
  }
  /** A slotted ring that whirls when it fires, and its own past. */
  const whirl = (at: XYZ, r: number, v: number, axis: 'x' | 'z' = 'x', teeth = 6) => {
    const flat = axis === 'z'
    const o = k.mesh(
      [
        lump(hoop(r, 0.028, 36), BRASS, [0, 0, 0], flat ? [0, 0, 0] : LIE),
        ...round(teeth, r).map(([c, s]) => lump(box(0.07, 0.07, 0.07, 0.012), '#fff3d0', flat ? [c, s, 0] : [0, c, s])),
      ],
      MAT.metal,
      k.head,
      at,
    )
    k.moves.push((m) => (o.rotation[axis] += (v + 11 * Math.exp(-m.since * 2.5) * Math.sign(v)) * m.dt))
    echo(o, axis)
  }
  if (tier === 5) {
    // No barrel: it goes everywhere at once.
    b.paint.push(
      lump(
        lathe(
          [
            [0.02, 0.1],
            [0.34, 0.1],
            [0.3, 0.34],
            [0.16, 0.5],
            [0.16, 1],
            [0.24, 1.12],
            [0.02, 1.12],
          ],
          28,
        ),
        body,
      ),
    )
    b.glow.push(
      ...[0.58, 0.7, 0.82, 0.94].map((z) => lump(hoop(0.165, 0.018, 30), '#ffd98a', [0, 0, z])),
      lump(ball(0.13, 18), '#fff1b8', [0, 0, 1.24]),
    )
    whirl([0, 0, 0.76], 0.74, 0.8, 'z', 12)
    whirl([0, 0, 1.24], 0.42, -1.3, 'z', 8)
    b.metal.push(
      ...round(3, 1).map(([x, y]) =>
        lump(
          wire(
            [
              [x * 0.16, y * 0.16, 0.66],
              [x * 0.44, y * 0.44, 0.7],
              [x * 0.7, y * 0.7, 0.76],
            ],
            0.022,
            10,
          ),
          STEEL,
        ),
      ),
    )
    b.tank([-0.05, 0.42, 0.3], [0.1, 0.16, 0.6], 0.42, 0.1)
    b.tank([-0.05, -0.42, 0.3], [0.1, -0.16, 0.6], 0.42, 0.1)
    b.trigger([-0.46, 0, 0.36])
    k.muzzle.position.set(0, 0, 1.24)
    return b.done()
  }
  const H = 0.76
  const L = tier === 4 ? 0.85 : 0.52
  b.metal.push(
    lump(rod(0.07, 0.5), DARK, [-0.05, 0, 0.36]),
    bar(0.055, L, plated ? '#c9d8ff' : STEEL, [0.2, 0, H]),
    bar(0.085, 0.1, GUN, [0.2 + L - 0.06, 0, H]),
    lump(box(0.34, 0.05, 0.05), DARK, [0, 0, H + 0.15]),
  )
  b.paint.push(
    lump(box(0.54, 0.2, 0.24, 0.04), body, [-0.05, 0, H]),
    lump(box(0.2, 0.15, 0.16, 0.03), DARK, [0.26, 0, H]),
  )
  b.glow.push(lump(rod(0.045, 0.02), '#fff1b8', [0.2 + L + 0.045, 0, H], LIE))
  // What it fires, cold and yellow, behind a window.
  b.glow.push(...[-1, 1].map((y) => lump(box(0.26, 0.015, 0.08), '#ffd06a', [-0.05, y * 0.103, H + 0.03])))
  whirl([0.42, 0, H], 0.17, 1.6)
  if (tier >= 1) {
    whirl([0.58, 0, H], 0.14, -2.2)
  }
  if (tier === 4) {
    whirl([0.78, 0, H], 0.17, 2)
    whirl([0.96, 0, H], 0.14, -2.6)
  }
  k.muzzle.position.set(0.22 + L, 0, H)
  if (tier >= 1) {
    // Chambers beside the receiver.
    const chambers: Array<[number, number]> =
      tier === 4
        ? [
            [-0.17, 0.09],
            [0.17, 0.09],
            [-0.17, -0.1],
            [0.17, -0.1],
          ]
        : [
            [-0.17, 0],
            [0.17, 0],
          ]
    for (const [y, z] of chambers) {
      b.metal.push(
        bar(0.075, 0.34, plated ? '#c9d8ff' : STEEL, [-0.2, y, H + z]),
        ringAt(0.08, 0.016, BRASS, [-0.12, y, H + z]),
        ringAt(0.08, 0.016, BRASS, [0.08, y, H + z]),
      )
      b.glow.push(lump(rod(0.05, 0.015), '#ffd06a', [-0.205, y, H + z], LIE))
    }
    if (tier === 4) {
      b.paint.push(
        lump(rod(0.19, 0.16, undefined, 28), GUN, [0, 0, 0.46], SIDE),
        lump(rod(0.12, 0.18, undefined, 24), '#ffb84a', [0, 0, 0.46], SIDE),
      )
    } else {
      b.paint.push(
        ...[0, 1, 2, 3].map((i) =>
          lump(
            box(0.13, 0.1, 0.09, 0.015),
            i % 2 !== 0 ? '#ffb84a' : GUN,
            [0.12 + i * i * 0.013, 0, H - 0.17 - i * 0.08],
            [0, -0.1 * i, 0],
          ),
        ),
      )
    }
  }
  if (tier >= 2) {
    b.scope([-0.22, 0, H + 0.3], tier === 4 ? 0.52 : 0.4, 0.075, '#ffe08a')
    const lens = tier === 4 ? 16 : 12
    b.glow.push(...round(lens, 0.125).map(([y, z]) => lump(ball(0.017, 6), CYAN, [0.12, y, H + 0.3 + z])))
    b.metal.push(ringAt(0.125, 0.014, DARK, [0.105, 0, H + 0.3], 30))
  }
  if (tier >= 3) {
    // A cold sleeve with fins.
    b.paint.push(
      ...Array.from({ length: 4 }, (_, i) =>
        lump(rod(0.105, 0.028, undefined, 20), FROST, [0.27 + i * 0.05, 0, H], LIE),
      ),
    )
    b.tank([-0.1, 0.34, 0.46], [0.3, 0.1, H])
    if (tier === 4) {
      b.tank([-0.1, -0.34, 0.46], [0.3, -0.1, H])
    }
    b.paint.push(
      lump(box(0.3, 0.07, 0.07, 0.02), '#1b1f30', [-0.42, 0, H + 0.03]),
      lump(box(0.09, 0.1, 0.3, 0.03), '#1b1f30', [-0.6, 0, H - 0.06]),
      lump(box(0.26, 0.05, 0.05, 0.02), '#1b1f30', [-0.44, 0, H - 0.15], [0, -0.25, 0]),
    )
    b.trigger([-0.27, 0, H - 0.22])
  }
  return b.done()
}
