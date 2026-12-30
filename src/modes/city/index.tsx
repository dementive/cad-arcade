/** The city mode: builds the town from the part, runs it, and wires up the camera, the controls and the screens. */
import { must } from '../../core/must'
import { useKeys } from '../../core/input'
import { TOUCH } from '../../core/Touch'
import { later } from '../../core/spare'
import { type Game, type PlayId, PLAYS } from './play/play'
import { fit } from './plan/fit'
import { OrbitControls } from '@react-three/drei'
import { Canvas, type RootState, useFrame, useThree } from '@react-three/fiber'
import { type ComponentRef, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  type Camera,
  Color,
  PerspectiveCamera,
  Raycaster,
  type Scene as ThreeScene,
  Vector2,
  Vector3,
  type WebGLRenderer,
} from 'three'
import type { ModeProps } from '..'
import { Loading } from '../../core/Loading'
import { sharpness, Steady } from '../../core/Steady'
import { raycast } from '../../core/surface'
import './city.css'
import { Card, DISASTERS, type Kind, LookHud, type Menu, Modes } from './ui/hud'
import { Director } from './ui/director'
import { Pause } from './ui/pause'
import { PauseButton } from '../../core/Pause'
import { Talk } from './ui/talk'
import { Lens, perspective } from './ui/lens'
import { lighten } from './render/lighten'
import { solidOf } from './play/solid'
import { layTrack } from './ui/track'
import { pace, quietly } from './plan/pace'
import { planCity } from './plan/plan'
import { type Focus, Look } from './render/post'
import { siteNote } from './ui/gazette'
import { sunSide } from './render/sky'
import type { Kind as Sort } from './sky/weather'
import { type View, viewsOf } from './ui/views'
import { type Disaster, type Followed, type Picked, type Wheel, World } from './world/world'
import { raiseTown } from './world/raising'

declare global {
  interface Window {
    /** The city's hooks for the scripts that drive it. */
    __city?: Record<string, unknown>
    __three?: unknown
    __look?: unknown
    __game?: unknown
    __gpu?: { median: number | undefined; best: number | undefined }
    __pixels?: (look: Look, scene: ThreeScene, camera: Camera, world: World) => void
  }
}

/** How many things there are to say on the way. */
const STEPS = 13
/** Early or late sun, when the shadows are long and the walls are warm. */
const HOURS = [10.4, 17.2, 9.4, 15.6, 17.6]
const PLAY = PLAYS.find((p) => p.id === new URLSearchParams(location.search).get('play'))?.id ?? null
/** `TIME_ELAPSED_EXT` of the timer query extension. */
const TIME_ELAPSED = 0x88bf
const FX = (q: string) => location.search.includes(q)
/** How many pixels are drawn for one of the page's. The picture itself is always as sharp as the screen: see resolve.ts. */
const DIAL = { now: FX('pin') ? Math.min(window.devicePixelRatio, 1.25) : sharpness('city', 1.25) }

/** Which of them want nobody living here. */
const BARE: Partial<Record<PlayId, boolean>> = { build: true }

const lookOf = (gl: WebGLRenderer, world: World) =>
  Object.assign(new Look(gl, world.sky.volume, true), {
    before: (...q: [PerspectiveCamera, number, number]) => world.sky.paint(gl, ...q),
    after: (...q: Parameters<typeof world.sea.see>) => {
      world.sea.see(...q)
      world.motes.see(q[2].texture)
    },
  })

/** Hands out the graphics chip before there is anything to see. */
type Chip = Pick<RootState, 'gl' | 'scene' | 'camera'>
const Early = ({ take }: { take: (chip: Chip) => void }) => {
  const get = useThree((s) => s.get)
  useEffect(() => take(get()), [get, take])
  return null
}

const Scene = ({
  world,
  look,
  director,
  onPick,
  onDrag,
  focus,
  onReady,
  play,
  onGame,
  leave,
  paused,
}: {
  paused: boolean
  play: PlayId | null
  onGame: (g: Game | null) => void
  leave: () => void
  world: World
  look: Look
  director: Director
  onPick: (c: Picked | null) => void
  onDrag: () => void
  focus: Focus
  onReady: () => void
}) => {
  'use no memo' // reads the live world and director while drawing
  const { camera, gl, scene, size } = useThree()
  const get = useThree((s) => s.get)
  useEffect(() => {
    window.__three = get
    return () => {
      delete window.__three
      delete window.__look
    }
  }, [get])
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  useEffect(() => {
    window.__look = look
  }, [look])
  /** Everything goes to the graphics chip before anybody sees it, a little at a time. */
  const ready = useRef(false)
  const shown = useRef(onReady)
  useLayoutEffect(() => {
    shown.current = onReady
  })
  useEffect(() => {
    world.tall = size.height * DIAL.now
  }, [world, size.height])
  useEffect(() => {
    let gone = false
    camera.position.copy(director.start.eye)
    camera.lookAt(0, 0, 0)
    scene.add(world.root)
    ready.current = false
    const rest = lighten(world.root)
    void pace(
      world.warm(gl, scene, perspective(camera), look),
      () => {},
      () => gone,
    ).then(() => {
      if (gone) {
        return
      }
      ready.current = true
      // What is solid, for the camera: put together beside the opening shot. A game asks for it itself.
      if (!world.plan.bare) {
        director.hurry = () => void solidOf(world)
        if (director.waits) {
          director.hurry()
        }
        void solidOf(world, true).then((solid) => {
          if (!gone) {
            director.lens = new Lens(world, solid)
            void layTrack(solid, world).then(rest)
          }
        })
      }
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (!gone) {
            shown.current()
          }
        }),
      )
    })
    return () => {
      gone = true
      scene.remove(world.root)
    }
  }, [scene, world, gl, camera, look, director])
  /** The game that has the camera, if one has. */
  const game = useRef<Game | null>(null)
  const keys = useKeys()
  const told = useRef({ onGame, leave })
  useLayoutEffect(() => {
    told.current = { onGame, leave }
  })
  const still = useRef(paused)
  useLayoutEffect(() => {
    still.current = paused
  })
  useEffect(() => {
    const load = PLAYS.find((p) => p.id === play)?.load
    if (!load) {
      return
    }
    const life = { gone: false }
    const over = () => life.gone
    let made: Game | null = null
    const fov = perspective(camera).fov
    const end = () => {
      if (!made) {
        return
      }
      scene.remove(made.group)
      made.end()
      made = game.current = null
      delete window.__game
      Object.assign(camera, { fov })
      camera.up.set(0, 0, 1)
      perspective(camera).updateProjectionMatrix()
      director.goto(director.start.eye, director.start.target)
    }
    void (async () => {
      const { play: p } = await load()
      const bare = play !== null && BARE[play] === true
      while (!over() && (!ready.current || world.plan.bare !== bare)) {
        // oxlint-disable-next-line eslint-react/web-api-no-leaked-timeout -- a poll that ends with the effect, nothing to clear
        await new Promise((f) => setTimeout(f, 50))
      }
      if (over()) {
        return
      }
      director.fly = director.follow = null
      made = await p.start({
        world,
        camera: perspective(camera),
        gl,
        el: gl.domElement,
        keys,
      })
      // All it is made of is ready before it is seen.
      await quietly(world.shaders(gl, scene, perspective(camera), look, made.group), over, () => true)
      if (over()) {
        end()
        return
      }
      keys.clear()
      scene.add(made.group)
      game.current = made
      window.__game = made
      told.current.onGame(made)
    })().catch((e: unknown) => {
      console.error('The game did not start', e)
      told.current.leave()
    })
    return () => {
      life.gone = true
      end()
      told.current.onGame(null)
    }
  }, [play, world, camera, gl, scene, keys, director, look])
  /** What was clicked, and from where: the lens holds it until you go somewhere else. */
  const nodded = useRef(0)
  const held = useRef<{ at: Vector3; from: Vector3 } | null>(null)
  /** In refs, so that a redraw between press and release does not lose the click. */
  const down = useRef<[number, number, number] | null>(null)
  const picked = useRef(onPick)
  useLayoutEffect(() => {
    picked.current = onPick
  })
  const drawn = useRef({ calls: 0, triangles: 0 })
  const cost = useRef({ ms: 0, frames: 0, longest: 0 })
  useEffect(() => {
    // A click that was not a drag asks who lives there.
    const el = gl.domElement
    // Fingers on the glass: a second one makes it a pinch, not a tap.
    const fingers = new Set<number>()
    let pinched = false
    let lastTap: [number, number, number] | null = null
    const onDown = (e: PointerEvent) => {
      fingers.add(e.pointerId)
      if (fingers.size > 1) {
        pinched = true
      }
      if (game.current) {
        return
      }
      down.current = [e.clientX, e.clientY, performance.now()]
      director.hold(perspective(camera), must(controls.current, 'controls').target)
    }
    const caster = new Raycaster()
    const cast = (e: MouseEvent) => {
      const r = el.getBoundingClientRect()
      caster.setFromCamera(
        new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2),
        camera,
      )
      return world.pick(caster.ray)
    }
    const onUp = (e: PointerEvent) => {
      fingers.delete(e.pointerId)
      const d = down.current
      down.current = null
      const was = pinched
      // The tap that brings the bare picture back picks nothing.
      const bare = e.pointerType !== 'mouse' && document.documentElement.dataset.bare !== undefined
      if (fingers.size === 0) {
        pinched = false
      }
      // A finger moves a little more than a mouse.
      if (!d || was || bare || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > (e.pointerType === 'mouse' ? 6 : 12)) {
        lastTap = null
        return
      }
      const hit = cast(e)
      held.current = hit ? { at: hit.at.clone(), from: camera.position.clone() } : null
      picked.current(hit)
      // iOS sends no double click to a canvas that takes all touches, so two taps are counted here.
      if (e.pointerType !== 'mouse') {
        const l = lastTap
        if (l && e.timeStamp - l[2] < 350 && Math.hypot(e.clientX - l[0], e.clientY - l[1]) < 30) {
          lastTap = null
          onDouble(e)
        } else {
          lastTap = [e.clientX, e.clientY, e.timeStamp]
        }
      }
    }
    const onCancel = (e: PointerEvent) => {
      fingers.delete(e.pointerId)
      down.current = null
      if (fingers.size === 0) {
        pinched = false
      }
    }
    const onDouble = (e: MouseEvent) => {
      if (game.current) {
        return
      }
      const hit = cast(e)
      if (!hit || director.follow) {
        return
      }
      const back = camera.position.clone().sub(hit.at).normalize()
      back.z = Math.max(0.35, back.z)
      director.goto(
        hit.at.clone().addScaledVector(back.normalize(), Math.max(6, camera.position.distanceTo(hit.at) * 0.3)),
        hit.at,
      )
    }
    const onMove = (e: PointerEvent) => {
      const d = down.current
      if (d && director.follow && Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 6) {
        director.turned = true
      }
    }
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onCancel)
    el.addEventListener('dblclick', onDouble)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onCancel)
      el.removeEventListener('dblclick', onDouble)
    }
  }, [camera, gl, world, director])

  useFrame((_, delta) => {
    const t0 = performance.now()
    const dt = Math.min(delta, 0.05)
    const c = controls.current
    if (c === null || !ready.current) {
      return
    }
    const target = c.target
    const g = game.current
    c.enabled = !g
    if (g && !still.current) {
      g.frame(dt)
    }
    if (g?.inside) {
      return
    }
    // Zooming to where the mouse is would pull away from whoever you follow.
    c.zoomToCursor = !director.follow
    if (g) {
      target.copy(g.target)
    } else {
      director.step(dt, perspective(camera), target, holding.current, world.speed)
    }
    if (g) {
      director.eye.copy(camera.position)
      director.target.copy(target)
    } else {
      c.update()
      director.settle(dt, perspective(camera), target)
    }
    const distance = camera.position.distanceTo(target)
    if (camera instanceof PerspectiveCamera) {
      const near = g ? Math.min(g.clip, Math.max(0.06, distance * 0.02)) : director.near(camera.position, distance)
      if (Math.abs(camera.near - near) > near * 0.1) {
        camera.near = near
        camera.far = 4200
        camera.updateProjectionMatrix()
      }
    }
    world.tall = size.height * DIAL.now
    world.u.uTurn.value = look.turn
    world.update(delta, camera, target, gl, scene)
    // Only when something really big comes down: one soft nod, no rattling, and back to exactly where it was.
    const nod = Math.sin(world.shake * 14) * world.shake ** 2 * Math.min(0.12, distance * 0.003)
    camera.position.z += nod - nodded.current
    nodded.current = nod
    const h = held.current
    if (h && (director.follow || h.from.distanceTo(camera.position) > h.from.distanceTo(h.at) * 0.25)) {
      held.current = null
    }
    look.pin = g ? g.pin : director.follow ? director.follow.position().p : (held.current?.at ?? null)
    look.reach = g?.reach ?? 1.5
    look.mode = g && !g.blur ? 'off' : focus
    look.fallback = distance
    look.night = world.u.uNight.value
    look.dazzled = world.u.uFlares.value > 0
    look.haze.copy(world.sky.haze)
    look.light(world.sky.sun.color, world.sky.sun.intensity, world.u.uSkyTop.value, world.u.uSunDir.value)
    const big = world.part.size.length()
    look.hazeSpan = big * (1.9 + 2.2 * world.sky.low)
    look.hazeStart = Math.max(0, camera.position.distanceTo(world.part.center) - big * 0.55)
    look.exposure = world.sky.exposure * (1 - director.dark)
    look.far = world.sky.far
    const ms = performance.now() - t0
    const k = cost.current
    k.ms += (ms - k.ms) * 0.05
    k.frames++
    k.longest = Math.max(ms, k.longest * 0.99)
    const hh = Math.floor(world.hour)
    window.__arcade = {
      ...world.stats,
      hour: +world.hour.toFixed(2),
      night: +world.u.uNight.value.toFixed(2),
      updateMs: +k.ms.toFixed(2),
      maxMs: +k.longest.toFixed(1),
      clock: `${hh}:${Math.floor((world.hour - hh) * 60)}`,
      ...drawn.current,
      gpu: window.__gpu,
      eye: camera.position.toArray().map((v) => +v.toFixed(1)),
      target: target.toArray().map((v) => +v.toFixed(1)),
      distance: +distance.toFixed(1),
      size: [size.width, size.height],
    }
  }, -1)
  useFrame((state, delta) => {
    if (!ready.current) {
      return
    }
    if (game.current?.inside) {
      game.current.paint(Math.min(delta, 0.05))
      return
    }
    look.size(
      state.size.width * DIAL.now,
      state.size.height * DIAL.now,
      state.gl.domElement.width,
      state.gl.domElement.height,
    )
    look.render(state.scene, perspective(camera), Math.min(delta, 0.05))
    // For scripts that look at single pixels.
    window.__pixels?.(look, state.scene, camera, world)
  }, 1)

  // Count one whole frame, shadows and passes included.
  useEffect(() => {
    gl.info.autoReset = false
    const id = { stop: false }
    const tick = () => {
      if (id.stop) {
        return
      }
      drawn.current = { calls: gl.info.render.calls, triangles: gl.info.render.triangles }
      gl.info.reset()
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    return () => {
      id.stop = true
      gl.info.autoReset = true
    }
  }, [gl])

  // How long the GPU really takes, with ?gpu.
  useEffect(() => {
    if (!FX('gpu')) {
      return
    }
    const ctx = gl.getContext()
    if (!(ctx instanceof WebGL2RenderingContext)) {
      return
    }
    if (ctx.getExtension('EXT_disjoint_timer_query_webgl2') === null) {
      return
    }
    let query: WebGLQuery | null = null
    let open = false
    const id = { stop: false }
    const seen: Array<number> = []
    const tick = () => {
      if (id.stop) {
        return
      }
      if (open) {
        ctx.endQuery(TIME_ELAPSED)
        open = false
      }
      if (query !== null && ctx.getQueryParameter(query, ctx.QUERY_RESULT_AVAILABLE) === true) {
        seen.push(ctx.getQueryParameter(query, ctx.QUERY_RESULT) / 1e6)
        if (seen.length > 40) {
          seen.shift()
        }
        const sorted = [...seen].sort((a, b) => a - b)
        window.__gpu = { median: sorted[sorted.length >> 1], best: sorted[0] }
        ctx.deleteQuery(query)
        query = null
      }
      if (!query) {
        query = must(ctx.createQuery())
        ctx.beginQuery(TIME_ELAPSED, query)
        open = true
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    return () => void (id.stop = true)
  }, [gl])

  const holding = useRef(false)
  return (
    <>
      <OrbitControls
        ref={controls}
        makeDefault
        enableDamping
        dampingFactor={0.09}
        zoomToCursor
        minDistance={0.8}
        maxDistance={620}
        rotateSpeed={0.6}
        panSpeed={0.9}
        zoomSpeed={0.9}
        target={director.start.target}
        onStart={() => {
          holding.current = true
          onDrag()
        }}
        onEnd={() => (holding.current = false)}
      />
    </>
  )
}

/** Whatever it is, from a good place. Visitors come in from the north-east: nobody wants to stand there. */
const see = (director: Director, id: Disaster, at: { target: Vector3; distance: number }, world: World) => {
  const { core, main } = world.top
  // The water comes up everywhere.
  const or = id === 'flood' ? [main.spot, ...core].map(([x, y]) => new Vector3(x, y, main.z + 3)) : undefined
  director.show(
    at.target,
    at.distance,
    id === 'mill' || id === 'rocket' ? 0.45 : 0.72,
    id === 'ufo' ? 0.57 : undefined,
    or,
  )
}
export default function City({ part }: ModeProps) {
  'use no memo' // reads the live world and director while drawing
  const [world, setWorld] = useState<World | null>(null)
  const [lens, setLens] = useState<{ look: Look; chip: unknown } | null>(null)
  /** No flat ground anywhere. */
  const [refused, setRefused] = useState(false)
  const [card, setCard] = useState<Picked['card'] | null>(null)
  const [busy, setBusy] = useState({ line: 'Surveying the part, evicting the burrs…', done: 0 })
  const [ready, setReady] = useState(false)
  const [views, setViews] = useState<Array<View>>([])
  const [found, setFound] = useState(0)
  const [hour, setHour] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState(1)
  /** What the sky is up to, and what you chose, if you did. */
  const [weather, setWeather] = useState<{ now: Sort; picked: Sort | null }>({ now: 'fair', picked: null })
  const [following, setFollowing] = useState<{ kind: Kind; name: string } | null>(null)
  /** One list open at a time. */
  const [menu, setMenu] = useState<Menu | null>(null)
  /** Which place the camera was sent to, until you move it. */
  const [place, setPlace] = useState<string | null>('part')
  /** Sent away from the whole part by a button: Escape goes back there first. */
  const away = useRef(false)
  const pending = useRef<Picked | null>(null)
  /** What you are doing here, besides looking: chosen, and under way. */
  const [play, setPlay] = useState<PlayId | null>(
    PLAYS.some((p) => p.id === PLAY && p.load !== undefined) ? PLAY : null,
  )
  const [game, setGame] = useState<Game | null>(null)
  /** Escape in a game. */
  const [paused, setPaused] = useState(false)
  const bare = !!play && !!BARE[play]
  /** The graphics chip, as soon as the page has it: a new canvas for every town, so that nothing of the last one stays. */
  const chip = useMemo(() => ({ of: `${part.id} ${String(bare)}`, ...later<Chip>() }), [part.id, bare])
  /** The one notice of looking: what the city has to say, now and then. Never over a card or a menu, and not while a game runs. */
  const talk = useMemo(() => new Talk(), [])
  const gate = useRef({ play, card, menu })
  useLayoutEffect(() => {
    gate.current = { play, card, menu }
  })
  const lastNews = useRef(-Infinity)
  const hello = useRef('')
  const news = useRef((_: string) => {})
  useLayoutEffect(() => {
    news.current = (text) => {
      const g = gate.current
      const at = performance.now()
      if (g.play || g.card || g.menu || at - lastNews.current < 30_000) {
        return
      }
      lastNews.current = at
      talk.say(text, { life: 4000 })
    }
  })
  /** What began by itself outranks the rest, and goes there when clicked. */
  const showRef = useRef((_: string) => {})
  const begun = useRef((_: string, __: string) => {})
  useLayoutEffect(() => {
    begun.current = (id, label) => {
      const g = gate.current
      if (g.play || g.card || g.menu) {
        return
      }
      talk.say(`Now on: ${label}`, { rank: 2, tone: 'good', life: 4000, act: () => showRef.current(id) })
    }
  })
  useEffect(() => {
    if (!ready || gate.current.play || !hello.current) {
      return
    }
    lastNews.current = performance.now()
    talk.say(hello.current, { life: 4000 })
    hello.current = ''
  }, [ready, talk])
  // Nothing is said over a card or a menu.
  useEffect(() => {
    if (menu || card) {
      talk.clear()
    }
  }, [menu, card, talk])
  // oxlint-disable-next-line react/set-state-in-effect -- a new game starts unpaused
  useEffect(() => setPaused(false), [play, game])
  useEffect(() => {
    if (game) {
      game.paused = paused
    }
  }, [game, paused])
  const [focus, setFocus] = useState<Focus>(FX('noblur') ? 'off' : FX('mini') ? 'mini' : 'soft')

  // Built after the first paint, so the loading line shows; and thrown away on leaving.
  useEffect(() => {
    let made: World | null = null
    let look: Look | null = null
    let gone = false
    let fitted = part
    // oxlint-disable-next-line react/set-state-in-effect -- a new part starts afresh
    setRefused(false)
    setReady(false)
    setWorld(null)
    const start = async () => {
      fitted = fit(part)
      let n = 0
      const say = (t: string) => setBusy({ line: siteNote(t), done: ++n / STEPS })
      const plan = await pace(planCity(fitted, bare), say, () => gone)
      if (!plan) {
        return
      }
      made = new World(plan, HOURS[Math.abs(plan.seed) % HOURS.length])
      // Everything that can freeze has, with ?frozen.
      if (FX('frozen')) {
        made.sea.frost.colder = 1.4
      }
      const { gl, scene, camera } = await chip.promise
      // The chip makes its shaders while the town goes up.
      look = lookOf(gl, made)
      made.early(gl, look)
      const [town, eye] = [made, look]
      let ahead: Promise<unknown> = Promise.resolve()
      const over = () => gone
      await pace(
        raiseTown(town),
        (t) => {
          say(t)
          ahead = ahead.then(() => pace(town.shaders(gl, scene, perspective(camera), eye), () => {}, over))
        },
        over,
      )
      await ahead
      if (gone) {
        return
      }
      const seen = await pace(viewsOf(made), say, () => gone)
      if (!seen) {
        return
      }
      setViews(seen)
      made.onNews = (text) => news.current(text)
      hello.current = made.stories.hello
      made.shows.onBegin = (e) => begun.current(e.id, e.label)
      setHour(made.hour)
      setLens({ look, chip })
      setWorld(made)
    }
    const id = setTimeout(() => {
      start().catch((error: unknown) => {
        console.warn('No city here', error)
        if (!gone) {
          setRefused(true)
        }
      })
    }, 30)
    return () => {
      gone = true
      clearTimeout(id)
      made?.dispose()
      look?.dispose()
      if (fitted !== part) {
        fitted.geometry.dispose()
      }
      delete window.__arcade
      delete window.__city
    }
  }, [part, bare, chip])

  const director = useMemo(() => (views.length !== 0 ? new Director(views[0]!) : null), [views])
  useEffect(() => {
    if (!world) {
      return
    }
    // By the minute: the page is only drawn again when the clock on it changes.
    const id = setInterval(() => {
      setHour(Math.floor(world.hour * 60) / 60)
      const { now, picked } = world.air
      setWeather((w) => (w.now === now && w.picked === picked ? w : { now, picked }))
    }, 120)
    return () => clearInterval(id)
  }, [world])
  useEffect(() => {
    if (world) {
      Object.assign(world, { playing, speed })
    }
  }, [world, playing, speed])
  // Something else to notice: a face right up against the windows.
  useEffect(() => {
    if (!world || !director) {
      return
    }
    const id = setInterval(() => {
      if (director.eye.distanceTo(director.target) < 7 && !director.follow) {
        world.react('close')
      }
    }, 4000)
    return () => clearInterval(id)
  }, [world, director])
  // Whoever you followed flew off into the distance: back to the city.
  useEffect(() => {
    const id = setInterval(() => {
      if (director?.follow?.gone?.()) {
        director.back()
        setFollowing(null)
        setCard(null)
      }
    }, 500)
    return () => clearInterval(id)
  }, [director])

  // Hooks for scripts/shot.mjs.
  useEffect(() => {
    if (!world || !director || !ready) {
      return
    }
    const go = (id: string, h?: number) => {
      const v = views.find((q) => q.id === id)
      if (v) {
        director.goto(v.eye, v.target, 0.05)
      }
      if (h !== undefined) {
        world.hour = h
        setPlaying(false)
      }
      world.u.uGrow.value = 9
      return !!v
    }
    const look = (ex: number, ey: number, ez: number, tx: number, ty: number, tz: number, h?: number) => {
      director.goto(new Vector3(ex, ey, ez), new Vector3(tx, ty, tz), 0.05)
      if (h !== undefined) {
        go('', h)
      }
    }
    const show = (id: Disaster, at: { target: Vector3; distance: number }) => see(director, id, at, world)
    const cause = (id: Disaster) => {
      const at = world.cause(id)
      if (at) {
        show(id, at)
      }
      return !!at
    }
    const event = (id: string) => {
      world.shows.onReady = (_, q) => {
        if (q) {
          director.attend(q)
        }
      }
      return world.shows.ask(id)
    } /** Like `go`, with the town running. */
    const run = (h: number, times = 1) => {
      world.u.uGrow.value = 9
      world.hour = h
      setSpeed(times)
      setPlaying(true)
    }
    window.__city = {
      raycast,
      hex: (c: [number, number, number]) => `#${new Color(...c).getHexString()}`,
      world,
      director,
      go,
      look,
      cause,
      event,
      show,
      run,
      troubles: DISASTERS.filter((d) => d.id !== 'rocket' || world.top.islands.some((i) => i.kind === 2)).map(
        (d) => d.id,
      ),
      views: views.map((v) => v.id),
      places: views,
      maps: world.plan.levels.map((l) => l.map),
    }
  }, [world, director, views, ready])

  const out = useRef<() => boolean>(() => false)
  /** U hides all that lies over the picture, U or Escape brings it back. */
  const [told, setTold] = useState(false)
  const hideAll = useRef<() => void>(() => {})
  const idle = useRef(0)
  useLayoutEffect(() => {
    hideAll.current = () => {
      const root = document.documentElement
      const on = root.dataset.bare === undefined
      if (on && !ready) {
        return
      }
      clearTimeout(idle.current)
      if (on) {
        root.dataset.bare = ''
        idle.current = window.setTimeout(() => {
          root.dataset.idle = ''
        }, 2000)
        const n = +(localStorage.getItem('city-bare-told') ?? 0)
        if (n < 2) {
          localStorage.setItem('city-bare-told', String(n + 1))
          setTold(true)
          // oxlint-disable-next-line eslint-react/web-api-no-leaked-timeout -- a hint that fades; nothing to cancel
          setTimeout(() => setTold(false), 2000)
        }
      } else {
        delete root.dataset.bare
        delete root.dataset.idle
        setTold(false)
      }
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur()
      }
    }
  })
  useEffect(() => {
    const root = document.documentElement
    // Escape closes what is open. Only with nothing open does it leave the city.
    const onKey = (e: KeyboardEvent) => {
      const typing =
        e.target instanceof HTMLElement &&
        (e.target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName))
      if (e.code === 'Escape' && root.dataset.bare !== undefined) {
        e.preventDefault()
        e.stopImmediatePropagation()
        hideAll.current()
      } else if (e.code === 'KeyU' && !e.repeat && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        hideAll.current()
      } else if (e.code === 'Escape' && out.current()) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    }
    // The pointer goes after two seconds of rest.
    const onMove = () => {
      if (root.dataset.bare === undefined) {
        return
      }
      delete root.dataset.idle
      clearTimeout(idle.current)
      idle.current = window.setTimeout(() => {
        root.dataset.idle = ''
      }, 2000)
    }
    // A finger has no U: a tap on the bare picture brings everything back.
    let tapped: [number, number, number] | null = null
    const onTouchDown = (e: PointerEvent) => {
      tapped = e.pointerType === 'mouse' || !e.isPrimary ? null : [e.clientX, e.clientY, e.timeStamp]
    }
    const onTouchUp = (e: PointerEvent) => {
      const d = tapped
      tapped = null
      if (
        d &&
        root.dataset.bare !== undefined &&
        e.timeStamp - d[2] < 400 &&
        Math.hypot(e.clientX - d[0], e.clientY - d[1]) < 12
      ) {
        hideAll.current()
      }
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerdown', onTouchDown)
    window.addEventListener('pointerup', onTouchUp)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onTouchDown)
      window.removeEventListener('pointerup', onTouchUp)
      clearTimeout(idle.current)
      delete root.dataset.bare
      delete root.dataset.idle
    }
  }, [])

  if (refused) {
    return <p className="loading">Planning permission refused: there is honestly nothing here to stand on.</p>
  }
  const loading = !ready && (
    <Loading title="Tiny City" icon="buildings" color="#c084fc" line={busy.line} done={busy.done} />
  )
  // There from the start and empty at first: a town takes a while, and so do shaders.
  const view = (scene: ReactNode) => (
    <div className="city-view">
      <Canvas
        key={chip.of}
        flat
        frameloop={world ? 'always' : 'never'}
        dpr={Math.min(
          window.devicePixelRatio,
          2,
          Math.max(1, Math.sqrt(5.4e6 / (window.innerWidth * window.innerHeight))),
        )}
        gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
        camera={{ fov: 34, near: 2, far: 4200, up: [0, 0, 1] }}
      >
        <Early take={chip.resolve} />
        {scene}
      </Canvas>
    </div>
  )
  if (!world || !director || lens?.chip !== chip) {
    return (
      <div className="city">
        {loading}
        {view(null)}
      </div>
    )
  }

  const toggle = (m: Menu) => setMenu(menu === m ? null : m)
  const fly = (v: View) => {
    if (v.id === 'under') {
      world.react('under')
    }
    setCard(null)
    setFollowing(null)
    setPlace(v.id)
    away.current = v.id !== 'part'
    if (v.id === 'part') {
      setMenu(null)
    }
    director.goto(v.eye, v.target)
  }
  const chase = (kind: Kind, name: string, f: Followed | null | undefined, c: Picked['card'] | null) => {
    if (!f) {
      return
    }
    director.chase(f)
    setFollowing({ kind, name })
    setPlace(null)
    setMenu(null)
    setCard(c)
    world.react('follow')
  }
  const follow = (kind: Kind) => {
    if (kind === 'person' || kind === 'animal') {
      // Somebody else than just now, if anybody else is out.
      const next = () => (kind === 'person' ? world.someone() : world.critter())
      let p = next()
      for (let i = 0; i < 5 && p?.card.title === following?.name; i++) {
        p = next()
      }
      if (p) {
        chase(kind, p.card.title, p.follow, p.card)
      }
    } else if (kind === 'plane') {
      const p = world.flying()
      if (p) {
        chase(kind, p.card.title, p.follow, p.card)
      }
    } else {
      chase(
        kind,
        { car: 'a car', train: 'the Rim Express', other: '' }[kind],
        kind === 'car' ? world.followCar() : world.followTrain(),
        null,
      )
    }
  }
  /** A click on somebody in the picture, or on Follow on their card. */
  const join = (q: Picked) =>
    chase(q.card.day ? 'person' : q.animal ? 'animal' : q.flies ? 'plane' : 'car', q.card.title, q.follow, q.card)
  /** The one way out of everything, a step at a time. False when nothing is open. */
  // oxlint-disable-next-line react/refs -- set while drawing, as everything below uses it: the early return above rules out a hook here
  out.current = () => {
    if (game) {
      if (paused) {
        setPaused(false)
      } else if (!game.back()) {
        setPaused(true)
      }
    } else if (play) {
      setPlay(null)
    } else if (menu) {
      setMenu(null)
    } else if (following || card) {
      if (following || director.before) {
        director.back()
      }
      setFollowing(null)
      setCard(null)
    } else if (away.current) {
      fly(views[0]!)
    } else {
      return false
    }
    return true
  }
  const pick = (q: Picked | null) => {
    setFound(world.found.size)
    pending.current = q
    // Bare metal is as good as nothing while there is something to close.
    const nothing = q === null || (q.bare && (menu !== null || following !== null || card !== null))
    if (nothing) {
      if (menu || following || card) {
        out.current()
      }
      return
    }
    setMenu(null)
    if (following && q.follow) {
      join(q)
      return
    }
    director.follow = null
    setFollowing(null)
    setCard(q.card)
  }
  const cause = (id: Disaster) => {
    const at = world.cause(id)
    setCard(null)
    setMenu(null)
    if (id === 'fireworks') {
      // By day they are pale, and from above one looks at the ground behind them.
      if (world.hour > 5 && world.hour < 20.5) {
        world.hour = 21
        setHour(21)
      }
      if (!director.follow) {
        across(0.85, 0.1)
      }
      return
    }
    if (!at) {
      return
    }
    setFollowing(null)
    setPlace(null)
    away.current = true
    see(director, id, at, world)
  }
  /** One of shows/: the clock goes to its hour, and the camera to it as soon as it is there. */
  const show = (id: string) => {
    const e = world.shows.able.find((q) => q.id === id)
    if (!e) {
      return
    }
    setMenu(null)
    setCard(null)
    const [a, b] = e.hours
    if (a <= b ? world.hour < a || world.hour > b : world.hour < a && world.hour > b) {
      world.hour = e.at
      setHour(e.at)
    }
    world.shows.onReady = (_, q) => {
      if (!q) {
        return
      }
      setFollowing(null)
      setPlace(null)
      away.current = true
      director.attend(q)
      if (q.along) {
        setFollowing({ kind: 'other', name: `the ${e.label.toLowerCase()}` })
      }
    }
    world.shows.ask(id)
  }
  // oxlint-disable-next-line react/refs -- set while drawing, as everything below uses it: the early return above rules out a hook here
  showRef.current = show
  const tell = (what: string) => world.react(what)
  /** From beside the part, across it and up into the sky. */
  const across = (off: number, up: number) => {
    const { center, size } = world.part
    const [far, top] = [size.length() * off, center.z + size.z / 2]
    const from = director.eye.clone().sub(center).setZ(0).normalize().multiplyScalar(far)
    away.current = true
    setPlace(null)
    director.goto(from.add(center).setZ(top + far * 0.1), center.clone().setZ(top + far * up), 1.8)
  }
  /** Some weather is only there to be seen by day or by night: then the clock goes there too. */
  const sky = (k: Sort | null) => {
    const h = world.pickWeather(k)
    if (h !== null) {
      setHour(h)
    }
    setWeather({ now: world.air.now, picked: k })
    // Some of it is up in the sky, and from above one looks right past that: down to the edge of the part then, and across it.
    if (!k || !['rainbow', 'aurora', 'meteors'].includes(k) || director.follow) {
      return
    }
    // It is there to be seen, not behind a panel.
    setMenu(null)
    const { center, size } = world.part
    const top = center.z + size.z / 2
    const from = new Vector3()
    if (k === 'rainbow') {
      // All of it, over the whole city: from the side of the sun, far enough off for both its legs. See Volume.arch.
      const wide = Math.hypot(size.x, size.y)
      from
        .set(...sunSide(world.hour), 0)
        .normalize()
        .applyAxisAngle(new Vector3(0, 0, 1), 0.12)
        .multiplyScalar(wide * 1.45)
      away.current = true
      setPlace(null)
      director.goto(from.add(center).setZ(top + wide * 0.3), center.clone().setZ(top + wide * 0.26), 2.4)
      return
    }
    across(0.8, 0.15)
  }
  const drive = (w?: Wheel | null) => {
    world.wheel = w ?? null
    setMenu(null)
    setCard(null)
    setFollowing(null)
    setPlay('drive')
  }
  const wheel = following && director.follow?.wheel
  return (
    <div className="city">
      {loading}
      {view(
        <>
          {!FX('pin') && ready && <Steady game="city" most={1.25} dial={DIAL} />}
          <Scene
            world={world}
            look={lens.look}
            director={director}
            focus={focus}
            onReady={() => setReady(true)}
            onPick={pick}
            play={play}
            paused={paused}
            onGame={setGame}
            leave={() => setPlay(null)}
            onDrag={() => {
              setPlace(null)
              setMenu((m) => (m === 'time' || m === 'sky' ? m : null))
              if (!following) {
                director.before = null
              }
            }}
          />
        </>,
      )}
      {told && <p className="bare-says">{TOUCH ? 'Tap brings it back' : 'U brings it back'}</p>}
      {ready && (
        <Modes
          now={play}
          paused={paused}
          pick={(id) => {
            setPaused(false)
            setMenu(null)
            setCard(null)
            setFollowing(null)
            setPlay(id)
          }}
        />
      )}
      {game && <game.Hud />}
      <PauseButton on={!!game} paused={paused} toggle={() => setPaused(!paused)} />
      {game && paused && (
        <Pause
          game={game}
          resume={() => setPaused(false)}
          leave={() => {
            setPaused(false)
            setPlay(null)
          }}
        />
      )}
      {!play && ready && (
        <>
          <LookHud
            world={world}
            views={views}
            place={place}
            menu={menu}
            toggle={toggle}
            go={fly}
            following={following}
            follow={follow}
            letGo={() => {
              setMenu(null)
              director.back()
              setFollowing(null)
              setCard(null)
            }}
            drive={wheel ? () => drive(wheel()) : undefined}
            cause={cause}
            show={show}
            found={found}
            talk={talk}
            card={!!card}
            hour={hour}
            setHour={(h) => {
              if (Math.abs(world.hour - h) > 4) {
                tell('time')
              }
              world.hour = h
              setHour(h)
            }}
            hide={() => hideAll.current()}
            playing={playing}
            setPlaying={setPlaying}
            speed={speed}
            setSpeed={setSpeed}
            weather={weather}
            sky={sky}
            focus={focus}
            setFocus={setFocus}
          />
          {card && (
            <Card
              card={card}
              now={world.sim.now}
              close={() => setCard(null)}
              follow={card.follow && !following ? () => pending.current && join(pending.current) : undefined}
              drive={
                // oxlint-disable-next-line react/refs -- the pick is only set by a click, which also sets the card
                pending.current?.wheel && pending.current.card === card && !following
                  ? () => drive(pending.current?.wheel)
                  : undefined
              }
            />
          )}
        </>
      )}
    </div>
  )
}
