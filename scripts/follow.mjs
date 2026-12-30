// Follows one citizen of Tiny City through a day at 10x, with the card open, as one sheet of frames plus what the simulation says.
//   PORT=5330 node scripts/follow.mjs <out folder> <part|lego> <bus|parent|dog|train|shop> [from hour] [frames]
import { mkdirSync, writeFileSync } from 'node:fs'
import { base, chrome, partOf } from './lib/page.mjs'
const [out, which, kind, from = '6', frames = '18'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chrome()
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message))
const part = await partOf(which)
await page.goto(`${base}/?mode=city${part ? `&part=${encodeURIComponent(part)}` : ''}`)
for (let i = 0; i < 60 && !(await page.evaluate(() => !!window.__city?.run)); i++) {
  await page.waitForTimeout(1000)
}
await page.waitForTimeout(1500)
await page.evaluate((h) => window.__city.run(+h, 1), from)
await page.waitForTimeout(1500)
const id = await page.evaluate((k) => {
  const { world } = window.__city
  const { sim } = world
  const P = sim.people
  const day = (a) => a.plan.map((q) => q.what)
  const a =
    k === 'dog'
      ? P.find((a) => a.role === 'retired' && a.dog && day(a).includes('bench'))
      : k === 'parent'
        ? P.find((a) => day(a).includes('take'))
        : k === 'shop'
          ? P.find((a) => a.title === 'shopkeeper' && day(a).includes('work'))
          : P.filter((a) => a.role === 'worker' && a.job >= 0 && day(a).includes('work') && a.shift === 'day').sort(
              (p, q) => {
                const d = (z) => {
                  const [h, j] = [sim.map.buildings[z.home].door, sim.map.buildings[z.job].door]
                  return Math.hypot(h.x - j.x, h.y - j.y)
                }
                return d(q) - d(p)
              },
            )[k === 'train' ? 1 : 0]
  if (!a) {
    return -1
  }
  world.someone = () => world.meet(a, world.towns[0].position(a, world.alpha, world.towns[0].group.position.clone()))
  return a.id
}, kind)
if (id < 0) {
  console.log('nobody like that')
  await browser.close()
  process.exit(1)
}
await page.getByRole('button', { name: 'Follow' }).click()
await page.getByRole('button', { name: /A person/ }).click()
await page.evaluate(() => {
  const c = window.__city
  c.world.sim
}, null)
await page
  .getByRole('button', { name: '10×' })
  .click()
  .catch(() => {})
const [shots, said] = [[], []]
for (let i = 0; i < +frames; i++) {
  await page.waitForTimeout(5600)
  shots.push((await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64'))
  said.push(
    await page.evaluate((id) => {
      const { sim, hour } = window.__city.world
      const a = sim.people[id]
      const it = a.plan[a.k]
      return `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}  sim: ${a.trip ? `on the way (${sim.way(a)}) to ${a.trip.item?.what}` : `at ${a.at >= 0 ? sim.map.buildings[a.at].name : 'a spot'}, ${it?.what}`}  |  card: ${(document.querySelector('.city-card')?.innerText ?? 'no card').replace(/\s*\n\s*/g, ' / ').slice(0, 330)}`
    }, id),
  )
}
console.log(kind, id, '\n' + said.join('\n'))
const sheet = await browser.newPage({ viewport: { width: 1920, height: Math.ceil(shots.length / 3) * 360 } })
await sheet.setContent(
  `<style>body{margin:0;display:grid;grid-template-columns:repeat(3,640px)}img{width:640px;display:block}</style>${shots.map((s) => `<img src="data:image/jpeg;base64,${s}">`).join('')}`,
)
await sheet.waitForTimeout(400)
writeFileSync(`${out}/follow-${kind}.jpg`, await sheet.screenshot({ type: 'jpeg', quality: 84 }))
await browser.close()
