// Turns a CAD or mesh file, or a Toolpath API result, into a `Part`: reads the file, finds its faces, stands it up and scales it for play.
import { type PartModel, buildRegionIndex } from '@toolpath/viewer'
import { normalizePartReport, parsePartGeometry } from '@toolpath/viewer/engine'
import { BufferAttribute, BufferGeometry, Matrix4, Mesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { type Part, finishPart } from './part'
import type { RawMesh } from './step.worker'
import { type ApiResult, buildShop, turnModel } from './shop'
import { voxelize } from './voxels'

/** Every part is played at this bounding-box diagonal, so a watch case and a shelf both work. */
const PLAY_DIAGONAL = 257
const CREASE = Math.cos((22 * Math.PI) / 180)

export const CAN_OPEN = /\.(step|stp|iges|igs|brep|stl|glb)$/i

/** Triangles sorted by face: the shape every import is turned into before it becomes a `Part`. */
interface Faces {
  position: Float32Array
  normal: Float32Array
  ends: Array<number>
}

const readCad = async (bytes: ArrayBuffer, kind: 'step' | 'iges' | 'brep'): Promise<Array<RawMesh>> => {
  const worker = new Worker(new URL('./step.worker.ts', import.meta.url), { type: 'module' })
  try {
    return await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => (data.error ? reject(new Error(data.error)) : resolve(data.meshes))
      worker.onerror = (e) => reject(new Error(e.message || 'The CAD reader crashed on this file.'))
      worker.postMessage({ bytes, kind }, [bytes])
    })
  } finally {
    worker.terminate()
  }
}

const readMesh = async (bytes: ArrayBuffer, stl: boolean): Promise<Array<RawMesh>> => {
  const out: Array<RawMesh> = []
  const add = (geometry: BufferGeometry, matrix?: Matrix4) => {
    const g = geometry.clone()
    if (matrix) g.applyMatrix4(matrix)
    const position = Float32Array.from(g.getAttribute('position').array)
    out.push({
      position,
      normal: null,
      index: g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: position.length / 3 }, (_, i) => i),
      faces: [],
    })
  }
  if (stl) add(new STLLoader().parse(bytes))
  else {
    const { scene } = await new GLTFLoader().parseAsync(bytes, '')
    scene.updateMatrixWorld(true)
    scene.traverse((o) => o instanceof Mesh && add(o.geometry, o.matrixWorld))
  }
  return out
}

/** A mesh file has no CAD faces, so call every patch without a sharp crease one face. */
const splitAtCreases = ({ position, index }: RawMesh): RawMesh => {
  const triangles = index.length / 3
  const ids = new Map<string, number>()
  const span = position.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1
  const grid = 1e5 / span
  const corner = Array.from(index, (i) => {
    const key = `${Math.round(position[i * 3] * grid)},${Math.round(position[i * 3 + 1] * grid)},${Math.round(position[i * 3 + 2] * grid)}`
    if (!ids.has(key)) ids.set(key, ids.size)
    return ids.get(key)!
  })
  const normals = Array.from({ length: triangles }, (_, t) => {
    const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromArray(position, index[t * 3 + k] * 3))
    return b.sub(a).cross(c.sub(a)).normalize()
  })
  const parent = Int32Array.from({ length: triangles }, (_, i) => i)
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]]
    return i
  }
  const edges = new Map<string, number>()
  for (let t = 0; t < triangles; t++) {
    for (let k = 0; k < 3; k++) {
      const a = corner[t * 3 + k]
      const b = corner[t * 3 + ((k + 1) % 3)]
      const key = a < b ? `${a},${b}` : `${b},${a}`
      const other = edges.get(key)
      if (other === undefined) edges.set(key, t)
      else if (normals[t].dot(normals[other]) > CREASE) parent[root(t)] = root(other)
    }
  }
  const order = Array.from({ length: triangles }, (_, t) => t).sort((a, b) => root(a) - root(b) || a - b)
  const sorted = new Uint32Array(index.length)
  const faces: RawMesh['faces'] = []
  order.forEach((t, at) => {
    sorted.set(index.subarray(t * 3, t * 3 + 3), at * 3)
    if (at === 0 || root(t) !== root(order[at - 1])) faces.push({ start: at, end: at })
    faces[faces.length - 1].end = at + 1
  })
  return { position, normal: null, index: sorted, faces }
}

const _a = new Vector3()
const _b = new Vector3()
const _c = new Vector3()
const _n = new Vector3()

/** Joins the solids and unrolls them, dropping triangles with no area and faces with none left. */
const unroll = (meshes: Array<RawMesh>): Faces => {
  const position: Array<number> = []
  const normal: Array<number> = []
  const ends: Array<number> = []
  for (const mesh of meshes) {
    for (const face of mesh.faces) {
      const before = position.length
      // Meshes without normals are shaded smooth within a face.
      const smooth = new Map<string, Vector3>()
      const at = (i: number) => `${mesh.position[i * 3]},${mesh.position[i * 3 + 1]},${mesh.position[i * 3 + 2]}`
      if (!mesh.normal) {
        for (let t = face.start; t < face.end; t++) {
          const ids = [0, 1, 2].map((k) => mesh.index[t * 3 + k])
          _a.fromArray(mesh.position, ids[0] * 3)
          _b.fromArray(mesh.position, ids[1] * 3).sub(_a)
          _c.fromArray(mesh.position, ids[2] * 3).sub(_a)
          _n.crossVectors(_b, _c)
          for (const id of ids) smooth.set(at(id), (smooth.get(at(id)) ?? new Vector3()).add(_n))
        }
        smooth.forEach((v) => v.normalize())
      }
      for (let t = face.start; t < face.end; t++) {
        const ids = [0, 1, 2].map((k) => mesh.index[t * 3 + k])
        _a.fromArray(mesh.position, ids[0] * 3)
        _b.fromArray(mesh.position, ids[1] * 3).sub(_a)
        _c.fromArray(mesh.position, ids[2] * 3).sub(_a)
        if (!(_n.crossVectors(_b, _c).lengthSq() > 1e-16)) continue
        _n.normalize()
        for (const id of ids) {
          position.push(mesh.position[id * 3], mesh.position[id * 3 + 1], mesh.position[id * 3 + 2])
          const own = mesh.normal ? _a.fromArray(mesh.normal, id * 3) : smooth.get(at(id))!
          const use = own.dot(_n) > 0.2 ? own : _n
          normal.push(use.x, use.y, use.z)
        }
      }
      if (position.length > before) ends.push(position.length / 9)
    }
  }
  if (!ends.length) throw new Error('There is no solid shape in this file.')
  return { position: Float32Array.from(position), normal: Float32Array.from(normal), ends }
}

const toPart = (faces: Faces, turn: Matrix4, name: string, id: string, result?: ApiResult): Part => {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(faces.position.slice(), 3))
  geometry.setAttribute('normal', new BufferAttribute(faces.normal.slice(), 3))
  geometry.applyMatrix4(turn)
  geometry.computeBoundingBox()
  const box = geometry.boundingBox!
  const scale = PLAY_DIAGONAL / box.min.distanceTo(box.max)
  // Copied out: moving the geometry moves its box too.
  const { x, y } = box.getCenter(new Vector3())
  const move = new Vector3(-x, -y, -box.min.z)
  geometry.translate(move.x, move.y, move.z)
  geometry.scale(scale, scale, scale)
  if (result) {
    const toPlay = new Matrix4()
      .makeScale(scale, scale, scale)
      .multiply(new Matrix4().makeTranslation(move))
      .multiply(turn)
    return finishPart({
      id,
      name,
      model: turnModel(result.model, turn),
      geometry,
      scale,
      shop: buildShop(result.analysis, result.plan, toPlay),
    })
  }

  const p = geometry.getAttribute('position').array
  const triangleCount = p.length / 9
  let start = 0
  const regions = faces.ends.map((end, idx) => {
    const first = new Vector3()
    let flat = true
    let area = 0
    for (let t = start; t < end; t++) {
      _a.fromArray(p, t * 9)
      _b.fromArray(p, t * 9 + 3).sub(_a)
      _c.fromArray(p, t * 9 + 6).sub(_a)
      _n.crossVectors(_b, _c)
      area += _n.length() / 2
      _n.normalize()
      if (t === start) first.copy(_n)
      else if (_n.dot(first) < 0.9998) flat = false
    }
    const region = { idx, splitOrigin: idx, shapeKind: flat ? 'Plane' : 'Curved', area, triangles: { start, end } }
    start = end
    return region
  })
  const model: PartModel = {
    partId: id,
    kernelVersion: '',
    regions,
    features: [],
    candidateDirections: [],
    mesh: { pointCount: triangleCount * 3, triangleCount, glbUrl: null, stlUrl: null, thumbnailUrl: null },
    regionIndex: buildRegionIndex({ regions, features: [], triangleCount }),
    warnings: [],
  }
  return finishPart({ id, name, model, geometry, scale })
}

/** Rotations that bring +Z, -Z, +X, -X, +Y, -Y up. */
const UPS = [
  new Matrix4(),
  new Matrix4().makeRotationX(Math.PI),
  new Matrix4().makeRotationY(-Math.PI / 2),
  new Matrix4().makeRotationY(Math.PI / 2),
  new Matrix4().makeRotationX(Math.PI / 2),
  new Matrix4().makeRotationX(-Math.PI / 2),
]

/** How good a side is to have up: how much water it would hold, then how flat the part lies. */
const upScore = (part: Part) => {
  const { nx, ny, nz, solid } = voxelize(part, Math.max(part.size.x, part.size.y, part.size.z) / 56, 1)
  const height = new Float32Array(nx * ny)
  for (let i = 0; i < nx * ny; i++) {
    let z = nz - 1
    while (z >= 0 && !solid[i + nx * ny * z]) z--
    height[i] = z + 1
  }
  // The level water settles at in each column: lower it from the top until nothing changes.
  const level = Float32Array.from(height, (h, i) => {
    const x = i % nx
    const y = (i / nx) | 0
    return x === 0 || y === 0 || x === nx - 1 || y === ny - 1 ? h : nz
  })
  for (let changed = true; changed;) {
    changed = false
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k < nx * ny; k++) {
        const i = pass ? nx * ny - 1 - k : k
        const x = i % nx
        const y = (i / nx) | 0
        if (x === 0 || y === 0 || x === nx - 1 || y === ny - 1) continue
        const next = Math.max(height[i], Math.min(level[i - 1], level[i + 1], level[i - nx], level[i + nx]))
        if (next < level[i]) {
          level[i] = next
          changed = true
        }
      }
    }
  }
  let held = 0
  for (let i = 0; i < height.length; i++) held += level[i] - height[i]
  const box = (nx - 2) * (ny - 2) * (nz - 2)
  return held / box + 0.35 * (1 - part.size.z / Math.max(part.size.x, part.size.y, part.size.z))
}

export interface Source {
  id: string
  name: string
  faces: Faces
  turn: Matrix4
  result?: ApiResult
}

export const buildSource = (source: Source) => toPart(source.faces, source.turn, source.name, source.id, source.result)

const bestUp = (faces: Faces, name: string, id: string): Matrix4 => {
  let turn = UPS[0]
  let best = -Infinity
  for (const up of UPS) {
    const score = upScore(toPart(faces, up, name, id)) + (up === UPS[0] ? 0.02 : 0)
    if (score > best) {
      best = score
      turn = up
    }
  }
  return turn.clone()
}

/** Reads any file in `CAN_OPEN` and puts its best side up. */
export const readSource = async (name: string, id: string, bytes: ArrayBuffer): Promise<Source> => {
  const ext = name.split('.').pop()!.toLowerCase()
  if (!CAN_OPEN.test(name)) throw new Error(`Can't open .${ext} files. STEP, IGES, BREP, STL and GLB work.`)
  const meshes =
    ext === 'stl' || ext === 'glb'
      ? await readMesh(bytes, ext === 'stl')
      : await readCad(bytes, ext === 'brep' ? 'brep' : ext.startsWith('ig') ? 'iges' : 'step')
  const faces = unroll(meshes.map((mesh) => (mesh.faces.length ? mesh : splitAtCreases(mesh))))
  return { id, name, faces, turn: bestUp(faces, name, id) }
}

/** The viewer's reader asks for a part id and a version, which a saved result leaves out. */
const readReport = (report: object) => normalizePartReport({ partId: 'part', kernelVersion: '1.0.0', ...report })

/** A saved Toolpath API result: its own mesh, so its faces and features fit, stood up and sized like any other file. */
export const readApiResult = async (
  name: string,
  id: string,
  analysis: any,
  plan: any,
  glb: ArrayBuffer,
): Promise<Source> => {
  const model = readReport(analysis.report)
  const geometry = await parsePartGeometry(glb, model.mesh, 'glb')
  const faces: Faces = {
    position: Float32Array.from(geometry.getAttribute('position').array),
    normal: Float32Array.from(geometry.getAttribute('normal').array),
    ends: model.regions.map((r) => r.triangles.end),
  }
  geometry.dispose()
  return { id, name, faces, turn: bestUp(faces, name, id), result: { analysis, plan, model } }
}
