/** Taxis: finding a free one, ordering it to a door, and the ride itself. */
import { must } from '../../../core/must.ts'
import type { Vehicle } from './cars.ts'
import type { Sim, Agent, Ride } from './sim.ts'

export const freeTaxi = (sim: Sim, at: { x: number; y: number }) => {
  let [best, top] = [null as Vehicle | null, Infinity]
  for (const v of sim.taxis) {
    if (v.state !== 'parked' || sim.rides.some((r) => r.v === v)) {
      continue
    }
    const d = Math.hypot(v.x - at.x, v.y - at.y)
    if (d < top) {
      top = d
      best = v
    }
  }
  return best
}

/** Ring for one before going out. */
export const order = (sim: Sim, a: Agent, fromB: number, toB: number) => {
  const [from, to] = [sim.kerbOf(fromB), sim.kerbOf(toB)]
  const v = from === null ? null : freeTaxi(sim, from.at)
  if (v === null || from === null || to === null) {
    return false
  }
  const r: Ride = { v, a, state: 'come', t: 0, pick: from, drop: to, place: must(sim.ranks.get(v.id)) }
  if (
    !sim.cars.send(v, { lane: from.lane, s: from.s, kind: 'kerb', place: -1 }, () => {
      r.state = 'here'
      r.t = 0
      v.hold = Infinity
    })
  ) {
    return false
  }
  sim.rides.push(r)
  return true
}

export const callTaxi = (sim: Sim, a: Agent) => {
  if (!sim.rides.some((r) => r.a === a && r.state !== 'back')) {
    sim.instead(a)
  }
}

export const ride = (sim: Sim, dt: number) => {
  for (const r of sim.rides) {
    r.t += dt
    const { v, a } = r
    if (r.state === 'here' && r.t > 40 && a.trip?.legs[0]?.kind !== 'taxi') {
      v.hold = 0
      r.state = 'back'
    }
    if (r.state === 'here' && r.t > 0.5 && a.w && a.trip?.legs[0]?.kind === 'taxi') {
      r.state = 'go'
      const d = sim.carDoor(v, 0)
      sim.board(a, d.x, d.y, d.z, () => {
        sim.gone(a)
        a.on = { kind: 'car', v }
        v.riders = [a.id]
        v.hold = sim.time + 1
        const home = () => {
          v.hold = sim.time + 2.5
          v.riders = []
          const d2 = sim.carDoor(v, 0)
          sim.alight(a, d2.x, d2.y, d2.z, d2.h)
          r.state = 'back'
        }
        if (
          !sim.cars.send(v, { ...r.drop, kind: 'kerb', place: -1 }, () => {
            v.hold = Infinity
            home()
          })
        ) {
          home()
        }
      })
    }
    if (r.state === 'back') {
      const g = sim.goalAt(r.place, v)
      if (g && sim.cars.send(v, g, () => {})) {
        sim.cars.parked[r.place] = v.id
        r.t = -1e9
      } else if (r.t > 0) {
        sim.odd('taxi lost')
      }
    }
  }
  sim.rides = sim.rides.filter((r) => r.t > -1e8)
}
