// The screens laid over the stock scene: the title, pause and end-of-run panels, the key list and the pause on a slow start.
import { PauseButton } from '../../core/Pause'
import { useEffect, useState } from 'react'
import { Icon } from '../../core/icons'
import { useHint, useNotice } from '../../core/notice'
import { Steady } from '../../core/Steady'
import { Thumbs, TOUCH } from '../../core/Touch'
import { FINDS } from './finds'
import type { HudState } from './hud'
import { Gauges, Look, money, Overlay, Shop, Tip, Toast, useHud, Where } from './hud'
import { LAYERS } from './rules'
import type { Sim } from './sim'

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
  onRestart,
}: {
  hud: HudState
  game: Game
  name: string
  playing: boolean
  act: Act
  onEnd: () => void
  onLeave: () => void
  onRestart: () => void
}) => {
  'use no memo' // reads the live game while drawing
  useHud(hud)
  const { notice, say, clear } = useNotice()
  const { hint, ask, learned } = useHint('stock')
  useEffect(() => {
    Object.assign(hud, { say, clear, ask, learned })
  }, [hud, say, clear, ask, learned])
  const [sure, setSure] = useState(false)
  const { sim, mm } = game
  if (!playing) {
    return null
  }
  const { stats } = sim
  const calm = !hud.paused && !hud.end
  return (
    <div className="hud">
      {!hud.quiet && !hud.end && !hud.away && <Gauges hud={hud} sim={sim} mm={mm} />}
      {!hud.quiet && !hud.end && !hud.away && !hud.shop && <Where sim={sim} />}
      {hud.look && !hud.quiet && !hud.end && <Look sim={sim} name={name} />}
      <PauseButton
        on={!hud.quiet && !hud.end && !hud.away && !hud.shop}
        paused={hud.paused}
        toggle={() => void (hud.toggled = true)}
      />
      <Overlay hud={hud} />
      {TOUCH && calm && !hud.quiet && !hud.away && !hud.shop && (
        <Thumbs
          way={{ left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS' }}
          buttons={[
            ...(sim.docked && stats.trips !== 0
              ? [{ code: 'KeyE', icon: 'storefront' as const, label: 'Shop', big: true }]
              : []),
            // Held for a moment, it calls the winch: for when the fuel is gone.
            ...(!sim.docked && !sim.dead && (sim.warned || sim.fuel < sim.tank * 0.12)
              ? [{ code: 'KeyR', icon: 'anchor' as const, label: 'Winch', tone: 'rose' as const }]
              : []),
          ]}
        />
      )}
      {calm && !hud.quiet && <Toast notice={notice} />}
      {calm && !hud.quiet && !hud.away && !hud.shop && hud.giving === 0 && <Tip id={hint} />}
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
          <div className="found">
            {sim.world.copies.map((_, i) => {
              const done = sim.clean.includes(i)
              return (
                <div key={i} className={done ? 'got' : ''}>
                  <u style={{ background: done ? LAYERS[i]!.color : undefined }}>
                    {done ? (
                      <Icon n="check" size={22} className="on-paper" />
                    ) : (
                      `${Math.floor(sim.world.share(i) * 100)}%`
                    )}
                  </u>
                  <small>{LAYERS[i]!.say[0]! + LAYERS[i]!.say.slice(1).toLowerCase()}</small>
                </div>
              )
            })}
          </div>
          <p>
            {sim.clean.length} of {sim.world.copies.length} parts clean, {sim.finds.length} of {FINDS.length} odd things
          </p>
          <div className="row">
            <button
              type="button"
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
            <button type="button" onClick={() => act.current.music()}>
              Music on or off
            </button>
            <button type="button" className={sure ? 'sure' : ''} onClick={() => (sure ? onRestart() : setSure(true))}>
              {sure ? 'Really? Everything goes back in the hole' : 'Start again'}
            </button>
            <button type="button" onClick={onLeave}>
              Back to the title
            </button>
          </div>
          <Keys full />
          <p className="saved">Everything is saved. Closing the page is fine.</p>
        </div>
      )}
      {hud.end && (
        <div className="slab" style={{ pointerEvents: 'auto' }}>
          <h2 className="ink">Gary is home</h2>
          <p>So are the sockets. Stores has asked where to put them. Nobody has answered stores.</p>
          <table>
            <tbody>
              <tr>
                <td>Time underground</td>
                <td>{hours(stats.time)}</td>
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
            </tbody>
          </table>
          <p className="saved">8 mm sockets recovered: 0</p>
          <div className="row">
            <button type="button" className="go" onClick={onEnd}>
              Keep digging
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
/** The start screen has the four keys the first minute needs; the pause screen has all of them. */
export const Keys = ({ full = false }: { full?: boolean }) =>
  TOUCH ? (
    <div className="keys">
      <span>Stick: drive, drill down, fly up</span>
      {full && <span>Fuel can, charge and home are buttons once you own them</span>}
    </div>
  ) : (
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
      {full && (
        <>
          <span>
            <kbd>F</kbd>spare fuel
          </span>
          <span>
            <kbd>C</kbd>charge
          </span>
          <span>
            <kbd>G</kbd>send it home
          </span>
          <span>
            <kbd>R</kbd>hold: call the winch
          </span>
          <span>
            <kbd>M</kbd>music
          </span>
          <span>
            <kbd>Esc</kbd>pause
          </span>
        </>
      )}
    </div>
  )

/** Only once the digging starts: a slow title must not make the game itself less sharp. */
export const Pace = ({ hud, playing }: { hud: HudState; playing: boolean }) => {
  'use no memo' // reads the live game while drawing
  useHud(hud)
  const [on, setOn] = useState(false)
  const now = playing && (on || !hud.away)
  if (now !== on) {
    setOn(now)
  }
  return now ? <Steady game="stock" /> : null
}
