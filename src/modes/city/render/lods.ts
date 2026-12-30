/** Shows, hides and simplifies tiles of the city as the camera moves, so that far things are cheap and nothing pops. */
import { must } from '../../../core/must'
import { type BufferGeometry, type InstancedMesh, type Material, type Object3D, Sphere, Vector3 } from 'three'
import { BAND } from './shaders'

export interface Lod {
  mesh: InstancedMesh
  center: Vector3
  radius: number
  away: number
  /** Simpler shapes from given distances on, nearest first. */
  steps: Array<{ from: number; g: BufferGeometry }>
  /** Which of them it has, and since when; the one it had before; and that one drawn once more, as long as the two change places. */
  now: number
  before: number
  since: number
  still: Material
  twin: InstancedMesh | null
  /** The frame it was last looked at: what was not in the picture has no need to change slowly. */
  seen: number
  /** Only worth drawing after dark. */
  night?: boolean
  /** The side of the part it stands on: hidden when that faces away. */
  owner: Object3D | null
  /** Smaller tiles of the same things, shown instead from nearer than `split`. */
  kids?: Array<Lod>
  up?: string | undefined
  split?: number
}
const w_ = new Vector3()
/** How long one shape takes to hand over to another, in milliseconds. */
const HANDS = 450
/** Shows, hides and simplifies tiles of the city as the camera moves. */
export class Lods {
  list: Array<Lod> = []
  /** Tiles within bigger tiles are looked at only when the bigger one is near. */
  private readonly inner = new Set<Lod>()
  add(l: Lod) {
    l.mesh.boundingSphere = new Sphere(l.center.clone(), l.radius)
    l.mesh.frustumCulled = true
    if (l.twin) {
      l.twin.boundingSphere = l.mesh.boundingSphere
      l.twin.frustumCulled = true
      l.twin.visible = false
    }
    this.list.push(l)
    for (const k of l.kids ?? []) {
      this.inner.add(k)
    }
  }
  private hide(l: Lod) {
    l.mesh.visible = false
    if (l.twin) {
      l.twin.visible = false
    }
    for (const k of l.kids ?? []) {
      this.hide(k)
    }
  }
  private turn = 9
  update(eye: Vector3, night: number, quality = 1) {
    this.turn++
    const now = performance.now()
    const look = (l: Lod) => {
      if (l.owner && !l.owner.visible) {
        return
      }
      w_.copy(l.center).applyMatrix4(l.mesh.matrixWorld)
      const d = Math.max(0, w_.distanceTo(eye) - l.radius) / quality
      if (l.kids) {
        if (d < must(l.split, 'split')) {
          l.mesh.visible = false
          if (l.twin) {
            l.twin.visible = false
          }
          l.kids.forEach(look)
          return
        }
        l.kids.forEach((k) => this.hide(k))
      }
      l.mesh.visible = d < l.away && (!l.night || night > 0.02)
      if (!l.twin) {
        return
      }
      l.twin.visible = false
      if (!l.mesh.visible) {
        return
      }
      let to = 0
      l.steps.forEach((s, i) => {
        if (d >= s.from) {
          to = i
        }
      })
      const old = l.seen < this.turn - 1
      l.seen = this.turn
      if (l.since !== 0 && (old || now - l.since > HANDS)) {
        l.since = 0
      }
      if (to !== l.now && l.since === 0) {
        l.before = l.now
        l.now = to
        l.since = old ? 0 : now
      }
      l.mesh.geometry = l.steps[l.now]!.g
      l.mesh.material = l.since !== 0 ? l.twin.material : l.still
      if (l.since === 0) {
        return
      }
      // A dot at a time: what the one lets go of, the other one gets.
      const t = Math.min(1, (now - l.since) / HANDS)
      l.twin.visible = true
      l.twin.geometry = l.steps[l.before]!.g
      for (const [g, a, b] of [
        [l.mesh.geometry, 0, t],
        [l.twin.geometry, t, 1],
      ] as const) {
        const q = g.getAttribute('aDoor')
        q.setXY(0, a, b)
        q.needsUpdate = true
      }
    }
    for (const l of this.list) {
      if (!this.inner.has(l)) {
        look(l)
      }
    }
  }
  dispose() {
    for (const l of this.list) {
      for (const s of l.steps) {
        s.g.dispose()
      }
    }
  }
}
/** How much of the near shape is there at a distance, when the simpler one takes over at `swap`. */
export const nearness = (d: number, swap: number) => {
  const t = Math.min(1, Math.max(0, (d / swap - 1 + BAND) / (2 * BAND)))
  return 1 - t * t * (3 - 2 * t)
}
/** The same for the last of it, before it is too far off to be seen at all. */
export const thereness = (d: number, gone: number) => {
  const t = Math.min(1, Math.max(0, (d / gone - 0.72) / 0.28))
  return 1 - t * t * (3 - 2 * t)
}
