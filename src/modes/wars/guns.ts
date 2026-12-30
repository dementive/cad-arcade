import type { BufferGeometry } from 'three'
import { type Bone, Kit, type V3 } from './puppet'
import { vise } from './shops'
import type { TurretId } from './turrets'

/*
 * The turrets as you see them, and the platforms they stand on. A turret faces +X and stands on z = 0. Joints:
 * 0 the stand, 1 turns, 2 tips up and down, 3 and 4 whatever else moves. A platform is part of the building: legs go
 * down through the roof, a ladder up the front, a rail in the color of the shop.
 */

/** How a turret stands right now. `kick` is 1 when it has just gone off and 0 a moment later; `load` runs 0..1. */
export interface Stance {
  yaw: number
  pitch: number
  kick: number
  load: number
  time: number
  since: number
  shots: number
  live: boolean
}
interface Set {
  turn: (b: number, x?: number, y?: number, z?: number) => Set
  slide: (b: number, x?: number, y?: number, z?: number) => Set
}
export interface Model {
  geometry: BufferGeometry
  bones: Array<Bone>
  tip: V3
  on: number
  pose: (p: Set, m: Stance) => void
}

const STEEL = '#c3cad3'
const IRON = '#3a4048'
const INK = '#23262e'
const AXLE = 3.4
/** Joints for something that turns, tips and has one more part that moves. */
const joints = (...more: Array<Bone>): Array<Bone> => [
  { parent: -1, at: [0, 0, 0] },
  { parent: 0, at: [0, 0, 1.4] },
  { parent: 1, at: [0, 0, AXLE] },
  ...more,
]
const aim = (p: Set, m: Stance) => p.turn(1, 0, 0, m.yaw).turn(2, 0, m.pitch)
/** The round foot most of them stand on. */
const foot = (k: Kit) =>
  k.on(0).rod(2.1, 1.7, 0.8, IRON, [0, 0, 0]).ring(1.9, 0.2, 'team', [0, 0, 0.8]).on(1).rod(1.2, 1, 1, INK, [0, 0, 0.8])
/** Cheeks that hold the barrel. */
const fork = (k: Kit, color: string, wide = 1.35) => {
  for (const y of [-wide, wide]) {
    k.box([1.5, 0.4, 3], color, [0, y, 2.9], { r: 0.15 }).rod(
      0.42,
      0.42,
      0.3,
      STEEL,
      [0, y > 0 ? y + 0.15 : y - 0.45, AXLE],
      { axis: 'y', metal: 0.8 },
    )
  }
  return k
}

export const HOOK = { reach: 36, high: 11 }

const BUILD: Record<TurretId, () => { kit: Kit; bones: Array<Bone>; tip: V3; on?: number; pose: Model['pose'] }> = {
  // Hand tools: wood, string and optimism.
  rivet: () => {
    const k = new Kit()
    const wood = '#a8764a'
    k.on(0)
    for (const a of [0.5, 2.6, 4.7]) {
      k.limb([Math.cos(a) * 2, Math.sin(a) * 2, 0], [0, 0, 2.3], 0.24, wood)
    }
    k.on(1).rod(0.8, 0.8, 0.8, IRON, [0, 0, 1.8])
    fork(k, wood, 1.2)
    k.on(2)
      .box([3, 1.7, 1.7], 'team', [-0.2, 0, AXLE], { r: 0.35 })
      .rod(0.42, 0.34, 3, STEEL, [1.2, 0, AXLE], { axis: 'x', metal: 0.9 })
      .rod(0.62, 0.62, 0.7, '#c08a3a', [3.7, 0, AXLE], { axis: 'x', metal: 0.8 })
      .limb([-1.6, 0, AXLE], [-2.6, 0, AXLE - 1.1], 0.26, wood)
    k.on(3).rod(1.25, 1.25, 1, '#c08a3a', [-0.5, 0, AXLE + 1.1], { metal: 0.6 })
    for (let i = 0; i < 6; i++) {
      k.rod(0.2, 0.2, 0.5, STEEL, [-0.5 + Math.cos(i * 1.047) * 0.85, Math.sin(i * 1.047) * 0.85, AXLE + 2], {
        metal: 1,
        sides: 8,
      })
    }
    return {
      kit: k,
      bones: joints({ parent: 2, at: [-0.5, 0, AXLE] }),
      tip: [4.5, 0, AXLE],
      pose: (p, m) =>
        aim(p, m)
          .slide(2, -0.35 * m.kick)
          .turn(3, 0, 0, (m.shots + 1 - m.kick) * 1.047),
    }
  },
  bucket: () => {
    const k = new Kit()
    const wood = '#98683f'
    k.on(0).rod(2.1, 1.7, 0.6, IRON, [0, 0, 0])
    k.on(1)
    for (const y of [-1.6, 1.6]) {
      k.box([6, 0.5, 0.7], wood, [-0.4, y, 1], { r: 0.1 })
        .limb([1.4, y, 1.2], [0.4, y, 4.8], 0.28, wood)
        .limb([-2, y, 1.2], [0.2, y, 4.6], 0.24, wood)
    }
    k.box([0.5, 3.6, 0.6], wood, [-3, 0, 1], { r: 0.1 }).box([0.7, 3.8, 0.7], 'team', [1.1, 0, 4.7], { r: 0.2 })
    // The arm lies back, bucket full; going off it comes up against the crossbar.
    k.on(2)
      .box([6.4, 0.55, 0.55], '#b28252', [-2.2, 0, AXLE], { r: 0.12 })
      .box([1.5, 1.6, 1.6], IRON, [1.5, 0, AXLE - 0.3], { r: 0.25 })
      .rod(1, 1.5, 1.7, '#8b929c', [-5.2, 0, AXLE + 0.1], { metal: 0.7 })
      .ring(1.5, 0.14, IRON, [-5.2, 0, AXLE + 1.8])
    k.on(3)
    for (let i = 0; i < 7; i++) {
      k.box(
        [0.9, 0.5, 0.5],
        i % 2 !== 0 ? '#c3a24a' : STEEL,
        [-5.2 + Math.cos(i * 2.4) * 0.8, Math.sin(i * 2.4) * 0.8, AXLE + 1.9 + (i % 3) * 0.25],
        { turn: [i, i * 2, 0], metal: 0.9, r: 0.08 },
      )
    }
    return {
      kit: k,
      bones: joints({ parent: 2, at: [-5.2, 0, AXLE] }),
      tip: [-5.2, 0, AXLE + 2],
      on: 2,
      pose: (p, m) => {
        const up = m.since < 0.09 ? m.since / 0.09 : m.since < 0.5 ? 1 : 1 - Math.min(1, (m.since - 0.5) / 1.4)
        p.turn(1, 0, 0, m.yaw).turn(2, 0, -0.42 + 1.75 * up)
        // Empty until somebody has shoveled it full again.
        p.slide(3, 0, 0, m.since < 2 ? -13 : 0)
      },
    }
  },
  drill: () => {
    const k = new Kit()
    const wood = '#8d5f39'
    foot(k)
    fork(k, wood, 0.95)
    k.on(2)
      .box([6.6, 0.9, 0.9], wood, [-0.3, 0, AXLE], { r: 0.15 })
      .box([1, 1.5, 1.3], 'team', [2.2, 0, AXLE], { r: 0.2 })
    for (const y of [-1, 1]) {
      k.limb([2.4, y * 0.6, AXLE], [1.9, y * 2.6, AXLE], 0.27, '#5d6670', { metal: 0.6 })
        .limb([1.9, y * 2.6, AXLE], [0.9, y * 4.1, AXLE], 0.2, '#5d6670', { metal: 0.6 })
        .limb([0.9, y * 4.1, AXLE], [-1.6, 0, AXLE + 0.55], 0.06, '#efe3c8')
    }
    // A long-series drill, a bit bent.
    k.on(3)
      .rod(0.36, 0.36, 4.4, '#d7ab4a', [-1.4, 0, AXLE + 0.75], { axis: 'x', metal: 0.9 })
      .rod(0.36, 0.03, 0.7, '#ffe08a', [3, 0, AXLE + 0.75], { axis: 'x', metal: 0.9 })
    for (let i = 0; i < 5; i++) {
      k.box([0.22, 0.86, 0.22], '#7a5b1c', [-0.6 + i * 0.75, 0, AXLE + 0.75], { turn: [i * 1.1, 0, 0.5], r: 0.03 })
    }
    return {
      kit: k,
      bones: joints({ parent: 2, at: [0, 0, AXLE] }),
      tip: [3.7, 0, AXLE + 0.75],
      pose: (p, m) =>
        aim(p, m)
          .slide(2, -0.5 * m.kick)
          .slide(3, m.load < 0.5 ? 0 : -1.4 * (1 - m.load) * 2, 0, m.load < 0.5 ? -13 : 0),
    }
  },

  // Manual mills: cast iron, grease and gravity.
  grease: () => {
    const k = new Kit()
    foot(k)
    fork(k, '#4f7f9e', 1.25)
    k.on(2)
      .rod(0.95, 0.95, 4.6, '#d8452f', [-2.9, 0, AXLE], { axis: 'x' })
      .rod(0.98, 0.98, 0.5, STEEL, [-3.2, 0, AXLE], { axis: 'x', metal: 0.9 })
      .rod(1.05, 0.7, 1, STEEL, [1.7, 0, AXLE], { axis: 'x', metal: 0.9 })
      .rod(0.24, 0.24, 2, IRON, [2.6, 0, AXLE], { axis: 'x' })
      .rod(0.42, 0.3, 0.7, '#c08a3a', [4.4, 0, AXLE], { axis: 'x', metal: 0.8 })
      .box([1.3, 0.3, 0.9], 'team', [-0.6, 0, AXLE + 1], { r: 0.1 })
    k.on(3)
      .limb([1.7, 0, AXLE + 0.8], [-2.4, 0, AXLE + 2.6], 0.2, STEEL, { metal: 0.9 })
      .ball(0.42, INK, [-2.5, 0, AXLE + 2.65])
    return {
      kit: k,
      bones: joints({ parent: 2, at: [1.7, 0, AXLE + 0.8] }),
      tip: [5.1, 0, AXLE],
      pose: (p, m) => aim(p, m).turn(3, 0, 0.32 * m.kick - (m.live ? 0 : 0.1)),
    }
  },
  hoist: () => {
    const k = new Kit()
    const y = '#f4c22e'
    const { reach, high } = HOOK
    k.on(0).rod(1, 0.85, high, y, [0, 0, 0]).rod(2, 1.8, 0.9, IRON, [0, 0, 0])
    k.on(1)
      .box([reach + 3, 0.95, 1.3], y, [reach / 2 - 0.5, 0, high], { r: 0.15 })
      .box([2.8, 2.2, 2.2], IRON, [-2, 0, high], { r: 0.2 })
      .limb([0, 0, high + 4], [reach * 0.75, 0, high + 0.6], 0.16, IRON)
      .limb([0, 0, high + 4], [-2.6, 0, high + 0.8], 0.16, IRON)
      .rod(0.45, 0.35, 4, y, [0, 0, high])
    for (let i = 0; i < 6; i++) {
      k.box([0.8, 1, 1.34], INK, [3 + i * 4, 0, high], { r: 0.02, turn: [0, 0.5, 0] })
    }
    k.on(2).box([2, 1.8, 1.1], 'team', [0, 0, high - 1], { r: 0.2 })
    k.on(3)
      .rod(0.12, 0.12, 5, '#2b3038', [0, 0, high - 6])
      .on(4)
    vise(k, [0, 0, high - 8])
    return {
      kit: k,
      bones: [
        { parent: -1, at: [0, 0, 0] },
        { parent: 0, at: [0, 0, 0] },
        { parent: 1, at: [0, 0, high] },
        { parent: 2, at: [0, 0, high] },
        { parent: 3, at: [0, 0, high - 6] },
      ],
      tip: [0, 0, 0],
      pose: () => {},
    }
  },
  tailstock: () => {
    const k = new Kit()
    const green = '#4d7a63'
    foot(k)
    k.on(1).box([3.4, 2.7, 0.9], IRON, [0, 0, 2], { r: 0.2, metal: 0.4 })
    k.on(2)
      .box([3.4, 2.5, 2.7], green, [-0.6, 0, AXLE], { r: 0.6 })
      .box([2.4, 1.9, 0.6], 'team', [-0.6, 0, AXLE + 1.45], { r: 0.2 })
      .rod(1.05, 0.95, 1.6, green, [1, 0, AXLE], { axis: 'x' })
      .ring(1, 0.16, STEEL, [2.6, 0, AXLE], { axis: 'x', metal: 1 })
      .limb([-0.4, -0.8, AXLE + 1.4], [-1.1, -0.8, AXLE + 2.9], 0.15, STEEL, { metal: 1 })
      .ball(0.32, '#d8452f', [-1.1, -0.8, AXLE + 3])
    k.on(3)
      .rod(0.66, 0.66, 2.8, STEEL, [1.4, 0, AXLE], { axis: 'x', metal: 1 })
      .rod(0.6, 0.03, 1.5, '#eef2f6', [4.2, 0, AXLE], { axis: 'x', metal: 1 })
    k.on(4)
      .ring(1.5, 0.2, STEEL, [-2.8, 0, AXLE], { axis: 'x', metal: 0.9 })
      .box([0.24, 3, 0.3], STEEL, [-2.8, 0, AXLE], { metal: 0.9, r: 0.05 })
      .box([0.24, 0.3, 3], STEEL, [-2.8, 0, AXLE], { metal: 0.9, r: 0.05 })
      .rod(0.2, 0.26, 1.1, INK, [-3.9, 1.3, AXLE], { axis: 'x' })
    return {
      kit: k,
      bones: joints({ parent: 2, at: [0, 0, AXLE] }, { parent: 2, at: [-2.8, 0, AXLE] }),
      tip: [5.7, 0, AXLE],
      pose: (p, m) =>
        aim(p, m)
          .slide(2, -0.7 * m.kick)
          .slide(3, m.since < 0.05 ? 0 : -2.6 * (1 - m.load))
          .turn(4, m.load * 9),
    }
  },

  // CNC: pumps, valves and one very long tube.
  jet: () => {
    const k = new Kit()
    foot(k)
    k.on(1)
      .box([2.9, 2.9, 1.7], 'team', [0, 0, 2.6], { r: 0.5 })
      .rod(1.05, 1.05, 2.2, '#79d7e8', [-1.9, 0, 1.8], { glow: 0.3 })
      .ring(1.08, 0.14, STEEL, [-1.9, 0, 2.2])
      .ring(1.08, 0.14, STEEL, [-1.9, 0, 3.6])
      .limb([-1.9, 0, 4], [-0.6, 0, 4.4], 0.22, INK)
    k.on(2)
      .rod(0.62, 0.55, 4, STEEL, [0, 0, AXLE + 0.5], { axis: 'x', metal: 0.9 })
      .rod(0.86, 0.68, 1, '#f0852c', [3.6, 0, AXLE + 0.5], { axis: 'x' })
      .box([0.4, 1.9, 0.5], '#8ff0ff', [1.4, 0, AXLE + 1.3], { glow: 1, r: 0.1 })
    k.on(3).ring(0.8, 0.17, '#d8452f', [0.8, 0, AXLE + 1.6])
    return {
      kit: k,
      bones: joints({ parent: 2, at: [0.8, 0, AXLE + 1.6] }),
      tip: [4.7, 0, AXLE + 0.5],
      pose: (p, m) =>
        aim(p, m)
          .slide(2, -0.15 * m.kick)
          .turn(3, 0, 0, m.time * (m.live ? 5 : 0.6)),
    }
  },
  air: () => {
    const k = new Kit()
    foot(k)
    k.on(1)
      .rod(1.3, 1.3, 4, 'team', [-2.6, -2, 2.4], { axis: 'y' })
      .ball(1.3, 'team', [-2.6, -2, 2.4], { squash: [1, 0.5, 1] })
      .ball(1.3, 'team', [-2.6, 2, 2.4], { squash: [1, 0.5, 1] })
      .rod(0.5, 0.5, 0.4, '#f1efe6', [-1.4, 0.8, 3.3], { axis: 'x' })
    fork(k, IRON, 2.6)
    k.on(2).box([1.6, 5, 1.5], IRON, [0, 0, AXLE], { r: 0.3 })
    for (const y of [-1.6, 0, 1.6]) {
      k.rod(0.45, 0.95, 2.4, STEEL, [0.7, y, AXLE], { axis: 'x', metal: 0.9 }).ring(
        0.95,
        0.16,
        '#f0852c',
        [3.1, y, AXLE],
        { axis: 'x' },
      )
    }
    k.on(3).box([0.7, 5.2, 0.3], '#f4c22e', [0.2, 0, AXLE + 1], { r: 0.08 })
    return {
      kit: k,
      bones: joints({ parent: 2, at: [0.2, 0, AXLE + 1] }),
      tip: [3.4, 0, AXLE],
      pose: (p, m) =>
        p
          .turn(1, 0, 0, m.yaw * 0.5)
          .turn(2, 0, 0.42)
          .slide(2, -0.8 * m.kick)
          .turn(3, 0, 0.5 * m.kick),
    }
  },
  bar: () => {
    const k = new Kit()
    foot(k)
    fork(k, '#dfe4e8', 1.35)
    k.on(2)
      .box([8.4, 1.9, 1.5], '#dfe4e8', [-1, 0, AXLE], { r: 0.3 })
      .box([8.6, 2, 0.35], 'team', [-1, 0, AXLE - 0.35], { r: 0.1 })
      .rod(0.75, 0.6, 1.4, IRON, [3.1, 0, AXLE], { axis: 'x' })
    for (const y of [-0.55, 0.05, 0.65]) {
      k.rod(0.27, 0.27, 7, STEEL, [-4.7, y, AXLE + 1 + Math.abs(y) * 0.1], { axis: 'x', metal: 1, sides: 10 })
    }
    k.on(3).rod(0.36, 0.36, 5.4, '#eef2f6', [-0.6, 0, AXLE], { axis: 'x', metal: 1 })
    return {
      kit: k,
      bones: joints({ parent: 2, at: [0, 0, AXLE] }),
      tip: [4.9, 0, AXLE],
      pose: (p, m) =>
        aim(p, m)
          .slide(2, -0.8 * m.kick)
          .slide(3, -4 * (1 - m.load)),
    }
  },

  // Five-axis: white covers and light.
  setter: () => {
    const k = new Kit()
    foot(k)
    k.on(1).box([2.4, 2.2, 1.4], '#f3f6f8', [0, 0, 2.4], { r: 0.4 })
    k.on(2).box([1.5, 4.2, 1.3], '#f3f6f8', [-0.2, 0, AXLE + 0.4], { r: 0.3 })
    for (const y of [-1.7, 1.7]) {
      k.box([3.6, 0.85, 1.15], '#f3f6f8', [1.6, y, AXLE + 0.4], { r: 0.25 })
        .box([0.5, 0.3, 0.5], '#ff4a5e', [2.9, y > 0 ? 1.2 : -1.2, AXLE + 0.4], { glow: 1.4, r: 0.05 })
        .box([2.2, 0.9, 0.24], 'team', [1.4, y, AXLE + 0.95], { r: 0.05 })
    }
    k.on(3)
      .ring(0.75, 0.2, '#33d06a', [0.7, 0, AXLE + 0.4], { axis: 'x', glow: 1.2 })
      .ball(0.42, '#ff4a5e', [0.7, 0, AXLE + 0.4], { glow: 1.6 })
    return {
      kit: k,
      bones: joints({ parent: 2, at: [0.7, 0, AXLE + 0.4] }),
      tip: [1.2, 0, AXLE + 0.4],
      pose: (p, m) =>
        aim(p, m)
          .turn(3, m.time * 7)
          .slide(3, 0.5 * m.kick),
    }
  },
  edm: () => {
    const k = new Kit()
    foot(k)
    k.on(1).box([2.8, 3.2, 1.4], '#f3f6f8', [-0.3, 0, 2.3], { r: 0.4 }).rod(1, 0.8, 4.4, '#33404f', [-0.3, 0, 3])
    for (let i = 0; i < 4; i++) {
      k.ring(
        1.35 - i * 0.13,
        0.24,
        i % 2 !== 0 ? '#7fd0ff' : '#c8763a',
        [-0.3, 0, 3.6 + i * 1],
        i % 2 !== 0 ? { glow: 0.9 } : { metal: 0.9 },
      )
    }
    k.on(2)
      .ball(1.15, '#c8763a', [-0.3, 0, 8], { metal: 1 })
      .rod(0.5, 0.1, 2, '#c8763a', [0.4, 0, 8], { axis: 'x', metal: 1 })
    k.on(3).ring(1.75, 0.12, '#bfe8ff', [-0.3, 0, 8], { axis: 'y', glow: 1.5 })
    return {
      kit: k,
      bones: [
        { parent: -1, at: [0, 0, 0] },
        { parent: 0, at: [0, 0, 1.4] },
        { parent: 1, at: [-0.3, 0, 8] },
        { parent: 2, at: [-0.3, 0, 8] },
      ],
      tip: [2.3, 0, 8],
      pose: (p, m) => aim(p, m).turn(3, m.time * 2.3, 0, m.time * (2 + m.load * 9)),
    }
  },
  waterjet: () => {
    const k = new Kit()
    foot(k)
    fork(k, '#f3f6f8', 1.25)
    // The hopper with the garnet, the coil that lets the pipe move, and a very small hole.
    k.on(2)
      .box([2.2, 1.9, 1.9], 'team', [-0.4, 0, AXLE], { r: 0.4 })
      .rod(0.35, 1.15, 1.5, '#b8433a', [-0.7, 0, AXLE + 0.9])
      .ring(1.15, 0.12, STEEL, [-0.7, 0, AXLE + 2.4], { metal: 1 })
      .rod(0.52, 0.42, 3.2, STEEL, [0.7, 0, AXLE], { axis: 'x', metal: 1 })
      .rod(0.3, 0.13, 1.5, '#8fd8ee', [3.9, 0, AXLE], { axis: 'x', glow: 0.6 })
    for (let i = 0; i < 4; i++) {
      k.ring(0.85, 0.12, '#8fd8ee', [-1.7 - i * 0.42, 0, AXLE], { axis: 'x', metal: 0.8 })
    }
    k.on(3).ring(0.72, 0.14, '#f4c22e', [2.4, 0, AXLE], { axis: 'x' })
    return {
      kit: k,
      bones: joints({ parent: 2, at: [2.4, 0, AXLE] }),
      tip: [5.4, 0, AXLE],
      pose: (p, m) =>
        aim(p, m)
          .slide(2, -0.3 * m.kick)
          .slide(3, m.load * 0.9),
    }
  },

  // Lights-out: nobody is holding any of this.
  screw: () => {
    const k = new Kit()
    foot(k)
    k.on(1)
      .rod(1.35, 1.1, 1.4, 'team', [0, 0, 1.6])
      .limb([0, 0, 2.6], [-1.5, 0, 5.4], 0.66, '#2b3441')
      .ball(0.95, 'team', [-1.5, 0, 5.5])
    k.on(2)
      .limb([-1.5, 0, 5.5], [1.5, 0, 5.9], 0.56, '#2b3441')
      .ball(0.75, 'team', [1.5, 0, 5.9])
      .rod(0.66, 0.6, 1.7, '#38e0c8', [1.7, 0, 5.9], { axis: 'x', glow: 0.5 })
      .rod(0.3, 0.9, 1.3, '#8b929c', [-0.4, 0, 6.6], { metal: 0.8 })
    k.on(3)
      .rod(0.22, 0.16, 1.9, STEEL, [3.4, 0, 5.9], { axis: 'x', metal: 1, sides: 6 })
      .box([0.3, 0.9, 0.18], '#ffb02e', [3.7, 0, 5.9], { glow: 0.8, r: 0.03 })
    return {
      kit: k,
      bones: [
        { parent: -1, at: [0, 0, 0] },
        { parent: 0, at: [0, 0, 1.4] },
        { parent: 1, at: [-1.5, 0, 5.5] },
        { parent: 2, at: [1.5, 0, 5.9] },
      ],
      tip: [5.3, 0, 5.9],
      pose: (p, m) =>
        aim(p, m)
          .slide(2, 0.7 * m.kick, 0, m.live ? 0 : Math.sin(m.time * 1.7) * 0.25)
          .turn(3, m.time * (m.live ? 40 : 3)),
    }
  },
  pallet: () => {
    const k = new Kit()
    foot(k)
    fork(k, '#2b3441', 1.9)
    k.on(2).box([5.6, 3.3, 0.5], '#2b3441', [0, 0, AXLE - 0.3], { r: 0.1 })
    for (const y of [-1.75, 1.75]) {
      k.box([5.8, 0.3, 2.6], '#1b212b', [0, y, AXLE + 0.8], { r: 0.1 }).box(
        [5.6, 0.36, 0.2],
        'team',
        [0, y, AXLE + 1.9],
        { glow: 1.1, r: 0.05 },
      )
    }
    k.box([0.5, 3.4, 2.6], '#1b212b', [-2.8, 0, AXLE + 0.8], { r: 0.1 })
    k.on(3)
    for (let i = 0; i < 3; i++) {
      const z = AXLE + 0.25 + i * 0.8
      for (const y of [-1, 0, 1]) {
        k.box([2.9, 0.75, 0.18], '#c99a5b', [0.6, y, z + 0.36], { r: 0.03 })
      }
      for (const x of [-0.6, 0.6, 1.8]) {
        k.box([0.4, 2.7, 0.36], '#a87840', [x, 0, z + 0.08], { r: 0.03 })
      }
    }
    return {
      kit: k,
      bones: joints({ parent: 2, at: [0, 0, AXLE] }),
      tip: [2.9, 0, AXLE + 1],
      pose: (p, m) =>
        p
          .turn(1, 0, 0, m.yaw)
          .turn(2, 0, -0.35 + m.pitch * 0.4)
          .slide(2, -0.7 * m.kick)
          .slide(
            3,
            m.since < 0.1 ? 3 * (m.since / 0.1) : -2.2 * (1 - m.load),
            0,
            m.since > 0.1 && m.load < 0.4 ? -13 : 0,
          ),
    }
  },
  laser: () => {
    const k = new Kit()
    foot(k)
    fork(k, '#2b3441', 1.45)
    k.on(2)
      .box([5, 2, 2], '#1b212b', [-0.9, 0, AXLE], { r: 0.35 })
      .box([4.4, 2.1, 0.3], 'team', [-0.9, 0, AXLE + 0.5], { glow: 1.1, r: 0.05 })
      .rod(1, 0.8, 1.6, '#4a5566', [1.6, 0, AXLE], { axis: 'x', metal: 0.8 })
      .rod(0.72, 0.36, 1, '#c8763a', [3.2, 0, AXLE], { axis: 'x', metal: 1 })
      .ball(0.32, '#ff6a3c', [4.15, 0, AXLE], { glow: 2 })
      .ring(1.5, 0.2, '#f4c22e', [-3.2, 0, AXLE + 1], { axis: 'y', arc: 3.6 })
    for (let i = 0; i < 4; i++) {
      k.box([0.22, 2.5, 2.5], '#8b929c', [-2.4 + i * 0.6, 0, AXLE], { metal: 0.8, r: 0.08 })
    }
    k.on(3).ring(1.15, 0.13, '#ff6a3c', [2.4, 0, AXLE], { axis: 'x', glow: 1.4 })
    return {
      kit: k,
      bones: joints({ parent: 2, at: [2.4, 0, AXLE] }),
      tip: [4.4, 0, AXLE],
      pose: (p, m) =>
        aim(p, m)
          .slide(2, -0.4 * m.kick)
          .slide(3, -1.6 * m.load),
    }
  },
}

const built = new Map<TurretId, Model>()
export const modelOf = (id: TurretId): Model => {
  let m = built.get(id)
  if (!m) {
    const { kit, on = 2, ...rest } = BUILD[id]()
    built.set(id, (m = { geometry: kit.done(), on, ...rest }))
  }
  return m
}

/** Where each slot sits on each building: x back from the gate, y away from whoever is watching, z the deck. */
export const SPOT: Array<Array<V3>> = [
  [
    [-2.4, -9, 14.4],
    [-2.4, 9, 14.4],
    [-4.6, 0, 21],
  ],
  [
    [-2.4, -9.4, 17.8],
    [-2.4, 9.4, 17.8],
    [-3.4, 0, 23.5],
  ],
  [
    [-2.4, -9.6, 16],
    [-2.4, 9.6, 16],
    [-3.4, 0, 21.6],
  ],
  [
    [-2.6, -9.6, 13.4],
    [-2.6, 9.6, 13.4],
    [-2.6, 0, 20.4],
  ],
  [
    [-2, -9.6, 14.6],
    [-2, 9.6, 14.6],
    [-2.6, 0, 22.4],
  ],
]
const DECK = [
  ['#98683f', '#7d5534'],
  ['#5d6670', '#3a4048'],
  ['#aab4bd', '#6d7780'],
  ['#f3f6f8', '#c9d3da'],
  ['#2b3441', '#1b212b'],
]
const deck = (age: number, tower: boolean) => {
  const k = new Kit()
  const [top = '', leg = ''] = DECK[age]!
  const w = 2.7
  const deep = tower ? 11 : 7
  k.on(0)
    .box([w * 2, w * 2, 0.6], top, [0, 0, -0.35], {
      r: age === 3 ? 0.28 : 0.1,
      metal: age === 1 || age === 2 ? 0.4 : 0,
    })
    .box([w * 2 + 0.3, w * 2 + 0.3, 0.3], 'team', [0, 0, -0.75], { r: 0.08, glow: age === 4 ? 1.1 : 0 })
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      k.box([0.55, 0.55, deep], leg, [x * (w - 0.5), y * (w - 0.5), -0.7 - deep / 2], { r: 0.06 })
    }
  }
  for (const y of [-1, 1]) {
    k.limb([-w + 0.5, y * (w - 0.5), -deep], [w - 0.5, y * (w - 0.5), -1], 0.16, leg)
  }
  k.limb([w - 0.5, -w + 0.5, -deep], [w - 0.5, w - 0.5, -1], 0.16, leg)
  // A rail at the back and sides; the front is open, that is where it shoots.
  for (const y of [-w, w]) {
    k.limb([-w, y, 1.5], [w * 0.4, y, 1.5], 0.13, 'team')
      .limb([w * 0.4, y, 0], [w * 0.4, y, 1.5], 0.13, leg)
      .limb([-w, y, 0], [-w, y, 1.5], 0.13, leg)
  }
  k.limb([-w, -w, 1.5], [-w, w, 1.5], 0.13, 'team')
  // Where the bolts go, for as long as nothing stands there.
  k.on(1).rod(1.9, 1.9, 0.12, '#f4c22e', [0, 0, -0.02]).rod(1.45, 1.45, 0.14, '#23262e', [0, 0, -0.02])
  for (let i = 0; i < 6; i++) {
    k.rod(0.17, 0.17, 0.5, STEEL, [Math.cos(i * 1.047) * 1.68, Math.sin(i * 1.047) * 1.68, 0], { metal: 1, sides: 6 })
  }
  return {
    geometry: k.done(),
    bones: [
      { parent: -1, at: [0, 0, 0] satisfies V3 },
      { parent: 0, at: [0, 0, 0] satisfies V3 },
    ],
  }
}
const decks = new Map<number, ReturnType<typeof deck>>()
export const deckOf = (age: number, slot: number) => {
  const key = age * 2 + (slot === 2 ? 1 : 0)
  let d = decks.get(key)
  if (!d) {
    decks.set(key, (d = deck(age, slot === 2)))
  }
  return d
}
/** How long between two goes the picture should think it takes: the quick ones never stop moving. */
