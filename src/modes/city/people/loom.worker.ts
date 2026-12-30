import { must } from '../../../core/must'
import { compose, cut, type Cutout, type Piece, type Shape } from './figure'

/*
 * Makes one piece at a time, of a person it is told about once. What has been cut stays in the browser, so that the next visit only has to fetch it; when anything in this folder
 * changes, all of it is cut anew.
 */

export interface Order {
  id: number
  shape: Shape
  key: string
  rough: number
}
const known = new Map<string, Array<Piece>>()
const text = Object.values(
  import.meta.glob<string>(
    [
      './clay.ts',
      './frame.ts',
      './body.ts',
      './head.ts',
      './hair.ts',
      './hats.ts',
      './wire.ts',
      './wear.ts',
      './figure.ts',
      './rig.ts',
    ],
    { query: '?raw', import: 'default', eager: true },
  ),
).join()
let sum = 5381
for (let i = 0; i < text.length; i++) {
  sum = (Math.imul(sum, 33) ^ text.charCodeAt(i)) >>> 0
}
/** The chest things are kept in, or null where there is none (a private window, say). */
const chest = new Promise<IDBDatabase | null>((done) => {
  try {
    const q = indexedDB.open('tiny-city-people', 1)
    q.onupgradeneeded = () => {
      q.result.createObjectStore('cut')
    }
    q.onerror = q.onblocked = () => done(null)
    q.onsuccess = () => {
      const db = q.result
      const t = db.transaction('cut', 'readwrite')
      const s = t.objectStore('cut')
      const v = s.get('version')
      v.onsuccess = () => {
        if (v.result !== sum) {
          s.clear()
          s.put(sum, 'version')
        }
      }
      t.oncomplete = () => done(db)
      t.onerror = t.onabort = () => done(null)
    }
  } catch {
    done(null)
  }
})
/** Whatever the browser kept is only used when it still looks like a cutout. */
const isCutout = (x: unknown): x is Cutout =>
  typeof x === 'object' &&
  x !== null &&
  'p' in x &&
  x.p instanceof Float32Array &&
  'n' in x &&
  x.n instanceof Int8Array &&
  'tone' in x &&
  x.tone instanceof Uint8Array &&
  'stuff' in x &&
  x.stuff instanceof Uint8Array &&
  'flow' in x &&
  x.flow instanceof Float32Array &&
  'ids' in x &&
  x.ids instanceof Uint8Array &&
  'ws' in x &&
  x.ws instanceof Uint8Array &&
  'i' in x &&
  x.i instanceof Uint32Array
const fetched = (db: IDBDatabase | null, k: string) =>
  new Promise<Cutout | undefined>((done) => {
    if (!db) {
      done(undefined)
      return
    }
    try {
      const q = db.transaction('cut').objectStore('cut').get(k)
      q.onsuccess = () => {
        const found: unknown = q.result
        done(isCutout(found) ? found : undefined)
      }
      q.onerror = () => done(undefined)
    } catch {
      done(undefined)
    }
  })
self.onmessage = async ({ data }: MessageEvent<Order>) => {
  const db = await chest
  const kept = `${data.rough}|${data.key}`
  let m = await fetched(db, kept)
  if (!m) {
    const name = JSON.stringify(data.shape)
    let l = known.get(name)
    if (!l) {
      if (known.size > 6) {
        known.clear()
      }
      known.set(name, (l = compose(data.shape)))
    }
    m = cut(data.shape.sort, must(l.find((p) => p.key === data.key)), data.rough)
    try {
      db?.transaction('cut', 'readwrite').objectStore('cut').put(m, kept)
    } catch {
      /* Full, or gone: then it is cut again the next time. */
    }
  }
  self.postMessage(
    { id: data.id, m },
    {
      transfer: [m.p, m.n, m.tone, m.stuff, m.flow, m.ids, m.ws, m.i].flatMap((a) =>
        a.buffer instanceof ArrayBuffer ? [a.buffer] : [],
      ),
    },
  )
}
