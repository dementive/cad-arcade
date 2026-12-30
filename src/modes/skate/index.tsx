// The Skate mode: loads the park, runs the game loop, and ties the sim, camera, scene and screens together.

import { must, or } from '../../core/must'
import { Canvas, type RootState, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, HueSaturation, ToneMapping, Vignette } from '@react-three/postprocessing'
import { type ComponentRef, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { MathUtils, type Mesh, RGBFormat, UnsignedInt101111Type, Vector3, PerspectiveCamera } from 'three'
import type { ModeProps } from '..'
import { Loading } from '../../core/Loading'
import { Particles, useParticles } from '../../core/Particles'
import { factsOf } from '../../core/shoptalk'
import { sharpness, Soft, Steady } from '../../core/Steady'
import { SkateAudio } from './audio'
import { Bot } from './bot'
import { flyover, Rig } from './camera'
import { Clock, STEP, Tape } from './clock'
import { Controls, steerMenu } from './controls'
import { Sideways, Thumbs } from '../../core/Touch'
import { Curtain } from './Curtain'
import { Marks, Trail } from './fx'
import { openTier } from './goals'
import { Hud, type HudHandle, type Options, type Tab } from './Hud'
import { labPart } from './lab'
import { bench, labKeys, LabPanel, LabWorld } from './LabView'
import { Spots } from './orders'
import { WORD } from './landmarks'
import { PHOTO, photographer } from './photo'
import { parkOf } from './pour'
import { Toys as ToysView } from './props'
import { Director, Ghost, Recorder } from './replay'
import { kit as savedKit, loadGhost, putGhost, putKit, putRecord, recordOf, stars as countStars } from './save'
import { Scrap } from './scrap'
import { type Event, type Input, Sim } from './sim'
import { Shop } from './shop'
import { clearSite, makeSite, type Site } from './site'
import { Skater } from './skater'
import { Toys } from './toys'
import { Tuner } from './Tuner'
import { feel, tuning } from './tuning'
import { View } from './view'
import { DECKS, type Kit, OUTFITS, WHEELS, WHO } from './wardrobe'
import { caption as say, FAILED, ORDER_NOTES, spotted, stage, stamped, traveler, type Traveler } from './words'
import { Beacon, Crowd, ParkMesh, Pickups, Sun } from './world'

const params = () => new URLSearchParams(location.search)
const RUN = 120
const FLY = 3.4
/** How long the work order list stays up at the start of a run. */
const CARD = 5
export type Phase = 'title' | 'run' | 'free' | 'scrap' | 'over'
interface Photo {
  url: string
  caption: string
}
export interface Result {
  score: number
  best: number
  record: boolean
  combo: number
  text: string
  photos: Array<Photo>
  traveler: Traveler
  replay: boolean
  /** Calls passed, in S-C-R-A-P. */
  passed: number | null
}

/** For trying things from outside: `__skate.script.play = (sim) => input`, with `bench.held` and `bench.steps`. */
const script: { play: ((sim: Sim) => Input) | null } = { play: null }

const rnd = (r: number) => (Math.random() - 0.5) * 2 * r
const a = new Vector3()
const b = new Vector3()
const Z = new Vector3(0, 0, 1)
const FLOAT = new Vector3()
const RISE = new Vector3(0, 0, 14)
const DUST = new Vector3(0, 0, -10)
const COOLANT = ['#e9fffa', '#bff6ee', '#8fe6da']
const SPARKS = ['#fff3b0', '#ffb703', '#ff7b00', '#ff4d00']
const SWARF = ['#c9d2dd', '#8fb0ff', '#d8a64a', '#f4f7fb']

interface GameProps {
  site: Site
  /** The curtain is up: before that, nothing moves. */
  open: boolean
  onProgress: (t: number) => void
  onOpen: () => void
  phase: Phase
  setPhase: (p: Phase) => void
  controls: Controls
  paused: boolean
  setPaused: (on: boolean) => void
  /** Something the page draws outside the game has changed. */
  redraw: () => void
  hud: { current: HudHandle | null }
  finish: (id: string) => void
  done: Set<string>
  kit: Kit
  /** Dressing up: stand still and be looked at. */
  posing: boolean
  setResult: (r: Result) => void
}

const Game = ({
  site,
  open,
  onProgress,
  onOpen,
  phase,
  setPhase,
  controls: keys,
  paused,
  setPaused,
  redraw,
  hud,
  finish,
  done,
  kit,
  posing,
  setResult,
}: GameProps) => {
  'use no memo' // changes three.js objects and the live game in frames
  const pool = useParticles(1400)
  const { gl, scene, camera: eyes, advance, setDpr } = useThree()
  const { park, uniforms, goals, orders } = site
  const world = useMemo(() => {
    const lab = !!park.stations
    // Nothing moves in the lab but you.
    const toys = lab ? undefined : new Toys(park)
    const real = new Sim(park, toys, feel)
    const view = new View(real)
    const auto = params().get('auto')
    const film = new Recorder()
    return {
      real,
      view,
      sim: view.sim,
      lab,
      toys,
      clock: new Clock(),
      skater: new Skater(savedKit()),
      shade: new Skater(undefined, true),
      rig: new Rig(),
      bot: new Bot(real, auto === 'mash'),
      auto: auto !== null,
      film,
      director: new Director(park, film),
      marks: new Marks(),
      trail: new Trail(),
      spots: new Spots(park),
    }
  }, [park])
  /** `real` decides, `sim` is how it looks right now: steer the first, draw the second. */
  const { real, view, sim, lab, clock, toys, skater, shade, rig, bot, auto, film, director, marks, trail, spots } =
    world
  const sound = useRef<SkateAudio | null>(null)
  const hype = useRef(0)
  const blob = useRef<Mesh>(null)
  const composer = useRef<ComponentRef<typeof EffectComposer>>(null)
  const cpu = useRef(0)
  const [retro, setRetro] = useState(false)
  const was = useRef<Phase>('title')
  const wasPosing = useRef(false)
  /** Everything about this run that is not physics. */
  const show = useRef({
    ended: false,
    intro: 0,
    card: 0,
    slow: 1,
    slowFor: 0,
    slowWait: 0,
    snap: false,
    snapWait: 0,
    photos: new Array<Photo>(),
    scrap: null as Scrap | null,
    ghost: null as Ghost | null,
    haunt: true,
    check: 0,
    scenic: 0,
    last: 0,
    again: false,
    tape: new Tape(),
  })

  useEffect(() => {
    const s = new SkateAudio()
    sound.current = s
    Object.assign(window, {
      __skate: {
        script,
        sim: real,
        view,
        feel,
        tuning,
        bench,
        rig,
        skater,
        shade,
        park,
        Sim,
        Bot,
        Toys,
        gl,
        scene,
        camera: eyes,
        advance,
        setDpr,
        film,
        director,
        orders,
        goals,
        composer,
        show: show.current,
      },
    })
    return () => {
      s.dispose()
      sound.current = null
      delete window.__skate
      delete window.__arcade
    }
  }, [sim, real, view, rig, skater, shade, park, gl, scene, eyes, advance, setDpr, film, director, orders, goals])
  useEffect(() => skater.dress(kit), [skater, kit])
  useEffect(
    () => () => {
      skater.dispose()
      shade.dispose()
      marks.dispose()
      trail.dispose()
    },
    [skater, shade, marks, trail],
  )
  const photos = useMemo(() => photographer(gl), [gl])
  useEffect(() => photos.dispose, [photos])
  /** A slow flight round the whole part. */
  const scenic = (camera: PerspectiveCamera, past: number) => {
    const { min, max } = park.bounds
    const size = Math.hypot(max.x - min.x, max.y - min.y)
    const t = (show.current.scenic += past) * 0.1 - 1
    camera.position.set(
      (min.x + max.x) / 2 + Math.cos(t) * size * 0.6,
      (min.y + max.y) / 2 + Math.sin(t) * size * 0.6,
      max.z + size * 0.27,
    )
    camera.up.set(0, 0, 1)
    camera.lookAt(b.set((min.x + max.x) / 2, (min.y + max.y) / 2, park.floorZ))
    camera.fov = 48
    camera.near = 0.3
    camera.far = 1500
    camera.updateProjectionMatrix()
  }

  useFrame(({ camera }, delta) => {
    if (!(camera instanceof PerspectiveCamera)) {
      return
    }
    const start = performance.now()
    const s = show.current
    // The time this frame is for, not the time we got round to it: steadier.
    const frame = or(Number(document.timeline.currentTime), start) / 1000
    const past = Math.min(Math.max(0, s.last !== 0 ? frame - s.last : delta), 0.05)
    s.last = frame
    if (!open) {
      keys.clear()
      view.blend(1)
      skater.update(sim, sim.input, past)
      if (composer.current) {
        slim(composer.current)
      }
      scenic(camera, 0)
      return
    }
    const dt = real.frozen ? 0 : past
    keys.poll()
    const playing = phase === 'run' || phase === 'free' || phase === 'scrap'
    const begin = (fly: boolean) => {
      s.tape = new Tape((Math.random() * 2 ** 31) | 0)
      real.reset(s.tape.seed)
      if (lab) {
        const at = must(park.stations, 'stations')[bench.station]!
        real.place(at.p, at.direction)
      }
      view.keep()
      view.blend(1)
      film.reset()
      orders?.reset()
      spots.reset()
      trail.clear()
      rig.started = false
      for (const p of s.photos) {
        URL.revokeObjectURL(p.url)
      }
      Object.assign(s, {
        ended: false,
        intro: fly ? FLY : 0,
        slow: 1,
        slowFor: 0,
        slowWait: 3,
        snap: false,
        snapWait: 4,
        photos: [],
        scrap: phase === 'scrap' ? new Scrap(park) : null,
      })
      const kept = phase === 'run' ? loadGhost(park.part.id) : null
      s.ghost = kept ? new Ghost(kept) : null
      hud.current?.begin()
      if (!fly && !lab && phase !== 'scrap') {
        s.card = CARD
        hud.current?.toggleGoals(true)
      }
    }
    const options = (changed: Partial<Options>) =>
      hud.current?.options({ band: !!sound.current?.playing, ghost: s.haunt, retro, ...changed })
    if (was.current !== phase) {
      options({})
      if (playing) {
        begin(!lab && (!auto || params().has('fly')))
      }
      if (phase === 'over') {
        director.restart()
      }
      was.current = phase
      keys.clear()
    }
    shade.group.visible = false
    if (posing && !wasPosing.current) {
      // Somewhere with room for a mirror, off the cutter's route.
      const { mill, chips } = park.spots
      const room = (p: Vector3) =>
        Math.min(12, park.field.xyz(p.x, p.y, p.z + 10)) +
        (mill
          ? Math.min(
              20,
              p.distanceTo(mill.a),
              p.distanceTo(mill.b),
              p.distanceTo(b.addVectors(mill.a, mill.b).multiplyScalar(0.5)),
            ) * 0.5
          : 0) +
        Math.min(9, ...chips.map((c) => c.distanceTo(p)))
      real.place(
        park.floor.reduce((x, y) => (room(y) > room(x) ? y : x)),
        park.spawnDirection,
      )
    }
    wasPosing.current = posing

    // ---- Keys that are not skating
    if (keys.hit('KeyN')) {
      const band = !!sound.current?.toggleMusic()
      options({ band })
      hud.current?.say(band ? 'Band: on' : 'Band: off')
    }
    if (keys.hit('KeyP')) {
      // `Steady` puts the sharpness back when it returns.
      if (!retro) {
        setDpr(0.3)
      }
      setRetro(!retro)
      gl.domElement.style.imageRendering = retro ? '' : 'pixelated'
      options({ retro: !retro })
      hud.current?.say(retro ? 'Back to now' : '1999 look')
    }
    if (keys.hit('Tab') || keys.hit('KeyG') || keys.hit('pad:select')) {
      // The list stays for as long as the card lasts, or until asked to go.
      s.card = s.card > 0 ? 0 : CARD
      hud.current?.toggleGoals(s.card > 0)
    }
    if (keys.hit('KeyH')) {
      s.haunt = !s.haunt
      options({ ghost: s.haunt })
      hud.current?.say(s.haunt ? 'Ghost: on' : 'Ghost: off')
    }
    keys.catchEscape = playing || phase === 'over'
    const padStart = keys.hit('pad:start')
    if (keys.hit('Escape') || padStart) {
      if (playing) {
        setPaused(!paused)
      } else if (phase === 'over') {
        setPhase('title')
      } else if (padStart) {
        setPhase('run')
      }
    } else if (keys.hit('pad:back')) {
      if (paused) {
        setPaused(false)
      } else if (phase === 'over') {
        setPhase('title')
      }
    }
    if (!playing && (keys.hit('Enter') || (phase === 'over' && keys.hit('KeyR')))) {
      setPhase(phase === 'over' && s.scrap ? 'scrap' : 'run')
    } else if (playing && (keys.hit('KeyR') || s.again)) {
      s.again = false
      if (paused) {
        setPaused(false)
      }
      if (phase === 'free') {
        const at = park.stations?.[bench.station]
        real.place(at?.p ?? park.spawn, at?.direction ?? park.spawnDirection)
        rig.started = false
      } else {
        begin(false)
      }
    }
    if (lab && playing && labKeys(real, keys, redraw)) {
      rig.started = false
    }
    const menus = !playing || paused
    if (menus) {
      steerMenu(must(gl.domElement.closest('.sk')), keys)
    }

    // ---- The opening shot
    const flying = playing && s.intro > 0
    if (flying) {
      if (!paused) {
        s.intro -= past
      }
      if (keys.busy && !paused) {
        s.intro = Math.min(s.intro, 0)
      }
      skater.update(sim, sim.input, past)
      flyover(sim, rig, camera, MathUtils.clamp(1 - s.intro / FLY, 0, 1))
      hud.current?.frame(sim, phase === 'run' ? RUN : null, s.scrap, s.intro > 0)
      if (s.intro <= 0) {
        keys.clear()
        if (phase !== 'scrap') {
          s.card = CARD
          hud.current?.toggleGoals(true)
        }
      }
    }
    if (playing && s.card > 0 && (s.card -= past) <= 0) {
      hud.current?.toggleGoals(false)
    }

    // ---- Time. Falls, the top of a really big one, and landings nobody expected run slow for a beat.
    s.slowFor = Math.max(0, s.slowFor - past)
    s.slowWait = Math.max(0, s.slowWait - past)
    s.snapWait = Math.max(0, s.snapWait - past)
    const height = sim.airTop - sim.airFrom
    const styling = sim.grab !== null || sim.flip !== null || sim.body !== null || sim.act !== null
    if (
      playing &&
      sim.mode === 'air' &&
      styling &&
      height > feel.slowTopFrom &&
      Math.abs(sim.v.z) < 14 &&
      sim.toLand > 0.35 &&
      s.slowWait === 0
    ) {
      s.slowFor = 0.55
      s.slowWait = 9
      rig.punch = 1
      if (s.snapWait === 0) {
        s.snap = true
      }
    }
    const target = sim.mode === 'bail' && sim.bailTime < 0.7 ? feel.slowBail : s.slowFor > 0 ? feel.slowTop : 1
    s.slow = MathUtils.lerp(s.slow, target, 1 - Math.exp(-past * (target < s.slow ? 16 : 7)))
    const running = !real.frozen && !flying && phase !== 'over' && !posing && !paused
    const robot = auto || (phase === 'title' && !posing)
    const step = (at: number) => {
      const input = script.play ? script.play(real) : robot ? bot.input() : keys.line.read(at)
      if (playing) {
        s.tape.push(input)
      }
      view.keep()
      real.step(STEP, input)
    }
    // A press after the last whole step still counts for this frame, a few milliseconds early rather than a frame late.
    const steps = (n: number, first: (i: number) => number) => {
      for (let i = 1; i <= n; i++) {
        step(i === n ? Infinity : first(i))
      }
    }
    const pace = lab ? bench.slow : s.slow
    let h = 0
    if (running && !bench.held) {
      h = dt * pace
      const times: Array<number> = []
      clock.advance(frame, dt, pace, (at) => times.push(at))
      steps(times.length, (i) => times[i - 1]!)
      view.blend(clock.alpha)
    } else {
      if (running && bench.steps !== 0) {
        steps(bench.steps, () => frame)
        h = bench.steps * STEP
        bench.steps = 0
      }
      view.blend(bench.held ? 1 : clock.alpha)
      // Nothing done in a menu is a trick.
      if (!running) {
        keys.line.clear(keys.state())
      }
    }
    if (phase === 'over') {
      director.update(skater, camera, past)
    } else if (!flying) {
      skater.update(sim, sim.input, posing ? past : h)
    }
    const film1 = phase === 'over' ? past * director.slow : h
    uniforms.uTime.value += film1
    // Where the contact shadow goes.
    if (phase === 'over') {
      const { foL, foR } = skater.world
      uniforms.uFeet.value.addVectors(foL, foR).multiplyScalar(0.5)
    } else {
      uniforms.uFeet.value.copy(sim.p).addScaledVector(sim.up, 0.2)
    }

    // ---- Sparks, dust, chips and coolant
    const speed = sim.v.length()
    const { act } = sim
    if (running) {
      marks.update(sim)
      trail.update(sim, skater.board.position)
      if (sim.mode === 'grind' && !sim.lip && sim.modeTime > 0.07) {
        for (let i = 0; i < 8; i++) {
          a.copy(sim.p).addScaledVector(sim.nose, rnd(1.6))
          b.copy(sim.v).multiplyScalar(-0.25 - Math.random() * 0.5)
          b.x += rnd(16)
          b.y += rnd(16)
          b.z += 10 + Math.random() * 26
          pool.emit(a, b, SPARKS[(Math.random() * 4) | 0]!, {
            life: 0.25 + Math.random() * 0.45,
            size: 0.05 + Math.random() * 0.07,
          })
        }
      }
      if (act?.id === 'rpm' || act?.id === 'facemill' || act?.id === 'tooling') {
        // Cutting air, and everything near it.
        for (let i = 0; i < 9; i++) {
          const t = Math.random() * 6.3
          a.copy(sim.p).addScaledVector(sim.up, 0.5 + Math.random() * 4)
          pool.emit(a, b.set(Math.cos(t) * 34, Math.sin(t) * 34, 6 + rnd(12)), SWARF[i % 4]!, { life: 0.7, size: 0.2 })
        }
      } else if (act?.id === 'rocket' && act.t < 0.7) {
        for (let i = 0; i < 12; i++) {
          pool.emit(
            a.copy(skater.board.position).add(b.set(rnd(0.7), rnd(0.7), -0.4)),
            b.set(rnd(9), rnd(9), -34 - Math.random() * 20),
            COOLANT[i % 3]!,
            { life: 0.55, size: 0.3 },
          )
        }
      } else if (sim.hot > 0 && Math.random() < 0.5) {
        pool.emit(
          a.copy(skater.world.head).add(b.set(rnd(0.8), rnd(0.8), rnd(0.8))),
          b.copy(sim.v).multiplyScalar(0.4),
          '#a3ff12',
          { life: 0.5, size: 0.14, gravity: RISE },
        )
      }
      if (sim.mode === 'ride' && speed > 32 && Math.random() < 0.5) {
        pool.emit(a.copy(sim.p).addScaledVector(sim.nose, -2), b.set(rnd(6), rnd(6), 4), '#e8dccb', {
          life: 0.35,
          size: 0.1,
          gravity: FLOAT,
        })
      }
      if (sim.wallriding && speed > 8) {
        // Wheels on the wall: sparks and a little dust off it.
        for (let i = 0; i < 4; i++) {
          a.copy(sim.p).addScaledVector(sim.up, 0.15).addScaledVector(sim.nose, rnd(1.4))
          b.copy(sim.v)
            .multiplyScalar(-0.2 - Math.random() * 0.3)
            .addScaledVector(sim.up, 5 + Math.random() * 12)
          b.x += rnd(8)
          b.y += rnd(8)
          b.z += 4 + Math.random() * 10
          pool.emit(a, b, i < 2 ? SPARKS[(Math.random() * 4) | 0]! : '#d9cbb8', {
            life: 0.25 + Math.random() * 0.35,
            size: i < 2 ? 0.06 : 0.12,
            ...(i < 2 ? {} : { gravity: DUST }),
          })
        }
      }
      if (sim.revert > 0) {
        for (let i = 0; i < 3; i++) {
          pool.emit(a.copy(sim.p).addScaledVector(sim.up, 0.2), b.set(rnd(14), rnd(14), 5), '#e8dccb', {
            life: 0.4,
            size: 0.12,
            gravity: DUST,
          })
        }
      }
      for (const j of toys?.jets ?? []) {
        if (j.power > 0.2) {
          for (let i = 0; i < 3; i++) {
            pool.emit(
              a.copy(j.p).setZ(j.p.z + 0.5 + j.power * 9 * Math.random()),
              b.set(rnd(9), rnd(9), 26 + Math.random() * 20),
              COOLANT[i]!,
              { life: 0.7, size: 0.2 },
            )
          }
        } else if (Math.random() < 0.06) {
          pool.emit(a.copy(j.p).setZ(j.p.z + 0.4), b.set(rnd(3), rnd(3), 9), COOLANT[1]!, { life: 0.4, size: 0.16 })
        }
      }
    }
    for (const e of real.events) {
      if (playing) {
        if (!auto) {
          rumble(keys, e)
        }
        sound.current?.event(e)
        hud.current?.event(e, sim)
        film.event(e)
        const call = s.scrap?.event(e)
        if (call) {
          sound.current?.jingle(true)
        }
      }
      if (e.type === 'land') {
        rig.shake = Math.max(rig.shake, e.impact ** 2 * 1.6)
        for (let i = 0; i < 10 + e.impact * 24; i++) {
          a.copy(sim.p).addScaledVector(sim.up, 0.2)
          b.set(rnd(17), rnd(17), rnd(17)).addScaledVector(sim.up, 7).addScaledVector(sim.v, 0.25)
          pool.emit(a, b, '#d9cbb8', { life: 0.3 + Math.random() * 0.3, size: 0.13, gravity: DUST })
        }
      } else if (e.type === 'plant') {
        rig.punch = Math.max(rig.punch, e.perfect ? 0.8 : 0.4)
        for (let i = 0; i < (e.perfect ? 26 : 14); i++) {
          a.copy(sim.p)
            .addScaledVector(sim.up, 0.3)
            .add(b.set(rnd(1), rnd(1), rnd(1)))
          b.set(rnd(16), rnd(16), 3 + Math.random() * 12).addScaledVector(sim.v, 0.15)
          pool.emit(a, b, e.perfect && i % 2 !== 0 ? SPARKS[(Math.random() * 4) | 0]! : '#d9cbb8', {
            life: 0.3 + Math.random() * 0.3,
            size: e.perfect && i % 2 !== 0 ? 0.07 : 0.13,
            gravity: DUST,
          })
        }
      } else if (e.type === 'bail') {
        rig.shake = 1.5
        for (let i = 0; i < 26; i++) {
          pool.emit(skater.world.head, b.set(rnd(34), rnd(34), 12 + Math.random() * 34), SWARF[i % 4]!, {
            life: 0.9,
            size: 0.2,
          })
        }
      } else if (e.type === 'letter' || e.type === 'secret') {
        hype.current = 1
        for (let i = 0; i < 30; i++) {
          pool.emit(a.copy(sim.p).addScaledVector(sim.up, 2.5), b.set(rnd(30), rnd(30), rnd(30)), '#ffc531', {
            life: 0.7,
            size: 0.22,
            gravity: FLOAT,
          })
        }
      } else if (e.type === 'chips') {
        for (let i = 0; i < 60; i++) {
          pool.emit(
            a.copy(e.at).add(b.set(rnd(1.6), rnd(1.6), Math.random() * 1.5)),
            b.set(rnd(22), rnd(22), 14 + Math.random() * 30).addScaledVector(sim.v, 0.5),
            SWARF[i % 4]!,
            { life: 1.1, size: 0.17 },
          )
        }
      } else if (e.type === 'blast') {
        rig.shake = 0.7
      } else if (e.type === 'act') {
        rig.punch = 1
        s.slowFor = Math.max(s.slowFor, 0.25)
        s.snap = true
      } else if (e.type === 'gap') {
        rig.punch = Math.max(rig.punch, 0.7)
        hype.current = 1
      } else if (e.type === 'quality' && !e.good && playing) {
        // That was close. Time keeps its pace, though: the next trick is already on its way.

        rig.punch = Math.max(rig.punch, 0.6)
      } else if (e.type === 'bank') {
        hype.current = Math.max(hype.current, Math.min(1.3, e.points / 9000))
      } else if (e.type === 'out') {
        rig.started = false
      } else if (e.type === 'getup') {
        rig.shake = 0
      }
    }
    real.events.length = 0
    if (playing && running && !auto && sim.mode === 'grind') {
      keys.buzz(0.1, 0.35, 90)
    }
    if (playing && running) {
      film.push(sim, skater, h)
    }
    if (s.ghost && s.haunt && phase === 'run' && !flying) {
      s.ghost.show(shade, sim.time, h)
    }
    if (s.scrap && running && s.scrap.step(h, sim.tricks.length > 0 || sim.mode === 'air') === 'fail') {
      sound.current?.jingle(false)
    }

    // ---- The traveler: the plan's operations, one after the other
    if (playing && running && !s.scrap && orders) {
      const stop = orders.step(real, h)
      if (stop) {
        sound.current?.jingle(true)
        hud.current?.say(orders.stop ? `${stop.name} done` : 'Last op done', { rank: 3 })
        hud.current?.joke(stamped(stop, orders))
      } else {
        const spot = spots.step(real, h)
        if (spot) {
          hud.current?.joke(spotted(spot, park.part))
        }
      }
    }

    // ---- Work orders
    s.check -= past
    if (playing && s.check < 0) {
      s.check = 0.2
      const tier = openTier(goals, done)
      for (const g of goals) {
        if (
          g.tier > tier ||
          done.has(g.id) ||
          (/^s\d/.test(g.id) && phase !== 'run') ||
          !g.done(sim, orders ?? undefined)
        ) {
          continue
        }
        finish(g.id)
        sound.current?.jingle(true)
        hud.current?.say(`Signed off: ${g.text}`, { rank: 5, tone: 'good', life: 3000 })
        if (ORDER_NOTES[g.id]) {
          hud.current?.joke(ORDER_NOTES[g.id]!)
        }
        const n = countStars()
        const kinds = { character: WHO, outfit: OUTFITS, deck: DECKS, wheels: WHEELS }
        for (const [kind, list] of Object.entries(kinds)) {
          for (const thing of list) {
            if (thing.at === n) {
              hud.current?.unlocked(`${kind} ${thing.name}`)
            }
          }
        }
      }
    }

    // The dark spot under the board, so landings can be read.
    const f = park.field
    const spot = must(blob.current, 'current')
    spot.visible = sim.mode === 'air' && phase !== 'over'
    if (spot.visible) {
      a.copy(sim.p).addScaledVector(sim.up, 0.3)
      const down = sim.vert ? b.copy(sim.wall).negate() : b.set(0, 0, -1)
      let drop = 0
      while (drop < 60) {
        const d = f.at(a)
        if (d < 0.05) {
          break
        }
        const move = Math.max(0.08, d)
        a.addScaledVector(down, move)
        drop += move
      }
      spot.visible = drop < 60
      f.normal(a, b)
      spot.position.copy(a).addScaledVector(b, 0.12)
      spot.quaternion.setFromUnitVectors(Z, b)
      spot.scale.setScalar(MathUtils.clamp(1.4 - drop * 0.02, 0.6, 1.4))
    }

    // ---- Camera
    if (playing) {
      if (!flying && !paused) {
        rig.update(sim, camera, bench.held ? h : dt, h)
      }
    } else if (posing) {
      // Round the mirror.
      const t = performance.now() / 1000
      const turn = Math.atan2(-sim.nose.x, sim.nose.y) + Math.sin(t * 0.5) * 0.7
      a.copy(sim.p).addScaledVector(sim.up, 2.7)
      camera.position.set(a.x + Math.cos(turn) * 8.4, a.y + Math.sin(turn) * 8.4, a.z + 1.4)
      if (f.at(camera.position) < 0.5) {
        camera.position.addScaledVector(f.normal(camera.position, b), 0.6 - f.at(camera.position))
      }
      camera.up.set(0, 0, 1)
      // Leave room for the panel.
      camera.lookAt(a)
      camera.fov = 44
      camera.updateProjectionMatrix()
    } else if (phase === 'title') {
      scenic(camera, past)
    }
    // For looking at things: `__skate.cam = { eye, at, fov }`.
    const still = window.__skate?.cam
    if (still) {
      camera.position.set(...still.eye)
      camera.up.set(0, 0, 1)
      camera.lookAt(...still.at)
      camera.fov = still.fov
      camera.updateProjectionMatrix()
    }
    sound.current?.update(sim, !playing || flying || paused)
    keys.sweep()

    // ---- The end
    const over = (passed: number | null) => {
      if (s.ended) {
        return
      }
      s.ended = true
      const id = park.part.id
      const before = recordOf(id)
      const record = passed === null ? sim.score > before.score : passed > before.scrap
      if (passed === null && record) {
        putGhost(id, film.pack())
      }
      putRecord(id, {
        score: passed === null ? Math.max(before.score, sim.score) : before.score,
        scrap: Math.max(before.scrap, passed ?? 0),
        ...(sim.best > before.combo ? { combo: sim.best, text: sim.bestText } : {}),
      })
      setResult({
        score: sim.score,
        best: Math.max(before.score, sim.score),
        record: record && (passed ?? sim.score) > 0,
        combo: sim.best,
        text: sim.bestText,
        photos: s.photos.slice(-3),
        traveler: traveler(sim.tally, sim.tally.perfects, factsOf(park.part), park.mm, orders ?? undefined),
        replay: !!film.best,
        passed,
      })
      setPhase('over')
    }
    // The last combo may finish, within reason.
    if (
      phase === 'run' &&
      sim.time >= RUN &&
      ((sim.mode === 'ride' && sim.tricks.length === 0) || sim.time > RUN + 15)
    ) {
      over(null)
    }
    if (s.scrap?.over) {
      over(s.scrap.passed)
    }
    if (playing && !flying) {
      hud.current?.frame(
        sim,
        phase === 'run' ? Math.max(0, RUN - sim.time) : null,
        s.scrap,
        false,
        s.scrap ? undefined : orders?.stop,
      )
    }
    cpu.current = MathUtils.lerp(cpu.current, performance.now() - start, 0.05)
    window.__arcade = {
      phase,
      mode: sim.mode,
      p: sim.p.toArray().map((x) => +x.toFixed(1)),
      speed: +speed.toFixed(1),
      paused,
      time: +sim.time.toFixed(1),
      score: sim.score,
      vert: sim.vert,
      combo: sim.tricks.map((t) => t.name).join(' + '),
      gap: +f.at(sim.p).toFixed(2),
      camGap: +rig.minGap.toFixed(2),
      cpuMs: +cpu.current.toFixed(2),
      calls: gl.info.render.calls,
      tris: gl.info.render.triangles,
      stats: sim.stats,
    }
  })

  // After the frame is drawn, while it is still in the buffer: say cheese.
  useFrame(() => {
    const s = show.current
    if (!s.snap || s.photos.length > 11) {
      return
    }
    s.snap = false
    s.snapWait = 14
    const { width: W, height: H } = gl.domElement
    // Crop to the skater.
    const w = MathUtils.clamp((H * 9) / skater.world.chest.distanceTo(eyes.position), H * 0.45, H * 0.95) * 1.2
    const h = (w * PHOTO.height) / PHOTO.width
    a.copy(skater.world.chest).project(eyes)
    const caption = say(
      named([sim.grab?.name, sim.flip?.name, sim.body?.name, sim.tricks[sim.tricks.length - 1]?.name]) ?? 'Air',
    )

    const { photos: list } = s
    void photos
      .shoot(
        MathUtils.clamp(((a.x + 1) / 2) * W - w / 2, 0, W - w),
        MathUtils.clamp(((a.y + 1) / 2) * H - h / 2, 0, H - h),
        w,
        h,
      )
      .then((url) => {
        if (!url) {
          return
        }
        list.push({ url, caption })
      })
  }, 2)

  return (
    <>
      {!retro && <Steady game="skate" />}
      {site.bench && <Shop bench={site.bench} />}
      {lab && <color attach="background" args={['#2a211d']} />}
      {lab && <LabWorld sim={sim} />}
      <Sun sim={sim} />
      <ParkMesh site={site} />
      {!lab && <Crowd sim={sim} hype={hype} />}
      <Pickups sim={sim} />
      {orders && orders.stops.length > 0 && (
        <Beacon sim={sim} orders={orders} on={phase === 'run' || phase === 'free'} />
      )}
      {toys && <ToysView toys={toys} sim={sim} />}
      <primitive object={skater.group} />
      <primitive object={shade.group} visible={false} />
      {marks.meshes.map((m) => (
        <primitive key={m.uuid} object={m} renderOrder={2} />
      ))}
      <primitive object={trail.mesh} renderOrder={4} />
      <Particles pool={pool} />
      <EffectComposer ref={composer} multisampling={devicePixelRatio > 1.5 ? 0 : 2} stencilBuffer={false}>
        <Bloom
          ref={atHalf}
          mipmapBlur
          levels={7}
          intensity={0.5}
          luminanceThreshold={1.25}
          luminanceSmoothing={0.25}
          radius={0.7}
        />
        <ToneMapping mode={8 /* Khronos neutral */} />
        <HueSaturation saturation={-0.06} />
        <Vignette offset={0.28} darkness={0.5} />
      </EffectComposer>
      <mesh ref={blob} renderOrder={3}>
        <circleGeometry args={[1.2, 24]} />
        <meshBasicMaterial color="#12071a" transparent opacity={0.45} depthWrite={false} />
      </mesh>
      {open && <Soft scene={scene} />}
      {!open && <Curtain composer={composer} progress={onProgress} done={onOpen} />}
    </>
  )
}

/** Brighter than white in half the memory: nothing behind the picture shows through, so it needs no alpha. */
const slim = ({ inputBuffer, outputBuffer }: NonNullable<ComponentRef<typeof EffectComposer>>) => {
  for (const { texture } of [inputBuffer, outputBuffer]) {
    texture.format = RGBFormat
    texture.type = UnsignedInt101111Type
  }
}

/** The first name there is. */
const named = (names: Array<string | undefined>) => names.find((n) => n !== undefined && n !== '')

/** A glow is soft: working it out at half the sharpness looks the same and is a quarter of the work. */
const atHalf = (bloom: BloomEffect | null) => {
  if (!bloom || Object.hasOwn(bloom, 'setSize')) {
    return
  }
  const whole = bloom.setSize.bind(bloom)
  bloom.setSize = (w, h) => whole(w >> 1, h >> 1)
}
type BloomEffect = ComponentRef<typeof Bloom>

/** What the hands feel. */
const rumble = (keys: Controls, e: Event) => {
  if (e.type === 'pop') {
    keys.buzz(0.25, 0.5, 70)
  } else if (e.type === 'catch') {
    keys.buzz(0, 0.45, 35)
  } else if (e.type === 'push') {
    keys.buzz(0.08, 0.12, 40)
  } else if (e.type === 'bonk') {
    keys.buzz(0.2 + e.hard * 0.6, 0.4, 110)
  } else if (e.type === 'stumble' || e.type === 'revert') {
    keys.buzz(0.4, 0.5, 160)
  } else if (e.type === 'plant') {
    keys.buzz(0.5, 0.5, 130)
  } else if (e.type === 'land') {
    keys.buzz(0.3 + e.impact * 0.7, 0.3, 80 + e.impact * 130)
  } else if (e.type === 'grind' && e.on) {
    keys.buzz(0.5, 0.6, 90)
  } else if (e.type === 'bail') {
    keys.buzz(1, 1, 380)
  }
}

/** The game itself, put up in one go once everything for it is there. */
const Skate = ({
  site,
  onProgress,
  onOpen,
  open,
}: {
  site: Site
  onProgress: (t: number) => void
  onOpen: () => void
  open: boolean
}) => {
  'use no memo' // changes three.js objects and the live game in frames
  const { park, goals } = site
  const { part } = park
  const lab = !!park.stations
  const [phase, setPhase] = useState<Phase>(() =>
    lab ? 'free' : params().get('run') ? 'run' : params().has('auto') ? 'free' : 'title',
  )
  const [done, setDone] = useState(() => new Set(recordOf(part.id).goals))
  const [kit, setKit] = useState(savedKit)
  const [tab, setTab] = useState<Tab>('orders')
  const [result, setResult] = useState<Result | null>(null)
  const hud = useRef<HudHandle | null>(null)
  // Asked for its own sharpness again: any other would make a new set of pictures each time a button is pressed.
  const three = useRef<RootState>(null)
  const controls = useMemo(() => new Controls(feel), [])
  /** Paused in this phase: a new phase starts unpaused. */
  const [pausedIn, setPausedIn] = useState<Phase | null>(null)
  const paused = pausedIn === phase
  const setPaused = useCallback((on: boolean) => setPausedIn(on ? phase : null), [phase])
  const [tuner, setTuner] = useState(() => params().get('tune') === '1')
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  useEffect(() => controls.attach(), [controls])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) =>
      e.code === 'KeyT' && !e.repeat && !e.metaKey && !e.ctrlKey && setTuner((on) => !on)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const playing = phase === 'run' || phase === 'free' || phase === 'scrap'
  useEffect(() => {
    controls.onLost = () => playing && setPaused(true)
  }, [controls, playing, setPaused])
  const finish = useCallback(
    (id: string) => {
      const list = [...new Set([...recordOf(part.id).goals, id])]
      putRecord(part.id, { goals: list })
      setDone(new Set(list))
    },
    [part],
  )
  return (
    <>
      <Canvas
        onCreated={(state) => void (three.current = state)}
        shadows="percentage"
        // oxlint-disable-next-line react/refs -- keeps the sharpness the frame loop settled on
        dpr={three.current?.get().viewport.dpr ?? sharpness('skate')}
        camera={{ fov: 62, near: 0.15, far: 1500, up: [0, 0, 1] }}
        gl={{ alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' }}
      >
        <Game
          site={site}
          open={open}
          onProgress={onProgress}
          onOpen={onOpen}
          phase={phase}
          setPhase={setPhase}
          controls={controls}
          paused={paused && playing}
          setPaused={setPaused}
          redraw={redraw}
          hud={hud}
          finish={finish}
          done={done}
          kit={kit}
          posing={phase === 'title' && tab === 'locker'}
          setResult={setResult}
        />
      </Canvas>
      <Hud
        ref={hud}
        phase={phase}
        setPhase={setPhase}
        park={park}
        name={lab ? 'Feel lab' : part.name.replace(/\.[a-z0-9]{2,5}$/i, '').replaceAll('_', ' ')}
        talk={factsOf(part)}
        word={WORD}
        goals={goals}
        done={done}
        stars={countStars()}
        kit={kit}
        setKit={(k) => {
          putKit(k)
          setKit(k)
        }}
        tab={tab}
        setTab={setTab}
        result={result}
        best={recordOf(part.id).score}
        controls={controls}
        paused={paused && playing}
        pause={() => setPaused(true)}
        resume={() => setPaused(false)}
        again={() => {
          if (window.__skate) {
            window.__skate.show.again = true
          }
        }}
      />
      {playing && !paused && (
        <Thumbs
          way={{ left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' }}
          buttons={[
            { code: 'Space', icon: 'skateboard', label: 'Ollie', tone: 'gold', big: true },
            { code: 'KeyJ', icon: 'arrows-clockwise', label: 'Flip', tone: 'sky' },
            { code: 'KeyK', icon: 'hand', label: 'Grab', tone: 'rose' },
            { code: 'KeyL', icon: 'lightning', label: 'Grind', tone: '#b6ff2e' },
            { code: 'ShiftLeft', icon: 'path', label: 'Manual', tone: 'glass' },
          ]}
        />
      )}
      <Sideways />
      {tuner && <Tuner close={() => setTuner(false)} />}
      {park.stations && (
        <LabPanel stations={park.stations} sim={() => window.__skate?.sim} controls={controls} redraw={redraw} />
      )}
    </>
  )
}

/** Mounted afresh for every part. */
export default ({ part: given }: ModeProps) => {
  const [site, setSite] = useState<Site | null>(null)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState<[number, string]>(() => [0, stage('Warming up', factsOf(given))])
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    let made: Site | undefined
    const lab = params().has('lab')
    const part = lab ? labPart() : given
    let step = ''
    let said = ''
    const progress = (t: number, label: string) => {
      if (label !== step) {
        said = stage((step = label), factsOf(given))
      }
      if (live) {
        setLoading([t * 0.85, said])
      }
    }
    parkOf(part, lab, progress)
      .then((park) => makeSite(park))
      .then((ready) => {
        made = ready
        if (live) {
          setSite(ready)
        } else {
          clearSite(ready)
        }
      })
      .catch((e: unknown) => {
        console.error(e)
        if (live) {
          setFailed(true)
        }
      })
    return () => {
      live = false
      if (made) {
        clearSite(made)
      }
    }
  }, [given])
  return (
    <div className="sk">
      {site && (
        <Skate
          site={site}
          open={open}
          onProgress={(t) => setLoading(([, said]) => [0.88 + t * 0.12, said])}
          onOpen={() => setOpen(true)}
        />
      )}
      {!open &&
        (failed ? (
          <div className="sk-load">
            <p className="sk-plain">{FAILED}</p>
          </div>
        ) : (
          <Loading title="Skate the Part" icon="skateboard" color="#a3e635" line={loading[1]} done={loading[0]} />
        ))}
    </div>
  )
}
