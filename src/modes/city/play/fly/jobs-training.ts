/** The first jobs: learning the stick, racing through the narrow places, and shooting at what is easy to hit. */

import { how } from './board'
import { DOWN, type Script, rings, until, wait, sky, part, friendOf, clear, share, freight } from './jobs-kit'
import type { Pirates } from './pirates'
import type { Friend } from './pirates-kept'
import { Airship } from './ships'
import type { Wing } from './wing'
import { clamp } from './wings'
import { Vector3, Color } from 'three'

const v_ = new Vector3()

// ---------------------------------------------------------------- 1

/** The first rings of all: right ahead, one in sight behind the other, in a wide bend down over the roofs. */
const easy = (p: Pirates) => {
  const { body: b } = p.me
  const { chart, solid, world } = p.air
  let best: Array<{ p: Vector3; dir: Vector3; r: number }> = []
  // A bend to the left, one to the right, a tight one, a wide one: whichever stays in the open longest.
  for (const bend of [0.24, -0.24, 0.36, -0.36, 0.12, -0.12, 0.48, -0.48]) {
    const list: typeof best = []
    const at = b.p.clone().addScaledVector(b.fwd, 12)
    let yaw = b.yaw
    for (let i = 0; i < 7; i++) {
      const roof = solid.ray(v_.set(at.x, at.y, world.part.max.z + 60), DOWN, 500, 0.2)?.z ?? world.part.max.z
      const goal = Math.max(roof + 6.5, at.z - 4.5)
      const next = at.clone().add(new Vector3(Math.cos(yaw) * 17, Math.sin(yaw) * 17, clamp(goal - at.z, -4.5, 5)))
      if (!chart.open(at, next, 1.6) || !solid.free(next, 3)) {
        break
      }
      if (i !== 0 || list.length === 0) {
        list.push({ p: next, dir: next.clone().sub(at).normalize(), r: 2.6 })
      }
      at.copy(next)
      yaw += i !== 0 ? bend : bend * 0.4
      if (Math.hypot(at.x - chart.middle.x, at.y - chart.middle.y) > chart.wide) {
        break
      }
    }
    if (list.length > best.length) {
      best = list
    }
    if (best.length === 7) {
      break
    }
  }
  return best
}
export function* shake(p: Pirates): Script {
  p.say('Shim', 'Rings first. Mind the paint.')
  p.hint(how('Mouse or [←↑↓→] steer', 'Drag to steer'), 6)
  p.hoops = easy(p)
  p.next = 0
  if (
    !(yield* rings(p, 'Rings', (n) => {
      if (n === 2) {
        p.hint(how('[Shift] boost', 'Hold Boost'), 5)
      }
      if (n === 5) {
        p.say('Shim', 'It flies! I had money on that.')
      }
    }))
  ) {
    return false
  }
  p.say('Shim', 'Burrs ahead. The rubber kind.')
  p.hint(how('[Space] guns, or click', 'Hold Guns'), 7)
  const { me } = p
  // Always right ahead: whoever flies past one finds it in front again.
  const front = (i: number) => p.ahead(27 + (i % 3) * 5, Math.sin(i * 2.1) * 3.5, Math.cos(i * 1.7) * 3 + 1)
  const toys = [0, 1, 2, 3, 4].map((i) => p.toy(front(i), ['#e4572e', '#f6ae2d'][i % 2]))
  let behind = 0
  for (let k = 5; ;) {
    const left = toys.filter((t) => t.alive).sort((a, b) => p.handy(a.p) - p.handy(b.p))
    if (left.length === 0) {
      break
    }
    p.title = `Burrs ${toys.length - left.length} of ${toys.length}`
    p.aim = { p: left[0]!.p, text: '', kind: 'shoot' }
    const ahead = left.some(
      (t) =>
        v_.subVectors(t.p, me.p).length() < 60 &&
        v_.normalize().dot(me.body.fwd) > 0.6 &&
        p.air.solid.sees(me.p, t.p, 0.3),
    )
    behind = ahead ? 0 : behind + p.dt
    // The wind takes it along: more time to aim.
    {
      const t = left[0]!
      const d = v_.subVectors(t.p, me.p).length()
      if (d < 36 && v_.dot(me.body.fwd) > d * 0.7 && p.air.chart.room(t.at) > 2.5) {
        t.at.addScaledVector(v_.set(me.body.fwd.x, me.body.fwd.y, me.body.fwd.z * 0.4), p.dt * 8.5)
      }
    }
    if (behind > 1.1) {
      behind = 0
      const t = left[left.length - 1]!
      const at = front(k++)
      t.at.copy(at)
      t.p.copy(at)
    }
    yield
  }
  p.aim = null
  p.title = 'One stunt'
  p.say('Shim', 'Now something they did not teach us.')
  p.hint(how('[Q] stunt: left, right, up or down', 'Drag, then tap Stunt: left, right, up or down'), 12)
  const n = p.tricks
  yield* until(p, () => p.tricks > n && !p.me.body.stunt)
  p.say('Cap’n Ream', 'Good enough. You are hired.')
  yield* wait(p, 0.6)
  return true
}

// ---------------------------------------------------------------- 2

/** Several go the same way: who is where, and nobody gets lost. */
class Field {
  counts = new Map<Wing, number>()
  readonly p: Pirates
  readonly them: Array<Wing>
  readonly pace: number
  constructor(p: Pirates, them: Array<Wing>, pace: number) {
    this.p = p
    this.them = them
    this.pace = pace
    for (const w of them) {
      this.counts.set(w, 0)
    }
  }
  private far(n: number, at: Vector3) {
    const h = this.p.hoops[n]
    return n * 100 - (h ? Math.min(99, at.distanceTo(h.p)) : 0)
  }
  get place() {
    const me = this.far(this.p.next, this.p.me.p)
    return 1 + this.them.filter((w) => this.far(this.counts.get(w) ?? NaN, w.p) > me).length
  }
  step() {
    const { p } = this
    const me = this.far(p.next, p.me.p)
    for (const w of this.them) {
      let n = this.counts.get(w) ?? NaN
      const h = p.hoops[n]
      if (h && w.p.distanceTo(h.p) < h.r + 4) {
        this.counts.set(w, ++n)
      }
      // They wait a little for whoever is behind, and hurry when somebody is off and away.
      const lead = (this.far(n, w.p) - me) / 100
      w.haste = this.pace * clamp(1 - lead * 0.08, 0.84, 1.2)
    }
  }
}
const ORDINAL = ['', '1st', '2nd', '3rd', '4th']
/** The shift clock has run out, if there is one. */
const timeUp = (p: Pirates) => p.clock !== null && p.clock <= 0
export function* race(p: Pirates): Script {
  const { me } = p
  const start = sky(p, Math.atan2(me.p.y - part(p).center.y, me.p.x - part(p).center.x), 0.8, 9)
  const one = yield* p.course(20, { from: start })
  // Once round is enough where once round is far.
  const two =
    one.long > 620 ? null : yield* p.course(16, { from: one.line[one.line.length - 1]!, seed: 1, close: true })
  const hoops = [...one.hoops, ...(two?.hoops ?? [])]
  const line = [...one.line, ...(two?.line.slice(1) ?? [])]
  p.hoops = hoops
  p.next = 0
  const to = hoops[0]!.p
  const yaw = Math.atan2(to.y - start.y, to.x - start.x)
  const [fx, fy] = [Math.cos(yaw), Math.sin(yaw)]
  const grid = (i: number) =>
    new Vector3(
      start.x - fx * (4 + (i % 2) * 2.4) - fy * (i - 1.5) * 2.6,
      start.y - fy * (4 + (i % 2) * 2.4) + fx * (i - 1.5) * 2.6,
      start.z,
    )
  me.put(grid(1), yaw)
  p.air.chase.cut(me.body, { back: 4.7, high: 1.2, ahead: 9, fov: 58, rush: 20, lean: 0.36, tight: 5.2 })
  const base = me.body.engine.cruise
  const them = (
    [
      ['Chatter Marks', 'fillet', ['#8a4fb0', '#f3e7cf']],
      ['Dull Dave', 'burr', ['#5a7a3a', '#f6d9a8']],
      ['Lady Runout', 'chamfer', ['#1f2a44', '#e8b93c']],
    ] as const
  ).map(([name, kind, colors], i) => {
    const w = p.foe(kind, grid([0, 2, 3][i]!), yaw, {
      side: 'rival',
      name,
      colors: [...colors],
      hp: 9999,
      mind: { do: 'path', path: line },
    })
    w.p.copy(grid([0, 2, 3][i]!))
    return w
  })
  const field = new Field(p, them, 1)
  p.say('Dot', 'Tool Room Derby. First one through the door gets lunch.')
  // On the line, engines running.
  for (let n = 3; n > 0; n--) {
    p.air.tones.beep(0)
    p.air.board.pop(String(n), '', 'big count')
    for (let t = 0.75; t > 0; t -= p.dt) {
      p.title = 'Tool Room Derby'
      for (const [i, w] of [me, ...them].entries()) {
        w.p.copy(grid([1, 0, 2, 3][i]!))
        w.body.yaw = yaw
        w.body.pitch = 0
        w.body.v = 6
        w.body.pose()
      }
      yield
    }
  }
  p.air.tones.beep(1)
  p.air.board.pop('Go', '', 'big good count')
  for (const [i, w] of them.entries()) {
    const k = w.body.engine
    w.body.engine = { ...k, cruise: base * (1.1 - i * 0.03), top: base * 1.5, turn: Math.max(k.turn, 2.3) }
  }
  while (p.next < hoops.length) {
    field.step()
    if (p.down <= 0) {
      p.ringed()
    }
    const place = field.place
    p.title = `<b>${ORDINAL[place]!}</b> ${p.next} of ${hoops.length}`
    if (p.next < hoops.length) {
      p.aim = { p: hoops[p.next]!.p, text: '', kind: 'fly' }
    }
    yield
  }
  const place = field.place
  p.hoops = []
  if (place > 2) {
    p.why = `${ORDINAL[place]!}. Lunch is for two`
    return false
  }
  p.air.board.pop(ORDINAL[place]!, '', 'big good')
  if (place === 1) {
    p.reward(200)
    p.say('Lady Runout', 'You cut a corner. I saw a corner.')
  } else {
    p.say('Chatter Marks', 'Se-se-second is good. I like second.')
  }
  yield* wait(p, 0.8)
  return true
}

// ---------------------------------------------------------------- 3

export function* hot(p: Pirates): Script {
  const at = sky(p, 2.2, 0.35, 11, 5)
  const b = { p: at, size: 1.7, color: new Color('#e4572e') }
  p.balloons.push(b)
  const f = friendOf({ p: at }, 2.3, 230)
  p.friends.push(f)
  const target = () => f as Friend
  p.say('Inspector', 'I am only here for the view. And the paperwork.')
  try {
    for (const [n, skill] of [
      [2, 0.15],
      [3, 0.28],
      [3, 0.4],
    ] as const) {
      const foes =
        n === 2 ? p.greet(n, { skill, hp: 14 }) : p.wave(n, at, { skill, hp: 16, kinds: ['burr', 'burr', 'fillet'] })
      // One of them always prefers you.
      foes.forEach((w, i) => {
        w.mind = { do: 'hunt', who: () => (i === 0 && p.prey && w.p.distanceTo(p.me.p) < 40 ? p.prey : target()) }
      })
      if (
        !(yield* clear(
          p,
          foes,
          (left) => `Balloon ${share(f)}, raiders ${left}`,
          () => (f.alive ? null : 'The inspector is walking home'),
        ))
      ) {
        return false
      }
      f.hp = Math.min(f.max, f.hp + 45)
      p.say(
        'Inspector',
        ['Noted.', 'Noted, and filed.', 'I will need three signatures for that.'][n - 2 + (skill > 0.3 ? 1 : 0)]!,
      )
      yield* wait(p, 1.2)
    }
  } finally {
    p.balloons.splice(p.balloons.indexOf(b), 1)
  }
  return true
}

// ---------------------------------------------------------------- 4

export function* crates(p: Pirates): Script {
  const { solid, chart } = p.air
  const ship = new Airship(p.air, freight(), false)
  ship.put(sky(p, 4, 0.12, 13, 4), 2)
  p.ships.push(ship)
  // On flat ground with nothing over it and room to come and go.
  const flat = p.spots.filter((s) => s.flat && s.what !== 'water' && s.what !== 'street')
  const got: Array<Vector3> = []
  for (let i = 0; i < 1200 && got.length < 4; i++) {
    const s = flat[(i * 6151 + 77) % flat.length]
    if (!s) {
      break
    }
    const at = new Vector3(s.x, s.y, s.z + 0.35)
    if (got.some((q) => q.distanceTo(at) < 28) || at.distanceTo(ship.p) < 24) {
      continue
    }
    const over = at.clone().setZ(at.z + 2.6)
    if (!solid.free(over, 1.7, 0.2)) {
      continue
    }
    const ways = [0, 1, 2, 3].filter((k) => {
      const a = k * 0.785
      const d = new Vector3(Math.cos(a) * 15, Math.sin(a) * 15, 5)
      return (
        chart.open(over, over.clone().add(d), 0.7) && chart.open(over, over.clone().add(d.setX(-d.x).setY(-d.y)), 0.7)
      )
    })
    if (ways.length !== 0) {
      got.push(at)
    }
    yield
  }
  if (got.length === 0) {
    got.push(new Vector3(flat[0]!.x, flat[0]!.y, flat[0]!.z + 0.35))
  }
  p.crates = got.map((q) => ({ p: q.clone(), v: new Vector3(), on: false, done: false }))
  const total = p.crates.length
  p.hook = { p: p.me.p.clone().add(new Vector3(0, 0, -2)), v: p.me.vel.clone(), on: null }
  p.clock = 165
  p.say('Shim', 'Magnet is out. Low over the crate, then up to the freighter.')
  const drop = new Vector3()
  let n = 0
  while (n < total) {
    const h = p.hook
    if (timeUp(p)) {
      p.why = 'Shift is over'
      return false
    }
    drop.copy(ship.p).setZ(ship.p.z - 3)
    p.title = `Crates ${n} of ${total}`
    if (h.on) {
      p.aim = { p: drop, text: 'Drop', kind: 'fly' }
      if (drop.distanceTo(h.on.p) < 4.6 || drop.distanceTo(p.me.p) < 4.6) {
        h.on.done = true
        h.on.on = false
        h.on = null
        n++
        p.air.tones.magnet(false)
        p.air.tones.clank()
        p.reward(80, drop)
        p.air.board.pop('Received', 'Quantity: one', 'good')
        if (n < total) {
          p.say('Freight', ['Not what we ordered. Keep them coming.', 'Box says "this side up". It was not.'][n % 2]!)
        }
      }
    } else {
      const next = p.crates.filter((c) => !c.done && !c.on).sort((a, b) => p.handy(a.p) - p.handy(b.p))[0]
      if (next) {
        p.aim = { p: new Vector3(next.p.x, next.p.y, next.p.z + 2.3), text: 'Crate', kind: 'fly' }
      }
      // Dropped on the way: it falls, and lies there.
      for (const c of p.crates) {
        if (!c.on && !c.done) {
          const g = solid.ground(c.p.x, c.p.y, c.p.z, 200)
          if (g && c.p.z > g.z + 0.4) {
            c.p.z = Math.max(g.z + 0.35, c.p.z - p.dt * 12)
          } else if (!g) {
            c.p.copy(got[p.crates.indexOf(c)]!)
          }
        }
      }
    }
    yield
  }
  p.hook = null
  return true
}
