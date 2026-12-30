// What a saved Toolpath API result keeps: only what the games read. Ids, versions, links and dates are left out,
// so the built-in parts and the results saved from the API have one shape and a result says nothing about who made it.

export interface Vec {
  x: number
  y: number
  z: number
}

interface Facts {
  diameter?: number | undefined
  undercutDepth?: number | undefined
  isCounterbore?: boolean | undefined
  threading?: unknown
  filletRadius?: number | undefined
  hasSharpCorner?: boolean | undefined
  useOnlyBallToolsForFinish?: boolean | undefined
  isEdgeBreak?: boolean | undefined
  bevel?: { angleDeg?: number | undefined } | null | undefined
  wallLength?: { length?: number | undefined } | null | undefined
  cd?: { limit?: { min?: number | undefined } | null | undefined } | null | undefined
}

/** A datasheet as the API sends it, as far as it is read here. */
export interface RawSheet {
  zMin?: number | undefined
  zMax?: number | undefined
  projectedWallArea?: number | undefined
  projectedFloorArea?: number | undefined
  reachCurve?: { verticalOffset?: Array<number> | undefined } | null | undefined
  pinchPoints?: Array<{ point?: Vec | undefined; diameter?: number | undefined }> | null | undefined
  facts?: Facts | undefined
}

/** A part report as the API sends it, as far as it is read here. */
export interface RawReport {
  meshGlbUrl: string | null
  meshPointCount: number
  meshTriangleCount: number
  boundingBox: { lower: Vec; upper: Vec } | null
  candidateDirections: Array<Vec>
  tiltDirections?: Array<Vec> | null | undefined
  regions: Array<{
    idx: number
    splitOrigin: number
    shapeKind: string
    area: number
    triangleStart: number
    triangleEnd: number
  }>
  features: Array<{
    featureId: string
    featureTag: string
    featureType: string
    regionIdxs: Array<number>
    machiningDirection: Vec
    axis: Vec | null
  }>
}

/** A plan as the API sends it, as far as it is read here. */
export interface RawPlan {
  material?: string | undefined
  workholding?: string | null | undefined
  stock?:
    | {
        resolved?:
          | {
              lower: Vec
              upper?: Vec | null | undefined
              frame?: { axis: Vec; refDirection: Vec; location: Vec } | null | undefined
            }
          | null
          | undefined
      }
    | null
    | undefined
  setups: Array<{
    direction: Vec | null
    actions: Array<{
      intent: string
      featureTags: Array<string>
      tool?: { kind?: string; diameter?: number; fluteCount?: number; stickout?: number } | null | undefined
      feedSpeed?:
        { spindleSpeed?: number; cuttingFeedRate?: number; stepover?: number; stepdown?: number } | null | undefined
    }>
  }>
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

export const isRawReport = (value: unknown): value is RawReport =>
  isRecord(value) &&
  Array.isArray(value['regions']) &&
  Array.isArray(value['features']) &&
  Array.isArray(value['candidateDirections'])

export const isRawSheet = (value: unknown): value is RawSheet => isRecord(value)

export const isRawPlan = (value: unknown): value is RawPlan => isRecord(value) && Array.isArray(value['setups'])

const trimReport = (report: RawReport) => ({
  meshPointCount: report.meshPointCount,
  meshTriangleCount: report.meshTriangleCount,
  boundingBox: { lower: report.boundingBox?.lower, upper: report.boundingBox?.upper },
  candidateDirections: report.candidateDirections,
  tiltDirections: report.tiltDirections ?? [],
  regions: report.regions.map((r) => ({
    idx: r.idx,
    splitOrigin: r.splitOrigin,
    shapeKind: r.shapeKind,
    area: r.area,
    triangleStart: r.triangleStart,
    triangleEnd: r.triangleEnd,
  })),
  features: report.features.map((f) => ({
    featureId: f.featureId,
    featureTag: f.featureTag,
    featureType: f.featureType,
    regionIdxs: f.regionIdxs,
    machiningDirection: f.machiningDirection,
    axis: f.axis,
  })),
})

const trimDatasheet = (sheet: RawSheet) => {
  const facts = sheet.facts ?? {}
  const kept: Facts = {
    diameter: facts.diameter,
    undercutDepth: facts.undercutDepth,
    isCounterbore: facts.isCounterbore,
    threading: facts.threading,
    filletRadius: facts.filletRadius,
    hasSharpCorner: facts.hasSharpCorner,
    useOnlyBallToolsForFinish: facts.useOnlyBallToolsForFinish,
    isEdgeBreak: facts.isEdgeBreak,
  }
  if (facts.bevel) {
    kept.bevel = { angleDeg: facts.bevel.angleDeg }
  }
  if (facts.wallLength) {
    kept.wallLength = { length: facts.wallLength.length }
  }
  if (facts.cd?.limit) {
    kept.cd = { limit: { min: facts.cd.limit.min } }
  }
  return {
    zMin: sheet.zMin,
    zMax: sheet.zMax,
    projectedWallArea: sheet.projectedWallArea,
    projectedFloorArea: sheet.projectedFloorArea,
    reachCurve: { verticalOffset: sheet.reachCurve?.verticalOffset },
    pinchPoints: (sheet.pinchPoints ?? []).map((p) => ({ point: p.point, diameter: p.diameter })),
    facts: kept,
  }
}

const trimPlan = (plan: RawPlan) => {
  const box = plan.stock?.resolved
  return {
    material: plan.material,
    workholding: plan.workholding,
    stock: box
      ? {
          resolved: {
            lower: box.lower,
            upper: box.upper,
            frame: box.frame
              ? { axis: box.frame.axis, refDirection: box.frame.refDirection, location: box.frame.location }
              : undefined,
          },
        }
      : undefined,
    setups: plan.setups.map((setup) => ({
      direction: setup.direction,
      actions: setup.actions.map((a) => ({
        intent: a.intent,
        featureTags: a.featureTags,
        tool: {
          kind: a.tool?.kind,
          diameter: a.tool?.diameter,
          fluteCount: a.tool?.fluteCount,
          stickout: a.tool?.stickout,
        },
        feedSpeed: {
          spindleSpeed: a.feedSpeed?.spindleSpeed,
          cuttingFeedRate: a.feedSpeed?.cuttingFeedRate,
          stepover: a.feedSpeed?.stepover,
          stepdown: a.feedSpeed?.stepdown,
        },
      })),
    })),
  }
}

/** The files of one saved result: `analysis.json` (the report and the datasheets by feature id) and `plan.json`, or no plan. */
export const trimResult = (report: RawReport, datasheets: Record<string, RawSheet>, plan: RawPlan | null) => ({
  analysis: {
    report: trimReport(report),
    datasheets: Object.fromEntries(Object.entries(datasheets).map(([id, sheet]) => [id, trimDatasheet(sheet)])),
  },
  plan: plan ? trimPlan(plan) : null,
})

/** A GLB without the name of the program that wrote it. */
export const plainGlb = (glb: Buffer): Buffer => {
  const jsonLength = glb.readUInt32LE(12)
  const json: unknown = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8'))
  if (!isRecord(json)) {
    throw new Error('The GLB has no JSON header.')
  }
  const asset = json['asset']
  const version = isRecord(asset) && typeof asset['version'] === 'string' ? asset['version'] : '2.0'
  const text = Buffer.from(JSON.stringify({ ...json, asset: { version } }))
  const padded = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)])
  const rest = glb.subarray(20 + jsonLength)
  const head = Buffer.alloc(20)
  head.write('glTF', 0)
  head.writeUInt32LE(2, 4)
  head.writeUInt32LE(20 + padded.length + rest.length, 8)
  head.writeUInt32LE(padded.length, 12)
  head.write('JSON', 16)
  return Buffer.concat([head, padded, rest])
}
