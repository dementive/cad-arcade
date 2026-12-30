// Starts the map cutting in a worker and leaves the result in `live`.
import type { Part } from '../../core/part'
import { boardOf } from './board'
import { live } from './live'
import { openMap } from './map'
import type { Answer, Order } from './map.worker'

/** Cuts the part up next door, so the page stays awake, and leaves the result in `live`. */
export const prepare = (part: Part, step: (what: string, done: number) => void) => {
  const worker = new Worker(new URL('./map.worker.ts', import.meta.url), { type: 'module' })
  const ready = new Promise<void>((resolve, reject) => {
    worker.onerror = (e) => reject(new Error(e.message || 'The part could not be cut up'))
    worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      if ('step' in data) {
        step(data.step, data.done)
        return
      }
      worker.terminate()
      if ('error' in data) {
        reject(new Error(data.error))
        return
      }
      const map = openMap(part, data.map)
      const { board, groups } = boardOf(map)
      Object.assign(live, { map, board, groups })
      resolve()
    }
  })
  const position = new Float32Array(part.geometry.getAttribute('position').array)
  const normal = new Float32Array(part.geometry.getAttribute('normal').array)
  const order: Order = {
    position,
    normal,
    scale: part.scale,
    regions: part.model.regions.map((r) => ({ triangles: { start: r.triangles.start, end: r.triangles.end } })),
  }
  worker.postMessage(order, [position.buffer, normal.buffer])
  return { ready, stop: () => worker.terminate() }
}
