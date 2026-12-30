// The things in the park that move: coolant jets, piles of chips, the bearing ball and the end mill on its gantry, stepped with the sim.

import { must } from '../../core/must'
import { MathUtils, Quaternion, Vector3 } from 'three'
import type { Park, Rail } from './park'
import { UP } from './park'
import type { Sim } from './sim'

const a = new Vector3()
const n = new Vector3()
const q = new Quaternion()

const JET = { every: 5.6, on: 1.5 }

/** The things in the park that will not sit still. */
export class Toys {
  time = 0
  private wet = 0
  readonly ball = {
    p: new Vector3(),
    v: new Vector3(),
    r: 4.2,
    q: new Quaternion(),
    cool: 0,
    lost: 0,
    from: new Vector3(),
  }
  readonly jets: Array<{ p: Vector3; phase: number; power: number }>
  readonly piles: Array<{ p: Vector3; gone: number }>
  /** An end mill on a gantry, feeding up and down the park. Its body is a rail. */
  readonly mill: {
    a: Vector3
    b: Vector3
    s: number
    way: number
    stop: number
    velocity: Vector3
    rail: Rail
  } | null = null
  readonly park: Park
  constructor(park: Park) {
    this.park = park
    const { spots } = park
    this.jets = spots.jets.map((p, i) => ({ p, phase: i * 1.5, power: 0 }))
    this.piles = spots.chips.map((p) => ({ p, gone: 0 }))
    // A small pocket gets a small ball.
    this.ball.r = Math.min(
      4.2,
      Math.max(2, Math.sqrt(Math.max(...park.floors.map((f) => f.cells.length))) * park.field.cell * 0.055),
    )
    this.reset()
    if (spots.mill) {
      const { a: from, b: to } = spots.mill
      const points = [new Vector3(), new Vector3()]
      this.mill = {
        a: from,
        b: to,
        s: 0.3,
        way: 1,
        stop: 0,
        velocity: new Vector3(),
        rail: { id: -1, points, at: [0, 24], length: 24, closed: false, z: from.z, name: 'the Travelling End Mill' },
      }
      this.feed(0)
    }
  }
  reset() {
    this.time = this.wet = 0
    for (const j of this.jets) {
      j.power = 0
    }
    if (this.mill) {
      Object.assign(this.mill, { s: 0.3, way: 1, stop: 0 })
    }
    Object.assign(this.ball, { cool: 0, lost: 0 })
    this.ball.from.set(0, 0, 0)
    this.lostBall()
    for (const p of this.piles) {
      p.gone = 0
    }
  }
  /** Back to where the ball started. */
  private lostBall() {
    this.ball.p.copy(this.park.spots.ball).z += this.ball.r + 6
    this.ball.v.set(13, 9, 0)
  }

  private feed(dt: number) {
    const m = must(this.mill, 'mill')
    const span = m.a.distanceTo(m.b)
    const travel = Math.max(1, span - 24)
    if (m.stop > 0) {
      m.stop -= dt
    } else {
      m.s += (m.way * 15 * dt) / travel
      if (m.s > 1 || m.s < 0) {
        m.s = MathUtils.clamp(m.s, 0, 1)
        m.way = -m.way
        m.stop = 0.9
      }
    }
    a.subVectors(m.b, m.a).divideScalar(span)
    m.velocity.copy(a).multiplyScalar(m.stop > 0 ? 0 : m.way * 15)
    m.rail.points[0]!.copy(m.a).addScaledVector(a, m.s * travel)
    m.rail.points[1]!.copy(m.rail.points[0]!).addScaledVector(a, 24)
  }

  step(dt: number, sim: Sim) {
    this.time += dt
    if (this.mill) {
      this.feed(dt)
    }
    const b0 = this.ball
    const live = sim.mode === 'ride' || sim.mode === 'air'

    this.wet = Math.max(0, this.wet - dt)
    // Coolant: a cough of bubbles, then a column that throws you.
    for (const j of this.jets) {
      const t = (this.time + j.phase) % JET.every
      const on = t > JET.every - JET.on
      j.power = MathUtils.lerp(j.power, on ? 1 : 0, 1 - Math.exp(-dt * 9))
      if (!on || j.power < 0.5 || !live || this.wet > 0) {
        continue
      }
      const up = sim.p.z - j.p.z
      if (up > -1 && up < 5 && Math.hypot(sim.p.x - j.p.x, sim.p.y - j.p.y) < 2.2) {
        this.wet = 3.5
        sim.blast()
      }
    }

    // The end mill has right of way.
    if (this.mill && sim.mode === 'ride' && b0.cool === 0) {
      const { points } = this.mill.rail
      a.subVectors(points[1]!, points[0]!).normalize()
      const along = n.subVectors(sim.p, points[0]!).dot(a)
      if (along > -1 && along < 25 && sim.p.z < points[0]!.z - 1) {
        n.addScaledVector(a, -along).setZ(0)
        if (n.length() < 3) {
          b0.cool = 0.6
          sim.shove(n.normalize().addScaledVector(a, this.mill.way * 0.4))
        }
      }
    }

    // Swarf
    for (const pile of this.piles) {
      if (pile.gone > 0) {
        pile.gone -= dt
      } else if (sim.mode !== 'bail' && pile.p.distanceTo(sim.p) < 3.1) {
        pile.gone = 25
        sim.chips(pile.p)
      }
    }

    // The bearing ball rolls about with more enthusiasm than sense.
    const b = this.ball
    const f = this.park.field
    b.cool = Math.max(0, b.cool - dt)
    b.v.z -= sim.k.gravity * dt
    const steps = Math.max(1, Math.ceil((b.v.length() * dt) / 0.6))
    for (let i = 0; i < steps; i++) {
      b.p.addScaledVector(b.v, dt / steps)
      const d = f.at(b.p) - b.r
      if (d >= 0) {
        continue
      }
      f.normal(b.p, n, 1.2)
      b.p.addScaledVector(n, -d)
      const into = b.v.dot(n)
      if (into < 0) {
        b.v.addScaledVector(n, -into * (into < -14 ? 1.55 : 1))
      }
    }
    const flat = Math.hypot(b.v.x, b.v.y)
    if (flat > 0.1) {
      const want = flat + MathUtils.clamp(17 - flat, -30 * dt, 12 * dt)
      b.v.x *= want / flat
      b.v.y *= want / flat
      a.set(-b.v.y, b.v.x, 0).normalize()
      b.q.premultiply(q.setFromAxisAngle(a, (flat * dt) / b.r))
    }
    b.lost += dt
    if (b.lost > 2.4) {
      if (b.p.distanceTo(b.from) < 5) {
        b.v
          .set(sim.random() - 0.5, sim.random() - 0.5, 0)
          .setLength(26)
          .setZ(20)
      }
      b.from.copy(b.p)
      b.lost = 0
    }
    if (!f.contains(b.p, 4) || b.p.z < this.park.groundZ - 6 || !Number.isFinite(b.p.x)) {
      this.lostBall()
    }
    if (b.cool > 0 || !live) {
      return
    }
    a.copy(sim.p).addScaledVector(sim.up, 1.6).sub(b.p)
    const gap = a.length()
    if (gap > b.r + 1.5) {
      return
    }
    a.divideScalar(gap !== 0 ? gap : 1)
    b.cool = 0.5
    if (a.dot(UP) > 0.6 && sim.v.z < 0) {
      sim.bounce()
    } else {
      a.z = 0
      a.normalize()
      b.v.addScaledVector(a, -26).setZ(8)
      sim.shove(a)
    }
  }
}
