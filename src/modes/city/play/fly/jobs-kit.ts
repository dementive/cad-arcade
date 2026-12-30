/** What every pirate job needs: the big ships, waiting, rings, picking friends and foes, and finding room in the sky. */

import * as H from './hangar'
import type { Pirates } from './pirates'
import type { Friend } from './pirates-kept'
import type { Wing } from './wing'
import { Vector3 } from 'three'

/** Built once, then kept. */
const once = <T>(f: () => T) => {
  let v: T | undefined
  return () => (v ??= f())
}
export const freight = once(() => H.freighter())
export const thief = once(() => H.warship(1, 21, '#4a3b52', '#c4362c'))
export const rework = once(() => H.warship(1, 25, '#5b3a34', '#e0a33a'))
export const flagship = once(() => H.warship(3, 34, '#3b2f3f', '#c4362c'))
export const YARD = [freight, thief, rework, flagship]
export type Script = Generator<void, boolean>
export const Z = new Vector3(0, 0, 1)
export const DOWN = new Vector3(0, 0, -1)

export function* wait(p: Pirates, seconds: number): Generator<void, void> {
  for (let t = seconds; t > 0; t -= p.dt) {
    yield
  }
}
/** Until something is so. False: time ran out. */
export function* until(p: Pirates, test: () => boolean, seconds = Infinity): Generator<void, boolean> {
  for (let t = seconds; t > 0; t -= p.dt) {
    if (test()) {
      return true
    }
    yield
  }
  return false
}
/** Through all the rings that are up. */
export function* rings(p: Pirates, title: string, each?: (n: number) => void): Generator<void, boolean> {
  while (p.next < p.hoops.length) {
    p.aim = { p: p.hoops[p.next]!.p, text: '', kind: 'fly' }
    p.title = `${title} ${p.next} of ${p.hoops.length}`
    if (p.down <= 0 && p.ringed()) {
      each?.(p.next)
    }
    if (p.clock !== null && p.clock <= 0) {
      p.why = 'Out of time'
      return false
    }
    yield
  }
  p.hoops = []
  p.aim = null
  return true
}
export const alive = (list: Array<Wing>) => list.filter((w) => w.alive)
/** Until all of them are down. */
export function* clear(
  p: Pirates,
  foes: Array<Wing>,
  title: (left: number) => string,
  lose?: () => string | null,
): Generator<void, boolean> {
  for (;;) {
    const left = alive(foes)
    if (left.length === 0) {
      p.aim = null
      return true
    }
    left.sort((a, b) => p.handy(a.p) - p.handy(b.p))
    p.aim = { p: left[0]!.p, text: '', kind: 'shoot' }
    p.title = title(left.length)
    const why = lose?.()
    if (why) {
      p.why = why
      return false
    }
    yield
  }
}
export const part = (p: Pirates) => p.air.world.part
/** Open sky over the part: `a` round it, `out` 0 to 1 how far from the middle, `up` over the top. */
export const sky = (p: Pirates, a: number, out: number, up: number, room = 3) => {
  const { center: c, size: s, max } = part(p)
  return p.air.chart.freeAt(
    new Vector3(c.x + Math.cos(a) * s.x * 0.5 * out, c.y + Math.sin(a) * s.y * 0.5 * out, max.z + up),
    room,
    new Vector3(),
  )
}
export const friendOf = (
  at: { p: Vector3; vel?: Vector3 | undefined },
  r: number,
  hp: number,
): Friend & { hp: number; max: number } => ({
  p: at.p,
  vel: at.vel,
  r,
  alive: true,
  hp,
  max: hp,
  hurt(n) {
    this.hp -= n
    if (this.hp <= 0) {
      this.alive = false
    }
  },
})
export const share = (f: { hp: number; max: number }) => `${Math.max(0, Math.round((f.hp / f.max) * 100))}%`
