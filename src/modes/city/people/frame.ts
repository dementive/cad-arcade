import type { V3 } from './clay.ts'

/*
 * The measures of a body, in meters, and where its joints are while it is being made: arms half out, legs a little apart, so that nothing touches.
 * Looking along +x, left is +y, feet at z = 0.
 */

export type Sort = 'he' | 'she' | 'kid'
export interface Frame {
  sort: Sort
  hip: number
  hipY: number
  knee: number
  ankle: number
  waist: number
  chest: number
  neck: number
  shoulder: number
  shoulderY: number
  upper: number
  fore: number
  /** Sizes against the usual ones. */
  hand: number
  foot: number
  arm: number
  leg: number
  /** Half depth and half width of chest, waist and hips. */
  rib: [number, number]
  belly: [number, number]
  seat: [number, number]
  /** Where the chin is, and how large the head. */
  chin: number
  head: number
  eye: number
}
/** How far arms and legs are out. */
export const OUT = 0.62
export const APART = 0.09

export const FRAMES: Record<Sort, Frame> = {
  he: {
    sort: 'he',
    hip: 0.86,
    hipY: 0.088,
    knee: 0.465,
    ankle: 0.085,
    waist: 1.02,
    chest: 1.19,
    neck: 1.335,
    shoulder: 1.292,
    shoulderY: 0.172,
    upper: 0.262,
    fore: 0.24,
    hand: 1.1,
    foot: 1.04,
    arm: 0.94,
    leg: 0.96,
    rib: [0.106, 0.15],
    belly: [0.09, 0.122],
    seat: [0.1, 0.132],
    chin: 1.4,
    head: 1.2,
    eye: 0.0305,
  },
  she: {
    sort: 'she',
    hip: 0.855,
    hipY: 0.086,
    knee: 0.462,
    ankle: 0.082,
    waist: 1.03,
    chest: 1.19,
    neck: 1.322,
    shoulder: 1.282,
    shoulderY: 0.142,
    upper: 0.248,
    fore: 0.226,
    hand: 0.98,
    foot: 0.93,
    arm: 0.75,
    leg: 0.9,
    rib: [0.094, 0.124],
    belly: [0.074, 0.096],
    seat: [0.1, 0.137],
    chin: 1.382,
    head: 1.18,
    eye: 0.0335,
  },
  kid: {
    sort: 'kid',
    hip: 0.545,
    hipY: 0.066,
    knee: 0.3,
    ankle: 0.066,
    waist: 0.67,
    chest: 0.785,
    neck: 0.875,
    shoulder: 0.845,
    shoulderY: 0.108,
    upper: 0.165,
    fore: 0.15,
    hand: 0.76,
    foot: 0.76,
    arm: 0.72,
    leg: 0.76,
    rib: [0.082, 0.103],
    belly: [0.076, 0.092],
    seat: [0.078, 0.097],
    chin: 0.914,
    head: 1.08,
    eye: 0.035,
  },
}
export interface Joints {
  hip: V3
  knee: V3
  ankle: V3
  shoulder: V3
  elbow: V3
  wrist: V3
  along: V3
  back: V3
  down: V3
}
/** One side of it: 1 is left, -1 right. `along` the arm, `back` out of the back of the hand, `down` the leg. */
export const joints = (f: Frame, s: number): Joints => {
  const along: V3 = [0, s * Math.sin(OUT), -Math.cos(OUT)]
  const down: V3 = [0, s * Math.sin(APART), -Math.cos(APART)]
  const hip: V3 = [-0.002, s * f.hipY, f.hip]
  const go = (p: V3, d: V3, l: number): V3 => [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l]
  const knee = go(hip, down, (f.hip - f.knee) / Math.cos(APART))
  const ankle = go(knee, down, (f.knee - f.ankle) / Math.cos(APART))
  const shoulder: V3 = [-0.006, s * f.shoulderY, f.shoulder]
  const elbow = go(shoulder, along, f.upper)
  return {
    hip,
    knee,
    ankle,
    shoulder,
    elbow,
    wrist: go(elbow, along, f.fore),
    along,
    back: [0, s * Math.cos(OUT), Math.sin(OUT)],
    down,
  }
}
