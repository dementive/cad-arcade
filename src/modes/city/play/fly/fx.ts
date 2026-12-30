import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  Color,
  type ColorRepresentation,
  CustomBlending,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  PlaneGeometry,
  ShaderMaterial,
  SrcAlphaFactor,
  type Vector3,
  ZeroFactor,
} from 'three'
import type { Uniforms } from '../../render/kit'
import type { Motes } from '../../motes/motes'
import { quick } from '../../render/resolve'

/*
 * Everything in the air that is not a plane: puffs, sparks, bits, tracers and the ribbons behind wing tips. The graphics chip moves the bits by itself from where and when they began,
 * so a thousand of them cost nothing here.
 */
/** Glows, is gone the next frame. */
const glow = (m: ShaderMaterial) =>
  Object.assign(m, {
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: SrcAlphaFactor,
    blendDst: OneFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneFactor,
    transparent: true,
    depthWrite: false,
  })

const MOST = 2600
type Sort = 'puff' | 'spark' | 'bit' | 'glow' | 'leaf'
const SORT: Record<Sort, number> = { puff: 0, spark: 1, bit: 2, glow: 3, leaf: 4 }
const c_ = new Color()

/** Little things with a life of their own. */
class Bits {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>
  private readonly a: [
    InstancedBufferAttribute,
    InstancedBufferAttribute,
    InstancedBufferAttribute,
    InstancedBufferAttribute,
  ]
  private i = 0
  private from = -1
  private count = 0
  readonly light = new Color(1, 1, 1)
  readonly u: Uniforms
  constructor(u: Uniforms, lit: boolean) {
    this.u = u
    const g = new InstancedBufferGeometry()
    const q = new PlaneGeometry(1, 1)
    g.index = q.index
    g.setAttribute('position', q.getAttribute('position'))
    g.setAttribute('uv', q.getAttribute('uv'))
    const at = (n: string) => {
      const v = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4)
      v.setUsage(DynamicDrawUsage)
      g.setAttribute(n, v)
      return v
    }
    this.a = [at('aA'), at('aB'), at('aC'), at('aD')]
    g.instanceCount = MOST
    const m = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      uniforms: { uTime: u.uTime, light: { value: this.light } },
      vertexShader: `attribute vec4 aA, aB, aC, aD; varying vec2 vU; varying vec4 vC; varying float vS, vR, vT; uniform float uTime;
        void main(){ float age = uTime - aA.w, t = age / max(aB.w, .001), s = aC.w; vU = uv - .5; vS = aD.x; vR = fract(aA.x * 7.3 + aA.y * 3.1 + aA.w * 1.7) * 40.; vT = t;
          if (aB.w <= 0. || t < 0. || t > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
          float k = aD.z, run = k > .01 ? (1. - exp(-age * k)) / k : age;
          vec3 p = aA.xyz + aB.xyz * run + vec3(0., 0., -aD.y * age * (k > .01 ? run : age) * .5), v = aB.xyz * exp(-age * k) - vec3(0., 0., aD.y * age);
          vC = vec4(aC.rgb, 1.);
          if (vS < .5) { s *= .45 + aD.w * sqrt(t); vC.a = smoothstep(0., .06, t) * (1. - smoothstep(.3, 1., t)); }
          else if (vS < 1.5 || vS > 2.5 && vS < 3.5) { vC.a = 1. - t * t; }
          else { vC.a = 1. - smoothstep(.75, 1., t); }
          vec4 mv = viewMatrix * vec4(p, 1.);
          if (vS > .5 && vS < 1.5) {
            // Drawn out along the way it goes.
            vec4 to = viewMatrix * vec4(p + v * aD.w, 1.); vec2 d = to.xy - mv.xy; float l = length(d); d = l > 1e-4 ? d / l : vec2(1., 0.);
            mv.xyz = mix(mv.xyz, to.xyz, uv.x); mv.xy += d * vU.x * s + vec2(-d.y, d.x) * vU.y * s;
          } else if (vS > 1.5 && vS < 2.5 || vS > 3.5) {
            // Something flat that tumbles.
            float a = vR + age * (3. + fract(vR) * 9.), b = vR * 1.7 + age * (2. + fract(vR * 3.) * 7.); vec3 q = vec3(vU * s * vec2(1., vS > 3.5 ? .55 : .8), 0.);
            q.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.yz; q.xz = mat2(cos(b), sin(b), -sin(b), cos(b)) * q.xz; mv.xyz += q;
          } else mv.xy += vU * s;
          vC.a *= smoothstep(.25, .9, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec2 vU; varying vec4 vC; varying float vS, vR, vT; uniform vec3 light;
        void main(){ float d = length(vU) * 2., o = vC.a; vec3 c = vC.rgb;
          if (vS < .5) { float a = atan(vU.y, vU.x); d += (sin(a * 3. + vR) + sin(a * 5. - vR * 1.7) * .6) * .09; o *= smoothstep(1., .2, d) * .62; c *= light * (.85 + .35 * vU.y); }
          else if (vS < 1.5) { o *= smoothstep(1., .1, abs(vU.y) * 2.) * smoothstep(1., .75, abs(vU.x) * 2.); }
          else if (vS < 2.5) { c *= light * (.8 + .3 * sin(vR + vT * 20.)); }
          else if (vS < 3.5) { o *= pow(max(0., 1. - d), 1.8); }
          else { if (abs(vU.y) > .5 - vU.x * vU.x * 2.) discard; c *= light * (.75 + .35 * sin(vR + vT * 16.)); }
          if (o < .012) discard; gl_FragColor = vec4(c, o); }`,
    })
    this.mesh = new Mesh(g, lit ? quick(m) : glow(m))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = lit ? 8 : 9
  }
  /** `x`: how much it grows, or how long a spark is drawn out. */
  put(
    sort: Sort,
    p: Vector3,
    v: { x: number; y: number; z: number },
    color: ColorRepresentation,
    size: number,
    life: number,
    fall: number,
    drag: number,
    x: number,
    bright: number,
  ) {
    const i = this.i
    this.i = (i + 1) % MOST
    c_.set(color)
    const [a, b, c, d] = this.a
    a.setXYZW(i, p.x, p.y, p.z, this.u.uTime.value)
    b.setXYZW(i, v.x, v.y, v.z, life)
    c.setXYZW(i, c_.r * bright, c_.g * bright, c_.b * bright, size)
    d.setXYZW(i, SORT[sort], fall, drag, x)
    if (this.from < 0) {
      this.from = i
    }
    this.count++
  }
  flush() {
    if (this.from < 0) {
      return
    }
    for (const a of this.a) {
      a.clearUpdateRanges()
      if (this.count >= MOST || this.from + this.count > MOST) {
        a.addUpdateRange(0, MOST * 4)
      } else {
        a.addUpdateRange(this.from * 4, this.count * 4)
      }
      a.needsUpdate = true
    }
    this.from = -1
    this.count = 0
  }
  clear() {
    for (let i = 0; i < MOST; i++) {
      this.a[1].setW(i, 0)
    }
    this.a[1].clearUpdateRanges()
    this.a[1].needsUpdate = true
  }
  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

/** Ribbons that hang in the air where something was. */
const LONG = 44
export class Ribbon {
  readonly at = new Float32Array(LONG * 4)
  n = 0
  i = 0
  color = new Color(1, 1, 1)
  wide = 0.04
  /** Seconds it takes to fade. */
  life = 0.7
  off = false
  private last = -9
  /** `strong`: 0 leaves a gap. */
  add(p: Vector3, time: number, strong: number) {
    if (time - this.last < 0.014) {
      const k = ((this.i + LONG - 1) % LONG) * 4
      this.at[k] = p.x
      this.at[k + 1] = p.y
      this.at[k + 2] = p.z
      return
    }
    this.last = time
    const k = this.i * 4
    this.at[k] = p.x
    this.at[k + 1] = p.y
    this.at[k + 2] = p.z
    this.at[k + 3] = strong > 0.01 ? time + Math.min(0.999, strong) * 1e-3 : -99
    this.age[this.i] = time
    this.str[this.i] = strong
    this.i = (this.i + 1) % LONG
    this.n = Math.min(LONG, this.n + 1)
  }
  readonly age = new Float32Array(LONG)
  readonly str = new Float32Array(LONG)
  clear() {
    this.n = 0
  }
}
const RIBBONS = 26
class Ribbons {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>
  readonly list: Array<Ribbon> = []
  private readonly pos: BufferAttribute
  private readonly side: BufferAttribute
  private readonly col: BufferAttribute
  constructor() {
    const g = new BufferGeometry()
    const n = RIBBONS * LONG * 2
    const make = (size: number) => {
      const a = new BufferAttribute(new Float32Array(n * size), size)
      a.setUsage(DynamicDrawUsage)
      return a
    }
    this.pos = make(3)
    this.side = make(4)
    this.col = make(4)
    g.setAttribute('position', this.pos)
    g.setAttribute('aSide', this.side)
    g.setAttribute('aCol', this.col)
    const index: Array<number> = []
    for (let r = 0; r < RIBBONS; r++) {
      for (let k = 0; k < LONG - 1; k++) {
        const a = (r * LONG + k) * 2
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
    g.setIndex(index)
    this.mesh = new Mesh(
      g,
      quick(
        new ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: DoubleSide,
          vertexShader: `attribute vec4 aSide, aCol; varying vec4 vC; varying float vU; void main(){ vC = aCol; vU = sign(aSide.w);
        vec4 mv = viewMatrix * vec4(position, 1.); vec3 d = mat3(viewMatrix) * aSide.xyz; vec2 n = vec2(-d.y, d.x); float l = length(n); n = l > 1e-5 ? n / l : vec2(0.); mv.xy += n * aSide.w; vC.a *= smoothstep(.5, 1.6, -mv.z); gl_Position = projectionMatrix * mv; }`,
          fragmentShader:
            'varying vec4 vC; varying float vU; void main(){ float o = vC.a * (1. - vU * vU * .85); if (o < .006) discard; gl_FragColor = vec4(vC.rgb, o); }',
        }),
      ),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 7
  }
  update(time: number) {
    const { pos, side, col } = this
    let most = 0
    for (let r = 0; r < RIBBONS; r++) {
      const q = this.list[r]
      const base = r * LONG * 2
      if (!q || q.off || q.n === 0) {
        for (let k = 0; k < LONG * 2; k++) {
          col.setW(base + k, 0)
        }
        if (q?.off) {
          q.n = 0
        }
        if (q) {
          most = r + 1
        }
        continue
      }
      most = r + 1
      for (let k = 0; k < LONG; k++) {
        const v = base + k * 2
        // Oldest first; what is not there yet sits on the oldest.
        const j = (q.i - q.n + Math.max(0, k - (LONG - q.n)) + LONG * 2) % LONG
        const next = k < LONG - 1 ? (q.i - q.n + Math.max(0, k + 1 - (LONG - q.n)) + LONG * 2) % LONG : j
        const prev = k > 0 ? (q.i - q.n + Math.max(0, k - 1 - (LONG - q.n)) + LONG * 2) % LONG : j
        const [x, y, z] = [q.at[j * 4]!, q.at[j * 4 + 1]!, q.at[j * 4 + 2]!]
        const [dx, dy, dz] = [
          q.at[next * 4]! - q.at[prev * 4]!,
          q.at[next * 4 + 1]! - q.at[prev * 4 + 1]!,
          q.at[next * 4 + 2]! - q.at[prev * 4 + 2]!,
        ]
        const t = (time - q.age[j]!) / q.life
        const a = t < 1 ? (1 - t) ** 1.4 * q.str[j]! : 0
        const w = q.wide * (0.4 + t * 1.6)
        for (let s = 0; s < 2; s++) {
          pos.setXYZ(v + s, x, y, z)
          side.setXYZW(v + s, dx, dy, dz, s !== 0 ? w : -w)
          col.setXYZW(v + s, q.color.r, q.color.g, q.color.b, a)
        }
      }
    }
    this.mesh.geometry.setDrawRange(0, most * (LONG - 1) * 6)
    this.mesh.visible = most > 0
    if (most === 0) {
      return
    }
    for (const a of [pos, side, col]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, most * LONG * 2 * a.itemSize)
      a.needsUpdate = true
    }
  }
  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

/** Shots: short bright lines. */
const SHOTS = 160
class Shots {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>
  private readonly a: InstancedBufferAttribute
  private readonly b: InstancedBufferAttribute
  private readonly c: InstancedBufferAttribute
  n = 0
  constructor() {
    const g = new InstancedBufferGeometry()
    const q = new PlaneGeometry(1, 1)
    g.index = q.index
    g.setAttribute('position', q.getAttribute('position'))
    g.setAttribute('uv', q.getAttribute('uv'))
    const at = (n: string, size: number) => {
      const v = new InstancedBufferAttribute(new Float32Array(SHOTS * size), size)
      v.setUsage(DynamicDrawUsage)
      g.setAttribute(n, v)
      return v
    }
    this.a = at('aA', 4)
    this.b = at('aB', 3)
    this.c = at('aC', 3)
    this.mesh = new Mesh(
      g,
      glow(
        new ShaderMaterial({
          vertexShader: `attribute vec4 aA; attribute vec3 aB, aC; varying vec2 vU; varying vec3 vC; void main(){ vU = uv - .5; vC = aC;
        vec4 a = viewMatrix * vec4(aA.xyz, 1.), b = viewMatrix * vec4(aA.xyz - aB, 1.); vec2 d = a.xy - b.xy; float l = length(d); d = l > 1e-4 ? d / l : vec2(1., 0.); vec4 mv = mix(b, a, uv.x); mv.xy += d * vU.x * aA.w + vec2(-d.y, d.x) * vU.y * aA.w * (1. - .002 * mv.z * 8.); gl_Position = projectionMatrix * mv; }`,
          fragmentShader:
            'varying vec2 vU; varying vec3 vC; void main(){ float e = abs(vU.y) * 2.; float o = pow(max(0., 1. - e), 1.6) * smoothstep(0., .5, vU.x + .5) * smoothstep(.5, .4, vU.x); gl_FragColor = vec4(mix(vC, vec3(6.), smoothstep(.5, 0., e) * .5), o); }',
          side: DoubleSide,
        }),
      ),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 10
  }
  begin() {
    this.n = 0
  }
  put(p: Vector3, along: Vector3, wide: number, color: Color) {
    if (this.n >= SHOTS) {
      return
    }
    this.a.setXYZW(this.n, p.x, p.y, p.z, wide)
    this.b.setXYZ(this.n, along.x, along.y, along.z)
    this.c.setXYZ(this.n++, color.r, color.g, color.b)
  }
  end() {
    this.mesh.geometry.instanceCount = this.n
    this.mesh.visible = this.n > 0
    for (const a of [this.a, this.b, this.c]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, this.n * a.itemSize)
      a.needsUpdate = true
    }
  }
  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

export class Fx {
  readonly group = new Group()
  private readonly lit: Bits
  private readonly hot: Bits
  readonly ribbons = new Ribbons()
  readonly shots = new Shots()
  readonly u: Uniforms
  private readonly motes: Motes
  constructor(u: Uniforms, motes: Motes) {
    this.u = u
    this.motes = motes
    this.lit = new Bits(u, true)
    this.hot = new Bits(u, false)
    this.group.add(this.ribbons.mesh, this.lit.mesh, this.hot.mesh, this.shots.mesh)
  }
  get time() {
    return this.u.uTime.value
  }
  ribbon(o: Partial<Pick<Ribbon, 'wide' | 'life'>> & { color?: ColorRepresentation } = {}) {
    const r = new Ribbon()
    const [wide, life] = [o.wide ?? 0, o.life ?? 0]
    if (wide !== 0) {
      r.wide = wide
    }
    if (life !== 0) {
      r.life = life
    }
    if (o.color !== undefined && o.color !== 0) {
      r.color.set(o.color)
    }
    const free = this.ribbons.list.findIndex((q) => q.off && q.n === 0)
    if (free >= 0) {
      this.ribbons.list[free] = r
    } else if (this.ribbons.list.length < RIBBONS) {
      this.ribbons.list.push(r)
    }
    return r
  }
  puff(
    p: Vector3,
    v: { x: number; y: number; z: number },
    color: ColorRepresentation,
    size = 0.5,
    _life = 1.2,
    _grow = 1.4,
    rise = 0,
  ) {
    this.motes.burst('burnt', p.x, p.y, p.z, 1, {
      v: [v.x, v.y, v.z + rise * 0.4],
      tint: color,
      size: size * 1.2,
      floor: -9999,
    })
  }
  bit(
    p: Vector3,
    v: { x: number; y: number; z: number },
    color: ColorRepresentation,
    size = 0.1,
    life = 1.4,
    fall = 9,
  ) {
    this.lit.put('bit', p, v, color, size, life, fall, 0.9, 1, 1)
  }
  leaf(
    p: Vector3,
    v: { x: number; y: number; z: number },
    color: ColorRepresentation,
    size = 0.1,
    life = 2.4,
    fall = 0.4,
  ) {
    this.lit.put('leaf', p, v, color, size, life, fall, 0.5, 1, 1)
  }
  spark(
    p: Vector3,
    v: { x: number; y: number; z: number },
    color: ColorRepresentation = '#ffb45a',
    size = 0.05,
    life = 0.5,
    long = 0.05,
    fall = 12,
    bright = 4,
  ) {
    this.hot.put('spark', p, v, color, size, life, fall, 1.2, long, bright)
  }
  glow(
    p: Vector3,
    v: { x: number; y: number; z: number },
    color: ColorRepresentation,
    size = 1,
    life = 0.3,
    bright = 3,
  ) {
    this.hot.put('glow', p, v, color, size, life, 0, 1, 1, bright)
  }
  /** Bang. `size` about how wide. */
  boom(p: Vector3, size = 2, color = '#ff9a3c') {
    const v = { x: 0, y: 0, z: 0 }
    const any = (k: number) => {
      v.x = (Math.random() - 0.5) * k
      v.y = (Math.random() - 0.5) * k
      v.z = (Math.random() - 0.35) * k
      return v
    }
    this.glow(p, any(0), '#fff2cf', size * 3.2, 0.22, 5)
    this.glow(p, any(0), color, size * 2.2, 0.5, 3)
    for (let i = 0; i < 9; i++) {
      this.puff(
        p,
        any(size * 5),
        i % 3 !== 0 ? '#5b5450' : '#8d8178',
        size * (0.5 + Math.random() * 0.4),
        1.1 + Math.random() * 0.9,
        1.5,
        1.2,
      )
    }
    for (let i = 0; i < 6; i++) {
      this.glow(p, any(size * 6), color, size * 0.7, 0.35 + Math.random() * 0.3, 3)
    }
    this.motes.burst('scrap', p.x, p.y, p.z, 9, { wide: size * 0.6, size: 0.7 + size * 0.4, floor: -9999 })
    this.motes.light(
      p.x,
      p.y,
      p.z,
      color,
      Math.min(3, 0.4 + size * 0.7) * (0.25 + this.u.uNight.value),
      14 + size * 9,
      0.7,
    )
    for (let i = 0; i < 26; i++) {
      this.spark(p, any(size * 16), i % 4 !== 0 ? '#ffb04a' : '#fff0c0', 0.06, 0.5 + Math.random() * 0.6, 0.05, 11)
    }
  }
  /** `light`: how bright the day is. */
  update(light: Color) {
    this.lit.light.copy(light)
    this.lit.flush()
    this.hot.flush()
    this.ribbons.update(this.time)
  }
  clear() {
    this.lit.clear()
    this.hot.clear()
    for (const r of this.ribbons.list) {
      r.clear()
    }
  }
  end() {
    this.lit.dispose()
    this.hot.dispose()
    this.ribbons.dispose()
    this.shots.dispose()
  }
}

/** What comes off when somebody flies close along it. */
export const DUST: Record<string, string> = {
  grass: '#8fb35a',
  country: '#a9b76a',
  soil: '#9a7350',
  roof: '#b0694a',
  leaves: '#7fa64a',
  trunk: '#8a6242',
  metal: '#dfe4e8',
  water: '#dff2ff',
  paving: '#d8d0bf',
  street: '#a9a59c',
  deck: '#c9a878',
  bridge: '#c9a878',
}
