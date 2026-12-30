import { must } from '../../core/must'
import { Data3DTexture, LinearFilter, RedFormat, Vector3 } from 'three'
import type { Part } from '../../core/part'
import type { Open } from '../kart/look'
import type { Level } from './base'
import type { Field } from './bot'
import type { Find } from './finder'
import { type Job, jobOf } from './job'
import type { Lit } from './lighter'
import type { Card, Order, Word } from './mapper'
import { revive, type Route } from './route'
import { keyOf, type Saved } from './saved'
import type { Setup, Track } from './tracks'
import { ROUNDS, Tuner } from './tune'
import type { Ask } from './tuner'

/* Gets a part ready to play on, with the heavy work in workers. All of it is kept here, by part, and never goes through React. */

interface GameMap extends Omit<Card, 'kind'> {
  /** There a moment after the card. */
  route: Promise<Route>
  /** How strong the aliens are here, and whether the bots are done finding out. */
  kind: number
  known: boolean
}
export interface Ready {
  part: Part
  maps: Array<GameMap>
  open: Open
  /** The lines between its faces, two corners each. */
  edges: Float32Array
  /** The title is on screen. */
  up: boolean
  /** The map somebody looks at: the bots try that one first. While somebody plays they leave the others alone. */
  wanted: Level
  playing: boolean
  /** Somebody who wants to know how strong the aliens turn out to be. */
  tell: (m: GameMap) => void
  /** How long things took, in ms. */
  notes: Record<string, number>
}
interface Making {
  promise: Promise<Ready>
  done: number
  tell: (done: number) => void
}
const made = new WeakMap<Part, Making>()

/** The roads found on parts that came with none, and how strong the bots found the aliens to be there. Forgotten when the rules of the game change. */
const KEY = 'arcade.line.roads'
const RULES = 3
/** What this game wrote under the key, as far as it can be told. */
const isRoads = (x: unknown): x is Record<string, Array<Saved>> => typeof x === 'object' && x !== null
const recall = (): Record<string, Array<Saved>> => {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return typeof raw === 'object' &&
      raw !== null &&
      'rules' in raw &&
      raw.rules === RULES &&
      'roads' in raw &&
      isRoads(raw.roads)
      ? raw.roads
      : {}
  } catch {
    return {}
  }
}
const remember = (key: string, roads: Array<Saved>) => {
  try {
    const { [key]: _, ...others } = recall()
    localStorage.setItem(
      KEY,
      JSON.stringify({ rules: RULES, roads: Object.fromEntries([...Object.entries(others).slice(-24), [key, roads]]) }),
    )
    // From when the roads were others.
    localStorage.removeItem('arcade.line.kinds')
  } catch {
    // Full or not allowed: it looks again next time.
  }
}

const nap = (ms: number) => new Promise((go) => setTimeout(go, ms))
const crew = () =>
  Array.from(
    { length: Math.max(1, Math.min(4, (navigator.hardwareConcurrency !== 0 ? navigator.hardwareConcurrency : 4) - 4)) },
    () => new Worker(new URL('./tuner.ts', import.meta.url), { type: 'module' }),
  )
/** Looks for roads with everything the processor has. */
const search = async (job: Job, searches: Array<[Setup, number]>, tell: (done: number) => void) => {
  const found: Array<Track> = []
  let [next, done] = [0, 0]
  await Promise.all(
    Array.from(
      {
        length: Math.min(
          searches.length,
          Math.max(2, (navigator.hardwareConcurrency !== 0 ? navigator.hardwareConcurrency : 4) - 2),
        ),
      },
      async () => {
        const w = new Worker(new URL('./finder.ts', import.meta.url), { type: 'module' })
        try {
          w.postMessage(job satisfies Find)
          while (next < searches.length) {
            const one = searches[next++]!
            found.push(
              ...(await new Promise<Array<Track>>((go, no) => {
                w.onmessage = (e: MessageEvent<Array<Track>>) => go(e.data)
                w.onerror = (e) => no(new Error(e.message))
                w.postMessage(one satisfies Find)
              })),
            )
            tell(++done / searches.length)
          }
        } finally {
          w.terminate()
        }
      },
    ),
  )
  return found
}
interface Task {
  map: GameMap
  field: Field
  tuner: Tuner
  sent: boolean
}
/** The bots play all maps, the one that is wanted first, a round at a time. */
const judge = async (tasks: Array<Task>, all: () => boolean, ready: Ready, done: (m: GameMap) => void) => {
  // First the picture: loading needs the processor more.
  while (!ready.up) {
    await nap(60)
  }
  const workers = crew()
  try {
    while (tasks.length !== 0 || !all()) {
      const task = tasks.find((t) => t.map.level === ready.wanted) ?? (ready.playing ? undefined : tasks[0])
      if (!task) {
        await nap(200)
        continue
      }
      const { map, field, tuner } = task
      if (!task.sent) {
        for (const w of workers) {
          w.postMessage({ level: map.level, field } satisfies Ask)
        }
      }
      task.sent = true
      const games = tuner.next()
      // One bot at a time while somebody plays: the picture needs the processor.
      const team = ready.playing ? workers.slice(0, 1) : workers
      const got = await Promise.all(
        team.map(
          (w, k) =>
            new Promise<Array<boolean>>((go, no) => {
              w.onmessage = (e: MessageEvent<Array<boolean>>) => go(e.data)
              w.onerror = no
              w.postMessage({ level: map.level, games: games.filter((_, i) => i % team.length === k) } satisfies Ask)
            }),
        ),
      )
      tuner.learn(
        games,
        games.map((_, i) => got[i % team.length]![Math.floor(i / team.length)]!),
      )
      map.kind = tuner.kind
      map.known = tuner.round >= ROUNDS
      ready.tell(map)
      if (!map.known) {
        continue
      }
      tasks.splice(tasks.indexOf(task), 1)
      done(map)
    }
  } finally {
    for (const w of workers) {
      w.terminate()
    }
  }
}

const make = async (part: Part, first: Level, tell: (done: number) => void): Promise<Ready> => {
  const t0 = performance.now()
  const notes: Ready['notes'] = {}
  const mark = (what: string) => (notes[what] ??= Math.round(performance.now() - t0))
  const job = jobOf(part)
  const lighter = new Worker(new URL('./lighter.ts', import.meta.url), { type: 'module' })
  const light = new Promise<Pick<Ready, 'open' | 'edges'>>((go, no) => {
    lighter.onerror = (e) => no(new Error(e.message))
    lighter.onmessage = ({ data }: MessageEvent<Lit>) => {
      const texture = new Data3DTexture(data.data, ...data.dim)
      texture.format = RedFormat
      texture.minFilter = texture.magFilter = LinearFilter
      texture.unpackAlignment = 1
      texture.needsUpdate = true
      mark('light')
      go({
        open: { texture, data: data.data, o: new Vector3(...data.o), size: new Vector3(...data.size) },
        edges: data.edges,
      })
    }
  })
  // Faces that the Toolpath API split for its own reasons are one face to look at.
  const face = new Int32Array(job.position.length / 9).fill(-1)
  for (const r of part.model.regions) {
    face.fill(r.splitOrigin, r.triangles.start, r.triangles.end)
  }
  lighter.postMessage({ ...job, face })
  const mapper = new Worker(new URL('./mapper.ts', import.meta.url), { type: 'module' })
  const routes = new Map<Level, (r: Route) => void>()
  const tasks: Array<Task> = []
  const key = keyOf(part)
  /** Only for parts that came with no roads of their own. */
  let mine: Array<Saved> | null = null
  let left = 9
  const maps = await new Promise<Array<GameMap>>((go, no) => {
    let list: Array<GameMap> = []
    const order = (o: Order) => mapper.postMessage(o)
    mapper.onerror = (e) => no(new Error(e.message || 'No room for a road on this part.'))
    mapper.onmessage = ({ data }: MessageEvent<Word>) => {
      if (data.type === 'ask') {
        tell(0.02)
        search(job, data.searches, (k) => tell(0.02 + k * 0.85)).then((tracks) => {
          mark('search')
          order({ tracks })
        }, no)
      } else if (data.type === 'found') {
        remember(key, (mine = data.roads))
      } else if (data.type === 'cards') {
        list = data.cards.map((c) => ({
          ...c,
          route: new Promise((done) => routes.set(c.level, done)),
          kind: c.kind ?? 0.85,
          known: !((c.kind ?? 0) === 0),
        }))
        left = list.length
        mark('cards')
        tell(0.95)
        go(list)
      } else if (data.type === 'map') {
        must(routes.get(data.dump.level))(revive(part, data.dump))
        mark(`map ${data.dump.level}`)
      } else {
        left--
        const map = must(list.find((m) => m.level === data.level))
        tasks.push({ map, field: data.field, tuner: new Tuner(map.level), sent: false })
      }
    }
    order({ job, roads: (mine = recall()[key] ?? null), first })
  })
  const ready: Ready = { part, maps, ...(await light), wanted: first, up: false, playing: false, tell: () => {}, notes }
  tell(1)
  const known = (m: GameMap) => {
    mark(`bots ${m.level}`)
    if (mine) {
      remember(key, (mine = mine.map((r) => (r.level === m.level ? { ...r, kind: +m.kind.toFixed(3) } : r))))
    }
  }
  left -= maps.filter((m) => m.known).length
  if (maps.some((m) => !m.known)) {
    judge(tasks, () => left <= 0, ready, known).catch((e: unknown) => console.warn('The bots are out:', e))
  }
  return ready
}
/** Starts once per part; asking again gives the same. */
export const prepare = (part: Part, first: Level, tell: (done: number) => void): Promise<Ready> => {
  let p = made.get(part)
  if (!p) {
    const p1: Making = {
      promise: nap(30).then(() => make(part, first, (done) => p1.tell((p1.done = done)))),
      done: 0,
      tell,
    }
    p1.promise.catch(() => made.delete(part))
    made.set(part, (p = p1))
  }
  p.tell = tell
  tell(p.done)
  return p.promise
}
