import { must } from '../../../../core/must'
import type { Drive } from './drive'
import type { Rig } from './rig'
import type { Kind } from './rides'

/* Work orders for a driver: one at a time, never the same twice in a row, each of them possible with what you sit in. */

interface Watch {
  d: Drive
  r: Rig
  dt: number
  /** What has been scored since the last picture. */ tricks: Array<string>
  /** Something was hit. */ hit: boolean
  nut: boolean
  /** Kept between pictures, and forgotten with the next order. */ m: Record<string, number>
}
interface Dare {
  id: string
  only?: Array<Kind>
  not?: Array<Kind>
  text: string
  need: number
  unit?: string
  pts: number
  at: (w: Watch) => number
  done: Array<string>
}

const HEAVY: Array<Kind> = ['bus', 'lorry']
const OFF: Array<Kind> = ['train', 'heli', 'boat']
/** On tracks, at walking pace. */
const SLOW: Array<Kind> = ['digger']
/** The longest stretch of something so far, starting again when it stops. */
const run = (w: Watch, on: boolean) => {
  w.m.now = on ? (w.m.now ?? 0) + w.dt : 0
  return (w.m.best = Math.max(w.m.best ?? 0, w.m.now))
}
const count = (w: Watch, n: number) => (w.m.n = (w.m.n ?? 0) + n)
const DARES: Array<Dare> = [
  {
    id: 'dig',
    only: SLOW,
    text: 'Dig 4 holes',
    need: 4,
    pts: 300,
    at: (w) => {
      w.m.from ??= w.d.holed
      return w.d.holed - w.m.from
    },
    done: ['Pocketing, by hand', 'Nobody asked for these. They are good though'],
  },
  {
    id: 'find',
    only: SLOW,
    text: 'Dig up something worth 120',
    need: 1,
    pts: 400,
    at: (w) => {
      w.m.from ??= w.d.finds
      return w.d.finds - w.m.from
    },
    done: ['Somebody has been looking for that since March'],
  },
  {
    id: 'round2',
    only: ['tuk'],
    text: 'On two wheels for 1.5 s',
    need: 1.5,
    unit: 's',
    pts: 400,
    at: (w) => run(w, w.r.tips > 0.3 && w.r.speed > 1.2),
    done: ['The third one is a spare', 'Two-axis machining'],
  },
  {
    id: 'drift',
    not: [...HEAVY, ...OFF, ...SLOW, 'bike'],
    text: 'Drift for 1.2 s in one go',
    need: 1.2,
    unit: 's',
    pts: 300,
    at: ({ d, m }) => (m.best = Math.max(m.best ?? 0, d.slide)),
    done: ['The back passed the front', 'Side milling, technically'],
  },
  {
    id: 'heavy',
    only: HEAVY,
    text: 'Make this thing slide for 0.7 s',
    need: 0.7,
    unit: 's',
    pts: 600,
    at: ({ d, m }) => (m.best = Math.max(m.best ?? 0, d.slide)),
    done: ['Forty seats, all of them sideways', 'The load has shifted. Everything has'],
  },
  {
    id: 'air',
    not: [...OFF, ...SLOW],
    text: 'Stay in the air for 0.8 s',
    need: 0.8,
    unit: 's',
    pts: 300,
    at: ({ r, m }) => (m.best = Math.max(m.best ?? 0, r.air)),
    done: ['Clearance plane reached', 'It came down. They do'],
  },
  {
    id: 'spin',
    only: ['bike'],
    text: 'Turn right around in the air',
    need: 1,
    pts: 500,
    at: (w) => count(w, w.tricks.some((t) => /^Indexed (3|5|7|9)/.test(t)) ? 1 : 0),
    done: ['Fourth axis confirmed', '360 of 360. No runout'],
  },
  {
    id: 'hops',
    only: ['bike'],
    text: 'Five hops, turning in each',
    need: 5,
    pts: 300,
    at: (w) => count(w, w.tricks.filter((t) => t.startsWith('Indexed')).length),
    done: ['Peck drilling, but fun'],
  },
  {
    id: 'shave',
    not: [...OFF, ...SLOW],
    text: 'Shave past 3 moving cars',
    need: 3,
    pts: 400,
    at: (w) => count(w, w.tricks.filter((t) => t.startsWith('Clearance')).length),
    done: ['Sliding fit', 'H7. They felt the g6'],
  },
  {
    id: 'chain',
    not: ['train', 'heli'],
    text: 'A chain of 4 tricks',
    need: 4,
    pts: 500,
    at: ({ d, m }) => (m.best = Math.max(m.best ?? 0, d.chain.mult)),
    done: ['One setup, four operations'],
  },
  {
    id: 'fast',
    not: ['heli'],
    text: 'Flat out for 3 s',
    need: 3,
    unit: 's',
    pts: 250,
    at: (w) => run(w, w.r.speed > w.r.spec.top * 0.82),
    done: ['Feed override at 120', 'Somebody will want to see the parameters'],
  },
  {
    id: 'clean',
    not: ['train', 'heli'],
    text: '30 s without touching anything',
    need: 30,
    unit: 's',
    pts: 350,
    at: (w) => {
      if (w.hit) {
        w.m.now = 0
      }
      if (w.r.speed > 1.4) {
        w.m.now = (w.m.now ?? 0) + w.dt
      }
      return w.m.now ?? 0
    },
    done: ['Not a mark on it', 'Surface finish: excellent'],
  },
  {
    id: 'shout',
    not: [...OFF, ...SLOW],
    text: 'Get an opinion from 5 people on foot',
    need: 5,
    pts: 250,
    at: (w) => {
      w.m.from ??= w.d.scared
      return w.d.scared - w.m.from
    },
    done: ['Five opinions. One gesture', 'All of them were about you'],
  },
  {
    id: 'back',
    not: [...OFF, ...SLOW],
    text: 'Drive backwards for 4 s',
    need: 4,
    unit: 's',
    pts: 300,
    at: (w) => run(w, w.r.f < -0.7),
    done: ['M04. Works for some', 'Neighbors waved. Backwards'],
  },
  {
    id: 'burn',
    not: ['train', 'heli'],
    text: 'Burn a full tank of rapid in one go',
    need: 1,
    pts: 250,
    at: (w) => {
      if (w.d.fuel > 0.55) {
        w.m.full = 1
      }
      if ((w.m.full ?? 0) !== 0 && w.d.fuel < 0.03) {
        w.m.n = 1
      }
      return w.m.n ?? 0
    },
    done: ['G0 all the way', 'It smells like overtime'],
  },
  {
    id: 'nuts',
    not: ['train', 'boat', 'heli'],
    text: 'Pick up 2 golden nuts',
    need: 2,
    pts: 300,
    at: (w) => count(w, w.nut ? 1 : 0),
    done: ['M10. Do not eat'],
  },
  {
    id: 'round',
    text: 'Finish a run (P)',
    need: 1,
    pts: 400,
    at: (w) => {
      if (w.d.run?.over && (w.m.was ?? 0) === 0) {
        w.m.n = 1
      }
      w.m.was = w.d.run?.over ? 1 : 0
      return w.m.n ?? 0
    },
    done: ['Signed for by somebody’s dog', 'On the day it was due. A first'],
  },
  {
    id: 'lose',
    not: [...OFF, ...SLOW],
    text: 'Lose Inspection',
    need: 1,
    pts: 600,
    at: (w) => (w.d.lost > (w.m.from ??= w.d.lost) ? 1 : 0),
    done: ['They are measuring your skid marks', 'Last seen: elsewhere'],
  },
  {
    id: 'roof',
    only: ['heli'],
    text: 'Land on a roof',
    need: 1.2,
    unit: 's',
    pts: 500,
    at: (w) => run(w, (w.r.on === 'roof' || w.r.on === 'built' || w.r.on === 'house') && w.r.air < 0.05),
    done: ['They thought it was the wind', 'Roof inspected. By weight'],
  },
  {
    id: 'high',
    only: ['heli'],
    text: 'Climb 45 m',
    need: 45,
    unit: 'm',
    pts: 250,
    at: ({ r, m }) => {
      m.low = Math.min(m.low ?? r.p.z, r.p.z)
      return (r.p.z - m.low) * 5
    },
    done: ['Z home', 'From here it all looks in tolerance'],
  },
  {
    id: 'low',
    only: ['heli'],
    text: 'Fast and lower than 6 m for 3 s',
    need: 3,
    unit: 's',
    pts: 450,
    at: (w) => run(w, w.r.speed > 4 && w.r.air > 0.05 && !!w.d.solid.ground(w.r.p.x, w.r.p.y, w.r.p.z, 1.2)),
    done: ['Three hats, one sandwich', 'Face milling the street'],
  },
  {
    id: 'wake',
    only: ['boat'],
    text: 'Slide the boat for 1 s',
    need: 1,
    unit: 's',
    pts: 300,
    at: ({ d, m }) => (m.best = Math.max(m.best ?? 0, d.slide)),
    done: ['Flood coolant'],
  },
]
/** What the town calls you by then. */
const RANKS: Array<[number, string]> = [
  [3, 'Has a permit'],
  [7, 'Setup driver'],
  [12, 'Five-axis driver'],
  [20, 'Lead foot, lead hand'],
  [30, 'Master of the road'],
  [45, 'The road calls you sir or madam'],
]

export class Dares {
  now: Dare
  at = 0
  private m: Record<string, number> = {}
  private seen = 0
  private last: Array<string> = []
  private struck = false
  private nut = false
  readonly drive: Drive
  count: number
  constructor(drive: Drive, count = 0) {
    this.drive = drive
    this.count = count
    this.now = this.draw()
  }
  private draw(): Dare {
    const k = this.drive.rig?.kind ?? 'car'
    const l = DARES.filter((d) => (!d.only || d.only.includes(k)) && !d.not?.includes(k))
    const fresh = l.filter((d) => !this.last.includes(d.id))
    // The easy ones first.
    const q = (fresh.length !== 0 ? fresh : l).filter((d) => this.count > 3 || d.pts <= 400)
    const d = (q.length !== 0 ? q : l)[Math.floor(Math.random() * (q.length !== 0 ? q.length : l.length))]!
    this.last = [d.id, ...this.last].slice(0, Math.min(6, l.length - 1))
    this.m = {}
    this.at = 0
    this.seen = this.drive.pops.at(-1)?.n ?? -1
    return d
  }
  next() {
    this.now = this.draw()
  }
  /** For the vehicle one has changed to. */
  suit() {
    const k = must(this.drive.rig, 'rig').kind
    if ((this.now.only && !this.now.only.includes(k)) || this.now.not?.includes(k)) {
      this.next()
    } else {
      this.m = {}
    }
  }
  hit() {
    this.struck = true
  }
  found() {
    this.nut = true
  }
  /** Says something once an order is done. */
  step(dt: number): { text: string; sub: string } | null {
    const d = this.drive
    const tricks = d.pops.filter((p) => p.n > this.seen && p.pts > 0).map((p) => p.text)
    this.seen = Math.max(this.seen, d.pops.at(-1)?.n ?? -1)
    this.at = Math.min(
      this.now.need,
      this.now.at({ d, r: must(d.rig, 'rig'), dt, tricks, hit: this.struck, nut: this.nut, m: this.m }),
    )
    this.struck = this.nut = false
    if (this.at < this.now.need) {
      return null
    }
    const was = this.now
    this.count++
    d.score += was.pts
    d.fuel = 1
    const rank = RANKS.find(([n]) => n === this.count)?.[1]
    this.next()
    return {
      text: rank ?? 'Signed off',
      sub: `${was.done[Math.floor(Math.random() * was.done.length)]!} · +${was.pts}`,
    }
  }
  get text() {
    const { now, at } = this
    return {
      title: now.text,
      how:
        now.need > 1 || now.unit
          ? `${now.unit === 's' && now.need < 10 ? at.toFixed(1) : Math.floor(at)} of ${now.need}${now.unit ? ` ${now.unit}` : ''}`
          : '',
      part: at / now.need,
    }
  }
}
