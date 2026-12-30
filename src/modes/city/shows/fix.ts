import { must } from '../../../core/must'
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  CatmullRomCurve3,
  PlaneGeometry,
  Raycaster,
  Quaternion,
  TubeGeometry,
  RepeatWrapping,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  type Texture,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { relight } from '../render/shade'
import type { Here } from './here'

/*
 * What the fixtures (landmarks that stand in the town for good) are made of. z is up, the model's front is +y, its foot is z = 0 and a metre is 0.2.
 * Every shape is `skin`ned (colour, how metallic, how rough, how much it glows) and the still ones are fused into one mesh per material.
 */
export type V3 = [number, number, number]
const c_ = new Color()
const o_ = new Vector3()
const rc_ = new Raycaster()
const d_ = new Vector3(0, 0, -1)

/** Paints a shape: `metal` 0 to 1, `rough` 0 to 1, `glow` above 0 shines at night, 2 or more always. Always without index, as `fuse` wants it. */
export const skin = (g: BufferGeometry, color: string, metal = 0, rough = 0.55, glow = 0, uv = false) => {
  const o = g.index ? g.toNonIndexed() : g
  if (!uv) {
    o.deleteAttribute('uv')
  }
  const n = o.getAttribute('position').count
  c_.set(color)
  const [c, m] = [new Float32Array(n * 3), new Float32Array(n * 3)]
  for (let i = 0; i < n; i++) {
    c.set([c_.r, c_.g, c_.b], i * 3)
    m.set([metal, rough, glow], i * 3)
  }
  o.setAttribute('color', new BufferAttribute(c, 3))
  o.setAttribute('aMat', new BufferAttribute(m, 3))
  return o
}
export const fuse = (l: Array<BufferGeometry>) => mergeGeometries(l)
/** Moves and turns a shape: about x, then y, then z (radians), then to x, y, z. */
export const at = <G extends BufferGeometry>(g: G, x = 0, y = 0, z = 0, rz = 0, rx = 0, ry = 0) => {
  if (rx !== 0) {
    g.rotateX(rx)
  }
  if (ry !== 0) {
    g.rotateY(ry)
  }
  if (rz !== 0) {
    g.rotateZ(rz)
  }
  return g.translate(x, y, z)
}

/** A cylinder (or cone: `r0` at the foot, `r1` on top) standing on z = 0. */
export const cyl = (r0: number, r1: number, h: number, seg = 28) =>
  new CylinderGeometry(r1, r0, h, seg, 1).rotateX(Math.PI / 2).translate(0, 0, h / 2)
/** Turned on a lathe: (radius, z) points from the bottom up. Two points 0.001 apart make a sharp edge. */
export const lathe = (p: Array<[number, number]>, seg = 36) =>
  new LatheGeometry(
    p.map(([r, z]) => new Vector2(r, z)),
    seg,
  ).rotateX(Math.PI / 2)
export const ball = (r: number, seg = 18) => new SphereGeometry(r, seg, Math.ceil(seg * 0.6))
/** A ring in the x-y plane. */
export const ring = (big: number, small: number, seg = 36, tube = 10) => new TorusGeometry(big, small, tube, seg)
/** A bar from one point to another. */
export const rod = (a: V3, b: V3, r: number, seg = 10, r1 = r) => {
  const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const g = new CylinderGeometry(r1, r, d.length(), seg, 1).applyQuaternion(
    new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()),
  )
  return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
}
/** A rounded rectangle, `c` the radius of its corners. */
const plan = (w: number, d: number, c = 0) => {
  const [a, b] = [w / 2, d / 2]
  const s = new Shape()
  c = Math.min(c, a, b)
  s.moveTo(-a + c, -b).lineTo(a - c, -b)
  if (c !== 0) {
    s.absarc(a - c, -b + c, c, -Math.PI / 2, 0, false)
  }
  s.lineTo(a, b - c)
  if (c !== 0) {
    s.absarc(a - c, b - c, c, 0, Math.PI / 2, false)
  }
  s.lineTo(-a + c, b)
  if (c !== 0) {
    s.absarc(-a + c, b - c, c, Math.PI / 2, Math.PI, false)
  }
  s.lineTo(-a, -b + c)
  if (c !== 0) {
    s.absarc(-a + c, -b + c, c, Math.PI, Math.PI * 1.5, false)
  }
  return s
}
/** A block standing on z = 0, centred in x and y, its edges eased by `b` and its corners (seen from above) by `c`. */
export const blk = (w: number, d: number, h: number, b = 0, c = 0) => {
  if (b === 0 && c === 0) {
    return new BoxGeometry(w, d, h).translate(0, 0, h / 2)
  }
  const e = Math.min(b, h / 2 - 1e-4)
  const g = new ExtrudeGeometry(plan(w - 2 * e, d - 2 * e, Math.max(0, c - e)), {
    depth: h - 2 * e,
    bevelEnabled: e > 0,
    bevelThickness: e,
    bevelSize: e,
    bevelSegments: 2,
    curveSegments: 6,
  })
  return g.translate(0, 0, e)
}
/** Any outline (x, y) pulled up to `h`. */
export const pulled = (pts: Array<[number, number]>, h: number, b = 0) => {
  const s = new Shape(pts.map(([x, y]) => new Vector2(x, y)))
  return new ExtrudeGeometry(s, {
    depth: h - 2 * b,
    bevelEnabled: b > 0,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments: 4,
  }).translate(0, 0, b)
}
/** A flat rectangle that faces the front (+y), its middle at the origin: for pictures and print. */
export const panel = (w: number, h: number) => new PlaneGeometry(w, h).rotateX(Math.PI / 2).rotateZ(Math.PI)
/** A round flat picture facing the front (+y). */
export const round = (r: number, seg = 64) => new CircleGeometry(r, seg).rotateX(Math.PI / 2).rotateZ(Math.PI)

/** The material of every fixture: vertex colours, metal and glow by the vertex (see `skin`), lit as the city is. `pulse` is how bright its glow is, 0 to 1. */
export const stuff = (
  u: object,
  o: { glass?: boolean; water?: boolean; map?: Texture | null; pulse?: { value: number }; opacity?: number } = {},
) => {
  const m = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.6,
    metalness: 0,
    side: DoubleSide,
    map: o.map ?? null,
    transparent: o.glass === true || o.water === true || (o.opacity ?? 0) !== 0,
    opacity: o.water ? (o.opacity ?? 0.84) : o.glass ? (o.opacity ?? 0.28) : (o.opacity ?? 1),
    depthWrite: o.glass !== true && o.water !== true,
  })
  m.onBeforeCompile = (s) => {
    if (o.pulse) {
      s.uniforms.fxPulse = o.pulse
    }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aMat; varying vec3 vMat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat;')
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vMat; uniform float uNight; ${o.water ? 'uniform float uTime;' : ''} ${o.pulse ? 'uniform float fxPulse;' : ''}`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.x;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        ${
          o.water
            ? `{ vec2 wp = vWP.xy * 5.; float tt = uTime * 1.3; float q = cos((wp.x + wp.y) * 1.1 - tt * .7) * 1.1;
          vec2 g = vec2(cos(wp.x * 1.7 + tt) * 1.7 + q, cos(wp.y * 1.9 - tt * 1.1) * 1.9 + q);
          normal = normalize(normal + mat3(viewMatrix) * vec3(g * .016, 0.)); }`
            : ''
        }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `${
          o.glass
            ? `{ float fr = pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), 3.);
          float st = smoothstep(.6, .95, sin((vWP.x * .8 + vWP.y * .8 + vWP.z * 1.6) * 2.4)) * .5 + smoothstep(.8, .98, sin((vWP.x * .8 + vWP.y * .8 + vWP.z * 1.6) * 5.1 + 1.)) * .3;
          float day = 1. - uNight * .7;
          outgoingLight += vec3(.6, .72, .85) * (fr * .4 + st * .1) * day;
          diffuseColor.a = min(.8, diffuseColor.a + (fr * .5 + st * .08) * day); }`
            : ''
        }\n#include <opaque_fragment>`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `float fxg = vMat.z; totalEmissiveRadiance += diffuseColor.rgb * (fxg >= 2. ? min(fxg, 3.) : fxg * uNight * 1.3) * ${o.pulse ? 'fxPulse' : '1.'};`,
      )
    relight(s, u)
  }
  m.customProgramCacheKey = () =>
    `fixture-${String(!!o.glass)}-${String(!!o.water)}-${String(!!o.map)}-${String(!!o.pulse)}`
  return m
}
/** A mesh that throws and catches shadows. */
export const mesh = (g: BufferGeometry, m: MeshStandardMaterial, parent?: Group | Mesh | null, shadow = true) => {
  const o = new Mesh(g, m)
  o.castShadow = shadow
  o.receiveShadow = true
  parent?.add(o)
  return o
}
/** A picture drawn with the 2d canvas, sharp at every distance. `scale`: pixels per unit of what `draw` is told. */
export const canvas = (w: number, hh: number, draw: (c: CanvasRenderingContext2D) => void, repeat = false) => {
  const el = document.createElement('canvas')
  el.width = w
  el.height = hh
  draw(must(el.getContext('2d')))
  const t = new CanvasTexture(el)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  if (repeat) {
    t.wrapS = t.wrapT = RepeatWrapping
  }
  return t
}
/** Draws a canvas picture again (and says so to the card). */
export const repaint = (t: Texture, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) => {
  const el: unknown = t.image
  if (el instanceof HTMLCanvasElement) {
    draw(must(el.getContext('2d')), el.width, el.height)
  }
  t.needsUpdate = true
}
/** A flat picture-bearing shape: its uv covers the whole of it. Paint it (white by default) to tint what is drawn. */
export const lit = (g: BufferGeometry, color = '#ffffff', metal = 0, rough = 0.5, glow = 0) =>
  skin(g, color, metal, rough, glow, true)

/** Where a fixture stands: the ground there, which way it faces, and how much smaller than made it had to be. */
export class Spot {
  readonly c: number
  readonly s: number
  readonly x: number
  readonly y: number
  readonly z: number
  readonly k: number
  readonly a: number
  constructor(x: number, y: number, z: number, k: number, a: number) {
    this.x = x
    this.y = y
    this.z = z
    this.k = k
    this.a = a
    this.c = Math.cos(a)
    this.s = Math.sin(a)
  }
  /** A place of the model, in the city. */
  at(x: number, y: number, z = 0, out = new Vector3()) {
    return out.set(
      this.x + this.k * (x * this.c - y * this.s),
      this.y + this.k * (x * this.s + y * this.c),
      this.z + this.k * z,
    )
  }
  /** A direction of the model as one of the city's. */
  dir(x: number, y: number, z = 0, out = new Vector3()) {
    return out.set(this.k * (x * this.c - y * this.s), this.k * (x * this.s + y * this.c), this.k * z)
  }
  /** Which way somebody looks who faces `h` in the model. */
  head(h: number) {
    return h + this.a
  }
  /** The direction from the model's front to the camera that looks at it: for `see.turn`. */
  get front() {
    return this.a + Math.PI / 2
  }
  /** The city's lengths for the model's. */
  len(l: number) {
    return l * this.k
  }
}
/**
 * A clearing for something `r` wide, or one a little smaller each time, the best first; the group is put in it and turned to face the middle of the town. Null if there is none.
 * The model gets smaller by the same factor (`Spot.k`) and its people keep their size.
 */
export function* settle(
  h: Here,
  group: Group,
  id: string,
  r: number,
  scales = [1, 0.84, 0.7, 0.58],
): Generator<undefined, Spot | null, void> {
  const [mx, my] = h.top.core[0] ?? h.top.main.spot
  for (const k of scales) {
    const [q] = h.clearings(r * k, 1, 1.2, true)
    yield
    if (!q) {
      continue
    }
    // The floor goes on the highest ground under the whole outline, and a little over it. A wall beside it is no ground.
    let z = q.z
    for (let i = 0; i < 16; i++) {
      for (const d of [0.5, 1]) {
        const [px, py] = [q.x + Math.cos(i * 0.3927) * r * k * 1.1 * d, q.y + Math.sin(i * 0.3927) * r * k * 1.1 * d]
        const g = h.ground(px, py)
        if (g !== null && g < q.z + 0.5) {
          z = Math.max(z, g)
        }
      }
    }
    // What is drawn can lie a little over the ground the data knows (a paved plaza): look down at the middle and the edge for the highest flat thing within reach.
    rc_.far = 3
    for (let i = 0; i < 9; i++) {
      const [px, py] =
        i !== 0 ? [q.x + Math.cos(i * 0.785) * r * k * 0.9, q.y + Math.sin(i * 0.785) * r * k * 0.9] : [q.x, q.y]
      rc_.set(o_.set(px, py, z + 2.5), d_)
      for (const hit of rc_.intersectObjects(h.w.root.children, true)) {
        if (hit.point.z > z - 0.1 && hit.point.z < z + 0.7 && (hit.face?.normal.z ?? 0) > 0.8) {
          z = Math.max(z, hit.point.z)
          break
        }
      }
    }
    z += 0.05
    h.hold({ ...q, z, r: r * k })
    // Its front looks to the most open side: where the least stands up within 12 units, the town's middle breaking ties.
    const toTown = Math.atan2(my - q.y, mx - q.x)
    let [front, best] = [toTown, Infinity]
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      let up = 0
      for (let d = 2; d <= 12; d += 2) {
        const [px, py] = [q.x + Math.cos(a) * d, q.y + Math.sin(a) * d]
        const g = h.ground(px, py)
        up += g === null ? 3 : Math.max(0, Math.max(h.above(px, py), g) - z - 0.3)
      }
      const bad = up + Math.abs(Math.atan2(Math.sin(a - toTown), Math.cos(a - toTown))) * 0.6
      if (bad < best) {
        best = bad
        front = a
      }
    }
    const a = front - Math.PI / 2
    group.position.set(q.x, q.y, z)
    group.rotation.z = a
    group.scale.setScalar(k)
    // For the pictures: where each one stands.
    ;(window.__fixtures ??= {})[id] = [q.x, q.y, z, r * k]
    ;(window.__turn ??= {})[id] = a
    return new Spot(q.x, q.y, z, k, a)
  }
  return null
}
/** Ease in and out, 0 to 1. */
export const ease = (t: number) => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}
/** A cutter: its outline `r(z)` from the tip (z = 0) up to `len`, with `flutes` grooves that wind round by `twist` radians over its length; `deep` is how much of the radius they take. */
export const fluted = (
  r: (z: number) => number,
  len: number,
  flutes: number,
  twist: number,
  deep = 0.36,
  rings = 56,
  around = 56,
  ridge?: (z: number, a: number) => number,
) => {
  const pos: Array<number> = []
  const idx: Array<number> = []
  for (let j = 0; j <= rings; j++) {
    const z = (j / rings) * len
    for (let i = 0; i < around; i++) {
      const a = (i / around) * Math.PI * 2
      const c = Math.cos(flutes * a - (twist * z) / len)
      const t = Math.min(1, Math.max(0, (c - 0.1) / 0.8))
      const k = 1 - deep * t * t * (3 - 2 * t)
      const q = r(z) * k * (ridge ? ridge(z, a) : 1)
      pos.push(Math.cos(a) * q, Math.sin(a) * q, z)
    }
  }
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < around; i++) {
      const [a, b, c, d] = [
        j * around + i,
        j * around + ((i + 1) % around),
        (j + 1) * around + i,
        (j + 1) * around + ((i + 1) % around),
      ]
      idx.push(a, b, c, b, d, c)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** People who belong to a fixture, in its own measures: `to` is what they look at (x, y), or `face` the way they look. Sitting ones sit on a seat `z` high. Returns what sends them home. */
export const people = (
  h: Here,
  at: Spot,
  list: Array<{
    x: number
    y: number
    z?: number
    to?: [number, number]
    face?: number
    does: Parameters<Here['gather']>[0][0]['does']
    who?: 'he' | 'she' | undefined
  }>,
) => {
  const make = () =>
    h.gather(
      list.map((q) => {
        const p = at.at(q.x, q.y, q.z ?? 0)
        return {
          x: p.x,
          y: p.y,
          z: p.z,
          h: at.head(q.to ? Math.atan2(q.to[1] - q.y, q.to[0] - q.x) : (q.face ?? 0)),
          does: q.does,
          who: q.who,
        }
      }),
    )
  const here = (hr: number) => hr >= 6 && hr < 23
  let off: (() => void) | null = here(h.hour) ? make() : null
  const end = () => {
    off?.()
    off = null
  }
  /** Say it each frame with the hour: they are there from six to eleven in the evening. */
  end.tick = (hr: number) => {
    if (here(hr)) {
      off ??= make()
    } else {
      end()
    }
  }
  return end
}

/** Floodlights in the ground, looking up: bronze housings with a warm lens that glows at night. */
export const floods = (pts: Array<[number, number]>, z = 0) => {
  const out: Array<BufferGeometry> = []
  for (const [x, y] of pts) {
    out.push(skin(at(cyl(0.065, 0.06, 0.04, 16), x, y, z), '#6b4a22', 0.8, 0.4))
    out.push(skin(at(cyl(0.045, 0.045, 0.012, 16), x, y, z + 0.04), '#ffe2ae', 0, 0.3, 1.7))
  }
  return out
}

/** A sign or picture made of print: a flat face of `w` by `hh` that looks to +y, its picture `px` pixels wide drawn by `draw` (told the pixels' size). */
export const printed = (
  u: object,
  w: number,
  hh: number,
  px: number,
  draw: (c: CanvasRenderingContext2D, w: number, h: number) => void,
  glow = 0,
) => {
  const [W, H] = [px, Math.round((px * hh) / w)]
  const map = canvas(W, H, (c) => draw(c, W, H))
  const m = stuff(u, { map })
  return { mesh: mesh(lit(panel(w, hh), '#ffffff', 0, 0.45, glow), m), map, material: m }
}

const BLOOM = ['#e04a5a', '#f2c230', '#f4eee2', '#8d5bd1', '#f08a3a', '#e9779f']
/** A round flower bed in a stone rim, `r` wide, standing on `z`. */
export const bed = (h: Here, x: number, y: number, r: number, z = 0.04, tones = BLOOM) => {
  const out: Array<BufferGeometry> = [
    skin(
      at(
        lathe(
          [
            [0, 0],
            [r, 0],
            [r, r * 0.4],
            [r * 0.9, r * 0.43],
            [r * 0.9, r * 0.25],
            [0, r * 0.25],
          ],
          28,
        ),
        x,
        y,
        z,
      ),
      '#a39c8e',
      0,
      0.8,
    ),
    skin(
      at(
        lathe(
          [
            [0, r * 0.25],
            [r * 0.9, r * 0.25],
            [r * 0.9, r * 0.32],
            [0, r * 0.32],
          ],
          20,
        ),
        x,
        y,
        z,
      ),
      '#3a2a20',
      0,
      0.95,
    ),
  ]
  const n = Math.round(r * 150)
  for (let i = 0; i < n; i++) {
    const [a, d] = [h.rng.next() * 6.283, Math.sqrt(h.rng.next()) * r * 0.8]
    const [px, py] = [x + Math.cos(a) * d, y + Math.sin(a) * d]
    const up = r * 0.45 + r * 0.1 * (1 - d / r) + h.rng.next() * r * 0.07
    out.push(skin(at(ball(r * 0.13, 7), px, py, z + up), '#4e8f3e', 0, 0.9))
    out.push(skin(at(ball(r * 0.07, 6), px, py, z + up + r * 0.1), tones[i % tones.length]!, 0, 0.8))
  }
  return out
}
/** A park bench of slats and cast iron, `w` long, its seat looking to -y; seat top at z = 0.16. */
export const bench = (w = 1.15) => {
  const wood = '#a7733f'
  const out: Array<BufferGeometry> = []
  for (let i = 0; i < 4; i++) {
    out.push(skin(blk(w, 0.065, 0.025, 0.006).translate(0, -0.13 + i * 0.07, 0.135), wood, 0, 0.6))
  }
  for (let i = 0; i < 3; i++) {
    out.push(skin(blk(w, 0.022, 0.07, 0.005).translate(0, 0.13, 0.23 + i * 0.085), wood, 0, 0.6))
  }
  for (const s of [-1, 1]) {
    out.push(skin(blk(0.04, 0.4, 0.14, 0.008).translate(s * (w / 2 - 0.07), 0, 0), '#2b2e33', 0.4, 0.5))
    out.push(skin(blk(0.04, 0.03, 0.4, 0.008).translate(s * (w / 2 - 0.07), 0.13, 0), '#2b2e33', 0.4, 0.5))
    out.push(skin(blk(0.04, 0.3, 0.025, 0.006).translate(s * (w / 2 - 0.07), -0.02, 0.2), '#2b2e33', 0.4, 0.5))
  }
  return out
}
/** A garden lamp: pole, a lantern of milk glass that shines at night. Foot on z = 0, the glass at `up`. */
export const lantern = (up = 1.3) => [
  skin(cyl(0.035, 0.022, up, 12), '#2b2e33', 0.4, 0.5),
  skin(cyl(0.06, 0.06, 0.05, 14), '#2b2e33', 0.4, 0.5),
  skin(
    lathe(
      [
        [0.07, 0],
        [0.09, 0.02],
        [0.1, 0.16],
        [0.07, 0.2],
        [0, 0.21],
      ],
      14,
    ).translate(0, 0, up),
    '#ffe2ae',
    0,
    0.3,
    1.2,
  ),
  skin(
    lathe(
      [
        [0.115, 0],
        [0.04, 0.07],
        [0, 0.075],
      ],
      14,
    ).translate(0, 0, up + 0.2),
    '#2b2e33',
    0.4,
    0.5,
  ),
  skin(ring(0.1, 0.008, 18, 6).translate(0, 0, up), '#2b2e33', 0.4, 0.5),
]
/** A brass plaque on a stone lectern: `place` puts the stone (and the sign, in `node`) at a spot, turned about z. */
export const lectern = (u: object, lines: Array<[string, number, string?]>, w = 0.62, hh = 0.3) => {
  const sign = printed(u, w, hh, 620, (c, W, H) => {
    c.fillStyle = '#b5893a'
    c.fillRect(0, 0, W, H)
    const g = c.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, 'rgba(255,240,190,.45)')
    g.addColorStop(0.5, 'rgba(255,240,190,0)')
    g.addColorStop(1, 'rgba(70,40,0,.35)')
    c.fillStyle = g
    c.fillRect(0, 0, W, H)
    c.strokeStyle = '#5a3d0e'
    c.lineWidth = 4
    c.strokeRect(10, 10, W - 20, H - 20)
    c.fillStyle = '#3a2606'
    c.textAlign = 'center'
    const gap = (H - 40) / lines.length
    lines.forEach(([t, px, st], i) => {
      c.font = `${st ?? ''} ${px}px Georgia, serif`
      c.fillText(t, W / 2, 20 + gap * (i + 0.72))
    })
  })
  const stone = [
    skin(blk(w + 0.08, 0.32, 0.26, 0.012, 0.02), '#8d8f8c', 0, 0.8),
    skin(blk(w + 0.08, 0.05, 0.36, 0.01).translate(0, 0, -0.18), '#7a7c79', 0, 0.8)
      .rotateX(0.5)
      .translate(0, 0, 0.4),
  ]
  const node = new Group()
  sign.mesh.position.set(0, 0.03 * Math.cos(0.5), 0.4 + 0.03 * Math.sin(0.5))
  sign.mesh.rotation.x = 0.5
  node.add(sign.mesh)
  return {
    stone,
    node,
    sign,
    /** Puts the stone's geometry and the node at x, y, z (the ground), turned `rz`. */
    place: (x: number, y: number, z: number, rz = 0) => {
      for (const g of stone) {
        at(g, x, y, z, rz)
      }
      node.position.set(x, y, z)
      node.rotation.z = rz
      return stone
    },
  }
}

/** A carved figure of the people code (it paints with `paint`) in this material's way. */
export const figure = (g: BufferGeometry) => {
  const p = g.getAttribute('paint')
  const n = p.count
  const [c, m] = [new Float32Array(n * 3), new Float32Array(n * 3)]
  for (let i = 0; i < n; i++) {
    c.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3)
    m.set([0, 0.7, Math.max(0, p.getW(i))], i * 3)
  }
  g.deleteAttribute('paint')
  g.deleteAttribute('uv')
  g.setAttribute('color', new BufferAttribute(c, 3))
  g.setAttribute('aMat', new BufferAttribute(m, 3))
  return g.index ? g.toNonIndexed() : g
}

/** A tube along a smooth line through the points. */
export const tube = (pts: Array<V3>, r: number, seg = 48, around = 6) =>
  new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), seg, r, around)
/** A coil spring along +y from y = 0 to `len`: `turns` turns of wire `wire` thick, `R` wide. */
export const coil = (len: number, R: number, turns: number, wire: number) => {
  const pts: Array<V3> = []
  const n = Math.ceil(turns * 10)
  for (let i = 0; i <= n; i++) {
    const a = (i / 10) * Math.PI * 2
    pts.push([Math.cos(a) * R, (i / n) * len, Math.sin(a) * R])
  }
  return tube(pts, wire, n * 2, 5)
}
