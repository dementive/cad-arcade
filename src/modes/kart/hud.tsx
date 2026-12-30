// The overlay on the race: lap and clock, place and speed, the item, the three karts around you, the notice and the hint.
import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../../core/icons'
import type { Notice } from '../../core/notice'
import { keysOf } from '../../core/must'
import { pick } from '../../core/shoptalk'
import { blip } from '../../core/sound'
import { useThumbs } from '../../core/thumbs'
import { TOUCH } from '../../core/Touch'
import type { Game } from './game'
import { type GameEvent, type ItemId, ITEMS, type Kart } from './state'
import { THINGS } from './things'
import { FALLS, ROCKETS, STALLS, TRICKS } from './words'

export const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`
const nth = (n: number) => ['st', 'nd', 'rd'][n - 1] ?? 'th'
const PLACE_COLORS = ['#ffd34d', '#dfe6f5', '#ffab6b', '#8fe3ff', '#8fe3ff', '#c4a8ff', '#c4a8ff', '#ff8aa0']

/** Where the metal chips stick this time. */
const scatter = () =>
  Array.from({ length: 5 }, (_, i) => {
    const turns = 2.2 + Math.random() * 1.6
    const d = Array.from({ length: 70 }, (_, k) => {
      const a = (k / 69) * turns * Math.PI * 2
      const r = 8 + (k / 69) * 40
      return `${k !== 0 ? 'L' : 'M'}${60 + Math.cos(a) * r} ${60 + Math.sin(a) * r * 0.8}`
    }).join('')
    return {
      d,
      i,
      x: Math.random() * 84,
      y: Math.random() * 74,
      size: 110 + Math.random() * 130,
      r: Math.random() * 360,
      hue: ['url(#hot)', 'url(#blue)', 'url(#steel)'][i % 3],
    }
  })

/** Metal swarf stuck to the lens. */
const Splat = () => {
  const chips = useMemo(() => scatter(), [])
  return (
    <div className="splat">
      {chips.map((c) => (
        <svg
          key={c.i}
          viewBox="0 0 120 120"
          width={c.size}
          style={{
            left: `${c.x}%`,
            top: `${c.y}%`,
            '--r': `${c.r}deg`,
            '--x': `${(c.i % 5) * 10 - 20}vw`,
            animationDelay: `${c.i * 0.035}s`,
          }}
        >
          <defs>
            <linearGradient id="hot">
              <stop offset="0" stopColor="#ffe08a" />
              <stop offset=".5" stopColor="#ff7a2f" />
              <stop offset="1" stopColor="#8a2be2" />
            </linearGradient>
            <linearGradient id="blue">
              <stop offset="0" stopColor="#d9f2ff" />
              <stop offset=".5" stopColor="#4a8dff" />
              <stop offset="1" stopColor="#3a1f8f" />
            </linearGradient>
            <linearGradient id="steel">
              <stop offset="0" stopColor="#fff" />
              <stop offset=".5" stopColor="#9aa5bd" />
              <stop offset="1" stopColor="#e9eef8" />
            </linearGradient>
          </defs>
          <path d={c.d} fill="none" stroke="#161a30" strokeWidth="13" strokeLinecap="round" />
          <path d={c.d} fill="none" stroke={c.hue} strokeWidth="9" strokeLinecap="round" />
          <path d={c.d} fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="2" strokeLinecap="round" />
        </svg>
      ))}
    </div>
  )
}

export interface Banner {
  id: number
  text: string
  color?: string
  /** Said quietly underneath. */
  sub?: string
}

/** The big words in the middle of the screen: the countdown and the finish. */
export const bannerFor = (e: GameEvent): Omit<Banner, 'id'> | null => {
  if (e.type === 'count') {
    return e.n !== 0 ? { text: String(e.n), color: '#ffd34d' } : { text: 'GO!', color: '#7dff6b' }
  }
  if (e.type === 'finish' && e.kart.human) {
    return { text: 'FINISH!', color: '#ffd34d' }
  }
  return null
}

export interface Say {
  text: string
  tone: Notice['tone']
  rank: number
}

/** What just happened, for the notice at the top. Short, and only what the player did or had done to them. */
export const noticeFor = (e: GameEvent, game: Game): Say | null => {
  if (!('kart' in e)) {
    return null
  }
  if (e.type === 'use' && !e.kart.human && e.item === 'estop' && game.player.stun > 0) {
    return { text: `${e.kart.racer.name} hit the E-stop!`, tone: 'bad', rank: 3 }
  }
  if (e.type === 'use' && !e.kart.human && e.item === 'chips' && game.player.chips > 0) {
    return { text: 'Chip storm!', tone: 'bad', rank: 3 }
  }
  if (!e.kart.human) {
    return null
  }
  if (e.type === 'lap' && e.kart.lap === game.track.laps - 1) {
    return { text: 'Final lap', tone: 'good', rank: 3 }
  }
  if (e.type === 'rocket') {
    return { text: pick(ROCKETS), tone: 'good', rank: 2 }
  }
  if (e.type === 'stall') {
    return { text: pick(STALLS), tone: 'bad', rank: 2 }
  }
  if (e.type === 'trick') {
    return { text: pick(TRICKS), tone: 'good', rank: 2 }
  }
  if (e.type === 'fall') {
    return { text: pick(FALLS), tone: 'bad', rank: 3 }
  }
  return null
}

/** The kart ahead of you, you, and the kart behind. A missing one leaves its row empty, so you stay where you are. */
const around = (game: Game, me: Kart) => {
  const at = me.place - 1
  return [game.ranking[at - 1], me, game.ranking[at + 1]]
}

const Row = ({ k, pictures }: { k: Kart; pictures: Record<string, string> }) => {
  // 'use no memo': reads the live kart while drawing.
  'use no memo'
  return (
    <div className={k.human ? 'me' : ''} style={{ '--c': k.racer.color }}>
      <b>{k.place}</b>
      <u>{k.racer.name}</u>
      {k.finished !== 0 ? (
        <Icon n="flag-checkered" tone="gold" size={20} className={k.human ? 'on-paper' : ''} />
      ) : k.roulette > 0 ? (
        <span>…</span>
      ) : k.item ? (
        <img src={pictures[k.item]} alt="" />
      ) : null}
    </div>
  )
}

export const RaceHud = ({
  game,
  banner,
  notice,
  hint,
  ask,
}: {
  game: Game
  banner: Banner | null
  notice: Notice | null
  hint: string | null
  ask: (id: string) => void
  tick: number
}) => {
  // 'use no memo': reads the live game while drawing.
  'use no memo'
  const pictures = useThumbs('kart', THINGS)
  const p = game.player
  // The picture of the last item shown, kept while nothing is held.
  const [icon, setIcon] = useState<ItemId>('banana')
  const all = keysOf(ITEMS)
  const wanted = p.roulette > 0 ? all[Math.floor(game.time * 14) % all.length]! : (p.item ?? icon)
  if (wanted !== icon) {
    setIcon(wanted)
  }
  const chasing = game.things.some(
    (t) => t.kind === 'nut' && t.target === p.index && game.ahead(t, p) > 0 && game.ahead(t, p) < 70,
  )
  // The first time you hold each item, the hint shows how to use it.
  useEffect(() => {
    if (p.item) {
      ask(`item-${p.item}`)
    }
  }, [p.item, ask])
  // A nut comes up from behind: a sound as long as it is there.
  useEffect(() => {
    if (!chasing) {
      return
    }
    const beep = () => blip(980, 740, 0.12, 'square', 0.1)
    beep()
    const t = window.setInterval(beep, 380)
    return () => window.clearInterval(t)
  }, [chasing])
  return (
    <div className="hud">
      {p.chips > 0 && <Splat key={`s${Math.round(game.time - (4.2 - p.chips))}`} />}
      {p.stun > 0 && game.clock > 1.5 && <div className="halt" />}
      {p.gold > 0 && <div className="gold" />}
      {chasing && <div className="behind" />}
      <div className="where">
        <div className="lap ink">
          LAP <b>{Math.min(game.track.laps, p.lap + 1)}</b>/{game.track.laps}
        </div>
        <div className="clock ink">{clock(Math.max(0, p.finished !== 0 ? p.finished : game.clock))}</div>
      </div>
      {notice && (
        <div key={notice.id} className={`note ${notice.tone}`}>
          {notice.text}
        </div>
      )}
      <div className="drive">
        <div className="feed ink">
          F{Math.round(Math.abs(p.speed) * 60).toLocaleString('en-US')} mm/min
          <i>
            <u style={{ width: `${Math.min(100, (Math.abs(p.speed) / game.level.speed) * 72)}%` }} />
          </i>
        </div>
        <div key={`p${p.place}`} className="place ink bump" style={{ color: PLACE_COLORS[p.place - 1] }}>
          {p.place}
          <small>{nth(p.place)}</small>
        </div>
      </div>
      <div className="board">
        {around(game, p).map((k, i) =>
          k ? <Row key={k.index} k={k} pictures={pictures} /> : <div key={`gap${i}`} className="gap" />,
        )}
      </div>
      <div className="mini" />
      {p.roulette > 0 || p.item ? (
        <div key={p.item ? `i${p.item}` : 'roll'} className={`slot ${p.item ? 'full' : 'roll'} ${icon}`}>
          <img src={pictures[icon]} alt={p.item ? ITEMS[p.item].name : ''} decoding="sync" />
          {p.item && <kbd>E</kbd>}
          {p.item && p.uses > 1 && <i>{p.uses}</i>}
        </div>
      ) : null}
      {hint && (
        <div key={hint} className="tip">
          {TOUCH ? (
            'Tap Item'
          ) : (
            <>
              <kbd>E</kbd>use it
            </>
          )}
        </div>
      )}
      {chasing && (
        <div className="warn ink">
          <img src={pictures.nut} alt="" />
          Nut behind
        </div>
      )}
      {banner && (
        <div className="big ink" style={{ color: banner.color }}>
          <span key={banner.id}>
            {banner.text}
            {banner.sub && <small>{banner.sub}</small>}
          </span>
        </div>
      )}
    </div>
  )
}

/** Esc or P: everything the HUD leaves out. */
export const Pause = ({
  game,
  music,
  onResume,
  onRestart,
  onMusic,
}: {
  game: Game
  music: boolean
  onResume: () => void
  onRestart: () => void
  onMusic: () => void
}) => {
  // 'use no memo': reads the live game while drawing.
  'use no memo'
  const pictures = useThumbs('kart', THINGS)
  return (
    <div className="pause">
      <div className="sheet">
        <h2 className="ink">Paused</h2>
        <div className="cols">
          <div className="board">
            {game.ranking.map((k) => (
              <Row key={k.index} k={k} pictures={pictures} />
            ))}
          </div>
          {TOUCH ? (
            <dl className="keys how">
              <dt>Stick</dt>
              <dd>Steer. Pull down to brake and back up.</dd>
              <dt>Drift</dt>
              <dd>Hop. Hold in a bend to drift.</dd>
              <dt>Item</dt>
              <dd>Use what you hold.</dd>
            </dl>
          ) : (
            <dl className="keys">
              <dt>
                <kbd>W A S D</kbd>
              </dt>
              <dd>Drive</dd>
              <dt>
                <kbd>Space</kbd>
              </dt>
              <dd>Hop, hold in a bend to drift</dd>
              <dt>
                <kbd>E</kbd>
              </dt>
              <dd>Use item</dd>
              <dt>
                <kbd>C</kbd>
              </dt>
              <dd>Closer camera</dd>
              <dt>
                <kbd>R</kbd>
              </dt>
              <dd>Rescue</dd>
              <dt>
                <kbd>M</kbd>
              </dt>
              <dd>Music</dd>
              <dt>
                <kbd>Esc</kbd>
              </dt>
              <dd>Pause, resume</dd>
            </dl>
          )}
        </div>
        <div className="row">
          <button type="button" className="go" onClick={onResume}>
            <Icon n="play" tone="glass" size={26} />
            Resume
          </button>
          <button type="button" onClick={onRestart}>
            <Icon n="arrow-clockwise" tone="glass" size={22} />
            Restart
          </button>
          {TOUCH && (
            <button
              type="button"
              onClick={() => {
                game.rescue(game.player)
                onResume()
              }}
            >
              <Icon n="lifebuoy" tone="glass" size={22} />
              Rescue
            </button>
          )}
          <button type="button" onClick={onMusic}>
            <Icon n="music-note" tone="glass" size={22} />
            Music {music ? 'on' : 'off'}
          </button>
        </div>
      </div>
    </div>
  )
}
