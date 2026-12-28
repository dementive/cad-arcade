import { useEffect, useState } from 'react'
import { Icon, type IconName } from '../../core/icons'
import { HUE } from './arms'
import { alienPicture, armPicture } from './pictures'
import { left, type Progress } from './save'
import { type Arm, type Perk, type Sim, type Stand } from './sim'
import { type AlienId, ARMS, type ArmId, KINDS, type Stat, STATS, type Tier, WAVES, waveOf } from './tables'
import { ALIEN, BOSS, CARDS, FINAL, JOB, PLAIN, SHORT, SPECS } from './words'
import type { World } from './world'

/* The panels over the picture of a game: the wave, the money, the weapons to buy and the keys. */

const money = (n: number) => `$${Math.floor(n).toLocaleString('en-US')}`

/** The numbers worth reading, in words. */
const facts = (id: ArmId, s: Stat): Array<[string, string]> => {
  const out: Array<[string, string]> = [['Reach', s.range > 50 ? 'all of it' : s.range.toFixed(1)]]
  if (s.aura) out.push(['Damage', `${Math.round(s.dmg / s.reload)}/s`])
  else if (id === 'shy') out.push(['Damage', s.dmg > 400 ? `${s.dmg}` : `${s.dmg}/s`])
  else out.push(['Damage', `${s.dmg}`])
  if (s.splash) out.push(['Splash', `${s.splash}`])
  if (s.push) out.push(['Push', `${s.push}`])
  if (id === 'tuesday' && s.many) out.push(['Targets', `${s.many}`])
  if (id === 'shy' && s.hold) out.push(['Hold', `${s.hold} s`])
  if (id === 'choir' && s.many) out.push(['Chains', `${s.many}`])
  if (s.slow) out.push(['Slow', `${Math.round((1 - s.slow) * 100)}%`])
  if (!s.aura) out.push(['Every', `${s.reload} s`])
  return out.slice(0, 5)
}
/** The level a weapon had before this one. */
const before = (tier: Tier) => (tier > 3 ? 3 : tier - 1)
const parts = (name: string) => name.split('|')
/** The words in between do not light up. */
const JOIN = /^[.,]?\s*(Comes )?(and |with )?(an? )?$/
/** The whole name; what the last upgrade added lights up for a while. */
const Name = ({ id, tier, lit }: { id: ArmId; tier: Tier; lit: boolean }) => {
  const old = tier ? parts(SPECS[id][before(tier)].name) : []
  return (
    <p className="full" key={tier}>
      {parts(SPECS[id][tier].name).map((t, i) => (
        <span key={i} data-new={lit && !JOIN.test(t) && !old.includes(t)}>
          {t}
        </span>
      ))}
    </p>
  )
}
/** What this level bolts on that the one before had not. */
const added = (id: ArmId, tier: Tier) =>
  SPECS[id][tier].kit.filter(([t]) => !tier || !SPECS[id][before(tier)].kit.some(([q]) => q === t))

const Shield = ({ kind }: { kind: AlienId }) => <img src={alienPicture(kind)} alt={ALIEN[kind].name} />

const Next = ({ n }: { n: number }) => (
  <div className="next">
    {waveOf(n).map((g, i) => (
      <span key={i} title={`${ALIEN[g.kind].name}. ${ALIEN[g.kind].note}`} data-boss={!!KINDS[g.kind].boss}>
        <Shield kind={g.kind} />
        <b>{KINDS[g.kind].boss && g.count === 1 ? 'BOSS' : `×${g.count}`}</b>
        <small>{ALIEN[g.kind].note}</small>
      </span>
    ))}
  </div>
)

interface HudProps {
  /** Holds the world; see Table in index.tsx. */
  table: { world: World | null }
  hint: string | null
  hintAt: string
  onCard: (id: ArmId) => void
  onCall: () => void
  onFlip: () => void
  onSpeed: (n: number) => void
  onPause: () => void
  onUpgrade: (arm: Arm, to?: Tier) => void
  onSell: (arm: Arm) => void
  onRaise: (arm: Arm) => void
  onAim: (arm: Arm) => void
  onClose: () => void
  onTuesday: () => void
  onStrip: (at: number) => void
  strip: React.RefObject<HTMLCanvasElement | null>
  speech: { text: string; id: number; mood: string } | null
}

/** A picked weapon: what it does, the name in full, everything bolted onto it, and what the next step would add. */
const Sheet = ({
  sim,
  arm,
  onUpgrade,
  onSell,
  onRaise,
  onAim,
  onClose,
}: { sim: Sim; arm: Arm } & Pick<HudProps, 'onUpgrade' | 'onSell' | 'onRaise' | 'onAim' | 'onClose'>) => {
  const [peek, setPeek] = useState<Tier | null>(null)
  const { id, tier, twin } = arm
  const now = STATS[id][tier]
  const next = sim.nextOf(arm)
  const shown = peek ?? (next.length === 1 ? next[0] : null)
  const then = shown !== null && next.includes(shown) ? facts(id, STATS[id][shown]) : null
  const extra = Math.round(((1 + 0.35 * arm.site.high) * (arm.raised ? 1.3 : 1) - 1) * 100)
  const lit = tier > 0 && sim.time - arm.made < 9
  const fresh = lit ? added(id, tier).map(([t]) => t) : []
  const { kit } = SPECS[id][tier]
  return (
    <aside className="arm" style={{ '--c': HUE[id] } as React.CSSProperties}>
      <button className="x" onClick={onClose} aria-label="Close">
        <Icon n="x" tone="none" size={20} />
      </button>
      <header>
        <img src={armPicture(id, tier)} alt="" />
        <div>
          <small>
            {tier > 3 ? 'FINAL FORM' : `LEVEL ${tier + 1} OF 4`}
            {twin ? ' ×2' : ''} · {arm.kills} DOWN
          </small>
          <h2>{tier > 3 ? FINAL[id][tier - 4] : SHORT[id]}</h2>
          <p>
            {PLAIN[id][tier]}
            {twin ? ` And also: ${PLAIN[id][twin]}` : ''}
          </p>
        </div>
      </header>
      <Name id={id} tier={tier} lit={lit} />
      {kit.length > 0 && (
        <ul>
          {kit.map(([t, gain]) => (
            <li key={t} data-new={fresh.includes(t)}>
              <span>{t}</span>
              <em>{gain}</em>
            </li>
          ))}
        </ul>
      )}
      <dl>
        {facts(id, now).map(([k, v]) => {
          const b = then?.find(([q]) => q === k)?.[1]
          return (
            <div key={k}>
              <dt>{k}</dt>
              <dd>
                {v}
                {k === 'Reach' && extra > 2 ? <i title="High ground and platforms">+{extra}%</i> : null}
              </dd>
              <dd className="then">{b && b !== v ? `→ ${b}` : ''}</dd>
            </div>
          )
        })}
      </dl>
      {next.length > 0 && (
        <div className="ups" data-two={next.length > 1}>
          {next.map((to, i) => {
            const cost = STATS[id][to].cost
            const adds = added(id, to)
            return (
              <button
                key={to}
                disabled={sim.cash < cost}
                onMouseEnter={() => setPeek(to)}
                onMouseLeave={() => setPeek(null)}
                onClick={() => onUpgrade(arm, to)}
              >
                <i>{to > 3 ? FINAL[id][to - 4] : 'Upgrade'}</i>
                <u>
                  <kbd>{i ? 'Shift E' : 'E'}</kbd>
                  <b>{money(cost)}</b>
                </u>
                {to > 3 && <small className="does">{PLAIN[id][to]}</small>}
                {adds.slice(0, to > 3 ? 2 : 5).map(([t, gain]) => (
                  <small key={t}>
                    + {t} <em>{gain}</em>
                  </small>
                ))}
              </button>
            )
          })}
        </div>
      )}
      <footer>
        {!now.aura && (
          <button onClick={() => onAim(arm)} title="Who it goes for first">
            Aims at <b>{{ first: 'First', strong: 'Toughest', crowd: 'Crowds', last: 'Last' }[arm.aim]}</b> <kbd>C</kbd>
          </button>
        )}
        {sim.perks.has('blocks') && !arm.raised && (
          <button disabled={!sim.blocks} onClick={() => onRaise(arm)} title="30% more reach">
            Platform <b>{sim.blocks} left</b> <kbd>G</kbd>
          </button>
        )}
        <button onClick={() => onSell(arm)}>
          Sell <b>{money(sim.refund(arm))}</b> <kbd>⌫</kbd>
        </button>
      </footer>
    </aside>
  )
}

export const Hud = (p: HudProps) => {
  const world = p.table.world!
  const { sim } = world
  const [hover, setHover] = useState<ArmId | null>(null)
  const shown = hover ?? world.hand
  const arm = world.picked
  const boss = sim.aliens.find((a) => a.k.boss)
  const bosses = sim.aliens.filter((a) => a.k.boss)
  const first = sim.wave === 0
  const spot = world.hand && world.ghost && !world.ghost.why ? world.ghost : null
  return (
    <div className="hud" data-sheet={!!arm}>
      <div className="top">
        <div className="counts">
          <span className="lives" key={`l${sim.lives}`} data-low={sim.lives <= 6} data-live>
            <Icon n="heart" tone="#ff4a66" size={26} always={sim.lives <= 6} />
            {sim.lives}
          </span>
          <span className="cash" data-live>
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
          width={1120}
          height={92}
          onClick={(e) => p.onStrip(e.nativeEvent.offsetX / e.currentTarget.clientWidth)}
          title="The whole road, landing to base. Dark: out of sight. Click to go there."
        />
        {boss && (
          <div className="boss">
            <b>
              {ALIEN[boss.kind].name}
              {bosses.length > 1 ? ` ×${bosses.length}` : ''}
            </b>
            <small>{BOSS[boss.kind]}</small>
            <i>
              <u
                style={{
                  width: `${(100 * bosses.reduce((s, a) => s + a.hp, 0)) / bosses.reduce((s, a) => s + a.max, 0)}%`,
                }}
              />
            </i>
          </div>
        )}
        {p.hint && (
          <div className="hint" key={p.hint}>
            {p.hint}
          </div>
        )}
      </div>

      <div className="side">
        <button onClick={p.onFlip} title="See the other side">
          <Icon n="arrows-clockwise" tone="sky" size={22} />
          Flip <kbd>F</kbd>
        </button>
        <button onClick={p.onPause} aria-label="Pause">
          <Icon n={world.paused ? 'play' : 'pause'} tone="sky" size={22} />
          {world.paused ? 'Go on' : 'Pause'} <kbd>P</kbd>
        </button>
        <div className="speeds">
          {[1, 2, 3].map((n) => (
            <button key={n} data-on={world.speed === n} onClick={() => p.onSpeed(n)}>
              {n}×
            </button>
          ))}
          <kbd>Q</kbd>
        </div>
        {sim.yesterdays > 0 && (
          <button className="gold" onClick={p.onTuesday}>
            <Icon n="clock-counter-clockwise" tone="#ff7a3d" move="turn" size={24} className="on-paper" />
            Time reversal <kbd>T</kbd>
          </button>
        )}
      </div>

      {arm && (
        <Sheet
          key={arm.key}
          sim={sim}
          arm={arm}
          onUpgrade={p.onUpgrade}
          onSell={p.onSell}
          onRaise={p.onRaise}
          onAim={p.onAim}
          onClose={p.onClose}
        />
      )}

      {p.speech && (
        <div className="says" key={p.speech.id} data-mood={p.speech.mood}>
          <b>
            <Icon n="megaphone" tone="rose" size={24} className="on-paper" />
            Honest Uncle Clearance
          </b>
          {p.speech.text}
        </div>
      )}

      <div className="shop" data-pulse={p.hintAt === 'shop'}>
        {ARMS.map((id, i) => {
          const price = sim.priceOf(id)
          const gift = sim.gifts.includes(id)
          return (
            <button
              key={id}
              data-on={world.hand === id}
              data-poor={sim.cash < price}
              style={{ '--c': HUE[id] } as React.CSSProperties}
              onMouseEnter={() => setHover(id)}
              onMouseLeave={() => setHover(null)}
              onClick={() => p.onCard(id)}
            >
              <kbd>{i + 1}</kbd>
              <img src={armPicture(id, 0)} alt="" />
              <span className="name">{SHORT[id]}</span>
              <span className="job">{JOB[id]}</span>
              <strong>
                {!price && gift && <Icon n="gift" size={20} />}
                {price ? money(price) : gift ? 'GIFT' : 'FREE'}
              </strong>
            </button>
          )
        })}
      </div>
      {shown && !arm && (
        <div className="tip" style={{ '--c': HUE[shown] } as React.CSSProperties}>
          <p>{PLAIN[shown][0]}</p>
          <b>{SPECS[shown][0].name}</b>
          {world.hand && (
            <small>
              {spot
                ? `Covers ${Math.round(cover(sim, shown, spot))}% of the road. `
                : 'Put it anywhere on the part, close to the road. '}
              <kbd>Shift</kbd> click for several, <kbd>Esc</kbd> to put it back
            </small>
          )}
        </div>
      )}

      <div className="go" data-pulse={p.hintAt === 'go'}>
        {sim.canCall ? (
          <>
            <Next n={sim.wave + 1} />
            <button className="call" onClick={p.onCall}>
              <Icon n="flying-saucer" tone="green" move="rock" size={34} always={first} />
              {first ? 'LET THEM COME' : sim.busy ? 'CALL THEM EARLY' : `WAVE ${sim.wave + 1}`}
              <small>
                {sim.early ? `+${money(sim.early)}` : ''} <kbd>Space</kbd>
              </small>
            </button>
          </>
        ) : (
          sim.state === 'play' && <div className="coming">Wave {sim.wave} is landing</div>
        )}
      </div>
      {world.paused && (
        <div className="paused ink" onClick={p.onPause}>
          M00<small>Programmed stop. P to go on, R to start over.</small>
        </div>
      )}
    </div>
  )
}
const cover = (sim: Sim, id: ArmId, at: Stand) => {
  const { dist, air } = at
  const r = sim.rangeOf(id, 0, at)
  let n = 0
  for (let i = 0; i < sim.ground.count; i++) if ((id === 'needle' ? air : dist)[i] <= r) n++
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
/** The road as one line, with everybody on it. Dark where you cannot see it from here. */
export const drawStrip = (c: HTMLCanvasElement, world: World) => {
  const g = c.getContext('2d')!
  const { width: W, height: H } = c
  const { sim, seen, route } = world
  g.clearRect(0, 0, W, H)
  const [x0, x1, y] = [50, W - 54, H * 0.5]
  const at = (s: number) => x0 + ((x1 - x0) * s) / route.length
  g.lineCap = 'round'
  g.lineWidth = 34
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
    g.strokeStyle = lit ? grad : '#38406a'
    g.lineWidth = lit ? 10 : 6
    g.setLineDash(lit ? [] : [7, 6])
    let from = -1
    for (let i = 0; i <= route.count; i++) {
      const on = i < route.count && seen[i] === lit
      if (on && from < 0) from = i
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
  // Every weapon, over the stretch it is nearest to.
  for (const arm of sim.arms) {
    const { dist } = arm.site
    let best = 0
    for (let i = 1; i < route.count; i++) if (dist[i] < dist[best]) best = i
    g.fillStyle = arm.jam > 0 ? '#777' : HUE[arm.id]
    g.beginPath()
    g.roundRect(at(best * 0.25) - 5, 4, 10, 10, 3)
    g.fill()
  }
  for (const a of sim.aliens) {
    const hidden = !seen[Math.min(route.count - 1, Math.round(a.s * 4))]
    const r = a.k.boss ? 15 : a.kind === 'bit' ? 4.5 : 7
    g.beginPath()
    g.arc(at(a.s), y + a.side * 12, r, 0, 7)
    g.fillStyle = DOT[a.kind]
    g.globalAlpha = a.kind === 'cloak' && a.shown <= 0 ? 0.35 : 1
    g.fill()
    if (hidden) {
      g.lineWidth = 2.5
      g.strokeStyle = '#ff5a3c'
      g.stroke()
    }
    g.globalAlpha = 1
  }
  g.font = '900 26px ui-rounded, system-ui'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#7dffb8'
  g.beginPath()
  g.ellipse(24, y, 19, 9, 0, 0, 7)
  g.ellipse(24, y - 7, 9, 8, 0, 0, 7)
  g.fill()
  g.fillStyle = '#ffd34d'
  g.fillRect(W - 44, y - 19, 38, 38)
  g.fillStyle = '#10162e'
  g.fillText('A', W - 25, y + 2)
}

export const Stars = ({ n, of = 5 }: { n: number; of?: number }) => (
  <span className="stars">
    {Array.from({ length: of }, (_, i) => (
      <Icon
        key={i}
        n="star"
        tone={i < n ? 'gold' : '#ffffff18'}
        className={i < n ? 'on' : 'off'}
        style={{ '--i': i } as React.CSSProperties}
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

export const Keys = () => (
  <div className="keys">
    {[
      ['1 – 6', 'pick a weapon'],
      ['Click', 'put it down anywhere, or look at one'],
      ['Esc', 'put it back'],
      ['Space', 'next wave'],
      ['F', 'other side'],
      ['Q', 'speed'],
      ['E', 'upgrade'],
      ['P', 'pause'],
      ['R', 'start over'],
      ['M', 'music'],
    ].map(([k, t]) => (
      <span key={k}>
        <kbd>{k}</kbd>
        {t}
      </span>
    ))}
  </div>
)
export const useTick = (ms: number) => {
  const [n, set] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => set((x) => x + 1), ms)
    return () => window.clearInterval(t)
  }, [ms])
  return n
}
