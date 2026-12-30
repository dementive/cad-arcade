// PORT=5330 node scripts/event-look.mjs <tag> <part|lego> <event|-> <hour> <seconds,…> [stay|part|x,y,z,tx,ty,tz|near:dist,turn,up] [weather]: pictures of something that happens, at those seconds after it began.
// `stay` (the usual): from where the game itself looks at it. near: `dist` from its middle, `turn` and `up` in degrees. Pictures: shots/tmp/<tag>-<second>.jpg
import { browser, open, partOf } from './lib/page.mjs'
const [tag, part, what, hour, secs, eye = '', sky = 'clear'] = process.argv.slice(2)
const b = await browser()
const p = await open(b, await partOf(part), { width: 1470, height: 800, scale: 2 })
await p.waitForTimeout(3500)
await p.keyboard.press('u')
await p.evaluate(
  ([h, w]) => {
    const c = window.__city
    c.world.pickWeather(w)
    c.world.air.skip?.()
    c.go('part', h)
  },
  [+hour, sky],
)
await p.waitForTimeout(2000)
await p.evaluate((h) => window.__city.run(h), +hour)
await p.waitForTimeout(500)
const said = await p.evaluate((what) => {
  const c = window.__city
  if (what !== '-') {
    return c.world.shows.able.some((q) => q.id === what) ? String(c.event(what)) : String(c.cause(what))
  }
}, what)
if (eye.startsWith('near:')) {
  await p.waitForFunction(() => window.__city.world.shows.seen, null, { timeout: 20000 }).catch(() => {})
}
if (eye && eye !== 'stay') {
  await p.evaluate(
    ([e, h]) => {
      const c = window.__city
      if (e === 'part') {
        c.go('part', h)
        c.run(h)
        return
      }
      if (e.startsWith('near:')) {
        const [d, a, u] = e.slice(5).split(',').map(Number),
          T = c.world.shows.seen
        if (!T) {
          return
        }
        const [A, U] = [(a * Math.PI) / 180, (u * Math.PI) / 180]
        c.look(
          T.x + Math.cos(A) * Math.cos(U) * d,
          T.y + Math.sin(A) * Math.cos(U) * d,
          T.z + Math.sin(U) * d,
          T.x,
          T.y,
          T.z,
          h,
        )
        c.run(h)
        return
      }
      c.look(...e.split(',').map(Number), h)
      c.run(h)
    },
    [eye, +hour],
  )
}
let t = 0
for (const s of secs.split(',').map(Number)) {
  await p.waitForTimeout(Math.max(0, (s - t) * 1000))
  t = s
  const a = Date.now()
  await p.screenshot({ path: `shots/tmp/${tag}-${s}.jpg`, type: 'jpeg', quality: 88 })
  t += (Date.now() - a) / 1000
}
console.log(tag, 'caused', said, 'errors', p.errors.size, [...p.errors.keys()][0]?.slice(0, 300) ?? '')
await b.close()
