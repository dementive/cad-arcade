/*
 * Hillsides: ground that slopes because the part does. It is the part's own surface, and what the part is painted with (see `lean` in biomes/soil.ts) is what lies on it. This lays the
 * ground on top wherever it is more than that: the lie of the land on a crown, and the bank below everything that was built up level. It thins out to nothing before the slope gets steep, so no
 * edge of it is ever seen. Then things grow on it: woods where one could stand, bushes that lean with the slope below them, stones and broken rock down to the line where the metal is bare.
 */
import { must, or } from '../../../core/must'
import { Quaternion, Vector3 } from 'three'
import { RELIEF, smooth } from '../biomes/relief'
import { noise } from '../biomes/soil'
import type { Mayor } from '../plan/build'
import { edt } from '../streets/grid'
import * as G from './flora'
import type { Sheet } from './land'
import type { Steps } from '../plan/pace'
import { paddies } from './paddies'
/** How steep, as rise over run, before no ground lies on the part's own, before no tree stands, and before nothing holds on at all. */
const [THIN, WOOD, BARE] = [0.95, 0.95, 1.27]
/** How far a bank takes to sink back into the slope it was built on, and how narrow something is before it has no hills of its own. */
const [BANK, RIB] = [7, 3.4]

export function* hills(m: Mayor): Steps {
  const { f, level, rng } = m
  const { land, biomes, kit: k } = level
  const { nx, ny, c, hill, height, steep, comp } = f
  const size = nx * ny
  /** Which hillside. */
  const on = new Uint16Array(size)
  let [x0, x1, y0, y1, count] = [nx, 0, ny, 0, 0]
  for (let n = 0; n < size; n++) {
    if ((hill[n] ?? 0) !== 0 && (comp[n] ?? 0) === 0) {
      on[n] = hill[n]!
      count++
      const x = n % nx
      const y = (n - x) / nx
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
  }
  if (count * c * c < 40) {
    return
  }
  // What is a little steeper than one could build on goes with it: down to where nothing holds on.
  {
    let edge: Array<number> = []
    for (let n = nx; n < size - nx; n++) {
      if ((on[n] ?? 0) !== 0) {
        edge.push(n)
      }
    }
    while (edge.length !== 0) {
      const next: Array<number> = []
      for (const n of edge) {
        for (const q of [n - 1, n + 1, n - nx, n + nx]) {
          if (
            (on[q] ?? 0) === 0 &&
            (comp[q] ?? 0) === 0 &&
            steep[q]! <= BARE &&
            Math.abs(height[q]! - height[n]!) < (Math.max(steep[q]!, steep[n]!) + 0.1) * c * 1.5
          ) {
            on[q] = on[n]!
            next.push(q)
            const x = q % nx
            const y = (q - x) / nx
            x0 = Math.min(x0, x)
            x1 = Math.max(x1, x)
            y0 = Math.min(y0, y)
            y1 = Math.max(y1, y)
          }
        }
      }
      edge = next
    }
  }
  yield
  const [bx, by] = [Math.max(0, x0 - 8), Math.max(0, y0 - 8)]
  const [w, h] = [Math.min(nx, x1 + 9) - bx, Math.min(ny, y1 + 9) - by]
  const cell = (i: number, j: number) => i + bx + nx * (j + by)
  // ---- how high: the part's own ground, smoothed over the corners of its facets
  const own = new Float32Array(w * h).fill(NaN)
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const n = cell(i, j)
      if ((on[n] ?? 0) !== 0) {
        own[i + w * j] = height[n]!
      }
    }
  }
  // ---- banks: whatever was built up level sinks back into the slope, a little further out with every step down
  const added = new Float32Array(w * h)
  const firm = new Uint8Array(w * h).fill(1)
  for (let n = w; n < own.length - w; n++) {
    if (!Number.isNaN(own[n])) {
      const q = cell(n % w, Math.floor(n / w))
      if (steep[q]! > 1.3 || f.brink(q)) {
        firm[n] = 0
      }
    }
  }
  const off = edt(firm, w, h)
  yield
  for (const p of f.plateaus) {
    if (!p.step) {
      continue
    }
    yield
    const reach = Math.ceil(BANK / c)
    const [ax, ay] = [Math.max(bx, p.x0 - reach), Math.max(by, p.y0 - reach)]
    const [pw, ph] = [Math.min(bx + w, p.x1 + reach + 1) - ax, Math.min(by + h, p.y1 + reach + 1) - ay]
    if (pw <= 0 || ph <= 0) {
      continue
    }
    // From everywhere to the nearest of it, in two sweeps; how much was added there; and only on the hillside it was made of.
    const near = new Int32Array(pw * ph).fill(-1)
    const far = new Float32Array(pw * ph).fill(Infinity)
    let which = 0
    for (let j = 0; j < ph; j++) {
      for (let i = 0; i < pw; i++) {
        const q = i + ax + nx * (j + ay)
        if (comp[q] === p.id + 1) {
          near[i + pw * j] = i + pw * j
          far[i + pw * j] = 0
          which = hill[q]!
        }
      }
    }
    const from = (n: number, i: number, j: number, m: number) => {
      const o = near[m]!
      if (o < 0) {
        return
      }
      const d = Math.hypot(i - (o % pw), j - Math.floor(o / pw))
      if (d < far[n]!) {
        far[n] = d
        near[n] = o
      }
    }
    for (let j = 1; j < ph; j++) {
      const r = pw * j
      for (let i = 1; i < pw - 1; i++) {
        const n = i + r
        from(n, i, j, n - 1)
        from(n, i, j, n - pw)
        from(n, i, j, n - pw - 1)
        from(n, i, j, n - pw + 1)
      }
      for (let i = pw - 2; i >= 0; i--) {
        from(i + r, i, j, i + r + 1)
      }
    }
    yield
    for (let j = ph - 2; j >= 0; j--) {
      const r = pw * j
      for (let i = pw - 2; i > 0; i--) {
        const n = i + r
        from(n, i, j, n + 1)
        from(n, i, j, n + pw)
        from(n, i, j, n + pw - 1)
        from(n, i, j, n + pw + 1)
      }
      for (let i = 1; i < pw; i++) {
        from(i + r, i, j, i + r - 1)
      }
    }
    yield
    // Down to the next level, or to the brink, if there is one that near.
    const next = edt(
      Uint8Array.from(far, (_, n) => {
        const q = f.plateaus[comp[(n % pw) + ax + nx * (Math.floor(n / pw) + ay)]! - 1]
        return q?.step && q.z < p.z - 0.3 ? 0 : 1
      }),
      pw,
      ph,
    )
    yield
    let much = Float32Array.from(far, (d, n) => {
      if (near[n]! < 0) {
        return 0
      }
      const o = near[n]!
      const t = Math.min(
        1,
        Math.max(
          (d * c) / BANK,
          d / (d + Math.min(next[n]!, off[(n % pw) + ax - bx + w * (Math.floor(n / pw) + ay - by)]!) + 0.01),
        ),
      )
      return f.lift[(o % pw) + ax + nx * (Math.floor(o / pw) + ay)]! * (1 - t) ** 2 * (1 + 2 * t)
    })
    // Cells make stairs of a slanting edge.
    for (let pass = 0; pass < 2; pass++) {
      for (const q of [1, pw]) {
        const was = much
        much = Float32Array.from(was)
        for (let n = 2 * pw; n < pw * (ph - 2); n++) {
          if (far[n]! > 1.5) {
            much[n] = (was[n - 2 * q]! + 2 * was[n - q]! + 2 * was[n]! + 2 * was[n + q]! + was[n + 2 * q]!) / 8
          }
        }
      }
    }
    yield
    for (let j = 0; j < ph; j++) {
      for (let i = 0; i < pw; i++) {
        if (on[i + ax + nx * (j + ay)] === which) {
          const n = i + ax - bx + w * (j + ay - by)
          added[n] = Math.max(added[n]!, much[i + pw * j]!)
        }
      }
    }
  }
  yield
  // ---- the lie of the land: nothing at the edge, and nothing where it is steep
  const inner = new Uint8Array(w * h)
  for (let n = 0; n < own.length; n++) {
    const q = cell(n % w, Math.floor(n / w))
    if (!Number.isNaN(own[n]) && steep[q]! < THIN && (m.occ[q] ?? 0) === 0) {
      inner[n] = 1
    }
  }
  const room = edt(inner, w, h)
  yield
  // How wide the hillside is that it belongs to, at its widest. A rib holds what stands on its crest and nothing on its sides.
  // Two teeth of a gear meet when seen from above, and one is still far below the other.
  const breadth = new Float32Array(w * h)
  const all = edt(
    Uint8Array.from(own, (v, n) =>
      !Number.isNaN(v) && [n - 1, n + 1, n - w, n + w].every((q) => !(Math.abs(own[q]! - v) > 0.45)) ? 1 : 0,
    ),
    w,
    h,
  )
  {
    const seen = new Uint8Array(w * h)
    for (let s = 0; s < own.length; s++) {
      if ((seen[s] ?? 0) !== 0 || Number.isNaN(own[s])) {
        continue
      }
      const g = [s]
      let most = 0
      seen[s] = 1
      for (let i_g = 0; i_g < g.length; i_g++) {
        const n = g[i_g]!
        most = Math.max(most, all[n]! * c)
        for (const q of [n - 1, n + 1, n - w, n + w]) {
          if ((seen[q] ?? 0) === 0 && !Number.isNaN(own[q]) && Math.abs(own[q]! - own[n]!) < 0.8) {
            seen[q] = 1
            g.push(q)
          }
        }
      }
      for (const n of g) {
        breadth[n] = most
      }
    }
  }
  yield
  // Whether something as wide as a rib fits in there: what is wide somewhere else is still a rib here.
  const broad = new Uint8Array(w * h)
  {
    const near = edt(
      Uint8Array.from(all, (v) => (v * c >= 1.25 * RIB ? 0 : 1)),
      w,
      h,
    )
    for (let n = 0; n < broad.length; n++) {
      if (!Number.isNaN(own[n]) && near[n]! * c < 1.25 * RIB + 0.6) {
        broad[n] = 1
      }
    }
  }
  yield
  const top = new Float32Array(w * h).fill(NaN)
  const { zones } = biomes
  for (let j = 0; j < h; j++) {
    if (j % 4 === 0) {
      yield
    }
    for (let i = 0; i < w; i++) {
      const n = i + w * j
      const z = own[n]!
      if (Number.isNaN(z)) {
        continue
      }
      const [x, y, q] = [f.px(i + bx), f.py(j + by), cell(i, j)]
      let rise = 0
      const flat = smooth(THIN, 0.3, steep[q]!)
      if ((inner[n] ?? 0) !== 0 && flat > 0 && room[n]! * c > 0.5) {
        const s = biomes.shares(x, y, z)
        for (let b = 0; b < zones.length; b++) {
          if (s[b]! > 0.004) {
            rise += s[b]! * RELIEF[zones[b]!.biome](x, y, room[n]! * c, m.luck)
          }
        }
        rise *= flat * smooth(1.6, RIB, room[n]! * c) * 0.8
      }
      // Under the part where there is nothing to add.
      top[n] = z + rise + added[n]! - 0.05
    }
  }
  /** What one stands on there. */
  const stand = (x: number, y: number) => {
    const n = f.at(x, y)
    if (n < 0) {
      return NaN
    }
    const [i, j] = [(n % nx) - bx, Math.floor(n / nx) - by]
    return i < 0 || j < 0 || i >= w || j >= h ? NaN : Math.max(own[i + w * j]!, top[i + w * j]!)
  }
  // The bevel along an edge is too narrow to hold anything.
  const gentle = edt(
    Uint8Array.from(own, (v, n) => (!Number.isNaN(v) && steep[cell(n % w, Math.floor(n / w))]! < 0.5 ? 0 : 1)),
    w,
    h,
  )
  yield
  const bevel = (n: number) =>
    !Number.isNaN(own[n]) && steep[cell(n % w, Math.floor(n / w))]! > 0.6 && gentle[n]! * c < 3
  // ---- drawn in squares of two cells, only where it lies on top of the part
  const sheet: Sheet = { pos: [], nor: [], mix: [], index: [], low: Infinity }
  const id = new Int32Array(w * h).fill(-1)
  const STEP = 2
  const get = (i: number, j: number) => (i < 0 || j < 0 || i >= w || j >= h ? NaN : top[i + w * j]!)
  /** Outside: level with what was built there, or down over the edge. */
  const side = (i: number, j: number) => {
    const p = (comp[cell(i, j)] ?? 0) !== 0 ? f.plateaus[comp[cell(i, j)]! - 1] : null
    if (p?.step) {
      return p.z + 0.13
    }
    let low = Infinity
    for (let b = -STEP; b <= STEP; b += STEP) {
      for (let a = -STEP; a <= STEP; a += STEP) {
        const v = i + a < 0 || j + b < 0 || i + a >= w || j + b >= h ? NaN : own[i + a + w * (j + b)]!
        if (!Number.isNaN(v)) {
          low = Math.min(low, v)
        }
      }
    }
    return low - 0.4
  }
  const corner = (i: number, j: number) => {
    const n = i + w * j
    if (id[n]! >= 0) {
      return id[n]!
    }
    const v = get(i, j)
    const z = !Number.isNaN(v) ? v : side(i, j)
    const at = (a: number, b: number) => {
      const o = get(i + a, j + b)
      return !Number.isNaN(o) ? o : z
    }
    const [gx, gy] = [(at(-3, 0) - at(3, 0)) / (6 * c), (at(0, -3) - at(0, 3)) / (6 * c)]
    const l = Math.hypot(gx, gy, 1)
    sheet.pos.push(f.px(i + bx), f.py(j + by), z)
    sheet.nor.push(gx / l, gy / l, 1 / l)
    sheet.mix.push(0, 0, 0, -1)
    return (id[n] = sheet.pos.length / 3 - 1)
  }
  for (let j = 0; j + STEP < h; j += STEP) {
    for (let i = 0; i + STEP < w; i += STEP) {
      if (i === 0) {
        yield
      }
      // Not where nothing lies on the part, nor from one level to the next: there is a wall. And at a brink only if it is more than a carpet.
      let [most, low, high, gone] = [-1, Infinity, -Infinity, false]
      let round = false
      for (const [a, b] of [
        [0, 0],
        [STEP, 0],
        [0, STEP],
        [STEP, STEP],
      ] as const) {
        const n = i + a + w * (j + b)
        const p = f.plateaus[comp[cell(i + a, j + b)]! - 1]
        if (bevel(n)) {
          round = true
        }
        if (!Number.isNaN(own[n])) {
          most = Math.max(most, top[n]! - own[n]!)
        } else if (p) {
          low = Math.min(low, p.z)
          high = Math.max(high, p.z)
        } else {
          gone = true
        }
      }
      if (most < (gone || round ? 0.2 : -0.02) || high - low > 0.3 || (round && high > low - 1)) {
        continue
      }
      const [a, b, d, e] = [corner(i, j), corner(i + STEP, j), corner(i + STEP, j + STEP), corner(i, j + STEP)]
      const z = (n: number) => sheet.pos[n * 3 + 2]!
      if (Math.abs(z(a) - z(d)) < Math.abs(z(b) - z(e))) {
        sheet.index.push(a, b, d, a, d, e)
      } else {
        sheet.index.push(a, b, e, b, d, e)
      }
    }
  }
  for (let n = 0; n < top.length; n++) {
    if (!Number.isNaN(top[n])) {
      const q = cell(n % w, Math.floor(n / w))
      if (steep[q]! < BARE * 0.8) {
        land.top[q] = Math.max(own[n]!, top[n]!)
      }
    }
  }
  if (sheet.index.length !== 0) {
    land.sheets.push(sheet)
  }
  yield

  // ---- fields, where they grow rice: level ones, so the slope is cut into steps after all, but steps that follow it
  const fields = yield* paddies(m, {
    w,
    h,
    bx,
    by,
    z: Float32Array.from(own, (v, n) => Math.max(v, top[n]!)),
    free: Uint8Array.from(own, (v, n) =>
      !Number.isNaN(v) && (m.occ[cell(n % w, Math.floor(n / w))] ?? 0) === 0 && !bevel(n) && (broad[n] ?? 0) !== 0
        ? 1
        : 0,
    ),
    foot: (x, y) => {
      const z = stand(x, y)
      return !Number.isNaN(z) ? z : f.heightAt(x, y)
    },
  })
  yield

  // ---- and what grows there
  const spots: Array<number> = []
  const cliff: Array<number> = []
  for (let n = 0; n < own.length; n++) {
    if (!Number.isNaN(own[n]) && (fields?.[n] ?? 0) === 0) {
      const q = cell(n % w, Math.floor(n / w))
      if ((m.occ[q] ?? 0) !== 0 || bevel(n)) {
        continue
      }
      const rib = breadth[n]! < RIB
      if (steep[q]! < (rib ? 0.5 : WOOD + 0.15)) {
        spots.push(n)
      } else if (!rib) {
        cliff.push(n)
      }
    }
  }
  const busy = fields?.slice() ?? new Uint8Array(w * h)
  const slope = (x: number, y: number) => {
    const g = (a: number, b: number) => (!Number.isNaN(a) && !Number.isNaN(b) ? a - b : 0)
    return (
      Math.hypot(g(stand(x + c * 2, y), stand(x - c * 2, y)), g(stand(x, y + c * 2), stand(x, y - c * 2))) / (4 * c)
    )
  }
  const lean = new Quaternion()
  const [up, way] = [new Vector3(0, 0, 1), new Vector3()]
  /** The next thing leans with the slope, a good part of the way. */
  const tip = (x: number, y: number, much: number) => {
    const g = (a: number, b: number) => (!Number.isNaN(a) && !Number.isNaN(b) ? (a - b) / (4 * c) : 0)
    way
      .set(-g(stand(x + c * 2, y), stand(x - c * 2, y)) * much, -g(stand(x, y + c * 2), stand(x, y - c * 2)) * much, 1)
      .normalize()
    k.lean = lean.setFromUnitVectors(up, way)
  }
  const claim = (x: number, y: number, r: number) => {
    const [i0, j0, i1, j1] = [
      Math.floor((x - r - f.ox) / c) - bx,
      Math.floor((y - r - f.oy) / c) - by,
      Math.floor((x + r - f.ox) / c) - bx,
      Math.floor((y + r - f.oy) / c) - by,
    ]
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        if (
          i < 0 ||
          j < 0 ||
          i >= w ||
          j >= h ||
          (busy[i + w * j] ?? 0) !== 0 ||
          Number.isNaN(own[i + w * j]) ||
          (m.occ[cell(i, j)] ?? 0) !== 0
        ) {
          return false
        }
      }
    }
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        busy[i + w * j] = 1
      }
    }
    return true
  }
  const spot = (list: Array<number>) => {
    const n = list[Math.floor(rng.next() * list.length)]!
    const [i, j] = [n % w, Math.floor(n / w)]
    return {
      x: f.px(i + bx) + rng.range(-0.12, 0.12),
      y: f.py(j + by) + rng.range(-0.12, 0.12),
      room: Math.max(0.6, room[n]! * c),
    }
  }
  if (spots.length !== 0) {
    yield* m.nursery.grow({
      area: spots.length * c * c,
      water: -Infinity,
      spot: () => spot(spots),
      z: (x, y) => or(stand(x, y), 0),
      steep: slope,
      dry: () => 9,
      claim,
      level: stand,
      tip,
    })
  }
  // Broken rock along the line where the ground ends, in heaps, the big ones deep in the slope.
  for (let i = 0; i < cliff.length * c * c * 0.5; i++) {
    if (i % 32 === 0) {
      yield
    }
    const { x, y } = spot(cliff)
    const heap = smooth(0.5, 0.72, noise(x / 4.6 + 11, y / 4.6) * 0.6 + noise(x / 1.9, y / 1.9 + 7) * 0.4)
    if (rng.next() > heap * 0.9) {
      continue
    }
    const z = stand(x, y)
    const zone = m.nursery.here(x, y, z)
    if (zone.biome === 'swarf') {
      continue
    }
    const s = rng.range(0.35, 0.8) * (0.7 + 0.6 * heap)
    if (!claim(x, y, s * 0.36)) {
      continue
    }
    tip(x, y, 0.6)
    const t =
      m.nursery.wild(zone) &&
      m.nursery.pick(
        zone,
        must(m.nursery.packs.get(zone.biome)).kit.rocks,
        (q) => (q.on === 'slope' || q.on === 'flat') && q.r < 1.1,
      )
    if (t) {
      m.nursery.put(zone, t, x, y, z - Math.min(0.3, t.h * 0.35), rng.range(0, 6.28), rng.range(0.7, 1.15))
    } else {
      G.rock(k, x, y, z - s * 0.2, s, rng, ['#8a867c', '#7d7a70', '#9a958a'])
    }
    k.lean = null
  }
  k.lean = null
}
