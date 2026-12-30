/* Habits of the farm and the pond: wallowing, the duck shed, frogs, roosters and rummaging. */
import { must } from '../../../../core/must'
import { smooth } from '../relief'
import { clamp, pool, straight } from './habit-tools'
import type { Habit } from './habits'

// ---------------------------------------------------------------- mud

export const wallow: Habit = {
  next(h, b, around) {
    const { yard } = h.nest
    if (
      !yard ||
      yard.t.wet.size === 0 ||
      b.of ||
      !h.wakes(around.night) ||
      h.iced > 0.2 ||
      !h.rng.chance(0.3 + around.felt.heat * 0.4)
    ) {
      return false
    }
    for (let k = 0; k < 8; k++) {
      const at = yard.spot(h.rng, b, 5)
      if (
        at &&
        yard.t.wet.has(yard.t.l.field.at(...at)) &&
        !h.all.some((o) => o !== b && Math.hypot(o.x - at[0], o.y - at[1]) < h.f.long * 1.4) &&
        h.plan(b, ...at)
      ) {
        b.later = 'wallow'
        return true
      }
    }
    return false
  },
  step(h, b, dt, around) {
    if (b.act === 'wallow' && !b.way && h.rng.next() < dt * 0.25) {
      around.splash(b.x + Math.cos(b.a + 1.6) * 0.2, b.y + Math.sin(b.a + 1.6) * 0.2, b.z + 0.05, 0.3)
    }
    return false
  },
  draw(_h, b, p, t) {
    if (b.act === 'wallow' && !b.way) {
      const k = smooth(0.2, 0.8, Math.sin(t * 0.23) * 0.5 + 0.5)
      p.roll += Math.sin(t * 0.8) * 0.2 * k
      p.nod += Math.sin(t * 1.6) * 0.06 * k
    }
  },
}

// ---------------------------------------------------------------- the duck shed

/** How high the ramp is, that far out from the middle of the shed. */
const RAMP = (d: number) => (d > 0.44 ? 0 : d > 0.17 ? ((0.44 - d) / 0.27) * 0.1 : 0.112)
export const coop: Habit = {
  home(h, b, run) {
    const den = h.nest.den?.all[0]
    if (!den || b.job) {
      return !!den
    }
    const d = must(h.nest.den, 'den').nest.door ?? NaN
    if (!h.plan(b, den.x + Math.cos(den.a) * d, den.y + Math.sin(den.a) * d, { run, end: den.a + Math.PI })) {
      // From behind it there is no straight way in: round to the front first.
      for (let k = 0; k < 8; k++) {
        const q = den.a + h.rng.range(-0.8, 0.8)
        const e = d + h.rng.range(0.5, 1.7)
        const at: [number, number] = [den.x + Math.cos(q) * e, den.y + Math.sin(q) * e]
        if (
          must(h.nest.yard, 'yard').on(...at) &&
          Math.hypot(at[0] - b.x, at[1] - b.y) > 0.4 &&
          h.plan(b, ...at, { run })
        ) {
          b.later = 'stand'
          return true
        }
      }
      return false
    }
    // One after the other, whoever is nearest first.
    b.wait = run ? h.rng.range(0, 0.3) : h.all.indexOf(b) * 0.9
    b.later = 'look'
    b.job = { what: 'to', t: 0, host: den }
    return true
  },
  step(h, b, _dt, around) {
    const j = b.job
    if (!j) {
      return false
    }
    const den = must(j.host, 'host')
    if (b.way) {
      return false
    }
    if (j.what === 'to') {
      const d = must(h.nest.den, 'den').nest.door ?? NaN
      if (Math.hypot(b.x - den.x - Math.cos(den.a) * d, b.y - den.y - Math.sin(den.a) * d) > 0.2) {
        b.job = null
        return false
      }
      // Not while somebody else is on the ramp.
      if (
        h.all.some(
          (o) =>
            o !== b &&
            (o.job?.what === 'in' || o.job?.what === 'out') &&
            Math.hypot(o.x - den.x, o.y - den.y) > 0.24 &&
            Math.hypot(o.x - b.x, o.y - b.y) < 0.4,
        )
      ) {
        return false
      }
      straight(h, b, den.x, den.y)
      b.later = 'hide'
      j.what = 'in'
    } else if (j.what === 'in') {
      b.under = 1
      b.job = null
      h.start(b, 'hide')
      b.t = h.wakes(around.night) ? h.rng.range(6, 14) : 5
    } else {
      // Out, and on, so that the next one can get past.
      b.job = null
      for (let k = 0; k < 6; k++) {
        const at = h.slot({ x: den.x + Math.cos(den.a) * 1.7, y: den.y + Math.sin(den.a) * 1.7 }, 1.2)
        if (at && h.plan(b, ...at)) {
          b.later = 'eat'
          break
        }
      }
    }
    return false
  },
  next(h, b, around) {
    const den = h.nest.den?.all[0]
    // Ducks like rain. This is not rain.
    if (b.act !== 'hide' && den && must(h.now, 'now').felt.storm > 0.6) {
      return h.rng.chance(0.5) && h.home(b, false)
    }
    if (b.act !== 'hide' || !den) {
      return false
    }
    b.t = 2
    // In the morning the door opens and out they come, in order.
    const i = h.all.indexOf(b)
    if (
      !h.wakes(around.night) ||
      h.foul() > 0.5 ||
      (i > 0 && h.all[i - 1]!.act === 'hide') ||
      h.all.some((o) => o.job && Math.hypot(o.x - den.x, o.y - den.y) < 0.42)
    ) {
      b.t = h.wakes(around.night) ? 0.4 : 3
      return true
    }
    const d = (must(h.nest.den, 'den').nest.door ?? NaN) + 0.12
    ;[b.x, b.y, b.a, b.under, b.v] = [den.x, den.y, den.a, 0, h.kind.walk]
    b.act = 'stand'
    straight(h, b, den.x + Math.cos(den.a) * d, den.y + Math.sin(den.a) * d)
    b.later = null
    b.job = { what: 'out', t: 0, host: den }
    return true
  },
  draw(_h, b, p) {
    const j = b.job
    if (j?.host && (j.what === 'in' || j.what === 'out')) {
      p.hop += RAMP(Math.hypot(b.x - j.host.x, b.y - j.host.y)) / b.size
    }
  },
}

// ---------------------------------------------------------------- frogs, roosters, raccoons

export const plop: Habit = {
  flee(h, from) {
    const yard = must(h.nest.yard, 'yard')
    let any = false
    for (const b of h.all) {
      if (b.act === 'hide' || (b.way?.leap ?? 0) !== 0 || h.iced > 0.3) {
        continue
      }
      const at = pool(yard, b, 1.8, true)
      if (!at) {
        continue
      }
      any = true
      const [x, y] = [b.x, b.y]
      // Whoever is nearest goes first, and that is what tells the others.
      const wait = Math.hypot(b.x - from.x, b.y - from.y) * 0.12 + h.rng.range(0, 0.25)
      h.set(
        b,
        h.lay((t) => [x + (at[0] - x) * t, y + (at[1] - y) * t, 0], 8),
        { run: true, leap: 0.14 + Math.hypot(at[0] - x, at[1] - y) * 0.22 },
      )
      b.wait = wait
      b.later = 'hide'
      b.job = { what: 'in', t: 0 }
      b.a = Math.atan2(at[1] - y, at[0] - x)
    }
    return any
  },
  step(h, b, _dt, around) {
    if (b.job && !b.way) {
      if (b.job.what === 'in') {
        around.splash(b.x, b.y, b.z, 0.35)
        b.under = 1
        h.start(b, 'hide')
        b.t = h.rng.range(9, 24)
      }
      b.job = null
    }
    return false
  },
  next(h, b, around) {
    if (b.act !== 'hide') {
      return false
    }
    b.t = 6
    if (h.calm > 0 || around.felt.snow > 0.4) {
      return true
    }
    // Two eyes at the edge first, then all of it.
    const at = must(h.nest.yard, 'yard').spot(h.rng, b, 1.9)
    if (!at) {
      return true
    }
    const [x, y] = [b.x, b.y]
    h.set(
      b,
      h.lay((t) => [x + (at[0] - x) * t, y + (at[1] - y) * t, 0], 8),
      { run: true, slow: 0.8, leap: 0.12 },
    )
    b.under = 0
    b.act = 'stand'
    b.a = Math.atan2(at[1] - y, at[0] - x)
    b.later = 'sit'
    around.splash(x, y, b.z, 0.2)
    return true
  },
}
export const crow: Habit = {
  live(h, dt, { night }) {
    const b = h.all[0]
    const j = (h.job ??= { what: 'sun', t: 0, z: night })
    const rising = night < (j.z ?? NaN) - 1e-6 && night > 0.04 && night < 0.75
    j.z = night
    j.t -= dt
    if (rising) {
      j.lift = 40
    }
    j.lift = (j.lift ?? 0) - dt
    // He has to tell everybody, several times, since nobody has thanked him yet.
    if ((j.lift > 0 ? j.t < 0 : j.t < -50 && night < 0.3) && b && !b.way && b.act !== 'call') {
      j.t = h.rng.range(5, 9)
      h.start(b, 'call')
      b.t = 2.4
    }
  },
  draw(h, b, p, t) {
    if (b === h.all[0] && b.act === 'call' && !b.way) {
      p.up += 0.22
      p.neck -= 0.12
      p.nod += Math.sin(t * 24) * 0.05
      p.fold -= 0.12 * (0.5 + 0.5 * Math.sin(t * 9))
    }
  },
}
export const rummage: Habit = {
  next(h, b, around) {
    const can = h.nest.den?.all[0]
    if (
      !can ||
      !h.nest.yard ||
      !h.wakes(around.night) ||
      b.act === 'hide' ||
      h.all.some((o) => o !== b && (o.later === 'rummage' || o.act === 'rummage')) ||
      !h.rng.chance(0.4)
    ) {
      return false
    }
    const a = Math.atan2(b.y - can.y, b.x - can.x)
    for (let k = 0; k < 9; k++) {
      const q = a + (k % 2 !== 0 ? 1 : -1) * Math.ceil(k / 2) * 0.6
      const d = h.f.bones.nose[0] * b.size * 0.75 + 0.075
      const at: [number, number] = [can.x + Math.cos(q) * d, can.y + Math.sin(q) * d]
      if (!h.nest.yard.on(...at) || !h.plan(b, ...at, { end: q + Math.PI })) {
        continue
      }
      b.later = 'rummage'
      return true
    }
    return false
  },
  step(h, b, dt) {
    const can = h.nest.den?.all[0]
    if (!can || b.act !== 'rummage' || b.way) {
      return false
    }
    const t = b.t * 7
    can.pose.roll = Math.sin(t) * 0.05 * smooth(0.3, 0.7, Math.sin(b.t * 1.1))
    can.pose.up = Math.sin(t * 1.3) * 0.03
    // Up on its hind legs it has to step closer to get its head in, and back again before it comes down.
    const d = Math.hypot(b.x - can.x, b.y - can.y)
    if (d > 0.5) {
      h.start(b, 'look')
      return false
    }
    const { hind, skull, nose } = h.f.bones
    const to =
      b.t > 1.6 && b.pose.up > 0.7 ? (hind + (skull[0] - hind) * 0.62) * b.size + 0.03 : nose[0] * b.size * 0.75 + 0.075
    const v = clamp((to - d) * 2, -0.09, 0.09)
    b.x += ((b.x - can.x) / d) * v * dt
    b.y += ((b.y - can.y) / d) * v * dt
    b.phase += (v * dt * -1) / h.kind.stride
    if (Math.abs(v) > 0.01) {
      b.t = Math.max(b.t, 0.05)
    }
    return false
  },
  draw(_h, b, p, t) {
    if (b.act === 'rummage' && !b.way) {
      const k = smooth(0.3, 0.7, Math.sin(t * 0.9))
      p.nod += Math.sin(t * 9) * 0.12 * k
      p.yaw += Math.sin(t * 3.1) * 0.3 * k
      p.tail += Math.sin(t * 4) * 0.3
    }
  },
}
