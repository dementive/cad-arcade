import { ConeGeometry } from 'three'
import { C, hue, type Ink, type Mk } from './scenes-kit'

/*
 * Things that stand about in many scenes. Heights: a person is 0.35, a seat 0.09, a table 0.15.
 */
export const face = (ax: number, ay: number, bx: number, by: number) => Math.atan2(by - ay, bx - ax)

/** A three-legged stool. */
export const stool = (mk: Mk, x: number, y: number, h = 0.09, color: string = C.wood, r = 0.04) => {
  mk.cyl(x, y, h - 0.012, r, 0.012, color, r * 0.94, 0, 14)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 6.283 + 0.4
    mk.rod(
      [x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, h - 0.012],
      [x + Math.cos(a) * r * 1.0, y + Math.sin(a) * r * 1.0, 0],
      0.0035,
      C.woodDark,
      0.0035,
      0,
      5,
    )
  }
}
/** A folding camp chair, facing +x in its own frame. */
export const campChair = (mk: Mk, x: number, y: number, a: number, color: string) =>
  mk.at(x, y, 0, a, () => {
    const [w, d] = [0.09, 0.08]
    for (const s of [-1, 1]) {
      mk.rod([-d / 2, (s * w) / 2, 0.088], [d / 2, (s * w) / 2, 0], 0.0028, C.steel)
      mk.rod([d / 2, (s * w) / 2, 0.088], [-d / 2, (s * w) / 2, 0], 0.0028, C.steel)
      mk.rod([-d / 2, (s * w) / 2, 0.09], [-d / 2 - 0.02, (s * w) / 2, 0.17], 0.0028, C.steel)
    }
    mk.plank([-d / 2, 0, 0.09], [d / 2, 0, 0.087], w, 0.004, color, 0, 0.001)
    mk.plank([-d / 2 - 0.004, 0, 0.098], [-d / 2 - 0.022, 0, 0.17], w * 0.95, 0.004, color, 0, 0.001)
    for (const s of [-1, 1]) {
      mk.box(0.0, s * (w / 2 + 0.004), 0.135, 0.07, 0.008, 0.007, C.woodDark, 0, 0.002)
    }
  })
/** A bench, 0.09 to the seat, facing +x. */
export const bench = (mk: Mk, x: number, y: number, a: number, len = 0.4) =>
  mk.at(x, y, 0, a, () => {
    for (const s of [-1, 1]) {
      const yy = s * (len / 2 - 0.03)
      mk.box(0.0, yy, 0.0, 0.07, 0.012, 0.01, C.dark, 0, 0.003)
      mk.rod([0.025, yy, 0.0], [0.022, yy, 0.088], 0.006, C.dark)
      mk.rod([-0.03, yy, 0.0], [-0.034, yy, 0.17], 0.006, C.dark)
      mk.box(0.0, yy + s * 0.008, 0.1, 0.07, 0.01, 0.006, C.dark, 0, 0.002)
    }
    for (let i = 0; i < 4; i++) {
      mk.box(
        -0.025 + i * 0.017,
        0,
        0.088,
        0.015,
        len,
        0.012,
        i % 2 !== 0 ? C.pine : hue(C.pine, '#a07a48', 0.4),
        0,
        0.003,
      )
    }
    for (let i = 0; i < 3; i++) {
      mk.plank([-0.037, 0, 0.115 + i * 0.022], [-0.042, 0, 0.12 + i * 0.022], len * 0.98, 0.012, C.pine, 0, 0.003)
    }
  })
/** A table with `legs` legs; 0.15 high. */
export const table = (
  mk: Mk,
  x: number,
  y: number,
  a: number,
  l: number,
  w: number,
  color: string = C.wood,
  h = 0.15,
) =>
  mk.at(x, y, 0, a, () => {
    mk.box(0, 0, h - 0.012, l, w, 0.012, color, 0, 0.004)
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      mk.box(sx * (l / 2 - 0.012), sy * (w / 2 - 0.012), 0, 0.01, 0.01, h - 0.012, C.woodDark, 0, 0.002)
    }
  })
/** A crate, open, slatted. */
export const crate = (mk: Mk, x: number, y: number, a: number, l = 0.1, w = 0.07, h = 0.05, color: string = C.pine) =>
  mk.at(x, y, 0, a, () => {
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      mk.box(sx * (l / 2 - 0.004), sy * (w / 2 - 0.004), 0, 0.008, 0.008, h, C.woodDark, 0, 0.001)
    }
    for (const z of [0.008, h * 0.45, h - 0.014]) {
      for (const s of [-1, 1]) {
        mk.box(0, s * (w / 2 - 0.002), z, l, 0.004, 0.015, color, 0, 0.001)
        mk.box(s * (l / 2 - 0.002), 0, z, 0.004, w, 0.015, color, 0, 0.001)
      }
    }
    mk.box(0, 0, 0.004, l - 0.01, w - 0.01, 0.004, C.woodDark, 0, 0.001)
  })
/** A parasol on a pole: `r` across, canopy top at `h`. Stripes of two colors. */
export const parasol = (mk: Mk, x: number, y: number, r: number, h: number, a: string, b: string, n = 8) => {
  mk.rod([x, y, 0], [x, y, h + 0.01], 0.005, C.steel, 0.004)
  const drop = r * 0.28
  for (let i = 0; i < n; i++) {
    mk.put(
      new ConeGeometry(r, drop, 6, 1, true, (i / n) * 6.2832, 6.2832 / n)
        .rotateX(Math.PI / 2)
        .translate(x, y, h - drop / 2),
      i % 2 !== 0 ? b : a,
    )
  }
  mk.ball(x, y, h + 0.012, 0.007, 0.007, 0.012, C.brass, 0, 6)
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * 6.2832
    mk.ball(
      x + Math.cos(t) * r * 0.97,
      y + Math.sin(t) * r * 0.97,
      h - drop - 0.001,
      0.004,
      0.004,
      0.004,
      C.chrome,
      0,
      5,
    )
  }
}
/** A shrub: a cluster of leafy lumps. */
export const bush = (mk: Mk, x: number, y: number, r: number, color: string = C.leaf, n = 5, seed = 1) => {
  for (let i = 0; i < n; i++) {
    const t = i * 2.4 + seed
    const d = r * 0.55 * (i !== 0 ? 1 : 0)
    mk.ball(
      x + Math.cos(t) * d,
      y + Math.sin(t) * d,
      r * 0.55,
      r * (0.7 + (0.15 * ((i * 7) % 3)) / 2),
      r * 0.7,
      r * 0.6,
      hue(color, i % 2 !== 0 ? '#8bb050' : '#3f6a34', 0.25 * (i % 3)),
      0,
      8,
    )
  }
}
/** A bucket (open): `r` at the top, `h` tall. */
export const bucket = (mk: Mk, x: number, y: number, r: number, h: number, color: string, z = 0) => {
  mk.lathe(
    x,
    y,
    z,
    [
      [r * 0.72, 0],
      [r * 0.72, 0.003],
      [r, h],
      [r * 0.93, h],
      [r * 0.69, 0.006],
    ],
    color,
    0,
    14,
  )
  mk.ring(x, y, z + h, r * 0.98, 0.0022, C.steel)
}
/** A sack: a lumpy bag, `r` wide. */
export const sack = (mk: Mk, x: number, y: number, r: number, color = '#b6a077', z = 0) => {
  mk.ball(x, y, z + r * 0.62, r, r * 0.8, r * 0.68, color, 0, 9)
  mk.ball(x, y, z + r * 1.18, r * 0.5, r * 0.4, r * 0.3, hue(color, '#7a6a4a', 0.3), 0, 7)
} /** A tuft of flowers on stems: n flowers of two colors. */
export const flowers = (mk: Mk, x: number, y: number, r: number, n: number, colors: Array<string>, h = 0.07, z = 0) => {
  for (let i = 0; i < n; i++) {
    const t = i * 2.4 + x * 31
    const d = r * Math.sqrt((i + 0.5) / n)
    const [px, py] = [x + Math.cos(t) * d, y + Math.sin(t) * d]
    const hh = h * (0.8 + (0.4 * ((i * 13) % 7)) / 7)
    mk.rod([px, py, z], [px + Math.cos(t) * 0.004, py + Math.sin(t) * 0.004, z + hh], 0.0013, '#4f7a3c', 0.0013, 0, 4)
    mk.ball(
      px + Math.cos(t) * 0.004,
      py + Math.sin(t) * 0.004,
      z + hh + 0.004,
      0.008,
      0.008,
      0.006,
      colors[i % colors.length],
      0,
      6,
    )
    mk.ball(px + Math.cos(t) * 0.004, py + Math.sin(t) * 0.004, z + hh + 0.008, 0.003, 0.003, 0.003, '#f4d04a', 0, 4)
  }
}
/** A checked cloth lying flat. */
export const checked = (mk: Mk, x: number, y: number, a: number, l: number, w: number, c1: string, c2: string, n = 6) =>
  mk.at(x, y, 0, a, () => {
    mk.box(0, 0, 0, l, w, 0.005, c2, 0, 0.0015)
    const dark = hue(c1, '#000000', 0.25)
    for (let i = 0; i < n; i++) {
      const p = -l / 2 + (l / n) * (i + 0.5)
      if (i % 2 !== 0) {
        continue
      }
      mk.box(p, 0, 0.005, l / n, w, 0.0015, c1, 0, 0)
    }
    for (let j = 0; j < Math.round(n * (w / l)); j++) {
      const m = Math.round(n * (w / l))
      const q = -w / 2 + (w / m) * (j + 0.5)
      if (j % 2 !== 0) {
        continue
      }
      mk.box(0, q, 0.0065, l, w / m, 0.0015, c1, 0, 0)
      for (let i = 0; i < n; i += 2) {
        mk.box(-l / 2 + (l / n) * (i + 0.5), q, 0.008, l / n, w / m, 0.0012, dark, 0, 0)
      }
    }
  })

/** An A-board with a printed face, standing at (x, y), the face towards `a`. */
export const aBoard = (mk: Mk, picture: Ink, x: number, y: number, a: number) =>
  mk.at(x, y, 0, a, () => {
    for (const s of [-1, 1]) {
      mk.plank([s * 0.05, 0, 0.001], [0.0, 0, 0.2], 0.125, 0.007, s > 0 ? '#20282a' : C.woodDark, 0, 0.002)
    }
    mk.box(0, 0, 0.198, 0.016, 0.13, 0.012, C.wood)
    mk.sign(picture, [0.0255 + 0.0035 * 0.97, 0, 0.1], [0.97, 0, 0.24], 0.107, 0.175)
    mk.box(0.0, 0.065, 0.0, 0.1, 0.006, 0.004, C.woodDark, 0, 0.001)
  })
