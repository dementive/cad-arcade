// Interference Fit: the title, the lesson and a round on the part's map.
import { must, or } from '../../core/must'
import { PauseButton } from '../../core/Pause'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { useEffect, useMemo, useRef, useState } from 'react'
import { PerspectiveCamera, Vector3 } from 'three'
import type { ModeProps } from '..'
import { Icon } from '../../core/icons'
import { breathe, Loading } from '../../core/Loading'
import { useHint, useNotice } from '../../core/notice'
import type { Part } from '../../core/part'
import { factsOf, sayName } from '../../core/shoptalk'
import { sharpness, Soft, Steady } from '../../core/Steady'
import { TOUCH } from '../../core/Touch'
import { Sounds } from './audio'
import { LEVELS, neighbors, rivalsFor } from './bots'
import './fit.css'
import { live } from './live'
import { Board, clock, Forget, Hint, Pause, Report, Send, Shares, Where } from './panels'
import { Play } from './play'
import { prepare } from './prepare'
import { finished, forget, recordOf, saved, setCrowd, setLevel } from './save'
import { World } from './scene'
import { type Happening, NOBODY, YOU } from './sim'
import { CROWD_NAMES, LEVEL_NAMES, lineOf, PAUSED, type When } from './words'

const url = new URLSearchParams(location.search)
/** For measuring: `&dpr=1.5` keeps the sharpness where it is. */
const pinned = or(Number(url.get('dpr')), 0)
/** The picture of the other side, in the corner. */
const FAR = { w: 252, h: 180, edge: 14 }
/** On a phone the corner button is the picture: where CSS put it, or none when the phone stands upright. */
const farBox = (layer: HTMLElement, width: number, height: number) => {
  if (!TOUCH) {
    return { x: width - FAR.w - FAR.edge, y: FAR.edge, w: FAR.w, h: FAR.h }
  }
  const r = layer.parentElement?.querySelector('.far')?.getBoundingClientRect()
  return r && r.width > 80 ? { x: r.left, y: height - r.bottom, w: r.width, h: r.height } : null
}

interface StageProps {
  layer: HTMLDivElement
  onStep: (what: string, done: number) => void
  onPlay: (p: Play | null) => void
}

const Stage = ({ layer, onStep, onPlay }: StageProps) => {
  const { gl, camera, size } = useThree()
  const [world, setWorld] = useState<World | null>(null)
  const ms = useRef({ cpu: 0, start: 0, tick: 0, box: null as ReturnType<typeof farBox> })
  const eye = useMemo(() => [new Vector3(), new Vector3()], [])
  useEffect(() => {
    const life = new AbortController()
    const gone = () => life.signal.aborted
    const view = must(camera instanceof PerspectiveCamera ? camera : null, 'camera')
    let made: World | null = null
    let play: Play | null = null
    void (async () => {
      made = await World.make(gl, view, must(live.map, 'map'), onStep, gone)
      if (!made) {
        return
      }
      play = new Play(gl, view, made, must(live.map, 'map'), must(live.board, 'board'), layer)
      play.begin(null, saved().crowd)
      await breathe()
      if (gone()) {
        return
      }
      live.play = play
      setWorld(made)
      window.__fit = { play, world: made, live }
      // The first pictures are the slow ones: they pass behind the curtain.
      for (let i = 0; i < 3; i++) {
        await breathe()
      }
      if (!gone()) {
        onPlay(play)
      }
    })()
    return () => {
      life.abort()
      live.play = null
      onPlay(null)
      play?.dispose()
      made?.dispose()
      delete window.__fit
    }
  }, [gl, camera, layer, onStep, onPlay])
  useFrame((_, delta) => {
    const p = live.play
    if (!p) {
      return
    }
    ms.current.start = performance.now()
    p.frame(delta, size.width, size.height)
  })
  useFrame(() => {
    const p = live.play
    if (!p || !world) {
      return
    }
    if (p.phase === 'pick' || p.phase === 'play') {
      // A phone puts the button where it likes: look again twice a second.
      if (ms.current.tick++ % 30 === 0 || !TOUCH) {
        ms.current.box = farBox(layer, size.width, size.height)
      }
      const { box } = ms.current
      if (box) {
        p.opposite(eye[0]!, eye[1]!)
        world.drawFar(box, eye[0]!, eye[1]!)
      }
    }
    const m = ms.current
    m.cpu += (performance.now() - m.start - m.cpu) * 0.05
    const { game } = p
    window.__arcade = {
      phase: p.phase,
      time: +game.time.toFixed(1),
      mine: +game.share(YOU).toFixed(3),
      people: Math.round(game.people[YOU]!),
      sides: game.sides,
      left: game.left,
      places: must(live.board, 'board').cells.length,
      pushes: game.pushes.length,
      given: p.given,
      rules: +p.cost.toFixed(2),
      ms: +m.cpu.toFixed(2),
      dpr: gl.getPixelRatio(),
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
    }
  }, 2)
  return (
    world && (
      <>
        <Soft scene={world.scene} />
        <EffectComposer scene={world.scene} multisampling={2}>
          <Bloom mipmapBlur intensity={0.55} luminanceThreshold={1} luminanceSmoothing={0.3} radius={0.65} />
          <ToneMapping mode={8} />
          <Vignette offset={0.3} darkness={0.5} />
        </EffectComposer>
      </>
    )
  )
}

type Say = (text: string, tone?: 'plain' | 'good' | 'bad', rank?: number) => void

/** At least this long between two speech bubbles. */
const QUIET = 15000
/** A line that has to fit a notice: six words or fewer, else the short one. */
const six = (text: string, short: string) => (text.split(/\s+/).length > 6 ? short : text)
const upper = (t: string) => t.replace(/^./, (c) => c.toUpperCase())

/** Lets the rivals talk, one bubble at a time, never for long, and only about what they have to do with you. */
class Talk {
  /** Tells the player something in a notice. */
  tell: Say = () => {}
  /** Is a notice up? Nobody talks over it. */
  noticed = () => false
  private any = 0
  private readonly by = new Map<number, number>()
  private led = -1
  /** Lost to somebody lately, by side: the first one is news, the next twenty are not. */
  private readonly lost = new Map<number, number>()
  private readonly part: Part
  constructor(part: Part) {
    this.part = part
  }
  start() {
    this.any = performance.now()
    this.by.clear()
    this.lost.clear()
    this.led = -1
  }
  private put(play: Play, who: number, text: string) {
    const now = performance.now()
    if (this.noticed() || now - this.any < QUIET || play.paused) {
      return
    }
    if (!play.labels.bubble(who, text, 2400 + text.length * 55)) {
      return
    }
    this.any = now
    this.by.set(who, now)
  }
  private say(play: Play, who: number, when: When, place?: string) {
    const { style } = play.cast[who]!
    if (style === 'you' || play.game.out[who] || performance.now() - (this.by.get(who) ?? -1e9) < 20000) {
      return
    }
    const text = lineOf(style, when, this.part, { place })
    if (text) {
      this.put(play, who, text)
    }
  }
  hear(e: Happening, play: Play) {
    const { game, cast } = play
    const place = (c: number) => live.groups[must(live.board, 'board').cells[c]!.group]?.name
    if (e.type === 'push' && e.push.target === YOU && e.push.age === 0) {
      this.say(play, e.push.who, 'hit', place(Math.max(0, play.front(e.push.who))))
    }
    if (e.type === 'done' && e.push.target === YOU && e.push.sent > 20 && e.push.taken === 0) {
      this.say(play, e.push.who, 'held')
    }
    if (e.type === 'take' && e.before === YOU) {
      const n = (this.lost.get(e.who) ?? 0) + 1
      this.lost.set(e.who, n)
      if (n % 6 === 0) {
        this.say(play, e.who, 'took', place(e.cell))
      }
    }
    if (e.type === 'take' && e.who === YOU && e.before > YOU) {
      this.say(play, e.before, 'lose', place(e.cell))
    }
    if (e.type === 'group' && e.who === YOU) {
      this.tell(six(`All yours: ${live.groups[e.group]!.name}`, 'Feature all yours'), 'good')
    }
    if (e.type === 'broken' && e.who === YOU) {
      this.tell(six(`${upper(live.groups[e.group]!.name)} not all yours`, 'Feature no longer all yours'), 'bad')
    }
    if (e.type === 'broken' && e.who > YOU && !game.out[e.who] && game.touches(YOU, e.who)) {
      this.say(play, e.who, 'broken', live.groups[e.group]!.name)
    }
    if (e.type === 'out' && e.who !== YOU) {
      if (e.by === YOU) {
        this.put(play, e.who, cast[e.who]!.last)
      } else if (cast[e.who]!.grade === 2) {
        this.tell(six(`${cast[e.who]!.name} is out`, 'A rival is out'), 'plain', 2)
      }
    }
    if (e.type === 'due') {
      this.tell(`Ship date: ${Math.round(e.need * 100)}% wins now`, 'plain', 3)
    }
  }
  /** Somebody next door, now and then, when nothing else is going on. */
  idle(play: Play) {
    const { game } = play
    const lead = game.lead()
    if (lead !== YOU && game.share(lead) > 0.35 && this.led !== lead) {
      this.led = lead
      this.say(play, lead, 'lead')
    }
    if (performance.now() - this.any < 26000) {
      return
    }
    const near = neighbors(game, YOU).filter((t) => t.side > YOU)
    if (near.length !== 0) {
      this.say(
        play,
        near[Math.floor(Math.random() * near.length)]!.side,
        'idle',
        live.groups[Math.floor(Math.random() * live.groups.length)]!.name,
      )
    }
  }
}

export default function Fit({ part }: ModeProps) {
  'use no memo' // reads the live round while drawing
  /** Which map is in `live`: 0 for none yet. */
  const [cut, setCut] = useState(0)
  const [failed, setFailed] = useState<string | null>(null)
  const [step, setStep] = useState<{ what: string; done: number }>({ what: 'Marking out the part', done: 0 })
  const [layer, setLayer] = useState<HTMLDivElement | null>(null)
  const [up, setUp] = useState(false)
  const [setup, choose] = useState(() => ({ level: saved().level, crowd: saved().crowd }))
  const [, beat] = useState(0)
  const [record, setRecord] = useState(false)
  const sounds = useMemo(() => new Sounds(), [])
  const talk = useMemo(() => new Talk(part), [part])
  const [hold, setHold] = useState(PAUSED[0]!)
  const { notice, say, clear } = useNotice()
  const { hint, ask, learned } = useHint('fit')
  const noticed = useRef(false)
  useEffect(() => {
    noticed.current = notice !== null
  }, [notice])
  talk.noticed = () => noticed.current
  talk.tell = (text, tone, rank) => say(text, { tone, rank })
  const [turned] = useState(() => ({ flipped: false, spun: 0, since: 0, given: 0, share: 0, ended: 0 }))
  const on = useMemo(
    () => ({
      step: (what: string, done: number) => setStep({ what, done: 0.55 + done * 0.45 }),
      play: (p: Play | null) => setUp(!!p),
    }),
    [],
  )

  useEffect(() => {
    let gone = false
    // oxlint-disable-next-line react/set-state-in-effect -- a new part starts again with no map
    setCut(0)
    factsOf(part)
    const job = prepare(part, (what, done) => {
      if (!gone) {
        setStep({ what, done: done * 0.55 })
      }
    })
    job.ready.then(
      () => {
        if (!gone) {
          setCut((n) => n + 1)
        }
      },
      (e: unknown) => {
        console.error(e)
        if (!gone) {
          setFailed(String(e instanceof Error ? e.message : e))
        }
      },
    )
    return () => {
      gone = true
      job.stop()
      Object.assign(live, { map: null, board: null, groups: [] })
      delete window.__arcade
    }
  }, [part])
  // The panels read what they show from the round itself, five times a second.
  useEffect(() => {
    const id = setInterval(() => beat((b) => b + 1), 200)
    return () => clearInterval(id)
  }, [])

  const play = up ? live.play : null
  const phase = play?.phase ?? 'title'
  // oxlint-disable-next-line react/purity -- the panels redraw five times a second and show the time as it is then
  const now = performance.now()
  const again = () => beat((b) => b + 1)

  const begin = () => {
    if (!play) {
      return
    }
    sounds.ui('start')
    play.begin(setup.level, setup.crowd, url.has('seed') ? Number(url.get('seed')) : undefined)
    talk.start()
    clear()
    Object.assign(turned, { flipped: false, spun: play.spun, since: now, given: 0, share: play.share, ended: 0 })
    again()
  }
  const pick = (more: Partial<typeof setup>) => {
    choose((s) => ({ ...s, ...more }))
    if (more.level !== undefined) {
      setLevel(more.level)
    }
    if (more.crowd !== undefined) {
      setCrowd(more.crowd)
    }
    sounds.ui('snap')
  }
  useEffect(() => {
    if (!play) {
      return
    }
    play.onSound = (what, n) => {
      sounds.ui(what, n)
      if (what === 'flip') {
        turned.flipped = true
      }
      if (what === 'pause') {
        setHold((h) => PAUSED[(PAUSED.indexOf(h) + 1) % PAUSED.length]!)
      }
      again()
    }
    play.onHappening = (e) => {
      if (play.phase === 'title') {
        return
      }
      sounds.handle(e, (c) => (play.game.hidden[c] ?? 0) === 0)
      talk.hear(e, play)
      if (e.type === 'take' && e.before === YOU) {
        play.labels.alarm(e.cell)
      }
      if (e.type === 'end') {
        turned.ended = performance.now()
        setRecord(finished(part.id, LEVELS[play.level]!.id, e.who === YOU, play.game.time))
      }
    }
    if (url.has('go')) {
      // oxlint-disable-next-line react/set-state-in-effect -- the test link ?go starts the round as soon as it is up
      begin()
      play.start()
      if (url.has('auto')) {
        play.lend()
      }
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [play])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!play || e.metaKey || e.ctrlKey || e.repeat) {
        return
      }
      const digit = /^(?:Digit|Numpad)([1-5])$/.exec(e.code)
      if (digit && phase === 'title' && +digit[1]! < 4) {
        pick({ level: +digit[1]! - 1 })
      }
      if (digit && (phase === 'play' || phase === 'pick')) {
        play.setShare(+digit[1]! - 1)
      }
      if (e.code === 'KeyF' && phase !== 'title') {
        play.flip()
      }
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault()
        if (phase === 'title' || (phase === 'over' && now - turned.ended > 1400)) {
          begin()
        } else if (phase === 'pick') {
          play.start()
        } else if (phase === 'play' && e.code === 'Space') {
          play.toggle()
        }
      }
      if (e.code === 'KeyP' && phase === 'play') {
        play.toggle()
      }
      if (e.code === 'KeyR' && phase !== 'title') {
        begin()
      }
      if (e.code === 'KeyH' && phase !== 'title') {
        play.home()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  // Each hint when it is first needed, and gone for good once it has been done.
  useEffect(() => {
    if (!play || (phase !== 'play' && phase !== 'pick')) {
      return
    }
    if (phase === 'play' && !play.paused) {
      talk.idle(play)
    }
    if (phase === 'pick') {
      ask('start')
      return
    }
    learned('start')
    if (play.paused) {
      return
    }
    const t = turned
    const { game } = play
    const fights = game.pushes.some((p) => p.who === YOU && p.target !== NOBODY)
    if (play.given > 0) {
      learned('land')
    } else {
      ask('land')
    }
    if (play.share !== t.share) {
      learned('send')
    } else if (play.given > 1 && game.time > 20) {
      ask('send')
    }
    if (fights) {
      learned('attack')
    } else if (play.given > 2 && game.time > 25 && neighbors(game, YOU).some((n) => n.side > YOU)) {
      ask('attack')
    }
    if (play.spun > t.spun) {
      learned('turn')
    } else if (game.time > 45) {
      ask('turn')
    }
    if (t.flipped) {
      learned('flip')
    } else if (game.time > 70 || play.labels.behind(YOU)) {
      ask('flip')
    }
  })

  const name = sayName(part.name)
  const best = recordOf(part.id)
  const busy = phase === 'play' || phase === 'pick'
  const attacked = !!play && busy && play.game.pushes.some((p) => p.target === YOU)
  return (
    <div className="fit" data-phase={phase} data-paused={!!play?.paused} data-alert={attacked}>
      {cut > 0 && layer && (
        <Canvas
          key={cut}
          shadows="percentage"
          dpr={pinned !== 0 ? pinned : sharpness('fit')}
          gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
          camera={{ fov: 34, near: 2, far: 5200, up: [0, 0, 1] }}
        >
          {pinned === 0 && <Steady game="fit" />}
          <Stage layer={layer} onStep={on.step} onPlay={on.play} />
        </Canvas>
      )}
      <div className="layer" ref={setLayer} />
      {play && phase !== 'title' && (
        <>
          <Shares />
          <Board />
          {notice && busy && (
            <p className="news" data-tone={notice.tone} key={notice.id}>
              {notice.text}
            </p>
          )}
          {play.paused && phase === 'play' && <Pause title={hold} onGo={() => play.toggle()} onNew={() => begin()} />}
          {hint && busy && !play.paused && <Hint id={hint} />}
          {busy && (
            <>
              <Where />
              {phase === 'play' && (
                <>
                  <PauseButton on paused={play.paused} toggle={() => play.toggle()} />
                  <footer className="bottom">
                    <Send />
                  </footer>
                </>
              )}
              {phase === 'pick' && TOUCH && (
                <footer className="bottom">
                  <button type="button" className="go flag" onClick={() => play.start()}>
                    <Icon n="flag" tone="glass" size={26} />
                    Start at my flag
                  </button>
                </footer>
              )}
              <button
                type="button"
                className="far"
                aria-label="Other side"
                title="Other side (F)"
                style={TOUCH ? undefined : { width: FAR.w, height: FAR.h, right: FAR.edge, bottom: FAR.edge }}
                onClick={() => play.flip()}
              >
                <span>
                  <Icon n="arrows-clockwise" tone="sky" size={20} />
                  <kbd>F</kbd>
                </span>
              </button>
              {TOUCH && (
                <button type="button" className="home" aria-label="Back to your land" onClick={() => play.home()}>
                  <Icon n="house" tone="sky" size={24} />
                </button>
              )}
            </>
          )}
        </>
      )}
      {play && phase === 'title' && (
        <div className="title">
          <h1>
            Interference <i>Fit</i>
          </h1>
          <p className="part">
            {name} · Own {Math.round(play.game.need * 100)}% to win
            {best.rounds > 0 && (
              <>
                {' '}
                · {best.wins} of {best.rounds} won
                {(best.best[LEVELS[setup.level]!.id] ?? 0) !== 0
                  ? ` · best ${clock(best.best[LEVELS[setup.level]!.id]!)}`
                  : ''}
              </>
            )}
          </p>
          <ul className="cast">
            {play.cast
              .filter((s) => s.grade === 2 && s.style !== 'you')
              .map((s) => (
                <li key={s.name} title={s.motto} style={{ '--c': s.color }}>
                  {s.name}
                </li>
              ))}
          </ul>
          <section>
            <h2>Rivals</h2>
            <div className="levels">
              {CROWD_NAMES.map((c, i) => (
                <button type="button" key={c} data-on={i === setup.crowd} onClick={() => pick({ crowd: i })}>
                  <b>{c}</b>
                  <small>{rivalsFor(must(live.board, 'board'), i)}</small>
                </button>
              ))}
            </div>
          </section>
          <section>
            <h2>Difficulty</h2>
            <div className="levels">
              {LEVEL_NAMES.map((l, i) => (
                <button
                  type="button"
                  key={l.name}
                  title={l.note}
                  data-on={i === setup.level}
                  onClick={() => pick({ level: i })}
                >
                  <b>{l.plain}</b>
                  <small>{l.name}</small>
                </button>
              ))}
            </div>
          </section>
          <button type="button" className="go" onClick={begin}>
            Press it in
          </button>
          <p className="how">
            {TOUCH ? (
              <>
                <b>Tap</b> land to take it · <b>Drag</b> to turn · <b>Pinch</b> to zoom
              </>
            ) : (
              <>
                <b>Click</b> land to take it · <b>Drag</b> to turn · <b>1</b> to <b>5</b> how many go · <b>Space</b>{' '}
                pause
              </>
            )}
          </p>
          {Object.keys(saved().parts).length > 0 && (
            <Forget
              onForget={() => {
                forget()
                choose({ level: 0, crowd: 1 })
              }}
            />
          )}
        </div>
      )}
      {play && phase === 'over' && now - turned.ended > 1400 && (
        <Report
          part={part}
          record={record}
          onAgain={begin}
          onTitle={() => {
            play.begin(null, setup.crowd)
            play.home()
            again()
          }}
        />
      )}
      {failed && <p className="loading">{failed}</p>}
      {!failed && !play && (
        <Loading title="Interference Fit" icon="flag-banner" color="#38bdf8" line={`${step.what}…`} done={step.done} />
      )}
    </div>
  )
}
