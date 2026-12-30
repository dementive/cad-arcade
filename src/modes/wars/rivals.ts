import { must } from '../../core/must'
import { AGES, CREWS, type KindId, type LevelId, NONE, type PerkId, type Role, type Upgrades } from './roster'
import type { Order, Sim } from './sim'
import { type Job, turretsOf } from './turrets'

/** How a shop is run. Every rival does it through the same doors and at the same prices as you. */
export interface Style {
  /** Taste for cheap, ranged, heavy. */
  mix: [number, number, number]
  /** How much of what comes in is put aside for the next age, 0..1. */
  save: number
  /** Gathers this much, in cheap workers' worth, at home before going; 0 sends everybody straight out. */
  wave: number
  /** What goes into its turret slots, in order, and from which second. */
  guns: Array<[Job, number]>
  /** How much it answers what you send instead of doing what it likes. */
  counter: number
  /** Turns round when losing by this much; 0 never. */
  retreat: number
  /** Never goes past the middle until this second. */
  camp?: number | undefined
  /** Uses the special as soon as there is this much (in cheap workers) to hit. */
  special: number
  /** Buys nothing in this window of every period: on break. */
  breaks?: [number, number] | undefined
  /** At least this long between two hires, on the normal level: they have to be found first. */
  gap?: number | undefined
  /** Waits for somebody else to have the next age first, until this second. */
  after?: number | undefined
}

const TASTE: Style = { mix: [1, 1, 1], save: 0.5, wave: 0, guns: [], counter: 0.3, retreat: 0, special: 4 }

export interface Rival {
  id: string
  name: string
  boss: string
  color: string
  dark: string
  /** Whose picture goes on the card. */
  face: KindId
  /** What the card says it does. True. */
  habit: string
  motto: string
  tip: string
  style: Style
  /** Bought between battles, like yours. */
  up: Partial<Upgrades>
  hello: string
  shouts: Array<string>
  won: Array<string>
  lost: Array<string>
}

export const RIVALS: Array<Rival> = [
  {
    id: 'dave',
    face: 'apprentice',
    name: 'Dave’s Garage',
    boss: 'Dave',
    color: '#e2553d',
    dark: '#8c2a1d',
    habit: 'One guy at a time. Buys every age second-hand, after you.',
    motto: '“Cash price. No receipts.”',
    tip: 'He sends singles. Two at once beats one, twice.',
    style: { ...TASTE, mix: [5, 1, 0.5], save: 0.42, counter: 0, special: 7, gap: 2.7, after: 270 },
    up: {},
    hello: 'Dave says he can do it cheaper. Dave has not seen the drawing.',
    shouts: [
      'Hold it with your hand, it is fine!',
      'I have a buddy with a lathe!',
      'It is only aluminum!',
      'Eyeball it!',
    ],
    won: ['Dave got the job. It will be ready “soon-ish”.'],
    lost: ['Dave has gone back to doing gates.'],
  },
  {
    id: 'bidder',
    face: 'button',
    name: 'Lowest Bidder LLC',
    boss: 'Purchasing',
    color: '#f0892b',
    dark: '#93480d',
    habit: 'Crowds of the cheapest. Always.',
    motto: '“Beat any quote by 1%.”',
    tip: 'A crowd of cheap people is what a big hammer is for.',
    style: { ...TASTE, mix: [9, 0.7, 0.3], save: 0.45, wave: 5, counter: 0, special: 5 },
    up: { income: 1 },
    hello: 'They quoted before they opened the file.',
    shouts: [
      'More people! Cheaper ones!',
      'Material? What material?',
      'It was not in the quote!',
      'Twelve men, one caliper!',
    ],
    won: ['They won on price. The parts are on a boat. Somewhere.'],
    lost: ['Turns out the lowest bid had a floor. They hit it.'],
  },
  {
    id: 'union',
    face: 'handwheel',
    name: 'Local 404',
    boss: 'The Steward',
    color: '#d93a6a',
    dark: '#7f1739',
    habit: 'Everybody together, between tea breaks.',
    motto: '“Break is at ten. And at eleven.”',
    tip: 'They stop for tea. You do not have to.',
    style: {
      ...TASTE,
      mix: [3, 1.6, 1.2],
      save: 0.5,
      wave: 9,
      counter: 0.1,
      retreat: 0.35,
      special: 6,
      breaks: [46, 13],
    },
    up: { walls: 1 },
    hello: 'They are in a meeting about whether to fight you.',
    shouts: ['Tools down! ... Tools up!', 'That is not in my job description!', 'All out!', 'Kettle is on!'],
    won: ['Motion carried. Your shop is now the canteen.'],
    lost: ['A strongly worded letter is on its way.'],
  },
  {
    id: 'reach',
    face: 'probe',
    name: 'Long Reach Tooling',
    boss: '12xD Dan',
    color: '#c94bd0',
    dark: '#6b1d74',
    habit: 'Stays far away and throws.',
    motto: '“It only chatters a little.”',
    tip: 'Throwers hate it when somebody actually arrives.',
    style: {
      ...TASTE,
      mix: [1.6, 4, 0.8],
      save: 0.45,
      wave: 7,
      guns: [['long', 70]],
      counter: 0.1,
      retreat: 0.4,
      special: 5,
    },
    up: { walls: 1, twists: ['oilcan'] },
    hello: 'Their shortest tool is 200 mm. It is the drill for the short holes.',
    shouts: ['More stickout!', 'Do not get close to it!', 'It is supposed to sing!', 'Tap it, it will stop!'],
    won: ['Hit from 12 diameters away. With taper.'],
    lost: ['Snapped at the shank. Everybody saw it coming.'],
  },
  {
    id: 'iso',
    face: 'oilcan',
    name: 'ISO 9001 & Sons',
    boss: 'The Auditor',
    color: '#c9a227',
    dark: '#6e5610',
    habit: 'Builds everything first, then comes.',
    motto: '“We have a procedure for that.”',
    tip: 'They do nothing for minutes. Use the minutes.',
    style: {
      ...TASTE,
      mix: [1.6, 2.2, 1.8],
      save: 0.7,
      wave: 9,
      guns: [
        ['quick', 30],
        ['splash', 150],
        ['long', 300],
      ],
      counter: 0.4,
      retreat: 0.5,
      camp: 105,
      special: 5,
    },
    up: { income: 2, walls: 1, start: 2, twists: ['oldhand', 'oilcan'] },
    hello: 'Before the battle: form 27-B, in three copies.',
    shouts: ['Is that calibrated?', 'Where is your traveler?', 'Sign here before the attack!', 'That is a finding!'],
    won: ['Major nonconformance: you.'],
    lost: ['Certificate withdrawn. The frame was nice.'],
  },
  {
    id: 'heavy',
    face: 'oldhand',
    name: 'Heavy Cuts Inc.',
    boss: 'Big Marge',
    color: '#b8433a',
    dark: '#5a1712',
    habit: 'Saves up for the biggest thing going.',
    motto: '“If it smokes, it is cutting.”',
    tip: 'Heavy, slow, and nobody can duck. Throw things.',
    style: { ...TASTE, mix: [1.1, 0.4, 6], save: 0.55, guns: [['splash', 90]], counter: 0.05, special: 4 },
    up: { income: 2, walls: 2, twists: ['oldhand', 'kneemill'] },
    hello: 'Ten millimeters deep, full width, no questions.',
    shouts: ['DEEPER!', 'Who said finishing pass?', 'Lean on it!', 'That noise is NORMAL!'],
    won: ['They took it all off in one pass. Including you.'],
    lost: ['Spindle load 180%. Then silence.'],
  },
  {
    id: 'aero',
    face: 'programmer',
    name: 'Chase Aerospace',
    boss: 'The Roadmap',
    color: '#e06a9b',
    dark: '#84304f',
    habit: 'Runs for the next age, thin in between.',
    motto: '“Five-axis by Friday.”',
    tip: 'They are always one age ahead and three people short. Visit early.',
    style: {
      ...TASTE,
      mix: [2, 1.6, 1],
      save: 1,
      counter: 0.4,
      retreat: 0.3,
      guns: [
        ['quick', 40],
        ['long', 240],
      ],
      special: 4,
    },
    up: { income: 3, start: 2, twists: ['programmer', 'vmc'] },
    hello: 'They already have a slide about beating you.',
    shouts: ['Phase two!', 'It simulated beautifully!', 'We pivot at dawn!', 'Titanium! Everything titanium!'],
    won: ['You have been disrupted.'],
    lost: ['Out of runway. Lovely slides.'],
  },
  {
    id: 'oem',
    face: 'cell',
    name: 'The OEM',
    boss: 'Vendor Portal',
    color: '#7a4fd0',
    dark: '#35206b',
    habit: 'Answers exactly what you send.',
    motto: '“Net 120. Take it or leave it.”',
    tip: 'It always answers your last idea. So have two.',
    style: {
      ...TASTE,
      mix: [1.4, 1.4, 1.2],
      save: 0.65,
      wave: 6,
      guns: [
        ['quick', 60],
        ['splash', 170],
        ['long', 330],
      ],
      counter: 1,
      retreat: 0.55,
      special: 6,
    },
    up: { income: 3, walls: 2, start: 2, twists: ['apprentice', 'coolant', 'trunnion', 'cobot', 'cell'] },
    hello: 'Your account manager has been replaced by a form.',
    shouts: ['Your password has expired.', 'Please re-submit in PDF/A.', 'We need it 5% cheaper.', 'Ticket closed.'],
    won: ['Your quote has been declined. No reason was given.'],
    lost: ['The portal is down for maintenance. For good.'],
  },
]

const MIXES = ['Holdings', 'Group', 'Partners', 'Reunited', '& Co.', 'Europe', '2.0', 'Private Equity']
/** After the ladder: two of them merge, and the merger has money. */
const merged = (n: number): Rival => {
  const a = RIVALS[(n * 3 + 1) % 8]!
  const b = RIVALS[(n * 5 + 6) % 8 === (n * 3 + 1) % 8 ? (n + 2) % 8 : (n * 5 + 6) % 8]!
  const avg = (i: 0 | 1 | 2) => (a.style.mix[i] + b.style.mix[i]) / 2
  const mix: Style['mix'] = [avg(0), avg(1), avg(2)]
  const lift = Math.min(5, 2 + Math.floor(n / 2))
  return {
    ...a,
    id: `endless${n}`,
    name: `${a.name.split(' ')[0]!} ${b.name.split(' ')[0]!} ${MIXES[n % MIXES.length]!}`
      .replace('Dave’s', 'Dave')
      .replace('Local', '404'),
    habit: `${a.habit.split('.')[0]!}, and ${b.habit[0]!.toLowerCase()}${b.habit.slice(1)}`,
    motto: `“Synergies. ${n + 1} of them.”`,
    tip: 'Two bad habits, one parking lot.',
    color: n % 2 !== 0 ? a.color : b.color,
    dark: n % 2 !== 0 ? a.dark : b.dark,
    style: {
      ...a.style,
      mix,
      save: Math.max(a.style.save, b.style.save),
      wave: Math.max(a.style.wave, b.style.wave),
      guns: a.style.guns.length !== 0 ? a.style.guns : b.style.guns,
      counter: Math.max(0.35, a.style.counter, b.style.counter),
      breaks: undefined,
    },
    up: {
      income: lift,
      walls: lift,
      start: lift,
      twists: CREWS.flat()
        .map((k) => k.id)
        .filter((_, i) => (i * 7 + n) % 15 < 4 + n),
    },
    shouts: [...a.shouts, ...b.shouts],
    hello: 'They merged. Nobody was asked.',
  }
}
export const rivalAt = (rung: number) => (rung < RIVALS.length ? RIVALS[rung]! : merged(rung - RIVALS.length))

/** What they have bought by now: a bit less on the easy level, a bit more on the hard one. Never more than you could. */
export const kitOf = (r: Rival, level: LevelId): Upgrades => {
  const extra = level === 'hard' ? 2 : level === 'easy' ? -2 : 0
  const n = (id: PerkId) => Math.max(0, Math.min(5, (r.up[id] ?? 0) + extra))
  return {
    ...NONE,
    income: n('income'),
    walls: n('walls'),
    start: n('start'),
    twists: level === 'easy' ? [] : (r.up.twists ?? []),
  }
}
/** Seconds between two thoughts, and how often it dithers. */
interface Wits {
  think: number
  idle: number
  slow: number
}
const WITS: Record<LevelId, Wits> = {
  easy: { think: 1.9, idle: 0.42, slow: 1.5 },
  normal: { think: 0.9, idle: 0.12, slow: 1 },
  hard: { think: 0.45, idle: 0, slow: 0.45 },
}

const ROLES: Array<Role> = ['cheap', 'ranged', 'heavy']
/** The answer to each: heavy for a cheap crowd, cheap for throwers, throwers for the heavies. */
const ANSWER: Record<Role, number> = { cheap: 2, ranged: 0, heavy: 1 }

/** Runs a shop. Used by the rivals, and by the bots that test the balance. */
export class Brain {
  private wait = 0
  private pick: number | null = null
  private out = false
  private gone = 0
  private last = -9
  /** Says what it is doing, for the checks. */
  mood = ''
  readonly sim: Sim
  readonly team: 0 | 1
  readonly style: Style
  readonly wits: Wits
  constructor(sim: Sim, team: 0 | 1, style: Style, wits = WITS.normal) {
    this.sim = sim
    this.team = team
    this.style = style
    this.wits = wits
  }
  static for(sim: Sim, team: 0 | 1, r: Rival, level: LevelId) {
    return new Brain(sim, team, r.style, WITS[level])
  }

  step(dt: number) {
    const { sim, team } = this
    if (sim.over !== null) {
      return
    }
    this.wait -= dt
    if (this.wait > 0) {
      return
    }
    this.wait = this.wits.think * (0.75 + sim.rnd() * 0.5)
    const { style } = this
    const me = sim.sides[team]
    const foe = team !== 0 ? 0 : 1
    const [mine, theirs] = [sim.of(team), sim.of(foe)]
    const unit = CREWS[me.age]![0].cost
    const worth = (list: typeof mine) => list.reduce((n, u) => n + u.k.cost * (0.35 + (0.65 * u.hp) / u.max), 0) / unit
    const [a, b] = [worth(mine), worth(theirs)]
    const near = theirs.reduce((m, u) => Math.min(m, sim.prog(team, u.s)), Infinity)
    const close = theirs.filter((u) => sim.prog(team, u.s) < 50)
    const danger = near < 50 && worth(close) > a * 0.8

    // The special: on a crowd, or on whoever is at the door.
    if (me.charge >= 1) {
      const s = AGES[me.age]!.special.id
      const enough =
        s === 'simul' || s === 'dark'
          ? a > style.special && b > 2 && sim.front(team) + sim.front(foe) > sim.lane.L - 30
          : b > style.special || (danger && close.length > 1)
      if (enough) {
        sim.special(team)
      }
    }
    this.orders(a, b, near)

    if (sim.rnd() < this.wits.idle) {
      return
    }
    if (style.breaks && sim.time % style.breaks[0] > style.breaks[0] - style.breaks[1] && !danger) {
      this.mood = 'tea'
      return
    }

    const next = AGES[me.age + 1]
    if (
      next &&
      me.xp >= next.xp * 0.86 &&
      !(style.after !== undefined && style.after !== 0 && sim.time < style.after && sim.sides[foe].age <= me.age)
    ) {
      if (sim.canAge(team) === 'ok' && !(danger && a < b * 0.6)) {
        sim.age(team)
        this.pick = null
        return
      }
      // Puts money aside, more the closer it is, unless somebody is at the door.
      if (!danger && me.money < sim.toll(team) && (style.save >= 1 || a > b * (1.25 - style.save))) {
        this.mood = 'saving'
        return
      }
    }
    if (!danger && this.arm(a > b * 0.7)) {
      return
    }

    if (style.gap !== undefined && style.gap !== 0 && !danger && sim.time - this.last < style.gap * this.wits.slow) {
      return
    }
    if (this.pick === null) {
      const crew = CREWS[me.age]!
      const seen = [0, 0, 0]
      for (const u of theirs) {
        seen[ANSWER[u.k.role]]! += u.k.cost
      }
      const total = seen[0]! + seen[1]! + seen[2]! !== 0 ? seen[0]! + seen[1]! + seen[2]! : 1
      const sum = style.mix[0] + style.mix[1] + style.mix[2]
      const have = ROLES.map((r) => mine.reduce((n, u) => n + (u.k.role === r ? u.k.cost : 0), 0))
      const all = have[0]! + have[1]! + have[2]! + 1
      // What it would like more of: its taste, bent towards an answer, less what it already has.
      const want = ROLES.map(
        (_, i) =>
          (style.mix[i]! / sum) * (1 - style.counter) +
          (seen[i]! / total) * style.counter -
          (have[i]! / all) * 0.8 +
          sim.rnd() * 0.25,
      )
      this.pick = want.indexOf(Math.max(...want))
      // Nobody to stand in front: somebody cheap first.
      if (danger && me.money < crew[this.pick]!.cost) {
        this.pick = 0
      }
      if (this.pick === 1 && !mine.some((u) => u.k.role !== 'ranged') && style.mix[1] < 4) {
        this.pick = 0
      }
    }
    if (danger && me.money < CREWS[me.age]![this.pick]!.cost) {
      this.pick = 0
    }
    if (sim.hire(team, this.pick)) {
      this.last = sim.time
      this.pick = null
      if (me.money > unit * 4) {
        this.wait = 0.25
      }
    } else if (sim.why(team, this.pick) === 'cool' && me.money > unit * 3) {
      for (const i of [0, 1, 2]) {
        if (i !== this.pick && style.mix[i]! > 0.6 && sim.hire(team, i)) {
          break
        }
      }
    }
  }

  /** Buys slots and turrets, and better ones after an age. True while it puts money aside for one. */
  private arm(calm: boolean) {
    const { sim, team } = this
    const me = sim.sides[team]
    for (const [i, [job, from]] of this.style.guns.entries()) {
      if (sim.time < from) {
        break
      }
      if (me.slots.length <= i) {
        if (!sim.buySlot(team)) {
          return calm
        }
      }
      const now = me.slots[i]
      const want = must(turretsOf[me.age]!.find((t) => t.job === job))
      if (now && (now.k.age === me.age || me.money < sim.gunCost(team, i, want.id) * 1.6)) {
        continue
      }
      if (!sim.buyGun(team, i, want.id)) {
        return calm
      }
    }
    return false
  }

  private give(o: Order) {
    if (this.sim.sides[this.team].order !== o) {
      this.sim.order(this.team, o)
    }
  }
  private orders(a: number, b: number, near: number) {
    const { sim, team, style } = this
    if (style.camp !== undefined && style.camp !== 0 && sim.time < style.camp) {
      this.mood = 'camping'
      const x = sim.sides[team]
      if (x.order === 'attack' && a > 1 && sim.front(team) > 44) {
        sim.order(team, 'hold')
      }
      return
    }
    if (style.wave === 0 && style.retreat === 0) {
      this.give('attack')
      return
    }
    if (this.out) {
      this.gone += this.wits.think
      const lost = style.retreat !== 0 && a < b * style.retreat && this.gone > 6 && sim.front(team) < sim.lane.L * 0.75
      if (a < 1.2 || lost) {
        this.out = false
        this.gone = 0
        if (style.wave !== 0) {
          this.give('back')
        }
      } else {
        this.give('attack')
      }
    } else if (a >= Math.min(style.wave, 5 + sim.time / 30) || (near < 46 && a > b) || sim.of(team).length >= 20) {
      this.out = true
      this.give('attack')
    } else {
      this.give('back')
    }
  }
}

/** Shops that try the balance: how different people would play. */
export const TESTERS = {
  sensible: {
    ...TASTE,
    mix: [2, 1.6, 1.2],
    save: 0.6,
    counter: 0.6,
    wave: 4,
    retreat: 0.35,
    guns: [
      ['quick', 80],
      ['splash', 200],
    ],
    special: 5,
  },
  spender: { ...TASTE, mix: [2, 1.4, 1], save: 0.1 },
  saver: { ...TASTE, mix: [2, 1.4, 1], save: 1 },
  cheap: { ...TASTE, mix: [1, 0, 0], counter: 0 },
  ranged: { ...TASTE, mix: [0.05, 1, 0], counter: 0 },
  heavy: { ...TASTE, mix: [0, 0, 1], counter: 0 },
  masher: { ...TASTE, mix: [2, 1.4, 0.6], save: 0.35, counter: 0, special: 1 },
} satisfies Record<string, Style>
const TESTERS_BY_NAME: Record<string, Style | undefined> = TESTERS
/** One of them by the name it is asked for by. */
export const testerNamed = (name: string) => TESTERS_BY_NAME[name]
