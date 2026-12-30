import { isMesh } from '../../core/surface'
import { must } from '../../core/must'
import {
  type Vector3,
  type DirectionalLight,
  DoubleSide,
  Group,
  type Material,
  Mesh,
  type PerspectiveCamera,
  PlaneGeometry,
  Ray,
  ShaderMaterial,
  Vector4,
  type Object3D,
} from 'three'
import type { Part } from '../../core/part'
import { firstHit } from './base'
import { Crowd, knitAll } from './aliens'
import { giveBack, lend, type Model } from './arms'
import type { LineAudio } from './audio'
import { Fx } from './fx'
import { along, Road, Spot } from './ground'
import type { Hall } from './hall'
import { box, clock, lump, MAT, stand, V, weld } from './kit'
import type { Warp } from './post'
import { blocked, FAR, type Route, type Site, siteOf } from './route'
import { Base, Landing, Tag, Van } from './scenery'
import { Living } from './living'
import { type Arm, DT, type Event, type Perk, Sim } from './sim'
import { type ArmId, LIVES } from './tables'

/* One map as it is played: the road, what stands on it and everything that moves over it. */

/** How high a gauge block lifts a weapon, in u. */
const LIFT = 0.5

interface Placed {
  arm: Arm
  model: Model
  root: Group
  tier: number
  twin: number | null
  raised: boolean
  aim: Vector3
  aimed: number
  block?: Mesh | undefined
  grow: number
}

const primed = new WeakSet<Model>()

export class World {
  readonly part: Part
  /** Everything that belongs to this map; the part itself hangs in the hall. */
  readonly scene: Group
  readonly road: Road
  readonly crowd: Crowd
  readonly fx: Fx
  readonly living: Living
  readonly van: Van
  readonly base: Base
  private readonly landing: Landing
  sim: Sim
  speed = 1
  /** Seconds of slow motion still to come. */
  private slow = 0
  paused = false
  /** The weapon in hand, if any; the one the mouse is over; and the one that is picked. */
  hand: ArmId | null = null
  over: Arm | null = null
  picked: Arm | null = null
  /** Where the one in hand would go, or why not. */
  ghost: (Site & { why: string | null }) | null = null
  /** How strong the aliens are here; see tune.ts. */
  kind = 0.85
  onEvent: (e: Event) => void = () => {}
  sound: LineAudio | null = null
  /** Which samples of the road the camera sees right now. */
  readonly seen: Uint8Array
  private seenNext = 0
  private readonly placed = new Map<Arm, Placed>()
  /** Makes the shaders of a new weapon, so that it never stops a frame; it goes up when that is done. */
  prime: (o: Object3D) => Promise<unknown> = () => Promise.resolve()
  private readonly coming = new Map<Arm, { model: Model; key: string; ok: boolean }>()
  private readonly samples = new Map<ArmId, Model>()
  private readonly halo: Mesh
  private readonly haloBad = { value: 0 }
  private readonly red: ShaderMaterial
  private readonly skins = new Map<Mesh, Material | Array<Material>>()
  private readonly sun: DirectionalLight
  private readonly junk: Array<{ dispose: () => void }> = []
  private left = 0
  private readonly spot = new Spot()
  private readonly tags: Array<Tag> = []
  /** Where the pointer is, on screen; whether it is over the picture at all, and turning it. */
  readonly pointer = { x: 0, y: 0, on: false, turning: false }
  steps = 0
  /** The camera it is seen with. */
  eye: PerspectiveCamera | null = null

  /** Builds a map a piece at a time, so the picture never stops for it. Nothing shows before `wear`. */
  static async make(hall: Hall, route: Route, pause: () => Promise<void>) {
    const root = new Group()
    await knitAll(pause)
    const road = new Road(hall.part, route, hall.look, hall.road)
    await pause()
    const crowd = new Crowd(root, route, road)
    await pause()
    const fx = new Fx(route, road, crowd)
    await pause()
    const landing = new Landing(route, hall.part.name)
    await pause()
    const base = new Base(route)
    await pause()
    const van = new Van(route)
    await pause()
    return new World(hall, route, { root, road, crowd, fx, landing, base, van })
  }

  readonly hall: Hall
  readonly route: Route
  private constructor(
    hall: Hall,
    route: Route,
    made: { root: Group; road: Road; crowd: Crowd; fx: Fx; landing: Landing; base: Base; van: Van },
  ) {
    this.hall = hall
    this.route = route
    const { u } = route
    const keep = <T extends { dispose: () => void }>(x: T) => {
      this.junk.push(x)
      return x
    }
    this.part = hall.part
    this.sun = hall.sun
    this.scene = made.root
    this.road = made.road
    this.crowd = made.crowd
    this.fx = made.fx
    this.landing = made.landing
    this.base = made.base
    this.van = made.van
    const { scene } = this
    this.seen = new Uint8Array(route.count).fill(1)
    this.living = new Living(route, this.road, this.crowd)
    this.living.seen = this.seen
    this.living.arc = (a, b, up, c) => this.fx.arc(a, b, up, c)
    scene.add(...this.road.meshes, this.living.root, this.fx.root, this.landing.root, this.base.root, this.van.root)
    this.fx.muzzle = (arm) => {
      const p = this.placed.get(arm)
      const at = siteOf(arm.site)
      if (!p) {
        return at.p.clone().addScaledVector(at.n, u)
      }
      return p.model.muzzle.getWorldPosition(V())
    }
    const last = route.count - 1
    this.tags = [
      new Tag(
        'THEY LAND HERE',
        '#7dffb8',
        route.p[0]!.clone()
          .addScaledVector(route.n[0]!, 1.5 * u)
          .addScaledVector(route.up, 0.7 * u),
        u,
        0.85,
      ),
      new Tag(
        'YOUR BASE',
        '#ffd34d',
        route.p[last]!.clone()
          .addScaledVector(route.n[last]!, 2 * u)
          .addScaledVector(route.up, 0.75 * u),
        u,
        0.85,
      ),
    ]
    scene.add(...this.tags.map((t) => t.root))

    // Under the one in hand: blue where it fits, red where it does not.
    this.halo = new Mesh(
      keep(new PlaneGeometry(2, 2)),
      keep(
        new ShaderMaterial({
          uniforms: { clockK: clock, uBad: this.haloBad },
          vertexShader:
            'varying vec2 vU; void main(){ vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader: `varying vec2 vU; uniform float clockK, uBad;
        void main(){ float r = length(vU); if (r > 1.) discard; float aa = fwidth(r) * 1.2; vec3 c = mix(vec3(.15, .75, 1.), vec3(1., .12, .08), uBad);
          float ring = smoothstep(.8 - aa, .8, r) * (1. - smoothstep(.93, .93 + aa, r));
          float dash = mix(step(.3, fract(atan(vU.y, vU.x) / 6.2832 * 10. + clockK * .25)), 1., uBad);
          vec2 q = abs(mat2(.7071, .7071, -.7071, .7071) * vU); float x = uBad * step(min(q.x, q.y), .09) * step(max(q.x, q.y), .74);
          float k = max(ring * dash, x); gl_FragColor = vec4(c * (k * 1.5 + .3 * r), max(k, .22 + .25 * r)); }`,
          transparent: true,
          depthWrite: false,
          depthTest: false,
          side: DoubleSide,
        }),
      ),
    )
    this.halo.renderOrder = 2
    this.halo.visible = false
    scene.add(this.halo)
    this.red = keep(
      new ShaderMaterial({
        vertexShader:
          'varying vec3 vN, vV; void main(){ vec4 q = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -q.xyz; gl_Position = projectionMatrix * q; }',
        fragmentShader:
          'varying vec3 vN, vV; void main(){ float e = 1. - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(mix(vec3(.5, .02, .02), vec3(1., .3, .2), e), .62); }',
        transparent: true,
      }),
    )
    this.sim = new Sim(route)
  }

  /** Hangs this map in the hall, in place of the one before. */
  wear() {
    this.road.take()
    this.living.take()
    this.hall.light(this.route.views[0].dir, this.route.up)
    this.hall.scene.add(this.scene)
  }

  /** A new game on the same map. */
  reset(perks: ReadonlySet<Perk>, seed: number) {
    for (const p of this.placed.values()) {
      this.remove(p)
    }
    this.placed.clear()
    this.fx.clear()
    this.sim = new Sim(this.route, perks, seed, this.kind)
    this.hand = this.over = this.picked = this.ghost = null
    this.left = 0
    this.sun.shadow.needsUpdate = true
  }
  private remove(p: Placed) {
    this.scene.remove(p.root)
    giveBack(p.model)
    p.block?.geometry.dispose()
  }

  /** The weapon to put up, or nothing while it is not ready. */
  private fetch(arm: Arm) {
    const key = `${arm.id}${arm.tier}`
    let c = this.coming.get(arm)
    if (c && c.key !== key) {
      giveBack(c.model)
      c = undefined
    }
    if (!c) {
      const it = { model: lend(arm.id, arm.tier), key, ok: false }
      if (primed.has(it.model)) {
        return it.model
      }
      this.coming.set(arm, (c = it))
      void this.prime(it.model.root)
        .catch(() => {})
        .then(() => (primed.add(it.model), (it.ok = true)))
    }
    if (!c.ok) {
      return null
    }
    this.coming.delete(arm)
    return c.model
  }
  private put(arm: Arm, model: Model) {
    const at = siteOf(arm.site)
    const { u } = this.route
    let p = this.placed.get(arm)
    if (p) {
      this.remove(p)
    }
    const root = new Group()
    root.add(model.root)
    root.position.copy(at.p)
    root.quaternion.copy(stand(at.n, at.f))
    root.scale.setScalar(u * 1.06)
    let block: Mesh | undefined
    if (arm.raised) {
      const holes = [-0.26, 0, 0.26].map((x) => lump(box(0.1, 0.98, 0.1), '#39415f', [x, 0, LIFT * 0.55]))
      block = new Mesh(
        weld([lump(box(0.98, 0.94, LIFT + 0.25, 0.03), '#aeb8cf', [0, 0, (LIFT - 0.25) / 2]), ...holes]),
        MAT.metal,
      )
      block.castShadow = true
      root.add(block)
      model.root.position.z = LIFT
    }
    this.scene.add(root)
    p = {
      arm,
      model,
      root,
      tier: arm.tier,
      twin: arm.twin,
      raised: arm.raised,
      aim: p?.aim ?? V(1, 0, 0),
      aimed: p?.aimed ?? -9,
      block,
      grow: p ? 0.75 : 0.1,
    }
    this.placed.set(arm, p)
    this.sun.shadow.needsUpdate = true
    return p
  }

  /** The weapon at a place on the screen, of those that can be seen. */
  armAt(x: number, y: number, camera: PerspectiveCamera, w: number, h: number) {
    let best: Arm | null = null
    let near = 1
    const { u } = this.route
    const p = V()
    for (const arm of this.sim.arms) {
      const at = siteOf(arm.site)
      p.copy(at.p).addScaledVector(at.n, 0.6 * u)
      const far = p.distanceTo(camera.position)
      const wide = Math.max(
        17,
        ((0.72 * u) / far / Math.tan((camera.fov * Math.PI) / 360) / 2) *
          h *
          (camera.view ? camera.view.fullHeight / camera.view.height : 1),
      )
      const eye = V()
        .copy(p)
        .addScaledVector(camera.position.clone().sub(p).normalize(), 0.7 * u)
      p.project(camera)
      const d = Math.hypot((p.x * 0.5 + 0.5) * w - x, (0.5 - p.y * 0.5) * h - y) / wide
      if (p.z > 1 || d > near || blocked(this.part, eye, camera.position)) {
        continue
      }
      near = d
      best = arm
    }
    return best
  }
  private readonly ray = new Ray()
  private asked = ''
  /** Lays the weapon in hand on the metal under the mouse. */
  aim(camera: PerspectiveCamera) {
    const { ray, pointer, part, route, sim } = this
    if (!this.hand || !pointer.on) {
      this.ghost = null
      this.asked = ''
      return
    }
    // While the part turns it stays where it was.
    if (pointer.turning) {
      return
    }
    ray.origin.setFromMatrixPosition(camera.matrixWorld)
    ray.direction.set(pointer.x, pointer.y, 0.5).unproject(camera).sub(ray.origin).normalize()
    const ask = [
      this.hand,
      sim.arms.length,
      ...ray.origin.toArray().map((x) => x.toFixed(2)),
      ...ray.direction.toArray().map((x) => x.toFixed(5)),
    ].join()
    if (ask === this.asked) {
      return
    }
    this.asked = ask
    const metal = firstHit(part.bvh, ray, DoubleSide)
    const built = firstHit(route.built, ray, DoubleSide, 0, metal?.distance)
    const hit = built ?? metal
    if (!hit?.face) {
      return void (this.ghost = null)
    }
    const n = hit.face.normal.clone()
    if (n.dot(ray.direction) > 0) {
      n.negate()
    }
    // A bridge is road, and what holds it has no room for a weapon.
    const at = built
      ? {
          p: hit.point.clone(),
          n,
          f: V()
            .crossVectors(n, Math.abs(n.z) > 0.9 ? V(1, 0, 0) : V(0, 0, 1))
            .normalize(),
          why: (hit.faceIndex ?? NaN) < route.works.decks / 3 ? 'on the road' : 'no room',
        }
      : route.fit(
          hit.point,
          n,
          sim.arms.map((a) => siteOf(a.site)),
        )
    this.ghost = { ...route.survey(at, this.hand === 'needle' ? 10 : 6), why: at.why }
  }
  /** Puts down what is in hand, if it fits. */
  place(camera: PerspectiveCamera) {
    this.aim(camera)
    const { hand, ghost } = this
    if (!hand || ghost?.why !== null) {
      return null
    }
    const { p, n, f } = ghost
    this.asked = ''
    return this.sim.build(hand, this.route.survey({ p, n, f }, FAR))
  }
  /** The road under the mouse, as a sample, or -1: for looking at a place on it. */
  whereIs(s: number) {
    return along(this.route, s, 0, new Spot())
  }

  /** Shows what a weapon would reach from here, on the metal and on the road. */
  private drawReach() {
    const { sim, route, hand, ghost } = this
    const arm = this.picked ?? this.over
    const id = hand ?? arm?.id
    const at = hand ? (ghost?.why ? null : ghost) : arm ? siteOf(arm.site) : undefined
    const { uRing, uRingOn } = this.road.uniforms
    if (!id || !at) {
      uRingOn.value *= 0.8
      if (uRingOn.value < 0.02) {
        uRingOn.value = 0
        this.road.show(null)
      }
      this.reachKey = ''
      return
    }
    const range = hand
      ? sim.rangeOf(hand, 0, at)
      : must(arm, 'arm').id === 'needle' && must(arm, 'arm').tier === 4
        ? 999
        : sim.range(must(arm, 'arm'))
    uRing.value = new Vector4(
      ...at.p
        .clone()
        .addScaledVector(at.n, 1.15 * route.u)
        .toArray(),
      Math.min(range, 60) * route.u,
    )
    uRingOn.value += (1 - uRingOn.value) * 0.3
    const key = `${id}|${range.toFixed(2)}|${at.p
      .toArray()
      .map((x) => x.toFixed(2))
      .join(',')}`
    if (key === this.reachKey) {
      return
    }
    this.reachKey = key
    const d = id === 'needle' || id === 'choir' ? at.air : at.dist
    this.road.show((i) => range > 900 || d[i]! <= range || at.dist[i]! <= range)
  }
  private reachKey = ''

  update(dt: number, camera: PerspectiveCamera, warp: Warp | null) {
    const { sim, route } = this
    const { u } = route
    this.eye = camera
    dt = Math.min(dt, 0.05)
    // The last of a wave dies in a moment of slow motion.
    this.slow = Math.max(0, this.slow - dt)
    const slowK =
      this.slow > 0 ? 1 - 0.7 * Math.sin(Math.PI * Math.min(1, this.slow / (this.speed > 1 ? 0.5 : 0.95))) : 1
    const run = this.paused || sim.state !== 'play' ? 0 : this.speed * slowK
    clock.value += dt * (run !== 0 ? run : this.paused ? 0 : 1)
    // Whole steps, so it plays the same at any speed.
    this.left += dt * run
    while (this.left >= DT) {
      this.left -= DT
      sim.step()
      this.steps++
    }
    const events = sim.events.splice(0)
    for (const e of events) {
      this.happen(e)
    }
    if (!this.paused) {
      const t = dt * Math.max(1, this.speed) * slowK
      this.crowd.update(sim, t, (a, at) => this.fx.dress(a, at))
      this.fx.update(t, sim, warp, camera)
      this.living.update(t, sim)
      this.crowd.finish()
    }
    const t0 = performance.now()
    for (const arm of sim.arms) {
      let p = this.placed.get(arm)
      if (!p || p.tier !== arm.tier || p.twin !== arm.twin || p.raised !== arm.raised) {
        // Building one takes a moment: when many come at once, a few each frame.
        if (performance.now() - t0 > 9) {
          continue
        }
        const model = this.fetch(arm)
        if (model) {
          p = this.put(arm, model)
        }
        if (!p) {
          continue
        }
      }
      p.grow = Math.min(1, p.grow + dt * 3.4)
      // Down it comes, a little too big, and squashes when it lands.
      const pop =
        p.grow >= 1
          ? 1
          : p.grow < 0.55
            ? 0.1 + (p.grow / 0.55) * 1.2
            : 1.3 - ((p.grow - 0.55) / 0.45) * 0.3 - Math.sin(((p.grow - 0.55) / 0.45) * Math.PI) * 0.2
      p.root.scale.setScalar(Math.max(0.05, pop) * u * 1.06)
      this.animate(p.model, p.root, p.aim, sim.time - arm.fired, arm.jam > 0, dt * Math.max(run, 0.3), arm.cool)
    }
    for (const [arm, c] of this.coming) {
      if (!sim.arms.includes(arm)) {
        giveBack(c.model)
        this.coming.delete(arm)
      }
    }
    for (const [arm, p] of this.placed) {
      if (!sim.arms.includes(arm)) {
        this.remove(p)
        this.placed.delete(arm)
        this.sun.shadow.needsUpdate = true
      }
    }
    this.aim(camera)
    this.drawGhost(dt)
    this.drawReach()
    this.landing.update(sim.busy && sim.time > 0 ? 0.7 : 0)
    this.base.update(dt, sim.lives / LIVES)
    this.van.update(dt)
    for (const t of this.tags) {
      t.root.visible = sim.wave < 1
    }
    const near = sim.aliens.some((a) => a.s > route.length - 14)
    this.road.uniforms.uAlarm.value += ((near ? 1 : 0) - this.road.uniforms.uAlarm.value) * Math.min(1, dt * 4)
    must(this.hall.look.uniforms.uTime, 'uTime').value = clock.value

    // A few looks per frame are enough to know what is hidden.
    const e = V()
    for (let k = 0; k < 8; k++) {
      this.seenNext = (this.seenNext + 4) % route.count
      const i = this.seenNext
      e.copy(route.c[i]!)
      const to = V().copy(camera.position).sub(e)
      let ok = to.dot(route.n[i]!) > 0 && !blocked(this.part, e, camera.position) ? 1 : 0
      if (ok !== 0) {
        e.project(camera)
        if (Math.abs(e.x) > 1.02 || Math.abs(e.y) > 1.02) {
          ok = 0
        }
      }
      for (let j = i; j < Math.min(route.count, i + 4); j++) {
        this.seen[j] = ok
      }
    }
  }
  /** The one in your hand, where it would go: the real thing, or red. */
  private drawGhost(dt: number) {
    const { ghost, hand } = this
    const { u } = this.route
    for (const [id, m] of this.samples) {
      must(m.root.parent, 'parent').visible = hand === id && !!ghost
    }
    this.halo.visible = !!hand && !!ghost
    if (!hand || !ghost) {
      return
    }
    let m = this.samples.get(hand)
    if (!m) {
      m = lend(hand, 0)
      const g = new Group()
      g.add(m.root)
      this.scene.add(g)
      this.samples.set(hand, m)
    }
    const g = must(m.root.parent, 'parent')
    const to = ghost.p.clone().addScaledVector(ghost.n, 0.05 * u)
    const q = stand(ghost.n, ghost.f)
    // It glides there, but never lags behind a quick hand.
    const k =
      g.userData.at === ghost.n.toArray().join() && g.position.distanceTo(to) < 2.5 * u && !ghost.why
        ? 1 - Math.exp(-dt * 32)
        : 1
    g.userData.at = ghost.n.toArray().join()
    g.position.lerp(to, k)
    g.quaternion.copy(q)
    g.scale.setScalar(u * 1.06)
    m.live({ since: 99, aim: V(1, 0.2, 0), dt, jam: false })
    m.root.traverse((o) => {
      if (!isMesh(o)) {
        return
      }
      if (!this.skins.has(o)) {
        this.skins.set(o, o.material)
      }
      o.castShadow = false
      o.material = ghost.why ? this.red : must(this.skins.get(o))
    })
    this.halo.position.copy(g.position).addScaledVector(ghost.n, 0.02 * u)
    this.halo.quaternion.copy(q)
    this.halo.scale.setScalar(0.74 * u)
    this.haloBad.value = ghost.why ? 1 : 0
  }
  private animate(model: Model, root: Group, aim: Vector3, since: number, jam: boolean, dt: number, until: number) {
    const local = root.worldToLocal(aim.clone())
    if (since > 2.5) {
      local.set(Math.cos(clock.value * 0.3 + root.position.x), Math.sin(clock.value * 0.3 + root.position.x), 0)
    }
    model.live({ since, aim: local, dt, jam, until })
  }

  private happen(e: Event) {
    const { route } = this
    this.fx.handle(e)
    this.living.handle(e, this.sim)
    this.sound?.handle(e, this.sim)
    const aim = (arm: Arm, s: number, side = 0) => {
      const p = this.placed.get(arm)
      if (p) {
        p.aim.copy(along(route, s, side, this.spot).p)
      }
    }
    if (e.type === 'lob' || e.type === 'burst') {
      aim(e.arm, e.s, e.side)
    } else if (e.type === 'hop' || e.type === 'fold') {
      aim(e.arm, e.type === 'hop' ? e.to.s : e.a.s)
    } else if (e.type === 'project' && e.targets[0]) {
      aim(e.arm, e.targets[0].from)
    } else if (e.type === 'dot') {
      aim(e.arm, e.dot.s)
    } else if (e.type === 'swell') {
      aim(e.arm, e.swell.s)
    } else if (e.type === 'leak') {
      this.base.hit()
    } else if (e.type === 'land') {
      this.landing.kick(e.a.k.boss ? 2.4 : 1)
    } else if (
      e.type === 'die' &&
      this.sim.canCall &&
      this.sim.aliens.every((a) => a.dead || a === e.a) &&
      !e.a.k.boss
    ) {
      this.slow = this.speed > 1 ? 0.5 : 0.95
    }
    this.onEvent(e)
  }

  dispose() {
    this.hall.scene.remove(this.scene)
    for (const p of this.placed.values()) {
      this.remove(p)
    }
    for (const c of this.coming.values()) {
      giveBack(c.model)
    }
    for (const m of this.samples.values()) {
      m.root.traverse((o) => {
        if (isMesh(o) && this.skins.has(o)) {
          o.material = must(this.skins.get(o))
        }
      })
      giveBack(m)
    }
    for (const t of this.tags) {
      t.dispose()
    }
    this.crowd.dispose()
    this.fx.dispose()
    this.living.dispose()
    this.road.dispose()
    this.landing.dispose()
    this.base.dispose()
    this.van.dispose()
    for (const j of this.junk) {
      j.dispose()
    }
  }
}
