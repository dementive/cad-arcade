import { reached } from '../../core/chip'
import { must, or } from '../../core/must'
import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react'
import { PerspectiveCamera, TOUCH as FINGERS } from 'three'
import type { Keys } from '../../core/input'
import type { WarAudio } from './audio'
import { breathe } from '../../core/Loading'
import { Lens } from './lens'
import type { Brain } from './rivals'
import { heading, PAD, place } from './route'
import { inPieces, type Ready, type Team, WarScene } from './scene'
import { type Event, type Sim, STEP, type Unit } from './sim'
import { V, clamp } from './maths'

/* The picture of a battle and the controls over it. It talks to the rest of the page through one Link. */

const url = new URLSearchParams(location.search)
const SPEED = or(Number(url.get('speed')), 1)

export interface Battle {
  sim: Sim
  teams: [Team, Team]
  brains: Array<Brain>
}

/** What the page and the picture tell each other. One object that never changes, so React has nothing to compare. */
export class Link {
  battle!: Battle
  ready!: Ready
  sound: WarAudio | null = null
  view: WarScene | null = null
  follow = true
  paused = false
  /** Battle seconds per real second, eased, for the big moments. */
  slow = 1
  slowFor = 0
  goto: number | null = null
  /** Seconds left of looking at something that matters more than the front. */
  visit = 0
  visitAt = 0
  onEvents: (events: Array<Event>) => void = () => {}
  /** Somebody clicked a slot on the shop itself. */
  onSlot: (slot: number) => void = () => {}
  /** How far the scene is, and when it can be seen. */
  onLoad: (done: number) => void = () => {}
  /** Little labels that hang over people. */
  bubbles: Array<{ u: Unit; el: HTMLElement | null }> = []
  /** The labels at the slots of our shop. */
  tags: Array<HTMLElement | null> = []
  frame = { calls: 0, triangles: 0, ms: 0 }
}

/** Where the fighting is: between the two front lines, or wherever ours have got to. */
export const frontOf = (sim: Sim) => {
  const { L } = sim.lane
  const [a, b] = [sim.front(0), sim.front(1)]
  if (a === 0 && b === 0) {
    return L * 0.3
  }
  if (b === 0) {
    return clamp(a + 8, 22, L - 14)
  }
  if (a === 0) {
    return clamp(L - b - 6, 14, L - 22)
  }
  const gap = L - b - a
  // Far apart: stay with your own, looking their way.
  return clamp(gap > 70 ? a + 30 : (a + L - b) / 2, 18, L - 18)
}

const p_ = V()

export const Stage = ({ link, keys, title, run }: { link: Link; keys: Keys; title: boolean; run: number }) => {
  'use no memo' // changes the three.js scene and the battle in effects and frames
  const { ready } = link
  const { camera: base, gl, scene: host } = useThree()
  const get = useThree((s) => s.get)
  const camera = must(base instanceof PerspectiveCamera ? base : null, 'perspective camera')
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const look = useMemo(() => new Lens(gl), [gl])
  useEffect(() => () => look.dispose(), [look])
  const drawn = useRef({ calls: 0, triangles: 0 })
  const cost = useRef(0)
  const clock = useRef(0)
  const [view, setView] = useState<WarScene | null>(null)
  const { arena, part } = ready

  /** Straight across from the camera side, turned a little with the road. */
  const rig = useMemo(() => {
    const chord = place(arena, arena.L, 0)
      .sub(place(arena, 0, 0))
      .setZ(0)
      .normalize()
    return (s: number, far: number, pitch: number, turn = 0) => {
      const h = heading(arena, s).turn
      const t = V(Math.cos(h), Math.sin(h)).lerp(chord, 0.5).normalize()
      const a = Math.atan2(t.y, t.x) - Math.PI / 2 + turn
      return V(Math.cos(a) * Math.cos(pitch), Math.sin(a) * Math.cos(pitch), Math.sin(pitch)).multiplyScalar(far)
    }
  }, [arena])

  // Built once, in small steps, behind the loading screen. Then everything is drawn once, a few things at a time, so
  // that nothing has to be got ready in the middle of a fight.
  useEffect(() => {
    host.visible = false
    const life = new AbortController()
    const gone = () => life.signal.aborted
    let mine: WarScene | null = null
    const work = async () => {
      mine = await WarScene.make(gl, ready, link.battle.teams, (done) => link.onLoad(done * 0.75), gone)
      if (!mine || gone()) {
        return
      }
      const eye = place(arena, arena.L / 2, 0)
      camera.position.copy(eye).add(rig(arena.L / 2, 150, 0.45))
      camera.lookAt(eye)
      camera.updateMatrixWorld()
      const { clientWidth: w, clientHeight: h } = gl.domElement
      const dpr = gl.getPixelRatio()
      look.size(w * dpr, h * dpr)
      const rest = await look.warm(mine.scene, camera, inPieces())
      if (gone()) {
        return
      }
      for await (const done of mine.warm(() => look.plain(must(mine, 'mine').scene, camera))) {
        if (gone()) {
          return
        }
        link.onLoad(0.75 + 0.25 * done)
      }
      rest()
      mine.begin(link.battle.sim, link.battle.teams)
      // Once with everything, and the lens.
      await breathe()
      look.render(mine.scene, camera, 0.016)
      await reached(gl)
      if (gone()) {
        return
      }
      link.view = mine
      setView(mine)
      link.onLoad(1)
    }
    void work()
    return () => {
      life.abort()
      link.view = null
      mine?.dispose()
    }
  }, [gl, ready, arena, camera, rig, look, link, host])
  const cam = useRef({ s: 40, t: 0, far: 122, fly: 0, ready: false, was: V() })
  useEffect(() => {
    const c = cam.current
    c.fly = title ? 0 : 1
    c.far = 122
    c.s = title ? arena.L / 2 : 30
    if (!c.ready) {
      look.shade = title ? 1 : 0
    }
    if (!c.ready || !title) {
      const from = place(arena, arena.L / 2, 0)
      camera.position.copy(from).add(rig(arena.L / 2, title ? 250 : 270, 0.62, 0.5))
      controls.current?.target.copy(from)
      c.ready = true
    }
    link.follow = true
    clock.current = 0
    // The scene stays; only the battle in it is another one.
    if (view && view.sim !== link.battle.sim) {
      view.begin(link.battle.sim, link.battle.teams)
    }
  }, [run, title, arena, camera, rig, link, look, view])

  useEffect(() => {
    // Moving the camera yourself takes it off the fight; the wheel only brings it nearer. A click that is not a drag may be on a slot.
    const el = gl.domElement
    let from: [number, number] | null = null
    let still = true
    const slotUnder = (e: PointerEvent) => {
      if (!view || title || link.paused || e.target !== el) {
        return -1
      }
      const { slots } = view.sim.sides[0]
      const box = el.getBoundingClientRect()
      const wide = clamp(4200 / camera.position.distanceTo(controls.current?.target ?? camera.position), 26, 70)
      let [best, near] = [-1, wide]
      for (let i = 0; i < Math.min(3, slots.length + 1); i++) {
        const p = view.slotAt(i, p_).project(camera)
        if (p.z > 1) {
          continue
        }
        const d = Math.hypot(
          ((p.x + 1) / 2) * box.width + box.left - e.clientX,
          ((1 - p.y) / 2) * box.height + box.top - e.clientY,
        )
        if (d < near) {
          ;[best, near] = [i, d]
        }
      }
      return best
    }
    const down = (e: PointerEvent) => {
      from = [e.clientX, e.clientY]
      still = true
    }
    const move = (e: PointerEvent) => {
      if (from && e.buttons !== 0) {
        if (Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 5) {
          still = false
          link.follow = false
          cam.current.fly = 0
        }
      } else if (e.target === el) {
        el.style.cursor = slotUnder(e) >= 0 ? 'pointer' : ''
      }
    }
    const up = (e: PointerEvent) => {
      if (from && still) {
        const slot = slotUnder(e)
        if (slot >= 0) {
          link.onSlot(slot)
        }
      }
      from = null
    }
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [gl, link, view, title, camera])

  useEffect(() => {
    Object.assign(window, {
      __three: get,
      __wars: {
        get sim() {
          return link.battle.sim
        },
        get brains() {
          return link.battle.brains
        },
        view,
        link,
        look,
        arena,
        camera,
        controls,
        clock,
        place: (s: number, t: number) => place(arena, s, t),
      },
    })
  }, [get, view, link, look, arena, camera])

  useFrame((_, delta) => {
    const t0 = performance.now()
    const real = Math.min(delta, 0.05)
    const c = controls.current
    if (!c || !view) {
      return
    }
    const { sim, brains } = link.battle
    if (view.sim !== sim) {
      view.begin(sim, link.battle.teams)
    }
    link.slowFor = Math.max(0, link.slowFor - real)
    link.slow += ((link.slowFor > 0 ? 0.3 : 1) - link.slow) * (1 - Math.exp(-real * 9))
    const dt = link.paused ? 0 : real * link.slow * SPEED
    // The battle goes in steps of one length, whatever the screen does; the picture is drawn between the last two.
    clock.current += dt
    while (clock.current >= STEP) {
      clock.current -= STEP
      for (const b of brains) {
        b.step(STEP)
      }
      sim.step(STEP)
    }
    view.update(dt, link.paused ? 0 : real, camera, clock.current / STEP)
    if (view.heard.length !== 0) {
      link.onEvents(view.heard)
      if (!title) {
        link.sound?.hear(view.heard, sim, cam.current.s)
      }
    }
    link.sound?.mood(sim)

    // The camera.
    const q = cam.current
    const { target } = c
    const pan = (keys.down('ArrowRight') ? 1 : 0) - (keys.down('ArrowLeft') ? 1 : 0)
    if (pan !== 0) {
      link.follow = false
      link.goto = null
      q.s = clamp(q.s + pan * real * 85, 0, arena.L)
    }
    if (link.goto !== null) {
      q.s += (link.goto - q.s) * (1 - Math.exp(-real * 7))
      if (Math.abs(link.goto - q.s) < 1) {
        link.goto = null
      }
    }
    const front = title ? arena.L / 2 + Math.sin(view.time * 0.12) * arena.L * 0.16 : frontOf(sim)
    if (!link.paused) {
      link.visit = Math.max(0, link.visit - real)
    }
    if (link.follow) {
      q.s += ((link.visit > 0 ? link.visitAt : front) - q.s) * (1 - Math.exp(-real * (link.visit > 0 ? 5 : 1.5)))
    }
    if (link.follow || pan !== 0 || link.goto !== null) {
      const at = place(arena, q.s, 0, V())
      at.z += 5
      const far = title
        ? 150
        : link.follow
          ? clamp(camera.position.distanceTo(target), 34, 260)
          : camera.position.distanceTo(target)
      // After a new start the camera comes down from above to where you work.
      q.fly = Math.max(0, q.fly - real * 0.5)
      const want = q.fly > 0 ? 118 : far
      const off = rig(q.s, want, title ? 0.42 : 0.5, title ? 0.5 * Math.sin(view.time * 0.07) - 0.15 : 0)
      const k = 1 - Math.exp(-real * (title ? 1 : q.fly > 0 ? 2.6 : link.follow ? 1.7 : 5))
      const shift = at
        .clone()
        .sub(target)
        .multiplyScalar(1 - Math.exp(-real * (q.fly > 0 ? 3 : 6)))
      target.add(shift)
      camera.position.add(shift)
      if (link.follow) {
        camera.position.lerp(target.clone().add(off), k)
      }
    }
    c.update()
    // Never inside the part.
    const near = camera.position.distanceTo(target)
    camera.near = clamp(near * 0.05, 0.6, 6)
    camera.far = 4200
    camera.updateProjectionMatrix()
    const real0 = camera.position.clone()
    if (view.shake > 0) {
      const a = view.shake * clamp(near / 90, 0.3, 1.3)
      camera.position.add(V((Math.random() - 0.5) * a, (Math.random() - 0.5) * a, (Math.random() - 0.5) * a))
    }
    camera.updateMatrixWorld()
    view.focus.copy(target)

    // Labels over heads.
    const { clientWidth: w, clientHeight: h } = gl.domElement
    for (const b of link.bubbles) {
      if (b.el) {
        const p = view.over(b.u, b.u.k.fly ? 6 : b.u.k.role === 'heavy' ? 14 : 11.5, p_).project(camera)
        const [x, y] = [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h]
        b.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`
        // Not over the bars at the top and the bottom, nor cut off at the sides.
        b.el.style.opacity = p.z > 1 || x < 90 || x > w - 90 || y < 150 || y > h - 140 ? '0' : '1'
      }
    }
    link.tags.forEach((el, i) => {
      if (!el) {
        return
      }
      const p = view.slotAt(i, p_).project(camera)
      el.style.transform = `translate(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px) translate(-50%, -100%)`
      el.style.opacity = p.z > 1 || Math.abs(p.x) > 1.02 ? '0' : '1'
    })

    const big = part.size.length()
    look.focus.copy(target)
    look.night = 0.25 + view.dark * 0.75
    look.haze.set('#c3c6c4').multiplyScalar(1 - view.dark * 0.96)
    look.hazeSpan = big * 3.4
    look.hazeStart = near * 1.5
    look.exposure = 0.99 + view.dark * 0.5
    look.shade += ((title ? 1 : 0) - look.shade) * (1 - Math.exp(-real * 9))
    const dpr = gl.getPixelRatio()
    look.size(w * dpr, h * dpr)
    look.render(view.scene, camera, real)
    camera.position.copy(real0)
    cost.current += (performance.now() - t0 - cost.current) * 0.05
    link.frame = { ...drawn.current, ms: +cost.current.toFixed(2) }
    window.__arcade = {
      time: +sim.time.toFixed(1),
      over: sim.over,
      sides: sim.sides.map((x) => ({
        money: Math.round(x.money),
        xp: Math.round(x.xp),
        age: x.age,
        walls: Math.round(x.walls),
        order: x.order,
        charge: +x.charge.toFixed(2),
        slots: x.slots.map((g) => g?.k.id ?? null),
      })),
      units: [sim.of(0).length, sim.of(1).length],
      front: +q.s.toFixed(0),
      follow: link.follow,
      ...link.frame,
      L: Math.round(arena.L),
      pad: PAD,
      dpr: gl.getPixelRatio(),
      size: [w, h],
    }
  }, 1)
  useEffect(() => {
    gl.info.autoReset = false
    let stop = false
    const tick = () => {
      if (stop) {
        return
      }
      drawn.current = { calls: gl.info.render.calls, triangles: gl.info.render.triangles }
      gl.info.reset()
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    return () => {
      stop = true
      gl.info.autoReset = true
    }
  }, [gl])

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enabled={!title}
      enableDamping
      dampingFactor={0.09}
      zoomToCursor
      minDistance={26}
      maxDistance={420}
      maxPolarAngle={1.5}
      rotateSpeed={0.6}
      panSpeed={0.9}
      zoomSpeed={0.9}
      // A finger drags the camera along the road; two pinch to come nearer.
      touches={{ ONE: FINGERS.PAN, TWO: FINGERS.DOLLY_PAN }}
    />
  )
}
