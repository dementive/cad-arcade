// A player made of code. It drives the sim through the same `Input` a person gives, for `?auto`, the feel lab checks and the scripts.

import { Vector3 } from 'three'
import { type Input, noInput, type Sim } from './sim'
import { FLIP_TIME } from './tricks'
import { M } from './tune'

const a = new Vector3()
const b = new Vector3()

/** Plays the game: heads for letters and open floor, pops lips, throws tricks, balances. `?auto=1`, or `?auto=mash` for a toddler. */
export class Bot {
  private readonly target = new Vector3()
  private until = 0
  private plan = {
    spin: 0,
    flip: false,
    grab: false,
    dir: 0,
    grind: false,
    manual: false,
    body: false,
    stall: false,
    revert: false,
    extra: false,
  }
  private planned = ''
  private mash = noInput()
  private mashUntil = 0
  readonly sim: Sim
  readonly masher: boolean
  private readonly random: () => number
  constructor(sim: Sim, masher = false, random = Math.random) {
    this.sim = sim
    this.masher = masher
    this.random = random
  }

  input(): Input {
    const { sim, random } = this
    const i = noInput()
    if (this.masher) {
      if (sim.time > this.mashUntil) {
        this.mashUntil = sim.time + 0.08 + random() * 0.4
        this.mash = {
          ...noInput(),
          x: random() < 0.55 ? 0 : random() < 0.5 ? -1 : 1,
          y: random() < 0.6 ? 1 : random() < 0.8 ? 0 : -1,
          jump: random() < 0.4,
          flip: random() < 0.25,
          grab: random() < 0.2,
          grind: random() < 0.35,
          manual: random() < 0.1,
        }
      }
      return { ...this.mash }
    }
    if (sim.k.classic === 0) {
      return this.play(i)
    }
    // A new plan for each stretch of riding or flight.
    const phase = `${sim.mode}${sim.mode === 'air' ? sim.stats.landed + sim.stats.grinds : ''}`
    if (phase !== this.planned) {
      this.planned = phase
      const r = random()
      this.plan = {
        spin: random() < 0.5 ? 0 : random() < 0.5 ? -1 : 1,
        flip: r < 0.55,
        grab: r > 0.55 && r < 0.9,
        dir: (random() * 5) | 0,
        grind: random() < 0.5,
        manual: random() < 0.3,
        body: r >= 0.9,
        stall: random() < 0.25,
        revert: random() < 0.5,
        extra: random() < 0.5,
      }
    }
    if (sim.mode === 'ride') {
      if (sim.time > this.until || this.target.distanceTo(sim.p) < 8) {
        this.until = sim.time + 5
        const missing = sim.park.letters.filter((_, n) => !sim.letters[n])
        if (missing.length !== 0 && random() < 0.6) {
          this.target.copy(missing[(random() * missing.length) | 0]!.position)
        } else {
          this.target.copy(sim.park.floor[(random() * sim.park.floor.length) | 0]!)
        }
      }
      i.y = sim.manual ? 0 : 1
      const flat = sim.normal.z > 0.75
      if (flat) {
        a.subVectors(this.target, sim.p).setZ(0).normalize()
        b.copy(sim.v).setZ(0).normalize()
        const turn = b.x * a.y - b.y * a.x
        if (b.dot(a) < 0.96) {
          i.x = turn > 0 ? -1 : 1
        }
      }
      // Load up on the way to the lip; the pop happens there by itself.
      i.jump = (sim.normal.z < 0.8 && sim.v.z > 4) || (flat && sim.time % 4 > 3.6)
      i.manual = this.plan.manual && sim.manualTime < 2.6
      if (sim.manual) {
        i.y = sim.balance > 0.04 ? 1 : sim.balance < -0.04 ? -1 : 0
      }
      i.grind = this.plan.grind && !flat
      if (this.plan.stall && !flat && sim.v.z > 0 && sim.v.z < 40) {
        i.grab = true
        i.jump = false
      }
      if (this.plan.revert && sim.modeTime > 0.03 && sim.modeTime < 1 && !flat && sim.v.z < -5) {
        i.manual = true
      }
      if (sim.manual && this.plan.extra) {
        i.flip = sim.manualTime % 0.9 > 0.8
      }
    } else if (sim.mode === 'air') {
      const left = sim.toLand
      if (left > 0.32) {
        i.x = this.plan.spin
      }
      if (this.plan.flip && left > 0.45) {
        i.flip = (sim.time * 6) % 1 > 0.5
        if (this.plan.dir < 2) {
          i.y = this.plan.dir * 2 - 1
        }
      }
      if (this.plan.grab && left > 0.2) {
        i.grab = true
        if (this.plan.dir < 2) {
          i.y = this.plan.dir * 2 - 1
        }
      }
      if (this.plan.body && left > 0.55) {
        i.y = sim.modeTime > 0.1 && sim.modeTime < 0.3 ? (this.plan.dir % 2) * 2 - 1 : 0
        if (this.plan.dir > 2) {
          i.x = 1
        }
      }
      i.grind = this.plan.grind && sim.v.z < 4
      i.manual = this.plan.manual && left < 0.2 && !sim.vert
    } else if (sim.mode === 'grind') {
      i.x = sim.balance > 0.04 ? -1 : sim.balance < -0.04 ? 1 : 0
      if (sim.lip) {
        i.grab = sim.lip.t < 0.8 + this.plan.dir * 0.3
      } else if (this.plan.extra) {
        i.flip = sim.modeTime % 0.8 > 0.7
      }
      i.jump = sim.modeTime > 1.6 + this.plan.dir * 0.5
    }
    return i
  }

  /** Somebody who knows the game: lets go at the lip, finishes what they start, and lands straight. */
  private play(i: Input): Input {
    const { sim, random } = this
    const phase = `${sim.mode}${sim.stats.landed}.${sim.stats.grinds}.${sim.stats.bails}`
    if (phase !== this.planned) {
      this.planned = phase
      const r = random()
      this.plan = {
        spin: random() < 0.45 ? 0 : random() < 0.5 ? -1 : 1,
        flip: r < 0.6,
        grab: r > 0.6,
        dir: (random() * 5) | 0,
        grind: random() < 0.75,
        manual: random() < 0.3,
        body: false,
        stall: random() < 0.2,
        revert: random() < 0.6,
        extra: random() < 0.4,
      }
      this.turns = 0
      this.lift = 0.6 + random() * 2.5
    }
    const { plan, side } = this
    const dirs = [
      [0, 0],
      [-1, 0],
      [1, 0],
      [0, 1],
      [0, -1],
    ]
    if (sim.mode === 'ride') {
      if (sim.time > this.until || this.target.distanceTo(sim.p) < 8) {
        this.until = sim.time + 6
        const missing = sim.park.letters.filter((_, n) => !sim.letters[n])
        if (missing.length !== 0 && random() < 0.5) {
          this.target.copy(missing[(random() * missing.length) | 0]!.position)
        } else {
          this.target.copy(sim.park.floor[(random() * sim.park.floor.length) | 0]!)
        }
      }
      const flat = sim.normal.z > 0.75
      if (sim.wallriding) {
        i.jump = sim.modeTime < 0.5
      } else if (flat) {
        a.subVectors(this.target, sim.p).setZ(0).normalize()
        b.copy(sim.v).setZ(0).normalize()
        const turn = b.x * a.y - b.y * a.x
        if (b.dot(a) < 0.96) {
          i.x = turn > 0 ? -1 : 1
        }
        // An ollie now and then, and crouched for speed in between.
        i.jump = sim.modeTime % (this.lift + 0.5) > this.lift
      } else {
        i.jump = sim.v.z > 0
      }
      if (sim.link > 0 && plan.revert && sim.modeTime > 0.02) {
        i.revert = sim.modeTime < 0.1
      }
      i.manual = (plan.manual || (sim.link > 0 && plan.revert)) && sim.manualTime < 2.4 && sim.modeTime > 0.12
      if (sim.manual) {
        i.y = side(0.5)
      }
      i.grind = plan.stall && !flat && sim.v.z > 0
      if (sim.manual && plan.extra) {
        i.flip = sim.manualTime % 1.1 > 1.03
      }
    } else if (sim.mode === 'air') {
      const left = sim.toLand
      // Straight back down, or on to a rail: hands free for that.
      const [x = 0, y = 0] = dirs[plan.dir]!
      const near = plan.grind && !sim.vert && sim.v.z < 2 * M
      if (plan.flip && !near && !sim.flip && left > FLIP_TIME.n + 0.22 && sim.modeTime > 0.04) {
        i.x = x
        i.y = y
        i.flip = (sim.time * 8) % 1 > 0.5
      } else if (plan.grab && !near && (sim.grab ? left > 0.16 : left > 0.75)) {
        i.y = y
        i.grab = true
      } else if (plan.spin !== 0 && !sim.flip && !sim.grab) {
        // Half turns only, and only those that fit.
        if (this.turns === 0) {
          this.turns = Math.floor(((left - 0.1) * sim.k.spinFlat) / Math.PI)
        }
        if (this.turns > 0 && Math.abs(sim.spin) < this.turns * Math.PI - Math.abs(sim.spinRate) / 240) {
          i.spin = plan.spin
        }
      }
      i.grind = near
    } else if (sim.mode === 'grind') {
      i.x = side(0.5)
      if (sim.lip) {
        i.grind = sim.lip.t < 0.5 + plan.dir * 0.2
      } else if (plan.extra) {
        i.flip = sim.modeTime % 1 > 0.94
      }
      const t = sim.modeTime - 0.7 - plan.dir * 0.35
      i.jump = !sim.lip && t > 0 && t < 0.3
      if (sim.lip && i.jump) {
        i.x = 0
      }
    } else {
      i.jump = sim.time % 0.5 > 0.4
    }
    return i
  }
  private turns = 0
  private lift = 1
  private felt = 0
  /** Leaning against the lean, a little ahead of it. */
  private readonly side = (ahead: number) => {
    const { sim } = this
    const rate = (sim.balance - this.felt) * 240
    this.felt = sim.balance
    const lean = sim.balance + (Math.abs(rate) < 5 ? rate : 0) * ahead
    const to = sim.mode === 'grind' ? -1 : 1
    return Math.abs(lean) > 0.12 && sim.modeTime + sim.manualTime > 0.15 ? Math.sign(lean) * to : 0
  }
}
