// The 3D models of Bar Stock: the machine, drills, goods, finds, people and signs.
import { isMesh } from '../../core/surface'
import { must } from '../../core/must'
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  LatheGeometry,
  Line,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  Path,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
  TorusGeometry,
  Vector2,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Find } from './finds'
import type { Look } from './look'

/** All the models need of the look: a material lit the way the place is. */
export type Lit = Pick<Look, 'lit'>
import type { Levels } from './rules'

export const canvas = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(must(c.getContext('2d')))
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}
const box = (x: number, y: number, z: number, r = 0.03) =>
  new RoundedBoxGeometry(x, y, z, 3, Math.min(r, x / 2.01, y / 2.01, z / 2.01))
const cyl = (r: number, h: number, n = 24, r2 = r) => new CylinderGeometry(r, r2, h, n)
const put = (g: BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
  g.applyMatrix4(new Matrix4().makeRotationFromEuler(new Object3D().rotation.set(rx, ry, rz)).setPosition(x, y, z))
const join = (...list: Array<BufferGeometry>) => {
  const flat = list.map((g) => (g.index ? g.toNonIndexed() : g))
  for (const g of flat) {
    for (const k of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'uv'].includes(k)) {
        g.deleteAttribute(k)
      }
    }
  }
  return mergeGeometries(flat)
}
const add = <M extends MeshStandardMaterial | MeshBasicMaterial>(
  to: Object3D,
  g: BufferGeometry,
  m: M,
  x = 0,
  y = 0,
  z = 0,
) => {
  const mesh = new Mesh(g, m)
  mesh.position.set(x, y, z)
  to.add(mesh)
  return mesh
}

export const isTexture = (v: unknown): v is Texture => v instanceof Texture
export const isLine = (o: Object3D): o is Line => o instanceof Line

/**
 * Makes one mesh per material of everything in `root` that never moves by itself: each separate thing costs time in every
 * frame, however small it is. `moves` are left alone, with all that is on them.
 */
export const melt = (root: Object3D, moves: Array<Object3D> = []) => {
  root.updateMatrixWorld(true)
  const back = root.matrixWorld.clone().invert()
  const piles = new Map<Material, Array<BufferGeometry>>()
  const walk = (o: Object3D) => {
    for (const c of o.children.slice()) {
      if (!moves.includes(c) && c.visible) {
        walk(c)
      }
    }
    if (o === root || o.children.length !== 0) {
      return
    }
    if (!isMesh(o)) {
      if (o.type === 'Group') {
        o.removeFromParent()
      }
      return
    }
    if (
      o instanceof InstancedMesh ||
      Array.isArray(o.material) ||
      o.material.transparent ||
      o.renderOrder !== 0 ||
      !o.geometry.hasAttribute('uv')
    ) {
      return
    }
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(
      back.clone().multiply(o.matrixWorld),
    )
    piles.set(o.material, [...(piles.get(o.material) ?? []), g])
    o.removeFromParent()
  }
  walk(root)
  for (const [m, list] of piles) {
    root.add(new Mesh(join(...list), m))
  }
}

/** A twist drill along +X, tip at `long`. Two flutes, and a proper point. */
export const drillGeometry = (r: number, long: number, turns: number, around = 36, along = 44) => {
  const tip = r * 0.75
  const pos: Array<number> = []
  const index: Array<number> = []
  for (let j = 0; j <= along; j++) {
    for (let i = 0; i <= around; i++) {
      const x = (j / along) * long
      const a = (i / around) * Math.PI * 2
      const f = Math.abs(Math.cos(a))
      // Land, then a deep round flute.
      const flute = f > 0.93 ? 1 : 0.42 + 0.5 * f ** 1.6
      const taper = Math.min(1, Math.max(0.02, (long - x) / tip))
      const q = r * flute * taper * (x < 0.02 ? 0.9 : 1)
      const w = a + (x / long) * turns * Math.PI * 2
      pos.push(x, Math.cos(w) * q, Math.sin(w) * q)
      if (i < around && j < along) {
        const k = i + j * (around + 1)
        index.push(k, k + around + 1, k + 1, k + 1, k + around + 1, k + around + 2)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(Float32Array.from(pos), 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

const YELLOW = '#ffb612'
const BITS = [
  ['#a9b0b8', 0.9, 0.35],
  ['#cfd6de', 1, 0.2],
  ['#e0a94a', 1, 0.22],
  ['#5d6672', 1, 0.16],
  ['#7b4bb8', 1, 0.2],
  ['#ffe08a', 1, 0.08],
] as const

/** The machine. Faces +X; the scene turns it. */
export class Machine {
  root = new Group()
  /** Everything that shakes and leans. */
  body = new Group()
  nose = new Group()
  belly = new Group()
  private readonly bits: Array<Mesh<BufferGeometry, MeshStandardMaterial>> = []
  private readonly treads: InstancedMesh
  private readonly wheels: InstancedMesh
  private readonly heap: Mesh
  private readonly armour = new Group()
  private readonly tank: Mesh
  private readonly lamps: Array<Mesh> = []
  jets: Array<{ at: Object3D; flame: Mesh; core: Mesh }> = []
  head = new Group()
  gary = new Group()
  private readonly m = new Matrix4()
  private readonly o = new Object3D()

  constructor(look: Lit) {
    const own = { own: 0.42, out: true }
    const paint = look.lit({ color: YELLOW, roughness: 0.32, metalness: 0.1 }, own)
    const dark = look.lit({ color: '#23262d', roughness: 0.55, metalness: 0.4 }, own)
    const rubber = look.lit({ color: '#17181c', roughness: 0.85, metalness: 0 }, own)
    const steel = look.lit({ color: '#b9c2cc', roughness: 0.25, metalness: 1 }, own)
    const red = look.lit({ color: '#d2342b', roughness: 0.35, metalness: 0.15 }, own)
    const glass = look.lit(
      { color: '#9fdcff', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.24 },
      { own: 0.7, out: true },
    )
    const skin = look.lit({ color: '#e0a07a', roughness: 0.7 }, own)
    const white = look.lit({ color: '#f3f0e6', roughness: 0.5 }, own)
    this.root.add(this.body)
    const b = this.body

    // Hull: a tub, a stripe and a counterweight.
    const tub = new Shape([
      new Vector2(-0.35, -0.12),
      new Vector2(0.3, -0.12),
      new Vector2(0.37, -0.02),
      new Vector2(0.33, 0.1),
      new Vector2(-0.33, 0.1),
      new Vector2(-0.38, 0.02),
    ])
    add(
      b,
      new ExtrudeGeometry(tub, { depth: 0.42, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 3 }).translate(
        0,
        0,
        -0.21,
      ),
      paint,
    )
    add(b, box(0.5, 0.035, 0.475, 0.01), dark, -0.02, -0.015)
    // Cab with somebody in it.
    const dome = new LatheGeometry(
      [
        new Vector2(0.155, 0),
        new Vector2(0.158, 0.08),
        new Vector2(0.135, 0.17),
        new Vector2(0.08, 0.225),
        new Vector2(0, 0.24),
      ],
      28,
    )
    add(b, cyl(0.17, 0.035, 28), dark, 0.15, 0.115)
    add(b, dome, glass, 0.15, 0.13)
    this.head.position.set(0.15, 0.2, 0)
    b.add(this.head)
    add(this.head, new SphereGeometry(0.066, 18, 14), skin)
    add(this.head, new SphereGeometry(0.078, 18, 10, 0, 7, 0, 1.45), white, -0.004, 0.018)
    add(this.head, put(cyl(0.094, 0.012, 20), 0.012, 0.022, 0), white)
    add(
      this.head,
      box(0.03, 0.026, 0.105, 0.012),
      look.lit({ color: '#7fd0ff', roughness: 0.1, metalness: 0.2 }, { own: 0.9, out: true }),
      0.056,
      0.008,
    )
    add(this.head, box(0.036, 0.03, 0.08, 0.014), look.lit({ color: '#6a4a33', roughness: 0.9 }, own), 0.046, -0.038)
    add(b, box(0.12, 0.09, 0.15, 0.03), look.lit({ color: '#2d5fa8', roughness: 0.8 }, own), 0.13, 0.125)
    // The bin, and whatever is in it.
    const bin = join(
      put(box(0.34, 0.17, 0.025, 0.008), 0, 0, 0.2),
      put(box(0.34, 0.17, 0.025, 0.008), 0, 0, -0.2),
      put(box(0.025, 0.17, 0.4, 0.008), -0.165),
      put(box(0.025, 0.17, 0.4, 0.008), 0.165),
      put(box(0.33, 0.02, 0.4, 0.008), 0, -0.075),
    )
    add(b, bin, dark, -0.18, 0.195)
    add(
      b,
      put(join(put(box(0.36, 0.022, 0.03, 0.008), 0, 0, 0.2), put(box(0.36, 0.022, 0.03, 0.008), 0, 0, -0.2)), 0, 0, 0),
      paint,
      -0.18,
      0.285,
    )
    const lump = new IcosahedronGeometry(0.17, 3)
    const p = lump.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      p.setXYZ(
        i,
        p.getX(i) * 0.86,
        p.getY(i) * 0.55 * (1 + Math.sin(p.getX(i) * 90 + p.getZ(i) * 70) * 0.16),
        p.getZ(i) * 1.05,
      )
    }
    lump.computeVertexNormals()
    this.heap = add(
      b,
      lump,
      look.lit({ color: '#c9a65c', roughness: 0.35, metalness: 0.8, flatShading: true }, own),
      -0.18,
      0.2,
    )
    // Fuel drum behind the bin, low down.
    this.tank = add(
      b,
      put(
        join(
          cyl(0.085, 0.36, 22),
          put(new TorusGeometry(0.086, 0.007, 8, 22), 0, 0.09, 0, Math.PI / 2),
          put(new TorusGeometry(0.086, 0.007, 8, 22), 0, -0.09, 0, Math.PI / 2),
        ),
        0,
        0,
        0,
        Math.PI / 2,
      ),
      red,
      -0.4,
      0.045,
    )
    // Lamps on the roof bar.
    add(b, put(cyl(0.012, 0.3, 10), 0, 0, 0, Math.PI / 2), dark, 0.02, 0.34)
    add(b, join(put(cyl(0.01, 0.16, 8), 0, 0, 0.14), put(cyl(0.01, 0.16, 8), 0, 0, -0.14)), dark, 0.02, 0.26)
    const lampLit = new MeshBasicMaterial({ color: '#fff3d2', toneMapped: false })
    lampLit.color.multiplyScalar(2.6)
    for (const z of [0.09, -0.09, 0, 0.17, -0.17]) {
      const l = add(b, put(cyl(0.032, 0.045, 16, 0.024), 0, 0, 0, 0, 0, -Math.PI / 2), dark, 0.04, 0.34, z)
      add(l, put(cyl(0.027, 0.008, 16), 0.026, 0, 0, 0, 0, -Math.PI / 2), lampLit)
      this.lamps.push(l)
    }
    // Plates: more of them the more was paid.
    for (let i = 0; i < 5; i++) {
      add(this.armour, box(0.13, 0.17 + (i % 2) * 0.015, 0.02, 0.012), steel, -0.29 + i * 0.145, 0.0, 0.245)
    }
    b.add(this.armour)
    // Running gear.
    const track = new Shape()
    const [L, T] = [0.25, 0.098]
    track
      .moveTo(-L, -T)
      .lineTo(L, -T)
      .absarc(L, 0, T, -Math.PI / 2, Math.PI / 2, false)
      .lineTo(-L, T)
      .absarc(-L, 0, T, Math.PI / 2, (Math.PI * 3) / 2, false)
    const inner = new Path()
    const t2 = T - 0.022
    inner
      .moveTo(-L, -t2)
      .lineTo(L, -t2)
      .absarc(L, 0, t2, -Math.PI / 2, Math.PI / 2, false)
      .lineTo(-L, t2)
      .absarc(-L, 0, t2, Math.PI / 2, (Math.PI * 3) / 2, false)
    track.holes.push(inner)
    const belt = new ExtrudeGeometry(track, { depth: 0.13, bevelEnabled: false, curveSegments: 12 })
    const wheel = join(
      put(cyl(0.07, 0.1, 22), 0, 0, 0, Math.PI / 2),
      put(cyl(0.03, 0.125, 12), 0, 0, 0, Math.PI / 2),
      ...[0, 1, 2, 3, 4].map((i) =>
        put(cyl(0.009, 0.122, 8), Math.cos(i * 1.2566) * 0.048, Math.sin(i * 1.2566) * 0.048, 0, Math.PI / 2),
      ),
    )
    for (const z of [0.2, -0.2]) {
      add(b, belt, rubber, 0, -0.232, z - 0.065)
    }
    this.wheels = new InstancedMesh(wheel, steel, 8)
    this.wheels.frustumCulled = false
    b.add(this.wheels)
    this.treads = new InstancedMesh(new BoxGeometry(0.034, 0.018, 0.142), rubber, 48)
    this.treads.frustumCulled = false
    b.add(this.treads)
    // Drills: one ahead, one below. Only the one in use is out.
    for (const [g, at] of [
      [this.nose, [0.33, -0.05]],
      [this.belly, [0, -0.12]],
    ] as const) {
      g.position.set(at[0], at[1], 0)
      b.add(g)
      add(g, put(cyl(0.14, 0.09, 24, 0.16), 0.03, 0, 0, 0, 0, -Math.PI / 2), dark)
      add(g, put(cyl(0.1, 0.07, 24, 0.12), 0.1, 0, 0, 0, 0, -Math.PI / 2), steel)
      const bit = add(
        g,
        drillGeometry(0.21, 0.5, 1.1),
        look.lit({ color: '#cfd6de', roughness: 0.2, metalness: 1, side: DoubleSide }, own),
        0.1,
      )
      this.bits.push(bit)
    }
    this.belly.rotation.z = -Math.PI / 2
    // Thrusters, one each side.
    const flame = new MeshBasicMaterial({
      color: '#4fb4ff',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      toneMapped: false,
      side: DoubleSide,
    })
    flame.color.multiplyScalar(1.7)
    const core = new MeshBasicMaterial({
      color: '#e6f7ff',
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      toneMapped: false,
    })
    core.color.multiplyScalar(2)
    for (const [x, z] of [
      [-0.36, 0.17],
      [0.3, 0.17],
      [-0.36, -0.17],
      [0.3, -0.17],
    ] as const) {
      const at = new Object3D()
      at.position.set(x, -0.1, z)
      b.add(at)
      add(at, cyl(0.042, 0.13, 18, 0.062), steel)
      add(at, cyl(0.05, 0.05, 18), dark, 0, 0.07)
      const f = add(at, new CylinderGeometry(0.05, 0.012, 1, 18, 1, true).translate(0, -0.5, 0), flame, 0, -0.06)
      const c = add(at, new CylinderGeometry(0.026, 0.004, 1, 12, 1, true).translate(0, -0.5, 0), core, 0, -0.06)
      this.jets.push({ at, flame: f, core: c })
    }
    melt(this.head)
    melt(b, [
      this.head,
      this.nose,
      this.belly,
      this.heap,
      this.tank,
      this.armour,
      this.wheels,
      this.treads,
      ...this.lamps,
      ...this.jets.map((j) => j.at),
    ])
    for (const j of this.jets) {
      melt(j.at, [j.flame, j.core])
    }
    // Somebody on the back, later.
    this.gary.visible = false
    b.add(this.gary)
  }

  dress(levels: Levels) {
    const [color, metal, rough] = BITS[levels.drill]!
    for (const bit of this.bits) {
      const m = bit.material
      m.color.set(color)
      m.metalness = metal
      m.roughness = rough
      const s = 0.86 + levels.drill * 0.055
      bit.scale.set(0.9 + levels.drill * 0.03, s, s)
    }
    this.tank.scale.set(0.8 + levels.tank * 0.09, 1, 0.8 + levels.tank * 0.09)
    this.armour.visible = levels.armour > 0
    this.armour.children.forEach((c, i) => {
      c.visible = i < levels.armour
    })
    this.lamps.forEach((l, i) => {
      l.visible = i <= levels.lights
      l.position.y = 0.34
      l.scale.setScalar(1 + (i !== 0 ? 0 : 0) + levels.lights * 0.03)
    })
    this.jets.forEach((j) => j.at.scale.setScalar(0.85 + levels.jets * 0.08))
  }

  /** `out` is how far each drill is out, 0 to 1; `ground` how far the tracks have run. */
  pose(o: {
    nose: number
    belly: number
    spin: number
    roll: number
    load: number
    thrust: number
    time: number
    gary: boolean
  }) {
    this.nose.scale.x = 0.35 + 0.65 * o.nose
    this.belly.scale.x = 0.02 + 0.98 * o.belly
    this.belly.visible = o.belly > 0.03
    this.bits[0]!.rotation.x = this.bits[1]!.rotation.x = -o.spin
    const [L, T] = [0.25, 0.103]
    for (let i = 0; i < 8; i++) {
      this.wheels.setMatrixAt(
        i,
        this.m.makeRotationZ(-o.roll / 0.098).setPosition([-L, -0.085, 0.085, L][i % 4]!, -0.232, i < 4 ? 0.2 : -0.2),
      )
    }
    this.wheels.instanceMatrix.needsUpdate = true
    const all = L * 4 + T * Math.PI * 2
    for (let i = 0; i < 48; i++) {
      const side = i < 24 ? 0.2 : -0.2
      let s = (((((i % 24) / 24) * all - o.roll) % all) + all) % all
      let x: number
      let y: number
      let a: number
      if (s < L * 2) {
        ;[x, y, a] = [-L + s, T, 0]
      } else if ((s -= L * 2) < T * Math.PI) {
        ;[x, y, a] = [L + Math.sin(s / T) * T, Math.cos(s / T) * T, -s / T]
      } else if ((s -= T * Math.PI) < L * 2) {
        ;[x, y, a] = [L - s, -T, Math.PI]
      } else {
        s -= L * 2
        ;[x, y, a] = [-L - Math.sin(s / T) * T, -Math.cos(s / T) * T, Math.PI - s / T]
      }
      this.o.position.set(x, y - 0.232, side)
      this.o.rotation.set(0, 0, a)
      this.o.updateMatrix()
      this.treads.setMatrixAt(i, this.m.copy(this.o.matrix))
    }
    this.treads.instanceMatrix.needsUpdate = true
    this.heap.visible = o.load > 0.02
    this.heap.position.y = 0.12 + Math.min(1, o.load) * 0.12
    this.heap.scale.setScalar(0.72 + Math.min(1, o.load) * 0.24)
    for (const [i, j] of this.jets.entries()) {
      const f = o.thrust * (0.86 + Math.sin(o.time * 61 + i * 2) * 0.1 + Math.sin(o.time * 97 + i) * 0.08)
      j.flame.visible = j.core.visible = f > 0.03
      j.flame.scale.set(1 + f * 0.25, 0.1 + f * 0.62, 1 + f * 0.25)
      j.core.scale.set(1, 0.05 + f * 0.36, 1)
    }
    this.gary.visible = o.gary
  }
}

/** The things to be found, as shapes that can be told apart in the dark. All about 0.4 across. */
export const goodShapes = (): Array<BufferGeometry> => {
  const hex = (r: number, h: number) => cyl(r, h, 6)
  const ring = (r: number, r2: number, h: number) => {
    const s = new Shape().absarc(0, 0, r, 0, Math.PI * 2, false)
    s.holes.push(new Path().absarc(0, 0, r2, 0, Math.PI * 2, true))
    return new ExtrudeGeometry(s, {
      depth: h,
      bevelSize: 0.012,
      bevelThickness: 0.012,
      bevelSegments: 1,
      curveSegments: 18,
    }).translate(0, 0, -h / 2)
  }
  const insert = (n: number, r: number, h: number, squash = 1) => {
    const pts = Array.from(
      { length: n },
      (_, i) => new Vector2(Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r * squash),
    )
    const s = new Shape(pts)
    s.holes.push(new Path().absarc(0, 0, r * 0.26, 0, Math.PI * 2, true))
    return new ExtrudeGeometry(s, {
      depth: h,
      bevelSize: 0.022,
      bevelThickness: 0.02,
      bevelSegments: 2,
      curveSegments: 12,
    }).translate(0, 0, -h / 2)
  }
  const nut = (r: number, h: number) => {
    const s = new Shape(
      Array.from({ length: 6 }, (_, i) => new Vector2(Math.cos(i * 1.0472) * r, Math.sin(i * 1.0472) * r)),
    )
    s.holes.push(new Path().absarc(0, 0, r * 0.52, 0, Math.PI * 2, true))
    return new ExtrudeGeometry(s, {
      depth: h,
      bevelSize: 0.014,
      bevelThickness: 0.014,
      bevelSegments: 2,
      curveSegments: 14,
    }).translate(0, 0, -h / 2)
  }
  return [
    box(0.34, 0.2, 0.22, 0.03),
    put(cyl(0.12, 0.34, 22), 0, 0, 0, 0, 0, 1.2),
    nut(0.18, 0.13),
    ring(0.17, 0.1, 0.2),
    box(0.4, 0.13, 0.13, 0.012),
    put(drillGeometry(0.075, 0.46, 1.8, 20, 22), -0.23),
    insert(4, 0.2, 0.08, 0.62),
    put(hex(0.13, 0.3), 0, 0, 0, 0.3, 0, 0.9),
    join(insert(3, 0.2, 0.07)),
    new OctahedronGeometry(0.17, 0).scale(0.92, 1.15, 0.92),
  ]
}

/** One-off things, about 0.55 across, in the round. */
export const findModel = (look: Lit, shape: Find['shape']) => {
  const g = new Group()
  const o = { own: 0.012, out: true }
  const steel = look.lit({ color: '#cdd5dd', roughness: 0.22, metalness: 1 }, o)
  const dark = look.lit({ color: '#2a2d33', roughness: 0.6, metalness: 0.3 }, o)
  const red = look.lit({ color: '#d8342c', roughness: 0.4 }, o)
  const paper = look.lit({ color: '#dfeaf5', roughness: 0.85, side: DoubleSide }, o)
  if (shape === 'paper') {
    add(g, put(cyl(0.075, 0.56, 18), 0, 0, 0, 0, 0, 1.35), paper)
    add(g, put(new TorusGeometry(0.078, 0.012, 8, 18), 0, 0, 0, 0, 1.57, -0.22), red)
    add(
      g,
      new PlaneGeometry(0.3, 0.2).translate(0.1, -0.14, 0.04),
      look.lit({ color: '#4f83c4', roughness: 0.8, side: DoubleSide }, o),
    )
  } else if (shape === 'mug') {
    add(
      g,
      new LatheGeometry(
        [
          new Vector2(0, -0.17),
          new Vector2(0.14, -0.17),
          new Vector2(0.15, 0.17),
          new Vector2(0.13, 0.17),
          new Vector2(0.12, -0.13),
          new Vector2(0, -0.13),
        ],
        26,
      ),
      look.lit({ color: '#f4efe2', roughness: 0.3 }, o),
    )
    add(
      g,
      put(new TorusGeometry(0.085, 0.024, 10, 20, 3.4), 0.15, 0, 0, 0, 0, -1.7),
      look.lit({ color: '#f4efe2', roughness: 0.3 }, o),
    )
    add(g, cyl(0.125, 0.02, 22), look.lit({ color: '#23140b', roughness: 0.1 }, o), 0, 0.11)
    add(g, box(0.12, 0.1, 0.02, 0.01), red, 0, 0, 0.148)
  } else if (shape === 'caliper') {
    add(g, box(0.62, 0.05, 0.03, 0.006), steel)
    add(
      g,
      join(
        put(box(0.05, 0.24, 0.03, 0.01), -0.27, -0.1),
        put(box(0.05, 0.24, 0.032, 0.01), -0.08, -0.1),
        put(box(0.035, 0.12, 0.03, 0.01), -0.27, 0.07),
        put(box(0.035, 0.12, 0.032, 0.01), -0.08, 0.07),
      ),
      steel,
    )
    add(g, box(0.2, 0.11, 0.055, 0.015), dark, 0, 0)
    add(g, box(0.12, 0.055, 0.06, 0.006), look.lit({ color: '#b9d6b0', roughness: 0.3 }, o), 0, 0.01)
  } else if (shape === 'socket') {
    const s = new Shape().absarc(0, 0, 0.14, 0, Math.PI * 2, false)
    s.holes.push(
      new Path(
        Array.from({ length: 6 }, (_, i) => new Vector2(Math.cos(i * 1.0472) * 0.085, Math.sin(i * 1.0472) * 0.085)),
      ),
    )
    add(
      g,
      put(
        new ExtrudeGeometry(s, {
          depth: 0.24,
          bevelSize: 0.012,
          bevelThickness: 0.012,
          bevelSegments: 2,
          curveSegments: 22,
        }).translate(0, 0, -0.12),
        0,
        0,
        0,
        -0.5,
        0.5,
      ),
      steel,
    )
  } else if (shape === 'glasses') {
    const lens = look.lit({ color: '#a8e4ff', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.55 }, o)
    for (const x of [-0.14, 0.14]) {
      add(g, put(cyl(0.12, 0.02, 22), x, 0, 0, Math.PI / 2).scale(1, 0.78, 1), lens)
    }
    add(
      g,
      join(
        ...[-0.14, 0.14].map((x) => put(new TorusGeometry(0.12, 0.014, 8, 24), x).scale(1, 0.78, 1)),
        put(box(0.07, 0.025, 0.025, 0.01), 0, 0.03),
        put(box(0.02, 0.02, 0.34, 0.008), 0.27, 0.03, -0.17),
        put(box(0.02, 0.02, 0.34, 0.008), -0.27, 0.03, -0.17),
      ),
      dark,
    )
  } else if (shape === 'key') {
    add(g, join(put(cyl(0.032, 0.5, 6), 0, 0, 0, 0, 0, Math.PI / 2), put(cyl(0.032, 0.18, 6), -0.24, -0.08)), steel)
    add(g, put(cyl(0.05, 0.16, 12), 0.18, 0, 0, 0, 0, Math.PI / 2), red)
  } else if (shape === 'phone') {
    add(g, box(0.22, 0.42, 0.04, 0.03), dark)
    add(
      g,
      box(0.19, 0.36, 0.01, 0.004),
      look.lit({ color: '#66c8ff', emissive: '#3aa0e0', emissiveIntensity: 0.9, roughness: 0.1 }, o),
      0,
      0,
      0.02,
    )
  } else if (shape === 'badge') {
    add(g, box(0.34, 0.24, 0.02, 0.02), look.lit({ color: '#f7f3e4', roughness: 0.4 }, o))
    add(g, box(0.09, 0.12, 0.025, 0.01), look.lit({ color: '#6d8fb8', roughness: 0.6 }, o), -0.09, -0.01)
    add(g, box(0.34, 0.05, 0.024, 0.01), red, 0, 0.095)
    add(g, put(new TorusGeometry(0.05, 0.012, 8, 16), 0, 0.17), dark)
  } else if (shape === 'part') {
    add(
      g,
      join(
        box(0.34, 0.12, 0.26, 0.012),
        put(box(0.13, 0.2, 0.26, 0.012), -0.1, 0.13),
        put(cyl(0.05, 0.14, 18), 0.09, 0.09, 0),
      ),
      steel,
    )
  } else {
    add(g, box(0.5, 0.28, 0.28, 0.03), red)
    add(g, box(0.52, 0.03, 0.3, 0.01), steel, 0, 0.04)
    add(g, put(new TorusGeometry(0.07, 0.015, 8, 16, Math.PI), 0, 0.14), dark)
    add(g, box(0.06, 0.06, 0.02, 0.01), steel, 0, 0.02, 0.145)
  }
  return g
}

/** A person of few parts. `kind` picks the clothes. */
export const person = (look: Lit, o: { shirt: string; hat: string; beard?: string; own?: number }) => {
  const g = new Group()
  const l = { own: o.own ?? 0.12, out: true }
  const cloth = look.lit({ color: o.shirt, roughness: 0.85 }, l)
  const trousers = look.lit({ color: '#2b3347', roughness: 0.9 }, l)
  const skin = look.lit({ color: '#d99a74', roughness: 0.7 }, l)
  const boots = look.lit({ color: '#241b16', roughness: 0.7 }, l)
  add(
    g,
    join(
      put(new CapsuleGeometry(0.045, 0.16, 4, 10), 0.055, 0.14),
      put(new CapsuleGeometry(0.045, 0.16, 4, 10), -0.055, 0.14),
    ),
    trousers,
  )
  add(
    g,
    join(put(box(0.075, 0.05, 0.12, 0.02), 0.055, 0.025, 0.02), put(box(0.075, 0.05, 0.12, 0.02), -0.055, 0.025, 0.02)),
    boots,
  )
  add(g, new CapsuleGeometry(0.095, 0.13, 6, 14), cloth, 0, 0.36)
  const arms = [-1, 1].map((s) => {
    const a = new Group()
    a.position.set(s * 0.115, 0.44, 0)
    add(a, new CapsuleGeometry(0.032, 0.15, 4, 8).translate(0, -0.09, 0), cloth)
    add(a, new SphereGeometry(0.036, 10, 8), skin, 0, -0.19)
    g.add(a)
    return a
  })
  const head = new Group()
  head.position.y = 0.57
  g.add(head)
  add(head, new SphereGeometry(0.08, 18, 14), skin)
  const hat = look.lit({ color: o.hat, roughness: 0.6 }, l)
  add(head, new SphereGeometry(0.088, 18, 10, 0, 7, 0, 1.5), hat, 0, 0.016)
  add(head, box(0.1, 0.014, 0.09, 0.006), hat, 0, 0.022, 0.09)
  const eye = new MeshBasicMaterial({ color: '#15161c' })
  add(
    head,
    join(
      put(new SphereGeometry(0.011, 8, 6), 0.03, 0.002, 0.075),
      put(new SphereGeometry(0.011, 8, 6), -0.03, 0.002, 0.075),
    ),
    eye,
  )
  if (o.beard) {
    const b = new SphereGeometry(0.075, 16, 12)
    b.scale(1, 1.75, 0.75)
    add(head, b, look.lit({ color: o.beard, roughness: 1 }, l), 0, -0.095, 0.03)
    add(head, new SphereGeometry(0.016, 8, 8), skin, 0, -0.012, 0.085)
  } else {
    add(head, new SphereGeometry(0.015, 8, 8), skin, 0, -0.014, 0.084)
  }
  melt(head)
  melt(g, [...arms, head])
  return { root: g, arms, head }
}

const FONT = "900 $ 'Avenir Next Condensed', 'Arial Narrow', Impact, sans-serif"
export const sign = (w: number, h: number, lines: Array<[string, number]>, paper: string, ink: string, border = ink) =>
  canvas(Math.round(w * 256), Math.round(h * 256), (g) => {
    const [W, H] = [g.canvas.width, g.canvas.height]
    g.fillStyle = paper
    g.fillRect(0, 0, W, H)
    g.strokeStyle = border
    g.lineWidth = H * 0.05
    g.strokeRect(H * 0.05, H * 0.05, W - H * 0.1, H - H * 0.1)
    g.fillStyle = ink
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const all = lines.reduce((s, l) => s + l[1], 0)
    let y = H * 0.12
    for (const [text, share] of lines) {
      const room = (H * 0.76 * share) / all
      let size = room * 0.95
      g.font = FONT.replace('$', `${size}px`)
      const wide = g.measureText(text).width
      if (wide > W * 0.88) {
        size *= (W * 0.88) / wide
        g.font = FONT.replace('$', `${size}px`)
      }
      g.fillText(text, W / 2, y + room / 2 + size * 0.04)
      y += room
    }
  })
