import { Canvas } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type PerspectiveCamera } from 'three'
import { type ModeProps } from '..'
import { Icon } from '../../core/icons'
import { Loading } from '../../core/Loading'
import { sharpness, Steady } from '../../core/Steady'
import { LineAudio } from './audio'
import { Director } from './director'
import { Hud, Keys, Shelf, Stars, useTick } from './hud'
import { type Level, LEVELS } from './base'
import { ahead, alienPicture, armPicture, mapPicture } from './pictures'
import { Look } from './post'
import { prepare } from './prepare'
import { bestOf, forget, left, type Progress, read, starsFor, write } from './save'
import { AIMS, type Alien, type Arm, type Event, type Perk } from './sim'
import { type AlienId, ARMS, type ArmId, KINDS, type Tier, waveOf } from './tables'
import * as W from './words'
import { World } from './world'
import { MOST, Stage, Table, keysDown, route } from './stage'
import './line.css'

/* Last Line: loads a part, shows its maps and runs a game on the one that is chosen. */

const url = new URLSearchParams(location.search)

declare global {
  /** For the scripts that look at it; only in development. */
  interface Window {
    __line?: { world: World; camera: PerspectiveCamera; controls: any; director: Director; look: Look }
  }
}

const SAY = (text: string) => 1900 + text.length * 48

export default function Line({ part }: ModeProps) {
  const table = useRef<Table>({ ready: null, world: null, flip: () => {}, home: () => {}, visit: () => {} }).current
  /** 0..1 while it gets ready: first the maps, then the world. */
  const [done, setDone] = useState(0)
  /** Whether the maps are drawn; the map somebody chose; and the one on screen. */
  const [mapped, setMapped] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const [title, setTitle] = useState(!url.has('go'))
  const [progress, setProgress] = useState<Progress>(read)
  const [level, setLevel] = useState<Level>(() => LEVELS.find((l) => l === url.get('map')) ?? progress.level)
  const [shown, setShown] = useState<Level | null>(null)
  const [ended, setEnded] = useState<{ won: boolean; stars: number; wave: number; lives: number } | null>(null)
  const [speech, setSpeech] = useState<{ text: string; id: number; mood: string } | null>(null)
  const [chatter, setChatter] = useState('')
  const [sure, setSure] = useState(false)
  const [banner, setBanner] = useState<{ id: number; kinds: Array<AlienId> } | null>(null)
  const [run, setRun] = useState(0)
  const strip = useRef<HTMLCanvasElement>(null)
  const tag = useRef<HTMLDivElement>(null)
  const chat = useRef<{ id: number; el: HTMLDivElement | null }>({ id: -1, el: null })
  const sound = useRef<LineAudio | null>(null)
  const talk = useRef({ until: 0, rank: 0, last: '', met: new Set<AlienId>(), chatAt: 0, quiet: 0, bossSaid: 0 })
  /** Taught by doing, once. */
  const lesson = useRef({ step: progress.taught ? 99 : 0, flipped: false })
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
        if (gone) return
        table.ready = ready
        ready.playing = false
        // Bots are still finding out how strong the aliens may be.
        ready.tell = (m) => {
          const w = table.world
          if (w?.route.level === m.level) w.kind = w.sim.kind = m.kind
        }
        setLevel((l) => (ready.maps.some((m) => m.level === l) ? l : 'medium'))
        setMapped(true)
      },
      (e) => !gone && fail(e),
    )
    return () => void (gone = true)
  }, [part, table, fail])
  useEffect(() => {
    if (table.ready) table.ready.playing = !title
  }, [title, table, mapped])
  // The pictures on the cards, before anybody looks for them: the maps first.
  useEffect(() => {
    if (!mapped) return
    for (const m of table.ready!.maps) mapPicture(part, m)
    ahead(() => {
      for (const t of [0, 1, 2, 3, 4, 5] as const) for (const id of ARMS) armPicture(id, t)
      for (const k of Object.keys(KINDS) as Array<AlienId>) alienPicture(k)
    })
  }, [mapped, table, part])

  const say = useCallback(
    (text: string, rank = 1, mood = 'talk') => {
      const t = talk.current
      const now = performance.now()
      // What you do yourself always gets an answer; the rest waits its turn.
      if (now < t.until && (rank < t.rank || (rank === t.rank && rank < 3))) return
      t.until = now + SAY(text)
      t.rank = rank
      t.last = text
      setSpeech({ text, id: now, mood })
      sound.current?.mumble(Math.round(text.length / 7))
      if (world) {
        world.van.talk = SAY(text) / 1000 - 0.8
        if (mood === 'sulk') world.van.sulk = 3
        if (mood === 'joy') world.van.joy = 1.6
      }
    },
    [world],
  )
  useEffect(() => {
    if (!speech) return
    const t = window.setTimeout(() => setSpeech(null), SAY(speech.text))
    return () => window.clearTimeout(t)
  }, [speech])

  const mutter = useCallback((id: number, kind: keyof typeof W.CHATTER, sure = false) => {
    const now = performance.now()
    if (now < talk.current.chatAt || (!sure && Math.random() < 0.6)) return
    talk.current.chatAt = now + 4600 + Math.random() * 3000
    chat.current.id = id
    setChatter(W.pick(W.CHATTER[kind]))
    window.setTimeout(() => chat.current.id === id && setChatter(''), 2300)
  }, [])

  const flown = useRef(0)
  /** What a kill is worth, a number that comes off the alien and flies to the money. */
  const flyCash = useCallback(
    (a: Alien) => {
      if (!world) return
      const now = performance.now()
      const big = a.k.cash >= 14
      if (now - flown.current < (big ? 50 : 130) || (!big && world.speed > 1 && Math.random() < 0.55)) return
      const at = world.crowd.at.get(a.id)
      const host = document.querySelector<HTMLElement>('.line')
      const target = document.querySelector<HTMLElement>('.line .counts .cash')
      if (!at || !host || !target || host.querySelectorAll('.fly').length > 12) return
      if (!world.eye) return
      const v = at.mid.clone().project(world.eye)
      if (Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) return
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
        if (!target.getAnimations().length)
          target.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }, { transform: 'scale(1)' }], {
            duration: 150,
          })
      }
    },
    [world],
  )

  const onEvent = useCallback(
    (e: Event) => {
      if (!world) return
      const { sim } = world
      if (title) return
      if (e.type === 'die') flyCash(e.a)
      if (e.type === 'build') say(W.pick(W.BUY[e.arm.id], talk.current.last), 3, 'joy')
      else if (e.type === 'upgrade') say(W.UP[e.arm.id][(e.arm.twin ?? e.arm.tier) - 1], 3, 'joy')
      else if (e.type === 'sell') say(W.pick(W.SELL[e.arm.id], talk.current.last), 4, 'sulk')
      else if (e.type === 'gift') say(W.GIFT, 4, 'joy')
      else if (e.type === 'stomp') e.arms.length && say(W.JAMMED, 2)
      else if (e.type === 'yesterday') say(W.YESTERDAY, 4)
      else if (e.type === 'shed') say(W.DOWN, 3, 'joy')
      else if (e.type === 'wave') {
        const kinds = waveOf(e.n)
          .map((g) => g.kind)
          .filter((k) => KINDS[k].boss)
        if (kinds.length) {
          setBanner({ id: e.n, kinds })
          window.setTimeout(() => setBanner((b) => (b?.id === e.n ? null : b)), 2800)
        }
        const news = waveOf(e.n)
          .map((g) => g.kind)
          .find((k) => W.FIRST[k] && !talk.current.met.has(k))
        for (const g of waveOf(e.n)) talk.current.met.add(g.kind)
        if (news) say(W.FIRST[news]!, 3)
        else if (e.early) say(W.pick(W.EARLY, talk.current.last), 2, 'joy')
        else if (waveOf(e.n).some((g) => g.count >= 40)) say(W.SWARM, 2)
        else say(W.pick(W.COMING, talk.current.last), 1)
      } else if (e.type === 'clear') {
        if (Math.random() < 0.6 && !sim.busy) say(W.pick(W.CLEAR, talk.current.last), 1)
      } else if (e.type === 'leak') {
        say(
          sim.lives > 0 && sim.lives <= 6
            ? W.pick(W.LOW).replace('%', String(sim.lives))
            : W.pick(W.LEAK, talk.current.last),
          2,
          'sulk',
        )
        talk.current.until += 1500
        if (world.van.sulk) world.van.sulk = 0
        mutter(e.a.id, 'base')
      } else if (e.type === 'die' && e.a.k.boss) say(W.pick(W.BOSSED), 3, 'joy')
      else if (e.type === 'land') mutter(e.a.id, 'walk')
      else if (e.type === 'project') mutter(e.targets[0].a.id, 'tuesday')
      else if (e.type === 'dot') {
        const a = sim.aliens.find((x) => Math.abs(x.s - e.dot.s) < 1)
        if (a) mutter(a.id, 'shy')
      } else if (e.type === 'swell') {
        const a = sim.aliens.find((x) => Math.abs(x.s - e.swell.s) < 1.2 && !x.fly)
        if (a) mutter(a.id, 'tide')
      } else if (e.type === 'burst') {
        const a = e.hit.find((x) => x.hp > 0)
        if (a) mutter(a.id, 'regret')
      } else if (e.type === 'hop' && e.to.hp > 0) mutter(e.to.id, 'choir')
      else if (e.type === 'over') {
        const stars = starsFor(sim.wave, e.won, sim.lives)
        setProgress((p) => {
          const key = bestOf(part.name, world.route.level)
          const was = p.best[key] ?? { stars: 0, wave: 0 }
          const next = {
            ...p,
            stars: p.stars + stars,
            games: p.games + 1,
            taught: true,
            best: { ...p.best, [key]: { stars: Math.max(was.stars, stars), wave: Math.max(was.wave, sim.wave) } },
          }
          write(next)
          return next
        })
        say(W.pick(e.won ? W.WON : W.LOST), 5, e.won ? 'joy' : 'talk')
        window.setTimeout(() => setEnded({ won: e.won, stars, wave: sim.wave, lives: sim.lives }), e.won ? 2000 : 1500)
      }
    },
    [world, say, mutter, flyCash, title, part.name],
  )
  useEffect(() => {
    if (world) world.onEvent = onEvent
  }, [world, onEvent])

  // Behind the title somebody else is playing, rather well.
  useEffect(() => {
    if (!world || !title) return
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
      if (arm) for (let t = 1; t <= tier; t++) if (t < 4 || t === tier) sim.upgrade(arm, t as Tier)
    })
    sim.wave = 7
    sim.events.length = 0
    const t = window.setInterval(() => {
      sim.lives = 20
      if (sim.canCall && sim.aliens.length < 12) {
        if (sim.wave > 17) sim.wave = 7
        sim.call()
      }
    }, 700)
    return () => window.clearInterval(t)
  }, [world, title])

  const start = useCallback(() => {
    if (!world) return
    sound.current ??= new LineAudio()
    world.sound = sound.current
    world.reset(new Set(progress.bought), 1 + ((run * 7919 + Date.now()) % 2147483000))
    world.paused = false
    world.speed = 1
    talk.current.met.clear()
    talk.current.until = 0
    setEnded(null)
    setTitle(false)
    setRun((r) => r + 1)
    setChatter('')
    setBanner(null)
    table.home()
    window.setTimeout(() => say(W.pick(W.HELLO), 1), 900)
  }, [world, table, progress.bought, run, say])
  useEffect(
    () => () => {
      sound.current?.dispose()
      sound.current = null
    },
    [],
  )
  useEffect(() => {
    if (!title || !world) return
    world.sound = null
  }, [title, world])
  // ?go starts at once.
  const jumped = useRef(false)
  useEffect(() => {
    if (!world || title || jumped.current || !url.has('go')) return
    jumped.current = true
    start()
  }, [world, title, start])

  const act = useMemo(() => {
    if (!world) return null
    const poor = () => {
      sound.current?.no()
      say(W.pick(W.POOR, talk.current.last), 2)
    }
    const upgrade = (arm: Arm, to?: Tier) => {
      const next = to ?? world.sim.nextOf(arm)[0]
      if (next === undefined) return
      if (!world.sim.upgrade(arm, next)) poor()
    }
    return {
      upgrade,
      card: (id: ArmId) => {
        sound.current?.tick()
        world.picked = null
        if (world.hand === id) return void (world.hand = null)
        if (world.sim.cash < world.sim.priceOf(id)) return poor()
        world.hand = id
      },
      click: (arm: Arm | null, again: boolean, drop: boolean) => {
        const { sim, hand } = world
        if (title || sim.state !== 'play') return
        if (drop) return void (world.hand ? (world.hand = null) : (world.picked = null))
        if (hand) {
          // Where it does not fit nothing happens, and it stays in your hand.
          if (sim.cash < sim.priceOf(hand)) return poor()
          if (!world.place(world.eye!)) return void sound.current?.no()
          if (!again || sim.cash < sim.priceOf(hand)) world.hand = null
          return
        }
        if (arm) sound.current?.tick()
        world.picked = world.picked === arm ? null : arm
      },
      call: () => {
        if (world.sim.canCall) world.sim.call()
        else sound.current?.no()
      },
      sell: (arm: Arm) => {
        world.sim.sell(arm)
        world.picked = null
      },
      raise: (arm: Arm) => void (world.sim.raise(arm) && sound.current?.tick()),
      aim: (arm: Arm) => {
        arm.aim = AIMS[(AIMS.indexOf(arm.aim) + 1) % AIMS.length]
        sound.current?.tick()
      },
      speed: (n: number) => {
        world.speed = n
        sound.current?.tick()
      },
      pause: () => void (world.paused = !world.paused),
      tuesday: () => void world.sim.yesterday(),
      close: () => void (world.picked = null),
    }
  }, [world, say, title])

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
      const { maps } = table.ready!
      const i = maps.findIndex((m) => m.level === level)
      pickMap(maps[(i + step + maps.length) % maps.length].level)
    },
    [table, level, pickMap],
  )
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || !world || !act) return
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
      if (e.repeat) return
      // With something in hand, or a sheet open, Escape is for that. After that it goes to the menu, as everywhere.
      if (e.code === 'Escape') {
        if (title || ended || (!world.hand && !world.picked)) return
        world.hand = world.picked = null
        return e.stopImmediatePropagation()
      }
      if (!title) keysDown.add(e.code)
      if (e.code === 'KeyM') return void sound.current?.toggleMusic()
      if (title || ended) {
        if (e.code === 'Enter' || e.code === 'Space' || (ended && e.code === 'KeyR')) start()
        else if (title && (e.code === 'ArrowRight' || e.code === 'KeyD')) choose(1)
        else if (title && (e.code === 'ArrowLeft' || e.code === 'KeyA')) choose(-1)
        return
      }
      const { sim } = world
      const arm = world.picked
      const digit = /^Digit([1-6])$/.exec(e.code)
      if (digit) act.card(ARMS[Number(digit[1]) - 1])
      else if (e.code === 'Space') world.paused ? act.pause() : act.call()
      else if (e.code === 'KeyF') (table.flip(), (lesson.current.flipped = true))
      else if (e.code === 'KeyH') table.home()
      else if (e.code === 'KeyQ') act.speed((world.speed % 3) + 1)
      else if (e.code === 'KeyP') act.pause()
      else if (e.code === 'KeyR') start()
      else if (e.code === 'KeyT') act.tuesday()
      else if (arm && e.code === 'KeyE') act.upgrade(arm, sim.nextOf(arm)[e.shiftKey ? 1 : 0])
      else if (arm && e.code === 'KeyC') act.aim(arm)
      else if (arm && e.code === 'KeyG') act.raise(arm)
      else if (arm && (e.code === 'Backspace' || e.code === 'Delete' || e.code === 'KeyX')) act.sell(arm)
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
  }, [world, act, table, title, ended, start, choose])

  if (world && sound.current)
    sound.current.mood =
      title || ended || world.paused ? 0 : world.sim.aliens.some((a) => a.k.boss) ? 2 : world.sim.busy ? 1 : 0

  // What to do next, for as long as it has not been done.
  let hint: string | null = null
  let hintAt = ''
  if (world && !title && !ended) {
    const { sim } = world
    const l = lesson.current
    const { arms } = sim
    if (l.step < 99) {
      const cheap = arms.find((a) => a.tier === 0)
      if (l.step === 0 && arms.length) l.step = 1
      if (l.step === 1 && sim.wave > 0) l.step = 2
      if (l.step === 2 && sim.wave > 1 && !sim.busy) l.step = 3
      if (l.step === 3 && (arms.some((a) => a.tier > 0) || sim.wave > 5)) l.step = 99
      if (l.step === 0)
        [hint, hintAt] = world.hand
          ? ['Click anywhere on the part, close to the road. Edges and corners see further.', 'part']
          : ['Buy a weapon: click one down here.', 'shop']
      else if (l.step === 1)
        [hint, hintAt] =
          sim.cash >= 200
            ? ['Buy another if you like, or let them come: Space.', 'go']
            : ['Ready? Let them come: Space.', 'go']
      else if (
        l.step === 2 &&
        !l.flipped &&
        sim.aliens.some((a) => !world.seen[Math.min(route(world) - 1, Math.round(a.s * 4))])
      )
        hint = 'Some are out of sight, and glow through the metal. F shows you the other side.'
      else if (l.step === 3 && cheap && sim.cash >= 200)
        hint = world.picked ? 'Bolt something on: E.' : 'Click a weapon you own to upgrade it.'
    }
    if (
      !hint &&
      progress.games < 3 &&
      sim.aliens.some((a) => a.k.boss && !a.dead) &&
      arms.length &&
      !arms.some((a) => a.aim === 'strong')
    )
      hint = 'A boss. Click a weapon, then C until it aims at the Toughest.'
    if (!hint) {
      const danger = sim.aliens.filter(
        (a) => a.s > sim.ground.length - 16 && !world.seen[Math.min(route(world) - 1, Math.round(a.s * 4))],
      )
      if (danger.length) hint = `${danger.length} nearly at your base, out of sight. F to look.`
    }
  }
  const buy = (id: Perk) => {
    const c = W.CARDS.find((x) => x.id === id)!
    if (left(progress) < c.stars || progress.bought.includes(id)) return
    const next = { ...progress, bought: [...progress.bought, id] }
    write(next)
    setProgress(next)
    say(c.says, 4, 'joy')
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
            onTell={build}
            onShow={setShown}
            onFail={fail}
            onClick={(...a) => act?.click(...a)}
            onVan={() => !title && say(W.pick([...W.HELLO, ...W.COMING, ...W.CLEAR], talk.current.last), 2)}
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
      {world && act && !title && !ended && (
        <Hud
          table={table}
          hint={hint}
          hintAt={hintAt}
          strip={strip}
          speech={speech}
          onCard={act.card}
          onCall={act.call}
          onFlip={() => (table.flip(), (lesson.current.flipped = true))}
          onSpeed={act.speed}
          onPause={act.pause}
          onUpgrade={act.upgrade}
          onSell={act.sell}
          onRaise={act.raise}
          onAim={act.aim}
          onClose={act.close}
          onTuesday={act.tuesday}
          onStrip={(x) => table.visit(Math.min(1, Math.max(0, (x * 1120 - 50) / (1120 - 104))) * world.route.length)}
        />
      )}
      {banner && !title && !ended && (
        <div className="banner ink" key={banner.id}>
          {banner.kinds.map((k) => W.ALIEN[k].name).join(' + ')}
          <small>
            {banner.kinds.length > 1 ? 'The whole board has come.' : `${W.BOSS[banner.kinds[0]]} is here in person.`}
          </small>
        </div>
      )}
      {title && world && (
        <div className="title">
          <h1 className="ink">
            LAST <i>LINE</i>
          </h1>
          <div className="maps">
            {table.ready!.maps.map((m) => {
              const best = progress.best[bestOf(part.name, m.level)]
              return (
                <button key={m.level} data-on={m.level === level} data-level={m.level} onClick={() => pickMap(m.level)}>
                  <img src={mapPicture(part, m)} alt="" />
                  <em>{m.level}</em>
                  <b>{m.name}</b>
                  {best ? (
                    <small>
                      <Stars n={best.stars} /> {best.wave >= 30 ? 'all 30 waves' : `wave ${best.wave}`}
                    </small>
                  ) : (
                    <small>Not played yet</small>
                  )}
                </button>
              )
            })}
          </div>
          <button className="start" disabled={shown !== level} onClick={start}>
            {shown === level ? 'HOLD THE LINE' : 'Moving the van…'}
          </button>
          {(progress.games > 0 || progress.stars > 0) && <Shelf progress={progress} onBuy={buy} />}
          <Keys />
          {progress.games > 0 && (
            <button
              className="wipe"
              onBlur={() => setSure(false)}
              onClick={() =>
                sure ? (setProgress(forget()), setSure(false), (lesson.current.step = 0)) : setSure(true)
              }
            >
              {sure ? 'Really? All stars and cards go' : 'Start again from nothing'}
            </button>
          )}
        </div>
      )}
      {ended && world && (
        <div className="title end">
          <h1 className="ink">{ended.won ? 'HELD' : 'SCRAPPED'}</h1>
          <p className="sub">
            {ended.won ? `All thirty waves, with ${ended.lives} of 20 lives left.` : `Wave ${ended.wave} took it.`}
          </p>
          <p className="best big">
            <Stars n={ended.stars} />
          </p>
          <small className="rule">Stars: past wave 10, past 20, all 30, ten lives left, all twenty left.</small>
          <div className="row">
            <button className="start" onClick={start}>
              AGAIN <kbd>R</kbd>
            </button>
            {ended.won && (
              <button
                className="more"
                onClick={() => {
                  world.sim.goOn()
                  setEnded(null)
                }}
              >
                Go on forever
              </button>
            )}
            <button
              className="more"
              onClick={() => {
                setEnded(null)
                setTitle(true)
              }}
            >
              Title
            </button>
          </div>
          <Shelf progress={progress} onBuy={buy} />
          {speech && (
            <div className="says" data-mood={speech.mood}>
              <b>
                <Icon n="megaphone" tone="rose" size={24} className="on-paper" />
                Honest Uncle Clearance
              </b>
              {speech.text}
            </div>
          )}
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
