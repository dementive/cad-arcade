// The loading curtain drawn over the scene while the graphics chip compiles shaders and uploads textures.

import { isRecord, must } from '../../core/must'
import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import {
  InstancedMesh,
  type Line,
  type Material,
  Mesh,
  type Object3D,
  Points,
  type Scene,
  Sprite,
  Texture,
} from 'three'

type Drawable = Mesh | Points | Line | Sprite
const drawable = (o: Object3D): o is Drawable =>
  o instanceof Mesh || o instanceof Points || o instanceof Sprite || 'isLine' in o

/** How many pixels a picture has, whatever it is made of. */
const pixels = (image: unknown) =>
  isRecord(image) && typeof image.width === 'number' && typeof image.height === 'number'
    ? image.width * image.height
    : 0
/** How many of something a geometry has, if it has any. */
const countOf = (attribute: { count: number } | undefined) => attribute?.count ?? 0

/** What makes the graphics chip write a new program, and what makes it take in a new picture. */
const programOf = (o: Drawable, m: Material) => {
  return [
    m.type,
    m.customProgramCacheKey(),
    'map' in m && m.map instanceof Texture,
    m.vertexColors,
    m.side,
    m.transparent,
    o instanceof InstancedMesh,
    o instanceof InstancedMesh && o.instanceColor !== null,
    o.receiveShadow,
    o.castShadow,
  ].join()
}

/** Everything in the scene, in handfuls that take the chip about a frame each. */
const handfuls = (scene: Scene) => {
  const list: Array<Array<Object3D>> = [[]]
  const programs = new Set<string>()
  const pictures = new Set<Texture>()
  let weight = 0
  scene.traverse((o) => {
    if (!drawable(o)) {
      return
    }
    const { material, geometry } = o
    for (const m of [material].flat()) {
      const key = programOf(o, m)
      if (!programs.has(key)) {
        weight += 1
      }
      programs.add(key)
      const map = 'map' in m && m.map instanceof Texture ? m.map : null
      if (map && !pictures.has(map)) {
        weight += pixels(map.image) / 1.2e6
      }
      if (map) {
        pictures.add(map)
      }
    }
    weight += countOf(geometry.getAttribute('position')) / 4e5
    list[list.length - 1]!.push(o)
    if (weight < 0.8) {
      return
    }
    weight = 0
    list.push([])
  })
  return list
}

/**
 * Draws everything once behind the loading screen, a handful a frame, hidden things and all. The first look at anything
 * is what makes a game stutter; this has all of those out of the way before anybody plays.
 */
export const Curtain = ({
  composer,
  progress,
  done,
}: {
  composer: { current: { passes: Array<{ enabled: boolean }> } | null }
  progress: (t: number) => void
  done: () => void
}) => {
  const scene = useThree((s) => s.scene)
  const work = useRef<{ list: Array<Array<Object3D>>; n: number; undo: Array<() => void> } | null>(null)
  // After the game has moved everything, right before it is drawn.
  useFrame(() => {
    const w = work.current ?? { list: handfuls(scene), n: -4, undo: [] }
    work.current = w
    w.n++
    // The effects write half a dozen programs of their own: the background first, then those, then the rest.
    const effects = composer.current?.passes.at(-1)
    if (effects) {
      effects.enabled = w.n > -2
    }
    w.list.forEach((some, i) => {
      for (const o of some) {
        const { mask } = o.layers
        if (i > w.n) {
          o.layers.mask = 0
          w.undo.push(() => void (o.layers.mask = mask))
          continue
        }
        const culled = o.frustumCulled
        o.frustumCulled = false
        w.undo.push(() => void (o.frustumCulled = culled))
        for (let up: Object3D | null = o; up; up = up.parent) {
          if (up.visible) {
            continue
          }
          const hidden = up
          hidden.visible = true
          w.undo.push(() => void (hidden.visible = false))
        }
      }
    })
  }, 0.5)
  useFrame(() => {
    const w = must(work.current, 'current')
    for (const undo of w.undo.splice(0).reverse()) {
      undo()
    }
    progress(Math.min(1, Math.max(0, w.n + 1) / w.list.length))
    if (w.n > w.list.length) {
      done()
    }
  }, 1.5)
  return null
}
