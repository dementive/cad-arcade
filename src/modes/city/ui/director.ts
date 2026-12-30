/*
 * The camera while one looks: it flies to places, goes along with somebody, and gives way to the hand. Where it may be and how it gets there is in lens.ts; until that has
 * been worked out, a second or so after the curtain goes up, it stays with the opening shot.
 */
import { must, or } from '../../../core/must'
import { type PerspectiveCamera, Vector3 } from 'three'
import { type Lens, type Flight, Fly, room, spring, swing, THIN, turned } from './lens'
import type { View } from './views'
import type { Playing } from '../shows/here'
import type { Followed } from '../world/world'
import { clamp } from '../sim/geom'
/** Which sides to follow from when the usual one is no good: how far round, and how much higher. */
const SIDES = [0, 0.4, 0.9].flatMap((l) =>
  [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1].map((a): [number, number] => [a, l]),
)

const o = new Vector3()
const p_ = new Vector3()
const UP = new Vector3(0, 0, 1)

export class Director {
  fly: Fly | null = null
  follow: Followed | null = null
  lens: Lens | null = null
  /** Somebody wants to go somewhere and there is no lens yet. */
  hurry: () => void = () => {}
  /** Shutting its eye for a moment: 0 to 1. */
  get dark() {
    return this.fly?.dark ?? 0
  }
  /** What it is on its way to see. */
  readonly goal = new Vector3()
  /** Asked for, and off as soon as there is a way. */
  private ask: {
    eye: Vector3
    target: Vector3
    time: number
    keen: number
    shun?: number | undefined
    or?: Array<Vector3> | undefined
  } | null = null
  private waited = 0
  /** Whether you turned the camera yourself, and your own zoom while you follow (1 is as near as we would go). */
  turned = false
  private zoom = 1
  /** Where you were before you went after somebody. */
  before: [Vector3, Vector3] | null = null
  readonly eye = new Vector3()
  readonly target = new Vector3()
  /** How fast both of them go. */
  private readonly v = new Vector3()
  private readonly w = new Vector3()

  readonly start: View
  constructor(start: View) {
    this.start = start
    // Drift in from a little further out while the houses come up.
    const [eye, target] = [start.eye.clone(), start.target.clone()]
    this.eye.copy(eye).sub(target).multiplyScalar(1.32).applyAxisAngle(UP, 0.3).add(target)
    this.target.copy(target)
    const from = this.eye.clone()
    this.fly = new Fly(
      {
        time: 5,
        at: (e, p, t) => {
          p.lerpVectors(from, eye, e)
          t.copy(target)
        },
      },
      eye,
      target,
    )
    this.goal.copy(target)
  }

  /** Off to `eye`, or to the best place like it from which one sees `target`. `keen` is how much it matters from which side; `shun` is one to stay clear of. */
  get waits() {
    return this.ask !== null
  }
  goto(eye: Vector3, target: Vector3, time = 1.2, keen = 1, shun?: number) {
    this.follow = null
    this.before = null
    this.goal.copy(target)
    this.waited = 0
    // At once, for scripts.
    if (time < 0.2) {
      this.ask = null
      const [E, T] = [eye.clone(), target.clone()]
      this.fly = new Fly(
        {
          time,
          at: (_, p, t) => {
            p.copy(E)
            t.copy(T)
          },
        },
        E,
        T,
      )
      return
    }
    this.ask = { eye: eye.clone(), target: target.clone(), time, keen, shun }
    if (!this.lens) {
      this.hurry()
    }
  }
  /** Something happens at `target`: looked at from an open place `far` off, from the side one is on already if that will do. `or`: just as well there, if it is hidden here. */
  show(target: Vector3, far: number, lift: number, shun?: number, or?: Array<Vector3>, turn?: number) {
    o.subVectors(this.eye, target)
    // From below or from right above there is no such side.
    const a = turn ?? (Math.hypot(o.x, o.y) > far * 0.15 ? Math.atan2(o.y, o.x) : -2)
    this.goto(
      p_.set(
        target.x + Math.cos(a) * Math.cos(lift) * far,
        target.y + Math.sin(a) * Math.cos(lift) * far,
        target.z + Math.sin(lift) * far,
      ),
      target,
      1.2,
      turn === undefined ? 0.35 : 2,
      shun,
    )
    must(this.ask, 'ask').or = or
  }
  /** The same for one of shows/: right there, or along with it. */
  attend(q: NonNullable<Playing['see']>) {
    if (!q.along) {
      this.show(q.target, q.distance, q.up ?? 0.5, undefined, undefined, q.turn)
      return
    }
    let last = q.along()
    if (last) {
      this.chase({
        distance: q.distance,
        rise: q.up === undefined ? undefined : 1.02 * Math.tan(q.up),
        position: () => must((last = must(q.along, 'along')() ?? last)),
        gone: () => !must(q.along, 'along')(),
      })
    }
  }
  /** After somebody. Going from one to the next, the way back stays where it was, and you keep your zoom. */
  chase(f: Followed) {
    if (!this.before) {
      this.zoom = 1
    }
    this.before ??= this.ask
      ? [this.ask.eye, this.ask.target]
      : this.fly
        ? [this.fly.eye.clone(), this.fly.target.clone()]
        : [this.eye.clone(), this.target.clone()]
    this.ask = this.fly = null
    this.follow = f
    this.turned = false
    this.attach(null)
  }
  /** Back to where you were. */
  back() {
    this.follow = null
    if (this.before) {
      this.goto(...this.before)
    }
  }
  /** Somebody has taken hold of the picture. */
  hold(camera: PerspectiveCamera, target: Vector3) {
    this.ask = null
    if (!this.fly) {
      return
    }
    this.fly = null
    this.v.set(0, 0, 0)
    this.w.set(0, 0, 0)
    if (this.follow) {
      this.take(camera, target)
      return
    }
    // Caught on the way: from now on it turns about what is in the middle, not about something behind the next hill.
    if (!this.lens) {
      return
    }
    const far = camera.position.distanceTo(target)
    camera.getWorldDirection(o)
    target.copy(camera.position).addScaledVector(o, Math.max(0.8, this.lens.seen(camera.position, o, far)))
    this.target.copy(target)
  }

  // ---------------------------------------------------------------- going along
  /** Who is followed, a little softer than they walk, and round them: which way they go, how far from right behind, how high up, how far off. */
  private readonly at = [
    { x: 0, v: 0 },
    { x: 0, v: 0 },
    { x: 0, v: 0 },
  ]
  private readonly head = { x: 0, v: 0 }
  private readonly side = { x: 0, v: 0 }
  private readonly up = { x: 0.5, v: 0 }
  private readonly far = { x: 5, v: 0 }
  private pick: [number, number] = [0, 0]
  private wait = 0
  private shut = 0
  private stuck = 0
  /** Where it would like to be by now. */
  private readonly now = { eye: new Vector3(), target: new Vector3() }
  /** Behind and above, or out over the edge with the city in the picture; for whoever climbs a wall, off the wall. */
  private aim(f: Followed, p: Vector3, dir: Vector3, side: [number, number]) {
    const d = f.distance * this.zoom
    const up = f.up ?? UP
    if (up.z <= 0.9) {
      o.copy(dir)
        .multiplyScalar(-d * (0.55 + 0.45 * up.z ** 2))
        .addScaledVector(up, d * (1 - 0.38 * up.z ** 2))
    } else {
      const { center } = must(this.lens, 'lens').world.part
      const l = or(Math.hypot(p.x - center.x, p.y - center.y), 1)
      const s = f.outside ?? 0
      const [x, y] =
        s !== 0
          ? [((p.x - center.x) / l) * s - dir.x * 0.7, ((p.y - center.y) / l) * s - dir.y * 0.7]
          : [-dir.x, -dir.y]
      const a = Math.atan2(y, x)
      const flat = d * Math.max(0.12, 1.02 - side[1] * 0.6)
      o.set(Math.cos(a) * flat, Math.sin(a) * flat, d * ((s !== 0 ? 0.42 : (f.rise ?? 0.55)) + side[1]))
    }
    const far = o.length()
    return { yaw: Math.atan2(o.y, o.x), up: Math.asin(clamp(o.z / far, -1, 1)), far }
  }
  private put(out: Vector3, at: Vector3, yaw: number, up: number, far: number) {
    return out.set(
      at.x + Math.cos(yaw) * Math.cos(up) * far,
      at.y + Math.sin(yaw) * Math.cos(up) * far,
      at.z + Math.sin(up) * far,
    )
  }
  /** How bad it is to stand there: 0 is fine, leaves are a pity, a wall is out of the question. */
  private bad(p: Vector3, eye: Vector3) {
    const { solid, world } = must(this.lens, 'lens')
    p_.set(p.x, p.y, p.z + 0.3)
    o.subVectors(eye, p_)
    const l = o.length()
    const h = solid.ray(p_, o.divideScalar(l), l, 0.3, true)
    if (h && h.what !== 'leaves') {
      return 1
    }
    if (!solid.free(eye, 0.4, THIN) || !world.sees(p_, eye, 0.2)) {
      return 1
    }
    return h ? 0.2 : 0
  }
  /** The best side, just now and where they are in a moment; the one it is on already if there is little in it. */
  private round(f: Followed, p: Vector3, dir: Vector3) {
    if ((f.up ?? UP).z <= 0.9) {
      return this.pick
    }
    const eye = new Vector3()
    const soon = p.clone().addScaledVector(dir, Math.min(f.distance * 0.5, 2.5))
    let best = this.pick
    let least = Infinity
    for (const q of SIDES) {
      const c =
        Math.abs(q[0]) * 0.12 +
        q[1] * 0.25 +
        Math.abs(turned(q[0] - this.pick[0])) * 0.12 +
        Math.abs(q[1] - this.pick[1]) * 0.12
      if (c >= least) {
        continue
      }
      const g = this.aim(f, p, dir, q)
      const cost = c + this.bad(p, this.put(eye, p, g.yaw + q[0], g.up, g.far)) * 6
      if (cost >= least) {
        continue
      }
      const all = cost + this.bad(soon, this.put(eye, soon, g.yaw + q[0], g.up, g.far)) * 2
      if (all < least) {
        least = all
        best = q
      }
    }
    return best
  }
  /** Goes after whoever it is, by a way that is clear, and is behind them when it gets there. */
  private attach(from: { camera: PerspectiveCamera; target: Vector3 } | null) {
    this.joining = !from || !this.lens
    if (this.joining) {
      this.waited = 0
      return
    }
    const f = must(this.follow, 'follow')
    const { p, dir } = f.position()
    this.goal.copy(p)
    this.shut = this.stuck = 0
    this.wait = 0.5
    const { eye, target } = this.now
    if (f.track) {
      f.track(must(this.lens, 'lens'), this.zoom, eye, target, 0)
    } else {
      this.pick = this.round(f, p, dir)
      const g = this.aim(f, p, dir, this.pick)
      Object.assign(this.head, { x: g.yaw, v: 0 })
      Object.assign(this.side, { x: this.pick[0], v: 0 })
      Object.assign(this.up, { x: g.up, v: 0 })
      Object.assign(this.far, { x: g.far, v: 0 })
      p.toArray().forEach((x, i) => Object.assign(this.at[i]!, { x, v: 0 }))
      this.put(eye, p, g.yaw + this.pick[0], g.up, g.far)
      target.copy(p)
    }
    this.fly = new Fly(
      must(this.lens, 'lens').route(
        must(from, 'from').camera.position,
        must(from, 'from').target,
        eye,
        target,
        1.1,
        2.2,
        this.v,
      ),
      eye.clone(),
      target.clone(),
      this.v.clone(),
      this.w.clone(),
    )
  }
  private joining = false
  /** One step along with them: where it should be is in `now`. */
  private tail(dt: number, speed: number) {
    const f = must(this.follow, 'follow')
    const { eye, target } = this.now
    if (f.track) {
      f.track(must(this.lens, 'lens'), this.zoom, eye, target, dt)
      return
    }
    const { p, dir } = f.position()
    const q = Math.sqrt(speed)
    p.toArray().forEach((x, i) => spring(this.at[i]!, x, (i < 2 ? 9 : 5) * speed, dt))
    target.set(this.at[0]!.x, this.at[1]!.x, this.at[2]!.x)
    this.wait -= dt
    if (this.wait < 0 && !this.turned && !this.fly) {
      this.wait = 0.3
      const g = this.aim(f, p, dir, this.pick)
      const bad = this.bad(p, this.put(eye, p, g.yaw + this.pick[0], g.up, g.far)) >= 1
      this.shut = bad ? this.shut + 1 : 0
      // A post going by is nothing. A wall is.
      if (this.shut > 1) {
        this.pick = this.round(f, p, dir)
        this.shut = 0
      }
    }
    const g = this.aim(f, p, dir, this.pick)
    swing(this.head, g.yaw, 1.7 * q, dt)
    // Round them the way that is shorter, and not at once.
    swing(this.side, this.pick[0], 2.1 * q, dt)
    spring(this.up, g.up, 2.1 * q, dt)
    spring(this.far, g.far, 3 * q, dt)
    this.put(eye, target, this.head.x + this.side.x, this.up.x, this.far.x)
  }
  /** From here on as it stands: you have turned it, or zoomed. */
  private take(camera: PerspectiveCamera, target: Vector3) {
    o.subVectors(camera.position, target)
    const far = or(o.length(), 1)
    const yaw = Math.atan2(o.y, o.x)
    Object.assign(this.side, { x: turned(yaw - this.head.x), v: 0 })
    Object.assign(this.up, { x: Math.asin(clamp(o.z / far, -1, 1)), v: 0 })
    Object.assign(this.far, { x: far, v: 0 })
    this.at.forEach((q, i) => {
      q.x = target.getComponent(i)
    })
  }

  /** Before the controls have their say. `held`: a button is down. */
  step(dt: number, camera: PerspectiveCamera, target: Vector3, held: boolean, speed: number) {
    const { lens } = this
    if (this.follow && this.joining) {
      if (lens) {
        this.attach({ camera, target })
      } else if ((this.waited += dt) > 4) {
        this.follow = null
      }
    }
    if (this.ask && (lens || (this.waited += dt) > 4)) {
      const { eye, target: to, time, keen, shun, or } = this.ask
      this.ask = null
      // `keen` 2: exactly there, as the show asked.
      let at = lens && keen < 2 ? lens.stand(to, eye, keen, shun) : eye
      if (lens && or && or.length !== 0) {
        let best = lens.view(at, to)
        const off = eye.clone().sub(to)
        const first = to.clone()
        for (const q of or) {
          if (best > 0.8) {
            break
          }
          const p = lens.stand(q, q.clone().add(off), keen, shun)
          const much = lens.view(p, q) - 0.05
          if (much > best) {
            best = much
            at = p
            to.copy(q)
          }
        }
        if (!first.equals(to)) {
          this.goal.copy(to)
        }
      }
      const from: [Vector3, Vector3] = [camera.position.clone(), target.clone()]
      const plain: Flight = {
        time: 1.8,
        at: (e, p, t) => {
          p.lerpVectors(from[0], at, e)
          t.lerpVectors(from[1], to, e)
        },
      }
      this.fly = new Fly(
        lens ? lens.route(...from, at, to, time, 2.4, this.v) : plain,
        at.clone(),
        to.clone(),
        this.v.clone(),
        this.w.clone(),
      )
    }
    if (this.fly) {
      const f = this.follow
      if (f) {
        this.tail(dt, speed)
      }
      if (this.fly.step(dt, camera.position, target, f ? this.now : undefined)) {
        this.fly = null
        if (f) {
          camera.position.copy(this.now.eye)
          target.copy(this.now.target)
        }
      }
      this.was = 0
      return
    }
    const f = this.follow
    if (!f || !lens || this.joining) {
      return
    }
    const far = camera.position.distanceTo(target)
    if (this.was !== 0) {
      this.zoom = clamp(
        this.zoom * (far / this.was),
        0.85 / f.distance,
        Math.max(1, (lens.world.part.size.length() * 1.5) / f.distance),
      )
    }
    const mine = this.turned || held
    if (mine) {
      // It stays on that side, and comes along.
      if (!f.track) {
        this.take(camera, target)
      }
      o.subVectors(camera.position, target)
      this.tail(dt, speed)
      p_.subVectors(this.now.target, target)
      target.copy(this.now.target)
      camera.position.add(p_)
      return
    }
    this.tail(dt, speed)
    camera.position.copy(this.now.eye)
    target.copy(this.now.target)
  }
  private was = 0

  /** After the controls: never into anything, whoever asked for it. */
  settle(dt: number, camera: PerspectiveCamera, target: Vector3) {
    const { lens, follow: f } = this
    const p = camera.position
    // Along the rails all of it has been looked at before.
    if (lens && !this.fly && !(f?.track && !this.turned)) {
      const far = p.distanceTo(target)
      const want = p_.copy(p).clone()
      lens.slide(this.eye, p, f ? Math.min(0.3, far * 0.1) : clamp(Math.min(far * 0.12, room(far)), 0.25, 1.4))
      // Left behind at a corner: it finds a way round by itself.
      if (f && !this.joining && !this.turned) {
        this.stuck = want.distanceTo(p) > far * 0.35 + 0.3 ? this.stuck + dt : Math.max(0, this.stuck - dt)
        if (this.stuck > 0.7) {
          this.attach({ camera, target })
        }
      }
    }
    // Whoever it is may have gone round a corner meanwhile.
    else if (lens && f && !f.track && !this.fly?.flight.blink) {
      lens.slide(this.eye, p, 0.25)
    }
    if (dt > 0) {
      o.subVectors(p, this.eye).divideScalar(dt)
      if (o.length() > 400) {
        o.set(0, 0, 0)
      }
      this.v.lerp(o, 0.35)
      o.subVectors(target, this.target).divideScalar(dt)
      if (o.length() > 400) {
        o.set(0, 0, 0)
      }
      this.w.lerp(o, 0.35)
    }
    this.eye.copy(p)
    this.target.copy(target)
    this.was = f && !this.fly ? p.distanceTo(target) : 0
  }
  /** How close the lens cuts off: never what it stands right in front of. */
  near(p: Vector3, far: number) {
    return Math.min(clamp(far * 0.02, 0.06, 2), this.lens ? Math.max(0.05, this.lens.gap(p, 3.4) * 0.6) : 2)
  }
}
