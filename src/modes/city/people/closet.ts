import { keysOf, must } from '../../../core/must'
import { TOUCH } from '../../../core/phone'
import { compose, cut, type Cutout, type Palette, rgb, type Shape, SLOTS } from './figure'
import type { Order } from './loom.worker'

/*
 * Everything anybody wears, made once and kept. Workers cut the pieces; who asks gets them when they are all there. A piece is named by what it looks like, so a second person in
 * the same trousers waits for nothing.
 */

const store = new Map<string, Cutout>()
const waits = new Map<string, Array<() => void>>()
interface Job {
  name: string
  order: Order
  soon: number
}
const jobs: Array<Job> = []
const hands: Array<{ w: Worker; busy: Job | null }> = []
let n = 0
/** How many at a time: more when somebody waits for it, one when it is only for later. Whoever plays needs the machine too. */
const HANDS = Math.min(
  TOUCH ? 1 : 3,
  Math.max(1, Math.floor((typeof navigator === 'undefined' ? 4 : navigator.hardwareConcurrency) / 2) - 1),
)
const most = (soon: number) => (soon >= 3 ? HANDS : soon >= 1.5 ? Math.min(2, HANDS) : 1)
const hire = () => {
  const h = {
    w: new Worker(new URL('./loom.worker.ts', import.meta.url), { type: 'module' }),
    busy: null as Job | null,
  }
  h.w.onmessage = ({ data }: MessageEvent<{ id: number; m: Cutout }>) => {
    const { name } = must(h.busy, 'busy')
    h.busy = null
    store.set(name, data.m)
    const l = waits.get(name)
    waits.delete(name)
    next()
    l?.forEach((f) => f())
  }
  hands.push(h)
  return h
}
const next = () => {
  while (jobs.length !== 0) {
    let best = 0
    for (let i = 1; i < jobs.length; i++) {
      if (jobs[i]!.soon > jobs[best]!.soon) {
        best = i
      }
    }
    if (hands.filter((o) => o.busy).length >= most(jobs[best]!.soon)) {
      return
    }
    const h = hands.find((o) => !o.busy) ?? hire()
    const job = jobs.splice(best, 1)[0]!
    h.busy = job
    h.w.postMessage(job.order)
  }
}
const lists = new Map<string, Array<string>>()
/** The names of all pieces somebody is made of. */
const keys = (s: Shape) => {
  const k = JSON.stringify(s)
  let l = lists.get(k)
  if (!l) {
    lists.set(k, (l = compose(s).map((p) => p.key)))
  }
  return l
}
const named = (key: string, rough: number) => `${rough}|${key}`
/** Is all of it there? */
export const ready = (s: Shape, rough = 0) => keys(s).every((k) => store.has(named(k, rough)))
/** Has it made, `soon` before what is less urgent, and says when all of it is there. */
export const order = (shape: Shape, rough: number | ((key: string) => number) = 0, soon = 1, then?: () => void) => {
  let left = 1
  const done = () => {
    if (--left === 0) {
      then?.()
    }
  }
  for (const key of keys(shape)) {
    const r = typeof rough === 'number' ? rough : rough(key)
    const name = named(key, r)
    if (r < 0 || store.has(name)) {
      continue
    }
    left++
    const l = waits.get(name)
    if (l) {
      l.push(done)
      const j = jobs.find((q) => q.name === name)
      if (j && j.soon < soon) {
        j.soon = soon
      }
      continue
    }
    waits.set(name, [done])
    jobs.push({ name, soon, order: { id: n++, shape, key, rough: r } })
  }
  next()
  done()
}
/** All the pieces of somebody; made here and now if need be. `rough` may differ from piece to piece, and what is below 0 is left out. */
export const pieces = (shape: Shape, rough: number | ((key: string) => number) = 0): Array<Cutout> => {
  let l: ReturnType<typeof compose> | null = null
  return keys(shape).flatMap((k) => {
    const r = typeof rough === 'number' ? rough : rough(k)
    if (r < 0) {
      return []
    }
    const name = named(k, r)
    let m = store.get(name)
    if (!m) {
      store.set(name, (m = cut(shape.sort, must((l ??= compose(shape)).find((p) => p.key === k)), r)))
    }
    return [m]
  })
}
export type Made = Cutout
/** Several pieces as one. */
export const join = (l: Array<Cutout>): Made => {
  const [N, I] = [l.reduce((s, m) => s + m.p.length / 3, 0), l.reduce((s, m) => s + m.i.length, 0)]
  const m: Made = {
    p: new Float32Array(N * 3),
    n: new Int8Array(N * 4),
    tone: new Uint8Array(N * 4),
    stuff: new Uint8Array(N * 4),
    flow: new Float32Array(N * 3),
    ids: new Uint8Array(N * 4),
    ws: new Uint8Array(N * 4),
    i: new Uint32Array(I),
  }
  let [v, e] = [0, 0]
  for (const o of l) {
    m.p.set(o.p, v * 3)
    m.flow.set(o.flow, v * 3)
    m.n.set(o.n, v * 4)
    m.tone.set(o.tone, v * 4)
    m.stuff.set(o.stuff, v * 4)
    m.ids.set(o.ids, v * 4)
    m.ws.set(o.ws, v * 4)
    for (let i = 0; i < o.i.length; i++) {
      m.i[e + i] = o.i[i]! + v
    }
    v += o.p.length / 3
    e += o.i.length
  }
  return m
}
const names = keysOf(SLOTS)
/** The colors of somebody, put on. */
export const dye = (m: Made, c: Palette): Float32Array => {
  const ink = names.map((s): [number, number, number] => (s === 'white' ? [1, 1, 1] : rgb(c[s])))
  const N = m.tone.length / 4
  const o = new Float32Array(N * 3)
  for (let i = 0; i < N; i++) {
    const q = ink[m.tone[i * 4 + 3]!]!
    for (let k = 0; k < 3; k++) {
      o[i * 3 + k] = (m.tone[i * 4 + k]! / 159.375) * q[k]!
    }
  }
  return o
}
