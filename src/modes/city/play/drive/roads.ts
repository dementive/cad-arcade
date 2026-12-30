import { must } from '../../../../core/must'
import { Vector3 } from 'three'
import type { Net } from '../../sim/net'
import type { Solid } from '../solid'

/* Which way the road goes, for somebody who turns around where they like: over all lanes, with the arrows and against them. */

export class Roads {
  readonly net: Net
  readonly solid: Solid
  constructor(net: Net, solid: Solid) {
    this.net = net
    this.solid = solid
  }
  /** The same along the footpaths, for a town that has nothing else. Not by lift. */
  foot(from: Vector3, to: Vector3): Array<Vector3> | null {
    const { net } = this
    const no = ['lift', 'stairs']
    const ok = (w: { shut?: boolean; link: { kind: string } }) => !w.shut && !no.includes(w.link.kind)
    const [a, b] = [net.nearWalk(from.x, from.y, from.z, ok), net.nearWalk(to.x, to.y, to.z, ok)]
    if (
      a.id < 0 ||
      b.id < 0 ||
      Math.abs(net.walks[a.id]!.t.at(a.s, { x: 0, y: 0, z: 0, dx: 1, dy: 0 }).z - from.z) > 1
    ) {
      return null
    }
    const way = net.way(a.id, a.s, net.tree(b.id, b.s))
    if (!way || way.some((q) => no.includes(net.walks[q.link]!.link.kind))) {
      return null
    }
    const o = { x: 0, y: 0, z: 0, dx: 1, dy: 0 }
    const out: Array<Vector3> = []
    for (const q of way) {
      const n = Math.max(1, Math.ceil(Math.abs(q.to - q.from) / 0.4))
      for (let j = out.length !== 0 ? 1 : 0; j <= n; j++) {
        net.walks[q.link]!.t.at(q.from + ((q.to - q.from) * j) / n, o)
        out.push(new Vector3(o.x, o.y, o.z))
      }
    }
    out.push(to.clone())
    return out
  }
  /** Points along the road from here to there, or nothing when no road does that. */
  line(from: Vector3, to: Vector3): Array<Vector3> | null {
    const { lanes } = this.net
    const o = { x: 0, y: 0, z: 0, dx: 1, dy: 0 }
    // The lanes at hand, and those on the other side of the grass when nothing stands between.
    const close = (p: Vector3) => {
      const l = lanes.map((q) => ({ id: q.id, ...q.t.nearest(p.x, p.y, p.z) })).filter((q) => q.d < 9)
      const low = Math.min(...l.map((q) => q.d))
      return l
        .filter((q) => {
          if (q.d < low + 0.3) {
            return true
          }
          if (q.d > low + 3.4) {
            return false
          }
          lanes[q.id]!.t.at(q.s, o)
          d_.set(o.x - p.x, o.y - p.y, o.z - p.z)
          return Math.abs(d_.z) < 0.5 && !this.solid.ray(a_.set(p.x, p.y, p.z + 0.3), d_.normalize(), q.d, 0.1)
        })
        .map((q) => ({ ...q, d: (q.d - low) * 2 }))
    }
    // From here: not from a road that runs a storey higher up.
    const starts = close(from).filter((q) => {
      lanes[q.id]!.t.at(q.s, o)
      return Math.abs(o.z - from.z) < 1
    })
    const near = close(to)
    const ends = new Map(near.map((q) => [q.id, q.s]))
    const off = new Map(near.map((q) => [q.id, q.d]))
    if (starts.length === 0 || ends.size === 0) {
      return this.foot(from, to)
    }
    // A lane and which way along it: twice the lane, plus one against the arrows.
    const cost = new Map<number, number>()
    const via = new Map<number, number>()
    const open: Array<[number, number]> = []
    const push = (k: number, d: number, back: number) => {
      if (d < (cost.get(k) ?? Infinity)) {
        cost.set(k, d)
        via.set(k, back)
        let i = open.length
        open.push([d, k])
        while (i > 0) {
          const u = (i - 1) >> 1
          if (open[u]![0] <= open[i]![0]) {
            break
          }
          ;[open[u], open[i]] = [open[i]!, open[u]!]
          i = u
        }
      }
    }
    const pop = () => {
      const top = must(open[0], 'heap top')
      const last = must(open.pop())
      if (open.length !== 0) {
        open[0] = last
        for (let i = 0; ;) {
          const [a, b] = [i * 2 + 1, i * 2 + 2]
          let m = i
          if (a < open.length && open[a]![0] < open[m]![0]) {
            m = a
          }
          if (b < open.length && open[b]![0] < open[m]![0]) {
            m = b
          }
          if (m === i) {
            break
          }
          ;[open[m], open[i]] = [open[i]!, open[m]!]
          i = m
        }
      }
      return top
    }
    const on = (id: number, dir: number) => (dir !== 0 ? lanes[id]!.prev : lanes[id]!.next).filter((n) => lanes[n])
    let best: { d: number; k: number; from: number } | null = null
    const first = new Map<number, number>()
    for (const q of starts) {
      const e = ends.get(q.id)
      const len = lanes[q.id]!.t.length
      if (e !== undefined && (!best || Math.abs(e - q.s) + q.d + (off.get(q.id) ?? NaN) < best.d)) {
        best = { d: Math.abs(e - q.s) + q.d + (off.get(q.id) ?? NaN), k: q.id * 2 + (e < q.s ? 1 : 0), from: q.s }
      }
      for (const dir of [0, 1]) {
        for (const n of on(q.id, dir)) {
          const d = q.d + (dir !== 0 ? q.s * 1.12 : len - q.s)
          if (d < (cost.get(n * 2 + dir) ?? Infinity)) {
            push(n * 2 + dir, d, -1)
            first.set(n * 2 + dir, q.id * 2 + dir)
          }
        }
      }
    }
    const here = new Map(starts.map((q) => [q.id, q.s]))
    const done = new Set<number>()
    while (open.length !== 0) {
      const [d, k] = pop()
      if (done.has(k)) {
        continue
      }
      if (best && d >= best.d) {
        break
      }
      done.add(k)
      const [id, dir] = [k >> 1, k & 1]
      const len = lanes[id]!.t.length
      const e = ends.get(id)
      if (e !== undefined) {
        const all = d + (dir !== 0 ? len - e : e) + (off.get(id) ?? NaN)
        if (!best || all < best.d) {
          best = { d: all, k, from: -1 }
        }
      }
      for (const n of on(id, dir)) {
        push(n * 2 + dir, d + len * (dir !== 0 ? 1.12 : 1), k)
      }
    }
    if (!best) {
      return null
    }
    const list: Array<number> = [best.k]
    if (best.from < 0) {
      let k = best.k
      for (let next = via.get(k); next !== undefined && next >= 0; next = via.get(k)) {
        k = next
        list.push(k)
      }
      const f = first.get(k)
      if (f !== undefined) {
        list.push(f)
      }
    }
    list.reverse()
    const out: Array<Vector3> = []
    list.forEach((k, i) => {
      const [id, dir] = [k >> 1, k & 1]
      const { t } = must(lanes[id], 'lane')
      const a = i === 0 ? (here.get(id) ?? 0) : dir !== 0 ? t.length : 0
      const b = i === list.length - 1 ? (ends.get(id) ?? (dir !== 0 ? 0 : t.length)) : dir !== 0 ? 0 : t.length
      const n = Math.max(1, Math.ceil(Math.abs(b - a) / 0.4))
      // Against the arrows rather in the middle of the road.
      for (let j = i !== 0 ? 1 : 0; j <= n; j++) {
        t.at(a + ((b - a) * j) / n, o)
        const aside = dir !== 0 ? 0.3 : 0
        out.push(new Vector3(o.x - o.dy * aside, o.y + o.dx * aside, o.z))
      }
    })
    out.push(to.clone())
    return out
  }
}
const a_ = new Vector3()
const d_ = new Vector3()
