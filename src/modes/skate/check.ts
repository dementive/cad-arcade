// Measures how the skating feels, in metres and seconds, by scripted riding in the feel lab. Run from `scripts/skate-check.mjs`; nothing in the game imports it.

import { must } from '../../core/must'
import { Vector3 } from 'three'
import { Bot } from './bot'
import { Clock, STEP, Tape, Timeline } from './clock'
import { makeSim } from './make'
import type { Park, Rail } from './park'
import { type Input, METER, noInput, type Sim } from './sim'
import { SPECIAL_TIME } from './tricks'
import { type Feel, HZ, M } from './tune'

/** One measured thing. `id` is what a target is matched by. */
export interface Row {
  id: string
  what: string
  unit: string
  value: number | string
}
type Hold = Partial<Input>

const round = (x: number, n = 2) => (Number.isFinite(x) ? +x.toFixed(n) : x)
const deg = (x: number) => (x * 180) / Math.PI
const mean = (x: Array<number>) => x.reduce((a, b) => a + b, 0) / x.length

/** Somebody with a script instead of thumbs. Everything it says is in metres, seconds and degrees. */
class Run {
  readonly sim: Sim
  t = 0
  constructor(park: Park, k: Feel, station: string, speed: number, seed = 1) {
    this.sim = makeSim(park, undefined, k)
    this.sim.reset(seed)
    const at = must(must(park.stations, 'stations').find((s) => s.name === station))
    this.sim.place(at.p, at.direction)
    this.sim.v.copy(at.direction).multiplyScalar(speed * M)
  }
  step(hold: Hold = {}) {
    this.sim.step(STEP, { ...noInput(), ...hold })
    this.t += STEP
  }
  for(seconds: number, hold: Hold = {}, each?: () => void) {
    for (let i = 0; i < Math.round(seconds * HZ); i++) {
      this.step(hold)
      each?.()
    }
    return this
  }
  /** Until `done`, or `most` seconds. False if it never was. */
  until(done: () => boolean, hold: Hold | (() => Hold) = {}, most = 12) {
    for (const end = this.t + most; this.t < end;) {
      this.step(typeof hold === 'function' ? hold() : hold)
      if (done()) {
        return true
      }
    }
    return false
  }
  get speed() {
    return this.sim.v.length() / M
  }
  /** Height above the lab's ground. */
  get height() {
    return (this.sim.p.z - this.sim.park.floorZ) / M
  }
  get air() {
    return this.sim.mode === 'air'
  }
  /** The next flight: how high, how long, how far round, and what became of it. */
  fly(hold: Hold | (() => Hold) = {}) {
    const from = this.height
    const start = this.t
    const at = this.sim.p.clone()
    let top = from
    let spin = 0
    this.until(() => {
      top = Math.max(top, this.height)
      if (this.air) {
        spin = this.sim.spin
      }
      return !this.air
    }, hold)
    return {
      height: top - from,
      time: this.t - start,
      spin: Math.abs(deg(spin)),
      far: at.distanceTo(this.sim.p) / M,
      ok: this.sim.mode !== 'bail',
      off: this.off,
      speed: this.speed,
    }
  }
  /** Angle between the board and the way it rolls. */
  get off() {
    const { v, nose } = this.sim
    return v.length() > 1 ? deg(Math.acos(Math.min(1, Math.abs(v.dot(nose)) / v.length()))) : 0
  }
  ollie(charge: number, before: Hold = {}) {
    this.for(charge, { ...before, jump: true })
    this.step(before)
    return this
  }
  /** Straight into the air at a height, for tests that are about coming down. */
  drop(height: number, down: number, turned = 0) {
    const { sim } = this
    sim.launch(false)
    sim.p.z += height * M
    sim.v.z = -down * M
    sim.nose.applyAxisAngle(new Vector3(0, 0, 1), turned / (180 / Math.PI))
    return this
  }
}

const speedRows = (park: Park, k: Feel): Array<Row> => {
  const rows: Array<Row> = []
  const reach = (hold: Hold) => {
    const r = new Run(park, k, 'Flat', 0.05)
    const seen: Array<[number, number]> = []
    let top = 0
    r.for(4.5, hold, () => {
      top = Math.max(top, r.speed)
      seen.push([r.t, r.speed])
    })
    return { top, time: must(seen.find(([, v]) => v >= top * 0.95))[0] }
  }
  for (const [id, what, hold] of [
    ['cruise', 'hands off', {}],
    ['hustle', 'forward held', { y: 1 }],
  ] as const) {
    const { top, time } = reach(hold)
    rows.push(
      { id: `speed.${id}`, what: `Top speed on the flat, ${what}`, unit: 'm/s', value: round(top) },
      { id: `speed.${id}.time`, what: `Time to 95% of it, ${what}`, unit: 's', value: round(time) },
    )
  }
  const roll = new Run(park, k, 'Flat', 20)
  roll.for(1)
  rows.push({
    id: 'coast.20.after1',
    what: 'Coasting from 20 m/s: speed after 1 s',
    unit: 'm/s',
    value: round(roll.speed),
  })
  roll.for(2)
  rows.push({ id: 'coast.20.after3', what: 'and after 3 s', unit: 'm/s', value: round(roll.speed) })
  const stop = new Run(park, k, 'Flat', 10)
  const from = stop.sim.p.clone()
  const stopped = stop.until(() => stop.speed < 1, { y: -1 }, 6)
  rows.push({
    id: 'brake.10',
    what: 'Braking from 10 to 1 m/s',
    unit: 'm',
    value: stopped ? round(from.distanceTo(stop.sim.p) / M) : 'never',
  })
  const quick = new Run(park, k, 'Flat', 10)
  quick.for(0.3, { jump: true })
  let steps = 0
  quick.until(() => (steps++, quick.air), {}, 1)
  rows.push({ id: 'input.pop', what: 'Steps of 1/240 s from letting go to being in the air', unit: '', value: steps })
  for (const v of [5, 10, 15]) {
    const r = new Run(park, k, 'Flat', v)
    // Room to turn left.
    r.sim.p.y += 4 * M
    const before = Math.atan2(r.sim.v.y, r.sim.v.x)
    let path = 0
    r.for(0.4, { x: -1 }, () => (path += r.speed * STEP))
    const turned = Math.abs(Math.atan2(r.sim.v.y, r.sim.v.x) - before)
    rows.push({ id: `turn.${v}`, what: `Turning circle at ${v} m/s, radius`, unit: 'm', value: round(path / turned) })
  }
  return rows
}

const CHARGES = [0.02, 0.1, 0.2, 0.35, 0.6, 1]
const ollieRows = (park: Park, k: Feel): Array<Row> => {
  const rows: Array<Row> = []
  for (const c of CHARGES) {
    const f = new Run(park, k, 'Flat', 10).for(0.1).ollie(c).fly()
    rows.push(
      { id: `ollie.${c}.height`, what: `Ollie after holding ${c} s: height`, unit: 'm', value: round(f.height) },
      { id: `ollie.${c}.time`, what: 'air time', unit: 's', value: round(f.time) },
    )
  }
  const far = new Run(park, k, 'Flat', 10).for(0.1).ollie(1).fly()
  rows.push({ id: 'ollie.full.far', what: 'Full ollie: distance', unit: 'm', value: round(far.far) })
  return rows
}

/** Rolls at a quarter pipe and says what came of it. */
const pipe = (park: Park, k: Feel, speed: number, hold: { pop: boolean; air?: Hold }) => {
  const r = new Run(park, k, '3 m quarter', speed)
  // Just in front of the transition, so pushing on the way does not count.
  r.sim.p.x = -46.5 * M
  const lip = 3
  let released = false
  let top = 0
  r.until(
    () => {
      top = Math.max(top, r.height)
      return r.air || (r.sim.v.z < 0 && r.height < 2.9 && r.t > 0.2)
    },
    () => {
      if (hold.pop && r.height > lip - 0.35) {
        released = true
      }
      return { jump: hold.pop && !released }
    },
  )
  if (!r.air) {
    return { left: false, top, height: 0, time: 0, spin: 0, ok: true, entry: 0, bottom: 0 }
  }
  const from = Math.max(lip, r.height)
  const start = r.t
  let high = 0
  let spin = 0
  r.until(() => {
    high = Math.max(high, r.height)
    if (r.air) {
      spin = r.sim.spin
    }
    return !r.air
  }, hold.air ?? {})
  const time = r.t - start
  const ok = r.sim.mode === 'ride'
  const entry = r.speed
  const down = ok && r.until(() => r.height < 0.1 || r.sim.mode !== 'ride', {}, 3)
  return {
    left: true,
    top: high,
    height: high - lip,
    time,
    spin: Math.abs(deg(spin)),
    ok,
    entry,
    bottom: down && r.sim.mode === 'ride' ? r.speed : 0,
    from,
  }
}

const pipeRows = (park: Park, k: Feel): Array<Row> => {
  const rows: Array<Row> = []
  for (const v of [6, 8, 10, 12, 14, 17, 20]) {
    for (const pop of [false, true]) {
      const f = pipe(park, k, v, { pop })
      const id = `pipe.${v}.${pop ? 'pop' : 'roll'}`
      const how = `3 m quarter at ${v} m/s, ${pop ? 'popping at the lip' : 'just rolling'}`
      if (!f.left) {
        rows.push({ id: `${id}.height`, what: `${how}: climbs to`, unit: 'm', value: round(f.top) })
        continue
      }
      rows.push(
        { id: `${id}.height`, what: `${how}: above the lip`, unit: 'm', value: round(f.height) },
        { id: `${id}.time`, what: 'air time', unit: 's', value: round(f.time) },
        { id: `${id}.entry`, what: 're-entry speed', unit: 'm/s', value: f.ok ? round(f.entry) : 'bail' },
        {
          id: `${id}.bottom`,
          what: `speed back at the bottom, from ${v}`,
          unit: 'm/s',
          value: f.bottom !== 0 ? round(f.bottom) : '-',
        },
      )
    }
  }
  return rows
}

/** Back and forth between the 3 m and the 2 m quarter. */
const rides = (park: Park, k: Feel, pump: boolean) => {
  const r = new Run(park, k, '3 m quarter', 12)
  const crossing: Array<number> = []
  const middle = -39 * M
  let side = Math.sign(r.sim.p.x - middle)
  let highest = 0
  const seen = { deck: false }
  r.until(
    () => {
      const x = r.sim.p.x / M
      seen.deck ||= r.sim.mode === 'ride' && (x < -50.6 || x > -27.4)
      highest = Math.max(highest, r.height)
      const now = Math.sign(r.sim.p.x - middle)
      if (now !== side && r.sim.mode === 'ride' && r.height < 0.3) {
        side = now
        crossing.push(r.speed)
      }
      return crossing.length >= 11 || seen.deck || r.sim.mode === 'bail'
    },
    () => ({ jump: pump && r.sim.normal.z < 0.8 && r.sim.v.z > 0 && r.sim.mode === 'ride' }),
    60,
  )
  return { crossing, highest, end: r.sim.mode === 'bail' ? 'fell' : seen.deck ? 'on the deck' : 'stopped' }
}
const energyRows = (park: Park, k: Feel): Array<Row> => {
  const quiet = { ...k, push: 0, pushStart: 0 }
  const rows: Array<Row> = []
  for (const [id, feel, pump, how] of [
    ['roll', quiet, false, 'no pushing, hands off'],
    ['pop', quiet, true, 'no pushing, popping every lip'],
    ['play', k, true, 'as played, popping every lip'],
  ] as const) {
    const { crossing, highest, end } = rides(park, feel, pump)
    const n = crossing.length - 1
    rows.push(
      {
        id: `energy.${id}`,
        what: `Energy left after ten rides, ${how}`,
        unit: '%',
        value: n >= 10 ? round((crossing[10]! / crossing[0]!) ** 2 * 100, 0) : `${end} after ${Math.max(0, n)}`,
      },
      { id: `energy.${id}.top`, what: 'highest point', unit: 'm', value: round(highest) },
    )
  }
  return rows
}

const spinRows = (park: Park, k: Feel): Array<Row> => {
  const flat = (charge: number, hold: Hold) => new Run(park, k, 'Flat', 10).for(0.1).ollie(charge).fly(hold)
  const vert = pipe(park, k, 14, { pop: true, air: { x: 1 } })
  const a = flat(0.02, { x: 1 })
  const b = flat(1, { x: 1 })
  const c = flat(1, { spin: 1 })
  // How many of all the possible times to let go end on the floor?
  let falls = 0
  let worst = 0
  const tries = 40
  for (let i = 1; i <= tries; i++) {
    const r = new Run(park, k, 'Flat', 10).for(0.1).ollie(1)
    const until = r.t + (b.time * i) / tries
    const f = r.fly(() => ({ x: r.t < until ? 1 : 0 }))
    if (!f.ok) {
      falls++
    } else {
      worst = Math.max(worst, f.off)
    }
  }
  return [
    { id: 'spin.tap', what: 'Spin in a tapped ollie, held all the way', unit: 'deg', value: round(a.spin, 0) },
    { id: 'spin.full', what: 'Spin in a full ollie, held all the way', unit: 'deg', value: round(b.spin, 0) },
    { id: 'spin.shoulder', what: 'The same with a shoulder button', unit: 'deg', value: round(c.spin, 0) },
    { id: 'spin.pipe', what: 'Spin out of the 3 m quarter at 14 m/s', unit: 'deg', value: round(vert.spin, 0) },
    {
      id: 'spin.falls',
      what: 'Letting go at any moment of a full ollie ends in a fall',
      unit: '%',
      value: round((falls / tries) * 100, 0),
    },
  ]
}

const landingRows = (park: Park, k: Feel): Array<Row> => {
  const come = (turned: number, speed = 10) => {
    const r = new Run(park, k, 'Flat', speed).drop(0.01, 4, turned)
    r.until(() => !r.air, {}, 1)
    return r.sim.mode === 'bail'
      ? 'bail'
      : r.sim.events.some((e) => e.type === 'land' && !e.clean) || r.sim.sketch > 0
        ? 'rough'
        : 'clean'
  }
  const most = (fine: (x: string) => boolean, speed?: number) => {
    let last = 0
    for (let d = 0; d <= 90; d++) {
      if (fine(come(d, speed))) {
        last = d
      }
    }
    return last
  }
  // The latest press of flip that still lands.
  const flight = new Run(park, k, 'Flat', 10).for(0.1).ollie(1).fly().time
  let latest = 0
  let lands = 0
  let tries = 0
  for (let t = 0.02; t < flight; t += 0.02) {
    const r = new Run(park, k, 'Flat', 10).for(0.1).ollie(1)
    const press = r.t + t
    const seen = { flipped: false }
    const f = r.fly(() => {
      seen.flipped ||= !!r.sim.flip
      return { flip: r.t >= press && r.t < press + 0.05 }
    })
    if (!seen.flipped) {
      continue
    }
    tries++
    if (f.ok) {
      lands++
      latest = t
    }
  }
  return [
    {
      id: 'land.angle',
      what: 'Board turned this far still rolls away, at 10 m/s',
      unit: 'deg',
      value: most((x) => x !== 'bail'),
    },
    { id: 'land.angle.slow', what: 'The same at 5 m/s', unit: 'deg', value: most((x) => x !== 'bail', 5) },
    {
      id: 'land.flip.latest',
      what: `Latest kickflip in a full ollie (${round(flight)} s) that lands, after the pop`,
      unit: 's',
      value: round(latest),
    },
    {
      id: 'land.flip.misses',
      what: 'Kickflips started at any moment of it that fail',
      unit: '%',
      value: tries !== 0 ? round((1 - lands / tries) * 100, 0) : '-',
    },
  ]
}

const trickRows = (park: Park, k: Feel): Array<Row> => {
  const flipIn = (press: number) => {
    const r = new Run(park, k, 'Flat', 10).for(0.1).ollie(1)
    r.for(press)
    const pressed = r.t
    let from = -1
    let to = -1
    r.until(
      () => {
        if (r.sim.flip && from < 0) {
          from = r.t
        }
        if (!r.sim.flip && from >= 0 && to < 0) {
          to = r.t
        }
        return !r.air || to >= 0
      },
      () => ({ flip: r.t - pressed < 0.05 }),
    )
    return to - from
  }
  const mash = new Run(park, k, 'Flat', 10).for(0.1).ollie(1)
  let most = 0
  mash.until(
    () => {
      most = Math.max(most, mash.sim.flip?.count ?? 0)
      return !mash.air
    },
    () => ({ flip: Math.floor(mash.t / 0.04) % 2 === 0 }),
  )
  const grab = new Run(park, k, 'Flat', 10).for(0.1).ollie(1)
  grab.for(0.12)
  let held = 0
  grab.until(
    () => {
      if (grab.sim.grab) {
        held += STEP
      }
      return !grab.air
    },
    () => ({ grab: grab.sim.modeTime < 0.2 }),
  )
  const tap = new Run(park, k, 'Flat', 10).for(0.1).ollie(1)
  const seen = { over: false }
  const somersault = tap.fly(() => {
    seen.over ||= !!tap.sim.body
    return { y: tap.sim.modeTime < 0.05 ? 1 : 0 }
  })
  const down = new Run(park, k, 'Flat', 10)
  down.sim.bail('test')
  const lay = down.t
  down.until(() => down.sim.mode === 'ride')
  return [
    { id: 'flip.early', what: 'Kickflip right after a full ollie takes', unit: 's', value: round(flipIn(0.02)) },
    { id: 'flip.late', what: 'Kickflip 0.4 s into it takes', unit: 's', value: round(flipIn(0.4)) },
    { id: 'flip.most', what: 'Flips in one full ollie by mashing', unit: '', value: most },
    { id: 'grab.tap', what: 'A tapped grab lasts', unit: 's', value: round(held) },
    {
      id: 'body.tap',
      what: 'Tapping forward in a full ollie',
      unit: '',
      value: seen.over ? `somersault, ${somersault.ok ? 'landed' : 'bailed'}` : 'nothing',
    },
    { id: 'bail.time', what: 'Time lost to a fall, hands off', unit: 's', value: round(down.t - lay) },
  ]
}

/** The same park with one endless rail over the flat lane. */
const withRail = (park: Park, height: number): Park => {
  const y = -29 * M
  const z = park.floorZ + height * M
  const points = [new Vector3(-54 * M, y, z), new Vector3(54 * M, y, z)]
  const length = 108 * M
  const rail: Rail = { id: 0, points, at: [0, length], length, closed: false, z, name: 'the test rail' }
  return { ...park, rails: [rail] }
}

const grindRows = (park: Park, k: Feel): Array<Row> => {
  const height = 1
  const long = withRail(park, height)
  const caught = (aside: number, above: number, up: number, heading = 0) => {
    const r = new Run(long, k, 'Flat', 10)
    r.for(0.05).drop(height + above, -up)
    r.sim.p.y += aside * M
    r.sim.v.applyAxisAngle(new Vector3(0, 0, 1), heading)
    r.for(2 / HZ, { grind: true })
    return r.sim.mode === 'grind'
  }
  const furthest = (test: (x: number) => boolean) => {
    let last = 0
    for (let x = 0; x < 4; x += 0.02) {
      if (test(x)) {
        last = x
      }
    }
    return round(last)
  }
  let steepest = 0
  for (let d = 0; d <= 90; d += 5) {
    if (caught(0, 0.1, -1, (d * Math.PI) / 180)) {
      steepest = d
    }
  }
  /** How long it lasts, hands off or with a player 0.2 s behind the meter. */
  const last = (manual: boolean, plays: boolean) =>
    mean(
      Array.from({ length: 12 }, (_, seed) => {
        const r = new Run(long, k, 'Flat', 10, seed + 1)
        const { sim } = r
        r.for(0.05)
        if (manual) {
          r.step({ manual: true })
        } else {
          r.drop(height + 0.05, 0.5)
          r.for(3 / HZ, { grind: true })
        }
        const seen: Array<number> = []
        const start = r.t
        r.until(
          () => {
            // Round and round.
            if (sim.p.x > 20 * M) {
              sim.p.x -= 40 * M
              sim.railD -= 40 * M
            }
            return sim.mode === 'bail' || !(manual ? sim.manual : sim.mode === 'grind')
          },
          () => {
            seen.push(sim.balance)
            // What the meter showed a fifth of a second ago, and which way it was going.
            const i = seen.length - Math.round(0.2 * HZ)
            const was = plays && i > 12 ? seen[i]! + ((seen[i]! - seen[i - 12]!) / 0.05) * 0.4 : 0
            const push = Math.abs(was) > 0.08 ? Math.sign(was) : 0
            return manual ? { manual: true, y: push } : { x: -push }
          },
          40,
        )
        return r.t - start
      }),
    )
  const slide = new Run(long, k, 'Flat', 10)
  slide.for(0.05).drop(height + 0.05, 0.5)
  slide.for(3 / HZ, { grind: true })
  const v0 = slide.speed
  slide.for(1, {})
  const time = (x: number) => (x >= 39.9 ? '40 or more' : round(x))
  return [
    {
      id: 'grind.reach.side.fall',
      what: 'Rail caught from this far beside it, falling',
      unit: 'm',
      value: furthest((x) => caught(x, 0, -1)),
    },
    { id: 'grind.reach.side.rise', what: 'The same, rising', unit: 'm', value: furthest((x) => caught(x, 0, 4)) },
    { id: 'grind.reach.above', what: 'from this far above it', unit: 'm', value: furthest((x) => caught(0, x, -1)) },
    {
      id: 'grind.reach.below',
      what: 'from this far below it',
      unit: 'm',
      value: furthest((x) => x < height && caught(0, -x, -1)),
    },
    { id: 'grind.angle', what: 'Coming in at this angle to it still grinds', unit: 'deg', value: steepest },
    { id: 'grind.speed.start', what: 'Grind speed, coming in at 10 m/s', unit: 'm/s', value: round(v0) },
    {
      id: 'grind.speed.1s',
      what: 'and a second later',
      unit: 'm/s',
      value: slide.sim.mode === 'grind' ? round(slide.speed) : 'fell',
    },
    { id: 'balance.grind.off', what: 'Grind lasts, hands off', unit: 's', value: time(last(false, false)) },
    { id: 'balance.grind.on', what: 'Grind lasts, a player 0.2 s behind', unit: 's', value: time(last(false, true)) },
    { id: 'balance.manual.off', what: 'Manual lasts, hands off', unit: 's', value: time(last(true, false)) },
    { id: 'balance.manual.on', what: 'Manual lasts, a player 0.2 s behind', unit: 's', value: time(last(true, true)) },
  ]
}

export const measure = (park: Park, k: Feel): Array<Row> => [
  ...speedRows(park, k),
  ...ollieRows(park, k),
  ...spinRows(park, k),
  ...pipeRows(park, k),
  ...energyRows(park, k),
  ...grindRows(park, k),
  ...landingRows(park, k),
  ...trickRows(park, k),
]

/** The same things the notes about the original measure, under their names. `entry` gives the speeds its ramp tests start from. */
export const measureTargets = (park: Park, k: Feel, entry: Record<string, number>): Record<string, number> => {
  const out: Record<string, number> = {}
  const flat = (speed = 10, feel = k) => new Run(park, feel, 'Flat', speed)
  const charge = k.chargeTime
  for (const [name, c] of [
    ['tap', 0.01],
    ['half', charge / 2],
    ['full', charge + 0.1],
  ] as const) {
    const r = flat().for(0.1).ollie(c)
    out[`ollie.launch_speed.${name}`] = r.sim.v.z / M
    const f = r.fly()
    out[`ollie.height.${name}`] = f.height
    out[`ollie.air_time.${name}`] = f.time
  }
  for (let c = 0.05; c < 1; c += 0.01) {
    if (flat().for(0.1).ollie(c).sim.v.z / M > out['ollie.launch_speed.full']! * 0.995) {
      out['ollie.charge_time_full'] = c
      break
    }
  }
  // Off the back of the 3 m deck.
  for (let late = 0.02; late < 0.45; late += 0.01) {
    const r = new Run(park, k, '3 m quarter', 4)
    r.sim.place(new Vector3(-51.2 * M, 4 * M, park.floorZ + 3 * M), new Vector3(-1, 0, 0))
    r.sim.v.setLength(4 * M)
    r.until(() => r.air, { jump: true }, 2)
    r.for(late, { jump: true })
    r.step()
    if (r.air && r.sim.v.z > 0) {
      out['ollie.late_window'] = late
    }
  }
  const fall = flat().drop(5, 0)
  fall.for(0.05)
  const v0 = fall.sim.v.z
  fall.for(0.2)
  out['gravity.air'] = (v0 - fall.sim.v.z) / M / 0.2
  const up = new Run(park, k, 'Bank', 12)
  up.until(() => up.sim.normal.z < 0.868 && up.height > 0.3)
  const u0 = up.speed
  const slope = Math.sqrt(1 - up.sim.normal.z ** 2)
  up.for(0.05)
  out['gravity.ground'] = ((u0 - up.speed) / 0.05 - u0 * k.drag) / slope

  const top = (hold: Hold) => {
    const r = flat(0.05)
    const from = r.sim.p.x
    const seen: Array<[number, number, number]> = []
    r.for(4.5, hold, () => seen.push([r.t, r.speed, (r.sim.p.x - from) / M]))
    const most = Math.max(...seen.map((x) => x[1]))
    const [t, , d] = must(seen.find((x) => x[1] >= most * 0.97))
    return { most, t, d }
  }
  const stand = top({})
  const crouch = top({ jump: true })
  out['speed.stand_target'] = stand.most
  out['speed.crouch_target'] = crouch.most
  out['speed.soft_cap'] = k.softCap / M
  out['speed.time_to_top.standing'] = stand.t
  out['speed.distance_to_top.standing'] = stand.d
  out['speed.time_to_top.crouched'] = crouch.t
  out['speed.distance_to_top.crouched'] = crouch.d
  const mad = flat(60)
  mad.step()
  out['speed.hard_cap'] = mad.speed
  const loss = (v: number, feel = k) => {
    const r = flat(v, feel)
    r.for(1)
    return 1 - r.speed / v
  }
  out['speed.coast_loss_per_second'] = loss(14)
  out['speed.coast_distance_from_12'] = 12 / -Math.log(1 - loss(12, { ...k, push: 0 }))
  out['speed.over_soft_cap_loss_per_second'] = loss(26)
  const stop = flat(12)
  const at = stop.sim.p.clone()
  stop.until(() => stop.speed < 0.05, { y: -1 }, 6)
  out['brake.stop_time_from_12'] = stop.t
  out['brake.stop_distance_from_12'] = at.distanceTo(stop.sim.p) / M

  const turning = (v: number, y: number) => {
    const r = flat(v)
    r.sim.p.y += 6 * M
    let full = 0
    r.for(0.5, { x: -1, y }, () => {
      r.sim.v.setLength(v * M)
      if (full === 0 && r.sim.turnRate >= (y !== 0 ? k.turnTight : k.turn) * 0.98) {
        full = r.t
      }
    })
    return { rate: deg(r.sim.turnRate), full, radius: (v * M) / r.sim.turnRate / M }
  }
  out['turn.rate'] = turning(8, 0).rate
  out['turn.rate_with_down'] = turning(8, -1).rate
  out['turn.time_to_full_rate'] = turning(8, 0).full
  for (const v of [5, 10, 15]) {
    out[`turn.radius_at_${v}.normal`] = turning(v, 0).radius
    out[`turn.radius_at_${v}.with_down`] = turning(v, -1).radius
  }

  let fastest = 0
  const whirl = flat().for(0.1).ollie(1)
  whirl.fly(() => {
    fastest = Math.max(fastest, Math.abs(whirl.sim.spinRate))
    return { spin: 1 }
  })
  out['spin.rate_max'] = deg(fastest)
  const held = flat()
  held.for(0.1).for(charge + 0.1, { jump: true })
  held.step({ jump: true, x: 1 })
  held.step({ x: 1 })
  out['spin.flat_full_ollie.direction'] = held.fly({ x: 1 }).spin
  out['spin.flat_full_ollie.direction_pressed_in_air'] = flat().for(0.1).ollie(1).fly({ x: 1 }).spin
  out['spin.flat_full_ollie.shoulder'] = flat().for(0.1).ollie(1).fly({ spin: 1 }).spin

  for (const part of ['top', 'three_quarter', 'half']) {
    const speed = entry[part]!
    out[`quarter3m.${part}.entry_speed`] = speed
    for (const pop of [true, false]) {
      const go = (spin: Hold) => {
        const r = new Run(park, k, '3 m quarter', speed)
        r.sim.p.x = -46.5 * M
        let high = 0
        let turned = 0
        const hold = () => ({ jump: !pop || r.height < 2.2, ...(r.height > 2.1 && r.t < 9 ? spin : {}) })
        if (!r.until(() => r.air || r.sim.v.z < -1, hold, 4) || !r.air) {
          return null
        }
        const lip = r.sim.v.z / M
        const start = r.t
        r.until(() => {
          high = Math.max(high, r.height - 3)
          if (r.air) {
            turned = r.sim.spin
          }
          return !r.air
        }, hold)
        const time = r.t - start
        const back = r.speed
        r.until(() => r.height < 0.1 || r.sim.mode !== 'ride', { jump: !pop }, 3)
        return { lip, high, time, turned: Math.abs(deg(turned)), back, bottom: r.speed }
      }
      const f = go({})
      if (!f) {
        continue
      }
      const id = `quarter3m.${part}.${pop ? '' : 'no_'}ollie`
      if (!pop) {
        out[`quarter3m.${part}.lip_speed`] = f.lip
      }
      out[`${id}.height_over_lip`] = f.high
      out[`${id}.air_time`] = f.time
      out[`${id}.spin_direction`] = go({ x: 1 })?.turned ?? 0
      out[`${id}.spin_shoulder`] = go({ spin: 1 })?.turned ?? 0
      out[`${id}.speed_at_lip_on_return`] = f.back
      out[`${id}.speed_at_bottom_on_return`] = f.bottom
    }
  }

  const land = (speed: number, turned: number) => {
    const r = flat(speed).drop(0.01, 4, turned)
    r.until(() => !r.air, {}, 1)
    return r
  }
  for (let v = 5; v < 14; v += 0.1) {
    if (land(v, 80).sim.mode !== 'bail') {
      out['landing.yaw_ok_any_speed'] = v
    }
  }
  for (let d = 0; d <= 90; d++) {
    if (land(10, d).sim.mode !== 'bail') {
      out['landing.yaw_limit'] = d
    }
  }
  for (const d of [0, 30, 45, 60]) {
    out[`landing.speed_kept.at_${d}_deg`] = land(10, d).speed / 10
  }
  out['landing.combo_speed_bonus.per_100_base_points'] = (k.boostPer / M) * 3
  out['landing.combo_speed_bonus.max'] = k.boostMost / M

  // Rails: one long straight one, and bent ones.
  const long = withRail(park, 1)
  const onto = (aside: number, speed = 10, world = long) => {
    const r = new Run(world, k, 'Flat', speed)
    r.for(0.05).drop(1.05, 0.5)
    r.sim.p.y += aside * M
    r.for(3 / HZ, { grind: true })
    return r
  }
  for (let x = 0; x < 2; x += 0.02) {
    if (onto(x).sim.mode === 'grind') {
      out['grind.reach'] = Math.hypot(x, 0.35)
    }
  }
  const boosted = new Run(long, k, 'Flat', 8)
  boosted.for(0.05).drop(1.05, 0.5)
  const before = Math.abs(boosted.sim.v.x) / M
  boosted.until(() => boosted.sim.mode === 'grind', { grind: true }, 1)
  out['grind.start_boost'] = Math.abs(boosted.sim.railS) / M - before
  const slow = onto(0, 0.3)
  slow.sim.railS = 0.5 * M
  slow.for(0.6)
  out['grind.min_speed_flat'] = slow.speed
  for (let bend = 5; bend <= 90; bend++) {
    const a = long.rails[0]!.points[0]!
    const corner = new Vector3(-42 * M, a.y, a.z)
    const off = (bend * Math.PI) / 180
    const c = corner.clone().add(new Vector3(Math.cos(off), Math.sin(off), 0).multiplyScalar(12 * M))
    const d1 = a.distanceTo(corner)
    const rail: Rail = { ...long.rails[0]!, points: [a, corner, c], at: [0, d1, d1 + 12 * M], length: d1 + 12 * M }
    const r = onto(0, 10, { ...long, rails: [rail] })
    r.until(() => r.sim.mode !== 'grind' || r.sim.railD > d1 + 2 * M, {}, 2)
    if (r.sim.mode === 'grind') {
      out['grind.max_corner'] = bend
    }
  }
  out['grind.regrind_lockout'] = k.railAgain
  const lasts = Array.from({ length: 60 }, (_, seed) => {
    const r = new Run(long, k, 'Flat', 10, seed + 1)
    r.for(0.05).drop(1.05, 0.5)
    r.for(3 / HZ, { grind: true })
    const start = r.t
    r.until(
      () => {
        if (r.sim.p.x > 20 * M) {
          r.sim.p.x -= 40 * M
          r.sim.railD -= 40 * M
        }
        return r.sim.mode !== 'grind'
      },
      {},
      20,
    )
    return r.t - start
  }).sort((a, b) => a - b)
  for (const p of [10, 50, 90]) {
    out[`grind.balance_time_no_input.p${p}`] = lasts[Math.floor((p / 100) * 59)]!
  }

  const flipping = (x: number, y: number) => {
    const r = flat().for(0.1).ollie(1)
    r.step({ x, y })
    const start = r.t
    r.until(() => !!r.sim.flip, { x, y, flip: true }, 0.5)
    r.until(() => !r.sim.flip, {}, 2)
    return r.t - start
  }
  out['trick.kickflip'] = flipping(-1, 0)
  out['trick.heelflip'] = flipping(0, 0)
  out['trick.impossible_or_shove_it'] = flipping(0, -1)
  out['trick.hardflip'] = flipping(-1, 1)
  out['trick.360_flip'] = flipping(-1, -1)
  const grab = flat().for(0.1).ollie(1)
  grab.for(0.06)
  let holds = 0
  grab.until(
    () => {
      if (grab.sim.grab) {
        holds += STEP
      }
      return !grab.air
    },
    () => ({ grab: grab.sim.modeTime < 0.12 }),
  )
  out['trick.grab_minimum'] = holds
  out['trick.grind_registers'] = k.grindCounts
  out['trick.special_900'] = SPECIAL_TIME.rpm
  out['trick.buffer'] = k.trickBuffer
  for (let a = 20; a <= 90; a++) {
    const r = new Run(park, k, 'Wall', 9)
    r.sim.p.x = 48.3 * M
    r.sim.v.applyAxisAngle(new Vector3(0, 0, 1), ((90 - a) * Math.PI) / 180)
    r.sim.nose.copy(r.sim.v).normalize()
    r.sim.p.y = (-29 - 0.8 * Math.tan(((90 - a) * Math.PI) / 180)) * M
    r.drop(3.5, 0)
    r.until(() => !r.air || r.sim.locked > 0, { grind: true }, 1.5)
    if (r.sim.wallriding) {
      out['wallride.max_angle_from_wall'] = a
    }
  }
  // Our tricks are worth three times theirs.
  out['special.fill'] = METER / 3
  out['special.duration'] = flat().sim.hotFor
  return out
}

const where = (s: Sim) => [...s.p.toArray(), ...s.v.toArray(), ...s.nose.toArray(), s.balance, s.score].join()

/** Does the same input give the same ride: played twice, and played at different frame rates? */
export const sameEveryTime = (park: Park, k: Feel) => {
  const start = (seed: number) => {
    const sim = makeSim(park, undefined, k)
    sim.reset(seed)
    return sim
  }
  // Somebody plays for a minute.
  const played = start(7)
  const bot = new Bot(played, true, seededRandom(5))
  const tape = new Tape(7)
  const presses: Array<{ at: number; input: Input }> = []
  for (let i = 0; i < 60 * HZ; i++) {
    const input = bot.input()
    tape.push(input)
    const last = presses[presses.length - 1]
    // A hair before the step it belongs to.
    if (!last || JSON.stringify(last.input) !== JSON.stringify(input)) {
      presses.push({ at: (i + 0.5) * STEP, input })
    }
    played.step(STEP, input)
  }
  const end = where(played)
  const again = start(7)
  const copy = Tape.parse(JSON.stringify(tape))
  for (const input of copy) {
    again.step(STEP, input)
  }
  const rate = (frame: (i: number) => number) => {
    const sim = start(7)
    const line = new Timeline()
    const clock = new Clock()
    let now = 0
    let next = 0
    let steps = 0
    for (let i = 0; steps < 60 * HZ; i++) {
      const dt = frame(i)
      now += dt
      while (next < presses.length && presses[next]!.at <= now) {
        line.push(presses[next]!.at, presses[next++]!.input)
      }
      clock.advance(now, dt, 1, (at) => {
        if (steps++ < 60 * HZ) {
          sim.step(STEP, line.read(at))
        }
      })
    }
    return where(sim) === end
  }
  const uneven = seededRandom(3)
  return {
    'tape plays back': where(again) === end,
    '30 frames a second': rate(() => 1 / 30),
    '60 frames a second': rate(() => 1 / 60),
    '144 frames a second': rate(() => 1 / 144),
    'uneven frames': rate(() => 0.004 + uneven() * 0.04),
  }
}
const seededRandom = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
