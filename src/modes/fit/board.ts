// Turns the map into the board the rules play on, and finds the named features the cells make up.
import { must, or } from '../../core/must'
import { Vector3 } from 'three'
import type { ShopFeature } from '../../core/shop'
import { isHole, isPocket, isUndercut, say } from '../../core/shopfacts'
import type { Cell, FitMap } from './map'
import type { Board } from './sim'

export interface Group {
  /** 'the pocket', 'the left half of Datum A', 'the Ø40 bore'. One of a kind on this part. */
  name: string
  members: Array<number>
}
type Side = 'up' | 'down' | 'left' | 'right' | 'front' | 'back'
const SIDES: Array<[Side, Vector3]> = [
  ['up', new Vector3(0, 0, 1)],
  ['down', new Vector3(0, 0, -1)],
  ['front', new Vector3(0, -1, 0)],
  ['back', new Vector3(0, 1, 0)],
  ['left', new Vector3(-1, 0, 0)],
  ['right', new Vector3(1, 0, 0)],
]
const SIDE_NAME: Record<Side, string> = {
  up: 'the top',
  down: 'the underside',
  front: 'the front',
  back: 'the back',
  left: 'the left side',
  right: 'the right side',
}
/** Cells in the smallest and the biggest feature that is worth having. */
const LEAST = 5
const LARGEST = 34

const sideOf = (c: Cell): Side => {
  const n = c.facing.length() > 0.45 ? c.facing : c.n
  return SIDES.reduce((a, b) => (b[1].dot(n) > a[1].dot(n) ? b : a))[0]
}
const commonest = <T>(list: Array<T>): [T, number] => {
  const by = new Map<T, number>()
  for (const x of list) {
    by.set(x, (by.get(x) ?? 0) + 1)
  }
  return [...by].sort((a, b) => b[1] - a[1])[0]!
}

/** The board for the rules, and what its features are called: whatever hangs together and is one thing to a machinist. */
export const boardOf = (map: FitMap): { board: Board; groups: Array<Group> } => {
  const { cells, links } = map
  const n = cells.length
  const side = cells.map(sideOf)
  const feature = cells.map((c): ShopFeature | undefined => map.part.shop?.of[c.face])
  const kind = cells.map((c, i) => {
    const f = feature[i]
    if (f?.type === 'circular_wall') {
      return 'boss'
    }
    if (f && isHole(f) && (f.diameter ?? 0) * map.part.scale > map.wide) {
      return 'bore'
    }
    if (c.sky < 0.62 || (f && isPocket(f) && !isUndercut(f))) {
      return 'inside'
    }
    return 'open'
  })
  const next: Array<Set<number>> = Array.from({ length: n }, () => new Set())
  for (const l of links) {
    next[l.a]!.add(l.b)
    next[l.b]!.add(l.a)
  }
  const like = (i: number) => (kind[i] === 'open' ? side[i] : kind[i])
  const left = new Set(cells.keys())
  let groups: Array<Array<number>> = []
  while (left.size !== 0) {
    const first = must(left.values().next().value, 'value')
    left.delete(first)
    const g = [first]
    for (let q = 0; q < g.length; q++) {
      const c = g[q]!
      for (const d of next[c]!) {
        if (left.has(d) && like(c) === like(d)) {
          left.delete(d)
          g.push(d)
        }
      }
    }
    groups.push(g)
  }
  // Bosses stand apart from each other, but all of them together are the thing to have.
  const bosses = groups.filter((g) => kind[g[0]!] === 'boss')
  if (bosses.length > 1 && bosses.flat().length <= LARGEST) {
    groups = [...groups.filter((g) => !bosses.includes(g)), bosses.flat()]
  }
  const way = (g: Array<number>) => g.reduce((v, c) => v.add(cells[c]!.facing), new Vector3()).normalize()
  for (let guard = 0; guard < n; guard++) {
    groups.sort((a, b) => a.length - b.length)
    const small = groups[0]!
    if (groups.length < 2 || small.length >= LEAST) {
      break
    }
    const mine = way(small)
    const has = new Set(small)
    let [best, top] = [groups[1]!, -Infinity]
    for (const g of groups.slice(1)) {
      let t = 0
      for (const c of g) {
        for (const d of next[c]!) {
          if (has.has(d)) {
            t++
          }
        }
      }
      const s =
        (t !== 0 ? 2 + Math.min(1, t / 4) : -4) +
        mine.dot(way(g)) -
        Math.max(0, g.length + small.length - LARGEST) * 0.05 +
        (kind[g[0]!] === kind[small[0]!] ? 0.5 : 0)
      if (s > top) {
        top = s
        best = g
      }
    }
    best.push(...small)
    groups.shift()
  }
  // Too big for anybody to ever hold: cut across the long way.
  for (let guard = 0; guard < 60; guard++) {
    const big = groups.find((g) => g.length > LARGEST)
    if (!big) {
      break
    }
    const lo = new Vector3(Infinity, Infinity, Infinity)
    const hi = lo.clone().negate()
    for (const c of big) {
      lo.min(cells[c]!.center)
      hi.max(cells[c]!.center)
    }
    const span = hi.sub(lo).toArray()
    const axis = span.indexOf(Math.max(...span))
    const sorted = [...big].sort((a, b) => cells[a]!.center.getComponent(axis) - cells[b]!.center.getComponent(axis))
    groups = groups.filter((g) => g !== big)
    groups.push(sorted.slice(0, Math.ceil(sorted.length / 2)), sorted.slice(Math.ceil(sorted.length / 2)))
  }

  // The three biggest flat faces that look different ways are the datums, as on any drawing.
  const datum = new Map<number, string>()
  const looks: Array<Vector3> = []
  for (const { f } of map.part.model.regions
    .map((r, f) => ({ f, area: r.area, flat: r.shapeKind === 'Plane' }))
    .filter((r) => r.flat)
    .sort((a, b) => b.area - a.area)) {
    if (datum.size > 2) {
      break
    }
    const on = cells.filter((c) => c.face === f)
    if (on.length < LEAST || looks.some((v) => Math.abs(v.dot(on[0]!.n)) > 0.9)) {
      continue
    }
    looks.push(on[0]!.n)
    datum.set(f, `Datum ${'ABC'[datum.size]!}`)
  }
  const named = groups
    .sort((a, b) => Math.min(...a) - Math.min(...b))
    .map((members): Group => {
      const [what] = commonest(members.map((c) => kind[c]!))
      const [where] = commonest(members.map((c) => side[c]!))
      const [face, on] = commonest(members.map((c) => cells[c]!.face))
      const f = members
        .map((c) => feature[c])
        .find((q) => q && (what === 'boss' ? q.type === 'circular_wall' : what === 'bore' ? isHole(q) : isPocket(q)))
      const d = f?.diameter !== undefined && f.diameter !== 0 ? say(f.diameter) : ''
      const alone = groups.filter((g) => kind[g[0]!] === what).length === 1
      if (datum.has(face) && on > members.length * 0.6) {
        return { name: must(datum.get(face)), members }
      }
      if (what === 'boss') {
        return { name: alone && bosses.length === 1 && d !== '' ? `the Ø${d} boss` : 'the bosses', members }
      }
      if (what === 'bore') {
        return { name: d !== '' ? `the Ø${d} bore` : 'the bore', members }
      }
      return {
        name:
          what === 'inside'
            ? f && f.depth > 0.6
              ? 'the pocket'
              : where === 'up' || where === 'down'
                ? 'the inside'
                : 'the inside walls'
            : SIDE_NAME[where],
        members,
      }
    })
  // Several by one name are told apart by where they are, compared with each other.
  const middle = (g: Group) =>
    g.members.reduce((v, c) => v.add(cells[c]!.center), new Vector3()).divideScalar(g.members.length)
  const WORDS = [
    ['left', 'right'],
    ['front', 'back'],
    ['lower', 'upper'],
  ]
  for (const name of new Set(named.map((g) => g.name))) {
    const same = named.filter((g) => g.name === name)
    if (same.length < 2) {
      continue
    }
    const at = same.map(middle)
    const lo = at.reduce((v, p) => v.min(p), at[0]!.clone())
    const span = at
      .reduce((v, p) => v.max(p), at[0]!.clone())
      .sub(lo)
      .toArray()
    const [first = 0, second = 0] = [0, 1, 2].sort((a, b) => span[b]! - span[a]!)
    const order = same
      .map((g, i) => ({ g, p: at[i]! }))
      .sort((a, b) => a.p.getComponent(first) - b.p.getComponent(first))
    if (same.length === 2) {
      order.forEach(({ g }, k) => (g.name = `the ${WORDS[first]![k]!} half of ${name}`))
    } else if (same.length === 3) {
      order.forEach(
        ({ g }, k) => (g.name = k === 1 ? `the middle of ${name}` : `the ${WORDS[first]![k >> 1]!} end of ${name}`),
      )
    } else {
      order.forEach(({ g, p }) => {
        const third = (axis: number) =>
          Math.min(2, Math.floor(((p.getComponent(axis) - lo.getComponent(axis)) / or(span[axis], 1)) * 3))
        const [u, v] = [third(first), third(second)]
        const word =
          u === 1 && v === 1
            ? 'middle'
            : [v === 1 ? '' : WORDS[second]![v >> 1], u === 1 ? '' : WORDS[first]![u >> 1]].filter(Boolean).join(' ')
        const base = `the ${word} of ${name}`
        let full = base
        for (let k = 2; named.some((o) => o.name === full); k++) {
          full = `${base}, ${k}`
        }
        g.name = full
      })
    }
  }
  const groupOf = new Int32Array(n)
  named.forEach((g, i) => g.members.forEach((c) => (groupOf[c] = i)))
  const board: Board = {
    cells: cells.map((c, i) => ({
      size: c.size,
      wide: Math.max(map.wide * 0.55, Math.sqrt(c.area)),
      round: or(
        c.links.reduce((s, l) => s + l.length, 0),
        1,
      ),
      at: [c.p.x, c.p.y, c.p.z],
      ways: c.links.map((l) => ({ to: l.a === i ? l.b : l.a, length: l.length, sharp: l.sharp })),
      group: groupOf[i]!,
    })),
    groups: named.map((g) => g.members),
    size: cells.reduce((s, c) => s + c.size, 0),
    wide: map.wide,
  }
  return { board, groups: named }
}
