// Places the boards beside the road by rule, and checks that none stands wrong.
import { must } from '../../core/must'
import type { Vector3 } from 'three'
import { raycast } from '../../core/surface'
import { AIR, at, index, mod, type Path, V } from './path'
import type { Track } from './track'

/**
 * Boards beside the road, placed by rule: a turn arrow on the outside of each real bend, a warning shortly before a jump or a
 * hazard, the start banner, a few sponsors and name tags on straights. A candidate that fails any test is dropped, so it holds
 * for any course on any part.
 */
type BoardKind = 'turn' | 'warn' | 'sponsor' | 'tag' | 'gantry'
export interface Board {
  kind: BoardKind
  path: number
  s: number
  /** Turn: -1 bends left, 1 right. Warn: which of the warning art. Sponsor: its slot on the sheet. Tag: the index in the path's signs. */
  art: number | string
  /** Middle of the face. */
  pos: Vector3
  up: Vector3
  /** Faces the drivers who come up to it. */
  normal: Vector3
  w: number
  h: number
  /** Where the posts stand on the ground. */
  feet: Array<Vector3>
  /** Where a driver sees it from. */
  eye: Vector3
}

/** The art of a board whose art is a number: a turn, a sponsor slot, a tag's sign. */
export const artNumber = (b: Board): number => {
  if (typeof b.art !== 'number') {
    throw new Error(`${b.kind} board art is not a number`)
  }
  return b.art
}
/** The art of a board whose art is a name. */
export const artText = (b: Board): string => {
  if (typeof b.art !== 'string') {
    throw new Error(`${b.kind} board art is not a name`)
  }
  return b.art
}

const CLEAR = 1.5
const MARGIN = 2.5
const SIZES: Record<BoardKind, [number, number]> = {
  turn: [4.6, 3.6],
  warn: [5.2, 3.6],
  sponsor: [7.4, 2.9],
  tag: [7.4, 2.9],
  gantry: [0, 2],
}
const n_ = V()
const t_ = V()
const r_ = V()

/** Distance of a point from the nearest road, along the road's own plane, and whether it is in that road's level. */
const roadGap = (track: Track, q: Vector3, level = 7) => {
  let gap = Infinity
  const d = V()
  for (const p of track.paths) {
    for (let k = 0; k < p.n; k += 2) {
      d.subVectors(q, p.C[k]!)
      const dn = d.dot(p.N[k]!)
      if (Math.abs(dn) > level) {
        continue
      }
      gap = Math.min(gap, Math.sqrt(Math.max(0, d.lengthSq() - dn * dn)) - p.half[k]!)
    }
  }
  return gap
}

const faceGrid = (b: Board, nx: number, ny: number, depths: Array<number>) => {
  const x = V().crossVectors(b.up, b.normal).normalize()
  const out: Array<Vector3> = []
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= ny; j++) {
      for (const d of depths) {
        out.push(
          b.pos
            .clone()
            .addScaledVector(x, (i / nx - 0.5) * b.w)
            .addScaledVector(b.up, (j / ny - 0.5) * b.h)
            .addScaledVector(b.normal, d),
        )
      }
    }
  }
  return out
}

/** Tries to stand one board. Returns it, or null when anything about the place is wrong. */
const stand = (
  track: Track,
  boards: Array<Board>,
  pi: number,
  kind: BoardKind,
  s: number,
  side: number,
  lat: number,
  mode: 'road' | 'drivers',
  art: number | string,
): Board | null => {
  const p = track.paths[pi]!
  if (!p.closed && (s < 8 || s > p.length - 8)) {
    return null
  }
  s = p.closed ? mod(s, p.length) : s
  const [w, h] = SIZES[kind]
  const i = index(p, s)
  const c = at(p, s, side * (p.half[i]! + lat), V(), n_, t_, r_)
  const up = n_.clone()
  const eye = at(p, s - 14, 0, V()).addScaledVector(up, 4)
  const normal = mode === 'road' ? V().addScaledVector(r_, -side).addScaledVector(t_, -0.3) : eye.clone().sub(c)
  normal.addScaledVector(up, -normal.dot(up))
  if (normal.lengthSq() < 1e-6) {
    return null
  }
  normal.normalize()
  const x = V().crossVectors(up, normal).normalize()
  // The ground under both posts: flat, and at the road's level.
  const feet: Array<Vector3> = []
  for (const k of [-1, 1]) {
    const from = c
      .clone()
      .addScaledVector(x, k * (w / 2 - 0.9))
      .addScaledVector(up, 3)
    const hit = raycast(track.world, from, up.clone().negate(), 6)
    if (!hit || hit.distance < 1.6 || hit.distance > 4.6 || Math.abs(hit.normal.dot(up)) < 0.8) {
      return null
    }
    feet.push(hit.point.clone())
  }
  const base = feet[0]!.clone().add(feet[1]!).multiplyScalar(0.5)
  if (Math.abs(feet[0]!.clone().sub(feet[1]!).dot(up)) > 0.15) {
    return null
  }
  const board: Board = {
    kind,
    path: pi,
    s,
    art,
    pos: base.addScaledVector(up, CLEAR + h / 2),
    up,
    normal,
    w,
    h,
    feet,
    eye,
  }
  // Clear of every road, with the racing line's room.
  const parts = [...faceGrid(board, 6, 3, [0]), ...feet, ...feet.map((f) => f.clone().addScaledVector(up, 1))]
  if (parts.some((q) => roadGap(track, q) < MARGIN)) {
    return null
  }
  // Not in the metal or touching anything, and the posts not buried.
  if (faceGrid(board, 6, 3, [-0.4, 0.4]).some((q) => must(track.world.bvh.closestPointToPoint(q)).distance < 0.5)) {
    return null
  }
  // Faces the drivers, and nothing is between.
  const toEye = eye.clone().sub(board.pos)
  const far = toEye.length()
  if (normal.dot(toEye) / far < 0.3 || raycast(track.world, eye, toEye.clone().negate().normalize(), far - 1)) {
    return null
  }
  const spot = (a: Vector3, b: Vector3, q: Vector3) => {
    const ab = b.clone().sub(a)
    const f = Math.max(0, Math.min(1, q.clone().sub(a).dot(ab) / ab.lengthSq()))
    return a.clone().addScaledVector(ab, f).distanceTo(q)
  }
  for (const o of boards) {
    if (o.pos.distanceTo(board.pos) < 11 || (o.path === pi && Math.abs(o.s - s) < 22)) {
      return null
    }
    if (spot(eye, board.pos, o.pos) < 4.2 || spot(o.eye, o.pos, board.pos) < 4.2) {
      return null
    }
  }
  return board
}

const straight = (p: Path, s: number, before: number, after: number, bend = 0.02) => {
  for (let d = -before; d <= after; d += 1) {
    const k = index(p, s + d)
    if (Math.abs(p.bend[k]!) > bend || Math.abs(p.pitch[k]!) > 0.03 || p.kind[k] !== 0) {
      return false
    }
  }
  return true
}

export const planBoards = (track: Track): Array<Board> => {
  const boards: Array<Board> = []
  const add = (b: Board | null) => b && boards.push(b)
  const tries = (
    pi: number,
    kind: BoardKind,
    spots: Array<number>,
    sides: Array<number>,
    lats: Array<number>,
    mode: 'road' | 'drivers',
    art: number | string,
  ) => {
    for (const s of spots) {
      for (const lat of lats) {
        for (const side of sides) {
          const b = stand(track, boards, pi, kind, s, side, lat, mode, art)
          if (b) {
            return boards.push(b) > 0
          }
        }
      }
    }
    return false
  }
  const { main } = track
  // The start banner, between the two stack lights.
  {
    const half = main.half[0]! + 0.5
    const center = at(main, 0.5, 0, V(), n_, t_)
    const up = n_.clone()
    const normal = t_.clone().negate()
    const b: Board = {
      kind: 'gantry',
      path: 0,
      s: 0.5,
      art: 0,
      pos: center.addScaledVector(up, 5.2),
      up,
      normal,
      w: half * 2,
      h: SIZES.gantry[1],
      feet: [],
      eye: at(main, -14, 0, V()).addScaledVector(up, 4),
    }
    if (!faceGrid(b, 8, 2, [0]).some((q) => must(track.world.bvh.closestPointToPoint(q)).distance < 0.4)) {
      add(b)
    }
  }
  // A warning a little before each jump and hazard.
  for (const [pi, p] of track.paths.entries()) {
    for (let k = 1; k < p.n; k++) {
      if (p.kind[k] === AIR && p.kind[k - 1] !== AIR) {
        tries(pi, 'warn', [k * p.ds - 22, k * p.ds - 30, k * p.ds - 16], [1, -1], [3.2, 4.6], 'drivers', 'jump')
      }
    }
  }
  for (const h of track.hazards) {
    tries(h.path, 'warn', [h.s0 - 22, h.s0 - 30, h.s0 - 16], [1, -1], [3.2, 4.6], 'drivers', h.kind)
  }
  // A turn arrow on the outside of the sharpest bends, one per run of them.
  const bends: Array<{ pi: number; k: number; len: number; angle: number; dir: number }> = []
  for (const [pi, p] of track.paths.entries()) {
    let k = 0
    while (k < p.n) {
      const dir = Math.sign(p.bend[k]!)
      if (dir === 0 || Math.abs(p.bend[k]!) < 0.03) {
        k++
        continue
      }
      let e = k
      let angle = 0
      while (e < p.n && Math.sign(p.bend[e]!) === dir && Math.abs(p.bend[e]!) > 0.02) {
        angle += Math.abs(p.bend[e++]!) * p.ds
      }
      if (angle > 0.9 && e - k > 6) {
        bends.push({ pi, k, len: (e - k) * p.ds, angle, dir })
      }
      k = e + 1
    }
  }
  let turns = 0
  for (const { pi, k, len, dir } of bends.sort((a, b) => b.angle - a.angle)) {
    const ds = track.paths[pi]!.ds
    if (turns >= 3 || boards.some((o) => o.kind === 'turn' && o.path === pi && Math.abs(o.s - k * ds) < 70)) {
      continue
    }
    if (
      tries(
        pi,
        'turn',
        [0.2, 0.35, 0.05, 0.5].map((f) => k * ds + len * f),
        [-dir],
        [3.2, 4.8],
        'drivers',
        dir,
      )
    ) {
      turns++
    }
  }
  // Sponsors and name tags, parallel to the road on straights.
  const SPONSORS = 2
  const spread = (kind: 'sponsor' | 'tag', count: number, art: (n: number) => number) => {
    for (let n = 0; n < count; n++) {
      const target = (main.length * (n + 0.5)) / count + (kind === 'tag' ? main.length / count / 4 : 0)
      const spots: Array<number> = []
      for (let d = 0; d <= main.length / count / 2; d += 12) {
        spots.push(target + d, target - d)
      }
      tries(
        0,
        kind,
        spots.filter((s) => straight(main, s, 8, 12)),
        n % 2 !== 0 ? [1, -1] : [-1, 1],
        [3.4, 4.8],
        'road',
        art(n),
      )
    }
  }
  spread('sponsor', SPONSORS, (n) => n)
  const named = main.signs.map((_, i) => i).filter((i) => main.signs[i]!.note)
  spread('tag', 1, () => named[Math.floor(named.length / 2)] ?? 0)
  return boards
}
