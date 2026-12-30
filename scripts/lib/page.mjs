// What the scripts share: the server, the part list, a browser, and a page with the city on it.
// Firefox gets a home of its own (never anybody's profile).
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, firefox } from 'playwright'
export const base = `http://127.0.0.1:${process.env.PORT ?? 5330}`
export const parts = async () => (await fetch(`${base}/parts`).then((r) => r.json())).files
/** The parts that come with the arcade; every other part is a file in the parts folder. */
export const BUILT_IN = ['lego', 'simple-cube']
export const partOf = async (which) =>
  BUILT_IN.includes(which.toLowerCase())
    ? which.toLowerCase()
    : ((await parts()).find((f) => f.toLowerCase().includes(which.toLowerCase())) ??
      Promise.reject(new Error(`no part like ${which}`)))
/** Chromium with the flags every script wants; `more` adds to them. */
export const chrome = (more = []) =>
  chromium.launch({
    channel: 'chromium',
    args: ['--use-angle=metal', '--mute-audio', '--autoplay-policy=no-user-gesture-required', ...more],
  })
export const browser = async (which = process.env.BROWSER ?? 'firefox') => {
  if (which !== 'firefox') {
    return chrome(['--js-flags=--expose-gc'])
  }
  const home = mkdtempSync(join(tmpdir(), 'arcade-ff-'))
  mkdirSync(join(home, 'Library/Application Support'), { recursive: true })
  mkdirSync(join(home, 'Library/Caches'), { recursive: true })
  return firefox.launch({
    env: { ...process.env, HOME: home, CFFIXED_USER_HOME: home },
    firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 0 },
  })
}
/** A page with the city on it. Errors are counted and said once each. */
export const open = async (b, part, { play = '', width = 1440, height = 900, scale = 1, more = '' } = {}) => {
  const page = await (await b.newContext({ viewport: { width, height }, deviceScaleFactor: scale })).newPage()
  const seen = new Map()
  const note = (t) => {
    t = t.slice(0, 220)
    if (!seen.has(t)) {
      console.log('  ERROR', t)
    }
    seen.set(t, (seen.get(t) ?? 0) + 1)
  }
  page.on('pageerror', (e) => note(e.message + ' ' + (e.stack ?? '').split('\n').slice(0, 2).join(' ')))
  page.on('console', (m) => (m.type() === 'error' || /No city/.test(m.text())) && note(m.text()))
  page.errors = seen
  await page.goto(
    `${base}/?mode=city${play ? `&play=${play}` : ''}${part ? `&part=${encodeURIComponent(part)}` : ''}${more}`,
  )
  await page.waitForFunction((game) => window.__city && (!game || window.__game), !!play, { timeout: 180_000 })
  return page
}
