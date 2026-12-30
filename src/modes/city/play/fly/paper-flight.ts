/** One step of a flight: steering, wind, lifts, blowers and what is touched along the way. */

import { type Lift, tired, X, Z, NEAR } from './paper-kit'
import { clamp, turnTo, mix } from './wings'
import { money } from './board'
import { DUST } from './fx'
import type { Paperplane } from './paper'
import { fit } from './squeeze'
import { Vector3 } from 'three'
import { needle } from './needle'

const v_ = new Vector3()
const w_ = new Vector3()
const u_ = new Vector3()

export const flyStep = (game: Paperplane, dt: number, tap: boolean, real: number) => {
  const { air, plane, kept, flight: f } = game
  const { world, solid } = air
  const { p } = plane
  // What the air does here.
  const w = world.air.at(p.x, p.y)
  plane.air.set(w.dx, w.dy, 0).multiplyScalar(w.wind * 1.6)
  let up = 0
  let where: Lift | null = null
  for (const l of game.lifts) {
    if (p.z < l.z - 0.5 || p.z > l.z + l.high) {
      continue
    }
    const t = (p.z - l.z) / l.high
    const d = Math.hypot(p.x - l.x, p.y - l.y) / (l.r * (1 + 0.3 * t))
    if (d > 1) {
      continue
    }
    const k = (1 - d * d * 0.55) * clamp((1 - t) * 3) * l.push * tired(l)
    if (k > up) {
      up = k
      where = l
    }
  }
  // Warm air is used up by whoever rides it, and is back for the next throw.
  if (where) {
    const k = tired(where)
    where.used = (where.used ?? 0) + dt
    if (k !== tired(where)) {
      game.columns?.thin(game.columns.list.indexOf(where), tired(where))
    }
  }
  if (where && where !== game.lifting) {
    game.lifting = where
    f.lifts++
    air.tones.lift()
    if (kept.throws < 4) {
      air.board.pop('Warm air')
    }
    game.gain(3)
  }
  if (!where && game.lifting && Math.hypot(p.x - game.lifting.x, p.y - game.lifting.y) > game.lifting.r + 3) {
    game.lifting = null
  }
  // Metal in the sun is warm, and wind that meets a wall goes up.
  if (up < 1 && plane.close < 1.7) {
    const h = solid.near(p, 3, 0.16)
    if (h?.what === 'metal' && Math.abs(h.nz) < 0.35) {
      const sun = world.sky.dir
      const k = clamp(h.nx * sun.x + h.ny * sun.y) * clamp(sun.z * 3 + 0.4)
      up = Math.max(up, (0.9 + 1.7 * k) * clamp(1.5 - h.d * 0.45))
      if (k > 0.2 && Math.random() < dt * 14) {
        air.fx.glow(v_.set(h.x, h.y, h.z), { x: h.nx * 0.4, y: h.ny * 0.4, z: 3 }, '#ffd9a0', 0.16, 0.9, 1.2)
      }
    }
  }
  if (w.storm > 0.4 && p.z > world.part.max.z) {
    up = Math.max(up, w.storm * 2.4)
  }
  // Where there is nothing but sky, the wind blows home. Along the sides of the part it goes up.
  const { min, max } = world.part
  const out = Math.max(min.x - p.x, p.x - max.x, min.y - p.y, p.y - max.y)
  if ((game.homeAt -= dt) < 0) {
    game.homeAt = 0.2
    let near = 1e9
    for (const q of game.sites) {
      const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2
      if (d < near) {
        near = d
        game.home.set(q.x, q.y, 0)
      }
    }
    game.off = Math.sqrt(near)
  }
  const k = clamp((game.off - 8) / 12)
  if (k > 0 && !plane.crumpled && air.chart.ready && air.chart.room(p) > 5) {
    const a = Math.atan2(game.home.y - p.y, game.home.x - p.x)
    plane.yaw += clamp(turnTo(plane.yaw, a) * 1.4, -1, 1) * k * 1.7 * dt
    plane.air.x += Math.cos(a) * k * 4
    plane.air.y += Math.sin(a) * k * 4
    if (Math.random() < dt * 34 * k) {
      air.fx.spark(
        v_.copy(p).add(w_.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(9)),
        { x: Math.cos(a) * 11, y: Math.sin(a) * 11, z: 0 },
        '#ffffff',
        0.025,
        0.7,
        0.16,
        0,
        0.8,
      )
    }
  }
  if (out > -0.5 && out < 10 && p.z > min.z - 9 && p.z < max.z + 6) {
    const k = 3.6 * clamp(1.15 - Math.max(0, out) / 10) * (1 - clamp((game.ridge - 10) / 6))
    if (k > up) {
      up = k
      game.ridge += dt
    }
  }
  // Below everything a cushion, for as long as it takes to reach the wind at the edge.
  if (p.z < min.z - 7) {
    game.under += dt
    up = Math.max(up, clamp((min.z - 7 - p.z) / 5) * 3.4 * (1 - clamp((game.under - 12) / 5)))
  }
  // Nobody stays up for ever: the creases go soft.
  up *= 1 - 0.8 * clamp((f.time - 90) / 60)
  up -= 1.6 * clamp((f.time - 150) / 40)
  game.warm += ((up > 2 ? 1 : 0) - game.warm) * Math.min(1, dt * 4)
  plane.air.z += up - plane.air.z
  if (up > 2) {
    for (let i = 0; i < 2; i++) {
      if (Math.random() < dt * 30) {
        air.fx.glow(
          v_.copy(p).add(w_.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 1).multiplyScalar(2.4)),
          { x: 0, y: 0, z: up + 2 },
          '#ffd9a0',
          0.12,
          0.8,
          1.4,
        )
      }
    }
  }
  plane.wet = clamp(
    plane.wet +
      ((w.rain + w.snow * 0.4) * 0.05 * [1, 0.12, 0][kept.wax]! * (solid.ray(p, Z, 40, 0.3) ? 0 : 1) -
        w.heat * 0.03 -
        0.008) *
        dt,
  )
  if (tap && game.bursts > 0 && !plane.down && !plane.crumpled) {
    game.bursts--
    plane.thrust = 7.5
    plane.knock.addScaledVector(plane.fwd, 3).z += 1.6
    air.tones.boost()
    for (let i = 0; i < 14; i++) {
      air.fx.leaf(
        p,
        {
          x: (Math.random() - 0.5) * 3 - plane.fwd.x * 4,
          y: (Math.random() - 0.5) * 3 - plane.fwd.y * 4,
          z: (Math.random() - 0.5) * 3,
        },
        '#fff3d0',
        0.09,
        0.7,
        1,
      )
    }
  }
  game.lean()
  // Blown along for a moment, towards where the ring points.
  if (game.blowFor > 0) {
    game.blowFor -= dt
    if (Math.hypot(air.pilot.x, air.pilot.y) < 0.55) {
      v_.subVectors(game.blowTo, p)
      if (v_.dot(plane.fwd) > 0) {
        plane.yaw += turnTo(plane.yaw, Math.atan2(v_.y, v_.x)) * Math.min(1, dt * 9)
        plane.pitch += (Math.atan2(v_.z, Math.hypot(v_.x, v_.y)) - plane.pitch) * Math.min(1, dt * 9)
      }
    }
  }
  const was = w_.copy(p).clone()
  for (let t = dt; t > 1e-5; t -= 1 / 120) {
    const b = plane.step(Math.min(t, 1 / 120), game.stick)
    if (!b) {
      continue
    }
    if (b.skip) {
      air.tones.land()
      air.tones.whizz(0.5)
      game.gain(12)
      air.board.pop(plane.skips !== 0 ? 'Touch and go' : 'And go', money(12))
      air.chase.shake = 0.35
      for (let i = 0; i < 9; i++) {
        air.fx.leaf(
          p,
          {
            x: plane.fwd.x * 3 + (Math.random() - 0.5) * 4,
            y: plane.fwd.y * 3 + (Math.random() - 0.5) * 4,
            z: 1 + Math.random() * 2,
          },
          DUST[b.what] ?? '#d8d0bf',
          0.09,
          0.9,
          3,
        )
      }
      continue
    }
    if (b.hard) {
      air.tones.crumple()
      air.chase.shake = 0.7
      for (let i = 0; i < 12; i++) {
        air.fx.leaf(
          p,
          {
            x: b.nx * 3 + (Math.random() - 0.5) * 4,
            y: b.ny * 3 + (Math.random() - 0.5) * 4,
            z: b.nz * 2 + Math.random() * 3,
          },
          '#f7f3e6',
          0.13,
          1.6,
          2,
        )
      }
      break
    }
    if (plane.down) {
      air.tones.land()
      break
    }
    air.tones.rustle(0.07)
    air.fx.leaf(p, { x: b.nx * 2, y: b.ny * 2, z: 1 }, '#f7f3e6', 0.07, 0.8, 2)
  }
  // Water: the end of it, or a stone's throw.
  const wet = solid.water(p.x, p.y)
  if (p.z < wet + 0.1 && p.z > wet - 1.5 && !plane.down) {
    if (kept.wax > 1 && plane.v > 6 && plane.pitch > -0.8 && f.skim < 9) {
      p.z = wet + 0.14
      plane.pitch = 0.3
      plane.v *= 0.93
      plane.knock.z = 2.4
      f.skim++
      game.gain(10)
      air.tones.splash()
      air.board.pop(['Skip', 'Skip, skip', 'And again', 'Stone cold'][Math.min(3, f.skim - 1)]!, money(10))
      for (let i = 0; i < 12; i++) {
        air.fx.bit(
          p,
          { x: (Math.random() - 0.5) * 3, y: (Math.random() - 0.5) * 3, z: 2 + Math.random() * 2 },
          '#dff2ff',
          0.09,
          0.7,
          9,
        )
      }
    } else {
      plane.down = true
      plane.v = 0
      p.z = wet + 0.06
      f.land = 'water'
      air.tones.splash()
      for (let i = 0; i < 26; i++) {
        air.fx.bit(
          p,
          { x: (Math.random() - 0.5) * 4, y: (Math.random() - 0.5) * 4, z: 2 + Math.random() * 3.5 },
          '#dff2ff',
          0.1,
          0.9,
          9,
        )
      }
    }
  }
  const moved = p.distanceTo(was)
  if (!plane.down && !plane.crumpled) {
    f.time += dt
    // Only new ground counts: round and round is not far.
    const cell = Math.floor(p.x / 6) * 1000 + Math.floor(p.y / 6)
    if (!game.trod.has(cell)) {
      game.trod.add(cell)
      game.owed += 6
    }
    const by = Math.min(game.owed, moved * 1.3)
    game.owed -= by
    f.far += by
    game.gain(by * 0.75)
    f.low = Math.min(f.low, p.z)
    f.climb = Math.max(f.climb, p.z - f.low)
    f.fast = Math.max(f.fast, plane.v)
    air.crowd.update(dt, p, plane.v, plane.close)
  }
  game.along(dt, moved, real)
  // Shop air.
  for (const b of game.blowers) {
    if (b.done || b.p.distanceToSquared(p) > 9) {
      continue
    }
    v_.subVectors(p, b.p)
    const x = v_.dot(b.dir)
    if (Math.abs(x) > 0.7 || Math.sqrt(Math.max(0, v_.lengthSq() - x * x)) > b.r + 0.35) {
      continue
    }
    b.done = true
    b.at = air.time
    // Against the wind it is just a ring.
    if (plane.fwd.dot(b.dir) < -0.2) {
      air.tones.no()
      continue
    }
    plane.stall = 0
    plane.v = Math.min(plane.fold.speed * 2.6, Math.max(plane.v, plane.fold.speed * 1.2) + 4)
    plane.thrust = Math.max(plane.thrust, 3)
    plane.knock.addScaledVector(b.dir, 2.5)
    game.blowTo.copy(b.to)
    game.blowFor = 1
    f.blown++
    f.mult = Math.min(12, f.mult + 0.25)
    game.gain(8)
    air.tones.throwIt(1)
    air.tones.star(3 + f.blown * 2)
    air.chase.shake = Math.max(air.chase.shake, 0.4)
    air.board.pop('Shop air', `×${f.mult}`)
    air.board.bump('tl')
    for (let i = 0; i < 22; i++) {
      const a = i * 0.7
      u_.crossVectors(b.dir, Math.abs(b.dir.z) > 0.9 ? X : Z).normalize()
      w_.crossVectors(u_, b.dir)
      air.fx.spark(
        v_
          .copy(b.p)
          .addScaledVector(u_, Math.cos(a) * b.r)
          .addScaledVector(w_, Math.sin(a) * b.r),
        { x: b.dir.x * 16, y: b.dir.y * 16, z: b.dir.z * 16 },
        '#e4f3ff',
        0.04,
        0.5,
        0.09,
        0,
        2,
      )
    }
  }
  // Small change.
  if ((game.chainFor -= dt) < 0) {
    game.chain = 0
  }
  for (const n of game.nuts) {
    if (n.got >= 0) {
      continue
    }
    const d = n.p.distanceTo(p)
    if (d > (n.gold ? 2 : 1.5)) {
      // Near enough: it comes along.
      if (d < 3.4 && !plane.down && !plane.crumpled) {
        n.home ??= n.p.clone()
        n.p.addScaledVector(
          v_.subVectors(p, n.p).divideScalar(d),
          Math.min(d, dt * (plane.v + 5) * (1 - (d - 1.5) / 2.4)),
        )
      }
      continue
    }
    n.got = air.time
    f.nuts++
    game.gain(n.gold ? 20 : 3)
    if (n.gold) {
      air.tones.coin()
    }
    air.tones.star(game.chain++)
    game.chainFor = 1.6
    for (let i = 0; i < 5; i++) {
      air.fx.spark(
        n.p,
        { x: (Math.random() - 0.5) * 5, y: (Math.random() - 0.5) * 5, z: Math.random() * 4 },
        '#ffd257',
        0.04,
        0.35,
        0.05,
        6,
      )
    }
    air.fx.glow(n.p, { x: 0, y: 0, z: 0 }, '#ffcf4a', 0.9, 0.25, 2)
  }
  // A sheet one comes near to comes along: it is loose, after all.
  if (!plane.down && !plane.crumpled) {
    for (const l of game.lost) {
      if (!game.isOut(l)) {
        continue
      }
      const d = l.at.distanceTo(p)
      const pull = kept.sheets.length !== 0 ? 3.6 : 6.5
      if (d < pull && d > 1) {
        l.at.addScaledVector(
          v_.subVectors(p, l.at).divideScalar(d),
          Math.min(d, dt * (plane.v + 3) * (1 - d / pull) * 1.6),
        )
        l.mesh.position.copy(l.at)
      }
    }
  }
  for (const [i, l] of game.lost.entries()) {
    if (
      game.isOut(l) &&
      l.at.distanceTo(p) < (kept.sheets.length !== 0 ? 1.8 : 2.8) + 0.35 * clamp(game.dry - 3, 0, 13)
    ) {
      game.found(i)
    }
  }
  // Close past a roof is as good as on it.
  if (!plane.crumpled && game.flight.time > 2) {
    for (let i = 0; i < game.places.length; i++) {
      if (!kept.open.includes(i) && game.places[i]!.at.distanceTo(p) < 4.5) {
        game.unlock(i)
        game.save()
      }
    }
  }
  if (game.window && !kept.done && v_.copy(game.window.at).distanceTo(p) < 1.5 + 0.3 * clamp(game.dry - 2, 0, 10)) {
    game.deliver()
    return
  }
  if (!plane.down && !plane.crumpled) {
    const s = game.squeeze.update(dt, plane)
    if (game.squeeze.now !== 0 && game.squeeze.now < 2.9 && air.slow > 0.95) {
      air.linger(0.05, 0.62)
    }
    if (s) {
      const [name, k] = fit(s.w / 4.8)
      const g = air.chart.gaps.find((q) =>
        q.path.some((v, i) => i % 3 === 0 && Math.abs(i - q.mid) < 9 && v.distanceTo(s.at) < 2.4),
      )
      f.gaps++
      if (k > 3) {
        f.tight++
      }
      f.mult = Math.min(12, f.mult + (k > 3 ? 0.5 : 0.25))
      const pay = [0, 6, 12, 22, 40, 70][k]! * (g ? 1.5 : 1)
      game.gain(pay)
      kept.gaps++
      if (g) {
        f.through.add(g.id)
      }
      air.tones.slip(k / 5)
      air.board.pop(g ? g.name : name, g ? `${name}, ${g.size}` : `×${f.mult}`, k > 3 ? 'good' : '')
      air.board.bump('tl')
    } else {
      for (const g of air.chart.gaps) {
        if (
          !f.through.has(g.id) &&
          kept.orders.some((o) => o.id === g.id && o.what === 'gap') &&
          g.at.distanceTo(p) < g.r + 0.8
        ) {
          f.through.add(g.id)
        }
      }
    }
    game.check()
  }
  const gone = p.z < min.z - 15 || p.x < min.x - 44 || p.x > max.x + 44 || p.y < min.y - 44 || p.y > max.y + 44
  if (gone && game.over === 0) {
    f.land = 'gone'
    game.finish()
  } else if (plane.down || (plane.crumpled && plane.knock.length() < 0.5)) {
    game.over += dt
    if (game.over > (plane.crumpled ? 0.7 : 0.55)) {
      game.finish()
    }
  }
  if (plane.crumpled) {
    game.over += dt * 0.4
    if (game.over > 1) {
      game.finish()
    }
  }
  if (game.hintAt > 0 && (game.hintAt -= dt) <= 0) {
    air.board.hint('')
  }
  const flag = kept.flags[kept.from]
  if (flag && f.far > flag.far && f.far - moved * 1.4 <= flag.far && flag.far > 60) {
    air.board.pop('Farther than ever', 'from here', 'good')
    air.tones.star(9)
  }
}

/** Close along something: the closer, the finer the finish. It pays, and it feeds the multiplier. */
export const flyAlongSurface = (game: Paperplane, dt: number, moved: number, real: number) => {
  const { air, plane, flight: f } = game
  const { p } = plane
  const h = plane.close < 2.2 ? air.solid.near(p, 1.5, 0.16) : null
  const was = game.near
  game.near = h && !plane.down && !plane.crumpled ? h.d : 9
  const near = game.near < 1.15 && plane.v > 5
  if (near && h) {
    if (was > 1.15 && game.brushFor === 0) {
      air.tones.whizz(0.35 + plane.v * 0.03)
    }
    game.brush += moved * 1.3
    game.brushed = h.what
    game.brushAt = game.brushAt !== 0 ? mix(game.brushAt, h.d, Math.min(1, dt * 3)) : h.d
    game.brushFor = 0.4
    air.chase.shake = Math.max(air.chase.shake, clamp((plane.v - 6) / 8) * clamp(1.25 - h.d) * 0.42)
    if (Math.random() < real * (18 + plane.v * 2)) {
      air.fx.leaf(
        v_.set(h.x, h.y, h.z),
        {
          x: plane.fwd.x * plane.v * 0.35 + h.nx * 1.6 + (Math.random() - 0.5) * 2,
          y: plane.fwd.y * plane.v * 0.35 + h.ny * 1.6 + (Math.random() - 0.5) * 2,
          z: h.nz * 1.6 + Math.random() * 1.4,
        },
        DUST[h.what] ?? '#d8d0bf',
        0.055 + Math.random() * 0.05,
        0.9,
        2.5,
      )
    }
    return
  }
  if (game.brushFor > 0 && (game.brushFor -= dt) > 0 && !plane.down && !plane.crumpled) {
    return
  }
  if (game.brush > 10 && !plane.crumpled) {
    const m = Math.round(game.brush)
    f.brush += m
    f.mult = Math.min(12, f.mult + 0.25)
    game.gain(m * (game.brushAt < 0.6 ? 2.2 : 1.4))
    air.board.pop(
      game.brushAt < 0.5 ? 'Ra 0.4' : game.brushAt < 0.7 ? 'Ra 0.8' : game.brushAt < 0.9 ? 'Ra 1.6' : 'Ra 3.2',
      `${m} m along the ${NEAR[h?.what ?? game.brushed] ?? 'wall'}, ×${f.mult}`,
      game.brushAt < 0.7 ? 'good' : '',
    )
    air.board.bump('tl')
    air.tones.slip(0.4)
  }
  game.brush = game.brushFor = game.brushAt = 0
}

/** The paper knows a little where one wants to go: towards the next nut of a row, or a sheet that is nearly straight ahead. Whoever steers elsewhere goes elsewhere. */
export const leanIn = (game: Paperplane) => {
  const { air, plane, stick } = game
  const { pilot } = air
  stick.x = pilot.x
  stick.y = pilot.y
  if ((pilot.bot && !pilot.bot.soft) || game.blowFor > 0) {
    return
  }
  const { p } = plane
  let [best, score, most] = [null as Vector3 | null, 1e9, 0]
  const look = (q: Vector3, far: number, near: number, wide: number, k: number) => {
    const d = q.distanceToSquared(p)
    if (d > far * far || d < near * near) {
      return
    }
    const l = Math.sqrt(d)
    const e = Math.acos(clamp(v_.subVectors(q, p).dot(plane.fwd) / l, -1, 1))
    if (e > wide) {
      return
    }
    const s = e * 20 + l - k * 20
    if (s < score) {
      score = s
      best = q
      most = k * clamp((wide - e) * 4)
    }
  }
  for (const n of game.nuts) {
    if (n.got < 0) {
      look(n.p, 14, 2.2, 0.55, 0.42)
    }
  }
  for (const l of game.lost) {
    if (game.isOut(l)) {
      look(l.at, 34, 1.5, 0.7, game.kept.throws < 3 ? 0.82 : 0.62)
    }
  }
  for (const b of game.blowers) {
    if (!b.done && plane.fwd.dot(b.dir) > 0.1) {
      look(b.p, 22, 1.5, 0.5, 0.55)
    }
  }
  if (game.window && !game.kept.done) {
    look(game.window.at, 30, 1, 0.6, 0.55)
  }
  // A gap that one is heading for goes before everything.
  const f = needle(air.chart.gaps, p, plane.fwd, 2 + plane.v * 0.3, u_)
  plane.help = 0.8
  if (f > 0.1) {
    best = u_.clone()
    most = f * 0.72
    plane.help = 0.8 - f * 0.5
  }
  if (!best) {
    return
  }
  v_.subVectors(best, p)
  const x = clamp(-turnTo(plane.yaw, Math.atan2(v_.y, v_.x)) * 2.4, -1, 1)
  const trim = -Math.asin(clamp(1 / plane.fold.glide, 0, 0.5))
  const rise = Math.atan2(v_.z, Math.hypot(v_.x, v_.y)) - trim * 0.7
  const y = clamp(rise > 0 ? rise / 0.95 : rise / 1.12, -0.8, plane.v > plane.fold.speed * 0.9 ? 0.7 : 0.2)
  if (stick.x * x < -0.18 || Math.abs(stick.y - y) > 0.75) {
    most *= 0.15
  }
  stick.x = mix(stick.x, x, most)
  stick.y = mix(stick.y, y, most)
}
