// The shapes of a saved Toolpath API result, as server/results.ts keeps it and the games read it. Types and checks only.
import { isRecord } from './must'

export interface Vec {
  x: number
  y: number
  z: number
}

export interface SavedFeature {
  featureId: string
  featureTag: string
  featureType: string
  regionIdxs: Array<number>
  machiningDirection: Vec
  axis?: Vec | null | undefined
}

export interface SavedReport {
  boundingBox: { lower: Vec; upper: Vec }
  regions: Array<{ idx: number; area?: number | undefined }>
  features: Array<SavedFeature>
}

/** What the games read of a datasheet's facts. */
export interface SavedFacts {
  diameter?: number | null | undefined
  undercutDepth?: number | undefined
  isCounterbore?: boolean | undefined
  threading?: unknown
  filletRadius?: number | undefined
  hasSharpCorner?: boolean | undefined
  useOnlyBallToolsForFinish?: boolean | undefined
  isEdgeBreak?: boolean | undefined
  bevel?: { angleDeg?: number | undefined } | undefined
  wallLength?: { length?: number | undefined } | undefined
  cd?: { limit?: { min?: number | null | undefined } | undefined } | undefined
  /** A chamfer keeps these under here: how it measures as a surface for a ball. */
  three?: SavedFacts | undefined
}

export interface SavedSheet {
  zMin?: number | undefined
  zMax?: number | undefined
  projectedWallArea?: number | undefined
  projectedFloorArea?: number | undefined
  reachCurve?: { verticalOffset?: Array<unknown> | undefined } | undefined
  pinchPoints?: Array<{ point?: Vec | null | undefined; diameter?: number | undefined }> | undefined
  facts?: SavedFacts | undefined
}

export interface SavedAnalysis {
  report: SavedReport
  datasheets: Record<string, SavedSheet | undefined>
}

export interface SavedTool {
  kind?: string | undefined
  diameter?: number | undefined
  fluteCount?: number | undefined
  stickout?: number | undefined
}

export interface SavedAction {
  intent: string
  featureTags: Array<string>
  tool?: SavedTool | undefined
  feedSpeed?:
    | {
        spindleSpeed?: number | undefined
        cuttingFeedRate?: number | undefined
        stepover?: number | undefined
        stepdown?: number | undefined
      }
    | undefined
}

export interface SavedPlan {
  material?: string | undefined
  workholding?: string | null | undefined
  stock?:
    | {
        resolved?:
          | null
          | {
              lower: Vec
              upper?: Vec | null | undefined
              frame?: { axis: Vec; refDirection: Vec; location: Vec } | undefined
            }
          | undefined
      }
    | undefined
  setups?: Array<{ direction: Vec; actions: Array<SavedAction> }> | undefined
}

export const isAnalysis = (value: unknown): value is SavedAnalysis =>
  isRecord(value) && isRecord(value['report']) && isRecord(value['datasheets'])

/** Null when a part was saved without a plan. */
export const isPlan = (value: unknown): value is SavedPlan | null => value === null || isRecord(value)

/** The body of a response, which nothing is known about yet. */
export const readJson = async (response: Response): Promise<unknown> => response.json()
