import { how } from './board'
import { must } from '../../../../core/must'
import { Color, Vector3 } from 'three'
import type { IconName } from '../../../../core/icons'
import type { PlaneId } from './hangar-planes'
import { ace, blow } from './jobs-fights'
import { alive, clear, friendOf, type Script, share, sky, thief, wait } from './jobs-kit'
import type { Job } from './jobs'
import { Airship } from './ships'
import type { Kept, Zone } from './pirates-kept'
import type { Pirates } from './pirates'
import { KINDS } from './wing'
import { clamp } from './wings'

/*
 * The board: short jobs that never run out. Each is made of what this part has, every one done makes the next pay more and bite harder,
 * and each likes to be flown in one of the six planes.
 */
type Sort = 'wanted' | 'dash' | 'sweep' | 'raid' | 'cutter' | 'gauge'
export interface Bounty {
  seed: number
  sort: Sort
  plane: PlaneId
  heat: number
  zone: string
}

const SORTS: Array<Sort> = ['wanted', 'sweep', 'gauge', 'dash', 'raid', 'cutter']
const LIKES: Record<Sort, Array<PlaneId>> = {
  wanted: ['fillet', 'sink', 'chamfer', 'burr'],
  sweep: ['burr', 'fillet', 'endmill'],
  gauge: ['chamfer', 'rapid', 'sink', 'burr'],
  dash: ['fillet', 'burr', 'rapid'],
  raid: ['endmill', 'burr', 'sink'],
  cutter: ['endmill', 'chamfer', 'rapid'],
}
export const freshBounty = (kept: Kept, zones: Array<Zone>): Bounty => {
  const seed = Math.floor(Math.random() * 1e9)
  const free = SORTS.filter((s) => !kept.board.some((b) => b.sort === s))
  const sort = free[seed % free.length]!
  // Mostly planes that stand in the hangar; now and then one that does not yet.
  const likes = LIKES[sort]
  const own = likes.filter((p) => kept.own.includes(p))
  const list = seed % 5 < 3 && own.length !== 0 ? own : likes
  // The slowest way through so far has the most to gain.
  const slow = [...zones].sort((a, b) => (kept.best[a.name] ?? 0) - (kept.best[b.name] ?? 0)).slice(0, 5)
  return {
    seed,
    sort,
    plane: list[(seed >>> 4) % list.length]!,
    heat: kept.heat,
    zone: slow[(seed >>> 6) % slow.length]?.name ?? '',
  }
}
const NAMES: Array<[string, string, string]> = [
  ['Black Oxide Bill', 'I do not rust. I do not run.', 'I am... slightly rusty.'],
  ['Crooked Rita', 'Straight is for rulers!', 'Fine. Straight down.'],
  ['Loose Lou', 'Nothing on me is tight.', 'Told you it was loose.'],
  ['Madame Chatter', 'You hear that? That is me.', 'Qu-qu-quiet at last.'],
  ['Two-Thou Tony', 'You missed me by two thou.', 'That one did not miss.'],
  ['Dame Deflection', 'Push me and I push back.', 'I bent. I broke.'],
  ['Backlash Junior', 'My father sends his regards!', 'Do not tell my father.'],
  ['Old Coolant', 'I have been in that sump since spring.', 'Fresh air! Finally.'],
  ['Sir Scrap', 'Everything I touch gets rejected.', 'Rejected. Again.'],
  ['Gummy Al', 'I stick to everything.', 'Came right off.'],
  ['The Work Hardener', 'Every hit makes me stronger!', 'Except that one.'],
  ['Dry Run Dora', 'This is only the dry run.', 'Oh. It was not.'],
]
const LOOKS: Array<[string, string]> = [
  ['#1c1c22', '#8fd0ff'],
  ['#6b2f7a', '#ffd257'],
  ['#c9541f', '#1c1c22'],
  ['#e9e1cf', '#d8432f'],
  ['#2a5a3a', '#f6d9a8'],
  ['#7a1f2f', '#e9e1cf'],
]
const zoneOf = (p: Pirates, b: Bounty) => p.zones.find((z) => z.name === b.zone) ?? p.zones[b.seed % p.zones.length]!
/** The speed that is asked for: a good deal more than it cruises at. */
const asked = (p: Pirates, b: Bounty) => {
  const e = KINDS[p.kept.plane].engine
  return e.cruise + (e.top - e.cruise) * clamp(0.3 + b.heat * 0.035, 0.3, 0.85)
}

/** What the poster says, and what happens then. */
export const bountyOf = (p: Pirates, b: Bounty): Job => {
  const pay = (n: number) => Math.round((n * (1 + Math.min(b.heat, 8) * 0.14)) / 10) * 10
  const z = p.zones.length !== 0 ? zoneOf(p, b) : null
  const who = NAMES[b.seed % NAMES.length]![0]
  const posters: Record<Sort, [string, IconName, string, number, (p: Pirates) => Script]> = {
    wanted: [who, 'cowboy-hat', 'Wanted', 520, (q: Pirates) => wanted(q, b)],
    sweep: ['Burr Patrol', 'balloon', 'Pop them all', 380, (q: Pirates) => sweep(q, b)],
    gauge: [
      z?.name ?? 'Go Gauge',
      'timer',
      `At ${Math.round((asked(p, b) * 9) / 5) * 5} km/h`,
      340,
      (q: Pirates) => gauge(q, b),
    ],
    dash: ['Feeds and Speeds', 'flag-checkered', 'All of them, in time', 460, (q: Pirates) => dash(q, b)],
    raid: ['Second Opinion', 'magnifying-glass', 'The inspector again', 600, (q: Pirates) => raid(q, b)],
    cutter: ['Repossession', 'anchor', 'One airship, used', 950, (q: Pirates) => cutter(q, b)],
  }
  const [title, icon, note, n, run] = posters[b.sort]
  return { id: `b${b.seed}`, title, icon, note, pay: pay(n), needs: [], run, bounty: b }
}

function* wanted(p: Pirates, b: Bounty): Script {
  const [name, first, last] = NAMES[b.seed % NAMES.length]!
  const kind = (['chamfer', 'fillet', 'sink', 'endmill'] as const)[(b.seed >>> 5) % 4]!
  const w = p.foe(kind, sky(p, (b.seed % 63) / 10, 0.5, 13), 0, {
    hp: 55 + Math.min(110, b.heat * 9),
    skill: clamp(0.35 + b.heat * 0.035, 0, 0.8),
    ace: true,
    name,
    colors: LOOKS[(b.seed >>> 7) % LOOKS.length]!,
    size: 1.2,
  })
  p.say(name, first)
  // Friends of theirs, once there is a name to defend.
  if (b.heat > 2) {
    p.wave(Math.min(3, 1 + Math.floor(b.heat / 5)), w.p, { skill: 0.3, hp: 16, kinds: ['burr', 'fillet'], far: 40 })
  }
  if (
    !(yield* ace(p, w, name, ['Hey! That is original paint!', 'Keep up, if you fit.'], { runs: b.heat > 1 ? 1 : 0 }))
  ) {
    return false
  }
  p.say(name, last)
  yield* wait(p, 1.4)
  return true
}

function* sweep(p: Pirates, b: Bounty): Script {
  const n = Math.min(14, 7 + Math.floor(b.heat / 2))
  const { line } = yield* p.course(n + 3, { zones: true, seed: b.seed % 3 })
  let long = 0
  for (let i = 1; i < line.length; i++) {
    long += line[i]!.distanceTo(line[i - 1]!)
  }
  // Along the way, evenly, a bit off it to one side or the other.
  const toys: Array<ReturnType<Pirates['toy']>> = []
  const apart = Math.min(26, long / (n + 1))
  let since = -14
  for (let i = 1; i < line.length && toys.length < n; i++) {
    const l = line[i]!.distanceTo(line[i - 1]!)
    for (let t = 0; t < l && toys.length < n; t += 1) {
      if (++since >= apart) {
        since = 0
        const k = toys.length
        toys.push(
          p.toy(
            p.air.chart.freeAt(
              new Vector3()
                .copy(line[i - 1]!)
                .lerp(line[i]!, t / l)
                .add(new Vector3(Math.sin(k * 2.1) * 2.5, Math.cos(k * 1.7) * 2.5, 1 + (k % 3))),
              1.6,
              new Vector3(),
            ),
            ['#e4572e', '#f6ae2d', '#8fbf3c'][k % 3],
            20,
          ),
        )
      }
    }
  }
  p.clock = Math.round((apart * toys.length) / 12.5 + 14 - Math.min(8, b.heat * 0.5))
  p.say('Shim', 'Burrs all over. Go in order, or go in style.')
  let had = 0
  for (;;) {
    const left = toys.filter((t) => t.alive)
    const got = toys.length - left.length
    if (got > had) {
      p.clock += 1.2 * (got - had)
      had = got
      p.air.tones.star(Math.min(15, got))
    }
    if (left.length === 0) {
      return true
    }
    if (p.clock <= 0) {
      p.why = `${left.length} left. That is a sharp edge`
      return false
    }
    p.title = `Burrs ${got} of ${toys.length}`
    left.sort((x, y) => p.handy(x.p) - p.handy(y.p))
    p.aim = { p: left[0]!.p, text: '', kind: 'shoot' }
    yield
  }
}

/** To the mouth of it first, then through. */
const into = (p: Pirates, z: Zone) => {
  const { p: at } = p.me
  const back = z.path[0]!.distanceTo(at) > z.path[z.path.length - 1]!.distanceTo(at)
  const m = z.path[back ? Math.min(z.path.length - 1, z.mid + 12) : Math.max(0, z.mid - 12)]!
  const lined = z.at.distanceTo(at) < m.distanceTo(at) + 3 || m.distanceTo(at) < 4
  return lined ? z.at : m
}
function* dash(p: Pirates, b: Bounty): Script {
  // One after the other: always the nearest that is left, starting here.
  const list: Array<Zone> = []
  const n = Math.min(p.zones.length, 3 + Math.floor(b.heat / 3))
  let at = p.me.p
  let long = 0
  while (list.length < n) {
    const z = p.zones.filter((q) => !list.includes(q)).sort((x, y) => x.at.distanceTo(at) - y.at.distanceTo(at))[
      (b.seed + list.length) % 2 !== 0 && p.zones.length - list.length > 1 ? 1 : 0
    ]
    if (!z) {
      break
    }
    long += z.at.distanceTo(at) + 14
    at = z.at
    list.push(z)
  }
  p.clock = Math.round((long / 10.5 + 4 + n * 4) * clamp(1.32 - b.heat * 0.04, 0.72, 1.32))
  p.say('Dot', 'Clock is running. So should you.')
  const done = new Set<Zone>()
  p.through = (z) => {
    if (list.includes(z)) {
      done.add(z)
    }
  }
  try {
    while (done.size < list.length) {
      const z = must(list.find((q) => !done.has(q)))
      p.title = `Gaps ${done.size} of ${list.length}`
      p.aim = { p: into(p, z), text: z.name, kind: 'fly' }
      if (p.clock <= 0) {
        p.why = 'Cycle time exceeded'
        return false
      }
      yield
    }
  } finally {
    p.through = null
  }
  return true
}

function* gauge(p: Pirates, b: Bounty): Script {
  const z = zoneOf(p, b)
  const v = asked(p, b)
  const say = `${Math.round((v * 9) / 5) * 5} km/h`
  p.clock = 75
  p.hint(how('[Shift] boost', 'Hold Boost'), 4)
  p.say('Dot', `${z.size}, at ${say}. Go gauge or no-go.`)
  const flown = { through: false }
  p.through = (q) => {
    if (q !== z) {
      return
    }
    if (p.me.body.v >= v - 0.4) {
      flown.through = true
    } else {
      p.say('Dot', `${Math.round((p.me.body.v * 9) / 5) * 5}. Once more, and mean it.`)
    }
  }
  try {
    while (!flown.through) {
      p.title = `${z.name} at ${say}`
      p.aim = { p: into(p, z), text: z.size, kind: 'fly' }
      if (p.clock <= 0) {
        p.why = 'No-go'
        return false
      }
      yield
    }
  } finally {
    p.through = null
  }
  return true
}

function* raid(p: Pirates, b: Bounty): Script {
  const at = sky(p, (b.seed % 63) / 10, 0.4, 10, 5)
  const balloon = { p: at, size: 1.7, color: new Color(['#2e86ab', '#7a9e3c', '#8e5aa8'][b.seed % 3]) }
  p.balloons.push(balloon)
  const f = friendOf({ p: at }, 2.3, 130)
  p.friends.push(f)
  p.say(
    'Inspector',
    ['I came back for the other side of the form.', 'I left my pen up here.', 'Same view, new paperwork.'][b.seed % 3]!,
  )
  try {
    const waves = b.heat > 6 ? 3 : 2
    for (let i = 0; i < waves; i++) {
      const kinds = (
        b.heat > 4
          ? ['chamfer', 'burr', 'endmill']
          : b.heat > 1
            ? ['burr', 'fillet', 'chamfer']
            : ['burr', 'burr', 'fillet']
      ) as Array<PlaneId>
      const foes = p.wave(Math.min(5, 2 + i + Math.floor(b.heat / 4)), at, {
        skill: clamp(0.25 + b.heat * 0.03, 0, 0.65),
        hp: 16 + b.heat,
        kinds,
      })
      foes.forEach((w, k) => {
        w.mind = { do: 'hunt', who: () => (k % 2 === 0 && p.prey && w.p.distanceTo(p.me.p) < 40 ? p.prey : f) }
      })
      p.air.tones.alarm()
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
      yield* wait(p, 0.9)
    }
  } finally {
    p.balloons.splice(p.balloons.indexOf(balloon), 1)
  }
  p.say('Inspector', 'Approved. The view, I mean.')
  yield* wait(p, 0.6)
  return true
}

function* cutter(p: Pirates, b: Bounty): Script {
  const s = new Airship(p.air, thief(), true)
  const at = (b.seed % 63) / 10
  s.put(sky(p, at, 0.75, 11, 7), at + 1.6)
  s.path = [sky(p, at + 1.4, 0.6, 12, 7), sky(p, at + 2.8, 0.6, 11, 7), sky(p, at + 4.2, 0.6, 12, 7)]
  s.speed = 2 + Math.min(2, b.heat * 0.1)
  s.calm = clamp(2 - b.heat * 0.1, 0.9, 2)
  p.ships.push(s)
  p.say('Dot', 'Three payments behind. Take it apart politely.')
  const foes =
    b.heat > 1
      ? p.wave(Math.min(4, 1 + Math.floor(b.heat / 4)), s.p, {
          skill: 0.35,
          hp: 17,
          kinds: ['burr', 'chamfer'],
          far: 40,
        })
      : []
  for (const kind of ['gun', 'engine'] as const) {
    const all = s.bits.filter((q) => q.kind === kind).length
    for (let left = s.left(kind); left.length !== 0; left = s.left(kind)) {
      p.title = `${kind === 'gun' ? 'Guns' : 'Engines'} ${all - left.length} of ${all}`
      p.aim = { p: left.sort((x, y) => p.handy(x.p) - p.handy(y.p))[0]!.p, text: '', kind: 'shoot' }
      yield
    }
  }
  yield* blow(p, s)
  if (alive(foes).length !== 0 && !(yield* clear(p, foes, (left) => `Stragglers ${left}`))) {
    return false
  }
  yield* wait(p, 1)
  return true
}
