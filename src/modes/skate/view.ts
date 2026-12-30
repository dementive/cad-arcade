// Smoothed copies of the sim's moving values, so a frame between two physics steps can be drawn.

import { fromKeys } from '../../core/must'
import { Vector3 } from 'three'
import type { Sim } from './sim'

/** What changes smoothly from step to step. */
const VECTORS = ['p', 'v', 'up', 'nose', 'normal'] as const

/**
 * The sim as it looks between two steps. It is the sim itself with a few things laid over it, so everything that draws
 * takes it in place of the sim and the sim never notices: drawing cannot change the ride.
 */
export class View {
  readonly sim: Sim
  private readonly was = fromKeys(VECTORS, () => new Vector3())
  private balance = 0
  private flip: Sim['flip'] = null
  private readonly turns = { r: 0, p: 0, y: 0 }
  private body: Sim['body'] = null
  private bodyT = 0

  private readonly real: Sim
  constructor(real: Sim) {
    this.real = real
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Object.create only says any: this is the sim itself
    this.sim = Object.create(real) as Sim
    for (const k of VECTORS) {
      Object.defineProperty(this.sim, k, { value: real[k].clone() })
    }
    for (const k of ['balance', 'flip', 'body']) {
      Object.defineProperty(this.sim, k, { value: null, writable: true })
    }
    this.keep()
    this.blend(1)
  }
  /** Before each step. */
  keep() {
    const { real } = this
    for (const k of VECTORS) {
      this.was[k].copy(real[k])
    }
    this.balance = real.balance
    this.flip = real.flip
    if (real.flip) {
      Object.assign(this.turns, real.flip.at)
    }
    this.body = real.body
    this.bodyT = real.body?.t ?? 0
  }
  /** `alpha` of the way from the step before last to the last one. */
  blend(alpha: number) {
    const { real, sim, was } = this
    // Put somewhere else: no gliding there.
    const cut = was.p.distanceToSquared(real.p) > 2.5
    for (const k of VECTORS) {
      if (cut || was[k].dot(real[k]) < 0) {
        sim[k].copy(real[k])
      } else {
        sim[k].lerpVectors(was[k], real[k], alpha)
      }
    }
    for (const k of ['up', 'nose', 'normal'] as const) {
      sim[k].normalize()
    }
    sim.balance = this.balance + (real.balance - this.balance) * alpha
    const mix = (a: number, b: number) => a + (b - a) * alpha
    const { flip, body } = real
    sim.flip =
      flip && flip === this.flip
        ? {
            ...flip,
            at: { r: mix(this.turns.r, flip.at.r), p: mix(this.turns.p, flip.at.p), y: mix(this.turns.y, flip.at.y) },
          }
        : flip
    sim.body = body && body === this.body ? { ...body, t: mix(this.bodyT, body.t) } : body
  }
}
