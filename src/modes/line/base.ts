import { DoubleSide, Ray, Vector3 } from 'three'
import type { Part } from '../../core/part'

/* What everything about roads agrees on. Lengths are in `u`, the size of things on a map, unless it says otherwise. */

/** What this needs to know of a part; a worker has no more than this. */
export type Body = Pick<Part, 'name' | 'geometry' | 'bvh' | 'min' | 'max' | 'center' | 'size'>
export type Level = 'easy' | 'medium' | 'hard'
export const LEVELS: Array<Level> = ['easy', 'medium', 'hard']

/** Half the width of the road, and how high above it the middle of whoever walks there is. */
export const HALF = 0.55
export const BALL = 0.6
/** Samples along the road. */
export const STEP = 0.25

/** Per sample of the road: the middle of whoever walks there, the road, up, along, and to the right. */
export interface Lane {
  u: number
  c: Array<Vector3>
  p: Array<Vector3>
  n: Array<Vector3>
  t: Array<Vector3>
  b: Array<Vector3>
}
/** Everything that follows from where the road goes. */
export const lane = (p: Array<Vector3>, n: Array<Vector3>, u: number): Lane => {
  const t = p.map((_, i) =>
    p[Math.min(p.length - 1, i + 1)]
      .clone()
      .sub(p[Math.max(0, i - 1)])
      .normalize(),
  )
  const up = n.map((v, i) => v.clone().addScaledVector(t[i], -v.dot(t[i])).normalize())
  const b = t.map((v, i) => new Vector3().crossVectors(v, up[i]).normalize())
  return { u, p, n: up, t, b, c: p.map((v, i) => v.clone().addScaledVector(up[i], BALL * u)) }
}

export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

const ray = new Ray()
/** Whether there is metal between two places. */
export const blocked = (bvh: Body['bvh'], a: Vector3, b: Vector3) => {
  ray.origin.copy(a)
  ray.direction.copy(b).sub(a)
  const d = ray.direction.length()
  if (d < 1e-6) return false
  ray.direction.divideScalar(d)
  return !!bvh.raycastFirst(ray, DoubleSide, 0, d)
}
