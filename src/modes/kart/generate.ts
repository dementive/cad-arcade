// Makes up a course for any part: finds a loop over the part, adds a trip over the bench and names the stretches.
import { must } from '../../core/must'
import type { Vector3 } from 'three'
import type { Part } from '../../core/part'
import { raycast } from '../../core/surface'
import { type CoursePlan, firstSeed } from './courses'
import { seeded } from '../../core/random'
import { findRounds, type Round } from '../../core/rounds'
import { factsOf } from '../../core/shoptalk'
import { benchTour } from './bench'
import { type Field, makeFields } from './field'
import { BALL, DS, type Graph, HALF, loopOver, makeGraph, meets, type Pause, settle, type Shape, toLine } from './graph'
import { EDGES, INSIDES, nameSurface, TOPS, UNDERS, WALLS } from './naming'
import {
  clamp,
  ease,
  frames,
  joinUp,
  layPath,
  type Line,
  mod,
  type P3,
  type Raw,
  resample,
  type Run,
  slerp,
  smooth,
  smooth1,
  V,
} from './path'
import { clutter, makeProps, makeWorld } from './props'
import { findRack, findRaster, tradeSigns } from './trade'
import { boardNotes, madeFor, rename } from './words'

/** Height of the part and everything near a line seen from above. */
const topAt = (part: Part, x: number, y: number) => {
  let top = -Infinity
  for (const [dx, dy] of [
    [0, 0],
    [4, 0],
    [-4, 0],
    [0, 4],
    [0, -4],
  ] as const) {
    const hit = raycast(part, V(x + dx, y + dy, part.max.z + 20), V(0, 0, -1), part.size.z + 40)
    if (hit) {
      top = Math.max(top, hit.point.z)
    }
  }
  return top
}

interface Draft {
  plan: CoursePlan
  score: number
  /** How many operations of the plan it passes, in order. */
  ops: number
}

/** Splices a trip over the bench into the loop, and builds the road. */
const assemble = (
  part: Part,
  solid: Field,
  rounds: Array<Round>,
  loop: Shape & { free: Array<boolean> },
  seed: number,
  random: () => number,
): Draft | null => {
  let { C, N } = loop
  const { free } = loop
  const n = C.length
  const crossing = meets(loop)
  const lengthOn = n * DS
  const lift = new Float32Array(n)
  let crowd = 0
  for (const [, j, square] of crossing) {
    if (square < 0.5) {
      crowd++
      continue
    }
    for (let d = -20; d <= 20; d++) {
      lift[mod(j + d, n)] = Math.max(lift[mod(j + d, n)]!, 5.4 * ease(clamp(1.25 - Math.abs(d) / 15, 0, 1)))
    }
  }
  ;({ C, N } = settle(part, C, N, (i) => free[i]! || lift[i]! > 0.05))
  C = C.map((c, i) => c.clone().addScaledVector(N[i]!, lift[i]!))
  let signs = nameSurface(part, solid, rounds, C, N, free, random)
  rename(signs, seed)
  const bridge = signs.filter((s) => /Ruler$|^Ruler/.test(s.name))
  if (crossing.some(([, , s]) => s > 0.5)) {
    const j = must(crossing.find(([, , s]) => s > 0.5))[1]
    signs.push({ at: mod(j - 14, n), name: 'Flyover', note: 'CLEARANCE 5.4' })
    bridge.push(signs[signs.length - 1]!)
  }

  // Where to leave for the bench: calm, level, facing up, near the outside.
  const bench = part.min.z - 34
  const gapMm = 40
  const gapN = Math.round(gapMm / DS)
  const { T } = frames(
    C,
    N.map((x) => x.clone()),
    true,
  )
  let best: { i: number; side: 1 | -1; out: Vector3; room: number } | null = null
  let least = Infinity
  for (let i = 0; i < n; i += 2) {
    const j = (i + gapN) % n
    let rough = 0
    for (let k = -10; k <= gapN + 14; k += 2) {
      const q = mod(i + k, n)
      rough += (1 - N[q]!.z) * 6 + (1 - T[q]!.dot(T[i]!)) * 5 + (free[q] ? 1 : 0) + (lift[q]! > 0.5 ? 1 : 0)
    }
    if (C[i]!.distanceTo(C[j]!) < 24) {
      rough += 30
    }
    for (const side of [-1, 1] as const) {
      // Outwards is across the road on one side.
      const out = V(T[i]!.y, -T[i]!.x, 0).multiplyScalar(side)
      if (out.lengthSq() < 0.2) {
        continue
      }
      out.normalize()
      const p = C[i]!
      const ex = out.x > 0 ? (part.max.x - p.x) / out.x : out.x < 0 ? (part.min.x - p.x) / out.x : Infinity
      const ey = out.y > 0 ? (part.max.y - p.y) / out.y : out.y < 0 ? (part.min.y - p.y) / out.y : Infinity
      const room = Math.min(ex, ey)
      const score = rough + room * 0.09 + (part.max.z - p.z) * 0.12
      if (score < least) {
        least = score
        best = { i, side, out, room }
      }
    }
  }
  if (!best) {
    return null
  }
  const { i: i0, side, out } = best
  const j0 = (i0 + gapN) % n
  if (part.shop) {
    const pools = [TOPS, UNDERS, WALLS, INSIDES].map((l) => [...l, ...EDGES])
    const taken = new Set<string>()
    const usual = (i: number) => {
      const deep = [30, 60].every((d) => solid.read(C[i]!.clone().addScaledVector(N[i]!, d)) < d * 0.45)
      const pool = pools[N[i]!.z > 0.6 ? (deep ? 3 : 0) : N[i]!.z < -0.6 ? 1 : 2]!
      const name = pool.map((_, k) => pool[(k + seed) % pool.length]!).find((x) => !taken.has(x))
      if (!name) {
        return undefined
      }
      taken.add(name)
      const one = [{ at: i, name, note: '' }]
      rename(one, seed + i)
      return one[0]!.name
    }
    const order = Array.from({ length: n - gapN - 3 }, (_, k) => (j0 + 2 + k) % n)
    const known = tradeSigns(part, part.shop, C, free, order, usual, boardNotes(factsOf(part)))
    signs = [
      ...known.filter((s) => bridge.every((b) => Math.min(mod(b.at - s.at, n), mod(s.at - b.at, n)) * DS > 26)),
      ...bridge,
    ]
  }
  const along = V(T[i0]!.x, T[i0]!.y, 0).normalize()
  const [A, B] = [C[i0]!, C[j0]!]
  // Lane frame: u along the road, v outwards. Both lanes go straight out.
  const base = A.clone().addScaledVector(along, 15)
  const back = B.clone().addScaledVector(along, -15)
  let gap = Math.max(12.5, back.clone().sub(base).dot(along))
  if (gap > 60) {
    gap = 60
  }
  const start = 16
  const lane = (u: number) => {
    // Up over whatever is there, then down to the bench as steeply as is still fun.
    const pts: Array<[number, number]> = []
    let high = -Infinity
    let edge = 0
    for (let v = start; v < 330; v += 3) {
      const x = base.x + along.x * u + out.x * v
      const y = base.y + along.y * u + out.y * v
      const top = topAt(part, x, y)
      if (top > -Infinity) {
        high = Math.max(high, top)
        edge = v
      }
    }
    if (high === -Infinity) {
      high = A.z
    }
    high = Math.max(high, A.z) + 3.5
    const drop = high - bench
    const run = Math.max(50, drop * 1.2)
    pts.push([edge + 8, high])
    const m = Math.max(3, Math.round(run / 16))
    for (let k = 1; k <= m; k++) {
      pts.push([edge + 8 + (run * k) / m, bench + drop * (1 - ease(k / m) * 0.55 - (k / m) * 0.45)])
    }
    return { pts, edge, high, end: edge + 8 + run }
  }
  const [one, two] = [lane(0), lane(gap)]
  const end = Math.max(one.end, two.end) + 6
  const spot = (u: number, v: number): [number, number] => [
    base.x + along.x * u + out.x * v,
    base.y + along.y * u + out.y * v,
  ]
  const want = 2380 - lengthOn - (one.end + two.end)
  const big = clamp((want - 120) / 720, 0.92, 1.7)
  // The tour's own frame starts at the bottom of the ramp. When `out` is to the left of `along` u and v are as drawn; otherwise mirrored.
  const mirror = side
  const place = (u: number, v: number) => spot(u, end + v)
  const tour = benchTour(bench, gap, big, random, place, -mirror)
  // Long ramps snake, both lanes alike.
  const v0 = Math.max(one.edge, two.edge) + 14
  const v1 = Math.min(one.end, two.end) - 8
  const sway = (v: number) =>
    v1 - v0 > 110 && v > v0 && v < v1
      ? Math.min(20, (v1 - v0) / 9) *
        Math.sin((2 * Math.PI * (v - v0)) / (v1 - v0)) *
        Math.sin((Math.PI * (v - v0)) / (v1 - v0))
      : 0
  const p3 = (u: number, v: number, z: number): P3 => [...spot(u + sway(v), v), z] satisfies P3
  const w = HALF + 0.4
  const downhill: Run['via'] = []
  downhill.push({ p: p3(-15 + 9, 1.5, A.z + 1.4), w })
  downhill.push({ p: p3(-1.5, 9, A.z + 2.6), w })
  if (one.edge > start + 8) {
    downhill.push({ p: p3(0, one.edge * 0.6, Math.max(A.z + 3.5, one.high - 0.6)), w: 4 })
  }
  for (const [v, z] of one.pts.slice(0, -1)) {
    downhill.push({ p: p3(0, v, z), w: 4.2 })
  }
  const uphill: Run['via'] = []
  for (const [v, z] of [...two.pts].reverse().slice(1)) {
    uphill.push({ p: p3(gap, v, z), w: 4.2 })
  }
  if (two.edge > start + 8) {
    uphill.push({ p: p3(gap, two.edge * 0.6, Math.max(B.z + 3.5, two.high - 0.6)), w: 4 })
  }
  uphill.push({ p: p3(gap + 1.5, 9, B.z + 2.6), w }, { p: p3(gap + 6, 1.5, B.z + 1.4), w })
  const arrive = B.clone().addScaledVector(T[j0]!, 1.5)
  const runs: Array<Run> = [
    {
      up: N[i0]!.toArray(),
      pts: [A.clone().addScaledVector(T[i0]!, -1.5).toArray(), A.toArray()],
      w: HALF,
    },
    {
      ...tour.runs[0]!,
      via: downhill,
      pts: [[...spot(0, end - 5), bench], ...tour.runs[0]!.pts],
      name: 'Ramp Down',
      note: `${Math.round((one.high - bench) / part.scale)} DOWN`,
    },
    ...tour.runs.slice(1),
    {
      up: N[j0]!.toArray(),
      name: 'Ruler Climb',
      note: 'STAINLESS, 150 LONG',
      via: uphill,
      pts: [B.toArray(), arrive.toArray()],
      w: HALF,
    },
  ]
  // The last bit of the tour is still on the bench: end it at the foot of the climb.
  const last = runs[runs.length - 2]!
  last.pts.push([...spot(gap, two.end + 1), bench])
  const notes: Array<string> = []
  const trip = joinUp(runs, false, notes)

  // The rest of the loop, from B round to A.
  const raw: Array<Raw & { free: boolean }> = []
  const m = n - gapN
  const names: Array<{ at: number; name: string; note: string }> = []
  for (let k = 2; k < m - 1; k++) {
    const q = (j0 + k) % n
    for (const s of signs) {
      if (s.at === q) {
        names.push({ at: raw.length, name: s.name, note: s.note })
      }
    }
    raw.push({ p: C[q]!, n: N[q]!, w: HALF, run: -1, air: false, free: free[q]! })
  }
  const offset = raw.length
  const seen = new Set<number>()
  trip.forEach((r, k) => {
    if (!seen.has(r.run)) {
      seen.add(r.run)
      if (runs[r.run]!.name) {
        names.push({ at: offset + k, name: must(runs[r.run]!.name, 'name'), note: runs[r.run]!.note ?? '' })
      }
    }
    raw.push({ ...r, free: false })
  })
  const all = resample(
    raw.map((r) => r.p),
    true,
    1,
  )
  const place2 = new Map<number, number>()
  all.forEach(({ i }, k) => {
    if (!place2.has(i)) {
      place2.set(i, k)
    }
  })
  const find = (i: number) => {
    for (let d = 0; d < 40; d++) {
      if (place2.has(i + d)) {
        return must(place2.get(i + d))
      }
    }
    return 0
  }
  const pick = <X>(get: (r: (typeof raw)[number]) => X) => all.map(({ i, j, f }) => get(raw[f < 0.5 ? i : j]!))
  const air = pick((r) => r.air)
  const line: Line = {
    C: smooth(
      all.map(({ i, j, f }) => raw[i]!.p.clone().lerp(raw[j]!.p, f)),
      1.8,
      true,
    ),
    N: smooth(
      all.map(({ i, j, f }) => slerp(raw[i]!.n, raw[j]!.n, f)),
      2.2,
      true,
    ),
    half: smooth1(
      all.map(({ i, j, f }) => raw[i]!.w + (raw[j]!.w - raw[i]!.w) * f),
      5,
      true,
    ),
    air,
    bare: all.map(() => [false, false]),
    signs: names.map((s) => ({ i: find(s.at), name: s.name, note: s.note })).sort((x, y) => x.i - y.i),
  }

  // Jacks under it, out of the road's way.
  const props = [...tour.props]
  const feet: Array<Vector3> = []
  for (let k = 0; k < 160 && feet.length < 5; k++) {
    const x = part.min.x + part.size.x * (0.04 + 0.92 * ((k * 0.7548777) % 1))
    const y = part.min.y + part.size.y * (0.04 + 0.92 * ((k * 0.5698403) % 1))
    const hit = raycast(part, V(x, y, bench), V(0, 0, 1), part.size.z + 40)
    if (!hit || hit.normal.z > -0.9 || hit.point.z > part.min.z + part.size.z * 0.4) {
      continue
    }
    if (feet.some((f) => Math.hypot(f.x - x, f.y - y) < 46)) {
      continue
    }
    if (line.C.some((c) => c.z < hit.point.z + 6 && c.z > bench - 2 && Math.hypot(c.x - x, c.y - y) < 17)) {
      continue
    }
    feet.push(hit.point)
    props.push({ kind: 'jack', at: [x, y], h: hit.point.z - bench })
  }
  const rack = part.shop ? findRack(part, part.shop, line.C) : []
  for (const t of rack) {
    props.push({ kind: 'endmill', at: t.at, r: t.r, long: t.long })
  }
  props.push(
    ...clutter(part, line.C).filter((p) =>
      rack.every((t) => Math.hypot(t.at[0] - p.at[0], t.at[1] - p.at[1]) > t.r + (p.kind === 'toolbox' ? 200 : 62)),
    ),
  )
  const skins = makeProps(props, bench)
  const world = makeWorld(part, skins, bench)
  const main = layPath(world, line, true, notes)
  const kink = main.bend.reduce((x, y) => Math.max(x, Math.abs(y)), 0)
  let tight = 0
  for (let i = 0; i < main.n; i++) {
    tight +=
      Math.max(0, Math.abs(main.bend[i]!) - 0.13) * 20 +
      Math.max(0, Math.abs(main.pitch[i]!) - 0.3) * 6 +
      (main.edge[0][i]! + main.edge[1][i]! < 3 ? 1.5 : 0)
  }
  const blocked = notes.filter((x) => x.startsWith('blocked')).length
  const score =
    Math.max(0, 1250 - lengthOn) * 0.05 +
    Math.max(0, 2050 - main.length) * 0.5 +
    Math.max(0, main.length - 3300) * 0.1 +
    tight +
    crowd * 1.2 +
    blocked * 0.6 +
    Math.max(0, kink - 0.2) * 100
  return {
    score,
    ops: signs.filter((s) => /^(Op \d+|Setup \d)$/.test(s.name)).length,
    plan: {
      id: `made-${seed}`,
      name: `${part.name.replace(/\.[^.]+$/, '').slice(0, 20)} GP`,
      blurb: `${Math.round(main.length).toLocaleString('en-US')} mm over ${loop.free.some(Boolean) ? 'both ends of ' : ''}the part and across the bench. ${madeFor(factsOf(part), seed)}`,
      laps: main.length > 2900 ? 2 : 3,
      night: (seed - firstSeed(part)) % 2 !== 0,
      paint: (seed - firstSeed(part)) % 2 !== 0 ? 'vec3(.42, .02, .05)' : 'vec3(.012, .06, .34)',
      bench,
      props,
      runs: [],
      main,
      line: 0,
      forks: tour.forks,
      hazards: tour.hazards,
      rack,
      raster: part.shop && findRaster(part, part.shop, main),
    },
  }
}

const cache = new WeakMap<Part, { solid: Field; road: Field; graph: Graph; rounds: Array<Round> }>()

/** Makes up a course for any part. */
export const makePlan = async (
  part: Part,
  seed: number,
  pause: Pause,
  say: (text: string) => void,
): Promise<CoursePlan> => {
  const t0 = performance.now()
  let known = cache.get(part)
  if (!known) {
    say('Probing the part')
    await new Promise((done) => setTimeout(done, 20))
    const fields = makeFields(part, BALL)
    await pause()
    known = { ...fields, graph: await makeGraph(fields.road, fields.solid, pause), rounds: findRounds(part) }
    cache.set(part, known)
  }
  const { graph, solid, road, rounds } = known
  const t1 = performance.now()
  // Every part has its own courses.
  const own = Math.round(
    part.size.x * 31 + part.size.y * 57 + part.size.z * 91 + part.geometry.getAttribute('position').count,
  )
  let best: Draft | null = null
  const tried: Array<string> = []
  for (let k = 0; k < 6; k++) {
    say(`Programming the toolpath, attempt ${k + 1}`)
    const random = seeded(seed * 7919 + k * 101 + own)
    const stops = [10, 8, 12, 7, 5, 6][k]!
    const dots = await loopOver(graph, road, stops, random, pause)
    if (!dots) {
      tried.push('no loop')
      continue
    }
    const draft = assemble(part, solid, rounds, { ...toLine(road, dots) }, seed, random)
    await pause()
    tried.push(draft ? `${Math.round(dots.length * DS)}+: ${draft.score.toFixed(0)}` : 'none')
    // Of two that drive alike, the one that tells more of the plan.
    if (draft && (!best || draft.score - draft.ops * 3 < best.score - best.ops * 3)) {
      best = draft
    }
    if (best && best.score < 18) {
      break
    }
    if (performance.now() - t0 > 4600 && best) {
      break
    }
  }
  Object.assign(window, {
    __made: `probe ${Math.round(t1 - t0)} plan ${Math.round(performance.now() - t1)} nodes ${graph.n} bodies ${graph.bodies} tries ${tried.join('; ')}`,
  })
  if (!best) {
    throw new Error('There is no way round this part.')
  }
  return best.plan
}
