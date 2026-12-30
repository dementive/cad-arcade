import { must } from '../../core/must'
import { PauseButton } from '../../core/Pause'
import { useEffect, useReducer, useRef, useState } from 'react'
import { Icon, type IconName } from '../../core/icons'
import type { Notice } from '../../core/notice'
import { TOUCH } from '../../core/Touch'
import { AGES, CREWS, type Kind, type Role } from './roster'
import type { Team } from './scene'
import { CROWD, LATE, type Sim, type Unit } from './sim'
import { frontOf, type Link } from './Stage'
import { JOB, SLOTS, type TurretId, turretsOf } from './turrets'
import { HINTS } from './words'

/* The panels over a battle: one strip at the top, one bar at the bottom, and the pause screen. Words come from the notice and the hint. */

export interface Bubble {
  id: number
  u: Unit
  text: string
  until: number
}
export interface Result {
  won: boolean
  head: string
  line: string
  time: number
  kills: number
  lost: number
  sum: number
  rung: number
}
export interface Controls {
  hire: (i: number) => boolean
  special: () => boolean
  age: () => boolean
  /** Buys the next slot if this is it, and opens or closes the picker. */
  slot: (i: number) => void
  gun: (i: number) => boolean
  sell: () => boolean
  /** Paints how far this one would reach. */
  wish: (id: TurretId | null) => void
  order: (o: 'attack' | 'hold' | 'back') => void
  front: () => void
  look: (s: number) => void
  pause: () => void
  quit: () => void
  music: () => boolean
}
export const ROLE: Record<Role, { icon: IconName; name: string; beats: string; over: Role }> = {
  cheap: { icon: 'hand-fist', name: 'Quick', beats: 'beats throwers', over: 'ranged' },
  ranged: { icon: 'target', name: 'Thrower', beats: 'beats heavies', over: 'heavy' },
  heavy: { icon: 'hammer', name: 'Heavy', beats: 'beats crowds', over: 'cheap' },
}
/** From this many on shift the limit starts to matter. */
const NEAR = 20
/** Where the camera is, as the stage reports it. */
const camFront = () => {
  const front = window.__arcade?.front
  return typeof front === 'number' ? front : 0
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

const Side = ({ sim, team, of }: { sim: Sim; team: 0 | 1; of: Team }) => {
  'use no memo' // reads the live battle while drawing
  const x = sim.sides[team]
  const f = x.walls / x.wallsMax
  return (
    <div className="shop" data-team={team} data-low={f < 0.3}>
      <b>{of.name}</b>
      <div className="walls">
        <i style={{ width: `${f * 100}%` }} />
        <u style={{ width: `${f * 100}%` }} />
        <span>{Math.ceil(x.walls).toLocaleString('en')}</span>
      </div>
      <div className="pips" title={AGES[x.age]!.name}>
        {AGES.map((a, i) => (
          <i key={a.name} data-on={i <= x.age} />
        ))}
      </div>
    </div>
  )
}

/** The whole lane as one line: who is where. Click it to look there. A little canvas, because fifty dots ten times a second are a lot of page. */
const Strip = ({ link, act, them, you }: { link: Link; act: Controls; them: string; you: string }) => {
  const el = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = must(el.current, 'current')
    const g = must(canvas.getContext('2d'))
    const light = (c: string) => `color-mix(in srgb, ${c} 65%, #fff)`
    const [mine, yours] = [light(you), light(them)]
    const draw = () => {
      const { sim } = link.battle
      const { L } = sim.lane
      const [w, h] = [Math.round(canvas.clientWidth * 2), Math.round(canvas.clientHeight * 2)]
      if (w === 0) {
        return
      }
      if (canvas.width !== w || canvas.height !== h) {
        Object.assign(canvas, { width: w, height: h })
      }
      g.clearRect(0, 0, w, h)
      const x = (s: number) => (s / L) * w
      const view = camFront()
      g.fillStyle = '#ffffff1c'
      g.strokeStyle = link.follow ? '#ffd34d99' : '#ffffff70'
      g.lineWidth = 4
      g.beginPath()
      g.roundRect(x(view) - w * 0.17, 2, w * 0.34, h - 4, 16)
      g.fill()
      g.stroke()
      g.fillStyle = sim.lookout === -1 ? '#ffffff70' : sim.lookout !== 0 ? yours : mine
      g.fillRect(w / 2 - (sim.lookout === -1 ? 2 : 4), 0, sim.lookout === -1 ? 4 : 8, h)
      g.strokeStyle = '#0b0d18'
      g.lineWidth = 3
      for (const u of sim.units) {
        if (u.alive) {
          const [a, b] = [x(u.s), h * (0.5 - u.t * 0.022)]
          g.fillStyle = u.team !== 0 ? yours : mine
          g.beginPath()
          if (u.k.role === 'heavy') {
            g.roundRect(a - 11, b - 11, 22, 22, 6)
          } else if (u.k.role === 'ranged') {
            g.moveTo(a, b - 9)
            g.lineTo(a + 9, b)
            g.lineTo(a, b + 9)
            g.lineTo(a - 9, b)
            g.closePath()
          } else {
            g.arc(a, b, 7, 0, 7)
          }
          g.stroke()
          g.fill()
        }
      }
    }
    draw()
    const id = setInterval(draw, 66)
    return () => clearInterval(id)
  }, [link, them, you])
  return (
    <button
      type="button"
      className="strip"
      aria-label="The lane"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        act.look(((e.clientX - r.left) / r.width) * link.battle.sim.lane.L)
      }}
    >
      <canvas ref={el} />
    </button>
  )
}

/** The slots of your shop that are bought, and the next one. Each is bought once; what is in it can be changed. */
const Slots = ({
  sim,
  faces,
  act,
  open,
  seen,
}: {
  sim: Sim
  faces: Record<string, string>
  act: Controls
  open: number | null
  seen: Set<string>
}) => {
  const x = sim.sides[0]
  return (
    <div className="slots">
      {SLOTS.map((cost, i) => {
        if (i > x.slots.length) {
          return null
        }
        const gun = x.slots[i]
        const have = i < x.slots.length
        const old = !!gun && gun.k.age < x.age
        const mark = `${i}:${x.age}`
        const can = have ? !gun : sim.canSlot(0)
        return (
          <button
            type="button"
            key={i}
            className="tile"
            data-on={open === i}
            data-is={gun ? 'gun' : have ? 'empty' : 'next'}
            data-can={can}
            onPointerEnter={() => old && seen.add(mark)}
            onClick={() => {
              seen.add(mark)
              act.slot(i)
            }}
          >
            <kbd>{i + 6}</kbd>
            {gun ? (
              <img src={faces[gun.k.id]} alt="" />
            ) : (
              <Icon n={have ? 'plus-circle' : 'castle-turret'} tone={have ? 'gold' : 'steel'} size={36} />
            )}
            {!have && <em>${cost}</em>}
            {old && !seen.has(mark) && <u>New</u>}
            <span className="tip">
              <b>{gun ? gun.k.name : have ? 'Pick a turret' : `Turret slot ${i + 1}`}</b>
              {gun ? gun.k.bio : have ? 'An empty slot.' : 'Buy a place for a turret.'}
            </span>
          </button>
        )
      })}
    </div>
  )
}
const WHERE = ['Front corner', 'Back corner', 'The roof']
/** What can go into the slot: the three turrets of the age, and money back for the one that is there. */
const Picker = ({
  sim,
  slot,
  faces,
  act,
}: {
  sim: Sim
  slot: number
  faces: Record<string, string>
  act: Controls
}) => {
  'use no memo' // reads the live battle while drawing
  const x = sim.sides[0]
  const gun = x.slots[slot]
  const [on, setOn] = useState<TurretId | null>(null)
  const list = turretsOf[x.age]!
  const shown = list.find((t) => t.id === on)
  return (
    <div className="picker" data-slot={slot}>
      <header>
        <b>{WHERE[slot]}</b>
        <small>
          {shown
            ? shown.bio
            : gun
              ? `${gun.k.name}. ${gun.k.bio}`
              : TOUCH
                ? 'Tap one to see how far it reaches, again to buy.'
                : 'Pick one. Point at it to see how far it reaches.'}
        </small>
      </header>
      <div>
        {list.map((t, i) => {
          const have = gun?.k.id === t.id
          const cost = sim.gunCost(0, slot, t.id)
          return (
            <button
              type="button"
              key={t.id}
              data-have={have}
              data-can={have || x.money >= cost}
              onClick={() => {
                // A finger has no hover: the first tap shows the reach, the second buys.
                if (TOUCH && on !== t.id) {
                  setOn(t.id)
                  act.wish(t.id)
                } else {
                  act.gun(i)
                }
              }}
              onPointerEnter={() => {
                if (!TOUCH) {
                  setOn(t.id)
                  act.wish(t.id)
                }
              }}
              onPointerLeave={() => {
                if (!TOUCH) {
                  setOn(null)
                  act.wish(gun?.k.id ?? null)
                }
              }}
            >
              <kbd>{'QWE'[i]}</kbd>
              <img src={faces[t.id]} alt="" />
              <b>{t.name}</b>
              <small>
                <Icon n={JOB[t.job].icon} size={20} />
                {t.use}
              </small>
              <em>{have ? 'In place' : `$${cost.toLocaleString('en')}`}</em>
            </button>
          )
        })}
      </div>
      {gun && (
        <button type="button" className="sell" onClick={() => act.sell()}>
          <kbd>X</kbd> Sell the {gun.k.name} for {`$${sim.worth(gun)}`}
        </button>
      )}
    </div>
  )
}

const Worker = ({
  k,
  i,
  sim,
  face,
  act,
  pulse,
  named,
}: {
  k: Kind
  i: number
  sim: Sim
  face: string | undefined
  act: Controls
  pulse: boolean
  named: boolean
}) => {
  'use no memo' // reads the live battle while drawing
  const x = sim.sides[0]
  const why = sim.why(0, i)
  const [no, setNo] = useState(0)
  const cool = x.cool[i]! / k.cool
  return (
    <button
      type="button"
      className="tile worker"
      data-why={why}
      data-pulse={pulse && why === 'ok'}
      data-no={no % 2}
      onClick={() => !act.hire(i) && setNo((n) => n + 1)}
      style={{ '--cool': cool }}
    >
      <kbd>{i + 1}</kbd>
      <Icon n={ROLE[ROLE[k.role].over].icon} tone="gold" size={20} className="beats" />
      <img src={face} alt="" />
      {cool > 0 && <s />}
      {named && <b>{k.name}</b>}
      <em>${k.cost}</em>
      <span className="tip">
        <b>{k.name}</b>
        {k.use}
        <i data-is="beats">
          <Icon n={ROLE[ROLE[k.role].over].icon} tone="gold" size={18} />
          {ROLE[k.role].beats}
        </i>
        <small>{k.bio}</small>
        {x.up.twists.includes(k.id) && (
          <i>
            <Icon n="star" size={18} />
            {k.twist.what}
          </i>
        )}
      </span>
    </button>
  )
}

export const BattleHud = ({
  faces,
  act,
  link,
  note,
  hint,
  bubbles,
  paused,
  over,
  rung,
  slot,
  restart,
  leave,
}: {
  faces: Record<string, string>
  act: Controls
  link: Link
  slot: number | null
  note: Notice | null
  hint: string | null
  bubbles: Array<Bubble>
  paused: boolean
  over: boolean
  rung: number
  restart: () => void
  leave: () => void
}) => {
  'use no memo' // reads the live battle while drawing
  const { sim, teams } = link.battle
  const [, tick] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const id = setInterval(tick, 125)
    return () => clearInterval(id)
  }, [])
  const box = useRef<HTMLDivElement>(null)
  const [music, setMusic] = useState(() => localStorage.getItem('arcade.wars.music') !== '0')
  // Money that jumps when it comes in lumps.
  // The names of the new crew show for a while after each age; the "New" on a turret goes once it has been seen.
  const [mem] = useState(() => ({ last: 0, bump: 0, jumped: 0, born: { age: -1, at: 0 }, seen: new Set<string>() }))
  const me = sim.sides[0]
  if (me.money > mem.last + 6 && sim.time > mem.jumped + 0.8) {
    mem.bump++
    mem.jumped = sim.time
  }
  mem.last = me.money
  // The battle finds its bubbles on the page once they are there.
  useEffect(() => {
    link.bubbles = bubbles.map((b) => ({
      u: b.u,
      el: box.current?.querySelector<HTMLElement>(`[data-b="${b.id}"]`) ?? null,
    }))
  })
  // oxlint-disable-next-line react/purity -- by the clock, as the names show for a while whatever the battle does
  const now = performance.now()
  if (mem.born.age !== me.age) {
    mem.born = { age: me.age, at: now }
  }
  const named = now - mem.born.at < 9000
  const next = AGES[me.age + 1]
  const can = sim.canAge(0)
  const { special } = AGES[me.age]!
  const crew = CREWS[me.age]!
  const count = sim.of(0).length
  // Only when the camera is more than half a screen from the fight (the box on the lane map is a third of the lane).
  const { L } = sim.lane
  const far = !link.follow && Math.abs(camFront() - frontOf(sim)) > L * 0.17
  const hot = hint !== null && hint !== '' && !paused && sim.over === null
  return (
    <div
      className="hud"
      ref={box}
      data-over={over || sim.over !== null}
      data-dark={me.dark > 0 || sim.sides[1].dark > 0}
    >
      {me.slots.length < 3 || me.slots.includes(null)
        ? SLOTS.map((cost, i) => {
            const empty = me.slots[i] === null
            const next = i === me.slots.length && sim.canSlot(0)
            return (empty || next) && !paused && sim.over === null && slot !== i ? (
              <div
                key={i}
                className="tag"
                data-empty={empty}
                ref={(el) => {
                  link.tags[i] = el
                }}
              >
                <Icon n="plus" tone="none" size={16} className="on-paper" />
                {!empty && <small>${cost}</small>}
              </div>
            ) : null
          })
        : null}
      {bubbles.map((b) => (
        <div key={b.id} data-b={b.id} className="bubble" data-team={b.u.team}>
          <p>{b.text}</p>
        </div>
      ))}
      <header className="top">
        <Side sim={sim} team={0} of={teams[0]} />
        <div className="middle">
          <Strip link={link} act={act} you={teams[0].color} them={teams[1].color} />
          <p data-late={sim.time > LATE}>
            <b>{clock(sim.time)}</b>
            {sim.time > LATE && <em>Overtime</em>}
            {far && !over && (
              <button
                type="button"
                className="front"
                onClick={act.front}
                title="Back to the fight"
                aria-label="Back to the fight"
              >
                <Icon n="crosshair" tone="none" size={16} />
                <kbd>F</kbd>
              </button>
            )}
          </p>
        </div>
        <Side sim={sim} team={1} of={teams[1]} />
      </header>
      {note && (
        <div key={note.id} className="note" data-tone={note.tone}>
          {note.text}
        </div>
      )}
      {hot && (
        <div className="hint" key={hint} data-id={hint} data-live>
          <Icon n="hard-hat" tone="gold" move="hop" size={30} className="on-paper" />
          <p>{HINTS[hint]}</p>
        </div>
      )}
      <footer>
        <div className="bar">
          <div className="orders" role="radiogroup" aria-label="Orders">
            {(
              [
                ['back', 'A', 'house-line', 'sky', 'Fall back'],
                ['hold', 'S', 'hand-palm', 'green', 'Hold'],
                ['attack', 'D', 'sword', 'rose', 'Attack'],
              ] as const
            ).map(([o, key, icon, tone, name]) => (
              <button
                type="button"
                key={o}
                role="radio"
                aria-checked={me.order === o}
                data-on={me.order === o}
                onClick={() => act.order(o)}
              >
                <kbd>{key}</kbd>
                <Icon n={icon} tone={tone} size={20} />
                <span className="tip">{name}</span>
              </button>
            ))}
          </div>
          <div className="till tile">
            <span>
              <strong key={mem.bump}>{`$${Math.floor(me.money).toLocaleString('en')}`}</strong>
              <small>{`+$${(AGES[me.age]!.income * (1 + me.up.income * 0.04)).toFixed(0)}`}</small>
            </span>
            {count >= NEAR && (
              <i data-full={count >= CROWD}>
                <Icon n="users" tone="none" size={16} />
                {count} / {CROWD}
              </i>
            )}
          </div>
          <div className="workers" key={me.age}>
            {crew.map((k, i) => (
              <Worker
                key={k.id}
                k={k}
                i={i}
                sim={sim}
                face={faces[k.id]}
                act={act}
                pulse={hint === 'hire' && i === 0}
                named={named}
              />
            ))}
          </div>
          <button
            type="button"
            className="tile special"
            data-ready={me.charge >= 1}
            style={{ '--f': Math.floor(me.charge * 40) / 40 }}
            onClick={() => act.special()}
          >
            <kbd>Space</kbd>
            <span className="ring">
              <Icon n={special.icon} tone="gold" size={30} />
            </span>
            <span className="tip">
              <b>{special.name}</b>
              {special.what}
              <small>
                {me.charge >= 1 ? 'Ready.' : `${Math.floor(me.charge * 100)}%. Fighting charges it faster.`}
              </small>
            </span>
          </button>
          {next && (
            <button
              type="button"
              className="tile next"
              data-can={can}
              style={{
                '--f': Math.min(1, Math.floor(((me.xp - AGES[me.age]!.xp) / (next.xp - AGES[me.age]!.xp)) * 60) / 60),
              }}
              onClick={() => act.age()}
            >
              <kbd>5</kbd>
              <span className="ring">
                <Icon n="arrow-fat-up" tone="gold" size={30} />
              </span>
              {can !== 'xp' && <em>${sim.toll(0).toLocaleString('en')}</em>}
              <span className="tip">
                <b>{next.name}</b>
                {can === 'xp' ? `${Math.floor(me.xp)} / ${next.xp} XP` : 'Everything gets better.'}
                {can !== 'xp' && sim.toll(0) < next.cost && <small>Second-hand: a discount.</small>}
              </span>
            </button>
          )}
          <div className="right">
            {slot !== null && slot < me.slots.length && sim.over === null && (
              <Picker key={slot} sim={sim} slot={slot} faces={faces} act={act} />
            )}
            <Slots sim={sim} faces={faces} act={act} open={slot} seen={mem.seen} />
          </div>
        </div>
      </footer>
      <PauseButton on={!over} paused={paused} toggle={act.pause} />
      {paused && !over && (
        <div className="pause">
          <h2>Feed hold</h2>
          <p>
            {rung < 8 ? `Shop ${rung + 1} of 8` : `Merger ${rung - 7}`}: {teams[1].name}
          </p>
          <div>
            <button type="button" className="go" onClick={act.pause}>
              Carry on <kbd>Esc</kbd>
            </button>
            <button type="button" onClick={restart}>
              Start over <kbd>R</kbd>
            </button>
            <button type="button" data-off={!music} onClick={() => setMusic(act.music())}>
              <Icon n="music-notes" size={22} />
              Music {music ? 'on' : 'off'} <kbd>M</kbd>
            </button>
            {sim.time > 20 ? (
              <button type="button" onClick={act.quit} title="You still get paid for the hours">
                Call it a day
              </button>
            ) : (
              <button type="button" onClick={leave}>
                Back to the office
              </button>
            )}
          </div>
          <ul>
            <li>
              <kbd>1</kbd>
              <kbd>2</kbd>
              <kbd>3</kbd> hire
            </li>
            <li>
              <kbd>Space</kbd> special
            </li>
            <li>
              <kbd>5</kbd> next age
            </li>
            <li>
              <kbd>6</kbd>
              <kbd>7</kbd>
              <kbd>8</kbd> turrets, <kbd>Q</kbd>
              <kbd>W</kbd>
              <kbd>E</kbd> pick one, <kbd>X</kbd> sell
            </li>
            <li>
              <kbd>A</kbd> fall back <kbd>S</kbd> hold <kbd>D</kbd> attack
            </li>
            <li>
              <kbd>←</kbd>
              <kbd>→</kbd> or drag to look, <kbd>F</kbd> back to the fight
            </li>
          </ul>
        </div>
      )}
    </div>
  )
}

/** The invoice. You are paid either way; that is what overtime is. */
export const Paper = ({
  result: r,
  hours,
  next,
  office,
}: {
  result: Result
  hours: number
  next: () => void
  office: () => void
}) => (
  <div className="paper" data-won={r.won}>
    <div>
      <header>
        <small>{r.won ? 'Certificate of conformance' : 'Non-conformance report'}</small>
        <h2>{r.head}</h2>
        <p>{r.line}</p>
        <Icon
          n={r.won ? 'seal-check' : 'seal-warning'}
          tone={r.won ? 'green' : 'rose'}
          size={92}
          className="on-paper stamp"
        />
      </header>
      <dl>
        <div>
          <dd>{clock(r.time)}</dd>
          <dt>Time</dt>
        </div>
        <div>
          <dd>{r.kills}</dd>
          <dt>Sent home</dt>
        </div>
        <div>
          <dd>{r.lost}</dd>
          <dt>Yours lost</dt>
        </div>
        <div className="sum">
          <dd>
            <Icon n="clock" tone="gold" size={26} className="on-paper" />+{r.sum}
          </dd>
          <dt>Overtime earned</dt>
        </div>
      </dl>
      <footer>
        <button type="button" className="go" onClick={next}>
          <Icon n={r.won ? 'handshake' : 'arrow-clockwise'} tone="glass" size={30} />
          {r.won ? 'Next shop' : 'Again'} <kbd>R</kbd>
        </button>
        <button type="button" onClick={office}>
          Spend overtime{' '}
          <b>
            <Icon n="clock" tone="gold" size={22} className="on-paper" />
            {hours}
          </b>
        </button>
      </footer>
    </div>
  </div>
)
