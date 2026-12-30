import { or } from '../../../core/must'
import { Matrix4 } from 'three'
import type { V3 } from './clay.ts'
import { type Frame, FRAMES, joints, type Sort } from './frame.ts'
import { EYE, headward } from './head.ts'
import { gait, type Pose, pose, strideOf, type Way } from './moves.ts'
import { binder, blend, BONE, BONES, type Hang, PLAIN, Rig, S, type Stance } from './rig.ts'

/* How a crowd moves: every move they know, worked out once, one line of a picture for each moment of it. */

const MOVES = [
  'walk',
  'brisk',
  'old',
  'run',
  'stand',
  'wait',
  'talk',
  'sit',
  'fan',
  'phone',
  'cheer',
  'wave',
  'ball',
  'dig',
  'brolly',
  'shelter',
  'push',
  'cycle',
  'row',
  'think',
  'swim',
  'float',
  'glide',
  'twirl',
  'fell',
] as const
export type Move = (typeof MOVES)[number]
/** Where the lines of a move are, how many, how long it takes, or how far it goes in meters. */
export interface Lines {
  at: number
  n: number
  long: number
  far: number
}
/** `shut`: what shutting them does to the lids, three lines each, two for every sort. */
export interface Moves {
  shut: Float32Array
  data: Float32Array
  width: number
  height: number
  at: Record<Sort, Record<Move, Lines>>
}
const SORTS: Array<Sort> = ['he', 'she', 'kid']
const FRAMES_OF: Record<Move, number> = {
  walk: 32,
  brisk: 32,
  old: 32,
  run: 28,
  stand: 40,
  wait: 40,
  talk: 72,
  sit: 36,
  fan: 40,
  phone: 24,
  cheer: 24,
  wave: 24,
  ball: 32,
  dig: 28,
  brolly: 32,
  shelter: 24,
  push: 32,
  cycle: 24,
  row: 28,
  think: 24,
  swim: 26,
  float: 32,
  glide: 32,
  twirl: 12,
  fell: 24,
}
const LONG: Partial<Record<Move, number>> = {
  stand: 11,
  wait: 12,
  talk: 9,
  sit: 11,
  fan: 5,
  phone: 8,
  cheer: 1.0134,
  wave: 2.2176,
  ball: 2.6,
  dig: 1.848,
  shelter: 9,
  row: 2.856,
  think: 9,
  swim: 1.496,
  float: 8,
  glide: 1.7,
  twirl: 3,
  fell: 3,
}
const POSE: Partial<Record<Move, Pose>> = {
  stand: 'stand',
  wait: 'stand',
  talk: 'talk',
  sit: 'sit',
  phone: 'phone',
  cheer: 'cheer',
  wave: 'wave',
  dig: 'sweep',
  shelter: 'brolly',
  row: 'row',
  think: 'think',
  cycle: 'cycle',
  swim: 'swim',
  float: 'sit',
  twirl: 'arms',
}
/** Those that come round by themselves. */
const ROUND = new Set<Move>(['cheer', 'dig', 'row', 'cycle', 'swim', 'glide'])
const wayOf = (sort: Sort, m: Move): Way => ({
  old: m === 'old' ? 0.85 : 0,
  kid: +(sort === 'kid'),
  she: +(sort === 'she'),
  lively: m === 'brisk' ? 0.95 : 0.5,
  id: m === 'wait' ? 0.83 : 0.37,
})
const speed = (m: Move) => (m === 'run' ? 3 : m === 'brisk' ? 1.65 : m === 'old' ? 0.85 : 1.25)

/** Fails when a record that was filled one key at a time has a key missing. */
function whole<K extends string, V>(keys: ReadonlyArray<K>, part: Partial<Record<K, V>>): asserts part is Record<K, V> {
  for (const k of keys) {
    if (part[k] === undefined) {
      throw new Error(`Nothing was baked for ${k}`)
    }
  }
}
export const bake = (): Moves => {
  const width = BONES * 3
  const rows = SORTS.length * MOVES.reduce((s, m) => s + FRAMES_OF[m], 0)
  const data = new Float32Array(width * rows * 4)
  const at: Partial<Moves['at']> = {}
  const out = new Float32Array(BONES * 16)
  const shut = new Float32Array(SORTS.length * 2 * 12)
  let row = 0
  for (const sort of SORTS) {
    const rig = new Rig(FRAMES[sort])
    const mine: Partial<Record<Move, Lines>> = {}
    const asleep = rig.rest()
    asleep[S.lid] = 1
    rig.pose(asleep, PLAIN, out)
    const [H, L] = [new Matrix4(), new Matrix4()]
    for (const i of [0, 1]) {
      H.fromArray(out, BONE.HEAD * 16)
        .invert()
        .multiply(L.fromArray(out, (BONE.LIDS + i) * 16))
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          shut[(SORTS.indexOf(sort) * 2 + i) * 12 + r * 4 + c] = H.elements[c * 4 + r]!
        }
      }
    }
    for (const m of MOVES) {
      const n = FRAMES_OF[m]
      const way = wayOf(sort, m)
      const walks = m === 'walk' || m === 'brisk' || m === 'old' || m === 'run' || m === 'brolly' || m === 'push'
      const v = speed(m) * Math.sqrt(rig.f.hip / 0.86)
      const long = LONG[m] ?? 1
      mine[m] = { at: row, n, long, far: walks ? strideOf(rig, v, way) : 0 }
      const still = (t: number): Stance => {
        const s = rig.rest()
        const told = { t, way, build: PLAIN, since: 9, says: m === 'talk', rolled: 0 }
        if (m === 'cycle') {
          pose(rig, s, 'cycle', { ...told, rolled: (t / 1.5) * Math.PI * 2 })
        } else if (m === 'ball') {
          pose(rig, s, 'stand', told)
          const q = Math.sin((t / long) * Math.PI * 2)
          s[S.pz]! -= 0.035 + 0.02 * q
          for (const i of [0, 1]) {
            rig.arm(s, i, 1.0 + 0.75 * Math.max(0, q), 0.28, 0.2, 1.1 - 0.8 * Math.max(0, q))
          }
          s[S.smile] = 0.9
          s[S.open] = 0.3
        } else if (m === 'fan') {
          pose(rig, s, 'sit', told)
          const q = Math.max(0, Math.sin((t / long) * Math.PI * 2)) ** 3
          if (q > 0.01) {
            const u = rig.rest()
            pose(rig, u, 'sit', told)
            for (const i of [0, 1]) {
              rig.arm(u, i, 2.7, 0.4, 0.1, 0.35 + 0.2 * Math.sin(t * 15 + i))
            }
            u[S.open] = 0.7
            u[S.smile] = 1
            blend(s, u, q, s)
          }
        } else if (m === 'float') {
          // In a ring: the seat hangs through it, the legs over the edge.
          pose(rig, s, 'sit', told)
          s[S.root] = -0.62
          const q = Math.sin((t / long) * Math.PI * 2)
          for (const i of [0, 1]) {
            rig.arm(s, i, 0.35 + 0.16 * q * (i !== 0 ? -1 : 1), 1.05, 0, 0.35)
          }
          for (const i of [0, 1]) {
            rig.plant(s, i, 0.75 + 0.02 * q * (i !== 0 ? -1 : 1), 0.12, 0.23 + 0.03 * q * (i !== 0 ? 1 : -1), 0.2)
          }
          s[S.head + 1]! += 0.3
          s[S.lid] = 0.55
          s[S.smile] = 0.7
        } else if (m === 'glide') {
          // On skates: one foot carries, the other pushes out and back, comes off the ice and is brought in again.
          pose(rig, s, 'stand', { ...told, t: 1 })
          const f = (t / long) * Math.PI * 2
          s[S.pz] = -0.05 + 0.018 * Math.cos(f * 2)
          s[S.py] = -0.055 * Math.sin(f)
          s[S.px] = 0.02
          s[S.pelvis] = -0.1 * Math.sin(f)
          s[S.pelvis + 1] = 0.16
          s[S.pelvis + 2] = 0
          s[S.chest] = 0.22 * Math.sin(f)
          s[S.spine + 1] = 0.1
          s[S.chest + 1] = 0.1
          s[S.head] = -0.1 * Math.sin(f)
          s[S.head + 1] = -0.26
          s[S.smile] = 0.6
          for (const i of [0, 1]) {
            const [q, c] = [Math.sin(f + i * Math.PI), Math.cos(f + i * Math.PI)]
            const push = Math.max(0, q)
            rig.plant(
              s,
              i,
              0.05 - 0.4 * push + 0.03 * c,
              0.07 + 0.15 * push,
              push * Math.max(0, -c) * 0.22,
              0.45 * push,
              0.12 + 0.5 * push,
            )
            rig.arm(s, i, 0.1 + 0.62 * q, 0.34, 0.1, 0.5 + 0.2 * Math.abs(q))
          }
        } else if (m === 'twirl') {
          pose(rig, s, 'arms', { ...told, t: 1 })
          s[S.py] = 0
          s[S.pelvis] = s[S.pelvis + 2] = 0
          rig.plant(s, 0, 0, 0.045, 0, 0.25, 0.1)
          rig.plant(s, 1, 0.09, -0.02, 0.05, 0.4, 0.1)
          s[S.head + 1] = -0.12
          s[S.smile] = 0.8
        } else if (m === 'fell') {
          pose(rig, s, 'sit', told)
          s[S.pz] = 0.115 - rig.f.hip
          s[S.pelvis + 1] = -0.3
          rig.plant(s, 0, 0.7, 0.24, 0.02, 0, 0.45)
          rig.plant(s, 1, 0.55, 0.17, 0, 0, 0.3)
          for (const i of [0, 1]) {
            rig.arm(s, i, -0.6, 0.42, 0, 0.12)
          }
          s[S.head] = 0.28 * Math.sin((t / long) * Math.PI * 4)
          s[S.head + 1] = 0.05
          s[S.brow] = 0.6
          s[S.open] = 0.25
          s[S.smile] = 0.2
        } else {
          pose(rig, s, POSE[m]!, told)
        }
        return s
      }
      for (let i = 0; i < n; i++, row++) {
        const u = i / n
        let s: Stance
        if (walks) {
          s = rig.rest()
          gait(rig, s, u, v, way)
          if (m === 'brolly' || m === 'push') {
            const q = rig.rest()
            q.set(s)
            pose(rig, q, m, { t: 1, way, build: PLAIN, since: 9, says: false, rolled: 0 })
            for (const i of m === 'push' ? [0, 1] : [1]) {
              for (let k = 0; k < 4; k++) {
                s[S.arm + i * 4 + k] = q[S.arm + i * 4 + k]!
              }
              for (const k of [S.elbow, S.twist, S.bend, S.curl, S.thumb]) {
                s[k + i] = q[k + i]!
              }
            }
          }
        } else {
          s = still(u * long)
          // The end runs into the beginning.
          if (!ROUND.has(m) && u > 0.75) {
            const q = (u - 0.75) / 0.25
            s = blend(s, still((u - 1) * long), q * q * (3 - 2 * q), rig.rest())
          }
        }
        rig.pose(s, PLAIN, out)
        const o = row * width * 4
        for (let b = 0; b < BONES; b++) {
          for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 4; c++) {
              data[o + (b * 3 + r) * 4 + c] = out[b * 16 + c * 4 + r]!
            }
          }
        }
      }
    }
    whole(MOVES, mine)
    at[sort] = mine
  }
  whole(SORTS, at)
  return { shut, data, width, height: rows, at }
}

// ---------------------------------------------------------------- from far off

/** Corners, which way they face, what of a palette they are, and the bones they hang on. */
export interface Lite {
  p: Array<number>
  n: Array<number>
  slot: Array<number>
  ids: Array<number>
  ws: Array<number>
  i: Array<number>
  limb: Array<number>
}
/** 11 is whatever is outermost on top, 12 the same below. */
const [SKIN, HAIR, SHOE, TOP, LOW] = [1, 2, 6, 11, 12]
/** `fine`: 0 from so far that a few corners will do, 1 across the street, 2 with a face. `limbs` tells which part is which: 1 and 2 are the legs, 3 and 4 the arms. */
export const lite = (sort: Sort, skirt: boolean, fine = 1, bob = false): Lite => {
  const mote = fine === 0
  const f: Frame = FRAMES[sort]
  const k = f.chest / 1.19
  const o: Lite = { p: [], n: [], slot: [], ids: [], ws: [], i: [], limb: [] }
  let limb = 0
  const [id, w] = [new Uint8Array(4), new Float32Array(4)]
  const hang = new Map<Hang, ReturnType<typeof binder>>()
  const corner = (p: V3, n: V3, slot: number, how: Hang) => {
    let b = hang.get(how)
    if (!b) {
      hang.set(how, (b = binder(f, how)))
    }
    b(p[0], p[1], p[2], id, w, 0)
    o.p.push(...p)
    const l = or(Math.hypot(...n), 1)
    o.n.push(n[0] / l, n[1] / l, n[2] / l)
    o.slot.push(slot)
    o.ids.push(...id)
    o.ws.push(...w)
    o.limb.push(limb)
  }
  /** Rings one after the other, each round `at`, across `u` and `v`. */
  const tube = (all: Array<{ at: V3; a: number; b: number; slot: number }>, u: V3, v: V3, many: number, how: Hang) => {
    const n = mote ? 4 : fine > 1 ? Math.round(many * 1.5) : many
    const rings =
      mote && all.length > 3
        ? all.filter(
            (r, i) => i === 0 || i === all.length - 1 || r.slot !== all[i - 1]!.slot || r.slot !== all[i + 1]!.slot,
          )
        : all
    const from = o.p.length / 3
    for (const r of rings) {
      for (let i = 0; i < n; i++) {
        const [c, s] = [Math.cos((i / n) * 6.2832), Math.sin((i / n) * 6.2832)]
        corner(
          [
            r.at[0] + u[0] * c * r.a + v[0] * s * r.b,
            r.at[1] + u[1] * c * r.a + v[1] * s * r.b,
            r.at[2] + u[2] * c * r.a + v[2] * s * r.b,
          ],
          [u[0] * c * r.b + v[0] * s * r.a, u[1] * c * r.b + v[1] * s * r.a, u[2] * c * r.b + v[2] * s * r.a],
          r.slot,
          how,
        )
      }
    }
    for (let j = 0; j < rings.length - 1; j++) {
      for (let i = 0; i < n; i++) {
        const [a, b] = [from + j * n + i, from + j * n + ((i + 1) % n)]
        o.i.push(a, b, a + n, b, b + n, a + n)
      }
    }
  }
  const [X, Y]: [V3, V3] = [
    [1, 0, 0],
    [0, 1, 0],
  ]
  const ring = (z: number, [a, b]: readonly [number, number], slot: number, x = 0) => ({
    at: [x, 0, z] satisfies V3,
    a,
    b,
    slot,
  })
  // Down to the seat, and up again to the neck.
  const g = 1.13
  const body = [
    ring(f.hip - 0.06 * k, [f.seat[0] * 0.8, f.seat[1] * 0.9], skirt ? LOW : TOP),
    ring(f.hip + 0.03, [f.seat[0] * g, f.seat[1] * g], skirt ? LOW : TOP),
    ring(f.waist, [f.belly[0] * 1.2, f.belly[1] * 1.2], TOP),
    ring(f.chest, [f.rib[0] * g, f.rib[1] * g], TOP),
    ring(f.shoulder, [f.rib[0] * 0.72, f.shoulderY * 1.02], TOP, -0.01),
    ring(f.neck + 0.012, [0.05 * k, 0.052 * k], TOP, -0.01),
    ring(f.chin + 0.03, [0.045 * k, 0.045 * k], SKIN),
  ]
  tube(body, X, Y, 8, 'body')
  if (skirt) {
    tube(
      [
        ring(f.knee - 0.03, [f.seat[0] * 1.75, f.seat[1] * 1.55], LOW),
        ring(f.hip - 0.12 * k, [f.seat[0] * 1.35, f.seat[1] * 1.24], LOW),
        ring(f.waist, [f.belly[0] * 1.12, f.belly[1] * 1.12], LOW),
      ],
      X,
      Y,
      9,
      'skirt',
    )
  }
  for (const s of [1, -1]) {
    const j = joints(f, s)
    const [q, h] = [f.arm, f.hand]
    const at = (p: V3, d: V3, l: number): V3 => [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l]
    const back: V3 = s > 0 ? j.back : [-j.back[0], -j.back[1], -j.back[2]]
    const turn: V3 = s > 0 ? X : [-1, 0, 0]
    limb = s > 0 ? 3 : 4
    tube(
      [
        { at: at(j.wrist, j.along, 0.16 * h), a: 0.02 * h, b: 0.012 * h, slot: SKIN },
        { at: at(j.wrist, j.along, 0.07 * h), a: 0.042 * h, b: 0.02 * h, slot: SKIN },
        { at: at(j.wrist, j.along, 0.005), a: 0.03 * q, b: 0.03 * q, slot: SKIN },
        { at: at(j.wrist, j.along, -0.004), a: 0.041 * q, b: 0.041 * q, slot: TOP },
        { at: j.elbow, a: 0.05 * q, b: 0.05 * q, slot: TOP },
        { at: at(j.shoulder, j.along, 0.04), a: 0.064 * q, b: 0.064 * q, slot: TOP },
        { at: at(j.shoulder, j.along, -0.045), a: 0.034 * q, b: 0.03 * q, slot: TOP },
      ],
      turn,
      back,
      6,
      'body',
    )
    limb = s > 0 ? 1 : 2
    const l = f.leg
    const low = skirt ? SKIN : LOW
    const [a1, b1] = skirt ? [0.052 * l, 0.052 * l] : [0.068 * l, 0.068 * l]
    tube(
      [
        { at: at(j.ankle, [0, 0, 1], -0.03), a: a1 * 0.85, b: b1 * 0.85, slot: low },
        { at: at(j.ankle, j.down, -0.12), a: a1 * 0.95, b: b1 * 0.95, slot: low },
        { at: j.knee, a: 0.063 * l, b: 0.063 * l, slot: low },
        { at: at(j.hip, j.down, 0.1), a: 0.094 * l, b: 0.094 * l, slot: low },
        { at: at(j.hip, j.down, -0.03), a: 0.08 * l, b: 0.08 * l, slot: low },
      ],
      X,
      Y,
      6,
      'legs',
    )
    const m = f.foot
    const [x, y] = [j.ankle[0], j.ankle[1]]
    tube(
      [
        { at: [x + 0.045 * m, y, 0.0], a: 0.125 * m, b: 0.048 * m, slot: SHOE },
        { at: [x + 0.045 * m, y, 0.035], a: 0.125 * m, b: 0.048 * m, slot: SHOE },
        { at: [x + 0.012 * m, y, 0.085 * m], a: 0.058 * m, b: 0.04 * m, slot: SHOE },
      ],
      X,
      Y,
      6,
      'shoe',
    )
  }
  limb = 0
  const h = headward(f)
  const round = (c: V3, r: V3, slot: number, n: number) => {
    const [N, M] = mote ? [5, 2] : fine > 1 ? [n * 2, n] : [n, 4]
    const from = o.p.length / 3
    for (let j = 0; j <= M; j++) {
      for (let i = 0; i < N; i++) {
        const [e, a] = [-Math.PI / 2 + (j / M) * Math.PI, (i / N) * 6.2832]
        const q: V3 = [Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)]
        corner(
          h.to([c[0] + q[0] * r[0], c[1] + q[1] * r[1], c[2] + q[2] * r[2]]),
          [q[0] / r[0], q[1] / r[1], q[2] / r[2]],
          slot,
          'skull',
        )
      }
    }
    for (let j = 0; j < M; j++) {
      for (let i = 0; i < N; i++) {
        const [a, b] = [from + j * N + i, from + j * N + ((i + 1) % N)]
        o.i.push(a, b, a + N, b, b + N, a + N)
      }
    }
  }
  round([0.012, 0, 0.13], [0.112, 0.108, 0.142], SKIN, 8)
  round([-0.032, 0, 0.192], [0.135, 0.131, 0.128], HAIR, 8)
  if (bob) {
    round([-0.055, 0, 0.12], [0.105, 0.13, 0.15], HAIR, 7)
  }
  if (fine > 1) {
    // This head is a plain egg: what is in a face lies on it, or it would be in it.
    const skin = (y: number, z: number) => 0.012 + 0.112 * Math.sqrt(1 - (y / 0.108) ** 2 - ((z - 0.13) / 0.142) ** 2)
    round([0.128, 0, 0.108], [0.022, 0.016, 0.02], SKIN, 3)
    for (const s of [1, -1]) {
      round([skin(EYE[1], EYE[2]) - 0.016, s * EYE[1], EYE[2]], [0.022, 0.023, 0.023], 7, 4)
      round([skin(EYE[1], EYE[2]) - 0.0085, s * EYE[1] * 0.97, EYE[2]], [0.018, 0.0135, 0.016], 3, 4)
      round([skin(EYE[1], EYE[2] + 0.034) - 0.002, s * EYE[1], EYE[2] + 0.034], [0.01, 0.02, 0.005], HAIR, 3)
      round([0.0, s * 0.112, 0.118], [0.018, 0.012, 0.03], SKIN, 3)
    }
    round([0.104, 0, 0.062], [0.01, 0.026, 0.006], 9, 3)
  }
  return o
}
