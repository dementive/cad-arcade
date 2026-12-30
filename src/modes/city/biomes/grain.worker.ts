/* Draws the picture of `grain.ts`. A third of a second of work, done next to everything else while the city is being planned. */

const N = 1024

/** Chance at five sizes, each half as large as the one before, and the larger ones a little weaker: they would look like clouds. */
const cloud = (rnd: () => number, first = 32) => {
  let n = first
  let v = Float32Array.from({ length: n * n }, () => (rnd() - 0.5) * 0.5)
  while (n < N) {
    // Twice as large: soft between the points, so no squares show.
    const m = n * 2
    const wide = new Float32Array(n * m)
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const [a, b, c] = [v[y * n + ((x + n - 1) % n)]!, v[y * n + x]!, v[y * n + ((x + 1) % n)]!]
        wide[y * m + x * 2] = b * 0.75 + a * 0.25
        wide[y * m + x * 2 + 1] = b * 0.75 + c * 0.25
      }
    }
    const next = new Float32Array(m * m)
    for (let y = 0; y < n; y++) {
      const [a, b, c] = [((y + n - 1) % n) * m, y * m, ((y + 1) % n) * m]
      for (let x = 0; x < m; x++) {
        next[y * 2 * m + x] = wide[b + x]! * 0.75 + wide[a + x]! * 0.25
        next[(y * 2 + 1) * m + x] = wide[b + x]! * 0.75 + wide[c + x]! * 0.25
      }
    }
    v = next
    n = m
    if (n <= first * 16) {
      for (let i = 0; i < v.length; i++) {
        v[i]! += (rnd() - 0.5) * Math.min(1, 0.36 + 0.16 * Math.log2(n / first) * 1.3)
      }
    }
  }
  return v
}

/** Half as large, and as large as another again. */
const half = (v: Float32Array, n: number) => {
  const m = n >> 1
  const o = new Float32Array(m * m)
  for (let y = 0; y < m; y++) {
    for (let x = 0; x < m; x++) {
      const i = y * 2 * n + x * 2
      o[y * m + x] = (v[i]! + v[i + 1]! + v[i + n]! + v[i + n + 1]!) / 4
    }
  }
  return o
}
/**
 * One number of the picture in every size the graphics chip wants, all with the same mean. Halving takes the bite out of a picture, so in every size whatever is as fine as its own dots counts
 * double: the grass is as crisp from the roofs as it is at your feet.
 */
const sizes = (v: Float32Array, out: Array<Uint8Array>, at: number, wide = 0.17) => {
  let [sum, sq] = [0, 0]
  for (const x of v) {
    sum += x
    sq += x * x
  }
  const mean = sum / v.length
  const k = (wide * 255) / Math.sqrt(sq / v.length - mean * mean)
  let now = v
  for (let l = 0, n = N; n >= 1; l++, n >>= 1) {
    const to = out[l]!
    const [next, m] = n > 1 ? [half(now, n), n >> 1] : [now, 1]
    const [soft, q] = m > 1 ? [half(next, m), m >> 1] : [next, m]
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = y * n + x
        // What is there once everything finer than four dots is gone, softly from one to the next.
        const [u, w] = [(x + 0.5) * (q / n) - 0.5, (y + 0.5) * (q / n) - 0.5]
        const [x0, y0] = [Math.floor(u), Math.floor(w)]
        const [fx, fy] = [u - x0, w - y0]
        const [a, b, c, d] = [x0 & (q - 1), (x0 + 1) & (q - 1), (y0 & (q - 1)) * q, ((y0 + 1) & (q - 1)) * q]
        const low =
          (soft[c + a]! * (1 - fx) + soft[c + b]! * fx) * (1 - fy) + (soft[d + a]! * (1 - fx) + soft[d + b]! * fx) * fy
        const r = 128 + (now[i]! - mean + (now[i]! - low) * (l !== 0 ? CRISP : CRISP * 0.35)) * k
        to[i * 4 + at] = r < 0 ? 0 : r > 255 ? 255 : r
      }
    }
    now = next
  }
}
const CRISP = 1.3

/** Red and blue: chance of every size. Green: blades of grass, one over the other, in tufts. Alpha: crumbs and small stones, each of its own shade. */
export const bake = () => {
  let s = 11
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  const [a, b] = [cloud(rnd), cloud(rnd)]
  const turf = new Float32Array(N * N)
  for (let i = 0; i < 52000; i++) {
    const [x0, y0] = [rnd() * N, rnd() * N]
    const lie = a[((y0 | 0) & (N - 1)) * N + ((x0 | 0) & (N - 1))]!
    // A tuft leans one way, and the next tuft another.
    const t = lie * 9 + (rnd() - 0.5) * 1.5
    const [dx, dy, long] = [Math.cos(t), Math.sin(t), 9 + rnd() * 17]
    const shade = rnd() * 0.62 + lie * 0.35
    for (let k = 0; k < long; k++) {
      const bow = (k / long) ** 2 * 3
      const [x, y] = [(x0 + dx * k - dy * bow) | 0, (y0 + dy * k + dx * bow) | 0]
      const v = shade + (k / long) * 0.55
      turf[(y & (N - 1)) * N + (x & (N - 1))] = v
      if (k < long * 0.6) {
        turf[(y & (N - 1)) * N + ((x + 1) & (N - 1))] = v - 0.12
      }
    }
  }
  for (let i = 0; i < turf.length; i++) {
    turf[i]! += b[i]! * 0.3
  }
  const grit = new Float32Array(N * N)
  for (let i = 0; i < 30000; i++) {
    const [x0, y0, r] = [rnd() * N, rnd() * N, 1.5 + 6 * rnd() ** 3]
    const [shade, far] = [rnd() - 0.45, Math.ceil(r)]
    for (let y = -far; y <= far; y++) {
      for (let x = -far; x <= far; x++) {
        const d = (x * x + y * y) / (r * r)
        if (d < 1) {
          grit[((y0 + y) & (N - 1)) * N + ((x0 + x) & (N - 1))] = d > 0.62 ? shade - 0.35 : shade + (y - x) * 0.05
        }
      }
    }
  }
  for (let i = 0; i < grit.length; i++) {
    grit[i]! += a[(i + 517 * N + 211) % (N * N)]! * 0.35
  }
  const levels = Array.from({ length: Math.log2(N) + 1 }, (_, l) => new Uint8Array((N >> l) ** 2 * 4))
  sizes(a, levels, 0)
  sizes(turf, levels, 1, 0.2)
  sizes(b, levels, 2)
  sizes(grit, levels, 3, 0.2)
  return levels
}

onmessage = () => {
  const levels = bake()
  postMessage(levels, { transfer: levels.map((l) => l.buffer) })
}
