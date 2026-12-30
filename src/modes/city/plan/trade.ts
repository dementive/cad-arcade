/** What the Toolpath API knows about the part (tools, operations, features), sorted the way a town would use it. */
import { must } from '../../../core/must'
import { Vector3 } from 'three'
import type { Part } from '../../../core/part'
import type { Op, Shop, ShopFeature } from '../../../core/shop'
import { isHole, isUndercut, listOf } from '../../../core/shopfacts'
import { factsOf } from '../../../core/shoptalk'
import { raycast } from '../../../core/surface'

/** Real mm as somebody would say them: two places, no tail. */
export const say = (v: number) => (v >= 100 ? v.toFixed(0) : String(+(v + 1e-9).toFixed(v >= 20 ? 1 : 2)))
const thousands = (v: number) => Math.round(v).toLocaleString('en-US')
export const toolName = (t: Op['tool']) =>
  `${t.diameter !== undefined && t.diameter !== 0 ? `Ø${say(t.diameter)} mm ` : ''}${t.kind
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace('endmill', 'end mill')}`
export const rpm = (o: Op) => (o.speed !== undefined && o.speed !== 0 ? `${thousands(o.speed)} rpm` : undefined)
export const intent = (o: Op) => o.intent.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
/** "Op 20" or "Ops 20, 30 and 40" */
const named = (n: Array<number>) =>
  n.length > 1 ? `Ops ${n.slice(0, -1).join(', ')} and ${n[n.length - 1]!}` : `Op ${n[0]!}`
/** What is on the shelf. */
const SHELF = [0.5, 0.8, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25]

/** What the Toolpath API knows about the part, sorted the way a town would use it. */
export interface Trade {
  shop: Shop
  /** Slots for the lines in lore.ts. What the data does not say is not here. */
  talk: Record<string, string | undefined>
  /** Every operation that touches a face, by its place in `part.model.regions`. */
  opsAt: (region: number) => Array<Op>
  regionAt: (triangle: number) => number
  /** The undercut a face belongs to: for a tool from the town's sky if there is one, else from whichever side it is one. */
  under: (region: number) => ShopFeature | null
  /** The tightest spot on the sky side whose walls really are that far apart, and what goes through it. */
  alley: { at: Vector3; d: number } | null
  /** "Est. Op 10: Ø15.88 mm flat end mill, 6,112 rpm" */
  est: (ops: Array<Op>) => string
}

export const trade = (part: Part): Trade | null => {
  const { shop } = part
  if (!shop) {
    return null
  }
  const pos = part.geometry.getAttribute('position').array
  const starts = part.model.regions
    .map((r, i) => [r.triangles.start, r.triangles.end, i] as const)
    .sort((a, b) => a[0] - b[0])
  const regionAt = (t: number) => {
    let [lo, hi] = [0, starts.length - 1]
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      if (t < starts[mid]![0]) {
        hi = mid - 1
      } else if (t >= starts[mid]![1]) {
        lo = mid + 1
      } else {
        return starts[mid]![2]
      }
    }
    return -1
  }
  const touch: Array<Set<number>> = part.model.regions.map(() => new Set())
  for (const f of shop.features) {
    for (const r of f.faces) {
      for (const o of f.ops) {
        touch[r]?.add(o)
      }
    }
  }
  const opsAt = (r: number) => [...(touch[r] ?? [])].sort((a, b) => a - b).map((o) => shop.ops[o]!)
  const undercuts = shop.features.filter(isUndercut)
  const over = undercuts.filter((f) => f.dir.z > 0.9)
  const cuts = new Map<number, ShopFeature>()
  // From above beats from the side.
  for (const f of [...undercuts, ...over]) {
    for (const r of f.faces) {
      if (!cuts.has(r) || f.dir.z > 0.9) {
        cuts.set(r, f)
      }
    }
  }
  const under = (r: number) => cuts.get(r) ?? null
  const est = (ops: Array<Op>) =>
    ops.length !== 0 ? `Est. Op ${ops[0]!.n}: ${[toolName(ops[0]!.tool), rpm(ops[0]!)].filter(Boolean).join(', ')}` : ''

  /** How far apart the walls are at a tight spot, whichever way you look. */
  const width = (at: Vector3, dir: Vector3) => {
    const u = new Vector3()
      .crossVectors(dir, Math.abs(dir.x) > 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0))
      .normalize()
    const v = new Vector3().crossVectors(dir, u)
    const from = at.clone().addScaledVector(dir, 0.4)
    let best = Infinity
    for (let i = 0; i < 24; i++) {
      const d = u
        .clone()
        .multiplyScalar(Math.cos((i * Math.PI) / 24))
        .addScaledVector(v, Math.sin((i * Math.PI) / 24))
      const [a, b] = [raycast(part, from, d), raycast(part, from, d.negate())]
      if (a && b) {
        best = Math.min(best, a.distance + b.distance)
      }
    }
    return best / part.scale
  }
  // On open faces the number means something else: only between walls, and only when the walls agree.
  const tight = shop.features
    .filter((f) => /pocket|slot/.test(f.type) && f.dir.z > 0.9)
    .flatMap((f) => f.pinches.slice(0, 6))
    .sort((a, b) => a.d - b.d)
  const alley = tight.slice(0, 40).find((q) => Math.abs(width(q.at, new Vector3(0, 0, 1)) / q.d - 1) < 0.06) ?? null

  const { main, ops, setups, tools } = shop
  const some = (n: number) => (n !== 0 ? String(n) : undefined)
  // What everybody may say about a part is in shoptalk.ts; here is only what a town adds to it.
  const talk: Trade['talk'] = { ...factsOf(part) }
  const count = (test: (f: ShopFeature) => boolean) => main.filter(test).length
  const faces = part.model.regions.length
  if (shop.features.length > faces && shop.features.length % faces === 0) {
    talk.readings = String(shop.features.length / faces)
  }
  const tees = listOf(shop, 'undercuts').filter((f) => /tslot/.test(f.type)).length
  if (tees > 1) {
    talk.slots = String(tees)
  }
  // The gardens are the ones at the angle of the largest.
  const bevels = main
    .filter((f) => f.type === 'chamfer' && (f.angle ?? 0) !== 0)
    .sort((a, b) => b.area - a.area)
    .filter((f, _, all) => Math.abs(must(f.angle, 'angle') - must(all[0]!.angle, 'angle')) < 0.5)
  if (bevels.length > 1) {
    Object.assign(talk, {
      bevels: String(bevels.length),
      chamferdeep: say(bevels[0]!.depth),
      chamferdeg: must(bevels[0]!.angle, 'angle').toFixed(0),
    })
  }
  const rounds = main
    .filter((f) => f.type.endsWith('er_fillet') && (f.radius ?? 0) !== 0)
    .sort((a, b) => must(a.radius, 'radius') - must(b.radius, 'radius'))
  if (rounds.length > 1) {
    Object.assign(
      talk,
      { fillets: String(rounds.length), filletr: say(must(rounds[0]!.radius, 'radius')) },
      must(rounds[rounds.length - 1]!.radius, 'radius') > must(rounds[0]!.radius, 'radius') * 1.2
        ? { filletbig: say(must(rounds[rounds.length - 1]!.radius, 'radius')) }
        : { filletall: say(must(rounds[0]!.radius, 'radius')) },
    )
  }
  if (!shop.features.some((f) => f.sharp)) {
    talk.nosharp = 'none'
  }
  if (count(isHole) !== 0 && !main.some((f) => f.threaded)) {
    talk.nothreads = 'none'
  }
  if (count(isHole) === 0) {
    talk.noholes = 'none'
  }
  const sets = new Map<string, Array<ShopFeature>>()
  for (const f of main) {
    if (isHole(f) && f.diameter !== undefined && f.diameter !== 0) {
      const k = `${f.type} ${f.diameter.toFixed(2)} ${f.depth.toFixed(1)}`
      sets.set(k, [...(sets.get(k) ?? []), f])
    }
  }
  const most = [...sets.values()].sort((a, b) => b.length - a.length)[0]
  if (most && most.length > 2) {
    Object.assign(talk, {
      series: String(most.length),
      seriesd: say(must(most[0]!.diameter, 'diameter')),
      seriesdeep: say(most[0]!.depth),
    })
  }
  const far = main.filter((f) => /hole|pocket|slot/.test(f.type)).sort((a, b) => b.reach - a.reach)[0]
  const hole = main
    .filter((f) => isHole(f) && f.diameter !== undefined && f.diameter !== 0 && f.reach > f.diameter * 8)
    .sort((a, b) => b.reach / must(b.diameter, 'diameter') - a.reach / must(a.diameter, 'diameter'))[0]
  if (hole) {
    talk.reachwide = say(must(hole.diameter, 'diameter'))
  } else if (far) {
    talk.reachshort = say(far.reach)
  }
  if (!far) {
    talk.noreach = '0'
  }
  if (alley) {
    const fitting = tools.filter((t) => t.diameter !== undefined && t.diameter !== 0 && t.diameter < alley.d)[0]
    const op = fitting && ops.find((o) => o.tool.diameter === fitting.diameter)
    Object.assign(
      talk,
      { alley: say(alley.d) },
      tools.length !== 0
        ? {
            alleytool: fitting ? say(must(fitting.diameter, 'diameter')) : undefined,
            alleyop: op ? String(op.n) : undefined,
          }
        : { alleyshelf: say(SHELF.filter((d) => d < alley.d).pop() ?? 0.5) },
    )
    const turned = tools.filter((t) => t.diameter !== undefined && t.diameter !== 0 && t.diameter >= alley.d).pop()
    if (turned) {
      talk.alleytoo = say(must(turned.diameter, 'diameter'))
    }
  }
  if (ops.length !== 0) {
    const [big, small] = [tools[0]!, tools[tools.length - 1]!]
    const top = Math.max(...ops.map((o) => o.speed ?? 0))
    const flip = ops.find((o) => o.setup === 1)
    Object.assign(talk, {
      first: toolName(ops[0]!.tool),
      firstrpm: rpm(ops[0]!),
      flip: flip ? String(flip.n) : undefined,
      material: shop.material?.toLowerCase(),
      roughs: some(ops.filter((o) => /rough/i.test(o.intent)).length),
      finishes: some(ops.filter((o) => /finish/i.test(o.intent)).length),
    })
    if (tools.length > 1) {
      Object.assign(talk, {
        smallout: small.stickout !== undefined && small.stickout !== 0 ? say(small.stickout) : undefined,
        smallx:
          small.stickout !== undefined && small.stickout !== 0 && small.diameter !== undefined && small.diameter !== 0
            ? (small.stickout / small.diameter).toFixed(1).replace(/\.0$/, '')
            : undefined,
        bigsmall:
          small.diameter !== undefined && small.diameter !== 0
            ? (must(big.diameter, 'diameter') / small.diameter).toFixed(0)
            : undefined,
      })
    }
    const hot = ops.filter((o) => o.speed !== undefined && o.speed !== 0 && o.speed > top - 1).length
    if (hot > 1 && hot < ops.length) {
      talk.hot = String(hot)
    }
    const busy = main.filter((f) => /pocket/.test(f.type)).sort((a, b) => b.ops.length - a.ops.length)[0]
    if (busy && busy.ops.length > 2) {
      Object.assign(talk, { pocketops: String(busy.ops.length), pocketdeep: say(busy.depth) })
    }
    if (hole === undefined && most && most.length > 2 && most[0]!.ops.length !== 0) {
      talk.holeops = named(most[0]!.ops.map((o) => ops[o]!.n))
    }
    // A top that no tool ever looked down on.
    const lid = part.model.regions.findIndex((r) => {
      const t = r.triangles.start * 9
      const a = new Vector3().fromArray(pos, t)
      const b = new Vector3().fromArray(pos, t + 3)
      const c = new Vector3().fromArray(pos, t + 6)
      return Math.abs(a.z - part.max.z) < 0.01 && b.sub(a).cross(c.sub(a)).normalize().z > 0.99
    })
    const lids = lid < 0 ? [] : shop.features.filter((f) => f.faces.includes(lid) && f.ops.length !== 0)
    if (lids.length !== 0 && lids.every((f) => Math.abs(f.dir.z) < 0.1)) {
      talk.sideways = named(opsAt(lid).map((o) => o.n))
    }
    if ((setups[1]?.dir.z ?? 0) < -0.9) {
      talk.under = 'yes'
    }
    if (talk.binned) {
      talk.kept = String(100 - +talk.binned)
    }
  }
  return { shop, talk, opsAt, regionAt, under, alley, est }
}
