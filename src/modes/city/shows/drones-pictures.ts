/** The pictures the drones make: each is a list of points in the air, from a gear to a heart, and how they flow from one to the next. */

import { or } from '../../../core/must'
import type { Here } from './here'
import { type Dot, type V3, order, TAU, type Stroke, ring, sample, write, arc } from './strokes'
import type { Vector3 } from 'three'
import { Color, EdgesGeometry } from 'three'

export const N = 720
/** Seconds each picture holds, how long the flowing change between two takes, and how long they need to rise and to sink. */
export const HOLD = 7
export const FLOW = 3.6
export const RISE = 13
export const SINK = 12
export const OUT = 5
/** How far inside the far edge of the town the picture hangs, and the camera's elevation (radians) and distance. */
export const EDGE = 28
export const LIFT_VIEW = 0.25
export const FAR = 130
/** Turns of the spiral on the way up and down. */
export const SWIRL = 2.6 * Math.PI

/** What a picture does while it is held: 0 nothing, 1 turns about its depth axis, 2 spins about its upright axis, 3 a nut runs up a bolt, 4 beats, 5 a slow turn (of the part). */
type Kind = 0 | 1 | 2 | 3 | 4 | 5
export interface Stage {
  pos: Float32Array
  col: Float32Array
  flag: Float32Array
  nrm: Float32Array
  kind: Kind
  mean: Color
  pic: number
}

const lerp = (a: string, b: string, t: number, to: Color) => to.set(a).lerp(b_.set(b), Math.min(1, Math.max(0, t)))
const b_ = new Color()
const c_ = new Color()

/** Dots into a stage: in order, around the middle, centred, painted. */
const stage = (
  dots: Array<Dot>,
  kind: Kind,
  paint: (p: V3, k: number, f: number, to: Color) => Color,
  centreX = true,
): Stage => {
  const d = order(dots)
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const q of d) {
    x0 = Math.min(x0, q.p[0])
    x1 = Math.max(x1, q.p[0])
    z0 = Math.min(z0, q.p[2])
    z1 = Math.max(z1, q.p[2])
  }
  const [cx, cz] = [centreX ? (x0 + x1) / 2 : 0, (z0 + z1) / 2]
  const pos = new Float32Array(N * 3)
  const col = new Float32Array(N * 3)
  const flag = new Float32Array(N)
  const nrm = new Float32Array(N * 3)
  const mean = new Color(0, 0, 0)
  d.forEach((q, i) => {
    pos.set([q.p[0] - cx, q.p[1], q.p[2] - cz], i * 3)
    paint([q.p[0] - cx, q.p[1], q.p[2] - cz], q.k, q.f, c_)
    col.set([c_.r, c_.g, c_.b], i * 3)
    mean.r += c_.r / N
    mean.g += c_.g / N
    mean.b += c_.b / N
    flag[i] = q.f
    if (q.n) {
      nrm.set(q.n, i * 3)
    }
  })
  return { pos, col, flag, nrm, kind, mean, pic: 1 }
}

/** Flat, in the plane across the upright axis, at height `z`. */
const hexagon = (r: number, z: number): Array<V3> =>
  Array.from({ length: 7 }, (_, i) => [Math.cos((i / 6) * TAU) * r, Math.sin((i / 6) * TAU) * r, z] satisfies V3)
const disc = (r: number, z: number, n = 28): Array<V3> =>
  Array.from({ length: n + 1 }, (_, i) => [Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * r, z] satisfies V3)

// ---------------------------------------------------------------- the pictures

export const gear = () => {
  const teeth = 14
  const step = TAU / teeth
  const outline = (y: number): Array<V3> => {
    const p: Array<V3> = []
    const at = (r: number, a: number) => p.push([Math.cos(a) * r, y, Math.sin(a) * r])
    for (let i = 0; i < teeth; i++) {
      const a = i * step
      at(15, a)
      at(18.4, a + step * 0.14)
      at(18.4, a + step * 0.44)
      at(15, a + step * 0.58)
      at(15, a + step * 0.8)
    }
    p.push(p[0]!)
    return p
  }
  const holes: Array<Stroke> = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * TAU + step / 2
    return { p: ring(Math.cos(a) * 9.4, Math.sin(a) * 9.4, 2.6, 2.6, 0, 16), w: 1.1, k: 1 }
  })
  const strokes: Array<Stroke> = [
    { p: outline(-1.8), w: 1 },
    { p: outline(1.8), w: 1 },
    { p: ring(0, 0, 12.6, 12.6, 0, 56), w: 0.9 },
    { p: ring(0, 0, 4.2, 4.2, 0, 24), w: 1.3 },
    ...holes,
  ]
  // The key way of the bore.
  strokes.push({
    p: [
      [-0.9, 0, 4.2],
      [-0.9, 0, 6],
      [0.9, 0, 6],
      [0.9, 0, 4.2],
    ],
    w: 1,
  })
  return stage(sample(strokes, N), 1, (p, _k, _f, to) =>
    lerp('#fff0b0', '#ff7a1c', (Math.hypot(p[0], p[2]) - 4) / 15, to).multiplyScalar(1),
  )
}

/** Which way a point on a post round the upright axis faces, and the same with a lean up or down for the rim of a face. */
const radial = ([x, y]: V3): V3 => {
  const l = or(Math.hypot(x, y), 1)
  return [x / l, y / l, 0]
}
const rimUp = ([x, y]: V3): V3 => {
  const l = or(Math.hypot(x, y), 1)
  return [(x / l) * 0.7, (y / l) * 0.7, 0.7]
}
const rimDown = ([x, y]: V3): V3 => {
  const l = or(Math.hypot(x, y), 1)
  return [(x / l) * 0.7, (y / l) * 0.7, -0.7]
}
const faceUp = (): V3 => [0, 0, 1]
const faceDown = (): V3 => [0, 0, -1]

/** An end mill, the tip down: four flutes, each a cutting edge and the back of its land, a step to a neck and up to a thick shank. */
export const mill = () => {
  const r = 7
  const z0 = -20
  const z1 = 2
  const z2 = 5.5
  const R = 7.8
  const neck = 5.6
  const twist = 2.0
  const strokes: Array<Stroke> = []
  const flute = (a0: number, w: number): Stroke => ({
    p: Array.from({ length: 41 }, (_, i) => {
      const t = i / 40
      const a = a0 + t * twist
      return [Math.cos(a) * r, Math.sin(a) * r, z0 + (z1 - z0) * t] satisfies V3
    }),
    w,
    n: radial,
  })
  for (let k = 0; k < 4; k++) {
    strokes.push(flute((k / 4) * TAU, 1.15), flute((k / 4) * TAU + 0.62, 0.95))
  }
  // The flat end, with the two edges that cross at its middle, and the ring where the flutes stop.
  strokes.push(
    { p: disc(r, z0, 32), w: 1, n: rimDown },
    {
      p: [
        [-r, 0, z0],
        [r, 0, z0],
      ],
      w: 1.3,
      n: faceDown,
    },
    {
      p: [
        [0, -r, z0],
        [0, r, z0],
      ],
      w: 1.3,
      n: faceDown,
    },
  )
  strokes.push({ p: disc(r, z1, 32), w: 0.8, n: radial })
  // The neck, then the shoulder and the shank, and the chamfer at its end.
  strokes.push({ p: disc(neck, z1, 24), w: 0.7, n: radial }, { p: disc(neck, z2, 24), w: 0.7, n: radial })
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + 0.6
    strokes.push({
      p: [
        [Math.cos(a) * neck, Math.sin(a) * neck, z1],
        [Math.cos(a) * neck, Math.sin(a) * neck, z2],
      ],
      w: 0.6,
      n: radial,
    })
  }
  strokes.push(
    { p: disc(R, z2, 34), w: 1, n: rimDown },
    { p: disc(R, 21, 34), w: 0.9, n: radial },
    { p: disc(R - 1.2, 22.6, 30), w: 0.8, n: rimUp },
  )
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + 0.3
    strokes.push({
      p: [
        [Math.cos(a) * R, Math.sin(a) * R, z2],
        [Math.cos(a) * R, Math.sin(a) * R, 21],
      ],
      w: 0.5,
      n: radial,
    })
  }
  return stage(sample(strokes, N), 2, (p, _k, _f, to) => lerp('#34f0ff', '#a066ff', (p[2] + 20) / 42, to), false)
}

const LIFT = 20
const PITCH = 4
/** A bolt, head up, with a nut that runs up its thread from the tip. */
export const nutAndBolt = () => {
  const [R, root, head, tip, top] = [5.8, 4, 10, -22, 8]
  const strokes: Array<Stroke> = []
  // The head: a hexagon at both ends, its six corners, the circle that is turned on its face.
  strokes.push(
    { p: hexagon(head, 16), w: 1, n: rimUp },
    { p: hexagon(head, 9), w: 1, n: rimDown },
    { p: disc(8.4, 16, 32), w: 0.8, n: faceUp },
  )
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    strokes.push({
      p: [
        [Math.cos(a) * head, Math.sin(a) * head, 9],
        [Math.cos(a) * head, Math.sin(a) * head, 16],
      ],
      w: 0.9,
      n: radial,
    })
  }
  // The thread: its profile, a zigzag, on each side (a step of half a pitch between them), and the crest that winds round.
  for (let q = 0; q < 2; q++) {
    const th = q * Math.PI
    const s0 = (th / TAU) * PITCH
    const p: Array<V3> = []
    for (let k = Math.ceil((tip - s0) / (PITCH / 2)); s0 + (k * PITCH) / 2 <= top; k++) {
      const rr = k % 2 === 0 ? R : root
      p.push([Math.cos(th) * rr, Math.sin(th) * rr, s0 + (k * PITCH) / 2])
    }
    strokes.push({ p, w: 1.6, n: radial })
  }
  const turns = (top - -20) / PITCH
  strokes.push({
    p: Array.from({ length: Math.ceil(turns * 24) + 1 }, (_, i) => {
      const t = i / Math.ceil(turns * 24)
      const a = t * turns * TAU
      return [Math.cos(a) * R, Math.sin(a) * R, -20 + t * turns * PITCH] satisfies V3
    }),
    w: 0.8,
    n: radial,
  })
  strokes.push({ p: disc(root - 0.2, tip, 20), w: 0.7, n: rimDown })
  // The nut, a hand's breadth below the head when it is done.
  const nut: Array<Stroke> = [
    { p: hexagon(head, 0), f: 1, k: 1, n: rimUp },
    { p: hexagon(head, -7), f: 1, k: 1, n: rimDown },
    { p: disc(6.6, 0, 26), f: 1, k: 1, w: 0.9, n: faceUp },
    { p: disc(6.6, -7, 26), f: 1, k: 1, w: 0.7, n: faceDown },
  ]
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    nut.push({
      p: [
        [Math.cos(a) * head, Math.sin(a) * head, -7],
        [Math.cos(a) * head, Math.sin(a) * head, 0],
      ],
      f: 1,
      k: 1,
      w: 0.9,
      n: radial,
    })
  }
  return stage(
    sample([...strokes, ...nut], N),
    3,
    (p, k, _f, to) =>
      k > 0.5 ? lerp('#ff6a1c', '#ffb23c', (p[2] + 7) / 7, to) : lerp('#7fe9ff', '#d8f6ff', (p[2] + 20) / 36, to),
    false,
  )
}

export const heart = () => {
  const strokes: Array<Stroke> = []
  const layers = [-6.4, -4.3, -2.1, 0, 2.1, 4.3, 6.4]
  for (const y of layers) {
    const s = Math.sqrt(Math.max(0.02, 1 - (y / 8) ** 2))
    const p: Array<V3> = Array.from({ length: 81 }, (_, i) => {
      const t = (i / 80) * TAU
      const x = 16 * Math.sin(t) ** 3
      const z = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
      return [x * 1.15 * s, y, (z + 2.5) * 1.15 * s]
    })
    strokes.push({ p, w: 1 })
  }
  return stage(sample(strokes, N), 4, (p, _k, _f, to) => lerp('#ff2a64', '#ff9ab8', (p[2] + 22) / 40 - p[1] * 0.02, to))
}

/** Long chains of the sharp edges of the part, as 6 numbers a segment, and how outer each is (1 for an inner one, more on the outline seen from above). */
const wire = (h: Here): { seg: Array<number>; weight: Array<number> } => {
  const { part } = h
  const edges = new EdgesGeometry(part.geometry, 35).getAttribute('position')
  const m = Math.floor(edges.count / 2)
  const q = 1 / (Math.max(part.size.x, part.size.y, part.size.z) * 2e-5)
  // Nodes by position; each segment joins two of them.
  const nodes = new Map<string, number>()
  const at: Array<V3> = []
  const ends: Array<[number, number]> = []
  const node = (i: number): number => {
    const [x, y, z] = [edges.getX(i), edges.getY(i), edges.getZ(i)]
    const key = `${Math.round(x * q)},${Math.round(y * q)},${Math.round(z * q)}`
    let n = nodes.get(key)
    if (n === undefined) {
      n = at.length
      nodes.set(key, n)
      at.push([x, y, z])
    }
    return n
  }
  for (let i = 0; i < m; i++) {
    const [a, b] = [node(i * 2), node(i * 2 + 1)]
    if (a !== b) {
      ends.push([a, b])
    }
  }
  const into: Array<Array<number>> = at.map(() => [])
  ends.forEach(([a, b], i) => {
    into[a]!.push(i)
    into[b]!.push(i)
  })
  const dir = (i: number, from: number): V3 => {
    const [e0, e1] = ends[i]!
    const [a, b] = e0 === from ? [at[e0]!, at[e1]!] : [at[e1]!, at[e0]!]
    const l = or(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), 1)
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l]
  }
  // Which segment goes on from this one past `node`: the only other, or at a junction the straightest, if it is straight enough.
  const next = (i: number, past: number): number => {
    const rest = into[past]!.filter((j) => j !== i)
    if (rest.length === 0) {
      return -1
    }
    const back = dir(i, past)
    let [best, bc] = [-1, -0.75]
    for (const j of rest) {
      const d = dir(j, past)
      const c = -(back[0] * d[0] + back[1] * d[1] + back[2] * d[2])
      if (c > bc) {
        bc = c
        best = j
      }
    }
    return best
  }
  // Chains of segments, each walked from one end to the other.
  const seen = new Uint8Array(ends.length)
  const chains: Array<Array<number>> = []
  for (let i = 0; i < ends.length; i++) {
    if ((seen[i] ?? 0) !== 0) {
      continue
    }
    seen[i] = 1
    const chain = [i]
    for (const side of [1, 0]) {
      let [cur, past] = [i, ends[i]![side]!]
      for (;;) {
        const j = next(cur, past)
        if (j < 0 || (seen[j] ?? 0) !== 0) {
          break
        }
        seen[j] = 1
        if (side !== 0) {
          chain.push(j)
        } else {
          chain.unshift(j)
        }
        past = ends[j]![0] === past ? ends[j]![1] : ends[j]![0]
        cur = j
      }
    }
    chains.push(chain)
  }
  const long = Math.max(part.size.x, part.size.y, part.size.z)
  const len = (c: Array<number>) =>
    c.reduce(
      (t, i) =>
        t +
        Math.hypot(
          at[ends[i]![1]]![0] - at[ends[i]![0]]![0],
          at[ends[i]![1]]![1] - at[ends[i]![0]]![1],
          at[ends[i]![1]]![2] - at[ends[i]![0]]![2],
        ),
      0,
    )
  const lens = chains.map(len)
  // The outline from above: a coarse picture of where the part is, from its triangles.
  const G = 192
  const [gx, gy] = [part.size.x / G, part.size.y / G]
  const room = new Uint8Array(G * G)
  const pos = part.geometry.getAttribute('position')
  const idx = part.geometry.index
  const tris = idx ? idx.count / 3 : pos.count / 3
  for (let t = 0; t < tris; t++) {
    const v = [0, 1, 2].map((e) => (idx ? idx.getX(t * 3 + e) : t * 3 + e))
    const [ax, ay, bx, by, cx, cy] = [
      (pos.getX(v[0]!) - part.min.x) / gx,
      (pos.getY(v[0]!) - part.min.y) / gy,
      (pos.getX(v[1]!) - part.min.x) / gx,
      (pos.getY(v[1]!) - part.min.y) / gy,
      (pos.getX(v[2]!) - part.min.x) / gx,
      (pos.getY(v[2]!) - part.min.y) / gy,
    ]
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
    // Small triangles may hold no cell middle: mark where their corners are.
    for (const [x, y] of [
      [ax, ay],
      [bx, by],
      [cx, cy],
    ] as const) {
      const [i, j] = [Math.floor(x), Math.floor(y)]
      if (i >= 0 && j >= 0 && i < G && j < G) {
        room[j * G + i] = 1
      }
    }
    if (Math.abs(area) < 1e-9) {
      continue
    }
    for (
      let j = Math.max(0, Math.floor(Math.min(ay, by, cy)));
      j <= Math.min(G - 1, Math.floor(Math.max(ay, by, cy)));
      j++
    ) {
      for (
        let i = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
        i <= Math.min(G - 1, Math.floor(Math.max(ax, bx, cx)));
        i++
      ) {
        const [px, py] = [i + 0.5, j + 0.5]
        const [w0, w1, w2] = [
          ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area,
          ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area,
          ((ax - px) * (by - py) - (bx - px) * (ay - py)) / area,
        ]
        if (w0 >= -0.02 && w1 >= -0.02 && w2 >= -0.02) {
          room[j * G + i] = 1
        }
      }
    }
  }
  const empty = (x: number, y: number) => {
    const [i, j] = [Math.floor((x - part.min.x) / gx), Math.floor((y - part.min.y) / gy)]
    return i < 0 || j < 0 || i >= G || j >= G || (room[j * G + i] ?? 0) === 0
  }
  const outer = (x: number, y: number) => {
    for (let a = 0; a < 8; a++) {
      if (empty(x + Math.cos((a * TAU) / 8) * gx * 3, y + Math.sin((a * TAU) / 8) * gy * 3)) {
        return true
      }
    }
    return false
  }
  const mid = (i: number) =>
    [(at[ends[i]![0]]![0] + at[ends[i]![1]]![0]) / 2, (at[ends[i]![0]]![1] + at[ends[i]![1]]![1]) / 2] as const
  const outerShare = (c: Array<number>) => {
    let o = 0
    for (const i of c) {
      const [x, y] = mid(i)
      if (outer(x, y)) {
        o += 1
      }
    }
    return o / c.length
  }
  // Drop what is shorter than 4% of the part, and when that leaves too little, a little less.
  let keep: Array<Array<number>> = []
  for (const f of [0.04, 0.025, 0.012, 0]) {
    keep = chains.filter((_, i) => lens[i]! >= long * f)
    if (keep.length >= 6 && keep.reduce((t, c) => t + len(c), 0) > long * 2.5) {
      break
    }
  }
  // The outline comes first (the edges round the top and the foot, and the corners between them); the rest only as far as there are lights for it.
  const shares = new Map(keep.map((c) => [c, outerShare(c)] as const))
  const first = keep.filter((c) => (shares.get(c) ?? 0) > 0.5)
  const rest = keep.filter((c) => (shares.get(c) ?? 0) <= 0.5).sort((a, b) => len(b) - len(a))
  let total = first.reduce((t, c) => t + len(c), 0)
  keep = [...first]
  for (const c of rest) {
    const l = len(c)
    if (total + l > long * 14) {
      continue
    }
    total += l
    keep.push(c)
  }
  const seg: Array<number> = []
  const weight: Array<number> = []
  for (const c of keep) {
    for (const i of c) {
      const [a, b] = [at[ends[i]![0]]!, at[ends[i]![1]]!]
      seg.push(a[0], a[1], a[2], b[0], b[1], b[2])
      weight.push(outer((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) ? 2.2 : 1)
    }
  }
  return { seg, weight }
}

/** The part as a wire drawing: its sharp edges, seen from above and tipped back toward us, turning slowly; the outer ones with more lights. */
export const thePart = (h: Here) => {
  const { part } = h
  const { seg, weight } = wire(h)
  const m = weight.length
  const cut = new Float64Array(m + 1)
  for (let i = 0; i < m; i++) {
    cut[i + 1] =
      cut[i]! +
      Math.hypot(seg[i * 6 + 3]! - seg[i * 6]!, seg[i * 6 + 4]! - seg[i * 6 + 1]!, seg[i * 6 + 5]! - seg[i * 6 + 2]!) *
        weight[i]!
  }
  const dots: Array<Dot> = []
  const stretch = 1
  let i = 0
  for (let j = 0; j < N && m > 0; j++) {
    const to = ((j + 0.5) / N) * cut[m]!
    while (i < m - 1 && cut[i + 1]! < to) {
      i++
    }
    const t = (to - cut[i]!) / Math.max(1e-9, cut[i + 1]! - cut[i]!)
    const [x = 0, y = 0, z = 0] = [0, 1, 2].map((e) => seg[i * 6 + e]! + (seg[i * 6 + 3 + e]! - seg[i * 6 + e]!) * t)
    // x to the right, y up the picture, the top of the part toward us.
    dots.push({
      p: [x - part.center.x, -(z - part.center.z) * stretch, y - part.center.y],
      f: 0,
      k: (z - part.min.z) / Math.max(1e-6, part.size.z),
    })
  }
  // A part with no sharp edge at all: a box.
  while (dots.length < N) {
    dots.push({ p: [(h.rng.next() - 0.5) * 40, 0, (h.rng.next() - 0.5) * 20], f: 0, k: 0 })
  }
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const d of dots) {
    x0 = Math.min(x0, d.p[0])
    x1 = Math.max(x1, d.p[0])
    z0 = Math.min(z0, d.p[2])
    z1 = Math.max(z1, d.p[2])
  }
  const k = 46 / Math.max(x1 - x0, z1 - z0, 1e-3)
  for (const d of dots) {
    d.p[0] *= k
    d.p[1] *= k
    d.p[2] *= k
  }
  return stage(dots, 5, (_p, kk, _f, to) => lerp('#3d7bff', '#e8fbff', kk, to))
}

export const tolerance = () =>
  stage(sample(write('±0.01', 15, [-1.6, 1.6]), N), 0, (p, _k, _f, to) =>
    lerp('#34ffa4', '#35c9ff', (p[0] + 22) / 44, to),
  )

export const smile = () => {
  const strokes: Array<Stroke> = [
    { p: ring(0, 0, 15.4, 15.4, -4.2, 52), w: 1 },
    { p: ring(0, 0, 17, 17, 0, 56), w: 1.05 },
    { p: ring(0, 0, 15.4, 15.4, 4.2, 52), w: 1 },
    { p: ring(-6, 4.6, 1.9, 3.3, -5, 18), w: 2.6, k: 1 },
    { p: ring(6, 4.6, 1.9, 3.3, -5, 18), w: 2.6, k: 1 },
    { p: arc(0, 1.2, 10.6, 9.4, Math.PI * 1.1, Math.PI * 1.9, -5, 28), w: 2.6, k: 1 },
  ]
  return stage(sample(strokes, N), 0, (p, k, _f, to) =>
    k > 0.5 ? to.set('#fff7dc') : lerp('#fff08a', '#ff9a24', (p[1] + 4.2) / 8.4 + Math.hypot(p[0], p[2]) / 60, to),
  )
}

/** A disc of lights on the pad, in the order of their angle. */
export const pad = (x: number, y: number, z: number, r: number, c: Vector3, swirl: number): Stage => {
  const dots: Array<Dot> = Array.from({ length: N }, (_, i) => {
    const [rr, a] = [r * Math.sqrt((i + 0.5) / N), i * 2.39996]
    const [dx, dy] = [Math.cos(a) * rr, Math.sin(a) * rr]
    return { p: [dx, dy, 0] satisfies V3, f: 0, k: 0 }
  })
  // Same order as the pictures: by angle round the middle (which here is the xz plane of the picture, so turn the disc onto it first).
  const turned = order(dots.map((d) => ({ ...d, p: [d.p[0], 0, d.p[1]] satisfies V3 })))
  const pos = new Float32Array(N * 3)
  const col = new Float32Array(N * 3)
  const flag = new Float32Array(N)
  const [cs, sn] = [Math.cos(-swirl), Math.sin(-swirl)]
  turned.forEach((d, i) => {
    const [wx, wy] = [x + d.p[0] - c.x, y + d.p[2] - c.y]
    pos.set([wx * cs - wy * sn, wx * sn + wy * cs, z - c.z], i * 3)
    col.set([1, 0.82, 0.55], i * 3)
  })
  return { pos, col, flag, nrm: new Float32Array(N * 3), kind: 0, mean: new Color(1, 0.8, 0.5), pic: 0 }
}

export const VERT = /* glsl */ `
attribute vec3 aFrom, aTo, aCf, aCt, aNf, aNt; attribute vec2 aFl; attribute vec4 aR;
uniform float uPixel, uTime, uProg, uSpan, uHead, uPad, uSwirl, uOn, uOut, uCore;
uniform vec2 uKind, uClk, uWt; uniform vec3 uC;
varying vec3 vCol; varying vec3 vK; varying float vD;
vec2 rot(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
// What a picture does while it is held, to the point and to the way it faces.
void act(inout vec3 p, inout vec3 n, float kind, float fl, float t){
  t = max(t, 0.);
  if (kind > 4.5) { float a = .4 * sin(t * .5); p.xz = rot(p.xz, a); n.xz = rot(n.xz, a); p.yz = rot(p.yz, .44); }
  else if (kind > 3.5) { float f = fract(t * 1.05); p *= 1. + .1 * (exp(-pow((f - .1) / .055, 2.)) + .6 * exp(-pow((f - .3) / .055, 2.))); }
  else if (kind > 2.5) {
    if (fl > .5) { float lift = ${LIFT}. * (1. - smoothstep(1.5, 9., t)); float a = -lift * 6.2832 / ${PITCH}.; p.z -= lift; p.xy = rot(p.xy, a); n.xy = rot(n.xy, a); }
    // The head leans to us.
    p.yz = rot(p.yz, .4); n.yz = rot(n.yz, .4);
  }
  else if (kind > 1.5) {
    p.xy = rot(p.xy, t * 1.5); n.xy = rot(n.xy, t * 1.5);
    // The tip leans to us, so that its flat end shows.
    p.yz = rot(p.yz, -.62); n.yz = rot(n.yz, -.62);
  }
  else if (kind > .5) p.xz = rot(p.xz, t * .55);
}
void main(){
  float e0 = clamp((uProg - aR.x * uSpan) / (1. - uSpan), 0., 1.);
  float e = e0 * e0 * (3. - 2. * e0);
  vec3 a = aFrom, b = aTo, na = aNf, nb = aNt;
  act(a, na, uKind.x, aFl.x, uClk.x); act(b, nb, uKind.y, aFl.y, uClk.y);
  float ez = uPad > 0. ? 1. - pow(1. - e, 2.3) : uPad < 0. ? pow(e, 2.3) : e;
  vec3 p = vec3(mix(a.xy, b.xy, e), mix(a.z, b.z, ez));
  float bump = sin(3.14159 * e);
  // Each one takes a way of its own, a little to the side.
  p += vec3(aR.z, aR.w, aR.z * aR.w) * bump * (uPad != 0. ? 5. : 2.6);
  float ang = uHead * mix(uWt.x, uWt.y, e) + uSwirl * (uPad > 0. ? 1. - e : uPad < 0. ? e : 0.);
  vec3 w = uC + vec3(rot(p.xy, ang), p.z);
  // Whatever faces away from us is the far side of the solid: dim.
  vec3 n = mix(na, nb, e); n.xy = rot(n.xy, ang);
  float nl = length(n);
  float face = dot(n / max(nl, .001), normalize(cameraPosition - w));
  vD = mix(1., mix(.25, 1., smoothstep(-.3, .2, face)), smoothstep(.15, .6, nl));
  // Lying on the pad they are dim and small; on the way they come up to full.
  float rest = uPad > 0. ? smoothstep(0., .3, e) : uPad < 0. ? smoothstep(0., .3, 1. - e) : 1.;
  float alive = (1. - smoothstep(aR.y * .8, aR.y * .8 + .2, uOut)) * uOn;
  vec4 mv = viewMatrix * vec4(w, 1.);
  float d = max(.5, length(mv.xyz)), px = uPixel * d;
  float rc = max(.9, uCore / px) * mix(.55, 1., rest);
  float rh = min(30., max(rc * 4., .6 / px) * mix(.45, 1., rest));
  vCol = mix(aCf, aCt, e) * alive * mix(.35, 1., rest) * (.92 + .08 * sin(uTime * 4. + aR.y * 40.));
  vK = vec3(rc, rh, 2. * rh + 2.);
  gl_Position = alive < .002 ? vec4(2., 2., 2., 1.) : projectionMatrix * mv;
  gl_PointSize = vK.z;
}`
export const FRAG = /* glsl */ `
varying vec3 vCol; varying vec3 vK; varying float vD;
void main(){
  vec2 q = (gl_PointCoord - .5) * vK.z; float r = length(q);
  float core = exp(-r * r / (vK.x * vK.x * .75));
  float halo = exp(-r / (vK.y * .2)) * (1. - smoothstep(vK.y * .55, vK.y, r));
  vec3 hot = mix(vCol, vec3(1.), .5);
  gl_FragColor = vec4((hot * core * 5. + vCol * halo * 1.1) * vD, 1.);
}`
