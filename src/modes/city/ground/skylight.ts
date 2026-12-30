/** How much sky each bit of air round the part can see, and where the lamps are: the light map the ground and the buildings are lit by. */
import { once } from '../../../core/phone'
import type { Steps } from '../plan/pace'
import { Data3DTexture, LinearFilter, RGFormat, UnsignedByteType, Vector3 } from 'three'
import type { Part } from '../../../core/part'
import { raycast } from '../../../core/surface'
import type { P2 } from '../streets/grid'
import type { GlowUniforms } from './ground'

export const inside = (p: P2, loop: Array<P2>) => {
  let hit = false
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [xi, yi] = loop[i]!
    const [xj, yj] = loop[j]!
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) {
      hit = !hit
    }
  }
  return hit
}
/** How much sky each bit of air round the part can see, from rays, and how much of the rest its buildings take. */
function* openSky(
  part: Part,
  homes: Array<{ x: number; y: number; z: number; r: number; h: number }>,
  x0: number,
  y0: number,
  z0: number,
  w: number,
  d: number,
  h: number,
): Steps<(x: number, y: number, z: number) => number> {
  const c = Math.max(3.5, Math.max(w, d, h) / 52)
  const [nx = 0, ny = 0, nz = 0] = [w, d, h].map((v) => Math.ceil(v / c) + 1)
  const sky = new Float32Array(nx * ny * nz).fill(1)
  const dirs: Array<Vector3> = []
  for (let i = 0; i < 13; i++) {
    const z = 0.12 + 0.86 * ((i + 0.5) / 13)
    const a = i * 2.39996
    dirs.push(new Vector3(Math.cos(a) * Math.sqrt(1 - z * z), Math.sin(a) * Math.sqrt(1 - z * z), z))
  }
  const p = new Vector3()
  const solid: Array<number> = []
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        if (i % 4 === 0) {
          yield
        }
        p.set(x0 + i * c, y0 + j * c, z0 + k * c)
        const n = i + nx * (j + ny * k)
        if (p.z > part.max.z + 0.5) {
          continue
        }
        let free = 0
        let all = 0
        for (const v of dirs) {
          const hit = raycast(part, p, v)
          if (hit && hit.normal.dot(v) > 0) {
            all = -1
            break
          }
          const weight = 0.35 + v.z
          all += weight
          if (!hit) {
            free += weight
          }
          // A wall far away takes less light than one in your face.
          else {
            free += weight * Math.min(0.6, hit.distance / 110)
          }
        }
        if (all < 0) {
          solid.push(n)
        } else {
          sky[n] = free / all
        }
      }
    }
  }
  // Inside the metal: whatever the nearest air says, so walls do not darken.
  const inside = new Uint8Array(sky.length)
  for (const n of solid) {
    inside[n] = 1
  }
  for (let round = 0, left = solid; round < 4 && left.length !== 0; round++) {
    const next: Array<number> = []
    const set: Array<[number, number]> = []
    for (const n of left) {
      let [sum, count] = [0, 0]
      for (const m of [n - 1, n + 1, n - nx, n + nx, n - nx * ny, n + nx * ny]) {
        if (m >= 0 && m < sky.length && (inside[m] ?? 0) === 0) {
          sum += sky[m]!
          count++
        }
      }
      if (count !== 0) {
        set.push([n, sum / count])
      } else {
        next.push(n)
      }
    }
    for (const [n, v] of set) {
      sky[n] = v
      inside[n] = 0
    }
    left = next
  }
  // Streets between buildings are darker than squares.
  const b = 2
  const [bx = 0, by = 0, bz = 0] = [w, d, h].map((v) => Math.ceil(v / b) + 1)
  const town = new Float32Array(bx * by * bz)
  for (const s of homes) {
    const i = Math.round((s.x - x0) / b)
    const j = Math.round((s.y - y0) / b)
    const k0 = Math.round((s.z - z0) / b)
    const share = Math.min(1, (s.r * s.r * 3) / (b * b)) * 0.5
    for (let k = k0; k <= k0 + s.h / b; k++) {
      if (i > 0 && j > 0 && k >= 0 && i < bx - 1 && j < by - 1 && k < bz) {
        for (const [a, e, q] of [
          [0, 0, 1],
          [1, 0, 0.5],
          [-1, 0, 0.5],
          [0, 1, 0.5],
          [0, -1, 0.5],
        ] as const) {
          town[i + a + bx * (j + e + by * k)]! += share * q
        }
      }
    }
  }
  for (let k = bz - 2; k >= 0; k--) {
    for (let n = 0; n < bx * by; n++) {
      town[n + bx * by * k] = Math.min(1.1, town[n + bx * by * k]! * 0.6 + town[n + bx * by * (k + 1)]! * 0.75)
    }
  }
  const read = (a: Float32Array, mx: number, my: number, mz: number, x: number, y: number, z: number) => {
    const [i, j, k] = [
      Math.min(mx - 2, Math.max(0, Math.floor(x))),
      Math.min(my - 2, Math.max(0, Math.floor(y))),
      Math.min(mz - 2, Math.max(0, Math.floor(z))),
    ]
    const [f, g, e] = [
      Math.min(1, Math.max(0, x - i)),
      Math.min(1, Math.max(0, y - j)),
      Math.min(1, Math.max(0, z - k)),
    ]
    const n = i + mx * (j + my * k)
    const m = n + mx * my
    const lo = (a[n]! * (1 - f) + a[n + 1]! * f) * (1 - g) + (a[n + mx]! * (1 - f) + a[n + mx + 1]! * f) * g
    const hi = (a[m]! * (1 - f) + a[m + 1]! * f) * (1 - g) + (a[m + mx]! * (1 - f) + a[m + mx + 1]! * f) * g
    return lo * (1 - e) + hi * e
  }
  return (x: number, y: number, z: number) =>
    read(sky, nx, ny, nz, (x - x0) / c, (y - y0) / c, (z - z0) / c) *
    Math.exp(-0.85 * read(town, bx, by, bz, (x - x0) / b, (y - y0) / b, (z - z0) / b))
}
/** Where the lamps are and how much sky is to be seen, as a block of light round the part. Red is lamplight, green is open sky. */
export function* glowMap(
  list: Array<{ x: number; y: number; z: number; a: number }>,
  min: Vector3,
  size: Vector3,
  part?: Part,
  homes: Parameters<typeof openSky>[1] = [],
): Steps<GlowUniforms> {
  const pad = 7
  const c = Math.max(1, Math.max(size.x, size.y, size.z) / 230)
  const n = [size.x, size.y, size.z].map((v) => Math.ceil((v + pad * 2) / c))
  const [nx = 0, ny = 0, nz = 0] = n
  const raw = new Float32Array(nx * ny * nz)
  const [x0, y0, z0] = [min.x - pad, min.y - pad, min.z - pad]
  for (const g of list) {
    const gx = (g.x - x0) / c - 0.5
    const gy = (g.y - y0) / c - 0.5
    const gz = (g.z - z0) / c - 0.5
    if (!Number.isFinite(gx + gy + gz)) {
      continue
    }
    // A lamp makes a pool of light; a house or a landmark just warms the air.
    const lamp = g.a >= 1 && g.a <= 1.2
    const wide = g.a > 5 ? 26 : lamp ? 1.1 : 2.2
    const power = lamp ? 0.42 : g.a > 5 ? 0.4 : Math.min(g.a, 2) * 0.1
    const far = Math.ceil(Math.sqrt(wide * 4) / c)
    for (let k = Math.max(0, Math.floor(gz) - far + 1); k <= Math.min(nz - 1, Math.floor(gz) + far); k++) {
      for (let j = Math.max(0, Math.floor(gy) - far + 1); j <= Math.min(ny - 1, Math.floor(gy) + far); j++) {
        for (let i = Math.max(0, Math.floor(gx) - far + 1); i <= Math.min(nx - 1, Math.floor(gx) + far); i++) {
          const d = ((i - gx) ** 2 + (j - gy) ** 2 + (k - gz) ** 2) * c * c
          raw[i + nx * (j + ny * k)]! += power * Math.exp(-d / wide)
        }
      }
    }
  }
  yield
  const open = part ? yield* openSky(part, homes, x0, y0, z0, nx * c, ny * c, nz * c) : null
  const data = new Uint8Array(raw.length * 2)
  for (let k = 0, q = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++, yield) {
      for (let i = 0; i < nx; i++, q++) {
        const rim = i === 0 || j === 0 || k === 0 || i === nx - 1 || j === ny - 1 || k === nz - 1
        // Soft shoulder: a square full of lamps is bright, not burnt.
        data[q * 2] = rim ? 0 : 255 * (1 - Math.exp(-raw[q]!))
        data[q * 2 + 1] =
          rim || !open
            ? 255
            : Math.max(0, Math.min(1, open(x0 + (i + 0.5) * c, y0 + (j + 0.5) * c, z0 + (k + 0.5) * c))) * 255
      }
    }
  }
  const texture = once(new Data3DTexture(data, nx, ny, nz))
  texture.format = RGFormat
  texture.type = UnsignedByteType
  texture.minFilter = texture.magFilter = LinearFilter
  texture.unpackAlignment = 1
  texture.needsUpdate = true
  return {
    uGlow: { value: texture },
    uGlowMin: { value: new Vector3(x0, y0, z0) },
    uGlowSize: { value: new Vector3(nx * c, ny * c, nz * c) },
  }
}
