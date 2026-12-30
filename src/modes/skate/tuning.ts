import { isRecord, must } from '../../core/must'
import { compile, DEFAULT_PRESET, KNOBS, type KnobName, NAMES, PRESETS, readTune, type Tune } from './tune'

/** The tune being played, kept in this browser. The sim and camera hold on to `feel`, so a change is felt at once. */
const KEY = 'skate-tune'
/** One more than last time whenever the default feel gets better: everybody starts from it again. */
const ROUND = 2
interface Saved {
  round?: number
  /** What it started from: a preset, or one of your own. */
  from: string
  tune: Tune
  mine: Record<string, Tune>
}
const free = (mine: Saved['mine']) => {
  let n = 1
  while (mine[`Mine ${n}`]) {
    n++
  }
  return `Mine ${n}`
}
const read = (): Saved => {
  const fresh: Saved = { from: DEFAULT_PRESET, tune: { ...PRESETS[DEFAULT_PRESET] }, mine: {} }
  try {
    const s: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (!isRecord(s)) {
      return fresh
    }
    const named: Record<string, Tune> = PRESETS
    const mine: Record<string, Tune> = Object.fromEntries(
      Object.entries(isRecord(s.mine) ? s.mine : {}).map(([n, t]) => [n, readTune(t)]),
    )
    const from = typeof s.from === 'string' ? s.from : ''
    const base = named[from] ?? mine[from]
    if (s.round !== ROUND) {
      // What was moved by hand is still there, one click away.
      if (base && isRecord(s.tune) && Object.keys(s.tune).length !== 0) {
        mine[free(mine)] = readTune(s.tune, base)
      }
      return { ...fresh, mine }
    }
    // Only what differs from its preset was kept, so a preset can still get better underneath.
    return base ? { from, tune: readTune(s.tune, base), mine } : { ...fresh, mine }
  } catch {
    return fresh
  }
}
let now = read()
export const feel = compile(now.tune)
const listeners = new Set<() => void>()
const change = (next: Partial<Saved>) => {
  now = { ...now, ...next }
  compile(now.tune, feel)
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ ...now, round: ROUND, tune: Object.fromEntries(changed().map((n) => [n, now.tune[n]])) }),
    )
  } catch {
    // Not kept, then.
  }
  for (const l of listeners) {
    l()
  }
}

export const tuning = () => now
export const watchTuning = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
export const presets = (): Record<string, Tune> => ({ ...PRESETS, ...now.mine })
const base = () => must(presets()[now.from], 'preset')
/** What has been moved since. */
export const changed = () => NAMES.filter((n) => now.tune[n] !== base()[n])
export const setKnob = (name: KnobName, value: number) => {
  const { min, max } = KNOBS[name]
  change({ tune: { ...now.tune, [name]: Math.min(max, Math.max(min, value)) } })
}
export const resetKnob = (name: KnobName) => setKnob(name, base()[name])
export const pickPreset = (name: string) => change({ from: name, tune: { ...must(presets()[name], 'preset') } })
export const resetTune = () => pickPreset(now.from)
export const keepMine = () => {
  const name = free(now.mine)
  change({ mine: { ...now.mine, [name]: now.tune }, from: name })
}
export const dropMine = (name: string) => {
  const { [name]: _dropped, ...mine } = now.mine
  change({ mine, from: DEFAULT_PRESET, tune: { ...PRESETS[DEFAULT_PRESET] } })
}
/** For pasting to somebody, or to `scripts/skate-check.mjs`. */
export const tuneJson = () => {
  const round = (x: number) => +x.toPrecision(6)
  return JSON.stringify(
    { from: now.from, changed: changed(), tune: Object.fromEntries(NAMES.map((n) => [n, round(now.tune[n])])) },
    null,
    1,
  )
}
