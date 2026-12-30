// The panels over a round: the share bar, the standings, the orders, the hints, the pause screen and the end report.
import { must } from '../../core/must'
import { type ReactNode, useMemo, useState } from 'react'
import { Icon } from '../../core/icons'
import type { Part } from '../../core/part'
import { sayName } from '../../core/shoptalk'
import { TOUCH } from '../../core/Touch'
import { neighbors } from './bots'
import { count } from './labels'
import { live } from './live'
import { SHARES } from './play'
import type { Side } from './sides'
import { NOBODY, YOU } from './sim'
import { rowsOf, summaryOf, VERDICT } from './words'

// The round is read from `live`, not handed down: React would compare all of it on every beat.

export const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
const paint = (s: Side) => ({ '--c': s.color, '--k': s.ink })
const isHex = (c: string): c is `#${string}` => c.startsWith('#')
const pc = (v: number) => (v >= 0.0995 ? `${Math.round(v * 100)}%` : `${(v * 100).toFixed(1)}%`)

/** The whole part as a bar: you from the left, the others behind each other, and how far you have to get. */
export const Shares = () => {
  'use no memo' // reads the live round while drawing
  const { game, cast } = must(live.play, 'play')
  const order = game.ranking().filter((s) => s !== YOU && game.share(s) > 0.004)
  if (!game.out[YOU]) {
    order.unshift(YOU)
  }
  // One element in stripes, in steps of a fifth of a percent: dozens that change their width all the time are slow in Firefox.
  let at = 0
  const words: Array<{ s: number; x: number; share: number }> = []
  const stripes = order.map((s) => {
    const from = at
    const share = game.share(s)
    at += Math.round(share * 500) / 5
    if (s !== YOU && share > 0.13) {
      words.push({ s, x: (from + at) / 2, share })
    }
    return `${cast[s]!.color} ${from.toFixed(1)}% ${(at - 0.15).toFixed(1)}%, #0b1020 ${(at - 0.15).toFixed(1)}% ${at.toFixed(1)}%`
  })
  return (
    <div className="shares">
      <div
        className="bar"
        style={{ backgroundImage: `linear-gradient(90deg, ${stripes.join(', ')}, #2a3245 ${at.toFixed(1)}%)` }}
      >
        {words.map(({ s, x, share }) => (
          <em key={s} style={{ left: `${x.toFixed(1)}%`, color: cast[s]!.ink }}>
            {Math.round(share * 100)}%
          </em>
        ))}
        <u style={{ left: `${game.need * 100}%` }} />
      </div>
      <small className="mine">You {pc(game.share(YOU))}</small>
      <small style={{ left: `${game.need * 100}%` }}>{Math.round(game.need * 100)}% wins</small>
    </div>
  )
}

/** The leader, whoever is just above you, and you: the bar says the rest. */
export const Board = () => {
  'use no memo' // reads the live round while drawing
  const { game, cast } = must(live.play, 'play')
  const order = game.ranking()
  const me = order.indexOf(YOU)
  const rows = [...new Set([0, me - 1, me].filter((i) => i >= 0 && i < order.length))].map((i) => [order[i], i + 1])
  return (
    <ol className="board">
      {rows.map(([s = 0, place]) => (
        <li key={s} className={s === YOU ? 'you' : undefined} style={paint(cast[s]!)}>
          <i>{place}</i>
          <b>{s === YOU ? 'You' : cast[s]!.name}</b>
          <span>{pc(game.share(s))}</span>
        </li>
      ))}
    </ol>
  )
}

/** What the player acts with: how many people there are and how many fit, how many go, and who is on the way out. */
export const Send = () => {
  'use no memo' // reads the live round while drawing
  const play = must(live.play, 'play')
  const { game, cast } = play
  const people = game.people[YOU]!
  const cap = game.cap(YOU)
  const full = Math.min(1, people / cap)
  const out = game.pushes.filter((p) => p.who === YOU)
  const free = out.filter((p) => p.target === NOBODY)
  const hits = out.filter((p) => p.target !== NOBODY)
  const against = new Set(hits.map((p) => p.target))
  const chips: Array<{ key: string; n: number; text: string; of: typeof out; color?: string | undefined }> = []
  if (free.length !== 0) {
    chips.push({ key: 'free', n: free.reduce((n, p) => n + p.n, 0), text: 'on free land', of: free })
  }
  if (hits.length !== 0) {
    const only = against.size === 1 ? [...against][0]! : -1
    chips.push({
      key: 'hit',
      n: hits.reduce((n, p) => n + p.n, 0),
      text: only >= 0 ? `at ${cast[only]!.name}` : 'attacking',
      of: hits,
      color: only >= 0 ? cast[only]!.color : undefined,
    })
  }
  return (
    <div className="send" data-alert={game.pushes.some((p) => p.target === YOU)}>
      {chips.length > 0 && (
        <div className="out">
          {chips.map((c) => (
            <button
              type="button"
              key={c.key}
              style={{ '--c': c.color ?? '#aeb6c6' }}
              onClick={() => {
                for (const p of c.of) {
                  game.recall(p)
                }
                play.onSound('cancel')
              }}
            >
              <i />
              <b>{count(c.n)}</b> {c.text}
              <Icon n="arrow-u-up-left" tone="glass" size={18} />
            </button>
          ))}
        </div>
      )}
      <div className="pool" data-full={people > cap * 0.9} title="People now, and room for">
        <u style={{ transform: `scaleX(${full.toFixed(3)})` }} />
        <span style={{ transform: `scaleX(${(full * (1 - SHARES[play.share]!)).toFixed(3)})` }} />
        <b>
          <Icon n="users-three" tone="glass" size={22} />
          {count(people)}
        </b>
        <small>{count(cap)}</small>
      </div>
      <div className="seg">
        <em>Send</em>
        <div role="radiogroup">
          {SHARES.map((s, i) => (
            <button
              type="button"
              key={s}
              role="radio"
              aria-checked={i === play.share}
              data-on={i === play.share}
              onClick={() => play.setShare(i)}
            >
              {Math.round(s * 100)}%
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Who and what is under the mouse. */
export const Where = () => {
  'use no memo' // reads the live round while drawing
  const play = must(live.play, 'play')
  const { game, cast, over } = play
  if (over < 0 || play.pulling) {
    return null
  }
  const g = must(live.board, 'board').cells[over]!.group
  const group = live.groups[g]!
  const who = game.owner[over]!
  const mine = group.members.filter((c) => game.owner[c] === YOU).length
  const holder = game.held[g]!
  return (
    <div className="where" style={who < 0 ? undefined : paint(cast[who]!)}>
      <b>
        <Icon
          n={who === NOBODY ? 'flag' : who === YOU ? 'star' : 'factory'}
          tone={who === NOBODY ? 'steel' : who === YOU ? 'gold' : isHex(cast[who]!.color) ? cast[who]!.color : 'steel'}
          size={24}
        />
        {who === NOBODY ? 'Free land' : who === YOU ? 'You' : cast[who]!.name}
      </b>
      {who > YOU && <q>{cast[who]!.motto}</q>}
      {who >= 0 && (
        <small>
          {count(game.people[who]!)} people on {pc(game.share(who))} of the part
        </small>
      )}
      <small>
        {group.name.replace(/^./, (c) => c.toUpperCase())}:{' '}
        {holder === YOU
          ? 'all yours. More people, harder to take'
          : holder >= 0
            ? `all ${cast[holder]!.name}. Harder to take`
            : `${mine} of ${group.members.length} yours`}
      </small>
    </div>
  )
}

/** A ring on the land that a hint is about. */
const Pointer = ({ free }: { free: boolean }) => {
  'use no memo' // reads the live round while drawing
  const { game, labels } = must(live.play, 'play')
  const near = neighbors(game, YOU)
    .filter((t) => (t.side === NOBODY) === free && labels.place(t.aim) !== null)
    .sort((a, b) => a.density - b.density)[0]
  const at = near ? labels.place(near.aim) : null
  return (
    at && (
      <div className="tap" style={{ transform: `translate(${at[0]}px, ${at[1]}px)` }}>
        <i />
      </div>
    )
  )
}

/** One action to learn, near the bottom, above what you act with. */
export const Hint = ({ id }: { id: string }) => (
  <>
    {(id === 'land' || id === 'attack') && <Pointer free={id === 'land'} />}
    <p className="hint">
      {TOUCH && id === 'start' && <b>Tap free land to start there</b>}
      {TOUCH && id === 'land' && <b>Tap the empty land next to yours</b>}
      {TOUCH && id === 'send' && <b>Choose how many go, below</b>}
      {TOUCH && id === 'attack' && <b>Tap a neighbor to take their land</b>}
      {TOUCH && id === 'turn' && <b>Drag to turn the part, pinch to zoom</b>}
      {TOUCH && id === 'flip' && <b>Tap the small view for the other side</b>}
      {!TOUCH && id === 'start' && (
        <>
          <b>Click free land</b> to start there, or press <kbd>Space</kbd> to start at your flag
        </>
      )}
      {!TOUCH && id === 'land' && (
        <>
          <b>Click the empty land</b> next to yours
        </>
      )}
      {!TOUCH && id === 'send' && (
        <>
          <kbd>1</kbd> to <kbd>5</kbd> <b>choose how many go</b>
        </>
      )}
      {!TOUCH && id === 'attack' && (
        <>
          <b>Click a neighbor</b> to take their land
        </>
      )}
      {!TOUCH && id === 'turn' && (
        <>
          <b>Drag beside your land</b> to turn the part
        </>
      )}
      {!TOUCH && id === 'flip' && (
        <>
          <kbd>F</kbd> <b>shows the other side</b>
        </>
      )}
    </p>
  </>
)

const TAPS: Array<[ReactNode, string]> = [
  [<b key="tap">Tap</b>, 'Take land'],
  [<b key="drag">Drag</b>, 'Turn the part'],
  [<b key="pinch">Pinch</b>, 'Zoom'],
]
const KEYS: Array<[ReactNode, string]> = [
  [<kbd key="click">Click</kbd>, 'Take land'],
  [<kbd key="drag">Drag</kbd>, 'Turn the part'],
  [
    <>
      <kbd>1</kbd> to <kbd>5</kbd>
    </>,
    'How many go',
  ],
  [<kbd key="f">F</kbd>, 'Other side'],
  [<kbd key="h">H</kbd>, 'Back to your land'],
  [
    <>
      <kbd>Space</kbd> or <kbd>Esc</kbd>
    </>,
    'Pause',
  ],
  [<kbd key="r">R</kbd>, 'New round'],
]

/** The pause screen: the keys, the round so far, the way out. Beside the part, because orders can still be given. */
export const Pause = ({ title, onGo, onNew }: { title: string; onGo: () => void; onNew: () => void }) => {
  'use no memo' // reads the live round while drawing
  const { game } = must(live.play, 'play')
  return (
    <div className="hold">
      <h2>{title}</h2>
      <p>
        {game.left} of {game.sides} still in business
        <span>{clock(game.time)}</span>
      </p>
      <dl>
        {(TOUCH ? TAPS : KEYS).map(([keys, what]) => (
          <div key={what}>
            <dt>{keys}</dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>
      <div className="row">
        <button type="button" className="go" onClick={onGo}>
          <Icon n="play" tone="glass" size={24} />
          Go on
        </button>
        <button type="button" className="plain" onClick={onNew}>
          New round
        </button>
      </div>
    </div>
  )
}

/** Who had how much, from the first second to the last. */
const Chart = () => {
  'use no memo' // reads the live round while drawing
  const { game, cast, history } = must(live.play, 'play')
  const n = Math.max(2, history.length)
  // The big ones by name, everybody else as one grey crowd.
  const top = cast
    .map((_, s) => s)
    .filter((s) => s === YOU || game.tally[s]!.best > 0.05)
    .sort((a, b) => (a === YOU ? -1 : b === YOU ? 1 : game.tally[b]!.best - game.tally[a]!.best))
  const under = history.map(() => 0)
  return (
    <svg className="chart" viewBox={`0 0 ${n - 1} 100`} preserveAspectRatio="none">
      {top.map((s) => {
        const low = under.map((v, i) => `${i},${(100 - v).toFixed(1)}`).reverse()
        history.forEach((h, i) => {
          under[i]! += h[s]! * 100
        })
        return (
          <polygon
            key={s}
            points={[...under.map((v, i) => `${i},${(100 - v).toFixed(1)}`), ...low].join(' ')}
            fill={cast[s]!.color}
          />
        )
      })}
    </svg>
  )
}

export const Report = ({
  part,
  record,
  onAgain,
  onTitle,
}: {
  part: Part
  record: boolean
  onAgain: () => void
  onTitle: () => void
}) => {
  // Said once, not again at every beat of the page.
  const { chart, text, wins, winner } = useMemo(() => {
    const { game, cast } = must(live.play, 'play')
    const t = game.tally[YOU]!
    const winner = cast[game.winner ?? 0]!
    const wins = game.winner === YOU
    return {
      wins,
      winner,
      chart: <Chart />,
      text: {
        summary: game.out[YOU]
          ? `Closed after ${clock(game.time)}. ${winner.name} was the biggest.`
          : summaryOf(winner.style, part),
        left: `${game.left} of ${game.sides} still in business`,
        rows: rowsOf({
          best: t.best,
          need: game.need,
          place: wins ? 1 : game.out[YOU] ? game.place[YOU]! : game.ranking().indexOf(YOU) + 1,
          sides: game.sides,
          beat: t.beat,
          time: game.time,
          wins,
        }),
      },
    }
  }, [part])
  const verdict = wins ? VERDICT.won : VERDICT.lost
  return (
    <div className="over">
      <div className="cup">
        <Icon n={wins ? 'trophy' : 'door-open'} tone={wins ? 'gold' : 'steel'} size={72} />
        {wins && [0, 1, 2, 3, 4, 5].map((i) => <Icon key={i} n="sparkle" tone="gold" size={24} style={{ '--i': i }} />)}
      </div>
      <h2>{verdict.title}</h2>
      <p>
        {text.summary}
        {!wins && winner.grade < 2 && ' Nobody had heard of them.'}
      </p>
      <p className="still">{text.left}</p>
      {chart}
      <div className="paper">
        <b>Report · {sayName(part.name)}</b>
        <table>
          <tbody>
            {text.rows.map((r) => (
              <tr key={r[0]}>
                {r.map((c, i) => (
                  <td key={i}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <u data-won={wins}>{verdict.stamp}</u>
        {record && <p>Fastest yet at this difficulty.</p>}
      </div>
      <div className="row">
        <button type="button" className="go" onClick={onAgain}>
          <Icon n="arrow-clockwise" tone="glass" move="turn" size={28} />
          Again
        </button>
        <button type="button" className="plain" onClick={onTitle}>
          Change the setup
        </button>
      </div>
    </div>
  )
}

/** Asks once more, because there is no way back. */
export const Forget = ({ onForget }: { onForget: () => void }) => {
  const [sure, setSure] = useState(false)
  return (
    <button
      type="button"
      className="forget"
      onBlur={() => setSure(false)}
      onClick={() => {
        if (sure) {
          onForget()
        }
        setSure(!sure)
      }}
    >
      {sure ? 'Really? Wins and times on every part go' : 'Start again from nothing'}
    </button>
  )
}
