/** Things that move by themselves in the town: smoke and steam, trains, machines, racers and hangers. */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LatheGeometry,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three'
import { shine } from '../render/resolve'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Level } from '../plan/build'
import { type P2, Rng } from '../streets/grid'
import { beamGeometry, boxes, paint } from '../render/kit'
import { beamMaterial, type Uniforms } from '../render/shaders'
import { farWagon, gondolaGeometry, jibGeometry, noseGeometry, ringGeometry, wagonGeometry } from '../render/models'
import type { Machine } from '../places/landmarks'
import { byTag, type Dressee, roleOf } from '../people/casts'
import { Crowd, Someone } from '../people/crowd'
import { cumulative, lineSample } from '../streets/roads'
import { hash } from '../sim/geom'
import type { Sim } from '../sim/sim'

const m_ = new Matrix4()
const q_ = new Quaternion()
const p_ = new Vector3()
const s_ = new Vector3(1, 1, 1)
const one_ = new Vector3(1, 1, 1)
const Z = new Vector3(0, 0, 1)
const Y = new Vector3(0, 1, 0)

/** Something that moves by itself every frame. */
export interface Actor {
  update: (dt: number, time: number, night: number) => void
}

// ---------------------------------------------------------------- smoke, steam, spray

/** Soft puffs that rise, drift and fade for ever, all on the GPU. */
export const puffs = (
  list: Array<{
    at: [number, number, number]
    drift: [number, number, number]
    size: number
    life: number
    color: string
    n: number
  }>,
  u: Uniforms,
) => {
  const total = list.reduce((n, p) => n + p.n, 0)
  const g = new PlaneGeometry(1, 1)
  const a = new Float32Array(total * 4)
  const b = new Float32Array(total * 4)
  const c = new Float32Array(total * 4)
  const col = new Color()
  let i = 0
  for (const p of list) {
    for (let k = 0; k < p.n; k++, i++) {
      a.set([...p.at, k / p.n + Math.random() * 0.08], i * 4)
      b.set([...p.drift, p.life], i * 4)
      col.set(p.color)
      c.set([col.r, col.g, col.b, p.size], i * 4)
    }
  }
  g.setAttribute('aA', new InstancedBufferAttribute(a, 4))
  g.setAttribute('aB', new InstancedBufferAttribute(b, 4))
  g.setAttribute('aC', new InstancedBufferAttribute(c, 4))
  const m = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: u.uTime, uGrow: u.uGrow, uGale: u.uGale, light: { value: new Color(1, 1, 1) } },
    vertexShader: `attribute vec4 aA, aB, aC; varying vec2 vU; varying vec4 vC; varying float vR; uniform float uTime, uGrow; uniform vec4 uGale;
      void main(){ vU = uv - .5; float t = fract(uTime / aB.w + aA.w); vR = aA.w * 40.;
        vec3 c = aA.xyz + aB.xyz * t * aB.w + vec3(sin(t * 5. + vR) * .12, cos(t * 4. + vR) * .1, 0.) * t * aC.w * 2. + vec3(uGale.xy * uGale.z * 1.1, 0.) * t * t * aB.w;
        float s = aC.w * (.35 + 1.5 * t);
        vC = vec4(aC.rgb, smoothstep(0., .12, t) * (1. - t) * (1. - t) * smoothstep(2.4, 3., uGrow));
        vec4 mv = modelViewMatrix * vec4(c, 1.); vC.a *= smoothstep(s * .8, s * 2. + .6, -mv.z); mv.xy += vU * s; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vU; varying vec4 vC; varying float vR; uniform vec3 light;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float lump(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
      // Billows: ragged at the edge, a little lighter on top.
      void main(){ float r = length(vU) * 2.; if (r > 1.) discard; float q = lump(vU * 3.4 + vR) * .62 + lump(vU * 7.5 + vR * 1.7) * .38; float a = smoothstep(.95, .1, r + (q - .5) * 1.1) * smoothstep(1., .7, r) * vC.a * .8; if (a < .005) discard; gl_FragColor = vec4(vC.rgb * light * (.92 + .3 * vU.y + .35 * (q - .5)), a); }`,
  })
  const mesh = new InstancedMesh(g, m, Math.max(1, total))
  mesh.count = total
  m_.identity()
  for (let k = 0; k < total; k++) {
    mesh.setMatrixAt(k, m_)
  }
  mesh.frustumCulled = false
  mesh.renderOrder = 6
  return mesh
}

// ---------------------------------------------------------------- train

export class Trains implements Actor {
  group = new Group()
  private readonly at: Array<number>
  private readonly path: Array<P2>
  private readonly len: number
  private readonly wagons: InstancedMesh
  private readonly beam: InstancedMesh<BufferGeometry, MeshBasicMaterial>
  private readonly heads: Array<{ s: number; v: number; wait: number }>
  private readonly stops: Array<number>
  readonly cars = 9
  /** Which station each train is standing at, or -1; and the middle of each train. */
  calls: Array<{ at: number; pos: Vector3; dir: Vector3 }> = []
  onHorn: (x: number, y: number) => void = () => {}
  /** Whose trains these are, and how far between two of its steps we are. Without passengers they keep a timetable of their own. */
  sim: Sim | null = null
  alpha = 1
  pos = new Vector3()
  dir = new Vector3(1, 0, 0)
  readonly z: number
  readonly level: Level
  constructor(loop: Array<P2>, z: number, material: Material, level: Level) {
    this.z = z
    this.level = level
    this.path = [...loop, loop[0]!]
    this.at = cumulative(this.path)
    this.len = this.at[this.at.length - 1]!
    // Up to four; two when they run by themselves.
    this.heads = [0, 0.5, 0.25, 0.75].map((k) => ({ s: 20 + this.len * k, v: 0, wait: 0 }))
    // The middle of the train stops at the middle of the platform.
    this.stops =
      level.stations.length !== 0
        ? level.stations.map((s) => (s.s + 9.5) % this.len)
        : [this.len * 0.08, this.len * 0.45, this.len * 0.76]
    this.calls = this.heads.map(() => ({ at: -1, pos: new Vector3(), dir: new Vector3(1, 0, 0) }))
    const wagon = wagonGeometry()
    const n = this.heads.length * this.cars
    this.wagons = new InstancedMesh(wagon, material, n)
    this.wagons.userData.steps = [wagon, farWagon()]
    const c = new Color()
    for (let i = 0; i < n; i++) {
      this.wagons.setColorAt(i, c.set(['#b63a2e', '#2f6e7e', '#c98a2b', '#4d6b3c'][Math.floor(i / this.cars)]!))
    }
    this.wagons.castShadow = this.wagons.receiveShadow = true
    this.wagons.frustumCulled = false
    this.beam = new InstancedMesh(beamGeometry(7, 2.4), beamMaterial(), this.heads.length)
    this.beam.frustumCulled = false
    this.beam.renderOrder = 4
    this.group.add(this.wagons, this.beam)
    // Two streamlined noses for each train.
    const nose = noseGeometry()
    for (let i = 0; i < this.heads.length; i++) {
      const m = new Mesh(nose, material)
      m.name = 'nose'
      m.castShadow = true
      this.group.add(m)
    }
  }
  /** How far along the first of them is. */
  get front() {
    return this.heads[0]!.s - 0.5
  }
  update(dt: number, _time: number, night: number) {
    this.beam.material.color.setScalar(night * 1.2)
    const o = { x: 0, y: 0, dx: 1, dy: 0 }
    const noses = this.group.children.filter((c) => c.name === 'nose')
    const rail = this.sim?.transit.rail
    this.heads.forEach((h, t) => {
      const real = rail?.trains[t]
      if (rail ? !real : t > 1) {
        for (let i = 0; i < this.cars; i++) {
          this.wagons.setMatrixAt(t * this.cars + i, m_.makeScale(0, 0, 0))
        }
        this.beam.setMatrixAt(t, m_)
        noses[t]!.visible = false
        this.calls[t]!.at = -1
        return
      }
      if (rail && real) {
        const moved = (real.s - real.ps + rail.loop) % rail.loop
        const s = (real.ps + moved * this.alpha) % rail.loop
        if (h.wait > 0 && real.at < 0) {
          this.onHorn(this.pos.x, this.pos.y)
        }
        h.wait = real.at >= 0 ? 1 : 0
        this.calls[t]!.at = real.at
        // Theirs is measured to the very front.
        h.s = (s + this.len) % this.len
      } else {
        // Slow down for stations, wait, go on.
        let near = Infinity
        let which = -1
        this.stops.forEach((s, i) => {
          const d = (s - h.s + this.len) % this.len
          if (d < near) {
            near = d
            which = i
          }
        })
        this.calls[t]!.at = h.wait > 0 ? which : -1
        if (h.wait > 0) {
          h.wait -= dt
          h.v = 0
          if (h.wait <= 0) {
            h.s = (h.s + 0.5) % this.len
            this.onHorn(this.pos.x, this.pos.y)
          }
        } else {
          const want = near < 12 ? Math.max(0.9, near * 1.1) : 13
          h.v += Math.max(-10 * dt, Math.min(3 * dt, want - h.v))
          if (near < 0.25) {
            h.wait = 4
          }
        }
        h.s = (h.s + h.v * dt) % this.len
      }
      for (let i = 0; i < this.cars; i++) {
        const s = (h.s - 1.2 - i * 1.98 + this.len * 2) % this.len
        lineSample(this.path, this.at, (s + 0.55) % this.len, o)
        const fx = o.x
        const fy = o.y
        lineSample(this.path, this.at, (s - 0.55 + this.len) % this.len, o)
        q_.setFromAxisAngle(Z, Math.atan2(fy - o.y, fx - o.x))
        this.wagons.setMatrixAt(
          t * this.cars + i,
          m_.compose(p_.set((fx + o.x) / 2, (fy + o.y) / 2, this.z + 0.12), q_, one_),
        )
        if (i === 4) {
          this.calls[t]!.pos.set((fx + o.x) / 2, (fy + o.y) / 2, this.z + 0.3)
          this.calls[t]!.dir.set(1, 0, 0).applyQuaternion(q_)
        }
        if (i === 0) {
          m_.compose(p_.set((fx + o.x) / 2, (fy + o.y) / 2, this.z + 0.12), q_, one_)
          const nose = noses[t]!
          nose.position.set(0.84, 0, 0).applyMatrix4(m_)
          nose.quaternion.copy(q_)
          if (t === 0) {
            this.pos.copy(nose.position)
            this.dir.set(1, 0, 0).applyQuaternion(q_)
          }
          this.beam.setMatrixAt(t, m_.compose(p_.copy(nose.position).setZ(this.z + 0.14), q_, one_))
        }
      }
    })
    this.wagons.instanceMatrix.needsUpdate = true
    this.beam.instanceMatrix.needsUpdate = true
  }
}

// ---------------------------------------------------------------- boats

// ---------------------------------------------------------------- machines of the landmarks

export class Machines implements Actor {
  group = new Group()
  private readonly steps: Array<(dt: number, time: number, night: number) => void> = []
  /** Where the rocket's flame is, for the smoke; null when it is quiet. */
  flame: Vector3 | null = null
  onLaunch: () => void = () => {}
  launch = () => {}
  /** Where it is seen from. */
  readonly eye = new Vector3()
  private readonly u: Uniforms
  constructor(level: Level, machines: Array<Machine>, material: Material, u: Uniforms) {
    this.u = u
    for (const m of machines) {
      if (m.kind === 'wheel') {
        this.wheel(m, material)
      }
      if (m.kind === 'carousel') {
        this.carousel(m, material)
      }
      if (m.kind === 'rocket') {
        this.rocket(m, material)
      }
      if (m.kind === 'beacon') {
        this.beacon(m)
      }
      if (m.kind === 'crowd') {
        this.crowd(m)
      }
    }
    // Crane jibs.
    const jib = jibGeometry()
    for (const c of level.cranes) {
      const g = new Mesh(jib, material)
      g.position.set(c.x, c.y, c.z + c.h)
      g.castShadow = true
      const phase = c.x * 3.1
      this.steps.push((_, t) => {
        g.rotation.z = Math.sin(t * 0.11 + phase) * 2.2 + phase
      })
      this.group.add(g)
    }
    // Wind turbines.
    const blade = mergeGeometries(
      [0, 1, 2].map((i) =>
        paint(new BoxGeometry(0.16, 0.05, 1).translate(0, 0, 0.5).rotateY((i * Math.PI * 2) / 3), '#f4f4f0'),
      ),
    )
    for (const w of level.turbines) {
      const g = new Mesh(blade, material)
      g.position.set(w.x, w.y - 0.3, w.z)
      g.scale.set(w.s * 0.8, 1, w.s)
      g.castShadow = true
      const v = 0.8 + (w.x % 1)
      const spin = new Group()
      spin.position.copy(g.position)
      g.position.set(0, 0, 0)
      g.scale.setScalar(w.s)
      spin.add(g)
      this.steps.push((_, t) => {
        g.rotation.y = t * v
      })
      this.group.add(spin)
    }
  }
  private wheel(m: Machine, material: Material) {
    const g = new Group()
    g.position.set(m.x, m.y, m.z)
    const parts: Array<BufferGeometry> = []
    for (const y of [-0.5, 0.5]) {
      parts.push(ringGeometry(m.s, 0.06, y, '#e9e4d8'))
      parts.push(ringGeometry(m.s * 0.82, 0.03, y, '#e9e4d8'))
    }
    const colors = ['#ff5a4a', '#ffc64a', '#4ad4ff', '#9dff5a', '#ff7ad0', '#b48bff']
    const n = 18
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      for (const y of [-0.5, 0.5]) {
        parts.push(
          paint(
            new BoxGeometry(0.045, 0.045, m.s)
              .translate(0, 0, m.s / 2)
              .rotateY(a)
              .translate(0, y, 0),
            '#f1ece0',
          ),
        )
        for (let q = 1; q < 6; q++) {
          parts.push(
            paint(
              new BoxGeometry(0.1, 0.05, 0.1)
                .translate(0, 0, (m.s * q) / 5.6)
                .rotateY(a)
                .translate(0, y * 1.08, 0),
              colors[(i + q) % 6]!,
              1.99,
            ),
          )
        }
        parts.push(
          paint(
            new BoxGeometry(0.13, 0.08, 0.13)
              .translate(0, 0, m.s)
              .rotateY(a)
              .translate(0, y * 1.08, 0),
            colors[i % 6]!,
            1.99,
          ),
        )
      }
    }
    const frame = new Mesh(mergeGeometries(parts), material)
    frame.castShadow = true
    g.add(frame)
    const cabin = gondolaGeometry()
    const cabins = new InstancedMesh(cabin, material, n)
    const c = new Color()
    for (let i = 0; i < n; i++) {
      cabins.setColorAt(i, c.set(['#d9553f', '#e3a93c', '#3f8f86', '#5676b8', '#b25a8e'][i % 5]!))
    }
    cabins.castShadow = true
    cabins.frustumCulled = false
    g.add(cabins)
    g.rotation.z = 0.5
    this.steps.push((_, t) => {
      frame.rotation.y = t * 0.12
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + t * 0.12
        cabins.setMatrixAt(
          i,
          m_.compose(
            p_.set(Math.sin(a) * m.s, 0, Math.cos(a) * m.s),
            q_.setFromAxisAngle(Y, Math.sin(t * 1.3 + i) * 0.08),
            one_,
          ),
        )
      }
      cabins.instanceMatrix.needsUpdate = true
    })
    this.group.add(g)
  }
  private carousel(m: Machine, material: Material) {
    const parts = [paint(new CylinderGeometry(1, 1, 0.1, 20).rotateX(Math.PI / 2).translate(0, 0, 0.1), '#f3ead6')]
    for (let i = 0; i < 12; i++) {
      parts.push(
        paint(
          new ConeGeometry(1.15, 0.6, 1, 1, false, (i / 12) * 6.2832, 6.2832 / 12)
            .rotateX(Math.PI / 2)
            .translate(0, 0, 1.35),
          i % 2 !== 0 ? '#f5efe2' : '#d9553f',
          0.35,
        ),
      )
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.2832
      parts.push(
        boxes([
          [Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0.1, 0.035, 0.035, 1, '#e3c06a', 0.6],
          [
            Math.cos(a) * 0.72,
            Math.sin(a) * 0.72,
            0.38 + (i % 2) * 0.18,
            0.13,
            0.22,
            0.14,
            ['#e8e4da', '#7a4a2e', '#3a3d44'][i % 3]!,
          ],
          [Math.cos(a) * 0.98, Math.sin(a) * 0.98, 1.02, 0.09, 0.09, 0.09, '#ffcf6b', 1.99],
        ]),
      )
    }
    const mesh = new Mesh(mergeGeometries(parts), material)
    mesh.position.set(m.x, m.y, m.z)
    mesh.castShadow = true
    this.steps.push((_, t) => {
      mesh.rotation.z = t * 0.9 + m.x
    })
    this.group.add(mesh)
  }
  private rocket(m: Machine, material: Material) {
    const body = new LatheGeometry(
      [
        [0, 0],
        [0.42, 0],
        [0.62, 0.5],
        [0.7, 2.2],
        [0.62, 3.8],
        [0.4, 5],
        [0.14, 5.75],
        [0, 5.95],
      ].map(([x, y]) => new Vector2(x, y)),
      20,
    )
      .rotateX(Math.PI / 2)
      .translate(0, 0, 0.45)
    const fin = (a: number) => paint(new BoxGeometry(0.85, 0.1, 1.5).translate(0.72, 0, 0.85).rotateZ(a), '#c4452f')
    const g = mergeGeometries([
      paint(body, '#f1ece0'),
      fin(0.4),
      fin(2.5),
      fin(4.6),
      paint(new CylinderGeometry(0.71, 0.71, 0.4, 20).rotateX(Math.PI / 2).translate(0, 0, 2.7), '#c4452f'),
      paint(new ConeGeometry(0.33, 0.8, 16).rotateX(Math.PI / 2).translate(0, 0, 6.05), '#c4452f'),
      boxes([[0, -0.66, 3.55, 0.3, 0.12, 0.3, '#ffe1ad', 1.2]]),
    ])
    const ship = new Mesh(g, material)
    ship.castShadow = true
    const fire = new Mesh(
      new ConeGeometry(0.42, 3, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -1.1),
      shine(
        new MeshBasicMaterial({
          color: new Color(6, 2.4, 0.7),
          transparent: true,
          depthWrite: false,
          side: DoubleSide,
        }),
      ),
    )
    ship.add(fire)
    fire.visible = false
    this.group.add(ship)
    let clock = 20
    let state: 'wait' | 'up' | 'gone' | 'down' = 'wait'
    let h = 0
    let v = 0
    this.launch = () => {
      if (state === 'wait') {
        clock = 0
      }
    }
    this.steps.push((dt) => {
      clock -= dt
      if (state === 'wait' && clock < 0) {
        state = 'up'
        v = 0
        this.onLaunch()
      }
      if (state === 'up') {
        v += (h < 3 ? 1.4 : 9) * dt
        h += v * dt
        if (h > 420) {
          state = 'gone'
          clock = 9
        }
      }
      // And it always comes back, tail first, slightly late.
      if (state === 'gone' && clock < 0) {
        state = 'down'
        h = 300
      }
      if (state === 'down') {
        h -= Math.max(0.55, h * 0.42) * dt
        if (h <= 0.02) {
          h = 0
          state = 'wait'
          clock = 48
        }
      }
      fire.visible = state === 'up' || (state === 'down' && h < 160)
      fire.scale.set(1, 1, 0.8 + Math.random() * 0.5)
      ship.visible = state !== 'gone'
      ship.position.set(m.x, m.y, m.z + h)
      if (state === 'up' && h < 2) {
        ship.position.x += (Math.random() - 0.5) * 0.05
      }
      this.flame = fire.visible && h < 130 ? ship.position : null
    })
  }
  private beacon(m: Machine) {
    const g = new ConeGeometry(4.2, 34, 20, 1, true).translate(0, -17, 0).rotateZ(Math.PI / 2)
    const uniforms = { n: { value: 0 } }
    const mat = shine(
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        uniforms,
        vertexShader:
          'varying float vX, vE; void main(){ vX = position.x / 34.; vec4 p = modelViewMatrix * vec4(position, 1.); vec3 q = normalize(normalMatrix * normal); vE = pow(abs(dot(q, normalize(p.xyz))), 2.) * smoothstep(4., 30., -p.z); gl_Position = projectionMatrix * p; }',
        fragmentShader:
          'varying float vX, vE; uniform float n; void main(){ float a = pow(1. - clamp(abs(vX), 0., 1.), 2.2) * .2 * n * vE; gl_FragColor = vec4(vec3(1., .88, .6) * a, 1.); }',
      }),
    )
    const beams = new Group()
    beams.position.set(m.x, m.y, m.z)
    const a = new Mesh(g, mat)
    const b = new Mesh(g, mat)
    b.rotation.z = Math.PI
    beams.add(a, b)
    this.steps.push((dt, _, night) => {
      beams.rotation.z += dt * 0.7
      uniforms.n.value = night
      beams.visible = night > 0.05
    })
    this.group.add(beams)
  }
  /** Where the stands are, if there are any. */
  stand: Machine | null = null
  private crowd(m: Machine) {
    this.stand = m
    // Fans doing the wave, and two teams with no plan.
    const rng = new Rng(4)
    const seats: Array<{ x: number; y: number; z: number; a: number; r: number }> = []
    for (let t = 0; t < 13; t++) {
      const r = m.s * (0.62 + t * 0.031)
      for (let q = 0; q < 64; q++) {
        if (q % 8 !== 0 && rng.chance(0.8)) {
          seats.push({
            x: Math.cos((q / 64) * 6.2832) * r,
            y: Math.sin((q / 64) * 6.2832) * r,
            z: t * (m.step ?? 0.52),
            a: (q / 64) * 6.2832,
            r,
          })
        }
      }
    }
    const all = new Crowd(this.u, this.group)
    const [men, women] = [byTag('he'), byTag('she')]
    const dress = (id: number, cast: number, top: string, legs?: string) => {
      const a: Dressee = {
        id,
        age: 20 + (id % 50),
        role: 'worker',
        title: '',
        now: { what: 'match' },
        trip: null,
      }
      const { ink } = roleOf(a, null, null, 'walk')
      return new Someone(id, cast, { ...ink, top, over: top, legs: legs ?? ink.legs }, 0.94 + 0.12 * hash(id, 41))
    }
    const fans = seats.map((_, i) =>
      dress(
        20000 + i,
        (i % 5 < 3 ? men : women)[Math.floor(hash(i, 3) * (i % 5 < 3 ? men : women).length)]!,
        rng.pick(i % 2 !== 0 ? ['#c4452f', '#e9e2d2', '#d9705c'] : ['#2f6e7e', '#f0e9da', '#5fa0ad']),
      ),
    )
    const sport = byTag('sport he')[0]!
    const team = Array.from({ length: 22 }, (_, i) => ({
      who: dress(21000 + i, sport, i % 2 !== 0 ? '#c4452f' : '#2f6e9e', i % 2 !== 0 ? '#f4f0e6' : '#20304a'),
      x: NaN,
      y: 0,
      h: 0,
      far: 0,
    }))
    const leather = new Mesh(new SphereGeometry(0.022, 12, 8), new MeshBasicMaterial({ color: '#f4f1ea' }))
    this.group.add(leather)
    const ball = new Vector3()
    this.steps.push((dt, t) => {
      const { eye } = this
      const near = Math.hypot(eye.x - m.x, eye.y - m.y, eye.z - m.z) - m.s
      if (near > 190) {
        all.done(false)
        leather.visible = false
        return
      }
      all.begin(t)
      seats.forEach((s, i) => {
        // Up when the wave comes round.
        const wave = Math.max(0, Math.sin(s.a - t * 1.5)) ** 14
        const [x, y, z] = [m.x + s.x, m.y + s.y, m.z + s.z]
        const o = fans[i]!
        o.go(dt, t, 0, 0, s.a, wave > 0.25 ? 'cheer' : 'fan', 'walk')
        all.put(o, x, y, z - 0.05 + wave * 0.05, s.a + Math.PI, Math.hypot(eye.x - x, eye.y - y, eye.z - z))
      })
      ball.set(Math.sin(t * 0.37) * 2.1 + Math.sin(t * 1.3) * 0.4, Math.sin(t * 0.53 + 1) * 1.4, 0)
      team.forEach((o, i) => {
        const hx = (((i >> 1) % 4) - 1.5) * 1.1 * (i % 2 !== 0 ? 1 : -1) + (i % 2 !== 0 ? 0.4 : -0.4)
        const hy = ((i >> 1) / 11 - 0.5) * 3
        const pull = i % 11 < 3 ? 0.75 : 0.28
        const x = m.x + hx + (ball.x - hx) * pull + Math.sin(t * 0.9 + i * 2) * 0.24
        const y = m.y + hy + (ball.y - hy) * pull + Math.cos(t * 0.8 + i * 3) * 0.22
        const gone = !Number.isNaN(o.x) ? Math.hypot(x - o.x, y - o.y) : 0
        const v = dt > 0 ? Math.min(1.2, gone / dt) : 0
        // They look where they run, or at the ball.
        const to = v > 0.12 ? Math.atan2(y - o.y, x - o.x) : Math.atan2(m.y + ball.y - y, m.x + ball.x - x)
        o.h += Math.atan2(Math.sin(to - o.h), Math.cos(to - o.h)) * Math.min(1, dt * 7)
        Object.assign(o, { x, y, far: o.far + gone })
        o.who.go(dt, t, o.far, v, o.h, 'wait', v > 0.45 ? 'run' : 'brisk')
        all.put(o.who, x, y, m.z - 0.46, o.h, Math.hypot(eye.x - x, eye.y - y, eye.z - m.z))
      })
      all.done(near < 40)
      leather.visible = true
      leather.position.set(m.x + ball.x, m.y + ball.y, m.z - 0.44 + Math.abs(Math.sin(t * 3)) * 0.12)
    })
  }
  update(dt: number, time: number, night: number) {
    for (const s of this.steps) {
      s(dt, time, night)
    }
  }
}

/** Cabins on walls, trains through holes, bats, the inspection cradle, and an airship that is always about to leave. */
/** Eight cars round the track, for ever. The one in front changes; nobody keeps score. */
export class Racers implements Actor {
  mesh: InstancedMesh
  private readonly at: Array<number>
  private readonly path: Array<P2>
  private readonly cars: Array<{ s: number; v: number; side: number }>
  private readonly o = { x: 0, y: 0, dx: 0, dy: 0 }
  readonly circuit: NonNullable<Level['circuit']>
  constructor(circuit: NonNullable<Level['circuit']>, material: Material) {
    this.circuit = circuit
    this.path = [...circuit.path, circuit.path[0]!]
    this.at = cumulative(this.path)
    const car = boxes([
      [0, 0, 0.05, 0.62, 0.13, 0.09, '#ffffff'],
      [0.3, 0, 0.04, 0.2, 0.08, 0.06, '#ffffff'],
      [0.4, 0, 0.03, 0.06, 0.3, 0.02, '#22272c'],
      [-0.06, 0, 0.05, 0.3, 0.24, 0.07, '#ffffff'],
      [-0.31, 0, 0.18, 0.08, 0.27, 0.02, '#22272c'],
      [-0.31, 0, 0.1, 0.03, 0.03, 0.08, '#22272c'],
      [0.04, 0, 0.13, 0.1, 0.07, 0.06, '#e8e2d4'],
      ...(
        [
          [0.24, 0.14],
          [0.24, -0.14],
          [-0.24, 0.14],
          [-0.24, -0.14],
        ] as const
      ).map(([x, y]): [number, number, number, number, number, number, string] => [
        x,
        y,
        0,
        0.13,
        0.07,
        0.13,
        '#17191c',
      ]),
      [-0.36, 0, 0.09, 0.02, 0.05, 0.04, '#ff3b30', 1.9],
    ])
    const colors = ['#a83a30', '#2f5f96', '#d2a348', '#3f7d5a', '#e4e1d9', '#c0703c', '#4a5158', '#7a4a8c']
    this.mesh = new InstancedMesh(car, material, colors.length)
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    this.cars = colors.map((c, i) => {
      this.mesh.setColorAt(i, new Color(c))
      return { s: -i * 1.1, v: 6.4 + ((i * 37) % 9) * 0.09, side: i % 2 !== 0 ? 0.28 : -0.28 }
    })
  }
  update(dt: number, time: number) {
    const len = this.at[this.at.length - 1]!
    this.cars.forEach((c, i) => {
      const s = ((c.s % len) + len) % len
      const a = lineSample(this.path, this.at, s, this.o)
      const [dx, dy] = [a.dx, a.dy]
      const b = lineSample(this.path, this.at, (s + 2.4) % len, { x: 0, y: 0, dx: 0, dy: 0 })
      // Off the throttle for a bend.
      const bend = 1 - Math.max(0, dx * b.dx + dy * b.dy)
      c.s += c.v * (1 + 0.12 * Math.sin(time * 0.31 + i * 2.1)) * Math.max(0.42, 1 - bend * 2.2) * dt
      const side = c.side + Math.sin(time * 0.6 + i) * 0.12
      this.mesh.setMatrixAt(
        i,
        m_.compose(
          p_.set(this.o.x - dy * side, this.o.y + dx * side, this.circuit.z),
          q_.setFromAxisAngle(Z, Math.atan2(dy, dx)),
          one_,
        ),
      )
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

export class Hangers implements Actor {
  group = new Group()
  private readonly steps: Array<(t: number, night: number) => void> = []
  /** Where each shuttle is now, for clicking and following. */
  shuttles: Array<{ p: Vector3; d: Vector3; name?: string | undefined }> = []
  cabins: Array<Vector3> = []
  /** How far up each cabin is, 0 to 1, when somebody else runs the lifts. */
  run: ((lift: number) => number | undefined) | null = null
  constructor(level: Level, material: Material) {
    const smooth = (t: number) => t * t * (3 - 2 * t)
    if (level.lifts.length !== 0) {
      const cabin = boxes([
        [0, -0.52, 0, 0.76, 0.78, 0.05, '#27474e'],
        [0, -0.52, 0.05, 0.7, 0.72, 0.16, '#8b3f30'],
        [0, -0.52, 0.21, 0.68, 0.7, 0.36, '#c9b48c', 0.5],
        [0, -0.52, 0.57, 0.8, 0.82, 0.05, '#27474e'],
        [0, -0.52, 0.62, 0.56, 0.58, 0.05, '#3a565c'],
        ...[-0.35, 0, 0.35].flatMap((u): Array<[number, number, number, number, number, number, string]> => [
          [u, -0.88, 0.05, 0.035, 0.035, 0.54, '#d6b25e'],
          [u, -0.16, 0.05, 0.035, 0.035, 0.54, '#d6b25e'],
        ]),
        [0, -0.52, 0.5, 0.2, 0.2, 0.03, '#fff0d0', 1.9],
        [0, -0.08, -0.02, 0.86, 0.07, 0.8, '#3a4046'],
      ])
      const mesh = new InstancedMesh(cabin, material, level.lifts.length)
      mesh.castShadow = true
      mesh.frustumCulled = false
      this.group.add(mesh)
      this.cabins = level.lifts.map((l) => new Vector3(l.x, l.y, l.low))
      this.steps.push((t) => {
        level.lifts.forEach((l, i) => {
          const run = 3 + (l.high - l.low) / 2.4
          const c = ((t + i * 3.7) / run) % 4
          const k = this.run?.(i) ?? (c < 1 ? 0 : c < 2 ? smooth(c - 1) : c < 3 ? 1 : 1 - smooth(c - 3))
          this.cabins[i]!.set(l.x + l.nx * 0.5, l.y + l.ny * 0.5, l.low + (l.high - l.low) * k)
          mesh.setMatrixAt(
            i,
            m_.compose(
              p_.set(l.x, l.y, this.cabins[i]!.z),
              q_.setFromAxisAngle(Z, Math.atan2(l.ny, l.nx) + Math.PI / 2),
              one_,
            ),
          )
        })
        mesh.instanceMatrix.needsUpdate = true
      })
    }
    const wagon = boxes([
      [0, 0, 0.1, 1.6, 0.5, 0.08, '#2f3338'],
      [0, 0, 0.16, 1.6, 0.5, 0.17, '#8b3f30'],
      [0, 0, 0.33, 1.58, 0.49, 0.03, '#d6b25e'],
      [0, 0, 0.36, 1.56, 0.465, 0.2, '#3a4a52', 0.5],
      ...[-0.78, -0.39, 0, 0.39, 0.78].map((u): [number, number, number, number, number, number, string] => [
        u,
        0,
        0.34,
        0.06,
        0.49,
        0.24,
        '#e4ddcf',
      ]),
      [0, 0, 0.57, 1.6, 0.5, 0.04, '#e4ddcf'],
      [0, 0, 0.61, 1.5, 0.36, 0.04, '#a9a69d'],
      ...[-0.62, -0.42, 0.42, 0.62].map((u): [number, number, number, number, number, number, string] => [
        u,
        0,
        0,
        0.13,
        0.42,
        0.13,
        '#1a1c1f',
      ]),
      [0.81, 0.15, 0.2, 0.03, 0.07, 0.06, '#fff4d6', 1.9],
      [0.81, -0.15, 0.2, 0.03, 0.07, 0.06, '#fff4d6', 1.9],
    ])
    level.shuttles.forEach((s, i) => {
      const n = s.cars ?? 3
      const mesh = new InstancedMesh(wagon, material, n)
      mesh.castShadow = true
      mesh.frustumCulled = false
      this.group.add(mesh)
      const d = s.b.clone().sub(s.a)
      const len = d.length()
      d.divideScalar(len)
      // Round, then up the slope. The shortest turn from east to west goes by way of upside down.
      const turn = new Quaternion()
        .setFromAxisAngle(Z, Math.atan2(d.y, d.x))
        .multiply(q_.setFromAxisAngle(Y, -Math.asin(d.z)))
      const k = Math.min(1, s.r / 0.62)
      const me = { p: new Vector3(), d: d.clone(), name: s.name }
      this.shuttles.push(me)
      const size = new Vector3(k, k, k)
      this.steps.push((t) => {
        const run = 5 + len / 5
        const c = ((t + i * 9) / run) % 4
        const at = c < 1 ? 0 : c < 2 ? smooth(c - 1) : c < 3 ? 1 : 1 - smooth(c - 3)
        const head = 1.4 * k + (n - 1) * 1.7 * k + (len - 2.6 * k - (n - 1) * 1.7 * k) * at
        me.d.copy(d).multiplyScalar(c < 2 ? 1 : -1)
        me.p.copy(s.a).addScaledVector(d, head)
        // Level on the platforms outside, on a slope only if the hole is.
        for (let q = 0; q < n; q++) {
          const at = head - q * 1.7 * k
          mesh.setMatrixAt(
            q,
            m_.compose(
              p_
                .copy(s.a)
                .addScaledVector(d, at)
                .setZ(s.a.z + (s.b.z - s.a.z) * Math.min(1, Math.max(0, (at - s.into) / (s.outof - s.into))) + 0.05),
              turn,
              size,
            ),
          )
        }
        mesh.instanceMatrix.needsUpdate = true
      })
    })
    if (level.gantry) {
      const g = level.gantry
      const cradle = new Mesh(
        boxes([
          [0, 0, -0.45, 0.9, 1.9, 0.16, '#b9883a'],
          [0, 0, -2.9, 1.5, 0.9, 0.08, '#b9883a'],
          [-0.7, 0, -2.8, 0.04, 0.9, 0.4, '#b9883a'],
          [0.7, 0, -2.8, 0.04, 0.9, 0.4, '#b9883a'],
          [-0.7, 0, -2.8, 0.03, 0.03, 2.4, '#4d545e'],
          [0.7, 0, -2.8, 0.03, 0.03, 2.4, '#4d545e'],
          [0.2, 0.1, -2.8, 0.13, 0.13, 0.3, '#2f3a55'],
          [0.2, 0.1, -2.5, 0.12, 0.12, 0.12, '#ffcf3a', 0.4],
          [-0.3, -0.1, -2.8, 0.13, 0.13, 0.3, '#ff7a1a'],
          [-0.3, -0.1, -2.5, 0.12, 0.12, 0.12, '#ffffff'],
          [0, 0, -3, 0.3, 0.3, 0.1, '#fff0c8', 1.9],
        ]),
        material,
      )
      const along = Math.atan2(g.b[1] - g.a[1], g.b[0] - g.a[0])
      cradle.rotation.z = along
      this.group.add(cradle)
      this.steps.push((t) => {
        const k = 0.5 + 0.46 * Math.sin(t * 0.07)
        cradle.position.set(g.a[0] + (g.b[0] - g.a[0]) * k, g.a[1] + (g.b[1] - g.a[1]) * k, g.a[2])
      })
    }
    if (level.dock) {
      const { x, y, z, angle } = level.dock
      const ship = new Mesh(
        mergeGeometries([
          paint(new SphereGeometry(1.5, 14, 10).scale(2.6, 1, 1), '#d9cba8'),
          paint(new SphereGeometry(1.52, 14, 10, 0, 6.2832, 1.2, 0.7).rotateX(Math.PI / 2).scale(2.6, 1, 1), '#8b3f30'),
          boxes([
            [0, 0, -2.05, 1.9, 0.6, 0.2, '#6a4a32'],
            [0, 0, -1.85, 1.8, 0.64, 0.24, '#8d6c46', 0.5],
            ...[-0.9, -0.54, -0.18, 0.18, 0.54, 0.9].map(
              (u): [number, number, number, number, number, number, string] => [
                u,
                0,
                -1.87,
                0.05,
                0.68,
                0.3,
                '#e4ddcf',
              ],
            ),
            [0, 0, -1.61, 2, 0.74, 0.07, '#6a4a32'],
            ...[-0.7, 0.7].map((u): [number, number, number, number, number, number, string] => [
              u,
              0,
              -1.55,
              0.04,
              0.04,
              0.7,
              '#3a4046',
            ]),
            [-3.4, 0, -0.9, 0.9, 0.07, 1.9, '#8b3f30'],
            [-3.4, 0, -0.05, 0.9, 2.5, 0.07, '#8b3f30'],
            ...[-0.9, 0.9].map((v): [number, number, number, number, number, number, string] => [
              -1.6,
              v,
              -1.4,
              0.5,
              0.2,
              0.2,
              '#3a4046',
            ]),
          ]),
        ]),
        material,
      )
      ship.castShadow = true
      this.group.add(ship)
      this.steps.push((t) => {
        const a = angle + Math.sin(t * 0.13) * 0.12
        ship.position.set(x + Math.cos(a) * 4.4, y + Math.sin(a) * 4.4, z + 0.3 + Math.sin(t * 0.5) * 0.14)
        ship.rotation.set(0, 0, a + Math.PI)
      })
    }
    if (level.bats.length !== 0) {
      const g = new BufferGeometry()
      g.setAttribute(
        'position',
        new BufferAttribute(
          new Float32Array([0.12, 0, 0, -0.08, 0, 0, 0, 0.34, 0.03, 0.12, 0, 0, 0, -0.34, 0.03, -0.08, 0, 0]),
          3,
        ),
      )
      const mesh = new InstancedMesh(
        g,
        new MeshBasicMaterial({ color: '#1a1622', side: DoubleSide }),
        level.bats.length * 14,
      )
      mesh.frustumCulled = false
      this.group.add(mesh)
      // Asleep by day, which is to say hanging upside down. They are bats. They are allowed.
      this.steps.push((t, night) => {
        let i = 0
        for (const [q, b] of level.bats.entries()) {
          for (let k = 0; k < 14; k++, i++) {
            const a = t * (1.1 + (k % 5) * 0.13) + k * 1.7 + q
            const r = night > 0.3 ? (2 + (k % 4) + Math.sin(t * 0.9 + k)) * (b.room / 6) : 0.3 + (k % 4) * 0.25
            const flap = 0.5 + 0.5 * Math.sin(t * 17 + k * 2)
            if (night > 0.3) {
              mesh.setMatrixAt(
                i,
                m_.compose(
                  p_.set(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r, b.z + Math.sin(t * 1.3 + k) * 1.2),
                  q_.setFromAxisAngle(Z, a + 1.57),
                  s_.set(1, 0.35 + flap, 1),
                ),
              )
            } else {
              mesh.setMatrixAt(
                i,
                m_.compose(
                  p_.set(b.x + Math.cos(k * 2.4) * r, b.y + Math.sin(k * 2.4) * r, b.z + b.roost),
                  q_.setFromAxisAngle(Y, 1.57),
                  s_.set(1.2, 0.35, 1),
                ),
              )
            }
          }
        }
        mesh.instanceMatrix.needsUpdate = true
        s_.set(1, 1, 1)
      })
    }
  }
  update(_dt: number, time: number, night: number) {
    for (const s of this.steps) {
      s(time, night)
    }
  }
}
