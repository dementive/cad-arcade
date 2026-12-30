// Bots play Last Line on every map of every part, in Node, on the roads in src/modes/line/roads.json.
// Needs the meshes of line-roads.mjs first: node scripts/line-roads.mjs find all
//   node scripts/line-check.mjs roads       first: everything a weapon could see from everywhere
//   node scripts/line-check.mjs tune        how strong the aliens may be, into roads.json: on new roads, or on all if none is new
//   node scripts/line-check.mjs spots       how much of each road the best place for a weapon covers
//   node scripts/line-check.mjs             sensible, careless and single-weapon bots
//   node scripts/line-check.mjs without     sensible bots with one weapon less
//   node scripts/line-check.mjs one <map>   one game, with its log
// N games each; ONLY=medium for one kind of map, ONLY=lego for one part; CORES workers.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { createServer } from 'vite'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const FILE = `${ROOT}shots/line-roads.json`
const ROADS = `${ROOT}src/modes/line/roads.json`
const MESHES = `${ROOT}shots/line-parts`
const read = () =>
  JSON.parse(readFileSync(FILE, 'utf8')).map(({ at, rows, ...r }) => {
    const b = Buffer.from(rows, 'base64')
    const row = (i) =>
      Float32Array.from(b.subarray(i * r.count, (i + 1) * r.count), (x) => (x === 255 ? Infinity : x / 16))
    return {
      ...r,
      spots: at.map(([x, y, z, high], i) => ({ p: { x, y, z }, high, dist: row(i * 2), air: row(i * 2 + 1) })),
    }
  })
const load = async () => {
  const server = await createServer({
    root: ROOT,
    configFile: false,
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  const bot = await server.ssrLoadModule('/src/modes/line/bot.ts')
  const { tune } = await server.ssrLoadModule('/src/modes/line/tune.ts')
  const { ARMS } = await server.ssrLoadModule('/src/modes/line/tables.ts')
  return { server, ...bot, tune, ARMS }
}

if (!isMainThread) {
  const { server, play, tune } = await load()
  let roads = null
  const [{ bodyFrom }, { keyOf, ownOf }, { lay }, { finish }] = await Promise.all(
    ['mesh', 'saved', 'lay', 'shell'].map((f) => server.ssrLoadModule(`/src/modes/line/${f}.ts`)),
  )
  /** The maps of a part with all their places. */
  const look = (name) => {
    const body = bodyFrom(JSON.parse(readFileSync(`${MESHES}/${name}.json`, 'utf8')))
    const key = keyOf(body)
    const roads = JSON.parse(readFileSync(ROADS, 'utf8'))[key] ?? []
    return ownOf(body, roads).map((s) => {
      const m = lay(body, s)
      const list = finish(body, m).field()
      const count = m.c.length
      // Sixteen steps to the u; 255 is out of sight.
      const b = Buffer.alloc(list.length * count * 2)
      list.forEach((p, i) =>
        [p.dist, p.air].forEach((d, k) =>
          d.forEach(
            (x, j) => (b[(i * 2 + k) * count + j] = Number.isFinite(x) ? Math.min(254, Math.round(x * 16)) : 255),
          ),
        ),
      )
      return {
        name: `${name} ${m.level}`,
        key,
        k: roads.indexOf(s),
        title: m.name,
        level: m.level,
        u: m.u,
        count,
        length: count * 0.25,
        notes: m.notes,
        at: list.map((p) => [...p.p.toArray(), p.high].map((x) => +x.toFixed(3))),
        rows: b.toString('base64'),
      }
    })
  }
  parentPort.on('message', ({ id, name, road, kind, plan, seed }) => {
    if (name) {
      return parentPort.postMessage({ id, out: look(name) })
    }
    roads ??= read()
    const r = roads[road]
    parentPort.postMessage({ id, out: plan ? play(r, plan, seed, { kind }) : tune(r, r.level) })
  })
  parentPort.postMessage({ id: -1 })
} else {
  await main()
}

/** Workers that take the next job when they are done with one. */
function team() {
  const crew = Array.from(
    { length: +(process.env.CORES ?? 5) },
    () => new Worker(new URL(import.meta.url), { workerData }),
  )
  const jobs = (list) =>
    new Promise((go) => {
      const out = new Array(list.length)
      let [next, left] = [0, list.length]
      const give = (w) => next < list.length && w.postMessage({ id: next, ...list[next++] })
      for (const w of crew) {
        w.removeAllListeners('message')
        w.on('message', ({ id, out: x }) => {
          if (id >= 0) {
            out[id] = x
            if (!--left) {
              return go(out)
            }
          }
          give(w)
        })
        if (w.ready) {
          give(w)
        }
        w.ready = true
      }
    })
  return { jobs, done: () => crew.forEach((w) => void w.terminate()) }
}

async function main() {
  const [what = '', arg = '', arg2 = ''] = process.argv.slice(2)
  const t0 = performance.now()
  if (what === 'roads') {
    return roads()
  }
  if (!existsSync(FILE)) {
    throw new Error('Run with "roads" first.')
  }
  const all = read()
  const { server, play, SENSIBLE, ONLY, CARELESS, ARMS } = await load()
  /** How strong the aliens are stands with each road. */
  const saved = JSON.parse(readFileSync(ROADS, 'utf8'))
  const kindOf = (r) => saved[r.key][r.k].kind
  const pct = (n, of) => `${Math.round((100 * n) / Math.max(1, of))}%`
  if (what === 'one') {
    const r = all.find((r) => r.name.toLowerCase().includes(arg.toLowerCase()))
    console.log(r.name, kindOf(r), play(r, SENSIBLE(+(arg2 || 1)), +(arg2 || 1), { kind: kindOf(r) }))
    return server.close()
  }
  if (what === 'spots') {
    spots(all)
    return server.close()
  }
  const { jobs, done } = team()
  const pick = all
    .map((r, road) => ({ ...r, road, kind: kindOf(r) }))
    .filter((r) => !process.env.ONLY || r.name.toLowerCase().includes(process.env.ONLY.toLowerCase()))
  const N = +(process.env.N ?? 6)
  // Those that are new, or all of them.
  const fresh = what === 'tune' && !pick.some((r) => !r.kind) ? pick : pick.filter((r) => !r.kind)
  if (fresh.length) {
    const found = await jobs(fresh.map(({ road }) => ({ road })))
    fresh.forEach((r, i) => (r.kind = saved[r.key][r.k].kind = +found[i].toFixed(3)))
    writeFileSync(
      ROADS,
      `{\n${Object.entries(saved)
        .map(([k, v]) => `${JSON.stringify(k)}: [\n${v.map((s) => JSON.stringify(s)).join(',\n')}]`)
        .join(',\n')}\n}\n`,
    )
    for (const l of ['easy', 'medium', 'hard']) {
      const k = pick
        .filter((r) => r.level === l)
        .map((r) => r.kind)
        .sort((a, b) => a - b)
      if (k.length) {
        console.log(
          l.padEnd(7),
          'aliens',
          k[0].toFixed(2),
          'to',
          k.at(-1).toFixed(2),
          'middle',
          k[k.length >> 1].toFixed(2),
        )
      }
    }
  }
  /** Sensible bots, each with its own way. */
  const run = async (change = (p) => p) => {
    const list = pick.flatMap((r) =>
      Array.from({ length: N }, (_, k) => ({
        r,
        road: r.road,
        kind: r.kind,
        plan: change(SENSIBLE(k * 13 + r.name.length + 7)),
        seed: k + 1,
      })),
    )
    const out = await jobs(list.map(({ r, ...x }) => x))
    return list.map(({ r }, i) => ({ r, ...out[i] }))
  }
  const ends = (g) => {
    const e = {}
    for (const x of g) {
      e[x.won ? 'won' : x.wave] = (e[x.won ? 'won' : x.wave] ?? 0) + 1
    }
    return JSON.stringify(e)
  }
  if (what === 'tune') {
    // Only that.
  } else if (what === 'without') {
    for (const gone of arg ? arg.split(',') : ['', ...ARMS]) {
      // Only two reach what flies: without one you buy the other.
      const g = await run((p) => ({
        ...p,
        likes: p.likes.flatMap((a) =>
          a !== gone ? [a] : gone === 'needle' ? ['choir'] : gone === 'choir' ? ['needle'] : [],
        ),
      }))
      console.log(
        `without ${gone || 'nothing'}`.padEnd(18),
        pct(g.filter((x) => x.won).length, g.length).padEnd(5),
        ends(g),
      )
    }
  } else {
    const g = await run()
    for (const l of ['easy', 'medium', 'hard']) {
      const at = g.filter((x) => x.r.level === l)
      if (!at.length) {
        continue
      }
      const by = pick
        .filter((r) => r.level === l)
        .map((r) => at.filter((x) => x.r === r).filter((x) => x.won).length / N)
        .sort((a, b) => a - b)
      console.log(
        l.padEnd(7),
        'sensible win',
        pct(at.filter((x) => x.won).length, at.length),
        ends(at),
        'seconds',
        Math.round(
          at.filter((x) => x.won).reduce((a, x) => a + x.seconds, 0) / Math.max(1, at.filter((x) => x.won).length),
        ),
        `worst map ${pct(by[0], 1)}, best ${pct(by.at(-1), 1)}`,
      )
    }
    if (what === 'maps') {
      for (const r of pick) {
        console.log(
          r.name.padEnd(44),
          r.kind.toFixed(2),
          pct(g.filter((x) => x.r === r && x.won).length, N).padEnd(5),
          r.notes.cover,
          r.length,
        )
      }
    }
    console.log(
      'damage per $',
      ARMS.map(
        (a) =>
          `${a} ${(
            g.reduce((n, x) => n + (x.dealt[a] ?? 0), 0) /
            Math.max(
              1,
              g.reduce((n, x) => n + (x.spent[a] ?? 0), 0),
            )
          ).toFixed(1)}`,
      ).join('  '),
    )
    if (what !== 'maps') {
      const first = await run((p) => ({ ...CARELESS(Math.round(p.tall * 1000)) }))
      console.log('careless win', pct(first.filter((x) => x.won).length, first.length), ends(first))
      for (const a of ARMS) {
        const only = await run(() => ONLY(a))
        console.log(
          `only ${a}`.padEnd(13),
          pct(only.filter((x) => x.won).length, only.length).padEnd(5),
          'mean wave',
          (only.reduce((n, x) => n + x.wave, 0) / only.length).toFixed(1),
        )
      }
    }
  }
  console.log(`${((performance.now() - t0) / 1000).toFixed(1)} s`)
  done()
  await server.close()
}

/** All places round each road and what they see of it, for the bots: a part per worker. */
async function roads() {
  const names = JSON.parse(readFileSync(`${MESHES}/files.json`, 'utf8'))
  const { jobs, done } = team()
  const out = (await jobs(names.map((name) => ({ name })))).flat()
  done()
  out.sort((a, b) => (a.name < b.name ? -1 : 1))
  writeFileSync(FILE, JSON.stringify(out))
  console.log(
    `${out.length} maps on ${names.length} parts, ${Math.round(out.reduce((a, m) => a + m.at.length, 0) / out.length)} places each`,
  )
}
/** Share of a road that is in reach of its best place, for a weapon that sees 4 u and for the one that sees 10. */
function spots(all) {
  for (const r of all) {
    const best = (far) => Math.max(...r.spots.map((s) => s.dist.reduce((a, d) => a + (d <= far ? 1 : 0), 0))) / r.count
    const good = (far) =>
      r.spots.map((s) => s.dist.reduce((a, d) => a + (d <= far ? 1 : 0), 0) / 4).sort((a, b) => b - a)[
        Math.floor(r.spots.length * 0.04)
      ]
    console.log(
      r.name.padEnd(44),
      `${Math.round(r.length)}u`.padEnd(6),
      `best place ${Math.round(best(4) * 100)}% of it, at 10 u ${Math.round(best(10) * 100)}%`.padEnd(44),
      `a good one ${good(4)?.toFixed(1)}u`,
    )
  }
}
