// The first look at a part from above: decides whether it needs a bowl poured round it and where the furniture goes.

import { Ray, Vector3 } from 'three'
import { firstHit } from '../../core/rays'
import type { Part } from '../../core/part'
import { cove, type Piece, RECIPES, wayUp } from './kit'
import { seeded } from './random'

/** The part from above, in park units: the first look that decides what to build round it. */
export interface Survey {
  k: number
  /** No walls of its own, so a bowl is poured round it and the bench is part of the park. */
  arena: boolean
  /** The floor round the part. A tall part is sunk into its fixture until its top is within reach. */
  groundZ: number
  pieces: Array<Piece>
}

const S = 2
export const PAD = 60
export const RING = { top: 9.5, radius: 32, inset: 12 }

export const survey = (part: Part, k: number): Survey => {
  const min = part.min.clone().multiplyScalar(k)
  const max = part.max.clone().multiplyScalar(k)
  const nx = Math.ceil((max.x - min.x + 2 * PAD) / S)
  const ny = Math.ceil((max.y - min.y + 2 * PAD) / S)
  const x0 = min.x - PAD
  const y0 = min.y - PAD
  const h = new Float32Array(nx * ny).fill(-Infinity)
  const ray = new Ray(new Vector3(), new Vector3(0, 0, -1))
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) {
      const X = (x0 + (x + 0.501) * S) / k
      const Y = (y0 + (y + 0.499) * S) / k
      if (X < part.min.x || X > part.max.x || Y < part.min.y || Y > part.max.y) {
        continue
      }
      ray.origin.set(X, Y, part.max.z + 1)
      const hit = firstHit(part.bvh, ray)
      if (hit) {
        h[x + nx * y] = hit.point.z * k
      }
    }
  }
  const on: Array<number> = []
  h.forEach((z, i) => z > -Infinity && on.push(i))

  // Is this a tray with walls, or something standing in the open? Ask which spots are walled in.
  const step = 8.5
  let inside = 0
  for (const i of on) {
    if (h[i]! <= min.z + 0.01) {
      continue
    }
    const x = i % nx
    const y = (i / nx) | 0
    const sees = [1, -1, nx, -nx].every((o) => {
      const steps = o === 1 ? nx - 1 - x : o === -1 ? x : o === nx ? ny - 1 - y : y
      for (let s = 1; s <= steps; s++) {
        if (h[i + o * s]! > h[i]! + step) {
          return true
        }
      }
      return false
    })
    if (sees) {
      inside++
    }
  }
  const arena = inside / Math.max(1, on.length) < 0.24

  // Nobody can skate up a cube, so bury it until its top is one good wall high.
  let groundZ = min.z
  if (arena && max.z - min.z > 14) {
    const bins = new Float32Array(Math.ceil((max.z - min.z) / 3) + 1)
    for (const i of on) {
      bins[Math.floor((h[i]! - min.z) / 3)]!++
    }
    let deck = bins.length - 1
    let seen = 0
    while (
      deck > 0 &&
      bins[deck]! + (bins[deck - 1] ?? 0) < on.length * 0.13 &&
      (seen += bins[deck]!) < on.length * 0.35
    ) {
      deck--
    }
    groundZ = Math.max(min.z, min.z + (deck + 0.5) * 3 - 10.5)
  }

  // The lie of the land with the bowl round it, for placing things.
  const land = new Float32Array(nx * ny)
  const cx = (min.x + max.x) / 2
  const cy = (min.y + max.y) / 2
  const hx = (max.x - min.x) / 2 + PAD - RING.inset
  const hy = (max.y - min.y) / 2 + PAD - RING.inset
  for (let i = 0; i < land.length; i++) {
    const x = x0 + ((i % nx) + 0.5) * S
    const y = y0 + (((i / nx) | 0) + 0.5) * S
    const qx = Math.abs(x - cx) - hx + RING.radius
    const qy = Math.abs(y - cy) - hy + RING.radius
    const ring = RING.radius - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0)
    land[i] = arena
      ? ring < 0
        ? groundZ + RING.top
        : Math.max(groundZ, h[i]!)
      : h[i] === -Infinity
        ? min.z - 99
        : h[i]!
  }
  const at = (x: number, y: number) => {
    const i = Math.floor((x - x0) / S)
    const j = Math.floor((y - y0) / S)
    return i < 0 || j < 0 || i >= nx || j >= ny ? 1e3 : land[i + nx * j]!
  }
  const flat = (x: number, y: number, yaw: number, u0: number, u1: number, w: number, z: number, slack = 0.7) => {
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    for (let v = -w; v <= w + 0.01; v += Math.min(4, w)) {
      for (let u = u0; u <= u1; u += 3) {
        if (Math.abs(at(x + c * u - s * v, y + s * u + c * v) - z) > slack) {
          return false
        }
      }
    }
    return true
  }

  const random = seeded(31)
  const pieces: Array<Piece> = []
  const taken: Array<{ p: Vector3; r: number }> = []
  const cells: Array<number> = []
  land.forEach((z, i) => z > min.z - 9 && z < 500 && cells.push(i))
  const pick = () => {
    const i = cells[(random() * cells.length) | 0]!
    return new Vector3(x0 + ((i % nx) + random()) * S, y0 + (((i / nx) | 0) + random()) * S, land[i])
  }

  // Ways up on to the part first.
  if (arena) {
    let ways = 0
    for (let tries = 0; tries < 26000 && ways < 4; tries++) {
      const p = pick()
      if (p.z > groundZ + 0.5) {
        continue
      }
      const yaw = tries % 3 !== 0 ? ((random() * 4) | 0) * (Math.PI / 2) : random() * 6.283
      const c = Math.cos(yaw)
      const s = Math.sin(yaw)
      const deck = at(p.x + c * 5, p.y + s * 5)
      const rise = deck - groundZ
      if (rise < 5 || rise > 21) {
        continue
      }
      if (!flat(p.x, p.y, yaw, 4, 13, 12, deck)) {
        continue
      }
      // Slide up to the very edge.
      let edge = 4
      while (edge > -1 && Math.abs(at(p.x + c * (edge - 0.5), p.y + s * (edge - 0.5)) - deck) < 0.7) {
        edge -= 0.5
      }
      const lip = new Vector3(p.x + c * edge, p.y + s * edge, groundZ)
      if (!flat(lip.x, lip.y, yaw, -rise * 2 - 9, -2.5, 12, groundZ)) {
        continue
      }
      if (taken.some((t) => t.p.distanceTo(lip) < 80)) {
        continue
      }
      pieces.push(wayUp(lip, yaw, rise))
      const mid = lip.clone().add(new Vector3(-c * rise, -s * rise, 0))
      taken.push({ p: mid, r: rise + 14 })
      ways++
    }
  }

  // Walls nobody can reach the top of get a ramp with a lip somebody can, wherever there is a run at it.
  if (!arena) {
    for (let tries = 0, ramps = 0; tries < 60000 && ramps < 6; tries++) {
      const p = pick()
      const yaw = ((random() * 8) | 0) * (Math.PI / 4)
      const c = Math.cos(yaw)
      const s = Math.sin(yaw)
      const width = tries < 20000 ? 30 : tries < 40000 ? 22 : 16
      const w = width / 2
      // Back up to the wall.
      let back = 0
      while (back < 30 && at(p.x - c * back, p.y - s * back) < p.z + 12) {
        back += 1
      }
      if (back >= 30) {
        continue
      }
      const wall = new Vector3(p.x - c * back, p.y - s * back, p.z)
      let far = 0
      let straight = true
      for (let v = -w; v <= w + 0.01 && straight; v += 2) {
        let d = -5
        while (d < 7 && at(wall.x + c * d - s * v, wall.y + s * d + c * v) > p.z + 10) {
          d += 1
        }
        // How far out the wall comes at this place across.
        if (d >= 7 || d < -4) {
          straight = false
        }
        far = Math.max(far, d)
      }
      if (!straight) {
        continue
      }
      const deck = 5.5
      const lip = wall.clone().add(new Vector3(c * (far + deck), s * (far + deck), 0))
      if (!flat(lip.x, lip.y, yaw, -3, 7 + 26, w, p.z)) {
        continue
      }
      if (taken.some((t) => t.p.distanceTo(lip) < t.r + w + 6)) {
        continue
      }
      pieces.push(cove(lip, yaw, width, far + deck + 3))
      taken.push({ p: lip.clone().add(new Vector3(c * 4, s * 4, 0)), r: w + 3 })
      ramps++
    }
  }

  // Then something to do wherever there is nothing. A part with its own walls only gets a little.
  const order = arena
    ? [
        'funbox',
        'hose',
        'spine',
        'ledge',
        'gap',
        'rail',
        'nut',
        'wall',
        'rollers',
        'blocks',
        'ledge',
        'rail',
        'hose',
        'nut',
      ]
    : ['rail', 'funbox', 'nut']
  const open = cells.length * S * S
  const limit = arena ? Math.min(12, Math.max(4, Math.round(open / 5200))) : Math.min(3, Math.floor(open / 9000))
  const runUp = arena ? 13 : 24
  let placed = 0
  for (const name of order) {
    if (placed >= limit) {
      break
    }
    const recipe = RECIPES[name]!
    let best: { p: Vector3; yaw: number } | null = null
    let far = arena ? 4 : 20
    for (let tries = 0; tries < 900; tries++) {
      const p = pick()
      const yaw = tries % 4 !== 0 ? ((random() * 4) | 0) * (Math.PI / 2) : random() * 6.283
      const r = Math.hypot(recipe.length, recipe.width) / 2
      let gap = Math.min(70, ...taken.map((t) => t.p.distanceTo(p) - t.r - r))
      // On top of the part beats round it.
      if (p.z > groundZ + 4) {
        gap += 30
      }
      if (gap <= far) {
        continue
      }
      if (!flat(p.x, p.y, yaw, -recipe.length / 2 - runUp, recipe.length / 2 + runUp, recipe.width / 2 + 5, p.z)) {
        continue
      }
      far = gap
      best = { p, yaw }
    }
    if (!best) {
      continue
    }
    // Sit on the real surface, not the coarse map's idea of it.
    pieces.push(...recipe.build(best.p, best.yaw))
    taken.push({ p: best.p, r: Math.hypot(recipe.length, recipe.width) / 2 })
    placed++
  }
  return { k, arena, groundZ, pieces }
}
