import { BufferAttribute, type BufferGeometry, DynamicDrawUsage } from 'three'
import type { P2 } from '../streets/grid'

/*
 * How much of each water is ice. It takes its time: a skin that grows from the banks, then all of it, and then it gets thick enough to stand on. When it is warm again the ice breaks
 * into floes, and those melt. Where it is never cold there is never any.
 */

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** Warmer than this at home, and no weather freezes it. */
const NEVER = 0.2
/** From here on it bears. */
export const BEARS = 0.8

export interface Icy {
  /** Its banks, when it is not a stream or a fall. */
  loops?: Array<Array<P2>>
  x: number
  y: number
  z: number
  /** How warm it is there on an ordinary day; as in weather.ts, 0 is mild and -1 the far north. */
  climate: number
  /** How far it is from the middle to the bank. */
  wide: number
  /** 0 open, 1 as thick as it gets; and how broken it is. */
  ice: number
  broken: number
  /** Whether it ever does. */
  freezes: boolean
  /** It freezes, or is about to: boats go in. */
  cold: boolean
  /** How long it has been cold enough. */
  since: number
  /** Whoever draws it is told. */
  told: number
  show: Array<(o: Icy) => void>
}

const within = (loops: Array<Array<P2>>, x: number, y: number) => {
  let wet = false
  for (const l of loops) {
    for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
      if (
        l[i]![1] > y !== l[j]![1] > y &&
        x < l[j]![0] + ((y - l[j]![1]) / (l[i]![1] - l[j]![1])) * (l[i]![0] - l[j]![0])
      ) {
        wet = !wet
      }
    }
  }
  return wet
}

export class Frost {
  readonly all: Array<Icy> = []
  /** For looking at ice in any weather: this much colder everywhere. */
  colder = 0
  /** Somewhere it got cold, somewhere it bears now, somewhere it no longer does. */
  turned?: (what: 'cold' | 'bears' | 'melts') => void
  private wait = 0
  /** How much ice there would be in the end if it stayed like this. */
  private want(o: Icy, temp: number) {
    return o.climate > NEVER ? 0 : smooth(-0.32, -0.72, o.climate + temp - this.colder)
  }
  add(o: Pick<Icy, 'x' | 'y' | 'z' | 'climate' | 'wide' | 'loops'>, ...show: Icy['show']) {
    const q: Icy = { ...o, ice: 0, broken: 0, told: -1, cold: false, since: 99, show, freezes: o.climate <= NEVER }
    this.all.push(q)
    this.settle(q, 0)
    return q
  }
  private settle(o: Icy, temp: number) {
    const want = this.want(o, temp)
    o.ice = want
    o.broken = 0
    o.cold = want > 0.25
    o.told = -1
    for (const f of o.show) {
      f(o)
    }
  }
  /** `temp`: how much warmer or colder than usual the weather makes it. */
  update(dt: number, temp: number) {
    if (dt === 0 || (this.wait += dt) < 0.12) {
      return
    }
    const by = this.wait
    this.wait = 0
    for (const o of this.all) {
      const want = this.want(o, temp)
      const cold = Math.min(2, Math.max(0.6, -(o.climate + temp - this.colder)))
      const melts = o.ice > want + 0.01
      // The water has to get cold first.
      o.since = want > 0.02 ? o.since + by : 0
      const had = o.cold
      o.cold = want > 0.25 || o.ice > 0.14
      if (!had && o.cold && o.wide > 1) {
        this.turned?.('cold')
      }
      // Small waters are quicker.
      const pace = by / (18 + Math.min(26, o.wide * 5))
      const bore = o.ice > BEARS
      if (melts || o.since > 9) {
        o.ice = melts ? Math.max(want, o.ice - pace * 0.8) : Math.min(want, o.ice + pace * cold * 0.8)
      }
      o.broken = melts && o.ice < 0.85 ? Math.min(1, o.broken + by / 9) : Math.max(0, o.broken - by / 16)
      if (bore !== o.ice > BEARS && o.wide > 1) {
        this.turned?.(bore ? 'melts' : 'bears')
      }
      const sum = o.ice * 7 + o.broken
      if (Math.abs(sum - o.told) > 0.004) {
        o.told = sum
        for (const f of o.show) {
          f(o)
        }
      }
    }
  }
  /** For pictures and tests: as if it had been like this for long. */
  skip(temp: number) {
    for (const o of this.all) {
      this.settle(o, temp)
    }
  }
  /** The water at a place, or the one nearest to it. */
  of(x: number, y: number, z: number) {
    let [best, d]: [Icy | undefined, number] = [undefined, 3]
    for (const o of this.all) {
      if (Math.abs(o.z - z) < 0.6) {
        if (o.loops && within(o.loops, x, y)) {
          return o
        }
        const q = Math.hypot(o.x - x, o.y - y) - o.wide
        if (q < d) {
          d = q
          best = o
        }
      }
    }
    return best
  }
}

/** Puts how frozen it is on some corners of a mesh: `aIce` is ice, how broken, how wide, and a number of its own. */
export const iced = (g: BufferGeometry) => {
  const n = g.getAttribute('position').count
  const a = new BufferAttribute(new Float32Array(n * 4), 4)
  a.setUsage(DynamicDrawUsage)
  g.setAttribute('aIce', a)
  return (own: ReadonlyArray<number>) => {
    const [from, to] = own.reduce(([a, b], k) => [Math.min(a, k), Math.max(b, k)], [n, 0])
    return (o: Icy) => {
      for (const k of own) {
        a.setXYZW(k, o.ice, o.broken, o.wide, (o.x * 7.1 + o.y * 3.3) % 50)
      }
      // Nobody has looked for a while: all of it, then.
      if (a.updateRanges.length > 60) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, n * 4)
      }
      if (to >= from) {
        a.addUpdateRange(from * 4, (to - from + 1) * 4)
      }
      a.needsUpdate = true
    }
  }
}

/** What the paper says about it. */
export const FROST = {
  cold: [
    'Harbor master calls everybody in. Boats park like it is a tool crib.',
    'Water found to be setting. Curing time: about a minute.',
    'Lakes getting stiff. Swimmers asked to finish the lap.',
  ],
  bears: [
    'Ice passes inspection: flat within one duck.',
    'Lakes now solid stock. Skates out.',
    'Swim meet moved to the top of the water.',
    'Ice declared load bearing. By the person who fell on it.',
  ],
  melts: [
    'Ice breaking up. Skaters told to break first.',
    'Lakes going back to coolant. Boats warming up.',
    'Rink out of tolerance. In Z, mostly.',
  ],
}
