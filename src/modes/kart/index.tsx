// Part Kart: the title, the course picker and the race around the part.
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type PerspectiveCamera, type Vector3, Ray, DoubleSide, Vector3 as Vec } from 'three'
import type { ModeProps } from '..'
import { Icon } from '../../core/icons'
import { Loading } from '../../core/Loading'
import { useKeys } from '../../core/input'
import { sharpness, Steady } from '../../core/Steady'
import { factsOf, pick as any, type Talk } from '../../core/shoptalk'
import { KartAudio } from './audio'
import { type CoursePlan, firstSeed, handMade } from './courses'
import { Game } from './game'
import { CLASSES, type Controls, type Kart, RACERS } from './state'
import { type Banner, bannerFor, clock, RaceHud, type Radio, type Sign } from './hud'
import './kart.css'
import { portraits, preview } from './pictures'
import { breather, prepare } from './prepare'
import { INTRO, KartScene, type Ready } from './scene'
import { BIOS, countFor, RECORDS, type Remark, remark, report, stage } from './words'

const url = new URLSearchParams(location.search)

/** The first connected gamepad, read as the controls the game uses; null when there is none. */
const readGamepad = () => {
  const p = navigator.getGamepads?.().find((g) => g?.connected)
  if (!p) return null
  return {
    x: Math.abs(p.axes[0]) > 0.15 ? p.axes[0] : 0,
    gas: p.buttons[0].pressed || p.buttons[7]?.pressed,
    brake: p.buttons[1].pressed || p.buttons[6]?.pressed,
    drift: p.buttons[5]?.pressed || p.buttons[4]?.pressed,
    item: p.buttons[2].pressed || p.buttons[3].pressed,
  }
}

interface StageProps {
  ready: Ready
  racer: string
  level: number
  title: boolean
  run: number
  onBanner: (b: Omit<Banner, 'id'>) => void
  onSign: (s: Omit<Sign, 'id'>) => void
  onPlace: (s: string) => void
  onRadio: (text: string) => void
  talk: Talk
  onGame: (g: Game) => void
}

const Stage = ({ ready, racer, level, title, run, onBanner, onSign, onPlace, onRadio, talk, onGame }: StageProps) => {
  const { gl, camera, size, setDpr } = useThree()
  const keys = useKeys()
  const game = useMemo(() => new Game(ready.track, racer, CLASSES[level], run + 1), [ready, racer, level, run])
  const view = useMemo(() => new KartScene(gl, ready, game), [gl, ready, game])
  const sound = useRef<KartAudio | null>(null)
  const padItem = useRef(false)
  const ms = useRef({ cpu: 0, start: 0, frames: 0, slow: 0 })
  /** The commentary box: when it last spoke, and who was where. */
  const box = useRef({ quiet: 0, place: 0, held: 0, leading: 0, count: countFor(talk) })

  useEffect(() => () => view.dispose(), [view])
  useEffect(() => {
    onGame(game)
    view.close = localStorage.getItem('kart-close') === '1'
    if (title) {
      // Behind the menu the race runs by itself.
      game.auto = true
      game.clock = -0.02
    } else {
      if (url.has('auto')) game.auto = true
      if (!url.has('skip')) game.clock = -4 - INTRO
    }
    keys.clear()
  }, [game, view, title, keys, onGame])
  useEffect(() => {
    if (title) return
    const a = new KartAudio()
    a.startMusic()
    sound.current = a
    return () => {
      a.dispose()
      sound.current = null
    }
  }, [title])

  useEffect(() => {
    // For headless checks: run the race without drawing it.
    ;(window as unknown as Record<string, unknown>).__kart = {
      game,
      view,
      camera,
      ready,
      // Is a point inside the metal? Two of three rays decide.
      inside: (p: Vector3) => {
        let votes = 0
        for (const d of [new Vec(0.31, 0.52, 0.79), new Vec(-0.7, 0.11, 0.7), new Vec(0.2, -0.9, 0.37)])
          votes += ready.part.bvh.raycast(new Ray(p, d.normalize()), DoubleSide).length % 2
        return votes >= 2
      },
      sim: (seconds: number, look = true, input?: () => Controls, each?: () => void) => {
        const dt = 1 / 60
        for (let t = 0; t < seconds; t += dt) {
          game.step(dt, input?.() ?? { gas: 1, steer: 0, drift: false, item: false, back: false })
          if (look) {
            for (const e of game.events) view.handle(e)
            view.update(camera as PerspectiveCamera, dt, false)
          }
          each?.()
          game.events.length = 0
        }
      },
    }
    return () => void delete (window as unknown as Record<string, unknown>).__kart
  }, [game, view, camera, ready])

  const speak = (what: Remark, after: number, other?: Kart) => {
    if (box.current.quiet < after) return
    box.current.quiet = 0
    onRadio(remark(what, talk, game.player, other))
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
    const input: Controls = {
      gas: p?.gas ? 1 : p?.brake ? -1 : keys.y(),
      steer: p?.x || keys.x(),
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
    if (!title && game.clock < -4 && (enter || space)) game.clock = -4
    if (keys.hit('KeyR') && game.phase === 'race' && !title) game.rescue(game.player)
    if (keys.hit('KeyC') && !title) {
      view.close = !view.close
      localStorage.setItem('kart-close', view.close ? '1' : '0')
    }
    if (keys.hit('KeyM')) sound.current?.toggleMusic()
    const parts = Math.max(1, Math.ceil(dt / 0.017))
    for (let i = 0; i < parts; i++) {
      game.step(dt / parts, input)
      input.item = false
    }
    for (const event of game.events) {
      view.handle(event)
      if (title) continue
      sound.current?.handle(event, game)
      if (event.type === 'sign') onSign({ name: event.name, note: event.note })
      const banner = bannerFor(event, game)
      if (banner) onBanner(event.type === 'count' ? { ...banner, sub: box.current.count[3 - event.n] } : banner)
      if ('kart' in event && event.kart.human) {
        const news = (
          {
            fall: 'fall',
            wall: 'wall',
            hit: 'hit',
            shortcut: 'shortcut',
            leap: 'leap',
            lap: event.kart.lap === game.track.laps - 1 ? 'final' : undefined,
          } as Record<string, Remark | undefined>
        )[event.type]
        // Big moments may interrupt; bumps and scrapes wait their turn, and are often let go.
        if (news && (news === 'final' || Math.random() < (news === 'wall' ? 0.35 : 0.7)))
          speak(news, news === 'final' || news === 'fall' ? 2 : 7)
      }
    }
    game.events.length = 0
    if (!title && game.phase === 'race' && !game.player.finished) {
      const b = box.current
      const { place } = game.player
      b.quiet += dt
      b.leading = place === 1 ? b.leading + dt : 0
      b.held = place === b.place ? 0 : b.held + dt
      if (game.clock < 4) b.place = place
      else if (b.held > 0.7) {
        const up = place < b.place
        const other = game.ranking[up ? place : place - 2]
        b.place = place
        b.held = 0
        speak(
          place === 1 && Math.random() < 0.6
            ? 'first'
            : place === game.karts.length && Math.random() < 0.7
              ? 'last'
              : up
                ? 'up'
                : 'down',
          7,
          other,
        )
      } else if (b.leading > 24) {
        b.leading = 0
        speak('lead', 10)
      } else if (talk.features && b.quiet > 17) speak('part', 17)
    }
    view.update(camera as PerspectiveCamera, dt, title)
    if (!title) onPlace(view.place())
    sound.current?.update(game, title)
  })
  useFrame(() => {
    if (!title && game.clock > -4) view.drawMini({ x: size.width - 282, y: 10, w: 270, h: 186 })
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
    <EffectComposer scene={view.scene} multisampling={2}>
      <Bloom mipmapBlur intensity={0.6} luminanceThreshold={1.15} luminanceSmoothing={0.25} radius={0.7} />
      <ToneMapping mode={8} />
      <Vignette offset={0.32} darkness={0.42} />
    </EffectComposer>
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
  const time = (k: Kart) =>
    k.finished ||
    game.clock + Math.max(0.4, (game.track.laps * game.track.length - k.progress) / (game.level.speed * 1.05))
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
            [0, 1, 2, 3, 4, 5].map((i) => (
              <Icon key={i} n="sparkle" tone="gold" size={26} style={{ '--i': i } as React.CSSProperties} />
            ))}
        </div>
      )}
      <h2 className="ink">{paper.head}</h2>
      <p>
        Best lap {clock(fastest)}
        {fastest <= best + 1e-6 ? ` · ${record}` : ` · record ${clock(best)}`}
      </p>
      <ol>
        {game.ranking.map((k) => (
          <li key={k.index} className={k.human ? 'me' : ''} style={{ '--c': k.racer.color } as React.CSSProperties}>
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
        <button className="go" style={{ fontSize: 22, padding: '8px 28px' }} onClick={onAgain}>
          <Icon n="arrow-clockwise" tone="glass" move="turn" size={26} />
          Again!
        </button>
        <button onClick={onTitle}>Course and racer</button>
      </div>
    </div>
  )
}

export default ({ part }: ModeProps) => {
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
  const [sign, setSign] = useState<Sign | null>(null)
  const [place, setPlace] = useState('')
  const [radio, setRadio] = useState<Radio | null>(null)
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
        if (mine !== turn.current || !alive.current) return
        setReady(known)
      } catch (e) {
        console.error(e)
        setFailed(String(e instanceof Error ? e.message : e))
      }
      if (mine === turn.current) setBusy(null)
    },
    [part],
  )

  const generate = useCallback(
    async (seed: number) => {
      setBusy('Looking for a way round')
      try {
        const { makePlan } = await import('./generate')
        const plan = await makePlan(part, seed, breather(), (text) => setBusy(text))
        if (!alive.current) return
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
    setFaces(portraits())
    const hand = handMade(part)
    setPlans(hand)
    if (url.has('seed') || !hand.length) void generate(Number(url.get('seed') ?? firstSeed(part)))
    else void load(hand.find((p) => p.id === url.get('course')) ?? hand[0])
    const timer = window.setInterval(() => setBeat((b) => b + 1), 66)
    return () => {
      alive.current = false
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
    if (busy || !title) return
    const plan = plans.find((p) => !views[p.id])
    if (!plan) return
    const t = window.setTimeout(
      () => setViews((v) => ({ ...v, [plan.id]: preview(part, plan, done.current.get(plan.id)?.track) })),
      60,
    )
    return () => window.clearTimeout(t)
  }, [busy, title, plans, views, part])

  const say = useCallback((b: Omit<Banner, 'id'>) => setBanner({ ...b, id: Math.random() }), [])
  const speak = useCallback((text: string) => setRadio({ text, id: Math.random() }), [])
  const show = useCallback((s: Omit<Sign, 'id'>) => setSign({ ...s, id: Math.random() }), [])
  useEffect(() => {
    if (!banner) return
    const t = window.setTimeout(() => setBanner(null), banner.small ? 1100 : 900)
    return () => window.clearTimeout(t)
  }, [banner])
  useEffect(() => {
    if (!sign) return
    const t = window.setTimeout(() => setSign(null), 2600)
    return () => window.clearTimeout(t)
  }, [sign])

  useEffect(() => {
    if (!radio) return
    const t = window.setTimeout(() => setRadio(null), 5000)
    return () => window.clearTimeout(t)
  }, [radio])
  const doing = useMemo(() => busy && stage(busy, talk), [busy, talk])
  const bio = useMemo(() => any(BIOS[racer] ?? BIOS.hex), [racer])

  const start = useCallback(() => {
    setBanner(null)
    setRadio(null)
    setSign(null)
    setTitle(false)
    setRun((r) => r + 1)
  }, [])

  useEffect(() => {
    if (!title || busy || !ready) return
    const onKey = (e: KeyboardEvent) => {
      const i = RACERS.findIndex((r) => r.id === racer)
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault()
        start()
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') setRacer(RACERS[(i + 1) % RACERS.length].id)
      else if (e.code === 'ArrowLeft' || e.code === 'KeyA') setRacer(RACERS[(i + RACERS.length - 1) % RACERS.length].id)
      else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
        const k = plans.findIndex((p) => p.id === pick)
        void load(plans[(k + 1) % plans.length])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [title, busy, ready, racer, start, plans, pick, load])

  const over = !title && game?.player.finished && game.clock - game.player.finished > 2.2
  const best = useMemo(() => {
    if (!over || !game) return 0
    const key = `kart2-best-${part.id}-${game.track.id}-${level}`
    const mine = Math.min(...game.player.laps, Number(localStorage.getItem(key)) || Infinity)
    localStorage.setItem(key, String(mine))
    return mine
  }, [over, game, level, part.id])
  const plan = ready?.track.plan
  const flying = !title && !!game && game.clock < -4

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
            key={`${ready.track.id}-${run}-${title}`}
            ready={ready}
            racer={racer}
            level={level}
            title={title}
            run={run}
            onBanner={say}
            onSign={show}
            onPlace={setPlace}
            onRadio={speak}
            talk={talk}
            onGame={setGame}
          />
        </Canvas>
      )}
      {!title && game && !busy && !flying && (
        <RaceHud game={game} banner={banner} sign={sign} radio={radio} place={place} tick={beat} />
      )}
      {flying && !busy && plan && (
        <div className="skip">
          <h2 className="ink">{plan.name}</h2>
          {plan.blurb}
          <br />
          <kbd>Space</kbd> skip
        </div>
      )}
      {title && ready && plan && (
        <div className="title">
          <h1 className="ink">
            PART <i>KART</i>
          </h1>
          <div className="courses">
            {plans.map((p) => (
              <button key={p.id} className={p.id === pick ? 'on' : ''} onClick={() => void load(p)}>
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
                <small>{p.blurb}</small>
              </button>
            ))}
          </div>
          <div className="racers">
            {RACERS.map((r, i) => (
              <button
                key={r.id}
                className={r.id === racer ? 'on' : ''}
                style={{ '--c': r.color } as React.CSSProperties}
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
              <button key={c.name} className={i === level ? 'on' : ''} onClick={() => setLevel(i)}>
                {c.name}
                <small>{c.note}</small>
              </button>
            ))}
            <button onClick={() => void generate(2 + Math.floor(Math.random() * 9000))}>
              <Icon n="dice-five" size={24} />
              {plans.some((p) => p.id.startsWith('made-')) ? 'Another course' : 'Make up a course'}
            </button>
          </div>
          <button className="go" disabled={!!busy} onClick={start}>
            {busy ? `${doing}…` : 'CYCLE START'}
          </button>
          <div className="keys">
            <span>
              <kbd>W A S D</kbd>drive
            </span>
            <span>
              <kbd>Space</kbd>hop, hold in a bend to drift
            </span>
            <span>
              <kbd>E</kbd>use item
            </span>
            <span>
              <kbd>C</kbd>closer camera
            </span>
            <span>
              <kbd>R</kbd>rescue
            </span>
            <span>
              <kbd>M</kbd>music
            </span>
          </div>
        </div>
      )}
      {over && !busy && game && (
        <Results game={game} best={best} talk={talk} onAgain={start} onTitle={() => setTitle(true)} />
      )}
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
