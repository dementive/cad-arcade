/** How traffic lights change: how long each phase lasts, which one a bus or an ambulance asks for, and whether anybody is waiting. */
import { clamp } from './geom.ts'
import type { Cars } from './cars.ts'

export const phaseTime = (sim: Cars, j: number, p: number) => {
  const ph = sim.net.map.junctions[j]!.phases[p]!
  // A minute here is an hour's worth of patience on the clock, so the lights are quick.
  let long = 0
  if (ph.walks.length === 0) {
    for (const w of sim.beside_[j]![p]!) {
      if (sim.people.waiting(w) !== 0) {
        long = Math.max(long, sim.net.walks[w]!.t.length)
      }
    }
    return Math.max(clamp(ph.seconds, 3.5, 8), long !== 0 ? 1.2 + long / (1.75 * sim.M) : 0)
  }
  for (const w of ph.walks) {
    long = Math.max(long, sim.net.walks[w]?.t.length ?? 0)
  }
  return 2 + long / (1.5 * sim.M)
}

/** The phase that lets a bus or an ambulance through, or -1: the lights see them coming. */
export const special = (sim: Cars, j: number) => {
  const { net } = sim
  let bus = -1
  const phases = net.map.junctions[j]!.phases
  for (let p = 0; p < phases.length; p++) {
    for (const t of phases[p]!.turns) {
      for (const l of net.lanes[t]!.prev) {
        for (const v of sim.on[l]!) {
          if (v.route[0] !== t || v.hold > sim.time) {
            continue
          }
          if (v.siren) {
            return p
          }
          if (v.kind === 'bus' && net.lanes[l]!.stopAt - v.s < 9 * sim.M + v.v * 2.5) {
            bus = p
          }
        }
      }
    }
  }
  return bus
}

export const wanted = (sim: Cars, j: number, p: number) => {
  const { net } = sim
  const ph = net.map.junctions[j]!.phases[p]!
  for (const w of sim.beside_[j]![p]!) {
    if (sim.people.waiting(w) !== 0) {
      return true
    }
  }
  for (const t of ph.turns) {
    for (const l of net.lanes[t]!.prev) {
      const lane = net.lanes[l]!
      for (const v of sim.on[l]!) {
        if (v.route[0] === t && lane.stopAt - v.s < 14 * sim.M + v.v * 3) {
          return true
        }
      }
    }
  }
  return false
}

export const changeLights = (sim: Cars, dt: number) => {
  const { net } = sim
  for (let j = 0; j < sim.lights.length; j++) {
    const st = sim.lights[j]
    if (!st) {
      continue
    }
    st.t += dt
    const phases = net.map.junctions[j]!.phases
    if (st.stage === 1 && st.t > 2) {
      st.stage = 2
      st.t = 0
      continue
    }
    if (st.stage === 1 || (st.stage === 2 && st.t < 0.6)) {
      continue
    }
    // Whoever has waited longest is next, unless a bus or an ambulance is coming.
    if (st.stage === 0) {
      st.last[st.phase] = sim.time
    }
    let [next, old] = [-1, Infinity]
    for (let k = 0; k < phases.length; k++) {
      if (k !== st.phase && st.last[k]! < old && wanted(sim, j, k)) {
        next = k
        old = st.last[k]!
      }
    }
    const first = sim.time - old < 22 || next < 0 ? special(sim, j) : -1
    if (st.stage === 2) {
      st.phase = first >= 0 ? first : next >= 0 ? next : st.phase
      st.stage = 0
      st.t = 0
      continue
    }
    const long = phaseTime(sim, j, st.phase)
    const walks = phases[st.phase]!.walks.length > 0
    if (next < 0 && first < 0 && !walks) {
      continue
    }
    // Not so short that nobody gets away, bus or no bus.
    if (st.t < (walks ? long : wanted(sim, j, st.phase) ? 5 : 3)) {
      continue
    }
    if (first === st.phase && st.t < 14) {
      continue
    }
    if (st.t < long && (first < 0 || first === st.phase) && wanted(sim, j, st.phase)) {
      continue
    }
    if (next < 0 && (first < 0 || first === st.phase) && walks && !phases.some((p) => p.walks.length === 0)) {
      st.t = 0
      continue
    }
    st.stage = 1
    st.t = 0
  }
}
