/**
 * The air over the world, worked out as light really goes through it: Rayleigh scattering (blue), Mie scattering (haze, the glow round the sun) and ozone
 * (which turns a deep sky violet). For a sun height this fills a small table of the sky's color: `ROWS` heights above the horizon, packed toward the
 * horizon where all the interesting things are, by `COLS` angles away from the sun's side. The shader reads it by `atmoAt` in dome.ts.
 */
export const ROWS = 12
export const COLS = 5
/** The angle above the horizon of each row, in radians. */
export const ROW_E = Array.from({ length: ROWS }, (_, i) => (i / (ROWS - 1)) ** 2 * Math.PI * 0.5)

const R = 6360
const TOP = 6420
const BETA_R = [5.802e-3, 13.558e-3, 33.1e-3]
const BETA_M = 3.996e-3
const BETA_M_EXT = 4.44e-3
const BETA_O = [0.65e-3, 1.881e-3, 0.085e-3]
const G = 0.74
const STEPS = 28
const LIGHT = 6

const dot = (a: Array<number>, b: Array<number>) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!

/** How far along a line from `p` the sphere of radius `r` is left behind; or -1 if it does not touch it. */
const leave = (p: Array<number>, v: Array<number>, r: number) => {
  const b = dot(p, v),
    c = dot(p, p) - r * r,
    d = b * b - c
  return d < 0 ? -1 : -b + Math.sqrt(d)
}
const hitsPlanet = (p: Array<number>, v: Array<number>) => {
  const b = dot(p, v)
  return b < 0 && dot(p, p) - b * b < R * R
}

/** Fills `out` (ROWS by COLS, three numbers each) with the color of the sky for a sun `el` radians above the horizon: light of the sun counted as 1. */
export const scatter = (el: number, out: Array<number>, eye = 0.1) => {
  const S = [Math.cos(el), 0, Math.sin(el)]
  const o = [0, 0, R + eye]
  for (let i = 0; i < ROWS; i++) {
    for (let j = 0; j < COLS; j++) {
      const e = ROW_E[i]!,
        a = (j / (COLS - 1)) * Math.PI
      const v = [Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)]
      const len = leave(o, v, TOP)
      const dt = len / STEPS
      const mu = dot(v, S)
      const pr = (3 / (16 * Math.PI)) * (1 + mu * mu)
      const pm =
        ((3 / (8 * Math.PI)) * ((1 - G * G) * (1 + mu * mu))) / ((2 + G * G) * Math.pow(1 + G * G - 2 * G * mu, 1.5))
      let tr = [0, 0, 0] // optical depth so far
      const sum = [0, 0, 0]
      for (let k = 0; k < STEPS; k++) {
        const t = (k + 0.5) * dt
        const p = [o[0]! + v[0]! * t, o[1]! + v[1]! * t, o[2]! + v[2]! * t]
        const h = Math.hypot(p[0]!, p[1]!, p[2]!) - R
        const dR = Math.exp(-h / 8) * dt,
          dM = Math.exp(-h / 1.2) * dt,
          dO = Math.max(0, 1 - Math.abs(h - 25) / 15) * dt
        tr = tr.map((x, c) => x + BETA_R[c]! * dR + BETA_M_EXT * dM + BETA_O[c]! * dO)
        if (hitsPlanet(p, S)) {
          continue
        }
        // How much of the sun gets to here.
        const ls = leave(p, S, TOP) / LIGHT
        let ld = [0, 0, 0]
        for (let m = 0; m < LIGHT; m++) {
          const q = [p[0]! + S[0]! * (m + 0.5) * ls, p[1]! + S[1]! * (m + 0.5) * ls, p[2]! + S[2]! * (m + 0.5) * ls]
          const hq = Math.hypot(q[0]!, q[1]!, q[2]!) - R
          const rq = Math.exp(-hq / 8) * ls,
            mq = Math.exp(-hq / 1.2) * ls,
            oq = Math.max(0, 1 - Math.abs(hq - 25) / 15) * ls
          ld = ld.map((x, c) => x + BETA_R[c]! * rq + BETA_M_EXT * mq + BETA_O[c]! * oq)
        }
        for (let c = 0; c < 3; c++) {
          const sun = Math.exp(-ld[c]!),
            seen = Math.exp(-tr[c]!)
          // What has been scattered more than once is not blue or gold but a bit of both, and it fills the shadows.
          const many =
            (BETA_R[c]! * dR + BETA_M * dM) *
            (1 / (4 * Math.PI)) *
            Math.exp(-0.35 * ld[c]! - 0.15 * ld[(c + 1) % 3]! - 0.15 * ld[(c + 2) % 3]!) *
            1.1
          sum[c]! += seen * (sun * (BETA_R[c]! * dR * pr + BETA_M * dM * pm) + many)
        }
      }
      out[(i * COLS + j) * 3] = sum[0]!
      out[(i * COLS + j) * 3 + 1] = sum[1]!
      out[(i * COLS + j) * 3 + 2] = sum[2]!
    }
  }
}
