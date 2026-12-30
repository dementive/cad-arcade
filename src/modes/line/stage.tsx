import { must } from '../../core/must'
import { OrbitControls } from '@react-three/drei'
import { TOUCH } from '../../core/Touch'
import { useFrame, useThree } from '@react-three/fiber'
import { type ComponentRef, useEffect, useMemo, useRef } from 'react'
import { breather } from '../kart/prepare'
import { freeSpares } from './arms'
import { Director } from './director'
import { Hall } from './hall'
import { drawStrip } from './hud'
import { V } from './kit'
import { type Level, perspective } from './base'
import { closeStudio, holdPictures, openStudio, pacePictures } from './pictures'
import { Look } from './post'
import type { Ready } from './prepare'
import { siteOf } from './route'
import type { Arm } from './sim'
import { World } from './world'

/* The three.js picture of Last Line: the part, the road, the aliens and the camera that watches them. */

/**
 * What is on the table: the part, its maps and the world that is shown. It is handed round as one thing that never
 * changes, not as props: React's development build looks into every prop that does, down to the last number.
 */
export interface Table {
  ready: Ready | null
  world: World | null
  flip: () => void
  home: () => void
  visit: (s: number) => void
}
/** The sharpest it is drawn: on a very fine screen a little less than there are dots; nobody can tell. */
export const MOST = 1.5
/** A finger that moves less than this has tapped; and a second tap this close to the first puts the weapon down. */
const TAP = 14
const NEAR = 44

export const Stage = ({
  table,
  level,
  title,
  strip,
  chat,
  tag,
  sheet,
  says,
  onTell,
  onShow,
  onFail,
  onClick,
  onVan,
}: {
  table: Table
  level: Level
  title: boolean
  strip: React.RefObject<HTMLCanvasElement | null>
  chat: React.RefObject<{ id: number; el: HTMLDivElement | null }>
  tag: React.RefObject<HTMLDivElement | null>
  /** The panel of the picked weapon, and the dealer's speech bubble: both are put where they belong, every frame. */
  sheet: React.RefObject<HTMLElement | null>
  says: React.RefObject<HTMLDivElement | null>
  /** How far it is with everything there is to build. */
  onTell: (done: number) => void
  /** This map is on screen now. */
  onShow: (level: Level) => void
  onFail: (e: unknown) => void
  onClick: (arm: Arm | null, again: boolean, drop: boolean) => void
  onVan: () => void
}) => {
  'use no memo' // changes three.js objects in frames and reads the live table while drawing
  const { gl, camera: cam, size } = useThree()
  const camera = perspective(cam)
  const look = useMemo(() => new Look(gl), [gl])
  const hall = useRef<Promise<Hall> | null>(null)
  const director = useRef<Director | null>(null)
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const orbit = () => must(controls.current, 'controls')
  const cost = useRef({ ms: 0, longest: 0, frames: 0, avg: 16, calls: 0, triangles: 0 })
  const calls = useRef({ onClick, onVan })
  useEffect(() => {
    calls.current = { onClick, onVan }
  }, [onClick, onVan])

  useEffect(() => {
    const building = Hall.make(gl, must(table.ready, 'ready'), (k) => onTell(k * 0.5), breather(10))
    hall.current = building
    building.then((h) => hall.current === building && openStudio(gl, h.env), onFail)
    table.flip = () => director.current?.flip(camera, orbit().target)
    table.home = () => director.current?.home(camera, orbit().target, 0, 1.4)
    table.visit = (s) => {
      if (!table.world) {
        return
      }
      const at = table.world.whereIs(s)
      director.current?.visit(camera, orbit().target, at.p, at.n)
    }
    return () => {
      hall.current = null
      closeStudio()
      table.world?.dispose()
      table.world = null
      look.dispose()
      freeSpares()
      void building.then((h) => h.dispose())
    }
  }, [table, gl, camera, look, onTell, onFail])

  // The map that was asked for, in place of the one before.
  useEffect(() => {
    let stale = false
    const gone = () => stale
    void (async () => {
      const ready = must(table.ready, 'ready')
      ready.wanted = level
      const room = await must(hall.current, 'current')
      if (gone()) {
        return
      }
      const map = ready.maps.find((m) => m.level === level) ?? ready.maps[0]!
      const route = await map.route
      if (gone()) {
        return
      }
      const world = await World.make(room, route, breather(10))
      if (gone()) {
        world.dispose()
        return
      }
      world.prime = (o) => look.ready(o, room.scene, camera, () => table.world !== world)
      const first = !table.world
      const d = room.part.size.length()
      camera.near = route.u * 0.6
      camera.far = d * 6 + 4200
      camera.updateProjectionMatrix()
      orbit().minDistance = route.u * 5
      director.current = new Director(route, room)
      if (first) {
        director.current.cut(camera, orbit().target)
        world.wear()
        await holdPictures(true)
        await look.warm(room.scene, camera, (k) => onTell(0.5 + k * 0.5), gone).finally(() => holdPictures(false))
        if (gone()) {
          world.dispose()
          return
        }
      } else {
        // Its shaders while the one before still hangs there: most of them are the same, and stay.
        await look.ready(world.scene, room.scene, camera, gone)
        if (gone()) {
          world.dispose()
          return
        }
        must(table.world, 'world').dispose()
        world.wear()
        director.current.home(camera, orbit().target, 0, 1.3)
      }
      world.kind = map.kind
      table.world = world
      ready.up = true
      onShow(level)
    })().catch(onFail)
    return () => {
      stale = true
    }
  }, [table, level, camera, look, onTell, onShow, onFail])

  useEffect(() => {
    const el = gl.domElement
    let down: [number, number, number] | null = null
    // Fingers on the glass, and whether a second one came down: that is a pinch, never a tap.
    const fingers = new Set<number>()
    let pinched = false
    const at = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      return [e.clientX - r.left, e.clientY - r.top, r.width, r.height] as const
    }
    const point = (e: PointerEvent) => {
      const { world } = table
      if (!world) {
        return null
      }
      const [x, y, w, h] = at(e)
      world.pointer.x = (x / w) * 2 - 1
      world.pointer.y = 1 - (y / h) * 2
      world.pointer.on = true
      return world.armAt(x, y, camera, w, h)
    }
    const onMove = (e: PointerEvent) => {
      const { world } = table
      if (!world) {
        return
      }
      if (e.pointerType === 'touch') {
        // A finger that moves turns the view: the spot it chose stays where it was.
        if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > TAP) {
          world.pointer.turning = true
        }
        return
      }
      if (down) {
        point(e)
        world.pointer.turning ||= Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6
        return
      }
      world.over = world.hand ? (point(e), null) : point(e)
      el.style.cursor = world.over ? 'pointer' : world.hand ? 'crosshair' : ''
    }
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        fingers.add(e.pointerId)
        pinched ||= fingers.size > 1
      }
      down = [e.clientX, e.clientY, e.button]
      director.current?.stop()
    }
    const onUp = (e: PointerEvent) => {
      const { world } = table
      const d = down
      down = null
      if (!world) {
        return
      }
      world.pointer.turning = false
      if (e.pointerType === 'touch') {
        fingers.delete(e.pointerId)
        const was = pinched
        pinched = fingers.size > 0
        if (was || !d || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > TAP) {
          return
        }
        if (world.hand) {
          // With a weapon in hand the first tap shows where it would go, under the ghost; the next one near it puts it down.
          const [x, y, w, h] = at(e)
          const p = world.pointer
          const g = world.ghost?.p.clone().project(camera)
          const [px, py] = [(p.x * 0.5 + 0.5) * w, (0.5 - p.y * 0.5) * h]
          if (
            p.on &&
            (Math.hypot(px - x, py - y) < NEAR ||
              (g && Math.hypot((g.x * 0.5 + 0.5) * w - x, (0.5 - g.y * 0.5) * h - y) < NEAR))
          ) {
            calls.current.onClick(null, false, false)
          } else {
            point(e)
          }
          return
        }
      }
      const arm = point(e)
      if (!d || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 6) {
        return
      }
      if (d[2] === 2) {
        calls.current.onClick(null, false, true)
        return
      }
      if (!arm && !world.hand) {
        const [x, y, w, h] = at(e)
        const p = world.van.root.position
          .clone()
          .addScaledVector(world.route.van.n, world.route.u * 0.8)
          .project(camera)
        if (Math.hypot((p.x * 0.5 + 0.5) * w - x, (0.5 - p.y * 0.5) * h - y) < 46) {
          calls.current.onVan()
          return
        }
      }
      calls.current.onClick(arm, e.shiftKey, false)
    }
    // Over the cards there is no metal under it.
    const onOut = (e: PointerEvent) => {
      // A finger that lifts leaves the picture, and the spot it chose stays.
      if (!table.world || e.pointerType === 'touch') {
        return
      }
      if (!down) {
        table.world.pointer.on = false
      }
      table.world.over = null
    }
    const onCancel = () => {
      fingers.clear()
      pinched = false
      down = null
      if (table.world) {
        table.world.pointer.turning = false
      }
    }
    const quiet = (e: MouseEvent) => e.preventDefault()
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointerleave', onOut)
    el.addEventListener('pointercancel', onCancel)
    el.addEventListener('contextmenu', quiet)
    return () => {
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointerleave', onOut)
      el.removeEventListener('pointercancel', onCancel)
      el.removeEventListener('contextmenu', quiet)
    }
  }, [gl, camera, table])

  useFrame((state, delta) => {
    const t0 = performance.now()
    const c = controls.current
    const { world } = table
    if (!c || !world) {
      return
    }
    const { route } = world
    const dt = Math.min(delta, 0.05)
    pacePictures(title ? 'title' : world.sim.busy ? 'wave' : 'rest')
    must(director.current, 'current').update(dt, camera, c.target)
    // Behind the title it sways a little, and never loses sight of the road.
    c.autoRotate = title && !must(director.current, 'current').moving
    c.autoRotateSpeed = 0.42 * Math.cos(state.clock.elapsedTime * 0.2)
    c.update()
    if (keysDown.size !== 0) {
      const v = camera.position.clone().sub(c.target)
      const turn =
        (keysDown.has('KeyD') || keysDown.has('ArrowRight') ? 1 : 0) -
        (keysDown.has('KeyA') || keysDown.has('ArrowLeft') ? 1 : 0)
      const lift =
        (keysDown.has('KeyW') || keysDown.has('ArrowUp') ? 1 : 0) -
        (keysDown.has('KeyS') || keysDown.has('ArrowDown') ? 1 : 0)
      if (turn !== 0 || lift !== 0) {
        must(director.current, 'current').stop()
        v.applyAxisAngle(route.up, turn * dt * 1.5)
        const side = route.up.clone().cross(v).normalize()
        const e = Math.asin(v.dot(route.up) / v.length())
        if ((lift > 0 && e < 1.4) || (lift < 0 && e > -1.2)) {
          v.applyAxisAngle(side, -lift * dt * 1.2)
        }
        camera.position.copy(c.target).add(v)
        camera.lookAt(c.target)
      }
    }
    if (camera.view?.enabled) {
      camera.clearViewOffset()
    }
    camera.updateMatrixWorld()
    world.update(delta, camera, look.warp)
    look.alarm = Math.max(0, look.alarm - dt * 1.5)
    const shake = world.fx.shake
    const back = camera.position.clone()
    if (shake > 0.01) {
      const a = shake * shake * 0.35 * route.u
      camera.position.add(V((Math.random() - 0.5) * a, (Math.random() - 0.5) * a, (Math.random() - 0.5) * a))
      camera.updateMatrixWorld()
    }
    if (strip.current) {
      drawStrip(strip.current, world)
    }
    // Why it does not fit, or what high ground gives, right at the weapon in hand.
    if (tag.current) {
      const { ghost } = world
      const text = !ghost
        ? ''
        : (ghost.why ?? (ghost.high > 0.12 ? `high ground +${Math.round(ghost.high * 35)}%` : ''))
      if (ghost && text) {
        const p = ghost.p
          .clone()
          .addScaledVector(ghost.n, route.u * 1.5)
          .project(camera)
        tag.current.style.transform = `translate(${((p.x * 0.5 + 0.5) * size.width).toFixed(1)}px, ${((0.5 - p.y * 0.5) * size.height).toFixed(1)}px)`
        must(tag.current.firstElementChild, 'firstElementChild').textContent = text
        tag.current.dataset.bad = String(!!ghost.why)
      }
      tag.current.style.opacity = text ? '1' : '0'
    }
    // The picked weapon's panel sits beside it, never on it, and clear of the cards and the buttons at the sides.
    const { picked } = world
    if (sheet.current && picked && !title) {
      const el = sheet.current
      const at = siteOf(picked.site)
        .p.clone()
        .addScaledVector(siteOf(picked.site).n, route.u * 0.8)
      const right = V()
        .setFromMatrixColumn(camera.matrixWorld, 0)
        .multiplyScalar(route.u * 1.1)
      const c = at.clone().project(camera)
      const x = (c.x * 0.5 + 0.5) * size.width
      const y = (0.5 - c.y * 0.5) * size.height
      const r = Math.abs((at.clone().add(right).project(camera).x - c.x) * 0.5 * size.width) + 24
      const [w, h] = [el.offsetWidth, el.offsetHeight]
      const room = size.width - 70
      const left = x + r + w + 12 > room && x - r - w - 12 > 12
      const px = left ? x - r - w : x + r
      const py = Math.min(size.height - 196 - h, Math.max(64, y - h / 2))
      el.style.transform = `translate(${Math.round(Math.min(room - w, Math.max(12, px)))}px, ${Math.round(py)}px)`
      // On a phone it is docked to a side or an edge, away from the weapon.
      if (TOUCH) {
        el.dataset.dock =
          size.width > size.height ? (x < 330 ? 'right' : 'left') : y < size.height / 2 ? 'bottom' : 'top'
      }
    }
    // Somebody is saying something: it stays over their head.
    const { id, el } = chat.current
    if (el) {
      const who = world.crowd.at.get(id)
      if (who) {
        const p = who.mid
          .clone()
          .addScaledVector(who.n, route.u * 0.75)
          .project(camera)
        el.style.transform = `translate(${((p.x * 0.5 + 0.5) * size.width).toFixed(1)}px, ${((0.5 - p.y * 0.5) * size.height).toFixed(1)}px)`
        el.style.opacity = '1'
      } else {
        el.style.opacity = '0'
      }
    }
    // The dealer speaks from his stand.
    if (says.current) {
      const p = world.van.mouth.clone().project(camera)
      says.current.style.transform = `translate(${((p.x * 0.5 + 0.5) * size.width).toFixed(1)}px, ${((0.5 - p.y * 0.5) * size.height).toFixed(1)}px)`
    }
    const k = cost.current
    k.calls = k.triangles = 0
    gl.info.autoReset = false
    gl.info.reset()
    const dpr = gl.getPixelRatio()
    look.size(size.width * dpr, size.height * dpr)
    look.render(world.hall.scene, camera)
    camera.position.copy(back)
    k.calls = gl.info.render.calls
    k.triangles = gl.info.render.triangles
    const ms = performance.now() - t0
    k.ms += (ms - k.ms) * 0.05
    k.longest = Math.max(ms, k.longest * 0.995)
    k.frames++
    k.avg += (Math.min(60, delta * 1000) - k.avg) * 0.03
    const { sim } = world
    window.__arcade = {
      level: route.level,
      wave: sim.wave,
      lives: sim.lives,
      cash: Math.round(sim.cash),
      aliens: sim.aliens.length,
      state: sim.state,
      ms: +k.ms.toFixed(2),
      longest: +k.longest.toFixed(1),
      calls: k.calls,
      triangles: k.triangles,
      dpr,
      u: +route.u.toFixed(1),
      frame: +k.avg.toFixed(1),
      kind: +sim.kind.toFixed(3),
      notes: route.notes,
      took: must(table.ready, 'ready').notes,
    }
    if (import.meta.env.DEV) {
      window.__line = { world, camera, controls: c, director: must(director.current, 'current'), look }
    }
  }, 1)

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.1}
      rotateSpeed={0.6}
      panSpeed={0.8}
      zoomSpeed={0.8}
      zoomToCursor
      maxDistance={must(table.ready, 'ready').part.size.length() * 3.4}
    />
  )
}

export const keysDown = new Set<string>()

export const route = (w: World) => w.route.count
