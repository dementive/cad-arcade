import { Canvas } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ModeProps } from '..'
import { useKeys } from '../../core/input'
import { breathe, Loading } from '../../core/Loading'
import { sharpness, Steady } from '../../core/Steady'
import { factsOf, pickFor, type Talk } from '../../core/shoptalk'
import { makeOpen } from '../kart/look'
import { WarAudio } from './audio'
import { BattleHud, type Bubble, type Note, Paper, type Result } from './Hud'
import { Office } from './Office'
import { closeStudio, everybody, faceOf } from './pictures'
import { Brain, kitOf, rivalAt, TESTERS } from './rivals'
import { AGES, CREWS, type KindId, KINDS, LEVELS, NONE } from './roster'
import { findRoad } from './route'
import { load, type Saved, store } from './save'
import { inPieces, type Ready, type Team } from './scene'
import { type Event, Sim } from './sim'
import { Link, Stage } from './Stage'
import { type TurretId, turretsOf } from './turrets'
import {
  CLAIMS,
  DOWN,
  DOWN_OLD,
  DOWN_ROBOT,
  HINTS,
  HIRED,
  LATE,
  LINES,
  LOADING,
  LOOKOUT,
  LOST,
  say,
  WHY,
  QUIT,
  WON,
} from './words'
import './wars.css'

/* Shop Wars: two shops fight over a part along a road laid on it. */

const YOU: Team = { name: 'Your Shop', color: '#2f7fe0', dark: '#173f7a' }
/** The same part, whichever way up. */
const bare = (id: string) => id.replace(/@[^@]*$/, '')
const url = () => new URLSearchParams(location.search)
type Prepared = Ready & { talk: Talk; faces: Record<string, string> }

const prepare = async (
  part: ModeProps['part'],
  tell: (done: number, line?: string) => void,
  gone: () => boolean,
): Promise<Prepared> => {
  const talk = factsOf(part)
  // Frees the page every few milliseconds, so that nothing on it stops moving.
  const rest = inPieces()
  const pause = async () => {
    await rest()
    // Nobody is waiting any more: stop here, or the studio opens again behind them.
    if (gone()) throw new Error('left')
  }
  const line = () => pickFor(LOADING, talk)
  tell(0.02, line())
  await breathe()
  const arena = await findRoad(part, pause, (f) => tell(0.02 + f * 0.2))
  tell(0.22, line())
  await breathe()
  const open = await makeOpen(part, arena.bench, pause)
  tell(0.4, line())
  await breathe()
  const faces = await everybody([YOU.color, YOU.dark], pause, (f) => tell(0.4 + f * 0.2))
  await pause()
  faceOf(rivalAt(load().rungs[bare(part.id)] ?? 0))
  return { part, arena, open, talk, faces, note: `NOTHING ON THE FLOOR EXCEPT ${talk.name.toUpperCase().slice(0, 22)}` }
}

export default function Wars({ part }: ModeProps) {
  const [ready, setReady] = useState<Prepared | null>(null)
  const [busy, setBusy] = useState({ done: 0.01, line: 'Unlocking the shop' })
  const [failed, setFailed] = useState(false)
  const tell = useCallback(
    (done: number, line?: string) =>
      setBusy((b) => (done < 1 && done - b.done < 0.01 && !line ? b : { done, line: line ?? b.line })),
    [],
  )
  useEffect(() => {
    let gone = false
    prepare(
      part,
      (d, l) => !gone && tell(d, l),
      () => gone,
    ).then(
      (r) => !gone && setReady(r),
      (e) => {
        if (gone) return
        console.warn('No battle here', e)
        setFailed(true)
      },
    )
    return () => {
      gone = true
      closeStudio()
      window.__arcade = undefined
      delete (window as any).__wars
    }
  }, [part, tell])
  const load = useCallback((f: number) => tell(f >= 1 ? 1 : 0.6 + f * 0.4), [tell])
  if (failed) return <p className="loading">There is nowhere on this part to park two shops.</p>
  return (
    <>
      {ready && <Game ready={ready} load={load} shown={busy.done >= 1} />}
      {busy.done < 1 && (
        <Loading title="Shop Wars" icon="hammer" color="#f97316" line={busy.line + '…'} done={busy.done} />
      )}
    </>
  )
}

const Game = ({ ready, load: loaded, shown }: { ready: Prepared; load: (done: number) => void; shown: boolean }) => {
  const keys = useKeys()
  const { faces } = ready
  const link = useMemo(() => Object.assign(new Link(), { ready, onLoad: loaded }), [ready, loaded])
  const [book, setBook] = useState<Saved>(load)
  const save = useCallback((next: Saved) => {
    store(next)
    setBook(next)
  }, [])
  const [phase, setPhase] = useState<'title' | 'battle' | 'over'>(() => (url().has('go') ? 'battle' : 'title'))
  const [run, setRun] = useState(0)
  const [paused, setPaused] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const partId = bare(ready.part.id)
  const top = book.rungs[partId] ?? 0
  const [rung, setRung] = useState(() => Number(url().get('rung') ?? top))
  const rival = useMemo(() => rivalAt(rung), [rung])
  const title = phase === 'title'
  const [note, setNote] = useState<Note | null>(null)
  const [hint, setHint] = useState<{ id: string; text: string } | null>(null)
  const [bubbles, setBubbles] = useState<Array<Bubble>>([])
  const told = useRef(new Set(book.told))
  const ids = useRef(0)

  /** Which slot is being filled. */
  const [slot, setSlot] = useState<number | null>(null)

  const battle = useMemo(() => {
    const them: Team = { name: rival.name, color: rival.color, dark: rival.dark }
    const teams: [Team, Team] = [YOU, them]
    void run
    if (title) {
      // Behind the menu two shops get on with it.
      const sim = new Sim(ready.arena.lane, [NONE, NONE], 5 + run)
      for (const x of sim.sides) {
        x.age = 2
        x.walls = x.wallsMax = 60000
        x.money = 500
      }
      return { sim, teams, brains: [new Brain(sim, 0, TESTERS.masher), new Brain(sim, 1, TESTERS.masher)] }
    }
    const sim = new Sim(ready.arena.lane, [book.up, kitOf(rival, book.level)], Math.floor(Math.random() * 1e6))
    const brains = [Brain.for(sim, 1, rival, book.level)]
    // For watching it play itself: ?auto=sensible
    const auto = url().get('auto')
    if (auto !== null) brains.unshift(new Brain(sim, 0, TESTERS[auto] ?? TESTERS.sensible))
    const start = Number(url().get('age') ?? 0)
    if (start)
      for (const x of sim.sides) {
        x.age = start
        x.money = 900 * start
        x.xp = AGES[start].xp
        x.walls = x.wallsMax = AGES[start].walls
      }
    // The biggest battle there can be, at once, for measuring: ?crowd=24
    const crowd = Number(url().get('crowd') ?? 0)
    if (crowd) sim.muster(crowd)
    return { sim, teams, brains }
    // A new book in the middle of a battle changes nothing until the next one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, rival, run, title, book.level])
  link.battle = battle
  const { sim, teams } = battle

  const flash = useCallback((n: Omit<Note, 'id'>) => setNote({ ...n, id: ++ids.current }), [])
  // Gone once it has been read. What is invisible but still there has to be drawn over the battle all the same.
  useEffect(() => {
    const id = note && setTimeout(() => setNote(null), note.long ? 3600 : 2500)
    return () => {
      if (id) clearTimeout(id)
    }
  }, [note])
  const tell = useCallback((id: string) => {
    if (told.current.has(id)) return false
    told.current.add(id)
    setHint({ id, text: HINTS[id] })
    return true
  }, [])

  const start = useCallback(() => {
    link.sound ??= new WarAudio()
    link.sound.hush(false)
    setResult(null)
    setBubbles([])
    setHint(null)
    setSlot(null)
    setPaused(false)
    setRun((n) => n + 1)
    setPhase('battle')
    // A button that keeps the focus would be pressed again by the space bar.
    ;(document.activeElement as HTMLElement | null)?.blur()
  }, [link])
  /** From the paper: on to the next shop after a win, the same one again after a loss. */
  const onward = useCallback(() => {
    if (result?.won) setRung(result.rung + 1)
  }, [result])
  useEffect(() => () => link.sound?.dispose(), [link])
  useEffect(() => {
    link.paused = paused
    link.sound?.hush(paused || phase !== 'battle')
  }, [link, paused, phase])
  useEffect(() => {
    if (shown && phase === 'battle') flash({ text: `${teams[1].name}`, sub: rival.hello, tone: 'them', long: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, phase === 'battle', shown])

  const bubble = useCallback((u: Bubble['u'], text: string) => {
    setBubbles((l) =>
      l.length > 3 || l.some((b) => b.u === u)
        ? l
        : [...l, { id: ++ids.current, u, text, until: performance.now() + 2300 }],
    )
  }, [])
  useEffect(() => {
    if (!bubbles.length) return
    const id = setTimeout(() => setBubbles((l) => l.filter((b) => b.until > performance.now())), 400)
    return () => clearTimeout(id)
  }, [bubbles])

  const finish = useCallback(
    (won: boolean, quit = false) => {
      const [me, them] = sim.sides
      const level = LEVELS.find((l) => l.id === book.level)!
      const share = 1 - them.walls / them.wallsMax
      const rows = (
        [
          [say(LINES.hours), Math.round((quit ? 0 : 12) + Math.min(20, sim.time / 24))],
          [say(LINES.age).replace('{age}', AGES[me.age].name), me.age * 9],
          [say(LINES.walls), Math.round(share * 32)],
          ...(won ? [[say(LINES.win), 45] as [string, number]] : []),
          [say(LINES.rung), Math.min(10, rung) * 5],
        ] as Array<[string, number]>
      ).filter(([, n]) => n > 0)
      const sum = Math.round(rows.reduce((n, [, v]) => n + v, 0) * level.pay)
      // The reason, from what happened.
      const seen: Partial<Record<KindId, number>> = me.work
      const total = Object.values(seen).reduce((a, b) => a + b, 0) || 1
      const [most, by] = (Object.entries(seen) as Array<[KindId, number]>).sort((a, b) => b[1] - a[1])[0] ?? [
        'apprentice',
        0,
      ]
      const favourite =
        (Object.entries(them.work) as Array<[KindId, number]>).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'apprentice'
      const name = (id: KindId) => KINDS.find((k) => k.id === id)!.name
      const is: Record<string, boolean> = {
        idle: me.money > CREWS[me.age][0].cost * 7,
        ages: them.age > me.age,
        special: me.charge >= 1,
        mono: by / total > 0.72 && me.hired > 9,
        slots: !me.slots.some(Boolean) && sim.time > 150,
        close: share > 0.75,
        plain: true,
      }
      const why = WHY.find(([id]) => is[id])![1]
        .replace('{money}', `$${Math.round(me.money)}`)
        .replace('{gap}', them.age - me.age === 1 ? 'a whole age' : `${them.age - me.age} ages`)
        .replace('{most}', `${name(most)}s`)
        .replace('{left}', String(Math.max(1, Math.round((1 - share) * 100))))
        .replace('{them}', `mostly ${name(favourite)}s`)
        .replace('{you}', `${name(most)}s`)
      const next = {
        ...book,
        hours: book.hours + sum,
        battles: book.battles + 1,
        wins: book.wins + (won ? 1 : 0),
        told: [...told.current],
        rungs: won && rung >= top ? { ...book.rungs, [partId]: rung + 1 } : book.rungs,
      }
      save(next)
      setResult({
        won,
        head: say(won ? WON : LOST),
        line: quit ? say(QUIT) : won ? rival.lost[0] : rival.won[0],
        why: won ? null : why,
        rows,
        sum,
        pay: level.pay,
        time: sim.time,
        kills: me.kills,
        lost: me.lost,
        best: by ? name(most) : null,
        rung,
        rival: rival.name,
      })
      setSlot(null)
      setPaused(false)
      setPhase('over')
    },
    [sim, book, rung, top, partId, rival, save],
  )

  link.onEvents = (events: Array<Event>) => {
    if (title) return
    for (const e of events) {
      if (e.is === 'hire' && Math.random() < (e.u.team ? 0.08 : 0.2)) bubble(e.u, say(HIRED[e.u.k.id]))
      else if (e.is === 'down' && Math.random() < 0.12)
        bubble(
          e.u,
          say(
            e.u.k.robot ? DOWN_ROBOT : e.u.k.id === 'oldhand' ? DOWN_OLD : e.u.k.role === 'heavy' ? DOWN_ROBOT : DOWN,
          ),
        )
      else if (e.is === 'again') bubble(e.u, 'I am fine!')
      else if (e.is === 'age') {
        const a = AGES[e.age]
        flash({
          text: a.name,
          sub: e.team ? `${teams[1].name} got there. ${a.line}` : a.line,
          tone: e.team ? 'them' : 'you',
          long: true,
          age: e.age,
        })
        if (!e.team) {
          link.slowFor = 1.1
          link.visit = 2.5
          link.visitAt = 16
        }
      } else if (e.is === 'special') {
        const s = AGES.map((a) => a.special).find((x) => x.id === e.id)!
        flash({ text: s.name, sub: `“${s.shout}”`, tone: e.team ? 'them' : 'you' })
      } else if (e.is === 'lookout' && e.team !== -1)
        flash({ text: '', sub: say(LOOKOUT[e.team]), tone: e.team ? 'them' : 'you', small: true })
      else if (e.is === 'claim')
        flash({
          text: '',
          sub: say(CLAIMS[e.team]).replace('{money}', `$${e.money}`),
          tone: e.team ? 'them' : 'you',
          small: true,
        })
      else if (e.is === 'late') flash({ text: 'Overtime', sub: say(LATE), tone: 'late' })
      else if (e.is === 'over') {
        link.visit = 9
        link.visitAt = e.winner ? 10 : ready.arena.L - 10
        link.slowFor = 2.2
        setHint(null)
        setSlot(null)
        const won = e.winner === 0
        setTimeout(() => simNow.current === sim && finishRef.current(won), 4200)
      }
    }
  }
  const simNow = useRef(sim)
  simNow.current = sim
  const finishRef = useRef(finish)
  finishRef.current = finish

  // The other boss has opinions.
  useEffect(() => {
    if (phase !== 'battle' || paused) return
    const id = setInterval(() => {
      if (sim.over === null && Math.random() < 0.55 && sim.time > 12)
        flash({ text: '', sub: `${rival.boss}: “${say(rival.shouts)}”`, tone: 'them', small: true })
    }, 21000)
    return () => clearInterval(id)
  }, [phase, paused, rival, sim, flash])

  // The foreman looks four times a second.
  useEffect(() => {
    if (!shown || phase !== 'battle' || paused) return
    const since = performance.now()
    let up = ''
    const id = setInterval(() => {
      if (sim.over !== null) return
      const [me] = sim.sides
      const theirs = sim.of(1)
      const near = theirs.reduce((m, u) => Math.min(m, u.s), 999)
      const age = performance.now() - since
      const roles = (r: string) => theirs.filter((u) => u.k.role === r).length
      const list: Array<[string, boolean]> = [
        ['hire', me.hired === 0 && age > 1500],
        ['door', near < 26 && sim.of(0).length < 2 && me.hired > 0],
        ['more', me.hired === 1 && age > 5000],
        ['age', sim.canAge(0) === 'ok'],
        ['save', sim.canAge(0) === 'money'],
        ['special', me.charge >= 1 && theirs.length > 3],
        ['crowd', roles('cheap') > 4 && me.money > 60],
        ['heavy', roles('heavy') > 0],
        ['thrower', roles('ranged') > 1],
        ['money', me.kills > 1],
        ['hold', theirs.length > sim.of(0).length + 3],
        ['slot', sim.time > 25 && me.money > 110 && !me.slots.length],
        ['better', me.slots.some((g) => g && g.k.age < me.age) && me.money > 250],
        [
          'quit',
          me.walls < me.wallsMax * 0.3 &&
            sim.sides[1].walls > sim.sides[1].wallsMax * 0.7 &&
            sim.of(0).length < 3 &&
            theirs.length > 6,
        ],
        ['camera', sim.time > 45],
      ]
      const next = list.find(([h, on]) => on && !told.current.has(h))
      if (next && performance.now() - said.current > 6500) {
        said.current = performance.now()
        up = next[0]
        tell(next[0])
      } else if (up && performance.now() - said.current > (up === 'hire' ? 1e9 : 6300)) {
        up = ''
        setHint(null)
      }
      // Done is done: no need to go on about it.
      if (
        (up === 'hire' && me.hired > 0) ||
        (up === 'special' && me.charge < 1) ||
        (up === 'age' && sim.canAge(0) !== 'ok')
      ) {
        up = ''
        said.current = performance.now() - 5000
        setHint(null)
      }
    }, 250)
    return () => clearInterval(id)
  }, [shown, phase, paused, sim, tell])
  const said = useRef(-1e9)

  const act = useMemo(() => {
    const ok = (yes: boolean) => {
      link.sound?.click(yes)
      return yes
    }
    return {
      hire: (i: number) => ok(sim.hire(0, i)),
      special: () => ok(sim.special(0)),
      age: () => ok(sim.age(0)),
      slot: (i: number) => {
        const { slots } = sim.sides[0]
        const now = slotNow.current
        if (now === i) return setSlot(null)
        if (i > slots.length || (i === slots.length && !sim.buySlot(0))) return void ok(false)
        if (i < slots.length) link.sound?.click(true)
        setSlot(i)
      },
      gun: (i: number) => {
        const now = slotNow.current
        if (now === null || !ok(sim.buyGun(0, now, turretsOf[sim.sides[0].age][i].id))) return false
        setSlot(null)
        return true
      },
      sell: () => slotNow.current !== null && ok(sim.sellGun(0, slotNow.current)),
      wish: (id: TurretId | null) => {
        if (link.view) link.view.wish = id
      },
      order: (o: 'attack' | 'hold' | 'back') => {
        sim.order(0, o)
        link.sound?.order(o)
      },
      front: () => {
        link.goto = null
        link.follow = true
      },
      look: (s: number) => {
        link.follow = false
        link.goto = s
      },
      pause: () => setPaused((p) => !p),
      quit: () => finishRef.current(false, true),
      music: () => link.sound?.toggle() ?? false,
    }
  }, [sim, link])

  const slotNow = useRef(slot)
  slotNow.current = slot
  link.onSlot = act.slot
  // Until somebody points at another one, the reach on the road is that of the turret that is there. The camera comes along to see it.
  useEffect(() => {
    act.wish(slot === null ? null : (sim.sides[0].slots[slot]?.k.id ?? null))
    if (slot === null) return
    link.visit = 1e9
    link.visitAt = 25
    return () => {
      if (link.visit > 100) link.visit = 0
    }
  }, [act, link, sim, slot])

  const scrap = useRef(0)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!shown || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      const { code } = e
      if (phase === 'title') {
        if (code === 'Enter' || code === 'Space') {
          e.preventDefault()
          start()
        }
        return
      }
      if (phase === 'over') {
        if (code === 'KeyR' || code === 'Enter') {
          onward()
          start()
        }
        return
      }
      if (code === 'KeyP') return act.pause()
      if (code === 'KeyR') {
        // Once could be a slip of the finger.
        if (performance.now() - scrap.current < 2200 || paused) start()
        else {
          scrap.current = performance.now()
          flash({ text: '', sub: 'R again to scrap this one and start over', tone: 'late', small: true })
        }
        return
      }
      if (code === 'KeyF') return act.front()
      if (code === 'KeyM') return void act.music()
      if (paused) return
      const digit = /^(?:Digit|Numpad)([1-8])$/.exec(code)?.[1]
      if (digit) {
        const n = Number(digit)
        if (n < 4) act.hire(n - 1)
        else if (n === 4) act.special()
        else if (n === 5) act.age()
        else act.slot(n - 6)
      } else if (slotNow.current !== null && /^Key[QWE]$/.test(code)) act.gun('QWE'.indexOf(code[3]))
      else if (slotNow.current !== null && code === 'KeyX') act.sell()
      else if (code === 'Space') act.special()
      else if (code === 'KeyA') act.order('back')
      else if (code === 'KeyS') act.order('hold')
      else if (code === 'KeyD') act.order('attack')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, act, start, onward, paused, flash, shown])
  // Escape closes the turret choices, and only then is it for leaving. It has to come before the arcade's own Escape.
  useEffect(() => {
    if (slot === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return
      e.stopImmediatePropagation()
      setSlot(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [slot])
  // Nobody loses a battle to another tab.
  useEffect(() => {
    const away = () => document.hidden && phase === 'battle' && setPaused(true)
    document.addEventListener('visibilitychange', away)
    return () => document.removeEventListener('visibilitychange', away)
  }, [phase])

  return (
    <div className="wars" style={{ '--you': YOU.color, '--them': rival.color } as React.CSSProperties}>
      <Canvas
        flat
        shadows="percentage"
        dpr={sharpness('wars')}
        gl={{ alpha: false, antialias: false, powerPreference: 'high-performance', stencil: false }}
        camera={{ fov: 34, near: 2, far: 4200, up: [0, 0, 1], position: [0, -300, 200] }}
      >
        {shown && !url().has('pin') && <Steady game="wars" />}
        <Stage link={link} keys={keys} title={title} run={run} />
      </Canvas>
      {shown && phase !== 'title' && (
        <BattleHud
          faces={faces}
          act={act}
          link={link}
          slot={slot}
          note={note}
          hint={hint}
          bubbles={bubbles}
          paused={paused}
          over={phase === 'over'}
          rung={rung}
          restart={start}
          leave={() => {
            setPaused(false)
            setPhase('title')
          }}
        />
      )}
      {shown && title && (
        <Office
          book={book}
          save={save}
          faces={faces}
          rung={rung}
          top={top}
          setRung={setRung}
          start={start}
          talk={ready.talk}
        />
      )}
      {phase === 'over' && result && (
        <Paper
          result={result}
          hours={book.hours}
          next={() => {
            onward()
            start()
          }}
          office={() => {
            onward()
            setPhase('title')
          }}
        />
      )}
    </div>
  )
}
