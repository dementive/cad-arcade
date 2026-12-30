/* The fleet: every craft that can be in the sky, made by name the first time it is asked for, and the `Squad` that draws many of one kind at once. The models themselves are in `craft-*.ts`. */
import { must } from '../../../core/must'
import { Color, DynamicDrawUsage, Group, InstancedMesh, type Material, Matrix4, Quaternion, Vector3 } from 'three'
import { type Lie, turned } from './routes'
import { bush, commuter, dart, freighter, jetlet, jumbo, propliner } from './craft-airliners'
import {
  carpet,
  cutter,
  deer,
  dragon,
  flapper,
  kiteOf,
  paper,
  rocketeer,
  sleigh,
  spark,
  station,
  witch,
} from './craft-fables'
import { FLEET, airship, crate, house, lantern, sonde } from './craft-floaters'
import {
  biplane,
  bomber,
  chaser,
  diver,
  duster,
  goose,
  hang,
  jet,
  mail,
  para,
  sailplane,
  seaplane,
  trike,
  triplane,
  walker,
} from './craft-light'
import type { Geo, Model, Moving } from './craft-parts'
import { crane, drone, gyro, news, parcel, police, probe, rescue } from './craft-rotors'

export const CRAFT = {
  cutter,
  jumbo,
  commuter,
  freighter,
  jetlet,
  propliner,
  dart,
  bush,
  biplane,
  walker,
  triplane,
  duster,
  jet,
  mail,
  seaplane,
  bomber,
  chaser,
  sailplane,
  hang,
  trike,
  goose,
  police,
  news,
  rescue,
  crane,
  gyro,
  probe,
  airship,
  house,
  sonde,
  crate,
  lantern,
  witch,
  sleigh,
  deer,
  dragon,
  flapper,
  paper,
  rocketeer,
  station,
  spark,
  diver,
  courier: () => drone('#e07a3f'),
  lead: () => deer(true),
  carpet: (): Model => ({ size: 0.9, body: carpet() }),
  parcel: (): Model => ({ size: 0.2, body: parcel() }),
  paraA: () => para('#e2553a', '#f7f4ea'),
  paraB: () => para('#3f8fc4', '#f0c64a'),
  paraC: () => para('#7fb84a', '#f7f4ea'),
  canopy: () => para('#d9342b', '#f7f4ea'),
  kite0: () => kiteOf(0),
  kite1: () => kiteOf(1),
  kite2: () => kiteOf(2),
  kite3: () => kiteOf(3),
  ...Object.fromEntries(FLEET.map((f, i) => [`balloon${i}`, f])),
} satisfies Record<string, () => Model>

const m_ = new Matrix4()
const p_ = new Matrix4()
const q_ = new Quaternion()
const v_ = new Vector3()
const s_ = new Vector3()
const c_ = new Color()
const AXES = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) }

/** So many of one model, with everything on them that turns. */
export class Squad {
  group = new Group()
  body: InstancedMesh
  private readonly parts: Array<{ mesh: InstancedMesh; of: Moving }> = []
  readonly model: Model
  readonly n: number
  constructor(model: Model, n: number, material: Material, colors?: Array<string>) {
    this.model = model
    this.n = n
    const mesh = (g: Geo, k: number) => {
      const m = new InstancedMesh(g, material, k)
      m.instanceMatrix.setUsage(DynamicDrawUsage)
      m.frustumCulled = false
      m.castShadow = true
      for (let i = 0; i < k; i++) {
        m.setMatrixAt(i, m_.makeScale(0, 0, 0))
      }
      this.group.add(m)
      return m
    }
    this.body = mesh(model.body, n)
    // Always, so that all of them share one program.
    for (let i = 0; i < n; i++) {
      this.body.setColorAt(i, c_.set(colors?.[i % colors.length] ?? '#ffffff'))
    }
    for (const of of model.parts ?? []) {
      const m = mesh(of.geo, n * of.at.length)
      for (let i = 0; i < m.count; i++) {
        m.setColorAt(i, c_.set('#ffffff'))
      }
      this.parts.push({ mesh: m, of })
    }
  }
  /** `t` turns what turns. */
  set(i: number, l: Lie, size: number, t: number) {
    this.put(i, v_.set(l.x, l.y, l.z), turned(l, q_), size, t)
  }
  put(i: number, p: Vector3, q: Quaternion, size: number, t: number) {
    m_.compose(p, q, s_.setScalar(Math.max(1e-4, size)))
    this.body.setMatrixAt(i, m_)
    this.body.instanceMatrix.needsUpdate = true
    for (const { mesh, of } of this.parts) {
      of.at.forEach((at, k) => {
        const id = i * of.at.length + k
        const a = of.swing ? of.swing(t, id) : t * (of.spin ?? 0) * 6.2832 + k * 1.3
        p_.makeRotationAxis(AXES[of.axis], a).setPosition(at[0], at[1], at[2])
        mesh.setMatrixAt(id, p_.premultiply(m_))
      })
      mesh.instanceMatrix.needsUpdate = true
    }
  }
  paint(i: number, c: string) {
    this.body.setColorAt(i, c_.set(c))
    must(this.body.instanceColor, 'instanceColor').needsUpdate = true
  }
  dispose() {
    for (const o of this.group.children) {
      if (o instanceof InstancedMesh) {
        o.dispose()
      }
    }
  }
}
export const isCraft = (name: string): name is keyof typeof CRAFT => name in CRAFT
