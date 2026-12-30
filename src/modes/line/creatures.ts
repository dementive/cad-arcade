import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  LatheGeometry,
  Quaternion,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three'
import { or } from '../../core/must'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ball, box, clamp, cone, detail, hoop, lump, rod, TAU, weld, type XYZ } from './kit'
import { type Blob, skin } from './sdf'

/** Which bit of a body moves how; see `POSE` in aliens.ts. */
const LEG_L = 1
const LEG_R = 2
const ARM_L = 3
const ARM_R = 4
const HEAD = 5
const ROLL = 6
const JELLY = 7
const SPIN = 8
const CAPE = 9
const KNEE_L = 10
const KNEE_R = 11
const SHIELD = 12

/**
 * Gives a shape its place in the body: which part moves it and round what, how high the hip is above the ground, and what
 * it is made of (glow, shine, how loosely it hangs).
 */
const limb = (
  shape: BufferGeometry,
  id = 0,
  pivot: XYZ = [0, 0, 0],
  hip = 0,
  [glow, shine, loose]: [number, number, number?] = [0, 0, 0],
) => {
  const g = shape.index ? shape.toNonIndexed() : shape
  const n = g.getAttribute('position').count
  const a = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    a.set([id, ...pivot], i * 4)
  }
  g.setAttribute('aLimb', new BufferAttribute(a, 4))
  const m = g.hasAttribute('aMat') ? g.getAttribute('aMat') : undefined
  const mat = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    mat.set(m ? [m.getX(i), m.getY(i), hip, or(m.getW(i), loose ?? 0)] : [glow, shine, hip, loose ?? 0], i * 4)
  }
  g.setAttribute('aMat', new BufferAttribute(mat, 4))
  return g
}
const tint = new Color()
/** A colour that runs from one to the other along an axis. */
export const ramp = (a: string, b: string, from: number, to: number, axis: 0 | 1 | 2 = 2) => {
  const [ca, cb] = [new Color(a), new Color(b)]
  return (x: number, y: number, z: number) => tint.copy(ca).lerp(cb, clamp(([x, y, z][axis]! - from) / (to - from)))
}
/** A thin thing that trails off: too fine for the blended skin. Loose at its far end. */
const stalk = (from: XYZ, to: XYZ, r: number, r2: number, color: string, loose = 1) => {
  const d = new Vector3(...to).sub(new Vector3(...from))
  const len = d.length()
  const g = new CylinderGeometry(r2, r, len, 10, 4)
    .translate(0, len / 2, 0)
    .applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()))
    .translate(...from)
  const out = lump(g, color)
  const w = new Float32Array(out.getAttribute('position').count * 4)
  const q = out.getAttribute('position')
  for (let i = 0; i < q.count; i++) {
    w.set(
      [0, 0, 0, loose * clamp(new Vector3(q.getX(i), q.getY(i), q.getZ(i)).sub(new Vector3(...from)).dot(d) / len)],
      i * 4,
    )
  }
  out.setAttribute('aMat', new BufferAttribute(w, 4))
  return out
}
const both = (make: (s: 1 | -1) => Array<Blob>) => [...make(-1), ...make(1)]
const side = (s: number, [x, y, z]: XYZ): XYZ => [x, s * y, z]

/** Someone small with a big head, who has come a long way and has a drawing. */
const grey = () => {
  const L = 0.2
  const skinTone = ramp('#7fcfac', '#c6f1da', -0.14, 0.16, 0)
  const l: Array<BufferGeometry> = [
    limb(
      skin(
        [
          { a: [-0.015, 0, 0.31], r: [0.075, 0.085, 0.13], color: '#6fc7a6' },
          { a: [0.04, 0, 0.3], r: [0.05, 0.07, 0.1], color: '#dff7e4', k: 0.04, mat: [0.06, 0.1] },
          { a: [0, 0, 0.22], r: [0.065, 0.075, 0.05], color: '#5aa98c' },
          { a: [0.01, 0, 0.37], b: [0.02, 0, 0.45], r: 0.034, r2: 0.03, color: '#8fd8b7', k: 0.05 },
          { a: [-0.07, 0, 0.3], r: [0.03, 0.05, 0.05], color: '#4f9c82', paint: true },
        ],
        0.026,
        L,
      ),
      0,
      [0, 0, L],
      L,
    ),
    limb(
      skin(
        [
          { a: [0, 0, 0.64], r: [0.17, 0.19, 0.2], color: skinTone, mat: [0.05, -0.1] },
          { a: [0.05, 0, 0.52], r: [0.1, 0.1, 0.11], color: skinTone, k: 0.09, mat: [0.05, -0.1] },
          // A mouth, and cheeks that have been out in the wind.
          { a: [0.16, 0, 0.495], r: [0.03, 0.045, 0.008], color: '#000', k: 0.02, cut: true },
          { a: [0.155, 0, 0.495], r: [0.036, 0.052, 0.014], color: '#2c5f50', paint: true },
          ...both((s): Array<Blob> => [
            { a: side(s, [0.115, 0.115, 0.55]), r: [0.05, 0.04, 0.04], color: '#f2b9a6', paint: true, mat: [0.05, 0] },
            { a: side(s, [0.17, 0.012, 0.545]), r: 0.008, color: '#3f7f69', paint: true },
            { a: side(s, [-0.03, 0.08, 0.79]), r: 0.032, color: '#4da98a', paint: true },
            { a: side(s, [-0.11, 0.05, 0.68]), r: 0.026, color: '#4da98a', paint: true },
            { a: side(s, [0.02, 0.14, 0.72]), r: 0.02, color: '#4da98a', paint: true },
          ]),
        ],
        0.032,
        L,
      ),
      HEAD,
      [0, 0, 0.44],
      L,
    ),
  ]
  for (const s of [-1, 1] as const) {
    const leg = s < 0 ? LEG_L : LEG_R
    const knee = s < 0 ? KNEE_L : KNEE_R
    l.push(
      // Eyes: deep and glossy, each with two lights.
      limb(
        lump(ball(0.082, 20), '#05070d', [0.118, s * 0.095, 0.635], [s * -0.5, 0.15, 0], [0.55, 0.8, 1.25]),
        HEAD,
        [0, 0, 0.44],
        L,
        [0, -0.93],
      ),
      limb(lump(ball(0.021, 8), '#ffffff', [0.17, s * 0.078, 0.672]), HEAD, [0, 0, 0.44], L, [1.7, -1]),
      limb(lump(ball(0.011, 6), '#cfeaff', [0.165, s * 0.108, 0.595]), HEAD, [0, 0, 0.44], L, [1.7, -1]),
      limb(
        skin(
          [
            { a: [0, s * 0.095, 0.36], b: [0.012, s * 0.13, 0.27], r: 0.027, r2: 0.021, color: '#8fd8b7' },
            { a: [0.012, s * 0.13, 0.27], b: [0.05, s * 0.14, 0.2], r: 0.021, r2: 0.017, color: '#a9e3c4', k: 0.03 },
            { a: [0.065, s * 0.14, 0.18], r: [0.032, 0.022, 0.026], color: '#8fd8b7', k: 0.03 },
            { a: [0.085, s * 0.14, 0.18], b: [0.125, s * 0.15, 0.155], r: 0.007, r2: 0.005, color: '#7fcfac', k: 0.02 },
            { a: [0.09, s * 0.145, 0.175], b: [0.13, s * 0.14, 0.17], r: 0.007, r2: 0.005, color: '#7fcfac', k: 0.02 },
            { a: [0.085, s * 0.135, 0.185], b: [0.12, s * 0.12, 0.19], r: 0.007, r2: 0.005, color: '#7fcfac', k: 0.02 },
          ],
          0.014,
          L,
        ),
        s < 0 ? ARM_L : ARM_R,
        [0, s * 0.095, 0.36],
        L,
      ),
      limb(
        skin([{ a: [0, s * 0.06, L], b: [0.01, s * 0.06, 0.1], r: 0.037, r2: 0.03, color: '#6fc7a6' }], 0.014, L),
        leg,
        [0, s * 0.06, L],
        L,
      ),
      limb(
        skin(
          [
            { a: [0.01, s * 0.06, 0.1], b: [0, s * 0.06, 0.035], r: 0.029, r2: 0.021, color: '#8fd8b7' },
            { a: [0.04, s * 0.06, 0.024], r: [0.075, 0.036, 0.026], color: '#5aa98c', k: 0.04 },
          ],
          0.013,
          L,
        ),
        knee,
        [0.01, s * 0.06, 0.1],
        L,
      ),
    )
  }
  // The drawing, which says it is theirs.
  l.push(
    limb(
      lump(rod(0.045, 0.42, 0.045, 12), '#4f8fe8', [0.06, 0.15, 0.34], [0.5, 0.9, 0]),
      ROLL,
      [0, 0.1, 0.37],
      L,
      [0, -0.3],
    ),
    limb(lump(rod(0.047, 0.05, 0.047, 12), '#ff5a4a', [0.06, 0.15, 0.34], [0.5, 0.9, 0]), ROLL, [0, 0.1, 0.37], L),
  )
  return weld(l)
}

/** Hard-edged pieces: one colour each, smooth inside, with a seam where they meet. */
const piece = (color: string | ((p: Vector3) => Color), at: XYZ, r: XYZ, rot: XYZ = [0, 0, 0]) =>
  lump(ball(1, 28), color, at, rot, r)
/** A tapered limb with round ends. */
const taper = (from: XYZ, to: XYZ, r: number, r2: number, color: string) => {
  const d = new Vector3(...to).sub(new Vector3(...from))
  const len = d.length()
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize())
  const tube = new CylinderGeometry(r2, r, len, 14, 1, true)
    .translate(0, len / 2, 0)
    .applyQuaternion(q)
    .translate(...from)
  return weld([
    lump(tube, color),
    lump(new SphereGeometry(r, 14, 9).translate(...from), color),
    lump(new SphereGeometry(r2, 14, 9).translate(...to), color),
  ])
}
/** A plate with a thickness along x, a little curved across, like a riot shield. */
const slab = (
  w: number,
  h: number,
  t: number,
  bulge: number,
  color: string | ((p: Vector3) => Color),
  at: XYZ,
  rot: XYZ = [0, 0, 0],
) => {
  const g = new BoxGeometry(t, w, h, 1, 12, 8)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    p.setX(i, p.getX(i) - bulge * (p.getY(i) / (w / 2)) ** 2)
  }
  g.computeVertexNormals()
  return lump(g, color, at, rot)
}
const by = (a: string, b: string, from: number, to: number) => {
  const [ca, cb] = [new Color(a), new Color(b)]
  return (p: Vector3) => tint.copy(ca).lerp(cb, clamp((p.z - from) / (to - from)))
}

/** Large, square, and entirely behind a shield. */
const marine = () => {
  const L = 0.26
  const navy = '#2c4aa0'
  const deep = '#1b2a66'
  const gold = '#ffc21a'
  const dark = '#121733'
  const P = (g: BufferGeometry, id = 0, pivot: XYZ = [0, 0, 0], mat: [number, number, number?] = [0, 0]) =>
    limb(g, id, pivot, L, mat)
  const l: Array<BufferGeometry> = [
    P(piece(navy, [0, 0, 0.53], [0.17, 0.22, 0.19])),
    P(piece(gold, [0.1, 0, 0.55], [0.1, 0.18, 0.14])),
    P(piece(dark, [0.115, 0, 0.55], [0.1, 0.011, 0.145])),
    P(piece(dark, [0.03, 0, 0.68], [0.08, 0.1, 0.04])),
    ...[0, 1, 2].map((i) =>
      P(piece(i % 2 !== 0 ? deep : navy, [0.01, 0, 0.43 - i * 0.048], [0.125 + i * 0.004, 0.17, 0.03])),
    ),
    P(piece(gold, [0.01, 0, 0.29], [0.135, 0.18, 0.03])),
    P(piece(dark, [0.14, 0, 0.29], [0.03, 0.05, 0.03])),
    P(piece(deep, [0, 0, 0.24], [0.12, 0.15, 0.07])),
    P(piece(dark, [-0.2, 0, 0.5], [0.09, 0.13, 0.17])),
    ...[-1, 1].map((s) => P(piece('#ff6a3d', [-0.285, s * 0.05, 0.55], [0.014, 0.025, 0.05]), 0, [0, 0, 0], [1.5, 0])),
    // The head: a dark band for the eyes, a light along its top.
    P(piece(navy, [0.03, 0, 0.78], [0.15, 0.145, 0.14]), HEAD, [0, 0, 0.66]),
    P(piece(gold, [-0.02, 0, 0.9], [0.1, 0.03, 0.05]), HEAD, [0, 0, 0.66]),
    P(piece('#05071a', [0.125, 0, 0.78], [0.07, 0.125, 0.048]), HEAD, [0, 0, 0.66], [0, -0.9]),
    P(piece('#8aeaff', [0.19, 0, 0.805], [0.012, 0.1, 0.01]), HEAD, [0, 0, 0.66], [2, -0.9]),
    P(piece(deep, [0.1, 0, 0.705], [0.075, 0.1, 0.04]), HEAD, [0, 0, 0.66]),
    ...[-1, 1].map((s) => P(piece(gold, [0.02, s * 0.15, 0.78], [0.04, 0.04, 0.05]), HEAD, [0, 0, 0.66])),
    P(stalk([-0.1, -0.06, 0.85], [-0.22, -0.1, 1.04], 0.011, 0.007, '#cfe0ff'), HEAD, [0, 0, 0.66]),
    P(lump(ball(0.02, 8), '#ff5a4a', [-0.22, -0.1, 1.04]), HEAD, [0, 0, 0.66], [1.5, 0]),
    // The shield: a frame that is lit along its edge, a face with a stripe and scratches.
    P(slab(0.62, 0.78, 0.035, 0.07, '#c9f7ff', [0.3, 0.02, 0.45]), SHIELD, [0.3, 0.1, 0.45], [0.8, -0.5]),
    P(
      slab(0.55, 0.71, 0.05, 0.065, by('#1f9fe0', '#4cc8ff', 0.15, 0.75), [0.318, 0.02, 0.45]),
      SHIELD,
      [0.3, 0.1, 0.45],
      [0.05, -0.3],
    ),
    P(slab(0.085, 0.64, 0.056, 0.0, gold, [0.322, 0.02, 0.45]), SHIELD, [0.3, 0.1, 0.45], [0, -0.3]),
    ...(
      [
        [0.12, 0.62, 0.6],
        [-0.14, 0.38, -0.5],
        [0.16, 0.3, 0.9],
        [-0.18, 0.55, 0.3],
        [0.1, 0.25, -0.7],
      ] as const
    ).map(([y, z, a]) =>
      P(
        slab(0.008, 0.13, 0.058, 0, '#e9fcff', [0.318 - 0.065 * (y / 0.275) ** 2, y, z], [a, 0, 0]),
        SHIELD,
        [0.3, 0.1, 0.45],
        [0.6, 0],
      ),
    ),
  ]
  for (const s of [-1, 1] as const) {
    const left = s < 0
    l.push(
      P(piece(gold, [0, s * 0.255, 0.64], [0.1, 0.095, 0.085]), left ? ARM_L : ARM_R, [0, s * 0.255, 0.6]),
      P(piece(deep, [0, s * 0.255, 0.665], [0.09, 0.085, 0.03]), left ? ARM_L : ARM_R, [0, s * 0.255, 0.6]),
      ...(left
        ? [
            P(taper([0, s * 0.255, 0.6], [0.02, s * 0.27, 0.46], 0.055, 0.05, navy), ARM_L, [0, s * 0.255, 0.6]),
            P(taper([0.02, s * 0.27, 0.46], [0.1, s * 0.24, 0.36], 0.05, 0.045, deep), ARM_L, [0, s * 0.255, 0.6]),
            P(piece(gold, [0.12, s * 0.24, 0.34], [0.058, 0.058, 0.058]), ARM_L, [0, s * 0.255, 0.6]),
          ]
        : [
            P(taper([0, s * 0.255, 0.6], [0.08, s * 0.27, 0.5], 0.055, 0.05, navy), ARM_R, [0, s * 0.255, 0.6]),
            P(taper([0.08, s * 0.27, 0.5], [0.22, s * 0.21, 0.44], 0.05, 0.045, deep), ARM_R, [0, s * 0.255, 0.6]),
            P(piece(gold, [0.24, s * 0.2, 0.44], [0.058, 0.058, 0.058]), ARM_R, [0, s * 0.255, 0.6]),
          ]),
      P(taper([0, s * 0.1, 0.28], [0.01, s * 0.11, 0.15], 0.075, 0.062, navy), left ? LEG_L : LEG_R, [0, s * 0.1, L]),
      P(taper([0.01, s * 0.11, 0.15], [0, s * 0.11, 0.055], 0.06, 0.05, deep), left ? KNEE_L : KNEE_R, [
        0.01,
        s * 0.11,
        0.15,
      ]),
      P(piece(gold, [0.06, s * 0.11, 0.155], [0.05, 0.075, 0.05]), left ? KNEE_L : KNEE_R, [0.01, s * 0.11, 0.15]),
      P(piece(gold, [0.05, s * 0.11, 0.05], [0.11, 0.068, 0.052]), left ? KNEE_L : KNEE_R, [0.01, s * 0.11, 0.15]),
      P(piece(dark, [0.05, s * 0.11, 0.012], [0.11, 0.068, 0.025]), left ? KNEE_L : KNEE_R, [0.01, s * 0.11, 0.15]),
    )
  }
  return weld(l)
}

/** Jelly with opinions. Comes apart into three smaller opinions. */
const blob = () => {
  const jelly = ramp('#d81f78', '#ff5fb4', 0.05, 0.62)
  const l: Array<BufferGeometry> = [
    limb(
      skin(
        [
          { a: [0, 0, 0.36], r: [0.4, 0.4, 0.33], color: jelly, mat: [0.14, -0.75] },
          { a: [0.08, 0, 0.3], r: [0.3, 0.3, 0.25], color: '#ff7cc4', paint: true, mat: [0.2, -0.8] },
          { a: [0, 0, 0.07], r: [0.46, 0.46, 0.1], color: '#d82a86', k: 0.12, mat: [0.15, -0.6] },
          ...[0, 1, 2, 3, 4].map((i): Blob => ({
            a: [Math.cos(i * 1.257 + 0.3) * 0.36, Math.sin(i * 1.257 + 0.3) * 0.36, 0.06],
            r: 0.1,
            color: '#ff4fa6',
            k: 0.08,
            mat: [0.2, -0.7],
          })),
          // A bright spot, as if a window were near, and two dimples.
          {
            a: [0.17, 0.2, 0.58],
            r: [0.08, 0.045, 0.045],
            color: '#ffffff',
            paint: true,
            mat: [0.9, -0.9],
            rot: [0, 0.4, 0.6],
          },
          { a: [-0.2, -0.15, 0.55], r: 0.07, color: '#ffa2d9', paint: true, mat: [0.4, -0.8] },
          { a: [-0.05, 0.25, 0.4], r: 0.05, color: '#ffa2d9', paint: true, mat: [0.4, -0.8] },
          // A smile with a tongue in it.
          { a: [0.405, 0, 0.3], r: [0.05, 0.13, 0.035], color: '#000', k: 0.03, cut: true },
          { a: [0.4, 0, 0.3], r: [0.055, 0.14, 0.042], color: '#5a0f35', paint: true },
          { a: [0.395, 0.04, 0.275], r: [0.03, 0.05, 0.018], color: '#ff8fc8', paint: true, mat: [0.4, -0.5] },
          // A sprout on top.
        ],
        0.038,
        0,
      ),
      JELLY,
    ),
    limb(stalk([0, 0, 0.6], [0.04, 0.02, 0.86], 0.02, 0.011, '#ffd6ef'), JELLY),
    limb(lump(ball(0.05, 12), '#fff0a0', [0.04, 0.02, 0.88]), JELLY, [0, 0, 0], 0, [1.2, 0, 1]),
  ]
  for (const [y, z, r] of [
    [-0.14, 0.47, 0.105],
    [0.14, 0.52, 0.12],
    [0.02, 0.72, 0.065],
  ] as const) {
    const x = 0.33 - z * 0.12 + 0.02
    l.push(
      limb(lump(ball(r, 18), '#ffffff', [x, y, z], [0, 0, 0], [0.8, 1, 1]), JELLY, [0, 0, 0], 0, [0.12, -0.5]),
      limb(lump(ball(r * 0.58, 12), '#12051a', [x + r * 0.62, y, z]), JELLY, [0, 0, 0], 0, [0, -0.9]),
      limb(
        lump(ball(r * 0.2, 8), '#ffffff', [x + r * 0.95, y - r * 0.2, z + r * 0.25]),
        JELLY,
        [0, 0, 0],
        0,
        [1.7, -1],
      ),
    )
  }
  return weld(l)
}

/** One grey, one saucer, no licence. */
const saucer = () => {
  const P = (g: BufferGeometry, id = 0, mat: [number, number, number?] = [0, 0]) => limb(g, id, [0, 0, 0], 0, mat)
  const hull = (p: Vector3) => (p.z > 0 ? tint.set('#d27a00').lerp(new Color('#f5a800'), p.z) : tint.set('#5e3008'))
  const glass = '#2fe0cf'
  const l: Array<BufferGeometry> = [
    P(lump(ball(1, 34), hull, [0, 0, 0.2], [0, 0, 0], [0.5, 0.5, 0.13]), 0, [0, -0.3]),
    P(lump(hoop(0.485, 0.028, 44), '#171a30', [0, 0, 0.2]), 0, [0, -0.5]),
    // Seams in the hull.
    P(lump(hoop(0.33, 0.007, 40), '#6e3a00', [0, 0, 0.2 + 0.13 * Math.sqrt(1 - 0.4356) + 0.002])),
    P(lump(hoop(0.42, 0.007, 40), '#6e3a00', [0, 0, 0.2 + 0.13 * Math.sqrt(1 - 0.7056) + 0.002])),
    ...Array.from({ length: 8 }, (_, i) =>
      P(
        lump(
          box(0.17, 0.01, 0.01),
          '#6e3a00',
          [Math.cos((i / 8) * TAU) * 0.33, Math.sin((i / 8) * TAU) * 0.33, 0.272],
          [0, 0, (i / 8) * TAU],
        ),
      ),
    ),
    // The underside: an emitter and three feet.
    P(lump(ball(1, 20), '#33f0ff', [0, 0, 0.085], [0, 0, 0], [0.16, 0.16, 0.04]), 0, [2, -0.5]),
    ...[0, 1, 2].map((i) =>
      P(
        taper(
          [Math.cos(i * 2.094 + 0.5) * 0.24, Math.sin(i * 2.094 + 0.5) * 0.24, 0.12],
          [Math.cos(i * 2.094 + 0.5) * 0.3, Math.sin(i * 2.094 + 0.5) * 0.3, 0.03],
          0.03,
          0.045,
          '#3b3f5e',
        ),
      ),
    ),
    // A glass dome as a cage of light, and a pilot who is easy to see through it.
    P(lump(hoop(0.2, 0.011, 28), glass, [0, 0, 0.27]), 0, [1.2, -0.7]),
    P(lump(hoop(0.2, 0.01, 28, Math.PI), glass, [0, 0, 0.27], [Math.PI / 2, 0, 0], [1, 1, 0.85]), 0, [1.2, -0.7]),
    P(
      lump(hoop(0.2, 0.01, 28, Math.PI), glass, [0, 0, 0.27], [Math.PI / 2, 0, Math.PI / 2], [1, 1, 0.85]),
      0,
      [1.2, -0.7],
    ),
    P(piece('#7fd4a8', [0.03, 0, 0.35], [0.095, 0.095, 0.105]), 0, [0.08, -0.2]),
    P(piece('#4f9c82', [0, 0, 0.27], [0.075, 0.075, 0.06])),
    P(piece('#07090f', [0.1, 0.045, 0.37], [0.03, 0.04, 0.05], [0, 0, 0.3]), 0, [0, -0.9]),
    P(piece('#07090f', [0.1, -0.045, 0.37], [0.03, 0.04, 0.05], [0, 0, -0.3]), 0, [0, -0.9]),
    P(lump(ball(0.01, 6), '#ffffff', [0.125, 0.04, 0.385]), 0, [1.7, -1]),
    P(lump(ball(0.01, 6), '#ffffff', [0.125, -0.05, 0.385]), 0, [1.7, -1]),
    P(stalk([-0.15, 0, 0.34], [-0.27, 0, 0.58], 0.012, 0.008, '#d6dcff'), 0),
    P(lump(ball(0.025, 8), '#ff4a5e', [-0.27, 0, 0.59]), 0, [1.6, 0]),
  ]
  // Eight lights on the dark ring, each blinking in its own time.
  const colors = ['#ff2f4a', '#ffe14d', '#2ee6ff', '#5bff7a', '#ff5bd1', '#ff9f1c', '#5b7bff', '#ffffff']
  for (let i = 0; i < 8; i++) {
    l.push(
      P(
        lump(
          ball(0.05, 10),
          colors[i]!,
          [Math.cos((i / 8) * TAU) * 0.49, Math.sin((i / 8) * TAU) * 0.49, 0.2],
          [0, 0, 0],
          [1, 1, 0.8],
        ),
        SPIN,
        [1.6, -0.5, i / 8],
      ),
    )
  }
  // A soft cone of light below, as a screen of dots: only in the close cut.
  if (detail.k > 0.55) {
    l.push(
      P(
        lump(
          new CylinderGeometry(0.07, 0.34, 0.78, 18, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.33),
          '#8dfff0',
        ),
        0,
        [1.1, 5],
      ),
    )
  }
  return weld(l)
}

/** Believes it cannot be seen. Takes a few steps, then has to look round. */
const cloak = () => {
  const L = 0.25
  const P = (g: BufferGeometry, id = 0, pivot: XYZ = [0, 0, 0], mat: [number, number, number?] = [0, 0]) =>
    limb(g, id, pivot, L, mat)
  // A robe with folds that open towards the hem.
  const profile = [
    [0.001, 0.6],
    [0.09, 0.58],
    [0.14, 0.5],
    [0.17, 0.38],
    [0.21, 0.24],
    [0.27, 0.1],
    [0.3, 0.035],
    [0.31, 0],
  ].map(([r, z]) => new Vector2(r, z))
  const raw = new LatheGeometry(profile, Math.max(16, Math.round(44 * detail.k))).rotateX(Math.PI / 2)
  raw.deleteAttribute('uv')
  const rob = mergeVertices(raw, 1e-4)
  const pos = rob.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const a = Math.atan2(y, x)
    const hem = clamp((0.4 - z) / 0.4)
    const k = 1 + hem * (0.1 * Math.sin(a * 6 + 1.3) + 0.045 * Math.sin(a * 11))
    pos.setXYZ(i, x * k, y * k, z + hem * hem * 0.035 * Math.sin(a * 6 + 1.3))
  }
  rob.computeVertexNormals()
  const robe = (p: Vector3) =>
    p.z < 0.045 ? tint.set('#4fe0c0') : tint.set('#2a1370').lerp(new Color('#6a34d9'), clamp((p.z - 0.05) / 0.5))
  const violet = '#6a34d9'
  const l: Array<BufferGeometry> = [
    P(lump(rob, robe), CAPE, [0, 0, 0.5], [0.1, -0.4]),
    P(piece('#5a2bc0', [-0.02, 0, 0.65], [0.17, 0.15, 0.19]), HEAD, [0, 0, 0.5], [0.04, -0.2]),
    P(stalk([-0.08, 0, 0.72], [-0.28, 0, 0.9], 0.075, 0.012, '#6a34d9'), HEAD, [0, 0, 0.5]),
    P(
      lump(hoop(0.1, 0.028, 26), '#9a62ff', [0.1, 0, 0.62], [0, Math.PI / 2, 0], [1, 1.1, 1]),
      HEAD,
      [0, 0, 0.5],
      [0.3, -0.3],
    ),
    P(piece('#04010a', [0.075, 0, 0.62], [0.085, 0.085, 0.11]), HEAD, [0, 0, 0.5]),
    P(piece('#3a1a86', [-0.02, 0, 0.5], [0.14, 0.14, 0.05]), HEAD, [0, 0, 0.5]),
  ]
  for (const s of [-1, 1] as const) {
    l.push(
      P(
        lump(ball(0.036, 10), '#fff36b', [0.135, s * 0.05, 0.63], [0, 0, 0], [0.45, 1.1, 1.4]),
        HEAD,
        [0, 0, 0.5],
        [2.6, -0.5],
      ),
      P(taper([0.03, s * 0.12, 0.47], [0.14, s * 0.17, 0.35], 0.055, 0.036, violet), CAPE, [0, 0, 0.5]),
      P(piece('#d7c0ff', [0.15, s * 0.175, 0.335], [0.032, 0.032, 0.032]), CAPE, [0, 0, 0.5], [0.15, -0.2]),
      P(piece('#2a1370', [0.04, s * 0.08, 0.03], [0.065, 0.045, 0.032]), s < 0 ? LEG_L : LEG_R, [0, s * 0.08, L]),
    )
  }
  return weld(l)
}
export const creatures = { grey, marine, blob, saucer, cloak }

/** What they might have worn, had things gone differently: a mortarboard, a crown, a chef's hat, a hard hat. */
export const hats = () => [
  weld([
    limb(lump(box(0.36, 0.36, 0.03), '#ffffff', [0, 0, 0.84]), HEAD, [0, 0, 0.44]),
    limb(lump(rod(0.13, 0.1), '#ffffff', [0, 0, 0.79]), HEAD, [0, 0, 0.44]),
    limb(lump(rod(0.012, 0.18), '#ffffff', [0.17, 0.17, 0.75]), HEAD, [0, 0, 0.44]),
  ]),
  weld([
    limb(
      lump(new CylinderGeometry(0.15, 0.13, 0.14, 8).rotateX(Math.PI / 2), '#ffffff', [0, 0, 0.83]),
      HEAD,
      [0, 0, 0.44],
    ),
    ...[0, 1, 2, 3, 4].map((i) =>
      limb(
        lump(cone(0.05, 0.13, 6), '#ffffff', [Math.cos(i * 1.257) * 0.16, Math.sin(i * 1.257) * 0.16, 0.95]),
        HEAD,
        [0, 0, 0.44],
      ),
    ),
  ]),
  weld([
    limb(lump(rod(0.13, 0.16), '#ffffff', [0, 0, 0.84]), HEAD, [0, 0, 0.44]),
    limb(lump(ball(0.19, 14), '#ffffff', [0, 0, 0.98], [0, 0, 0], [1, 1, 0.65]), HEAD, [0, 0, 0.44]),
  ]),
  weld([
    limb(
      lump(new SphereGeometry(0.21, 18, 10, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2), '#ffffff', [0, 0, 0.68]),
      HEAD,
      [0, 0, 0.44],
    ),
    limb(lump(rod(0.27, 0.025), '#ffffff', [0.03, 0, 0.69]), HEAD, [0, 0, 0.44]),
  ]),
]
