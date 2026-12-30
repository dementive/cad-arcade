import { InstancedMesh, type Object3D } from 'three'

/** Whether it is an instanced mesh, as far as the type system can tell. */
export const isInstanced = (o: Object3D | undefined): o is InstancedMesh => o instanceof InstancedMesh
