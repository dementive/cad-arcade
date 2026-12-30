import { DoubleSide, Ray, Vector3 } from 'three'
import { type Body, firstHit } from './base'
import type { Course } from './built'
import type { Frame } from './terrain'

/* Where to look at a road from. */

/** A road as far as the camera cares; `up` is up on this map. */
export interface Seen {
  u: number
  up: Vector3
  p: Array<Vector3>
  n: Array<Vector3>
  b: Array<Vector3>
  van?: { p: Vector3; n: Vector3 }
}
export interface View {
  /** Direction from the part to the camera. */
  dir: Vector3
  seen: Uint8Array
}

/** Sideways and up in a picture that is taken from `dir`. */
const across = (dir: Vector3, up: Vector3): [Vector3, Vector3] => {
  const right = new Vector3().crossVectors(up, dir).normalize()
  return [right, dir.clone().cross(right)]
}
/** Moves back until everything is between those shares of the picture. */
const frame = (
  all: Array<Vector3>,
  dir: Vector3,
  up: Vector3,
  aspect: number,
  fov: number,
  target: Vector3,
  far: number,
  [wide, lo, hi]: [number, number, number],
) => {
  const [right, top] = across(dir, up)
  const tv = Math.tan((fov * Math.PI) / 360)
  const v = new Vector3()
  for (let k = 0; k < 14; k++) {
    let [x0, x1, y0, y1] = [9, -9, 9, -9]
    for (const q of all) {
      v.copy(q).sub(target)
      const depth = Math.max(far * 0.15, far - v.dot(dir))
      const [x, y] = [v.dot(right) / (depth * tv * aspect), v.dot(top) / (depth * tv)]
      ;[x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)]
    }
    target
      .addScaledVector(right, ((x0 + x1) / 2) * far * tv * aspect)
      .addScaledVector(top, ((y0 + y1) / 2 - (lo + hi) / 2) * far * tv)
    far *= 0.4 + 0.6 * Math.max((x1 - x0) / (2 * wide), (y1 - y0) / (hi - lo))
  }
  return { eye: target.clone().addScaledVector(dir, far), target, far }
}
const middle = (all: Array<Vector3>) => all.reduce((a, q) => a.add(q), new Vector3()).divideScalar(all.length)

/** Where to stand to have the road, all of it, in the free part of the screen: under the counters and above the cards. */
export const vantage = (road: Seen, to: Vector3, fov: number, aspect: number) => {
  const { u } = road
  const last = road.p.length - 1
  // The van, and the name over your base, which the first hint would cover.
  const all: Array<Vector3> = road.van
    ? [
        road.van.p.clone().addScaledVector(road.van.n, 2.4 * u),
        road.p[last]!.clone().addScaledVector(road.n[last]!, 3.4 * u),
      ]
    : []
  for (let i = 0; i < road.p.length; i += 4) {
    for (const s of [-1, 1]) {
      all.push(
        road.p[i]!.clone()
          .addScaledVector(road.n[i]!, u)
          .addScaledVector(road.b[i]!, s * 1.2 * u),
      )
    }
  }
  return frame(all, to.clone().normalize(), road.up, aspect, fov, middle(all), u * 40, [0.82, -0.6, 0.72])
}
/** How many pixels a unit is from there, on a screen 860 high: under 24 weapons and aliens are too small to tell apart. */
export const pixels = (road: Seen, to: Vector3) =>
  ((430 / Math.tan((17 * Math.PI) / 180)) * road.u) / vantage(road, to, 34, 1.67).far
/** Where the camera stands to have a road in the picture, and enough of the part to know it by. */
export const stand = (part: Body, c: Course, dir: Vector3, up: Vector3, aspect: number, fov: number) => {
  const target = middle(c.p)
  const all = c.p.filter((_, i) => i % 3 === 0)
  const keep = part.geometry.getAttribute('position').count < 400 ? 1 : 0.55
  for (let k = 0; k < 8; k++) {
    all.push(
      new Vector3(
        (k & 1) !== 0 ? part.max.x : part.min.x,
        (k & 2) !== 0 ? part.max.y : part.min.y,
        (k & 4) !== 0 ? part.max.z : part.min.z,
      ).lerp(target, 1 - keep),
    )
  }
  return frame(all, dir, up, aspect, fov, target, c.u * 50, [0.78, -0.75, 0.75])
}

const ray = new Ray()
export interface Angle extends View {
  share: number
}
/** The two best places to look from: one that shows most of it large, one that shows what the first does not. */
export const angles = (part: Body, s: Frame, c: Course): [Angle, Angle] => {
  const up = s.d
  const X =
    s.round !== 0
      ? s
          .at(1, 0, 0, new Vector3())
          .sub(s.at(0, 0, 0, new Vector3()))
          .normalize()
      : Math.abs(up.z) > 0.5
        ? new Vector3(1, 0, 0)
        : new Vector3(0, 0, 1).cross(up).normalize()
  const Y = up.clone().cross(X)
  const list: Array<Angle & { score: number; az: number }> = []
  const last = c.p.length - 1
  // Round the outside: from lower down.
  const steep =
    c.n.filter((_, i) => c.kind[i] === 1).length > c.n.length * 0.5 &&
    part.geometry.getAttribute('position').count < 400
  for (let k = 0; k < 16; k++) {
    for (const e of steep ? [18, 27, 36] : [30, 42, 54, 64]) {
      const [az, el] = [((k * 22.5 + 11) * Math.PI) / 180, (e * Math.PI) / 180]
      const dir = new Vector3()
        .addScaledVector(X, Math.cos(az) * Math.cos(el))
        .addScaledVector(Y, Math.sin(az) * Math.cos(el))
        .addScaledVector(up, Math.sin(el))
      const { eye, far } = stand(part, c, dir, up, 1.6, 34)
      const { seen, share, square } = look(part, c, dir, eye)
      // They come from the far side of the picture towards you, and your base is there to be seen.
      const near = across(dir, up)[1].dot(c.p[0]!.clone().sub(c.p[last]!)) > 0 ? 1 : 0
      list.push({
        dir,
        seen,
        share,
        score: share * 60 + square * 16 + (c.u / far) * 700 + seen[last]! * 9 + seen[0]! * 4 + near * 4,
        az,
      })
    }
  }
  list.sort((a, b) => b.score - a.score)
  const main = list[0]!
  const size = (x: Angle) => pixels({ ...c, up }, x.dir)
  // The other side is for playing too: not much smaller than the first.
  const least = Math.min(26, size(main))
  let [best, top] = [list[1] ?? main, -1e9]
  for (const x of list) {
    let fresh = 0
    for (let i = 0; i < x.seen.length; i++) {
      if ((x.seen[i] ?? 0) !== 0 && (main.seen[i] ?? 0) === 0) {
        fresh++
      }
    }
    const turn = Math.abs(Math.atan2(Math.sin(x.az - main.az), Math.cos(x.az - main.az)))
    let v = (fresh / x.seen.length) * 100 + x.score * 0.5 + Math.min(turn, 2) * 8
    if (turn <= 0.8 || v <= top) {
      continue
    }
    v += Math.min(0, size(x) - least) * 3
    if (v > top) {
      ;[best, top] = [x, v]
    }
  }
  return [main, best]
}
/** What of the road is seen from a place, and how squarely. */
export const look = (
  part: Body,
  { u, p, n }: Pick<Seen, 'u' | 'p' | 'n'>,
  dir: Vector3,
  eye: Vector3,
): Angle & { square: number } => {
  const seen = new Uint8Array(p.length)
  const q = new Vector3()
  let [share, square, many] = [0, 0, 0]
  for (let i = 0; i < p.length; i += 3) {
    many++
    q.copy(p[i]!).addScaledVector(n[i]!, 0.4 * u)
    ray.origin.copy(q)
    ray.direction.copy(eye).sub(q)
    const d = ray.direction.length()
    ray.direction.divideScalar(d)
    const face = ray.direction.dot(n[i]!)
    if (face < 0.05 || firstHit(part.bvh, ray, DoubleSide, 0, d) !== null) {
      continue
    }
    seen.fill(1, i, i + 3)
    share++
    square += face
  }
  return { dir, seen, share: share / many, square: square / many }
}
