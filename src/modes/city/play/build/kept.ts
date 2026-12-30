import { isRecord } from '../../../../core/must'
import type { Item, Way } from './item'
import type { Round } from './rules'
import { ROOFS, TOPS, WALLS, type Look } from './style'

/* Reading back what `save` wrote: rows of numbers and names, checked on the way in. What does not fit is left out. */

const WAYS = ['path', 'wall', 'fence', 'hedge', 'stream'] as const

const isNumbers = (v: unknown): v is Array<number> => Array.isArray(v) && v.every((n) => typeof n === 'number')
const isStrings = (v: unknown): v is Array<string> => Array.isArray(v) && v.every((n) => typeof n === 'string')

const lookOf = (v: unknown): Look | undefined => {
  if (!isRecord(v)) return undefined
  const [wall, top, roof] = [
    WALLS.find((w) => w === v['wall']),
    TOPS.find((t) => t === v['top']),
    ROOFS.find((r) => r === v['roof']),
  ]
  const [tint, hue] = [v['tint'], v['hue']]
  return wall !== undefined &&
    top !== undefined &&
    roof !== undefined &&
    typeof tint === 'number' &&
    typeof hue === 'number'
    ? { wall, top, roof, tint, hue }
    : undefined
}

/** `[id, kind, x, y, z, turn, l, d, h, look, seed]`. */
export const itemOf = (row: unknown): Item | undefined => {
  if (!Array.isArray(row)) return undefined
  const [id, kind, x, y, z, turn, l, d, h, look, seed]: Array<unknown> = row
  const at = lookOf(look)
  return typeof id === 'number' &&
    typeof kind === 'string' &&
    typeof x === 'number' &&
    typeof y === 'number' &&
    typeof z === 'number' &&
    typeof turn === 'number' &&
    typeof l === 'number' &&
    typeof d === 'number' &&
    typeof h === 'number' &&
    at !== undefined &&
    typeof seed === 'number'
    ? { id, kind, x, y, z, turn, l, d, h, look: at, seed }
    : undefined
}

/** `[id, kind, pts, w, h, look, seed]`. */
export const wayOf = (row: unknown): Way | undefined => {
  if (!Array.isArray(row)) return undefined
  const [id, kind, pts, w, h, look, seed]: Array<unknown> = row
  const at = lookOf(look)
  const how = WAYS.find((k) => k === kind)
  return typeof id === 'number' &&
    how !== undefined &&
    isNumbers(pts) &&
    typeof w === 'number' &&
    typeof h === 'number' &&
    at !== undefined &&
    typeof seed === 'number'
    ? { id, kind: how, pts, w, h, look: at, seed }
    : undefined
}

export const isRound = (v: unknown): v is Round =>
  isRecord(v) &&
  Array.isArray(v['deck']) &&
  v['deck'].every((c) => Array.isArray(c) && typeof c[0] === 'string' && typeof c[1] === 'number') &&
  typeof v['score'] === 'number' &&
  typeof v['goal'] === 'number' &&
  typeof v['from'] === 'number' &&
  typeof v['packs'] === 'number' &&
  (v['offer'] === null || isStrings(v['offer'])) &&
  typeof v['over'] === 'boolean' &&
  typeof v['passed'] === 'boolean' &&
  isNumbers(v['linked']) &&
  typeof v['dice'] === 'number'

export { isStrings }
