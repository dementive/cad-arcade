import { must } from '../../../core/must'
import { arm, armward, foot, front, hand, leg, trunk } from './body.ts'
import { bone, Clay, egg, type Field, half, mix, type Shell, skin, step, type V3 } from './clay.ts'
import { type Frame, FRAMES, joints, type Sort } from './frame.ts'
import { brow, CUTS, type Hair, type Whiskers, whiskers } from './hair.ts'
import { flyer, type Glasses, type Hat, hat, hatline, shawl, specs } from './hats.ts'
import { bust, EYE, FACES, headward, lidTop, MOUTH } from './head.ts'
import { binder, type Hang } from './rig.ts'
import { wire } from './wire.ts'
import {
  apron,
  band,
  buckle,
  buttons,
  type Cloth,
  coat,
  collar,
  crewEdge,
  hood,
  lapels,
  legCloth,
  legs,
  openFront,
  opening,
  pack,
  pocket,
  scarf,
  type Shoe,
  shoe,
  type ShoeKind,
  skirt,
  strip,
  tie,
  top,
  topCloth,
} from './wear.ts'

/*
 * Puts somebody together. What they have on is a list of pieces, each with a name of its own (`key`): the same shirt on somebody else is not made again. A piece knows no
 * colors, only which of a person's colors goes where (`SLOTS`) and how much lighter or darker (`tone`).
 */

export const STUFF = {
  skin: 0,
  cotton: 1,
  knit: 2,
  denim: 3,
  leather: 4,
  hair: 5,
  metal: 6,
  eye: 7,
  glow: 8,
  rubber: 9,
  silk: 10,
  gloss: 11,
  wool: 12,
} as const
type Stuff = keyof typeof STUFF
export const SLOTS = {
  white: 0,
  skin: 1,
  hair: 2,
  eyes: 3,
  top: 4,
  legs: 5,
  shoes: 6,
  over: 7,
  hat: 8,
  extra: 9,
  bag: 10,
} as const
export type Slot = keyof typeof SLOTS
export type Palette = Record<Exclude<Slot, 'white'>, string>
type Tint = (p: V3, n: V3, c: [number, number, number]) => number | undefined
export interface Part {
  slot: Slot
  stuff: Stuff
  tone?: number | [number, number, number] | undefined
  tint?: Tint | undefined
  cloth?: Cloth | undefined
  hair?: (Hair & { cell?: number | undefined }) | undefined
  shell?: Shell | undefined
  inHead?: boolean | undefined
  hang?: Hang | undefined
  /** What lies over it: nothing is made where it cannot be seen. */
  under?: Array<Clay | undefined | null> | undefined
  hide?: ((x: number, y: number, z: number) => boolean) | undefined
  fine?: { from: V3; to: V3; cell: number } | undefined
  /** Not worth it from further away. */
  small?: boolean | undefined
}
export interface Piece {
  key: string
  parts: (rough: number) => Array<Part>
}

export type Upper = 'shirt' | 'tee' | 'sweater' | 'turtle' | 'tank' | 'hoodie' | 'blouse'
export type Lower = 'trousers' | 'jeans' | 'shorts' | 'skirt' | 'dress' | 'gown' | 'slim'
type Over =
  'jacket' | 'suit' | 'coat' | 'overall' | 'apron' | 'vest' | 'cardigan' | 'puffer' | 'rain' | 'hivis' | 'gilet'
/** All that makes the shape of somebody. */
export interface Shape {
  sort: Sort
  face: number
  old?: boolean | undefined
  cut: number
  beard?: Whiskers | undefined
  upper: Upper
  lower: Lower
  feet: ShoeKind
  over?: Over | undefined
  hat?: Hat | undefined
  glasses?: Glasses | undefined
  tie?: boolean | undefined
  scarf?: boolean | undefined
  bag?: 'pack' | 'side' | undefined
  rings?: boolean | undefined
  /** Gloves of the kind boxers have. */ boxes?: boolean | undefined
}

export const rgb = (s: string): [number, number, number] => {
  const n = parseInt(s.slice(1), 16)
  const f = (v: number) => {
    v /= 255
    return v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  return [f(n >> 16), f((n >> 8) & 255), f(n & 255)]
}

/** Turned round an axis through `at` that points where they look: rings of [angle from the front, color]. */
const globe = (at: V3, r: number, rings: Array<[number, number]>, n = 24): { shell: Shell; ring: Uint8Array } => {
  const [p, q, i, k]: [Array<number>, Array<number>, Array<number>, Array<number>] = [[], [], [], []]
  rings.forEach(([a, bulge], j) => {
    for (let s = 0; s < n; s++) {
      const t = (s / n) * Math.PI * 2
      const [x, y, z] = [Math.cos(a), Math.sin(a) * Math.cos(t), Math.sin(a) * Math.sin(t)]
      p.push(at[0] + x * r * bulge, at[1] + y * r * bulge, at[2] + z * r * bulge)
      q.push(x, y, z)
      k.push(j)
    }
  })
  for (let j = 0; j < rings.length - 1; j++) {
    for (let s = 0; s < n; s++) {
      const [a, b] = [j * n + s, j * n + ((s + 1) % n)]
      i.push(a, a + n, b, b, a + n, b + n)
    }
  }
  return { shell: { p: new Float32Array(p), n: new Float32Array(q), i: new Uint32Array(i) }, ring: new Uint8Array(k) }
}
const near = (p: V3, c: V3, r: number) =>
  Math.exp(-((p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2) / (r * r))
const FLESH: [number, number, number] = [0.95, 0.9, 0.87]
/** Blood under the skin: cheeks, nose, ears; lips; and the inside of the mouth. In the head's measure. */
const blush =
  (o: Shape, rough = 0): Tint =>
  (p, _, c) => {
    const she = o.sort === 'she'
    const face = FACES[o.sort][o.face % FACES[o.sort].length]!
    const q: V3 = [p[0], Math.abs(p[1]), p[2]]
    const red =
      0.6 * near(q, [0.09, 0.06, 0.084], 0.034) +
      0.42 * near(q, [0.142, 0, 0.09], 0.024) +
      0.5 * near(q, [-0.012, 0.128, 0.12], 0.034)
    c[0] *= 0.95
    c[1] *= 0.91 * (1 - red * 0.4)
    c[2] *= 0.88 * (1 - red * 0.4)
    const pit = near(q, [0.1, 0.0475, 0.137], 0.03)
    c[0] *= 1 - 0.12 * pit
    c[1] *= 1 - 0.2 * pit
    c[2] *= 1 - 0.18 * pit
    const wide = she ? 0.0315 : 0.034
    const mz = MOUTH[2] + 0.0085 * Math.min(1, (q[1] / wide) ** 2)
    const w = Math.max(0, 1 - ((q[1] / (wide + 0.004)) ** 2 + ((p[2] - mz) / 0.0158) ** 2))
    const lip = step(0.0, 0.3, w) * (p[0] > 0.085 ? 1 : 0)
    const m = lip * (she ? 0.85 : 0.4)
    c[0] = mix(c[0], c[0] * 0.94, m)
    c[1] = mix(c[1], c[1] * 0.42, m)
    c[2] = mix(c[2], c[2] * 0.48, m)
    // Too small for the roughest: a shade of the lips has to do.
    if (rough > 1) {
      return undefined
    }
    if ((q[1] / wide) ** 2 + ((p[2] - mz) / 0.0072) ** 2 < 1 && p[0] < 0.1132 - 8.6 * p[1] * p[1]) {
      c[0] = 0.09
      c[1] = 0.011
      c[2] = 0.013
      return 0
    }
    const n = face.nose * (she ? 0.78 : 0.94)
    const pit2 = Math.min(1, 1.5 * near(q, [0.104 + 0.034 * n, 0.0098, 0.0775 + 0.012 * face.up], 0.0062))
    for (let i = 0; i < 3; i++) {
      c[i]! *= 1 - 0.75 * pit2
    }
    if (o.beard && o.beard !== 'stache') {
      const s = step(0.075, 0.045, p[2]) * step(-0.01, 0.03, p[0]) * step(-0.05, 0.0, p[2]) * 0.4 * (1 - lip)
      c[0] *= 1 - s
      c[1] *= 1 - 0.92 * s
      c[2] *= 1 - 0.85 * s
    }
    return undefined
  }

const lazy = <T>(f: () => T) => {
  let v: { v: T } | null = null
  return () => (v ??= { v: f() }).v
}
const least =
  (a: Field, b: Field): Field =>
  (x, y, z) =>
    Math.min(a(x, y, z), b(x, y, z))
/** Colors that go lighter and darker by eye and not by number. */
const by = (k: number) => k ** 2.2

export const compose = (o: Shape): Array<Piece> => {
  const f = FRAMES[o.sort]
  const l: Array<Piece> = []
  const piece = (key: string, parts: Piece['parts']) => l.push({ key: `${o.sort}|${key}`, parts })
  const she = o.sort === 'she'
  const k = f.chest / 1.19
  const T = lazy(() => trunk(f).field)
  const face = FACES[o.sort][o.face % FACES[o.sort].length]!
  const looks = { ...face, age: o.old ? 0.85 : face.age, cheek: o.old ? face.cheek * 0.92 : face.cheek }
  const head = lazy(() => bust(f, looks))
  const inHead = true
  const covered = o.hat === 'shawl'
  const hairs = [0, 1, 2].map((rough) =>
    lazy(() => {
      if (covered) {
        return null
      }
      const h = CUTS[o.cut]?.(7, rough) ?? null
      if (h && o.hat) {
        h.clay.cut(hatline(o.hat), 0.006)
      }
      return h
    }),
  )
  const hair = (rough: number) => hairs[rough]!()

  // ---------------------------------------------------------------- the head
  piece(
    `head ${o.face % FACES[o.sort].length} ${o.old ? 1 : 0} ${o.beard && o.beard !== 'stache' ? 1 : 0} ${o.cut} ${o.hat ?? ''}`,
    (rough) => [
      {
        slot: 'skin',
        stuff: 'skin',
        hang: 'head',
        inHead,
        under: [hair(rough)?.clay, covered ? shawl(f).clay : o.hat === 'flyer' ? flyer().clay : null],
        cloth: { clay: head(), from: [-0.19, -0.17, -0.16], to: [0.18, 0.17, 0.34], cell: 0.0115 },
        fine: { from: [0.05, -0.092, -0.004], to: [0.175, 0.092, 0.19], cell: 0.0041 },
        tint: blush(o, rough),
      },
    ],
  )
  piece(`eyes ${o.face % FACES[o.sort].length} ${o.old ? 1 : 0}`, (rough) =>
    [1, -1].flatMap((s) => eye(f, s, she, rough)),
  )
  piece(`brows ${o.face % FACES[o.sort].length} ${o.old ? 1 : 0}`, () => {
    const d = head().field
    return [1, -1].map((s): Part => ({
      slot: 'hair',
      stuff: 'hair',
      hang: 'brow',
      tone: by(0.76),
      inHead,
      hair: { ...brow(s, she ? 1 : 0, face.brow * (o.old ? 1.2 : 1), (y, z) => front(d, y, z, 0.18)), cell: 0.005 },
    }))
  })
  // Bent up towards the corners as the lips are, or a smile shows two fangs.
  piece('teeth', () => [
    {
      slot: 'white',
      stuff: 'rubber',
      hang: 'skull',
      small: true,
      tone: [0.8, 0.74, 0.66],
      inHead,
      cloth: {
        clay: new Clay().add((x, y, z) => {
          const r = Math.hypot(x - 0.03, y)
          return Math.max(
            Math.abs(r - 0.069) - 0.0042,
            Math.abs(z - MOUTH[2] - 0.0092 - 7.6 * y * y) - 0.0088,
            0.07 - x,
            Math.abs(y) - 0.031,
          )
        }),
        from: [0.06, -0.045, 0.04],
        to: [0.112, 0.045, 0.082],
        cell: 0.0034,
      },
    },
  ])
  if (!covered && CUTS[o.cut]) {
    piece(`hair ${o.cut} ${o.hat ?? ''}`, (rough) => [
      { slot: 'hair', stuff: 'hair', hang: 'hair', inHead, hair: must(hair(rough)) },
    ])
  }
  const jaw = face.jaw * (she ? 0.9 : 1)
  if (o.beard && o.beard !== 'stubble') {
    piece(`beard ${o.beard} ${jaw}`, () => [
      {
        slot: 'hair',
        stuff: 'hair',
        hang: 'head',
        inHead,
        tone: by(0.94),
        hair: { ...must(whiskers(must(o.beard, 'beard'), jaw)), cell: 0.0075 },
      },
    ])
  }
  if (covered) {
    piece('shawl', () => [{ slot: 'hat', stuff: 'silk', hang: 'head', inHead, cloth: shawl(f) }])
  } else if (o.hat) {
    piece(`hat ${o.hat}`, () => hat(must(o.hat, 'hat')).map((q): Part => ({ ...q, hang: 'skull', inHead })))
  }
  if (o.glasses) {
    piece(`glasses ${o.glasses}`, () =>
      specs(f, must(o.glasses, 'glasses')).map((q): Part => ({ ...q, hang: 'skull', inHead })),
    )
  }
  if (o.rings) {
    piece('rings', () =>
      [1, -1].map((s): Part => ({
        slot: 'white',
        tone: [0.86, 0.6, 0.22],
        stuff: 'metal',
        small: true,
        hang: 'skull',
        inHead,
        shell: wire(
          Array.from({ length: 12 }, (_, i): V3 => {
            const a = (i / 12) * Math.PI * 2
            return [-0.006 + 0.009 * Math.sin(a), s * 0.122, 0.074 + 0.009 * Math.cos(a)]
          }),
          0.0016,
          true,
        ),
      })),
    )
  }

  // ---------------------------------------------------------------- on top
  const over = o.over
  const robe = o.lower === 'dress' || o.lower === 'gown'
  const skirts = robe || o.lower === 'skirt'
  const tucked =
    over === 'overall' || robe || o.lower === 'skirt' || over === 'suit' || (over === 'vest' && o.upper === 'shirt')
  const short = o.upper === 'tee' || (robe && o.upper === 'blouse')
  const sleeve = o.upper === 'tank' ? 0 : short ? 0.33 : 0.985
  const jacket =
    over === 'jacket' ||
    over === 'suit' ||
    over === 'coat' ||
    over === 'cardigan' ||
    over === 'puffer' ||
    over === 'rain'
  const bare = over === 'vest' || over === 'hivis' || over === 'gilet'
  const hem = f.hip - (o.upper === 'sweater' || o.upper === 'hoodie' ? 0.0 : 0.035) * k
  const O: Parameters<typeof top>[1] = {
    shirt: { thick: 0.0075, loose: 0.0085, sleeve, cuff: 0.97, hem, neck: 'none' as const },
    blouse: {
      thick: 0.0065,
      loose: 0.012,
      sleeve,
      cuff: short ? undefined : 0.95,
      hem: hem + 0.01,
      neck: 'v' as const,
      folds: 1.2,
    },
    tee: { thick: 0.0075, loose: 0.009, sleeve, hem: hem + 0.01, neck: 'crew' as const },
    sweater: { thick: 0.0125, loose: 0.013, sleeve, cuff: 0.95, hem: hem + 0.01, neck: 'crew' as const, folds: 1.25 },
    hoodie: { thick: 0.013, loose: 0.015, sleeve, cuff: 0.95, hem: hem + 0.01, neck: 'crew' as const, folds: 1.4 },
    turtle: { thick: 0.008, loose: 0.004, sleeve, cuff: 0.97, hem: hem + 0.02, neck: 'high' as const },
    tank: { thick: 0.0055, loose: 0.003, sleeve: 0, hem: hem + 0.02, neck: 'wide' as const },
  }[o.upper]
  if (tucked) {
    O.hem = f.waist - 0.04 * k
    O.loose = (O.loose ?? 0) * 0.4
  }
  if (jacket) {
    O.folds = 0
    O.loose = (O.loose ?? 0) * 0.4
    O.thick = Math.min(O.thick, 0.008)
  }
  const wool: Stuff = o.upper === 'sweater' || o.upper === 'turtle' ? 'knit' : o.upper === 'blouse' ? 'silk' : 'cotton'
  const shirt = lazy(() => top(f, O).field)
  const cloth: Slot = robe ? 'legs' : 'top'
  // What goes over it, as one solid shape, and how far it stands open.
  const button =
    over === 'cardigan'
      ? f.waist - 0.02 * k
      : over === 'coat'
        ? f.waist + 0.03 * k
        : over === 'puffer' || over === 'rain'
          ? f.chest + 0.05 * k
          : over === 'gilet'
            ? f.waist - 0.06 * k
            : over === 'vest'
              ? f.chest - 0.02 * k
              : over === 'hivis'
                ? f.hip
                : f.waist + 0.015 * k
  const J = lazy((): Parameters<typeof top>[1] => {
    const cuts: Record<string, Parameters<typeof top>[1]> = {
      jacket: {
        thick: 0.0165,
        loose: 0.007,
        sleeve: 0.965,
        hem: f.hip - 0.055 * k,
        neck: 'none' as const,
        folds: 0.9,
      },
      suit: { thick: 0.0155, loose: 0.005, sleeve: 0.95, hem: f.hip - 0.07 * k, neck: 'none' as const, folds: 0.6 },
      coat: { thick: 0.0205, loose: 0.01, sleeve: 0.97, hem: f.knee + 0.05 * k, neck: 'none' as const, folds: 0.9 },
      cardigan: {
        thick: 0.0175,
        loose: 0.012,
        sleeve: 0.95,
        cuff: 0.93,
        hem: f.hip - 0.04 * k,
        neck: 'none' as const,
        folds: 1.2,
      },
      puffer: {
        thick: 0.028,
        loose: 0.012,
        sleeve: 0.95,
        cuff: 0.92,
        hem: f.hip + 0.0 * k,
        neck: 'none' as const,
        folds: 0,
      },
      rain: { thick: 0.019, loose: 0.014, sleeve: 0.96, hem: f.hip - 0.18 * k, neck: 'none' as const, folds: 0.8 },
      vest: { thick: 0.0135, loose: 0.001, sleeve: 0, hem: f.hip + 0.035 * k, neck: 'none' as const, folds: 0.3 },
      gilet: { thick: 0.025, loose: 0.01, sleeve: 0, hem: f.hip + 0.0 * k, neck: 'none' as const, folds: 0 },
      hivis: { thick: 0.0165, loose: 0.013, sleeve: 0, hem: f.hip - 0.01 * k, neck: 'none' as const, folds: 0.6 },
    }
    return cuts[over ?? '']!
  })
  const solid = lazy(() =>
    coat(
      f,
      J(),
      over === 'puffer' || over === 'gilet' ? 'quilt' : over === 'coat' || over === 'rain' ? 'long' : 'short',
    ),
  )
  const gap = lazy(() =>
    opening(
      f,
      button,
      J().hem,
      (over === 'puffer' || over === 'rain' ? 0.03 : over === 'hivis' ? 0.028 : 0.05) * k,
      over === 'coat' ? 0.03 : over === 'rain' ? 0.02 : over === 'gilet' ? 0.05 : 0.03,
    ),
  )
  /** Under a jacket only what shows in the gap is needed. */
  const lost =
    jacket || bare
      ? (x: number, y: number, z: number) => {
          if (x > 0.015 && Math.abs(y) < gap()(z) + 0.022 && z > J().hem - 0.02) {
            return false
          }
          if (z > f.neck - 0.012 * k && Math.hypot(x, y) < 0.075) {
            return false
          }
          const [a, b, e] = arms()[y > 0 ? 0 : 1]!(x, y, z)
          const r = Math.hypot(b, e)
          if (a > 0.06 && r < 0.09) {
            return bare ? a < 0.02 : a < (f.upper + f.fore) * (J().sleeve - 0.05)
          }
          if (bare) {
            return solid().field(x, y, z) < -0.004
          }
          return z > J().hem + 0.03
        }
      : undefined
  const arms = lazy(() => [armward(f, 1), armward(f, -1)])
  const wrap = over ?? ''

  piece(`hands ${sleeve > 0.5 ? 1 : 0} ${o.boxes ? 1 : 0}`, () =>
    [1, -1].map((s): Part => {
      const j = joints(f, s)
      const c = [j.wrist[0], j.wrist[1] + j.along[1] * 0.06, j.wrist[2] + j.along[2] * 0.06]
      if (o.boxes) {
        const at = (a: number, x: number, b: number): V3 => [
          j.wrist[0] + x,
          j.wrist[1] + j.along[1] * a + j.back[1] * b,
          j.wrist[2] + j.along[2] * a + j.back[2] * b,
        ]
        return {
          slot: 'white',
          tone: [0.5, 0.045, 0.035],
          stuff: 'leather',
          cloth: {
            clay: new Clay()
              .add(bone(at(-0.03, 0, 0), at(0.02, 0, 0), 0.04, 0.044))
              .add(egg(at(0.085, 0, 0.0), [0.062, 0.062, 0.066]), 0.03)
              .add(egg(at(0.06, 0.052, -0.02), [0.026, 0.026, 0.034]), 0.012),
            from: [c[0]! - 0.11, c[1]! - 0.15, c[2]! - 0.15],
            to: [c[0]! + 0.12, c[1]! + 0.15, c[2]! + 0.15],
            cell: 0.0095,
          },
        }
      }
      return {
        slot: 'skin',
        stuff: 'skin',
        tone: FLESH,
        hide:
          sleeve > 0.5
            ? (x, y, z) => arms()[s > 0 ? 0 : 1]!(x, y, z)[0] < (f.upper + f.fore) * 0.985 - 0.012
            : undefined,
        cloth: {
          clay: hand(f, s),
          from: [c[0]! - 0.075, c[1]! - 0.13, c[2]! - 0.13],
          to: [c[0]! + 0.09, c[1]! + 0.12, c[2]! + 0.12],
          cell: 0.0064,
        },
      }
    }),
  )
  if (sleeve < 0.5 && !jacket) {
    piece(`arms ${o.upper} ${wrap}`, () =>
      [1, -1].map((s): Part => {
        const j = joints(f, s)
        return {
          slot: 'skin',
          stuff: 'skin',
          tone: FLESH,
          under: [top(f, O), bare ? solid() : null],
          cloth: {
            clay: arm(f, s).keep(
              half([j.wrist[0], j.wrist[1] + j.along[1] * 0.012, j.wrist[2] + j.along[2] * 0.012], j.along),
              0,
            ),
            from: [-0.09, s > 0 ? j.shoulder[1] - 0.05 : j.wrist[1] - 0.06, j.wrist[2] - 0.06],
            to: [0.09, s > 0 ? j.wrist[1] + 0.06 : j.shoulder[1] + 0.05, j.shoulder[2] + 0.07],
            cell: 0.0125,
          },
        }
      }),
    )
  }
  piece(`top ${o.upper} ${sleeve} ${tucked ? 1 : 0} ${jacket || bare ? wrap : ''} ${cloth}`, () => {
    const p: Array<Part> = [
      { slot: cloth, stuff: wool, cloth: { ...topCloth(f, O), ...(jacket ? { cell: 0.0135 } : {}) }, hide: lost },
    ]
    const B = shirt()
    if (o.upper === 'shirt') {
      p.push({
        slot: cloth,
        tone: by(1.03),
        stuff: 'cotton',
        cloth: collar(f, B, 1, jacket ? 0.4 : 0),
        hide:
          jacket || bare
            ? (x, y, z) =>
                Math.hypot(x + 0.006, y) > 0.06 * k &&
                (x < 0.016 || Math.abs(y) > gap()(Math.min(z, f.neck - 0.005)) + 0.002)
            : undefined,
      })
      p.push({
        slot: cloth,
        tone: by(0.97),
        stuff: 'cotton',
        small: true,
        cloth: strip(f, B, 0, O.hem + 0.004, f.neck + 0.016 * k, 0.0125, 0.0022),
        hide: lost,
      })
      if (!jacket && !bare) {
        p.push({
          slot: 'white',
          tone: [0.8, 0.75, 0.64],
          stuff: 'gloss',
          small: true,
          cloth: buttons(
            B,
            0.0035,
            [0, 1, 2, 3, 4].map((i): [number, number] => [0, f.neck - 0.03 * k - i * 0.082 * k]),
          ),
        })
      }
      if (!over) {
        p.push({
          slot: cloth,
          tone: by(0.95),
          stuff: 'cotton',
          small: true,
          cloth: pocket(f, B, 0, 0.066 * k, f.chest + 0.032 * k, 0.03 * k, 0.034 * k),
        })
      }
    } else if (o.upper === 'tee' || o.upper === 'sweater') {
      p.push({ slot: cloth, tone: by(0.86), stuff: wool, cloth: crewEdge(f) })
    }
    if (o.upper === 'hoodie' && !jacket) {
      p.push(
        { slot: cloth, tone: by(0.98), stuff: 'cotton', cloth: hood(f, B) },
        {
          slot: cloth,
          tone: by(0.93),
          stuff: 'cotton',
          small: true,
          cloth: pocket(f, B, 0, 0, f.waist - 0.075 * k, 0.085 * k, 0.05 * k),
        },
      )
      for (const s of [1, -1]) {
        p.push({
          slot: 'white',
          tone: [0.8, 0.77, 0.7],
          stuff: 'cotton',
          small: true,
          shell: wire(
            [0, 1, 2, 3, 4].map((i): V3 => {
              const [y, z] = [s * (0.026 + i * 0.001) * k, f.neck - 0.012 * k - i * 0.026 * k]
              return [front(B, y, z, 0.3) + 0.004, y, z]
            }),
            0.0028,
          ),
        })
      }
    }
    if ((o.upper === 'sweater' || o.upper === 'hoodie') && !tucked && !jacket) {
      p.push({
        slot: cloth,
        tone: by(0.88),
        stuff: 'knit',
        cloth: band(f, B, 0, O.hem + 0.02, 0.019, 0.003),
        hide: lost,
      })
    }
    return p
  })
  if (o.tie) {
    piece(`tie ${wrap} ${tucked ? 1 : 0}`, () => [
      {
        slot: 'extra',
        stuff: 'silk',
        cloth: tie(f, shirt(), jacket || bare ? button - 0.02 * k : O.hem + 0.03),
        hide: jacket || bare ? (_, y, z) => Math.abs(y) > gap()(Math.min(z, f.neck - 0.005)) + 0.003 : lost,
      },
    ])
  }
  if (o.scarf) {
    piece('scarf', () => [{ slot: 'extra', stuff: 'knit', cloth: scarf(f, jacket ? solid().field : shirt()) }])
  }

  // ---------------------------------------------------------------- legs
  const long = o.lower === 'trousers' || o.lower === 'jeans' || o.lower === 'slim' || over === 'overall'
  const c = {
    thick: o.lower === 'slim' ? 0.004 : 0.009,
    flare: o.lower === 'slim' ? -0.001 : o.lower === 'trousers' ? 0.016 : 0.015,
    hem: o.lower === 'shorts' ? f.knee + 0.045 * k : o.lower === 'slim' ? f.ankle + 0.02 : 0.035 * k,
    top: f.waist - 0.03 * k,
    folds: o.lower === 'shorts' ? 0.6 : 1,
    roll: o.lower === 'jeans' && over !== 'overall' ? 0.03 * k : 0,
  }
  if (o.lower === 'shorts') {
    c.flare = -0.002
  }
  const denim: Stuff = o.lower === 'jeans' || over === 'overall' ? 'denim' : 'cotton'
  const cover = [jacket ? wrap : tucked ? 'in' : o.upper, o.feet === 'boot' ? 'boot' : ''].join(' ')
  const P = lazy(() => legs(f, { ...c, folds: 0 }).field)
  if (long || o.lower === 'shorts') {
    piece(`legs ${over === 'overall' ? 'overall' : o.lower} ${cover}`, () => {
      const p: Array<Part> = [
        {
          slot: 'legs',
          stuff: denim,
          hang: 'legs',
          cloth: legCloth(f, c),
          hide:
            jacket || !tucked
              ? (x, y, z) =>
                  z > (jacket ? Math.max(J().hem, f.hip - 0.1 * k) + 0.05 : O.hem + 0.03) && Math.hypot(x, y) < 0.2
              : undefined,
        },
      ]
      if (tucked && over !== 'overall' && over !== 'suit') {
        p.push(
          {
            slot: 'white',
            tone: [0.07, 0.035, 0.018],
            stuff: 'leather',
            hang: 'legs',
            cloth: band(f, T(), 0.0105, f.waist - 0.042 * k, 0.0155, 0.0045),
          },
          {
            slot: 'white',
            tone: [0.6, 0.46, 0.17],
            stuff: 'metal',
            small: true,
            hang: 'legs',
            cloth: buckle(T(), 0.016, f.waist - 0.042 * k, k),
          },
        )
      }
      for (const s of [1, -1]) {
        if (!jacket) {
          p.push({
            slot: 'legs',
            tone: by(0.94),
            stuff: denim,
            hang: 'legs',
            small: true,
            cloth: pocket(f, P(), 0, s * 0.062 * k, f.hip - 0.01, 0.036 * k, 0.04 * k, -1),
          })
        }
      }
      return p
    })
    if (over === 'overall') {
      piece(`bib ${o.upper}`, () => {
        const B = least(shirt(), P())
        const p: Array<Part> = [
          {
            slot: 'over',
            stuff: 'denim',
            cloth: {
              clay: new Clay().add((x, y, z) => {
                const e = B(x, y, z) - 0.012
                const [a, b] = [
                  Math.abs(y) - mix(0.092, 0.07, step(f.waist, f.chest + 0.08 * k, z)) * k,
                  Math.abs(z - (f.waist + 0.055 * k)) - 0.115 * k,
                ]
                return Math.max(Math.max(e, -e - 0.012), Math.max(a, b), 0.01 - x) * 0.9
              }),
              from: [0, -0.13, f.waist - 0.09],
              to: [0.2, 0.13, f.waist + 0.2],
              cell: 0.0115,
            },
          },
          {
            slot: 'over',
            tone: by(0.9),
            stuff: 'denim',
            small: true,
            cloth: pocket(f, B, 0.0095, 0, f.waist + 0.1 * k, 0.042 * k, 0.034 * k),
          },
          {
            slot: 'over',
            tone: by(0.92),
            stuff: 'denim',
            hang: 'legs',
            cloth: band(f, B, 0.0065, f.waist - 0.045 * k, 0.017, 0.006),
          },
        ]
        for (const s of [1, -1]) {
          const c = new Clay().add((x, y, z) => {
            const e = B(x, y, z) - 0.0065
            const u = Math.abs(y - s * mix(0.03, 0.066, step(-0.1, 0.06, x)) * k) - 0.0165 * k
            return Math.max(Math.max(e, -e - 0.01), u, f.waist + (x > 0 ? 0.145 : -0.05) * k - z) * 0.9
          })
          const x = front((a, b, e) => B(a, b, e) - 0.0125, s * 0.062 * k, f.waist + 0.152 * k)
          p.push(
            {
              slot: 'over',
              stuff: 'denim',
              cloth: {
                clay: c,
                from: [-0.17, s > 0 ? 0 : -0.11, f.waist - 0.07],
                to: [0.17, s > 0 ? 0.11 : 0, f.neck + 0.07],
                cell: 0.0085,
              },
            },
            {
              slot: 'white',
              tone: [0.6, 0.46, 0.17],
              stuff: 'metal',
              small: true,
              cloth: {
                clay: new Clay().add(egg([x, s * 0.062 * k, f.waist + 0.152 * k], [0.005, 0.0105, 0.0105])),
                from: [x - 0.02, s * 0.062 * k - 0.02, f.waist + 0.152 * k - 0.02],
                to: [x + 0.02, s * 0.062 * k + 0.02, f.waist + 0.152 * k + 0.02],
                cell: 0.0045,
              },
            },
          )
        }
        return p
      })
    }
  }
  const hemOf = () => (o.lower === 'gown' ? f.ankle + 0.06 : f.knee + (robe ? -0.035 : 0.0) * k)
  if (skirts) {
    piece(`skirt ${o.lower} ${robe ? o.upper : ''}`, (rough) => {
      const low = hemOf()
      const g = skirt(f, {
        top: f.waist,
        hem: low,
        thick: 0.008,
        wide: (o.lower === 'gown' ? 0.085 : 0.05) * k,
        flutes: 9,
        deep: 0.016 * k,
        wall: [0.036, 0.068, 0.085][rough]!,
      })
      return [
        {
          slot: 'legs',
          stuff: 'cotton',
          hang: 'skirt',
          cloth: { clay: g, from: [-0.28, -0.3, low - 0.03], to: [0.28, 0.3, f.waist + 0.03], cell: 0.0165 },
        },
        {
          slot: robe ? 'legs' : 'white',
          tone: robe ? by(0.72) : [0.07, 0.035, 0.018],
          stuff: robe ? 'cotton' : 'leather',
          small: true,
          cloth: band(f, shirt(), 0.001, f.waist - 0.006 * k, 0.015, 0.006),
        },
      ]
    })
  }
  if (!long && o.lower !== 'gown') {
    piece(`shins ${o.lower === 'shorts' ? 1 : robe ? 2 : 0} ${o.feet}`, () =>
      [1, -1].map((s): Part => ({
        slot: 'skin',
        stuff: 'skin',
        tone: FLESH,
        hang: 'legs',
        hide: skirts ? (_, __, z) => z > hemOf() + 0.045 : undefined,
        under: [shoe(f, s, o.feet).upper.clay, o.lower === 'shorts' ? legs(f, c) : null],
        cloth: {
          clay: leg(f, s),
          from: [-0.1, s > 0 ? f.hipY - 0.05 : -f.hipY - 0.1, 0.05],
          to: [0.09, s > 0 ? f.hipY + 0.1 : -f.hipY + 0.05, f.knee + 0.16 * k],
          cell: 0.0135,
        },
      })),
    )
  }

  // ---------------------------------------------------------------- over it
  if (jacket || bare) {
    piece(`over ${wrap} ${o.upper === 'hoodie' ? 1 : 0}`, () => {
      const w = gap()
      const c = coat(
        f,
        J(),
        over === 'puffer' || over === 'gilet' ? 'quilt' : over === 'coat' || over === 'rain' ? 'long' : 'short',
      )
      const base = solid().field
      openFront(c, w)
      c.cut(bone([-0.01, 0, f.neck - 0.01], [0.0, 0, f.neck + 0.1], 0.054 * (she ? 0.86 : 1) * k ** 0.5, 0.07), 0.006)
      const stuff: Stuff =
        over === 'suit' || over === 'hivis'
          ? 'cotton'
          : over === 'puffer' || over === 'rain' || over === 'gilet'
            ? 'silk'
            : over === 'cardigan'
              ? 'knit'
              : 'wool'
      const hang: Hang = over === 'coat' || over === 'rain' ? 'coat' : 'body'
      const bright: Tint = (p, _, c) => {
        const z = p[2]
        const s =
          Math.abs(z - f.waist + 0.02 * k) < 0.018 ||
          Math.abs(z - f.waist - 0.09 * k) < 0.018 ||
          (z > f.waist + 0.09 * k && Math.abs(Math.abs(p[1]) - 0.075 * k) < 0.016)
        if (s) {
          c[0] = 0.72
          c[1] = 0.74
          c[2] = 0.76
          return 0
        }
        return undefined
      }
      const p: Array<Part> = [
        {
          slot: 'over',
          stuff,
          hang,
          cloth: { ...topCloth(f, J()), clay: c, cell: over === 'hivis' ? 0.0095 : 0.0155 },
          tint: over === 'hivis' ? bright : undefined,
        },
      ]
      if (over === 'jacket' || over === 'suit' || over === 'coat') {
        p.push({
          slot: 'over',
          tone: by(0.94),
          stuff,
          cloth: lapels(f, base, 0, button, w, (over === 'coat' ? 0.056 : over === 'suit' ? 0.038 : 0.045) * k),
        })
      }
      if (over === 'cardigan') {
        for (const s of [1, -1]) {
          p.push({
            slot: 'over',
            tone: by(0.86),
            stuff,
            cloth: {
              clay: new Clay().add((x, y, z) => {
                const e = base(x, y, z) - 0.004
                return (
                  Math.max(
                    Math.max(e, -e - 0.016),
                    Math.abs(y - s * (w(z) + 0.011)) - 0.012,
                    0.01 - x,
                    z - f.neck - 0.02,
                    J().hem - z,
                  ) * 0.9
                )
              }),
              from: [0, -0.11, J().hem - 0.02],
              to: [0.2, 0.11, f.neck + 0.04],
              cell: 0.0098,
            },
          })
        }
      }
      if (over === 'puffer' || over === 'gilet' || over === 'rain') {
        p.push({
          slot: 'over',
          tone: by(0.92),
          stuff,
          cloth:
            over === 'rain'
              ? hood(f, base)
              : {
                  clay: new Clay()
                    .add(bone([-0.012, 0, f.neck + 0.0], [0.002, 0, f.neck + 0.052 * k], 0.074 * k, 0.07 * k))
                    .cut(bone([-0.012, 0, f.neck - 0.06], [0.004, 0, f.neck + 0.12], 0.056 * k, 0.056 * k), 0.006)
                    .cut((x, y, z) => Math.max(Math.abs(y) - 0.012 - (z - f.neck) * 0.3, -x), 0.006),
                  from: [-0.12, -0.11, f.neck - 0.08],
                  to: [0.12, 0.11, f.neck + 0.13],
                  cell: 0.0095,
                },
        })
      }
      if (over === 'puffer' || over === 'gilet' || over === 'rain') {
        p.push({
          slot: 'over',
          tone: by(0.55),
          stuff: 'metal',
          small: true,
          cloth: strip(f, base, 0, J().hem + 0.01, button + 0.03, 0.006, 0.002),
        })
      }
      if (over === 'jacket' || over === 'suit' || over === 'coat' || over === 'vest' || over === 'cardigan') {
        p.push({
          slot: 'white',
          tone: over === 'coat' ? [0.08, 0.05, 0.03] : [0.03, 0.022, 0.02],
          stuff: 'gloss',
          small: true,
          cloth: buttons(
            base,
            over === 'cardigan' ? 0.006 : 0.003,
            over === 'coat'
              ? [0, 1, 2].flatMap((i): Array<[number, number]> => [
                  [0.03 * k, button - 0.004 - i * 0.075 * k],
                  [-0.03 * k, button - 0.004 - i * 0.075 * k],
                ])
              : over === 'vest'
                ? [0, 1, 2, 3].map((i): [number, number] => [0.012, button - 0.006 - i * 0.045 * k])
                : ([
                    [0.016, button + 0.004],
                    [0.022, button - 0.075 * k],
                  ] satisfies Array<[number, number]>),
            over === 'coat' ? 0.0105 : 0.0085,
          ),
        })
      }
      if (over === 'jacket' || over === 'suit' || over === 'coat') {
        for (const s of [1, -1]) {
          p.push({
            slot: 'over',
            tone: by(0.93),
            stuff,
            hang,
            small: true,
            cloth: pocket(f, base, 0, s * 0.093 * k, f.hip + 0.05 * k, 0.034 * k, 0.0115 * k),
          })
        }
      }
      return p
    })
  }
  if (over === 'apron') {
    piece(`apron ${o.upper} ${skirts ? 1 : 0}`, () => {
      const q = apron(f, shirt(), skirts)
      return [
        { slot: 'over', stuff: 'cotton', cloth: q.bib },
        { slot: 'over', stuff: 'cotton', hang: 'skirt', cloth: q.low },
        { slot: 'over', tone: by(0.86), stuff: 'cotton', cloth: q.band },
        { slot: 'over', tone: by(0.9), stuff: 'cotton', small: true, hang: 'skirt', cloth: q.pocket },
      ]
    })
  }
  if (o.bag) {
    piece(`bag ${o.bag} ${jacket ? 1 : 0}`, () =>
      pack(f, must(o.bag, 'bag'), jacket ? solid().field : shirt()).map((q): Part => ({ ...q, slot: q.slot ?? 'bag' })),
    )
  }
  piece(`shoes ${o.feet} ${long ? 1 : 0}`, (rough) =>
    [1, -1].flatMap((s): Array<Part> => {
      const q: Shoe = shoe(f, s, o.feet)
      const p: Array<Part> = [
        {
          slot: 'shoes',
          stuff: o.feet === 'sneaker' ? 'cotton' : 'leather',
          hang: 'shoe',
          cloth: q.upper,
          hide: rough !== 0 && long ? (_, __, z) => z > f.ankle + 0.012 : undefined,
          under: long && o.feet !== 'boot' ? [legs(f, c)] : [],
        },
        {
          slot: o.feet === 'sneaker' ? 'white' : 'shoes',
          tone: o.feet === 'sneaker' ? [0.8, 0.77, 0.7] : by(0.45),
          stuff: 'rubber',
          hang: 'shoe',
          cloth: q.sole,
        },
      ]
      if (o.feet === 'flat') {
        p.push({
          slot: 'skin',
          stuff: 'skin',
          tone: FLESH,
          hang: 'shoe',
          under: [q.upper.clay],
          cloth: {
            clay: foot(f, s),
            from: [-0.12, s > 0 ? 0.02 : -0.24, 0.014],
            to: [0.22, s > 0 ? 0.24 : -0.02, 0.14],
            cell: 0.0105,
          },
        })
      }
      return p
    }),
  )
  return l
}
/** One eye, with the light in it, and its lid and lashes. */
const eye = (f: Frame, s: number, she: boolean, rough: number): Array<Part> => {
  const R = f.eye
  const at: V3 = [EYE[0], s * EYE[1], EYE[2]]
  const [pupil, iris] = [0.3, 0.64]
  const l: Array<Part> = []
  const g = globe(
    at,
    R,
    [
      [0.001, 1.025],
      [pupil, 1.025],
      [pupil, 1.025],
      [iris - 0.05, 1.012],
      [iris - 0.05, 1.012],
      [iris + 0.02, 1.002],
      [iris + 0.02, 1.002],
      [1, 1],
      [1.5, 1],
    ],
    rough !== 0 ? 9 : 24,
  )
  l.push({
    slot: 'white',
    hang: 'eye',
    stuff: 'eye',
    inHead: true,
    shell: g.shell,
    tint: (p, _n, c) => {
      const a = Math.acos(Math.min(1, (p[0] - at[0]) / Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2])))
      const up = (p[2] - at[2]) / R
      if (a > iris + 0.03) {
        const d = 0.86 - 0.24 * step(0.1, 0.6, up)
        c[0] = d
        c[1] = d * 0.97
        c[2] = d * 0.94
        return 0
      }
      if (a < pupil + 0.01) {
        c[0] = 0.012
        c[1] = 0.01
        c[2] = 0.01
        return 0
      }
      const lit = a > iris - 0.04 ? 0.22 : mix(1.6, 0.7, step(-0.6, 0.6, up / 0.6))
      c[0] = c[1] = c[2] = lit
      return SLOTS.eyes
    },
  })
  // The light in it.
  const w = globe(
    [0, 0, 0],
    R * 0.155,
    [
      [0.001, 1],
      [0.7, 1],
      [1.5, 1],
    ],
    rough !== 0 ? 5 : 12,
  )
  const o: V3 = [
    at[0] + R * 0.985 * Math.cos(0.32),
    at[1] + R * 0.985 * Math.sin(0.32) * 0.55,
    at[2] + R * 0.985 * Math.sin(0.3),
  ]
  for (let i = 0; i < w.shell.p.length; i += 3) {
    w.shell.p[i] = w.shell.p[i]! * 0.4 + o[0]
    w.shell.p[i + 1]! += o[1]
    w.shell.p[i + 2]! += o[2]
  }
  l.push({ slot: 'white', hang: 'skull', stuff: 'glow', inHead: true, small: rough > 1, shell: w.shell })
  // The upper lid is a shell of its own that turns down over the eye, with the lashes on its rim.
  const [lp, ln, li]: [Array<number>, Array<number>, Array<number>] = [[], [], []]
  const [U, W] = rough !== 0 ? [7, 2] : [18, 7]
  for (let i = 0; i <= U; i++) {
    const v = mix(-0.955, 0.955, i / U)
    const edge = Math.asin(lidTop(f, v))
    for (let j = 0; j <= W; j++) {
      const e = mix(edge, 1.95, (j / W) ** 1.3)
      const q = Math.sqrt(1 - v * v * 0.97)
      const n: V3 = [Math.cos(e) * q, v * s, Math.sin(e) * q]
      const g = Math.hypot(...n)
      const r = R + (j !== 0 ? 0.0031 : 0.0012)
      lp.push(at[0] + (n[0] / g) * r, at[1] + (n[1] / g) * r, at[2] + (n[2] / g) * r)
      ln.push(n[0] / g, n[1] / g, n[2] / g)
    }
  }
  for (let i = 0; i < U; i++) {
    for (let j = 0; j < W; j++) {
      const [a, b] = [i * (W + 1) + j, (i + 1) * (W + 1) + j]
      if (s > 0) {
        li.push(a, b, a + 1, b, b + 1, a + 1)
      } else {
        li.push(a, a + 1, b, b, a + 1, b + 1)
      }
    }
  }
  l.push({
    slot: 'skin',
    hang: 'lid',
    stuff: 'skin',
    inHead: true,
    tone: [0.82, 0.7, 0.68],
    shell: { p: new Float32Array(lp), n: new Float32Array(ln), i: new Uint32Array(li) },
  })
  const e: Array<V3> = []
  const n = rough !== 0 ? 5 : 12
  for (let i = 0; i <= n; i++) {
    const v = mix(-0.93, 0.95, i / n)
    const q = Math.asin(lidTop(f, v))
    const c = Math.sqrt(1 - v * v * 0.97)
    const r = R + 0.0036
    const g = Math.hypot(Math.cos(q) * c, v, Math.sin(q) * c)
    e.push([at[0] + ((Math.cos(q) * c) / g) * r, at[1] + ((v * s) / g) * r, at[2] + ((Math.sin(q) * c) / g) * r])
  }
  if (she) {
    e.push([e[n]![0] - 0.004, e[n]![1] + s * 0.006, e[n]![2] + 0.0042])
  }
  l.push({
    slot: 'white',
    tone: [0.012, 0.007, 0.006],
    hang: 'lid',
    stuff: 'rubber',
    inHead: true,
    shell: wire(e, (she ? 0.0023 : 0.0015) * (rough !== 0 ? 1.3 : 1), false, rough !== 0 ? 4 : 6),
  })
  return l
}

/** A piece as triangles. `tone` goes with the color of its slot; `info` is slot and stuff. */
/** As small as the graphics card takes it: `n` which way it faces, `tone` how light (a 255th is 1.6 / 255) with the slot in the fourth, `stuff` in the first of four. */
export interface Cutout {
  p: Float32Array
  n: Int8Array
  tone: Uint8Array
  stuff: Uint8Array
  flow: Float32Array
  ids: Uint8Array
  ws: Uint8Array
  i: Uint32Array
}
/** How rough each is: near, a few houses off, and across the city. */
const CELL = [1, 2.0, 2.6]
const HEAD = [1, 1.6, 2.6]
export const cut = (sort: Sort, piece: Piece, rough: number): Cutout => {
  const f = FRAMES[sort]
  const h = headward(f)
  const arms = [armward(f, 1), armward(f, -1)]
  const parts = piece
    .parts(rough)
    .filter((q) => !(rough !== 0 && q.small))
    .flatMap((q) => {
      const o =
        q.cloth ?? (q.hair && { clay: q.hair.clay, from: q.hair.from, to: q.hair.to, cell: q.hair.cell ?? 0.0098 })
      const list: Array<Shell> = q.shell ? [q.shell] : []
      if (o) {
        // Hands, lapels and ties need every corner they can get, a trouser leg does not.
        const cell =
          o.cell *
          (rough !== 0
            ? (q.inHead ? HEAD : CELL)[rough]!
            : q.hair
              ? 1.15
              : q.inHead
                ? 1.2
                : o.cell > 0.012 || /\|shoes/.test(piece.key)
                  ? 1.34
                  : 1)
        // Cloth thinner than the corners are apart would tear: it gets thicker, and what lies on top of something else a little more so.
        const fat =
          rough !== 0 && !q.inHead && ['cotton', 'knit', 'denim', 'wool', 'silk'].includes(q.stuff)
            ? (/\|(bib|apron|scarf)/.test(piece.key) ? 0.013 : 0.006) * (rough > 1 ? 1 : 0.6)
            : 0
        const g = skin(
          fat !== 0 ? new Clay().add(o.clay).push(() => fat) : o.clay,
          o.from,
          o.to,
          cell,
          (q.under ?? []).filter((c): c is Clay => !!c),
        )
        const drop = (gone: (v: number) => boolean) => {
          const keep: Array<number> = []
          for (let i = 0; i < g.i.length; i += 3) {
            if (!(gone(g.i[i]!) && gone(g.i[i + 1]!) && gone(g.i[i + 2]!))) {
              keep.push(g.i[i]!, g.i[i + 1]!, g.i[i + 2]!)
            }
          }
          g.i = new Uint32Array(keep)
        }
        if (q.hide) {
          drop((v) => must(q.hide, 'hide')(g.p[v * 3]!, g.p[v * 3 + 1]!, g.p[v * 3 + 2]!))
        }
        if (q.fine && rough < 2) {
          // Fine where it matters, and nothing rough under it.
          const { from: a, to: b } = q.fine
          const m = cell * 1.1
          drop(
            (v) =>
              g.p[v * 3]! > a[0] + m &&
              g.p[v * 3]! < b[0] - m &&
              Math.abs(g.p[v * 3 + 1]!) < b[1] - m &&
              g.p[v * 3 + 2]! > a[2] + m &&
              g.p[v * 3 + 2]! < b[2] - m,
          )
          list.push(skin(o.clay, a, b, q.fine.cell * (rough !== 0 ? 2.1 : 1.1)))
        }
        list.push(tidy(g))
      }
      return list.map((g) => ({ q, g }))
    })
  const [N, I] = [parts.reduce((s, { g }) => s + g.p.length / 3, 0), parts.reduce((s, { g }) => s + g.i.length, 0)]
  const m: Cutout = {
    p: new Float32Array(N * 3),
    n: new Int8Array(N * 4),
    tone: new Uint8Array(N * 4),
    stuff: new Uint8Array(N * 4),
    flow: new Float32Array(N * 3),
    ids: new Uint8Array(N * 4),
    ws: new Uint8Array(N * 4),
    i: new Uint32Array(I),
  }
  const hold = new Float32Array(N * 4)
  const byte = (v: number) => Math.min(255, Math.max(0, Math.round(v)))
  let [v, e] = [0, 0]
  for (const { q, g } of parts) {
    const base = Array.isArray(q.tone) ? q.tone : [q.tone ?? 1, q.tone ?? 1, q.tone ?? 1]
    const c: [number, number, number] = [0, 0, 0]
    const segs = q.hair?.flow
    const bind = binder(f, q.hang ?? 'body')
    const wear = ['cotton', 'knit', 'denim', 'wool', 'silk'].includes(q.stuff)
    for (let i = 0; i < g.p.length / 3; i++) {
      const p: V3 = [g.p[i * 3]!, g.p[i * 3 + 1]!, g.p[i * 3 + 2]!]
      c[0] = base[0]!
      c[1] = base[1]!
      c[2] = base[2]!
      const slot = q.tint?.(p, [g.n[i * 3]!, g.n[i * 3 + 1]!, g.n[i * 3 + 2]!], c)
      for (let k = 0; k < 3; k++) {
        m.tone[(v + i) * 4 + k] = byte(c[k]! * 159.375)
        m.n[(v + i) * 4 + k] = Math.round(Math.max(-1, Math.min(1, g.n[i * 3 + k]!)) * 127)
      }
      m.tone[(v + i) * 4 + 3] = typeof slot === 'number' ? slot : SLOTS[q.slot]
      m.stuff[(v + i) * 4] = STUFF[q.stuff]
      const P = q.inHead ? h.to(p) : p
      m.p.set(P, (v + i) * 3)
      bind(P[0], P[1], P[2], m.ids, hold, (v + i) * 4)
      if (wear) {
        // How far round and how far along, for the weave: the same on both sides, so there is no seam to jump.
        const [a, b, e] = arms[P[1] > 0 ? 0 : 1]!(P[0], P[1], P[2])
        if (q.inHead) {
          m.flow.set([Math.abs(Math.atan2(P[1], P[0])) * 0.13, P[2], 0], (v + i) * 3)
        } else if (a > 0.07 && b * b + e * e < 0.011 && q.hang !== 'legs') {
          m.flow.set([Math.abs(Math.atan2(b, e)) * 0.048, a, 0], (v + i) * 3)
        } else if (q.hang === 'legs' && P[2] < f.hip - 0.06) {
          m.flow.set([Math.abs(Math.atan2(P[1] - Math.sign(P[1]) * f.hipY * 1.25, P[0])) * 0.07, P[2], 0], (v + i) * 3)
        } else {
          m.flow.set([Math.abs(Math.atan2(P[1], P[0])) * 0.125, P[2], 0], (v + i) * 3)
        }
      }
      if (segs) {
        // The way of the locks near by, the nearest most of all.
        let [fx, fy, fz] = [0, 0, 0]
        for (let k = 0; k < segs.length; k++) {
          const [a, b] = segs[k]!
          const [x, y, z] = [p[0] - (a[0] + b[0]) / 2, p[1] - (a[1] + b[1]) / 2, p[2] - (a[2] + b[2]) / 2]
          const w = x * x + y * y + z * z
          if (w > 0.0024) {
            continue
          }
          const g = (a[2] - b[2] + (a[0] - b[0]) * 0.4 < 0 ? -1 : 1) / (w * w + 1e-8)
          fx += (b[0] - a[0]) * g
          fy += (b[1] - a[1]) * g
          fz += (b[2] - a[2]) * g
        }
        const s = Math.hypot(fx, fy, fz)
        m.flow.set(s > 0 ? [fx / s, fy / s, fz / s] : [0, 0, -1], (v + i) * 3)
      }
    }
    for (let i = 0; i < g.i.length; i++) {
      m.i[e + i] = g.i[i]! + v
    }
    v += g.p.length / 3
    e += g.i.length
  }
  for (let i = 0; i < hold.length; i++) {
    m.ws[i] = byte(hold[i]! * 255)
  }
  return m
}
/** Leaves out corners nothing uses. */
const tidy = (g: Shell): Shell => {
  const to = new Int32Array(g.p.length / 3).fill(-1)
  let n = 0
  for (const v of g.i) {
    if (to[v]! < 0) {
      to[v] = n++
    }
  }
  const [p, q] = [new Float32Array(n * 3), new Float32Array(n * 3)]
  to.forEach((t, v) => {
    if (t >= 0) {
      for (let k = 0; k < 3; k++) {
        p[t * 3 + k] = g.p[v * 3 + k]!
        q[t * 3 + k] = g.n[v * 3 + k]!
      }
    }
  })
  return { p, n: q, i: g.i.map((v) => to[v]!) }
}
