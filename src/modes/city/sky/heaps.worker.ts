/* Heaps up the clouds next to everything else. All of them are asked for in turn, those that are there from the start first. */
import { HEAPS, rough, SHEETS } from './heaps'

onmessage = (e: MessageEvent<{ sheet: boolean; i: number }>) => {
  const { sheet, i } = e.data
  const made = rough((sheet ? SHEETS : HEAPS)[i]!)
  postMessage({ sheet, i, made }, { transfer: [made.data.buffer, made.far.buffer] })
}
