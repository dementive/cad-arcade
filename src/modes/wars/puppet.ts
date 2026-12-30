import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  DataTexture,
  Euler,
  FloatType,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  MeshStandardMaterial,
  NearestFilter,
  type Object3D,
  RGBAFormat,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { floatsOf } from './maths'

/*
 * Jointed figures, many at once: every kind is one geometry whose vertices know which joint they hang on, and one
 * texture with a row of joint matrices for everybody of that kind. Two draws each (figure and outline), however many
 * there are. Figures face +X, left is +Y, up is +Z.
 */

export const BONES = 16
const WIDE = BONES * 3 + 3

/** One piece of a figure. `team` 1 takes the side’s color, 2 its dark one. */
export interface Finish {
  team?: 0 | 1 | 2
  metal?: number
  glow?: number
}
export type V3 = [number, number, number]

/** Corners of one piece, each only once, with what they are painted. */
interface Piece {
  at: Float32Array
  normal: Float32Array
  index: ArrayLike<number>
  color: Color
  kit: [number, number, number, number]
}

const table = new Int32Array(1 << 15)
/** Finds the corners that are the same. Boxes and cut shapes come as loose triangles, three times as many corners as there are. */
const shared = (at: Float32Array, normal: Float32Array) => {
  const n = at.length / 3
  const index = new Uint32Array(n)
  const map = n > table.length / 2 ? new Int32Array(2 ** Math.ceil(Math.log2(n * 2))) : table.fill(0)
  const mask = map.length - 1
  const same = (a: number, b: number) => {
    for (let k = 0; k < 3; k++) {
      if (
        Math.abs(at[a * 3 + k]! - at[b * 3 + k]!) > 1e-3 ||
        Math.abs(normal[a * 3 + k]! - normal[b * 3 + k]!) > 0.02
      ) {
        return false
      }
    }
    return true
  }
  let count = 0
  for (let i = 0; i < n; i++) {
    const o = i * 3
    let h =
      (Math.round(at[o]! * 500) * 73856093) ^
      (Math.round(at[o + 1]! * 500) * 19349663) ^
      (Math.round(at[o + 2]! * 500) * 83492791)
    h = (h ^ (h >>> 13)) & mask
    while ((map[h] ?? 0) !== 0 && !same(map[h]! - 1, i)) {
      h = (h + 1) & mask
    }
    if ((map[h] ?? 0) === 0) {
      // Moved down to the front; whatever was there has been looked at.
      for (let k = 0; k < 3; k++) {
        at[count * 3 + k] = at[o + k]!
        normal[count * 3 + k] = normal[o + k]!
      }
      map[h] = ++count
    }
    index[i] = map[h]! - 1
  }
  return { at: at.slice(0, count * 3), normal: normal.slice(0, count * 3), index }
}
/** A box with soft edges, two steps round every corner. Worked out once: any other size is the same corners moved. */
let soft: { corner: Float32Array; normal: Float32Array; index: BufferAttribute } | null = null
const softBox = (size: V3, r: number) => {
  if (!soft) {
    const g = new RoundedBoxGeometry(4, 4, 4, 2, 1)
    const { at, normal, index } = shared(floatsOf(g.getAttribute('position')), floatsOf(g.getAttribute('normal')))
    soft = { corner: at.map((x, i) => Math.sign(x - normal[i]!)), normal, index: new BufferAttribute(index, 1) }
  }
  const { corner, normal, index } = soft
  r = Math.min(r, ...size.map((x) => x / 2))
  const at = new Float32Array(corner.length)
  for (let i = 0; i < at.length; i++) {
    at[i] = corner[i]! * (size[i % 3]! / 2 - r) + normal[i]! * r
  }
  return new BufferGeometry()
    .setIndex(index)
    .setAttribute('position', new BufferAttribute(at, 3))
    .setAttribute('normal', new BufferAttribute(normal.slice(), 3))
}
const e_ = new Euler()
const r_ = new Matrix4()

export class Kit {
  private readonly list: Array<Piece> = []
  bone = 0
  private put(g: BufferGeometry, color: string, at: V3, turn: V3, { team, metal = 0, glow = 0 }: Finish) {
    const own = color === 'team' ? 1 : color === 'dark' ? 2 : (team ?? 0)
    g.applyMatrix4(r_.makeRotationFromEuler(e_.set(...turn)).setPosition(...at))
    const [p, n] = [floatsOf(g.getAttribute('position')), floatsOf(g.getAttribute('normal'))]
    this.list.push({
      ...(g.index ? { at: p, normal: n, index: g.index.array } : shared(p, n)),
      color: new Color(own !== 0 && !color.startsWith('#') ? '#ffffff' : color),
      kit: [this.bone, own, metal, glow],
    })
    return this
  }
  on(bone: number) {
    this.bone = bone
    return this
  }
  /** A box with soft edges; `at` is its middle. */
  box(size: V3, color: string, at: V3, o: Finish & { turn?: V3; r?: number } = {}) {
    const r = o.r ?? Math.min(...size) * 0.22
    return this.put(r > 0.02 ? softBox(size, r) : new BoxGeometry(...size), color, at, o.turn ?? [0, 0, 0], o)
  }
  /** Stands on `at` and goes `h` along `axis`. */
  rod(
    r0: number,
    r1: number,
    h: number,
    color: string,
    at: V3,
    o: Finish & { axis?: 'x' | 'y' | 'z'; turn?: V3; sides?: number } = {},
  ) {
    const g = new CylinderGeometry(r1, r0, h, o.sides ?? 16).translate(0, h / 2, 0)
    if (o.axis === 'x') {
      g.rotateZ(-Math.PI / 2)
    } else if (o.axis !== 'y') {
      g.rotateX(Math.PI / 2)
    }
    return this.put(g, color, at, o.turn ?? [0, 0, 0], o)
  }
  ball(r: number, color: string, at: V3, o: Finish & { squash?: V3; turn?: V3; cap?: number } = {}) {
    const g = new SphereGeometry(r, 18, 12, 0, Math.PI * 2, 0, o.cap ?? Math.PI).rotateX(Math.PI / 2)
    if (o.squash) {
      g.scale(...o.squash)
    }
    return this.put(g, color, at, o.turn ?? [0, 0, 0], o)
  }
  ring(
    r: number,
    thick: number,
    color: string,
    at: V3,
    o: Finish & { axis?: 'x' | 'y' | 'z'; turn?: V3; arc?: number } = {},
  ) {
    const g = new TorusGeometry(r, thick, 8, 24, o.arc ?? Math.PI * 2)
    if (o.axis === 'x') {
      g.rotateY(Math.PI / 2)
    } else if (o.axis === 'y') {
      g.rotateX(Math.PI / 2)
    }
    return this.put(g, color, at, o.turn ?? [0, 0, 0], o)
  }
  /** A limb between two points. */
  limb(a: V3, b: V3, r: number, color: string, o: Finish = {}) {
    const [p, q] = [new Vector3(...a), new Vector3(...b)]
    const d = q.clone().sub(p)
    const g = new CapsuleGeometry(r, d.length(), 4, 10)
    g.applyMatrix4(
      new Matrix4().makeRotationFromQuaternion(
        new Mesh().quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()),
      ),
    )
    return this.put(g, color, p.add(q).multiplyScalar(0.5).toArray(), [0, 0, 0], o)
  }
  add(g: BufferGeometry, color: string, at: V3 = [0, 0, 0], o: Finish & { turn?: V3 } = {}) {
    return this.put(g, color, at, o.turn ?? [0, 0, 0], o)
  }
  done() {
    const n = this.list.reduce((sum, p) => sum + p.at.length / 3, 0)
    const [at, normal, color, kit] = [
      new Float32Array(n * 3),
      new Float32Array(n * 3),
      new Float32Array(n * 3),
      new Float32Array(n * 4),
    ]
    const index = new (n > 65535 ? Uint32Array : Uint16Array)(this.list.reduce((sum, p) => sum + p.index.length, 0))
    let [o, k] = [0, 0]
    for (const p of this.list) {
      at.set(p.at, o * 3)
      normal.set(p.normal, o * 3)
      for (let i = o; i < o + p.at.length / 3; i++) {
        p.color.toArray(color, i * 3)
        kit.set(p.kit, i * 4)
      }
      for (let i = 0; i < p.index.length; i++) {
        index[k++] = p.index[i]! + o
      }
      o += p.at.length / 3
    }
    const g = new BufferGeometry().setIndex(new BufferAttribute(index, 1))
    for (const [name, a, size] of [
      ['position', at, 3],
      ['normal', normal, 3],
      ['color', color, 3],
      ['kit', kit, 4],
    ] as const) {
      g.setAttribute(name, new BufferAttribute(a, size))
    }
    return g
  }
}

export interface Bone {
  parent: number
  at: V3
}

/** Turns joint angles into matrices: [x, y, z] turns for every bone, then [x, y, z] slides for every bone. */
export const solve = (bones: Array<Bone>, a: Float32Array, root: Matrix4, out: Array<Matrix4>) => {
  for (let i = 0; i < bones.length; i++) {
    const { parent, at } = bones[i]!
    const [x, y, z] = [a[i * 3]!, a[i * 3 + 1]!, a[i * 3 + 2]!]
    const [cx, sx, cy, sy, cz, sz] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)]
    // Z then Y then X, about the joint.
    r_.set(
      cy * cz,
      sx * sy * cz - cx * sz,
      cx * sy * cz + sx * sz,
      0,
      cy * sz,
      sx * sy * sz + cx * cz,
      cx * sy * sz - sx * cz,
      0,
      -sy,
      sx * cy,
      cx * cy,
      0,
      0,
      0,
      0,
      1,
    )
    const e = r_.elements
    const [px, py, pz] = at
    e[12] = px - (e[0] * px + e[4] * py + e[8] * pz)
    e[13] = py - (e[1] * px + e[5] * py + e[9] * pz)
    e[14] = pz - (e[2] * px + e[6] * py + e[10] * pz)
    const o = (bones.length + i) * 3
    e[12] += a[o]!
    e[13] += a[o + 1]!
    e[14] += a[o + 2]!
    out[i]!.multiplyMatrices(i !== 0 ? out[parent]! : root, r_)
  }
}

const HEAD = /* glsl */ `#include <common>
attribute vec4 kit;
uniform highp sampler2D uJoints;
varying vec4 vKit; varying vec4 vWho; varying vec4 vDark; varying vec4 vMood;
vec4 jointRow(int c) { return texelFetch(uJoints, ivec2(c, gl_InstanceID), 0); }
mat4 joint() { int b = int(kit.x + .5) * 3; return transpose(mat4(jointRow(b), jointRow(b + 1), jointRow(b + 2), vec4(0., 0., 0., 1.))); }`

export class Puppet {
  readonly root: Array<Object3D> = []
  readonly mesh: Mesh
  private readonly data: Float32Array
  private readonly map: DataTexture
  private readonly geometry: InstancedBufferGeometry
  private readonly junk: Array<{ dispose: () => void }> = []
  count = 0

  readonly room: number
  constructor(geometry: BufferGeometry, room: number, o: { outline?: number; rough?: number } = {}) {
    this.room = room
    const g = new InstancedBufferGeometry()
    for (const [name, a] of Object.entries(geometry.attributes)) {
      g.setAttribute(name, a)
    }
    g.setIndex(geometry.index)
    g.instanceCount = 0
    this.geometry = g
    this.data = new Float32Array(WIDE * 4 * room)
    this.map = new DataTexture(this.data, WIDE, room, RGBAFormat, FloatType)
    this.map.minFilter = this.map.magFilter = NearestFilter
    const uniforms = { uJoints: { value: this.map } }
    const skin = (vertex: string, lit: boolean, fat = 0) =>
      vertex
        .replace('#include <common>', HEAD)
        .replace(
          '#include <beginnormal_vertex>',
          lit
            ? '#include <beginnormal_vertex>\nmat4 jm = joint(); objectNormal = normalize(mat3(jm) * objectNormal);'
            : '',
        )
        .replace(
          '#include <begin_vertex>',
          `${lit ? '' : 'mat4 jm = joint(); vec3 objectNormal = normalize(mat3(jm) * normal);'}
        vec3 transformed = (jm * vec4(position, 1.)).xyz;
        vKit = kit; vWho = jointRow(${BONES * 3}); vDark = jointRow(${BONES * 3 + 1}); vMood = jointRow(${BONES * 3 + 2});
        ${fat !== 0 ? `transformed += objectNormal * ${fat.toFixed(3)} * vDark.a;` : ''}`,
        )
    const paint = new MeshStandardMaterial({
      vertexColors: true,
      roughness: o.rough ?? 0.5,
      metalness: 0,
      envMapIntensity: 0.8,
    })
    paint.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms)
      s.vertexShader = skin(s.vertexShader, true)
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec4 vKit; varying vec4 vWho; varying vec4 vDark; varying vec4 vMood;',
        )
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\nif (vKit.y > 1.5) diffuseColor.rgb = vDark.rgb; else if (vKit.y > .5) diffuseColor.rgb = vWho.rgb;',
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .28, vKit.z);',
        )
        .replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\nmetalnessFactor = vKit.z * .85;',
        )
        // mood: x flash when hit, y how much of the room it sees, z lamps on.
        .replace(
          '#include <aomap_fragment>',
          '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vMood.y; reflectedLight.indirectSpecular *= vMood.y;',
        )
        .replace(
          '#include <opaque_fragment>',
          `float rimF = pow(1. - max(0., dot(normal, normalize(vViewPosition))), 2.6);
          outgoingLight += (diffuseColor.rgb * .7 + .12) * rimF * .5 * vMood.y;
          outgoingLight += diffuseColor.rgb * vKit.w * (1.2 + vMood.z * 2.4);
          outgoingLight = mix(outgoingLight, vec3(1.5, 1.42, 1.3), vMood.x);
          #include <opaque_fragment>`,
        )
    }
    this.mesh = new Mesh(g, paint)
    const depth = new MeshDepthMaterial()
    depth.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms)
      s.vertexShader = skin(s.vertexShader, false)
    }
    this.mesh.customDepthMaterial = depth
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    this.root.push(this.mesh)
    this.junk.push(g, paint, depth, this.map)
    if (o.outline !== 0) {
      const ink = new MeshBasicMaterial({ side: BackSide, color: '#0b0d18' })
      ink.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, uniforms)
        s.vertexShader = skin(s.vertexShader, false, o.outline ?? 0.09)
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec4 vDark; varying vec4 vMood;')
          .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(vDark.rgb * .22, vec3(1.4), vMood.x * .6);')
      }
      ink.customProgramCacheKey = () => `ink${o.outline ?? 0.09}`
      const line = new Mesh(g, ink)
      line.frustumCulled = false
      this.root.push(line)
      this.junk.push(ink)
    }
  }
  start() {
    this.count = 0
  }
  /** Adds one figure to this frame. `line` is how thick its outline is, 1 by default. */
  put(joints: Array<Matrix4>, n: number, team: Color, dark: Color, flash = 0, open = 1, lamps = 0, line = 1) {
    if (this.count >= this.room) {
      return
    }
    let o = this.count++ * WIDE * 4
    const d = this.data
    for (let i = 0; i < n; i++) {
      const e = joints[i]!.elements
      d[o++] = e[0]
      d[o++] = e[4]
      d[o++] = e[8]
      d[o++] = e[12]
      d[o++] = e[1]
      d[o++] = e[5]
      d[o++] = e[9]
      d[o++] = e[13]
      d[o++] = e[2]
      d[o++] = e[6]
      d[o++] = e[10]
      d[o++] = e[14]
    }
    o = ((this.count - 1) * WIDE + BONES * 3) * 4
    d[o++] = team.r
    d[o++] = team.g
    d[o++] = team.b
    d[o++] = 1
    d[o++] = dark.r
    d[o++] = dark.g
    d[o++] = dark.b
    d[o++] = line
    d[o++] = flash
    d[o++] = open
    d[o++] = lamps
    d[o] = 0
  }
  finish() {
    this.geometry.instanceCount = this.count
    for (const m of this.root) {
      m.visible = this.count > 0
    }
    if (this.count !== 0) {
      this.map.needsUpdate = true
    }
  }
  dispose() {
    for (const j of this.junk) {
      j.dispose()
    }
  }
}
