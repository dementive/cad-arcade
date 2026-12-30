/* Habits of the open: dragonflies, flocks, herds, otters and the haggis. */
import { must } from '../../../../core/must'
import { TILT } from './kinds/highland'
import type { Being, Herd, Way } from './mind'
import { ROAD } from './terrain'
import { smooth } from '../relief'
import { TAU, clamp, wrap } from './habit-tools'
import type { Habit } from './habits'

// ---------------------------------------------------------------- dragonflies

export const hover: Habit = {
  go: () => true,
  flee: () => true,
  step(h, b, dt, around) {
    const {
      rng,
      nest: { yard },
    } = h
    const j = (b.job ??= { what: 'air', t: 0, from: [b.x, b.y, b.z + 0.3], v: [0, 0, 0] })
    const to = must(j.from, 'from')
    const v = must(j.v, 'v')
    // Not in the dark, and not in the rain: then it hangs under some leaf.
    const rests = !h.wakes(around.night) || h.foul() > 0.35
    j.t -= dt
    if (j.t < 0) {
      j.t = rng.chance(0.3) ? rng.range(0.25, 0.6) : rng.range(0.9, 3.4)
      const at = must(yard, 'yard').spot(rng, b, rng.chance(0.2) ? 2.8 : 1.3, 0.3)
      if (at) {
        j.from = [at[0], at[1], must(yard, 'yard').z(...at) + rng.range(0.16, 0.55)]
      }
    }
    if (rests) {
      to[0] = b.x
      to[1] = b.y
      to[2] = must(yard, 'yard').z(b.x, b.y) + 0.03
    }
    b.under = clamp(b.under + (rests && b.z < to[2] + 0.05 ? 1 : -1) * dt, 0, 1)
    b.air = true
    for (let left = dt; left > 0; left -= 0.02) {
      const e = Math.min(0.02, left)
      const p: [number, number, number] = [b.x, b.y, b.z]
      for (let k = 0; k < 3; k++) {
        v[k] = clamp(v[k]! + clamp((to[k]! - p[k]!) * 42 - v[k]! * 12, -16, 16) * e, -2.4, 2.4)
        p[k]! += v[k]! * e
      }
      ;[b.x, b.y, b.z] = p
    }
    const low = h.high(b, b.x, b.y) + 0.1
    if (!rests && b.z < low) {
      b.z = low
    }
    const far = Math.hypot(to[0] - b.x, to[1] - b.y)
    b.v = Math.hypot(v[0], v[1])
    if (far > 0.08) {
      const da = clamp(wrap(Math.atan2(to[1] - b.y, to[0] - b.x) - b.a) * Math.min(1, dt * 12), -9 * dt, 9 * dt)
      b.a += da
    }
    // Too fast for the eye: what one sees is a shimmer.
    b.phase += dt * 13
    const g = b.goal
    g.fold = 0
    g.wave = 0.42
    g.up = clamp(b.v * -0.16, -0.35, 0)
    g.roll = 0
    g.hang = 0
    g.tail = 0
    h.ease(b, dt)
    return true
  },
}

// ---------------------------------------------------------------- the flock, its dog and the road

/** They come over all together, stand in the road, and go when the dog says so. The lanes are shut first, and opened when the last one is off. */
export const flock: Habit = {
  live(h, dt, around) {
    const road = h.nest.road
    if (!road) {
      return
    }
    const { rng } = h
    const j = (h.job ??= { what: 'home', t: rng.range(35, 80) })
    const dog = h.nest.pal?.all ?? []
    const shut = (on: boolean) => {
      for (const { id, from, to } of road.lanes) {
        const lane = around.cars?.net.lanes[id]
        if (lane) {
          lane.herd = on ? { from, to } : null
        }
      }
    }
    j.t -= dt
    if (j.what === 'home') {
      road.home ??= h.nest.yard
      if (j.t > 0) {
        return
      }
      if (!h.wakes(around.night) || h.foul() > 0.3 || h.calm > 0 || (road.lanes.length !== 0 && !around.cars)) {
        j.t = 15
        return
      }
      // Everybody stops grazing first: see `next`.
      h.trip = Math.max(h.trip, 5)
      if (h.all.some((b) => b.way)) {
        return
      }
      // To the edge of the road first, as if there were nothing to it.
      let row = 0
      for (const b of [...h.all].sort(
        (p, q) => Math.hypot(p.x - road.side.x, p.y - road.side.y) - Math.hypot(q.x - road.side.x, q.y - road.side.y),
      )) {
        for (let k = 0; k < 9; k++) {
          const at = h.slot(road.side, 0.5 + k * 0.12)
          if (!at || !h.plan(b, ...at, { slow: 1.25 })) {
            continue
          }
          b.wait = row++ * rng.range(0.6, 1.4)
          b.later = 'stand'
          break
        }
      }
      j.what = 'gather'
      j.t = 65
      return
    }
    // One thing at a time: nobody gets frightened in the middle of it.
    h.calm = Math.max(h.calm, 2)
    h.trip = Math.max(h.trip, 8)
    const everybody = [...h.all, ...dog]
    const near = h.all.filter((b) => !b.way && Math.hypot(b.x - road.side.x, b.y - road.side.y) < 2.4)
    if (j.what === 'gather') {
      if (h.all.some((b) => b.way) && j.t > 0) {
        return
      }
      // One sheep in the road is a stray, not an event.
      if (near.length < Math.max(2, h.all.length * 0.5)) {
        j.what = 'home'
        j.t = rng.range(30, 60)
        return
      }
      shut(true)
      j.what = 'wait'
      j.t = 14
    } else if (j.what === 'wait') {
      const list = around.cars?.list ?? []
      const clear = !list.some(
        (v) =>
          Math.abs(v.x - road.x) < 1.9 && Math.abs(v.y - road.y) < 1.9 && Math.hypot(v.x - road.x, v.y - road.y) < 1.7,
      )
      if (!clear) {
        if (j.t < 0) {
          shut(false)
          j.what = 'home'
          j.t = rng.range(30, 60)
        }
        return
      }
      h.nest.yard = road.yard
      if (h.nest.pal) {
        h.nest.pal.nest.yard = road.yard
      }
      let row = 0
      for (const b of near) {
        for (let k = 0; k < 9; k++) {
          const at = h.slot(road, 0.6 + k * 0.1)
          if (!at || !h.plan(b, ...at, { slow: 1.25 })) {
            continue
          }
          b.wait = row++ * rng.range(0.3, 0.8)
          b.later = 'stand'
          break
        }
      }
      j.what = 'over'
      j.t = 24
    } else if (j.what === 'over') {
      if (h.all.some((b) => b.way) && j.t > 0) {
        return
      }
      j.what = 'stand'
      j.t = rng.range(13, 21)
      j.z = 0
    } else if (j.what === 'stand') {
      if (j.t < 0) {
        j.what = 'back'
        j.t = 0
        j.z = 0
      }
    } else {
      const home = must(road.home, 'home')
      const off = everybody.filter((b) => !home.on(b.x, b.y))
      if (off.length === 0 && everybody.every((b) => !b.way)) {
        h.nest.yard = home
        if (h.nest.pal) {
          h.nest.pal.nest.yard = home
        }
        shut(false)
        j.what = 'home'
        j.t = rng.range(110, 230)
        return
      }
      // The last hoof is off the asphalt: carry on.
      if (!everybody.some((b) => road.yard.t.is(b.x, b.y) === ROAD)) {
        shut(false)
      }
      if (j.t > 0) {
        return
      }
      j.t = 2.5
      j.z = (j.z ?? NaN) + 1
      // The dog takes a moment to come round; whoever is stuck tries again.
      let row = 0
      for (const b of off) {
        if (b.way) {
          continue
        }
        const o = dog.includes(b) ? must(h.nest.pal, 'pal') : h
        for (let k = 0; k < 5; k++) {
          const at = home.spot(rng, h.nest, 1.4 + h.all.length * 0.35 + k * 0.3)
          if (!at || h.all.some((q) => q !== b && Math.hypot(q.x - at[0], q.y - at[1]) < h.f.long * 0.9)) {
            continue
          }
          if (o.plan(b, ...at, { run: (j.z ?? NaN) > 1, slow: (j.z ?? NaN) > 1 ? 0.5 : 1 })) {
            b.wait = row * rng.range(0.5, 1.1)
            b.later = 'eat'
            row++
            break
          }
        }
      }
    }
  },
  go: (h) => !!h.job && h.job.what !== 'home',
  next(h, b) {
    if (!h.job || (h.job.what === 'home' && h.job.t > 0)) {
      return false
    }
    h.start(b, h.rng.pick(h.job.what === 'stand' ? ['stand', 'look', 'look', 'stand', 'call'] : ['stand', 'look']))
    return true
  },
}
/** Round behind them on a wide arc as soon as they set off, and then down in the grass: it is all done with the eyes. */
export const herd: Habit = {
  live(h, dt) {
    const [b, o] = [h.all[0], h.nest.after]
    if (!b || !o) {
      return
    }
    const j = (b.job ??= { what: 'watch', t: 2, a: 0 })
    j.t -= dt
    if (b.way || j.t > 0) {
      return
    }
    const lead = o.all.find((q) => q.way && !q.way.run)
    const yard = must(h.nest.yard, 'yard')
    const far = Math.hypot(b.x - o.x, b.y - o.y)
    const wide = Math.max(0.9, o.r + 0.55)
    const from = Math.atan2(b.y - o.y, b.x - o.x)
    // Behind them, wherever they are going, and not again for the same trip.
    if (lead && lead.way !== j.way) {
      const { p, n } = must(lead.way, 'way')
      j.way = must(lead.way, 'way')
      const to = Math.atan2(p[n * 4 - 3]! - o.y, p[n * 4 - 4]! - o.x) + Math.PI
      const turn = wrap(to - from)
      if (Math.abs(turn) < 0.5) {
        return
      }
      for (const by of [turn, turn - Math.sign(turn) * TAU]) {
        for (const k of [1, 1.35, 0.85]) {
          const [cx, cy] = [o.x, o.y]
          const w = h.lay((t) => {
            const r = far + (wide * k - far) * smooth(0, 0.45, t)
            const a = from + by * t
            return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0]
          }, 26)
          if (!h.passes(w, 0.1, 0.2)) {
            continue
          }
          const [dx, dy] = [w.p[4]! - w.p[0]!, w.p[5]! - w.p[1]!]
          h.set(b, w, { run: true, slow: 0.6 })
          const a = Math.atan2(dy, dx)
          b.turn = Math.abs(wrap(a - b.a)) > 0.2 ? a : null
          b.later = 'lie'
          j.t = 3
          return
        }
      }
      j.t = 2
      return
    }
    if (far > wide + 1.6) {
      const at = yard.spot(h.rng, { x: o.x + Math.cos(from) * wide, y: o.y + Math.sin(from) * wide }, 0.6)
      if (at && h.plan(b, ...at, { run: true, slow: 0.45 })) {
        b.later = 'lie'
      }
      j.t = 2
    }
  },
  go: () => true,
  next(h, b) {
    h.start(b, b.act === 'lie' && h.rng.chance(0.6) ? 'lie' : h.rng.pick(['lie', 'look', 'sit', 'stand']))
    return true
  },
  draw(h, b, p) {
    const o = h.nest.after
    if (!o || b.act === 'sleep') {
      return
    }
    // Always on them.
    const a = clamp(wrap(Math.atan2(o.y - b.y, o.x - b.x) - b.a), -1.2, 1.2)
    p.yaw += (a * (b.way ? 0.7 : 1) - p.yaw) * 0.9
    if (b.act === 'lie' && !b.way) {
      p.neck = Math.max(p.neck, 0.35)
      p.nod = Math.min(p.nod, -0.25)
    }
  },
}

// ---------------------------------------------------------------- otters

/** Down here, up over there. */
export const dive: Habit = {
  next(h, b, around) {
    const {
      rng,
      nest: { yard },
    } = h
    if (h.iced > 0.3) {
      return false
    }
    if (b.act === 'hide') {
      for (let k = 0; k < 8; k++) {
        const at = must(yard, 'yard').spot(rng, b, 3.4, 0.8)
        if (
          at &&
          must(yard, 'yard').clear(...at) > h.f.long * 0.5 &&
          !h.all.some((o) => o !== b && Math.hypot(o.x - at[0], o.y - at[1]) < h.f.long * 1.5)
        ) {
          b.a = Math.atan2(at[1] - b.y, at[0] - b.x)
          ;[b.x, b.y] = at
          break
        }
      }
      h.start(b, 'look')
      around.splash(b.x, b.y, b.z, 0.2)
      return true
    }
    if (!h.wakes(around.night)) {
      return false
    }
    const act = h.idle(b)
    h.start(b, act)
    if (act === 'hide') {
      b.t = rng.range(3, 8)
      around.splash(b.x, b.y, b.z, 0.35)
    }
    return true
  },
  draw(_h, b, p) {
    if (b.act === 'hide' && !b.way) {
      p.up -= 0.5 * b.under
    }
  },
}

// ---------------------------------------------------------------- the haggis

/** Along the side of the hill, always at the same height and always with the hill on its left: the legs allow nothing else. Back it goes in reverse. */
const contour = (h: Herd, b: Being, long: number, back: boolean): Way | null => {
  const yard = must(h.nest.yard, 'yard')
  const slope = (x: number, y: number): [number, number] => [
    (yard.z(x + 0.3, y) - yard.z(x - 0.3, y)) / 0.6,
    (yard.z(x, y + 0.3) - yard.z(x, y - 0.3)) / 0.6,
  ]
  const n = clamp(Math.ceil(long / 0.09), 6, 40)
  const p: Array<[number, number]> = [[b.x, b.y]]
  let [x, y, a] = [b.x, b.y, b.a + (back ? Math.PI : 0)]
  const level = yard.z(x, y)
  for (let i = 1; i < n; i++) {
    const [gx, gy] = slope(x, y)
    const steep = Math.hypot(gx, gy)
    if (!(steep > 0.07)) {
      break
    }
    // Uphill is on the left; and if it has come down a little, up a little.
    const up = Math.atan2(gy, gx)
    const off = clamp((level - yard.z(x, y)) * 2, -0.4, 0.4)
    const to = back ? up + Math.PI / 2 - off : up - Math.PI / 2 + off
    a += clamp(wrap(to - a), -0.24, 0.24)
    const [u, v] = [x + Math.cos(a) * 0.09, y + Math.sin(a) * 0.09]
    if (!yard.on(u, v)) {
      break
    }
    ;[x, y] = [u, v]
    p.push([x, y])
  }
  if (p.length < 6) {
    return null
  }
  if (
    h.all.some(
      (o) =>
        o !== b &&
        Math.hypot((o.way ? o.way.p[o.way.n * 4 - 4]! : o.x) - x, (o.way ? o.way.p[o.way.n * 4 - 3]! : o.y) - y) <
          h.f.long * 1.4,
    )
  ) {
    return null
  }
  const w = h.lay((t) => {
    const k = t * (p.length - 1)
    const i = Math.min(p.length - 2, Math.floor(k))
    const e = k - i
    return [p[i]![0] + (p[i + 1]![0] - p[i]![0]) * e, p[i]![1] + (p[i + 1]![1] - p[i]![1]) * e, 0]
  }, p.length)
  w.back = back
  return w
}
export const round: Habit = {
  begin(h) {
    const { yard } = h.nest
    if (yard) {
      for (const b of h.all) {
        const [gx, gy] = [
          yard.z(b.x + 0.3, b.y) - yard.z(b.x - 0.3, b.y),
          yard.z(b.x, b.y + 0.3) - yard.z(b.x, b.y - 0.3),
        ]
        b.a = Math.atan2(gy, gx) - Math.PI / 2
      }
    }
  },
  go: () => true,
  next(h, b, around) {
    const { rng } = h
    if (!h.wakes(around.night) || !rng.chance(0.55 * (1 - h.lazy()))) {
      h.start(b, h.idle(b))
      return true
    }
    const on = contour(h, b, rng.range(0.8, 3.2), false)
    if (on) {
      h.set(b, on)
      b.later = null
      return true
    }
    // The end of the hill. It has a plan for that, and the plan is the way it came.
    const back = contour(h, b, rng.range(0.9, 2.2), true)
    if (back) {
      h.set(b, back, { slow: 0.55 })
      b.later = 'look'
      return true
    }
    h.start(b, h.idle(b))
    return true
  },
  flee(h) {
    for (const b of h.all) {
      if (b.way?.run) {
        continue
      }
      const w = contour(h, b, 3.6, false)
      if (w) {
        h.set(b, w, { run: true })
        b.wait = h.rng.range(0, 0.4)
        b.later = 'look'
      } else {
        h.start(b, 'look')
      }
    }
    return true
  },
  draw(h, b, p) {
    const yard = must(h.nest.yard, 'yard')
    const [c, s] = [Math.cos(b.a) * 0.09, Math.sin(b.a) * 0.09]
    const side = Math.atan2(yard.z(b.x - s, b.y + c) - yard.z(b.x + s, b.y - c), 0.18)
    if (!Number.isNaN(side)) {
      p.roll += clamp(side - TILT, -0.6, 0.6)
    }
  },
}
