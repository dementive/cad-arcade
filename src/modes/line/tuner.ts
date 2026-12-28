import type { Field } from './bot'
import type { Level } from './base'
import { type Game, won } from './tune'

/** Plays games of tune.ts beside the one on screen. */
export type Ask = { level: Level; field: Field } | { level: Level; games: Array<Game> }
const me = self as unknown as { onmessage: (e: MessageEvent<Ask>) => void; postMessage: (x: Array<boolean>) => void }
const fields = new Map<Level, Field>()
me.onmessage = ({ data }) => {
  if ('field' in data) fields.set(data.level, data.field)
  else me.postMessage(data.games.map((g) => won(fields.get(data.level)!, g)))
}
