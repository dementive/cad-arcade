// Cuts the part into flat slices, each a grid of distances, that the block of the game is made from.
import { must } from '../../core/must'
import { DoubleSide, Matrix4, Ray, Vector3 } from 'three'
import { findRounds } from '../../core/rounds'
import { factOf, isHole, isPocket, nameOf, placeOf } from '../../core/shopfacts'
import type { Part } from '../../core/part'
import { voxelize } from '../../core/voxels'
import { N, ROOMS } from './rules'

/** One cut through the part, in tiles: everything the game has to know about it. Plain data. */
export interface Slice {
  id: string
  name: string
  /** Tiles. */
  w: number
  h: number
  /** `w * N` by `h * N`, row 0 at the top: distance to the cut outline in tiles, below zero in the metal. */
  sdf: Float32Array
  /** 1 for each tile that has more of the part behind it, further back than the cut. */
  back: Array<number>
  /** Real millimetres per tile. */
  mm: number
  axis: 'x' | 'y' | 'z'
  /** Takes the part to where the slice is: x right, y up from the bottom edge of the slice, the cut at z = 0, the rest behind it. */
  matrix: Array<number>
  /** How far the part goes back from the cut, and how far the half that was sawn off came forward, in tiles. */
  behind: number
  ahead: number
  /** What the drawing calls things, where they come through the cut or nearly. */
  labels: Array<{ x: number; y: number; name: string; fact: string; hole: boolean }>
}

const PAD = 2

/** Tiles of open space with metal on three of four sides, or between two walls: places worth finding. */
export const hollowness = (solid: (x: number, y: number) => boolean, w: number, h: number, narrow = 11) => {
  const see = (sx: number, sy: number) => {
    // How far it is to metal that way; 0 for none.
    const out = new Int16Array(w * h)
    const xs = sx > 0 ? [...Array(w).keys()].reverse() : [...Array(w).keys()]
    const ys = sy > 0 ? [...Array(h).keys()].reverse() : [...Array(h).keys()]
    for (const y of ys) {
      for (const x of xs) {
        const [nx, ny] = [x + sx, y + sy]
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) {
          continue
        }
        const d = out[nx + ny * w]
        out[x + y * w] = solid(nx, ny) ? 1 : d !== undefined && d !== 0 ? d + 1 : 0
      }
    }
    return out
  }
  const [r, l, d, u] = [see(1, 0), see(-1, 0), see(0, 1), see(0, -1)]
  const out = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) {
    if (solid(i % w, (i / w) | 0)) {
      continue
    }
    const n = +!((r[i] ?? 0) === 0) + +!((l[i] ?? 0) === 0) + +!((d[i] ?? 0) === 0) + +!((u[i] ?? 0) === 0)
    const [ri, li, di, ui] = [r[i]!, l[i]!, d[i]!, u[i]!]
    const shaft = ri !== 0 && li !== 0 && ri + li <= narrow
    const bore = di !== 0 && ui !== 0 && di + ui <= narrow
    out[i] = n >= 3 ? 1 : shaft ? 2 : bore ? 3 : 0
  }
  return out
}

/** The BVH answers null for a ray that hits nothing; its typings do not say so. */
const missed = (hit: unknown) => hit === null

const AXES = ['x', 'y', 'z'] as const
/** In-plane right and up for each way of looking. */
const FRAMES = {
  x: [
    [new Vector3(0, 1, 0), new Vector3(0, 0, 1)],
    [new Vector3(0, -1, 0), new Vector3(0, 0, 1)],
  ],
  y: [
    [new Vector3(1, 0, 0), new Vector3(0, 0, 1)],
    [new Vector3(-1, 0, 0), new Vector3(0, 0, 1)],
  ],
  z: [
    [new Vector3(1, 0, 0), new Vector3(0, 1, 0)],
    [new Vector3(-1, 0, 0), new Vector3(0, 1, 0)],
  ],
} as const

interface Cut {
  axis: 'x' | 'y' | 'z'
  at: number
  score: number
  front: number
}

/** Every place to saw the part, and how much there would be to see and to explore. */
const survey = (part: Part): Array<Cut> => {
  const vox = voxelize(part, Math.max(part.size.x, part.size.y, part.size.z) / 80, 1)
  const n = { x: vox.nx, y: vox.ny, z: vox.nz }
  const at = (x: number, y: number, z: number) => vox.solid[x + vox.nx * (y + vox.ny * z)]!
  const options: Array<Cut> = []
  let all = 0
  for (let i = 0; i < vox.solid.length; i++) {
    all += vox.solid[i]!
  }
  for (const axis of AXES) {
    const [u, v] = axis === 'x' ? (['y', 'z'] as const) : axis === 'y' ? (['x', 'z'] as const) : (['x', 'y'] as const)
    const [pu, pv] = [part.size[u], part.size[v]]
    const tile = 1 / Math.min(44 / pu, 44 / pv)
    const [w, h] = [Math.max(1, Math.round(pu / tile)) + 2, Math.max(1, Math.round(pv / tile)) + 2]
    let before = 0
    for (let k = 1; k < n[axis] - 1; k++) {
      const grid = new Uint8Array(w * h)
      let area = 0
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const a = Math.floor(((x - 0.5) * tile) / vox.cell) + 1
          const b = Math.floor(((h - 1.5 - y) * tile) / vox.cell) + 1
          if (a < 0 || b < 0 || a >= n[u] || b >= n[v]) {
            continue
          }
          grid[x + y * w] = axis === 'x' ? at(k, a, b) : axis === 'y' ? at(a, k, b) : at(a, b, k)
          area += grid[x + y * w]!
        }
      }
      let here = 0
      for (let b = 0; b < n[v]; b++) {
        for (let a = 0; a < n[u]; a++) {
          here += axis === 'x' ? at(k, a, b) : axis === 'y' ? at(a, k, b) : at(a, b, k)
        }
      }
      const front = (before + here / 2) / (all !== 0 ? all : 1)
      before += here
      if (area < 24) {
        continue
      }
      // What can be got at from outside the part. A closed ring is only there to be looked at.
      const outside = new Uint8Array(w * h)
      const flood = [0]
      outside[0] = 1
      while (flood.length !== 0) {
        const j = must(flood.pop())
        for (const m of [j % w !== 0 ? j - 1 : -1, j % w < w - 1 ? j + 1 : -1, j - w, j + w]) {
          if (m >= 0 && m < w * h && (outside[m] ?? 0) === 0 && (grid[m] ?? 0) === 0) {
            outside[m] = 1
            flood.push(m)
          }
        }
      }
      const hollow = hollowness((x, y) => !((grid[x + y * w] ?? 0) === 0), w, h)
      const seen = new Uint8Array(w * h)
      let score = Math.sqrt(area) * 0.55
      for (let i = 0; i < w * h; i++) {
        if ((hollow[i] ?? 0) === 0 || (seen[i] ?? 0) !== 0) {
          continue
        }
        const todo = [i]
        seen[i] = 1
        let size = 0
        while (todo.length !== 0) {
          const j = must(todo.pop())
          size++
          for (const m of [j - 1, j + 1, j - w, j + w]) {
            if (m >= 0 && m < w * h && (hollow[m] ?? 0) !== 0 && (seen[m] ?? 0) === 0) {
              seen[m] = 1
              todo.push(m)
            }
          }
        }
        // Many places beat one big one, and a scratch is no place.
        if (size > 4) {
          score += (4 + Math.min(300, size) ** 0.62) * ((outside[i] ?? 0) !== 0 ? 1 : 0.35)
        }
      }
      // Better one piece than crumbs.
      const piece = new Uint8Array(w * h)
      let biggest = 0
      for (let i = 0; i < w * h; i++) {
        if ((grid[i] ?? 0) !== 0 && (piece[i] ?? 0) === 0) {
          let size = 0
          piece[i] = 1
          for (const todo = [i]; todo.length !== 0; size++) {
            const j = must(todo.pop())
            for (const m of [j - 1, j + 1, j - w, j + w]) {
              if (m >= 0 && m < w * h && (grid[m] ?? 0) !== 0 && (piece[m] ?? 0) === 0) {
                piece[m] = 1
                todo.push(m)
              }
            }
          }
          biggest = Math.max(biggest, size)
        }
      }
      score *= 0.45 + (0.55 * biggest) / area
      // On its side things are harder to know again. Cuts near the middle show more behind them.
      score *= (axis === 'z' ? 0.8 : 1) * (0.85 + 0.3 * Math.min(front, 1 - front))
      options.push({ axis, at: vox.origin[axis] + (k + 0.5) * vox.cell + 0.00317, score, front })
    }
  }
  return options
}

/** One cut for each part in the bar: the best ones, and as unlike each other as the part allows. */
const choose = (part: Part): Array<Cut> => {
  const options = survey(part)
  if (options.length === 0) {
    options.push(...AXES.map((axis) => ({ axis, at: part.center[axis] + 0.00317, score: 1, front: 0.5 })))
  }
  const picks: Array<Cut> = []
  for (let i = 0; i < ROOMS.length; i++) {
    let best = options[0]!
    let top = -1
    for (const o of options) {
      // The first is the one on the title, half of it on each side of the cut. A thin slice off the end shows nobody the part.
      const half = Math.min(1, Math.min(o.front, 1 - o.front) / 0.36)
      let k = o.score * (i !== 0 ? 0.75 + 0.25 * half : 0.25 + 0.75 * half)
      picks.forEach((p, j) => {
        if (p.axis === o.axis) {
          k *= (0.5 + 0.38 * Math.min(1, Math.abs(p.front - o.front) / 0.3)) * (j === i - 1 ? 0.8 : 1)
        }
      })
      if (k > top) {
        top = k
        best = o
      }
    }
    picks.push(best)
  }
  return picks
}

interface Named {
  p: Vector3
  name: string
  fact: string
  hole: boolean
  near: number
}
const namesOf = (part: Part) => {
  const names: Array<Named> = []
  try {
    if (part.shop) {
      for (const f of part.shop.main) {
        if (isHole(f) || isPocket(f)) {
          names.push({
            p: placeOf(part, f).at,
            name: nameOf(f),
            fact: factOf(f),
            hole: isHole(f),
            near: isHole(f) ? (must(f.diameter, 'diameter') / 2) * part.scale : 40,
          })
        }
      }
    } else {
      for (const r of findRounds(part)) {
        if (r.hole) {
          const d = +((r.r * 2) / part.scale).toFixed(2)
          const deep = +(r.depth / part.scale).toFixed(1)
          names.push({
            p: r.mouth.clone().addScaledVector(r.axis, -r.depth / 2),
            name: `Ø${d} ${r.through ? 'through hole' : 'hole'}`,
            fact: r.through ? `Ø${d} THRU` : `Ø${d} x ${deep} DEEP`,
            hole: true,
            near: r.r,
          })
        }
      }
    }
  } catch {
    // A part too broken to describe is still fun to dig round.
  }
  return names
}

/** The bar: the same part five times, each cut open somewhere else and as big as its metal has room for. */
export const cutsOf = (part: Part): Array<Slice> => {
  const names = namesOf(part)
  return choose(part).map((cut, i) => sliceAt(part, cut, ROOMS[i]!, names))
}

const sliceAt = (
  part: Part,
  { axis, at, front }: Cut,
  room: { wide: number; high: number },
  names: Array<Named>,
): Slice => {
  // Look at the side that has more behind the cut. With the frames above, the first one keeps the part below `at` for x and z.
  const more = axis === 'y' ? (front < 0.5 ? 0 : 1) : front < 0.5 ? 1 : 0
  let [right, up]: [Vector3, Vector3] = [...FRAMES[axis][more]] satisfies [Vector3, Vector3]
  const out = new Vector3().crossVectors(right, up)
  const extent = (d: Vector3) => Math.abs(d.x) * part.size.x + Math.abs(d.y) * part.size.y + Math.abs(d.z) * part.size.z
  const fit = (a: Vector3, b: Vector3) => Math.min(room.wide / extent(a), room.high / extent(b))
  // Tall and thin ones lie down in the bar. Seen from above there is no right way up, so those turn sooner.
  if (fit(up, right) > fit(right, up) * (axis === 'z' ? 1.15 : 1.8)) {
    ;[right, up] = [up, right.clone().negate()]
  }
  const lo = new Vector3(Infinity, Infinity, 0)
  const hi = new Vector3(-Infinity, -Infinity, 0)
  for (const x of [part.min.x, part.max.x]) {
    for (const y of [part.min.y, part.max.y]) {
      for (const z of [part.min.z, part.max.z]) {
        const p = new Vector3(x, y, z)
        const q = new Vector3(p.dot(right), p.dot(up), 0)
        lo.min(q)
        hi.max(q)
      }
    }
  }
  const size = hi.clone().sub(lo)
  const s = Math.min(room.wide / size.x, room.high / size.y)
  const w = Math.ceil(size.x * s) + PAD * 2
  const h = Math.ceil(size.y * s) + PAD * 2
  const [dx, dy] = [(w - size.x * s) / 2, (h - size.y * s) / 2]
  const plane = new Vector3(axis === 'x' ? at : 0, axis === 'y' ? at : 0, axis === 'z' ? at : 0)
  const matrix = new Matrix4().makeBasis(
    new Vector3(right.x, up.x, out.x),
    new Vector3(right.y, up.y, out.y),
    new Vector3(right.z, up.z, out.z),
  )
  matrix
    .premultiply(new Matrix4().makeScale(s, s, s))
    .premultiply(new Matrix4().makeTranslation(dx - lo.x * s, dy - lo.y * s, -plane.dot(out) * s))

  const [gw, gh] = [w * N, h * N]
  const sdf = new Float32Array(gw * gh).fill(2)
  // Exact distance to the outline: every triangle the plane goes through gives one piece of it.
  const pos = part.geometry.getAttribute('position').array
  const P = [new Vector3(), new Vector3(), new Vector3()]
  const REACH = 1.8
  for (let t = 0; t < pos.length; t += 9) {
    const a = pos[t]! * out.x + pos[t + 1]! * out.y + pos[t + 2]! * out.z - plane.dot(out)
    const b = pos[t + 3]! * out.x + pos[t + 4]! * out.y + pos[t + 5]! * out.z - plane.dot(out)
    const c = pos[t + 6]! * out.x + pos[t + 7]! * out.y + pos[t + 8]! * out.z - plane.dot(out)
    if ((a > 0 && b > 0 && c > 0) || (a <= 0 && b <= 0 && c <= 0)) {
      continue
    }
    P.forEach((p, i) => p.fromArray(pos, t + i * 3).applyMatrix4(matrix))
    const d = [a, b, c]
    const ends: Array<[number, number]> = []
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3
      if (d[i]! > 0 === d[j]! > 0) {
        continue
      }
      const k = d[i]! / (d[i]! - d[j]!)
      ends.push([P[i]!.x + (P[j]!.x - P[i]!.x) * k, h - (P[i]!.y + (P[j]!.y - P[i]!.y) * k)])
    }
    if (ends.length < 2) {
      continue
    }
    const [x0, y0] = ends[0]!
    const [x1, y1] = ends[1]!
    const [ex, ey] = [x1 - x0, y1 - y0]
    const ll = ex * ex + ey * ey !== 0 ? ex * ex + ey * ey : 1e-12
    const i0 = Math.max(0, Math.floor((Math.min(x0, x1) - REACH) * N))
    const i1 = Math.min(gw - 1, Math.ceil((Math.max(x0, x1) + REACH) * N))
    const j0 = Math.max(0, Math.floor((Math.min(y0, y1) - REACH) * N))
    const j1 = Math.min(gh - 1, Math.ceil((Math.max(y0, y1) + REACH) * N))
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const [px, py] = [(i + 0.5) / N - x0, (j + 0.5) / N - y0]
        const k = Math.min(1, Math.max(0, (px * ex + py * ey) / ll))
        const r = Math.hypot(px - ex * k, py - ey * k)
        if (r < sdf[i + j * gw]!) {
          sdf[i + j * gw] = r
        }
      }
    }
  }
  // Which side of the outline is metal: a ray along every row.
  const back = matrix.clone().invert()
  const ray = new Ray(new Vector3(), right.clone())
  for (let j = 0; j < gh; j++) {
    ray.origin.set(-1, h - (j + 0.5) / N, 0).applyMatrix4(back)
    const hits = part.bvh.raycast(ray, DoubleSide).sort((a, b) => a.distance - b.distance)
    let depth = 0
    let from = 0
    for (const hit of hits) {
      if (must(hit.face, 'face').normal.dot(right) < 0) {
        if (depth++ === 0) {
          from = hit.distance
        }
      } else if (depth > 0 && --depth === 0) {
        const i0 = Math.max(0, Math.ceil((from * s - 1) * N - 0.5))
        const i1 = Math.min(gw - 1, Math.floor((hit.distance * s - 1) * N - 0.5))
        for (let i = i0; i <= i1; i++) {
          sdf[i + j * gw] = -Math.abs(sdf[i + j * gw]!)
        }
      }
    }
  }

  // Where there is more of the part behind the cut.
  const tiles: Array<number> = []
  ray.direction.copy(out).negate()
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      ray.origin.set(x + 0.5, h - y - 0.5, -0.05).applyMatrix4(back)
      tiles.push(missed(part.bvh.raycastFirst(ray, DoubleSide)) ? 0 : 1)
    }
  }
  const labels: Slice['labels'] = []
  for (const { p, name, fact, hole, near } of names) {
    const q = p.clone().applyMatrix4(matrix)
    if (Math.abs(q.z) < near * s + 0.5) {
      labels.push({ x: q.x, y: h - q.y, name, fact, hole })
    }
  }
  const deep = [part.min, part.max].map((p) => (p.dot(out) - plane.dot(out)) * s)
  return {
    id: part.id,
    name: part.name,
    w,
    h,
    sdf,
    back: tiles,
    mm: 1 / (s * part.scale),
    axis,
    matrix: matrix.toArray(),
    behind: Math.ceil(Math.max(0, -Math.min(...deep))),
    ahead: Math.ceil(Math.max(0, ...deep)),
    labels,
  }
}
