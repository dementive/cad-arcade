import { type Clay, blend, BODY, type Coat, FACE, LEGS, NECK, type Ring, TAIL, type V3 } from './clay'

/*
 * The bodies most animals share: four legs and a head on a neck, or two legs and wings. A kind says how long, how thick and
 * which colors, and adds what makes it what it is.
 */

export const BLACK = '#0b0b0d'
export interface Quad {
  /** How high the hips are, and how far apart front and back. */
  hip: number
  len: number
  /** Half width and half height of the chest, the waist and the rump. */
  chest: [number, number]
  waist: [number, number]
  rump: [number, number]
  /** How much higher than usual the shoulders, the middle and the rump sit. */
  back?: [number, number, number]
  coat: Coat
  /** Legs, if not like the rest, and from the knee down. */
  limbs?: string
  socks?: string
  hoof?: string
  /** Thickness of thigh and ankle. */
  leg: [number, number]
  paw?: number
  /** From the shoulders to the skull, and how thick the neck is at either end. */
  neck: [number, number]
  throat: [number, number]
  mane?: string
  /** Half length, width and height of the skull; how long the snout is, and half its width and height at the tip. */
  skull: [number, number, number]
  snout: [number, number, number]
  face?: Coat
  muzzle?: string
  nose?: string
  /** How far the nose hangs at rest. */
  tip?: number
  eye?: number
  eyes?: string
  gait?: 'walk' | 'trot' | 'amble' | 'hop'
  /** Stripes or spots: see `Clay.mark`. On the legs only with `all`. */
  mark?: Clay['mark']
  all?: boolean
}
const STEPS = {
  walk: [0.25, 0.75, 0, 0.5],
  trot: [0, 0.5, 0.5, 0],
  amble: [0.12, 0.62, 0, 0.5],
  hop: [0.5, 0.56, 0, 0.03],
}

export const quad = (c: Clay, q: Quad) => {
  const was = c.mark
  c.mark = q.mark ?? was
  const { hip, len } = q
  const [fore, hind] = [len / 2, -len / 2]
  const lift = q.back ?? [0, 0, 0]
  const [cz, wz, rz] = [
    hip + q.chest[1] * 0.35 + lift[0],
    hip + q.waist[1] * 0.35 + lift[1],
    hip + q.rump[1] * 0.35 + lift[2],
  ]
  const [cw, ch] = q.chest
  const [ww, wh] = q.waist
  const [rw, rh] = q.rump
  c.loft(
    [
      [hind - rh * 0.86, 0, rz + rh * 0.12, rw * 0.36, rh * 0.42],
      [hind - rh * 0.52, 0, rz + rh * 0.05, rw * 0.8, rh * 0.82],
      [hind + rh * 0.05, 0, rz, rw, rh],
      [hind + len * 0.32, 0, (rz + wz) / 2, (rw + ww * 2) / 3, (rh + wh * 2) / 3],
      [fore - len * 0.32, 0, (wz * 2 + cz) / 3, (ww * 2 + cw) / 3, (wh * 2 + ch) / 3],
      [fore - ch * 0.1, 0, cz, cw, ch],
      [fore + ch * 0.42, 0, cz + ch * 0.02, cw * 0.84, ch * 0.86],
      [fore + ch * 0.8, 0, cz + ch * 0.08, cw * 0.46, ch * 0.52],
    ],
    q.coat,
    12,
  )
  if (!q.all) {
    c.mark = was
  }
  // Legs. The back ones bend the other way.
  const step = STEPS[q.gait ?? 'walk']
  const [r, e] = q.leg
  const top = q.limbs ?? (typeof q.coat === 'string' ? q.coat : q.coat(0.5, 0.2, 1))
  const paw = q.paw ?? 0
  for (const [i, x, s, w, back] of [
    [0, fore, 1, cw, 0],
    [1, fore, -1, cw, 0],
    [2, hind, 1, rw, 1],
    [3, hind, -1, rw, 1],
  ] as const) {
    const y = s * Math.max(w * 0.6, e * 1.15)
    c.on(i + 1, [x, hip, back !== 0 ? -1 : 0.8, step[i]!], () => {
      const skin: Coat = (a) => (a > 0.93 && q.hoof ? q.hoof : a > 0.55 ? (q.socks ?? top) : top)
      if (back !== 0) {
        c.loft(
          [
            [x + r * 0.1, y * 0.86, hip * 1.12, r * 0.8, r * 1.5],
            [x + r * 0.2, y * 0.96, hip * 0.8, r * 0.86, r * 1.35],
            [x + r * 0.1, y, hip * 0.58, e * 1.25, r * 0.85],
            [x - hip * 0.09, y, hip * 0.4, e, e * 1.2],
            [x - hip * 0.05, y, hip * 0.2, e * 0.84, e * 0.86],
            [x - hip * 0.01, y, hip * 0.07, e * 0.9, e * 1],
            [x + e * 0.3, y, 0, e * 1.12, e * 1.5],
          ],
          skin,
          7,
        )
      } else {
        c.loft(
          [
            [x, y * 0.86, hip * 1.12, r * 0.74, r * 1.15],
            [x, y * 0.96, hip * 0.8, r * 0.76, r * 0.95],
            [x, y, hip * 0.5, e * 1.1, e * 1.25],
            [x, y, hip * 0.4, e * 0.95, e * 1],
            [x, y, hip * 0.2, e * 0.82, e * 0.84],
            [x, y, hip * 0.07, e * 0.9, e * 1],
            [x + e * 0.25, y, 0, e * 1.12, e * 1.4],
          ],
          skin,
          7,
        )
      }
      if (paw !== 0) {
        c.ball(x + paw * 0.45, y, paw * 0.48, paw * 2.1, paw * 1.5, paw, q.hoof ?? q.socks ?? top, 0, 0)
      }
    })
  }
  const [nx, nz] = [fore + ch * 0.3, cz + ch * 0.38]
  const [hx, hz] = [nx + q.neck[0], nz + q.neck[1]]
  const neck: [number, number, number, number] = [nx, nz, 0, 0]
  c.mark = q.mark ?? was
  const [t0, t1] = q.throat
  const coat = q.coat
  const upper: Coat = typeof coat === 'string' ? coat : (_a, up, side) => coat(0.92, up, side)
  const way = Math.atan2(q.neck[1], q.neck[0])
  c.on(NECK, neck, () =>
    c.loft(
      [
        // Round where it turns, so that it stays in the shoulders however far it goes down.
        [nx - Math.cos(way) * t0 * 0.72, 0, nz - Math.sin(way) * t0 * 0.72, t0 * 0.5, t0 * 0.62],
        [nx, 0, nz, t0 * 0.84, t0],
        [nx + q.neck[0] * 0.55, 0, nz + q.neck[1] * 0.62, (t0 + t1) * 0.44, (t0 + t1) * 0.5],
        [hx, 0, hz, t1 * 0.9, t1],
      ],
      upper,
      9,
    ),
  )
  if (!q.all) {
    c.mark = was
  }
  const [sl, sw, sh] = q.skull
  const [ml, mw, mh] = q.snout
  const tip = q.tip ?? 0.35
  const [fc, fs] = [Math.cos(tip), Math.sin(tip)]
  /** A place on the head: along the nose, to the left, up. */
  const at = (l: number, y: number, h: number): V3 => [hx + fc * l + fs * h, y, hz - fs * l + fc * h]
  const ring = (l: number, h: number, w: number, t: number): [number, number, number, number, number] => {
    const p = at(l, 0, h)
    return [p[0], 0, p[2], w, t]
  }
  const face: [number, number, number, number] = [nx, nz, hx, hz]
  const skin = q.face ?? upper
  const muzzle = q.muzzle
  const end = sl * 0.9 + ml
  const nose = at(end + mh * 0.4, 0, -mh * 0.3)
  c.on(FACE, face, () => {
    c.loft(
      [
        ring(-sl * 0.95, 0, sw * 0.45, sh * 0.5),
        ring(-sl * 0.5, 0, sw * 0.88, sh * 0.9),
        ring(sl * 0.15, 0, sw, sh),
        ring(sl * 0.75, -sh * 0.12, sw * 0.8, sh * 0.8),
        ring(sl * 0.9 + ml * 0.3, -sh * 0.26, (sw * 0.7 + mw * 1.3) / 2, (sh * 0.7 + mh * 1.3) / 2),
        ring(end - ml * 0.12, -sh * 0.32, mw, mh),
        ring(end + mh * 0.2, -sh * 0.34, mw * 0.62, mh * 0.66),
      ],
      muzzle ? (a, up, s) => (a > 0.62 ? muzzle : typeof skin === 'string' ? skin : skin(a, up, s)) : skin,
      9,
    )
    if (q.nose !== '') {
      c.ball(
        ...at(end + mh * 0.22, 0, -sh * 0.3 + mh * 0.42),
        mh * 0.72,
        mw * 1.05,
        mh * 0.6,
        q.nose ?? '#1d1614',
        0,
        0,
      )
    }
    c.fine(() =>
      c.both((s) => {
        const g = (q.eye ?? 0.2) * sh
        c.ball(...at(sl * 0.5, s * sw * 0.84, sh * 0.22), g * 1.5, g * 0.9, g * 1.5, q.eyes ?? BLACK, 0, 1)
      }),
    )
  })
  c.mark = was
  c.bones = {
    fore,
    hind,
    hip,
    neck: [nx, nz],
    skull: [hx, hz],
    nose: [nose[0], nose[2]],
    belly: Math.min(cz - ch, wz - wh, rz - rh),
  }
  const face_ = (make: () => void) => c.on(FACE, face, make)
  return {
    at,
    face: face_,
    neck: (make: () => void) => c.on(NECK, neck, make),
    /** Where the tail grows, and how high the back is at a place. */
    tail: [hind - rh * 0.8, rz + rh * 0.45] satisfies [number, number],
    ears: (
      l: number,
      y: number,
      h: number,
      long: number,
      wide: number,
      out: number,
      color: string,
      inner?: string,
      back = 0.15,
    ) =>
      face_(() =>
        c.both((s) => {
          const [a, b] = [
            at(l, s * y, h),
            at(l - long * back, s * (y + Math.sin(out) * long), h + Math.cos(out) * long),
          ]
          const m: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
          c.loft(
            [
              [...a, wide * 0.35, wide * 0.6],
              [m[0], m[1], m[2], wide * 0.3, wide],
              [...b, wide * 0.05, wide * 0.12],
            ],
            color,
            6,
          )
          if (inner) {
            c.fine(() =>
              c.loft(
                [
                  [a[0] + wide * 0.2, a[1], a[2] + long * 0.08, wide * 0.16, wide * 0.4],
                  [m[0] + wide * 0.22, m[1], m[2], wide * 0.14, wide * 0.62],
                  [b[0], b[1], b[2] - long * 0.12, 0.001, 0.001],
                ],
                inner,
                5,
              ),
            )
          }
        }),
      ),
  }
}

/** A tail that bends more and more toward its end. */
export const tail = (c: Clay, at: [number, number], way: Array<[number, number, number]>, coat: Coat, sides = 7) => {
  const [x, z] = at
  const l = way.reduce((m, [d, h]) => Math.max(m, Math.hypot(d, h)), 0.01)
  const [was, flow] = [c.part, c.flow]
  c.part = TAIL
  c.flow = (px, py, pz) => [x, z, 0.35 + 0.65 * Math.min(1, Math.hypot(px - x, py, pz - z) / l), c.bones.hip]
  // Rings need slices to be painted on.
  const n = typeof coat === 'string' || c.far ? way.length : 15
  c.loft(
    Array.from({ length: n }, (_, i): Ring => {
      const t = (i / (n - 1)) * (way.length - 1)
      const [k, u] = [Math.min(way.length - 2, Math.floor(t)), t - Math.min(way.length - 2, Math.floor(t))]
      const [a, b] = [way[k]!, way[k + 1]!]
      const [d = 0, h = 0, r = 0] = [0, 1, 2].map((j) => a[j]! + (b[j]! - a[j]!) * u)
      return [x - d, 0, z + h, r, r]
    }),
    coat,
    sides,
  )
  c.part = was
  c.flow = flow
}

export interface Bird {
  /** How high the legs reach, half the body's length, width and height, and how far up it is tipped. */
  hip: number
  body: [number, number, number]
  up?: number
  coat: Coat
  leg: [number, string]
  /** From the breast to the skull, and its thickness. */
  neck: [number, number]
  throat: [number, number]
  collar?: Coat
  skull: number
  face?: Coat
  beak: [number, number, string]
  /** Half span, chord at the root and at the tip, colors from the root to the tip. */
  wing: [number, number, number, string, string, string?]
  /** Those who soar have long feathers at the ends of their wings, spread like fingers, and maybe another color underneath. */
  fingers?: number
  lining?: string
  tail: [number, number, string]
  eyes?: string
  /** Bends in the neck, for those with a long one. */
  bends?: Array<[number, number]>
}
export const bird = (c: Clay, b: Bird) => {
  const [l, w, h] = b.body
  const lean = b.up ?? 0.2
  const [lc, ls] = [Math.cos(lean), Math.sin(lean)]
  const z = b.hip + h * 0.55
  const on = (x: number, u: number): [number, number] => [x * lc - u * ls, z + x * ls + u * lc]
  const ring = (x: number, u: number, a: number, e: number): [number, number, number, number, number] => {
    const p = on(x, u)
    return [p[0], 0, p[1], a, e]
  }
  c.loft(
    [
      ring(-l * 1.02, h * 0.1, w * 0.3, h * 0.25),
      ring(-l * 0.72, 0, w * 0.68, h * 0.62),
      ring(-l * 0.2, 0, w, h),
      ring(l * 0.4, -h * 0.02, w * 0.94, h * 0.96),
      ring(l * 0.85, h * 0.08, w * 0.6, h * 0.62),
      ring(l * 1.05, h * 0.14, w * 0.24, h * 0.26),
    ],
    b.coat,
    10,
  )
  const [r, legs] = b.leg
  c.both((s) =>
    c.on(s > 0 ? 3 : 4, [0, b.hip, -0.8, s > 0 ? 0 : 0.5], () => {
      const y = s * w * 0.42
      c.rod([0, y, b.hip * 1.15], [0, y, b.hip * 0.5], r * 1.5, r, legs, 5).rod(
        [0, y, b.hip * 0.52],
        [0, y, 0.004],
        r,
        r * 0.9,
        legs,
        5,
      )
      c.fine(() => {
        for (const a of [-0.5, 0, 0.5]) {
          c.rod([-r, y, r * 0.8], [r * 6 * Math.cos(a), y + r * 5 * Math.sin(a), r * 0.6], r * 0.9, r * 0.5, legs, 4)
        }
      })
    }),
  )
  const [nx, nz] = on(l * 0.72, h * 0.3)
  const [hx, hz] = [nx + b.neck[0], nz + b.neck[1]]
  const [t0, t1] = b.throat
  const bend = b.bends ?? []
  const own = b.collar ?? b.coat
  c.on(NECK, [nx, nz, 0, 0], () =>
    c.loft(
      [
        [nx - t0 * 0.5, 0, nz - t0 * 0.6, t0 * 0.9, t0],
        ...bend.map(([x, u], i): [number, number, number, number, number] => {
          const k = t0 + (t1 - t0) * ((i + 1) / (bend.length + 1))
          return [nx + x, 0, nz + u, k, k]
        }),
        [hx, 0, hz, t1, t1],
      ],
      own,
      8,
    ),
  )
  const k = b.skull
  const [bl, br, beak] = b.beak
  c.on(FACE, [nx, nz, hx, hz], () => {
    c.ball(hx + k * 0.2, 0, hz + k * 0.15, k * 2.3, k * 1.8, k * 1.9, b.face ?? own)
    c.loft(
      [
        [hx + k * 1.05, 0, hz + k * 0.1, br * 0.8, br],
        [hx + k * 1.15 + bl * 0.5, 0, hz + k * 0.05, br * 0.55, br * 0.7],
        [hx + k * 1.15 + bl, 0, hz - k * 0.1, br * 0.12, br * 0.18],
      ],
      beak,
      6,
    )
    c.fine(() =>
      c.both((s) => c.ball(hx + k * 0.62, s * k * 0.74, hz + k * 0.38, k * 0.44, k * 0.3, k * 0.44, b.eyes ?? BLACK)),
    )
  })
  const [span, c0, c1, wa, wb, wt = wb] = b.wing
  const root = on(l * 0.36, h * 0.42)
  const fingers = b.fingers ?? 0
  if (fingers !== 0) {
    spread(c, root, w * 0.8, span, c0, lean * 0.7, fingers, h * 0.13, [wa, wb, wt, b.lining])
  } else {
    c.wings(root, w * 0.8, span, lean * 0.7, () =>
      c.both((s) => {
        const p = (o: number, front: number, chord: number, d: number): [V3, V3] => [
          [root[0] + front, s * (w * 0.8 + o * span), root[1] + d],
          [root[0] + front - chord, s * (w * 0.8 + o * span), root[1] + d * 0.4],
        ]
        const [i, m, o, e] = [
          p(0, 0, c0, h * 0.1),
          p(0.34, c0 * 0.12, c0 * 0.96, h * 0.1),
          p(0.68, -c0 * 0.02, (c0 + c1) * 0.46, h * 0.06),
          p(1, -c0 * 0.42, c1 * 0.4, 0),
        ]
        c.sheet([i[0], m[0], m[1], i[1]], wa).sheet([m[0], o[0], o[1], m[1]], wb).sheet([o[0], e[0], e[1], o[1]], wt)
        // A thick front edge, so that they are not made of paper.
        c.rod([i[0][0], i[0][1], i[0][2] - h * 0.04], m[0], h * 0.13, h * 0.09, wa, 5).rod(
          m[0],
          o[0],
          h * 0.09,
          h * 0.05,
          wb,
          5,
        )
      }),
    )
  }
  const [tl, tw, tc] = b.tail
  const [tx, tz] = on(-l * 0.85, h * 0.15)
  c.on(TAIL, [tx, tz, 1, -1], () =>
    c.loft(
      [
        [tx + tl * 0.1, 0, tz, tw * 0.5, h * 0.14],
        [tx - tl * 0.5 * lc, 0, tz - tl * 0.5 * ls, tw * 0.8, h * 0.09],
        [tx - tl * lc, 0, tz - tl * ls, tw, h * 0.05],
      ],
      tc,
      6,
    ),
  )
  c.bones = {
    fore: 0,
    hind: 0,
    hip: b.hip,
    neck: [nx, nz],
    skull: [hx, hz],
    nose: [hx + k * 1.15 + bl, hz - k * 0.1],
    belly: z - h,
    lean,
  }
  return {
    on,
    head: (make: () => void) => c.on(FACE, [nx, nz, hx, hz], make),
    neck: (make: () => void) => c.on(NECK, [nx, nz, 0, 0], make),
    hx,
    hz,
    z,
    nx,
    nz,
  }
}

/** The wings of those who hardly ever beat them: arm, a row of feathers behind it, and fingers. */
const spread = (
  c: Clay,
  root: [number, number],
  hinge: number,
  span: number,
  chord: number,
  lean: number,
  fingers: number,
  thick: number,
  [arm, hand, tip, lining]: [string, string, string, (string | undefined)?],
) => {
  const wrist = 0.6
  const lead = (o: number) => chord * (0.2 * Math.sin(Math.min(1, o / wrist) * 1.57) - 0.5 * Math.max(0, o - wrist))
  c.wings(root, hinge, span, lean, () =>
    c.both((s) => {
      const p = (o: number, x: number, d = 0): V3 => [root[0] + x, s * (hinge + o * span), root[1] + d]
      const rows = c.far ? 2 : 8
      for (let i = 0; i < rows; i++) {
        const [a, b] = [(i / rows) * wrist, ((i + 1) / rows) * wrist]
        const m = (a + b) / 2
        const back = (o: number) => lead(o) - chord * (1.02 - 0.12 * Math.sin((o / wrist) * 3.1))
        c.sheet(
          [
            p(a, lead(a) - chord * 0.42, -0.001),
            p(b, lead(b) - chord * 0.42, -0.001),
            p(b - span * 0.004, back(b) + chord * 0.05, -0.004),
            p(m, back(m), -0.005),
            p(a, back(a) + chord * 0.05, -0.004),
          ],
          i % 2 !== 0 ? hand : blend(hand, arm, 0.3),
        )
        c.sheet(
          [p(a, lead(a)), p(b, lead(b)), p(b, lead(b) - chord * 0.56), p(a, lead(a) - chord * 0.56)],
          i % 2 !== 0 ? arm : blend(arm, hand, 0.25),
        )
        if (lining) {
          c.sheet(
            [
              p(a, lead(a) - 0.002, -0.006),
              p(b, lead(b) - 0.002, -0.006),
              p(b, lead(b) - chord * (0.52 - 0.4 * b), -0.007),
              p(a, lead(a) - chord * (0.52 - 0.4 * a), -0.007),
            ],
            lining,
          )
        }
      }
      // The hand, and what is spread at the end of it.
      c.sheet(
        [
          p(wrist, lead(wrist)),
          p(0.76, lead(0.7)),
          p(0.72, lead(0.7) - chord * 0.5),
          p(wrist, lead(wrist) - chord * 0.95),
        ],
        hand,
      )
      const n = c.far ? 3 : fingers
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1)
        const a = -1.12 + 1.2 * t
        const long = span * (0.27 + 0.11 * Math.sin(0.5 + t * 2))
        const [o, x] = [wrist + 0.04 + 0.1 * t, lead(wrist) - chord * 0.6 * (1 - t) - chord * 0.05]
        const [dy, dx] = [(Math.cos(a) * long) / span, Math.sin(a) * long]
        const w = chord * (c.far ? 0.17 : 0.085)
        const at = (k: number, e: number): V3 =>
          p(o + dy * k + (-Math.sin(a) * e) / span, x + dx * k + Math.cos(a) * e, 0.05 * long * k * k - 0.002 * i)
        c.sheet(
          [at(0, w), at(0.55, w), at(0.72, w * 0.55), at(1, w * 0.1), at(0.96, -w * 0.3), at(0.6, -w * 0.7), at(0, -w)],
          i % 2 !== 0 ? tip : blend(tip, hand, 0.35),
        )
      }
      c.rod(p(0, 0, -thick * 0.3), p(0.32, lead(0.32) - thick * 0.4), thick, thick * 0.8, arm, 5)
        .rod(p(0.32, lead(0.32) - thick * 0.4), p(wrist, lead(wrist) - thick * 0.4), thick * 0.8, thick * 0.6, arm, 5)
        .rod(p(wrist, lead(wrist) - thick * 0.4), p(0.78, lead(0.74)), thick * 0.6, thick * 0.25, hand, 5)
    }),
  )
}

export interface Biped {
  hip: number
  /** Thickness of thigh and ankle, and how long the feet are. */
  legs: [number, number, number]
  stance: number
  /** Slices from the seat to the shoulders: height, half depth and half width. */
  body: Array<[number, number, number]>
  coat: Coat
  limbs: string
  feet: string
  arms?: { at: number; out: number; long: number; r: [number, number] }
  hands?: string
}
/** Somebody who walks upright. The arms swing against the legs. */
export const biped = (c: Clay, b: Biped) => {
  c.loft(
    b.body.map(([z, d, w], i) => [(i / b.body.length) * 0.02, 0, z, w, d]),
    b.coat,
    12,
  )
  const [r, e, foot] = b.legs
  c.both((s) => {
    const y = s * b.stance
    c.on(s > 0 ? 3 : 4, [0, b.hip, 0.7, s > 0 ? 0 : 0.5], () =>
      c
        .loft(
          [
            [0, y * 0.9, b.hip * 1.15, r, r * 1.1],
            [0, y, b.hip * 0.6, r * 0.92, r * 0.95],
            [0, y, b.hip * 0.2, e, e],
            [0.004, y, foot * 0.3, e, e * 1.1],
          ],
          b.limbs,
          8,
        )
        .ball(foot * 0.42, y, foot * 0.4, foot * 2.1, foot * 1.4, foot * 0.8, b.feet),
    )
    if (b.arms) {
      const {
        at,
        out,
        long,
        r: [a, w],
      } = b.arms
      c.on(LEGS, [0, at, 0, s > 0 ? 0.5 : 0], () =>
        c
          .loft(
            [
              [0, s * out * 0.85, at + a * 0.4, a, a],
              [0, s * (out + a * 0.4), at - long * 0.45, a * 0.95, a],
              [0.02, s * (out + a * 0.3), at - long * 0.9, w, w],
            ],
            b.limbs,
            7,
          )
          .ball(0.028, s * (out + a * 0.2), at - long, w * 2.2, w * 1.8, w * 2.4, b.hands ?? b.feet, 0, 0),
      )
    }
  })
  c.bones = {
    fore: 0,
    hind: 0,
    hip: b.hip,
    neck: [0.03, b.body[b.body.length - 1]![0]],
    skull: [0.05, b.body[b.body.length - 1]![0] + 0.05],
    nose: [0.12, b.body[b.body.length - 1]![0] + 0.05],
    belly: b.body[0]![0] - b.body[0]![1] * 0.4,
  }
}

/** Many legs along both sides: how far apart, how far out, how high the knee. */
export const legs = (
  c: Clay,
  n: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  hip: number,
  knee: number,
  r: number,
  color: string,
  fan = 0.3,
) => {
  for (let i = 0; i < n; i++) {
    c.both((s) => {
      const x = n > 1 ? x0 + ((x1 - x0) * i) / (n - 1) : x0
      const out = (i / Math.max(1, n - 1) - 0.5) * 2 * fan
      c.on(LEGS, [x, hip, 0.2, (i * 0.5 + (s > 0 ? 0 : 0.5)) % 1], () => {
        const [k, f]: [V3, V3] = [
          [x + out * (y1 - y0) * 0.5, s * (y0 + (y1 - y0) * 0.5), hip + knee],
          [x + out * (y1 - y0), s * y1, 0],
        ]
        c.rod([x, s * y0, hip], k, r, r * 0.85, color, 5).rod(k, f, r * 0.85, r * 0.3, color, 5)
      })
    })
  }
}
/** A body that waves from side to side, more toward the tail, or with `dive` up and down. */
export const wave = (c: Clay, amount: number, long: number, from: number, make: () => void, dive = false) => {
  const [flow, part] = [c.flow, c.part]
  c.part = BODY
  c.flow = (x) => [
    0,
    0,
    (dive ? -1 : 1) * Math.max(0.0004, amount * Math.min(1, Math.max(0, from - x) / long)),
    (x / long) * 5,
  ]
  make()
  c.flow = flow
  c.part = part
}
export { blend }
