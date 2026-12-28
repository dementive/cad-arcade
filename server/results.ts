// What a saved Toolpath API result keeps: only what the games read. Ids, versions, links and dates are left out,
// so the built-in parts and the results saved from the API have one shape and a result says nothing about who made it.

type Json = Record<string, any>

const pick = (from: Json | null | undefined, keys: Array<string>): Json => {
  const out: Json = {}
  for (const key of keys) if (from?.[key] !== undefined) out[key] = from[key]
  return out
}

const trimReport = (report: Json): Json => ({
  meshPointCount: report.meshPointCount,
  meshTriangleCount: report.meshTriangleCount,
  boundingBox: pick(report.boundingBox, ['lower', 'upper']),
  candidateDirections: report.candidateDirections,
  tiltDirections: report.tiltDirections ?? [],
  regions: report.regions.map((r: Json) =>
    pick(r, ['idx', 'splitOrigin', 'shapeKind', 'area', 'triangleStart', 'triangleEnd']),
  ),
  features: report.features.map((f: Json) =>
    pick(f, ['featureId', 'featureTag', 'featureType', 'regionIdxs', 'machiningDirection', 'axis']),
  ),
})

const trimDatasheet = (sheet: Json): Json => {
  const facts = sheet.facts ?? {}
  const kept = pick(facts, [
    'diameter',
    'undercutDepth',
    'isCounterbore',
    'threading',
    'filletRadius',
    'hasSharpCorner',
    'useOnlyBallToolsForFinish',
    'isEdgeBreak',
  ])
  if (facts.bevel) kept.bevel = pick(facts.bevel, ['angleDeg'])
  if (facts.wallLength) kept.wallLength = pick(facts.wallLength, ['length'])
  if (facts.cd?.limit) kept.cd = { limit: pick(facts.cd.limit, ['min']) }
  return {
    ...pick(sheet, ['zMin', 'zMax', 'projectedWallArea', 'projectedFloorArea']),
    reachCurve: pick(sheet.reachCurve, ['verticalOffset']),
    pinchPoints: (sheet.pinchPoints ?? []).map((p: Json) => pick(p, ['point', 'diameter'])),
    facts: kept,
  }
}

const trimPlan = (plan: Json): Json => {
  const box = plan.stock?.resolved
  return {
    material: plan.material,
    workholding: plan.workholding,
    stock: box
      ? {
          resolved: {
            ...pick(box, ['lower', 'upper']),
            frame: box.frame ? pick(box.frame, ['axis', 'refDirection', 'location']) : undefined,
          },
        }
      : undefined,
    setups: plan.setups.map((setup: Json) => ({
      direction: setup.direction,
      actions: setup.actions.map((a: Json) => ({
        intent: a.intent,
        featureTags: a.featureTags,
        tool: pick(a.tool, ['kind', 'diameter', 'fluteCount', 'stickout']),
        feedSpeed: pick(a.feedSpeed, ['spindleSpeed', 'cuttingFeedRate', 'stepover', 'stepdown']),
      })),
    })),
  }
}

/** The files of one saved result: `analysis.json` (the report and the datasheets by feature id) and `plan.json`, or no plan. */
export const trimResult = (report: Json, datasheets: Json, plan: Json | null) => ({
  analysis: {
    report: trimReport(report),
    datasheets: Object.fromEntries(Object.entries(datasheets).map(([id, sheet]) => [id, trimDatasheet(sheet as Json)])),
  },
  plan: plan ? trimPlan(plan) : null,
})

/** A GLB without the name of the program that wrote it. */
export const plainGlb = (glb: Buffer): Buffer => {
  const jsonLength = glb.readUInt32LE(12)
  const json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8'))
  json.asset = { version: json.asset?.version ?? '2.0' }
  const text = Buffer.from(JSON.stringify(json))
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
