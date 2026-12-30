import { type FC, useSyncExternalStore } from 'react'
import { Group, type PerspectiveCamera, type Scene, Vector3, type WebGLRenderer } from 'three'
import type { Keys } from '../../../core/input'
import { Talk } from '../ui/talk'
import type { World } from '../world/world'

/*
 * What you can do in the city besides look at it. A game gets the city as it is, takes the camera, and brings its own display. While one runs, the menus of the city
 * are gone and the mouse on the picture is the game's. The city goes on by itself: `world.update` runs after `frame`, with the game's camera and `target`.
 */

export type PlayId = 'build' | 'fly' | 'drive'

/** What a game gets to work with. */
export interface Stage {
  world: World
  camera: PerspectiveCamera
  gl: WebGLRenderer
  scene: Scene
  /** The canvas: for the pointer. */
  el: HTMLCanvasElement
  keys: Keys
  /** Back to looking at the city. */
  leave: () => void
}

export abstract class Game {
  /** Is in the scene while the game runs. */
  readonly group = new Group()
  /** What the camera looks at: shadows, detail, rain and the lens go by how far off that is. Set it every frame. */
  readonly target = new Vector3()
  /** What the camera goes along with: it stays sharp however fast it is. And how big it is. */
  pin: Vector3 | null = null
  reach = 1.5
  /** Whether what is further off or nearer may be out of focus. */
  blur = true
  /** The lens never cuts off further out than this. */
  clip = 2
  readonly stage: Stage
  constructor(stage: Stage) {
    this.stage = stage
  }
  /** True while it draws the whole picture itself, with `paint`: indoors, say. The city waits outside. */
  inside = false
  paint(_dt: number) {}
  /** Before each picture. Moves everything, the camera too. `dt` is at most a twentieth of a second. */
  abstract frame(dt: number): void
  /** The display over the picture. It is redrawn after `tell()`, not every frame. Things with `className="play-…"` can take the pointer. */
  abstract readonly Hud: FC
  /** Escape. True when that closed something; false opens the pause panel. */
  back(): boolean {
    return false
  }
  /** Escape has opened the pause panel: the game stands still, and keys are not for it. */
  paused = false
  /** What the notice and the hint of this game say. */
  readonly talk = new Talk()
  /** The keys, for the pause panel. */
  get help(): Array<[string, string]> {
    return []
  }
  /** What the pause panel offers besides keys: a restart, if that makes sense here, and one more thing of the game's own. */
  get pause(): { note?: string; restart?: () => void; other?: { label: string; run: () => void } } {
    return {}
  }
  /** Everything it made is thrown away. */
  end() {}

  private told = 0
  private readonly ears = new Set<() => void>()
  /** Something on the display changed. */
  tell = () => {
    this.told++
    for (const f of this.ears) {
      f()
    }
  }
  /** In the display: draws it again after `tell()`. */
  use = () =>
    // oxlint-disable-next-line react-hooks/rules-of-hooks -- a hook the game offers its display: only components call `game.use()`
    useSyncExternalStore(
      (f) => {
        this.ears.add(f)
        return () => this.ears.delete(f)
      },
      () => this.told,
    )
}

export interface Play {
  /** Wants the part as it is, with land, water and weather but nobody living there. */
  bare?: boolean
  start: (stage: Stage) => Game | Promise<Game>
}

/** Loaded when chosen. How they are called and look on the switch is in ../hud.tsx. */
export const PLAYS: Array<{ id: PlayId; load?: () => Promise<{ play: Play }> }> = [
  { id: 'build', load: () => import('./build') },
  { id: 'fly', load: () => import('./fly/fly') },
  { id: 'drive', load: () => import('./drive') },
]
