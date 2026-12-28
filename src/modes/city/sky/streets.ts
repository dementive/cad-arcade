import {
  type BufferAttribute,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Level } from '../plan/build'
import { moverMaterial, paint, type Uniforms } from '../render/kit'
import { Wheels } from '../world/living'
import { merge, slab } from '../render/models'
import type { Cars } from '../sim/cars'
import type { Walker } from '../sim/feet'
import { brolly } from './coats'
import type { Smoke } from './smoke'
import type { Ways } from './ways'
import type { Air, Weather } from './weather'

const _m = new Matrix4()
const _p = new Vector3()
const _q = new Quaternion()
const _q2 = new Quaternion()
const _s = new Vector3()
const Y = new Vector3(0, 1, 0)
const Z = new Vector3(0, 0, 1)
const PLOWS = 14

/** A blade that stands a little to the side, with stripes nobody can miss. */
const blade = () =>
  merge([
    ...[0, 1, 2, 3, 4].map((i) =>
      slab(
        0.05 - Math.abs(i - 2) * 0.004,
        (i - 2) * 0.1,
        0.012,
        0.03,
        0.1,
        0.05,
        0.1,
        0.15,
        i % 2 ? '#23262b' : '#f08a24',
        0,
        0.03,
      ).applyQuaternion(_q.setFromAxisAngle(Z, 0.32)),
    ),
    slab(-0.04, 0, 0.05, 0.16, 0.05, 0.16, 0.05, 0.04, '#23262b'),
  ])
/** Red and white, wide where the wind comes in. */
const sock = () =>
  merge(
    [0, 1, 2, 3, 4].map((i) =>
      slab(0, 0, 0, 1, 1, 1, 1, 1, i % 2 ? '#f7f4ea' : '#e2553a')
        .scale(0.24, 0.27 - i * 0.03, 0.27 - i * 0.03)
        .translate(0.12 + i * 0.24, 0, -(0.27 - i * 0.03) / 2),
    ),
  )

/** Cloth on poles, all of it in one mesh: it hangs when it is calm, and stands and beats when it blows. `rest`: along the cloth and across it. */
const flagCloth = (colors: Array<string>) => {
  const all = colors.map((c) => mergeVertices(paint(new PlaneGeometry(1.1, 0.7, 12, 3), c)))
  const at = all[0].getAttribute('position')
  return { g: mergeGeometries(all)!, rest: Float32Array.from(at.array), n: at.count }
}

/** What people, trucks, flags do about the weather where they are. */
export class Streets {
  group = new Group()
  private blades: InstancedMesh
  private flags: Mesh | null = null
  private cloth: ReturnType<typeof flagCloth> | null = null
  private poles: Array<{ x: number; y: number; z: number; beat: number }> = []
  private sock: InstancedMesh | null = null
  private pole: InstancedMesh | null = null
  private at = { x: 0, y: 0, z: 0 }
  private frame = 0
  private sway = 0
  private air: Air | undefined
  constructor(
    level: Level,
    material: Material,
    u: Uniforms,
    private weather: Weather,
    private smoke: Smoke,
    private cars: Array<Cars>,
    private crowds: Array<{ list: Array<Walker> }>,
    private ways: Ways,
  ) {
    this.blades = new InstancedMesh(blade(), material, PLOWS)
    const flying = level.places.filter((p) => p.flag)
    if (flying.length) {
      const cloth = moverMaterial(u)
      cloth.side = DoubleSide
      this.cloth = flagCloth(flying.map((p) => p.flag![1]))
      ;(this.cloth.g.getAttribute('position') as BufferAttribute).setUsage(DynamicDrawUsage)
      this.flags = new Mesh(this.cloth.g, cloth)
      this.poles = flying.map((p, i) => ({ x: p.x, y: p.y, z: p.flag![0] - 0.45, beat: i * 2.399 }))
    }
    if (level.runway) {
      const { a, b, z, side } = level.runway
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
      const l = Math.hypot(dx, dy) || 1
      // Beside the runway, on the terminal's side, near the end where they come in.
      this.at = { x: a[0] + (dx / l) * 9 + side[0] * 2.1, y: a[1] + (dy / l) * 9 + side[1] * 2.1, z: z + 1.7 }
      this.sock = new InstancedMesh(sock(), material, 1)
      this.pole = new InstancedMesh(
        paint(slab(0, 0, -1.75, 0.05, 0.05, 0.04, 0.04, 1.8, '#e6e2d6'), '#e6e2d6'),
        material,
        1,
      )
      this.pole.setMatrixAt(0, _m.makeTranslation(this.at.x, this.at.y, this.at.z))
      this.group.add(this.pole)
    }
    for (const m of [this.blades, this.flags, this.sock])
      if (m) {
        if (m instanceof InstancedMesh) m.instanceMatrix.setUsage(DynamicDrawUsage)
        m.frustumCulled = false
        m.castShadow = true
        m.receiveShadow = true
        this.group.add(m)
      }
    this.blades.count = 0
  }
  /** `alpha`: how far between two steps of the traffic we are. */
  update(dt: number, alpha: number, eye: Vector3) {
    const { weather, smoke } = this
    const { gale, part } = weather
    this.frame++
    // Umbrellas go up where it comes down, and nobody holds one in a gale.
    const wet = part.rain + part.snow + part.chips > 0.01
    this.crowds.forEach(({ list }) => {
      for (let i = this.frame % 24; i < list.length; i += 24) {
        const w = list[i]
        if (!wet) {
          w.brolly = false
          continue
        }
        const a = (this.air = weather.at(w.x, w.y, this.air))
        const falls = a.rain + a.snow * 0.7 + a.hail + a.chips
        w.brolly = falls > (w.brolly ? 0.08 : 0.16) && a.wind < 0.82 && brolly(w.id)
      }
    })
    // Trucks put a blade on where there is something to push.
    let n = 0
    const lying = part.white > 0.04 || part.dust > 0.05 || part.chips > 0.02
    if (lying)
      for (const { list } of this.cars)
        for (const v of list) {
          if (n >= PLOWS) break
          if (v.kind !== 'lorry' || v.state === 'off' || v.state === 'parked' || v.z < -900) continue
          const a = (this.air = weather.at(v.x, v.y, this.air))
          if (Math.max(a.white, a.sand, a.swarf) < 0.22) continue
          const o = Wheels.at(v, alpha, _o)
          const [c, s] = [Math.cos(o.h), Math.sin(o.h)]
          const front = v.len / 2 + 0.05
          _q.setFromAxisAngle(Z, o.h)
          if (Math.abs(o.p) > 0.004) _q.multiply(_q2.setFromAxisAngle(Y, -o.p))
          this.blades.setMatrixAt(
            n++,
            _m.compose(
              _p.set(o.x + c * front, o.y + s * front, o.z + 0.03 + Math.sin(o.p) * front),
              _q,
              _s.setScalar(1),
            ),
          )
          if (dt && v.v > 0.05 && (this.frame + v.id) % 3 === 0 && a.white > 0.1) this.ways.plow(_p.x, _p.y)
          if (dt && v.v > 0.15 && (this.frame + v.id) % 5 === 0 && eye.distanceTo(_p) < 70) {
            const color = a.white >= a.sand && a.white >= a.swarf ? '#f4f8fc' : a.sand > a.swarf ? '#d9b27c' : '#c9d3da'
            smoke.puff(
              _p.x + s * 0.2,
              _p.y - c * 0.2,
              _p.z + 0.06,
              color,
              0.2,
              0.9,
              s * 0.8 + c * v.v * 0.4,
              -c * 0.8 + s * v.v * 0.4,
              0.45,
            )
          }
        }
    if (n || this.blades.count) this.blades.instanceMatrix.needsUpdate = true
    this.blades.count = n
    this.blades.visible = n > 0
    if (!this.flags && !this.sock) return
    this.sway += dt * (1.5 + gale.z * 9)
    const heading = Math.atan2(gale.y, gale.x)
    const lift = 1 - Math.exp(-gale.z * 5)
    if (this.cloth) {
      const { g, rest, n } = this.cloth
      const p = g.getAttribute('position') as BufferAttribute
      this.poles.forEach((o, f) => {
        // Every one catches its own gusts, a little sooner or later than the next.
        const gust = Math.sin(this.sway * 0.23 + o.beat * 1.7) * Math.sin(this.sway * 0.11 + o.beat)
        const up = Math.min(1, Math.max(0, lift + gust * 0.22 * (0.3 + lift)))
        const way = heading + Math.sin(this.sway * 0.31 + o.beat) * 0.16
        const [c, s] = [Math.cos(way), Math.sin(way)]
        const time = this.sway * (0.92 + (f % 5) * 0.04) + o.beat
        for (let i = 0; i < n; i++) {
          const [u, v] = [rest[i * 3] + 0.55, rest[i * 3 + 1]]
          const k = u / 1.1
          const beat = Math.sin(k * 5.4 - time + v * 1.2)
          // The upper corner holds on; the rest gives way.
          const a = 1.25 * (1 - up) * (0.75 + 0.25 * k)
          const x = u * Math.cos(a) + 0.06
          const y = beat * k * (0.04 + 0.11 * up) + (1 - up) * 0.1 * Math.sin(k * 9 + v * 4 + o.beat)
          p.setXYZ(
            f * n + i,
            o.x + x * c - y * s,
            o.y + x * s + y * c,
            o.z + v * (1 - 0.1 * (1 - up)) - u * Math.sin(a) * 0.8,
          )
        }
      })
      p.needsUpdate = true
      g.computeVertexNormals()
    }
    if (this.sock) {
      _q.setFromAxisAngle(Z, heading + Math.sin(this.sway * 0.4) * 0.1).multiply(
        _q2.setFromAxisAngle(Y, 1.3 * (1 - lift) + Math.sin(this.sway * 0.9) * 0.06),
      )
      this.sock.setMatrixAt(0, _m.compose(_p.set(this.at.x, this.at.y, this.at.z), _q, _s.setScalar(1)))
      this.sock.instanceMatrix.needsUpdate = true
    }
  }
}
const _o = { x: 0, y: 0, z: 0, h: 0, p: 0 }
