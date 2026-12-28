// Opens every file in the parts folder and prints how it loads. PORT=5330 node scripts/parts.mjs
import { base, chrome } from './lib/page.mjs'
const browser = await chrome()
const page = await browser.newPage()
await page.goto(base)
await page.waitForSelector('.menu')
const { files } = await page.evaluate(() => fetch('/parts').then((r) => r.json()))
for (const file of files) {
  const result = await page.evaluate(async (file) => {
    const { openLocal } = await import('/src/core/library.ts')
    const { voxelize } = await import('/src/core/voxels.ts')
    const t = performance.now()
    try {
      const part = await Promise.race([
        openLocal(file),
        new Promise((_, no) => setTimeout(() => no(new Error('timed out after 90 s')), 90_000)),
      ])
      const v = voxelize(part, 1.5)
      const fill = (v.solid.reduce((a, b) => a + b, 0) * 1.5 ** 3) / (part.size.x * part.size.y * part.size.z)
      return `${(performance.now() - t).toFixed(0)} ms, ${part.model.mesh.triangleCount} tris, ${part.model.regions.length} faces, ${part.size
        .toArray()
        .map((x) => (x / part.scale).toFixed(1))
        .join(' x ')} mm, up ${part.id.split('@').pop()}, ${(fill * 100).toFixed(0)}% solid`
    } catch (e) {
      return `FAILED ${e.message}`
    }
  }, file)
  console.log(`${file}: ${result}`)
}
await browser.close()
