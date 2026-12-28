import { useEffect, useReducer, useRef, useState } from 'react'
import { Icon, type IconName } from '../../core/icons'
import { AGES, CREWS, type Kind, type Role } from './roster'
import type { Team } from './scene'
import { CROWD, LATE, type Sim, type Unit } from './sim'
import type { Link } from './Stage'
import { JOB, SLOTS, type TurretId, turretsOf } from './turrets'

/* The panels over a battle: the two shops, the lane as one line, the slots to buy turrets for, and the notes. */

export interface Note {
  id: number
  text: string
  sub: string
  tone: 'you' | 'them' | 'late'
  long?: boolean
  small?: boolean
  age?: number
}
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
  why: string | null
  rows: Array<[string, number]>
  sum: number
  pay: number
  time: number
  kills: number
  lost: number
  best: string | null
  rung: number
  rival: string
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
export const ROLE: Record<Role, { icon: IconName; name: string; beats: string }> = {
  cheap: { icon: 'hand-fist', name: 'Quick', beats: 'beats throwers' },
  ranged: { icon: 'target', name: 'Thrower', beats: 'beats heavies' },
  heavy: { icon: 'hammer', name: 'Heavy', beats: 'beats crowds' },
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

const Shop = ({ sim, team, of }: { sim: Sim; team: 0 | 1; of: Team }) => {
  const x = sim.sides[team]
  const f = x.walls / x.wallsMax
  return (
    <div className="shop" data-team={team} data-low={f < 0.3}>
      <b>{of.name}</b>
      <small>{AGES[x.age].name}</small>
      <div className="walls" title="Walls">
        <i style={{ width: `${f * 100}%` }} />
        <u style={{ width: `${f * 100}%` }} />
        <span>{Math.ceil(x.walls).toLocaleString('en')}</span>
      </div>
      <div className="pips">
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
    const canvas = el.current!
    const g = canvas.getContext('2d')!
    const light = (c: string) => `color-mix(in srgb, ${c} 65%, #fff)`
    const [mine, yours] = [light(you), light(them)]
    const draw = () => {
      const { sim } = link.battle
      const { L } = sim.lane
      const [w, h] = [Math.round(canvas.clientWidth * 2), Math.round(canvas.clientHeight * 2)]
      if (!w) return
      if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h })
      g.clearRect(0, 0, w, h)
      const x = (s: number) => (s / L) * w
      const view = (window.__arcade?.front as number) ?? 0
      g.fillStyle = '#ffffff1c'
      g.strokeStyle = link.follow ? '#ffd34d99' : '#ffffff70'
      g.lineWidth = 4
      g.beginPath()
      g.roundRect(x(view) - w * 0.17, 2, w * 0.34, h - 4, 16)
      g.fill()
      g.stroke()
      g.fillStyle = sim.lookout === -1 ? '#ffffff70' : sim.lookout ? yours : mine
      g.fillRect(w / 2 - (sim.lookout === -1 ? 2 : 4), 0, sim.lookout === -1 ? 4 : 8, h)
      g.strokeStyle = '#0b0d18'
      g.lineWidth = 3
      for (const u of sim.units)
        if (u.alive) {
          const [a, b] = [x(u.s), h * (0.5 - u.t * 0.022)]
          g.fillStyle = u.team ? yours : mine
          g.beginPath()
          if (u.k.role === 'heavy') g.roundRect(a - 11, b - 11, 22, 22, 6)
          else if (u.k.role === 'ranged') {
            g.moveTo(a, b - 9)
            g.lineTo(a + 9, b)
            g.lineTo(a, b + 9)
            g.lineTo(a - 9, b)
            g.closePath()
          } else g.arc(a, b, 7, 0, 7)
          g.stroke()
          g.fill()
        }
    }
    draw()
    const id = setInterval(draw, 66)
    return () => clearInterval(id)
  }, [link, them, you])
  return (
    <button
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

/** The three slots of your shop. Each is bought once; what is in it can be changed. */
const Slots = ({
  sim,
  faces,
  act,
  open,
}: {
  sim: Sim
  faces: Record<string, string>
  act: Controls
  open: number | null
}) => {
  const x = sim.sides[0]
  return (
    <div className="slots">
      {SLOTS.map((cost, i) => {
        const gun = x.slots[i]
        const have = i < x.slots.length
        const old = !!gun && gun.k.age < x.age
        return (
          <button
            key={i}
            data-on={open === i}
            data-is={gun ? 'gun' : have ? 'empty' : i === x.slots.length ? 'next' : 'later'}
            data-can={have ? !gun : sim.canSlot(0) && i === x.slots.length}
            data-old={old}
            disabled={i > x.slots.length}
            onClick={() => act.slot(i)}
          >
            <kbd>{i + 6}</kbd>
            {gun ? (
              <img src={faces[gun.k.id]} alt="" />
            ) : (
              <Icon n={have ? 'plus-circle' : 'castle-turret'} tone={have ? 'gold' : 'steel'} size={26} />
            )}
            <b>{gun ? gun.k.name : have ? 'Pick a turret' : `Turret slot ${i + 1}`}</b>
            <em>{gun ? old ? <u>new ones</u> : '' : have ? '' : `$${cost}`}</em>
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
  const x = sim.sides[0]
  const gun = x.slots[slot]
  const [on, setOn] = useState<TurretId | null>(null)
  const list = turretsOf[x.age]
  const shown = list.find((t) => t.id === on)
  return (
    <div className="picker" data-slot={slot}>
      <header>
        <b>{WHERE[slot]}</b>
        <small>
          {shown ? shown.bio : gun ? `${gun.k.name}. ${gun.k.bio}` : 'Pick one. Point at it to see how far it reaches.'}
        </small>
      </header>
      <div>
        {list.map((t, i) => {
          const have = gun?.k.id === t.id
          const cost = sim.gunCost(0, slot, t.id)
          return (
            <button
              key={t.id}
              data-have={have}
              data-can={have || x.money >= cost}
              onClick={() => act.gun(i)}
              onPointerEnter={() => {
                setOn(t.id)
                act.wish(t.id)
              }}
              onPointerLeave={() => {
                setOn(null)
                act.wish(gun?.k.id ?? null)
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
        <button className="sell" onClick={() => act.sell()}>
          <kbd>X</kbd> Sell the {gun.k.name} for ${sim.worth(gun)}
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
}: {
  k: Kind
  i: number
  sim: Sim
  face: string
  act: Controls
  pulse: boolean
}) => {
  const x = sim.sides[0]
  const why = sim.why(0, i)
  const [no, setNo] = useState(0)
  const cool = x.cool[i] / k.cool
  return (
    <button
      className="worker"
      data-why={why}
      data-pulse={pulse && why === 'ok'}
      data-no={no % 2}
      onClick={() => !act.hire(i) && setNo((n) => n + 1)}
      style={{ '--cool': cool } as React.CSSProperties}
    >
      <kbd>{i + 1}</kbd>
      <img src={face} alt="" />
      {cool > 0 && <s />}
      <b>{k.name}</b>
      <small>
        <Icon n={ROLE[k.role].icon} tone="gold" size={20} />
        {ROLE[k.role].beats}
      </small>
      <em>${k.cost}</em>
      <span className="tip">
        <b>{k.name}</b>
        {k.use}
        <small>{k.bio}</small>
        {x.up.twists.includes(k.id) && (
          <i>
            <Icon n="star" size={18} className="on-paper" />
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
  note: Note | null
  hint: { id: string; text: string } | null
  bubbles: Array<Bubble>
  paused: boolean
  over: boolean
  rung: number
  restart: () => void
  leave: () => void
}) => {
  const { sim, teams } = link.battle
  const [, tick] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const id = setInterval(tick, 125)
    return () => clearInterval(id)
  }, [])
  const box = useRef<HTMLDivElement>(null)
  const [music, setMusic] = useState(() => localStorage.getItem('arcade.wars.music') !== '0')
  // Money that jumps when it comes in lumps.
  const last = useRef(0)
  const bump = useRef(0)
  const jumped = useRef(0)
  const me = sim.sides[0]
  if (me.money > last.current + 6 && sim.time > jumped.current + 0.8) {
    bump.current++
    jumped.current = sim.time
  }
  last.current = me.money
  link.bubbles = bubbles.map((b) => ({
    u: b.u,
    el: box.current?.querySelector<HTMLElement>(`[data-b="${b.id}"]`) ?? null,
  }))
  const next = AGES[me.age + 1]
  const can = sim.canAge(0)
  const { special } = AGES[me.age]
  const crew = CREWS[me.age]
  const count = sim.of(0).length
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
      <header>
        <Shop sim={sim} team={0} of={teams[0]} />
        <div className="middle">
          <Strip link={link} act={act} you={teams[0].color} them={teams[1].color} />
          <p>
            <b>{clock(sim.time)}</b>
            {sim.time > LATE && <em>overtime</em>}
            <span>{rung < 8 ? `Shop ${rung + 1} of 8` : `Merger ${rung - 7}`}</span>
          </p>
        </div>
        <Shop sim={sim} team={1} of={teams[1]} />
      </header>
      {note && (
        <div key={note.id} className="note" data-tone={note.tone} data-long={note.long} data-small={note.small}>
          {note.age !== undefined && <i className="rays" />}
          {note.text && <h2>{note.text}</h2>}
          <p>{note.sub}</p>
        </div>
      )}
      {hint && !paused && (
        <div className="hint" key={hint.id} data-id={hint.id} data-live>
          <Icon n="hard-hat" tone="gold" move="hop" size={40} className="on-paper" />
          <p>{hint.text}</p>
        </div>
      )}
      {!link.follow && (
        <button className="front" onClick={act.front}>
          <kbd>F</kbd> Back to the fight
        </button>
      )}
      <footer>
        <div className="orders" role="group" aria-label="Orders">
          <button data-on={me.order === 'back'} onClick={() => act.order('back')}>
            <kbd>A</kbd>
            <Icon n="house-line" tone="sky" size={24} />
            <b>Fall back</b>
          </button>
          <button data-on={me.order === 'hold'} onClick={() => act.order('hold')}>
            <kbd>S</kbd>
            <Icon n="hand-palm" tone="green" size={24} />
            <b>Hold</b>
          </button>
          <button data-on={me.order === 'attack'} onClick={() => act.order('attack')}>
            <kbd>D</kbd>
            <Icon n="sword" tone="rose" size={24} />
            <b>Attack</b>
          </button>
        </div>
        <div className="till">
          <strong key={bump.current}>${Math.floor(me.money).toLocaleString('en')}</strong>
          <small>+${(AGES[me.age].income * (1 + me.up.income * 0.04)).toFixed(0)} a second</small>
          <small data-full={count >= CROWD}>
            {count} / {CROWD} on shift
          </small>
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
              pulse={hint?.id === 'hire' && i === 0}
            />
          ))}
        </div>
        <button
          className="special"
          data-ready={me.charge >= 1}
          style={{ '--f': Math.floor(me.charge * 40) / 40 } as React.CSSProperties}
          onClick={() => act.special()}
        >
          <kbd>Space</kbd>
          <Icon n={special.icon} tone="gold" size={46} />
          <b>{special.name}</b>
          <small>{me.charge >= 1 ? 'Ready' : `${Math.floor(me.charge * 100)}%`}</small>
          <span className="tip">
            <b>{special.name}</b>
            {special.what}
            <small>Fighting charges it faster.</small>
          </span>
        </button>
        <button
          className="next"
          data-can={can}
          style={
            {
              '--f': next
                ? Math.min(1, Math.floor(((me.xp - AGES[me.age].xp) / (next.xp - AGES[me.age].xp)) * 60) / 60)
                : 1,
            } as React.CSSProperties
          }
          onClick={() => act.age()}
        >
          <kbd>5</kbd>
          <small>{next ? 'Next age' : 'Last age'}</small>
          <b>{next ? next.name : 'Lights-Out'}</b>
          <i>
            <u />
          </i>
          <em>
            {!next ? (
              'Nobody is left'
            ) : can === 'xp' ? (
              `${Math.floor(me.xp)} / ${next.xp} XP`
            ) : (
              <>
                ${sim.toll(0).toLocaleString('en')}
                {sim.toll(0) < next.cost && <small className="used">second-hand</small>}
              </>
            )}
          </em>
        </button>
        <div className="right">
          {slot !== null && slot < me.slots.length && sim.over === null && (
            <Picker key={slot} sim={sim} slot={slot} faces={faces} act={act} />
          )}
          <Slots sim={sim} faces={faces} act={act} open={slot} />
        </div>
      </footer>
      <div className="corner">
        <button onClick={() => setMusic(act.music())} title="Music (M)" aria-label="Music" data-off={!music}>
          <Icon n="music-notes" size={24} />
        </button>
        <button onClick={act.pause} title="Pause (P)" aria-label="Pause">
          <Icon n={paused ? 'play' : 'pause'} tone="sky" size={24} />
        </button>
      </div>
      {paused && !over && (
        <div className="pause">
          <h2>Feed hold</h2>
          <p>
            Everybody is standing exactly where they were. It is unsettling.
            {sim.time > 20 && (
              <>
                <br />
                Call it a day and you still get paid for the hours.
              </>
            )}
          </p>
          <div>
            <button className="go" onClick={act.pause}>
              Carry on <kbd>P</kbd>
            </button>
            <button onClick={restart}>
              Start over <kbd>R</kbd>
            </button>
            {sim.time > 20 ? (
              <button onClick={act.quit}>Call it a day</button>
            ) : (
              <button onClick={leave}>Back to the office</button>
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
              <kbd>E</kbd> pick one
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
      {r.why && (
        <p className="why">
          <b>Root cause</b>
          {r.why}
        </p>
      )}
      <table>
        <tbody>
          {r.rows.map(([what, n]) => (
            <tr key={what}>
              <td>{what}</td>
              <td>{n}</td>
            </tr>
          ))}
          {r.pay !== 1 && (
            <tr>
              <td>Rate</td>
              <td>× {r.pay}</td>
            </tr>
          )}
          <tr className="sum">
            <td>Overtime earned</td>
            <td>{r.sum}</td>
          </tr>
        </tbody>
      </table>
      <p className="facts">
        {clock(r.time)} against {r.rival}. {r.kills} of theirs sent home, {r.lost} of yours.
        {r.best ? ` Best worker: ${r.best}.` : ''}
      </p>
      <footer>
        <button className="go" onClick={next}>
          <Icon n={r.won ? 'handshake' : 'arrow-clockwise'} tone="glass" size={30} />
          {r.won ? 'Next shop' : 'Again'} <kbd>R</kbd>
        </button>
        <button onClick={office}>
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
