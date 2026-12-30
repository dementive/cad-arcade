import { or } from '../../../core/must'
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  Quaternion,
  type ShaderMaterial,
  SplineCurve,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three'
import { TAU } from './strokes'
import { paint } from '../render/kit'
import { box, merge, slab } from '../render/models'
import { standing } from '../people/still'
import { shine } from '../render/resolve'
import { Pass } from '../sky/pass'
import type { Event, Here } from './here'
import { near } from './near'

/*
 * Hot-air balloons at dawn. Every envelope is its own cloth: gores that bulge between the seams, painted by a pattern, with a fireproof skirt. When the burner roars the
 * cloth lights up from inside (a second, additive skin of the same shape). Four of them are not balloons at all but things from the shop floor, blown up.
 */
const COUNT = 24
/** How far from the middle of the part they come in from, and go off to. */
const REACH = 210

const PALETTES: Array<Array<string>> = [
  ['#d9553f', '#f5e6c8', '#e3a93c', '#7a2a22'],
  ['#1f6f78', '#f4ead2', '#e0a458', '#0f3b46'],
  ['#8c2f5e', '#f3d9a0', '#d96a7a', '#4a1630'],
  ['#2a4d9b', '#f2c744', '#f7f1e3', '#16295a'],
  ['#2f6b4f', '#f2e7c9', '#c8553d', '#173a29'],
  ['#4b2e83', '#f08a3c', '#f6e8d0', '#2a1a4d'],
  ['#4f9dc8', '#f9f2e4', '#ee6c4d', '#1d4a66'],
  ['#e07a8a', '#f7e4e0', '#b34a62', '#7a2a3e'],
]
type Pattern = (s: number, u: number, t: number) => number
/** Which colour of the palette is where: `s` the gore, `u` across it, `t` up the cloth. */
const PATTERNS: Array<Pattern> = [
  (_s, _u, t) => (t > 0.93 ? 2 : Math.floor(t * 9) % 2 !== 0 ? 1 : 0),
  (s, _u, t) => (t > 0.93 ? 2 : s % 3 === 0 ? 0 : s % 3 === 1 ? 1 : 2),
  (s, u, t) => {
    const w = Math.abs((((s + u) * 2) % 2) - 1)
    const v = t + 0.08 * w
    return t > 0.93 ? 2 : v > 0.42 && v < 0.6 ? 1 : v > 0.6 && v < 0.65 ? 2 : 0
  },
  (s, u, t) => {
    const q = (((((s + u) / 20) * 5 - t * 1.5) % 1) + 1) % 1
    return t > 0.94 ? 2 : q < 0.5 ? 0 : 1
  },
  (s, u, t) => (t > 0.94 ? 2 : (Math.floor((s + u) / 2) + Math.floor(t * 10)) % 2 !== 0 ? 1 : 0),
  (s, u, t) => {
    const a = Math.abs(((((s + u) / 20) * 10) % 1) - 0.5) + Math.abs(((t * 5.2) % 1) - 0.5)
    return t > 0.94 ? 2 : a < 0.36 ? 1 : 0
  },
  (s, _u, t) => (t > 0.91 ? 2 : t > 0.45 && t < 0.62 ? 1 : (s + Math.floor(t * 3)) % 2 !== 0 ? 0 : 3),
]

/** A little richer than the paint says: the morning light takes some of it back. */
const hsl_ = { h: 0, s: 0, l: 0 }
const colour = (hex: string) => {
  const c = new Color(hex)
  c.getHSL(hsl_)
  return c.setHSL(hsl_.h, Math.min(1, hsl_.s * 1.4), hsl_.l * 0.92)
}

// ---------------------------------------------------------------- skins

interface Skin {
  sectors: number
  rows: number
  /** Where the cloth is at `a` (the sector and, after the point, how far across it) and `t` (0 to 1 along it). */
  at: (a: number, t: number, out: Vector3) => Vector3
  paint: (s: number, u: number, t: number, p: Vector3, out: Color) => void
  glow?: number
}
const COLS = [0, 0.06, 0.24, 0.5, 0.76, 0.94, 1]
const a_ = new Vector3()
const b_ = new Vector3()
const c_ = new Vector3()
const d_ = new Vector3()
const n_ = new Vector3()
const p_ = new Vector3()
const k_ = new Color()
/** One cloth, vertex by vertex: its own normals (smooth within a gore, a crease at each seam) and its paint. */
const surface = (k: Skin) => {
  const [nc, nr] = [COLS.length, k.rows + 1]
  const count = k.sectors * nc * nr
  const [pos, nor, pnt] = [new Float32Array(count * 3), new Float32Array(count * 3), new Float32Array(count * 4)]
  const idx: Array<number> = []
  const e = 0.002
  for (let s = 0; s < k.sectors; s++) {
    for (let j = 0; j < nc; j++) {
      for (let i = 0; i < nr; i++) {
        const n = (s * nc + j) * nr + i
        const [u, t] = [COLS[j]!, i / k.rows]
        k.at(s + u, t, p_)
        const [ac, tc] = [s + Math.min(0.998, Math.max(0.002, u)), Math.min(0.996, Math.max(0.004, t))]
        k.at(ac + e, tc, a_)
        k.at(ac - e, tc, b_)
        k.at(ac, tc + e, c_)
        k.at(ac, tc - e, d_)
        n_.crossVectors(a_.sub(b_), c_.sub(d_)).normalize()
        pos.set([p_.x, p_.y, p_.z], n * 3)
        nor.set([n_.x, n_.y, n_.z], n * 3)
        k.paint(s, u, t, p_, k_)
        // Every gore a little different, and each lighter in the middle than at its seams.
        k_.multiplyScalar(0.9 + 0.13 * Math.sin(Math.PI * u) ** 0.7 + (s % 2 !== 0 ? -0.025 : 0.025))
        pnt.set([k_.r, k_.g, k_.b, k.glow ?? 0.3], n * 4)
        if (j + 1 < nc && i + 1 < nr) {
          const m = n + nr
          idx.push(n, m, m + 1, n, m + 1, n + 1)
        }
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('normal', new BufferAttribute(nor, 3))
  g.setAttribute('paint', new BufferAttribute(pnt, 4))
  g.setIndex(idx)
  return g
}

/** A body of revolution about z, gored: `curve` is its outline (radius, height), `bulge` how far the cloth swells between two seams. */
const revolve = (
  curve: SplineCurve,
  sectors: number,
  rows: number,
  bulge: number,
  paintAt: Skin['paint'],
  glow = 0.3,
): BufferGeometry => {
  const q = new Vector2()
  return surface({
    sectors,
    rows,
    glow,
    paint: paintAt,
    at: (a, t, out) => {
      curve.getPointAt(t, q)
      const u = a - Math.floor(a + 1e-9)
      const r = Math.max(0, q.x) * (1 + bulge * Math.sin(Math.PI * u))
      const phi = (a / sectors) * TAU
      return out.set(Math.cos(phi) * r, Math.sin(phi) * r, q.y)
    },
  })
}
const outline = (pts: Array<[number, number]>) => new SplineCurve(pts.map(([r, z]) => new Vector2(r, z)))
const blob = (rx: number, ry: number, rz: number, color: string, shade = '#ffffff', sectors = 12) => {
  const [a, b] = [colour(color), colour(shade)]
  const curve = outline(
    Array.from({ length: 13 }, (_, i) => {
      const t = (i / 12) * Math.PI
      return [Math.sin(t) * 1, -Math.cos(t) * 1] satisfies [number, number]
    }),
  )
  const g = revolve(curve, sectors, 12, 0.03, (s, _u, _t, _p2, out) => out.copy(s % 2 !== 0 ? a : b).lerp(a, 0.5))
  g.scale(rx, ry, rz)
  return g
}

// ---------------------------------------------------------------- the carriage

const rod = (a: Vector3, b: Vector3, r: number, color: string, n = 5) => {
  const d = b.clone().sub(a)
  return paint(
    new CylinderGeometry(r, r, d.length(), n)
      .applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.clone().normalize()))
      .translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2),
    color,
  )
}
const SHIRTS = ['#c0392b', '#2e86c1', '#f1c40f', '#27ae60', '#f5f5f0', '#e67e22', '#8e44ad', '#d35400']
/** Basket, burner frame, gas bottles, ropes up to a ring of radius `ring` at height `top`, and the people. */
const carriage = (h: Here, ring: number, top: number, trim: string) => {
  const parts: Array<BufferGeometry> = []
  // Wicker in bands, leather round the rim, runners under it.
  const bands = ['#a5733f', '#8c6034', '#a5733f']
  bands.forEach((c, i) =>
    parts.push(
      slab(0, 0, 0.05 + i * 0.058, 0.5 + i * 0.022, 0.5 + i * 0.022, 0.522 + i * 0.022, 0.522 + i * 0.022, 0.058, c),
    ),
  )
  parts.push(
    ...[-1, 1].flatMap((s) => [
      box(s * 0.285, 0, 0.215, 0.04, 0.62, 0.035, '#4a3524'),
      box(0, s * 0.285, 0.215, 0.62, 0.04, 0.035, '#4a3524'),
    ]),
  )
  parts.push(
    box(0, 0, 0.012, 0.58, 0.58, 0.045, '#5b4128'),
    ...[-1, 1].map((s) => box(0, s * 0.2, 0, 0.62, 0.05, 0.03, '#3a2a1c')),
  )
  parts.push(box(0, 0, 0.1, 0.48, 0.48, 0.01, '#6a4c2f'))
  // Gas bottles lying down, a frame of four posts, the burner on top.
  parts.push(
    ...[-1, 1].map((s) =>
      paint(new CylinderGeometry(0.075, 0.075, 0.3, 10).rotateZ(Math.PI / 2).translate(0, s * 0.15, 0.2), '#cfd3d6'),
    ),
    ...[-1, 1].map((s) =>
      paint(new CylinderGeometry(0.03, 0.03, 0.34, 6).rotateZ(Math.PI / 2).translate(0, s * 0.15, 0.2), '#7c8185'),
    ),
  )
  const posts: Array<Vector3> = (
    [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const
  ).map(([a, b]) => new Vector3(a * 0.26, b * 0.26, 0.3))
  const frame = posts.map((p) => new Vector3(p.x * 0.8, p.y * 0.8, 0.98))
  posts.forEach((p, i) => parts.push(rod(p, frame[i]!, 0.02, '#aeb4b9', 6)))
  for (let i = 0; i < 4; i++) {
    parts.push(rod(frame[i]!, frame[(i + 1) % 4]!, 0.02, '#aeb4b9', 6))
  }
  parts.push(
    paint(new CylinderGeometry(0.052, 0.07, 0.17, 10).translate(0, 0, 0.9), '#7f868c'),
    paint(new CylinderGeometry(0.04, 0.052, 0.05, 10).translate(0, 0, 1.0), '#2c3035'),
  )
  // Ropes to the cloth, in pairs.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2
    const from = frame[Math.floor(i / 2) % 4]!
    parts.push(
      rod(
        new Vector3(from.x, from.y, from.z),
        new Vector3(Math.cos(a) * ring, Math.sin(a) * ring, top),
        0.026,
        '#b39a74',
        5,
      ),
    )
  }
  parts.push(box(0, 0.285, 0.14, 0.2, 0.012, 0.05, trim), box(0, -0.285, 0.14, 0.2, 0.012, 0.05, trim))
  // Two or three of them, all different.
  const crowd = h.rng.next() < 0.45 ? 3 : 2
  const spots: Array<[number, number, number]> =
    crowd === 2
      ? [
          [-0.11, 0.03, 0.4],
          [0.12, -0.04, 2.5],
        ]
      : [
          [-0.13, -0.05, 0.4],
          [0.13, -0.04, 2.5],
          [0, 0.15, 3.6],
        ]
  for (const [x, y, turn] of spots) {
    parts.push(standing(h.any(SHIRTS)).scale(1.25, 1.25, 1.25).rotateZ(turn).translate(x, y, 0.1))
  }
  return parts
}

// ---------------------------------------------------------------- the balloons

/** The classic shape: a pear that stops at a skirt, its widest a little over halfway up. */
const PEAR = outline([
  [0.82, 0],
  [0.84, 0.3],
  [0.92, 0.62],
  [1.22, 1.0],
  [1.8, 1.7],
  [2.35, 2.6],
  [2.68, 3.6],
  [2.76, 4.5],
  [2.6, 5.4],
  [2.12, 6.3],
  [1.4, 7.0],
  [0.72, 7.5],
  [0.26, 7.8],
  [0, 7.9],
])
const BASE = 1.1

const teardrop = (h: Here, i: number) => {
  const pal = PALETTES[i % PALETTES.length]!.map(colour)
  const pat = PATTERNS[(i * 3 + Math.floor(h.rng.next() * 3)) % PATTERNS.length]!
  const skirt = colour('#24272c')
  const env = revolve(PEAR, 20, 46, 0.055, (s, u, t, p, out) => {
    if (p.z < 0.62) {
      out.copy(skirt)
    } else if (p.z < 0.76) {
      out.copy(pal[1]!)
    } else {
      out.copy(pal[pat(s, u, t)]!)
    }
    if (p.z > 0.62) {
      const seam = Math.min(u, 1 - u)
      if (seam < 0.07) {
        out.multiplyScalar(0.74 + (seam / 0.07) * 0.26)
      }
    }
  })
  env.translate(0, 0, BASE)
  const carry = carriage(h, 0.72, BASE + 0.05, '#' + pal[0]!.getHexString())
  return { env, carry, mouth: 0.82, height: 9.2 }
}

/** A hex nut the size of a house, blown up: six flat sides, a hole you can see through. */
const nutBalloon = (h: Here, _i: number) => {
  const [a, b, c] = [colour('#d3d9df'), colour('#aab4be'), colour('#6a7480')]
  const [Ao, Ai, rho, zeta] = [2.55, 1.15, 0.7, 1.35]
  const env = surface({
    sectors: 6,
    rows: 28,
    glow: 0.3,
    at: (aa, t, out) => {
      const th = (aa / 6) * TAU
      const mid = ((Math.floor(aa + 1e-9) + 0.5) / 6) * TAU
      const phi = t * TAU
      const u = aa - Math.floor(aa + 1e-9)
      const pil = 1 + 0.07 * Math.sin(Math.PI * u)
      const cp = Math.cos(phi)
      const sp = Math.sin(phi)
      const sq = (x: number) => Math.sign(x) * Math.abs(x) ** 0.62
      const r = ((Ao + Ai) / 2 + rho * sq(cp)) * pil
      const k = 1 / Math.cos(th - mid)
      return out.set(Math.cos(th) * r * k, Math.sin(th) * r * k, zeta * sq(sp) * pil)
    },
    paint: (s, u, t, _p2, out) => {
      const inner = Math.cos(t * TAU) < -0.25
      out.copy(inner ? c : s % 2 !== 0 ? a : b)
      const seam = Math.min(u, 1 - u)
      if (seam < 0.07) {
        out.multiplyScalar(0.8 + (seam / 0.07) * 0.2)
      }
    },
  })
  // Hole to the side, flat sides up and down.
  env
    .rotateX(Math.PI / 2)
    .rotateZ(Math.PI / 6)
    .translate(0, 0, BASE + 2.9)
  return { env, carry: carriage(h, 0.9, BASE + 0.1, '#7a8794'), mouth: 0.9, height: 6 }
}

const mugBalloon = (h: Here) => {
  const [a, b, rim] = [colour('#f1ece0'), colour('#c8452f'), colour('#e4dccb')]
  const curve = outline([
    [0, 0],
    [1.4, 0],
    [1.95, 0.2],
    [2.08, 0.9],
    [2.1, 2.2],
    [2.12, 3.6],
    [2.08, 4.7],
    [2.14, 5.2],
    [2.02, 5.45],
    [1.7, 5.4],
  ])
  const body = revolve(curve, 20, 30, 0.025, (s, u, _t, p, out) => {
    out.copy(p.z > 4.8 ? rim : p.z > 0.7 && p.z < 4.4 && (s % 5 === 0 || (p.z > 2.2 && p.z < 2.9)) ? b : a)
    const seam = Math.min(u, 1 - u)
    if (seam < 0.07) {
      out.multiplyScalar(0.8 + (seam / 0.07) * 0.2)
    }
  })
  const coffee = paint(
    new CylinderGeometry(1.74, 1.74, 0.05, 28).rotateX(Math.PI / 2).translate(0, 0, 5.18),
    '#4a2d1a',
    0.15,
  )
  const handle = paint(
    new TorusGeometry(1.28, 0.42, 12, 24, Math.PI * 1.15)
      .rotateZ(-Math.PI * 0.575)
      .rotateX(Math.PI / 2)
      .translate(2.0, 0, 2.7),
    '#c8452f',
    0.3,
  )
  body.translate(0, 0, BASE + 0.2)
  coffee.translate(0, 0, BASE + 0.2)
  handle.translate(0, 0, BASE + 0.2)
  return {
    env: merge([body, coffee, handle]),
    carry: carriage(h, 0.9, BASE + 0.35, '#c8452f'),
    mouth: 0.9,
    height: 7.6,
  }
}

const duckBalloon = (h: Here) => {
  const yellow = '#f7cf3a'
  const parts = [
    blob(2.7, 1.95, 1.95, yellow, '#fadc62').translate(0, 0, 4.2),
    blob(1.3, 1.25, 1.3, yellow, '#fadc62').translate(1.9, 0, 6.35),
    blob(0.75, 0.6, 0.28, '#ee8a2c', '#f29a3e', 10).translate(3.05, 0, 6.15),
    blob(1.0, 0.45, 1.0, yellow, '#fadc62').rotateY(-0.5).translate(-2.7, 0, 5.2),
    ...[-1, 1].map((s) =>
      blob(1.45, 0.34, 0.9, '#efbe2a', '#f5cf48')
        .rotateX(s * 0.35)
        .rotateZ(-0.12)
        .translate(-0.2, s * 1.78, 4.5),
    ),
    ...[-1, 1].map((s) => blob(0.17, 0.17, 0.17, '#16130f', '#16130f', 8).translate(2.55, s * 0.62, 6.65)),
  ]
  const env = merge(parts)
  return { env, carry: carriage(h, 0.9, BASE + 0.35, '#e8792b'), mouth: 0.9, height: 7.8 }
}

const bulbBalloon = (h: Here) => {
  const [glass, metal, dark] = [colour('#ffe8a4'), colour('#aab1b8'), colour('#7d848b')]
  const curve = outline([
    [0.95, 0],
    [0.98, 0.4],
    [0.95, 0.5],
    [0.98, 0.9],
    [0.95, 1.0],
    [0.98, 1.4],
    [0.95, 1.5],
    [1.0, 1.85],
    [1.25, 2.3],
    [1.55, 2.8],
    [2.1, 3.5],
    [2.6, 4.4],
    [2.7, 5.4],
    [2.4, 6.4],
    [1.7, 7.1],
    [0.8, 7.45],
    [0, 7.55],
  ])
  const env = revolve(
    curve,
    20,
    44,
    0.025,
    (_s, u, _t, p, out) => {
      out.copy(p.z < 1.9 ? (p.z % 0.5 < 0.1 ? dark : metal) : glass)
      const seam = Math.min(u, 1 - u)
      if (seam < 0.07) {
        out.multiplyScalar(0.84 + (seam / 0.07) * 0.16)
      }
    },
    0.45,
  )
  env.translate(0, 0, BASE)
  return { env, carry: carriage(h, 0.95, BASE + 0.05, '#c9a227'), mouth: 0.95, height: 9.5 }
}

type Build = { env: BufferGeometry; carry: Array<BufferGeometry>; mouth: number; height: number }

// ---------------------------------------------------------------- the glow

const GLOW_V = /* glsl */ `
attribute vec4 paint; uniform float uGlow; uniform vec3 uSunDir, uSunCol; varying vec3 vC; varying float vF; varying vec3 vS;
void main(){
  vec4 mv = modelViewMatrix * vec4(position + normal * .012, 1.);
  float facing = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
  float up = clamp((position.z - ${BASE.toFixed(2)}) / 7., 0., 1.);
  float haze = 1. - smoothstep(170., 330., length(mv.xyz));
  vC = paint.rgb * vec3(1., .55, .2);
  vF = uGlow * (.6 + .4 * facing) * mix(1.5, .3, pow(up, .8)) * haze;
  // The sheen of the cloth on the side the sun is on: a wide soft lobe, and a bright edge where the cloth turns from us toward the light.
  vec3 N = normalize(mat3(modelMatrix) * normal);
  vec3 V = normalize(cameraPosition - (modelMatrix * vec4(position, 1.)).xyz);
  vec3 H = normalize(uSunDir + V);
  float lobe = pow(max(dot(N, H), 0.), 7.) * .5 + pow(max(dot(N, H), 0.), 40.) * .6;
  float edge = pow(1. - abs(dot(N, V)), 2.5) * max(dot(N, uSunDir) + .25, 0.) * .55;
  vS = mix(paint.rgb, vec3(1.), .35) * uSunCol * (lobe + edge) * .55 * haze;
  gl_Position = projectionMatrix * mv;
}`
const GLOW_F = /* glsl */ `varying vec3 vC; varying float vF; varying vec3 vS; void main(){ gl_FragColor = vec4(vC * vF * 1.5 + vS, 1.); }`
const glowMaterial = (h: Here) =>
  shine(
    new Pass({
      vertexShader: GLOW_V,
      fragmentShader: GLOW_F,
      uniforms: { uGlow: { value: 0 }, uSunDir: h.u.uSunDir, uSunCol: h.u.uSunCol },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      fog: false,
      toneMapped: false,
    }),
  )

interface Flyer {
  g: Group
  glow: ReturnType<typeof glowMaterial>
  /** Across the wind, from the middle, when it starts and how fast, how high it cruises. */
  side: number
  start: number
  speed: number
  cruise: number
  phase: number
  turn: number
  yaw: number
  z: number
  /** Seconds to the next burn, and what is left of this one; how much the cloth glows. */
  burn: number
  left: number
  light: number
  early: boolean
  mouth: number
  height: number
}

export const balloonfest: Event = {
  id: 'balloonfest',
  label: 'Balloons',
  icon: 'balloon',
  tone: '#ffb35c',
  hours: [5.8, 9.5],
  at: 6.7,
  weight: 0.8,
  *open(h, group) {
    const { part } = h
    const mid = h.top.core[0] ?? h.top.main.spot
    const [mx, my] = [
      Math.min(part.max.x, Math.max(part.min.x, mid[0])),
      Math.min(part.max.y, Math.max(part.min.y, mid[1])),
    ]
    const air = h.weather(mx, my)
    // Too windy to fly.
    if (air.wind > 0.5) {
      return null
    }
    let [dx, dy] = [air.dx, air.dy]
    if (Math.hypot(dx, dy) < 0.15) {
      ;[dx, dy] = [0.8, 0.5]
    }
    const l = Math.hypot(dx, dy)
    ;[dx, dy] = [dx / l, dy / l]
    let high = part.max.z
    for (let i = 0; i <= 12; i++) {
      for (let j = 0; j <= 6; j++) {
        const a = h.above(part.min.x + (part.size.x * i) / 12, part.min.y + (part.size.y * j) / 6)
        if (Number.isFinite(a)) {
          high = Math.max(high, a)
        }
      }
    }
    const [gx, gy] = [-dy, dx]

    const eye0 = new Vector3(mx, my, high + 14)
    // Where we will be looking from: with the low sun behind the balloons, a little to one side so that it is not in our eyes.
    const sun = new Vector2(h.u.uSunDir.value.x, h.u.uSunDir.value.y)
    const turn = (sun.lengthSq() > 1e-4 ? Math.atan2(-sun.y, -sun.x) : Math.atan2(-dy, -dx)) + 0.55
    const view = new Vector2(-Math.cos(turn), -Math.sin(turn))
    const across = new Vector2(-view.y, view.x)
    const eyeAt = new Vector2(mx, my).addScaledVector(view, -85)
    // The side to put the near ones on: the one the sun is on.
    const sunSide = or(Math.sign(sun.dot(across)), 1)

    // Who is who: the four from the shop floor are among the near ones.
    const specials = [nutBalloon, mugBalloon, duckBalloon, bulbBalloon]
    const sides = [
      16, -24, 40, -50, 12, -30, 60, -72, 30, -8, 48, -64, 70, -58, 22, -42, 66, -18, 5, -36, 80, -80, 34, -14,
    ]
    const flyers: Array<Flyer> = []
    const at = new Vector3()
    const glows: Array<ShaderMaterial> = []
    for (let k = 0; k < COUNT; k++) {
      const b: Build = k < 4 ? specials[k]!(h, k) : teardrop(h, k - 4)
      const thing = h.thing(merge([b.env, ...b.carry]))
      const skin = glowMaterial(h)
      glows.push(skin)
      const glow = new Mesh(b.env, skin)
      glow.frustumCulled = false
      glow.renderOrder = 6
      const g = new Group()
      g.add(thing, glow)
      g.visible = false
      group.add(g)
      const speed = 2.5 + h.rng.next() * 0.8
      let [side, start] = [
        sides[k]! + (h.rng.next() - 0.5) * 8,
        -30 + ((k - 6) * 84) / (COUNT - 6) + (h.rng.next() - 0.5) * 6,
      ]
      let z = high + 9 + h.rng.next() * 22
      // The first six are already there: forty to ninety from the camera, in front of it, most of them on the sun's side.
      if (k < 6) {
        const r = 42 + k * 8.5 + h.rng.next() * 4
        const lat = (k % 3 === 0 ? -sunSide : sunSide) * (0.12 + h.rng.next() * 0.3) * r
        const px = eyeAt.x + view.x * r + across.x * lat - mx
        const py = eyeAt.y + view.y * r + across.y * lat - my
        side = px * gx + py * gy
        start = -(px * dx + py * dy + REACH) / speed
        z = high + 10 + h.rng.next() * 12
      }
      flyers.push({
        g,
        glow: skin,
        side,
        start,
        speed,
        cruise: z,
        phase: h.rng.next() * 40,
        turn: (h.rng.next() < 0.5 ? -1 : 1) * (0.03 + h.rng.next() * 0.04),
        yaw: Math.atan2(dy, dx) + (k === 2 ? 0 : (h.rng.next() - 0.5) * 2.2),
        z: part.max.z - 9,
        burn: 1 + h.rng.next() * 11,
        light: 0,
        left: k < 6 ? 3.5 + h.rng.next() * 1.5 : 0,
        early: k < 6,
        mouth: b.mouth,
        height: b.height,
      })
      if (k === 0) {
        g.visible = true
        yield* h.ready(thing)
        yield* h.ready(glow)
        g.visible = false
      }
      yield
    }
    h.say('Balloon festival over the part this morning. Nobody has filed a flight plan')
    let t = 0
    const place = (f: Flyer, time: number, dt: number) => {
      const s = -REACH + f.speed * (time - f.start)
      const x = mx + dx * s + gx * (f.side + 3 * Math.sin(time * 0.05 + f.phase))
      const y = my + dy * s + gy * (f.side + 3 * Math.sin(time * 0.05 + f.phase))
      // Where it wants to be: rising from below the rim as it comes in, then level over the town; and never nearer than six to anything.
      const rise = Math.min(1, Math.max(0, (s + REACH * 0.88) / (REACH * 0.88 - 22)))
      const want = part.max.z - 9 + (f.cruise - part.max.z + 9) * rise * rise * (3 - 2 * rise) + Math.max(0, s) * 0.04
      let clear = -Infinity
      for (const [a, b] of [
        [0, 0],
        [dx * 7, dy * 7],
        [dx * 14, dy * 14],
        [gx * 3.4, gy * 3.4],
        [-gx * 3.4, -gy * 3.4],
        [dx * 7 + gx * 3, dy * 7 + gy * 3],
        [dx * 7 - gx * 3, dy * 7 - gy * 3],
      ] as const) {
        const q = h.above(x + a, y + b)
        if (Number.isFinite(q)) {
          clear = Math.max(clear, q + 6)
        }
      }
      const target = Math.max(want, clear)
      f.z += target > f.z ? Math.min(target - f.z, dt * 2.4) : Math.max(target - f.z, -dt * 1.3)
      const bob = Math.sin(time * 0.9 + f.phase) * 0.28
      f.g.position.set(x, y, f.z + bob)
      f.g.rotation.set(
        Math.sin(time * 0.5 + f.phase) * 0.018,
        Math.cos(time * 0.43 + f.phase * 1.3) * 0.018,
        f.yaw + f.turn * time + Math.sin(time * 0.11 + f.phase) * 0.25,
      )
      return s
    }
    // Everybody starts where they would be.
    for (const f of flyers) {
      place(f, 0, 1e3)
    }
    return {
      see: { target: eye0, distance: 88, up: 0.26, turn },
      update(dt) {
        t += dt
        let alive = false
        const grow = 0.25 + 0.75 * (1 - Math.max(0, 1 - t / 5) ** 3)
        for (const f of flyers) {
          const s = place(f, t, Math.max(dt, 1e-3))
          f.g.visible = s > -REACH && s < REACH * 1.02
          if (!f.g.visible) {
            continue
          }
          alive = true
          // The ones that were already on their way when it began grow out of the distance.
          f.g.scale.setScalar(f.early ? grow : 1)
          if (dt === 0) {
            continue
          }
          // The burner: now and then it roars, and the cloth glows warm from inside for as long.
          if (f.left > 0) {
            f.left -= dt
            f.light = Math.min(1, f.light + dt * 2.4)
            const [px, py, pz] = [f.g.position.x, f.g.position.y, f.g.position.z + 1.02]
            for (let n = Math.floor(dt * 110 + Math.random()); n > 0; n--) {
              h.motes.burst(
                'flame',
                px + (Math.random() - 0.5) * 0.1,
                py + (Math.random() - 0.5) * 0.1,
                pz + Math.random() * 0.2,
                1,
                { v: [dx * f.speed, dy * f.speed, 3 + Math.random() * 1.6], size: 1.5, wide: 0.12 },
              )
            }
          } else {
            f.light = Math.max(0, f.light - dt * 0.7)
            if ((f.burn -= dt) <= 0) {
              f.left = 1.8 + h.rng.next() * 1.8
              f.burn = 9 + h.rng.next() * 9
            }
          }
          const e = f.light * f.light * (3 - 2 * f.light)
          f.glow.uniforms.uGlow.value = e
          if (e > 0.02) {
            h.lamp(f.g.position.x, f.g.position.y, f.g.position.z + 4, '#ff9a48', 1.4 * e, 12)
          }
        }
        return alive
      },
      pick: (r, wall) => {
        for (const f of flyers) {
          if (!f.g.visible) {
            continue
          }
          const hit = near(r, wall, at.copy(f.g.position).setZ(f.g.position.z + f.height / 2), 3.4, {
            icon: 'balloon',
            tone: 'gold',
            title: 'Hot-air balloon',
            sub: 'Dawn flight, no steering',
            text: h.any([
              'Takeoff weight: one pilot, two passengers, a thermos.',
              'Altitude is controlled by how loudly the pilot asks.',
              'Landing site: wherever the fuel runs out. Hold the datum.',
            ]),
          })
          if (hit) {
            return hit
          }
        }
        return null
      },
      end: () => {
        for (const m of glows) {
          m.dispose()
        }
      },
    }
  },
}
