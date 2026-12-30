/*
 * The two places where the city talks to the player in words: one notice (something changed, top center under the bars)
 * and one hint (how to do it, bottom center). `Talk` is what the game code calls; `Messages` draws it, once per screen.
 */
import { type FC, useEffect, useRef } from 'react'
import { useHint, useNotice } from '../../../core/notice'

type Say = { tone?: 'plain' | 'good' | 'bad'; rank?: number | undefined; life?: number | undefined; act?: () => void }
type Ears = {
  say: (text: string, o: Say) => void
  ask: (text: string) => void
  done: (text: string) => void
  clear: () => void
}

export class Talk {
  private ears: Ears | null = null
  private readonly later: Array<[number, (e: Ears) => void]> = []
  /** What a notice does when it is clicked. */
  readonly acts = new Map<string, () => void>()
  private put(f: (e: Ears) => void) {
    if (this.ears) {
      f(this.ears)
    } else {
      this.later.push([performance.now(), f])
    }
  }
  /** Something changed. Longer words stay a little longer. */
  say(text: string, o: Say = {}) {
    if (o.act) {
      this.acts.set(text, o.act)
    }
    this.put((e) => e.say(text, { ...o, life: o.life ?? Math.min(4000, 2200 + text.length * 40) }))
  }
  /** How to do something: `[Space]` is drawn as a key. Shown once, ever. */
  ask(text: string) {
    this.put((e) => e.ask(text))
  }
  /** It was done: the hint goes at once. */
  done(text: string) {
    this.put((e) => e.done(text))
  }
  clear() {
    this.later.length = 0
    this.ears?.clear()
  }
  bind(e: Ears | null) {
    this.ears = e
    if (!e) {
      return
    }
    const now = performance.now()
    for (const [at, f] of this.later) {
      if (now - at < 6000) {
        f(e)
      }
    }
    this.later.length = 0
  }
}

const keys = (text: string) =>
  text.split(/(\[[^\]]+\])/).map((s, i) => (s.startsWith('[') ? <kbd key={i}>{s.slice(1, -1)}</kbd> : s))

export const Messages: FC<{ talk: Talk; game: string }> = ({ talk, game }) => {
  'use no memo' // reads the live talk while drawing: its acts change under it
  const { notice, say, clear } = useNotice()
  const { hint, ask, learned } = useHint(game)
  useEffect(() => {
    talk.bind({
      say: (text, { act: _, ...o }) => say(text, o),
      ask,
      done: learned,
      clear,
    })
    return () => talk.bind(null)
  }, [talk, say, ask, learned, clear])
  // A hint that was shown has been read: not again.
  const was = useRef<string | null>(null)
  useEffect(() => {
    if (was.current && hint !== was.current) {
      learned(was.current)
    }
    was.current = hint
  }, [hint, learned])
  const act = notice && talk.acts.get(notice.text)
  return (
    <>
      {notice &&
        (act ? (
          <button type="button" className="notice" data-tone={notice.tone} key={notice.id} onClick={act}>
            {notice.text}
          </button>
        ) : (
          <p className="notice" data-tone={notice.tone} key={notice.id}>
            {notice.text}
          </p>
        ))}
      {hint && (
        <p className="hint" key={hint}>
          {keys(hint)}
        </p>
      )}
    </>
  )
}
