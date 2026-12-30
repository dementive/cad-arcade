// Is there a fair, deliberate battle on every part, also when it is tipped over? And does every battle end?
//   PORT=5330 node scripts/wars-check.mjs [battles per part] [battles for the left-right check]
// First a browser lays the road on every part three ways round and measures it, then bots play whole battles on lanes
// of those lengths without a picture. Fails when something is outside what is written below.
import { BUILT_IN, base, chrome } from './lib/page.mjs'
import { modeCode } from './lib/node.mjs'

const [N = 2, EVEN = 160] = process.argv.slice(2).map(Number)
const bad = []
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
const med = (l) => [...l].sort((a, b) => a - b)[l.length >> 1]

const browser = await chrome()
const page = await browser.newPage()
await page.goto(`${base}/`)
await page.waitForSelector('.menu')
const files = [...BUILT_IN, ...(await page.evaluate(() => fetch('/parts').then((r) => r.json()))).files]
const roads = []
for (const file of files) {
  for (const tip of ['', 'x', 'y']) {
    const r = await page.evaluate(
      async ([file, tip]) => {
        const { openLocal, turnPart } = await import('/src/core/library.ts')
        const { layRoad, heightAt } = await import('/src/modes/wars/route.ts')
        let part = await openLocal(file)
        if (tip) {
          part = turnPart(part, tip)
        }
        const a = layRoad(part)
        let [poke, steep, bend, over, narrow] = [0, 0, 0, 0, 99]
        a.C.forEach((p, i) => {
          narrow = Math.min(narrow, a.half[i])
          const under = heightAt(a.heights, a.heights.top, p.x, p.y)
          if (p.z - Math.max(under, a.bench) > 6) {
            over++
          }
          // Metal standing up through the floor would be a wall to walk through.
          for (let t = -a.half[i]; t <= a.half[i]; t += 0.7) {
            poke = Math.max(poke, heightAt(a.heights, a.heights.top, p.x + a.N[i].x * t, p.y + a.N[i].y * t) - p.z)
          }
          if (!i) {
            return
          }
          const q = a.C[i - 1]
          steep = Math.max(steep, Math.abs(p.z - q.z) / Math.hypot(p.x - q.x, p.y - q.y))
          const j = Math.max(0, i - Math.round(10 / a.ds))
          bend = Math.max(bend, Math.acos(Math.min(1, a.T[i].dot(a.T[j]))) / 10)
        })
        return { L: a.L, ms: a.ms, poke, steep, bend, over: over / a.n, narrow }
      },
      [file, tip],
    )
    const name = `${file}${tip && ` tipped ${tip}`}`
    roads.push({ name, ...r })
    if (!(r.L >= 140 && r.L <= 215)) {
      bad.push(`${name}: lane of ${r.L}`)
    }
    if (!(r.poke < 0.05)) {
      bad.push(`${name}: metal ${r.poke} through the floor`)
    }
    if (!(r.steep < 0.42)) {
      bad.push(`${name}: slope ${r.steep}`)
    }
    if (!(r.narrow > 13)) {
      bad.push(`${name}: ${r.narrow} wide`)
    }
    // The inside of a bend must stay in front of the middle of it.
    if (!(r.bend * 14.5 < 0.95)) {
      bad.push(`${name}: bend of ${(1 / r.bend).toFixed(0)} mm`)
    }
  }
}
await browser.close()
const span = (k, f = 2) =>
  `${Math.min(...roads.map((r) => r[k])).toFixed(f)} to ${Math.max(...roads.map((r) => r[k])).toFixed(f)}, median ${med(roads.map((r) => r[k])).toFixed(f)}`
console.log(
  `${roads.length} roads. Length ${span('L', 0)}. Steepest ${span('steep')}. Sharpest bend per mm ${span('bend', 3)}. On legs ${span('over')}. Metal through floor ${span('poke')}. Laid in ${span('ms', 0)} ms`,
)

const { load, close } = await modeCode('wars')
const { Sim, STEP } = await load('sim.ts')
const { Brain, TESTERS, RIVALS, kitOf } = await load('rivals.ts')
const { NONE, KINDS } = await load('roster.ts')
const work = {}
const fight = (L, mine, theirs, ups, seed) => {
  const sim = new Sim({ L, half: () => 13.3 }, ups, seed)
  const brains = [mine(sim), theirs(sim)]
  let quiet = 0
  let longest = 0
  while (sim.over === null && sim.time < 1200) {
    for (const b of brains) {
      b.step(STEP)
    }
    sim.step(STEP)
    quiet = sim.events.some((e) => e.is === 'hurt' || e.is === 'wall') ? 0 : quiet + STEP
    if (sim.time > 20) {
      longest = Math.max(longest, quiet)
    }
    sim.events.length = 0
    for (const u of sim.units) {
      if (!Number.isFinite(u.s + u.t + u.h) || u.s < -8 || u.s > L + 8 || Math.abs(u.t) > 13.4) {
        bad.push(`somebody at ${u.s}, ${u.t}`)
        return { sim, longest }
      }
    }
  }
  if (sim.over === null) {
    bad.push(`no end on a lane of ${L}, seed ${seed}`)
  }
  for (const x of sim.sides) {
    for (const [k, v] of Object.entries(x.work)) {
      work[k] = (work[k] ?? 0) + v
    }
  }
  return { sim, longest }
}
const names = ['sensible', 'spender', 'masher', 'saver']
const all = []
let k = 0
for (const r of roads) {
  for (let i = 0; i < N; i++) {
    const [a, b] = [names[k % 4], names[(k * 3 + 1) % 4]]
    const f = fight(
      r.L,
      (s) => new Brain(s, 0, TESTERS[a]),
      (s) => new Brain(s, 1, TESTERS[b]),
      [NONE, NONE],
      ++k,
    )
    all.push(f)
  }
}
const times = all.map((f) => f.sim.time)
console.log(
  `${all.length} battles on them. Median ${clock(med(times))}, shortest ${clock(Math.min(...times))}, longest ${clock(Math.max(...times))}. Longest silence ${Math.max(...all.map((f) => f.longest)).toFixed(0)} s, median ${med(all.map((f) => f.longest)).toFixed(0)} s`,
)
const left = Array.from(
  { length: EVEN },
  (_, i) =>
    fight(
      roads[i % roads.length].L,
      (s) => new Brain(s, 0, TESTERS[names[i % 4]]),
      (s) => new Brain(s, 1, TESTERS[names[i % 4]]),
      [NONE, NONE],
      1000 + i,
    ).sim.over,
).filter((o) => o === 0).length
const off = Math.abs(left - EVEN / 2) / Math.sqrt(EVEN / 4)
console.log(
  `Same bot on both sides: the left shop won ${left} of ${EVEN} (${off.toFixed(1)} standard deviations from even)`,
)
if (off > 3) {
  bad.push('the two sides are not equal')
}
console.log(
  'Share of all damage:',
  KINDS.map(
    (x) =>
      `${x.id} ${((100 * (work[x.id] ?? 0)) / x.cost / Object.entries(work).reduce((n, [id, v]) => n + v / KINDS.find((q) => q.id === id).cost, 0)).toFixed(0)}%`,
  ).join(', '),
  '(per dollar of price)',
)

// The ladder, by somebody who plays sensibly and spends the overtime as it comes in.
const ladder = []
for (let run = 0; run < 6; run++) {
  let hours = 0
  const up = { ...NONE, twists: [] }
  const row = []
  for (const [i, r] of RIVALS.entries()) {
    let tries = 0
    for (;;) {
      tries++
      const { sim } = fight(
        170,
        (s) => new Brain(s, 0, TESTERS[['sensible', 'spender', 'masher'][(run + tries) % 3]]),
        (s) => Brain.for(s, 1, r, 'normal'),
        [{ ...up }, kitOf(r, 'normal')],
        run * 1000 + i * 50 + tries,
      )
      const [me, them] = sim.sides
      hours +=
        12 +
        Math.min(20, sim.time / 24) +
        me.age * 9 +
        (1 - them.walls / them.wallsMax) * 32 +
        (sim.over === 0 ? 45 : 0) +
        Math.min(10, i) * 5
      // Cheapest thing first.
      for (;;) {
        const { PERKS } = await load('roster.ts')
        const shop = [
          ...PERKS.map((p) => ({
            cost: p.costs[up[p.id]] ?? 1e9,
            buy: () => {
              up[p.id]++
            },
          })),
          ...KINDS.filter((q) => !up.twists.includes(q.id)).map((q) => ({
            cost: q.twist.cost,
            buy: () => up.twists.push(q.id),
          })),
        ].sort((a, b) => a.cost - b.cost)
        if (!shop[0] || shop[0].cost > hours) {
          break
        }
        hours -= shop[0].cost
        shop[0].buy()
      }
      if (sim.over === 0 || tries > 14) {
        break
      }
    }
    row.push(tries)
  }
  ladder.push(row)
}
console.log(
  `Tries a bot needs for each rival, overtime spent as it comes: ${RIVALS.map((r, i) => `${r.name} ${(ladder.reduce((n, row) => n + row[i], 0) / ladder.length).toFixed(1)}`).join(', ')}`,
)
await close()
console.log(bad.length ? `NOT GOOD\n${[...new Set(bad)].slice(0, 40).join('\n')}` : 'All good')
process.exit(bad.length ? 1 : 0)
