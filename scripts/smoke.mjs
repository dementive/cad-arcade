// Opens the finished build (dist/) the way the public site serves it and starts and leaves every game. Fails on a crash, a missing file,
// a shader that does not compile, or a game that never gets going. Runs before every deploy.
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { chromium } from 'playwright'

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
}
const BASE = '/cad-arcade/'
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  const file = path.startsWith(BASE) && join('dist', normalize(path.slice(BASE.length)) || 'index.html')
  const real = file && existsSync(file) && statSync(file).isDirectory() ? join(file, 'index.html') : file
  if (!real || !existsSync(real)) {
    return void res.writeHead(404).end()
  }
  res.writeHead(200, { 'content-type': TYPES[extname(real)] ?? 'application/octet-stream' })
  createReadStream(real).pipe(res)
}).listen(0, '127.0.0.1')
await new Promise((r) => server.once('listening', r))
const url = `http://127.0.0.1:${server.address().port}${BASE}`

const PAGES = {
  'start page': '',
  kart: 'mode=kart',
  skate: 'mode=skate',
  fit: 'mode=fit&go',
  wars: 'mode=wars&go',
  stock: 'mode=stock&play',
  line: 'mode=line&go',
  city: 'mode=city',
  build: 'mode=city&play=build',
  fly: 'mode=city&play=fly',
  drive: 'mode=city&play=drive',
}
if (!existsSync('dist/index.html')) {
  console.log('Nothing in dist/: build first.')
  process.exit(1)
}
const only = process.argv[2]?.split(',')
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
})
const pictures = (page) =>
  page.evaluate(async () => {
    for (let i = 0; i < 5; i++) {
      await new Promise(requestAnimationFrame)
    }
  })
let bad = 0
for (const [name, query] of Object.entries(PAGES)) {
  if (only && !only.includes(name)) {
    continue
  }
  const from = Date.now()
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } })
  const wrong = new Set()
  page.on('pageerror', (e) => wrong.add(e.message))
  page.on('console', (m) => m.type() === 'error' && wrong.add(m.text()))
  page.on('response', (r) => r.status() >= 400 && r.url().startsWith(url) && wrong.add(`${r.status()} ${r.url()}`))
  try {
    await page.goto(`${url}?part=lego&${query}`)
    await page.waitForSelector('canvas', { timeout: 300_000 })
    await page.waitForFunction(() => !document.querySelector('.getting'), null, { timeout: 900_000 })
    // A few pictures more: what breaks in the first moments of play breaks here.
    await pictures(page)
    // Going from one thing to another frees what the last one drew, which can break too.
    if (name === 'city') {
      await page.evaluate(() => document.querySelector('.modes [aria-label="Build"]').click())
      await page.waitForFunction(
        () => document.querySelector('.modes [aria-label="Build"]')?.ariaPressed === 'true',
        null,
        { timeout: 300_000 },
      )
      await pictures(page)
    }
    if (query) {
      await page.evaluate(() => document.querySelector('.back').click())
      await page.waitForSelector('.menu', { timeout: 60_000 })
      await pictures(page)
    }
  } catch (e) {
    wrong.add(e.message)
  }
  console.log(wrong.size ? 'BROKEN' : 'ok', name, `${Math.round((Date.now() - from) / 1000)} s`)
  for (const w of wrong) {
    console.log('   ', w.slice(0, 400))
  }
  bad += wrong.size
  await page.close()
}
await browser.close()
server.close()
process.exit(bad ? 1 : 0)
