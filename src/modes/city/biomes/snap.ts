import { Vector3 } from 'three'
import { raycast } from '../../../core/surface'
import type { Part } from '../../../core/part'

/** From a point in the air, straight at a wall. */
export const snapTo = (part: Part, x: number, y: number, z: number, dx: number, dy: number, far: number) => {
  const hit = raycast(part, new Vector3(x, y, z), new Vector3(dx, dy, 0).normalize(), far)
  if (!hit || Math.abs(hit.normal.z) > 0.12) {
    return null
  }
  const l = Math.hypot(hit.normal.x, hit.normal.y)
  let [nx, ny] = [hit.normal.x / l, hit.normal.y / l]
  if (nx * dx + ny * dy > 0) {
    ;[nx, ny] = [-nx, -ny]
  }
  return { x: hit.point.x, y: hit.point.y, nx, ny }
}
