// Bakes the 3D noise texture that the park's surfaces share.

import { seeded } from './random'

export const NOISE = 64
/** Tiling noise for every surface: red is four octaves of cloud, green is fine grain. */
export const bakeNoise = () => {
  const N = NOISE
  const random = seeded(99)
  const data = new Uint8Array(N ** 3 * 2)
  const octaves = [4, 8, 16, 32].map((n) => ({ n, v: Float32Array.from({ length: n ** 3 }, () => random()) }))
  const s = (t: number) => t * t * (3 - 2 * t)
  const mix = (a: number, b: number, t: number) => a + (b - a) * t
  for (let z = 0; z < N; z++) {
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        let sum = 0
        let w = 0.52
        for (const { n, v } of octaves) {
          const [fx, fy, fz] = [(x / N) * n, (y / N) * n, (z / N) * n]
          const [ix, iy, iz] = [fx | 0, fy | 0, fz | 0]
          const [tx, ty, tz] = [s(fx - ix), s(fy - iy), s(fz - iz)]
          const at = (a: number, b: number, c: number) => v[((ix + a) % n) + n * (((iy + b) % n) + n * ((iz + c) % n))]!
          sum +=
            w *
            mix(
              mix(mix(at(0, 0, 0), at(1, 0, 0), tx), mix(at(0, 1, 0), at(1, 1, 0), tx), ty),
              mix(mix(at(0, 0, 1), at(1, 0, 1), tx), mix(at(0, 1, 1), at(1, 1, 1), tx), ty),
              tz,
            )
          w *= 0.52
        }
        const i = (x + N * (y + N * z)) * 2
        data[i] = Math.min(255, sum * 272)
        data[i + 1] = random() * 256
      }
    }
  }
  return data
}
