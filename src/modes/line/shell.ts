import { must } from '../../core/must'
import { DoubleSide, Ray, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { BALL, blocked, type Body, firstHit, HALF, STEP } from './base'
import { INSIDE, type Plan, treeOf } from './lay'
import { type Dump, FAR, pack, type Place, type Site, surveyor } from './route'
import { SPACE } from './sim'

/* The ground round a road: everywhere a ball can rest on the part, the van's place, and where weapons do well. */

/** How far from the middle of the road it looks, in u. */
const ASIDE = 4.8

class Shell {
  readonly c: Array<Vector3> = []
  readonly n: Array<Vector3> = []
  private readonly at: Int32Array
  private readonly o: Vector3
  private readonly h: number
  private readonly dim: [number, number, number]

  readonly part: Body
  readonly u: number
  constructor(part: Body, u: number, road: Array<Vector3>) {
    this.part = part
    this.u = u
    const r = BALL * u
    const h = (this.h = 0.55 * u)
    const pad = r + 2.5 * h
    const o = (this.o = part.min.clone().subScalar(pad))
    const [sx, sy, sz] = part.size.toArray()
    const cells = (s: number) => Math.ceil((s + pad * 2) / h)
    this.dim = [cells(sx), cells(sy), cells(sz)]
    const [nx, ny, nz] = this.dim
    const total = nx * ny * nz
    const q = new Vector3()
    const hit = { point: new Vector3(), distance: 0, faceIndex: 0 }
    const reach = r + h * 1.2
    // Blocks of cells near the road: 0 is not near it, 1 is not looked at yet, 2 has metal in reach, 3 has none.
    const B = 4
    const [bx = 0, by = 0, bz = 0] = [nx, ny, nz].map((x) => Math.ceil(x / B))
    const block = new Uint8Array(bx * by * bz)
    const wide = (ASIDE * u) / (h * B)
    for (let k = 0; k < road.length; k += 2) {
      const [x, y, z] = road[k]!.clone()
        .sub(o)
        .divideScalar(h * B)
        .toArray()
      for (let c = Math.max(0, Math.floor(z - wide)); c <= Math.min(bz - 1, z + wide); c++) {
        for (let b = Math.max(0, Math.floor(y - wide)); b <= Math.min(by - 1, y + wide); b++) {
          for (let a = Math.max(0, Math.floor(x - wide)); a <= Math.min(bx - 1, x + wide); a++) {
            if ((a + 0.5 - x) ** 2 + (b + 0.5 - y) ** 2 + (c + 0.5 - z) ** 2 < (wide + 0.6) ** 2) {
              block[a + bx * (b + by * c)] = 1
            }
          }
        }
      }
    }
    // Starting on the road, through everything with room for the ball: whatever is not reached is metal or too tight.
    const d = new Float32Array(total).fill(-1)
    const foot = new Float32Array(total * 3)
    const least = r * 0.74
    const stack: Array<number> = []
    const go = (x: number, y: number, z: number, start = false) => {
      const i = x + nx * (y + ny * z)
      if (d[i]! >= 0) {
        return
      }
      const [X, Y, Z] = [Math.floor(x / B), Math.floor(y / B), Math.floor(z / B)]
      const j = X + bx * (Y + by * Z)
      if ((block[j] ?? 0) === 0) {
        return
      }
      if (block[j] === 1) {
        const half = (B / 2) * h * 1.7321
        q.set(o.x + (X + 0.5) * B * h, o.y + (Y + 0.5) * B * h, o.z + (Z + 0.5) * B * h)
        block[j] = part.bvh.closestPointToPoint(q, hit, 0, reach + half) ? 2 : 3
      }
      d[i] = 1e9
      if (
        block[j] === 2 &&
        part.bvh.closestPointToPoint(
          q.set(o.x + (x + 0.5) * h, o.y + (y + 0.5) * h, o.z + (z + 0.5) * h),
          hit,
          0,
          reach,
        )
      ) {
        d[i] = hit.distance
        hit.point.toArray(foot, i * 3)
      }
      if (start || d[i] >= least) {
        stack.push(i)
      }
    }
    for (const p of road) {
      go(Math.floor((p.x - o.x) / h), Math.floor((p.y - o.y) / h), Math.floor((p.z - o.z) / h), true)
    }
    while (stack.length !== 0) {
      const i = must(stack.pop())
      const [x, y, z] = [i % nx, Math.floor(i / nx) % ny, Math.floor(i / (nx * ny))]
      if (x > 0) {
        go(x - 1, y, z)
      }
      if (x < nx - 1) {
        go(x + 1, y, z)
      }
      if (y > 0) {
        go(x, y - 1, z)
      }
      if (y < ny - 1) {
        go(x, y + 1, z)
      }
      if (z > 0) {
        go(x, y, z - 1)
      }
      if (z < nz - 1) {
        go(x, y, z + 1)
      }
    }
    this.at = new Int32Array(total).fill(-1)
    for (let i = 0; i < total; i++) {
      if (d[i]! < r - h * 0.55 || d[i]! > r + h * 0.62) {
        continue
      }
      const c = new Vector3(
        o.x + ((i % nx) + 0.5) * h,
        o.y + ((Math.floor(i / nx) % ny) + 0.5) * h,
        o.z + (Math.floor(i / (nx * ny)) + 0.5) * h,
      )
      const n = c
        .clone()
        .sub(q.fromArray(foot, i * 3))
        .normalize()
      c.copy(q).addScaledVector(n, r)
      // In a corner the first try is too close to the other wall.
      let good = false
      for (let k = 0; k < 3; k++) {
        part.bvh.closestPointToPoint(c, hit)
        n.copy(c).sub(hit.point).normalize()
        if (Math.abs(hit.distance - r) < r * 0.04) {
          good = true
          break
        }
        c.copy(hit.point).addScaledVector(n, r)
      }
      if (!good) {
        continue
      }
      this.at[i] = this.c.length
      this.c.push(c)
      this.n.push(n)
    }
  }

  near(p: Vector3, reach: number, each: (i: number) => void) {
    const {
      at,
      u,
      o,
      h,
      dim: [nx, ny, nz],
    } = this
    const R = reach * u
    const k = Math.ceil(R / h)
    const [x, y, z] = [Math.floor((p.x - o.x) / h), Math.floor((p.y - o.y) / h), Math.floor((p.z - o.z) / h)]
    for (let c = Math.max(0, z - k); c <= Math.min(nz - 1, z + k); c++) {
      for (let b = Math.max(0, y - k); b <= Math.min(ny - 1, y + k); b++) {
        for (let a = Math.max(0, x - k); a <= Math.min(nx - 1, x + k); a++) {
          const i = at[a + nx * (b + ny * c)]!
          if (i >= 0 && this.c[i]!.distanceToSquared(p) < R * R) {
            each(i)
          }
        }
      }
    }
  }
}

/** Everything a map needs besides its road; and `field`, all places for the bots of tune.ts. */
export const finish = (part: Body, plan: Plan): { dump: Dump; field: () => Array<Site> } => {
  const { u, c, n, p, b, up, bed, works } = plan
  const s = new Shell(
    part,
    u,
    c.filter((_, i) => bed[i] !== INSIDE),
  )
  const built = treeOf(works)
  /** Nothing built near a place, for something this big. */
  const nearest = { point: new Vector3(), distance: 0, faceIndex: 0 }
  const clear = (i: number, r: number) =>
    !built?.closestPointToPoint(s.c[i]!.clone().addScaledVector(s.n[i]!, (r - BALL) * u), nearest, 0, r * 0.94 * u)
  const count = c.length
  const flatAt = (i: number, reach: number) => {
    let worst = 0
    let many = 0
    s.near(s.c[i]!, reach, (j) => {
      many++
      worst = Math.max(worst, 1 - s.n[i]!.dot(s.n[j]!), Math.abs(s.c[j]!.clone().sub(s.c[i]!).dot(s.n[i]!)) / u)
    })
    return many > 4 ? worst : 1
  }
  // What each place near the road is worth: how much of it comes by.
  const beside: Array<{ i: number; score: number; d: number; k: number }> = []
  const near = plan.c.filter((_, k) => k % 2 === 0)
  s.c.forEach((q, i) => {
    let d = 1e9
    let sum = 0
    let at = 0
    for (let k = 0; k < near.length; k++) {
      const e = near[k]!.distanceTo(q) / u
      if (e > 5 || bed[k * 2] === INSIDE || n[k * 2]!.dot(s.n[i]!) < -0.5) {
        continue
      }
      if (e < d) {
        ;[d, at] = [e, k * 2]
      }
      if (e < 3.6) {
        sum++
      }
    }
    if (d < 4.5) {
      beside.push({ i, score: sum, d, k: at })
    }
  })
  beside.sort((x, y) => y.score - x.score)
  const top = beside[0]?.score ?? 1
  const worth = new Float32Array(s.c.length)
  for (const q of beside) {
    if (q.d >= HALF + 0.3) {
      worth[q.i] = q.score / top
    }
  }

  // The van: a flat place in view, off the road and off the best places, near the middle.
  let van: Place | null = null
  let best = -1e9
  const eye = part.center.clone().addScaledVector(plan.views[0].dir, part.size.length() * 1.6)
  for (const lim of [0.12, 0.3, 1.1]) {
    for (const { i, d, k } of beside) {
      if (d < 1.55 || flatAt(i, 1.1) > lim || !clear(i, 0.95)) {
        continue
      }
      let clash = 0
      s.near(s.c[i]!, 1.7, (j) => (clash += worth[j]! ** 3))
      const face = eye.clone().sub(s.c[i]!).normalize().dot(s.n[i]!)
      const seen = face > 0.15 && !blocked(part.bvh, s.c[i]!, eye)
      const score =
        (seen ? 8 : 0) +
        face * 3 +
        s.n[i]!.dot(up) * 3 -
        clash * 0.35 -
        Math.abs(d - 2.2) * 1.5 -
        (k < 24 || k > count - 24 ? 3 : 0)
      if (score <= best) {
        continue
      }
      best = score
      // It faces the road.
      const f = c[k]!.clone().sub(s.c[i]!)
      f.addScaledVector(s.n[i]!, -f.dot(s.n[i]!)).normalize()
      van = { p: s.c[i]!.clone().addScaledVector(s.n[i]!, -BALL * u), n: s.n[i]!.clone(), f }
    }
    if (van) {
      break
    }
  }
  const ray = new Ray()
  const up1 = (from: Vector3, dir: Vector3) => {
    ray.origin.copy(from)
    ray.direction.copy(dir)
    const far = [part.bvh, built].map((t) => firstHit(t, ray, DoubleSide, 0, 4 * u)?.distance ?? 4 * u)
    return Math.min(...far) / u + 0.3
  }
  const mid = Math.floor(count / 2)
  van ??= { p: p[mid]!.clone(), n: n[mid]!.clone(), f: b[mid]!.clone() }
  // Room for something as wide as the road, over a bit of it.
  const over = p.map((q, i) =>
    bed[i] === INSIDE
      ? 1.45
      : Math.min(
          ...[-0.6, 0, 0.6].map((e) =>
            up1(
              q
                .clone()
                .addScaledVector(b[i]!, e * u)
                .addScaledVector(n[i]!, 0.3 * u),
              n[i]!,
            ),
          ),
        ),
  )
  const head = Float32Array.from(over, (_, i) => Math.min(...over.slice(Math.max(0, i - 5), i + 6)))
  const { fit, survey } = surveyor(part, u, { c, n, van, built })
  /** Along the road in turn, best first, `gap` apart. */
  const collect = (gap: number, want: number, gates: Array<number>, reach: number) => {
    const out: Array<Site> = []
    const share = new Float32Array(Math.ceil((count * STEP) / 11) + 1)
    const tried = new Set<number>()
    for (const gate of gates) {
      for (const q of beside) {
        if (out.length >= want) {
          return out
        }
        if (q.d < HALF + 0.3 || tried.has(q.i)) {
          continue
        }
        const foot = s.c[q.i]!.clone().addScaledVector(s.n[q.i]!, -BALL * u)
        if (out.some((o) => o.p.distanceToSquared(foot) < (gap * u) ** 2)) {
          continue
        }
        const bin = Math.floor((q.k * STEP) / 11)
        if (share[bin]! >= gate) {
          continue
        }
        tried.add(q.i)
        const at = fit(foot, s.n[q.i]!, [], false)
        if (at.why) {
          continue
        }
        share[bin]!++
        out.push(survey(at, reach))
      }
    }
    return out
  }
  const spots = collect(SPACE, 60, [6, 10, 99], FAR)
  return {
    dump: {
      level: plan.level,
      name: plan.name,
      u,
      up: up.toArray(),
      p: pack(p),
      n: pack(n),
      bed,
      head,
      works,
      tree: built && MeshBVH.serialize(built, { cloneBuffers: false }),
      van: pack([van.p, van.n, van.f]),
      views: plan.views.map((v) => ({ dir: v.dir.toArray(), seen: v.seen })),
      spots: spots.map((x) => ({ at: pack([x.p, x.n, x.f]), high: x.high, dist: x.dist, air: x.air })),
      notes: { ...plan.notes, nodes: s.c.length, spots: spots.length, high: spots.filter((x) => x.high > 0.4).length },
    },
    field: () => collect(0.8, 5000, [1e9], FAR),
  }
}
