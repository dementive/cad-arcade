import { keysOf, or } from '../../../core/must'
import { BufferAttribute, BufferGeometry, Color } from 'three'
import type { Look } from './look'
import { hash } from '../sim/geom'
import { lite } from './bake'
import { join, pieces, order } from './closet'
import { person } from './dress'
import { SLOTS } from './figure'
import { FRAMES, type Sort } from './frame'
import { type Pose, pose } from './moves'
import { BONES, PLAIN, Rig, S, type Stance } from './rig'

/* People who are part of something else: in a boat, on a coach box, under a parachute. One plain shape each, in the paint of the city's models. */

type V3 = [number, number, number]
const M = 0.2
const SKIN = ['#f1c9a5', '#e2ab82', '#c98d63', '#a56b45', '#7c4c30']
const HAIR = ['#2a1d16', '#4b2f1e', '#7a4a26', '#b57a3a', '#dcb06a', '#a23c1e', '#1c1512']
const LEGS = ['#2b3a48', '#3d5273', '#4a4238', '#5a6f8c', '#38383e']
const rigs = new Map<Sort, Rig>()
const rigOf = (s: Sort) => {
  let r = rigs.get(s)
  if (!r) {
    rigs.set(s, (r = new Rig(FRAMES[s])))
  }
  return r
}
const shapes = new Map<string, ReturnType<typeof lite>>()
interface Inks {
  skin: string
  hair: string
  top: string
  legs: string
  shoes: string
}
/** Somebody in that stance, a meter being 0.2. `codes`: legs and arms say which they are, for `gait` in kit.ts. */
const stood = (sort: Sort, fine: number, bob: boolean, s: Stance, c: Inks, codes = false) => {
  const key = `${sort}${fine}${String(bob)}`
  let m = shapes.get(key)
  if (!m) {
    shapes.set(key, (m = lite(sort, false, fine, bob)))
  }
  const bones = new Float32Array(BONES * 16)
  rigOf(sort).pose(s, PLAIN, bones)
  const N = m.p.length / 3
  const [p, n, paint] = [new Float32Array(N * 3), new Float32Array(N * 3), new Float32Array(N * 4)]
  const ink = [
    c.top,
    c.skin,
    c.hair,
    '#1d1512',
    c.top,
    c.legs,
    c.shoes,
    '#f0ece4',
    c.top,
    '#8a3a34',
    c.top,
    c.top,
    c.legs,
  ].map((q) => new Color(q))
  for (let i = 0; i < N; i++) {
    const [x, y, z, a, b, d] = [
      m.p[i * 3]!,
      m.p[i * 3 + 1]!,
      m.p[i * 3 + 2]!,
      m.n[i * 3]!,
      m.n[i * 3 + 1]!,
      m.n[i * 3 + 2]!,
    ]
    for (let q = 0; q < 4; q++) {
      const w = m.ws[i * 4 + q]!
      if (w === 0) {
        continue
      }
      const e = m.ids[i * 4 + q]! * 16
      for (let r = 0; r < 3; r++) {
        p[i * 3 + r]! +=
          w * M * (bones[e + r]! * x + bones[e + 4 + r]! * y + bones[e + 8 + r]! * z + bones[e + 12 + r]!)
        n[i * 3 + r]! += w * (bones[e + r]! * a + bones[e + 4 + r]! * b + bones[e + 8 + r]! * d)
      }
    }
    const k = ink[m.slot[i]!]!
    paint.set([k.r, k.g, k.b, codes && (m.limb[i] ?? 0) !== 0 ? -m.limb[i]! : 0], i * 4)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(p, 3))
  g.setAttribute('normal', new BufferAttribute(n, 3))
  g.setAttribute('paint', new BufferAttribute(paint, 4))
  g.setIndex(m.i)
  const o = g.toNonIndexed()
  o.normalizeNormals()
  return o
}
/** On a seat at `z`, which begins a little behind `x`, legs ahead. `size`: a grown-up is 1. */
export const sitting = (
  x: number,
  y: number,
  z: number,
  shirt: string,
  o: {
    skin?: string | undefined
    hair?: string | undefined
    size?: number | undefined
    rows?: boolean | undefined
    fine?: number | undefined
    holds?: [V3 | null, V3 | null] | undefined
  } = {},
) => {
  const id = Math.round((x * 7 + y * 31 + z * 13) * 100) + shirt.length * 7 + or(parseInt(shirt.slice(1), 16), 0)
  const sort: Sort = hash(id, 3) < 0.5 ? 'he' : 'she'
  const rig = rigOf(sort)
  const s = rig.rest()
  const at = {
    t: hash(id, 5) * 40,
    way: { old: 0, kid: 0, she: +(sort === 'she'), lively: 0.5, id: hash(id, 7) },
    build: PLAIN,
    since: 9,
    says: false,
    rolled: 0,
  }
  pose(rig, s, 'row', at)
  if (!o.rows) {
    const q = rig.rest()
    pose(rig, q, 'sit', at)
    for (let i = S.arm; i < S.arm + 8; i++) {
      s[i] = q[i]!
    }
    for (const k of [S.elbow, S.twist, S.bend, S.curl, S.thumb]) {
      s[k] = q[k]!
      s[k + 1] = q[k + 1]!
    }
    s[S.pelvis + 1] = -0.08
    s[S.spine + 1] = 0.08
    s[S.chest + 1] = 0.05
  }
  // What each hand is on, left and right, where the model has it.
  const u = M * (o.size ?? 1)
  o.holds?.forEach((q, i) => {
    if (q) {
      rig.reach(s, i, [(q[0] - x) / u, (q[1] - y) / u, (q[2] - z) / u + 0.22], [-0.5, i !== 0 ? -1 : 1, -0.8])
    }
  })
  const g = stood(sort, o.fine ?? 2, sort === 'she', s, {
    skin: o.skin ?? SKIN[Math.floor(hash(id, 11) * SKIN.length)]!,
    hair: o.hair ?? HAIR[Math.floor(hash(id, 13) * HAIR.length)]!,
    top: shirt,
    legs: LEGS[Math.floor(hash(id, 17) * LEGS.length)]!,
    shoes: '#2a221c',
  })
  const k = o.size ?? 1
  return g.scale(k, k, k).translate(x, y, z - 0.044 * k)
}
/** On their feet, for `gait`: about 0.36 tall. `shirt` white takes the color of whoever it is. */
export const standing = (shirt = '#ffffff', fine = 2) => {
  const rig = rigOf('he')
  const s = rig.rest()
  for (const i of [0, 1]) {
    rig.arm(s, i, 0, 0.12, 0, 0.25)
  }
  return stood(
    'he',
    fine,
    false,
    s,
    { skin: '#d9a581', hair: '#3d2c22', top: shirt, legs: '#343a4a', shoes: '#2a221c' },
    true,
  )
}

/** How rough each piece is. A mustache is small, a cap is not. */
const finish = (face: number, not?: RegExp) => (k: string) =>
  not?.test(k) ? -1 : /\|beard/.test(k) ? face - 1 : /\|(head|eyes|brows|hair)/.test(k) ? face : 2
/** Has all that somebody is made of cut elsewhere, so that `carved` need not. */
export const blocked = (look: Look, face = 2, not?: RegExp) =>
  new Promise<void>((done) => {
    order(person(look).shape, finish(face, not), 2, done)
  })
const carvings = new Map<string, BufferGeometry>()
/**
 * Somebody cut from the clay like the people in the street, for whom one sees from near by all the time: a face, a hat, cloth with folds. A meter is `size`, the feet are at 0.
 * `how` goes on from a pose. `not`: pieces nobody gets to see. `face`: how rough it is, 1 for whoever is in the middle of the picture. Has an index, as `merge` makes it.
 */
export const carved = (
  look: Look,
  size: number,
  what: Pose,
  {
    how,
    not,
    face = 2,
  }: { how?: (rig: Rig, s: Stance) => void; not?: RegExp | undefined; face?: number | undefined } = {},
) => {
  const key = JSON.stringify([look, size, what, how?.toString(), not?.source, face])
  let g = carvings.get(key)
  if (g) {
    return g
  }
  const { shape, palette, way } = person(look)
  const m = join(pieces(shape, finish(face, not)))
  const rig = rigOf(shape.sort)
  const s = rig.rest()
  pose(rig, s, what, { t: 1.3, way, build: PLAIN, since: 9, says: false, rolled: 0 })
  how?.(rig, s)
  const bones = new Float32Array(BONES * 16)
  rig.pose(s, PLAIN, bones)
  const N = m.p.length / 3
  const [p, n, paint] = [new Float32Array(N * 3), new Float32Array(N * 3), new Float32Array(N * 4)]
  const ink = keysOf(SLOTS).map((k) => new Color(k === 'white' ? '#ffffff' : palette[k]))
  for (let i = 0; i < N; i++) {
    for (let q = 0; q < 4; q++) {
      const w = m.ws[i * 4 + q]! / 255
      if (w === 0) {
        continue
      }
      const e = m.ids[i * 4 + q]! * 16
      for (let r = 0; r < 3; r++) {
        p[i * 3 + r]! +=
          w *
          size *
          (bones[e + r]! * m.p[i * 3]! +
            bones[e + 4 + r]! * m.p[i * 3 + 1]! +
            bones[e + 8 + r]! * m.p[i * 3 + 2]! +
            bones[e + 12 + r]!)
        n[i * 3 + r]! +=
          (w / 127) *
          (bones[e + r]! * m.n[i * 4]! + bones[e + 4 + r]! * m.n[i * 4 + 1]! + bones[e + 8 + r]! * m.n[i * 4 + 2]!)
      }
    }
    const k = ink[m.tone[i * 4 + 3]!]!
    // All white would be somebody else's color.
    paint.set(
      [k.r, k.g, k.b].map((v, r) => Math.min(0.96, (v * m.tone[i * 4 + r]!) / 159)),
      i * 4,
    )
  }
  g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(p, 3))
  g.setAttribute('normal', new BufferAttribute(n, 3))
  g.setAttribute('paint', new BufferAttribute(paint, 4))
  g.setIndex(new BufferAttribute(m.i, 1))
  g.normalizeNormals()
  carvings.set(key, g)
  return g
}
