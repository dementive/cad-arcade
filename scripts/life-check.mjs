// Three whole days in Tiny City without a picture, and everything a real street would never do.
//   node scripts/life-check.mjs                    the test town
//   node scripts/life-check.mjs maps/*.json        street maps of real parts, from `map-dump.mjs`
//   options: --days=3 --table --break=<rule>       `--break` turns one rule off, to see that the check notices
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
const at = new URL('../src/modes/city/sim/', import.meta.url).href
const [{ testTown }, { Sim, HOUR }, { High }, { opening }] = await Promise.all(
  ['town.ts', 'sim.ts', 'high.ts', 'days.ts'].map((f) => import(at + f)),
)
const args = process.argv.slice(2)
const option = (k, d) => args.find((a) => a.startsWith(`--${k}`))?.split('=')[1] ?? (args.includes(`--${k}`) ? true : d)
const days = +option('days', 3)
const broken = option('break', '')
const files = args.filter((a) => !a.startsWith('--'))
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const pct = (l, f) => {
  const s = [...l].sort((a, b) => a - b)
  return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * f))] : 0
}
const clock = (h) =>
  `${String(Math.floor(((h % 24) + 24) % 24)).padStart(2, '0')}:${String(Math.floor((((h % 1) + 1) % 1) * 60)).padStart(2, '0')}`

/** Everything wrong, with the first few examples of each. */
class Book {
  list = new Map()
  add(what, text) {
    const e = this.list.get(what) ?? { n: 0, eg: [] }
    e.n++
    if (e.eg.length < 3) {
      e.eg.push(text())
    }
    this.list.set(what, e)
  }
  n(what) {
    return this.list.get(what)?.n ?? 0
  }
}

/** Rules switched off one at a time: what the old city did. */
const spoil = (sim) => {
  if (broken === 'priority') {
    sim.cars.ask = (v, i) => [v.route[i]]
  }
  if (broken === 'following') {
    sim.cars.behind = (_v, _gap, _vl, acc) => acc
  }
  if (broken === 'crossings') {
    sim.feet.mayCross = () => true
    sim.cars.people.on = () => []
  }
  if (broken === 'pavements') {
    const half = sim.feet.half.bind(sim.feet)
    sim.feet.half = (q) => half(q) + 0.7
  }
  if (broken === 'manners') {
    sim.feet.apart = () => {}
    sim.feet.grid.get = () => undefined
  }
  if (broken === 'lights') {
    const light = sim.cars.light.bind(sim.cars)
    sim.cars.ask = (v, i) => [v.route[i]]
    void light
  }
}

const check = (map, name, seed = 3) => {
  const t0 = performance.now()
  const sim = new Sim(map, seed, {
    hour: 3.5,
    warm: 0,
    dow: option('dow', undefined) !== undefined ? +option('dow') : 0,
  })
  if (!sim.people.length || map.lanes.length < 4) {
    return (
      console.log(`\n${name}: nobody lives here (${map.buildings.length} buildings, ${map.lanes.length} lanes)`),
      true
    )
  }
  spoil(sim)
  const { cars, feet, net, M } = sim
  const book = new Book()
  const when = () => clock(sim.now)

  // The ground as tenths of a unit: which of it is road, which is crossing, which is indoors.
  const cell = 0.1
  const key = (x, y, z) => `${Math.round(x / cell)},${Math.round(y / cell)},${Math.round(z * 2)}`
  const [road, zebra, indoors] = [new Set(), new Set(), new Set()]
  const o = { x: 0, y: 0, z: 0, dx: 1, dy: 0 }
  const strip = (t, half, set) => {
    for (let s = 0; s <= t.length; s += 0.07) {
      void t.at(s, o)
      for (let d = -half; d <= half + 1e-6; d += 0.07) {
        for (const dz of [-0.25, 0.25]) {
          set.add(key(o.x - o.dy * d, o.y + o.dx * d, o.z + dz))
        }
      }
    }
  }
  const tunnel = new Set((map.roads ?? []).filter((r) => r.tunnel).map((r) => r.id))
  for (const l of net.lanes) {
    if (!tunnel.has(l.lane.road)) {
      strip(l.t, Math.max(0.1, l.lane.width / 2 - 0.14), road)
    }
  }
  for (const w of net.walks) {
    if (w.link.kind === 'crossing') {
      strip(w.t, w.link.width / 2 + 0.12, zebra)
    }
  }
  const within = (x, y, f) => {
    let c = false
    for (let i = 0, j = f.length - 1; i < f.length; j = i++) {
      if (f[i][1] > y !== f[j][1] > y && x < ((f[j][0] - f[i][0]) * (y - f[i][1])) / (f[j][1] - f[i][1]) + f[i][0]) {
        c = !c
      }
    }
    return c
  }
  for (const b of map.buildings) {
    const xs = b.footprint.map((p) => p[0])
    const ys = b.footprint.map((p) => p[1])
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += cell) {
      for (let y = Math.min(...ys); y <= Math.max(...ys); y += cell) {
        if (
          ![
            [0.09, 0],
            [-0.09, 0],
            [0, 0.09],
            [0, -0.09],
          ].every(([a, c]) => within(x + a, y + c, b.footprint))
        ) {
          continue
        }
        for (let z = b.z; z < b.z + Math.max(0.5, Math.min(2, b.height)); z += 0.5) {
          indoors.add(key(x, y, z))
        }
      }
    }
  }

  const last = new Map()
  const long = new Map()
  const homes = new Int16Array(sim.people.length)
  const nights = Array.from({ length: days }, () => new Uint8Array(sim.people.length))
  const use = {}
  const outside = new Float64Array(24)
  const wheels = new Float64Array(24)
  let [side, turned, pull, brake, still, deepest, facing, faced, peak, peakN, rushed] = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  ]
  const speeds = []
  const mean = []
  const crowd = new Map()
  const kinds = {}
  const steps = Math.round(days * 24 * HOUR * 10)
  const buses = []
  for (let i = 0; i < steps; i++) {
    const before = performance.now()
    sim.step(0.1)
    const ms = performance.now() - before
    mean.push(ms)
    // -------------------------------------------------- wheels
    for (const [u, v, d] of cars.clashes(0.025)) {
      deepest = Math.max(deepest, d)
      book.add(
        'vehicles overlap',
        () =>
          `${when()} ${u.kind} ${u.id} ${u.state} and ${v.kind} ${v.id} ${v.state}, ${(d / M).toFixed(2)} m, at ${u.x.toFixed(1)}, ${u.y.toFixed(1)}`,
      )
    }
    let [n, sum] = [0, 0]
    for (const v of cars.list) {
      const p = last.get(v.id)
      const q = {
        x: v.x,
        y: v.y,
        h: v.h,
        v: v.v,
        state: v.state,
        lane: v.lane,
        s: v.s,
        owner: v.owner,
        light:
          v.state === 'lane' &&
          v.route.length &&
          net.lanes[v.route[0]].turn &&
          !net.lanes[v.lane].turn &&
          v.s < net.lanes[v.lane].stopAt
            ? cars.light(v.route[0])
            : -1,
      }
      last.set(v.id, q)
      // A bicycle put away and taken by somebody else counts as another one.
      if (
        v.state === 'off' ||
        !p ||
        p.state === 'off' ||
        (v.kind === 'bike' && (p.owner !== v.owner || (p.state === 'lane' && v.state === 'wait')))
      ) {
        continue
      }
      if (v.state !== p.state) {
        kinds[`${p.state}>${v.state}`] = (kinds[`${p.state}>${v.state}`] ?? 0) + 1
      }
      const go = Math.hypot(v.x - p.x, v.y - p.y) / 0.1
      if (go > 22 * M + 0.1) {
        book.add(
          'vehicle jumps',
          () => `${when()} ${v.kind} ${v.id} ${p.state}>${v.state} ${((go * 0.1) / M).toFixed(1)} m`,
        )
      }
      if (v.state === 'parked') {
        if (go > 0.01 && p.state === 'parked') {
          book.add('parked car moves', () => `${when()} ${v.kind} ${v.id}`)
        }
        continue
      }
      const w = Math.abs(wrap(v.h - p.h)) / 0.1
      if (v.state === 'lane' && p.state === 'lane') {
        const a = (v.v - p.v) / 0.1 / M
        pull = Math.max(pull, a)
        brake = Math.min(brake, a)
        if (a > 3 || a < -8) {
          book.add('impossible acceleration', () => `${when()} ${v.kind} ${v.id} ${a.toFixed(1)} m/s2 ${v.why}`)
        }
        const g = (v.v / M) * w
        side = Math.max(side, g)
        if (g > 4.5) {
          book.add('too fast round a bend', () => `${when()} ${v.kind} ${v.id} ${g.toFixed(1)} m/s2 on ${v.lane}`)
        }
        // The middle of the back axle goes where the wheels point.
        const back = v.len / 2 - v.back
        const [rx, ry] = [
          v.x - Math.cos(v.h) * back - (p.x - Math.cos(p.h) * back),
          v.y - Math.sin(v.h) * back - (p.y - Math.sin(p.h) * back),
        ]
        const slide = Math.abs(-Math.sin((v.h + p.h) / 2) * rx + Math.cos((v.h + p.h) / 2) * ry)
        if (slide > 0.02 + 0.3 * Math.hypot(rx, ry)) {
          book.add('slides sideways', () => `${when()} ${v.kind} ${v.id} ${(slide / M).toFixed(2)} m on lane ${v.lane}`)
        }
        if (i % 5 === 0) {
          // Its nose on a lane it may be on.
          const [nx, ny] = [v.x + Math.cos(v.h) * (v.base - back), v.y + Math.sin(v.h) * (v.base - back)]
          const off = Math.min(...[v.lane, ...v.trail.slice(-3)].map((l) => net.lanes[l].t.nearest(nx, ny).d))
          if (off > (v.kind === 'bike' || v.len > 6 * M ? 0.95 : 0.55) * M) {
            book.add('off its lane', () => `${when()} ${v.kind} ${v.id} ${(off / M).toFixed(2)} m from lane ${v.lane}`)
          }
        }
        if (p.light === 2 && (p.lane !== v.lane || v.s > net.lanes[v.lane].stopAt + 0.3 * M) && !v.siren) {
          book.add('runs a red', () => `${when()} ${v.kind} ${v.id} into ${v.lane}`)
        }
        // Loading is a cause, but not for ever.
        const cause =
          v.why === 'road closed' ||
          (v.still < 200 && (v.why === 'kerb' || v.why === 'behind a stop' || v.hold > cars.time))
        if (!cause) {
          still = Math.max(still, v.still)
        }
        if ((!cause && Math.abs(v.still - 120) < 0.06) || (v.why !== 'road closed' && Math.abs(v.still - 200) < 0.06)) {
          book.add(
            'stands for ages',
            () =>
              `${when()} ${v.kind} ${v.id} "${v.why}" lane ${v.lane} at ${v.s.toFixed(1)} of ${net.lanes[v.lane].t.length.toFixed(1)}`,
          )
        }
        n++
        sum += v.v / Math.max(0.1, net.lanes[v.lane].lane.speed)
      }
      if (w > 0.02) {
        const r = go / w / M
        turned = Math.max(turned, w)
        if (go < 0.02 && w > 0.35) {
          book.add('spins on the spot', () => `${when()} ${v.kind} ${v.id} ${v.state}`)
        } else if (r < (v.kind === 'bike' ? 0.7 : 1.8) && go > 0.1) {
          book.add('turns too tightly', () => `${when()} ${v.kind} ${v.id} ${v.state} radius ${r.toFixed(1)} m`)
        }
      }
    }
    const h = sim.hour
    if (n > 3 && ((h > 7.5 && h < 9) || (h > 16.5 && h < 18.5)) && sim.weekday() < 5) {
      peak += sum / n
      peakN++
      if (sum / n < 0.12 && n > 12) {
        rushed++
      }
    }
    wheels[Math.floor(h)] += n / days / (HOUR * 10)

    // -------------------------------------------------- feet
    if (i % 2 === 0) {
      const grid = new Map()
      for (const w of feet.list) {
        if (w.gone) {
          continue
        }
        const a = sim.people[w.id]
        const go = Math.hypot(w.x - w.px, w.y - w.py)
        if (go > 0.13 || Math.abs(w.z - w.pz) > 0.24) {
          book.add(
            'teleports',
            () => `${when()} person ${w.id} ${(go / M).toFixed(1)} m, ${((w.z - w.pz) / M).toFixed(1)} up`,
          )
        }
        if (go > 0.008 && w.v > 0.06) {
          faced++
          if (Math.abs(wrap(Math.atan2(w.y - w.py, w.x - w.px) - w.h)) < 1.05) {
            facing++
          }
        }
        const k = key(w.x, w.y, w.z)
        const seg = w.segs[w.i]
        // On foot, and a bumper in them that is still rolling.
        if (!w.stand && seg?.link >= 0) {
          for (const v of cars.list) {
            if (
              (v.state === 'lane' || v.state === 'move') &&
              v.v > 0.4 * M &&
              v.kind !== 'bike' &&
              Math.abs(v.z - w.z) < 0.6 &&
              Math.abs(v.x - w.x) < 1.3 &&
              Math.abs(v.y - w.y) < 1.3
            ) {
              const [dx, dy] = [w.x - v.x, w.y - v.y]
              const [u, q] = [dx * Math.cos(v.h) + dy * Math.sin(v.h), -dx * Math.sin(v.h) + dy * Math.cos(v.h)]
              if (Math.abs(u) < v.len / 2 && Math.abs(q) < v.wid / 2) {
                book.add(
                  'drives into somebody',
                  () =>
                    `${when()} ${v.kind} ${v.id} ${v.state} at ${(v.v / M).toFixed(1)} m/s, person ${w.id} at ${w.x.toFixed(1)}, ${w.y.toFixed(1)}, link ${seg.link} ${net.walks[seg.link].link.kind}`,
                )
              }
            }
          }
        }
        const crossing = seg && seg.link >= 0 && net.walks[seg.link].link.kind === 'crossing'
        if (road.has(k) && !zebra.has(k) && !crossing && !(seg && feet.soft.has(seg.link))) {
          // Somebody getting into or out of something is allowed one step off the kerb.
          const beside = cars.list.some((v) => v.state !== 'off' && Math.hypot(v.x - w.x, v.y - w.y) < v.len / 2 + 0.45)
          const off =
            seg &&
            seg.link < 0 &&
            Math.hypot(seg.b[0] - seg.a[0], seg.b[1] - seg.a[1]) < 7 * M &&
            ['tocar', 'walk', 'cycle', 'tostop'].includes(sim.way(a)) &&
            a.trip?.mode !== 'walk'
          if (!beside && !off) {
            book.add(
              'walks on the road',
              () =>
                `${when()} person ${w.id} ${sim.way(a)} at ${w.x.toFixed(1)}, ${w.y.toFixed(1)}, link ${seg?.link} ${seg?.link >= 0 ? net.walks[seg.link].link.kind : ''}`,
            )
          }
        }
        // In and out of their own door, which may stand a little back from the front of the house.
        const porch =
          seg &&
          (w.i <= 1 || w.i >= w.segs.length - 2) &&
          [a.trip?.from, a.trip?.to].some(
            (b) => b >= 0 && Math.hypot(map.buildings[b].door.x - w.x, map.buildings[b].door.y - w.y) < 1.2,
          )
        if (indoors.has(k) && !porch) {
          book.add(
            'walks through a wall',
            () =>
              `${when()} person ${w.id} ${sim.way(a)} at ${w.x.toFixed(1)}, ${w.y.toFixed(1)}, link ${seg?.link} ${seg?.link >= 0 ? net.walks[seg.link].link.kind : ''}`,
          )
        }
        const c = Math.floor(w.x / 0.2) * 65536 + Math.floor(w.y / 0.2)
        for (const dx of [-65536, 0, 65536]) {
          for (const dy of [-1, 0, 1]) {
            for (const u of grid.get(c + dx + dy) ?? []) {
              if (Math.abs(u.z - w.z) < 0.2 && Math.hypot(u.x - w.x, u.y - w.y) < 0.055) {
                const pair = u.id < w.id ? `${u.id}.${w.id}` : `${w.id}.${u.id}`
                const t = crowd.get(pair)
                const c2 = t && t.i === i - 2 ? { n: t.n + 1, i } : { n: 1, i }
                crowd.set(pair, c2)
                if (c2.n === 13) {
                  book.add(
                    'stands inside somebody',
                    () => `${when()} ${pair} ${sim.way(a)} at ${w.x.toFixed(1)}, ${w.y.toFixed(1)}`,
                  )
                }
              }
            }
          }
        }
        grid.get(c)?.push(w) ?? grid.set(c, [w])
      }
      if (i % 3000 === 0) {
        crowd.clear()
      }
    }
    // -------------------------------------------------- days
    if (i % 100 === 0) {
      const d = Math.floor((sim.now - 12) / 24)
      const H = Math.floor(h)
      const by = (use[H] ??= {})
      for (const a of sim.people) {
        if (a.at === a.home && d >= 0 && d < days) {
          nights[d][a.id] = 1
        }
        const k = a.at < 0 ? 'out' : a.at === a.home ? 'home' : map.buildings[a.at].use
        by[k] = (by[k] ?? 0) + 1 / (HOUR / 10) / days
      }
      // What the card says against what is so.
      for (let k = 0; k < 12; k++) {
        const a = sim.people[(i * 7 + k * 131) % sim.people.length]
        const t = sim.tell(a)
        const place = a.at >= 0 ? map.buildings[a.at].name : ''
        const wrong = (why) => book.add('card is wrong', () => `${when()} person ${a.id}: "${t.now}" but ${why}`)
        if (a.at >= 0 && !a.trip) {
          if (a.at === a.home) {
            if (!/^(At home|Asleep|Working from home)$/.test(t.now)) {
              wrong('is at home')
            }
          } else if (!t.now.includes(place)) {
            wrong(`is in ${place}`)
          }
          if (/^At work/.test(t.now) !== (a.at === a.job && a.now.what === 'work')) {
            wrong('work does not match')
          }
        }
        if (a.w && /^(At |Asleep|In lessons|Having (?!a look)|Shopping)/.test(t.now)) {
          wrong('is out of doors')
        }
        if (a.on?.kind === 'bus' && !/^On the bus/.test(t.now)) {
          wrong('is on a bus')
        }
        if (a.on?.kind === 'train' && !/^On the train/.test(t.now)) {
          wrong('is on a train')
        }
        if (
          /^Driving/.test(t.now) &&
          !(a.on?.kind === 'car' && a.on.v.riders[0] !== undefined && a.on.v.use === 'private')
        ) {
          wrong('is not in their car')
        }
        if (t.plan.filter((q) => q.state === 'now' || q.state === 'going').length !== 1) {
          wrong('the plan has no now')
        }
        if (a.trip && !t.to) {
          wrong('has nowhere to go')
        }
        const open =
          a.at >= 0 && !a.trip && ['shop', 'cafe', 'lunch', 'pub'].includes(a.now.what)
            ? opening(map.buildings[a.at], sim.weekday())
            : null
        if (open && (sim.hour < open.from - 0.1 || sim.hour > open.to + 0.75) && sim.hour > 3) {
          book.add('in a closed shop', () => `${when()} person ${a.id} ${t.now}, open ${open.from} to ${open.to}`)
        }
      }
    }
    outside[Math.floor(h)] += feet.list.length / days / (HOUR * 10)
    if (i % 600 === 0) {
      speeds.push(ms)
    }
  }
  void homes
  void long
  void buses
  void speeds
  const secs = (performance.now() - t0) / 1000
  const work = sim.log.late.filter((l) => ['work', 'school', 'study'].includes(l.what))
  const daily = Array.from({ length: days }, (_, d) => {
    const l = work.filter((q) => q.day === d)
    return l.length ? l.filter((q) => q.late <= 10).length / l.length : 1
  })
  const away = nights
    .slice(0, days - 1)
    .map((n, d) => sim.people.filter((a) => !n[a.id] && a.shift !== 'night').length + 0 * d)
  const trips = {}
  for (const [k, n] of sim.log.trips) {
    const [H, m] = k.split('.')
    ;(trips[m] ??= new Array(24).fill(0))[+H] += n / days
  }
  const sums = Object.fromEntries(Object.entries(trips).map(([m, l]) => [m, Math.round(l.reduce((a, b) => a + b, 0))]))
  const late = sim.transit.lines.flatMap((l) => l.late)
  const stops = (k) => map.stops.filter((s) => s.kind === k).length

  console.log(
    `\n${name}: ${sim.people.length} people, ${cars.list.filter((v) => v.use === 'private').length} cars, ${sim.transit.lines.reduce((n, l) => n + l.buses.length, 0)} buses on ${sim.transit.lines.length} lines, ${sim.transit.rail?.trains.length ?? 0} trains; ${days} days in ${secs.toFixed(0)} s, a step ${(mean.reduce((a, b) => a + b, 0) / mean.length).toFixed(2)} ms, 99% under ${pct(mean, 0.99).toFixed(2)}`,
  )
  const lines = []
  const expect = (what, ok, text) => lines.push([ok, what, text])
  const never = (what, most = 0) => {
    const n = book.n(what)
    expect(`never: ${what}`, n <= most, n ? `${n} times. ${book.list.get(what).eg.join(' | ')}` : '')
  }
  never('vehicles overlap')
  never('vehicle jumps')
  never('parked car moves')
  never('off its lane')
  never('impossible acceleration')
  never('too fast round a bend')
  never('slides sideways')
  never('spins on the spot')
  never('turns too tightly')
  never('runs a red')
  never('drives into somebody')
  never('stands for ages')
  expect(
    'no gridlock at the peak',
    !peakN || (peak / peakN > 0.25 && rushed < peakN * 0.02),
    `on average ${((peak / Math.max(1, peakN)) * 100).toFixed(0)}% of the limit, junctions and stops included; longest wait ${still.toFixed(0)} s`,
  )
  never('walks on the road')
  never('walks through a wall')
  never('teleports')
  never('stands inside somebody')
  expect(
    'people face the way they walk',
    facing / Math.max(1, faced) > 0.97,
    `${((facing / Math.max(1, faced)) * 100).toFixed(1)}%`,
  )
  expect(
    'everybody comes home every night',
    away.every((n) => !n),
    away.join(', '),
  )
  expect(
    'at work within 10 minutes',
    daily.every((q) => q >= 0.95),
    daily.map((q) => `${(q * 100).toFixed(1)}%`).join(', '),
  )
  if (late.length) {
    expect(
      'buses keep the timetable',
      Math.abs(pct(late, 0.5)) < 60 && pct(late, 0.9) < 180 && pct(late, 0.05) > -30,
      `nineteen in twenty no more than ${Math.max(0, -pct(late, 0.05)).toFixed(0)} s early, nine in ten no more than ${Math.max(0, pct(late, 0.9)).toFixed(0)} s late`,
    )
  }
  for (const m of [
    'walk',
    ...(sim.people.length > 500 ? ['drive'] : []),
    ...(sim.people.length > 1000 ? ['cycle'] : []),
    ...(late.length ? ['bus'] : []),
    ...(sim.transit.rail && stops('train') > 1 ? ['train'] : []),
    ...(sim.taxis.length && sim.people.length > 1000 ? ['taxi'] : []),
  ]) {
    expect(`somebody goes by ${m}`, sums[m] > 0, `${sums[m] ?? 0} a day`)
  }
  never('card is wrong')
  never('in a closed shop')
  expect(
    'nobody gets stuck',
    !Object.keys(sim.log.odd).some((k) => /^gave up/.test(k)) || (sim.log.odd['gave up'] ?? 0) <= days * 4,
    JSON.stringify(sim.log.odd),
  )
  for (const [ok, what, text] of lines) {
    console.log(`  ${ok ? '✓' : '✗'} ${what}${text ? `: ${text}` : ''}`)
  }
  console.log(
    `  hardest: pulls away ${pull.toFixed(1)}, brakes ${(-brake).toFixed(1)}, sideways ${side.toFixed(1)} m/s2; turns ${((turned * 180) / Math.PI).toFixed(0)} degrees a second; deepest overlap ${(deepest / M).toFixed(2)} m`,
  )
  if (option('table', false)) {
    const modes = Object.keys(sums).sort((a, b) => sums[b] - sums[a])
    const uses = [
      'home',
      'office',
      'factory',
      'school',
      'shop',
      'cafe',
      'fun',
      'civic',
      'station',
      'farm',
      'out',
    ].filter((u) => Object.values(use).some((r) => r[u] >= 1))
    console.log(`\n  A typical day (average of ${days}). Trips that set off in each hour, then who is where.\n`)
    console.log(`  | hour | ${modes.join(' | ')} | ${uses.join(' | ')} | wheels moving |`)
    console.log(`  |${' --- |'.repeat(modes.length + uses.length + 2)}`)
    for (let H = 0; H < 24; H++) {
      console.log(
        `  | ${String(H).padStart(2, '0')} | ${modes.map((m) => Math.round(trips[m][H]) || '').join(' | ')} | ${uses.map((u) => Math.round(use[H]?.[u] ?? 0) || '').join(' | ')} | ${Math.round(wheels[H]) || ''} |`,
      )
    }
    console.log(`  | all | ${modes.map((m) => sums[m]).join(' | ')} |`)
  }
  return lines.every((l) => l[0])
}
/** The motorway round the outside has its own drivers. */
const ringRoad = (roads, metre, _name) => {
  const edges = new Map()
  for (const l of roads.lanes) {
    if (!edges.has(l.edge)) {
      edges.set(l.edge, { id: l.edge, bridge: l.bridge })
    }
    l.edge = edges.get(l.edge)
  }
  const high = new High(roads, metre, 5)
  const [hits, held] = [new Set(), new Map()]
  let [sum, n, stuck] = [0, 0, 0]
  for (let i = 0; i < 600 * 24; i++) {
    high.step(0.1)
    if (i % 3 === 0) {
      for (const [u, v, d] of high.cars.clashes(0.025)) {
        if (!hits.has(`${u.id}.${v.id}`)) {
          hits.add(`${u.id}.${v.id}`)
          held.set(
            `${u.id}.${v.id}`,
            `${u.kind} and ${v.kind}, ${(d / metre).toFixed(2)} m, at ${u.x.toFixed(1)}, ${u.y.toFixed(1)}`,
          )
        }
      }
    }
    if (i % 10 === 0) {
      for (const v of high.cars.list) {
        if (v.state === 'lane') {
          sum += v.v / (26 * metre)
          n++
          stuck = Math.max(stuck, v.still)
        }
      }
    }
  }
  const ok = !hits.size && stuck < 60
  console.log(
    `  ${ok ? '✓' : '✗'} motorway: ${high.cars.list.length} vehicles for a day at ${((sum / Math.max(1, n)) * 100).toFixed(0)}% of the limit, longest wait ${stuck.toFixed(0)} s, ${hits.size} overlaps ${[...held.values()].slice(0, 3).join(' | ')}`,
  )
  return ok
}
let good = true
if (!files.length) {
  good = check(testTown(), broken ? `Test town, without ${broken}` : 'Test town')
}
for (const f of files) {
  const maps = JSON.parse(readFileSync(f, 'utf8'))
  maps.forEach((m, i) => {
    if (m.buildings.length > 2 && !(option('first', false) && i)) {
      good = check(m, basename(f, '.json') + (i ? `, side ${i + 1}` : '')) && good
    }
  })
  if (maps[0].high?.lanes.length) {
    good = ringRoad(maps[0].high, maps[0].metre, f) && good
  }
}
process.exit(good ? 0 : 1)
