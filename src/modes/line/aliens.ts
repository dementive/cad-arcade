import { must } from '../../core/must'
import type { Color, Object3D } from 'three'
import {
  CustomBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  BufferGeometry,
  CircleGeometry,
  DynamicDrawUsage,
  FrontSide,
  GreaterDepth,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Alien, Sim } from './sim'
import { along, type Road, Spot } from './ground'
import { clamp, clock, ease, SPECTRUM, stand, detail } from './kit'
import { creatures, hats } from './creatures'
import type { Route } from './route'
import type { AlienId } from './tables'
import type { Boss } from './bosses'
import { Mother, Tripod } from './bosses'

/* The crowd of aliens: every walker is posed on the graphics chip from a few shared shapes. The big ones are in bosses.ts. */

export { portrait } from './bosses'

/** iA: phase, stride, arms up, squash. iB: flash, cloaked, seed, lean. iD: chill, heat, dying, kind. */
const POSE = /* glsl */ `
  attribute vec4 aLimb, aMat, iA, iB, iD; uniform float uClock; varying vec4 vB, vD; varying vec2 vM;
  mat3 ry(float a){ float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
  mat3 rz(float a){ float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
  mat3 rx(float a){ float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
  float soft(float t){ t = clamp(t, 0., 1.); return t * t * (3. - 2. * t); }
  void pose(inout vec3 p, inout vec3 n){
    float id = aLimb.x; vec3 o = aLimb.yzw; float ph = iA.x, A = iA.y, up = iA.z, seed = iB.z;
    float sw = A / .85, L = aMat.z, dth = iD.z, kind = iD.w;
    float hit = (iB.x > 1.5 ? iB.x - 1. : iB.x);
    float u = fract(ph / 6.2832);
    mat3 m = mat3(1.);
    bool leg = id == 1. || id == 2. || id == 10. || id == 11.;
    if (leg) {
      // The foot stays where it was put for half of every step, and moves along with the ground at the speed of the body.
      float uu = fract(u + ((id == 2. || id == 11.) ? .5 : 0.));
      float th, kn;
      if (uu < .5) { th = 4. * uu - 1.; kn = .1; } else { float s = (uu - .5) * 2.; th = cos(3.14159 * s); kn = sin(3.14159 * s); }
      float a = A * th;
      if (id < 3.) m = ry(a);
      else {
        mat3 k = ry(kn * 1.15 * min(1., sw * 1.1)); vec3 hip = vec3(0., o.y, L);
        p = k * (p - o) + o; n = k * n; p = ry(a) * (p - hip) + hip; n = ry(a) * n;
      }
    }
    else if (id == 3.) m = ry(-sin(ph) * .8 * A - up * (2.6 + .35 * sin(uClock * 17. + seed * 9.)));
    else if (id == 4.) m = ry((kind == 1. ? .1 : .8) * sin(ph) * A - up * (2.6 + .35 * sin(uClock * 15. + seed * 5.)));
    else if (id == 5.) m = rz(sin(uClock * 1.7 + seed * 40.) * .3 * (1. - up)) * ry(sin(ph * 2.) * .05 * sw + up * .3 - hit * .55);
    else if (id == 6.) { m = ry(-sin(ph) * .5 * sw - up * 2.4); if (fract(seed * 7.3) < .6) { p = o; } }
    else if (id == 8.) m = rz(uClock * 3. + seed * 6.);
    else if (id == 12.) m = rz(sin(ph) * .05 * sw) * ry(sin(ph * 2.) * .03 * sw);
    p = m * (p - o) + o; n = m * n;
    if (id == 7.) { float w = sin(p.z * 9. - uClock * 6. + seed * 20.) * .035 + sin(atan(p.y, p.x) * 3. + uClock * 4. + seed * 9.) * .025; p.xy *= 1. + w * 1.6; }
    if (id == 9.) { float f = max(0., .5 - p.z); p.x -= f * f * (.5 + .9 * sw); p.y += sin(uClock * 7. + p.z * 8. + seed * 30.) * f * .07; }
    // Feelers, tails and hoods lag behind and trail off.
    float ws = aMat.w * aMat.w;
    if (ws > 0. && id != 8.) { p.y += ws * (sin(uClock * 4.3 + seed * 37. + p.z * 6.) * .035 + sin(ph) * .03 * sw); p.z += ws * sin(uClock * 5. + seed * 21.) * .012; p.x -= ws * .03 * sw; }
    if (L > 0.) {
      // The body is as high as the leg it stands on; and rocks a little over it.
      p.z -= L * (1. - cos(A * (2. * fract(2. * u) - 1.)));
      if (!leg) p.y -= .012 * sw * sin(ph);
    }
    if (dth > 0.) {
      float t = dth;
      if (kind == 0.) { float f = soft(t * 2.2); vec3 pv = vec3(-.04, 0., .1); mat3 r = ry(-1.5 * f); p = r * (p - pv) + pv; n = r * n; p *= 1. - soft((t - .65) * 3.) * .5; }
      else if (kind == 1.) {
        float f = soft(t * 1.8); vec3 pv = vec3(.16, 0., 0.); float lift = id == 12. ? 1.5 : 1.;
        p.z -= .1 * soft(t * 4.); mat3 r = ry(1.5 * f * lift); p = r * (p - pv) + pv; n = r * n; p *= 1. - soft((t - .7) * 3.) * .4;
      }
      else if (kind == 2.) {
        float pop = soft(t / .15), c = soft((t - .15) / .4);
        p.xy *= (1. + .35 * pop * (1. - c)) * (1. + .7 * c); p.z *= (1. + .3 * pop * (1. - c)) * (1. - .86 * c);
      }
      else if (kind == 3.) { mat3 r = rz(t * 16.) * rx(t * .9); p = r * p; n = r * n; p.z -= .85 * t * t; p *= 1. - soft((t - .75) * 4.) * .6; }
      else { float f = soft(t * 1.4); p.xy *= 1. - f * .9; p.z *= 1. + t * .3; mat3 r = rz(t * 7.); p = r * p; n = r * n; p.z += t * .25; }
    }
    p.z *= 1. + iA.w; p.xy *= 1. / sqrt(max(.2, 1. + iA.w));
    p = ry(iB.w) * p; n = ry(iB.w) * n;
  }`

export interface Ghost {
  kind: AlienId | number
  p: Vector3
  q: Quaternion
  size: number
  color: Color
  alpha: number
  phase: number
  seed: number
  lean?: number
  up?: number
  stretch?: number
}

const CAP = 330
const GHOSTS = 260
type Set3 = {
  mesh: InstancedMesh
  a: InstancedBufferAttribute
  b: InstancedBufferAttribute
  d: InstancedBufferAttribute
  n: number
}
/** The code of each kind in `POSE`. */
const CODE: Partial<Record<AlienId, number>> = { grey: 0, marine: 1, blob: 2, bit: 2, saucer: 3, cloak: 4 }
/** How wide a step has to be, in radians at the hip, for the foot to move as fast as the body: 0.21 / (hip height * size). */
export const STRIDE: Partial<Record<AlienId, number>> = { grey: 0.89, marine: 0.67, cloak: 0.71 }
/** How long they take to die, in seconds. */
const DYING: Partial<Record<AlienId, number>> = {
  grey: 0.8,
  marine: 1.1,
  blob: 0.7,
  bit: 0.5,
  saucer: 0.95,
  cloak: 0.9,
}
interface Corpse {
  kind: AlienId
  p: Vector3
  q: Quaternion
  size: number
  phase: number
  seed: number
  t: number
}

const flash = (f: string) =>
  f
    .replace(
      '#include <common>',
      `#include <common>\nvarying vec4 vB, vD; varying vec2 vM; uniform float uClock;\n${SPECTRUM}`,
    )
    .replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
      if (vD.z > .5) { float dn = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))); if (dn < (vD.z - .5) * 2.1) discard; }
      if (vB.y > .02) { float e = 1. - abs(dot(normalize(vNormal), normalize(vViewPosition)));
        if (e < .3 + vB.y * .32 && fract(gl_FragCoord.y * .125 + uClock * 2.) < vB.y) discard; if (e < .62 * vB.y) discard; }`,
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      if (vM.y > 4.) { if (fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) < .58) discard; }
      float sv = fract(vB.z * 7.13);
      float lm = dot(diffuseColor.rgb, vec3(.3, .59, .11));
      diffuseColor.rgb = max(vec3(0.), mix(vec3(lm), diffuseColor.rgb, 1.3)) * .88;
      diffuseColor.rgb *= vec3(.93 + .14 * sv, .97 + .06 * fract(vB.z * 3.1), 1.04 - .1 * sv);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.55, .85, 1.25) + vec3(.03, .07, .12), vD.x * .6);
      diffuseColor.rgb *= 1. - vD.y * .45;`,
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor * (1. + max(vM.y, -.6)), .06, 1.) * (1. - .5 * vD.x);`,
    )
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * vM.x + vec3(1., .4, .07) * vD.y * (.45 + .2 * sin(uClock * 29. + vB.z * 20.)) * (.5 + 1.1 * pow(1. - max(0., dot(normalize(vNormal), normalize(vViewPosition))), 1.4));`,
    )
    .replace(
      '#include <opaque_fragment>',
      `
      float nvA = max(0., dot(normal, normalize(vViewPosition)));
      float rimA = pow(1. - nvA, 2.4);
      // Thin and bright where light would come through; a cold crust where it is slowed.
      outgoingLight += (diffuseColor.rgb * .6 + .1) * rimA * .16 + diffuseColor.rgb * pow(1. - nvA, 4.) * .3 * (vM.x + .1);
      outgoingLight += vec3(.35, .8, 1.3) * vD.x * (rimA * .8 + pow(nvA, 24.) * .25);
      vec3 zap = vB.x > 1.5 ? vec3(1.) - diffuseColor.rgb * .8 : vec3(1.);
      float hit = vB.x > 1.5 ? vB.x - 1. : vB.x;
      outgoingLight = mix(outgoingLight, zap * 1.5, clamp(hit, 0., 1.) * .62);
      if (vB.y > .02) outgoingLight = mix(outgoingLight, spectrum(rimA + uClock * .4) * 1.1, vB.y * .8);
      #include <opaque_fragment>`,
    )

export type Walker = 'grey' | 'marine' | 'blob' | 'saucer' | 'cloak'
const WALKERS: Array<Walker> = ['grey', 'marine', 'blob', 'saucer', 'cloak']
/** Two hundred of them, three times over: shared corners, and a coarser cut for shapes seen through metal and for ghosts. */
const CUTS = [0.66, 0.36, 0.45, 0.6]
const knitted = new Map<string, BufferGeometry>()
export const knit = (what: Walker | number, cut: number) => {
  const key = `${what}${cut}`
  let g = knitted.get(key)
  if (!g) {
    detail.k = CUTS[cut]!
    const whole = typeof what === 'number' ? hats()[what]! : creatures[what]()
    detail.k = 1
    if (cut !== 0) {
      whole.deleteAttribute('color')
    }
    whole.deleteAttribute('uv')
    knitted.set(key, (g = mergeVertices(whole, 1e-4)))
  }
  // Every world hangs its own numbers on it, so it gets its own, with the same corners.
  const own = new BufferGeometry()
  for (const [name, a] of Object.entries(g.attributes)) {
    own.setAttribute(name, a)
  }
  return own.setIndex(g.index)
}
/** Makes their shapes one at a time, once for as long as the page is open. */
export const knitAll = async (pause: () => Promise<void>) => {
  for (const w of WALKERS) {
    for (const cut of [0, 1, 2]) {
      knit(w, cut)
      await pause()
    }
  }
}

/** What the walkers are made of: posed on the chip, shaded by what happened to them. */
const bodyMaterial = () => {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.6,
    metalness: 0.03,
    envMapIntensity: 0.62,
  })
  material.onBeforeCompile = (s) => {
    s.uniforms.uClock = clock
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${POSE}`)
      .replace(
        '#include <beginnormal_vertex>',
        'vec3 posed = position; vec3 objectNormal = normal; pose(posed, objectNormal); vB = iB; vD = iD; vM = aMat.xy; if (aLimb.x == 8.) vM.x *= .2 + .8 * step(0., sin(uClock * 5.5 + aMat.w * 37.));',
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = posed;')
    s.fragmentShader = flash(s.fragmentShader)
  }
  return material
}

export class Crowd {
  readonly root = new Group()
  private readonly bodies = new Map<AlienId, Set3 & { x: InstancedMesh }>()
  private readonly ghosts = new Map<AlienId | number, Set3 & { c: InstancedBufferAttribute }>()
  private readonly shade: InstancedMesh
  private readonly bars: InstancedMesh
  private readonly barAt: InstancedBufferAttribute
  private readonly walk = new Map<number, number>()
  private readonly chill = new Map<number, number>()
  private readonly beats = new Map<number, number>()
  private corpses: Array<Corpse> = []
  /** Somebody put a foot down hard: where, which way is up, how big, and what kind. */
  step: ((p: Vector3, n: Vector3, size: number, kind: AlienId) => void) | null = null
  private readonly bosses = new Map<number, Boss>()
  private readonly junk: Array<{ dispose: () => void }> = []
  private readonly spot = new Spot()
  private readonly m = new Matrix4()
  private readonly s = new Vector3()
  private readonly v = new Vector3()
  readonly at = new Map<number, { p: Vector3; q: Quaternion; n: Vector3; mid: Vector3; size: number }>()

  /** How many there are on each stretch of road. */
  private readonly packed = new Float32Array(400)
  /** 0 where there is room, 1 where they stand on each other: light is held back there, or the crowd is one bright heap. */
  thick(s: number) {
    const i = Math.max(1, Math.min(398, Math.floor(s / 0.8)))
    return clamp((this.packed[i - 1]! + this.packed[i]! + this.packed[i + 1]! - 3) / 9)
  }

  readonly scene: Object3D
  readonly route: Route
  readonly road: Road
  constructor(scene: Object3D, route: Route, road: Road) {
    this.scene = scene
    this.route = route
    this.road = road
    scene.add(this.root)
    const material = bodyMaterial()
    // Seen through the metal: a flat shape, so nobody gets past unnoticed.
    const through = new ShaderMaterial({
      uniforms: { uClock: clock, uU: { value: route.u } },
      // Drawn a little nearer than it is: otherwise its own back would show through its front.
      vertexShader: `${POSE} uniform float uU; void main(){ vec3 p = position, n = normal; pose(p, n); vB = iB; vec4 q = modelViewMatrix * instanceMatrix * vec4(p, 1.); q.xyz *= 1. - 2.2 * uU / length(q.xyz); gl_Position = projectionMatrix * q; }`,
      fragmentShader: 'varying vec4 vB; void main(){ gl_FragColor = vec4(1., .36, .22, .5); }',
      transparent: true,
      depthWrite: false,
      depthFunc: GreaterDepth,
    })
    const ghost = new ShaderMaterial({
      uniforms: { uClock: clock },
      vertexShader: `${POSE} attribute vec4 iC; varying vec4 vC; varying vec3 vN, vV; void main(){ vec3 p = position, n = normal; pose(p, n); vB = iB; vC = iC; vec4 q = modelViewMatrix * instanceMatrix * vec4(p, 1.); vN = normalMatrix * mat3(instanceMatrix) * n; vV = -q.xyz; gl_Position = projectionMatrix * q; }`,
      fragmentShader: `varying vec4 vB, vC; varying vec3 vN, vV; void main(){ float nv = abs(dot(normalize(vN), normalize(vV))); float f = pow(1. - nv, 1.6); float g = pow(nv, 14.) * .5; gl_FragColor = vec4(vC.rgb * (.34 + 1.25 * f + g), 1.); float a = vC.a * (.3 + f * .75); gl_FragColor = vec4(gl_FragColor.rgb * a, a * .62); }`,
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      side: FrontSide,
    })
    this.junk.push(material, through, ghost)
    const instanced = (g: BufferGeometry, mat: MeshStandardMaterial | ShaderMaterial, cap: number): Set3 => {
      const a = new InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(DynamicDrawUsage)
      const b = new InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(DynamicDrawUsage)
      const d = new InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(DynamicDrawUsage)
      g.setAttribute('iA', a)
      g.setAttribute('iB', b)
      g.setAttribute('iD', d)
      const mesh = new InstancedMesh(g, mat, cap)
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.frustumCulled = false
      mesh.count = 0
      this.junk.push(g, mesh)
      return { mesh, a, b, d, n: 0 }
    }
    for (const id of WALKERS) {
      const set = instanced(knit(id, 0), material, CAP)
      const flat = knit(id, 1)
      flat.setAttribute('iA', set.a)
      flat.setAttribute('iB', set.b)
      flat.setAttribute('iD', set.d)
      const x = new InstancedMesh(flat, through, CAP)
      this.junk.push(flat, x)
      x.instanceMatrix = set.mesh.instanceMatrix
      x.frustumCulled = false
      x.renderOrder = 2
      set.mesh.renderOrder = 3
      this.root.add(set.mesh, x)
      this.bodies.set(id, { ...set, x })
      this.ghosts.set(id, this.makeGhost(instanced(knit(id, 2), ghost, GHOSTS)))
    }
    ;[0, 1, 2, 3].forEach((i) => this.ghosts.set(i, this.makeGhost(instanced(knit(i, 3), ghost, GHOSTS))))

    const shadeMaterial = new ShaderMaterial({
      vertexShader:
        'varying vec2 vU; void main(){ vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader:
        'varying vec2 vU; void main(){ gl_FragColor = vec4(0., 0., .02, .6 * smoothstep(1., .2, length(vU))); }',
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    })
    this.shade = new InstancedMesh(new CircleGeometry(1, 20), shadeMaterial, CAP)
    this.shade.frustumCulled = false
    this.shade.renderOrder = 2
    const plate = new PlaneGeometry(1, 1)
    this.barAt = new InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(DynamicDrawUsage)
    plate.setAttribute('iP', this.barAt)
    const barMaterial = new ShaderMaterial({
      uniforms: { uU: { value: route.u } },
      vertexShader:
        'attribute vec4 iP; uniform float uU; varying vec2 vU; varying float vH; void main(){ vU = uv; vH = iP.w; vec4 c = modelViewMatrix * vec4(iP.xyz, 1.); c.xy += position.xy * vec2(.62, .1) * uU; c.z += .35 * uU; gl_Position = projectionMatrix * c; }',
      fragmentShader:
        'varying vec2 vU; varying float vH; void main(){ vec3 c = vH > .5 ? vec3(.35, 1., .45) : vH > .25 ? vec3(1., .75, .15) : vec3(1., .25, .2); bool in1 = vU.x > .04 && vU.x < .96 && vU.y > .2 && vU.y < .8; gl_FragColor = vec4(in1 && vU.x < .04 + vH * .92 ? c : vec3(.02, .025, .06), .92); }',
      transparent: true,
      depthWrite: false,
    })
    this.bars = new InstancedMesh(plate, barMaterial, CAP)
    this.bars.frustumCulled = false
    this.bars.renderOrder = 8
    this.junk.push(this.shade.geometry, shadeMaterial, plate, barMaterial, this.shade, this.bars)
    this.root.add(this.shade, this.bars)
  }

  private makeGhost(set: Set3) {
    const c = new InstancedBufferAttribute(new Float32Array(GHOSTS * 4), 4).setUsage(DynamicDrawUsage)
    set.mesh.geometry.setAttribute('iC', c)
    set.mesh.renderOrder = 9
    this.root.add(set.mesh)
    return { ...set, c }
  }

  /** One see-through copy, for this frame only. */
  ghost(g: Ghost) {
    const set = must(
      this.ghosts.get(g.kind === 'bit' ? 'blob' : g.kind === 'tripod' || g.kind === 'mother' ? 'saucer' : g.kind),
    )
    if (set.n >= GHOSTS || g.alpha < 0.01) {
      return
    }
    const i = set.n++
    set.mesh.setMatrixAt(i, this.m.compose(g.p, g.q, this.s.setScalar(g.size * this.route.u)))
    set.a.setXYZW(i, g.phase, 1, g.up ?? 0, g.stretch ?? 0)
    set.b.setXYZW(i, 0, 0, g.seed, g.lean ?? 0)
    set.c.setXYZW(i, g.color.r, g.color.g, g.color.b, g.alpha)
  }

  private readonly scaleOf = (kind: AlienId) =>
    kind === 'bit' ? 0.55 : kind === 'blob' ? 1.05 : kind === 'saucer' ? 1.15 : kind === 'marine' ? 1.2 : 1.18

  update(
    sim: Sim,
    dt: number,
    extra: (a: Alien, at: { p: Vector3; q: Quaternion; n: Vector3; mid: Vector3; size: number }) => void,
  ) {
    const { route, road, spot, v } = this
    const { u } = route
    for (const s of this.bodies.values()) {
      s.n = 0
    }
    for (const g of this.ghosts.values()) {
      g.n = 0
    }
    let shades = 0
    let bars = 0
    const seen = new Set<number>()
    this.packed.fill(0)
    for (const a of sim.aliens) {
      if (!a.dead) {
        this.packed[Math.max(0, Math.min(399, Math.floor(a.s / 0.8)))]!++
      }
    }
    for (const a of sim.aliens) {
      if (a.dead) {
        continue
      }
      seen.add(a.id)
      along(route, a.s, a.side, spot)
      const lift = a.fly ? 0 : road.swell(a.s)
      let at = this.at.get(a.id)
      const fresh = !at
      if (!at) {
        this.at.set(
          a.id,
          (at = { p: new Vector3(), q: new Quaternion(), n: new Vector3(), mid: new Vector3(), size: 1 }),
        )
      }
      const speed = a.speed * (a.slowT > 0 ? a.slow : 1)
      const carried = a.push > 0
      const held = a.hold > 0
      const phase = (this.walk.get(a.id) ?? a.id * 1.7) + dt * (carried ? 16 : held ? 20 : speed * 7.5)
      this.walk.set(a.id, phase)
      // They do not jump sideways or snap round corners.
      at.n.copy(spot.n)
      if (fresh) {
        at.p.copy(spot.p)
      }
      stand(spot.n, spot.t, spot.q)
      if (fresh) {
        at.q.copy(spot.q)
      } else {
        at.q.slerp(spot.q, 1 - Math.exp(-dt * 14))
      }
      at.p.copy(spot.p).addScaledVector(spot.n, lift * u)
      const arrive = ease(clamp(a.age * 1.8))
      let hover = 0
      const swing = a.kind === 'cloak' ? ((a.age * 0.9 + a.id * 0.37) % 1 < 0.68 ? 1.1 : 0) : 1
      let up = 0
      let squash = 0
      let tilt = 0
      if (a.kind === 'grey') {
        // Now and then one skips.
        if ((a.id * 7 + Math.floor(a.age * 0.6)) % 9 === 0) {
          hover = Math.abs(Math.sin(a.age * 0.6 * Math.PI)) * 0.22
        }
        if (a.s > route.length - 12) {
          up = 0.6
        }
      } else if (a.kind === 'blob' || a.kind === 'bit') {
        const hop = Math.sin(phase * 0.8)
        hover = Math.max(0, hop) * 0.3
        squash = hop > 0 ? 0.22 * hop : 0.3 * hop
      } else if (a.kind === 'saucer') {
        hover = 0.95 + Math.sin(a.age * 2.4 + a.id) * 0.1
        tilt = 0.16 + Math.sin(a.age * 1.9 + a.id) * 0.14
      }
      // Hit: the head snaps back and the whole body shrinks from it.
      if (a.hurt > 0 && a.kind !== 'blob' && a.kind !== 'bit') {
        squash -= a.hurt * 0.1
        tilt -= a.hurt * 0.3
      }
      if (carried) {
        up = 1
        tilt = -0.5
        hover += 0.08
      }
      if (held) {
        up = 1
        hover += 0.25 + 0.2 * Math.sin(a.age * 9 + a.id)
        tilt = Math.sin(a.age * 7 + a.id) * 0.9
        squash = 0.35
      }
      if (a.k.boss) {
        let boss = this.bosses.get(a.id)
        if (!boss) {
          boss = a.kind === 'tripod' ? new Tripod(route, road) : new Mother(route)
          if (boss instanceof Tripod) {
            boss.onStep = (p, n) => this.step?.(p, n, 3, 'marine')
          }
          this.bosses.set(a.id, boss)
          this.root.add(boss.root)
        }
        boss.update(a, spot, dt, arrive)
        at.mid.copy(boss.mid)
        at.size = a.k.size * 2.2
        extra(a, at)
        continue
      }
      at.p.addScaledVector(spot.n, hover * u)
      const size = this.scaleOf(a.kind) * (0.2 + 0.8 * arrive)
      at.size = size
      at.mid.copy(at.p).addScaledVector(spot.n, 0.36 * size * u)
      extra(a, at)
      if (a.gone > 0) {
        continue
      }
      if (a.hurt > 0.55 && a.by === 'choir') {
        at.p.addScaledVector(spot.b, Math.sin(clock.value * 90 + a.id) * 0.07 * u)
      }
      const set = must(this.bodies.get(a.kind === 'bit' ? 'blob' : a.kind))
      if (set.n >= CAP) {
        continue
      }
      const i = set.n++
      const look = 0.94 + 0.12 * ((a.id * 0.7548777) % 1)
      set.mesh.setMatrixAt(i, this.m.compose(at.p, at.q, this.s.setScalar(size * u * look)))
      set.a.setXYZW(i, phase, Math.min(1.3, (STRIDE[a.kind] ?? 1) * swing * (held ? 1.6 : 1)), up, squash)
      // Footfalls: the heavy ones raise dust.
      const beat = Math.floor((a.kind === 'blob' || a.kind === 'bit' ? phase * 0.8 : phase) / Math.PI)
      if (this.beats.get(a.id) !== beat) {
        if (
          this.beats.has(a.id) &&
          !a.fly &&
          !held &&
          !carried &&
          a.gone <= 0 &&
          (a.kind === 'marine' || a.kind === 'blob')
        ) {
          this.step?.(at.p, at.n, size, a.kind)
        }
        this.beats.set(a.id, beat)
      }
      const cold = this.chill.get(a.id) ?? 0
      const cool =
        cold + ((a.slowT > 0 ? clamp(a.slowT * 2) * clamp((1 - a.slow) * 2.2) : 0) - cold) * Math.min(1, dt * 6)
      this.chill.set(a.id, cool)
      set.d.setXYZW(i, cool, a.by === 'needle' ? a.hurt : 0, 0, CODE[a.kind] ?? 0)
      const hide = a.kind === 'cloak' ? clamp(1 - a.shown * 3) : 0
      set.b.setXYZW(
        i,
        a.hurt > 0
          ? a.by === 'choir'
            ? 1 + a.hurt * (1 - 0.5 * this.thick(a.s))
            : held || a.by === 'tide'
              ? a.hurt * 0.2
              : a.hurt * (1 - 0.75 * this.thick(a.s))
          : 0,
        hide,
        (a.id * 0.6180339) % 1,
        tilt,
      )
      if (shades < CAP && hide < 0.5) {
        this.shade.setMatrixAt(
          shades++,
          this.m.compose(
            v.copy(spot.p).addScaledVector(spot.n, (lift + 0.015) * u),
            at.q,
            this.s.setScalar(a.k.size * 1.15 * u * (a.kind === 'saucer' ? 0.8 : 1)),
          ),
        )
      }
      if (!held && a.hp < a.max * 0.98 && a.max > 60 && bars < CAP && hide < 0.5) {
        v.copy(at.p).addScaledVector(spot.n, (a.kind === 'blob' ? 0.95 : a.kind === 'saucer' ? 0.72 : 1.02) * u)
        this.barAt.setXYZW(bars++, v.x, v.y, v.z, Math.max(0, a.hp / a.max))
      }
    }
    for (const c of this.corpses) {
      c.t += dt / (DYING[c.kind] ?? 0.8)
      const set = this.bodies.get(c.kind === 'bit' ? 'blob' : c.kind)
      if (!set || set.n >= CAP) {
        continue
      }
      const i = set.n++
      set.mesh.setMatrixAt(i, this.m.compose(c.p, c.q, this.s.setScalar(c.size * u)))
      set.a.setXYZW(i, c.phase, 0.3, c.kind === 'grey' ? 1 : 0, 0)
      set.b.setXYZW(i, Math.max(0, 1 - c.t * 3) * 0.7, 0, c.seed, 0)
      set.d.setXYZW(i, 0, 0, Math.min(1, c.t), CODE[c.kind] ?? 0)
    }
    this.corpses = this.corpses.filter((c) => c.t < 1)
    for (const id of this.at.keys()) {
      if (!seen.has(id)) {
        this.at.delete(id)
        this.walk.delete(id)
        this.chill.delete(id)
        this.beats.delete(id)
        const boss = this.bosses.get(id)
        if (boss) {
          this.root.remove(boss.root)
          boss.dispose()
          this.bosses.delete(id)
        }
      }
    }
    for (const s of this.bodies.values()) {
      s.mesh.count = s.x.count = s.n
      s.mesh.instanceMatrix.needsUpdate = s.a.needsUpdate = s.b.needsUpdate = s.d.needsUpdate = true
    }
    this.shade.count = shades
    this.shade.instanceMatrix.needsUpdate = true
    this.bars.count = bars
    this.barAt.needsUpdate = true
  }
  /** After everybody has asked for their ghosts. */
  finish() {
    for (const g of this.ghosts.values()) {
      g.mesh.count = g.n
      g.mesh.instanceMatrix.needsUpdate = g.a.needsUpdate = g.b.needsUpdate = g.c.needsUpdate = true
    }
  }
  /** What is left of one that has just died, for a moment. */
  corpse(a: Alien) {
    const at = this.at.get(a.id)
    if (!at || a.k.boss || this.corpses.length > 70 || !(a.kind in STRIDE || a.kind in CODE)) {
      return
    }
    this.corpses.push({
      kind: a.kind,
      p: at.p.clone(),
      q: at.q.clone(),
      size: at.size,
      phase: this.walk.get(a.id) ?? 0,
      seed: (a.id * 0.6180339) % 1,
      t: 0,
    })
  }
  bossAt = (id: number) => this.bosses.get(id)

  dispose() {
    this.scene.remove(this.root)
    for (const b of this.bosses.values()) {
      b.dispose()
    }
    for (const j of this.junk) {
      j.dispose()
    }
  }
}
