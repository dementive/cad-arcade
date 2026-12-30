// What a course takes from the part's Toolpath API plan: signs naming the operations, the road that follows a cutter's path and the cutters on the rack.
import { must, or } from '../../core/must'
import type { Vector3 } from 'three'
import type { Part } from '../../core/part'
import type { Shop, ShopFeature } from '../../core/shop'
import { cardOf, faceOf, factOf, isHole, isPocket, nameOf, say, spanOf, tightOnes, workOf } from '../../core/shopfacts'
import { closest } from '../../core/surface'
import { AIR, mod, type Path, PLATE } from './path'

export interface Sign {
  at: number
  name: string
  note: string
}
/** A stretch of road that goes the way the cutter went: pads on alternate sides, with the toolpath painted between them. */
export interface Raster {
  s0: number
  s1: number
}
/** The cutters of the plan, stood on the bench at the same scale as the part. */
export interface RackTool {
  at: [number, number]
  r: number
  long: number
  /** Which way its label looks. */
  turn: number
  text: [string, string]
}

const STEP = 1.5
const EVERY = 88
const title = (text: string) => text.replace(/(^|\s)([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase())

/** Which operations cut each face. */
const cutters = (shop: Shop) => {
  const by = shop.of.map(() => new Set<number>())
  shop.ops.forEach((op, i) => op.features.forEach((f) => f.faces.forEach((r) => by[r]!.add(i))))
  return by.map((s) => [...s].sort((a, b) => a - b))
}
const range = (f: ShopFeature, shop: Shop) => spanOf(f.ops.map((i) => shop.ops[i]!))

/**
 * Names the road after what it runs over. `order` is the loop from the start line on: the operations come up in the
 * order they are run, as far as the road allows, each on a face that it really cuts. `usual` names the rest, and
 * `notes` are other true things to write under them.
 */
export const tradeSigns = (
  part: Part,
  shop: Shop,
  C: Array<Vector3>,
  free: Array<boolean>,
  order: Array<number>,
  usual: (at: number) => string | undefined,
  notes: Array<string>,
): Array<Sign> => {
  const by = cutters(shop)
  const faces = order.map((q, k) => (k % 3 !== 0 || free[q] ? -1 : faceOf(part, closest(part, C[q]!).triangle)))
  // One place for a sign every so often, never on a bridge.
  const places: Array<number> = []
  for (let k = 6; k < order.length - 16; k++) {
    if (faces[k]! < 0 || (places.length !== 0 && (k - places[places.length - 1]!) * STEP < EVERY)) {
      continue
    }
    if ([6, 12].some((d) => free[order[k + d]!])) {
      continue
    }
    places.push(k)
  }
  const near = (k: number, p: Vector3, r: number) =>
    [-8, -4, 0, 4, 8, 12].some((d) => order[k + d] !== undefined && C[order[k + d]!]!.distanceTo(p) < r)
  const used = new Set<ShopFeature | string>()
  const names = new Set<string>()
  const round = shop.main
    .filter((f) => f.diameter !== undefined && f.diameter !== 0 && f.diameter * part.scale > 4)
    .map((f) => ({ f, at: middle(part, f) }))
  const tight = tightOnes(shop)
  // The longest run of operations in the right order.
  type Run = { place: number; op: number; from?: Run | undefined; n: number }
  let best: Run | undefined
  const runs: Array<Run> = []
  places.forEach((k, place) => {
    const now = by[faces[k]!]!.map((op): Run => {
      const from = runs.filter((r) => r.op < op).sort((a, b) => (b.n - a.n !== 0 ? b.n - a.n : a.op - b.op))[0]
      return { place, op, from, n: (from?.n ?? 0) + 1 }
    })
    runs.push(...now)
    for (const r of now) {
      if (!best || r.n > best.n) {
        best = r
      }
    }
  })
  const ops = new Map<number, number>()
  for (let r = best; r; r = r.from) {
    ops.set(r.place, r.op)
  }

  const signs: Array<Sign> = []
  let told = 0
  const note = () => (notes.length !== 0 ? notes[told++ % notes.length] : '')
  // The name has the size already.
  const rest = (f: ShopFeature) => factOf(f).replace(/^Ø[\d.]+ (x )?/, '')
  let setup = -1
  places.forEach((k, place) => {
    const at = order[k]!
    const add = (name: string, note: string) => {
      if (names.has(name)) {
        return false
      }
      names.add(name)
      signs.push({ at, name, note })
      return true
    }
    const op = ops.has(place) ? shop.ops[must(ops.get(place))] : undefined
    if (op) {
      const flipped = setup >= 0 && op.setup !== setup
      setup = op.setup
      add(
        flipped ? `Setup ${op.setup + 1}` : `Op ${op.n}`,
        `${flipped ? `TURNED OVER. OP ${op.n}` : workOf(op).toUpperCase()}\n${cardOf(op)}`,
      )
      return
    }
    const pinch = tight.find((f) => !used.has(f) && f.pinches.some((p) => near(k, p.at, 15)))
    if (pinch) {
      used.add(pinch)
      const widths = pinch.ops.flatMap((i) => shop.ops[i]!.tool.diameter ?? [])
      if (
        add(
          'Tight Spot',
          `GAP ${say(must(pinch.gap, 'gap'))}${widths.length !== 0 ? `\nCUTTER Ø${say(Math.min(...widths))}` : ''}`,
        )
      ) {
        return
      }
    }
    const thing = round.find(
      ({ f, at: p }) => !used.has(f) && near(k, p, (must(f.diameter, 'diameter') * part.scale) / 2 + 12),
    )
    if (thing) {
      const { f } = thing
      used.add(f)
      const size = `Ø${say(must(f.diameter, 'diameter'))}`
      const name = [title(nameOf(f)), `Another ${size}`, `Still ${size}`, `${size}, Yes, Again`].find(
        (n) => !names.has(n),
      )
      if (name && add(name, [rest(f), range(f, shop) || note()].filter(Boolean).join('\n'))) {
        return
      }
    }
    const f = shop.of[faces[k]!]
    if (f && !used.has(f) && (isPocket(f) || isHole(f) || /fillet|chamfer|slant/.test(f.type))) {
      used.add(f)
      if (
        add(
          title(nameOf(f)),
          [nameOf(f).startsWith(factOf(f)) ? '' : rest(f), range(f, shop) || note()].filter(Boolean).join('\n'),
        )
      ) {
        return
      }
    }
    const name = usual(at)
    const cut = by[faces[k]!]!.map((i) => shop.ops[i]!)
    if (name) {
      add(name, [note(), cut.length !== 0 ? `THIS SIDE: ${spanOf(cut)}` : ''].filter(Boolean).join('\n'))
    }
  })
  return signs
}
const middle = (part: Part, f: ShopFeature) => {
  // Any corner of it will do to begin with; the middle of the box round it is better.
  const p = part.geometry.getAttribute('position')
  const [lo, hi] = [part.max.clone(), part.min.clone()]
  const v = part.min.clone()
  for (const r of f.faces) {
    const { start, end } = part.model.regions[r]!.triangles
    for (let i = start * 3; i < end * 3; i++) {
      v.fromBufferAttribute(p, i)
      lo.min(v)
      hi.max(v)
    }
  }
  return lo.add(hi).multiplyScalar(0.5)
}

/** The calmest stretch of road over the floor of a pocket, or over a face that is cut in passes. */
export const findRaster = (part: Part, shop: Shop, main: Path): Raster | undefined => {
  const by = cutters(shop)
  const step = Math.max(1, Math.round(3 / main.ds))
  const good = (i: number) => {
    if (main.kind[i] === AIR || main.kind[i] === PLATE || main.half[i]! < 3) {
      return 0
    }
    const near = closest(part, main.C[i]!)
    if (near.distance > 0.8) {
      return 0
    }
    const face = faceOf(part, near.triangle)
    const floor = shop.features.find(
      (f) => isPocket(f) && f.depth * part.scale > 5 && f.faces.includes(face) && f.dir.dot(main.N[i]!) > 0.95,
    )
    return floor ? 2 : (by[face]?.length ?? 0) !== 0 || shop.of[face]?.type === 'face' ? 1 : 0
  }
  const n = Math.floor(main.n / step)
  const score = Array.from({ length: n }, (_, k) => good(k * step))
  const long = Math.round(62 / 3)
  let best: { k: number; v: number } | undefined
  for (let k = Math.ceil(50 / 3); k < n - long - 14; k++) {
    let [v, bend] = [0, 0]
    for (let d = 0; d <= long; d++) {
      if ((score[k + d] ?? 0) === 0) {
        v = -Infinity
        break
      }
      v += score[k + d]!
      const i = (k + d) * step
      bend += Math.abs(main.bend[i]!) + Math.abs(main.pitch[i]!)
    }
    if (bend / long > 0.03 || main.signs.some((s) => mod(s.s + 16 - k * step * main.ds, main.length) < 76)) {
      continue
    }
    v -= bend * 12
    if (!best || v > best.v) {
      best = { k, v }
    }
  }
  if (!best) {
    return undefined
  }
  const s0 = best.k * step * main.ds
  return { s0, s1: s0 + 62 }
}

/** Finds room on the bench for the cutters of the plan, in a row, clear of the road. */
export const findRack = (part: Part, shop: Shop, road: Array<Vector3>): Array<RackTool> => {
  const tools = shop.tools
    .filter((t) => (t.diameter ?? 0) !== 0 && or(t.stickout, 0) !== 0)
    .map((t) => {
      const mine = shop.ops.filter((o) => o.tool.kind === t.kind && o.tool.diameter === t.diameter).map((o) => o.n)
      return {
        r: (must(t.diameter, 'diameter') / 2) * part.scale,
        long: must(t.stickout, 'stickout') * part.scale,
        text: [
          `Ø${say(must(t.diameter, 'diameter'))}${t.flutes !== undefined && t.flutes !== 0 ? ` Z${t.flutes}` : ''}`,
          mine.length > 1 ? `OP ${mine[0]!} TO ${mine[mine.length - 1]!}` : `OP ${mine[0]!}`,
        ] satisfies [string, string],
      }
    })
  if (tools.length === 0) {
    return []
  }
  const gaps = 20
  const wide = tools.reduce((sum, t) => sum + Math.max(t.r * 2, 26) + gaps, 0)
  const fat = Math.max(...tools.map((t) => t.r))
  const { x, y } = part.center
  let best: { a: number; d: number; v: number } | undefined
  for (let a = 0; a < 24; a++) {
    const [c, s] = [Math.cos((a * Math.PI) / 12), Math.sin((a * Math.PI) / 12)]
    for (let d = 190; d < 620; d += 20) {
      let clear = Infinity
      for (const p of road) {
        const u = -(p.x - x) * s + (p.y - y) * c
        const v = (p.x - x) * c + (p.y - y) * s - d
        clear = Math.min(clear, Math.max(Math.abs(u) - wide / 2, Math.abs(v) - fat))
      }
      if (clear < 34) {
        continue
      }
      if (!best || d + a * 0.01 < best.v) {
        best = { a, d, v: d + a * 0.01 }
      }
      break
    }
  }
  if (!best) {
    return []
  }
  const a = (best.a * Math.PI) / 12
  let u = -wide / 2
  return tools.map((t) => {
    const w = Math.max(t.r * 2, 26) + gaps
    const at = u + w / 2
    u += w
    return {
      at: [x + Math.cos(a) * best.d - Math.sin(a) * at, y + Math.sin(a) * best.d + Math.cos(a) * at],
      r: t.r,
      long: t.long,
      turn: a,
      text: t.text,
    }
  })
}
