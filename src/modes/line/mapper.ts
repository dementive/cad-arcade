import { type Level, STEP } from './base'
import type { Field } from './bot'
import { bodyOf, type Job } from './job'
import { lay, settle } from './lay'
import known from './roads.json'
import { type Dump, pack } from './route'
import { keyOf, ownOf, type Saved } from './saved'
import { finish } from './shell'
import { maps, quick, type Setup, type Track } from './tracks'

/** Lays the roads of a part, away from the picture. First what they look like, then each with all it needs. */
export interface Card {
  level: Level
  name: string
  u: number
  up: Array<number>
  p: Float32Array
  n: Float32Array
  dir: Array<number>
  /** How strong the aliens are, if that is known. */ kind?: number
}
export type Word =
  /** Nobody has looked for roads on this part yet: these searches have to be done. */
  | { type: 'ask'; searches: Array<[Setup, number]> }
  | { type: 'found'; roads: Array<Saved> }
  | { type: 'cards'; cards: Array<Card> }
  | { type: 'map'; dump: Dump }
  | { type: 'field'; level: Level; field: Field }
/** First a part, with the roads this browser remembers and the map that is wanted first; then what the search found, if one was asked for. */
export type Order = { job: Job; roads: Array<Saved> | null; first: Level } | { tracks: Array<Track> }

const me = self as unknown as {
  onmessage: (e: MessageEvent<Order>) => void
  postMessage: (x: Word) => void
  close: () => void
}
let part: ReturnType<typeof bodyOf>
let first: Level = 'medium'
me.onmessage = ({ data }) => {
  if ('tracks' in data) {
    const roads = maps(data.tracks, part.name).map((t) => settle(part, t))
    if (!roads.length) throw new Error('No room for a road on this part.')
    me.postMessage({ type: 'found', roads })
    return show(roads)
  }
  part = bodyOf(data.job)
  first = data.first
  const roads = [(known as unknown as Record<string, Array<Saved>>)[keyOf(part)], data.roads]
    .map((r) => ownOf(part, r))
    .find((r) => r.length)
  if (roads) show(roads)
  else me.postMessage({ type: 'ask', searches: quick(part) })
}
const show = (roads: Array<Saved>) => {
  const all = roads.map((r) => ({ kind: r.kind, plan: lay(part, r) }))
  me.postMessage({
    type: 'cards',
    cards: all.map(({ kind, plan: m }) => ({
      level: m.level,
      name: m.name,
      u: m.u,
      up: m.up.toArray(),
      p: pack(m.p),
      n: pack(m.n),
      dir: m.views[0].dir.toArray(),
      kind,
    })),
  })
  // The one that is wanted first, down to how hard it is.
  all.sort((a, b) => Number(b.plan.level === first) - Number(a.plan.level === first))
  for (const { kind, plan } of all) {
    const { dump, field } = finish(part, plan)
    me.postMessage({ type: 'map', dump })
    if (kind) continue
    const spots = field().map(({ p, high, dist, air }) => ({ p: { x: p.x, y: p.y, z: p.z }, high, dist, air }))
    me.postMessage({
      type: 'field',
      level: plan.level,
      field: { u: plan.u, count: plan.c.length, length: plan.c.length * STEP, spots },
    })
  }
  me.close()
}
