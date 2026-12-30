/*
 * What a card says. First what is so, asked of the simulation there and then: who, where, what, from where, where to,
 * why, and the plan for the day. The jokes come after, and none may contradict it.
 */
import type { IconName } from '../../../core/icons'
import { describe } from './gazette'
import type { Vehicle } from '../sim/cars'
import { isStadium, opening, type What } from '../sim/days'
import { clock, type Way } from '../sim/say'
import type { Agent, Sim } from '../sim/sim'
import type { Stories } from './stories'
import { type Card, citizen, driver, home, landmark, named, office, place, shop } from './words'
/** Words the gazette knows, and which of its lines are true of somebody at it. */
const STILL = /^(?!On the way|Off to|Commuting|Going|Walking to|Strolling|On foot|Jogging to|Driving|In the car)/
const AT: Record<What, [string, RegExp?]> = {
  sleep: ['sleep'],
  home: ['home', /^At home/],
  work: ['work', /^(?!On the way|Off to|Commuting)/],
  remote: ['home', /^At home/],
  school: ['school'],
  study: ['learn', /third-angle/],
  lunch: ['lunch'],
  shop: ['shop'],
  cafe: ['coffee', /M00|Coffee/],
  pub: ['pub', /M00|3\+2/],
  cinema: [''],
  visit: ['visit', /^Visiting/],
  match: ['match'],
  concert: [''],
  church: ['church'],
  club: [''],
  bench: ['bench'],
  play: ['play'],
  talk: [''],
  dog: ['dog'],
  jog: ['jog', /^(Running|Out)/],
  take: [''],
  fetch: [''],
  watch: [''],
  doctor: ['doctor'],
  museum: [''],
  look: [''],
}
const ON: Partial<Record<Way, [string, RegExp]>> = {
  walk: ['walk', /^(Walking|Strolling)/],
  tostop: ['walk', /^(Walking|Strolling)/],
  dog: ['dog', /./],
  jog: ['jog', /^(Running|Out)/],
  drive: ['drive', /./],
  lift: ['drive', /^In the car/],
  taxi: ['drive', /^In the car/],
  bus: ['bus', /^On the way/],
  waitbus: ['bus', /^Waiting/],
  waittrain: ['bus', /^Waiting/],
  train: ['bus', /^On the way/],
}
const joke = (activity: string, ok: RegExp, at: string, why: string, seed: number) => {
  if (!activity) {
    return ''
  }
  for (let i = 0; i < 24; i++) {
    const s = describe(activity, at, why, {}, seed + i * 977)
    if (ok.test(s)) {
      return s
    }
  }
  return ''
}
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1)
/** Hash for a building's own words: the same one the sign over its door uses. */
const dice = (i: number) => (Math.imul(i + 7, 2654435761) >>> 0) % 100003

const FACE: Record<string, IconName> = {
  baker: 'chef-hat',
  cook: 'chef-hat',
  barista: 'coffee',
  waiter: 'fork-knife',
  nurse: 'stethoscope',
  doctor: 'stethoscope',
  teacher: 'chalkboard-teacher',
  machinist: 'wrench',
  engineer: 'flask',
  farmer: 'tractor',
  'station guard': 'train-regional',
  student: 'student',
  'office worker': 'briefcase',
  'works from home': 'laptop',
  'shop assistant': 'shopping-bag',
}
const face = (a: Agent) =>
  FACE[a.title] ?? (a.age < 13 ? 'baby' : a.age < 18 ? 'student' : a.age > 64 ? 'person-simple-walk' : 'person')

/** Somebody with a name, a home, a day and an opinion. */
/** Something was said: not nothing, and not blank. */
const has = (s: string | null | undefined): s is string => s !== null && s !== undefined && s !== ''
export const person = (sim: Sim, a: Agent, stories: Stories, panic: boolean): Card => {
  const seed = a.id * 7 + 3
  // Two in five have heard the latest of a story that goes on.
  const saga = panic ? null : stories.regular(seed)
  const said = saga
    ? `${saga.title} told me. ${saga.text}`
    : citizen(seed, panic, panic ? null : stories.local(Math.random()), stories.again(`p${a.id}`)).text
  const hours = `${clock(a.start)} to ${clock(a.end)}`
  return {
    icon: face(a),
    title: named(a.id, a.house),
    sub: `${cap(a.title)}, ${a.age}`,
    text: said,
    follow: true,
    lives: `Lives at ${sim.name(a.home)}`,
    works:
      a.job >= 0
        ? `${a.role === 'pupil' ? 'Goes to' : a.role === 'student' ? 'Studies at' : 'Works at'} ${sim.name(a.job)}, ${hours}`
        : a.role === 'worker'
          ? `Works from home, ${hours}`
          : a.role === 'retired'
            ? 'Retired'
            : '',
    live: () => {
      const t = sim.tell(a)
      return has(t.to)
        ? `${t.now}. ${has(t.from) ? `Left ${t.from} at ${t.left ?? ''}` : `Set off at ${t.left ?? ''}`}${has(t.why) ? `: ${t.why}` : ''}`
        : t.now
    },
    aside: () => {
      const w = sim.way(a)
      const it = a.trip?.item ?? a.now
      const to = it.at === a.home || it.at < 0 ? '' : sim.name(it.at)
      if (w) {
        const q = to
          ? ON[w]
          : w === 'walk' && a.trip?.to === a.home
            ? (['home', /^Going home/] as const)
            : w === 'dog' || w === 'jog'
              ? ON[w]
              : undefined
        const l = a.trip?.legs[0]
        const halt = (w === 'waitbus' || w === 'waittrain') && l && 'from' in l ? sim.map.stops[l.from]?.name : ''
        return q ? joke(q[0], q[1], [halt, to].find(has) ?? 'the block', '', seed) : ''
      }
      const [word, ok] = AT[it.what]
      return joke(word, ok ?? STILL, it.what === 'sleep' ? sim.name(a.home) : to || 'the park', '', seed)
    },
    day: () => sim.tell(a).plan,
  }
}

/** What stands somewhere, and whether anybody is in. */
export const building = (sim: Sim, b: number, stories: Stories, name?: string, cliff = false): Card => {
  const B = sim.map.buildings[b]!
  const times = stories.again(`b${b}`)
  const id = dice(b)
  const card = name
    ? landmark(name, times)
    : B.use === 'home'
      ? home(id, B.name, cliff, times)
      : B.use === 'office'
        ? office(id, B.name, times)
        : B.use === 'shop'
          ? shop(id, B.name, times)
          : place(B.use, id, B.name, times)
  return {
    ...card,
    live: () => {
      const n = sim.inside[b]
      const h = sim.hour
      if (B.use === 'home') {
        return (n ?? 0) !== 0 ? `${n ?? 0} at home${(sim.awake[b] ?? 0) !== 0 ? '' : ', all asleep'}` : 'Nobody in'
      }
      const event = sim.events.find((e) => e.at === b && e.day === sim.day && sim.now < e.to)
      const on = event
        ? ` ${cap(event.what)} ${sim.now > event.from ? 'going on now' : `today at ${clock(event.from)}`}.`
        : ''
      const today = opening(B, sim.weekday())
      if (today && h >= today.from && h < today.to) {
        return `Open until ${clock(today.to)}. ${n ?? 0} inside.${on}`
      }
      for (let d = 0; d < 7; d++) {
        const o = opening(B, sim.weekday(sim.day + d))
        if (o && (d !== 0 || h < o.from)) {
          return `Closed until ${d > 1 ? `${DAYS[sim.weekday(sim.day + d)]!} ` : ''}${clock(o.from)}. ${(n ?? 0) !== 0 ? `${n ?? 0} still in there.` : 'Nobody in.'}${on}`
        }
      }
      return (n ?? 0) !== 0 ? `${n ?? 0} inside` : 'Closed'
    },
  }
}
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** A vehicle, when nobody in it can be asked. */
export const vehicle = (sim: Sim, v: Vehicle): Card => {
  const c = driver(v.id, v.kind)
  if (v.kind === 'bus') {
    const line = sim.transit.lines.find((l) => l.buses.some((b) => b.v === v))
    const bus = line?.buses.find((b) => b.v === v)
    if (line && bus) {
      return {
        ...c,
        title: `Bus ${line.name}`,
        sub: c.title,
        live: () => {
          const n = line.stops.length
          const late = Math.round(bus.late)
          return `${bus.at ? `At ${line.stops[bus.g % n]!.name}` : `Next stop ${line.stops[bus.g % n]!.name}`}. ${bus.riders.length} on board, ${late > 2 ? `${late} minutes late` : 'on time'}`
        },
      }
    }
  }
  if (v.kind === 'taxi') {
    return {
      ...c,
      live: () =>
        v.state === 'parked'
          ? 'Waiting for a fare'
          : v.riders.length !== 0
            ? `Taking ${name(sim, v.riders[0]!)} ${where(sim, sim.people[v.riders[0]!]!)}`
            : 'On the way',
    }
  }
  const round = sim.rounds.find((r) => r.v === v)
  if (round) {
    return {
      ...c,
      title: { van: 'Delivery van', lorry: 'The garbage truck', ambulance: 'Ambulance' }[round.kind],
      sub: c.sub,
      live: () =>
        v.state === 'parked'
          ? round.kind === 'ambulance'
            ? 'Ready to go'
            : 'Done for the day, or not started'
          : round.kind === 'ambulance'
            ? v.siren
              ? 'On the way to somebody'
              : 'Going back'
            : round.i < round.calls.length || v.hold > sim.time
              ? `${round.kind === 'van' ? 'Delivery' : 'Bins'} ${round.i} of ${round.calls.length}`
              : 'Going back',
    }
  }
  const h = sim.houses[v.owner]
  if (v.use !== 'private' || !h) {
    return c
  }
  return {
    ...c,
    sub: `Belongs to the ${named(0, h.id).split(' ').slice(1).join(' ')} household`,
    live: () => (v.state === 'parked' ? (v.place === h.place ? 'Parked at home' : 'Parked') : 'On the road'),
  }
}
const name = (sim: Sim, i: number) => {
  const a = sim.people[i]
  return a ? named(a.id, a.house) : 'somebody'
}
const where = (sim: Sim, a: Agent) =>
  a.trip ? (a.trip.to === a.home ? 'home' : a.trip.to >= 0 ? `to ${sim.name(a.trip.to)}` : 'to the park') : 'somewhere'

/** News of the streets, from the streets. */
export const gossip = (sim: Sim): string | null => {
  const h = sim.hour
  const lines: Array<string> = []
  const about = sim.cars.list.filter((v) => v.state === 'lane' && v.kind !== 'bus').length
  const roads = new Map<number, number>()
  for (const v of sim.cars.list) {
    if (v.state === 'lane') {
      const r = sim.net.lanes[v.lane]!.lane.road
      roads.set(r, (roads.get(r) ?? 0) + 1)
    }
  }
  const [road, n] = [...roads].sort((a, b) => b[1] - a[1])[0] ?? [-1, 0]
  const street = sim.map.roads?.find((r) => r.id === road)?.name
  if (street && n > 5 && h > 6.5 && h < 10) {
    lines.push(`Rush hour: ${n} vehicles on ${street}, all of them “five minutes away”`)
  }
  if (street && n > 5 && h > 16 && h < 19.5) {
    lines.push(`Everyone goes home at once, on ${street}. Again`)
  }
  if (h > 12 && h < 13.6 && sim.people.some((a) => a.now.what === 'lunch')) {
    lines.push('Lunch: lines at every counter, sinks and bores')
  }
  if (h > 1 && h < 5) {
    lines.push(
      `${sim.people.filter((a) => a.now.what === 'sleep' && a.at >= 0).length} asleep. One tap dripping coolant. All hear it`,
    )
  }
  if (h > 7.6 && h < 8.7 && sim.weekday() < 5 && sim.map.buildings.some((b) => b.use === 'school')) {
    lines.push('School run in progress. Concentricity poor, volume excellent')
  }
  for (const e of sim.events) {
    if (e.day === sim.day && sim.now < e.from) {
      lines.push(
        `${cap(e.what)} at ${sim.name(e.at)}, ${clock(e.from)}. ${isStadium(sim.map.buildings[e.at]!) ? 'Leave the car at home' : 'Doors open to H7'}`,
      )
    }
  }
  const full = sim.transit.queue.findIndex((q) => q.length > 4)
  if (full >= 0) {
    lines.push(`${sim.transit.queue[full]!.length} waiting at ${sim.map.stops[full]!.name}. Tolerances tested`)
  }
  if (about === 0 && h < 5) {
    lines.push('Not one car moving. Somebody checks for feed hold')
  }
  return lines.length !== 0 ? lines[Math.floor(Math.random() * lines.length)]! : null
}
