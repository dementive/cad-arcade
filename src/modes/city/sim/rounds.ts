/** The vans, bin lorries and ambulance: where they call on their rounds and how long they stay. */
import type { Sim, Round } from './sim.ts'

// -------------------------------------------------------------- vans, bins and the ambulance
export const errands = (sim: Sim, dt: number) => {
  const { map, dice } = sim
  for (const r of sim.rounds) {
    r.t += dt
    if (r.v.state !== 'parked' || r.i < r.calls.length) {
      r.t = 0
      continue
    }
    // Vans go out again after loading up, until the shops shut.
    const again = r.kind === 'van' && r.day === sim.day && r.t > 70 && sim.hour < 17 && sim.hour > r.from
    if ((r.day >= sim.day && !again) || sim.hour < r.from) {
      continue
    }
    r.t = 0
    const dow = sim.weekday()
    r.day = sim.day
    if ((r.kind === 'lorry' && dow >= 5) || (r.kind === 'van' && dow === 6) || r.kind === 'ambulance') {
      continue
    }
    const list = map.buildings.filter((b) =>
      r.kind === 'van' ? b.use !== 'home' && b.use !== 'farm' : b.use === 'home',
    )
    if (list.length === 0) {
      continue
    }
    const from = dice.pick(list)
    const near = [...list].sort(
      (a, b) =>
        Math.hypot(a.door.x - from.door.x, a.door.y - from.door.y) -
        Math.hypot(b.door.x - from.door.x, b.door.y - from.door.y),
    )
    const calls: Array<{ lane: number; s: number }> = []
    for (let i = 0; i < near.length && calls.length < (r.kind === 'van' ? 5 : 11); i += r.kind === 'van' ? 2 : 3) {
      const k = sim.kerbOf(near[i]!.id)
      if (k && !calls.some((c) => c.lane === k.lane && Math.abs(c.s - k.s) < 1.5)) {
        calls.push(k)
      }
    }
    round(sim, r, calls)
  }
  if (dice.chance(dt / 300)) {
    const h = sim.people.length !== 0 ? dice.pick(sim.people) : null
    if (h !== null && h.at === h.home) {
      sim.emergency(h.at)
    }
  }
}

export const round = (sim: Sim, r: Round, calls: Array<{ lane: number; s: number }>) => {
  r.calls = calls
  r.i = 0
  const { cars } = sim
  const go = () => {
    if (r.i < r.calls.length) {
      const c = r.calls[r.i]!
      r.i++
      const s = Math.max(c.s, r.v.len + 0.2)
      if (
        !cars.send(r.v, { lane: c.lane, s, kind: 'kerb', place: -1 }, () => {
          r.v.hold = sim.time + r.hold * dice()
          go()
        })
      ) {
        go()
      }
      return
    }
    r.v.siren = false
    if (r.v.state === 'parked') {
      return
    }
    const g = sim.goalAt(r.home, r.v)
    if (g && cars.send(r.v, g, () => {})) {
      cars.parked[r.home] = r.v.id
    }
  }
  const dice = () => sim.dice.range(0.8, 1.3)
  go()
}
