import { or } from '../../../core/must'
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshStandardMaterial } from 'three'
import type { Level } from '../plan/build'
import type { GroundUniforms } from '../ground/ground'
import type { P2 } from '../streets/grid'
import type { Uniforms } from '../render/kit'
import { NOISE, relight } from '../render/shade'
import type { Sea } from '.'
import { type Icy, iced } from './frost'

/** As in waves.ts. */
const GRAVITY = 1.96

/**
 * Waterfalls. Every bit of water in one falls as fast as it would: `aFall` says how long it has been in the air, so whatever is drawn on it is stretched more and more, tears into
 * strands and ends as spray. Two sheets, one a little before the other, for one alone is flat.
 */
export const fallMesh = (
  falls: Level['falls'],
  heightAt: (x: number, y: number) => number,
  u: Uniforms,
  sea: Sea,
  glow: GroundUniforms,
  climate: (x: number, y: number, z: number) => number,
) => {
  const pos: Array<number> = []
  const nor: Array<number> = []
  const fall: Array<number> = []
  const index: Array<number> = []
  const all: Array<{ from: number; to: number; at: [number, number, number]; pool?: { much: number } | undefined }> = []
  for (const f of falls) {
    const from = pos.length / 3
    const [nx, ny] = [f.b[1] - f.a[1], f.a[0] - f.b[0]]
    const l = or(Math.hypot(nx, ny), 1)
    // Out over the lip: away from the water side.
    const mid: P2 = [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2]
    const sign = f.out
      ? or(Math.sign(f.out[0] * nx + f.out[1] * ny), 1)
      : heightAt(mid[0] + (nx / l) * 0.4, mid[1] + (ny / l) * 0.4) < f.top - 4
        ? 1
        : -1
    const [ox, oy] = [(nx / l) * sign, (ny / l) * sign]
    // Over the edge of the part it just thins out into the sky.
    const lands = Number.isFinite(f.bottom)
    const high = lands ? f.top - f.bottom : 26
    const time = Math.sqrt((2 * high) / GRAVITY)
    // It shoots out over the edge, not so far that it would leave its pool.
    const out = Math.min(0.24, 0.75 / time)
    const seed = f.a[0] + f.a[1] * 1.7
    const rows = Math.max(6, Math.min(20, Math.round(time * 5)))
    const wide = Math.max(2, Math.min(8, Math.round(l / 0.25)))
    for (const [k, off] of [
      [0, 0.02],
      [1, 0.1],
    ] as const) {
      const base = pos.length / 3
      for (let i = 0; i <= rows; i++) {
        const t = (i / rows) * time
        const down = Math.max(0, (GRAVITY / 2) * t * t)
        const o = 0.05 + off + out * t
        // It pulls itself together a little, then frays.
        const draw = 1 - 0.12 * Math.min(1, t) + (k !== 0 ? 0.1 : 0.04) * Math.max(0, t - 0.8)
        for (let j = 0; j <= wide; j++) {
          const s = (j / wide - 0.5) * draw
          pos.push(
            mid[0] + (f.b[0] - f.a[0]) * s + ox * o,
            mid[1] + (f.b[1] - f.a[1]) * s + oy * o,
            f.top + 0.03 - down,
          )
          nor.push(ox * 0.9, oy * 0.9, 0.3)
          fall.push(seed + s * l + k * 11.3, t, time, Math.min(0.5 - Math.abs(j / wide - 0.5), 0.5) * l)
          if (i !== 0 && j !== 0) {
            const m = base + i * (wide + 1) + j
            index.push(m - wide - 2, m - wide - 1, m, m - wide - 2, m, m - 1)
          }
        }
      }
    }
    const pool = lands
      ? {
          x: mid[0] + ox * (0.12 + out * time),
          y: mid[1] + oy * (0.12 + out * time),
          r: Math.min(2.6, 0.7 + l * 0.7 + high * 0.03),
          much: Math.min(1, 0.45 + l * 0.4),
        }
      : undefined
    if (pool) {
      sea.stir.pools.push(pool)
    }
    all.push({ from, to: pos.length / 3, at: [mid[0], mid[1], f.top], pool })
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  g.setAttribute('aFall', new BufferAttribute(new Float32Array(fall), 4))
  g.setIndex(index)
  const show = iced(g)
  /** How frozen each of them is, for whoever draws its spray. */
  const ice: Array<Icy> = all.map(({ from, to, at: [x, y, z], pool }) => {
    const much = pool?.much ?? 0
    return sea.frost.add(
      { x, y, z, wide: 0.6, climate: climate(x, y, z) },
      show(Array.from({ length: to - from }, (_, i) => from + i)),
      (o) => {
        if (pool) {
          pool.much = much * Math.max(0, 1 - o.ice * 1.6)
        }
      },
    )
  })
  const m = new MeshStandardMaterial({ side: DoubleSide, transparent: true, depthWrite: false })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 aFall, aIce; varying vec4 vFall, vIce; varying vec3 vWN;',
      )
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvFall = aFall; vIce = aIce; vWN = mat3(modelMatrix) * normal;',
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        'void main() {',
        `varying vec4 vFall, vIce; varying vec3 vWN; uniform float uNight, uTime, uPixel;\n${NOISE}
        float fallA; vec3 fallN; float fallW;
        // One row of icicles: how much of one is here, how far from its middle, and how far along it is.
        vec3 icicles(float x, float d, float high, float wide, float seed, float px){
          float q = (x + (vn(vec2(x * 1.7, d * .35)) - .5) * .1) / wide, id = floor(q), f = fract(q) - .5; vec2 h = vec2(h21(vec2(id, seed)), h21(vec2(id, seed + 4.)));
          float l = min(high * (.3 + 1.1 * h.x), 3.5 + 7. * h.x * h.x), s = d / l; f -= (h.y - .5) * .3 * smoothstep(0., .3, s);
          float half_ = (.62 - .12 * smoothstep(0., .2, s)) * pow(max(1. - s, 0.), .55) * (1. + .14 * (vn(vec2(id * 7.3, d * 5. + h.y * 40.)) - .5) + .05 * sin(d * 41. + h.y * 90.));
          return vec3(smoothstep(px / wide + .04, 0., abs(f) - half_) * step(s, 1.), clamp(f / max(half_, .04), -1., 1.), s); }
        void main() {`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
        // Everything on it was let go at one moment and is as old as it has fallen.
        float t = vFall.y, s = (t - uTime) * 2.6, x = vFall.x, end = vFall.z, px = length(vWP - cameraPosition) * uPixel;
        float torn = smoothstep(.15, 1.5, t), n1 = 1. - smoothstep(.02, .1, px), n2 = 1. - smoothstep(.008, .05, px);
        // It swings a little on the way down.
        x += (vn(vec2(s * .5, 3.)) - .5) * .16 * torn;
        float a = vn(vec2(x * 4.3, s * 1.3)), b = mix(.5, vn(vec2(x * 12., s * 3.1 + 5.)), n1), c = mix(.5, vn(vec2(x * 37., s * 8.3)) * .6 + vn(vec2(x * 61., s * 17.)) * .4, n2);
        float strand = a * .36 + b * .34 + c * .3;
        // Glass at the lip, white soon after, holes later on, spray in the end.
        fallW = smoothstep(.0, .55, t * .8 + (strand - .5) * .9);
        float hold = smoothstep(.16 + .3 * torn, .34 + .36 * torn, strand + .16 * (1. - torn)), rim = smoothstep(0., .05 + .06 * torn, vFall.w + (b - .5) * .1 * torn);
        float gone = 1. - smoothstep(end * .72, end, t + (a - .5) * .5) * .55;
        fallA = mix(.55, .93, fallW) * mix(1., hold, .35 + .6 * torn) * rim * gone;
        fallN = normalize(vWN * 1. + vec3(-vWN.y, vWN.x, 0.) * (b - .5 + (c - .5) * .7) * 1.6 + vec3(0., 0., (a - .5) * .8));
        diffuseColor = vec4(mix(vec3(.10, .24, .26), vec3(.78, .85, .88) * (.38 + 1. * strand), fallW), fallA);
        float roughnessFactor = mix(.12, .8, fallW);
        // It freezes strand by strand, from the lip down.
        float set = vIce.x < .01 ? 0. : smoothstep(0., .22, vIce.x * 1.5 - .3 * vn(vec2(vFall.x * 4., 7.)) - .22 * t / end);
        if (set > 0.) {
          float d = .98 * t * t, high = .98 * end * end;
          vec3 one = icicles(vFall.x, d, high, .17, 3., px), two = icicles(vFall.x + .4, d * 1.1, high, .075, 8., px), i = one.x > .5 ? one : two;
          // Behind them, a skin of ice on the lip and down the wall.
          float skin = smoothstep(.9, .1, d / (.5 + 1.1 * vn(vec2(vFall.x * 2.3, 2.)))), clearA = max(max(one.x, two.x * .9), skin * .85) * smoothstep(0., .04, vFall.w);
          float seam = vn(vec2(vFall.x * 23., d * 1.1)) * .6 + vn(vec2(vFall.x * 5., d * .7)) * .4, white = clamp(-.05 + .95 * seam + .4 * (1. - abs(i.y)) - .25 * i.z, 0., 1.);
          vec3 ice = mix(vec3(.30, .50, .60), vec3(.80, .89, .93), white);
          fallA = mix(fallA, clearA * mix(.78, .96, white), set); fallW = mix(fallW, .55, set); diffuseColor = vec4(mix(diffuseColor.rgb, ice, set), fallA);
          fallN = normalize(mix(fallN, normalize(vWN + vec3(-vWN.y, vWN.x, 0.) * i.y * 1.3 + vec3(0., 0., .5 * (vn(vec2(floor(vFall.x / .085) * 3.1, d * 9.)) - .5) * (1. - smoothstep(.01, .06, px)))), set)); roughnessFactor = mix(roughnessFactor, .14 + .3 * white, set);
        }
        cityF0 = .03; cityDeep = .001; cityLeaf = .0;`,
      )
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * fallN);')
    relight(s, { ...u, ...glow }, 'vec4(transformed, 1.)', { most: 4 })
    // Spray is lit from all sides: the sun shines into it as much as on it.
    const all = 'cityLight(diffuseColor.rgb, roughnessFactor, metalnessFactor, cN, cV, vWP)'
    if (!s.fragmentShader.includes(all)) {
      throw new Error('The light of the city has changed: a waterfall does not know how to put its own in')
    }
    s.fragmentShader = s.fragmentShader.replace(
      all,
      `(${all} + diffuseColor.rgb * uSunCol * skySun * sunShade(vWP + cN * .3, cN) * fallW * (.1 + .4 * pow(max(dot(-cV, uSunDir), 0.), 3.)))`,
    )
  }
  m.customProgramCacheKey = () => 'fall'
  const mesh = new Mesh(g, m)
  mesh.receiveShadow = true
  mesh.renderOrder = 4
  return { mesh, ice }
}
