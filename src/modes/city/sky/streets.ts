import { fused } from '../../../core/fused'
import { must, or } from '../../../core/must'
import {
  BufferAttribute,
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
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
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

const m_ = new Matrix4()
const p_ = new Vector3()
const q_ = new Quaternion()
const q2_ = new Quaternion()
const s_ = new Vector3()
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
        i % 2 !== 0 ? '#23262b' : '#f08a24',
        0,
        0.03,
      ).applyQuaternion(q_.setFromAxisAngle(Z, 0.32)),
    ),
    slab(-0.04, 0, 0.05, 0.16, 0.05, 0.16, 0.05, 0.04, '#23262b'),
  ])
/** Red and white, wide where the wind comes in. */
const sock = () =>
  merge(
    [0, 1, 2, 3, 4].map((i) =>
      slab(0, 0, 0, 1, 1, 1, 1, 1, i % 2 !== 0 ? '#f7f4ea' : '#e2553a')
        .scale(0.24, 0.27 - i * 0.03, 0.27 - i * 0.03)
        .translate(0.12 + i * 0.24, 0, -(0.27 - i * 0.03) / 2),
    ),
  )

/** Cloth on poles, all of it in one mesh: it hangs when it is calm, and stands and beats when it blows. `rest`: along the cloth and across it. */
const flagCloth = (colors: Array<string>) => {
  const all = colors.map((c) => fused([paint(new PlaneGeometry(1.1, 0.7, 12, 3), c)]))
  const at = all[0]!.getAttribute('position')
  return { g: mergeGeometries(all), rest: Float32Array.from(at.array), n: at.count }
}

/** What people, trucks, flags do about the weather where they are. */
export class Streets {
  group = new Group()
  private readonly blades: InstancedMesh
  private readonly flags: Mesh | null = null
  private readonly cloth: ReturnType<typeof flagCloth> | null = null
  private readonly poles: Array<{ x: number; y: number; z: number; beat: number }> = []
  private readonly sock: InstancedMesh | null = null
  private readonly pole: InstancedMesh | null = null
  private readonly at = { x: 0, y: 0, z: 0 }
  private frame = 0
  private sway = 0
  private air: Air | undefined
  private readonly weather: Weather
  private readonly smoke: Smoke
  private readonly cars: Array<Cars>
  private readonly crowds: Array<{ list: Array<Walker> }>
  private readonly ways: Ways
  constructor(
    level: Level,
    material: Material,
    u: Uniforms,
    weather: Weather,
    smoke: Smoke,
    cars: Array<Cars>,
    crowds: Array<{ list: Array<Walker> }>,
    ways: Ways,
  ) {
    this.weather = weather
    this.smoke = smoke
    this.cars = cars
    this.crowds = crowds
    this.ways = ways
    this.blades = new InstancedMesh(blade(), material, PLOWS)
    const flying = level.places.filter((p) => p.flag)
    if (flying.length !== 0) {
      const cloth = moverMaterial(u)
      cloth.side = DoubleSide
      this.cloth = flagCloth(flying.map((p) => must(p.flag, 'flag')[1]))
      const cloth_ = this.cloth.g.getAttribute('position')
      if (cloth_ instanceof BufferAttribute) {
        cloth_.setUsage(DynamicDrawUsage)
      }
      this.flags = new Mesh(this.cloth.g, cloth)
      this.poles = flying.map((p, i) => ({ x: p.x, y: p.y, z: must(p.flag, 'flag')[0] - 0.45, beat: i * 2.399 }))
    }
    if (level.runway) {
      const { a, b, z, side } = level.runway
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
      const l = or(Math.hypot(dx, dy), 1)
      // Beside the runway, on the terminal's side, near the end where they come in.
      this.at = { x: a[0] + (dx / l) * 9 + side[0] * 2.1, y: a[1] + (dy / l) * 9 + side[1] * 2.1, z: z + 1.7 }
      this.sock = new InstancedMesh(sock(), material, 1)
      this.pole = new InstancedMesh(
        paint(slab(0, 0, -1.75, 0.05, 0.05, 0.04, 0.04, 1.8, '#e6e2d6'), '#e6e2d6'),
        material,
        1,
      )
      this.pole.setMatrixAt(0, m_.makeTranslation(this.at.x, this.at.y, this.at.z))
      this.group.add(this.pole)
    }
    for (const m of [this.blades, this.flags, this.sock]) {
      if (m) {
        if (m instanceof InstancedMesh) {
          m.instanceMatrix.setUsage(DynamicDrawUsage)
        }
        m.frustumCulled = false
        m.castShadow = true
        m.receiveShadow = true
        this.group.add(m)
      }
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
        const w = list[i]!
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
    if (lying) {
      for (const { list } of this.cars) {
        for (const v of list) {
          if (n >= PLOWS) {
            break
          }
          if (v.kind !== 'lorry' || v.state === 'off' || v.state === 'parked' || v.z < -900) {
            continue
          }
          const a = (this.air = weather.at(v.x, v.y, this.air))
          if (Math.max(a.white, a.sand, a.swarf) < 0.22) {
            continue
          }
          const o = Wheels.at(v, alpha, o_)
          const [c, s] = [Math.cos(o.h), Math.sin(o.h)]
          const front = v.len / 2 + 0.05
          q_.setFromAxisAngle(Z, o.h)
          if (Math.abs(o.p) > 0.004) {
            q_.multiply(q2_.setFromAxisAngle(Y, -o.p))
          }
          this.blades.setMatrixAt(
            n++,
            m_.compose(
              p_.set(o.x + c * front, o.y + s * front, o.z + 0.03 + Math.sin(o.p) * front),
              q_,
              s_.setScalar(1),
            ),
          )
          if (dt !== 0 && v.v > 0.05 && (this.frame + v.id) % 3 === 0 && a.white > 0.1) {
            this.ways.plow(p_.x, p_.y)
          }
          if (dt !== 0 && v.v > 0.15 && (this.frame + v.id) % 5 === 0 && eye.distanceTo(p_) < 70) {
            const color = a.white >= a.sand && a.white >= a.swarf ? '#f4f8fc' : a.sand > a.swarf ? '#d9b27c' : '#c9d3da'
            smoke.puff(
              p_.x + s * 0.2,
              p_.y - c * 0.2,
              p_.z + 0.06,
              color,
              0.2,
              0.9,
              s * 0.8 + c * v.v * 0.4,
              -c * 0.8 + s * v.v * 0.4,
              0.45,
            )
          }
        }
      }
    }
    if (n !== 0 || this.blades.count !== 0) {
      this.blades.instanceMatrix.needsUpdate = true
    }
    this.blades.count = n
    this.blades.visible = n > 0
    if (!this.flags && !this.sock) {
      return
    }
    this.sway += dt * (1.5 + gale.z * 9)
    const heading = Math.atan2(gale.y, gale.x)
    const lift = 1 - Math.exp(-gale.z * 5)
    if (this.cloth) {
      const { g, rest, n } = this.cloth
      const p = g.getAttribute('position')
      this.poles.forEach((o, f) => {
        // Every one catches its own gusts, a little sooner or later than the next.
        const gust = Math.sin(this.sway * 0.23 + o.beat * 1.7) * Math.sin(this.sway * 0.11 + o.beat)
        const up = Math.min(1, Math.max(0, lift + gust * 0.22 * (0.3 + lift)))
        const way = heading + Math.sin(this.sway * 0.31 + o.beat) * 0.16
        const [c, s] = [Math.cos(way), Math.sin(way)]
        const time = this.sway * (0.92 + (f % 5) * 0.04) + o.beat
        for (let i = 0; i < n; i++) {
          const [u, v] = [rest[i * 3]! + 0.55, rest[i * 3 + 1]!]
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
      q_.setFromAxisAngle(Z, heading + Math.sin(this.sway * 0.4) * 0.1).multiply(
        q2_.setFromAxisAngle(Y, 1.3 * (1 - lift) + Math.sin(this.sway * 0.9) * 0.06),
      )
      this.sock.setMatrixAt(0, m_.compose(p_.set(this.at.x, this.at.y, this.at.z), q_, s_.setScalar(1)))
      this.sock.instanceMatrix.needsUpdate = true
    }
  }
}
const o_ = { x: 0, y: 0, z: 0, h: 0, p: 0 }
