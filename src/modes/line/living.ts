import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  LinearFilter,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Quaternion,
  RGBAFormat,
  ShaderMaterial,
  AdditiveBlending,
  UnsignedByteType,
  Vector3,
} from 'three'
import type { Crowd } from './aliens'
import { rng } from './base'
import { INSIDE } from './lay'
import { clamp, stand, TAU, V } from './kit'
import type { Road } from './ground'
import { LIVES } from './tables'
import type { Route } from './route'
import { STEP } from './route'
import type { Event, Sim } from './sim'

/* What lives on the road as it is drawn: heat, frost and slime where things happened, lights, and the crystals and cables at its edges. */

const CALM_A = new Color('#14d8c4')
const CALM_B = new Color('#2aa6f0')
const HOT_A = new Color('#a3240c')
const HOT_B = new Color('#d8480c')
const MOTES = 260
const q_ = new Quaternion()
const q2_ = new Quaternion()
const v_ = new Vector3()
const w_ = new Vector3()
const s_ = new Vector3()

interface Shock {
  x: number
  y: number
  speed: number
  dir: number
  fade: number
  sparks: boolean
  color: Color
  slot: number
}
interface Mote {
  p: Vector3
  v: Vector3
  life: number
  max: number
  size: number
  color: Color
  alpha: number
  pull: number
  grow: number
  g: number
}

/**
 * What lives on the road: where things have happened (heat, frost, steps, slime, the jump of a big one), lights that run along it, the
 * crystals, cables and barriers at its edges, and the fine things in the air over it. Everything about the road itself is in one small
 * data texture, one row of samples with a few numbers each, read by the road's one material.
 */
type Layers = [Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array]
const layers = (n: number): Layers => [
  new Float32Array(n),
  new Float32Array(n),
  new Float32Array(n),
  new Float32Array(n),
  new Float32Array(n),
  new Float32Array(n),
]

export class Living {
  readonly root = new Group()
  private readonly count: number
  /** heat, frost, step, slime, jump, char. */
  private readonly d = layers(0)
  private readonly bytes: Uint8Array
  private readonly tex: DataTexture
  private shocks: Array<Shock> = []
  private mood = 0
  private danger = 0
  private phase = 0
  private readonly junk: Array<{ dispose: () => void }> = []
  private readonly motes: Array<Mote> = Array.from({ length: MOTES }, () => ({
    p: new Vector3(),
    v: new Vector3(),
    life: 0,
    max: 1,
    size: 1,
    color: new Color(),
    alpha: 1,
    pull: 0,
    grow: 0,
    g: 0,
  }))
  private next = 0
  private readonly iP: InstancedBufferAttribute
  private readonly iC: InstancedBufferAttribute
  private readonly iPData = new Float32Array(MOTES * 4)
  private readonly iCData = new Float32Array(MOTES * 4)
  private readonly spriteGeometry = new InstancedBufferGeometry()
  private readonly sprites: Mesh
  private readonly crystals: Array<{ p: Vector3; side: number; i: number }> = []
  private readonly vents: Array<{ p: Vector3; n: Vector3; i: number; hot: boolean }> = []
  private arcClock = 0
  private readonly spawnAcc = [0, 0, 0, 0]
  private readonly props: Array<InstancedMesh> = []
  /** Where the camera looks at, for fine things only where somebody can see them. */
  seen: Uint8Array = new Uint8Array(0)
  arc: (a: Vector3, b: Vector3, up: Vector3, color: Color) => void = () => {}

  readonly route: Route
  readonly road: Road
  readonly crowd: Crowd
  constructor(route: Route, road: Road, crowd: Crowd) {
    this.route = route
    this.road = road
    this.crowd = crowd
    this.count = route.count
    this.d = layers(this.count)
    this.bytes = new Uint8Array(this.count * 8)
    this.tex = new DataTexture(this.bytes, this.count, 2, RGBAFormat, UnsignedByteType)
    this.tex.minFilter = this.tex.magFilter = LinearFilter
    this.tex.unpackAlignment = 1
    this.tex.needsUpdate = true
    this.junk.push(this.tex)
    this.place()
    // The fine things in the air: one sprite each, soft and additive.
    const quad = new PlaneGeometry(2, 2)
    const g = this.spriteGeometry
    g.index = quad.index
    g.setAttribute('position', quad.getAttribute('position'))
    this.iP = new InstancedBufferAttribute(this.iPData, 4).setUsage(DynamicDrawUsage)
    this.iC = new InstancedBufferAttribute(this.iCData, 4).setUsage(DynamicDrawUsage)
    g.setAttribute('iP', this.iP)
    g.setAttribute('iC', this.iC)
    g.instanceCount = 0
    const m = new ShaderMaterial({
      vertexShader:
        'attribute vec4 iP, iC; varying vec4 vC; varying vec2 vU; void main(){ vU = position.xy; vC = iC; vec4 c = viewMatrix * vec4(iP.xyz, 1.); c.xy += position.xy * iP.w; gl_Position = projectionMatrix * c; }',
      fragmentShader:
        'varying vec4 vC; varying vec2 vU; void main(){ float r = length(vU); float g = exp(-r * r * 4.5) * (1. - smoothstep(.85, 1., r)) + .5 * exp(-r * r * 30.); gl_FragColor = vec4(vC.rgb * g * vC.a, 1.); }',
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    })
    this.sprites = new Mesh(g, m)
    this.sprites.frustumCulled = false
    this.sprites.renderOrder = 11
    this.root.add(this.sprites)
    this.junk.push(quad, g, m)
  }

  /** From now on this is the road that is drawn. */
  take() {
    const u = this.road.uniforms
    u.uLive.value = this.tex
    u.uMood.value = this.mood
    for (const s of u.uShock.value) {
      s.set(-99, 0, 0, 1)
    }
  }

  /** Crystals where it is grown, cables and boxes where it is a machine, barriers where it burns. */
  private place() {
    const { route, road } = this
    const { u, count } = route
    const rand = rng(Math.round(route.length * 100) + count)
    const ok = (i: number) => route.bed[i] !== INSIDE
    const crystal = new ConeGeometry(0.5, 1.7, 5).rotateX(Math.PI / 2).translate(0, 0, 0.8)
    const cable = new CylinderGeometry(1, 1, 1, 6).rotateZ(Math.PI / 2)
    const block = new BoxGeometry(1, 1, 1).translate(0, 0, 0.5)
    type Item = { m: Matrix4; k: number; ph: number; glow: number; s: number }
    const lists: Array<Array<Item>> = [[], [], []]
    const A = V()
    const push = (
      list: number,
      p: Vector3,
      i: number,
      along: number,
      _up: number,
      scale: Vector3,
      side: number,
      tilt = 0,
      k = 0,
      glow = 1,
    ) => {
      stand(route.n[i]!, route.t[i]!, q_)
      if (tilt !== 0) {
        q_.multiply(q2_.setFromAxisAngle(V(1, 0, 0), tilt * side))
      }
      if (along !== 0) {
        q_.multiply(q2_.setFromAxisAngle(V(0, 0, 1), along))
      }
      lists[list]!.push({
        m: new Matrix4().compose(p, q_.clone(), scale),
        k,
        ph: rand(),
        glow,
        s: (i * STEP) / route.length,
      })
    }
    const sides = [-1, 1]
    for (const side of sides) {
      let s = 0.9 + rand() * 1.5
      while (s < route.length - 1.5) {
        const i = Math.min(count - 2, Math.round(s / STEP))
        const far = i / count
        const org = 1 - clamp((far - 0.1) / 0.24)
        const scor = clamp((far - 0.58) / 0.28)
        const mach = 1 - org - scor
        if (ok(i) && s > 1.6 && s < route.length - 2.6) {
          road.edge(i, side, A, 1 + (rand() < 0.5 ? 1 : 0))
          // Little crystals in the grown part, burnt stumps near the base, a few in between.
          if (rand() < org * 0.95 + mach * 0.2 + scor * 0.35) {
            const n = 1 + Math.floor(rand() * (org > 0.4 ? 3 : 2))
            for (let c = 0; c < n; c++) {
              v_.copy(A)
                .addScaledVector(route.t[i]!, (rand() - 0.5) * 0.5 * u)
                .addScaledVector(route.b[i]!, side * rand() * 0.09 * u)
              const h = (0.1 + rand() * 0.2) * u * (c === 0 ? 1.2 : 0.8) * (scor > 0.5 ? 0.6 : 1)
              push(
                0,
                v_.clone(),
                i,
                rand() * TAU,
                0,
                V(h * 0.3, h * 0.3, h),
                side,
                0.2 + rand() * 0.5,
                0,
                0.5 + rand() * 0.5,
              )
              if (c === 0) {
                this.crystals.push({ p: v_.clone().addScaledVector(route.n[i]!, h * 0.8), side, i })
              }
            }
          }
        }
        s += (0.7 + rand() * 1.1) * (1 + mach * 2.2 + scor * 0.4)
      }
    }
    // Cables along the edges in the middle: a run of a few u, clamped, with a box where it goes under.
    for (const side of sides) {
      let i = Math.round(6 / STEP)
      while (i < count - 40) {
        const far = i / count
        const mach = clamp(1 - Math.abs(far - 0.46) / 0.26)
        if (ok(i) && rand() < mach * 0.9) {
          const len = 6 + Math.floor(rand() * 10)
          for (let j = i; j < Math.min(count - 12, i + len * 4); j += 4) {
            if (!ok(j) || !ok(j + 4)) {
              continue
            }
            road.edge(j, side, A, 0)
            road.edge(j + 4, side, w_, 0)
            const o = 0.035 * u
            A.addScaledVector(route.n[j]!, o).addScaledVector(route.b[j]!, side * 0.03 * u)
            w_.addScaledVector(route.n[j + 4]!, o).addScaledVector(route.b[j + 4]!, side * 0.03 * u)
            const d = s_.copy(w_).sub(A)
            const l = d.length()
            q_.setFromUnitVectors(V(1, 0, 0), d.divideScalar(l !== 0 ? l : 1))
            lists[1]!.push({
              m: new Matrix4().compose(
                A.clone().addScaledVector(d, l * 0.5),
                q_.clone(),
                V(l * 0.5 + 0.01, 0.022 * u, 0.022 * u),
              ),
              k: 1,
              ph: rand(),
              glow: 0.4 + rand() * 0.6,
              s: (j * STEP) / route.length,
            })
            if ((j - i) % 12 === 0) {
              push(
                2,
                A.clone().addScaledVector(route.n[j]!, -0.02 * u),
                j,
                0,
                0,
                V(0.11 * u, 0.07 * u, 0.07 * u),
                side,
                0,
                2,
                0.8,
              )
            }
          }
          i += len * 4 + 8
        } else {
          i += 12
        }
      }
    }
    // A vent here and there where it is a machine or burning.
    for (const side of sides) {
      let i = Math.round(0.3 * count)
      while (i < count - 30) {
        if (ok(i) && rand() < 0.55) {
          road.edge(i, side, A, 0)
          A.addScaledVector(route.b[i]!, side * 0.1 * u)
          push(2, A.clone(), i, 0, 0, V(0.3 * u, 0.2 * u, 0.1 * u), side, 0, 2, 0.5)
          this.vents.push({
            p: A.clone().addScaledVector(route.n[i]!, 0.12 * u),
            n: route.n[i]!,
            i,
            hot: i / count > 0.58,
          })
        }
        i += Math.round((16 + rand() * 14) / STEP)
      }
    }
    // Barriers near the base: hazard blocks along the edges, with room between them.
    for (const side of sides) {
      for (let s = route.length - 4.4; s > route.length - 22; s -= 1.5 + rand() * 0.6) {
        const i = Math.round(s / STEP)
        if (!ok(i)) {
          continue
        }
        road.edge(i, side, A, 0)
        A.addScaledVector(route.b[i]!, side * 0.1 * u)
        push(2, A.clone(), i, 0, 0, V(0.5 * u, 0.1 * u, 0.15 * u), side, 0, 3, 1)
      }
    }
    const mat = new ShaderMaterial({
      uniforms: {
        uPhase: road.uniforms.uPhase,
        uLen: road.uniforms.uLen,
        uVeinA: road.uniforms.uVeinA,
        uVeinB: road.uniforms.uVeinB,
      },
      vertexShader: `attribute vec4 iP; varying vec3 vN, vV, vL; varying vec4 vP; void main(){ vP = iP; vL = position; mat3 R = mat3(instanceMatrix); vec3 n = normalMatrix * (R * normal / vec3(dot(R[0], R[0]), dot(R[1], R[1]), dot(R[2], R[2]))); vN = n; vec4 q = modelViewMatrix * instanceMatrix * vec4(position, 1.); vV = -q.xyz; gl_Position = projectionMatrix * q; }`,
      fragmentShader: `uniform float uPhase, uLen; uniform vec3 uVeinA, uVeinB; varying vec3 vN, vV, vL; varying vec4 vP;
        void main(){ vec3 n = normalize(vN); float ndv = abs(dot(n, normalize(vV))); float fres = pow(1. - ndv, 2.2); float nl = .5 + .5 * dot(n, normalize(vec3(.35, .6, .7)));
          float pw = .5 + .5 * sin((vP.w * uLen - uPhase) * 1.15 + vP.y * 2.); float pulse = pw * pw * pw;
          vec3 tint = mix(uVeinA, uVeinB, smoothstep(.15, .95, vP.w)); vec3 c;
          float k = vP.x;
          if (k < .5) c = tint * (.12 + .9 * fres + vP.z * (.35 + 1.1 * pulse) * (.4 + .6 * ndv)) + vec3(.012, .02, .03) * nl;
          else if (k < 1.5) c = vec3(.03, .034, .045) * (.5 + nl) + tint * vP.z * (.1 + .5 * pulse) * step(.7, fract(vL.x * 1.5 + vP.y)) + vec3(.1, .12, .15) * fres * .3;
          else if (k < 2.5) c = vec3(.07, .08, .1) * (.4 + nl) + tint * vP.z * (.08 + .3 * pulse) * smoothstep(.55, .6, vL.z) * step(.5, fract(vL.y * 5.)) + vec3(.1, .12, .16) * fres * .4;
          else { float h = step(.5, fract((vL.x * 2.2 + vL.z * 1.1))); c = mix(vec3(.025), vec3(.95, .66, .05), h) * (.35 + .8 * nl) + vec3(1., .5, .1) * fres * .15; }
          gl_FragColor = vec4(c, 1.); }`,
    })
    this.junk.push(mat)
    for (const [list, geo] of [crystal, cable, block].entries()) {
      const items = lists[list]!
      if (items.length === 0) {
        continue
      }
      const mesh = new InstancedMesh(geo, mat, items.length)
      const iP = new Float32Array(items.length * 4)
      items.forEach((it, j) => {
        mesh.setMatrixAt(j, it.m)
        iP.set([it.k, it.ph, it.glow, it.s], j * 4)
      })
      geo.setAttribute('iP', new InstancedBufferAttribute(iP, 4))
      mesh.frustumCulled = false
      mesh.renderOrder = -8
      mesh.castShadow = false
      this.root.add(mesh)
      this.props.push(mesh)
    }
    this.junk.push(crystal, cable, block)
  }

  /** Marks the road: `radius` in u, `amount` 0 to 1. */
  private splat(a: Float32Array, s: number, radius: number, amount: number, add = false) {
    const c = s / STEP
    const r = Math.max(1, radius / STEP)
    for (let j = Math.max(0, Math.floor(c - r * 2)); j <= Math.min(this.count - 1, Math.ceil(c + r * 2)); j++) {
      const k = Math.exp(-(((j - c) / r) ** 2)) * amount
      a[j] = add ? Math.min(1, a[j]! + k) : Math.max(a[j]!, k)
    }
  }
  private shock(x: number, speed: number, dir: number, color: string, strength = 1, sparks = false) {
    if (this.shocks.length >= 3) {
      this.shocks.shift()
    }
    this.shocks.push({ x, y: strength, speed, dir, fade: strength, sparks, color: new Color(color), slot: 0 })
  }

  handle(e: Event, sim: Sim) {
    const { route } = this
    const [heat, frost, , slime, bump, char] = this.d
    if (e.type === 'burst') {
      this.splat(heat, e.s, 0.5 + e.area * 0.3, 1)
      this.splat(char, e.s, 0.4 + e.area * 0.25, 0.7)
      this.splat(bump, e.s, 0.5, 0.3)
    } else if (e.type === 'prick') {
      this.splat(heat, e.a.s, 0.25, 0.55)
      this.splat(char, e.a.s, 0.2, 0.4)
    } else if (e.type === 'collapse') {
      this.splat(heat, e.dot.s, e.dot.area, 1)
      this.splat(char, e.dot.s, e.dot.area * 0.8, 0.8)
    } else if (e.type === 'swell') {
      this.splat(frost, e.swell.s, 1.6, 0.8)
    } else if (e.type === 'stomp') {
      this.splat(heat, e.a.s, 1.3, 1)
      this.splat(char, e.a.s, 1.1, 0.9)
      this.splat(bump, e.a.s, 1.4, 1)
    } else if (e.type === 'shed') {
      this.splat(heat, e.a.s, 1.6, 1)
    } else if (e.type === 'die') {
      if (!e.a.fly) {
        this.splat(heat, e.a.s, e.a.k.boss ? 1.6 : 0.3, e.a.k.boss ? 1 : 0.3)
      }
      if (!e.a.fly && e.a.kind === 'blob') {
        this.splat(slime, e.a.s, 0.7, 1)
      }
    } else if (e.type === 'wave') {
      const boss = sim.wave % 10 === 0 || e.n % 10 === 0
      this.shock(0, route.length / 1.3, 1, boss ? '#ff2a4a' : '#ff4ab8', 1)
      if (boss) {
        this.shock(-5, route.length / 1.3, 1, '#ffb040', 1)
      }
    } else if (e.type === 'clear') {
      this.shock(route.length + 2, route.length / 1.2, -1, '#ffe27a', 0.9, false)
    } else if (e.type === 'leak') {
      this.shock(route.length + 1, route.length / 0.9, -1, '#ff2a1a', 1.2, true)
    } else if (e.type === 'yesterday') {
      this.shock(0, route.length / 1.0, 1, '#ffe27a', 1)
    }
  }

  private spawn(
    p: Vector3,
    v: Vector3,
    life: number,
    size: number,
    color: Color,
    alpha: number,
    o: { pull?: number; grow?: number; g?: number } = {},
  ) {
    const m = this.motes[this.next]!
    this.next = (this.next + 1) % MOTES
    m.p.copy(p)
    m.v.copy(v)
    m.life = m.max = life
    m.size = size
    m.color.copy(color)
    m.alpha = alpha
    m.pull = o.pull ?? 0
    m.grow = o.grow ?? 0
    m.g = o.g ?? 0
  }

  update(dt: number, sim: Sim) {
    const { route, road } = this
    const { u } = route
    const uni = road.uniforms
    const [heat, frost, step, slime, bump, char] = this.d
    const n = this.count
    // Decay.
    const k = [
      Math.exp(-dt * 0.55),
      Math.exp(-dt * 0.17),
      Math.exp(-dt * 4),
      Math.exp(-dt * 0.2),
      Math.exp(-dt * 10),
      Math.exp(-dt * 0.045),
    ]
    this.d.forEach((a, c) => {
      for (let i = 0; i < n; i++) {
        a[i]! *= k[c]!
      }
    })
    // Who is on it.
    for (const a of sim.aliens) {
      if (a.dead || a.gone > 0) {
        continue
      }
      const big = a.k.size >= 0.7
      if (a.fly) {
        // A bow wave ahead of a saucer.
        this.splat(step, a.s + 0.9, 1.1 * a.k.size + 0.3, 0.5)
        this.splat(step, a.s, 0.5, 0.35)
        continue
      }
      this.splat(step, a.s, 0.4 + a.k.size * 0.6, big ? 1 : 0.65)
      if (a.kind === 'blob') {
        this.splat(slime, a.s - 0.2, 0.32, 0.9)
      } else if (a.kind === 'marine') {
        this.splat(char, a.s, 0.22, 0.22 * dt * 12, true)
      }
      if (a.slowT > 0) {
        this.splat(frost, a.s, 1, 0.6 * clamp(a.slowT * 2))
      }
      if (a.k.boss || a.kind === 'blob') {
        this.splat(bump, a.s, big ? 1.2 : 0.4, (big ? 0.9 : 0.22) * Math.abs(Math.sin(a.age * (big ? 3.2 : 5))))
      }
    }
    // Pack.
    const b = this.bytes
    for (let i = 0; i < n; i++) {
      b[i * 4] = Math.min(255, heat[i]! * 255)
      b[i * 4 + 1] = Math.min(255, frost[i]! * 255)
      b[i * 4 + 2] = Math.min(255, step[i]! * 255)
      b[i * 4 + 3] = Math.min(255, slime[i]! * 255)
      b[(n + i) * 4] = Math.min(255, bump[i]! * 255)
      b[(n + i) * 4 + 1] = Math.min(255, char[i]! * 255)
    }
    this.tex.needsUpdate = true
    // Mood: calm and teal, or hot with a wave, red near the base when little is left.
    const busy = sim.busy && sim.state === 'play' ? 1 : 0
    this.mood += (busy - this.mood) * Math.min(1, dt * 1.6)
    const left = sim.lives / LIVES
    this.danger += ((left < 0.4 ? 1 - left / 0.4 : 0) - this.danger) * Math.min(1, dt * 2)
    this.phase += dt * (1.6 + this.mood * 3.4)
    uni.uPhase.value = this.phase
    uni.uMood.value = this.mood
    uni.uDanger.value = this.danger
    uni.uVeinA.value.copy(CALM_A).lerp(HOT_A, this.mood)
    uni.uVeinB.value.copy(CALM_B).lerp(HOT_B, this.mood)
    // Shock waves.
    this.shocks = this.shocks.filter((s) => {
      s.x += s.speed * s.dir * dt
      const gone = s.dir > 0 ? s.x > route.length + 3 : s.x < -3
      const far = clamp(s.dir > 0 ? s.x / route.length : 1 - s.x / route.length)
      s.y = s.fade * (1 - far * far * 0.6)
      if (s.sparks && s.x > 0 && s.x < route.length) {
        const i = clamp(Math.round(s.x / STEP), 0, n - 1)
        for (let c = 0; c < 2; c++) {
          this.spawn(
            v_
              .copy(route.p[i]!)
              .addScaledVector(route.n[i]!, 0.1 * u)
              .addScaledVector(route.b[i]!, (Math.random() - 0.5) * 0.8 * u),
            w_
              .copy(route.n[i]!)
              .multiplyScalar((0.8 + Math.random() * 1.6) * u)
              .addScaledVector(route.t[i]!, -Math.random() * u),
            0.5 + Math.random() * 0.4,
            0.045 * u,
            new Color('#ff7a2a'),
            1,
            { g: -2.5 * u },
          )
        }
      }
      return !gone
    })
    const list = uni.uShock.value
    const cs = uni.uShockC.value
    for (let i = 0; i < 3; i++) {
      const s = this.shocks[i]
      if (s) {
        list[i]!.set(s.x, s.y, 0, s.dir)
        cs[i]!.set(s.color.r, s.color.g, s.color.b)
      } else {
        list[i]!.set(-99, 0, 0, 1)
      }
    }
    this.air(dt)
  }

  /** The fine things over the road, only where somebody looks. */
  private air(dt: number) {
    const { route, seen } = this
    const { u, count } = route
    const uni = this.road.uniforms
    const tintA = uni.uVeinA.value
    const rate = (per: number, slot: number) => {
      this.spawnAcc[slot]! += dt * per
      const n = Math.floor(this.spawnAcc[slot]!)
      this.spawnAcc[slot]! -= n
      return Math.min(3, n)
    }
    const visible = (i: number) => seen.length === 0 || seen[Math.min(seen.length - 1, i)]! > 0
    // Motes rise from the seams.
    for (let c = rate(10 + this.mood * 14, 0); c > 0; c--) {
      const i = Math.floor(Math.random() * count)
      if (!visible(i) || route.bed[i] === INSIDE) {
        continue
      }
      const p = v_
        .copy(route.p[i]!)
        .addScaledVector(route.b[i]!, (Math.random() - 0.5) * 0.9 * u)
        .addScaledVector(route.n[i]!, 0.04 * u)
      const col = new Color().copy(tintA).lerp(new Color('#ffffff'), 0.35)
      this.spawn(
        p,
        w_
          .copy(route.n[i]!)
          .multiplyScalar((0.12 + Math.random() * 0.2) * u)
          .addScaledVector(route.t[i]!, (0.4 + this.mood * 0.8) * u * Math.random()),
        2 + Math.random() * 1.8,
        (0.022 + Math.random() * 0.02) * u,
        col,
        0.8,
      )
    }
    // Steam and embers at the vents.
    for (const v of this.vents) {
      if (!visible(v.i) || Math.random() > dt * 5) {
        continue
      }
      if (v.hot) {
        this.spawn(
          v.p,
          w_
            .copy(v.n)
            .multiplyScalar(1.1 * u)
            .add(s_.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.5 * u)),
          1.2 + Math.random(),
          0.03 * u,
          new Color('#ff7a2a'),
          1,
          { g: 0.2 * u },
        )
      } else {
        this.spawn(
          v.p,
          w_.copy(v.n).multiplyScalar(0.55 * u),
          1.6 + Math.random() * 0.8,
          0.07 * u,
          new Color('#7ea7c4'),
          0.2,
          { grow: 0.12 * u },
        )
      }
    }
    // Dust is pulled to the portal.
    if (visible(1) || visible(8)) {
      for (let c = rate(8 + this.mood * 12, 1); c > 0; c--) {
        const a = Math.random() * TAU
        const r = (1.6 + Math.random() * 1.6) * u
        const p = v_
          .copy(route.p[0]!)
          .addScaledVector(route.b[0]!, Math.cos(a) * r)
          .addScaledVector(route.t[0]!, Math.sin(a) * r)
          .addScaledVector(route.n[0]!, 0.08 * u)
        this.spawn(p, w_.set(0, 0, 0), 1.2 + Math.random() * 0.5, 0.025 * u, new Color('#8dffcb'), 0.7, { pull: 1 })
      }
    }
    // A small arc now and then between crystals.
    this.arcClock -= dt
    if (this.arcClock <= 0 && this.crystals.length > 3) {
      this.arcClock = 0.5 + Math.random() * 0.8
      const c = this.crystals[Math.floor(Math.random() * this.crystals.length)]!
      if (visible(c.i)) {
        const d = this.crystals.find(
          (o) => o !== c && o.side === c.side && Math.abs(o.i - c.i) > 2 && Math.abs(o.i - c.i) < 9,
        )
        if (d) {
          this.arc(c.p, d.p, route.n[c.i]!, new Color().copy(tintA).lerp(new Color('#ffffff'), 0.5))
        }
      }
    }
    // Draw.
    const P = this.iPData
    const C = this.iCData
    let count2 = 0
    for (const m of this.motes) {
      if (m.life <= 0) {
        continue
      }
      m.life -= dt
      if (m.pull !== 0) {
        v_.copy(route.p[0]!)
          .addScaledVector(route.n[0]!, 0.15 * u)
          .sub(m.p)
        const d = v_.length()
        if (d < 0.3 * u) {
          m.life = 0
        }
        m.v.addScaledVector(v_.divideScalar(d !== 0 ? d : 1), (2.2 + 3 / (d / u + 0.5)) * u * dt)
      }
      if (m.g !== 0) {
        m.v.addScaledVector(s_.copy(route.up).multiplyScalar(m.g), dt)
      }
      m.v.multiplyScalar(1 - Math.min(1, dt * 0.8))
      m.p.addScaledVector(m.v, dt)
      if (m.life <= 0) {
        continue
      }
      const k = m.life / m.max
      const fade = Math.min(1, k * 3) * Math.min(1, (1 - k) * 6 + 0.2)
      P[count2 * 4] = m.p.x
      P[count2 * 4 + 1] = m.p.y
      P[count2 * 4 + 2] = m.p.z
      P[count2 * 4 + 3] = m.size + m.grow * (1 - k)
      C[count2 * 4] = m.color.r
      C[count2 * 4 + 1] = m.color.g
      C[count2 * 4 + 2] = m.color.b
      C[count2 * 4 + 3] = m.alpha * fade * (m.pull !== 0 ? 0.8 : 1)
      count2++
    }
    this.spriteGeometry.instanceCount = count2
    this.iP.needsUpdate = this.iC.needsUpdate = true
  }

  /** The same sparks the road throws when a life is lost, for a place: used by the portal and the base. */
  burst(p: Vector3, up: Vector3, n: number, color: Color, speed = 3) {
    const { u } = this.route
    for (let i = 0; i < n; i++) {
      this.spawn(
        p,
        w_
          .set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
          .normalize()
          .addScaledVector(up, 0.8)
          .multiplyScalar(speed * u * (0.4 + Math.random() * 0.8)),
        0.4 + Math.random() * 0.5,
        0.04 * u,
        color,
        1,
        { g: -2 * u },
      )
    }
  }

  dispose() {
    for (const j of this.junk) {
      j.dispose()
    }
    for (const p of this.props) {
      p.dispose()
    }
  }
}
