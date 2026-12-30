// The older skating, kept as the preset called Old: a subclass of `Sim` that overrides the parts that differ. Selected through `makeSim` when the tune's `classic` knob is on.

import { must, or } from '../../core/must'
import { MathUtils, Quaternion, Vector3 } from 'three'
import { UP } from './park'
import { nearestRail, railPoint } from './rails'
import { type Input, Sim } from './sim'
import {
  ACROSS,
  BODY,
  dirOf,
  FINGERFLIPS,
  type FlipKind,
  FLIPS,
  GRABS,
  GRINDS,
  LIPS,
  MANUALS,
  ODD_GRABS,
  SPECIALS,
  type SpecialId,
} from './tricks'

const { clamp, lerp } = MathUtils
const q = new Quaternion()
const a = new Vector3()
const b = new Vector3()
const c = new Vector3()

/** The skating of the preset called Old: the same inputs and events as `Sim`, with its own rules for each move. */
export class OldSim extends Sim {
  override get hotFor() {
    return 18
  }
  /** `worth` is what it does for the multiplier: 0 for the little hops that hold a combo together. */
  protected override add(name: string, base: number, worth = 1) {
    const times = this.used.get(name) ?? 0
    this.used.set(name, times + 1)
    const again = this.tricks.filter((t) => t.name === name).length
    const trick = {
      name,
      base:
        base * [1, 0.8, 0.6, 0.45, 0.35][Math.min(4, Math.round(times))]! * [1, 0.5, 0.25, 0.1][Math.min(3, again)]!,
      mult: worth * [1, 0.5, 0.2, 0][Math.min(3, again)]!,
    }
    this.tricks.push(trick)
    if (worth !== 0) {
      this.airTricks++
    }
    this.events.push({ type: 'trick', name })
    this.bankIn = this.k.comboWait
    return trick
  }

  override get comboMult() {
    // Past four it gets harder to impress anyone further.
    const sum = this.tricks.reduce((t, x) => t + x.mult, 0)
    return Math.max(1, Math.round((sum > 4 ? 4 + (sum - 4) * 0.35 : sum) * 2) / 2)
  }

  protected override bank() {
    if (this.tricks.length === 0) {
      return
    }
    const mult = this.comboMult
    const names = this.comboNames
    const points = Math.round((this.comboBase * mult * (1 + Math.min(0.5, this.perfects * 0.1))) / 10) * 10
    const text = names.join(' + ')
    this.score += points
    if (points > this.best) {
      this.best = points
      this.bestText = text
    }
    const before = this.special
    this.special = Math.min(1, this.special + Math.min(0.5, points / 24000))
    if (this.special >= 1) {
      if (before < 1) {
        this.events.push({ type: 'special' })
      }
      this.hot = 18
    }
    this.events.push({
      type: 'bank',
      points,
      mult,
      text,
      tricks: this.tricks.map((t) => t.name),
      perfects: this.perfects,
    })
    const { tally } = this
    tally.combo = Math.max(tally.combo, points)
    tally.longest = Math.max(tally.longest, names.length)
    for (const t of this.tricks) {
      tally.names.set(t.name, (tally.names.get(t.name) ?? 0) + 1)
    }
    this.tricks = []
    this.live = null
    this.perfects = 0
    // Old tricks slowly become worth doing again.
    for (const [k, n] of this.used) {
      this.used.set(k, n * 0.8)
    }
  }

  /** Spend the meter. */
  protected override throwSpecial(id: SpecialId, duration: number) {
    const { name, base } = SPECIALS[id]
    this.act = { id, t: 0, duration }
    this.special = this.hot = 0
    this.tally.specials.add(id)
    this.events.push({ type: 'act', id })
    return this.add(name, base, 2)
  }

  override step(dt: number, input: Input) {
    this.last = this.input
    this.input = { ...input }
    this.time += dt
    this.readTaps()
    if (this.pressed('flip')) {
      this.early.flip = this.time
    }
    if (this.pressed('grab')) {
      this.early.grab = this.time
    }
    this.modeTime += dt
    this.hop = Math.max(0, this.hop - dt)
    this.revert = Math.max(0, this.revert - dt)
    this.link = Math.max(0, this.link - dt)
    this.sketch = Math.max(0, this.sketch - dt)
    this.toys?.step(dt, this)
    if (this.act && (this.act.t += dt) > this.act.duration) {
      this.act = null
    }
    this.railCool = Math.max(0, this.railCool - dt)
    if (this.railCool === 0) {
      this.lastRail = null
    }
    const steps = Math.max(1, Math.ceil((this.v.length() * dt) / 0.45))
    if (this.mode === 'bail') {
      this.stepBail(dt)
    } else {
      if (this.mode === 'ride') {
        this.controlRide(dt)
      } else if (this.mode === 'air') {
        this.controlAir(dt)
      } else {
        this.stepGrind(dt)
      }
      for (let i = 0; i < steps; i++) {
        const h = dt / steps
        if (this.mode === 'ride') {
          this.moveRide(h)
        } else if (this.mode === 'air') {
          this.moveAir(h)
        }
      }
    }
    this.pickups()
    if (this.bankIn > 0 && this.mode === 'ride' && !this.manual && !this.wallriding) {
      this.bankIn -= dt
      if (this.bankIn <= 0) {
        this.bank()
      }
    }
    if (this.hot > 0) {
      this.hot -= dt
      if (this.hot <= 0) {
        this.special = 0.6
      }
    } else if (this.mode === 'ride') {
      this.special = Math.max(0, this.special - dt * 0.012)
    }
    this.watch(dt)
  }

  protected override controlRide(dt: number) {
    const { input: i, v, normal: n, k, dy } = this
    let speed = v.length()
    const flat = n.z > k.flat

    // Steering. A tight carve costs a little speed.
    const rate =
      (flat ? lerp(k.turnSlow, k.turnFast, clamp(speed / k.turnFastAt, 0, 1)) : k.turnWall) *
      (this.manual ? k.manualSteer : 1)
    if (i.x !== 0) {
      q.setFromAxisAngle(n, -i.x * rate * dt)
      v.applyQuaternion(q)
      this.nose.applyQuaternion(q)
      if (flat) {
        v.multiplyScalar(1 - k.turnScrub * dt)
      }
    }

    // Gravity along the surface; climbing is a little cheaper than falling is rich, so pumping the walls pays.
    const pump = v.z > 0 ? (this.charge >= 0 || dy > 0 ? k.pumpGravity : k.climbGravity) : 1
    a.copy(UP).addScaledVector(n, -n.z)
    v.addScaledVector(a, -k.gravity * pump * dt)

    // Pushing: the skater always keeps rolling, W hustles, S drags a foot.
    const along = or(Math.sign(v.dot(this.nose)), 1)
    speed = v.length()
    if (flat) {
      const want = dy > 0 ? k.hustle : k.cruise
      if (dy < 0 && !this.manual) {
        v.multiplyScalar(Math.max(0, 1 - dt * k.brake))
      } else if (speed < want && !this.manual) {
        v.addScaledVector(this.nose, along * (speed < k.pushStartBelow ? k.pushStart : k.push) * dt)
      }
    }
    speed = v.length()
    v.multiplyScalar(
      1 -
        dt * (k.drag + (speed > k.fastFrom ? (speed - k.fastFrom) * k.fastDrag : 0) + (speed > k.top ? k.topDrag : 0)),
    )

    // The nose follows the way we roll, forward or fakie.
    if (speed > 1) {
      a.copy(v).multiplyScalar(along / speed)
      this.nose.lerp(a, 1 - Math.exp(-dt * k.noseFollow))
    }
    this.up.lerp(n, 1 - Math.exp(-dt * k.boardFollow)).normalize()
    this.straighten()

    if (this.wallriding) {
      this.wallTime += dt
      if (this.live) {
        this.live.base += 220 * dt
      }
      this.bankIn = 0.5
      if (n.z > 0.5 || this.wallTime > k.wallrideTime) {
        this.wallriding = false
        this.live = null
      }
    }

    // Manuals
    if (this.link > k.revertLink && (this.pressed('manual') || this.pressed('revert')) && n.z < 0.8) {
      // Revert: slide it round on the way down, and the combo lives on.
      this.nose.negate()
      this.revert = k.revertTime
      this.link = k.revertAfter
      this.bankIn = k.revertCombo
      this.add('Revert', 150, 0.5)
      this.tally.reverts++
      this.events.push({ type: 'revert' })
    }
    const asked = this.time - this.ask.at < k.manualBuffer
    if (
      (asked || (i.manual && (this.pressed('manual') || this.modeTime < k.manualLand || this.link > 0))) &&
      !this.manual &&
      n.z > k.manualFlat &&
      speed > k.manualFrom
    ) {
      this.manual = true
      this.latched = asked
      this.ask.at = -9
      this.link = 0
      this.manualTime = 0
      this.manualLength = 0
      this.balance = (this.random() - 0.5) * 2 * k.startLean
      this.balanceV = 0
      this.stats.manuals++
      this.manualStyle = (asked ? this.ask.nose : dy > 0) ? 1 : 0
      this.live = this.add(MANUALS[this.manualStyle]!.name, 100)
    } else if (this.manual) {
      this.manualTime += dt
      this.manualLength += speed * dt
      if (this.live) {
        this.live.base += 200 * dt
      }
      this.bankIn = this.k.comboWait
      this.tally.manual = Math.max(this.tally.manual, this.manualLength)
      if (this.pressed('flip') || this.pressed('grab')) {
        // Shuffle into another one.
        this.early.flip = this.early.grab = -9
        this.manualStyle = this.hot > 0 ? 5 : (this.manualStyle + 1) % 5
        this.live =
          this.hot > 0
            ? this.throwSpecial('facemill', 1.6)
            : this.add(MANUALS[this.manualStyle]!.name, MANUALS[this.manualStyle]!.base)
        this.balance *= k.switchCalm
        this.balanceV *= k.switchCalm * 0.67
        this.hop = 0.24
        this.tally.switches++
        this.events.push({ type: 'switch' })
      }
      const steer = this.latched && this.manualTime < k.manualGrace ? 0 : or(-i.y, i.x)
      if (this.wobble(dt, k.manualHard + this.manualTime * k.manualHarder, steer)) {
        this.bail('Lost the balance')
        return
      }
      if (!(i.manual || this.latched) || n.z < 0.35 || speed < k.manualStop) {
        this.manual = this.latched = false
        this.live = null
      }
    }

    // Slow at the top with a hand out: stall on the coping.
    if (i.grab && n.z < 0.55 && v.z > 0 && v.z < k.stallSpeed && this.railCool === 0 && this.tryLip()) {
      return
    }

    // Grab the coping on the way past.
    if (i.grind && this.railCool === 0 && this.tryGrind(k.reachRide)) {
      return
    }

    // Ollie: hold to load, let go to pop.
    if (this.pressed('jump')) {
      this.charge = 0
    }
    if (this.charge >= 0) {
      this.charge += dt
      this.crouch = Math.min(1, this.charge / k.chargeTime)
      if (!i.jump) {
        this.pop()
      }
    } else {
      this.crouch = Math.max(0, this.crouch - dt * k.crouchEase)
    }
  }

  protected override pop() {
    const { normal: n, k } = this
    const power = lerp(k.popLow, k.popHigh, this.crouch)
    this.charge = -1
    const wallie = this.wallriding
    this.manual = this.latched = false
    this.wallriding = false
    this.events.push({ type: 'pop', power: this.crouch })
    if (n.z < k.steep) {
      // Off a wall: more height, and stay with the wall.
      this.v.addScaledVector(UP, power * (this.v.z > 0 ? k.lipPop : k.lipPopDown)).addScaledVector(n, k.lipOut)
      this.launch(true)
      if (this.v.z < 0) {
        this.v.addScaledVector(n, k.dropOut)
      }
    } else {
      a.copy(n).addScaledVector(UP, k.popUpright).normalize()
      this.v.addScaledVector(a, power)
      this.launch(false)
    }
    this.p.addScaledVector(n, 0.05)
    if (wallie) {
      this.add('Wallie', 300)
    } else {
      this.add(this.vert ? 'Lip Pop' : 'Ollie', 50, 0)
    }
  }

  /** Leave the surface with the speed we have. */
  override launch(vert: boolean) {
    const { normal: n, k } = this
    const out = this.input.manual || this.input.revert
    this.setMode('air')
    this.manual = this.latched = false
    this.wallriding = false
    this.vert = vert && !out
    if (vert) {
      this.wall.set(n.x, n.y, 0)
      if (this.wall.lengthSq() < 1e-4) {
        this.vert = false
      }
      this.wall.normalize()
      if (out) {
        // Climb out: over the lip instead of back down.
        a.copy(this.wall).multiplyScalar(-1)
        this.v.addScaledVector(a, Math.max(0, k.climbOut - this.v.dot(a)))
        this.v.z += k.climbOutUp
        this.up.lerp(UP, 0.3).normalize()
      }
    }
    this.v.z = Math.min(this.v.z, k.maxRise)
    this.lipZ = this.p.z
    this.airFrom = this.p.z
    this.airTop = this.p.z
    this.spin = 0
    this.spinRate = 0
    this.predictIn = 0
    this.toLand = 1
    this.gapsThisAir.clear()
    this.calm()
    this.grabsThisAir = 0
    this.airTricks = 0
    this.railFrom = null
    if (this.vert) {
      this.stats.verts++
    }
  }

  protected override moveRide(h: number) {
    const { v, p, normal: n, park, k } = this
    const speed = v.length()
    if (speed < 1e-3) {
      return
    }
    if (n.z > 0.9) {
      const f = park.floorAt(p)
      if (f >= 0) {
        this.floorFrom = f
      }
    }
    // Does the surface bend away faster than the wheels can follow?
    const ahead = k.lookAhead
    a.copy(p).addScaledVector(v, ahead / speed)
    const drop = park.field.at(a)
    if (drop > k.liftOff && speed * speed * ((2 * drop) / (ahead * ahead)) > k.wheelGrip + k.gravity * n.z) {
      const steep = n.z < k.steep && v.z > k.lipSpeed
      if (this.charge >= 0 && steep && k.autoLip !== 0) {
        // Loaded up at the lip: pop for the player.
        this.pop()
      } else {
        this.launch(steep)
        if (steep) {
          this.add('Lip Launch', 60, 0)
        }
      }
      return
    }
    p.addScaledVector(v, h)
    a.copy(n)
    for (let i = 0; i < 2; i++) {
      park.field.normal(b.copy(p).addScaledVector(n, 0.25), n, park.field.cell * 1.15)
      p.addScaledVector(n, -clamp(park.field.at(p), -0.6, 0.6))
    }
    q.setFromUnitVectors(a, n)
    v.applyQuaternion(q)
    v.addScaledVector(n, -v.dot(n)).setLength(speed)
    this.nose.applyQuaternion(q)
    this.up.applyQuaternion(q)
    if (n.z < k.ceiling) {
      this.launch(false)
      v.addScaledVector(n, k.ceilingKick)
    }
  }

  protected override predict() {
    // Fly ahead to see where and when this lands.
    const f = this.park.field
    a.copy(this.p)
    b.copy(this.v)
    let t = 0
    const h = 0.025
    while (t < 2.4) {
      b.z -= this.g * h
      a.addScaledVector(b, h)
      t += h
      if (f.at(a) < 0) {
        break
      }
    }
    this.toLand = t
    f.normal(a, this.landNormal, 1.4)
    if (this.landNormal.z < -0.2) {
      this.landNormal.set(0, 0, 1)
    }
  }

  protected override controlAir(dt: number) {
    const { input: i, v, k, dx, dy, turn } = this
    if ((this.predictIn -= dt) <= 0) {
      this.predict()
      this.predictIn = 0.05
    }
    this.toLand = Math.max(0.01, this.toLand - dt)
    this.airTop = Math.max(this.airTop, this.p.z)
    this.crouch = Math.max(0, this.crouch - dt * 6)
    this.charge = -1

    // Spin, and square up when hands off.
    if (turn !== 0) {
      this.spinRate = lerp(this.spinRate, -turn * (this.vert ? k.spinVert : k.spinFlat), 1 - Math.exp(-dt * k.spinUp))
    } else {
      this.spinRate *= Math.exp(-dt * k.spinStop)
      a.copy(v)
      if (this.vert) {
        a.set(v.x * 0.5, v.y * 0.5, -Math.max(20, Math.abs(v.z)))
      }
      a.addScaledVector(this.up, -a.dot(this.up))
      if (a.lengthSq() > 4) {
        a.normalize()
        const cos = this.nose.dot(a)
        if (cos < 0) {
          a.negate()
        }
        const angle = Math.atan2(c.crossVectors(this.nose, a).dot(this.up), Math.abs(cos))
        const urgency = clamp(1.2 - this.toLand * 1.6, this.vert ? 0.12 : 0.25, 1)
        this.turnInAir(clamp(angle, -1, 1) * Math.min(1, dt * k.squareUp * urgency))
      }
    }
    this.turnInAir(this.spinRate * dt)
    // A first vert air turns itself around, so letting go of everything still looks right.
    if (this.vert && turn === 0 && Math.abs(this.spin) < 0.4 && this.nose.z > 0.4 && this.airTop - this.airFrom > 1.5) {
      this.turnInAir(dt * k.turnAround)
    }

    // Lean toward whatever we are about to land on.
    if (this.vert) {
      a.copy(this.toLand < 0.35 ? this.landNormal : this.wall)
      if (this.toLand >= 0.35) {
        a.z += 0.12
      }
    } else {
      a.copy(UP).lerp(this.landNormal, clamp(1.15 - this.toLand * 1.8, 0, 1))
    }
    b.copy(this.up)
      .lerp(a, 1 - Math.exp(-dt * (this.toLand < 0.3 ? k.airLeanLate : k.airLean)))
      .normalize()
    q.setFromUnitVectors(this.up, b)
    this.up.copy(b)
    this.nose.applyQuaternion(q)
    this.straighten()

    // Tricks
    const full = this.hot > 0
    const dir = dirOf(dx, dy)
    if (this.flip && this.pressed('flip') && this.flip.count < k.flipMost && !this.act) {
      // Again! If there is room for another turn.
      const f = this.flip
      const need = (1 - f.t) * f.duration + k.flipAgain
      if (this.toLand > need + k.flipAgainSpare) {
        this.early.flip = -9
        f.count++
        f.from = { ...f.at }
        f.to = { r: f.to.r + f.roll, p: f.to.p + f.pitch, y: f.to.y + f.yaw }
        f.t = 0
        f.duration = need
        this.events.push({ type: 'flip' })
      }
    }
    if (this.grab && !this.act && this.pressed('flip') && this.toLand > k.fingerNeeds) {
      this.early.flip = -9
      this.grab = null
      this.live = null
      this.startFlip(FINGERFLIPS[dir], true)
    } else if (!this.flip && !this.grab && this.toLand > k.flipNeeds && this.wants('flip')) {
      if (full && this.toLand > k.specialNeeds) {
        if (dx !== 0) {
          this.throwSpecial('rocket', 1)
          this.v.z = Math.min(k.maxRise, Math.max(0, this.v.z) + k.rocketKick)
          this.predictIn = 0
        } else if (dy > 0) {
          const time = clamp(this.toLand - 0.16, 0.5, 1.5)
          this.throwSpecial('rpm', time)
          this.body = { name: '', base: 0, flip: 0, roll: Math.max(2, Math.round(time * 6)), t: 0, duration: time }
        } else {
          this.throwSpecial('five', clamp(this.toLand - 0.14, 0.4, 0.95))
          this.startFlip({ name: '', base: 0, roll: 3, pitch: 1, yaw: 2 }, false, clamp(this.toLand - 0.14, 0.4, 0.95))
        }
      } else {
        this.startFlip(FLIPS[dir], false)
      }
    }
    if (this.flip) {
      const f = this.flip
      f.t += dt / f.duration
      // Quick off the toe, eased into the feet.
      const k = Math.min(1, f.t)
      const e = k * (1.55 - 0.55 * k * k)
      f.at.r = lerp(f.from.r, f.to.r, e)
      f.at.p = lerp(f.from.p, f.to.p, e)
      f.at.y = lerp(f.from.y, f.to.y, e)
      if (f.t >= 1) {
        this.endFlip()
      }
    }
    if (
      (i.grab || this.time - this.early.grab < k.trickBuffer) &&
      !this.grab &&
      !this.flip &&
      this.toLand > k.grabNeeds &&
      this.modeTime > k.grabFrom
    ) {
      this.stats.grabs++
      if (full && this.wants('grab') && this.toLand > k.specialNeeds) {
        if (dy < 0) {
          this.live = this.throwSpecial('hover', 1.5)
          this.grab = { name: '', pose: 'hover', t: 0 }
          this.v.z = Math.max(this.v.z, k.hoverKick)
        } else if (dy > 0) {
          this.live = this.throwSpecial('thread', clamp(this.toLand - 0.1, 0.5, 1.4))
          this.grab = { name: '', pose: 'dive', t: 0 }
          this.hang()
        } else {
          this.live = this.throwSpecial('home', clamp(this.toLand - 0.1, 0.5, 1.4))
          this.grab = { name: '', pose: 'superman', t: 0 }
        }
      } else {
        const kind = (this.grabsThisAir++ !== 0 ? ODD_GRABS : GRABS)[dir]
        this.grab = { name: kind.name, pose: kind.pose, t: 0 }
        this.live = this.add(kind.name, kind.base)
      }
    }
    if (this.grab) {
      this.grab.t += dt
      if (this.live) {
        this.live.base += 380 * dt
      }
      if (
        this.act
          ? this.act.t > this.act.duration - 0.05 || this.toLand < 0.1
          : (!i.grab && this.grab.t > k.grabLeast) || this.toLand < k.grabDrop
      ) {
        this.grab = null
        this.live = null
      }
    }
    // The hover board does not fall so much as reconsider.
    this.g = this.act?.id === 'hover' ? k.gravity * k.hoverGravity : k.gravity
    if (this.act?.id === 'hover' && !this.vert) {
      a.crossVectors(v, UP)
      if (a.lengthSq() > 1) {
        v.addScaledVector(a.normalize(), i.x * k.hoverSteer * dt)
      }
    }

    // A tap of W or S with nothing else sends the whole skater over.
    if (dy !== 0 && dy !== this.lastDy && this.ask.at !== this.time && k.bodyTap !== 0) {
      this.tip = { y: dy, at: this.time }
    }
    if (this.flip || this.grab || this.input.flip || this.input.grab) {
      this.tip.at = -9
    } else if (
      this.time - this.tip.at > k.bodyWait &&
      this.time - this.tip.at < 0.4 &&
      !this.body &&
      !this.act &&
      this.toLand > k.bodyNeeds
    ) {
      const kind = dx !== 0 ? (this.tip.y < 0 ? BODY.mc : BODY.rodeo) : this.tip.y < 0 ? BODY.back : BODY.front
      this.tip.at = -9
      this.body = { ...kind, t: 0, duration: clamp(this.toLand - k.bodySpare, k.bodyShort, k.bodyLong) }
      this.events.push({ type: 'flip' })
    }
    if (this.body) {
      this.body.t += dt / this.body.duration
      if (this.body.t >= 1) {
        this.endBody()
      }
    }

    if (i.grind && this.railCool === 0 && this.tryGrind(this.v.z < k.reachFallFrom ? k.reachFall : k.reachRise)) {
      return
    }

    // Flying over something with a name is a gap.
    for (const gap of this.park.gaps) {
      if (!gap.over || this.gapsThisAir.has(gap)) {
        continue
      }
      const { center, radius } = gap.over
      if (Math.hypot(this.p.x - center.x, this.p.y - center.y) < radius && this.p.z > center.z + 0.6) {
        this.gapsThisAir.add(gap)
      }
    }

    if (this.vert) {
      // Vert assist: keep a finger's width off the wall we will come back to, and do not wander off its end.
      const f = this.park.field
      const z = Math.min(this.p.z, this.lipZ - 1.6)
      const gap = f.xyz(this.p.x, this.p.y, z)
      f.normal(a.set(this.p.x, this.p.y, z), b, 1)
      b.z = 0
      if (b.lengthSq() > 0.01) {
        this.wall.lerp(b.normalize(), 1 - Math.exp(-dt * 6)).normalize()
      }
      const want = clamp((k.hugGap - gap) * k.hugPull, -k.hugMax, k.hugMax)
      const out = v.x * this.wall.x + v.y * this.wall.y
      const push = (want - out) * (1 - Math.exp(-dt * k.hugEase))
      v.x += this.wall.x * push
      v.y += this.wall.y * push
    } else if (!i.grab && !i.flip) {
      a.crossVectors(v, UP)
      if (a.lengthSq() > 1) {
        v.addScaledVector(a.normalize(), i.x * k.airSteer * dt)
      }
    }
  }

  protected override startFlip(
    kind: FlipKind,
    hand: boolean,
    duration = this.k.flipFits !== 0
      ? clamp(this.toLand - this.k.flipSpare, this.k.flipShort, this.k.flipLong)
      : this.k.flipLong,
  ) {
    const late = !hand && !this.act && this.modeTime > this.k.lateAfter && this.toLand < this.k.lateBefore
    this.flip = {
      ...kind,
      at: { r: 0, p: 0, y: 0 },
      from: { r: 0, p: 0, y: 0 },
      to: { r: kind.roll, p: kind.pitch, y: kind.yaw },
      t: 0,
      duration,
      count: 1,
      hand,
      late,
    }
    this.stats.flips++
    this.events.push({ type: 'flip' })
  }

  protected override moveAir(h: number) {
    const { v, p, park } = this
    v.z -= this.g * h
    p.addScaledVector(v, h)
    const d = park.field.at(p)
    if (d > 0) {
      return
    }
    const n = park.field.normal(p, c, park.field.cell)
    const into = -v.dot(n)
    p.addScaledVector(n, -d + 0.01)
    if (into <= 0) {
      return
    }
    if (n.z < -0.25) {
      v.addScaledVector(n, into * this.k.headBounce)
      return
    }
    this.touchdown(n, into)
  }

  protected override touchdown(n: Vector3, into: number) {
    const { v, k } = this
    const speed = v.length()
    const steep = n.z < k.wallSlope
    const landing = { x: v.x, y: v.y, z: v.z }
    if (steep && !this.vert && into > k.crashSpeed && into > speed * k.crashShare) {
      this.bail('Crashed the spindle')
      return
    }
    // Take the speed into the surface.
    v.addScaledVector(n, into)
    if (steep && !this.vert) {
      // Hitting a wall turns the hit into height, not a dead stop.
      a.copy(UP).addScaledVector(n, -n.z).normalize()
      v.addScaledVector(a, into * k.wallLift)
    } else {
      const kept = v.length()
      if (kept > 1) {
        v.setLength(Math.max(kept, Math.min(speed * k.keepSpeed, k.keepMost)))
      }
    }
    this.normal.copy(n)
    q.setFromUnitVectors(this.up, n)
    this.nose.applyQuaternion(q)
    this.up.copy(n)
    this.straighten()
    const now = v.length()
    const off = now > 14 ? Math.acos(clamp(Math.abs(this.nose.dot(v)) / now, 0, 1)) : 0
    if (this.flip && this.flip.t < k.flipDone && this.flip.name) {
      this.bail('Landed on the edge')
      return
    }
    if (this.body && this.body.t < k.bodyDone && this.body.name) {
      this.bail('Under-rotated')
      return
    }
    let sketchy =
      (this.flip?.name ?? '') !== '' ||
      (this.body?.name ?? '') !== '' ||
      (off > k.sketchAngle && now > k.slowForgives && !(steep && !this.vert))
    if (this.flip) {
      this.endFlip()
    }
    if (this.body) {
      this.endBody()
    }
    const airTime = this.modeTime
    this.grab = null
    this.live = null
    this.calm()
    if (off > k.bailAngle && now > k.slowForgives && !(steep && !this.vert)) {
      this.bail('Bad runout')
      return
    }
    if (steep && this.vert && Math.abs(v.z) < 1) {
      v.z -= 3
    }

    // Name what just happened.
    const half = Math.round(Math.abs(this.spin) / Math.PI) - (this.vert ? 1 : 0)
    if (half >= 1) {
      this.add(`${half * 180} ${half > 2 ? 'Spindle Spin' : half > 1 ? 'Full Rev' : 'Index'}`, half * 220)
    }
    const did = this.airTricks > 0
    const high = this.airTop - this.airFrom
    this.stats.maxAir = Math.max(this.stats.maxAir, high)
    if (this.vert) {
      this.stats.vertLanded++
      this.tally.air = Math.max(this.tally.air, high)
      if (high > 4) {
        this.add(`${this.park.mm(high)} mm Air`, high * 45)
      }
    } else if (this.airFrom - this.p.z > 14) {
      this.add('Rapid Plunge', 600)
    } else if (this.p.z - this.airFrom > 5 && n.z > 0.7) {
      this.add('Step-Up', 500)
    }
    for (const gap of this.gapsThisAir) {
      this.found(gap)
    }
    this.gapsThisAir.clear()
    if (n.z > 0.7 && airTime > 0.3 && this.floorFrom >= 0) {
      const to = this.park.floorAt(this.p)
      const gap =
        to >= 0 && to !== this.floorFrom
          ? this.park.gaps.find((g) => g.floors?.includes(to) && g.floors.includes(this.floorFrom))
          : undefined
      if (gap) {
        this.found(gap)
      }
    }
    // How was it?
    const perfect = !sketchy && did && airTime > k.cleanAir && off < k.cleanAngle && now > 14 && !(steep && !this.vert)
    sketchy &&= did
    if (perfect) {
      this.perfects++
      this.tally.perfects++
      this.events.push({ type: 'quality', good: true })
    } else if (sketchy) {
      this.sketch = k.sketchTime
      for (const t of this.tricks.slice(-this.airTricks)) {
        t.base *= k.sketchPay
      }
      this.events.push({ type: 'quality', good: false })
    }
    if (this.vert) {
      this.link = k.revertWindow + k.revertLink
    }
    if (steep && !this.vert && Math.hypot(landing.x, landing.y) > k.wallrideSpeed) {
      this.wallriding = true
      this.wallTime = 0
      this.stats.wallrides++
      this.live = this.add('Wallride', 250)
      this.events.push({ type: 'wall' })
    }
    this.stats.landed++
    this.events.push({ type: 'land', impact: clamp(into / 60, 0, 1), clean: off < 0.35 })
    if (this.tricks.length !== 0) {
      this.bankIn = Math.max(this.bankIn, k.comboWaitLanded)
    }
    this.vert = false
    this.setMode('ride')
    if (this.input.jump) {
      this.charge = 0
    }
  }

  protected override tryGrind(reach: number) {
    const { k, dx: x, dy: y } = this
    // Aim for the board, not the wheels.
    const hit = nearestRail(this.park, this.p, reach, this.v, this.lastRail, this.toys?.mill?.rail)
    if (!hit) {
      return false
    }
    railPoint(hit.rail, hit.d, a, b)
    // Room for the rider?
    if (this.park.field.xyz(a.x, a.y, a.z + 3) < 1) {
      return false
    }
    const along = this.v.dot(b)
    let s = along
    const side = Math.abs(this.nose.dot(b))
    if (Math.abs(s) < k.grindLeast) {
      // Coming straight at it: pick the way the player leans, or the way with more rail.
      c.crossVectors(this.v, UP)
      const lean = this.input.x !== 0 ? Math.sign(c.dot(b) * this.input.x) : 0
      const sign =
        lean !== 0
          ? lean
          : Math.abs(along) > 3
            ? Math.sign(along)
            : hit.rail.closed || hit.d < hit.rail.length / 2
              ? 1
              : -1
      s = sign * Math.max(k.grindLeast, Math.min(k.grindCross, this.v.length() * k.grindTurn))
    }
    // Caught upside down is a trick too.
    const dark = this.flip !== null && this.flip.roll !== 0 && this.flip.t > 0.25 && this.flip.t <= 0.6
    if (this.flip && this.flip.t > 0.6) {
      this.endFlip()
    }
    if (this.body && this.body.t > 0.6) {
      this.endBody()
    }
    this.flip = null
    this.grab = null
    const from = this.mode === 'air' ? this.railFrom : null
    // Is the rail still ahead of us, or did we cross it first?
    const outside = c.subVectors(a, this.p).setZ(0).dot(this.v) < 0
    this.calm()
    const half = Math.round(Math.abs(this.spin) / Math.PI) - (this.vert ? 1 : 0)
    if (this.mode === 'air' && half >= 1) {
      this.add(`${half * 180} ${half > 1 ? 'Full Rev' : 'Index'}`, half * 220)
    }
    if (this.mode === 'air') {
      for (const gap of this.gapsThisAir) {
        this.found(gap)
      }
    }
    this.gapsThisAir.clear()
    const hopped =
      from &&
      this.park.gaps.find((g) => g.rails?.includes(from.id) && g.rails.includes(hit.rail.id) && from !== hit.rail)
    if (hopped) {
      this.found(hopped)
    }
    this.rail = hit.rail
    this.railD = hit.d
    this.railS = s
    this.railRun = 0
    this.manual = this.latched = false
    this.wallriding = false
    this.vert = false
    this.charge = -1
    this.grindStyle = dark
      ? 11
      : side < Math.cos(k.acrossFrom)
        ? y > 0
          ? 8
          : y < 0
            ? 9
            : x !== 0
              ? 10
              : outside
                ? 7
                : 1
        : x !== 0 && y !== 0
          ? y > 0
            ? 6
            : 5
          : y > 0
            ? 2
            : y < 0
              ? 3
              : x !== 0
                ? 4
                : 0
    this.live = this.add(GRINDS[this.grindStyle]!.name, GRINDS[this.grindStyle]!.base)
    if (hit.rail === this.toys?.mill?.rail) {
      this.tally.mill++
      this.add('Riding the End Mill', 700)
    }
    this.balance = (this.random() - 0.5) * 2 * this.k.startLean
    this.balanceV = 0
    this.stats.grinds++
    this.setMode('grind')
    this.events.push({ type: 'grind', on: true })
    return true
  }

  /** Rolling up slowly with a hand down: stop on the lip and show off. */
  protected override tryLip() {
    const hit = nearestRail(this.park, this.p, this.k.stallReach, this.v, this.lastRail)
    if (!hit) {
      return false
    }
    railPoint(hit.rail, hit.d, a, b)
    if (a.z < this.p.z - 0.5 || a.z > this.p.z + 3 || this.park.field.xyz(a.x, a.y, a.z + 3) < 1) {
      return false
    }
    this.early.grab = -9
    this.wall.set(this.normal.x, this.normal.y, 0).normalize()
    this.rail = hit.rail
    this.railD = hit.d
    this.railS = 0
    this.manual = this.latched = this.wallriding = this.vert = false
    this.charge = -1
    const { dx: x, dy: y } = this
    const kind = LIPS[x < 0 ? 'l' : x > 0 ? 'r' : y > 0 ? 'u' : y < 0 ? 'd' : 'n']
    this.lip = { pose: kind.pose, name: kind.name, t: 0 }
    this.live = this.add(kind.name, kind.base)
    this.balance = (this.random() - 0.5) * 2 * this.k.startLean
    this.balanceV = 0
    this.setMode('grind')
    this.events.push({ type: 'lip', on: true })
    return true
  }

  protected override stepLip(dt: number) {
    const { input: i, lip, k } = this
    must(lip, 'lip').t += dt
    railPoint(must(this.rail, 'rail'), this.railD, a)
    this.v.set(0, 0, 0)
    this.p.lerp(a, 1 - Math.exp(-dt * 16))
    this.up.lerp(c.copy(UP).addScaledVector(this.wall, 0.12).normalize(), 1 - Math.exp(-dt * 10)).normalize()
    // Board across the coping for the axle and hand stalls, hanging over it for the rest.
    c.copy(this.wall).multiplyScalar(or(Math.sign(this.nose.dot(this.wall)), -1))
    if (must(lip, 'lip').pose === 'axle') {
      c.crossVectors(UP, this.wall)
    }
    this.nose.lerp(c, 1 - Math.exp(-dt * 10))
    this.straighten()
    this.tally.stall = Math.max(this.tally.stall, must(lip, 'lip').t)
    if (this.live) {
      this.live.base += 300 * dt
    }
    this.bankIn = this.k.comboWait
    if (this.wobble(dt, k.stallHard + must(lip, 'lip').t * k.stallHarder, i.x)) {
      this.bail('Fell off the coping')
      return
    }
    const popped = this.pressed('jump')
    if (!popped && (i.grab || must(lip, 'lip').t < k.stallLeast) && must(lip, 'lip').t < k.stallMost) {
      return
    }
    // Back in, the way we came.
    this.lastRail = this.rail
    this.railCool = 0.5
    this.rail = null
    this.live = null
    this.events.push({ type: 'lip', on: false })
    this.normal.copy(this.wall)
    this.v.copy(this.wall).multiplyScalar(k.stallDrop)
    this.v.z = popped ? k.stallPop : k.stallDrop
    this.p.addScaledVector(this.wall, 0.5).z += 0.3
    if (popped) {
      this.add('Lip Pop', 50, 0)
    }
    const held = this.input
    this.input = { ...held, manual: false, revert: false }
    this.launch(true)
    this.input = held
    this.stats.verts--
  }

  /** An upside-down pendulum with a shove now and then. True when it goes over. */
  protected override wobble(dt: number, gain: number, steer: number) {
    const { k } = this
    this.balanceV +=
      (this.balance * k.tipOver * gain +
        (Math.sin(this.time * 2.3) + Math.sin(this.time * 5.1 + 2)) * k.wind * gain +
        steer * k.counter) *
      dt
    this.balanceV *= 1 - dt * k.damp
    this.balance += this.balanceV * dt
    return Math.abs(this.balance) > 1
  }

  protected override stepGrind(dt: number) {
    if (this.lip) {
      this.stepLip(dt)
      return
    }
    const rail = must(this.rail, 'rail')
    const { input: i, k, dy } = this
    railPoint(rail, this.railD, a, b)
    this.railS -= b.z * k.gravity * k.grindGravity * dt
    const sign = or(Math.sign(this.railS), 1)
    this.railS =
      sign *
      clamp(
        Math.abs(this.railS) + (Math.abs(this.railS) < k.grindSettle ? k.grindGain : -k.grindDrag) * dt,
        k.grindMin,
        k.grindMax,
      )
    this.railD += this.railS * dt
    this.railRun += Math.abs(this.railS) * dt
    this.stats.grindMm += Math.abs(this.railS) * dt
    if (this.live) {
      this.live.base += 240 * dt
    }
    this.tally.grind = Math.max(this.tally.grind, this.railRun)
    if (this.hop < 0.05 && this.modeTime > 0.12 && (this.pressed('flip') || this.pressed('grab')) && !i.jump) {
      // Hop to another style without leaving the rail.
      const grab = this.pressed('grab')
      this.early.flip = this.early.grab = -9
      if (this.hot > 0) {
        this.grindStyle = 13
        this.live = this.throwSpecial('tooling', 1.8)
      } else {
        const tour = [1, 3, 8, 11, 2, 9, 5, 10, 6, 7, 4, 0]
        let next = grab
          ? 12
          : dy > 0
            ? ACROSS.has(this.grindStyle)
              ? 2
              : 8
            : dy < 0
              ? ACROSS.has(this.grindStyle)
                ? 3
                : 9
              : tour[(tour.indexOf(this.grindStyle) + 1) % tour.length]!
        if (next === this.grindStyle) {
          next = tour[(tour.indexOf(next) + 1) % tour.length]!
        }
        this.grindStyle = next
        this.live = this.add(GRINDS[next]!.name, GRINDS[next]!.base)
      }
      this.hop = 0.24
      this.balance *= k.switchCalm
      this.balanceV *= k.switchCalm * 0.67
      this.tally.switches++
      this.events.push({ type: 'switch' })
    }
    const ended = !rail.closed && (this.railD <= 0 || this.railD >= rail.length)
    railPoint(rail, this.railD, a, b)
    this.v.copy(b).multiplyScalar(this.railS)
    // Ease on to the rail instead of snapping.
    this.p.lerp(a, this.modeTime < k.railSnap ? 1 - Math.exp(-dt * k.railEase) : 1)
    this.normal.set(0, 0, 1)
    this.up.lerp(UP, 1 - Math.exp(-dt * 12)).normalize()
    // Nose along the rail, or across it for a slide.
    c.copy(b).multiplyScalar(or(Math.sign(this.nose.dot(b)), 1))
    if (ACROSS.has(this.grindStyle)) {
      c.crossVectors(UP, b)
      if (c.dot(this.nose) < 0) {
        c.negate()
      }
    } else if (this.grindStyle === 4 || this.grindStyle === 5) {
      c.applyAxisAngle(UP, 0.45)
    } else if (this.grindStyle === 6) {
      c.applyAxisAngle(UP, -0.35)
    }
    this.nose.lerp(c, 1 - Math.exp(-dt * 12))
    this.straighten()

    const speed = Math.abs(this.railS)
    const blocked = this.park.field.xyz(a.x + (this.v.x / speed) * 2.2, a.y + (this.v.y / speed) * 2.2, a.z + 2.6) < 0.7
    const tipped = this.wobble(dt, k.grindHard + this.modeTime * k.grindHarder, i.x)
    if (tipped) {
      this.leaveRail(4)
      this.bail('Chatter')
      return
    }
    if (this.pressed('jump')) {
      this.leaveRail(k.grindPop)
      this.events.push({ type: 'pop', power: 0.6 })
    } else if (ended || blocked) {
      this.leaveRail(blocked ? k.grindBlocked : k.grindEnd)
    }
  }

  protected override leaveRail(hop: number) {
    const rail = must(this.rail, 'rail')
    const { v, p, park } = this
    if (rail === this.toys?.mill?.rail) {
      v.add(this.toys.mill.velocity)
    }
    // Fall back into the park: toward the side with more air under it.
    a.crossVectors(b.copy(v).normalize(), UP)
    const room = (s: number) => {
      let depth = 0
      for (const r of [2, 4]) {
        for (let z = 1; z < 24; z += 2) {
          if (park.field.xyz(p.x + a.x * s * r, p.y + a.y * s * r, p.z + 1 - z) < 0) {
            break
          }
          depth++
        }
      }
      return depth
    }
    const right = room(1)
    const left = room(-1)
    let inward = right === left ? 0 : right > left ? 1 : -1
    if (park.enclosed && inward !== 0) {
      // Never off the outside of the part.
      const reach = 9 * inward
      if (!park.floor.some((f) => Math.hypot(f.x - p.x - a.x * reach, f.y - p.y - a.y * reach) < 26)) {
        inward = -inward
      }
    }
    const side = this.input.x !== 0 ? this.input.x * this.k.grindSide : inward * this.k.grindFall
    v.addScaledVector(a, side)
    v.z = Math.max(0, v.z) + hop
    p.z += 0.4
    p.addScaledVector(a, Math.sign(side) * 0.3)
    this.lastRail = rail
    this.railCool = this.k.railAgain
    this.rail = null
    this.live = null
    this.vert = false
    this.setMode('air')
    this.airFrom = p.z
    this.airTop = p.z
    this.lipZ = p.z
    this.spin = 0
    this.spinRate = 0
    this.predictIn = 0
    this.toLand = 0.6
    this.bankIn = this.k.comboWait
    this.calm()
    this.railFrom = rail
    this.grabsThisAir = 0
    this.airTricks = 0
    this.events.push({ type: 'grind', on: false })
  }

  override bail(why: string) {
    if (this.mode === 'bail') {
      return
    }
    if (this.rail) {
      this.events.push(this.lip ? { type: 'lip', on: false } : { type: 'grind', on: false })
    }
    this.stats.bails++
    this.tally.bails++
    this.perfects = 0
    this.calm()
    this.stats.whys[why] = (this.stats.whys[why] ?? 0) + 1
    this.bailWhy = why
    this.tricks = []
    this.live = null
    this.special = Math.max(0, this.special - 0.3)
    this.hot = 0
    this.rail = null
    this.flip = null
    this.grab = null
    this.manual = this.latched = false
    this.wallriding = false
    this.vert = false
    this.crouch = 0
    this.charge = -1
    this.bailTime = 0
    this.v.z += 12
    this.setMode('bail')
    this.events.push({ type: 'bail', why })
  }

  protected override stepBail(dt: number) {
    // A bouncing point: the ragdoll hangs on it, the camera follows it.
    const { v, p, park } = this
    this.bailTime += dt
    v.z -= this.k.gravity * dt
    const steps = Math.max(1, Math.ceil((v.length() * dt) / 0.6))
    for (let i = 0; i < steps; i++) {
      p.addScaledVector(v, dt / steps)
      const d = park.field.at(p) - 0.8
      if (d < 0) {
        park.field.normal(p, c, 1)
        p.addScaledVector(c, -d)
        const into = v.dot(c)
        if (into < 0) {
          v.addScaledVector(c, -into * 1.35)
          v.multiplyScalar(1 - Math.min(0.5, 6 * dt + 0.06))
        }
      }
    }
    const eager =
      this.bailTime > this.k.bailLeast && (this.pressed('jump') || this.pressed('grind') || this.pressed('flip'))
    if (this.bailTime > this.k.bailMost || eager) {
      this.getUp()
    }
  }

  protected override getUp() {
    // Back on the nearest bit of open floor, facing the most open way.
    let best = this.safe
    let near = this.safe.distanceTo(this.p) + 12
    for (const f of this.park.floor) {
      const d = f.distanceTo(this.p)
      if (d < near) {
        near = d
        best = f
      }
    }
    let run = -1
    for (let i = 0; i < 16; i++) {
      a.set(Math.cos(i * 0.3927), Math.sin(i * 0.3927), 0)
      let r = 0
      while (r < 60 && this.park.field.xyz(best.x + a.x * r, best.y + a.y * r, best.z + 4) > 2) {
        r += 2
      }
      const s = r + a.dot(this.nose) * 8
      if (s > run) {
        run = s
        b.copy(a)
      }
    }
    this.place(c.copy(best), b)
    this.events.push({ type: 'getup' })
  }
}
