import { Matrix4, Vector3 } from 'three'
import type { Body, Level } from './base'
import type { Path } from './built'
import type { Setup } from './tracks'

/* A road in a few letters: known parts have theirs in roads.json, and what was found on others stays in the browser. */

export interface Saved {
  level: Level
  name: string
  setup: Setup
  u: number
  /** Where a shaft is true to size. */
  r?: number
  /** How strong the aliens are here, as the bots found out. */
  kind?: number
  /** Three corners of the mesh, each with its place when the road was found: somebody may have tipped the part since. */
  mark: Array<number>
  /** Towards the camera, for both views. */
  dirs: [Array<number>, Array<number>]
  /** Middle of the part when it was found, and the way from there. */
  o: [number, number, number]
  x: string
  y: string
  z: string
  falls: Array<[number, number, number]>
  bored: Array<[number, number]>
}

/** Steps to the u. */
const FINE = 64
/** Roads are smooth, so how much each step differs from the one before is a small number: one letter. */
const write = (a: Array<number>, o: number, u: number) => {
  let [last, way, s] = [0, 0, '']
  for (const v of a) {
    const q = Math.round(((v - o) / u) * FINE)
    const d = q - last - way
    if (Math.abs(d) < 28) {
      s += String.fromCharCode(d + 63)
    } else {
      s += `~${(d + 300000).toString(36).padStart(4, '0')}`
    }
    way = q - last
    last = q
  }
  return s
}
const read = (s: string, o: number, u: number) => {
  const out: Array<number> = []
  let [last, way] = [0, 0]
  for (let i = 0; i < s.length; i++) {
    let d: number
    if (s[i] === '~') {
      d = parseInt(s.slice(i + 1, i + 5), 36) - 300000
      i += 4
    } else {
      d = s.charCodeAt(i) - 63
    }
    way += d
    last += way
    out.push(o + (last / FINE) * u)
  }
  return out
}

/** Roads belong to a mesh, whatever the file is called and whichever way up somebody has put it. */
export const keyOf = (part: Body) =>
  `${part.geometry.getAttribute('position').count / 3}/${part.size
    .toArray()
    .sort((a, b) => a - b)
    .map((x) => x.toFixed(1))
    .join('/')}`
const corner = (part: Body, i: number) => new Vector3().fromBufferAttribute(part.geometry.getAttribute('position'), i)
export const markOf = (part: Body) => {
  const at = part.geometry.getAttribute('position')
  /** The corner that is the most of something. */
  const most = (f: (v: Vector3) => number) => {
    let [best, top] = [0, -1]
    const v = new Vector3()
    for (let i = 0; i < at.count; i++) {
      const x = f(v.fromBufferAttribute(at, i))
      if (x > top + 1e-3) {
        ;[best, top] = [i, x]
      }
    }
    return best
  }
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
  const i = most((v) => v.distanceToSquared(part.center))
  a.copy(corner(part, i))
  const j = most((v) => v.distanceToSquared(a))
  b.copy(corner(part, j)).sub(a).normalize()
  const k = most((v) => c.copy(v).sub(a).cross(b).lengthSq())
  return [i, j, k].flatMap((n) => [
    n,
    ...corner(part, n)
      .toArray()
      .map((x) => +x.toFixed(3)),
  ])
}
/** From where the part was to where it is, or null if this is another part. */
export const turnOf = (part: Body, mark: Array<number>): Matrix4 | null => {
  if (mark.length !== 12 || Math.max(mark[0]!, mark[4]!, mark[8]!) >= part.geometry.getAttribute('position').count) {
    return null
  }
  const frame = ([a, b, c]: [Vector3, Vector3, Vector3]) => {
    const x = b.clone().sub(a).normalize()
    const z = x.clone().cross(c.clone().sub(a)).normalize()
    return new Matrix4().makeBasis(x, z.clone().cross(x), z).setPosition(a)
  }
  const now: [Vector3, Vector3, Vector3] = [corner(part, mark[0]!), corner(part, mark[4]!), corner(part, mark[8]!)]
  const then: [Vector3, Vector3, Vector3] = [
    new Vector3(mark[1], mark[2], mark[3]),
    new Vector3(mark[5], mark[6], mark[7]),
    new Vector3(mark[9], mark[10], mark[11]),
  ]
  if (
    (
      [
        [0, 1],
        [1, 2],
        [2, 0],
      ] as const
    ).some(([i, j]) => Math.abs(now[i].distanceTo(now[j]) - then[i].distanceTo(then[j])) > 0.05)
  ) {
    return null
  }
  return frame(now).multiply(frame(then).invert())
}
/** Which of these roads were found on this part: as it lies there, or tipped. */
export const ownOf = (part: Body, roads?: Array<Saved> | null): Array<Saved> => {
  const known = (roads ?? []).filter((s) => Array.isArray(s.mark))
  const mark = markOf(part).join(',')
  const own = known.find((s) => s.mark.join(',') === mark) ?? known.find((s) => turnOf(part, s.mark))
  return own ? known.filter((s) => s.mark.join(',') === own.mark.join(',')) : []
}
export const pack = (t: Omit<Saved, 'o' | 'x' | 'y' | 'z' | 'falls' | 'bored'>, path: Path): Saved => {
  const o: Saved['o'] = [+path.x[0]!.toFixed(3), +path.y[0]!.toFixed(3), +path.z[0]!.toFixed(3)]
  const falls: Saved['falls'] = []
  path.w.forEach((w, i) => {
    if (!Number.isFinite(w)) {
      return
    }
    const last = falls[falls.length - 1]
    if (last?.[1] === i - 1 && Math.abs(last[2] - w) < 1e-3) {
      last[1] = i
    } else {
      falls.push([i, i, +w.toFixed(4)])
    }
  })
  return {
    ...t,
    o,
    x: write(path.x, o[0], t.u),
    y: write(path.y, o[1], t.u),
    z: write(path.z, o[2], t.u),
    falls,
    bored: path.bored,
  }
}
export const unpack = (s: Saved): Path => {
  const x = read(s.x, s.o[0], s.u)
  const w = x.map(() => NaN)
  for (const [from, to, a] of s.falls) {
    w.fill(a, from, to + 1)
  }
  return { x, y: read(s.y, s.o[1], s.u), z: read(s.z, s.o[2], s.u), w, bored: s.bored }
}
