/* Grows trees off the main thread: the kinds that are asked for, or all of them. */
import type { KindName } from './kinds'
import { Nursery } from './nursery'

/** Told which kinds are wanted, as soon as anybody knows; told `null`, it hands over everything. */
const nursery = new Nursery()
self.onmessage = ({ data }: MessageEvent<Array<KindName> | null>) => {
  if (data) {
    const run = nursery.raise(data)
    for (let step = run.next(); step.done !== true; step = run.next()) {
      // Everything is raised in these steps.
    }
    return
  }
  const stock = nursery.pack()
  self.postMessage(stock, {
    transfer: [stock.plants.buffer, stock.bark.buffer, stock.leaves.color.buffer, stock.leaves.lie.buffer],
  })
}
