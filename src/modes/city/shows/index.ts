import { spare } from '../../../core/spare'
import { isMesh } from '../../../core/surface'
import { type Vector3, Group, InstancedMesh, type Ray } from 'three'
import type { Picked, World } from '../world/world'
import { balloonfest } from './balloonfest'
import { bonfire } from './bonfire'
import { concert } from './concert'
import { drivein } from './drivein'
import { nightmarket } from './nightmarket'
import { festoon } from './festoon'
import { jellies } from './jellies'
import { whale } from './whale'
import { scenes } from './scenes'
import { chess } from './chess'
import { collets } from './collet'
import { desklamp } from './desklamp'
import { gears } from './gears'
import { indicator } from './indicator'
import { micrometer } from './micrometer'
import { minimill } from './minimill'
import { drones } from './drones'
import { skywriter } from './skywriter'
import { marathon } from './marathon'
import { parade } from './parade'
import { wedding } from './wedding'
import type { Event, Fixture, Here, Playing } from './here'
import { Settle } from './settle'

/*
 * What goes on in the city besides its everyday life. Every event and every fixture has a file of its own in this folder; to add one, write it into one of these
 * two lists. Events start by themselves every one or two minutes, when the hour and the weather suit them, never more than two at once.
 */
const EVENTS: Array<Event> = [
  marathon,
  parade,
  wedding,
  balloonfest,
  skywriter,
  whale,
  concert,
  nightmarket,
  bonfire,
  festoon,
  drones,
  drivein,
  jellies,
]
const FIXTURES: Array<Fixture> = [
  minimill,
  indicator,
  gears,
  collets,
  micrometer,
  chess,
  desklamp,
  // The small ones last: they find room anywhere.
  scenes,
]

const within = (h: number, [a, b]: [number, number]) => (a <= b ? h >= a && h <= b : h >= a || h <= b)

export class Shows {
  readonly group = new Group()
  private on: Array<{ e: Event; group: Group; p: Playing }> = []
  readonly standing: Array<{ f: Fixture; group: Group; p: Playing }> = []
  private coming: {
    e: Event
    group: Group
    go: ReturnType<Event['open']>
    asked: boolean
    stop: boolean
    /** Not wanted any more: it is taken down as soon as it is up, because only then does it know what to give back. */ drop?: boolean
  } | null = null
  /** What was asked for while something else was still being built. */
  private next: Event | null = null
  private wait = 25
  private readonly last = new Map<string, number>()
  private readonly settle: Settle
  /** Which of them are possible on this part. */
  able: Array<Event> = []
  /** The middle of the last one that began: for pictures. */
  seen: Vector3 | null = null
  onReady: (e: Event, see: Playing['see']) => void = () => {}
  /** One began by itself, nobody asked. */
  onBegin: (e: Event) => void = () => {}
  readonly here: Here
  private readonly world: World
  constructor(here: Here, world: World) {
    this.here = here
    this.world = world
    this.settle = new Settle(world.shades)
  }
  *raise(): Generator<Promise<unknown> | undefined, void, void> {
    const open = this.here.reserve()
    for (const f of FIXTURES) {
      const group = new Group()
      group.name = f.id
      const p = yield* f.raise(this.here, group)
      if (!p) {
        toss(group)
        continue
      }
      this.group.add(group)
      this.standing.push({ f, group, p })
      this.settle.add(group)
      yield
    }
    open()
    this.able = EVENTS.filter((e) => (e.can?.(this.here) ?? true) && this.fits(e))
  }
  private fits(e: Event) {
    const room = e.room ?? 0
    return room === 0 || this.here.clearings(room, 1, 0, true).length > 0
  }
  private stop(q: Shows['on'][number]) {
    q.p.end?.()
    toss(q.group)
    this.on = this.on.filter((o) => o !== q)
  }
  /** Asked for: it begins as soon as it is built. True if there is one. */
  ask(id: string) {
    const e = this.able.find((q) => q.id === id)
    if (!e) {
      return false
    }
    const now = this.on.find((q) => q.e.id === id)
    if (now) {
      this.onReady(e, now.p.see)
      return true
    }
    if (this.coming) {
      this.coming.asked = true
      this.coming.drop = this.coming.e !== e
      this.next = this.coming.drop ? e : null
      return true
    }
    this.call(e)
    return true
  }
  private call(e: Event) {
    // Somebody else has the place. Who is asked for comes first.
    for (const q of this.on) {
      if ((q.e.room ?? 0) !== 0 && !this.fits(e)) {
        this.stop(q)
      }
    }
    this.begin(e, true)
  }
  private begin(e: Event, asked: boolean) {
    const group = new Group()
    group.name = e.id
    this.group.add(group)
    this.coming = { e, group, go: e.open(this.here, group), asked, stop: false }
  }
  update(dt: number, time: number, eye: Vector3) {
    const { coming: c } = this
    if (c?.stop) {
      /* Its shaders are being made. */
    } else if (c) {
      const until = performance.now() + (c.asked ? spare(9, 3) : spare(2.5))
      let r = c.go.next()
      while (!r.done && !r.value && performance.now() < until) {
        r = c.go.next()
      }
      if (!r.done && r.value) {
        c.stop = true
        r.value.then(
          () => {
            c.stop = false
          },
          () => {
            c.stop = false
          },
        )
      }
      if (r.done) {
        this.coming = null
        if (c.drop) {
          r.value?.end?.()
          toss(c.group)
          const e = this.next
          this.next = null
          if (e) {
            this.call(e)
          }
        } else if (r.value) {
          this.seen = r.value.see?.target ?? null
          this.on.push({ e: c.e, group: c.group, p: r.value })
          this.last.set(c.e.id, time)
          if (c.asked) {
            this.onReady(c.e, r.value.see)
          } else {
            this.onBegin(c.e)
          }
        } else {
          toss(c.group)
        }
      }
    } else if (dt > 0 && (this.wait -= dt) < 0) {
      this.wait = 45 + Math.random() * 60
      const { part } = this.world.air
      const foul = part.rain + part.snow + part.dust + part.chips + Math.max(0, part.wind - 0.6) > 0.2
      const all = this.able.filter(
        (e) =>
          e.weight > 0 &&
          within(this.world.hour, e.hours) &&
          (!foul || e.wet) &&
          !this.on.some((q) => q.e === e) &&
          time - (this.last.get(e.id) ?? -999) > 240,
      )
      let k = Math.random() * all.reduce((n, e) => n + e.weight, 0)
      const e = this.on.length < 2 ? all.find((q) => (k -= q.weight) <= 0) : undefined
      if (e) {
        this.begin(e, false)
      }
    }
    this.on = this.on.filter((q) => {
      if (q.p.update(dt, time, eye)) {
        return true
      }
      q.p.end?.()
      toss(q.group)
      return false
    })
    for (const q of this.standing) {
      q.p.update(dt, time, eye)
    }
    this.settle.update(eye)
  }
  pick(ray: Ray, wall: number): Picked | null {
    for (const q of [...this.on, ...this.standing]) {
      const hit = q.p.pick?.(ray, wall)
      if (hit) {
        return hit
      }
    }
    return null
  }
  /** Everything over: a game begins. */
  clear() {
    if (this.coming) {
      this.coming.drop = true
    }
    this.next = null
    for (const q of this.on) {
      q.p.end?.()
      toss(q.group)
    }
    this.on = []
  }
  dispose() {
    this.clear()
    this.settle.dispose()
    for (const q of this.standing) {
      q.p.end?.()
    }
  }
}
/** The city's own material stays. */
const toss = (g: Group) => {
  g.removeFromParent()
  g.traverse((o) => {
    if (isMesh(o)) {
      o.geometry.dispose()
    }
    if (o instanceof InstancedMesh) {
      o.dispose()
    }
  })
}
