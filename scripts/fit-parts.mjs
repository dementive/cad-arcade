// Saves the shape of every part, so scripts/fit-check.mjs can make maps and play rounds without a browser.
//   PORT=5330 node scripts/fit-parts.mjs <folder> [part,part]
import { mkdirSync, writeFileSync } from 'node:fs'
import { BUILT_IN, base, chrome } from './lib/page.mjs'
const [dir, which] = process.argv.slice(2)
if (!dir) {
  throw new Error('Say which folder to save to.')
}
mkdirSync(dir, { recursive: true })
const browser = await chrome()
const page = await browser.newPage()
await page.goto(base)
await page.waitForSelector('.menu')
const { files } = await page.evaluate(() => fetch('/parts').then((r) => r.json()))
for (const file of [...BUILT_IN, ...files]) {
  const name = file
    .split('/')
    .pop()
    .replace(/\.[^.]+$/, '')
    .replace(/[^\w.-]+/g, '_')
  if (which && !which.split(',').some((w) => name.toLowerCase().includes(w.toLowerCase()))) {
    continue
  }
  const t = Date.now()
  const got = await page
    .evaluate(async (file) => {
      const { openLocal } = await import('/src/core/library.ts')
      const part = await openLocal(file)
      const pos = new Uint8Array(new Float32Array(part.geometry.getAttribute('position').array).buffer)
      const nor = new Uint8Array(new Float32Array(part.geometry.getAttribute('normal').array).buffer)
      const pack = (u) => {
        let s = ''
        for (let i = 0; i < u.length; i += 32768) {
          s += String.fromCharCode(...u.subarray(i, i + 32768))
        }
        return btoa(s)
      }
      const v = (p) => p && [p.x, p.y, p.z]
      const shop = part.shop && {
        features: part.shop.features.map((f) => ({
          ...f,
          dir: v(f.dir),
          axis: v(f.axis),
          pinches: f.pinches.map((q) => ({ at: v(q.at), d: q.d })),
        })),
        of: part.shop.of.map((f) => (f ? part.shop.features.indexOf(f) : -1)),
        main: part.shop.main.map((f) => part.shop.features.indexOf(f)),
      }
      return {
        id: part.id,
        name: part.name,
        scale: part.scale,
        regions: part.model.regions.map((r) => ({
          idx: r.idx,
          shapeKind: r.shapeKind,
          area: r.area,
          triangles: r.triangles,
        })),
        shop,
        pos: pack(pos),
        nor: pack(nor),
      }
    }, file)
    .catch((e) => (console.log(`${name}: ${e.message.split('\n')[0]}`), null))
  if (!got) {
    continue
  }
  const { pos, nor, ...rest } = got
  writeFileSync(`${dir}/${name}.pos`, Buffer.from(pos, 'base64'))
  writeFileSync(`${dir}/${name}.nor`, Buffer.from(nor, 'base64'))
  writeFileSync(`${dir}/${name}.json`, JSON.stringify({ file, ...rest }))
  console.log(
    `${name}: ${Buffer.from(pos, 'base64').length / 36} triangles, ${rest.regions.length} faces, ${Date.now() - t} ms`,
  )
}
await browser.close()
