import type { Camera, Mesh, Object3D, Scene, WebGLRenderer, WebGLRenderTarget } from 'three'
import { breathe } from '../../core/Loading'

/**
 * Makes the shaders of a scene without stopping the page, for the first picture of it on `target`. Chromium makes them
 * all at once on the side. Firefox cannot say when one is ready and stops for each, so there they come one by one.
 * `within` is the scene it will hang in, if it does not yet.
 */
export const makeShaders = async (
  gl: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  target: WebGLRenderTarget,
  tell: (done: number) => void = () => {},
  stop = () => false,
  within = scene,
) => {
  // How they are made depends on what they are for.
  const aimed = <T>(f: () => T) => {
    gl.setRenderTarget(target)
    const x = f()
    gl.setRenderTarget(null)
    return x
  }
  if (gl.extensions.has('KHR_parallel_shader_compile'))
    return void (await aimed(() => gl.compileAsync(scene, camera, within)))
  const all: Array<Object3D> = []
  scene.traverseVisible((o) => void ((o as Mesh).material && all.push(o)))
  // Reading every shader for warnings takes as long as making it.
  gl.debug.checkShaderErrors = false
  let last = performance.now()
  for (const [k, o] of all.entries()) {
    // Without its children: only this one.
    const { children } = o
    o.children = []
    const made = aimed(() => gl.compile(o, camera, within))
    o.children = children
    for (const m of made)
      (gl.properties.get(m) as { currentProgram?: { getUniforms: () => void } }).currentProgram?.getUniforms()
    if (performance.now() - last < 10) continue
    tell(k / all.length)
    await breathe()
    if (stop()) return
    last = performance.now()
  }
}
