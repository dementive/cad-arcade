/* The bridges and the road of the motorway on the wall tops, and what its pillars stand on. */
import { or } from '../../../core/must'
import { ASPHALT, type Mayor } from '../plan/build'
import { snap } from '../places/climb'
import type { P2 } from '../streets/grid'
import * as H from '../places/houses'
import type { Steps } from '../plan/pace'
import { cumulative, lineSample, offsetPath } from '../streets/roads'
import type { Edge, RoadNet } from '../streets/roads'
import { type Ask, plan, stands, under } from './plan'
import { SLENDER } from './shapes'
import type { Bridge } from './span'

const HALF = 0.6
const STONES = '#a9a69d'
/** A bridge starts where the junction ends, not in the middle of it: the road goes on as road for this far. */
const MOUTH = HALF + 0.45
/** The stretches of road at the ends of a bridge, before its deck starts. */
const stubs = new WeakMap<Edge, Array<{ path: Array<P2>; joint: Joint }>>()

type Joint = { from?: P2 | undefined; to?: P2 | undefined }
const joined = new WeakMap<RoadNet, Map<Edge, Joint>>()
/**
 * Where two roads meet end to end, the cross-section both ribbons end on: it bisects the bend. At a junction of three or more
 * it is the pair that runs most nearly straight through. Everything that is drawn at an end of an edge asks for it here.
 */
const jointsOf = (net: RoadNet) => {
  const known = joined.get(net)
  if (known) {
    return known
  }
  const out = new Map<Edge, Joint>()
  const arms = new Map<number, Array<{ e: Edge; end: 'from' | 'to'; d: P2 }>>()
  for (const e of net.edges) {
    const n = e.path.length
    if (n < 3 || e.a === e.b) {
      continue
    }
    const dir = (i: number, j: number): P2 => {
      const l = or(Math.hypot(e.path[j]![0] - e.path[i]![0], e.path[j]![1] - e.path[i]![1]), 1)
      return [(e.path[j]![0] - e.path[i]![0]) / l, (e.path[j]![1] - e.path[i]![1]) / l]
    }
    for (const [node, end, d] of [
      [e.a, 'from', dir(0, Math.min(n - 1, 2))],
      [e.b, 'to', dir(n - 1, Math.max(0, n - 3))],
    ] as const) {
      arms.set(node, [...(arms.get(node) ?? []), { e, end, d }])
    }
  }
  for (const list of arms.values()) {
    let best: [(typeof list)[number], (typeof list)[number]] | null = null
    let most = list.length === 2 ? -2 : 0.7
    for (const [i, p] of list.entries()) {
      for (const q of list.slice(i + 1)) {
        const c = -(p.d[0] * q.d[0] + p.d[1] * q.d[1])
        if (c > most) {
          best = [p, q]
          most = c
        }
      }
    }
    if (!best) {
      continue
    }
    const [p, q] = best
    // The way through, from p's side to q's.
    const t: P2 = [q.d[0] - p.d[0], q.d[1] - p.d[1]]
    const l = or(Math.hypot(...t), 1)
    for (const [arm, sign] of [
      [p, -1],
      [q, 1],
    ] as const) {
      // Forward along the edge's own path: away from the node at its start, towards it at its end.
      const f: P2 = [(t[0] / l) * sign, (t[1] / l) * sign]
      const mine = arm.end === 'from' ? arm.d : [-arm.d[0], -arm.d[1]]
      const forward: P2 = f[0] * mine[0]! + f[1] * mine[1]! < 0 ? [-f[0], -f[1]] : f
      out.set(arm.e, { ...out.get(arm.e), [arm.end]: forward })
    }
  }
  joined.set(net, out)
  return out
}

/** The bridges of the motorway on the wall tops, before anybody builds a house where a tower has to stand. */
export function* highBridges(m: Mayor): Steps {
  const { level } = m
  if (level.shelfZ === null) {
    return
  }
  const z = level.shelfZ + 1.35
  const net = level.high
  const ends = net.edges
    .filter((e) => e.bridge)
    .map((e) => {
      const [p, q] = [e.path[0]!, e.path[e.path.length - 1]!]
      const long = Math.hypot(q[0] - p[0], q[1] - p[1])
      const [dx, dy] = [(q[0] - p[0]) / long, (q[1] - p[1]) / long]
      // Wherever another road meets this one, or it turns, the deck begins past the crossing.
      const [t0 = 0, t1 = 0] = [net.nodes[e.a]!.degree > 1, net.nodes[e.b]!.degree > 1].map((m) =>
        m && long > MOUTH * 4 ? MOUTH : 0,
      )
      const a: P2 = [p[0] + dx * t0, p[1] + dy * t0]
      const b: P2 = [q[0] - dx * t1, q[1] - dy * t1]
      const line = (u: P2, v: P2) =>
        Array.from({ length: 5 }, (_, i): P2 => [u[0] + ((v[0] - u[0]) * i) / 4, u[1] + ((v[1] - u[1]) * i) / 4])
      const joint = jointsOf(net).get(e) ?? {}
      stubs.set(
        e,
        [
          t0 !== 0 ? { path: line(p, a), joint: { from: joint.from } } : null,
          t1 !== 0 ? { path: line(b, q), joint: { to: joint.to } } : null,
        ].filter((l) => l !== null),
      )
      return { e, a, b }
    })
  const ask = ({ a, b }: (typeof ends)[number], only?: Array<string>) =>
    plan(m, { a, b, z: z + 0.02, half: HALF + 0.16, road: HALF, load: 'road', up: 1.37, only })
  const made = new Map<(typeof ends)[number], Bridge>()
  // The city is known for one of them. It gets the widest gap where its towers reach the floor.
  for (const q of [...ends].sort((p, r) => r.e.length - p.e.length)) {
    yield
    const b = ask(q, ['suspension'])
    if (b) {
      made.set(q, b)
      break
    }
  }
  for (const q of ends) {
    yield
    const b = made.get(q) ?? ask(q)
    if (b) {
      made.set(q, b)
    }
  }
  for (const [{ e, a, b }, over] of made) {
    const [dx, dy] = [(b[0] - a[0]) / over.long, (b[1] - a[1]) / over.long]
    const rise = ([x, y]: P2) => z + over.z((x - a[0]) * dx + (y - a[1]) * dy)
    e.zs = e.path.map(rise)
    for (const l of net.lanes) {
      if (l.edge === e) {
        l.zs = l.path.map(rise)
      }
    }
    level.plates.strip(e.path, (i) => e.zs[i]! + 0.022, HALF, 0, ASPHALT, false, {
      ...jointsOf(net).get(e),
      tag: `asphalt ${e.id}`,
    })
  }
}

/** The road between them, on pillars that all stand on something. */
export function* highroad(m: Mayor): Steps {
  const { level } = m
  if (level.shelfZ === null) {
    return
  }
  const z = level.shelfZ + 1.35
  const k = level.kit
  const net = level.high
  /** One end of a curb line, on the cross-section its ribbon shares with the next. */
  const mitre = (path: Array<P2>, i: number, side: number, t: P2): P2 => {
    const a = path[i !== 0 ? i - 1 : 0]!
    const b = path[i !== 0 ? i : 1]!
    const l = or(Math.hypot(b[0] - a[0], b[1] - a[1]), 1)
    const c = ((b[1] - a[1]) / l) * t[1] + (-(b[0] - a[0]) / l) * -t[0]
    const d = (side * (HALF + 0.12)) / Math.max(0.4, c)
    return [path[i]![0] + t[1] * d, path[i]![1] - t[0] * d]
  }
  /** Inside the surface of another road: nothing of a curb goes there. */
  const onRoad = (e: Edge, [x, y]: P2) =>
    net.edges.some((o) => {
      if (o === e) {
        return false
      }
      for (let i = 0; i + 1 < o.path.length; i++) {
        const [a, b] = [o.path[i]!, o.path[i + 1]!]
        if (Math.abs(a[0] - x) > 2 && Math.abs(b[0] - x) > 2 && (a[0] - x) * (b[0] - x) > 0) {
          continue
        }
        if (Math.abs(a[1] - y) > 2 && Math.abs(b[1] - y) > 2 && (a[1] - y) * (b[1] - y) > 0) {
          continue
        }
        const [u, v] = [b[0] - a[0], b[1] - a[1]]
        const t = Math.max(
          0,
          Math.min(1, ((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v !== 0 ? u * u + v * v : 1)),
        )
        if (Math.hypot(a[0] + u * t - x, a[1] + v * t - y) < HALF + 0.04) {
          return true
        }
      }
      return false
    })
  /** The low wall along both sides of a stretch of the road: whole, from end to end, and only where no other road is. */
  const kerbs = (path: Array<P2>, e: Edge, joint: Joint = {}) => {
    for (const side of [-1, 1]) {
      const edge = offsetPath(path, side * (HALF + 0.12))
      if (joint.from) {
        edge[0] = mitre(path, 0, side, joint.from)
      }
      if (joint.to) {
        edge[edge.length - 1] = mitre(path, path.length - 1, side, joint.to)
      }
      const at = Array.from({ length: Math.ceil((edge.length - 1) / 2) + 1 }, (_, i) =>
        Math.min(edge.length - 1, i * 2),
      )
      for (let i = 1; i < at.length; i++) {
        if (at[i] === at[i - 1]) {
          continue
        }
        const [[ax, ay], [bx, by]] = [edge[at[i - 1]!]!, edge[at[i]!]!]
        if (
          [
            [ax, ay],
            [bx, by],
            [(ax + bx) / 2, (ay + by) / 2],
          ].some((p) => onRoad(e, [p[0] ?? 0, p[1] ?? 0]))
        ) {
          continue
        }
        level.kerbs.push([ax, ay, bx, by, e.id])
        k.at((ax + bx) / 2, (ay + by) / 2, z, Math.atan2(by - ay, bx - ax), 0.5).put(
          'box',
          0,
          0,
          0,
          Math.hypot(bx - ax, by - ay) + 0.03,
          0.06,
          0.13,
          '#c9c4b8',
        )
      }
    }
  }
  const supports: Array<{ x: number; y: number; draw: () => void }> = []
  for (const e of net.edges) {
    yield
    if (e.bridge) {
      for (const { path, joint } of stubs.get(e) ?? []) {
        level.plates.strip(path, z, HALF + 0.16, 0.24, STONES, false, { ...joint, tag: `stone ${e.id}` })
        kerbs(path, e, joint)
      }
      continue
    }
    const joint = jointsOf(net).get(e) ?? {}
    level.plates.strip(e.path, z, HALF + 0.16, 0.24, STONES, false, { ...joint, tag: `stone ${e.id}` })
    level.plates.strip(e.path, z + 0.022, HALF, 0, ASPHALT, false, { ...joint, tag: `asphalt ${e.id}` })
    kerbs(e.path, e, joint)
    const at = cumulative(e.path)
    const o = { x: 0, y: 0, dx: 0, dy: 0 }
    let last = -9
    for (let s = 0.5; s < e.length; s += 0.55) {
      if (s - last < 2.1) {
        continue
      }
      lineSample(e.path, at, s, o)
      const held = hold(m, o.x, o.y, o.dx, o.dy, z)
      if (held) {
        last = s
        supports.push({ x: o.x, y: o.y, draw: held })
      }
    }
    for (let s = 0.9, i = 0; s < e.length; s += 2.2, i++) {
      lineSample(e.path, at, s, o)
      const side = i % 2 !== 0 ? 1 : -1
      H.lampPost(
        k,
        o.x + side * o.dy * (HALF + 0.12),
        o.y - side * o.dx * (HALF + 0.12),
        z,
        Math.atan2(side * o.dx, -side * o.dy),
        m.rng,
        0.9,
      )
      level.glows.push({ x: o.x, y: o.y, z, a: 1.1 })
    }
  }
  // One on its own holds nothing up and only looks odd: they stand in company or not at all.
  for (const c of supports) {
    if (supports.some((d) => d !== c && Math.hypot(d.x - c.x, d.y - c.y) < 8)) {
      c.draw()
    }
  }
}

/** Holds the road up here: a pillar down to whatever ground there is, or a strut from the wall beside it. */
const hold = (m: Mayor, x: number, y: number, dx: number, dy: number, z: number): (() => void) | null => {
  const k = m.level.kit
  const angle = Math.atan2(dy, dx)
  const ask: Ask = { a: [x, y], b: [x + dx, y + dy], z, half: HALF, load: 'road', up: 0 }
  const g = under(m, x, y)
  if (g && z - g.z < 14 && stands(m, ask, 0, 0, 0.3, 0.74)) {
    const low = z - g.z
    // As thick as its height asks for.
    const t = Math.max(0.26, low / (SLENDER - 2))
    return () => {
      m.level.pillars.push({ x, y, z, foot: g.z, angle, kind: 'pillar', w: t, d: 0.7 })
      k.at(x, y, g.z, angle, 0.4)
      if (low > 2) {
        k.put('box', 0, 0, -0.1, t + 0.36, 1.1, 0.2, '#b5b1a6').put('box', 0, 0, 0.1, t + 0.18, 0.9, 0.12, STONES)
      }
      k.put('box', 0, 0, 0, t, 0.7, low - 0.3, STONES).put('box', 0, 0, low - 0.42, t + 0.08, 1.3, 0.2, '#b5b1a6')
    }
  }
  // Up against a wall, or past the brink of one: two struts come out of it.
  for (const side of [1, -1]) {
    const [nx, ny] = [-dy * side, dx * side]
    const hit = snap(m, x, y, z - 1.5, nx, ny, 1.7)
    if (!hit) {
      continue
    }
    let far = Math.hypot(hit.x - x, hit.y - y)
    // The foot stands in the ground, not past its brink over the drop.
    const [fx, fy] = [x + nx * 1, y + ny * 1]
    const [ux, uy] = [fx - x, fy - y]
    const ground = (d: number) => m.f.heightAt(x + ux * d, y + uy * d)
    while (far > 0.2 && ground(far + 0.08) < z - 1.8 + 0.1) {
      far -= 0.05
    }
    if (far <= 0.2) {
      continue
    }
    return () => {
      m.level.pillars.push({ x, y, z, foot: z - 1.8, angle: Math.atan2(ny, nx), kind: 'strut', w: far, d: 0.4 })
      k.at(x, y, z, Math.atan2(ny, nx), 0.4)
      k.bar('box', [far + 0.05, 0, -1.55], [-0.4, 0, -0.3], 0.16, STONES)
        .put('box', (far - 0.6) / 2, 0, -0.42, far + 0.65, 0.2, 0.2, '#b5b1a6')
        .put('box', far - 0.03, 0, -1.8, 0.16, 0.36, 0.55, '#b5b1a6')
    }
  }
  return null
}
