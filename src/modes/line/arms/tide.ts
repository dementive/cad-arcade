import { BufferAttribute, Color, ShaderMaterial, DoubleSide } from 'three'
import { ball, box, clock, hoop, lathe, lump, MAT, rod, SPECTRUM, TAU, wire, type XYZ } from '../kit'
import type { Tier } from '../tables'
import type { Model } from './kit'
import { BRASS, Bolts, FROST, GUN, HUE, Kit, SIDE, STEEL, round } from './kit'

/** A drop of sea with nothing under it. */
const water = (hue: string, kick: { value: number }) =>
  new ShaderMaterial({
    uniforms: { uClock: clock, uKick: kick, uHue: { value: new Color(hue) } },
    vertexShader: `uniform float uClock, uKick; varying vec3 vN, vV; varying float vH;
      float wob(vec3 p){ return sin(p.x * 7. + uClock * 2.6) * .05 + sin(p.y * 9. - uClock * 3.1) * .04 + sin(p.z * 8. + uClock * 2.2 + p.x * 4.) * .05; }
      void main(){ vec3 n = normalize(position); float r = length(position); float h = wob(n) * (1. + uKick * 3.); vec3 p = n * r * (1. + h);
        vec3 a = normalize(cross(n, vec3(.3, .5, .8))), b = cross(n, a); vec3 pa = normalize(n + a * .06), pb = normalize(n + b * .06);
        vec3 nn = normalize(cross(pa * (1. + wob(pa) * (1. + uKick * 3.)) - n * (1. + h), pb * (1. + wob(pb) * (1. + uKick * 3.)) - n * (1. + h)));
        vH = h; vec4 q = modelViewMatrix * vec4(p, 1.); vN = normalMatrix * nn; vV = -q.xyz; gl_Position = projectionMatrix * q; }`,
    fragmentShader: `uniform float uClock; uniform vec3 uHue; varying vec3 vN, vV; varying float vH; ${SPECTRUM}
      void main(){ vec3 n = normalize(vN), v = normalize(vV); float nv = max(0., dot(n, v)); float f = pow(1. - nv, 3.); vec3 r = reflect(-v, n);
        vec3 c = mix(uHue * .22, uHue * .8, smoothstep(-.1, .12, vH)); c = mix(c, spectrum(nv * .8 + r.y * .3) * .9 + .1, .3);
        c += f * vec3(.8, 1., 1.) + pow(max(0., r.y * .7 + r.x * .5 + .1), 22.) * 2.5; gl_FragColor = vec4(c, 1.); }`,
  })

/** A press that hits the ground, with something heavy floating in it that is the wrong way up. */
export const tide = (tier: Tier): Model => {
  const k = new Kit(HUE.tide, tier)
  const b = new Bolts(k)
  const kick = { value: 0 }
  const sea = k.adopt(water(HUE.tide, kick))
  k.moves.push((m) => (kick.value = Math.exp(-m.since * 1.6)))
  if (tier === 5) {
    // The turbine: everything goes down it and comes round again.
    const funnel = k.group([0, 0, 0.2])
    const swirl = k.adopt(
      new ShaderMaterial({
        uniforms: { uClock: clock, uHue: { value: new Color(HUE.tide) } },
        vertexShader:
          'varying vec2 vU; varying vec3 vN, vV; void main(){ vU = uv; vec4 q = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -q.xyz; gl_Position = projectionMatrix * q; }',
        fragmentShader: `uniform float uClock; uniform vec3 uHue; varying vec2 vU; varying vec3 vN, vV; ${SPECTRUM} void main(){ float s = sin((vU.x * 5. + vU.y * 3.) * 6.2832 - uClock * 9.); float f = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.); vec3 c = mix(uHue * .25, uHue * 1.2, smoothstep(.1, .9, s)) + f * .7; c = mix(c, spectrum(vU.y + uClock * .1), .25); gl_FragColor = vec4(c, 1.); }`,
        side: DoubleSide,
      }),
    )
    const funnelMesh = k.mesh(
      [
        lump(
          lathe(
            [
              [0.05, 0],
              [0.08, 0.25],
              [0.16, 0.6],
              [0.36, 0.95],
              [0.68, 1.12],
            ],
            48,
          ),
          '#fff',
        ),
      ],
      swirl,
      funnel,
    )
    // lump() drops the uvs, so the swirl is put back by hand.
    const g = funnelMesh.geometry
    const p = g.getAttribute('position')
    const uv = new Float32Array(p.count * 2)
    for (let i = 0; i < p.count; i++) {
      uv.set([Math.atan2(p.getY(i), p.getX(i)) / TAU + 0.5, p.getZ(i)], i * 2)
    }
    g.setAttribute('uv', new BufferAttribute(uv, 2))
    b.metal.push(
      ...[0.34, 0.5, 0.66].map((z, i) => lump(hoop(0.3 + i * 0.035, 0.055, 36), '#d98a4a', [0, 0, z])),
      ...round(4, 0.46, 0.78).map(([x, y]) => lump(box(0.09, 0.09, 0.95, 0.02), GUN, [x, y, 0.62])),
      lump(hoop(0.72, 0.045, 48), STEEL, [0, 0, 1.32]),
    )
    b.glow.push(
      ...round(4, 0.46, 0.78).map(([x, y]) => lump(box(0.1, 0.03, 0.4), HUE.tide, [x * 1.03, y * 1.03, 0.62])),
    )
    b.radar([-0.5, 0, 1.5], 0.2, 0.9)
    b.trigger([0.56, 0, 0.42])
    k.muzzle.position.set(0, 0, 1)
    return b.done()
  }
  const Z = tier === 4 ? 0.98 : 0.9
  const drop = k.mesh([lump(ball(tier >= 3 ? 0.27 : 0.23, 40), '#fff')], sea, k.group([0, 0, Z]))
  k.moves.push((m) => {
    drop.position.z = Math.sin(clock.value * 1.3) * 0.03 + Math.exp(-m.since * 2) * 0.28 * Math.sin(m.since * 7)
    drop.scale.setScalar(1 + 0.3 * Math.exp(-m.since * 3))
  })
  k.muzzle.position.set(0, 0, Z)
  for (let i = 0; i < (tier === 0 ? 1 : 2); i++) {
    const h = k.mesh([lump(hoop(0.36 + i * 0.06, 0.03, 52), ['#eafffb', '#dbe4ff'][i]!)], MAT.pearl, k.group([0, 0, Z]))
    h.rotation.set(i, i * 1.3, 0)
    k.moves.push((m) => {
      const v = (i % 2 !== 0 ? -1 : 1) * (0.9 + 7 * Math.exp(-m.since * 1.2)) * m.dt
      h.rotation.x += v
      h.rotation.y += v * 0.6
    })
  }
  // Pistons, and the block they drive into the floor.
  const n = tier === 0 ? 2 : tier === 4 ? 16 : 4
  const R = tier === 4 ? 0.5 : 0.4
  const at = round(n, R, n === 4 ? Math.PI / 4 : 0)
  const w = tier === 4 ? 0.048 : 0.065
  b.paint.push(...at.map(([x, y]) => lump(rod(w, 0.36), tier >= 2 ? '#8a6a5c' : GUN, [x, y, 0.32])))
  b.metal.push(...at.map(([x, y]) => lump(hoop(w, 0.014, 16), BRASS, [x, y, 0.5])))
  const block = k.group([0, 0, 0.62])
  const plate =
    tier === 0
      ? lump(box(0.62, 0.2, 0.08, 0.02), STEEL, [0, 0, 0], [0, 0, Math.PI / 2])
      : lump(
          lathe(
            [
              [0.02, -0.12],
              [0.2, -0.12],
              [0.24, -0.05],
              [R + 0.09, -0.02],
              [R + 0.09, 0.06],
              [0.02, 0.06],
            ],
            tier === 4 ? 36 : 8,
          ),
          tier >= 1 ? '#39423f' : STEEL,
        )
  k.mesh([plate, ...at.map(([x, y]) => lump(rod(w * 0.55, 0.34), '#eef3ff', [x, y, -0.16]))], MAT.metal, block)
  if (tier !== 0) {
    k.mesh([lump(hoop(R + 0.09, 0.012, 40), HUE.tide, [0, 0, 0.02])], MAT.glow, block)
  }
  k.moves.push((m) => (block.position.z = 0.62 - 0.2 * Math.exp(-m.since * 5) + 0.012 * Math.sin(clock.value * 3)))
  if (tier >= 2) {
    // Plates of a metal that does not mind.
    const plates = tier === 4 ? 8 : 4
    b.paint.push(
      ...round(plates, tier === 4 ? 0.59 : 0.5).map(([x, y], i) =>
        lump(
          box(0.05, tier === 4 ? 0.36 : 0.42, 0.34, 0.015),
          i % 2 !== 0 ? '#a58474' : '#947263',
          [x, y, 0.32],
          [0, 0, (i / plates) * TAU],
        ),
      ),
    )
    if (tier < 4) {
      b.radar([-0.42, 0, 1.36], 0.2, 0.9)
    }
  }
  if (tier === 3) {
    for (const s of [-1, 1]) {
      const f = k.group([0, s * 0.62, 0.52])
      k.mesh(
        [
          lump(rod(0.24, 0.075, undefined, 30), '#2b3040', [0, 0, 0], SIDE),
          lump(hoop(0.24, 0.03, 36), STEEL, [0, 0, 0], SIDE),
          ...[0, 1, 2].map((i) => lump(box(0.4, 0.09, 0.035), BRASS, [0, 0, 0], [0, (i / 3) * Math.PI, 0])),
        ],
        MAT.metal,
        f,
      )
      k.moves.push((m) => (f.rotation.y += s * (2.5 + 14 * Math.exp(-m.since * 1.5)) * m.dt))
    }
    b.paint.push(lump(box(0.12, 0.42, 0.3, 0.02), FROST, [0.56, 0, 0.36]))
    b.metal.push(
      ...Array.from({ length: 6 }, (_, i) => lump(box(0.15, 0.02, 0.32), STEEL, [0.565, -0.17 + i * 0.068, 0.36])),
      lump(
        wire(
          [
            [0.56, 0.15, 0.52],
            [0.5, 0.22, 0.66],
            [0.34, 0.2, 0.66],
          ],
          0.024,
          14,
        ),
        STEEL,
      ),
    )
    b.trigger([-0.62, 0, 0.36])
  }
  if (tier === 4) {
    // Nine hundred tons, held up by very little.
    b.metal.push(
      ...[-1, 1].flatMap((s) => [
        lump(box(0.12, 0.09, 1.5, 0.02), GUN, [0, s * 0.68, 0.85]),
        lump(rod(0.03, 1.3), '#eef3ff', [0.1, s * 0.68, 0.95]),
      ]),
      lump(box(0.2, 1.46, 0.14, 0.03), GUN, [0, 0, 1.92]),
    )
    const hammer = k.group([0, 0, 1.55])
    k.mesh(
      [
        lump(
          lathe(
            [
              [0.02, -0.2],
              [0.3, -0.2],
              [0.42, -0.1],
              [0.42, 0.12],
              [0.3, 0.2],
              [0.02, 0.2],
            ],
            8,
          ),
          '#39423f',
        ),
        lump(box(0.16, 1.3, 0.1), STEEL),
      ],
      MAT.metal,
      hammer,
    )
    k.mesh([lump(hoop(0.42, 0.02, 8), HUE.tide, [0, 0, 0.01], [0, 0, 0])], MAT.glow, hammer)
    k.moves.push((m) => (hammer.position.z = 1.6 - 0.32 * Math.exp(-m.since * 2.4)))
    const bank = [-0.3, 0.3].flatMap((y) => [0, 1, 2, 3].map((i) => [-0.42, y, 0.3 + i * 0.16] satisfies XYZ))
    b.paint.push(...bank.map((p) => lump(rod(0.09, 0.12), '#2b3040', [p[0] - 0.22, p[1], p[2]])))
    b.glow.push(...bank.map((p) => lump(hoop(0.09, 0.012, 20), HUE.tide, [p[0] - 0.22, p[1], p[2] + 0.02])))
    b.radar([0.62, 0, 1.15], 0.3, 1, 1.2)
  }
  return b.done()
}
