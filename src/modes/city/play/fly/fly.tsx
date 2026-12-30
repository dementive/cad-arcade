import type { FC } from 'react'
import { Game, type Play, type Stage } from '../play'
import { type Solid, solidOf } from '../solid'
import { Air, type Sub } from './air'
import { Messages } from '../../ui/talk'
import { Sideways, TOUCH } from '../../../../core/Touch'
import { portraits } from './art'
import { Paperplane } from './paper'
import { Pirates } from './pirates'
import './fly.css'

/* Two games in the air: a folded drawing, and a crew that deburrs the sky. This is the desk where one chooses. */
// oxlint-disable-next-line react/prefer-function-component -- a game that owns live state; only its HUD is a component
class Fly extends Game {
  readonly air: Air
  sub: Sub | null = null
  private turn = 0
  private readonly art: ReturnType<typeof portraits>
  constructor(stage: Stage, solid: Solid) {
    super(stage)
    this.art = portraits(stage.gl, stage.world)
    this.air = new Air(this, stage, solid)
    this.group.add(this.air.group)
    const want = new URLSearchParams(location.search).get('fly')
    if (want === 'paper' || want === 'pirates') {
      this.choose(want)
    }
  }
  choose(what: 'paper' | 'pirates') {
    this.air.reset()
    this.sub = what === 'paper' ? new Paperplane(this.air) : new Pirates(this.air)
    this.tell()
  }
  desk() {
    this.sub?.end()
    this.sub = null
    this.air.reset()
    this.pin = null
    this.tell()
  }
  frame(dt: number) {
    const { air, stage } = this
    if (this.sub) {
      this.sub.frame(dt)
      air.after()
      return
    }
    // Slowly round the city while you choose.
    this.turn += dt * 0.05
    const { center, size, max } = stage.world.part
    const far = size.length() * 0.62
    const c = stage.camera
    c.up.set(0, 0, 1)
    c.position.set(
      center.x + Math.cos(this.turn - 1.2) * far,
      center.y + Math.sin(this.turn - 1.2) * far,
      max.z + far * 0.3,
    )
    this.target.copy(center).setZ(max.z)
    c.lookAt(this.target)
    if (stage.keys.hit('Digit1')) {
      this.choose('paper')
    } else if (stage.keys.hit('Digit2')) {
      this.choose('pirates')
    }
    // While somebody chooses, the air is measured.
    air.after(10)
  }
  override get help(): Array<[string, string]> {
    // A phone has the buttons, with their names on them.
    if (TOUCH) {
      return []
    }
    if (!this.sub) {
      return [
        ['1', 'Paper plane'],
        ['2', 'Air pirates'],
      ]
    }
    if (this.sub instanceof Paperplane) {
      return [
        ['Space', 'Hold, then let go to throw'],
        ['← ↑ ↓ →', 'Steer, or use the mouse'],
        ['Q E', 'Another place to throw from'],
        ['R', 'Throw again'],
      ]
    }
    return [
      ['← ↑ ↓ →', 'Steer, or use the mouse'],
      ['Space', 'Guns, or click'],
      ['Shift', 'Boost'],
      ['X', 'Brake'],
      ['Q', 'Stunt, or turn round'],
      ['E', 'Special'],
      ['H', 'Home, to the hangar'],
      ['R', 'Try the job again'],
    ]
  }
  override get pause() {
    const sub = this.sub
    return sub
      ? {
          restart: () => this.choose(sub instanceof Paperplane ? 'paper' : 'pirates'),
          other: { label: 'Other game', run: () => this.desk() },
        }
      : {}
  }
  readonly Hud: FC = () => {
    // 'use no memo': reads the live game while drawing.
    'use no memo'
    this.use()
    return (
      <>
        <Sideways />
        <Messages talk={this.talk} game="city-fly" />
        {this.sub ? <this.sub.Hud /> : this.desk_()}
      </>
    )
  }
  private desk_() {
    return (
      <div className="fly-desk">
        <button type="button" className="play-card" onClick={() => this.choose('paper')}>
          <img className="fly-art" src={this.art.paper} alt="" />
          <b>Paper plane</b>
          <kbd>1</kbd>
        </button>
        <button type="button" className="play-card" onClick={() => this.choose('pirates')}>
          <img className="fly-art" src={this.art.pirates} alt="" />
          <b>Air pirates</b>
          <kbd>2</kbd>
        </button>
      </div>
    )
  }
  override end() {
    this.sub?.end()
    this.air.end()
  }
}

export const play: Play = { start: async (stage) => new Fly(stage, await solidOf(stage.world)) }
