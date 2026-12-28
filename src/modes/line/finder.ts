import { bodyOf, type Job } from './job'
import { explore, QUICK, type Setup, type Track } from './tracks'

/** Looks for roads on a part that nobody has seen before, one way up and one size at a time. */
export type Find = Job | [Setup, number]
const me = self as unknown as { onmessage: (e: MessageEvent<Find>) => void; postMessage: (x: Array<Track>) => void }
let part: ReturnType<typeof bodyOf>
me.onmessage = ({ data }) => {
  if (Array.isArray(data)) me.postMessage(explore(part, ...data, ...QUICK).tracks)
  else part = bodyOf(data)
}
