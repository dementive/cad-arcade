import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PerspectiveCamera } from 'three'
import type { ModeProps } from '..'
import { useKeys } from '../../core/input'
import { breathe, Loading } from '../../core/Loading'
import { sharpness } from '../../core/Steady'
import { factsOf, fill, fits, pick, type Talk } from '../../core/shoptalk'
import { StockAudio } from './audio'
import { Bot } from './bot'
import { FINDS } from './finds'
import { HudState, LIVE, money, offers } from './hud'
import { nameOfPart } from './parts'
import { COOLANT, GOODS, HOT, type ItemKey, LAYERS, layerAt, RUBBLE, TAP, UPGRADES, type UpKey, W } from './rules'
import { forgetGame, readGame, writeGame } from './save'
import { sawBar } from './saw'
import { type Pass, StockScene } from './scene'
import { type Act, type Game, Keys, Pace, Screen } from './screens'
import { type Input, Sim, type SimEvent } from './sim'
import './stock.css'
import {
  AFTER,
  ALL_CLEAN,
  ARRIVE,
  CLEANED,
  FIRSTS,
  GARY,
  HINTS,
  type Line,
  POOR,
  RADIO,
  SHOP,
  SOLD,
  TITLE_LINES,
  TOWED,
} from './words'
import { FIND, PAD, PAD_HALF } from './world'

/** The first connected gamepad, read as the controls the game uses; null when there is none. */
const readGamepad = () => {
  const p = navigator.getGamepads?.().find((g) => g?.connected)
  if (!p) return null
  const b = (i: number) => !!p.buttons[i]?.pressed
  const x = b(14) ? -1 : b(15) ? 1 : Math.abs(p.axes[0]) > 0.25 ? p.axes[0] : 0
  return {
    x,
    up: b(0) || b(7) || b(12) ? Math.max(p.buttons[7]?.value ?? 0, b(0) || b(12) ? 1 : 0) : p.axes[1] < -0.5 ? 1 : 0,
    down: b(13) || p.axes[1] > 0.5,
    buy: b(2),
    can: b(3),
    charge: b(1),
    g28: b(4),
    look: b(5),
    pause: b(9),
  }
}

interface StageProps extends ModeProps {
  game: Game
  hud: HudState
  playing: boolean
  talk: Talk
  onStep: (done: number) => void
  onFail: (e: unknown) => void
  act: Act
}

const Stage = ({ part, game, hud, playing, talk, onStep, onFail, act }: StageProps) => {
  const { gl, camera, size } = useThree()
  /** Built, and then ready to be looked at. */
  const [built, setBuilt] = useState(false)
  const [ready, setReady] = useState(false)
  const composer = useRef<{ passes: Array<Pass> } | null>(null)
  const keys = useKeys()
  const { sim } = game
  const view = useMemo(() => new StockScene(gl, sim, part, game.lines), [gl, sim, part])
  const bot = useMemo(() => new Bot(sim), [sim])
  const sound = useRef<StockAudio | null>(null)
  const radio = useRef({ queue: [] as Array<{ line: Line; own: boolean }>, left: 0, idle: 14, said: new Set<string>() })
  const m = useRef({
    freeze: 0,
    frames: 0,
    show: 0,
    tick: 0,
    saveIn: 6,
    give: 0,
    cpu: 0,
    padWas: {} as Record<string, boolean>,
    signs: [] as Array<{ name: string; note: string }>,
    signLeft: 0,
    ending: 0,
    rode: -1,
    floor: 0,
  })

  useEffect(() => {
    view.intro = playing ? 1 : 0
    void view
      .build(camera as PerspectiveCamera, onStep)
      .then(() => {
        if (!view.gone) {
          view.jump()
          setBuilt(true)
        }
      })
      .catch(onFail)
    return () => view.dispose()
  }, [view])
  useEffect(() => {
    if (built)
      void view
        .warm(composer.current?.passes ?? [])
        .then(() => {
          if (!view.gone) setReady(true)
        })
        .catch(onFail)
  }, [built, view])
  useEffect(() => {
    if (!playing || !ready) return
    keys.clear()
    const a = new StockAudio()
    sound.current = a
    if (view.intro < 1) a.saw()
    if (sim.world.carried) once('carried', FIRSTS.carried)
    return () => {
      a.dispose()
      sound.current = null
    }
  }, [playing, ready, view, keys])
  // Closing the page at any moment loses nothing.
  useEffect(() => {
    if (!playing) return
    const save = () => writeGame(part.id, sim.save())
    const hidden = () => {
      if (document.hidden) {
        save()
        hud.paused = !hud.end && !hud.shop
        hud.changed()
      }
    }
    window.addEventListener('pagehide', save)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      save()
      window.removeEventListener('pagehide', save)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [playing, sim, part, hud])

  const say = (lines: Line | Array<Line>, now = false, words: Record<string, string> = {}) => {
    const r = radio.current
    const all = (Array.isArray(lines[0]) ? lines : [lines]) as Array<Line>
    // What matters pushes the small talk out.
    r.queue = r.queue.filter((q) => q.own)
    if (now) r.left = Math.min(r.left, 0.2)
    for (const [who, text] of all) r.queue.push({ line: [who, fill(text, { ...talk, ...words })], own: true })
  }
  const once = (key: string, lines: Line | Array<Line>) => {
    if (sim.told.includes(key)) return false
    sim.told.push(key)
    say(lines)
    return true
  }
  const pop = (x: number, y: number, text: string, color: string, big = false) => {
    const at = view.toScreen(camera as PerspectiveCamera, x, y, size)
    const id = hud.id++
    // Two at one spot stack up.
    // The same thing twice in a row counts up; anything older moves up out of the way.
    const same = hud.pops.find((p) => p.text === text && !big)
    const n = (same?.n ?? 0) + 1
    const rest = hud.pops
      .filter((p) => p !== same)
      .map((p) => (Math.abs(p.x - at.x) < 110 && Math.abs(p.y - at.y) < 100 ? { ...p, y: p.y - 26 } : p))
    hud.pops = [...rest.slice(-7), { id, x: at.x, y: at.y, text, color, big, n }]
    window.setTimeout(() => {
      hud.pops = hud.pops.filter((p) => p.id !== id)
      hud.changed()
    }, 1150)
  }
  const sign = (name: string, note: string) => {
    m.current.signs.push({ name, note })
  }
  const banner = (text: string, sub: string, tone: 'red' | 'gold') => {
    hud.banner = { id: hud.id++, text, sub, tone, until: performance.now() + 2800 }
  }
  const bestPick = () => {
    const rows = offers(sim.levels, sim.items)
    const up = rows.map((o, i) => ({ o, i })).filter(({ o }) => o.price !== null && !o.item)
    const can = up.filter(({ o }) => o.price! <= sim.cash).sort((a, b) => b.o.price! - a.o.price!)[0]
    return (can ?? up.sort((a, b) => a.o.price! - b.o.price!)[0])?.i ?? 0
  }

  const buy = (i: number) => {
    if (!hud.shop) return
    hud.shop.pick = i
    const o = offers(sim.levels, sim.items)[i]
    const ok = o.item ? sim.buyItem(o.key as ItemKey) : sim.buy(o.key as UpKey)
    if (!ok) {
      sound.current?.no()
      hud.shop.note =
        o.price === null
          ? o.item
            ? 'No room for more.'
            : 'That is the last one there is.'
          : `${money(o.price - sim.cash)} short.`
    } else {
      hud.shop.note = o.item ? 'In the door pocket.' : pick(SOLD[o.key as UpKey])
      writeGame(part.id, sim.save())
    }
    hud.changed()
  }
  useEffect(() => {
    act.current = {
      buy,
      go: () => {
        hud.shop = null
        hud.changed()
      },
      music: () => sound.current?.toggleMusic(),
    }
  })

  const hear = (e: SimEvent) => {
    sound.current?.handle(e)
    switch (e.type) {
      case 'through':
        m.current.freeze = 0.03
        break
      case 'boom':
        m.current.freeze = 0.05
        break
      case 'got':
        if (e.code >= FIND) {
          const f = FINDS[e.code - FIND]
          sign(f.name, f.line)
          once('find', FIRSTS.find)
        } else
          pop(e.x, e.y - 0.4, `${GOODS[e.code - 1].name} ${money(GOODS[e.code - 1].value)}`, GOODS[e.code - 1].color)
        break
      case 'full':
        if (!once('full', FIRSTS.full)) pop(e.x, e.y - 1.1, 'Hold full', '#ffd34d', true)
        break
      case 'box':
        pop(e.x, e.y - 0.5, `+${money(e.cash)}`, '#ffd34d', true)
        once('box', FIRSTS.box)
        break
      case 'clank':
        if (e.what === 'part') once('part', FIRSTS.part)
        else if (e.what === 'tough') {
          if (!once('tough', FIRSTS.tough)) pop(e.x, e.y - 0.4, 'Too hard for this drill', '#ffb457')
        }
        break
      case 'hurt':
        if (e.amount > 7) pop(sim.x, sim.y - 0.6, `−${Math.round(e.amount)}`, '#ff5a6e')
        break
      case 'warn':
        banner('Just enough to get home', 'By the way you came. From here on it is your own fault.', 'red')
        hud.redUntil = performance.now() + 2600
        break
      case 'place': {
        const p = sim.world.places[e.index]
        sign(p.name, p.fact)
        if (p.inPart) once('cave', FIRSTS.cave)
        break
      }
      case 'layer':
        banner(LAYERS[e.index].name, `${(LAYERS[e.index].top * game.mm).toFixed(1)} mm down`, 'gold')
        say(ARRIVE[e.index])
        radio.current.idle = 24
        break
      case 'bare':
        once('bare', FIRSTS.bare)
        break
      case 'clean':
        banner(
          `${nameOfPart(part)}: clean`,
          `No. ${e.copy + 1} of ${sim.world.copies.length}, ${LAYERS[e.copy].name.toLowerCase()}. Deb pays ${money(e.cash)}.`,
          'gold',
        )
        say(CLEANED[e.copy], true)
        if (sim.clean.length === sim.world.copies.length) say(ALL_CLEAN)
        m.current.show = 5.2
        view.tour = e.copy
        view.whole = true
        view.shine()
        writeGame(part.id, sim.save())
        break
      case 'dock':
        view.parts.stock(sim.clean, true)
        hud.shop = {
          pick: bestPick(),
          sold: { rows: e.sold, cash: e.cash, fuel: e.fuel, repair: e.repair, fee: 0, lost: 0, towed: false },
          note: '',
        }
        if (sim.gary !== 'home' || m.current.ending === 0)
          say(e.cash ? pick(sim.gary === 'home' && Math.random() < 0.6 ? AFTER : SHOP) : pick(POOR), true)
        writeGame(part.id, sim.save())
        break
      case 'undock':
        hud.shop = null
        writeGame(part.id, sim.save())
        break
      case 'dead':
        banner(
          e.why === 'fuel' ? 'Out of fuel' : 'Wrecked',
          e.why === 'fuel' ? 'Ron is on his way with the winch.' : 'Ron is on his way with a bucket.',
          'red',
        )
        break
      case 'towed':
        hud.shop = {
          pick: bestPick(),
          sold: { rows: [], cash: 0, fuel: 0, repair: 0, fee: e.fee, lost: e.lost, towed: true },
          note: '',
        }
        hud.banner = null
        say(e.gary ? GARY.lost : pick(TOWED[e.why]), true)
        writeGame(part.id, sim.save())
        break
      case 'used':
        if (e.key === 'can') pop(e.x, e.y - 0.6, 'Half a tank', '#c6ff6b', true)
        break
      case 'gary':
        if (e.what === 'meet' && !sim.told.includes('gary')) {
          sim.told.push('gary')
          say(GARY.meet, true)
        } else if (e.what === 'heavy') say(GARY.heavy)
        else if (e.what === 'far')
          Number.isFinite(e.need) && say(GARY.far, false, { need: (e.need ?? 0).toFixed(0), have: sim.fuel.toFixed(0) })
        else if (e.what === 'aboard') {
          say(GARY.aboard, true)
          m.current.rode = 5
          banner('Heaviest load there is', 'Gary, and every 10 mm socket ever lost. One tank.', 'gold')
        } else if (e.what === 'home') {
          hud.shop = null
          radio.current.queue = []
          say(GARY.home, true)
          m.current.ending = 1
          hud.quiet = true
        }
        break
    }
  }

  /** The first minute, by doing. */
  const hint = () => {
    const has = (k: string) => sim.told.includes(k)
    // Parked with nothing to sell: the shop does not open by itself then.
    if (sim.docked && sim.stats.trips > 0 && !hud.shop && !sim.dead) return { keys: ['Enter'], text: 'Shop' }
    if (sim.stats.trips > 0 || sim.dead || hud.shop) return null
    if (!has('drove')) {
      if (Math.abs(sim.x - PAD - 0.5) > PAD_HALF + 0.75 && sim.grounded) sim.told.push('drove')
      return { keys: ['←', '→'], text: 'Drive off the pad' }
    }
    if (!has('dug')) {
      if (sim.trip.dug >= 2) sim.told.push('dug')
      return { keys: ['↓'], text: 'Hold to drill' }
    }
    if (!has('sideways')) {
      if (sim.dig?.dx) sim.told.push('sideways')
      return sim.trip.dug > 2 && !sim.dig ? { keys: ['←', '→'], text: 'Drill sideways, for the shiny bits' } : null
    }
    if (!has('flew')) {
      if (sim.thrust > 0.6) m.current.floor += 1 / 60
      if (m.current.floor > 0.7) sim.told.push('flew')
      return sim.trip.dug >= 7 || sim.stowed >= 3 ? { keys: ['↑'], text: 'Hold to fly' } : null
    }
    return sim.stowed >= sim.room ? { keys: ['↑'], text: 'Home, sell, upgrade' } : null
  }
  const lookAround = () => {
    // Say what a hazard is when the lamp first finds one, not when it bites.
    const { world } = sim
    const r = Math.min(5, sim.light)
    for (let y = Math.floor(sim.y - r); y <= sim.y + r; y++)
      for (let x = Math.floor(sim.x - r); x <= sim.x + r; x++) {
        const k = world.at(x, y)
        if (k < TAP || Math.hypot(x + 0.5 - sim.x, y + 0.5 - sim.y) > r) continue
        const key = k === COOLANT ? 'coolant' : k === HOT ? 'hot' : k === RUBBLE ? 'rubble' : 'tap'
        once(key, HINTS[key])
      }
  }

  useFrame((_, delta) => {
    const t0 = performance.now()
    const s = m.current
    const dt = Math.min(delta, 0.05)
    if (!ready) return
    // The curtain goes up once the picture has settled.
    if (++s.frames === 5) onStep(1)
    const p = readGamepad()
    // A button counts once per press.
    const press = (name: 'buy' | 'can' | 'charge' | 'g28' | 'pause' | 'down') => {
      const on = !!p?.[name]
      const was = s.padWas[name]
      s.padWas[name] = on
      return on && !was
    }
    const [pBuy, pCan, pCharge, pHome, pPause, pDown] = [
      press('buy'),
      press('can'),
      press('charge'),
      press('g28'),
      press('pause'),
      press('down'),
    ]
    const hit = (...codes: Array<string>) => codes.map(keys.hit).some(Boolean)
    const pause = hit('KeyP') || pPause
    const confirm = hit('Enter', 'KeyE', 'NumpadEnter') || pBuy
    const next = hit('ArrowDown', 'KeyS') || pDown
    const digits = Array.from({ length: 9 }, (_, i) => hit(`Digit${i + 1}`))
    if (hit('KeyM')) sound.current?.toggleMusic()
    const input: Input = {
      x: keys.x() || p?.x || 0,
      up: keys.down('KeyW', 'ArrowUp', 'Space') ? 1 : (p?.up ?? 0),
      down: keys.down('KeyS', 'ArrowDown') || !!p?.down,
      can: hit('KeyF') || pCan,
      charge: hit('KeyC') || pCharge,
      g28: hit('KeyG') || pHome,
    }
    let run = playing
    // The first cut on the way in, and the same thing backwards on the way out.
    const quick = input.x || input.up || input.down || confirm ? 3 : 1
    view.intro = Math.max(0, Math.min(1, view.intro + (playing ? (dt * quick) / 2.9 : -dt / 1.6)))
    if (playing && view.intro < 1) run = false
    else if (playing) {
      if (pause && !hud.end) {
        hud.paused = !hud.paused
        hud.changed()
        if (hud.paused) writeGame(part.id, sim.save())
      } else if (confirm && (hud.paused || hud.end)) {
        hud.paused = hud.end = false
        keys.clear()
        hud.changed()
      }
      run = !hud.paused && !hud.end && s.ending === 0
      // Holding V, or a part that has just come clean: a step back to see all of it.
      s.show = Math.max(0, s.show - dt)
      const look = run && (keys.down('KeyV') || !!p?.look)
      view.tour = s.show > 0.9 ? sim.clean[sim.clean.length - 1] : look ? sim.world.whereIs(sim.x, sim.y).copy : null
      if (look) view.whole = false
      if (s.show > 0 || look) run = false
      if (run) {
        if (hud.shop && sim.docked) {
          input.down = false
          if (next) {
            hud.shop.pick = (hud.shop.pick + 1) % 9
            hud.shop.note = ''
            sound.current?.tick()
            hud.changed()
          }
          if (confirm) buy(hud.shop.pick)
          digits.forEach((on, i) => on && buy(i))
          if (hud.shop && (input.x || input.up)) {
            hud.shop = null
            hud.changed()
          }
        } else if (sim.docked) {
          if (confirm && sim.stats.trips) {
            hud.shop = { pick: bestPick(), sold: null, note: '' }
            hud.changed()
          }
          input.down = false
        }
        s.give = keys.down('KeyR') && !sim.docked && !sim.dead ? s.give + dt : 0
        const giving = Math.min(1, s.give / 0.8)
        if (giving !== hud.giving) {
          hud.giving = giving
          hud.changed()
        }
        if (giving >= 1) {
          sim.giveUp()
          s.give = 0
        }
      }
    }
    const { auto } = window.__stock ?? {}
    if (hud.shop && !sim.docked) hud.shop = null
    // What is still on a clean part comes off while everybody watches.
    if (s.show > 0 && sim.peel.length) for (let i = 0; i < Math.round(dt * 120); i++) sim.step(dt, input)
    if (run && (s.freeze -= dt) <= 0) {
      const n = Math.max(1, Math.round(dt * 120))
      for (let i = 0; i < n; i++) {
        sim.step(dt / n, auto ? bot.act(dt / n) : input)
        input.can = input.charge = input.g28 = false
      }
    }
    if (sim.events.length) {
      const list = [...sim.events]
      sim.events.length = 0
      for (const e of list) {
        view.handle(e)
        if (playing) hear(e)
      }
      hud.changed()
    }
    // Near him the camera leans in.
    const g = sim.world.gary
    const chat = sim.gary === 'down' && playing && sim.garyWait > 0 && Math.hypot(sim.x - g.x, sim.y - g.y) < 3
    if (playing)
      view.watch = s.ending
        ? { x: PAD + 5.6, y: 1.2, dist: 11.5 }
        : chat
          ? { x: (sim.x + g.x) / 2 + 0.6, y: -g.y + 1.1, dist: 10 }
          : hud.shop
            ? { x: PAD - 3.2, y: -0.4, dist: 18.5 }
            : null
    view.update(camera as PerspectiveCamera, hud.paused || hud.end ? 0.0001 : dt)
    const away = view.intro < 1 || view.tour !== null
    if (away !== hud.away) {
      hud.away = away
      hud.changed()
    }
    sound.current?.update(sim, !run)

    if (playing && !hud.paused) {
      // The radio: one voice at a time.
      const r = radio.current
      r.left -= dt
      if (r.left <= 0 && hud.radio) {
        hud.radio = null
        hud.changed()
      }
      if (r.left <= -0.15 && r.queue.length) {
        const [who, text] = r.queue.shift()!.line
        hud.radio = { id: hud.id++, who, text }
        r.left = (text.length < 6 ? 1.3 : 1.5) + text.length * 0.046
        r.idle = Math.max(r.idle, 22)
        sound.current?.talk()
        hud.changed()
      }
      if (run && !sim.docked && !sim.warned && !sim.dead && sim.y > 5 && (r.idle -= dt) < 0) {
        r.idle = 30 + Math.random() * 22
        const from = sim.gary === 'home' && Math.random() < 0.3 ? AFTER : RADIO[layerAt(sim.y)]
        const free = from.filter((l) => fits(l[1], talk) && !r.said.has(l[1]))
        if (!free.length) from.forEach((l) => r.said.delete(l[1]))
        else {
          const line = free[Math.floor(Math.random() * free.length)]
          r.said.add(line[1])
          r.queue.push({ line: [line[0], fill(line[1], talk)], own: false })
        }
      }
      if (sim.gary === 'aboard') {
        const l = layerAt(Math.max(0, sim.y))
        if (l < s.rode) {
          if (s.rode < 5) say(GARY.ride[l])
          s.rode = l
        }
      }
      if ((s.signLeft -= dt) <= 0) {
        const nextSign = s.signs.shift()
        if (nextSign) {
          hud.sign = { id: hud.id++, ...nextSign }
          s.signLeft = 3
          hud.changed()
        } else if (hud.sign) {
          hud.sign = null
          hud.changed()
        }
      }
      if (hud.banner && performance.now() > hud.banner.until) hud.banner = null
      if (s.ending && !r.queue.length && r.left < -0.5) {
        s.ending = 0
        hud.end = true
        hud.quiet = false
        hud.changed()
      }
      if (run && (s.saveIn -= dt) < 0) {
        s.saveIn = 6
        writeGame(part.id, sim.save())
      }
      if (++s.tick % 6 === 0) {
        if (run && !sim.docked) lookAround()
        const h = run ? hint() : null
        if (h?.text !== hud.hint?.text) hud.hint = h
        hud.changed()
      }
    }
    s.cpu += (performance.now() - t0 - s.cpu) * 0.03
  })
  useEffect(() => {
    // For pictures and checks: digs a small room somewhere and puts the machine in it.
    const warp = (x: number, y: number, room = 0) => {
      for (let j = y - room; j <= y; j++)
        for (let i = x - room; i <= x + room; i++) if (j >= 0 && sim.world.kind[i + j * W] !== 3) sim.world.clear(i, j)
      Object.assign(sim, { x: x + 0.5, y: y + 0.5, vx: 0, vy: 0, docked: false, dig: null })
      view.jump()
    }
    const shaft = (x: number) => {
      for (let y = 0; y < 259; y++) if (sim.world.kind[x + y * W] !== 3) sim.world.clear(x, y)
      for (let i = x; i < 32; i++) sim.world.clear(i, 258)
    }
    window.__stock = {
      sim,
      view,
      bot,
      warp,
      shaft,
      hud,
      composer,
      auto: false,
      max: () => {
        for (const u of UPGRADES) sim.levels[u.key] = 5
        sim.fuel = sim.tank
        sim.hull = sim.armour
      },
    }
    return () => void delete window.__stock
  }, [sim, view, bot, hud])
  useFrame(({ clock }) => {
    if (ready && playing && !hud.away && !hud.shop && !hud.quiet && !hud.end)
      view.live.draw(gl, sim.world.whereIs(sim.x, sim.y).copy, sim.x, sim.y, clock.elapsedTime, {
        x: size.width - LIVE.right - LIVE.w,
        y: size.height - LIVE.top - LIVE.h - 4,
        w: LIVE.w,
        h: LIVE.h + 4,
      })
    window.__arcade = {
      x: +sim.x.toFixed(2),
      y: +sim.y.toFixed(2),
      fuel: +sim.fuel.toFixed(1),
      cash: sim.cash,
      hold: sim.stowed,
      trips: sim.stats.trips,
      docked: sim.docked,
      gary: sim.gary,
      ms: +m.current.cpu.toFixed(2),
      dpr: gl.getPixelRatio(),
    }
  }, 2)
  if (!built) return null
  return (
    <EffectComposer ref={composer as never} scene={view.scene} multisampling={2} enabled={ready}>
      <Bloom mipmapBlur levels={5} intensity={0.7} luminanceThreshold={1.05} luminanceSmoothing={0.3} radius={0.7} />
      <ToneMapping mode={8} />
      <Vignette offset={0.3} darkness={0.5} />
    </EffectComposer>
  )
}
declare global {
  interface Window {
    __stock?: { auto: boolean } & Record<string, unknown>
  }
}

export default ({ part }: ModeProps) => {
  const [talk, setTalk] = useState<Talk | null>(null)
  const [fresh, setFresh] = useState(0)
  const [game, setGame] = useState<Game | null>(null)
  /** How far along it is, 0 to 1, and what is being done. */
  const [step, setStep] = useState<{ done: number; line: string }>({ done: 0, line: 'Clamping the bar' })
  const [failed, setFailed] = useState<string | null>(null)
  const onFail = useCallback((e: unknown) => setFailed(e instanceof Error ? e.message : String(e)), [])
  useEffect(() => {
    let on = true
    let stop = () => {}
    setGame(null)
    setFailed(null)
    setStep({ done: 0.05, line: `Cutting ${nameOfPart(part)} in five` })
    void (async () => {
      await breathe()
      if (!on) return
      setTalk(factsOf(part))
      await breathe()
      if (!on) return
      const saved = readGame(part.id)
      const saw = sawBar(
        part,
        saved?.world ?? null,
        () => on && setStep({ done: 0.35, line: 'Pouring five metals round it' }),
      )
      stop = saw.stop
      const { world, lines } = await saw.made
      if (on) setGame({ sim: new Sim(world, saved), lines, mm: world.copies[0].slice.mm, id: fresh })
    })().catch((e: unknown) => on && onFail(e))
    return () => {
      on = false
      stop()
    }
  }, [part, fresh])
  const onStep = useCallback(
    (done: number) => setStep({ done: done >= 1 ? 1 : 0.5 + done * 0.48, line: 'Polishing' }),
    [],
  )
  const hud = useMemo(() => new HudState(), [game])
  const [playing, setPlaying] = useState(() => new URLSearchParams(location.search).has('play'))
  const [sure, setSure] = useState(false)
  const act = useRef<StageProps['act']['current']>({ buy: () => {}, go: () => {}, music: () => {} })
  const line = useMemo(() => pick(TITLE_LINES), [game])
  const name = nameOfPart(part)
  const shown = !!game && step.done >= 1

  const start = useCallback(() => setPlaying(true), [])
  useEffect(() => {
    if (playing || !shown) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) {
        e.preventDefault()
        start()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [playing, shown, start])
  // A on a gamepad presses the big button of whatever card is up.
  useEffect(() => {
    let was = true
    const timer = window.setInterval(() => {
      const now = !!navigator.getGamepads?.().some((g) => g?.connected && g.buttons[0]?.pressed)
      if (now && !was) document.querySelector<HTMLButtonElement>('.stock .title .go, .stock .slab .go')?.click()
      was = now
    }, 40)
    return () => window.clearInterval(timer)
  }, [])
  if (!game || !talk || failed)
    return (
      <div className="stock">
        {failed ? (
          <div className="slab">
            <h2 className="ink">The saw stopped</h2>
            <p>{failed}</p>
          </div>
        ) : (
          <Loading title="Bar Stock" icon="drill-bit" color="#eab308" {...step} />
        )}
      </div>
    )
  const { sim, mm } = game
  const old = sim.stats.trips > 0 || sim.world.kept || sim.world.carried
  return (
    <div className="stock">
      <Canvas
        dpr={sharpness('stock')}
        gl={{ antialias: false, powerPreference: 'high-performance' }}
        camera={{ fov: 34, near: 1, far: 500 }}
      >
        <Stage
          key={game.id}
          part={part}
          game={game}
          hud={hud}
          playing={playing}
          talk={talk}
          onStep={onStep}
          onFail={onFail}
          act={act}
        />
        {shown && <Pace hud={hud} playing={playing} />}
      </Canvas>
      {!shown && <Loading title="Bar Stock" icon="drill-bit" color="#eab308" {...step} />}
      {shown && (
        <Screen
          key={game.id}
          hud={hud}
          game={game}
          name={name}
          playing={playing}
          act={act}
          onEnd={() => {
            hud.end = false
            hud.changed()
          }}
          onLeave={() => {
            hud.paused = false
            setPlaying(false)
          }}
        />
      )}
      {shown && !playing && (
        <div className="title">
          <h1 className="ink">Bar Stock</h1>
          <p>{line}</p>
          <p className="so">
            {old
              ? `${money(sim.cash)} in the till, ${sim.stats.trips} trip${sim.stats.trips === 1 ? '' : 's'}, deepest ${(sim.stats.deepest * mm).toFixed(1)} mm, ${sim.clean.length} of ${sim.world.copies.length} parts clean`
              : `${name}: five of them in this bar. Dig them out.`}
          </p>
          <div className="row">
            <button className="go" onClick={start}>
              {old ? 'Carry on' : 'Dig'}
            </button>
            {old && (
              <button
                className={sure ? 'sure' : ''}
                onClick={() => {
                  if (!sure) return setSure(true)
                  forgetGame(part.id)
                  setSure(false)
                  setFresh((n) => n + 1)
                }}
              >
                {sure ? 'Really? Everything goes back in the hole' : 'Start again'}
              </button>
            )}
          </div>
          <Keys />
        </div>
      )}
    </div>
  )
}
