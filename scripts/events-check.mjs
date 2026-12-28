// Plays every event from start to end, twice, in fast time, and says how long it is, what a frame of it costs and what it leaves behind.
//   PORT=5330 node scripts/events-check.mjs <part|lego> [event,…]
import { browser, open, partOf } from './lib/page.mjs'
const [part = 'lego', only = ''] = process.argv.slice(2)
const b = await browser()
const p = await open(b, await partOf(part), { width: 900, height: 500, scale: 1 })
await p.waitForTimeout(3000)
const all = await p.evaluate(() => {
  const s = window.__city.world.shows
  s.wait = 1e9
  s.clear()
  window.__city.world.pickWeather('clear')
  return s.able.map((e) => ({ id: e.id, at: e.at ?? e.hours[0] }))
})
console.log(part, all.length, 'possible:', all.map((q) => q.id).join(' '))
for (const e of all.filter((q) => !only || only.split(',').includes(q.id))) {
  const line = []
  for (let k = 0; k < 2; k++) {
    const had = p.errors.size
    const before = await p.evaluate(() => {
      const w = window.__city.world,
        s = w.shows
      s.wait = 1e9
      return {
        people: w.towns.reduce((n, t) => n + t.posted.length, 0),
        groups: s.group.children.length,
        held: s.here.taken.length,
        casters: w.shades.close.length,
      }
    })
    await p.evaluate(
      ([id, h]) => {
        const c = window.__city
        c.run(h)
        c.event(id)
      },
      [e.id, e.at],
    )
    const up = await p
      .waitForFunction((id) => window.__city.world.shows.on.some((q) => q.e.id === id), e.id, { timeout: 25000 })
      .then(
        () => true,
        () => false,
      )
    if (!up) {
      line.push('DID NOT BEGIN')
      break
    }
    await p.waitForTimeout(1500)
    const r = await p
      .evaluate(
        ([id, was]) => {
          const w = window.__city.world,
            s = w.shows
          const q = s.on.find((o) => o.e.id === id)
          const eye = (q.p.see?.target ?? s.here.w.part.center).clone()
          eye.z += 6
          let [n, worst, sum, time, draws, tris] = [0, 0, 0, w.time, 0, 0]
          q.group.traverse((o) => {
            if (o.isMesh || o.isPoints) {
              draws++
              const g = o.geometry
              tris +=
                (Math.min(g.index?.count ?? g.attributes.position?.count ?? 0, g.drawRange.count) / 3) *
                (o.isInstancedMesh ? o.count : 1)
            }
          })
          const people = w.towns.reduce((n, t) => n + t.posted.length, 0) - was.people
          while (s.on.includes(q) && n < 9000) {
            const t = performance.now()
            s.update(0.05, (time += 0.05), eye)
            const d = performance.now() - t
            sum += d
            worst = Math.max(worst, d)
            n++
          }
          const left = {
            people: w.towns.reduce((n, t) => n + t.posted.length, 0) - was.people,
            groups: s.group.children.length - was.groups,
            held: s.here.taken.length - was.held,
            casters: w.shades.close.length - was.casters,
          }
          return {
            sec: Math.round(n / 20),
            ms: +(sum / n).toFixed(2),
            worst: +worst.toFixed(1),
            draws,
            k: Math.round(tris / 1000),
            people,
            left:
              Object.entries(left)
                .filter(([k, v]) => v > 0)
                .map(([k, v]) => `${k} ${v}`)
                .join(' ') || 'nothing',
            ended: n < 9000,
          }
        },
        [e.id, before],
      )
      .catch((x) => ({ broke: String(x.message).slice(0, 200) }))
    await p.waitForTimeout(400)
    line.push(
      JSON.stringify(r) +
        (p.errors.size > had ? ` ERRORS ${[...p.errors.keys()].slice(had).join(' | ').slice(0, 300)}` : ''),
    )
  }
  console.log(e.id.padEnd(12), line.join('\n             '))
}
await b.close()
