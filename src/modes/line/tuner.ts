import { must } from '../../core/must'
import type { Field } from './bot'
import { type Level, scopeOf } from './base'
import { type Game, won } from './tune'

/** Plays games of tune.ts beside the one on screen. */
export type Ask = { level: Level; field: Field } | { level: Level; games: Array<Game> }
const me = scopeOf<Ask, Array<boolean>>()
const fields = new Map<Level, Field>()
me.onmessage = ({ data }) => {
  if ('field' in data) {
    fields.set(data.level, data.field)
  } else {
    me.postMessage(data.games.map((g) => won(must(fields.get(data.level)), g)))
  }
}
