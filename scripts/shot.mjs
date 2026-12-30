// Plays a mode in real Chromium and saves screenshots.
//   PORT=5330 pnpm shot "skate&auto=1&part=lego"
//   PORT=5330 pnpm shot kart "wait:1500 shot down:KeyW wait:2000 shot down:KeyA wait:500 up:KeyA shot"
// Steps: wait:ms, down:Code, up:Code, press:Code, click:x,y, drag:x1,y1,x2,y2, wheel:dy, eval:js (no spaces), shot
// Images go to shots/<mode>-<n>.png. Prints page errors, window.__arcade at each shot, and the frame rate.
import { mkdirSync } from 'node:fs'
import { base, chrome } from './lib/page.mjs'

const [mode = '', script = 'wait:2000 shot'] = process.argv.slice(2)
mkdirSync('shots', { recursive: true })
const browser = await chrome(['--enable-unsafe-webgpu'])
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message))
page.on(
  'console',
  (m) => ['error', 'warning'].includes(m.type()) && console.log(m.type().toUpperCase(), m.text().slice(0, 400)),
)
await page.goto(`${base}/${mode ? `?mode=${mode}` : ''}`)
await page.waitForSelector(mode ? 'canvas' : '.menu', { timeout: 60_000 })
let n = 0
for (const step of script.split(/\s+/)) {
  const at = step.indexOf(':')
  const [name, arg] = at < 0 ? [step, ''] : [step.slice(0, at), step.slice(at + 1)]
  const nums = arg.split(',').map(Number)
  if (name === 'wait') {
    await page.waitForTimeout(nums[0])
  } else if (name === 'down') {
    await page.keyboard.down(arg)
  } else if (name === 'up') {
    await page.keyboard.up(arg)
  } else if (name === 'press') {
    await page.keyboard.press(arg)
  } else if (name === 'click') {
    await page.mouse.click(nums[0], nums[1])
  } else if (name === 'wheel') {
    await page.mouse.wheel(0, nums[0])
  } else if (name === 'eval') {
    console.log('eval', JSON.stringify(await page.evaluate(arg)))
  } else if (name === 'drag') {
    await page.mouse.move(nums[0], nums[1])
    await page.mouse.down()
    await page.mouse.move(nums[2], nums[3], { steps: 20 })
    await page.mouse.up()
  } else if (name === 'shot') {
    const path = `shots/${(mode || 'menu').replace(/[^\w.-]+/g, '_')}-${++n}.png`
    await page.screenshot({ path })
    console.log(path, JSON.stringify(await page.evaluate(() => window.__arcade ?? null)))
  } else {
    throw new Error(`Unknown step ${step}`)
  }
}
console.log(
  'fps',
  await page.evaluate(
    () =>
      new Promise((done) => {
        let frames = 0
        const start = performance.now()
        const tick = () => (++frames, performance.now() - start < 1000 ? requestAnimationFrame(tick) : done(frames))
        requestAnimationFrame(tick)
      }),
  ),
)
await browser.close()
