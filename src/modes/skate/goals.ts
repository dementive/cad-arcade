// The list of goals for a part, grouped in tiers that unlock one after another, and how many of a tier are needed to see the next.

import { must } from '../../core/must'
import { say } from '../../core/shopfacts'
import { lowGaps, type Orders, reachable } from './orders'
import type { Park } from './park'
import type { Sim } from './sim'

export interface Goal {
  id: string
  tier: 0 | 1 | 2
  text: string
  done: (sim: Sim, orders?: Orders) => boolean
}
export const TIERS = ['Apprentice', 'Journeyman', 'Master']
/** Finish this many of a tier to see the next. */
const TO_OPEN = 3

const comma = (n: number) => n.toLocaleString('en-US')
const has = (sim: Sim, test: RegExp) => [...sim.tally.names.keys()].some((n) => test.test(n))

/** A work order for this very part: its gaps, its rails, its heights. */
export const goalsFor = (park: Park, orders?: Orders): Array<Goal> => {
  if (orders !== undefined && orders.stops.length !== 0) {
    return shopGoals(park, orders)
  }
  // Of a part that is known, only what is there to be jumped over.
  const gaps = park.gaps
    .filter((g) => park.part.shop === undefined || g.over !== undefined)
    .sort((a, b) => a.base - b.base)
  // Where the part is known, only the edges that can be got to.
  const longest = Math.max(
    20,
    ...park.rails
      .filter((r) => park.part.shop === undefined || reachable(park, r))
      .map((r) => r.length * (r.closed ? 1.2 : 1)),
  )
  const gap = (id: string, tier: Goal['tier'], g: Park['gaps'][number]): Goal => ({
    id,
    tier,
    text: `Land the ${g.name}`,
    done: (s) => s.tally.gaps.has(g.id),
  })
  // What a good run is worth grows with the places there are to jump between.
  const worth = 180000 + 2000 * Math.min(25, park.gaps.length)
  const round = (n: number) => Math.round(n / 5000) * 5000
  const edges = park.rails.some((r) => park.part.shop === undefined || reachable(park, r))
  const score = (id: string, tier: Goal['tier'], n: number): Goal => ({
    id,
    tier,
    text: `Score ${comma(n)} in one run`,
    done: (s) => s.score >= n,
  })
  const combo = (id: string, tier: Goal['tier'], n: number): Goal => ({
    id,
    tier,
    text: `Bank a ${comma(n)} combo`,
    done: (s) => s.tally.combo >= n,
  })
  const list: Array<Goal> = [
    score('s0', 0, 40000),
    {
      id: 'flip',
      tier: 0,
      text: 'Land three different flips',
      done: (s) => [...s.tally.names.keys()].filter((n) => /Flip|flip|Helix|Entry|Shove/.test(n)).length >= 3,
    },
    ...(gaps[0] ? [gap('g0', 0, gaps[0])] : []),
    {
      id: 'chips',
      tier: 0,
      text: 'Skate through four chip piles',
      done: (s) => s.tally.chips >= Math.min(4, park.spots.chips.length),
    },
    ...(edges
      ? [
          {
            id: 'grind',
            tier: 0 as const,
            text: `Grind ${park.mm(Math.min(45, longest * 0.8))} mm of edge in one go`,
            done: (s: Sim) => s.tally.grind >= Math.min(45, longest * 0.8),
          },
        ]
      : []),

    score('s1', 1, round(worth * 1.2)),
    combo('c1', 1, round(worth * 0.2)),
    { id: 'word', tier: 1, text: 'Collect S-P-I-N-D-L-E', done: (s) => s.letters.every(Boolean) },
    ...(edges
      ? [{ id: 'stall', tier: 1 as const, text: 'Hold a lip stall for a second', done: (s: Sim) => s.tally.stall >= 1 }]
      : []),
    ...(gaps.length > 2 ? [gap('g1', 1, gaps[gaps.length >> 1]!)] : []),
    {
      id: 'revert',
      tier: 1,
      text: 'Revert out of a wall air into a manual',
      done: (s) => s.tally.reverts > 0 && has(s, /Manual|Dwell|Fixture|Spot Drill/),
    },
    ...(park.spots.jets.length !== 0
      ? [{ id: 'jet', tier: 1 as const, text: 'Get launched by the coolant', done: (s: Sim) => s.tally.jets > 0 }]
      : []),

    score('s2', 2, round(worth * 2)),
    combo('c2', 2, round(worth * 0.6)),
    { id: 'special', tier: 2, text: 'Land two different specials', done: (s) => s.tally.specials.size >= 2 },
    { id: 'body', tier: 2, text: 'SPECIAL lit: land a McTool or a Rodeo', done: (s) => has(s, /McTool|Rodeo/) },
    ...(gaps.length > 1 ? [gap('g2', 2, gaps[gaps.length - 1]!)] : []),
    { id: 'secret', tier: 2, text: 'Find the lost 10 mm socket', done: (s) => s.secret },
    ...(park.spots.mill
      ? [{ id: 'mill', tier: 2 as const, text: 'Grind the travelling end mill', done: (s: Sim) => s.tally.mill > 0 }]
      : []),
    { id: 'clean', tier: 2, text: 'Twenty perfect landings in a run', done: (s) => s.tally.perfects >= 20 },
  ]
  return list
}
/** The same, for a part the Toolpath API has read: what is on it, by its proper name, and its plan. */
const shopGoals = (park: Park, orders: Orders): Array<Goal> => {
  const { stops, first } = orders
  const planned = stops[0]!.ops.length > 0
  const numbers = (list: typeof stops) => list.flatMap((s) => s.ops.map((o) => o.n)).join(', ')
  const gaps = lowGaps(park)
  const tight = stops.find((s) => s.kind === 'thread')
  const edge = stops
    .filter((s) => s.kind === 'grind')
    .sort((a, b) => Math.max(...b.rails.map((r) => r.length)) - Math.max(...a.rails.map((r) => r.length)))[0]
  const long = edge === undefined ? 0 : Math.min(60, Math.max(...edge.rails.map((r) => r.length)) * 0.6)
  const edgeOf = edge === undefined ? '' : edge.how.replace(/^Grind [\d.]+ mm of (the )?/, '')
  // In place of the made-up gaps. Any with the same name will do.
  const over = (id: string, tier: Goal['tier'], g: Park['gaps'][number]): Goal => ({
    id,
    tier,
    text: `Land the ${g.name}`,
    done: (s) => park.gaps.some((o) => o.name === g.name && s.tally.gaps.has(o.id)),
  })
  const mine: Array<Goal> = [
    ...(gaps[0] ? [over('f0', 0, gaps[0])] : []),
    {
      id: 'op',
      tier: 0,
      text: `${stops[0]!.how}${planned ? `. That is ${stops[0]!.name.toLowerCase()}` : ''}`,
      done: (_, o) => !!o && o.next > 0,
    },
    ...(tight
      ? [
          {
            id: 'gap',
            tier: 1 as const,
            text: `Skate through the ${say(must(tight.features[0]!.gap, 'gap'))} mm gap`,
            done: (s: Sim) =>
              s.mode !== 'bail' &&
              tight.spots.some(
                (g) =>
                  Math.hypot(s.p.x - g.center.x, s.p.y - g.center.y) < g.radius + 1 &&
                  Math.abs(s.p.z - g.center.z) < 14,
              ),
          },
        ]
      : []),
    ...(gaps.length > 2 ? [over('f1', 1, gaps[gaps.length >> 1]!)] : []),
    {
      id: 'setup',
      tier: 1,
      text: planned
        ? `Skate setup 1 in order: op ${numbers(stops.slice(0, first))}`
        : `Do the inspector’s round: ${stops.length} features, in order`,
      done: (_, o) => !!o && o.next >= first,
    },
    ...(gaps.length > 1 ? [over('f2', 2, gaps[gaps.length - 1]!)] : []),
    ...(edge
      ? [
          {
            id: 'edge',
            tier: 2 as const,
            text: `Grind ${park.mm(long)} mm of ${/^(any|a) /.test(edgeOf) ? edgeOf : `the ${edgeOf}`} in one go${planned ? `, op ${edge.ops[0]!.n}` : ''}`,
            done: (_: Sim, o?: Orders) => !!o && o.longest(edge.rails) >= long,
          },
        ]
      : []),
    ...(first < stops.length
      ? [
          {
            id: 'plan',
            tier: 2 as const,
            text: `Skate the whole plan in one run: ${numbers(stops).split(', ').length} ops, ${new Set(stops.map((s) => s.ops[0]?.setup)).size} setups`,
            done: (_: Sim, o?: Orders) => !!o && o.next >= stops.length,
          },
        ]
      : []),
  ]
  const usual = goalsFor(park).filter((g) => !/^g\d$/.test(g.id) || gaps.length === 0)
  return [0, 1, 2].flatMap((tier) => {
    const a = usual.filter((g) => g.tier === tier)
    const b = mine.filter((g) => g.tier === tier)
    // The score first, then the part, then the rest.
    return [...a.slice(0, 1), ...b, ...a.slice(1)]
  })
}
/** The tiers you can see: each opens the next. */
export const openTier = (goals: Array<Goal>, done: Set<string>) => {
  let tier = 0
  while (tier < 2 && goals.filter((g) => g.tier === tier && done.has(g.id)).length >= TO_OPEN) {
    tier++
  }
  return tier
}
