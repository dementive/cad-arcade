// Reads a Toolpath API result into a `Shop`: the part's features and the operations that cut them, placed in play space.
import { or } from './must'
import type { SavedAnalysis, SavedFacts, SavedPlan, SavedSheet, Vec } from './saved'
import type { PartModel } from '@toolpath/viewer'
import { Matrix4, Quaternion, Vector3 } from 'three'

/** A saved Toolpath API result, as server/results.ts keeps it. */
export interface ApiResult {
  analysis: SavedAnalysis
  plan: SavedPlan | null
  model: PartModel
}

/** One feature the Toolpath API found, with the useful part of its datasheet. Lengths are real mm, places are in play space. */
export interface ShopFeature {
  id: string
  tag: string
  /** Toolpath's own name: 'pocket', 'blind_hole', 'undercut_tslot'… */
  type: string
  /** Places in `part.model.regions`. */
  faces: Array<number>
  /** Towards the tool: the side it is cut from. */
  dir: Vector3
  axis: Vector3 | null
  /** Along `dir`, how deep it is, and how far a tool has to reach past everything above it. */
  depth: number
  reach: number
  /** Of walls and floors together, mm². */
  area: number
  /** Round ones. */
  diameter?: number | undefined
  /** Widest cutter that gets everywhere: the tightest spot. */
  gap?: number | undefined
  /** Tight spots, narrowest first. */
  pinches: Array<{ at: Vector3; d: number }>
  /** Floor or edge radius. */
  radius?: number | undefined
  /** Of a chamfer or a slope. */
  angle?: number | undefined
  wallLength?: number | undefined
  undercut?: number | undefined
  counterbore: boolean
  threaded: boolean
  /** No radius where a round tool would need one. */
  sharp: boolean
  ballOnly: boolean
  edgeBreak: boolean
  /** Which operations of the plan cut it, as places in `shop.ops`. */
  ops: Array<number>
}

export interface Op {
  /** From 10 in tens, as on a traveler. */
  n: number
  setup: number
  /** 'Rough', 'Finish', … as the Toolpath API says it. */
  intent: string
  tool: { kind: string; diameter?: number | undefined; flutes?: number | undefined; stickout?: number | undefined }
  /** rpm and mm/min. */
  speed?: number | undefined
  feed?: number | undefined
  /** Sideways and down per pass, mm. */
  stepover?: number | undefined
  stepdown?: number | undefined
  features: Array<ShopFeature>
}

export interface Shop {
  /** The same faces turn up once per side they can be cut from. For one answer per face use `of`. */
  features: Array<ShopFeature>
  /** The feature that says most about each face, by place in `part.model.regions`. */
  of: Array<ShopFeature | undefined>
  /** `of` without repeats, biggest first. */
  main: Array<ShopFeature>
  /** From the plan; a part saved without one has none, so these are empty there. */
  setups: Array<{ dir: Vector3; ops: Array<Op> }>
  ops: Array<Op>
  tools: Array<Op['tool']>
  material?: string | undefined
  /** Real mm, how big the billet is. */
  stock?: Vector3 | undefined
  /** The same billet where it stands round the part, in play space. */
  billet?: { center: Vector3; turn: Quaternion; size: Vector3 } | undefined
  /** In the Toolpath API's own word: 'thinAir' when nobody has said how the part is held. */
  workholding?: string | undefined
}

const V = (v: Vec) => new Vector3(v.x, v.y, v.z)
/** The least special first. Most undercuts are only that from the wrong side: they count when nothing else gets there. */
const PLAIN = [
  'undercut_wall',
  'undercut_tslot',
  'undercut_filleted_tslot',
  'profile',
  'wall',
  'face',
  'contour_surface',
  'open_pocket',
]

/** `toPlay` takes a point of the CAD file to where the games have it. */
export const buildShop = (analysis: SavedAnalysis, plan: SavedPlan | null, toPlay: Matrix4): Shop => {
  const { report, datasheets } = analysis
  const place = new Map<number, number>(report.regions.map((r, i): [number, number] => [r.idx, i]))
  const turn = (v: Vec) => V(v).transformDirection(toPlay)
  // A cutter that passes outside the part has its tight spot out there too: no use to a game.
  const { lower, upper } = report.boundingBox
  const inside = (q: Vec) => (['x', 'y', 'z'] as const).every((k) => q[k] > lower[k] - 2 && q[k] < upper[k] + 2)
  const features = report.features.map((f): ShopFeature => {
    const s: SavedSheet = datasheets[f.featureId] ?? datasheets[f.featureTag] ?? {}
    const facts: SavedFacts = s.facts ?? {}
    const three = facts.three ?? facts
    const cd = facts.cd ?? facts.three?.cd ?? {}
    const pinches: ShopFeature['pinches'] = []
    for (const p of s.pinchPoints ?? []) {
      if (
        p.point !== undefined &&
        p.point !== null &&
        typeof p.diameter === 'number' &&
        p.diameter > 0 &&
        inside(p.point)
      ) {
        pinches.push({ at: V(p.point).applyMatrix4(toPlay), d: p.diameter })
      }
    }
    pinches.sort((a, b) => a.d - b.d)
    const depth = s.zMax === undefined ? 0 : s.zMax - (s.zMin ?? 0)
    const fillet = Math.abs(or(three.filletRadius, 0))
    return {
      id: f.featureId,
      tag: f.featureTag,
      type: f.featureType,
      faces: f.regionIdxs.map((r) => place.get(r)).filter((r) => r !== undefined),
      dir: turn(f.machiningDirection),
      axis: f.axis ? turn(f.axis) : null,
      depth,
      reach: Math.max(depth, ...(s.reachCurve?.verticalOffset ?? []).filter((v): v is number => typeof v === 'number')),
      area: (s.projectedWallArea ?? 0) + (s.projectedFloorArea ?? 0),
      diameter: facts.diameter ?? undefined,
      gap: cd.limit?.min ?? undefined,
      pinches,
      radius: fillet !== 0 ? fillet : undefined,
      angle: facts.bevel?.angleDeg,
      wallLength: facts.wallLength?.length,
      undercut: facts.undercutDepth,
      counterbore: Boolean(facts.isCounterbore),
      threaded: Boolean(facts.threading),
      sharp: Boolean(three.hasSharpCorner),
      ballOnly: Boolean(three.useOnlyBallToolsForFinish),
      edgeBreak: Boolean(three.isEdgeBreak),
      ops: [],
    }
  })

  const byTag = new Map<string, Array<ShopFeature>>()
  for (const f of features) {
    byTag.set(f.tag, [...(byTag.get(f.tag) ?? []), f])
  }
  const ops: Array<Op> = []
  const setups = (plan?.setups ?? []).map((s, i) => {
    const mine = s.actions.map((a): Op => {
      const op: Op = {
        n: (ops.length + 1) * 10,
        setup: i,
        intent: a.intent,
        tool: {
          kind: a.tool?.kind ?? 'Tool',
          diameter: a.tool?.diameter,
          flutes: a.tool?.fluteCount,
          stickout: a.tool?.stickout,
        },
        speed: a.feedSpeed?.spindleSpeed,
        feed: a.feedSpeed?.cuttingFeedRate,
        stepover: a.feedSpeed?.stepover,
        stepdown: a.feedSpeed?.stepdown,
        features: a.featureTags.flatMap((t) => byTag.get(t) ?? []),
      }
      for (const f of op.features) {
        f.ops.push(ops.length)
      }
      ops.push(op)
      return op
    })
    return { dir: turn(s.direction), ops: mine }
  })

  const of: Array<ShopFeature | undefined> = report.regions.map(() => undefined)
  // Special beats plain, then the one the plan really cuts, then the easiest to reach.
  const rank = (f: ShopFeature) =>
    (PLAIN.includes(f.type) ? PLAIN.indexOf(f.type) : 10) * 1e6 +
    (f.ops.length !== 0 ? 5e5 : 0) -
    Math.min(4e5, f.reach)
  for (const f of features) {
    for (const r of f.faces) {
      const best = of[r]
      if (best === undefined || rank(f) > rank(best)) {
        of[r] = f
      }
    }
  }
  const box = plan?.stock?.resolved
  const top = box?.upper
  let billet: Shop['billet']
  if (box && top && box.frame) {
    const z = V(box.frame.axis)
    const x = V(box.frame.refDirection)
    const frame = new Matrix4().makeBasis(x, new Vector3().crossVectors(z, x), z).setPosition(V(box.frame.location))
    const all = toPlay.clone().multiply(frame)
    const [center, turn, size] = [new Vector3(), new Quaternion(), new Vector3()]
    all.decompose(center, turn, size)
    size.multiply(V(top).sub(V(box.lower)))
    billet = { center: V(box.lower).add(V(top)).multiplyScalar(0.5).applyMatrix4(all), turn, size }
  }
  const kinds = new Map<string, Op['tool']>()
  for (const { tool } of ops) {
    kinds.set(`${tool.kind} ${tool.diameter?.toFixed(3) ?? 'undefined'}`, tool)
  }
  return {
    features,
    of,
    main: [...new Set(of.filter((f): f is ShopFeature => f !== undefined))].sort((a, b) => b.area - a.area),
    setups,
    ops,
    tools: [...kinds.values()].sort((a, b) => (b.diameter ?? 0) - (a.diameter ?? 0)),
    material: plan?.material,
    stock: box && top ? V(top).sub(V(box.lower)) : undefined,
    billet,
    workholding: plan?.workholding ?? undefined,
  }
}

/** The model as it lies after the part has been tipped over. */
export const turnModel = (model: PartModel, turn: Matrix4): PartModel => {
  const way = (v: { x: number; y: number; z: number }) => {
    const { x, y, z } = V(v).transformDirection(turn)
    return { x, y, z }
  }
  return {
    ...model,
    candidateDirections: model.candidateDirections.map(way),
    features: model.features.map((f) => ({
      ...f,
      machiningDirection: way(f.machiningDirection),
      axis: f.axis && way(f.axis),
    })),
  }
}
