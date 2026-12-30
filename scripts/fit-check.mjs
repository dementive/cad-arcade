// Bots play whole rounds of Interference Fit on every part, without a picture.
//   node scripts/fit-check.mjs <folder from fit-parts.mjs> [--parts=a,b] [--rounds=10] [--level=1] [--crowd=1] [--pace=2.5] [--table]
// A sensible bot takes the part of the player. Fails when a map is not in one piece, a round does not end, or it takes far too long.
import { readdirSync, readFileSync } from 'node:fs'
import { BufferAttribute, BufferGeometry, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { modeCode } from './lib/node.mjs'

// The saved shapes of the parts, as fit-parts.mjs wrote them.
const floats = (file) => {
  const b = readFileSync(file)
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
}
export const names = (dir) =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -5))
export const partOf = (dir, name) => {
  const { regions, shop, ...rest } = JSON.parse(readFileSync(`${dir}/${name}.json`, 'utf8'))
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(floats(`${dir}/${name}.pos`), 3))
  geometry.setAttribute('normal', new BufferAttribute(floats(`${dir}/${name}.nor`), 3))
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox
  const v = (p) => p && new Vector3(...p)
  let real
  if (shop) {
    const features = shop.features.map((f) => ({
      ...f,
      dir: v(f.dir),
      axis: v(f.axis),
      pinches: f.pinches.map((q) => ({ at: v(q.at), d: q.d })),
    }))
    real = {
      features,
      of: shop.of.map((i) => features[i]),
      main: shop.main.map((i) => features[i]),
      setups: [],
      ops: [],
      tools: [],
    }
  }
  return {
    ...rest,
    model: { regions, features: [] },
    geometry,
    bvh: new MeshBVH(geometry, { indirect: true }),
    min: min.clone(),
    max: max.clone(),
    center: min.clone().add(max).multiplyScalar(0.5),
    size: max.clone().sub(min),
    shop: real,
  }
}

const flags = Object.fromEntries(
  process.argv
    .slice(2)
    .filter((a) => a.startsWith('--'))
    .map((a) => a.slice(2).split('='))
    .map(([k, v]) => [k, v ?? '1']),
)
const dir = process.argv.slice(2).find((a) => !a.startsWith('--'))
const ROUNDS = +(flags.rounds ?? 10)
const LEVEL = +(flags.level ?? 1)
const { load, close } = await modeCode('fit')
const [
  { makeMap, openMap },
  { boardOf },
  { Game, startsFor, dice, YOU, NOBODY, RULES },
  { Bot, LEVELS, rivalsFor, HABITS },
  { castFor },
] = await Promise.all(['map.ts', 'board.ts', 'sim.ts', 'bots.ts', 'sides.ts'].map(load))
const you = { ...LEVELS[1], pace: +(flags.pace ?? 2.5), slip: 0.08 }
for (const [k, v] of Object.entries(flags)) {
  if (k in RULES) {
    RULES[k] = +v
  }
  if (k in HABITS.you) {
    HABITS.you[k] = +v
  }
}
const q = (l, k = 0.5) => [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * k))] ?? 0
const t = {
  rounds: 0,
  wins: 0,
  big: {},
  times: [],
  early: 0,
  soon: 0,
  out: [],
  whole: [],
  won: [],
  lost: [],
  mop: [],
  full: [],
  left: { 60: [], 120: [], 180: [], 240: [] },
  top: { 60: [], 120: [], 180: [], 240: [] },
  place: [],
  leads: [],
  back: 0,
  bad: [],
  pushes: [],
}
const rows = []
for (const name of names(dir)) {
  if (flags.parts && !flags.parts.split(',').some((w) => name.toLowerCase().includes(w.toLowerCase()))) {
    continue
  }
  const map = openMap(partOf(dir, name), makeMap(partOf(dir, name)))
  const { board, groups } = boardOf(map)
  const n = board.cells.length
  const problems = []
  const seen = new Set([0])
  const queue = [0]
  for (let q = 0; q < queue.length; q++) {
    for (const w of board.cells[queue[q]].ways) {
      if (!seen.has(w.to)) {
        seen.add(w.to)
        queue.push(w.to)
      }
    }
  }
  if (seen.size !== n) {
    problems.push('NOT ONE MAP')
  }
  if (new Set(groups.map((g) => g.name)).size !== groups.length) {
    problems.push('names repeat')
  }
  const sides = rivalsFor(board, +(flags.crowd ?? 1)) + 1
  const times = []
  let wins = 0
  let out = 0
  for (let r = 0; r < ROUNDS; r++) {
    const random = dice(r * 7919 + 13)
    const cast = castFor(sides, random)
    const game = new Game(
      board,
      sides,
      startsFor(board, sides, random),
      random,
      cast.map((s, i) => (i === YOU ? 1 : LEVELS[LEVEL].vigor[s.grade])),
    )
    const bots = cast.map((s, i) => new Bot(s, i, i === YOU ? you : LEVELS[LEVEL], random))
    let [look, half, full, lead, leads, at3] = [0, 0, 0, -1, 0, -1]
    const marks = new Set()
    while (game.winner === null && game.time < 1500) {
      const dt = 1 / 15
      if ((look -= dt) < 0) {
        look = 12
        const a = random() * 6.283,
          z = random() * 1.6 - 0.8,
          s = Math.sqrt(1 - z * z)
        map.cells.forEach((c, i) => {
          game.hidden[i] = c.n.x * Math.cos(a) * s + c.n.y * Math.sin(a) * s + c.n.z * z < 0.1 ? 1 : 0
        })
      }
      for (const b of bots) {
        b.update(game, dt)
      }
      game.step(dt)
      game.events.length = 0
      const top = game.lead()
      if (lead < 0 || (top !== lead && game.share(top) > game.share(lead) + 0.02)) {
        lead = top
        leads++
      }
      if (!half && game.share(top) >= 0.35) {
        half = game.time
      }
      if (!full && !game.owner.includes(NOBODY)) {
        full = game.time
      }
      for (const m of [60, 120, 180, 240]) {
        if (!marks.has(m) && game.time >= m) {
          marks.add(m)
          t.left[m].push(game.left / sides)
          t.top[m].push(game.share(top))
          if (m === 180) {
            at3 = top
            t.pushes.push(game.pushes.length)
          }
        }
      }
    }
    if (game.winner === null) {
      problems.push(`round ${r} never ends`)
      continue
    }
    t.rounds++
    times.push(game.time)
    t.leads.push(leads)
    if (half) {
      t.mop.push(game.time - half)
    }
    if (!game.out[YOU]) {
      t.whole.push(game.time)
    } else {
      t.out.push(game.time)
    }
    t.full.push(full || game.time)
    if (at3 >= 0 && at3 !== game.winner) {
      t.back++
    }
    if (game.winner === YOU) {
      wins++
      t.won.push(game.time)
    } else {
      t.lost.push(game.time)
      const s = cast[game.winner]
      const key = s.grade === 2 ? s.name : `small ${s.grade}`
      t.big[key] = (t.big[key] ?? 0) + 1
      t.place.push(game.out[YOU] ? game.place[YOU] : game.ranking().indexOf(YOU) + 1)
      if (game.out[YOU]) {
        out++
        if (game.time < 120) {
          t.early++
        }
        if (game.time < 180) {
          t.soon++
        }
      }
    }
  }
  t.wins += wins
  t.times.push(...times)
  if (q(times, 1) > 720) {
    problems.push(`one took ${(q(times, 1) / 60).toFixed(1)} min`)
  }
  if (problems.length) {
    t.bad.push(`${name}: ${problems.join(', ')}`)
  }
  rows.push(
    `${name.padEnd(30)} ${String(n).padStart(3)} cells ${String(sides - 1).padStart(2)} rivals ${String(groups.length).padStart(2)} features  won ${String(wins).padStart(2)} thrown out ${String(out).padStart(2)}  ${(q(times) / 60).toFixed(1)} min (${(q(times, 0) / 60).toFixed(1)}..${(q(times, 1) / 60).toFixed(1)}) ${problems.join(', ')}`,
  )
}
if (flags.table) {
  console.log(`${rows.join('\n')}\n`)
}
const pc = (x) => `${Math.round(x * 100)}%`
const min = (x) => (x / 60).toFixed(1)
console.log(
  `${t.rounds} rounds, level ${LEVELS[LEVEL].id}, crowd ${flags.crowd ?? 1}. The player wins ${pc(t.wins / t.rounds)}. Others: ${Object.entries(
    t.big,
  )
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k} ${pc(v / t.rounds)}`)
    .join(', ')}`,
)
console.log(
  `Thrown out before 2:00 in ${pc(t.early / t.rounds)}, before 3:00 in ${pc(t.soon / t.rounds)}. Place when lost: median ${q(t.place)}. Thrown out at all: ${pc(t.out.length / t.rounds)}, after ${min(q(t.out))} min`,
)
console.log(
  `To the end: median ${min(q(t.whole))} min, 10% under ${min(q(t.whole, 0.1))}, 90% under ${min(q(t.whole, 0.9))}`,
)
console.log(
  `Length: median ${min(q(t.times))} min, 10% under ${min(q(t.times, 0.1))}, 90% under ${min(q(t.times, 0.9))}, longest ${min(q(t.times, 1))}. Won ${min(q(t.won))}, lost ${min(q(t.lost))}`,
)
console.log(
  `Land full after ${q(t.full).toFixed(0)} s. From 35% to the end ${q(t.mop).toFixed(0)} s, 90% under ${q(t.mop, 0.9).toFixed(0)} s. Lead changes ${q(t.leads)}. Leader at 3:00 loses ${pc(t.back / t.rounds)}. Fights at 3:00: ${q(t.pushes)}`,
)
console.log(
  `Still in it / biggest share: ${[60, 120, 180, 240].map((m) => `${m} s ${pc(q(t.left[m]))} / ${pc(q(t.top[m]))}`).join(', ')}`,
)
if (t.bad.length) {
  console.log('PROBLEMS\n ' + t.bad.join('\n '))
  process.exitCode = 1
}
await close()
