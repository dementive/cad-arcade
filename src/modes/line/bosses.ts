import type { BufferGeometry } from 'three'
import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  DoubleSide,
  GreaterDepth,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  ShaderMaterial,
  Vector3,
} from 'three'
import type { Alien } from './sim'
import { along, type Road, Spot } from './ground'
import { ball, box, clamp, clock, ease, hoop, lathe, lump, MAT, stand, TAU, V, weld, wire, type XYZ } from './kit'
import { creatures, ramp } from './creatures'
import { type Blob, skin } from './sdf'
import { type Route, STEP } from './route'
import type { AlienId } from './tables'

/* The two big aliens, the tripod and the mother ship, and the pictures of every alien for the wave cards. */

export interface Boss {
  root: Group
  mid: Vector3
  update: (a: Alien, spot: Spot, dt: number, arrive: number) => void
  dispose: () => void
}

/** Boss hulls have no use for what the walkers need on top of colour. */
const plain = (g: BufferGeometry) => {
  g.deleteAttribute('aMat')
  return g
}
const tripodHull = () =>
  weld([
    plain(
      skin(
        [
          { a: [0, 0, -0.05], r: [0.7, 0.7, 0.34], color: ramp('#3b3f66', '#8c93c4', -0.3, 0.15) },
          { a: [0, 0, 0.2], r: [0.5, 0.5, 0.22], color: '#98a0d0', k: 0.12 },
          { a: [0, 0, -0.3], r: [0.4, 0.4, 0.12], color: '#23264a', k: 0.1 },
          { a: [0, 0, -0.03], r: [0.74, 0.74, 0.05], color: '#ffb13b', k: 0.02 },
          ...Array.from({ length: 6 }, (_, i): Blob => ({
            a: [Math.cos(i * 1.047) * 0.52, Math.sin(i * 1.047) * 0.52, 0.18],
            r: [0.13, 0.12, 0.07],
            color: '#6f78b0',
            k: 0.04,
          })),
          { a: [-0.2, 0.2, 0.46], b: [-0.2, 0.2, 0.62], r: 0.05, r2: 0.035, color: '#3b3f66', k: 0.03 },
        ],
        0.04,
        0,
        0.07,
      ),
    ).toNonIndexed(),
    lump(ball(0.09, 12), '#ff4d3a', [-0.2, 0.2, 0.84]),
    // The drawing, framed, on the front.
    lump(box(0.03, 0.5, 0.34), '#f3efe0', [0.62, 0, 0.3], [0, -0.35, 0]),
    lump(box(0.04, 0.4, 0.02), '#3d6fd0', [0.64, 0, 0.34], [0, -0.35, 0]),
    lump(box(0.04, 0.4, 0.02), '#3d6fd0', [0.63, 0, 0.27], [0, -0.35, 0]),
  ])
const motherHull = () => {
  const l: Array<BufferGeometry> = [
    plain(
      skin(
        [
          { a: [0, 0, 0.04], r: [1.4, 1.4, 0.2], color: ramp('#474d80', '#b9c0e6', -0.1, 0.2) },
          { a: [0, 0, 0.2], r: [1.0, 1.0, 0.3], color: '#b9c0e6', k: 0.12 },
          { a: [0, 0, 0.45], r: [0.62, 0.62, 0.32], color: '#6b2fd6', k: 0.12 },
          { a: [0, 0, -0.2], r: [0.75, 0.75, 0.2], color: '#474d80', k: 0.1 },
          { a: [0, 0, 0.04], r: [1.43, 1.43, 0.045], color: '#ff4d6d', k: 0.03 },
          { a: [0, 0, -0.34], r: [0.3, 0.3, 0.08], color: '#58ffa0', k: 0.05 },
          ...Array.from({ length: 12 }, (_, i): Blob => ({
            a: [Math.cos((i / 12) * TAU) * 1.02, Math.sin((i / 12) * TAU) * 1.02, 0.2],
            r: [0.15, 0.03, 0.02],
            rot: [0, 0, (i / 12) * TAU],
            color: '#2c3058',
            paint: true,
          })),
        ],
        0.06,
        0,
        0.1,
      ),
    ).toNonIndexed(),
    lump(hoop(0.72, 0.04, 40), '#ffd34d', [0, 0, 0.3]),
  ]
  return weld(l)
}
/** For the pictures on the wave card. */
export const portrait = (kind: AlienId) => {
  if (kind === 'tripod') {
    return weld([
      tripodHull().translate(0, 0, 1.5),
      ...[0, 1, 2].flatMap((i) => {
        const a = (i / 3) * TAU + 0.6
        const at = (r: number, z: number): XYZ => [Math.cos(a) * r, Math.sin(a) * r, z]
        return [
          lump(wire([at(0.5, 1.3), at(1.05, 1.7), at(1.15, 0)], 0.07, 20), '#9aa2d6'),
          lump(ball(0.13, 12), '#ffb13b', at(1.05, 1.62)),
        ]
      }),
    ])
  }
  if (kind === 'mother') {
    return motherHull()
  }
  return creatures[kind === 'bit' ? 'blob' : kind]()
}

/** What shows of a big one through the metal. */
const xray = (u: number) =>
  new ShaderMaterial({
    uniforms: { uU: { value: u } },
    vertexShader:
      'uniform float uU; void main(){ vec4 q = modelViewMatrix * vec4(position, 1.); q.xyz *= 1. - 3. * uU / length(q.xyz); gl_Position = projectionMatrix * q; }',
    fragmentShader: 'void main(){ gl_FragColor = vec4(1., .36, .22, .5); }',
    transparent: true,
    depthWrite: false,
    depthFunc: GreaterDepth,
  })
/** How small one has to make itself to get through here: 1 where there is room. */
const squeeze = (route: Route, s: number, tall: number) =>
  clamp((route.head[clamp(Math.round(s / STEP), 0, route.count - 1)]! - 0.1) / tall, 0.42, 1)

/** Three legs, each of which looks before it steps. */
export class Tripod implements Boss {
  root = new Group()
  mid = new Vector3()
  private readonly head = new Group()
  private readonly legs: Array<{
    foot: Vector3
    from: Vector3
    to: Vector3
    t: number
    parts: [Mesh, Mesh, Mesh, Mesh]
  }> = []
  private readonly geometry: Array<BufferGeometry> = []
  private readonly skin = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.3,
    metalness: 0.7,
    envMapIntensity: 1.4,
    emissive: '#ff2a10',
    emissiveIntensity: 0,
  })
  private readonly eye = new MeshBasicMaterial({ color: '#ff5a2a', toneMapped: false })
  private next = 0
  private hop = 0
  private fit = 1
  private readonly through: ShaderMaterial
  onStep: ((p: Vector3, n: Vector3) => void) | null = null
  readonly route: Route
  readonly road: Road
  constructor(route: Route, road: Road) {
    this.route = route
    this.road = road
    const { u } = route
    const keep = <T extends BufferGeometry>(g: T) => {
      this.geometry.push(g)
      return g
    }
    const hull = keep(tripodHull())
    const body = new Mesh(hull, this.skin)
    const eye = new Mesh(keep(ball(0.17, 20)), this.eye)
    eye.position.set(0.62, 0, -0.08)
    this.through = xray(u)
    const inside = new Mesh(hull, this.through)
    inside.renderOrder = 2
    body.renderOrder = eye.renderOrder = 3
    this.head.add(body, eye, inside)
    this.head.scale.setScalar(u * 1.25)
    this.root.add(this.head)
    const [armor, trim] = [new Color('#8e97d0'), new Color('#ffb13b')]
    const bone = keep(
      lump(
        lathe(
          [
            [0, 0],
            [0.07, 0.015],
            [0.1, 0.12],
            [0.092, 0.5],
            [0.065, 0.85],
            [0.056, 0.95],
            [0, 1],
          ],
          20,
        ),
        (p) => (p.z < 0.05 || p.z > 0.93 ? trim : armor),
      ),
    )
    const joint = keep(weld([lump(ball(0.13, 16), '#ffb13b'), lump(hoop(0.14, 0.025, 24), '#3b3f66')]))
    const foot = keep(
      lump(
        lathe(
          [
            [0, 0],
            [0.24, 0],
            [0.2, 0.08],
            [0.08, 0.2],
            [0, 0.2],
          ],
          16,
        ),
        '#4a4f80',
      ),
    )
    for (let i = 0; i < 3; i++) {
      const parts = [
        new Mesh(bone, this.skin),
        new Mesh(bone, this.skin),
        new Mesh(joint, this.skin),
        new Mesh(foot, this.skin),
      ] satisfies [Mesh, Mesh, Mesh, Mesh]
      this.root.add(...parts)
      this.legs.push({ foot: new Vector3(1e9), from: new Vector3(), to: new Vector3(), t: 1, parts })
    }
  }
  update(a: Alien, spot: Spot, dt: number, arrive: number) {
    this.fit += (squeeze(this.route, a.s, 2.75) - this.fit) * (1 - Math.exp(-dt * 7))
    const u = this.route.u * this.fit
    this.head.scale.setScalar(u * 1.25)
    const { n, t, b } = spot
    const want = (i: number, ahead: number) => {
      const ang = (i / 3) * TAU + Math.PI / 3
      const s = clamp(a.s + Math.cos(ang) * 0.95 + ahead, 0, this.route.length)
      const q = along(this.route, s, Math.sin(ang) * 0.62, new Spot())
      return q.p.addScaledVector(q.n, this.road.swell(s) * this.route.u)
    }
    this.next -= dt * (a.slowT > 0 ? a.slow : 1)
    if (this.next <= 0 && this.legs.every((l) => l.t >= 1) && a.gone <= 0) {
      // The one furthest from where it should be steps next.
      let best = 0
      let far = 0
      this.legs.forEach((l, i) => {
        const d = l.foot.distanceTo(want(i, 0.35))
        if (d > far) {
          ;[far, best] = [d, i]
        }
      })
      if (far > 0.4 * u) {
        const l = this.legs[best]!
        l.from.copy(l.foot)
        l.to.copy(want(best, 0.5))
        l.t = 0
        if (far > 6 * u) {
          l.from.copy(l.to)
        }
        this.next = 0.16
      }
    }
    if (a.act > 6.5) {
      this.hop = Math.max(this.hop, 1)
    }
    this.hop = Math.max(0, this.hop - dt * 2.4)
    const bob = Math.sin(a.age * 2.2) * 0.07 - Math.sin(this.hop * Math.PI) * 0.45
    this.mid.copy(spot.p).addScaledVector(n, (1.95 + bob) * u * (0.4 + 0.6 * arrive))
    this.head.position.copy(this.mid)
    this.head.quaternion.slerp(
      stand(n, t.clone().addScaledVector(b, Math.sin(a.age * 0.7) * 0.5)),
      1 - Math.exp(-dt * 6),
    )
    const gone = a.gone > 0
    this.root.visible = !gone
    this.skin.emissiveIntensity = a.hurt * 0.8
    for (const l of this.legs) {
      const was = l.t
      l.t = Math.min(1, l.t + dt * 3.6)
      if (was < 1 && l.t >= 1 && !gone) {
        this.onStep?.(l.to, n)
      }
      if (l.t < 1) {
        l.foot.lerpVectors(l.from, l.to, ease(l.t)).addScaledVector(n, Math.sin(l.t * Math.PI) * 0.6 * u)
      } else if (l.to.lengthSq() !== 0) {
        l.foot.copy(l.to)
      }
      const hip = this.mid
        .clone()
        .addScaledVector(n, -0.2 * u)
        .addScaledVector(
          l.foot.clone().sub(this.mid).addScaledVector(n, -l.foot.clone().sub(this.mid).dot(n)).normalize(),
          0.6 * u,
        )
      const knee = hip
        .clone()
        .add(l.foot)
        .multiplyScalar(0.5)
        .addScaledVector(n, 0.85 * u)
        .addScaledVector(
          l.foot.clone().sub(this.mid).addScaledVector(n, -l.foot.clone().sub(this.mid).dot(n)).normalize(),
          0.45 * u,
        )
      const between = (m: Mesh, p: Vector3, q: Vector3) => {
        m.position.copy(p)
        m.quaternion.setFromUnitVectors(Z, q.clone().sub(p).normalize())
        m.scale.set(u * 1.2, u * 1.2, p.distanceTo(q))
      }
      between(l.parts[0], hip, knee)
      between(l.parts[1], knee, l.foot)
      l.parts[2].position.copy(knee)
      l.parts[2].scale.setScalar(u)
      l.parts[3].position.copy(l.foot)
      l.parts[3].quaternion.setFromUnitVectors(Z, n)
      l.parts[3].scale.setScalar(u)
    }
  }
  dispose() {
    this.geometry.forEach((g) => g.dispose())
    this.skin.dispose()
    this.through.dispose()
    this.eye.dispose()
  }
}
const Z = V(0, 0, 1)

/** The big one. It does not land; it lets others do that. */
export class Mother implements Boss {
  root = new Group()
  mid = new Vector3()
  private readonly ring: Mesh
  private readonly beam: Mesh
  private readonly geometry: Array<BufferGeometry> = []
  private readonly skin = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.26,
    metalness: 0.85,
    envMapIntensity: 1.5,
    emissive: '#ff2a10',
    emissiveIntensity: 0,
  })
  private readonly lit = { value: 0 }
  private readonly light = new ShaderMaterial({
    uniforms: { uClock: clock, uOn: this.lit },
    vertexShader:
      'varying float vZ; varying float vA; void main(){ vZ = uv.y; vA = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader:
      'uniform float uClock, uOn; varying float vZ, vA; void main(){ float r = .5 + .5 * sin(vZ * 40. + uClock * 14.); gl_FragColor = vec4(vec3(.35, 1., .55) * (.25 + r * .5), uOn * (.15 + .45 * vZ)); }',
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  })
  private open = 0
  private fit = 1
  private readonly through: ShaderMaterial
  readonly route: Route
  constructor(route: Route) {
    this.route = route
    const g = motherHull()
    this.through = xray(route.u)
    const inside = new Mesh(g, this.through)
    inside.renderOrder = 2
    const bulbs = weld(
      Array.from({ length: 18 }, (_, i) =>
        lump(ball(0.065, 10), ['#ff5b7f', '#ffe14d', '#2ee6ff'][i % 3]!, [
          Math.cos((i / 18) * TAU) * 1.12,
          Math.sin((i / 18) * TAU) * 1.12,
          0.17,
        ]),
      ),
    )
    const cone = new CylinderGeometry(0.3, 0.7, 1.7, 30, 1, true).rotateX(Math.PI / 2).translate(0, 0, -1.15)
    const body = new Mesh(g, this.skin)
    this.ring = new Mesh(bulbs, MAT.glow)
    this.beam = new Mesh(cone, this.light)
    this.beam.renderOrder = 9
    this.geometry.push(g, bulbs, cone)
    body.renderOrder = this.ring.renderOrder = 3
    this.root.add(body, this.ring, this.beam, inside)
  }
  update(a: Alien, spot: Spot, dt: number, arrive: number) {
    const { u } = this.route
    // Under a bridge and through a hole it flies low and makes itself small.
    const want = squeeze(this.route, a.s, a.fly ? 2.9 : 1.7)
    this.fit += (want - this.fit) * (1 - Math.exp(-dt * 7))
    this.mid
      .copy(spot.p)
      .addScaledVector(
        spot.n,
        this.fit * ((a.fly ? 2.05 : 0.66) + (1 - arrive) * 3 + Math.sin(a.age * 1.3) * (a.fly ? 0.12 : 0.04)) * u,
      )
    this.root.position.lerp(this.mid, this.root.position.lengthSq() !== 0 ? 1 - Math.exp(-dt * 5) : 1)
    this.root.quaternion.slerp(
      stand(
        spot.n
          .clone()
          .addScaledVector(spot.t, a.fly ? 0.12 + 0.08 * Math.sin(a.age) : 0.3)
          .addScaledVector(spot.b, a.fly ? 0 : 0.16 + 0.05 * Math.sin(a.age * 9))
          .normalize(),
        spot.t,
      ),
      1 - Math.exp(-dt * 2.4),
    )
    this.root.scale.setScalar(u * 1.05 * this.fit)
    this.root.visible = a.gone <= 0
    this.ring.rotation.z += dt * 1.4
    this.open += ((a.act > 1.9 || a.act < 0.5 ? 1 : 0.15) - this.open) * Math.min(1, dt * 6)
    this.lit.value = a.fly ? this.open : 0
    this.skin.emissiveIntensity = a.hurt * 0.7 + (a.fly ? 0 : 0.12 + 0.1 * Math.sin(a.age * 13))
  }
  dispose() {
    this.geometry.forEach((g) => g.dispose())
    this.skin.dispose()
    this.through.dispose()
    this.light.dispose()
  }
}
