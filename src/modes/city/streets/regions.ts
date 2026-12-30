/** A region is ground at one height. This works out which ground belongs to which region and which bosses are landmarks already. */
import type { Steps } from '../plan/pace'
import { bosses, type Mayor } from '../plan/build'
import { contours, edt, type Field, type P2, type Plateau, resample } from './grid'

/** Ground at one height, in one piece or with water, holes and walls in between. */
export interface Region {
  f: Field
  /** Which streets are its own. */
  index: number
  ps: Array<Plateau>
  z: number
  area: number
  /** The box round all of it. */
  box: Plateau
  inside: (n: number) => boolean
  style: 'city' | 'oldtown' | 'suburb'
  /** Distance to the nearest edge that matters to a road: small holes do not. */
  room: Float32Array
  /** Turned to suit the longest straight edge. */
  angle: number
  core: P2
  place: number
  value: (x: number, y: number) => number
  /** Where the rails run on this ground: industry likes that. */
  dirty: P2 | null
  sites: Array<{ x: number; y: number; r: number }>
  /** No road gets here, so nobody drives. */
  carless?: boolean
  /** Nobody can get there at all: it stays wild. */
  empty?: boolean
  /** Fewer ways out than were hoped for. */
  doors?: number
}
export function* regionOf(m: Mayor, ps: Array<Plateau>, style: Region['style'], place: number): Steps<Region> {
  const { f, rng } = m
  const ids = new Set(ps.map((p) => p.id + 1))
  const box: Plateau = {
    ...ps[0]!,
    x0: Math.min(...ps.map((p) => p.x0)),
    y0: Math.min(...ps.map((p) => p.y0)),
    x1: Math.max(...ps.map((p) => p.x1)),
    y1: Math.max(...ps.map((p) => p.y1)),
  }
  const inside = (n: number) => ids.has(f.comp[n]!) && m.occ[n] !== 1
  // Holes smaller than a block do not get a road round them.
  const w = box.x1 - box.x0 + 7
  const h = box.y1 - box.y0 + 7
  const solid = new Uint8Array(w * h)
  const cell = (i: number, j: number) => {
    const [x, y] = [i + box.x0 - 3, j + box.y0 - 3]
    return x < 0 || y < 0 || x >= f.nx || y >= f.ny ? -1 : x + f.nx * y
  }
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const n = cell(i, j)
      solid[i + w * j] = n >= 0 && inside(n) ? 1 : 0
    }
  }
  yield
  const seen = new Uint8Array(w * h)
  for (let s = 0; s < solid.length; s++) {
    if ((solid[s] ?? 0) !== 0 || (seen[s] ?? 0) !== 0) {
      continue
    }
    const all = [s]
    seen[s] = 1
    let border = false
    for (let i = 0; i < all.length; i++) {
      const n = all[i]!
      const x = n % w
      if (x === 0 || x === w - 1 || n < w || n >= w * (h - 1)) {
        border = true
      }
      for (const q of [n - 1, n + 1, n - w, n + w]) {
        if (q >= 0 && q < solid.length && (solid[q] ?? 0) === 0 && (seen[q] ?? 0) === 0) {
          seen[q] = 1
          all.push(q)
        }
      }
    }
    if (!border && all.length * f.c * f.c < 46) {
      for (const n of all) {
        solid[n] = 1
      }
    }
  }
  yield
  const d = edt(solid, w, h)
  yield
  const room = new Float32Array(f.nx * f.ny)
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const n = cell(i, j)
      if (n >= 0) {
        room[n] = d[i + w * j]! * f.c
      }
    }
  }
  yield
  // The way most of its edge runs.
  const votes = new Float32Array(30)
  for (const l of contours(f, (n) => room[n]!, 0.6, box)) {
    const p = resample(l, 1.5, true)
    p.forEach((a, i) => {
      const b = p[(i + 2) % p.length]!
      const c = p[(i + 1) % p.length]!
      if (Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) > 0.12) {
        return
      }
      const t = ((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI + 720) % 90
      votes[Math.round(t / 3) % 30]! += 1
    })
  }
  yield
  let best = 0
  for (let i = 1; i < 30; i++) {
    if (votes[i]! > votes[best]! * 1.15) {
      best = i
    }
  }
  let angle = ((best * 3 * Math.PI) / 180) % (Math.PI / 2)
  if (angle > Math.PI / 4) {
    angle -= Math.PI / 2
  }
  // Downtown is where there is most room, pulled towards the middle.
  const area = ps.reduce((n, p) => n + p.area, 0)
  const big = [...ps].sort((a, b) => b.area - a.area)[0]!
  let mx = 0,
    my = 0,
    c = 0
  const cells: Array<number> = []
  for (let y = big.y0; y <= big.y1; y += 6) {
    for (let x = big.x0; x <= big.x1; x += 6) {
      const n = x + f.nx * y
      if (f.comp[n] !== big.id + 1) {
        continue
      }
      mx += f.px(x)
      my += f.py(y)
      c++
      cells.push(n)
    }
  }
  const mid: P2 = c !== 0 ? [mx / c, my / c] : big.spot
  const reach = Math.sqrt(area)
  let core: P2 = big.spot
  let top = -Infinity
  // The middle of town is where the map says there is one.
  const { biomes } = m.level
  const urban = (q: P2) => biomes.at(...q, big.z) === 'downtown'
  const some = cells.some((n) => urban([f.px(n % f.nx), f.py(Math.floor(n / f.nx))]))
  for (const n of cells) {
    const q: P2 = [f.px(n % f.nx), f.py(Math.floor(n / f.nx))]
    const v =
      Math.min(room[n]!, 14) -
      (Math.hypot(q[0] - mid[0], q[1] - mid[1]) / reach) * 26 +
      rng.next() * 2 -
      (some && !urban(q) ? 60 : 0)
    if (v > top) {
      top = v
      core = q
    }
  }
  const wide = Math.max(10, reach * 0.17)
  // A second, smaller middle on big ground.
  let second: P2 | null = null
  if (area > 9000) {
    let far = 0
    for (const n of cells) {
      const q: P2 = [f.px(n % f.nx), f.py(Math.floor(n / f.nx))]
      const v = Math.min(Math.hypot(q[0] - core[0], q[1] - core[1]), wide * 3.4) + Math.min(room[n]!, 12) * 0.8
      if (v > far && urban(q)) {
        far = v
        second = q
      }
    }
  }
  const value = (x: number, y: number) => {
    const a = Math.exp(-((x - core[0]) ** 2 + (y - core[1]) ** 2) / (2 * wide * wide))
    const b = second ? 0.55 * Math.exp(-((x - second[0]) ** 2 + (y - second[1]) ** 2) / (wide * wide)) : 0
    return Math.max(a, b)
  }
  return {
    f,
    index: -1,
    ps,
    z: big.z,
    area,
    box,
    inside,
    style,
    room,
    angle,
    core,
    place,
    value,
    dirty: null,
    sites: [],
  }
}
/** Bosses on this ground are landmarks already: the part put them there. */
export const reserve = (m: Mayor, r: Region) => {
  // One with seats cut into it already is a theatre, and the city builds its own somewhere else.
  const own = r.ps
    .flatMap((p) => bosses(r.f, p))
    .filter((b) => !m.trade || !m.shows.some((s) => Math.hypot(s.x - b.x, s.y - b.y) < 1))
  for (const b of own) {
    m.level.islands.push({ ...b, kind: b.kind ?? m.kinds.shift() })
  }
  return own.length
}
