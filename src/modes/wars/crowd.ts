import { must, or } from '../../core/must'
import { beats } from './roster'
import type { Sim, Unit } from './sim'
import { clamp } from './maths'

/*
 * How a crowd gets about. Everybody has a place to go to and a column to walk in. They keep their distance from
 * whoever is ahead the way traffic does, change column only when that gets them further and then stick with it for a
 * while, and never go faster sideways than feet can. Nobody is ever pushed out of the way by moving them: too close
 * is put right by a short, slow shuffle. A blow is something else: it throws people, and they throw those behind.
 */

/** Daylight between two friends. */
const GAP = 0.45
/** Half of the doorway of a shop. */
const DOOR = 5.3
/** Where people wait inside until the doorway is free. */
export const INSIDE = -7

/** Half the width there is for somebody this wide: the doorway first, then more and more of the road. */
const roomAt = (sim: Sim, u: Unit, s: number) => {
  const p = sim.prog(u.team, s)
  const all = Math.max(0.5, sim.lane.half(s) - u.k.r * 0.9)
  if (p > 8) {
    return all
  }
  const door = Math.max(0.3, DOOR - u.k.r)
  return p <= 0.5 ? door : door + ((all - door) * (p - 0.5)) / 7.5
}
/**
 * Throwers keep to the sides, two files on each, and leave the middle to whoever has to get to the front.
 * `n` counts them, so that the files fill up evenly.
 */
export const fileOf = (half: number, r: number, n: number) =>
  (half - r * 0.9 - (n % 4 > 1 ? r * 2 + GAP : 0)) * (n % 2 !== 0 ? 1 : -1)
/** How far apart two stand, middle to middle, when they touch. */
const touch = (u: Unit, o: Unit) => u.k.r + o.k.r
/**
 * A fighter and a thrower of the same team. Where there is no room to go round, the fighter walks on through and the
 * thrower gives way sideways (soft overlap between these two only). Enemies and the rest of a crowd still block.
 */
const pals = (u: Unit, o: Unit) =>
  u.team === o.team && ((u.k.shot ?? 0) === 0) !== ((o.k.shot ?? 0) === 0) && !u.k.fly && !o.k.fly
/** And one behind the other. Shoulders may brush; nobody waits for a shoulder. */
const apart = (u: Unit, o: Unit) => touch(u, o) + (u.team === o.team ? GAP : 0.15)
const BRUSH = 0.95
/** Not out of the door yet: nobody minds and nobody can hit it. */
export const hidden = (sim: Sim, u: Unit) => sim.prog(u.team, u.s) < -2.2

/** How far somebody could walk in the column at `c`, going `d`, before running into anybody. */
const free = (sim: Sim, u: Unit, c: number, d: number, look: number) => {
  let far = look
  for (const o of sim.units) {
    if (o === u || !o.alive || o.k.fly !== u.k.fly) {
      continue
    }
    const along = (o.s - u.s) * d
    if (along <= 0 || along > look + 10) {
      continue
    }
    const wide = apart(u, o)
    const off = Math.abs(o.t + o.gt * 0.35 - c)
    if (off >= touch(u, o) * BRUSH) {
      continue
    }
    far = Math.min(far, along - Math.sqrt(wide * wide - off * off) + Math.max(0, o.gs * d) * 0.9)
  }
  return far
}
/** Somebody stands next to `u`, between it and the column at `c`. */
const walled = (sim: Sim, u: Unit, c: number) => {
  for (const o of sim.units) {
    if (o === u || !o.alive || o.k.fly !== u.k.fly) {
      continue
    }
    const wide = touch(u, o) * 0.93
    if (Math.abs(o.s - u.s) > wide) {
      continue
    }
    if ((o.t - u.t) * (c - u.t) > 0 && Math.abs(o.t - u.t) < Math.abs(c - u.t) + wide * 0.8) {
      return true
    }
  }
  return false
}

/** A thrower of ours stands in that column somewhere ahead: a dead end for anybody who has to get to the front. */
const file = (sim: Sim, u: Unit, c: number, d: number) => {
  if ((u.k.shot ?? 0) !== 0 || u.k.fly || u.post) {
    return false
  }
  for (const o of sim.units) {
    if (o.team !== u.team || !o.alive || (o.k.shot ?? 0) === 0 || o.k.fly || o.state === 'walk') {
      continue
    }
    const along = (o.s - u.s) * d
    if (along > 0 && along < 34 && Math.abs(o.t - c) < touch(u, o) * BRUSH) {
      return true
    }
  }
  return false
}

/** Makes up its mind about a column. Not often, and not twice in a row. */
const choose = (sim: Sim, u: Unit, dt: number) => {
  if ((u.keep -= dt) > 0) {
    return
  }
  const d = or(Math.sign(u.goS - u.s), u.team !== 0 ? -1 : 1)
  const far = Math.abs(u.goS - u.s)
  const room = roomAt(sim, u, u.s + d * 4)
  const to = clamp(u.goT, -room, room)
  const look = Math.min(17, far)
  u.keep = 0.16
  const straight = free(sim, u, to, d, look)
  if (straight > look - 0.6 && !walled(sim, u, to) && !file(sim, u, to, d)) {
    u.lane = to
    return
  }
  const here = clamp(u.t, -room, room)
  const stay = free(sim, u, here, d, look)
  const dead = file(sim, u, here, d)
  let best = stay - Math.abs(here - to) * 0.12 + 1.6 - (dead ? 9 : 0)
  let lane = here
  for (let c = -room; c <= room + 0.01; c += Math.max(0.8, room / 11)) {
    if (Math.abs(c - here) < 0.8) {
      continue
    }
    const f = free(sim, u, c, d, look)
    if (f < stay + 1.5 - (dead ? 9 : 0) || f < 0.4) {
      continue
    }
    // Everybody passes on the same hand, so two who meet do not dance.
    const score =
      f -
      Math.abs(c - here) * 0.42 -
      Math.abs(c - to) * 0.12 +
      (Math.abs(c - u.lane) < 1.2 ? 1.5 : 0) +
      ((c - here) * d > 0 ? 0.4 : 0)
    if (score <= best || walled(sim, u, c) || file(sim, u, c, d)) {
      continue
    }
    best = score
    lane = c
  }
  u.lane = lane
  if (lane !== here) {
    u.keep = 0.55 + (u.id % 5) * 0.06
    // On the way down the road one column is as good as another: stay in it.
    if (!u.target && !u.post && (u.k.shot ?? 0) === 0) {
      u.home = u.goT = lane
    }
  }
}

/** Turns towards an angle as fast as a neck and two feet allow. */
export const face = (u: Unit, a: number, dt: number, quick = 9) => {
  const da = Math.atan2(Math.sin(a - u.face), Math.cos(a - u.face))
  const most = quick * dt
  u.face += clamp(da * Math.min(1, dt * 11), -most, most)
}

/** Feet: from where it wants to be to how fast it goes, smoothly, and never into anybody. */
export const steer = (sim: Sim, u: Unit, dt: number, k: number) => {
  const flung = Math.hypot(u.vs, u.vt) > 9 || u.stun > 0
  const pace = flung ? 0 : u.pace * k
  const ahead = u.team !== 0 ? -1 : 1
  let [vs, vt] = [0, 0]
  u.asked = Math.max(0, u.asked - dt)
  if (pace > 0) {
    choose(sim, u, dt)
    const ds = u.goS - u.s
    const d = or(Math.sign(ds), ahead)
    const dtt = u.lane - u.t
    let go = Math.abs(ds) < 0.3 ? 0 : Math.min(pace, Math.abs(ds) * 5)
    const side = pace * 0.62
    let [left, right] = [side, side]
    let block: Unit | null = null
    let [most, slip] = [0, 0]
    for (const o of sim.units) {
      if (o === u || !o.alive || o.k.fly !== u.k.fly) {
        continue
      }
      const along = (o.s - u.s) * d
      if (along > 22 || along < -10) {
        continue
      }
      const off = o.t - u.t
      if ((u.k.shot ?? 0) === 0 && pals(u, o)) {
        // Through a thrower of its own: slower the deeper it is in, and a little to the side it is not on.
        const deep = 1 - Math.hypot(along, off) / touch(u, o)
        if (deep > 0) {
          most = Math.max(most, deep)
          slip += (off > 0 || (off === 0 && u.t > 0) ? -1 : 1) * deep
        }
        continue
      }
      const wide = apart(u, o)
      const near = touch(u, o)
      const wideOff = Math.abs(off)
      if (wideOff < near * BRUSH && (along > 0 || (along === 0 && o.id < u.id))) {
        const v = Math.max(0, o.gs * d) + (along - Math.sqrt(wide * wide - off * off)) * 4.5
        if (v < go) {
          go = Math.max(0, v)
          block = o
        }
      }
      if (Math.abs(along) < near * 0.93) {
        const v = Math.max(0, (wideOff - Math.sqrt(near * near - along * along)) * 6)
        if (off > 0) {
          left = Math.min(left, v + Math.max(0, o.gt))
        } else {
          right = Math.min(right, v + Math.max(0, -o.gt))
        }
      }
    }
    // Waits for somebody who is not going anywhere: says so.
    if (block && block.team === u.team && go < pace * 0.3 && Math.abs(ds) > 2.5 && !u.waits) {
      u.stuck += dt
      if (u.stuck > 0.2) {
        block.asked = 0.3
        block.askT = u.lane
        block.askR = u.k.r
      }
      // Both have a place in the ranks and one stands in the way of the other: they trade, nobody has to squeeze by.
      if (
        u.stuck > 0.35 &&
        u.post &&
        block.post &&
        ((u.k.shot ?? 0) === 0) === ((block.k.shot ?? 0) === 0) &&
        Math.abs(u.k.r - block.k.r) < 2.5
      ) {
        ;[u.post, block.post] = [block.post, u.post]
        u.stuck = 0
        u.keep = block.keep = 0
      }
    } else {
      u.stuck = Math.max(0, u.stuck - dt * 1.5)
    }
    go *= 1 - 0.5 * Math.min(1, most)
    vs = d * go
    vt = Math.abs(dtt) < 0.35 ? 0 : clamp(dtt * 4.5, -right, left)
    // Creeping looks like shivering.
    if (Math.abs(vs) < 0.5) {
      vs = 0
    }
    if (slip !== 0) {
      vt = clamp(vt + clamp(slip, -1, 1) * pace * 0.45, -right, left)
    }
    if (Math.abs(vt) < 0.5) {
      vt = 0
    }
    const fast = Math.hypot(vs, vt)
    if (fast > pace) {
      vs *= pace / fast
      vt *= pace / fast
    }
  } else {
    u.stuck = Math.max(0, u.stuck - dt)
  }
  const push = (k * k * 85) / u.k.mass ** 0.45
  const ease = (now: number, to: number) =>
    now +
    clamp(
      to - now,
      -push * dt * (Math.abs(to) < Math.abs(now) ? 1.8 : 1),
      push * dt * (Math.abs(to) < Math.abs(now) ? 1.8 : 1),
    )
  u.gs = ease(u.gs, vs)
  u.gt = ease(u.gt, vt)
}

/** Asked to let somebody by. Steps to the side where there is room, or forward; true if it is on its way. */
export const makeWay = (sim: Sim, u: Unit, forward: boolean) => {
  if (u.asked <= 0 || u.keep > 0.4) {
    return u.asked > 0 && Math.abs(u.goT - u.t) > 0.5
  }
  const wide = u.k.r + u.askR + GAP + 0.3
  if (Math.abs(u.t - u.askT) >= wide) {
    return false
  }
  // Throwers stay in their file: whoever has to get by goes through the middle.
  if ((u.k.shot ?? 0) !== 0) {
    if (!forward || sim.prog(u.team, u.s) > sim.lead[u.team] - 9) {
      return false
    }
    u.goS = u.s + (u.team !== 0 ? -3 : 3)
    u.goT = u.home
    return true
  }
  const room = roomAt(sim, u, u.s)
  let best: number | null = null
  for (const side of [1, -1]) {
    const t = u.askT + side * wide
    if (Math.abs(t) > room || walled(sim, u, t)) {
      continue
    }
    if (best === null || Math.abs(t - u.t) < Math.abs(best - u.t)) {
      best = t
    }
  }
  if (best !== null) {
    u.goS = u.s
    u.goT = u.lane = u.home = best
    u.keep = 0.6
    return true
  }
  if (!forward) {
    return false
  }
  u.goS = u.s + (u.team !== 0 ? -4 : 4)
  u.goT = u.t
  return true
}

const ROUND = [0, 0.42, -0.42, 0.85, -0.85, 1.3, -1.3, 1.75, -1.75]
/** Would standing there be on top of a friend who is closer to it, or of another of theirs? */
const taken = (sim: Sim, u: Unit, s: number, t: number, way: number, v: Unit) => {
  for (const o of sim.units) {
    if (o === u || !o.alive || o.k.fly || o === v) {
      continue
    }
    if (o.team !== u.team) {
      if (Math.hypot(o.s - s, o.t - t) < u.k.r + o.k.r) {
        return true
      }
      continue
    }
    const there = o.spot && o.target?.alive ? o.target : null
    if (!there && o.state === 'walk' && !o.post) {
      continue
    }
    const [os, ot] = there ? [there.s + must(o.spot, 'spot').s, there.t + must(o.spot, 'spot').t] : [o.s, o.t]
    if (Math.hypot(os - s, ot - t) >= (u.k.r + o.k.r) * 1.03) {
      continue
    }
    if (!there || Math.hypot(os - o.s, ot - o.t) <= way + 3) {
      return true
    }
  }
  return false
}
/**
 * Somebody to fight and a free place to do it from. With everything round them taken there is still a target, but no
 * place: then it waits a row back and looks again in a moment.
 */
export const pickFight = (sim: Sim, u: Unit, sight: number) => {
  const d = u.team !== 0 ? -1 : 1
  const { reach } = u.k
  // Leaves the place in front of a big one that is on its way to the big one.
  let big: Unit | null = null
  if (u.k.role === 'cheap') {
    for (const o of sim.units) {
      if (
        o.team === u.team &&
        o.alive &&
        o.k.role === 'heavy' &&
        o.state === 'walk' &&
        (o.s - u.s) * d < 4 &&
        (o.s - u.s) * d > -24
      ) {
        big = o
      }
    }
  }
  let low = Infinity
  let next = Infinity
  let target: Unit | null = null
  let spot: Unit['spot'] = null
  let waiting: Unit | null = null
  for (const v of sim.units) {
    if (v.team === u.team || !v.alive || (v.k.fly && u.k.role === 'heavy') || hidden(sim, v)) {
      continue
    }
    const dist = Math.hypot(v.s - u.s, v.t - u.t)
    const gap = dist - v.k.r
    if (gap > sight) {
      continue
    }
    const like = beats(u.k.role, v.k.role) ? 0.8 : 1
    const extra = u.k.role === 'cheap' && v.k.fly ? 6 : 0
    if (gap <= reach) {
      const score = gap * like - 12 + extra + (v === u.target ? -2.5 : 0)
      if (score < low) {
        low = score
        target = v
        spot = null
      }
      continue
    }
    if (gap + extra < next) {
      next = gap + extra
      waiting = v
    }
    if (low < gap * 0.5) {
      continue
    }
    const R = (reach + v.k.r) * 0.88
    for (const a of ROUND) {
      const o = { s: -d * Math.cos(a) * R, t: Math.sin(a) * R }
      const [s, t] = [v.s + o.s, v.t + o.t]
      if (Math.abs(t) > roomAt(sim, u, s)) {
        continue
      }
      const way = Math.hypot(s - u.s, (t - u.t) * 1.2)
      const same = v === u.target && u.spot && Math.hypot(u.spot.s - o.s, u.spot.t - o.t) < 2
      const score =
        way * like +
        Math.abs(a) * 1.4 +
        extra -
        (same ? 3.5 : 0) +
        (big && Math.abs(t - big.t) < big.k.r + u.k.r + GAP ? 7 : 0)
      if (score >= low || taken(sim, u, s, t, way, v)) {
        continue
      }
      low = score
      target = v
      spot = o
    }
  }
  u.target = target ?? waiting
  u.spot = spot
}

const LIES = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3]
/** People go over backwards. This turns them until there is nobody behind them to land in. */
export const whereToFall = (sim: Sim, u: Unit) => {
  const long = u.k.r * 2 + (u.k.role === 'heavy' ? 7 : 5)
  let best = Infinity
  let lie = u.face
  for (const a of LIES) {
    const [s, t] = [-Math.cos(u.face + a), -Math.sin(u.face + a)]
    let cost = Math.abs(a) * 0.5 + Math.max(0, Math.abs(u.t + t * long) - sim.lane.half(u.s)) * 0.5
    for (const o of sim.units) {
      if (o === u || !o.alive || o.k.fly) {
        continue
      }
      const along = (o.s - u.s) * s + (o.t - u.t) * t
      if (along < -o.k.r * 0.5 || along > long + o.k.r) {
        continue
      }
      cost += Math.max(0, u.k.r * 0.9 + o.k.r - Math.abs((o.t - u.t) * s - (o.s - u.s) * t))
    }
    if (cost < best) {
      ;[best, lie] = [cost, u.face + a]
    }
  }
  return lie
}

/** How long it takes somebody who is down to be gone. */
export const GOING = 0.35
/** Somebody is walking over whoever lies here: time to clear up. */
export const steppedOn = (sim: Sim, u: Unit) => {
  const half = u.k.r + (u.k.role === 'heavy' ? 2 : 1)
  const [s, t] = [u.s - Math.cos(u.lie) * half, u.t - Math.sin(u.lie) * half]
  for (const o of sim.units) {
    if (!o.alive || o.k.fly) {
      continue
    }
    const near = (u.k.r + o.k.r) * 0.85
    if (Math.hypot(o.s - s, o.t - t) < near || Math.hypot(o.s - u.s, o.t - u.t) < near) {
      return true
    }
  }
  return false
}

/** Moves everybody one step on. */
export const settle = (sim: Sim, dt: number) => {
  const { units } = sim
  const { L } = sim.lane
  const n = units.length
  if (sim.scratch.length < n * 2) {
    sim.scratch = new Float32Array(n * 2 + 64)
  }
  const push = sim.scratch.fill(0)
  for (let i = 0; i < n; i++) {
    const a = units[i]!
    if (!a.alive || hidden(sim, a)) {
      continue
    }
    for (let j = i + 1; j < n; j++) {
      const b = units[j]!
      if (!b.alive || a.k.fly !== b.k.fly) {
        continue
      }
      const ds = b.s - a.s
      const full = a.k.r + b.k.r
      if (ds > full || ds < -full) {
        continue
      }
      const dtt = b.t - a.t
      if (dtt > full || dtt < -full || hidden(sim, b)) {
        continue
      }
      const dist = Math.hypot(ds, dtt)
      if (dist >= full) {
        continue
      }
      const [x, y] = dist < 0.05 ? [0, a.id < b.id ? 1 : -1] : [ds / dist, dtt / dist]
      const [ma, mb] = [a.k.mass, b.k.mass]
      // Whoever is thrown takes those behind along.
      const hit = (a.vs - b.vs) * x + (a.vt - b.vt) * y
      if (hit > 0) {
        const j2 = (hit * 0.9 * ma * mb) / (ma + mb)
        a.vs -= (x * j2) / ma
        a.vt -= (y * j2) / ma
        b.vs += (x * j2) / mb
        b.vt += (y * j2) / mb
      }
      const deep = full - dist
      if (deep <= 0) {
        continue
      }
      const v = Math.min(15, deep * 8)
      // A fighter walks through a thrower of its own: the thrower steps aside, towards its side of the road.
      if (pals(a, b)) {
        const [thrower, fighter, at] = (a.k.shot ?? 0) !== 0 ? [a, b, i] : [b, a, j]
        push[at * 2 + 1]! += or(Math.sign(thrower.t - fighter.t), or(Math.sign(thrower.t), 1)) * v * 2.2
        continue
      }
      // Somebody in the middle of a swing stands firm.
      const [fa, fb] = [ma * (a.state === 'wind' ? 2.5 : 1), mb * (b.state === 'wind' ? 2.5 : 1)]
      const ka = fb / (fa + fb)
      push[i * 2]! -= x * v * ka
      push[i * 2 + 1]! -= y * v * ka
      push[j * 2]! += x * v * (1 - ka)
      push[j * 2 + 1]! += y * v * (1 - ka)
    }
  }
  const soft = 1 - Math.exp(-dt * 12)
  for (let i = 0; i < n; i++) {
    const u = units[i]!
    if (u.state === 'gone') {
      continue
    }
    if (u.alive) {
      u.es += (clamp(push[i * 2]!, -16, 16) - u.es) * soft
      u.et += (clamp(push[i * 2 + 1]!, -16, 16) - u.et) * soft
      if (Math.abs(u.es) + Math.abs(u.et) < 0.16) {
        u.es = u.et = 0
      }
      u.s += (u.gs + u.es) * dt
      u.t += (u.gt + u.et) * dt
      u.walked += Math.hypot(u.gs + u.es, u.gt + u.et) * dt
    }
    u.s += u.vs * dt
    u.t += u.vt * dt
    const drag = Math.exp(-(u.h > 0.1 && !u.k.fly ? 1.6 : 7) * dt)
    u.vs *= drag
    u.vt *= drag
    if (!u.k.fly || !u.alive) {
      u.vh -= 95 * dt
      u.h += u.vh * dt
      if (u.h <= 0) {
        u.h = 0
        u.vh = u.vh < -14 && !u.alive ? -u.vh * 0.28 : 0
      }
    }
    // In by its own door only.
    const p = sim.prog(u.team, u.s)
    if (p > L - 1.5) {
      u.s = sim.at(u.team, L - 1.5)
    } else if (p < INSIDE) {
      u.s = sim.at(u.team, INSIDE)
    }
    const w = p < 0.5 ? Math.max(0.3, DOOR - u.k.r) : Math.max(1, sim.lane.half(u.s) - u.k.r * 0.9)
    if (Math.abs(u.t) > w) {
      const side = Math.sign(u.t)
      if (u.vt * side > 0) {
        u.vt = 0
      }
      if (u.gt * side > 0) {
        u.gt = 0
      }
      u.t = side * Math.max(w, Math.abs(u.t) - 20 * dt)
    }
  }
}
