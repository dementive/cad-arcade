import type { FC } from 'react'
import { Game, type Play, type Stage } from '../play'
import { type Solid, solidOf } from '../solid'
import { Air, type Sub } from './air'
import { portraits } from './art'
import { Paperplane } from './paper'
import { Pirates } from './pirates'
import './fly.css'

/* Two games in the air: a folded drawing, and a crew that deburrs the sky. This is the desk where one chooses. */
class Fly extends Game {
  readonly air: Air
  sub: Sub | null = null
  private turn = 0
  private art: { paper: string; pirates: string } | null = null
  constructor(stage: Stage, solid: Solid) {
    super(stage)
    this.air = new Air(this, stage, solid)
    this.group.add(this.air.group)
    const want = new URLSearchParams(location.search).get('fly')
    if (want === 'paper' || want === 'pirates') this.choose(want)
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
      air.after(dt)
      return
    }
    if (!this.art) {
      this.art = portraits(stage.gl, stage.world)
      this.tell()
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
    if (stage.keys.hit('Digit1')) this.choose('paper')
    else if (stage.keys.hit('Digit2')) this.choose('pirates')
    // While somebody chooses, the air is measured.
    air.after(dt, 10)
  }
  readonly Hud: FC = () => {
    this.use()
    if (this.sub) return <this.sub.Hud />
    if (!this.art) return null
    return (
      <div className="fly-desk">
        <button className="play-card" onClick={() => this.choose('paper')}>
          <img className="fly-art" src={this.art.paper} alt="" />
          <b>Paper plane</b>
          <kbd>1</kbd>
        </button>
        <button className="play-card" onClick={() => this.choose('pirates')}>
          <img className="fly-art" src={this.art.pirates} alt="" />
          <b>Air pirates</b>
          <kbd>2</kbd>
        </button>
      </div>
    )
  }
  back() {
    if (!this.sub) return false
    if (this.sub.back()) return true
    this.desk()
    return true
  }
  end() {
    this.sub?.end()
    this.air.end()
  }
}

export const play: Play = { start: async (stage) => new Fly(stage, await solidOf(stage.world)) }
