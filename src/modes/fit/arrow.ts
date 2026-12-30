// One ribbon over the metal, from flag to flag, that shows where the people are being sent.
import { must } from '../../core/must'
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three'
import type { Road } from './paths'

const o_ = new Vector3()
const arrowUniforms = () => ({
  uTime: { value: 0 },
  uColor: { value: new Color() },
  uLong: { value: 1 },
  uGood: { value: 1 },
})
const p_ = new Vector3()

/** The order being given: a ribbon over the metal, from flag to flag. */
export class Arrow {
  readonly group = new Group()
  private readonly shape = new BufferGeometry()
  private readonly solid: ShaderMaterial
  private readonly ghost: ShaderMaterial
  private readonly MOST = 420
  private readonly pos: BufferAttribute
  private readonly uv: BufferAttribute
  /** The uniforms of both ribbons. */
  private readonly lit: Array<ReturnType<typeof arrowUniforms>> = []
  private key = ''
  constructor() {
    this.pos = new BufferAttribute(new Float32Array(this.MOST * 6), 3).setUsage(DynamicDrawUsage)
    this.uv = new BufferAttribute(new Float32Array(this.MOST * 4), 2).setUsage(DynamicDrawUsage)
    this.shape.setAttribute('position', this.pos)
    this.shape.setAttribute('aUv', this.uv)
    const index: Array<number> = []
    for (let i = 0; i < this.MOST - 1; i++) {
      index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    }
    this.shape.setIndex(index)
    const make = (ghost: boolean) => {
      const uniforms = arrowUniforms()
      this.lit.push(uniforms)
      return new ShaderMaterial({
        uniforms,
        vertexShader:
          'attribute vec2 aUv; varying vec2 vUv2; void main(){ vUv2 = aUv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `varying vec2 vUv2; uniform float uTime, uLong, uGood; uniform vec3 uColor;
        void main(){
          float x = vUv2.x, y = abs(vUv2.y);
          float left = uLong - x;
          // The head: 11 long, twice as wide as the shaft.
          float wide = left < 15. ? left / 15. : .52;
          float px = fwidth(vUv2.y) * 1.3;
          float in1 = 1. - smoothstep(wide - px, wide, y);
          float edge = left < 15. ? .2 : .12;
          float core = 1. - smoothstep(wide - px - edge, wide - edge, y);
          float rim = 1. - smoothstep(wide - px - edge * .42, wide - edge * .42, y);
          float run = fract((x - y * 7. - uTime * 34.) / 13.);
          float chev = smoothstep(0., .12, run) * (1. - smoothstep(.45, .57, run));
          vec3 c = mix(vec3(.03, .05, .1), mix(vec3(1.), mix(uColor, vec3(1.), chev * .55 * uGood), core), rim);
          // Not enough: dashed.
          float dash = uGood > .5 || left < 15. ? 1. : step(.42, fract((x - uTime * 10.) / 7.));
          float a = in1 * dash * smoothstep(0., 6., x);
          if (a < .01) discard;
          gl_FragColor = vec4(c, a${ghost ? ' * .6' : ''});
        }`,
        transparent: true,
        depthWrite: false,
        depthTest: !ghost,
        side: DoubleSide,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -30,
      })
    }
    this.solid = make(false)
    this.ghost = make(true)
    const [a, b] = [new Mesh(this.shape, this.ghost), new Mesh(this.shape, this.solid)]
    a.renderOrder = 5
    b.renderOrder = 6
    a.frustumCulled = b.frustumCulled = false
    this.group.add(a, b)
    this.group.visible = false
  }
  hide() {
    this.group.visible = false
    this.key = ''
  }
  show(legs: Array<Road>, color: Color, good: boolean, key: string) {
    for (const u of this.lit) {
      u.uColor.value.copy(color)
      u.uGood.value = good ? 1 : 0
    }
    this.group.visible = true
    if (this.key === key) {
      return
    }
    this.key = key
    const at: Array<Vector3> = []
    const up: Array<Vector3> = []
    for (const r of legs) {
      at.push(...r.at.slice(at.length !== 0 ? 1 : 0))
      up.push(...r.up.slice(up.length !== 0 ? 1 : 0))
    }
    // The point stops short of the number it points at.
    let spare = 4
    while (at.length > 6 && spare > 0) {
      const end = must(at.pop())
      up.pop()
      spare -= end.distanceTo(at[at.length - 1]!)
    }
    const skip = Math.max(1, Math.ceil(at.length / this.MOST))
    const ps = at.filter((_, i) => i % skip === 0 || i === at.length - 1)
    const us = up.filter((_, i) => i % skip === 0 || i === at.length - 1)
    const { pos, uv } = this
    let far = 0
    const n = ps.length
    const side = new Vector3()
    const last = new Vector3()
    for (let i = 0; i < n; i++) {
      const a = ps[Math.max(0, i - 1)]!
      const b = ps[Math.min(n - 1, i + 1)]!
      side.crossVectors(o_.subVectors(b, a), us[i]!)
      if (side.lengthSq() < 1e-6) {
        side.copy(last)
      }
      side.normalize()
      last.copy(side)
      if (i !== 0) {
        far += ps[i]!.distanceTo(ps[i - 1]!)
      }
      for (const [k, s] of [
        [0, -1],
        [1, 1],
      ] as const) {
        p_.copy(ps[i]!)
          .addScaledVector(us[i]!, 1.1)
          .addScaledVector(side, s * 8.2)
        pos.setXYZ(i * 2 + k, p_.x, p_.y, p_.z)
        uv.setXY(i * 2 + k, far, s)
      }
    }
    pos.needsUpdate = uv.needsUpdate = true
    this.shape.setDrawRange(0, (n - 1) * 6)
    for (const u of this.lit) {
      u.uLong.value = far
    }
  }
  update(time: number) {
    for (const u of this.lit) {
      u.uTime.value = time
    }
  }
  dispose() {
    this.shape.dispose()
    this.solid.dispose()
    this.ghost.dispose()
  }
}
