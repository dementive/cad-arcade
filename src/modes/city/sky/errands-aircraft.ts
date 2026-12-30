/* Errands of aircraft: planes, jets and helicopters. */
import { BANNERS } from '../ui/words'
import { lie, type Lie, smooth } from './routes'

import type { Errand } from './errands'
import { a_, b_, l_, FAR, PI, across, behind, open, lake, solo, every, trail, back } from './errand-tools'
import { dots, LINES } from './errand-signs'

export const AIRCRAFT: Array<Errand> = [
  {
    id: 'biplane',
    hours: [8, 19],
    weight: 1.4,
    *plan(w) {
      const a = w.rng.next() * 6.28
      const [p, q] = [w.rim(a, FAR), w.rim(a - 1.2, FAR)]
      const high = w.max.z + 12 + w.lift
      const by: Array<[number, number, number?]> = [[p[0], p[1], high + 6]]
      for (let i = 1; i < 9; i++) {
        const r = w.rim(a + i * 0.62, -w.long * 0.06)
        by.push([r[0], r[1], high])
      }
      by.push([q[0], q[1], high + 14])
      const c = yield* w.plot({ by, speed: 9.5, radius: 17, wide: 3, clear: 7, climb: 0.22, lean: 0.55 })
      if (!c) {
        return null
      }
      w.cloth.say(w.any(BANNERS))
      const l = lie()
      return {
        ...solo(w, c, 'biplane', {
          card: {
            icon: 'airplane',
            title: 'Banner plane',
            sub: 'Advertising, at 0.4 mm per letter',
            text: w.any([
              'The pilot has never read one of these. Policy.',
              'Three laps, then lunch.',
              'The mayor pays by the letter. That explains the abbreviations.',
            ]),
          },
          r: 4,
          count: 3,
          distance: 21,
          outside: 1.3,
          scale: 1.15,
          also: (t, _dt, _l, k) => {
            w.cloth.lay((s, out) => behind(c, t, 4 + s, 9.5, 0, out, -0.1), l, t, k)
            behind(c, t, 1.6, 9.5, 0, a_)
            behind(c, t, 4.1, 9.5, 0, b_)
            w.ropes.line(a_.x, a_.y, a_.z, b_.x, b_.y, b_.z - 0.1, 0.03, '#6b5b4c')
          },
          over: () => {
            w.cloth.mesh.visible = false
          },
        }),
        lead: (t: number, out: Lie, i = 0) => void behind(c, t, i * 12, 9.5, 0, out),
      }
    },
  },
  {
    id: 'walker',
    hours: [10, 18.5],
    weight: 1,
    wind: 0.4,
    *plan(w) {
      const c = yield* across(w, {
        high: 13,
        speed: 12,
        radius: 15,
        wide: 2,
        clear: 6,
        climb: 0.35,
        stunts: [
          { at: 0.42, kind: 'loop', r: 7 },
          { at: 0.6, kind: 'roll' },
        ],
      })
      if (!c) {
        return null
      }
      const o = lie()
      const smoke = trail(42, (t) => {
        c.lieAt(t, o)
        w.smoke.at(back(o, -1.4, 0, -0.05), '#ffffff', 0.6, 4.2)
      })
      return solo(w, c, 'walker', {
        card: {
          icon: 'person-arms-spread',
          title: 'Wing walker',
          sub: 'Workholding: feet',
          text: w.any([
            'She let go once. The setup held.',
            'Insurance says one point of contact. She says that is a lot.',
          ]),
        },
        r: 2.4,
        distance: 9,
        outside: 1,
        scale: 1.15,
        news: 'Woman seen standing on airplane. “It is the best seat”',
        also: smoke,
      })
    },
  },
  {
    id: 'triplane',
    hours: [9, 19],
    weight: 0.9,
    wind: 0.5,
    *plan(w) {
      const c = yield* across(w, {
        high: 9,
        hug: true,
        speed: 13,
        radius: 13,
        wide: 2,
        clear: 5,
        climb: 0.4,
        see: 3,
        stunts: [
          { at: 0.4, kind: 'roll' },
          { at: 0.52, kind: 'roll' },
          { at: 0.62, kind: 'loop', r: 6 },
        ],
      })
      return (
        c &&
        solo(w, c, 'triplane', {
          card: {
            icon: 'circle',
            tone: 'rose',
            title: 'The Red Bar-on',
            sub: 'Three wings, because two were in tolerance',
            text: w.any([
              'Eighty victories, all of them against a stuck vise.',
              'Everybody knows him. He left his scarf in the chip conveyor.',
            ]),
          },
          r: 2.2,
          distance: 9,
          scale: 1.1,
        })
      )
    },
  },
  {
    id: 'jets',
    hours: [10, 20],
    weight: 0.9,
    wind: 0.5,
    rest: 600,
    *plan(w) {
      const a = w.rng.next() * 6.28
      const c = yield* across(w, {
        high: 16,
        speed: 30,
        radius: 34,
        wide: 5,
        clear: 8,
        climb: 0.35,
        far: 380,
        from: a,
        to: a + PI + 0.7,
        via: [[w.mid.x, w.mid.y]],
        stunts: [{ at: 0.5, kind: 'loop', r: 17 }],
      })
      if (!c) {
        return null
      }
      const s = w.squad('jet', 5, ['#c8412d', '#f4f4f0', '#f4f4f0', '#2f6fb0', '#2f6fb0'])
      const place = [
        [0, 0],
        [2.4, 2],
        [2.4, -2],
        [4.8, 4],
        [4.8, -4],
      ]
      const colors = ['#f4f4f4', '#e2483a', '#e2483a', '#3f7fd0', '#3f7fd0']
      const l = lie()
      const smoke = trail(66, (t) =>
        place.forEach(([b = 0, y = 0], i) => {
          behind(c, t, b, 30, y, l)
          w.smoke.at(back(l, -1.5), colors[i]!, 0.95, 4.4)
        }),
      )
      return {
        card: {
          icon: 'airplane-takeoff',
          title: 'The Parallels',
          sub: 'Aerobatic team. Matched to 0.002',
          text: w.any(['Five aircraft, one datum.', 'Sold as a set. Do not separate.']),
        },
        life: c.time,
        r: 4.5,
        count: 2,
        distance: 19,
        outside: 1.2,
        news: 'Jets over the city. Everything not clamped falls off shelves',
        lead: (t, out, i = 0) => void behind(c, t, i * 5, 30, 0, out),
        draw: (t, dt, k) => {
          place.forEach(([b = 0, y = 0], i) => {
            behind(c, t, b, 30, y, l)
            s.set(i, l, k, t)
          })
          if (dt > 0 && k > 0.95) {
            smoke(t)
          }
        },
      }
    },
  },
  {
    id: 'typers',
    hours: [9.5, 18],
    weight: 0.9,
    wind: 0.36,
    rain: 0.05,
    rest: 600,
    *plan(w) {
      const [dx, dy] = [2.3, 2.7]
      const fits = LINES.map((t) => ({ t, ...dots(t) })).filter((q) => q.wide * dx < w.long * 1.05 + 20)
      const q = w.some(fits)
      if (!q) {
        return null
      }
      const v = 15
      const z = w.max.z + 24 + w.lift
      const x0 = w.mid.x - (q.wide * dx) / 2
      const c = yield* w.plot({
        by: [
          [w.mid.x - w.long / 2 - 240, w.mid.y, z],
          [w.mid.x - w.long * 0.6, w.mid.y, z],
          [w.mid.x, w.mid.y, z],
          [w.mid.x + w.long * 0.6, w.mid.y, z],
          [w.mid.x + w.long / 2 + 250, w.mid.y + 60, z + 26],
        ],
        speed: v,
        radius: 60,
        wide: 7,
        clear: 10,
        climb: 0.3,
      })
      if (!c) {
        return null
      }
      const s = w.squad('jetlet', 5, ['#e2553a', '#e2553a', '#e2553a', '#e2553a', '#e2553a'])
      const l = lie()
      let done = -1e9
      return {
        card: {
          icon: 'pencil-simple-line',
          title: 'Sky typists',
          sub: 'Five planes, one keyboard',
          text: w.any(['No delete key. They have asked.', 'Spelling is checked afterwards, by everybody.']),
        },
        life: c.time,
        r: 7,
        distance: 24,
        outside: 0.5,
        news: 'Five planes write something overhead. City argues about the font',
        lead: (t, out) => void c.lieAt(t, out),
        draw: (t, _dt, k) => {
          c.lieAt(t, a_)
          for (let i = 0; i < 5; i++) {
            behind(c, t, Math.abs(i - 2) * 0.9, v, (2 - i) * dy, l)
            s.set(i, l, k * 0.8, t)
          }
          const col = (a_.x - x0) / dx
          for (const [x, y] of q.out) {
            if (x > done && x <= col) {
              w.smoke.puff(x0 + x * dx, a_.y + (2 - y) * dy, a_.z, '#ffffff', 2.1, 34)
            }
          }
          done = Math.max(done, col)
        },
      }
    },
  },
  {
    id: 'mail',
    hours: [6.5, 21],
    weight: 1,
    wind: 0.5,
    *plan(w) {
      const s = open(w, 3)
      if (!s) {
        return null
      }
      const a = w.rng.next() * 6.28
      const c = yield* across(w, {
        high: 17,
        speed: 13,
        radius: 26,
        wide: 3,
        clear: 13,
        climb: 0.25,
        from: a,
        via: [[s.x, s.y]],
      })
      if (!c) {
        return null
      }
      const box = w.squad('crate')
      const [l, m] = [lie(), lie()]
      let best = 1e9
      let at = 0
      for (let t = 0; t < c.time; t += 0.2) {
        c.lieAt(t, l)
        const d = Math.hypot(l.x - s.x, l.y - s.y)
        if (d < best) {
          best = d
          at = t
        }
      }
      c.lieAt(at, l)
      const from = l.z - 0.8
      const fall = (from - s.z - 0.5) / 2.3
      const d = solo(w, c, 'mail', {
        card: {
          icon: 'package',
          title: 'Mail plane',
          sub: 'Delivery to the nearest 5 mm',
          text: w.any([
            'Contents: one end mill, wrapped in a box the size of a sofa.',
            'Fragile. That is why it has the big umbrella.',
          ]),
        },
        r: 3,
        distance: 13,
        outside: 1,
      })
      return {
        ...d,
        count: 2,
        life: Math.max(c.time, at + fall + 24),
        // It has two places to be: where it is, and where the box comes down.
        lead: (t, out, i = 0) => {
          if (i !== 0) {
            out.x = s.x
            out.y = s.y
            out.z = Math.max(s.z, from - Math.max(0, t - at) * 2.3)
          } else {
            c.lieAt(Math.min(t, c.time - 0.1), out)
          }
        },
        draw: (t, dt, k, sky) => {
          d.draw(Math.min(t, c.time - 0.1), dt, k * (1 - smooth(c.time - 1.4, c.time, t)), sky)
          const u = t - at
          if (u < 0) {
            box.set(0, m, 0, t)
            return
          }
          const down = smooth(fall, fall + 0.2, u)
          m.x = s.x
          m.y = s.y
          m.z = Math.max(s.z + 0.5, from - Math.min(u, 0.8) * 4 - Math.max(0, u - 0.8) * 2.3 + 0)
          m.yaw = u * 0.3 * (1 - down) + fall * 0.3 * down
          m.pitch = Math.sin(u * 1.7) * 0.16 * (1 - down)
          m.bank = Math.cos(u * 1.3) * 0.16 * (1 - down)
          box.set(0, m, smooth(0, 0.7, u) * k * 0.95, t)
        },
      }
    },
  },
  {
    id: 'duster',
    hours: [6, 19],
    weight: 1.3,
    wind: 0.35,
    rain: 0.05,
    *plan(w) {
      const farm = w.level.farm
      const s = farm ? { x: farm[0], y: farm[1], z: w.top(farm[0], farm[1]), r: 7 } : open(w, 4.5)
      if (!s || !Number.isFinite(s.z)) {
        return null
      }
      const a = w.rng.next() * 6.28
      const [ux, uy] = [Math.cos(a), Math.sin(a)]
      const by: Array<[number, number, number?]> = []
      const p = w.rim(a + PI, FAR)
      by.push([p[0], p[1], w.max.z + 18])
      for (let i = 0; i < 4; i++) {
        const [d, side] = [i % 2 !== 0 ? -1 : 1, (i - 1.5) * 3.1]
        for (const e of [-26, -s.r, s.r, 26]) {
          by.push([s.x + ux * e * d - uy * side, s.y + uy * e * d + ux * side, Math.abs(e) > 20 ? s.z + 12 : s.z + 2.2])
        }
      }
      const q = w.rim(a + PI * 0.7, FAR)
      by.push([q[0], q[1], w.max.z + 22])
      const c = yield* w.plot({ by, speed: 12, radius: 8, wide: 1.8, clear: 1.9, climb: 0.55, lean: 1.1 })
      if (!c) {
        return null
      }
      const spray = every(46, (n) => {
        if (Math.hypot(l_.x - s.x, l_.y - s.y) > s.r + 4 || l_.z - s.z > 7) {
          return
        }
        const g = back(l_, -0.4, ((n % 7) - 3) * 0.45, -0.25)
        w.smoke.puff(g.x, g.y, g.z, '#e4f0d6', 0.6, 3.4, 0, 0, -1.3)
      })
      return solo(w, c, 'duster', {
        card: {
          icon: 'grains',
          tone: 'gold',
          title: 'Crop duster',
          sub: 'Flood coolant, by air',
          text: w.any([
            'Zigzag, 60% stepover. He used to run a surface grinder.',
            'It is water. He just likes flying low.',
          ]),
        },
        r: 2,
        distance: 9,
        outside: 0.8,
        also: (_t, dt, l) => {
          Object.assign(l_, l)
          spray(dt)
        },
      })
    },
  },
  {
    id: 'seaplane',
    hours: [7, 20],
    weight: 2,
    wind: 0.4,
    *plan(w) {
      // Not where it is ice.
      const lanes = (yield* lake(w)).filter((q) => !w.iced(q.x, q.y, q.z))
      if (lanes.length === 0) {
        return null
      }
      // Another one each time it has to ask again.
      const e = lanes[Math.round(w.lift / 7) % lanes.length]!
      yield
      const [turn, half] = [e.turn + (w.rng.next() < 0.5 ? PI : 0), e.half]
      const [ux, uy] = [Math.cos(turn), Math.sin(turn)]
      const [p, q] = [w.rim(turn + PI - 0.5, FAR), w.rim(turn + 0.5, FAR)]
      const at = (d: number, z?: number): [number, number, number?] =>
        z === undefined ? [e.x + ux * d, e.y + uy * d] : [e.x + ux * d, e.y + uy * d, z]
      const wet = e.z + 0.56
      const by: Array<[number, number, number?]> = [
        [p[0], p[1], w.max.z + 20],
        at(-half - 70, w.max.z + 10),
        at(-half - 30),
        at(-half),
        at(0),
        at(half),
        at(half + 30),
        at(half + 70, w.max.z + 12),
        [q[0], q[1], w.max.z + 24],
      ]
      const c = yield* w.plot({
        by,
        radius: 13,
        wide: 1.6,
        clear: 2.2,
        climb: 0.7,
        hug: true,
        touch: { x: e.x, y: e.y, z: wet, r: 2 },
        speed: (_k, x, y) => 13 - 9 * Math.exp(-((x - e.x) ** 2 + (y - e.y) ** 2) / (half * half + 60)),
      })
      if (!c) {
        return null
      }
      const spray = every(38, (n) => {
        if (l_.z - wet > 0.18) {
          return
        }
        const g = back(l_, -0.6, (n % 2 !== 0 ? 1 : -1) * 0.42, -0.5)
        w.smoke.puff(g.x, g.y, g.z, '#ffffff', 0.35, 1.1, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4, 0.8)
      })
      return solo(w, c, 'seaplane', {
        card: {
          icon: 'boat',
          title: 'Seaplane',
          sub: 'Lands on coolant',
          text: w.any(['Stops for one swim and one sandwich.', 'Boat, plane, both, neither. Customs has given up.']),
        },
        r: 2.2,
        distance: 10,
        outside: 0.9,
        also: (_t, dt, l) => {
          Object.assign(l_, l)
          spray(dt)
        },
      })
    },
  },
  {
    id: 'bomber',
    hours: [6, 21],
    weight: 0.7,
    *plan(w) {
      const s = w.trouble ?? open(w, 2)
      if (!s) {
        return null
      }
      const a = w.rng.next() * 6.28
      const c = yield* across(w, {
        high: 12,
        speed: 15,
        radius: 24,
        wide: 2.4,
        clear: 6,
        climb: 0.5,
        from: a,
        to: a + PI - 0.6,
        via: [[s.x, s.y, s.z + 9]],
      })
      if (!c) {
        return null
      }
      const at = [s.x, s.y]
      const pour = every(90, () => {
        const d = Math.hypot(l_.x - at[0]!, l_.y - at[1]!)
        if (d > 9) {
          return
        }
        const g = back(l_, -0.2, (Math.random() - 0.5) * 0.6, -0.5)
        w.smoke.puff(
          g.x,
          g.y,
          g.z,
          '#dff3f4',
          0.75,
          2.6,
          Math.cos(l_.yaw) * 7 + (Math.random() - 0.5) * 2,
          Math.sin(l_.yaw) * 7 + (Math.random() - 0.5) * 2,
          -9 - Math.random() * 3,
        )
      })
      return solo(w, c, 'bomber', {
        card: {
          icon: 'fire-truck',
          title: 'Water bomber',
          sub: w.trouble ? 'On its way to an emergency' : 'Training flight',
          text: w.trouble
            ? 'Six tonnes of coolant. Aim: approximately.'
            : 'There is no fire. There is a barbecue. He has been told to use his judgment.',
        },
        r: 2.6,
        distance: 12,
        outside: 1,
        also: (_t, dt, l) => {
          Object.assign(l_, l)
          pour(dt)
        },
      })
    },
  },
  {
    id: 'chaser',
    hours: [0, 24],
    weight: 3,
    storm: true,
    rest: 240,
    *plan(w) {
      const c = yield* across(w, {
        high: 8,
        hug: true,
        speed: 13,
        radius: 22,
        wide: 2.4,
        clear: 6,
        climb: 0.35,
        see: 3,
      })
      return (
        c &&
        solo(w, c, 'chaser', {
          card: {
            icon: 'cloud-lightning',
            title: 'Storm chaser',
            sub: 'Weather bureau, field office',
            text: w.any([
              'Confirms: it is raining. Going back in to be sure.',
              'The red stick measures the wind. It has been bent since Tuesday.',
            ]),
          },
          r: 2.6,
          distance: 12,
          news: 'Plane flies into storm on purpose. Bureau: “somebody has to”',
          also: (t, _dt, l) => {
            l.bank += Math.sin(t * 5.1) * 0.05
          },
        })
      )
    },
  },
  {
    id: 'highflyer',
    hours: [5, 22],
    weight: 1,
    wind: 1,
    rain: 0.2,
    *plan(w) {
      const c = yield* across(w, {
        high: 105,
        speed: 24,
        radius: 90,
        wide: 2,
        clear: 30,
        climb: 0.2,
        far: 420,
        via: [[w.mid.x + (w.rng.next() - 0.5) * w.long * 0.5, w.mid.y + (w.rng.next() - 0.5) * 40]],
      })
      const o = lie()
      const smoke = trail(30, (t) => {
        c?.lieAt(t, o)
        for (const y of [0.8, -0.8]) {
          w.smoke.at(back(o, -2.6, y, -0.2), '#ffffff', 2.1, 20)
        }
      })
      return (
        c &&
        solo(w, c, 'airliner', {
          card: {
            icon: 'airplane-tilt',
            title: 'Flight 0',
            sub: 'From somewhere to somewhere else',
            text: w.any([
              'Passengers on the left can see a city. Passengers on the right can see a second city, which is the same one.',
              'Did not stop. Saw the runway.',
            ]),
          },
          r: 3,
          distance: 15,
          outside: 1.2,
          also: smoke,
        })
      )
    },
  },
  {
    id: 'sailplane',
    hours: [10, 18],
    weight: 1.2,
    wind: 0.45,
    rain: 0.05,
    *plan(w) {
      // Hot ground lifts: lava, a desert, a roof. It goes round over it for nothing.
      const hot = w.level.land.lava[0] ?? w.level.land.roosts[0] ?? open(w, 2)
      if (!hot) {
        return null
      }
      const a = w.rng.next() * 6.28
      const [p, q] = [w.rim(a + 2.4, FAR), w.rim(a + 0.6, FAR)]
      const low = Math.max(w.max.z + 7, hot.z + 9) + w.lift
      const by: Array<[number, number, number?]> = [[p[0], p[1], low + 26]]
      for (let i = 0; i <= 24; i++) {
        by.push([hot.x + Math.cos(a + (i * PI) / 3) * 9, hot.y + Math.sin(a + (i * PI) / 3) * 9, low + i * 1.1])
      }
      by.push([q[0], q[1], low + 14])
      const c = yield* w.plot({ by, speed: 8, radius: 8, wide: 2.6, clear: 5, climb: 0.22, lean: 0.75 })
      return (
        c &&
        solo(w, c, 'sailplane', {
          card: {
            icon: 'paper-plane-tilt',
            tone: 'rose',
            title: 'Sailplane',
            sub: 'No engine. No hurry',
            text: w.any([
              'Goes up where it is hot. There is a grinding shop down there.',
              'Quietest thing in the city. The second is the operator when it crashes.',
            ]),
          },
          r: 3,
          distance: 12,
          outside: 0.9,
        })
      )
    },
  },
  {
    id: 'gyro',
    hours: [7, 20],
    weight: 1.1,
    wind: 0.45,
    *plan(w) {
      const c = yield* across(w, {
        high: 6,
        hug: true,
        speed: 6.5,
        radius: 9,
        wide: 1.6,
        clear: 3.4,
        climb: 0.45,
        far: 130,
        see: 4,
      })
      return (
        c &&
        solo(w, c, 'gyro', {
          card: {
            icon: 'drone',
            title: 'Autogyro',
            sub: 'Built from plans, mostly',
            text: w.any([
              'The rotor is not driven. Neither is he.',
              'Out to see every landmark before the extended warranty ends.',
            ]),
          },
          r: 1.8,
          distance: 7,
        })
      )
    },
  },
]
