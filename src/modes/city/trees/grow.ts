import { must } from '../../../core/must'
import type { Rng } from '../streets/grid'
import {
  type Sprout,
  about,
  add,
  aside,
  type Cell,
  cross,
  dot,
  len,
  mix,
  mul,
  smooth,
  sub,
  TAU,
  unit,
  type V,
} from './sprout'

/*
 * How trees grow. Broad ones reach for places in their crown that no twig has come to yet, so that branches fill it the way they do outside and never twice the same;
 * conifers put a ring of boughs on the stem every year; palms a head of fronds. A tree is one high and stands on 0.
 */

/** A bough's worth of air that wants filling: middle, half width, half height. */
export interface Clump {
  at: V
  r: number
  h: number
}

export interface Broad {
  bark: number
  /** Leaves on their twigs: which pictures, and how often each. */
  leaf: Array<[Cell, number]>
  /** How thick the stem is at the foot, and how much wider the roots make it. */
  r: number
  flare?: number | undefined
  /** Where it starts to branch, and how far up the stem stays one. */
  fork: number
  lead?: number | undefined
  lean?: number | undefined
  bend?: number | undefined
  clumps: (rng: Rng) => Array<Clump>
  /** How far apart joints are, and how many places there are to reach for. */
  step?: number | undefined
  aims?: number | undefined
  /** Twigs turn up (or down) as they grow. */
  up?: number | undefined
  gnarl?: number | undefined
  /** Long half and half width of one spray of leaves, and how many of them. */
  size?: [number, number] | undefined
  cards?: number | undefined
  droop?: number | undefined
  /** How far down the branches leaves still grow, in joints from the tip. */
  deep?: number | undefined
  hue?: ((at: V, rng: Rng) => number) | undefined
  /** Fins at the foot. */
  fins?: number | undefined
  dense?: number | undefined
  tile?: number | undefined
  round?: number | undefined
  /** Several stems out of one root. */
  stems?: number | undefined
  /** Fine twigs without leaves, for winter. */
  bare?: [Cell, number] | undefined
  thin?: number | undefined
  /** How light its thin branches are, where they are not the color of the stem. */
  twigs?: number | undefined
  after?: ((s: Sprout, nodes: Array<Joint>, rng: Rng) => void) | undefined
}
export interface Joint {
  p: V
  up: number
  kids: Array<number>
  r: number
  d: V
  far: number
  of: V
}

/** Clumps spread over a crown: `n` round the middle, some more on top. */
export const dome = (
  rng: Rng,
  n: number,
  z: number,
  wide: number,
  high: number,
  r: number,
  o: { low?: number | undefined; flat?: number | undefined; top?: number | undefined } = {},
): Array<Clump> => {
  const out: Array<Clump> = []
  const from = rng.range(0, TAU)
  for (let i = 0; i < n; i++) {
    // Even over the upper part of a ball, a little irregular.
    const t = (i + 0.5) / n
    const up = 1 - (1 + (o.low ?? 0.35)) * t
    const a = from + i * 2.39996 + rng.range(-0.25, 0.25)
    const q = Math.sqrt(Math.max(0, 1 - up * up))
    const k = rng.range(0.82, 1.12)
    out.push({
      at: [Math.cos(a) * q * (wide - r) * k, Math.sin(a) * q * (wide - r) * k, z + up * (high - r * 0.7) * k],
      r: r * rng.range(0.8, 1.2),
      h: r * (o.flat ?? 0.72) * rng.range(0.85, 1.15),
    })
  }
  return out
}

const inside = (c: Clump, rng: Rng): V => {
  const d = about(rng.range(0, TAU), Math.asin(rng.range(-0.6, 1)))
  const q = rng.next() ** 0.42
  return [c.at[0] + d[0] * c.r * q, c.at[1] + d[1] * c.r * q, c.at[2] + d[2] * c.h * q]
}
const pick = (list: Array<[Cell, number]>, rng: Rng): Cell => {
  let v = rng.next() * list.reduce((n, l) => n + l[1], 0)
  for (const [c, w] of list) {
    if ((v -= w) < 0) {
      return c
    }
  }
  return list[0]![0]
}

export const broad = (s: Sprout, o: Broad) => {
  const { rng } = s
  const D = o.step ?? 0.052
  const joints: Array<Joint> = []
  const put = (p: V, up: number, d: V, of: V) => {
    joints.push({ p, up, kids: [], r: 0, d, far: 0, of })
    if (up >= 0) {
      joints[up]!.kids.push(joints.length - 1)
    }
    return joints.length - 1
  }
  const clumps = o.clumps(rng)
  const top = Math.max(...clumps.map((c) => c.at[2] + c.h))
  const mid: V = [0, 0, clumps.reduce((n, c) => n + c.at[2], 0) / clumps.length]
  const lean = about(rng.range(0, TAU))
  const stems = o.stems ?? 1
  for (let q = 0; q < stems; q++) {
    // The stem first: nobody grows straight.
    const way = stems > 1 ? about((q / stems) * TAU + rng.range(-0.3, 0.3)) : lean
    let p: V = stems > 1 ? add([0, 0, 0], way, o.r * 1.2) : [0, 0, 0]
    let at = put(add(p, [0, 0, -0.07]), -1, [0, 0, 1], mid)
    at = put(p, at, [0, 0, 1], mid)
    const lead = o.lead ?? 0
    const tall = lead !== 0 ? o.fork + (top - o.fork) * lead : o.fork
    const n = Math.max(2, Math.round(tall / D))
    const wob = [rng.range(0, 6), rng.range(0, 6)]
    for (let i = 1; i <= n; i++) {
      const t = i / n
      const b = (o.bend ?? 0.03) * Math.min(1, t * 2)
      const spread = stems > 1 ? 0.24 * t * tall : (o.lean ?? 0.03) * t * t
      p = [way[0] * spread + Math.sin(t * 5 + wob[0]!) * b, way[1] * spread + Math.sin(t * 4.3 + wob[1]!) * b, t * tall]
      at = put(p, at, unit(sub(p, joints[at]!.p)), mid)
    }
  }
  // Now for the air.
  const aims: Array<{ p: V; at: number; d: number; of: V }> = []
  const all = clumps.reduce((n, c) => n + c.r * c.r * c.h, 0)
  for (const c of clumps) {
    for (let i = 0; i < Math.max(4, ((o.aims ?? 420) * c.r * c.r * c.h) / all); i++) {
      aims.push({ p: inside(c, rng), at: -1, d: Infinity, of: c.at })
    }
  }
  const low = joints.findIndex((j) => j.p[2] >= o.fork * 0.97)
  let seen = Math.max(2, low)
  const [near, reach] = [D * 1.25, D * 14]
  for (let turnNo = 0; turnNo < 60 && aims.length !== 0; turnNo++) {
    for (const a of aims) {
      for (let i = seen; i < joints.length; i++) {
        const d = len(sub(a.p, joints[i]!.p))
        if (d < a.d) {
          a.d = d
          a.at = i
        }
      }
    }
    seen = joints.length
    const pull = new Map<number, { d: V; of: V; n: number }>()
    for (let i = aims.length - 1; i >= 0; i--) {
      const a = aims[i]!
      if (a.d < near) {
        aims.splice(i, 1)
        continue
      }
      if (a.d > reach && turnNo > 6) {
        continue
      }
      const w = pull.get(a.at)
      const d = unit(sub(a.p, joints[a.at]!.p))
      if (w) {
        w.d = add(w.d, d)
        w.n++
      } else {
        pull.set(a.at, { d, of: a.of, n: 1 })
      }
    }
    if (pull.size === 0) {
      break
    }
    let grew = false
    for (const [i, w] of pull) {
      const j = joints[i]!
      let d = unit(w.d)
      d = unit(
        add(
          add(add(d, j.d, 0.35), [0, 0, 1], o.up ?? 0.05),
          [rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)],
          o.gnarl ?? 0.12,
        ),
      )
      if (j.kids.length > 2 || j.kids.some((k) => dot(joints[k]!.d, d) > 0.96)) {
        d = unit(add(d, aside(d), 0.6))
        if (j.kids.length > 3) {
          continue
        }
      }
      put(add(j.p, d, D), i, d, w.of)
      grew = true
    }
    if (!grew) {
      break
    }
  }
  // As thick as all it carries.
  const e = 2.2
  for (let i = joints.length - 1; i >= 0; i--) {
    const j = joints[i]!
    j.r = j.kids.length !== 0 ? j.kids.reduce((n, k) => n + joints[k]!.r ** e, 0) ** (1 / e) : 1
    j.far = j.kids.length !== 0 ? 1 + Math.max(...j.kids.map((k) => joints[k]!.far)) : 0
  }
  const big = joints[1]!.r
  const tip = o.thin ?? 0.0022
  // Below the first fork the pipe is one thick; the root of it is what was asked for.
  for (const j of joints) {
    j.r = tip + (o.r - tip) * Math.max(0, (j.r - 1) / Math.max(1e-6, big - 1)) ** 0.92
  }
  const flexAt = (j: Joint) => Math.min(1, smooth(o.r, 0, j.r) ** 2 * 0.75)
  // From the root along the thickest, and every other one is a branch of its own.
  const starts: Array<[number, number]> = joints.flatMap((j, i): Array<[number, number]> => (j.up < 0 ? [[i, -1]] : []))
  while (starts.length !== 0) {
    const [from, base] = must(starts.pop())
    const path: Array<V> = []
    const rad: Array<number> = []
    const flex: Array<number> = []
    if (base >= 0) {
      path.push(joints[base]!.p)
      rad.push(Math.min(joints[base]!.r * 0.85, joints[from]!.r * 1.35))
      flex.push(flexAt(joints[base]!))
    }
    for (let i = from; i >= 0;) {
      const j = joints[i]!
      path.push(j.p)
      rad.push(j.r)
      flex.push(flexAt(j))
      const kids = [...j.kids].sort((a, b) =>
        joints[b]!.r - joints[a]!.r !== 0 ? joints[b]!.r - joints[a]!.r : joints[b]!.far - joints[a]!.far,
      )
      for (const k of kids.slice(1)) {
        starts.push([k, i])
      }
      i = kids.length !== 0 ? kids[0]! : -1
    }
    if (path.length < 2) {
      continue
    }
    // Soften the corners, but leave both ends where they are.
    for (let k = 0; k < 2; k++) {
      for (let i = 1; i < path.length - 1; i++) {
        path[i] = mix(path[i]!, mix(path[i - 1]!, path[i + 1]!, 0.5), 0.5)
      }
    }
    // A stem that hands over to a thin twig still runs out to a point.
    for (let i = 1; i < rad.length; i++) {
      rad[i] = Math.max(rad[i]!, rad[i - 1]! * 0.76)
    }
    const thick = Math.max(...rad)
    // Thin ones have fewer joints and fewer sides.
    const skip = thick < 0.006 ? 2 : 1
    const keep = path.map((_, i) => i).filter((i) => i % skip === 0 || i === path.length - 1)
    const [ps, rs, fs] = [keep.map((i) => path[i]!), keep.map((i) => rad[i]!), keep.map((i) => flex[i]!)]
    const at = (l: Array<number>, t: number) => {
      const x = t * (l.length - 1)
      const i = Math.min(l.length - 2, Math.floor(x))
      return l[i]! + (l[i + 1]! - l[i]!) * (x - i)
    }
    const root = base < 0
    const fins = o.fins ?? 0
    const sides =
      thick > o.r * 0.55
        ? fins !== 0
          ? fins * 4
          : 11
        : thick > o.r * 0.3
          ? 7
          : thick > 0.009
            ? 5
            : thick > 0.005
              ? 4
              : 3
    const wobble = rng.range(0, 6)
    s.tube(ps, (t) => (t >= 1 ? Math.min(at(rs, 1), tip) : at(rs, t)), sides, o.bark, {
      flex: [fs[0]!, fs[fs.length - 1]!],
      tile: o.tile ?? 0.16,
      ao: thick < o.r * 0.42 ? o.twigs : undefined,
      ...(root && {
        flare: (a: number, t: number) => {
          const z = Math.max(
            0,
            at(
              ps.map((q) => q[2]),
              t,
            ),
          )
          const g = Math.exp(-z / ((o.fins ?? 0) !== 0 ? 0.085 : 0.035))
          return (
            1 +
            (o.flare ?? 0.55) *
              g *
              (((o.fins ?? 0) !== 0 ? 0.2 : 0.72) +
                ((o.fins ?? 0) !== 0 ? 1.1 : 0.5) *
                  Math.max(0, Math.cos(a * (o.fins ?? 5) + wobble)) ** ((o.fins ?? 0) !== 0 ? 3 : 1.4)) +
            0.3 * Math.max(0, 1 - z / (o.fork * 1.6)) ** 1.5 +
            0.06 * Math.sin(a * 3 + wobble + z * 9)
          )
        },
      }),
    })
  }
  if (o.leaf.length !== 0 || o.bare) {
    // Leaves stand on the last few joints of every twig.
    const deep = o.deep ?? 3
    const twigs = joints.filter((j) => j.far < deep && j.p[2] > o.fork * 0.7 && j.up >= 0)
    const [l, w] = o.size ?? [0.13, 0.062]
    const n = o.cards ?? 1100
    const spin = rng.range(0, 6)
    const cells = o.leaf.length !== 0 ? o.leaf : [must(o.bare, 'bare')]
    const each = n / twigs.reduce((q, j) => q + 1 / (1 + j.far * 0.45), 0)
    let owed = 0
    for (const [q, j] of twigs.entries()) {
      owed += each / (1 + j.far * 0.45)
      for (let i = 0; owed >= 1; owed--, i++) {
        const out = unit(add(sub(j.p, j.of), [0, 0, 0.02]))
        const roll = spin + q * 1.7 + i * 2.4
        // Off to one side of the twig, more or less forward, and the outer ones look out of the crown.
        const x = aside(j.d)
        const y = cross(j.d, x)
        const side = add(mul(x, Math.cos(roll)), y, Math.sin(roll))
        const go = unit(
          add(add(add(mul(j.d, 0.75), side, i !== 0 ? 0.85 : 0.25), out, 0.35), [0, 0, 1], -(o.droop ?? 0.12)),
        )
        const face = unit(
          add(add([rng.range(-1, 1), rng.range(-1, 1), rng.range(-0.4, 1.1)], out, 0.75), [0, 0, 1], 0.35),
        )
        const k = rng.range(0.8, 1.16)
        const across = unit(cross(go, face))
        const p = add(j.p, j.d, rng.range(-D, D * 0.3))
        s.card(p, mul(go, l * k), mul(across, w * k), pick(cells, rng), {
          of: j.of,
          flex: 0.55 + 0.45 * rng.next(),
          hue: o.hue ? o.hue(j.p, rng) : 0,
        })
      }
    }
  }
  o.after?.(s, joints, rng)
}

export interface Fir {
  bark: number
  leaf: Array<[Cell, number]>
  r: number
  /** Where the lowest boughs are, how long they are (as a share of the height), and how that goes on upwards: 1 is a cone. */
  from: number
  wide: number
  shape?: number | undefined
  rings: number
  boughs: number
  /** How boughs lie at the foot and at the top, and how far their ends turn up again. */
  fall: [number, number]
  lift?: number | undefined
  size: [number, number]
  /** How many sprays along a bough. */
  sprays: number
  /** How many hang straight down from a bough, like a curtain. */
  skirt?: number | undefined
  gaps?: number | undefined
  /** Side twigs that hang. */
  hang?: number | undefined
  dead?: number | undefined
  hue?: ((t: number, rng: Rng) => number) | undefined
  lean?: number | undefined
  tile?: number | undefined
  dense?: number | undefined
  /** Broken off or bare above this. */
  top?: number | undefined
  flare?: number | undefined
  fins?: number | undefined
}
export const fir = (s: Sprout, o: Fir) => {
  const { rng } = s
  const lean = about(rng.range(0, TAU))
  const wob = rng.range(0, 6)
  const stem = (z: number): V =>
    add([Math.sin(z * 4 + wob) * 0.006, Math.cos(z * 3.1 + wob) * 0.006, z], lean, (o.lean ?? 0.015) * z * z)
  const top = o.top ?? 1
  const thick = (z: number) => o.r * Math.max(0.05, (1 - z / 1.02) ** 0.85)
  s.tube(
    Array.from({ length: 15 }, (_, i) => stem(i !== 0 ? ((i - 1) / 13) ** 1.25 * top : -0.07)),
    (t) => thick(t * top),
    (o.fins ?? 0) !== 0 ? 14 : 9,
    o.bark,
    {
      flex: [0, 0.1],
      tile: o.tile ?? 0.13,
      flare: (a, t) =>
        1 +
        (o.flare ?? 0.5) *
          Math.exp(-(t * top) / ((o.fins ?? 0) !== 0 ? 0.05 : 0.03)) *
          (0.7 + 0.4 * Math.cos(a * (o.fins ?? 5) + wob)),
    },
  )
  let spin = rng.range(0, 6)
  for (let q = 0; q < o.rings; q++) {
    // Close together at the top, where they are young.
    const t = q / (o.rings - 1)
    const z0 = o.from + (top * 0.985 - o.from) * t ** 0.9
    const u = (z0 - o.from) / (1 - o.from)
    const long = o.wide * ((1 - u) ** (o.shape ?? 0.9) * 0.97 + 0.03) * (0.72 + 0.28 * smooth(0, 0.1, u))
    const n = Math.max(3, Math.round(o.boughs * (1 - 0.35 * u)))
    spin += 0.7 + rng.range(-0.2, 0.2)
    const year = rng.range(0.9, 1.08)
    for (let i = 0; i < n; i++) {
      if (rng.chance(o.gaps ?? 0.06)) {
        continue
      }
      const a = spin + ((i + rng.range(-0.28, 0.28)) / n) * TAU
      const z = z0 + rng.range(-0.5, 0.5) * ((top - o.from) / o.rings)
      const L = long * year * rng.range(0.78, 1.1)
      const tilt = o.fall[0] + (o.fall[1] - o.fall[0]) * u + rng.range(-0.09, 0.09)
      const out = about(a)
      const lift = (o.lift ?? 0.3) * (1 - u * 0.7)
      const at = (k: number): V =>
        add(
          add(stem(z), out, L * k * Math.cos(tilt)),
          [0, 0, 1],
          L * (Math.sin(tilt) * k + lift * (k * k * 0.9 - k * 0.55)),
        )
      const segs = L > 0.12 ? 4 : 2
      s.tube(
        Array.from({ length: segs + 1 }, (_, k) => at((k / segs) * 0.96)),
        (k) => Math.max(0.0016, thick(z) * 0.26 * (L / o.wide) ** 0.4) * (1 - 0.75 * k),
        3,
        o.bark,
        { flex: [0.05, 0.5], ao: 0.45 },
      )
      if (o.dead !== undefined && rng.chance(o.dead)) {
        continue
      }
      const of = at(0.55)
      const m = Math.max(2, Math.round(o.sprays * (0.35 + 0.65 * (L / o.wide)) + rng.range(-0.4, 0.4)))
      const side = unit(cross(out, [0, 0, 1]))
      for (let k = 0; k < m; k++) {
        const f = m === 1 ? 1 : 0.24 + 0.76 * (k / (m - 1))
        const d = unit(sub(at(Math.min(1, f + 0.05)), at(f - 0.05)))
        const size = (0.72 + 0.5 * (1 - f)) * rng.range(0.85, 1.12) * (0.55 + 0.45 * Math.min(1, L / 0.16))
        const e = k === m - 1 ? 0 : k % 2 !== 0 ? 1 : -1
        if (rng.chance(o.skirt ?? 0)) {
          const go = unit(add(add([0, 0, -1], out, 0.35), side, rng.range(-0.4, 0.4)))
          s.card(
            at(f - 0.04),
            mul(go, o.size[0] * size * 0.95),
            mul(unit(cross(go, add(out, side, rng.range(-0.7, 0.7)))), o.size[1] * size),
            pick(o.leaf, rng),
            { of, flex: 0.25 + 0.4 * f, hue: o.hue?.(u, rng) ?? 0 },
          )
        }
        for (const w of e === 0 ? [0] : [e, -e * 0.92]) {
          const go = unit(
            add(
              add(d, side, w * rng.range(0.75, 1.15)),
              [0, 0, 1],
              -(o.hang ?? 0.22) * (w !== 0 ? 1 : 0.35) + rng.range(-0.1, 0.1),
            ),
          )
          // The spray lies flat like a hand on a table, its edges hanging.
          const nor = unit(
            add(add([0, 0, 1], out, 0.15 + (o.hang ?? 0.22) * 0.8), side, w * 0.35 + rng.range(-0.85, 0.85)),
          )
          s.card(
            at(f - 0.06),
            mul(go, o.size[0] * size),
            mul(unit(cross(go, nor)), o.size[1] * size),
            pick(o.leaf, rng),
            { of: add(of, [0, 0, -0.05]), flex: 0.25 + 0.4 * f, hue: o.hue?.(u, rng) ?? 0 },
          )
        }
      }
    }
  }
  // The leader.
  if ((o.top ?? 0) === 0 && o.dead === undefined) {
    for (let i = 0; i < 3; i++) {
      s.card(stem(0.955), [0, 0, 0.06], mul(about(i * 1.05), 0.022), o.leaf[0]![0], { of: stem(0.93), flex: 0.4 })
    }
  }
}

export interface Palm {
  bark?: number | undefined
  /** The leaf, how wide half of it is for one of length, and how long it is. */
  leaf: Cell
  half: number
  long: number
  n: number
  /** Where the stem ends, and how thick it is below and above. */
  top: number
  r: [number, number]
  /** How far the stem leans, and how much of that at the foot. */
  lean?: number | undefined
  bow?: number | undefined
  /** From how steep the youngest stand to how low the oldest hang. */
  rise: [number, number]
  sag?: number | undefined
  fold?: number | undefined
  segs?: number | undefined
  /** Old ones, dry, hanging round the stem. */
  skirt?: number | undefined
  swell?: number | undefined
  stalk?: number | undefined
  hue?: number | undefined
  flat?: boolean | undefined
  at?: V | undefined
}
/** A head of long leaves on a stem, or straight out of the ground. */
export const palm = (s: Sprout, o: Palm) => {
  const { rng } = s
  const way = about(rng.range(0, TAU))
  const lean = (o.lean ?? 0) * rng.range(0.6, 1.3)
  const root = o.at ?? [0, 0, 0]
  const stem = (t: number): V =>
    add(
      [root[0], root[1], root[2] + t * o.top],
      way,
      lean * ((o.bow ?? 0.5) * Math.sin(t * Math.PI * 0.5) + (1 - (o.bow ?? 0.5)) * t * t),
    )
  if (o.top > 0.02 && o.bark !== undefined) {
    s.tube(
      [
        add(root, [0, 0, -0.06]),
        ...Array.from({ length: 10 }, (_, i) => stem(i / 9)),
        add(stem(1), [0, 0, o.r[1] * 0.7]),
      ],
      (t) =>
        (t > 0.99 ? 0.0005 : 1) * (o.r[0] + (o.r[1] - o.r[0]) * t) +
        (o.swell ?? 0) * Math.exp(-(((t - 0.45) / 0.3) ** 2)),
      9,
      o.bark,
      { flex: [0, 0.12], tile: 0.09, flare: (_, t) => 1 + 0.6 * Math.exp(-t * 16) },
    )
  }
  const head = stem(1)
  const spin = rng.range(0, TAU)
  const all = o.n + (o.skirt ?? 0)
  for (let i = 0; i < all; i++) {
    const old = i >= o.n
    const t = old ? 1 : (i + 0.5) / o.n
    const a = spin + i * 2.39996 + rng.range(-0.12, 0.12)
    let e = old ? -1.25 + rng.range(-0.15, 0.2) : o.rise[0] + (o.rise[1] - o.rise[0]) * t ** 0.85 + rng.range(-0.1, 0.1)
    const L = o.long * rng.range(0.86, 1.1) * (old ? 0.7 : 0.72 + 0.28 * Math.min(1, t * 2.4))
    const segs = o.segs ?? 6
    let p = add(head, about(a), o.r[1] * 0.6)
    p = add(p, [0, 0, 1], old ? -rng.range(0.01, 0.07) : 0)
    const path = [p]
    const twist = rng.range(-0.05, 0.05)
    for (let k = 0; k < segs; k++) {
      p = add(p, about(a + twist * k, e), L / segs)
      path.push(p)
      e -= ((o.sag ?? 1.5) / segs) * (0.4 + 1.2 * (k / segs)) * (0.6 + 0.4 * Math.cos(Math.max(-1.4, e)))
      e = Math.max(e, -1.45)
    }
    const up = add([0, 0, 1], about(a), e < -1.2 && old ? 1 : 0.02)
    const stalk = o.stalk ?? 0
    if (stalk !== 0) {
      const foot = path[0]!
      const far = add(foot, unit(sub(path[1]!, path[0]!)), L * stalk)
      s.tube([foot, far], () => 0.004, 3, o.bark ?? 0, { flex: [0.1, 0.4], ao: 0.7 })
      for (let k = 0; k < path.length; k++) {
        path[k] = add(path[k]!, sub(far, foot))
      }
    }
    s.strip(path, () => o.half * L, up, o.leaf, {
      fold: o.fold ?? 0.3,
      flexes: [0.12, 0.9],
      hue: old ? 0.98 : (o.hue ?? 0) * t,
      of: head,
      one: o.flat,
      ao: old ? 0.5 : 0.5 + 0.5 * (1 - t * 0.6),
      foot: 0.6,
      flat: 0.7,
    })
  }
  return head
}

/** Leaves that stand in the ground: grass, reeds, flowers, heather. Each a card with a whole tuft on it. */
export const tuft = (
  s: Sprout,
  o: {
    cells: Array<[Cell, number]>
    n: number
    r: number
    h: [number, number]
    half: number
    lean?: number | undefined
    foot?: number | undefined
    hue?: (() => number) | undefined
    flex?: number | undefined
    up?: number | undefined
  },
) => {
  const { rng } = s
  for (let i = 0; i < o.n; i++) {
    const a = i * 2.39996 + rng.range(-0.3, 0.3)
    const q = Math.sqrt((i + 0.35) / o.n)
    const h = rng.range(...o.h) * (1.06 - 0.3 * q)
    const out = about(a)
    const up = mul(unit(add([0, 0, 1], out, (o.lean ?? 0.35) * q * rng.range(0.6, 1.3))), h)
    const across = about(a + Math.PI / 2 + rng.range(-0.7, 0.7) + (i % 3 === 0 ? 1.2 : 0))
    s.card(add(mul(out, o.r * q), [0, 0, 1], -h * 0.03), up, mul(across, h * o.half), pick(o.cells, rng), {
      flex: o.flex ?? 0.8,
      of: [0, 0, -h * (o.up ?? 0.7)],
      foot: o.foot ?? 0.45,
      ao: 0.62 + 0.38 * q,
      hue: o.hue?.() ?? 0,
      flat: 0.1,
    })
  }
}

/** Leaves all over a set of clumps, without the wood that carries them: bushes, hedges, crowns that other things hold up. */
export const bush = (
  s: Sprout,
  o: {
    leaf: Array<[Cell, number]>
    clumps: Array<Clump>
    n: number
    size: [number, number]
    droop?: number | undefined
    hue?: ((at: V, rng: Rng) => number) | undefined
    bark?: number | undefined
    stems?: number | undefined
    from?: V | undefined
    open?: number | undefined
  },
) => {
  const { rng } = s
  const all = o.clumps.reduce((n, c) => n + c.r * (c.r + c.h), 0)
  for (const c of o.clumps) {
    const n = Math.max(2, Math.round((o.n * c.r * (c.r + c.h)) / all))
    if (o.bark !== undefined) {
      s.tube(
        [o.from ?? [c.at[0] * 0.15, c.at[1] * 0.15, -0.04], mix(o.from ?? [0, 0, 0], c.at, 0.55), c.at],
        (t) => 0.014 * (1 - 0.7 * t),
        4,
        o.bark,
        { flex: [0, 0.4], ao: 0.5 },
      )
    }
    const spin = rng.range(0, 6)
    for (let i = 0; i < n; i++) {
      const up = 1 - (1.62 * (i + 0.5)) / n
      const a = spin + i * 2.39996
      const w = Math.sqrt(Math.max(0, 1 - up * up))
      const d: V = [Math.cos(a) * w, Math.sin(a) * w, up]
      const deep = rng.next() < (o.open ?? 0.3) ? rng.range(0.35, 0.75) : rng.range(0.78, 1.02)
      const p: V = [c.at[0] + d[0] * c.r * deep, c.at[1] + d[1] * c.r * deep, c.at[2] + d[2] * c.h * deep]
      const go = unit(
        add(add(d, [rng.range(-1, 1), rng.range(-1, 1), rng.range(-0.8, 1)], 0.75), [0, 0, 1], -(o.droop ?? 0)),
      )
      const face = unit(add([rng.range(-1, 1), rng.range(-1, 1), rng.range(-0.4, 1)], d, 0.9))
      const k = rng.range(0.8, 1.15)
      s.card(
        add(p, go, -o.size[0] * 0.6),
        mul(go, o.size[0] * k),
        mul(unit(cross(go, face)), o.size[1] * k),
        pick(o.leaf, rng),
        { of: c.at, flex: 0.4 + 0.5 * rng.next(), hue: o.hue?.(p, rng) ?? 0 },
      )
    }
  }
}
