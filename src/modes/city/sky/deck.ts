import {
  GLSL3,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three'
import type { Steps } from '../plan/pace'

/** How wide the square of clouds is, and how high the billows on it stand. */
const SIDE = 3400
const TALL = 150

/**
 * The cloud deck of a closed sky, seen from above: billows on billows, with folds between them and holes where it has not closed yet.
 * uDeck: r how high it stands, g the same without the small ones. Needs NOISE, DOME and FAR_FIRST in front of it.
 */
export const DECK = /* glsl */ `
uniform sampler2D uDeck;
float deckH(vec2 P, float lod){ return textureLod(uDeck, P / ${SIDE}., lod).r; }
/** a: how much of it is there. It does not fade in: holes in it close. */
vec3 deckColor(vec3 eye, vec3 d, float ang, vec3 L, float ign, vec3 Hd, vec3 lit, vec3 shd, out float a){
  float top = uFar.y + ${TALL / 2}., down = -d.z; a = uFarC;
  if (eye.z <= top + 20.) return Hd;
  float t = (eye.z - top) / down, fp = ang * t / max(down, .1), lod = max(log2(fp * ${(1024 / SIDE).toFixed(4)}) - .3, 0.);
  vec2 drift = -FWIND * 4. * uTime + uFarB.zw, P = eye.xy + d.xy * t + drift; float h = 0.;
  // Down along the look until it meets the billows.
  if (lod < 5.) {
    float hop = ${TALL}. / max(down, .16) / 9., was = 1., q = t + hop * ign * .6; vec2 p = P;
    for (int i = 0; i < 9; i++) {
      p = eye.xy + d.xy * q + drift; float z = (eye.z + d.z * q - top) / ${TALL}. + 1.; h = deckH(p, lod);
      if (z <= h) { float over = h - z, k = over / max(over + was, 1e-4); q -= hop * k; p = eye.xy + d.xy * q + drift; h = deckH(p, lod); break; }
      was = z - h; q += hop;
    }
    P = p; t = q;
  } else h = deckH(P, lod);
  // Holes: where it stands low it opens first.
  float wide = textureLod(uDeck, P / ${SIDE}. * .31 + .4, 3.).g, open = 1.02 - 1.25 * uFarC;
  a = mix(smoothstep(open, open + .16, h * .62 + wide * .5), uFarC, smoothstep(7000., 30000., t));
  // Folds are dark, knobs catch the light; and one side of each is turned to where the light comes from, even under more cloud.
  vec2 s = normalize(L.xy + 1e-4); float soft = max(lod, 1.);
  float fold = clamp((h - textureLod(uDeck, P / ${SIDE}., max(lod, 4.6)).r) * 3.4, -1., 1.), small = clamp((h - textureLod(uDeck, P / ${SIDE}., max(lod, 2.6)).r) * 7., -1., 1.);
  float slope = clamp((h - deckH(P + s * 13., soft)) * 3.6 + (h - deckH(P + s * 60., soft + 2.)) * 1.8, -1., 1.);
  float b = clamp(.56 + .24 * fold + .13 * small + .3 * slope + .22 * (h - .5), 0., 1.);
  vec3 c = mix(shd * .8, lit * 1.12, b);
  // Under more cloud it is no snow field: gray, a little blue.
  c *= mix(vec3(1.), vec3(.66, .73, .84), smoothstep(.5, 1., uFarC) * (1. - .6 * uDomeLow));
  return air(c, t, d, Hd, .42);
}
`

export class Deck {
  private target = new WebGLRenderTarget(1024, 1024, {
    type: HalfFloatType,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
    generateMipmaps: true,
    anisotropy: 4,
  })
  readonly uniforms: Record<string, { value: unknown }> = { uDeck: { value: this.target.texture } }
  dispose() {
    this.target.dispose()
  }
  *bake(gl: WebGLRenderer, seed: number): Steps {
    const material = new ShaderMaterial({
      glslVersion: GLSL3,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
      toneMapped: false,
      vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `precision highp float; in vec2 vUv; layout(location = 0) out vec4 o;
        uvec3 pcg(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
        vec3 h3(ivec2 p, int n, int k){ p = ((p % n) + n) % n; return vec3(pcg(uvec3(p, k + ${seed % 1000})) >> 8u) / 16777216.; }
        float val(vec2 u, int n, int k){ vec2 p = u * float(n); ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(h3(i, n, k).x, h3(i + ivec2(1, 0), n, k).x, f.x), mix(h3(i + ivec2(0, 1), n, k).x, h3(i + ivec2(1, 1), n, k).x, f.x), f.y); }
        /** A round knob in each cell, each of its own size, with sharp folds where they meet. */
        float knobs(vec2 u, int n, int k){ vec2 p = u * float(n); ivec2 i = ivec2(floor(p)); vec2 f = fract(p); float top = 0.;
          for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) { vec3 r = h3(i + ivec2(x, y), n, k); vec2 v = vec2(x, y) + r.xy - f; float w = .62 + .5 * r.z; top = max(top, sqrt(max(1. - dot(v, v) / (w * w), 0.)) * (.55 + .45 * r.z)); } return top; }
        void main(){
          // Pushed about at three sizes, so that no circle is left of the circles.
          vec2 u = vUv; u += .05 * (vec2(val(vUv, 4, 1), val(vUv, 4, 2)) - .5) + .016 * (vec2(val(vUv, 15, 3), val(vUv, 15, 4)) - .5); vec2 w = u + .005 * (vec2(val(u, 60, 5), val(u, 60, 6)) - .5) + .0018 * (vec2(val(u, 170, 7), val(u, 170, 8)) - .5);
          float land = val(u, 3, 10) * .5 + val(u, 7, 11) * .3 + val(u, 16, 12) * .2, big = knobs(u, 8, 20), mid = knobs(w, 19, 21), small = knobs(w, 47, 22), fine = knobs(w, 115, 23), dust = knobs(w, 270, 24);
          float low = land * .55 + big * .32, h = low + (mid * .17 + small * .1 * (.4 + mid) + fine * .05 * (.4 + small) + dust * .022) * (.45 + .8 * big); o = vec4(clamp(h, 0., 1.2), low, 0., 1.);
        }`,
    })
    const quad = new Mesh(new PlaneGeometry(2, 2), material)
    quad.frustumCulled = false
    const was = gl.getRenderTarget()
    gl.setRenderTarget(this.target)
    gl.render(quad, new OrthographicCamera(-1, 1, 1, -1, 0, 1))
    gl.setRenderTarget(was)
    quad.geometry.dispose()
    material.dispose()
    yield
  }
}
