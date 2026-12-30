import { must } from '../../core/must'
import { type Arm, DT, type Ground, type Perk, Sim, SPACE, type Stand } from './sim'
import { type ArmId, ARMS, STATS, WAVES } from './tables'

/* Bots that play a whole game without a picture, to find out how strong the aliens may be on a road. */

export interface Plan {
  /** Which it buys, in what order it goes round. */
  likes: Array<ArmId>
  /** 0 builds all over, 1 upgrades first. */
  tall: number
  /** How well it picks its places: 1 takes the best, 0 any. */
  eye: number
  /** Ready for flyers and shields in time. */
  ahead: boolean
  hurry?: number
}

/** Somebody who reads the cards, looks where the road goes twice and spends what there is. */
export const SENSIBLE = (seed: number): Plan => {
  const r = (k: number) => ((seed * 9301 + k * 49297) % 233280) / 233280
  const mix: Array<Array<ArmId>> = [
    ['regret', 'choir', 'needle', 'tuesday', 'regret', 'shy', 'choir', 'needle', 'tide'],
    ['choir', 'regret', 'tuesday', 'needle', 'choir', 'tide', 'regret', 'needle', 'shy'],
    ['regret', 'tuesday', 'needle', 'regret', 'choir', 'tide', 'needle', 'shy', 'choir'],
    ['needle', 'regret', 'choir', 'shy', 'regret', 'tuesday', 'needle', 'choir', 'tide'],
  ]
  return { likes: mix[Math.floor(r(1) * mix.length)]!, tall: 0.35 + r(2) * 0.4, eye: 0.75 + r(3) * 0.2, ahead: true }
}
export const ONLY = (id: ArmId): Plan => ({ likes: [id], tall: 0.5, eye: 0.95, ahead: false })
export const CARELESS = (seed: number): Plan => ({
  likes: [...ARMS].sort((a, b) => ((a.charCodeAt(0) * seed * 31) % 17) - ((b.charCodeAt(0) * seed * 31) % 17)),
  tall: 0.2,
  eye: 0.15,
  ahead: false,
})

/** The road, and everywhere a bot may think of standing. */
export interface Field extends Ground {
  u: number
  spots: Array<Stand & { p: { x: number; y: number; z: number } }>
}
export interface Result {
  won: boolean
  wave: number
  lives: number
  seconds: number
  earned: number
  arms: number
  dealt: Record<string, number>
  spent: Record<string, number>
  most: number
  log: Array<string>
}

export const play = (
  ground: Field,
  plan: Plan,
  seed = 1,
  { perks = new Set<Perk>(), stop = WAVES, kind }: { perks?: Set<Perk>; stop?: number; kind?: number } = {},
): Result => {
  const sim = new Sim(ground, perks, seed, kind)
  let rs = seed * 7919 + 13
  const rnd = () => (rs = (rs * 48271) % 2147483647) / 2147483647
  const { spots } = ground
  const center = spots.map((p) => {
    let sum = 0
    let n = 0
    for (let i = 0; i < ground.count; i++) {
      if (p.dist[i]! < 4) {
        ;[sum, n] = [sum + i * 0.25, n + 1]
      }
    }
    return n !== 0 ? sum / n : 0
  })
  /** Places still free, and where my own are. */
  let free = spots.map((_, i) => i)
  const own = new Map<Arm, number>()
  // What each place would cover, for each weapon, as its circle shows it.
  const seen = new Map<ArmId, Float32Array>()
  const covers = (id: ArmId) => {
    let c = seen.get(id)
    if (!c) {
      c = new Float32Array(spots.length)
      spots.forEach((p, k) => {
        const R = sim.rangeOf(id, 1, p)
        const d = id === 'needle' ? p.air : p.dist
        for (let i = 0; i < ground.count; i++) {
          if (d[i]! < R) {
            must(c, 'c')[k]! += 0.25
          }
        }
      })
      seen.set(id, c)
    }
    return c
  }
  const apart = (SPACE * ground.u) ** 2
  let turn = 0
  const choose = () => {
    const mine = sim.arms
    const next = plan.likes[turn % plan.likes.length]!
    if (plan.ahead && sim.wave >= 3 && !mine.some((a) => a.id === 'needle' || a.id === 'choir')) {
      return {
        act: 'build' as const,
        id: plan.likes.includes('needle') ? ('needle' as const) : ('choir' as const),
        cost: STATS.needle[0]!.cost,
      }
    }
    // Shields and bosses want something that goes through.
    const up = mine.filter((a) => sim.nextOf(a).length !== 0).sort((a, b) => b.dealt / b.spent - a.dealt / a.spent)
    const wantTall = mine.length >= 3 && (rnd() < plan.tall || mine.length > 14 || free.length === 0)
    if (wantTall && up.length !== 0) {
      const arm = up[Math.floor(rnd() * Math.min(3, up.length))]!
      const options = sim.nextOf(arm)
      // Bosses wear armor: the later it is, the more there should be that goes through it.
      const hard =
        plan.ahead &&
        mine.filter(
          (a) => (a.tier === 5 && (a.id === 'regret' || a.id === 'choir')) || (a.tier === 4 && a.id === 'needle'),
        ).length < (sim.wave > 22 ? 2 : 1)
      const to =
        options.length > 1
          ? hard && (arm.id === 'regret' || arm.id === 'choir')
            ? 5
            : options[Math.floor(rnd() * 2)]!
          : options[0]!
      return { act: 'up' as const, arm, to, cost: STATS[arm.id][to]!.cost }
    }
    if (free.length === 0) {
      return up.length !== 0
        ? {
            act: 'up' as const,
            arm: up[0]!,
            to: sim.nextOf(up[0]!)[0]!,
            cost: STATS[up[0]!.id][sim.nextOf(up[0]!)[0]!]!.cost,
          }
        : null
    }
    return { act: 'build' as const, id: next, cost: sim.priceOf(next) }
  }
  let aim: ReturnType<typeof choose> | null = null
  let tick = 0
  let most = 0
  let doneLast = 0
  const log: Array<string> = []
  while (sim.state === 'play' && sim.wave <= stop && sim.time < 5000) {
    if (tick % 30 === 0) {
      // With a boss on the road lightning goes for it, as one click tells them to.
      if (plan.ahead) {
        const boss = sim.aliens.some((a) => a.k.boss && !a.dead)
        for (const a of sim.arms) {
          if (a.id === 'choir') {
            a.aim = boss ? 'strong' : 'first'
          }
        }
      }
      for (let k = 0; k < 6; k++) {
        aim ??= choose()
        if (!aim || sim.cash < aim.cost) {
          break
        }
        if (aim.act === 'build') {
          const c = covers(aim.id)
          const near = (i: number) => {
            // Slowing pays off where others shoot too.
            let n = 0
            for (const k of own.values()) {
              if (Math.abs(center[k]! - center[i]!) < 14) {
                n++
              }
            }
            return n
          }
          const best: Array<{ i: number; v: number }> = []
          for (const i of free) {
            const v = c[i]! * (1 + 0.04 * near(i)) * (plan.eye + (1 - plan.eye) * rnd() * 2)
            if (best.length < 5 || v > best[best.length - 1]!.v) {
              best.push({ i, v })
              best.sort((x, y) => y.v - x.v)
              if (best.length > 5) {
                best.pop()
              }
            }
          }
          const pick = best[Math.floor(rnd() * rnd() * best.length)]
          const arm = pick && sim.build(aim.id, spots[pick.i]!)
          if (arm) {
            own.set(arm, pick.i)
            const { p } = spots[pick.i]!
            free = free.filter(
              (i) => (spots[i]!.p.x - p.x) ** 2 + (spots[i]!.p.y - p.y) ** 2 + (spots[i]!.p.z - p.z) ** 2 >= apart,
            )
          }
          turn++
        } else if (sim.arms.includes(aim.arm)) {
          sim.upgrade(aim.arm, aim.to)
        }
        aim = null
      }
      if (
        sim.canCall &&
        (!sim.busy || (plan.hurry !== undefined && plan.hurry !== 0 && sim.aliens.length < plan.hurry))
      ) {
        if (sim.wave !== doneLast) {
          log.push(`${sim.wave}:${sim.lives}/${Math.round(sim.cash)}`)
          doneLast = sim.wave
        }
        sim.call()
      }
    }
    sim.step()
    sim.events.length = 0
    most = Math.max(most, sim.aliens.length)
    tick++
  }
  const dealt: Record<string, number> = {}
  const spent: Record<string, number> = {}
  for (const a of sim.arms) {
    dealt[a.id] = (dealt[a.id] ?? 0) + Math.round(a.dealt)
    spent[a.id] = (spent[a.id] ?? 0) + a.spent
  }
  return {
    won: sim.state === 'won',
    wave: sim.wave,
    lives: sim.lives,
    seconds: Math.round(tick * DT),
    earned: Math.round(sim.earned),
    arms: sim.arms.length,
    dealt,
    spent,
    most,
    log,
  }
}
