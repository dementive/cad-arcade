import { type Camera, type Object3D, Scene, type WebGLRenderer, type WebGLRenderTarget } from 'three'
import { linked } from '../../core/chip'
import { breathe } from '../../core/Loading'

/** Whether something is drawn with a material: meshes, lines, points. */
export const isDrawn = (o: Object3D) => 'material' in o && o.material !== undefined && o.material !== null

/**
 * Makes the shaders of a scene without stopping the page, for the first picture of it on `target`. All are ordered, a
 * few at a time, and the graphics chip makes them on the side. `within` is the scene it will hang in, if it does not yet.
 */
export const makeShaders = async (
  gl: WebGLRenderer,
  scene: Object3D,
  camera: Camera,
  target: WebGLRenderTarget,
  tell: (done: number) => void = () => {},
  stop = () => false,
  within?: Scene,
) => {
  const all: Array<Object3D> = []
  scene.traverseVisible((o) => {
    if (isDrawn(o)) {
      all.push(o)
    }
  })
  let last = performance.now()
  for (const [k, o] of all.entries()) {
    // Without its children: only this one. How it is made depends on what it is for.
    const { children } = o
    o.children = []
    gl.setRenderTarget(target)
    gl.compile(o, camera, within ?? (scene instanceof Scene ? scene : undefined))
    gl.setRenderTarget(null)
    o.children = children
    if (performance.now() - last < 6) {
      continue
    }
    tell(k / all.length)
    await breathe()
    if (stop()) {
      return
    }
    last = performance.now()
  }
  await linked(gl)
}
