import { must } from './must'
import {
  Box3,
  DirectionalLight,
  HemisphereLight,
  type Object3D,
  OrthographicCamera,
  PMREMGenerator,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import { useEffect, useState } from 'react'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { breathe } from './Loading'
import { isMesh } from './surface'

/*
 * Small pictures of real models, for buttons and lists: what lies on the road is what is on the button.
 *   const pictures = useThumbs('kart', things)     { nut: 'data:image/png…', … }, empty until they are taken
 * One renderer takes them all, one between two frames, and is gone again. They are kept for as long as the page is open.
 */
type Models = Record<string, () => Object3D | Promise<Object3D>>
const kept = new Map<string, Promise<Record<string, string>>>()
const ready = new Map<string, Record<string, string>>()
const SIZE = 160
const NONE = {}

const take = async (models: Models, from: [number, number, number]) => {
  const gl = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  gl.setSize(SIZE, SIZE, false)
  const scene = new Scene()
  const pmrem = new PMREMGenerator(gl)
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04)
  scene.environment = env.texture
  const key = new DirectionalLight('#fff3df', 2.4)
  key.position.set(-3, 6, 5)
  scene.add(key, new HemisphereLight('#ffffff', '#6f7bd0', 0.9))
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 1000)
  camera.position
    .set(...from)
    .normalize()
    .multiplyScalar(100)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  const paper = must(document.createElement('canvas').getContext('2d'))
  paper.canvas.width = paper.canvas.height = SIZE
  // A soft shadow all round: it has to stand out from dark glass and from white paper.
  Object.assign(paper, { shadowColor: '#0008', shadowBlur: SIZE * 0.035, shadowOffsetY: SIZE * 0.02 })
  const out: Record<string, string> = {}
  const p = new Vector3()
  try {
    for (const [name, make] of Object.entries(models)) {
      await breathe()
      const model = await make()
      scene.add(model)
      model.updateMatrixWorld(true)
      // As large as it can be: measured by its own corners, seen from the camera.
      const box = new Box3()
      model.traverse((o) => {
        if (!isMesh(o) || o.userData['loose'] === true) {
          return
        }
        const at = o.geometry.getAttribute('position')
        for (let i = 0; i < at.count; i++) {
          box.expandByPoint(
            p.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse),
          )
        }
      })
      const [x, y] = [(box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2]
      const r = Math.max(box.max.x - box.min.x, box.max.y - box.min.y) * 0.545
      Object.assign(camera, { left: x - r, right: x + r, top: y + r, bottom: y - r })
      camera.updateProjectionMatrix()
      gl.render(scene, camera)
      scene.remove(model)
      model.traverse((o) => {
        if (isMesh(o)) {
          o.geometry.dispose()
        }
      })
      paper.clearRect(0, 0, SIZE, SIZE)
      paper.drawImage(gl.domElement, 0, 0)
      out[name] = paper.canvas.toDataURL()
    }
  } finally {
    env.dispose()
    pmrem.dispose()
    gl.dispose()
    gl.forceContextLoss()
  }
  return out
}

/** Takes them before anybody sees the game, so that no frame of it has to. */
export const thumbs = (game: string, models: Models, from: [number, number, number] = [-3, 3.2, 6]) => {
  const had = kept.get(game)
  if (had) {
    return had
  }
  const job = take(models, from).then((r) => {
    ready.set(game, r)
    return r
  })
  kept.set(game, job)
  job.catch((e: unknown) => {
    kept.delete(game)
    console.warn('No pictures', e)
  })
  return job
}

export const useThumbs = <K extends string>(
  game: string,
  models: Record<K, () => Object3D | Promise<Object3D>>,
  from: [number, number, number] = [-3, 3.2, 6],
): Partial<Record<K, string>> => {
  const [, seen] = useState(ready.has(game))
  useEffect(() => {
    if (ready.has(game)) {
      return
    }
    let on = true
    thumbs(game, models, from).then(
      () => on && seen(true),
      () => {},
    )
    return () => {
      on = false
    }
    // The pictures are taken once per game, from the models and the camera of the first call.
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- later models and cameras are not wanted
  }, [game])
  return ready.get(game) ?? NONE
}
