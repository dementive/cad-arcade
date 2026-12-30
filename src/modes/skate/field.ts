import { must, or } from '../../core/must'
import { DoubleSide, Ray, Vector3 } from 'three'
import type { Part } from '../../core/part'
import { PAD, RING, type Survey } from './survey'

/**
 * The skatepark as a signed distance grid: positive in free space, negative inside.
 *
 * It is the part after somebody poured concrete into its corners. Every free point offers a ball that fits
 * there; only balls of at least the local transition radius count, so square inside corners become quarter
 * pipes, screw holes get plugged, and outside corners stay crisp. Riding, crashing and the camera all use it,
 * so nothing ever touches a triangle at play time.
 */
export class Field {
  data!: Float32Array
  /** Signed distance to the bare part, before the concrete. */
  bare!: Float32Array
  /** The same with the poured bowl, and the radius of the ball that was rolled round it, per column. */
  open!: Float32Array
  radius!: Float32Array
  readonly nx: number
  readonly ny: number
  readonly nz: number
  readonly cell: number
  readonly origin: Vector3
  constructor(nx: number, ny: number, nz: number, cell: number, origin: Vector3) {
    this.nx = nx
    this.ny = ny
    this.nz = nz
    this.cell = cell
    this.origin = origin
  }

  private look(data: Float32Array, x: number, y: number, z: number) {
    const { nx, ny, nz } = this
    let fx = (x - this.origin.x) / this.cell
    let fy = (y - this.origin.y) / this.cell
    let fz = (z - this.origin.z) / this.cell
    fx = fx < 0 ? 0 : fx > nx - 1.001 ? nx - 1.001 : fx
    fy = fy < 0 ? 0 : fy > ny - 1.001 ? ny - 1.001 : fy
    fz = fz < 0 ? 0 : fz > nz - 1.001 ? nz - 1.001 : fz
    const ix = fx | 0
    const iy = fy | 0
    const iz = fz | 0
    const tx = fx - ix
    const ty = fy - iy
    const tz = fz - iz
    const i = ix + nx * (iy + ny * iz)
    const p = nx * ny
    const a = data[i]! + (data[i + 1]! - data[i]!) * tx
    const b = data[i + nx]! + (data[i + nx + 1]! - data[i + nx]!) * tx
    const c = data[i + p]! + (data[i + p + 1]! - data[i + p]!) * tx
    const d = data[i + p + nx]! + (data[i + p + nx + 1]! - data[i + p + nx]!) * tx
    const ab = a + (b - a) * ty
    return ab + (c + (d - c) * ty - ab) * tz
  }
  at = (p: Vector3) => this.look(this.data, p.x, p.y, p.z)
  xyz = (x: number, y: number, z: number) => this.look(this.data, x, y, z)
  bareAt = (p: Vector3) => this.look(this.bare, p.x, p.y, p.z)

  normal(p: Vector3, target: Vector3, e = this.cell) {
    const d = this.data
    target.set(
      this.look(d, p.x + e, p.y, p.z) - this.look(d, p.x - e, p.y, p.z),
      this.look(d, p.x, p.y + e, p.z) - this.look(d, p.x, p.y - e, p.z),
      this.look(d, p.x, p.y, p.z + e) - this.look(d, p.x, p.y, p.z - e),
    )
    return target.lengthSq() < 1e-9 ? target.set(0, 0, 1) : target.normalize()
  }
  contains(p: Vector3, margin = 0) {
    const { origin: o, cell: c } = this
    return (
      p.x > o.x + margin &&
      p.y > o.y + margin &&
      p.x < o.x + (this.nx - 1) * c - margin &&
      p.y < o.y + (this.ny - 1) * c - margin
    )
  }
}

/** Lets the worker or page do something else for a moment. */
export const breathe = () => new Promise((r) => setTimeout(r))

/**
 * How big a ball to roll round each column's floor. A wall gets a quarter pipe of its own height, up to `most`; a
 * step gets none, so its edge stays an edge; and between two walls the ball leaves some flat to roll on. Deep holes
 * too tight for that keep the big ball, which plugs them.
 */
const transitions = (
  heights: Float32Array,
  toDrop: Float32Array,
  nx: number,
  ny: number,
  cell: number,
  most: number,
) => {
  const plane = nx * ny
  const reach = Math.ceil((most * 2.6) / cell)
  const far = 1e6
  // The nearest wall on the plan and how high it stands, carried outward over floor of one level.
  const wall = new Float32Array(plane).fill(far)
  const rise = new Float32Array(plane)
  const foot = new Int32Array(plane).fill(-1)
  let ring: Array<number> = []
  for (let y = 1; y < ny - 1; y++) {
    for (let x = 1; x < nx - 1; x++) {
      const i = x + nx * y
      let up = 0
      for (const o of [1, -1, nx, -nx]) {
        if (heights[i + o]! - heights[i]! > 0.5) {
          up = Math.max(up, heights[i + o]! - heights[i]!)
        }
      }
      if (up === 0) {
        continue
      }
      // A rounded or chamfered top takes a few columns to get there.
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        for (let s = 2; s <= 4; s++) {
          const X = x + dx * s
          const Y = y + dy * s
          if (
            X >= 0 &&
            Y >= 0 &&
            X < nx &&
            Y < ny &&
            heights[X + nx * Y]! - heights[i]! > up &&
            heights[x + dx + nx * (y + dy)]! - heights[i]! > 0.5
          ) {
            up = heights[X + nx * Y]! - heights[i]!
          }
        }
      }
      wall[i] = cell / 2
      rise[i] = up
      foot[i] = i
      ring.push(i)
    }
  }
  const order: Array<number> = [...ring]
  for (let n = 0; n < reach && ring.length !== 0; n++) {
    const next: Array<number> = []
    for (const i of ring) {
      for (let b = -1; b <= 1; b++) {
        for (let a = -1; a <= 1; a++) {
          const j = i + a + nx * b
          if (j < 0 || j >= plane || j === i || Math.abs(heights[j]! - heights[i]!) > 0.5) {
            continue
          }
          const f = foot[i]!
          const d = cell * (0.5 + Math.hypot((j % nx) - (f % nx), ((j / nx) | 0) - ((f / nx) | 0)))
          if (d >= wall[j]! - 1e-3) {
            continue
          }
          if (wall[j]! >= far) {
            order.push(j)
          }
          wall[j] = d
          rise[j] = rise[f]!
          foot[j] = f
          next.push(j)
        }
      }
    }
    ring = next
  }
  // The widest disc that covers each column: half the width of the room it is in.
  const half = new Float32Array(plane)
  for (const i of order) {
    const r = Math.ceil(wall[i]! / cell)
    // Only discs that are widest where they are.
    if (
      wall[i + 1]! > wall[i]! + 0.7 * cell ||
      wall[i - 1]! > wall[i]! + 0.7 * cell ||
      wall[i + nx]! > wall[i]! + 0.7 * cell ||
      wall[i - nx]! > wall[i]! + 0.7 * cell
    ) {
      continue
    }
    const x = i % nx
    const y = (i / nx) | 0
    for (let b = Math.max(-r, -y); b <= Math.min(r, ny - 1 - y); b++) {
      for (let a = Math.max(-r, -x); a <= Math.min(r, nx - 1 - x); a++) {
        if (cell * Math.hypot(a, b) <= wall[i]!) {
          half[i + a + nx * b] = Math.max(half[i + a + nx * b]!, wall[i]!)
        }
      }
    }
  }
  let radius = new Float32Array(plane)
  const plug = new Uint8Array(plane)
  for (let i = 0; i < plane; i++) {
    const t = Math.min(1, Math.max(0, (toDrop[i]! - 4) / 8))
    const ledge = 1.6 + (most - 1.6) * t * t * (3 - 2 * t)
    let r = most
    if (wall[i]! < far) {
      const h = rise[i]!
      const room = (half[i] ?? 0) !== 0 ? half[i]! : far
      if (h > 1.5 && (room < 2.6 || (h > 2.2 * room && room < 9))) {
        plug[i] = 1
      } else {
        r = Math.min(h < 2.4 ? 1.3 : Math.max(1.3, h * 0.96), Math.max(1.3, room * 0.72))
      }
    }
    radius[i] = (plug[i] ?? 0) !== 0 ? most : Math.min(r, ledge, most)
  }
  // From one wall to the next without a step.
  for (let pass = 0; pass < 6; pass++) {
    const to = new Float32Array(radius)
    for (let i = nx; i < plane - nx; i++) {
      if ((plug[i] ?? 0) !== 0) {
        continue
      }
      let sum = radius[i]! * 2
      let n = 2
      for (const o of [1, -1, nx, -nx]) {
        if ((plug[i + o] ?? 0) !== 0 || Math.abs(heights[i + o]! - heights[i]!) > 0.5) {
          continue
        }
        sum += radius[i + o]!
        n++
      }
      to[i] = sum / n
    }
    radius = to
  }
  return radius
}

/** The nodes that touch the part's skin: empty ones with something solid beside them, corners too, and solid ones with air on a side. */
const skin = (solid: Uint8Array, nx: number, ny: number, nz: number) => {
  const plane = nx * ny
  const count = plane * nz
  // One wider along x, then along y, then along z.
  const a = new Uint8Array(count)
  const b = new Uint8Array(count)
  for (let row = 0; row < count; row += nx) {
    for (let i = row; i < row + nx; i++) {
      a[i] = solid[i]! | (i > row ? solid[i - 1]! : 0) | (i < row + nx - 1 ? solid[i + 1]! : 0)
    }
  }
  for (let z = 0; z < count; z += plane) {
    for (let i = z; i < z + plane; i++) {
      b[i] = a[i]! | (i >= z + nx ? a[i - nx]! : 0) | (i < z + plane - nx ? a[i + nx]! : 0)
    }
  }
  for (let i = 0; i < count; i++) {
    a[i] =
      (solid[i] ?? 0) !== 0 ? 0 : b[i]! | (i >= plane ? b[i - plane]! : 0) | (i < count - plane ? b[i + plane]! : 0)
  }
  for (let i = 0; i < count; i++) {
    if (
      (solid[i] ?? 0) !== 0 &&
      !(
        (solid[i - 1] ?? 0) !== 0 &&
        (solid[i + 1] ?? 0) !== 0 &&
        (solid[i - nx] ?? 0) !== 0 &&
        (solid[i + nx] ?? 0) !== 0 &&
        (i < plane || (solid[i - plane] ?? 0) !== 0) &&
        (i >= count - plane || (solid[i + plane] ?? 0) !== 0)
      )
    ) {
      a[i] = 1
    }
  }
  return a
}

/**
 * How far every marked node is from the part, and from which point of it. Goes round by triangles and looks only at the
 * nodes beside each: asking the part about one node after another takes ten times as long.
 */
const measure = async (
  part: Part,
  k: number,
  { nx, ny, nz, cell, origin }: Field,
  near: Uint8Array,
  dist: Float32Array,
  px: Float32Array,
  py: Float32Array,
  pz: Float32Array,
  pause: (t: number) => Promise<void>,
) => {
  const position = part.geometry.getAttribute('position').array
  const reach = 1.8 * cell
  // A long triangle is looked at in pieces, or the box round it would hold half the park.
  const most = (10 * cell) ** 2
  const stack = new Float64Array(9 * 64)
  let since = performance.now()
  for (let t = 0; t < position.length; t += 9) {
    if (t % 900 === 0 && performance.now() - since > 60) {
      await pause(t / position.length)
      since = performance.now()
    }
    for (let i = 0; i < 9; i += 3) {
      stack[i] = position[t + i]! * k - origin.x
      stack[i + 1] = position[t + i + 1]! * k - origin.y
      stack[i + 2] = position[t + i + 2]! * k - origin.z
    }
    let top = 9
    while (top > 0) {
      top -= 9
      const ax = stack[top]!,
        ay = stack[top + 1]!,
        az = stack[top + 2]!
      const bx = stack[top + 3]!,
        by = stack[top + 4]!,
        bz = stack[top + 5]!
      const cx = stack[top + 6]!,
        cy = stack[top + 7]!,
        cz = stack[top + 8]!
      const abx = bx - ax,
        aby = by - ay,
        abz = bz - az
      const acx = cx - ax,
        acy = cy - ay,
        acz = cz - az
      const bcx = cx - bx,
        bcy = cy - by,
        bcz = cz - bz
      const ab = abx * abx + aby * aby + abz * abz
      const ac = acx * acx + acy * acy + acz * acz
      const bc = bcx * bcx + bcy * bcy + bcz * bcz
      if (Math.max(ab, ac, bc) > most && top < 9 * 62) {
        // Halve the longest side.
        const [ux, uy, uz, vx, vy, vz, wx, wy, wz] =
          ab >= ac && ab >= bc
            ? [ax, ay, az, bx, by, bz, cx, cy, cz]
            : bc >= ac
              ? [bx, by, bz, cx, cy, cz, ax, ay, az]
              : [cx, cy, cz, ax, ay, az, bx, by, bz]
        const mx = (ux + vx) / 2,
          my = (uy + vy) / 2,
          mz = (uz + vz) / 2
        stack.set([ux, uy, uz, mx, my, mz, wx, wy, wz, mx, my, mz, vx, vy, vz, wx, wy, wz], top)
        top += 18
        continue
      }
      const x0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - reach) / cell)),
        x1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) + reach) / cell))
      const y0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - reach) / cell)),
        y1 = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) + reach) / cell))
      const z0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - reach) / cell)),
        z1 = Math.min(nz - 1, Math.floor((Math.max(az, bz, cz) + reach) / cell))
      let mx = aby * acz - abz * acy,
        my = abz * acx - abx * acz,
        mz = abx * acy - aby * acx
      const length = or(Math.sqrt(mx * mx + my * my + mz * mz), 1)
      mx /= length
      my /= length
      mz /= length
      for (let z = z0; z <= z1; z++) {
        const Z = z * cell
        for (let y = y0; y <= y1; y++) {
          const Y = y * cell
          let i = x0 + nx * (y + ny * z)
          for (let x = x0; x <= x1; x++, i++) {
            if (near[i] === 0) {
              continue
            }
            const apx = x * cell - ax,
              apy = Y - ay,
              apz = Z - az
            const off = apx * mx + apy * my + apz * mz
            const best = dist[i]!
            if (off >= best || -off >= best) {
              continue
            }
            // The nearest point of the triangle, as `a + v ab + w ac`.
            const d1 = abx * apx + aby * apy + abz * apz
            const d2 = acx * apx + acy * apy + acz * apz
            const d3 = d1 - ab,
              d4 = d2 - (acx * abx + acy * aby + acz * abz)
            const d5 = d1 - (abx * acx + aby * acy + abz * acz),
              d6 = d2 - ac
            let v = 0,
              w = 0
            if (d1 <= 0 && d2 <= 0) {
              v = w = 0
            } else if (d3 >= 0 && d4 <= d3) {
              v = 1
            } else if (d6 >= 0 && d5 <= d6) {
              w = 1
            } else {
              const vc = d1 * d4 - d3 * d2
              const vb = d5 * d2 - d1 * d6
              const va = d3 * d6 - d5 * d4
              if (vc <= 0 && d1 >= 0 && d3 <= 0) {
                v = d1 / (d1 - d3)
              } else if (vb <= 0 && d2 >= 0 && d6 <= 0) {
                w = d2 / (d2 - d6)
              } else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
                w = (d4 - d3) / (d4 - d3 + (d5 - d6))
                v = 1 - w
              } else {
                const s = 1 / (va + vb + vc)
                v = vb * s
                w = vc * s
              }
            }
            const qx = abx * v + acx * w,
              qy = aby * v + acy * w,
              qz = abz * v + acz * w
            const dx = apx - qx,
              dy = apy - qy,
              dz = apz - qz
            const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
            if (d >= best || d > reach) {
              continue
            }
            dist[i] = d
            px[i] = ax + qx + origin.x
            py[i] = ay + qy + origin.y
            pz[i] = az + qz + origin.z
          }
        }
      }
    }
  }
}

/** `k` turns part millimetres into park units, so a part of any size is the same size of park. */
export const buildField = async (
  part: Part,
  { k, arena, groundZ, pieces }: Survey,
  bigR: number,
  progress: (t: number) => void,
) => {
  const pad = arena ? PAD : 18
  const size = part.size.clone().multiplyScalar(k)
  // Only what stands above the floor.
  size.z = part.max.z * k - groundZ
  const top = 30
  const volume = (size.x + 2 * pad) * (size.y + 2 * pad) * (size.z + top + 2)
  const cell = Math.max(0.8, Math.cbrt(volume / 4.2e6))
  const nx = Math.ceil((size.x + 2 * pad) / cell) + 1
  const ny = Math.ceil((size.y + 2 * pad) / cell) + 1
  const nz = Math.ceil((size.z + top) / cell) + 4
  const origin = new Vector3(part.min.x * k - pad, part.min.y * k - pad, groundZ - 2.4 * cell)
  const field = new Field(nx, ny, nz, cell, origin)
  const ringTop = groundZ + RING.top
  const ringRadius = RING.radius
  const ringHalf = new Vector3(size.x / 2 + pad - RING.inset, size.y / 2 + pad - RING.inset, 0)
  const ringCenter = part.center.clone().multiplyScalar(k)
  /** How far a point is inside the bowl's wall; negative within the wall. */
  const insideRing = (x: number, y: number) => {
    const qx = Math.abs(x - ringCenter.x) - ringHalf.x + ringRadius
    const qy = Math.abs(y - ringCenter.y) - ringHalf.y + ringRadius
    return ringRadius - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0)
  }
  const plane = nx * ny
  const count = plane * nz
  const solid = new Uint8Array(count)
  const heights = new Float32Array(plane).fill(groundZ)

  // Which nodes are inside, by shooting every column.
  const ray = new Ray(new Vector3(), new Vector3(0, 0, 1))
  for (let y = 0; y < ny; y++) {
    if (y % 40 === 0) {
      progress((0.15 * y) / ny)
      await breathe()
    }
    for (let x = 0; x < nx; x++) {
      const X = (origin.x + x * cell) / k + 1.3e-3
      const Y = (origin.y + y * cell) / k + 1.7e-3
      if (X < part.min.x || X > part.max.x || Y < part.min.y || Y > part.max.y) {
        continue
      }
      ray.origin.set(X, Y, part.min.z - 1)
      const hits = part.bvh.raycast(ray, DoubleSide).sort((a, b) => a.distance - b.distance)
      let depth = 0
      let from = 0
      for (const hit of hits) {
        const z = (hit.distance + part.min.z - 1) * k
        if (must(hit.face, 'face').normal.z < 0) {
          if (depth++ === 0) {
            from = z
          }
        } else if (depth > 0 && --depth === 0) {
          heights[x + nx * y] = Math.max(groundZ, z)
          const a = Math.max(0, Math.ceil((from - origin.z) / cell))
          const b = Math.min(nz - 1, Math.floor((z - origin.z) / cell))
          for (let i = a; i <= b; i++) {
            solid[x + nx * (y + ny * i)] = 1
          }
        }
      }
    }
  }

  // Exact distances next to the surface...
  const far = 1e6
  const near = skin(solid, nx, ny, nz)
  const bare = new Float32Array(count).fill(far)
  const px = new Float32Array(count)
  const py = new Float32Array(count)
  const pz = new Float32Array(count)
  await measure(part, k, field, near, bare, px, py, pz, async (t) => {
    progress(0.15 + 0.3 * t)
    await breathe()
  })
  const p = new Vector3()
  const hit = { point: new Vector3(), distance: 0, faceIndex: 0 }
  for (let i = 0; i < count; i++) {
    if ((near[i] ?? 0) === 0) {
      continue
    }
    if (bare[i]! >= far) {
      // A broken part, with nothing where there should be a wall.
      part.bvh.closestPointToPoint(
        p
          .set(origin.x + (i % nx) * cell, origin.y + (((i / nx) | 0) % ny) * cell, origin.z + ((i / plane) | 0) * cell)
          .divideScalar(k),
        hit,
      )
      bare[i] = hit.distance * k
      px[i] = hit.point.x * k
      py[i] = hit.point.y * k
      pz[i] = hit.point.z * k
    }
    if ((solid[i] ?? 0) !== 0) {
      bare[i] = -bare[i]!
    }
  }
  progress(0.5)
  await breathe()

  // ...then carried outward with the point they were measured to.
  const steps: Array<[number, number, number]> = []
  for (let c = -1; c <= 0; c++) {
    for (let b = -1; b <= 1; b++) {
      for (let a = -1; a <= 1; a++) {
        if (c * 9 + b * 3 + a < 0) {
          steps.push([a, b, c])
        }
      }
    }
  }
  const offsets = (dir: number) => Int32Array.from(steps, ([a, b, c]) => dir * (a + nx * (b + ny * c)))
  // The two sweeps below are the same walk written out twice: called through a function they take three times as long.
  for (const dir of [1, -1]) {
    const to = offsets(dir)
    for (let zz = 1; zz < nz - 1; zz++) {
      const z = dir > 0 ? zz : nz - 1 - zz
      const Z = origin.z + z * cell
      for (let yy = 1; yy < ny - 1; yy++) {
        const y = dir > 0 ? yy : ny - 1 - yy
        const Y = origin.y + y * cell
        let i = (dir > 0 ? 1 : nx - 2) + nx * (y + ny * z)
        for (let xx = 1; xx < nx - 1; xx++, i += dir) {
          if (solid[i] === 1) {
            continue
          }
          const X = origin.x + (dir > 0 ? xx : nx - 1 - xx) * cell
          let best = bare[i]!
          let from = -1
          for (let s = 0; s < 13; s++) {
            const j = i + to[s]!
            if (bare[j]! >= far) {
              continue
            }
            const dx = X - px[j]!
            const dy = Y - py[j]!
            const dz = Z - pz[j]!
            const d = dx * dx + dy * dy + dz * dz
            if (d < best * best) {
              best = Math.fround(Math.sqrt(d))
              from = j
            }
          }
          if (from < 0) {
            continue
          }
          bare[i] = best
          px[i] = px[from]!
          py[i] = py[from]!
          pz[i] = pz[from]!
        }
      }
    }
    progress(dir > 0 ? 0.55 : 0.6)
    await breathe()
  }
  for (let z = 0; z < nz; z++) {
    const up = origin.z + z * cell - groundZ
    for (let i = z * plane; i < (z + 1) * plane; i++) {
      bare[i] = (solid[i] ?? 0) !== 0 ? (bare[i]! >= far ? -2 : bare[i]!) : Math.min(bare[i]!, up)
    }
  }

  // The furniture is part of the part from here on.
  for (const piece of pieces) {
    const { min, max } = piece
    for (let z = 0; z < nz; z++) {
      const Z = origin.z + z * cell
      const dz = Math.max(min.z - Z, Z - max.z, 0)
      // Nothing is further from something solid than from the ground, so only what is nearer than that can change.
      const up = Z - groundZ
      if (up <= 0 || dz >= up) {
        continue
      }
      const wide = Math.sqrt(up * up - dz * dz)
      const [x0, x1] = [
        Math.max(0, Math.ceil((min.x - wide - origin.x) / cell)),
        Math.min(nx - 1, Math.floor((max.x + wide - origin.x) / cell)),
      ]
      const [y0, y1] = [
        Math.max(0, Math.ceil((min.y - wide - origin.y) / cell)),
        Math.min(ny - 1, Math.floor((max.y + wide - origin.y) / cell)),
      ]
      for (let y = y0; y <= y1; y++) {
        const Y = origin.y + y * cell
        const dy = Math.max(min.y - Y, Y - max.y, 0)
        for (let x = x0; x <= x1; x++) {
          const i = x + nx * (y + ny * z)
          const was = bare[i]!
          if (was <= 0) {
            continue
          }
          const X = origin.x + x * cell
          const dx = Math.max(min.x - X, X - max.x, 0)
          if (dx * dx + dy * dy + dz * dz >= was * was) {
            continue
          }
          const d = piece.sdf(X, Y, Z)
          if (d >= was) {
            continue
          }
          bare[i] = d
          if (d < 0) {
            solid[i] = 1
          }
        }
      }
    }
    for (let y = Math.max(0, Math.ceil((min.y - origin.y) / cell)); y < ny && origin.y + y * cell <= max.y; y++) {
      for (let x = Math.max(0, Math.ceil((min.x - origin.x) / cell)); x < nx && origin.x + x * cell <= max.x; x++) {
        heights[x + nx * y] = Math.max(heights[x + nx * y]!, piece.top(origin.x + x * cell, origin.y + y * cell))
      }
    }
  }
  await breathe()

  const open = arena ? new Float32Array(bare) : bare
  if (arena) {
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const s = insideRing(origin.x + x * cell, origin.y + y * cell)
        if (s <= 0) {
          heights[x + nx * y] = ringTop
        }
        for (let z = 0; z < nz; z++) {
          const h = origin.z + z * cell - ringTop
          const d = s > 0 ? (h <= 0 ? s : Math.hypot(s, h)) : h > 0 ? h : Math.max(s, h)
          const i = x + nx * (y + ny * z)
          if (d <= 0 && (solid[i] ?? 0) === 0) {
            solid[i] = 1
          }
          open[i] = Math.min(open[i]!, d)
        }
      }
    }
  }

  // Ledges get small transitions: how far is each column from a drop at its level?
  const toDrop = new Float32Array(plane).fill(far)
  const queue: Array<number> = []
  const around = [1, -1, nx, -nx]
  for (let i = nx + 1; i < plane - nx - 1; i++) {
    if (around.some((o) => heights[i + o]! < heights[i]! - 3)) {
      toDrop[i] = 0
      queue.push(i)
    }
  }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q]!
    if (toDrop[i]! > 16) {
      continue
    }
    for (const o of around) {
      const j = i + o
      if (j < 0 || j >= plane || Math.abs(heights[j]! - heights[i]!) > 1.5 || toDrop[j]! <= toDrop[i]! + cell) {
        continue
      }
      toDrop[j] = toDrop[i]! + cell
      queue.push(j)
    }
  }
  const radius = transitions(heights, toDrop, nx, ny, cell, bigR)
  // Low furniture keeps its corners: nobody wants a ledge with a skirt.
  for (const piece of pieces) {
    if (piece.max.z - piece.min.z > 9 && piece.name !== 'Setup Wedge') {
      continue
    }
    for (let i = 0; i < plane; i++) {
      const X = origin.x + (i % nx) * cell
      const Y = origin.y + ((i / nx) | 0) * cell
      const d = Math.hypot(Math.max(piece.min.x - X, X - piece.max.x, 0), Math.max(piece.min.y - Y, Y - piece.max.y, 0))
      if (d < 12) {
        radius[i] = Math.min(radius[i]!, 1.3 + Math.max(0, d - 5) * 0.67)
      }
    }
  }

  // Fit the balls.
  const data = new Float32Array(count).fill(-far)
  const seed = new Int32Array(count).fill(-1)
  const sx = Int16Array.from({ length: plane }, (_, i) => i % nx)
  const sy = Int16Array.from({ length: plane }, (_, i) => (i / nx) | 0)
  for (let i = 0; i < count; i++) {
    if ((solid[i] ?? 0) === 0 && open[i]! >= radius[i % plane]!) {
      data[i] = open[i]!
      seed[i] = i
    }
  }
  for (const [n, dir] of [1, -1, 1, -1].entries()) {
    const to = offsets(dir)
    for (let zz = 1; zz < nz - 1; zz++) {
      const z = dir > 0 ? zz : nz - 1 - zz
      for (let yy = 1; yy < ny - 1; yy++) {
        const y = dir > 0 ? yy : ny - 1 - yy
        let i = (dir > 0 ? 1 : nx - 2) + nx * (y + ny * z)
        for (let xx = 1; xx < nx - 1; xx++, i += dir) {
          let own = seed[i]!
          if (own === i) {
            continue
          }
          const x = dir > 0 ? xx : nx - 1 - xx
          let best = data[i]!
          const was = own
          for (let k = 0; k < 13; k++) {
            const s = seed[i + to[k]!]!
            if (s < 0 || own === s) {
              continue
            }
            const dx = sx[s % plane]! - x
            const dy = sy[s % plane]! - y
            const dz = ((s / plane) | 0) - z
            const value = open[s]! - cell * Math.sqrt(dx * dx + dy * dy + dz * dz)
            if (value > best) {
              best = Math.fround(value)
              own = s
            }
          }
          if (own === was) {
            continue
          }
          data[i] = best
          seed[i] = own
        }
      }
    }
    progress(0.72 + n * 0.06)
    await breathe()
  }
  // The outermost shell was never visited.
  for (let z = 0; z < nz; z++) {
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        if (x > 0 && y > 0 && z > 0 && x < nx - 1 && y < ny - 1 && z < nz - 1) {
          continue
        }
        const inner =
          Math.min(nx - 2, Math.max(1, x)) +
          nx * (Math.min(ny - 2, Math.max(1, y)) + ny * Math.min(nz - 2, Math.max(1, z)))
        data[x + nx * (y + ny * z)] = data[inner]!
      }
    }
  }
  // A light blur: takes the grid noise out of the normals and rounds the lips like coping.
  let from = data
  for (const o of [1, nx, plane]) {
    const to = new Float32Array(from)
    for (let i = plane; i < count - plane; i++) {
      to[i] = from[i]! * 0.5 + (from[i - o]! + from[i + o]!) * 0.25
    }
    from = to
  }
  field.data = from
  field.bare = bare
  field.open = open
  field.radius = radius
  progress(0.96)
  await breathe()
  // The bowl's lip, as something to grind.
  let lip: Array<Vector3> | null = null
  if (arena) {
    lip = []
    for (let i = 0; i <= 96; i++) {
      const t = (i / 96) * Math.PI * 2
      const corner = new Vector3(
        Math.sign(Math.cos(t + 1e-6)) * (ringHalf.x - ringRadius),
        Math.sign(Math.sin(t + 1e-6)) * (ringHalf.y - ringRadius),
        0,
      )
      lip.push(
        corner
          .add(new Vector3(Math.cos(t), Math.sin(t), 0).multiplyScalar(ringRadius))
          .add(ringCenter)
          .setZ(ringTop),
      )
    }
    lip[96] = lip[0]!
  }
  return { field, heights, toDrop, lip }
}
