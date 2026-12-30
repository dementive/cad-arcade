// The page around every game: the part list and game menu, dropped files, and the chosen game on the chosen part.
import { must } from './core/must'
import { escapePauses } from './core/Pause'
import { type ComponentType, type DragEvent, useCallback, useEffect, useRef, useState } from 'react'
import { BUILT_IN, DEFAULT_PART, baseId, listLocal, partLabel } from './core/names'
import { asset } from './core/asset'
import { type Handed, closeArcade, hosted, onHanded } from './core/host'
import type { Part } from './core/part'
import { isMuted, setMuted } from './core/sound'
import { Icon } from './core/icons'
import { Loading } from './core/Loading'
import { closed, doing } from './core/trace'
import { MODES, type ModeProps } from './modes'
import { toolpathKeyIsSet } from './core/toolpath'

/** Everything 3D comes after the page itself is up. */
const getLibrary = () => import('./core/library')
type Library = Awaited<ReturnType<typeof getLibrary>>
const getPreview = () => import('./Preview').then((m) => m.Preview)
/** The reader for CAD files is large: on its way as soon as somebody looks for one. */
const getReader = () => import('./core/import').then((m) => m.cadReader())
/** What is wanted next, asked for before it is: a failure shows when it is opened. */
const early = (job: Promise<unknown>) => void job.catch(() => {})

const param = (name: string) => new URLSearchParams(location.search).get(name)

/** Sets or clears URL parameters, so a link opens the same game on the same part. */
const go = (changes: Record<string, string | null>) => {
  const url = new URL(location.href)
  if ('mode' in changes) {
    for (const key of new Set(url.searchParams.keys())) {
      if (key !== 'part') {
        url.searchParams.delete(key)
      }
    }
  }
  for (const [key, value] of Object.entries(changes)) {
    if (value !== null && value !== '') {
      url.searchParams.set(key, value)
    } else {
      url.searchParams.delete(key)
    }
  }
  // Inside another page, that page's Back button is its own.
  history[hosted ? 'replaceState' : 'pushState'](null, '', url)
}

export const App = () => {
  const [part, setPart] = useState<Part | null>(null)
  const [game, setGame] = useState<{ id: string; Play: ComponentType<ModeProps> } | null>(null)
  const [Preview, setPreview] = useState<ComponentType<ModeProps> | null>(null)
  const [lib, setLib] = useState<Library | null>(null)
  const [file, setFile] = useState(() => param('part'))
  const [library, setLibrary] = useState<{ folder: string; files: Array<string> }>({ folder: '', files: [] })
  const [busy, setBusy] = useState<string | null>('part')
  const [error, setError] = useState<string | null>(null)
  /** Until it is touched away: that the phone closed the page, and where. The game that did it is not opened again by itself. */
  const [note, setNote] = useState(closed)
  const [modeId, setModeId] = useState(() => (closed === null ? param('mode') : ''))
  const [mute, setMute] = useState(isMuted)
  const turn = useRef(0)
  const picker = useRef<HTMLInputElement>(null)
  const asked = useRef(0)
  const [leaving, setLeaving] = useState(false)
  const [hasKey, setHasKey] = useState(false)
  /** The part from the page around the arcade. A newer result for it waits here for the running game to end. */
  const [handed, setHanded] = useState<Part | null>(null)
  const waiting = useRef<Part | null>(null)
  const [news, setNews] = useState<string | null>(null)
  const playing = useRef<Part | null>(null)
  useEffect(() => {
    playing.current = part
  }, [part])
  /** Counts restarts, so a game starts again on a part it already has. */
  const [round, setRound] = useState(0)
  /** The analysis with Toolpath that is running: what it is doing, and how to stop it. */
  const [analysis, setAnalysis] = useState<{ id: string; step: string; stop: AbortController } | null>(null)

  const load = useCallback(async (name: string, open: (from: Library) => Promise<Part>) => {
    turn.current += 1
    const mine = turn.current
    setBusy(name)
    setError(null)
    try {
      const from = await getLibrary()
      const next = await open(from)
      if (mine === turn.current) {
        setLib(from)
        setPart(next)
      }
    } catch (cause) {
      if (mine === turn.current) {
        setError(`${name}: ${cause instanceof Error ? cause.message : String(cause)}`)
      }
    }
    if (mine === turn.current) {
      setBusy(null)
    }
  }, [])

  const choose = (next: string | null) => {
    go({ part: next })
    setFile(next)
    void load(partLabel(next), (from) => from.openLocal(next))
  }

  const analyze = async (target: Part) => {
    const stop = new AbortController()
    const id = baseId(target)
    setAnalysis({ id, step: 'Starting', stop })
    try {
      const next = await (
        await getLibrary()
      ).analyzePart(target, (step) => setAnalysis({ id, step, stop }), stop.signal)
      setPart((now) => (now && baseId(now) === id ? next : now))
    } catch (cause) {
      if (!stop.signal.aborted) {
        setError(cause instanceof Error ? cause.message : 'The analysis did not finish.')
      }
    }
    setAnalysis(null)
  }

  /** Puts the newer result under the games. */
  const takeNews = useCallback(() => {
    if (!waiting.current) {
      return
    }
    setPart(waiting.current)
    setRound((n) => n + 1)
    waiting.current = null
    setNews(null)
  }, [])

  const openMode = useCallback(
    (id: string | null) => {
      go({ mode: id })
      setModeId(id)
      setNote(null)
      if (!id) {
        takeNews()
      }
    },
    [takeNews],
  )

  const openFiles = (files: Array<File>) => {
    if (files.length === 0) {
      return
    }
    go({ part: null })
    setFile('')
    void load(files[0]!.name, (from) => from.openDropped(files))
  }

  useEffect(() => {
    void listLocal().then(setLibrary)
    void toolpathKeyIsSet().then(setHasKey)
    const first = param('part')
    if (!hosted) {
      // oxlint-disable-next-line react/set-state-in-effect -- opens the first part when the page opens
      void load(partLabel(first), (from) => from.openLocal(first))
    }
    const onPop = () => {
      setModeId(param('mode'))
      setFile((now) => {
        const next = param('part')
        if (next !== now) {
          void load(partLabel(next), (from) => from.openLocal(next))
        }
        return next
      })
    }
    // One press could be a slip of the finger, and leaving ends the round.
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape' || e.repeat) {
        return
      }
      if (!param('mode')) {
        if (hosted) {
          closeArcade()
        }
        return
      }
      if (escapePauses()) {
        return
      }
      clearTimeout(asked.current)
      if (asked.current !== 0) {
        asked.current = 0
        setLeaving(false)
        openMode(null)
        return
      }
      setLeaving(true)
      asked.current = window.setTimeout(() => {
        asked.current = 0
        setLeaving(false)
      }, 2500)
    }
    window.addEventListener('popstate', onPop)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('keydown', onKey)
    }
  }, [load, openMode])

  useEffect(() => {
    if (!hosted) {
      return
    }
    // A page that puts the arcade in a frame and hands over nothing gets the arcade as it is.
    const alone = setTimeout(() => void load(partLabel(null), (from) => from.openLocal(null)), 5000)
    let latest = 0
    const hand = async (given: Handed) => {
      clearTimeout(alone)
      latest += 1
      const mine = latest
      if (mine === 1) {
        setFile('')
        await load(given.name, async (from) => {
          const next = await from.openHanded(given)
          setHanded(next)
          return next
        })
        return
      }
      const next = await (await getLibrary()).openHanded(given).catch((cause: unknown) => {
        console.warn('This result does not open.', cause)
        return null
      })
      if (next === null || mine !== latest) {
        return
      }
      setHanded(next)
      // Somebody may have picked another part meanwhile.
      if (playing.current && !baseId(playing.current).startsWith('handed:')) {
        return
      }
      waiting.current = next
      if (param('mode')) {
        setNews(given.plan ? 'Plan ready' : 'Analysis done')
      } else {
        takeNews()
      }
    }
    const stop = onHanded((given) => {
      void hand(given)
    })
    return () => {
      clearTimeout(alone)
      stop()
    }
  }, [load, takeNews])

  const mode = MODES.find((m) => m.id === modeId)
  // Not with `lazy`: React holds back what comes after a loading screen for 0.3 s.
  useEffect(() => {
    let on = true
    const failed = (cause: unknown) => {
      if (on) {
        setError(cause instanceof Error ? cause.message : String(cause))
      }
    }
    if (mode) {
      mode.open().then((Play) => on && setGame({ id: mode.id, Play }), failed)
    } else {
      getPreview().then((It) => on && setPreview(() => It), failed)
    }
    return () => {
      on = false
    }
  }, [mode])
  useEffect(() => {
    if (!mode) {
      doing(null)
    }
  }, [mode])
  useEffect(() => {
    // The chip lets go of pictures that nobody shows any more, too: those are not on the page.
    const lost = () => setError('The graphics of this device gave up. Reload the page to try again.')
    document.addEventListener('webglcontextlost', lost, true)
    return () => document.removeEventListener('webglcontextlost', lost, true)
  }, [])
  const dismiss = () => {
    setError(null)
    setNote(null)
  }
  const groups = new Map<string, Array<string>>()
  for (const f of library.files) {
    const folder = f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : 'parts'
    groups.set(folder, [...(groups.get(folder) ?? []), f])
  }
  const folders = [...groups]
  return (
    <div
      className="app"
      onDragOver={(e) => e.preventDefault()}
      onDragEnter={() => early(getReader())}
      onDrop={(e: DragEvent) => {
        e.preventDefault()
        openFiles([...e.dataTransfer.files])
      }}
    >
      {(error ?? note) !== null && (
        <div
          className="error"
          role="button"
          tabIndex={0}
          onClick={dismiss}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              dismiss()
            }
          }}
        >
          {error ?? note}
        </div>
      )}
      {mode &&
        (part && !busy && game?.id === mode.id ? (
          <game.Play key={`${part.id}/${round}`} part={part} />
        ) : (
          <Loading
            title={mode.title}
            icon={mode.icon}
            move={mode.move}
            color={mode.color}
            line={busy !== null ? `Loading ${busy}…` : undefined}
          />
        ))}
      {mode && (
        <button
          type="button"
          className="back"
          data-leaving={leaving}
          data-news={!!news}
          onClick={() => openMode(null)}
          title={news ? `${news}. All games (Esc)` : 'All games (Esc)'}
          aria-label="All games"
        >
          {leaving ? 'Esc again to leave' : <Icon n="squares-four" tone="sky" size={24} />}
        </button>
      )}
      {mode && news && (
        <div className="landed" role="status" key={news}>
          <Icon n="check-circle" tone="green" size={20} />
          <b>{news}</b>
          <button type="button" onClick={takeNews}>
            Restart with it
          </button>
          <button type="button" onClick={closeArcade}>
            Back to Quoting
          </button>
        </div>
      )}
      {!mode && (
        <a
          className="code"
          href="https://github.com/dementive/cad-arcade"
          target="_blank"
          rel="noreferrer"
          title="Code on GitHub"
          aria-label="Code on GitHub"
        >
          <Icon n="github-logo" tone="white" size={24} />
        </a>
      )}
      {hosted && !mode && (
        <button type="button" className="leave" onClick={closeArcade} title="Back to Quoting (Esc)">
          <Icon n="arrow-u-up-left" tone="sky" size={20} />
          Back to Quoting
        </button>
      )}
      {!mode && (
        <main className="menu">
          <div className="preview">{part && Preview && <Preview part={part} />}</div>
          <h1>CAD ARCADE</h1>
          <div className="cards">
            {MODES.filter((m) => !m.soon).map((m) => (
              <button
                type="button"
                key={m.id}
                className="card"
                disabled={!!busy && !!part}
                onPointerEnter={() => early(m.open())}
                onFocus={() => early(m.open())}
                style={{ '--c': m.color }}
                onClick={() => openMode(m.id)}
              >
                <img src={asset(`cards/${m.id}.webp`)} alt="" draggable={false} />
                <i>
                  <Icon n={m.icon} move={m.move} tone={m.color} size={26} />
                </i>
                <span>
                  <b>{m.title}</b>
                  <small>{m.blurb}</small>
                </span>
              </button>
            ))}
          </div>
          <aside className="parts">
            <header>
              <b>Parts</b>
              <button
                type="button"
                onClick={() => {
                  must(picker.current, 'current').click()
                  early(getReader())
                }}
              >
                <Icon n="folder-open" tone="gold" size={20} />
                Open file…
              </button>
              <input
                ref={picker}
                type="file"
                hidden
                multiple
                onChange={(e) => {
                  openFiles([...must(e.target.files, 'files')])
                  e.target.value = ''
                }}
              />
            </header>
            <div className="list">
              {handed && (
                <button
                  type="button"
                  aria-pressed={!!part && baseId(part) === baseId(handed)}
                  onClick={() => {
                    setFile('')
                    setPart(handed)
                  }}
                >
                  {handed.name} <small>from Quoting</small>
                </button>
              )}
              {BUILT_IN.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  aria-pressed={(file ?? DEFAULT_PART) === p.id}
                  onClick={() => choose(p.id)}
                >
                  {p.name} <small>built in</small>
                </button>
              ))}
              {folders.map(([folder, files]) => (
                <section key={folder}>
                  <h2>{folder}</h2>
                  {files.map((f) => (
                    <button type="button" key={f} aria-pressed={file === f} onClick={() => choose(f)}>
                      {must(f.split('/').pop()).replace(/\.[^.]+$/, '')}
                    </button>
                  ))}
                </section>
              ))}
            </div>
          </aside>
          <footer className="now">
            <b>{busy ? `Loading ${must(busy.split('/').pop())}…` : part?.name}</b>
            {part && (
              <small>
                {part.size
                  .toArray()
                  .map((v) => +(v / part.scale).toFixed(v / part.scale < 10 ? 1 : 0))
                  .join(' × ')}{' '}
                mm
              </small>
            )}
            {part?.shop && (
              <small className="saved" title="This part has a Toolpath API result: its features and machining plan.">
                <Icon n="cloud-check" tone="steel" size={16} />
                Toolpath result
              </small>
            )}
            {hasKey && part && lib?.canAnalyze(part) && !busy && (!analysis || analysis.id === baseId(part)) && (
              <span className="analyze" data-running={!!analysis}>
                {analysis ? (
                  <>
                    <small>{analysis.step}…</small>
                    <button type="button" onClick={() => analysis.stop.abort()}>
                      <Icon n="x-circle" tone="rose" size={18} />
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" onClick={() => void analyze(part)}>
                      <Icon n="cloud-arrow-up" tone="sky" size={18} />
                      Analyze with Toolpath
                    </button>
                    <small>Uploads this file to Toolpath.</small>
                  </>
                )}
              </span>
            )}
            {part && lib?.canTurn(part) === true && !busy && (
              <span>
                Wrong way up?
                <button type="button" onClick={() => setPart(lib.turnPart(part, 'x'))}>
                  <Icon n="arrow-clockwise" tone="sky" move="turn" size={18} />
                  Tip
                </button>
                <button type="button" onClick={() => setPart(lib.turnPart(part, 'y'))}>
                  <Icon n="arrow-bend-right-down" tone="sky" size={18} />
                  Roll
                </button>
              </span>
            )}
          </footer>
        </main>
      )}
      <button
        type="button"
        className="mute"
        onClick={() => {
          setMuted(!mute)
          setMute(!mute)
        }}
        title={mute ? 'Sound on' : 'Sound off'}
        aria-label="Sound"
        aria-pressed={mute}
      >
        <Icon n={mute ? 'speaker-slash' : 'speaker-high'} tone={mute ? 'rose' : 'violet'} size={24} />
      </button>
    </div>
  )
}
