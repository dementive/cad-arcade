import type { Group } from 'three'
import { Color, Mesh, ShaderMaterial, PlaneGeometry, CylinderGeometry } from 'three'
import {
  ball,
  box,
  clock,
  cone,
  glassMaterial,
  hoop,
  lathe,
  lump,
  MAT,
  pill,
  rod,
  SPECTRUM,
  TAU,
  wire,
  type XYZ,
} from '../kit'
import type { Tier } from '../tables'
import type { Model } from './kit'
import { BRASS, Bolts, DARK, FROST, GUN, HUE, Kit, LIE, SIDE, STEEL, bar, ringAt, round } from './kit'

/** Nothing, with a bright edge. */
export const holeRing = (hue: string) =>
  new ShaderMaterial({
    uniforms: { uClock: clock, uHue: { value: new Color(hue) }, uShow: { value: 1 } },
    vertexShader:
      'varying vec2 vU; void main(){ vU = position.xy; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); float s = length(modelMatrix[0].xyz); c.xy += position.xy * s; gl_Position = projectionMatrix * c; }',
    fragmentShader: `uniform float uClock, uShow; uniform vec3 uHue; varying vec2 vU; ${SPECTRUM}
      void main(){ float r = length(vU), a = atan(vU.y, vU.x); if (r > 1.) discard;
        float swirl = .5 + .5 * sin(a * 3. + 9. / (r + .2) - uClock * 5.); float swirl2 = .5 + .5 * sin(a * 5. - 6. / (r + .1) + uClock * 7.);
        float edge = exp(-pow((r - .40) / .035, 2.)) * 2.6; float disc = smoothstep(.38, .46, r) * pow(1. - r, 1.6) * (1.1 + swirl * 1.6 + swirl2 * .8);
        vec3 c = mix(uHue, spectrum(a * .16 + uClock * .1), .35);
        vec3 col = c * disc * 1.5 + vec3(1., .9, .75) * edge; float al = max(step(r, .39), clamp(disc * .9 + edge, 0., 1.)) * uShow; gl_FragColor = vec4(col, al); }`,
    transparent: true,
    depthWrite: false,
  })

/** A black hole in a clamp. */
export const shy = (tier: Tier): Model => {
  const k = new Kit(HUE.shy, tier)
  const b = new Bolts(k)
  const plated = tier >= 2
  const shell = plated ? '#6b4fae' : '#4a4f74'
  const dots: Array<{ o: Group; x: number }> = []
  /** The hole, the cup it sits in, and the jaws that keep it there. */
  const hole = (y: number, z: number, r: number, jaws: number) => {
    const g = k.group([0, y, z])
    const o = new Mesh(new PlaneGeometry(2, 2), k.adopt(holeRing(HUE.shy)))
    k.geometry.push(o.geometry)
    o.scale.setScalar(r * 2.1)
    o.renderOrder = 6
    o.frustumCulled = false
    g.add(o)
    k.mesh([lump(ball(r * 0.72, 22), '#000')], MAT.void, g)
    dots.push({ o: g, x: 0 })
    b.paint.push(
      lump(
        lathe(
          [
            [0.03, 0],
            [r * 0.9, 0],
            [r * 1.25, r * 0.5],
            [r * 1.35, r * 0.9],
            [r * 1.15, r * 0.9],
            [r * 0.95, r * 0.45],
            [0.03, r * 0.3],
          ],
          30,
        ),
        shell,
        [0, y, z - r * 2.05],
      ),
    )
    b.metal.push(lump(hoop(r * 1.27, r * 0.09, 36), BRASS, [0, y, z - r * 1.15]))
    for (const [cx, cy] of round(jaws, 1, 0.5)) {
      const q = (d: number, up: number): XYZ => [cx * r * d, y + cy * r * d, z + r * up]
      b.metal.push(lump(wire([q(1.15, -1.5), q(1.75, -0.6), q(1.72, 0.45), q(1.2, 0.95)], r * 0.12, 16), STEEL))
      b.glow.push(lump(ball(r * 0.13, 8), '#c9a0ff', q(1.14, 0.98)))
    }
  }
  if (tier === 5) {
    b.paint.push(lump(rod(0.4, 0.2, 0.34), DARK, [0, 0, 0.24]))
    hole(0, 1.12, 0.42, 6)
    // The mouth, wide open.
    b.metal.push(
      lump(hoop(0.86, 0.05, 60), '#c8b4ff', [0, 0, 1.12], [0.3, 0, 0]),
      lump(hoop(0.97, 0.025, 60), BRASS, [0, 0, 1.12], [0.3, 0, 0]),
    )
    const blades = k.group([0, 0, 1.12])
    blades.rotation.x = 0.3
    const iris = k.group([0, 0, 0], blades)
    k.mesh(
      round(12, 0.76).map(([x, y], i) =>
        lump(box(0.17, 0.05, 0.02), i % 2 !== 0 ? shell : STEEL, [x, y, 0], [0.5, 0, (i / 12) * TAU + 0.5]),
      ),
      MAT.metal,
      iris,
    )
    k.moves.push((m) => (iris.rotation.z += (0.4 + 5 * Math.exp(-m.since * 1.4)) * m.dt))
    k.muzzle.position.set(0, 0, 1.12)
  } else {
    b.paint.push(lump(box(tier === 4 ? 0.34 : 0.4, tier === 4 ? 0.8 : 0.4, 0.2, 0.04), DARK, [0, 0, 0.24]))
    if (tier === 4) {
      ;[-0.32, 0.32].forEach((y) => hole(y, 0.86, 0.19, 3))
    } else {
      hole(0, 0.88, 0.2 + tier * 0.015, 3)
    }
    k.muzzle.position.set(0, 0, 0.88)
  }
  k.moves.push((m) =>
    dots.forEach((d, i) => {
      d.o.scale.setScalar((1 - 0.75 * Math.exp(-m.since * 1.1)) * (1 + 0.04 * Math.sin(clock.value * 3 + i)))
      d.o.position.x = 0.015 * Math.sin(clock.value * 23 + i * 2)
    }),
  )
  if (tier >= 1) {
    // The second wall; and six chambers, turning on.
    if (tier < 4) {
      const cage = k.adopt(glassMaterial(0.72, 0.8))
      k.mesh(
        [lump(new CylinderGeometry(0.43, 0.43, 0.5, 40, 1, true).rotateX(Math.PI / 2), '#fff', [0, 0, 0.86])],
        cage,
      )
      b.metal.push(lump(hoop(0.43, 0.022, 44), STEEL, [0, 0, 0.61]), lump(hoop(0.43, 0.022, 44), STEEL, [0, 0, 1.11]))
    }
    for (const s of tier === 4 ? [-1, 1] : [1]) {
      const drum = k.group(tier === 4 ? [-0.4, s * 0.34, 0.5] : [-0.5, 0, 0.46])
      k.mesh([bar(0.17, 0.2, GUN, [-0.1, 0, 0], 24), ringAt(0.17, 0.018, BRASS, [0.1, 0, 0])], MAT.metal, drum)
      k.mesh(
        round(6, 0.105).map(([y, z]) => lump(rod(0.038, 0.24, undefined, 12), '#b98cff', [0, y, z], LIE)),
        MAT.glow,
        drum,
      )
      k.moves.push((m) => (drum.rotation.x += (0.3 + 7 * Math.exp(-m.since * 2)) * m.dt))
    }
  }
  if (tier >= 2) {
    b.scope([-0.18, tier === 4 ? 0 : -0.5, tier === 5 ? 0.52 : tier === 4 ? 1.24 : 0.74], 0.4, 0.085, '#e6d2ff')
  }
  if (tier === 4) {
    b.metal.push(lump(rod(0.03, 0.8), STEEL, [0, 0, 0.75]))
  }
  if (tier >= 3) {
    // Coils that hold it, with luck.
    const n = tier === 3 ? 6 : 12
    const R = tier === 5 ? 0.52 : 0.5
    b.metal.push(
      ...round(n, R)
        .filter(([x]) => tier === 5 || x > -0.45)
        .map(([x, y]) => lump(rod(tier === 3 ? 0.075 : 0.055, 0.2), '#d98a4a', [x, y, 0.3])),
      lump(hoop(R, 0.02, 44), STEEL, [0, 0, 0.42]),
    )
    b.glow.push(
      ...round(n, R)
        .filter(([x]) => tier === 5 || x > -0.45)
        .map(([x, y]) => lump(hoop(tier === 3 ? 0.078 : 0.058, 0.01, 14), '#c9a0ff', [x, y, 0.3])),
    )
    if (tier < 5) {
      b.paint.push(
        ...[-1, 1].flatMap((s) =>
          Array.from({ length: 5 }, (_, i) => lump(box(0.3, 0.018, 0.24), FROST, [-0.1, s * (0.5 + i * 0.04), 0.5])),
        ),
        lump(rod(0.03, 1.26), GUN, [-0.1, 0, 0.45], SIDE),
      )
      b.trigger([-0.72, 0, 0.4])
    } else {
      b.paint.push(
        ...[-1, 1].flatMap((s) => [
          lump(pill(0.09, 0.3), '#2a1a44', [-0.3, s * 0.62, 0.34], LIE),
          lump(cone(0.09, 0.14, 16), '#b98cff', [-0.03, s * 0.62, 0.34], LIE),
        ]),
      )
    }
  }
  return b.done()
}
