// The heavy geometry for looking at a park, built together with the park so that opening the game only has to put it up.

import { type BufferGeometry, CatmullRomCurve3, type Matrix4, TubeGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Built, Park } from './park'
import { creasesOf, railPoint } from './rails'

/** Everything to look at that takes real arithmetic. Made with the park, so that opening the game is only putting it up. */
export interface Drawn {
  /** The distance grid as the shaders read it. */
  field: { bytes: Uint8Array; matrix: Matrix4 }
  /** The part. Bores should shine like bores, not like fifty flats. */
  body: BufferGeometry
  coping: BufferGeometry | null
  pieces: Array<BufferGeometry>
  /** Both ends of every edge of the part, for the drawing on the bench. */
  edges: Float32Array
  /** Tiling noise: red is four octaves of cloud, green is fine grain. */
  noise: Uint8Array
}

/** Steel pipe along every lip you can ride up to, so you can see it coming. */
const coping = (park: Park) => {
  const { field } = park
  const n = new Vector3()
  const pipes = park.rails.flatMap((rail) => {
    if (/Hose|Rod|Pin|Handrail|Rail$/.test(rail.name)) {
      return []
    }
    let lips = 0
    for (let i = 1; i <= 5; i++) {
      const p = railPoint(rail, (rail.length * i) / 6)
      field.normal(p.setZ(p.z - 0.5), n).setZ(0)
      if (n.lengthSq() < 0.2) {
        continue
      }
      n.normalize()
      let drop = 0
      while (drop < 13 && field.xyz(p.x + n.x * 3, p.y + n.y * 3, p.z - drop) > 0.1) {
        drop += 0.5
      }
      if (drop > 2 && drop < 13) {
        lips++
      }
    }
    if (lips < 3) {
      return []
    }
    const at = rail.points.map((p) => p.clone().setZ(p.z - 0.1))
    const g = new TubeGeometry(
      new CatmullRomCurve3(at, false, 'catmullrom', 0),
      Math.min(600, Math.max(2, at.length * 3, Math.ceil(rail.length / 3))),
      0.17,
      7,
    )
    g.deleteAttribute('uv')
    return [g.toNonIndexed()]
  })
  return pipes.length !== 0 ? mergeGeometries(pipes) : null
}

/** `made` is what took no park to make. */
export const drawPark = (park: Built, made: Pick<Drawn, 'field' | 'body' | 'noise'>): Drawn => ({
  ...made,
  coping: coping(park),
  pieces: park.pieces.map((p) => p.geometry()),
  edges: creasesOf(park.part).positions,
})
