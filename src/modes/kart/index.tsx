// Part Kart: the title, the course picker and the race around the part.
import { must, or } from '../../core/must'
import { PauseButton } from '../../core/Pause'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PerspectiveCamera, type Vector3, Ray, DoubleSide, Vector3 as Vec } from 'three'
import type { ModeProps } from '..'
import { Icon } from '../../core/icons'
import { Sideways, tap, Thumbs, TOUCH } from '../../core/Touch'
import { Loading } from '../../core/Loading'
import { useKeys } from '../../core/input'
import { type Notice, useHint, useNotice } from '../../core/notice'
import { sharpness, Soft, Steady } from '../../core/Steady'
import { factsOf, pick as any, type Talk } from '../../core/shoptalk'
import { KartAudio } from './audio'
import { type CoursePlan, benchOf, firstSeed, handMade } from './courses'
import { Game } from './game'
import { CLASSES, type Controls, type Kart, RACERS } from './state'
import { type Banner, bannerFor, clock, noticeFor, Pause, RaceHud } from './hud'
import './kart.css'
import { portraits, preview } from './pictures'
import { makePlan } from './planner'
import { measureLight, prepare } from './prepare'
import { INTRO, KartScene, type Ready } from './scene'
import { BIOS, countFor, RECORDS, type Remark, remark, report, stage } from './words'

const url = new URLSearchParams(location.search)
/** A short screen, a phone on its side: the map is small and sits at the top. */
const SHORT = matchMedia('(max-height: 500px)')

/** The first connected gamepad, read as the controls the game uses; null when there is none. */
const readGamepad = () => {
  const p = 'getGamepads' in navigator ? navigator.getGamepads().find((g) => g?.connected) : undefined
  if (!p) {
    return null
  }
  return {
    x: Math.abs(p.axes[0]!) > 0.15 ? p.axes[0]! : 0,
    gas: p.buttons[0]!.pressed || p.buttons[7]?.pressed,
    brake: p.buttons[1]!.pressed || p.buttons[6]?.pressed,
    drift: p.buttons[5]?.pressed === true || p.buttons[4]?.pressed === true,
    item: p.buttons[2]!.pressed || p.buttons[3]!.pressed,
  }
}

interface StageProps {
  ready: Ready
  racer: string
  level: number
  title: boolean
  run: number
  paused: boolean
  over: boolean
  onBanner: (b: Omit<Banner, 'id'>) => void
  say: (text: string, how?: { tone?: Notice['tone']; rank?: number; life?: number }) => void
  learned: (id: string) => void
  music: React.RefObject<KartAudio | null>
  talk: Talk
  onGame: (g: Game) => void
}

/** Nothing said for this long: the commentary box speaks. */
const IDLE = 15

const Stage = ({
  ready,
  racer,
  level,
  title,
  run,
  paused,
  over,
  onBanner,
  say,
  learned,
  music,
  talk,
  onGame,
}: StageProps) => {
  'use no memo' // changes three.js objects and the live game in frames
  const { gl, camera, size, setDpr } = useThree()
  const keys = useKeys()
  const game = useMemo(() => new Game(ready.track, racer, CLASSES[level]!, run + 1), [ready, racer, level, run])
  const view = useMemo(() => new KartScene(gl, ready, game), [gl, ready, game])
  const sound = music
  const stopped = useRef(paused)
  const ended = useRef(over)
  useEffect(() => {
    stopped.current = paused
    ended.current = over
  }, [paused, over])
  const padItem = useRef(false)
  const ms = useRef({ cpu: 0, start: 0, frames: 0, slow: 0 })
  /** The commentary box: seconds since anything was said at the top, and how long you have led. */
  const box = useRef({ quiet: 0, leading: 0, started: false, count: countFor(talk) })

  useEffect(() => () => view.dispose(), [view])
  useEffect(() => {
    onGame(game)
    view.close = localStorage.getItem('kart-close') === '1'
    if (title) {
      // Behind the menu the race runs by itself.
      game.auto = true
      game.clock = -0.02
    } else {
      if (url.has('auto')) {
        game.auto = true
      }
      if (!url.has('skip')) {
        game.clock = -4 - INTRO
      }
    }
    keys.clear()
  }, [game, view, title, keys, onGame])
  useEffect(() => {
    if (title) {
      return
    }
    const a = new KartAudio()
    a.startMusic()
    sound.current = a
    return () => {
      a.dispose()
      sound.current = null
    }
  }, [title, sound])

  useEffect(() => {
    // For headless checks: run the race without drawing it.
    Object.assign(window, {
      __kart: {
        game,
        view,
        camera,
        ready,
        // Is a point inside the metal? Two of three rays decide.
        inside: (p: Vector3) => {
          let votes = 0
          for (const d of [new Vec(0.31, 0.52, 0.79), new Vec(-0.7, 0.11, 0.7), new Vec(0.2, -0.9, 0.37)]) {
            votes += ready.part.bvh.raycast(new Ray(p, d.normalize()), DoubleSide).length % 2
          }
          return votes >= 2
        },
        sim: (seconds: number, look = true, input?: () => Controls, each?: () => void) => {
          const dt = 1 / 60
          for (let t = 0; t < seconds; t += dt) {
            game.step(dt, input?.() ?? { gas: 1, steer: 0, drift: false, item: false, back: false })
            if (look) {
              for (const e of game.events) {
                view.handle(e)
              }
              if (camera instanceof PerspectiveCamera) {
                view.update(camera, dt, false)
              }
            }
            each?.()
            game.events.length = 0
          }
        },
      },
    })
    return () => {
      Reflect.deleteProperty(window, '__kart')
    }
  }, [game, view, camera, ready])

  /** Everything at the top goes through here, so the commentary box knows when it has been quiet. */
  const tell = (text: string, how?: { tone?: Notice['tone']; rank?: number; life?: number }) => {
    box.current.quiet = 0
    say(text, how)
  }
  /** The box speaks: always the lowest rank, and long enough to read. */
  const speak = (what: Remark) => {
    const text = remark(what, talk)
    tell(text, { rank: 1, life: 2500 + text.length * 45 })
  }

  useFrame((_, delta) => {
    ms.current.start = performance.now()
    const dt = Math.min(delta, 0.05)
    // Struggling for a couple of seconds: fewer pixels.
    ms.current.slow = Math.max(0, ms.current.slow + (delta > 0.021 && delta < 0.2 ? 1 : -1.5))
    if (ms.current.slow > 110 && gl.getPixelRatio() > 1) {
      ms.current.slow = 0
      setDpr(Math.max(1, gl.getPixelRatio() - 0.25))
    }
    const p = readGamepad()
    // On a phone the kart drives by itself, from just before the lights go out; the stick pulled down brakes.
    const auto = keys.y() < 0 ? -1 : game.clock > -1 ? 1 : 0
    const input: Controls = {
      gas: p?.gas ? 1 : p?.brake ? -1 : TOUCH ? auto : keys.y(),
      steer: p !== null && p.x !== 0 ? p.x : keys.x(),
      drift: keys.down('Space', 'ShiftLeft', 'ShiftRight') || !!p?.drift,
      item: false,
      back: keys.down('KeyS', 'ArrowDown') || !!p?.brake,
    }
    // Read both, so neither press is left over.
    const e = keys.hit('KeyE')
    const enter = keys.hit('Enter')
    const space = keys.hit('Space')
    input.item = e || enter || (!!p?.item && !padItem.current)
    padItem.current = !!p?.item
    if (stopped.current) {
      // Paused: nothing moves, and the engine is quiet.
      keys.clear()
      sound.current?.update(game, true)
      return
    }
    if (!title && game.clock < -4 && (enter || space)) {
      game.clock = -4
    }
    if (keys.hit('KeyR') && game.phase === 'race' && !title) {
      game.rescue(game.player)
    }
    if (keys.hit('KeyC') && !title) {
      view.close = !view.close
      localStorage.setItem('kart-close', view.close ? '1' : '0')
    }
    const parts = Math.max(1, Math.ceil(dt / 0.017))
    for (let i = 0; i < parts; i++) {
      game.step(dt / parts, input)
      input.item = false
    }
    for (const event of game.events) {
      view.handle(event)
      if (title) {
        continue
      }
      sound.current?.handle(event, game)
      const banner = bannerFor(event)
      if (banner) {
        onBanner(event.type === 'count' ? { ...banner, sub: box.current.count[3 - event.n]! } : banner)
      }
      const news = noticeFor(event, game)
      if (news) {
        tell(news.text, { tone: news.tone, rank: news.rank })
      }
      if ('kart' in event && event.kart.human) {
        if (event.type === 'use') {
          learned(`item-${event.item}`)
        }
        if (event.type === 'finish' && talk.features) {
          speak(event.kart.place === 1 ? 'first' : event.kart.place === game.karts.length ? 'last' : 'part')
        }
      }
    }
    game.events.length = 0
    if (!title && game.phase === 'race' && game.player.finished === 0) {
      const b = box.current
      b.quiet += dt
      b.leading = game.player.place === 1 ? b.leading + dt : 0
      // At the start, and then whenever nothing else has been said for a while.
      if (talk.features && !b.started && game.clock > 1.5) {
        b.started = true
        speak('part')
      } else if (b.quiet > IDLE && game.clock > 4 && (talk.features || b.leading > 20)) {
        speak(b.leading > 20 ? 'lead' : 'part')
      }
    }
    if (camera instanceof PerspectiveCamera) {
      view.update(camera, dt, title)
    }
    sound.current?.update(game, title)
  })
  useFrame(() => {
    if (!title && !ended.current && game.clock > -4) {
      const map = SHORT.matches ? document.querySelector('.kart .mini')?.getBoundingClientRect() : undefined
      view.drawMini(
        map
          ? { x: map.left, y: size.height - map.bottom, w: map.width, h: map.height }
          : { x: size.width - 282, y: 10, w: 270, h: 186 },
      )
    }
    const m = ms.current
    const spent = performance.now() - m.start
    m.cpu += (spent - m.cpu) * 0.03
    m.frames++
    const k = game.player
    window.__arcade = {
      phase: title ? 'title' : game.phase,
      clock: +game.clock.toFixed(2),
      place: k.place,
      lap: k.lap,
      speed: +k.speed.toFixed(1),
      item: k.item,
      path: k.path,
      s: +k.s.toFixed(1),
      t: +k.t.toFixed(2),
      laps: game.karts.map((x) => `${x.racer.name}:${x.lap}`).join(' '),
      stats: game.stats,
      cam: view.camInfo,
      ms: +m.cpu.toFixed(2),
      dpr: gl.getPixelRatio(),
      draws: gl.info.render.calls,
      course: ready.track.id,
      length: Math.round(ready.track.length),
    }
  }, 2)
  return (
    <>
      <Soft scene={view.scene} />
      <EffectComposer scene={view.scene} multisampling={2}>
        <Bloom mipmapBlur intensity={0.6} luminanceThreshold={1.15} luminanceSmoothing={0.25} radius={0.7} />
        <ToneMapping mode={8} />
        <Vignette offset={0.32} darkness={0.42} />
      </EffectComposer>
    </>
  )
}

const Results = ({
  game,
  best,
  talk,
  onAgain,
  onTitle,
}: {
  game: Game
  best: number
  talk: Talk
  onAgain: () => void
  onTitle: () => void
}) => {
  // 'use no memo': reads the live game while drawing.
  'use no memo'
  const time = (k: Kart) =>
    k.finished !== 0
      ? k.finished
      : game.clock + Math.max(0.4, (game.track.laps * game.track.length - k.progress) / (game.level.speed * 1.05))
  const me = game.player
  const fastest = Math.min(...me.laps)
  const paper = useMemo(() => report(me.place, game.stats, me.laps, talk), [me, game, talk])
  const record = useMemo(() => any(RECORDS), [])
  return (
    <div className="results">
      {me.place < 4 && (
        <div className="cup" data-place={me.place}>
          <Icon
            n={me.place === 1 ? 'trophy' : 'medal'}
            tone={me.place === 1 ? 'gold' : me.place === 2 ? '#dfe6f5' : '#ffab6b'}
            size={84}
          />
          {me.place === 1 &&
            [0, 1, 2, 3, 4, 5].map((i) => <Icon key={i} n="sparkle" tone="gold" size={26} style={{ '--i': i }} />)}
        </div>
      )}
      <h2 className="ink">{paper.head}</h2>
      <p>
        Best lap {clock(fastest)}
        {fastest <= best + 1e-6 ? ` · ${record}` : ` · record ${clock(best)}`}
      </p>
      <ol>
        {game.ranking.map((k) => (
          <li key={k.index} className={k.human ? 'me' : ''} style={{ '--c': k.racer.color }}>
            <b>{k.place}</b>
            <i />
            {k.racer.name}
            <span>{clock(time(k))}</span>
          </li>
        ))}
      </ol>
      <div className="paper" data-place={me.place === 1 ? 'won' : me.place > 6 ? 'bad' : ''}>
        <b>{paper.paper}</b>
        <table>
          <tbody>
            {paper.rows.map(([what, want, was, then]) => (
              <tr key={what}>
                <td>{what}</td>
                <td>{want}</td>
                <td>{was}</td>
                <td>{then}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          {paper.verdict}
          <small>{paper.sign}</small>
        </p>
      </div>
      <div className="row">
        <button type="button" className="go" style={{ fontSize: 22, padding: '8px 28px' }} onClick={onAgain}>
          <Icon n="arrow-clockwise" tone="glass" move="turn" size={26} />
          Again!
        </button>
        <button type="button" onClick={onTitle}>
          Course and racer
        </button>
      </div>
    </div>
  )
}

export default ({ part }: ModeProps) => {
  // 'use no memo': reads the live game while drawing.
  'use no memo'
  const [plans, setPlans] = useState<Array<CoursePlan>>([])
  const [pick, setPick] = useState(url.get('course') ?? '')
  const [ready, setReady] = useState<Ready | null>(null)
  const [busy, setBusy] = useState<string | null>('Looking at the part')
  const [failed, setFailed] = useState<string | null>(null)
  const [title, setTitle] = useState(!url.has('auto') && !url.has('go'))
  const [run, setRun] = useState(Number(url.get('run') ?? 0))
  const [racer, setRacer] = useState(url.get('racer') ?? localStorage.getItem('kart-racer') ?? 'hex')
  const [level, setLevel] = useState(Number(url.get('class') ?? localStorage.getItem('kart-class') ?? 0))
  const [game, setGame] = useState<Game | null>(null)
  const [banner, setBanner] = useState<Banner | null>(null)
  const { notice, say, clear } = useNotice()
  const { hint, ask, learned } = useHint('kart')
  const [paused, setPaused] = useState(false)
  const [musicOn, setMusicOn] = useState(localStorage.getItem('kart-music') !== '0')
  const music = useRef<KartAudio | null>(null)
  const talk = useMemo(() => factsOf(part), [part])
  const [beat, setBeat] = useState(0)
  const [faces, setFaces] = useState<Array<string>>([])
  const [views, setViews] = useState<Record<string, string>>({})
  const alive = useRef(true)
  const done = useRef(new Map<string, Ready>())
  const turn = useRef(0)

  /** Gets a course ready to race on, once. */
  const load = useCallback(
    async (plan: CoursePlan) => {
      const mine = ++turn.current
      setPick(plan.id)
      try {
        const known =
          done.current.get(plan.id) ?? (await prepare(part, plan, (text) => mine === turn.current && setBusy(text)))
        done.current.set(plan.id, known)
        if (mine !== turn.current || !alive.current) {
          return
        }
        setReady(known)
      } catch (e) {
        console.error(e)
        setFailed(String(e instanceof Error ? e.message : e))
      }
      if (mine === turn.current) {
        setBusy(null)
      }
    },
    [part],
  )

  const generate = useCallback(
    async (seed: number) => {
      setBusy('Looking for a way round')
      try {
        const looking = makePlan(part, seed, (text) => setBusy(text))
        // Meanwhile there is time here for what does not depend on the course.
        void measureLight(part, benchOf(part)).catch(() => {})
        const plan = await looking
        if (!alive.current) {
          return
        }
        setPlans((now) => [...now.filter((p) => !p.id.startsWith('made-')), plan])
        await load(plan)
      } catch (e) {
        console.error(e)
        setFailed(String(e instanceof Error ? e.message : e))
        setBusy(null)
      }
    },
    [part, load],
  )

  useEffect(() => {
    alive.current = true
    const hand = handMade(part)
    setPlans(hand)
    if (url.has('seed') || hand.length === 0) {
      void generate(Number(url.get('seed') ?? firstSeed(part)))
    } else {
      void load(hand.find((p) => p.id === url.get('course')) ?? hand[0]!)
    }
    // After the planners are off, which work while this does.
    setFaces(portraits())
    const timer = window.setInterval(() => setBeat((b) => b + 1), 66)
    return () => {
      alive.current = false
      // oxlint-disable-next-line react-hooks/exhaustive-deps -- a counter that stops stale loads, not an element
      turn.current++
      window.clearInterval(timer)
    }
  }, [part, load, generate])
  useEffect(() => {
    localStorage.setItem('kart-racer', racer)
    localStorage.setItem('kart-class', String(level))
  }, [racer, level])
  // Pictures of the courses, once there is time for it.
  useEffect(() => {
    if (busy || !title) {
      return
    }
    const plan = plans.find((p) => !views[p.id])
    if (!plan) {
      return
    }
    const t = window.setTimeout(
      () => setViews((v) => ({ ...v, [plan.id]: preview(part, plan, done.current.get(plan.id)?.track) })),
      60,
    )
    return () => window.clearTimeout(t)
  }, [busy, title, plans, views, part])

  const show = useCallback((b: Omit<Banner, 'id'>) => setBanner({ ...b, id: Math.random() }), [])
  useEffect(() => {
    if (!banner) {
      return
    }
    const t = window.setTimeout(() => setBanner(null), 900)
    return () => window.clearTimeout(t)
  }, [banner])
  const doing = useMemo(() => (busy ? stage(busy, talk) : ''), [busy, talk])
  const bio = useMemo(() => any(BIOS[racer] ?? must(BIOS.hex, 'bio')), [racer])

  const start = useCallback(() => {
    setBanner(null)
    clear()
    setPaused(false)
    setTitle(false)
    setRun((r) => r + 1)
  }, [clear])

  useEffect(() => {
    if (!title || busy || !ready) {
      return
    }
    const onKey = (e: KeyboardEvent) => {
      const i = RACERS.findIndex((r) => r.id === racer)
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault()
        start()
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        setRacer(RACERS[(i + 1) % RACERS.length]!.id)
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        setRacer(RACERS[(i + RACERS.length - 1) % RACERS.length]!.id)
      } else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
        const k = plans.findIndex((p) => p.id === pick)
        void load(plans[(k + 1) % plans.length]!)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [title, busy, ready, racer, start, plans, pick, load])

  const over = !title && game !== null && game.player.finished !== 0 && game.clock - game.player.finished > 2.2
  const best = useMemo(() => {
    if (!over) {
      return 0
    }
    const key = `kart2-best-${part.id}-${game.track.id}-${level}`
    const mine = Math.min(...game.player.laps, or(Number(localStorage.getItem(key)), Infinity))
    localStorage.setItem(key, String(mine))
    return mine
  }, [over, game, level, part.id])
  const plan = ready?.track.plan
  const flying = !title && !!game && game.clock < -4
  const playing = !title && !!game && !busy && !flying && !over
  const toggleMusic = useCallback(() => setMusicOn(music.current?.toggleMusic() ?? false), [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey) {
        return
      }
      if (e.code === 'KeyM' && !title && game) {
        toggleMusic()
      }
      if (e.code === 'KeyP' && playing) {
        setPaused((p) => !p)
      } else if (paused && (e.code === 'Space' || e.code === 'Enter')) {
        setPaused(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [title, game, playing, paused, toggleMusic])
  useEffect(() => {
    if (!playing) {
      setPaused(false)
    }
  }, [playing])

  return (
    <div className="kart">
      {ready && (
        <Canvas
          shadows="percentage"
          dpr={sharpness('kart')}
          gl={{ antialias: false, powerPreference: 'high-performance' }}
          camera={{ fov: 48, near: 0.5, far: 4200 }}
        >
          <Steady game="kart" />
          <Stage
            key={`${ready.track.id}-${run}-${String(title)}`}
            ready={ready}
            racer={racer}
            level={level}
            title={title}
            run={run}
            paused={paused}
            over={over}
            onBanner={show}
            say={say}
            learned={learned}
            music={music}
            talk={talk}
            onGame={setGame}
          />
        </Canvas>
      )}
      {!title && game && !busy && !flying && (
        <RaceHud game={game} banner={banner} notice={notice} hint={hint} ask={ask} tick={beat} />
      )}
      <PauseButton on={playing} paused={paused} toggle={() => setPaused((p) => !p)} />
      {playing && paused && (
        <Pause game={game} music={musicOn} onResume={() => setPaused(false)} onRestart={start} onMusic={toggleMusic} />
      )}
      {flying && !busy && TOUCH && (
        <button type="button" className="skip-tap" aria-label="Skip" onClick={() => tap('Enter')} />
      )}
      {flying && !busy && plan && (
        <div className="skip">
          <h2 className="ink">{plan.name}</h2>
          {plan.blurb}
          <br />
          {TOUCH ? (
            'Tap to skip'
          ) : (
            <>
              <kbd>Space</kbd> skip
            </>
          )}
        </div>
      )}
      {title && ready && plan && (
        <div className="title">
          <h1 className="ink">
            PART <i>KART</i>
          </h1>
          <div className="courses">
            {plans.map((p) => (
              <button type="button" key={p.id} className={p.id === pick ? 'on' : ''} onClick={() => void load(p)}>
                {views[p.id] ? (
                  <img src={views[p.id]} alt="" />
                ) : (
                  <img
                    alt=""
                    src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='132'/%3E"
                  />
                )}
                <em>{p.laps} laps</em>
                <b>{p.name}</b>
              </button>
            ))}
          </div>
          <div className="racers">
            {RACERS.map((r, i) => (
              <button
                type="button"
                key={r.id}
                className={r.id === racer ? 'on' : ''}
                style={{ '--c': r.color }}
                onClick={() => setRacer(r.id)}
              >
                {faces[i] && <img src={faces[i]} alt="" />}
                <b>{r.name}</b>
                <small>{r.what}</small>
              </button>
            ))}
          </div>
          <p className="bio">
            {RACERS.find((r) => r.id === racer)?.name}. {bio}
          </p>
          <div className="row">
            {CLASSES.map((c, i) => (
              <button type="button" key={c.name} className={i === level ? 'on' : ''} onClick={() => setLevel(i)}>
                {c.name}
                <small>{c.note}</small>
              </button>
            ))}
            <button type="button" onClick={() => void generate(2 + Math.floor(Math.random() * 9000))}>
              <Icon n="dice-five" size={24} />
              {plans.some((p) => p.id.startsWith('made-')) ? 'Another course' : 'Make up a course'}
            </button>
          </div>
          <button type="button" className="go" disabled={!!busy} onClick={start}>
            {busy ? `${doing}…` : 'CYCLE START'}
          </button>
          <div className="keys">
            <span>
              <kbd>W A S D</kbd>drive
            </span>
            <span>
              <kbd>Space</kbd>drift
            </span>
            <span>
              <kbd>E</kbd>item
            </span>
          </div>
        </div>
      )}
      {playing && !paused && (
        <Thumbs
          way={{ left: 'ArrowLeft', right: 'ArrowRight', down: 'ArrowDown' }}
          buttons={[
            { code: 'Space', icon: 'tire', label: 'Drift', tone: 'sky', big: true },
            ...(game.player.item
              ? [{ code: 'KeyE', icon: 'gift' as const, label: 'Item', tone: 'gold' as const }]
              : []),
          ]}
        />
      )}
      <Sideways />
      {over && !busy && <Results game={game} best={best} talk={talk} onAgain={start} onTitle={() => setTitle(true)} />}
      {failed && (
        <div className="loading-kart ink">
          <div>
            {failed}
            <small>Try another part. The machine is fine.</small>
          </div>
        </div>
      )}
      {!failed && busy && !ready && <Loading title="Part Kart" icon="race-car" color="#f43f5e" line={`${doing}…`} />}
    </div>
  )
}
