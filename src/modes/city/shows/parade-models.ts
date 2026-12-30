import { must } from '../../../core/must'
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three'
import { TAU } from './strokes'
import { smooth } from './bits'
import { paint } from '../render/kit'
import { box, merge, slab } from '../render/models'

/*
 * What the parade is made of. The big balloons are surfaces worked out point by point (`surface`), so that they are round, have seams and bulge between them,
 * and carry smooth normals; everything else is a few boxes and cylinders. x is forward, z is up, a metre is 0.2.
 */
export type V3 = [number, number, number]
const { sin, cos, sqrt, abs, pow, exp, max, min, PI } = Math

/** A grid surface: `f` says where (u along, v round, both 0 to 1) and `ink` how it is painted. A row that closes to a point becomes one vertex. */
export const surface = (
  nu: number,
  nv: number,
  f: (u: number, v: number, o: Vector3) => void,
  ink: string | ((u: number, v: number, c: Color, p: Vector3) => void),
  glow = 0,
  wrapU = false,
  wrapV = true,
) => {
  const rows = wrapU ? nu : nu + 1
  const cols = wrapV ? nv : nv + 1
  const [pos, col]: [Array<number>, Array<number>] = [[], []]
  const id = new Int32Array(rows * cols)
  const [p, q, c] = [new Vector3(), new Vector3(), new Color(typeof ink === 'string' ? ink : '#fff')]
  const flat = typeof ink === 'string' ? c.clone() : null
  for (let i = 0; i < rows; i++) {
    const u = i / nu
    f(u, 0, p)
    f(u, 0.5, q)
    const pole = wrapV && !wrapU && p.distanceToSquared(q) < 1e-9
    for (let j = 0; j < cols; j++) {
      if (pole && j !== 0) {
        id[i * cols + j] = id[i * cols]!
        continue
      }
      f(u, j / nv, p)
      id[i * cols + j] = pos.length / 3
      pos.push(p.x, p.y, p.z)
      if (flat) {
        c.copy(flat)
      } else if (typeof ink !== 'string') {
        ink(u, j / nv, c, p)
      }
      col.push(c.r, c.g, c.b, glow)
    }
  }
  const index: Array<number> = []
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const [a, b, e, d] = [
        id[i * cols + j]!,
        id[i * cols + ((j + 1) % cols)]!,
        id[((i + 1) % rows) * cols + j]!,
        id[((i + 1) % rows) * cols + ((j + 1) % cols)]!,
      ]
      if (a !== b && b !== e && a !== e) {
        index.push(a, b, e)
      }
      if (b !== d && d !== e && b !== e) {
        index.push(b, d, e)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('paint', new BufferAttribute(new Float32Array(col), 4))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

interface BlobHow {
  /** Rows of grid; more is rounder. */
  n?: number
  /** Seams: this many gores meet at both ends (on the x axis). `depth`: how far they pinch. */
  seams?: number
  depth?: number
  q?: Quaternion
  glow?: number
  /** Square it up: 2 is an ellipsoid, 6 is nearly a box. */
  box?: number
  /** What is below the middle is squashed this much (a dome). */
  below?: number
  /** A shade for every direction, on top of the seams. */
  fn?: (dx: number, dy: number, dz: number) => number
  /** Paint this far toward `to` by direction. */
  mix?: (dx: number, dy: number, dz: number, x: number, y: number, z: number) => number
  to?: string
}
/** A bulging, seamed, soft thing: an ellipsoid with half-axes `r` at `at`. */
export const blob = (r: V3, at: V3, color: string, o: BlobHow = {}) => {
  const n = o.n ?? 26
  const k = o.seams ?? 0
  const depth = o.depth ?? 0.05
  const [A, B] = [new Color(color), new Color(o.to ?? color)]
  const groove = (th: number, ph: number) => {
    if (k === 0) {
      return 0
    }
    const t = (ph * k) / TAU
    const d = (abs(t - Math.round(t)) / k) * TAU
    return exp(-((d / (0.2 * (TAU / k))) ** 2)) * smooth(0.05, 0.5, sin(th))
  }
  const dir = (u: number, v: number) => {
    const [th, ph] = [PI * u, TAU * v]
    return [cos(th), sin(th) * cos(ph), sin(th) * sin(ph), th, ph] as const
  }
  const f = (u: number, v: number, p: Vector3) => {
    const d = dir(u, v)
    let [dx, dy, dz] = d
    const [th, ph] = [d[3], d[4]]
    const box = o.box ?? 0
    if (box !== 0) {
      const m = pow(abs(dx) ** box + abs(dy) ** box + abs(dz) ** box, 1 / box)
      dx /= m
      dy /= m
      dz /= m
    }
    const m = (1 - depth * groove(th, ph)) * (o.fn ? o.fn(dx, dy, dz) : 1)
    p.set(dx * m * r[0], dy * m * r[1], dz * m * r[2] * (o.below !== undefined && dz < 0 ? o.below : 1))
    if (o.q) {
      p.applyQuaternion(o.q)
    }
    p.x += at[0]
    p.y += at[1]
    p.z += at[2]
  }
  return surface(
    n,
    n * 2,
    f,
    (u, v, c, p) => {
      const [dx, dy, dz, th, ph] = dir(u, v)
      c.copy(A)
      if (o.mix) {
        c.lerp(B, o.mix(dx, dy, dz, p.x, p.y, p.z))
      }
      // The seams are printed a little darker.
      c.multiplyScalar(1 - 0.28 * groove(th, ph))
    },
    o.glow ?? 0,
  )
}
const X = new Vector3(1, 0, 0)
/** Turns x to point from `a` to `b`. */
const aim = (a: V3, b: V3) =>
  new Quaternion().setFromUnitVectors(X, new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize())
const tilt = (y: number, z = 0, x = 0) =>
  new Quaternion()
    .setFromAxisAngle(new Vector3(0, 1, 0), y)
    .premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), z))
    .multiply(new Quaternion().setFromAxisAngle(X, x))
/** A spindle between two points: an arm, a leg. */
const between = (a: V3, b: V3, ra: number, rb: number, color: string, o: BlobHow = {}) => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const k = (rb - ra) / (ra + rb)
  return blob(
    [len / 2 + (ra + rb) * 0.25, (ra + rb) / 2, (ra + rb) / 2],
    [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    color,
    { depth: 0, ...o, q: aim(a, b), fn: (dx) => 1 + k * dx * 0.8 },
  )
}
/** A body of revolution along x, from `x0` to `x1`: `profile(u)` is its radius. `groove` cuts `lobes` flutes into it, twisting `twist` turns over its length. */
const spin = (
  x0: number,
  x1: number,
  profile: (u: number) => number,
  ink: string | ((u: number, v: number, c: Color) => void),
  o: {
    n?: number
    lobes?: number
    twist?: number
    cut?: (u: number) => number
    y?: number
    z?: number
    sy?: number
    sz?: number
    glow?: number
  } = {},
) => {
  const lobes = o.lobes ?? 0
  const flute = (u: number, ph: number) =>
    lobes !== 0 ? (o.cut?.(u) ?? 0) * pow(max(0, cos(lobes * (ph - (o.twist ?? 0) * TAU * u))), 1.6) : 0
  return surface(
    o.n ?? 90,
    56,
    (u, v, p) => {
      const ph = TAU * v
      const rad = profile(u) * (1 - flute(u, ph))
      p.set(x0 + (x1 - x0) * u, rad * cos(ph) * (o.sy ?? 1) + (o.y ?? 0), rad * sin(ph) * (o.sz ?? 1) + (o.z ?? 0))
    },
    typeof ink === 'string' ? ink : (u, v, c) => ink(u, v, c),
    o.glow ?? 0,
  )
}
/** A tube round a curve: a spring, a smile. */
export const ribbon = (
  path: (u: number, o: Vector3) => void,
  wire: number | ((u: number) => number),
  color: string | ((u: number, v: number, c: Color) => void),
  o: { n?: number; nv?: number; glow?: number } = {},
) => {
  const [a, b, t] = [new Vector3(), new Vector3(), new Vector3()]
  const [e1, e2] = [new Vector3(), new Vector3()]
  const up = new Vector3(0, 0, 1)
  return surface(
    o.n ?? 60,
    o.nv ?? 12,
    (u, v, p) => {
      path(u, a)
      path(min(1, u + 0.002), b)
      path(max(0, u - 0.002), t)
      t.copy(b).sub(t).normalize()
      e1.copy(up).cross(t)
      if (e1.lengthSq() < 1e-6) {
        e1.set(0, 1, 0)
      }
      e1.normalize()
      e2.copy(t).cross(e1).normalize()
      const w = typeof wire === 'number' ? wire : wire(u)
      p.copy(a)
        .addScaledVector(e1, cos(TAU * v) * w)
        .addScaledVector(e2, sin(TAU * v) * w)
    },
    color,
    o.glow ?? 0,
  )
}
/** A rounded block (half sizes). */
const puff = (r: V3, at: V3, color: string, o: BlobHow = {}) => blob(r, at, color, { box: 5, depth: 0, n: 22, ...o })
const eye = (at: V3, r: number, look: V3 = [1, 0, 0], white = '#ffffff', iris = '#241b1a') => {
  const l = new Vector3(...look).normalize()
  const q = new Quaternion().setFromUnitVectors(X, l)
  const off = (d: number, a = 0, b = 0): V3 => {
    const v = new Vector3(d, a, b).applyQuaternion(q)
    return [at[0] + v.x, at[1] + v.y, at[2] + v.z]
  }
  return [
    blob([r * 0.7, r, r * 1.1], at, white, { n: 16, q }),
    blob([r * 0.32, r * 0.6, r * 0.72], off(r * 0.56, 0, -r * 0.05), iris, { n: 14, q }),
    blob([r * 0.1, r * 0.2, r * 0.22], off(r * 0.76, r * 0.16, r * 0.3), '#ffffff', { n: 8, q, glow: 0.4 }),
  ]
}

export interface Floater {
  geo: BufferGeometry
  /** How long it is (x) and how high its underside is below its middle. */
  length: number
  low: number
  /** Where the ropes tie on, on its underside. */
  tie: Array<V3>
}
/** Finds places on the underside for ropes: `n` of them, half on each side. */
const undersides = (g: BufferGeometry, n: number): Array<V3> => {
  const p = g.getAttribute('position')
  g.computeBoundingBox()
  const bb = must(g.boundingBox, 'boundingBox')
  const out: Array<V3> = []
  const wide = min(1.1, (bb.max.y - bb.min.y) * 0.26)
  for (let s = 0; s < n; s++) {
    const side = s % 2 !== 0 ? 1 : -1
    const i = s >> 1
    const x = bb.min.x + (bb.max.x - bb.min.x) * (0.1 + (0.8 * (i + 0.5)) / Math.ceil(n / 2))
    let best: V3 | null = null
    for (const [dy, dx] of [
      [0.12, 0.34],
      [0.2, 0.5],
      [0.3, 0.8],
    ] as const) {
      let low = Infinity
      for (let k = 0; k < p.count; k++) {
        const [vx, vy, vz] = [p.getX(k), p.getY(k), p.getZ(k)]
        if (abs(vx - x) < dx && abs(vy - side * wide) < dy + wide * 0.3 && vz < low) {
          low = vz
          best = [vx, vy, vz]
        }
      }
      if (best) {
        break
      }
    }
    out.push(best ?? [x, side * wide, bb.min.z])
  }
  return out
}
/** In three steps, so that no picture waits for all of it. */
const finish =
  (parts: Array<BufferGeometry>, scale: number, ties = 9) =>
  (): (() => Floater) => {
    const g = merge(parts)
    g.computeBoundingBox()
    const bb = must(g.boundingBox, 'boundingBox')
    const mid = [(bb.min.x + bb.max.x) / 2, 0, (bb.min.z + bb.max.z) / 2]
    g.translate(-mid[0]!, 0, -mid[2]!)
    g.scale(scale, scale, scale)
    g.computeBoundingBox()
    g.computeBoundingSphere()
    return () => ({
      geo: g,
      length: (bb.max.x - bb.min.x) * scale,
      low: -must(g.boundingBox, 'boundingBox').min.z,
      tie: undersides(g, ties),
    })
  }

// ---------------------------------------------------------------- the balloons

const STEEL = '#c5ced8'
/** A ball-nose end mill, smiling: steel shank, gold flutes. */
const endMill = () => {
  const R = 0.66
  const neck = 0.43
  const profile = (u: number) => {
    const back = 0.04
    if (u < back) {
      return 0.5 * sqrt(1 - ((back - u) / back) ** 2) + 0.06
    }
    if (u < neck) {
      return 0.58 + 0.015 * sin(u * 60)
    }
    if (u < neck + 0.1) {
      return 0.58 + (R - 0.58) * smooth(0, 1, (u - neck) / 0.1)
    }
    if (u < 0.82) {
      return R
    }
    return R * sqrt(max(0, 1 - ((u - 0.82) / 0.18) ** 2))
  }
  const gold = new Color('#f0b02e')
  const steel = new Color(STEEL)
  const dark = new Color('#8f9aa7')
  const body = spin(
    -2.3,
    2.3,
    profile,
    (u, _v, c) => {
      const flutes = smooth(0.47, 0.55, u)
      c.copy(steel).lerp(dark, smooth(neck - 0.02, neck + 0.02, u) * (1 - flutes))
      c.lerp(gold, flutes)
      // A ring where the shank is held.
      c.multiplyScalar(1 - 0.35 * exp(-(((u - 0.2) / 0.012) ** 2)))
    },
    { lobes: 4, twist: 0.6, cut: (u) => 0.3 * smooth(0.5, 0.58, u) * (1 - smooth(0.76, 0.84, u)) },
  )
  const nose = 2.3
  const eyes = [1, -1].flatMap((s) => eye([nose - 0.62, s * 0.3, 0.2], 0.2, [1, s * 0.18, 0.1]))
  const smile = ribbon(
    (u, o) => {
      const a = (u - 0.5) * 1.5
      o.set(nose - 0.4 + 0.05 * cos(a * 2), sin(a) * 0.27, -0.16 - 0.11 * cos(a) * 0.0 + 0.1 * (1 - cos(a)))
    },
    0.04,
    '#3a1c1c',
    { n: 24, nv: 8 },
  )
  const cheeks = [1, -1].map((s) =>
    blob([0.04, 0.1, 0.07], [nose - 0.5, s * 0.46, -0.08], '#ff8f80', { n: 10, q: tilt(0, s * 0.5) }),
  )
  return finish([body, ...eyes, smile, ...cheeks], 0.97)
}

/** A rubber duck in a hard hat. */
const duck = () => {
  const Y = '#ffd21e'
  const Y2 = '#f5b800'
  const O = '#ff7a1a'
  const body = blob([1.78, 1.18, 1.04], [0, 0, 0], Y, {
    seams: 6,
    depth: 0.045,
    mix: (_dx, _dy, dz) => smooth(-0.1, -0.9, dz) * 0.35,
    to: Y2,
  })
  const tail = blob([0.72, 0.42, 0.34], [-1.82, 0, 0.58], Y, { q: tilt(-0.65), n: 20 })
  const chest = blob([0.8, 0.82, 0.8], [1.02, 0, 0.62], Y, { n: 22 })
  const head = blob([0.84, 0.8, 0.8], [1.4, 0, 1.28], Y, { seams: 6, depth: 0.04 })
  const beak = blob([0.52, 0.5, 0.12], [2.08, 0, 1.2], O, { n: 18, box: 3, fn: (dx) => 1 - 0.18 * max(0, dx) })
  const lip = blob([0.44, 0.42, 0.09], [2.04, 0, 1.08], '#ee6a10', { n: 16, box: 3 })
  const wings = [1, -1].map((s) =>
    blob([1.0, 0.2, 0.58], [-0.2, s * 1.04, 0.15], Y2, { q: tilt(-0.12, s * -0.1), n: 20 }),
  )
  const eyes = [1, -1].flatMap((s) => eye([1.82, s * 0.52, 1.46], 0.2, [1, s * 0.6, 0]))
  const cheeks = [1, -1].map((s) => blob([0.06, 0.16, 0.1], [1.9, s * 0.62, 1.1], '#ff9a78', { n: 10 }))
  // The hard hat: a dome, a brim that comes forward, a ridge and a lamp.
  const hat = '#f6f2e8'
  const dome = blob([0.8, 0.78, 0.64], [1.38, 0, 1.7], hat, { below: 0.18, n: 26, seams: 4, depth: 0.03 })
  const brim = blob([0.98, 0.95, 0.07], [1.38, 0, 1.7], hat, { n: 22 })
  const peak = blob([0.5, 0.58, 0.06], [1.92, 0, 1.7], hat, { n: 16, q: tilt(0.1), fn: (dx) => 1 - 0.2 * max(0, -dx) })
  const ridge = blob([0.74, 0.13, 0.12], [1.34, 0, 2.3], '#e5392c', { n: 18, q: tilt(0.06) })
  const lamp = blob([0.1, 0.2, 0.14], [2.04, 0, 1.96], '#fff6c8', { n: 12, glow: 1.2 })
  return finish([body, tail, chest, head, beak, lip, ...wings, ...eyes, ...cheeks, dome, brim, peak, ridge, lamp], 0.9)
}

/** A dachshund: one long smooth body with soft lobes between pinched seams, like a spring that has been blown up. */
const dachshund = () => {
  const BR = '#b0592b'
  const TAN = '#e2a766'
  const [x0, x1, lobes] = [-1.95, 1.0, 6]
  const tan = new Color(TAN)
  const body = spin(
    x0,
    x1,
    (u) => 0.66 * (1 - 0.13 * (1 - abs(sin(PI * lobes * u)) ** 0.6)) * sqrt(max(0, 1 - abs(2 * u - 1) ** 7)),
    (u, v, c) => {
      c.set(BR).lerp(tan, smooth(0.0, 0.7, -sin(TAU * v)) * 0.9)
      const pinch = 1 - abs(sin(PI * lobes * u))
      const d = abs(((v * 6 + 0.5) % 1) - 0.5)
      c.multiplyScalar(1 - 0.3 * pinch ** 8 - 0.2 * exp(-((d / 0.05) ** 2)))
    },
    { n: 120, z: 0.12, sz: 0.96 },
  )
  const neck = blob([0.7, 0.6, 0.58], [1.15, 0, 0.5], BR, { n: 22 })
  const skull = blob([0.76, 0.68, 0.66], [1.78, 0, 0.84], BR, { n: 26, seams: 6, depth: 0.04 })
  const snout = blob([0.78, 0.38, 0.34], [2.42, 0, 0.62], BR, { n: 22, seams: 4, depth: 0.03 })
  const jaw = blob([0.62, 0.3, 0.17], [2.4, 0, 0.36], TAN, { n: 16 })
  const nose = blob([0.2, 0.26, 0.19], [3.12, 0, 0.74], '#1b1618', { n: 14, glow: 0.15 })
  const tongue = blob([0.15, 0.13, 0.05], [2.78, 0, 0.26], '#ff7f93', { n: 10, q: tilt(0.25) })
  const ears = [1, -1].map((s) =>
    blob([0.24, 0.15, 0.7], [1.66, s * 0.7, 0.42], '#7d3d1c', {
      n: 20,
      seams: 4,
      depth: 0.04,
      q: tilt(0, 0, s * 0.22),
    }),
  )
  const eyes = [1, -1].flatMap((s) => eye([2.2, s * 0.36, 1.12], 0.27, [1, s * 0.5, 0.05], '#ffffff', '#3a2218'))
  const brows = [1, -1].map((s) =>
    blob([0.09, 0.16, 0.06], [2.18, s * 0.38, 1.42], '#7d3d1c', { n: 10, q: tilt(0, s * 0.3) }),
  )
  const cheeks = [1, -1].map((s) => blob([0.06, 0.15, 0.1], [2.56, s * 0.52, 0.52], '#ff9a78', { n: 10 }))
  const legs = (
    [
      [0.75, 1],
      [0.75, -1],
      [-1.5, 1],
      [-1.5, -1],
    ] as const
  ).flatMap(([x, sd]) => [
    blob([0.27, 0.27, 0.4], [x, sd * 0.36, -0.58], BR, { n: 16, seams: 4, depth: 0.04 }),
    blob([0.34, 0.24, 0.16], [x + 0.12, sd * 0.36, -0.9], TAN, { n: 14 }),
  ])
  const tail = between([-1.95, 0, 0.3], [-2.55, 0, 1.05], 0.22, 0.1, BR, { n: 16, seams: 4, depth: 0.04 })
  const collar = surface(
    30,
    20,
    (u, v, p) => {
      const a = TAU * v
      const t = TAU * u
      const r = 0.66 + 0.07 * cos(t)
      p.set(1.38 + 0.07 * sin(t), cos(a) * r, sin(a) * r * 0.92 + 0.5)
    },
    '#e0302d',
    0,
    true,
  )
  const tag = blob([0.04, 0.14, 0.14], [1.52, 0, -0.1], '#f4c542', { n: 12, glow: 0.2 })
  return finish(
    [body, neck, skull, snout, jaw, nose, tongue, ...ears, ...eyes, ...brows, ...cheeks, ...legs, tail, collar, tag],
    0.9,
  )
}

/** A vernier caliper with eyes and a long nose of a beam, holding a gauge pin in its jaws. */
const caliper = () => {
  const S = '#d3dae3'
  const RED = '#e8392f'
  const beam = puff([2.6, 0.23, 0.34], [-0.1, 0, 0], S, { n: 30, box: 6 })
  // Its scale: lines that lie on the skin, over the edge and down both sides.
  const scale = Array.from({ length: 42 }, (_, i) => i).flatMap((i) =>
    [1, -1].map((side) =>
      ribbon(
        (u, o) => {
          const a = 0.35 + u * (i % 5 !== 0 ? 0.75 : 1.2)
          o.set(-2.3 + i * 0.105, side * 0.232 * Math.cos(a) ** 0.333, 0.342 * Math.sin(a) ** 0.333)
        },
        i % 5 !== 0 ? 0.009 : 0.013,
        '#2c3440',
        { n: 9, nv: 5 },
      ),
    ),
  )
  const fixed = [
    puff([0.26, 0.25, 1.15], [-2.45, 0, -0.95], S, { box: 5 }),
    puff([0.5, 0.21, 0.15], [-2.0, 0, -2.02], S, { box: 5 }),
    puff([0.16, 0.19, 0.4], [-2.52, 0, 0.7], S, { box: 5, q: tilt(0.3) }),
  ]
  const slider = [
    puff([0.62, 0.5, 0.8], [-0.55, 0, 0.2], RED, { n: 24, box: 4.5 }),
    puff([0.26, 0.25, 1.15], [-0.75, 0, -1.0], S, { box: 5 }),
    puff([0.5, 0.21, 0.15], [-1.2, 0, -2.07], S, { box: 5 }),
  ]
  const screw = blob([0.2, 0.2, 0.17], [-0.4, 0.22, 1.08], '#2b2f36', { n: 14 })
  const pin = blob([0.54, 0.54, 0.72], [-1.6, 0, -1.1], '#f2c14e', { n: 20 })
  const eyes = [1, -1].flatMap((s) => eye([0.06, s * 0.26, 0.7], 0.22, [1, s * 0.12, 0.05]))
  const smile = ribbon(
    (u, o) => {
      const a = (u - 0.5) * 2
      o.set(0.1, a * 0.3, 0.4 + 0.13 * a * a)
    },
    0.04,
    '#3a1c1c',
    { n: 24, nv: 8 },
  )
  const cheeks = [1, -1].map((s) => blob([0.04, 0.1, 0.07], [0.09, s * 0.43, 0.5], '#ff8f80', { n: 10 }))
  return finish([beam, ...scale, ...fixed, ...slider, screw, pin, ...eyes, smile, ...cheeks], 0.97)
}

/** A friendly robot arm, blown up: fat seamed segments, a round hand with a face, a flower on its antenna. */
const robot = () => {
  const O = '#ff7f1f'
  const D = '#3d4b66'
  const L = '#d9dde3'
  const base = blob([1.05, 1.05, 0.5], [-1.7, 0, -1.25], D, { n: 24, seams: 8, depth: 0.05, below: 0.7 })
  const rim = blob([1.12, 1.12, 0.1], [-1.7, 0, -1.0], O, { n: 24 })
  const shoulder = blob([0.66, 0.66, 0.66], [-1.7, 0, -0.62], D, { n: 22, seams: 6, depth: 0.05 })
  const upper = between([-1.7, 0, -0.62], [-0.45, 0, 0.62], 0.5, 0.46, O, { n: 22, seams: 6, depth: 0.05 })
  const elbow = blob([0.62, 0.62, 0.62], [-0.42, 0, 0.66], D, { n: 22, seams: 6, depth: 0.05 })
  const fore = between([-0.42, 0, 0.66], [0.95, 0, 0.2], 0.46, 0.42, O, { n: 22, seams: 6, depth: 0.05 })
  const wrist = blob([0.5, 0.5, 0.5], [1.0, 0, 0.19], D, { n: 20, seams: 6, depth: 0.05 })
  const hand = blob([0.92, 0.88, 0.8], [1.78, 0, 0.2], O, { n: 28, seams: 6, depth: 0.04, box: 2.6 })
  const face = blob([0.2, 0.7, 0.58], [2.44, 0, 0.2], '#1d2638', { n: 20, box: 2.6 })
  const eyes = [1, -1].flatMap((s) => eye([2.62, s * 0.28, 0.36], 0.24, [1, s * 0.15, 0], '#f4ffff', '#2c9fc0'))
  const smile = ribbon(
    (u, o) => {
      const a = (u - 0.5) * 2
      o.set(2.62, a * 0.3, -0.04 + 0.14 * a * a)
    },
    0.04,
    '#7ff0ff',
    { n: 24, nv: 8, glow: 1.4 },
  )
  const cheeks = [1, -1].map((s) => blob([0.05, 0.1, 0.07], [2.6, s * 0.46, 0.08], '#ff8fa0', { n: 10 }))
  const ears = [1, -1].map((s) => blob([0.2, 0.18, 0.34], [1.78, s * 0.92, 0.2], D, { n: 16, seams: 4, depth: 0.04 }))
  const mast = between([1.78, 0, 0.86], [1.78, 0, 1.5], 0.09, 0.07, L, { n: 12 })
  const flower = [0, 1, 2, 3, 4, 5].map((i) =>
    blob([0.12, 0.24, 0.32], [1.78, sin(i * 1.047) * 0.34, 1.74 + cos(i * 1.047) * 0.34], '#ff7fb0', {
      n: 14,
      q: tilt(0, 0, i * 1.047),
    }),
  )
  const heart = blob([0.2, 0.2, 0.2], [1.78, 0, 1.74], '#ffd23f', { n: 14 })
  return finish(
    [
      base,
      rim,
      shoulder,
      upper,
      elbow,
      fore,
      wrist,
      hand,
      face,
      ...eyes,
      smile,
      ...cheeks,
      ...ears,
      mast,
      ...flower,
      heart,
    ],
    0.97,
  )
}

/** A hex nut with a face: the hole is its mouth. */
const nut = () => {
  const T = 1.55
  const R = 1.62
  const hole = 0.66
  const p = 3.2
  const sg = (x: number, e: number) => Math.sign(x) * pow(abs(x), e)
  const hexa = (a: number) => {
    const x = ((((a - PI / 2) % (PI / 3)) + PI / 3) % (PI / 3)) - PI / 6
    return 0.2 + (0.8 * (cos(PI / 6) / cos(x))) / 1.0
  }
  const BLUE = '#3f9bff'
  const body = surface(
    40,
    72,
    (u, v, o) => {
      const [t, a] = [TAU * u, TAU * v]
      const rr = R * hexa(a)
      const [rc, w, h] = [(rr + hole) / 2, (rr - hole) / 2, T / 2]
      const r = rc + w * sg(cos(t), 2 / p)
      o.set(h * sg(sin(t), 2 / p), cos(a) * r, sin(a) * r)
    },
    (u, _v, c) => {
      const t = TAU * u
      c.set(BLUE)
      // Inside the hole it is dark; the front face is a little lighter.
      c.lerp(new Color('#1f2b3a'), smooth(-0.2, -0.75, cos(t)))
      c.lerp(new Color('#7cc0ff'), 0.25 * smooth(0.6, 0.95, sin(t)))
    },
    0,
    true,
  )
  const fx = T / 2 + 0.02
  const eyes = [1, -1].flatMap((s) => eye([fx, s * 0.66, 0.95], 0.26, [1, s * 0.05, 0], '#ffffff', '#241b1a'))
  const brows = [1, -1].map((s) =>
    blob([0.04, 0.2, 0.06], [fx, s * 0.7, 1.32], '#1d3a66', { n: 10, q: tilt(0, s * -0.0, s * 0.25) }),
  )
  const cheeks = [1, -1].map((s) => blob([0.04, 0.17, 0.1], [fx - 0.02, s * 1.0, -0.15], '#ff9a9a', { n: 10 }))
  const lip = surface(
    40,
    14,
    (u, v, o) => {
      const a = TAU * u
      const b = TAU * v
      const r = hole + 0.02 + 0.045 * cos(b)
      o.set(fx - 0.04 + 0.045 * sin(b), cos(a) * r, sin(a) * r)
    },
    '#e8f2ff',
    0,
    true,
  )
  return finish([body, ...eyes, ...brows, ...cheeks, lip], 0.98)
}

export const BALLOONS = [endMill, duck, dachshund, caliper, robot, nut]
export const BALLOON_NAMES = [
  'The end mill',
  'The duck',
  'The dachshund',
  'The caliper',
  'The robot arm',
  'The hex nut',
]

// ---------------------------------------------------------------- what people carry (in metres, in the frame of a person standing, 1.8 tall)

const BRASS = '#e2b13c'
const cyl = (
  r0: number,
  r1: number,
  h: number,
  color: string,
  at: V3,
  o: { rot?: 'x' | 'y' | 'z'; n?: number; glow?: number } = {},
) => {
  const g = new CylinderGeometry(r1, r0, h, o.n ?? 14)
  if (o.rot === 'x') {
    g.rotateZ(PI / 2)
  } else if (o.rot !== 'y') {
    g.rotateX(PI / 2)
  }
  return paint(g.translate(...at), color, o.glow ?? 0)
}
const ring = (r: number, t: number, color: string, at: V3, axis: 'x' | 'y' | 'z' = 'z') => {
  const g = new TorusGeometry(r, t, 10, 36)
  if (axis === 'x') {
    g.rotateY(PI / 2)
  } else if (axis === 'y') {
    g.rotateX(PI / 2)
  }
  return paint(g.translate(...at), color)
}
/** A tall shako with a plume. `color` white takes whatever the instance has. */
export const shako = (tall = 1) =>
  merge([
    cyl(0.115, 0.108, 0.3 * tall, '#ffffff', [0.0, 0, 0.15 * tall], { n: 16 }),
    ring(0.113, 0.012, '#f2c94c', [0, 0, 0.03]),
    ring(0.109, 0.01, '#f2c94c', [0, 0, 0.26 * tall]),
    cyl(0.14, 0.14, 0.012, '#1c1c22', [0.1, 0, 0.012], { n: 14 }),
    blob([0.045, 0.045, 0.16], [0.0, 0, 0.4 * tall], '#fff7f0', { n: 10 }),
    blob([0.03, 0.03, 0.03], [0.1, 0, 0.12], '#f2c94c', { n: 8 }),
  ])
/** A sousaphone worn round the body, its bell over the head. */
export const tuba = () =>
  merge([
    ring(0.33, 0.055, BRASS, [0.0, 0, 1.22]),
    ring(0.3, 0.05, BRASS, [0.0, 0, 1.36]),
    ring(0.27, 0.045, BRASS, [0.0, 0, 1.5]),
    cyl(0.05, 0.05, 0.72, BRASS, [0.3, 0, 1.64], { n: 10 }),
    paint(
      new CylinderGeometry(0.34, 0.05, 0.4, 20)
        .rotateX(PI / 2)
        .rotateY(0.25)
        .translate(0.4, 0, 2.08),
      BRASS,
    ),
    ring(0.34, 0.018, '#f6dc86', [0.43, 0, 2.28], 'z'),
    cyl(0.02, 0.02, 0.22, '#c8c8cc', [0.1, 0, 1.78], { rot: 'x' }),
  ])
export const trumpet = () =>
  merge([
    cyl(0.016, 0.016, 0.5, BRASS, [0.3, 0, 0], { rot: 'x', n: 8 }),
    paint(new CylinderGeometry(0.1, 0.016, 0.16, 14).rotateZ(-PI / 2).translate(0.62, 0, 0), BRASS),
    ...[0.22, 0.28, 0.34].map((x) => cyl(0.012, 0.012, 0.09, '#e8e8ec', [x, 0, 0.05], { n: 6 })),
    ring(0.07, 0.012, BRASS, [0.3, 0, -0.02], 'y'),
  ])
/** A snare drum on a strap. */
export const snare = () =>
  merge([
    cyl(0.21, 0.21, 0.2, '#f6f2ea', [0, 0, 0], { n: 22 }),
    cyl(0.215, 0.215, 0.02, '#c8302a', [0, 0, 0.09], { n: 22 }),
    cyl(0.215, 0.215, 0.02, '#c8302a', [0, 0, -0.09], { n: 22 }),
    cyl(0.19, 0.19, 0.006, '#fffdf8', [0, 0, 0.104], { n: 22 }),
    box(-0.14, 0, 0.22, 0.02, 0.5, 0.02, '#262626').rotateY(0),
  ])
export const bass = () =>
  merge([
    cyl(0.42, 0.42, 0.3, '#b3262e', [0, 0, 0], { rot: 'y', n: 28 }),
    ring(0.42, 0.018, '#e2b13c', [0, 0.16, 0], 'y'),
    ring(0.42, 0.018, '#e2b13c', [0, -0.16, 0], 'y'),
    cyl(0.4, 0.4, 0.008, '#fbf7ee', [0, 0.152, 0], { rot: 'y', n: 28 }),
    cyl(0.4, 0.4, 0.008, '#fbf7ee', [0, -0.152, 0], { rot: 'y', n: 28 }),
  ])
/** The drum major's mace: a pole with a gold ball. */
export const mace = () =>
  merge([
    cyl(0.014, 0.014, 1.1, '#2a2a30', [0, 0, 0.55], { n: 6 }),
    blob([0.07, 0.07, 0.07], [0, 0, 1.14], '#f2c94c', { n: 10 }),
    cyl(0.04, 0.02, 0.1, '#d8d8de', [0, 0, 1.0], { n: 8 }),
  ])
/** A flag on a pole. White cloth takes the colour of its instance. */
export const flag = () => {
  const cloth = surface(
    14,
    6,
    (u, v, o) => {
      o.set(-u * 0.6, 0.025 * sin(u * 9) * u, 1.78 - v * 0.38 + 0.012 * sin(u * 7 + v) * u)
    },
    '#ffffff',
    0,
    false,
    false,
  )
  return merge([
    cyl(0.012, 0.012, 1.9, '#d2bd8f', [0, 0, 0.95], { n: 6 }),
    blob([0.03, 0.03, 0.03], [0, 0, 1.92], '#f2c94c', { n: 8 }),
    cloth,
  ])
}
export const bannerPole = () =>
  merge([
    cyl(0.014, 0.014, 1.8, '#3a2c22', [0, 0, 0.9], { n: 6 }),
    blob([0.035, 0.035, 0.035], [0, 0, 1.82], '#f2c94c', { n: 8 }),
  ])
/** A thin rope, along z, 1 long. */
export const rope = () =>
  paint(new CylinderGeometry(0.0055, 0.0055, 1, 5).rotateX(PI / 2).translate(0, 0, 0.5), '#f3ecd8')

// ---------------------------------------------------------------- the floats (x forward, the road at z 0)

const TINSEL = ['#f2c94c', '#e9edf2', '#ff4f9a', '#38b6ff', '#7ae582']
const tinsel = (x0: number, x1: number, y0: number, y1: number, z: number, drop: number) => {
  const out: Array<BufferGeometry> = []
  const strip = (x: number, y: number, a: number, i: number) =>
    out.push(
      slab(
        x,
        y,
        z - drop * (0.8 + (0.2 * ((i * 7) % 5)) / 4),
        0.012,
        0.03,
        0.006,
        0.02,
        drop * (0.8 + (0.2 * ((i * 7) % 5)) / 4),
        TINSEL[i % TINSEL.length]!,
        0.0,
      ).rotateZ(a),
    )
  let i = 0
  for (let x = x0; x <= x1; x += 0.034) {
    strip(x, y0, 0, i++)
    strip(x, y1, 0, i++)
  }
  for (let y = y0 + 0.034; y < y1; y += 0.034) {
    strip(x0, y, PI / 2, i++)
    strip(x1, y, PI / 2, i++)
  }
  return out
}
const flowers = (pts: Array<V3>, r = 0.04) =>
  pts.flatMap(([x, y, z], i) => [
    blob([r, r, r * 0.8], [x, y, z], ['#ff5d8f', '#ffd23f', '#ffffff', '#ff8a3d', '#c78bff'][i % 5]!, { n: 8 }),
    blob([r * 1.3, r * 1.3, r * 0.5], [x, y, z - r * 0.7], '#3f9b4a', { n: 6 }),
  ])
/** The flatbed: cab, chassis, wheels, a deck with a skirt of tinsel. `z` is the deck. */
const truck = (long: number, wide: number, cab: string) => {
  const deck = 0.2
  const parts: Array<BufferGeometry> = [
    // Chassis and cab.
    box(0, 0, 0.1, long, wide * 0.8, 0.06, '#26282d'),
    slab(long / 2 - 0.2, 0, 0.1, 0.5, wide * 0.9, 0.44, wide * 0.84, 0.3, cab),
    slab(long / 2 - 0.15, 0, 0.4, 0.34, wide * 0.84, 0.28, wide * 0.8, 0.14, '#121a28', 0, -0.03),
    slab(long / 2 - 0.14, 0, 0.54, 0.4, wide * 0.84, 0.36, wide * 0.8, 0.02, cab),
    box(long / 2 + 0.04, 0, 0.14, 0.04, wide * 0.7, 0.07, '#d8dce2'),
    ...[1, -1].map((s) => box(long / 2 + 0.07, s * wide * 0.3, 0.26, 0.012, 0.07, 0.04, '#fff0cc', 1.7)),
    // The deck, with a rim.
    slab(-0.2, 0, deck - 0.02, long * 0.7, wide, long * 0.7, wide, 0.03, '#f5f1e8'),
    ...[1, -1].map((s) => box(-0.2, s * (wide / 2 - 0.01), deck + 0.0, long * 0.7, 0.02, 0.07, '#d9a5b5')),
    box(-0.2 - long * 0.35, 0, deck + 0.0, 0.02, wide, 0.07, '#d9a5b5'),
    ...tinsel(-0.2 - long * 0.35, -0.2 + long * 0.35, -wide / 2, wide / 2, deck - 0.02, 0.14),
  ]
  const wheels = (
    [
      [long * 0.34, 1],
      [long * 0.34, -1],
      [-long * 0.36, 1],
      [-long * 0.36, -1],
    ] as const
  ).flatMap(([x, s]) => [
    cyl(0.08, 0.08, 0.06, '#1b1c20', [x, s * wide * 0.4, 0.08], { rot: 'y', n: 14 }),
    cyl(0.045, 0.045, 0.065, '#b9bec6', [x, s * wide * 0.4, 0.08], { rot: 'y', n: 10 }),
  ])
  return [...parts, ...wheels]
}
/** The queen's float: a dais, a throne with a gold back, flowers, two cannons. */
export const queenFloat = () => {
  const [long, wide] = [2.5, 1.0]
  const deck = 0.23
  const x0 = -0.2 - long * 0.35
  const throne = [
    box(x0 + 0.5, 0, deck + 0.02, 0.5, 0.5, 0.06, '#c9a24a'),
    box(x0 + 0.5, 0, deck + 0.08, 0.38, 0.4, 0.08, '#8a1f36'),
    slab(x0 + 0.34, 0, deck + 0.16, 0.06, 0.38, 0.06, 0.34, 0.5, '#c9a24a'),
    blob([0.05, 0.19, 0.14], [x0 + 0.34, 0, deck + 0.7], '#e2b13c', { n: 14 }),
    ...[1, -1].map((s) => box(x0 + 0.5, s * 0.2, deck + 0.2, 0.34, 0.04, 0.05, '#c9a24a')),
    ...[1, -1].map((s) => blob([0.03, 0.03, 0.03], [x0 + 0.34, s * 0.15, deck + 0.7], '#fff0b0', { n: 6 })),
  ]
  const edge: Array<V3> = []
  for (let x = x0 + 0.1; x < x0 + long * 0.7; x += 0.1) {
    for (const s of [1, -1]) {
      edge.push([x, s * (wide / 2 - 0.03), deck + 0.07 + 0.015 * sin(x * 30)])
    }
  }
  for (let y = -wide / 2 + 0.1; y < wide / 2; y += 0.1) {
    edge.push([x0 + long * 0.7 - 0.05, y, deck + 0.07])
  }
  const arch = ringArch(x0 + 0.06, wide)
  const cannons = [1, -1].map((s) =>
    merge([
      cyl(0.03, 0.045, 0.2, '#383b42', [0, 0, 0.1], { n: 10 }),
      cyl(0.05, 0.05, 0.03, '#e2b13c', [0, 0, 0.02], { n: 10 }),
    ])
      .rotateY(-0.25)
      .translate(x0 + long * 0.7 - 0.12, s * (wide / 2 - 0.1), deck),
  )
  const geo = merge([...truck(long, wide, '#2f6fb0'), ...throne, ...flowers(edge), ...arch, ...cannons])
  return {
    geo,
    long,
    wide,
    deck,
    sit: [x0 + 0.58, 0, deck + 0.1] satisfies V3,
    cannon: cannons.map(
      (_, i) => [x0 + long * 0.7 - 0.12, (i !== 0 ? -1 : 1) * (wide / 2 - 0.1), deck + 0.22] satisfies V3,
    ),
    driver: [long / 2 - 0.22, 0.0, 0.46] satisfies V3,
  }
}
const ringArch = (x: number, wide: number) => {
  const out: Array<BufferGeometry> = []
  const n = 22
  const pts: Array<V3> = []
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * PI
    pts.push([x, cos(a) * (wide / 2 - 0.05), 0.3 + sin(a) * 0.48])
  }
  out.push(
    ...pts.map((p, i) => blob([0.045, 0.05, 0.04], p, ['#ff5d8f', '#ffd23f', '#ffffff', '#ff8a3d'][i % 4]!, { n: 8 })),
  )
  out.push(
    ...pts.filter((_, i) => i % 2 !== 0).map((p) => blob([0.05, 0.05, 0.03], [p[0], p[1], p[2]], '#3f9b4a', { n: 6 })),
  )
  return out
}
/** The cake float: three tiers with icing, candles and a cherry. */
export const cakeFloat = () => {
  const [long, wide] = [2.5, 1.0]
  const deck = 0.23
  const cx = -0.34
  const tier = (r: number, h: number, z: number, cream: string, icing: string) => [
    cyl(r, r, h, cream, [cx, 0, z + h / 2], { n: 32 }),
    ...Array.from({ length: 18 }, (_, i) =>
      blob(
        [0.04, 0.04, 0.05 + 0.03 * ((i * 5) % 3)],
        [cx + cos((i / 18) * TAU) * r, sin((i / 18) * TAU) * r, z + h - 0.03],
        icing,
        { n: 8 },
      ),
    ),
    paint(new TorusGeometry(r, 0.022, 8, 36).translate(cx, 0, z + h), icing),
  ]
  const parts = [
    ...tier(0.4, 0.2, deck, '#fbe9c8', '#ff8fb5'),
    ...tier(0.28, 0.2, deck + 0.2, '#ffffff', '#ffd1e0'),
    ...tier(0.17, 0.18, deck + 0.4, '#fbe9c8', '#ff8fb5'),
    blob([0.04, 0.04, 0.04], [cx, 0, deck + 0.62], '#d9202f', { n: 10, glow: 0.1 }),
    ...[0, 1, 2, 3, 4, 5].flatMap((i) => {
      const a = (i / 6) * TAU
      const [x, y] = [cx + cos(a) * 0.1, sin(a) * 0.1]
      return [
        cyl(0.008, 0.008, 0.07, ['#ffd23f', '#38b6ff', '#ff4f9a'][i % 3]!, [x, y, deck + 0.62], { n: 6 }),
        blob([0.012, 0.012, 0.02], [x, y, deck + 0.68], '#ffe27a', { n: 6, glow: 1.4 }),
      ]
    }),
  ]
  const edge: Array<V3> = []
  const x0 = -0.2 - long * 0.35
  for (let x = x0 + 0.1; x < x0 + long * 0.7; x += 0.1) {
    for (const s of [1, -1]) {
      edge.push([x, s * (wide / 2 - 0.03), deck + 0.07 + 0.015 * sin(x * 30)])
    }
  }
  const cannons = [1, -1].map((s) =>
    merge([
      cyl(0.03, 0.045, 0.2, '#383b42', [0, 0, 0.1], { n: 10 }),
      cyl(0.05, 0.05, 0.03, '#e2b13c', [0, 0, 0.02], { n: 10 }),
    ])
      .rotateY(-0.25)
      .translate(x0 + long * 0.7 - 0.12, s * (wide / 2 - 0.1), deck),
  )
  const geo = merge([...truck(long, wide, '#d9364d'), ...parts, ...flowers(edge), ...cannons])
  return {
    geo,
    long,
    wide,
    deck,
    sit: [0, 0, 0] satisfies V3,
    cannon: [
      [x0 + long * 0.7 - 0.12, wide / 2 - 0.1, deck + 0.22],
      [x0 + long * 0.7 - 0.12, -(wide / 2 - 0.1), deck + 0.22],
    ] satisfies Array<V3>,
    driver: [long / 2 - 0.22, 0.0, 0.46] satisfies V3,
  }
}
