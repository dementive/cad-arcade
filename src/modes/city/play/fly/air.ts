import { spare } from '../../../../core/spare'
import {
  type Quaternion,
  Color,
  Group,
  type Material,
  Mesh,
  type BufferGeometry,
  InstancedMesh,
  DynamicDrawUsage,
  Matrix4,
  Vector3,
} from 'three'
import type { FC } from 'react'
import { moverMaterial } from '../../render/kit'
import type { World } from '../../world/world'
import type { Game, Stage } from '../play'
import type { Solid } from '../solid'
import { Board } from './board'
import { Chart } from './chart'
import { Chase } from './chase'
import type { Crowd } from './crowd'
import { Fx } from './fx'
import { Pilot } from './pilot'
import { Tones } from './tones'

/** One of the two games. */
export interface Sub {
  frame: (dt: number) => void
  Hud: FC
  end: () => void
}

const m_ = new Matrix4()
const o_ = new Vector3(1, 1, 1)
/** Many of the same thing. */
export class Herd {
  readonly mesh: InstancedMesh
  n = 0
  readonly most: number
  constructor(geo: BufferGeometry, material: Material, most: number, tint = false) {
    this.most = most
    this.mesh = new InstancedMesh(geo, material, most)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.count = 0
    if (tint) {
      for (let i = 0; i < most; i++) {
        this.mesh.setColorAt(i, WHITE)
      }
    }
  }
  begin() {
    this.n = 0
  }
  put(p: Vector3, q: Quaternion, size: number | Vector3 = 1, color?: Color) {
    if (this.n >= this.most) {
      return
    }
    this.mesh.setMatrixAt(this.n, m_.compose(p, q, typeof size === 'number' ? o_.setScalar(size) : size))
    if (color) {
      this.mesh.setColorAt(this.n, color)
    }
    this.n++
  }
  end() {
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    this.mesh.instanceMatrix.needsUpdate = true
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true
    }
  }
  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.dispose()
  }
}
const WHITE = new Color(1, 1, 1)

/** What both games share: the city, the hands, the camera, sound and smoke. */
export class Air {
  readonly group = new Group()
  /** What the game in charge put up. Emptied when it is over. */
  readonly stuff = new Group()
  readonly world: World
  readonly material: Material
  readonly fx: Fx
  readonly tones = new Tones()
  readonly pilot: Pilot
  readonly chase: Chase
  readonly board: Board
  readonly chart: Chart
  crowd!: Crowd
  private work: Iterator<unknown> | null
  /** The gaps are known. */
  charted: Promise<void>
  private told!: () => void
  private readonly light = new Color()
  /** Time runs slower while something is squeezed through: 1 is as always. */
  slow = 1
  private slowFor = 0
  /** Seconds this game has been going. */
  time = 0
  readonly game: Game
  readonly stage: Stage
  readonly solid: Solid
  constructor(game: Game, stage: Stage, solid: Solid) {
    this.game = game
    this.stage = stage
    this.solid = solid
    this.world = stage.world
    this.board = new Board(game.talk)
    this.material = moverMaterial(stage.world.u)
    this.fx = new Fx(stage.world.u, stage.world.motes)
    this.pilot = new Pilot(stage.el, stage.keys)
    this.chase = new Chase(stage.camera, solid)
    this.group.add(this.stuff, this.fx.group)
    this.chart = new Chart(stage.world, solid)
    this.work = this.chart.measure()[Symbol.iterator]()
    this.charted = new Promise((done) => {
      this.told = done
    })
  }
  /** A bit of the map every frame, until it is drawn. */
  private draw(ms: number) {
    if (!this.work) {
      return
    }
    for (const t = performance.now(); performance.now() - t < ms;) {
      if (this.work.next().done) {
        this.work = null
        this.told()
        return
      }
    }
  }
  /** All of it, now. For whoever cannot wait. */
  drawAll() {
    if (this.work) {
      while (!this.work.next().done) {
        // One step after the other, to the end.
      }
      this.work = null
      this.told()
    }
  }
  /** The city hears of it. */
  news(text: string) {
    this.world.onNews(text)
  }
  mesh(geo: BufferGeometry) {
    const m = new Mesh(geo, this.material)
    m.castShadow = m.receiveShadow = true
    return m
  }
  private raised = 0
  /** Moves the picture up by that share of its height: what matters stays in sight above a card. */
  raise(by: number, dt = 1) {
    const c = this.stage.camera
    this.raised += (by - this.raised) * Math.min(1, dt * 7)
    if (Math.abs(this.raised - by) < 0.002) {
      this.raised = by
    }
    if (this.raised === 0) {
      return
    }
    // By looking down a little. (Shifting the lens would do it too, but the clouds of the city count on a straight one.)
    c.rotateX(-Math.atan(2 * this.raised * Math.tan((c.fov * Math.PI) / 360)))
    c.updateMatrixWorld()
  }
  /** A moment that lasts. */
  linger(seconds: number, how = 0.4) {
    this.slowFor = seconds
    this.slow = how
  }
  /** Real time in, the time of the game out. */
  pass(dt: number) {
    this.time += dt
    if (this.slowFor > 0) {
      this.slowFor -= dt
    } else {
      this.slow = Math.min(1, this.slow + dt * 3.2)
    }
    return dt * this.slow
  }
  /** Nothing moves fast just now: more time for the map. */
  eager = false
  after(most = this.eager ? 10 : 5) {
    this.draw(spare(most, most / 5))
    this.board.update()
    const { u } = this.world
    this.light.copy(u.uSunCol.value).multiplyScalar(0.36).add(u.uAmbUp.value)
    this.fx.update(this.light)
  }
  reset() {
    this.stuff.clear()
    this.fx.clear()
    this.fx.ribbons.list.length = 0
    this.tones.hush()
    this.board.clear()
    this.solid.more.clear()
    this.pilot.bot = null
    this.slow = 1
    this.chase.hold = this.chase.glance = null
    this.chase.swing = 0
    this.raise(0)
    this.pilot.hide(false)
    this.eager = false
  }
  end() {
    this.reset()
    this.pilot.end()
    this.tones.end()
    this.fx.end()
    this.material.dispose()
  }
}
