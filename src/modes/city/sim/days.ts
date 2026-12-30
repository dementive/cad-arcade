/** The people, households and activities of the simulation, and the opening hours of places. */
import type { Steps } from '../plan/pace.ts'
import type { Building, StreetMap } from '../streets/streetmap.ts'
import { clamp, type Dice } from './geom.ts'

/** What somebody can be at. The wording lives in `say.ts`. */
export type What =
  | 'sleep'
  | 'home'
  | 'work'
  | 'remote'
  | 'school'
  | 'lunch'
  | 'shop'
  | 'cafe'
  | 'pub'
  | 'cinema'
  | 'visit'
  | 'match'
  | 'concert'
  | 'church'
  | 'club'
  | 'bench'
  | 'play'
  | 'talk'
  | 'dog'
  | 'jog'
  | 'take'
  | 'fetch'
  | 'study'
  | 'watch'
  | 'doctor'
  | 'museum'
  | 'look'
export type Role = 'worker' | 'pupil' | 'student' | 'retired' | 'home'

export interface Loc {
  link: number
  s: number
  x: number
  y: number
  z: number
}
export interface Item {
  /** Clock hours since the very first midnight. */
  from: number
  to: number
  what: What
  /** A building, or -1 when it is out of doors. */
  at: number
  spot: number
  /** Who comes along; and who is taking me, or -1. */
  with: Array<number>
  led: number
  /** When to set off, worked out from the way there. */
  leave: number
  /** What there is to see there, when it is not a building. */
  sight?: string | undefined
  /** Where they stand, when it is not a place that is counted. */
  loc?: (Loc & { h: number }) | undefined
}
export interface Person {
  id: number
  age: number
  role: Role
  home: number
  house: number
  job: number
  /** Hours of work: start, end; and a number for the shift pattern. */
  start: number
  end: number
  shift: 'day' | 'early' | 'late' | 'night'
  title: string
  drives: boolean
  cycles: boolean
  dog: boolean
  jogs: boolean
  /** How much they like company, 0 to 1. */
  social: number
  up: number
  bed: number
  pace: number
  side: number
  plan: Array<Item>
  k: number
  day: number
  /** Extra time they have learnt to allow, in hours. */
  slack: number
}
export interface House {
  id: number
  home: number
  people: Array<number>
  kind: 'family' | 'couple' | 'single' | 'students' | 'retired'
  car: number
  place: number
}

export interface Opening {
  from: number
  to: number
}
/** When a building is open to visitors. */
export const opening = (b: Building, dow: number): Opening | null => {
  const n = b.name.toLowerCase()
  if (b.use === 'shop') {
    return /baker/.test(n)
      ? { from: 7, to: 16 }
      : dow === 6
        ? { from: 10, to: 16 }
        : { from: 9, to: 18.5 + (b.id % 4) * 0.5 }
  }
  if (b.use === 'cafe') {
    return { from: 7.5, to: 23 }
  }
  if (b.use === 'fun') {
    return { from: 10, to: 23 }
  }
  if (b.use === 'office' || b.use === 'factory') {
    return dow < 5 ? { from: 8, to: 18 } : null
  }
  if (b.use === 'school') {
    return dow < 5 ? { from: 8, to: 17.5 } : null
  }
  if (isMuseum(b)) {
    return { from: 10, to: 18 }
  }
  if (b.use === 'civic') {
    return { from: 8, to: 21 }
  }
  return { from: 0, to: 24 }
}
export const isHospital = (b: Building) => /hospital|clinic|infirmary/i.test(b.name)
export const isMuseum = (b: Building) => /museum/i.test(b.name)
export const isChurch = (b: Building) => /church|chapel|cathedral|temple|minster|abbey/i.test(b.name)
export const isStadium = (b: Building) => /stadium|arena|ground|bowl|colosseum/i.test(b.name)

/** Hours of work that fit the building. */
const hours = (b: Building, dice: Dice): Pick<Person, 'start' | 'end' | 'shift' | 'title'> => {
  const n = b.name.toLowerCase()
  const q = (h: number) => h + dice.int(0, 3) * 0.25
  const shifts = (a: string): Pick<Person, 'start' | 'end' | 'shift' | 'title'> => {
    const d = dice.next()
    return d < 0.42
      ? { start: 6, end: 14, shift: 'early', title: a }
      : d < 0.8
        ? { start: 14, end: 22, shift: 'late', title: a }
        : { start: 22, end: 30, shift: 'night', title: a }
  }
  switch (b.use) {
    case 'shop':
      return /baker/.test(n)
        ? dice.chance(0.6)
          ? { start: 4.5, end: 12.5, shift: 'early', title: 'baker' }
          : { start: 6.75, end: 15, shift: 'day', title: 'shop assistant' }
        : {
            start: 8.75,
            end: dice.chance(0.5) ? 17.5 : 18.75,
            shift: 'day',
            title: dice.chance(0.3) ? 'shopkeeper' : 'shop assistant',
          }
    case 'cafe':
      return dice.chance(0.55)
        ? { start: 7, end: 15, shift: 'early', title: 'barista' }
        : { start: 15, end: 23.25, shift: 'late', title: dice.chance(0.4) ? 'cook' : 'waiter' }
    case 'school':
      return { start: 8, end: 16.25, shift: 'day', title: 'teacher' }
    case 'factory':
      return dice.chance(0.35) ? { start: q(8), end: q(16.5), shift: 'day', title: 'engineer' } : shifts('machinist')
    case 'civic':
      return isMuseum(b)
        ? { start: 9.5, end: 18.25, shift: 'day', title: 'museum attendant' }
        : isHospital(b)
          ? dice.chance(0.5)
            ? { start: 7, end: 19, shift: 'early', title: 'nurse' }
            : dice.chance(0.5)
              ? { start: 19, end: 31, shift: 'night', title: 'nurse' }
              : { start: q(8), end: q(17), shift: 'day', title: 'doctor' }
          : isChurch(b)
            ? { start: 9, end: 17, shift: 'day', title: 'verger' }
            : { start: q(8.25), end: q(16.75), shift: 'day', title: 'clerk' }
    case 'fun':
      return dice.chance(0.4)
        ? { start: 9.5, end: 17.5, shift: 'day', title: 'caretaker' }
        : { start: 15, end: 23.25, shift: 'late', title: 'usher' }
    case 'farm':
      return { start: 5.5, end: 14, shift: 'early', title: 'farmer' }
    case 'station':
      return shifts('station guard')
    case 'home':
    case 'office': {
      const at = 7.5 + dice.int(0, 8) * 0.25
      return { start: at, end: at + 8.5, shift: 'day', title: 'office worker' }
    }
  }
}
/** How many work in a building. */
const jobs = (b: Building) =>
  ({
    office: Math.round(b.room * 0.95),
    shop: clamp(Math.round(b.room / 3), 2, 9),
    cafe: clamp(Math.round(b.room / 4), 2, 8),
    school: Math.round(clamp(b.room / 14, 3, 30)),
    factory: Math.round(b.room * 1.2),
    civic: isHospital(b)
      ? Math.round(Math.max(b.room, 24) * 0.9)
      : isChurch(b)
        ? 2
        : clamp(Math.round(b.room * 0.6), 3, 60),
    fun: clamp(Math.round(b.room / 16), 3, 24),
    farm: clamp(b.room, 1, 4),
    station: 5,
    home: 0,
  })[b.use]

/** Six stops called Gauge Row are no help to a passenger: each is called after what it stands by, and lettered if need be. */
export function* signpost(map: StreetMap): Steps {
  const same = (n: string) => map.stops.filter((s) => s.name === n)
  for (const n of new Set(map.stops.map((s) => s.name))) {
    const l = same(n)
    if (l.length < 2) {
      continue
    }
    for (const s of l) {
      yield
      const w = map.walks[s.link]?.path.pts
      if (!w) {
        continue
      }
      const [x, y, z] = w[w.length >> 1]!
      const d = (b: Building) =>
        Math.hypot(b.door.x - x, b.door.y - y) + Math.abs(b.door.z - z) * 4 - (/^\d/.test(b.name) ? 0 : 6)
      const near = map.buildings
        .map((b) => ({ d: d(b), name: b.name.replace(/^\d+\w?\s+/, '') }))
        .filter((b) => b.name !== n && b.d < 16)
        .sort((a, b) => a.d - b.d)[0]
      if (near) {
        s.name = `${n} by ${near.name}`
      }
    }
  }
  for (const n of new Set(map.stops.map((s) => s.name))) {
    const l = same(n)
    if (l.length > 1) {
      l.forEach((s, i) => {
        s.name = `${n}, stop ${String.fromCharCode(65 + i)}`
      })
    }
  }
}

/**
 * A town needs somewhere to learn, to work, to be mended and to go out. Where the plan of a small one leaves something
 * out, the biggest blocks take it on: nothing is built, a few front doors just lead to something else.
 */
export function* provide(map: StreetMap): Steps {
  const of = (u: Building['use']) => map.buildings.filter((b) => b.use === u)
  const people = of('home').reduce((n, b) => n + b.room, 0)
  if (people < 150) {
    return
  }
  const street = (b: Building) => b.name.replace(/^\d+\w?\s+/, '')
  const mid = map.buildings.reduce(
    (m, b) => [m[0]! + b.door.x / map.buildings.length, m[1]! + b.door.y / map.buildings.length],
    [0, 0],
  )
  const far = (b: Building) => Math.hypot(b.door.x - mid[0]!, b.door.y - mid[1]!)
  const taken = new Set<string>()
  /** The biggest that will do, not all in one street. */
  const apart = (b: Building, u: Building['use']) =>
    Math.min(60, ...of(u).map((q) => Math.hypot(b.door.x - q.door.x, b.door.y - q.door.y) + Math.abs(b.z - q.z) * 4))
  const pick = (from: Array<Building>, near = 0) => {
    const b =
      from.filter((q) => !taken.has(street(q))).sort((a, c) => c.room - near * far(c) - (a.room - near * far(a)))[0] ??
      from.sort((a, c) => c.room - a.room)[0]
    if (b) {
      taken.add(street(b))
    }
    return b
  }
  const blocks = () => {
    const l = of('home')
    const big = l.filter((b) => b.room >= 6)
    return big.length > l.length * 0.12 ? big : l.filter((b) => b.room > 2)
  }
  const spare = () => (of('office').length > 5 ? of('office') : blocks())
  const turn = (b: Building | undefined, use: Building['use'], name: string, room: number) => {
    if (b) {
      b.use = use
      b.name = name
      b.room = Math.round(room)
    }
  }
  if (of('school').length === 0) {
    const n = 1 + Math.floor(people / 550)
    for (let i = 0; i < n; i++) {
      yield
      const b =
        i !== 0
          ? spare().sort((a, c) => apart(c, 'school') + c.room * 0.3 - apart(a, 'school') - a.room * 0.3)[0]
          : pick(spare(), 0.3)
      turn(b, 'school', `${b ? street(b) : ''} School`, (people * 0.24) / n + 20)
    }
  }
  if (people > 300 && of('civic').length === 0) {
    const b = pick(spare(), 0.3)
    turn(b, 'civic', `${b ? street(b) : ''} Clinic`, 30)
  }
  if (of('fun').length === 0) {
    const b = pick(of('shop').length > 6 ? of('shop') : spare(), 0.3)
    turn(b, 'fun', `${b ? street(b) : ''} Picture House`, 70)
  }
  if (of('factory').length === 0) {
    for (let i = 0; i < 1 + Math.floor(people / 1500); i++) {
      yield
      const b = pick(spare(), -0.5)
      turn(b, 'factory', `${b ? street(b) : ''} Machine Works`, 34)
    }
  }
  const most = of('home').length * 0.22
  for (let i = 0; i < most; i++) {
    yield
    if (map.buildings.reduce((n, b) => n + jobs(b), 0) > of('home').reduce((n, b) => n + b.room, 0) * 0.42) {
      break
    }
    const b = blocks().sort((a, c) => c.room + 0.5 * apart(c, 'office') - (a.room + 0.5 * apart(a, 'office')))[0]
    if (!b) {
      break
    }
    turn(b, 'office', b.name, Math.max(9, b.room * 2.2))
  }
}

export interface Town {
  people: Array<Person>
  houses: Array<House>
}

/** Who lives where, with whom, and what they do. `reach` guesses the time between two buildings, in hours. */
export function* settle(
  map: StreetMap,
  dice: Dice,
  reach: (a: number, b: number, car: boolean) => number,
  mode: (a: number, b: number) => string,
  most: number,
): Steps<Town> {
  const people: Array<Person> = []
  const houses: Array<House> = []
  const homes = map.buildings.filter((b) => b.use === 'home' && b.room > 0)
  const total = homes.reduce((n, b) => n + b.room, 0)
  const share = Math.min(1, most / Math.max(1, total))
  const add = (home: number, house: number, age: number, role: Role): Person => {
    const p: Person = {
      id: people.length,
      age,
      role,
      home,
      house,
      job: -1,
      start: 0,
      end: 0,
      shift: 'day',
      title: role === 'pupil' ? 'pupil' : role === 'retired' ? 'retired' : role === 'student' ? 'student' : 'at home',
      drives: age >= 18 && dice.chance(age > 70 ? 0.55 : 0.85),
      cycles: age > 11 && age < 62 && dice.chance(role === 'student' ? 0.3 : 0.09),
      dog: false,
      jogs: age > 16 && age < 60 && dice.chance(0.09),
      social: dice.next(),
      up: 7,
      bed: 23,
      pace: 0,
      side: dice.range(0.25, 0.95),
      plan: [],
      k: 0,
      day: -1,
      slack: 0,
    }
    // Children and the old take their time.
    p.pace = clamp((age < 10 ? 1.55 : age > 70 ? 1.35 : 1.8) + dice.bell() * 0.35, 1.1, 2.3)
    people.push(p)
    houses[house]!.people.push(p.id)
    return p
  }
  for (const b of homes) {
    yield
    let room = Math.max(1, Math.round(b.room * share))
    while (room > 0) {
      const d = dice.next()
      const id = houses.length
      const kind: House['kind'] =
        room >= 3 && d < 0.4
          ? 'family'
          : room >= 3 && d < 0.47
            ? 'students'
            : room >= 2 && d < 0.72
              ? 'couple'
              : d < 0.85
                ? 'retired'
                : 'single'
      const h: House = { id, home: b.id, people: [], kind, car: -1, place: -1 }
      houses.push(h)
      if (kind === 'family') {
        const age = dice.int(29, 48)
        const two = room >= 4 && dice.chance(0.85)
        add(b.id, id, age, dice.chance(0.9) ? 'worker' : 'home')
        if (two) {
          add(b.id, id, age + dice.int(-4, 4), dice.chance(0.62) ? 'worker' : 'home')
        }
        const kids = Math.min(room - (two ? 2 : 1), dice.int(1, 3))
        for (let i = 0; i < kids; i++) {
          add(b.id, id, clamp(dice.int(5, 16), 5, age - 20), 'pupil')
        }
        room -= h.people.length
      } else if (kind === 'students') {
        const n = Math.min(room, dice.int(2, 4))
        for (let i = 0; i < n; i++) {
          add(b.id, id, dice.int(18, 24), dice.chance(0.8) ? 'student' : 'worker')
        }
        room -= n
      } else if (kind === 'couple') {
        const age = dice.int(23, 63)
        add(b.id, id, age, 'worker')
        add(b.id, id, clamp(age + dice.int(-6, 6), 20, 70), dice.chance(0.8) ? 'worker' : 'home')
        room -= 2
      } else if (kind === 'retired') {
        const n = room >= 2 && dice.chance(0.55) ? 2 : 1
        for (let i = 0; i < n; i++) {
          add(b.id, id, dice.int(65, 86), 'retired')
        }
        room -= n
      } else {
        add(b.id, id, dice.int(22, 60), 'worker')
        room--
      }
      if (dice.chance(0.2)) {
        const p = h.people.map((q) => people[q]!).filter((q) => q.age > 13)
        if (p.length !== 0) {
          dice.pick(p).dog = true
        }
      }
    }
  }
  // Schools first: everybody the right age goes to the nearest with a desk left.
  // A town with more people than desks squeezes a few more in, up to twice and a half as many.
  const posts = map.buildings.map(jobs)
  const more = clamp(
    (people.filter((p) => p.role === 'worker').length * 0.8) /
      Math.max(
        1,
        posts.reduce((n, q) => n + q, 0),
      ),
    1,
    2.5,
  )
  const left = posts.map((n) => Math.round(n * more))
  const desks = map.buildings.map((b) => (b.use === 'school' ? Math.max(b.room, 30) : 0))
  const schools = map.buildings.filter((b) => b.use === 'school')
  const colleges = map.buildings.filter(
    (b) => b.use === 'school' || (b.use === 'civic' && !isHospital(b) && !isChurch(b)),
  )
  for (const p of people) {
    yield
    if (p.role === 'pupil') {
      const s =
        schools
          .filter((b) => desks[b.id]! > 0)
          .sort((a, b) => reach(p.home, a.id, false) - reach(p.home, b.id, false))[0] ?? schools[0]
      if (s && reach(p.home, s.id, false) < 1.75) {
        p.job = s.id
        desks[s.id]!--
        p.start = 8 + 40 / 60
        p.end = 15 + 20 / 60
      } else {
        p.role = 'home'
        p.title = 'taught at home'
      }
      p.up = 7
      p.bed = p.age < 11 ? 20.5 : 22
    } else if (p.role === 'student') {
      const s =
        colleges.length !== 0
          ? [0, 1, 2, 3]
              .map(() => dice.pick(colleges))
              .reduce((a, b) => (reach(p.home, b.id, false) < reach(p.home, a.id, false) ? b : a))
          : null
      if (s && reach(p.home, s.id, false) < 1.6) {
        p.job = s.id
        p.start = dice.int(9, 11)
        p.end = p.start + dice.int(3, 5)
      }
      p.up = 8.5
      p.bed = 24.5
    } else if (p.role === 'retired') {
      p.up = dice.range(6, 7.5)
      p.bed = dice.range(21.3, 22.7)
    }
  }
  // Work: a handful of openings, and the nearer the better.
  const places = map.buildings.filter((b) => left[b.id]! > 0).map((b) => b.id)
  // Those who must be there are found first, so that nothing runs without staff.
  const need = places.flatMap((b) =>
    Array.from(
      {
        length: Math.min(
          left[b]!,
          map.buildings[b]!.use === 'office' ? 1 : map.buildings[b]!.use === 'factory' ? 6 : 2,
        ),
      },
      () => b,
    ),
  )
  const workers = people.filter((p) => p.role === 'worker')
  // Work round the corner, for most.
  const close = new Map<number, Array<number>>()
  const nearby = (home: number) => {
    let l = close.get(home)
    if (!l) {
      const h = map.buildings[home]!
      l = [...places]
        .sort((a, b) => {
          const d = (i: number) => {
            const q = map.buildings[i]!
            return Math.hypot(q.door.x - h.door.x, q.door.y - h.door.y) + Math.abs(q.z - h.z) * 3
          }
          return d(a) - d(b)
        })
        .slice(0, 26)
      close.set(home, l)
    }
    return l
  }
  for (let i = workers.length - 1; i > 0; i--) {
    const j = dice.int(0, i)
    ;[workers[i], workers[j]] = [workers[j]!, workers[i]!]
  }
  // The openings that must be filled go to those who work round the corner; whoever rides chooses after them.
  workers.sort((a, b) => +(a.id % 10 > 5) - +(b.id % 10 > 5))
  for (const p of workers) {
    yield
    const tries =
      need.length !== 0
        ? need.splice(0, 3)
        : Array.from({ length: p.id % 10 > 5 ? 40 : 16 }, () =>
            places.length !== 0 ? dice.pick(p.id % 10 > 5 || dice.chance(0.25) ? places : nearby(p.home)) : -1,
          )
    const wheels = p.drives && p.id % 5 < 2
    // Some live by the station or the bus stop because they work at the other end of the line.
    const line = need.length === 0 && p.id % 10 > 5
    let [best, top] = [-1, Infinity]
    for (const b of tries) {
      if (b < 0 || left[b]! <= 0) {
        continue
      }
      const d =
        reach(p.home, b, wheels) + dice.range(0, 0.35) - (line ? ({ train: 2, bus: 1.4 }[mode(p.home, b)] ?? 0) : 0)
      if (d < top) {
        top = d
        best = b
      }
    }
    for (const b of tries) {
      if (b !== best && need.length !== 0) {
        need.push(b)
      }
    }
    if (best < 0) {
      best = nearby(p.home).find((b) => left[b]! > 0) ?? -1
    }
    if (best < 0 || reach(p.home, best, wheels) > (line ? 2.4 : 1.9)) {
      p.title = 'works from home'
      p.start = 9
      p.end = 17
      p.up = 7.5
      p.bed = 23
      continue
    }
    p.job = best
    left[best]!--
    Object.assign(p, hours(map.buildings[best]!, dice))
    p.up = (p.start % 24) - dice.range(0.7, 1.1)
    p.bed = p.shift === 'night' ? (p.end % 24) + 1.6 : clamp(p.up + 24 - 7.6 + dice.bell() * 0.7, 20, 24.6)
  }
  return { people, houses }
}

/** Activities that can move around in the day, unlike work, school and anything with a fixed time. */
export const FLEX: ReadonlySet<What> = new Set([
  'home',
  'sleep',
  'remote',
  'shop',
  'cafe',
  'pub',
  'lunch',
  'visit',
  'bench',
  'play',
  'talk',
  'dog',
  'jog',
  'watch',
  'museum',
  'look',
])
