import { DoubleSide, Ray, Vector3, type Vector3Tuple } from 'three'
import type { MeshBVH } from 'three-mesh-bvh'
import { BALL, blocked as shut, type Body, firstHit, HALF, lane, type Lane, type Level, STEP } from './base'
import { treeOf, type Works } from './lay'
import { SPACE, type Stand } from './sim'
import type { View } from './view'

/*
 * A road that is ready to play on: where it goes, where weapons can stand and what they see from there. A worker makes
 * it (mapper.ts) and sends a Dump; `revive` turns that into a Route again. All sizes are in `u`, which follows from how
 * much room the road has: every map gets about the same length of road and room beside it.
 */

export { BALL, HALF, STEP }
/** Furthest anything is looked up from a weapon, in u. */
export const FAR = 15

/** Where a weapon stands, or might. */
export interface Place {
  p: Vector3
  n: Vector3
  /** Any direction along the surface. */
  f: Vector3
}
export interface Site extends Place {
  /** 0 in a pocket or on a flat, 1 on a corner or boss. */
  high: number
  /** From the weapon's head to each sample of the road, in u; Infinity where metal is in the way. */
  dist: Float32Array
  /** The same for something flying over the road. */
  air: Float32Array
}
const isSite = (stand: Stand): stand is Site => 'p' in stand && 'n' in stand && 'f' in stand
/** The site of a weapon: in the world every weapon stands on a real one, and the rules only ask for part of it. */
export const siteOf = (stand: Stand): Site => {
  if (!isSite(stand)) {
    throw new Error('the weapon does not stand on a site')
  }
  return stand
}
/** A place that was tried: `why` says in a word or two what is wrong with it. */
export interface Try extends Place {
  why: string | null
}
/** The room each needs round it, in u. */
const FOOT = 0.42
/** The mouse is helped along this far, in u. */
const HELP = 0.75

export interface Route extends Lane {
  level: Level
  name: string
  count: number
  /** In u. */
  length: number
  /** Which way is up on this map: the part lies as it would in the machine for this side. */
  up: Vector3
  /** What the road lies on at each sample; see lay.ts. */
  bed: Uint8Array
  /** How much room there is over the road, in u: a big one has to duck. */
  head: Float32Array
  works: Works
  /** What is built there: whether something is in the way, and whether it is road. */
  built: MeshBVH | null
  van: Place
  /** Lays a weapon down where somebody points, a little to the side if that is all it takes. */
  fit: (p: Vector3, n: Vector3, others: Array<Place>, help?: boolean) => Try
  /** What a weapon sees from there, up to `reach` u. */
  survey: (at: Place, reach?: number) => Site
  /** Good places all along the road. */
  spots: Array<Site>
  views: [View, View]
  notes: Record<string, number>
}

const ray = new Ray()
export const blocked = (part: Body, a: Vector3, b: Vector3) => shut(part.bvh, a, b)

/** Finds out whether a weapon can stand somewhere, and what it would see. Fast enough to ask on every frame. */
export const surveyor = (
  part: Body,
  u: number,
  road: { c: Array<Vector3>; n: Array<Vector3>; van: Place; built: MeshBVH | null },
) => {
  const { c, n, van, built } = road
  const count = c.length
  const cast = (from: Vector3, dir: Vector3, far: number) => {
    ray.origin.copy(from)
    ray.direction.copy(dir)
    return firstHit(part.bvh, ray, DoubleSide, 0, far)
  }
  /** The same, but decks and brackets are in the way too. */
  const bump = (from: Vector3, dir: Vector3, far: number) => {
    const hit = cast(from, dir, far)
    const other = firstHit(built, ray, DoubleSide, 0, hit ? hit.distance : far)
    return other ?? hit
  }
  const RING = 12
  const x = new Vector3()
  const y = new Vector3()
  const d = new Vector3()
  const o = new Vector3()
  const down = new Vector3()
  const off = new Vector3()
  const push = new Vector3()
  const mid = new Vector3()
  const h = new Float32Array(RING)
  /** Sets `x` and `y` along the surface. */
  const frame = (up: Vector3) => {
    x.set(Math.abs(up.z) > 0.9 ? 1 : 0, 0, Math.abs(up.z) > 0.9 ? 0 : 1)
    x.addScaledVector(up, -x.dot(up)).normalize()
    y.crossVectors(up, x)
  }
  const spoke = (i: number) =>
    d
      .copy(x)
      .multiplyScalar(Math.cos((i / RING) * Math.PI * 2))
      .addScaledVector(y, Math.sin((i / RING) * Math.PI * 2))
  const TOP = 0.5
  /** Puts the foot flat on the metal round it. Says how much of the rim has nothing under it, or too much. */
  const lay = (p: Vector3, up: Vector3) => {
    for (let round = 0; round < 2; round++) {
      frame(up)
      down.copy(up).negate()
      const hit = cast(o.copy(p).addScaledVector(up, TOP * u), down, 1.1 * u)
      if (hit) {
        p.copy(hit.point)
      }
      off.set(0, 0, 0)
      let sum = 0
      let many = 0
      for (let i = 0; i < RING; i++) {
        const at = cast(
          o
            .copy(p)
            .addScaledVector(spoke(i), FOOT * u)
            .addScaledVector(up, TOP * u),
          down,
          (TOP + 0.45) * u,
        )
        h[i] = at ? TOP - at.distance / u : -9
        if (Math.abs(h[i]!) < 0.2) {
          ;[sum, many] = [sum + h[i]!, many + 1]
        }
      }
      if (round !== 0 || many < 9) {
        return
      }
      // Tilted to the metal under it, on a round side or a slope.
      for (let i = 0; i < RING / 2; i++) {
        if (Math.abs(h[i]!) < 0.2 && Math.abs(h[i + 6]!) < 0.2) {
          off.addScaledVector(spoke(i), ((h[i]! - h[i + 6]!) / (2 * FOOT)) * (2 / (RING / 2)))
        }
      }
      if (off.lengthSq() < 1e-6) {
        return
      }
      up.sub(off).normalize()
    }
  }
  const last = count - 1
  const things: Array<[Vector3, number, string]> = [
    [van.p, 1.5, 'the van'],
    [c[last]!.clone().addScaledVector(n[last]!, -BALL * u), 1.7, 'your base'],
    [c[0]!.clone().addScaledVector(n[0]!, -BALL * u), 1.5, 'landing site'],
  ]
  /** What is wrong with it, and which way would be better. */
  const wrong = (p: Vector3, up: Vector3, others: Array<Place>) => {
    let why: string | null = null
    push.set(0, 0, 0)
    const from = (q: Vector3, least: number, say: string) => {
      const far = q.distanceTo(p) / u
      if (far >= least) {
        return
      }
      why ??= say
      off.copy(p).sub(q)
      off.addScaledVector(up, -off.dot(up))
      if (off.lengthSq() < 1e-9) {
        off.copy(x)
      }
      push.addScaledVector(off.normalize(), least - far + 0.01)
    }
    mid.copy(p).addScaledVector(up, BALL * u)
    let near = 1e9
    let k0 = 0
    for (let k = 0; k < count; k++) {
      const e = c[k]!.distanceToSquared(mid)
      if (e < near && n[k]!.dot(up) > -0.5) {
        ;[near, k0] = [e, k]
      }
    }
    const wide = HALF + FOOT + 0.06
    if (near < (wide * u) ** 2) {
      why = 'on the road'
      off.copy(mid).sub(c[k0]!)
      off.addScaledVector(up, -off.dot(up))
      if (off.lengthSq() < 1e-9) {
        off.copy(x)
      }
      push.addScaledVector(off.normalize(), wide - Math.sqrt(near) / u + 0.01)
    }
    for (const [q, least, say] of things) {
      from(q, least, say)
    }
    for (const q of others) {
      from(q.p, SPACE, 'too close')
    }
    if (why) {
      return why
    }
    // Walls, and what is overhead.
    let walls = 0
    for (const lift of [0.4, 0.95]) {
      for (let i = 0; i < RING; i += lift < 0.5 ? 1 : 2) {
        const at = bump(o.copy(p).addScaledVector(up, lift * u), spoke(i), 0.52 * u)
        if (!at) {
          continue
        }
        walls++
        push.addScaledVector(spoke(i), -(0.54 - at.distance / u) * 0.6)
      }
    }
    if (walls !== 0 || bump(o.copy(p).addScaledVector(up, 0.3 * u), up, 1.3 * u)) {
      return 'no room'
    }
    let miss = 0
    let high = 0
    for (let i = 0; i < RING; i++) {
      if (Math.abs(h[i]!) < 0.17) {
        continue
      }
      if (h[i]! > 0) {
        high++
      } else {
        miss++
      }
      push.addScaledVector(spoke(i), -0.13)
    }
    // A small hole under the foot is no trouble.
    return high > 1 ? 'no room' : miss > 1 ? 'over the edge' : null
  }
  const P = new Vector3()
  const N = new Vector3()
  const fit = (p0: Vector3, n0: Vector3, others: Array<Place>, help = true): Try => {
    P.copy(p0)
    N.copy(n0)
    lay(P, N)
    let why = wrong(P, N, others)
    const first = { p: P.clone(), n: N.clone(), f: x.clone(), why }
    for (let k = 0; why && help && k < 6; k++) {
      if (push.length() > 0.45) {
        push.setLength(0.45)
      }
      if (push.length() < 0.02) {
        break
      }
      P.addScaledVector(push, u)
      if (P.distanceTo(first.p) > HELP * u) {
        break
      }
      lay(P, N)
      why = wrong(P, N, others)
    }
    return why ? first : { p: P.clone(), n: N.clone(), f: x.clone(), why }
  }
  const head = new Vector3()
  /** Directions all round, the same number for each bit of sky: ahead of the foot, beside it and up. */
  const ROUND = Array.from({ length: 96 }, (_, i): Vector3Tuple => {
    const z = 1 - (2 * i + 1) / 96
    const r = Math.sqrt(1 - z * z)
    return [Math.cos(i * 2.39996) * r, Math.sin(i * 2.39996) * r, z]
  })
  /** How much of what is near a weapon's head is metal: under a quarter on a flat, half of that on an edge. */
  const solid = (at: Place) => {
    y.crossVectors(at.n, at.f)
    let free = 0
    for (const [a, b, e] of ROUND) {
      const hit = cast(head, d.copy(at.f).multiplyScalar(a).addScaledVector(y, b).addScaledVector(at.n, e), 3 * u)
      free += hit ? (hit.distance / u / 3) ** 3 : 1
    }
    return 1 - free / ROUND.length
  }
  const survey = (at: Place, reach = FAR): Site => {
    head.copy(at.p).addScaledVector(at.n, 1.15 * u)
    const high = Math.min(1, Math.max(0, (0.165 - solid(at)) / 0.065))
    const dist = new Float32Array(count).fill(Infinity)
    const air = new Float32Array(count).fill(Infinity)
    for (let k = 0; k < count; k += 2) {
      const far = c[k]!.distanceTo(head) / u
      if (far > reach + 1) {
        continue
      }
      if (far <= reach && !shut(part.bvh, head, c[k]!)) {
        dist[k] = far
      }
      o.copy(c[k]!).addScaledVector(n[k]!, 0.9 * u)
      const above = o.distanceTo(head) / u
      if (above <= reach && !shut(part.bvh, head, o)) {
        air[k] = above
      }
      if (k + 1 < count) {
        dist[k + 1] = dist[k]!
        air[k + 1] = air[k]!
      }
    }
    return { ...at, high, dist, air }
  }
  return { fit, survey }
}

/** What the worker sends: numbers only. */
export interface Dump {
  level: Level
  name: string
  u: number
  up: Array<number>
  p: Float32Array
  n: Float32Array
  bed: Uint8Array
  head: Float32Array
  works: Works
  tree: ReturnType<typeof MeshBVH.serialize> | null
  van: Float32Array
  views: Array<{ dir: [number, number, number]; seen: Uint8Array }>
  spots: Array<{ at: Float32Array; high: number; dist: Float32Array; air: Float32Array }>
  notes: Record<string, number>
}
export const pack = (list: Array<Vector3>) => {
  const a = new Float32Array(list.length * 3)
  list.forEach((v, i) => v.toArray(a, i * 3))
  return a
}
export const unpack = (a: ArrayLike<number>) =>
  Array.from({ length: a.length / 3 }, (_, i) => new Vector3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]))
const place = (a: Float32Array): Place => {
  const v = unpack(a)
  return { p: v[0]!, n: v[1]!, f: v[2]! }
}
const view = (v: Dump['views'][number]): View => ({ dir: new Vector3(...v.dir), seen: v.seen })
export const revive = (part: Body, d: Dump): Route => {
  const road = lane(unpack(d.p), unpack(d.n), d.u)
  const van = place(d.van)
  const count = road.c.length
  const built = d.tree && treeOf(d.works, d.tree)
  return {
    ...road,
    level: d.level,
    name: d.name,
    count,
    length: count * STEP,
    up: new Vector3(...d.up),
    bed: d.bed,
    head: d.head,
    works: d.works,
    built,
    van,
    notes: d.notes,
    ...surveyor(part, d.u, { ...road, van, built }),
    spots: d.spots.map(({ at, ...s }) => ({ ...place(at), ...s })),
    views: [view(d.views[0]!), view(d.views[1]!)],
  }
}
