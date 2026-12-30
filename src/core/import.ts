// Turns a CAD or mesh file, or a Toolpath API result, into a `Part`: reads the file, finds its faces, stands it up and scales it for play.
import { must, or } from './must'
import { type PartModel, buildRegionIndex } from '@toolpath/viewer'
import { normalizePartReport, parsePartGeometry } from '@toolpath/viewer/engine'
import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { type Part, finishPart } from './part'
import type { RawMesh, WorkerReply } from './step.worker'
import type { SavedAnalysis, SavedPlan } from './saved'
import { type ApiResult, buildShop, turnModel } from './shop'
import { isMesh } from './surface'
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

let waiting: Worker | null = null
/** Gets a reader for CAD files going: three megabytes, so ask for it as soon as somebody looks for a file. */
export const cadReader = () =>
  (waiting ??= new Worker(new URL('./step.worker.ts', import.meta.url), { type: 'module' }))
const readCad = async (bytes: ArrayBuffer, kind: 'step' | 'iges' | 'brep'): Promise<Array<RawMesh>> => {
  const worker = cadReader()
  waiting = null
  try {
    return await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<WorkerReply>) =>
        'error' in data ? reject(new Error(data.error)) : resolve(data.meshes)
      worker.onerror = (e) => reject(new Error(e.message !== '' ? e.message : 'The CAD reader crashed on this file.'))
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
    if (matrix) {
      g.applyMatrix4(matrix)
    }
    const position = Float32Array.from(g.getAttribute('position').array)
    out.push({
      position,
      normal: null,
      index: g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: position.length / 3 }, (_, i) => i),
      faces: [],
    })
  }
  if (stl) {
    const { STLLoader } = await import('three/addons/loaders/STLLoader.js')
    add(new STLLoader().parse(bytes))
  } else {
    const { scene } = await new GLTFLoader().parseAsync(bytes, '')
    scene.updateMatrixWorld(true)
    scene.traverse((o) => {
      if (isMesh(o)) {
        add(o.geometry, o.matrixWorld)
      }
    })
  }
  return out
}

/** A mesh file has no CAD faces, so call every patch without a sharp crease one face. */
const splitAtCreases = ({ position, index }: RawMesh): RawMesh => {
  const triangles = index.length / 3
  const ids = new Map<string, number>()
  const span = or(
    position.reduce((m, v) => Math.max(m, Math.abs(v)), 0),
    1,
  )
  const grid = 1e5 / span
  const corner = Array.from(index, (i) => {
    const key = `${Math.round(position[i * 3]! * grid)},${Math.round(position[i * 3 + 1]! * grid)},${Math.round(position[i * 3 + 2]! * grid)}`
    if (!ids.has(key)) {
      ids.set(key, ids.size)
    }
    return must(ids.get(key))
  })
  const normals = Array.from({ length: triangles }, (_, t) => {
    const pointOf = (k: number) => new Vector3().fromArray(position, index[t * 3 + k]! * 3)
    const a = pointOf(0)
    return pointOf(1).sub(a).cross(pointOf(2).sub(a)).normalize()
  })
  const parent = Int32Array.from({ length: triangles }, (_, i) => i)
  const root = (i: number): number => {
    while (parent[i] !== i) {
      i = parent[i] = parent[parent[i]!]!
    }
    return i
  }
  const edges = new Map<string, number>()
  for (let t = 0; t < triangles; t++) {
    for (let k = 0; k < 3; k++) {
      const a = corner[t * 3 + k]!
      const b = corner[t * 3 + ((k + 1) % 3)]!
      const key = a < b ? `${a},${b}` : `${b},${a}`
      const other = edges.get(key)
      if (other === undefined) {
        edges.set(key, t)
      } else if (normals[t]!.dot(normals[other]!) > CREASE) {
        parent[root(t)] = root(other)
      }
    }
  }
  const order = Array.from({ length: triangles }, (_, t) => t).sort((a, b) => or(root(a) - root(b), a - b))
  const sorted = new Uint32Array(index.length)
  const faces: RawMesh['faces'] = []
  order.forEach((t, at) => {
    sorted.set(index.subarray(t * 3, t * 3 + 3), at * 3)
    if (at === 0 || root(t) !== root(order[at - 1]!)) {
      faces.push({ start: at, end: at })
    }
    faces[faces.length - 1]!.end = at + 1
  })
  return { position, normal: null, index: sorted, faces }
}

const a_ = new Vector3()
const b_ = new Vector3()
const c_ = new Vector3()
const n_ = new Vector3()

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
      const at = (i: number) => `${mesh.position[i * 3]!},${mesh.position[i * 3 + 1]!},${mesh.position[i * 3 + 2]!}`
      if (!mesh.normal) {
        for (let t = face.start; t < face.end; t++) {
          const ids = [0, 1, 2].map((k) => mesh.index[t * 3 + k]!)
          a_.fromArray(mesh.position, ids[0]! * 3)
          b_.fromArray(mesh.position, ids[1]! * 3).sub(a_)
          c_.fromArray(mesh.position, ids[2]! * 3).sub(a_)
          n_.crossVectors(b_, c_)
          for (const id of ids) {
            smooth.set(at(id), (smooth.get(at(id)) ?? new Vector3()).add(n_))
          }
        }
        smooth.forEach((v) => v.normalize())
      }
      for (let t = face.start; t < face.end; t++) {
        const ids = [0, 1, 2].map((k) => mesh.index[t * 3 + k]!)
        a_.fromArray(mesh.position, ids[0]! * 3)
        b_.fromArray(mesh.position, ids[1]! * 3).sub(a_)
        c_.fromArray(mesh.position, ids[2]! * 3).sub(a_)
        if (!(n_.crossVectors(b_, c_).lengthSq() > 1e-16)) {
          continue
        }
        n_.normalize()
        for (const id of ids) {
          position.push(mesh.position[id * 3]!, mesh.position[id * 3 + 1]!, mesh.position[id * 3 + 2]!)
          const own = mesh.normal ? a_.fromArray(mesh.normal, id * 3) : must(smooth.get(at(id)))
          const use = own.dot(n_) > 0.2 ? own : n_
          normal.push(use.x, use.y, use.z)
        }
      }
      if (position.length > before) {
        ends.push(position.length / 9)
      }
    }
  }
  if (ends.length === 0) {
    throw new Error('There is no solid shape in this file.')
  }
  return { position: Float32Array.from(position), normal: Float32Array.from(normal), ends }
}

const toPart = (faces: Faces, turn: Matrix4, name: string, id: string, result?: ApiResult): Part => {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(faces.position.slice(), 3))
  geometry.setAttribute('normal', new BufferAttribute(faces.normal.slice(), 3))
  geometry.applyMatrix4(turn)
  geometry.computeBoundingBox()
  const box = must(geometry.boundingBox, 'boundingBox')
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
      a_.fromArray(p, t * 9)
      b_.fromArray(p, t * 9 + 3).sub(a_)
      c_.fromArray(p, t * 9 + 6).sub(a_)
      n_.crossVectors(b_, c_)
      area += n_.length() / 2
      n_.normalize()
      if (t === start) {
        first.copy(n_)
      } else if (n_.dot(first) < 0.9998) {
        flat = false
      }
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
    while (z >= 0 && (solid[i + nx * ny * z] ?? 0) === 0) {
      z--
    }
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
        const i = pass !== 0 ? nx * ny - 1 - k : k
        const x = i % nx
        const y = (i / nx) | 0
        if (x === 0 || y === 0 || x === nx - 1 || y === ny - 1) {
          continue
        }
        const next = Math.max(height[i]!, Math.min(level[i - 1]!, level[i + 1]!, level[i - nx]!, level[i + nx]!))
        if (next < level[i]!) {
          level[i] = next
          changed = true
        }
      }
    }
  }
  let held = 0
  for (let i = 0; i < height.length; i++) {
    held += level[i]! - height[i]!
  }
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
  let turn = UPS[0]!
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
  const ext = must(name.split('.').pop()).toLowerCase()
  if (!CAN_OPEN.test(name)) {
    throw new Error(`Can't open .${ext} files. STEP, IGES, BREP, STL and GLB work.`)
  }
  const meshes =
    ext === 'stl' || ext === 'glb'
      ? await readMesh(bytes, ext === 'stl')
      : await readCad(bytes, ext === 'brep' ? 'brep' : ext.startsWith('ig') ? 'iges' : 'step')
  const faces = unroll(meshes.map((mesh) => (mesh.faces.length !== 0 ? mesh : splitAtCreases(mesh))))
  return { id, name, faces, turn: bestUp(faces, name, id) }
}

/** The viewer's reader asks for a part id and a version, which a saved result leaves out. */
const readReport = (report: object) => normalizePartReport({ partId: 'part', kernelVersion: '1.0.0', ...report })

/** A saved Toolpath API result: its own mesh, so its faces and features fit, stood up and sized like any other file. */
export const readApiResult = async (
  name: string,
  id: string,
  analysis: SavedAnalysis,
  plan: SavedPlan | null,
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
