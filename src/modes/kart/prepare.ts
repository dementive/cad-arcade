// Does the slow work before a race (the track, the light and the camera rails) in small slices so the page stays awake.
import { must } from '../../core/must'
import type { Part } from '../../core/part'
import { makeRail, type Rail, RIGS } from './camera'
import type { CoursePlan } from './courses'
import { findRounds } from '../../core/rounds'
import { type Label, makeLabels } from './features'
import { makeOpen, type Open } from './look'
import { withMore } from './props'
import { slabGeometry } from './road'
import type { Ready } from './scene'
import { buildTrack } from './track'

/** Hands control back to the page when a slice of work has taken long enough. */
export const breather = (slice = 24) => {
  let last = performance.now()
  return async () => {
    if (performance.now() - last < slice) {
      return
    }
    await new Promise((done) => setTimeout(done, slice < 10 ? 12 : 0))
    last = performance.now()
  }
}
const now = () => new Promise((done) => setTimeout(done, 20))

const labels = new WeakMap<Part, Array<Label>>()

const opens = new WeakMap<Part, Map<number, Promise<Open>>>()
/** The light around the part, once for each height of the bench. */
export const measureLight = (part: Part, bench: number) => {
  const known = opens.get(part) ?? new Map<number, Promise<Open>>()
  opens.set(part, known)
  const open = known.get(bench) ?? makeOpen(part, bench, breather())
  known.set(bench, open)
  return open
}

export const prepare = async (part: Part, plan: CoursePlan, say: (text: string) => void): Promise<Ready> => {
  const pause = breather()
  const t0 = performance.now()
  const log: Array<string> = []
  const mark = (what: string) => log.push(`${what} ${Math.round(performance.now() - t0)}`)
  say('Marking out the road')
  await now()
  const track = buildTrack(part, plan)
  mark('track')
  say('Measuring the light')
  await now()
  const open = await measureLight(part, plan.bench)
  if (!labels.has(part)) {
    labels.set(part, makeLabels(part, findRounds(part)))
  }
  mark('light')
  say('Placing the cameras')
  await now()
  // Bridges and loops hide a kart as well as walls do.
  const blockers = withMore(track.world, [slabGeometry(track.paths)])
  const far: Array<Rail> = []
  const close: Array<Rail> = []
  for (const p of track.paths) {
    far.push(await makeRail(blockers, p, RIGS.far, pause))
  }
  mark('cameras')
  const share = (r: Array<{ hidden: number; close: number }>) =>
    r.map((x) => `${(x.hidden * 100).toFixed(1)}/${(x.close * 100).toFixed(1)}`).join(' ')
  Object.assign(window, { __prepare: `${log.join(', ')} hidden/tight % far ${share(far)} close ${share(close)}` })
  // The closer camera can wait: nobody sees it before the race.
  void (async () => {
    const calm = breather(7)
    for (const p of track.paths) {
      close.push(await makeRail(blockers, p, RIGS.close, calm))
    }
  })()
  return { part, track, open, far, close, labels: must(labels.get(part)) }
}
