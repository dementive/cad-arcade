// The panels over a round: the share bar, the leaderboard, the orders, the lesson and the end report.
import { type CSSProperties, useMemo, useState } from 'react'
import { Icon } from '../../core/icons'
import type { Part } from '../../core/part'
import { sayName } from '../../core/shoptalk'
import { neighbors } from './bots'
import { count } from './labels'
import { live } from './live'
import { SHARES } from './play'
import type { Side } from './sides'
import { NOBODY, YOU } from './sim'
import { rowsOf, summaryOf, VERDICT } from './words'

// The round is read from `live`, not handed down: React would compare all of it on every beat.

export const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
const paint = (s: Side) => ({ '--c': s.color, '--k': s.ink }) as CSSProperties
const pc = (v: number) => (v >= 0.0995 ? `${Math.round(v * 100)}%` : `${(v * 100).toFixed(1)}%`)

/** The whole part as a bar: you from the left, the others behind each other, and how far you have to get. */
export const Shares = () => {
  const { game, cast } = live.play!
  const order = game.ranking().filter((s) => s !== YOU && game.share(s) > 0.004)
  if (!game.out[YOU]) order.unshift(YOU)
  // One element in stripes, in steps of a fifth of a percent: dozens that change their width all the time are slow in Firefox.
  let at = 0
  const words: Array<{ s: number; x: number; share: number }> = []
  const stripes = order.map((s) => {
    const from = at
    const share = game.share(s)
    at += Math.round(share * 500) / 5
    if (share > (s === YOU ? 0.11 : 0.13)) words.push({ s, x: (from + at) / 2, share })
    return `${cast[s].color} ${from.toFixed(1)}% ${(at - 0.15).toFixed(1)}%, #0b1020 ${(at - 0.15).toFixed(1)}% ${at.toFixed(1)}%`
  })
  return (
    <div className="shares">
      <div
        className="bar"
        style={{ backgroundImage: `linear-gradient(90deg, ${stripes.join(', ')}, #2a3245 ${at.toFixed(1)}%)` }}
      >
        {words.map(({ s, x, share }) => (
          <em key={s} style={{ left: `${x.toFixed(1)}%`, color: cast[s].ink }}>
            {s === YOU ? 'You ' : ''}
            {Math.round(share * 100)}%
          </em>
        ))}
        <u style={{ left: `${game.need * 100}%` }} />
      </div>
      <small style={{ left: `${game.need * 100}%` }}>{Math.round(game.need * 100)}% wins</small>
    </div>
  )
}

/** The biggest five, and you wherever you are. */
export const Board = () => {
  const { game, cast } = live.play!
  const order = game.ranking()
  const me = order.indexOf(YOU)
  const rows = order.slice(0, 5).map((s, i) => [s, i + 1])
  if (me > 4) rows.push([YOU, me + 1])
  return (
    <ol className="board">
      {rows.map(([s, place]) => (
        <li key={s} className={s === YOU ? 'you' : undefined} style={paint(cast[s])}>
          <i>{place}</i>
          <b>{s === YOU ? 'You' : cast[s].name}</b>
          <span>{pc(game.share(s))}</span>
        </li>
      ))}
      <li className="left">
        {game.left} of {game.sides} still in business
      </li>
    </ol>
  )
}

/** How many go with the next order, and how many there are. */
export const Send = () => {
  const play = live.play!
  const { game } = play
  const people = game.people[YOU]
  const cap = game.cap(YOU)
  const full = Math.min(1, people / cap)
  return (
    <div className="send">
      <div className="pool" data-full={people > cap * 0.9}>
        <u style={{ transform: `scaleX(${full.toFixed(3)})` }} />
        <span style={{ transform: `scaleX(${(full * (1 - SHARES[play.share])).toFixed(3)})` }} />
        <b>
          <Icon n="users-three" tone="glass" size={22} />
          {count(people)} people
        </b>
        <small>{people > cap * 0.9 ? 'No room for more. Send some.' : `room for ${count(cap)}`}</small>
      </div>
      <div className="shares-of">
        <em>Send</em>
        {SHARES.map((s, i) => (
          <button key={s} data-on={i === play.share} onClick={() => play.setShare(i)}>
            <kbd>{i + 1}</kbd>
            {Math.round(s * 100)}%
          </button>
        ))}
      </div>
    </div>
  )
}

/** Who is on the way, yours and theirs. A click calls yours back, or shows you where theirs is. */
export const Fronts = () => {
  const play = live.play!
  const { game, cast } = play
  const mine = game.pushes.filter((p) => p.who === YOU).slice(-4)
  const theirs = game.pushes
    .filter((p) => p.target === YOU)
    .sort((a, b) => b.n - a.n)
    .slice(0, 4)
  if (!mine.length && !theirs.length) return null
  return (
    <div className="fronts">
      {theirs.map((p) => (
        <button
          key={p.id}
          className="in"
          style={paint(cast[p.who])}
          onClick={() => {
            const c = play.front(p.who)
            if (c >= 0) play.goTo(c)
          }}
        >
          <i />
          <Icon n="sword" tone="gold" size={20} />
          <b>{cast[p.who].name}</b> attacks with {count(p.n)}
        </button>
      ))}
      {mine.map((p) => (
        <button
          key={p.id}
          style={p.target === NOBODY ? undefined : paint(cast[p.target])}
          onClick={() => {
            game.recall(p)
            play.onSound('cancel')
          }}
        >
          <i />
          <b>{count(p.n)}</b> {p.target === NOBODY ? 'on free land' : `at ${cast[p.target].name}`}
          <Icon n="arrow-u-up-left" tone="glass" size={18} />
        </button>
      ))}
    </div>
  )
}

/** Who and what is under the mouse. */
export const Where = () => {
  const play = live.play!
  const { game, cast, over } = play
  if (over < 0 || play.pulling) return null
  const g = live.board!.cells[over].group
  const group = live.groups[g]
  const who = game.owner[over]
  const mine = group.members.filter((c) => game.owner[c] === YOU).length
  const holder = game.held[g]
  return (
    <div className="where" style={who < 0 ? undefined : paint(cast[who])}>
      <b>
        <Icon
          n={who === NOBODY ? 'flag' : who === YOU ? 'star' : 'factory'}
          tone={who === NOBODY ? 'steel' : who === YOU ? 'gold' : (cast[who].color as `#${string}`)}
          size={24}
        />
        {who === NOBODY ? 'Free land' : who === YOU ? 'You' : cast[who].name}
      </b>
      {who > YOU && <q>{cast[who].motto}</q>}
      {who >= 0 && (
        <small>
          {count(game.people[who])} people on {pc(game.share(who))} of the part
        </small>
      )}
      <small>
        {group.name.replace(/^./, (c) => c.toUpperCase())}:{' '}
        {holder === YOU
          ? 'all yours. More people, harder to take'
          : holder >= 0
            ? `all ${cast[holder].name}. Harder to take`
            : `${mine} of ${group.members.length} yours`}
      </small>
    </div>
  )
}

/** The first minutes: shows the next thing to do by doing it, and goes away once it has been done. */
export const Lesson = ({ step }: { step: number }) => {
  const play = live.play!
  const { game, labels } = play
  if (step === 0)
    return (
      <p className="hint">
        <b>Click free land</b> to start there, or press <kbd>Space</kbd> to start at your flag.
      </p>
    )
  if (step === 1 || step === 3) {
    const near = neighbors(game, YOU)
      .filter((t) => (t.side === NOBODY) === (step === 1) && labels.place(t.aim))
      .sort((a, b) => a.density - b.density)[0]
    const at = near && labels.place(near.aim)
    return (
      <>
        {at && (
          <div className="tap" style={{ transform: `translate(${at[0]}px, ${at[1]}px)` }}>
            <i />
          </div>
        )}
        <p className="hint">
          {step === 1 ? (
            <>
              <b>Click the empty land</b> next to yours. More land brings more people.
            </>
          ) : (
            <>
              <b>Click a neighbor</b> to take their land. The fewer people they have, the cheaper it is.
            </>
          )}
        </p>
      </>
    )
  }
  return (
    <p className="hint">
      {step === 2 ? (
        <>
          <kbd>1</kbd> to <kbd>5</kbd> <b>choose how many go.</b> Whoever stays home defends.
        </>
      ) : (
        <>
          <b>Drag beside your land</b> to turn the part. <kbd>F</kbd> shows the other side.
        </>
      )}
    </p>
  )
}

/** Who had how much, from the first second to the last. */
const Chart = () => {
  const { game, cast, history } = live.play!
  const n = Math.max(2, history.length)
  // The big ones by name, everybody else as one grey crowd.
  const top = cast
    .map((_, s) => s)
    .filter((s) => s === YOU || game.tally[s].best > 0.05)
    .sort((a, b) => (a === YOU ? -1 : b === YOU ? 1 : game.tally[b].best - game.tally[a].best))
  const under = history.map(() => 0)
  return (
    <svg className="chart" viewBox={`0 0 ${n - 1} 100`} preserveAspectRatio="none">
      {top.map((s) => {
        const low = under.map((v, i) => `${i},${(100 - v).toFixed(1)}`).reverse()
        history.forEach((h, i) => {
          under[i] += h[s] * 100
        })
        return (
          <polygon
            key={s}
            points={[...under.map((v, i) => `${i},${(100 - v).toFixed(1)}`), ...low].join(' ')}
            fill={cast[s].color}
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
    const { game, cast } = live.play!
    const t = game.tally[YOU]
    const winner = cast[game.winner ?? 0]
    const wins = game.winner === YOU
    return {
      wins,
      winner,
      chart: <Chart />,
      text: {
        summary: game.out[YOU]
          ? `Closed after ${clock(game.time)}. ${winner.name} was the biggest.`
          : summaryOf(winner.style, part),
        rows: rowsOf(
          {
            best: t.best,
            need: game.need,
            place: wins ? 1 : game.out[YOU] ? game.place[YOU] : game.ranking().indexOf(YOU) + 1,
            sides: game.sides,
            beat: t.beat,
            lost: t.lost,
            taken: t.taken,
            fell: t.fell,
            time: game.time,
            wins,
          },
          part,
        ),
      },
    }
  }, [part])
  const verdict = wins ? VERDICT.won : VERDICT.lost
  return (
    <div className="over">
      <div className="cup">
        <Icon n={wins ? 'trophy' : 'door-open'} tone={wins ? 'gold' : 'steel'} size={72} />
        {wins &&
          [0, 1, 2, 3, 4, 5].map((i) => (
            <Icon key={i} n="sparkle" tone="gold" size={24} style={{ '--i': i } as CSSProperties} />
          ))}
      </div>
      <h2>{verdict.title}</h2>
      <p>
        {text.summary}
        {!wins && winner.grade < 2 && ' Nobody had heard of them.'}
      </p>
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
        <button className="go" onClick={onAgain}>
          <Icon n="arrow-clockwise" tone="glass" move="turn" size={28} />
          Again
        </button>
        <button className="plain" onClick={onTitle}>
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
      className="forget"
      onBlur={() => setSure(false)}
      onClick={() => {
        if (sure) onForget()
        setSure(!sure)
      }}
    >
      {sure ? 'Really? Wins and times on every part go' : 'Start again from nothing'}
    </button>
  )
}
