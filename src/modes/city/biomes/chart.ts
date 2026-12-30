/*
 * The part is a world, and its shape is the climate. Warm at one end and cold at the other, colder higher up,
 * wet between walls and dry in the open. The ground falls apart into natural rooms first: floors, decks and ledges, cut again at their
 * necks. Rooms join until each is big enough to be a country, and then every country gets the biome its climate and features ask for.
 */
import { fromKeys, keysOf, must } from '../../../core/must'
import type { Part } from '../../../core/part'
import type { Feature } from '../plan/features'
import { edt, type Field, type Plateau, Rng } from '../streets/grid'
import type { Steps } from '../plan/pace'
import { type Biome, BIOMES } from './biome'
import { smooth } from './relief'
import {
  type Climate,
  EASY,
  HEAT,
  KEYS,
  LATE,
  LEAST,
  NARROW,
  STEP,
  WANTS,
  World,
  hash,
  noise,
  spread,
  WAYS,
} from './world'

/** Mean over a square round every cell that counts. */
const soften = (a: Float32Array, on: Uint8Array, w: number, h: number, r: number) => {
  let src = a
  for (const [dx, len, other] of [
    [1, w, h],
    [w, h, w],
  ] as const) {
    const out = new Float32Array(w * h)
    const step = dx === 1 ? w : 1
    for (let k = 0; k < other; k++) {
      let [sum, n] = [0, 0]
      const at = (i: number) => k * step + i * dx
      for (let i = 0; i < Math.min(r, len); i++) {
        if ((on[at(i)] ?? 0) !== 0) {
          sum += src[at(i)]!
          n++
        }
      }
      for (let i = 0; i < len; i++) {
        if (i + r < len && (on[at(i + r)] ?? 0) !== 0) {
          sum += src[at(i + r)]!
          n++
        }
        if (i - r - 1 >= 0 && (on[at(i - r - 1)] ?? 0) !== 0) {
          sum -= src[at(i - r - 1)]!
          n--
        }
        out[at(i)] = n !== 0 ? sum / n : 0
      }
    }
    src = out
  }
  return src
}

/** Draws the map. `main` is the floor the town stands on. */
export function* chart(
  part: Part,
  f: Field,
  main: Plateau,
  features: Array<Feature>,
  featureAt: (n: number) => Feature | null,
  seed: number,
): Steps<World> {
  const map = new World(f)
  const rng = new Rng(seed ^ 0x5eed)
  const { w, h, c, z } = map
  const size = w * h
  const [cx, cy] = [(i: number) => f.ox + ((i % w) + 0.5) * c, (i: number) => f.oy + (Math.floor(i / w) + 0.5) * c]

  // ---- the ground, and what is special about it
  const on = new Uint8Array(size)
  const deep = part.size.z
  const slots = new Float32Array(size)
  const steps = new Float32Array(size)
  const shallow = new Float32Array(size)
  const mine = new Uint8Array(size)
  const { slope } = map
  const STEPS = new Set(['ledge', 'slope', 'chamfer', 'fillet', 'inner fillet', 'freeform'])
  const hs: Array<number> = []
  for (let j = 0; j < h; j++) {
    if (j % 8 === 0) {
      yield
    }
    for (let i = 0; i < w; i++) {
      hs.length = 0
      let [slot, step, low, own, lean] = [0, 0, 0, 0, 0]
      for (let b = 0; b < STEP; b++) {
        for (let a = 0; a < STEP; a++) {
          const [x, y] = [i * STEP + a, j * STEP + b]
          if (x >= f.nx || y >= f.ny) {
            continue
          }
          const n = x + f.nx * y
          if (!Number.isFinite(f.height[n]) || ((f.comp[n] ?? 0) === 0 && f.steep[n]! > 1.15)) {
            continue
          }
          hs.push(f.height[n]!)
          if (f.steep[n]! > 0.3) {
            lean++
          }
          const p = (f.comp[n] ?? 0) !== 0 ? f.plateaus[f.comp[n]! - 1] : null
          if (p === main) {
            own++
          }
          if (
            p &&
            p !== main &&
            p.area > 350 &&
            p.walled > 0.6 &&
            p.rise > 0.7 &&
            p.rise < 0.22 * Math.sqrt(p.area) &&
            p.inradius > 4
          ) {
            low++
          }
          const kind = featureAt(n)?.kind
          if (kind === 'slot') {
            slot++
          }
          if (p?.step || !p || (p !== main && p.inradius < 2.6 && p.walled > 0.2) || (kind && STEPS.has(kind))) {
            step++
          }
        }
      }
      if (hs.length < 6) {
        continue
      }
      const n = i + w * j
      hs.sort((a, b) => a - b)
      z[n] = hs[hs.length >> 1]!
      on[n] = 1
      mine[n] = own * 2 > hs.length ? 1 : 0
      slope[n] = lean * 2 > hs.length ? 1 : 0
      slots[n] = slot / hs.length
      steps[n] = step / hs.length
      shallow[n] = low / hs.length
    }
  }
  // A hillside is one piece of ground, however steep.
  const open = (a: number, b: number): boolean =>
    (on[a] ?? 0) !== 0 &&
    (on[b] ?? 0) !== 0 &&
    Math.abs(z[a]! - z[b]!) < ((slope[a] ?? 0) !== 0 && (slope[b] ?? 0) !== 0 ? 2.6 : EASY)
  const ground = on.reduce((s, v) => s + v, 0) * c * c
  let total = ground
  if (total === 0) {
    map.zones.push({
      id: 0,
      biome: 'downtown',
      x: part.center.x,
      y: part.center.y,
      z: part.max.z,
      r: 4,
      area: 0,
      climate: {
        warm: 0,
        wet: 0.5,
        up: 0,
        shut: 0,
        steps: 0,
        pits: 0,
        drains: 0,
        slots: 0,
        shallow: 0,
        main: 1,
        mid: 1,
      },
      share: 1,
      next: [],
    })
    return map
  }
  yield
  // Holes: big ones are where the ground is hot below, small ones are where water goes.
  const pits = new Float32Array(size)
  const drains = new Float32Array(size)
  const disc = (x: number, y: number, r: number, put: (n: number, d: number) => void) => {
    for (let j = Math.max(0, Math.floor((y - r - f.oy) / c)); j < Math.min(h, (y + r - f.oy) / c); j++) {
      for (let i = Math.max(0, Math.floor((x - r - f.ox) / c)); i < Math.min(w, (x + r - f.ox) / c); i++) {
        const n = i + w * j
        const d = Math.hypot(cx(n) - x, cy(n) - y)
        if (d < r) {
          put(n, d)
        }
      }
    }
  }
  for (const q of features) {
    if (q.kind === 'threaded hole' && q.up.z > 0.7) {
      disc(q.at.x, q.at.y, q.r + 6, (n) => {
        slots[n] = Math.max(slots[n]!, 0.8)
      })
    }
    if (q.up.z < 0.99 || !['through hole', 'blind hole', 'counterbore', 'threaded hole'].includes(q.kind)) {
      continue
    }
    const r = q.wide?.r ?? q.r
    const big = smooth(1.6, 5, r) * smooth(0.25, 1, q.depth / r) * (q.kind === 'counterbore' ? 1 : 0.8)
    if (big > 0.05) {
      disc(q.at.x, q.at.y, r + 13, (n, d) => {
        if (Math.abs(z[n]! - q.at.z) < q.depth + 2) {
          pits[n] = Math.max(pits[n]!, big * smooth(r + 13, r + 4, d))
        }
      })
    }
    if (r < 2.6) {
      disc(q.at.x, q.at.y, 9, (n, d) => {
        if (Math.abs(z[n]! - q.at.z) < 3) {
          drains[n] = Math.min(1, drains[n]! + 0.4 * smooth(9, 2, d))
        }
      })
    }
  }
  // Holes in a row, a grid or a ring, all the same size: somebody was here with a drill, and nobody swept.
  {
    const small = features.filter(
      (q) =>
        q.up.z > 0.99 && q.r < 5.2 && ['through hole', 'blind hole', 'counterbore', 'threaded hole'].includes(q.kind),
    )
    for (const q of small) {
      const kin = small.reduce(
        (t, o) =>
          t +
          (o !== q &&
          Math.abs(o.r - q.r) < 0.15 * q.r + 0.05 &&
          Math.abs(o.at.z - q.at.z) < 3 &&
          Math.hypot(o.at.x - q.at.x, o.at.y - q.at.y) < 64
            ? 1
            : 0),
        0,
      )
      const much = 0.9 * smooth(0.3, 3.4, kin)
      if (much > 0.05) {
        disc(q.at.x, q.at.y, 19, (n, d) => {
          if (Math.abs(z[n]! - q.at.z) < q.depth + 3) {
            slots[n] = Math.max(slots[n]!, much * smooth(19, 12, d))
          }
        })
      }
    }
  }
  // Up and down and up again: grooves, threads, teeth, fins.
  const comb = new Uint8Array(size)
  for (let j = 0; j < h; j++) {
    if (j % 4 === 0) {
      yield
    }
    for (let i = 0; i < w; i++) {
      const n = i + w * j
      if ((on[n] ?? 0) === 0) {
        continue
      }
      if ((i & 1) !== 0 && (on[n - 1] ?? 0) !== 0) {
        slots[n] = Math.max(slots[n]!, slots[n - 1]!)
        continue
      }
      let most = 0
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [1, 1],
        [1, -1],
      ] as const) {
        // Written out plainly: this runs a few million times.
        let turns = 0
        let dir = 0
        let low = z[n]!
        let high = z[n]!
        for (let d = -28; d <= 28; d++) {
          const x = i * STEP + 2 + dx * d
          const y = j * STEP + 2 + dy * d
          const v = x < 0 || y < 0 || x >= f.nx || y >= f.ny ? -Infinity : f.height[x + f.nx * y]!
          if (v < z[n]! - 12) {
            continue
          }
          if (d === -28) {
            low = high = v
            continue
          }
          low = Math.min(low, v)
          high = Math.max(high, v)
          if (dir <= 0 && v > low + 0.5) {
            turns += dir !== 0 ? 1 : 0
            dir = 1
            high = v
          } else if (dir >= 0 && v < high - 0.5) {
            turns += dir !== 0 ? 1 : 0
            dir = -1
            low = v
          }
        }
        most = Math.max(most, turns)
      }
      slots[n] = Math.max(slots[n]!, smooth(2.4, 4.8, most))
    }
  }
  // The same further apart, by eye: a whole gear, a block of ribs.
  for (let j = 0; j < h; j += 2) {
    if (j % 8 === 0) {
      yield
    }
    for (let i = 0; i < w; i += 2) {
      let most = 0
      for (const [dx, dy] of WAYS.slice(0, 6)) {
        if (dx + dy < 0) {
          continue
        }
        let [turns, dir, low, high] = [0, 0, 0, 0]
        for (let d = -34; d <= 34; d++) {
          const x = i * STEP + 2 + dx * d * 2
          const y = j * STEP + 2 + dy * d * 2
          const v = x < 0 || y < 0 || x >= f.nx || y >= f.ny ? NaN : f.height[x + f.nx * y]!
          if (!Number.isFinite(v)) {
            if (d < 0) {
              turns = dir = 0
              low = Infinity
              high = -Infinity
            } else if (d > 0) {
              break
            }
            continue
          }
          if (d === -34) {
            low = high = v
            continue
          }
          low = Math.min(low, v)
          high = Math.max(high, v)
          if (dir <= 0 && v > low + 1) {
            turns += dir !== 0 ? 1 : 0
            dir = 1
            high = v
          } else if (dir >= 0 && v < high - 1) {
            turns += dir !== 0 ? 1 : 0
            dir = -1
            low = v
          }
        }
        most = Math.max(most, turns)
      }
      if (most > 3) {
        for (const n of [i + w * j, i + 1 + w * j, i + w * j + w, i + 1 + w * j + w]) {
          if (n < size && (on[n] ?? 0) !== 0) {
            comb[n] = 1
          }
        }
      }
    }
  }
  yield
  // Cutters that hardly fit in: that is where the chips stay.
  for (const s of part.shop?.main ?? []) {
    for (const p of s.pinches.slice(0, 2)) {
      if (p.d < 3.2 && s.dir.z > 0.9) {
        disc(p.at.x, p.at.y, 4, (n) => {
          slots[n] = Math.max(slots[n]!, 0.7)
        })
      }
    }
  }
  yield
  // Round every place in twelve directions: how high does it rise there?
  const shut = new Float32Array(size)
  const rays = Array.from({ length: 12 }, (_, a) => {
    const list: Array<[number, number, number]> = []
    for (let d = 1.5; d < 70; d *= 1.22) {
      list.push([Math.round(Math.cos(a * 0.5236) * d), Math.round(Math.sin(a * 0.5236) * d), d * c])
    }
    return list
  })
  for (let j = 0; j < h; j++) {
    if (j % 3 === 0) {
      yield
    }
    for (let i = 0; i < w; i++) {
      const n = i + w * j
      if ((on[n] ?? 0) === 0) {
        continue
      }
      // Every other cell will do.
      if (
        ((i & 1) !== 0 && (on[n - 1] ?? 0) !== 0 && open(n, n - 1)) ||
        ((j & 1) !== 0 && (on[n - w] ?? 0) !== 0 && open(n, n - w))
      ) {
        shut[n] = (i & 1) !== 0 && (on[n - 1] ?? 0) !== 0 ? shut[n - 1]! : shut[n - w]!
        continue
      }
      let sum = 0
      for (const ray of rays) {
        let best = 0
        for (let q = 0; q < ray.length; q++) {
          const step = ray[q]!
          const x = i + step[0]
          const y = j + step[1]
          if (x < 0 || y < 0 || x >= w || y >= h) {
            break
          }
          const v =
            (f.height[Math.min(f.nx - 1, x * STEP + 2) + f.nx * Math.min(f.ny - 1, y * STEP + 2)]! - z[n]!) / step[2]
          if (v > best) {
            best = v
          }
        }
        sum += Math.min(1, best * 1.6)
      }
      shut[n] = sum / 12
    }
  }
  yield

  // ---- warm and cold, wet and dry
  let [mx, my, xy, count] = [0, 0, 0, 0]
  for (let n = 0; n < size; n++) {
    if ((on[n] ?? 0) !== 0) {
      mx += cx(n)
      my += cy(n)
      count++
    }
  }
  mx /= count
  my /= count
  for (let n = 0; n < size; n++) {
    if ((on[n] ?? 0) !== 0) {
      const [u, v] = [cx(n) - mx, cy(n) - my]
      xy += u * v
    }
  }
  // Along the longest side; a square has none, so there it runs from corner to corner.
  const long = Math.max(part.size.x, part.size.y) / Math.min(part.size.x, part.size.y)
  const base = part.size.x >= part.size.y ? 0 : Math.PI / 2
  const lean = (Math.PI / 4) * smooth(1.45, 1.05, long)
  const way = base + (base !== 0 ? -1 : 1) * lean * (xy >= 0 || base !== 0 ? 1 : -1)
  const span = (a: number) => {
    let [lo, hi] = [Infinity, -Infinity]
    for (let n = 0; n < size; n += 1) {
      if ((on[n] ?? 0) !== 0) {
        const v = cx(n) * Math.cos(a) + cy(n) * Math.sin(a)
        lo = Math.min(lo, v)
        hi = Math.max(hi, v)
      }
    }
    return [lo, hi - lo !== 0 ? hi - lo : 1]
  }
  const [l0 = 0, l1 = 0] = span(way)
  const [s0 = 0, s1 = 0] = span(way + Math.PI / 2)
  const wall = smooth(0.08, 0.3, deep / Math.sqrt(part.size.x * part.size.y))
  // The wet side is the side with more walls, or a side at random.
  let tip = 0
  for (let n = 0; n < size; n++) {
    if ((on[n] ?? 0) !== 0) {
      tip += ((-cx(n) * Math.sin(way) + cy(n) * Math.cos(way) - s0) / s1 - 0.5) * shut[n]!
    }
  }
  const side = Math.abs(tip) > count * 0.004 ? Math.sign(tip) : rng.chance(0.5) ? 1 : -1
  const [warm, wet, up, mid] = [
    new Float32Array(size),
    new Float32Array(size),
    new Float32Array(size),
    new Float32Array(size),
  ]
  const [w0, w1] = [rng.range(0, 90), rng.range(0, 90)]
  const reach = Math.sqrt(total)
  // The middle of the main floor, where there is room.
  let core = -1
  {
    let [sx, sy, k] = [0, 0, 0]
    for (let n = 0; n < size; n++) {
      if ((mine[n] ?? 0) !== 0) {
        sx += cx(n)
        sy += cy(n)
        k++
      }
    }
    let best = Infinity
    if (k !== 0) {
      for (let n = 0; n < size; n++) {
        if ((mine[n] ?? 0) !== 0) {
          const q = f.at(cx(n), cy(n))
          const v = Math.hypot(cx(n) - sx / k, cy(n) - sy / k) - 1.2 * Math.min(12, f.dist[q] ?? 0)
          if (v < best) {
            best = v
            core = n
          }
        }
      }
    }
  }
  yield
  for (let n = 0; n < size; n++) {
    if ((on[n] ?? 0) === 0) {
      continue
    }
    const [x, y] = [cx(n), cy(n)]
    const t = (x * Math.cos(way) + y * Math.sin(way) - l0) / l1
    const s = (-x * Math.sin(way) + y * Math.cos(way) - s0) / s1
    up[n] = ((z[n]! - main.z) / deep) * wall
    warm[n] = 0.98 * (2 * t - 1) + (noise(x * 0.02 + w0, y * 0.02) - 0.5) * 0.3
    wet[n] =
      0.34 +
      0.55 * shut[n]! -
      0.25 * Math.max(0, up[n]!) +
      0.35 * Math.max(0, -up[n]!) +
      side * (s - 0.5) * 0.42 +
      (noise(x * 0.024 + w1, y * 0.024 + 9) - 0.5) * 0.34 +
      0.14 * drains[n]! +
      0.12 * shallow[n]!
    mid[n] = core < 0 ? 0 : Math.exp(-(((x - cx(core)) ** 2 + (y - cy(core)) ** 2) / (0.06 * reach * reach))) * mine[n]!
  }
  const near = [slots, steps].map((a) => soften(a, on, w, h, 6))
  const facts: Record<(typeof KEYS)[number], Float32Array> = {
    warm,
    wet,
    up,
    shut,
    steps: near[1]!,
    pits,
    drains: soften(drains, on, w, h, 4),
    slots: near[0]!,
    shallow,
    main: Float32Array.from(mine),
    mid,
  }
  yield

  // ---- rooms: small pieces of ground that no wall, step or neck runs through
  const free = new Uint8Array(size)
  for (let n = 0; n < size; n++) {
    if ((on[n] ?? 0) !== 0) {
      const x = n % w
      free[n] =
        x > 0 &&
        x < w - 1 &&
        n >= w &&
        n < size - w &&
        open(n, n - 1) &&
        open(n, n + 1) &&
        open(n, n - w) &&
        open(n, n + w)
          ? 1
          : 0
    }
  }
  const room = edt(free, w, h)
  yield
  // The same, but walking up and down steps: how wide a place feels.
  const near_ = new Uint8Array(size)
  for (let n = w; n < size - w; n++) {
    if ((on[n] ?? 0) !== 0) {
      near_[n] = [n - 1, n + 1, n - w, n + w].every((m) => (on[m] ?? 0) !== 0 && Math.abs(z[m]! - z[n]!) < 3) ? 1 : 0
    }
  }
  const breadth = edt(near_, w, h)
  yield
  const gap = Math.max(7, Math.sqrt(total / 85)) / c
  const order = [...on.keys()]
    .filter((n) => (on[n] ?? 0) !== 0)
    .sort((a, b) => Math.min(room[b]!, gap) + hash(b, 3) * 2 - Math.min(room[a]!, gap) - hash(a, 3) * 2)
  const seeds: Array<number> = []
  const taken = new Uint8Array(size)
  for (const n of order) {
    if ((taken[n] ?? 0) !== 0) {
      continue
    }
    seeds.push(n)
    // Everything it can walk to within reach.
    const d = new Map([[n, 0]])
    const queue = [n]
    for (let q = 0; q < queue.length; q++) {
      const a = queue[q]!
      taken[a] = 1
      for (const m of [a - 1, a + 1, a - w, a + w]) {
        if (
          m >= 0 &&
          m < size &&
          !d.has(m) &&
          open(a, m) &&
          Math.hypot((m % w) - (n % w), Math.floor(m / w) - Math.floor(n / w)) < gap
        ) {
          d.set(m, 0)
          queue.push(m)
        }
      }
    }
  }
  yield
  const cell = new Int32Array(size).fill(-1)
  const far = new Float32Array(size).fill(1e9)
  seeds.forEach((n, i) => {
    cell[n] = i
    far[n] = 0
  })
  spread(
    w,
    h,
    seeds,
    far,
    (a, b) => (open(a, b) ? 1 + 5 / (room[b]! + 0.7) : Infinity),
    (m, n) => {
      cell[m] = cell[n]!
    },
  )
  yield
  // A rim, a ring or a ledge too narrow to stand in is no country, however long: it goes with the nearest real ground, over the wall.
  const thin = new Uint8Array(size)
  {
    // The floors, and what is only a hole or a knob in one of them.
    const tag = new Int32Array(size).fill(-1)
    const floors: Array<Array<number>> = []
    for (let s = 0; s < size; s++) {
      if (tag[s]! >= 0) {
        continue
      }
      const g = [s]
      let rim = false
      tag[s] = floors.length
      for (let i_g = 0; i_g < g.length; i_g++) {
        const n = g[i_g]!
        const x = n % w
        if (x === 0 || x === w - 1 || n < w || n >= size - w) {
          rim = true
        }
        for (const m of [x !== 0 ? n - 1 : -1, x < w - 1 ? n + 1 : -1, n - w, n + w]) {
          if (m >= 0 && m < size && tag[m]! < 0 && ((on[n] ?? 0) !== 0 ? open(n, m) : (on[m] ?? 0) === 0)) {
            tag[m] = tag[s]!
            g.push(m)
          }
        }
      }
      floors.push(g)
      if (g.length * c * c < 160 && !(rim && (on[s] ?? 0) === 0)) {
        for (const n of g) {
          tag[n] = -2 - tag[s]!
        }
      }
    }
    yield
    const same = (n: number, m: number) => tag[m]! < 0 || tag[n]! < 0 || tag[m] === tag[n]
    const inner = new Uint8Array(size)
    for (let n = w; n < size - w; n++) {
      if (tag[n]! < 0 || (on[n] ?? 0) !== 0) {
        inner[n] = [n - 1, n + 1, n - w, n + w].every((m) => same(n, m) && (tag[m]! < 0 || (on[m] ?? 0) !== 0)) ? 1 : 0
      }
    }
    const wide = edt(inner, w, h)
    const heart = wide.map((v) => (v * c >= NARROW ? 0 : 1))
    const away = edt(Uint8Array.from(heart), w, h)
    const rims = floors.filter(
      (g, i) =>
        (on[g[0]!] ?? 0) !== 0 &&
        tag[g[0]!] === i &&
        g.reduce((t, n) => t + (away[n]! * c <= NARROW + 1 ? 1 : 0), 0) < 0.5 * g.length,
    )
    yield
    // Where everything is narrow, that is what the country is like.
    const lost = rims.reduce((t, g) => t + g.length * c * c, 0)
    if (rims.length !== 0 && lost < 0.45 * ground) {
      for (const g of rims) {
        for (const n of g) {
          thin[n] = 1
        }
      }
      const d = new Float32Array(size).fill(1e9)
      const from: Array<number> = []
      const by = cell.slice()
      for (let n = 0; n < size; n++) {
        if (cell[n]! >= 0 && (thin[n] ?? 0) === 0) {
          d[n] = 0
          from.push(n)
        }
      }
      spread(
        w,
        h,
        from,
        d,
        () => 1,
        (m, n) => {
          by[m] = by[n]!
        },
      )
      for (let n = 0; n < size; n++) {
        if ((thin[n] ?? 0) !== 0) {
          cell[n] = by[n]!
        }
      }
      total -= lost
    }
  }
  yield
  // Over walls and gaps to whoever is nearest, for who is next to whom.
  const all = cell.slice()
  const off = new Float32Array(size).fill(1e9)
  const start: Array<number> = []
  for (let n = 0; n < size; n++) {
    if (cell[n]! >= 0) {
      off[n] = 0
      start.push(n)
    }
  }
  spread(
    w,
    h,
    start,
    off,
    () => 1,
    (m, n) => {
      all[m] = all[n]!
    },
  )
  yield

  interface Lot {
    area: number
    sum: Climate
    next: Map<number, { open: number; wall: number }>
    cells: Array<number>
    ground: number
    wide: number
    flat: number
    high: number
    moat: number
    core: boolean
  }
  const lots = new Map<number, Lot>()
  seeds.forEach((_, i) =>
    lots.set(i, {
      area: 0,
      sum: fromKeys(KEYS, () => 0),
      next: new Map(),
      cells: [],
      ground: 0,
      wide: 0,
      flat: 0,
      high: 0,
      moat: 0,
      core: false,
    }),
  )
  for (let n = 0; n < size; n++) {
    if (cell[n]! >= 0) {
      const l = must(lots.get(cell[n]!))
      l.cells.push(n)
      if ((thin[n] ?? 0) !== 0) {
        continue
      }
      l.area += c * c
      l.high += z[n]! * c * c
      l.wide = Math.max(l.wide, breadth[n]! * c)
      l.flat = Math.max(l.flat, room[n]! * c)
      if (n === core) {
        l.core = true
      }
      for (const k of KEYS) {
        l.sum[k] += facts[k][n]! * c * c
      }
    }
  }
  const meet = (a: number, b: number, k: 'open' | 'wall', v: number) => {
    for (const [p, q] of [
      [a, b],
      [b, a],
    ] as const) {
      const m = must(lots.get(p)).next
      const e = m.get(q) ?? { open: 0, wall: 0 }
      e[k] += v
      m.set(q, e)
    }
  }
  // Rooms that were nothing but rim are gone.
  for (const [i, l] of lots) {
    if (l.area === 0) {
      lots.delete(i)
    }
  }
  for (let n = 0; n < size; n++) {
    for (const m of [n % w < w - 1 ? n + 1 : -1, n + w < size ? n + w : -1]) {
      if (m < 0 || all[n] === all[m] || all[n]! < 0 || all[m]! < 0) {
        continue
      }
      // Two sides of one rim, or of one ditch: that is a border.
      if ((thin[n] ?? 0) !== 0 || (thin[m] ?? 0) !== 0) {
        meet(all[n]!, all[m]!, 'wall', c)
        must(lots.get(all[n]!)).moat += c
        must(lots.get(all[m]!)).moat += c
      } else if (cell[n]! >= 0 && cell[m]! >= 0 && open(n, m)) {
        meet(all[n]!, all[m]!, 'open', c)
      } else {
        const d = off[n]! + off[m]!
        meet(all[n]!, all[m]!, 'wall', d < 9 ? c : c * 0.1)
      }
    }
  }
  const scrap = total * 0.09
  const decks: Array<Array<number>> = []
  // How big the ground is that it belongs to: a small ledge goes with the floor beside it, not with the other end of the ledge.
  {
    const seen = new Set<number>()
    for (const s of lots.keys()) {
      if (seen.has(s)) {
        continue
      }
      const group = [s]
      seen.add(s)
      for (let i_group = 0; i_group < group.length; i_group++) {
        const a = group[i_group]!
        for (const [b, e] of must(lots.get(a)).next) {
          if (e.open !== 0 && !seen.has(b)) {
            seen.add(b)
            group.push(b)
          }
        }
      }
      const area = group.reduce((t, a) => t + must(lots.get(a)).area, 0)
      // A strip nobody could turn a car on is no country either, however long; a little wider and it has to be a ridge, or a ditch.
      const wide = Math.max(...group.map((a) => must(lots.get(a)).wide))
      let [step, by] = [0, 0]
      for (const a of group) {
        for (const [b, e] of must(lots.get(a)).next) {
          if (!group.includes(b)) {
            const o = must(lots.get(b))
            step += e.wall * Math.abs(o.high / o.area - must(lots.get(a)).high / must(lots.get(a)).area)
            by += e.wall
          }
        }
      }
      const strip = wide < 2.6 || (wide < 5 && by > 0 && step / by < 4)
      for (const a of group) {
        must(lots.get(a)).ground = strip ? Math.min(area, scrap * 0.99) : area
      }
      const moat = group.reduce((t, a) => t + must(lots.get(a)).moat, 0)
      if (
        by !== 0 &&
        (step / by > 4.5 || moat > 0.5 * by) &&
        !strip &&
        Math.max(...group.map((a) => must(lots.get(a)).flat)) > 4.6 &&
        area > LEAST * total &&
        area < 2.4 * LEAST * total
      ) {
        decks.push(group)
      }
    }
  }
  yield
  const mean = (l: Pick<Lot, 'area' | 'sum'>): Climate => fromKeys(KEYS, (k) => l.sum[k] / l.area)
  const WEIGH: Partial<Record<keyof Climate, number>> = {
    warm: 1.15,
    wet: 1.1,
    up: 1.7,
    shut: 0.7,
    steps: 0.6,
    pits: 0.6,
    slots: 0.6,
    shallow: 0.8,
    main: 0.3,
  }
  const apart = (a: Pick<Lot, 'area' | 'sum'>, b: Pick<Lot, 'area' | 'sum'>) => {
    const [p, q] = [mean(a), mean(b)]
    let s = 0
    for (const k of keysOf(WEIGH)) {
      const d = (p[k] - q[k]) * WEIGH[k]!
      s += d * d
    }
    return s
  }
  const join = (a: number, b: number) => {
    const [p, q] = [must(lots.get(a)), must(lots.get(b))]
    p.area += q.area
    p.high += q.high
    p.wide = Math.max(p.wide, q.wide)
    p.flat = Math.max(p.flat, q.flat)
    for (const n of q.cells) {
      p.cells.push(n)
    }
    p.ground = Math.max(p.ground, q.ground)
    p.core ||= q.core
    for (const k of KEYS) {
      p.sum[k] += q.sum[k]
    }
    lots.delete(b)
    p.next.delete(b)
    for (const [o, e] of q.next) {
      if (o === a) {
        continue
      }
      const [mine, their] = [p.next, must(lots.get(o)).next]
      const was = mine.get(o) ?? { open: 0, wall: 0 }
      const now = { open: was.open + e.open, wall: was.wall + e.wall }
      mine.set(o, now)
      their.set(a, now)
      their.delete(b)
    }
  }
  /** What it costs to call two pieces one: how unlike they are, and how little ground joins them. */
  const cost = (a: Lot, b: Lot, e: { open: number; wall: number }) => {
    const edge = Math.sqrt(Math.min(a.area, b.area))
    const wide = Math.min(1, (e.open / edge) * 1.3)
    const touch = Math.min(1, ((e.open + e.wall * 0.6) / edge) * 0.8)
    return (
      ((a.area * b.area) / (a.area + b.area) / total) *
      (apart(a, b) + 0.12) *
      (e.open !== 0 ? 1 + 2.2 * (1 - wide) : 5) *
      (1 + 3 * (1 - touch))
    )
  }
  const best = (id: number) => {
    const a = must(lots.get(id))
    let [to, low] = [-1, Infinity]
    for (const [o, e] of a.next) {
      const v = cost(a, must(lots.get(o)), e)
      if (v < low) {
        low = v
        to = o
      }
    }
    return [to, low] as const
  }
  /** The pieces as they were, to take a country apart again. */
  const first = new Map(
    [...lots].map(([i, l]) => [i, { ...l, sum: { ...l.sum }, next: new Map(l.next), cells: l.cells.slice() }]),
  )
  // A floor or a deck that is just the size of a country is one.
  for (const [i = 0, ...more] of decks) {
    for (const o of more) {
      join(i, o)
    }
  }
  // Scraps first: into the ground they stand on or beside, if that is any bigger.
  for (;;) {
    let id = -1
    for (const [i, l] of lots) {
      if (l.ground < scrap && (id < 0 || l.area < must(lots.get(id)).area)) {
        id = i
      }
    }
    if (id < 0) {
      break
    }
    const a = must(lots.get(id))
    let [to, low] = [-1, Infinity]
    for (const [o, e] of a.next) {
      const b = must(lots.get(o))
      const v = cost(a, b, e) * (b.ground < scrap ? 40 : 1)
      if (v < low) {
        low = v
        to = o
      }
    }
    if (to < 0) {
      break
    }
    join(to, id)
  }
  yield
  // The smallest goes to whoever is most like it, until all are big enough to be a country. Then the least different pair, until there are as many as the part can carry.
  const want = Math.min(7, Math.max(2, Math.round(ground / 4000 + 0.6)))
  const least = LEAST * total
  // Too small, or a ledge so narrow that nothing but its neighbors is in view. A ridge high up may be narrow.
  const small = (l: Lot) => l.area < least || (l.flat < 4.6 && l.area < 1.5 * least && l.sum.up / l.area < 0.12)
  while (lots.size > 1) {
    let a = -1
    for (const [i, l] of lots) {
      if (small(l) && (a < 0 || l.area < must(lots.get(a)).area)) {
        a = i
      }
    }
    let b = a < 0 ? -1 : best(a)[0]
    if (a < 0) {
      if (lots.size <= want) {
        break
      }
      let low = Infinity
      for (const i of lots.keys()) {
        const [to, v] = best(i)
        if (to >= 0 && v < low) {
          low = v
          a = i
          b = to
        }
      }
    }
    if (a < 0 || b < 0) {
      break
    }
    join(b, a)
    if (lots.size % 8 === 0) {
      yield
    }
  }
  yield
  /** The pieces of it that are too small to be a room to be reckoned with. */
  const loose = (s: Set<number>) => {
    const done = new Set<number>()
    const bits: Array<number> = []
    for (const v0 of s) {
      if (done.has(v0)) {
        continue
      }
      const seen = new Set([v0])
      const todo = [v0]
      let area = 0
      for (let t = 0; t < todo.length; t++) {
        const v = todo[t]!
        done.add(v)
        area += must(first.get(v)).area
        for (const [o, e] of must(first.get(v)).next) {
          if (s.has(o) && (e.open !== 0 || e.wall > 1.5) && !seen.has(o)) {
            seen.add(o)
            todo.push(o)
          }
        }
      }
      if (seen.size < s.size && area < 0.05 * total) {
        bits.push(...seen)
      }
    }
    return bits
  }
  const sizeOf = (s: Set<number>) => [...s].reduce((t, v) => t + must(first.get(v)).area, 0)
  // Too few: the biggest is cut in two where the cut is shortest and the halves differ most.
  const uncut = new Set<number>()
  while (lots.size < want) {
    const id = [...lots.keys()]
      .filter((i) => !uncut.has(i) && must(lots.get(i)).area >= 2.1 * least)
      .sort((a, b) => must(lots.get(b)).area - must(lots.get(a)).area)[0]
    if (id === undefined) {
      break
    }
    const whole = must(lots.get(id))
    yield
    const ids = [...new Set(whole.cells.map((n) => cell[n]!))]
    const spots = new Map(
      ids.map((i) => {
        const l = must(first.get(i))
        return [i, l.cells.reduce((s, n) => [s[0]! + cx(n) / l.cells.length, s[1]! + cy(n) / l.cells.length], [0, 0])]
      }),
    )
    let [halves, low]: [[Set<number>, Set<number>] | null, number] = [null, Infinity]
    // A floor of its own is the best cut there is.
    for (const i of ids) {
      const p = new Set([i])
      const todo = [i]
      for (let t = 0; t < todo.length; t++) {
        for (const [o, e] of must(first.get(todo[t]!)).next) {
          if (e.open !== 0 && ids.includes(o) && !p.has(o)) {
            p.add(o)
            todo.push(o)
          }
        }
      }
      const q = new Set(ids.filter((v) => !p.has(v)))
      for (const v of loose(q)) {
        q.delete(v)
        p.add(v)
      }
      if (sizeOf(p) < least || sizeOf(q) < least || loose(p).length !== 0) {
        continue
      }
      halves = [p, q]
      low = -9
      break
    }
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI
      const row = [...ids].sort(
        (p, q) =>
          must(spots.get(p))[0]! * Math.cos(a) +
          must(spots.get(p))[1]! * Math.sin(a) -
          must(spots.get(q))[0]! * Math.cos(a) -
          must(spots.get(q))[1]! * Math.sin(a),
      )
      let [so_far, tried] = [0, 0]
      for (let i = 0; i < row.length - 1; i++) {
        so_far += must(first.get(row[i]!)).area
        if (
          so_far < 0.8 * least ||
          whole.area - so_far < 0.8 * least ||
          Math.abs(so_far / whole.area - 0.5) > 0.25 ||
          so_far - tried < 0.02 * whole.area
        ) {
          continue
        }
        tried = so_far
        const [p, q] = [new Set(row.slice(0, i + 1)), new Set(row.slice(i + 1))]
        // What the cut leaves lying about goes to the other side.
        for (const v of loose(p)) {
          p.delete(v)
          q.add(v)
        }
        for (const v of loose(q)) {
          q.delete(v)
          p.add(v)
        }
        const sum = sizeOf(p)
        if (
          loose(p).length !== 0 ||
          sum < 1.03 * least ||
          whole.area - sum < 1.03 * least ||
          [p, q].some((s) => [...s].some((v) => must(first.get(v)).core) && sizeOf(s) < 1.1 * least)
        ) {
          continue
        }
        let cut = 0
        for (const v of p) {
          for (const [o, e] of must(first.get(v)).next) {
            if (q.has(o)) {
              cut += e.open + e.wall * 0.15
            }
          }
        }
        const side = (s: Set<number>) => {
          const l = { area: 0, sum: fromKeys(KEYS, () => 0) }
          for (const v of s) {
            const o = must(first.get(v))
            l.area += o.area
            for (const k of KEYS) {
              l.sum[k] += o.sum[k]
            }
          }
          return l
        }
        const [g, h_] = [side(p), side(q)]
        const v = cut / Math.sqrt(whole.area) - 0.9 * Math.sqrt(apart(g, h_)) + Math.abs(sum / whole.area - 0.5)
        if (v < low) {
          low = v
          halves = [p, q]
        }
      }
    }
    if (!halves) {
      uncut.add(id)
      continue
    }
    // Put both back together from their pieces, and say who is beside whom again.
    const lotOf = (s: Set<number>): Lot => {
      const l: Lot = {
        area: 0,
        sum: fromKeys(KEYS, () => 0),
        next: new Map(),
        cells: [],
        ground: whole.ground,
        wide: 0,
        flat: 0,
        high: 0,
        moat: 0,
        core: false,
      }
      for (const v of s) {
        const o = must(first.get(v))
        l.area += o.area
        l.high += o.high
        l.wide = Math.max(l.wide, o.wide)
        l.flat = Math.max(l.flat, o.flat)
        l.core ||= o.core
        for (const n of o.cells) {
          l.cells.push(n)
        }
        for (const k of KEYS) {
          l.sum[k] += o.sum[k]
        }
      }
      return l
    }
    const [p, q] = [lotOf(halves[0]), lotOf(halves[1])]
    const other = Math.max(...first.keys(), ...lots.keys()) + 1
    lots.set(id, p)
    lots.set(other, q)
    const now = new Map<number, number>()
    for (const [i, l] of lots) {
      for (const n of l.cells) {
        now.set(cell[n]!, i)
      }
    }
    for (const l of lots.values()) {
      l.next = new Map()
    }
    for (const [i, l] of first) {
      for (const [o, e] of l.next) {
        if (o > i && now.get(i) !== now.get(o)) {
          meet(must(now.get(i)), must(now.get(o)), 'open', e.open)
          meet(must(now.get(i)), must(now.get(o)), 'wall', e.wall)
        }
      }
    }
  }
  yield

  // ---- who gets what
  const list = [...lots.values()].sort((a, b) => b.area - a.area)
  const at = new Map([...lots].map(([id, l]) => [id, list.indexOf(l)]))
  const next = list.map((l) => [...l.next].map(([o, e]) => ({ zone: must(at.get(o)), ...e })))
  // A little of what this part fancies. Fire and chips need a reason.
  const taste = fromKeys(BIOMES, (b) => {
    const v = rng.range(-0.14, 0.14)
    return HEAT[b] === null || b === 'volcano' ? 0 : v
  })
  // The Swarf is where most of the chips are, if there are enough of them to speak of.
  const chips = Math.max(...list.map((l) => l.sum.slots / l.area))
  const much = chips > 0.09 ? Math.max(1, 0.45 / chips) : 1
  const feel = (m: Climate, flip: number): Climate => ({
    ...m,
    slots: m.slots * much,
    warm: Math.max(-1, Math.min(1, m.warm * flip * 1.45 - 0.95 * Math.max(0, m.up) + 0.3 * Math.max(0, -m.up))),
  })
  /** How good a world is, biome by biome and border by border. */
  const judge = (
    all: Array<{
      climate: Climate
      area: number
      core: boolean
      next: Array<{ zone: number; open: number; wall: number }>
    }>,
  ) => {
    const score = all.map((l) =>
      fromKeys(
        BIOMES,
        (b) =>
          (LATE.includes(b) ? 0 : WANTS[b](l.climate, l.area / total)) +
          taste[b] +
          (b === 'downtown' && l.core ? 3 : 0),
      ),
    )
    const value = (g: Array<Biome>) => {
      let v = 0
      g.forEach((b, i) => {
        // Nobody lives where nothing speaks for it.
        if (score[i]![b] < 0.12) {
          v -= 2.2
        }
        v += score[i]![b] * (0.6 + 0.4 * Math.min(1, all[i]!.area / (total / all.length)))
        if (g.indexOf(b) !== i) {
          v -= b === 'volcano' || b === 'swarf' ? 3 : 1.3
        }
        for (const e of all[i]!.next) {
          if (e.zone < i) {
            continue
          }
          const o = g[e.zone]!
          const [p, q] = [HEAT[b], HEAT[o]]
          const edge = Math.sqrt(Math.min(all[i]!.area, all[e.zone]!.area))
          const [on_, over] = [Math.min(1, e.open / (edge * 0.5)), Math.min(1, e.wall / (edge * 0.8))]
          if (o === b) {
            v -= (e.open > 1 ? 2.5 : 0) + 0.3 * over
          }
          if (p !== null && q !== null) {
            v -=
              Math.max(0, Math.abs(p - q) - 2) * (e.open > 1 ? 4 : 0) +
              0.05 * Math.abs(p - q) * on_ +
              (Math.abs(p - q) > 3 && e.open + e.wall > 1 ? 5 : 0)
          }
          // Dunes next to a rain forest look wrong, whatever the thermometer says.
          if (
            (b === 'desert' && (o === 'jungle' || o === 'swamp' || o === 'blossom')) ||
            (o === 'desert' && (b === 'jungle' || b === 'swamp' || b === 'blossom'))
          ) {
            v -= 0.4 * on_
          }
        }
      })
      // A world has a warm end and a cold end.
      const heats = g.map((b) => HEAT[b] ?? 0)
      return v + 0.3 * (Math.max(0, ...heats) - Math.min(0, ...heats))
    }
    /** Changes one or two at a time for as long as that helps. */
    const improve = (g: Array<Biome>) => {
      let now = value(g)
      for (let more = true; more;) {
        more = false
        for (let i = 0; i < g.length; i++) {
          for (const b of BIOMES) {
            const was = g[i]!
            if (b === was) {
              continue
            }
            g[i] = b
            const v = value(g)
            if (v > now + 1e-9) {
              now = v
              more = true
            } else {
              g[i] = was
            }
          }
          for (let j = i + 1; j < g.length; j++) {
            const [p, q] = [g[i]!, g[j]!]
            if (p === q) {
              continue
            }
            g[i] = q
            g[j] = p
            const v = value(g)
            if (v > now + 1e-9) {
              now = v
              more = true
            } else {
              g[i] = p
              g[j] = q
            }
          }
        }
      }
      return now
    }
    /** And then those that came later, the one that gains most first. How much better that is. */
    const settle = (g: Array<Biome>) => {
      all.forEach((l, i) => {
        for (const b of LATE) {
          score[i]![b] = WANTS[b](l.climate, l.area / total) + taste[b]
        }
      })
      const first = value(g)
      for (let now = first; ;) {
        let [best, i_, b_] = [now + 0.08, -1, g[0]!]
        for (let i = 0; i < g.length; i++) {
          if (!['downtown', 'volcano', 'swarf'].includes(g[i]!)) {
            for (const b of LATE) {
              const was = g[i]!
              g[i] = b
              const v = value(g)
              if (v > best) {
                ;[best, i_, b_] = [v, i, b]
              }
              g[i] = was
            }
          }
        }
        if (i_ < 0) {
          return now - first
        }
        g[i_] = b_
        now = best
      }
    }
    return { score, improve, settle }
  }
  // Which end is the warm one? Whichever suits the part better.
  let [top, given, turn] = [-Infinity, new Array<Biome>(), 1]
  for (const flip of [1, -1]) {
    const { score, improve, settle } = judge(
      list.map((l, i) => ({ climate: feel(mean(l), flip), area: l.area, core: l.core, next: next[i]! })),
    )
    let [most, own] = [-Infinity, new Array<Biome>()]
    for (let t = 0; t < 14; t++) {
      yield
      const g = list.map((_, i): Biome =>
        t !== 0
          ? BIOMES[rng.int(0, BIOMES.length - 1)]!
          : BIOMES.reduce((a, b) => (score[i]![b] > score[i]![a] ? b : a)),
      )
      const now = improve(g)
      if (now > most) {
        ;[most, own] = [now, g]
      }
    }
    most += 0.4 * settle(own)
    if (most > top) {
      ;[top, given, turn] = [most, own, flip]
    }
  }
  yield

  const standing = total
  total = ground

  // ---- the borders: smooth on open ground, exact at a wall
  const { zone } = map
  const who = new Int16Array(size).fill(-1)
  // Rims come last: they do as the ground beside them.
  const firm = on.map((v, n) => (v !== 0 && (thin[n] ?? 0) === 0 ? 1 : 0))
  list.forEach((l, i) => {
    for (const n of l.cells) {
      if ((firm[n] ?? 0) !== 0) {
        who[n] = i
      }
    }
  })
  // On open ground they wander, less so near a wall.
  {
    const was = who.slice()
    const at = (x: number, y: number) =>
      Math.min(w - 1, Math.max(0, Math.round((x - f.ox) / c - 0.5))) +
      w * Math.min(h - 1, Math.max(0, Math.round((y - f.oy) / c - 0.5)))
    for (let n = 0; n < size; n++) {
      if ((firm[n] ?? 0) === 0) {
        continue
      }
      const e = 17 * smooth(1, 12, room[n]! * c)
      if (e < c * 0.5) {
        continue
      }
      const [x, y] = [cx(n), cy(n)]
      const m = at(
        x + (noise(x * 0.034 + 7, y * 0.034) - 0.5) * e + (noise(x * 0.11, y * 0.11 + 3) - 0.5) * e * 0.12,
        y + (noise(x * 0.034, y * 0.034 + 31) - 0.5) * e + (noise(x * 0.11 + 5, y * 0.11) - 0.5) * e * 0.12,
      )
      if ((firm[m] ?? 0) !== 0 && Math.abs(z[m]! - z[n]!) < EASY) {
        who[n] = was[m]!
      }
    }
  }
  {
    const k = list.length
    let a = new Float32Array(size * k)
    for (let n = 0; n < size; n++) {
      if (who[n]! >= 0) {
        a[n * k + who[n]!] = 1
      }
    }
    for (let pass = 0; pass < 14; pass++) {
      yield
      const b = a.slice()
      for (let n = w; n < size - w; n++) {
        if ((firm[n] ?? 0) !== 0) {
          for (let side = 0; side < 4; side++) {
            const m = n + (side === 0 ? -1 : side === 1 ? 1 : side === 2 ? -w : w)
            if ((firm[m] ?? 0) === 0) {
              continue
            }
            const e = open(n, m) ? 0.5 : Math.abs(z[n]! - z[m]!) < 3 && steps[n]! + steps[m]! > 1 ? 0.35 : 0
            if (e !== 0) {
              for (let q = 0; q < k; q++) {
                b[n * k + q]! += e * a[m * k + q]!
              }
            }
          }
        }
      }
      for (let n = 0; n < size; n++) {
        let s = 0
        for (let q = 0; q < k; q++) {
          s += b[n * k + q]!
        }
        if (s !== 0) {
          for (let q = 0; q < k; q++) {
            b[n * k + q]! /= s
          }
        }
      }
      a = b
    }
    for (let n = 0; n < size; n++) {
      if ((firm[n] ?? 0) !== 0) {
        let q = who[n]!
        for (let i = 0; i < k; i++) {
          if (a[n * k + i]! > a[n * k + q]!) {
            q = i
          }
        }
        who[n] = q
      }
    }
  }
  yield
  // Two that got the same biome and lie side by side are one.
  for (let i = 0; i < list.length; i++) {
    for (const e of next[i]!) {
      if (given[i] === given[e.zone] && e.open > 1 && e.zone > i) {
        for (let n = 0; n < size; n++) {
          if (who[n] === e.zone) {
            who[n] = i
          }
        }
      }
    }
  }
  // What that cut loose goes back to its surroundings.
  {
    const seen = new Uint8Array(size)
    const parts: Array<Array<number>> = []
    for (let s = 0; s < size; s++) {
      if ((firm[s] ?? 0) === 0 || (seen[s] ?? 0) !== 0) {
        continue
      }
      const g = [s]
      seen[s] = 1
      for (let i_g = 0; i_g < g.length; i_g++) {
        const n = g[i_g]!
        for (const m of [n - 1, n + 1, n - w, n + w]) {
          if (m >= 0 && m < size && (firm[m] ?? 0) !== 0 && (seen[m] ?? 0) === 0 && open(n, m) && who[m] === who[s]) {
            seen[m] = 1
            g.push(m)
          }
        }
      }
      parts.push(g)
    }
    parts.sort((p, q) => p.length - q.length)
    for (const g of parts) {
      if (g.length * c * c > total * 0.03) {
        break
      }
      const votes = new Map<number, number>()
      const vote = (m: number, v: number) => votes.set(who[m]!, (votes.get(who[m]!) ?? 0) + v)
      const [own, tag] = [new Set(g), who[g[0]!]]
      for (const n of g) {
        for (const [dx, dy] of WAYS) {
          for (let e = 1; e < 6; e++) {
            const m = n + e * (dx + w * dy)
            if (m < 0 || m >= size || Math.abs((m % w) - (n % w)) > e || own.has(m)) {
              break
            }
            if ((firm[m] ?? 0) === 0) {
              continue
            }
            vote(m, ((e === 1 && open(n, m) ? 3 : 1) * (who[m] === tag ? 1.1 : 1)) / e)
            break
          }
        }
      }
      const to = [...votes].sort((p, q) => q[1] - p[1])[0]
      if (to) {
        for (const n of g) {
          who[n] = to[0]
        }
      }
    }
  }
  // Whoever came out of all this too small is taken in by the neighbor with the longest border.
  for (;;) {
    const area = list.map(() => 0)
    for (let n = 0; n < size; n++) {
      if ((firm[n] ?? 0) !== 0) {
        area[who[n]!]!++
      }
    }
    const i = area.findIndex((a) => a > 0 && a * c * c < 0.09 * standing)
    if (i < 0 || area.filter((a) => a > 0).length < 3) {
      break
    }
    const votes = new Map<number, number>()
    for (let n = 0; n < size; n++) {
      if ((firm[n] ?? 0) !== 0 && who[n] === i) {
        for (const [dx, dy] of WAYS) {
          for (let e = 1; e < 6; e++) {
            const m = n + e * (dx + w * dy)
            if (m < 0 || m >= size || Math.abs((m % w) - (n % w)) > e || ((firm[m] ?? 0) !== 0 && who[m] === i)) {
              break
            }
            if ((firm[m] ?? 0) !== 0) {
              votes.set(who[m]!, (votes.get(who[m]!) ?? 0) + 1 / e)
              break
            }
          }
        }
      }
    }
    const to = [...votes].sort((p, q) => q[1] - p[1])[0]
    if (!to) {
      break
    }
    for (let n = 0; n < size; n++) {
      if (who[n] === i) {
        who[n] = to[0]
      }
    }
  }
  {
    const d = new Float32Array(size).fill(1e9)
    const from: Array<number> = []
    const by = who.slice()
    for (let n = 0; n < size; n++) {
      if ((firm[n] ?? 0) !== 0) {
        d[n] = 0
        from.push(n)
      }
    }
    spread(
      w,
      h,
      from,
      d,
      () => 1,
      (m, n) => {
        by[m] = by[n]!
      },
    )
    for (let n = 0; n < size; n++) {
      if ((thin[n] ?? 0) !== 0) {
        who[n] = by[n]!
      }
    }
  }
  // The teeth of one gear, the fins of one block: all of them are one country, whoever has most of them.
  {
    const seen = new Uint8Array(size)
    for (let s = 0; s < size; s++) {
      if ((comb[s] ?? 0) === 0 || (on[s] ?? 0) === 0 || (seen[s] ?? 0) !== 0) {
        continue
      }
      const g = [s]
      const votes = new Map<number, number>()
      seen[s] = 1
      for (let i_g = 0; i_g < g.length; i_g++) {
        const n = g[i_g]!
        votes.set(who[n]!, (votes.get(who[n]!) ?? 0) + 1)
        for (const [dx, dy] of WAYS) {
          for (let e = 1; e < 7; e++) {
            const m = n + e * (dx + w * dy)
            if (m < 0 || m >= size || Math.abs((m % w) - (n % w)) > e) {
              break
            }
            if ((on[m] ?? 0) === 0) {
              continue
            }
            if ((comb[m] ?? 0) !== 0 && (seen[m] ?? 0) === 0 && Math.abs(z[m]! - z[n]!) < 9) {
              seen[m] = 1
              g.push(m)
            }
            break
          }
        }
      }
      if (g.length * c * c > 0.4 * ground) {
        continue
      }
      const to = [...votes].sort((p, q) => q[1] - p[1])[0]![0]
      for (const n of g) {
        who[n] = to
      }
    }
  }
  yield
  // Those that are left, by size.
  const size_ = list.map(() => 0)
  for (let n = 0; n < size; n++) {
    if ((on[n] ?? 0) !== 0) {
      size_[who[n]!]! += c * c
    }
  }
  let kept = list
    .map((_, i) => i)
    .filter((i) => (size_[i] ?? 0) !== 0)
    .sort((a, b) => size_[b]! - size_[a]!)
  for (let n = 0; n < size; n++) {
    if ((on[n] ?? 0) !== 0) {
      who[n] = kept.indexOf(who[n]!)
    }
  }
  // Walls, holes and the air round the part belong to the nearest ground.
  {
    const d = new Float32Array(size).fill(1e9)
    const from: Array<number> = []
    for (let n = 0; n < size; n++) {
      if ((on[n] ?? 0) !== 0) {
        zone[n] = who[n]!
        d[n] = 0
        from.push(n)
      }
    }
    spread(
      w,
      h,
      from,
      d,
      () => 1,
      (m, n) => {
        zone[m] = zone[n]!
      },
    )
  }
  yield
  for (let n = 0; n < size; n++) {
    map.room[n] = room[n]! * c
  }
  yield* map.mend()
  for (let i = 0; i < kept.length; i++) {
    size_[kept[i]!] = 0
  }
  for (let n = 0; n < size; n++) {
    if ((on[n] ?? 0) !== 0) {
      size_[kept[zone[n]!]!]! += c * c
    }
  }
  {
    const left = kept.filter((i) => (size_[i] ?? 0) !== 0)
    const now = kept.map((i) => left.indexOf(i))
    for (let n = 0; n < size; n++) {
      zone[n] = now[zone[n]!]!
    }
    kept = left
  }
  // ---- the countries themselves
  const touch = kept.map(() => new Map<number, { open: number; wall: number }>())
  for (let n = 0; n < size; n++) {
    for (const m of [n % w < w - 1 ? n + 1 : -1, n + w < size ? n + w : -1]) {
      if (m < 0 || zone[n] === zone[m] || off[n]! + off[m]! > 9) {
        continue
      }
      for (const [p = 0, q = 0] of [
        [zone[n], zone[m]],
        [zone[m], zone[n]],
      ] as const) {
        const e = touch[p]!.get(q) ?? { open: 0, wall: 0 }
        e[open(n, m) && (thin[n] ?? 0) === 0 && (thin[m] ?? 0) === 0 ? 'open' : 'wall'] += c
        touch[p]!.set(q, e)
      }
    }
  }
  // Some have grown since, or have new neighbors: is everybody still happy?
  const climates = kept.map((): Climate => fromKeys(KEYS, () => 0))
  for (let n = 0; n < size; n++) {
    if ((on[n] ?? 0) !== 0) {
      for (const k of KEYS) {
        climates[zone[n]!]![k] += (facts[k][n]! * c * c) / size_[kept[zone[n]!]!]!
      }
    }
  }
  const facing = touch.map((m) => [...m].map(([zone, e]) => ({ zone, ...e })))
  const felt = climates.map((m) => feel(m, turn))
  const final = kept.map((was) => given[was]!)
  const happy = (town: number) => {
    const { improve, settle } = judge(
      kept.map((was, i) => ({ climate: felt[i]!, area: size_[was]!, core: i === town, next: facing[i]! })),
    )
    improve(final)
    settle(final)
  }
  happy(core >= 0 ? zone[core]! : -1)
  map.crown = (id) => {
    const old = final.indexOf('downtown')
    if (old >= 0) {
      final[old] = final[id]!
    }
    final[id] = 'downtown'
    happy(id)
    final.forEach((b, i) => {
      map.zones[i]!.biome = b
    })
  }
  yield
  kept.forEach((was, i) => {
    const own = new Uint8Array(size)
    let spot = -1
    for (let n = 0; n < size; n++) {
      if ((on[n] ?? 0) !== 0 && zone[n] === i) {
        spot = n
        if ((free[n] ?? 0) !== 0) {
          own[n] = 1
        }
      }
    }
    const d = edt(own, w, h)
    for (let n = 0; n < size; n++) {
      if (d[n]! > d[spot]!) {
        spot = n
      }
    }
    map.zones.push({
      id: i,
      biome: final[i]!,
      x: cx(spot),
      y: cy(spot),
      z: z[spot]!,
      r: Math.max(1, d[spot]! * c),
      area: size_[was]!,
      climate: felt[i]!,
      share: size_[was]! / total,
      next: facing[i]!,
    })
  })
  yield
  // Below everything: always dark, so always the same.
  const below = features
    .filter((q) => (q.kind === 'underside' || q.kind === 'undercut') && q.up.z < -0.5)
    .sort((a, b) => b.area - a.area)
  if (below.length !== 0) {
    const q = below[0]!
    map.cave = map.zones.length
    const a = below.reduce((s, v) => s + v.area, 0)
    map.zones.push({
      id: map.cave,
      biome: 'glow',
      x: q.at.x,
      y: q.at.y,
      z: q.at.z,
      r: Math.max(2, q.width / 2),
      area: a,
      climate: {
        warm: 0,
        wet: 0.8,
        up: -1,
        shut: 1,
        steps: 0,
        pits: 0,
        drains: 0,
        slots: 0,
        shallow: 0,
        main: 0,
        mid: 0,
      },
      share: 0,
      next: [],
    })
  }
  yield* map.done()
  return map
}
