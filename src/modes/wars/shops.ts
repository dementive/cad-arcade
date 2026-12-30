import type { BufferGeometry } from 'three'
import type { Pose } from './crew'
import { type Bone, Kit, type V3 } from './puppet'

/*
 * The five buildings. The gate is at x = 0 facing +X; the building goes back to
 * x = -17 and is 27 wide. Joints of a building: 0 all of it, 1 the door, 2 what turns, 3 what hangs or blinks.
 */

export interface Building {
  geometry: BufferGeometry
  bones: Array<Bone>
  pose: (p: Pose, time: number, door: number) => void
  roof: number
}

const planks = (k: Kit, x: number, y0: number, y1: number, z0: number, z1: number, colors: Array<string>) => {
  const n = Math.max(1, Math.round((y1 - y0) / 1.5))
  for (let i = 0; i < n; i++) {
    k.box(
      [0.5, (y1 - y0) / n - 0.08, z1 - z0 - (i % 3) * 0.12],
      colors[(i * 7) % colors.length]!,
      [x, y0 + ((i + 0.5) * (y1 - y0)) / n, (z0 + z1) / 2],
      { r: 0.06 },
    )
  }
}
const DOOR = 5.2
const HIGH = 9.6

const BUILD: Array<() => { kit: Kit; bones: Array<Bone>; roof: number; pose: Building['pose'] }> = [
  // A shed. The roof only leaks over the good machine.
  () => {
    const k = new Kit()
    const wood = ['#a8764a', '#98683f', '#b28252', '#8d5f39']
    k.on(0)
    planks(k, -1, -13, -DOOR, 0, 12, wood)
    planks(k, -1, DOOR, 13, 0, 12, wood)
    planks(k, -1, -DOOR, DOOR, HIGH, 12, wood)
    k.box([15, 25.6, 11.6], '#7d5534', [-8.6, 0, 5.8], { r: 0.2 }).box([2, 9.8, 9.2], '#1a1411', [-0.9, 0, 4.7], {
      r: 0.1,
    })
    for (const y of [-12.8, 12.8]) {
      for (let i = 0; i < 5; i++) {
        k.box([2.9, 0.5, 11.6], wood[(i * 3 + (y > 0 ? 1 : 0)) % 4]!, [-2.6 - i * 3, y, 5.9], { r: 0.06 })
      }
    }
    // Two slopes of corrugated iron, with a patch.
    for (const y of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        k.box(
          [1.95, 14.9, 0.5],
          i % 4 === 2 ? '#a5583a' : i % 2 !== 0 ? '#9aa3ab' : '#8b949d',
          [-0.3 - i * 1.95, y * 6.9, 14.3],
          { turn: [-y * 0.36, 0, 0], r: 0.1, metal: 0.35 },
        )
      }
    }
    k.box([0.5, 11, 4.4], wood[1]!, [-1.2, 0, 13.4], { r: 0.1 }).box([17.8, 1.2, 0.5], '#6d757e', [-8, 0, 17], {
      r: 0.1,
    })
    // Sign over the door, bench, drum, chimney.
    k.box([0.7, 10.6, 2.7], 'team', [-0.4, 0, 11.6], { r: 0.2 }).box([0.5, 11.2, 3.2], '#4a3222', [-0.65, 0, 11.6], {
      r: 0.1,
    })
    k.rod(1.5, 1.5, 4, 'dark', [1.4, -9.6, 0])
      .ring(1.52, 0.14, '#2a2f38', [1.4, -9.6, 1.4])
      .ring(1.52, 0.14, '#2a2f38', [1.4, -9.6, 2.8])
    k.box([2.4, 5, 0.5], '#b98a55', [1.3, 9.4, 3.6], { r: 0.1 })
      .box([1.4, 1.3, 1.5], '#3f6f9e', [1.2, 8.4, 4.6], {
        metal: 0.4,
        r: 0.15,
      })
      .box([0.4, 0.4, 3.5], '#7d5534', [2.1, 11.4, 1.7], { r: 0.05 })
      .box([0.4, 0.4, 3.5], '#7d5534', [2.1, 7.4, 1.7], { r: 0.05 })
    k.rod(0.75, 0.75, 6.4, '#4a5059', [-12, 7, 14.5]).rod(1.15, 0.5, 0.8, '#4a5059', [-12, 7, 21.3])
    k.on(1)
      .box([0.5, DOOR - 0.15, 9], 'team', [-0.2, -DOOR / 2, 4.6], { r: 0.1 })
      .box([0.7, 4.2, 0.6], 'dark', [-0.05, -DOOR / 2, 4.6], { turn: [0.95, 0, 0], r: 0.08 })
    k.on(2)
      .box([0.5, DOOR - 0.15, 9], 'team', [-0.2, DOOR / 2, 4.6], { r: 0.1 })
      .box([0.7, 4.2, 0.6], 'dark', [-0.05, DOOR / 2, 4.6], { turn: [-0.95, 0, 0], r: 0.08 })
    k.on(3)
      .rod(0.05, 0.9, 0.7, '#2f343c', [1.4, 0, 9.9])
      .ball(0.42, '#ffd48a', [1.4, 0, 9.7], { glow: 1 })
      .limb([-0.2, 0, 11], [1.4, 0, 10.7], 0.1, '#2f343c')
    return {
      kit: k,
      roof: 17,
      bones: [
        { parent: -1, at: [-8, 0, 0] },
        { parent: 0, at: [-0.2, -DOOR, 0] },
        { parent: 0, at: [-0.2, DOOR, 0] },
        { parent: 0, at: [-0.2, 0, 11] },
      ],
      pose: (p, t, d) =>
        p
          .turn(1, 0, 0, 1.75 * d)
          .turn(2, 0, 0, -1.75 * d)
          .turn(3, Math.sin(t * 1.3) * 0.12),
    }
  },
  // Brick, a saw-tooth roof and one flywheel for everything.
  () => {
    const k = new Kit()
    const brick = '#a4503a'
    k.on(0)
      .box([16, 26.5, 13], brick, [-9, 0, 6.5], { r: 0.15 })
      .box([2.2, 10.2, 9.8], '#1a1411', [-0.6, 0, 4.9], { r: 0.1 })
    // Courses of brick, a stone lintel and corner stones.
    for (let i = 0; i < 6; i++) {
      for (const y of [-9.4, 9.4]) {
        k.box([0.25, 7.6, 0.14], '#7f3a29', [-0.98, y, 1.9 + i * 1.95], { r: 0 })
      }
    }
    for (const y of [-13, 13]) {
      for (let i = 0; i < 6; i++) {
        k.box([1.5 + (i % 2) * 0.7, 1, 1.9], '#d9ccb2', [-1.4, y, 1.1 + i * 2.15], { r: 0.12 })
      }
    }
    k.box([1.1, 12.4, 1.7], '#d9ccb2', [-0.8, 0, 10.6], { r: 0.15 })
      .box([0.7, 13.4, 2.6], 'team', [-0.55, 0, 13.1], { r: 0.2 })
      .box([0.5, 14, 3.1], '#2d2622', [-0.8, 0, 13.1], { r: 0.1 })
    for (let i = 0; i < 3; i++) {
      const x = -3.6 - i * 5.3
      k.box([0.5, 25.6, 4.6], '#cfe8f2', [x + 2.2, 0, 14.9], { r: 0.05, glow: 0.18 }).box(
        [6.2, 26.6, 0.6],
        '#5d6670',
        [x - 0.4, 0, 15.1],
        { turn: [0, 0.78 - 1.57 + 0.12, 0], r: 0.1, metal: 0.3 },
      )
      for (let j = -2; j < 3; j++) {
        k.box([0.65, 0.35, 4.6], '#3a4048', [x + 2.25, j * 5, 14.9], { r: 0 })
      }
    }
    for (const y of [-9.4, 9.4]) {
      k.box([0.4, 4.6, 5], '#ffd998', [-0.95, y, 6.2], { glow: 0.55, r: 0.1 })
        .box([0.5, 0.3, 5], '#2d2622', [-0.85, y, 6.2], { r: 0 })
        .box([0.5, 4.6, 0.3], '#2d2622', [-0.85, y, 6.2], { r: 0 })
        .ring(2.3, 0.35, '#d9ccb2', [-0.95, y, 8.5], { axis: 'x', arc: Math.PI })
    }
    k.rod(1.7, 1.25, 13, brick, [-13, -8, 11])
      .rod(1.6, 1.6, 1, '#d9ccb2', [-13, -8, 23.6])
      .rod(1.45, 1.45, 0.5, 'dark', [-13, -8, 19.5])
    for (const y of [-13.9, 13.9]) {
      k.box([1.6, 1.2, 6.4], '#5d6670', [-6, y, 3.2], { r: 0.2 })
    }
    k.on(1)
    for (let i = 0; i < 6; i++) {
      k.box([0.5, 9.8, 1.5], i % 2 !== 0 ? 'team' : 'dark', [-0.1, 0, 0.8 + i * 1.6], { r: 0.1 })
    }
    // The flywheel, with its belt.
    for (const y of [-15, 15]) {
      k.on(2)
        .ring(4.2, 0.5, '#3a4048', [-6, y, 6.5], { axis: 'y', metal: 0.5 })
        .rod(0.9, 0.9, 1.2, '#c08a3a', [-6, y - 0.6, 6.5], { axis: 'y', metal: 0.8 })
      for (let i = 0; i < 6; i++) {
        k.limb([-6, y, 6.5], [-6 + Math.cos(i * 1.047) * 4, y, 6.5 + Math.sin(i * 1.047) * 4], 0.3, '#4a5059', {
          metal: 0.5,
        })
      }
    }
    k.on(3)
      .rod(0.3, 1.2, 1, '#2f343c', [1.9, 0, 11.4])
      .ball(0.6, '#ffd48a', [1.9, 0, 11.3], { glow: 1 })
      .limb([-0.2, 0, 12.6], [1.9, 0, 12.6], 0.14, '#2f343c')
    return {
      kit: k,
      roof: 17.5,
      bones: [
        { parent: -1, at: [-8, 0, 0] },
        { parent: 0, at: [0, 0, 0] },
        { parent: 0, at: [-6, 15, 6.5] },
        { parent: 0, at: [1.9, 0, 12.6] },
      ],
      pose: (p, t, d) =>
        p
          .slide(1, 0, 0, 9.4 * d)
          .turn(2, 0, t * 1.9)
          .turn(3, 0, Math.sin(t * 1.2) * 0.08),
    }
  },
  // Cladding, a crane beam and a light over every machine.
  () => {
    const k = new Kit()
    k.on(0)
      .box([16, 26, 15.5], '#dfe4e8', [-9, 0, 7.75], { r: 0.3 })
      .box([2.2, 10.4, 9.8], '#0f1620', [-0.6, 0, 4.9], { r: 0.1 })
    for (let i = 0; i < 15; i++) {
      if (Math.abs(i - 7) > 2) {
        k.box([0.3, 0.35, 11.6], '#bcc5cd', [-0.95, -13 + (i * 26) / 14, 7], { r: 0.05 })
      }
    }
    k.box([16.6, 26.6, 2.8], 'team', [-9, 0, 14.2], { r: 0.3 }).box([16.7, 26.7, 0.6], 'dark', [-9, 0, 12.5], {
      r: 0.1,
    })
    for (const y of [-9.4, 9.4]) {
      k.box([0.45, 6, 4.6], '#9fe0ff', [-0.9, y, 6.6], { glow: 0.65, r: 0.15 })
        .box([0.55, 0.3, 4.6], '#f4f6f8', [-0.8, y, 6.6], { r: 0 })
        .box([0.55, 6.3, 0.35], '#f4f6f8', [-0.8, y, 9], { r: 0 })
        .box([0.55, 6.3, 0.35], '#f4f6f8', [-0.8, y, 4.2], { r: 0 })
    }
    // Machines seen through the side.
    for (const y of [-13.05, 13.05]) {
      for (let i = 0; i < 3; i++) {
        k.box([3.7, 0.4, 4.4], '#9fe0ff', [-4.5 - i * 4.6, y, 7], { glow: 0.5, r: 0.12 }).box(
          [2, 0.5, 2.6],
          '#33404f',
          [-4.5 - i * 4.6, y, 6.2],
          { r: 0.1 },
        )
      }
    }
    // Roof: two extractors, a cable tray, the stack light nobody looks at.
    k.box([4.4, 5.4, 2.4], '#aab4bd', [-5.4, -6.4, 16.8], { r: 0.3 })
      .box([4.4, 5.4, 2.4], '#aab4bd', [-11.6, -6.4, 16.8], { r: 0.3 })
      .rod(1.8, 1.8, 0.4, '#2b3038', [-11.6, -6.4, 17.9])
      .box([13, 0.8, 0.5], '#8b949d', [-9, 2, 15.9], { r: 0.05 })
    k.rod(0.7, 0.7, 1.3, '#e8493a', [-8.4, 10.6, 15.6], { glow: 0.6 })
      .rod(0.7, 0.7, 1.3, '#f4b53a', [-8.4, 10.6, 16.9], { glow: 0.6 })
      .rod(0.7, 0.7, 1.3, '#33d06a', [-8.4, 10.6, 18.2], { glow: 1 })
    // Chip bin and gas bottles.
    k.box([3.6, 4.6, 2.6], 'dark', [1.9, -10, 1.5], { r: 0.2 })
      .ball(2, '#c3a24a', [1.9, -10, 2.4], { squash: [0.75, 0.95, 0.5], metal: 0.8 })
      .rod(0.7, 0.7, 5, '#3f8f5f', [1, 9, 0])
      .rod(0.7, 0.7, 5, '#c33b30', [1, 10.7, 0])
      .ball(0.7, '#3f8f5f', [1, 9, 5], { squash: [1, 1, 0.8] })
      .ball(0.7, '#c33b30', [1, 10.7, 5], { squash: [1, 1, 0.8] })
    k.on(1)
    for (let i = 0; i < 6; i++) {
      k.box([0.5, 9.9, 1.52], '#f4c22e', [-0.1, 0, 0.8 + i * 1.6], { r: 0.1 }).box(
        [0.55, 1.2, 1.54],
        '#23262e',
        [-0.09, i % 2 !== 0 ? 2.6 : -2.6, 0.8 + i * 1.6],
        { r: 0.05 },
      )
    }
    k.on(2)
      .box([3.2, 0.4, 0.1], '#e9edf2', [-5.4, -6.4, 18.2], { r: 0 })
      .box([0.4, 3.2, 0.1], '#e9edf2', [-5.4, -6.4, 18.2], { r: 0 })
      .ring(1.8, 0.2, '#2b3038', [-5.4, -6.4, 18.1])
    k.on(3).ball(0.6, '#ff9d2e', [0.1, 0, 11], { glow: 1 }).rod(0.7, 0.7, 0.4, '#23262e', [0.1, 0, 10.3])
    return {
      kit: k,
      roof: 15.5,
      bones: [
        { parent: -1, at: [-8, 0, 0] },
        { parent: 0, at: [0, 0, 0] },
        { parent: 0, at: [-5.4, -6.4, 18.2] },
        { parent: 0, at: [0.1, 0, 10.5] },
      ],
      pose: (p, t, d) => p.slide(1, 0, 0, 9.4 * d).turn(2, 0, 0, t * 9),
    }
  },
  // White, glass, and something on the roof that turns in five axes for no reason.
  () => {
    const k = new Kit()
    k.on(0)
      .box([15.5, 26, 11], '#f3f6f8', [-9.2, 0, 5.5], { r: 1.6 })
      .box([12, 20, 7], '#8fd8ee', [-9.5, 0, 13.2], { r: 1.4, glow: 0.3, metal: 0.4 })
      .box([12.6, 20.8, 0.8], '#f3f6f8', [-9.5, 0, 12.2], { r: 0.3 })
      .box([13, 21.4, 1.1], '#f3f6f8', [-9.5, 0, 17], { r: 0.4 })
    for (let i = -2; i < 3; i++) {
      k.box([12.3, 0.35, 6], '#f3f6f8', [-9.5, i * 4, 13.6], { r: 0.1 })
    }
    k.box([2.6, 11.4, 10.4], '#f3f6f8', [-0.9, 0, 5.2], { r: 0.8 })
      .box([2.7, 9.6, 9.3], '#0f1620', [-0.7, 0, 4.65], { r: 0.4 })
      .ring(5.3, 0.22, 'team', [0.5, 0, 5.1], { axis: 'x', glow: 1 })
    k.box([15.7, 26.2, 0.7], 'team', [-9.2, 0, 3.1], { r: 0.3, glow: 0.25 })
      .box([0.4, 5, 3.4], '#8fd8ee', [-1.35, -9.2, 6.6], { glow: 0.5, r: 0.5 })
      .box([0.4, 5, 3.4], '#8fd8ee', [-1.35, 9.2, 6.6], { glow: 0.5, r: 0.5 })
    // A tree in a pot, because the architect said so.
    for (const y of [-9, 9]) {
      k.rod(1.1, 1.4, 1.6, '#f3f6f8', [1.7, y, 0])
        .ball(1.7, '#4f9a58', [1.7, y, 3.6])
        .ball(1.1, '#5fae66', [1.9, y + 0.5, 4.9])
    }
    k.rod(1, 0.7, 3, '#dfe6ea', [-9.5, 0, 17.4])
    k.on(1)
      .box([0.4, 4.7, 9.2], '#bfeaf6', [0.45, -2.4, 4.6], { r: 0.15, glow: 0.35 })
      .box([0.5, 0.3, 9.2], 'team', [0.5, -0.15, 4.6], { r: 0.05 })
    k.on(3)
      .box([0.4, 4.7, 9.2], '#bfeaf6', [0.45, 2.4, 4.6], { r: 0.15, glow: 0.35 })
      .box([0.5, 0.3, 9.2], 'team', [0.5, 0.15, 4.6], { r: 0.05 })
    k.on(2)
      .ring(3.6, 0.3, 'team', [-9.5, 0, 23.5], { axis: 'x' })
      .ring(2.9, 0.26, '#dfe6ea', [-9.5, 0, 23.5], { axis: 'y', metal: 1 })
      .on(4)
      .ring(2.2, 0.24, 'dark', [-9.5, 0, 23.5])
      .box([1.6, 1.6, 1.6], '#e6b43c', [-9.5, 0, 23.5], { metal: 1, r: 0.2 })
    return {
      kit: k,
      roof: 17.5,
      bones: [
        { parent: -1, at: [-8, 0, 0] },
        { parent: 0, at: [0, 0, 0] },
        { parent: 0, at: [-9.5, 0, 23.5] },
        { parent: 0, at: [0, 0, 0] },
        { parent: 2, at: [-9.5, 0, 23.5] },
      ],
      pose: (p, t, d) =>
        p
          .slide(1, 0, -4.7 * d)
          .slide(3, 0, 4.7 * d)
          .turn(2, 0, Math.sin(t * 0.7) * 1.1, t * 0.8)
          .turn(4, t * 1.3, 0, 0),
    }
  },
  // Black, no windows, one door, and that is only for the pallets.
  () => {
    const k = new Kit()
    const ink = '#1b212b'
    k.on(0)
      .box([16, 26, 14], ink, [-9, 0, 7], { r: 0.5 })
      .box([12, 20, 5], '#232b37', [-9.5, 0, 16], { r: 0.5 })
      .box([2.4, 10.6, 10], '#0a0d13', [-0.7, 0, 5], { r: 0.2 })
    for (const z of [2.2, 11.8]) {
      k.box([16.3, 26.3, 0.32], 'team', [-9, 0, z], { r: 0.1, glow: 1.1 })
    }
    for (const y of [-13, -DOOR - 0.5, DOOR + 0.5, 13]) {
      k.box([0.5, 0.35, 10], 'team', [-0.9, y, 7], { r: 0.1, glow: 1.1 })
    }
    // Rows of small lights that mean something to somebody.
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 5; j++) {
        for (const y of [-9.2, 9.2]) {
          k.box(
            [0.3, 0.7, 0.3],
            (i * 5 + j * 3 + (y > 0 ? 1 : 0)) % 4 !== 0 ? '#38e0c8' : '#ffb02e',
            [-0.95, y - 2.4 + j * 1.2, 4.4 + i * 1.7],
            { r: 0.05, glow: (i + j) % 3 !== 0 ? 0.7 : 1 },
          )
        }
      }
    }
    for (const y of [-13.05, 13.05]) {
      for (let i = 0; i < 3; i++) {
        k.box([3.8, 0.4, 7], '#2b3441', [-4.4 - i * 4.7, y, 7], { r: 0.15 }).box(
          [0.3, 0.5, 5.4],
          '#38e0c8',
          [-3 - i * 4.7, y, 7],
          { r: 0.05, glow: 0.9 },
        )
      }
    }
    k.rod(0.5, 0.35, 7, '#3a4352', [-14, 8, 18])
      .ball(0.6, '#ff3b4a', [-14, 8, 25.4], { glow: 1 })
      .box([4, 7, 2.4], '#2b3441', [-6, -4.5, 19], { r: 0.4 })
    k.on(1)
    for (let i = 0; i < 5; i++) {
      k.box([0.5, 10, 1.8], '#2b3441', [-0.1, 0, 1 + i * 1.9], { r: 0.2 }).box(
        [0.56, 8, 0.18],
        'team',
        [-0.05, 0, 1 + i * 1.9],
        { r: 0.05, glow: 1 },
      )
    }
    k.on(2)
      .ring(4.6, 0.34, 'team', [-9.5, 0, 22.5], { glow: 1 })
      .ring(3.6, 0.2, '#38e0c8', [-9.5, 0, 22.5], { glow: 0.8, arc: 4.5 })
    k.on(3).ball(1.5, '#0f141c', [-9.5, 0, 22.5], { metal: 0.6 }).ball(0.8, 'team', [-8.6, 0, 22.5], { glow: 1.2 })
    return {
      kit: k,
      roof: 18.5,
      bones: [
        { parent: -1, at: [-8, 0, 0] },
        { parent: 0, at: [0, 0, 0] },
        { parent: 0, at: [-9.5, 0, 22.5] },
        { parent: 0, at: [-9.5, 0, 22.5] },
      ],
      pose: (p, t, d) =>
        p
          .slide(1, 0, 0, 9.4 * d)
          .turn(2, 0.18, 0, t * 0.9)
          .slide(2, 0, 0, Math.sin(t * 1.1) * 0.35)
          .turn(3, 0, 0, Math.sin(t * 0.5) * 1.2)
          .slide(3, 0, 0, Math.sin(t * 1.1) * 0.35),
    }
  },
]
const built: Array<Building> = []
export const buildingOf = (age: number): Building =>
  (built[age] ??= (() => {
    const { kit, ...rest } = BUILD[age]!()
    return { geometry: kit.done(), ...rest }
  })())

/** A milling vise, handle and all. `at` is the bottom of its middle. */
export const vise = (k: Kit, [x, y, z]: V3) =>
  k
    .box([4.6, 2.6, 1], '#4f7f9e', [x, y, z + 0.5], { r: 0.15, metal: 0.4 })
    .box([1, 2.7, 1.5], '#4f7f9e', [x - 1.6, y, z + 1.6], { r: 0.15, metal: 0.4 })
    .box([1, 2.7, 1.5], '#c3cad3', [x + 0.7, y, z + 1.6], { r: 0.12, metal: 1 })
    .rod(0.3, 0.3, 1.8, '#c3cad3', [x + 1.6, y, z + 0.9], { axis: 'x', metal: 1 })
    .ring(0.8, 0.14, '#2b3038', [x, y, z + 2.6], { axis: 'y' })
