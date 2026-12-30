/** The later jobs: gunners, escorts, duels, raids on ships and the last fight of all. */

import { how } from './board'
import { must } from '../../../../core/must'
import { PLANES } from './hangar-planes'
import {
  type Script,
  friendOf,
  share,
  alive,
  wait,
  freight,
  sky,
  thief,
  part,
  until,
  rework,
  flagship,
} from './jobs-kit'
import type { Pirates } from './pirates'
import type { Friend, Zone } from './pirates-kept'
import { Airship } from './ships'
import type { Wing } from './wing'
import { turnTo, clamp } from './wings'
import { Vector3, type Group } from 'three'

const v_ = new Vector3()

// ---------------------------------------------------------------- 5

export function* gunner(p: Pirates): Script {
  const { home } = p
  home.hp = home.max = 170
  // They come for the gun: that is where you sit.
  const f = friendOf({ p: home.hulk.outside(new Vector3(9.4, 0, 1.2), new Vector3()) }, 1.9, 140)
  const live: Friend = {
    ...f,
    hurt(n) {
      home.hp -= n
      if (home.hp <= 0) {
        this.alive = false
      }
    },
  }
  p.friends.push(live)
  p.man(home, new Vector3(8.9, 0, 1.2))
  p.air.board.hint('')
  p.say('Cap’n Ream', 'You take the gun. I take the tea.')
  p.hint(how('Point and hold [Space]', 'Point and hold Guns'), 5)
  p.clock = 72
  let next = 1.2
  let n = 0
  const list: Array<Wing> = []
  while (p.clock > 0) {
    home.hulk.outside(v_.set(9.4, 0, 1.2), live.p)
    p.title = `Good Enough ${share(home)}`
    if (!live.alive) {
      p.why = 'Not good enough'
      return false
    }
    if ((next -= p.dt) < 0 && p.clock > 7) {
      n++
      next = Math.max(3.4, 6.4 - n * 0.3)
      // All from ahead: a gun has one side.
      const a = home.yaw + Math.sin(n * 2.1) * 1.15 + (Math.random() - 0.5) * 0.3
      const from = new Vector3(
        home.p.x + Math.cos(a) * 46,
        home.p.y + Math.sin(a) * 46,
        home.p.z + 4 - Math.random() * 14,
      )
      if (n % 3 === 2) {
        list.push(
          ...p.wave(1 + Math.floor(n / 5), home.p, {
            skill: 0.3,
            hp: 13,
            far: 60,
            angle: a,
            mind: { do: 'hunt', who: () => live },
          }),
        )
      } else {
        for (let i = 0; i < 2 + Math.floor(n / 4); i++) {
          p.drone(
            p.air.chart.freeAt(
              from.clone().add(new Vector3(Math.sin(i * 2) * 6, Math.cos(i * 2) * 6, i * 1.5)),
              1.6,
              new Vector3(),
            ),
            () => live,
            8 + n * 0.25,
            7,
          )
        }
      }
    }
    const near = [...p.drones.filter((d) => d.alive), ...alive(list)]
      .filter((d) => Math.abs(turnTo(home.yaw, Math.atan2(d.p.y - live.p.y, d.p.x - live.p.x))) < 1.8)
      .sort((a, b) => a.p.distanceTo(home.p) - b.p.distanceTo(home.p))[0]
    p.aim = near ? { p: near.p, text: '', kind: 'shoot' } : null
    yield
  }
  p.say('Cap’n Ream', 'Tea was good.')
  yield* wait(p, 0.7)
  if (p.gunner) {
    p.gunner.visible = false
  }
  return true
}

// ---------------------------------------------------------------- 6

export function* escort(p: Pirates): Script {
  const ship = new Airship(p.air, freight(), false)
  const [a, b] = [sky(p, 2.7, 1.05, 12, 5), sky(p, 2.7 + Math.PI, 1.05, 12, 5)]
  const way = p.air.chart.way(a, b, 4) ?? [a, b]
  ship.put(a, Math.atan2(way[1]!.y - a.y, way[1]!.x - a.x))
  ship.path = way.slice(1)
  let long = 0
  for (let i = 1; i < way.length; i++) {
    long += way[i]!.distanceTo(way[i - 1]!)
  }
  ship.speed = long / 78
  p.ships.push(ship)
  const f = friendOf(ship, 2.4, 110)
  p.friends.push(f)
  p.say('Freight', 'Slow and steady. Mostly slow.')
  const foes: Array<Wing> = []
  const waves = [
    [0.1, 2, 0.25],
    [0.36, 3, 0.35],
    [0.62, 3, 0.45],
  ] as const
  let n = 0
  while (ship.p.distanceTo(b) > 6) {
    const done = 1 - ship.p.distanceTo(b) / a.distanceTo(b)
    p.title = `Freighter ${share(f)}`
    if (!f.alive) {
      p.why = 'Freight is now gravel'
      ship.sinking = 0.01
      return false
    }
    if (n < waves.length && done > waves[n]![0]) {
      const [, k, skill] = waves[n++]!
      const w = p.wave(k, ship.p, {
        skill,
        hp: 17,
        kinds: n > 2 ? ['endmill', 'chamfer', 'burr'] : n > 1 ? ['burr', 'chamfer'] : ['burr'],
      })
      w.forEach((q, i) => {
        q.mind = { do: 'hunt', who: () => (i === 0 && p.prey && q.p.distanceTo(p.me.p) < 36 ? p.prey : f) }
      })
      foes.push(...w)
      if (n === 2) {
        for (let i = 0; i < 4; i++) {
          p.drone(sky(p, i, 0.7, 10), () => f, 7, 8)
        }
      }
      p.say('Freight', ['Company!', 'More company. We did not bake enough.', 'Is it always like this?'][n - 1]!)
      p.air.tones.alarm()
    }
    const near = [...alive(foes), ...p.drones.filter((d) => d.alive)].sort((x, y) => p.handy(x.p) - p.handy(y.p))[0]
    p.aim = near ? { p: near.p, text: '', kind: 'shoot' } : { p: ship.p, text: 'Freighter', kind: 'near' }
    yield
  }
  p.say('Freight', 'On time! Somebody write that down.')
  yield* wait(p, 0.8)
  return true
}

// ---------------------------------------------------------------- 7

/** One against one. In between, the ace shows how narrow a plane can be. */
export function* ace(p: Pirates, w: Wing, title: string, lines: Array<string>, o: { runs?: number } = {}): Script {
  let said = 0
  let run = 0
  let secs = 0
  let far = 0
  const marks = [0.66, 0.33]
  while (w.alive) {
    const k = w.hp / w.max
    p.title = `${title} ${Math.max(0, Math.round(k * 100))}%`
    p.aim = { p: w.p, text: '', kind: 'shoot' }
    if (said < marks.length && k < marks[said]!) {
      p.say(title, lines[said]!)
      said++
      // Off through the nearest narrow place, and catch me if you can.
      const z = p.zones.filter((q) => q.r > 1.05).sort((a, b) => a.at.distanceTo(w.p) - b.at.distanceTo(w.p))[0]
      if (z && run++ < (o.runs ?? 2)) {
        const line =
          z.path[0]!.distanceTo(w.p) < z.path[z.path.length - 1]!.distanceTo(w.p) ? z.path : [...z.path].reverse()
        const to = p.air.chart.way(w.p, line[0]!, 1.2)
        if (to) {
          w.mind = {
            do: 'path',
            path: [...to, ...line.filter((_, i) => i % 5 === 0), line[line.length - 1]!],
            done: () => {
              secs = 0
            },
          }
          w.restart(1)
          secs = 9
        }
      }
    }
    if (secs > 0 && (secs -= p.dt) <= 0) {
      w.mind = { do: 'hunt', who: () => p.prey }
    }
    // Too far to follow: it waits for you.
    far = w.p.distanceTo(p.me.p) > 58 ? far + p.dt : 0
    if (far > 2.5) {
      secs = 0
    }
    if (w.mind.do === 'path' && secs <= 0) {
      w.mind = { do: 'hunt', who: () => p.prey }
    }
    yield
  }
  return true
}
export function* duel(p: Pirates): Script {
  const w = p.foe('chamfer', sky(p, Math.random() * 6, 0.5, 14), 0, {
    hp: 125,
    skill: 0.55,
    ace: true,
    name: 'Baron von Backlash',
    colors: ['#1c1c22', '#d8432f'],
    size: 1.1,
  })
  p.say('Baron von Backlash', 'En garde! There is a little play in my rudder. It is on purpose.')
  yield* wait(p, 0.6)
  if (!(yield* ace(p, w, 'Baron von Backlash', ['A scratch! It will buff out.', 'Follow me, if you fit.']))) {
    return false
  }
  p.say('Baron von Backlash', 'I had... too much... play.')
  yield* wait(p, 1.6)
  return true
}

// ---------------------------------------------------------------- 8

export function* steal(p: Pirates): Script {
  const ship = new Airship(p.air, thief(), true)
  const at = sky(p, 0.9, 0.8, 9, 7)
  ship.put(at, 2.4)
  ship.speed = 0
  p.ships.push(ship)
  const prize: Group = ship.group
  const model = p.air.mesh(PLANES.sink('#3c3f4a', '#d8432f', 1).body)
  model.position.set(0, 0, -0.9)
  prize.add(model)
  for (let i = 0; i < 4; i++) {
    p.drone(
      p.air.chart.freeAt(
        new Vector3(at.x + Math.cos(i * 1.6) * 12, at.y + Math.sin(i * 1.6) * 12, at.z + 3),
        1.6,
        new Vector3(),
      ),
      () => p.prey,
      6,
    )
  }
  p.say('Dot', 'They have something nice in there. Knock first.')
  const guns = ship.left('gun').length
  for (let left = ship.left('gun'); left.length !== 0; left = ship.left('gun')) {
    p.title = `Guns ${guns - left.length} of ${guns}`
    p.aim = { p: left.sort((a, b) => p.handy(a.p) - p.handy(b.p))[0]!.p, text: '', kind: 'shoot' }
    yield
  }
  ship.openUp()
  p.say('Dot', 'Doors are open, engine is running. Rude not to.')
  const entry = new Vector3()
  // In at one end, out at the other, in something better.
  while (!(p.down <= 0 && ship.through(p.me.p))) {
    const m = ship.mouth(p.me.p, p.me.p.distanceTo(ship.p) > 17 ? 11 : 0)
    entry.copy(p.me.p.distanceTo(ship.p) < 9 ? ship.p : m)
    p.title = 'Through their hangar'
    p.aim = { p: entry, text: 'In here', kind: 'fly' }
    yield
  }
  model.visible = false
  p.swap('sink')
  p.air.tones.fanfare(true)
  p.air.board.pop('Countersink', 'Yours, more or less', 'big good')
  p.air.linger(0.5, 0.4)
  p.say('Pirate', 'Hey! I was going to steal that!')
  yield* wait(p, 1.2)
  p.wave(3, p.me.p, { skill: 0.4, hp: 18, kinds: ['burr', 'chamfer'], far: 34 })
  p.air.tones.alarm()
  p.clock = 60
  while (p.me.p.distanceTo(p.home.p) > 10 || p.down > 0) {
    p.title = 'Bring it home'
    p.aim = { p: p.home.p, text: 'Good Enough', kind: 'fly' }
    if (p.clock <= 0) {
      p.why = 'They want it back, and got it'
      if (!p.kept.own.includes('sink')) {
        p.swap(p.kept.plane)
      }
      return false
    }
    yield
  }
  p.say('Shim', 'Nice. I will file the serial number.')
  yield* wait(p, 0.8)
  return true
}

// ---------------------------------------------------------------- 9

export function* courier(p: Pirates): Script {
  const start = sky(p, Math.atan2(p.me.p.y - part(p).center.y, p.me.p.x - part(p).center.x) + 0.3, 0.7, 8)
  const { line } = yield* p.course(16, { from: start, close: true, seed: 1 })
  const w = p.foe('fillet', start, 0, {
    side: 'rival',
    name: 'Courier',
    colors: ['#d8dce0', '#2e86ab'],
    hp: 9999,
    mind: { do: 'path', path: line, loop: true },
  })
  w.body.engine = { ...w.body.engine, turn: 2.6 }
  p.say('Dot', 'That one has our drawing. Stay close and the magnet does the rest.')
  p.clock = 110
  let k = 0
  let got = 0
  while (k < 1) {
    const d = w.p.distanceTo(p.me.p)
    const close = p.down <= 0 && d < 17
    k = clamp(k + p.dt * (close ? 0.038 * (d < 9 ? 1.6 : 1) : -0.012))
    // As fast as it has to be, not faster.
    w.haste = clamp((p.me.body.engine.cruise / 15.5) * (d < 8 ? 1.16 : d < 16 ? 1.02 : d < 30 ? 0.9 : 0.74), 0.6, 1.7)
    p.title = `Magnet ${Math.round(k * 100)}%`
    p.aim = { p: w.p, text: close ? '' : `${Math.round(d)}`, kind: 'near' }
    if (close && Math.random() < p.dt * 12) {
      p.air.fx.glow(
        w.p,
        { x: (p.me.p.x - w.p.x) * 2, y: (p.me.p.y - w.p.y) * 2, z: (p.me.p.z - w.p.z) * 2 },
        '#9fd4ff',
        0.35,
        0.45,
        2.4,
      )
    }
    if (k > (got + 1) / 4 && got < 3) {
      got++
      p.air.tones.magnet(true)
      p.reward(60, w.p)
      p.air.board.pop(['Title block', 'Section A–A', 'Tolerance table'][got - 1]!, '', 'good')
      if (got === 2) {
        p.say('Courier', 'Those are signed out! You need a form!')
      }
    }
    if (p.clock <= 0) {
      p.why = 'Delivered. To them'
      return false
    }
    yield
  }
  p.say('Dot', 'Got all of it. It says... "Tolerance Stack".')
  yield* wait(p, 1)
  return true
}

// ---------------------------------------------------------------- 10

/** Guns, then engines, then right through it. */
function* ship(
  p: Pirates,
  s: Airship,
  name: string,
  o: { waves: number; skill: number; kinds: Array<'burr' | 'chamfer' | 'endmill'> },
): Script {
  const foes: Array<Wing> = []
  let waves = 0
  let rest = 5
  const more = () => {
    if (waves < o.waves && alive(foes).length < 2 && (rest -= p.dt) < 0) {
      rest = 9
      waves++
      foes.push(...p.wave(2, s.p, { skill: o.skill, hp: 17, kinds: o.kinds, far: 46 }))
    }
  }
  for (const kind of ['gun', 'engine'] as const) {
    const all = s.bits.filter((b) => b.kind === kind).length
    if (kind === 'engine') {
      p.say('Cap’n Ream', 'Guns are off. Now the engines.')
    }
    for (;;) {
      const left = s.left(kind)
      if (left.length === 0) {
        break
      }
      p.title = `${name}: ${kind === 'gun' ? 'guns' : 'engines'} ${all - left.length} of ${all}`
      const near = left.sort((a, b) => p.handy(a.p) - p.handy(b.p))[0]!
      p.aim = { p: near.p, text: '', kind: 'shoot' }
      more()
      yield
    }
  }
  s.openUp()
  p.say('Shim', 'Doors are off! Straight through, and drop the big burr on the way.')
  s.path = null
  const at = new Vector3()
  // Nobody tries for ever.
  let tried = 0
  while (!(p.down <= 0 && s.through(p.me.p))) {
    if ((tried += p.dt) > 75) {
      p.say('Shim', 'Never mind. Whoever welded it has left it to us.')
      yield* wait(p, 1)
      return true
    }
    const far = p.me.p.distanceTo(s.p)
    const g = must(s.hangar, 'hangar')
    // First in front of it, then in.
    s.hulk.inside(p.me.p, v_)
    const lined =
      Math.abs(v_.x) > g.to && Math.abs(v_.y) < Math.abs(v_.x) * 0.3 && Math.abs(v_.z) < Math.abs(v_.x) * 0.3
    at.copy(lined || far < g.to ? s.p : s.mouth(p.me.p, 15))
    p.title = `${name}: through the hangar`
    p.aim = { p: at, text: 'Through here', kind: 'fly' }
    yield
  }
  return true
}
export function* blow(p: Pirates, s: Airship): Generator<void, void> {
  const { fx, tones } = p.air
  p.aim = null
  p.title = 'Out, out, out'
  p.air.linger(0.7, 0.4)
  yield* until(p, () => p.me.p.distanceTo(s.p) > s.big.long * 0.34, 3)
  s.sinking = 0.01
  for (let i = 0; i < 9; i++) {
    fx.boom(
      v_
        .copy(s.p)
        .add(
          new Vector3((Math.random() - 0.5) * s.big.long * 0.7, (Math.random() - 0.5) * 5, Math.random() * s.r * 1.6),
        ),
      3 + Math.random() * 2.5,
    )
    tones.boom(0.9)
    p.air.chase.shake = 0.8
    yield* wait(p, 0.18)
  }
}
export function* cruiser(p: Pirates): Script {
  const s = new Airship(p.air, rework(), true)
  s.put(sky(p, 5.2, 0.95, 12, 7), 2)
  s.path = [sky(p, 1.8, 0.5, 13, 7), sky(p, 0.2, 0.7, 12, 7)]
  s.speed = 1.6
  p.ships.push(s)
  p.say('Cap’n Ream', 'The Rework. She has been through it before. Send her back.')
  if (!(yield* ship(p, s, 'The Rework', { waves: 2, skill: 0.35, kinds: ['burr'] }))) {
    return false
  }
  yield* blow(p, s)
  p.reward(300)
  yield* wait(p, 1.4)
  return true
}

// ---------------------------------------------------------------- 11

export function* claims(p: Pirates): Script {
  // All over the part, not all in one corner.
  const zones: Array<Zone> = [p.zones[0]!]
  while (zones.length < Math.min(9, p.zones.length)) {
    const far = (z: Zone) => Math.min(...zones.map((q) => q.at.distanceTo(z.at)))
    zones.push(p.zones.filter((z) => !zones.includes(z)).sort((a, b) => far(b) - far(a))[0]!)
  }
  if (zones.length % 2 === 0) {
    zones.pop()
  }
  const need = Math.ceil(zones.length / 2)
  const mine = new Set<Zone>()
  const hers = new Set<Zone>()
  const w = p.foe('chamfer', sky(p, 1, 0.9, 10), 0, {
    side: 'rival',
    name: 'Lady Runout',
    colors: ['#1f2a44', '#e8b93c'],
    hp: 9999,
    mind: { do: 'none' },
  })
  w.body.engine = { ...w.body.engine, turn: 2.5 }
  p.say('Lady Runout', `${zones.length} narrow places, two planes. Whoever is through first owns it.`)
  p.through = (z) => {
    if (!hers.has(z) && !mine.has(z) && zones.includes(z)) {
      mine.add(z)
      p.air.board.pop('Yours', z.name, 'big good')
    }
  }
  const aim: { goal: Zone | null } = { goal: null }
  const plan = () => {
    const left = zones.filter((z) => !mine.has(z) && !hers.has(z))
    const goal = left.sort((a, b) => a.at.distanceTo(w.p) - b.at.distanceTo(w.p))[left.length > 3 ? 1 : 0] ?? null
    aim.goal = goal
    if (!goal) {
      return
    }
    const line =
      goal.path[0]!.distanceTo(w.p) < goal.path[goal.path.length - 1]!.distanceTo(w.p)
        ? goal.path
        : [...goal.path].reverse()
    w.mind = {
      do: 'path',
      path: [
        ...(p.air.chart.way(w.p, line[0]!, 1.3) ?? [w.p.clone()]),
        ...line.filter((_, i) => i % 4 === 0),
        line[line.length - 1]!,
      ],
      done: plan,
    }
    w.restart(1)
  }
  plan()
  try {
    while (mine.size < need && hers.size < need) {
      w.haste = clamp((p.me.body.engine.cruise / 18.5) * (0.98 + (mine.size - hers.size) * 0.09), 0.6, 1.7)
      const z = aim.goal
      if (z && z.at.distanceTo(w.p) < z.r + 3) {
        if (!mine.has(z)) {
          hers.add(z)
          p.air.board.pop('Hers', z.name, 'bad')
          p.air.tones.no()
        }
        aim.goal = null
      }
      if (aim.goal && mine.has(aim.goal)) {
        plan()
      }
      p.title = `You ${mine.size}, Lady Runout ${hers.size}, first to ${need}`
      const next = zones
        .filter((z) => !mine.has(z) && !hers.has(z))
        .sort((a, b) => a.at.distanceTo(p.me.p) - b.at.distanceTo(p.me.p))
      // To the mouth of it first, then through.
      if (next[0]) {
        const z = next[0]
        const m =
          z.path[0]!.distanceTo(p.me.p) < z.path[z.path.length - 1]!.distanceTo(p.me.p)
            ? z.path[Math.max(0, z.mid - 9)]!
            : z.path[Math.min(z.path.length - 1, z.mid + 9)]!
        const lined = z.at.distanceTo(p.me.p) < m.distanceTo(p.me.p) + 3 || m.distanceTo(p.me.p) < 4
        p.aim = { p: lined ? z.at : m, text: `${z.name} · ${z.size}`, kind: 'fly' }
      }
      next.slice(1, 6).forEach((z, i) => p.air.board.mark(`c${i}`, z.at, z.name, 'gap', p.air.stage.camera))
      yield
    }
  } finally {
    p.through = null
  }
  if (hers.size >= need) {
    p.why = 'She fits. You did not'
    return false
  }
  p.say('Lady Runout', 'Fine. You are concentric. I am going home.')
  yield* wait(p, 0.8)
  return true
}

// ---------------------------------------------------------------- 12

export function* stack(p: Pirates): Script {
  const s = new Airship(p.air, flagship(), true)
  s.put(sky(p, 3.6, 1.15, 14, 8), 0.4)
  s.path = [sky(p, 3.2, 0.5, 15, 8), sky(p, 0.3, 0.45, 15, 8)]
  s.speed = 1.5
  p.ships.push(s)
  p.air.tones.alarm()
  p.say('Dot', 'That is not one airship. That is three, added up.')
  p.say('Admiral Plus-Minus', 'Every one of my errors is within limits!')
  if (!(yield* ship(p, s, 'Tolerance Stack', { waves: 4, skill: 0.45, kinds: ['burr', 'chamfer', 'endmill'] }))) {
    return false
  }
  // What stands in there is worth more than the ship.
  const fresh = !p.kept.own.includes('rapid')
  p.swap('rapid')
  p.gas = 1
  p.air.tones.boost()
  p.air.board.pop('G00', fresh ? 'It was idling' : 'Rapid', 'big good')
  p.hint(how('[Shift] rapid', 'Hold Boost for rapid fire'), 5)
  yield* blow(p, s)
  p.say('Admiral Plus-Minus', 'My stack! My beautiful stack! You will never catch me!')
  const from = p.air.chart.freeAt(v_.copy(p.me.p).addScaledVector(p.me.body.fwd, 34), 3, new Vector3())
  const w = p.foe('sink', from, p.me.body.yaw, {
    hp: 150,
    skill: 0.6,
    ace: true,
    name: 'Admiral Plus-Minus',
    colors: ['#c9a227', '#7a1f1f'],
    size: 1.15,
  })
  w.body.engine = { ...w.body.engine, cruise: 21, top: 34, turn: 2.4 }
  if (!(yield* ace(p, w, 'Admiral Plus-Minus', ['Plus! I meant plus!', 'Minus! Minus!'], { runs: 2 }))) {
    return false
  }
  p.air.linger(1, 0.35)
  p.say('Admiral Plus-Minus', 'It was... on the drawing...')
  p.kept.won = true
  // All over town.
  p.title = ''
  p.aim = null
  const { fx, tones } = p.air
  for (let i = 0; i < 16; i++) {
    const q = v_
      .copy(p.me.p)
      .addScaledVector(p.me.body.fwd, 24)
      .add(new Vector3((Math.random() - 0.5) * 34, (Math.random() - 0.5) * 34, Math.random() * 10))
    const color = ['#ff8a2a', '#6fb7ff', '#ffd257', '#ff5f6d', '#7df0a0'][i % 5]!
    fx.glow(q, { x: 0, y: 0, z: 0 }, color, 7, 0.5, 4)
    for (let k = 0; k < 42; k++) {
      const a = Math.random() * 6.28
      const b = Math.acos(Math.random() * 2 - 1)
      fx.spark(
        q,
        { x: Math.sin(b) * Math.cos(a) * 13, y: Math.sin(b) * Math.sin(a) * 13, z: Math.cos(b) * 13 },
        color,
        0.09,
        1.5,
        0.08,
        5,
        4,
      )
    }
    tones.boom(0.35)
    if (i % 3 === 0) {
      tones.cheer(1)
    }
    yield* wait(p, 0.3)
  }
  p.air.board.pop('Sky deburred', 'Good enough', 'big good')
  p.say('Cap’n Ream', 'Sky is smooth. Tea?')
  yield* wait(p, 2.4)
  return true
}
