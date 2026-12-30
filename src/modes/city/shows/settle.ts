import { isMesh } from '../../../core/surface'
import { must } from '../../../core/must'
import { InstancedMesh, type Mesh, type Object3D, Sphere, type Vector3 } from 'three'
import type { Shades } from '../render/shadows'

/*
 * The map of moving shadows is drawn anew every frame. Most of a monument or a street scene never moves, so whatever has
 * stood still for a while throws its shadow into the maps for still things instead, until it moves again. What does move
 * throws one only while it is large enough on the screen to be noticed.
 */

interface Piece {
  o: Mesh
  up: Array<Object3D>
  at: Float32Array
  seen: number
  still: number
  twin: Mesh | null
  drop: number
  ball: Sphere
  restless: number
}

/** Seconds without a move until it counts as standing still. */
const REST = 3
/** The maps for still things need a moment until they have it. */
const BOTH = 5

export class Settle {
  private pieces: Array<Piece> = []
  private wait = 0
  private last = 0
  private readonly shades: Shades
  constructor(shades: Shades) {
    this.shades = shades
  }
  add(group: Object3D) {
    group.traverse((q) => {
      if (!isMesh(q) || !q.castShadow || q.customDepthMaterial) {
        return
      }
      const o = q
      const up: Array<Object3D> = []
      for (let p: Object3D | null = o; p; p = p === group ? null : p.parent) {
        up.push(p)
      }
      this.pieces.push({
        o,
        up,
        at: new Float32Array(16),
        seen: -1,
        still: 0,
        twin: null,
        drop: 0,
        ball: new Sphere(),
        restless: 0,
      })
    })
  }
  private wake(p: Piece) {
    if (!p.twin) {
      return
    }
    this.shades.drop(p.twin)
    this.shades.stir()
    p.twin = null
    p.o.castShadow = true
    p.restless++
  }
  /** By the clock on the wall: while the city is held one can still walk round in it. */
  update(eye: Vector3) {
    const now = performance.now()
    const dt = Math.min(0.1, (now - this.last) / 1000)
    this.last = now
    // A few times a second is enough to see who has come to rest, and one look at each is cheap.
    this.wait -= dt
    const look = this.wait < 0
    if (look) {
      this.wait = 0.5
    }
    let fresh = false
    for (const p of this.pieces) {
      const { o, at } = p
      const m = o.matrixWorld.elements
      const kind = o instanceof InstancedMesh ? o.instanceMatrix.version * 4096 + o.count : 0
      const here = p.up.every((q) => q.visible)
      let same = here && kind === p.seen
      for (let i = 0; i < 16; i++) {
        if (Math.abs(m[i]! - at[i]!) > 2e-4) {
          same = false
          break
        }
      }
      if (!same) {
        for (let i = 0; i < 16; i++) {
          at[i] = m[i]!
        }
        p.seen = here ? kind : -1
        p.still = 0
        this.wake(p)
      } else {
        p.still += dt
      }
      if (p.twin) {
        if (p.drop > 0 && (p.drop -= dt) <= 0) {
          o.castShadow = false
        }
        continue
      }
      if (!look) {
        continue
      }
      const g = o.geometry
      if (!g.boundingSphere) {
        g.computeBoundingSphere()
      }
      if (o instanceof InstancedMesh) {
        o.computeBoundingSphere()
        p.ball.copy(must(o.boundingSphere, 'boundingSphere'))
      } else {
        p.ball.copy(must(g.boundingSphere, 'boundingSphere'))
      }
      p.ball.applyMatrix4(o.matrixWorld)
      // Something that keeps getting up again is left where it is.
      if (p.still > REST * (1 + p.restless * 4) && p.ball.radius > 0.02) {
        p.twin = this.shades.twin(o, p.ball)
        p.drop = BOTH
        fresh = true
        o.castShadow = true
      } else {
        o.castShadow = p.ball.center.distanceTo(eye) < 12 + p.ball.radius * 130
      }
    }
    if (fresh) {
      this.shades.stir()
    }
  }
  dispose() {
    for (const p of this.pieces) {
      if (p.twin) {
        this.shades.drop(p.twin)
      }
    }
    this.pieces = []
  }
}
