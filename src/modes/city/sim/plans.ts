/** Plans a person's day: where they sleep, work, shop and go out, and when, from their job, age and household. */
import { or } from '../../../core/must.ts'
import { FLEX, isChurch, isHospital, isMuseum, type Item, type What } from './days.ts'
import { clamp, hash, inside, type Point, point } from './geom.ts'
// oxlint-disable-next-line import/no-cycle -- the Sim and its plans and trips are one machine, split over files for reading
import { type Sim, HOUR, type Agent } from './sim.ts'

const p_: Point = point()

/** Write down somebody's day, from three in the morning to three the next. */
export const planDay = (sim: Sim, a: Agent, day: number) => {
  const { dice } = sim
  sim.bill(day)
  const H = day * 24
  const [start, end] = [H + 3, H + 27]
  const dow = sim.weekday(day)
  const free = dow >= 5
  const items: Array<Item> = []
  const add = (what: What, at: number, from: number, to: number, spot = -1): Item => {
    const i: Item = { from, to, what, at, spot, with: [], led: -1, leave: from }
    items.push(i)
    return i
  }
  const house = sim.houses[a.house]!.people.map((i) => sim.people[i]!)
  const works = (d: number) => {
    if (a.role !== 'worker' && a.role !== 'pupil' && a.role !== 'student') {
      return false
    }
    const w = sim.weekday(d)
    if (a.job < 0) {
      return a.title === 'works from home' && w < 5
    }
    const use = sim.map.buildings[a.job]!.use
    if (a.role !== 'worker' || use === 'office' || use === 'school') {
      return w < 5
    }
    if (use === 'factory') {
      return w < 5 || (a.shift !== 'day' && w === 5 && a.id % 3 === 0)
    }
    // Everybody else gets two days off, not the same two.
    const off = a.id % 7
    return w !== off && w !== (off + 1) % 7
  }
  // Work, over midnight if need be.
  if (a.shift === 'night' && works(day - 1)) {
    add('work', a.job, start, H - 24 + a.end)
  }
  const on = works(day)
  // At home all day long? Out for a while in the middle of it.
  const noon = 10.2 + hash(a.id, day + 41) * 3.2
  if (on && a.job < 0) {
    add('remote', a.home, H + noon + 2.2, H + a.end)
    add('remote', a.home, H + a.start, H + noon)
  } else if (on) {
    add(
      a.role === 'pupil' ? 'school' : a.role === 'student' ? 'study' : 'work',
      a.job,
      H + a.start,
      Math.min(end, H + a.end),
    )
  }
  const work = on ? items[items.length - 1] : null
  let up = H + (free && a.shift !== 'early' ? Math.max(a.up, 8 + hash(a.id, day)) : a.up)
  if (a.shift === 'night') {
    up = H + (works(day - 1) ? 15 : 9)
  }
  if (on && work && a.shift !== 'night') {
    up = Math.min(up, work.from - Math.max(0.6, sim.trip(a, a.home, work.at, [], work.from, work.from - 0.05) + 0.45))
  }
  let bed = H + a.bed + (dow === 4 || dow === 5 ? 0.8 * a.social : 0)
  if (a.shift === 'night' && on) {
    bed = H + 48
  }
  up = Math.max(up, start)

  /** Is there time for it, going and coming back included? */
  const fits = (from: number, to: number, at: number) => {
    if (from < up + 0.2 || to > bed - 0.2) {
      return false
    }
    const go = at >= 0 ? sim.trip(a, a.home, at) : 0.6
    return items.every((q) => to + go < q.from + (q.at === at ? 1 : 0) || from - go > q.to)
  }
  const kids = house.filter((p) => p.role === 'pupil' && p.age < 10 && p.job >= 0)
  const adults = house.filter((p) => p.age >= 18)
  // Children to school and back, by whoever has the time.
  if (kids.length !== 0 && dow < 5) {
    const s = kids[0]!.job
    const can = adults.filter(
      (p) => p.role !== 'worker' || p.job < 0 || (p.shift === 'day' && p.start >= 8.75) || p.shift === 'late',
    )
    const by = can.sort((p, q) => or((p.role === 'worker' ? 1 : 0) - (q.role === 'worker' ? 1 : 0), p.id - q.id))[0]
    if (by === a) {
      const i = add('take', s, H + 8 + 33 / 60, H + 8 + 40 / 60)
      i.with = kids.filter((k) => k.job === s).map((k) => k.id)
      if (a.role === 'worker' && a.job >= 0 && work) {
        const min = i.to + sim.trip(a, s, a.job) + 0.1
        if (work.from < min) {
          work.from = min
        }
      }
      up = Math.min(up, H + 8.5 - sim.trip(a, a.home, s, [], 8.5) - 0.7)
    }
    const back = adults.filter((p) => p.role !== 'worker' || p.job < 0 || p.shift === 'early')[0]
    if (back === a) {
      const i = add('fetch', s, H + 15 + 18 / 60, H + 15 + 27 / 60)
      i.with = []
      const home = add('home', a.home, i.to, i.to + 0.6)
      home.with = kids.filter((k) => k.job === s).map((k) => k.id)
    }
    if (kids.includes(a) && work) {
      if (by) {
        work.led = by.id
      }
      if (back) {
        const h = add('home', a.home, H + 15 + 27 / 60, H + 16.1)
        h.led = back.id
        h.from = H + a.end
      }
    }
  }
  // Lunch round the corner from work.
  if (work && a.role === 'worker' && a.shift === 'day' && a.job >= 0 && hash(a.id, day + 40) < 0.65) {
    const from = H + 12 + hash(a.id, 9) * 0.9
    const at = sim.pick(['cafe', 'shop'], a.job, from, 0.42)
    if (at >= 0) {
      const go = sim.trip(a, a.job, at)
      const to = from + 0.45 + go
      const late = work.to
      work.to = from
      add('lunch', at, from, to)
      add('work', a.job, to + go + 0.05, late)
    }
  }
  // Days out of the house for those who do not work today.
  const about = (
    what: What,
    use: Array<string>,
    from: number,
    long: number,
    chance: number,
    ok?: (b: number) => boolean,
  ) => {
    if (!dice.chance(chance)) {
      return
    }
    const at = sim.pick(use, a.home, from, 0.95, ok)
    if (at >= 0 && fits(from, from + long, at)) {
      add(what, at, from, from + long)
    }
  }
  const outside = (what: What, from: number, long: number, chance: number) => {
    if (!dice.chance(chance) || sim.rain) {
      return null
    }
    const kind = what === 'play' ? 'play' : what === 'talk' ? 'talk' : 'bench'
    const home = sim.doorLoc(a.home)
    const t = sim.tree(home)
    let [best, top] = [-1, 55]
    for (let i = 0; i < 14 && sim.spots.length !== 0; i++) {
      const s = dice.pick(sim.spots)
      if (s.kind !== kind) {
        continue
      }
      const d = sim.net.far(s.link, s.linkS, t)
      if (d < top) {
        top = d
        best = s.id
      }
    }
    const walk = top / a.pace / HOUR
    if (
      best < 0 ||
      !items.every((q) => from + long + walk < q.from || from - walk * 0.2 > q.to) ||
      from < up ||
      from + long > bed
    ) {
      return null
    }
    return add(what, -1, from, from + long, best)
  }
  // The museum, and whatever else there is to see.
  if (!on && !work && a.age >= 10 && (free || a.role !== 'pupil') && hash(a.id, day * 7 + 5) < (free ? 0.24 : 0.14)) {
    const from = H + 10.6 + hash(a.id, day + 95) * 4.5
    const b = sim.map.buildings.filter((q) => isMuseum(q) && sim.reach(a.home, q.id) < 1.9).at(0)
    const l = sim.rain
      ? []
      : sim.seen().filter((q) => sim.net.far(q.loc.link, q.loc.s, sim.tree(sim.doorLoc(a.home))) / a.pace / HOUR < 1.4)
    if (b && (l.length === 0 || hash(a.id, day + 96) < 0.5)) {
      if (fits(from, from + 1.4, b.id)) {
        add('museum', b.id, from, from + 1.4)
      }
    } else if (l.length !== 0) {
      const q = l[Math.floor(hash(a.id, day + 97) * l.length)]!
      const w = sim.net.walks[q.loc.link]!
      // Side by side along the kerb, not on one another's feet.
      const s = clamp(q.loc.s + ((a.id % 29) - 14) * 0.075, 0.05, w.t.length - 0.05)
      w.t.at(s, p_)
      const side = or(Math.sign((q.x - p_.x) * -p_.dy + (q.y - p_.y) * p_.dx), 1)
      const deep = Math.max(0, w.link.width / 2 - 0.1)
      const roofed = (u: number) =>
        sim.map.buildings.some(
          (o) => Math.abs(o.z - p_.z) < 2 && inside(p_.x - p_.dy * u, p_.y + p_.dx * u, o.footprint),
        )
      const u = [-side * deep, side * deep, 0].find((v) => !roofed(v)) ?? 0
      const walk = sim.net.far(w.id, s, sim.tree(sim.doorLoc(a.home))) / a.pace / HOUR
      const loc = {
        link: w.id,
        s,
        x: p_.x - p_.dy * u,
        y: p_.y + p_.dx * u,
        z: p_.z,
        h: Math.atan2(q.y - p_.y, q.x - p_.x),
      }
      if (items.every((i) => from + 0.6 + walk < i.from || from - walk > i.to) && from > up && from + 1 < bed) {
        Object.assign(add('look', -1, from, from + 0.5), { loc, sight: q.name })
      }
    }
  }
  // Now and then a day out, somewhere at the other end of the line.
  if (!on && a.age >= 18 && !sim.rain && hash(a.id, day * 5 + 2) < (free ? 0.09 : 0.06)) {
    const there = sim.outings(a.home)
    const at = there[Math.floor(hash(a.id, day + 90) * there.length)] ?? -1
    const from = H + 11.5 + hash(a.id, day + 91) * 2.5
    if (at >= 0 && fits(from, from + 2.4, at)) {
      const use = sim.map.buildings[at]!.use
      add(use === 'cafe' || use === 'shop' ? use : 'visit', at, from, from + 2.4)
    }
  }
  for (const e of sim.events) {
    if (
      e.day === day &&
      a.age > 6 &&
      hash(a.id, day * 3 + 1) < Math.min(0.2, (sim.map.buildings[e.at]!.room * 0.8) / sim.people.length) &&
      sim.reach(a.home, e.at) < 1.7 &&
      fits(e.from - 0.2, e.to, e.at)
    ) {
      add(e.what, e.at, e.from - 0.12, e.to + dice.range(0.02, 0.2))
    }
  }
  if (a.age < 18 && a.role === 'pupil') {
    if (a.age >= 10 || free) {
      if (free) {
        outside('play', H + dice.range(10, 12), 1.2, 0.5)
      }
      outside('play', H + dice.range(16.3, 17), dice.range(0.8, 1.6), 0.45)
    }
    if (dow < 5) {
      about('club', ['fun', 'civic', 'school'], H + 17.5, 1.4, 0.16, (b) => !isHospital(sim.map.buildings[b]!))
    }
  } else if (a.role === 'retired' || a.role === 'home') {
    if (dow === 6) {
      const c = sim.map.buildings.filter(isChurch).sort((p, q) => sim.reach(a.home, p.id) - sim.reach(a.home, q.id))[0]
      if (
        c &&
        sim.reach(a.home, c.id) < 1.5 &&
        dice.chance(Math.min(0.4, (c.room * 1.6) / sim.people.length)) &&
        fits(H + 10, H + 11.2, c.id)
      ) {
        add('church', c.id, H + 10, H + 11.2)
      }
    }
    about('shop', ['shop'], H + dice.range(9.3, 11), dice.range(0.4, 0.9), 0.7)
    about('cafe', ['cafe'], H + dice.range(11, 15), 0.8, 0.42)
    about('shop', ['shop'], H + dice.range(12, 16.5), 0.4, 0.3)
    outside('bench', H + dice.range(11.5, 16), dice.range(0.6, 1.4), 0.6)
    outside('talk', H + dice.range(10, 17), dice.range(0.4, 0.8), 0.5)
    if (a.age > 60) {
      about('doctor', ['civic'], H + dice.int(9, 15), 0.5, 0.05, (b) => isHospital(sim.map.buildings[b]!))
    }
    about('visit', ['home'], H + dice.range(14, 18.5), 1.6, 0.18)
  } else {
    if (on && a.job < 0) {
      const at = H + noon + 0.4 + hash(a.id, day + 42) * 0.5
      const what = hash(a.id, day + 43)
      if (what < 0.35) {
        about('lunch', ['cafe', 'shop'], at, 0.5, 1)
      } else if (what < 0.62) {
        about('shop', ['shop'], at, 0.4, 1)
      } else if (what < 0.9) {
        outside(what < 0.78 ? 'bench' : 'talk', at, 0.7, 1)
      }
    }
    if (free && !on) {
      about('shop', ['shop'], H + dice.range(10, 15), dice.range(0.5, 1.2), 0.6)
      about('cafe', ['cafe'], H + dice.range(10.5, 16), 1, 0.4)
      outside(dice.chance(0.5) ? 'talk' : 'bench', H + dice.range(11, 17), dice.range(0.5, 1.2), 0.4)
    }
    if (a.role === 'student') {
      about('cafe', ['cafe'], H + dice.range(14, 17), 1.4, 0.4)
      outside('talk', H + dice.range(14, 18), 1, 0.3)
    }
    const done = work && a.shift === 'day' ? work.to : H + 17.5
    if (!free && a.shift === 'day') {
      about('shop', ['shop'], Math.max(done + 0.9, H + 17.2), 0.45, 0.28)
    }
  }
  if (a.age >= 18) {
    const gay = (dow >= 4 && dow < 6 ? 0.5 : 0.26) * (0.5 + a.social) * (a.role === 'retired' ? 0.5 : 1)
    const at = dice.range(18.8, 20.3)
    about(dice.chance(0.25) ? 'cinema' : 'pub', ['cafe', 'cafe', 'fun'], H + at, dice.range(1.4, 2.6), gay)
    about('club', ['fun', 'civic'], H + 19, 1.3, 0.08, (b) => !isHospital(sim.map.buildings[b]!))
    about('visit', ['home'], H + dice.range(18, 19.5), dice.range(1.5, 2.6), 0.09)
    for (const q of items) {
      if (q.what === 'cinema' && sim.map.buildings[q.at]!.use !== 'fun') {
        q.what = 'pub'
      }
    }
  }
  const alone = (what: What, from: number, long: number) => {
    if (
      items.every((q) => from + long + 0.15 < q.from - (q.what === 'work' ? 0.5 : 0) || from > q.to + 0.9) &&
      from + long < bed
    ) {
      add(what, a.home, from, from + long)
      up = Math.min(up, from - 0.3)
    }
  }
  // In the morning only if it leaves time to get to wherever they must be.
  const due = items.filter((q) => !FLEX.has(q.what) && q.from > up).sort((p, q) => p.from - q.from)[0]
  const spare = (at: number) =>
    !due || at + 1.1 < due.from - sim.trip(a, a.home, due.at, due.with, due.from, due.from - 0.05) - a.slack - 0.7
  const early = Math.max(start + 0.4, Math.min(up + 0.35, H + 8.3))
  if (a.dog) {
    if (spare(early)) {
      alone('dog', early, 1.1)
    }
    alone('dog', H + 20.6 + hash(a.id, 4), 1.1)
  }
  if (a.jogs && !sim.rain && dice.chance(0.6)) {
    const at = Math.max(start + 0.5, up + 0.2)
    alone('jog', dice.chance(0.5) && spare(at) ? at : H + 18.4, 1.1)
  }

  // The rest is home, and some of that is sleep.
  items.sort((p, q) => p.from - q.from)
  const plan: Array<Item> = []
  const home = (from: number, to: number) => {
    const cuts: Array<[number, number, What]> =
      a.shift === 'night' && works(day - 1)
        ? [
            [start, H + 8.2, 'home'],
            [H + 8.2, up, 'sleep'],
            [up, 1e9, 'home'],
          ]
        : [
            [-1e9, up, 'sleep'],
            [up, bed, 'home'],
            [bed, 1e9, 'sleep'],
          ]
    for (const [f, t, what] of cuts) {
      const [x, y] = [Math.max(from, f), Math.min(to, t)]
      if (y > x + 1e-6) {
        plan.push({ from: x, to: y, what, at: a.home, spot: -1, with: [], led: -1, leave: x })
      }
    }
  }
  let t = start
  for (const i of items) {
    if (i.to <= t + 0.01) {
      continue
    }
    if (i.from > t + 0.01) {
      const before = plan[plan.length - 1]
      // No point going home for a moment.
      const far =
        before && before.at >= 0 && before.at !== a.home && i.at >= 0
          ? sim.trip(a, before.at, a.home) + sim.trip(a, a.home, i.at) + 0.4
          : 0
      if (before && before.at !== a.home && before.at >= 0 && i.from - t < far && i.led < 0) {
        before.to = i.from
      } else {
        home(t, i.from)
      }
    } else {
      i.from = Math.max(i.from, t)
    }
    plan.push(i)
    t = i.to
  }
  if (t < end) {
    home(t, end)
  }
  if (plan.length === 0) {
    home(start, end)
  }
  // When to set off.
  plan.forEach((q, i) => {
    const before = plan[i - 1]
    q.leave = q.from
    if (
      before &&
      (before.what === 'school' || before.what === 'match' || before.what === 'concert' || before.what === 'church') &&
      before.with.length === 0 &&
      q.led < 0
    ) {
      q.leave += hash(a.id, day + 70) * 0.35
    }
    if (!before || (q.at === before.at && q.at >= 0) || FLEX.has(q.what)) {
      return
    }
    const from = before.at >= 0 ? before.at : a.home
    const go =
      q.from -
      sim.trip(a, from, q.at, q.with, q.from, q.from - 0.05) -
      a.slack -
      (q.what === 'match' || q.what === 'concert'
        ? 0.2 + hash(a.id, 8) * 0.5
        : q.what === 'school'
          ? 0.16 + hash(a.house, 8) * 0.5
          : 0.2 + hash(a.id, 8) * 0.13)
    // Up earlier, then.
    const bed = plan[i - 2]
    if (go < before.from + 0.3 && before.what === 'home' && bed?.what === 'sleep') {
      before.from = before.leave = bed.to = Math.max(bed.from + 0.02, go - 0.3)
    }
    q.leave = Math.max(before.from + 0.02, go)
  })
  a.plan = plan
  a.day = day
}
