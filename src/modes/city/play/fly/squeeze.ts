import { Vector3 } from 'three'
import type { Solid } from '../solid'
import type { Body } from './wings'

/* Slipping through: wherever there is something on both sides of you, anywhere in the city, it counts. How wide it was is what it pays. */
const d_ = new Vector3()
const u_ = new Vector3()
const r_ = new Vector3()
export interface Slip {
  w: number
  secs: number
  at: Vector3
}
export class Squeeze {
  /** Width of what one is in now, or 0. */
  now = 0
  private best = 99
  private secs = 0
  private gone = 0
  private clock = 0
  private readonly at = new Vector3()
  private readonly had: Array<Vector3> = []
  readonly solid: Solid
  readonly wide: number
  constructor(solid: Solid, wide: number) {
    this.solid = solid
    this.wide = wide
  }
  reset() {
    this.now = this.secs = this.gone = 0
    this.best = 99
    this.had.length = 0
  }
  update(dt: number, b: Body): Slip | null {
    this.clock -= dt
    if (this.clock > 0) {
      return null
    }
    const step = 0.055 - this.clock
    this.clock = 0.055
    const reach = this.wide * 0.75
    // Across the way it goes; not along the lean of the wings.
    r_.crossVectors(b.fwd, u_.set(0, 0, 1)).normalize()
    u_.crossVectors(r_, b.fwd).normalize()
    let w = 99
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI
      d_.set(0, 0, 0).addScaledVector(r_, Math.cos(a)).addScaledVector(u_, Math.sin(a))
      const h = this.solid.ray(b.p, d_, reach, 0.2)
      if (!h || (h.nz > 0.9 && i === 0)) {
        continue
      }
      const one = h.d
      const g = this.solid.ray(b.p, d_.negate(), reach, 0.2)
      if (g) {
        w = Math.min(w, one + g.d)
      }
    }
    if (w < this.wide) {
      this.now = w
      this.secs += step
      this.gone = 0
      if (w < this.best) {
        this.best = w
        this.at.copy(b.p)
      }
      return null
    }
    this.now = 0
    if (this.secs === 0) {
      return null
    }
    this.gone += step
    if (this.gone < 0.16) {
      return null
    }
    const slip = { w: this.best, secs: this.secs, at: this.at.clone() }
    this.secs = 0
    this.best = 99
    if (slip.secs < 0.1 || this.had.some((p) => p.distanceTo(slip.at) < 6)) {
      return null
    }
    this.had.push(slip.at)
    return slip
  }
}
/** What a machinist calls it. */
export const fit = (share: number): [string, number] =>
  share < 0.3
    ? ['Press fit', 5]
    : share < 0.44
      ? ['Transition fit', 4]
      : share < 0.6
        ? ['Slip fit', 3]
        : share < 0.78
          ? ['Running fit', 2]
          : ['Loose fit', 1]
