// Merges the plain meshes of a model into one, so it costs one draw call, keeping each one's color, metalness and roughness.

import { must } from '../../core/must'
import {
  BufferAttribute,
  BufferGeometry,
  Material,
  Matrix3,
  Matrix4,
  Mesh,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
  type Object3D,
  Vector3,
} from 'three'

/** Takes its color, its metalness and its roughness from the corners of what it is on. */
export const finished = (material: MeshStandardMaterial) => {
  const before = material.onBeforeCompile.bind(material)
  const key = material.customProgramCacheKey()
  material.vertexColors = true
  material.onBeforeCompile = (shader, gl) => {
    before(shader, gl)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 finish; varying vec2 vFinish;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFinish;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.x;')
  }
  material.customProgramCacheKey = () => `${key} finished`
  return material
}

const toRoot = new Matrix4()
const at = new Matrix4()
const turn = new Matrix3()
const p = new Vector3()

/** Materials with this name are told apart by nothing but color, metalness and roughness. */
export const PLAIN = 'plain'
type Plain = Mesh<BufferGeometry, MeshStandardMaterial | MeshBasicMaterial>
const isPlain = (o: Object3D): o is Plain =>
  o instanceof Mesh && o.material instanceof Material && o.material.name === PLAIN

/**
 * Makes one mesh of everything plain under `root`, which costs one draw where there were dozens.
 * `loose` things, and what hangs on them, move on their own and are left alone.
 */
export const weld = (root: Object3D, material: Mesh['material'], loose: Array<Object3D> = []) => {
  const list: Array<Plain> = []
  const collect = (o: Object3D) => {
    for (const child of o.children) {
      if (loose.includes(child)) {
        continue
      }
      if (isPlain(child)) {
        list.push(child)
      }
      collect(child)
    }
  }
  collect(root)
  if (list.length === 0) {
    return null
  }
  root.updateWorldMatrix(true, true)
  toRoot.copy(root.matrixWorld).invert()
  const count = list.reduce((n, { geometry: g }) => n + g.getAttribute('position').count, 0)
  const corners = list.reduce((n, { geometry: g }) => n + (g.index?.count ?? g.getAttribute('position').count), 0)
  const position = new Float32Array(count * 3)
  const normal = new Float32Array(count * 3)
  const color = new Float32Array(count * 3)
  const finish = new Float32Array(count * 2)
  const index = new Uint32Array(corners)
  let v = 0
  let c = 0
  for (const mesh of list) {
    const { geometry: g, material: m } = mesh
    at.multiplyMatrices(toRoot, mesh.matrixWorld)
    turn.getNormalMatrix(at)
    const [ps, ns, cs] = [
      g.getAttribute('position'),
      g.getAttribute('normal'),
      m.vertexColors ? g.getAttribute('color') : null,
    ]
    for (let i = 0; i < ps.count; i++) {
      p.fromBufferAttribute(ps, i)
        .applyMatrix4(at)
        .toArray(position, (v + i) * 3)
      p.fromBufferAttribute(ns, i)
        .applyMatrix3(turn)
        .normalize()
        .toArray(normal, (v + i) * 3)
      color[(v + i) * 3] = m.color.r * (cs?.getX(i) ?? 1)
      color[(v + i) * 3 + 1] = m.color.g * (cs?.getY(i) ?? 1)
      color[(v + i) * 3 + 2] = m.color.b * (cs?.getZ(i) ?? 1)
      finish[(v + i) * 2] = 'metalness' in m ? m.metalness : 0
      finish[(v + i) * 2 + 1] = 'roughness' in m ? m.roughness : 1
    }
    const n = g.index?.count ?? ps.count
    for (let i = 0; i < n; i++) {
      index[c + i] = v + (g.index ? g.index.getX(i) : i)
    }
    v += ps.count
    c += n
    // What hangs on it stays where it is.
    for (const child of mesh.children.slice()) {
      must(mesh.parent, 'parent').attach(child)
    }
    mesh.removeFromParent()
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(position, 3))
  g.setAttribute('normal', new BufferAttribute(normal, 3))
  g.setAttribute('color', new BufferAttribute(color, 3))
  g.setAttribute('finish', new BufferAttribute(finish, 2))
  g.setIndex(new BufferAttribute(index, 1))
  const one = new Mesh(g, material)
  one.castShadow = one.receiveShadow = true
  root.add(one)
  return one
}
