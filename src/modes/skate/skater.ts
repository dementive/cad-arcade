// The person on the board: a rigged skater drawn from the sim's state, posed for each trick, with outfits and moods.

import { fromKeys, must, or } from '../../core/must'
import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  type Material,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three'
import { endMill } from './kit'
import type { Input, Sim } from './sim'
import { ACROSS } from './tricks'
import { M } from './tune'
import { finished, PLAIN, weld } from './weld'
import { deckArt, DEFAULT_KIT, drawFace, type Kit, type Mood, OUTFITS, WHEELS } from './wardrobe'

const { lerp, clamp } = MathUtils
const v3 = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)

/** The physics is one size; this is how big the person on it is drawn. Smaller skater, bigger world, same ride. */
const SIZE = 0.82

const JOINTS = ['hip', 'chest', 'head', 'shL', 'shR', 'elL', 'elR', 'haL', 'haR', 'knL', 'knR', 'foL', 'foR'] as const
type Joint = (typeof JOINTS)[number]
type Joints = Record<Joint, Vector3>
const joints = (): Joints => fromKeys(JOINTS, () => v3())
/** Numbers in one recorded moment. */
export const FRAME = 39 + 7 + 4 + 8 + 2
const MOODS: Array<Mood> = ['ok', 'focus', 'joy', 'fear', 'dizzy', 'smug', 'blink']

/** The bones a tumble keeps at length. */
const STICKS: Array<[Joint, Joint]> = [
  ['hip', 'chest'],
  ['chest', 'head'],
  ['chest', 'shL'],
  ['chest', 'shR'],
  ['shL', 'shR'],
  ['shL', 'elL'],
  ['elL', 'haL'],
  ['shR', 'elR'],
  ['elR', 'haR'],
  ['hip', 'knL'],
  ['knL', 'foL'],
  ['hip', 'knR'],
  ['knR', 'foR'],
  ['hip', 'head'],
  ['shL', 'hip'],
  ['shR', 'hip'],
  ['shL', 'head'],
  ['shR', 'head'],
]

const m = new Matrix4()
const q = new Quaternion()
const q2 = new Quaternion()
const X = v3(1, 0, 0)
const Y = v3(0, 1, 0)
const Z = v3(0, 0, 1)
const t1 = v3()
const t2 = v3()
const t3 = v3()
const t4 = v3()

/** A popsicle deck with kicked nose and tail, UVs from above. */
const deckGeometry = (length: number, width: number, thickness: number) => {
  const shape = new Shape()
  const r = width / 2
  const L = length / 2 - r
  shape.moveTo(-L, -r)
  shape.lineTo(L, -r)
  shape.absarc(L, 0, r, -Math.PI / 2, Math.PI / 2, false)
  shape.lineTo(-L, r)
  shape.absarc(-L, 0, r, Math.PI / 2, (3 * Math.PI) / 2, false)
  const g = new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 10, steps: 1 })
  // Slice it finely along its length by bending every vertex; the straight sides need more of them.
  const p = g.getAttribute('position')
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    uv[i * 2] = x / length + 0.5
    uv[i * 2 + 1] = p.getY(i) / width + 0.5
    const kick = Math.max(0, Math.abs(x) - length * 0.3)
    p.setZ(i, p.getZ(i) + kick * 0.55 + Math.abs(p.getY(i)) * 0.12)
  }
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}

const chip = (seed: number, length: number) => {
  // A curl of swarf.
  const points: Array<Vector3> = []
  for (let i = 0; i <= 26; i++) {
    const t = i / 26
    const a = t * Math.PI * 5 + seed
    const r = 0.13 + t * 0.07
    points.push(v3(Math.cos(a) * r, Math.sin(a) * r, t * length))
  }
  return new TubeGeometry(new CatmullRomCurve3(points), 44, 0.052, 4)
}

/** Turn something drawn facing +z, y up, to look out along +y with z up. */
const front = <T extends BufferGeometry>(g: T) => g.rotateX(Math.PI / 2).rotateZ(Math.PI)

/** Moulded vinyl: soft highlights and a bright rim, so the little figure reads against anything. */
const vinyl = (color: string, roughness = 0.55, metalness = 0, extra = {}) => {
  const material = new MeshStandardMaterial({
    color,
    roughness,
    metalness,
    name: 'emissive' in extra ? '' : PLAIN,
    ...extra,
  })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
       totalEmissiveRadiance += (diffuseColor.rgb * 0.55 + vec3(0.32, 0.36, 0.42)) * rim * 0.75 + diffuseColor.rgb * 0.05;`,
    )
  }
  material.customProgramCacheKey = () => 'vinyl'
  return material
}

/** The skater. Every limb is drawn between joints, so riding, falling, ghosts and replays share one body. */
export class Skater {
  readonly group = new Group()
  /** World joints as drawn. */
  readonly world = joints()
  private readonly local = joints()
  private readonly goal = joints()
  private started = false
  private limbs: Array<{ mesh: Mesh; a: Joint; b: Joint }> = []
  private cuffs: Array<{ mesh: Mesh; a: Joint; b: Joint; at: number }> = []
  private readonly torso = new Group()
  private readonly head = new Group()
  private shoes: Array<Group> = []
  private hands: Array<Group> = []
  private hair: Array<{ o: Group; x: number; y: number }> = []
  private strings: Array<Group> = []
  private spinner: Group | null = null
  readonly board = new Group()
  private wheels: Array<Group> = []
  private trucks: Array<Group> = []
  private glow!: Mesh
  private readonly boardLocal = { p: v3(), q: new Quaternion() }
  private readonly boardGoal = { p: v3(), q: new Quaternion() }
  private readonly turned = new Quaternion()
  private pushing = 0
  private pushPhase = 0
  private blink = 2
  private lookX = 1
  private squash = 0
  private readonly hairSway = v3()
  private readonly oldHead = v3()
  private readonly headQ = new Quaternion()
  private readonly shoeQ = [new Quaternion(), new Quaternion()]
  private cheer = 0
  mood: Mood = 'ok'
  private drawn: Mood | '' = ''
  private faceTexture!: CanvasTexture
  private screen = true
  readonly frame = new Matrix4()
  private readonly rot = new Quaternion()
  private disposables: Array<{ dispose: () => void }> = []

  // The tumble
  ragdoll = false
  private readonly old = joints()
  private rest: Array<number> = []
  private readonly boardV = v3()
  private readonly boardW = v3()

  readonly ghost: boolean
  constructor(kit: Kit = DEFAULT_KIT, ghost = false) {
    this.ghost = ghost
    this.dress(kit)
  }

  dress(kit: Kit) {
    this.dispose()
    this.group.clear()
    this.torso.clear()
    this.head.clear()
    this.board.clear()
    this.limbs = []
    this.cuffs = []
    this.shoes = []
    this.hands = []
    this.hair = []
    this.strings = []
    this.wheels = []
    this.trucks = []
    this.spinner = null
    this.drawn = ''
    const outfit = OUTFITS.find((o) => o.id === kit.outfit) ?? OUTFITS[0]!
    const wheelKind = WHEELS.find((w) => w.id === kit.wheels) ?? WHEELS[0]!
    const { who } = kit
    const keep = <T extends { dispose: () => void }>(d: T) => {
      this.disposables.push(d)
      return d
    }
    const spook = this.ghost
      ? keep(
          new MeshBasicMaterial({ name: PLAIN, color: '#7fe9ff', transparent: true, opacity: 0.2, depthWrite: false }),
        )
      : null
    const cloth = (color: string) => keep(vinyl(color, outfit.metal ? 0.28 : 0.78, outfit.metal ? 0.9 : 0))
    const top = cloth(outfit.top)
    const trim = cloth(outfit.trim)
    const pants = cloth(outfit.pants)
    const skin = keep(
      vinyl(
        who === 'banana'
          ? '#f7cf2d'
          : who === 'nut' || who === 'curl'
            ? '#f4bf8e'
            : who === 'mill'
              ? '#f1b32c'
              : who === 'drill'
                ? '#3a6ad4'
                : '#cfd6de',
        0.5,
      ),
    )
    const shoe = keep(vinyl(outfit.shoes, 0.5))
    const sole = keep(vinyl(outfit.sole, 0.6))
    const steel = keep(vinyl('#c4ccd6', 0.26, 0.95))
    const dark = keep(vinyl('#17151f', 0.6))

    const add = (
      parent: Group,
      geometry: BufferGeometry,
      material: Material | Array<Material>,
      x = 0,
      y = 0,
      z = 0,
    ) => {
      const mesh = new Mesh(keep(geometry), spook ?? material)
      mesh.castShadow = !this.ghost
      mesh.receiveShadow = !this.ghost
      mesh.position.set(x, y, z)
      parent.add(mesh)
      return mesh
    }
    const limb = (a: Joint, b: Joint, r: number, material: Material, r2 = r) => {
      // Unit tall along Y with round ends, a little tapered. `r2` is the end at `a`.
      const g = new CapsuleGeometry(1, 1, 6, 14)
      const p = g.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i)
        const end = y > 0 ? 1 : -1
        const t = clamp(y + 0.5, 0, 1)
        // The mesh's +Y points from a to b.
        const w = lerp(r2, r, t)
        p.setXYZ(i, p.getX(i) * w, end * 0.5 + (y - end * 0.5) * w, p.getZ(i) * w)
      }
      g.computeVertexNormals()
      this.limbs.push({ mesh: add(this.group, g, material), a, b })
    }
    const cuff = (a: Joint, b: Joint, at: number, r: number, r2: number, h: number, material: Material) =>
      this.cuffs.push({ mesh: add(this.group, new CylinderGeometry(r2, r, h, 18), material), a, b, at })
    limb('hip', 'knL', 0.4, pants, 0.47)
    limb('hip', 'knR', 0.4, pants, 0.47)
    limb('knL', 'foL', 0.42, pants, 0.38)
    limb('knR', 'foR', 0.42, pants, 0.38)
    for (const s of ['L', 'R'] as const) {
      cuff(`kn${s}`, `fo${s}`, 0.72, 0.44, 0.52, 0.34, pants)
    }
    limb('shL', 'elL', 0.3, top, 0.34)
    limb('shR', 'elR', 0.3, top, 0.34)
    limb('elL', 'haL', 0.28, top, 0.3)
    limb('elR', 'haR', 0.28, top, 0.3)
    for (const s of ['L', 'R'] as const) {
      cuff(`el${s}`, `ha${s}`, 0.76, 0.33, 0.31, 0.2, trim)
    }
    for (let i = 0; i < 2; i++) {
      const hand = new Group()
      add(hand, new SphereGeometry(0.32, 14, 10), skin).scale.set(0.95, 0.85, 1.1)
      add(hand, new SphereGeometry(0.13, 10, 8), skin, i !== 0 ? -0.26 : 0.26, 0.12, 0.04)
      this.group.add(hand)
      this.hands.push(hand)
      const s = new Group()
      const upper = add(s, new CapsuleGeometry(0.29, 0.52, 6, 14), shoe, 0, 0.02, 0.06)
      upper.scale.set(1.0, 1, 0.92)
      add(s, new CapsuleGeometry(0.33, 0.5, 5, 14), sole, 0, 0.02, -0.17).scale.set(1, 1.03, 0.36)
      add(s, new SphereGeometry(0.27, 14, 8), sole, 0, 0.36, 0.0).scale.set(1.02, 0.85, 0.8)
      for (let k = 0; k < 3; k++) {
        add(s, new BoxGeometry(0.34, 0.05, 0.05), trim, 0, 0.14 - k * 0.11, 0.33 + k * 0.012)
      }
      add(s, new CylinderGeometry(0.27, 0.3, 0.26, 14).rotateX(Math.PI / 2), shoe, 0, -0.18, 0.3)
      this.group.add(s)
      this.shoes.push(s)
    }

    // ---- Torso: x across the shoulders, y forward, z up.
    if (who === 'banana') {
      const n = 26
      const curve = new CatmullRomCurve3(
        Array.from({ length: 9 }, (_, i) => v3(0, -0.62 * Math.sin((i / 8) * Math.PI) + 0.34, -1.0 + i * 0.47)),
      )
      const g = new TubeGeometry(curve, n, 1, 12)
      const p = g.getAttribute('position')
      for (let i = 0; i <= n; i++) {
        const c = curve.getPointAt(i / n)
        const w = 0.68 * Math.sin(Math.PI * clamp(0.06 + (i / n) * 0.9, 0, 1)) ** 0.55
        for (let j = 0; j <= 12; j++) {
          const k = i * 13 + j
          // Bananas have corners.
          const f = w * (1 + 0.06 * Math.cos((j / 12) * Math.PI * 2 * 5))
          p.setXYZ(k, c.x + (p.getX(k) - c.x) * f, c.y + (p.getY(k) - c.y) * f, c.z + (p.getZ(k) - c.z) * f)
        }
      }
      g.computeVertexNormals()
      add(this.torso, g, skin)
      add(
        this.torso,
        new CylinderGeometry(0.1, 0.2, 0.55, 8).rotateX(Math.PI / 2 - 0.5),
        keep(vinyl('#7a5b1e', 0.8)),
        0,
        0.42,
        2.86,
      )
      add(this.torso, new SphereGeometry(0.18, 10, 8), dark, 0, 0.32, -1.02)
      // Dressed for work all the same.
      add(this.torso, new TorusGeometry(0.62, 0.13, 8, 24), top, 0, -0.1, -0.5).scale.set(1, 1, 2.2)
    } else {
      const shape = [
        [0.0, -0.86],
        [0.58, -0.86],
        [0.69, -0.72],
        [0.66, -0.35],
        [0.7, 0.05],
        [0.69, 0.36],
        [0.55, 0.62],
        [0.3, 0.8],
        [0, 0.84],
      ]
      const coat = new LatheGeometry(
        new CatmullRomCurve3(shape.map(([r, z]) => v3(r, z)))
          .getPoints(26)
          .map((p) => new Vector2(Math.max(0, p.x), p.y)),
        26,
      ).rotateX(Math.PI / 2)
      add(this.torso, coat, top).scale.set(1.1, 0.84, 1)
      add(this.torso, new TorusGeometry(0.63, 0.1, 10, 28), trim, 0, 0, -0.76).scale.set(1.1, 0.86, 1.25)
      add(this.torso, new CapsuleGeometry(0.17, 0.55, 5, 10).rotateZ(Math.PI / 2), trim, 0, 0.5, -0.34).scale.set(
        1.15,
        0.55,
        1.3,
      )
      const hood = add(this.torso, new TorusGeometry(0.37, 0.21, 12, 24), trim, 0, -0.14, 0.72)
      hood.rotation.x = 0.4
      hood.scale.set(1.12, 1.2, 1)
      add(this.torso, new SphereGeometry(0.42, 14, 10), trim, 0, -0.5, 0.45).scale.set(1.05, 0.62, 0.95)
      for (const s of [-1, 1]) {
        const cord = new Group()
        add(cord, new CylinderGeometry(0.032, 0.032, 0.5, 6).rotateX(Math.PI / 2), sole, 0, 0, -0.25)
        add(cord, new CylinderGeometry(0.05, 0.05, 0.12, 8).rotateX(Math.PI / 2), steel, 0, 0, -0.54)
        cord.position.set(s * 0.17, 0.5, 0.52)
        this.torso.add(cord)
        this.strings.push(cord)
      }
      // The print on the back is what the camera sees all day.
      const c = document.createElement('canvas')
      c.width = c.height = 256
      const g = must(c.getContext('2d'))
      g.fillStyle = g.strokeStyle = outfit.trim === outfit.top ? '#fff' : outfit.id === 'rag' ? '#fff3df' : outfit.trim
      g.lineWidth = 15
      g.beginPath()
      for (let i = 0; i < 6; i++) {
        g[i !== 0 ? 'lineTo' : 'moveTo'](128 + 92 * Math.cos((i * Math.PI) / 3), 112 + 92 * Math.sin((i * Math.PI) / 3))
      }
      g.closePath()
      g.stroke()
      g.beginPath()
      g.arc(128, 112, 42, 0, 6.3)
      g.stroke()
      g.font = '900 52px Impact, "Arial Black", sans-serif'
      g.textAlign = 'center'
      g.fillText('BURR', 128, 250)
      const print = keep(new CanvasTexture(c))
      print.colorSpace = SRGBColorSpace
      const back = new CylinderGeometry(0.72, 0.72, 0.92, 20, 1, true, -0.62, 1.24)
      add(
        this.torso,
        front(back).rotateZ(Math.PI),
        keep(
          new MeshStandardMaterial({
            map: print,
            transparent: true,
            roughness: 0.7,
            polygonOffset: true,
            polygonOffsetFactor: -2,
          }),
        ),
        0,
        0,
        -0.12,
      ).scale.set(1.1, 0.86, 1)
    }
    this.group.add(this.torso)

    // ---- Head
    const face = document.createElement('canvas')
    face.width = 224
    face.height = 176
    this.faceTexture = keep(new CanvasTexture(face))
    this.faceTexture.colorSpace = SRGBColorSpace
    this.screen = who === 'nut' || who === 'bearing' || who === 'curl'
    const faceMaterial = keep(
      new MeshBasicMaterial({
        map: this.faceTexture,
        transparent: true,
        toneMapped: false,
        color: new Color('#ffffff').multiplyScalar(this.screen ? 1.5 : 0.95),
        polygonOffset: true,
        polygonOffsetFactor: -3,
      }),
    )
    const wrap = (r: number, h: number, z: number) =>
      add(
        this.head,
        front(new CylinderGeometry(r, r, h, 24, 1, true, -(h * 0.636) / r, (h * 1.272) / r)),
        faceMaterial,
        0,
        0,
        z,
      )
    const disc = (r: number, y: number) => {
      add(this.head, front(new CircleGeometry(r, 30)), dark, 0, y, 0).castShadow = false
      const f = add(this.head, front(new CircleGeometry(r * 1.02, 30)), faceMaterial, 0, y + 0.02, 0)
      f.castShadow = false
    }
    const curls = (colors: Array<string>, z: number, spread: number) =>
      colors.forEach((color, i) => {
        const g = new Group()
        add(g, chip(i * 1.7, 0.75 + 0.35 * Math.sin(i * 2.1 + 1)), keep(vinyl(color, 0.22, 0.8)))
        const s = colors.length > 1 ? (i / (colors.length - 1)) * 2 - 1 : 0
        g.position.set(s * 0.16 * (i % 2 !== 0 ? 1 : -1), s * spread, z - Math.abs(s) * 0.03)
        g.rotation.set(-s * 0.75, (i % 2 !== 0 ? 1 : -1) * 0.22, 0)
        this.hair.push({ o: g, x: -s * 0.75, y: (i % 2 !== 0 ? 1 : -1) * 0.22 })
        this.head.add(g)
      })
    if (who === 'nut') {
      const hex = new Shape()
      for (let i = 0; i < 6; i++) {
        hex[i !== 0 ? 'lineTo' : 'moveTo'](Math.cos((i + 0.5) * (Math.PI / 3)), Math.sin((i + 0.5) * (Math.PI / 3)))
      }
      const hole = new Shape()
      hole.absarc(0, 0, 0.62, 0, Math.PI * 2, true)
      hex.holes.push(hole)
      const nut = new ExtrudeGeometry(hex, {
        depth: 0.66,
        bevelEnabled: true,
        bevelSize: 0.1,
        bevelThickness: 0.13,
        bevelSegments: 4,
        curveSegments: 28,
      })
        .translate(0, 0, -0.33)
        .rotateX(-Math.PI / 2)
      add(this.head, nut, steel)
      disc(0.6, 0.3)
      add(this.head, front(new CircleGeometry(0.64, 28)).rotateZ(Math.PI), dark, 0, -0.3, 0)
      for (let i = 0; i < 4; i++) {
        add(this.head, front(new TorusGeometry(0.61, 0.025, 6, 30)), steel, 0, -0.31 - i * 0.045, 0)
      }
      curls(['#38bdf8', '#a78bfa', '#ffc531', '#38bdf8', '#ff5fa2', '#a78bfa', '#ffc531'], 0.9, 0.36)
    } else if (who === 'curl') {
      // A nice blue chip off a roughing pass.
      const points = Array.from({ length: 90 }, (_, i) => {
        const t = i / 89
        const a = t * Math.PI * 2 * 3.2
        const r = 0.98 - t * 0.3
        return v3(Math.cos(a) * r, (t - 0.5) * 1.0, Math.sin(a) * r)
      })
      const ribbon = new TubeGeometry(new CatmullRomCurve3(points), 200, 0.17, 6)
      add(this.head, ribbon, keep(vinyl('#4f7de0', 0.2, 0.95)))
      disc(0.66, 0.36)
      add(this.head, front(new CircleGeometry(0.6, 28)).rotateZ(Math.PI), dark, 0, -0.42, 0)
      curls(['#8ab4ff', '#c59bff', '#8ab4ff'], 1.0, 0.2)
    } else if (who === 'bearing') {
      const ring = (r0: number, r1: number) =>
        new LatheGeometry(
          [
            [r0, -0.32],
            [r1, -0.32],
            [r1 + 0.02, -0.28],
            [r1 + 0.02, 0.28],
            [r1, 0.32],
            [r0, 0.32],
            [r0 - 0.02, 0.28],
            [r0 - 0.02, -0.28],
            [r0, -0.32],
          ].map(([x, y]) => new Vector2(x, y)),
          44,
        )
      add(this.head, ring(0.92, 1.1), steel)
      add(this.head, ring(0.52, 0.66), steel)
      this.spinner = new Group()
      for (let i = 0; i < 9; i++) {
        add(
          this.spinner,
          new SphereGeometry(0.155, 14, 10),
          keep(vinyl('#ffd98a', 0.16, 1)),
          Math.cos((i / 9) * 6.283) * 0.79,
          0,
          Math.sin((i / 9) * 6.283) * 0.79,
        )
      }
      this.head.add(this.spinner)
      disc(0.52, 0.2)
      add(this.head, front(new CircleGeometry(0.52, 28)).rotateZ(Math.PI), dark, 0, -0.2, 0)
    } else if (who === 'mill') {
      add(this.head, endMill(0.62, 1.15, 1.0), keep(vinyl('#f1b32c', 0.24, 0.95, { vertexColors: true })), 0, 0, -0.62)
      add(this.head, new TorusGeometry(0.63, 0.05, 8, 30), dark, 0, 0, 0.36)
      wrap(0.64, 0.86, -0.1)
    } else if (who === 'drill') {
      add(
        this.head,
        endMill(0.58, 0.95, 0.95, 2),
        keep(vinyl('#3a6ad4', 0.26, 0.9, { vertexColors: true })),
        0,
        0,
        -0.62,
      )
      add(
        this.head,
        new CylinderGeometry(0.02, 0.57, 0.42, 26).rotateX(Math.PI / 2),
        keep(vinyl('#ffcf4d', 0.22, 0.95)),
        0,
        0,
        1.49,
      )
      wrap(0.6, 0.82, -0.14)
    } else {
      const f = wrap(0.67, 0.82, 0)
      f.removeFromParent()
      f.position.set(0, -0.2, 1.55)
      this.torso.add(f)
    }
    this.group.add(this.head)

    // ---- Board: x forward, z up, wheels touching z = 0.
    const art = keep(deckArt(kit.deck))
    const grip = keep(vinyl('#1b1a22', 0.95))
    const underside = keep(
      new MeshStandardMaterial({
        map: art,
        roughness: 0.32,
        emissive: '#ffffff',
        emissiveMap: art,
        emissiveIntensity: 0.12,
      }),
    )
    const wood = keep(vinyl('#dda65c', 0.6))
    const wheel = keep(
      vinyl(
        wheelKind.color,
        wheelKind.id === 'steel' ? 0.2 : 0.45,
        wheelKind.id === 'steel' ? 0.95 : 0,
        wheelKind.glow ? { emissive: wheelKind.color, emissiveIntensity: 2.6 } : {},
      ),
    )
    const deck = deckGeometry(4.5, 1.25, 0.13)
    add(this.board, deck, [grip, wood], 0, 0, 0.72)
    const belly = add(this.board, deck.clone(), underside, 0, 0, 0.7)
    belly.scale.z = 0.98
    for (const x of [-1.25, 1.25]) {
      const truck = new Group()
      truck.position.set(x, 0, 0)
      add(truck, new CylinderGeometry(0.11, 0.11, 1.0, 10), steel, 0, 0, 0.31)
      add(truck, new BoxGeometry(0.3, 0.62, 0.2), steel, 0, 0, 0.42)
      add(truck, new BoxGeometry(0.5, 0.42, 0.14), steel, 0, 0, 0.62)
      const axle = new Group()
      axle.position.z = 0.31
      for (const y of [-0.52, 0.52]) {
        add(axle, new CylinderGeometry(0.31, 0.31, 0.32, 20), wheel, 0, y)
        add(axle, new CylinderGeometry(0.13, 0.13, 0.34, 6), steel, 0, y)
      }
      truck.add(axle)
      this.wheels.push(axle)
      this.board.add(truck)
      this.trucks.push(truck)
    }
    // For the hover board.
    this.glow = add(
      this.board,
      new BoxGeometry(3.6, 0.9, 0.06),
      keep(
        new MeshBasicMaterial({
          color: new Color('#5ff2ff').multiplyScalar(3),
          toneMapped: false,
          transparent: true,
          opacity: 0.85,
        }),
      ),
      0,
      0,
      0.55,
    )
    this.glow.castShadow = false
    this.glow.visible = false
    this.group.add(this.board)
    // One draw for everything that moves together.
    const body = spook ?? keep(finished(vinyl('#ffffff', 1, 1)))
    const loose = [
      ...this.hair.map((h) => h.o),
      ...this.strings,
      ...this.trucks,
      ...this.wheels,
      ...(this.spinner ? [this.spinner] : []),
    ]
    for (const part of [this.torso, this.head, this.board, ...this.hands, ...this.shoes, ...loose]) {
      const one = weld(part, body, loose)
      if (!one) {
        continue
      }
      keep(one.geometry)
      one.castShadow = one.receiveShadow = !this.ghost
    }
    this.group.traverse((o) => void (o.frustumCulled = false))
    for (const g of [this.torso, this.head, this.board, ...this.hands, ...this.shoes]) {
      g.scale.setScalar(SIZE)
    }
  }

  dispose() {
    for (const d of this.disposables) {
      d.dispose()
    }
    this.disposables = []
  }

  private bend(root: Vector3, tip: Vector3, upper: number, lower: number, toward: Vector3, out: Vector3) {
    // Two-bone reach; the tip is pulled in if it is too far.
    const d = t1.subVectors(tip, root)
    let len = d.length()
    const max = (upper + lower) * 0.995
    if (len > max) {
      tip.copy(root).addScaledVector(d, max / len)
      len = max
    }
    d.normalize()
    const along = (upper * upper - lower * lower + len * len) / (2 * len !== 0 ? 2 * len : 1)
    const off = Math.sqrt(Math.max(0, upper * upper - along * along))
    t2.copy(toward).addScaledVector(d, -toward.dot(d)).normalize()
    out.copy(root).addScaledVector(d, along).addScaledVector(t2, off)
  }

  /** Where every joint wants to be, in the board's frame: x nose, y left, z up. The skater faces -y. */
  private pose(sim: Sim, input: Input, dt: number) {
    const g = this.goal
    const speed = sim.v.length()
    const rolling = sim.mode === 'ride'
    const flat = sim.normal.z > 0.72
    const T = sim.time
    // Switch is the same pose the other way round, so everything below may think the nose leads.
    const lead = sim.k.classic !== 0 ? 1 : sim.lead
    const forward = or(Math.sign(sim.v.dot(sim.nose)), 1) * lead
    const f = -1

    // Push with the back foot whenever the board needs it.
    const wantPush =
      rolling &&
      flat &&
      !sim.manual &&
      sim.crouch === 0 &&
      speed > 0.5 &&
      speed < (input.y > 0 ? sim.k.hustle * 0.94 : sim.k.cruise * 0.89) &&
      input.y >= 0
    this.pushing = sim.k.classic !== 0 ? lerp(this.pushing, wantPush ? 1 : 0, 1 - Math.exp(-dt * 9)) : 0
    if (this.pushing > 0.05) {
      this.pushPhase += dt * (6 + speed * 0.05)
    }

    let low = rolling ? 0.28 + (flat ? 0 : 0.3) : 0.35
    low = Math.max(low, sim.crouch)
    low = Math.min(1.15, low + this.squash)
    let lean = 0.25 + low * 0.45
    let side = 0
    // Leaning in as hard as the turn pulls.
    const pull = rolling && sim.k.classic === 0 ? clamp((sim.turnRate * speed) / M / 22, -1, 1) : 0
    this.tilt = lerp(this.tilt, pull * 0.42, 1 - Math.exp(-dt * 9))
    const carve = rolling ? (sim.k.classic !== 0 ? input.x * clamp(speed / 40, 0.3, 1) : -pull) : 0

    const b = this.boardGoal
    b.p.set(0, 0, 0)
    b.q.identity()
    g.foL.set(1.02, 0, 1.08)
    g.foR.set(-1.12, 0, 1.08)
    const bob = rolling ? Math.sin(T * 9) * 0.03 : 0
    if (rolling && carve !== 0) {
      // Lean the board into it.
      b.q.setFromAxisAngle(X, carve * 0.16)
      side += carve * -0.32
    }

    // Arms out, relaxed.
    g.haL.set(1.35 + carve * 0.35, f * 0.6 + carve * 0.8, 2.75 + bob * 3 - carve * 0.35)
    g.haR.set(-1.5, f * 0.45 - carve * 0.6, 2.75 - bob * 3 + Math.abs(carve) * 0.7)
    if (sim.crouch > 0) {
      g.haL.lerp(t1.set(1.25, f * 1.0, 1.8), sim.crouch)
      g.haR.lerp(t1.set(-1.8, -f * 0.6, 2.9), sim.crouch)
    }
    if (rolling && !flat) {
      // Up a wall: compress, front arm reaches where it is going.
      g.haL.set(1.7, f * 0.55, 2.7)
      g.haR.set(-1.6, f * -0.3, 3.1)
    }

    if (this.pushing > 0.05 && forward > 0) {
      const sweep = Math.cos(this.pushPhase)
      const lift = Math.max(0, Math.sin(this.pushPhase))
      t1.set(-0.3 + 1.3 * sweep, f * 1.05, 0.28 + lift * 1.1)
      g.foR.lerp(t1, this.pushing)
      low += 0.12 * this.pushing
      side += f * 0.18 * this.pushing
      g.haL.x -= sweep * 0.7 * this.pushing
      g.haR.x += sweep * 0.75 * this.pushing
      g.haR.z += lift * 0.5 * this.pushing
      lean += 0.25 * this.pushing
    }

    if (sim.kick >= 0 && rolling) {
      // One push: the back foot swings forward, plants when the sim says it pulls, sweeps back, and steps on again.
      const { pushFrom, pushFor } = sim.k
      const ease = (x: number) => x * x * (3 - 2 * x)
      const t = sim.kick
      const off =
        t < pushFrom ? ease(clamp(t / (pushFrom * 0.45), 0, 1)) : 1 - ease(clamp((t - pushFrom - pushFor) / 0.2, 0, 1))
      const swing = t < pushFrom ? ease(t / pushFrom) : 1 - clamp((t - pushFrom) / pushFor, 0, 1)
      const up = t < pushFrom ? Math.sin((Math.PI * t) / pushFrom) * 0.75 : t > pushFrom + pushFor ? 0.6 : 0
      t1.set(lerp(-1.55, 0.7, swing), f * 1.0, 0.26 + up)
      g.foR.lerp(t1, off)
      const reach = off * (t > pushFrom ? 1 : 0.6)
      low += 0.3 * reach
      lean += 0.35 * reach
      side += f * 0.1 * off
      this.pushing = off
      g.haL.x += (0.5 - swing) * -1.3 * off
      g.haR.x += (0.5 - swing) * 1.5 * off
      g.haR.z += 0.3 * off
    }
    const braking =
      sim.k.classic === 0 && rolling && input.y < -0.5 && !sim.manual && speed > 2 && Math.abs(sim.turnRate) < 0.8
    this.brake = lerp(this.brake, braking ? 1 : 0, 1 - Math.exp(-dt * 14))
    if (this.brake > 0.02) {
      // Tail on the ground, weight right back.
      const u = this.brake
      b.q.setFromAxisAngle(Y, -0.3 * u)
      b.p.z = 0.12 * u
      g.foL.z += 0.42 * u
      g.foR.z -= 0.2 * u
      low += 0.35 * u
      g.haL.set(1.9, f * 0.6, 3.4)
      g.haR.set(-1.2, f * 1.0, 3.3)
    }

    /** Set when the pose places hips, chest and head itself. */
    let whole = false
    if (sim.mode === 'air') {
      const rise = clamp(1 - sim.modeTime * 5, 0, 1)
      // Pop: nose up, then level under the feet.
      b.q.setFromAxisAngle(Y, -0.75 * rise * (sim.vert ? 0.4 : 1))
      low = lerp(0.9, 0.35, clamp((0.3 - sim.toLand) * 4, 0, 1))
      if (sim.k.classic === 0) {
        // The back leg stamps the tail, the front foot drags the nose up, both knees come up to let the board
        // rise, and the legs reach for the ground as it gets near.
        const t = sim.modeTime
        const popped = this.popped
        const stamp = popped ? Math.sin(Math.PI * clamp(t / 0.2, 0, 1)) * (1 - 0.35 * clamp(t / 0.2, 0, 1)) : 0
        const end = sim.nollie ? -1 : 1
        const pitch = stamp * (sim.vert ? 0.4 : 0.92) * end
        b.q.setFromAxisAngle(Y, -pitch)
        const tuck = clamp((t - 0.03) / 0.13, 0, 1)
        const reach = clamp((0.24 - sim.toLand) / 0.18, 0, 1)
        low = lerp(
          lerp(popped ? 0 : 0.4, sim.vert ? 0.62 : 0.92, tuck * tuck * (3 - 2 * tuck)),
          0.1,
          reach * reach * (3 - 2 * reach),
        )
        // Feet stay on the deck: the board comes up to them.
        const rise = (sim.vert ? 0.1 : 0.32) * tuck * (1 - reach)
        b.p.z = rise
        g.foL.z += rise + Math.sin(pitch) * 1.0
        g.foR.z += rise - Math.sin(pitch) * 1.12
        g.foL.x -= stamp * 0.25
        lean = 0.35 + low * 0.35
      }
      const spin = clamp(sim.spinRate / sim.k.spinFlat, -1, 1)
      g.haL.set(1.7 - Math.abs(spin) * 0.6, f * 0.35 + spin * 1.2, 3.6 - Math.abs(spin) * 0.7)
      g.haR.set(-1.8 + Math.abs(spin) * 0.6, f * 0.2 - spin * 1.2, 3.8 - Math.abs(spin) * 0.7)
      if (sim.k.classic === 0) {
        // Arms fly up with the pop, then settle wide for the landing.
        const up = clamp(1 - Math.abs(sim.modeTime - 0.16) / 0.2, 0, 1) * (this.popped ? 1 : 0.3)
        const wind = spin * 1.0
        g.haL.set(1.75 - Math.abs(spin) * 0.7, f * 0.35 + wind, 3.0 + up * 1.1)
        g.haR.set(-1.85 + Math.abs(spin) * 0.7, f * 0.2 - wind, 3.1 + up * 1.0)
      }
      if (sim.toLand < 0.28) {
        // Spot the landing.
        g.haL.z -= 0.7
        g.haR.z -= 0.7
      }
      if (sim.flip) {
        const { at, t, hand } = sim.flip
        // Off the board while it turns, and down on it for the last tenth: that is the catch.
        const hop =
          sim.k.classic !== 0 ? Math.sin(Math.PI * clamp(t * 1.05, 0, 1)) : Math.sin(Math.PI * clamp(t / 0.92, 0, 1))
        b.p.z = -0.3 * hop
        q.setFromAxisAngle(X, at.r * Math.PI * 2)
        q2.setFromAxisAngle(Z, at.y * Math.PI * 2)
        b.q
          .copy(q2)
          .multiply(q)
          .multiply(q2.setFromAxisAngle(Y, at.p * Math.PI * 2))
        if (sim.k.classic !== 0) {
          g.foL.set(1.35, f * 0.35, 1.9 + hop * 0.95)
          g.foR.set(-1.35, f * 0.1, 1.85 + hop * 1.0)
        } else {
          // Room for the board to turn, and no more: knees up, feet over the bolts, ready to come down on it.
          b.p.z = -0.75 * hop
          g.foL.set(1.2, f * 0.25, 1.05 + hop * 0.85)
          g.foR.set(-1.2, f * 0.05, 1.05 + hop * 0.8)
        }
        // The front foot flicks off the corner.
        if (t < 0.35) {
          g.foL.y += Math.sign(at.r !== 0 ? at.r : 1) * f * 0.7 * (1 - t / 0.35)
        }
        low = sim.k.classic !== 0 ? 0.8 : 0.55
        if (hand) {
          b.p.set(0.5, f * 0.5, 0.55)
          g.haL.set(1.3, f * 0.95, 1.55)
          g.haR.set(-2.0, f * 0.1, 4.2)
          g.foL.set(0.75, -f * 0.5, 2.3)
          g.foR.set(-1.3, -f * 0.3, 2.1)
        } else {
          g.haL.z += 0.45
          g.haR.z += 0.45
        }
      }
    }
    if (sim.body && !sim.grab) {
      // Tucked tight.
      low = 1.15
      lean = 0.9
      g.haL.set(0.9, f * 1.0, 1.7)
      g.haR.set(-0.9, f * 1.0, 1.7)
      if (sim.act?.id === 'rpm') {
        // Arms up, straight as a cutter.
        low = 0
        lean = 0
        g.haL.set(0.25, 0, 6.2)
        g.haR.set(-0.25, 0, 6.2)
        g.foL.set(0.45, 0, 1.08)
        g.foR.set(-0.45, 0, 1.08)
      }
    }
    if (sim.grab) {
      const pose = sim.grab.pose
      low = 1.05
      lean = 0.8
      // The free arm goes up and stays loud.
      const wave = Math.sin(T * 11) * 0.12
      const free = (hand: Vector3, x: number) => hand.set(x, f * -0.4 + wave, 4.7)
      if (pose === 'indy') {
        g.haR.set(0.05, f * 0.74, 0.95)
        free(g.haL, 2.0)
        b.q.setFromAxisAngle(X, 0.3)
      } else if (pose === 'method' || pose === 'japan') {
        // Board pulled up behind, back arched.
        const pull = pose === 'method' ? 1 : 0.8
        b.p.set(0, -f * 1.05 * pull, 0.8)
        b.q.setFromAxisAngle(X, 1.0 * f * pull)
        g.foL.set(1.0, -f * 0.62, 1.6)
        g.foR.set(-1.0, -f * 0.62, 1.6)
        if (pose === 'method') {
          g.haL.set(0.5, -f * 1.6, 1.7)
        } else {
          g.haL.set(0.75, -f * 0.2, 1.25)
          b.q.multiply(q.setFromAxisAngle(Z, 0.35))
        }
        free(g.haR, -2.0)
        lean = pose === 'method' ? -0.45 : 1.0
        low = 0.7
      } else if (pose === 'stale') {
        g.haR.set(-0.35, -f * 0.78, 0.95)
        free(g.haL, 2.1)
        b.q.setFromAxisAngle(X, -0.35).multiply(q.setFromAxisAngle(Z, -0.4))
        g.foL.x += 0.25
      } else if (pose === 'nose' || pose === 'madonna') {
        g.haL.set(2.2, f * 0.2, 1.35)
        free(g.haR, -2.1)
        b.q.setFromAxisAngle(Y, -0.46)
        g.foL.z += 0.38
        g.foR.z -= 0.2
        if (pose === 'madonna') {
          g.foL.set(1.5, f * 1.7, 0.1)
          b.q.multiply(q.setFromAxisAngle(X, 0.4))
        }
      } else if (pose === 'tail' || pose === 'benihana') {
        g.haR.set(-2.2, f * 0.2, 1.25)
        free(g.haL, 2.1)
        b.q.setFromAxisAngle(Y, 0.46)
        g.foR.z += 0.42
        g.foL.z -= 0.25
        if (pose === 'benihana') {
          g.foR.set(-1.0, -f * 1.8, 0.2)
          b.p.set(0.4, 0, 0.35)
          g.foL.z += 0.35
          g.haR.set(-1.6, f * 0.2, 1.7)
        }
      } else if (pose === 'airwalk') {
        // Walking on nothing.
        const step = Math.sin(T * 9)
        b.p.set(0.35, f * 0.1, 0.7)
        g.haL.set(2.45, f * 0.15, 1.75)
        free(g.haR, -2.2)
        g.foL.set(-0.2 + step * 1.7, f * 1.0, 1.2)
        g.foR.set(-0.2 - step * 1.7, -f * 1.0, 1.2)
        low = 0.55
      } else if (pose === 'judo') {
        g.haR.set(-0.3, f * 0.74, 1.05)
        free(g.haL, 1.4)
        b.p.set(-0.35, 0, 0.2)
        g.foL.set(2.5, f * 1.0, 1.75)
        g.foR.set(-1.0, 0, 1.3)
        lean = 0.5
      } else if (pose === 'rocket') {
        // Both feet on the tail, both hands on the nose.
        b.q.setFromAxisAngle(Y, -1.05)
        b.p.set(0.3, 0, 0.75)
        g.foL.set(-0.62, -0.34, 0.95)
        g.foR.set(-0.78, 0.34, 0.95)
        g.haL.set(1.35, -0.4, 3.35)
        g.haR.set(1.2, 0.4, 3.35)
        low = 0.8
      } else if (pose === 'christ') {
        // Board out in one hand, arms wide, not a care.
        b.p.set(3.0, f * 0.2, 2.7)
        b.q.setFromAxisAngle(Y, -1.35)
        g.haL.set(2.75, f * 0.2, 3.95)
        g.haR.set(-2.6, f * 0.2, 4.1)
        g.foL.set(0.28, 0, 0.75)
        g.foR.set(-0.28, 0, 0.6)
        low = 0
        lean = -0.35
      } else if (pose === 'crossbone') {
        g.haR.set(-0.3, -f * 0.75, 1.1)
        free(g.haL, 1.7)
        b.q.setFromAxisAngle(Z, 0.85).multiply(q.setFromAxisAngle(X, -0.45))
        g.foL.set(1.15, f * 1.0, 1.0)
        g.foR.set(-0.85, -f * 0.75, 1.55)
      } else if (pose === 'hover') {
        // Arms folded. Of course.
        low = 0.12 + Math.sin(T * 5) * 0.05
        lean = 0.05
        const z = lerp(2.75, 1.72, low) + 1.15
        g.haL.set(-0.42, f * 0.92, z)
        g.haR.set(0.42, f * 1.05, z + 0.12)
        b.p.z = Math.sin(T * 7) * 0.08
      } else {
        // Flat out: the superman, or the dive.
        whole = true
        g.hip.set(-0.6, 0, 2.7)
        g.chest.set(0.62, 0, 3.05)
        g.head.set(1.65, 0, 3.6)
        if (pose === 'superman') {
          b.p.set(1.7, 0, 3.3)
          b.q.setFromAxisAngle(Y, 1.35)
          g.haL.set(2.2, 0.45, 3.9)
          g.haR.set(2.2, -0.45, 3.9)
          const kick = Math.sin(T * 16) * 0.25
          g.foL.set(-2.5, 0.35, 2.5 + kick)
          g.foR.set(-2.6, -0.35, 2.6 - kick)
        } else {
          b.p.set(-3.3, 0, 2.0)
          b.q.setFromAxisAngle(Y, 1.5)
          g.haL.set(2.75, 0.25, 3.35)
          g.haR.set(2.75, -0.25, 3.35)
          g.foL.set(-2.45, 0.3, 2.75)
          g.foR.set(-2.5, -0.3, 2.75)
        }
      }
    }

    /** Shift everything along the board, for slides on the nose or tail. */
    let shift = 0
    if (sim.k.classic === 0 && sim.mode === 'ride' && !sim.wallriding && !flat) {
      low = Math.max(low, 0.5 + 0.35 * clamp(-sim.normal.z + 0.7, 0, 1))
    }
    if (sim.lip) {
      const pose = sim.lip.pose
      const w = sim.balance
      const wob = Math.sin(T * 13) * 0.08
      if (pose === 'plant' || pose === 'egg') {
        // Upside down on one arm.
        whole = true
        const s = pose === 'plant' ? 1 : -1
        const prop = pose === 'plant' ? g.haR : g.haL
        const free = pose === 'plant' ? g.haL : g.haR
        prop.set(-0.1 * s, 0, 0.35)
        g.chest.set(-0.25 * s + w * 0.6, 0, 2.4)
        g.head.set(0.45 * s + w * 0.4, f * 0.4, 1.6)
        g.hip.set(0.1 * s + w * 1.0, 0, 3.65)
        g.foL.set(1.0 + w * 1.3, 0, 5.0 + wob)
        g.foR.set(-1.0 + w * 1.3, 0, 5.0 - wob)
        b.p.set(w * 1.3, 0, 4.7)
        b.q.setFromAxisAngle(X, Math.PI)
        if (pose === 'plant') {
          free.set(0.6 + w, f * 0.6, 4.55)
        } else {
          free.set(-2.1, f * 0.3, 2.9 + wob * 4)
        }
      } else {
        const tilt = pose === 'nose' ? 0.75 : pose === 'blunt' ? -0.85 : 0
        low = pose === 'axle' ? 0.45 : 0.8
        shift = pose === 'nose' ? -1.3 : pose === 'blunt' ? 1.0 : 0
        b.p.z = pose === 'axle' ? -0.36 : 0.25
        b.q.setFromAxisAngle(Y, tilt).multiply(q.setFromAxisAngle(X, w * 0.3))
        g.foL.z += b.p.z - tilt * 0.95
        g.foR.z += b.p.z + tilt * 0.95
        side += w * 0.7
        g.haL.set(1.9, f * 0.4 + w * 0.8, 3.5 + w + wob * 3)
        g.haR.set(-1.9, f * 0.3 + w * 0.8, 3.5 - w - wob * 3)
      }
    } else if (sim.mode === 'grind' || sim.manual) {
      const w = sim.balance
      const flap = Math.sin(T * 15) * (0.12 + Math.abs(w) * 0.55)
      const jump = Math.sin(Math.PI * clamp(sim.hop / 0.24, 0, 1))
      low = 0.55
      side += w * 0.7
      g.haL.set(1.8, f * 0.3 + w * 0.6, 3.3 + w * 1.3 + flap)
      g.haR.set(-1.9, f * 0.2 + w * 0.6, 3.3 - w * 1.3 - flap)
      if (sim.manual) {
        const style = sim.manualStyle
        const tilt = style === 1 ? 1 : -1
        if (style <= 2) {
          b.q.setFromAxisAngle(Y, tilt * (0.3 + w * 0.22)).multiply(q.setFromAxisAngle(X, style === 2 ? 0.36 : 0))
          b.p.set(0, 0, 0.38)
          g.foL.z += 0.38 - tilt * 0.3
          g.foR.z += 0.38 + tilt * 0.3
          if (style === 2) {
            // One wheel, one foot, one stupid idea.
            g.foL.set(1.9, f * 1.2, 2.3 + flap * 0.4)
          }
        } else if (style === 3) {
          // Board upside down, one foot under the nose.
          b.q.setFromAxisAngle(Y, -0.42).multiply(q.setFromAxisAngle(X, Math.PI))
          b.p.set(0, 0, 0.42)
          g.foL.set(1.5, 0, 0.9)
          g.foR.set(-1.35, 0, 0.72)
        } else {
          whole = true
          const spin = style === 5 ? T * 17 : 0
          g.haL.set(0.8, 0, 1.0)
          g.haR.set(-0.8, 0, 1.0)
          g.chest.set(w * 0.4, 0, 3.1)
          g.head.set(w * 0.3, f * 0.3, 2.15)
          g.hip.set(w * 0.9, 0, 4.3)
          const kick = style === 5 ? 1.5 : 0.75 + flap
          g.foL.set(kick + w * 1.4, style === 5 ? 0 : f * 0.4, style === 5 ? 4.9 : 5.9)
          g.foR.set(-kick + w * 1.4, style === 5 ? 0 : -f * 0.4, style === 5 ? 4.9 : 5.9)
          if (spin !== 0) {
            const [c, s] = [Math.cos(spin), Math.sin(spin)]
            for (const j of ['chest', 'head', 'hip', 'foL', 'foR'] as const) {
              g[j].set(g[j].x * c - g[j].y * s, g[j].x * s + g[j].y * c, g[j].z)
            }
          }
        }
        for (const o of [b.p, g.foL, g.foR]) {
          o.z += jump * 0.7
        }
      } else {
        b.p.z = -0.36
        const style = sim.grindStyle
        const tilt = [0, 0, 0.32, -0.32, 0.22, 0.28, 0.26, 0, 0.12, -0.12, -0.6, 0, -0.35, 0][style]!
        b.q.setFromAxisAngle(Y, tilt).multiply(q.setFromAxisAngle(X, w * 0.25))
        g.foL.z += -0.36 - tilt * 1.0
        g.foR.z += -0.36 + tilt * 1.1
        if (ACROSS.has(style)) {
          b.p.z = -0.62
          g.foL.z -= 0.24
          g.foR.z -= 0.24
        }
        // Slides on the nose, tail and blunt sit off to one end.
        shift = style === 8 ? -1.55 : style === 9 ? 1.5 : style === 10 ? 1.1 : style === 7 ? 0.35 : 0
        if (style === 11 || style === 12) {
          // Wheels to the sky.
          b.q.setFromAxisAngle(Y, style === 12 ? -0.38 : 0).multiply(q.setFromAxisAngle(X, Math.PI + w * 0.25))
          b.p.z = -0.72
          g.foL.set(style === 12 ? 1.45 : 1.75, 0, style === 12 ? 0.6 : 0.42)
          g.foR.set(-1.75, 0, 0.42)
          low = 0.75
        }
        if (style === 13) {
          // Shoes on the rail, board overhead at speed.
          b.p.set(0, f * 0.15, 5.5)
          b.q.setFromAxisAngle(Z, T * 26)
          g.foL.set(0.6, 0, 0.35)
          g.foR.set(-0.7, 0, 0.35)
          g.haL.set(0.15, f * 0.2, 6.0)
          g.haR.set(-1.9, f * 0.3, 3.1 + flap)
          low = 0.35
        }
        for (const o of [b.p, g.foL, g.foR]) {
          o.z += jump * 1.0
        }
        if (jump > 0.02) {
          b.q.premultiply(q.setFromAxisAngle(Z, (1 - clamp(sim.hop / 0.24, 0, 1)) * Math.PI * 2))
        }
      }
    }
    if (sim.revert > 0) {
      // Slide the back round: arms wound the other way.
      const u = sim.revert / sim.k.revertTime
      if (sim.k.classic !== 0) {
        b.q.premultiply(q.setFromAxisAngle(Z, u * Math.PI))
      }
      low = 1.0
      g.haL.y += Math.sin(u * Math.PI) * 1.6
      g.haR.y -= Math.sin(u * Math.PI) * 1.6
    }
    if (sim.wallriding) {
      low = 0.95
      g.haL.set(1.3, f * 1.3, 2.4)
      g.haR.set(-1.9, f * -0.6, 3.5)
    }
    if (sim.plant) {
      // Squashed against the wall: the front foot flat on it, hips low, arms wound back for the push.
      const u = clamp(sim.plant.t / sim.k.plantTime, 0, 1)
      low = lerp(low, 1.05, u)
      g.foL.set(lerp(0.6, 2.3, u), 0, lerp(0.35, 2.1, u))
      g.foR.set(lerp(-0.7, -0.9, u), 0, lerp(0.35, 0.5, u))
      g.haL.set(1.0, f * 1.5, 2.6)
      g.haR.set(-1.9, f * -1.3, 3.6)
      // The board hangs back, nose up, against the back foot.
      b.q.multiply(q.setFromAxisAngle(Y, -0.55 * u))
      b.p.x -= 0.5 * u
      b.p.z += 0.5 * u
    } else if (sim.time - sim.plantDone < 0.3) {
      // Off it: arms wide, turning round.
      const u = 1 - (sim.time - sim.plantDone) / 0.3
      g.haL.lerp(t1.set(0.4, f * 2.4, 3.8), u)
      g.haR.lerp(t1.set(-0.6, f * -2.4, 3.8), u)
    }
    if (sim.sketch > 0 && sim.mode === 'ride') {
      // Nearly. Nearly!
      const u = clamp(sim.sketch / 0.5, 0, 1)
      const wind = T * 24
      g.haL.lerp(t1.set(1.5 + Math.cos(wind) * 0.9, f * 0.2, 3.6 + Math.sin(wind) * 1.0), u)
      g.haR.lerp(t1.set(-1.5 - Math.cos(wind + 1) * 0.9, f * 0.2, 3.6 + Math.sin(wind + 1) * 1.0), u)
      side += Math.sin(T * 17) * 0.5 * u
      low += 0.2 * u
    }

    if (!whole) {
      const hipZ = lerp(2.75, 1.72, clamp(low, 0, 1.15)) + bob
      g.hip.set(-0.08, side - f * low * 0.45, hipZ)
      g.chest.set(0.12 + this.pushing * 0.35, side + f * lean * 0.75, hipZ + 1.32 - Math.abs(lean) * 0.32)
      g.head.set(0.2 + this.pushing * 0.45, side + f * (lean * 1.15 + 0.05), hipZ + 2.55 - Math.abs(lean) * 0.55)
    }
    if (sim.plant && !whole) {
      // Knee bent, hips back, the chest leaning out and away from the wall.
      const u = clamp(sim.plant.t / sim.k.plantTime, 0, 1)
      g.hip.x -= 0.6 * u
      g.chest.x -= 1.0 * u
      g.head.x -= 1.3 * u
      g.head.z -= 0.25 * u
    }
    if (shift !== 0) {
      for (const j of ['hip', 'chest', 'head', 'haL', 'haR', 'foL', 'foR'] as const) {
        g[j].x += shift
      }
      b.p.x += shift
    }
    if (this.trip > 0 && sim.mode === 'ride' && !whole) {
      // Nearly: arms go round, the hips go one way and the head the other.
      const u = Math.min(1, this.trip * 3)
      const w = this.trip * 19
      g.haL.x += Math.cos(w) * 0.7 * u
      g.haL.z += (1.1 + Math.sin(w) * 0.9) * u
      g.haR.x -= Math.cos(w + 2) * 0.7 * u
      g.haR.z += (1.1 + Math.sin(w + 2) * 0.9) * u
      g.hip.y += Math.sin(w * 0.6) * 0.3 * u
      g.hip.z -= 0.35 * u
      g.chest.x += 0.35 * u
      g.chest.y -= Math.sin(w * 0.6) * 0.35 * u
      g.head.x += 0.55 * u
      g.head.z -= 0.2 * u
      b.q.multiply(q.setFromAxisAngle(X, Math.sin(w * 1.3) * 0.12 * u))
    }
    if (!whole && this.tilt !== 0 && (rolling || sim.mode === 'grind')) {
      // The whole body from the ankles up goes into the turn.
      const lean = Math.tan(this.tilt) * lead
      for (const j of ['hip', 'chest', 'head', 'haL', 'haR'] as const) {
        g[j].y += (g[j].z - 1) * lean * 0.8
      }
    }
    if (lead < 0) {
      for (const [l, r] of [
        ['haL', 'haR'],
        ['foL', 'foR'],
      ] as const) {
        t1.copy(g[l])
        g[l].copy(g[r])
        g[r].copy(t1)
      }
      for (const j of ['hip', 'chest', 'head', 'haL', 'haR', 'foL', 'foR'] as const) {
        g[j].x *= -1
      }
      b.p.x *= -1
      // Turned the other way round, unless it is turning: a flip is a flip.
      if (!sim.flip) {
        b.q.set(b.q.x, -b.q.y, -b.q.z, b.q.w)
      }
    }
    this.lookX = lerp(this.lookX, forward * lead, 1 - Math.exp(-dt * 8))
    return whole
  }

  private tilt = 0
  private brake = 0
  /** Seconds left of nearly falling. */
  private trip = 0
  private squashV = 0
  /** This flight began with an ollie. */
  private popped = false
  /** Seconds left of getting up, and how they lay. */
  private rise = 0
  private readonly lay = joints()

  private feel(sim: Sim, dt: number): Mood {
    this.cheer = Math.max(0, this.cheer - dt)
    this.blink -= dt
    if (this.blink < 0) {
      this.blink = 1.5 + Math.random() * 3
    }
    if (sim.mode === 'bail') {
      return 'dizzy'
    }
    if (sim.act) {
      return 'smug'
    }
    if (sim.sketch > 0 || Math.abs(sim.balance) > 0.62) {
      return 'fear'
    }
    if (this.cheer > 0) {
      return 'joy'
    }
    if (sim.mode === 'air' && (sim.flip || sim.body) && sim.toLand < 0.2) {
      return 'fear'
    }
    if (sim.mode === 'air' && sim.airTop - sim.airFrom > 6) {
      return 'joy'
    }
    if (sim.crouch > 0.3 || sim.mode === 'grind' || sim.manual) {
      return this.blink < 0.1 ? 'blink' : 'focus'
    }
    return this.blink < 0.1 ? 'blink' : 'ok'
  }

  update(sim: Sim, input: Input, dt: number) {
    for (const e of sim.events) {
      if (e.type === 'land') {
        if (sim.k.classic !== 0) {
          this.squash = Math.max(this.squash, 0.35 + e.impact * 0.8)
        } else {
          this.squashV = 5 + e.impact * 13
        }
      } else if (e.type === 'pop') {
        this.popped = true
      } else if (e.type === 'grind' && e.on) {
        this.squashV = 7
      } else if (e.type === 'getup') {
        this.rise = 0.4
      } else if (e.type === 'bail') {
        this.trip = 0
      } else if (e.type === 'stumble') {
        this.trip = 0.6
      } else if (e.type === 'bonk') {
        this.trip = Math.max(this.trip, 0.15 + e.hard * 0.35)
      }
      if ((e.type === 'quality' && e.good) || e.type === 'gap' || (e.type === 'bank' && e.points > 2500)) {
        this.cheer = 1.1
      }
    }
    this.mood = this.feel(sim, dt)
    if (sim.mode === 'bail') {
      if (!this.ragdoll) {
        this.fall(sim)
      }
      this.tumble(sim, dt)
      this.draw(sim.v.length(), sim.time, dt)
      return
    }
    if (this.ragdoll) {
      this.ragdoll = false
      this.started = false
      for (const j of JOINTS) {
        this.lay[j].copy(this.world[j])
      }
    }
    this.trip = Math.max(0, this.trip - dt)
    if (sim.mode !== 'air') {
      this.popped = false
    }
    if (sim.k.classic !== 0) {
      this.squash *= Math.exp(-dt * 7)
    } else {
      // Knees: down fast, back up a little slower, and still.
      for (let left = Math.min(dt, 0.05); left > 0; left -= 1 / 240) {
        this.squashV += (-150 * this.squash - 21 * this.squashV) * Math.min(left, 1 / 240)
        this.squash += this.squashV * Math.min(left, 1 / 240)
      }
    }
    const whole = this.pose(sim, input, dt)
    const fast = 1 - Math.exp(-dt * 26)
    const loose = 1 - Math.exp(-dt * (sim.grab || sim.lip ? 17 : 13))
    for (const j of ['hip', 'chest', 'head', 'haL', 'haR', 'foL', 'foR'] as const) {
      if (this.started) {
        this.local[j].lerp(
          this.goal[j],
          j === 'foL' || j === 'foR' || j === 'hip' || sim.manualStyle === 5 ? fast : loose,
        )
      } else {
        this.local[j].copy(this.goal[j])
      }
    }
    this.boardLocal.p.lerp(this.boardGoal.p, this.started ? fast : 1)
    if (sim.flip || sim.hop > 0 || sim.revert > 0 || (sim.mode === 'grind' && sim.grindStyle === 13)) {
      this.boardLocal.q.copy(this.boardGoal.q)
    } else {
      this.boardLocal.q.slerp(this.boardGoal.q, this.started ? fast : 1)
    }
    this.started = true
    const l = this.local
    // Shoulders run along the board, chest to the side, and wind up ahead of a spin.
    const twist = clamp((sim.mode === 'air' ? sim.spinRate / sim.k.spinFlat : 0) * 0.65, -0.65, 0.65)
    t3.set(Math.cos(twist) * 0.72, Math.sin(twist) * 0.72, 0)
    const flatOut = sim.grab?.pose === 'superman' || sim.grab?.pose === 'dive'
    if (flatOut) {
      t3.set(0, 0.7, 0)
    }
    // Keep the shoulders square to the spine, even upside down.
    t1.subVectors(l.chest, l.hip).normalize()
    t3.addScaledVector(t1, -t3.dot(t1)).setLength(0.72)
    l.shL.copy(l.chest).add(t3).addScaledVector(t1, 0.22)
    l.shR.copy(l.chest).sub(t3).addScaledVector(t1, 0.22)
    this.bend(l.shL, l.haL, 0.95, 0.95, t4.set(0.3, 0.7, -0.9), l.elL)
    this.bend(l.shR, l.haR, 0.95, 0.95, t4.set(-0.3, 0.7, -0.9), l.elR)
    t3.copy(l.hip)
    this.bend(t3, l.foL, 1.05, 1.1, t4.set(0.75, -1, flatOut ? -0.6 : 0.3), l.knL)
    this.bend(t3, l.foR, 1.05, 1.1, t4.set(-0.75, -1, flatOut ? -0.6 : 0.3), l.knR)

    // The whole skater going over.
    this.turned.identity()
    if (sim.body) {
      const u = clamp(sim.body.t, 0, 1)
      const e = sim.act?.id === 'rpm' ? u : u * u * (3 - 2 * u)
      this.turned.setFromAxisAngle(Y, sim.body.flip * e * Math.PI * 2)
      if (sim.act?.id === 'rpm') {
        this.turned.setFromAxisAngle(Z, sim.body.roll * e * Math.PI * 2)
      } else if (sim.body.roll !== 0) {
        this.turned.premultiply(q.setFromAxisAngle(X, Math.sin(u * Math.PI) * sim.body.roll * 2.2))
      }
    }
    const mid = t4.set(0, 0, 2.3)
    t1.crossVectors(sim.up, sim.nose)
    m.makeBasis(sim.nose, t1, sim.up)
    this.rot.setFromRotationMatrix(m)
    if (sim.revert > 0 && sim.k.classic === 0) {
      // Slid round, not switched round.
      const u = sim.revert / sim.k.revertTime
      this.rot.multiply(q.setFromAxisAngle(Z, u * u * (3 - 2 * u) * Math.PI))
    }
    this.frame.compose(sim.p, this.rot, t2.setScalar(SIZE))
    for (const j of JOINTS) {
      this.world[j].copy(l[j])
      if (sim.body) {
        this.world[j].sub(mid).applyQuaternion(this.turned).add(mid)
      }
      this.world[j].applyMatrix4(this.frame)
    }
    if (this.rise > 0) {
      // Up off the floor, from however they were lying.
      const u = (this.rise -= dt) / 0.4
      const lying = u > 0 && this.lay.hip.distanceTo(this.world.hip) < 9
      if (lying) {
        for (const j of JOINTS) {
          this.world[j].lerp(this.lay[j], u * u * (3 - 2 * u))
        }
      } else {
        this.rise = 0
      }
    }
    // Flips turn about the deck's middle.
    t2.set(0, 0, 0.7).applyQuaternion(this.boardLocal.q).negate()
    t2.z += 0.7
    t2.add(this.boardLocal.p)
    if (sim.body) {
      t2.sub(mid).applyQuaternion(this.turned).add(mid)
    }
    this.board.position.copy(t2.applyMatrix4(this.frame))
    this.board.quaternion.copy(this.rot).multiply(this.turned).multiply(this.boardLocal.q)

    // Which way the head looks: where it is going, unless it is busy being upside down.
    const w = this.world
    const headUp = t4.subVectors(w.head, w.chest).normalize()
    t3.subVectors(w.chest, w.hip).normalize()
    t1.subVectors(w.shR, w.shL)
    t1.addScaledVector(t3, -t1.dot(t3)).normalize()
    t2.crossVectors(t3, t1)
    t1.set(this.lookX >= 0 ? 1 : -1, 0, 0).applyQuaternion(this.rot)
    t1.addScaledVector(t2, 0.35 + (1 - Math.abs(this.lookX)) * 2)
    if (sim.lip || (sim.manual && sim.manualStyle > 3) || sim.body) {
      t1.copy(t2)
    } else if (!whole) {
      headUp.lerp(sim.up, 0.55)
    }
    if (
      sim.k.classic === 0 &&
      !whole &&
      !sim.lip &&
      !sim.body &&
      sim.v.lengthSq() > 9 &&
      !(sim.manual && sim.manualStyle > 3)
    ) {
      // Eyes on where this is going; in the air, on where it comes down. As far round as a neck goes.
      t3.copy(sim.v)
      if (sim.mode === 'air') {
        t3.z -= sim.vert ? 0 : 14
      }
      t3.normalize()
      const turned = t3.dot(t2)
      if (turned < -0.2) {
        t3.addScaledVector(t2, -0.2 - turned)
      }
      t1.normalize().lerp(t3.normalize(), 0.8)
    }
    this.setHead(t1, headUp, dt)
    for (let i = 0; i < 2; i++) {
      const s = this.shoeQ[i]!.copy(this.rot).multiply(this.turned)
      const loose = i === 1 && this.pushing > 0.4
      const off =
        sim.flip !== null ||
        (sim.mode === 'grind' && sim.grindStyle >= 11) ||
        sim.lip?.pose === 'plant' ||
        sim.lip?.pose === 'egg' ||
        (sim.manual && sim.manualStyle >= 3)
      if (loose) {
        s.multiply(q2.setFromAxisAngle(Z, -1.4))
      } else if (!off) {
        s.multiply(q2.identity().slerp(this.boardLocal.q, 0.7))
      }
      if (sim.lip?.pose === 'plant' || sim.lip?.pose === 'egg' || (sim.manual && sim.manualStyle >= 4)) {
        s.multiply(q2.setFromAxisAngle(X, Math.PI))
      }
      // Toes toward the toe side.
      s.multiply(q2.setFromAxisAngle(Z, Math.PI + (i !== 0 ? 0.12 : -0.25)))
    }
    const hover = sim.act?.id === 'hover'
    this.glow.visible = hover
    this.trucks.forEach((t) => (t.scale.z = lerp(t.scale.z, hover ? 0.05 : 1, 1 - Math.exp(-dt * 14))))
    this.trucks.forEach((t) => (t.position.z = (1 - t.scale.z) * 0.62))
    const roll = sim.v.dot(sim.nose) * dt * 1.2
    for (const wheel of this.wheels) {
      wheel.rotation.y += roll
    }
    this.draw(sim.v.length(), sim.time, dt)
  }

  private setHead(look: Vector3, up: Vector3, dt: number) {
    look.addScaledVector(up, -look.dot(up)).normalize()
    t2.crossVectors(look, up)
    m.makeBasis(t2, look, up.crossVectors(t2, look))
    this.headQ.slerp(q.setFromRotationMatrix(m), 1 - Math.exp(-dt * 20))
  }

  /** Put the meshes on the joints. */
  private draw(speed: number, time: number, dt: number) {
    const w = this.world
    for (const { mesh, a, b } of this.limbs) {
      t1.subVectors(w[b], w[a])
      const len = or(t1.length(), 1e-3)
      mesh.position.addVectors(w[a], w[b]).multiplyScalar(0.5)
      mesh.quaternion.setFromUnitVectors(Y, t1.divideScalar(len))
      mesh.scale.set(SIZE, len, SIZE)
    }
    for (const { mesh, a, b, at } of this.cuffs) {
      t1.subVectors(w[a], w[b]).normalize()
      mesh.position.lerpVectors(w[a], w[b], at)
      mesh.quaternion.setFromUnitVectors(Y, t1)
      mesh.scale.setScalar(SIZE)
    }
    // Torso basis from hip, chest and shoulders.
    t3.subVectors(w.chest, w.hip).normalize()
    t1.subVectors(w.shR, w.shL)
    t1.addScaledVector(t3, -t1.dot(t3)).normalize()
    t2.crossVectors(t3, t1)
    m.makeBasis(t1, t2, t3)
    this.torso.quaternion.setFromRotationMatrix(m)
    this.torso.position.lerpVectors(w.hip, w.chest, 0.62)
    if (this.ragdoll) {
      this.setHead(t1.copy(t2), t4.subVectors(w.head, w.chest).normalize(), dt)
    }
    this.head.quaternion.copy(this.headQ)
    this.head.position.copy(w.head)
    this.hands.forEach((hand, i) => {
      hand.position.copy(w[i !== 0 ? 'haR' : 'haL'])
      hand.quaternion.copy(this.limbs[i !== 0 ? 7 : 6]!.mesh.quaternion)
    })
    ;(['L', 'R'] as const).forEach((s, i) => {
      const shoe = this.shoes[i]!
      shoe.position.copy(w[`fo${s}`])
      if (this.ragdoll) {
        this.shoeQ[i]!.copy(this.limbs[2 + i]!.mesh.quaternion).multiply(q2.setFromAxisAngle(X, Math.PI / 2))
      }
      shoe.quaternion.copy(this.shoeQ[i]!)
      shoe.position.add(t1.set(0, 0.12, 0.02).multiplyScalar(SIZE).applyQuaternion(shoe.quaternion))
    })
    // Hair and hood strings lag behind.
    t1.subVectors(w.head, this.oldHead).divideScalar(Math.max(dt, 1e-3))
    this.oldHead.copy(w.head)
    if (t1.length() > 200) {
      t1.set(0, 0, 0)
    }
    t1.applyQuaternion(q.copy(this.headQ).invert())
    this.hairSway.lerp(t1, 1 - Math.exp(-dt * 7))
    this.hair.forEach(({ o, x, y }, i) => {
      const wave = Math.sin(time * 14 + i) * 0.05 * clamp(speed / 40, 0, 1)
      o.rotation.x = x + clamp(this.hairSway.y * 0.014, -0.8, 0.8) + wave
      o.rotation.y = y - clamp(this.hairSway.x * 0.014, -0.7, 0.7)
    })
    this.strings.forEach((o, i) => {
      o.rotation.x = clamp(0.25 - this.hairSway.y * 0.02 + Math.sin(time * 9 + i * 2) * 0.12, -0.1, 1.5)
      o.rotation.y = clamp(this.hairSway.x * 0.018, -0.9, 0.9)
    })
    if (this.spinner) {
      this.spinner.rotation.y += speed * dt * 0.35
    }
    if (this.drawn !== this.mood) {
      this.drawn = this.mood
      drawFace(must(this.faceTexture.image.getContext('2d')), this.mood, this.screen)
      this.faceTexture.needsUpdate = true
    }
  }

  /** This very moment, as `FRAME` numbers. */
  capture(to: Float32Array, o: number) {
    for (const j of JOINTS) {
      this.world[j].toArray(to, o)
      o += 3
    }
    this.board.position.toArray(to, o)
    this.board.quaternion.toArray(to, o + 3)
    this.headQ.toArray(to, o + 7)
    this.shoeQ[0]!.toArray(to, o + 11)
    this.shoeQ[1]!.toArray(to, o + 15)
    to[o + 19] = MOODS.indexOf(this.mood)
    to[o + 20] = this.glow.visible ? 1 : 0
  }
  /** Stand as in a recording, `k` of the way from one moment to the next. */
  show(from: Float32Array, o: number, k: number, time: number, dt: number) {
    const n = o + FRAME < from.length ? o + FRAME : o
    JOINTS.forEach((j, i) => this.world[j].fromArray(from, o + i * 3).lerp(t1.fromArray(from, n + i * 3), k))
    const b = o + 39
    const d = n + 39
    this.board.position.fromArray(from, b).lerp(t1.fromArray(from, d), k)
    this.board.quaternion.fromArray(from, b + 3).slerp(q.fromArray(from, d + 3), k)
    this.headQ.fromArray(from, b + 7).slerp(q.fromArray(from, d + 7), k)
    this.shoeQ.forEach((s, i) => s.fromArray(from, b + 11 + i * 4).slerp(q.fromArray(from, d + 11 + i * 4), k))
    this.mood = MOODS[from[b + 19]!] ?? 'ok'
    this.glow.visible = from[b + 20] === 1
    this.ragdoll = false
    this.started = false
    this.draw(40, time, dt)
  }

  private fall(sim: Sim) {
    this.ragdoll = true
    const h = 1 / 120
    t3.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize()
    for (const j of JOINTS) {
      // Keep the speed, add a cartwheel.
      t1.subVectors(this.world[j], this.world.hip)
      t2.crossVectors(t3, t1).multiplyScalar(9)
      t2.addScaledVector(sim.v, 0.85)
      this.old[j].copy(this.world[j]).addScaledVector(t2, -h)
    }
    const lengths: Partial<Record<string, number>> = { 'hip,chest': 1.25, 'chest,head': 1.25, 'hip,head': 2.4 }
    this.rest = STICKS.map(([a, b]) =>
      or((lengths[`${a},${b}`] ?? 0) * SIZE, Math.max(0.25, this.world[a].distanceTo(this.world[b]))),
    )
    this.boardV
      .copy(sim.v)
      .multiplyScalar(0.9)
      .addScaledVector(Z, 16 + Math.random() * 14)
    this.boardV.x += (Math.random() - 0.5) * 24
    this.boardV.y += (Math.random() - 0.5) * 24
    this.boardW.set(Math.random() * 20 - 10, Math.random() * 16 - 8, Math.random() * 20 - 10)
  }

  private tumble(sim: Sim, dt: number) {
    const f = sim.park.field
    const steps = Math.max(1, Math.round(dt * 120))
    const h = dt / steps
    for (let s = 0; s < steps; s++) {
      for (const j of JOINTS) {
        const p = this.world[j]
        const o = this.old[j]
        t1.subVectors(p, o).multiplyScalar(0.997)
        if (t1.length() > 1.2) {
          t1.setLength(1.2)
        }
        o.copy(p)
        p.add(t1)
        p.z -= sim.k.gravity * h * h
        const r = (j === 'head' ? 0.95 : j === 'hip' || j === 'chest' ? 0.7 : 0.35) * SIZE
        const d = f.at(p) - r
        if (d < 0) {
          f.normal(p, t2)
          p.addScaledVector(t2, -d)
          // Friction: drag the old position along.
          t1.subVectors(p, o)
          const into = t1.dot(t2)
          t1.addScaledVector(t2, -into)
          o.addScaledVector(t1, 0.22)
          if (into < 0) {
            o.addScaledVector(t2, into * 1.3)
          }
        }
      }
      // The sim has its own idea of where the fall goes; stay near it.
      for (const j of ['hip', 'chest'] as const) {
        this.world[j].lerp(sim.p, 0.02)
      }
      for (let k = 0; k < 6; k++) {
        STICKS.forEach(([a, b], i) => {
          const pa = this.world[a]
          const pb = this.world[b]
          t1.subVectors(pb, pa)
          const len = or(t1.length(), 1e-3)
          const e = ((len - this.rest[i]!) / len) * 0.5
          pa.addScaledVector(t1, e)
          pb.addScaledVector(t1, -e)
        })
      }
      // The board goes its own way.
      this.boardV.z -= sim.k.gravity * h
      const bp = this.board.position
      bp.addScaledVector(this.boardV, h)
      const len = this.boardW.length()
      if (len > 0.01) {
        this.board.quaternion.premultiply(q.setFromAxisAngle(t1.copy(this.boardW).divideScalar(len), len * h))
      }
      const over = t1.copy(Z).applyQuaternion(this.board.quaternion).dot(f.normal(bp, t2)) < 0
      const d = f.at(bp) - (over ? 1.0 * SIZE : 0.05)
      if (d < 0) {
        f.normal(bp, t2)
        bp.addScaledVector(t2, -d)
        const into = this.boardV.dot(t2)
        if (into < 0) {
          this.boardV.addScaledVector(t2, -into * 1.45)
          this.boardV.multiplyScalar(0.8)
          this.boardW.multiplyScalar(0.7)
          if (Math.abs(into) > 8) {
            this.boardW.x += (Math.random() - 0.5) * 12
          }
          // Settle wheels down or belly up.
          t1.copy(Z).applyQuaternion(this.board.quaternion)
          const up = t1.dot(t2) >= 0 ? 1 : -1
          t3.copy(t2).multiplyScalar(up)
          this.board.quaternion.slerp(q.setFromUnitVectors(t1, t3).multiply(this.board.quaternion), 0.25)
        }
      }
    }
    // The camera follows the body. This is the drawn copy of the sim, not the one that decides.
    sim.p.copy(this.world.hip)
  }
}
