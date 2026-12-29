// Takes the picture of each game for the menu: public/cards/<game>.webp, from the game itself on the default part (Lego). Needs `cwebp`.
// PORT=5330 node scripts/cards.mjs [kart,city,…]
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { base, browser } from './lib/page.mjs'

const which = (process.argv[2] ?? 'kart,skate,city,fit,wars,stock,line').split(',')
const raw = mkdtempSync(join(tmpdir(), 'cards-'))
mkdirSync('public/cards', { recursive: true })
const b = await browser('firefox')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const HIDE =
  '.back,.mute,.pause-button,.hud,.chat,.kart .title,.sk-hud,.wars .office,.fit .layer,.fit .shares,.fit .bottom,.fit .board,.fit .far,.fit .hint,.fit .where,.fit .title,.fit .bubble,.fit .news,.line .title,.line .tag,.stock .title,.gone{opacity:0!important}'
/** What to open, what to wait for, what to do, the window, and the middle and the height of what goes on the card. */
const SCENES = {
  kart: [
    '&go&skip',
    '.kart .hud',
    async (p) => {
      await sleep(2500)
      await p.evaluate(
        (at) => {
          const k = window.__kart
          k.view.close = true
          k.game.auto = true
          k.sim(at, true)
        },
        Number(process.env.AT ?? 7.5),
      )
      await sleep(700)
    },
    [1400, 1000],
    [700, 690, 600],
  ],
  skate: [
    '',
    '.sk-title',
    async (p) => {
      await p.evaluate(() => document.querySelector('.sk-go').click())
      await sleep(5200)
      await p.keyboard.down('Space')
      await sleep(1500)
      await p.keyboard.up('Space')
      await sleep(280)
      await p.keyboard.press('k')
      await sleep(120)
    },
    [1300, 1000],
    [650, 640, 620],
  ],
  city: [
    '',
    '.city canvas',
    async (p) => {
      await p.waitForFunction(() => window.__city, null, { timeout: 180000 })
      await sleep(5000)
      // The town that hangs under the part, with its lanterns on.
      await p.evaluate(() => window.__city.go('under', 17))
      await sleep(3500)
      await p.addStyleTag({ content: '.city > *:not(:has(canvas)):not(canvas){opacity:0!important}' })
    },
    [1400, 960],
    [738, 560, 760],
  ],
  fit: [
    '',
    '.fit .title',
    async (p) => {
      await sleep(800)
      await p.evaluate(() => document.querySelector('.fit .go').click())
      await sleep(1500)
      await p.keyboard.press('Space')
      await sleep(60000)
    },
    [2000, 1000],
    [1000, 560, 800],
  ],
  wars: [
    '&go&auto=2&age=2&crowd=9',
    '.wars .hud',
    async () => {
      await sleep(7000)
    },
    [1300, 1000],
    [650, 500, 560],
  ],
  stock: [
    '&play',
    '.stock .hud',
    async (p) => {
      await sleep(1500)
      await p.evaluate(() => {
        const g = window.__stock
        g.max()
        g.warp(24, 40, 3)
      })
      await sleep(1500)
    },
    [1400, 900],
    [700, 510, 440],
  ],
  line: [
    '&go',
    '.line .hud',
    async (p) => {
      await sleep(4500)
      await p.evaluate(() => {
        window.__line.world.sim.cash = 90000
      })
      const arms = () => p.evaluate(() => window.__line.world.sim.arms.length)
      let n = 0
      for (let i = 0; i < 70 && n < 9; i++) {
        const [x, y] = [560 + ((i * 97) % 440), 250 + ((i * 61) % 300)]
        await p.keyboard.press(String((n % 6) + 1))
        await p.mouse.move(x, y, { steps: 2 })
        await sleep(90)
        await p.mouse.click(x, y)
        await sleep(60)
        n = await arms()
        await p.evaluate(() => {
          const w = window.__line.world
          w.hand = null
          w.picked = null
        })
      }
      console.log('weapons', n)
      await p.evaluate(() => {
        window.__line.world.sim.wave = 8
      })
      await p.keyboard.press('Space')
      await sleep(9000)
    },
    [1500, 860],
    [780, 470, 520],
  ],
}
for (const id of which) {
  const [query, ready, act, [width, height], [x, y, h]] = SCENES[id]
  const w = (h * 400) / 497
  const p = await (await b.newContext({ viewport: { width, height }, deviceScaleFactor: 1.5 })).newPage()
  p.on('pageerror', (e) => console.log(id, e.message.slice(0, 160)))
  await p.goto(`${base}/?mode=${id}${query}${process.env.MORE ?? ''}`)
  await p.waitForSelector(ready, { timeout: 120_000 })
  await act(p)
  await p.addStyleTag({ content: HIDE })
  await sleep(250)
  const png = join(raw, `${id}.png`)
  await p.screenshot({ path: png, clip: { x: x - w / 2, y: y - h / 2, width: w, height: h } })
  await p.context().close()
  execFileSync('cwebp', ['-quiet', '-q', '80', '-resize', '400', '0', png, '-o', `public/cards/${id}.webp`])
  console.log(id)
}
await b.close()
