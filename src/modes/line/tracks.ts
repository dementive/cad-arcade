import { must, or } from '../../core/must'
import { Vector3, type Vector3Tuple } from 'three'
import { type Body, hash, type Level, LEVELS, rng } from './base'
import { course, footing, type Path } from './built'
import { gather } from './pieces'
import { cover, flatFrame, flatSheet, type Frame, roundFrame, roundSheet, type Sheet } from './terrain'
import { alike, type Feat, Tours, type Trip } from './tour'
import { angles, pixels } from './view'

/* From a part to its maps: which way up it lies, how big a road is on it, and the three trips that are worth playing. */

type Axis = 'x' | 'y' | 'z'
type Flat = 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right'
type Shaft = `shaft ${Axis}`
export type Setup = Flat | Shaft
/** A shaft lies along its axis. */
const isShaft = (setup: Setup): setup is Shaft => setup.startsWith('shaft')
const axisOf = (setup: Shaft): Axis => (setup === 'shaft x' ? 'x' : setup === 'shaft y' ? 'y' : 'z')
export interface Track {
  setup: Setup
  u: number
  /** Where a shaft is true to size. */
  r?: number | undefined
  trip: Trip
  score: number
  name?: string
  level?: Level
}
const WAYS: Record<Flat | Axis, Vector3Tuple> = {
  top: [0, 0, 1],
  bottom: [0, 0, -1],
  front: [0, -1, 0],
  back: [0, 1, 0],
  left: [-1, 0, 0],
  right: [1, 0, 0],
  x: [1, 0, 0],
  y: [0, 1, 0],
  z: [0, 0, 1],
}

/** Something turned on a lathe: how thick it is along an axis, or null. */
const shaft = (part: Body, axis: Axis) => {
  const a = new Vector3(...WAYS[axis])
  const p = part.geometry.getAttribute('position').array
  const sizes = part.size.toArray()
  const k = 'xyz'.indexOf(axis)
  const [d0 = 0, d1 = 0] = sizes.filter((_, i) => i !== k)
  if (Math.abs(d0 - d1) > 0.06 * d0 || sizes[k]! < 0.8 * d0) {
    return null
  }
  const [v, w, n, q] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]
  let [good, all] = [0, 0]
  const thick = new Map<number, number>()
  /** How much of its round faces looks each way, in twelve parts: a quarter of a ring is no shaft. */
  const sides = new Array<number>(12).fill(0)
  const [e = 0, f = 0] = [0, 1, 2].filter((i) => i !== k)
  let most = 0
  for (let i = 0; i < p.length; i += 9) {
    q.set(p[i]!, p[i + 1]!, p[i + 2])
    v.set(p[i + 3]!, p[i + 4]!, p[i + 5]).sub(q)
    w.set(p[i + 6]!, p[i + 7]!, p[i + 8]).sub(q)
    n.crossVectors(v, w)
    const area = n.length() / 2
    if (!(area > 0)) {
      continue
    }
    n.divideScalar(area * 2)
    q.addScaledVector(v, 1 / 3)
      .addScaledVector(w, 1 / 3)
      .sub(part.center)
    q.addScaledVector(a, -q.dot(a))
    const r = q.length()
    most = Math.max(most, r)
    all += area
    if (r < 1e-3) {
      continue
    }
    // Faces along or square to the axis, never sideways.
    if (Math.abs(n.dot(v.crossVectors(a, q).divideScalar(r))) < 0.15) {
      good += area
    }
    if (n.dot(q) / r < 0.95) {
      continue
    }
    thick.set(Math.round(r), (thick.get(Math.round(r)) ?? 0) + area)
    sides[Math.floor((Math.atan2(q.getComponent(e), q.getComponent(f)) / Math.PI + 1) * 5.999)]! += area
  }
  if (good < all * 0.6 || Math.min(...sides) < sides.reduce((x, y) => x + y) / 40) {
    return null
  }
  // True to size where most of the outside is.
  const [r] = [...thick].sort((x, y) => y[1] - x[1])[0]!
  return { a, r, most: Math.max(most, d0 / 2) }
}

/** How the part sits for a setup, without looking at it closely. */
export const frameOf = (part: Body, setup: Setup, r?: number): Frame =>
  isShaft(setup)
    ? roundFrame(part.center, new Vector3(...WAYS[axisOf(setup)]), r ?? must(shaft(part, axisOf(setup))).r)
    : flatFrame(new Vector3(...WAYS[setup]))
export const pathOf = (t: Trip): Path => ({
  x: t.x,
  y: t.y,
  z: t.z,
  w: t.w,
  bored: t.legs.filter((l) => l.bored).map((l) => [l.from, l.to]),
})
const sheetOf = (part: Body, setup: Setup, u: number): Sheet => {
  if (isShaft(setup)) {
    const { a, r, most } = must(shaft(part, axisOf(setup)))
    return cover(roundSheet(part, setup, part.center, a, r, most, 230, 2.5 * u), 1.3 * u)
  }
  return flatSheet(part, setup, new Vector3(...WAYS[setup]), 220, 4.5 * u)
}
/** Which ways up are worth a look: a side has to be wide enough to walk on. */
export const setups = (part: Body): Array<Setup> => {
  const turned = (['x', 'y', 'z'] as const).filter((a) => shaft(part, a)).map((a): Setup => `shaft ${a}`)
  if (turned.length !== 0) {
    return turned.slice(0, 1)
  }
  const { x, y, z } = part.size
  const [d] = [part.size.length()]
  const flat: Array<Setup> = ['top', 'bottom']
  if (z > d * 0.17) {
    if (x > y * 0.6) {
      flat.push('front', 'back')
    }
    if (y > x * 0.6) {
      flat.push('left', 'right')
    }
  }
  return flat
}

/** Sizes of road that are tried, as shares of the part. */
export const sizes = (setup: Setup) =>
  setup.startsWith('shaft')
    ? [36, 42, 48, 54, 62]
    : setup === 'top' || setup === 'bottom'
      ? [23, 30, 38, 47, 57, 68]
      : [28, 38, 50]
/** While somebody waits: fewer sizes, and a shorter look at each. */
export const QUICK = [3, 150, 240] as const
export const quick = (part: Body): Array<[Setup, number]> =>
  setups(part).flatMap((s) =>
    (s.startsWith('shaft') ? [42, 54] : s === 'top' || s === 'bottom' ? [30, 42, 57] : [38]).map(
      (size) => [s, size] satisfies [Setup, number],
    ),
  )
export const explore = (
  part: Body,
  setup: Setup,
  size: number,
  groups = 5,
  tries = 260,
  rounds = 420,
): { tracks: Array<Track>; notes: Record<string, number> } => {
  const u = part.size.length() / size
  const t0 = performance.now()
  const s = sheetOf(part, setup, u)
  const r0 = s.round !== 0 ? s.round / Math.PI / 2 : undefined
  const t1 = performance.now()
  const r = rng(hash(part.name) + hash(setup) + size)
  const kit = gather(s, u, r)
  const t2 = performance.now()
  const tours = new Tours(kit, r)
  const trips = tours.search(groups, tries, rounds)
  const tracks = trips.map((trip) => ({ setup, u, r: r0, trip, score: trip.score }))
  // What cannot stand, or runs into something, is no good.
  for (const t of tracks) {
    const c = course(part, s, pathOf(t.trip), u)
    t.score -= c.floats * 1.5 + c.clips * 8
    // Hidden behind walls for the most part is hard to follow.
    const [{ dir, share }] = angles(part, s, c)
    if (s.round === 0) {
      t.score -= Math.max(0, 0.8 - share) * 45
    }
    // Large beats a slightly better one that is thin.
    const px = pixels({ ...c, up: s.d }, dir)
    t.score += Math.min(0, px - 30) * 1.6 + Math.min(8, Math.max(0, px - 30) * 0.4)
    t.trip.notes.px = px
    // Nobody lands on a plank, and the base stands on metal.
    const [start, end] = footing(part, c)
    t.score -= Math.max(0, 0.75 - start) * 24 + Math.max(0, 0.9 - end) * 44
    t.trip.notes.start = start
    t.trip.notes.end = end
    t.trip.notes.bare = tours.bare ? 1 : 0
    t.trip.notes.floats = c.floats
    t.trip.notes.clips = c.clips
    for (const g of [c.frame, c.decks, c.holes]) {
      g.dispose()
    }
  }
  tracks.sort((a, b) => b.score - a.score)
  return {
    tracks,
    notes: {
      sheet: t1 - t0,
      gather: t2 - t1,
      search: performance.now() - t2,
      marks: tours.marks.length,
      curves: kit.curves.length,
    },
  }
}

/** What a trip is made of, for telling them apart. */
const mix = (t: Trip) => {
  const m = new Map<Feat, number>()
  for (const p of t.pieces) {
    m.set(p.type, (m.get(p.type) ?? 0) + p.value)
  }
  return m
}
const same = (a: Map<Feat, number>, b: Map<Feat, number>) => {
  const size = (m: Map<Feat, number>) => or(Math.hypot(...m.values()), 1)
  let sum = 0
  for (const [k, v] of a) {
    sum += v * (b.get(k) ?? 0)
  }
  return sum / size(a) / size(b)
}
/** The three that are good and as different as they can be. */
export const choose = (all: Array<Track>, count = 3): Array<Track> => {
  // The blank side of a part is only for those that have no other.
  const full = all.filter((t) => (t.trip.notes.bare ?? 0) === 0)
  const ranked = [...(full.length >= count ? full : all)].sort((a, b) => b.score - a.score)
  const good = ranked.filter((t) => t.score > ranked[0]!.score * 0.72)
  const list = (good.length >= count * 2 ? good : ranked.slice(0, count * 3)).slice(0, 70)
  const out: Array<Track> = list.slice(0, 1)
  while (out.length < count) {
    let [best, top] = [null as Track | null, -1e9]
    for (const x of list) {
      if (out.includes(x)) {
        continue
      }
      let v = x.score
      for (const o of out) {
        if (o.setup === x.setup) {
          v -= 3 + Math.max(o.u === x.u ? alike(o.trip, x.trip) * 30 : 0, near(o, x) * 48) + shared(o, x) * 9
        }
        v -= same(mix(o.trip), mix(x.trip)) * 36
      }
      if (v > top) {
        ;[best, top] = [x, v]
      }
    }
    if (!best) {
      break
    }
    out.push(best)
  }
  return out
}
/** How many of the best things on one road are also on the other: the same hole or boss, done the same way. */
const shared = (a: Track, b: Track) => {
  const middle = (t: Track, p: Trip['pieces'][number]) => {
    const at = [p.from, (p.from + p.to) >> 1, p.to]
    return [at.reduce((n, i) => n + t.trip.x[i]!, 0) / 3, at.reduce((n, i) => n + t.trip.y[i]!, 0) / 3]
  }
  const good = (t: Track) => t.trip.pieces.filter((p) => p.value > 6 && p.type !== 'over')
  let n = 0
  for (const p of good(a)) {
    const [x = 0, y = 0] = middle(a, p)
    if (good(b).some((q) => q.type === p.type && Math.hypot(middle(b, q)[0]! - x, middle(b, q)[1]! - y) < 4 * a.u)) {
      n++
    }
  }
  return Math.min(3, n)
}
/** How much of one road runs where another does, for two of different sizes on one sheet. */
const near = (a: Track, b: Track) => {
  const [A, B] = [a.trip, b.trip]
  let n = 0
  let all = 0
  const lim = (1.6 * a.u) ** 2
  for (let i = 0; i < A.x.length; i += 6) {
    all++
    for (let j = 0; j < B.x.length; j += 4) {
      if ((A.x[i]! - B.x[j]!) ** 2 + (A.y[i]! - B.y[j]!) ** 2 < lim && Math.abs(A.z[i]! - B.z[j]!) < 1.5 * a.u) {
        n++
        break
      }
    }
  }
  return n / all
}

/** What a machinist would call a road that has one of these. */
const NAMES: Record<Feat, Array<string>> = {
  spiral: ['Boss Level', 'Round the Boss'],
  bore: ['Helical Entry', 'Bottoming Out', 'Blind Bore'],
  plunge: ['Pocket Money', 'Ramp Entry', 'Wall Finish'],
  mountain: ['Climb Milling', 'Outside Profile', 'Finish Contour'],
  lap: ['Indicator Sweep', 'Spring Pass'],
  slalom: ['Bolt Pattern', 'Peck Cycle', 'True Position'],
  canyon: ['Full Slot', 'Chip Evacuation'],
  shelf: ['Step Down', 'Step Over'],
  rim: ['Edge Break', 'Deburr', 'Burr Hand'],
  hole: ['Counterbore', 'Hole Shot'],
  bridge: ['Air Cut', 'Rapid Move'],
  over: ['Second Pass', 'Rework', 'Op Two'],
  fall: ['Z Crash', 'Drop Cut'],
  summit: ['Top Face'],
  gate: ['Through All', 'Clearance Fit', 'Go Gauge'],
  drill: ['Gun Drill', 'Cross Drilled', 'Deep Hole'],
  helix: ['Lead Angle', 'Feed per Rev'],
  thread: ['Single Point', 'Class Fit', 'Thread Relief'],
  teeth: ['Tooth Load', 'Chatter Marks', 'Backlash'],
  shoulder: ['Shoulder Work', 'Face and Turn', 'Turned Down'],
}
/** The maps of a part: three trips from the easiest to the hardest, each with a name of its own. */
export const maps = (all: Array<Track>, part: string): Array<Track> => {
  const three = choose(all)
  const ease = (t: Track) => (t.trip.notes.cover ?? 0) * Math.sqrt(t.trip.notes.length)
  three.sort((a, b) => ease(b) - ease(a))
  const used = new Set<string>()
  const best = (t: Track) => {
    const worth = new Map<Feat, number>()
    for (const p of t.trip.pieces) {
      const others = three.filter((o) => o !== t && o.trip.pieces.some((q) => q.type === p.type)).length
      worth.set(
        p.type,
        Math.max(
          worth.get(p.type) ?? 0,
          (p.value - (p.type === 'over' || p.type === 'bridge' || p.type === 'rim' ? 6 : 0)) / (1 + others),
        ),
      )
    }
    return [...worth].sort((a, b) => b[1] - a[1]).map(([k]) => k)
  }
  return three.map((t, i) => {
    const turn = hash(part)
    const name =
      best(t)
        .flatMap((k) => NAMES[k].map((_, i, list) => list[(i + turn) % list.length]!))
        .find((n) => !used.has(n)) ?? 'First Article'
    used.add(name)
    return { ...t, name, level: LEVELS[i]! }
  })
}
