import { ball, bone, Clay, egg, type Field, mix, ring, type V3 } from './clay.ts'
import type { Frame } from './frame.ts'
import { throat } from './body.ts'

/* Heads. In their own measure: the chin at z = 0, the crown at about 0.3, looking along +x. `Face` is what makes one differ from the next. */

export interface Face {
  /** All about 1: how wide the jaw, how strong the chin, how full the cheeks. */
  jaw: number
  chin: number
  cheek: number
  /** Nose: length, width, how much it turns up, and the hump. */
  nose: number
  wing: number
  up: number
  hump: number
  brow: number
  ear: number
  lip: number
  /** 0 young, 1 old: hollows under the cheekbones, bags, a softer jaw. */
  age: number
}
const FACE: Face = {
  jaw: 1,
  chin: 1,
  cheek: 1,
  nose: 1,
  wing: 0.92,
  up: 0.4,
  hump: 0,
  brow: 1,
  ear: 1,
  lip: 1,
  age: 0,
}
/** The same few faces for everybody: hair, clothes and colors do the rest. */
export const FACES: Record<Frame['sort'], Array<Face>> = {
  he: [
    FACE,
    { ...FACE, jaw: 1.09, chin: 1.12, nose: 1.12, wing: 1.0, brow: 1.2, cheek: 0.92 },
    { ...FACE, jaw: 0.93, nose: 1.24, wing: 0.86, up: 0.1, hump: 1, chin: 0.94, lip: 0.85 },
    { ...FACE, jaw: 1.05, wing: 1.24, nose: 0.98, lip: 1.3, cheek: 1.04 },
    { ...FACE, jaw: 1.12, cheek: 1.2, nose: 0.9, wing: 1.1, up: 0.7, chin: 0.9 },
  ],
  she: [
    { ...FACE, brow: 0.9 },
    { ...FACE, jaw: 0.96, lip: 1.15, nose: 1.1, wing: 0.86, up: 0.2, cheek: 0.96, brow: 0.9 },
    { ...FACE, wing: 1.15, lip: 1.28, nose: 0.98, jaw: 1.03 },
    { ...FACE, cheek: 1.18, jaw: 1.05, nose: 0.82, up: 0.8, chin: 0.92 },
    { ...FACE, jaw: 0.93, nose: 1.2, hump: 0.7, up: 0.1, wing: 0.84, lip: 0.95, brow: 1.1 },
  ],
  kid: [
    { ...FACE, cheek: 1.12 },
    { ...FACE, cheek: 1.2, wing: 1.12, up: 0.7, jaw: 1.04 },
    { ...FACE, cheek: 1.05, jaw: 0.95, nose: 1.2 },
  ],
}
export const EYE: V3 = [0.0765, 0.0475, 0.136]
export const MOUTH: V3 = [0.108, 0, 0.05]
/** How far the mouth is open while it is made. */
const GAPE = 0.0055

/** From the head's own measure to where it is, and back. */
export const headward = (f: Frame) => {
  const s = f.head
  const o: V3 = [0.004, 0, f.chin]
  return { s, o, to: (p: V3): V3 => [o[0] + p[0] * s, o[1] + p[1] * s, o[2] + p[2] * s] }
}

const skull = (f: Frame, q: Face) => {
  const she = f.sort === 'she'
  const kid = f.sort === 'kid'
  const j = q.jaw * (she ? 0.9 : kid ? 0.94 : 1)
  const c = new Clay()
    .add(egg([-0.016, 0, 0.187], [0.132, 0.119, 0.121]))
    // Forehead and temples down to the jaw.
    .add(egg([0.016, 0, 0.135], [0.1, 0.103, 0.12]), 0.05)
    .add(egg([0.016, 0, 0.074], [0.086, 0.08 * j, 0.075]), 0.05)
    .both((s) => bone([-0.02, s * 0.073 * j, 0.072], [0.07, s * 0.022 * j, 0.02], 0.03, 0.025), 0.035)
    .add(egg([0.082, 0, 0.018], [0.034 * q.chin, 0.036 * mix(1, j, 0.7), 0.027]), 0.03)
    .both((s) => egg([0.062, s * 0.049, 0.09], [0.041, 0.036, 0.034 * q.cheek]), 0.045)
  if (q.age > 0.4) {
    for (const s of [1, -1]) {
      c.cut(ball([0.076, s * 0.102, 0.058], 0.026 * q.age), 0.04)
    }
  }
  return c
}

/** How high the upper lid is over the middle of the eye, in parts of it, from the inner corner (-1) to the outer. */
export const lidTop = (f: Frame, v: number) =>
  0.1 * v + (f.sort === 'she' ? 0.6 : f.sort === 'kid' ? 0.6 : 0.53) * Math.pow(Math.max(0, 1 - (v * v) / 0.92), 0.62)
/** Lids round the eye: a shell a little larger than it, open like an almond. */
const lids = (f: Frame, s: number): Clay => {
  const R = f.eye
  const e: V3 = [EYE[0], s * EYE[1], EYE[2]]
  const she = f.sort === 'she'
  return new Clay().add(ball(e, R + 0.0042)).cut((x, y, z) => {
    const v = ((y - e[1]) * s) / R
    const [a, b] = [z - e[2], x - e[0]]
    // High in the middle, a little higher outside.
    const u = Math.max(0, 1 - (v * v) / 0.92)
    const top = R * (lidTop(f, v) + 0.055)
    const low = R * (0.1 * v - (she ? 0.56 : 0.54) * Math.pow(u, 0.8))
    return Math.max(a - top, low - a, 0.004 - b, Math.abs(v) * R - 0.96 * R)
  }, 0.0035)
}

const head = (f: Frame, q: Face): Clay => {
  const she = f.sort === 'she'
  const kid = f.sort === 'kid'
  const c = skull(f, q)
  // Brows, and hollows for the eyes.
  c.both(
    (s) => bone([0.099, s * 0.018, 0.166], [0.083, s * 0.07, 0.17], 0.017 * q.brow * (she || kid ? 0.86 : 1), 0.014),
    0.03,
  )
  c.cut(egg([0.128, 0.05, 0.135], [0.03, 0.034, 0.024]), 0.03).cut(
    egg([0.128, -0.05, 0.135], [0.03, 0.034, 0.024]),
    0.03,
  )
  c.both((s) => lids(f, s).field, 0.006)
  // Nose: down from between the eyes, a tip, and two wings.
  const n = q.nose * (kid ? 0.62 : she ? 0.78 : 0.94)
  const tip: V3 = [0.112 + 0.034 * n, 0, 0.09 + 0.012 * q.up - 0.008 * (n - 1)]
  c.add(bone([0.098, 0, 0.152], [0.108 + 0.022 * n, 0, 0.112], 0.0118 * q.wing, 0.0135 * q.wing), 0.022)
  if (q.hump !== 0) {
    c.add(ball([0.116 + 0.01 * q.hump, 0, 0.13], 0.011), 0.014)
  }
  c.add(egg(tip, [0.0185 * n, 0.0178 * q.wing * (0.6 + 0.4 * n), 0.0165]), 0.018)
  c.both((s) => ball([tip[0] - 0.017, s * 0.0165 * q.wing * (0.5 + 0.5 * n), tip[2] - 0.0035], 0.0112 * q.wing), 0.01)
  // Lips, and the mouth between them.
  const [mx, , mz] = MOUTH
  const wide = (she ? 0.0315 : 0.034) * (kid ? 0.84 : 1)
  const l = q.lip * (she ? 1.18 : 1)
  // Everything about the mouth is bent up a little towards its corners.
  const smile =
    (d: Field): Field =>
    (x, y, z) =>
      d(x, y, z - 0.0085 * (y / wide) ** 2 * (y * y < 0.0025 ? 1 : 0.0025 / (y * y)))
  c.add(egg([mx - 0.015, 0, mz + 0.002], [0.0265, 0.046, 0.028]), 0.024)
  const x = (y: number) => mx + 0.0062 - 9 * y * y
  c.both(
    (s) =>
      smile(
        bone([x(0.004) + 0.001, s * 0.005, mz + GAPE + 0.0024], [x(wide), s * wide, mz + 0.0026], 0.0046 * l, 0.0024),
      ),
    0.007,
  )
  c.both(
    (s) => smile(bone([x(0) + 0.0008, 0, mz - GAPE - 0.0022], [x(wide), s * wide, mz + 0.0012], 0.0058 * l, 0.0024)),
    0.007,
  )
  c.cut(smile(egg([mx + 0.004, 0, mz], [0.034, wide * 0.95, GAPE])), 0.0024)
  // A shell, a hollow, and a lobe.
  const w = q.ear * (kid ? 1.04 : 1)
  c.both((s) => egg([-0.016, s * 0.117, 0.122], [0.0255 * w, 0.0145, 0.034 * w]), 0.014).both(
    (s) => ball([-0.006, s * 0.112, 0.092], 0.0115 * w),
    0.014,
  )
  c.cut(egg([-0.008, 0.134, 0.126], [0.0145 * w, 0.0125, 0.0215 * w]), 0.007).cut(
    egg([-0.008, -0.134, 0.126], [0.0145 * w, 0.0125, 0.0215 * w]),
    0.007,
  )
  c.both((s) => ring([-0.017, s * 0.1255, 0.127], 0.0205 * w, 0.0042, [Math.PI / 2, 0, s * 0.3]), 0.005)
  return c
}
/** The head on its neck, in the head's own measure. */
export const bust = (f: Frame, q: Face) => {
  const { s, o } = headward(f)
  const t = throat(f)
  return head(f, q).add((x, y, z) => t(x * s + o[0], y * s + o[1], z * s + o[2]) / s, 0.045)
}
