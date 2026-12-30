import { must, or } from '../../core/must'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type Camera, PerspectiveCamera } from 'three'
import type { ModeProps } from '..'
import { useKeys } from '../../core/input'
import { breathe, Loading } from '../../core/Loading'
import { thumbs } from '../../core/thumbs'
import { TOUCH } from '../../core/Touch'
import { sharpness, Soft } from '../../core/Steady'
import { factsOf, fill, fits, pick, type Talk } from '../../core/shoptalk'
import { StockAudio } from './audio'
import { Bot } from './bot'
import { FINDS } from './finds'
import { HudState, LIVE, money, offers, type Sold, shopOrder } from './hud'
import { nameOfPart } from './parts'
import { PICTURES } from './pictures'
import { COOLANT, GOODS, HOT, LAYERS, layerAt, RUBBLE, TAP, UPGRADES, W } from './rules'
import { forgetGame, readGame, writeGame } from './save'
import { sawBar } from './saw'
import { StockScene } from './scene'
import { type Act, type Game, Keys, Pace, Screen } from './screens'
import { type Input, Sim, type SimEvent } from './sim'
import './stock.css'
import {
  AFTER,
  ALL_CLEAN,
  ARRIVE,
  BOX,
  CLEANED,
  GARY,
  HAZARDS,
  type Line,
  NOTES,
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
  const p = navigator.getGamepads().find((g) => g?.connected)
  if (!p) {
    return null
  }
  const b = (i: number) => !!p.buttons[i]?.pressed
  const x = b(14) ? -1 : b(15) ? 1 : Math.abs(p.axes[0]!) > 0.25 ? p.axes[0]! : 0
  return {
    x,
    up: b(0) || b(7) || b(12) ? Math.max(p.buttons[7]?.value ?? 0, b(0) || b(12) ? 1 : 0) : p.axes[1]! < -0.5 ? 1 : 0,
    down: b(13) || p.axes[1]! > 0.5,
    buy: b(2),
    can: b(3),
    charge: b(1),
    g28: b(4),
    look: b(5),
    pause: b(9),
  }
}

/** The camera the canvas made. It is always a perspective one here. */
const perspective = (camera: Camera) => must(camera instanceof PerspectiveCamera ? camera : null, 'perspective camera')
/** Lines said together, or one. */
const many = (lines: Line | Array<Line>): lines is Array<Line> => Array.isArray(lines[0])

type PadName = 'buy' | 'can' | 'charge' | 'g28' | 'pause' | 'down'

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
  'use no memo' // reads the live game while drawing
  const { gl, camera, size } = useThree()
  /** Built, and then ready to be looked at. */
  const [built, setBuilt] = useState(false)
  const [ready, setReady] = useState(false)
  const composer = useRef<ComponentRef<typeof EffectComposer>>(null)
  const keys = useKeys()
  const { sim } = game
  const view = useMemo(() => new StockScene(gl, sim, part, game.lines), [gl, sim, part, game.lines])
  const bot = useMemo(() => new Bot(sim), [sim])
  const sound = useRef<StockAudio | null>(null)
  /** `queue` is the voice that speaks over the screen, only for Gary. `later` waits for the surface or a quiet minute. */
  const radio = useRef({
    queue: new Array<Line>(),
    left: 0,
    later: new Array<{ who?: Line[0]; text: string }>(),
    gap: 6,
    calm: 20,
    said: new Set<string>(),
  })
  const m = useRef({
    freeze: 0,
    frames: 0,
    show: 0,
    tick: 0,
    saveIn: 6,
    give: 0,
    cpu: 0,
    padWas: new Map<PadName, boolean>(),
    did: { drove: false, dug: false, flew: false },
    ending: 0,
    rode: -1,
    floor: 0,
  })

  useEffect(() => {
    view.intro = playing ? 1 : 0
    void view
      .build(perspective(camera), onStep)
      .then(() => {
        if (!view.gone()) {
          view.jump()
          setBuilt(true)
        }
      })
      .catch(onFail)
    return () => view.dispose()
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- builds once per scene; the camera, `playing` and the callbacks are read as it starts
  }, [view])
  useEffect(() => {
    if (built) {
      void Promise.all([view.warm(composer.current?.passes ?? []), thumbs('stock', PICTURES).catch(() => {})])
        .then(() => {
          if (!view.gone()) {
            setReady(true)
          }
        })
        .catch(onFail)
    }
  }, [built, view, onFail])
  useEffect(() => {
    if (!playing || !ready) {
      return
    }
    keys.clear()
    const a = new StockAudio()
    sound.current = a
    if (view.intro < 1) {
      a.saw()
    }
    return () => {
      a.dispose()
      sound.current = null
    }
  }, [playing, ready, view, keys])
  // Closing the page at any moment loses nothing.
  useEffect(() => {
    if (!playing) {
      return
    }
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

  /** Gary and the people at the end: a voice over the screen, one line after the other. */
  const tell = (lines: Line | Array<Line>, now = false, words: Record<string, string> = {}) => {
    const r = radio.current
    const all = many(lines) ? lines : [lines]
    if (now) {
      r.left = Math.min(r.left, 0.2)
    }
    for (const [who, text] of all) {
      r.queue.push([who, fill(text, { ...talk, ...words })])
    }
  }
  /** A notice, the first time only. */
  const once = (key: string, text: string, tone: 'plain' | 'good' | 'bad' = 'plain') => {
    if (sim.told.includes(key)) {
      return false
    }
    sim.told.push(key)
    hud.say(text, { tone, rank: 2 })
    return true
  }
  /** A joke for the radio: it waits for the surface, or for 20 quiet seconds. */
  const later = (lines: Line | Array<Line> | string) => {
    if (typeof lines === 'string') {
      return void radio.current.later.push({ text: lines })
    }
    const all = many(lines) ? lines : [lines]
    for (const [who, text] of all) {
      radio.current.later.push({ who, text: fill(text, talk) })
    }
  }
  const pop = (x: number, y: number, text: string, color: string, big = false) => {
    const at = view.toScreen(perspective(camera), x, y, size)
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
  /** The shop's list, fixed for the visit, with the best thing to buy under the cursor. */
  const openShop = (sold: Sold | null) => {
    const rows = offers(sim.levels, sim.items)
    const order = shopOrder(rows, sim.cash)
    const up = order.filter((i) => rows[i]!.price !== null && !rows[i]!.item)
    const can = up
      .filter((i) => must(rows[i]!.price, 'price') <= sim.cash)
      .sort((a, b) => must(rows[b]!.price, 'price') - must(rows[a]!.price, 'price'))[0]
    const best =
      can ?? [...up].sort((a, b) => must(rows[a]!.price, 'price') - must(rows[b]!.price, 'price'))[0] ?? order[0]!
    hud.shop = { pick: order.indexOf(best), order, sold, note: '' }
    hud.learned('shop')
  }

  const buy = (i: number) => {
    if (!hud.shop) {
      return
    }
    hud.shop.pick = i
    const o = offers(sim.levels, sim.items)[hud.shop.order[i]!]!
    const ok = o.item ? sim.buyItem(o.key) : sim.buy(o.key)
    if (!ok) {
      sound.current?.no()
      hud.shop.note =
        o.price === null
          ? o.item
            ? 'No room for more.'
            : 'That is the last one there is.'
          : `${money(o.price - sim.cash)} short.`
    } else {
      hud.shop.note = o.item ? 'In the door pocket.' : pick(SOLD[o.key])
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
    // Anything that happens is not a quiet moment.
    if (e.type !== 'bite' && e.type !== 'tile' && e.type !== 'through') {
      radio.current.calm = 20
    }
    switch (e.type) {
      case 'through':
        m.current.freeze = 0.03
        break
      case 'boom':
        m.current.freeze = 0.05
        break
      case 'got':
        if (e.code >= FIND) {
          const f = FINDS[e.code - FIND]!
          pop(e.x, e.y - 0.4, `${f.name} +${money(f.value)}`, '#ff9ad8')
          later(`${f.name}: ${f.line}`)
          once('find', NOTES.find)
        } else {
          pop(e.x, e.y - 0.4, `+${money(GOODS[e.code - 1]!.value)}`, GOODS[e.code - 1]!.color)
        }
        break
      case 'full':
        once('full', NOTES.full, 'bad')
        break
      case 'box':
        pop(e.x, e.y - 0.5, `+${money(e.cash)}`, '#ffd34d', true)
        if (!sim.told.includes('box')) {
          sim.told.push('box')
          later(BOX)
        }
        break
      case 'clank':
        if (e.what === 'part') {
          once('part', NOTES.part)
        } else if (e.what === 'tough') {
          if (!once('tough', NOTES.tough)) {
            pop(e.x, e.y - 0.4, 'Too hard for this drill', '#ffb457')
          }
        }
        break
      case 'hurt':
        if (e.amount > 7) {
          pop(sim.x, sim.y - 0.6, `−${Math.round(e.amount)}`, '#ff5a6e')
        }
        break
      case 'warn':
        // The fuel gauge does the warning; this is only for the first time.
        hud.ask('home')
        break
      case 'place': {
        const p = sim.world.places[e.index]!
        const top = Math.min(...p.tiles.map((t) => Math.floor(t / W)))
        hud.tag = {
          id: hud.id++,
          name: p.name,
          fact: p.fact,
          x: p.x,
          y: top - 0.5,
          sx: -999,
          sy: -999,
          until: performance.now() + 3500,
        }
        break
      }
      case 'layer':
        hud.say(`${LAYERS[e.index]!.name}, ${(LAYERS[e.index]!.top * game.mm).toFixed(1)} mm down`, { life: 2000 })
        later(ARRIVE[e.index]!)
        break
      case 'bare':
        once('bare', NOTES.bare)
        break
      case 'clean':
        hud.say(`Part ${sim.clean.length} of ${sim.world.copies.length} clean, +${money(e.cash)}`, {
          tone: 'good',
          rank: 3,
        })
        later(CLEANED[e.copy]!)
        if (sim.clean.length === sim.world.copies.length) {
          later(ALL_CLEAN)
        }
        m.current.show = 5.2
        view.tour = e.copy
        view.whole = true
        view.shine()
        writeGame(part.id, sim.save())
        break
      case 'dock': {
        view.parts.stock(sim.clean, true)
        openShop({ rows: e.sold, cash: e.cash, fuel: e.fuel, repair: e.repair, fee: 0, lost: 0, towed: false })
        hud.learned('home')
        if (sim.gary !== 'home' || m.current.ending === 0) {
          const [who, text] = pick(e.cash !== 0 ? (sim.gary === 'home' && Math.random() < 0.6 ? AFTER : SHOP) : POOR)
          must(hud.shop, 'shop').note = `${who}: ${fill(text, talk)}`
        }
        writeGame(part.id, sim.save())
        break
      }
      case 'undock':
        hud.shop = null
        writeGame(part.id, sim.save())
        break
      case 'dead':
        hud.say(e.why === 'fuel' ? 'Out of fuel. Ron is on his way.' : 'Wrecked. Ron is on his way.', {
          tone: 'bad',
          rank: 4,
          life: 3000,
        })
        break
      case 'towed': {
        openShop({ rows: [], cash: 0, fuel: 0, repair: 0, fee: e.fee, lost: e.lost, towed: true })
        hud.clear()
        const [who, text] = e.gary ? GARY.lost[0]! : pick(TOWED[e.why])
        must(hud.shop, 'shop').note = `${who}: ${fill(text, talk)}`
        writeGame(part.id, sim.save())
        break
      }
      case 'used':
        if (e.key === 'can') {
          pop(e.x, e.y - 0.6, 'Half a tank', '#c6ff6b', true)
        }
        break
      case 'gary':
        if (e.what === 'meet' && !sim.told.includes('gary')) {
          sim.told.push('gary')
          tell(GARY.meet, true)
        } else if (e.what === 'heavy') {
          tell(GARY.heavy)
        } else if (e.what === 'far') {
          if (Number.isFinite(e.need)) {
            tell(GARY.far, false, { need: (e.need ?? 0).toFixed(0), have: sim.fuel.toFixed(0) })
          }
        } else if (e.what === 'aboard') {
          tell(GARY.aboard, true)
          m.current.rode = 5
          hud.say('Gary aboard: heavy, one tank', { tone: 'good', rank: 3 })
        } else if (e.what === 'home') {
          hud.shop = null
          radio.current.queue = []
          tell(GARY.home, true)
          m.current.ending = 1
          hud.quiet = true
        }
        break
      // The sound and the picture take care of these; the voice and the notices have nothing to say.
      case 'back':
      case 'bite':
      case 'bump':
      case 'burst':
      case 'buy':
      case 'crash':
      case 'item':
      case 'land':
      case 'rock':
      case 'shake':
      case 'shelf':
      case 'tile':
        break
    }
  }

  /** The first minute, by doing: one hint at a time, each until it is done. */
  const tips = () => {
    const { did } = m.current
    if (sim.dead || hud.shop) {
      return
    }
    if (sim.stats.trips > 0) {
      if (sim.docked) {
        hud.ask('shop')
      }
      return
    }
    if (!did.drove) {
      if (Math.abs(sim.x - PAD - 0.5) > PAD_HALF + 0.75 && sim.grounded) {
        did.drove = true
        hud.learned('drive')
      } else {
        hud.ask('drive')
        return
      }
    }
    if (!did.dug) {
      if (sim.trip.dug >= 2) {
        did.dug = true
        hud.learned('drill')
      } else {
        hud.ask('drill')
        return
      }
    }
    if (!did.flew) {
      if (sim.thrust > 0.6) {
        m.current.floor += 1 / 60
      }
      if (m.current.floor > 0.7) {
        did.flew = true
        hud.learned('fly')
      } else if (sim.trip.dug >= 7 || sim.stowed >= 3) {
        hud.ask('fly')
      }
    }
  }
  const lookAround = () => {
    // Say what a hazard is when the lamp first finds one, not when it bites.
    const { world } = sim
    const r = Math.min(5, sim.light)
    for (let y = Math.floor(sim.y - r); y <= sim.y + r; y++) {
      for (let x = Math.floor(sim.x - r); x <= sim.x + r; x++) {
        const k = world.at(x, y)
        if (k < TAP || Math.hypot(x + 0.5 - sim.x, y + 0.5 - sim.y) > r) {
          continue
        }
        const key = k === COOLANT ? 'coolant' : k === HOT ? 'hot' : k === RUBBLE ? 'rubble' : 'tap'
        once(key, HAZARDS[key], 'bad')
      }
    }
  }

  /** A line for the radio from this layer's pool, one that has not been said yet. */
  const joke = (up: boolean) => {
    const r = radio.current
    const from = sim.gary === 'home' && Math.random() < 0.3 ? AFTER : RADIO[up ? 0 : layerAt(sim.y)]!
    const free = from.filter((l) => fits(l[1], talk) && !r.said.has(l[1]))
    if (free.length === 0) {
      from.forEach((l) => r.said.delete(l[1]))
      return null
    }
    const [who, text] = free[Math.floor(Math.random() * free.length)]!
    r.said.add(text)
    return { who, text: fill(text, talk) }
  }

  useFrame((_, delta) => {
    const t0 = performance.now()
    const s = m.current
    const dt = Math.min(delta, 0.05)
    if (!ready) {
      return
    }
    // The curtain goes up once the picture has settled.
    if (++s.frames === 5) {
      onStep(1)
    }
    const p = readGamepad()
    // A button counts once per press.
    const press = (name: PadName) => {
      const on = p?.[name] ?? false
      const was = s.padWas.get(name) ?? false
      s.padWas.set(name, on)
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
    const pause = hit('KeyP') || pPause || hud.toggled
    hud.toggled = false
    const confirm = hit('Enter', 'KeyE', 'NumpadEnter') || pBuy
    const next = hit('ArrowDown', 'KeyS') || pDown
    const digits = Array.from({ length: 9 }, (_, i) => hit(`Digit${i + 1}`))
    if (hit('KeyM')) {
      sound.current?.toggleMusic()
    }
    const input: Input = {
      x: or(keys.x(), or(p?.x, 0)),
      up: keys.down('KeyW', 'ArrowUp', 'Space') ? 1 : (p?.up ?? 0),
      down: keys.down('KeyS', 'ArrowDown') || !!p?.down,
      can: hit('KeyF') || pCan,
      charge: hit('KeyC') || pCharge,
      g28: hit('KeyG') || pHome,
    }
    let run = playing
    // The first cut on the way in, and the same thing backwards on the way out.
    const quick = input.x !== 0 || input.up !== 0 || input.down || confirm ? 3 : 1
    view.intro = Math.max(0, Math.min(1, view.intro + (playing ? (dt * quick) / 2.9 : -dt / 1.6)))
    if (playing && view.intro < 1) {
      run = false
    } else if (playing) {
      if (pause && !hud.end) {
        hud.paused = !hud.paused
        hud.changed()
        if (hud.paused) {
          writeGame(part.id, sim.save())
        }
      } else if (confirm && (hud.paused || hud.end)) {
        hud.paused = hud.end = false
        keys.clear()
        hud.changed()
      }
      run = !hud.paused && !hud.end && s.ending === 0
      // Holding V, or a part that has just come clean: a step back to see all of it.
      s.show = Math.max(0, s.show - dt)
      const look = run && (keys.down('KeyV') || !!p?.look)
      view.tour = s.show > 0.9 ? sim.clean[sim.clean.length - 1]! : look ? sim.world.whereIs(sim.x, sim.y).copy : null
      if (look) {
        view.whole = false
      }
      if (s.show > 0 || look) {
        run = false
      }
      if (run) {
        if (hud.shop && sim.docked) {
          input.down = false
          if (next) {
            hud.shop.pick = (hud.shop.pick + 1) % 9
            hud.shop.note = ''
            sound.current?.tick()
            hud.changed()
          }
          if (confirm) {
            buy(hud.shop.pick)
          }
          digits.forEach((on, i) => on && buy(i))
          if (input.x !== 0 || input.up !== 0) {
            hud.shop = null
            hud.changed()
          }
        } else if (sim.docked) {
          if (confirm && sim.stats.trips !== 0) {
            openShop(null)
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
    if (hud.shop && !sim.docked) {
      hud.shop = null
    }
    // What is still on a clean part comes off while everybody watches.
    if (s.show > 0 && sim.peel.length !== 0) {
      for (let i = 0; i < Math.round(dt * 120); i++) {
        sim.step(dt, input)
      }
    }
    if (run && (s.freeze -= dt) <= 0) {
      const n = Math.max(1, Math.round(dt * 120))
      for (let i = 0; i < n; i++) {
        sim.step(dt / n, auto ? bot.act(dt / n) : input)
        input.can = input.charge = input.g28 = false
      }
    }
    if (sim.events.length !== 0) {
      const list = [...sim.events]
      sim.events.length = 0
      for (const e of list) {
        view.handle(e)
        if (playing) {
          hear(e)
        }
      }
      hud.changed()
    }
    // Near him the camera leans in.
    const g = sim.world.gary
    const chat = sim.gary === 'down' && playing && sim.garyWait > 0 && Math.hypot(sim.x - g.x, sim.y - g.y) < 3
    if (playing) {
      view.watch =
        s.ending !== 0
          ? { x: PAD + 5.6, y: 1.2, dist: 11.5 }
          : chat
            ? { x: (sim.x + g.x) / 2 + 0.6, y: -g.y + 1.1, dist: 10 }
            : hud.shop
              ? { x: PAD - 3.2, y: -0.4, dist: 18.5 }
              : null
    }
    view.update(perspective(camera), hud.paused || hud.end ? 0.0001 : dt)
    const looking = view.tour !== null
    const away = view.intro < 1 || looking
    if (away !== hud.away || looking !== hud.look) {
      hud.away = away
      hud.look = looking
      hud.changed()
    }
    // A name over a place follows the world until it has been there long enough.
    if (hud.tag) {
      const at = view.toScreen(perspective(camera), hud.tag.x, hud.tag.y, size)
      hud.tag.sx = Math.max(90, Math.min(size.width - 90, at.x))
      hud.tag.sy = Math.max(120, Math.min(size.height - 60, at.y))
      if (performance.now() > hud.tag.until) {
        hud.tag = null
        hud.changed()
      }
    }
    sound.current?.update(sim, !run)

    if (playing && !hud.paused) {
      // Gary and the end: one voice at a time, over the screen.
      const r = radio.current
      r.left -= dt
      if (r.left <= 0 && hud.radio) {
        hud.radio = null
        hud.changed()
      }
      if (r.left <= -0.15 && r.queue.length !== 0) {
        const [who, text] = must(r.queue.shift())
        hud.radio = { id: hud.id++, who, text }
        r.left = (text.length < 6 ? 1.3 : 1.5) + text.length * 0.046
        sound.current?.talk()
        hud.changed()
      }
      // The jokes: at the surface, or when nothing has happened for 20 seconds, and never over anything else.
      if (run && !hud.shop && !hud.radio && r.queue.length === 0 && !sim.dead && !sim.warned && !sim.docked) {
        r.gap -= dt
        r.calm -= dt
        const up = sim.y < 0.5
        if (r.gap <= 0 && (up || r.calm <= 0)) {
          const next = r.later.shift() ?? joke(up)
          if (next) {
            const text = next.who ? `${next.who}: ${next.text}` : next.text
            hud.say(text, { rank: 0, life: Math.min(6500, 2500 + text.length * 55) })
            sound.current?.talk()
            r.gap = 16 + Math.random() * 14
            r.calm = 20
          }
        }
      }
      if (sim.gary === 'aboard') {
        const l = layerAt(Math.max(0, sim.y))
        if (l < s.rode) {
          if (s.rode < 5) {
            tell(GARY.ride[l]!)
          }
          s.rode = l
        }
      }
      if (s.ending !== 0 && r.queue.length === 0 && r.left < -0.5) {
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
        if (run && !sim.docked) {
          lookAround()
        }
        if (run) {
          tips()
        }
        hud.changed()
      }
    }
    s.cpu += (performance.now() - t0 - s.cpu) * 0.03
  })
  useEffect(() => {
    // For pictures and checks: digs a small room somewhere and puts the machine in it.
    const warp = (x: number, y: number, room = 0) => {
      for (let j = y - room; j <= y; j++) {
        for (let i = x - room; i <= x + room; i++) {
          if (j >= 0 && sim.world.kind[i + j * W] !== 3) {
            sim.world.clear(i, j)
          }
        }
      }
      Object.assign(sim, { x: x + 0.5, y: y + 0.5, vx: 0, vy: 0, docked: false, dig: null })
      view.jump()
    }
    const shaft = (x: number) => {
      for (let y = 0; y < 259; y++) {
        if (sim.world.kind[x + y * W] !== 3) {
          sim.world.clear(x, y)
        }
      }
      for (let i = x; i < 32; i++) {
        sim.world.clear(i, 258)
      }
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
        for (const u of UPGRADES) {
          sim.levels[u.key] = 5
        }
        sim.fuel = sim.tank
        sim.hull = sim.armour
      },
    }
    return () => {
      delete window.__stock
    }
  }, [sim, view, bot, hud])
  useFrame(({ clock }) => {
    if (ready && playing && !hud.away && !hud.shop && !hud.quiet && !hud.end) {
      // On a phone the picture goes where the style sheet put the hole.
      const hole = TOUCH ? document.querySelector('.stock .where > i')?.getBoundingClientRect() : undefined
      const box = hole
        ? { x: hole.left - 3, y: size.height - hole.top - hole.height - 1, w: hole.width + 6, h: hole.height + 4 }
        : {
            x: size.width - LIVE.right - LIVE.w,
            y: size.height - LIVE.top - LIVE.h - 4,
            w: LIVE.w,
            h: LIVE.h + 4,
          }
      view.live.draw(gl, sim.world.whereIs(sim.x, sim.y).copy, sim.x, sim.y, clock.elapsedTime, box)
    }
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
  if (!built) {
    return null
  }
  return (
    <>
      {ready && playing && <Soft scene={view.scene} />}
      <EffectComposer ref={composer} scene={view.scene} multisampling={2} enabled={ready}>
        <Bloom mipmapBlur levels={5} intensity={0.7} luminanceThreshold={1.05} luminanceSmoothing={0.3} radius={0.7} />
        <ToneMapping mode={8} />
        <Vignette offset={0.3} darkness={0.5} />
      </EffectComposer>
    </>
  )
}
declare global {
  interface Window {
    __stock?: { auto: boolean } & Record<string, unknown>
  }
}

export default ({ part }: ModeProps) => {
  'use no memo' // reads the live game while drawing
  const [talk, setTalk] = useState<Talk | null>(null)
  const [fresh, setFresh] = useState(0)
  const [game, setGame] = useState<Game | null>(null)
  /** How far along it is, 0 to 1, and what is being done. */
  const [step, setStep] = useState<{ done: number; line: string }>({ done: 0, line: 'Clamping the bar' })
  const [failed, setFailed] = useState<string | null>(null)
  const onFail = useCallback((e: unknown) => setFailed(e instanceof Error ? e.message : String(e)), [])
  useEffect(() => {
    const life = new AbortController()
    const over = () => life.signal.aborted
    let stop = () => {}
    setGame(null)
    setFailed(null)
    setStep({ done: 0.05, line: `Cutting ${nameOfPart(part)} in five` })
    void (async () => {
      await breathe()
      if (over()) {
        return
      }
      setTalk(factsOf(part))
      await breathe()
      if (over()) {
        return
      }
      const saved = readGame(part.id)
      const saw = sawBar(
        part,
        saved?.world ?? null,
        () => !over() && setStep({ done: 0.35, line: 'Pouring five metals round it' }),
      )
      stop = saw.stop
      const { world, lines } = await saw.made
      if (!over()) {
        setGame({ sim: new Sim(world, saved), lines, mm: world.copies[0]!.slice.mm, id: fresh })
      }
    })().catch((e: unknown) => !over() && onFail(e))
    return () => {
      life.abort()
      stop()
    }
  }, [part, fresh, onFail])
  const onStep = useCallback(
    (done: number) => setStep({ done: done >= 1 ? 1 : 0.5 + done * 0.48, line: 'Polishing' }),
    [],
  )
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- a new HUD for every new game
  const hud = useMemo(() => new HudState(), [game])
  const [playing, setPlaying] = useState(() => new URLSearchParams(location.search).has('play'))
  const act = useRef<StageProps['act']['current']>({ buy: () => {}, go: () => {}, music: () => {} })
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- a new line for every new game
  const line = useMemo(() => pick(TITLE_LINES), [game])
  const name = nameOfPart(part)
  const shown = !!game && step.done >= 1

  const start = useCallback(() => setPlaying(true), [])
  useEffect(() => {
    if (playing || !shown) {
      return
    }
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
      const now = navigator.getGamepads().some((g) => g?.connected && g.buttons[0]?.pressed)
      if (now && !was) {
        document.querySelector<HTMLButtonElement>('.stock .title .go, .stock .slab .go')?.click()
      }
      was = now
    }, 40)
    return () => window.clearInterval(timer)
  }, [])
  if (!game || !talk || failed) {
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
  }
  const { sim, mm } = game
  const old = sim.stats.trips > 0 || sim.world.kept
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
          onRestart={() => {
            forgetGame(part.id)
            setFresh((n) => n + 1)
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
            <button type="button" className="go" onClick={start}>
              {old ? 'Carry on' : 'Dig'}
            </button>
          </div>
          <Keys />
        </div>
      )}
    </div>
  )
}
