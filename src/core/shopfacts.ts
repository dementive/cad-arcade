// Plain facts about a part's features and operations (which are holes or pockets, how big, where, what they are called), for games to quote.
import { must } from './must'
import { Vector3 } from 'three'
import type { Part } from './part'
import type { Op, Shop, ShopFeature } from './shop'

/** 19.05, 4.9, 0.04: to the hundredth, which is as far as anybody would say aloud. */
export const say = (v: number) => String(Math.round(v * (v >= 100 ? 10 : 100) + 1e-6) / (v >= 100 ? 10 : 100))
export const comma = (v: number) => Math.round(v).toLocaleString('en-US')

/** Said and not zero. NaN counts as said. */
const given = (v: number | undefined): v is number => v !== undefined && v !== 0
/** Said, and neither zero nor NaN. */
const nonzero = (v: number | undefined): v is number => given(v) && !Number.isNaN(v)

export const isHole = (f: ShopFeature) => /hole/.test(f.type)
/** Something with a floor and walls round it, that a tool has to go down into. */
export const isPocket = (f: ShopFeature) => /pocket/.test(f.type)
export const isUndercut = (f: ShopFeature) => /undercut/.test(f.type)

/** The same faces cut from another side are the same thing: the easiest one to reach of each. */
const once = (list: Array<ShopFeature>) => {
  const seen = new Map<string, ShopFeature>()
  for (const f of list) {
    const key = `${f.type} ${[...f.faces].sort((a, b) => a - b).join()}`
    const old = seen.get(key)
    if (!old || f.reach < old.reach) {
      seen.set(key, f)
    }
  }
  return [...seen.values()]
}
const kept = new WeakMap<Shop, Map<string, Array<ShopFeature>>>()
export const listOf = (shop: Shop, what: 'holes' | 'pockets' | 'undercuts' | 'all'): Array<ShopFeature> => {
  const known = kept.get(shop) ?? new Map<string, Array<ShopFeature>>()
  kept.set(shop, known)
  const test = {
    holes: isHole,
    pockets: (f: ShopFeature) => isPocket(f) && !isUndercut(f),
    undercuts: isUndercut,
    all: () => true,
  }[what]
  if (!known.has(what)) {
    known.set(what, once(shop.features.filter(test)))
  }
  return must(known.get(what))
}

/** How much wider than deep: a scratch 0.2 deep is no pocket, whatever it is called. */
const real = (f: ShopFeature) => f.depth > 0.6
/**
 * Pockets with a true narrow place in them, narrowest first: the gap has a place on the part, and the pocket is deep
 * enough to notice.
 */
export const tightOnes = (shop: Shop) =>
  listOf(shop, 'pockets')
    .filter((f) => (f.gap ?? 0) !== 0 && f.pinches.length !== 0 && real(f))
    .sort((a, b) => must(a.gap, 'gap') - must(b.gap, 'gap'))
/** Holes and closed pockets by how far a tool must stick out for its width, worst first. */
export const longOnes = (shop: Shop) => {
  const wide = (f: ShopFeature) => f.diameter ?? f.gap
  return [...listOf(shop, 'holes'), ...listOf(shop, 'pockets').filter((f) => f.type === 'pocket')]
    .filter((f) => (wide(f) ?? 0) !== 0 && real(f))
    .sort((a, b) => b.reach / must(wide(b)) - a.reach / must(wide(a)))
}

/** Middle of a feature's faces, and the way they look on average, in play space. */
export const placeOf = (part: Part, f: ShopFeature) => {
  const pos = part.geometry.getAttribute('position').array
  const [a, b, c, n, at, normal] = [
    new Vector3(),
    new Vector3(),
    new Vector3(),
    new Vector3(),
    new Vector3(),
    new Vector3(),
  ]
  let area = 0
  for (const r of f.faces) {
    const { start, end } = part.model.regions[r]!.triangles
    for (let t = start; t < end; t++) {
      a.fromArray(pos, t * 9)
      b.fromArray(pos, t * 9 + 3)
      c.fromArray(pos, t * 9 + 6)
      n.crossVectors(b.clone().sub(a), c.clone().sub(a)).multiplyScalar(0.5)
      const w = n.length()
      normal.add(n)
      at.addScaledVector(a.add(b).add(c), w / 3)
      area += w
    }
  }
  return { at: at.divideScalar(area !== 0 ? area : 1), normal: normal.normalize(), area }
}
/** Which face a triangle of the mesh belongs to, as a place in `part.model.regions`. */
export const faceOf = (part: Part, triangle: number) => {
  const { regions } = part.model
  let lo = 0
  let hi = regions.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    const { start, end } = regions[mid]!.triangles
    if (triangle < start) {
      hi = mid - 1
    } else if (triangle >= end) {
      lo = mid + 1
    } else {
      return mid
    }
  }
  return -1
}

/** 'FinishWall' as people write it on a traveler. */
export const workOf = (op: Op) =>
  (
    ({ AdaptiveRough: 'Adaptive rough', FinishWall: 'Finish walls', FinishFloor: 'Finish floor' }) satisfies Record<
      string,
      string
    >
  )[op.intent] ?? op.intent.replace(/([a-z])([A-Z])/g, (_, x: string, y: string) => `${x} ${y.toLowerCase()}`)
export const kindOf = (f: ShopFeature) =>
  (
    ({
      blind_hole: 'blind hole',
      through_hole: 'through hole',
      open_pocket: 'open pocket',
      filleted_open_pocket: 'open pocket',
      profile: 'outside',
      circular_wall: 'boss',
      inner_fillet: 'fillet',
      outer_fillet: 'fillet',
      slanted_face: 'slope',
      contour_surface: 'freeform face',
      undercut_wall: 'undercut',
      undercut_tslot: 'undercut',
      undercut_filleted_tslot: 'undercut',
    }) satisfies Record<string, string>
  )[f.type] ?? f.type.replaceAll('_', ' ')
/** 'Ø4.9 blind hole', 'R0.6 fillet', '45° chamfer', 'pocket'. */
export const nameOf = (f: ShopFeature) => {
  const kind = kindOf(f)
  if (given(f.diameter)) {
    return `Ø${say(f.diameter)} ${f.counterbore ? 'counterbore' : kind}`
  }
  if (/fillet$/.test(f.type) && given(f.radius)) {
    return `R${say(f.radius)} ${kind}`
  }
  if (given(f.angle) && (f.type === 'chamfer' || f.type === 'slanted_face')) {
    return `${say(f.angle)}° ${kind}`
  }
  return kind
}
/** The one number worth knowing about it, short enough for a sign. */
export const factOf = (f: ShopFeature) =>
  isHole(f)
    ? `Ø${say(must(f.diameter, 'diameter'))} ${f.type === 'through_hole' ? 'THRU' : `x ${say(f.depth)} DEEP`}`
    : isPocket(f)
      ? `${say(f.depth)} DEEP${given(f.gap) && real(f) ? `, GAP ${say(f.gap)}` : ''}`
      : given(f.diameter)
        ? `Ø${say(f.diameter)} x ${say(f.depth)} HIGH`
        : /fillet$/.test(f.type) && given(f.radius)
          ? `R${say(f.radius)}`
          : given(f.angle)
            ? `${say(f.angle)}°`
            : given(f.wallLength)
              ? `${say(f.depth)} HIGH, ${say(f.wallLength)} LONG`
              : `${comma(f.area)} mm²`
/** 'OP 20 TO 80', or just 'OP 20'. */
export const spanOf = (list: ReadonlyArray<Op>) =>
  list.length === 0
    ? ''
    : list.length === 1
      ? `OP ${list[0]!.n}`
      : `OP ${list[0]!.n} ${list.length === 2 ? 'AND' : 'TO'} ${list[list.length - 1]!.n}`
/** What a machinist's label says about an operation: 'Ø19.05 S5,093 F2,911'. */
export const cardOf = (op: Op) =>
  [
    nonzero(op.tool.diameter) && `Ø${say(op.tool.diameter)}`,
    nonzero(op.speed) && `S${comma(op.speed)}`,
    nonzero(op.feed) && `F${comma(op.feed)}`,
  ]
    .filter(Boolean)
    .join(' ')
