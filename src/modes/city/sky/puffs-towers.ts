import { TOUCH } from '../../../core/phone'
import {
  ClampToEdgeWrapping,
  Color,
  HalfFloatType,
  type InstancedBufferGeometry,
  LessDepth,
  NoBlending,
  RGBAFormat,
  ShaderMaterial,
  type Texture,
  UnsignedByteType,
  Vector2,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three'
import type { Steps } from '../plan/pace'
import { Pass } from './pass'
import { Stage, quads, target } from './puffs-bake'
import { type Rng, rng } from './puffs-field'

/** The cloud towers at the horizon, built once as a picture all round: 4096 across for the whole circle (a texel is a twentieth of a degree), 512 up for the first EMAX radians. */
const PANO_W = TOUCH ? 4096 : 8192
const PANO_H = PANO_W / 16
export const EMAX = 0.349

/** Floats per puff: x, y, z (depth, growing away) of its middle, three radii, rank, distance (0 near, 1 far), base height, cloud height. */
const TSTRIDE = 10
const D2R = Math.PI / 180

type Ball = { x: number; y: number; z: number; rx: number; ry: number; rz: number }

/** Puffs on the front and upper side of a puff, and on those, as far as they are bigger than a pixel. */
const pile = (out: Array<Ball>, r: Rng, b: Ball, level: number, deepest: number, fan: number) => {
  out.push(b)
  const k0 = Math.min(b.rx, b.ry)
  if (level >= deepest || k0 < 0.0006) {
    return
  }
  const n = Math.round((level === 0 ? 5 + r() * 3 : level === 1 ? 4 + r() * 3 : 3 + r() * 2.5) * fan)
  for (let i = 0; i < n; i++) {
    // Toward whoever looks, and to the sides and up; not downward.
    const a = r() * 6.2831853
    const up = Math.acos(Math.min(1, Math.max(-0.35, r() * 1.5 - 0.4)))
    const dx = Math.sin(up) * Math.cos(a),
      dy = Math.cos(up),
      dz = -Math.abs(Math.sin(up) * Math.sin(a)) * 0.9 - 0.15
    const len = Math.hypot(dx, dy, dz)
    const s = 0.34 + 0.22 * r()
    const inset = 1 - s * (0.35 + 0.3 * r())
    const child: Ball = {
      x: b.x + (dx / len) * b.rx * inset,
      y: b.y + (dy / len) * b.ry * inset,
      z: b.z + (dz / len) * b.rz * inset,
      rx: b.rx * s,
      ry: b.ry * s,
      rz: b.rz * s,
    }
    pile(out, r, child, level + 1, deepest, fan)
  }
}

/** One tower: `h` high over its flat base, width `w`, standing at azimuth `az`. */
const tower = (r: Rng, h: number, w: number, tall: boolean): Array<Ball> => {
  const out: Array<Ball> = []
  const n = tall ? 7 : 4 + Math.floor(r() * 3)
  const shear = (r() - 0.5) * 0.35 * w
  for (let i = 0; i < n; i++) {
    const t = (i + 0.4 + 0.3 * r()) / n
    const rad = h * (0.27 - 0.1 * t) * (0.8 + 0.4 * r())
    const y = Math.max(h * (0.08 + 0.78 * Math.pow(t, 1.05)) - rad * 0.3, rad * 0.2)
    const wide = (1 - t * 0.55) * w * 0.2
    pile(
      out,
      r,
      { x: (r() - 0.5) * wide + shear * t, y, z: (r() - 0.5) * rad * 0.8, rx: rad, ry: rad, rz: rad },
      0,
      tall ? 4 : 5,
      0.8,
    )
  }
  // Big puffs behind the rest, so that no gap between the front ones shows the sky through.
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.5) / 6,
      rad = h * (0.27 - 0.09 * t)
    pile(
      out,
      r,
      {
        x: (r() - 0.5) * w * 0.3 * (1 - t * 0.5) + shear * t,
        y: Math.max(h * (0.1 + 0.7 * t), rad * 0.5),
        z: rad * 0.45,
        rx: rad * 1.05,
        ry: rad,
        rz: rad,
      },
      0,
      3,
      0.8,
    )
  }
  // And a few across the width, for the wide ones.
  for (let i = 0; i < 7; i++) {
    // Lower toward the sides, or they would float beside it.
    const rad = h * (0.14 + 0.08 * r()),
      u = r() - 0.5
    pile(
      out,
      r,
      {
        x: u * w * 0.9 + shear * 0.4,
        y: h * (0.1 + 0.5 * r() * Math.max(0, 1 - Math.abs(u) * 2.6)),
        z: rad * 0.4,
        rx: rad,
        ry: rad,
        rz: rad,
      },
      0,
      3,
      0.8,
    )
  }
  // Shoulders: lower puffs to the sides, the base of the pile.
  const sh = 3 + Math.floor(r() * 3)
  for (let i = 0; i < sh; i++) {
    const side = i % 2 !== 0 ? 1 : -1,
      rad = h * (0.15 + 0.12 * r())
    pile(
      out,
      r,
      {
        x: side * w * (0.18 + 0.28 * r()) + shear * 0.1,
        y: rad * (0.35 + 0.5 * r()),
        z: (r() - 0.3) * rad,
        rx: rad,
        ry: rad * 0.9,
        rz: rad,
      },
      0,
      4,
      0.85,
    )
  }
  // Nothing higher than meant: squeeze.
  let top = 0
  for (const b of out) {
    top = Math.max(top, b.y + b.ry)
  }
  const f = Math.min(1, (h * 1.04) / top)
  if (f < 1) {
    for (const b of out) {
      b.y *= f
      b.ry *= f
    }
  }
  return out
}

/** All the puffs of all the towers round the horizon. */
const towerField = (seed: number): Float32Array => {
  const r = rng(seed * 13 + 5)
  const flat: Array<number> = []
  // Clumps of cloud with clear horizon between.
  const clumps = Array.from({ length: 5 + Math.floor(r() * 3) }, () => ({
    az: r() * 360,
    spread: 7 + r() * 10,
    weight: 0.5 + r(),
  }))
  const total = clumps.reduce((a, c) => a + c.weight, 0)
  const count = 30 + Math.floor(r() * 10)
  for (let c = 0; c < count; c++) {
    let pick = r() * total,
      clump = clumps[0]!
    for (const q of clumps) {
      pick -= q.weight
      if (pick <= 0) {
        clump = q
        break
      }
    }
    const az = ((((clump.az + (r() + r() + r() - 1.5) * 2 * clump.spread) * D2R) % 6.2831853) + 6.2831853) % 6.2831853
    const tall = c < 4
    const dist = r()
    const h = (tall ? 7.5 + 4 * r() : 3 + 5 * Math.pow(r(), 1.3)) * D2R * (1 - 0.4 * dist)
    const w = h * (tall ? 1.2 + 0.4 * r() : 0.75 + 0.7 * r())
    const base = (0.35 + 2.9 * (1 - dist)) * D2R * (0.75 + 0.5 * r())
    const rank = 0.04 + 0.96 * r()
    // Higher ranks are the smaller, far ones: the first clouds of a clearing sky are the near ones.
    const balls = tower(r, h, w, tall)
    const ox = az
    for (const b of balls) {
      for (const sh of [-6.2831853, 0, 6.2831853]) {
        const cx = ox + b.x + sh
        if (cx + b.rx < 0 || cx - b.rx > 6.2831853) {
          continue
        }
        flat.push(cx, base + b.y, b.z, b.rx, b.ry, b.rz, rank, dist, base, h)
      }
    }
  }
  return new Float32Array(flat)
}

const TAU = 6.2831853

const STAMP = {
  vertexShader: /* glsl */ `
    attribute vec3 aC; attribute vec3 aR; attribute vec2 aM; attribute vec2 aB; varying vec2 vC; varying vec3 vR; varying vec2 vM; varying vec2 vB; varying vec3 vP;
    void main(){ vC = position.xy; vR = aR; vM = aM; vB = aB; vP = aC;
      vec2 a = aC.xy + position.xy * aR.xy;
      gl_Position = vec4(a.x / ${TAU.toFixed(6)} * 2. - 1., a.y / ${EMAX.toFixed(4)} * 2. - 1., 0., 1.); }`,
  fragmentShader: /* glsl */ `
    uniform float uMode; varying vec2 vC; varying vec3 vR; varying vec2 vM; varying vec2 vB; varying vec3 vP;
    void main(){ float q = 1. - dot(vC, vC); if (q <= 0.) discard;
      float y = vP.y + vC.y * vR.y; if (y < vB.x) discard;
      float s = sqrt(q), zf = vP.z - vR.z * s;
      gl_FragDepth = clamp((vM.y * 1.5 + zf + .4) / 2., 0., 1.);
      if (uMode < .5) {
        vec3 n = normalize(vec3(vC.x / vR.x, vC.y / vR.y, -s / vR.z));
        gl_FragColor = vec4(n.x, n.y, zf / vB.y, 1.);
      } else gl_FragColor = vec4(vM.x, vM.y, clamp((y - vB.x) / vB.y, 0., 1.), 1.);
    }`,
}

const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }'

/** Blurs the depth within the cloud only (premultiplied by cover) along one axis. */
const BLUR = /* glsl */ `
  uniform sampler2D uTex; uniform vec2 uStep; uniform float uFirst; varying vec2 vUv;
  void main(){
    vec2 s = vec2(0.);
    const float W[5] = float[5](.2270, .1946, .1216, .0540, .0162);
    for (int i = -4; i <= 4; i++) {
      vec4 t = texture2D(uTex, vUv + uStep * float(i));
      vec2 v = uFirst > .5 ? vec2(t.b * t.a, t.a) : t.rg;
      s += v * W[abs(i)];
    }
    gl_FragColor = vec4(s, 0., 1.);
  }`

/** The picture of normals, openness and cover, edges grown outward so that filtering leaves no outline. */
const COMPOSE = /* glsl */ `
  uniform sampler2D uS, uB1, uB2; uniform vec2 uPx; varying vec2 vUv;
  void main(){
    vec4 s = texture2D(uS, vUv);
    vec2 b1 = texture2D(uB1, vUv).rg, b2 = texture2D(uB2, vUv).rg;
    float z1 = b1.x / max(b1.y, .05), z2 = b2.x / max(b2.y, .05);
    // Nearer than what is round it (knob) is open, farther (fold) is closed.
    float open_ = clamp(-(s.b - z1) * 3.2 - (s.b - z2) * 1.4, -1., 1.);
    vec2 n = s.rg; float w = s.a;
    if (s.a < .5) {
      n = vec2(0.); w = 0.;
      for (int i = 0; i < 8; i++) { float a = float(i) * .7853982; vec4 t = texture2D(uS, vUv + vec2(cos(a), sin(a)) * uPx * 1.5); n += t.rg * t.a; w += t.a; }
      n = w > 0. ? n / w : vec2(0., 1.); open_ = 0.;
    }
    gl_FragColor = vec4(n, open_, s.a);
  }`

const FILL = /* glsl */ `
  uniform sampler2D uS; uniform vec2 uPx; varying vec2 vUv;
  void main(){
    vec4 s = texture2D(uS, vUv);
    if (s.a < .5) {
      vec3 m = vec3(0.); float w = 0.;
      for (int i = 0; i < 8; i++) { float a = float(i) * .7853982; vec4 t = texture2D(uS, vUv + vec2(cos(a), sin(a)) * uPx * 1.5); m += t.rgb * t.a; w += t.a; }
      s.rgb = w > 0. ? m / w : vec3(0.);
    }
    gl_FragColor = s;
  }`

/** The two pictures of the towers: normal x, normal y, openness, cover; and rank, distance, height in the cloud. */
export function* bakeTowers(gl: WebGLRenderer, seed: number): Steps<[WebGLRenderTarget, WebGLRenderTarget]> {
  const stage = new Stage()
  const data = towerField(seed)
  const geometry: InstancedBufferGeometry = quads(data, TSTRIDE, [
    ['aC', 3],
    ['aR', 3],
    ['aM', 2],
    ['aB', 2],
  ])
  yield
  const norm = new WebGLRenderTarget(PANO_W, PANO_H, {
    type: HalfFloatType,
    format: RGBAFormat,
    depthBuffer: true,
    generateMipmaps: false,
  })
  const about = new WebGLRenderTarget(PANO_W, PANO_H, {
    type: UnsignedByteType,
    format: RGBAFormat,
    depthBuffer: true,
    generateMipmaps: false,
  })
  const tmp = target(PANO_W / 2, PANO_H / 2),
    b1 = target(PANO_W / 2, PANO_H / 2),
    b2 = target(PANO_W / 2, PANO_H / 2)
  const finalA = target(PANO_W, PANO_H, true)
  const finalB = new WebGLRenderTarget(PANO_W, PANO_H, {
    type: UnsignedByteType,
    format: RGBAFormat,
    minFilter: finalA.texture.minFilter,
    magFilter: finalA.texture.magFilter,
    wrapS: finalA.texture.wrapS,
    wrapT: ClampToEdgeWrapping,
    depthBuffer: false,
    generateMipmaps: true,
  })
  finalA.texture.wrapT = finalB.texture.wrapT = ClampToEdgeWrapping
  const mode = { value: 0 }
  const stamp = new ShaderMaterial({
    ...STAMP,
    uniforms: { uMode: mode },
    depthTest: true,
    depthWrite: true,
    depthFunc: LessDepth,
    blending: NoBlending,
  })
  const blur = new Pass({
    vertexShader: VERT,
    fragmentShader: BLUR,
    uniforms: { uTex: { value: null as Texture | null }, uStep: { value: new Vector2() }, uFirst: { value: 1 } },
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
  })
  const px = { value: new Vector2(1 / PANO_W, 1 / PANO_H) }
  const compose = new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: COMPOSE,
    uniforms: { uS: { value: norm.texture }, uB1: { value: b1.texture }, uB2: { value: b2.texture }, uPx: px },
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
  })
  const fill = new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FILL,
    uniforms: { uS: { value: about.texture }, uPx: px },
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
  })
  const was = gl.getClearColor(new Color()),
    alpha = gl.getClearAlpha()
  gl.setClearColor(0x000000, 0)
  mode.value = 0
  stage.heap(gl, stamp, geometry, norm)
  yield
  mode.value = 1
  stage.heap(gl, stamp, geometry, about)
  yield
  const pass = (from: WebGLRenderTarget, to: WebGLRenderTarget, x: number, y: number, step: number, first: boolean) => {
    blur.uniforms.uTex.value = from.texture
    blur.uniforms.uStep.value.set((x * step) / (PANO_W / 2), (y * step) / (PANO_H / 2))
    blur.uniforms.uFirst.value = first ? 1 : 0
    stage.full(gl, blur, to)
  }
  pass(norm, tmp, 1, 0, 1, true)
  pass(tmp, b1, 0, 1, 1, false)
  pass(b1, tmp, 1, 0, 3, false)
  pass(tmp, b2, 0, 1, 3, false)
  yield
  stage.full(gl, compose, finalA)
  stage.full(gl, fill, finalB)
  yield
  for (const m of [stamp, blur, compose, fill]) {
    m.dispose()
  }
  for (const t of [norm, about, tmp, b1, b2]) {
    t.dispose()
  }
  geometry.dispose()
  stage.dispose()
  gl.setClearColor(was, alpha)
  gl.setRenderTarget(null)
  return [finalA, finalB]
}
