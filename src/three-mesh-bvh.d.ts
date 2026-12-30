import type { Intersection, Material, Ray, Side } from 'three'
import 'three-mesh-bvh'

declare module 'three-mesh-bvh' {
  interface MeshBVHOptions {
    /** Keeps the triangles where they are and orders an index instead. Supported by the library, missing from its types. */
    indirect?: boolean
  }
  interface MeshBVH {
    /** The library's own types leave out that nothing may be hit. Overloads: this one is found first. */
    // oxlint-disable-next-line typescript/method-signature-style -- a property would clash with the method it adds an overload to
    raycastFirst(
      ray: Ray,
      materialOrSide?: Side | Array<Material> | Material,
      near?: number,
      far?: number,
    ): Intersection | null
  }
}
