// Interference Fit: the title, the lesson and a round on the part's map.
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { useEffect, useMemo, useRef, useState } from 'react'
import { type PerspectiveCamera, Vector3 } from 'three'
import type { ModeProps } from '..'
import { Icon } from '../../core/icons'
import { breathe, Loading } from '../../core/Loading'
import type { Part } from '../../core/part'
import { factsOf, sayName } from '../../core/shoptalk'
import { sharpness, Steady } from '../../core/Steady'
import { Sounds } from './audio'
import { LEVELS, neighbors, rivalsFor } from './bots'
import './fit.css'
import { live } from './live'
import { Board, clock, Forget, Fronts, Lesson, Report, Send, Shares, Where } from './panels'
import { Play } from './play'
import { prepare } from './prepare'
import { finished, forget, recordOf, saved, setCrowd, setLevel, setTaught } from './save'
import { World } from './scene'
import { type Side, YOUR_BLUE } from './sides'
import { type Happening, NOBODY, YOU } from './sim'
import { CROWD_NAMES, LEVEL_NAMES, lineOf, PAUSED, type When } from './words'

const url = new URLSearchParams(location.search)
/** For measuring: `&dpr=1.5` keeps the sharpness where it is. */
const pinned = Number(url.get('dpr')) || 0
/** The picture of the other side, in the corner. */
const FAR = { w: 252, h: 180, edge: 14 }

interface StageProps {
  layer: HTMLDivElement
  onStep: (what: string, done: number) => void
  onPlay: (p: Play | null) => void
}

const Stage = ({ layer, onStep, onPlay }: StageProps) => {
  const { gl, camera, size } = useThree()
  const [world, setWorld] = useState<World | null>(null)
  const ms = useRef({ cpu: 0, start: 0 })
  const eye = useMemo(() => [new Vector3(), new Vector3()], [])
  useEffect(() => {
    let gone = false
    let made: World | null = null
    let play: Play | null = null
    void (async () => {
      made = await World.make(gl, camera as PerspectiveCamera, live.map!, onStep, () => gone)
      if (!made) return
      play = new Play(gl, camera as PerspectiveCamera, made, live.map!, live.board!, live.groups, layer)
      play.begin(null, saved().crowd)
      await breathe()
      if (gone) return
      live.play = play
      setWorld(made)
      ;(window as unknown as Record<string, unknown>).__fit = { play, world: made, live }
      // The first pictures are the slow ones: they pass behind the curtain.
      for (let i = 0; i < 3; i++) await breathe()
      if (!gone) onPlay(play)
    })()
    return () => {
      gone = true
      live.play = null
      onPlay(null)
      play?.dispose()
      made?.dispose()
      delete (window as unknown as Record<string, unknown>).__fit
    }
  }, [gl, camera, layer, onStep, onPlay])
  useFrame((_, delta) => {
    const p = live.play
    if (!p) return
    ms.current.start = performance.now()
    p.frame(delta, size.width, size.height)
  })
  useFrame(() => {
    const p = live.play
    if (!p || !world) return
    if (p.phase === 'pick' || p.phase === 'play') {
      p.opposite(eye[0], eye[1])
      world.drawFar({ x: size.width - FAR.w - FAR.edge, y: FAR.edge, w: FAR.w, h: FAR.h }, eye[0], eye[1])
    }
    const m = ms.current
    m.cpu += (performance.now() - m.start - m.cpu) * 0.05
    const { game } = p
    window.__arcade = {
      phase: p.phase,
      time: +game.time.toFixed(1),
      mine: +game.share(YOU).toFixed(3),
      people: Math.round(game.people[YOU]),
      sides: game.sides,
      left: game.left,
      places: live.board!.cells.length,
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
      <EffectComposer scene={world.scene} multisampling={2}>
        <Bloom mipmapBlur intensity={0.55} luminanceThreshold={1} luminanceSmoothing={0.3} radius={0.65} />
        <ToneMapping mode={8} />
        <Vignette offset={0.3} darkness={0.5} />
      </EffectComposer>
    )
  )
}

interface Said {
  side: Side
  text: string
  key: number
  until: number
}
interface News {
  text: string
  color: string
  key: number
  until: number
}

/** Lets the rivals talk, one at a time, never for long, and only about what they have to do with you. */
class Talk {
  said: Said | null = null
  news: News | null = null
  private any = 0
  private by = new Map<number, number>()
  private key = 0
  private led = -1
  /** Lost to somebody lately, by side: the first one is news, the next twenty are not. */
  private lost = new Map<number, number>()
  constructor(private part: Part) {}
  start() {
    this.said = this.news = null
    this.any = performance.now()
    this.by.clear()
    this.lost.clear()
    this.led = -1
  }
  private put(play: Play, who: number, text: string) {
    this.any = performance.now()
    this.by.set(who, this.any)
    this.said = { side: play.cast[who], text, key: ++this.key, until: this.any + 2400 + text.length * 55 }
  }
  private say(play: Play, who: number, when: When, place?: string, urgent = false) {
    const now = performance.now()
    const { style } = play.cast[who]
    if (
      style === 'you' ||
      play.game.out[who] ||
      now - this.any < (urgent ? 2500 : 8000) ||
      now - (this.by.get(who) ?? -1e9) < 20000
    )
      return
    const text = lineOf(style, when, this.part, { place })
    if (text) this.put(play, who, text)
  }
  private tell(text: string, color = YOUR_BLUE) {
    this.news = { text, color, key: ++this.key, until: performance.now() + 3600 }
  }
  hear(e: Happening, play: Play) {
    const { game, cast } = play
    const place = (c: number) => live.groups[live.board!.cells[c].group]?.name
    if (e.type === 'push' && e.push.target === YOU && e.push.age === 0)
      this.say(play, e.push.who, 'hit', place(Math.max(0, play.front(e.push.who))), true)
    if (e.type === 'done' && e.push.target === YOU && e.push.sent > 20 && !e.push.taken)
      this.say(play, e.push.who, 'held')
    if (e.type === 'take' && e.before === YOU) {
      const n = (this.lost.get(e.who) ?? 0) + 1
      this.lost.set(e.who, n)
      if (n % 6 === 0) this.say(play, e.who, 'took', place(e.cell))
    }
    if (e.type === 'take' && e.who === YOU && e.before > YOU) this.say(play, e.before, 'lose', place(e.cell))
    if (e.type === 'group' && e.who === YOU)
      this.tell(`All of ${live.groups[e.group].name} is yours. More people, and harder to take.`)
    if (e.type === 'broken' && e.who === YOU)
      this.tell(`${live.groups[e.group].name.replace(/^./, (c) => c.toUpperCase())} is no longer all yours.`)
    if (e.type === 'broken' && e.who > YOU && !game.out[e.who] && game.touches(YOU, e.who))
      this.say(play, e.who, 'broken', live.groups[e.group].name)
    if (e.type === 'out' && e.who !== YOU) {
      if (e.by === YOU) this.put(play, e.who, cast[e.who].last)
      else if (cast[e.who].grade === 2) this.tell(`${cast[e.who].name} is out of business.`, cast[e.who].color)
    }
    if (e.type === 'due') this.tell(`Ship date. ${Math.round(e.need * 100)}% of the part will do now.`)
  }
  /** Somebody next door, now and then, when nothing else is going on. */
  idle(play: Play) {
    const { game } = play
    const lead = game.lead()
    if (lead !== YOU && game.share(lead) > 0.35 && this.led !== lead) {
      this.led = lead
      this.say(play, lead, 'lead', undefined, true)
    }
    if (performance.now() - this.any < 26000) return
    const near = neighbors(game, YOU).filter((t) => t.side > YOU)
    if (near.length)
      this.say(
        play,
        near[Math.floor(Math.random() * near.length)].side,
        'idle',
        live.groups[Math.floor(Math.random() * live.groups.length)].name,
      )
  }
}

export default function Fit({ part }: ModeProps) {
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
  const [hold, setHold] = useState(PAUSED[0])
  /** Which step of the lesson, -1 when it is not needed. */
  const [lesson, setLesson] = useState(-1)
  const turned = useRef({ flipped: false, spun: 0, since: 0, given: 0, share: 0, ended: 0 })
  const on = useMemo(
    () => ({
      step: (what: string, done: number) => setStep({ what, done: 0.55 + done * 0.45 }),
      play: (p: Play | null) => setUp(!!p),
    }),
    [],
  )

  useEffect(() => {
    let gone = false
    setCut(0)
    factsOf(part)
    const job = prepare(part, (what, done) => {
      if (!gone) setStep({ what, done: done * 0.55 })
    })
    job.ready.then(
      () => {
        if (!gone) setCut((n) => n + 1)
      },
      (e) => {
        console.error(e)
        if (!gone) setFailed(String(e instanceof Error ? e.message : e))
      },
    )
    return () => {
      gone = true
      job.stop()
      Object.assign(live, { map: null, board: null, groups: [] })
      window.__arcade = undefined
    }
  }, [part])
  // The panels read what they show from the round itself, five times a second.
  useEffect(() => {
    const id = setInterval(() => beat((b) => b + 1), 200)
    return () => clearInterval(id)
  }, [])

  const play = up ? live.play : null
  const phase = play?.phase ?? 'title'
  const now = performance.now()
  const again = () => beat((b) => b + 1)

  const begin = () => {
    if (!play) return
    sounds.ui('start')
    play.begin(setup.level, setup.crowd, url.has('seed') ? Number(url.get('seed')) : undefined)
    talk.start()
    turned.current = { flipped: false, spun: play.spun, since: now, given: 0, share: play.share, ended: 0 }
    setLesson(saved().taught ? -1 : 0)
    again()
  }
  const pick = (more: Partial<typeof setup>) => {
    choose((s) => ({ ...s, ...more }))
    if (more.level !== undefined) setLevel(more.level)
    if (more.crowd !== undefined) setCrowd(more.crowd)
    sounds.ui('snap')
  }
  useEffect(() => {
    if (!play) return
    play.onSound = (what, n) => {
      sounds.ui(what, n)
      if (what === 'flip') turned.current.flipped = true
      if (what === 'pause') setHold((h) => PAUSED[(PAUSED.indexOf(h) + 1) % PAUSED.length])
      again()
    }
    play.onHappening = (e) => {
      if (play.phase === 'title') return
      sounds.handle(e, (c) => !play.game.hidden[c])
      talk.hear(e, play)
      if (e.type === 'take' && e.before === YOU) play.labels.alarm(e.cell)
      if (e.type === 'end') {
        turned.current.ended = performance.now()
        setRecord(finished(part.id, LEVELS[play.level].id, e.who === YOU, play.game.time))
      }
    }
    if (url.has('go')) {
      begin()
      play.start()
      if (url.has('auto')) play.lend()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!play || e.metaKey || e.ctrlKey || e.repeat) return
      const digit = /^(?:Digit|Numpad)([1-5])$/.exec(e.code)
      if (digit && phase === 'title' && +digit[1] < 4) pick({ level: +digit[1] - 1 })
      if (digit && (phase === 'play' || phase === 'pick')) play.setShare(+digit[1] - 1)
      if (e.code === 'KeyF' && phase !== 'title') play.flip()
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault()
        if (phase === 'title' || (phase === 'over' && now - turned.current.ended > 1400)) begin()
        else if (phase === 'pick') play.start()
        else if (phase === 'play' && e.code === 'Space') play.toggle()
      }
      if (e.code === 'KeyR' && phase !== 'title') begin()
      if (e.code === 'KeyH' && phase !== 'title') play.home()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  // One step on as soon as it has been done, or seen for long enough.
  useEffect(() => {
    if (!play || (phase !== 'play' && phase !== 'pick')) return
    if (phase === 'play' && !play.paused) talk.idle(play)
    if (lesson < 0) return
    const t = turned.current
    const seen = now - t.since
    const fights = play.game.pushes.some((p) => p.who === YOU && p.target !== NOBODY)
    const able = play.game.time > 25 && neighbors(play.game, YOU).some((n) => n.side > YOU)
    const done =
      lesson === 0
        ? phase === 'play'
        : lesson === 1
          ? play.given > 0
          : lesson === 2
            ? play.share !== t.share || seen > 9000
            : lesson === 3
              ? fights || seen > 40000
              : t.flipped || play.spun > t.spun + 1 || seen > 14000
    if (!done || (lesson === 2 && !able && seen < 60000)) return
    t.since = now
    if (lesson === 4) setTaught()
    setLesson(lesson === 4 ? -1 : lesson + 1)
  })

  const name = sayName(part.name)
  const best = recordOf(part.id)
  const busy = phase === 'play' || phase === 'pick'
  const waiting = lesson === 2 && now - turned.current.since > 9000
  return (
    <div className="fit" data-phase={phase} data-paused={!!play?.paused}>
      {cut > 0 && layer && (
        <Canvas
          key={cut}
          shadows="percentage"
          dpr={pinned || sharpness('fit')}
          gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
          camera={{ fov: 34, near: 2, far: 5200, up: [0, 0, 1] }}
        >
          {!pinned && <Steady game="fit" />}
          <Stage layer={layer} onStep={on.step} onPlay={on.play} />
        </Canvas>
      )}
      <div className="layer" ref={setLayer} />
      {play && phase !== 'title' && (
        <>
          <Shares />
          <Board />
          {busy && talk.said && talk.said.until > now && (
            <div
              className="said"
              key={talk.said.key}
              style={{ '--c': talk.said.side.color, '--k': talk.said.side.ink } as React.CSSProperties}
            >
              <b>{talk.said.side.name}</b>
              <q>{talk.said.text}</q>
            </div>
          )}
          {talk.news && talk.news.until > now && busy && !play.paused && (
            <p className="news" key={`n${talk.news.key}`} style={{ '--c': talk.news.color } as React.CSSProperties}>
              {talk.news.text}
            </p>
          )}
          {play.paused && phase === 'play' && (
            <div className="hold">
              <b>{hold}</b>
              <small>Look around, give orders. They set off when you go on.</small>
            </div>
          )}
          {lesson >= 0 && busy && !play.paused && !waiting && <Lesson step={lesson} />}
          {lesson < 0 && phase === 'pick' && (
            <p className="hint">
              <b>Click free land</b> to start there, or press <kbd>Space</kbd> to start at your flag.
            </p>
          )}
          {busy && (
            <>
              <Where />
              {phase === 'play' && (
                <footer className="bottom">
                  <Fronts />
                  <Send />
                  <div className="acts">
                    <button onClick={() => play.toggle()}>
                      <Icon n={play.paused ? 'play' : 'pause'} tone="sky" size={20} />
                      {play.paused ? 'Go on' : 'Pause'}
                      <kbd>Space</kbd>
                    </button>
                    <button onClick={() => begin()}>
                      <Icon n="arrow-clockwise" tone="green" move="turn" size={20} />
                      New round<kbd>R</kbd>
                    </button>
                    <span>{clock(play.game.time)}</span>
                  </div>
                </footer>
              )}
              <button
                className="far"
                style={{ width: FAR.w, height: FAR.h, right: FAR.edge, bottom: FAR.edge }}
                onClick={() => play.flip()}
              >
                <span>
                  <Icon n="arrows-clockwise" tone="sky" size={20} />
                  Other side<kbd>F</kbd>
                </span>
              </button>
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
            {name}
            {best.rounds > 0 && (
              <>
                {' '}
                · {best.wins} of {best.rounds} won
                {best.best[LEVELS[setup.level].id] ? ` · best ${clock(best.best[LEVELS[setup.level].id])}` : ''}
              </>
            )}
          </p>
          <div className="cast">
            {play.cast
              .filter((s) => s.grade === 2 && s.style !== 'you')
              .map((s) => (
                <div key={s.name} style={{ '--c': s.color } as React.CSSProperties}>
                  <b>{s.name}</b>
                  <small>{s.motto}</small>
                </div>
              ))}
          </div>
          <p className="small">
            And {rivalsFor(live.board!, setup.crowd) - 5} smaller companies. Most of them will not see lunch.
          </p>
          <div className="levels">
            {CROWD_NAMES.map((c, i) => (
              <button key={c} data-on={i === setup.crowd} onClick={() => pick({ crowd: i })}>
                <b>{c}</b>
                <small>{rivalsFor(live.board!, i)} rivals</small>
              </button>
            ))}
          </div>
          <div className="levels">
            {LEVEL_NAMES.map((l, i) => (
              <button key={l.name} data-on={i === setup.level} onClick={() => pick({ level: i })}>
                <b>{l.name}</b>
                <small>{l.note}</small>
              </button>
            ))}
          </div>
          <button className="go" onClick={begin}>
            Press it in
          </button>
          <p className="how">
            <b>Click</b> the land next to yours and your people take it. Own 60% of the part.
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
      {play && phase === 'over' && now - turned.current.ended > 1400 && (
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
