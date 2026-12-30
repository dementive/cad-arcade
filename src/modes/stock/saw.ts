// Cuts the part into a bar in a worker and returns the bar with whatever was dug in it before.
import type { Part } from '../../core/part'
import type { ShopFeature } from '../../core/shop'
import { type Saved, World } from './world'

/** What the saw is told of a feature: only what it needs, as plain data. */
export type SawFeature = Pick<
  ShopFeature,
  'type' | 'faces' | 'diameter' | 'depth' | 'gap' | 'radius' | 'angle' | 'wallLength' | 'area' | 'counterbore'
>
/** What the worker answers: that a cut is done, that it failed, or the bar. */
type Reply = { error: string } | { world: World; lines: Float32Array } | { cut: number }

/** A bar, and the lines of the part in it. */
export interface Bar {
  world: World
  lines: Float32Array
}
/** The bar for this part, with whatever was dug in it before. `cut` is called when the part has been cut. */
export const sawBar = (part: Part, saved: Saved | null, cut: () => void) => {
  const worker = new Worker(new URL('./saw.worker.ts', import.meta.url), { type: 'module' })
  const made = new Promise<Bar>((done, fail) => {
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if ('error' in data) {
        fail(new Error(data.error))
      } else if ('world' in data) {
        // It arrives as plain data.
        Object.setPrototypeOf(data.world, World.prototype)
        done({ world: data.world, lines: data.lines })
      } else {
        cut()
      }
    }
    worker.onerror = (e) => fail(new Error(e.message || 'The saw stopped.'))
    // Only what it needs, as plain data.
    const main = part.shop?.main.map((f): SawFeature => ({
      type: f.type,
      faces: f.faces,
      diameter: f.diameter,
      depth: f.depth,
      gap: f.gap,
      radius: f.radius,
      angle: f.angle,
      wallLength: f.wallLength,
      area: f.area,
      counterbore: f.counterbore,
    }))
    worker.postMessage({
      part: {
        id: part.id,
        name: part.name,
        scale: part.scale,
        model: { regions: part.model.regions.map((r) => ({ triangles: r.triangles })) },
        shop: main && { main, of: [] },
      },
      position: part.geometry.getAttribute('position').array,
      saved,
    })
  })
  return { made: made.finally(() => worker.terminate()), stop: () => worker.terminate() }
}
