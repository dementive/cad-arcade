/** What the camera sees just now: one frustum, set once a frame. */
import { Camera, Frustum, Matrix4, Sphere, Vector3, type Object3D } from 'three'

const m_ = new Matrix4()
const f_ = new Frustum()
const b_ = new Sphere(new Vector3(), 1)

/** Is a ball of this radius in the picture just now? */
export const reaches = (x: number, y: number, z: number, r: number) => {
  b_.center.set(x, y, z)
  b_.radius = r
  return f_.intersectsSphere(b_)
}
/** In the picture just now? */
export const inSight = (x: number, y: number, z: number) => reaches(x, y, z, 2)
/** Look through this camera from now on. */
export const aim = (camera: Object3D) => {
  if (camera instanceof Camera) {
    f_.setFromProjectionMatrix(m_.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
  }
}
