import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoBlending,
  OneFactor,
  OrthographicCamera,
  RepeatWrapping,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  type Texture,
  UnsignedByteType,
  WebGLArrayRenderTarget,
  type WebGLRenderer,
} from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { blank } from './stir'
import { SHEETS } from './waves'

/*
 * What lies at the bottom of the shallows, and the net of light on it. The bottom is drawn once: gravel with stones in it. The light is worked out from the waves themselves:
 * a sheet of it goes through the surface, every bit is bent the way the water leans there, and where many come together it is bright.
 */

const SIZE = 512
/** How wide the bottom is before it repeats, and the ice. */
export const BED = 2.9
export const RINK = 5.1

const FLAT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
/** A pattern that repeats after `n` cells: stones, each with a middle, a size and a color of its own. */
const TILE = /* glsl */ `
precision highp float; varying vec2 vUv;
vec4 h4(vec2 p){ vec4 q = fract(vec4(p.xyxy) * vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
float n2(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 a = mod(i, n), b = mod(i + 1., n);
  return mix(mix(h4(a).x, h4(vec2(b.x, a.y)).x, f.x), mix(h4(vec2(a.x, b.y)).x, h4(b).x, f.x), f.y); }
float fbm(vec2 p, float n){ return n2(p * n, n) * .5 + n2(p * n * 2., n * 2.) * .27 + n2(p * n * 4., n * 4.) * .15 + n2(p * n * 8., n * 8.) * .08; }
`

export class Floor {
  /** All in one, for a material has only so many pictures: 0 the bottom, 1 froth, 2 ice, 3 the net of light. */
  private readonly to = new WebGLArrayRenderTarget(SIZE, SIZE, 4, {
    type: UnsignedByteType,
    format: RGBAFormat,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
    anisotropy: 4,
  })
  readonly u = { uFloor: { value: this.to.texture as Texture } }
  private drawn = false
  private readonly stones = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    toneMapped: false,
    vertexShader: FLAT,
    fragmentShader: `${TILE}
      // Height, how light, how much of it is stone.
      vec3 lie(vec2 uv){
        float sand = fbm(uv, 9.), h = sand * .22, light = .82 + .3 * (sand - .5) + .22 * (n2(uv * 190., 190.) - .5), rock = 0.;
        for (float k = 0.; k < 3.; k++) {
          float n = k < .5 ? 9. : k < 1.5 ? 23. : 61.;
          vec2 q = uv * n, id = floor(q), f = fract(q);
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 o = vec2(float(i), float(j)); vec4 r = h4(mod(id + o, n) + k * 71.);
            // They lie in drifts, big ones seldom.
            float much = smoothstep(.42, .62, n2(uv * 5. + k * 3., 5.)) * (k < .5 ? .5 : .8);
            if (r.z > much) continue;
            vec2 d = o + .5 + (r.xy - .5) * .7 - f; float t = r.w * 6.28; d = vec2(d.x * cos(t) + d.y * sin(t), (d.y * cos(t) - d.x * sin(t)) * (1.15 + r.x * .5));
            float R = (.24 + .24 * r.y) * (k < .5 ? 1. : .9), e = length(d) + (n2(q * 3. + r.xy * 9., 999.) - .5) * .1;
            float b = 1. - e / R; if (b <= 0.) continue;
            float up = sqrt(min(1., b * 2.2)) * R / n * 26.;
            if (up + .1 > h) { h = up + .1; light = .5 + .62 * r.w * r.w + .1 * r.x + .1 * (n2(q * 14., 999.) - .5); rock = smoothstep(0., .14, b); }
          }
        }
        return vec3(h, light, rock);
      }
      void main(){
        vec3 a = lie(vUv), b = lie(fract(vUv + vec2(1. / 512., 0.))), c = lie(fract(vUv + vec2(0., 1. / 512.)));
        gl_FragColor = vec4(a.y * .7, a.z, clamp(.5 - vec2(b.x - a.x, c.x - a.x) * 1.6, 0., 1.));
      }`,
  })
  /** Bubbles in rafts and rows: the higher the number, the less foam it takes to show there. */
  private readonly froth = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    toneMapped: false,
    vertexShader: FLAT,
    fragmentShader: `${TILE}
      vec2 cells(vec2 uv, float n, float s){ vec2 q = uv * n, id = floor(q), f = fract(q); float a = 9., b = 9.;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)); vec2 r = h4(mod(id + o, n) + s).xy; float d = length(o + .1 + .8 * r - f); if (d < a) { b = a; a = d; } else b = min(b, d); }
        return vec2(a, b - a); }
      void main(){
        vec2 bend = (vec2(fbm(vUv, 4.), fbm(vUv + .37, 4.)) - .5) * .16;
        vec2 uv = vUv + bend;
        float lace = 1. - smoothstep(.02, .42, cells(uv, 7., 3.).y), mid = 1. - smoothstep(.02, .5, cells(uv + bend, 19., 9.).y), fine = 1. - smoothstep(.0, .6, cells(uv, 53., 5.).y);
        float raft = fbm(vUv + .6, 6.);
        gl_FragColor = vec4(clamp((lace * .42 + mid * .34 + fine * .24) * .72 + (raft - .5) * 1.1 + .16, 0., 1.), fine, raft, 1.);
      }`,
  })
  /** Cracks, bubbles, drifts of snow, and what skates have scratched. */
  private readonly ice = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    toneMapped: false,
    vertexShader: FLAT,
    fragmentShader: `${TILE}
      // How far it is to the line between two cells, and whether that line is one that cracked.
      vec2 crack(vec2 uv, float n, float s){ vec2 q = uv * n, id = floor(q), f = fract(q), m, r; float d = 9.; vec4 mine = vec4(0.);
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)); vec4 h = h4(mod(id + o, n) + s); vec2 v = o + .1 + .8 * h.xy - f; float e = dot(v, v); if (e < d) { d = e; m = o; r = v; mine = h; } }
        float edge = 9., keep = 0.;
        for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 o = m + vec2(float(i), float(j)); vec4 h = h4(mod(id + o, n) + s); vec2 v = o + .1 + .8 * h.xy - f; vec2 w = v - r; if (dot(w, w) < 1e-4) continue; float e = dot(.5 * (r + v), normalize(w)); if (e < edge) { edge = e; keep = fract(h.z * 7. + mine.z * 7.); } }
        return vec2(edge / n, keep); }
      void main(){
        vec2 bend = (vec2(fbm(vUv, 5.), fbm(vUv + .41, 5.)) - .5);
        vec2 a = crack(vUv + bend * .05, 3., 2.), b = crack(vUv + bend * .04, 8., 5.), c = crack(vUv + bend * .02, 21., 8.);
        float some = n2(vUv * 6., 6.), rag = .6 + .8 * n2(vUv * 60., 60.);
        float line = smoothstep(.0027 * rag, .0004, a.x) * step(a.y, .8) + smoothstep(.0026 * rag, .0004, b.x) * step(b.y, .42) * .6 + smoothstep(.0024, .0004, c.x) * step(c.y, .3) * smoothstep(.5, .7, some) * .36;
        // A crack is a sheet that goes down: it glows a little to the sides.
        line += smoothstep(.014, 0., a.x) * step(a.y, .8) * .1 + smoothstep(.009, 0., b.x) * step(b.y, .42) * .07;
        float bub = 0.;
        for (float k = 0.; k < 2.; k++) { float n = k < .5 ? 26. : 57.; vec2 q = vUv * n, id = floor(q), f = fract(q); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)); vec4 h = h4(mod(id + o, n) + k * 31. + 11.); if (h.z > smoothstep(.5, .78, n2(vUv * 5. + .5, 5.)) * .85) continue; float r = .1 + .3 * h.w * h.w, d = length(o + .5 + (h.xy - .5) * .5 - f); bub = max(bub, smoothstep(r, r * .8, d) * (.55 + .45 * smoothstep(r * .3, r, d))); } }
        float drift = fbm(vUv + bend * .1, 4.) * .75 + fbm(vUv * vec2(1., 3.) + .2, 6.) * .25;
        float skate = 0.;
        for (int i = 0; i < 46; i++) { vec4 h = h4(vec2(float(i), 77.)), g = h4(vec2(float(i), 99.)); float R = .06 + .3 * h.z * h.z; vec2 d = fract(vUv - h.xy + .5) - .5; float w = atan(d.y, d.x), at = mod(w - g.x * 6.28, 6.28); skate = max(skate, smoothstep(.0032, .0004, abs(length(d) - R * (1. + .05 * sin(w * 2. + g.y * 6.)))) * smoothstep(0., .3, at) * smoothstep(2. + 2.5 * g.z, 1.4 + 2.5 * g.z, at) * (.35 + .65 * g.w)); }
        gl_FragColor = vec4(min(line, 1.), bub, clamp((drift - .5) * 1.9 + .5, 0., 1.), skate);
      }`,
  })
  private readonly light: ShaderMaterial
  private readonly quad = new FullScreenQuad(this.stones)
  private readonly stage = new Scene()
  private readonly eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly cloth: Mesh

  constructor(waves: Texture) {
    this.light = new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneFactor,
      toneMapped: false,
      uniforms: { uWaves: { value: waves } },
      vertexShader: `varying vec2 vA, vB; uniform highp sampler2D uWaves;
        void main(){ vA = position.xy; vB = vA + textureLod(uWaves, vA, 1.).ba * ${(0.42 / SHEETS[1].wide).toFixed(3)}; gl_Position = vec4(vB * 2. - 1., 0., 1.); }`,
      fragmentShader: `precision highp float; varying vec2 vA, vB;
        void main(){ vec2 a = dFdx(vA), b = dFdy(vA), c = dFdx(vB), d = dFdy(vB); float was = abs(a.x * b.y - a.y * b.x), is = abs(c.x * d.y - c.y * d.x); gl_FragColor = vec4(min(was / max(is, 1e-9), 5.) * .2); }`,
    })
    // A little more than one piece, for what is bent in over its edge.
    const n = 90
    const m = 13
    const at: Array<number> = []
    const index: Array<number> = []
    for (let j = -m; j <= n + m; j++) {
      for (let i = -m; i <= n + m; i++) {
        at.push(i / n, j / n, 0)
      }
    }
    const w = n + 2 * m + 1
    for (let j = 0; j < w - 1; j++) {
      for (let i = 0; i < w - 1; i++) {
        const q = i + w * j
        index.push(q, q + 1, q + w + 1, q, q + w + 1, q + w)
      }
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3))
    g.setIndex(index)
    this.cloth = new Mesh(g, this.light)
    this.cloth.frustumCulled = false
    this.stage.add(this.cloth)
  }
  get materials() {
    return [this.stones, this.froth, this.ice, this.light]
  }

  /** `near`: somebody can see the bottom. */
  update(gl: WebGLRenderer, near: boolean) {
    if (this.drawn && !near) {
      return
    }
    const was = gl.getRenderTarget()
    // The last one to be drawn makes the small copies of all of them.
    if (!this.drawn) {
      for (const [i, m] of [this.stones, this.froth, this.ice].entries()) {
        this.quad.material = m
        gl.setRenderTarget(this.to, i)
        this.quad.render(gl)
      }
      this.drawn = true
    }
    gl.setRenderTarget(this.to, 3)
    blank(gl)
    gl.render(this.stage, this.eye)
    gl.setRenderTarget(was)
  }
  dispose() {
    for (const q of [this.to, this.ice, this.froth, this.stones, this.light, this.quad, this.cloth.geometry]) {
      q.dispose()
    }
  }
}
