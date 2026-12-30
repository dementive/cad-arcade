/* Errands of drifting things and the city's own services. */
import { must, or } from '../../../core/must'
import { Vector3 } from 'three'
import { FLEET } from './craft-floaters'
import { lie, type Lie, smooth } from './routes'
import type { Skyway } from './traffic'

import type { Errand } from './errands'
import { a_, b_, PI, across, hop, round, open, solo, back, wind } from './errand-tools'

export const CITY_ERRANDS: Array<Errand> = [
  {
    id: 'balloons',
    hours: [5.4, 9.5],
    weight: 4,
    wind: 0.34,
    rain: 0.02,
    rest: 900,
    *plan(w) {
      const [dx, dy] = wind(w)
      const n = 6
      const first = Math.floor(w.rng.next() * FLEET.length)
      const s: Array<ReturnType<Skyway['squad']>> = []
      for (let i = 0; i < n; i++) {
        s.push(w.squad(`balloon${(first + i * 3) % FLEET.length}`))
        yield
      }
      const v = 2.4
      const long = w.long * 0.9 + 110
      // Now and not later: the next one to be planned looks at other heights.
      const high = Math.max(w.max.z, w.busy - 4) + 11 + w.lift
      const at = (t: number, out: Lie, i = 0) => {
        const [side, on] = [(i - (n - 1) / 2) * 15, ((i * 7) % 5) * 7 - 14]
        const d = -long / 2 + t * v + on
        out.x = w.mid.x + dx * d - dy * (side + Math.sin(t * 0.05 + i) * 1.5)
        out.y = w.mid.y + dy * d + dx * (side + Math.sin(t * 0.05 + i) * 1.5)
        out.z = high + ((i * 5) % 7) * 2.6 + Math.sin(t * 0.13 + i * 2.1) * 1.6
        out.yaw = i * 1.7 + t * 0.04
        out.pitch = Math.sin(t * 0.5 + i) * 0.02
        out.bank = Math.cos(t * 0.43 + i) * 0.02
      }
      const l = lie()
      return {
        card: {
          icon: 'balloon',
          tone: 'rose',
          title: 'Balloon fleet',
          sub: 'Dawn launch, no steering',
          text: w.any([
            'Landing site: to be announced by gravity.',
            'The nut is the favorite. The nut has let it go to its head.',
          ]),
        },
        life: long / v,
        r: 4.2,
        count: n,
        distance: 26,
        outside: 1.3,
        news: 'Balloon fleet lifts off at dawn. One of them is a nut',
        lead: at,
        draw: (t, _dt, k) =>
          s.forEach((q, i) => {
            at(t, l, i)
            q.set(0, l, k, t)
          }),
      }
    },
  },
  {
    id: 'sonde',
    hours: [5, 23],
    weight: 0.8,
    wind: 0.6,
    *plan(w) {
      const s = open(w, 1.5)
      if (!s) {
        return null
      }
      const [dx, dy] = wind(w)
      const q = w.squad('sonde')
      const life = (w.max.z + 74 - s.z) / 3.4
      const lead = (t: number, out: Lie) => {
        const z = s.z + 1.6 + t * 3.4
        const d = Math.max(0, z - w.max.z - 4) * 0.45
        out.x = s.x + dx * d
        out.y = s.y + dy * d
        out.z = z
        out.yaw = t * 0.4
        out.pitch = Math.sin(t * 1.4) * 0.09
        out.bank = Math.cos(t * 1.1) * 0.09
      }
      const l = lie()
      yield
      return {
        card: {
          icon: 'balloon',
          tone: 'rose',
          title: 'Weather balloon',
          sub: 'Goes up to ask',
          text: 'Report so far: it is colder up here. Requests a jacket.',
        },
        life,
        r: 1.8,
        distance: 7,
        lead,
        draw: (t, _dt, k) => {
          lead(t, l)
          q.set(0, l, (0.8 + (0.6 * t) / life) * (t > life - 1.6 ? 1 : k), t)
        },
        over: () => {
          lead(life, l)
          for (let i = 0; i < 12; i++) {
            w.smoke.puff(
              l.x,
              l.y,
              l.z + 1,
              '#ffffff',
              0.5,
              0.9,
              (Math.random() - 0.5) * 9,
              (Math.random() - 0.5) * 9,
              (Math.random() - 0.5) * 9,
            )
          }
        },
      }
    },
  },
  {
    id: 'lanterns',
    hours: [20.3, 23.8],
    weight: 1.3,
    wind: 0.36,
    rain: 0.02,
    *plan(w) {
      const s = open(w, 3)
      if (!s) {
        return null
      }
      const [dx, dy] = wind(w)
      const n = 38
      const q = w.squad('lantern', n)
      const seed = Array.from({ length: n }, () => [w.rng.next(), w.rng.next(), w.rng.next()])
      // Straight up until they are clear of whatever stands downwind, then off with the wind.
      let calm = w.max.z
      for (let d = 0; d <= 18; d += 1.5) {
        for (let v = -1; v <= 1; v += 0.5) {
          calm = Math.max(
            calm,
            w.top(s.x + dx * d - dy * v * (s.r + d * 0.2), s.y + dy * d + dx * v * (s.r + d * 0.2)) + 1.2,
          )
        }
      }
      const at = (t: number, out: Lie, i: number) => {
        const [a = 0, b = 0, c = 0] = seed[i]!
        const u = Math.max(0, t - i * 0.55)
        const up = (1.5 + c * 0.7) * u
        const d = Math.max(0, s.z + up - calm) * (0.7 + c * 0.4)
        const r = (1 + Math.max(0, s.z + up - calm) * 0.05) * Math.sqrt(b) * s.r * 0.7
        out.x = s.x + Math.cos(a * 6.28) * r + dx * d + Math.sin(u * 0.5 + a * 9) * 0.4
        out.y = s.y + Math.sin(a * 6.28) * r + dy * d + Math.cos(u * 0.4 + b * 9) * 0.4
        out.z = s.z + 0.5 + up
        out.yaw = a * 6
        out.pitch = Math.sin(u + a * 9) * 0.06
        out.bank = 0
        return u
      }
      const l = lie()
      yield
      return {
        card: {
          icon: 'lamp-pendant',
          title: 'Sky lanterns',
          sub: 'One for every scrapped part',
          text: 'It is a quiet evening. There are quite a few.',
        },
        life: 78,
        r: 6,
        distance: 17,
        outside: 0.9,
        lead: (t, out) => void at(t, out, 4),
        draw: (t, _dt, k) => {
          for (let i = 0; i < n; i++) {
            const u = at(t, l, i)
            q.set(i, l, u > 0 ? smooth(0, 1.5, u) * k * 0.85 : 0, t)
          }
        },
      }
    },
  },
  {
    id: 'police',
    hours: [0, 24],
    weight: 0.8,
    wind: 0.75,
    rain: 0.8,
    snow: 0.8,
    *plan(w) {
      const s = w.trouble ?? open(w, 1.5)
      if (!s) {
        return null
      }
      const c = yield* round(
        w,
        s,
        9,
        2.4,
        s.z + 11 + w.lift,
        {
          speed: (k) => 15 - 7.5 * smooth(0.12, 0.35, k) * (1 - smooth(0.68, 0.9, k)),
          radius: 7.5,
          wide: 1.7,
          clear: 4,
          climb: 0.6,
          lean: 0.45,
        },
        1,
        200,
      )
      if (!c) {
        return null
      }
      const here = !!w.trouble
      const lamp = w.lamp
      return solo(w, c, 'police', {
        card: {
          icon: 'police-car',
          title: 'Police, air wing',
          sub: here ? 'At the scene' : 'Looking for somebody',
          text: here
            ? 'Everybody please step back. It is only a very large tool.'
            : w.any(['Suspect described as 10 mm, chrome, hexagonal.', 'A pigeon has been seen parking on the datum.']),
        },
        r: 2.2,
        distance: 9,
        outside: 0.9,
        over: () => {
          lamp.visible = false
        },
        also: (t, _dt, l, k) => {
          l.pitch -= 0.1
          const night = w.u.uNight.value
          lamp.visible = night > 0.25
          if (!lamp.visible) {
            return
          }
          const p = back(l, 0.6, 0, -0.4)
          const to = [s.x + Math.sin(t * 0.6) * 3, s.y + Math.cos(t * 0.47) * 3, s.z]
          const d = new Vector3(to[0]! - p.x, to[1]! - p.y, to[2]! - p.z)
          const long = d.length()
          lamp.position.copy(p)
          lamp.quaternion.setFromUnitVectors(new Vector3(0, 0, -1), d.divideScalar(long))
          const wide = Math.min(1.7, long * 0.09)
          lamp.scale.set(wide, wide, long)
          lamp.material.uniforms.on.value = night * k * 0.32
        },
      })
    },
  },
  {
    id: 'news',
    hours: [6, 23],
    weight: 0.8,
    wind: 0.6,
    rain: 0.6,
    snow: 0.7,
    *plan(w) {
      const s = w.trouble ?? { x: w.level.main.spot[0], y: w.level.main.spot[1], z: w.level.main.z }
      const c = yield* round(
        w,
        s,
        15,
        1.7,
        s.z + 16 + w.lift,
        {
          speed: (k) => 14 - 7 * smooth(0.12, 0.35, k) * (1 - smooth(0.68, 0.9, k)),
          radius: 10,
          wide: 1.7,
          clear: 5,
          climb: 0.55,
          lean: 0.4,
        },
        -1,
        200,
      )
      return (
        c &&
        solo(w, c, 'news', {
          card: {
            icon: 'video-camera',
            title: 'Channel 0.4 News',
            sub: w.trouble ? 'Live from above' : 'Traffic report',
            text: w.trouble
              ? '“Viewers are advised to be somewhere else.”'
              : w.any(['Traffic: there is some. Back to the studio.', 'The jam at the roundabout is now a landmark.']),
          },
          r: 2.2,
          distance: 9,
          outside: 1,
          also: (_t, _dt, l) => {
            l.pitch -= 0.09
          },
        })
      )
    },
  },
  {
    id: 'rescue',
    hours: [6, 21],
    weight: 1.1,
    wind: 0.7,
    rain: 0.6,
    snow: 0.8,
    *plan(w) {
      const s = w.sites.cliffs.length !== 0 ? w.any(w.sites.cliffs.slice(0, 8)) : open(w, 1.5)
      if (!s) {
        return null
      }
      const top = Math.max(
        ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => w.top(s.x + Math.cos(i * 0.785) * 1.8, s.y + Math.sin(i * 0.785) * 1.8)),
        s.z,
      )
      const hover = Math.max(s.z + 6.5, top + 3.5) + w.lift * 0.4
      const a = w.rng.next() * 6.28
      const [p, q] = [w.rim(a, 190), w.rim(a + 1.7, 190)]
      const way = yield* hop(
        w,
        [
          { x: p[0], y: p[1], z: w.max.z + 24, stay: 0 },
          { x: s.x, y: s.y, z: hover, stay: 15 },
          { x: q[0], y: q[1], z: w.max.z + 24, stay: 0 },
        ],
        { speed: 14, clear: 3, wide: 1.6, radius: 9 },
      )
      if (!way) {
        return null
      }
      const [h, man] = [w.squad('rescue'), w.squad('person', 2, ['#e2542b', '#3f7d8f'])]
      const [l, m] = [lie(), lie()]
      return {
        card: {
          icon: 'drone',
          title: 'Wall rescue',
          sub: 'Winch, 40 m, tested Thursday',
          text: w.any([
            'Hiker went over the edge break. It was only 45 degrees.',
            'He said he was fine. He said it for six hours.',
          ]),
        },
        life: way.life,
        r: 2.3,
        distance: 9.5,
        outside: 0.8,
        lead: way.lead,
        draw: (t, _dt, k) => {
          way.lead(t, l)
          l.pitch -= 0.08
          h.set(0, l, k, t)
          // Down with one, up with two.
          const u = t - way.at[1]!
          const out = u < 1 ? 0 : u < 6 ? smooth(1, 6, u) : u < 9 ? 1 : 1 - smooth(9, 14, u)
          const hook = back(l, 0.02, 0.42, 0.2).clone()
          const z = hook.z - 0.5 - (hook.z - 0.5 - s.z) * out
          const on = u > 1 && u < 14
          m.x = hook.x + Math.sin(t * 1.7) * 0.12 * out * (1 - out) * 4
          m.y = hook.y
          m.z = z
          m.yaw = t * 0.6
          m.pitch = 0
          m.bank = 0
          man.set(0, m, on ? 1 : 0, t)
          if (on) {
            w.ropes.line(hook.x, hook.y, hook.z, m.x, m.y, m.z + 0.36, 0.014, '#d9dde0')
          }
          // Whoever is waiting stands there until somebody comes for them.
          const up = u > 8.8
          m.x = up ? m.x + 0.14 : s.x + 0.4
          m.y = up ? m.y : s.y + 0.42
          m.z = up ? z : s.z
          m.yaw = up ? m.yaw + PI : Math.sin(t) * 0.4
          man.set(1, m, u < 14 && u > -18 ? 1 : 0, t)
        },
      }
    },
  },
  {
    id: 'crane',
    hours: [7, 18],
    weight: 1,
    wind: 0.35,
    *plan(w) {
      const s = open(w, 2)
      if (!s) {
        return null
      }
      const a = w.rng.next() * 6.28
      const [p, q] = [w.rim(a, 190), w.rim(a - 1.4, 190)]
      const hover = Math.max(s.z + 11, w.top(s.x, s.y) + 9) + w.lift * 0.3
      const way = yield* hop(
        w,
        [
          { x: p[0], y: p[1], z: w.max.z + 26, stay: 0 },
          { x: s.x, y: s.y, z: hover, stay: 13 },
          { x: q[0], y: q[1], z: w.max.z + 26, stay: 0 },
        ],
        { speed: 11, clear: 8, wide: 2.4, radius: 14, climb: 0.5 },
      )
      if (!way) {
        return null
      }
      const [h, tool] = [w.squad('crane'), w.squad('cutter')]
      const [l, m] = [lie(), lie()]
      let [sx, sy] = [0, 0]
      return {
        card: {
          icon: 'crane',
          title: 'Sky crane',
          sub: 'Carries one end mill',
          text: w.any([
            'T4, three flutes, eleven tonnes. Sign here.',
            'It would not fit in the elevator. They measured after.',
          ]),
        },
        life: way.life,
        r: 3.4,
        count: 2,
        distance: 14,
        outside: 0.8,
        news: 'Large tool delivered by air. Nobody remembers ordering it',
        lead: (t, out, i = 0) => {
          way.lead(t, out)
          if (i !== 0) {
            out.z -= 5
          }
        },
        draw: (t, dt, k) => {
          way.lead(t, l)
          l.pitch -= 0.05
          h.set(0, l, k, t)
          const u = t - way.at[1]!
          const hook = back(l, 0.1, 0, 0).clone()
          const down = smooth(1, 8, u)
          const high = s.z + 3.25
          const free = hook.z - 3.2
          way.lead(Math.max(0, t - 0.5), a_)
          way.lead(t, b_)
          // What hangs lags behind.
          const g = Math.min(1, dt * 2.5)
          sx += ((a_.x - b_.x) * 0.14 - sx) * g
          sy += ((a_.y - b_.y) * 0.14 - sy) * g
          const left = u > 9
          m.x = left ? s.x : hook.x + sx * (1 - down)
          m.y = left ? s.y : hook.y + sy * (1 - down)
          m.z = left ? high : free + (high - free) * down
          m.yaw = left ? 0 : (1 - down) * Math.sin(t * 0.4) * 0.7
          m.pitch = 0
          m.bank = 0
          tool.set(0, m, k, t)
          if (!left) {
            w.ropes.line(hook.x, hook.y, hook.z, m.x, m.y, m.z, 0.03, '#5b626a')
          }
        },
      }
    },
  },
  {
    id: 'courier',
    hours: [7, 22],
    weight: 1.4,
    wind: 0.4,
    rain: 0.2,
    *plan(w) {
      const [shops, homes] = [
        w.level.spots.filter((s) => s.kind === 'shop'),
        w.level.spots.filter((s) => s.kind === 'home' && s.door && !s.bracket),
      ]
      if (shops.length === 0 || homes.length === 0) {
        return null
      }
      const a = w.any(shops)
      const b = homes
        .map((h) => [h, Math.hypot(h.x - a.x, h.y - a.y)] as const)
        .filter(([, d]) => d > 12 && d < 70)
        .sort(() => w.rng.next() - 0.5)[0]?.[0]
      if (!b) {
        return null
      }
      const roof = w.top(a.x, a.y)
      // Out into the street from the door, where there is room for blades.
      const [dx, dy] = [must(b.door, 'door')[0] - b.x, must(b.door, 'door')[1] - b.y]
      const n = or(Math.hypot(dx, dy), 1)
      const [x, y] = [must(b.door, 'door')[0] + (dx / n) * 0.7, must(b.door, 'door')[1] + (dy / n) * 0.7]
      const over = Math.max(b.z + 3, w.top(x, y) + 1.4)
      if (over > b.z + 9) {
        return null
      }
      const way = yield* hop(
        w,
        [
          { x: a.x, y: a.y, z: roof + 0.35, stay: 2 },
          { x, y, z: over, stay: 9 },
          { x: a.x, y: a.y, z: roof + 0.35, stay: 2 },
        ],
        { speed: 6, clear: 1.3, wide: 0.6, radius: 4, climb: 1, ground: [true, true] },
      )
      if (!way) {
        return null
      }
      const [d, box] = [w.squad('courier'), w.squad('parcel')]
      const [l, m] = [lie(), lie()]
      return {
        card: {
          icon: 'package',
          title: 'Parcel drone',
          sub: `For ${b.name ?? 'a house down the road'}`,
          text: w.any([
            'Contents: a smaller box.',
            'Leaves it with a neighbor. The neighbor is a cat.',
            'Delivered. Signed for by gravity.',
          ]),
        },
        life: way.life,
        r: 0.9,
        distance: 4.4,
        outside: 0.8,
        lead: way.lead,
        draw: (t, _dt, k) => {
          way.lead(t, l)
          l.pitch -= 0.12
          d.set(0, l, k * 1.1, t)
          const u = t - way.at[1]!
          const down = smooth(1.5, 5, u)
          const left = u > 5.6
          const z = left ? b.z + 0.14 : l.z - 0.12 - (l.z - 0.12 - b.z - 0.14) * down
          m.x = left ? x : l.x
          m.y = left ? y : l.y
          m.z = z
          m.yaw = left ? 0.4 : l.yaw * (1 - down) + 0.4 * down
          box.set(0, m, k * (u > 22 ? 0 : 1), t)
          const hook = left ? l.z - 0.2 - (l.z - 0.3 - b.z) * (1 - smooth(5.6, 8, u)) : z
          if (u > 1.5 && u < 8) {
            w.ropes.line(l.x, l.y, l.z - 0.05, l.x, l.y, hook, 0.012, '#d9dde0')
          }
        },
      }
    },
  },
  {
    id: 'probe',
    hours: [6, 23],
    weight: 0.9,
    wind: 0.4,
    rain: 0.2,
    *plan(w) {
      const l0 = w.sites.cliffs
      if (l0.length < 3) {
        return null
      }
      const s = w.any(l0)
      const list = [...l0]
        .sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))
        .slice(0, 4)
      const c = yield* across(w, {
        high: 3,
        hug: true,
        speed: 4.2,
        radius: 5,
        wide: 0.7,
        clear: 1.6,
        climb: 0.8,
        far: 40,
        via: list.map((q) => [q.x + must(q.dx, 'dx') * 1.5, q.y + must(q.dy, 'dy') * 1.5] satisfies [number, number]),
      })
      return (
        c &&
        solo(w, c, 'probe', {
          card: {
            icon: 'magnifying-glass',
            title: 'Inspection drone',
            sub: 'Measures everything, says nothing',
            text: w.any([
              '4 million points so far. All of them “fine”.',
              'Your roof is 0.03 out of flat. It will be in the report.',
            ]),
          },
          r: 1,
          distance: 4.6,
          scale: 1.1,
          also: (t, _dt, l) => {
            const [sx, sy] = [-Math.sin(l.yaw) * Math.sin(t * 3.1) * 1.5, Math.cos(l.yaw) * Math.sin(t * 3.1) * 1.5]
            const z = w.top(l.x + sx, l.y + sy)
            if (z > l.z - 40) {
              w.rays.line(l.x, l.y, l.z - 0.22, l.x + sx, l.y + sy, z, 0.022, '#ff3322')
            }
          },
        })
      )
    },
  },
]
