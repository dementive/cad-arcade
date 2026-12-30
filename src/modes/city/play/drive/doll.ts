import { must } from '../../../../core/must'
import { BufferGeometry, Group, Vector3 } from 'three'
import { join, order, pieces, ready } from '../../people/closet'
import { person, type Person } from '../../people/dress'
import type { Shape } from '../../people/figure'
import { FRAMES } from '../../people/frame'
import { matter } from '../../people/matter'
import { gait, type Pose as Move, pose as posed, strideOf } from '../../people/moves'
import { blend, BONE, S, type Stance } from '../../people/rig'
import { Body, geometry } from '../../people/someone'
import { drop, street } from './bits'
import type { Look } from '../../people/look'

/*
 * Somebody. In metres, looking along +x, feet at z = 0. What they are made of is in ../../people; here is how one of them lives: what they do now, how they got there from what
 * they did before, where they look, when they blink. The same person in the street (at the city's scale) and indoors.
 */

export type Pose =
  | 'stand'
  | 'sit'
  | 'talk'
  | 'lean'
  | 'cheer'
  | 'wave'
  | 'type'
  | 'sleep'
  | 'box'
  | 'hit'
  | 'ko'
  | 'ride'
  | 'sweep'
  | 'lift'
  | 'throw'
  | 'drink'
  | 'fall'
  | 'swim'
  | 'arms'
  | 'think'
  | 'serve'
  | 'point'
  | 'hips'
  | 'skate'
  | 'phone'
  | 'drive'
  | 'rack'
  | 'snow'
const { PI, abs, exp, max, min, sin, cos } = Math
/** How long it takes from one pose into the next, in seconds. */
const TURN: Partial<Record<Move, number>> = {
  hit: 0.07,
  box: 0.12,
  ko: 0.4,
  fall: 0.16,
  lift: 0.16,
  rack: 0.16,
  sleep: 0.5,
}
/** Feet that stay where they are when the body turns: only in these. */
const STANDS = new Set<Move>(['stand', 'talk', 'wave', 'arms', 'think', 'hips', 'phone', 'point', 'serve', 'drink'])
const wrap = (a: number) => a - PI * 2 * Math.round(a / (PI * 2))
const v_ = new Vector3()
const e_ = new Vector3()
const NONE = new BufferGeometry()
let late = 0
/** From how far off fewer corners will do. */
const NEAR = 2.2

type Foot = { h: number; from: number; k: number }

export class Doll {
  readonly group = new Group()
  readonly head = new Group()
  /** What is in the right hand goes in here, along -z from the wrist. */
  readonly hand = new Group()
  pose: Pose = 'stand'
  /** How fast they walk, in m/s, below zero backwards; and how far they have come. */
  speed = 0
  private walked = Math.random()
  /** Talking now: the mouth moves. */
  says = 0
  /** Where to look: turn of the head. */
  look = 0
  t = Math.random() * 60
  private blink = 2
  tall = 1
  /** How far wheels under them have gone, in metres: for the legs of whoever is on a bicycle. */
  rolled = 0
  private who!: Person
  private current: Body | undefined
  private get body(): Body {
    return must(this.current, 'body')
  }
  private readonly gone = { value: 0 }
  private readonly mat: ReturnType<typeof matter>
  private readonly now: Stance
  private readonly was: Stance
  private readonly want: Stance
  private mix = 1
  private doing: Move | 'walk' = 'stand'
  private since = 0
  private turned = 0
  private pace = 0
  private yaw = NaN
  /** For each foot: which way it was put down, and how far it is into being put somewhere else. */
  private readonly feet: [Foot, Foot] = [
    { h: 0, from: 0, k: 1 },
    { h: 0, from: 0, k: 1 },
  ]
  private ended = false
  private readonly tips = [new Vector3(), new Vector3(), new Vector3()]
  /** How much of them there is to see: less for whoever has the camera at the back of their head. */
  readonly sheer = { value: 1 }
  /** `set` 1: for the street. `whole`: not to be seen before all of it is there in the best quality. */
  like: Look
  readonly set: number
  readonly whole: boolean
  constructor(like: Look, set = 0, whole = false) {
    this.like = like
    this.set = set
    this.whole = whole
    this.mat = matter(
      set !== 0 ? street.u : null,
      set !== 0 ? { quick: this.gone, sheer: this.sheer } : { quick: this.gone },
    )
    this.hand.matrixAutoUpdate = this.head.matrixAutoUpdate = false
    this.group.add(this.head, this.hand)
    this.dress(like)
    this.now = this.body.rig.rest()
    this.was = this.body.rig.rest()
    this.want = this.body.rig.rest()
    this.step(0)
  }
  private shape = ''
  /** Puts on something else. */
  dress(k: Look) {
    this.like = k
    const w = (this.who = person(k))
    this.tall = w.tall
    this.group.scale.setScalar(this.tall)
    const f = FRAMES[w.shape.sort]
    const name = JSON.stringify([w.shape, w.palette])
    if (this.current === undefined || this.current.frame !== f) {
      const old = this.current
      this.current = new Body(f, NONE, this.mat)
      this.body.frustumCulled = false
      if (this.set !== 0) {
        this.body.onBeforeRender = (_r, _s, camera) => this.near(e_.setFromMatrixPosition(camera.matrixWorld))
      }
      if (old !== undefined) {
        this.group.remove(old)
        for (const g of [...this.made, this.old]) {
          g?.dispose()
        }
        this.made = [null, null, null]
        this.old = null
        old.end()
      }
      this.group.add(this.body)
      this.shape = ''
    }
    this.body.build = { wide: w.wide, belly: max(0, w.wide - 1) * 0.9 }
    if (name === this.shape) {
      return
    }
    this.shape = name
    // On the street in the rough first, which takes no time; whoever is close by never is.
    this.drop()
    // Whoever came on last is who one looks at.
    late += 1e-5
    for (const [rough = 0, soon = 0] of this.set !== 0
      ? [
          [2, 5],
          [1, 2.4],
          [0, 2.2],
        ]
      : this.whole
        ? [[0, 6]]
        : [
            [1, 5],
            [0, 4],
          ]) {
      order(w.shape, rough, soon + late, () => this.wear(name, w.shape, rough))
    }
  }
  /** The same person with more and with fewer corners, as they are made. */
  private made: Array<BufferGeometry | null> = [null, null, null]
  private far = false
  private drop() {
    for (const g of this.made) {
      if (g && g !== this.body.geometry) {
        g.dispose()
      }
    }
    this.old = this.made.find((g) => g === this.body.geometry) ?? null
    this.made = [null, null, null]
  }
  private old: BufferGeometry | null = null
  private wear(name: string, shape: Shape, rough: number) {
    if (this.ended || name !== this.shape || !ready(shape, rough)) {
      return
    }
    this.made[rough] = geometry(join(pieces(shape, rough)), this.who.palette)
    this.pick()
  }
  /** Whoever stands across the street does not need every thread. */
  private pick() {
    const [a, b, c] = this.made
    const g = (this.far ? (b ?? c ?? a) : (a ?? b ?? c)) ?? this.body.geometry
    if (g === this.body.geometry) {
      return
    }
    this.body.geometry = g
    this.old?.dispose()
    this.old = null
  }
  private near(eye: Vector3) {
    const d = v_.setFromMatrixPosition(this.group.matrixWorld).distanceTo(eye)
    const far = d > NEAR * (this.far ? 0.88 : 1)
    if (far !== this.far) {
      this.far = far
      this.pick()
    }
  }
  /** All there, and to be seen. */
  get here() {
    return this.body.geometry !== NONE
  }
  /** Goes on by `dt`: walks if `speed`, does what its pose says otherwise. */
  step(dt: number) {
    const t = (this.t += dt)
    const { rig } = this.body
    const { way } = this.who
    const s = this.want
    s.set(rig.rest())
    const v = this.speed / this.tall
    // Not at once from standing to a run: weight has to get going.
    this.pace += (abs(v) - this.pace) * (1 - exp(-dt * (abs(v) > this.pace ? 9 : 14)))
    const walks = abs(v) > 0.12
    const doing: Move | 'walk' = walks ? 'walk' : this.pose
    if (doing !== this.doing) {
      this.was.set(this.now)
      this.mix = 0
      this.turned = doing === 'walk' || this.doing === 'walk' ? 0.2 : (TURN[doing] ?? 0.34)
      this.doing = doing
      this.since = 0
    }
    this.since += dt
    if (walks) {
      const go = max(0.35, this.pace)
      const long = strideOf(rig, go, way)
      this.walked = (this.walked + (v * dt) / long + 1) % 1
      gait(rig, s, this.walked, go, way)
    } else {
      posed(rig, s, this.pose, { t, way, build: this.body.build, since: this.since, says: false, rolled: this.rolled })
    }
    this.stay(s, dt, walks)
    // Where they look: the eyes first, then the head, then the shoulders.
    const l = max(-1.5, min(1.5, this.look))
    if (l !== 0) {
      s[S.head]! += l * 0.5
      s[S.neck]! += l * 0.28
      s[S.chest]! += l * 0.12
      s[S.look] = max(-0.45, min(0.45, s[S.look]! + l * 0.3))
    }
    if (this.says > 0) {
      s[S.open] = max(0, 0.3 + 0.3 * sin(t * 15.5) + 0.26 * sin(t * 9.3 + 1)) * (0.75 + 0.25 * sin(t * 2.1))
      s[S.smile] = 0.35 + 0.25 * sin(t * 6.1)
      s[S.head + 1]! += 0.028 * sin(t * 6.8)
      s[S.brow]! += 0.25 * max(0, sin(t * 3.1))
    }
    this.says = max(0, this.says - dt)
    this.blink -= dt
    if (this.blink < 0) {
      this.blink = Math.random() < 0.18 ? 0.32 : 1.6 + Math.random() * 3.6
    }
    if (this.blink < 0.16) {
      s[S.lid] = max(s[S.lid]!, sin((this.blink / 0.16) * PI) ** 0.7)
    }
    if (this.mix < 1) {
      this.mix = min(1, this.mix + dt / this.turned)
      const k = this.mix
      blend(this.was, s, k * k * (3 - 2 * k), this.now)
    } else {
      this.now.set(s)
    }
    this.body.stand(this.now)
    // What is held goes with the hand.
    rig.hold(this.hand.matrix, BONE.HAND + 1)
    rig.hold(this.head.matrix, BONE.HEAD)
    this.hand.matrixWorldNeedsUpdate = this.head.matrixWorldNeedsUpdate = true
    if (this.set !== 0) {
      // How fast hands and feet go: so much of the picture is gone the next time.
      let far = 0
      ;[BONE.HAND, BONE.HAND + 1, BONE.FOOT].forEach((b, i) => {
        const p = rig.spot(b)
        v_.set(p[0], p[1], p[2])
        far = max(far, v_.distanceTo(this.tips[i]!))
        this.tips[i]!.copy(v_)
      })
      this.gone.value = dt > 0 ? min(1, max(0, far / dt + this.speed - 0.35) * 0.9) : 0
    }
  }
  /** Turning on the spot: the feet stay put until it is too far, then one after the other is set down anew. */
  private stay(s: Stance, dt: number, walks: boolean) {
    const m = this.group.matrixWorld.elements
    const yaw = Math.atan2(m[1], m[0])
    const [a, b] = this.feet
    if (walks || !STANDS.has(this.pose) || !(abs(wrap(yaw - this.yaw)) < 1.2)) {
      a.h = b.h = yaw
      a.k = b.k = 1
      this.yaw = yaw
      return
    }
    this.yaw = yaw
    for (const [i, f] of this.feet.entries()) {
      const o = this.feet[1 - i]!
      const off = wrap(yaw - f.h)
      if (f.k >= 1 && o.k >= 0.75 && abs(off) > (abs(wrap(yaw - o.h)) > abs(off) ? 9 : 0.3)) {
        f.from = f.h
        f.k = 0
      }
      let up = 0
      if (f.k < 1) {
        f.k = min(1, f.k + dt / 0.26)
        const k = f.k * f.k * (3 - 2 * f.k)
        f.h = f.from + wrap(yaw - f.from) * k
        up = sin(f.k * PI)
      }
      const d = -wrap(yaw - f.h)
      if (abs(d) < 0.002 && up === 0) {
        continue
      }
      const [q, c, n] = [S.foot + i * 6, cos(d), sin(d)]
      const [x, y] = [s[q]!, s[q + 1]!]
      s[q] = x * c - y * n
      s[q + 1] = x * n + y * c
      s[q + 2]! += up * 0.045
      s[q + 3]! += up * 0.22
      s[q + 4]! += d
      s[S.pelvis]! += d * 0.3
      s[S.spine]! -= d * 0.3
      s[S.pz]! -= 0.012 * up
    }
  }
  end() {
    this.ended = true
    for (const g of [...this.made, this.old]) {
      g?.dispose()
    }
    this.body.end()
    this.mat.dispose()
    this.group.remove(this.body)
    drop(this.group)
  }
}
