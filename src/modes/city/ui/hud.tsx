/* What lies over the picture while one just looks. */
import { type FC, useEffect, useState } from 'react'
import { Icon, type IconName, Sky, type Tone } from '../../../core/icons'
import { DAYS } from './asking'
import { Choice, Dock, DockButton, Gap, Tile, Tray } from './dock'
import type { PlayId } from '../play/play'
import type { Focus } from '../render/post'
import { FORECAST } from '../sky/forecast'
import { type Kind as Sort, KINDS } from '../sky/weather'
import { FINDS } from './stories'
import { Messages, type Talk } from './talk'
import type { View } from './views'
import type { Disaster, Picked, World } from '../world/world'
export type Menu = 'places' | 'follow' | 'trouble' | 'events' | 'time' | 'sky' | 'finds'
export type Kind = 'person' | 'animal' | 'car' | 'train' | 'plane' | 'other'

export const DISASTERS: Array<{ id: Disaster; icon: IconName; tone: Tone | `#${string}`; label: string }> = [
  { id: 'mill', icon: 'spiral', tone: '#a9b8d6', label: 'Giant end mill' },
  { id: 'flood', icon: 'waves', tone: '#6fc3ff', label: 'Coolant flood' },
  { id: 'banana', icon: 'ruler', tone: '#ffd257', label: 'Banana, for scale' },
  { id: 'mug', icon: 'coffee', tone: '#c98a5a', label: 'Put coffee down' },
  { id: 'probe', icon: 'seal-check', tone: '#ff7f8e', label: 'Inspection day' },
  { id: 'ufo', icon: 'flying-saucer', tone: '#8be08b', label: 'Visitors' },
]
/** These have been there from the start; the others are in shows/. */
const JOYS: typeof DISASTERS = [
  { id: 'fireworks', icon: 'shooting-star', tone: '#c79bff', label: 'Fireworks' },
  { id: 'rocket', icon: 'rocket-launch', tone: '#ff9a4d', label: 'Launch' },
]
const can = (d: Disaster, w: World) =>
  (d !== 'rocket' || w.top.islands.some((i) => i.kind === 2)) &&
  (d !== 'flood' || (w.top.main.area > 400 && w.top.main.inradius > 4.5))
const FOLLOW: Array<{
  kind: Kind
  icon: IconName
  tone: Tone | `#${string}`
  label: string
  next?: string | undefined
}> = [
  { kind: 'person', icon: 'person-simple-walk', tone: '#ff9a4d', label: 'A person', next: 'Another person' },
  { kind: 'animal', icon: 'paw-print', tone: '#ffd257', label: 'An animal', next: 'Another animal' },
  { kind: 'car', icon: 'car-profile', tone: '#ff7f8e', label: 'A car', next: 'Another car' },
  { kind: 'train', icon: 'train', tone: '#c79bff', label: 'The Rim Express' },
  { kind: 'plane', icon: 'airplane-tilt', tone: '#6fc3ff', label: 'A plane', next: 'Another plane' },
]
/** Where to look, without saying what for. */
const HINTS: Record<string, string> = {
  gary: 'Measures everything',
  socket: 'Everybody has lost one',
  cat: 'Asleep on something warm',
  washer: 'A city, but tinier',
  chip: 'Solid brass',
  door: 'Staff only',
  shim: 'Only for one afternoon',
  parking: 'Tell nobody',
}
const DO: Array<{ id: PlayId | null; icon: IconName; tone: Tone | `#${string}`; label: string; title: string }> = [
  { id: null, icon: 'eye', tone: '#6fc3ff', label: 'Look', title: 'Just look around' },
  { id: 'build', icon: 'hammer', tone: '#ffd257', label: 'Build', title: 'Build a town of your own on the bare part' },
  { id: 'fly', icon: 'airplane-tilt', tone: '#8be08b', label: 'Fly', title: 'A paper plane, or air pirates' },
  { id: 'drive', icon: 'steering-wheel', tone: '#ff7f8e', label: 'Drive', title: 'Take the wheel of anything' },
]
/** All in one row, or in two that are as long as each other. */
const columns = (n: number) => (n > 7 ? Math.ceil(n / 2) : n)
const clock = (h: number) =>
  `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`

/** The four of them stay on top. Looking has words; in a game they shrink to the pictures, and while one flies or drives they step aside after a few seconds and come back with the mouse. */
export const Modes: FC<{ now: PlayId | null; pick: (id: PlayId | null) => void; paused?: boolean | undefined }> = ({
  now,
  pick,
  paused,
}) => {
  const quiet = now === 'fly' || now === 'drive'
  /** Still since the pointer last moved: for the game it was in then, so that another game starts afresh. */
  const stay = `${String(quiet)}|${String(now)}`
  const [stillIn, setStillIn] = useState<string | null>(null)
  const still = stillIn === stay
  useEffect(() => {
    if (!quiet) {
      return
    }
    let id = window.setTimeout(() => setStillIn(stay), 4000)
    const move = () => {
      setStillIn(null)
      window.clearTimeout(id)
      id = window.setTimeout(() => setStillIn(stay), 4000)
    }
    window.addEventListener('pointermove', move)
    return () => {
      window.clearTimeout(id)
      window.removeEventListener('pointermove', move)
    }
  }, [quiet, stay])
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- these presses only keep the picture from taking them; nothing here is operated by them
    <nav
      className="modes"
      aria-label="What to do here"
      data-compact={now !== null}
      data-away={quiet && still && !paused}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => {
        e.stopPropagation()
        e.preventDefault()
      }}
    >
      {DO.map((d) => (
        <button
          type="button"
          key={d.label}
          data-on={now === d.id}
          data-tip={now === null ? undefined : d.label}
          aria-label={d.label}
          aria-pressed={now === d.id}
          title={now === null ? d.title : undefined}
          onClick={() => {
            if (now !== d.id) {
              pick(d.id)
            }
          }}
        >
          <Icon n={d.icon} tone={now === d.id ? '#ffe3a8' : d.tone} size={24} />
          <b>{d.label}</b>
        </button>
      ))}
    </nav>
  )
}

/** The rest of somebody's day: a bar of it, and what comes after. */
const Day: FC<{ plan: ReturnType<NonNullable<Picked['card']['day']>>; now: number }> = ({ plan, now }) => {
  const start = plan[0]?.from ?? 0
  const on = Math.max(
    0,
    plan.findIndex((q) => q.state === 'now' || q.state === 'going'),
  )
  const x = (h: number) => `${Math.min(100, Math.max(0, ((h - start) / 24) * 100))}%`
  return (
    <div className="day">
      <div className="bar">
        {plan.map((q, i) => (
          <i
            key={i}
            data-kind={KIND[q.kind] ?? 'out'}
            style={{ left: x(q.from), width: `calc(${x(q.to)} - ${x(q.from)})` }}
            title={`${q.at} ${q.text}`}
          />
        ))}
        <u style={{ left: x(now) }} />
      </div>
      <ol>
        {plan.slice(on + 1, on + 4).map((q, i) => (
          <li key={on + i} data-state={q.state}>
            <time>{q.at}</time>
            <span>{q.text}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}
const KIND: Record<string, string> = {
  sleep: 'sleep',
  home: 'home',
  remote: 'work',
  work: 'work',
  school: 'work',
  study: 'work',
}

/** Something was said: not nothing, and not blank. */
const said = (s: string | undefined): s is string => s !== undefined && s !== ''

/** Who or what that is: the name, what they are at, what is next. The rest is folded under it. */
export const Card: FC<{
  card: Picked['card']
  now: number
  close: () => void
  follow?: (() => void) | undefined
  drive?: (() => void) | undefined
}> = ({ card, now, close, follow, drive }) => {
  'use no memo' // reads the live game while drawing: what a card says changes under it
  const plan = card.day?.()
  const on = plan ? plan.findIndex((q) => q.state === 'now' || q.state === 'going') : -1
  const next = plan?.[on + 1]
  const told = card.live?.()
  const live = said(told) ? told : plan && on >= 0 ? plan[on]!.text : ''
  const aside = card.aside?.()
  const says = card.text.replace(/^“|”$/g, '')
  // A person is read by what they do. A thing, by what it says.
  const person = !!plan
  const more = person || said(card.lives) || said(card.works) || said(card.why) || said(aside)
  return (
    <aside className="card-of on-paper" key={card.title + card.text}>
      <button type="button" className="x" aria-label="Close" title="Close" onClick={close}>
        <Icon n="x" tone="#6f6852" move="none" size={20} />
      </button>
      <header>
        <span className="face" data-live>
          <Icon n={card.icon} tone={card.tone} size={34} always />
        </span>
        <div>
          <b>{card.title}</b>
          <small>{card.sub}</small>
        </div>
      </header>
      {live && <p className="live">{live}</p>}
      {next && (
        <p className="next">
          <span>Next</span>
          <time>{next.at}</time>
          {next.text}
        </p>
      )}
      {!person && <p className="says">{says}</p>}
      {more && (
        <details>
          <summary>More</summary>
          {aside && <p className="aside">{aside}</p>}
          {plan && <Day plan={plan} now={now} />}
          {card.lives && (
            <p className="fact">
              <Icon n="house-line" size={20} />
              {card.lives}
            </p>
          )}
          {card.works && (
            <p className="fact">
              <Icon n="briefcase" tone="gold" size={20} />
              {card.works}
            </p>
          )}
          {person && <p className="says">{says}</p>}
          {card.why && (
            <p className="fact why">
              <Icon n="ruler" tone="sky" size={20} />
              {card.why}
            </p>
          )}
        </details>
      )}
      {(follow !== undefined || drive !== undefined) && (
        <footer>
          {drive && (
            <button type="button" className="main" onClick={drive}>
              <Icon n="steering-wheel" tone="#ffd9b8" size={22} />
              Drive
            </button>
          )}
          {follow && (
            <button type="button" onClick={follow}>
              <Icon n="binoculars" size={22} />
              Follow
            </button>
          )}
        </footer>
      )}
    </aside>
  )
}

export interface LookProps {
  world: World
  views: Array<View>
  place: string | null
  menu: Menu | null
  toggle: (m: Menu) => void
  go: (v: View) => void
  following: { kind: Kind; name: string } | null
  follow: (k: Kind) => void
  letGo: () => void
  drive?: (() => void) | undefined
  cause: (id: Disaster) => void
  show: (id: string) => void
  found: number
  talk: Talk
  card: boolean
  hour: number
  setHour: (h: number) => void
  playing: boolean
  setPlaying: (on: boolean) => void
  speed: number
  setSpeed: (n: number) => void
  weather: { now: Sort; picked: Sort | null }
  sky: (k: Sort | null) => void
  focus: Focus
  setFocus: (f: Focus) => void
  hide: () => void
}
const SUN: Array<[string, number, string]> = [
  ['Dawn', 6.6, 'sunrise'],
  ['Noon', 12.5, 'clear-day'],
  ['Sunset', 18.1, 'sunset'],
  ['Night', 22.5, 'clear-night'],
]

export const LookHud: FC<LookProps> = (p) => {
  'use no memo' // reads the live world while drawing
  const { world, views, menu, toggle, place, following } = p
  const night = p.hour < 6.2 || p.hour > 18.9
  const finds = FINDS.filter((f) => world.finds.some((q) => q.id === f.id))
  const day = DAYS[world.sim.weekday()]
  const who: (typeof FOLLOW)[number] | null | undefined =
    following &&
    (FOLLOW.find((f) => f.kind === following.kind) ?? {
      kind: 'other',
      icon: 'confetti',
      tone: 'rose',
      label: following.name,
    })
  return (
    <>
      <div className="tools">
        <button
          type="button"
          className="round"
          aria-label="Hide everything (U)"
          title="Hide everything (U)"
          onClick={p.hide}
        >
          <Icon n="eye-slash" tone="sky" size={24} />
        </button>
      </div>
      <Messages talk={p.talk} game="city" />

      {menu === 'places' && (
        <Tray
          name="Places"
          wide={columns(new Set(views.slice(1).map((v) => v.place)).size)}
          title={
            <>
              <b>{world.population.toLocaleString('en')} people</b> live here
            </>
          }
        >
          {views
            .filter((v, i) => i > 0 && v.id === v.place)
            .map((v) => {
              // Again and again on the same one goes round everything there is to see there.
              const all = views.filter((q) => q.place === v.place)
              const at = all.findIndex((q) => q.id === place)
              return (
                <Tile
                  key={v.id}
                  icon={<Icon n={v.icon} tone={v.tone} size={38} />}
                  label={v.label}
                  title={all[at]?.label}
                  on={at >= 0}
                  note={at >= 0 && all.length > 1 ? `${at + 1}/${all.length}` : undefined}
                  onClick={() => p.go(all[(at + 1) % all.length]!)}
                />
              )
            })}
        </Tray>
      )}
      {menu === 'follow' && (
        <Tray name="Follow">
          {FOLLOW.filter(
            (f) =>
              (f.kind !== 'animal' || world.wilds.some((w) => w.herds.length !== 0)) &&
              (f.kind !== 'train' || world.trains !== null),
          ).map((f) => (
            <Tile
              key={f.kind}
              icon={<Icon n={f.icon} tone={f.tone} size={38} />}
              label={f.label}
              on={following?.kind === f.kind}
              onClick={() => p.follow(f.kind)}
            />
          ))}
        </Tray>
      )}
      {menu === 'trouble' && (
        <Tray name="Trouble" wide={4}>
          {DISASTERS.filter((d) => can(d.id, world)).map((d) => (
            <Tile
              key={d.id}
              icon={<Icon n={d.icon} tone={d.tone} size={38} />}
              label={d.label}
              onClick={() => p.cause(d.id)}
            />
          ))}
        </Tray>
      )}
      {menu === 'events' && (
        <Tray name="Events" wide={columns(world.shows.able.length + 2)}>
          {JOYS.filter((d) => can(d.id, world)).map((d) => (
            <Tile
              key={d.id}
              icon={<Icon n={d.icon} tone={d.tone} size={38} />}
              label={d.label}
              onClick={() => p.cause(d.id)}
            />
          ))}
          {world.shows.able.map((d) => (
            <Tile
              key={d.id}
              icon={<Icon n={d.icon} tone={d.tone} size={38} />}
              label={d.label}
              onClick={() => p.show(d.id)}
            />
          ))}
        </Tray>
      )}
      {menu === 'finds' && (
        <Tray
          name="Secrets"
          wide={Math.min(6, Math.max(3, finds.length))}
          title={
            <>
              <b>
                {p.found} of {finds.length}
              </b>{' '}
              found. Click whatever looks odd
            </>
          }
        >
          {finds.map((f) => {
            const has = world.found.has(f.id)
            return (
              <div key={f.id} className="tile" data-found={has} title={has ? f.text : (HINTS[f.id] ?? 'Somewhere')}>
                {has ? (
                  <Icon n={f.icon} tone={f.tone} size={38} always />
                ) : (
                  <Icon n="question" tone="#3a4675" size={38} />
                )}
                <b>{has ? f.title.replace(/^You found /, '') : 'Not found yet'}</b>
              </div>
            )
          })}
        </Tray>
      )}
      {menu === 'time' && (
        <section className="tray time" aria-label="Time">
          <header>
            <button
              type="button"
              className="round"
              aria-label={p.playing ? 'Pause' : 'Play'}
              title={p.playing ? 'Pause' : 'Play'}
              data-on={!p.playing}
              onClick={() => p.setPlaying(!p.playing)}
            >
              <Icon n={p.playing ? 'pause' : 'play'} tone="#ffffff" move="beat" size={24} />
            </button>
            <output>
              <b>{clock(p.hour)}</b>
              {day}
            </output>
            <Choice
              label="Speed"
              of={[
                [1, '1×'],
                [3, '3×'],
                [10, '10×'],
              ]}
              now={p.playing ? p.speed : null}
              pick={(n) => {
                p.setSpeed(n)
                p.setPlaying(true)
              }}
            />
          </header>
          <input
            type="range"
            min={0}
            max={23.99}
            step={0.01}
            value={p.hour}
            aria-label="Time of day"
            style={{ '--at': p.hour / 24 }}
            data-night={night}
            onChange={(e) => p.setHour(+e.target.value)}
          />
          <div className="suns">
            {SUN.map(([name, h, sky]) => (
              <button type="button" key={name} onClick={() => p.setHour(h)}>
                <Sky n={sky} size={36} />
                {name}
              </button>
            ))}
          </div>
        </section>
      )}
      {menu === 'sky' && (
        <section className="tray" aria-label="Weather">
          <div className="tiles" style={{ gridTemplateColumns: 'repeat(6, 100px)' }}>
            {KINDS.map((k) => (
              <Tile
                key={k}
                icon={<Sky n={FORECAST[k].sky} size={48} />}
                label={FORECAST[k].label}
                on={p.weather.picked === k}
                now={!p.weather.picked && p.weather.now === k}
                onClick={() => p.sky(k)}
              />
            ))}
          </div>
          <footer>
            <button
              type="button"
              className="wide"
              data-on={!p.weather.picked}
              aria-pressed={!p.weather.picked}
              onClick={() => p.sky(null)}
            >
              <Icon n="shuffle" tone="gold" size={22} />
              Let it change by itself
            </button>
            <span>
              <Icon n="aperture" tone="violet" size={22} />
              Lens blur
            </span>
            <Choice
              label="Lens blur"
              of={[
                ['off', 'Off'],
                ['soft', 'Soft'],
                ['mini', 'Miniature'],
              ]}
              now={p.focus}
              pick={p.setFocus}
            />
          </footer>
        </section>
      )}

      <Dock label="The city">
        {following && who ? (
          <>
            {!p.card && (
              <span className="dock-who">
                <Icon n={who.icon} tone={who.tone} size={30} always />
                <span>
                  <small>Following</small>
                  <b>{following.name}</b>
                </span>
              </span>
            )}
            {p.drive && <DockButton icon={<Icon n="steering-wheel" size={28} />} label="Drive it" onClick={p.drive} />}
            {who.next && (
              <DockButton
                icon={<Icon n="shuffle" tone="gold" size={28} />}
                label="Another"
                title={who.next}
                onClick={() => p.follow(who.kind)}
              />
            )}
            <DockButton
              icon={<Icon n="arrow-u-up-left" tone="sky" size={28} />}
              label="Let go"
              title="Back to the city"
              onClick={p.letGo}
            />
          </>
        ) : (
          <>
            <DockButton
              icon={<Icon n="corners-out" tone="sky" move="pop" size={28} />}
              label="Overview"
              title="The whole part"
              on={place === 'part'}
              onClick={() => p.go(views[0]!)}
            />
            <DockButton
              icon={<Icon n="map-pin" size={28} />}
              label="Places"
              open={menu === 'places'}
              onClick={() => toggle('places')}
            />
            <DockButton
              icon={<Icon n="binoculars" size={28} />}
              label="Follow"
              open={menu === 'follow'}
              onClick={() => toggle('follow')}
            />
            <DockButton
              icon={<Icon n="confetti" tone="rose" size={28} />}
              label="Events"
              title="Something to look at"
              open={menu === 'events'}
              onClick={() => toggle('events')}
            />
            <DockButton
              icon={<Icon n="fire" size={28} />}
              label="Trouble"
              title="Cause trouble"
              open={menu === 'trouble'}
              onClick={() => toggle('trouble')}
            />
            <DockButton
              icon={<Icon n="magnifying-glass" tone="violet" size={28} />}
              label="Secrets"
              badge={p.found !== 0 ? `${p.found}/${finds.length}` : undefined}
              open={menu === 'finds'}
              onClick={() => toggle('finds')}
            />
          </>
        )}
        <Gap />
        <DockButton
          icon={
            p.playing ? (
              <Sky n={night ? 'clear-night' : 'clear-day'} size={34} />
            ) : (
              <Icon n="pause" tone="gold" move="flash" always size={28} />
            )
          }
          label={clock(p.hour)}
          title={`${day ?? ''}, ${clock(p.hour)}`}
          open={menu === 'time'}
          onClick={() => toggle('time')}
        />
        <DockButton
          icon={<Sky n={FORECAST[p.weather.now].sky} size={34} />}
          label={FORECAST[p.weather.now].label}
          title="Weather and lens"
          on={!!p.weather.picked && menu !== 'sky'}
          open={menu === 'sky'}
          onClick={() => toggle('sky')}
        />
      </Dock>
    </>
  )
}
