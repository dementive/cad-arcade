import { must } from '../../core/must'
import { PauseButton } from '../../core/Pause'
import { useEffect, useState } from 'react'
import { Icon, type IconName } from '../../core/icons'
import type { Notice } from '../../core/notice'
import { TOUCH } from '../../core/Touch'
import { HUE } from './arms'
import { alienPicture, armPicture } from './pictures'
import { left, type Progress } from './save'
import type { Aim, Arm, Perk, Sim, Stand } from './sim'
import { type AlienId, ARMS, type ArmId, KINDS, STATS, type Tier, WAVES, waveOf } from './tables'
import { ALIEN, CARDS, FINAL, JOB, PLAIN, SHORT, SPECS } from './words'
import type { World } from './world'

/* The panels over the picture of a game: the wave, the money, the weapons to buy and the keys. */

export const money = (n: number) => `$${Math.floor(n).toLocaleString('en-US')}`

/** The level a weapon had before this one. */
const before = (tier: Tier) => (tier > 3 ? 3 : tier - 1)
/** What this level bolts on that the one before had not. */
const added = (id: ArmId, tier: Tier) =>
  SPECS[id][tier].kit.filter(([t]) => tier === 0 || !SPECS[id][before(tier)]!.kit.some(([q]) => q === t))

const Next = ({ n }: { n: number }) => (
  <div className="next">
    {waveOf(n).map((g, i) => (
      <span key={i} title={`${ALIEN[g.kind].name}. ${ALIEN[g.kind].note}`} data-boss={!!KINDS[g.kind].boss}>
        <img src={alienPicture(g.kind)} alt="" />
        <b>{KINDS[g.kind].boss && g.count === 1 ? 'BOSS' : `×${g.count}`}</b>
        <small>{ALIEN[g.kind].name}</small>
      </span>
    ))}
  </div>
)

interface HudProps {
  /** Holds the world; see Table in index.tsx. */
  table: { world: World | null }
  /** One line that says how to do the next thing, or none. */
  hint: string | null
  /** The card or the button that glows while the hint is about it. */
  glow: 'shop' | 'go' | ''
  notice: Notice | null
  /** How many are out of sight and nearly at the base. */
  danger: number
  music: boolean
  onCard: (id: ArmId) => void
  onCall: () => void
  onFlip: () => void
  onSpeed: () => void
  onPause: () => void
  /** With a weapon in hand and a spot chosen on a touch screen: put it down. */
  onPlace: () => void
  onCancel: () => void
  onAim: (arm: Arm) => void
  onRaise: (arm: Arm) => void
  onUpgrade: (arm: Arm, to?: Tier) => void
  onSell: (arm: Arm) => void
  onClose: () => void
  onTuesday: () => void
  onMusic: () => void
  onRestart: () => void
  onStrip: (at: number) => void
  strip: React.RefObject<HTMLCanvasElement | null>
  /** The panel of the picked weapon; the stage puts it beside the weapon. */
  sheet: React.RefObject<HTMLElement | null>
}

const AIM_NAME: Record<Aim, string> = {
  first: 'First in line',
  strong: 'Toughest',
  crowd: 'Biggest crowd',
  last: 'Last in line',
}

/** A picked weapon: what the next step costs and adds, and selling it. */
const Sheet = ({
  sim,
  arm,
  shell,
  onUpgrade,
  onSell,
  onClose,
  onAim,
  onRaise,
}: { sim: Sim; arm: Arm; shell: HudProps['sheet'] } & Pick<
  HudProps,
  'onUpgrade' | 'onSell' | 'onClose' | 'onAim' | 'onRaise'
>) => {
  'use no memo' // reads the live game while drawing
  const { id, tier } = arm
  const next = sim.nextOf(arm)
  return (
    <aside className="arm" ref={shell} style={{ '--c': HUE[id] }}>
      <header>
        <img src={armPicture(id, tier)} alt="" />
        <div>
          <h2>{tier > 3 ? FINAL[id][tier - 4] : SHORT[id]}</h2>
          <small>{tier > 3 ? 'Final form' : `Level ${tier + 1} of 4`}</small>
        </div>
        <button type="button" className="x" onClick={onClose} aria-label="Close">
          <Icon n="x" tone="white" size={20} />
        </button>
      </header>
      {next.length > 0 ? (
        <div className="ups">
          {next.map((to, i) => {
            const cost = STATS[id][to]!.cost
            return (
              <button type="button" key={to} disabled={sim.cash < cost} onClick={() => onUpgrade(arm, to)}>
                <i>{to > 3 ? FINAL[id][to - 4] : 'Upgrade'}</i>
                <u>
                  <kbd>{i !== 0 ? 'Shift E' : 'E'}</kbd>
                  <b>{money(cost)}</b>
                </u>
                {to > 3 && <small className="does">{PLAIN[id][to]}</small>}
                {added(id, to)
                  .slice(0, to > 3 ? 2 : 3)
                  .map(([t, gain]) => (
                    <small key={t}>
                      + {t} <em>{gain}</em>
                    </small>
                  ))}
              </button>
            )
          })}
        </div>
      ) : (
        <p className="maxed">Fully upgraded</p>
      )}
      {TOUCH && (
        <div className="more-arm">
          <button type="button" onClick={() => onAim(arm)}>
            <Icon n="crosshair" tone="sky" size={20} />
            Aims at <b>{AIM_NAME[arm.aim]}</b>
          </button>
          {sim.blocks > 0 && !arm.raised && (
            <button type="button" onClick={() => onRaise(arm)}>
              <Icon n="stack" tone="sky" size={20} />
              Raise
            </button>
          )}
        </div>
      )}
      <button type="button" className="sell" onClick={() => onSell(arm)}>
        Sell <b>{money(sim.refund(arm))}</b> <kbd>⌫</kbd>
      </button>
    </aside>
  )
}

export const Hud = (p: HudProps) => {
  'use no memo' // reads the live game while drawing
  const world = must(p.table.world, 'world')
  const { sim } = world
  const [hover, setHover] = useState<ArmId | null>(null)
  const [sure, setSure] = useState(false)
  const shown = hover ?? world.hand
  const arm = world.picked
  const boss = sim.aliens.find((a) => a.k.boss)
  const bosses = sim.aliens.filter((a) => a.k.boss)
  const spot = world.hand && world.ghost && !world.ghost.why ? world.ghost : null
  const back = world.seen.includes(0)
  // On a touch screen a weapon in hand waits for a chosen spot to be confirmed: the finger covers what it points at.
  const placing = TOUCH && !!world.hand && world.pointer.on
  return (
    <div className="hud">
      <div className="top">
        <div className="counts" data-live>
          <span className="lives" key={`l${sim.lives}`} data-low={sim.lives <= 6}>
            <Icon n="heart" tone="#ff4a66" size={26} always={sim.lives <= 6} />
            {sim.lives}
          </span>
          <span className="cash">
            <Icon n="coins" tone="gold" size={26} />
            {money(sim.cash)}
          </span>
          <span className="wave">
            WAVE <b>{sim.wave}</b>
            {sim.endless ? '' : `/${WAVES}`}
          </span>
        </div>
        <canvas
          className="strip"
          ref={p.strip}
          data-on={sim.aliens.length > 0}
          width={1040}
          height={48}
          onClick={(e) => p.onStrip(e.nativeEvent.offsetX / e.currentTarget.clientWidth)}
          title="The road. Dark stretches are out of sight. Click to go there."
        />
        {boss && (
          <div className="boss">
            <b>
              {ALIEN[boss.kind].name}
              {bosses.length > 1 ? ` ×${bosses.length}` : ''}
            </b>
            <i>
              <u
                style={{
                  width: `${(100 * bosses.reduce((s, a) => s + a.hp, 0)) / bosses.reduce((s, a) => s + a.max, 0)}%`,
                }}
              />
            </i>
          </div>
        )}
        {p.notice && (
          <div className="note" key={p.notice.id} data-tone={p.notice.tone}>
            {p.notice.text}
          </div>
        )}
      </div>

      <PauseButton on paused={world.paused} toggle={p.onPause} />

      {arm && (
        <Sheet
          key={arm.key}
          sim={sim}
          arm={arm}
          shell={p.sheet}
          onUpgrade={p.onUpgrade}
          onSell={p.onSell}
          onClose={p.onClose}
          onAim={p.onAim}
          onRaise={p.onRaise}
        />
      )}

      {p.hint && !placing && (
        <div className="hint" key={p.hint}>
          {p.hint}
        </div>
      )}

      {placing && world.hand && (
        <div className="place" style={{ '--c': HUE[world.hand] }}>
          <button type="button" className="no" onClick={p.onCancel}>
            <Icon n="x" tone="white" size={22} />
            Cancel
          </button>
          <p>
            <b>{SHORT[world.hand]}</b>
            <small data-bad={!!world.ghost?.why || !world.ghost}>
              {!world.ghost
                ? 'Tap the metal near the road'
                : (world.ghost.why ?? `Covers ${Math.round(cover(sim, world.hand, world.ghost))}% of the road`)}
            </small>
          </p>
          <button type="button" className="yes" disabled={!spot} onClick={p.onPlace}>
            <Icon n="check-fat" tone="white" size={24} />
            Place
          </button>
        </div>
      )}
      <div className="shop" data-pulse={p.glow === 'shop'} data-hidden={placing}>
        {ARMS.map((id, i) => {
          const price = sim.priceOf(id)
          const gift = sim.gifts.includes(id)
          return (
            <button
              type="button"
              key={id}
              data-on={world.hand === id}
              data-poor={sim.cash < price}
              style={{ '--c': HUE[id] }}
              onMouseEnter={() => setHover(id)}
              onMouseLeave={() => setHover(null)}
              onClick={() => p.onCard(id)}
            >
              <kbd>{i + 1}</kbd>
              <img src={armPicture(id, 0)} alt={SHORT[id]} />
              <span className="job">{JOB[id]}</span>
              <strong>
                {price === 0 && gift && <Icon n="gift" size={20} />}
                {price !== 0 ? money(price) : gift ? 'GIFT' : 'FREE'}
              </strong>
            </button>
          )
        })}
      </div>
      {shown && !arm && (
        <div className="tip" style={{ '--c': HUE[shown] }}>
          <b>{SHORT[shown]}</b>
          <p>{PLAIN[shown][0]}</p>
          {spot && <small>Covers {Math.round(cover(sim, shown, spot))}% of the road</small>}
        </div>
      )}

      <div className="go">
        <div className="tools">
          {sim.yesterdays > 0 && sim.aliens.length > 0 && (
            <button
              type="button"
              className="gold"
              onClick={p.onTuesday}
              title="Time reversal: the road goes back ten seconds (T)"
            >
              <Icon n="clock-counter-clockwise" tone="#ff7a3d" move="turn" size={24} className="on-paper" />
              <kbd>T</kbd>
            </button>
          )}
          {back && (
            <button
              type="button"
              className="flip"
              data-alert={p.danger > 0}
              onClick={p.onFlip}
              title={
                p.danger > 0
                  ? `${p.danger} out of sight, nearly at your base: look from the other side (F)`
                  : 'See the other side (F)'
              }
            >
              <Icon n="arrows-clockwise" tone={p.danger > 0 ? '#ffffff' : 'sky'} size={22} always={p.danger > 0} />
              <kbd>F</kbd>
              {p.danger > 0 && <em>{p.danger}</em>}
            </button>
          )}
        </div>
        {sim.canCall && !sim.busy && (
          <div className="wavebox" data-pulse={p.glow === 'go'}>
            <Next n={sim.wave + 1} />
            <button type="button" className="call" onClick={p.onCall}>
              <Icon n="flying-saucer" tone="green" move="rock" size={30} always={sim.wave === 0} />
              {sim.wave === 0 ? 'Start wave 1' : `Wave ${sim.wave + 1}`}
              <kbd>Space</kbd>
            </button>
          </div>
        )}
        {sim.busy && (
          <div className="row">
            <button type="button" className="speed" onClick={p.onSpeed} title="Speed (Q)">
              {world.speed}×<kbd>Q</kbd>
            </button>
            {sim.canCall && (
              <button type="button" className="call early" onClick={p.onCall}>
                Call early{sim.early !== 0 ? ` +${money(sim.early)}` : ''}
                <kbd>Space</kbd>
              </button>
            )}
          </div>
        )}
      </div>
      {world.paused && (
        <div className="paused" role="presentation" onClick={p.onPause}>
          <div className="panel" role="presentation" onClick={(e) => e.stopPropagation()}>
            <h2>Paused</h2>
            <Keys all />
            <div className="row">
              <button type="button" className="start" onClick={p.onPause}>
                Resume <kbd>Esc</kbd>
              </button>
              <button
                type="button"
                className="more"
                onBlur={() => setSure(false)}
                onClick={() => (sure ? p.onRestart() : setSure(true))}
              >
                {sure ? 'Really? This game is lost' : 'Restart'}
              </button>
              <button type="button" className="more" onClick={p.onMusic}>
                <Icon n="music-notes" tone="violet" size={20} />
                Music {p.music ? 'on' : 'off'} <kbd>M</kbd>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
const cover = (sim: Sim, id: ArmId, at: Stand) => {
  const { dist, air } = at
  const r = sim.rangeOf(id, 0, at)
  let n = 0
  for (let i = 0; i < sim.ground.count; i++) {
    if ((id === 'needle' ? air : dist)[i]! <= r) {
      n++
    }
  }
  return (100 * n) / sim.ground.count
}

const DOT: Record<AlienId, string> = {
  grey: '#a9f5cc',
  marine: '#5fb4ff',
  blob: '#ff5bb8',
  bit: '#ff9ad6',
  saucer: '#ffd34d',
  cloak: '#b07bff',
  tripod: '#ff6a3a',
  mother: '#ff6a3a',
}
/** The road as one thin line with everybody on it. Dark where you cannot see it from here. */
export const drawStrip = (c: HTMLCanvasElement, world: World) => {
  const g = must(c.getContext('2d'))
  const { width: W, height: H } = c
  const { sim, seen, route } = world
  g.clearRect(0, 0, W, H)
  if (sim.aliens.length === 0) {
    return
  }
  const [x0, x1, y] = [16, W - 16, H * 0.5]
  const at = (s: number) => x0 + ((x1 - x0) * s) / route.length
  g.lineCap = 'round'
  g.lineWidth = 18
  g.strokeStyle = '#0a0f24e0'
  g.beginPath()
  g.moveTo(x0, y)
  g.lineTo(x1, y)
  g.stroke()
  const grad = g.createLinearGradient(x0, 0, x1, 0)
  grad.addColorStop(0, '#25ccff')
  grad.addColorStop(0.5, '#25ccff')
  grad.addColorStop(1, '#ff4d22')
  g.lineCap = 'butt'
  for (const lit of [0, 1]) {
    g.strokeStyle = lit !== 0 ? grad : '#38406a'
    g.lineWidth = lit !== 0 ? 6 : 4
    g.setLineDash(lit !== 0 ? [] : [6, 5])
    let from = -1
    for (let i = 0; i <= route.count; i++) {
      const on = i < route.count && seen[i] === lit
      if (on && from < 0) {
        from = i
      }
      if (!on && from >= 0) {
        g.beginPath()
        g.moveTo(at(from * 0.25), y)
        g.lineTo(at(i * 0.25), y)
        g.stroke()
        from = -1
      }
    }
  }
  g.setLineDash([])
  for (const a of sim.aliens) {
    const hidden = (seen[Math.min(route.count - 1, Math.round(a.s * 4))] ?? 0) === 0
    const r = a.k.boss ? 9 : a.kind === 'bit' ? 3.5 : 5.5
    g.beginPath()
    g.arc(at(a.s), y, r, 0, 7)
    g.fillStyle = DOT[a.kind]
    g.globalAlpha = a.kind === 'cloak' && a.shown <= 0 ? 0.35 : 1
    g.fill()
    if (hidden) {
      g.lineWidth = 2
      g.strokeStyle = '#ff5a3c'
      g.stroke()
    }
    g.globalAlpha = 1
  }
}

export const Stars = ({ n, of = 5 }: { n: number; of?: number }) => (
  <span className="stars">
    {Array.from({ length: of }, (_, i) => (
      <Icon
        key={i}
        n="star"
        tone={i < n ? 'gold' : '#ffffff18'}
        className={i < n ? 'on' : 'off'}
        style={{ '--i': i }}
      />
    ))}
  </span>
)

const CARD: Record<Perk, IconName> = {
  layaway: 'hand-coins',
  interest: 'vault',
  warranty: 'seal-check',
  timeshare: 'handshake',
  blocks: 'stack',
  tray: 'parachute',
  tuesday: 'clock-counter-clockwise',
  both: 'arrows-split',
}

/** The back of the van: things that last. */
export const Shelf = ({ progress, onBuy }: { progress: Progress; onBuy: (id: Perk) => void }) => {
  const have = left(progress)
  return (
    <div className="shelf">
      <h3>
        The back of the van{' '}
        <span>
          <Icon n="star" tone="gold" size={22} />
          {have} to spend
        </span>
      </h3>
      <div>
        {CARDS.map((c) => {
          const got = progress.bought.includes(c.id)
          return (
            <button
              type="button"
              key={c.id}
              data-got={got}
              disabled={!got && have < c.stars}
              onClick={() => !got && onBuy(c.id)}
              title={c.says}
            >
              <Icon n={CARD[c.id]} tone={got ? 'green' : 'gold'} size={40} />
              <em>
                {got ? (
                  <>
                    <Icon n="check-circle" size={20} />
                    Yours
                  </>
                ) : (
                  <>
                    <Icon n="star" tone="gold" size={20} />
                    {c.stars}
                  </>
                )}
              </em>
              <strong>{c.name}</strong>
              <small>{c.plain}</small>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** The keys: four for the first minute, or every one of them. On a phone, the fingers. */
export const Keys = ({ all = false }: { all?: boolean }) => {
  const K = TOUCH ? 'b' : 'kbd'
  return (
    <div className="keys" data-all={all}>
      {(TOUCH
        ? all
          ? [
              ['Tap', 'A weapon below, then a spot, then Place'],
              ['Tap one you own', 'Upgrade it, aim it, sell it'],
              ['Drag', 'Turn the view'],
              ['Pinch', 'Zoom'],
            ]
          : [
              ['Tap', 'put a weapon down'],
              ['Drag', 'turn the view'],
              ['Pinch', 'zoom'],
            ]
        : all
          ? [
              ['1 – 6', 'Pick a weapon'],
              ['Click', 'Put it down, or pick one you own'],
              ['Shift click', 'Put down several'],
              ['Esc', 'Put it back, or pause'],
              ['E', 'Upgrade; Shift E for the other form'],
              ['C', 'Who it aims at first'],
              ['G', 'Platform under it, if you have one'],
              ['⌫', 'Sell'],
              ['Space', 'Start the next wave, or call it early'],
              ['Q', 'Speed'],
              ['F', 'Other side'],
              ['T', 'Time reversal, if you have it'],
              ['W A S D', 'Turn the view'],
              ['H', 'Reset the view'],
              ['R', 'Start over'],
            ]
          : [
              ['Click', 'put a weapon down'],
              ['1 – 6', 'pick a weapon'],
              ['Space', 'next wave'],
              ['F', 'other side'],
            ]
      ).map(([k, t]) => (
        <span key={k}>
          <K>{k}</K>
          {t}
        </span>
      ))}
    </div>
  )
}
export const useTick = (ms: number) => {
  const [n, set] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => set((x) => x + 1), ms)
    return () => window.clearInterval(t)
  }, [ms])
  return n
}
