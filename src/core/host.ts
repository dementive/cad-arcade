// The page the arcade was opened inside, if any: Toolpath Quoting with public/cad-arcade.user.js. It hands over the part
// on its screen, first as a shape and again once Toolpath has analyzed and planned it. Everything stays in the browser.

/** The arcade is inside another page, which chooses the part. */
export const hosted = window.parent !== window

/** What the other page hands over: the answers of its own server, as they came. */
export interface Handed {
  id: string
  name: string
  /** A GLB: the report's own mesh where there is a report. */
  mesh: ArrayBuffer
  report: any
  /** Quoting's short form of each feature's datasheet, by feature tag in lower case. */
  sheets: Record<string, any> | null
  /** Quoting's own copy of the plan: setups, the tools by key, the stock and the material. */
  plan: any
}

const tell = (cadArcade: 'ready' | 'close') => window.parent.postMessage({ cadArcade }, '*')

/** Closes the arcade: the page around it takes its frame away. */
export const closeArcade = () => tell('close')

/** Hears every part the page around the arcade hands over, and says that the arcade is listening. */
export const onHanded = (take: (part: Handed) => void) => {
  const hear = ({ source, data }: MessageEvent) => {
    if (source === window.parent && data?.cadArcade === 'part' && data.part?.mesh instanceof ArrayBuffer)
      take(data.part)
  }
  window.addEventListener('message', hear)
  tell('ready')
  return () => window.removeEventListener('message', hear)
}

/** A sheet from Quoting as the datasheet the games read. It says less: no tight spots by place, and no wall lengths. */
const datasheet = (sheet: any, feature: any, areas: Map<number, number>) => ({
  zMin: sheet.zMin,
  zMax: sheet.zMax,
  projectedFloorArea: feature.regionIdxs.reduce((sum: number, r: number) => sum + (areas.get(r) ?? 0), 0),
  reachCurve:
    sheet.extendedZMax === undefined ? undefined : { verticalOffset: [sheet.extendedZMax - (sheet.zMin ?? 0)] },
  facts: {
    diameter: sheet.diameter,
    filletRadius: sheet.filletRadius,
    undercutDepth: sheet.undercut?.undercutDepth,
    isCounterbore: /counterbore/.test(feature.featureType),
    threading: sheet.threading,
    hasSharpCorner: !!sheet.sharpCorners,
    useOnlyBallToolsForFinish: !!sheet.ballOnly,
    bevel: sheet.chamferAngle === undefined ? undefined : { angleDeg: sheet.chamferAngle },
    cd: sheet.maxTool === undefined ? undefined : { limit: { min: sheet.maxTool } },
  },
})

/** The analysis of a handed part, in the shape of a saved Toolpath API result. */
export const analysisOf = ({ report, sheets }: Handed) => {
  const areas = new Map<number, number>(report.regions.map((r: any) => [r.idx, r.area ?? 0]))
  const datasheets: Record<string, unknown> = {}
  for (const f of report.features) {
    const sheet = sheets?.[f.featureTag.toLowerCase()]
    if (sheet) datasheets[f.featureId] = datasheet(sheet, f, areas)
  }
  return { report, datasheets }
}

/** The plan of a handed part, in the shape of a saved Toolpath API result. */
export const planOf = ({ plan }: Handed) =>
  plan && {
    material: plan.material ?? undefined,
    stock: plan.stock ?? undefined,
    setups: plan.setups.map((setup: any) => ({
      direction: setup.direction,
      actions: setup.actions
        .filter((a: any) => !a.empty)
        .map((a: any) => ({
          intent: a.intent ?? 'Cut',
          featureTags: a.featureTags ?? [],
          tool: plan.tools?.[a.toolKey] ?? {},
          feedSpeed: a.feedSpeed ?? {},
        })),
    })),
  }
