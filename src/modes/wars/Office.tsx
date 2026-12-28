import { useMemo, useState } from 'react'
import { Icon, type IconName } from '../../core/icons'
import { pickFor, type Talk } from '../../core/shoptalk'
import { ROLE } from './Hud'
import { faceOf } from './pictures'
import { kitOf, rivalAt } from './rivals'
import { AGES, CREWS, kind, LEVELS, PERKS } from './roster'
import { buyPerk, buyTwist, perkPrice, type Saved, wipe } from './save'

/* The office between battles, where a player picks the next rival and spends overtime. */

const LINES = [
  'Two shops. One part. No refunds.',
  'The job is {name}. Somebody else also has the job.',
  '{holes} holes in it, and two shops who both say they made them.',
  '{size} mm. Room for one good shop.',
  'They want it by Friday. It is always Friday.',
]

/** Between battles: who is next, how hard, and what to spend the overtime on. */
export const Office = ({
  book,
  save,
  faces,
  rung,
  top,
  setRung,
  start,
  talk,
}: {
  book: Saved
  save: (s: Saved) => void
  faces: Record<string, string>
  rung: number
  top: number
  setRung: (n: number) => void
  start: () => void
  talk: Talk
}) => {
  const rival = rivalAt(rung)
  const line = useMemo(() => pickFor(LINES, talk), [talk])
  const [age, setAge] = useState(0)
  const [sure, setSure] = useState(false)
  const first = book.battles === 0
  const kit = kitOf(rival, book.level)
  const bought: Array<[IconName, string]> = [
    ...PERKS.filter((p) => kit[p.id]).map((p): [IconName, string] => [p.icon, p.what(kit[p.id])]),
    ...kit.twists.slice(0, 3).map((id): [IconName, string] => ['star', kind[id].twist.name]),
    ...(kit.twists.length > 3 ? [['star', `and ${kit.twists.length - 3} more like that`] as [IconName, string]] : []),
  ]
  return (
    <div className="office" data-first={first}>
      <h1>
        <i>SHOP</i> WARS
      </h1>
      <p className="line">{line}</p>
      <div className="desk">
        <section className="rival" style={{ '--c': rival.color } as React.CSSProperties}>
          <img src={faceOf(rival)} alt="" />
          <small>{rung < 8 ? `Shop ${rung + 1} of 8` : `Merger ${rung - 7}`}</small>
          <h2>{rival.name}</h2>
          <p className="motto">{rival.motto}</p>
          <p>
            <b>What they do</b>
            {rival.habit}
          </p>
          <p>
            <b>What the foreman says</b>
            {rival.tip}
          </p>
          {!first && (
            <p className="kit">
              <b>What they have bought</b>
              {bought.length
                ? bought.map(([n, t]) => (
                    <span key={t}>
                      <Icon n={n} size={20} />
                      {t}
                    </span>
                  ))
                : 'Nothing. It shows.'}
            </p>
          )}
          <nav>
            {Array.from({ length: Math.max(8, top + 1) }, (_, i) => i)
              .slice(Math.max(0, Math.max(8, top + 1) - 12))
              .map((i) => (
                <button
                  key={i}
                  data-on={i === rung}
                  data-done={i < top}
                  disabled={i > top}
                  title={i > top ? 'Beat the one before first' : rivalAt(i).name}
                  onClick={() => setRung(i)}
                >
                  {i < top ? <Icon n="check" tone="none" size={18} /> : i + 1}
                </button>
              ))}
          </nav>
        </section>
        {!first && (
          <section className="overtime">
            <header>
              <h2>Overtime</h2>
              <strong data-live>
                <Icon n="clock" tone="gold" size={30} />
                {book.hours}
              </strong>
            </header>
            <div className="perks">
              {PERKS.map((p) => {
                const n = book.up[p.id]
                const price = perkPrice(book, p.id)
                return (
                  <button
                    key={p.id}
                    disabled={price === undefined || book.hours < price}
                    onClick={() => save(buyPerk(book, p.id))}
                  >
                    <Icon n={p.icon} size={34} />
                    <b>{p.name}</b>
                    <small>{p.what(Math.max(1, Math.min(5, n + 1)))}</small>
                    <i>
                      {[0, 1, 2, 3, 4].map((k) => (
                        <u key={k} data-on={k < n} />
                      ))}
                    </i>
                    <em>
                      {price === undefined ? (
                        'All of it'
                      ) : (
                        <>
                          <Icon n="clock" tone="gold" size={18} />
                          {price}
                        </>
                      )}
                    </em>
                  </button>
                )
              })}
            </div>
            <nav className="ages">
              {AGES.map((a, i) => (
                <button key={a.name} data-on={i === age} onClick={() => setAge(i)}>
                  {a.name}
                </button>
              ))}
            </nav>
            <div className="twists">
              {CREWS[age].map((k) => {
                const have = book.up.twists.includes(k.id)
                return (
                  <button
                    key={k.id}
                    data-have={have}
                    disabled={have || book.hours < k.twist.cost}
                    onClick={() => save(buyTwist(book, k.id))}
                  >
                    <img src={faces[k.id]} alt="" />
                    <span>
                      <b>{k.twist.name}</b>
                      <small>
                        <Icon n={ROLE[k.role].icon} tone="gold" size={18} />
                        {k.name}. {k.twist.what}
                      </small>
                    </span>
                    <em>
                      {have ? (
                        <Icon n="star" size={26} />
                      ) : (
                        <>
                          <Icon n="clock" tone="gold" size={18} />
                          {k.twist.cost}
                        </>
                      )}
                    </em>
                  </button>
                )
              })}
            </div>
          </section>
        )}
      </div>
      <div className="levels">
        {LEVELS.map((l) => (
          <button key={l.id} data-on={book.level === l.id} onClick={() => save({ ...book, level: l.id })}>
            {l.name}{' '}
            <small>
              {l.what}
              {l.pay !== 1 ? `, pays × ${l.pay}` : ''}
            </small>
          </button>
        ))}
      </div>
      <button className="go" onClick={start}>
        OPEN FOR BUSINESS
      </button>
      <p className="keys">
        <span>
          <kbd>1</kbd>
          <kbd>2</kbd>
          <kbd>3</kbd> hire
        </span>
        <span>
          <kbd>A</kbd>
          <kbd>S</kbd>
          <kbd>D</kbd> back, hold, attack
        </span>
        <span>
          <kbd>6</kbd>
          <kbd>7</kbd>
          <kbd>8</kbd> turrets
        </span>
        <span>
          <kbd>Space</kbd> special
        </span>
        <span>
          <kbd>P</kbd> pause
        </span>
        {!first && (
          <button
            className="wipe"
            onClick={() => {
              if (sure) {
                save(wipe())
                setRung(0)
              }
              setSure(!sure)
            }}
            onBlur={() => setSure(false)}
          >
            {sure ? 'Really? Everything goes' : 'Start again from nothing'}
          </button>
        )}
      </p>
    </div>
  )
}
