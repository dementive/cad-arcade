// The facts of one part as words, and the helpers that fill lines of dialogue with them and drop the lines that do not fit.
import { must, or } from './must'
import { Vector3 } from 'three'
import type { Part } from './part'
import { findRounds } from './rounds'
import type { Shop } from './shop'
import { comma, isHole, isPocket, listOf, longOnes, nameOf, say, tightOnes } from './shopfacts'
import { raycast } from './surface'

/** What a line can mention. A line that mentions something this part does not have is never said. */
export type Talk = {
  /** The file name as people would say it, and the folder it came from. */
  name: string
  folder?: string | undefined
  /** Real millimetres. */
  x: string
  y: string
  z: string
  size: string
  long: string
  inches: string
  faces: string
  /** Only when there are at least two holes; `lone` is the size of the only one, `solid` is set when there are none. */
  holes?: string
  lone?: string
  solid?: string
  /** Diameters of the biggest and the smallest hole, and of the smallest if it is a silly size. */
  bore?: string
  small?: string
  tiny?: string
  /** The worst hole, "Ø3 x 24", and how many diameters deep that is. */
  deep?: string
  ratio?: string
  /** A lot of holes of one size, and how many sizes there are. */
  same?: string
  samed?: string
  sizes?: string
  /** The thinnest wall, if it is thin. */
  wall?: string
  pocket?: string
  pocketratio?: string
  /** Inside corners with no radius. */
  corners?: string
  /** In aluminium. */
  mass?: string
  /** How much of the billet ends up on the floor, percent. */
  chips?: string
  /** Set only for parts of that sort: a plate's thickness, a tiny or a huge part's length. */
  thin?: string
  tiniest?: string
  huge?: string
  /** Set for a solid lump about as wide as it is long and tall. */
  cube?: string

  // The rest is known only when the Toolpath API has had the part. Counts are there from two up.
  /** Narrowest place in a pocket, how many times deeper than that the pocket is, and the cutter the plan sends in. */
  gap?: string
  gapratio?: string
  gapcutter?: string
  /** The hole that is hardest to reach: what it is, how far down the tool has to go, and that in diameters. */
  reachof?: string
  reach?: string
  reachd?: string
  /** From the plan. `onetool` is the diameter when one tool does everything; `big` and `little` when there are more. */
  setups?: string
  ops?: string
  lastop?: string
  tools?: string
  onetool?: string
  big?: string
  little?: string
  rpm?: string
  feed?: string
  slow?: string
  /** Smallest step sideways. */
  sidestep?: string
  /** The tool that sticks out furthest for its width, and how many diameters that is. */
  whip?: string
  whipd?: string
  /** Set to the number of holes when the plan mills them all. */
  milled?: string
  /** The last operation before the part is turned over. */
  flipat?: string
  /** Set when nobody has told the plan how the part is held: 'thin air', in its own words. */
  unheld?: string
  billet?: string
  /** Of the billet, percent that goes in the bin. */
  binned?: string
  /** As the Toolpath API lists them: the same faces once per side they can be cut from. */
  features?: string
  kinds?: string
  /** Undercuts from one side or another; the others are counted once. */
  undercuts?: string
  blinds?: string
  thrus?: string
  pockets?: string
  sharps?: string
  cbores?: string
  balls?: string
  chamfers?: string
  studs?: string
  studd?: string
}
/** The part, plus whatever else the line is about: who, where, how much. */
export type Words = Partial<Talk> | Record<string, string | undefined>
const read = (words: Words, slot: string): string | undefined => {
  const loose: Record<string, string | undefined> = words
  return loose[slot]
}

const n1 = (v: number) =>
  v >= 100
    ? v.toFixed(0)
    : v >= 10
      ? v.toFixed(1).replace(/\.0$/, '')
      : v.toFixed(2).replace(/0$/, '').replace(/\.0$/, '')
export const sayName = (name: string) =>
  name
    .replace(/^.*\//, '')
    .replace(/\.[a-z0-9]{2,6}$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim()

const p = new Vector3()
const q = new Vector3()
const w = new Vector3()

/** Dead sharp inside corners: upright edges where two walls meet at about a right angle, metal on the outside. */
const sharpCorners = (part: Part) => {
  const pos = part.geometry.getAttribute('position').array
  const seen = new Map<string, { n: Vector3; c: Vector3; region: number }>()
  const found = new Set<string>()
  const { regions } = part.model
  const eps = part.size.length() * 1e-5
  for (let r = 0; r < regions.length; r++) {
    const { start, end } = regions[r]!.triangles
    if (end - start > 3000) {
      continue
    }
    for (let t = start; t < end; t++) {
      const v = [0, 1, 2].map((i) => new Vector3().fromArray(pos, t * 9 + i * 3))
      const n = new Vector3().crossVectors(p.subVectors(v[1]!, v[0]!), q.subVectors(v[2]!, v[0]!))
      if (n.lengthSq() < 1e-14 || Math.abs(n.normalize().z) > 0.02) {
        continue
      }
      const c = v[0]!.clone().add(v[1]!).add(v[2]!).divideScalar(3)
      for (let i = 0; i < 3; i++) {
        const [a, b] = [v[i]!, v[(i + 1) % 3]!]
        w.subVectors(b, a)
        const l = w.length()
        if (l < eps * 40 || Math.abs(w.z) < l * 0.999) {
          continue
        }
        const at = [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2].map((x) => Math.round(x / eps / 4)).join()
        const other = seen.get(at)
        if (!other) {
          seen.set(at, { n, c, region: r })
        } else if (
          other.region !== r &&
          Math.abs(other.n.dot(n)) < 0.35 &&
          w.subVectors(c, other.c).dot(other.n) > eps
        ) {
          found.add([at.split(',').slice(0, 2).join(), Math.min(r, other.region), Math.max(r, other.region)].join('/'))
        }
      }
    }
  }
  return found.size
}

/** The thinnest metal between two faces that look away from each other. */
const thinnest = (part: Part) => {
  const pos = part.geometry.getAttribute('position').array
  const n = pos.length / 9
  const step = Math.max(1, Math.floor(n / 1400))
  const seen: Array<number> = []
  for (let t = 0; t < n; t += step) {
    const a = new Vector3().fromArray(pos, t * 9)
    p.fromArray(pos, t * 9 + 3).sub(a)
    q.fromArray(pos, t * 9 + 6).sub(a)
    const m = w.crossVectors(p, q).clone()
    if (m.lengthSq() < 1e-8) {
      continue
    }
    m.normalize()
    const from = a
      .addScaledVector(p, 1 / 3)
      .addScaledVector(q, 1 / 3)
      .addScaledVector(m, -0.01)
    const hit = raycast(part, from, m.clone().negate(), 60)
    if (hit && hit.normal.dot(m) < -0.95 && hit.distance > 0.02) {
      seen.push(hit.distance)
    }
  }
  seen.sort((x, y) => x - y)
  return seen[Math.min(3, seen.length - 1)] ?? Infinity
}

/** The deepest floor with walls most of the way round it: how deep, and how wide where it is narrowest. */
const deepest = (part: Part) => {
  const pos = part.geometry.getAttribute('position').array
  let best = { depth: 0, wide: 1 }
  for (const {
    triangles: { start, end },
  } of part.model.regions) {
    let area = 0
    const at = new Vector3()
    for (let t = start; t < end; t++) {
      const a = new Vector3().fromArray(pos, t * 9)
      p.fromArray(pos, t * 9 + 3).sub(a)
      q.fromArray(pos, t * 9 + 6).sub(a)
      const m = w.crossVectors(p, q)
      const l = m.length()
      if (l <= area) {
        continue
      }
      if (m.z < l * 0.999) {
        area = Infinity
        break
      }
      area = l
      at.copy(a)
        .addScaledVector(p, 1 / 3)
        .addScaledVector(q, 1 / 3)
    }
    if (!Number.isFinite(area) || area < 6) {
      continue
    }
    const depth = part.max.z - at.z
    if (depth < best.depth || depth < 1) {
      continue
    }
    const reach = [0, 1, 2, 3, 4, 5, 6, 7].map(
      (i) =>
        raycast(
          part,
          at.clone().setZ(at.z + depth * 0.3),
          new Vector3(Math.cos(i * 0.785), Math.sin(i * 0.785), 0),
          400,
        )?.distance ?? Infinity,
    )
    if (reach.filter(Number.isFinite).length < 7) {
      continue
    }
    best = { depth, wide: Math.min(...[0, 1, 2, 3].map((i) => reach[i]! + reach[i + 4]!)) }
  }
  return best
}

const volume = (part: Part) => {
  const v = part.geometry.getAttribute('position').array
  let sum = 0
  for (let i = 0; i < v.length; i += 9) {
    sum +=
      v[i]! * (v[i + 4]! * v[i + 8]! - v[i + 5]! * v[i + 7]!) -
      v[i + 1]! * (v[i + 3]! * v[i + 8]! - v[i + 5]! * v[i + 6]!) +
      v[i + 2]! * (v[i + 3]! * v[i + 7]! - v[i + 4]! * v[i + 6]!)
  }
  return Math.abs(sum) / 6
}

/** What the Toolpath API knows better than we do, and what only it knows. */
const fromShop = (shop: Shop, cubic: number): Partial<Talk> => {
  const talk: Partial<Talk> = {}
  const many = (n: number) => (n > 1 ? String(n) : undefined)
  const holes = listOf(shop, 'holes').filter((f) => !f.counterbore && or(f.diameter, 0) !== 0)
  const pockets = listOf(shop, 'pockets')
  // One answer per face, so that nothing is counted once per side.
  const all = shop.main
  if (holes.length !== 0) {
    const by = new Map<string, number>()
    for (const f of holes) {
      by.set(say(must(f.diameter, 'diameter')), (by.get(say(must(f.diameter, 'diameter'))) ?? 0) + 1)
    }
    const wide = holes.map((f) => must(f.diameter, 'diameter'))
    const [most, n] = [...by].sort((a, b) => b[1] - a[1])[0]!
    const worst = holes.reduce((a, b) =>
      b.depth / must(b.diameter, 'diameter') > a.depth / must(a.diameter, 'diameter') ? b : a,
    )
    Object.assign(talk, {
      bore: say(Math.max(...wide)),
      holes: many(holes.length),
      small: many(holes.length) && say(Math.min(...wide)),
      tiny: Math.min(...wide) < 1.6 ? say(Math.min(...wide)) : undefined,
    })
    if (n > 3) {
      Object.assign(talk, { same: String(n), samed: most })
    }
    if (by.size > 3) {
      talk.sizes = String(by.size)
    }
    if (worst.depth / must(worst.diameter, 'diameter') > 4) {
      Object.assign(talk, {
        deep: `Ø${say(must(worst.diameter, 'diameter'))} × ${say(worst.depth)}`,
        ratio: (worst.depth / must(worst.diameter, 'diameter')).toFixed(0),
      })
    }
  }
  const closed = pockets.filter((f) => f.type === 'pocket').sort((a, b) => b.depth - a.depth)[0]
  if (closed && closed.depth > 3) {
    talk.pocket = say(closed.depth)
  }
  const tight = tightOnes(shop)[0]
  if (tight) {
    const cutters = tight.ops.map((i) => shop.ops[i]!.tool.diameter ?? Infinity)
    Object.assign(talk, {
      gap: say(must(tight.gap, 'gap')),
      gapratio:
        tight.depth / must(tight.gap, 'gap') > 2
          ? (tight.depth / must(tight.gap, 'gap')).toFixed(1).replace(/\.0$/, '')
          : undefined,
      gapcutter: cutters.length !== 0 ? say(Math.min(...cutters)) : undefined,
    })
  }
  const far = longOnes(shop).find(isHole)
  if (far && far.reach / must(far.diameter, 'diameter') > 6) {
    Object.assign(talk, {
      reachof: nameOf(far),
      reach: say(far.reach),
      reachd: (far.reach / must(far.diameter, 'diameter')).toFixed(0),
    })
  }
  const count = (test: (f: Shop['features'][number]) => boolean) => many(all.filter(test).length)
  Object.assign(talk, {
    features: many(shop.features.length),
    kinds: many(new Set(shop.features.map((f) => f.type)).size),
    pockets: count(isPocket),
    undercuts: many(listOf(shop, 'undercuts').length),
    blinds: count((f) => f.type === 'blind_hole' && !f.counterbore),
    thrus: count((f) => f.type === 'through_hole'),
    cbores: count((f) => f.counterbore),
    sharps: count((f) => f.sharp && !isPocket(f)),
    balls: count((f) => f.ballOnly),
    chamfers: count((f) => f.type === 'chamfer'),
  })
  const studs = all.filter((f) => f.type === 'circular_wall' && or(f.diameter, 0) !== 0)
  const alike =
    studs
      .map((a) => studs.filter((b) => say(must(a.diameter, 'diameter')) === say(must(b.diameter, 'diameter'))))
      .sort((a, b) => b.length - a.length)[0] ?? []
  if (alike.length > 3) {
    Object.assign(talk, { studs: String(alike.length), studd: say(must(alike[0]!.diameter, 'diameter')) })
  }
  const { ops, tools, stock } = shop
  if (ops.length !== 0) {
    const speeds = ops.flatMap((o) => o.speed ?? [])
    const feeds = ops.flatMap((o) => o.feed ?? [])
    const widths = tools.flatMap((t) => t.diameter ?? [])
    const whip = tools
      .filter((t) => (t.diameter ?? 0) !== 0 && or(t.stickout, 0) !== 0)
      .sort(
        (a, b) =>
          must(b.stickout, 'stickout') / must(b.diameter, 'diameter') -
          must(a.stickout, 'stickout') / must(a.diameter, 'diameter'),
      )[0]
    Object.assign(talk, {
      setups: many(shop.setups.length),
      ops: many(ops.length),
      lastop: String(ops[ops.length - 1]!.n),
      tools: many(tools.length),
      onetool: tools.length === 1 && widths.length !== 0 ? say(widths[0]!) : undefined,
      big: tools.length > 1 ? say(Math.max(...widths)) : undefined,
      little: tools.length > 1 ? say(Math.min(...widths)) : undefined,
      rpm: speeds.length !== 0 ? comma(Math.max(...speeds)) : undefined,
      feed: feeds.length !== 0 ? comma(Math.max(...feeds)) : undefined,
      slow: feeds.length !== 0 && Math.min(...feeds) < 600 ? comma(Math.min(...feeds)) : undefined,
      milled:
        holes.length > 1 && !tools.some((t) => /drill/i.test(t.kind)) && ops.some((o) => o.features.some(isHole))
          ? String(holes.length)
          : undefined,
      unheld: shop.workholding === 'thinAir' ? 'thin air' : undefined,
      flipat:
        shop.setups.length > 1 && shop.setups[0]!.ops.length !== 0
          ? String(shop.setups[0]!.ops[shop.setups[0]!.ops.length - 1]!.n)
          : undefined,
    })
    const steps = ops.flatMap((o) => o.stepover ?? [])
    if (steps.length !== 0 && Math.min(...steps) < 0.1) {
      talk.sidestep = say(Math.min(...steps))
    }
    if (whip && must(whip.stickout, 'stickout') / must(whip.diameter, 'diameter') > 5) {
      Object.assign(talk, {
        whip: say(must(whip.diameter, 'diameter')),
        whipd: (must(whip.stickout, 'stickout') / must(whip.diameter, 'diameter')).toFixed(0),
      })
    }
  }
  if (stock) {
    talk.billet = stock.toArray().map(say).join(' × ')
    const share = 1 - cubic / (stock.x * stock.y * stock.z)
    if (share > 0 && share < 1) {
      talk.binned = (share * 100).toFixed(0)
    }
  }
  return talk
}

const known = new WeakMap<object, Talk>()

/** Everything about a part that a machinist would bring up. Takes some tens of milliseconds, once. */
export const factsOf = (part: Part): Talk => {
  const before = known.get(part.geometry)
  if (before) {
    return before
  }
  const mm = (v: number) => v / part.scale
  const [x = 0, y = 0, z = 0] = part.size.toArray().map(mm)
  const [a = 0, , c = 0] = [x, y, z].sort((i, j) => i - j)
  const path = part.id.replace(/@[^@]*$/, '')
  const talk: Talk = {
    name: sayName(part.name),
    folder: path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : undefined,
    x: n1(x),
    y: n1(y),
    z: n1(z),
    size: `${n1(x)} × ${n1(y)} × ${n1(z)}`,
    long: n1(c),
    inches: (c / 25.4).toFixed(3),
    faces: String(part.model.regions.length),
  }
  const attempt = (what: () => void) => {
    // A broken solid may have no holes, no volume and no shame.
    try {
      what()
    } catch {
      /* then nobody mentions it */
    }
  }
  attempt(() => {
    const holes = findRounds(part).filter((r) => r.hole)
    if (holes.length === 0) {
      talk.solid = 'none'
    }
    if (holes.length === 1) {
      talk.lone = n1(mm(holes[0]!.r * 2))
    }
    if (holes.length !== 0) {
      const sizes = new Map<string, number>()
      for (const h of holes) {
        sizes.set(
          mm(h.r * 2)
            .toFixed(1)
            .replace(/\.0$/, ''),
          (sizes.get(
            mm(h.r * 2)
              .toFixed(1)
              .replace(/\.0$/, ''),
          ) ?? 0) + 1,
        )
      }
      const [most, n] = [...sizes].sort((i, j) => j[1] - i[1])[0]!
      const small = mm(holes[holes.length - 1]!.r * 2)
      talk.bore = n1(mm(holes[0]!.r * 2))
      if (holes.length > 1) {
        talk.holes = String(holes.length)
        talk.small = n1(small)
      }
      if (small < 1.6) {
        talk.tiny = n1(small)
      }
      if (n > 3) {
        talk.same = String(n)
        talk.samed = most
      }
      if (sizes.size > 3) {
        talk.sizes = String(sizes.size)
      }
      // Holes in a row on one axis are found as one: only those with metal all the way down count.
      const whole = holes.filter(
        (h) =>
          h.depth / h.r > 8 &&
          [0.1, 0.3, 0.5, 0.7, 0.9].every((d) => {
            const at = h.mouth.clone().addScaledVector(h.axis, -d * h.depth)
            const side = new Vector3()
              .crossVectors(h.axis, Math.abs(h.axis.z) < 0.9 ? w.set(0, 0, 1) : w.set(1, 0, 0))
              .normalize()
            return [side, side.clone().negate()].every(
              (s) => (raycast(part, at, s, h.r * 1.5)?.distance ?? Infinity) < h.r * 1.2,
            )
          }),
      )
      const worst = whole.length !== 0 ? whole.reduce((i, j) => (j.depth / j.r > i.depth / i.r ? j : i)) : undefined
      if (worst) {
        talk.deep = `Ø${n1(mm(worst.r * 2))} × ${n1(mm(worst.depth))}`
        talk.ratio = (worst.depth / worst.r / 2).toFixed(0)
      }
    }
  })
  attempt(() => {
    const wall = mm(thinnest(part))
    if (wall < 2.05 && wall < a * 0.8) {
      talk.wall = n1(wall)
    }
  })
  attempt(() => {
    const { depth, wide } = deepest(part)
    if (mm(depth) > 3) {
      talk.pocket = n1(mm(depth))
    }
    if (depth / wide > 2) {
      talk.pocketratio = (depth / wide).toFixed(1).replace(/\.0$/, '')
    }
  })
  attempt(() => {
    if (part.geometry.getAttribute('position').count > 900_000) {
      return
    }
    const n = sharpCorners(part)
    if (n !== 0) {
      talk.corners = String(n)
    }
  })
  attempt(() => {
    const v = volume(part)
    const share = v / (part.size.x * part.size.y * part.size.z)
    const g = (v / part.scale ** 3) * 0.0027
    if (share <= 0 || share > 1.001) {
      return
    }
    talk.mass = g < 1 ? `${g.toFixed(2)} g` : g < 1000 ? `${g.toFixed(0)} g` : `${(g / 1000).toFixed(1)} kg`
    if (a > c * 0.8 && share > 0.5) {
      talk.cube = n1(c)
    }
    if (share < 0.62) {
      talk.chips = ((1 - share) * 100).toFixed(0)
    }
  })
  attempt(() => {
    if (part.shop) {
      const words: Record<string, string | undefined> = talk
      for (const [k, v] of Object.entries(fromShop(part.shop, volume(part) / part.scale ** 3))) {
        if (v !== undefined) {
          words[k] = v
        }
      }
    }
  })
  if (a < c * 0.09) {
    talk.thin = n1(a)
  }
  if (c < 30) {
    talk.tiniest = n1(c)
  }
  if (c > 480) {
    talk.huge = n1(c)
  }
  known.set(part.geometry, talk)
  return talk
}

const SLOT = /\{(\w+)\}/g
/** Has this part got everything the line talks about? */
export const fits = (line: string, talk: Words) =>
  [...line.matchAll(SLOT)].every((m) => read(talk, m[1]!) !== undefined)
export const fill = (line: string, talk: Words) => line.replace(SLOT, (_, k: string) => read(talk, k) ?? '')

const recent = new WeakMap<object, Array<number>>()
/** Any one of them, but none of those that were said lately. */
export const pick = <T>(list: ReadonlyArray<T>): T => {
  const said = recent.get(list) ?? []
  recent.set(list, said)
  const left = list.map((_, i) => i).filter((i) => !said.includes(i))
  const i = left[Math.floor(Math.random() * left.length)] ?? 0
  said.push(i)
  if (said.length > Math.floor(list.length * 0.7)) {
    said.shift()
  }
  return list[i]!
}
const told = new WeakMap<object, Array<string>>()
/** The same, from the lines that are true of this part. Lines about the part itself come up more often. */
export const pickFor = (list: ReadonlyArray<string>, talk: Words): string => {
  const right = list.filter((l) => fits(l, talk))
  const said = told.get(list) ?? []
  told.set(list, said)
  const left = right.filter((l) => !said.includes(l))
  const about = left.filter((l) => l.includes('{'))
  const from = about.length !== 0 && Math.random() < 0.5 ? about : left.length !== 0 ? left : right
  if (from.length === 0) {
    return ''
  }
  const line = from[Math.floor(Math.random() * from.length)]!
  said.push(line)
  while (said.length > right.length * 0.7) {
    said.shift()
  }
  return fill(line, talk)
}
/** The rows of which every line is true, filled in. */
export const truths = <T extends ReadonlyArray<string>>(rows: ReadonlyArray<T>, talk: Words): Array<T> =>
  rows
    .filter((r) => r.every((l) => fits(l, talk)))
    .flatMap((r) => {
      const filled = r.map((l) => fill(l, talk))
      return sameShape(filled, r) ? [filled] : []
    })
/** A row filled in has as many lines as the row it came from. */
const sameShape = <T extends ReadonlyArray<string>>(filled: ReadonlyArray<string>, row: T): filled is T =>
  filled.length === row.length
/** The lines that are true, in order, filled in. */
export const trueOf = (list: ReadonlyArray<string>, talk: Words) =>
  list.filter((l) => fits(l, talk)).map((l) => fill(l, talk))
/** All of them that are true, in a new order. */
export const allFor = (list: ReadonlyArray<string>, talk: Words) =>
  list
    .filter((l) => fits(l, talk))
    .map((l) => ({ l: fill(l, talk), k: Math.random() }))
    .sort((i, j) => i.k - j.k)
    .map((i) => i.l)
/** Always the same one for the same number. */
export const steady = <T>(list: ReadonlyArray<T>, n: number): T => {
  let h = Math.imul(n + 11, 0x9e3779b1)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  return list[((h ^ (h >>> 13)) >>> 0) % list.length]!
}

/** The fortnight in which the only thing still running is the compressor. */
export const holidays = (day = new Date()) =>
  (day.getMonth() === 11 && day.getDate() > 11) || (day.getMonth() === 0 && day.getDate() < 7)
