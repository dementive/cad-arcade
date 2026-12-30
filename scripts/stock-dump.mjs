// The cut through every part as a small file, for stock-check.mjs, which runs without a browser.
//   PORT=5330 node scripts/stock-dump.mjs shots/stock-slices [part name or all] [turns: 0, or 0,x,y to tip it over too]
import { mkdirSync, writeFileSync } from 'node:fs'
import { BUILT_IN, base, chrome } from './lib/page.mjs'
const [out = 'shots/stock-slices', which = 'all', tips = '0'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chrome()
const page = await browser.newPage()
await page.goto(base)
await page.waitForSelector('.menu', { timeout: 60_000 })
const { files } = await page.evaluate(() => fetch('/parts').then((r) => r.json()))
for (const file of [...BUILT_IN, ...files].filter(
  (f) => which === 'all' || f.toLowerCase().includes(which.toLowerCase()),
)) {
  const results = await page
    .evaluate(
      async ({ file, tips }) => {
        const { openLocal, turnPart, canTurn } = await import('/src/core/library.ts')
        const { cutsOf } = await import('/src/modes/stock/slice.ts')
        const all = []
        let part = await openLocal(file || null)
        for (const tip of tips.split(',')) {
          if (tip !== '0') {
            if (!canTurn(part)) {
              continue
            }
            part = turnPart(part, tip)
          }
          const t = performance.now()
          const cuts = cutsOf(part)
          const ms = Math.round(performance.now() - t)
          const slices = cuts.map((s) => {
            const q = new Int8Array(s.sdf.length)
            for (let i = 0; i < q.length; i++) {
              q[i] = Math.max(-127, Math.min(127, Math.round(s.sdf[i] * 60)))
            }
            let text = ''
            for (let i = 0; i < q.length; i += 8192) {
              text += String.fromCharCode(...new Uint8Array(q.buffer, i, Math.min(8192, q.length - i)))
            }
            return { ...s, sdf: btoa(text) }
          })
          all.push({ tip, ms, slices })
        }
        return all
      },
      { file, tips },
    )
    .catch((e) => (console.log(file, 'FAILED', e.message), []))
  for (const { tip, ms, slices } of results) {
    const name =
      file
        .replace(/.*\//, '')
        .replace(/\.[^.]+$/, '')
        .replace(/\W+/g, '-') + (tip === '0' ? '' : `~${tip}`)
    writeFileSync(`${out}/${name}.json`, JSON.stringify(slices))
    console.log(
      `${name.padEnd(44)} ${String(ms).padStart(5)} ms  ${slices.map((s) => `${s.axis} ${s.w}x${s.h} ${s.labels.length}`.padEnd(14)).join(' ')}`,
    )
  }
}
await browser.close()
