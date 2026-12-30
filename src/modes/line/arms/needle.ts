import type { Object3D } from 'three'
import { Color, Mesh, ShaderMaterial, DoubleSide, PlaneGeometry } from 'three'
import { ball, box, clock, cone, hoop, lump, MAT, rod, wire } from '../kit'
import type { Tier } from '../tables'
import type { Model, Mood } from './kit'
import { BRASS, Bolts, DARK, FROST, GUN, HUE, Kit, LIE, STEEL, bar, ringAt, round } from './kit'

const portal = (hue: string) =>
  new ShaderMaterial({
    uniforms: { uClock: clock, uHue: { value: new Color(hue) } },
    vertexShader:
      'varying vec2 vU; void main(){ vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uClock; uniform vec3 uHue; varying vec2 vU; void main(){ float r = length(vU); if (r > 1.) discard; float a = atan(vU.y, vU.x); float s = .5 + .5 * sin(a * 2. + 7. * r - uClock * 6.); gl_FragColor = vec4(mix(vec3(.01, .0, .03), uHue, s * smoothstep(.1, 1., r) * .9), 1.); }`,
    side: DoubleSide,
  })

/** A lance in several places at once: it goes in at one ring and comes out at the next. */
export const needle = (tier: Tier): Model => {
  const k = new Kit(HUE.needle, tier)
  const b = new Bolts(k)
  const pipes = k.adopt(portal(HUE.needle))
  const kick = (m: Mood) => Math.exp(-m.since * 7)
  const alloy = tier >= 2 ? '#ffb08a' : '#e8eefc'
  const gate = (x: number, y: number, z: number, r: number) => {
    b.metal.push(ringAt(r, r * 0.17, DARK, [x, y, z], 26), ringAt(r, r * 0.09, BRASS, [x + 0.018, y, z], 26))
    const d = new Mesh(new PlaneGeometry(r * 1.9, r * 1.9), pipes)
    k.geometry.push(d.geometry)
    d.position.set(x, y, z)
    d.rotation.y = Math.PI / 2
    k.head.add(d)
  }
  b.metal.push(lump(rod(0.1, 0.56, 0.07), DARK, [0, 0, 0.4]))
  if (tier === 5) {
    // Six of them, and the sky.
    const H = 0.88
    b.paint.push(
      lump(box(0.5, 0.36, 0.34, 0.05), '#a32a1c', [-0.2, 0, H]),
      lump(box(0.52, 0.38, 0.05), DARK, [-0.2, 0, H - 0.08]),
    )
    const wheel = k.group([0.06, 0, H])
    k.mesh(
      [
        ...round(6, 0.14).flatMap(([y, z]) => [
          bar(0.043, 0.6, alloy, [0, y, z], 12),
          lump(cone(0.043, 0.15, 12), '#ffffff', [0.67, y, z], LIE),
        ]),
        ringAt(0.17, 0.028, GUN, [0.2, 0, 0]),
        ringAt(0.17, 0.028, GUN, [0.46, 0, 0]),
        bar(0.06, 0.5, DARK, [0, 0, 0]),
      ],
      MAT.metal,
      wheel,
    )
    k.moves.push((m) => (wheel.rotation.x += (0.6 + 24 * Math.exp(-m.since * 1.6)) * m.dt))
    b.paint.push(...[0.1, 0.16, 0.22].map((x) => ringAt(0.205, 0.022, FROST, [x, 0, H], 26)))
    gate(0.92, 0, H, 0.26)
    b.belt([-0.24, 0.5, 0.4], [-0.1, 0.2, H], '#ff8a70', 0.3)
    b.radar([-0.3, 0, 1.5], 0.22, 0.5, 4)
    b.tank([-0.2, -0.36, 0.5], [0.1, -0.2, H])
    b.trigger([-0.52, 0, H - 0.2])
    k.muzzle.position.set(0.95, 0, H)
    return b.done()
  }
  const H = 0.82
  b.paint.push(lump(box(0.3, 0.2, 0.24, 0.04), '#a32a1c', [0, 0, H - 0.08]))
  const jumps = tier === 0 ? 1 : tier < 4 ? 2 : 4
  const slide: Array<{ o: Object3D; x: number }> = []
  const long = tier === 4 ? 0.52 : tier === 0 ? 0.5 : 0.42
  let x = tier === 4 ? -0.75 : -0.55
  let z = H
  let side = 0
  for (let i = 0; i <= jumps; i++) {
    const last = i === jumps
    const w = tier === 4 ? 0.075 - i * 0.008 : 0.055
    const len = last ? long * 1.25 : long
    const piece = k.mesh(
      [
        bar(w, last ? len * 0.62 : len, i !== 0 ? alloy : tier >= 2 ? '#ff9a74' : '#c3cbe0', [0, 0, 0], 14),
        ...(last ? [lump(cone(w * 1.5, len * 0.42, 14), '#ffffff', [len * 0.82, 0, 0], LIE)] : []),
        // Stages that push it along.
        ...Array.from({ length: tier === 0 ? 1 : 2 }, (_, j) =>
          ringAt(w * 1.35, w * 0.34, j % 2 !== 0 ? BRASS : GUN, [len * (0.25 + j * 0.25), 0, 0], 18),
        ),
      ],
      MAT.metal,
      k.head,
      [x, side, z],
    )
    slide.push({ o: piece, x })
    if (i !== 0) {
      gate(x, side, z, 0.14)
    }
    if (!last) {
      gate(x + len, side, z, 0.14)
    } else {
      k.muzzle.position.set(x + len, side, z)
    }
    if (i !== 0) {
      b.metal.push(
        lump(
          wire(
            [
              [0, 0, H - 0.1],
              [x * 0.6, side * 0.5, z - 0.24],
              [x + 0.02, side, z - 0.15],
            ],
            0.026,
            14,
          ),
          STEEL,
        ),
      )
    }
    x += len * 0.7
    z += i % 2 !== 0 ? -0.22 : 0.27
    side = i % 2 !== 0 ? 0 : 0.17 * (i % 4 !== 0 ? -1 : 1)
  }
  k.moves.push((m) => slide.forEach((s) => (s.o.position.x = s.x + 0.02 * Math.sin(clock.value * 1.4) - 0.2 * kick(m))))
  if (tier >= 1) {
    // Six rounds, tips up, each too heavy to lift.
    b.paint.push(
      lump(box(0.36, 0.14, 0.2, 0.02), GUN, [0.02, -0.2, 0.56]),
      lump(box(0.1, 0.2, 0.08), DARK, [0.02, -0.1, 0.52]),
    )
    b.glow.push(...[0, 1, 2, 3, 4].map((i) => lump(cone(0.03, 0.12, 8), '#fff0e8', [-0.11 + i * 0.066, -0.2, 0.72])))
  }
  if (tier >= 2) {
    b.scope([-0.36, 0.26, 1.22], tier === 4 ? 0.75 : 0.55, tier === 4 ? 0.12 : 0.09, '#ffb3a0')
    b.metal.push(
      lump(
        wire(
          [
            [0, 0.05, H],
            [-0.05, 0.22, 0.95],
            [-0.1, 0.26, 1.1],
          ],
          0.03,
          12,
        ),
        STEEL,
      ),
    )
  }
  if (tier >= 3) {
    b.legs(tier === 4 ? 6 : 3, 0.57)
    b.glow.push(...round(6, 0.17).map(([cx, cy]) => lump(ball(0.022, 8), '#ff8a70', [cx, cy, 0.62])))
    b.metal.push(lump(hoop(0.17, 0.03, 30), STEEL, [0, 0, 0.62]))
    if (tier === 3) {
      b.tank([-0.1, 0.3, 0.52], [-0.3, 0.05, H + 0.05])
      b.paint.push(...[0, 1, 2, 3].map((i) => ringAt(0.085, 0.018, FROST, [-0.5 + i * 0.05, 0, H], 18)))
      b.trigger([-0.2, -0.04, H - 0.3])
    } else {
      b.paint.push(...[-1, 1].map((s) => lump(rod(0.09, 0.34), '#5c1a12', [-0.28, s * 0.3, 0.32])))
      b.glow.push(...[-1, 1].map((s) => lump(hoop(0.092, 0.014, 20), '#ff8a70', [-0.28, s * 0.3, 0.36])))
    }
  }
  return b.done()
}
