// Runs the CAD reader in a worker, so the page stays awake while a STEP, IGES or BREP file is read.
import occtimportjs, { type OcctReader } from 'occt-import-js'
import wasmUrl from 'occt-import-js/dist/occt-import-js.wasm?url'

/** One solid's triangles, with the range each CAD face covers. */
export interface RawMesh {
  position: Float32Array
  normal: Float32Array | null
  index: Uint32Array
  /** Triangle ranges, half open. */
  faces: Array<{ start: number; end: number }>
}

/** What the worker answers with: the solids it read, or why it could not. */
export type WorkerReply = { meshes: Array<RawMesh> } | { error: string }

let occtReader: Promise<OcctReader> | null = null
const occt = () => (occtReader ??= occtimportjs({ locateFile: () => wasmUrl }))
// A file comes soon.
occt().catch(() => {})

self.onmessage = async ({ data }: MessageEvent<{ bytes: ArrayBuffer; kind: 'step' | 'iges' | 'brep' }>) => {
  try {
    const reader = await occt()
    const read = { step: reader.ReadStepFile, iges: reader.ReadIgesFile, brep: reader.ReadBrepFile }[data.kind]
    const result = read.call(reader, new Uint8Array(data.bytes), {
      linearUnit: 'millimeter',
      linearDeflectionType: 'bounding_box_ratio',
      linearDeflection: 0.0008,
      angularDeflection: 0.3,
    })
    if (!result.success) {
      throw new Error('The CAD reader could not read this file.')
    }
    const meshes: Array<RawMesh> = result.meshes.map((mesh) => ({
      position: Float32Array.from(mesh.attributes.position.array),
      normal: mesh.attributes.normal ? Float32Array.from(mesh.attributes.normal.array) : null,
      index: Uint32Array.from(mesh.index.array),
      faces: (mesh.brep_faces ?? []).map((face) => ({ start: face.first, end: face.last + 1 })),
    }))
    self.postMessage({ meshes } satisfies WorkerReply)
  } catch (cause) {
    self.postMessage({ error: cause instanceof Error ? cause.message : String(cause) } satisfies WorkerReply)
  }
}
