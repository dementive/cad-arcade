// The street maps of real parts as JSON, for `life-check.mjs`, which runs without a browser.
//   PORT=5330 node scripts/map-dump.mjs <folder> <part,part|all>
import { mkdirSync, writeFileSync } from 'node:fs'
import { BUILT_IN, base, chrome, partOf } from './lib/page.mjs'
const [out = 'shots/maps', which = 'lego'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chrome()
const { files } = await fetch(`${base}/parts`).then((r) => r.json())
const parts = which === 'all' ? [...BUILT_IN, ...files] : await Promise.all(which.split(',').map(partOf))
for (const p of parts) {
  const name = p
    .replace(/.*\//, '')
    .replace(/\.ste?p$/i, '')
    .replace(/\W+/g, '-')
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } })
  await page.goto(`${base}/?mode=city${p ? `&part=${encodeURIComponent(p)}` : ''}`)
  const ok = await page.waitForFunction(() => window.__city, null, { timeout: 90_000 }).catch(() => null)
  if (!ok) {
    console.log(name, 'did not build')
    await page.close()
    continue
  }
  const maps = await page.evaluate(() => {
    const { top } = window.__city.world
    const h = top.high
    const maps = window.__city.maps ?? [top.map]
    const high = {
      nodes: h.nodes.map((n) => ({
        x: n.x,
        y: n.y,
        z: n.z,
        degree: n.degree,
        out: n.out.map((l) => ({ id: l.id })),
        arms: n.arms.map((l) => ({ id: l.id })),
      })),
      lanes: h.lanes.map((l) => ({
        id: l.id,
        edge: l.edge.id,
        bridge: !!l.edge.bridge,
        from: l.from,
        to: l.to,
        path: l.path,
        zs: l.zs,
      })),
    }
    return JSON.stringify([{ ...maps[0], high }, ...maps.slice(1)])
  })
  writeFileSync(`${out}/${name}.json`, maps)
  console.log(name, (maps.length / 1e6).toFixed(1), 'MB')
  await page.close()
}
await browser.close()
