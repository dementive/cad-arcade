// The block: what is in every tile, the smooth ground made from it and the ways home. Runs without a screen.
import { must } from '../../core/must'
import { seeded } from '../../core/random'
import { FINDS } from './finds'
import {
  canDrill,
  CLEAN,
  COOLANT,
  GOODS,
  H,
  HARD,
  HAZARD,
  HOT,
  N,
  OPEN,
  layerAt,
  LAYERS,
  R,
  ROOMS,
  RUBBLE,
  SHELL,
  STOCK,
  TAP,
  W,
} from './rules'
import { hollowness, type Slice } from './slice'

/** Rows of the field above the top of the block. */
export const SKY = 2
export const FW = W * N
export const FH = (H + SKY) * N
/** What can lie in a tile: nothing, a good (1 up), a job box, or a find (20 up). */
export const BOX = 19
export const FIND = 20
/** The pad in front of the shop: middle column, and how many each side. */
export const PAD = W / 2
export const PAD_HALF = 3
/** Tops of the vise jaws stick up this far. */
export const JAW = 2

const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  }
  return h >>> 0
}
const cellHash = (x: number, y: number, s: number) => {
  let h = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + s, 2147483647 ^ 0x5bd1e995)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** Soft noise, 0 to 1. */
const noise = (x: number, y: number, s = 0) => {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  let [u, v] = [x - i, y - j]
  u = u * u * (3 - 2 * u)
  v = v * v * (3 - 2 * v)
  const [a, b, c, d] = [cellHash(i, j, s), cellHash(i + 1, j, s), cellHash(i, j + 1, s), cellHash(i + 1, j + 1, s)]
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

export interface Place {
  name: string
  fact: string
  x: number
  y: number
  size: number
  inPart: boolean
  tiles: Array<number>
}
/** One of the parts in the bar: its cut, where that lies, and how much of its skin of stock can be got at and is off. */
export interface Copy {
  slice: Slice
  x: number
  y: number
  total: number
  done: number
}
/** `made` tells one block from another, so that a save never lands in a block it was not dug in. */
export interface Saved {
  made: number
  open: string
  gone: string
  seen: string
  moved?: Array<number>
  bare?: string
}

const pack = (test: (i: number) => boolean, n: number) => {
  const bytes = new Uint8Array(Math.ceil(n / 8))
  for (let i = 0; i < n; i++) {
    if (test(i)) {
      bytes[i >> 3]! |= 1 << (i & 7)
    }
  }
  let s = ''
  for (const b of bytes) {
    s += String.fromCharCode(b)
  }
  return btoa(s)
}
const unpack = (text: string, n: number) => {
  const s = atob(text)
  if (s.length !== Math.ceil(n / 8)) {
    throw new Error('Another block.')
  }
  return (i: number) => !(((s.charCodeAt(i >> 3) >> (i & 7)) & 1) === 0)
}

/** The block: what is in every tile, the smooth ground made from it, and the ways home. Runs without a screen. */
export class World {
  kind = new Uint8Array(W * H).fill(STOCK)
  /** In the metal. */
  ore = new Uint8Array(W * H)
  /** Lying about in the open. */
  loot = new Uint8Array(W * H)
  seen = new Uint8Array(W * H)
  /** 1 where the ground goes, once dug, right through to the rest of the part behind the cut. */
  deep = new Uint8Array(W * H)
  copies: Array<Copy> = []
  /** Which copy a tile lies on or beside, plus one. */
  copyOf = new Uint8Array(W * H)
  /** The stock against a part: which copy, plus one; 8 more when nobody can get at it, so that it does not count. */
  skin = new Uint8Array(W * H)
  /** Skin that is off. */
  bare = new Uint8Array(W * H)
  /** For a tile inside the metal, the nearest piece of skin: that decides how it shines. */
  near = new Int32Array(W * H).fill(-1)
  /** Skin that came off since the simulation last looked. */
  bared: Array<number> = []
  /** Which place a tile belongs to, plus one. */
  placeOf = new Uint8Array(W * H)
  places: Array<Place> = []
  private readonly madeOf: number = 2166136261
  /** The saved tunnels fitted; or were dug in another bar, and are here as far as they go. */
  kept = false
  carried = false
  /** Distance to the outline of the part, in tiles, below zero inside. Same grid as `field`. */
  part = new Float32Array(FW * FH).fill(2)
  /** Distance to anything solid, below zero inside. */
  field = new Float32Array(FW * FH)
  private rough = new Float32Array(FW * FH)
  /** On the way home from each open tile, in the row for y = -1 first: moves up, sideways and down. Infinity in `cost` where there is none. */
  cost = new Float32Array(W * (H + 1)).fill(Infinity)
  ways = new Int32Array(W * (H + 1)).fill(-1)
  gary = { x: 0, y: 0 }
  /** Tiles whose ground changed since the picture last looked. */
  changed: Array<number> = []
  private readonly fresh: { kind: Uint8Array; ore: Uint8Array; loot: Uint8Array }

  constructor(slices: Array<Slice>, saved?: Saved | null) {
    this.lay(slices)
    this.make()
    this.fresh = { kind: this.kind.slice(), ore: this.ore.slice(), loot: this.loot.slice() }
    for (let i = 0; i < W * H; i++) {
      this.madeOf = Math.imul(this.madeOf ^ (this.kind[i]! + this.ore[i]! * 8 + this.loot[i]! * 911), 16777619) >>> 0
    }
    if (saved) {
      const same = saved.made === this.madeOf
      try {
        if (same) {
          this.restore(saved)
        } else {
          this.carry(saved)
        }
        this.kept = same
        this.carried = !same
      } catch {
        Object.assign(this, {
          kind: this.fresh.kind.slice(),
          ore: this.fresh.ore.slice(),
          loot: this.fresh.loot.slice(),
          bare: new Uint8Array(W * H),
        })
      }
    }
    this.tally()
    this.refresh(0, -SKY, W, H)
    this.homes()
    this.changed = []
  }

  at(x: number, y: number) {
    return x < 0 || x >= W || y >= H ? HARD : y < 0 ? (x < JAW || x >= W - JAW ? HARD : OPEN) : this.kind[x + y * W]!
  }
  open(x: number, y: number) {
    return this.at(x, y) === OPEN
  }
  /** Was it the machine that opened this? */
  dug(t: number) {
    return this.kind[t] === OPEN && this.fresh.kind[t] !== OPEN && this.fresh.kind[t] !== SHELL
  }
  /** Smooth ground: distance to the nearest wall from anywhere. */
  dist(x: number, y: number, f = this.field) {
    const above = Math.max(0, -y - SKY + 0.6)
    const u = Math.min(FW - 1.001, Math.max(0, x * N - 0.5))
    const v = Math.min(FH - 1.001, Math.max(0, (Math.max(y, -SKY + 0.6) + SKY) * N - 0.5))
    const [i, j] = [u | 0, v | 0]
    const [a, b] = [u - i, v - j]
    const k = i + j * FW
    return (f[k]! * (1 - a) + f[k + 1]! * a) * (1 - b) + (f[k + FW]! * (1 - a) + f[k + FW + 1]! * a) * b + above
  }
  fits(x: number, y: number) {
    return this.dist(x, y, this.part) >= R + 0.08
  }
  /** Stock with nothing but the part to hold on to. */
  clings(x: number, y: number) {
    return y >= 0 && y < H && this.skin[x + y * W]! > 0 && canDrill(this.at(x, y))
  }
  /** Something to stand on: stock, or the part, even if there is half a tile of air over it. */
  floor(x: number, y: number) {
    return !this.open(x, y + 1) || !this.fits(x + 0.5, y + 1.5)
  }
  /** How high the machine sits in a tile: on the stock below, or on the part where that has nothing left on it. */
  seat(x: number, y: number) {
    let at = y + 1 - R - 0.02
    const below = this.at(x, y + 1)
    if (below === OPEN || below === SHELL) {
      while (at < y + 1.4 && this.dist(x + 0.5, at + 0.04, this.part) > R + 0.02) {
        at += 0.04
      }
    }
    return at
  }
  /** Is there room beside the part to get from one tile to the next? */
  gap(x0: number, y0: number, x1: number, y1: number) {
    // Asked for the same neighbours all the time, and the part does not move.
    const [i, j] = [Math.min(x0, x1), Math.min(y0, y1)]
    const known = Number.isInteger(x0) && j >= 0 ? i * 2 + j * W * 2 + (y0 === y1 ? 0 : 1) : -1
    if (known >= 0 && (this.gaps[known] ?? 0) !== 0) {
      return this.gaps[known] === 1
    }
    const free = this.wide(x0, y0, x1, y1)
    if (known >= 0) {
      this.gaps[known] = free ? 1 : 2
    }
    return free
  }
  private gaps = new Uint8Array(W * (H + 1) * 2)
  private wide(x0: number, y0: number, x1: number, y1: number) {
    for (const k of [0, 0.25, 0.5, 0.75, 1]) {
      if (this.dist(x0 + (x1 - x0) * k + 0.5, y0 + (y1 - y0) * k + 0.5, this.part) < R + 0.04) {
        return false
      }
    }
    return true
  }

  /** The parts in the bar, and the stock that touches them. */
  private lay(slices: Array<Slice>) {
    this.copies = slices.map((slice, i) => ({
      slice,
      x: Math.floor((W - slice.w) / 2),
      y: ROOMS[i]!.top + (i !== 0 ? Math.max(0, Math.floor((ROOMS[i]!.high + 4 - slice.h) / 2)) : 0),
      total: 0,
      done: 0,
    }))
    this.copies.forEach(({ slice, x: px, y: py }, c) => {
      for (let j = 0; j < slice.h * N; j++) {
        for (let i = 0; i < slice.w * N; i++) {
          this.part[i + px * N + (j + (py + SKY) * N) * FW] = slice.sdf[i + j * slice.w * N]!
        }
      }
      for (let y = 0; y < slice.h; y++) {
        for (let x = 0; x < slice.w; x++) {
          const t = x + px + (y + py) * W
          this.copyOf[t] = c + 1
          const d = this.dist(x + px + 0.5, y + py + 0.5, this.part)
          if (d > -0.15 && d < 1) {
            this.skin[t] = c + 1
          }
          if (d > -0.15 && (d < 1.5 || (slice.back[x + y * slice.w] ?? 0) !== 0)) {
            this.deep[t] = 1
          }
        }
      }
    })
  }
  /** Where the machine fits, if there were no stock at all: from the sides of the bar inwards. */
  private free() {
    const seen = new Uint8Array(W * H)
    const queue = [JAW]
    seen[JAW] = 1
    for (let q = 0; q < queue.length; q++) {
      const [x, y] = [queue[q]! % W, (queue[q]! / W) | 0]
      for (const [dx, dy] of SIDES) {
        const [i, j] = [x + dx, y + dy]
        if (
          j < 0 ||
          i < JAW ||
          i >= W - JAW ||
          j >= H - 2 ||
          (seen[i + j * W] ?? 0) !== 0 ||
          !this.fits(i + 0.5, j + 0.5) ||
          !this.gap(x, y, i, j)
        ) {
          continue
        }
        seen[i + j * W] = 1
        queue.push(i + j * W)
      }
    }
    return seen
  }

  private make() {
    const rnd = seeded(hash(this.copies[0]!.slice.id) ^ 0x5eed)
    const salt = Math.floor(rnd() * 1e6)
    const at = (x: number, y: number) => x + y * W
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (x < JAW || x >= W - JAW || y >= H - 2) {
          this.kind[at(x, y)] = HARD
        } else if (!this.fits(x + 0.5, y + 0.5)) {
          this.kind[at(x, y)] = SHELL
        }
      }
    }
    for (let x = PAD - PAD_HALF; x <= PAD + PAD_HALF; x++) {
      this.kind[at(x, 0)] = HARD
    }
    const free = this.free()

    // Hollows of the parts. Their mouths keep a plug, so that they are found and not just fallen into.
    this.copies.forEach(({ slice, x: x0, y: y0 }) => {
      const solid = (x: number, y: number) => this.dist(x + x0 + 0.5, y + y0 + 0.5, this.part) < 0.1
      const hollow = hollowness(solid, slice.w, slice.h)
      const inside = (x: number, y: number) =>
        x >= x0 && y >= y0 && x < x0 + slice.w && y < y0 + slice.h ? hollow[x - x0 + (y - y0) * slice.w] : 0
      const names = new Map<string, Array<Place>>()
      const done = new Uint8Array(W * H)
      for (let y = y0; y < y0 + slice.h; y++) {
        for (let x = x0; x < x0 + slice.w; x++) {
          if ((inside(x, y) ?? 0) === 0 || (done[at(x, y)] ?? 0) !== 0) {
            continue
          }
          const tiles = [at(x, y)]
          done[tiles[0]!] = 1
          for (let q = 0; q < tiles.length; q++) {
            const [cx, cy] = [tiles[q]! % W, (tiles[q]! / W) | 0]
            for (const [dx, dy] of SIDES) {
              if ((inside(cx + dx, cy + dy) ?? 0) !== 0 && (done[at(cx + dx, cy + dy)] ?? 0) === 0) {
                done[at(cx + dx, cy + dy)] = 1
                tiles.push(at(cx + dx, cy + dy))
              }
            }
          }
          for (const t of tiles) {
            this.deep[t] = 1
          }
          // What is closed all round, or too narrow, stays full of stock until the whole part is clean.
          if (tiles.filter((t) => free[t]! !== 0).length < 4) {
            continue
          }
          const own = new Set(tiles)
          // How far in from the mouth, through anything that is not the part.
          const far = new Map<number, number>()
          const queue = tiles.filter((t) =>
            SIDES.some(([dx, dy]) => {
              const [x, y] = [(t % W) + dx, ((t / W) | 0) + dy]
              return !own.has(at(x, y)) && !solid(x - x0, y - y0)
            }),
          )
          queue.forEach((t) => far.set(t, 0))
          for (let q = 0; q < queue.length; q++) {
            for (const [dx, dy] of SIDES) {
              const n = queue[q]! + dx + dy * W
              if (own.has(n) && !far.has(n)) {
                far.set(n, must(far.get(queue[q]!)) + 1)
                queue.push(n)
              }
            }
          }
          const shaft = tiles.filter((t) => inside(t % W, (t / W) | 0) === 1).length < tiles.length * 0.5
          const plug = shaft ? 1 : 2
          const big = tiles.length > 170
          const list = tiles.filter(
            (t) =>
              (far.get(t) ?? 99) >= plug &&
              this.kind[t] !== HARD &&
              ((free[t] ?? 0) !== 0 || this.kind[t] === SHELL) &&
              (!big || noise((t % W) * 0.16, ((t / W) | 0) * 0.21, salt + 9) > 0.4),
          )
          if (list.filter((t) => this.kind[t] === STOCK).length < 3) {
            continue
          }
          for (const t of list) {
            this.kind[t] = OPEN
          }
          const xs = tiles.map((t) => t % W)
          const ys = tiles.map((t) => (t / W) | 0)
          const [cx, cy] = [
            xs.reduce((a, b) => a + b, 0) / tiles.length + 0.5,
            ys.reduce((a, b) => a + b, 0) / tiles.length + 0.5,
          ]
          const wide = ((Math.max(...xs) - Math.min(...xs) + 1) * slice.mm).toFixed(1)
          const tall = ((Math.max(...ys) - Math.min(...ys) + 1) * slice.mm).toFixed(1)
          const label = slice.labels
            .map((l) => ({
              l,
              d: Math.min(...tiles.map((t) => Math.hypot((t % W) + 0.5 - l.x - x0, ((t / W) | 0) + 0.5 - l.y - y0))),
            }))
            .filter((o) => o.d < 1.2 && o.l.hole === shaft)
            .sort((a, b) => a.d - b.d)[0]?.l
          const place: Place = {
            name: label ? label.name[0]!.toUpperCase() + label.name.slice(1) : shaft ? 'Slot' : 'Pocket',
            fact: label ? label.fact : `${wide} x ${tall} mm`,
            x: cx,
            y: cy,
            size: list.length,
            inPart: true,
            tiles: list,
          }
          names.set(place.name, [...(names.get(place.name) ?? []), place])
          this.addPlace(place)
        }
      }
      for (const list of names.values()) {
        if (list.length > 1) {
          list.forEach((p, i) => {
            p.name += ` ${i + 1}`
          })
        }
      }
    })

    // Caves in the billet itself: more of them when the part has nowhere to go.
    const roomy = this.places.reduce((n, p) => n + Math.min(120, p.size), 0)
    const want = roomy > 300 ? 7 : roomy > 100 ? 10 : 14
    for (let tries = 0, made = 0; made < want && tries < 900; tries++) {
      const y = Math.round(10 + rnd() * (H - 40))
      const x = Math.round(JAW + 6 + rnd() * (W - JAW * 2 - 12))
      const [rx, ry] = [2.6 + rnd() * 3.4, 1.4 + rnd() * 1.7]
      const tiles: Array<number> = []
      let clear = true
      for (let j = Math.floor(y - ry - 2); j <= y + ry + 2 && clear; j++) {
        for (let i = Math.floor(x - rx - 2); i <= x + rx + 2; i++) {
          if (this.at(i, j) !== STOCK || (this.skin[at(i, j)] ?? 0) !== 0) {
            clear = false
            break
          }
          const wob = 0.75 + noise(i * 0.6, j * 0.6, salt) * 0.5
          if (((i - x) / rx) ** 2 + ((j - y) / ry) ** 2 < wob && j <= y + ry * 0.7) {
            tiles.push(at(i, j))
          }
        }
      }
      if (!clear || tiles.length < 9) {
        continue
      }
      for (const t of tiles) {
        this.kind[t] = OPEN
      }
      const words = POCKETS[Math.floor(rnd() * POCKETS.length)]!
      this.addPlace({
        name: words[0],
        fact: words[1],
        x: x + 0.5,
        y: y + 0.5,
        size: tiles.length,
        inPart: false,
        tiles,
      })
      made++
    }
    // The bottom.
    const bottom: Array<number> = []
    for (let j = H - 12; j < H - 2; j++) {
      for (let i = JAW; i < W - JAW; i++) {
        if (((i - W / 2 + 0.5) / 13) ** 2 + ((j - H + 2) / 9.5) ** 2 < 1) {
          this.kind[at(i, j)] = OPEN
          this.ore[at(i, j)] = 0
          bottom.push(at(i, j))
        }
      }
    }
    this.gary = { x: W / 2 + 5.5, y: H - 2 }
    this.addPlace({
      name: 'The bottom',
      fact: 'There is a light on.',
      x: W / 2,
      y: H - 6,
      size: bottom.length,
      inPart: false,
      tiles: bottom,
    })

    // What is in the metal. A big part leaves less of it, so what is left has more in it.
    const rich = LAYERS.map((l, i) => {
      const end = LAYERS[i + 1]?.top ?? H - 12
      let stock = 0
      for (let t = l.top * W; t < end * W; t++) {
        if (this.kind[t] === STOCK && (free[t] ?? 0) !== 0) {
          stock++
        }
      }
      return Math.max(1, Math.min(1.7, 0.74 / (stock / ((W - JAW * 2) * (end - l.top)))))
    })
    // Over the first part there is little room, and the first trips have to pay for something.
    const early = this.copies[0]!.y + 3
    for (let y = 1; y < H - 2; y++) {
      for (let x = JAW; x < W - JAW; x++) {
        const t = at(x, y)
        if (this.kind[t] !== STOCK) {
          continue
        }
        const vein = noise(x * 0.33, y * 0.4, salt + 1)
        if (rnd() < (0.035 + Math.max(0, vein - 0.46) * 0.62) * rich[layerAt(y)]! * (y < early ? 1.7 : 1)) {
          this.ore[t] = 1 + this.goodAt(y, rnd)
        } else if (y > HAZARD.coolant && noise(x * 0.42, y * 0.55, salt + 2) > 0.86) {
          this.kind[t] = COOLANT
        } else if (y > HAZARD.hot && noise(x * 0.3, y * 0.34, salt + 3) > 0.84) {
          this.kind[t] = HOT
        } else if (y > HAZARD.rubble && rnd() < 0.03) {
          this.kind[t] = RUBBLE
        } else if (y > HAZARD.tap && rnd() < 0.032) {
          this.kind[t] = TAP
        }
      }
    }
    // The first trip always has something to carry home, on both sides.
    for (const side of [-1, 1]) {
      for (const [dx, dy, g] of [
        [5, 1, 0],
        [6, 2, 0],
        [5, 3, 0],
        [7, 4, 1],
        [5, 5, 0],
        [6, 7, 1],
        [8, 6, 0],
        [4, 8, 1],
      ] as const) {
        if (this.kind[at(PAD + side * dx, dy)]! === STOCK) {
          this.ore[at(PAD + side * dx, dy)] = 1 + g
        }
      }
    }

    this.connect()

    // Loot lies on the floors, and only where somebody can get at it.
    const home = this.reach()
    // About as much to find in every part, however many hollows it has: a box in the two biggest, something in all of them.
    const inPart = this.copies.map((_, c) =>
      this.places.filter((p) => p.inPart && this.copyOf[p.tiles[0]!] === c + 1).sort((a, b) => b.size - a.size),
    )
    const much = (p: Place) => 2 + Math.round(Math.sqrt(p.size) * (p.inPart ? 0.85 : 0.5))
    const fair = inPart.map((list) => Math.min(1, 15 / list.reduce((n, p) => n + much(p), 1)))
    for (const p of this.places) {
      const c = p.inPart ? this.copyOf[p.tiles[0]!]! - 1 : -1
      const floors = p.tiles.filter(
        (t) => this.kind[t] === OPEN && (home[t] ?? 0) !== 0 && !this.open(t % W, ((t / W) | 0) + 1),
      )
      if (p === this.places[this.places.length - 1]) {
        continue
      }
      floors.sort(() => rnd() - 0.5)
      const n = Math.min(floors.length, c < 0 ? much(p) : Math.max(1, Math.round(much(p) * fair[c]!)))
      floors.slice(0, n).forEach((t, i) => {
        this.loot[t] =
          i === 0 && (c < 0 ? p.size > 18 : inPart[c]!.indexOf(p) < 2)
            ? BOX
            : 1 + Math.min(GOODS.length - 1, this.goodAt(Math.min(H, ((t / W) | 0) + (p.inPart ? 34 : 16)), rnd))
      })
    }
    // Finds, each at about its own depth.
    FINDS.forEach((f, i) => {
      for (let tries = 0; tries < 400; tries++) {
        const y = Math.round(f.from + rnd() * (f.to - f.from) + (tries > 250 ? (rnd() - 0.5) * 30 : 0))
        const t = at(JAW + Math.floor(rnd() * (W - JAW * 2)), Math.min(H - 14, Math.max(2, y)))
        if (this.kind[t] !== STOCK || (home[t] ?? 0) === 0 || this.ore[t]! >= FIND) {
          continue
        }
        this.ore[t] = FIND + i
        break
      }
    })
    for (let t = 0; t < W * H; t++) {
      if ((home[t] ?? 0) === 0 && this.kind[t] !== OPEN) {
        this.ore[t] = 0
      }
    }
    this.dress(home, free)
  }

  /** Which skin counts: what the machine can take off. The rest, and what fills the closed hollows, goes last of all. */
  private dress(home: Uint8Array, free: Uint8Array) {
    const queue: Array<number> = []
    for (let t = 0; t < W * H; t++) {
      if ((this.copyOf[t] ?? 0) === 0 || this.kind[t] === HARD) {
        continue
      }
      const [x, y] = [t % W, (t / W) | 0]
      if ((this.skin[t] ?? 0) === 0 && (free[t] ?? 0) === 0 && this.dist(x + 0.5, y + 0.5, this.part) > -0.15) {
        this.skin[t] = this.copyOf[t]!
      }
      if ((this.skin[t] ?? 0) === 0) {
        continue
      }
      let can = !((home[t] ?? 0) === 0)
      if (this.kind[t] === SHELL) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            can ||= y + dy >= 0 && !((home[t + dx + dy * W] ?? 0) === 0)
          }
        }
      }
      if (!can) {
        this.skin[t]! += 8
      }
      this.near[t] = t
      queue.push(t)
    }
    for (let q = 0; q < queue.length; q++) {
      for (const [dx, dy] of SIDES) {
        const n = queue[q]! + dx + dy * W
        if (
          n >= 0 &&
          n < W * H &&
          (this.copyOf[n] ?? 0) !== 0 &&
          this.near[n]! < 0 &&
          this.dist((n % W) + 0.5, ((n / W) | 0) + 0.5, this.part) < 0.1
        ) {
          this.near[n] = this.near[queue[q]!]!
          queue.push(n)
        }
      }
    }
  }
  private tally() {
    for (const c of this.copies) {
      c.total = c.done = 0
    }
    for (let t = 0; t < W * H; t++) {
      if ((this.skin[t] ?? 0) !== 0 && this.skin[t]! < 8) {
        const c = this.copies[this.skin[t]! - 1]!
        c.total++
        c.done += this.bare[t]!
      }
    }
  }
  private strip(t: number) {
    const skin = this.skin[t] ?? 0
    if (skin === 0 || (this.bare[t] ?? 0) !== 0) {
      return
    }
    this.bare[t] = 1
    if (skin < 8) {
      this.copies[skin - 1]!.done++
    }
    this.bared.push(t)
  }
  /** Been in: what was open from the start counts from now. */
  enter(p: Place) {
    if (p.inPart) {
      for (const t of p.tiles) {
        this.strip(t)
      }
    }
  }
  /** Brushing past takes off what is loose, and what was open already counts from now. */
  touch(x: number, y: number) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const k = this.at(x + dx, y + dy)
        const t = x + dx + (y + dy) * W
        if (y + dy < 0 || (this.skin[t] ?? 0) === 0 || (this.bare[t] ?? 0) !== 0) {
          continue
        }
        if (k === OPEN) {
          this.strip(t)
        } else if (k === SHELL) {
          this.clear(x + dx, y + dy)
        }
      }
    }
  }
  /** Which part is nearest, and where on it that is, in a few words. */
  whereIs(x: number, y: number) {
    const off = (c: Copy) => Math.max(c.y - y, y - c.y - c.slice.h, 0)
    const copy = this.copies.reduce((a, c, i) => (off(c) < off(this.copies[a]!) ? i : a), 0)
    const c = this.copies[copy]!
    const p = y >= 0 ? this.places[this.placeOf[Math.floor(x) + Math.floor(y) * W]! - 1] : undefined
    if (p?.inPart) {
      return { copy, text: p.name }
    }
    const d = this.dist(x, y, this.part)
    if (d > 1.9) {
      const gap = Math.max(off(c), c.x - x, x - c.x - c.slice.w, 0)
      if (gap < 2) {
        return { copy, text: 'Beside it' }
      }
      return {
        copy,
        text: `${(gap * c.slice.mm).toFixed(1)} mm ${y < c.y ? 'above' : y > c.y + c.slice.h ? 'below' : 'beside'} it`,
      }
    }
    const e = 0.3
    const [nx, ny] = [
      this.dist(x + e, y, this.part) - this.dist(x - e, y, this.part),
      this.dist(x, y + e, this.part) - this.dist(x, y - e, this.part),
    ]
    return {
      copy,
      text:
        Math.abs(ny) > Math.abs(nx) * 0.8
          ? ny < 0
            ? 'On top of it'
            : 'Underneath it'
          : nx < 0
            ? 'Its left side'
            : 'Its right side',
    }
  }
  /** How clean a part is, 0 to 1. */
  share(c: number) {
    const { total, done } = must(this.copies[c], 'copy')
    return Math.min(1, done / Math.max(1, Math.ceil(total * CLEAN)))
  }
  /** Everything that is still on it. */
  rest(c: number) {
    const list = []
    for (let t = 0; t < W * H; t++) {
      if ((this.skin[t]! & 7) === c + 1 && (this.bare[t] ?? 0) === 0) {
        list.push(t)
      }
    }
    return list
  }

  private addPlace(p: Place) {
    this.places.push(p)
    for (const t of p.tiles) {
      this.placeOf[t] = this.places.length
    }
  }

  goodAt(y: number, rnd: () => number) {
    const odds = GOODS.map(
      (g) => g.much * Math.max(0, y < g.best ? (y - g.from) / (g.best - g.from) : (g.to - y) / (g.to - g.best)),
    )
    let k = rnd() * odds.reduce((a, b) => a + b, 0)
    for (let i = 0; i < odds.length; i++) {
      if ((k -= odds[i]!) < 0) {
        return i
      }
    }
    return y < 40 ? 0 : GOODS.length - 1
  }

  /** Every tile the machine can get to from the top without a charge: it cannot drill up, and sideways it needs a floor. */
  reach() {
    const seen = new Uint8Array(W * H)
    const queue: Array<number> = []
    const visit = (x: number, y: number) => {
      const t = x + y * W
      if ((seen[t] ?? 0) === 0) {
        seen[t] = 1
        queue.push(t)
      }
    }
    for (let x = JAW; x < W - JAW; x++) {
      if (this.kind[x] === OPEN || canDrill(this.kind[x]!)) {
        visit(x, 0)
      }
    }
    for (let q = 0; q < queue.length; q++) {
      const [x, y] = [queue[q]! % W, (queue[q]! / W) | 0]
      const floor = this.floor(x, y)
      for (const [dx, dy] of SIDES) {
        const [i, j] = [x + dx, y + dy]
        if (j < 0) {
          continue
        }
        const k = this.at(i, j)
        if (
          k === OPEN
            ? this.fits(i + 0.5, j + 0.5) && this.gap(x, y, i, j)
            : canDrill(k) && (this.clings(i, j) || (dy >= 0 && (dy === 1 || floor))) && this.gap(x, y, i, j)
        ) {
          visit(i, j)
        }
      }
    }
    return seen
  }

  private roomy(t: number) {
    return this.kind[t] === OPEN && this.fits((t % W) + 0.5, ((t / W) | 0) + 0.5)
  }
  /** Whether a good piece of a place, or all of a small one, cannot be got to. */
  sealed(p: Place, reach: Uint8Array) {
    const free = p.tiles.filter((t) => this.roomy(t))
    const out = free.filter((t) => (reach[t] ?? 0) === 0).length
    return out > 8 || (out > 0 && out * 2 > free.length)
  }

  /** Opens a way through the stock into everything that has none. */
  private connect() {
    for (let round = 0; round < 60; round++) {
      const home = this.reach()
      const lost = this.places.find((p) => this.sealed(p, home))
      if (!lost) {
        return
      }
      // The biggest piece of it that nobody can get to.
      const left = new Set(lost.tiles.filter((t) => (home[t] ?? 0) === 0 && this.roomy(t)))
      let goal = new Set<number>()
      while (left.size > 0) {
        const t = must(left.values().next().value, 'tile')
        const piece = new Set([t])
        const queue = [t]
        left.delete(t)
        for (let q = 0; q < queue.length; q++) {
          const n = queue[q]!
          for (const [dx, dy] of SIDES) {
            const m = n + dx + dy * W
            if (left.has(m) && this.gap(n % W, (n / W) | 0, m % W, (m / W) | 0)) {
              left.delete(m)
              piece.add(m)
              queue.push(m)
            }
          }
        }
        if (piece.size > goal.size) {
          goal = piece
        }
      }
      // Cheapest way from anywhere that can be reached, by a plain relaxing queue: this runs a handful of times at most.
      const cost = new Float64Array(W * H).fill(Infinity)
      const from = new Int32Array(W * H).fill(-1)
      let edge: Array<number> = []
      for (let t = 0; t < W * H; t++) {
        if ((home[t] ?? 0) !== 0) {
          cost[t] = 0
          edge.push(t)
        }
      }
      while (edge.length !== 0) {
        const next = new Set<number>()
        for (const t of edge) {
          for (const [dx, dy] of SIDES) {
            const [x, y] = [(t % W) + dx, ((t / W) | 0) + dy]
            const k = this.at(x, y)
            if (k === HARD || y < 1 || !this.fits(x + 0.5, y + 0.5) || !this.gap(t % W, (t / W) | 0, x, y)) {
              continue
            }
            const c = cost[t]! + (k === OPEN ? 0.4 : 1)
            if (c < cost[x + y * W]! - 1e-9) {
              cost[x + y * W] = c
              from[x + y * W] = t
              next.add(x + y * W)
            }
          }
        }
        edge = [...next]
      }
      let end = -1
      for (const t of goal) {
        if (end < 0 || cost[t]! < cost[end]!) {
          end = t
        }
      }
      if (end < 0 || cost[end] === Infinity) {
        lost.tiles = []
        continue
      }
      for (let t = end; from[t]! >= 0; t = from[t]!) {
        for (const n of [t, from[t]!]) {
          if (this.kind[n] !== HARD) {
            this.kind[n] = OPEN
            this.ore[n] = 0
          }
        }
      }
    }
  }

  /** Works the smooth ground out again for the tiles from (x0, y0) up to (x1, y1). */
  refresh(x0: number, y0: number, x1: number, y1: number) {
    const i0 = Math.max(0, x0 * N)
    const i1 = Math.min(FW, x1 * N)
    const j0 = Math.max(0, (y0 + SKY) * N)
    const j1 = Math.min(FH, (y1 + SKY) * N)
    // Exact distance to the nearest tile of the other sort, up to a tile and a half.
    const M = 4
    const [a0, a1, b0, b1] = [Math.max(0, i0 - M), Math.min(FW, i1 + M), Math.max(0, j0 - M), Math.min(FH, j1 + M)]
    for (let ty = Math.floor(b0 / N) - SKY; ty * N < b1 - SKY * N; ty++) {
      for (let tx = Math.floor(a0 / N); tx * N < a1; tx++) {
        const mine = this.open(tx, ty)
        const others: Array<number> = []
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            if (this.open(tx + dx, ty + dy) !== mine) {
              others.push(dx, dy)
            }
          }
        }
        for (let j = Math.max(b0, (ty + SKY) * N); j < Math.min(b1, (ty + SKY + 1) * N); j++) {
          for (let i = Math.max(a0, tx * N); i < Math.min(a1, (tx + 1) * N); i++) {
            const [px, py] = [(i + 0.5) / N - tx, (j + 0.5) / N - SKY - ty]
            let best = 2.25
            for (let o = 0; o < others.length; o += 2) {
              const ex = Math.max(others[o]! - px, 0, px - others[o]! - 1)
              const ey = Math.max(others[o + 1]! - py, 0, py - others[o + 1]! - 1)
              best = Math.min(best, ex * ex + ey * ey)
            }
            this.rough[i + j * FW] = mine ? Math.sqrt(best) : -Math.sqrt(best)
          }
        }
      }
    }
    // Rounded corners: a small blur, across then down.
    const line = new Float32Array((a1 - a0) * (b1 - b0))
    const w = a1 - a0
    for (let j = b0; j < b1; j++) {
      for (let i = a0; i < a1; i++) {
        let sum = 0
        for (let k = -3; k <= 3; k++) {
          sum += this.rough[Math.min(FW - 1, Math.max(0, i + k)) + j * FW]! * BLUR[k + 3]!
        }
        line[i - a0 + (j - b0) * w] = sum
      }
    }
    for (let j = j0; j < j1; j++) {
      for (let i = i0; i < i1; i++) {
        let sum = 0
        for (let k = -3; k <= 3; k++) {
          sum += line[i - a0 + (Math.min(b1 - 1, Math.max(b0, j + k)) - b0) * w]! * BLUR[k + 3]!
        }
        const f = i + j * FW
        const [x, y] = [i / N, j / N - SKY]
        // Hand-made walls, never perfectly straight. The top of the block was faced, so it is.
        const wave =
          y < 0.3 || x < JAW + 0.1 || x > W - JAW - 0.1 || y > H - 2.2
            ? 0
            : 0.09 + (noise(x * 1.7, y * 1.7, 5) - 0.5) * 0.08 + (noise(x * 4.1, y * 4.1, 6) - 0.5) * 0.03
        this.field[f] = Math.min(sum + wave, this.part[f]!)
      }
    }
  }

  /** Takes a tile out, and any skin of stock left on the part next to it. Returns everything that went. */
  clear(x: number, y: number) {
    const gone = [x + y * W]
    this.kind[x + y * W] = OPEN
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (this.at(x + dx, y + dy) === SHELL && y + dy >= 0) {
          this.kind[x + dx + (y + dy) * W] = OPEN
          gone.push(x + dx + (y + dy) * W)
        }
      }
    }
    for (const t of gone) {
      this.strip(t)
    }
    this.refresh(x - 3, Math.max(-SKY, y - 3), x + 4, y + 4)
    for (const t of gone) {
      this.relax(t % W, (t / W) | 0)
    }
    this.changed.push(...gone)
    return gone
  }

  /** What it costs the machine to get from one open tile to the next, on top of the distance: something when it has to squeeze past the part. */
  private squeeze(x0: number, y0: number, x1: number, y1: number) {
    if (!this.open(x1, y1)) {
      return Infinity
    }
    if ((y1 < 0 && y0 < 0) || this.gap(x0, y0, x1, y1)) {
      return 0
    }
    const across = x0 === x1
    // Round the corners of a rounded pocket it never goes through the middle of the tile, so the ends do not count.
    for (const k of [0.3, 0.5, 0.7]) {
      const [x, y] = [x0 + (x1 - x0) * k + 0.5, y0 + (y1 - y0) * k + 0.5]
      if (
        ![0, 0.12, -0.12, 0.24, -0.24, 0.36, -0.36].some(
          (o) => this.dist(x + (across ? o : 0), y + (across ? 0 : o), this.part) > R + 0.005,
        )
      ) {
        return Infinity
      }
    }
    return 3
  }
  private homes() {
    for (let x = JAW; x < W - JAW; x++) {
      this.cost[x] = Math.abs(x - PAD) * 0.75
    }
    for (let x = JAW; x < W - JAW; x++) {
      if (this.kind[x] === OPEN) {
        this.relax(x, 0)
      }
    }
  }
  private relax(x0: number, y0: number) {
    const { cost, ways } = this
    const queue = [x0, y0]
    const better = (x: number, y: number) => {
      const t = x + (y + 1) * W
      let changed = false
      for (const [dx, dy] of SIDES) {
        const [i, j] = [x + dx, y + dy]
        const extra = j < -1 ? Infinity : this.squeeze(x, y, i, j)
        if (extra === Infinity) {
          continue
        }
        const c = cost[i + (j + 1) * W]! + extra + (dy < 0 ? 1 : dy > 0 ? 0.5 : 0.75)
        if (c < cost[t]! - 1e-4) {
          cost[t] = c
          ways[t] = i + (j + 1) * W
          changed = true
        }
      }
      return changed
    }
    for (let q = 0; q < queue.length; q += 2) {
      const [x, y] = [queue[q]!, queue[q + 1]!]
      if (!this.open(x, y) || !better(x, y)) {
        continue
      }
      for (const [dx, dy] of SIDES) {
        if (y + dy >= 0 && this.open(x + dx, y + dy)) {
          queue.push(x + dx, y + dy)
        }
      }
    }
  }
  /** Tiles up, sideways and down on the way home, and how many corners. */
  wayHome(x: number, y: number) {
    let t = Math.min(W - 1, Math.max(0, Math.floor(x))) + (Math.max(-1, Math.floor(y)) + 1) * W
    if (this.cost[t] === Infinity) {
      // Between two tiles, squeezed beside the part.
      const near = [t - 1, t + 1, t - W, t + W]
        .filter((n) => n >= 0 && n < this.cost.length && this.cost[n]! < Infinity)
        .sort((a, b) => this.cost[a]! - this.cost[b]!)[0]
      if (near === undefined) {
        return null
      }
      t = near
    }
    const way = { up: 0, side: 0, down: 0, turns: 0, path: [t] }
    let last = 0
    while (t >= W && this.ways[t]! >= 0) {
      const n = this.ways[t]!
      const d = n - t
      if (d === -W) {
        way.up++
      } else if (d === W) {
        way.down++
      } else {
        way.side++
      }
      if (last !== 0 && d !== last) {
        way.turns++
      }
      last = d
      t = n
      way.path.push(t)
    }
    way.side += Math.abs((t % W) - PAD)
    return way
  }

  save(): Saved {
    const n = W * H
    return {
      made: this.madeOf,
      open: pack((i) => this.kind[i] === OPEN && this.fresh.kind[i] !== OPEN, n),
      gone: pack(
        (i) =>
          (this.fresh.loot[i]! > 0 && this.loot[i] !== this.fresh.loot[i]) ||
          (this.fresh.ore[i]! > 0 && this.ore[i] === 0),
        n,
      ),
      seen: pack((i) => !((this.seen[i] ?? 0) === 0), n),
      moved: [...this.loot].flatMap((l, i) => (l !== 0 && l !== this.fresh.loot[i] ? [i, l] : [])),
      bare: pack((i) => !((this.bare[i] ?? 0) === 0), n),
    }
  }
  /** Tunnels from a bar that lay differently: the same ones, wherever there is stock for them here. */
  private carry(s: Saved) {
    const [open, seen] = [unpack(s.open, W * H), unpack(s.seen, W * H)]
    for (let t = 0; t < W * H; t++) {
      this.seen[t] = seen(t) ? 1 : 0
      if (!open(t) || !canDrill(this.kind[t]!)) {
        continue
      }
      this.kind[t] = OPEN
      this.ore[t] = 0
      this.bare[t] = (this.skin[t] ?? 0) !== 0 ? 1 : 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const n = t + dx + dy * W
          if (n >= 0 && this.kind[n] === SHELL) {
            this.kind[n] = OPEN
            this.bare[n] = (this.skin[n] ?? 0) !== 0 ? 1 : 0
          }
        }
      }
    }
  }
  private restore(s: Saved) {
    const n = W * H
    const [open, gone, seen] = [unpack(s.open, n), unpack(s.gone, n), unpack(s.seen, n)]
    for (let i = 0; i < n; i++) {
      if (open(i) && this.kind[i] !== HARD) {
        this.kind[i] = OPEN
        this.ore[i] = 0
      }
      if (gone(i)) {
        this.ore[i] = 0
        this.loot[i] = 0
      }
      this.seen[i] = seen(i) ? 1 : 0
    }
    const bare = s.bare ? unpack(s.bare, n) : () => false
    for (let i = 0; i < n; i++) {
      this.bare[i] = (this.skin[i] ?? 0) !== 0 && bare(i) ? 1 : 0
    }
    const moved = s.moved ?? []
    for (let i = 0; i < moved.length; i += 2) {
      if (this.kind[moved[i]!] === OPEN) {
        this.loot[moved[i]!] = moved[i + 1]!
      }
    }
  }
}

const SIDES = [
  [0, -1],
  [-1, 0],
  [1, 0],
  [0, 1],
] as const
const BLUR = [0.03, 0.1, 0.22, 0.3, 0.22, 0.1, 0.03]
const POCKETS: Array<[string, string]> = [
  ['A void', 'The cert says there are none.'],
  ['Porosity', 'Within limits. Whose?'],
  ['A bubble', 'The foundry is sorry.'],
  ['A cavity', 'Not machined. It just happened.'],
  ['Shrinkage', 'It was like this when it came in.'],
  ['An inclusion', 'Of nothing, mostly.'],
  ['A gap in the material', 'And in the paperwork.'],
]
