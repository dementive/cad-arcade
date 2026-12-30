// Bots play Bar Stock on every part, without a browser. Needs the slices of stock-dump.mjs.
//   node scripts/stock-check.mjs [--part=cube] [--trips=140] [--seed=1] [--verbose] [--clean] [--folder=shots/stock-slices]
import { readdirSync, readFileSync } from 'node:fs'
import { modeCode } from './lib/node.mjs'

const slices = (folder, only) =>
  readdirSync(folder)
    .filter((f) => f.endsWith('.json') && (!only || f.toLowerCase().includes(only.toLowerCase())))
    .map((f) => {
      const list = JSON.parse(readFileSync(`${folder}/${f}`, 'utf8'))
      return {
        file: f.replace('.json', ''),
        slices: list.map((s) => {
          const bytes = Buffer.from(s.sdf, 'base64')
          return {
            ...s,
            sdf: Float32Array.from(new Int8Array(bytes.buffer, bytes.byteOffset, bytes.length), (v) => v / 60),
          }
        }),
      }
    })

const opt = Object.fromEntries(
  process.argv
    .slice(2)
    .map((a) => a.replace(/^--/, '').split('='))
    .map(([k, v]) => [k, v ?? true]),
)
const { load: get, close } = await modeCode('stock')
const { World, FIND, PAD } = await get('world.ts')
const { Sim } = await get('sim.ts')
const { Bot } = await get('bot.ts')
const { W, H, R, UPGRADES } = await get('rules.ts')
const dt = 1 / 120
const pad = (v, n) => String(v).padStart(n)
const list = slices(opt.folder ?? 'shots/stock-slices', opt.part).filter((s) => opt.tips || !s.file.includes('~'))
const total = []
if (opt.clean) {
  // Can every one of the five be laid bare? With the best machine and no money troubles, but without charges.
  let bad = 0
  for (const { file, slices: cuts } of list) {
    const world = new World(cuts)
    const row = world.copies.map((_, c) => {
      const sim = new Sim(world)
      for (const u of UPGRADES) {
        sim.levels[u.key] = 5
      }
      let bot = new Bot(sim, 1, { clean: c })
      let winch = 0
      let [most, since] = [0, 0]
      while (sim.stats.time < 3000 && !sim.clean.includes(c)) {
        if (world.copies[c].done > most) {
          most = world.copies[c].done
          since = sim.stats.time
        }
        if (bot.done || sim.stats.time - since > 80) {
          since = sim.stats.time
          // Lost: up with the winch, and down again some other way.
          if (++winch > 20) {
            break
          }
          Object.assign(sim, { x: PAD + 0.5, y: -R, vx: 0, vy: 0, dig: null })
          bot = new Bot(sim, 1 + winch, { clean: c, avoid: bot.avoid })
        }
        sim.fuel = sim.tank
        sim.hull = sim.armour
        sim.hold = []
        sim.step(dt, bot.act(dt))
        sim.events.length = 0
      }
      while (sim.peel.length) {
        sim.step(dt, { x: 0, up: 0, down: false })
      }
      if (world.share(c) < 1) {
        bad++
      }
      return `${(world.share(c) * 100).toFixed(0).padStart(4)}% in ${(sim.stats.time / 60).toFixed(1).padStart(4)} min, winch ${winch}`
    })
    console.log(file.padEnd(34), row.join('   '))
  }
  console.log(bad ? `\n✗ ${bad} cannot be cleaned` : '\n✓ all of them can be cleaned')
  await close()
  process.exit(bad ? 1 : 0)
}
console.log(
  `${'part'.padEnd(34)}  reach  sealed  caves  1st buy  trips  hours  tows  longest gap  trip s  home fuel left %  all bought  Gary home`,
)
for (const { file, slices: cuts } of list) {
  const t0 = performance.now()
  const world = new World(cuts)
  const reach = world.reach()
  const bottom = !!reach[Math.floor(world.gary.x) + (H - 3) * W]
  // Every place has to have a way in, and every loose thing has to be reachable.
  const sealed =
    world.places.filter((p) => world.sealed(p, reach)).length +
    world.loot.reduce((n, l, t) => n + (l && !reach[t] ? 1 : 0), 0) +
    world.ore.reduce((n, l, t) => n + (l >= FIND && !reach[t] ? 1 : 0), 0)
  const sim = new Sim(world)
  const bot = new Bot(sim, Number(opt.seed ?? 1), { careless: Number(opt.careless ?? 0) })
  const trips = []
  const left = []
  let warnedAt = null
  let done = null
  const maxTrips = Number(opt.trips ?? 170)
  let quiet = 0
  while (sim.stats.trips < maxTrips && sim.stats.time < 9 * 3600 && !done) {
    sim.step(dt, bot.act(dt))
    for (const e of sim.events) {
      if (e.type === 'warn') {
        warnedAt = sim.fuel
      }
      if (e.type === 'undock') {
        warnedAt = null
      }
      if (e.type === 'dock' || e.type === 'towed') {
        const buys = bot.log.buys.length
        trips.push({
          time: sim.trip.time,
          deep: sim.trip.deepest,
          cash: e.cash ?? 0,
          towed: e.type === 'towed' ? e.why : '',
          buys,
          warned: warnedAt !== null,
          sold: e.sold,
        })
        quiet = 0
      }
      if (e.type === 'gary' && e.what === 'home') {
        done = { trips: sim.stats.trips, time: sim.stats.time, fuel: bot.fuelAtGary }
      }
      if (e.type === 'gary' && e.what === 'aboard') {
        bot.fuelAtGary = sim.fuel
      }
      if (opt.events && !['tile', 'land', 'through', 'bite'].includes(e.type)) {
        console.log(sim.stats.time.toFixed(1), JSON.stringify(e))
      }
    }
    if (warnedAt !== null && sim.onPad() && !sim.docked) {
      left.push(sim.fuel / sim.tank)
    }
    sim.events.length = 0
    quiet += dt
    if (quiet > 900) {
      console.log(
        '   a trip of a quarter of an hour, giving up at',
        sim.x.toFixed(1),
        sim.y.toFixed(1),
        JSON.stringify(sim.dig),
        'fuel',
        sim.fuel.toFixed(1),
      )
      break
    }
  }
  const { buys } = bot.log
  let gap = buys[0]?.trip ?? 99
  for (let i = 1; i < buys.length; i++) {
    gap = Math.max(gap, buys[i].trip - buys[i - 1].trip)
  }
  const times = trips.map((t) => t.time).sort((a, b) => a - b)
  const maxed = Object.values(sim.levels).reduce((a, b) => a + b, 0)
  const row = {
    file,
    bottom,
    sealed,
    first: buys[0]?.trip,
    trips: sim.stats.trips,
    hours: sim.stats.time / 3600,
    tows: trips.filter((t) => t.towed).length,
    gap,
    mid: times[times.length >> 1],
    left,
    maxed,
    done,
  }
  total.push(row)
  const l = left.map((v) => v * 100).sort((a, b) => a - b)
  console.log(
    `${file.padEnd(34)}  ${bottom ? 'yes  ' : 'NO   '}  ${pad(sealed, 6)}  ${pad(world.places.length - 1, 5)}  ${pad(row.first ?? '-', 7)}  ${pad(row.trips, 5)}  ${pad(row.hours.toFixed(1), 5)}  ${pad(row.tows, 4)}  ${pad(gap, 11)}  ${pad(row.mid?.toFixed(0), 6)}  ${l.length ? `${pad(l[0].toFixed(0), 3)} ${pad(l[l.length >> 1].toFixed(0), 3)} ${pad(l[l.length - 1].toFixed(0), 3)} (${l.length})`.padEnd(16) : '-'.padEnd(16)}  ${pad(`${maxed}/30`, 10)}  ${done ? `trip ${done.trips}, had ${done.fuel?.toFixed(0)}, left ${sim.fuel.toFixed(0)}` : `NO (${sim.gary}, ${sim.stats.deepest.toFixed(0)} deep)`}  [${((performance.now() - t0) / 1000).toFixed(1)} s, stuck ${bot.log.stuck}]`,
  )
  if (opt.verbose) {
    trips.forEach((t, i) => {
      const bought = buys.filter((b) => b.trip === i + 1).map((b) => `${b.key} ${b.level}`)
      console.log(
        `  ${pad(i + 1, 3)}  ${pad(t.time.toFixed(0), 4)} s  ${pad(t.deep.toFixed(0), 4)} deep  $${pad(t.cash, 6)}  ${t.towed ? `TOWED ${t.towed}` : t.warned ? 'warned' : ''}  ${bought.join(', ')}`,
      )
    })
  }
}
const bad = total.filter((r) => !r.bottom || r.sealed || !(r.first <= 2) || !r.done)
console.log(
  bad.length
    ? `\n✗ ${bad.length} of ${total.length} not right: ${bad.map((b) => b.file).join(', ')}`
    : `\n✓ all ${total.length}`,
)
await close()
