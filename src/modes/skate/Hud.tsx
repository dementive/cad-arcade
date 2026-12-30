// The heads-up display: score, combo, goals, the title and results screens and the locker.

import { must } from '../../core/must'
import { PauseButton } from '../../core/Pause'
import { type Ref, useEffect, useImperativeHandle, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Icon } from '../../core/icons'
import { TOUCH } from '../../core/Touch'
import { type Notice, useHint, useNotice } from '../../core/notice'
import { pick, pickFor, type Talk } from '../../core/shoptalk'
import { type Controls, say } from './controls'
import type { Phase, Result } from './index'
import { type Goal, openTier, TIERS } from './goals'
import type { Stop } from './orders'
import type { Park } from './park'
import { nearestRail } from './rails'
import { type Scrap, WORD_LOST } from './scrap'
import type { Event, Sim } from './sim'
import { TRICK_BOOK } from './tricks'
import { feel } from './tuning'
import { DECKS, type Kit, OUTFITS, WHEELS, WHO } from './wardrobe'
import { ARRIVALS, bailed, LOCKER, praise, QUALITY_GOOD, QUALITY_POOR, REPLAYS, SECRET, TITLES, wentOut } from './words'
import './skate.css'

export interface Options {
  band: boolean
  ghost: boolean
  retro: boolean
}
export interface HudHandle {
  frame: (sim: Sim, left: number | null, scrap: Scrap | null, intro: boolean, stop?: Stop) => void
  event: (e: Event, sim: Sim) => void
  /** The one notice: something changed. A higher rank replaces what is up. */
  say: (text: string, o?: { tone?: Notice['tone']; rank?: number; life?: number }) => void
  /** A new run: what was kept for the end screen starts over. */
  begin: () => void
  /** What the end and pause screens may joke about. */
  joke: (text: string) => void
  /** Unlocked during a run; listed on the pause and end screens. */
  unlocked: (text: string) => void
  options: (o: Options) => void
  toggleGoals: (open?: boolean) => void
}

/** What the hints say, in the order they are needed. */
const HINTS: Record<string, string> = {
  ollie: 'Hold Space, let go to ollie',
  flip: 'J in the air to flip',
  grind: 'L next to an edge to grind',
  link: 'Hold Shift after landing to link tricks',
}

const num = (n: number) => Math.round(n).toLocaleString('en-US')
/** Restart a CSS animation. */
const again = (el: HTMLElement, name: string) => {
  el.classList.remove(name)
  el.getBoundingClientRect()
  el.classList.add(name)
}

/** The first minute. */
const BASICS: Array<[string, string]> = [
  ['A D', 'steer'],
  ['Space', 'ollie'],
  ['J', 'flip'],
  ['K', 'grab'],
  ['L', 'grind'],
]
/** Everything, for the pause screen and the Tricks tab. */
const KEYS: Array<[string, string]> = [
  ['A D', 'steer, spin in the air'],
  ['S', 'brake, or turn tighter'],
  ['Space', 'hold to go faster, let go to ollie. Let go at a lip: big air'],
  ['J', 'flip. Add a direction. Again for a double'],
  ['K', 'grab, hold it for more, let go in time'],
  [
    'L',
    'grind any edge, J K to switch. In the air along a wall: wallride, Space to jump off it. Slowly up to a lip: stall',
  ],
  ['Space at a wall', 'head on, as you hit it: wallplant, a kick back off it'],
  ['Shift', 'manual. As you land a wall air: revert'],
  ['W S', 'quickly one, then the other: manual too'],
  ['Q E', 'spin harder in the air'],
  ['W', 'push harder. On a wall: over the top. Tap, then Space: nollie'],
  ['S or W', 'tap in a big air with SPECIAL lit: somersault'],
  ['Tab', 'work orders'],
]

/** The same on a phone: the stick and the buttons. */
const BUTTON_HELP: Array<[string, string]> = [
  ['Stick', 'steer, spin in the air. Down: brake, or turn tighter. Up: push harder'],
  ['Ollie', 'hold to go faster, let go to ollie. Let go at a lip: big air'],
  ['Flip', 'in the air. Add a direction. Again for a double'],
  ['Grab', 'in the air, hold it for more, let go in time'],
  ['Grind', 'near any edge, Flip or Grab to switch. Slowly up to a lip: stall'],
  ['Manual', 'after landing. As you land a wall air: revert'],
  ['Ollie at a wall', 'head on, as you hit it: wallplant, a kick back off it'],
]

const Pick = ({
  title,
  items,
  value,
  stars,
  onPick,
}: {
  title: string
  items: Array<{ id: string; name: string; at: number; dots?: Array<string> }>
  value: string
  stars: number
  onPick: (id: string) => void
}) => (
  <>
    <h3>{title}</h3>
    <div className="sk-pick">
      {items.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          disabled={stars < o.at}
          title={stars < o.at ? 'Not signed off for that yet.' : LOCKER[o.id]}
          onClick={() => onPick(o.id)}
        >
          {stars < o.at ? (
            <>
              <Icon n="lock-simple" size={22} className="on-paper" />
              {o.at} work orders
            </>
          ) : (
            o.name
          )}
          {o.dots && (
            <span className="dots">
              {o.dots.map((c, i) => (
                <i key={i} style={{ background: c }} />
              ))}
            </span>
          )}
        </button>
      ))}
    </div>
  </>
)

const Keys = ({ keys }: { keys: (text: string) => string }) => (
  <dl className="sk-ctl sk-plain">
    {(TOUCH ? BUTTON_HELP : KEYS).map(([k, t]) => [<dt key={k}>{keys(k)}</dt>, <dd key={`${k}t`}>{keys(t)}</dd>])}
  </dl>
)

/** The last three tricks of a combo, and how many came before. */
const lineOf = (names: Array<string>) => {
  const more = names.length - 3
  const chip = document.createElement('s')
  chip.textContent = `+${more}`
  return [...(more > 0 ? [chip] : []), names.slice(-3).join(' + ')]
}

export type Tab = 'orders' | 'tricks' | 'locker'
interface Props {
  phase: Phase
  setPhase: (p: Phase) => void
  park: Park
  name: string
  talk: Talk
  word: string
  goals: Array<Goal>
  done: Set<string>
  stars: number
  kit: Kit
  setKit: (k: Kit) => void
  tab: Tab
  setTab: (t: Tab) => void
  result: Result | null
  best: number
  controls: Controls
  paused: boolean
  pause: () => void
  resume: () => void
  again: () => void
}

export const Hud = ({
  ref,
  phase,
  setPhase,
  park,
  name,
  talk,
  word,
  goals,
  done,
  stars,
  kit,
  setKit,
  tab,
  setTab,
  result,
  best,
  controls,
  paused,
  pause,
  resume,
  again: restart,
}: Props & { ref?: Ref<HudHandle> }) => {
  // 'use no memo': draws from the live run through refs.
  'use no memo'
  const device = useSyncExternalStore(controls.subscribe, controls.getDevice)
  const keys = (text: string) => say(text, device)
  const score = useRef<HTMLElement>(null)
  const clock = useRef<HTMLDivElement>(null)
  const letters = useRef<HTMLDivElement>(null)
  const special = useRef<HTMLDivElement>(null)
  const combo = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLDivElement>(null)
  const math = useRef<HTMLDivElement>(null)
  const balance = useRef<HTMLDivElement>(null)
  const needle = useRef<HTMLDivElement>(null)
  const air = useRef<HTMLDivElement>(null)
  const call = useRef<HTMLDivElement>(null)
  const play = useRef<HTMLDivElement>(null)
  const task = useRef<HTMLDivElement>(null)
  const intro = useRef<HTMLDivElement>(null)
  // A plain object that the frame loop writes into, so it is state that never changes identity.
  const [shown] = useState(() => ({
    score: 0,
    line: '',
    hold: 0,
    call: '',
    next: '',
    stop: undefined as Stop | undefined,
    letters: new Array<boolean>(),
    letterTimer: 0,
    edge: 0,
    banks: 0,
    joke: '',
    unlocks: new Array<string>(),
  }))
  const [showGoals, setShowGoals] = useState(false)
  const [opts, setOpts] = useState<Options>({ band: true, ghost: true, retro: false })
  const { notice, say: tell } = useNotice()
  const { hint, ask, learned } = useHint('skate')
  const [lives] = useState(() => new Map<string, number>())
  const pausedNow = useRef(false)
  useEffect(() => {
    pausedNow.current = paused
  }, [paused])
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- the timer as it is when the HUD goes away
  useEffect(() => () => window.clearTimeout(shown.letterTimer), [])

  const speak: HudHandle['say'] = (text, o = {}) => {
    lives.set(text, o.life ?? 2500)
    tell(text, o)
  }

  useImperativeHandle(ref, () => ({
    say: speak,
    begin() {
      Object.assign(shown, { joke: '', unlocks: [], banks: 0 })
    },
    joke(text) {
      shown.joke = text
    },
    unlocked(text) {
      shown.unlocks.push(text)
    },
    options: setOpts,
    toggleGoals: (open) => setShowGoals((s) => open ?? !s),
    event(e, sim) {
      const s = shown
      if (e.type === 'bail') {
        s.joke = bailed(e.why, talk)
        s.hold = 0
      } else if (e.type === 'out') {
        speak('Fell off the part', { rank: 2 })
        s.joke = wentOut(talk)
      } else if (e.type === 'secret') {
        speak('Found the 10 mm socket', { rank: 3, tone: 'good' })
        s.joke = pick(SECRET)
      } else if (e.type === 'letter') {
        const row = must(letters.current, 'current')
        row.dataset.show = 'true'
        window.clearTimeout(s.letterTimer)
        s.letterTimer = window.setTimeout(() => (row.dataset.show = 'false'), 3000)
        if (e.got === sim.letters.length) {
          speak(`${word} spelled`, { rank: 3, tone: 'good' })
        }
      } else if (e.type === 'gap') {
        speak(e.gap.name, { rank: 2 })
      } else if (e.type === 'quality') {
        if (e.good) {
          speak('Perfect', { tone: 'good', life: 1200 })
        } else {
          speak('Sketchy', { tone: 'bad', life: 1200 })
          s.joke = pick(QUALITY_POOR)
        }
        if (e.good) {
          s.joke = pick(QUALITY_GOOD)
        }
      } else if (e.type === 'bank') {
        s.hold = 1.5
        must(line.current, 'current').replaceChildren(...lineOf(e.text.split(' + ')))
        const total = document.createElement('i')
        total.textContent = num(e.points)
        must(math.current, 'current').replaceChildren(total)
        must(combo.current, 'current').dataset.state = 'bank'
        if (++s.banks === 2) {
          ask('link')
        }
      } else if (e.type === 'trick') {
        again(must(math.current, 'current'), 'hit')
      } else if (e.type === 'pop') {
        learned('ollie')
      } else if (e.type === 'flip') {
        learned('flip')
      } else if (e.type === 'grind' && e.on) {
        learned('grind')
      }
    },
    frame(sim, left, scrap, flying, stop) {
      const s = shown
      must(play.current, 'current').style.opacity = flying ? '0' : '1'
      must(intro.current, 'current').style.opacity = flying ? '1' : '0'
      s.score += (sim.score - s.score) * 0.18
      if (Math.abs(sim.score - s.score) < 6) {
        s.score = sim.score
      }
      must(score.current, 'current').textContent = num(s.score)
      must(clock.current, 'current').style.display = left === null ? 'none' : ''
      if (left !== null) {
        must(clock.current, 'current').textContent =
          `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`
      }
      must(clock.current, 'current').dataset.low = String(left !== null && left < 11)
      s.stop = stop
      s.letters = sim.letters
      ;[...must(letters.current, 'current').children].forEach((c, i) => c.classList.toggle('got', sim.letters[i]))
      must(special.current, 'current').style.setProperty(
        '--v',
        String(sim.hot > 0 ? sim.hot / sim.hotFor : sim.special),
      )
      must(special.current, 'current').dataset.full = String(sim.hot > 0)
      if (sim.tricks.length !== 0) {
        const names = sim.comboNames
        const key = `${names.length}${names.slice(-3).join(',')}`
        if (key !== s.line) {
          s.line = key
          must(line.current, 'current').replaceChildren(...lineOf(names))
        }
        const mult = document.createElement('u')
        mult.textContent = ` ×${sim.comboMult}`
        must(math.current, 'current').replaceChildren(num(sim.comboBase), mult)
        must(combo.current, 'current').dataset.state = 'live'
        s.hold = 0
      } else {
        s.line = ''
        if (s.hold > 0) {
          s.hold -= 1 / 60
        } else {
          must(combo.current, 'current').dataset.state = sim.mode === 'bail' && sim.bailTime < 0.8 ? 'lost' : ''
        }
      }
      const next = stop ? stop.how : ''
      if (next !== s.next) {
        s.next = next
        must(task.current, 'current').dataset.on = String(!!stop)
        if (stop) {
          must(task.current, 'current').textContent = stop.how
          again(must(task.current, 'current'), 'new')
        }
      }
      const wobbling = sim.mode === 'grind' || sim.manual
      must(balance.current, 'current').style.opacity = wobbling ? '1' : '0'
      if (wobbling) {
        must(needle.current, 'current').style.transform = `rotate(${sim.balance * 52}deg)`
        must(balance.current, 'current').dataset.bad = String(Math.abs(sim.balance) > 0.6)
      }
      // How high, only for a really big air, beside the points.
      const big = sim.mode === 'air' && sim.airTop - sim.airFrom > feel.slowTopFrom
      must(air.current, 'current').style.opacity = big ? '1' : '0'
      if (big) {
        must(air.current, 'current').textContent = `${sim.park.mm(sim.airTop - Math.min(sim.airFrom, sim.lipZ))} mm`
      }
      // Hints, each when it is first needed.
      if (!flying && !scrap && !pausedNow.current) {
        if (sim.time > 1.5) {
          ask('ollie')
        }
        if (sim.mode === 'air' && sim.modeTime > 0.3) {
          ask('flip')
        } else if (sim.mode === 'ride' && (s.edge -= 1 / 60) < 0) {
          s.edge = 0.3
          if (nearestRail(sim.park, sim.p, feel.reach * 1.5, sim.v)) {
            ask('grind')
          }
        }
        if (sim.manual) {
          learned('link')
        }
      }
      if (scrap) {
        const key = `${scrap.call.text}${scrap.verdict}${scrap.lost}${Math.ceil(scrap.left)}`
        if (key !== s.call) {
          s.call = key
          const kids = must(call.current, 'current').children
          const [text, foot, word1, head] = [kids[0]!, kids[1]!, kids[2]!, kids[3]!]
          head.textContent = scrap.verdict ? `${scrap.passed} passed` : `${Math.max(0, Math.ceil(scrap.left))} s`
          text.textContent = scrap.verdict || scrap.call.text
          foot.textContent = scrap.verdict ? scrap.remark : say(scrap.call.how, controls.device)
          ;[...word1.children].forEach((c, i) => c.classList.toggle('got', i < scrap.lost))
        }
      }
    },
  }))

  const words = useMemo(
    () => ({
      title: pickFor(TITLES, talk),
      arrive: pickFor(ARRIVALS, talk),
      replay: pick(REPLAYS),
      cheer: result ? praise(result.combo, talk) : '',
    }),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- a new phase draws new lines
    [talk, phase, result],
  )
  const playing = phase === 'run' || phase === 'free' || phase === 'scrap'
  const tier = openTier(goals, done)
  const next = goals.filter((g) => g.tier <= tier && !done.has(g.id)).slice(0, 6)
  const kept = shown
  const unlocks = kept.unlocks.length > 0 && (
    <div className="sk-plain sk-unlocks">
      <Icon n="lock-key-open" size={20} className="on-paper" />
      <span>Unlocked: {kept.unlocks.join(', ')}</span>
    </div>
  )
  const buttons = (
    <div className="sk-row">
      <button type="button" className="sk-go" onClick={() => setPhase('run')}>
        <Icon n="timer" tone="gold" size={30} />
        2-minute run
      </button>
      <button type="button" className="sk-go alt" onClick={() => setPhase('free')}>
        <Icon n="skateboard" tone="#b6ff2e" size={30} />
        Free skate
      </button>
      <button type="button" className="sk-go third" onClick={() => setPhase('scrap')}>
        <Icon n="trash" tone="rose" size={30} className="on-paper" />
        S-C-R-A-P
      </button>
    </div>
  )
  return (
    <div className="sk-hud">
      <div className="sk-play" ref={play} style={{ visibility: playing && !paused ? 'visible' : 'hidden' }}>
        <div className="sk-score">
          <b ref={score}>0</b>
          <div className="sk-sub">
            <div className="sk-special" ref={special} />
            <div className="sk-clock" ref={clock} />
          </div>
        </div>
        <PauseButton on paused={false} toggle={pause} />
        <div className="sk-task sk-plain" ref={task} />
        <div className="sk-letters" ref={letters} data-show="false">
          {Array.from(word).map((c, i) => (
            <i key={i}>{c}</i>
          ))}
        </div>
        {phase === 'scrap' && (
          <div className="sk-call sk-card" ref={call}>
            <b />
            <small className="sk-plain" />
            <div className="sk-lost">
              {Array.from(WORD_LOST).map((c, i) => (
                <i key={i}>{c}</i>
              ))}
            </div>
            <small className="sk-plain" />
          </div>
        )}
        <div className="sk-goals sk-card" data-open={showGoals && !paused}>
          <h3>Work order: {TIERS[tier]}</h3>
          <ul className="sk-list sk-plain">
            {next.map((g) => (
              <li key={g.id}>{g.text}</li>
            ))}
            {next.length === 0 && <li className="done">All signed off</li>}
          </ul>
        </div>
        <div className="sk-balance" ref={balance}>
          <svg viewBox="-110 -110 220 220">
            {(
              [
                ['#1b1430', -53, 53, 17],
                ['#ff5a3c', -51, -34, 10],
                ['#ffc531', -34, -17, 10],
                ['#12b5a6', -17, 17, 10],
                ['#ffc531', 17, 34, 10],
                ['#ff5a3c', 34, 51, 10],
              ] as const
            ).map(([color, from, to, width]) => {
              const at = (d: number) => `${Math.sin((d * Math.PI) / 180) * 98} ${-Math.cos((d * Math.PI) / 180) * 98}`
              return (
                <path
                  key={`${color}${from}`}
                  d={`M ${at(from)} A 98 98 0 0 1 ${at(to)}`}
                  stroke={color}
                  strokeWidth={width}
                  fill="none"
                />
              )
            })}
          </svg>
          <div className="needle" ref={needle} />
        </div>
        <div className="sk-combo" ref={combo}>
          <div className="line" ref={line} />
          <div className="row">
            <div className="math" ref={math} />
            <small className="sk-air sk-plain" ref={air} />
          </div>
        </div>
        {hint && !paused && (
          <div className="sk-hint sk-plain" key={hint}>
            {keys(HINTS[hint]!)}
          </div>
        )}
      </div>
      {notice && !paused && (
        <div className="sk-notice" style={{ top: phase === 'scrap' ? 236 : 18 }}>
          <b key={notice.id} data-tone={notice.tone} style={{ '--life': `${lives.get(notice.text) ?? 2500}ms` }}>
            {notice.text}
          </b>
        </div>
      )}
      {paused && (
        <div className="sk-pause">
          <div className="sk-pbox">
            <div className="sk-phead">
              <h2>Paused</h2>
              <div className="sk-row">
                <button type="button" className="sk-go" onClick={resume}>
                  Carry on
                </button>
                <button type="button" className="sk-go alt" onClick={restart}>
                  Start over
                  {device === 'keys' && <kbd>R</kbd>}
                </button>
                <button type="button" className="sk-go third" onClick={() => setPhase('title')}>
                  Quit to title
                </button>
              </div>
            </div>
            <div className="sk-pcols">
              <div className="sk-card sk-pcol">
                <h3>{TOUCH ? 'Controls' : 'Keys'}</h3>
                <Keys keys={keys} />
              </div>
              <div className="sk-card sk-pcol">
                {kept.stop && (
                  <>
                    <h3>Next: {kept.stop.name}</h3>
                    <div className="sk-plain sk-fine">
                      {kept.stop.work}
                      <br />
                      {kept.stop.how}
                    </div>
                  </>
                )}
                <h3>Letters</h3>
                <div className="sk-letters sk-still">
                  {Array.from(word).map((c, i) => (
                    <i key={i} className={kept.letters[i] ? 'got' : ''}>
                      {c}
                    </i>
                  ))}
                </div>
                <div className="sk-plain sk-fine">
                  {park.letters
                    .filter((l, i) => kept.letters[i] === true && (l.says ?? '') !== '')
                    .map((l) => (
                      <div key={l.char}>
                        {l.char}: {l.says}
                      </div>
                    ))}
                </div>
                <h3>Work order: {TIERS[tier]}</h3>
                <ul className="sk-list sk-plain">
                  {next.map((g) => (
                    <li key={g.id}>{g.text}</li>
                  ))}
                  {next.length === 0 && <li className="done">All signed off</li>}
                </ul>
                {unlocks}
                <h3>Options</h3>
                <div className="sk-opts">
                  {(
                    [
                      ['band', 'Band', 'KeyN'],
                      ['ghost', 'Ghost', 'KeyH'],
                      ['retro', '1999 look', 'KeyP'],
                    ] as const
                  ).map(([id, label, key]) => (
                    <button key={id} type="button" aria-pressed={opts[id]} onClick={() => controls.tap(key)}>
                      {label}
                      <small>{opts[id] ? 'on' : 'off'}</small>
                    </button>
                  ))}
                </div>
                {kept.joke && <div className="sk-plain sk-joke">{kept.joke}</div>}
              </div>
            </div>
          </div>
        </div>
      )}
      <div className="sk-intro" ref={intro} style={{ visibility: playing ? 'visible' : 'hidden', opacity: 0 }}>
        <h2>{name}</h2>
        <p className="sk-plain">
          {park.size}. {park.rails.length} edges to grind, {park.gaps.length} gaps
          <br />
          {words.arrive}
        </p>
      </div>
      {phase === 'title' && (
        <div className="sk-title">
          <div className="sk-left">
            <h1>
              Skate
              <br />
              <em>the Part</em>
            </h1>
            <div className="sk-stripes" />
            <div className="sk-name">
              {name}
              {best > 0 && ` · shop record ${num(best)}`}
            </div>
            <div className="sk-plain sk-say">{words.title}</div>
            {buttons}
            <dl className="sk-keys sk-plain">
              {BASICS.map(([k, t]) => (
                <div key={k}>
                  <dt>{keys(k)}</dt>
                  <dd>{keys(t)}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="sk-panel sk-card">
            <div className="sk-tabs" role="tablist">
              {(['orders', 'tricks', 'locker'] as const).map((t) => (
                <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
                  <Icon
                    n={({ orders: 'clipboard-text', tricks: 'sneaker-move', locker: 't-shirt' } as const)[t]}
                    tone="#ff7a4d"
                    size={24}
                    className="on-paper"
                  />
                  {{ orders: 'Work orders', tricks: 'Tricks', locker: 'Locker' }[t]}
                </button>
              ))}
            </div>
            <div className="sk-body">
              {tab === 'orders' &&
                TIERS.map((title, i) =>
                  i > tier ? (
                    <div key={title} className="sk-plain sk-later">
                      {title}: opens after three {TIERS[i - 1]} orders
                    </div>
                  ) : (
                    <div key={title}>
                      <h3>{title}</h3>
                      <ul className="sk-list sk-plain">
                        {goals
                          .filter((g) => g.tier === i)
                          .map((g) => (
                            <li key={g.id} className={done.has(g.id) ? 'done' : ''}>
                              {done.has(g.id) && <Icon n="check-fat" tone="#12b5a6" size={20} className="on-paper" />}
                              {g.text}
                            </li>
                          ))}
                      </ul>
                    </div>
                  ),
                )}
              {tab === 'tricks' && (
                <>
                  <h3>Controls</h3>
                  <Keys keys={keys} />
                  {TRICK_BOOK.map((b) => (
                    <div key={b.title}>
                      <h3>{b.title}</h3>
                      <dl className="sk-book sk-plain">
                        {b.rows.map(([t, k]) => [<dt key={t}>{t}</dt>, <dd key={`${t}k`}>{keys(k)}</dd>])}
                      </dl>
                    </div>
                  ))}
                </>
              )}
              {tab === 'locker' && (
                <>
                  <div className="sk-plain" style={{ fontSize: 13, marginBottom: 10 }}>
                    {stars} work order{stars === 1 ? '' : 's'} signed off, all parts together. More unlock more.
                    <br />
                    <i>
                      {LOCKER[kit.who]} {LOCKER[kit.outfit]}
                    </i>
                  </div>
                  <Pick
                    title="Who"
                    items={WHO}
                    value={kit.who}
                    stars={stars}
                    onPick={(id) => {
                      const who = WHO.find((w) => w.id === id)
                      if (who) {
                        setKit({ ...kit, who: who.id })
                      }
                    }}
                  />
                  <Pick
                    title="Outfit"
                    items={OUTFITS.map((o) => ({ ...o, dots: [o.top, o.pants, o.shoes] }))}
                    value={kit.outfit}
                    stars={stars}
                    onPick={(outfit) => setKit({ ...kit, outfit })}
                  />
                  <Pick
                    title="Deck"
                    items={DECKS}
                    value={kit.deck}
                    stars={stars}
                    onPick={(deck) => setKit({ ...kit, deck })}
                  />
                  <Pick
                    title="Wheels"
                    items={WHEELS.map((w) => ({ ...w, dots: [w.color] }))}
                    value={kit.wheels}
                    stars={stars}
                    onPick={(wheels) => setKit({ ...kit, wheels })}
                  />
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {phase === 'over' && result && (
        <div className="sk-title over">
          <div className="sk-left sk-over">
            {result.passed === null ? (
              <>
                <div className="big">{num(result.score)}</div>
                <div className="rank">
                  {result.record && <Icon n="trophy" size={38} always />}
                  {result.record ? 'New shop record' : `Shop record ${num(result.best)}`}
                </div>
              </>
            ) : (
              <>
                <div className="big">{result.passed}</div>
                <div className="rank">calls passed before the scrap bin{result.record ? '. Your best yet' : ''}</div>
              </>
            )}
            <div className="sk-stripes" />
            <div>Best combo {num(result.combo)}</div>
            <div className="text sk-plain">{result.text}</div>
            {unlocks}
            {!result.record && unlocks === false && (words.cheer !== '' || kept.joke !== '') && (
              <div className="sk-plain sk-joke">{words.cheer || kept.joke}</div>
            )}
            <div className="sk-row">
              <button
                type="button"
                className="sk-go"
                onClick={() => setPhase(result.passed === null ? 'run' : 'scrap')}
              >
                <Icon n="arrow-counter-clockwise" tone="gold" size={30} />
                Run it back
              </button>
              <button type="button" className="sk-go alt" onClick={() => setPhase('title')}>
                Title
              </button>
            </div>
          </div>
          {result.replay && <div className="sk-rec">{words.replay}</div>}
          <div className="sk-aside">
            <div className="sk-paper sk-plain">
              <b>TRAVELER</b>
              {result.traveler.rows.map(([op, what, n, by]) => (
                <div key={op + what}>
                  <i>{op}</i>
                  <span>{what}</span>
                  <span>{n}</span>
                  <em>{by}</em>
                </div>
              ))}
              <p>Inspector: {result.traveler.note}</p>
            </div>
            <div className="sk-snaps">
              {result.photos.map((p) => (
                <div className="sk-snap" key={p.url}>
                  <img src={p.url} alt="" />
                  <span>{p.caption}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
