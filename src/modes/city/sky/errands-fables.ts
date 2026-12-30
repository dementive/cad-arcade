/* Errands of birds and things out of stories. */
import { BANNERS } from '../ui/words'
import { lie, type Lie, turned, smooth } from './routes'

import type { Errand } from './errands'
import { a_, b_, l_, v_, PI, across, behind, round, near, glide, solo, every, back } from './errand-tools'

export const FABLES: Array<Errand> = [
  {
    id: 'geese',
    hours: [6, 19.5],
    weight: 1,
    wind: 0.45,
    *plan(w) {
      const v = 6.5
      const c = yield* across(w, {
        high: 8,
        hug: true,
        speed: v,
        radius: 12,
        wide: 3,
        clear: 4.5,
        climb: 0.35,
        far: 140,
        see: 2,
      })
      if (!c) {
        return null
      }
      const s = w.squad('goose', 8)
      const l = lie()
      const d = solo(w, c, 'trike', {
        card: {
          icon: 'bird',
          tone: 'white',
          title: 'Goose guide',
          sub: 'Shows them the way south',
          text: w.any([
            'They know the way. They are being polite.',
            'Hatched next to his lathe. Now they follow anything that hums.',
          ]),
        },
        r: 3.5,
        distance: 9,
        outside: 0.9,
      })
      return {
        ...d,
        draw: (t, dt, k, sky) => {
          d.draw(t, dt, k, sky)
          for (let i = 0; i < 8; i++) {
            const [b, y] = [1.6 + (i >> 1) * 0.95, (i % 2 !== 0 ? 1 : -1) * (0.9 + (i >> 1) * 0.75)]
            behind(c, t, b + 0.5, v, y, l, 0.2 + Math.sin(t * 1.7 + i * 2) * 0.12)
            l.pitch *= 0.5
            s.set(i, l, k * 1.2, t + i * 0.13)
          }
        },
      }
    },
  },
  {
    id: 'paper',
    hours: [8, 19],
    weight: 1,
    wind: 0.5,
    rain: 0.05,
    *plan(w) {
      const roofs = [...w.level.spots]
        .filter((s) => s.kind === 'office' || s.kind === 'landmark')
        .sort((a, b) => b.z + b.h - a.z - a.h)
        .slice(0, 8)
      const from = roofs.length !== 0 ? w.any(roofs) : w.sites.cliffs[0] && { ...w.sites.cliffs[0], h: 0 }
      if (!from) {
        return null
      }
      const top = w.top(from.x, from.y)
      const to = near(
        w,
        w.sites.open.filter((s) => s.z < top - 3),
        from,
        12,
      )
      if (!to || !Number.isFinite(top)) {
        return null
      }
      const tos = [
        to,
        ...w.sites.open
          .filter((o) => o.z < top - 2 && Math.hypot(o.x - from.x, o.y - from.y) < 60)
          .sort((e, f) => f.r - e.r),
      ]
      const a = Math.atan2(to.y - from.y, to.x - from.x)
      const p = (k: number, side: number): [number, number] => [
        from.x + Math.cos(a) * k - Math.sin(a) * side,
        from.y + Math.sin(a) * k + Math.cos(a) * side,
      ]
      const c = yield* glide(w, [[from.x, from.y, top + 1], p(5, 0), p(11, 5), p(8, 11), p(1, 9)], tos, 4.5, {
        speed: 4.6,
        radius: 3.5,
        wide: 0.8,
        clear: 1,
        climb: 0.45,
        lean: 0.6,
      })
      return (
        c &&
        solo(w, c, 'paper', {
          card: {
            icon: 'angle',
            title: 'Drawing, sheet 2 of 3',
            sub: 'Folded along the dimension lines',
            text: w.any([
              'Issued from the sixth floor. Uncontrolled copy.',
              'It says “do not scale”. It does not say “do not fly”.',
            ]),
          },
          r: 1.2,
          distance: 5.5,
          scale: 0.8,
          also: (t, _dt, l) => {
            l.pitch += Math.sin(t * 1.9) * 0.1
          },
        })
      )
    },
  },
  {
    id: 'flapper',
    hours: [8, 19],
    weight: 0.7,
    wind: 0.35,
    rain: 0.05,
    *plan(w) {
      const c = yield* across(w, {
        high: 7,
        hug: true,
        speed: 5.5,
        radius: 10,
        wide: 1.9,
        clear: 3.6,
        climb: 0.4,
        far: 110,
        see: 3,
      })
      return (
        c &&
        solo(w, c, 'flapper', {
          card: {
            icon: 'bird',
            tone: 'violet',
            title: 'Leonardo’s machine',
            sub: 'First article, 500 years late',
            text: w.any(['The drawing was mirrored. So he flies left-handed.', 'Material: poplar and confidence.']),
          },
          r: 2,
          distance: 7,
        })
      )
    },
  },
  {
    id: 'rocketeer',
    hours: [7, 23],
    weight: 1.1,
    wind: 0.5,
    *plan(w) {
      const roofs = w.level.spots.filter((s) => s.kind !== 'cliff' && s.h > 1)
      if (roofs.length < 6) {
        return null
      }
      const stops: Array<{ x: number; y: number; z: number }> = []
      let p = w.any(roofs)
      // Room to come down: nothing next to it stands higher.
      const add = (s: typeof p) => {
        const z = w.top(s.x, s.y)
        if (!Number.isFinite(z)) {
          return false
        }
        for (let a = 0; a < 8; a++) {
          for (const r of [0.7, 1.4]) {
            if (w.top(s.x + Math.cos(a * 0.785) * r, s.y + Math.sin(a * 0.785) * r) > z + 0.25) {
              return false
            }
          }
        }
        stops.push({ x: s.x, y: s.y, z: z + 0.42 })
        return true
      }
      for (let i = 0; i < 20 && !add(p); i++) {
        p = w.any(roofs)
      }
      for (let i = 0; i < 40 && stops.length < 6; i++) {
        const q = w.any(roofs)
        const d = Math.hypot(q.x - p.x, q.y - p.y)
        if (d > 9 && d < 42 && add(q)) {
          p = q
        }
      }
      if (stops.length < 3) {
        return null
      }
      yield
      // Up, over and down again, high enough for all that is in between.
      const jumps = stops.slice(1).map((q, i) => {
        const o = stops[i]!
        const d = Math.hypot(q.x - o.x, q.y - o.y)
        let h = d * 0.32
        for (let k = Math.min(0.3, 1 / d); k < 1 - Math.min(0.3, 1 / d); k += 0.6 / d) {
          const [x, y] = [o.x + (q.x - o.x) * k, o.y + (q.y - o.y) * k]
          const z = Math.max(w.top(x + 0.5, y), w.top(x - 0.5, y), w.top(x, y + 0.5), w.top(x, y - 0.5)) + 1
          const base = o.z + (q.z - o.z) * k
          h = Math.max(h, (z - base) / (4 * k * (1 - k)))
        }
        return { o, q, h, time: 1.6 + d / 11 + h * 0.06 }
      })
      if (jumps.some((j) => j.h > 60)) {
        return null
      }
      const [rest, times] = [1.6, [1.2]]
      for (const j of jumps) {
        times.push(times[times.length - 1]! + j.time + rest)
      }
      const s = w.squad('rocketeer')
      const l = lie()
      const lead = (t: number, out: Lie) => {
        let i = 0
        while (i < jumps.length - 1 && t > times[i + 1]! - 0.01) {
          i++
        }
        const j = jumps[i]!
        const k = smooth(0, 1, Math.min(1, Math.max(0, (t - times[i]!) / j.time)))
        out.x = j.o.x + (j.q.x - j.o.x) * k
        out.y = j.o.y + (j.q.y - j.o.y) * k
        out.z = j.o.z + (j.q.z - j.o.z) * k + 4 * j.h * k * (1 - k)
        out.yaw = Math.atan2(j.q.y - j.o.y, j.q.x - j.o.x)
        out.pitch = -0.9 * Math.sin(k * PI)
        out.bank = 0
      }
      return {
        card: {
          icon: 'rocket',
          title: 'Express courier',
          sub: 'Roof to roof, no stairs',
          text: w.any(['One parcel, one fire extinguisher.', 'Rapid moves in Z first. He learned that once.']),
        },
        life: times[times.length - 1]! + 1,
        r: 1,
        distance: 5,
        outside: 1,
        lead,
        draw: (t, dt, k) => {
          lead(t, l)
          s.set(0, l, k * 1.2, t)
          if (dt > 0 && Math.abs(l.pitch) > 0.08) {
            for (const y of [0.07, -0.07]) {
              const p2 = back(l, -0.15, y, -0.35)
              w.smoke.puff(p2.x, p2.y, p2.z, '#e8e4dc', 0.28, 1.8, 0, 0, -2)
              w.smoke.puff(p2.x, p2.y, p2.z, '#ff9a3a', 0.16, -0.22, 0, 0, -3)
            }
          }
        },
      }
    },
  },
  {
    id: 'carpet',
    hours: [17, 1],
    weight: 0.9,
    wind: 0.35,
    rain: 0.05,
    *plan(w) {
      const c = yield* across(w, {
        high: 5,
        hug: true,
        speed: 5,
        radius: 8,
        wide: 1.1,
        clear: 2.2,
        climb: 0.5,
        far: 90,
        see: 3,
        lean: 0.5,
      })
      if (!c) {
        return null
      }
      const rug = w.rug
      const at = (
        rug.geometry as {
          getAttribute: (k: string) => {
            getX: (i: number) => number
            setZ: (i: number, z: number) => void
            count: number
            needsUpdate: boolean
          }
        }
      ).getAttribute('position')
      return solo(w, c, 'carpet', {
        card: {
          icon: 'magic-wand',
          title: 'Magic carpet',
          sub: 'Runout: 0.3, on purpose',
          text: w.any(['Cheaper than the bus and it knows where you live.', 'Washed once. It sulked for a week.']),
        },
        r: 1.3,
        distance: 5,
        over: () => {
          rug.visible = false
        },
        also: (t, _dt, l, k) => {
          rug.visible = true
          for (let i = 0; i < at.count; i++) {
            const x = at.getX(i)
            at.setZ(i, Math.sin(x * 5 + t * 5.5) * 0.055 * (0.5 - x * 0.5))
          }
          at.needsUpdate = true
          rug.geometry.computeVertexNormals()
          rug.position.set(l.x, l.y, l.z)
          turned(l, rug.quaternion)
          rug.scale.setScalar(k)
        },
      })
    },
  },
  {
    id: 'witch',
    hours: [21, 4],
    weight: 1,
    wind: 0.8,
    rain: 0.6,
    *plan(w) {
      const c = yield* across(w, {
        high: 9,
        hug: true,
        speed: 9,
        radius: 9,
        wide: 1.2,
        clear: 3,
        climb: 0.5,
        far: 180,
        see: 3,
        lean: 1,
      })
      return (
        c &&
        solo(w, c, 'witch', {
          card: {
            icon: 'broom',
            title: 'Night shift',
            sub: 'Sweeps up afterwards',
            text: w.any([
              'The broom is from the shop. They would like it back.',
              'The cat navigates. The cat has opinions about the route.',
            ]),
          },
          r: 1.4,
          distance: 5.5,
          scale: 1.15,
          also: (_t, dt, l) => {
            if (Math.random() < dt * 22) {
              const p = back(l, -1.1, (Math.random() - 0.5) * 0.2)
              w.smoke.puff(p.x, p.y, p.z, Math.random() < 0.5 ? '#b8ff6a' : '#d8a0ff', 0.09, -1.1, 0, 0, -0.5)
            }
          },
        })
      )
    },
  },
  {
    id: 'sleigh',
    hours: [20.5, 5],
    weight: 3,
    months: [12],
    wind: 0.9,
    snow: 1,
    *plan(w) {
      const v = 11
      const c = yield* across(w, { high: 7, hug: true, speed: v, radius: 14, wide: 2, clear: 4.2, climb: 0.4, see: 3 })
      if (!c) {
        return null
      }
      const [s, first, deer] = [w.squad('sleigh'), w.squad('lead'), w.squad('deer', 5)]
      const l = lie()
      return {
        card: {
          icon: 'gift',
          title: 'Seasonal delivery',
          sub: 'One night, no overtime',
          text: w.any(['He has a list. It is a bill of materials.', 'Naughty: ±0.5. Nice: ±0.01.']),
        },
        life: c.time,
        r: 2.6,
        count: 2,
        distance: 9,
        outside: 1,
        news: 'Sleigh seen over the city. Radar operator promises to be good',
        lead: (t, out, i = 0) => void behind(c, t, i * 4, v, 0, out),
        draw: (t, dt, k) => {
          behind(c, t, 0, v, 0, l)
          first.set(0, l, k, t)
          const px = [l.x, l.y, l.z]
          for (let i = 0; i < 5; i++) {
            behind(
              c,
              t,
              0.95 + (i >> 1) * 1.05 + (i === 4 ? 0 : 0),
              v,
              i === 4 ? 0 : (i % 2 !== 0 ? 1 : -1) * 0.24,
              l,
              Math.sin(t * 3 + i) * 0.05,
            )
            deer.set(i, l, k, t + i * 0.21)
          }
          behind(c, t, 5, v, 0, l, 0.05)
          s.set(0, l, k, t)
          w.ropes.line(
            px[0]!,
            px[1]!,
            px[2]! + 0.05,
            l.x + Math.cos(l.yaw) * 0.8,
            l.y + Math.sin(l.yaw) * 0.8,
            l.z + 0.25,
            0.018,
            '#6b2a1e',
          )
          if (dt > 0) {
            for (let i = 0; i < 2; i++) {
              const p = back(l, -0.8, (Math.random() - 0.5) * 0.6, (Math.random() - 0.3) * 0.4)
              w.smoke.puff(p.x, p.y, p.z, Math.random() < 0.5 ? '#ffe28a' : '#ffffff', 0.08, -1.6, 0, 0, -0.4)
            }
          }
        },
      }
    },
  },
  {
    id: 'dragon',
    hours: [0, 24],
    weight: 0.16,
    wind: 1,
    rain: 1,
    snow: 1,
    rest: 2400,
    *plan(w) {
      const peaks = [...w.level.land.lava, ...w.level.land.roosts, ...w.sites.cliffs].sort((a, b) => b.z - a.z)
      const s = w.level.land.lava[0] ?? peaks[0]
      if (!s) {
        return null
      }
      const c = yield* round(w, s, 15, 2.5, Math.max(w.max.z + 7, s.z + 11) + w.lift, {
        speed: 11,
        radius: 12,
        wide: 3,
        clear: 6,
        climb: 0.4,
        lean: 0.7,
      })
      if (!c) {
        return null
      }
      const fire = every(60, () => {
        const g = back(l_, 4, 0, 0.7)
        const h = back(l_, 5, 0, 0.6).clone()
        back(l_, 4, 0, 0.7)
        const v = h.sub(v_)
        w.smoke.puff(
          g.x,
          g.y,
          g.z,
          Math.random() < 0.6 ? '#ff7a22' : '#ffd24a',
          0.7,
          -0.75,
          v.x * 13 + (Math.random() - 0.5) * 3,
          v.y * 13 + (Math.random() - 0.5) * 3,
          -3 + (Math.random() - 0.5) * 3,
        )
      })
      return solo(w, c, 'dragon', {
        card: {
          icon: 'flame',
          tone: 'rose',
          title: 'The Dragon',
          sub: 'Not on the drawing',
          text: w.any([
            'Heat treatment, freelance. No certificate.',
            'Has slept in Big Bore since the casting cooled.',
          ]),
        },
        r: 5,
        distance: 16,
        outside: 1,
        scale: 1.6,
        news: 'Dragon over the city. Heat treatment department denies everything',
        also: (t, dt, l) => {
          Object.assign(l_, l)
          if (t > 14 && t % 7 < 1.5) {
            fire(dt)
          }
        },
      })
    },
  },
  {
    id: 'house',
    hours: [8, 20],
    weight: 0.6,
    wind: 0.4,
    rain: 0.1,
    rest: 900,
    *plan(w) {
      const c = yield* across(w, {
        high: 13,
        speed: 3.6,
        radius: 30,
        wide: 2.4,
        clear: 7,
        climb: 0.3,
        far: 70,
        see: 1,
        lean: 0.1,
      })
      return (
        c &&
        solo(w, c, 'house', {
          card: {
            icon: 'house',
            title: 'A house',
            sub: 'Three bedrooms, no fixed datum',
            text: w.any(['The owner was told he could not move the wall.', 'For sale. Viewing by balloon.']),
          },
          r: 4,
          distance: 16,
          scale: 1.1,
          news: 'House leaves city. Address updated hourly',
          also: (t, _dt, l) => {
            l.pitch = Math.sin(t * 0.7) * 0.05
            l.bank = Math.cos(t * 0.6) * 0.05
          },
        })
      )
    },
  },
  {
    id: 'airship',
    hours: [6, 24],
    weight: 0.9,
    wind: 0.4,
    rain: 0.2,
    rest: 1100,
    *plan(w) {
      const a = w.rng.next() * 6.28
      const high = Math.max(w.busy + 12, w.max.z + 22) + w.lift
      const by: Array<[number, number, number?]> = []
      const [p, q] = [w.rim(a - 0.5, 190), w.rim(a + 4.6, 190)]
      by.push([p[0], p[1], high + 8])
      for (let i = 0; i < 8; i++) {
        const r = w.rim(a + i * 0.6, 14)
        by.push([r[0], r[1], high])
      }
      by.push([q[0], q[1], high + 14])
      const c = yield* w.plot({ by, speed: 5.6, radius: 34, wide: 5, clear: 9, climb: 0.12, lean: 0.1 })
      if (!c) {
        return null
      }
      w.flag.say(w.any(BANNERS))
      const l = lie()
      return {
        ...solo(w, c, 'airship', {
          card: {
            icon: 'balloon',
            tone: 'rose',
            title: 'The Spirit of Runout',
            sub: 'Sightseeing, twice round',
            text: w.any([
              'Filled with helium and complaints about the view of the parking lot.',
              'Top speed: eventually.',
              'Lighter than air, heavier than the brochure said.',
            ]),
          },
          r: 8.5,
          count: 3,
          distance: 34,
          outside: 1.3,
          size: 5,
          over: () => {
            w.flag.mesh.visible = false
          },
          also: (t, _dt, _l, k) => {
            w.flag.lay((s, out) => behind(c, t, 10.5 + s, 5.6, 0, out, -0.8), l, t * 0.6, k)
            behind(c, t, 6.8, 5.6, 0, a_)
            behind(c, t, 10.6, 5.6, 0, b_)
            w.ropes.line(a_.x, a_.y, a_.z - 0.4, b_.x, b_.y, b_.z - 0.8, 0.05, '#6b5b4c')
          },
        }),
        lead: (t: number, out: Lie, i = 0) => void behind(c, t, i * 20, 5.6, 0, out),
      }
    },
  },
]
