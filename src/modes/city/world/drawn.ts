/** Telling what is in a scene graph: guards for what a traversal finds. */
import { InstancedMesh, type Material, type Mesh, type Object3D } from 'three'

/** Anything that is drawn has a geometry and a material: a mesh, a sprite, a line. */

/** An instanced mesh, as a type: see `isMesh`. */
export const isInstanced = (o: Object3D | undefined): o is InstancedMesh => o instanceof InstancedMesh

export const hasGeometry = (o: Object3D): o is Mesh => 'geometry' in o && 'material' in o

/** The materials of a drawn thing, one or several. */
export const materialsOf = (o: Mesh): Array<Material> => (Array.isArray(o.material) ? o.material : [o.material])
