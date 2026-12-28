// Films Tiny City for the README: docs/readme/city*.webp. PORT=5330 node scripts/readme-city.mjs [name,…]
process.env.OUT ??= 'docs/readme'
const { studio } = await import('./film.mjs')
const which = process.argv[2]?.split(',')
const ease = (k) => k * k * (3 - 2 * k)
const mix = (a, b, k) => a + (b - a) * k
/** Opens the city without its panels, at an hour, with a weather. */
const city = async (s, part, hour, sky = 'fair') => {
  const p = await s.open('mode=city', part)
  await p.waitForFunction(() => window.__city, null, { timeout: 180000 })
  await p.wait(4)
  await p.keyboard.press('u')
  await p.evaluate(
    ([h, w]) => {
      const c = window.__city
      c.world.pickWeather(w)
      c.world.air.skip?.()
      c.go('part', h)
      c.run(h)
    },
    [hour, sky],
  )
  await p.wait(3)
  return p
}
/** Something that happens, from where the game looks at it. */
const event = (id, hour, after, film, sky) => async (s, name) => {
  const p = await city(s, undefined, hour, sky)
  await p.evaluate((id) => window.__city.event(id), id)
  await p.waitForFunction(() => window.__city.world.shows.seen, null, { timeout: 60000 })
  await p.wait(after)
  await p.film(name, { seconds: 5, out: 560, q: 58, ...film })
}
const SCENES = {
  // From the whole part down into one of its streets, while it gets dark.
  city: async (s, name) => {
    const p = await city(s, undefined, 17)
    const eye = [
      [88, 205, 225],
      [80, 122, 158],
      [69, 58, 92],
      [66.5, 24, 42],
      [65.8, 6, 17],
      [65.6, -4, 11.2],
      [65.6, -10, 10.5],
      [65.6, -15, 10.3],
    ]
    const at = [
      [97, -1, 11],
      [90, -1, 11],
      [74, -6, 11],
      [67, -12, 10],
      [66, -17, 9.9],
      [66, -22, 10.2],
      [66, -28, 10.4],
      [66, -33, 10.4],
    ]
    const on = (all, k) => {
      const x = Math.min(0.99999, k) * (all.length - 1),
        i = Math.floor(x),
        u = x - i
      const [a, b, c, d] = [all[Math.max(0, i - 1)], all[i], all[i + 1], all[Math.min(all.length - 1, i + 2)]]
      return b.map(
        (_, n) =>
          0.5 *
          (2 * b[n] +
            (c[n] - a[n]) * u +
            (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * u * u +
            (3 * b[n] - a[n] - 3 * c[n] + d[n]) * u ** 3),
      )
    }
    await p.film(name, {
      seconds: 9,
      out: 960,
      q: 60,
      each: async (_, k) => {
        await p.evaluate(
          (h) => {
            window.__city.world.hour = h
          },
          mix(17.2, 19.7, ease(Math.min(1, k * 1.2))),
        )
        const m = 1 - (1 - Math.min(1, Math.max(0, k * 1.04 - 0.04))) ** 1.5
        await p.evaluate(([e, t]) => window.__city.look(...e, ...t), [on(eye, m), on(at, m)])
      },
    })
  },
  // The front page. Only the simple parts are in the list.
  arcade: async (s) => {
    const p = await s.open('')
    await p.route('**/parts', async (r) => {
      const q = await (await r.fetch()).json()
      await r.fulfill({ json: { ...q, files: q.files.filter((f) => f.startsWith('easy/')) } })
    })
    await p.reload()
    await p.wait(6)
    await p.still('arcade', { out: 1600, q: 84 })
  },
  // The same city on simple parts.
  parts: async (s) => {
    for (const [part, name, hour] of [
      ['easy/Lego.step', 'lego', 10],
      ['Simple Cube', 'cube', 17.6],
      ['Toolpath Icon', 'icon', 12],
    ]) {
      const p = await city(s, part, hour)
      await p.evaluate(() => {
        const { center: c, size } = window.__city.world.part
        const d = Math.max(size.length(), 60) * 1.45,
          z = c.z - Math.max(0, size.z - 30) * 0.12
        window.__city.look(c.x - d * 0.42, c.y - d * 0.66, z + d * 0.62, c.x, c.y, z)
      })
      await p.wait(4)
      await p.still(`city-${name}`, { out: 1000, q: 86 })
      await p.context().close()
    }
  },
  parade: event('parade', 11, 62),
  jellies: event('jellies', 22, 34),
  concert: event('concert', 21.5, 60),
  whale: event('whale', 8.2, 36),
  market: event('nightmarket', 20.6, 25),
  drones: event('drones', 21.6, 34),
}
const s = await studio()
for (const [name, go] of Object.entries(SCENES))
  if (!which || which.includes(name)) await go(s, ['city', 'arcade'].includes(name) ? name : `city-${name}`)
await s.close()
