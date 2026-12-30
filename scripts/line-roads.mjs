// The roads of parts: looks for them, draws them large to judge them by eye, and keeps the good ones for the game.
//   PORT=5330 node scripts/line-roads.mjs find "name,name"      searches and puts all it finds in shots/line-pool (names: part of a file name, or "all")
//   PORT=5330 node scripts/line-roads.mjs draw "name" [outdir]  draws the best three, or TOP=8 of them small, or those in PICKS=picks.json
//   PORT=5330 node scripts/line-roads.mjs show "name" [outdir]  draws the roads the game has now, four parts to a picture
//   node scripts/line-roads.mjs keep [picks.json]               puts roads in src/modes/line/roads.json: { part: [[number in the pool, name, pool], ...] },
//                                                               easiest first; other parts keep what they have
// SETUP=top SIZE=48 for one way up or one size; EFFORT=groups,tries,rounds; CORES workers; POOL=another folder in shots.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'
import { createServer } from 'vite'
import { BUILT_IN, base, chrome } from './lib/page.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const MESHES = `${ROOT}shots/line-parts`
const POOL = `${ROOT}shots/${process.env.POOL ?? 'line-pool'}`
const FILE = `${ROOT}src/modes/line/roads.json`
const title = (name) => name.replace(/ May 2026.*/, '')
const load = async () => {
  const server = await createServer({
    root: ROOT,
    configFile: false,
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  const tracks = await server.ssrLoadModule('/src/modes/line/tracks.ts')
  const { bodyFrom } = await server.ssrLoadModule('/src/modes/line/mesh.ts')
  const { course, footing } = await server.ssrLoadModule('/src/modes/line/built.ts')
  return { server, ...tracks, bodyFrom, course, footing }
}
const bodyOf = (bodyFrom, name) => bodyFrom(JSON.parse(readFileSync(`${MESHES}/${name}.json`, 'utf8')))

/** Numbers for text: not a number is null, and back. */
const pool = (name, from = POOL) =>
  JSON.parse(readFileSync(`${from}/${name}.json`, 'utf8')).map((t) => ({
    ...t,
    trip: { ...t.trip, w: t.trip.w.map((x) => x ?? NaN) },
  }))
/** The same score as now for what an older search found. */
const again = ({ course, footing, frameOf, pathOf }, body, all) =>
  all.map((t, i) => {
    t.at = i
    if (t.trip.notes.end !== undefined) {
      return t
    }
    const c = course(body, frameOf(body, t.setup, t.r), pathOf(t.trip), t.u)
    const [start, end] = footing(body, c)
    Object.assign(t.trip.notes, { start, end })
    t.score -= Math.max(0, 0.75 - start) * 24 + Math.max(0, 0.9 - end) * 44
    return t
  })
/** The roads that were picked for a part by hand, or the best three. */
const chosen = (tools, picks, name, count = 0) => {
  const body = bodyOf(tools.bodyFrom, name)
  if (picks[name] && !count) {
    return picks[name].map(([i, title, from], k) => ({
      ...again(tools, body, pool(name, from ? `${ROOT}shots/${from}` : POOL))[i],
      name: title,
      level: ['easy', 'medium', 'hard'][k],
    }))
  }
  if (!existsSync(`${POOL}/${name}.json`)) {
    return []
  }
  const all = again(tools, body, pool(name))
  // SETUP looks at one side only.
  const side = count && process.env.SETUP ? all.filter((t) => process.env.SETUP.split(',').includes(t.setup)) : all
  return count ? tools.choose(side, count) : tools.maps(all, name)
}

if (!isMainThread) {
  const { explore, bodyFrom } = await load()
  const bodies = new Map()
  parentPort.on('message', ({ id, name, setup, size, effort }) => {
    if (!bodies.has(name)) {
      bodies.set(name, bodyOf(bodyFrom, name))
    }
    try {
      parentPort.postMessage({ id, out: explore(bodies.get(name), setup, size, ...(effort ?? [])) })
    } catch (e) {
      console.log(name, setup, size, e.stack)
      parentPort.postMessage({ id, out: { tracks: [], notes: {} } })
    }
  })
  parentPort.postMessage({ id: -1 })
} else {
  await main()
}

async function open() {
  const browser = await chrome()
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.log('ERR', e.message))
  await page.goto(base)
  await page.waitForSelector('.menu')
  return { browser, page }
}
/** The meshes of all parts that match, read once and kept. */
async function meshes(filter) {
  mkdirSync(MESHES, { recursive: true })
  const words = filter.toLowerCase().split(',')
  const fits = (name) => filter === 'all' || words.some((w) => name.toLowerCase().includes(w))
  const known = `${MESHES}/files.json`
  const list = existsSync(known) ? JSON.parse(readFileSync(known, 'utf8')) : null
  if (list?.every((n) => !fits(n) || existsSync(`${MESHES}/${n}.json`))) {
    return list.filter(fits)
  }
  const { browser, page } = await open()
  const { files } = await page.evaluate(() => fetch('/parts').then((r) => r.json()))
  const names = []
  for (const file of [...BUILT_IN, ...files]) {
    const name = file
      .split('/')
      .pop()
      .replace(/\.\w+$/, '')
    names.push(name)
    if (!fits(name) || existsSync(`${MESHES}/${name}.json`)) {
      continue
    }
    const mesh = await page
      .evaluate(async (file) => {
        const L = await import('/src/core/library.ts')
        const { pack } = await import('/src/modes/line/mesh.ts')
        return pack(await L.openLocal(file))
      }, file)
      .catch((e) => console.log(name, 'does not open:', e.message.slice(0, 120)))
    if (mesh) {
      writeFileSync(`${MESHES}/${name}.json`, JSON.stringify(mesh))
    }
  }
  await browser.close()
  const all = names.filter((n) => existsSync(`${MESHES}/${n}.json`))
  if (filter === 'all') {
    writeFileSync(known, JSON.stringify(all))
  }
  return all.filter(fits)
}

async function main() {
  const [what, filter = 'all', out = 'shots/line-roads'] = process.argv.slice(2)
  if (what === 'find') {
    return find(await meshes(filter))
  }
  if (what === 'draw') {
    return draw(filter, out)
  }
  if (what === 'show') {
    return show(await meshes(filter), out)
  }
  if (what === 'keep') {
    return keep(process.argv[3])
  }
  console.log('find, draw, show or keep')
}

async function show(names, out) {
  mkdirSync(`${ROOT}${out}`, { recursive: true })
  const { browser, page } = await open()
  for (let k = 0; k < names.length; k += 4) {
    const some = names.slice(k, k + 4)
    const url = await page.evaluate(
      async ([parts, W, H]) => {
        const [{ bodyFrom }, { keyOf, ownOf, unpack }, { course }, { frameOf }, { poster }, { angles }] =
          await Promise.all(
            ['mesh', 'saved', 'built', 'tracks', 'poster', 'view'].map((f) => import(`/src/modes/line/${f}.ts`)),
          )
        const roads = (await import('/src/modes/line/roads.json')).default
        const page = document.createElement('canvas')
        page.width = W * 3
        page.height = H * parts.length
        parts.forEach(([name, mesh], row) => {
          const part = bodyFrom(JSON.parse(mesh))
          ownOf(part, roads[keyOf(part)]).forEach((s, i) => {
            const f = frameOf(part, s.setup, s.r)
            const c = course(part, f, unpack(s), s.u)
            const [a] = angles(part, f, c)
            page.getContext('2d').drawImage(
              poster(part, f, c, null, {
                W: W * 2,
                H: H * 2,
                dir: a.dir,
                seen: a.seen,
                title: `${name}: ${s.name}, ${s.level}`,
                labels: false,
              }),
              i * W,
              row * H,
              W,
              H,
            )
          })
        })
        return page.toDataURL('image/jpeg', 0.85)
      },
      [some.map((n) => [title(n), readFileSync(`${MESHES}/${n}.json`, 'utf8')]), 400, 300],
    )
    writeFileSync(`${ROOT}${out}/all ${k / 4 + 1}.jpg`, Buffer.from(url.split(',')[1], 'base64'))
    console.log(`all ${k / 4 + 1}: ${some.join(', ')}`)
  }
  await browser.close()
}

async function find(names) {
  const { server, setups, sizes, bodyFrom } = await load()
  const jobs = names.flatMap((name) => {
    const ways = process.env.SETUP ? process.env.SETUP.split(',') : setups(bodyOf(bodyFrom, name))
    return ways.flatMap((setup) =>
      (process.env.SIZE ? process.env.SIZE.split(',').map(Number) : sizes(setup)).map((size) => ({
        name,
        setup,
        size,
        effort: process.env.EFFORT?.split(',').map(Number),
      })),
    )
  })
  await server.close()
  const t0 = performance.now()
  mkdirSync(POOL, { recursive: true })
  const got = new Array(jobs.length)
  await new Promise((go) => {
    let [next, left] = [0, jobs.length]
    for (let k = 0; k < Math.min(jobs.length, +(process.env.CORES ?? 5)); k++) {
      const w = new Worker(new URL(import.meta.url))
      w.on('message', ({ id, out }) => {
        if (id >= 0) {
          got[id] = out
          const { name } = jobs[id]
          if (process.env.LOG) {
            console.log(
              name,
              jobs[id].setup,
              jobs[id].size,
              Object.entries(out.notes)
                .map(([k, v]) => `${k} ${Math.round(v)}`)
                .join(' '),
              'best',
              out.tracks[0]?.score.toFixed(0),
            )
          }
          // Each part as soon as it is done.
          if (jobs.every((j, i) => j.name !== name || got[i])) {
            const all = jobs.flatMap((j, i) => (j.name === name ? got[i].tracks : []))
            const old = process.env.MORE && existsSync(`${POOL}/${name}.json`) ? pool(name) : []
            writeFileSync(
              `${POOL}/${name}.json`,
              JSON.stringify([...old, ...all], (_, v) =>
                typeof v === 'number' ? (Number.isFinite(v) ? +v.toFixed(4) : null) : v,
              ),
            )
            console.log(
              `${name}: ${all.length} roads, best ${Math.max(...all.map((t) => t.score)).toFixed(0)}, after ${((performance.now() - t0) / 1000).toFixed(0)} s`,
            )
          }
          if (!--left) {
            go()
          }
        }
        if (next < jobs.length) {
          w.postMessage({ id: next, ...jobs[next++] })
        } else {
          void w.terminate()
        }
      })
    }
  })
  console.log(`${jobs.length} searches in ${((performance.now() - t0) / 1000).toFixed(0)} s`)
}

async function draw(filter, out) {
  mkdirSync(`${ROOT}${out}`, { recursive: true })
  const tools = await load()
  const picks = process.env.PICKS ? JSON.parse(readFileSync(process.env.PICKS, 'utf8')) : {}
  const names = readdirSync(POOL)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -5))
    .filter(
      (n) =>
        filter === 'all' ||
        filter
          .toLowerCase()
          .split(',')
          .some((w) => n.toLowerCase().includes(w)),
    )
  const { browser, page } = await open()
  for (const name of names) {
    const top = +(process.env.TOP ?? 0)
    const picked = chosen(tools, picks, name, top)
    const mesh = readFileSync(`${MESHES}/${name}.json`, 'utf8')
    const base = title(name)
    const shots = await page.evaluate(
      async ([mesh, picked, small, base]) => {
        const { bodyFrom } = await import('/src/modes/line/mesh.ts')
        const { sheets } = await import('/src/modes/line/poster.ts')
        return sheets(
          bodyFrom(JSON.parse(mesh)),
          JSON.parse(picked).map((t) => ({ ...t, trip: { ...t.trip, w: t.trip.w.map((x) => x ?? NaN) } })),
          small,
          base,
        )
      },
      [mesh, JSON.stringify(picked), !!top || !!process.env.SMALL, base],
    )
    shots.forEach(({ file, url, info }, i) => {
      writeFileSync(`${ROOT}${out}/${file}.jpg`, Buffer.from(url.split(',')[1], 'base64'))
      // Its number in the pool, for keep.
      if (info) {
        console.log(`${file}: [${picked[i].at}] end ${picked[i].trip.notes.end.toFixed(2)} ${info}`)
      }
    })
  }
  await browser.close()
  await tools.server.close()
}

async function keep(file) {
  const picks = file ? JSON.parse(readFileSync(file, 'utf8')) : {}
  const tools = await load()
  const { server, bodyFrom } = tools
  const { keyOf, markOf, ownOf } = await server.ssrLoadModule('/src/modes/line/saved.ts')
  const { settle, lay } = await server.ssrLoadModule('/src/modes/line/lay.ts')
  const old = JSON.parse(readFileSync(FILE, 'utf8'))
  const all = {}
  let parts = 0
  for (const name of await meshes('all')) {
    const body = bodyOf(bodyFrom, name)
    const key = keyOf(body)
    // What is in the file stays, unless it was picked again: what a search found is not kept in the repo.
    const kept = ownOf(body, old[key])
    if (`${ownOf(body, all[key])[0]?.mark}` === `${markOf(body)}`) {
      console.log(name, 'is the same part again')
      continue
    }
    const roads = picks[name] || !kept.length ? chosen(tools, picks, name) : []
    if (!roads.length && !kept.length) {
      console.log(name, 'has no roads')
      continue
    }
    const mine = !roads.length
      ? kept
      : roads
          .map((t) => settle(body, t))
          .map((s) => {
            // How strong the aliens are stays with a road that stays.
            const kind = old[key]?.find((o) => o.x === s.x && o.y === s.y && o.level === s.level)?.kind
            return kind ? { ...s, kind } : s
          })
    // Two blocks of the same size have the same key: which one it is shows in where their corners are.
    all[key] = [...(all[key] ?? []), ...mine]
    parts++
    const laid = mine.map((s) => lay(body, s))
    console.log(
      title(name).padEnd(32),
      laid
        .map(
          (m, i) =>
            `${m.name} (${mine[i].setup}, ${Math.round(m.c.length / 4)}u${m.notes.floats || m.notes.clips ? `, FLOATS ${m.notes.floats} CLIPS ${m.notes.clips}` : ''}, sees ${Math.round((m.views[0].seen.reduce((a, b) => a + b, 0) / m.c.length) * 100)}%)`,
        )
        .join('  '),
    )
  }
  await server.close()
  const text = `{\n${Object.entries(all)
    .map(([k, v]) => `${JSON.stringify(k)}: [\n${v.map((s) => JSON.stringify(s)).join(',\n')}]`)
    .join(',\n')}\n}\n`
  writeFileSync(FILE, text)
  console.log(`${parts} parts, ${Math.round(text.length / 1024)} KB`)
}
