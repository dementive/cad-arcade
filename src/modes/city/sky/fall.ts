import { quick } from '../render/resolve'
import {
  type Vector2,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DataUtils,
  DoubleSide,
  Group,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NearestFilter,
  NormalBlending,
  PlaneGeometry,
  RedFormat,
  ShaderMaterial,
  Vector3,
} from 'three'
import { keysOf } from '../../../core/must'
import type { Uniforms } from '../render/kit'
import type { Steps } from '../plan/pace'
import type { Weather } from './weather'

/*
 * What comes down round the camera: rain, snow, hail, sand and swarf. A box of it goes along with you, but every drop has a place
 * of its own in the world, asks the weather there whether it exists, and stops at the first roof.
 */
type What = 'rain' | 'snow' | 'hail' | 'sand' | 'chips' | 'splash'
/** How many, how fast (units a second, close up), how thick, how long the shutter is open. */
const SETS: Record<What, { n: number; speed: number; wide: number; open: number; color: string; alpha: number }> = {
  rain: { n: 9000, speed: 15, wide: 0.006, open: 0.042, color: '#dcebea', alpha: 0.62 },
  snow: { n: 6400, speed: 1.15, wide: 0.021, open: 0.03, color: '#ffffff', alpha: 0.95 },
  hail: { n: 3200, speed: 17, wide: 0.022, open: 0.008, color: '#f1f6fb', alpha: 0.95 },
  sand: { n: 4200, speed: 0.5, wide: 0.007, open: 0.045, color: '#e0b173', alpha: 0.5 },
  chips: { n: 2400, speed: 1.6, wide: 0.05, open: 0, color: '#c4cddc', alpha: 1 },
  splash: { n: 3000, speed: 0, wide: 0.05, open: 0, color: '#d6efe6', alpha: 0.6 },
}
const HEAD = /* glsl */ `
attribute vec4 aA;
uniform sampler2D uFalls, uAir, uRoof; uniform vec4 uBox, uRoofBox, uGale; uniform vec3 uAt, uMove, uVel, uEye; uniform float uSpan, uPx, uTime;
varying vec2 vU; varying float vA;
/** The highest thing at a place. */
float roof(vec2 p){ vec2 u = (p - uRoofBox.xy) * uRoofBox.zw; return u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1. ? -9999. : texture2D(uRoof, u).r; }
vec3 place(float k){ vec3 b = uSpan * vec3(1.5, 1.5, 1.1); return uAt + (fract(aA.xyz + (uMove * k - uAt) / b) - .5) * b; }
/** Thin towards the sides of the box, and right in front of your nose. */
float fade(vec3 p){ vec3 b = uSpan * vec3(1.5, 1.5, 1.1), e = abs(p - uAt) / b * 2.; float d = distance(p, uEye); return (1. - smoothstep(.7, 1., max(e.x, max(e.y, e.z)))) * smoothstep(uSpan * .02, uSpan * .09, d); }
`

export class Falling {
  group = new Group()
  private readonly list: Array<{ what: What; mesh: Mesh; m: ShaderMaterial; move: Vector3; vel: Vector3; on: number }> =
    []
  private readonly roof: DataTexture
  private readonly high: Uint16Array
  private readonly share
  private readonly light = new Color()
  readonly weather: Weather
  readonly top: (x: number, y: number) => number
  constructor(u: Uniforms, weather: Weather, top: (x: number, y: number) => number) {
    this.weather = weather
    this.top = top
    const { min, max } = weather
    const [nx, ny] = [Math.ceil(max.x - min.x + 12), Math.ceil(max.y - min.y + 12)]
    const data = (this.high = new Uint16Array(nx * ny))
    this.roof = new DataTexture(data, nx, ny, RedFormat, HalfFloatType)
    this.roof.minFilter = this.roof.magFilter = NearestFilter
    this.share = {
      uFalls: { value: weather.falls },
      uAir: { value: weather.air },
      uRoof: { value: this.roof },
      uBox: { value: weather.box },
      uRoofBox: { value: weather.ground.clone() },
      uGale: u.uGale,
      uAt: { value: new Vector3() },
      uEye: u.uEye,
      uSpan: { value: 20 },
      uPx: u.uPixel,
      uTime: u.uTime,
      light: { value: this.light },
      uSun: u.uSunDir,
    }
  }
  /** How high everything is, and then one kind after the other. */
  *open(): Steps {
    const {
      weather: { min, max },
      high,
      roof,
      top,
    } = this
    const { width: nx, height: ny } = roof.image as { width: number; height: number }
    const [w, d] = [max.x - min.x + 12, max.y - min.y + 12]
    for (let j = 0; j < ny; j++) {
      if (j % 8 === 7) {
        yield
      }
      for (let i = 0; i < nx; i++) {
        const z = top(min.x - 6 + ((i + 0.5) / nx) * w, min.y - 6 + ((j + 0.5) / ny) * d)
        high[i + nx * j] = DataUtils.toHalfFloat(Number.isFinite(z) ? z : -9999)
      }
    }
    roof.needsUpdate = true
    for (const what of keysOf(SETS)) {
      yield
      this.make(what)
    }
  }
  private make(what: What) {
    const q = SETS[what]
    let s = 11 + what.length
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647
    const a = Float32Array.from({ length: q.n * 4 }, r)
    const g = new InstancedBufferGeometry()
    const from = what === 'chips' ? curl() : new PlaneGeometry(1, 1)
    g.index = from.index
    for (const k of Object.keys(from.attributes)) {
      g.setAttribute(k, from.attributes[k]!)
    }
    g.setAttribute('aA', new InstancedBufferAttribute(a, 4))
    g.instanceCount = q.n
    const size = q.wide.toFixed(4)
    const move = new Vector3()
    const amount =
      what === 'sand'
        ? 'texture2D(uAir, w).a * .9'
        : `texture2D(uFalls, w).${{ rain: 'r', snow: 'g', hail: 'b', chips: 'a', splash: 'r' }[what]}`
    const vertexShader =
      what === 'splash'
        ? `${HEAD}
      varying float vHop;
      void main(){ vU = uv;
        // A new place for each splash.
        float t = uTime * 3.2 + aA.w * 60., n = floor(t); t = fract(t);
        vec3 b = uSpan * vec3(1.1, 1.1, 1.); vec2 r = fract(aA.xy + vec2(n * .7549, n * .5698));
        vec3 p = vec3(uAt.xy + (fract(r - uAt.xy / b.xy) - .5) * b.xy, 0.);
        vec2 w = (p.xy - uBox.xy) * uBox.zw; vec4 f = texture2D(uFalls, w);
        float z = roof(p.xy), e = .7; bool level = abs(roof(p.xy + vec2(e, 0.)) - z) + abs(roof(p.xy - vec2(e, 0.)) - z) + abs(roof(p.xy + vec2(0., e)) - z) + abs(roof(p.xy - vec2(0., e)) - z) < .12;
        vHop = f.b > aA.z * 1.2 ? 1. : 0.; bool on = level && (vHop > .5 || f.r > aA.z);
        // Rain draws a ring, hail hops.
        float s = ${size}; vec3 q = vHop > .5 ? vec3(0.) : vec3(position.xy * s * (.5 + 2.2 * t), .012);
        p.z = z + (vHop > .5 ? .3 * aA.y * 4. * t * (1. - t) + .02 : 0.); if (vHop > .5) p.xy += (aA.xy - .5) * t * .4;
        vA = (1. - t) * smoothstep(uSpan * .55, uSpan * .2, distance(p, uEye)) * smoothstep(40., 14., uSpan);
        vec4 mv = viewMatrix * vec4(p + q, 1.); if (vHop > .5) { mv.xy += position.xy * .034; vA = smoothstep(uSpan * .55, uSpan * .2, distance(p, uEye)); }
        gl_Position = on && vA > .01 ? projectionMatrix * mv : vec4(2., 2., 2., 1.); }`
        : what === 'chips'
          ? `${HEAD}
      varying vec3 vN;
      mat3 rot(vec3 a, float t){ float c = cos(t), s = sin(t), k = 1. - c; return mat3(k*a.x*a.x+c, k*a.x*a.y+s*a.z, k*a.x*a.z-s*a.y, k*a.x*a.y-s*a.z, k*a.y*a.y+c, k*a.y*a.z+s*a.x, k*a.x*a.z+s*a.y, k*a.y*a.z-s*a.x, k*a.z*a.z+c); }
      void main(){ vU = vec2(.5); vec3 p = place(.7 + aA.w * .6); p.xy += vec2(sin(uTime * .8 + aA.w * 40.), cos(uTime * .7 + aA.x * 40.)) * uSpan * .012;
        vec2 w = (p.xy - uBox.xy) * uBox.zw; float f = ${amount};
        mat3 r = rot(normalize(aA.xyz - .5), uTime * (1.5 + aA.w * 3.) + aA.x * 20.); vN = r * normal;
        float d = distance(p, uEye), s = max(${size} * (.6 + 1.4 * aA.y * aA.y), uPx * d * 1.6) * step(aA.w, f * 1.15) * step(roof(p.xy), p.z) * step(.05, fade(p)); vA = 1.;
        gl_Position = s > 0. ? projectionMatrix * viewMatrix * vec4(p + r * position * s, 1.) : vec4(2., 2., 2., 1.); }`
          : `${HEAD}
      void main(){ vU = uv; float k = .8 + aA.w * .5; vec3 p = place(k), v = uVel * k;
        ${what === 'snow' ? 'vec3 sway = vec3(sin(uTime * 1.1 + aA.w * 40.), cos(uTime * .9 + aA.x * 40.), 0.); p += sway * min(.25, uSpan * .012); v += sway * .3;' : ''}
        ${what === 'sand' ? 'float w1 = sin(uTime * 2.3 + aA.x * 50.); p.z += w1 * uSpan * .01; v.z += w1 * 1.5;' : ''}
        vec2 w = (p.xy - uBox.xy) * uBox.zw; float f = ${amount};
        float d = distance(p, uEye), ed = fade(p);
        float s = ${size} * (.7 + .7 * aA.y), thick = max(s, uPx * d * ${what === 'snow' || what === 'hail' ? '1.7' : '1.8'});
        vA = min(1., s * ${what === 'snow' ? '2.6' : '1.7'} / thick + .25) * ed;
        vec4 mv = viewMatrix * vec4(p, 1.); vec3 e = (viewMatrix * vec4(v, 0.)).xyz * ${q.open.toFixed(4)} * max(1., uSpan / 26.);
        // Drawn out along the way it goes, as far as it gets while the shutter is open.
        float l = length(e.xy); vec2 dir = l > 1e-5 ? e.xy / l : vec2(0., 1.); l = min(l, d * .09);
        mv.xy += dir * position.y * (l + thick) + vec2(dir.y, -dir.x) * position.x * thick;
        gl_Position = aA.w < f && ed > .01 && p.z > roof(p.xy) ? projectionMatrix * mv : vec4(2., 2., 2., 1.); }`
    const fragmentShader =
      what === 'splash'
        ? `varying vec2 vU; varying float vA, vHop; uniform vec3 light;
      void main(){ float d = length(vU - .5) * 2.; float a = vHop > .5 ? step(d, 1.) : smoothstep(.0, .25, .28 - abs(d - .7)) * .55; if (a * vA < .01) discard; gl_FragColor = vec4(vec3(.85, 1., .95) * light, a * vA); }`
        : what === 'chips'
          ? `varying vec3 vN; uniform vec3 light, uSun; void main(){ float d = abs(dot(normalize(vN), uSun)); gl_FragColor = vec4(vec3(.72, .78, .86) * light * (.35 + .7 * d + 3.2 * pow(d, 24.)), 1.); }`
          : `varying vec2 vU; varying float vA; uniform vec3 light, tint; void main(){ vec2 q = abs(vU - .5) * 2.; float a = ${what === 'rain' || what === 'sand' ? '(1. - q.x) * smoothstep(0., .5, vU.y) * (1. - q.y * q.y)' : 'smoothstep(1., .35, length(q))'}; if (a * vA < .01) discard; gl_FragColor = vec4(tint * light, a * vA * ${q.alpha}); }`
    const vel = new Vector3()
    const m = new ShaderMaterial({
      transparent: what !== 'chips',
      depthWrite: what === 'chips',
      side: DoubleSide,
      blending: (what as string) === 'glow' ? AdditiveBlending : NormalBlending,
      uniforms: {
        ...this.share,
        uMove: { value: move },
        uVel: { value: vel },
        tint: { value: new Color(q.color) },
      },
      vertexShader,
      fragmentShader,
    })
    // Gone the next frame: must not be waited for.
    if (what !== 'chips') {
      quick(m)
    }
    const mesh = new Mesh(g, m)
    mesh.name = what
    mesh.frustumCulled = false
    mesh.renderOrder = 8
    mesh.visible = false
    this.group.add(mesh)
    this.list.push({ what, mesh, m, move, vel, on: 0 })
  }
  /** `focus` is what you look at, `light` the light in the open. */
  update(dt: number, eye: Vector3, focus: Vector3, light: Color, _size: Vector2 | null = null) {
    const { weather: w, share } = this
    const span = Math.max(11, Math.min(190, eye.distanceTo(focus) * 1.05))
    share.uSpan.value = span
    share.uAt.value.copy(focus).lerp(eye, 0.45)
    this.light.copy(light)
    const g = w.gale
    const { mean, part } = w
    const pace = Math.sqrt(span / 11)
    const there: Record<What, number> = {
      rain: part.rain + mean.fall,
      snow: part.snow + mean.fall,
      hail: mean.hail,
      sand: part.dust + mean.dust,
      chips: part.chips + mean.chips,
      splash: part.rain + mean.fall + mean.hail,
    }
    for (const { what, mesh, vel: v, move } of this.list) {
      mesh.visible = there[what] > 0.006 && (what !== 'splash' || span < 38)
      if (!mesh.visible) {
        continue
      }
      const s = SETS[what]
      const blow = g.z * (what === 'rain' ? 8 : what === 'hail' ? 6 : what === 'snow' ? 11 : what === 'sand' ? 17 : 5)
      v.set(g.x * blow, g.y * blow, -s.speed)
      move.addScaledVector(v, dt * pace)
    }
  }
  dispose() {
    this.roof.dispose()
  }
}

/** A curl of swarf. */
export const curl = () => {
  const pos: Array<number> = []
  const seg = 7
  for (let i = 0; i < seg; i++) {
    const p = (t: number, w: number): [number, number, number] => [
      Math.cos(t * 5) * 0.42,
      Math.sin(t * 5) * 0.42,
      (t - 0.5) * 0.8 + w * 0.22,
    ]
    const [a, b] = [i / seg, (i + 1) / seg]
    pos.push(...p(a, 0), ...p(b, 0), ...p(b, 1), ...p(a, 0), ...p(b, 1), ...p(a, 1))
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.computeVertexNormals()
  return g
}
