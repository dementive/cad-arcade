// Films Tiny City for the README: docs/readme/city*.webp. PORT=5330 node scripts/readme-city.mjs [name,…]
process.env.OUT ??= 'docs/readme'
const { studio } = await import('./film.mjs')
const which = process.argv[2]?.split(',')
const ease = (k) => k * k * (3 - 2 * k)
const mix = (a, b, k) => a + (b - a) * k
/** Opens the city without its panels, at an hour, with a weather. */
const city = async (s, part, hour, sky = 'fair') => {
  const p = await s.open(`mode=city${part ? `&part=${part}` : ''}`)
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
  await p.film(name, { seconds: 5, out: 960, ...film })
}
const SCENES = {
  // From over the whole brick down between its studs, while it gets dark.
  city: async (s, name) => {
    const p = await city(s, undefined, 17)
    // Eye and target in lengths of the part, from its middle.
    const [from, to] = [
      [-0.5, -0.85, 0.62, 0.0, 0.03, 0.06],
      [-0.27, -0.27, 0.27, 0.05, 0.1, 0.02],
    ]
    await p.film(name, {
      seconds: 9,
      each: async (_, k) => {
        await p.evaluate(
          ([h, a]) => {
            const c = window.__city
            c.world.hour = h
            const { center: o, size } = c.world.part
            const d = size.length()
            c.look(o.x + a[0] * d, o.y + a[1] * d, o.z + a[2] * d, o.x + a[3] * d, o.y + a[4] * d, o.z + a[5] * d)
          },
          [mix(16.8, 19.6, ease(k)), from.map((v, i) => mix(v, to[i], ease(k)))],
        )
      },
    })
  },
  // The other built-in part, from outside.
  cube: async (s, name) => {
    const p = await city(s, 'simple-cube', 11)
    await p.evaluate(() => {
      const { center: o, size } = window.__city.world.part
      const d = size.length()
      window.__city.look(o.x - 0.62 * d, o.y - 0.8 * d, o.z + 0.72 * d, o.x, o.y, o.z + 0.22 * d)
    })
    await p.wait(4)
    await p.still(name, { out: 1440 })
  },
  jellies: event('jellies', 22, 34),
  concert: event('concert', 21.5, 60),
  whale: event('whale', 8.2, 36),
}
const s = await studio({ width: 1280, height: 720, scale: 1.5 })
for (const [name, go] of Object.entries(SCENES)) {
  if (!which || which.includes(name)) {
    await go(s, name === 'city' ? name : `city-${name}`)
  }
}
await s.close()
