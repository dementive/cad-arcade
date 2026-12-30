// Watches Tiny City live: bursts of frames of one spot, as one sheet each.
//   PORT=5330 node scripts/watch.mjs <out folder> <part|lego> <name:hour:where:frames:ms:speed> ...
// where: junction, crossing, stop, boarding, school, street, station, square, person, commuter (from the front door), view=<id>, or at=x,y,z,distance
import { mkdirSync, writeFileSync } from 'node:fs'
import { base, chrome, partOf } from './lib/page.mjs'
const [out, which, ...jobs] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chrome()
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message))
page.on(
  'console',
  (m) => ['error', 'warning'].includes(m.type()) && console.log(m.type().toUpperCase(), m.text().slice(0, 600)),
)
const part = await partOf(which)
await page.goto(`${base}/?mode=city${part ? `&part=${encodeURIComponent(part)}` : ''}`)
for (let i = 0; i < 60 && !(await page.evaluate(() => !!window.__city?.run)); i++) {
  await page.waitForTimeout(1000)
}
await page.waitForTimeout(1500)
await page.getByTitle('Weather and lens').click()
await page
  .getByRole('button', { name: 'Off' })
  .click()
  .catch(() => {})
await page.keyboard.press('Escape')
await page.addStyleTag({ content: '.city-menu,.city-top{display:none!important}' })
for (const job of jobs) {
  const [name, hour, where, frames = 12, ms = 500, speed = 1] = job.split(':')
  await page.evaluate(
    ([, h, sp]) => {
      const c = window.__city
      if (h !== '') {
        c.run(+h, +sp)
      }
      return true
    },
    [where, hour, speed],
  )
  await page.waitForTimeout(1800)
  // A station is only worth a look with a train coming in.
  if (where === 'station') {
    await page
      .waitForFunction(
        () => {
          const { sim } = window.__city.world
          const r = sim.transit.rail
          return (
            r &&
            r.trains.some(
              (t) =>
                t.at >= 0 &&
                t.wait < 1.5 &&
                (sim.transit.queue[r.stops[t.at].stop.id].length > 1 ||
                  t.riders.some((q) => q.to === r.stops[t.at].stop.id)),
            )
          )
        },
        null,
        { timeout: 90_000 },
      )
      .catch(() => console.log(name, 'no busy train in time'))
  }
  // Nor a stop without a bus, or a commuter who has left already.
  if (where === 'boarding') {
    await page
      .waitForFunction(
        () => {
          const { sim } = window.__city.world
          return sim.transit.lines.some((l) =>
            l.buses.some((b) => {
              const q = l.stops[b.g % l.stops.length]
              const n = sim.transit.queue[q.id].length + b.riders.filter((r) => r.to === q.id).length
              const v = b.v
              return (
                !b.at &&
                v.lane === q.lane &&
                n > 0 &&
                l.s[b.g % l.stops.length] - v.s < 5 &&
                (window.__stop = q.id) !== null
              )
            }),
          )
        },
        null,
        { timeout: 90_000 },
      )
      .catch(() => console.log(name, 'no busy bus in time'))
  }
  if (where === 'commuter') {
    await page
      .waitForFunction(
        () => {
          const { sim } = window.__city.world
          const a = sim.people.find(
            (q) =>
              q.w &&
              q.trip?.item.what === 'work' &&
              q.trip.from === q.home &&
              q.w.i === 0 &&
              q.trip.legs[0].kind === 'walk' &&
              q.w.v > 0.05 &&
              q.trip.guess > 25 &&
              q.trip.guess < 110,
          )
          window.__who = a?.id
          return !!a
        },
        null,
        { timeout: 90_000, polling: 60 },
      )
      .catch(() => console.log(name, 'nobody leaves for work'))
  }
  const seen = await page.evaluate((w) => {
    const c = window.__city
    const { sim } = c.world
    const { map, net } = sim
    let at = null
    let far = 7
    let spots = null
    if (w.startsWith('at=')) {
      const q = w.slice(3).split(',').map(Number)
      at = q.slice(0, 3)
      far = q[3]
    } else if (w.startsWith('view=')) {
      c.go(w.slice(5))
      return w
    } else if (w === 'junction') {
      const js = map.junctions
        .filter((j) => j.turns.length > 5)
        .map((j) => ({
          j,
          n:
            sim.cars.list.filter((v) => v.state === 'lane' && Math.hypot(v.x - j.x, v.y - j.y) < 7).length +
            (j.control === 'signals' ? 4 : 0),
        }))
        .sort((a, b) => b.n - a.n)[0]
      at = [js.j.x, js.j.y, js.j.z]
      far = 9
    } else if (w === 'stop') {
      const i = map.stops
        .map((s, k) => ({ s, n: s.kind === 'bus' ? sim.transit.queue[k].length + 0.5 : -1 }))
        .sort((a, b) => b.n - a.n)[0].s
      const p = {}
      net.walks[i.link].t.at(i.linkS, p)
      at = [p.x, p.y, p.z]
    } else if (w === 'station') {
      const at_ = new Set(
        (sim.transit.rail?.trains ?? [])
          .filter((t) => t.at >= 0 && t.wait < 4)
          .map((t) => sim.transit.rail.stops[t.at].stop.id),
      )
      const i = map.stops
        .map((s, k) => ({ s, n: s.kind === 'train' ? sim.transit.queue[k].length + 0.5 + (at_.has(k) ? 50 : 0) : -1 }))
        .sort((a, b) => b.n - a.n)[0]
      if (!i || i.n < 0) {
        return null
      }
      const p = {}
      net.walks[i.s.link].t.at(i.s.linkS, p)
      at = [p.x, p.y, p.z]
      far = 12
    } else if (w === 'school') {
      const l = map.buildings
        .filter((q) => q.use === 'school')
        .map((b) => ({ b, n: sim.feet.list.filter((q) => Math.hypot(q.x - b.door.x, q.y - b.door.y) < 6).length }))
        .sort((p, q) => q.n - p.n)
      if (!l.length) {
        return null
      }
      spots = l.slice(0, 4).map(({ b }) => [b.door.x, b.door.y, b.door.z])
      at = spots[0]
      far = 9
    } else if (w === 'street') {
      const l = map.buildings
        .filter((b) => b.use === 'shop' || b.use === 'cafe')
        .map((b) => ({ b, n: sim.feet.list.filter((q) => Math.hypot(q.x - b.door.x, q.y - b.door.y) < 5).length }))
        .sort((p, q) => q.n - p.n)
      spots = l.slice(0, 6).map(({ b }) => [b.door.x, b.door.y, b.door.z])
      at = spots[0]
    } else if (w === 'square') {
      const s = sim.spots.map((q) => ({ q, n: sim.taken[q.id] })).sort((a, b) => b.n - a.n)[0].q
      at = [s.x, s.y, s.z]
      far = 6
    } else if (w === 'boarding') {
      if (window.__stop === undefined) {
        return null
      }
      const i = map.stops[window.__stop]
      const p = {}
      net.walks[i.link].t.at(i.linkS, p)
      at = [p.x, p.y, p.z]
    } else if (w === 'crossing') {
      const n = new Map()
      for (const q of sim.feet.list) {
        const l = q.kerb >= 0 ? q.kerb : q.segs[q.i]?.link
        if (l >= 0 && map.walks[l].kind === 'crossing') {
          n.set(l, (n.get(l) ?? 0) + 1)
        }
      }
      const l = [...n]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([l]) => {
          const p = {}
          const t = net.walks[l].t
          t.at(t.length / 2, p)
          return [p.x, p.y, p.z]
        })
      if (!l.length) {
        return null
      }
      spots = l
      at = l[0]
    } else if (w === 'commuter') {
      const a = sim.people[window.__who]
      if (!a?.w) {
        return null
      }
      const q = c.world.meet(a, c.world.towns[0].position(a, 1, new c.director.eye.constructor()))
      c.director.follow = q.follow
      c.director.joined = 0
      const t = sim.tell(a)
      return `${a.name}: ${t.now}; ${t.why}`
    } else if (w === 'person') {
      const q = c.world.someone()
      c.director.follow = q.follow
      c.director.joined = 0
      return 'following'
    }
    // From wherever there is a view.
    const V = c.director.eye.constructor
    let eye = null
    let p = null
    const most = far
    for (const spot of spots ?? [at]) {
      if (eye) {
        break
      }
      far = most
      at = spot
      p = new V(...at)
      const near = net.nearWalk(
        p.x,
        p.y,
        p.z,
        (l) => l.link.kind === 'pavement' || l.link.kind === 'path' || l.link.kind === 'platform',
      )
      const o = {}
      if (near.id >= 0) {
        net.walks[near.id].t.at(near.s, o)
      }
      const way = near.id >= 0 ? Math.atan2(o.dy, o.dx) : 0
      const all = far
      // Not through a house.
      const near_ = map.buildings
        .filter((b) => Math.hypot(b.door.x - p.x, b.door.y - p.y) < 30)
        .map((b) => ({ ...b, c: b.footprint }))
      const inside = (c, x, y) =>
        c.reduce((n, [ax, ay], i) => {
          const [bx, by] = c[(i + 1) % c.length]
          return n !== (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax)
        }, false)
      const clear = (e) => {
        for (let k = 0.02; k <= 1.04; k += 0.03) {
          const [x, y, z] = [p.x + (e.x - p.x) * k, p.y + (e.y - p.y) * k, p.z + 0.2 + (e.z - p.z - 0.2) * k]
          for (const b of near_) {
            if (
              z > b.z - 0.5 &&
              z < b.z + b.height + 0.8 &&
              [
                [0, 0],
                [0.5, 0],
                [-0.5, 0],
                [0, 0.5],
                [0, -0.5],
              ].some(([i, j]) => inside(b.c, x + i * k, y + j * k))
            ) {
              return false
            }
          }
        }
        return true
      }
      for (const k of [1, 0.65, 0.45]) {
        for (const lift of [0.4, 0.6, 0.85]) {
          for (const a of [
            0.25,
            -0.25,
            Math.PI - 0.25,
            Math.PI + 0.25,
            0.6,
            -0.6,
            Math.PI - 0.6,
            Math.PI + 0.6,
            1.2,
            -1.2,
            1.9,
            -1.9,
          ].map((q) => q + way)) {
            if (eye) {
              break
            }
            far = all * k
            const e = new V(
              p.x + Math.cos(a) * far * Math.cos(lift),
              p.y + Math.sin(a) * far * Math.cos(lift),
              p.z + Math.sin(lift) * far,
            )
            if (clear(e) && c.world.sees(p.clone().setZ(p.z + 0.2), e)) {
              eye = e
            }
          }
        }
      }
    }
    eye ??= new V(p.x, p.y - far * 0.5, p.z + far)
    c.look(eye.x, eye.y, eye.z, p.x, p.y, p.z + 0.1)
    return at
  }, where)
  if (!seen) {
    console.log(name, 'nothing like that here')
    continue
  }
  await page.waitForTimeout(400)
  const shots = []
  for (let i = 0; i < +frames; i++) {
    const t = Date.now()
    shots.push((await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64'))
    await page.waitForTimeout(Math.max(0, +ms - (Date.now() - t)))
  }
  const info = await page.evaluate(() => {
    const w = window.__city.world
    const s = w.sim
    const a = s.people[window.__who]
    return {
      who: a && s.tell(a).now,
      clock: window.__arcade?.clock,
      ms: window.__arcade?.updateMs,
      max: window.__arcade?.maxMs,
      calls: window.__arcade?.calls,
      out: s.feet.list.length,
      moving: s.cars.list.filter((v) => v.state === 'lane').length,
      odd: s.log.odd,
    }
  })
  const cols = +frames > 1 ? 3 : 1
  const W = +frames > 1 ? 640 : 1280
  const sheet = await browser.newPage({
    viewport: { width: cols * W, height: (Math.ceil(shots.length / cols) * W * 9) / 16 },
  })
  await sheet.setContent(
    `<style>body{margin:0;display:grid;grid-template-columns:repeat(${cols},${W}px)}img{width:${W}px;display:block}</style>${shots.map((s) => `<img src="data:image/jpeg;base64,${s}">`).join('')}`,
  )
  await sheet.waitForTimeout(300)
  writeFileSync(`${out}/${name}.jpg`, await sheet.screenshot({ type: 'jpeg', quality: 84 }))
  await sheet.close()
  console.log(name, JSON.stringify(seen), JSON.stringify(info))
  await page.evaluate(() => {
    window.__city.director.follow = null
  })
}
await browser.close()
