/* Esc in a game: its keys, a restart where that makes sense, and the way back to looking. */
import type { FC } from 'react'
import { Icon } from '../../../core/icons'
import type { Game } from '../play/play'

export const Pause: FC<{ game: Game; resume: () => void; leave: () => void }> = ({ game, resume, leave }) => {
  'use no memo' // reads the live game while drawing
  const { note, restart, other } = game.pause
  return (
    <div className="pause" role="dialog" aria-label="Paused" onPointerDown={(e) => e.stopPropagation()}>
      <section>
        <h2>Paused</h2>
        {game.help.length > 0 && (
          <dl>
            {game.help.map(([k, what]) => (
              <div key={k + what}>
                <dt>
                  {k.split(' ').map((q) => (
                    <kbd key={q}>{q}</kbd>
                  ))}
                </dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        )}
        {note && <p className="note">{note}</p>}
        <footer>
          <button type="button" className="main" onClick={resume}>
            <Icon n="play" tone="white" size={22} />
            Resume
            <kbd>Esc</kbd>
          </button>
          {restart && (
            <button
              type="button"
              onClick={() => {
                restart()
                resume()
              }}
            >
              <Icon n="arrows-clockwise" tone="white" size={22} />
              Restart
            </button>
          )}
          {other && (
            <button
              type="button"
              onClick={() => {
                other.run()
                resume()
              }}
            >
              {other.label}
            </button>
          )}
          <button type="button" onClick={leave}>
            <Icon n="eye" tone="sky" size={22} />
            Back to Look
          </button>
        </footer>
      </section>
    </div>
  )
}
