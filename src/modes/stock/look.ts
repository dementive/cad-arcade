// How the block is drawn: its ground, what is in it, and the light in the tunnels.
import {
  Color,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  type Matrix4,
  Mesh,
  type MeshStandardMaterialParameters,
  MeshStandardMaterial,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector3,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { COOLANT, GOODS, H, HOT, LAYERS, OPEN, RUBBLE, W } from './rules'
import { FH, FIND, FW, JAW, SKY, type World } from './world'

/** How deep the tunnels are cut into the block, in tiles. */
export const DEEP = 1.6

/** Where the festoon lamps hang: always the same for the same tunnels. 1 on the left wall, 2 under a ceiling. */
export const lampAt = (w: World, x: number, y: number) => {
  if (y < 2 || !w.open(x, y) || !w.dug(x + y * W)) {
    return 0
  }
  if (y % 7 === 3 && !w.open(x - 1, y) && !w.open(x + 1, y) && w.open(x, y - 1)) {
    return 1
  }
  if (x % 7 === 2 && !w.open(x, y - 1) && !w.open(x, y + 1) && (w.open(x - 1, y) || w.open(x + 1, y))) {
    return 2
  }
  return 0
}

const GLOW_H = H + SKY
const half = (v: number) => DataUtils.toHalfFloat(Math.max(-60000, Math.min(60000, v)))

/** The block as textures: the ground, what is in it, and the light that hangs about in the tunnels. */
export class Maps {
  field: DataTexture
  stuff: DataTexture
  vein: DataTexture
  glow: DataTexture
  /** Red: 1 where the part has been laid bare, all the way in from its skin. */
  coat: DataTexture
  private coatData = new Uint8Array(W * H * 4)
  private readonly light = new Float32Array(W * GLOW_H * 4)
  private lightHalf = new Uint16Array(W * GLOW_H * 4)
  // Half floats: a quarter quicker to look things up in than whole ones.
  private pairs = new Uint16Array(FW * FH * 4)
  private readonly stuffData = new Uint16Array(W * H * 4)
  private veinData = new Uint16Array(W * H * 4)
  readonly world: World
  constructor(world: World) {
    this.world = world
    for (let i = 0; i < FW * FH; i++) {
      this.pairs[i * 4] = half(world.field[i]!)
      this.pairs[i * 4 + 1] = half(world.part[i]!)
    }
    // Four numbers each, because three only sends part of a texture when it has four.
    const make = (data: Uint16Array<ArrayBuffer>, w: number, h: number) => {
      const t = new DataTexture(data, w, h, RGBAFormat, HalfFloatType)
      t.minFilter = t.magFilter = LinearFilter
      t.needsUpdate = true
      return t
    }
    this.field = make(this.pairs, FW, FH)
    this.stuff = make(this.stuffData, W, H)
    this.vein = make(this.veinData, W, H)
    this.glow = make(this.lightHalf, W, GLOW_H)
    this.coat = new DataTexture(this.coatData, W, H, RGBAFormat, UnsignedByteType)
    this.coat.minFilter = this.coat.magFilter = LinearFilter
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        this.tile(x, y)
      }
    }
    this.polish()
    this.relight()
  }
  /** After skin has come off a part. */
  polish() {
    const { near, bare, copies, copyOf } = this.world
    const whole = copies.map((_, c) => this.world.rest(c).length === 0)
    for (let t = 0; t < W * H; t++) {
      const n = near[t]!
      if (n < 0 || (bare[n] ?? 0) === 0) {
        this.coatData[t * 4] = 0
        continue
      }
      // It shines a little way in from where it has been laid bare, and all through once nothing is left on it.
      const deep = Math.hypot((t % W) - (n % W), ((t / W) | 0) - ((n / W) | 0))
      this.coatData[t * 4] = whole[copyOf[t]! - 1] ? 255 : 255 * Math.max(0, Math.min(1, 1.25 - deep * 0.3))
    }
    this.coat.needsUpdate = true
  }

  /** Hot, wet, loose, and where the part goes on behind; and the colour round anything worth having. */
  private tile(x: number, y: number) {
    const { world } = this
    const t = x + y * W
    const k = world.kind[t]
    this.stuffData.set([+(k === HOT), +(k === COOLANT), +(k === RUBBLE), world.deep[t]!].map(half), t * 4)
    const ore = world.ore[t] ?? 0
    if (ore !== 0 && k !== OPEN) {
      const c = new Color(ore >= FIND ? '#ff9ad8' : GOODS[ore - 1]!.color)
      this.veinData.set([c.r, c.g, c.b, 1].map(half), t * 4)
    } else {
      this.veinData[t * 4 + 3] = 0
    }
  }

  /** After digging. */
  update(changed: Array<number>) {
    if (changed.length === 0) {
      return
    }
    let [x0, y0, x1, y1] = [W, H, 0, 0]
    for (const t of changed) {
      const [x, y] = [t % W, (t / W) | 0]
      this.tile(x, y)
      x0 = Math.min(x0, x - 3)
      x1 = Math.max(x1, x + 4)
      y0 = Math.min(y0, y - 3)
      y1 = Math.max(y1, y + 4)
    }
    const N = FW / W
    const [i0, i1] = [Math.max(0, x0) * N, Math.min(W, x1) * N]
    for (let j = Math.max(0, (y0 + SKY) * N); j < Math.min(FH, (y1 + SKY) * N); j++) {
      for (let i = i0; i < i1; i++) {
        this.pairs[(i + j * FW) * 4] = half(this.world.field[i + j * FW]!)
      }
      this.field.addUpdateRange((i0 + j * FW) * 4, (i1 - i0) * 4)
    }
    this.field.needsUpdate = true
    this.stuff.needsUpdate = true
    this.vein.needsUpdate = true
  }

  /** Light creeps along the open tunnels and only a little way into the metal. The fourth number is what has been seen. */
  relight() {
    const { world, light } = this
    const put = (x: number, y: number, r: number, g: number, b: number) => {
      const i = (x + (y + SKY) * W) * 4
      light[i] = Math.max(light[i]!, r)
      light[i + 1] = Math.max(light[i + 1]!, g)
      light[i + 2] = Math.max(light[i + 2]!, b)
    }
    light.fill(0)
    for (let y = -SKY; y < 0; y++) {
      for (let x = 0; x < W; x++) {
        put(x, y, 1, 1, 1.04)
      }
    }
    for (let y = 0; y < H; y++) {
      for (let x = JAW; x < W - JAW; x++) {
        const k = world.kind[x + y * W]
        if (k === HOT) {
          put(x, y, 0.62, 0.16, 0.02)
        } else if (k === COOLANT) {
          put(x, y, 0.03, 0.17, 0.13)
        } else if (k === OPEN && lampAt(world, x, y) !== 0) {
          put(x, y, 0.95, 0.62, 0.28)
        }
      }
    }
    const { gary } = world
    put(Math.floor(gary.x) + 1, Math.floor(gary.y) - 1, 1.5, 0.95, 0.42)
    put(Math.floor(gary.x) - 3, Math.floor(gary.y) - 1, 0.9, 0.5, 0.2)
    const spread = (i: number, from: number, open: boolean) => {
      const f = open ? 0.84 : 0.6
      for (let c = 0; c < 3; c++) {
        if (light[from + c]! * f > light[i + c]!) {
          light[i + c] = light[from + c]! * f
        }
      }
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < GLOW_H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (x + y * W) * 4
          const open = world.open(x, y - SKY)
          if (x !== 0) {
            spread(i, i - 4, open)
          }
          if (y !== 0) {
            spread(i, i - W * 4, open)
          }
        }
      }
      for (let y = GLOW_H - 1; y >= 0; y--) {
        for (let x = W - 1; x >= 0; x--) {
          const i = (x + y * W) * 4
          const open = world.open(x, y - SKY)
          if (x < W - 1) {
            spread(i, i + 4, open)
          }
          if (y < GLOW_H - 1) {
            spread(i, i + W * 4, open)
          }
        }
      }
    }
    // What has been seen stays a little lighter, with a soft edge.
    const row = new Float32Array(W * H)
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        for (let k = -2; k <= 2; k++) {
          row[x + y * W]! += world.seen[Math.max(0, Math.min(W - 1, x + k)) + y * W]! / 5
        }
      }
    }
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let sum = 0
        for (let k = -2; k <= 2; k++) {
          sum += row[x + Math.max(0, Math.min(H - 1, y + k)) * W]! / 5
        }
        light[(x + (y + SKY) * W) * 4 + 3] = sum
      }
    }
    for (let x = 0; x < W * SKY; x++) {
      light[x * 4 + 3] = 1
    }
    for (let i = 0; i < light.length; i++) {
      this.lightHalf[i] = half(light[i]!)
    }
    this.glow.needsUpdate = true
  }
  /** The same light for one place, for things that are not drawn by the shaders here. */
  at(x: number, y: number) {
    const i =
      (Math.max(0, Math.min(W - 1, Math.floor(x))) + Math.max(0, Math.min(GLOW_H - 1, Math.floor(y) + SKY)) * W) * 4
    return Math.max(this.light[i]!, this.light[i + 1]!)
  }
  dispose() {
    for (const t of [this.field, this.stuff, this.vein, this.glow, this.coat]) {
      t.dispose()
    }
  }
}

const LIGHT = /* glsl */ `
uniform highp sampler2D uField, uGlow, uStuff, uVein; uniform sampler2D uCoat; uniform vec4 uSweep;
uniform vec3 uLamp; uniform vec4 uBeam; uniform vec4 uBore; uniform float uBoreR, uTime, uPower, uDay;
const vec3 WARM = vec3(1., .93, .8);
vec2 fieldUv(vec2 p) { return vec2(p.x / ${W}., (${SKY}. - p.y) / ${H + SKY}.); }
vec2 tileUv(vec2 p) { return vec2(p.x / ${W}., -p.y / ${H}.); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 e = b - a, q = p - a; return length(q - e * clamp(dot(q, e) / max(dot(e, e), 1e-6), 0., 1.)); }
float ground(vec2 p) {
  float d = texture(uField, fieldUv(p)).r + max(0., p.y - ${SKY - 0.7});
  if (p.x < 0. || p.x > ${W}.) d = -1.;
  return max(d, uBoreR - seg(p, uBore.xy, uBore.zw));
}
/** 1 where the lamp gets to along the tunnels, soft at the edges. */
float reaches(vec2 p, vec2 l) {
  vec2 v = l - p; float len = length(v); if (len < .3) return 1.;
  v /= len; float t = .1, s = 1.;
  for (int i = 0; i < 9; i++) { float d = ground(p + v * t); s = min(s, .35 + 6. * d / (.35 + t * .3)); t += clamp(d, .16, 1.6); if (t > len || s < .02) break; }
  return smoothstep(0., 1., s);
}
vec3 around(vec2 p) {
  vec4 g = texture(uGlow, vec2(p.x / ${W}., (${SKY}. - min(p.y, 1.5)) / ${H + SKY}.));
  return g.rgb * g.rgb * 1.1 + vec3(.075, .088, .12) * g.a + vec3(.012, .015, .024) + vec3(.46, .50, .56) * uDay * exp(min(0., p.y) * .012);
}
/** How clean the part is here. */
float coat(vec2 p) { return smoothstep(.25, .75, texture(uCoat, tileUv(p)).r); }
/** A ring of light running over a part that has just come clean. */
float sweep(vec2 p) { return uSweep.w * smoothstep(3.5, .0, abs(length(p - uSweep.xy) - uSweep.z)); }
float cone(vec2 to) { return mix(.32, 1.35, smoothstep(-.1, .92, dot(normalize(to + 1e-4), uBeam.xy))); }
/** Light of the lamp in the tunnel, without the angle of the surface. */
float lampIn(vec3 p) {
  vec2 to = p.xy - uLamp.xy; float d = length(to); if (d > uBeam.z * 1.9 + 4.) return 0.;
  return uPower * cone(to) * reaches(p.xy, uLamp.xy) * smoothstep(uBeam.z * 1.9 + 4., 0., d) * 2.3 / (1. + d * d * .05);
}
/** The same lamp on the face of the block: what the machine can see in the metal round about. */
float lampOut(vec2 p) { float d = length(p - uLamp.xy); float e = smoothstep(uBeam.z + .9, uBeam.z * .35, d); return uPower * e * e * (.78 / (1. + d * .13)) * mix(1., 1.25, smoothstep(.3, 1., dot((p - uLamp.xy) / (d + .01), uBeam.xy))); }
`

/** Noise that repeats: worked out once, drawn from after that. */
const BAKE = /* glsl */ `
precision highp float;
varying vec2 vU; uniform float uWhich;
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vn(vec2 x, float n) { vec2 i = floor(x), f = fract(x), j = mod(i + 1., n); i = mod(i, n); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(vec2(j.x, i.y)), f.x), mix(h21(vec2(i.x, j.y)), h21(j), f.x), f.y); }
/** Grains of metal: distance to the edge, and which grain. */
vec3 grain(vec2 p, float k) {
  vec2 n = floor(p), f = fract(p), g = vec2(0), r = vec2(0); float best = 8.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(i, j), c = o + h22(mod(n + o, k)) - f; float d = dot(c, c); if (d < best) { best = d; g = n + o; r = c; } }
  float e = 8.;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 o = vec2(i, j), c = o + h22(mod(n + o, k)) - f; if (dot(c - r, c - r) > 1e-4) e = min(e, dot(.5 * (r + c), normalize(c - r))); }
  return vec3(e, h22(mod(g, k) + 1.7));
}
void main() {
  if (uWhich < .5) { vec2 p = vU * 16.; gl_FragColor = vec4(vn(p, 16.) * .5 + vn(p * 2. + 7., 32.) * .27 + vn(p * 4. + 3., 64.) * .15 + vn(p * 8., 128.) * .08, vn(p, 16.), 0., 1.); }
  else { vec3 g = grain(vU * 32., 32.); gl_FragColor = vec4(min(1., g.x), g.yz, 1.); }
}
`
const NOISE = /* glsl */ `
uniform sampler2D uNoise, uGrain;
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vn(vec2 x) { return texture(uNoise, x / 16.).g; }
float fbm(vec2 p) { return texture(uNoise, p / 16.).r; }
vec3 grain(vec2 p) { return texture(uGrain, p / 32.).rgb; }
`

/** The two noise pictures, drawn on the graphics card in a moment. */
const bake = (gl: WebGLRenderer) => {
  const scene = new Scene()
  const which = { value: 0 }
  const material = new ShaderMaterial({
    uniforms: { uWhich: which },
    vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: BAKE,
    depthTest: false,
    toneMapped: false,
  })
  const quad = new Mesh(new PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  scene.add(quad)
  const camera = new OrthographicCamera()
  const was = gl.getRenderTarget()
  const render = (size: number, i: number) => {
    const target = new WebGLRenderTarget(size, size, {
      type: i !== 0 ? UnsignedByteType : HalfFloatType,
      wrapS: RepeatWrapping,
      wrapT: RepeatWrapping,
      minFilter: LinearMipmapLinearFilter,
      magFilter: LinearFilter,
      generateMipmaps: true,
      depthBuffer: false,
      anisotropy: 1,
    })
    which.value = i
    gl.setRenderTarget(target)
    gl.render(scene, camera)
    return target
  }
  const noise = render(1024, 0)
  const grain = render(2048, 1)
  gl.setRenderTarget(was)
  quad.geometry.dispose()
  material.dispose()
  return { noise, grain }
}

/** The metals, and how light falls on them. */
const METAL = /* glsl */ `
precision highp float;
varying vec3 vAt;
uniform mat4 projectionMatrix2, viewMatrix2; uniform float uPx;
${LIGHT}
${NOISE}
const float D = ${DEEP.toFixed(2)};
struct Stuff { vec3 base; float shine; float rough; float metal; vec3 tilt; float spark; vec3 inner; };

/** Arcs left by a big cutter that crossed the block in lanes. */
float arcs(vec2 p, float w, float r, float f) { float lane = floor(p.y / w); vec2 q = vec2(p.x + lane * 3.7, mod(p.y, w) - w * .5); float a = q.x - sqrt(max(0., r * r - q.y * q.y)); float aa = 1. - smoothstep(.12, .55, fwidth(a * f)); return sin(a * f * 6.283) * aa; }

Stuff wax(vec2 p) {
  float n = fbm(p * .55), m = fbm(p * 2.4 + n * 2.);
  Stuff s; s.base = mix(vec3(.02, .20, .20), vec3(.08, .46, .37), n * .75 + m * .35);
  s.base = mix(s.base, vec3(.32, .72, .52), smoothstep(.62, .9, m) * .35);
  // Air bubbles and flecks of an older block that went back in the pot.
  vec2 q = p * 3.1, o = h22(floor(q)); float r = .05 + .16 * o.x * o.x, b = length(fract(q) - .25 - o * .5); s.base = mix(s.base, s.base * .55, smoothstep(r, r - .05, b) * step(.72, o.y)); s.base += vec3(.2, .5, .4) * smoothstep(.035, .0, abs(b - r)) * step(.72, o.y) * .5;
  vec3 g = grain(p * 1.9 + 5.); s.base = mix(s.base, vec3(.55, .72, .4), smoothstep(.25, .32, g.x) * step(.93, g.y) * .55);
  s.rough = .5; s.metal = 0.; s.shine = .5; s.tilt = vec3((m - .5) * .12, (n - .5) * .12, 0); s.spark = 0.; s.inner = vec3(.02, .15, .115); return s;
}
Stuff alu(vec2 p) {
  vec3 g = grain(p * 1.15); float a = arcs(p, 3.4, 4.6, 5.);
  Stuff s; s.base = vec3(.56, .60, .66) * (.84 + .17 * g.y + .035 * a);
  s.base *= 1. - .22 * smoothstep(.035, .0, g.x);
  s.rough = .3 + .1 * g.z; s.metal = 1.; s.shine = 1.; s.tilt = vec3((g.yz - .5) * .15 + vec2(a * .028, a * .012), 0); s.spark = .5; s.inner = vec3(0); return s;
}
Stuff brass(vec2 p) {
  float r = length(p * vec2(1., .8) - vec2(9., -128.)); float a = sin(r * 34.) * (1. - smoothstep(.1, .5, fwidth(r * 5.4))); vec3 g = grain(p * 2.3); float n = fbm(p * .4);
  Stuff s; s.base = mix(vec3(.62, .36, .07), vec3(.95, .68, .24), .35 + .5 * n + .22 * (g.y - .5)) * (1. + a * .07);
  s.base = mix(s.base, vec3(.55, .22, .1), smoothstep(.66, .82, fbm(p * .9 + 11.)) * .4);
  s.rough = .26 + .1 * g.z; s.metal = 1.; s.shine = 1.15; s.tilt = vec3((g.yz - .5) * .12 + a * .034, 0); s.spark = 1.; s.inner = vec3(0); return s;
}
Stuff steel(vec2 p) {
  float saw = sin((p.y + sin(p.x * .21) * .5) * 16. + fbm(p * vec2(.6, 3.)) * 5.); saw *= 1. - smoothstep(.1, .5, fwidth(p.y * 2.6)); float n = fbm(p * .33 + 4.); vec3 g = grain(p * 3.1);
  Stuff s; s.base = vec3(.20, .235, .29) * (.82 + .3 * g.y) + saw * .012;
  float h = smoothstep(.5, .8, n); s.base = mix(s.base, mix(vec3(.42, .28, .1), vec3(.1, .16, .48), smoothstep(.56, .7, n)), h * .5);
  s.rough = .36 + .1 * g.z; s.metal = 1.; s.shine = 1.; s.tilt = vec3((g.y - .5) * .12, saw * .07 + (g.z - .5) * .1, 0); s.spark = .55; s.inner = vec3(0); return s;
}
Stuff titan(vec2 p, vec3 v) {
  vec3 g = grain(p * 1.5 + fbm(p) * .4); vec3 f = grain(p * 5.2 + 3.); float k = fbm(p * .16) * 5. + fbm(p * .7 + 9.) * .8 + g.y * .34 + v.x * 1.7 + v.y * 1.2;
  Stuff s; vec3 rain = .5 + .5 * cos(6.283 * (k * .42 + vec3(.0, .30, .58)));
  s.base = mix(vec3(.20, .19, .23), rain * vec3(.48, .36, .70), .62) * (.74 + .26 * f.y + .22 * g.z);
  s.base += vec3(.4, .4, .6) * smoothstep(.022, .0, g.x) * .10;
  s.rough = .24 + .14 * f.z; s.metal = 1.; s.shine = 1.25; s.tilt = vec3((g.yz - .5) * .3 + (f.yz - .5) * .14, 0); s.spark = 1.3; s.inner = vec3(0); return s;
}
Stuff layer(int i, vec2 p, vec3 v) { if (i == 0) return wax(p); if (i == 1) return alu(p); if (i == 2) return brass(p); if (i == 3) return steel(p); return titan(p, v); }
/** What the block is made of here; the seams between two metals wander. \`seam\` is 1 on the line. */
Stuff metalAt(vec2 p, vec3 v, out float seam) {
  float y = -p.y + (fbm(p * .28) - .5) * 5. + (vn(p * 1.6) - .5) * .7; seam = 0.;
  float tops[5] = float[5](${LAYERS.map((l) => `${l.top}.`).join(', ')});
  int i = 0; for (int k = 1; k < 5; k++) if (y > tops[k]) i = k;
  if (i > 0) seam = max(seam, smoothstep(.5, .0, y - tops[i]));
  if (i < 4) seam = max(seam, smoothstep(.5, .0, tops[i + 1] - y));
  return layer(i, p, v);
}
/** A room with long lights in it, as a polished face would show it. */
vec3 room(vec3 r) { float a = smoothstep(.55, .95, sin(r.x * 3.1 + r.y * 1.3 + 1.) * .5 + .5), b = smoothstep(.72, .96, sin(r.y * 4.2 - r.x * .7) * .5 + .5); return vec3(.3, .33, .38) + vec3(1., .97, .9) * a * .85 + vec3(.7, .85, 1.) * b * .55; }

vec3 shade(Stuff s, vec3 n, vec3 v, vec3 l, vec3 lc, vec3 amb) {
  vec3 h = normalize(l + v); float nl = max(0., dot(n, l)), nh = max(0., dot(n, h)), nv = max(.05, dot(n, v)); float a = s.rough * s.rough;
  float d = a * a / (3.14159 * pow(nh * nh * (a * a - 1.) + 1., 2.)); vec3 f0 = mix(vec3(.04), s.base, s.metal); vec3 f = f0 + (1. - f0) * pow(1. - max(0., dot(h, v)), 5.);
  vec3 diff = s.base * mix(1., .34, s.metal);
  vec3 o = lc * nl * (diff + f * min(d, 5.) * .22 * s.shine);
  o += amb * (diff * .9 + f0 * room(reflect(-v, n)) * mix(.25, .8, s.metal) * s.shine);
  // Wax lets light in and keeps some of it.
  o += s.inner * (lc * .42 + amb * .5);
  return o;
}
void sparkle(inout vec3 c, vec2 p, vec3 v, float much, vec3 lit, vec3 tint) {
  if (much <= 0.) return; vec2 q = p * 13.; vec2 i = floor(q); vec2 o = h22(i); float d = length(fract(q) - .2 - o * .6); float px = fwidth(q.x);
  float tw = pow(max(0., sin(o.x * 40. + v.x * 26. + v.y * 22. + uTime * (.4 + o.y))), 26.);
  c += tint * lit * step(.9, h21(i + 9.)) * smoothstep(.2 + px, .0, d) * tw * much * 5.;
}
`

const TERRAIN = /* glsl */ `
${METAL}
vec3 front(vec2 p, vec3 v, float d) {
  vec2 f = texture(uField, fieldUv(p)).rg; vec4 what = texture(uStuff, tileUv(p)); vec4 vein = texture(uVein, tileUv(p));
  float part = f.g; float seam, k = 0., hatch = 0.; bool metal = part < 0.; Stuff s;
  float aa = max(uPx * 1.2, .004);
  if (metal) {
    // The cut through the part, hatched the way a drawing shows one. Dull until it has been laid bare, then finished.
    k = coat(p); float a = arcs(p.yx * 1.1 + 3., 6., 7.5, 1.7);
    float hx = (p.x + p.y) * 1.15, hw = fwidth(hx); hatch = (1. - smoothstep(.05, .05 + hw * 1.4 + .02, abs(fract(hx) - .5))) * (1. - smoothstep(.25, .7, hw));
    s.base = mix(vec3(.40, .45, .53), vec3(.74, .78, .85) * (1. + a * .03), k); s.rough = mix(.5, .24, k); s.metal = mix(.35, .85, k); s.shine = mix(.6, 1.1, k); s.tilt = vec3(a * .02, a * .012, 0) * k; s.spark = 0.; s.inner = vec3(0); seam = 0.;
  } else s = metalAt(p, v, seam);
  float wob = (vn(p * 3.) - .5) * .5 + (vn(p * 8.) - .5) * .2; vec3 glow = vec3(0);
  if (!metal) {
    float hot = smoothstep(.36, .62, what.r + wob * .5), wet = smoothstep(.42, .5, what.g + wob * .45), loose = smoothstep(.42, .52, what.b + wob * .5);
    if (loose > 0.) { vec3 g = grain(p * 4.2 + 1.); Stuff r = s; r.base = s.base * (.45 + .75 * g.y) * smoothstep(.0, .11, g.x) + .015; r.rough = .6; r.tilt = vec3((g.yz - .5) * 1.2, 0); r.spark = .3; s.base = mix(s.base, r.base, loose); s.rough = mix(s.rough, r.rough, loose); s.tilt = mix(s.tilt, r.tilt, loose); }
    if (hot > 0.) {
      float deep = smoothstep(.42, 1., what.r + wob * .25), c = fbm(p * 1.3 + vec2(0., uTime * .03)), beat = .9 + .1 * sin(uTime * 1.9 + p.x * 1.3 + p.y);
      vec3 k2 = grain(p * 5. + c * 3.); float heat = (.18 + .7 * deep + .7 * (c - .5)) * beat; float w2 = fbm(p * 1.9 + fbm(p * 1.1 + 3.) * 2.4 + 21.);
      float scale_ = smoothstep(.44, .56, w2 + (k2.y - .5) * .12) * (.5 + .5 * smoothstep(.0, .09, k2.x)) * mix(1., .62, deep);
      vec3 fire = mix(vec3(.55, .02, .002), vec3(1.25, .20, .012), smoothstep(.1, .6, heat)); fire = mix(fire, vec3(1.7, .66, .12), smoothstep(.62, 1.1, heat));
      glow += hot * fire * (1. - scale_ * .86); s.base = mix(s.base, vec3(.05, .035, .035), hot); s.metal *= 1. - hot; s.rough = mix(s.rough, .55, hot); s.spark *= 1. - hot; s.tilt = mix(s.tilt, vec3((k2.yz - .5) * .8, 0), hot * scale_);
      glow += vec3(1.3, .3, .03) * smoothstep(.5, .0, abs(hot - .5) * 2.) * .35;
    }
    if (wet > 0.) {
      // A pocket of old coolant: milky, moving, darker at the rim where the metal hangs over it.
      vec2 q = p * 3.4 + vec2(sin(uTime * .7 + p.y * 2.) * .12, -uTime * .55); vec2 o = h22(floor(q)); vec2 at = fract(q) - .3 - o * .4; float br = .05 + .13 * o.x, bl = length(at);
      float bub = step(.62, o.y) * (smoothstep(.05, .0, abs(bl - br)) * .5 + smoothstep(br * .45, .0, length(at - vec2(-br, br) * .4)));
      float sw = fbm(p * 1.1 + vec2(uTime * .1, -uTime * .07) + fbm(p * 2.1 - uTime * .05) * 1.2); float ca = 1. - abs(2. * fbm(p * 2.3 + sw * 2. + uTime * .08) - 1.); ca = pow(ca, 9.);
      float in_ = smoothstep(.5, .92, what.g + wob * .2); vec3 milk = mix(vec3(.02, .20, .21), vec3(.26, .74, .58), sw) * mix(.35, 1., in_);
      s.base = mix(s.base, milk, wet); s.metal = mix(s.metal, 0., wet); s.rough = mix(s.rough, .1, wet); s.tilt = mix(s.tilt, vec3(sin(p.x * 4. + uTime * 1.3 + sw * 5.), cos(p.y * 5. + uTime + sw * 4.), 0) * .1, wet);
      s.inner = mix(s.inner, vec3(.04, .24, .19) * in_, wet); s.spark *= 1. - wet; glow += wet * in_ * (vec3(.008, .07, .06) + ca * vec3(.05, .24, .19) + bub * vec3(.1, .34, .28));
    }
    if (vein.a > .02) { vec3 c = vein.rgb / vein.a; float m = smoothstep(.35, .95, vein.a + wob * .55); s.base = mix(s.base, c * .55 + s.base * .35, m * .5); s.spark += m * 1.6; }
    s.base = mix(s.base, s.base * .35 + vec3(.25, .22, .18) * .3, seam * .75);
    // The thin gap where the stock was poured against the part.
    s.base *= mix(1., smoothstep(.0, .055, part), .75);
  }
  // Every edge has a small chamfer on it, and the chamfer catches the light.
  float e = .02; vec2 g = vec2(0); if (d > -.09) g = vec2(ground(p + vec2(e, 0)) - ground(p - vec2(e, 0)), ground(p + vec2(0, e)) - ground(p - vec2(0, e))) / (2. * e);
  float ch = smoothstep(-.085, -.02, d);
  if (metal && part > -.12) { vec2 h = vec2(texture(uField, fieldUv(p + vec2(e, 0))).g - texture(uField, fieldUv(p - vec2(e, 0))).g, texture(uField, fieldUv(p + vec2(0, e))).g - texture(uField, fieldUv(p - vec2(0, e))).g) / (2. * e); float c2 = smoothstep(-.11, -.05, part); if (c2 > ch) { ch = c2; g = h; } }
  vec3 n = normalize(vec3(s.tilt.xy, 1.) + vec3(g, 0.) * ch * 1.5);
  if (ch > 0.) { s.rough = mix(s.rough, .2, ch); s.base = mix(s.base, s.base * 1.15 + .04, ch); }
  vec3 amb = around(p); if (metal) amb += mix(vec3(.10, .115, .14), vec3(.20, .22, .25), k);
  float lamp = lampOut(p); vec3 l = normalize(vec3(uLamp.xy - p, 2.1));
  vec3 c = shade(s, n, v, l, WARM * lamp * (metal ? mix(2.1, 1.25, k) : 2.1), amb) + glow;
  sparkle(c, p, v, s.spark, amb + lamp, mix(vec3(1), s.base * 1.6, .5));
  if (metal) {
    // It can be made out from anywhere in the bar: everybody knows where the part is, the drawing says so.
    c += s.base * mix(vec3(.075, .09, .115), vec3(.13, .15, .18), k) + hatch * mix(vec3(.055, .07, .095), vec3(.02, .026, .035), k);
    c += mix(vec3(.75, .42, .12) * .42, vec3(.75, .9, 1.) * .55, k) * smoothstep(.085 + aa, .02, abs(part + .07));
    c += vec3(.8, .95, 1.) * sweep(p) * 1.6;
  }
  return c;
}

/** Inside a tunnel: its walls, its floor, and the back of the cut. \`hit\` is where. */
vec3 inside(vec3 p, vec3 rd, vec3 v, out vec3 hit, out bool gone) {
  float flat_ = max(length(rd.xy), 1e-4), t = 0., tEnd = (D + p.z) / -rd.z; bool wall = false; float d = 0.;
  for (int i = 0; i < 16; i++) { d = ground(p.xy + rd.xy * t); if (d < .006) { wall = true; break; } t += max(d, .012) / flat_; if (t > tEnd) break; }
  t = min(t, tEnd); hit = p + rd * t; gone = false; vec2 q = hit.xy;
  if (!wall && (q.y > 0. || texture(uStuff, tileUv(q)).a > .5)) { gone = true; return vec3(0); }
  float seam; float part = texture(uField, fieldUv(q)).g; Stuff s; vec3 n; float shut;
  float e = .03; vec2 g = vec2(ground(q + vec2(e, 0)) - ground(q - vec2(e, 0)), ground(q + vec2(0, e)) - ground(q - vec2(0, e))) / (2. * e); g = normalize(g + 1e-5);
  if (wall) {
    if (part < .035) { s.base = vec3(.84, .88, .94); s.rough = .2; s.metal = 1.; s.shine = 1.4; s.tilt = vec3(0); s.spark = 0.; s.inner = vec3(0); float m = sin(hit.z * 42.); s.base *= 1. + m * .04; }
    else { s = metalAt(q + g * hit.z * .4, v, seam); float m = sin(hit.z * 20. + vn(q * 3.) * 3.) * (1. - smoothstep(.1, .5, fwidth(hit.z * 3.2))); s.rough = min(1., s.rough + .14); s.base *= .82 + .1 * m; g = normalize(g + vec2(-g.y, g.x) * (vn(vec2(dot(q, vec2(-g.y, g.x)) * 5., hit.z * 5.)) - .5) * .5); }
    n = vec3(g, 0.); shut = mix(1., .42, smoothstep(0., -D, hit.z)) * mix(.75, 1., g.y * .5 + .5);
  } else {
    s = metalAt(q, v, seam); d = max(0., ground(q));
    // The end of the drill left its rings on the back wall.
    vec2 c = vec2(floor(q.x) + .5, floor(q.y) + .5); float r = length(q - c); float a = sin(r * 60. + h21(c) * 6.) * (1. - smoothstep(.1, .5, fwidth(r * 9.5))) * smoothstep(.62, .3, r); float b = fbm(q * 2.5);
    s.base *= .5 + .25 * b + a * .05; s.rough = min(1., s.rough + .16); n = normalize(vec3((q - c) * a * .5 + (vec2(b, vn(q * 3.3)) - .5) * .5 - g * smoothstep(.3, .0, d) * .9 * -1., 1.));
    shut = mix(.34, 1., smoothstep(.0, .42, d));
    s.spark *= .4;
  }
  vec3 amb = around(q) * shut * 1.15; if (wall && part < .035) amb += vec3(.10, .115, .14); float lamp = lampIn(hit); vec3 to = uLamp - hit; vec3 l = normalize(to + vec3(0, 0, .25));
  vec3 c = shade(s, n, v, l, WARM * lamp * mix(.55, 1., shut), amb);
  sparkle(c, q, v, s.spark * .6, amb + lamp * .5, vec3(1));
  // Dust in the beam.
  c += WARM * lamp * .018 * smoothstep(-.2, 1., dot(normalize(q - uLamp.xy), uBeam.xy));
  return c;
}

void main() {
  vec3 rd = normalize(vAt - cameraPosition), v = -rd; vec2 p = vAt.xy;
  float d = ground(p), aa = max(uPx * .75, .002), solid = smoothstep(aa, -aa, d); if (p.y > .02) solid = 0.;
  if (p.y > .02 && p.y + rd.y * D / -rd.z > 0.) discard;
  vec3 c = vec3(0); vec3 at = vAt; bool gone = false;
  if (solid < 1.) { vec3 hit; c = inside(vec3(p, 0.), rd, v, hit, gone); if (solid < .5) at = hit; if (gone && solid < .02) discard; if (gone) c = vec3(.02); }
  if (solid > 0.) c = mix(c, front(p, v, min(d, 0.)), solid);
  gl_FragColor = vec4(c, 1.);
  vec4 clip = projectionMatrix2 * viewMatrix2 * vec4(at, 1.); gl_FragDepth = clip.z / clip.w * .5 + .5;
}
`

/** The billet on the far side, seen through the holes in the part: soft and dim, so that nobody takes it for ground. */
const BACK = /* glsl */ `
precision highp float;
varying vec3 vAt;
${LIGHT}
${NOISE}
void main() {
  vec2 p = vAt.xy; float y = -p.y + (fbm(p * .14) - .5) * 8.; float n = fbm(p * .22 + 5.); vec3 g = grain(p * .34 + 2.);
  vec3 cols[5] = vec3[5](${LAYERS.map((l) => {
    const c = new Color(l.color)
    return `vec3(${[c.r, c.g, c.b].map((v) => v.toFixed(3)).join(', ')})`
  }).join(', ')});
  float tops[5] = float[5](${LAYERS.map((l) => `${l.top}.`).join(', ')});
  vec3 c = cols[0]; for (int i = 1; i < 5; i++) c = mix(c, cols[i], smoothstep(-3., 3., y - tops[i]));
  c *= (.55 + .9 * n) * (.88 + .24 * g.y) * mix(.82, 1., smoothstep(.0, .12, g.x));
  float d = length(p - uLamp.xy); float lamp = lampIn(vec3(p, 0.)) * mix(.25, 1., smoothstep(.0, 5., d));
  gl_FragColor = vec4(c * (around(p) * 1.15 + vec3(.008, .012, .022) + vec3(.8, .9, 1.) * lamp * .16), 1.);
}
`

const lookUniforms = (maps: Maps) => ({
  uField: { value: maps.field },
  uGlow: { value: maps.glow },
  uStuff: { value: maps.stuff },
  uVein: { value: maps.vein },
  uCoat: { value: maps.coat },
  uSweep: { value: new Vector4(0, 0, 0, 0) },
  uLamp: { value: new Vector3(32, 0, -0.4) },
  // Way it points, and how far it shows what is in the metal.
  uBeam: { value: new Vector4(1, 0, 3, 0) },
  uBore: { value: new Vector4(0, 50, 0, 50) },
  uBoreR: { value: -9 },
  uTime: { value: 0 },
  uPower: { value: 1 },
  /** The shop lights, for looking at the whole block. */
  uDay: { value: 0 },
  uPx: { value: 0.01 },
})
export type LookUniforms = ReturnType<typeof lookUniforms>

export interface Look {
  back: ShaderMaterial
  uniforms: LookUniforms
  /** The camera the block's depth is worked out for (set each frame). */
  projection: { value: Matrix4 | null }
  view: { value: Matrix4 | null }
  terrain: ShaderMaterial
  dispose: () => void
  /** A normal material that is lit by the tunnels and the lamp. `own` is light it brings itself, for things that must never be lost in the dark. */
  lit: (p: MeshStandardMaterialParameters, o?: { own?: number; out?: boolean; part?: boolean }) => MeshStandardMaterial
}

export const makeLook = (gl: WebGLRenderer, maps: Maps): Look => {
  const { noise, grain } = bake(gl)
  const uniforms = lookUniforms(maps)
  const projection = { value: null as Matrix4 | null }
  const view = { value: null as Matrix4 | null }
  const terrain = new ShaderMaterial({
    uniforms: {
      ...uniforms,
      uNoise: { value: noise.texture },
      uGrain: { value: grain.texture },
      projectionMatrix2: projection,
      viewMatrix2: view,
    },
    vertexShader:
      'varying vec3 vAt; void main() { vec4 p = modelMatrix * vec4(position, 1.); vAt = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: TERRAIN,
  })
  const back = new ShaderMaterial({
    uniforms: { ...uniforms, uNoise: { value: noise.texture }, uGrain: { value: grain.texture } },
    vertexShader: terrain.vertexShader,
    fragmentShader: BACK,
  })
  return {
    back,
    uniforms,
    projection,
    view,
    terrain,
    dispose: () => {
      noise.dispose()
      grain.dispose()
    },
    lit: (p, { own = 0, out = false, part = false } = {}) => {
      const m = new MeshStandardMaterial(p)
      m.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms, { uOwn: { value: own } })
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
          .replace(
            '#include <project_vertex>',
            `#include <project_vertex>
          vec4 at4 = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
          at4 = instanceMatrix * at4;
          #endif
          vAt = (modelMatrix * at4).xyz;`,
          )
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\nvarying vec3 vAt; uniform float uOwn;\n${LIGHT}`)
          .replace(
            '#include <lights_fragment_end>',
            `#include <lights_fragment_end>
          vec3 amb = around(vAt.xy) * 1.25 + uOwn${out ? ' + .34 * texture(uGlow, vec2(vAt.x / 64., (2. - min(vAt.y, 1.5)) / 264.)).a' : ''}${part ? ' + (mix(.38, .8, coat(vAt.xy)) + sweep(vAt.xy)) * exp(min(0., vAt.z + 1.6) * .05)' : ''};
          reflectedLight.indirectDiffuse *= amb; reflectedLight.indirectSpecular *= amb;
          { vec3 to = uLamp + vec3(0., 0., ${out ? '1.7' : '.35'}) - vAt; directLight.color = WARM * ${out ? 'lampOut(vAt.xy) * 5.5' : `lampIn(vAt) * 3.2 / (1. + .13 * pow(max(0., -vAt.z - ${DEEP.toFixed(1)}), 1.5))`}; directLight.direction = normalize((viewMatrix * vec4(to, 0.)).xyz); directLight.visible = true;
            RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }`,
          )
      }
      m.customProgramCacheKey = () => `stock${String(out)}|${String(part)}`
      return m
    },
  }
}

/** Needed for smooth sampling of the maps. */
export const ready = (gl: WebGLRenderer) => gl.getContext().getExtension('OES_texture_float_linear')
