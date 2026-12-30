/** Street scenes of music and painting: buskers, and a painter who paints the town. */

import { C, hue, ink, type Made, Mk, type Scene, type V3 } from './scenes-kit'
import { face, stool } from './scenes-props'

const COIN = ['#d8b455', '#c8ccd0', '#c19a4a', '#b87a4a']

/** A cello on its endpin, face towards +x, `s` the scale (1 is 1.2 m). */
const cello = (mk: Mk, x: number, y: number, z: number) =>
  mk.at(x, y, z, 0, () => {
    const wood = '#8a3f1c'
    const dark = '#3a1c0e'
    // The body is two bouts and a waist, a shallow shell: built as ellipsoids on a tilted frame.
    mk.rod([0, 0, 0], [-0.008, 0, 0.05], 0.0016, C.steel)
    mk.ball(-0.0, 0, 0.07, 0.014, 0.036, 0.046, wood, 0, 12)
    mk.ball(-0.004, 0, 0.125, 0.0125, 0.027, 0.034, wood, 0, 12)
    mk.ball(-0.006, 0, 0.1, 0.0115, 0.02, 0.02, wood, 0, 9)
    // The top plate a shade lighter, with f-holes, a bridge and strings.
    mk.ball(0.0115, 0, 0.07, 0.003, 0.033, 0.043, '#a8532a', 0, 12)
    mk.ball(0.0075, 0, 0.125, 0.003, 0.024, 0.031, '#a8532a', 0, 12)
    for (const s of [-1, 1]) {
      mk.plank([0.0155, s * 0.014, 0.088], [0.0157, s * 0.016, 0.07], 0.003, 0.0012, dark, 0, 0)
    }
    mk.box(0.0185, 0, 0.083, 0.003, 0.022, 0.009, C.cream, 0, 0.001)
    mk.box(0.019, 0, 0.049, 0.004, 0.02, 0.007, dark, 0, 0.001)
    // Neck, fingerboard, pegbox and scroll.
    mk.plank([0.0, 0, 0.12], [-0.026, 0, 0.255], 0.013, 0.01, wood, 0, 0.002)
    mk.plank([0.007, 0, 0.12], [-0.019, 0, 0.255], 0.012, 0.004, dark, 0, 0.001)
    mk.plank([-0.026, 0, 0.255], [-0.036, 0, 0.29], 0.015, 0.012, wood, 0, 0.003)
    mk.ball(-0.04, 0, 0.3, 0.008, 0.008, 0.01, '#6f3016', 0, 7)
    for (const s of [-1, 1]) {
      mk.rod([-0.031, s * 0.01, 0.268], [-0.031, s * 0.016, 0.268], 0.0025, dark)
      mk.rod([-0.034, s * 0.01, 0.282], [-0.034, s * 0.016, 0.282], 0.0025, dark)
    }
    for (const k of [-1.5, -0.5, 0.5, 1.5]) {
      mk.rod([0.019 + 0.0, k * 0.003, 0.052], [-0.019 + 0.002, k * 0.0022, 0.262], 0.0004, '#d6d2c4', 0.0004, 0, 3)
    }
  })
/** An acoustic guitar lying across a lap: body on the thigh, neck pointing along +x. */
const guitar = (mk: Mk, x: number, y: number, z: number, a: number) =>
  mk.at(x, y, z, a, () => {
    const w = '#c98a45'
    mk.ball(0, 0, 0, 0.044, 0.036, 0.0095, w, 0, 12)
    mk.ball(0.044, 0, 0, 0.032, 0.029, 0.0095, w, 0, 12)
    mk.cyl(0.029, 0, 0.0, 0.0115, 0.011, '#1c120c', 0.0115, 0, 12)
    mk.ring(0.029, 0, 0.0113, 0.0128, 0.0013, '#e8d8b0', 'z', 0, 14)
    mk.box(0.002, 0, 0.0, 0.016, 0.03, 0.0125, '#35231a', 0, 0.002)
    mk.plank([0.07, 0, 0.001], [0.17, 0, 0.012], 0.014, 0.007, '#3b2616', 0, 0.002)
    mk.box(0.178, 0, 0.0145, 0.022, 0.016, 0.004, '#3b2616', 0, 0.002)
    for (let i = 0; i < 3; i++) {
      mk.rod([0.172 + i * 0.006, 0.008, 0.017], [0.172 + i * 0.006, 0.013, 0.017], 0.0014, C.chrome)
      mk.rod([0.172 + i * 0.006, -0.008, 0.017], [0.172 + i * 0.006, -0.013, 0.017], 0.0014, C.chrome)
    }
  })

const OPEN = ink(210, 130, (c, w, h) => {
  c.fillStyle = '#e9dcbd'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#7a3a2a'
  c.textAlign = 'center'
  c.font = '700 30px "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive'
  c.fillText('QUIET', w / 2, 46)
  c.fillText('TOLERANCE', w / 2, 80)
  c.font = 'italic 600 18px "Segoe Print", "Bradley Hand", cursive'
  c.fillStyle = '#4a3a2a'
  c.fillText('requests: +/- 0.02', w / 2, 112)
})

const buskers: Scene = {
  id: 'buskers',
  r: 1.0,
  make: (rnd) => {
    const mk = new Mk()
    // The cellist on a stool, the guitarist on a crate.
    stool(mk, -0.3, -0.19, 0.092, C.woodDark)
    cello(mk, -0.16, -0.19, 0)
    mk.box(-0.3, 0.19, 0, 0.09, 0.09, 0.09, C.pine, 0, 0.004)
    mk.box(-0.3, 0.19, 0.0, 0.09, 0.005, 0.09, hue(C.pine, '#000000', 0.2), 0, 0.001)
    guitar(mk, -0.215, 0.18, 0.138, 0.15)
    // A guitar case, open, with coins.
    mk.at(0.04, 0.0, 0, 0.3, () => {
      mk.box(0, 0, 0, 0.17, 0.075, 0.016, '#2a2420', 0, 0.006)
      mk.box(0, 0, 0.011, 0.15, 0.06, 0.006, '#6b1f2a', 0, 0.002)
      mk.at(0, 0.036, 0.016, 0, () => mk.plank([-0.085, 0, 0], [0.085, 0, 0.04], 0.002, 0.0012, '#2a2420'))
      for (let i = 0; i < 14; i++) {
        const [px, py] = [-0.06 + ((i * 29) % 12) * 0.01, -0.02 + ((i * 17) % 9) * 0.005]
        mk.cyl(px, py, 0.0155 + (i % 3) * 0.001, 0.0055, 0.0012, COIN[i % 4]!, 0.0055, 0, 8)
      }
      mk.box(0.02, 0.01, 0.0165, 0.02, 0.012, 0.0006, '#7da07a', 0, 0)
    })
    mk.sign(OPEN, [-0.02, -0.11, 0.045], [0.2, -1, 0.2], 0.11, 0.07)
    mk.box(-0.02, -0.11, 0, 0.1, 0.006, 0.07, C.pine, 0, 0.002)
    mk.plank([-0.02, -0.108, 0.07], [-0.02, -0.1, 0.0], 0.006, 0.004, C.woodDark)
    // A little amplifier and a bottle of water.
    mk.box(-0.43, 0.0, 0, 0.07, 0.1, 0.075, '#2a2c31', 0, 0.005)
    mk.box(-0.396, 0, 0.012, 0.004, 0.08, 0.05, '#575b63', 0, 0.001)
    mk.cyl(-0.4, -0.26, 0, 0.011, 0.045, '#a3d3e0', 0.011, 0, 10)
    mk.cyl(-0.4, -0.26, 0.045, 0.005, 0.006, '#fff', 0.005, 0, 8)
    // Listeners stand where the sound reaches: a half circle.
    const who: Array<[number, number, string, 'stand' | 'wait' | 'cheer' | 'think' | 'twirl' | 'talk', string?]> = [
      [0.42, 0.02, '#c04a3a', 'wait'],
      [0.34, -0.3, '#3d6fa8', 'cheer'],
      [0.33, 0.3, '#d1a62b', 'stand'],
      [0.12, -0.52, '#4f8a5a', 'think'],
      [0.1, 0.52, '#8a4f8a', 'wait', 'old he'],
      [0.44, 0.2, '#e07a2c', 'twirl', 'kid she'],
    ]
    const people: Made['people'] = who.map(([x, y, top, does, who2]) => ({
      x,
      y,
      h: face(x, y, -0.22, 0) + (rnd() - 0.5) * 0.4,
      does,
      ink: { top },
      who: who2,
    }))
    people.push({ x: -0.3, y: -0.19, z: 0, h: 0, does: 'sit', ink: { top: '#2f2f3a' }, who: 'she' })
    people.push({ x: -0.3, y: 0.19, z: 0.0, h: -0.12, does: 'sit', ink: { top: '#6b8e5a' } })
    people[people.length - 1]!.z = 0
    return {
      mk,
      people,
      hit: { at: [-0.1, 0, 0.2], size: 0.7 },
      card: {
        icon: 'music-notes',
        tone: 'violet',
        title: 'Quiet Tolerance',
        sub: 'Cello and guitar, requests taken',
        text: 'Everything in the set is within 0.02 of the right note. The hat is within 0.02 of empty.',
      },
      update: (t) => {
        t.puff('note', -0.15, -0.19, 0.33, t.dt * 0.55, { v: [0, 0, 0.1] })
        t.puff('note', -0.1, 0.18, 0.24, t.dt * 0.45, { v: [0, 0, 0.1] })
      },
    }
  },
}

/** What the painter paints: the town, in the evening light, in thick strokes. */
const VIEW = ink(280, 220, (c, w, h) => {
  const sky = c.createLinearGradient(0, 0, 0, h * 0.62)
  sky.addColorStop(0, '#5b7fb0')
  sky.addColorStop(0.55, '#e9b684')
  sky.addColorStop(1, '#f4d6a0')
  c.fillStyle = sky
  c.fillRect(0, 0, w, h)
  // Sun and its reflection.
  c.fillStyle = '#fff1c0'
  c.beginPath()
  c.arc(w * 0.72, h * 0.5, 18, 0, 6.283)
  c.fill()
  // Cloud strokes.
  c.strokeStyle = 'rgba(255,230,215,.8)'
  c.lineWidth = 9
  c.lineCap = 'round'
  for (const [x, y, l] of [
    [30, 38, 70],
    [150, 28, 60],
    [90, 70, 80],
    [190, 62, 50],
  ] as const) {
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + l, y - 3)
    c.stroke()
  }
  // The town: blocks in browns and ochres, a tower, a crane, lit windows.
  const blocks: Array<[number, number, number, string]> = [
    [0, 70, 46, '#6a4a45'],
    [40, 100, 34, '#8a5a48'],
    [70, 60, 40, '#5c4042'],
    [108, 92, 30, '#9a6a4a'],
    [136, 50, 36, '#4f3a42'],
    [170, 84, 44, '#7a5242'],
    [212, 66, 40, '#5f4444'],
    [246, 96, 40, '#8a6048'],
  ]
  blocks.forEach(([x, hh, bw, col]) => {
    c.fillStyle = col
    c.fillRect(x, h * 0.66 - hh, bw, hh + 10)
  })
  c.fillStyle = '#ffd98a'
  for (let i = 0; i < 46; i++) {
    const b = blocks[i % blocks.length]!
    c.fillRect(
      b[0] + 5 + ((i * 11) % Math.max(10, b[2] - 10)),
      h * 0.66 - b[1] + 8 + ((i * 17) % Math.max(10, b[1] - 12)),
      4,
      5,
    )
  }
  c.strokeStyle = '#3b2a2c'
  c.lineWidth = 3
  c.beginPath()
  c.moveTo(130, h * 0.66 - 50)
  c.lineTo(130, h * 0.66 - 112)
  c.lineTo(200, h * 0.66 - 112)
  c.moveTo(130, h * 0.66 - 112)
  c.lineTo(112, h * 0.66 - 112)
  c.stroke()
  // The sea, in long strokes.
  const sea = c.createLinearGradient(0, h * 0.66, 0, h)
  sea.addColorStop(0, '#d9a07a')
  sea.addColorStop(1, '#2b4a72')
  c.fillStyle = sea
  c.fillRect(0, h * 0.66, w, h * 0.34)
  c.strokeStyle = 'rgba(255,236,190,.7)'
  c.lineWidth = 4
  for (let i = 0; i < 9; i++) {
    c.beginPath()
    c.moveTo(w * 0.6 + ((i * 23) % 50), h * 0.7 + i * 7)
    c.lineTo(w * 0.78 + ((i * 13) % 30), h * 0.7 + i * 7)
    c.stroke()
  }
  c.strokeStyle = 'rgba(30,40,70,.5)'
  for (let i = 0; i < 8; i++) {
    c.beginPath()
    c.moveTo((i * 41) % 200, h * 0.72 + i * 9)
    c.lineTo(((i * 41) % 200) + 70, h * 0.72 + i * 9)
    c.stroke()
  }
})
const OTHER = ink(150, 120, (c, w, h) => {
  c.fillStyle = '#d8d0b8'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#b8472f'
  c.fillRect(20, 30, 60, 60)
  c.fillStyle = '#2f5d7a'
  c.beginPath()
  c.arc(98, 60, 34, 0, 6.283)
  c.fill()
  c.fillStyle = '#e0b43a'
  c.fillRect(60, 18, 70, 18)
})

const painter: Scene = {
  id: 'painter',
  r: 0.9,
  make: () => {
    const mk = new Mk()
    const tilt = 0.17
    // The easel: two legs in front, one behind, a tray and a clamp; the canvas leans against it.
    const wood = '#b48a55'
    for (const s of [-1, 1]) {
      mk.rod([-0.07, s * 0.075, 0], [-0.045, s * 0.012, 0.37], 0.0048, wood, 0.0042, 0, 6)
    }
    mk.rod([0.12, 0, 0], [-0.04, 0, 0.36], 0.0048, wood, 0.0042, 0, 6)
    mk.box(-0.044, 0, 0.345, 0.02, 0.04, 0.03, C.woodDark, 0, 0.003)
    mk.rod([-0.066, -0.05, 0.13], [-0.066, 0.05, 0.13], 0.0025, wood)
    mk.plank([-0.081, 0, 0.138], [-0.05, 0, 0.138], 0.13, 0.006, wood, 0, 0.002)
    // Canvas: the stretcher on the back, linen on the front, with a picture.
    const [w0, h0] = [0.12, 0.09]
    const [nx, nz] = [-Math.cos(tilt), Math.sin(tilt)]
    const up: V3 = [Math.sin(tilt), 0, Math.cos(tilt)]
    const mid: V3 = [-0.064, 0, 0.225]
    const along = (k: number, y: number): V3 => [mid[0] + up[0] * k, y, mid[2] + up[2] * k]
    const edge = (p: V3): V3 => [p[0] - nx * -0.005, p[1], p[2]]
    mk.plank(along(-h0 / 2, 0), along(h0 / 2, 0), w0, 0.004, '#efe8d6', 0, 0.001)
    for (const s of [-1, 1]) {
      mk.plank(
        edge(along(-h0 / 2, s * (w0 / 2 - 0.004))),
        edge(along(h0 / 2, s * (w0 / 2 - 0.004))),
        0.007,
        0.007,
        '#c9a56e',
        0,
        0.001,
      )
    }
    for (const k of [-1, 1]) {
      const [p, q] = [along(k * (h0 / 2 - 0.004), -w0 / 2), along(k * (h0 / 2 - 0.004), w0 / 2)]
      mk.plank([p[0] + 0.005, p[1], p[2]], [q[0] + 0.005, q[1], q[2]], 0.007, 0.007, '#c9a56e', 0, 0.001)
    }
    mk.sign(VIEW, [mid[0] + nx * 0.0027, 0, mid[2] + nz * 0.0027], [nx, 0, nz], w0 - 0.006, h0 - 0.006)
    // Two finished ones against a crate, the paints on a stool.
    mk.box(0.28, -0.3, 0, 0.1, 0.08, 0.06, C.pine, 0, 0.004)
    mk.plank([0.26, -0.3, 0.06], [0.3, -0.3, 0.0], 0.07, 0.004, '#efe8d6', 0, 0.001)
    mk.plank([0.24, -0.35, 0.06], [0.285, -0.35, 0.0], 0.06, 0.004, '#efe8d6', 0, 0.001)
    mk.sign(OTHER, [0.256, -0.3, 0.032], [-0.8, 0, 0.5], 0.065, 0.055)
    stool(mk, -0.3, 0.32, 0.1, C.woodDark, 0.035)
    mk.box(-0.3, 0.32, 0.1, 0.07, 0.05, 0.012, '#6a4a30', 0, 0.003)
    for (const [i, col] of ['#c0392b', '#e0a030', '#2f6fa0', '#3f7f4a', '#f2efe6'].entries()) {
      mk.ball(-0.325 + i * 0.012, 0.32, 0.116, 0.005, 0.005, 0.003, col, 0, 5)
    }
    mk.cyl(-0.28, 0.34, 0.112, 0.012, 0.022, '#aab6b0', 0.012, 0, 8)
    for (let i = 0; i < 4; i++) {
      mk.rod(
        [-0.28 + (i - 1.5) * 0.004, 0.34, 0.13],
        [-0.28 + (i - 1.5) * 0.009, 0.34 + (i % 2) * 0.003, 0.17],
        0.0012,
        '#6b3a1c',
      )
    }
    return {
      mk,
      hit: { at: [-0.1, 0, 0.25], size: 0.6 },
      people: [
        { x: -0.27, y: 0.0, h: 0, does: 'wave', ink: { top: '#c9553a', hat: '#2a2a40' }, who: 'he' },
        { x: -0.55, y: -0.16, h: 0.1, does: 'think', ink: { top: '#5b6a4a' }, who: 'old he' },
        { x: -0.52, y: 0.14, h: -0.15, does: 'talk', ink: { top: '#5a4a8a' }, who: 'she' },
      ],
      card: {
        icon: 'paint-brush',
        tone: 'rose',
        title: 'Plein Air',
        sub: 'Oil on linen, view of the shop',
        text: 'Both critics agree the horizon is not perpendicular to the plumb line. The painter is not taking notes.',
      },
    }
  },
}

export { buskers, painter }
