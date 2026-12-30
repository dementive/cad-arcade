/* Habits of climbing, lurking and riding on somebody's back. */
import { must } from '../../../../core/must'
import type { Being, Herd } from './mind'
import type { Trunk } from './terrain'
import { smooth } from '../relief'
import { clamp, straight, wrap } from './habit-tools'
import type { Habit } from './habits'

// ---------------------------------------------------------------- up a tree

/** Up a trunk with all four, a while up there, and down again tail first. Only those who are light enough. */
export const climb: Habit = {
  next(h, b) {
    const {
      rng,
      f,
      nest: { trunks, yard },
    } = h
    if (
      !trunks ||
      trunks.length === 0 ||
      !yard ||
      (f.long * b.size) / f.size > 0.5 ||
      h.foul() > 0.4 ||
      !rng.chance(0.4)
    ) {
      return false
    }
    const near = trunks.filter((t) => !t.taken && t.top - t.z > f.long * 1.4 && Math.hypot(t.x - b.x, t.y - b.y) < 5.5)
    if (near.length === 0) {
      return false
    }
    const trunk = rng.pick(near)
    const a = Math.atan2(b.y - trunk.y, b.x - trunk.x)
    for (let k = 0; k < 9; k++) {
      const q = a + (k % 2 !== 0 ? 1 : -1) * Math.ceil(k / 2) * 0.5
      let d = trunk.r + f.long * 0.6
      while (d < trunk.r + 1 && !yard.on(trunk.x + Math.cos(q) * d, trunk.y + Math.sin(q) * d)) {
        d += 0.05
      }
      if (d >= trunk.r + 1 || !h.plan(b, trunk.x + Math.cos(q) * d, trunk.y + Math.sin(q) * d, { end: q + Math.PI })) {
        continue
      }
      b.job = { what: 'to', t: 0, trunk, a: q + Math.PI }
      b.later = 'look'
      trunk.taken = true
      return true
    }
    return false
  },
  step(h, b, dt) {
    const j = b.job
    if (!j) {
      return false
    }
    const {
      rng,
      f,
      kind,
      nest: { yard },
    } = h
    const trunk = must(j.trunk, 'trunk')
    const s = b.size
    const { hind, nose } = f.bones
    const [c, q] = [Math.cos(j.a ?? NaN), Math.sin(j.a ?? NaN)]
    // Down on the ground again, or it never got there.
    const over = () => {
      trunk.taken = false
      b.job = null
      b.pose.wall = 0
      b.z = must(yard, 'yard').z(b.x, b.y)
      h.start(b, 'look')
    }
    if (j.what === 'to' || j.what === 'near') {
      if (b.way) {
        return false
      }
      const d = Math.hypot(b.x - trunk.x, b.y - trunk.y)
      const close = trunk.r + nose[0] * s * 0.95
      if (d > trunk.r + 1.3) {
        over()
        return false
      }
      if (j.what === 'to' && d > close + 0.03) {
        j.a = Math.atan2(trunk.y - b.y, trunk.x - b.x)
        straight(h, b, trunk.x - Math.cos(j.a) * close, trunk.y - Math.sin(j.a) * close, 0.8)
        b.later = 'look'
        j.what = 'near'
        return false
      }
      if (Math.abs(wrap((j.a ?? NaN) - b.a)) > 0.5) {
        over()
        return false
      }
      j.what = 'on'
      j.t = 0
      j.from = [b.x + c * hind * s, b.y + q * hind * s, must(yard, 'yard').z(b.x + c * hind * s, b.y + q * hind * s)]
      j.lift = Math.atan2(must(yard, 'yard').z(b.x, b.y) - j.from[2], -hind * s)
      b.act = 'climb'
      b.t = 99
      h.start(b, 'stand')
      b.act = 'climb'
    }
    b.a += wrap((j.a ?? NaN) - b.a) * Math.min(1, dt * 5)
    const foot = must(j.from, 'from')[2] + 0.05 * (s / f.size)
    /** Where the back feet are on the bark, `up` as high as the way it leans: the body follows from that. */
    const put = (x: number, y: number, z: number, up: number) => {
      b.x = x - hind * s * Math.cos(up) * c
      b.y = y - hind * s * Math.cos(up) * q
      b.z = z - hind * s * Math.sin(up)
      b.pose.up = b.mid.up = b.goal.up = up
      b.pose.wall = 1
    }
    const bark = (z: number) =>
      trunk.r * (1 - 0.35 * clamp((z - trunk.z) / Math.max(1, (trunk.top - trunk.z) * 2.4), 0, 1)) -
      h.f.bones.hip * s * 0.12
    const pace = (v: number) => {
      b.v = Math.abs(v)
      b.phase += (v * dt) / (kind.stride * (s / f.size) * 0.7)
    }
    if (j.what === 'on' || j.what === 'off') {
      j.t += (j.what === 'on' ? dt : -dt) / 1.1
      const e = smooth(0, 1, j.t)
      const r = bark(foot)
      const [x0, y0, z0] = must(j.from, 'from')
      put(
        x0 + (trunk.x - c * r - x0) * e,
        y0 + (trunk.y - q * r - y0) * e,
        z0 + (foot - z0) * e,
        (j.lift ?? NaN) + (Math.PI / 2 - (j.lift ?? NaN)) * e,
      )
      pace(j.what === 'on' ? 0.16 : -0.16)
      b.goal.neck = -0.25 * e
      if (j.t > 1) {
        j.what = 'up'
        j.z = foot
        j.to = foot + Math.max(0.2, Math.min(rng.range(0.7, 2.8), trunk.top - trunk.z - f.long))
      } else if (j.t < 0) {
        over()
        b.v = 0
      }
    } else if (j.what === 'up' || j.what === 'down') {
      const left = j.what === 'up' ? (j.to ?? NaN) - (j.z ?? NaN) : foot - (j.z ?? NaN)
      const v = Math.sign(left) * Math.min(j.what === 'up' ? 0.24 : 0.17, Math.abs(left) * 1.5 + 0.02)
      j.z = (j.z ?? NaN) + v * dt
      pace(v)
      const r = bark(j.z ?? NaN)
      put(trunk.x - c * r, trunk.y - q * r, j.z ?? NaN, Math.PI / 2)
      b.goal.neck = j.what === 'up' ? -0.3 : -0.1
      b.goal.yaw = j.what === 'down' ? 0.8 : 0
      if (Math.abs(left) < 0.02) {
        if (j.what === 'up') {
          j.what = 'stay'
          j.t = rng.range(9, 26)
        } else {
          j.what = 'off'
          j.t = 1
        }
      }
    } else {
      // Up here one can see the whole shop.
      j.t -= dt
      b.v *= Math.max(0, 1 - dt * 6)
      if (rng.next() < dt * 0.3) {
        b.goal.yaw = rng.range(-1.2, 1.2)
        b.goal.neck = rng.range(-0.5, -0.1)
      }
      const r = bark(j.z ?? NaN)
      put(trunk.x - c * r, trunk.y - q * r, j.z ?? NaN, Math.PI / 2)
      if (j.t < 0) {
        j.what = 'down'
      }
    }
    b.goal.tuck = 0.12
    h.ease(b, dt)
    b.pose.tuck = 0.12 * smooth(0, 1, b.pose.up / 1.5)
    return true
  },
}

// ---------------------------------------------------------------- nobody there

/** Behind a trunk, always the far side of it; and once in a while from one to the next, with a look over the shoulder. */
export const lurk: Habit = {
  begin(h) {
    for (const b of h.all) {
      b.job = { what: 'gone', t: h.rng.range(12, 35), trunk: h.rng.pick(must(h.nest.trunks, 'trunks')) }
      b.under = 1
      b.act = 'hide'
    }
  },
  go: () => true,
  flee: () => true,
  step(h, b, dt, { eye }) {
    const j = must(b.job, 'job')
    const {
      rng,
      f,
      nest: { yard, trunks },
    } = h
    /** Behind it as one looks from there, and as near to the bark as there is room. */
    const behind = (t: Trunk): [number, number] | null => {
      const a = Math.atan2(t.y - eye.y, t.x - eye.x)
      for (let d = t.r + f.wide * 0.4; d < t.r + 1; d += 0.06) {
        const [x, y] = [t.x + Math.cos(a) * d, t.y + Math.sin(a) * d]
        if (must(yard, 'yard').on(x, y)) {
          return [x, y]
        }
      }
      return null
    }
    const far = Math.hypot(b.x - eye.x, b.y - eye.y, b.z - eye.z)
    if (j.what === 'gone') {
      b.under = 1
      b.v = 0
      j.t -= dt
      const at = behind(must(j.trunk, 'trunk'))
      if (at) {
        ;[b.x, b.y] = at
        b.z = must(yard, 'yard').z(...at)
      }
      if (j.t > 0) {
        return true
      }
      j.t = 4
      if (!at || far < 5) {
        return true
      }
      const to = must(trunks, 'trunks').filter((t) => {
        const d = Math.hypot(t.x - b.x, t.y - b.y)
        return t !== j.trunk && d > 1.6 && d < 8
      })
      for (let k = 0; k < 5 && to.length !== 0; k++) {
        const t = rng.pick(to)
        const end = behind(t)
        if (!end) {
          continue
        }
        b.a = Math.atan2(end[1] - b.y, end[0] - b.x)
        if (!h.plan(b, ...end)) {
          continue
        }
        b.under = 0
        b.turn = null
        b.later = 'look'
        b.act = 'stand'
        j.what = 'walks'
        j.trunk = t
        return true
      }
      return true
    }
    if (b.way) {
      if (far < 4.5) {
        b.way.run = true
        b.way.slow = 1
      }
      return false
    }
    // Arrived. Who stands behind a tree is a tree, unless somebody comes round it.
    const [ax, ay, bx, by] = [
      must(j.trunk, 'trunk').x - eye.x,
      must(j.trunk, 'trunk').y - eye.y,
      b.x - eye.x,
      b.y - eye.y,
    ]
    const [p, q] = [Math.hypot(ax, ay), Math.hypot(bx, by)]
    if (q > p && Math.abs(wrap(Math.atan2(by, bx) - Math.atan2(ay, ax))) * q < must(j.trunk, 'trunk').r + 0.12) {
      j.what = 'gone'
      j.t = rng.range(35, 90)
      b.act = 'hide'
      return true
    }
    j.what = 'walks'
    const at = behind(must(j.trunk, 'trunk'))
    if (at && h.plan(b, ...at, { slow: 0.8 })) {
      return false
    }
    b.act = 'stand'
    b.t = 5
    return false
  },
  draw(_h, b, p, _t) {
    if (!b.way || !b.look) {
      return
    }
    const u = b.s / b.way.long
    const k = smooth(0.26, 0.4, u) * (1 - smooth(0.6, 0.75, u))
    p.yaw += (clamp(wrap(Math.atan2(b.look.y - b.y, b.look.x - b.x) - b.a), -1.35, 1.35) - p.yaw) * k
  },
  live(h, _dt, { eye }) {
    for (const b of h.all) {
      b.look = eye
    }
  },
}

// ---------------------------------------------------------------- a bird on its back

/** The highest place on somebody's back, a little behind the shoulders, in its own measure. */
const seats = new WeakMap<object, number>()
const seat = (o: Herd, b: Being): [number, number, number, number] => {
  const f = b === o.all[0] && o.f.first ? o.f.first : o.f
  let top = seats.get(f)
  if (top === undefined) {
    const p = f.near.getAttribute('position')
    top = 0
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(p.getX(i) + 0.02) < 0.05 && Math.abs(p.getY(i)) < 0.03) {
        top = Math.max(top, p.getZ(i))
      }
    }
    seats.set(f, top)
  }
  const { fore, hind, hip } = f.bones
  const s = b.size
  const [c, q] = [Math.cos(b.a), Math.sin(b.a)]
  const yard = must(o.nest.yard, 'yard')
  const [zf, zh] = [yard.z(b.x + c * fore * s, b.y + q * fore * s), yard.z(b.x + c * hind * s, b.y + q * hind * s)]
  const lean =
    Math.atan2((!Number.isNaN(zf) ? zf : b.z) - (!Number.isNaN(zh) ? zh : b.z), (fore - hind) * s) + b.pose.up
  const [cu, su] = [Math.cos(lean), Math.sin(lean)]
  // The same sum as in cast.ts.
  const on = (hind - (cu * hind - su * hip) + cu * -0.02 - su * top) * s
  return [
    b.x + c * on,
    b.y + q * on,
    (!Number.isNaN(zh) ? zh : b.z) + (hip - b.pose.drop - (su * hind + cu * hip) + su * -0.02 + cu * top) * s - 0.004,
    lean,
  ]
}
export const ride: Habit = {
  begin(h) {
    const o = h.nest.after
    if (!o) {
      return
    }
    h.all.forEach((b, i) => {
      const host = o.all[i]
      if (host && !host.of && i < 1) {
        b.on = host
        b.job = { what: 'on', t: 0, host, a: h.rng.range(-0.8, 0.8) }
      }
    })
  },
  go(h, around) {
    const o = h.nest.after
    if (!o) {
      return false
    }
    const at = Math.hypot(o.x - h.x, o.y - h.y) > 3 ? must(h.nest.yard, 'yard').spot(h.rng, o, 2) : null
    if (at) {
      h.scatter(at, around, true)
    }
    // Those on the ground walk about a little, one at a time; the rest is up to the buffalo.
    return true
  },
  next(h, b, around) {
    const o = h.nest.after
    const { rng } = h
    if (!o) {
      return false
    }
    if (b.on) {
      const act = h.idle(b)
      if (h.wakes(around.night) && rng.chance(0.22)) {
        const at = h.slot(b, 1.6)
        if (at) {
          h.fly(b, at[0], at[1], must(h.nest.yard, 'yard').z(...at), around, undefined, 0.2)
          b.job = null
          b.later = 'look'
          return true
        }
      }
      h.start(b, act === 'hunt' || act === 'eat' || act === 'lie' ? 'look' : act)
      return true
    }
    if (b.job || !h.wakes(around.night) || !rng.chance(0.45)) {
      return false
    }
    const free = o.all.filter(
      (q) =>
        !q.of &&
        !q.way?.run &&
        q.act !== 'wallow' &&
        !h.all.some((p) => p.job?.host === q) &&
        Math.hypot(q.x - b.x, q.y - b.y) < 7,
    )
    if (free.length === 0) {
      return false
    }
    const host = rng.pick(free)
    const [x, y, z] = seat(o, host)
    h.fly(b, x, y, z, around, undefined, 0.2)
    b.job = { what: 'to', t: 0, host, a: rng.range(-0.9, 0.9), v: [x, y, z] }
    b.later = 'look'
    return true
  },
  step(h, b, _dt, around) {
    const j = b.job
    const o = h.nest.after
    if (!j?.host || !o) {
      return false
    }
    const at = seat(o, j.host)
    if (j.what === 'to') {
      if (b.way?.air) {
        // The back moves on while it is on its way: so does the end of the way.
        const { p, n } = b.way
        for (let i = 0; i < n; i++) {
          const k = (i / (n - 1)) ** 2
          for (let e = 0; e < 3; e++) {
            p[i * 4 + e]! += (at[e]! - must(j.v, 'v')[e]!) * k
          }
        }
        j.v = [at[0], at[1], at[2]]
        return false
      }
      j.what = 'on'
      j.a = wrap(b.a - j.host.a)
      b.on = j.host
    }
    if (j.host.way?.run || j.host.act === 'wallow') {
      const to = h.slot(b, 2.2) ?? h.slot(o, 3)
      if (to) {
        h.fly(b, to[0], to[1], must(h.nest.yard, 'yard').z(...to), around, undefined, 0.5)
        b.job = null
        b.later = 'look'
        return false
      }
    }
    b.way = null
    ;[b.x, b.y, b.z] = at
    b.a = wrap(j.host.a + (j.a ?? NaN))
    return false
  },
  flee: (h, _from, around) => {
    const o = h.nest.after
    const at = must(h.nest.yard, 'yard').spot(h.rng, o ?? h, 4)
    if (at) {
      h.scatter(at, around, false, 0.4)
    }
    return true
  },
}
