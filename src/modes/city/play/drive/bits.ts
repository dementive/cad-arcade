import { isMesh } from '../../../../core/surface'
import { or } from '../../../../core/must'
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  Color,
  type ColorRepresentation,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  type Material,
  Mesh,
  type Object3D,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { relight } from '../../render/shade'

/*
 * Small shapes for rooms, tools and people: metres, x to the right, y away from you, z up. Everything of one stuff in one bag becomes one mesh.
 */

export type Stuff = 'matte' | 'gloss' | 'metal' | 'glow' | 'glass'
const STUFFS: ReadonlyArray<Stuff> = ['matte', 'gloss', 'metal', 'glow', 'glass']
const isStuff = (k: string): k is Stuff => STUFFS.some((s) => s === k)
const make = (): Record<Stuff, Material> => ({
  matte: new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
  gloss: new MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.02 }),
  metal: new MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.85 }),
  glow: new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  glass: new MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.06,
    metalness: 0,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  }),
})
const stuffs: Array<Record<Stuff, Material>> = []
/** The light of the street, for whoever is out there. */
export const street: { u: object | null } = { u: null }
/** Out in the street everything is lit as the city is: the same sun, the same shadows, the same lamps. Once, before anything of set 1 is made. */
export const outdoors = (u: object) => {
  street.u = u
  const set = (stuffs[1] ??= make())
  for (const [k, m] of Object.entries(set)) {
    if (k === 'glow') {
      continue
    }
    if (k === 'glass') {
      m.opacity = 0.42
    }
    m.side = 2
    m.onBeforeCompile = (s) => relight(s, u)
    m.customProgramCacheKey = () => `live-${k}`
    m.needsUpdate = true
  }
}
/** One set for indoors (0) and one for the street (1): each is lit in its own way. */
const stuff = (s: Stuff, set = 0) => (stuffs[set] ??= make())[s]
/** The same thing for a studio: with the materials that any lamp can light. */
export const indoors = (o: Object3D) =>
  o.traverse((q) => {
    if (isMesh(q)) {
      const k = STUFFS.find((s) => stuffs[1]?.[s] === q.material)
      if (k !== undefined) {
        q.material = stuff(k, 0)
      }
    }
  })

const c_ = new Color()
const tint = <G extends BufferGeometry>(g: G, color: ColorRepresentation, k = 1): G => {
  c_.set(color).multiplyScalar(k)
  const n = g.getAttribute('position').count
  const a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    a[i * 3] = c_.r
    a[i * 3 + 1] = c_.g
    a[i * 3 + 2] = c_.b
  }
  g.setAttribute('color', new BufferAttribute(a, 3))
  return g
}
/** All of them in one, corner by corner. By hand, as a room is five hundred of these and has to be there between two pictures. */
const join = (l: Array<BufferGeometry>) => {
  let n = 0
  for (const g of l) {
    n += g.index ? g.index.count : g.getAttribute('position').count
  }
  const [p, q, c] = [new Float32Array(n * 3), new Float32Array(n * 3), new Float32Array(n * 3)]
  let k = 0
  for (const g of l) {
    const [a, b, d] = [g.getAttribute('position').array, g.getAttribute('normal').array, g.getAttribute('color').array]
    const ix = g.index?.array
    const m = ix ? ix.length : a.length / 3
    if (ix) {
      for (let i = 0; i < m; i++) {
        const j = ix[i]! * 3
        p[k] = a[j]!
        q[k] = b[j]!
        c[k++] = d[j]!
        p[k] = a[j + 1]!
        q[k] = b[j + 1]!
        c[k++] = d[j + 1]!
        p[k] = a[j + 2]!
        q[k] = b[j + 2]!
        c[k++] = d[j + 2]!
      }
    } else {
      p.set(a, k)
      q.set(b, k)
      c.set(d, k)
      k += m * 3
    }
    g.dispose()
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(p, 3))
  g.setAttribute('normal', new BufferAttribute(q, 3))
  g.setAttribute('color', new BufferAttribute(c, 3))
  return g
}
/** A box with its edges broken: forty-four triangles, and the light does the rest. */
const EDGE = (() => {
  const s: Array<[number, number, number, number]> = []
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      for (const z of [-1, 1]) {
        for (const k of [0, 1, 2]) {
          s.push([x, y, z, k])
        }
      }
    }
  }
  const at = (x: number, y: number, z: number, k: number) =>
    ((x > 0 ? 4 : 0) + (y > 0 ? 2 : 0) + (z > 0 ? 1 : 0)) * 3 + k
  const pos = (i: number) => {
    const [x, y, z, k] = s[i]!
    return [k === 0 ? x * 3 : x * 2, k === 1 ? y * 3 : y * 2, k === 2 ? z * 3 : z * 2]
  }
  const ix: Array<number> = []
  // Whichever way round looks out.
  const tri = (a: number, b: number, c: number) => {
    const [p, q, r] = [pos(a), pos(b), pos(c)]
    const [u, v] = [q.map((e, i) => e - p[i]!), r.map((e, i) => e - p[i]!)]
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!]
    if (n[0]! * p[0]! + n[1]! * p[1]! + n[2]! * p[2]! > 0) {
      ix.push(a, b, c)
    } else {
      ix.push(a, c, b)
    }
  }
  const quad = (a: number, b: number, c: number, d: number) => {
    tri(a, b, c)
    tri(a, c, d)
  }
  for (const e of [-1, 1]) {
    quad(at(e, -1, -1, 0), at(e, 1, -1, 0), at(e, 1, 1, 0), at(e, -1, 1, 0))
    quad(at(-1, e, -1, 1), at(1, e, -1, 1), at(1, e, 1, 1), at(-1, e, 1, 1))
    quad(at(-1, -1, e, 2), at(1, -1, e, 2), at(1, 1, e, 2), at(-1, 1, e, 2))
    for (const f of [-1, 1]) {
      quad(at(e, f, -1, 0), at(e, f, 1, 0), at(e, f, 1, 1), at(e, f, -1, 1))
      quad(at(e, -1, f, 0), at(e, 1, f, 0), at(e, 1, f, 2), at(e, -1, f, 2))
      quad(at(-1, e, f, 1), at(1, e, f, 1), at(1, e, f, 2), at(-1, e, f, 2))
      for (const g of [-1, 1]) {
        tri(at(e, f, g, 0), at(e, f, g, 1), at(e, f, g, 2))
      }
    }
  }
  return { s, ix: new Uint16Array(ix) }
})()
const broken = (l: number, w: number, h: number, r: number) => {
  const [p, n] = [new Float32Array(72), new Float32Array(72)]
  EDGE.s.forEach(([x, y, z, k], i) => {
    p[i * 3] = x * (l / 2 - (k === 0 ? 0 : r))
    p[i * 3 + 1] = y * (w / 2 - (k === 1 ? 0 : r))
    p[i * 3 + 2] = z * (h / 2 - (k === 2 ? 0 : r))
    n[i * 3 + k] = [x, y, z][k]!
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(p, 3))
  g.setAttribute('normal', new BufferAttribute(n, 3))
  g.setIndex(new BufferAttribute(EDGE.ix, 1))
  return g
}
/** Balls all come from the same few, stretched. */
const BALLS = [
  [10, 7],
  [20, 14],
].map(([a, b]) => new SphereGeometry(1, a, b).rotateX(Math.PI / 2))
const ball = (r: number, x: number, y: number, z: number) => {
  const o = BALLS[r < 0.036 ? 0 : 1]!
  const [a, b] = [o.getAttribute('position').array, o.getAttribute('normal').array]
  const [p, n] = [new Float32Array(a.length), new Float32Array(a.length)]
  for (let i = 0; i < a.length; i += 3) {
    p[i] = a[i]! * r * x
    p[i + 1] = a[i + 1]! * r * y
    p[i + 2] = a[i + 2]! * r * z
    const [u, v, w] = [b[i]! / x, b[i + 1]! / y, b[i + 2]! / z]
    const l = or(Math.sqrt(u * u + v * v + w * w), 1)
    n[i] = u / l
    n[i + 1] = v / l
    n[i + 2] = w / l
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(p, 3))
  g.setAttribute('normal', new BufferAttribute(n, 3))
  g.setIndex(o.index)
  return g
}
type Turn = { rx?: number; ry?: number; rz?: number }
const turn = <G extends BufferGeometry>(g: G, t: Turn, x: number, y: number, z: number): G => {
  const [rx, ry, rz] = [t.rx ?? 0, t.ry ?? 0, t.rz ?? 0]
  if (rx !== 0) {
    g.rotateX(rx)
  }
  if (ry !== 0) {
    g.rotateY(ry)
  }
  if (rz !== 0) {
    g.rotateZ(rz)
  }
  g.translate(x, y, z)
  return g
}

/** A heap of shapes. `z` of a box, a tin or a cone is its foot; of a ball its middle. */
export class Bag {
  lots: Partial<Record<Stuff, Array<BufferGeometry>>> = {}
  /** Where the next ones go. */
  ox = 0
  oy = 0
  oz = 0
  or = 0
  at(x: number, y: number, z = 0, r = 0) {
    this.ox = x
    this.oy = y
    this.oz = z
    this.or = r
    return this
  }
  put(g: BufferGeometry, color: ColorRepresentation, s: Stuff = 'matte', k = 1) {
    tint(g, color, k)
    if (this.or !== 0) {
      g.rotateZ(this.or)
    }
    g.translate(this.ox, this.oy, this.oz)
    ;(this.lots[s] ??= []).push(g)
    return this
  }
  box(
    x: number,
    y: number,
    z: number,
    l: number,
    w: number,
    h: number,
    color: ColorRepresentation,
    s: Stuff = 'matte',
    o: Turn & { r?: number; k?: number } = {},
  ) {
    const r = Math.min(o.r ?? 0.018, l / 2.02, w / 2.02, h / 2.02)
    const g =
      r > 0.034 ? new RoundedBoxGeometry(l, w, h, 2, r) : r > 0.0015 ? broken(l, w, h, r) : new BoxGeometry(l, w, h)
    return this.put(turn(g, o, x, y, z + h / 2), color, s, o.k)
  }
  tin(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    color: ColorRepresentation,
    s: Stuff = 'matte',
    o: Turn & { top?: number; n?: number; k?: number } = {},
  ) {
    return this.put(
      turn(new CylinderGeometry(o.top ?? r, r, h, o.n ?? 24).rotateX(Math.PI / 2), o, x, y, z + h / 2),
      color,
      s,
      o.k,
    )
  }
  cone(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    color: ColorRepresentation,
    s: Stuff = 'matte',
    o: Turn & { n?: number } = {},
  ) {
    return this.put(turn(new ConeGeometry(r, h, o.n ?? 20).rotateX(Math.PI / 2), o, x, y, z + h / 2), color, s)
  }
  ball(
    x: number,
    y: number,
    z: number,
    r: number,
    color: ColorRepresentation,
    s: Stuff = 'matte',
    o: Turn & { sx?: number; sy?: number; sz?: number; k?: number } = {},
  ) {
    return this.put(turn(ball(r, o.sx ?? 1, o.sy ?? 1, o.sz ?? 1), o, x, y, z), color, s, o.k)
  }
  pill(
    x: number,
    y: number,
    z: number,
    r: number,
    l: number,
    color: ColorRepresentation,
    s: Stuff = 'matte',
    o: Turn = {},
  ) {
    return this.put(turn(new CapsuleGeometry(r, l, 6, 14).rotateX(Math.PI / 2), o, x, y, z), color, s)
  }
  ring(
    x: number,
    y: number,
    z: number,
    r: number,
    t: number,
    color: ColorRepresentation,
    s: Stuff = 'matte',
    o: Turn & { arc?: number; n?: number } = {},
  ) {
    return this.put(turn(new TorusGeometry(r, t, 10, o.n ?? 30, o.arc), o, x, y, z), color, s)
  }
  /** Turned on a lathe: (radius, height) pairs. */
  spun(
    x: number,
    y: number,
    z: number,
    p: Array<[number, number]>,
    color: ColorRepresentation,
    s: Stuff = 'matte',
    o: Turn = {},
  ) {
    return this.put(
      turn(
        new LatheGeometry(
          p.map(([a, b]) => new Vector2(a, b)),
          28,
        ).rotateX(Math.PI / 2),
        o,
        x,
        y,
        z,
      ),
      color,
      s,
    )
  }
  /** A flat outline with some thickness, standing on z. */
  cut(
    p: Array<[number, number]>,
    z: number,
    h: number,
    color: ColorRepresentation,
    s: Stuff = 'matte',
    o: Turn & { x?: number; y?: number; bevel?: number } = {},
  ) {
    const q = new Shape(p.map(([a, b]) => new Vector2(a, b)))
    const b = o.bevel ?? 0
    return this.put(
      turn(
        new ExtrudeGeometry(q, {
          depth: h - b * 2,
          bevelEnabled: b > 0,
          bevelSize: b,
          bevelThickness: b,
          bevelSegments: 2,
          curveSegments: 12,
        }),
        o,
        o.x ?? 0,
        o.y ?? 0,
        z + b,
      ),
      color,
      s,
    )
  }
  done(shade = true, set = 0) {
    const g = new Group()
    for (const [s, l] of Object.entries(this.lots)) {
      if (!isStuff(s)) {
        continue
      }
      const m = new Mesh(join(l), stuff(s, set))
      m.castShadow = shade && s !== 'glow' && s !== 'glass'
      m.receiveShadow = s !== 'glow'
      if (s === 'glass') {
        m.renderOrder = 2
      }
      g.add(m)
    }
    this.lots = {}
    return g
  }
}
export const drop = (o: Object3D) =>
  o.traverse((q) => {
    if (isMesh(q)) {
      q.geometry.dispose()
    }
  })
