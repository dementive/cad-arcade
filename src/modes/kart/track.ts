// Builds the track of a course: the main road, its forks, the boxes, pads and hazards, and the world they stand in.
import type { Part } from '../../core/part'
import type { CoursePlan, HazardPlan } from './courses'
import { type V, AIR, buildPath, index, mod, type Path } from './path'
import { clutter, makeProps, makeWorld, type Skin } from './props'

/** Another way round: leaves the main road at `s0` and is back on it at `s1`. */
interface Fork {
  path: Path
  s0: number
  s1: number
  /** Which side of the main road it leaves from. */
  side: -1 | 1
  taken: number
}
/** A place on a road: which road, mm along it and mm sideways from its middle. */
export interface Spot {
  path: number
  s: number
  t: number
}
export interface Hazard extends HazardPlan {
  path: number
  /** Where it is, mm along; the jet and the ball have a stretch. */
  s0: number
  s1: number
}

export interface Track {
  id: string
  plan: CoursePlan
  laps: number
  main: Path
  forks: Array<Fork>
  /** 0 is the main road, 1.. the forks. */
  paths: Array<Path>
  length: number
  boxes: Array<Spot>
  pads: Array<Spot>
  hazards: Array<Hazard>
  /** The part, the bench and everything on it. */
  world: Part
  skins: Array<Skin>
}

/** Moves the start of a closed path `by` mm along. */
const spin = (p: Path, by: number): Path => {
  const k = mod(Math.round(by / p.ds), p.n)
  const list = <X>(a: Array<X>) => [...a.slice(k), ...a.slice(0, k)]
  const f32 = (a: Float32Array) => Float32Array.from(list(Array.from(a)))
  const u8 = (a: Uint8Array) => Uint8Array.from(list(Array.from(a)))
  const signs = p.signs.map((s) => ({ ...s, s: mod(s.s - k * p.ds, p.length) })).sort((a, b) => a.s - b.s)
  return {
    ...p,
    C: list(p.C),
    T: list(p.T),
    N: list(p.N),
    S: list(p.S),
    half: f32(p.half),
    kind: u8(p.kind),
    bend: f32(p.bend),
    pitch: f32(p.pitch),
    edge: [f32(p.edge[0]), f32(p.edge[1])],
    drop: [u8(p.drop[0]), u8(p.drop[1])],
    rail: [u8(p.rail[0]), u8(p.rail[1])],
    signs,
  }
}

const nearest = (p: Path, q: ReturnType<typeof V>, up: ReturnType<typeof V>) => {
  let best = 0
  let least = Infinity
  for (let i = 0; i < p.n; i++) {
    if (p.N[i]!.dot(up) < 0.5) {
      continue
    }
    const d = p.C[i]!.distanceToSquared(q)
    if (d < least) {
      least = d
      best = i
    }
  }
  return best
}

export const buildTrack = (part: Part, plan: CoursePlan): Track => {
  const skins = makeProps(plan.main ? plan.props : [...plan.props, ...clutter(part)], plan.bench)
  const world = makeWorld(part, skins, plan.bench)
  const main = plan.main ?? spin(buildPath(world, plan.runs, true), plan.line)
  const forks = plan.forks.map((f, i): Fork => {
    const path = buildPath(world, f.runs, false, i + 1)
    const a = nearest(main, path.C[0]!, path.N[0]!)
    const b = nearest(main, path.C[path.n - 1]!, path.N[path.n - 1]!)
    // Which side it is on, a little way in.
    const m = Math.min(path.n - 1, 14)
    const near = nearest(main, path.C[m]!, path.N[m]!)
    const side = path.C[m]!.clone().sub(main.C[near]!).dot(main.S[near]!) < 0 ? -1 : 1
    // No fence or wall across the mouths.
    const j = side < 0 ? 0 : 1
    for (const [from, to] of [
      [a, a + 26],
      [b - 26, b],
    ] as const) {
      for (let k = from; k <= to; k++) {
        const q = mod(k, main.n)
        const other = path.C[nearest(path, main.C[q]!, main.N[q]!)]!
        const d = other.distanceTo(main.C[q]!)
        if (d < main.half[q]! + path.half[0]! + 1.5) {
          main.rail[j][q] = 0
          main.drop[j][q] = 0
          main.edge[j][q] = Math.max(main.edge[j][q]!, d + 1)
        }
      }
    }
    for (const end of [0, 1]) {
      for (let k = 0; k < 24; k++) {
        const q = end !== 0 ? path.n - 1 - k : k
        const o = nearest(main, path.C[q]!, path.N[q]!)
        if (main.C[o]!.distanceTo(path.C[q]!) > main.half[o]! + path.half[q]! + 1) {
          break
        }
        // The side towards the main road is open.
        const s = main.C[o]!.clone().sub(path.C[q]!).dot(path.S[q]!) < 0 ? 0 : 1
        path.rail[s][q] = 0
        path.drop[s][q] = 0
        path.edge[s][q] = Math.max(path.edge[s][q]!, path.half[q]! + 1)
      }
    }
    return { path, s0: a * main.ds, s1: b * main.ds, side, taken: f.taken }
  })
  const track: Track = {
    id: plan.id,
    plan,
    laps: plan.laps,
    main,
    forks,
    paths: [main, ...forks.map((f) => f.path)],
    length: main.length,
    boxes: [],
    pads: [],
    hazards: [],
    world,
    skins,
  }
  for (const h of plan.hazards) {
    const sign = main.signs.find((s) => s.name === h.sign)
    if (!sign) {
      continue
    }
    const s0 = mod(sign.s + h.at, main.length)
    track.hazards.push({
      ...h,
      path: h.fork ?? 0,
      s0: (h.fork ?? 0) !== 0 ? h.at : s0,
      s1: ((h.fork ?? 0) !== 0 ? h.at : s0) + (h.long ?? 0),
    })
  }
  layOut(track)
  return track
}

/** How far to the side a raster goes. */
export const RASTER = 1.6
/** Item boxes and boost pads: spread round the lap, on calm bits of road. */
const layOut = (track: Track) => {
  const { main, length } = track
  const { raster } = track.plan
  const rough = (s: number, from: number, to: number) => {
    let sum = 0
    for (let d = from; d <= to; d += 2) {
      const i = index(main, s + d)
      sum +=
        Math.abs(main.bend[i]!) +
        0.6 * Math.abs(main.pitch[i]!) +
        (main.kind[i] === AIR ? 1 : 0) +
        (main.half[i]! < 2.4 ? 0.2 : 0)
    }
    if (raster && s + to > raster.s0 - 6 && s + from < raster.s1 + 6) {
      sum += 3
    }
    return sum + track.hazards.filter((h) => h.path === 0 && mod(s - h.s0 + 12, length) < h.s1 - h.s0 + 24).length
  }
  const calm = (s: number, span: number, from: number, to: number) => {
    let best = s
    let least = Infinity
    for (let d = -span; d <= span; d += 2) {
      const x = rough(s + d, from, to) + Math.abs(d) * 0.001
      if (x < least) {
        least = x
        best = s + d
      }
    }
    return { s: mod(best, length), rough: least }
  }
  const rows = Math.max(3, Math.round(length / 330))
  for (let r = 0; r < rows; r++) {
    const { s } = calm(((r + 0.5) / rows) * length, length / rows / 4, -6, 10)
    const h = main.half[index(main, s)]!
    const count = h > 3.8 ? 4 : 3
    for (let k = 0; k < count; k++) {
      track.boxes.push({ path: 0, s, t: ((k + 0.5) / count - 0.5) * 2 * (h - 0.5) })
    }
  }
  const pads = Math.round(length / 210)
  for (let r = 0; r < pads; r++) {
    const { s, rough: x } = calm(((r + 0.95) / pads) * length, length / pads / 3, -4, 30)
    if (x > 0.7 || s < 12 || s > length - 40 || track.boxes.some((b) => Math.abs(b.s - s) < 16)) {
      continue
    }
    track.pads.push({ path: 0, s, t: (r % 2 !== 0 ? 1 : -1) * Math.max(0, main.half[index(main, s)]! - 2.3) })
  }
  // The way the cutter went: over, along, back, along.
  if (raster) {
    for (let k = 0; k < 4; k++) {
      track.pads.push({ path: 0, s: raster.s0 + 4 + k * 15, t: (k % 2 !== 0 ? 1 : -1) * RASTER })
    }
  }
  // A long jump always has a pad in front of it.
  for (let i = 1; i < main.n; i++) {
    if (main.kind[i] !== AIR || main.kind[i - 1] === AIR) {
      continue
    }
    let size = 0
    while (main.kind[mod(i + size, main.n)] === AIR) {
      size++
    }
    if (size > 40) {
      track.pads.push(
        { path: 0, s: mod(i * main.ds - 26, length), t: -1.9 },
        { path: 0, s: mod(i * main.ds - 26, length), t: 1.9 },
      )
    }
  }
  for (const f of track.forks) {
    const p = f.path
    const s = p.length * 0.5
    track.boxes.push({ path: p.id, s, t: 0 })
    if (p.length > f.s1 - f.s0) {
      track.pads.push({ path: p.id, s: p.length * 0.3, t: 0 }, { path: p.id, s: p.length * 0.72, t: 0 })
    }
  }
}
