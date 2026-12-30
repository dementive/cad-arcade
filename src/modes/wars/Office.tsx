import { useState } from 'react'
import { Icon } from '../../core/icons'
import { ROLE } from './Hud'
import { faceOf } from './pictures'
import { rivalAt } from './rivals'
import { AGES, CREWS, LEVELS, PERKS } from './roster'
import { buyPerk, buyTwist, perkPrice, type Saved, wipe } from './save'

/* The office between battles, where a player picks the next rival and spends overtime. */

/** Between battles: who is next, how hard, and what to spend the overtime on. */
export const Office = ({
  book,
  save,
  faces,
  rung,
  top,
  setRung,
  start,
}: {
  book: Saved
  save: (s: Saved) => void
  faces: Record<string, string>
  rung: number
  top: number
  setRung: (n: number) => void
  start: () => void
}) => {
  const rival = rivalAt(rung)
  const [age, setAge] = useState(0)
  const [sure, setSure] = useState(false)
  const first = book.battles === 0
  return (
    <div className="office" data-first={first}>
      <h1>
        <i>SHOP</i> WARS
      </h1>
      <p className="line">They want it by Friday. It is always Friday.</p>
      <div className="desk">
        <section className="rival" style={{ '--c': rival.color }}>
          <img src={faceOf(rival)} alt="" />
          <small>{rung < 8 ? `Shop ${rung + 1} of 8` : `Merger ${rung - 7}`}</small>
          <h2>{rival.name}</h2>
          <p className="motto">{rival.motto}</p>
          <p>{rival.tip}</p>
          <nav>
            {Array.from({ length: Math.max(8, top + 1) }, (_, i) => i)
              .slice(Math.max(0, Math.max(8, top + 1) - 12))
              .map((i) => (
                <button
                  type="button"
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
                    type="button"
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
                <button type="button" key={a.name} data-on={i === age} onClick={() => setAge(i)}>
                  {a.name}
                </button>
              ))}
            </nav>
            <div className="twists">
              {CREWS[age]!.map((k) => {
                const have = book.up.twists.includes(k.id)
                return (
                  <button
                    type="button"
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
          <button
            type="button"
            key={l.id}
            data-on={book.level === l.id}
            title={l.what}
            onClick={() => save({ ...book, level: l.id })}
          >
            <b>{l.id[0]!.toUpperCase() + l.id.slice(1)}</b>
            <i>{l.name}</i>
            {l.pay !== 1 && <small>× {l.pay}</small>}
          </button>
        ))}
      </div>
      <button type="button" className="go" onClick={start}>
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
          <kbd>D</kbd> orders
        </span>
        <span>
          <kbd>6</kbd>
          <kbd>7</kbd>
          <kbd>8</kbd> turrets
        </span>
        <span>
          <kbd>Space</kbd> special
        </span>
      </p>
      {!first && (
        <button
          type="button"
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
    </div>
  )
}
