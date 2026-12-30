import { must } from '../../core/must'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  TetrahedronGeometry,
  Vector3,
} from 'three'
import type { Crowd } from './aliens'
import { HUE, holeRing } from './arms'
import { along, type Road, Spot } from './ground'
import { clamp, clock, ease, HUES, MAT, SPECTRUM, stand, TAU, V } from './kit'
import { FOLDS, LENSES, type Warp } from './post'
import { type Route, siteOf } from './route'
import type { Alien, Arm, Dot, Event, Sim, Swell } from './sim'
import type { AlienId } from './tables'

/* Everything that flashes, flies and fades in a game: shots, hits, deaths and what they leave behind. */

const BITS = 900
const WHITE = new Color('#ffffff')
const LATE = new Color('#ffbf4d')
const m_ = new Matrix4()
const q_ = new Quaternion()
const s_ = new Vector3()
const v_ = new Vector3()

/** Somebody who might have been. */
interface Spirit {
  kind: AlienId | number
  t: number
  life: number
  home: Vector3
  out: Vector3
  up: Vector3
  q: Quaternion
  color: Color
  size: number
  phase: number
  seed: number
  mode: 'regret' | 'eaten' | 'tumble'
  delay: number
}
interface Bolt {
  a: () => Vector3
  b: () => Vector3
  t: number
  life: number
  color: Color
  thick: number
  up: Vector3
  seed: number
  straight?: boolean
}
interface Fold {
  mesh: Mesh
  m: ShaderMaterial
  u: {
    uA: { value: Vector3 }
    uB: { value: Vector3 }
    uUp: { value: Vector3 }
    uK: { value: number }
    uW: { value: number }
    uShow: { value: number }
  }
  t: number
  time: number
  hold: number
  a: () => Vector3
  b: Vector3
  alien: Alien | null
  busy: boolean
  arm: Arm | null
  tier: number
}
interface Hole {
  root: Group
  m: ShaderMaterial
  ball: Mesh
  dot: Dot | null
  out: number
  size: number
  at: Vector3
}
interface Lob {
  mesh: Mesh
  t: number
  time: number
  from: Vector3
  to: Vector3
  up: Vector3
  busy: boolean
  hue: number
}

export class Fx {
  readonly root = new Group()
  shake = 0
  private readonly bits: InstancedMesh
  private readonly bit = Array.from({ length: BITS }, () => ({
    p: new Vector3(),
    v: new Vector3(),
    g: new Vector3(),
    life: 0,
    max: 1,
    size: 1,
    spin: 0,
  }))
  private bitNext = 0
  private spirits: Array<Spirit> = []
  private bolts: Array<Bolt> = []
  private readonly bars: InstancedMesh
  private readonly scorches: Array<{
    mesh: Mesh
    m: ShaderMaterial
    u: { uT: { value: number }; uC: { value: Color } }
    t: number
    life: number
    size: number
  }> = []
  private readonly rings: Array<{
    mesh: Mesh
    m: ShaderMaterial
    u: { uT: { value: number }; uC: { value: Color }; uRainbow: { value: number }; uDim: { value: number } }
    t: number
    life: number
    size: number
  }> = []
  private readonly glows: InstancedMesh
  private readonly glowA: InstancedBufferAttribute
  private glow: Array<{ p: Vector3; c: Color; t: number; life: number; size: number }> = []
  private readonly folds: Array<Fold> = []
  private readonly holes: Array<Hole> = []
  private readonly lobs: Array<Lob> = []
  private readonly cones: Array<{
    mesh: Mesh
    m: ShaderMaterial
    u: { uOn: { value: number } }
    t: number
    arm: Arm | null
    to: Vector3
  }> = []
  private swells: Array<{ w: Swell; k: number; dead: boolean }> = []
  private later: Array<{ t: number; f: () => void }> = []
  private lastLand = -9
  private readonly spot = new Spot()
  private readonly junk: Array<{ dispose: () => void }> = []
  /** Where the muzzle of an arm is, set by the world. */
  muzzle: (arm: Arm) => Vector3 = () => new Vector3()

  readonly route: Route
  readonly road: Road
  readonly crowd: Crowd
  constructor(route: Route, road: Road, crowd: Crowd) {
    this.route = route
    this.road = road
    this.crowd = crowd
    const keep = <T extends { dispose: () => void }>(x: T) => {
      this.junk.push(x)
      return x
    }
    // The heavy ones kick up dust where they step.
    crowd.step = (p, n, size, kind) =>
      this.spray(
        p,
        n,
        kind === 'marine' ? 3 : 4,
        (i) => (i % 2 !== 0 ? new Color('#d8d0c2') : new Color('#b9b2a6')),
        kind === 'marine' ? 1.6 : 2.2,
        0.05 * size,
        0.45,
        0.9,
      )
    this.bits = keep(
      new InstancedMesh(keep(new TetrahedronGeometry(1)), keep(new MeshBasicMaterial({ toneMapped: false })), BITS),
    )
    this.bits.instanceMatrix.setUsage(DynamicDrawUsage)
    this.bits.frustumCulled = false
    m_.makeScale(0, 0, 0)
    for (let i = 0; i < BITS; i++) {
      this.bits.setMatrixAt(i, m_)
      this.bits.setColorAt(i, WHITE)
    }
    this.bars = keep(
      new InstancedMesh(
        keep(new CylinderGeometry(1, 1, 1, 5).rotateX(Math.PI / 2).translate(0, 0, 0.5)),
        keep(new MeshBasicMaterial({ toneMapped: false })),
        700,
      ),
    )
    this.bars.frustumCulled = false
    this.bars.setColorAt(0, WHITE)
    const quad = keep(new PlaneGeometry(2, 2))
    this.glowA = new InstancedBufferAttribute(new Float32Array(120 * 4), 4).setUsage(DynamicDrawUsage)
    const gq = keep(new PlaneGeometry(2, 2))
    gq.setAttribute('iC', this.glowA)
    this.glows = keep(
      new InstancedMesh(
        gq,
        keep(
          new ShaderMaterial({
            vertexShader:
              'attribute vec4 iC; varying vec4 vC; varying vec2 vU; void main(){ vC = iC; vU = position.xy; vec4 c = modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.); float s = length(instanceMatrix[0].xyz); c.xy += position.xy * s; c.z += s * .4; gl_Position = projectionMatrix * c; }',
            fragmentShader:
              'varying vec4 vC; varying vec2 vU; void main(){ float r = length(vU); float g = exp(-r * r * 5.) + .6 * exp(-r * r * 40.); gl_FragColor = vec4(vC.rgb * g * vC.a, 1.); }',
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
          }),
        ),
        120,
      ),
    )
    this.glows.frustumCulled = false
    this.glows.renderOrder = 10
    this.root.add(this.bits, this.bars, this.glows)

    for (let i = 0; i < 26; i++) {
      const u = { uT: { value: 0 }, uC: { value: new Color() }, uRainbow: { value: 0 }, uDim: { value: 1 } }
      const m = keep(
        new ShaderMaterial({
          uniforms: u,
          vertexShader:
            'varying vec2 vU; void main(){ vU = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader: `uniform float uT, uRainbow, uDim; uniform vec3 uC; varying vec2 vU; ${SPECTRUM} void main(){ float r = length(vU); if (r > 1.) discard; float w = .16 * (1. - uT) + .02; float e = smoothstep(w, 0., abs(r - .92)); float fill = (1. - uT) * .22 * r * r; vec3 c = mix(uC, spectrum(atan(vU.y, vU.x) / 6.2832 + uT) * 1.2, uRainbow); gl_FragColor = vec4(c * (e * 1.5 + fill) * (1. - uT) * uDim, 1.); }`,
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending,
          side: DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -6,
          polygonOffsetUnits: -6,
        }),
      )
      const mesh = new Mesh(quad, m)
      mesh.visible = false
      mesh.renderOrder = 7
      this.root.add(mesh)
      this.rings.push({ mesh, m, u, t: 1, life: 0.5, size: 1 })
    }

    // Marks left on the metal: soot with a hot heart that cools.
    for (let i = 0; i < 16; i++) {
      const u = { uT: { value: 1 }, uC: { value: new Color() }, uSeed: { value: i * 3.7 } }
      const m = keep(
        new ShaderMaterial({
          uniforms: u,
          vertexShader:
            'varying vec2 vU; void main(){ vU = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader:
            'uniform float uT, uSeed; uniform vec3 uC; varying vec2 vU; void main(){ float r = length(vU); float a = atan(vU.y, vU.x); float edge = .72 + .16 * sin(a * 5. + uSeed) + .1 * sin(a * 11. - uSeed * 2.); float soot = smoothstep(edge, edge * .35, r); float heat = smoothstep(.45, 0., r) * exp(-uT * 7.); gl_FragColor = vec4(mix(vec3(.02, .015, .03), uC, heat), soot * .55 * (1. - smoothstep(.55, 1., uT)) + heat * .3); }',
          transparent: true,
          depthWrite: false,
          side: DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -5,
          polygonOffsetUnits: -5,
        }),
      )
      const mesh = new Mesh(quad, m)
      mesh.visible = false
      mesh.renderOrder = 5
      this.root.add(mesh)
      this.scorches.push({ mesh, m, u, t: 1, life: 3, size: 1 })
    }

    // A sheet of space, folded like a map somebody gave up on.
    const N = 28
    const sheet = keep(new BufferGeometry())
    const uv = new Float32Array((N + 1) * 2 * 3)
    const index: Array<number> = []
    for (let i = 0; i <= N; i++) {
      for (let k = 0; k < 2; k++) {
        uv.set([i / N, k * 2 - 1, i % 2], (i * 2 + k) * 3)
      }
    }
    for (let i = 0; i < N; i++) {
      index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3)
    }
    sheet.setAttribute('position', new BufferAttribute(uv, 3))
    sheet.setIndex(index)
    for (let i = 0; i < 9; i++) {
      const u = {
        uA: { value: V() },
        uB: { value: V() },
        uUp: { value: V(0, 0, 1) },
        uK: { value: 0 },
        uW: { value: 1 },
        uShow: { value: 0 },
      }
      const m = keep(
        new ShaderMaterial({
          uniforms: { ...u, uClock: clock },
          vertexShader: `uniform vec3 uA, uB, uUp; uniform float uK, uW; varying vec2 vU; varying float vF;
          void main(){ vec3 d = uB - uA; float l = length(d); vec3 f = d / max(l, .001); vec3 s = normalize(cross(f, uUp)); vec3 w = cross(s, f);
            float t = position.x; float shown = l * (1. - uK * .93); float zig = (position.z - .5) * sqrt(max(0., 1. - pow(1. - uK * .93, 2.))) * l / 28. * 1.6;
            vec3 p = uA + f * shown * t + w * zig + s * position.y * uW * (1. - .25 * uK) + w * sin(t * 3.14159) * l * .10 * (1. - uK);
            vU = vec2(t * 28., position.y); vF = position.z; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
          fragmentShader: `uniform float uShow, uK, uClock; varying vec2 vU; varying float vF; ${SPECTRUM}
          void main(){ vec2 g = abs(fract(vec2(vU.x, vU.y * 2.5)) - .5); vec2 aw = fwidth(vec2(vU.x, vU.y * 2.5)); float line = max(smoothstep(.5 - aw.x * 1.4, .5, g.x), smoothstep(.5 - aw.y * 1.4, .5, g.y));
            float shade = .55 + .45 * step(1., mod(vU.x, 2.)); vec3 c = mix(vec3(.10, .02, .06), vec3(1., .32, .2), line) * shade; c += spectrum(vU.x * .05 + uClock * .3) * .12 * shade; c += smoothstep(.8, 1., abs(vU.y)) * vec3(1., .6, .45);
            gl_FragColor = vec4(c * 1.35, uShow * (.62 + .38 * line)); }`,
          transparent: true,
          depthWrite: false,
          side: DoubleSide,
        }),
      )
      const mesh = new Mesh(sheet, m)
      mesh.frustumCulled = false
      mesh.visible = false
      mesh.renderOrder = 7
      this.root.add(mesh)
      this.folds.push({
        mesh,
        m,
        u,
        t: 0,
        time: 1,
        hold: 0,
        a: () => V(),
        b: V(),
        alien: null,
        busy: false,
        arm: null,
        tier: 0,
      })
    }

    const disc = keep(new PlaneGeometry(2, 2))
    const core = keep(new SphereGeometry(1, 24, 18))
    for (let i = 0; i < LENSES + 2; i++) {
      const m = keep(holeRing('#8f5bff'))
      const root = new Group()
      const ring = new Mesh(disc, m)
      ring.renderOrder = 8
      ring.frustumCulled = false
      const ball = new Mesh(core, MAT.void)
      ball.scale.setScalar(0.34)
      root.add(ring, ball)
      root.visible = false
      this.root.add(root)
      this.holes.push({ root, m, ball, dot: null, out: 0, size: 0, at: V() })
    }

    const gem = keep(new SphereGeometry(1, 8, 6))
    for (let i = 0; i < 26; i++) {
      const mesh = new Mesh(gem, MAT.pearl)
      mesh.visible = false
      this.root.add(mesh)
      this.lobs.push({ mesh, t: 0, time: 1, from: V(), to: V(), up: V(), busy: false, hue: i })
    }
    gem.setAttribute('color', new BufferAttribute(new Float32Array(gem.getAttribute('position').count * 3).fill(1), 3))

    const light = keep(new CylinderGeometry(1, 0.12, 1, 20, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5))
    for (let i = 0; i < 10; i++) {
      const u = { uOn: { value: 0 } }
      const m = keep(
        new ShaderMaterial({
          uniforms: { uClock: clock, ...u },
          vertexShader:
            'varying vec2 vU; varying vec3 vN, vV; void main(){ vU = uv; vec4 q = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -q.xyz; gl_Position = projectionMatrix * q; }',
          fragmentShader:
            'uniform float uClock, uOn; varying vec2 vU; varying vec3 vN, vV; void main(){ float e = pow(abs(dot(normalize(vN), normalize(vV))), 1.4); float fl = .75 + .25 * sin(uClock * 71.) ; float d = .6 + .4 * sin(vU.x * 60. + sin(uClock * 9.) * 4.); gl_FragColor = vec4(vec3(1., .78, .38) * e * fl * d * uOn * 1.3, 1.); }',
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending,
          side: DoubleSide,
        }),
      )
      const mesh = new Mesh(light, m)
      mesh.visible = false
      mesh.renderOrder = 7
      this.root.add(mesh)
      this.cones.push({ mesh, m, u, t: 1, arm: null, to: V() })
    }
  }

  /** Nothing of the last game stays in the air. */
  clear() {
    for (const h of this.holes) {
      h.dot = null
      h.out = 0
      h.root.visible = false
    }
    for (const f of [...this.folds, ...this.lobs]) {
      f.busy = f.mesh.visible = false
    }
    for (const b of this.bit) {
      if (b.life > 0) {
        b.life = 1e-6
      }
    }
    for (const r of this.rings) {
      r.mesh.visible = false
    }
    for (const r of this.scorches) {
      r.mesh.visible = false
    }
    this.glow.length = 0
    this.spirits.length = this.bolts.length = this.swells.length = this.later.length = 0
    this.shake = 0
  }

  /** A small arc of light between two places. */
  arc(a: Vector3, b: Vector3, up: Vector3, color: Color) {
    if (this.bolts.length >= 40) {
      return
    }
    const [p, q] = [a.clone(), b.clone()]
    this.bolts.push({ a: () => p, b: () => q, t: 0, life: 0.16, color, thick: 0.02, up, seed: Math.random() * 99 })
    this.shine(p, color, 0.35, 0.14)
  }

  private spray(
    p: Vector3,
    up: Vector3,
    n: number,
    color: Color | ((i: number) => Color),
    speed: number,
    size: number,
    life = 0.6,
    flat = 0.4,
  ) {
    const { u } = this.route
    for (let i = 0; i < n; i++) {
      const k = this.bitNext
      this.bitNext = (k + 1) % BITS
      const b = this.bit[k]!
      b.p.copy(p)
      b.v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize()
      b.v.addScaledVector(up, 0.8 - b.v.dot(up) * flat).multiplyScalar(speed * u * (0.4 + Math.random() * 0.8))
      b.g.copy(up).multiplyScalar(-9 * u)
      b.life = b.max = life * (0.6 + Math.random() * 0.7)
      b.size = size * u * (0.5 + Math.random())
      b.spin = Math.random() * 10
      this.bits.setColorAt(k, typeof color === 'function' ? color(i) : color)
    }
    must(this.bits.instanceColor, 'instanceColor').needsUpdate = true
  }
  private ring(p: Vector3, up: Vector3, size: number, color: Color, life = 0.5, rainbow = 0) {
    const r = this.rings.reduce((a, b) => (b.t / b.life > a.t / a.life ? b : a))
    r.t = 0
    r.life = life
    r.size = size * this.route.u
    r.mesh.position.copy(p).addScaledVector(up, 0.08 * this.route.u)
    r.mesh.quaternion.setFromUnitVectors(V(0, 0, 1), up)
    r.u.uC.value.copy(color)
    r.u.uRainbow.value = rainbow
    r.mesh.visible = true
  }
  private scorch(p: Vector3, up: Vector3, size: number, color: Color) {
    const r = this.scorches.reduce((a, b) => (b.t / b.life > a.t / a.life ? b : a))
    r.t = 0
    r.size = size * this.route.u
    r.mesh.position.copy(p).addScaledVector(up, 0.03 * this.route.u)
    r.mesh.quaternion.setFromUnitVectors(V(0, 0, 1), up)
    r.mesh.rotateZ(Math.random() * TAU)
    r.u.uC.value.copy(color)
    r.mesh.scale.setScalar(r.size)
    r.mesh.visible = true
  }
  /** What comes out of a muzzle when it goes off: a white star, hot sparks, a puff. */
  private flash(arm: Arm, color: string, big = 1) {
    const p = this.muzzle(arm)
    const up = siteOf(arm.site).n
    this.shine(p, WHITE, 0.55 * big, 0.07)
    this.shine(p, new Color(color), 1.1 * big, 0.16)
    this.spray(
      p,
      up,
      5 + Math.round(4 * big),
      (i) => (i % 3 !== 0 ? new Color(color).lerp(WHITE, 0.5) : new Color('#ffe9a8')),
      6.5,
      0.035,
      0.28,
      0.9,
    )
  }
  private shine(p: Vector3, color: Color, size: number, life = 0.25) {
    if (this.glow.length >= 118) {
      this.glow.shift()
    }
    this.glow.push({ p: p.clone(), c: color, t: 0, life, size: size * this.route.u })
  }
  private place(s: number, side: number) {
    return along(this.route, s, side, this.spot)
  }
  private middle(a: Alien) {
    const at = this.crowd.at.get(a.id)
    if (at) {
      return at.mid
    }
    const s = this.place(a.s, a.side)
    return s.p.clone().addScaledVector(s.n, (a.fly ? 1.2 : 0.4) * this.route.u)
  }

  handle(e: Event) {
    const { u } = this.route
    if (e.type === 'lob') {
      const l = this.lobs.find((x) => !x.busy)
      if (!l) {
        return
      }
      const s = this.place(e.s, e.side)
      l.busy = true
      l.t = 0
      l.time = e.time
      l.from.copy(this.muzzle(e.arm))
      this.flash(e.arm, HUE.regret, 0.8 + e.tier * 0.1)
      l.to.copy(s.p).addScaledVector(s.n, 0.3 * u)
      l.up.copy(s.n)
      l.mesh.visible = true
      l.mesh.scale.setScalar((0.09 + e.tier * 0.018) * u)
      this.shine(l.from, HUES[l.hue % 8]!, 0.5)
    } else if (e.type === 'burst') {
      this.burst(e)
    } else if (e.type === 'swell') {
      // Coolant jumps off the plate.
      const site = siteOf(e.arm.site)
      this.spray(
        site.p.clone().addScaledVector(site.n, 0.35 * u),
        site.n,
        16 + Math.round(e.swell.big * 6),
        (i) => new Color(i % 3 !== 0 ? '#9ffaf0' : '#ffffff'),
        5,
        0.05,
        0.6,
        0.2,
      )
      this.ring(site.p, site.n, 1.6 + e.swell.big, new Color(HUE.tide), 0.5)
      this.swells.push({ w: e.swell, k: 0, dead: false })
      this.shake = Math.max(this.shake, e.swell.big > 1.4 ? 0.7 : 0.12)
    } else if (e.type === 'project') {
      this.flash(e.arm, HUE.tuesday, 0.9)
      for (const { a, from } of e.targets.slice(0, 5)) {
        const c = this.cones.reduce((x, y) => (y.t > x.t ? y : x))
        c.t = 0
        c.arm = e.arm
        const s = this.place(from, a.side)
        c.to.copy(s.p).addScaledVector(s.n, (a.fly ? 1.2 : 0.35) * u)
        c.mesh.visible = true
        this.spray(c.to, s.n, 4, LATE, 2, 0.05, 0.5)
      }
    } else if (e.type === 'dot') {
      const h = this.holes.find((x) => !x.dot && x.out <= 0) ?? this.holes[0]!
      h.dot = e.dot
      h.out = 1
      h.size = 0
      const s = this.place(e.dot.s, 0)
      h.at.copy(s.p).addScaledVector(s.n, (e.dot.eat ? 1.25 : 1) * u)
      h.root.position.copy(h.at)
      h.root.visible = true
      this.ring(s.p, s.n, e.dot.area, new Color(HUE.shy), 0.6)
    } else if (e.type === 'collapse') {
      const h = this.holes.find((x) => x.dot === e.dot)
      if (!h) {
        return
      }
      h.dot = null
      const s = this.place(e.dot.s, 0)
      this.ring(s.p, s.n, e.dot.area * (e.dot.eat ? 1.4 : 0.9), new Color('#d9b8ff'), 0.45)
      this.scorch(s.p, s.n, e.dot.area * 0.8, new Color('#b58cff'))
      this.shine(h.at, new Color('#c9a0ff'), e.dot.eat ? 2.6 : 1.4, 0.3)
      this.spray(
        h.at,
        s.n,
        e.dot.eat ? 26 : 10,
        (i) => (i % 2 !== 0 ? new Color('#ffffff') : new Color('#a060ff')),
        5,
        0.06,
      )
      if (e.dot.eat) {
        this.shake = Math.max(this.shake, 0.4)
      }
    } else if (e.type === 'eat') {
      const at = this.crowd.at.get(e.a.id)
      const h = this.holes.find((x) => x.dot === e.dot)
      if (at && h) {
        this.spirits.push({
          kind: e.a.kind,
          t: 0,
          life: 0.55,
          home: at.p.clone(),
          out: h.at.clone(),
          up: at.n.clone(),
          q: at.q.clone(),
          color: new Color('#c98bff'),
          size: at.size,
          phase: 0,
          seed: e.a.id,
          mode: 'eaten',
          delay: Math.random() * 0.12,
        })
      }
    } else if (e.type === 'hop') {
      const b = this.middle(e.to).clone()
      const from = e.from ? this.middle(e.from).clone() : null
      const { arm } = e
      const c = e.solo ? new Color('#ffffff') : HUES[(e.n * 3 + 4) % 8]!.clone().lerp(WHITE, 0.45)
      const up = this.spot.n.clone()
      if (this.bolts.length < 60) {
        this.bolts.push({
          a: from ? () => from : () => this.muzzle(arm),
          b: () => b,
          t: 0,
          life: e.solo ? 0.42 : 0.3,
          color: c,
          thick: e.solo ? 0.1 : 0.05,
          up,
          seed: Math.random() * 99,
        })
      }
      this.shine(b, c, e.solo ? 2.2 : 0.75, 0.22)
      if (!from) {
        this.flash(arm, '#9cc8ff', 0.7)
      } else {
        this.spray(from, up, 3, c, 3, 0.035, 0.25)
      }
      if (e.solo) {
        this.spray(b, up, 16, new Color('#9cc8ff'), 6, 0.06)
        this.ring(this.place(e.to.s, e.to.side).p, this.spot.n, 1.5, new Color('#9cc8ff'), 0.4)
      } else {
        this.spray(b, up, 3, c, 3.5, 0.045, 0.35)
      }
    } else if (e.type === 'fold') {
      const f = this.folds.find((x) => !x.busy)
      if (!f) {
        return
      }
      const { arm } = e
      f.busy = true
      f.t = 0
      f.time = e.time
      f.hold = e.tier === 5 ? 0.05 : 0.24
      f.alien = e.a
      f.arm = arm
      f.tier = e.tier
      f.a = () => this.muzzle(arm)
      f.b.copy(this.middle(e.a))
      f.u.uW.value = (e.tier === 5 ? 0.11 : e.tier === 4 ? 0.42 : 0.24 + e.tier * 0.03) * u
      f.mesh.visible = true
    } else if (e.type === 'prick') {
      const p = this.muzzle(e.arm)
      const sewing = e.arm.tier === 5
      if (!sewing) {
        const to = this.middle(e.a)
        if (this.bolts.length < 60) {
          this.bolts.push({
            a: () => p,
            b: () => to,
            t: 0,
            life: 0.15,
            color: new Color('#ffd6b0'),
            thick: 0.022,
            up: this.route.up,
            seed: 1,
            straight: true,
          })
        }
        this.spray(
          to,
          this.route.up,
          8,
          (i) => (i % 2 !== 0 ? new Color('#ffffff') : new Color('#ffb070')),
          4.5,
          0.04,
          0.3,
        )
        this.scorch(this.place(e.a.s, e.a.side).p, this.spot.n, 0.5, new Color('#ff9a50'))
      }
      this.shine(p, new Color('#ffb09a'), sewing ? 0.5 : 1.2, 0.2)
      this.spray(
        p,
        this.route.up,
        sewing ? 2 : 9,
        (i) => (i % 2 !== 0 ? new Color('#ffffff') : new Color(HUE.needle)),
        5,
        0.05,
        0.4,
      )
    } else if (e.type === 'die') {
      this.die(e.a)
    } else if (e.type === 'shed') {
      // Half of it comes off, and the rest comes down.
      const s = this.place(e.a.s, 0)
      const at = s.p.clone().addScaledVector(s.n, 1.9 * u)
      this.spray(at, s.n, 70, (i) => new Color(['#b9c0e6', '#ff4d6d', '#ffd34d'][i % 3]), 7, 0.11, 1.1)
      this.ring(s.p, s.n, 3.6, new Color('#ff4d6d'), 0.8)
      this.shake = Math.max(this.shake, 0.6)
    } else if (e.type === 'stomp') {
      const s = this.place(e.a.s, 0)
      this.ring(s.p, s.n, 3, new Color('#ff7a3a'), 0.7)
      this.spray(s.p, s.n, 20, new Color('#ffb27a'), 6, 0.08)
      this.shake = Math.max(this.shake, 0.6)
    } else if (e.type === 'land') {
      // Out of the portal: a flash, sparks, a ring when it is not just one of many.
      const s = this.place(e.a.s, e.a.side)
      const boss = e.a.k.boss
      this.shine(s.p.clone().addScaledVector(s.n, 0.3 * u), new Color('#6bffb0'), boss ? 2.4 : 0.9, boss ? 0.5 : 0.25)
      const mouth = this.place(0.3, 0)
      this.spray(
        mouth.p.clone().addScaledVector(mouth.n, 0.25 * u),
        mouth.n,
        boss ? 40 : 4,
        (i) => (i % 3 !== 0 ? new Color('#7dffb8') : WHITE),
        boss ? 7 : 4,
        0.04,
        0.5,
        0.6,
      )
      if (boss || clock.value - this.lastLand > 0.16) {
        this.lastLand = clock.value
        this.ring(mouth.p, mouth.n, boss ? 4 : 1.7, new Color('#7dffb8'), boss ? 0.8 : 0.4)
      }
      if (boss) {
        this.shake = Math.max(this.shake, 0.4)
      }
    } else if (e.type === 'leak') {
      const s = this.place(this.route.length, 0)
      this.ring(s.p, s.n, 3.4, new Color('#ff3020'), 0.8)
      this.spray(s.p, s.n, 24, (i) => (i % 2 !== 0 ? new Color('#ff4a2a') : new Color('#ffd34d')), 6, 0.09)
      this.shake = Math.max(this.shake, 0.35 + e.cost * 0.05)
    } else if (e.type === 'build' || e.type === 'upgrade') {
      const pad = siteOf(e.arm.site)
      const c = new Color(HUE[e.arm.id])
      this.ring(pad.p, pad.n, e.type === 'build' ? 1.5 : 2, c, 0.6, e.type === 'upgrade' ? 0.7 : 0)
      this.spray(
        pad.p.clone().addScaledVector(pad.n, 0.4 * u),
        pad.n,
        e.type === 'build' ? 14 : 30,
        (i) => (i % 3 !== 0 ? c : WHITE),
        5,
        0.06,
      )
      if (e.type === 'upgrade') {
        // It glows up: a light over it, and sparks rising.
        this.shine(pad.p.clone().addScaledVector(pad.n, 0.9 * u), c, 2.6, 0.55)
        this.spray(
          pad.p.clone().addScaledVector(pad.n, 0.2 * u),
          pad.n,
          22,
          (i) => (i % 2 !== 0 ? c : WHITE),
          3,
          0.035,
          1,
          1,
        )
      } else {
        // It comes down hard: dust ring and a bang when it lands.
        this.later.push({
          t: 0.16,
          f: () => {
            const dust = (i: number) => (i % 2 !== 0 ? new Color('#d8d0c2') : new Color('#a9a396'))
            this.spray(pad.p.clone().addScaledVector(pad.n, 0.08 * u), pad.n, 22, dust, 3.4, 0.07, 0.6, 0)
            this.ring(pad.p, pad.n, 2.3, new Color('#e8e2d2'), 0.35)
            this.shine(pad.p.clone().addScaledVector(pad.n, 0.2 * u), WHITE, 1, 0.12)
            this.shake = Math.max(this.shake, 0.1)
          },
        })
      }
    } else if (e.type === 'yesterday') {
      this.shake = Math.max(this.shake, 0.5)
    }
  }

  private burst(e: Extract<Event, { type: 'burst' }>) {
    const { u } = this.route
    const s = this.place(e.s, e.side)
    const centre = s.p.clone().addScaledVector(s.n, 0.35 * u)
    const personal = e.tier === 5
    this.shine(centre, new Color('#ffd0f4'), personal ? 2 : 1 + e.area * 0.4, 0.2)
    this.scorch(s.p, s.n, personal ? 0.9 : 0.7 + e.area * 0.3, new Color('#ff8ad8'))
    this.ring(s.p, s.n, Math.max(1, e.area), HUES[Math.floor(Math.random() * 8)]!, 0.6, 1)
    this.spray(centre, s.n, personal ? 26 : 12 + Math.round(e.area * 5), (i) => HUES[i % 8]!, 4.5, 0.065, 0.7)
    if (e.tier === 4) {
      this.shake = Math.max(this.shake, 0.18)
    }
    const room = Math.max(0, 150 - this.spirits.length)
    const list = e.hit.slice(0, 14)
    const packed = this.crowd.thick(e.s)
    const each = personal
      ? 14
      : Math.max(2, Math.min(6 - Math.round(packed * 3), Math.floor(room / Math.max(1, list.length))))
    for (const a of list) {
      const at = this.crowd.at.get(a.id)
      if (!at || this.spirits.length > 170) {
        continue
      }
      const main = a === e.one
      const n = main && !personal ? each + 2 : each
      const wide = (personal ? 1.35 : 0.55 + e.area * 0.35) * u
      const right = V().crossVectors(s.t, s.n)
      const turn = Math.random() * TAU
      for (let i = 0; i < n; i++) {
        const ang = turn + (i / n) * TAU
        const out = s.t
          .clone()
          .multiplyScalar(Math.cos(ang))
          .addScaledVector(right, Math.sin(ang))
          .multiplyScalar(wide * (0.8 + Math.random() * 0.3))
        const color = HUES[(i + Math.floor(turn * 3)) % 8]!
        // They all look at what they turned out to be.
        const q = stand(s.n, out.clone().negate().normalize())
        const base = {
          t: 0,
          life: personal ? 0.85 : 0.62,
          home: at.p.clone(),
          out,
          up: s.n.clone(),
          q,
          color,
          size: at.size * (a.k.boss ? 0.8 : 1),
          phase: i * 2,
          seed: i * 0.37 + a.id,
          mode: 'regret' as const,
          delay: personal ? i * 0.022 : Math.random() * 0.05,
        }
        this.spirits.push({ ...base, kind: a.kind })
        if ((a.kind === 'grey' || a.kind === 'cloak') && i % 2 === 0) {
          this.spirits.push({ ...base, kind: i % 4 === 0 ? (a.id + i) % 4 : (a.id + 1) % 4 })
        }
      }
    }
  }

  private die(a: Alien) {
    const { u } = this.route
    const at = this.crowd.at.get(a.id)
    const s = this.place(a.s, a.side)
    const p = at ? at.mid.clone() : s.p.clone().addScaledVector(s.n, 0.4 * u)
    const c = new Color(
      {
        grey: '#8ff0c4',
        marine: '#5fc8ff',
        blob: '#ff5bb8',
        bit: '#ff8fd0',
        saucer: '#ffc93d',
        cloak: '#a06bff',
        tripod: '#ff7a3a',
        mother: '#c08bff',
      }[a.kind],
    )
    if (a.k.boss) {
      for (let i = 0; i < 5; i++) {
        this.shine(
          p
            .clone()
            .addScaledVector(s.b, (Math.random() - 0.5) * 2 * u)
            .addScaledVector(s.t, (Math.random() - 0.5) * 2 * u),
          i % 2 !== 0 ? c : WHITE,
          3,
          0.3 + i * 0.12,
        )
      }
      this.spray(p, s.n, 130, (i) => (i % 3 !== 0 ? c : new Color('#ffe9a8')), 10, 0.14, 1.3)
      this.ring(s.p, s.n, 6, c, 1)
      this.ring(s.p, s.n, 4, WHITE, 0.7)
      this.shake = 1.3
      return
    }
    this.crowd.corpse(a)
    this.shine(p, c, 0.8, 0.18)
    this.spray(
      p,
      s.n,
      a.kind === 'bit' ? 5 : a.kind === 'saucer' ? 16 : 9,
      (i) => (i % 4 !== 0 ? c : WHITE),
      a.kind === 'blob' ? 5 : 3.6,
      a.kind === 'blob' ? 0.1 : 0.06,
      0.55,
    )
  }

  /** Called for every alien before it is drawn: may move it, and hangs ghosts on it. */
  dress(a: Alien, at: { p: Vector3; q: Quaternion; n: Vector3; mid: Vector3; size: number }) {
    const { u } = this.route
    for (const f of this.folds) {
      if (!f.busy || f.alien !== a || a.k.boss) {
        continue
      }
      const k = this.foldK(f)
      v_.copy(f.a())
        .addScaledVector(at.n, -0.36 * at.size * u * 0.7)
        .sub(at.p)
      at.p.addScaledVector(v_, k)
      at.mid.addScaledVector(v_, k)
      break
    }
    if (a.hold > 0) {
      const h = this.holes.find((x) => x.dot && Math.abs(x.dot.s - a.knot) < 0.01)
      if (h) {
        // Round and round, a little closer each time.
        const ang = a.age * (3 + (a.id % 3)) + a.id * 2.4
        const r = (0.55 + ((a.id * 0.618) % 1) * 0.5) * u
        const sp = this.place(must(h.dot, 'dot').s, 0)
        v_.copy(h.at)
          .addScaledVector(sp.t, Math.cos(ang) * r)
          .addScaledVector(sp.b, Math.sin(ang) * r)
          .addScaledVector(sp.n, -0.5 * u)
          .sub(at.p)
        const k = 0.85 * clamp(must(h.dot, 'dot').t * 3)
        at.p.addScaledVector(v_, k)
        at.mid.addScaledVector(v_, k)
      }
    }
    if (a.gone > 0) {
      // Several of it arrive, one after the other, late.
      for (let i = 0; i < 4; i++) {
        const lag = (i + 1) * 0.42 * Math.min(1, a.gone * 1.6 + 0.12)
        const s = this.place(a.s - lag, a.side)
        this.crowd.ghost({
          kind: a.kind,
          p: s.p.addScaledVector(s.n, a.fly ? 0.95 * u : 0),
          q: stand(s.n, s.t, q_).clone(),
          size: at.size,
          color: i % 2 !== 0 ? LATE : new Color('#fff0c8'),
          alpha: 0.85 - i * 0.17,
          phase: a.age * 9 - i,
          seed: a.id,
        })
      }
    } else if (a.slowT > 0) {
      const packed = this.crowd.thick(a.s)
      for (let i = 0; i < (packed > 0.2 ? 1 : 2); i++) {
        const s = this.place(a.s - (i + 1) * 0.3, a.side)
        this.crowd.ghost({
          kind: a.kind,
          p: s.p.addScaledVector(s.n, (a.fly ? 0.95 : 0) * u),
          q: at.q,
          size: at.size,
          color: LATE,
          alpha: (0.5 - i * 0.2) * clamp(a.slowT * 2) * (1 - 0.65 * packed),
          phase: a.age * 7 - i * 1.5,
          seed: a.id,
        })
      }
    }
  }
  private foldK(f: Fold) {
    if (f.t < f.time) {
      return ease(clamp((f.t / f.time - 0.2) / 0.8))
    }
    if (f.t < f.time + f.hold) {
      return 1
    }
    return 1 - ease(clamp((f.t - f.time - f.hold) / 0.14))
  }

  update(dt: number, sim: Sim, warp: Warp | null, camera: PerspectiveCamera) {
    const { u } = this.route
    this.shake = Math.max(0, this.shake - dt * 1.8)
    this.later = this.later.filter((l) => ((l.t -= dt) > 0 ? true : (l.f(), false)))
    // Bits.
    for (let i = 0; i < BITS; i++) {
      const b = this.bit[i]!
      if (b.life <= 0) {
        continue
      }
      b.life -= dt
      b.v.addScaledVector(b.g, dt).multiplyScalar(1 - dt * 1.6)
      b.p.addScaledVector(b.v, dt)
      const s = b.life <= 0 ? 0 : b.size * Math.min(1, (b.life / b.max) * 1.8)
      q_.set(Math.sin(b.spin + b.life * 9), Math.cos(b.spin), Math.sin(b.spin * 2), Math.cos(b.life * 9)).normalize()
      this.bits.setMatrixAt(i, m_.compose(b.p, q_, s_.setScalar(s)))
    }
    this.bits.instanceMatrix.needsUpdate = true
    for (const r of this.rings) {
      if (!r.mesh.visible) {
        continue
      }
      r.t += dt
      const t = clamp(r.t / r.life)
      r.mesh.scale.setScalar(r.size * (0.25 + 0.75 * (1 - (1 - t) ** 3)))
      r.u.uT.value = t
      let near = 0
      for (const o of this.rings) {
        if (o.mesh.visible && o.mesh.position.distanceToSquared(r.mesh.position) < (0.5 * (o.size + r.size)) ** 2) {
          near += 1 - clamp(o.t / o.life)
        }
      }
      r.u.uDim.value = 1 / Math.max(1, near * 0.6)
      if (t >= 1) {
        r.mesh.visible = false
      }
    }
    for (const r of this.scorches) {
      if (!r.mesh.visible) {
        continue
      }
      r.t += dt
      r.u.uT.value = clamp(r.t / r.life)
      if (r.t >= r.life) {
        r.mesh.visible = false
      }
    }
    let n = 0
    this.glow = this.glow.filter((g) => (g.t += dt) < g.life)
    for (const g of this.glow) {
      const k = 1 - g.t / g.life
      this.glows.setMatrixAt(n, m_.makeScale(g.size, g.size, g.size).setPosition(g.p))
      // Many at one place share the light of a few.
      let near = 0
      for (const o of this.glow) {
        if (o.p.distanceToSquared(g.p) < (0.7 * (o.size + g.size)) ** 2) {
          near += 1 - o.t / o.life
        }
      }
      this.glowA.setXYZW(n++, g.c.r, g.c.g, g.c.b, (k * 1.5) / Math.max(1, near * 0.75))
    }
    this.glows.count = n
    this.glows.instanceMatrix.needsUpdate = this.glowA.needsUpdate = true

    // Those who might have been: out, a look, and back in on top of whoever was there.
    this.spirits = this.spirits.filter((s) => {
      s.t += dt
      const t = (s.t - s.delay) / s.life
      if (t < 0) {
        return true
      }
      if (t >= 1) {
        if (s.mode === 'regret' && Math.random() < 0.3) {
          this.shine(s.home.clone().addScaledVector(s.up, 0.3 * u), s.color, 0.6, 0.14)
        }
        return false
      }
      if (s.mode === 'regret') {
        const k = t < 0.34 ? 1 - (1 - t / 0.34) ** 3 : t < 0.58 ? 1 : 1 - ((t - 0.58) / 0.42) ** 3
        const hop = Math.sin(clamp(t / 0.34) * Math.PI) * 0.45 * u
        this.crowd.ghost({
          kind: s.kind,
          p: v_.copy(s.home).addScaledVector(s.out, k).addScaledVector(s.up, hop).clone(),
          q: s.q,
          size: s.size * (t < 0.58 ? 1 : 0.6 + 0.4 * k),
          color: s.color,
          alpha: 0.95,
          phase: s.phase + s.t * 8,
          seed: s.seed,
          up: t < 0.34 ? 1 : 0,
        })
      } else {
        const k = t * t
        const p = s.home.clone().lerp(s.out, k)
        const to = s.out.clone().sub(s.home).normalize()
        this.crowd.ghost({
          kind: s.kind,
          p,
          q: q_.setFromUnitVectors(V(0, 0, 1), to).clone(),
          size: s.size * (1 - 0.75 * k),
          color: s.color,
          alpha: 1,
          phase: s.t * 20,
          seed: s.seed,
          up: 1,
          stretch: 1.6 * Math.sin(t * Math.PI),
        })
      }
      return true
    })

    // Lightning, which walks.
    let bars = 0
    this.bolts = this.bolts.filter((b) => (b.t += dt) < b.life)
    for (const b of this.bolts) {
      const a = b.a()
      const e = b.b()
      const len = a.distanceTo(e)
      const k = 1 - b.t / b.life
      const steps = b.straight ? 1 : Math.min(12, Math.max(4, Math.round(len / (0.28 * u))))
      const from = a.clone()
      const flick = Math.floor(b.t * 32)
      for (let i = 1; i <= steps && bars < 699; i++) {
        const t = i / steps
        const p = a.clone().lerp(e, t)
        if (!b.straight) {
          p.addScaledVector(b.up, Math.sin(t * Math.PI) * (0.35 * u + len * 0.12))
        }
        if (i < steps) {
          const j = b.seed + i * 7.3 + flick * 3.1
          p.x += Math.sin(j * 12.9) * 0.15 * u
          p.y += Math.sin(j * 78.2) * 0.15 * u
          p.z += Math.sin(j * 37.7) * 0.15 * u
        }
        const d = p.clone().sub(from)
        const l = d.length()
        const th = b.thick * u * (0.35 + 0.65 * k)
        this.bars.setMatrixAt(
          bars,
          m_.compose(
            from,
            q_.setFromUnitVectors(V(0, 0, 1), d.divideScalar(l !== 0 ? l : 1)),
            s_.set(th, th, l * 1.06),
          ),
        )
        this.bars.setColorAt(bars++, c_.copy(b.color).multiplyScalar(1.2 + k * 1.6))
        from.copy(p)
      }
    }
    this.bars.count = bars
    this.bars.instanceMatrix.needsUpdate = true
    if (this.bars.instanceColor) {
      this.bars.instanceColor.needsUpdate = true
    }

    for (const l of this.lobs) {
      if (!l.busy) {
        continue
      }
      l.t += dt / l.time
      if (l.t >= 1) {
        l.busy = l.mesh.visible = false
        continue
      }
      l.mesh.position.lerpVectors(l.from, l.to, l.t).addScaledVector(l.up, Math.sin(l.t * Math.PI) * 0.9 * u)
      l.mesh.rotation.x += dt * 9
      if (Math.random() < 0.6) {
        this.shine(l.mesh.position, HUES[(l.hue + Math.floor(l.t * 8)) % 8]!, 0.32, 0.22)
      }
    }

    for (const c of this.cones) {
      if (!c.mesh.visible) {
        continue
      }
      c.t += dt * 2.2
      if (c.t >= 1 || !c.arm) {
        c.mesh.visible = false
        continue
      }
      const from = this.muzzle(c.arm)
      v_.copy(c.to).sub(from)
      const l = v_.length()
      c.mesh.position.copy(from)
      c.mesh.quaternion.setFromUnitVectors(V(0, 0, 1), v_.divideScalar(l))
      c.mesh.scale.set(0.5 * u, 0.5 * u, l)
      c.u.uOn.value = Math.sin(Math.min(1, c.t * 1.3) * Math.PI) ** 0.5
    }

    let folded = 0
    for (const f of this.folds) {
      if (!f.busy) {
        continue
      }
      f.t += dt
      const end = f.time + f.hold + 0.14
      if (f.t >= end) {
        f.busy = f.mesh.visible = false
        f.alien = null
        continue
      }
      const k = this.foldK(f)
      const a = f.a()
      if (f.alien && !f.alien.dead && f.t < f.time * 0.4) {
        const s = this.place(f.alien.s, f.alien.side)
        f.b.copy(s.p).addScaledVector(s.n, (f.alien.fly ? 1.3 : 0.4) * u)
      }
      const un = f.u
      un.uA.value.copy(a)
      un.uB.value.copy(f.b)
      un.uUp.value.copy(siteOf(must(f.arm, 'arm').site).n)
      un.uK.value = k
      un.uShow.value =
        Math.min(1, (f.t / f.time) * 4) * (f.t > f.time + f.hold ? 1 - (f.t - f.time - f.hold) / 0.14 : 1)
      if (warp && folded < FOLDS && f.tier !== 5) {
        const A = v_.copy(a).project(camera)
        const [ax, ay] = [A.x * 0.5 + 0.5, A.y * 0.5 + 0.5]
        const B = v_.copy(f.b).project(camera)
        warp.fold[folded]!.set(ax, ay, B.x * 0.5 + 0.5, B.y * 0.5 + 0.5)
        warp.crease[folded]!.set(k * 0.85 * (f.t > f.time ? 0.6 : 1), f.tier === 4 ? 0.11 : 0.055, 0, 0)
        folded++
      }
    }
    if (warp) {
      for (let i = folded; i < FOLDS; i++) {
        warp.crease[i]!.x = 0
      }
    }

    let lens = 0
    for (const h of this.holes) {
      if (!h.root.visible) {
        continue
      }
      if (!h.dot) {
        h.out -= dt * 5
      }
      const want = h.dot
        ? (h.dot.eat ? 1.15 : 0.62 + h.dot.area * 0.12) * (0.92 + 0.08 * Math.sin(clock.value * 11))
        : 0
      h.size += (want - h.size) * Math.min(1, dt * (h.dot ? 7 : 14))
      if (!h.dot && h.out <= 0) {
        h.root.visible = false
        continue
      }
      h.root.scale.setScalar(Math.max(0.001, h.size * u))
      if (warp && lens < LENSES) {
        const d = camera.position.distanceTo(h.at)
        const p = v_.copy(h.at).project(camera)
        if (p.z < 1) {
          warp.lens[lens++]!.set(
            p.x * 0.5 + 0.5,
            p.y * 0.5 + 0.5,
            (h.size * u * 1.5) / d / Math.tan((camera.fov * Math.PI) / 360) / 2,
            h.size > 0.05 ? 0.75 : 0,
          )
        }
      }
    }
    if (warp) {
      for (let i = lens; i < LENSES; i++) {
        warp.lens[i]!.w = 0
      }
    }

    // Waves in the metal.
    const slots = this.road.uniforms.uSw.value
    this.swells = this.swells.filter((s) => {
      s.dead ||= !sim.swells.includes(s.w)
      s.k = s.dead ? s.k - dt * 3.5 : Math.min(1, s.k + dt * 5)
      if (s.dead) {
        s.w.s -= 7.5 * dt * Math.max(0, s.k)
      }
      return s.k > 0
    })
    slots.forEach((v, i) => {
      const s = this.swells[this.swells.length - 1 - i]
      if (!s) {
        return void v.set(-99, 0, 1, 0)
      }
      v.set(s.w.s, s.w.big * ease(s.k), 0.75 + s.w.big * 0.45, 0)
      if (!s.dead && Math.random() < 0.7) {
        const p = this.place(s.w.s, (Math.random() - 0.5) * 1.4)
        this.spray(
          p.p.clone().addScaledVector(p.n, s.w.big * ease(s.k) * u),
          p.n,
          1,
          i % 2 !== 0 ? new Color('#e8ffff') : new Color('#7ff5e4'),
          2.4,
          0.05,
          0.5,
        )
      }
    })
  }

  dispose() {
    for (const j of this.junk) {
      j.dispose()
    }
  }
}
const c_ = new Color()
