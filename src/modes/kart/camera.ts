// The follow camera: where it sits behind a kart, and the rail it is worked out along beforehand so it knows what is round the corner.
import type { Vector3 } from 'three'
import type { Part } from '../../core/part'
import { closest, raycast } from '../../core/surface'
import { AIR, at, clamp, index, mod, type Path, smooth, V } from './path'

/** How the camera sits behind the kart: mm back, mm up, field of view, and how far ahead of the kart it looks. */
export interface Rig {
  back: number
  up: number
  fov: number
  ahead: number
}
export const RIGS = {
  far: { back: 30, up: 21, fov: 47, ahead: 17 },
  close: { back: 13, up: 7, fov: 60, ahead: 9 },
} satisfies Record<string, Rig>

/** The way a camera takes along one path: worked out beforehand, so it knows what is round the corner. */
export interface Rail {
  path: Path
  step: number
  n: number
  eye: Array<Vector3>
  /** Up of the picture, and the direction it looks along the road. */
  up: Array<Vector3>
  ahead: Array<Vector3>
  /** Share of places where the kart was hidden from the camera, and where it is tight. */
  hidden: number
  close: number
}

interface Spot {
  p: Vector3
  cost: number
}

const STEP = 4

/** `pause` is awaited now and then so the page stays alive. */
export const makeRail = async (world: Part, path: Path, rig: Rig, pause: () => Promise<void>): Promise<Rail> => {
  const n = path.closed ? Math.round(path.length / STEP) : Math.max(2, Math.ceil(path.length / STEP) + 1)
  const step = path.closed ? path.length / n : path.length / (n - 1)
  const get = (s: number) => index(path, s)
  const up: Array<Vector3> = []
  const ahead: Array<Vector3> = []
  for (let i = 0; i < n; i++) {
    const s = i * step
    const u = V()
    const f = V()
    // Tip over an edge a little before the kart does.
    for (let d = -5; d <= 15; d += 1.5) {
      const w = 1 - Math.abs(d - 4) / 15
      u.addScaledVector(path.N[get(s + d)]!, w)
      f.addScaledVector(path.T[get(s + d * 0.8)]!, w)
    }
    if (u.lengthSq() < 0.05) {
      u.copy(path.N[get(s)]!)
    }
    u.normalize()
    f.addScaledVector(u, -f.dot(u))
    if (f.lengthSq() < 0.05) {
      f.copy(path.T[get(s)]!).addScaledVector(u, -path.T[get(s)]!.dot(u))
    }
    up.push(u)
    ahead.push(f.normalize())
  }
  const ups = smooth(up, 5 / step, path.closed).map((p) => p.normalize())
  const aheads = smooth(ahead, 5 / step, path.closed).map((p, i) =>
    p.addScaledVector(ups[i]!, -p.dot(ups[i]!)).normalize(),
  )
  const long = Math.hypot(rig.back, rig.up)
  const tilt = Math.atan2(rig.up, rig.back)
  const spots: Array<Array<Spot>> = []
  const kart = V()
  const normal = V()
  const head = V()
  const dir = V()
  const side = V()
  const seen = V()
  for (let i = 0; i < n; i++) {
    if (i % 24 === 23) {
      await pause()
    }
    const s = i * step
    at(path, s, 0, kart, normal)
    head.copy(kart).addScaledVector(normal, 1.3)
    side.crossVectors(aheads[i]!, ups[i]!).normalize()
    const list: Array<Spot> = []
    const consider = (p: Vector3, cost: number) => {
      dir.subVectors(p, head)
      const d = dir.length()
      const hit = raycast(world, head, dir.divideScalar(d), d + 1.2)
      if (hit && hit.distance < d + 0.2) {
        // Come in front of whatever it is, if that leaves enough room.
        const room = hit.distance - 1.4
        if (room < 5.5) {
          return
        }
        p = head.clone().addScaledVector(dir, room)
        cost += (1 - room / d) * 26 + 3
      }
      const wall = closest(world, p).distance
      if (wall < 1.1) {
        return
      }
      cost += Math.max(0, 3 - wall) * 3
      for (const [k, w] of [
        [9, 7],
        [18, 5],
        [30, 3],
      ] as const) {
        const j = get(s + k)
        seen.copy(path.C[j]!).addScaledVector(path.N[j]!, 0.8)
        dir.subVectors(seen, p)
        const l = dir.length()
        if (raycast(world, p, dir.divideScalar(l), l - 0.3)) {
          cost += w
        }
      }
      list.push({ p, cost })
    }
    for (const far of [1, 0.72, 0.48]) {
      for (const e of [-0.28, 0, 0.26, 0.55, 0.85]) {
        for (const y of [-0.7, -0.33, 0, 0.33, 0.7]) {
          const a = clamp(tilt + e, 0.12, 1.5)
          const p = kart
            .clone()
            .addScaledVector(aheads[i]!, -Math.cos(a) * Math.cos(y) * long * far)
            .addScaledVector(side, Math.cos(a) * Math.sin(y) * long * far)
            .addScaledVector(ups[i]!, Math.sin(a) * long * far)
          consider(p, (1 - far) * 17 + (e < 0 ? e * e * 60 : e * e * 13) + y * y * 13)
        }
      }
    }
    // Through a hole: follow along the road itself.
    for (const [d, h] of [
      [9, 2.9],
      [13, 3.4],
      [10, 6],
    ] as const) {
      const j = get(s - d)
      if (path.kind[j] !== AIR) {
        consider(path.C[j]!.clone().addScaledVector(path.N[j]!, h), 21)
      }
    }
    if (list.length === 0) {
      list.push({ p: head.clone().addScaledVector(aheads[i]!, -6).addScaledVector(normal, 1.4), cost: 90 })
    }
    spots.push(list)
  }
  await pause()
  // The cheapest smooth way through all of them.
  const rounds = path.closed ? 2 : 1
  let score = spots[0]!.map((x) => x.cost)
  const from: Array<Array<number>> = []
  const K = 0.42 / (step * step)
  for (let q = 1; q < n * rounds; q++) {
    const i = q % n
    const j = (q - 1) % n
    const move = V().subVectors(path.C[get(i * step)]!, path.C[get(j * step)]!)
    const back: Array<number> = []
    score = spots[i]!.map((x) => {
      let best = Infinity
      let which = 0
      const [px, py, pz] = [x.p.x - move.x, x.p.y - move.y, x.p.z - move.z]
      spots[j]!.forEach((y, k) => {
        const d = (px - y.p.x) ** 2 + (py - y.p.y) ** 2 + (pz - y.p.z) ** 2
        const c = score[k]! + d * K
        if (c < best) {
          best = c
          which = k
        }
      })
      back.push(which)
      return best + x.cost
    })
    from.push(back)
    if (q % 200 === 0) {
      await pause()
    }
  }
  let k = score.indexOf(Math.min(...score))
  const pick = new Array<number>(n).fill(0)
  for (let q = n * rounds - 1; q >= 0; q--) {
    if (q < n * rounds && q >= n * (rounds - 1)) {
      pick[q % n] = k
    }
    if (q > 0) {
      k = from[q - 1]![k]!
    }
  }
  // Smooth it as an offset from the road, then keep it off the metal.
  const base = Array.from({ length: n }, (_, i) => path.C[get(i * step)])
  let off = pick.map((c, i) => spots[i]![c]!.p.clone().sub(base[i]!))
  let hidden = 0
  let tight = 0
  for (let pass = 0; pass < 3; pass++) {
    off = smooth(off, (pass !== 0 ? 1.6 : 3.4) * (3 / step), path.closed)
    off = off.map((o, i) => {
      head.copy(base[i]!).addScaledVector(path.N[get(i * step)]!, 1.3)
      const eye = base[i]!.clone().add(o)
      dir.subVectors(eye, head)
      const d = dir.length()
      const hit = raycast(world, head, dir.divideScalar(d), d + 1)
      if (hit) {
        eye.copy(head).addScaledVector(dir, Math.max(2.5, hit.distance - 1.2))
        if (pass === 2) {
          hidden++
        }
      }
      if (pass === 2 && d < long * 0.45) {
        tight++
      }
      return eye.sub(base[i]!)
    })
  }
  return { path, step, n, eye: off, up: ups, ahead: aheads, hidden: hidden / n, close: tight / n }
}

const lerpAt = (list: Array<Vector3>, rail: Rail, s: number, out: Vector3) => {
  const { n, path, step } = rail
  const w = path.closed ? mod(s / step, n) : clamp(s / step, 0, n - 1.001)
  const i = Math.floor(w) % n
  return out.copy(list[i]!).lerp(list[path.closed ? (i + 1) % n : Math.min(n - 1, i + 1)]!, w - Math.floor(w))
}
/** Eye (as an offset from the middle of the road), up and direction at `s`. */
export const onRail = (rail: Rail, s: number, eye: Vector3, up: Vector3, ahead: Vector3) => {
  lerpAt(rail.eye, rail, s, eye)
  lerpAt(rail.up, rail, s, up).normalize()
  lerpAt(rail.ahead, rail, s, ahead).normalize()
}
