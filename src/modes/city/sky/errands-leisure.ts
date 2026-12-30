/* Errands for fun and for science: shows, gliders, kites, divers and the station. */
import { must } from '../../../core/must'
import { Color } from 'three'
import { lie, type Lie, type Site, smooth } from './routes'
import type { Draft } from './traffic'

import type { Errand } from './errands'
import { PI, across, open, near, glide, solo, wind } from './errand-tools'
import { COUNT, PICTURES } from './errand-signs'

export const LEISURE: Array<Errand> = [
  {
    id: 'show',
    hours: [20.3, 23.6],
    weight: 1.5,
    wind: 0.36,
    rain: 0.02,
    rest: 900,
    *plan(w) {
      const s = open(w, 3) ?? { x: w.mid.x, y: w.mid.y, z: w.max.z, r: 3 }
      const q = w.squad('spark', COUNT)
      const big = Math.min(19, Math.max(11, w.long * 0.08))
      const [cx, cy, cz] = [w.mid.x, w.mid.y, Math.max(w.max.z, w.busy) + big + 9 + w.lift]
      const pics = [...PICTURES]
        .sort(() => w.rng.next() - 0.5)
        .slice(0, 4)
        .map((p) => ({ at: p.of(), c: new Color(p.color) }))
      yield
      const grid = Array.from({ length: COUNT }, (_, i) => [
        s.x + ((i % 12) - 5.5) * 0.5,
        s.y + (Math.floor(i / 12) - 5) * 0.5,
        s.z + 0.4,
      ])
      // It leans back a little, so that it can be read from above as well as from the street.
      const spot = (k: number, i: number) => {
        if (k < 0 || k >= pics.length) {
          return grid[i]!
        }
        const p = pics[k]!.at[i % pics[k]!.at.length]!
        return [cx + p[0] * big, cy + p[1] * big * 0.62, cz + p[1] * big * 0.78]
      }
      const [hold, move] = [8, 4]
      const life = (pics.length + 1) * (hold + move)
      const col = new Color()
      const l = lie()
      return {
        card: {
          icon: 'sparkle',
          tone: 'violet',
          title: 'Drone show',
          sub: `${COUNT} lights, one program`,
          text: 'Three-axis, all night. If one goes out they pretend it was a period.',
        },
        life,
        r: big + 1,
        distance: 46,
        outside: 0.2,
        news: 'Drone show tonight. Bring a chair and a sense of tolerance',
        lead: (t, out) => {
          const k = smooth(move * 0.4, move + 2, t) * (1 - smooth(life - move - 2, life - move * 0.4, t))
          const u = smooth(0, move * 0.7, t) * (1 - smooth(life - move * 0.7, life, t))
          out.x = s.x + (cx - s.x) * k
          out.y = s.y + (cy - s.y) * k
          out.z = s.z + 0.5 + (cz - s.z) * u
          out.yaw = PI / 2
          out.pitch = 0
          out.bank = 0
        },
        draw: (t, _dt, k) => {
          const n = Math.floor(t / (hold + move)) - 1
          const f = smooth(0, move, t - (n + 1) * (hold + move))
          const [a, b] = [pics[Math.max(0, n)]?.c ?? pics[0]!.c, pics[Math.min(pics.length - 1, Math.max(0, n + 1))]!.c]
          // Straight up first and straight down last: there are houses.
          const [rise, sink] = [n < 0, n === pics.length - 1]
          for (let i = 0; i < COUNT; i++) {
            const g0 = Math.min(1, Math.max(0, f * 1.25 - (i / COUNT) * 0.25))
            const g = smooth(rise ? 0.4 : 0, sink ? 0.6 : 1, g0)
            const up = smooth(sink ? 0.4 : 0, rise ? 0.6 : 1, g0)
            const [p, e] = [spot(n, i), spot(n + 1, i)]
            l.x = p[0]! + (e[0]! - p[0]!) * g
            l.y = p[1]! + (e[1]! - p[1]!) * g + Math.sin(g * PI) * ((i % 5) - 2) * 0.8
            l.z = p[2]! + (e[2]! - p[2]!) * up
            q.set(i, l, k * (0.85 + 0.15 * Math.sin(t * 5 + i)), t)
            q.body.setColorAt(i, col.copy(a).lerp(b, g))
          }
          must(q.body.instanceColor, 'instanceColor').needsUpdate = true
        },
      }
    },
  },
  {
    id: 'paragliders',
    hours: [9, 19.5],
    weight: 1.5,
    wind: 0.42,
    rain: 0.02,
    *plan(w) {
      const s = w.sites.cliffs.length !== 0 ? w.any(w.sites.cliffs.slice(0, 8)) : null
      if (!s) {
        return null
      }
      const to = near(
        w,
        w.sites.open.filter((o) => o.z <= s.z + 4),
        s,
        8,
      )
      if (!to) {
        return null
      }
      const [dx, dy] = [must(s.dx, 'dx'), must(s.dy, 'dy')]
      const at = (along: number, out: number, up: number): [number, number, number] => [
        s.x - dy * along + dx * out,
        s.y + dx * along + dy * out,
        s.z + up + w.lift * 0.4,
      ]
      const tos = [
        to,
        ...w.sites.open
          .filter((o) => o.r > 1.2 && Math.hypot(o.x - s.x, o.y - s.y) < 70)
          .sort((e, f) => Math.abs(e.z - s.z) - Math.abs(f.z - s.z)),
      ]
      // To and fro along the edge, where the wind goes up.
      const c = yield* glide(
        w,
        [
          [s.x, s.y, s.z + 0.05],
          at(2, 6, 1.5),
          at(13, 8, 3.5),
          at(18, 13, 4),
          at(11, 15, 4.5),
          at(-11, 8, 5.5),
          at(-18, 13, 6),
          at(-11, 16, 6.5),
          at(11, 9, 7),
          at(18, 14, 7.5),
          at(9, 18, 7.5),
          at(-6, 14, 7),
        ],
        tos,
        6,
        { speed: 4.4, radius: 5, wide: 1.2, clear: 2, climb: 0.55, lean: 0.55 },
      )
      if (!c) {
        return null
      }
      const g = [w.squad('paraA'), w.squad('paraB'), w.squad('paraC')]
      const l = lie()
      const gap = 7.5
      return {
        card: {
          icon: 'parachute',
          title: 'Paragliders',
          sub: 'Riding the wall',
          text: w.any(['Warm air comes up the side. So do they.', 'He looked over the edge and the edge looked back.']),
        },
        life: c.time + gap * 2 + 2,
        r: 1.6,
        count: 3,
        distance: 6.5,
        outside: 0.9,
        lead: (t, out, i = 0) => void c.lieAt(Math.min(c.time - 0.1, Math.max(0, t - i * gap)), out),
        draw: (t, _dt, k) =>
          g.forEach((q, i) => {
            const u = t - i * gap
            c.lieAt(Math.min(c.time - 0.1, Math.max(0, u)), l)
            l.pitch *= 0.3
            q.set(0, l, k * smooth(0, 1, u) * (1 - smooth(c.time + 1, c.time + 2, u)) * 1.1, t)
          }),
      }
    },
  },
  {
    id: 'hang',
    hours: [9, 19.5],
    weight: 1.1,
    wind: 0.45,
    rain: 0.02,
    *plan(w) {
      const s = w.sites.cliffs.length !== 0 ? w.any(w.sites.cliffs.slice(0, 10)) : null
      if (!s) {
        return null
      }
      const to =
        w.some(w.sites.open.filter((o) => o.z < s.z - 1 && Math.hypot(o.x - s.x, o.y - s.y) > 18).slice(0, 6)) ??
        near(w, w.sites.open, s, 16)
      if (!to) {
        return null
      }
      const p = (a: number, o: number): [number, number] => [
        s.x - must(s.dy, 'dy') * a + must(s.dx, 'dx') * o,
        s.y + must(s.dx, 'dx') * a + must(s.dy, 'dy') * o,
      ]
      const tos = [
        to,
        ...w.sites.open
          .filter((o) => o.z < s.z + 1 && o.r > 1.4 && Math.hypot(o.x - s.x, o.y - s.y) < 80)
          .sort((e, f) => f.r - e.r),
      ]
      // To and fro over the drop first.
      const c = yield* glide(w, [[s.x, s.y, s.z + 0.1], p(-2, 9), p(9, 11), p(16, 17), p(6, 22), p(-9, 15)], tos, 7, {
        speed: (k) => 6 * Math.min(1, 0.25 + k * 9, 0.18 + (1 - k) * 9),
        radius: 5.5,
        wide: 1.4,
        clear: 2,
        climb: 0.34,
        lean: 0.8,
      })
      return (
        c &&
        solo(w, c, 'hang', {
          card: {
            icon: 'paper-plane-tilt',
            tone: 'rose',
            title: 'Hang glider',
            sub: 'One way, down',
            text: w.any([
              'Took the elevator up. Did not take the elevator down.',
              'Test flight 14. Flights 1 to 13 were “informative”.',
            ]),
          },
          r: 1.8,
          distance: 6,
          outside: 0.9,
          scale: 1.05,
        })
      )
    },
  },
  {
    id: 'kites',
    hours: [9.5, 19],
    weight: 2,
    wind: 0.6,
    rain: 0.02,
    rest: 500,
    *plan(w) {
      const [dx, dy] = wind(w)
      const n = 4
      const spots = (s: Site) =>
        Array.from({ length: n }, (_, i) => [
          s.x + Math.cos(i * 1.57 + 0.6) * Math.min(3, s.r * 0.6),
          s.y + Math.sin(i * 1.57 + 0.6) * Math.min(3, s.r * 0.6),
        ])
      // Room enough down the wind?
      const s = w.any(
        w.sites.open
          .filter(
            (o) =>
              o.r > 1.8 &&
              spots(o).every(([x = 0, y = 0]) =>
                [2, 4, 6, 8, 10].every((k) => w.top(x + dx * k, y + dy * k) < o.z + 0.4 + k * 0.7),
              ),
          )
          .slice(0, 6),
      ) as Site | undefined
      if (!s) {
        return null
      }
      const kites = [0, 1, 2, 3].map((i) => w.squad(`kite${i}`))
      const kids = w.squad('person', n, ['#e2553a', '#3f8fc4', '#f0c64a', '#7fb84a'])
      yield
      const home = spots(s)
      const life = 96
      const at = (t: number, out: Lie, i: number) => {
        const g = smooth(1 + i, 8 + i, t)
        const [far, high] = [(7 + i * 1.3) * g + 0.6, (8 + i * 1.7) * g + 0.8]
        const [u, v] = [Math.sin(t * 0.9 + i * 2) * 1.6 * g, Math.sin(t * 1.8 + i * 4) * 0.9 * g]
        out.x = home[i]![0]! + dx * far - dy * u
        out.y = home[i]![1]! + dy * far + dx * u
        out.z = s.z + high + v
        out.yaw = Math.atan2(-dy, -dx)
        out.pitch = 0.5
        out.bank = -Math.cos(t * 0.9 + i * 2) * 0.5 * g
      }
      const l = lie()
      const f: Draft = {
        card: {
          icon: 'paper-plane-tilt',
          tone: 'rose',
          title: 'Kite club',
          sub: 'Four strings, one tree',
          text: w.any(['The octopus always wins. Nobody knows what it wins.', 'Wind: free. String: not.']),
        },
        life,
        r: 5.5,
        distance: 14,
        outside: 0.8,
        down: 6,
        lead: (_t, out) => {
          out.x = s.x + dx * 7
          out.y = s.y + dy * 7
          out.z = s.z + 5
          out.yaw = Math.atan2(dy, dx)
          out.pitch = 0
          out.bank = 0
        },
        draw: (t, _dt, k) => {
          // Down they come before anybody goes home.
          const left = f.life - t
          for (let i = 0; i < n; i++) {
            at(Math.min(t, 1 + i + Math.max(0, left - 1.5) * 1.6), l, i)
            kites[i]!.set(0, l, k, t)
            const [x = 0, y = 0] = home[i]!
            w.ropes.line(x + dx * 0.12, y + dy * 0.12, s.z + 0.26, l.x, l.y, l.z, 0.009, '#f4f4f0')
            l.x = x
            l.y = y
            l.z = s.z
            l.pitch = 0
            l.bank = 0
            l.yaw = Math.atan2(dy, dx)
            kids.set(i, l, k * 0.8, t)
          }
        },
      }
      return f
    },
  },
  {
    id: 'divers',
    hours: [9, 19],
    weight: 1,
    wind: 0.36,
    rain: 0.02,
    *plan(w) {
      // Somewhere with room to come down round and round.
      const ring = (o: Site) =>
        [6, 4.5, 3].find((d) =>
          Array.from({ length: 16 }, (_, i) =>
            w.top(o.x + Math.cos(i * 0.393) * (d + 0.7), o.y + Math.sin(i * 0.393) * (d + 0.7)),
          ).every((z) => z < o.z + 2.5),
        ) ?? 0
      const s = w.some(w.sites.open.filter((o) => o.r > 1.6 && w.max.z - o.z < 46 && ring(o) !== 0).slice(0, 8))
      if (!s) {
        return null
      }
      const [wide, low] = [ring(s), Math.max(24, w.max.z - s.z + 6)]
      const high = Math.max(w.max.z + 46, w.busy + 26) + w.lift
      const c = yield* across(w, {
        high: 0,
        speed: 12,
        radius: 40,
        wide: 2,
        clear: 20,
        climb: 0.3,
        via: [[s.x, s.y, high]],
      })
      if (!c) {
        return null
      }
      const l = lie()
      let [best, at] = [1e9, 0]
      for (let t = 0; t < c.time; t += 0.2) {
        c.lieAt(t, l)
        const d = Math.hypot(l.x - s.x, l.y - s.y)
        if (d < best) {
          best = d
          at = t
        }
      }
      const jump = at - 0.8
      const n = 4
      const free = 4.6
      const [bodies, open_] = [
        w.squad('diver', n, ['#e2553a', '#3f8fc4', '#f0c64a', '#7fb84a']),
        [w.squad('canopy'), w.squad('paraA'), w.squad('paraB'), w.squad('paraC')],
      ]
      const plane = w.squad('bush', 1, ['#f0c64a'])
      const start = Array.from({ length: n }, (_, i) => {
        c.lieAt(jump + i * 0.7, l)
        return { x: l.x, y: l.y, z: l.z - 0.6 }
      })
      const mid = s.z + low
      const one = (t: number, out: Lie, i: number) => {
        const u = t - jump - i * 0.7
        const p = start[i]!
        const [tx, ty] = [s.x + Math.cos(i * 1.57) * wide, s.y + Math.sin(i * 1.57) * wide]
        if (u < free) {
          const k = Math.max(0, u / free)
          out.x = p.x + (tx - p.x) * smooth(0, 1, k)
          out.y = p.y + (ty - p.y) * smooth(0, 1, k)
          out.z = p.z + (mid + i * 2.4 - p.z) * k * (0.55 + 0.45 * k)
          out.yaw = i * 1.57 + k * 2
          out.pitch = -0.15
          out.bank = Math.sin(t * 6 + i) * 0.1
          return false
        }
        // Under a canopy: round and round, closer and closer, and down on the grass.
        const down = (mid + i * 2.4 - s.z) / 2.5
        const k = Math.min(1, (u - free) / down)
        const a = i * 1.57 + (u - free) * 0.42 * (k < 1 ? 1 : down / (u - free))
        const r = wide - (wide - Math.min(2.4, s.r * 0.5)) * k
        out.x = s.x + Math.cos(a) * r
        out.y = s.y + Math.sin(a) * r
        out.z = s.z + (mid + i * 2.4 - s.z) * (1 - k)
        out.yaw = a + PI / 2
        out.pitch = 0
        out.bank = k < 1 ? -0.22 : 0
        return true
      }
      const life = Math.max(c.time, jump + n * 0.7 + free + (mid + n * 2.4 - s.z) / 2.5 + 4)
      return {
        card: {
          icon: 'parachute',
          title: 'Skydivers',
          sub: 'Gravity club, Thursdays',
          text: w.any(['Exit, count to three, regret, pull.', 'Landing pattern: bolt circle, four places.']),
        },
        life,
        r: 2.2,
        count: 2,
        distance: 9,
        outside: 0.9,
        // The camera jumps out with the first one.
        lead: (t, out, i = 0) => {
          if (i !== 0 ? false : t > jump) {
            one(t, out, 0)
          } else if (i !== 0 && t > c.time) {
            out.x = s.x
            out.y = s.y
            out.z = s.z + 4
          } else {
            c.lieAt(Math.min(t, c.time - 0.1), out)
          }
        },
        draw: (t, _dt, k) => {
          c.lieAt(Math.min(t, c.time - 0.1), l)
          plane.set(0, l, k * (1 - smooth(c.time - 1.4, c.time, t)), t)
          for (let i = 0; i < n; i++) {
            const out = t > jump + i * 0.7
            const flying = one(t, l, i)
            bodies.set(i, l, out && !flying ? k * 1.15 : 0, t)
            open_[i]!.set(0, l, out && flying ? k * smooth(free, free + 0.6, t - jump - i * 0.7) : 0, t)
          }
        },
      }
    },
  },
  {
    id: 'station',
    hours: [20.5, 4.5],
    weight: 0.9,
    wind: 1,
    rain: 0.1,
    *plan(w) {
      const c = yield* across(w, {
        high: 160,
        speed: 17,
        radius: 120,
        wide: 1,
        clear: 40,
        climb: 0.1,
        far: 330,
        via: [[w.mid.x, w.mid.y]],
      })
      return (
        c &&
        solo(w, c, 'station', {
          card: {
            icon: 'broadcast',
            title: 'Space station',
            sub: 'Zero gravity, zero chips on the floor',
            text: w.any([
              'They can see your surface finish from up there.',
              'Sixteen sunrises a day. The coffee is in a bag.',
            ]),
          },
          r: 3,
          distance: 12,
          scale: 1.2,
        })
      )
    },
  },
]
