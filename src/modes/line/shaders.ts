import type { Camera, Object3D, Scene, WebGLRenderer, WebGLRenderTarget } from 'three'
import { breathe } from '../../core/Loading'

/**
 * Makes the shaders of a scene without stopping the page, for the first picture of it on `target`. Chromium makes them
 * all at once on the side. Firefox cannot say when one is ready and stops for each, so there they come one by one.
 * `within` is the scene it will hang in, if it does not yet.
 */
/** Whether something is drawn with a material: meshes, lines, points. */
export const isDrawn = (o: Object3D) => 'material' in o && o.material !== undefined && o.material !== null
const hasProgram = (x: unknown): x is { currentProgram?: { getUniforms: () => void } } =>
  typeof x === 'object' && x !== null

export const makeShaders = async (
  gl: WebGLRenderer,
  scene: Object3D,
  camera: Camera,
  target: WebGLRenderTarget,
  tell: (done: number) => void = () => {},
  stop = () => false,
  within?: Scene,
) => {
  // How they are made depends on what they are for.
  const aimed = <T>(f: () => T) => {
    gl.setRenderTarget(target)
    const x = f()
    gl.setRenderTarget(null)
    return x
  }
  if (gl.extensions.has('KHR_parallel_shader_compile')) {
    await aimed(() => gl.compileAsync(scene, camera, within))
    return
  }
  const all: Array<Object3D> = []
  scene.traverseVisible((o) => {
    if (isDrawn(o)) {
      all.push(o)
    }
  })
  // Reading every shader for warnings takes as long as making it.
  gl.debug.checkShaderErrors = false
  let last = performance.now()
  for (const [k, o] of all.entries()) {
    // Without its children: only this one.
    const { children } = o
    o.children = []
    const made = aimed(() => gl.compile(o, camera, within))
    o.children = children
    for (const m of made) {
      const properties: unknown = gl.properties.get(m)
      if (hasProgram(properties)) {
        properties.currentProgram?.getUniforms()
      }
    }
    if (performance.now() - last < 10) {
      continue
    }
    tell(k / all.length)
    await breathe()
    if (stop()) {
      return
    }
    last = performance.now()
  }
}
