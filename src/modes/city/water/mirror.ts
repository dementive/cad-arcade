import {
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  NoBlending,
  type PerspectiveCamera,
  RGBFormat,
  ShaderMaterial,
  type Texture,
  UnsignedInt101111Type,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

/*
 * What the water mirrors: the picture of a moment ago, half as sharp, and how far everything in it was. A ray goes up from the water and through that picture until something is
 * in its way: a bank, a house, a bridge, a boat. Where nothing is, or where the picture ends, there is the sky.
 */

export class Mirror {
  private readonly to = new WebGLRenderTarget(4, 4, {
    type: UnsignedInt101111Type,
    format: RGBFormat,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
  })
  readonly u = {
    tSeen: { value: this.to.texture },
    tSeenFar: { value: null as Texture | null },
    /** From the world into that picture. */
    uSeen: { value: new Matrix4() },
    /** 1 once there is one, its size, and how far it goes. */
    uSeenK: { value: new Vector4(0, 1, 1, 1000) },
    /** How much every line of sight went up or down: across the picture, up it, in its middle; and how high the eye was. */
    uSeenZ: { value: new Vector4() },
  }
  /** Nobody needs it while no water is near. */
  on = true
  /** The colors of the last one will do once more. */
  rest = false
  private readonly uMap: { value: Texture | null } = { value: null }
  readonly material = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    toneMapped: false,
    uniforms: { tMap: this.uMap },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader:
      'precision highp float; varying vec2 vUv; uniform sampler2D tMap; void main(){ gl_FragColor = vec4(min(texture2D(tMap, vUv).rgb, vec3(12.)), 1.); }',
  })
  private readonly quad = new FullScreenQuad(this.material)

  /** Keeps what was just drawn. */
  take(gl: WebGLRenderer, seen: WebGLRenderTarget, far: WebGLRenderTarget, camera: PerspectiveCamera) {
    const { u } = this
    if (!this.on) {
      u.uSeenK.value.x = 0
      return
    }
    const [w, h] = [Math.ceil(seen.width / 2), Math.ceil(seen.height / 2)]
    if (!this.rest || u.uSeenK.value.x === 0) {
      this.to.setSize(w, h)
      this.uMap.value = seen.texture
      gl.setRenderTarget(this.to)
      this.quad.render(gl)
    }
    u.tSeenFar.value = far.texture
    u.uSeen.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    u.uSeenK.value.set(1, w, h, camera.far * 0.5)
    const [e, p] = [camera.matrixWorld.elements, camera.projectionMatrix.elements]
    u.uSeenZ.value.set(e[2] / p[0], e[6] / p[5], -e[10], e[14])
  }
  dispose() {
    this.to.dispose()
    this.material.dispose()
    this.quad.dispose()
  }
}

/** `mirrorAt(P, R, blur, much)`: what is up there along R from P: its color, and how sure that is, 0 to 1. `blur`: how much the way of the ray differs within one pixel. `much`: how much of it one will see; for little it takes fewer steps. */
export const MIRROR = /* glsl */ `
uniform highp sampler2D tSeen, tSeenFar; uniform mat4 uSeen; uniform vec4 uSeenK, uSeenZ;
/** Past its sides the picture goes on as its own mirror image, one more to the left and one to the right: near enough to what stands there, and no edge to see. */
vec2 fold(vec2 q){ return vec2(1. - abs(1. - abs(q.x)), q.y); }
vec4 mirrorAt(vec3 P, vec3 R, float blur, float much){
  if (uSeenK.x < .5) return vec4(0.);
  vec4 a = uSeen * vec4(P, 1.);
  // To the upper or lower edge of the picture and no further.
  float far = 60. + a.w * 1.5;
  vec4 b = uSeen * vec4(P + R * far, 1.);
  if (b.w < .1) { float t = (a.w - .1) / (a.w - b.w); b = mix(a, b, t); far *= t; }
  if (a.w < .05) return vec4(0.);
  vec3 s = vec3(a.xy / a.w * .5 + .5, 1. / a.w), e = vec3(b.xy / b.w * .5 + .5, 1. / b.w), d = e - s;
  vec2 m = mix(vec2(1.), clamp((step(0., d.xy) * vec2(3., 1.) - vec2(1., 0.) - s.xy) / (d.xy + vec2(1e-6) * (step(0., d.xy) * 2. - 1.)), 0., 1.), step(1e-5, abs(d.xy)));
  float cut = min(m.x, m.y); d *= cut;
  vec2 size = uSeenK.yz;
  float len = length(d.xy * size);
  if (len < 1.) return vec4(0.);
  // A step is never less than a pixel of it, and shorter at first, where things stand right at the water.
  float n = ceil(clamp(len * .45, 4., mix(16., 8., smoothstep(.04, .22, blur)) * mix(.4, 1., smoothstep(.04, .25, much)))), hit = -1., last = 0., z = 0.;
  ivec2 most = ivec2(size) - 1; float row = .00002 + 1.6 * abs(uSeenZ.y / (size.y * (P.z - uSeenZ.w)));
  for (float i = 1.; i <= n; i++) {
    float t = i / n; t = t * (.35 + .65 * t);
    vec3 q = s + d * t; ivec2 at = clamp(ivec2(fold(q.xy) * size), ivec2(0), most);
    float w = 1. / q.z, there = texelFetch(tSeenFar, at, 0).r, step_ = abs(w - 1. / (s.z + d.z * last));
    // Behind it, but not so far behind that it would go past; and it has to stand out of the water by more than a line of the picture, not be the water.
    vec2 g = (vec2(at) + .5) / size * 2. - 1.; float level = (uSeenZ.z + g.x * uSeenZ.x + g.y * uSeenZ.y) / (P.z - uSeenZ.w);
    if (w > there && w - there < step_ * 1.2 + .25 + w * .012 && 1. / there > level * 1.004 + row) { hit = t; z = there; break; }
    last = t;
  }
  if (hit < 0.) {
    // Out of the picture. What stands there may well go on above it: a wall does, a lawn does not.
    if (cut > .999 || b.w - a.w < .01) return vec4(0.);
    z = texelFetch(tSeenFar, clamp(ivec2(fold(s.xy + d.xy) * size), ivec2(0), most), 0).r;
    // Where the ray would meet it, as near to that as the picture goes.
    vec2 uv = clamp(fold(s.xy + d.xy / d.z * (1. / z - s.z)), .01, .99), g = uv * 2. - 1.; z = texelFetch(tSeenFar, ivec2(uv * size), 0).r;
    float tall = uSeenZ.w + (uSeenZ.z + g.x * uSeenZ.x + g.y * uSeenZ.y) * z - P.z, up = R.z * (z - a.w) * far / (b.w - a.w);
    if (z > uSeenK.w || z < a.w) return vec4(0.);
    return vec4(textureLod(tSeen, clamp(uv, .02, .98), 3.5).rgb, smoothstep(.3, .8, tall / max(up, .01)));
  }
  float lo = last, hi = hit;
  for (int i = 0; i < 4; i++) { float t = (lo + hi) * .5; vec3 q = s + d * t; float there = texelFetch(tSeenFar, clamp(ivec2(fold(q.xy) * size), ivec2(0), most), 0).r; if (1. / q.z > there) { hi = t; z = there; } else lo = t; }
  vec2 uv = fold(s.xy + d.xy * hi);
  if (z > uSeenK.w) return vec4(0.);
  // Rough water draws it out up and down, and hardly sideways.
  float smear = blur * 2. * length(d.xy * hi * size), lod = clamp(log2(smear * .3 + 1e-3), 0., 5.);
  vec2 along = normalize(d.xy * size + 1e-5) / size * smear;
  vec3 c = textureLod(tSeen, uv, lod).rgb * .4 + textureLod(tSeen, uv + along * .5, lod).rgb * .3 + textureLod(tSeen, uv - along * min(.5, .6 * hi), lod).rgb * .3;
  float edge = smoothstep(0., .07, min(uv.y, 1. - uv.y));
  return vec4(edge < 1. ? mix(textureLod(tSeen, clamp(uv, .02, .98), 3.5).rgb, c, edge) : c, 1.);
}
`
