import { DataTexture, LinearFilter, RGBAFormat, UnsignedByteType } from 'three'
import { edt, type P2 } from '../streets/grid'
import type { Steps } from '../plan/pace'

/** What the water knows of its banks, seen from above. r: how far off the nearest is (below 0 it is ashore), measured to the line itself, so that the edge is as smooth as the line. g: whether that is a wall or a beach. b: the same distance, coarser and much further. */
export interface Shore {
  uShore: { value: DataTexture }
  uShoreBox: { value: [number, number, number, number] }
}
export interface Banked {
  loops: Array<Array<P2>>
  wide?: Array<Array<P2>> | undefined
}

/** How far out b reaches. */
export const OFFING = 24

export function* shoreMap(waters: Array<Banked>): Steps<Shore> {
  const all: Array<P2> = waters.flatMap((w) => w.loops.flat())
  const [x0, x1, y0, y1] = [
    Math.min(...all.map((p) => p[0])) - 1,
    Math.max(...all.map((p) => p[0])) + 1,
    Math.min(...all.map((p) => p[1])) - 1,
    Math.max(...all.map((p) => p[1])) + 1,
  ]
  const c = Math.max(0.16, Math.max(x1 - x0, y1 - y0) / 900)
  const [nx, ny] = [Math.ceil((x1 - x0) / c), Math.ceil((y1 - y0) / c)]
  const wet = new Uint8Array(nx * ny)
  const wall = new Uint8Array(nx * ny)
  const near = new Float32Array(nx * ny).fill(9)
  const reach = 0.9
  // Even-odd within one water, a row at a time. One lake above another is still water in both.
  for (const { loops, wide } of waters) {
    yield
    const hard = wide ? 0 : 255
    for (let j = 0; j < ny; j++) {
      if (j % 64 === 63) {
        yield
      }
      const y = y0 + (j + 0.5) * c
      const cuts: Array<number> = []
      for (const l of loops) {
        for (let i = 0; i < l.length; i++) {
          const [ax, ay] = l[i]!
          const [bx, by] = l[(i + 1) % l.length]!
          if (ay > y !== by > y) {
            cuts.push(ax + ((y - ay) / (by - ay)) * (bx - ax))
          }
        }
      }
      cuts.sort((a, b) => a - b)
      // What it is made of goes on a little way ashore, or the edge itself would be half and half.
      for (let q = 0; q + 1 < cuts.length; q += 2) {
        for (
          let i = Math.max(0, Math.ceil((cuts[q]! - x0) / c - 0.5) - 3);
          i < Math.min(nx, (cuts[q + 1]! - x0) / c + 2.5);
          i++
        ) {
          const n = i + nx * j
          const at = x0 + (i + 0.5) * c
          if (at >= cuts[q]! && at < cuts[q + 1]!) {
            wet[n] = 1
          }
          wall[n] = hard
        }
      }
    }
    for (const l of loops) {
      for (let q = 0; q < l.length; q++) {
        if (q % 200 === 199) {
          yield
        }
        const [ax, ay] = l[q]!
        const [bx, by] = l[(q + 1) % l.length]!
        const [dx, dy] = [bx - ax, by - ay]
        const long = dx * dx + dy * dy !== 0 ? dx * dx + dy * dy : 1e-9
        for (
          let j = Math.max(0, Math.floor((Math.min(ay, by) - reach - y0) / c));
          j < Math.min(ny, (Math.max(ay, by) + reach - y0) / c);
          j++
        ) {
          for (
            let i = Math.max(0, Math.floor((Math.min(ax, bx) - reach - x0) / c));
            i < Math.min(nx, (Math.max(ax, bx) + reach - x0) / c);
            i++
          ) {
            const [x, y] = [x0 + (i + 0.5) * c - ax, y0 + (j + 0.5) * c - ay]
            const t = Math.min(1, Math.max(0, (x * dx + y * dy) / long))
            const e = Math.hypot(x - t * dx, y - t * dy)
            if (e < near[i + nx * j]!) {
              near[i + nx * j] = e
            }
          }
        }
      }
    }
  }
  yield
  const d = edt(wet, nx, ny)
  yield
  const data = new Uint8Array(nx * ny * 4)
  // A line in the middle of the water is the bank of some other one, on another floor.
  for (let i = 0; i < wet.length; i++) {
    const v =
      (wet[i] ?? 0) !== 0 ? (near[i]! > reach || d[i]! * c > near[i]! + 2 * c ? d[i]! * c : near[i]!) : -near[i]!
    data[i * 4] = Math.max(0, Math.min(255, 50 + 50 * v))
    data[i * 4 + 1] = wall[i]!
    data[i * 4 + 2] = Math.max(0, Math.min(255, (v / OFFING) * 255))
    data[i * 4 + 3] = 255
  }
  const t = new DataTexture(data, nx, ny, RGBAFormat, UnsignedByteType)
  t.minFilter = t.magFilter = LinearFilter
  t.needsUpdate = true
  return { uShore: { value: t }, uShoreBox: { value: [x0, y0, nx * c, ny * c] } }
}

/** The place furthest from every bank, near enough, and how far that is. */
export const middle = (loops: Array<Array<P2>>): [number, number, number] => {
  const all = loops.flat()
  const [x0, x1, y0, y1] = [
    Math.min(...all.map((p) => p[0])),
    Math.max(...all.map((p) => p[0])),
    Math.min(...all.map((p) => p[1])),
    Math.max(...all.map((p) => p[1])),
  ]
  const few = loops.map((l) => l.filter((_, i) => i % Math.ceil(l.length / 160) === 0))
  const room = (x: number, y: number) => {
    let [d, wet] = [1e9, false]
    for (const l of few) {
      for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
        const [[ax, ay], [bx, by]] = [l[j]!, l[i]!]
        const [dx, dy] = [bx - ax, by - ay]
        const t = Math.min(
          1,
          Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy !== 0 ? dx * dx + dy * dy : 1)),
        )
        d = Math.min(d, Math.hypot(x - ax - t * dx, y - ay - t * dy))
        if (ay > y !== by > y && x < ax + ((y - ay) / dy) * dx) {
          wet = !wet
        }
      }
    }
    return wet ? d : -d
  }
  let best: [number, number, number] = [(x0 + x1) / 2, (y0 + y1) / 2, 0.1]
  let step = Math.max(x1 - x0, y1 - y0) / 14
  const look = (cx: number, cy: number, n: number) => {
    for (let i = -n; i <= n; i++) {
      for (let j = -n; j <= n; j++) {
        const [x, y] = [cx + i * step, cy + j * step]
        const r = room(x, y)
        if (r > best[2]) {
          best = [x, y, r]
        }
      }
    }
  }
  look(best[0], best[1], 7)
  for (let k = 0; k < 4; k++) {
    step /= 2.6
    look(best[0], best[1], 2)
  }
  return best
}
