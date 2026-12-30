import { TOUCH } from '../../../core/phone'
import {
  BufferAttribute,
  Color,
  CustomBlending,
  DataTexture,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MaxEquation,
  NoBlending,
  OneFactor,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  type Texture,
  Vector2,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three'
import type { Steps } from '../plan/pace'
import { Pass } from './pass'
import { FIELD, STRIDE, puffField } from './puffs-field'

/** Texels along the edge of the picture of the small clouds. */
export const TEX = TOUCH ? 1536 : 3072

export const target = (w: number, h: number, mips = false, depth = false) => {
  const t = new WebGLRenderTarget(w, h, {
    type: HalfFloatType,
    format: RGBAFormat,
    minFilter: mips ? LinearMipmapLinearFilter : LinearFilter,
    magFilter: LinearFilter,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    depthBuffer: depth,
    generateMipmaps: mips,
  })
  if (mips) {
    t.texture.anisotropy = 8
  }
  return t
}

/** A placeholder to draw with until the real one is baked: nothing in it. */
export const empty = (): Texture => new DataTexture(new Uint8Array(4), 1, 1)

/** Draws one shader over a whole target, or a heap of instanced quads onto it. */
export class Stage {
  readonly scene = new Scene()
  readonly eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly quad = new Mesh(new PlaneGeometry(2, 2))
  constructor() {
    this.quad.frustumCulled = false
  }
  full(gl: WebGLRenderer, m: ShaderMaterial, to: WebGLRenderTarget) {
    this.quad.material = m
    this.scene.clear()
    this.scene.add(this.quad)
    this.draw(gl, to)
  }
  heap(gl: WebGLRenderer, m: ShaderMaterial, geometry: InstancedBufferGeometry, to: WebGLRenderTarget) {
    const mesh = new Mesh(geometry, m)
    mesh.frustumCulled = false
    this.scene.clear()
    this.scene.add(mesh)
    this.draw(gl, to)
    this.scene.clear()
  }
  private draw(gl: WebGLRenderer, to: WebGLRenderTarget) {
    gl.setRenderTarget(to)
    gl.render(this.scene, this.eye)
  }
  dispose() {
    this.quad.geometry.dispose()
  }
}

/** Instanced quads: four corners and for each instance whatever `attributes` says, `size` floats of it. */
export const quads = (data: Float32Array, stride: number, names: Array<[string, number]>) => {
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3))
  g.setIndex([0, 1, 2, 2, 1, 3])
  let at = 0
  for (const [name, size] of names) {
    const part = new Float32Array((data.length / stride) * size)
    for (let i = 0; i < data.length / stride; i++) {
      for (let k = 0; k < size; k++) {
        part[i * size + k] = data[i * stride + at + k]!
      }
    }
    g.setAttribute(name, new InstancedBufferAttribute(part, size))
    at += size
  }
  g.instanceCount = data.length / stride
  return g
}

const FULL_VERT =
  'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }'

const STAMP = {
  vertexShader: /* glsl */ `
    attribute vec4 aS; attribute float aRank; varying vec2 vC; varying vec2 vRad; varying float vRank;
    void main(){ vRad = aS.zw; vC = position.xy; vRank = aRank;
      gl_Position = vec4(((aS.xy + position.xy * aS.z) / ${FIELD.toFixed(1)}) * 2. - 1., 0., 1.); }`,
  fragmentShader: /* glsl */ `
    varying vec2 vC; varying vec2 vRad; varying float vRank;
    void main(){ float q = 1. - dot(vC, vC); if (q <= 0.) discard;
      float h = vRad.y + vRad.x * sqrt(q);
      if (h <= .05) discard;
      gl_FragColor = vec4(h, vRank, 0., 1.); }`,
}

const BLUR = /* glsl */ `
  uniform sampler2D uTex; uniform vec2 uStep; uniform float uCover; varying vec2 vUv;
  void main(){
    vec4 s = vec4(0.);
    const float W[5] = float[5](.2270, .1946, .1216, .0540, .0162);
    for (int i = -4; i <= 4; i++) {
      vec4 t = texture2D(uTex, vUv + uStep * float(i));
      if (uCover > .5) t = vec4(t.r, step(.05, t.r), 0., 1.); else t = vec4(t.r, t.g, 0., 1.);
      s += t * W[abs(i)];
    }
    gl_FragColor = s;
  }`

/** Value noise that joins up at the edges: n cells over the whole picture. */
const NOISE = /* glsl */ `
  float hh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float pn(vec2 uv, float n){ vec2 p = uv * n, i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    vec2 a = mod(i, n), b = mod(i + 1., n);
    return mix(mix(hh(vec2(a.x, a.y)), hh(vec2(b.x, a.y)), f.x), mix(hh(vec2(a.x, b.y)), hh(vec2(b.x, b.y)), f.x), f.y); }`

/**
 * The last step: R height, G how soft the rim is, B how open (bright knobs, dark folds), A the rank of the cloud. The edge is torn by noise
 * and has wisps beyond it.
 */
const FINAL = /* glsl */ `
  uniform sampler2D uS, uB1, uB2; uniform float uPx; varying vec2 vUv;
  ${NOISE}
  const float U = 1. / ${FIELD.toFixed(1)};
  void main(){
    // No circle is left: the whole picture is pulled about by a few units, and its heights are roughened with billows.
    vec2 w = (vec2(pn(vUv + .13, 512.), pn(vUv + .61, 512.)) - .5) * 5. * U + (vec2(pn(vUv + .83, 1024.), pn(vUv + .29, 1024.)) - .5) * 3.2 * U + (vec2(pn(vUv + .41, 128.), pn(vUv + .97, 128.)) - .5) * 5. * U;
    vec2 uv = vUv + w;
    vec4 s = texture2D(uS, uv), b1 = texture2D(uB1, uv), b2 = texture2D(uB2, uv);
    float h = s.r;
    float rank = s.g;
    for (int i = 0; i < 8; i++) { float a = float(i) * .7853982; rank = max(rank, texture2D(uS, uv + vec2(cos(a), sin(a)) * uPx * 3.).g); }
    float bil = (1. - abs(2. * pn(uv, 256.) - 1.)) * .45 + (1. - abs(2. * pn(uv + .3, 512.) - 1.)) * .3 + (1. - abs(2. * pn(uv + .7, 1024.) - 1.)) * .17 + (1. - abs(2. * pn(uv + .2, 2048.) - 1.)) * .08;
    float body = smoothstep(.0, 7., h);
    h = max(h * (1. + .3 * (bil - .6) * body) + 2.4 * (bil - .6) * body, 0.) * step(.05, s.r);
    float nz = pn(uv, 256.) * .3 + pn(uv + .31, 512.) * .3 + pn(uv + .17, 1024.) * .25 + pn(uv + .5, 2048.) * .15;
    float big = pn(uv + .7, 64.) * .6 + pn(uv + .2, 128.) * .4;
    float c1 = b1.g, c2 = b2.g;
    // The rim is torn by fine noise over its last units, and in bigger bites farther in.
    float keep = smoothstep(0., .22, c1 - (.1 + .72 * nz)) * smoothstep(0., .25, c2 - (.1 + .16 * big));
    float out_ = h * keep;
    // Wisps and little detached shreds round it.
    float wisp = smoothstep(.56, .84, nz * .8 + pn(uv + .5, 2048.) * .2) * smoothstep(.02, .16, c2) * (1. - smoothstep(.5, .85, c1));
    float shred = smoothstep(.64, .78, pn(uv + .9, 256.) * .6 + pn(uv + .4, 512.) * .4) * smoothstep(.07, .22, c2) * (1. - smoothstep(.3, .6, c1));
    float wh = max(wisp * (1.4 + 4. * c2), shred * (2.5 + 6. * c2));
    out_ = max(out_, wh);
    float soft = max(c1 * keep, max(wisp * .5, shred * .85));
    // Open: knobs over what is round them, folds below it.
    float n1 = b1.r / max(b1.g, .08), n2 = b2.r / max(b2.g, .08);
    float open_ = clamp((s.r - n1) / (2.5 + .07 * s.r) * .6 + (s.r - n2) / (9. + .09 * s.r) * .4, -1., 1.) * smoothstep(0., .3, c1);
    gl_FragColor = vec4(out_, soft, open_, rank);
  }`

/** The picture of the small cumulus, with mips, in half floats: see FINAL for what is in it. */
export function* bakePuffs(gl: WebGLRenderer, seed: number): Steps<WebGLRenderTarget> {
  const stage = new Stage()
  const data = puffField(seed)
  const geometry = quads(data, STRIDE, [
    ['aS', 4],
    ['aRank', 1],
  ])
  yield
  const stamped = target(TEX, TEX)
  const tmp = target(TEX / 2, TEX / 2),
    b1 = target(TEX / 2, TEX / 2),
    b2 = target(TEX / 2, TEX / 2)
  const final = target(TEX, TEX, true)
  const stamp = new ShaderMaterial({
    ...STAMP,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: CustomBlending,
    blendEquation: MaxEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    blendEquationAlpha: MaxEquation,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: OneFactor,
  })
  const blur = new Pass({
    vertexShader: FULL_VERT,
    fragmentShader: BLUR,
    uniforms: { uTex: { value: null as Texture | null }, uStep: { value: new Vector2() }, uCover: { value: 1 } },
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
  })
  const done = new ShaderMaterial({
    vertexShader: FULL_VERT,
    fragmentShader: FINAL,
    uniforms: {
      uS: { value: stamped.texture },
      uB1: { value: b1.texture },
      uB2: { value: b2.texture },
      uPx: { value: 1 / TEX },
    },
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
  })
  const was = gl.getClearColor(new Color()),
    alpha = gl.getClearAlpha()
  gl.setClearColor(0x000000, 0)
  stage.heap(gl, stamp, geometry, stamped)
  yield
  const pass = (from: WebGLRenderTarget, to: WebGLRenderTarget, x: number, y: number, step: number, cover: boolean) => {
    blur.uniforms.uTex.value = from.texture
    blur.uniforms.uStep.value.set((x * step) / (TEX / 2), (y * step) / (TEX / 2))
    blur.uniforms.uCover.value = cover ? 1 : 0
    stage.full(gl, blur, to)
  }
  pass(stamped, tmp, 1, 0, 1, true)
  pass(tmp, b1, 0, 1, 1, false)
  yield
  pass(b1, tmp, 1, 0, 2.6, false)
  pass(tmp, b2, 0, 1, 2.6, false)
  yield
  stage.full(gl, done, final)
  yield
  for (const m of [stamp, blur, done]) {
    m.dispose()
  }
  for (const t of [stamped, tmp, b1, b2]) {
    t.dispose()
  }
  geometry.dispose()
  stage.dispose()
  gl.setClearColor(was, alpha)
  gl.setRenderTarget(null)
  return final
}
