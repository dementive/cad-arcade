// The heads-up display: score, combo, goals, the title and results screens and the locker.

import { forwardRef, useImperativeHandle, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Icon } from '../../core/icons'
import { pick, pickFor, type Talk } from '../../core/shoptalk'
import { type Controls, say } from './controls'
import type { Phase, Result } from './index'
import { type Goal, openTier, TIERS } from './goals'
import type { Stop } from './orders'
import type { Park } from './park'
import { type Scrap, WORD_LOST } from './scrap'
import type { Event, Sim } from './sim'
import { SPECIALS, TRICK_BOOK } from './tricks'
import { DECKS, type Kit, OUTFITS, WHEELS, WHO } from './wardrobe'
import {
  ARRIVALS,
  bailed,
  inspectorAsks,
  LOCKER,
  ORDER_NOTES,
  praise,
  QUALITY_GOOD,
  QUALITY_POOR,
  REPLAYS,
  SECRET,
  TITLES,
  wentOut,
} from './words'
import './skate.css'

export interface HudHandle {
  frame(sim: Sim, left: number | null, scrap: Scrap | null, intro: boolean, stop?: Stop): void
  event(e: Event, sim: Sim): void
  toast(text: string, kind?: string): void
  photo(url: string, caption: string): void
  toggleGoals(open?: boolean): void
}

const many = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`
const num = (n: number) => Math.round(n).toLocaleString('en-US')
/** Restart a CSS animation. */
const again = (el: HTMLElement, name: string) => {
  el.classList.remove(name)
  void el.offsetWidth
  el.classList.add(name)
}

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
  resume: () => void
  again: () => void
}

export const Hud = forwardRef<HudHandle, Props>(
  (
    {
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
      resume,
      again: restart,
    },
    ref,
  ) => {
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
    const toasts = useRef<HTMLDivElement>(null)
    const how = useRef<HTMLDivElement>(null)
    const big = useRef<HTMLDivElement>(null)
    const air = useRef<HTMLDivElement>(null)
    const flash = useRef<HTMLDivElement>(null)
    const snap = useRef<HTMLDivElement>(null)
    const call = useRef<HTMLDivElement>(null)
    const play = useRef<HTMLDivElement>(null)
    const order = useRef<HTMLDivElement>(null)
    const intro = useRef<HTMLDivElement>(null)
    const shown = useRef({ score: 0, line: '', hold: 0, call: '', next: '' })
    const [showGoals, setShowGoals] = useState(false)

    const toast = (text: string, kind = '') => {
      const el = document.createElement('b')
      el.textContent = text
      el.className = kind
      toasts.current?.append(el)
      setTimeout(() => el.remove(), kind === 'spot' ? 4200 : 2300)
      while (toasts.current && toasts.current.children.length > 3) toasts.current.firstChild?.remove()
    }
    const put = (box: HTMLDivElement, text: string, kind: string, time: number) => {
      const el = document.createElement('b')
      el.textContent = text
      el.className = kind
      box.replaceChildren(el)
      setTimeout(() => el.remove(), time)
    }

    useImperativeHandle(ref, () => ({
      toast,
      toggleGoals: (open) => setShowGoals((s) => open ?? !s),
      photo(url, caption) {
        again(flash.current!, 'go')
        const card = document.createElement('div')
        card.className = 'sk-snap'
        const img = new Image()
        img.src = url
        const text = document.createElement('span')
        text.textContent = caption
        card.append(img, text)
        snap.current!.replaceChildren(card)
        setTimeout(() => card.remove(), 3000)
      },
      event(e, sim) {
        if (e.type === 'bail') {
          toast(`${bailed(e.why, talk)}!`, 'bad')
          shown.current.hold = 0
        } else if (e.type === 'out') toast(wentOut(talk), 'bad')
        else if (e.type === 'secret') toast(pick(SECRET), 'unlock')
        else if (e.type === 'letter') {
          const says = sim.park.letters.find((l) => l.char === e.char)?.says
          if (says) toast(`${e.char}: ${says}.`, 'spot')
        } else if (e.type === 'special') toast(say('Special ready: air + J or K', controls.device), 'goal')
        else if (e.type === 'gap') toast(e.gap.name, 'gap')
        else if (e.type === 'act') put(big.current!, SPECIALS[e.id].name, '', 1500)
        else if (e.type === 'quality')
          put(how.current!, pick(e.good ? QUALITY_GOOD : QUALITY_POOR), e.good ? 'good' : 'bad', 1000)
        else if (e.type === 'bank') {
          shown.current.hold = 1.5
          const names = e.text.split(' + ')
          line.current!.textContent =
            names.length > 7 ? `${names.slice(-7).join(' + ')} and ${names.length - 7} more` : e.text
          const total = document.createElement('i')
          total.textContent = num(e.points)
          math.current!.replaceChildren(total)
          combo.current!.dataset.state = 'bank'
          const said = praise(e.points, talk)
          if (said) toast(said, 'goal')
        } else if (e.type === 'trick') again(math.current!, 'hit')
      },
      frame(sim, left, scrap, flying, stop) {
        const s = shown.current
        play.current!.style.opacity = flying ? '0' : '1'
        intro.current!.style.opacity = flying ? '1' : '0'
        s.score += (sim.score - s.score) * 0.18
        if (Math.abs(sim.score - s.score) < 6) s.score = sim.score
        score.current!.textContent = num(s.score)
        clock.current!.style.display = left === null ? 'none' : ''
        if (left !== null)
          clock.current!.textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`
        clock.current!.dataset.low = String(left !== null && left < 11)
        ;[...letters.current!.children].forEach((c, i) => c.classList.toggle('got', sim.letters[i]))
        special.current!.style.setProperty('--v', String(sim.hot > 0 ? sim.hot / sim.hotFor : sim.special))
        special.current!.dataset.full = String(sim.hot > 0)
        if (sim.tricks.length) {
          const names = sim.comboNames
          const text = `${names.length > 6 ? '... ' : ''}${names.slice(-6).join(' + ')}`
          if (text !== s.line) line.current!.textContent = s.line = text
          const mult = document.createElement('u')
          mult.textContent = ` ×${sim.comboMult}`
          math.current!.replaceChildren(num(sim.comboBase), mult)
          combo.current!.dataset.state = 'live'
          s.hold = 0
        } else {
          s.line = ''
          if (s.hold > 0) s.hold -= 1 / 60
          else combo.current!.dataset.state = sim.mode === 'bail' && sim.bailTime < 0.8 ? 'lost' : ''
        }
        const next = stop ? `${stop.name}|${stop.how}` : ''
        if (next !== s.next) {
          s.next = next
          order.current!.dataset.on = String(!!stop)
          if (stop) {
            const [head, work, how] = order.current!.children
            head.textContent = `Next: ${stop.name}`
            work.textContent = stop.work
            how.textContent = stop.how
            again(order.current!, 'new')
          }
        }
        const wobbling = sim.mode === 'grind' || sim.manual
        balance.current!.style.opacity = wobbling ? '1' : '0'
        if (wobbling) {
          needle.current!.style.transform = `rotate(${sim.balance * 52}deg)`
          balance.current!.dataset.bad = String(Math.abs(sim.balance) > 0.6)
        }
        const high = sim.mode === 'air' ? sim.p.z - Math.min(sim.airFrom, sim.lipZ) : 0
        air.current!.style.opacity = high > 5 ? '1' : '0'
        if (high > 5) air.current!.firstChild!.textContent = `${sim.park.mm(high)} mm`
        if (scrap) {
          const key = `${scrap.call.text}${scrap.verdict}${scrap.lost}${Math.ceil(scrap.left)}`
          if (key !== s.call) {
            s.call = key
            const [head, text, foot, word1] = call.current!.children
            head.textContent = scrap.verdict
              ? `${scrap.passed} passed`
              : `${inspectorAsks(scrap.passed + scrap.lost)}. ${Math.max(0, Math.ceil(scrap.left))} s`
            text.textContent = scrap.verdict || scrap.call.text
            foot.textContent = scrap.verdict ? scrap.remark : say(scrap.call.how, controls.device)
            ;[...word1.children].forEach((c, i) => c.classList.toggle('got', i < scrap.lost))
          }
        }
      },
    }))

    const words = useMemo(
      () => ({ title: pickFor(TITLES, talk), arrive: pickFor(ARRIVALS, talk), replay: pick(REPLAYS) }),
      [talk, phase],
    )
    const playing = phase === 'run' || phase === 'free' || phase === 'scrap'
    const tier = openTier(goals, done)
    const next = goals.filter((g) => g.tier <= tier && !done.has(g.id)).slice(0, 6)
    const buttons = (
      <div className="sk-row">
        <button type="button" className="sk-go" onClick={() => setPhase('run')}>
          <Icon n="timer" tone="gold" size={30} />
          {phase === 'over' ? 'Run it back' : '2-minute run'}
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
        <div ref={flash} className="sk-flash" />
        <div className="sk-play" ref={play} style={{ visibility: playing ? 'visible' : 'hidden' }}>
          <div className="sk-score">
            <b ref={score}>0</b>
            <div className="sk-special" ref={special}>
              <span>SPECIAL</span>
            </div>
            <div className="sk-letters" ref={letters}>
              {[...word].map((c, i) => (
                <i key={i}>{c}</i>
              ))}
            </div>
          </div>
          <div className="sk-order sk-card" ref={order}>
            <b />
            <small className="sk-plain" />
            <span className="sk-plain" />
          </div>
          <div className="sk-clock" ref={clock} />
          {phase === 'scrap' && (
            <div className="sk-call sk-card" ref={call}>
              <small className="sk-plain" />
              <b />
              <small className="sk-plain" />
              <div className="sk-lost">
                {[...WORD_LOST].map((c, i) => (
                  <i key={i}>{c}</i>
                ))}
              </div>
            </div>
          )}
          <div className="sk-goals sk-card" data-open={showGoals}>
            <h3>Work order: {TIERS[tier]}</h3>
            <ul className="sk-list sk-plain">
              {next.map((g) => (
                <li key={g.id}>{g.text}</li>
              ))}
              {!next.length && <li className="done">All signed off</li>}
            </ul>
            <small className="sk-plain">
              {keys('Tab shows this. Esc pauses.')}
              {device === 'keys' && ' R restart, N band, H ghost, P 1999'}
            </small>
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
          <div className="sk-air" ref={air}>
            <b />
            <small className="sk-plain">above the lip</small>
          </div>
          <div className="sk-how" ref={how} />
          <div className="sk-combo" ref={combo}>
            <div className="line" ref={line} />
            <div className="math" ref={math} />
          </div>
          <div className="sk-toasts" ref={toasts} style={{ top: phase === 'scrap' ? 226 : 92 }} />
          <div className="sk-big" ref={big} />
          <div className="sk-photo" ref={snap} />
        </div>
        {paused && (
          <div className="sk-pause">
            <h2>Paused</h2>
            <div className="sk-row">
              <button type="button" className="sk-go" onClick={resume}>
                Carry on
              </button>
              <button type="button" className="sk-go alt" onClick={restart}>
                Start over
              </button>
              <button type="button" className="sk-go third" onClick={() => setPhase('title')}>
                Quit to title
              </button>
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
                {KEYS.map(([k, t]) => (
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
                  TIERS.map((title, i) => (
                    <div key={title}>
                      <h3>
                        {title} {i > tier && <small>opens after three {TIERS[i - 1]} orders</small>}
                      </h3>
                      <ul className="sk-list sk-plain">
                        {goals
                          .filter((g) => g.tier === i && i <= tier)
                          .map((g) => (
                            <li key={g.id} className={done.has(g.id) ? 'done' : ''}>
                              {done.has(g.id) && <Icon n="check-fat" tone="#12b5a6" size={20} className="on-paper" />}
                              {g.text}
                              <small>{ORDER_NOTES[g.id]}</small>
                            </li>
                          ))}
                      </ul>
                    </div>
                  ))}
                {tab === 'tricks' &&
                  TRICK_BOOK.map((b) => (
                    <div key={b.title}>
                      <h3>{b.title}</h3>
                      <dl className="sk-book sk-plain">
                        {b.rows.map(([t, k]) => [<dt key={t}>{t}</dt>, <dd key={`${t}k`}>{keys(k)}</dd>])}
                      </dl>
                    </div>
                  ))}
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
                      onPick={(id) => setKit({ ...kit, who: id as Kit['who'] })}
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
              <div className="sk-plain" style={{ fontSize: 15 }}>
                {result.letters} of 7 letters, {many(result.gaps, 'gap')}, {many(result.perfects, 'perfect landing')},{' '}
                {many(result.fresh, 'new work order')}
              </div>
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
              {buttons}
              <div className="sk-row">
                <button
                  type="button"
                  className="sk-go alt"
                  style={{ fontSize: 17, padding: '10px 16px 11px' }}
                  onClick={() => setPhase('title')}
                >
                  Orders, tricks, locker
                </button>
              </div>
            </div>
            {result.replay && <div className="sk-rec">{words.replay}</div>}
            <div className="sk-snaps">
              {result.photos.map((p) => (
                <div className="sk-snap" key={p.url}>
                  <img src={p.url} alt="" />
                  <span>{p.caption}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    )
  },
)
