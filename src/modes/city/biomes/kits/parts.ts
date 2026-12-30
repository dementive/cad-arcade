import { type BufferGeometry, Quaternion, Vector3 } from 'three'
import type { Rng } from '../../streets/grid'
import { BLOCKS, held, type Kit, lamp, LIT, MATTE, PLANKS, type ShapeName, SMOOTH, type Style } from '../../render/kit'
import type { Kind } from '../../sim/cars'
import type { BiomeKit, Ground, Thing } from '../biome'

/*
 * What every biome's models are written with. A model is drawn round its own origin: x to its right, -y out of its front door, z = 0 the ground.
 * What touches the ground goes a good way into it, so that on a slope nothing floats and nothing shows a gap.
 */

export const TAU = Math.PI * 2
const X = new Vector3(1, 0, 0)
const Y = new Vector3(0, 1, 0)
const Z = new Vector3(0, 0, 1)

/** A lamp somebody could read by: where it is above the model's own ground point, and how strong (see `Level.glows`: about 1 is a street lamp, below that a lit window). */
interface Shine {
  x: number
  y: number
  z: number
  a: number
}
export interface Model extends Thing {
  /** The room it needs across and deep, front to -y. Only what stands in a plot says so. */
  w?: number | undefined
  d?: number | undefined
  shine?: Array<Shine>
}

type Draw = (k: Kit, rng: Rng) => void
interface More {
  most?: number | undefined
  shine?: Array<[number, number, number, number]>
  w?: number | undefined
  d?: number | undefined
  /** A crown that signs should keep out of. */ crown?: number | undefined
}
/** One model. `r` is the room it needs round its middle and `h` how tall it is, both as drawn. */
export const thing = (
  name: string,
  on: Ground,
  r: number,
  h: number,
  weight: number,
  draw: Draw,
  more: More = {},
): Model => ({
  name,
  on,
  r,
  h,
  weight,
  ...(more.most !== undefined && more.most !== 0 ? { most: more.most } : {}),
  ...(more.w !== undefined && more.w !== 0 ? { w: more.w, d: more.d } : {}),
  ...(more.shine && { shine: more.shine.map(([x, y, z, a]) => ({ x, y, z, a })) }),
  put: (k, x, y, z, angle, scale, rng) => {
    const crown = more.crown ?? 0
    if (crown !== 0) {
      k.trees.push([x, y, crown * scale])
    }
    // Whatever grows on a slope sits a little lower than it is drawn: on the low side the ground falls away from under it.
    draw(
      k.at(
        x,
        y,
        on === 'slope' ? z - Math.min(0.05, r * 0.14, h * 0.14) * scale : z,
        angle,
        rng.next(),
        undefined,
        scale,
      ),
      rng,
    )
  },
})
export const tree = (
  name: string,
  r: number,
  h: number,
  weight: number,
  draw: Draw,
  on: Ground = 'slope',
  most?: number,
): Model => thing(name, on, r, h, weight, draw, { crown: r * 2, most })
/** Something with a front door: `w` across, `d` deep. */
export const lot = (
  name: string,
  w: number,
  d: number,
  h: number,
  weight: number,
  draw: Draw,
  more: More = {},
): Model => thing(name, 'flat', Math.hypot(w, d) / 2, h, weight, draw, { ...more, w, d })
export const kit = (b: BiomeKit): BiomeKit => b

// ---------------------------------------------------------------- vehicles, boats and clothes

/** Something with wheels, or runners, or paws. Drawn like the cars in `models.ts`: x forward, wheels on z = 0, white where it takes the color of the car. */
export interface Ride {
  name: string
  /** Whose place it takes in the traffic. It must not be longer or wider than that: see `SIZE` in `sim/cars.ts`. */
  as: Kind
  near: () => BufferGeometry
  far: () => BufferGeometry
  colors: ReadonlyArray<string>
  /** How often, next to the others that take the same place. */
  weight: number
}
/** Something that floats. The numbers are those of `CRAFT` in `afloat.ts`. */
export interface Boat {
  name: string
  half: number
  v: number
  turn: number
  wake: number
  size: number
  model: () => BufferGeometry
  colors: ReadonlyArray<string>
  /** How much water one of them needs to itself, and how many at most on one lake. */
  each: number
  most: number
}
/** What people have on. Hats are drawn with the matrix of whoever wears them: head at x 0, z 0.34. */
export interface Clothes {
  shirts: ReadonlyArray<string>
  hats: Array<{ name: string; share: number; model: () => BufferGeometry; colors: ReadonlyArray<string> }>
}
/** Everything one file in here brings along. */
export interface Pack {
  kit: BiomeKit
  rides: Array<Ride>
  boats: Array<Boat>
  clothes: Clothes
}

// ---------------------------------------------------------------- ways to turn

/** Leaning towards `a` by `by`. */
export const tip = (a: number, by: number) =>
  new Quaternion().setFromAxisAngle(new Vector3(-Math.sin(a), Math.cos(a), 0), by)
export const spin = (a: number) => new Quaternion().setFromAxisAngle(Z, a)
/** Turned about up by `a`, after leaning over about its own x by `roll` and its own y by `pitch`. */
export const turned = (a: number, roll = 0, pitch = 0) =>
  spin(a).multiply(new Quaternion().setFromAxisAngle(X, roll)).multiply(new Quaternion().setFromAxisAngle(Y, pitch))
/** On its side: what was up now points at +x, or +y. */
export const ALONG = new Quaternion().setFromAxisAngle(Y, Math.PI / 2)
export const ACROSS = new Quaternion().setFromAxisAngle(X, -Math.PI / 2)
/** On its side with its top to the front. Round things have no bottom: show them this way round. */
export const FRONT = new Quaternion().setFromAxisAngle(X, Math.PI / 2)

export const around = (n: number, r: number, fn: (x: number, y: number, a: number, i: number) => void, from = 0) => {
  for (let i = 0; i < n; i++) {
    const a = from + (i / n) * TAU
    fn(Math.cos(a) * r, Math.sin(a) * r, a, i)
  }
}
export const row = (n: number, wide: number, fn: (x: number, i: number) => void) => {
  for (let i = 0; i < n; i++) {
    fn(n > 1 ? (i / (n - 1) - 0.5) * wide : 0, i)
  }
}
export const corners = (w: number, d: number, fn: (x: number, y: number) => void) => {
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    fn((a * w) / 2, (b * d) / 2)
  }
}

// ---------------------------------------------------------------- pieces

/** What a building stands on: goes down far enough for any slope a house is put on. */
export const foot = (
  k: Kit,
  w: number,
  d: number,
  c = '#b9ad9a',
  up = 0.05,
  style: Style = BLOCKS,
  deep = 0.55,
  x = 0,
  y = 0,
) => k.put('box', x, y, -deep, w, d, deep + up, c, style)
export const footRound = (k: Kit, r: number, c = '#b9ad9a', up = 0.05, style: Style = BLOCKS, deep = 0.55) =>
  k.put('tube', 0, 0, -deep, r * 2, r * 2, deep + up, c, style)
/** A post that holds something up: seen from any distance, so that nothing hangs in the air. */
export const post = (
  k: Kit,
  x: number,
  y: number,
  z0: number,
  z1: number,
  t: number,
  c: string,
  shape: ShapeName = 'cyl',
  style: Style = MATTE,
) => k.put(shape, x, y, z0, t, t, z1 - z0, c, held(style))
/** Four of them. */
export const legs = (
  k: Kit,
  w: number,
  d: number,
  z1: number,
  t: number,
  c: string,
  z0 = -0.5,
  shape: ShapeName = 'cyl',
) => corners(w, d, (x, y) => post(k, x, y, z0, z1, t, c, shape))
export const door = (k: Kit, x: number, y: number, z: number, c: string, w = 0.2, h = 0.34) =>
  k
    .put('box', x, y - 0.012, z, w, 0.03, h, c, PLANKS)
    .put('ball', x + w * 0.32, y - 0.03, z + h * 0.45, 0.026, 0.026, 0.026, '#d8b45a')
/** A window that lights up at night. */
export const pane = (k: Kit, x: number, y: number, z: number, w = 0.16, h = 0.17, frame = '#e9e2d2', turn = 0) =>
  k
    .put('box', x, y, z - 0.015, turn !== 0 ? 0.03 : w + 0.04, turn !== 0 ? w + 0.04 : 0.03, h + 0.03, frame, SMOOTH)
    .put(
      'box',
      x + (turn !== 0 ? Math.sign(turn) * 0.008 : 0),
      y - (turn !== 0 ? 0 : 0.008),
      z,
      turn !== 0 ? 0.03 : w,
      turn !== 0 ? w : 0.03,
      h,
      '#f0b860',
      LIT,
    )
export const steps = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  n: number,
  w: number,
  c: string,
  style: Style = SMOOTH,
) => {
  for (let i = 0; i < n; i++) {
    k.put('box', x, y - 0.05 - i * 0.09, -0.3, w, 0.1, 0.3 + z * (1 - i / n), c, style)
  }
}
/** A sagging line between two points, in a few straight bits. */
export const rope = (
  k: Kit,
  a: [number, number, number],
  b: [number, number, number],
  drop: number,
  t: number,
  c: string,
  n = 5,
  each?: (x: number, y: number, z: number, i: number) => void,
) => {
  const at = (u: number): [number, number, number] => [
    a[0] + (b[0] - a[0]) * u,
    a[1] + (b[1] - a[1]) * u,
    a[2] + (b[2] - a[2]) * u - drop * 4 * u * (1 - u),
  ]
  for (let i = 0; i < n; i++) {
    k.bar('box', at(i / n), at((i + 1) / n), t, c)
  }
  if (each) {
    for (let i = 1; i < n; i++) {
      each(...at(i / n), i)
    }
  }
}
export const barrel = (k: Kit, x: number, y: number, z: number, s = 0.16, c = '#8a6038') =>
  k
    .put('cyl', x, y, z, s, s, s * 1.3, c, PLANKS)
    .put('cyl', x, y, z + s * 0.3, s * 1.1, s * 1.1, s * 0.12, '#4b4e52')
    .put('cyl', x, y, z + s * 0.88, s * 1.1, s * 1.1, s * 0.12, '#4b4e52')
export const crate = (k: Kit, x: number, y: number, z: number, s = 0.17, c = '#a98556', turn = 0) =>
  k.put('box', x, y, z, s, s, s * 0.8, c, PLANKS, turn)
/** A lantern: a lit body with a little hat. */
export const lantern = (k: Kit, x: number, y: number, z: number, s = 0.08, c = '#ffd08a', hat = '#3a3530', power = 5) =>
  k
    .put('cyl', x, y, z, s, s, s * 1.2, c, lamp(power, 0.1))
    .put('cone', x, y, z + s * 1.2, s * 1.5, s * 1.5, s * 0.6, hat)
    .put('cyl', x, y, z - s * 0.15, s * 1.2, s * 1.2, s * 0.2, hat)
    .put('cyl', x, y, z + s * 1.6, s * 0.16, s * 0.16, s * 1.5, hat)
/** A flag or pennant that flies to +x. */
export const flag = (k: Kit, x: number, y: number, z: number, h: number, c: string, w = 0.26, pole = '#d8d2c2') =>
  k.put('cyl', x, y, z, 0.022, 0.022, h, pole).put('box', x + w / 2, y, z + h - w * 0.62, w, 0.014, w * 0.58, c, SMOOTH)
/** A board with something on it, on two posts or on a wall. */
export const board = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  c: string,
  ink: string,
  turn = 0,
  style: Style = PLANKS,
) => {
  k.put('box', x, y, z, w, 0.03, h, c, style, turn)
  const n = Math.max(2, Math.round(w / 0.07))
  for (let i = 0; i < n; i++) {
    if ((i * 7) % 5 !== 3) {
      const u = ((i + 0.5) / n - 0.5) * w * 0.84
      k.put(
        'box',
        x + Math.cos(turn) * u + Math.sin(turn) * 0.018,
        y + Math.sin(turn) * u - Math.cos(turn) * 0.018,
        z + h * 0.32,
        (w * 0.5) / n,
        0.008,
        h * (0.26 + 0.16 * ((i * 3) % 2)),
        ink,
        SMOOTH,
        turn,
      )
    }
  }
}

/** Round walls: `face` for a `drum`. */
export const towerFace = (type: number, mat: number, floor = 0.42, bay = 0.3, share = 0.5): Style => [
  -(type + mat * 10),
  floor,
  bay,
  share,
]
/** Plain walls. 1 render, 3 stone, 5 sheet metal, 6 boards. */
export const blank = (mat: number): Style => [5 + mat * 10, 0.42, 99, 0]
export const blankRound = (mat: number): Style => [-(5 + mat * 10), 0.42, 99, 0]
export const SNOW = '#f4f7fb'
/** A gable, and the snow that lies on it: thick at the ridge, thin at the eaves. */
export const snowRoof = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  c: string,
  style: Style = PLANKS,
  turn = 0,
  lie = 0.8,
) =>
  k
    .put('roof', x, y, z, w, d, h, c, style, turn)
    .put('roof', x, y, z + h * (1 - lie) - 0.01, w * 0.97, d * lie, h * lie + 0.075, SNOW, SMOOTH, turn)
/**
 * A roof you can see under, on walls `w` along the ridge and `d` deep whose top is at `z`: the ridge is `h` above that, and it sticks out by `over` all round.
 * The gables are of the same stuff as the walls.
 */
export const gable = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  c: string,
  style: Style,
  wall: string,
  stuff: Style,
  turn = 0,
  over = 0.1,
) => {
  const rise = h / (d / 2)
  const high = rise * (d / 2 + over)
  return k
    .put('hood', x, y, z - rise * over + 0.035, w + over * 2, d + over * 2, high, c, style, turn)
    .put('roof', x, y, z - 0.01, w, d * 0.99, h * 0.985, wall, stuff, turn)
}
/** A fire: logs, and a flame that is lit by day as well. */
export const fire = (k: Kit, x: number, y: number, z: number, s = 0.2) => {
  for (const a of [0.3, 1.4, 2.5]) {
    k.put(
      'cyl',
      x - Math.cos(a) * s * 0.5,
      y - Math.sin(a) * s * 0.5,
      z + s * 0.08,
      s * 0.16,
      s * 0.16,
      s,
      '#5a4030',
      MATTE,
      turned(a).multiply(ALONG),
    )
  }
  k.put('cone', x, y, z + s * 0.1, s * 0.5, s * 0.5, s * 0.9, '#ff8a2a', lamp(4.5, 0.9)).put(
    'cone',
    x + s * 0.1,
    y - s * 0.06,
    z + s * 0.1,
    s * 0.3,
    s * 0.3,
    s * 0.6,
    '#ffd05a',
    lamp(4.5, 1.1),
  )
}
/** Smoke from a chimney is not modelled: the chimney is. */
export const chimney = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  h: number,
  c = '#8d8880',
  s = 0.13,
  style: Style = BLOCKS,
) => k.put('box', x, y, z, s, s, h, c, style).put('box', x, y, z + h, s * 1.3, s * 1.3, s * 0.25, c, SMOOTH)
/** Somebody carved or cast in one color, `s` tall. */
export const statue = (k: Kit, x: number, y: number, z: number, s: number, c: string, style: Style = SMOOTH, a = 0) => {
  const [u, v] = [Math.cos(a), Math.sin(a)]
  for (const q of [-1, 1]) {
    k.put('cyl', x + u * q * s * 0.07, y + v * q * s * 0.07, z, s * 0.12, s * 0.12, s * 0.46, c, style).put(
      'cyl',
      x + u * q * s * 0.19,
      y + v * q * s * 0.19,
      z + s * 0.42,
      s * 0.085,
      s * 0.085,
      s * 0.38,
      c,
      style,
    )
  }
  k.put('taper', x, y, z + s * 0.8, s * 0.36, s * 0.22, -s * 0.38, c, style, a).put(
    'ball',
    x,
    y,
    z + s * 0.91,
    s * 0.19,
    s * 0.19,
    s * 0.22,
    c,
    style,
  )
}
/** Somebody who stands about: `a` is where they look, 0 is to the front. With `up` they are having a good time. */
export const someone = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  shirt: string,
  a = 0,
  up = false,
  legs?: string,
  skin?: string,
  s = 1,
) =>
  k.person(up ? 'cheer' : 'stand', x, y, z, a - Math.PI / 2, shirt, {
    size: s * 1.1,
    ...(legs !== undefined && { legs }),
    ...(skin !== undefined && { skin }),
  })
/** Logs on a heap, along x. */
export const logs = (k: Kit, x: number, y: number, z: number, l: number, t: number, rows: number, c = '#8a6a48') => {
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < rows - j; i++) {
      k.put(
        'cyl',
        x - l / 2,
        y + (i - (rows - j - 1) / 2) * t * 1.02,
        z + t * 0.5 + j * t * 0.87,
        t,
        t,
        l,
        i % 2 !== 0 ? c : '#9a7850',
        MATTE,
        ALONG,
      )
    }
  }
}
/** A row of flowers in a box, for under a window. */
export const flowerBox = (k: Kit, x: number, y: number, z: number, w: number, c: string, wood = '#6b4a30') => {
  k.put('box', x, y, z, w, 0.07, 0.05, wood, PLANKS)
  // One bush and its flowers for every hand's breadth of box.
  const n = Math.max(1, Math.round(w / 0.24))
  row(n, w * (1 - 1 / n), (u) =>
    k
      .put('lumps', x + u, y, z + 0.02, w / n, 0.14, 0.1, '#4f7a3a')
      .put('posy', x + u, y, z + 0.02, w / n, 0.14, 0.1, c),
  )
  return k
}
