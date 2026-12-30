// Tries out courses for a part, one for each number it is sent, away from the page.
import { type PackedPart, unpackPart } from '../../core/parcel'
import type { Part } from '../../core/part'
import { type Draft, type Ground, attempt, survey } from './generate'

export type Task = { part: PackedPart; seed: number } | { attempt: number }
export type Result = { attempt: number; draft: Draft | null } | { error: string }

const pause = () => Promise.resolve()
let site: Promise<{ part: Part; seed: number; ground: Ground }> | null = null

self.onmessage = async ({ data }: MessageEvent<Task>) => {
  try {
    if ('part' in data) {
      const part = unpackPart(data.part)
      site = survey(part, pause).then((ground) => ({ part, seed: data.seed, ground }))
      return
    }
    if (site) {
      const { part, seed, ground } = await site
      const draft = await attempt(part, ground, seed, data.attempt, pause)
      self.postMessage({ attempt: data.attempt, draft } satisfies Result)
    }
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : String(e) } satisfies Result)
  }
}
