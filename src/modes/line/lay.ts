import { must, or } from '../../core/must'
import { BufferAttribute, BufferGeometry, type Matrix4, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { type Body, floatsOf, INDIRECT, type Lane, lane, type Level, STEP } from './base'
import { course } from './built'
import { markOf, pack, type Saved, turnOf, unpack } from './saved'
import type { Frame } from './terrain'
import { frameOf, pathOf, type Track } from './tracks'
import { angles, look, vantage, type View } from './view'

/* From a saved road to one that lies on the part, ready to be looked at. */

/** What was built for a road where there is no metal to paint it on. Corners of triangles: first the decks, then what holds them. */
export interface Works {
  solid: Float32Array
  /** How many corners are decks, and how far along the road each of those is, in u. */
  decks: number
  at: Float32Array
  /** The dark behind the mouths of tunnels. */
  holes: Float32Array
}
/** What the road lies on: metal, a deck, a wall it goes straight down, or nothing one can see, inside the metal. */
export const [METAL, DECK, WALL, INSIDE] = [0, 1, 2, 3]
export interface Plan extends Lane {
  level: Level
  name: string
  up: Vector3
  bed: Uint8Array
  works: Works
  views: [View, View]
  notes: Record<string, number>
}

/** What is worth keeping of a road that was found. */
export const settle = (part: Body, t: Track): Saved => {
  const f = frameOf(part, t.setup, t.r)
  const path = pathOf(t.trip)
  const [first, second] = angles(part, f, course(part, f, path, t.u))
  const dirs: Saved['dirs'] = [
    first.dir.toArray().map((x) => +x.toFixed(3)),
    second.dir.toArray().map((x) => +x.toFixed(3)),
  ]
  return pack(
    {
      level: must(t.level, 'level'),
      name: must(t.name, 'name'),
      setup: t.setup,
      u: +t.u.toFixed(4),
      ...(or(t.r, 0) !== 0 && { r: +must(t.r, 'r').toFixed(4) }),
      mark: markOf(part),
      dirs,
    },
    path,
  )
}
/** Samples of a course, the same distance apart. */
const even = (p: Array<Vector3>, n: Array<Vector3>, kind: Uint8Array, u: number) => {
  const run = [0]
  for (let i = 1; i < p.length; i++) {
    run.push(run[i - 1]! + p[i]!.distanceTo(p[i - 1]!) / u)
  }
  const all = run[run.length - 1]!
  const count = Math.round(all / STEP) + 1
  const out = { p: new Array<Vector3>(), n: new Array<Vector3>(), bed: new Uint8Array(count), run }
  for (let k = 0, i = 0; k < count; k++) {
    const s = (k / (count - 1)) * all
    while (i < p.length - 2 && run[i + 1]! < s) {
      i++
    }
    const f = Math.min(1, (s - run[i]!) / (run[i + 1]! - run[i]! !== 0 ? run[i + 1]! - run[i]! : 1))
    out.p.push(p[i]!.clone().lerp(p[i + 1]!, f))
    out.n.push(
      n[i]!.clone()
        .lerp(n[i + 1]!, f)
        .normalize(),
    )
    out.bed[k] = kind[f < 0.5 ? i : i + 1]!
  }
  return out
}
/** The same frame on a part that was tipped. */
const tip = ({ d, round, at, up }: Frame, m: Matrix4): Frame => ({
  d: d.clone().transformDirection(m),
  round,
  at: (x, y, z, out) => at(x, y, z, out).applyMatrix4(m),
  up: (x, y, out) => up(x, y, out).transformDirection(m),
})
export const lay = (part: Body, s: Saved): Plan => {
  const m = turnOf(part, s.mark)
  if (!m) {
    throw new Error('This road belongs to another part.')
  }
  const f = tip(frameOf({ ...part, center: part.center.clone().applyMatrix4(m.clone().invert()) }, s.setup, s.r), m)
  const c = course(part, f, unpack(s), s.u)
  const { run, bed, ...line } = even(c.p, c.n, c.kind, s.u)
  const road = lane(line.p, line.n, s.u)
  const decks = floatsOf(c.decks.getAttribute('position'))
  const frame = floatsOf(c.frame.getAttribute('position'))
  const holes = floatsOf(c.holes.getAttribute('position'))
  const solid = new Float32Array(decks.length + frame.length)
  solid.set(decks)
  solid.set(frame, decks.length)
  const view = (d: Array<number>): View => {
    const dir = new Vector3(...d).transformDirection(m)
    return look(part, road, dir, vantage({ ...road, up: f.d }, dir, 36, 1.7).eye)
  }
  const views: [View, View] = [view(s.dirs[0]), view(s.dirs[1])]
  let over = 0
  for (const b of bed) {
    if (b === DECK) {
      over++
    }
  }
  return {
    ...road,
    level: s.level,
    name: s.name,
    up: f.d,
    bed,
    works: { solid, decks: decks.length / 3, at: c.deckAt.map((i) => run[i]!), holes },
    views,
    notes: { floats: c.floats, clips: c.clips, decks: Math.round((over / bed.length) * 100) },
  }
}
/** To find out what is built somewhere. */
export const treeOf = (w: Works, saved?: ReturnType<typeof MeshBVH.serialize>) => {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(w.solid, 3))
  if (w.solid.length === 0) {
    return null
  }
  return saved ? MeshBVH.deserialize(saved, g, { setIndex: false }) : new MeshBVH(g, INDIRECT)
}
