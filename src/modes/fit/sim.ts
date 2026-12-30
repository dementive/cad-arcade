/**
 * The rules, without a picture: plain numbers in small steps, so whole rounds can be played in node.
 *
 * Everybody has land and one pool of people. People grow by themselves, faster with more land, and stop when the land is
 * full. There is one order: send a share of them at one neighbour, or at the empty land. They push the border forward,
 * closest to where they were told to go first, and pay for every piece they take. What is left over comes home.
 */
import { must } from '../../core/must'
import { seeded } from '../../core/random'

interface Way {
  to: number
  /** Millimetres of shared border, and how much of it runs along a sharp edge of the part, 0 to 1. */
  length: number
  sharp: number
}
export interface Board {
  cells: Array<{
    /** 1 for an average one. */ size: number
    /** Millimetres across. */ wide: number
    /** Millimetres round. */ round: number
    at: [number, number, number]
    ways: Array<Way>
    group: number
  }>
  groups: Array<Array<number>>
  /** Total of all sizes, and the width of an average cell in mm. */
  size: number
  wide: number
}

export const NOBODY = -1
export const YOU = 0
const WIN = 0.6
/** The ship date: from here on less of the part will do. */
const DUE = 390
const needed = (time: number) => (time < DUE ? WIN : Math.max(0.25, WIN - 0.05 * (1 + Math.floor((time - DUE) / 20))))

/** The numbers behind it all, found by letting bots play. */
export const RULES = {
  /** People who fit on an average piece of land, and on none at all. */
  room: 20,
  desk: 34,
  /** How fast they grow, per second: by land, and from nothing. */
  grow: 0.52,
  seed: 0.9,
  /** How much slower they come the fuller it gets: 1 from the start, 2 only near the end. */
  tired: 1,
  /** What empty land costs. */
  empty: 7,
  /** What land costs that belongs to somebody: something for the walk, and most of as many as stand on it. Whoever comes has the edge. */
  walk: 2,
  stand: 0.8,
  /** The part of the people on lost land that is lost with it. */
  loss: 1,
  /** Across a sharp edge of the part it is harder and slower. */
  edge: 0.4,
  /** A whole feature in one hand: its land counts for more, and is harder to take. */
  bonus: 0.6,
  hold: 1.2,
  /** How fast a border moves, mm per second. */
  speed: 5.4,
}

export interface Push {
  id: number
  who: number
  /** Whose land, or NOBODY for the empty land. */
  target: number
  /** Still walking, and how many were sent in all. */
  n: number
  sent: number
  /** The cell they head for, or -1 for everywhere at once. */
  aim: number
  taken: number
  age: number
}

export type Happening =
  | { type: 'push'; push: Push; n: number }
  | { type: 'done'; push: Push }
  | { type: 'take'; cell: number; who: number; from: number; before: number }
  | { type: 'cut'; who: number; by: number; cells: number }
  | { type: 'group'; group: number; who: number }
  | { type: 'broken'; group: number; who: number }
  | { type: 'out'; who: number; by: number; place: number }
  | { type: 'due'; need: number }
  | { type: 'end'; who: number }

export class Game {
  time = 0
  /** By cell: whose it is, who is taking it, how far along that is, from which cell, and whether it falls by itself. */
  readonly owner: Int16Array
  readonly taker: Int16Array
  readonly done: Float32Array
  readonly via: Int16Array
  private free: Uint8Array
  private readonly busy: Uint8Array
  /** By side. */
  readonly people: Float64Array
  readonly land: Float64Array
  readonly bonus: Float64Array
  readonly count: Int32Array
  readonly out: Array<boolean>
  /** The place somebody ended up in, once out. */
  readonly place: Array<number>
  pushes: Array<Push> = []
  /** Who has the whole of each group. */
  readonly held: Int16Array
  winner: number | null = null
  /** Share of the part that wins, right now. */
  need = WIN
  events: Array<Happening> = []
  /** Which cells the player cannot see. The picture fills it in; Night Shift reads it, like anybody who looks at the screen. */
  readonly hidden: Uint8Array
  tally: Array<{ orders: number; taken: number; fell: number; lost: number; best: number; beat: number }>
  private next = 1
  private look = 0
  /** Sides still in it. */
  left: number
  readonly board: Board
  readonly sides: number
  readonly random: () => number
  readonly vigor: Array<number>
  constructor(
    board: Board,
    sides: number,
    starts: Array<number>,
    random: () => number = Math.random,
    vigor: Array<number> = [],
  ) {
    this.board = board
    this.sides = sides
    this.random = random
    this.vigor = vigor
    const n = board.cells.length
    this.owner = new Int16Array(n).fill(NOBODY)
    this.taker = new Int16Array(n).fill(NOBODY)
    this.via = new Int16Array(n).fill(-1)
    this.done = new Float32Array(n)
    this.free = new Uint8Array(n)
    this.busy = new Uint8Array(n)
    this.hidden = new Uint8Array(n)
    this.people = new Float64Array(sides).fill(26)
    this.land = new Float64Array(sides)
    this.bonus = new Float64Array(sides)
    this.count = new Int32Array(sides)
    this.held = new Int16Array(board.groups.length).fill(NOBODY)
    this.out = Array.from({ length: sides }, () => false)
    this.place = Array.from({ length: sides }, () => 0)
    this.tally = Array.from({ length: sides }, () => ({ orders: 0, taken: 0, fell: 0, lost: 0, best: 0, beat: 0 }))
    this.left = sides
    starts.forEach((c, who) => {
      if (c >= 0) {
        this.give(c, who)
      }
    })
  }
  /** Somebody has won. Read afresh: taking a cell can end it. */
  private ended() {
    return this.winner !== null
  }
  private give(cell: number, who: number) {
    const { size } = this.board.cells[cell]!
    const before = this.owner[cell]!
    if (before >= 0) {
      this.land[before]! -= size
      this.count[before]!--
    }
    this.owner[cell] = who
    if (who < 0) {
      return
    }
    this.land[who]! += size
    this.count[who]!++
    this.tally[who]!.best = Math.max(this.tally[who]!.best, this.land[who]! / this.board.size)
  }
  /** Puts somebody on the board before the round starts, or moves them. */
  settle(who: number, cell: number) {
    const old = this.owner.indexOf(who)
    if (this.owner[cell] !== NOBODY) {
      return false
    }
    if (old >= 0) {
      this.give(old, NOBODY)
    }
    this.give(cell, who)
    return true
  }
  share(who: number) {
    return this.land[who]! / this.board.size
  }
  /** Most people that have room. */
  cap(who: number) {
    return RULES.desk + RULES.room * (this.land[who]! + this.bonus[who]! * RULES.bonus)
  }
  /** People more per second, right now. */
  growth(who: number) {
    const full = this.people[who]! / this.cap(who)
    return (
      (RULES.seed + RULES.grow * (this.land[who]! + this.bonus[who]! * RULES.bonus)) *
      Math.max(0, 1 - full ** RULES.tired) *
      (this.vigor[who] ?? 1)
    )
  }
  /** What one piece of land costs whoever takes it. */
  price(cell: number, sharp: number) {
    const o = this.owner[cell]!
    const { size, group } = this.board.cells[cell]!
    const rough = 1 + RULES.edge * sharp
    if (o < 0) {
      return size * RULES.empty * rough
    }
    return (
      size *
      (RULES.walk + (RULES.stand * this.people[o]!) / Math.max(1, this.land[o]!)) *
      rough *
      (this.held[group] === o ? RULES.hold : 1)
    )
  }
  /** Does `who` have a border with `target`? */
  touches(who: number, target: number) {
    const { cells } = this.board
    for (let c = 0; c < cells.length; c++) {
      if (this.owner[c] === target) {
        for (const w of cells[c]!.ways) {
          if (this.owner[w.to] === who) {
            return true
          }
        }
      }
    }
    return false
  }
  private apart(a: number, b: number) {
    const [p, q] = [this.board.cells[a]!.at, this.board.cells[b]!.at]
    return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
  }
  /** What `n` people would take, closest to `aim` first, if nobody did anything else. */
  preview(who: number, target: number, n: number, aim: number): Array<number> {
    const { cells } = this.board
    const got: Array<number> = []
    const seen = new Set<number>()
    const front: Array<{ c: number; d: number; sharp: number }> = []
    const offer = (c: number, sharp: number) => {
      if (this.owner[c] !== target || seen.has(c)) {
        return
      }
      seen.add(c)
      front.push({ c, d: aim < 0 ? 0 : this.apart(c, aim), sharp })
    }
    for (let c = 0; c < cells.length; c++) {
      if (this.owner[c] === who) {
        for (const w of cells[c]!.ways) {
          offer(w.to, w.sharp)
        }
      }
    }
    while (front.length !== 0) {
      let k = 0
      for (let i = 1; i < front.length; i++) {
        if (front[i]!.d < front[k]!.d) {
          k = i
        }
      }
      const { c, sharp } = front.splice(k, 1)[0]!
      const price = this.price(c, sharp)
      if (price > n) {
        break
      }
      n -= price
      got.push(c)
      for (const w of cells[c]!.ways) {
        offer(w.to, w.sharp)
      }
    }
    return got
  }
  /** The one and only order in the game, for people and bots alike. */
  order(who: number, target: number, share: number, aim = -1) {
    if (this.winner !== null || this.out[who] || who === target) {
      return null
    }
    const n = Math.floor(this.people[who]! * share)
    if (n < 1 || !this.touches(who, target)) {
      return null
    }
    this.people[who]! -= n
    let push = this.pushes.find((p) => p.who === who && p.target === target)
    if (push) {
      push.n += n
      push.sent += n
      push.aim = aim
    } else {
      push = { id: this.next++, who, target, n, sent: n, aim, taken: 0, age: 0 }
      this.pushes.push(push)
    }
    this.tally[who]!.orders++
    this.events.push({ type: 'push', push, n })
    return push
  }
  /** Come home. What was half taken goes back. */
  recall(push: Push) {
    if (!this.pushes.includes(push)) {
      return
    }
    this.people[push.who]! += push.n
    this.pushes = this.pushes.filter((p) => p !== push)
    this.events.push({ type: 'done', push })
  }
  /** People that others are sending at somebody right now. */
  against(who: number) {
    let n = 0
    for (const p of this.pushes) {
      if (p.target === who) {
        n += p.n
      }
    }
    return n
  }

  step(dt: number) {
    if (this.winner !== null) {
      return
    }
    this.time += dt
    const { board, owner, taker, done, busy, people } = this
    const { cells } = board
    for (let s = 0; s < this.sides; s++) {
      if (!this.out[s]) {
        people[s]! += this.growth(s) * dt
      }
    }

    // Two sides pushing at each other meet in the middle.
    for (const a of this.pushes) {
      if (a.target < a.who) {
        continue
      }
      const b = this.pushes.find((p) => p.who === a.target && p.target === a.who)
      if (!b) {
        continue
      }
      const k = Math.min(a.n, b.n, Math.min(a.n, b.n) * dt * 1.6 + dt * 4)
      a.n -= k
      b.n -= k
      this.tally[a.who]!.lost += k
      this.tally[b.who]!.lost += k
    }

    // Every piece of land that somebody could be taking, by who that is.
    busy.fill(0)
    const fronts = new Map<Push, Array<{ c: number; border: number; sharp: number; from: number; d: number }>>()
    for (const p of this.pushes) {
      fronts.set(p, [])
      p.age += dt
    }
    if (this.pushes.length !== 0) {
      const by = new Map<number, Push>()
      for (const p of this.pushes) {
        by.set(p.who * 1024 + p.target + 1, p)
      }
      for (let c = 0; c < cells.length; c++) {
        const o = owner[c]!
        for (const w of cells[c]!.ways) {
          const who = owner[w.to]!
          if (who < 0 || who === o) {
            continue
          }
          const p = by.get(who * 1024 + o + 1)
          if (!p) {
            continue
          }
          const list = must(fronts.get(p))
          const last = list[list.length - 1]
          if (last?.c === c) {
            // More of the same border; they come from where it is longest.
            if (w.length > last.border) {
              last.from = w.to
            }
            last.sharp = (last.sharp * last.border + w.sharp * w.length) / (last.border + w.length)
            last.border += w.length
          } else {
            const old = list.find((f) => f.c === c)
            if (!old) {
              list.push({ c, border: w.length, sharp: w.sharp, from: w.to, d: 0 })
            } else {
              old.border += w.length
            }
          }
        }
      }
    }
    for (const [push, front] of fronts) {
      const { who, target } = push
      let best = Infinity
      for (const f of front) {
        f.d = push.aim < 0 ? 0 : this.apart(f.c, push.aim)
        best = Math.min(best, f.d)
      }
      // The more there are, the wider they go; the closest to the aim has first call on the people.
      const price =
        target < 0 ? RULES.empty : RULES.walk + (RULES.stand * people[target]!) / Math.max(1, this.land[target]!)
      const breadth = push.aim < 0 ? Infinity : board.wide * (1.3 + 0.95 * Math.sqrt(push.n / price))
      front.sort(
        (a, b) => (taker[b.c] === who ? done[b.c]! * 40 : 0) - (taker[a.c] === who ? done[a.c]! * 40 : 0) + a.d - b.d,
      )
      let budget = push.n
      let going = false
      const force = Math.min(
        2,
        Math.max(0.55, 0.55 + 0.4 * Math.log2(1 + push.n / ((target < 0 ? 0 : people[target]!) + 8))),
      )
      const pace = RULES.speed * (target < 0 ? 1.5 : force) * (1 + 3 * this.share(who))
      for (const f of front) {
        const { c } = f
        if (
          (busy[c] ?? 0) !== 0 ||
          (this.free[c] ?? 0) !== 0 ||
          (taker[c] !== who && taker[c]! >= 0) ||
          f.d > best + breadth
        ) {
          continue
        }
        const cost = this.price(c, f.sharp)
        const rest = cost * (1 - done[c]!)
        if (rest > budget) {
          continue
        }
        budget -= rest
        going = true
        busy[c] = 1
        const cell = cells[c]!
        const step = Math.min(
          1 - done[c]!,
          (dt * pace * (0.5 + 1.5 * Math.min(1, f.border / cell.round))) / (cell.wide * (1 + RULES.edge * f.sharp)),
        )
        if (taker[c] !== who) {
          taker[c] = who
          this.via[c] = f.from
        }
        done[c]! += step
        push.n = Math.max(0, push.n - step * cost)
        this.tally[who]!.lost += step * cost
        if (target >= 0) {
          const gone = Math.min(
            people[target]!,
            (step * cell.size * RULES.loss * people[target]!) / Math.max(1, this.land[target]!),
          )
          people[target]! -= gone
          this.tally[target]!.lost += gone
        }
        if (done[c]! >= 1 - 1e-6) {
          push.taken++
          this.take(c, who)
        }
        if (this.ended()) {
          return
        }
      }
      if (!going || push.n < 0.5) {
        people[who]! += push.n
        push.n = -1
        this.events.push({ type: 'done', push })
      }
    }
    if (this.pushes.some((p) => p.n < 0 || this.out[p.who])) {
      this.pushes = this.pushes.filter((p) => p.n >= 0 && !this.out[p.who])
    }

    // Land that is cut off falls by itself; what nobody works on any more goes back.
    for (let c = 0; c < cells.length; c++) {
      if ((this.free[c] ?? 0) !== 0) {
        if (owner[c] === taker[c]) {
          this.free[c] = 0
          continue
        }
        done[c]! += (dt * 26) / cells[c]!.wide
        if (done[c]! >= 1) {
          this.take(c, taker[c]!)
        }
        if (this.ended()) {
          return
        }
      } else if ((busy[c] ?? 0) === 0 && done[c]! > 0) {
        done[c] = Math.max(0, done[c]! - dt * 1.3)
        if ((done[c] ?? 0) === 0) {
          taker[c] = NOBODY
        }
      }
    }
    if ((this.look -= dt) < 0) {
      this.look = 0.5
      this.enclosed()
    }
    const need = needed(this.time)
    if (need < this.need) {
      this.need = need
      this.events.push({ type: 'due', need })
      const top = this.lead()
      if (this.share(top) >= need) {
        this.end(top)
      }
    }
  }
  /** Whoever has most. */
  lead() {
    let top = 0
    for (let s = 1; s < this.sides; s++) {
      if (this.land[s]! > this.land[top]!) {
        top = s
      }
    }
    return top
  }
  /** Everybody still in it, most land first. */
  ranking() {
    return Array.from({ length: this.sides }, (_, i) => i)
      .filter((s) => !this.out[s])
      .sort((a, b) => this.land[b]! - this.land[a]!)
  }

  private take(cell: number, who: number) {
    const { owner, done, taker } = this
    const before = owner[cell]!
    const from = this.via[cell]!
    this.free[cell] = 0
    done[cell] = 0
    taker[cell] = NOBODY
    this.give(cell, who)
    this.tally[who]!.taken++
    if (before >= 0) {
      this.tally[before]!.fell++
    }
    this.events.push({ type: 'take', cell, who, from, before })
    const g = this.board.cells[cell]!.group
    const members = this.board.groups[g]!
    const size = () => members.reduce((s, c) => s + this.board.cells[c]!.size, 0)
    if (this.held[g]! >= 0 && this.held[g] !== who) {
      const was = this.held[g]!
      this.bonus[was]! -= size()
      this.held[g] = NOBODY
      this.events.push({ type: 'broken', group: g, who: was })
    }
    if (this.held[g]! < 0 && members.every((c) => owner[c] === who)) {
      this.held[g] = who
      this.bonus[who]! += size()
      this.events.push({ type: 'group', group: g, who })
    }
    if (before >= 0 && (this.count[before] ?? 0) === 0) {
      this.out[before] = true
      this.place[before] = this.left--
      this.tally[who]!.beat++
      // Whoever is left over there now works here.
      this.people[who]! += Math.max(0, this.people[before]!) * 0.5 + 6
      this.people[before] = 0
      this.pushes = this.pushes.filter((p) => p.who !== before || (this.events.push({ type: 'done', push: p }), false))
      this.events.push({ type: 'out', who: before, by: who, place: this.place[before] })
    }
    if (this.share(who) >= this.need || this.left === 1) {
      this.end(who)
    } else if (before === YOU && this.out[YOU]) {
      this.end(this.lead())
    }
  }
  /** Land with one and the same neighbour all round it: cut off from its owner, or empty, or hopelessly small. It falls by itself. */
  private enclosed() {
    const { cells } = this.board
    const { owner, people } = this
    const seen = new Uint8Array(cells.length)
    const main = new Map<number, number>()
    const found: Array<{ who: number; by: number; list: Array<number>; size: number }> = []
    for (let s = 0; s < cells.length; s++) {
      if ((seen[s] ?? 0) !== 0) {
        continue
      }
      const who = owner[s]!
      const list = [s]
      seen[s] = 1
      let by = -2
      let size = 0
      for (let q = 0; q < list.length; q++) {
        const c = list[q]!
        size += cells[c]!.size
        for (const w of cells[c]!.ways) {
          const o = owner[w.to]!
          if (o === who) {
            if ((seen[w.to] ?? 0) === 0) {
              seen[w.to] = 1
              list.push(w.to)
            }
          } else {
            by = by === -2 || by === o ? o : -3
          }
        }
      }
      if (size > (main.get(who) ?? 0)) {
        main.set(who, size)
      }
      if (by >= 0) {
        found.push({ who, by, list, size })
      }
    }
    for (const { who, by, list, size } of found) {
      const small =
        who < 0
          ? list.length <= 9
          : size < (main.get(who) ?? 0)
            ? true
            : who !== YOU && this.land[by]! > size * 3 && people[by]! > people[who]! * 2.5
      if (!small || list.every((c) => (this.free[c] ?? 0) !== 0 && this.taker[c] === by)) {
        continue
      }
      if (who >= 0 && list.length > 1) {
        this.events.push({ type: 'cut', who, by, cells: list.length })
      }
      for (const c of list) {
        this.free[c] = 1
        if (this.taker[c] !== by) {
          this.taker[c] = by
          this.done[c] = 0
          this.via[c] = cells[c]!.ways.find((w) => owner[w.to] === by)?.to ?? cells[c]!.ways[0]!.to
        }
      }
    }
  }
  private end(who: number) {
    if (this.winner !== null) {
      return
    }
    this.winner = who
    this.events.push({ type: 'end', who })
  }
}

/** Steps over the land from one place to every other. */
const hops = (board: Board, from: number) => {
  const d = new Int16Array(board.cells.length).fill(32000)
  d[from] = 0
  const queue = [from]
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q]!
    for (const w of board.cells[c]!.ways) {
      if (d[w.to] === 32000) {
        d[w.to] = d[c]! + 1
        queue.push(w.to)
      }
    }
  }
  return d
}
/**
 * Starting places, spread over the whole part. The first one is the player's and has a little more air round it;
 * `like` says how good a place is for that.
 */
export const startsFor = (
  board: Board,
  sides: number,
  random: () => number,
  like: (cell: number) => number = () => 0,
): Array<number> => {
  const n = board.cells.length
  const fit = board.cells.map((c, i) => (c.ways.length >= 3 && c.size > 0.55 ? i : -1)).filter((i) => i >= 0)
  const pool = fit.length >= sides * 2 ? fit : board.cells.map((_, i) => i)
  let first = pool[0]!
  let top = -Infinity
  for (let k = 0; k < 24; k++) {
    const c = pool[Math.floor(random() * pool.length)]!
    const v = like(c) + random() * 0.4
    if (v > top) {
      top = v
      first = c
    }
  }
  const starts = [first]
  const near = hops(board, first)
  for (let i = 0; i < n; i++) {
    near[i] = Math.max(0, near[i]! - 1)
  }
  while (starts.length < sides) {
    // The best of a few throws: spread out, but not like a chessboard.
    let best = -1
    let far = -1
    for (let k = 0; k < 14; k++) {
      const c = pool[Math.floor(random() * pool.length)]!
      const d = near[c]! + random() * 0.9
      if (near[c]! > 0 && d > far) {
        far = d
        best = c
      }
    }
    if (best < 0) {
      best = near.findIndex((d, i) => d > 0 && !starts.includes(i))
    }
    if (best < 0) {
      break
    }
    starts.push(best)
    const d = hops(board, best)
    for (let i = 0; i < n; i++) {
      near[i] = Math.min(near[i]!, d[i]!)
    }
  }
  return starts
}

/** Steady chance: the same seed plays the same round. */
export const dice = seeded
