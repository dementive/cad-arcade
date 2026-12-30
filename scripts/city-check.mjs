// Could these streets exist in a real town? Every rule of the street map, counted, for every part. Zero is the aim.
//   PORT=5330 node scripts/city-check.mjs [part,part|all] [-v] [-land]
// -v shows the first few of each, -land looks at the biomes only.
// JSON=file keeps all of them.
// A city without a `level.map` (before the street map) is measured from its old road net, as far as that goes.
import { writeFileSync } from 'node:fs'
import { BUILT_IN, base, chrome } from './lib/page.mjs'
const which = process.argv[2] ?? 'all'
const loud = process.argv.includes('-v')
const land = process.argv.includes('-land')
const browser = await chrome()
const list = await fetch(`${base}/parts`).then((r) => r.json())
const all = [...BUILT_IN, ...list.files]
const parts =
  which === 'all' ? all : which.split(',').map((w) => all.find((f) => f.toLowerCase().includes(w.toLowerCase())))
const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
let errors = 0
// The dev server may not reload the page halfway through.
await page.addInitScript(() => {
  window.__keepKit = true
  window.__named = []
  window.WebSocket = class {
    addEventListener() {}
    removeEventListener() {}
    send() {}
    close() {}
  }
})
page.on('pageerror', (e) => {
  errors++
  console.log('  PAGE ERROR', e.message)
})
// A shader that does not compile, or a key that is in a list twice, is only said here.
page.on('console', (m) => {
  if (m.type() === 'error') {
    errors++
    console.log('  CONSOLE ERROR', m.text().slice(0, 300))
  }
})
const rows = []
for (const p of parts) {
  const name = p
    .split('/')
    .pop()
    .replace(/\.[^.]+$/, '')
  await page.goto(`${base}/?mode=city${p ? `&part=${encodeURIComponent(p)}` : ''}`)
  try {
    await page.waitForFunction(() => window.__city || /refused/.test(document.body.innerText), null, {
      timeout: 240_000,
    })
  } catch {
    console.log(name, 'TIMED OUT')
    errors++
    continue
  }
  if (!(await page.evaluate(() => !!window.__city))) {
    console.log(name, 'refused')
    continue
  }
  // Which of the grown kinds may stand in water: whatever is no tree, and those that do so outside.
  await page.evaluate(async () => {
    const url = performance
      .getEntriesByType('resource')
      .map((e) => e.name)
      .find((n) => /trees\/kinds\.ts/.test(n))
    const { KINDS, NAMES } = await import(url ?? '/src/modes/city/trees/kinds.ts')
    window.__wet = NAMES.map((n) => !KINDS[n].far || ['mangrove', 'cypress', 'mossy'].includes(n))
  })
  const r = await page.evaluate(measure, land)
  rows.push([name, r])
  const bad = Object.entries(r.bad).filter(([, v]) => v.length)
  console.log(
    name.padEnd(30),
    bad.length ? bad.map(([k, v]) => `${k} ${v.length}`).join(', ') : 'ok',
    ' | ',
    Object.entries(r.has)
      .map(([k, v]) => `${k} ${v}`)
      .join(' '),
  )
  if (loud) {
    for (const [k, v] of bad) {
      console.log('   ', k, JSON.stringify(v.slice(0, 6)))
    }
  }
}
const keys = [...new Set(rows.flatMap(([, r]) => Object.keys(r.bad)))]
console.log(
  '\n' +
    keys
      .map(
        (k) =>
          `${k.padEnd(28)}${String(rows.reduce((n, [, r]) => n + (r.bad[k]?.length ?? 0), 0)).padStart(6)}  in ${rows.filter(([, r]) => r.bad[k]?.length).length} parts`,
      )
      .join('\n'),
)
console.log(
  `\n${rows.filter(([, r]) => Object.values(r.bad).every((v) => !v.length)).length} of ${rows.length} parts clean, page errors ${errors}`,
)
if (process.env.JSON) {
  writeFileSync(process.env.JSON, JSON.stringify(rows))
}
await browser.close()

/** Runs in the page. */
function measure(onlyLand) {
  const t = window.__city.world.top
  const f = t.field
  const map = t.map
  const M = map?.metre ?? 0.2
  const bad = {}
  const no = (k, ...what) => (bad[k] ??= []).push(what.map((v) => (typeof v === 'number' ? +v.toFixed(2) : v)))
  const rule = (...ks) => ks.forEach((k) => (bad[k] ??= []))
  const hyp = Math.hypot
  /** Which model something belongs to, and where that one goes. */
  const model = ([x, y, z]) => {
    let best = [['?', '?'], 0.6]
    for (const q of window.__named) {
      const d = hyp(q[2] - x, q[3] - y) - q[5]
      if (d < best[1] && z > q[4] - q[6] - 1 && z < q[4] + q[6] + 1) {
        best = [q, d]
      }
    }
    return best[0]
  }
  /** Bats, sparks and wisps: these do fly. */
  const FLIES = /Will-o-wisps|Haunted house|Small volcano|Geothermal|forge hammer/

  // ---- the map of the biomes: whole countries, no islands, and nothing hot beside anything cold
  const b = t.biomes
  if (b?.zones?.length) {
    rule('scrap of a biome', 'island of a biome', 'hot next to cold')
    const { w, h, c, z, zone, zones } = b
    const size = w * h
    let ground = 0
    for (let n = 0; n < size; n++) {
      if (!Number.isNaN(z[n])) {
        ground += c * c
      }
    }
    /** Pieces of one biome. `wall`: also up and down walls, and over the gap there. */
    const pieces = (wall) => {
      const seen = new Uint8Array(size)
      const out = []
      for (let s = 0; s < size; s++) {
        if (seen[s] || Number.isNaN(z[s])) {
          continue
        }
        const g = { cells: [s], biome: zones[zone[s]].biome, next: new Map(), open: 0 }
        seen[s] = 1
        for (let q = 0; q < g.cells.length; q++) {
          const n = g.cells[q]
          for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            for (let e = 1; e < (wall ? 5 : 2); e++) {
              const [i, j] = [(n % w) + dx * e, Math.floor(n / w) + dy * e]
              const m = i + w * j
              if (i < 0 || j < 0 || i >= w || j >= h) {
                break
              }
              if (Number.isNaN(z[m])) {
                continue
              }
              if (!wall && !b.open(n, m)) {
                break
              }
              const o = zones[zone[m]].biome
              if (o === g.biome) {
                if (!seen[m]) {
                  seen[m] = 1
                  g.cells.push(m)
                }
              } else {
                g.next.set(o, (g.next.get(o) ?? 0) + c)
                g.at = [b.f.ox + (i + 0.5) * c, b.f.oy + (j + 0.5) * c, z[m]]
              }
              break
            }
          }
        }
        out.push(g)
      }
      return out
    }
    const HOT = ['desert', 'jungle', 'volcano']
    const COLD = ['alps', 'tundra']
    for (const g of pieces(true)) {
      const area = g.cells.length * c * c
      if (area < 0.05 * ground && g.next.size) {
        no('scrap of a biome', g.biome, (area / ground) * 100, ...g.at)
      }
      if (HOT.includes(g.biome)) {
        for (const [o, long] of g.next) {
          if (COLD.includes(o) && long > 2) {
            no('hot next to cold', g.biome, o, long)
          }
        }
      }
    }
    for (const g of pieces(false)) {
      const area = g.cells.length * c * c
      const long = [...g.next.values()].reduce((p, q) => p + q, 0)
      if (long > 1.5 && area < 0.02 * ground) {
        no('island of a biome', g.biome, area, [...g.next.keys()].join('/'), ...g.at)
      }
    }
  }
  // What people come to see stands in one country, not across a border.
  if (b?.zones?.length > 1) {
    rule('landmark across a border')
    for (const s of t.spots) {
      // A race track is a road: it runs through several.
      if (s.kind !== 'landmark' || s.r < 1.6 || s.bracket || s.name === 'Runout Raceway') {
        continue
      }
      const own = b.at(s.x, s.y, s.z)
      for (let i = 0; i < 12; i++) {
        const [x, y] = [s.x + Math.cos(i * 0.5236) * s.r * 0.8, s.y + Math.sin(i * 0.5236) * s.r * 0.8]
        if (Math.abs(f.heightAt(x, y) - f.heightAt(s.x, s.y)) < 0.9 && b.at(x, y, s.z) !== own) {
          no('landmark across a border', s.name, own, b.at(x, y, s.z), s.x, s.y, s.r)
          break
        }
      }
    }
  }
  // Every button in the list of places shows what it says, close enough to see something and with nothing in front of the lens.
  const { places, raycast: ray } = window.__city
  if (places?.[0]?.place) {
    rule('too many places', 'place without a view', 'biome not in its picture', 'something in front', 'dull street')
    const first = places.filter((v) => v.id === v.place)
    if (first.length > 12) {
      no('too many places', first.length)
    }
    const ids = places.map((v) => v.id)
    if (new Set(ids).size < ids.length) {
      no(
        'too many places',
        'twice',
        ids.find((v, i) => ids.indexOf(v) !== i),
      )
    }
    const wet = new Set(t.waters.flatMap((w) => w.cells))
    for (const {
      loops: [loop],
    } of t.moats) {
      const [xs, ys] = [loop.map((q) => q[0]), loop.map((q) => q[1])]
      const [x, y] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
      const r = Math.max(...xs) - x
      for (let a = -r; a < r; a += f.c) {
        for (let b = -r; b < r; b += f.c) {
          if (a * a + b * b < r * r) {
            wet.add(f.at(x + a, y + b))
          }
        }
      }
    }
    const V = window.__city.world.part.min.constructor
    const ty = Math.tan((34 * Math.PI) / 360)
    for (const v of places) {
      const { eye, target } = v
      if (![eye.x, eye.y, eye.z].every(Number.isFinite)) {
        no('place without a view', v.id)
        continue
      }
      const far = eye.distanceTo(target)
      const dir = target.clone().sub(eye).divideScalar(far)
      const right = new V().crossVectors(dir, new V(0, 0, 1)).normalize()
      const up = new V().crossVectors(right, dir)
      if (v.place === v.id && b.zones.some((q) => q.biome === v.place) && v.id !== 'downtown') {
        let [own, lake, all] = [0, 0, 0]
        for (let j = 0; j < 10; j++) {
          for (let i = 0; i < 16; i++) {
            const hit = ray(
              window.__city.world.part,
              eye,
              dir
                .clone()
                .addScaledVector(right, ((i + 0.5) / 8 - 1) * ty * 1.7)
                .addScaledVector(up, ((j + 0.5) / 5 - 1) * ty)
                .normalize(),
            )
            all++
            if (!hit || b.at(hit.point.x, hit.point.y, hit.point.z) !== v.place) {
              continue
            }
            if (wet.has(f.at(hit.point.x, hit.point.y))) {
              lake++
            } else {
              own++
            }
          }
        }
        // A lake belongs to it, as long as there is as much land.
        if ((own + Math.min(own, lake)) / all < 0.3) {
          no('biome not in its picture', v.id, own / all, lake / all, far)
        }
      }
      // Down in a street there are houses, on both sides if any street of the part has that, and somebody or something at the kerb.
      if (v.id === 'street') {
        const w = window.__city.world
        const flat = Math.hypot(dir.x, dir.y),
          d = [dir.x / flat, dir.y / flat]
        const to = (x, y) => [(x - eye.x) * d[0] + (y - eye.y) * d[1], (y - eye.y) * d[0] - (x - eye.x) * d[1]]
        const houses = [0, 0]
        for (const q of t.spots) {
          if (!q.bracket && ['office', 'shop', 'home'].includes(q.kind) && Math.abs(q.z - eye.z + 1.5) < 2) {
            const [a, s] = to(q.x, q.y)
            if (a > -1 && a < 20 && Math.abs(s) - q.r < 5.5) {
              houses[s > 0 ? 0 : 1]++
            }
          }
        }
        let life = 0
        const see = (x, y, z) => {
          const [a, s] = to(x, y)
          if (Math.abs(z - eye.z + 1.5) < 1 && a > 1 && a < 22 && Math.abs(s) < a * 0.5) {
            life++
          }
        }
        for (const q of w.towns) {
          for (const o of q.sim.feet.list) {
            if (!o.gone) {
              const p = q.position(q.sim.people[o.id], 1, eye.clone())
              see(p.x, p.y, p.z)
            }
          }
          for (const k of q.sim.cars.list) {
            if (k.state !== 'off') {
              see(k.x, k.y, k.z)
            }
          }
        }
        // Three towers fill a street.
        if (houses[0] + houses[1] < 3 || life < 4) {
          no('dull street', houses.join('+'), life)
        }
        continue
      }
      // Things nearer than half way that hide more than a sixth of the picture between them.
      if (v.id === 'part') {
        continue
      }
      let hid = 0
      const { big } = t.kit
      for (let i = 0; i < big.length; i += 4) {
        const [x, y, z_, r] = [big[i] - eye.x, big[i + 1] - eye.y, big[i + 2] - eye.z, big[i + 3]]
        const along = x * dir.x + y * dir.y + z_ * dir.z
        if (along < 0.2 || along > far * 0.5) {
          continue
        }
        const off = Math.sqrt(Math.max(0, x * x + y * y + z_ * z_ - along * along))
        if (off / along < ty * 1.2 + (r * 0.5) / along) {
          hid += ((r * 0.7) / along / ty) ** 2 * 0.45
        }
      }
      if (hid > 0.17) {
        no('something in front', v.id, hid)
      }
    }
  }
  // Every biome has what grows and lies about there, and nothing of its own stands far outside it.
  if (b?.zones?.length) {
    rule('biome without its own models', 'model of another biome')
    for (const q of new Set(
      b.zones.filter((o) => o.share >= 0.03 && o.biome !== 'downtown' && o.id !== b.cave).map((o) => o.biome),
    )) {
      const n = (...rows) => window.__named.filter((o) => o[7] === q && rows.includes(o[8])).length
      if (!n('trees', 'rocks')) {
        no('biome without its own models', q, n('plants', 'props'), n('houses'))
      }
    }
    for (const [name, on, x, y, z, , , biome] of window.__named) {
      if (
        biome !== 'glow' &&
        on !== 'cliff' &&
        ![
          [0, 0],
          [2, 0],
          [-2, 0],
          [0, 2],
          [0, -2],
        ].some(([u, v]) => {
          const s = b.shares(x + u, y + v, Math.min(z, f.heightAt(x, y)))
          return b.zones.some((o, i) => o.biome === biome && s[i] > 0)
        })
      ) {
        no('model of another biome', name, biome, b.at(x, y, z), x, y, z)
      }
    }
  }
  // ---- no water that is narrower than a boat
  rule('sliver of water')
  {
    const disc = (r) => {
      const o = []
      const n = Math.floor(r / f.c)
      for (let j = -n; j <= n; j++) {
        for (let i = -n; i <= n; i++) {
          if (i * i + j * j <= n * n) {
            o.push(i + f.nx * j)
          }
        }
      }
      return o
    }
    const [boat, turn] = [disc(0.5), disc(1)]
    for (const w of t.waters) {
      const wet = new Set(w.cells)
      const wide = new Set()
      for (const n of w.cells) {
        if (boat.every((d) => wet.has(n + d))) {
          for (const d of turn) {
            wide.add(n + d)
          }
        }
      }
      const left = new Set(w.cells.filter((n) => !wide.has(n)))
      while (left.size > 0) {
        const [s] = left
        const all = [s]
        left.delete(s)
        for (let q = 0; q < all.length; q++) {
          for (const d of [1, -1, f.nx, -f.nx]) {
            if (left.delete(all[q] + d)) {
              all.push(all[q] + d)
            }
          }
        }
        // Between a quay and a hole of the part's own it is as narrow as the part is. A river chose its way.
        if (!w.river && all.some((n) => [1, -1, f.nx, -f.nx].some((d) => f.height[n + d] < w.z - 4))) {
          continue
        }
        if (all.length * f.c * f.c > 0.8) {
          no('sliver of water', f.px(s % f.nx), f.py(Math.floor(s / f.nx)), w.z, all.length * f.c * f.c)
        }
      }
    }
  }
  if (onlyLand) {
    return {
      bad,
      has: {
        biomes: b.zones.map((q) => `${q.biome}:${Math.round(q.share * 100)}`).join(','),
        places: places
          .filter((v) => v.id === v.place)
          .map((v) => `${v.id}${places.filter((q) => q.place === v.id).length}`)
          .join(','),
      },
    }
  }

  // ---- polygons
  const sat = (p, q, slack) => {
    for (const poly of [p, q]) {
      for (let i = 0; i < poly.length; i++) {
        const [ax, ay] = poly[i]
        const [bx, by] = poly[(i + 1) % poly.length]
        const l = hyp(bx - ax, by - ay)
        if (l < 1e-6) {
          continue
        }
        const [nx, ny] = [(by - ay) / l, -(bx - ax) / l]
        let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity]
        for (const [x, y] of p) {
          const v = x * nx + y * ny
          a0 = Math.min(a0, v)
          a1 = Math.max(a1, v)
        }
        for (const [x, y] of q) {
          const v = x * nx + y * ny
          b0 = Math.min(b0, v)
          b1 = Math.max(b1, v)
        }
        if (a1 < b0 + slack || b1 < a0 + slack) {
          return false
        }
      }
    }
    return true
  }
  const hash = (c = 4) => {
    const m = new Map()
    return {
      add(x0, y0, x1, y1, v) {
        for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) {
          for (let j = Math.floor(y0 / c); j <= Math.floor(y1 / c); j++) {
            const k = `${i},${j}`
            if (m.has(k)) {
              m.get(k).push(v)
            } else {
              m.set(k, [v])
            }
          }
        }
      },
      near(x0, y0, x1, y1) {
        const s = new Set()
        for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) {
          for (let j = Math.floor(y0 / c); j <= Math.floor(y1 / c); j++) {
            for (const v of m.get(`${i},${j}`) ?? []) {
              s.add(v)
            }
          }
        }
        return s
      },
    }
  }
  const box = (p, r = 0) => [
    Math.min(...p.map((q) => q[0])) - r,
    Math.min(...p.map((q) => q[1])) - r,
    Math.max(...p.map((q) => q[0])) + r,
    Math.max(...p.map((q) => q[1])) + r,
  ]
  const toPoly = (x, y, poly) => {
    let hit = false
    let d = Infinity
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, ay] = poly[i]
      const [bx, by] = poly[j]
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
        hit = !hit
      }
      const l = (bx - ax) ** 2 + (by - ay) ** 2 || 1e-9
      const u = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l))
      d = Math.min(d, hyp(ax + (bx - ax) * u - x, ay + (by - ay) * u - y))
    }
    return hit ? -d : d
  }

  // ---- what was really drawn: every solid part, by the object it belongs to
  const SOFT = new Set(['pool', 'leaf', 'oak', 'poplar', 'fir', 'palm', 'tuft', 'bloom', 'plant'])
  const drawn = new Map()
  for (const [shape, bin] of Object.entries(t.kit.bins)) {
    if (SOFT.has(shape)) {
      continue
    }
    for (let i = 0; i < bin.b.length / 4; i++) {
      const key = `${bin.b[i * 4].toFixed(3)},${bin.b[i * 4 + 1].toFixed(3)},${bin.b[i * 4 + 2].toFixed(2)}`
      const o = drawn.get(key) ?? { house: null, parts: [] }
      drawn.set(key, o)
      const m = bin.m.slice(i * 16, i * 16 + 16)
      if (shape === 'house' || shape === 'drum') {
        const v = hyp(m[0], m[1]) * hyp(m[4], m[5])
        if (!o.house || v > o.v) {
          o.house = m
          o.v = v
        }
      }
      o.parts.push(m)
    }
  }
  /** The box round all of a building's parts, square to its biggest one. */
  const hull = (o) => {
    const m = o.house
    const l = hyp(m[0], m[1])
    const [ux, uy] = [m[0] / l, m[1] / l]
    let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const q of o.parts) {
      for (const [i, j] of [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.5, 0.5],
        [-0.5, 0.5],
      ]) {
        for (const k of [0, 1]) {
          const x = q[12] + q[0] * i + q[4] * j + q[8] * k
          const y = q[13] + q[1] * i + q[5] * j + q[9] * k
          const [a, b] = [x * ux + y * uy, -x * uy + y * ux]
          a0 = Math.min(a0, a)
          a1 = Math.max(a1, a)
          b0 = Math.min(b0, b)
          b1 = Math.max(b1, b)
        }
      }
    }
    return [
      [a0, b0],
      [a1, b0],
      [a1, b1],
      [a0, b1],
    ].map(([a, b]) => [a * ux - b * uy, a * uy + b * ux])
  }
  // ---- does everything hang together? Whatever touches nothing that touches the part is floating.
  rule('floating plant', 'floating prop')
  {
    const world = window.__city.world
    const ray = window.__city.raycast
    const V = world.part.min.constructor
    const items = []
    const cells = new Map()
    const C = 1.6
    // Paving, lawns and decks count as ground: how high they lie, by the quarter.
    const floor = new Map()
    const P = t.plates.pos
    const hills = t.land.sheets.flatMap((q) => {
      const o = []
      for (const i of q.index) {
        o.push(q.pos[i * 3], q.pos[i * 3 + 1], q.pos[i * 3 + 2])
      }
      return o
    })
    for (const S of [P, hills]) {
      for (let i = 0; i < S.length; i += 9) {
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = S.slice(i, i + 9)
        const n = Math.max(
          1,
          Math.ceil(Math.max(hyp(bx - ax, by - ay), hyp(cx - ax, cy - ay), hyp(cx - bx, cy - by)) / 0.2),
        )
        for (let u = 0; u <= n; u++) {
          for (let v = 0; v <= n - u; v++) {
            const [q, w] = [u / n, v / n]
            const key =
              Math.floor((ax + (bx - ax) * q + (cx - ax) * w) * 4) * 65536 +
              Math.floor((ay + (by - ay) * q + (cy - ay) * w) * 4)
            const z = az + (bz - az) * q + (cz - az) * w
            const l = floor.get(key)
            if (!l) {
              floor.set(key, [z])
            } else if (l.every((o) => Math.abs(o - z) > 0.05)) {
              l.push(z)
            }
          }
        }
      }
    }
    const water = t.land.ponds
      .map((p) => ({
        l: (
          t.waters.find((w) => w.center?.[0] === p.x && w.center[1] === p.y) ??
          t.moats.find((w) => w.z === p.z && toPoly(p.x, p.y, w.loops[0]) < 0)
        )?.loops[0],
        p,
      }))
      .filter((w) => w.l)
    const laid = (it) => {
      // A lily lies on the water.
      if (
        it.r[2] < 0.12 &&
        water.some(
          ({ l, p }) =>
            Math.abs(p.z - it.c[2]) < 0.08 &&
            hyp(p.x - it.c[0], p.y - it.c[1]) < p.r * p.long * 1.4 &&
            toPoly(it.c[0], it.c[1], l) < 0,
        )
      ) {
        return true
      }
      // Slag swims on lava, as long as it is in it.
      if (
        t.land.lava.some(
          (p) => it.c[2] - it.r[2] < p.z + 0.02 && it.c[2] + it.r[2] > p.z && hyp(p.x - it.c[0], p.y - it.c[1]) < p.r,
        )
      ) {
        return true
      }
      // On the hills, or a little way into them.
      const g = t.land.at(it.c[0], it.c[1])
      if (g > it.c[2] - it.r[2] - 0.06 && g < it.c[2] + it.r[2] + 1.2) {
        return true
      }
      for (const [u, v] of [
        [0, 0],
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const [x, y] = [it.c[0] + it.a[0][0] * u + it.a[1][0] * v, it.c[1] + it.a[0][1] * u + it.a[1][1] * v]
        if (
          (floor.get(Math.floor(x * 4) * 65536 + Math.floor(y * 4)) ?? []).some(
            (z) => z > it.c[2] - it.r[2] - 0.1 && z < it.c[2] + it.r[2] + 0.1,
          )
        ) {
          return true
        }
      }
      return false
    }
    for (const [shape, bin] of Object.entries(t.kit.bins)) {
      if (shape === 'pool') {
        continue
      }
      const soft = SOFT.has(shape)
      for (let i = 0; i < bin.b.length / 4; i++) {
        const m = bin.m.slice(i * 16, i * 16 + 16)
        // Half axes and middle of its box; a crown is rounder than its box.
        const q = soft ? 0.42 : 0.5
        const a = [
          [m[0] * q, m[1] * q, m[2] * q],
          [m[4] * q, m[5] * q, m[6] * q],
          [m[8] * 0.5, m[9] * 0.5, m[10] * 0.5],
        ]
        const up = shape === 'ball' || shape === 'globe' ? 0 : 0.5
        const c = [m[12] + m[8] * up, m[13] + m[9] * up, m[14] + m[10] * up]
        const r = [0, 1, 2].map((k) => Math.abs(a[0][k]) + Math.abs(a[1][k]) + Math.abs(a[2][k]) + 0.03)
        const it = {
          shape,
          soft,
          a,
          c,
          r,
          root: items.length,
          down: false,
          base: [bin.b[i * 4], bin.b[i * 4 + 1], bin.b[i * 4 + 2]],
          paint: bin.c.slice(i * 3, i * 3 + 3),
        }
        const h = f.heightAt(c[0], c[1])
        it.down = (c[2] - r[2] < h + 0.15 && c[2] + r[2] > h - 0.6) || laid(it)
        const id = items.push(it) - 1
        const [x0, x1, y0, y1, z0, z1] = [0, 1, 2].flatMap((k) => [
          Math.floor((c[k] - r[k]) / C),
          Math.floor((c[k] + r[k]) / C),
        ])
        for (let x = x0; x <= x1; x++) {
          for (let y = y0; y <= y1; y++) {
            for (let z = z0; z <= z1; z++) {
              const key = (x + 2048) * 16777216 + (y + 2048) * 4096 + z + 2048
              const l = cells.get(key)
              if (l) {
                l.push(id)
              } else {
                cells.set(key, [id])
              }
            }
          }
        }
      }
    }
    // People hold what they hold, and wear what they wear.
    for (const q of t.kit.folk ?? []) {
      const k = q.size
      const [c, a] = [
        [q.x, q.y, q.z + 0.18 * k],
        [
          [0.1 * k, 0, 0],
          [0, 0.1 * k, 0],
          [0, 0, 0.22 * k],
        ],
      ]
      const r = [0.13 * k, 0.13 * k, 0.25 * k]
      const id =
        items.push({
          shape: 'person',
          soft: false,
          a,
          c,
          r,
          root: items.length,
          down: true,
          base: [q.x, q.y, q.z],
          paint: [1, 1, 1],
        }) - 1
      const [x0, x1, y0, y1, z0, z1] = [0, 1, 2].flatMap((n) => [
        Math.floor((c[n] - r[n]) / C),
        Math.floor((c[n] + r[n]) / C),
      ])
      for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
          for (let z = z0; z <= z1; z++) {
            const key = (x + 2048) * 16777216 + (y + 2048) * 4096 + z + 2048
            const l = cells.get(key)
            if (l) {
              l.push(id)
            } else {
              cells.set(key, [id])
            }
          }
        }
      }
    }
    const top = (i) => {
      while (items[i].root !== i) {
        items[i].root = items[items[i].root].root
        i = items[i].root
      }
      return i
    }
    const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]
    const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
    const touch = (p, q) => {
      const d = [q.c[0] - p.c[0], q.c[1] - p.c[1], q.c[2] - p.c[2]]
      for (let k = 0; k < 3; k++) {
        if (Math.abs(d[k]) > p.r[k] + q.r[k]) {
          return false
        }
      }
      const apart = (n) => {
        const l = Math.hypot(...n)
        if (l < 1e-9) {
          return false
        }
        let s = 0.03 * l
        for (const v of [...p.a, ...q.a]) {
          s += Math.abs(dot(v, n))
        }
        return Math.abs(dot(d, n)) > s
      }
      for (const v of [
        cross(p.a[0], p.a[1]),
        cross(p.a[1], p.a[2]),
        cross(p.a[0], p.a[2]),
        cross(q.a[0], q.a[1]),
        cross(q.a[1], q.a[2]),
        cross(q.a[0], q.a[2]),
      ]) {
        if (apart(v)) {
          return false
        }
      }
      for (const u of p.a) {
        for (const v of q.a) {
          if (apart(cross(u, v))) {
            return false
          }
        }
      }
      return true
    }
    for (const l of cells.values()) {
      for (let i = 1; i < l.length; i++) {
        for (let j = 0; j < i; j++) {
          const [a, b] = [top(l[i]), top(l[j])]
          if (a !== b && !(items[a].down && items[b].down) && touch(items[l[i]], items[l[j]])) {
            items[a].root = b
            items[b].down ||= items[a].down
          }
        }
      }
    }
    const groups = new Map()
    items.forEach((it, i) => {
      const r = top(i)
      if (!items[r].down) {
        const g = groups.get(r)
        if (g) {
          g.push(it)
        } else {
          groups.set(r, [it])
        }
      }
    })
    const seg = (a, b) => {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const l = Math.hypot(...d) || 1e-6
      return !!ray(world.part, new V(...a), new V(d[0] / l, d[1] / l, d[2] / l), l)
    }
    for (const g of groups.values()) {
      const held = g.some((it) => {
        const { a, c } = it
        const more = a.map((v) => 1 + 0.12 / (Math.hypot(...v) || 1))
        const at = (u, v, w) =>
          [0, 1, 2].map((k) => c[k] + a[0][k] * u * more[0] + a[1][k] * v * more[1] + a[2][k] * w * more[2])
        const lines = [
          [at(-1, 0, 0), at(1, 0, 0)],
          [at(0, -1, 0), at(0, 1, 0)],
          [at(0, 0, -1), at(0, 0, 1)],
        ]
        for (const u of [-1, 1]) {
          for (const v of [-1, 1]) {
            lines.push([at(u, v, -1), at(u, v, 1)], [at(u, -1, v), at(u, 1, v)], [at(-1, u, v), at(1, u, v)])
          }
        }
        return lines.some(([p, q]) => seg(p, q) || seg(q, p))
      })
      if (held) {
        continue
      }
      // Bridges and big trees are drawn apart from the rest, and ivy or rungs hold on to those.
      if (
        g.every((q) =>
          (t.bridges ?? []).some((b) => {
            const [dx, dy] = [b.b[0] - b.a[0], b.b[1] - b.a[1]]
            const k = Math.min(1, Math.max(0, ((q.c[0] - b.a[0]) * dx + (q.c[1] - b.a[1]) * dy) / (dx * dx + dy * dy)))
            return (
              hyp(b.a[0] + dx * k - q.c[0], b.a[1] + dy * k - q.c[1]) < b.half + 0.5 &&
              q.c[2] < b.a[2] + b.top + 1 &&
              q.c[2] > b.a[2] - b.deep - 1
            )
          }),
        )
      ) {
        continue
      }
      if (
        window.__named.some(
          (n) =>
            (n[8] === 'trees' || /tree/i.test(n[0])) &&
            g.every(
              (q) => hyp(n[2] - q.c[0], n[3] - q.c[1]) < n[5] && q.c[2] > n[4] - 0.2 && q.c[2] < n[4] + n[6] + 0.2,
            ),
        )
      ) {
        continue
      }
      const it = g.reduce((p, q) => (q.r[2] > p.r[2] ? q : p))
      const [name] = model(it.c)
      if (
        window.__named.some(
          (q) =>
            FLIES.test(q[0]) &&
            hyp(q[2] - it.c[0], q[3] - it.c[1]) < q[5] + 0.6 &&
            Math.abs(it.c[2] - q[4] - q[6] / 2) < q[6] / 2 + 1,
        )
      ) {
        continue
      }
      // How far off anything it is.
      let gap = 9
      for (const q of g) {
        for (const d of [
          [1, 0, 0],
          [-1, 0, 0],
          [0, 1, 0],
          [0, -1, 0],
          [0, 0, 1],
          [0, 0, -1],
        ]) {
          const hit = ray(world.part, new V(...q.c), new V(...d), 9)
          if (hit) {
            gap = Math.min(gap, hit.distance - Math.abs(q.r[0] * d[0] + q.r[1] * d[1] + q.r[2] * d[2]))
          }
        }
      }
      no(
        g.every((q) => q.soft) ? 'floating plant' : 'floating prop',
        it.shape,
        g.length,
        ...it.c,
        gap,
        ...it.r.map((v) => v * 2),
        ...it.c.map((v, k) => v - it.base[k]),
        window.__city.hex(it.paint),
        name,
      )
    }
  }

  // ---- water runs down and stays between its banks, and the hills keep off the paths
  rule('stands in a lake', 'stream runs uphill', 'stream leaves its bed', 'lake runs over', 'country over a path')
  {
    const { land } = t
    for (const q of land.streams) {
      for (let i = 1; i < q.path.length; i++) {
        if (q.path[i][2] > q.path[i - 1][2] + 1e-6) {
          no('stream runs uphill', ...q.path[i])
          break
        }
      }
      for (let i = 2; i < q.path.length - 3; i++) {
        const [a, b] = [q.path[i - 1], q.path[i + 1]]
        const l = hyp(b[0] - a[0], b[1] - a[1]) || 1
        const w = q.half[i] + 0.22
        const [x, y, z] = q.path[i]
        // Where it falls it is as steep across as along.
        const drop = ((a[2] - b[2]) / l) * 0.35
        const low = [-1, 1]
          .map((s) => [x - ((b[1] - a[1]) / l) * w * s, y + ((b[0] - a[0]) / l) * w * s])
          .find(
            ([u, v]) =>
              !(land.at(u, v) > z - 0.05 - drop) &&
              !land.ponds.some((p) => hyp(p.x - u, p.y - v) < p.r * p.long * 1.3 + 0.4),
          )
        if (low) {
          no('stream leaves its bed', x, y, z, land.at(...low) - z)
          break
        }
      }
    }
    const inWater = (p, x, y) => {
      const [dx, dy] = [x - p.x, y - p.y]
      const [c, s] = [Math.cos(p.turn), Math.sin(p.turn)]
      const [u, v] = [(dx * c + dy * s) / p.long, -dx * s + dy * c]
      const a = Math.atan2(v, u)
      const on = p.wall ? dx * p.wall.x + dy * p.wall.y : -1
      return (
        Math.hypot(u, v) <
          p.r *
            (1 +
              0.12 * Math.sin(2 * a + p.seed) +
              0.08 * Math.sin(3 * a + p.seed * 2.3) +
              0.045 * Math.sin(5 * a + p.seed * 4.1)) -
            0.1 ||
        (on > 0 && on < p.wall.far - 0.1 && Math.abs(dy * p.wall.x - dx * p.wall.y) < p.wall.half - 0.1)
      )
    }
    // Lilies, reeds, stones and jetties belong in the water. Trunks, lamps and houses do not; only mangroves in a swamp. What a willow hangs over it does not stand in it.
    for (const [shape, bin] of Object.entries(t.kit.bins)) {
      if (!['pool', 'rock', 'tuft', 'bloom'].includes(shape)) {
        for (let i = 0; i < bin.m.length; i += 16) {
          if (shape === 'plant' && window.__wet[bin.s[i / 4]]) {
            continue
          }
          const [x, y, z] = [bin.m[i + 12], bin.m[i + 13], bin.m[i + 14]]
          const tall = Math.abs(bin.m[i + 10])
          const p = land.ponds.find(
            (q) =>
              q.kind !== 'pond' &&
              z > q.z - 0.6 &&
              z < q.z + 0.12 &&
              z + tall > q.z + 0.3 &&
              hyp(q.x - x, q.y - y) < q.r * q.long * 1.4 + 1,
          )
          if (!p) {
            continue
          }
          if (inWater(p, x, y)) {
            const q = model([x, y, z])
            const [name, on] = q
            // A ladder with one foot in it is all right, as long as the tree is on land.
            if (on !== 'water' && on !== 'shore' && (name === '?' || inWater(p, q[2], q[3]))) {
              no('stands in a lake', shape, x, y, z, tall, p.kind, name)
            }
          }
        }
      }
    }
    // Where a pool meets a wall the ground stops a little short of it: there has to be a stone in the gap, and the wall right behind.
    const stones = t.kit.bins.rock?.m ?? []
    const shut = (p, u, v) => {
      if (!p.wall || ![0.5, 1].some((e) => f.heightAt(u + p.wall.x * e, v + p.wall.y * e) > p.z + 0.5)) {
        return false
      }
      for (let i = 0; i < stones.length; i += 16) {
        if (hyp(stones[i + 12] - u, stones[i + 13] - v) < 0.5 && Math.abs(stones[i + 14] - p.z) < 0.5) {
          return true
        }
      }
      return false
    }
    for (const p of land.ponds) {
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2
        let d = 0
        while (d < p.r * p.long * 1.5 && land.at(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d) < p.z) {
          d += 0.05
        }
        const z = land.at(p.x + Math.cos(a) * (d + 0.05), p.y + Math.sin(a) * (d + 0.05))
        // At a wall the wall holds it.
        const [u, v] = [p.x + Math.cos(a) * d, p.y + Math.sin(a) * d]
        if (
          !(z > p.z - 0.02) &&
          !land.ponds.some(
            (q) => q !== p && Math.abs(q.z - p.z) < 0.01 && hyp(q.x - u, q.y - v) < q.r * q.long * 1.4,
          ) &&
          !land.streams.some((q) => q.path.some((o) => hyp(o[0] - u, o[1] - v) < 0.9)) &&
          ![0.4, 0.8, 1.1].some(
            (e) => f.heightAt(p.x + Math.cos(a) * (d + e), p.y + Math.sin(a) * (d + e)) > p.z + 0.5,
          ) &&
          !shut(p, u, v)
        ) {
          no('lake runs over', p.kind, p.x, p.y, p.z, a, d, z - p.z)
          break
        }
      }
    }
    for (const [kind, list] of [
      ['walk', map?.walks ?? []],
      ['lane', map?.lanes ?? []],
      ['track', map?.rails ?? []],
    ]) {
      for (const r of list) {
        if (r.tunnel || !r.path || map.roads?.some((q) => q.id === r.road && q.tunnel)) {
          continue
        }
        const { pts } = r.path
        hunt: for (let i = 1; i < pts.length; i++) {
          const [a, b] = [pts[i - 1], pts[i]]
          const n = Math.max(1, Math.ceil(hyp(b[0] - a[0], b[1] - a[1]) / 0.3))
          for (let k = 0; k < n; k++) {
            const [x, y, z] = [0, 1, 2].map((v) => a[v] + ((b[v] - a[v]) * k) / n)
            const up = land.at(x, y) - z
            if (up > 0.03 && up < 2.5) {
              no('country over a path', kind, r.kind ?? '', x, y, z, up)
              break hunt
            }
          }
        }
      }
    }
  }

  const solid = []
  for (const s of t.spots) {
    if (!['home', 'office', 'shop', 'landmark'].includes(s.kind) || s.bracket) {
      continue
    }
    const o = drawn.get(`${s.x.toFixed(3)},${s.y.toFixed(3)},${s.z.toFixed(2)}`)
    if (o?.house) {
      solid.push({ name: s.name, poly: hull(o), z: s.z, x: s.x, y: s.y })
    }
  }
  const stand = hash()
  solid.forEach((b, i) => stand.add(...box(b.poly), i))
  // ---- nothing big stands on or across water, unless it is meant to: a wonder, a house, a stone nobody could roll away, a trunk
  rule('stands across water')
  {
    const meant = /Bridge|Bowl|Fair|Aerospace|Temple|Springs|Lake|River|Reservoir|Harbor|Falls|Mill|Pier/
    /** How far a point is from the nearest water that lies at its feet; below 0 in it. */
    const sheets = t.waters.concat(t.moats).map((w) => ({ z: w.z, loops: w.loops, box: box(w.loops.flat()) }))
    const dry = (x, y, z, far) => {
      let d = far
      for (const w of sheets) {
        if (
          Math.abs(w.z - z) > 1 ||
          x < w.box[0] - far ||
          y < w.box[1] - far ||
          x > w.box[2] + far ||
          y > w.box[3] + far
        ) {
          continue
        }
        // In it is in an odd number of its loops.
        const all = w.loops.map((l) => toPoly(x, y, l))
        const near = Math.min(...all.map(Math.abs))
        d = Math.min(d, all.filter((v) => v < 0).length % 2 ? -near : near)
      }
      for (const q of t.land.streams) {
        q.path.forEach((p, i) => {
          if (Math.abs(p[2] - z) < 1) {
            d = Math.min(d, hyp(p[0] - x, p[1] - y) - q.half[i])
          }
        })
      }
      return d
    }
    for (const [name, on, x, y, z, r, h, , row] of window.__named) {
      if (
        on === 'water' ||
        on === 'shore' ||
        on === 'cliff' ||
        on === 'under' ||
        !(row === 'wonders' || row === 'houses' || (row === 'rocks' && r > 0.8) || (row === 'trees' && h > 1.5))
      ) {
        continue
      }
      // A tree stands on its trunk, a stone on most of itself.
      const foot = row === 'trees' ? 0.12 : row === 'rocks' ? r * 0.6 : r * 0.8
      const d = dry(x, y, z, 12)
      if (d < foot - 0.05) {
        no('stands across water', row, name, x, y, z, foot - d)
      }
    }
    for (const b of solid) {
      if (!meant.test(b.name ?? '')) {
        for (const q of t.land.streams) {
          if (q.path.some((p, i) => Math.abs(p[2] - b.z) < 1 && toPoly(p[0], p[1], b.poly) < q.half[i] - 0.05)) {
            no('stands across water', 'building', b.name, b.x, b.y, b.z)
            break
          }
        }
      }
    }
  }

  rule('buildings overlap', 'building on road', 'building on pavement', 'building in water', 'building in wall')
  solid.forEach((b, i) => {
    for (const j of stand.near(...box(b.poly))) {
      if (j > i && Math.abs(solid[j].z - b.z) < 1 && sat(b.poly, solid[j].poly, 0.03)) {
        no('buildings overlap', b.name, solid[j].name, b.x, b.y)
      }
    }
  })
  const wet = t.waters
    .flatMap((w) => w.loops.map((l) => ({ l, z: w.z })))
    .concat(t.moats.flatMap((w) => w.loops.map((l) => ({ l, z: w.z }))))
  for (const b of solid) {
    if (/Bridge|Bowl|Fair|Aerospace|Temple|Springs|Lake|River|Reservoir/.test(b.name ?? '')) {
      continue
    }
    for (const w of wet) {
      if (Math.abs(w.z - b.z) < 1.5 && b.poly.some(([x, y]) => toPoly(x, y, w.l) < -0.03)) {
        const holes = wet.some((v) => v !== w && v.z === w.z && b.poly.every(([x, y]) => toPoly(x, y, v.l) < 0))
        if (!holes) {
          no('building in water', b.name, b.x, b.y)
        }
      }
    }
    for (const [x, y] of b.poly) {
      const [px, py] = [x + (b.x - x) * 0.12, y + (b.y - y) * 0.12]
      if (f.heightAt(px, py) > b.z + 0.5) {
        no('building in wall', b.name, b.x, b.y)
        break
      }
    }
  }
  const strip = (pts, half, key, own, tag) => {
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]]
      const l = hyp(b[0] - a[0], b[1] - a[1])
      if (l < 1e-6) {
        continue
      }
      const [nx, ny] = [((b[1] - a[1]) / l) * half, (-(b[0] - a[0]) / l) * half]
      const quad = [
        [a[0] + nx, a[1] + ny],
        [b[0] + nx, b[1] + ny],
        [b[0] - nx, b[1] - ny],
        [a[0] - nx, a[1] - ny],
      ]
      for (const j of stand.near(...box(quad))) {
        const s = solid[j]
        if (Math.abs(s.z - (a[2] ?? s.z)) < 0.7 && !own.has(j) && sat(quad, s.poly, 0.02)) {
          own.add(j)
          no(key, s.name, s.x, s.y, tag)
        }
      }
    }
  }

  rule(
    'junctions too close',
    'sharp junctions',
    'more than 4 arms',
    'stub streets',
    'bend too tight',
    'too steep',
    'crossings not square',
  )
  if (!map) {
    // ---- the old net
    const net = t.net
    const on = new Set()
    for (const e of net.edges) {
      strip(
        e.path.map(([x, y], i) => [x, y, e.zs[i]]),
        e.half - 0.02,
        'building on road',
        on,
      )
    }
    const joints = net.nodes.filter((n) => n.degree > 2)
    joints.forEach((a, i) =>
      joints.slice(i + 1).forEach((b) => {
        if (Math.abs(a.z - b.z) < 0.5 && hyp(a.x - b.x, a.y - b.y) < 38 * M) {
          no('junctions too close', a.x, a.y, hyp(a.x - b.x, a.y - b.y) / M)
        }
      }),
    )
    for (const n of joints) {
      if (n.degree > 4) {
        no('more than 4 arms', n.x, n.y, n.degree)
      }
      const g = n.out
        .map((l) => {
          const e = l.edge
          const p = l.from === e.a ? e.path : [...e.path].reverse()
          const q = p[Math.min(4, p.length - 1)]
          return Math.atan2(q[1] - p[0][1], q[0] - p[0][0])
        })
        .sort((a, b) => a - b)
      if (g.some((a, i) => (g[(i + 1) % g.length] - a + 6.2832) % 6.2832 < 1.03)) {
        no('sharp junctions', n.x, n.y)
      }
    }
    for (const e of net.edges) {
      const roads = Math.min(net.nodes[e.a].degree, net.nodes[e.b].degree)
      if (e.length < 12 * M || (roads === 1 && e.length < 30 * M)) {
        no('stub streets', e.path[0][0], e.path[0][1], e.length / M)
      }
      let [tight, steep] = [false, 0]
      for (let i = 2; i < e.path.length - 2; i++) {
        const [a, b, c] = [e.path[i - 2], e.path[i], e.path[i + 2]]
        const [u, v] = [Math.atan2(b[1] - a[1], b[0] - a[0]), Math.atan2(c[1] - b[1], c[0] - b[0])]
        const turn = Math.abs(((v - u + 9.4248) % 6.2832) - 3.1416)
        if (turn > 0.05 && hyp(c[0] - a[0], c[1] - a[1]) / 2 / turn < 7 * M) {
          tight = true
        }
        steep = Math.max(
          steep,
          Math.abs(e.zs[i + 2] - e.zs[i - 2]) / (hyp(b[0] - a[0], b[1] - a[1]) + hyp(c[0] - b[0], c[1] - b[1])),
        )
      }
      if (tight) {
        no('bend too tight', e.path[0][0], e.path[0][1])
      }
      if (steep > 0.145) {
        no('too steep', e.name, steep)
      }
      // A zebra was painted 0.98 from every node, square to the first bit of road, whatever the junction looked like.
      for (const [node, p] of [
        [e.a, e.path],
        [e.b, [...e.path].reverse()],
      ]) {
        if (net.nodes[node].degree > 2 && e.length > 3) {
          const q = p[Math.min(3, p.length - 1)]
          const a = Math.atan2(q[1] - p[0][1], q[0] - p[0][0])
          if (
            net.nodes[node].out.some((l) => {
              if (l.edge === e) {
                return false
              }
              const r = l.from === l.edge.a ? l.edge.path : [...l.edge.path].reverse()
              const v = r[Math.min(4, r.length - 1)]
              const d = Math.abs(((Math.atan2(v[1] - r[0][1], v[0] - r[0][0]) - a + 9.4248) % 6.2832) - 3.1416)
              return d < 1.03
            })
          ) {
            no('crossings not square', p[0][0], p[0][1])
          }
        }
      }
    }
    return {
      bad,
      has: { junctions: joints.length, streets: net.edges.length, buildings: solid.length, finds: t.finds.length },
    }
  }
  // ---- the map
  const at = (p, s) => {
    let i = 1
    while (i < p.at.length - 1 && p.at[i] < s) {
      i++
    }
    const [a, b] = [p.pts[i - 1], p.pts[i]]
    const u = Math.max(0, Math.min(1, (s - p.at[i - 1]) / (p.at[i] - p.at[i - 1] || 1)))
    const l = hyp(b[0] - a[0], b[1] - a[1]) || 1e-6
    return {
      x: a[0] + (b[0] - a[0]) * u,
      y: a[1] + (b[1] - a[1]) * u,
      z: a[2] + (b[2] - a[2]) * u,
      dx: (b[0] - a[0]) / l,
      dy: (b[1] - a[1]) / l,
    }
  }
  const road = (l) => map.roads?.[l.road]
  const { lanes, junctions, walkNodes, walks } = map
  rule(
    'lane on a pavement',
    'building in the air',
    'dangling lanes',
    'lanes that do not meet',
    'conflicts not declared',
    'unsafe phases',
    'never green',
    'not reachable by car',
    'not reachable on foot',
    'walk ends in the air',
    'stairs without both ends',
    'doors without a path',
    'footprints overlap',
    'footprint too small',
    'building on rails',
    'parking blocked',
    'stops without a path',
    'road off the ground',
    'path off the ground',
    'crossing track without a crossing',
    'no finds',
    'lane too narrow',
  )
  if (!t.finds.length) {
    no('no finds')
  }
  // Streets, by their arms.
  const arms = new Map()
  for (const l of lanes) {
    if (l.kind === 'road' && l.junction >= 0) {
      const o = at(l.path, l.path.length)
      ;(arms.get(l.junction) ?? arms.set(l.junction, []).get(l.junction)).push({ l, a: Math.atan2(-o.dy, -o.dx) })
    }
  }
  const big = junctions.filter((j) => (arms.get(j.id)?.length ?? 0) > 2)
  big.forEach((a, i) =>
    big.slice(i + 1).forEach((b) => {
      if (Math.abs(a.z - b.z) < 0.5 && hyp(a.x - b.x, a.y - b.y) < 38 * M) {
        no('junctions too close', a.x, a.y, hyp(a.x - b.x, a.y - b.y) / M)
      }
    }),
  )
  for (const j of big) {
    const g = arms
      .get(j.id)
      .map((q) => q.a)
      .sort((a, b) => a - b)
    if (g.length > 5 || (g.length > 4 && j.control !== 'roundabout')) {
      no('more than 4 arms', j.x, j.y, g.length)
    }
    if (g.some((a, i) => (g[(i + 1) % g.length] - a + 6.2832) % 6.2832 < 1.03)) {
      no('sharp junctions', j.x, j.y)
    }
  }
  for (const l of lanes) {
    if (!l.next.length || !l.prev.length) {
      no('dangling lanes', l.id, l.path.pts[0][0], l.path.pts[0][1])
    }
    for (const n of l.next) {
      const [e, b] = [at(l.path, l.path.length), at(lanes[n].path, 0)]
      if (hyp(e.x - b.x, e.y - b.y) > 0.05 || Math.abs(e.z - b.z) > 0.05 || e.dx * b.dx + e.dy * b.dy < 0.97) {
        no('lanes that do not meet', l.id, n, e.x, e.y, hyp(e.x - b.x, e.y - b.y), e.dx * b.dx + e.dy * b.dy)
      }
      if (!lanes[n].prev.includes(l.id)) {
        no('dangling lanes', l.id, n)
      }
    }
    if (l.kind === 'road' && l.next.some((n) => lanes[n].turn === 'back') && l.path.length < 22 * M) {
      no('stub streets', l.path.pts[0][0], l.path.pts[0][1], l.path.length / M)
    }
    if (l.width < 2.7 * M) {
      no('lane too narrow', l.id, l.width / M)
    }
    let [tight, steep] = [Infinity, 0]
    const d = 0.3
    for (let s = d; s + d <= l.path.length; s += 0.15) {
      const [a, b, c] = [at(l.path, s - d), at(l.path, s), at(l.path, s + d)]
      const turn = Math.abs(
        ((Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x) + 9.4248) % 6.2832) - 3.1416,
      )
      if (turn > 0.02) {
        tight = Math.min(tight, d / turn)
      }
      steep = Math.max(steep, Math.abs(c.z - a.z) / (2 * d))
    }
    if (tight < (l.kind === 'turn' ? 4.8 : 8) * M) {
      no('bend too tight', l.kind, l.turn ?? '', l.path.pts[0][0], l.path.pts[0][1], tight / M)
    }
    if (steep > 0.145) {
      no('too steep', l.path.pts[0][0], l.path.pts[0][1], steep)
    }
    // On the ground, unless there is a tunnel or a bridge.
    const r = road(l)
    if (!r?.tunnel) {
      for (let s = 0; s < l.path.length; s += 0.4) {
        const o = at(l.path, s)
        const h = f.heightAt(o.x, o.y)
        if (h > o.z + 0.3 || (!r?.bridge && h < o.z - 0.35)) {
          no('road off the ground', o.x, o.y, o.z, h)
          break
        }
      }
    }
  }
  // Everybody can drive everywhere: forwards and back from one lane.
  if (lanes.length) {
    const reach = (key) => {
      const on = new Set([0])
      const queue = [0]
      for (let q = 0; q < queue.length; q++) {
        for (const n of lanes[queue[q]][key]) {
          if (!on.has(n)) {
            on.add(n)
            queue.push(n)
          }
        }
      }
      return on
    }
    const [a, b] = [reach('next'), reach('prev')]
    for (const l of lanes) {
      if (l.kind === 'road' && !(a.has(l.id) && b.has(l.id))) {
        no('not reachable by car', l.id, l.path.pts[0][0], l.path.pts[0][1])
      }
    }
  }
  for (const j of junctions) {
    const T = j.turns.map((q) => lanes[q])
    for (const a of T) {
      for (const c of a.conflicts) {
        const back = lanes[c.lane].conflicts.find((q) => q.lane === a.id)
        if (!back || back.yields === c.yields) {
          no('conflicts not declared', 'one-sided', a.id, c.lane)
        }
      }
    }
    if (j.control !== 'roundabout') {
      T.forEach((a, i) =>
        T.slice(i + 1).forEach((b) => {
          if (a.prev[0] === b.prev[0] || a.conflicts.some((c) => c.lane === b.id)) {
            return
          }
          for (let s = 0; s < a.path.length; s += 0.15) {
            const o = at(a.path, s)
            if (b.path.pts.some(([x, y]) => hyp(x - o.x, y - o.y) < 0.3)) {
              no('conflicts not declared', a.id, b.id, o.x, o.y)
              break
            }
          }
        }),
      )
    }
    if (j.control === 'signals') {
      const [ts, ws] = [new Set(), new Set()]
      for (const p of j.phases) {
        p.turns.forEach((q) => ts.add(q))
        p.walks.forEach((q) => ws.add(q))
        // Turning across the oncoming traffic on the same green is allowed: whoever turns gives way.
        for (const a of p.turns) {
          for (const b of p.turns) {
            if (lanes[a].turn !== 'left' && lanes[b].turn !== 'left' && lanes[a].conflicts.some((c) => c.lane === b)) {
              no('unsafe phases', j.id, a, b)
            }
          }
        }
        for (const w of p.walks) {
          for (const a of p.turns) {
            if ([...lanes[a].prev, ...lanes[a].next].some((l) => walks[w].lanes.includes(l))) {
              no('unsafe phases', j.id, 'walk', w, a)
            }
          }
        }
      }
      if (j.turns.some((q) => !ts.has(q)) || walks.some((w) => w.junction === j.id && !ws.has(w.id))) {
        no('never green', j.id)
      }
    }
  }
  // On foot.
  const part = new Int32Array(walkNodes.length).fill(-1)
  const size = []
  walkNodes.forEach((_, i) => {
    if (part[i] >= 0) {
      return
    }
    const all = [i]
    part[i] = size.length
    for (let q = 0; q < all.length; q++) {
      for (const l of walkNodes[all[q]].links) {
        for (const e of [walks[l].a, walks[l].b]) {
          if (part[e] < 0) {
            part[e] = size.length
            all.push(e)
          }
        }
      }
    }
    size.push(all)
  })
  const main = size.length ? size.reduce((a, b, i) => (b.length > size[a].length ? i : a), 0) : -1
  size.forEach((all, i) => {
    if (i !== main) {
      const n = walkNodes[all[0]]
      no('not reachable on foot', all.length, n.x, n.y, n.z)
    }
  })
  for (const w of walks) {
    const [a, b, p, q] = [walkNodes[w.a], walkNodes[w.b], w.path.pts[0], w.path.pts[w.path.pts.length - 1]]
    if (hyp(a.x - p[0], a.y - p[1], a.z - p[2]) > 0.05 || hyp(b.x - q[0], b.y - q[1], b.z - q[2]) > 0.05) {
      no('walk ends in the air', w.id, w.kind, a.x, a.y)
    }
    if (['stairs', 'lift', 'bridge'].includes(w.kind) && (a.links.length < 2 || b.links.length < 2)) {
      no('stairs without both ends', w.kind, a.x, a.y, a.z)
    }
    if (w.kind === 'crossing') {
      for (const l of w.lanes) {
        const c = lanes[l].crossings.find((c) => c.walk === w.id)
        if (!c) {
          no('crossings not square', 'lane does not know', w.id)
          continue
        }
        const o = at(lanes[l].path, (c.from + c.to) / 2)
        const n = hyp(q[0] - p[0], q[1] - p[1])
        if (Math.abs((o.dx * (q[0] - p[0]) + o.dy * (q[1] - p[1])) / n) > 0.12) {
          no('crossings not square', p[0], p[1])
          break
        }
      }
      continue
    }
    if (w.tunnel || w.hung || ['stairs', 'lift', 'bridge', 'platform'].includes(w.kind)) {
      continue
    }
    const over = map.roads?.find((r) => r.bridge && r.name === w.street)
    for (let s = 0; s <= w.path.length; s += 0.35) {
      const o = at(w.path, s)
      const h = f.heightAt(o.x, o.y)
      if (h > o.z + 0.4 || (h < o.z - 0.75 && !over)) {
        no('path off the ground', w.kind, o.x, o.y, o.z, h)
        break
      }
    }
  }
  for (const [a, b] of t.kit.steps ?? []) {
    for (const p of [a, b]) {
      if (
        !walkNodes.some(
          (n) => part[n.id] === main && Math.abs(n.z - p[2]) < 0.5 && hyp(n.x - p[0], n.y - p[1]) < 1.6,
        ) &&
        !walks.some(
          (w) =>
            part[w.a] === main &&
            w.path.pts.some((o) => Math.abs(o[2] - p[2]) < 0.6 && hyp(o[0] - p[0], o[1] - p[1]) < 1.6),
        )
      ) {
        no('stairs without both ends', 'drawn', p[0], p[1], p[2])
      }
    }
  }
  // Half a bus on either side of a lane, and nobody's pavement in it.
  const feet = hash()
  for (const w of walks) {
    if (w.kind === 'pavement' && !w.tunnel) {
      for (let s = 0; s <= w.path.length; s += 0.15) {
        const o = at(w.path, s)
        feet.add(o.x, o.y, o.x, o.y, [o.x, o.y, o.z, w.width / 2, w.id])
      }
    }
  }
  for (const l of lanes) {
    if (!road(l)?.tunnel) {
      const hit = l.path.pts
        .map(([x, y, z]) =>
          [...feet.near(x - 0.6, y - 0.6, x + 0.6, y + 0.6)].find(
            (q) => Math.abs(q[2] - z) < 0.5 && hyp(q[0] - x, q[1] - y) - q[3] < 0.13,
          ),
        )
        .find(Boolean)
      if (hit) {
        no('lane on a pavement', l.kind, l.turn ?? '', hit[0], hit[1], hit[4])
      }
    }
  }
  // Buildings by their outlines.
  const plots = hash()
  const B = map.buildings
  B.forEach((b, i) => plots.add(...box(b.footprint), i))
  for (const b of B) {
    if (!walks[b.door.link]?.hung) {
      for (const [cx, cy] of [
        b.footprint.reduce((q, p) => [q[0] + p[0] / b.footprint.length, q[1] + p[1] / b.footprint.length], [0, 0]),
      ]) {
        for (const [px, py] of b.footprint) {
          const [x, y] = [px + (cx - px) * 0.12, py + (cy - py) * 0.12]
          const h = f.heightAt(x, y)
          if (b.z - h > 0.7 || h - b.z > 0.4) {
            no('building in the air', b.name, x, y, b.z, h)
            break
          }
        }
      }
    }
  }
  B.forEach((b, i) => {
    for (const j of plots.near(...box(b.footprint))) {
      if (j > i && Math.abs(B[j].z - b.z) < 1 && sat(b.footprint, B[j].footprint, 0.01)) {
        no('footprints overlap', b.name, B[j].name, b.door.x, b.door.y)
      }
    }
    const w = walks[b.door.link]
    if (!w || part[w.a] !== main) {
      no('doors without a path', b.name, b.door.x, b.door.y, b.z)
      return
    }
    const o = at(w.path, b.door.s)
    if (hyp(o.x - b.door.x, o.y - b.door.y) > 3 || Math.abs(o.z - b.door.z) > 0.6) {
      no('doors without a path', b.name, 'far', hyp(o.x - b.door.x, o.y - b.door.y), b.door.x, b.door.y, b.z)
    } else {
      for (const u of [0.35, 0.65, 0.95]) {
        const [x, y] = [b.door.x + (o.x - b.door.x) * u, b.door.y + (o.y - b.door.y) * u]
        for (const j of plots.near(x, y, x, y)) {
          if (j !== i && Math.abs(B[j].z - b.z) < 0.6 && toPoly(x, y, B[j].footprint) < -0.03) {
            no('doors without a path', b.name, 'through', B[j].name)
            return
          }
        }
      }
    }
  })
  for (const s of solid) {
    const b = B.find((q) => Math.abs(q.z - s.z) < 0.5 && toPoly(s.x, s.y, q.footprint) < 0)
    if (b && s.poly.some(([x, y]) => toPoly(x, y, b.footprint) > 0.12)) {
      no('footprint too small', b.name, s.x, s.y)
    }
  }
  // Nothing on the carriageway, the pavement or the track.
  const [on, foot, track] = [new Set(), new Set(), new Set()]
  for (const l of lanes) {
    if (!road(l)?.tunnel) {
      strip(l.path.pts, l.width / 2 - 0.02, 'building on road', on)
    }
  }
  for (const w of walks) {
    if (!w.tunnel && !['lift', 'stairs', 'platform'].includes(w.kind)) {
      strip(
        w.path.pts,
        Math.max(0.05, w.width / 2 - 0.05),
        'building on pavement',
        foot,
        `${w.kind} ${w.id} ${w.street ?? ''} ${w.width}`,
      )
    }
  }
  if (t.rail) {
    strip(
      [...t.rail, t.rail[0]].map(([x, y]) => [x, y, t.railZ]),
      0.42,
      'building on rails',
      track,
    )
    const cells = hash()
    t.rail.forEach(([x, y]) => cells.add(x, y, x, y, [x, y]))
    for (const l of lanes) {
      if (
        !road(l)?.tunnel &&
        Math.abs(l.path.pts[0][2] - t.railZ) < 1 &&
        l.path.pts.some(([x, y]) =>
          [...cells.near(x - 0.7, y - 0.7, x + 0.7, y + 0.7)].some(([a, b]) => hyp(a - x, b - y) < 0.7),
        )
      ) {
        no('crossing track without a crossing', l.id, l.path.pts[0][0], l.path.pts[0][1])
      }
    }
  }
  for (const p of map.parking) {
    const [c, s] = [Math.cos(p.heading), Math.sin(p.heading)]
    const quad = [
      [-0.44, -0.17],
      [0.44, -0.17],
      [0.44, 0.17],
      [-0.44, 0.17],
    ].map(([u, v]) => [p.x + u * c - v * s, p.y + u * s + v * c])
    for (const j of plots.near(...box(quad))) {
      if (Math.abs(B[j].z - p.z) < 1 && sat(quad, B[j].footprint, 0.01)) {
        no('parking blocked', p.id, p.x, p.y)
        break
      }
    }
    if (!walks[p.link] || !lanes[p.lane]) {
      no('parking blocked', 'no way out', p.id)
    }
  }
  for (const s of map.stops) {
    if (!walks[s.link] || part[walks[s.link].a] !== main) {
      no('stops without a path', s.name)
    }
  }
  for (const s of solid) {
    void s
  }
  return {
    bad,
    has: {
      junctions: big.length,
      streets: new Set(lanes.filter((l) => l.kind === 'road').map((l) => l.road)).size,
      walks: walks.length,
      buildings: B.length,
      parking: map.parking.length,
      stops: map.stops.length,
      finds: t.finds.length,
      ms: window.__city.plan?.ms ?? 0,
    },
  }
}
