import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Vector3 } from 'three'
import { Icon, Sky } from '../../../../core/icons'
import { TOUCH } from '../../../../core/Touch'
import { Choice, Tile } from '../../ui/dock'
import { Messages } from '../../ui/talk'
import { FORECAST } from '../../sky/forecast'
import type { Kind } from '../../sky/weather'
import type { Build } from './index'
import { clock } from './matter'
import { KINDS } from './pieces'
import { GROUP_NAMES, GROUPS, PACKS, PASS, rankOf, RANKS, RULES, TRAITS, type Trait } from './rules'
import { ROOFS, TOPS, WALLS } from './style'
import './build.css'

/** What lies over the picture: the pieces, the bar, the numbers. */

const TABS: Array<[string, Array<string>]> = [
  ['Homes', ['house', 'manor', 'cabin', 'farm', 'inn', 'hanging']],
  ['Work', ['smithy', 'sawmill', 'mill', 'bakery', 'brewery', 'tannery']],
  ['Town', ['market', 'hall', 'chapel', 'well', 'bath', 'monument', 'tower', 'observatory']],
  ['Water', ['harbor', 'fisher', 'lighthouse', 'pond']],
  ['Green', ['oak', 'garden', 'orchard', 'field', 'terrace']],
]
const HOUSEY = [
  'house',
  'manor',
  'cabin',
  'farm',
  'inn',
  'hanging',
  'ledge',
  'bakery',
  'brewery',
  'sawmill',
  'smithy',
  'fisher',
  'harbor',
  'hall',
  'chapel',
  'tannery',
]
const LINES: Array<[string, string, string]> = [
  ['path', 'Path', 'P'],
  ['wall', 'Wall', ''],
  ['fence', 'Fence', ''],
  ['hedge', 'Hedge', ''],
]
const _v = new Vector3()
const touch = TOUCH

export const Display = ({ g }: { g: Build }) => {
  // 'use no memo': reads the live game while drawing.
  'use no memo'
  g.use()
  const marks = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const sum = useRef<HTMLSpanElement>(null)
  const foot = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const [tab, setTab] = useState(0)
  const [hover, setHover] = useState<string | null>(null)
  const [sky, setSky] = useState(false)
  const [sure, setSure] = useState(false)
  const shown = useRef(g.round.score)

  // Everything that moves with the picture is moved by hand: nothing is drawn anew for it.
  useEffect(() => {
    const put = (el: HTMLElement, x: number, y: number, s = 1) => {
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${s.toFixed(3)})`
    }
    g.onFrame = () => {
      const box = marks.current
      if (!box) return
      const { hands } = g
      const kids = box.children as unknown as Array<HTMLElement>
      let n = 0
      const next = (cls: string, text: string) => {
        const el = kids[n++]
        if (!el) return null
        if (el.className !== cls) el.className = cls
        if (el.textContent !== text) el.textContent = text
        return el
      }
      for (const k of hands.knobs) {
        const el = next(`bk ${k.id[0]}${k.on ? ' on' : ''}`, '')
        if (el) put(el, k.sx, k.sy)
      }
      // What it would bring, from where.
      const { ghost } = hands
      const me = ghost ?? (hands.growing ? g.town.items.get(hands.growing) : null)
      if (g.scored && me && g.offer.length) {
        for (const p of g.offer) {
          if (p.from < 0 && !p.why) continue
          const [x, y, ok] = hands.screen(_v.set(p.x, p.y, p.z))
          if (!ok) continue
          const own = Math.hypot(p.x - me.x, p.y - me.y) < 0.6
          if (own) continue
          const el = next(
            `bn ${p.v > 0 ? 'good' : 'bad'}`,
            `${p.v > 0 ? '+' : '−'}${Math.abs(p.v)}${p.from < 0 ? ` ${p.why}` : ''}`,
          )
          if (el) put(el, x, y)
        }
        const own = g.offer.filter((p) => p.from < 0 && p.why && Math.hypot(p.x - me.x, p.y - me.y) < 0.6)
        const [x0, y0] = hands.screen(_v.set(me.x, me.y, me.z + 2.6 + me.h * 0.8))
        // Never behind the bar on top.
        const [x, y] = [
          Math.max(40, Math.min(window.innerWidth - 40, x0)),
          Math.max((own.length ? 100 + own.length * 28 : 80) + (touch ? (window.innerHeight < 500 ? 50 : 110) : 0), y0),
        ]
        for (const [i, p] of own.entries()) {
          const el = next(`bn ${p.v > 0 ? 'good' : 'bad'}`, `${p.v > 0 ? '+' : '−'}${Math.abs(p.v)} ${p.why}`)
          if (el) put(el, x, y - 40 - i * 28)
        }
        const el = next(
          `bw ${g.worth > 0 ? 'good' : 'bad'}`,
          `${g.worth > 0 ? '+' : g.worth < 0 ? '−' : ''}${Math.abs(g.worth)}`,
        )
        if (el) put(el, x, y)
      }
      if (hands.why && (ghost || hands.busy)) {
        const el = next('bx', hands.why)
        if (el) put(el, hands.px, hands.py + 34)
      } else if (g.say && clock.value - g.saidAt < 1.4) {
        const el = next('bx', g.say)
        if (el) put(el, hands.px, hands.py + 34)
      }
      const to = hands.toward
      if (to) {
        const el = next('ba', '')
        const [w, h] = [window.innerWidth / 2, (window.innerHeight - 310) / 2]
        const k =
          Math.min((w - 70) / Math.max(0.01, Math.abs(to[0])), (h - 20) / Math.max(0.01, Math.abs(to[1]))) +
          6 * Math.sin(clock.value * 5)
        if (el)
          el.style.transform = `translate(${(w + to[0] * k).toFixed(1)}px, ${(h + 75 + to[1] * k).toFixed(1)}px) translate(-50%, -50%) rotate(${Math.atan2(to[1], to[0]).toFixed(3)}rad)`
      }
      // On their way up to the bar.
      const goal = bar.current?.getBoundingClientRect()
      for (let i = g.flying.length - 1; i >= 0; i--) {
        const f = g.flying[i]!
        const t = clock.value - f.at
        if (t > (f.big ? 1.3 : 0.85)) {
          g.flying.splice(i, 1)
          continue
        }
        if (t < 0) continue
        const [x, y, ok] = hands.screen(_v.set(f.x, f.y, f.z))
        if (!ok) continue
        const el = next(
          `${f.big ? 'bw' : 'bn'} fly ${f.v > 0 ? 'good' : 'bad'}`,
          `${f.v > 0 ? '+' : f.v < 0 ? '−' : ''}${Math.abs(f.v)}`,
        )
        if (!el) continue
        if (f.big) {
          put(el, x, y - t * 34, 1 + 0.5 * Math.exp(-t * 9))
          el.style.opacity = String(Math.min(1, (1.3 - t) * 3))
          continue
        }
        const k = Math.max(0, (t - 0.25) / 0.6)
        const e = k * k
        put(
          el,
          x + ((goal ? goal.left + goal.width / 2 : x) - x) * e,
          y - 12 * Math.min(1, t * 6) + ((goal ? goal.top + 10 : y) - y) * e,
          1 - 0.4 * e,
        )
        el.style.opacity = '1'
      }
      for (let i = 0; i < kids.length; i++) {
        const on = i < n
        const el = kids[i]!
        if (!on) {
          if (el.className) {
            el.className = ''
            el.textContent = ''
          }
        } else if (!el.classList.contains('fly') && el.style.opacity !== '1') el.style.opacity = '1'
      }
      const m = menu.current
      const c = hands.chosen !== null ? g.town.items.get(hands.chosen) : null
      if (m && c) {
        const [x, y] = hands.screen(_v.set(c.x, c.y, c.z + 1.2 + c.h))
        m.style.transform = `translate(${Math.max(170, Math.min(window.innerWidth - 170, x)).toFixed(0)}px, ${Math.max(touch ? (window.innerHeight < 500 ? 126 : 176) : 70, Math.min(window.innerHeight - 190, y - 74)).toFixed(0)}px) translate(-50%, -50%)`
      }
      // The bar counts up behind them.
      const r = g.round
      if (Math.abs(shown.current - r.score) > 0.05) shown.current += (r.score - shown.current) * 0.12
      else shown.current = r.score
      if (sum.current) {
        const t = String(Math.round(shown.current))
        if (sum.current.textContent !== t) sum.current.textContent = t
      }
      const fill = bar.current?.firstElementChild as HTMLElement | undefined
      if (fill)
        fill.style.transform = `scaleX(${Math.max(0, Math.min(1, (shown.current - r.from) / Math.max(1, r.goal - r.from))).toFixed(4)})`
    }
    return () => {
      g.onFrame = undefined
    }
  }, [g])

  const { round, tool, scored, icons, hands } = g
  const pic = (id: string, size = 44) => {
    const u = icons.of(id)
    return u ? (
      <img src={u} width={size} height={size} alt="" draggable={false} />
    ) : (
      <span style={{ width: size, height: size, display: 'inline-block' }} />
    )
  }
  const about = hover ?? (RULES[tool] ? tool : null)
  const chosen = hands.chosen !== null ? g.town.items.get(hands.chosen) : undefined
  /** Floors of what is in hand: now, most, fewest. */
  const tall = ((k) => (k && k.h[1] < k.h[2] ? ([hands.floors || k.h[0], k.h[2], k.h[1]] as const) : null))(KINDS[tool])
  const cycle = <T extends string>(list: ReadonlyArray<T>, now: T) => list[(list.indexOf(now) + 1) % list.length]!

  /** Packs that are done with. */
  const filled = Math.min(PASS, round.offer ? round.packs : round.packs - 1)
  // One line at a time, until it is done once.
  const knows = (k: string) => g.learned.has(k)
  const n = g.town.items.size
  const hint = !scored
    ? !knows('free') && (!tool || tool === 'house')
      ? touch
        ? 'Drag to aim, lift to build'
        : 'Press and pull: a house grows'
      : !knows('floors') && !touch
        ? 'Floors: [↑] [↓] or the wheel, while you pull'
        : !knows('knob') && n > 1
          ? touch
            ? 'Tap a house: the dots change it'
            : 'Point at a house: the dots change it, the middle carries it'
          : !knows('path') && n > 2
            ? 'Draw a path to a door, or right through a house'
            : null
    : round.offer && !round.packs
      ? 'Pick who comes first'
      : !round.packs
        ? null
        : !knows('place')
          ? 'The numbers say what a place is worth'
          : !knows('turn')
            ? n > 2
              ? touch
                ? 'Turn it with the turn button'
                : 'Turn: [Q] and [E], or the right button'
              : null
            : !knows('floors') && tool === 'house' && !touch
              ? 'Pull for a longer house, [↑] [↓] for floors'
              : !knows('path') && round.packs > 1 && n > 6
                ? 'Draw a path to a door: +1'
                : null
  // One hint at a time, above the cards: asked for while it is the thing to learn, gone when it is not.
  const asked = useRef<string | null>(null)
  useEffect(() => {
    const say = g.ended ? null : hint
    if (asked.current && asked.current !== say) g.talk.done(asked.current)
    asked.current = say
    if (say) g.talk.ask(say)
  })
  // The cards are as high as they are: the hint stands right above them.
  useEffect(() => {
    const f = foot.current
    const r = root.current
    if (!f || !r) return
    const set = () => r.style.setProperty('--hint-at', `${Math.round(f.getBoundingClientRect().height) + 28}px`)
    set()
    const o = new ResizeObserver(set)
    o.observe(f)
    return () => o.disconnect()
  }, [g.ended, g.bare])
  if (g.bare)
    return (
      <div className="build">
        <div className="bmarks" ref={marks} />
        <p className="notice bback">H brings everything back</p>
      </div>
    )
  return (
    <div className="build" ref={root}>
      <Messages talk={g.talk} game="city-build" />
      <div className="bmarks" ref={marks}>
        {Array.from({ length: 64 }, (_, i) => (
          <i key={i} />
        ))}
      </div>

      <div className="bleft">
        <Choice
          label="How to play"
          of={[
            ['round', 'Round'],
            ['free', 'Free'],
          ]}
          now={scored ? 'round' : 'free'}
          pick={(m) => g.mode(m === 'round')}
        />
        {scored && round.packs > 0 && (
          <div className="bscore">
            <div className="bbar" ref={bar}>
              <i />
            </div>
            <b title={`Goal ${round.goal}`}>
              <span ref={sum}>{Math.round(shown.current)}</span>
              <small>/{round.goal}</small>
            </b>
            <span
              className="bpass"
              data-ok={round.passed}
              title={
                round.passed ? 'Passed. From here on it is for the record' : 'Packs until this part passes inspection'
              }
            >
              {round.passed ? 'Passed' : `Pack ${filled}/${PASS}`}
            </span>
          </div>
        )}
      </div>
      <div className="tools">
        <button
          className="round"
          aria-label="Undo (Z)"
          data-tip="Undo (Z)"
          disabled={!g.canUndo}
          onClick={() => g.undo()}
        >
          <Icon n="arrow-counter-clockwise" tone="white" size={24} />
        </button>
        {!scored && g.canRedo && (
          <button
            className="round"
            aria-label="Redo (Shift+Cmd+Z)"
            data-tip="Redo (Shift+Cmd+Z)"
            onClick={() => g.redo()}
          >
            <Icon n="arrow-clockwise" tone="white" size={24} />
          </button>
        )}
        {scored && round.packs > 0 && !g.ended && (
          <button
            className={sure ? 'round bsure' : 'round'}
            aria-label="A new round"
            data-tip={sure ? undefined : 'A new round'}
            onClick={() => {
              if (sure) {
                setSure(false)
                g.again()
              } else {
                setSure(true)
                window.setTimeout(() => setSure(false), 2200)
              }
            }}
          >
            {sure ? 'Start over?' : <Icon n="arrows-clockwise" tone="white" size={24} />}
          </button>
        )}
        <button className="round only-touch" aria-label="Turn it" onClick={() => g.hands.rotate(Math.PI / 6)}>
          <Icon n="arrow-clockwise" tone="gold" size={24} />
        </button>
        {tall && (
          <button
            className="round only-touch"
            aria-label="More floors"
            onClick={() => g.hands.taller(tall[0] >= tall[1] ? tall[2] - tall[1] : 1)}
          >
            <Icon n="stack" tone="green" size={24} />
          </button>
        )}
        <button
          className="round"
          aria-label="The whole town (C)"
          data-tip="The whole town (C)"
          onClick={() => g.home()}
        >
          <Icon n="corners-out" tone="sky" size={24} />
        </button>
        <button
          className="round only-mouse"
          aria-label="Sun and weather"
          data-tip="Sun and weather"
          data-on={sky}
          onClick={() => setSky(!sky)}
        >
          <Icon n="cloud-sun" tone="gold" size={24} />
        </button>
        <button
          className="round only-mouse"
          aria-label="Nothing but the town (H)"
          data-tip="Nothing but the town (H)"
          onClick={() => {
            g.photo(true)
          }}
        >
          <Icon n="camera" tone="violet" size={24} />
        </button>
      </div>
      {sky && <Air g={g} />}

      {chosen && (
        <div className="bmenu" ref={menu} key={chosen.id}>
          {HOUSEY.includes(chosen.kind) && (
            <>
              <button
                aria-label="Walls"
                data-tip="Walls"
                onClick={() => g.alter(chosen.id, { wall: cycle(WALLS, chosen.look.wall) })}
              >
                <Icon n="wall" tone="orange" size={24} />
              </button>
              <button
                aria-label="Roof"
                data-tip="Roof"
                onClick={() => g.alter(chosen.id, { roof: cycle(ROOFS, chosen.look.roof) })}
              >
                <Icon n="house-simple" tone="rose" size={24} />
              </button>
              <button
                aria-label="What lies on it"
                data-tip="What lies on it"
                onClick={() => g.alter(chosen.id, { top: cycle(TOPS, chosen.look.top) })}
              >
                <Icon n="flower-tulip" tone="green" size={24} />
              </button>
              <button
                aria-label="Color"
                data-tip="Color"
                onClick={() =>
                  g.alter(chosen.id, { tint: (chosen.look.tint + 1) % 10, hue: (chosen.look.hue + 1) % 35 })
                }
              >
                <Icon n="palette" tone="violet" size={24} />
              </button>
            </>
          )}
          <button
            aria-label="Another one"
            data-tip="Another one"
            onClick={() => g.alter(chosen.id, {}, { seed: (chosen.seed * 5.3 + 0.17) % 1 })}
          >
            <Icon n="dice-five" tone="sky" size={24} />
          </button>
          {!scored && (
            <>
              <button aria-label="One more like it" data-tip="One more like it" onClick={() => g.copy(chosen)}>
                <Icon n="copy" tone="steel" size={24} />
              </button>
              <button aria-label="Away with it (X)" data-tip="Away with it (X)" onClick={() => g.away(chosen.id)}>
                <Icon n="trash" tone="rose" size={24} />
              </button>
            </>
          )}
        </div>
      )}

      {!g.ended && (
        <div className="bfoot" ref={foot}>
          {scored && about && !round.offer && <Likes id={about} pic={pic} />}
          {round.offer && scored ? (
            <div className="boffer">
              {g.cheer && (
                <div className="bcheer">
                  <strong>Passed inspection</strong>
                  <button onClick={() => void g.onward()}>Next part</button>
                  <span>or stay, for the record</span>
                </div>
              )}
              {round.offer.map((id, i) => {
                const p = PACKS.find((q) => q.id === id)!
                return (
                  <button key={id} onClick={() => g.choose(id)}>
                    <b>
                      <kbd>{i + 1}</kbd>
                      {p.name}
                    </b>
                    <span>
                      {p.gives.map(([k, n]) => (
                        <span key={k} className="bgive" title={KINDS[k]!.name}>
                          {pic(k, p.gives.length > 3 ? 56 : 68)}
                          {n > 1 && <i>{n}</i>}
                        </span>
                      ))}
                    </span>
                  </button>
                )
              })}
            </div>
          ) : null}
          <div className="bdeck">
            {!scored && (
              <div className="btabs">
                {TABS.map(([name], i) => (
                  <button
                    key={name}
                    data-on={tab === i}
                    onClick={() => {
                      setTab(i)
                      const k = TABS[i]![1][0]!
                      if (!TABS[i]![1].includes(tool)) g.pick(k)
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
            <div className="bcards">
              {scored
                ? round.deck.map(([k, n], i) => (
                    <button
                      key={k}
                      className="bcard"
                      data-on={tool === k}
                      aria-label={KINDS[k]!.name}
                      onClick={() => {
                        if (tool !== k || touch) g.pick(k)
                      }}
                      onPointerEnter={() => setHover(k)}
                      onPointerLeave={() => setHover(null)}
                    >
                      {pic(k, 66)}
                      <i>{n}</i>
                      {i < 9 && <kbd>{i + 1}</kbd>}
                    </button>
                  ))
                : TABS[tab]![1].map((k) => (
                    <button
                      key={k}
                      className="bcard"
                      data-on={tool === k}
                      aria-label={KINDS[k]!.name}
                      onClick={() => g.pick(k)}
                      onPointerEnter={() => setHover(k)}
                      onPointerLeave={() => setHover(null)}
                    >
                      {pic(k, 66)}
                      {hover === k && <em>{KINDS[k]!.name}</em>}
                    </button>
                  ))}
              <span className="bgap" />
              {LINES.map(([k, name, key]) => (
                <button
                  key={k}
                  className="bcard small"
                  data-on={tool === k}
                  aria-label={name}
                  onClick={() => g.pick(k)}
                  onPointerEnter={() => setHover(k)}
                  onPointerLeave={() => setHover(null)}
                >
                  {pic(k, 46)}
                  {hover === k && <em>{name}</em>}
                  {key && <kbd>{key}</kbd>}
                </button>
              ))}
              <button
                className="bcard small"
                data-on={tool === 'erase'}
                aria-label={scored ? 'Take away paths and walls' : 'Eraser'}
                onClick={() => g.pick('erase')}
                onPointerEnter={() => setHover('erase')}
                onPointerLeave={() => setHover(null)}
              >
                <Icon n="eraser" tone="rose" size={24} />
                {hover === 'erase' && <em>{scored ? 'Paths away' : 'Away with it'}</em>}
              </button>
            </div>
          </div>
        </div>
      )}

      {g.ended && (
        <div className="bend">
          <em>{RANKS[rankOf(round.packs)]}</em>
          <strong>{round.score}</strong>
          <p>{g.record && round.score > 0 ? 'Best on this part' : g.best ? `Best ${g.best}` : ''}</p>
          <p>{round.passed ? 'Passed inspection' : `${g.endedWhy || 'Out of pieces'}. Rework: ${filled} of ${PASS}`}</p>
          <div>
            {round.passed && (
              <button className="main" onClick={() => void g.onward()}>
                Next part
              </button>
            )}
            <button className={round.passed ? '' : 'main'} onClick={() => g.again()}>
              <Icon n="arrows-clockwise" tone="white" size={24} />
              Again <kbd>↵</kbd>
            </button>
            <button onClick={() => g.keep()}>Keep building</button>
            <button
              className="only-mouse"
              onClick={() => {
                g.photo(true)
              }}
            >
              <Icon n="camera" tone="violet" size={24} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Who it likes and who it does not, in pictures. */
const Likes = ({ id, pic }: { id: string; pic: (id: string, size?: number) => ReactNode }) => {
  const r = RULES[id]
  if (!r) return null
  const list = Object.entries(r.with).sort((a, b) => b[1]! - a[1]!) as Array<[string, number]>
  return (
    <div className="blikes">
      <b>{KINDS[id]!.name}</b>
      <span>{r.says}</span>
      <div>
        {Object.entries(r.site ?? {}).map(([t, v]) => (
          <i key={t} className="good" title={TRAITS[t as Trait][0]}>
            <Icon n={TRAITS[t as Trait][1]} size={22} />+{v}
          </i>
        ))}
        {list.map(([k, v]) => (
          <i key={k} className={v > 0 ? 'good' : 'bad'} title={GROUP_NAMES[k] ?? KINDS[k]?.name}>
            {GROUPS[k] ? (
              <s className="grp">
                {GROUPS[k].slice(0, 2).map((q) => (
                  <span key={q}>{pic(q, 22)}</span>
                ))}
              </s>
            ) : (
              pic(k, 26)
            )}
            {v > 0 ? '+' : '−'}
            {Math.abs(v)}
          </i>
        ))}
      </div>
    </div>
  )
}

const SKIES: Array<[Kind | null, string]> = [
  ['clear', 'Clear'],
  ['fair', 'Fair'],
  ['overcast', 'Clouds'],
  ['rain', 'Rain'],
  ['thunder', 'Thunder'],
  ['snow', 'Snow'],
  ['fog', 'Fog'],
  ['rainbow', 'Rainbow'],
  ['aurora', 'Aurora'],
  [null, 'Any'],
]
const Air = ({ g }: { g: Build }) => {
  // 'use no memo': reads the live world while drawing.
  'use no memo'
  const { world } = g.stage
  const [hour, setHour] = useState(world.hour)
  const [run, setRun] = useState(world.playing)
  const [kind, setKind] = useState<Kind | null>(world.air.picked)
  useEffect(() => {
    const id = setInterval(() => setHour(world.hour), 400)
    return () => clearInterval(id)
  }, [world])
  return (
    <section className="tray time bsky" aria-label="Sun and weather">
      <div className="bsun">
        <button
          className="round"
          title={run ? 'Hold the sun' : 'Let the day go on'}
          onClick={() => {
            world.playing = !run
            setRun(!run)
          }}
        >
          <Icon n={run ? 'pause' : 'play'} tone="white" move="beat" size={24} />
        </button>
        <input
          type="range"
          min={0}
          max={23.99}
          step={0.02}
          value={hour}
          aria-label="Time of day"
          data-night={hour < 6.2 || hour > 18.9}
          onChange={(e) => {
            const h = Number(e.target.value)
            world.hour = h
            setHour(h)
          }}
        />
      </div>
      <div className="tiles" style={{ gridTemplateColumns: 'repeat(5, 72px)' }}>
        {SKIES.map(([k, name]) => (
          <Tile
            key={name}
            icon={k ? <Sky n={FORECAST[k].sky} size={44} /> : <Icon n="shuffle" tone="gold" size={28} />}
            label={name}
            on={kind === k}
            onClick={() => {
              world.pickWeather(k)
              setKind(k)
            }}
          />
        ))}
      </div>
    </section>
  )
}
