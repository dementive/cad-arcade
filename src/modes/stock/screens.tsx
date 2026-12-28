// The screens laid over the stock scene: the title, pause and end-of-run panels, the key list and the pause on a slow start.
import { useState } from 'react'
import { Steady } from '../../core/Steady'
import { FINDS } from './finds'
import { Gauges, HudState, money, Overlay, Shop, useHud, Where } from './hud'
import { Sim } from './sim'

/** What the screens can ask the scene to do. */
export type Act = React.RefObject<{ buy: (i: number) => void; go: () => void; music: () => void }>

/** `mm` is how much of the real part one tile is, at the scale of the first cut. */
export interface Game {
  sim: Sim
  lines: Float32Array
  mm: number
  id: number
}
const hours = (s: number) => (s < 3600 ? `${Math.max(1, Math.round(s / 60))} min` : `${(s / 3600).toFixed(1)} h`)

export const Screen = ({
  hud,
  game,
  name,
  playing,
  act,
  onEnd,
  onLeave,
}: {
  hud: HudState
  game: Game
  name: string
  playing: boolean
  act: Act
  onEnd: () => void
  onLeave: () => void
}) => {
  useHud(hud)
  const { sim, mm } = game
  if (!playing) return null
  const { stats } = sim
  return (
    <div className="hud">
      {!hud.quiet && !hud.end && !hud.away && <Gauges hud={hud} sim={sim} mm={mm} />}
      {!hud.quiet && !hud.end && !hud.away && !hud.shop && <Where sim={sim} name={name} />}
      <Overlay hud={hud} />
      {hud.hint && !hud.away && (
        <div className="hint">
          {hud.hint.keys.map((k) => (
            <kbd key={k}>{k}</kbd>
          ))}
          {hud.hint.text}
        </div>
      )}
      {!hud.end && (
        <Shop
          hud={hud}
          sim={sim}
          onBuy={(i) => act.current.buy(i)}
          onPick={(i) => {
            if (hud.shop && hud.shop.pick !== i) {
              hud.shop.pick = i
              hud.shop.note = ''
              hud.changed()
            }
          }}
          onGo={() => act.current.go()}
        />
      )}
      {hud.paused && (
        <div className="slab" style={{ pointerEvents: 'auto' }}>
          <h2 className="ink">Feed hold</h2>
          <p>
            {money(stats.earned)} earned in {stats.trips} trip{stats.trips === 1 ? '' : 's'}. Deepest{' '}
            {(stats.deepest * mm).toFixed(1)} mm. {sim.clean.length} of {sim.world.copies.length} parts clean.{' '}
            {sim.finds.length} of {FINDS.length} odd things found.
          </p>
          <div className="row">
            <button
              className="go"
              onClick={() => {
                hud.paused = false
                hud.changed()
              }}
            >
              Cycle start
            </button>
          </div>
          <div className="row">
            <button onClick={() => act.current.music()}>Music on or off</button>
            <button onClick={onLeave}>Back to the title</button>
          </div>
          <Keys />
          <p style={{ opacity: 0.7, fontSize: 13 }}>Everything is saved. Closing the page is fine.</p>
        </div>
      )}
      {hud.end && (
        <div className="slab" style={{ pointerEvents: 'auto' }}>
          <h2 className="ink">Gary is home</h2>
          <p>So are the sockets. Stores has asked where to put them. Nobody has answered stores.</p>
          <table>
            <tbody>
              <tr>
                <td>10 mm sockets recovered</td>
                <td>all of them</td>
              </tr>
              <tr>
                <td>Time underground</td>
                <td>{hours(stats.time)}</td>
              </tr>
              <tr>
                <td>Trips, and trips on Ron’s winch</td>
                <td>
                  {stats.trips}, {stats.towed}
                </td>
              </tr>
              <tr>
                <td>Earned</td>
                <td>{money(stats.earned)}</td>
              </tr>
              <tr>
                <td>Parts on the shelf</td>
                <td>
                  {sim.clean.length} of {sim.world.copies.length}
                </td>
              </tr>
              <tr>
                <td>Odd things found</td>
                <td>
                  {sim.finds.length} of {FINDS.length}
                </td>
              </tr>
              <tr>
                <td>8 mm sockets recovered</td>
                <td>0</td>
              </tr>
            </tbody>
          </table>
          <div className="row">
            <button className="go" onClick={onEnd}>
              Keep digging
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
export const Keys = () => (
  <div className="keys">
    <span>
      <kbd>←</kbd>
      <kbd>→</kbd>
      <kbd>↓</kbd>drive and drill
    </span>
    <span>
      <kbd>↑</kbd>fly
    </span>
    <span>
      <kbd>V</kbd>hold: see the whole part
    </span>
    <span>
      <kbd>P</kbd>pause
    </span>
    <span>
      <kbd>R</kbd>hold: call the winch
    </span>
    <span>
      <kbd>M</kbd>music
    </span>
  </div>
)

/** Only once the digging starts: a slow title must not make the game itself less sharp. */
export const Pace = ({ hud, playing }: { hud: HudState; playing: boolean }) => {
  useHud(hud)
  const [on, setOn] = useState(false)
  const now = playing && (on || !hud.away)
  if (now !== on) setOn(now)
  return now ? <Steady game="stock" /> : null
}
