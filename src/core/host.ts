// The page the arcade was opened inside, if any: Toolpath Quoting with public/cad-arcade.user.js. It hands over the part
// on its screen, first as a shape and again once Toolpath has analyzed and planned it. Everything stays in the browser.
import { isRecord } from './must'
import type {
  SavedAction,
  SavedAnalysis,
  SavedFeature,
  SavedPlan,
  SavedReport,
  SavedSheet,
  SavedTool,
  Vec,
} from './saved'

/** The arcade is inside another page, which chooses the part. */
export const hosted = window.parent !== window

/** Quoting's short form of a feature's datasheet. */
export interface HandedSheet {
  zMin?: number | undefined
  zMax?: number | undefined
  extendedZMax?: number | undefined
  diameter?: number | undefined
  filletRadius?: number | undefined
  undercut?: { undercutDepth?: number | undefined } | undefined
  threading?: unknown
  sharpCorners?: unknown
  ballOnly?: unknown
  chamferAngle?: number | undefined
  maxTool?: number | undefined
}

/** Quoting's own copy of a plan: setups, the tools by key, the stock and the material. */
export interface HandedPlan {
  material?: string | null | undefined
  stock?: SavedPlan['stock'] | null
  tools?: Record<string, SavedTool | undefined> | null | undefined
  setups: Array<{
    direction: Vec
    actions: Array<{
      empty?: boolean | undefined
      intent?: string | null | undefined
      featureTags?: Array<string> | null | undefined
      toolKey?: string | undefined
      feedSpeed?: SavedAction['feedSpeed'] | null
    }>
  }>
}

/** What the other page hands over: the answers of its own server, as they came. */
export interface Handed {
  id: string
  name: string
  /** A GLB: the report's own mesh where there is a report. */
  mesh: ArrayBuffer
  report: SavedReport | null | undefined
  /** Quoting's short form of each feature's datasheet, by feature tag in lower case. */
  sheets: Record<string, HandedSheet | undefined> | null
  plan: HandedPlan | null | undefined
}

const tell = (cadArcade: 'ready' | 'close') => window.parent.postMessage({ cadArcade }, '*')

/** Closes the arcade: the page around it takes its frame away. */
export const closeArcade = () => tell('close')

/** A message from the page around the arcade that hands over a part with a mesh. */
const isHandedMessage = (data: unknown): data is { cadArcade: 'part'; part: Handed } =>
  isRecord(data) &&
  data['cadArcade'] === 'part' &&
  isRecord(data['part']) &&
  data['part']['mesh'] instanceof ArrayBuffer

/** Hears every part the page around the arcade hands over, and says that the arcade is listening. */
export const onHanded = (take: (part: Handed) => void) => {
  const hear = ({ source, data }: MessageEvent<unknown>) => {
    if (source === window.parent && isHandedMessage(data)) {
      take(data.part)
    }
  }
  window.addEventListener('message', hear)
  tell('ready')
  return () => window.removeEventListener('message', hear)
}

/** A sheet from Quoting as the datasheet the games read. It says less: no tight spots by place, and no wall lengths. */
const datasheet = (sheet: HandedSheet, feature: SavedFeature, areas: Map<number, number>): SavedSheet => ({
  zMin: sheet.zMin,
  zMax: sheet.zMax,
  projectedFloorArea: feature.regionIdxs.reduce((sum, r) => sum + (areas.get(r) ?? 0), 0),
  reachCurve:
    sheet.extendedZMax === undefined ? undefined : { verticalOffset: [sheet.extendedZMax - (sheet.zMin ?? 0)] },
  facts: {
    diameter: sheet.diameter,
    filletRadius: sheet.filletRadius,
    undercutDepth: sheet.undercut?.undercutDepth,
    isCounterbore: feature.featureType.includes('counterbore'),
    threading: sheet.threading,
    hasSharpCorner: Boolean(sheet.sharpCorners),
    useOnlyBallToolsForFinish: Boolean(sheet.ballOnly),
    bevel: sheet.chamferAngle === undefined ? undefined : { angleDeg: sheet.chamferAngle },
    cd: sheet.maxTool === undefined ? undefined : { limit: { min: sheet.maxTool } },
  },
})

/** The analysis of a handed part, in the shape of a saved Toolpath API result. */
export const analysisOf = (report: SavedReport, sheets: Handed['sheets']): SavedAnalysis => {
  const areas = new Map<number, number>(report.regions.map((r): [number, number] => [r.idx, r.area ?? 0]))
  const datasheets: SavedAnalysis['datasheets'] = {}
  for (const f of report.features) {
    const sheet = sheets?.[f.featureTag.toLowerCase()]
    if (sheet) {
      datasheets[f.featureId] = datasheet(sheet, f, areas)
    }
  }
  return { report, datasheets }
}

/** The plan of a handed part, in the shape of a saved Toolpath API result. */
export const planOf = ({ plan }: Handed): SavedPlan | null =>
  plan
    ? {
        material: plan.material ?? undefined,
        stock: plan.stock ?? undefined,
        setups: plan.setups.map((setup) => ({
          direction: setup.direction,
          actions: setup.actions
            .filter((a) => a.empty !== true)
            .map((a) => ({
              intent: a.intent ?? 'Cut',
              featureTags: a.featureTags ?? [],
              tool: (a.toolKey === undefined ? undefined : plan.tools?.[a.toolKey]) ?? {},
              feedSpeed: a.feedSpeed ?? {},
            })),
        })),
      }
    : null
