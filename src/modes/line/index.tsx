import { keysOf, must } from '../../core/must'
import type { OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PerspectiveCamera } from 'three'
import type { ModeProps } from '..'
import { Loading } from '../../core/Loading'
import { useHint, useNotice } from '../../core/notice'
import { sharpness, Steady } from '../../core/Steady'
import { TOUCH } from '../../core/Touch'
import { LineAudio } from './audio'
import type { Director } from './director'
import { Hud, Keys, money, Shelf, Stars, useTick } from './hud'
import { type Level, LEVELS } from './base'
import { ahead, alienPicture, armPicture, mapPicture } from './pictures'
import type { Look } from './post'
import { prepare } from './prepare'
import { bestOf, forget, left, type Progress, read, starsFor, write } from './save'
import { AIMS, type Alien, type Arm, type Event, type Perk } from './sim'
import { type AlienId, ARMS, type ArmId, KINDS, STATS, type Tier, WAVES, waveOf } from './tables'
import * as W from './words'
import type { World } from './world'
import type { Table } from './stage'
import { MOST, Stage, keysDown, route } from './stage'
import './line.css'

/* Last Line: loads a part, shows its maps and runs a game on the one that is chosen. */

const url = new URLSearchParams(location.search)

declare global {
  /** For the scripts that look at it; only in development. */
  interface Window {
    __line?: {
      world: World
      camera: PerspectiveCamera
      controls: ComponentRef<typeof OrbitControls>
      director: Director
      look: Look
    }
  }
}

/** How long the dealer's bubble stays. */
const SAY = 4000
const HINTS: Record<string, string> = TOUCH
  ? {
      buy: 'Buy a weapon: tap one down here.',
      spot: 'Tap a spot near the road, then Place.',
      go: 'Tap Start wave.',
      pick: 'Tap a weapon to upgrade it.',
      flip: 'Some are out of sight. Tap the arrows.',
      boss: 'Boss: tap a weapon, then its target.',
    }
  : {
      buy: 'Buy a weapon: click one down here.',
      spot: 'Click a spot near the road.',
      go: 'Space: start the wave.',
      pick: 'Click a weapon to upgrade it.',
      flip: 'Some are out of sight. F: other side.',
      boss: 'Boss: click a weapon, then C to aim at the toughest.',
    }

export default function Line({ part }: ModeProps) {
  'use no memo' // reads the live game (`table`, `world`) while drawing
  const [table] = useState<Table>(() => ({ ready: null, world: null, flip: () => {}, home: () => {}, visit: () => {} }))
  /** 0..1 while it gets ready: first the maps, then the world. */
  const [done, setDone] = useState(0)
  /** Whether the maps are drawn; the map somebody chose; and the one on screen. */
  const [mapped, setMapped] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const [title, setTitle] = useState(!url.has('go'))
  const [progress, setProgress] = useState<Progress>(read)
  const [level, setLevel] = useState<Level>(() => LEVELS.find((l) => l === url.get('map')) ?? progress.level)
  const [shown, setShown] = useState<Level | null>(null)
  const [ended, setEnded] = useState<{
    won: boolean
    stars: number
    wave: number
    lives: number
    earned: number
    line: string
  } | null>(null)
  const [speech, setSpeech] = useState<{ text: string; id: number; mood: string } | null>(null)
  const [chatter, setChatter] = useState('')
  const [sure, setSure] = useState(false)
  const [banner, setBanner] = useState<{ id: number; kinds: Array<AlienId> } | null>(null)
  const [run, setRun] = useState(0)
  const strip = useRef<HTMLCanvasElement>(null)
  const tag = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLElement>(null)
  const says = useRef<HTMLDivElement>(null)
  const chat = useRef<{ id: number; el: HTMLDivElement | null }>({ id: -1, el: null })
  const sound = useRef<LineAudio | null>(null)
  const [music, setMusic] = useState(() => localStorage.getItem('arcade.line.music') !== '0')
  const toggleMusic = useCallback(() => {
    const on = sound.current?.toggleMusic()
    if (on !== undefined) {
      setMusic(on)
    }
  }, [])
  /** The wave from which the dealer may speak again: every second wave at most. */
  const talk = useRef({ next: 0, last: '', met: new Set<AlienId>(), chatAt: 0, danger: 0 })
  const { notice, say: tell, clear: untell } = useNotice()
  const { hint, ask, learned } = useHint('line')
  useTick(110)
  const world = shown ? table.world : null

  const fail = useCallback((e: unknown) => {
    console.error(e)
    setFailed(String(e instanceof Error ? e.message : e))
  }, [])
  const build = useCallback((k: number) => setDone(0.5 + k * 0.5), [])
  useEffect(() => {
    let gone = false
    prepare(part, level, (k) => !gone && setDone(k * 0.5)).then(
      (ready) => {
        if (gone) {
          return
        }
        table.ready = ready
        ready.playing = false
        // Bots are still finding out how strong the aliens may be.
        ready.tell = (m) => {
          const w = table.world
          if (w?.route.level === m.level) {
            w.kind = w.sim.kind = m.kind
          }
        }
        setLevel((l) => (ready.maps.some((m) => m.level === l) ? l : 'medium'))
        setMapped(true)
      },
      (e: unknown) => {
        if (!gone) {
          fail(e)
        }
      },
    )
    return () => {
      gone = true
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- a new level must not prepare the part again
  }, [part, table, fail])
  useEffect(() => {
    if (table.ready) {
      table.ready.playing = !title
    }
  }, [title, table, mapped])
  // The pictures on the cards, before anybody looks for them: the maps first.
  useEffect(() => {
    if (!mapped) {
      return
    }
    for (const m of must(table.ready, 'ready').maps) {
      mapPicture(part, m)
    }
    ahead(() => {
      for (const t of [0, 1, 2, 3, 4, 5] as const) {
        for (const id of ARMS) {
          armPicture(id, t)
        }
      }
      for (const k of keysOf(KINDS)) {
        alienPicture(k)
      }
    })
  }, [mapped, table, part])

  /** The dealer, from his stand: between waves, and not every wave. What you ask him for is always answered. */
  const speak = useCallback(
    (text: string, mood = 'talk', asked = false) => {
      if (!world) {
        return
      }
      const t = talk.current
      if (!asked && (world.sim.busy || world.sim.wave < t.next)) {
        return
      }
      if (!asked) {
        t.next = world.sim.wave + 2
      }
      t.last = text
      setSpeech({ text, id: performance.now(), mood })
      sound.current?.mumble(Math.round(text.length / 7))
      world.van.talk = SAY / 1000 - 0.8
      if (mood === 'sulk') {
        world.van.sulk = 3
      }
      if (mood === 'joy') {
        world.van.joy = 1.6
      }
    },
    [world],
  )
  useEffect(() => {
    if (!speech) {
      return
    }
    const t = window.setTimeout(() => setSpeech(null), SAY)
    return () => window.clearTimeout(t)
  }, [speech])

  const mutter = useCallback((id: number, kind: keyof typeof W.CHATTER, sure = false) => {
    const now = performance.now()
    if (now < talk.current.chatAt || (!sure && Math.random() < 0.6)) {
      return
    }
    talk.current.chatAt = now + 4600 + Math.random() * 3000
    chat.current.id = id
    setChatter(W.pick(W.CHATTER[kind]))
    window.setTimeout(() => chat.current.id === id && setChatter(''), 2300)
  }, [])

  const flown = useRef(0)
  /** What a kill is worth, a number that comes off the alien and flies to the money. */
  const flyCash = useCallback(
    (a: Alien) => {
      if (!world) {
        return
      }
      const now = performance.now()
      const big = a.k.cash >= 14
      if (now - flown.current < (big ? 50 : 130) || (!big && world.speed > 1 && Math.random() < 0.55)) {
        return
      }
      const at = world.crowd.at.get(a.id)
      const host = document.querySelector<HTMLElement>('.line')
      const target = document.querySelector<HTMLElement>('.line .counts .cash')
      if (!at || !host || !target || host.querySelectorAll('.fly').length > 12) {
        return
      }
      if (!world.eye) {
        return
      }
      const v = at.mid.clone().project(world.eye)
      if (Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) {
        return
      }
      flown.current = now
      const h = host.getBoundingClientRect()
      const t = target.getBoundingClientRect()
      const x = (v.x * 0.5 + 0.5) * h.width
      const y = (-v.y * 0.5 + 0.5) * h.height
      const el = document.createElement('span')
      el.className = 'fly'
      el.textContent = `+${a.k.cash}`
      el.style.cssText = `left:${x}px;top:${y}px;font-size:${a.k.boss ? 26 : big ? 17 : 14}px`
      host.append(el)
      const dx = t.left + t.width * 0.35 - h.left - x
      const dy = t.top + t.height / 2 - h.top - y
      const fly = el.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.5)', opacity: 0 },
          { transform: 'translate(-50%, -130%) scale(1.15)', opacity: 1, offset: 0.16 },
          { transform: 'translate(-50%, -150%) scale(1)', opacity: 1, offset: 0.36 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.6)`, opacity: 0.85 },
        ],
        { duration: 650, easing: 'cubic-bezier(.5,0,.8,.6)' },
      )
      fly.onfinish = () => {
        el.remove()
        if (target.getAnimations().length === 0) {
          target.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }, { transform: 'scale(1)' }], {
            duration: 150,
          })
        }
      }
    },
    [world],
  )

  const onEvent = useCallback(
    (e: Event) => {
      if (!world) {
        return
      }
      const { sim } = world
      if (title) {
        return
      }
      if (e.type === 'die') {
        flyCash(e.a)
      }
      if (e.type === 'build') {
        learned('spot')
        speak(W.pick(W.BUY[e.arm.id], talk.current.last), 'joy')
      } else if (e.type === 'upgrade') {
        learned('pick')
        speak(W.UP[e.arm.id][(e.arm.twin ?? e.arm.tier) - 1]!, 'joy')
      } else if (e.type === 'sell') {
        speak(W.pick(W.SELL[e.arm.id], talk.current.last), 'sulk')
      } else if (e.type === 'gift') {
        tell('Free weapon delivered', { tone: 'good', rank: 2 })
      } else if (e.type === 'stomp') {
        if (e.arms.length !== 0) {
          tell('Weapons stunned', { tone: 'bad', rank: 3 })
        }
      } else if (e.type === 'shed') {
        tell('Mothership is down', { tone: 'good', rank: 3 })
      } else if (e.type === 'wave') {
        learned('go')
        setSpeech(null)
        const kinds = waveOf(e.n)
          .map((g) => g.kind)
          .filter((k) => KINDS[k].boss)
        if (kinds.length !== 0) {
          setBanner({ id: e.n, kinds })
          window.setTimeout(() => setBanner((b) => (b?.id === e.n ? null : b)), 2800)
        }
        const news = waveOf(e.n)
          .map((g) => g.kind)
          .find((k) => W.NEWS[k] !== undefined && !talk.current.met.has(k))
        for (const g of waveOf(e.n)) {
          talk.current.met.add(g.kind)
        }
        if (news) {
          tell(W.NEWS[news]!, { rank: 2 })
        }
      } else if (e.type === 'clear') {
        tell(`Wave ${e.n} cleared, +${money(e.cash + e.interest)}`, { tone: 'good' })
        if (!sim.busy) {
          speak(W.pick(W.CLEAR, talk.current.last))
        }
      } else if (e.type === 'leak') {
        mutter(e.a.id, 'base')
      } else if (e.type === 'die' && e.a.k.boss) {
        tell('Boss down', { tone: 'good', rank: 3 })
      } else if (e.type === 'land') {
        mutter(e.a.id, 'walk')
      } else if (e.type === 'project') {
        mutter(e.targets[0]!.a.id, 'tuesday')
      } else if (e.type === 'dot') {
        const a = sim.aliens.find((x) => Math.abs(x.s - e.dot.s) < 1)
        if (a) {
          mutter(a.id, 'shy')
        }
      } else if (e.type === 'swell') {
        const a = sim.aliens.find((x) => Math.abs(x.s - e.swell.s) < 1.2 && !x.fly)
        if (a) {
          mutter(a.id, 'tide')
        }
      } else if (e.type === 'burst') {
        const a = e.hit.find((x) => x.hp > 0)
        if (a) {
          mutter(a.id, 'regret')
        }
      } else if (e.type === 'hop' && e.to.hp > 0) {
        mutter(e.to.id, 'choir')
      } else if (e.type === 'over') {
        const stars = starsFor(sim.wave, e.won, sim.lives)
        setProgress((p) => {
          const key = bestOf(part.name, world.route.level)
          const was = p.best[key] ?? { stars: 0, wave: 0 }
          const next = {
            ...p,
            stars: p.stars + stars,
            games: p.games + 1,
            best: { ...p.best, [key]: { stars: Math.max(was.stars, stars), wave: Math.max(was.wave, sim.wave) } },
          }
          write(next)
          return next
        })
        const line = W.pick(e.won ? W.WON : W.LOST)
        window.setTimeout(
          () => setEnded({ won: e.won, stars, wave: sim.wave, lives: sim.lives, earned: Math.round(sim.earned), line }),
          e.won ? 2000 : 1500,
        )
      }
    },
    [world, speak, tell, learned, mutter, flyCash, title, part.name],
  )
  useEffect(() => {
    if (world) {
      world.onEvent = onEvent
    }
  }, [world, onEvent])

  // Behind the title somebody else is playing, rather well.
  useEffect(() => {
    if (!world || !title) {
      return
    }
    world.reset(new Set<Perk>(), 7)
    world.speed = 1
    const { sim, route } = world
    sim.cash = 60000
    const kinds: Array<[ArmId, Tier]> = [
      ['regret', 2],
      ['choir', 3],
      ['tide', 3],
      ['shy', 2],
      ['needle', 3],
      ['tuesday', 3],
      ['choir', 4],
      ['regret', 5],
      ['needle', 1],
      ['tide', 5],
    ]
    kinds.forEach(([id, tier], k) => {
      const at = route.spots[Math.floor((k / kinds.length) * route.spots.length * 0.6)]
      const arm = at && sim.build(id, at)
      if (arm) {
        for (const t of [1, 2, 3, 4, 5] as const) {
          if (t <= tier && (t < 4 || t === tier)) {
            sim.upgrade(arm, t)
          }
        }
      }
    })
    sim.wave = 7
    sim.events.length = 0
    const t = window.setInterval(() => {
      sim.lives = 20
      if (sim.canCall && sim.aliens.length < 12) {
        if (sim.wave > 17) {
          sim.wave = 7
        }
        sim.call()
      }
    }, 700)
    return () => window.clearInterval(t)
  }, [world, title])

  const start = useCallback(() => {
    if (!world) {
      return
    }
    sound.current ??= new LineAudio()
    world.sound = sound.current
    world.reset(new Set(progress.bought), 1 + ((run * 7919 + Date.now()) % 2147483000))
    world.paused = false
    world.speed = 1
    talk.current.met.clear()
    talk.current.next = 0
    untell()
    setSpeech(null)
    setEnded(null)
    setTitle(false)
    setRun((r) => r + 1)
    setChatter('')
    setBanner(null)
    table.home()
    window.setTimeout(() => speak(W.pick(W.HELLO), 'talk'), 900)
  }, [world, table, progress.bought, run, speak, untell])
  useEffect(
    () => () => {
      sound.current?.dispose()
      sound.current = null
    },
    [],
  )
  useEffect(() => {
    if (!title || !world) {
      return
    }
    world.sound = null
  }, [title, world])
  // ?go starts at once.
  const jumped = useRef(false)
  useEffect(() => {
    if (!world || title || jumped.current || !url.has('go')) {
      return
    }
    jumped.current = true
    start()
  }, [world, title, start])

  const act = useMemo(() => {
    if (!world) {
      return null
    }
    const poor = (price: number) => {
      sound.current?.no()
      tell(`Need ${money(price - world.sim.cash)} more`, { tone: 'bad', rank: 2 })
    }
    const upgrade = (arm: Arm, to?: Tier) => {
      const next = to ?? world.sim.nextOf(arm)[0]
      if (next === undefined) {
        return
      }
      if (!world.sim.upgrade(arm, next)) {
        poor(STATS[arm.id][next]!.cost)
      }
    }
    return {
      upgrade,
      card: (id: ArmId) => {
        sound.current?.tick()
        world.picked = null
        // A new weapon starts with no spot chosen.
        world.pointer.on &&= !TOUCH
        if (world.hand === id) {
          return void (world.hand = null)
        }
        if (world.sim.cash < world.sim.priceOf(id)) {
          poor(world.sim.priceOf(id))
          return
        }
        world.hand = id
        learned('buy')
      },
      click: (arm: Arm | null, again: boolean, drop: boolean) => {
        const { sim, hand } = world
        if (title || sim.state !== 'play') {
          return
        }
        if (drop) {
          if (world.hand) {
            world.hand = null
          } else {
            world.picked = null
          }
          return
        }
        if (hand) {
          // Where it does not fit nothing happens, and it stays in your hand.
          if (sim.cash < sim.priceOf(hand)) {
            poor(sim.priceOf(hand))
            return
          }
          if (!world.place(must(world.eye, 'eye'))) {
            return sound.current?.no()
          }
          if (!again || sim.cash < sim.priceOf(hand)) {
            world.hand = null
          }
          world.pointer.on &&= !TOUCH
          return
        }
        if (arm) {
          sound.current?.tick()
          learned('pick')
        }
        world.picked = world.picked === arm ? null : arm
      },
      call: () => {
        if (world.sim.canCall) {
          world.sim.call()
        } else {
          sound.current?.no()
        }
      },
      sell: (arm: Arm) => {
        world.sim.sell(arm)
        world.picked = null
      },
      raise: (arm: Arm) => {
        if (world.sim.raise(arm)) {
          sound.current?.tick()
        }
      },
      aim: (arm: Arm) => {
        arm.aim = AIMS[(AIMS.indexOf(arm.aim) + 1) % AIMS.length]!
        if (arm.aim === 'strong') {
          learned('boss')
        }
        sound.current?.tick()
      },
      speed: (n: number) => {
        world.speed = n
        sound.current?.tick()
      },
      pause: () => void (world.paused = !world.paused),
      /** With something in hand, or a sheet open, Escape is for that. */
      escape: () => {
        if (!world.paused && (world.hand || world.picked)) {
          world.hand = world.picked = null
          world.pointer.on &&= !TOUCH
        } else {
          world.paused = !world.paused
        }
      },
      tuesday: () => void world.sim.yesterday(),
      close: () => void (world.picked = null),
    }
  }, [world, tell, learned, title])

  const pickMap = useCallback((l: Level) => {
    setLevel(l)
    setProgress((p) => {
      const next = { ...p, level: l }
      write(next)
      return next
    })
  }, [])
  const choose = useCallback(
    (step: number) => {
      const { maps } = must(table.ready, 'ready')
      const i = maps.findIndex((m) => m.level === level)
      pickMap(maps[(i + step + maps.length) % maps.length]!.level)
    },
    [table, level, pickMap],
  )
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || !world || !act) {
        return
      }
      if (e.code.startsWith('Arrow') || e.code === 'Space') {
        e.preventDefault()
      }
      if (e.repeat) {
        return
      }
      if (e.code === 'Escape') {
        return
      }
      if (!title) {
        keysDown.add(e.code)
      }
      if (e.code === 'KeyM') {
        toggleMusic()
        return
      }
      if (title || ended) {
        if (e.code === 'Enter' || e.code === 'Space' || (ended && e.code === 'KeyR')) {
          start()
        } else if (title && (e.code === 'ArrowRight' || e.code === 'KeyD')) {
          choose(1)
        } else if (title && (e.code === 'ArrowLeft' || e.code === 'KeyA')) {
          choose(-1)
        }
        return
      }
      const { sim } = world
      const arm = world.picked
      const digit = /^Digit([1-6])$/.exec(e.code)
      if (digit) {
        act.card(ARMS[Number(digit[1]) - 1]!)
      } else if (e.code === 'Space') {
        if (world.paused) {
          act.pause()
        } else {
          act.call()
        }
      } else if (e.code === 'KeyF') {
        table.flip()
        learned('flip')
      } else if (e.code === 'KeyH') {
        table.home()
      } else if (e.code === 'KeyQ') {
        act.speed((world.speed % 3) + 1)
      } else if (e.code === 'KeyP') {
        act.pause()
      } else if (e.code === 'KeyR') {
        start()
      } else if (e.code === 'KeyT') {
        act.tuesday()
      } else if (arm && e.code === 'KeyE') {
        act.upgrade(arm, sim.nextOf(arm)[e.shiftKey ? 1 : 0])
      } else if (arm && e.code === 'KeyC') {
        act.aim(arm)
      } else if (arm && e.code === 'KeyG') {
        act.raise(arm)
      } else if (arm && (e.code === 'Backspace' || e.code === 'Delete' || e.code === 'KeyX')) {
        act.sell(arm)
      }
    }
    const onUp = (e: KeyboardEvent) => void keysDown.delete(e.code)
    const clear = () => keysDown.clear()
    window.addEventListener('keydown', onDown, true)
    window.addEventListener('keyup', onUp)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', onDown, true)
      window.removeEventListener('keyup', onUp)
      window.removeEventListener('blur', clear)
      clear()
    }
  }, [world, act, table, title, ended, start, choose, learned, toggleMusic])

  useEffect(() => {
    if (world && sound.current) {
      sound.current.mood =
        title || ended || world.paused ? 0 : world.sim.aliens.some((a) => a.k.boss) ? 2 : world.sim.busy ? 1 : 0
    }
  })

  // What to do next, for as long as it has not been done; and what is about to go wrong where you cannot see it.
  const out = (a: Alien) => world && (world.seen[Math.min(route(world) - 1, Math.round(a.s * 4))] ?? 0) === 0
  const danger =
    world && !title && !ended ? world.sim.aliens.filter((a) => a.s > world.sim.ground.length - 16 && out(a)).length : 0
  useEffect(() => {
    if (!world || title || ended) {
      return
    }
    const { sim } = world
    const { arms } = sim
    if (sim.wave === 0 && arms.length === 0 && !world.hand) {
      ask('buy')
    } else if (world.hand) {
      ask('spot')
    } else if (sim.wave === 0 && arms.length !== 0) {
      ask('go')
    } else if (sim.wave >= 2 && !sim.busy && !world.picked && !arms.some((a) => a.tier > 0) && sim.cash >= 200) {
      ask('pick')
    } else if (sim.aliens.some((a) => !a.dead && out(a))) {
      ask('flip')
    }
    if (
      progress.games < 3 &&
      sim.aliens.some((a) => a.k.boss && !a.dead) &&
      arms.length !== 0 &&
      !arms.some((a) => a.aim === 'strong')
    ) {
      ask('boss')
    }
  })
  // Danger you cannot see is a sound, and the button that shows it turns red.
  useEffect(() => {
    if (danger > talk.current.danger) {
      sound.current?.no()
    }
    talk.current.danger = danger
  }, [danger])
  const buy = (id: Perk) => {
    const c = must(W.CARDS.find((x) => x.id === id))
    if (left(progress) < c.stars || progress.bought.includes(id)) {
      return
    }
    const next = { ...progress, bought: [...progress.bought, id] }
    write(next)
    setProgress(next)
  }

  return (
    <div className="line">
      {mapped && (
        <Canvas
          shadows="percentage"
          dpr={sharpness('line', MOST)}
          gl={{ antialias: false, powerPreference: 'high-performance' }}
          camera={{ fov: 36, near: 1, far: 4200 }}
        >
          <Steady game="line" most={MOST} />
          <Stage
            table={table}
            level={level}
            title={title}
            strip={strip}
            chat={chat}
            tag={tag}
            sheet={sheet}
            says={says}
            onTell={build}
            onShow={setShown}
            onFail={fail}
            onClick={(...a) => act?.click(...a)}
            onVan={() =>
              !title && speak(W.pick([...W.HELLO, ...W.COMING, ...W.CLEAR], talk.current.last), 'talk', true)
            }
          />
        </Canvas>
      )}
      {!title && (
        <div ref={(el) => void (chat.current.el = el)} className="chat">
          <span data-on={!!chatter}>{chatter}</span>
        </div>
      )}
      {!title && !ended && (
        <div ref={tag} className="tag">
          <span />
        </div>
      )}
      {/* oxlint-disable-next-line react/refs -- the handlers of act reach the sound through a ref, only when they are called */}
      {world && act && !title && !ended && (
        <Hud
          table={table}
          hint={hint ? (HINTS[hint] ?? null) : null}
          glow={hint === 'buy' ? 'shop' : hint === 'go' ? 'go' : ''}
          notice={notice}
          danger={danger}
          music={music}
          strip={strip}
          sheet={sheet}
          onCard={act.card}
          onCall={act.call}
          onFlip={() => {
            table.flip()
            learned('flip')
          }}
          onSpeed={() => act.speed((world.speed % 3) + 1)}
          onPause={TOUCH ? act.pause : act.escape}
          onCancel={act.escape}
          onPlace={() => act.click(null, false, false)}
          onAim={act.aim}
          onRaise={act.raise}
          onUpgrade={act.upgrade}
          onSell={act.sell}
          onClose={act.close}
          onTuesday={act.tuesday}
          onMusic={toggleMusic}
          onRestart={start}
          onStrip={(x) => table.visit(Math.min(1, Math.max(0, (x * 1040 - 16) / (1040 - 32))) * world.route.length)}
        />
      )}
      {!title && !ended && (
        <div ref={says} className="van">
          {speech && (
            <div className="says" key={speech.id} data-mood={speech.mood}>
              {speech.text}
            </div>
          )}
        </div>
      )}
      {banner && !title && !ended && (
        <div className="banner ink" key={banner.id}>
          {banner.kinds.map((k) => W.ALIEN[k].name).join(' + ')}
          <small>Boss wave</small>
        </div>
      )}
      {title && world && (
        <div className="title">
          <h1 className="ink">
            LAST <i>LINE</i>
          </h1>
          <div className="maps">
            {must(table.ready, 'ready').maps.map((m) => {
              const best = progress.best[bestOf(part.name, m.level)]
              return (
                <button
                  type="button"
                  key={m.level}
                  data-on={m.level === level}
                  data-level={m.level}
                  onClick={() => pickMap(m.level)}
                >
                  <img src={mapPicture(part, m)} alt="" />
                  <em>{m.level}</em>
                  <b>{m.name}</b>
                  {best && (
                    <small>
                      <Stars n={best.stars} /> {best.wave >= 30 ? 'all 30 waves' : `wave ${best.wave}`}
                    </small>
                  )}
                </button>
              )
            })}
          </div>
          <button type="button" className="start" disabled={shown !== level} onClick={start}>
            {shown === level ? 'HOLD THE LINE' : 'Moving the van…'}
          </button>
          {(progress.games > 0 || progress.stars > 0) && <Shelf progress={progress} onBuy={buy} />}
          <Keys />
          {progress.games > 0 && (
            <button
              type="button"
              className="wipe"
              onBlur={() => setSure(false)}
              onClick={() => {
                if (sure) {
                  setProgress(forget())
                  setSure(false)
                } else {
                  setSure(true)
                }
              }}
            >
              {sure ? 'Really? All stars and cards go' : 'Start again from nothing'}
            </button>
          )}
        </div>
      )}
      {ended && world && (
        <div className="title end">
          <h1 className="ink">{ended.won ? 'HELD' : 'SCRAPPED'}</h1>
          <p className="best big" title="Stars: past wave 10, past 20, all 30, ten lives left, all twenty left">
            <Stars n={ended.stars} />
          </p>
          <div className="figures">
            <span>
              <b>
                {ended.wave}
                {ended.won ? '' : `/${WAVES}`}
              </b>
              waves
            </span>
            <span>
              <b>{ended.lives}</b>
              lives left
            </span>
            <span>
              <b>{money(ended.earned)}</b>
              earned
            </span>
          </div>
          <div className="row">
            <button type="button" className="start" onClick={start}>
              AGAIN <kbd>R</kbd>
            </button>
            <button
              type="button"
              className="more"
              onClick={() => {
                setEnded(null)
                setTitle(true)
              }}
            >
              Title
            </button>
          </div>
          {ended.won && (
            <button
              type="button"
              className="wipe"
              onClick={() => {
                world.sim.goOn()
                setEnded(null)
              }}
            >
              Go on forever
            </button>
          )}
          <p className="says-end">{ended.line}</p>
        </div>
      )}
      {failed ? (
        <div className="wait ink">
          <div>
            LAST LINE<small>{failed}</small>
          </div>
        </div>
      ) : (
        !world && (
          <Loading
            title="Last Line"
            icon="alien"
            move="hop"
            color="#22d3ee"
            done={done}
            line={done < 0.5 ? 'Laying out the road…' : done < 0.75 ? 'Hanging up the part…' : 'Unfolding the van…'}
          />
        )
      )}
    </div>
  )
}
