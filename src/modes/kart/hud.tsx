// The overlay on the race: clock, banners, commentary and the swarf on the lens.
import { useMemo, useRef } from 'react'
import { Icon } from '../../core/icons'
import { pick } from '../../core/shoptalk'
import { useThumbs } from '../../core/thumbs'
import type { Game } from './game'
import { type GameEvent, type ItemId, ITEMS } from './state'
import { THINGS } from './things'
import { FALLS, itemNote, ROCKETS, STALLS, TRICKS } from './words'

export const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`
const nth = (n: number) => ['st', 'nd', 'rd'][n - 1] ?? 'th'
const PLACE_COLORS = ['#ffd34d', '#dfe6f5', '#ffab6b', '#8fe3ff', '#8fe3ff', '#c4a8ff', '#c4a8ff', '#ff8aa0']

/** Metal swarf stuck to the lens. */
const Splat = () => {
  const chips = useMemo(
    () =>
      Array.from({ length: 5 }, (_, i) => {
        const turns = 2.2 + Math.random() * 1.6
        const d = Array.from({ length: 70 }, (_, k) => {
          const a = (k / 69) * turns * Math.PI * 2
          const r = 8 + (k / 69) * 40
          return `${k ? 'L' : 'M'}${60 + Math.cos(a) * r} ${60 + Math.sin(a) * r * 0.8}`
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
      }),
    [],
  )
  return (
    <div className="splat">
      {chips.map((c) => (
        <svg
          key={c.i}
          viewBox="0 0 120 120"
          width={c.size}
          style={
            {
              left: `${c.x}%`,
              top: `${c.y}%`,
              '--r': `${c.r}deg`,
              '--x': `${(c.i % 5) * 10 - 20}vw`,
              animationDelay: `${c.i * 0.035}s`,
            } as React.CSSProperties
          }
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
  small?: boolean
  color?: string
  /** Said quietly underneath. */
  sub?: string
}

/** Messages for the middle of the screen, made from what just happened. */
export const bannerFor = (e: GameEvent, game: Game): Omit<Banner, 'id'> | null => {
  if (e.type === 'count') return e.n ? { text: String(e.n), color: '#ffd34d' } : { text: 'GO!', color: '#7dff6b' }
  if (!('kart' in e)) return null
  if (e.type === 'use' && !e.kart.human && e.item === 'estop' && game.player.stun > 0)
    return { text: `${e.kart.racer.name} hit the E-stop!`, small: true, color: '#ff3b5c' }
  if (e.type === 'use' && !e.kart.human && e.item === 'chips' && game.player.chips > 0)
    return { text: 'Chip storm!', small: true, color: '#8fd0ff' }
  if (!e.kart.human) return null
  if (e.type === 'lap')
    return e.kart.lap === game.track.laps - 1
      ? { text: 'FINAL LAP!', color: '#ff5fa2' }
      : { text: `LAP ${e.kart.lap + 1}`, color: '#8fe3ff' }
  if (e.type === 'finish') return { text: 'FINISH!', color: '#ffd34d' }
  if (e.type === 'rocket') return { text: pick(ROCKETS), small: true, color: '#7dff6b' }
  if (e.type === 'stall') return { text: pick(STALLS), small: true, color: '#ff8a3d' }
  if (e.type === 'trick') return { text: pick(TRICKS), small: true, color: '#ff8af5' }
  if (e.type === 'fall') return { text: pick(FALLS), small: true, color: '#ff5a7a' }
  return null
}

export interface Sign {
  id: number
  name: string
  note: string
}

/** A remark from the commentary box. */
export interface Radio {
  id: number
  text: string
}

export const RaceHud = ({
  game,
  banner,
  sign,
  radio,
  place,
  tick,
}: {
  game: Game
  banner: Banner | null
  sign: Sign | null
  radio: Radio | null
  place: string
  tick: number
}) => {
  void tick
  const pictures = useThumbs('kart', THINGS)
  const p = game.player
  const icon = useRef<ItemId>('banana')
  const all = Object.keys(ITEMS) as Array<ItemId>
  if (p.roulette > 0) icon.current = all[Math.floor(game.time * 14) % all.length]
  else if (p.item) icon.current = p.item
  const show = p.roulette > 0 || p.item
  const note = useMemo(() => (p.item ? itemNote(p.item) : ''), [p.item])
  const chasing = game.things.some(
    (t) => t.kind === 'nut' && t.target === p.index && game.ahead(t, p) > 0 && game.ahead(t, p) < 70,
  )
  return (
    <div className="hud">
      {p.chips > 0 && <Splat key={`s${Math.round(game.time - (4.2 - p.chips))}`} />}
      {p.stun > 0 && game.clock > 1.5 && <div className="halt" />}
      {p.gold > 0 && <div className="gold" />}
      <div className="lap ink">
        LAP <b>{Math.min(game.track.laps, p.lap + 1)}</b>/{game.track.laps}
      </div>
      <div className="clock ink">{clock(Math.max(0, p.finished || game.clock))}</div>
      {radio && (
        <div key={radio.id} className="radio" data-live>
          <Icon n="radio" tone="gold" size={26} />
          <span>{radio.text}</span>
        </div>
      )}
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
      <div key={p.item ? `i${p.item}` : 'none'} className={`slot ${p.item ? 'full' : ''} ${icon.current}`}>
        {show && <img src={pictures[icon.current]} alt="" decoding="sync" />}
        {p.item && (
          <em>
            {ITEMS[p.item].name}
            {p.uses > 1 ? ` x${p.uses}` : ''}
            <small>{note}</small>
          </em>
        )}
      </div>
      <div className="board">
        {game.ranking.map((k) => (
          <div key={k.index} className={k.human ? 'me' : ''} style={{ '--c': k.racer.color } as React.CSSProperties}>
            <b>{k.place}</b>
            <u>{k.racer.name}</u>
            {k.finished ? (
              <Icon n="flag-checkered" tone="gold" size={20} className={k.human ? 'on-paper' : ''} />
            ) : k.roulette > 0 ? (
              <span>…</span>
            ) : k.item ? (
              <img src={pictures[k.item]} alt="" />
            ) : null}
          </div>
        ))}
      </div>
      <div className="mini">
        <b className={place.replace(/ /g, '-').toLowerCase()}>{place}</b>
      </div>
      {sign && (
        <div key={sign.id} className="sign">
          <b>{sign.name}</b>
          <small>{sign.note}</small>
        </div>
      )}
      {banner && (
        <div className={`big ink ${banner.small ? 'small' : ''}`} style={{ color: banner.color }}>
          <span key={banner.id}>
            {banner.text}
            {banner.sub && <small>{banner.sub}</small>}
          </span>
        </div>
      )}
      {chasing && (
        <div className="warn ink">
          <img src={pictures.nut} alt="" />
          INCOMING
          <img src={pictures.nut} alt="" />
        </div>
      )}
    </div>
  )
}
