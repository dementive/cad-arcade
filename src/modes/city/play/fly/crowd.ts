import { Vector3 } from 'three'
import type { World } from '../../world/world'
import type { Fx } from './fx'
import type { Tones } from './tones'

/* The city looks up: hats fly, people shout, leaves come off the trees, airliners keep their distance, and the paper writes about it. */
const HATS = ['#e4572e', '#2e86ab', '#f6ae2d', '#7a9e3c', '#8e5aa8', '#f3efe4']
const p_ = new Vector3()
export class Crowd {
  private next = 0
  private quiet = 0
  private away = 0
  private leaves = 0
  private readonly done = new Map<number, number>()
  private time = 0
  /** Everybody who ever threw a hat. */
  hats = 0
  readonly world: World
  readonly fx: Fx
  readonly tones: Tones
  readonly loud: boolean
  constructor(world: World, fx: Fx, tones: Tones, loud: boolean) {
    this.world = world
    this.fx = fx
    this.tones = tones
    this.loud = loud
  }
  update(dt: number, p: Vector3, v: number, close: number) {
    this.time += dt
    this.quiet -= dt
    if ((this.next -= dt) < 0) {
      this.next = 0.25
      const reach = this.loud ? 9 : 5.5
      let n = 0
      for (const w of this.world.sim.feet.list) {
        const d = Math.abs(w.x - p.x) + Math.abs(w.y - p.y)
        if (d > reach || Math.abs(w.z - p.z) > reach) {
          continue
        }
        const last = this.done.get(w.id)
        if (last !== undefined && last !== 0 && this.time - last < 14) {
          continue
        }
        this.done.set(w.id, this.time)
        if (w.stand) {
          w.stand.h = Math.atan2(p.y - w.y, p.x - w.x)
        }
        if (Math.random() > 0.55) {
          continue
        }
        n++
        this.hats++
        this.fx.leaf(
          p_.set(w.x, w.y, w.z + 0.42),
          { x: (Math.random() - 0.5) * 0.8, y: (Math.random() - 0.5) * 0.8, z: 3 + Math.random() * 1.6 },
          HATS[Math.floor(Math.random() * HATS.length)]!,
          0.15,
          1.5,
          5.4,
        )
        if (n > 7) {
          break
        }
      }
      if (n > 1 && this.quiet < 0) {
        this.quiet = 2.4
        this.tones.cheer(Math.min(1, 0.3 + n * 0.12))
      }
    }
    if ((this.away -= dt) < 0) {
      this.away = 1.4
      this.world.traffic.alarm(p.x, p.y, p.z)
    }
    // Low over trees and gardens: leaves in the wake.
    if (close < 1.6 && (this.leaves -= dt * v) < 0) {
      this.leaves = this.loud ? 1.2 : 3
      this.fx.leaf(
        p_.copy(p).add({ x: (Math.random() - 0.5) * 1.6, y: (Math.random() - 0.5) * 1.6, z: -0.5 }),
        { x: (Math.random() - 0.5) * 2, y: (Math.random() - 0.5) * 2, z: 1 + Math.random() },
        ['#7fa64a', '#c9b458', '#e8e2d2'][Math.floor(Math.random() * 3)]!,
        0.12,
        2.2,
        1,
      )
    }
  }
}
