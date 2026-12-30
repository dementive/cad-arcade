import { must } from '../../../core/must'
import { add, arm, armward, footing, front, leg, throat, trunk } from './body.ts'
import {
  ball,
  bone,
  box,
  clamp,
  Clay,
  egg,
  type Field,
  half,
  meet,
  melt,
  mix,
  ring,
  step,
  strap,
  type V3,
} from './clay.ts'
import { type Frame, joints, OUT } from './frame.ts'

/*
 * Clothes. Each is cut from the body it is worn on, a finger's breadth further out: so it always fits. What lies on top of something (a pocket, a lapel, a tie) is a patch that
 * follows what is under it.
 */

const { sin, cos, abs, max, min, exp, PI, sqrt, atan2 } = Math
const bump = (v: number, w: number) => exp(-(v * v) / (w * w))
/** Off a surface by `lift`, `thick` thick, inside an outline seen from the front (or the back). */
const patch =
  (base: Field, lift: number, thick: number, outline: (y: number, z: number, x: number) => number, way = 1): Field =>
  (x, y, z) => {
    const d = base(x, y, z) - lift
    return meet(meet(max(d, -d - thick - 0.012), outline(y, z, x), 0.004), -x * way - 0.0, 0.004)
  }
/** An upright box with round corners, for outlines. */
const plate = (y: number, z: number, cy: number, cz: number, hy: number, hz: number, r = 0.012) => {
  const a = abs(y - cy) - hy + r
  const b = abs(z - cz) - hz + r
  return sqrt(max(a, 0) ** 2 + max(b, 0) ** 2) + min(max(a, b), 0) - r
}

export interface Cloth {
  clay: Clay
  from: V3
  to: V3
  cell: number
}
const all = (_f: Frame, clay: Clay, z0: number, z1: number, y: number, cell = 0.0155, x = 0.21): Cloth => ({
  clay,
  from: [-x, -y, z0],
  to: [x, y, z1],
  cell,
})

/** Where sleeves wrinkle. */
const creases = (f: Frame, amount: number): Field => {
  const [l, r] = [armward(f, 1), armward(f, -1)]
  return (x, y, z) => {
    const [a, b, c] = y > 0 ? l(x, y, z) : r(x, y, z)
    if (abs(b) > 0.12 || abs(c) > 0.12 || a < 0) {
      return 0
    }
    const e = a - f.upper
    return (
      amount *
      (bump(e, 0.045) * sin(a * 150 + b * 34 + c * 20) * (0.65 + clamp(b * 14, -0.35, 0.35)) +
        0.7 * bump(a - f.upper - f.fore + 0.035, 0.035) * sin(a * 170 + b * 22) +
        0.5 * bump(a - 0.055, 0.04) * sin(b * 60 + c * 70 + a * 20))
    )
  }
}

/** The trunk as cloth hangs from it: straight down below the seat, not in again. */
const hung = (f: Frame): Field => {
  const T = trunk(f).add(leg(f, 1), 0.05).add(leg(f, -1), 0.05).field
  const low = f.hip - 0.004
  return (x, y, z) => T(x, y, z < low ? low : z)
}
export interface TopCut {
  thick: number
  loose?: number | undefined
  sleeve: number
  cuff?: number | undefined
  hem: number
  neck: 'crew' | 'v' | 'wide' | 'high' | 'none'
  folds?: number | undefined
  /** Further out here and there. */ swell?: Field | undefined
}
/** What covers the trunk, before its hem and its neck are cut. `sleeve`: 0 none, 1 down to the wrist. */
export const top = (f: Frame, o: TopCut) => {
  const k = f.chest / 1.19
  const c = new Clay().add(hung(f))
  const long = (f.upper + f.fore) * o.sleeve
  if (o.sleeve > 0.02) {
    for (const s of [1, -1]) {
      c.add(arm(f, s), 0.045 * k)
    }
  }
  const [l, r] = [armward(f, 1), armward(f, -1)]
  const loose = o.loose ?? 0
  const cuff = o.cuff ?? 0
  c.push((x, y, z) => {
    const [a, b, d] = y > 0 ? l(x, y, z) : r(x, y, z)
    const on = a > 0.03 && b * b + d * d < 0.0145 ? step(0.03, 0.11, a) : 0
    const t = a / (f.upper + f.fore)
    // Loose over the waist, and gathered at the cuff.
    const body = loose * (bump(z - (o.hem + 0.09 * k), 0.12 * k) + 0.35)
    const arm_ = loose * 0.75 * (cuff !== 0 ? 1 - step(cuff - 0.12, cuff - 0.02, t) : 0.6 + 0.6 * t)
    return o.thick + mix(body, arm_, on)
  })
  if (o.folds !== 0) {
    const m = o.folds ?? 1
    c.push(creases(f, 0.0034 * m))
    c.push(
      (x, y, z) =>
        m *
        0.0028 *
        bump(z - f.waist + 0.03 * k, 0.075 * k) *
        sin((z * 105) / k + 9 * sin(y * 13 + x * 9) + (x < 0 ? 2 : 0)) *
        step(0.02, 0.09, abs(y) + 0.02),
    )
  }
  if (o.swell) {
    c.push(o.swell)
  }
  // The hem goes round the body; sleeves hang lower than some.
  const hem = half([0, 0, o.hem], [0.03, 0, -1])
  c.keep(
    (x, y, z) => {
      if (z < o.hem + 0.05) {
        const [a, b, d] = y > 0 ? l(x, y, z) : r(x, y, z)
        if (a > 0.1 * k && b * b + d * d < 0.0145) {
          return -1
        }
      }
      return hem(x, y, z)
    },
    0.006,
    true,
  )
  for (const s of [1, -1]) {
    const j = joints(f, s)
    if (o.sleeve > 0.02) {
      const w = s > 0 ? l : r
      const wide = 0.078 * f.arm + 0.004
      const end: Field = (x, y, z) => {
        const [a, b, d] = w(x, y, z)
        return y * s > 0 ? max(long - a, sqrt(b * b + d * d) - wide) : 1
      }
      c.cut(end, 0.005)
      c.rims.push((x, y, z) => {
        const [a, b, d] = w(x, y, z)
        return y * s > 0 && b * b + d * d < wide * wide ? a - long : 1
      })
    } else {
      c.cut(bone(add(j.shoulder, j.along, 0.03), add(j.shoulder, j.along, 0.2), 0.06 * f.arm, 0.068), 0.01, true)
    }
  }
  if (o.neck !== 'none') {
    c.cut(throat({ ...f }), 0)
  }
  if (o.neck === 'crew') {
    c.cut(egg([0.012, 0, f.neck + 0.036 * k], [0.064 * k, 0.062 * f.arm ** 0.5 * k, 0.034 * k]), 0.006, true)
  }
  if (o.neck === 'v') {
    c.cut(egg([0.03, 0, f.neck + 0.03 * k], [0.074 * k, 0.058 * k, 0.062 * k]), 0.006, true)
  }
  if (o.neck === 'wide') {
    c.cut(egg([0.03, 0, f.neck + 0.018 * k], [0.09 * k, 0.095 * k, 0.05 * k]), 0.006, true)
  }
  if (o.neck === 'high') {
    c.add(
      (x, y, z) => max(throat(f)(x, y, z) - 0.0135 - 0.002 * sin(z * 260), z - f.neck - 0.058 * k, f.neck - 0.03 - z),
      0.022,
    )
  }
  return c
}
const armspan = (f: Frame, t: number) => f.shoulderY + (f.upper + f.fore) * Math.sin(OUT) * t + 0.09
export const topCloth = (f: Frame, o: TopCut) =>
  all(
    f,
    top(f, o),
    min(o.hem - 0.03, o.sleeve > 0.1 ? f.shoulder - (f.upper + f.fore) * o.sleeve * cos(OUT) - 0.075 : 9),
    f.neck + 0.13,
    armspan(f, o.sleeve),
  )

const neckRing = (f: Frame, up: number, r: number, flat: number, open = 0): Field => {
  const k = f.chest / 1.19
  const w = f.sort === 'he' ? 0.0615 : f.sort === 'she' ? 0.0515 : 0.045
  const g = ring([0.0, 0, f.neck + up * k], w, r, [0, 0.3, 0], flat)
  return open !== 0 ? (x, y, z) => meet(g(x, y, z), x - 0.036 - abs(y) * open, 0.004) : g
}
/** The ribbed edge round the neck of a sweater or a tee. */
export const crewEdge = (f: Frame): Cloth =>
  all(f, new Clay().add(neckRing(f, 0.012, 0.0085, 1.35)), f.neck - 0.08, f.neck + 0.08, 0.11, 0.007, 0.12)
/** From outside at an angle from the front, straight in: where the surface is at a height. */
const round = (d: Field, th: number, z: number, lift: number): V3 => {
  const [c, q] = [cos(th), sin(th)]
  let r = 0.26
  for (let i = 0; i < 70; i++) {
    const e = d(c * r, q * r, z) - lift
    if (e < 0.0004) {
      break
    }
    r -= e * 0.85
    if (r < 0.02) {
      break
    }
  }
  return [c * r, q * r, z]
}
/** A shirt collar: a band, and two points that lie down on the shirt. */
export const collar = (f: Frame, base: Field, big = 1, open = 0): Cloth => {
  const k = f.chest / 1.19
  const T = throat(f)
  const m = f.sort === 'he' ? 1 : f.sort === 'she' ? 0.86 : 0.74
  const neck: Field = (x, y, z) => min(T(x, y, z) - 0.006, base(x, y, z))
  const c = new Clay().add((x, y, z) => {
    const d = T(x, y, z) - 0.0105
    return meet(
      meet(max(d, -d - 0.02), abs(z - f.neck - 0.03 * k + x * 0.34) - 0.017 * k, 0.004),
      x - 0.03 - abs(y) * 0.4,
      0.004,
    )
  }, 0)
  const l: Array<[number, number]> = [
    [3.14, 0.044],
    [2.3, 0.04],
    [1.5, 0.028],
    [0.86, 0.008],
    [0.5 + open * 0.35, -0.03 * big],
  ]
  for (const s of [1, -1]) {
    const p = l.map(([th, z], i) => round(neck, th * s, f.neck + z * k, i < 3 ? 0.007 : 0.0055))
    for (let i = 0; i < 4; i++) {
      const o: V3 = [(p[i]![0] + p[i + 1]![0]) / 2, (p[i]![1] + p[i + 1]![1]) / 2, 0]
      const g = sqrt(o[0] ** 2 + o[1] ** 2)
      c.add(
        strap(
          p[i]!,
          p[i + 1]!,
          mix(0.015, 0.021, i / 4) * m,
          i === 3 ? 0.006 : mix(0.015, 0.021, (i + 1) / 4) * m,
          [o[0] / g, o[1] / g, i < 2 ? 0.5 : i < 3 ? 0.7 : 0.35],
          0.26,
        ),
        0.006,
      )
    }
  }
  return all(f, c, f.neck - 0.09, f.neck + 0.1, 0.13, 0.0075, 0.14)
}
/** Along the front from the neck down, `w` half as wide. */
export const strip = (
  f: Frame,
  base: Field,
  lift: number,
  z0: number,
  z1: number,
  w: number | ((z: number) => number),
  thick = 0.004,
  y0 = 0,
): Cloth =>
  all(
    f,
    new Clay().add(
      patch(base, lift + thick, thick, (y, z) => max(abs(y - y0) - (typeof w === 'number' ? w : w(z)), z - z1, z0 - z)),
    ),
    z0 - 0.02,
    z1 + 0.02,
    0.09 + abs(y0),
    0.0075,
  )
export const pocket = (
  _f: Frame,
  base: Field,
  lift: number,
  y: number,
  z: number,
  hy: number,
  hz: number,
  way = 1,
): Cloth => ({
  clay: new Clay().add(patch(base, lift + 0.0045, 0.004, (a, b) => plate(a, b, y, z, hy, hz), way)),
  from: [way > 0 ? 0 : -0.2, y - hy - 0.02, z - hz - 0.02],
  to: [way > 0 ? 0.2 : 0, y + hy + 0.02, z + hz + 0.02],
  cell: 0.007,
})
export const buttons = (base: Field, lift: number, spots: Array<[number, number]>, r = 0.0062): Cloth => {
  const c = new Clay()
  for (const [y, z] of spots) {
    const x = front((a, b, d) => base(a, b, d) - lift, y, z)
    c.add(egg([x + 0.001, y, z], [0.0035, r, r]), 0)
  }
  const [y0, y1, z0, z1] = [
    min(...spots.map((s) => s[0])),
    max(...spots.map((s) => s[0])),
    min(...spots.map((s) => s[1])),
    max(...spots.map((s) => s[1])),
  ]
  return { clay: c, from: [0.02, y0 - 0.014, z0 - 0.014], to: [0.24, y1 + 0.014, z1 + 0.014], cell: 0.0036 }
}

export interface LegCut {
  thick: number
  flare: number
  hem: number
  top: number
  folds?: number | undefined
  roll?: number | undefined
}
export const legs = (f: Frame, o: LegCut) => {
  const k = f.chest / 1.19
  const c = new Clay()
    .add(leg(f, 1))
    .add(leg(f, -1), 0.028 * k)
    .add(trunk(f).keep(half([0, 0, f.waist - 0.02], [0, 0, 1])), 0.05 * k)
  c.push((_, __, z) => o.thick + o.flare * step(f.knee + 0.16 * k, f.ankle + 0.05, z))
  if (o.folds !== 0) {
    const m = o.folds ?? 1
    c.push((x, y, z) => {
      const e = z - f.knee
      return (
        m *
        (0.0026 * bump(e + 0.01, 0.055 * k) * sin((z * 130) / k + 2 * sin(y * 40 + x * 30)) * (x < 0 ? 1 : 0.4) +
          (o.hem < 0.2 ? 0.0052 : 0.001) *
            bump(z - o.hem - 0.055, 0.055) *
            sin(z * 122 + 3 * sin(atan2(y - (y > 0 ? 0.13 : -0.13), x) * 2)) +
          0.0022 * bump(z - f.hip + 0.07 * k, 0.05) * sin(abs(y) * 60 + z * 75) * step(0, 0.05, x))
      )
    })
  }
  c.keep(half([0, 0, o.top], [-0.06, 0, 1]), 0.006).keep(half([0, 0, o.hem], [0, 0, -1]), 0.007, true)
  if ((o.roll ?? 0) !== 0) {
    const L = leg(f, 1).field
    c.add(
      (x, y, z) => max(L(x, abs(y), z) - o.thick - o.flare - 0.007, z - o.hem - must(o.roll, 'roll'), o.hem - z),
      0.003,
    )
  }
  return c
}
export const legCloth = (f: Frame, o: LegCut) =>
  all(f, legs(f, o), o.hem - 0.03, o.top + 0.03, f.hipY + 0.17, 0.0165, 0.19)
/** Round the waist. */
export const band = (f: Frame, base: Field, lift: number, z: number, h: number, thick = 0.004, cell = 0.0098): Cloth =>
  all(
    f,
    new Clay().add((x, y, q) => {
      const d = base(x, y, q) - lift - thick
      return meet(max(d, -d - thick - 0.012), abs(q - z - x * 0.06) - h, 0.004)
    }),
    z - h - 0.03,
    z + h + 0.03,
    0.2,
    cell,
  )
export const buckle = (base: Field, lift: number, z: number, s = 1): Cloth => {
  const x = front((a, b, d) => base(a, b, d) - lift, 0, z)
  return {
    clay: new Clay()
      .add(box([x, 0, z], [0.0045, 0.024 * s, 0.018 * s], 0.004))
      .cut(box([x + 0.004, 0, z], [0.006, 0.0165 * s, 0.0105 * s], 0.003), 0.002),
    from: [x - 0.02, -0.035, z - 0.03],
    to: [x + 0.02, 0.035, z + 0.03],
    cell: 0.0042,
  }
}

/** A skirt, or the lower half of a coat or a dress: from the waist down and out. `wide` at the hem, `flutes` in the cloth. */
export const skirt = (
  f: Frame,
  o: {
    top: number
    hem: number
    thick: number
    wide: number
    flutes?: number | undefined
    deep?: number | undefined
    slit?: number | undefined
    /** How thick it is, for corners further apart. */ wall?: number | undefined
  },
): Clay => {
  const [bx, by] = f.belly
  const [sx, sy] = f.seat
  const n = o.flutes ?? 0
  const l = o.top - o.hem
  const seat = f.hip + 0.01
  const shape =
    (inset: number): Field =>
    (x, y, z) => {
      const t = clamp((o.top - z) / l)
      const q = clamp((seat - z) / (seat - o.hem))
      const h = step(o.top, seat, z)
      const a = mix(bx * 1.04, sx * 1.1, h) + o.thick + o.wide * q * 0.82 - inset
      const b = mix(by * 1.02, sy * 1.03, h) + o.thick + o.wide * q - inset
      const th = atan2(y / b, (x + 0.006) / a)
      const w =
        n !== 0
          ? (o.deep ?? 0.012) * t * t * (cos(th * n + sin(th * 2) * 0.7) * 0.7 + 0.3 * cos(th * (n - 3) + 1.3))
          : 0
      const e = sqrt(((x + 0.006) / a) ** 2 + (y / b) ** 2)
      return ((e - 1) * min(a, b) - w) * 0.8
    }
  const c = new Clay()
    .add(shape(0))
    .keep(half([0, 0, o.top], [0, 0, 1]), 0.01)
    .keep(half([0, 0, o.hem], [0, 0, -1]), 0.005, true)
  const inner = shape(o.wall ?? 0.036)
  c.cut((x, y, z) => max(inner(x, y, z), z - o.hem - l * 0.55), 0.003)
  if ((o.slit ?? 0) !== 0) {
    c.cut((x, y, z) => max(abs(y) - must(o.slit, 'slit') * clamp((o.top - z) / l + 0.12), -x, z - o.top + 0.03), 0.006)
  }
  return c
}

/** Open down the front, over a shirt: how far, at a height. */
export const opening =
  (f: Frame, button: number, hem: number, neck: number, spread = 0.03) =>
  (z: number) =>
    z > button
      ? mix(0.004, neck, clamp((z - button) / (f.neck - button)) ** 1.15)
      : mix(0.004, spread, clamp((button - z) / max(0.01, button - hem)) ** 1.4)
export const openFront = (c: Clay, w: (z: number) => number) =>
  c.cut((x, y, z) => max((abs(y) - w(z)) * 0.93, 0.01 - x), 0.006, true)
export const lapels = (
  f: Frame,
  base: Field,
  lift: number,
  button: number,
  w: (z: number) => number,
  wide: number,
): Cloth => {
  const c = new Clay()
  const [a, b] = [button, f.neck - 0.012]
  c.add(
    patch(base, lift + 0.0065, 0.0055, (y, z) => {
      const t = clamp((z - a) / (b - a))
      const u = abs(y) - w(z)
      const notch = t > 0.7 && t < 0.79 ? wide * 0.42 : 0
      return (
        max(-u - 0.002, u - wide * step(0, 0.75, t) * (t > 0.79 ? 0.86 : 1) - 0.004 + notch, z - b - 0.03, a - z) * 0.9
      )
    }),
  )
  // The collar goes on round the neck.
  c.add(neckRing(f, 0.016, 0.0078, 2.3, 0.6), 0.008)
  return all(f, c, a - 0.03, f.neck + 0.09, 0.17, 0.0095)
}

export interface Shoe {
  upper: Cloth
  sole: Cloth
  extra?: Cloth | undefined
}
export type ShoeKind = 'sneaker' | 'shoe' | 'boot' | 'flat'
const paces = (f: Frame, s: number) => {
  const q = footing(f, s)
  return { ...q, m: f.foot }
}
const outline = (at: ReturnType<typeof paces>, grow: number, s: number): ((x: number, y: number) => number) => {
  const { x: ox, y: oy, a, m } = at
  const [ca, sa] = [cos(a), sin(a)]
  return (x, y) => {
    const [p, q] = [((x - ox) * ca + (y - oy) * sa) / m, ((y - oy) * ca - (x - ox) * sa) / m]
    // Heel, instep, ball and toe.
    const d = melt(
      melt(sqrt((p + 0.028) ** 2 + q * q) - 0.0365, abs(clampLine(p, q, -0.02, 0.07, s)) - 0.032, 0.02),
      sqrt(((p - 0.098) * 0.86) ** 2 + (q + s * 0.003) ** 2) - 0.0475,
      0.05,
    )
    return melt(d, sqrt((p - 0.135) ** 2 + (q + s * 0.008) ** 2) - 0.033, 0.03) * m - grow
  }
}
const clampLine = (p: number, q: number, a: number, b: number, s: number) => {
  const t = clamp((p - a) / (b - a))
  const [x, y] = [p - mix(a, b, t), q + s * 0.004 * t]
  return sqrt(x * x + y * y)
}
export const shoe = (f: Frame, s: number, kind: ShoeKind): Shoe => {
  const at = paces(f, s)
  const m = f.foot
  const j = joints(f, s)
  const line = outline(at, kind === 'boot' ? 0.008 : 0.005, s)
  const h = kind === 'sneaker' ? 0.027 : kind === 'boot' ? 0.026 : kind === 'flat' ? 0.011 : 0.016
  const flat = kind === 'flat'
  const c = new Clay()
    .add(ball(at.at(-0.03, 0, 0.048), 0.0385 * m))
    .add(bone(at.at(-0.02, 0, 0.055), at.at(0.075, s * -0.002, 0.036), 0.041 * m, 0.04 * m), 0.03)
    .add(egg(at.at(0.112, s * -0.004, 0.026), [0.062 * m, 0.048 * m, (flat ? 0.03 : 0.041) * m]), 0.03)
  if (kind === 'sneaker') {
    c.add(bone(at.at(-0.022, 0, 0.066), at.at(0.012, 0, 0.074), 0.037 * m, 0.034 * m), 0.02).add(
      strap(at.at(0.03, 0, 0.075), at.at(0.085, 0, 0.054), 0.026 * m, 0.024 * m, [0.45, 0, 1], 0.4),
      0.008,
    )
  }
  if (kind === 'shoe') {
    c.add(bone(at.at(-0.024, 0, 0.06), at.at(0.01, 0, 0.066), 0.036 * m, 0.034 * m), 0.02)
  }
  if (kind === 'boot') {
    c.add(
      bone(
        [j.ankle[0] - 0.004, j.ankle[1], 0.06],
        [j.ankle[0] - 0.006, j.ankle[1] * 0.985, 0.2 * m],
        0.043 * m,
        0.05 * m,
      ),
      0.025,
    ).push((x, _, z) => 0.0028 * bump(z - 0.1, 0.03) * sin(z * 190 + x * 30))
  }
  if (kind !== 'boot') {
    c.cut(
      bone(
        add(j.ankle, [-0.004, 0, flat ? -0.012 : 0.016]),
        add(j.ankle, [-0.004, 0, 0.09]),
        (flat ? 0.034 : 0.03) * f.leg,
        0.046 * f.leg,
      ),
      0.008,
    )
  }
  if (flat) {
    c.cut(egg(at.at(0.045, 0, 0.072), [0.062 * m, 0.026 * m, 0.032 * m]), 0.008)
  }
  if (kind === 'boot') {
    c.keep(half([0, 0, 0.19 * m], [0.1, 0, 1]), 0.006)
  }
  c.push((x, y, z) => -max(0, line(x, y) + 0.001) * 0.8 * step(0.07, 0.02, z))
  c.keep(half([0, 0, h * 0.6], [0, 0, -1]), 0.002)
  const bb: [V3, V3] = [
    [at.x - 0.09 * m, at.y - 0.075 * m, 0],
    [at.x + 0.2 * m, at.y + 0.075 * m, 0.24 * m],
  ]
  const sole = new Clay().add((x, y, z) => {
    const up = kind === 'shoe' || kind === 'boot' ? 0.011 * step(-0.012, 0.0, x - at.x - 0.035 * m) : 0
    const toe = 0.008 * step(0.1, 0.17, x - at.x)
    const a = line(x, y) + (kind === 'sneaker' ? (z < 0.012 ? 0.002 : 0) : 0)
    const b = max(z - h - toe * 0.6, up * 0 + toe - z)
    const [p, q] = [max(a + 0.004, 0), max(b + 0.004, 0)]
    return max(sqrt(p * p + q * q) + min(max(a, b) + 0.004, 0) - 0.004, up !== 0 ? up - z : -1)
  })
  return {
    upper: { clay: c, from: bb[0], to: bb[1], cell: 0.0095 },
    sole: { clay: sole, from: [bb[0][0], bb[0][1], -0.01], to: [bb[1][0], bb[1][1], 0.05], cell: 0.0085 },
  }
}

/** Jackets: plain, stitched into rolls, or long enough to swing. */
export const coat = (f: Frame, o: TopCut, kind: 'short' | 'quilt' | 'long') => {
  const k = f.chest / 1.19
  const [l, r] = [armward(f, 1), armward(f, -1)]
  const inArm = (x: number, y: number, z: number) => {
    const [a, b, d] = y > 0 ? l(x, y, z) : r(x, y, z)
    return a > 0.08 * k && b * b + d * d < 0.0145 ? a : -1
  }
  const roll = 0.058 * k
  const swell: Field | undefined =
    kind === 'quilt'
      ? (x, y, z) => {
          const a = inArm(x, y, z)
          const t = (a > 0 ? a : z - f.hip) / roll
          return 0.012 * k * sqrt(abs(sin(t * PI))) - 0.004
        }
      : kind === 'long'
        ? (x, y, z) =>
            inArm(x, y, z) > 0
              ? 0
              : step(f.waist, o.hem, z) * 0.034 * k +
                0.006 * step(f.hip, o.hem, z) * sin(atan2(y, x) * 7) -
                0.006 * k * bump(z - f.waist, 0.07 * k)
        : undefined
  const c = top(f, { ...o, swell })
  if (kind === 'long') {
    const H = hung(f)
    c.cut((x, y, z) => max(H(x, y, z) - 0.004 - step(f.hip, o.hem, z) * 0.022 * k, z - mix(o.hem, f.hip, 0.7)), 0.004)
  }
  return c
}
/** A hood that lies on the back. */
export const hood = (f: Frame, _base: Field): Cloth => {
  const k = f.chest / 1.19
  const g = f.neck
  const c = new Clay()
  for (const s of [1, -1]) {
    c.add(
      bone([0.062 * k, s * 0.036 * k, g - 0.026 * k], [0.014 * k, s * 0.076 * k, g + 0.014 * k], 0.013 * k, 0.021 * k),
      0.012,
    ).add(
      bone([0.014 * k, s * 0.076 * k, g + 0.014 * k], [-0.062 * k, s * 0.058 * k, g + 0.018 * k], 0.021 * k, 0.027 * k),
      0.016,
    )
  }
  c.add(egg([-0.092 * k, 0, g - 0.012 * k], [0.05 * k, 0.088 * k, 0.05 * k]), 0.03).add(
    egg([-0.108 * k, 0, g - 0.075 * k], [0.032 * k, 0.062 * k, 0.05 * k]),
    0.03,
  )
  c.cut(egg([-0.03 * k, 0, g + 0.05 * k], [0.072 * k, 0.056 * k, 0.055 * k]), 0.012)
  return all(f, c, g - 0.16 * k, g + 0.09 * k, 0.13 * k, 0.0105, 0.17)
}
export const tie = (f: Frame, base: Field, low: number): Cloth => {
  const k = f.chest / 1.19
  const z1 = f.neck - 0.004 * k
  const c = new Clay().add(
    patch(base, 0.0085, 0.005, (y, z) => {
      const t = clamp((z1 - z) / (z1 - low))
      return (
        max(
          abs(y) - mix(0.0125, 0.0275, t ** 0.8) * k * (z < low + 0.028 * k ? clamp((z - low) / (0.028 * k)) : 1),
          z - z1,
          low - z,
        ) * 0.8
      )
    }),
  )
  const x = front(base, 0, z1 - 0.004 * k)
  c.add(bone([x + 0.009, 0, z1 + 0.006 * k], [x + 0.0115, 0, z1 - 0.017 * k], 0.0165 * k, 0.0115 * k), 0.003)
  return all(f, c, low - 0.02, z1 + 0.04, 0.05, 0.0072, 0.24)
}
/** Wound once round the neck, with an end down the front. */
export const scarf = (f: Frame, base: Field): Cloth => {
  const k = f.chest / 1.19
  const w = (f.sort === 'he' ? 0.076 : 0.067) * k
  const c = new Clay()
  c.add(ring([0.004, 0, f.neck + 0.026 * k], w, 0.0245 * k, [0.1, 0.22, 0], 1.25)).add(
    ring([0.012, 0.004, f.neck + 0.002 * k], w * 1.12, 0.021 * k, [-0.12, 0.3, 0], 1.2),
    0.008,
  )
  c.add(
    patch(
      base,
      0.0165 * k,
      0.014 * k,
      (y, z) => max(abs(y - 0.036 * k) - (0.03 + 0.004 * sin(z * 40)) * k, z - f.neck, f.waist + 0.035 * k - z) * 0.9,
    ),
    0.014,
  )
  c.add(
    patch(
      base,
      0.0125 * k,
      0.012 * k,
      (y, z) => max(abs(y + 0.018 * k) - 0.027 * k, z - f.neck, f.chest - 0.03 * k - z) * 0.9,
    ),
    0.008,
  )
  c.push((x, y, z) => 0.0016 * sin((y * 0.9 + z * 0.35 + x * 0.6) * 330))
  return all(f, c, f.waist, f.neck + 0.09, 0.15, 0.0105, 0.25)
}
/** Over what they have on: a bib, a skirt of it down to the knees, and a string round the waist. */
export const apron = (f: Frame, base: Field, skirts: boolean) => {
  const k = f.chest / 1.19
  const T = trunk(f).field
  const under: Field = (x, y, z) => min(base(x, y, z), T(x, y, z) - 0.01)
  const low = f.knee + 0.07 * k
  const bib = new Clay().add(
    patch(
      under,
      0.0085,
      0.005,
      (y, z) =>
        max(
          abs(y) - mix(0.118, 0.074, step(f.waist + 0.03 * k, f.chest + 0.05 * k, z)) * k,
          z - f.chest - 0.07 * k,
          f.waist - 0.03 * k - z,
        ) * 0.9,
    ),
  )
  for (const s of [1, -1]) {
    bib.add((x, y, z) => {
      const e = under(x, y, z) - 0.0075
      return (
        max(
          max(e, -e - 0.012),
          abs(y - s * mix(0.044, 0.068, step(-0.02, 0.09, x)) * k) - 0.011 * k,
          f.chest + (x > 0 ? 0.05 : 0.09) * k - z,
        ) * 0.9
      )
    }, 0.002)
  }
  const out = skirts ? 0.05 : 0.014
  const [bx, by] = f.belly
  const [sx, sy] = f.seat
  const sheet: Field = (x, y, z) => {
    const h = step(f.waist, f.hip - 0.02, z)
    const q = clamp((f.hip - z) / (f.hip - low))
    const a = mix(bx, sx * 1.12, h) + 0.022 + out * (0.45 + q) + 0.02 * q
    const b = mix(by, sy * 1.02, h) + 0.022 + out * (0.4 + q) + 0.016 * q
    const e = sqrt((x / a) ** 2 + (y / b) ** 2)
    return (e - 1) * min(a, b) * 0.9 - 0.004 * q * sin(y * 62)
  }
  const lowPart = new Clay().add((x, y, z) => {
    const d = sheet(x, y, z)
    return (
      meet(
        meet(
          max(d, -d - 0.013),
          max(abs(y) - mix(0.124, 0.15, clamp((f.waist - z) / (f.waist - low))) * k, z - f.waist + 0.008, low - z),
          0.004,
        ),
        -x + 0.004,
        0.004,
      ) * 0.9
    )
  })
  return {
    bib: all(f, bib, f.waist - 0.06, f.neck + 0.09, 0.15, 0.0115),
    low: all(f, lowPart, low - 0.03, f.waist + 0.02, 0.2, 0.0125, 0.27),
    band: band(f, under, 0.0065, f.waist - 0.006 * k, 0.0115 * k, 0.006),
    pocket: pocket(f, sheet, 0.0, 0, f.hip - 0.02 * k, 0.082 * k, 0.05 * k),
  }
}
/** On the back, or at the side. */
export const pack = (
  f: Frame,
  kind: 'pack' | 'side',
  base: Field,
): Array<{
  slot?: 'white' | undefined
  tone?: number | [number, number, number] | undefined
  stuff: 'cotton' | 'leather' | 'metal'
  cloth: Cloth
  small?: boolean | undefined
}> => {
  const k = f.chest / 1.19
  const strap_ = (w: (x: number, y: number, z: number) => number): Cloth =>
    all(
      f,
      new Clay().add((x, y, z) => {
        const e = base(x, y, z) - 0.008
        return max(max(e, -e - 0.014), w(x, y, z)) * 0.85
      }),
      f.hip - 0.06,
      f.neck + 0.09,
      0.24,
      0.0105,
      0.24,
    )
  if (kind === 'pack') {
    const back = front(base, 0, f.chest, -0.4, 1)
    const c = new Clay()
      .add(box([back - 0.05 * k, 0, f.chest - 0.035 * k], [0.046 * k, 0.098 * k, 0.135 * k], 0.036 * k))
      .add(box([back - 0.094 * k, 0, f.chest - 0.085 * k], [0.02 * k, 0.07 * k, 0.062 * k], 0.018 * k), 0.012)
    const m = new Clay()
    for (const s of [1, -1]) {
      m.add((x, y, z) => {
        const e = base(x, y, z) - 0.0085
        return (
          max(
            max(e, -e - 0.014),
            abs(y - s * mix(0.082, 0.1, step(f.neck, f.waist, z)) * k) - 0.017 * k,
            f.waist + 0.05 * k - z,
          ) * 0.85
        )
      }, 0)
    }
    return [
      { stuff: 'cotton', cloth: all(f, c, f.waist - 0.03, f.neck + 0.03, 0.12, 0.0135, 0.3) },
      { stuff: 'cotton', tone: 0.6, cloth: all(f, m, f.waist, f.neck + 0.08, 0.15, 0.0105, 0.22) },
    ]
  }
  const y0 = -(f.seat[1] + 0.052 * k)
  const c = new Clay()
    .add(box([0.0, y0, f.hip + 0.02 * k], [0.1 * k, 0.03 * k, 0.076 * k], 0.018 * k))
    .add(box([0.0, y0 - 0.008 * k, f.hip + 0.05 * k], [0.104 * k, 0.03 * k, 0.05 * k], 0.016 * k), 0.003)
  return [
    {
      stuff: 'leather',
      cloth: { clay: c, from: [-0.15, y0 - 0.06, f.hip - 0.09], to: [0.15, y0 + 0.06, f.hip + 0.14], cell: 0.0115 },
    },
    {
      stuff: 'leather',
      tone: 0.6,
      cloth: strap_((_x, y, z) => {
        const t = (f.neck - z) / (f.neck - f.hip)
        return max(abs(y - mix(0.085, -0.15, t) * k) * 0.72 - 0.0125 * k, f.hip + 0.05 * k - z)
      }),
    },
  ]
}
