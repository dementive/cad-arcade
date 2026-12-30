// Types for the CAD reader library, which ships none: only what the reader worker uses.
declare module 'occt-import-js' {
  interface OcctMesh {
    attributes: { position: { array: ArrayLike<number> }; normal?: { array: ArrayLike<number> } | undefined }
    index: { array: ArrayLike<number> }
    brep_faces?: Array<{ first: number; last: number }> | undefined
  }
  interface OcctResult {
    success: boolean
    meshes: Array<OcctMesh>
  }
  interface OcctReadParams {
    linearUnit: string
    linearDeflectionType: string
    linearDeflection: number
    angularDeflection: number
  }
  type OcctRead = (content: Uint8Array, params: OcctReadParams | null) => OcctResult
  export interface OcctReader {
    ReadStepFile: OcctRead
    ReadIgesFile: OcctRead
    ReadBrepFile: OcctRead
  }
  const load: (options?: { locateFile?: (name: string) => string }) => Promise<OcctReader>
  export default load
}
