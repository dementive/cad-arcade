import {
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  type ColorRepresentation,
  type Vector3,
} from 'three'
import type { Uniforms } from '../render/kit'

/** Everything in the air that hangs about after somebody has flown through: trails, spray, drops, letters. One mesh for all of it. */
const MOST = 2600
export class Smoke {
  mesh: Mesh
  private readonly a: InstancedBufferAttribute
  private readonly b: InstancedBufferAttribute
  private readonly c: InstancedBufferAttribute
  private i = 0
  private from = -1
  private count = 0
  private free = 0
  private readonly light = new Color()
  /** How far off the thing is that you look at. */
  private readonly near = { value: 40 }
  private readonly col = new Color()
  readonly u: Uniforms
  constructor(u: Uniforms) {
    this.u = u
    const g = new InstancedBufferGeometry()
    const q = new PlaneGeometry(1, 1)
    g.index = q.index
    g.setAttribute('position', q.getAttribute('position'))
    g.setAttribute('uv', q.getAttribute('uv'))
    const at = (size: number) => {
      const v = new InstancedBufferAttribute(new Float32Array(MOST * size), size)
      v.setUsage(DynamicDrawUsage)
      return v
    }
    this.a = at(4)
    this.b = at(4)
    this.c = at(4)
    for (let i = 0; i < MOST; i++) {
      this.b.setW(i, 0)
    }
    g.setAttribute('aA', this.a)
    g.setAttribute('aB', this.b)
    g.setAttribute('aC', this.c)
    g.instanceCount = MOST
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: u.uTime, uGale: u.uGale, light: { value: this.light }, uNear: this.near },
        vertexShader: `attribute vec4 aA, aB, aC; varying vec2 vU; varying vec4 vC; varying float vR, vG; uniform float uTime, uNear; uniform vec4 uGale;
        void main(){ float age = uTime - aA.w, life = abs(aB.w), t = age / max(life, .001); vU = uv - .5; vR = fract(aA.x * 7.3 + aA.y * 3.1) * 40.; vG = aB.w < 0. ? 1. : 0.;
          if (life <= 0. || t < 0. || t > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
          // It comes to rest in the air and then goes where the air goes.
          vec3 p = aA.xyz + aB.xyz * (1. - exp(-age * 1.4)) / 1.4 + vec3(uGale.xy * (.25 + uGale.z * 1.6), 0.) * age * (1. - vG);
          float s = aC.w * (vG > .5 ? .6 + 1.2 * t : .5 + 1.3 * sqrt(t));
          vC = vec4(aC.rgb, smoothstep(0., .03, t) * (1. - smoothstep(vG > .5 ? .2 : .45, 1., t)));
          vec4 mv = viewMatrix * vec4(p, 1.);
          // Right in front of your nose it would be all you see.
          float d = -mv.z; vC.a *= smoothstep(s * .7, s * 1.8 + 1., d) * smoothstep(uNear * .3, uNear * .8, d) * mix(smoothstep(.06, .3, length(mv.xy) / d), 1., smoothstep(uNear * .8, uNear * 1.05, d)); mv.xy += vU * s; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `varying vec2 vU; varying vec4 vC; varying float vR, vG; uniform vec3 light;
        void main(){ float d = length(vU) * 2., a = atan(vU.y, vU.x); d += (sin(a * 3. + vR) + sin(a * 5. - vR * 1.7) * .6) * .07; float o = smoothstep(1., .25, d) * vC.a * (vG > .5 ? .9 : .7); if (o < .01) discard;
          gl_FragColor = vec4(vG > .5 ? vC.rgb : vC.rgb * light * (.82 + .3 * vU.y), o); }`,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 7
    this.mesh.visible = false
  }
  /** `life` in seconds; less than nothing for something that glows by itself. */
  puff(
    x: number,
    y: number,
    z: number,
    color: ColorRepresentation,
    size: number,
    life: number,
    vx = 0,
    vy = 0,
    vz = 0,
  ) {
    const i = this.i
    this.i = (i + 1) % MOST
    const now = this.u.uTime.value
    this.a.setXYZW(i, x, y, z, now)
    this.b.setXYZW(i, vx, vy, vz, life)
    const c = this.col.set(color)
    this.c.setXYZW(i, c.r, c.g, c.b, size)
    if (this.from < 0) {
      this.from = i
    }
    this.count++
    this.free = Math.max(this.free, now + Math.abs(life))
  }
  update(light: Color, away: number) {
    this.near.value = Math.min(60, away)
    this.mesh.visible = this.free > this.u.uTime.value
    this.light.copy(light)
    if (this.from < 0) {
      return
    }
    // Only what is new goes to the graphics chip.
    const n = Math.min(MOST, this.count)
    const first = Math.min(n, MOST - this.from)
    for (const t of [this.a, this.b, this.c]) {
      t.clearUpdateRanges()
      t.addUpdateRange(this.from * 4, first * 4)
      if (n > first) {
        t.addUpdateRange(0, (n - first) * 4)
      }
      t.needsUpdate = true
    }
    this.from = -1
    this.count = 0
  }
  /** Somebody behind the glass who cannot wait for it to blow away. */
  clear() {
    this.free = 0
  }
  at(p: Vector3, color: ColorRepresentation, size: number, life: number) {
    this.puff(p.x, p.y, p.z, color, size, life)
  }
}
