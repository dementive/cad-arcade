import { or } from '../../../core/must'
import {
  AddEquation,
  LinearFilter,
  LinearMipmapLinearFilter,
  HalfFloatType,
  NoBlending,
  RepeatWrapping,
  RGBAFormat,
  ShaderMaterial,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { Rng } from '../streets/grid'

/*
 * The waves: some four dozen real ones, long and short, each with its own direction and running as fast as a wave of its length does. They are added up once a frame into a small
 * picture of slopes that repeats, and the water looks into it at several sizes. The picture has smaller copies of itself, so waves finer than a pixel are gone before they could
 * flicker; how steep the lost ones were on average is known, and makes the water there rougher instead.
 */

const N = 26
/** How wide the two pictures are on the ground, and from how many waves to how many there are across. */
export const SHEETS = [
  { wide: 5.3, from: 2, to: 15 },
  { wide: 1.31, from: 2.6, to: 22 },
] as const
/** The second one a third time, smaller, for whoever kneels at the bank. */
const FINE = 3.37
const SIZE = 256
const GRAVITY = 1.96

export class Waves {
  readonly to = new WebGLRenderTarget(SIZE, SIZE, {
    type: HalfFloatType,
    format: RGBAFormat,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
    anisotropy: 4,
  })
  /** The picture, how steep each size is on average (squared), and the way the wind has pushed so far. */
  readonly u = { uWaves: { value: this.to.texture }, uSteep: { value: new Vector4(0.001, 0.001, 0.001, 0) } }
  private readonly list: Array<{
    x: number
    y: number
    long: number
    w: number
    at: number
    turn: number
    sheet: number
  }> = []
  private readonly waves = Array.from({ length: N * 2 }, () => new Vector4())
  private readonly quad: FullScreenQuad
  private readonly blow = { x: 0.8, y: 0.5, z: 0.2 }
  readonly material: ShaderMaterial

  constructor() {
    const rng = new Rng(41)
    for (const [sheet, { wide, from, to }] of SHEETS.entries()) {
      const some: typeof this.list = []
      for (let i = 0; i < N; i++) {
        // Even steps from long to short, and round the clock by the golden angle: no two alike, no direction left out.
        const long = from * (to / from) ** ((i + 0.5 + rng.range(-0.4, 0.4)) / N)
        const turn = i * 2.39996 + rng.range(-0.3, 0.3)
        const [x, y] = [Math.round(Math.cos(turn) * long), Math.round(Math.sin(turn) * long)]
        const k = or(Math.hypot(x, y), 1)
        some.push({
          x: x !== 0 ? x : y !== 0 ? 0 : 1,
          y,
          long: k,
          w: Math.sqrt((GRAVITY * 2 * Math.PI * k) / wide),
          at: rng.range(0, 6.283),
          turn: Math.atan2(y, x),
          sheet,
        })
      }
      this.list.push(...some.sort((a, b) => a.long - b.long))
    }
    this.material = new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
      blendEquation: AddEquation,
      toneMapped: false,
      uniforms: { uWave: { value: this.waves } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `precision highp float; varying vec2 vUv; uniform vec4 uWave[${N * 2}];
        // Crests are sharp and troughs are wide; and what is short rides on what is long.
        vec2 add(int from, float drag){
          vec2 q = vUv, s = vec2(0.);
          for (int i = from; i < from + ${N}; i++) {
            vec4 w = uWave[i];
            float a = dot(q, w.xy) * 6.283185 + w.w, k = length(w.xy);
            float d = exp(sin(a) - 1.) * cos(a) * 3.05 * w.z;
            s -= w.xy / k * d; q -= w.xy / (k * k) * d * drag;
          }
          return s;
        }
        void main(){ gl_FragColor = vec4(add(0, .5), add(${N}, .5)); }`,
    })
    this.quad = new FullScreenQuad(this.material)
  }

  /** `gale`: which way the wind blows, and how hard, 0 to 1. */
  update(gl: WebGLRenderer, dt: number, gale: { x: number; y: number; z: number }) {
    const { blow } = this
    // Water takes its time to follow the wind.
    const e = 1 - Math.exp(-dt * 0.5)
    for (const k of ['x', 'y', 'z'] as const) {
      blow[k] += (gale[k] - blow[k]) * e
    }
    const way = Math.atan2(blow.y, blow.x)
    const sum = [0, 0]
    for (const [i, q] of this.list.entries()) {
      q.at = (q.at - q.w * dt) % (Math.PI * 2)
      // Most of them run with the wind; a pond throws some back.
      const c = Math.cos(q.turn - way)
      const with_ = 0.16 + 0.84 * Math.max(0, c) ** 1.5
      // A breath only makes small ones, a gale long ones too.
      const units = SHEETS[q.sheet]!.wide / q.long
      const cut = Math.exp(-((units / (0.25 + 5 * blow.z)) ** 2))
      const s = with_ * (0.12 + 0.88 * cut)
      this.waves[i]!.set(q.x, q.y, s, q.at)
      sum[q.sheet]! += s * s
    }
    // How steep it is altogether, from what was measured at sea.
    const steep = 0.0016 + 0.052 * Math.max(0, blow.z) ** 1.6
    const share = [steep * 0.42, steep * 0.34 + 0.0004]
    for (const [i, q] of this.list.entries()) {
      this.waves[i]!.z *= Math.sqrt(share[q.sheet]! / sum[q.sheet]!)
    }
    this.u.uSteep.value.set(share[0]!, share[1]!, share[1]! * 0.7, blow.z)
    const was = gl.getRenderTarget()
    gl.setRenderTarget(this.to)
    this.quad.render(gl)
    gl.setRenderTarget(was)
  }
  dispose() {
    this.to.dispose()
    this.material.dispose()
    this.quad.dispose()
  }
}

const [A, B] = SHEETS
const lost = (s: { wide: number; from: number; to: number }, k = 1) => {
  const [short, long] = [s.wide / s.to / k, s.wide / s.from / k]
  return `clamp(log2(px * 2. / ${short.toFixed(4)}) * ${(1 / Math.log2(long / short)).toFixed(4)}, 0., 1.)`
}
/** `waveAt(p, px, lost)`: which way the water leans at a place, as the flat part of its normal, and how steep what is too fine to see is (squared). `px` is how wide a pixel is there. */
export const WAVES = /* glsl */ `
uniform highp sampler2D uWaves; uniform vec4 uSteep;
const mat2 wR = mat2(.7986, .6018, -.6018, .7986), wQ = mat2(-.3420, .9397, -.9397, -.3420);
vec2 waveAt(vec2 p, float px, out float lost){
  vec2 s = texture(uWaves, p / ${A.wide}).rg;
  s += (texture(uWaves, wR * p / ${B.wide}).ba) * wR;
  s += (texture(uWaves, wQ * p * ${(FINE / B.wide).toFixed(4)}).ba) * wQ * .84;
  lost = uSteep.x * ${lost(A)} + uSteep.y * ${lost(B)} + uSteep.z * ${lost(B, FINE)};
  return s;
}
`
