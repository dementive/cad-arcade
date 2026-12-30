import type { BufferGeometry } from 'three'
import { fluted } from '../kart/models'
import { type Bone, Kit, type V3 } from './puppet'
import type { KindId } from './roster'
import type { Unit } from './sim'

/*
 * The fifteen workers: what they look like and how they move. A pose is a list of joint angles worked out from what
 * the worker is doing; `Doll` eases from one to the next, so nothing snaps except what should.
 */

const SKINS = ['#e8b48f', '#c98a5e', '#8d5a3a', '#f0c8a4', '#a8714a']
export interface Look {
  geometry: BufferGeometry
  bones: Array<Bone>
  /** Everybody of the kind is this much bigger or smaller. */
  size: number
  pose: (p: Pose, u: Unit, m: Moment) => void
}
/** Where a worker is in what it is doing, all 0..1. */
export interface Moment {
  time: number
  /** Walk phase in radians, and how much of a walk it is. */
  step: number
  go: number
  /** Drawing back, the blow itself, and coming back from it. */
  wind: number
  hit: number
  back: number
  /** Knocked silly, 0..1, and down, 0..1. */
  stun: number
  down: number
  /** A different number for each worker. */
  own: number
  fast: number
}

export class Pose {
  /** Three angles per bone, then three slides per bone. */
  a: Float32Array
  readonly n: number
  constructor(n: number) {
    this.n = n
    this.a = new Float32Array(n * 6)
  }
  clear() {
    this.a.fill(0)
  }
  /** Adds to a joint: roll, pitch, yaw. Pitch forward is positive. */
  turn(b: number, x = 0, y = 0, z = 0) {
    this.a[b * 3]! += x
    this.a[b * 3 + 1]! += y
    this.a[b * 3 + 2]! += z
    return this
  }
  /** Moves the whole figure. */
  shift(x = 0, y = 0, z = 0) {
    return this.slide(0, x, y, z)
  }
  slide(b: number, x = 0, y = 0, z = 0) {
    const o = (this.n + b) * 3
    this.a[o]! += x
    this.a[o + 1]! += y
    this.a[o + 2]! += z
    return this
  }
}

// People. Joints: 0 hips, 1 chest, 2 head, 3-4 right arm, 5-6 left arm, 7-8 right leg, 9-10 left leg, 11 tool in the right hand, 12 extra.
const B = {
  hips: 0,
  chest: 1,
  head: 2,
  armR: 3,
  foreR: 4,
  armL: 5,
  foreL: 6,
  legR: 7,
  shinR: 8,
  legL: 9,
  shinL: 10,
  tool: 11,
  extra: 12,
}
const HAND: V3 = [0.15, -1.62, 2.3]
const PEOPLE: Array<Bone> = [
  { parent: -1, at: [0, 0, 2.5] },
  { parent: 0, at: [0, 0, 2.7] },
  { parent: 1, at: [0, 0, 5.05] },
  { parent: 1, at: [0, -1.4, 4.65] },
  { parent: 3, at: [0.05, -1.58, 3.5] },
  { parent: 1, at: [0, 1.4, 4.65] },
  { parent: 5, at: [0.05, 1.58, 3.5] },
  { parent: 0, at: [0, -0.62, 2.5] },
  { parent: 7, at: [0, -0.62, 1.35] },
  { parent: 0, at: [0, 0.62, 2.5] },
  { parent: 9, at: [0, 0.62, 1.35] },
  { parent: 4, at: HAND },
  { parent: 1, at: [-1.1, 0, 4] },
]

interface Person {
  skin: number
  shirt?: string
  trousers: string
  boots?: string
  apron?: string
  coat?: string
  vest?: string
  belly?: number
  sleeves?: 'short' | 'long'
  gloves?: string
  nose?: number
}
const person = (k: Kit, o: Person) => {
  const skin = SKINS[o.skin]!
  const shirt = o.shirt ?? 'team'
  const belly = o.belly ?? 0
  k.on(B.hips).box([1.35, 1.9, 0.95], o.trousers, [0, 0, 2.65])
  k.on(B.chest).box([1.5 + belly * 0.6, 2.3 + belly * 0.4, 2.35], shirt, [belly * 0.18, 0, 3.95], { r: 0.55 })
  if (belly !== 0) {
    k.ball(1.25 + belly * 0.35, o.apron ?? shirt, [0.42, 0, 3.6], { squash: [1, 0.98, 0.95] })
  }
  k.box([1.6 + belly * 0.7, 2.36 + belly * 0.4, 0.34], '#2b2320', [belly * 0.2, 0, 2.92], { r: 0.1 })
  if (o.apron) {
    k.box([0.22, 1.75 + belly * 0.4, 2.1 - belly * 0.5], o.apron, [0.8 + belly * 0.5, 0, 3.75 + belly * 0.5], {
      r: 0.1,
    })
      .box([0.24, 1.9, 1.15], o.apron, [0.85 + belly * 0.4, 0, 2.1], { r: 0.1 })
      .box([1.72, 0.2, 0.2], o.apron, [0.1, -0.62, 5.08], { r: 0.05 })
      .box([1.72, 0.2, 0.2], o.apron, [0.1, 0.62, 5.08], { r: 0.05 })
  }
  if (o.coat) {
    k.box([1.72, 2.5, 2.2], o.coat, [-0.12, 0, 4], { r: 0.5 })
      .on(B.hips)
      .box([1.62, 2.4, 1.75], o.coat, [-0.16, 0, 2.05], { r: 0.4 })
      .on(B.chest)
      .box([0.12, 0.7, 1.7], shirt, [0.76, 0, 4.15], { r: 0.04 })
  }
  if (o.vest) {
    for (const y of [-0.72, 0.72]) {
      k.box([1.66, 0.75, 2.05], o.vest, [0, y, 4.05], { r: 0.25 }).box([1.7, 0.78, 0.26], '#eef3f6', [0, y, 3.8], {
        r: 0.06,
        glow: 0.12,
      })
    }
  }
  k.on(B.head)
    .rod(0.5, 0.5, 0.5, skin, [0, 0, 4.95])
    .ball(1.42, skin, [0.05, 0, 6.35], { squash: [0.98, 0.98, 1] })
  const nose = o.nose ?? 0.24
  k.ball(nose, skin, [1.42, 0, 6.15])
    .ball(0.3, skin, [0, -1.4, 6.25], { squash: [0.6, 0.6, 1] })
    .ball(0.3, skin, [0, 1.4, 6.25], { squash: [0.6, 0.6, 1] })
  for (const y of [-0.5, 0.5]) {
    k.ball(0.27, '#ffffff', [1.22, y, 6.5], { squash: [0.5, 1, 1.15] }).ball(0.15, '#14161f', [1.35, y * 0.94, 6.48], {
      squash: [0.5, 1, 1.2],
    })
  }
  for (const [arm, fore, y] of [
    [B.armR, B.foreR, -1],
    [B.armL, B.foreL, 1],
  ] as const) {
    const bare = (o.sleeves ?? 'short') === 'short'
    const cloth = o.coat ?? shirt
    k.on(arm)
      .ball(0.62, cloth, [0, 1.42 * y, 4.6])
      .limb([0, 1.5 * y, 4.5], [0.03, 1.58 * y, 3.6], 0.44, cloth)
    k.on(fore)
      .limb([0.05, 1.58 * y, 3.5], [0.13, 1.62 * y, 2.75], 0.38, bare ? skin : cloth)
      .ball(0.5, o.gloves ?? skin, [0.15, 1.62 * y, 2.3])
  }
  for (const [leg, shin, y] of [
    [B.legR, B.shinR, -1],
    [B.legL, B.shinL, 1],
  ] as const) {
    k.on(leg).limb([0, 0.6 * y, 2.4], [0, 0.62 * y, 1.45], 0.52, o.trousers)
    k.on(shin)
      .limb([0, 0.62 * y, 1.35], [0, 0.62 * y, 0.75], 0.46, o.trousers)
      .box([1.45, 0.88, 0.72], o.boots ?? '#3a2c22', [0.26, 0.62 * y, 0.36], { r: 0.22 })
  }
  return k
}
const brow = (k: Kit, color: string, mean = 0.35) =>
  k
    .on(B.head)
    .box([0.2, 0.62, 0.17], color, [1.3, -0.52, 6.95], { turn: [mean, 0, 0], r: 0.05 })
    .box([0.2, 0.62, 0.17], color, [1.3, 0.52, 6.95], { turn: [-mean, 0, 0], r: 0.05 })

/** Points the tool at an angle to the floor whatever the arm is doing: 0 straight ahead, negative up. */
const aim = (p: Pose, angle: number) => {
  let sum = 0
  for (const b of [B.hips, B.chest, B.armR, B.foreR]) {
    sum += p.a[b * 3 + 1]!
  }
  p.a[B.tool * 3 + 1] = angle - sum
}
/** Walking, standing, falling over: the same for everybody with two legs, in their own way. */
interface Gait {
  swing: number
  bounce: number
  lean: number
  arms: number
  waddle?: number
  hunch?: number
}
const walk = (p: Pose, m: Moment, g: Gait) => {
  const { step, go } = m
  const s = Math.sin(step)
  const c = Math.cos(step)
  p.turn(B.legR, 0, -s * g.swing * go).turn(B.legL, 0, s * g.swing * go)
  p.turn(B.shinR, 0, Math.max(0, c) * g.swing * 1.25 * go).turn(B.shinL, 0, Math.max(0, -c) * g.swing * 1.25 * go)
  p.shift(0, 0, (Math.abs(s) - 0.6) * -g.bounce * go)
  p.turn(B.hips, (g.waddle ?? 0) * s * go, 0, 0)
  p.turn(B.chest, 0, g.lean * go + (g.hunch ?? 0), s * 0.18 * go)
  p.turn(B.head, 0, -g.lean * 0.7 * go - (g.hunch ?? 0) * 0.8, -s * 0.12 * go)
  p.turn(B.armR, 0, s * g.arms * go).turn(B.armL, 0, -s * g.arms * go)
  p.turn(B.foreR, 0, -0.35 - 0.25 * go).turn(B.foreL, 0, -0.35 - 0.25 * go)
  // Breathing.
  const b = Math.sin(m.time * 2.1 + m.own * 9) * (1 - go)
  p.turn(B.chest, 0, b * 0.025).turn(
    B.head,
    0,
    Math.sin(m.time * 0.9 + m.own * 20) * 0.04 * (1 - go),
    Math.sin(m.time * 0.6 + m.own * 30) * 0.25 * (1 - go) * (1 - m.wind),
  )
}
const tumble = (p: Pose, m: Moment, heavy = 0) => {
  if (m.stun > 0) {
    // On their backside, legs up, then up again.
    const f = Math.min(1, m.stun * 3)
    p.turn(B.hips, 0, -1.0 * f).shift(-0.6 * f, 0, -1.35 * f)
    p.turn(B.legR, 0, -0.75 * f)
      .turn(B.legL, 0, -0.5 * f)
      .turn(B.armR, -0.9 * f, 0.6 * f)
      .turn(B.armL, 0.9 * f, 0.6 * f)
    p.turn(B.head, 0, 0.5 * f, Math.sin(m.time * 14) * 0.25 * f)
  }
  if (m.down > 0) {
    const f = Math.min(1, m.down * (4.5 - heavy * 2))
    const g = f * f
    p.turn(B.hips, 0, -1.5 * g).shift(-1.1 * g, 0, -1.75 * g)
    p.turn(B.armR, -1.5 * g, -0.5 * g)
      .turn(B.armL, 1.6 * g, -0.3 * g)
      .turn(B.legR, 0.25 * g, -0.35 * g * (1 - g * 0.6))
      .turn(B.legL, -0.3 * g, -0.2 * g)
      .turn(B.head, 0, 0.25 * g, (m.own - 0.5) * 1.6 * g)
  }
}
const people =
  (gait: Gait, fight: (p: Pose, m: Moment, u: Unit) => void, carry: (p: Pose, m: Moment, u: Unit) => void = () => {}) =>
  (p: Pose, u: Unit, m: Moment) => {
    walk(p, m, gait)
    if (m.down <= 0 && m.stun <= 0) {
      carry(p, m, u)
      fight(p, m, u)
    }
    tumble(p, m, u.k.r > 2.5 ? 1 : 0)
  }

const steel: { metal: number } = { metal: 1 }

const MAKE: Record<KindId, () => Omit<Look, 'geometry'> & { kit: Kit }> = {
  apprentice: () => {
    const k = person(new Kit(), { skin: 3, trousers: '#4d5a78', boots: '#5b4030', nose: 0.3 })
    // A cap two sizes up, and everybody's ears.
    k.on(B.head)
      .ball(1.55, 'dark', [-0.02, 0, 6.75], { cap: 1.5, squash: [1.02, 1.02, 0.8] })
      .box([1.5, 1.7, 0.2], 'dark', [1.55, 0, 6.92], { r: 0.09 })
      .ball(0.18, 'team', [0, 0, 7.98])
      .ball(0.4, SKINS[3]!, [-0.1, -1.55, 6.3], { squash: [0.4, 0.8, 1.1] })
      .ball(0.4, SKINS[3]!, [-0.1, 1.55, 6.3], { squash: [0.4, 0.8, 1.1] })
    k.on(B.tool)
      .rod(0.24, 0.3, 1.3, '#d79a4e', [0.15, -1.62, 2.3], { axis: 'x' })
      .box([3.6, 0.75, 0.22], '#aab3bd', [3.1, -1.62, 2.3], { ...steel, r: 0.04 })
      .box([0.7, 0.4, 0.2], '#aab3bd', [5.1, -1.62, 2.3], { ...steel, r: 0.04 })
    return {
      kit: k,
      bones: PEOPLE,
      size: 0.92,
      pose: people(
        { swing: 0.95, bounce: 0.5, lean: 0.2, arms: 0.9 },
        (p, m) => {
          // Straight at it, file first.
          p.turn(B.armR, -0.25 * m.wind, 0.9 * m.wind - 1.75 * m.hit).turn(B.foreR, 0, -1.3 * m.wind + 0.5 * m.hit)
          p.turn(B.chest, 0, -0.12 * m.wind + 0.42 * m.hit, -0.5 * m.wind + 0.6 * m.hit)
            .turn(B.armL, 0, 0.6 * m.hit)
            .shift(0.7 * m.hit, 0, 0)
            .turn(B.legR, 0, 0.35 * m.hit)
            .turn(B.legL, 0, -0.45 * m.hit)
          aim(p, -0.55 - 0.5 * m.wind + 0.72 * m.hit)
        },
        (p) => p.turn(B.foreR, 0, -0.65),
      ),
    }
  },
  punch: () => {
    const k = person(new Kit(), { skin: 1, trousers: '#6a5140', apron: '#7b4c2c' })
    brow(k, '#2a1a12')
    // Headband with two tails, and a belt full of punches.
    k.on(B.head)
      .ball(1.46, '#2a1a12', [-0.1, 0, 6.55], { cap: 1.25 })
      .ring(1.43, 0.2, 'team', [0.02, 0, 6.9])
      .box([1.1, 0.12, 0.36], 'team', [-1.85, 0.25, 6.6], { turn: [0, -0.35, 0.3], r: 0.04 })
      .box([0.9, 0.12, 0.32], 'team', [-1.75, -0.2, 6.4], { turn: [0, -0.7, -0.2], r: 0.04 })
    for (let i = 0; i < 5; i++) {
      k.on(B.chest).rod(0.13, 0.13, 0.95, '#c9ced6', [0.98, -0.85 + i * 0.42, 3.3 + i * 0.42], {
        ...steel,
        turn: [0.5, 0, 0],
        sides: 8,
      })
    }
    k.box([0.2, 3.1, 0.42], '#3a2416', [0.98, 0.05, 4.1], { turn: [0.78, 0, 0], r: 0.05 })
    k.on(B.tool)
      .rod(0.17, 0.17, 1.4, '#c9ced6', [0.15, -1.62, 2.3], { ...steel, axis: 'x' })
      .rod(0.17, 0.02, 0.5, '#eef2f7', [1.55, -1.62, 2.3], { ...steel, axis: 'x' })
    return {
      kit: k,
      bones: PEOPLE,
      size: 0.98,
      pose: people({ swing: 0.75, bounce: 0.3, lean: 0.12, arms: 0.6 }, (p, m) => {
        // Overarm, whole back in it.
        p.turn(B.armR, -0.35 * m.wind, 2.7 * m.wind - 3.9 * m.hit).turn(B.foreR, 0, -1.5 * m.wind + 1.4 * m.hit)
        p.turn(B.chest, 0, -0.35 * m.wind + 0.6 * m.hit, -0.75 * m.wind + 0.8 * m.hit)
          .turn(B.armL, 0, -1.5 * m.wind + 1.2 * m.hit)
          .turn(B.legL, 0, -0.6 * m.wind)
          .turn(B.legR, 0, 0.45 * m.hit)
      }),
    }
  },
  oldhand: () => {
    const k = person(new Kit(), {
      skin: 0,
      trousers: '#3f4654',
      apron: '#5a3a24',
      belly: 1,
      nose: 0.36,
      boots: '#2a211b',
    })
    const hair = '#e3e5e6'
    // Beard, a bit of hair at the sides, glasses on the end of the nose.
    k.on(B.head)
      .ball(1.15, hair, [0.62, 0, 5.55], { squash: [0.85, 1.05, 1.05] })
      .ball(0.62, hair, [0.95, 0, 4.85])
      .box([0.5, 1.5, 0.35], hair, [1.35, 0, 5.92], { r: 0.15 })
      .ball(0.55, hair, [-0.35, -1.2, 6.35])
      .ball(0.55, hair, [-0.35, 1.2, 6.35])
      .ball(0.7, hair, [-1, 0, 6.2], { squash: [0.7, 1.5, 0.9] })
    for (const y of [-0.52, 0.52]) {
      k.ring(0.36, 0.07, '#23262e', [1.52, y, 6.34], { axis: 'x' })
    }
    brow(k, hair, -0.15)
    k.ball(1.2, 'dark', [-0.1, 0, 7.15], { cap: 1.4, squash: [1.05, 1.1, 0.6] }).box(
      [1, 1.5, 0.2],
      'dark',
      [1.15, 0, 7.25],
      { r: 0.08 },
    )
    // The big hammer.
    k.on(B.tool)
      .rod(0.2, 0.2, 6, '#b5793f', [0.15, -1.62, 1.2])
      .box([1.7, 2.7, 1.7], '#7d858f', [0.15, -1.62, 7.6], { ...steel, r: 0.28 })
      .box([1.85, 0.5, 1.85], '#5d646d', [0.15, -2.5, 7.6], { ...steel, r: 0.1 })
      .box([1.85, 0.5, 1.85], '#5d646d', [0.15, -0.74, 7.6], { ...steel, r: 0.1 })
    return {
      kit: k,
      bones: PEOPLE,
      size: 1.32,
      pose: people(
        { swing: 0.5, bounce: 0.25, lean: 0.05, arms: 0.15, waddle: 0.13 },
        (p, m) => {
          // Up over the head with both hands, then the whole of him comes down with it.
          p.turn(B.armR, 0, -1.5 * m.wind + 0.1 * m.hit).turn(B.foreR, 0, -0.35 * m.wind + 0.75 * m.hit)
          p.turn(B.armL, -0.7 * (m.wind + m.hit), -2.4 * m.wind - 1.2 * m.hit).turn(B.foreL, 0, -0.4 * m.wind)
          p.turn(B.chest, 0, -0.42 * m.wind + 0.85 * m.hit)
            .turn(B.hips, 0, -0.1 * m.wind + 0.2 * m.hit)
            .shift(0.6 * m.hit, 0, 0.25 * m.wind - 0.4 * m.hit)
            .turn(B.legL, 0, -0.5 * m.hit)
            .turn(B.legR, 0, 0.35 * m.hit)
          aim(p, -0.62 + 0.05 * Math.sin(m.step * 2) - 0.75 * m.wind + 2.45 * m.hit)
        },
        (p) => p.turn(B.armR, 0.1, -0.75).turn(B.foreR, 0, -1.2),
      ),
    }
  },

  handwheel: () => {
    const k = person(new Kit(), { skin: 2, trousers: '#4a4640', coat: '#8d9a86', sleeves: 'long', boots: '#2c2622' })
    // Flat hair, goggles pushed up, moustache.
    k.on(B.head)
      .ball(1.47, '#1d1512', [-0.1, 0, 6.5], { cap: 1.3 })
      .ring(1.45, 0.14, '#3b2a1c', [0, 0, 6.98])
      .rod(0.42, 0.42, 0.35, '#c08a3a', [1.18, -0.48, 7.12], { ...steel, axis: 'x' })
      .rod(0.42, 0.42, 0.35, '#c08a3a', [1.18, 0.48, 7.12], { ...steel, axis: 'x' })
      .box([0.3, 1.5, 0.26], '#1d1512', [1.4, 0, 5.78], { r: 0.1 })
    k.on(B.chest)
      .box([0.16, 0.5, 0.5], 'team', [0.86, -0.7, 4.6], { r: 0.04 })
      .box([1.78, 2.56, 0.3], 'team', [-0.12, 0, 4.98], { r: 0.1 })
    // A handwheel off something large.
    k.on(B.tool)
      .ring(1.85, 0.26, '#c3cad3', [1.5, -1.62, 2.3], { ...steel, axis: 'y' })
      .rod(0.45, 0.45, 0.5, 'team', [1.5, -1.87, 2.3], { axis: 'y' })
      .ball(0.36, '#d8483a', [3.25, -2.1, 2.3])
    for (const a of [0.5, 2.6, 4.7]) {
      k.limb([1.5, -1.62, 2.3], [1.5 + Math.cos(a) * 1.8, -1.62, 2.3 + Math.sin(a) * 1.8], 0.15, '#a7afb9', steel)
    }
    return {
      kit: k,
      bones: PEOPLE,
      size: 0.98,
      pose: people(
        { swing: 0.7, bounce: 0.35, lean: 0.12, arms: 0.35 },
        (p, m) => {
          // Round and across, like throwing a door.
          p.turn(B.chest, 0, 0.1 * m.hit, -1.25 * m.wind + 1.5 * m.hit)
            .turn(B.armR, -0.6 * (m.wind + m.hit), -0.9 * m.wind - 0.7 * m.hit)
            .turn(B.foreR, 0, 0.3 * m.wind)
            .turn(B.tool, 1.3 * m.hit, 0, 0)
          p.turn(B.armL, 0.5 * m.wind, -0.7 * m.wind)
            .turn(B.legR, 0, 0.4 * m.wind - 0.5 * m.hit)
            .turn(B.legL, 0, -0.3 * m.wind + 0.3 * m.hit)
        },
        (p, m) => p.turn(B.foreR, 0, -0.7).turn(B.tool, 0, Math.sin(m.step) * 0.3),
      ),
    }
  },
  oilcan: () => {
    const k = person(new Kit(), { skin: 0, trousers: '#3b4252', shirt: '#e8e2d0', apron: 'dark', sleeves: 'long' })
    // A quiff held up with way oil. Eyepatch from an earlier job.
    k.on(B.head)
      .ball(1.47, '#6b3410', [-0.12, 0, 6.5], { cap: 1.25 })
      .ball(0.85, '#6b3410', [0.85, 0, 7.6], { squash: [1.2, 1.1, 0.75], turn: [0, -0.4, 0] })
      .box([0.14, 0.75, 0.6], '#15171f', [1.42, 0.5, 6.5], { r: 0.05 })
      .ring(1.44, 0.07, '#15171f', [0, 0, 6.75], { turn: [0.25, 0, 0] })
    k.on(B.chest)
      .box([1.7, 0.4, 1.9], 'team', [0, -0.75, 4.1], { r: 0.1 })
      .box([1.7, 0.4, 1.9], 'team', [0, 0.75, 4.1], { r: 0.1 })
    // Pump can with a spout as long as he is.
    k.on(B.tool)
      .rod(0.85, 0.75, 1.3, 'team', [0.75, -1.62, 1.75])
      .rod(0.75, 0.25, 0.6, '#c08a3a', [0.75, -1.62, 3.05], steel)
      .limb([0.8, -1.62, 3.5], [4.1, -1.62, 4.5], 0.13, '#c9a45a', steel)
      .box([0.3, 0.3, 1.5], '#c08a3a', [-0.05, -1.62, 2.7], { ...steel, r: 0.08 })
    return {
      kit: k,
      bones: PEOPLE,
      size: 0.98,
      pose: people(
        { swing: 0.65, bounce: 0.22, lean: 0.06, arms: 0.4 },
        (p, m) => {
          p.turn(B.armR, 0, -1.0 * m.wind - 0.35 * m.hit)
            .turn(B.foreR, 0, -0.1 * m.wind + 0.25 * m.hit)
            .turn(B.armL, -0.55 * (m.wind + m.hit), -1.15 * m.wind - 0.9 * m.hit)
          p.turn(B.chest, 0, -0.15 * m.wind + 0.12 * m.hit, 0.35 * m.wind)
            .turn(B.head, 0.18 * m.wind, 0.08)
            .turn(B.legL, 0, -0.25 * m.wind)
          aim(p, -0.25 * m.wind + 0.18 * m.hit)
        },
        (p) => p.turn(B.foreR, 0, -0.55),
      ),
    }
  },
  kneemill: () => {
    // Joints: 0 column, 1 head with the eyes, 2 quill, 3 table, 4 spindle, 5-6 legs, 7-8 feet, 9 crank.
    const green = '#5f7f73'
    const k = new Kit()
    k.on(0)
      .box([2.6, 3, 5.4], green, [-1.2, 0, 5.3], { r: 0.4 })
      .box([3.4, 3.4, 1], 'team', [-0.7, 0, 2.8], { r: 0.3 })
      .box([0.3, 1.7, 2], 'team', [0.12, 0, 6.2], { r: 0.08 })
    k.on(1)
      .box([5.2, 2.1, 1.7], green, [0.3, 0, 9], { r: 0.4 })
      .box([2.1, 2.3, 2.9], 'team', [2.9, 0, 9.2], { r: 0.45 })
      .rod(0.8, 0.8, 1.7, '#3b4048', [2.9, 0, 10.6])
      .ball(0.8, '#3b4048', [2.9, 0, 12.3], { squash: [1, 1, 0.5] })
    // The read-out is its face.
    k.box([0.3, 2.6, 1.35], '#14181f', [4.05, 0, 9.6], { r: 0.12 })
      .box([0.12, 0.55, 0.62], '#ffb02e', [4.22, -0.62, 9.6], { glow: 1, r: 0.05 })
      .box([0.12, 0.55, 0.62], '#ffb02e', [4.22, 0.62, 9.6], { glow: 1, r: 0.05 })
      .box([0.2, 0.95, 0.24], '#2a2f38', [4.25, -0.62, 10.12], { turn: [0.35, 0, 0], r: 0.05 })
      .box([0.2, 0.95, 0.24], '#2a2f38', [4.25, 0.62, 10.12], { turn: [-0.35, 0, 0], r: 0.05 })
    k.on(2)
      .rod(0.72, 0.72, 2.2, '#c3cad3', [2.9, 0, 6.2], steel)
      .on(4)
      .rod(0.5, 0.62, 0.7, '#596069', [2.9, 0, 5.6], steel)
      .add(fluted(2, 2.4, 2.6, 0.45, () => 0.42).rotateX(Math.PI / 2), '#d7ab4a', [2.9, 0, 4.5], steel)
    k.on(3)
      .box([2.4, 6, 0.75], '#aab2bc', [2.1, 0, 3.7], { ...steel, r: 0.12 })
      .box([1.7, 1.8, 1.3], green, [1.8, 0, 2.9], { r: 0.2 })
      .box([0.9, 1.3, 0.7], '#c0392b', [2.4, -1.4, 4.35], { r: 0.1 })
    k.on(9)
      .ring(0.75, 0.13, '#c3cad3', [2.1, 3.3, 3.7], { ...steel, axis: 'y' })
      .ball(0.2, '#15171f', [2.75, 3.5, 3.7])
    for (const [leg, foot, y] of [
      [5, 7, -1.05],
      [6, 8, 1.05],
    ] as const) {
      k.on(leg)
        .limb([-0.4, y, 2.6], [-0.4, y, 1.4], 0.62, '#39424d')
        .on(foot)
        .limb([-0.4, y, 1.3], [-0.4, y, 0.8], 0.5, '#39424d')
        .box([2.2, 1.35, 0.8], '#c98b2f', [0, y, 0.4], { r: 0.25 })
    }
    const bones: Array<Bone> = [
      { parent: -1, at: [-0.4, 0, 2.5] },
      { parent: 0, at: [-1.2, 0, 8.4] },
      { parent: 1, at: [2.9, 0, 7.4] },
      { parent: 0, at: [0, 0, 3] },
      { parent: 2, at: [2.9, 0, 5.6] },
      { parent: 0, at: [-0.4, -1.05, 2.6] },
      { parent: 0, at: [-0.4, 1.05, 2.6] },
      { parent: 5, at: [-0.4, -1.05, 1.4] },
      { parent: 6, at: [-0.4, 1.05, 1.4] },
      { parent: 3, at: [2.1, 3.3, 3.7] },
    ]
    return {
      kit: k,
      bones,
      size: 0.92,
      pose: (p, u, m) => {
        machineWalk(p, m, [5, 6, 7, 8], 0.55, 0.12)
        p.turn(9, 0, m.step * 0.7).turn(4, 0, 0, m.time * (m.wind !== 0 || m.hit !== 0 ? 34 : 4))
        p.turn(1, 0, Math.sin(m.time * 1.4 + m.own * 9) * 0.03)
        // Rears up, then leans the whole head into it.
        p.turn(0, 0, -0.3 * m.wind + 0.55 * m.hit)
          .turn(1, 0, -0.22 * m.wind + 0.38 * m.hit)
          .shift(0.9 * m.hit - 0.3 * m.wind, 0, 0.3 * m.wind)
        machineFall(p, m, u)
      },
    }
  },

  button: () => {
    const k = person(new Kit(), { skin: 4, trousers: '#2f3a52', vest: '#d7f23c', boots: '#22262e', gloves: '#23262e' })
    // Bump cap, ear defenders, safety glasses. By the book.
    k.on(B.head)
      .ball(1.55, 'team', [-0.05, 0, 6.8], { cap: 1.55, squash: [1.02, 1, 0.92] })
      .box([1.1, 1.9, 0.18], 'team', [1.35, 0, 6.98], { r: 0.08 })
      .box([0.24, 2.1, 0.55], '#bfe8ff', [1.36, 0, 6.5], { glow: 0.18, r: 0.12 })
    for (const y of [-1.5, 1.5]) {
      k.rod(0.55, 0.55, 0.45, '#e33f2f', [0, y - (y > 0 ? 0 : 0.45), 6.35], { axis: 'y' })
    }
    // The button came off the machine at some point. It still works.
    k.on(B.tool)
      .rod(0.18, 0.18, 2.6, '#2b3038', [0.15, -1.62, 2.3], { axis: 'x' })
      .rod(1.05, 1.05, 0.7, '#e8c93a', [2.75, -1.62, 2.3], { axis: 'x' })
      .ball(1.0, '#23c552', [3.4, -1.62, 2.3], { squash: [0.62, 1, 1], glow: 0.55 })
    return {
      kit: k,
      bones: PEOPLE,
      size: 0.96,
      pose: people(
        { swing: 0.9, bounce: 0.28, lean: 0.22, arms: 0.4 },
        (p, m) => {
          p.turn(B.armR, 0, 0.55 * m.wind - 1.35 * m.hit)
            .turn(B.foreR, 0, -1.1 * m.wind + 0.9 * m.hit)
            .turn(B.chest, 0, 0.25 * m.hit, -0.45 * m.wind + 0.7 * m.hit)
            .shift(0.55 * m.hit, 0, 0)
            .turn(B.legL, 0, -0.35 * m.hit)
            .turn(B.armL, 0, -0.9)
          aim(p, -0.8 - 0.5 * m.wind + 0.95 * m.hit)
        },
        (p) => p.turn(B.armR, 0, -0.25).turn(B.foreR, 0, -0.75),
      ),
    }
  },
  coolant: () => {
    const k = person(new Kit(), {
      skin: 1,
      trousers: '#1f6f78',
      shirt: '#2b8d92',
      apron: '#175a63',
      sleeves: 'long',
      gloves: '#f0852c',
      boots: '#f0852c',
    })
    // Face shield, tank on the back, lance.
    k.on(B.head)
      .ball(1.52, 'team', [-0.1, 0, 6.7], { cap: 1.45 })
      .ring(1.5, 0.16, '#23262e', [0, 0, 6.95])
      .add(shield(), '#a9e6ff', [0, 0, 0], { glow: 0.15 })
      .ball(0.55, '#3a4048', [1.35, 0, 5.75])
    k.on(B.extra)
      .rod(1.05, 1.05, 2.5, 'team', [-1.65, 0, 3])
      .ball(1.05, 'team', [-1.65, 0, 5.5], { squash: [1, 1, 0.5] })
      .ball(1.05, 'dark', [-1.65, 0, 3], { squash: [1, 1, 0.5] })
      .rod(0.3, 0.3, 0.5, '#c3cad3', [-1.65, 0, 5.9], steel)
      .box([1.2, 2.2, 0.35], '#23262e', [-1, 0, 4.4], { r: 0.1 })
    k.on(B.tool)
      .limb([-0.6, -1.62, 2.3], [3.6, -1.62, 2.3], 0.24, '#3a4048')
      .rod(0.42, 0.24, 1, '#c3cad3', [3.6, -1.62, 2.3], { ...steel, axis: 'x' })
      .box([0.4, 0.35, 1], '#f0852c', [0.5, -1.62, 1.9], { r: 0.1 })
      .limb([-0.6, -1.62, 2.3], [-1.6, -1.1, 3], 0.2, '#f0852c')
    return {
      kit: k,
      bones: PEOPLE,
      size: 1,
      pose: people(
        { swing: 0.6, bounce: 0.2, lean: 0.1, arms: 0.1, waddle: 0.05 },
        (p, m) => {
          const jolt = m.hit * 0.16
          p.turn(B.chest, 0, 0.1 - jolt, 0.45)
            .turn(B.head, 0, 0, -0.35)
            .shift(-jolt * 1.5, 0, -0.18)
            .turn(B.legL, 0, -0.45)
            .turn(B.legR, 0, 0.4)
          p.turn(B.armR, 0, -0.35 * m.wind)
          aim(p, -0.3 + 0.3 * Math.max(m.wind, m.hit, m.back) - 0.12 * m.hit)
        },
        (p) => p.turn(B.armR, 0, -0.45).turn(B.foreR, 0, -0.55).turn(B.armL, -0.75, -1.0).turn(B.foreL, 0, -0.35),
      ),
    }
  },
  vmc: () => {
    // Joints: 0 box, 1 door, 2 ram, 3 cutter, 4 stack light, 5-8 legs, 9 panel.
    const k = new Kit()
    const white = '#eef0ee'
    k.on(0)
      .box([5.6, 7, 7.4], white, [-0.6, 0, 6.1], { r: 0.55 })
      .box([5.8, 7.1, 1.5], 'team', [-0.6, 0, 3.1], { r: 0.4 })
      .box([5.7, 7.1, 0.7], 'dark', [-0.6, 0, 9.2], { r: 0.2 })
      .box([0.5, 5, 4], '#101722', [2.12, 0.1, 6.3], { r: 0.2 })
      .box([0.35, 4.2, 0.4], '#bfe9ff', [2.25, 0.1, 8], { glow: 1, r: 0.05 })
      .box([2.4, 3.2, 1], '#aab2bc', [-1.6, 0, 10.1], { r: 0.2 })
      .rod(0.7, 0.7, 0.35, '#5d646d', [-1.6, -0.6, 10.6])
    k.on(2)
      .box([2.2, 1.9, 2], '#c3cad3', [1, 0.1, 6.6], { ...steel, r: 0.3 })
      .on(3)
      .rod(1.75, 1.75, 0.7, '#4a5059', [2.3, 0.1, 6.6], { ...steel, axis: 'x', sides: 20 })
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.283
      k.box([0.75, 0.55, 0.35], '#e6b43c', [2.95, 0.1 + Math.cos(a) * 1.55, 6.6 + Math.sin(a) * 1.55], {
        ...steel,
        turn: [a, 0, 0],
        r: 0.04,
      })
    }
    k.on(1)
      .box([0.35, 4.9, 4.1], 'team', [2.45, 0.1, 6.3], { r: 0.16 })
      .box([0.3, 3.4, 2.6], '#79c7ea', [2.55, 0.1, 6.5], { glow: 0.5, r: 0.12 })
      .box([0.4, 0.3, 2.4], '#23262e', [2.75, -1.95, 6.2], { r: 0.1 })
    k.on(4)
      .rod(0.34, 0.34, 0.5, '#e8493a', [-2.4, 2.4, 9.6], { glow: 0.7 })
      .rod(0.34, 0.34, 0.5, '#f4b53a', [-2.4, 2.4, 10.1], { glow: 0.7 })
      .rod(0.34, 0.34, 0.5, '#33d06a', [-2.4, 2.4, 10.6], { glow: 1 })
    k.on(9)
      .box([0.6, 1.7, 2.6], '#2b3038', [2, -4.2, 6.6], { r: 0.18 })
      .box([0.2, 1.2, 0.95], '#58d6ff', [2.33, -4.2, 7.25], { glow: 0.9, r: 0.06 })
      .ball(0.28, '#e8493a', [2.35, -4.55, 5.8], { glow: 0.4 })
      .ball(0.24, '#33d06a', [2.35, -3.9, 5.8], { glow: 0.7 })
      .limb([0.8, -3.3, 7.4], [1.8, -4, 7.4], 0.2, '#6a727c')
    for (const [leg, foot, y] of [
      [5, 7, -1.9],
      [6, 8, 1.9],
    ] as const) {
      k.on(leg)
        .limb([-0.5, y, 2.8], [-0.5, y, 1.5], 0.75, '#4a5260')
        .on(foot)
        .limb([-0.5, y, 1.4], [-0.5, y, 0.8], 0.6, '#4a5260')
        .box([2.7, 1.8, 0.85], '#23262e', [-0.1, y, 0.42], { r: 0.28 })
    }
    const bones: Array<Bone> = [
      { parent: -1, at: [-0.5, 0, 2.8] },
      { parent: 0, at: [2.4, 2.6, 6.3] },
      { parent: 0, at: [-2, 0.1, 6.6] },
      { parent: 2, at: [2.3, 0.1, 6.6] },
      { parent: 0, at: [-2.4, 2.4, 9.5] },
      { parent: 0, at: [-0.5, -1.9, 2.8] },
      { parent: 0, at: [-0.5, 1.9, 2.8] },
      { parent: 5, at: [-0.5, -1.9, 1.5] },
      { parent: 6, at: [-0.5, 1.9, 1.5] },
      { parent: 0, at: [0.8, -3.3, 7] },
    ]
    return {
      kit: k,
      bones,
      size: 0.88,
      pose: (p, u, m) => {
        machineWalk(p, m, [5, 6, 7, 8], 0.5, 0.14)
        p.turn(9, 0, 0, Math.sin(m.step) * 0.12 * m.go).turn(3, m.time * 26 * (m.wind + m.hit > 0 ? 1 : 0.1))
        // Door open, spindle out, spindle in, door shut.
        p.turn(1, 0, 0, 1.9 * Math.min(1, m.wind * 1.6 + m.hit + m.back))
          .turn(0, 0, -0.16 * m.wind + 0.4 * m.hit)
          .shift(-0.5 * m.wind + 2.1 * m.hit, 0, 0.2 * m.wind)
        p.turn(2, 0, -0.1 * m.wind).slide(2, -1.7 + 0.4 * m.wind + 3.6 * m.hit)
        machineFall(p, m, u)
      },
    }
  },

  programmer: () => {
    const k = person(new Kit(), {
      skin: 3,
      trousers: '#5b6577',
      shirt: '#23262e',
      sleeves: 'long',
      boots: '#e9edf2',
      nose: 0.28,
    })
    // Hair that has not been told it is morning. Screen in the glasses.
    const hair = '#7a4a24'
    k.on(B.head).ball(1.5, hair, [-0.15, 0, 6.6], { cap: 1.35 })
    for (const [a, l] of [
      [-0.9, 0.9],
      [-0.3, 1.2],
      [0.35, 1.05],
      [0.95, 0.85],
    ] as const) {
      k.rod(0.5, 0.06, l, hair, [-0.1, a, 7.6], { turn: [-a * 0.7, -0.3 + a * 0.3, 0], sides: 7 })
    }
    for (const y of [-0.52, 0.52]) {
      k.box([0.12, 0.72, 0.56], '#8ff0ff', [1.48, y, 6.48], { glow: 1, r: 0.1 }).ring(
        0.42,
        0.08,
        '#15171f',
        [1.46, y, 6.48],
        { axis: 'x' },
      )
    }
    k.on(B.extra)
      .box([1.1, 2, 2.5], 'team', [-1.35, 0, 4], { r: 0.35 })
      .box([0.5, 1.5, 1], 'dark', [-1.9, 0, 3.6], { r: 0.2 })
    k.on(B.chest)
      .box([1.62, 0.36, 2.2], 'team', [0, -0.8, 4.1], { r: 0.1 })
      .box([1.62, 0.36, 2.2], 'team', [0, 0.8, 4.1], { r: 0.1 })
    // Laptop on the left arm, coffee in the right hand.
    k.on(B.foreL)
      .box([2, 2.7, 0.2], '#c3cad3', [0.7, 1, 2.05], { ...steel, r: 0.07 })
      .box([0.2, 2.7, 1.8], '#c3cad3', [1.75, 1, 2.95], { ...steel, r: 0.07, turn: [0, 0.25, 0] })
      .box([0.1, 2.4, 1.5], '#63e6ff', [1.6, 1, 2.95], { glow: 1, r: 0.04, turn: [0, 0.25, 0] })
    k.on(B.tool)
      .rod(0.42, 0.52, 1.2, '#f4f1e6', [0.35, -1.75, 2])
      .rod(0.55, 0.55, 0.2, '#6b3f22', [0.35, -1.75, 3.15])
      .rod(0.5, 0.52, 0.4, 'team', [0.35, -1.75, 2.35])
    return {
      kit: k,
      bones: PEOPLE,
      size: 0.98,
      pose: people(
        { swing: 0.5, bounce: 0.18, lean: 0.1, arms: 0.05, hunch: 0.24 },
        (p, m) => {
          // Types, types, types. Then points.
          const tap = m.wind > 0 ? Math.sin(m.time * 38) * 0.14 : 0
          p.turn(B.armR, 0.55 * m.wind, -0.55 * m.wind - 2.1 * m.hit + tap)
            .turn(B.foreR, 0.6 * m.wind, -0.7 * m.wind + 1.4 * m.hit)
            .turn(B.chest, 0, 0.12 * m.wind - 0.35 * m.hit, 0.3 * m.wind - 0.5 * m.hit)
            .turn(B.head, 0, 0.1 * m.wind - 0.3 * m.hit)
            .shift(0, 0, 0.2 * m.hit)
        },
        (p) => p.turn(B.armL, -0.35, -0.75).turn(B.foreL, 0, -0.55).turn(B.foreR, 0, -0.55),
      ),
    }
  },
  probe: () => {
    const k = person(new Kit(), {
      skin: 2,
      trousers: '#33394a',
      shirt: '#e9edf2',
      coat: '#e9edf2',
      sleeves: 'long',
      gloves: '#5bb7e8',
      boots: '#4a5260',
    })
    // Clean-room hood, one big eye piece.
    k.on(B.head)
      .ball(1.58, 'team', [-0.12, 0, 6.4], { cap: 1.95 })
      .box([0.3, 2, 0.75], '#1a1f2a', [1.3, 0, 6.5], { r: 0.14 })
      .rod(0.46, 0.52, 0.55, '#2b3038', [1.35, -0.5, 6.5], { axis: 'x' })
      .ball(0.4, '#ff3b4a', [1.85, -0.5, 6.5], { squash: [0.4, 1, 1], glow: 1 })
    k.on(B.chest).box([1.8, 0.5, 2.2], 'team', [-0.1, 0, 4.05], { r: 0.15 })
    // The probe: long stylus, ruby on the end.
    k.on(B.tool)
      .limb([-1.3, -1.62, 2.3], [2.2, -1.62, 2.3], 0.42, 'team')
      .rod(0.3, 0.2, 3, '#e9edf2', [2.2, -1.62, 2.3], { axis: 'x' })
      .rod(0.11, 0.11, 2.3, '#f4f7fa', [5.2, -1.62, 2.3], { axis: 'x' })
      .ball(0.36, '#ff2447', [7.6, -1.62, 2.3], { glow: 1 })
      .ring(0.46, 0.12, '#39f08a', [1.4, -1.62, 2.3], { axis: 'x', glow: 0.9 })
      .rod(0.24, 0.24, 1.6, '#23262e', [0, -1.62, 2.95], { axis: 'x' })
    return {
      kit: k,
      bones: PEOPLE,
      size: 0.98,
      pose: people(
        { swing: 0.6, bounce: 0.15, lean: 0.14, arms: 0.1 },
        (p, m) => {
          // Down on one knee, still, then the kick.
          const f = Math.max(m.wind > 0 ? Math.min(1, m.wind * 3) : 0, m.hit, m.back)
          p.shift(-0.5 * m.hit, 0, -0.95 * f)
            .turn(B.legL, 0, -1.35 * f)
            .turn(B.shinL, 0, 1.4 * f)
            .turn(B.legR, 0, 0.35 * f)
            .turn(B.shinR, 0, 1.25 * f)
          p.turn(B.armR, 0, -0.75 * f - 0.4 * m.hit)
            .turn(B.foreR, 0, 0.35 * f)
            .turn(B.armL, -0.7 * f, -1.0 * f)
            .turn(B.chest, 0, 0.12 * f - 0.2 * m.hit, 0.35 * f)
            .turn(B.head, 0.1 * f, 0.05 * f, -0.3 * f)
          aim(p, -0.85 * (1 - f) - 0.14 * m.hit)
        },
        (p) => p.turn(B.armR, 0, -0.35).turn(B.foreR, 0, -0.45),
      ),
    }
  },
  trunnion: () => {
    // Joints: 0 base, 1 cradle, 2 table, 3-6 legs, 7-10 shins.
    const k = new Kit()
    k.on(0)
      .box([4.6, 5.6, 1.5], '#e9edf2', [0, 0, 3.3], { r: 0.5 })
      .box([4.7, 5.7, 0.5], 'team', [0, 0, 3.55], { r: 0.15 })
      .box([2.4, 1.3, 5], '#e9edf2', [0, -3.4, 5.6], { r: 0.45 })
      .box([2.4, 1.3, 5], '#e9edf2', [0, 3.4, 5.6], { r: 0.45 })
      .rod(1.05, 1.05, 0.5, 'team', [0, -4.4, 7], { axis: 'y' })
      .rod(1.05, 1.05, 0.5, 'team', [0, 3.9, 7], { axis: 'y' })
      .box([0.3, 1.3, 0.5], '#58f0ff', [2.35, -0.75, 3.05], { glow: 1, r: 0.08 })
      .box([0.3, 1.3, 0.5], '#58f0ff', [2.35, 0.75, 3.05], { glow: 1, r: 0.08 })
    k.on(1)
      .box([3.2, 5.4, 0.9], '#4a5260', [0, 0, 5.9], { r: 0.25 })
      .box([1.3, 0.8, 2], '#4a5260', [0, -2.5, 6.7], { r: 0.2 })
      .box([1.3, 0.8, 2], '#4a5260', [0, 2.5, 6.7], { r: 0.2 })
    k.on(2)
      .rod(2.35, 2.35, 0.8, '#c3cad3', [0, 0, 6.4], { ...steel, sides: 28 })
      .box([1.5, 1.5, 1.7], 'team', [0, 0, 8], { r: 0.2 })
      .box([0.9, 0.9, 1], '#e6b43c', [0, 0, 9.2], { ...steel, r: 0.1 })
    // Four clamps that become four blades when it spins.
    for (let i = 0; i < 4; i++) {
      const a = i * 1.5708
      k.box([3, 0.65, 0.5], '#e6b43c', [Math.cos(a) * 2.5, Math.sin(a) * 2.5, 7.35], {
        ...steel,
        turn: [0, 0, a],
        r: 0.08,
      }).rod(0.3, 0.3, 0.9, '#3a4048', [Math.cos(a) * 2, Math.sin(a) * 2, 7.2], steel)
    }
    const legs: Array<Bone> = []
    for (const [i, [x, y]] of (
      [
        [1.8, -2.4],
        [1.8, 2.4],
        [-1.8, -2.4],
        [-1.8, 2.4],
      ] as const
    ).entries()) {
      const [ox, oy] = [x * 1.75, y * 1.6]
      k.on(3 + i)
        .ball(0.75, 'dark', [x, y, 3.2])
        .limb([x, y, 3.2], [ox, oy, 3.9], 0.45, '#4a5260')
        .on(7 + i)
        .ball(0.55, 'team', [ox, oy, 3.9])
        .limb([ox, oy, 3.9], [ox * 1.12, oy * 1.1, 0.5], 0.36, '#2b3038')
        .ball(0.5, '#e6b43c', [ox * 1.12, oy * 1.1, 0.42])
      legs.push({ parent: 0, at: [x, y, 3.2] })
    }
    for (const [i, [x, y]] of (
      [
        [1.8, -2.4],
        [1.8, 2.4],
        [-1.8, -2.4],
        [-1.8, 2.4],
      ] as const
    ).entries()) {
      legs.push({ parent: 3 + i, at: [x * 1.75, y * 1.6, 3.9] })
    }
    const bones: Array<Bone> = [
      { parent: -1, at: [0, 0, 3] },
      { parent: 0, at: [0, 0, 7] },
      { parent: 1, at: [0, 0, 6.4] },
      ...legs,
    ]
    return {
      kit: k,
      bones,
      size: 0.86,
      pose: (p, u, m) => {
        for (let i = 0; i < 4; i++) {
          const s = Math.sin(m.step * 1.3 + (i === 0 || i === 3 ? 0 : Math.PI))
          p.turn(3 + i, 0, 0, s * 0.35 * m.go).turn(
            7 + i,
            (i % 2 !== 0 ? 1 : -1) *
              Math.max(0, Math.cos(m.step * 1.3 + (i === 0 || i === 3 ? 0 : Math.PI))) *
              0.35 *
              m.go,
          )
        }
        p.shift(0, 0, Math.sin(m.step * 2.6) * 0.12 * m.go - 0.7 * m.wind + 0.5 * m.hit)
        // Tilts, squats, and lets go.
        p.turn(1, 0, Math.sin(m.time * 1.1 + m.own * 7) * 0.25 * (1 - m.wind) * (1 - m.hit) - 0.5 * m.wind).turn(
          2,
          0,
          0,
          m.time * 1.2 - 2.4 * m.wind + 11 * (m.hit + (1 - m.back) * (m.back > 0 ? 1 : 0)),
        )
        p.turn(0, 0, 0, -0.5 * m.wind + 0.6 * m.hit)
        machineFall(p, m, u)
      },
    }
  },

  cobot: () => {
    // Joints: 0 base, 1 shoulder, 2 elbow, 3 wrist, 4-5 wheels.
    const k = new Kit()
    k.on(0)
      .box([3.4, 2.9, 1.5], 'team', [0, 0, 1.35], { r: 0.45 })
      .box([3.5, 3, 0.35], '#1b2029', [0, 0, 0.8], { r: 0.1 })
      .box([0.25, 1.9, 0.42], '#7df9ff', [1.7, 0, 1.55], { glow: 1, r: 0.12 })
      .rod(1, 0.85, 0.8, '#e9edf2', [-0.2, 0, 2.1])
    k.on(1)
      .ball(0.92, 'dark', [-0.2, 0, 3.2])
      .limb([-0.2, 0, 3.2], [-0.2, 0, 5.8], 0.6, '#e9edf2')
      .on(2)
      .ball(0.85, 'team', [-0.2, 0, 6])
      .limb([-0.2, 0, 6], [2.2, 0, 6.6], 0.5, '#e9edf2')
      .on(3)
      .ball(0.65, 'dark', [2.3, 0, 6.6])
      .rod(0.55, 0.5, 0.8, '#e9edf2', [2.3, 0, 6.6], { axis: 'x' })
      .ring(0.56, 0.12, '#7df9ff', [2.9, 0, 6.6], { axis: 'x', glow: 1 })
    for (const y of [-0.5, 0.5]) {
      k.box([1.3, 0.28, 0.6], '#3a4048', [3.8, y, 6.6], { ...steel, r: 0.08, turn: [0, 0, y * -0.35] })
    }
    for (const [b, y] of [
      [4, -1.35],
      [5, 1.35],
    ] as const) {
      k.on(b)
        .rod(0.8, 0.8, 0.5, '#23262e', [0, y - 0.25, 0.8], { axis: 'y' })
        .box([1.1, 0.54, 0.22], '#8b929c', [0, y, 0.8], { r: 0.03 })
    }
    const bones: Array<Bone> = [
      { parent: -1, at: [0, 0, 0.8] },
      { parent: 0, at: [-0.2, 0, 3.2] },
      { parent: 1, at: [-0.2, 0, 6] },
      { parent: 2, at: [2.3, 0, 6.6] },
      { parent: 0, at: [0, -1.35, 0.8] },
      { parent: 0, at: [0, 1.35, 0.8] },
    ]
    return {
      kit: k,
      bones,
      size: 1,
      pose: (p, u, m) => {
        const w = u.walked / 0.8
        p.turn(4, 0, w)
          .turn(5, 0, w)
          .turn(0, 0, -0.07 * m.go)
        p.turn(
          1,
          0,
          0.12 * m.go + Math.sin(m.time * 1.7 + m.own * 9) * 0.05,
          Math.sin(m.time * 0.8 + m.own * 9) * 0.25 * (1 - m.wind),
        ).turn(2, 0, Math.sin(m.time * 1.3 + m.own * 4) * 0.08)
        // Coils up like a snake and strikes like a forklift.
        p.turn(1, 0, -0.75 * m.wind + 1.05 * m.hit)
          .turn(2, 0, 0.35 * m.wind + 0.15 * m.hit)
          .turn(3, 0, 0.3 * m.wind - 0.4 * m.hit)
        machineFall(p, m, u)
      },
    }
  },
  drone: () => {
    // Joints: 0 body, 1-4 rotors, 5 pallet.
    const k = new Kit()
    k.on(0)
      .box([2.6, 2.2, 1.1], 'team', [0, 0, 1.6], { r: 0.45 })
      .box([0.3, 1.4, 0.5], '#7df9ff', [1.3, 0, 1.6], { glow: 1, r: 0.12 })
      .box([1.6, 1.4, 0.4], 'dark', [0, 0, 2.2], { r: 0.15 })
    const at: Array<[number, number]> = [
      [2, -2],
      [2, 2],
      [-2, -2],
      [-2, 2],
    ]
    for (const [x, y] of at) {
      k.limb([x * 0.4, y * 0.4, 1.7], [x, y, 2], 0.22, '#2b3038')
        .rod(0.35, 0.3, 0.7, '#c3cad3', [x, y, 1.8], steel)
        .ring(1.35, 0.1, 'dark', [x, y, 2.3])
    }
    at.forEach(([x, y], i) =>
      k
        .on(1 + i)
        .box([2.5, 0.26, 0.06], '#dfe5ec', [x, y, 2.55], { r: 0 })
        .box([0.26, 2.5, 0.06], '#dfe5ec', [x, y, 2.55], { r: 0 }),
    )
    k.on(5)
      .box([2.8, 2.4, 0.22], '#c99a5b', [0, 0, 0.15], { r: 0.03 })
      .box([2.8, 0.4, 0.4], '#b5854a', [0, -0.9, -0.15], { r: 0.03 })
      .box([2.8, 0.4, 0.4], '#b5854a', [0, 0.9, -0.15], { r: 0.03 })
      .box([1.2, 1.2, 0.8], '#8b929c', [0.3, 0, 0.6], { ...steel, r: 0.1 })
    for (const [x, y] of at) {
      k.limb([x * 0.5, y * 0.45, 0.2], [x * 0.3, y * 0.3, 1.2], 0.06, '#23262e')
    }
    const bones: Array<Bone> = [
      { parent: -1, at: [0, 0, 1.6] },
      ...at.map(([x, y]) => ({ parent: 0, at: [x, y, 2.4] satisfies V3 })),
      { parent: 0, at: [0, 0, 1.4] },
    ]
    return {
      kit: k,
      bones,
      size: 1.05,
      pose: (p, _u, m) => {
        const w = m.time * (m.down > 0 ? 6 : 47)
        for (let i = 0; i < 4; i++) {
          p.turn(1 + i, 0, 0, i % 2 !== 0 ? w : -w)
        }
        p.turn(0, Math.sin(m.time * 1.9 + m.own * 9) * 0.07, 0.22 * m.go - 0.25 * m.wind + 0.4 * m.hit)
          .turn(5, 0, -0.2 * m.go - 0.3 * m.hit + Math.sin(m.time * 2.3 + m.own * 5) * 0.08)
          .shift(0, 0, 0.5 * m.wind - 0.8 * m.hit)
        if (m.down > 0) {
          p.turn(0, m.down * 5, m.down * 3, 0)
        }
      },
    }
  },
  cell: () => {
    // Joints: 0 base, 1 turret, 2 lower arm, 3 upper arm, 4 wrist, 5 beacon, 6-11 track wheels.
    const k = new Kit()
    k.on(0)
      .box([7.6, 6, 1.5], 'team', [0, 0, 2.5], { r: 0.35 })
      .box([7.7, 6.1, 0.4], '#1b2029', [0, 0, 1.95], { r: 0.1 })
    for (const y of [-2.9, 2.9]) {
      k.box([8, 1.3, 1.7], '#23262e', [0, y, 0.9], { r: 0.6 }).box([7, 1.36, 0.28], '#5d646d', [0, y, 0.9], { r: 0.1 })
    }
    // Its own fence, for safety. Of whom is not stated.
    for (const [x, y] of [
      [-3.5, -2.7],
      [-3.5, 2.7],
      [3.5, -2.7],
      [3.5, 2.7],
    ] as const) {
      k.rod(0.16, 0.16, 3.4, '#f4c22e', [x, y, 3.1])
    }
    for (const z of [4.4, 6.2]) {
      k.box([7, 0.13, 0.13], '#f4c22e', [0, -2.7, z], { r: 0 })
        .box([7, 0.13, 0.13], '#f4c22e', [0, 2.7, z], { r: 0 })
        .box([0.13, 5.4, 0.13], '#f4c22e', [-3.5, 0, z], { r: 0 })
    }
    k.box([1.9, 3.6, 2.6], '#e9edf2', [-2.3, 0, 4.4], { r: 0.25 })
      .box([0.2, 1.4, 0.9], '#7df9ff', [-1.3, -0.8, 5], { glow: 1, r: 0.06 })
      .box([0.3, 3.8, 0.45], '#7df9ff', [3.85, 0, 2.55], { glow: 1, r: 0.12 })
    k.on(1)
      .rod(1.35, 1.15, 1.2, '#2b3038', [0.7, 0, 3.2])
      .on(2)
      .ball(1.15, 'dark', [0.7, 0, 4.7])
      .limb([0.7, 0, 4.7], [-0.4, 0, 8.6], 0.8, '#f0852c')
      .on(3)
      .ball(1.05, 'dark', [-0.4, 0, 8.8])
      .limb([-0.4, 0, 8.8], [4.2, 0, 9.6], 0.65, '#f0852c')
      .on(4)
      .ball(0.8, 'dark', [4.3, 0, 9.6])
      .box([1.3, 1.3, 1.6], '#3a4048', [4.6, 0, 8.7], { r: 0.2 })
      .rod(1.5, 1.5, 0.4, '#c3cad3', [4.6, 0, 7.4], { ...steel, sides: 24 })
      .rod(0.4, 0.4, 0.7, '#e6b43c', [4.6, 0, 6.9], steel)
    k.on(5).rod(0.5, 0.42, 0.8, '#ff9d2e', [-2.9, 1.3, 5.7], { glow: 1 })
    const bones: Array<Bone> = [
      { parent: -1, at: [0, 0, 1.6] },
      { parent: 0, at: [0.7, 0, 3.2] },
      { parent: 1, at: [0.7, 0, 4.7] },
      { parent: 2, at: [-0.4, 0, 8.8] },
      { parent: 3, at: [4.3, 0, 9.6] },
      { parent: 0, at: [-2.9, 1.3, 5.7] },
    ]
    return {
      kit: k,
      bones,
      size: 0.84,
      pose: (p, u, m) => {
        p.turn(0, 0, Math.sin(u.walked * 1.7) * 0.018 * m.go).shift(0, 0, Math.sin(u.walked * 3.1) * 0.06 * m.go)
        p.turn(1, 0, 0, Math.sin(m.time * 0.9 + m.own * 9) * 0.5 * (1 - m.wind) * (1 - m.hit)).turn(
          2,
          0,
          Math.sin(m.time * 1.3 + m.own * 5) * 0.08,
        )
        p.turn(2, 0, -0.55 * m.wind + 1.15 * m.hit)
          .turn(3, 0, -0.35 * m.wind + 0.35 * m.hit)
          .turn(4, 0, 0.4 * m.wind - 0.6 * m.hit)
          .turn(0, 0, -0.05 * m.wind + 0.08 * m.hit)
        machineFall(p, m, u)
      },
    }
  },
}

const shield = () => {
  const k = new Kit()
  k.rod(1.62, 1.55, 1.7, '#fff', [0.08, 0, 5.45], { sides: 20 })
  const g = k.done()
  // Only the front of the tube.
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    if (p.getX(i) < 0.35) {
      p.setX(i, 0.35)
    }
  }
  g.deleteAttribute('kit')
  g.deleteAttribute('color')
  return g
}
const machineWalk = (
  p: Pose,
  m: Moment,
  [a, b, c, d]: [number, number, number, number],
  swing: number,
  rock: number,
) => {
  const s = Math.sin(m.step)
  const q = Math.cos(m.step)
  p.turn(a, 0, -s * swing * m.go)
    .turn(b, 0, s * swing * m.go)
    .turn(c, 0, Math.max(0, q) * swing * m.go)
    .turn(d, 0, Math.max(0, -q) * swing * m.go)
  p.turn(0, rock * q * m.go, 0.05 * m.go).shift(0, 0, Math.abs(q) * 0.3 * m.go)
}
/** Machines do not faint. They tip. */
const machineFall = (p: Pose, m: Moment, u: Unit) => {
  if (m.stun > 0) {
    p.turn(0, Math.sin(m.time * 16) * 0.12 * Math.min(1, m.stun * 3), -0.18 * Math.min(1, m.stun * 3))
  }
  if (m.down > 0) {
    const f = Math.min(1, m.down * 3)
    const g = f * f
    p.turn(0, 0.25 * g * (m.own > 0.5 ? 1 : -1), -1.42 * g).shift(
      -0.6 * g,
      0,
      -(p.n > 8 ? 0.9 : 0.1) * g + u.k.r * 0.42 * g,
    )
  }
}
const made = new Map<KindId, Look>()
export const lookOf = (id: KindId): Look => {
  let l = made.get(id)
  if (!l) {
    const { kit, ...rest } = MAKE[id]()
    made.set(id, (l = { ...rest, geometry: kit.done() }))
  }
  return l
}
/** Joints that turn all the time go straight to where they should be. */
export const SPIN: Partial<Record<KindId, Array<number>>> = {
  kneemill: [4, 9],
  vmc: [3],
  trunnion: [2],
  cobot: [4, 5],
  drone: [1, 2, 3, 4],
}
