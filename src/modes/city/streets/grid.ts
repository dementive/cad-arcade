/** Grids of numbers laid over the part (heights, distances, plateaus) and the small tools that work on them: seeded random numbers, distance fields, blurring and outlines. */
import { must, or } from '../../../core/must'
import type { Steps } from '../plan/pace'
import type { Part } from '../../../core/part'

export type P2 = [number, number]

/** Seeded random, so a part always grows the same city. */
export class Rng {
  private s: number
  constructor(s: number) {
    this.s = s
  }
  next = () => {
    this.s = (this.s + 0x6d2b79f5) | 0
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  range = (a: number, b: number) => a + (b - a) * this.next()
  int = (a: number, b: number) => Math.floor(this.range(a, b + 1))
  pick = <T>(list: ReadonlyArray<T>): T => list[Math.floor(this.next() * list.length)]!
  chance = (p: number) => this.next() < p
}

/** One connected, level, up-facing area. */
export interface Plateau {
  id: number
  z: number
  area: number
  /** Cell bounds. */
  x0: number
  y0: number
  x1: number
  y1: number
  /** Radius of the biggest circle that fits, and where. */
  inradius: number
  spot: P2
  /** Share of its border where the part rises, against dropping away. */
  walled: number
  /** How far it rises there, near enough. */
  rise: number
  /** A step built into a slope. */
  step: boolean
}

/** What a level piece of a hillside has to be, to be worth a bank: half as wide, and as big; how far it stays from the brink; and how much room the bank of the next one up takes. */
const BENCH = [3.4, 220, 2.6, 2.4]

/** The part seen straight from above, as a height map. There is one down, and it is -Z. */
export class Field {
  readonly c: number
  readonly nx: number
  readonly ny: number
  readonly ox: number
  readonly oy: number
  readonly height: Float32Array
  /** How steep the metal is: rise over run. */
  readonly steep: Float32Array
  /** The triangle on top. */
  readonly tri: Int32Array
  /** Plateau id + 1, or 0. */
  readonly comp: Int32Array
  /** Distance to the border of the cell's own plateau. */
  readonly dist: Float32Array
  plateaus: Array<Plateau> = []

  private readonly flat: Uint8Array

  private readonly part: Part
  constructor(part: Part, cell = 0.25) {
    this.part = part
    const pad = 4
    this.c = cell
    this.ox = part.min.x - pad * cell
    this.oy = part.min.y - pad * cell
    this.nx = Math.ceil(part.size.x / cell) + pad * 2
    this.ny = Math.ceil(part.size.y / cell) + pad * 2
    const { nx, ny } = this
    this.height = new Float32Array(nx * ny).fill(-Infinity)
    this.steep = new Float32Array(nx * ny).fill(9)
    this.tri = new Int32Array(nx * ny).fill(-1)
    this.flat = new Uint8Array(nx * ny)
    this.comp = new Int32Array(nx * ny)
    this.dist = new Float32Array(nx * ny)
    this.lift = new Float32Array(nx * ny)
    this.hill = new Uint16Array(nx * ny)
  }
  /** Looks at the part from above, and finds the level ground. */
  *look(): Steps {
    const { part, flat, nx, ny, c: cell } = this
    const pos = part.geometry.getAttribute('position').array
    for (let t = 0; t < pos.length; t += 9) {
      if (t % 900 === 0) {
        yield
      }
      const ax = pos[t]!,
        ay = pos[t + 1]!,
        az = pos[t + 2]!
      const bx = pos[t + 3]!,
        by = pos[t + 4]!,
        bz = pos[t + 5]!
      const cx = pos[t + 6]!,
        cy = pos[t + 7]!,
        cz = pos[t + 8]!
      const nzz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      if (nzz <= 1e-9) {
        continue
      }
      const nxx = (by - ay) * (cz - az) - (bz - az) * (cy - ay)
      const nyy = (bz - az) * (cx - ax) - (bx - ax) * (cz - az)
      const tan = Math.hypot(nxx, nyy) / nzz
      const x0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - this.ox) / cell - 0.5))
      const x1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) - this.ox) / cell - 0.5))
      const y0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - this.oy) / cell - 0.5))
      const y1 = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) - this.oy) / cell - 0.5))
      for (let y = y0; y <= y1; y++) {
        if (y % 24 === 0 && x1 - x0 > 60) {
          yield
        }
        const py = this.oy + (y + 0.5) * cell
        for (let x = x0; x <= x1; x++) {
          const px = this.ox + (x + 0.5) * cell
          const u = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / nzz
          const v = ((cx - bx) * (py - by) - (cy - by) * (px - bx)) / nzz
          const w = ((ax - cx) * (py - cy) - (ay - cy) * (px - cx)) / nzz
          if (u < -1e-6 || v < -1e-6 || w < -1e-6) {
            continue
          }
          const z = az - (nxx * (px - ax) + nyy * (py - ay)) / nzz
          const n = x + nx * y
          if (z > this.height[n]!) {
            this.height[n] = z
            this.steep[n] = tan
            this.tri[n] = t / 9
            flat[n] = tan < 0.02 ? 1 : 0
          }
        }
      }
    }
    yield
    yield* this.terrace(1.6, 1.25)
    yield
    yield* this.findPlateaus(flat)
  }

  /**
   * A hillside stays a hillside. Only where it is so gentle that a step up to `step` high makes room for a street with houses on both sides is it built up level: the crown of a round
   * part, the top of a dome. What falls away from there is a bank, and all the rest is the part's own slope (see `hills.ts`).
   */
  private *terrace(step: number, tan: number): Steps {
    const { nx, ny, height, steep, flat, c, hill } = this
    const seen = new Uint8Array(nx * ny)
    const ok = (n: number) => (flat[n] ?? 0) === 0 && steep[n]! <= tan
    for (let s = 0; s < nx * ny; s++) {
      if (s % 20000 === 0) {
        yield
      }
      if ((seen[s] ?? 0) !== 0 || !ok(s)) {
        continue
      }
      const cells = [s]
      seen[s] = 1
      let top = -Infinity
      let low = Infinity
      for (let i = 0; i < cells.length; i++) {
        const n = cells[i]!
        top = Math.max(top, height[n]!)
        low = Math.min(low, height[n]!)
        for (const m of [n - 1, n + 1, n - nx, n + nx]) {
          if (
            (seen[m] ?? 0) === 0 &&
            ok(m) &&
            Math.abs(height[m]! - height[n]!) < (Math.max(steep[m]!, steep[n]!) + 0.1) * c * 1.5
          ) {
            seen[m] = 1
            cells.push(m)
          }
        }
      }
      if (cells.length * c * c < 70 || top - low < 0.5) {
        continue
      }
      // Not worth it for the thin round of an edge.
      const wide = (cells.length * c * c) / Math.max(1, Math.sqrt(cells.length) * c)
      if (wide < 3) {
        continue
      }
      // Where the levels begin is up to the hillside: so that as much of it as can be is on one level, and that is its crown, or its widest shoulder.
      const bins = new Float32Array(Math.ceil((top - low) / 0.2) + 1)
      for (const n of cells) {
        bins[Math.floor((top - height[n]!) / 0.2)]!++
      }
      const [per, best] = [Math.round(step / 0.2), { v: -1, from: 0 }]
      for (let from = 0; from < per; from++) {
        let [v, sum] = [0, 0]
        for (let i = 0; i < bins.length; i++) {
          if (i % per === from) {
            v += sum * sum
            sum = 0
          }
          sum += bins[i]!
        }
        v += sum * sum
        if (v > best.v * 1.02) {
          best.v = v
          best.from = from
        }
      }
      const begin = top + (best.from !== 0 ? (per - best.from) * 0.2 : 0)
      const id = ++this.hills
      const band = new Map<number, number>()
      for (const n of cells) {
        hill[n] = id
        band.set(n, Math.floor((begin - height[n]!) / step))
      }
      yield
      // One piece of one level at a time, from the top down.
      const done = new Set<number>()
      const high = [...cells].sort((a, b) => must(band.get(a)) - must(band.get(b)))
      yield
      for (const s of high) {
        if (done.has(s)) {
          continue
        }
        const [k, piece] = [must(band.get(s)), [s]]
        done.add(s)
        let [x0, x1, y0, y1] = [nx, 0, ny, 0]
        for (let i_piece = 0; i_piece < piece.length; i_piece++) {
          const n = piece[i_piece]!
          const x = n % nx
          const y = (n - x) / nx
          x0 = Math.min(x0, x)
          x1 = Math.max(x1, x)
          y0 = Math.min(y0, y)
          y1 = Math.max(y1, y)
          for (const m of [n - 1, n + 1, n - nx, n + nx]) {
            if (!done.has(m) && band.get(m) === k) {
              done.add(m)
              piece.push(m)
            }
          }
        }
        if (piece.length * c * c < BENCH[1]! || Math.min(x1 - x0, y1 - y0) * c < BENCH[0]! * 2) {
          continue
        }
        const [w, h] = [x1 - x0 + 3, y1 - y0 + 3]
        const inside = new Uint8Array(w * h)
        for (const n of piece) {
          inside[(n % nx) - x0 + 1 + w * (Math.floor(n / nx) - y0 + 1)] = 1
        }
        const room = edt(inside, w, h)
        yield
        let most = 0
        for (const v of room) {
          most = Math.max(most, v)
        }
        if (most * c < BENCH[0]!) {
          continue
        }
        // Not out to the brink, where it would be a wall: there it leaves room for a bank.
        const brink = new Uint8Array(w * h).fill(1)
        for (const n of piece) {
          if (this.brink(n)) {
            brink[(n % nx) - x0 + 1 + w * (Math.floor(n / nx) - y0 + 1)] = 0
          }
        }
        const off = edt(brink, w, h)
        yield
        // Below the next level up it leaves room for the bank of that one.
        const foot = new Uint8Array(w * h).fill(1)
        for (const n of piece) {
          for (const m of [n - 1, n + 1, n - nx, n + nx]) {
            if (this.lift[m]! > 0.3) {
              foot[(n % nx) - x0 + 1 + w * (Math.floor(n / nx) - y0 + 1)] = 0
            }
          }
        }
        const below = edt(foot, w, h)
        yield
        for (let i = 0; i < inside.length; i++) {
          if (below[i]! * c < BENCH[3]!) {
            inside[i] = 0
          }
        }
        let z = -Infinity
        for (const n of piece) {
          if ((inside[(n % nx) - x0 + 1 + w * (Math.floor(n / nx) - y0 + 1)] ?? 0) !== 0) {
            z = Math.max(z, height[n]! - 0.05)
          }
        }
        const bare = piece.filter(
          (n) => z - height[n]! > 0.35 && off[(n % nx) - x0 + 1 + w * (Math.floor(n / nx) - y0 + 1)]! * c < BENCH[2]!,
        )
        for (const n of bare) {
          inside[(n % nx) - x0 + 1 + w * (Math.floor(n / nx) - y0 + 1)] = 0
        }
        // And without the thin ends it would have where two levels run together.
        const left = edt(inside, w, h)
        yield
        const core = edt(
          Uint8Array.from(left, (v) => (v * c > 2 ? 0 : 1)),
          w,
          h,
        )
        for (let i = 0; i < inside.length; i++) {
          if (core[i]! * c > 2) {
            inside[i] = 0
          }
        }
        yield
        for (const n of piece) {
          if ((inside[(n % nx) - x0 + 1 + w * (Math.floor(n / nx) - y0 + 1)] ?? 0) === 0) {
            continue
          }
          this.lift[n] = Math.max(0, z - height[n]!) + 1e-3
          height[n] = z
          flat[n] = 1
        }
      }
    }
  }
  /** Whether the ground breaks off next to a cell, or bends away over an edge. */
  brink(n: number) {
    const { height, steep, nx, c } = this
    for (const d of [-1, 1, -nx, nx]) {
      const m = n + d
      if (!(height[m]! > height[n]! - (Math.max(steep[m]!, steep[n]!) + 0.1) * c * 1.5 - 0.25)) {
        return true
      }
      if (steep[m + d]! - steep[n]! > 0.4 && height[m + d]! < height[n]!) {
        return true
      }
    }
    return false
  }
  /** Which hillside this belongs to, from 1, also where that was built up level; 0 where it is none. */
  readonly hill: Uint16Array
  private hills = 0
  /** Where the ground was built up into steps, and by how much. */
  readonly lift: Float32Array

  private *findPlateaus(flat: Uint8Array): Steps {
    const { nx, ny, height, comp, c } = this
    const stack: Array<number> = []
    for (let seed = 0; seed < nx * ny; seed++) {
      if (seed % 20000 === 0) {
        yield
      }
      if ((flat[seed] ?? 0) === 0 || (comp[seed] ?? 0) !== 0) {
        continue
      }
      const id = this.plateaus.length + 1
      const z = height[seed]!
      const p: Plateau = {
        id: id - 1,
        z,
        area: 0,
        x0: nx,
        y0: ny,
        x1: 0,
        y1: 0,
        inradius: 0,
        spot: [0, 0],
        walled: 0,
        rise: 0,
        step: this.lift[seed]! > 0,
      }
      comp[seed] = id
      stack.push(seed)
      let up = 0
      let edge = 0
      const rises: Array<number> = []
      while (stack.length !== 0) {
        const n = must(stack.pop())
        const x = n % nx
        const y = (n - x) / nx
        p.area += c * c
        p.x0 = Math.min(p.x0, x)
        p.x1 = Math.max(p.x1, x)
        p.y0 = Math.min(p.y0, y)
        p.y1 = Math.max(p.y1, y)
        for (const m of [n - 1, n + 1, n - nx, n + nx]) {
          if (comp[m] === id) {
            continue
          }
          if ((flat[m] ?? 0) !== 0 && (comp[m] ?? 0) === 0 && Math.abs(height[m]! - z) < 0.03) {
            comp[m] = id
            stack.push(m)
          } else {
            edge++
            if (height[m]! > z) {
              up++
              // Look a little further, over the fillet at the foot of the wall.
              if (up % 9 === 1) {
                let h = height[m]!
                for (let q = 2; q < 14; q++) {
                  h = Math.max(h, height[n + (m - n) * q] ?? h)
                }
                rises.push(h - z)
              }
            }
          }
        }
      }
      p.walled = up / edge
      rises.sort((a, b) => a - b)
      p.rise = rises[rises.length >> 1] ?? 0
      this.plateaus.push(p)
      yield
    }
    // Drop specks, then measure how far every cell is from its plateau's border.
    for (const p of this.plateaus) {
      const w = p.x1 - p.x0 + 3
      const h = p.y1 - p.y0 + 3
      const inside = new Uint8Array(w * h)
      for (let y = p.y0; y <= p.y1; y++) {
        for (let x = p.x0; x <= p.x1; x++) {
          if (comp[x + nx * y] === p.id + 1) {
            inside[x - p.x0 + 1 + w * (y - p.y0 + 1)] = 1
          }
        }
      }
      yield
      const d = p.area > 2 ? blur(edt(inside, w, h), w, h, p.area > 200 ? 3 : 1) : new Float32Array(w * h)
      for (let y = p.y0; y <= p.y1; y++) {
        for (let x = p.x0; x <= p.x1; x++) {
          const n = x + nx * y
          if (comp[n] !== p.id + 1) {
            continue
          }
          const v = d[x - p.x0 + 1 + w * (y - p.y0 + 1)]! * c
          this.dist[n] = v
          if (v > p.inradius) {
            p.inradius = v
            p.spot = [this.px(x), this.py(y)]
          }
        }
      }
    }
  }

  px = (x: number) => this.ox + (x + 0.5) * this.c
  py = (y: number) => this.oy + (y + 0.5) * this.c
  at = (x: number, y: number) => {
    const i = Math.floor((x - this.ox) / this.c)
    const j = Math.floor((y - this.oy) / this.c)
    return i < 0 || j < 0 || i >= this.nx || j >= this.ny ? -1 : i + this.nx * j
  }
  heightAt = (x: number, y: number) => {
    const n = this.at(x, y)
    return n < 0 ? -Infinity : this.height[n]!
  }
  plateauAt = (x: number, y: number) => {
    const n = this.at(x, y)
    return n < 0 ? -1 : this.comp[n]! - 1
  }
  /** Smooth lookup of any array laid out like the field. */
  sample = (a: Float32Array, x: number, y: number) => {
    const fx = Math.min(this.nx - 1.001, Math.max(0, (x - this.ox) / this.c - 0.5))
    const fy = Math.min(this.ny - 1.001, Math.max(0, (y - this.oy) / this.c - 0.5))
    const i = Math.floor(fx)
    const j = Math.floor(fy)
    const u = fx - i
    const v = fy - j
    const n = i + this.nx * j
    return (a[n]! * (1 - u) + a[n + 1]! * u) * (1 - v) + (a[n + this.nx]! * (1 - u) + a[n + this.nx + 1]! * u) * v
  }
}

/** Distance, in cells, of every inside cell to the nearest outside one (exact, Felzenszwalb). */
export const edt = (inside: Uint8Array, w: number, h: number) => {
  const far = 1e9
  const g = new Float32Array(w * h)
  for (let i = 0; i < g.length; i++) {
    g[i] = (inside[i] ?? 0) !== 0 ? far : 0
  }
  const n = Math.max(w, h)
  const f = new Float64Array(n)
  const d = new Float64Array(n)
  const v = new Int32Array(n)
  const z = new Float64Array(n + 1)
  const run = (len: number) => {
    let k = 0
    v[0] = 0
    z[0] = -Infinity
    z[1] = Infinity
    for (let q = 1; q < len; q++) {
      let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!)
      while (s <= z[k]!) {
        k--
        s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!)
      }
      k++
      v[k] = q
      z[k] = s
      z[k + 1] = Infinity
    }
    k = 0
    for (let q = 0; q < len; q++) {
      while (z[k + 1]! < q) {
        k++
      }
      d[q] = (q - v[k]!) * (q - v[k]!) + f[v[k]!]!
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      f[y] = g[x + w * y]!
    }
    run(h)
    for (let y = 0; y < h; y++) {
      g[x + w * y] = d[y]!
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      f[x] = g[x + w * y]!
    }
    run(w)
    for (let x = 0; x < w; x++) {
      g[x + w * y] = Math.max(0, Math.sqrt(d[x]!) - 0.5)
    }
  }
  return g
}

export const blur = (a: Float32Array, w: number, h: number, passes = 1) => {
  let src = a
  for (let p = 0; p < passes; p++) {
    const out = new Float32Array(src)
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const n = x + w * y
        if (src[n]! <= 0) {
          continue
        }
        out[n] =
          (src[n]! * 4 +
            (src[n - 1]! + src[n + 1]! + src[n - w]! + src[n + w]!) * 2 +
            src[n - w - 1]! +
            src[n - w + 1]! +
            src[n + w - 1]! +
            src[n + w + 1]!) /
          16
      }
    }
    src = out
  }
  return src
}

/** Closed loops where `value` crosses `iso`, with the high side on the left. */
export const contours = (
  f: Field,
  value: (n: number) => number,
  iso: number,
  box?: Pick<Plateau, 'x0' | 'y0' | 'x1' | 'y1'>,
): Array<Array<P2>> => {
  const { nx } = f
  const x0 = Math.max(0, (box?.x0 ?? 0) - 2)
  const y0 = Math.max(0, (box?.y0 ?? 0) - 2)
  const x1 = Math.min(f.nx - 2, (box?.x1 ?? f.nx) + 2)
  const y1 = Math.min(f.ny - 2, (box?.y1 ?? f.ny) + 2)
  // Each crossing sits on a grid edge: 2n for the edge to the right of node n, 2n + 1 for the one above it.
  const next = new Map<number, number>()
  const point = new Map<number, P2>()
  const cross = (e: number) => {
    if (point.has(e)) {
      return e
    }
    const n = e >> 1
    const m = (e & 1) !== 0 ? n + nx : n + 1
    const a = value(n) - iso
    const b = value(m) - iso
    const t = Math.min(0.98, Math.max(0.02, a / (a - b)))
    const x = f.px(n % nx)
    const y = f.py(Math.floor(n / nx))
    point.set(e, (e & 1) !== 0 ? [x, y + t * f.c] : [x + t * f.c, y])
    return e
  }
  // Every node is asked about once: the row above is the next row below.
  let low = new Uint8Array(nx + 1)
  let high = new Uint8Array(nx + 1)
  for (let x = x0; x <= x1 + 1; x++) {
    low[x] = value(x + nx * y0) > iso ? 1 : 0
  }
  for (let y = y0; y <= y1; y++, [low, high] = [high, low]) {
    for (let x = x0; x <= x1 + 1; x++) {
      high[x] = value(x + nx * (y + 1)) > iso ? 1 : 0
    }
    for (let x = x0; x <= x1; x++) {
      const n = x + nx * y
      const code = low[x]! | (low[x + 1]! << 1) | (high[x + 1]! << 2) | (high[x]! << 3)
      if (code === 0 || code === 15) {
        continue
      }
      const B = 2 * n
      const R = 2 * (n + 1) + 1
      const T = 2 * (n + nx)
      const L = 2 * n + 1
      const link = (p: number, q: number) => next.set(cross(p), cross(q))
      if (code === 1) {
        link(B, L)
      } else if (code === 2) {
        link(R, B)
      } else if (code === 3) {
        link(R, L)
      } else if (code === 4) {
        link(T, R)
      } else if (code === 5) {
        link(B, R)
        link(T, L)
      } else if (code === 6) {
        link(T, B)
      } else if (code === 7) {
        link(T, L)
      } else if (code === 8) {
        link(L, T)
      } else if (code === 9) {
        link(B, T)
      } else if (code === 10) {
        link(R, T)
        link(L, B)
      } else if (code === 11) {
        link(R, T)
      } else if (code === 12) {
        link(L, R)
      } else if (code === 13) {
        link(B, R)
      } else if (code === 14) {
        link(L, B)
      }
    }
  }
  const loops: Array<Array<P2>> = []
  while (next.size !== 0) {
    const start = must(next.keys().next().value, 'value')
    const loop: Array<P2> = []
    let e = start
    while (next.has(e)) {
      loop.push(must(point.get(e)))
      const to: number = must(next.get(e))
      next.delete(e)
      e = to
    }
    if (e === start && loop.length > 3) {
      loops.push(loop)
    }
  }
  return loops
}

export const signedArea = (loop: Array<P2>) => {
  let s = 0
  for (let i = 0; i < loop.length; i++) {
    const [ax, ay] = loop[i]!
    const [bx, by] = loop[(i + 1) % loop.length]!
    s += ax * by - bx * ay
  }
  return s / 2
}

export const pathLength = (path: Array<P2>, closed = false) => {
  let s = 0
  for (let i = 1; i < path.length; i++) {
    s += Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1])
  }
  if (closed) {
    s += Math.hypot(path[0]![0] - path[path.length - 1]![0], path[0]![1] - path[path.length - 1]![1])
  }
  return s
}

/** The same path with points `step` apart. A closed path does not repeat its first point. */
export const resample = (path: Array<P2>, step: number, closed = false): Array<P2> => {
  const total = pathLength(path, closed)
  const n = Math.max(closed ? 3 : 1, Math.round(total / step))
  const src = closed ? [...path, path[0]] : path
  const out: Array<P2> = []
  let i = 1
  let done = 0
  for (let k = 0; k < (closed ? n : n + 1); k++) {
    const want = (k / n) * total
    while (i < src.length - 1 && done + Math.hypot(src[i]![0] - src[i - 1]![0], src[i]![1] - src[i - 1]![1]) < want) {
      done += Math.hypot(src[i]![0] - src[i - 1]![0], src[i]![1] - src[i - 1]![1])
      i++
    }
    const len = or(Math.hypot(src[i]![0] - src[i - 1]![0], src[i]![1] - src[i - 1]![1]), 1)
    const t = Math.min(1, Math.max(0, (want - done) / len))
    out.push([src[i - 1]![0] + (src[i]![0] - src[i - 1]![0]) * t, src[i - 1]![1] + (src[i]![1] - src[i - 1]![1]) * t])
  }
  return out
}

export const smoothLoop = (path: Array<P2>, rounds: number): Array<P2> => {
  let p = path
  const n = p.length
  for (let r = 0; r < rounds; r++) {
    p = p.map(([x, y], i) => {
      const a = p[(i + n - 1) % n]!
      const b = p[(i + 1) % n]!
      return [(a[0] + 2 * x + b[0]) / 4, (a[1] + 2 * y + b[1]) / 4]
    })
  }
  return p
}

/** Douglas-Peucker for a closed loop. */
export const simplify = (loop: Array<P2>, tolerance: number): Array<P2> => {
  const keep = new Uint8Array(loop.length)
  let far = 0
  for (let i = 1; i < loop.length; i++) {
    if (
      Math.hypot(loop[i]![0] - loop[0]![0], loop[i]![1] - loop[0]![1]) >
      Math.hypot(loop[far]![0] - loop[0]![0], loop[far]![1] - loop[0]![1])
    ) {
      far = i
    }
  }
  keep[0] = keep[far] = 1
  const n = loop.length
  const todo: Array<[number, number]> = [
    [0, far],
    [far, n],
  ]
  while (todo.length !== 0) {
    const [a, b] = must(todo.pop())
    const [ax, ay] = loop[a]!
    const [bx, by] = loop[b % n]!
    const len = or(Math.hypot(bx - ax, by - ay), 1e-9)
    let worst = tolerance
    let at = -1
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((loop[i]![0] - ax) * (by - ay) - (loop[i]![1] - ay) * (bx - ax)) / len
      if (d > worst) {
        worst = d
        at = i
      }
    }
    if (at >= 0) {
      keep[at] = 1
      todo.push([a, at], [at, b])
    }
  }
  return loop.filter((_, i) => (keep[i] ?? 0) !== 0)
}
