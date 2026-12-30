import { Box3, OrthographicCamera, Vector3, type WebGLRenderer } from 'three'
import { lull } from '../../../../core/spare'
import { anybody } from '../../people/look'
import type { World } from '../../world/world'
import { shootQuietly, tight } from '../fly/art'
import { drop, indoors } from './bits'
import { type Kind, model } from './rides'

/* Pictures of all vehicles, taken of the vehicles themselves. Once for as long as the page is open. */
const W = 432
const H = 264
const COLORS: Partial<Record<Kind, string>> = {
  car: '#4f9f86',
  sport: '#e2483a',
  bus: '#e2553f',
  van: '#f2efe6',
  lorry: '#3f79c8',
  bike: '#e07a3f',
}
export const pictures = new Map<Kind, string>()
/** Those that are not there yet, one after the other, without holding up a frame. */
export const develop = async (
  gl: WebGLRenderer,
  world: World,
  kinds: Array<Kind>,
  tell: () => void,
  over: () => boolean,
) => {
  for (const kind of kinds) {
    for (let i = 0; i < 3 && !pictures.has(kind) && !over(); i++) {
      await lull(7)
      await take(gl, world, kind)
      tell()
    }
  }
}
const take = async (gl: WebGLRenderer, world: World, kind: Kind) => {
  const m = model(kind, anybody(7), world, COLORS[kind])
  m.doll?.group.removeFromParent()
  indoors(m.group)
  const box = new Box3().setFromObject(m.group)
  const mid = box.getCenter(new Vector3())
  // A bus as large as a bicycle: each fills its picture.
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0.1, 200)
  cam.up.set(0, 0, 1)
  cam.position.copy(mid).add(new Vector3(0.62, -1, 0.42).normalize().multiplyScalar(60))
  cam.lookAt(mid)
  cam.updateMatrixWorld()
  const v = new Vector3()
  let [x, y] = [0, 0]
  for (let i = 0; i < 8; i++) {
    v.set(
      (i & 1) !== 0 ? box.max.x : box.min.x,
      (i & 2) !== 0 ? box.max.y : box.min.y,
      (i & 4) !== 0 ? box.max.z : box.min.z,
    ).applyMatrix4(cam.matrixWorldInverse)
    x = Math.max(x, Math.abs(v.x))
    y = Math.max(y, Math.abs(v.y))
  }
  const k = Math.max(x / W, y / H) * 1.1
  Object.assign(cam, { left: -W * k, right: W * k, top: H * k, bottom: -H * k })
  cam.updateProjectionMatrix()
  const c = tight(await shootQuietly(gl, m.group, cam, '#fff0dc', '#cfe0ff', W, H), W / 2, H / 2)
  if (!c.dataset.blank) {
    await lull(7)
    pictures.set(kind, c.toDataURL())
  }
  drop(m.group)
  m.end()
}
