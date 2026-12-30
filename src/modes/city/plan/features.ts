/** Reads the machining features of a part (holes, pockets, slots, bosses) off its faces, and takes the Toolpath API's word for what they are wherever it has one. */
import { must } from '../../../core/must'
import type { Steps } from './pace'
import { Vector3 } from 'three'
import type { Part } from '../../../core/part'
import { raycast } from '../../../core/surface'
import type { ShopFeature } from '../../../core/shop'
import type { Patch } from '../streets/survey'

export type Kind =
  | 'top'
  | 'ledge'
  | 'pocket'
  | 'open pocket'
  | 'slot'
  | 'rib'
  | 'wall'
  | 'curved wall'
  | 'slope'
  | 'chamfer'
  | 'fillet'
  | 'inner fillet'
  | 'underside'
  | 'through hole'
  | 'blind hole'
  | 'counterbore'
  | 'threaded hole'
  | 'boss'
  | 'shaft'
  | 'undercut'
  | 'freeform'
  | 'detail'

/** One thing a machinist would point at. Lengths in play units; `mm` turns them into real ones. */
export interface Feature {
  id: number
  kind: Kind
  /** The way it opens or faces. */
  up: Vector3
  /** The middle of its mouth, floor or face. */
  at: Vector3
  /** Round things only. */
  r: number
  /** The wide end of a counterbore, and how deep that part is. */
  wide?: { r: number; depth: number } | undefined
  length: number
  width: number
  depth: number
  area: number
  through: boolean
  /** Share of its edge where material rises. */
  walled: number
  /** Faces it is made of, as places in the survey's list. */
  regions: Array<number>
  /** The walls and corners that rise from a floor. */
  sides?: Array<number> | undefined
  /** Same size and depth as at least two others: the number of them, and which one this is. */
  set?: { id: number; n: number; of: number; ring: boolean } | undefined
  /** What the Toolpath API calls it, for parts that came with a saved result. Then kind and sizes are its own. */
  real?: Array<ShopFeature> | undefined
}

const AX = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)]
const a_ = new Vector3()
const b_ = new Vector3()
const c_ = new Vector3()

/** How much of each face's edge rises, and what is next to it. */
function* edges(part: Part, patches: Array<Patch>): Steps<Array<Map<number, { up: number; down: number }>>> {
  const pos = part.geometry.getAttribute('position').array
  const grid = 400 / Math.max(part.size.x, part.size.y, part.size.z, 1e-6) / 0.05
  const ids = new Map<string, number>()
  const corner = (i: number) => {
    const k = `${Math.round(pos[i]! * grid)},${Math.round(pos[i + 1]! * grid)},${Math.round(pos[i + 2]! * grid)}`
    let v = ids.get(k)
    if (v === undefined) {
      ids.set(k, (v = ids.size))
    }
    return v
  }
  const open = new Map<number, { patch: number; tri: number; side: number }>()
  const near = patches.map(() => new Map<number, { up: number; down: number }>())
  const note = (p: number, q: number, tri: number, side: number, len: number) => {
    // Does the neighbour's far corner stand above this face or below it?
    const f = patches[p]!
    const i = tri * 9 + ((side + 2) % 3) * 3
    const e = tri * 9 + side * 3
    const rise =
      (pos[i]! - pos[e]!) * f.normal.x +
      (pos[i + 1]! - pos[e + 1]!) * f.normal.y +
      (pos[i + 2]! - pos[e + 2]!) * f.normal.z
    const m = near[p]!.get(q) ?? { up: 0, down: 0 }
    if (rise > 1e-4) {
      m.up += len
    } else {
      m.down += len
    }
    near[p]!.set(q, m)
  }
  for (const [p, f] of patches.entries()) {
    yield
    for (let t = f.start; t < f.end; t++) {
      const v = [corner(t * 9), corner(t * 9 + 3), corner(t * 9 + 6)]
      for (let s = 0; s < 3; s++) {
        const [a, b] = [v[s]!, v[(s + 1) % 3]!]
        if (a === b) {
          continue
        }
        const key = a < b ? a * 4194304 + b : b * 4194304 + a
        const other = open.get(key)
        if (!other) {
          open.set(key, { patch: p, tri: t, side: s })
          continue
        }
        open.delete(key)
        if (other.patch === p) {
          continue
        }
        const [i, j] = [t * 9 + s * 3, t * 9 + ((s + 1) % 3) * 3]
        const len = Math.hypot(pos[i]! - pos[j]!, pos[i + 1]! - pos[j + 1]!, pos[i + 2]! - pos[j + 2]!)
        note(p, other.patch, other.tri, other.side, len)
        note(other.patch, p, t, s, len)
      }
    }
  }
  return near
}

/** Length and width of a flat face, along and across its longer way. */
const spread = (part: Part, f: Patch) => {
  const pos = part.geometry.getAttribute('position').array
  const u = a_
    .crossVectors(Math.abs(f.normal.z) > 0.9 ? AX[0]! : AX[2]!, f.normal)
    .normalize()
    .clone()
  const v = new Vector3().crossVectors(f.normal, u)
  let best = { length: 0, width: Infinity }
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * (Math.PI / 2)
    const p = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a))
    const q = u.clone().multiplyScalar(-Math.sin(a)).addScaledVector(v, Math.cos(a))
    let [p0, p1, q0, q1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (let i = f.start * 9; i < f.end * 9; i += 3) {
      const [s, t] = [
        pos[i]! * p.x + pos[i + 1]! * p.y + pos[i + 2]! * p.z,
        pos[i]! * q.x + pos[i + 1]! * q.y + pos[i + 2]! * q.z,
      ]
      p0 = Math.min(p0, s)
      p1 = Math.max(p1, s)
      q0 = Math.min(q0, t)
      q1 = Math.max(q1, t)
    }
    const [l, w] = p1 - p0 > q1 - q0 ? [p1 - p0, q1 - q0] : [q1 - q0, p1 - p0]
    if (l * w < best.length * best.width || best.length === 0) {
      best = { length: l, width: w }
    }
  }
  return best
}

/** The features of a part: read from its shape, and corrected by the Toolpath API wherever it had a look. */
export function* recognise(part: Part, patches: Array<Patch>): Steps<Array<Feature>> {
  const out = yield* guess(part, patches)
  yield
  return refine(part, patches, out)
}

/** What a feature type from the Toolpath API means here, given which way the face looks. Null: the shape says it better. */
const NAMES: Record<string, (f: Feature) => Kind | null> = {
  chamfer: () => 'chamfer',
  slanted_face: (f) => (f.up.z < -0.17 ? 'underside' : 'slope'),
  outer_fillet: () => 'fillet',
  inner_fillet: () => 'inner fillet',
  contour_surface: () => 'freeform',
  undercut_wall: () => 'undercut',
  undercut_tslot: () => 'undercut',
  undercut_filleted_tslot: () => 'undercut',
  undercut_face: () => 'undercut',
  wall: (f) => (f.kind === 'curved wall' ? null : 'wall'),
  profile: (f) => (Math.abs(f.up.z) < 0.17 ? 'wall' : null),
  circular_wall: (f) => (f.kind === 'boss' || f.kind === 'shaft' ? null : 'curved wall'),
  face: (f) =>
    ['top', 'ledge', 'rib', 'wall', 'underside'].includes(f.kind)
      ? null
      : f.up.z > 0.5
        ? 'ledge'
        : f.up.z < -0.5
          ? 'underside'
          : 'wall',
}
/** Kinds, sizes and depths from the Toolpath API. Where the thing is, which way it opens and what is above it stays as found. */
const refine = (part: Part, patches: Array<Patch>, out: Array<Feature>): Array<Feature> => {
  const { shop } = part
  if (!shop) {
    return out
  }
  const at = new Map(part.model.regions.map((r, i) => [r.triangles.start, i]))
  const of = patches.map((p) => shop.of[at.get(p.start) ?? -1])
  for (const f of out) {
    const area = new Map<ShopFeature, number>()
    for (const i of f.regions) {
      if (of[i]) {
        area.set(of[i], (area.get(of[i]) ?? 0) + patches[i]!.area)
      }
    }
    const real = [...area].sort((a, b) => b[1] - a[1]).map(([s]) => s)
    if (real.length === 0) {
      continue
    }
    f.real = real
    const holes = real
      .filter((s) => s.type.endsWith('_hole') && (s.diameter ?? 0) !== 0)
      .sort((a, b) => must(a.diameter, 'diameter') - must(b.diameter, 'diameter'))
    if (holes.length !== 0) {
      const [thin, wide] = [holes[0]!, holes[holes.length - 1]!]
      f.r = (must(thin.diameter, 'diameter') / 2) * part.scale
      if (holes.length === 1) {
        f.depth = thin.depth * part.scale
      }
      const steps = holes.filter((h) => h.counterbore && h !== thin)
      f.wide =
        steps.length !== 0
          ? {
              r: (must(wide.diameter, 'diameter') / 2) * part.scale,
              depth: steps.reduce((n, h) => n + h.depth, 0) * part.scale,
            }
          : undefined
      f.kind = holes.some((h) => h.threaded)
        ? 'threaded hole'
        : f.wide
          ? 'counterbore'
          : f.through
            ? 'through hole'
            : 'blind hole'
      f.length = f.width = 2 * (f.wide?.r ?? f.r)
      continue
    }
    if (['through hole', 'blind hole', 'counterbore', 'threaded hole'].includes(f.kind)) {
      continue
    }
    const s = real[0]!
    const pocket = /pocket/.test(s.type) && f.up.dot(s.dir) > 0.9
    f.kind = pocket ? (s.type === 'pocket' ? 'pocket' : 'open pocket') : (NAMES[s.type]?.(f) ?? f.kind)
    if (pocket) {
      f.depth = s.depth * part.scale
    }
    if (s.radius !== undefined && s.radius !== 0 && /fillet/.test(s.type)) {
      f.r = s.radius * part.scale
    }
    // It leans and it is narrow, but nobody who cuts it would call it a chamfer.
    if (f.kind === 'chamfer' && s.type !== 'chamfer') {
      f.kind = f.up.z < -0.17 ? 'underside' : f.up.z > 0.17 ? 'slope' : 'wall'
    }
  }
  // Equal is what the drawing calls equal, whichever step they stand on.
  const pool = out.filter(
    (f) => f.real && ['through hole', 'blind hole', 'counterbore', 'threaded hole', 'boss'].includes(f.kind),
  )
  for (const f of out) {
    if (f.real) {
      f.set = undefined
    }
  }
  let sets = 1000
  for (const f of pool) {
    if (f.set) {
      continue
    }
    const key = (g: Feature) =>
      must(g.real, 'real')
        .filter((s) => (s.diameter ?? 0) !== 0)
        .map((s) => `${s.type} ${must(s.diameter, 'diameter').toFixed(2)} ${s.depth.toFixed(1)}`)
        .sort()
        .join()
    const mates = pool.filter((g) => !g.set && g.kind === f.kind && g.up.dot(f.up) > 0.99 && key(g) === key(f))
    if (mates.length < 3) {
      continue
    }
    sets++
    mates.forEach((g, n) => {
      g.set = { id: sets, n, of: mates.length, ring: false }
    })
  }
  return out
}

/** Reads the faces of any part as features. No tool data needed: only shapes and what stands next to what. */
function* guess(part: Part, patches: Array<Patch>): Steps<Array<Feature>> {
  const out: Array<Feature> = []
  const near = yield* edges(part, patches)
  yield
  const taken = new Uint8Array(patches.length)
  const big = Math.max(part.size.x, part.size.y, part.size.z)
  const small = big * 0.004
  const add = (f: Omit<Feature, 'id'>) => out.push({ ...f, id: out.length })

  // ---- everything that turns round an axis
  interface Bore {
    patches: Array<number>
    r: number
    low: number
    high: number
    turn: number
    even: boolean
    lean: number
  }
  const round = (inward: boolean) => {
    const lines: Array<{ axis: Vector3; c: Vector3; bores: Array<Bore> }> = []
    patches.forEach((p, i) => {
      if (p.form !== 'round' || p.inward !== inward) {
        return
      }
      const line =
        lines.find((l) => {
          if (Math.abs(l.axis.dot(p.axis)) < 0.9995) {
            return false
          }
          b_.subVectors(p.center, l.c)
          return b_.addScaledVector(l.axis, -b_.dot(l.axis)).length() < 0.03 * p.radius + small * 0.5
        }) ?? (lines.push({ axis: p.axis.clone(), c: p.center.clone(), bores: [] }), lines[lines.length - 1]!)
      const flip = line.axis.dot(p.axis) < 0
      const [low, high] = flip ? [-p.high, -p.low] : [p.low, p.high]
      const same = line.bores.find(
        (b) =>
          Math.abs(b.r - p.radius) < 0.02 * p.radius + small * 0.2 &&
          low < b.high + small &&
          high > b.low - small &&
          b.even === p.even,
      )
      if (same) {
        same.patches.push(i)
        same.turn += p.turn
        same.low = Math.min(same.low, low)
        same.high = Math.max(same.high, high)
      } else {
        line.bores.push({ patches: [i], r: p.radius, low, high, turn: p.turn, even: p.even, lean: p.lean })
      }
    })
    return lines
  }
  for (const l of round(true)) {
    yield
    const full = l.bores.filter((b) => b.turn > 0.8).sort((a, b) => a.low - b.low)
    // Runs of bores that touch are one hole with steps.
    const stacks: Array<Array<Bore>> = []
    for (const b of full) {
      const last = stacks[stacks.length - 1]
      if (last && b.low < Math.max(...last.map((q) => q.high)) + Math.max(small, 0.12 * b.r)) {
        last.push(b)
      } else {
        stacks.push([b])
      }
    }
    for (const s of stacks) {
      const bores = s.filter((b) => b.even && b.lean < 0.12)
      const wavy = s.filter((b) => !b.even && b.lean > 0.12 && b.lean < 0.85 && b.high - b.low > b.r * 0.6)
      if (bores.length === 0 && wavy.length === 0) {
        continue
      }
      const low = Math.min(...s.map((b) => b.low))
      const high = Math.max(...s.map((b) => b.high))
      const rim = Math.max(...s.map((b) => b.r))
      const on = (t: number, out = new Vector3()) => out.copy(l.c).addScaledVector(l.axis, t - l.c.dot(l.axis))
      const from = on((low + high) / 2)
      const half = (high - low) / 2
      const up = raycast(part, from, l.axis)
      const down = raycast(part, from, c_.copy(l.axis).negate())
      const tip = 0.75 * rim + small
      const shutUp = !!up && up.distance < half + tip && up.normal.dot(l.axis) < 0
      const shutDown = !!down && down.distance < half + tip && down.normal.dot(l.axis) > 0
      if (shutUp && shutDown) {
        continue
      }
      const through = !shutUp && !shutDown
      // For a hole open at both ends, the end that looks more at the sky.
      const dir = shutUp ? -1 : shutDown ? 1 : l.axis.z >= -1e-6 ? 1 : -1
      const sorted = [...(bores.length !== 0 ? bores : wavy)].sort((a, b) => dir * (b.high - a.high))
      const main = [...sorted].sort((a, b) => b.high - b.low - (a.high - a.low))[0]!
      const mouth = sorted[0]!
      const next = sorted[1]
      const cb = next && mouth.r > next.r * 1.2 ? { r: mouth.r, depth: mouth.high - mouth.low } : undefined
      const regions = s.flatMap((b) => b.patches)
      // The flat ring of a counterbore belongs to it.
      for (const i of Array.from(regions)) {
        near[i]!.forEach((_, q) => {
          if (
            patches[q]!.form === 'plane' &&
            patches[q]!.reach < rim * 2.9 &&
            !regions.includes(q) &&
            Math.abs(patches[q]!.normal.dot(l.axis)) > 0.99
          ) {
            regions.push(q)
          }
        })
      }
      const floor = shutUp ? up : shutDown ? down : null
      if (floor) {
        const i = patches.findIndex((p) => floor.triangle >= p.start && floor.triangle < p.end)
        if (i >= 0 && patches[i]!.reach < rim * 3.2) {
          regions.push(i)
        }
      }
      for (const i of regions) {
        taken[i] = 1
      }
      add({
        kind:
          wavy.length !== 0 && wavy.some((w) => w.high - w.low > (high - low) * 0.3)
            ? 'threaded hole'
            : cb
              ? 'counterbore'
              : through
                ? 'through hole'
                : 'blind hole',
        up: l.axis.clone().multiplyScalar(dir),
        at: on(dir > 0 ? high : low),
        r: cb && next ? next.r : main.r,
        wide: cb,
        length: rim * 2,
        width: rim * 2,
        depth: high - low,
        area: s.reduce((n, b) => n + b.patches.reduce((m, q) => m + patches[q]!.area, 0), 0),
        through,
        walled: 1,
        regions,
      })
    }
  }
  for (const l of round(false)) {
    for (const b of l.bores) {
      if (b.turn < 0.8 || !(b.high - b.low > small)) {
        continue
      }
      const flat = Math.abs(l.axis.z) < 0.5
      const c = l.c.clone().addScaledVector(l.axis, b.high - l.c.dot(l.axis))
      // As wide as the part itself: that is the part, not something on it.
      const whole = b.r * 2 > Math.min(part.size.x, part.size.y) * 0.8
      for (const i of b.patches) {
        taken[i] = 1
      }
      add({
        kind: flat || whole ? 'shaft' : 'boss',
        up: l.axis.clone(),
        at: c,
        r: b.r,
        length: b.high - b.low,
        width: b.r * 2,
        depth: b.high - b.low,
        area: b.patches.reduce((m, q) => m + patches[q]!.area, 0),
        through: false,
        walled: 0,
        regions: [...b.patches],
      })
    }
  }

  // ---- everything else, a face at a time
  patches.forEach((p, i) => {
    if ((taken[i] ?? 0) !== 0) {
      return
    }
    const base = {
      up: p.normal.clone(),
      at: p.center.clone(),
      r: p.form === 'round' ? p.radius : 0,
      area: p.area,
      through: false,
      regions: [i],
    }
    if (p.form !== 'plane') {
      const long = p.high - p.low
      const wide = p.form === 'round' ? p.radius * p.turn * Math.PI * 2 : p.area / Math.max(1e-6, p.reach)
      const size = {
        length: Math.max(long, wide),
        width: Math.min(long, wide),
        depth: p.form === 'round' ? p.radius : 0,
        walled: 0,
      }
      const upright = p.up[1] < 0.2 && p.up[0] > -0.2
      if (p.area < small * small * 4) {
        add({ ...base, ...size, kind: 'detail' })
      } else if (p.form === 'round' && p.turn < 0.4 && p.radius < big * 0.13 && !upright) {
        add({ ...base, ...size, kind: p.inward ? 'inner fillet' : 'fillet' })
      } else if (upright) {
        add({ ...base, ...size, depth: p.high - p.low, kind: 'curved wall' })
      } else if (p.normal.z < -0.5) {
        add({ ...base, ...size, kind: 'underside' })
      } else {
        add({
          ...base,
          ...size,
          kind: p.form === 'round' && p.turn >= 0.4 && Math.abs(p.axis.z) < 0.5 ? 'shaft' : 'slope',
        })
      }
      return
    }
    const { length, width } = spread(part, p)
    let up = 0
    let all = 0
    let tall = 0
    let drop = 0
    near[i]!.forEach((e, q) => {
      const o = patches[q]!
      // A hole in the floor is not an edge of the floor.
      if (o.form === 'round' && o.inward && o.turn > 0.45) {
        return
      }
      all += e.up + e.down
      up += e.up
      const pos = part.geometry.getAttribute('position').array
      if (e.up + e.down > width * 0.2) {
        let [lo, hi] = [0, 0]
        for (let v = o.start * 9; v < o.end * 9; v += 3) {
          const h =
            (pos[v]! - p.center.x) * p.normal.x +
            (pos[v + 1]! - p.center.y) * p.normal.y +
            (pos[v + 2]! - p.center.z) * p.normal.z
          lo = Math.min(lo, h)
          hi = Math.max(hi, h)
        }
        if (e.up > e.down) {
          tall = Math.max(tall, hi)
        } else {
          drop = Math.max(drop, -lo)
        }
      }
    })
    const walled = all !== 0 ? up / all : 0
    const slim = length / Math.max(1e-6, width)
    const square = AX.some((a) => Math.abs(a.dot(p.normal)) > 0.999)
    const size = { length, width, depth: tall, walled }
    if (p.area < small * small * 6) {
      return void add({ ...base, ...size, kind: 'detail' })
    }
    if (!square) {
      if (width < big * 0.035 && slim > 1.4 && walled < 0.6) {
        return void add({ ...base, ...size, kind: 'chamfer' })
      }
      if (Math.abs(p.normal.z) < 0.17) {
        return void add({ ...base, ...size, kind: 'wall', depth: p.high - p.low })
      }
      return void add({ ...base, ...size, kind: p.normal.z < 0 ? 'underside' : 'slope' })
    }
    // Seen from the side it faces: hollow, open, or standing out.
    const hollow = tall > small && walled > 0.2
    let kind: Kind
    if (hollow && slim > 3.4 && walled > 0.5 && tall > width * 0.2) {
      kind = 'slot'
    } else if (hollow && walled > 0.86) {
      kind = 'pocket'
    } else if (hollow && walled > 0.38) {
      kind = 'open pocket'
    } else if (hollow) {
      kind = 'ledge'
    } else if (slim > 4 && width < big * 0.06 && drop > width) {
      kind = 'rib'
    } else {
      kind = 'top'
    }
    if (Math.abs(p.normal.z) < 0.5 && (kind === 'top' || kind === 'ledge' || kind === 'rib')) {
      kind = 'wall'
    } else if (p.normal.z < -0.5 && !hollow) {
      kind = 'underside'
    }
    // Only the highest flats are the top; the rest are steps.
    if (kind === 'top' && p.center.z < part.max.z - part.size.z * 0.12) {
      kind = 'ledge'
    }
    add({ ...base, ...size, kind })
  })

  yield
  // A floor owns the walls round it.
  for (const f of out) {
    if (f.kind !== 'pocket' && f.kind !== 'open pocket' && f.kind !== 'slot') {
      continue
    }
    const i = f.regions[0]!
    const sides = new Set<number>()
    const climb = (from: number, deep: number) =>
      near[from]!.forEach((e, q) => {
        if (
          q === i ||
          sides.has(q) ||
          (taken[q] ?? 0) !== 0 ||
          Math.abs(patches[q]!.normal.dot(patches[i]!.normal)) > 0.9
        ) {
          return
        }
        if (deep !== 0 || e.up > e.down) {
          // Over a fillet to the wall behind it.
          sides.add(q)
          if (deep === 0 && patches[q]!.form === 'round' && patches[q]!.up[1] - patches[q]!.up[0] > 0.5) {
            climb(q, 1)
          }
        }
      })
    climb(i, 0)
    f.sides = [...sides]
  }

  yield
  // ---- sets: a bolt circle, a row of standoffs
  let sets = 0
  const pool = out.filter(
    (f) =>
      f.r !== 0 &&
      (f.kind === 'blind hole' ||
        f.kind === 'through hole' ||
        f.kind === 'counterbore' ||
        f.kind === 'threaded hole' ||
        f.kind === 'boss'),
  )
  for (const f of pool) {
    if (f.set) {
      continue
    }
    const mates = pool.filter(
      (g) =>
        !g.set &&
        g.kind === f.kind &&
        Math.abs(g.r - f.r) < 0.02 * f.r + small * 0.05 &&
        Math.abs(g.depth - f.depth) < 0.05 * f.depth + small &&
        g.up.dot(f.up) > 0.99 &&
        Math.abs(a_.subVectors(g.at, f.at).dot(f.up)) < small * 2,
    )
    if (mates.length < 3) {
      continue
    }
    const c = mates.reduce((s, m) => s.add(m.at), new Vector3()).divideScalar(mates.length)
    const d = mates.map((m) => m.at.distanceTo(c))
    const mean = d.reduce((a, b) => a + b, 0) / d.length
    const ring = d.every((v) => Math.abs(v - mean) < mean * 0.04)
    sets++
    mates.forEach((m, n) => {
      m.set = { id: sets, n, of: mates.length, ring }
    })
  }
  return out
}
