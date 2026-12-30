import { must } from '../../core/must'
import { BoxGeometry, BufferGeometry, DoubleSide, Float32BufferAttribute, Matrix4, Ray, Vector3 } from 'three'
import { type Body, firstHit, floatsOf, HALF } from './base'
import type { Frame } from './terrain'

/*
 * A trip as it stands on the part: painted on the metal where there is metal, and a built deck where there is none, held up
 * by brackets on a wall, trestles on whatever is below, or a girder from one side to the other. Nothing floats.
 */

/** Where a road goes, on its sheet. */
export interface Path {
  x: Array<number>
  y: Array<number>
  z: Array<number>
  /** Where the wall faces while it goes straight down one; else NaN. */
  w: Array<number>
  /** Through metal, in a hole drilled for it: from which sample to which. */
  bored: Array<[number, number]>
}
export interface Course {
  u: number
  /** Middle of the road, up, along, and to the right. */
  p: Array<Vector3>
  n: Array<Vector3>
  t: Array<Vector3>
  b: Array<Vector3>
  /** 0 on metal, 1 a deck, 2 painted straight down a wall, 3 inside the metal. */
  kind: Uint8Array
  /** What holds the decks: brackets, trestles and girders, as corners of triangles. */
  frame: BufferGeometry
  /** The dark of the holes drilled for it. */
  holes: BufferGeometry
  decks: BufferGeometry
  deckAt: Float32Array
  /** Deck samples with nothing under them for longer than a girder can span. */
  floats: number
  clips: number
}

/** How thick a deck is and how wide, in u. */
const THICK = 0.17
const WIDE = HALF + 0.05
/** Longest free span of a girder. */
const REACH = 13

const ray = new Ray()
/** No kinks where a line meets a curve. */
const ease = (t: Path): Path => {
  let { x, y } = t
  const n = x.length
  const still = x.map((_, i) => i < 2 || i > n - 3 || [-6, -4, -2, 0, 2, 4, 6].some((k) => Number.isFinite(t.w[i + k])))
  const soften = (v: Array<number>) => v.map((a, i) => (still[i] ? a : a * 0.5 + (v[i - 1]! + v[i + 1]!) * 0.25))
  for (let pass = 0; pass < 8; pass++) {
    x = soften(x)
    y = soften(y)
  }
  return { ...t, x, y }
}
/** How much of the ground under the landing site and under the base is there: 1 is solid all round. */
export const footing = (part: Body, { p, n, t, b, u }: Pick<Course, 'p' | 'n' | 't' | 'b' | 'u'>): [number, number] => {
  const [o, down] = [new Vector3(), new Vector3()]
  const solid = (i: number, r: number) => {
    let good = 0
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2
      o.copy(p[i]!)
        .addScaledVector(t[i]!, Math.cos(a) * r * u)
        .addScaledVector(b[i]!, Math.sin(a) * r * u)
        .addScaledVector(n[i]!, 0.9 * u)
      ray.origin.copy(o)
      ray.direction.copy(down.copy(n[i]!).negate())
      const hit = firstHit(part.bvh, ray, DoubleSide, 0, 1.3 * u)
      if (hit && Math.abs(hit.distance / u - 0.9) < 0.22) {
        good++
      }
    }
    return good / 12
  }
  return [solid(0, 1.05), solid(p.length - 1, 1.15)]
}
export const course = (part: Body, s: Frame, trip: Path, u: number): Course => {
  const t = ease(trip)
  const count = t.x.length
  const cast = (o: Vector3, d: Vector3, far: number) => {
    ray.origin.copy(o)
    ray.direction.copy(d)
    return firstHit(part.bvh, ray, DoubleSide, 0, far)
  }
  let p: Array<Vector3> = []
  const n: Array<Vector3> = []
  const kind = new Uint8Array(count)
  const q = new Vector3()
  const d = new Vector3()
  for (let i = 0; i < count; i++) {
    const at = s.at(t.x[i]!, t.y[i]!, t.z[i]!, new Vector3())
    const up = s.up(t.x[i]!, t.y[i]!, new Vector3())
    if (Number.isFinite(t.w[i])) {
      s.at(t.x[i]! + Math.cos(t.w[i]!), t.y[i]! + Math.sin(t.w[i]!), t.z[i]!, d)
        .sub(at)
        .normalize()
      // Exactly on the wall, wherever the grid thought it was.
      const hit = cast(
        q
          .copy(at)
          .addScaledVector(d, 1.2 * u)
          .addScaledVector(up, -0.02 * u),
        d.clone().negate(),
        2.4 * u,
      )
      if (hit) {
        at.copy(hit.point)
      }
      kind[i] = 2
      n.push(d.clone())
    } else {
      n.push(up)
    }
    p.push(at)
  }
  // Softer up and down, except where it falls.
  for (let pass = 0; pass < 10; pass++) {
    p = p.map((v, i) => {
      if (i === 0 || i === count - 1 || (kind[i] ?? 0) !== 0 || (kind[i - 1] ?? 0) !== 0 || (kind[i + 1] ?? 0) !== 0) {
        return v
      }
      const up = n[i]!
      return v.clone().addScaledVector(
        up,
        q
          .copy(p[i - 1]!)
          .add(p[i + 1]!)
          .multiplyScalar(0.5)
          .sub(v)
          .dot(up) * 0.5,
      )
    })
  }
  const along = () =>
    p.map((_, i) =>
      p[Math.min(count - 1, i + 1)]!.clone()
        .sub(p[Math.max(0, i - 1)]!)
        .normalize(),
    )
  let dir = along()
  const side = () => dir.map((v, i) => new Vector3().crossVectors(v, n[i]!).normalize())
  let b = side()
  // The landing site and the base are wider than the road: next to a wall it swings out for them.
  for (const [i, e, room] of [
    [0, 1, 1.25],
    [count - 1, -1, 1.35],
  ] as const) {
    if ((kind[i] ?? 0) !== 0) {
      continue
    }
    const [left = 0, right = 0] = [-1, 1].map(
      (x) =>
        Math.min(
          ...[-0.8, 0, 0.8].map(
            (z) =>
              cast(
                q
                  .copy(p[i]!)
                  .addScaledVector(n[i]!, 0.45 * u)
                  .addScaledVector(dir[i]!, z * u),
                d.copy(b[i]!).multiplyScalar(x),
                3 * u,
              )?.distance ?? 3 * u,
          ),
        ) / u,
    )
    const near = Math.min(left, right)
    if (near >= room) {
      continue
    }
    const go = Math.min(room - near, Math.max(0, (Math.max(left, right) - near) / 2)) * (left < right ? 1 : -1) * u
    for (let k = 0; k < 20 && (kind[i + k * e] ?? 0) === 0; k++) {
      const f = 1 - k / 20
      p[i + k * e]!.addScaledVector(b[i + k * e]!, go * f * f * (3 - 2 * f))
    }
  }
  dir = along()
  b = side()
  // Where it goes into the metal and comes out.
  const mouths: Array<{ at: Vector3; i: number; e: 1 | -1 }> = []
  for (const [from, to] of trip.bored) {
    const ends = (
      [
        [from, 1],
        [to, -1],
      ] as const
    ).map(([i, e]) => {
      const j = i + e
      const hit = cast(
        q
          .copy(p[j]!)
          .addScaledVector(n[j]!, 0.7 * u)
          .addScaledVector(dir[j]!, -e * 1.2 * u),
        d.copy(dir[j]!).multiplyScalar(e),
        4 * u,
      )
      if (!hit) {
        return i
      }
      const at = hit.point.clone().addScaledVector(n[j]!, -0.7 * u)
      mouths.push({ at, i: j, e })
      let k = i
      while (k !== (e > 0 ? to : from) && d.copy(p[k]!).sub(at).dot(dir[j]!) * e < 0.05 * u) {
        k += e
      }
      return k
    })
    for (let k = ends[0]!; k <= ends[1]!; k++) {
      kind[k] = 3
    }
  }
  // Metal right under it, middle and shoulders?
  for (let i = 0; i < count; i++) {
    if ((kind[i] ?? 0) !== 0) {
      continue
    }
    let most = 0
    let mid = 0
    for (const e of [0, -HALF * 0.9, HALF * 0.9]) {
      const hit = cast(
        q
          .copy(p[i]!)
          .addScaledVector(b[i]!, e * u)
          .addScaledVector(n[i]!, 0.35 * u),
        d.copy(n[i]!).negate(),
        1.2 * u,
      )
      const gap = hit ? hit.distance / u - 0.35 : 9
      if (e === 0) {
        mid = gap
      }
      most = Math.max(most, Math.abs(gap))
    }
    if (most > 0.13) {
      kind[i] = 1
    } else {
      p[i]!.addScaledVector(n[i]!, -mid * u)
    }
  }
  // No crumbs of deck, and none of paint between decks.
  for (const v of [0, 1]) {
    for (let i = 0; i < count;) {
      let k = i
      while (k < count && kind[k] === kind[i]) {
        k++
      }
      if (kind[i] === v && k - i < 4 && i > 0 && k < count && kind[i - 1] === 1 - v && kind[k] === 1 - v) {
        for (let m = i; m < k; m++) {
          kind[m] = 1 - v
        }
      }
      i = k
    }
  }
  dir = along()
  // At an edge the road leans over it.
  const lean = n.map((v, i) => {
    if (!kind.subarray(Math.max(0, i - 2), i + 3).includes(2)) {
      return v
    }
    const m = new Vector3()
    for (let k = -1; k <= 1; k++) {
      m.add(n[Math.min(count - 1, Math.max(0, i + k))]!)
    }
    return m.normalize()
  })
  b = side()

  const tri: Array<number> = []
  const quad = (a: Vector3, e: Vector3, f: Vector3, g: Vector3) => {
    for (const v of [a, e, f, a, f, g]) {
      tri.push(v.x, v.y, v.z)
    }
  }
  const box = (c: Vector3, X: Vector3, Y: Vector3, Z: Vector3, sx: number, sy: number, sz: number) => {
    const g = new BoxGeometry(sx, sy, sz).toNonIndexed()
    g.applyMatrix4(new Matrix4().makeBasis(X, Y, Z).setPosition(c))
    const array = floatsOf(g.getAttribute('position'))
    for (let k = 0; k < array.length; k++) {
      tri.push(array[k]!)
    }
  }
  const beam = (a: Vector3, e: Vector3, w: number, up: Vector3) => {
    const Z = e.clone().sub(a)
    const l = Z.length()
    if (l < 1e-3) {
      return
    }
    Z.divideScalar(l)
    const X = new Vector3().crossVectors(up, Z)
    if (X.lengthSq() < 1e-6) {
      X.set(1, 0, 0).cross(Z)
    }
    X.normalize()
    box(a.clone().add(e).multiplyScalar(0.5), X, new Vector3().crossVectors(Z, X), Z, w, w, l)
  }
  // The decks: a slab with a curb on each side.
  const slab: Array<number> = []
  /** Which sample each corner of it is at. */
  const slabAt: Array<number> = []
  const ring = (i: number) => {
    const up = n[i]!
    const o = (e: number, h: number) =>
      p[i]!.clone()
        .addScaledVector(b[i]!, e * u)
        .addScaledVector(up, h * u)
    return [
      o(-WIDE - 0.07, 0.1),
      o(-WIDE, 0.1),
      o(-WIDE, 0.0),
      o(WIDE, 0.0),
      o(WIDE, 0.1),
      o(WIDE + 0.07, 0.1),
      o(WIDE + 0.07, -THICK),
      o(-WIDE - 0.07, -THICK),
    ]
  }
  const isDeck = (i: number) => kind[i] === 1
  const runs: Array<[number, number]> = []
  for (let i = 0; i < count; i++) {
    if (!isDeck(i)) {
      continue
    }
    let k = i
    while (k + 1 < count && isDeck(k + 1)) {
      k++
    }
    // Half a step further, onto the metal.
    const [from, to] = [Math.max(0, i - 1), Math.min(count - 1, k + 1)]
    runs.push([from, to])
    let last = ring(from)
    const cap = (r: Array<Vector3>, at: number) => {
      for (const [a, e, f, g] of [
        [0, 1, 2, 7],
        [2, 3, 6, 7],
        [3, 4, 5, 6],
      ] as const) {
        for (const v of [r[a]!, r[e]!, r[f]!, r[a]!, r[f]!, r[g]!]) {
          slab.push(v.x, v.y, v.z)
          slabAt.push(at)
        }
      }
    }
    cap(last, from)
    for (let m = from + 1; m <= to; m++) {
      const now = ring(m)
      for (let e = 0; e < 8; e++) {
        const f = (e + 1) % 8
        for (const v of [last[e]!, now[e]!, now[f]!, last[e]!, now[f]!, last[f]!]) {
          slab.push(v.x, v.y, v.z)
        }
        slabAt.push(m - 1, m, m, m - 1, m, m - 1)
      }
      last = now
    }
    cap(last, to)
    i = k
  }
  // What holds them.
  let floats = 0
  const down = new Vector3()
  const lateral = new Vector3()
  /** Whether a leg at a place would stand on the road itself. */
  const onRoad = (at: Vector3, i: number) => {
    for (let k = 0; k < count; k += 2) {
      if (Math.abs(k - i) < 14) {
        continue
      }
      d.copy(p[k]!).sub(at)
      const h = d.dot(n[i]!)
      if (h > 0.5 * u || d.addScaledVector(n[i]!, -h).lengthSq() > (0.8 * u) ** 2) {
        continue
      }
      return true
    }
    return false
  }
  for (const [from, to] of runs) {
    const held: Array<number> = [from, to]
    if (from === 0 && kind[0] === 1) {
      held.shift()
    }
    if (to === count - 1 && kind[to] === 1) {
      held.pop()
    }
    let lastHold = -99
    for (let i = from; i <= to; i += 1) {
      if (i - lastHold < 6) {
        continue
      }
      down.copy(n[i]!).negate()
      // It lies on something: the crown of a tooth, an edge.
      if (
        [0, -0.45, 0.45].some(
          (e) =>
            cast(
              q
                .copy(p[i]!)
                .addScaledVector(b[i]!, e * u)
                .addScaledVector(n[i]!, 0.05 * u),
              down,
              (THICK + 0.12) * u,
            ) !== null,
        )
      ) {
        held.push(i)
        lastHold = i
        continue
      }
      // A wall close by on one side? A long arm only where nothing else will do.
      let best: { e: number; far: number; low?: number } | null = null
      let hang: { e: number; far: number } | null = null
      for (const e of [-1, 1]) {
        lateral.copy(b[i]!).multiplyScalar(e)
        const [high = 0, low = 0] = [0.3, 0.75].map(
          (h) => cast(q.copy(p[i]!).addScaledVector(n[i]!, -h * u), lateral, 3.6 * u)?.distance ?? 99 * u,
        )
        // The same wall for the arm and for its strut, or the arm would go through one to reach the other.
        let far = Math.abs(high - low) < 0.25 * u ? Math.max(high, low) / u : 9
        // A long arm needs more wall under it.
        if (far > 1.7 && far < 9) {
          const hit = cast(q.copy(p[i]!).addScaledVector(n[i]!, -(0.3 + far * 0.45) * u), lateral, 3.7 * u)
          if (!hit || Math.abs(hit.distance / u - far) > 0.3) {
            far = 9
          }
        }
        // Over a lip or under one: the arm to one and the strut to the other.
        const both = Math.abs(high - low) < 1.1 * u && far === 9 && Math.max(high, low) < 3 * u
        if (both) {
          best ??= { e, far: high / u, low: low / u }
        }
        if (far < 3.5 && (!best || far < best.far || (best.low ?? 0) !== 0)) {
          best = { e, far }
        }
        // At the bottom of a wall there is only the wall beside it: the plate goes up instead of down.
        if (!best) {
          const [here = 0, over = 0] = [0.1, -0.5].map(
            (h) => (cast(q.copy(p[i]!).addScaledVector(n[i]!, -h * u), lateral, 2.2 * u)?.distance ?? 99 * u) / u,
          )
          if (Math.abs(here - over) < 0.2 && here > WIDE && here < 2.2) {
            hang ??= { e, far: here }
          }
        }
      }
      const arm = () => {
        const { e, far, low } = must(best, 'best')
        const P = (x: number, y: number, z: number) =>
          p[i]!.clone()
            .addScaledVector(b[i]!, e * x * u)
            .addScaledVector(n[i]!, y * u)
            .addScaledVector(dir[i]!, z * u)
        const w = 0.07
        const [inn, out] = [far + 0.05, -WIDE * 0.85]
        // Arm, wall plate and strut.
        box(
          P((inn + out) / 2, -THICK - 0.05, 0),
          b[i]!,
          n[i]!,
          new Vector3().crossVectors(b[i]!, n[i]!),
          (inn - out) * u,
          0.11 * u,
          0.15 * u,
        )
        const tall = (low ?? 0) !== 0 ? 0.75 / 0.82 : Math.max(0.95, far * 0.62)
        if ((low ?? 0) === 0) {
          box(
            P(far, -THICK - tall * 0.44, 0),
            b[i]!,
            n[i]!,
            new Vector3().crossVectors(b[i]!, n[i]!),
            0.08 * u,
            tall * u,
            0.3 * u,
          )
        }
        beam(
          P(low !== undefined && low !== 0 ? low + 0.05 : far, -THICK - tall * 0.82, 0),
          P(out + 0.12, -THICK - 0.06, 0),
          w * 1.7 * u,
          n[i]!,
        )
        held.push(i)
        lastHold = i
      }
      if (best && best.far < 1.75) {
        arm()
        continue
      }
      // A trestle on whatever is below.
      if (i - lastHold < 9) {
        continue
      }
      const legs = [-0.42, 0.42].map((e): { top: Vector3; foot: Vector3; h: number } | null => {
        const top = p[i]!.clone()
          .addScaledVector(b[i]!, e * u)
          .addScaledVector(n[i]!, -THICK * u)
        const hit = cast(q.copy(top).addScaledVector(down, 0.02 * u), down, 24 * u)
        if (!hit || Math.abs(must(hit.face, 'face').normal.dot(n[i]!)) < 0.8) {
          return null
        }
        return onRoad(hit.point, i) ? null : { top, foot: hit.point.clone(), h: hit.distance / u }
      })
      const [A, B] = legs
      if (A && B && Math.abs(A.h - B.h) < 0.6) {
        const Y = new Vector3().crossVectors(b[i]!, n[i]!)
        if (A.h > 0.12) {
          for (const l of [A, B]) {
            beam(l.top, l.foot, 0.13 * u, dir[i]!)
            if (l.h > 0.5) {
              box(l.foot.clone().addScaledVector(n[i]!, 0.04 * u), b[i]!, n[i]!, Y, 0.34 * u, 0.08 * u, 0.34 * u)
            }
          }
          box(
            p[i]!.clone().addScaledVector(n[i]!, (-THICK - 0.06) * u),
            b[i]!,
            n[i]!,
            Y,
            WIDE * 1.95 * u,
            0.12 * u,
            0.17 * u,
          )
          // Cross bracing in bays.
          const bays = Math.max(1, Math.round(A.h / 1.3))
          if (A.h > 0.8) {
            for (let k = 0; k < bays; k++) {
              const [a0, a1] = [k / bays, (k + 1) / bays]
              beam(A.top.clone().lerp(A.foot, a0), B.top.clone().lerp(B.foot, a1), 0.06 * u, dir[i]!)
              beam(B.top.clone().lerp(B.foot, a0), A.top.clone().lerp(A.foot, a1), 0.06 * u, dir[i]!)
            }
          }
        }
        held.push(i)
        lastHold = i
      } else if (best) {
        arm()
      } else if (hang) {
        const { e, far } = hang
        const P = (x: number, y: number) =>
          p[i]!.clone()
            .addScaledVector(b[i]!, e * x * u)
            .addScaledVector(n[i]!, y * u)
        const Z = new Vector3().crossVectors(b[i]!, n[i]!)
        const [inn, out] = [far + 0.05, -WIDE * 0.85]
        box(P((inn + out) / 2, -THICK - 0.03), b[i]!, n[i]!, Z, (inn - out) * u, 0.14 * u, 0.17 * u)
        box(P(far, 0.22), b[i]!, n[i]!, Z, 0.08 * u, 0.85 * u, 0.36 * u)
        beam(P(far, 0.5), P(WIDE, 0.02), 0.09 * u, n[i]!)
        held.push(i)
        lastHold = i
      }
    }
    held.sort((a, c) => a - c)
    // Girders over what is left.
    const ends = [...held]
    if (ends.length === 0) {
      floats += to - from
    } else {
      if (ends[0]! > from + 8) {
        floats += ends[0]! - from
      }
      if (ends[ends.length - 1]! < to - 8) {
        floats += to - ends[ends.length - 1]!
      }
    }
    for (let k = 0; k + 1 < ends.length; k++) {
      const [a, e] = [ends[k]!, ends[k + 1]!]
      const span = (e - a) * 0.25
      if (span < 3.2) {
        continue
      }
      if (span > REACH + 4) {
        floats += e - a
      }
      // Not through anybody walking below.
      const deep = Math.min(0.75, 0.12 + span * 0.06)
      for (const x of [-WIDE + 0.03, WIDE - 0.03]) {
        for (let i = a; i < e; i++) {
          const D = (m: number) => {
            const f = (m - a) / (e - a)
            return THICK + deep * 4 * f * (1 - f)
          }
          const P = (m: number, y: number, z: number) =>
            p[m]!.clone()
              .addScaledVector(b[m]!, (x + z) * u)
              .addScaledVector(n[m]!, -y * u)
          for (const z of [-0.05, 0.05]) {
            quad(P(i, THICK * 0.5, z), P(i + 1, THICK * 0.5, z), P(i + 1, D(i + 1), z), P(i, D(i), z))
          }
          quad(P(i, D(i), -0.05), P(i + 1, D(i + 1), -0.05), P(i + 1, D(i + 1), 0.05), P(i, D(i), 0.05))
          if ((i - a) % 5 === 0 && x > 0 && i > a) {
            beam(P(i, D(i) - 0.03, -2 * WIDE), P(i, D(i) - 0.03, 0), 0.07 * u, n[i]!)
          }
        }
      }
    }
  }
  // A round floor under the landing site and under the base, where the metal ends too early for them.
  footing(part, { p, n, t: dir, b, u }).forEach((good, which) => {
    if (good > 0.95) {
      return
    }
    const i = which !== 0 ? count - 1 : 0
    const wide = which !== 0 ? 1.3 : 1.2
    const out = (a: number, r: number, y: number) =>
      p[i]!.clone()
        .addScaledVector(dir[i]!, Math.cos(a) * r * u)
        .addScaledVector(b[i]!, Math.sin(a) * r * u)
        .addScaledVector(n[i]!, y * u)
    const STEPS = 28
    for (let k = 0; k < STEPS; k++) {
      const [a = 0, e = 0] = [k, k + 1].map((x) => (x / STEPS) * Math.PI * 2)
      const [high, low] = [0.03, -THICK]
      const [A, B, C, D] = [out(a, wide, high), out(e, wide, high), out(a, wide, low), out(e, wide, low)]
      for (const v of [out(0, 0, high), A, B, out(0, 0, low), D, C, A, C, D, A, D, B]) {
        slab.push(v.x, v.y, v.z)
        slabAt.push(i)
      }
    }
    down.copy(n[i]!).negate()
    let legs = 0
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) / 8) * Math.PI * 2
      const top = out(a, wide * 0.86, -THICK)
      const under = cast(q.copy(top).addScaledVector(n[i]!, 0.6 * u), down, 24 * u)
      const deep = under ? under.distance / u - 0.6 : 99
      if (deep < 0.3) {
        legs++
        continue
      }
      // Back to the metal it reaches out from, or down to what is below.
      let wall: { point: Vector3; distance: number } | null = null
      for (const drop of [1.15, 0.7, 1.7, 0.3]) {
        if (!wall) {
          for (const way of [
            out(a, 1, 0).sub(p[i]!).negate(),
            b[i]!.clone(),
            b[i]!.clone().negate(),
            dir[i]!.clone(),
            dir[i]!.clone().negate(),
          ]) {
            const hit = cast(q.copy(top).addScaledVector(down, drop * u), way.normalize(), 2.6 * wide * 0.86 * u)
            if (hit && hit.distance > 0.1 * u && (!wall || hit.distance < wall.distance - 0.2 * u)) {
              wall = { point: hit.point.clone().addScaledVector(way, 0.04 * u), distance: hit.distance }
            }
          }
        }
      }
      if (wall) {
        beam(top, wall.point, 0.12 * u, n[i]!)
      } else if (
        under &&
        deep < 24 &&
        Math.abs(must(under.face, 'face').normal.dot(n[i]!)) > 0.7 &&
        !onRoad(under.point, i)
      ) {
        beam(top, under.point.clone(), 0.13 * u, dir[i]!)
        box(
          under.point.clone().addScaledVector(n[i]!, 0.04 * u),
          b[i]!,
          n[i]!,
          new Vector3().crossVectors(b[i]!, n[i]!),
          0.34 * u,
          0.08 * u,
          0.34 * u,
        )
      } else {
        continue
      }
      legs++
    }
    if (legs < 2) {
      floats += 8
    }
  })
  // Metal where somebody walks?
  let clips = 0
  for (let i = 0; i < count; i += 2) {
    if (kind[i] !== 3) {
      for (const e of [-0.45, 0, 0.45]) {
        if (
          cast(
            q
              .copy(p[i]!)
              .addScaledVector(b[i]!, e * u)
              .addScaledVector(n[i]!, 0.12 * u),
            n[i]!,
            1.2 * u,
          )
        ) {
          clips++
          break
        }
      }
    }
  }
  // A frame round each mouth, and the dark behind it.
  const dark: Array<number> = []
  for (const { at, i, e } of mouths) {
    const P = (x: number, y: number, z: number) =>
      at
        .clone()
        .addScaledVector(b[i]!, x * u)
        .addScaledVector(n[i]!, y * u)
        .addScaledVector(dir[i]!, -e * z * u)
    const Z = new Vector3().crossVectors(b[i]!, n[i]!)
    for (const x of [-0.84, 0.84]) {
      box(P(x, 0.62, 0.12), b[i]!, n[i]!, Z, 0.22 * u, 1.72 * u, 0.3 * u)
    }
    box(P(0, 1.56, 0.12), b[i]!, n[i]!, Z, 2.06 * u, 0.26 * u, 0.36 * u)
    box(P(0, -0.21, 0.12), b[i]!, n[i]!, Z, 1.9 * u, 0.16 * u, 0.3 * u)
    for (const v of [
      P(-0.75, -0.12, 0.02),
      P(0.75, -0.12, 0.02),
      P(0.75, 1.45, 0.02),
      P(-0.75, -0.12, 0.02),
      P(0.75, 1.45, 0.02),
      P(-0.75, 1.45, 0.02),
    ]) {
      dark.push(v.x, v.y, v.z)
    }
  }
  const geometry = (a: Array<number>) => {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(a, 3))
    g.computeVertexNormals()
    return g
  }
  return {
    u,
    p,
    n: lean,
    t: dir,
    b,
    kind,
    frame: geometry(tri),
    decks: geometry(slab),
    deckAt: Float32Array.from(slabAt),
    holes: geometry(dark),
    floats,
    clips,
  }
}
