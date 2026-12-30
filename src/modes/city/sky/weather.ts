import { mapRecord, must, or } from '../../../core/must'
import type { Vector3 } from 'three'
import { DataTexture, LinearFilter, RGBAFormat, UnsignedByteType, Vector2, Vector4 } from 'three'
import type { Biome } from '../biomes/biome'
import type { World } from '../biomes/map'
import { Rng } from '../streets/grid'
import { atOnce, type Steps } from '../plan/pace'
import { smooth } from './routes'

/*
 * What the weather is, where, and what comes next. A change of weather is a front: a line that crosses the part with the
 * wind, the new weather behind it and the old one still ahead. What it brings to a place depends on the biome there: the
 * same front is rain in the jungle, snow in the Alps and dust in the desert.
 */

export const KINDS = [
  'clear',
  'fair',
  'overcast',
  'drizzle',
  'rain',
  'thunder',
  'hail',
  'fog',
  'snow',
  'blizzard',
  'gale',
  'heat',
  'sand',
  'rainbow',
  'aurora',
  'meteors',
  'chips',
  'mist',
] as const
export type Kind = (typeof KINDS)[number]
const isKind = (k: string): k is Kind => KINDS.some((q) => q === k)

/** What the air is like at one place. Everything from 0 to 1, but for the way the wind blows, which is a direction. */
export interface Air {
  rain: number
  snow: number
  hail: number
  /** Swarf coming down like snow. */
  chips: number
  dust: number
  fog: number
  /** How much of the fog is coolant. */
  mist: number
  cloud: number
  /** Dark, with lightning about. */
  storm: number
  heat: number
  wind: number
  dx: number
  dy: number
  /** What is lying about: water, snow, sand, chips. */
  wet: number
  white: number
  sand: number
  swarf: number
}

/** An air with nothing in it, for whoever asks `Weather.at` to fill one in. */
export const blankAir = (): Air => ({
  rain: 0,
  snow: 0,
  hail: 0,
  chips: 0,
  dust: 0,
  fog: 0,
  mist: 0,
  cloud: 0,
  storm: 0,
  heat: 0,
  wind: 0,
  dx: 1,
  dy: 0,
  wet: 0,
  white: 0,
  sand: 0,
  swarf: 0,
})

interface Spell {
  /** How much of the sky is cloud, how dark they are and how high they pile up. */
  cover: number
  dark: number
  tall: number
  /** How much comes down, and whether it is cold (below 0) or warm for the time of year. */
  fall: number
  temp: number
  hail: number
  chips: number
  dust: number
  fog: number
  mist: number
  heat: number
  wind: number
  bolts: number
  bow: number
  aurora: number
  meteors: number
}
const NONE: Spell = {
  cover: 0.08,
  dark: 0,
  tall: 0.2,
  fall: 0,
  temp: 0,
  hail: 0,
  chips: 0,
  dust: 0,
  fog: 0,
  mist: 0,
  heat: 0,
  wind: 0.14,
  bolts: 0,
  bow: 0,
  aurora: 0,
  meteors: 0,
}
const spell = (s: Partial<Spell>): Spell => ({ ...NONE, ...s })
const SPELLS: Record<Kind, Spell> = {
  clear: spell({}),
  fair: spell({ cover: 0.42, tall: 0.42, wind: 0.24 }),
  overcast: spell({ cover: 0.86, dark: 0.3, tall: 0.4, wind: 0.26 }),
  drizzle: spell({ cover: 0.88, dark: 0.42, tall: 0.42, fall: 0.24, fog: 0.22, wind: 0.18 }),
  rain: spell({ cover: 0.94, dark: 0.64, tall: 0.6, fall: 0.68, wind: 0.44 }),
  thunder: spell({ cover: 1, dark: 1, tall: 1, fall: 0.92, wind: 0.72, bolts: 1 }),
  hail: spell({ cover: 0.96, dark: 0.85, tall: 0.9, fall: 0.2, hail: 0.9, temp: -0.15, wind: 0.55, bolts: 0.25 }),
  fog: spell({ cover: 0.3, dark: 0.05, tall: 0.25, fog: 1, wind: 0.04 }),
  snow: spell({ cover: 0.84, dark: 0.26, tall: 0.4, fall: 0.56, temp: -1, wind: 0.13 }),
  blizzard: spell({ cover: 1, dark: 0.5, tall: 0.6, fall: 1, temp: -1.3, fog: 0.35, wind: 1 }),
  gale: spell({ cover: 0.6, dark: 0.32, tall: 0.4, wind: 1 }),
  heat: spell({ cover: 0.03, heat: 1, temp: 0.4, wind: 0.04 }),
  sand: spell({ cover: 0.12, dust: 1, temp: 0.3, wind: 0.86 }),
  rainbow: spell({ cover: 0.46, dark: 0.22, tall: 0.8, fall: 0.3, bow: 1, wind: 0.2 }),
  aurora: spell({ cover: 0.05, temp: -0.3, aurora: 1, wind: 0.08 }),
  meteors: spell({ cover: 0.02, meteors: 1, wind: 0.06 }),
  chips: spell({ cover: 0.8, dark: 0.36, tall: 0.5, chips: 0.8, wind: 0.16 }),
  mist: spell({ cover: 0.4, dark: 0.12, tall: 0.3, fog: 0.8, mist: 1, wind: 0.07 }),
}
/** Hours on the town's clock. */
const LASTS: Record<Kind, [number, number]> = {
  clear: [4, 7],
  fair: [4, 8],
  overcast: [1.6, 3.2],
  drizzle: [1.2, 2.4],
  rain: [1.2, 2.4],
  thunder: [1, 1.8],
  hail: [0.4, 0.7],
  fog: [2, 3.5],
  snow: [2, 4],
  blizzard: [1, 1.8],
  gale: [1.2, 2.2],
  heat: [3, 5],
  sand: [0.9, 1.6],
  rainbow: [0.8, 1.3],
  aurora: [2, 4],
  meteors: [1.5, 3],
  chips: [1.4, 2.4],
  mist: [1.3, 2.4],
}
/** What can come after what, and how often. Storms build up first, and end in calm. */
const AFTER: Record<Kind, Partial<Record<Kind, number>>> = {
  clear: { fair: 5, heat: 3, fog: 2, gale: 0.6, aurora: 2, meteors: 1.6, sand: 0.8, mist: 0.7 },
  fair: { clear: 4, overcast: 5, gale: 1, thunder: 0.7, chips: 0.5, aurora: 1, meteors: 0.8 },
  overcast: { rain: 4, drizzle: 3, snow: 2.4, fair: 3, chips: 0.9, mist: 0.8, gale: 0.8 },
  drizzle: { rain: 2, overcast: 1, rainbow: 2, fair: 3, fog: 1 },
  rain: { thunder: 2.2, drizzle: 1.6, rainbow: 3.4, fair: 2, hail: 0.8 },
  thunder: { rain: 2, hail: 1.3, rainbow: 3, fair: 1.5 },
  hail: { rain: 2, rainbow: 3, fair: 2 },
  fog: { clear: 3, fair: 4 },
  snow: { blizzard: 1.4, overcast: 1.5, clear: 3, fair: 2 },
  blizzard: { snow: 2, clear: 2, fair: 1 },
  gale: { fair: 3, clear: 2, rain: 1.4 },
  heat: { thunder: 2.6, fair: 2, clear: 2, sand: 1.4 },
  sand: { clear: 4, heat: 1 },
  rainbow: { fair: 5, clear: 4 },
  aurora: { clear: 4, fair: 1 },
  meteors: { clear: 4, fair: 1 },
  chips: { overcast: 1, fair: 4 },
  mist: { fair: 3, clear: 3 },
}
const CALM = new Set<Kind>(['clear', 'fair', 'rainbow', 'aurora', 'meteors'])
/** The hour to go to for weather that cannot be seen at this one: some needs the night, and a rainbow a sun that stands low. Null: it is fine as it is. */
export const hourFor = (kind: Kind, hour: number) => {
  if (kind === 'aurora' || kind === 'meteors') {
    return hour < 4.6 || hour > 20.6 ? null : 22.4
  }
  if (kind === 'rainbow') {
    return (hour > 7 && hour < 8.8) || (hour > 16.4 && hour < 18.3) ? null : hour < 12 && hour > 4 ? 8 : 17
  }
  if (kind === 'heat') {
    return hour > 8 && hour < 17 ? null : 13
  }
  return null
}

/** How warm and how damp a biome is, how much of what falls there is swarf, how much fog hangs about it on any day, and how much more than elsewhere it rains. */
export const CLIMATE: Record<Biome, [temp: number, damp: number, swarf: number, fog?: number, rain?: number]> = {
  downtown: [0, 0.5, 0],
  alps: [-0.8, 0.6, 0],
  desert: [0.85, 0, 0],
  savanna: [0.55, 0.2, 0],
  jungle: [0.6, 1, 0],
  swamp: [0.3, 1, 0],
  coast: [0.35, 0.75, 0],
  blossom: [0.15, 0.7, 0],
  autumn: [-0.1, 0.55, 0],
  tundra: [-1, 0.45, 0],
  volcano: [0.7, 0.3, 0],
  glow: [0.35, 0.6, 0],
  swarf: [0, 0.45, 1],
  // Fog between the trunks, warm rain by the bucket, and showers out of a blue sky.
  redwood: [-0.02, 0.9, 0, 0.55, 0.1],
  rice: [0.45, 0.85, 0, 0.1, 0.5],
  highland: [-0.2, 0.8, 0, 0.16, 0.3],
}
/** So many numbers there are for each place. */
const C = 5

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
/** Runs a square of numbers (`q` for each cell) into each other, about so many cells far. */
const spread = (a: Float32Array, n: number, q: number, rx: number, ry: number) => {
  const row = new Float32Array(n * q)
  for (const [step, next, r] of [
    [q, n * q, Math.max(1, Math.round(rx))],
    [n * q, q, Math.max(1, Math.round(ry))],
  ] as const) {
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 0; j < n; j++) {
        for (let k = 0; k < q; k++) {
          let sum = 0
          const read = (i: number) => a[j * next + Math.min(n - 1, Math.max(0, i)) * step + k]!
          for (let i = -r; i <= r; i++) {
            sum += read(i)
          }
          for (let i = 0; i < n; i++) {
            row[i] = sum / (2 * r + 1)
            sum += read(i + r + 1) - read(i - r)
          }
          for (let i = 0; i < n; i++) {
            a[j * next + i * step + k] = row[i]!
          }
        }
      }
    }
  }
}

/** Cells across the air round the part, and what is kept for each. */
const N = 64
const [
  COVER = 0,
  DARK = 0,
  TALL = 0,
  RAIN = 0,
  SNOW = 0,
  HAIL = 0,
  CHIPS = 0,
  DUST = 0,
  FOG = 0,
  MIST = 0,
  HEAT = 0,
  WIND = 0,
  F = 0,
] = Array.from({ length: 13 }, (_, i) => i)
/** Cells across the ground, for what lies on it: water, snow, sand, chips. */
const G = 96
/** The bytes of a texture made of bytes. */
const bytesOf = (t: DataTexture) => must(t.image.data instanceof Uint8Array ? t.image.data : undefined, 'texture bytes')

const map = (n: number) => {
  const t = new DataTexture(new Uint8Array(n * n * 4), n, n, RGBAFormat, UnsignedByteType)
  t.minFilter = t.magFilter = LinearFilter
  t.needsUpdate = true
  return t
}

export class Weather {
  /** Null: it changes by itself. */
  picked: Kind | null = null
  /** What is over the part, or on its way. */
  now: Kind = 'fair'
  before: Kind = 'fair'
  /** How many there have been. */
  round = 0
  /** The town hears of it when it gets there. */
  onArrive: (kind: Kind, before: Kind) => void = () => {}
  /** Over the whole part, on average, and where you look. */
  readonly mean = { ...NONE }
  readonly part = { rain: 0, snow: 0, chips: 0, wet: 0, white: 0, cover: 0, dark: 0, dust: 0, fog: 0, wind: 0, heat: 0 }
  /** Where the wind goes, and how hard it blows (0 to 1), gusts and all. */
  readonly gale = new Vector4(0.8, 0.5, 0.2, 0)
  /** r cloud, g dark, b what falls, a dust; and r fog, g coolant, b how white what falls is, a how high the clouds pile up. */
  readonly air = map(N)
  readonly more = map(N)
  /** How much of what falls is white, and room to soften that. */
  private white = new Float32Array(N * N)
  private strip = new Float32Array(N)
  /** What comes down where: r rain, g snow, b hail, a chips. */
  readonly falls = map(N)
  /** What lies where: r water, g snow, b sand, a chips. */
  readonly lay = map(G)
  /** Where the maps are: corner, and one over their size. */
  readonly box: Vector4
  readonly ground: Vector4
  private readonly cells = new Float32Array(N * N * F)
  private readonly lying = new Float32Array(G * G * 4)
  private readonly climate = new Float32Array(N * N * C)
  private readonly soil = new Float32Array(G * G * C)
  private wobble = new Float32Array(N * N)
  private front: {
    from: Spell
    dir: Vector2
    pos: number
    end: number
    width: number
    speed: number
    ramp: number
    told: boolean
  } | null = null
  private old = SPELLS.fair
  private left = 0
  private row = 0
  private line = 0
  private readonly sum = new Float64Array(12)
  private readonly rng: Rng
  private way: number
  private gust = 0
  private busy = 9
  /** Seconds until the rows are gone through again although no front is passing. */
  private idle = 0
  private hour = 12
  private readonly span: number
  private dt = 0
  readonly min: Vector3
  readonly max: Vector3
  readonly biomes: Pick<World, 'zones' | 'shares'>
  readonly height: (x: number, y: number) => number
  constructor(
    min: Vector3,
    max: Vector3,
    biomes: Pick<World, 'zones' | 'shares'>,
    height: (x: number, y: number) => number,
    seed: number,
  ) {
    this.min = min
    this.max = max
    this.biomes = biomes
    this.height = height
    this.rng = new Rng(seed ^ 4711)
    this.way = this.rng.range(-0.7, 0.7) + (this.rng.chance(0.5) ? Math.PI : 0)
    const [w, d] = [max.x - min.x, max.y - min.y]
    this.span = Math.max(w, d) * 3.4 + 60
    this.box = new Vector4(
      (min.x + max.x - this.span) / 2,
      (min.y + max.y - this.span) / 2,
      1 / this.span,
      1 / this.span,
    )
    this.ground = new Vector4(min.x - 6, min.y - 6, 1 / (w + 12), 1 / (d + 12))
    this.left = this.rng.range(1.6, 2.8)
  }
  /** Asks the biomes about every place, once. */
  *settle(): Steps {
    const { min, max, biomes, height, climate, soil, box, ground } = this
    const mid = (min.z + max.z) / 2
    for (let j = 0; j < G; j++) {
      if (j % 8 === 7) {
        yield
      }
      for (let i = 0; i < G; i++) {
        const [x, y] = [ground.x + (i + 0.5) / G / ground.z, ground.y + (j + 0.5) / G / ground.w]
        const [u, v] = [Math.min(max.x - 1, Math.max(min.x + 1, x)), Math.min(max.y - 1, Math.max(min.y + 1, y))]
        const z = height(u, v)
        const own = biomes.shares(u, v, Number.isFinite(z) ? z : mid)
        const o = (i + G * j) * C
        soil.fill(0, o, o + C)
        biomes.zones.forEach((q, b) => {
          if (own[b]! > 0) {
            for (let k = 0; k < C; k++) {
              soil[o + k]! += (CLIMATE[q.biome][k] ?? 0) * own[b]!
            }
          }
        })
      }
    }
    yield
    // Ice may stand right behind the wall of a desert. The air over the two mixes, so snow is sleet and then rain a few steps on.
    const [cx, cy] = [1 / ground.z / G, 1 / ground.w / G]
    const wide = soil.slice()
    spread(wide, G, C, 5.5 / cx, 5.5 / cy)
    spread(soil, G, C, 1.8 / cx, 1.8 / cy)
    const h = (a: number, b: number) => {
      const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
      return v - Math.floor(v)
    }
    const n = (x: number, y: number) => {
      const [i, j] = [Math.floor(x), Math.floor(y)]
      const [f, g] = [smooth(0, 1, x - i), smooth(0, 1, y - j)]
      return (h(i, j) * (1 - f) + h(i + 1, j) * f) * (1 - g) + (h(i, j + 1) * (1 - f) + h(i + 1, j + 1) * f) * g
    }
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const [x, y] = [box.x + ((i + 0.5) / N) * this.span, box.y + ((j + 0.5) / N) * this.span]
        const [u, v] = [
          Math.min(G - 1, Math.max(0, Math.floor((x - ground.x) / cx))),
          Math.min(G - 1, Math.max(0, Math.floor((y - ground.y) / cy))),
        ]
        for (let k = 0; k < C; k++) {
          climate[(i + N * j) * C + k] = wide[(u + G * v) * C + k]!
        }
        this.wobble[i + N * j] = n(i / 7, j / 7) - 0.5 + (n(i / 3, j / 3 + 40) - 0.5) * 0.45
      }
    }
    yield
    yield* this.every()
  }
  /** Everything at once: at the start, or to jump to the end of a front. */
  private *every(): Steps {
    for (let j = 0; j < N; j++) {
      this.fill(j, 1)
      if (j % 4 === 3) {
        yield
      }
    }
    this.publish()
    for (let j = 0; j < G; j++) {
      this.settleRow(j, 0)
      if (j % 8 === 7) {
        yield
      }
    }
    this.lay.needsUpdate = true
    this.average()
  }

  /** Choose one, or null to leave it to the weather. */
  pick(kind: Kind | null) {
    this.picked = kind
    if (kind) {
      if (kind !== this.now || this.front === null) {
        this.send(kind, true)
      }
    } else {
      this.left = Math.min(this.left, 1.2)
    }
  }
  /** This is what it is like, as if it had been so all day. */
  begin(kind: Kind) {
    this.now = this.before = kind
    this.front = null
    this.old = SPELLS[kind]
    this.left = this.rng.range(LASTS[kind][0], LASTS[kind][1])
    for (const step of this.every()) {
      void step
    }
  }
  /** A new front, from where the wind comes. */
  private send(kind: Kind, soon = false) {
    // What is there now, wherever the last front had got to.
    this.old = this.blend(this.front ? smooth(0.2, 0.8, (this.front.pos + this.front.end) / (2 * this.front.end)) : 1)
    this.before = this.now
    this.now = kind
    this.round++
    const reach = (this.max.x - this.min.x) / 2 + (this.max.y - this.min.y) / 2
    if (!this.front) {
      this.way += this.rng.range(-0.5, 0.5)
    }
    const dir = new Vector2(Math.cos(this.way), Math.sin(this.way))
    const across = (Math.abs(dir.x) * (this.max.x - this.min.x) + Math.abs(dir.y) * (this.max.y - this.min.y)) / 2
    const end = this.span * 0.72
    const quick = soon || kind === 'fog' || kind === 'aurora' || kind === 'meteors'
    this.front = {
      from: this.old,
      dir,
      pos: soon ? -across * 1.12 : -across - reach * 0.9,
      end,
      width: kind === 'fog' || kind === 'heat' ? reach * 1.2 : reach * 0.34,
      speed: (across * 2) / (quick ? 11 : 38),
      ramp: 0,
      told: false,
    }
    this.left = this.rng.range(...LASTS[kind])
    this.busy = 9
  }
  /** True once after a jump: whoever eases into the weather should not. */
  jumped = true
  /** For pictures and tests: the front has passed, and what it leaves lies about. */
  skip(seconds = 40) {
    this.jumped = true
    this.front = null
    this.old = SPELLS[this.now]
    atOnce(this.every())
    for (let j = 0; j < G; j++) {
      this.settleRow(j, seconds)
    }
    this.lay.needsUpdate = true
    this.average()
  }
  /** How far the front has got, 0 to 1, where the middle of the part is. */
  get passed() {
    return this.front
      ? smooth(-0.4, 0.4, this.front.pos / ((this.max.x - this.min.x + this.max.y - this.min.y) / 4)) * this.front.ramp
      : 1
  }
  private blend(k: number): Spell {
    const [a, b] = [this.front?.from ?? this.old, SPELLS[this.now]]
    return mapRecord(NONE, (_, q) => a[q] + (b[q] - a[q]) * k)
  }

  private next(): Kind {
    const night = this.hour > 19.8 || this.hour < 4.6
    const { climate } = this
    let [cold, dry, swarf] = [0, 0, 0]
    const c = N * N
    for (let i = 0; i < c; i++) {
      cold += climate[i * C]! < -0.4 ? 1 : 0
      dry += climate[i * C + 1]! < 0.12 ? 1 : 0
      swarf += climate[i * C + 2]!
    }
    const winter = [10, 11, 0, 1, 2].includes(new Date().getMonth()) ? 1 : 0
    const often = (k: Kind, w: number) => {
      if ((k === 'aurora' || k === 'meteors') && !night) {
        return 0
      }
      if (k === 'heat' && (this.hour < 7.5 || this.hour > 17)) {
        return 0
      }
      if (k === 'rainbow') {
        return (this.hour > 6.8 && this.hour < 9) || (this.hour > 15.9 && this.hour < 18.2) ? w * 1.6 : 0
      }
      if (k === 'snow' || k === 'blizzard') {
        return w * (0.25 + (cold / c) * 4 + winter)
      }
      if (k === 'aurora') {
        return w * (0.4 + (cold / c) * 5)
      }
      if (k === 'sand') {
        return w * (dry / c) * 6
      }
      if (k === 'heat') {
        return w * (this.hour > 9 && this.hour < 15 ? 1 : 0.1) * (1 - winter * 0.5)
      }
      if (k === 'fog') {
        return w * (this.hour > 1 && this.hour < 9 ? 3 : 0.2)
      }
      if (k === 'thunder') {
        return w * (this.hour > 12 && this.hour < 23 ? 1.4 : 0.6)
      }
      if (k === 'chips' || k === 'mist') {
        return w * (0.6 + (swarf / c) * 5)
      }
      return w
    }
    const list = Object.entries(AFTER[this.now]).flatMap(([k, w]) => (isKind(k) ? [[k, often(k, w)] as const] : []))
    let at = this.rng.next() * list.reduce((n, [, w]) => n + w, 0)
    for (const [k, w] of list) {
      if ((at -= w) <= 0) {
        return k
      }
    }
    return CALM.has(this.now) ? 'fair' : 'clear'
  }

  /** `dt` in seconds of the town, `hour` on its clock. */
  update(dt: number, hour: number) {
    this.hour = hour
    this.dt += dt
    const f = this.front
    if (f) {
      f.pos += f.speed * dt
      f.ramp = Math.min(1, f.ramp + dt / 3)
      this.busy = 9
      if (!f.told && f.pos > 0) {
        f.told = true
        this.onArrive(this.now, this.before)
      }
      if (f.pos > f.end) {
        this.front = null
        this.old = SPELLS[this.now]
      }
    } else if (!this.picked) {
      this.left -= dt / 60
      if (this.left < 0) {
        this.send(this.next())
      }
    }
    if ((this.idle -= dt) < 0) {
      this.idle = 5
      this.busy = Math.max(this.busy, 1)
    }
    // A few rows a frame; nobody sees a cloud thicken in steps this small.
    if (this.busy > 0) {
      for (let k = 0; k < 8; k++) {
        this.fill(this.row + k)
      }
      this.row += 8
      if (this.row >= N) {
        this.row = 0
        this.busy--
        this.publish()
      }
    }
    for (let k = 0; k < 4; k++) {
      this.settleRow(this.line + k, this.dt)
    }
    this.line += 4
    if (this.line >= G) {
      this.line = 0
      this.dt = 0
      this.lay.needsUpdate = true
      this.average()
    }
    // The wind comes in gusts, and turns slowly to where the weather is going.
    this.gust += dt
    const g = this.gust
    const puff = 0.5 + 0.5 * Math.sin(g * 0.73 + Math.sin(g * 0.31) * 2.4) * Math.sin(g * 0.217 + 1)
    const v = this.part.wind * (0.72 + 0.56 * puff)
    const w = this.gale
    const ease = 1 - Math.exp(-dt * 0.8)
    w.z += (v - w.z) * ease
    let turn = this.way + Math.sin(g * 0.11) * 0.22 - Math.atan2(w.y, w.x)
    turn = Math.atan2(Math.sin(turn), Math.cos(turn)) * ease * 0.5
    const [c, s] = [Math.cos(turn), Math.sin(turn)]
    w.set(w.x * c - w.y * s, w.x * s + w.y * c, w.z, w.w + dt * (0.6 + w.z * 2.6))
    const l = or(Math.hypot(w.x, w.y), 1)
    w.x /= l
    w.y /= l
  }

  /** One row of the air: which weather, and what this place makes of it. */
  private fill(j: number, ease = 0.3) {
    if (j >= N) {
      return
    }
    const set = (o: number, v: number) => {
      cells[o]! += (v - cells[o]!) * ease
    }
    const { cells, climate, wobble, front: f, old, box } = this
    const to = SPELLS[this.now]
    const [cx, cy] = [(this.min.x + this.max.x) / 2, (this.min.y + this.max.y) / 2]
    const y = box.y + ((j + 0.5) / N) * this.span
    const dawn = smooth(3, 5, this.hour) * (1 - smooth(7.5, 10, this.hour))
    const noon = smooth(9, 12, this.hour) * (1 - smooth(15, 18, this.hour))
    // Showers come and go by themselves, a few minutes each.
    const shower = smooth(0.1, 0.7, Math.sin(this.gust * 0.045) * Math.sin(this.gust * 0.019 + 2))
    const from = f?.from ?? old
    const reach = f ? f.width : 1
    const worse = f ? Math.max(0, to.dark + to.dust + to.wind * 0.5 - from.dark - from.dust - from.wind * 0.5) : 0
    for (let i = 0; i < N; i++) {
      const n = i + N * j
      const o = n * F
      let k = 1
      let edge = 0
      if (f) {
        const x = box.x + ((i + 0.5) / N) * this.span
        const s = f.pos - (x - cx) * f.dir.x - (y - cy) * f.dir.y - wobble[n]! * reach * 2.2
        k = smooth(-0.5, 0.5, s / reach) * f.ramp
        // The front itself: a shelf of dark cloud with a gust under it.
        edge = Math.exp(-((s / (reach * 0.7)) ** 2)) * worse * f.ramp
      }
      const mix = (q: keyof Spell) => from[q] + (to[q] - from[q]) * k
      const [warm, damp, swarf, haze, more] = [
        climate[n * C]! + mix('temp'),
        climate[n * C + 1]!,
        climate[n * C + 2]!,
        climate[n * C + 3]!,
        climate[n * C + 4]!,
      ]
      const cold = 1 - smooth(-0.45, -0.12, warm)
      const dry = 1 - smooth(0.02, 0.24, damp)
      // Some places get more of it than others, and a shower now and then when nobody else does.
      const fall = clamp(mix('fall') * (1 + more) + more * 1.3 * smooth(0.3, 0.45, mix('cover')) * shower)
      const wet = fall * (1 - dry * (1 - cold) * 0.94)
      const steel = clamp(mix('chips') + wet * swarf * 0.75)
      set(o + COVER, clamp(mix('cover') * (1 - dry * 0.35) + edge * 0.6))
      set(o + DARK, clamp(mix('dark') * (1 - dry * 0.4) + edge * 0.35))
      set(o + TALL, clamp(mix('tall') + edge * 0.5))
      set(o + RAIN, wet * (1 - cold) * (1 - swarf * 0.75))
      set(o + SNOW, wet * cold * (1 - swarf * 0.75))
      set(o + HAIL, mix('hail') * (1 - dry * 0.7))
      set(o + CHIPS, steel)
      set(
        o + DUST,
        clamp(
          mix('dust') * (0.5 + 0.5 * dry) +
            (fall * 0.75 + mix('wind') * 0.25 * fall) * dry * (1 - cold) +
            edge * 0.5 * dry,
        ),
      )
      set(
        o + FOG,
        clamp(
          mix('fog') * (0.45 + 0.55 * smooth(0, 0.5, damp)) +
            smooth(0.8, 1, damp) * dawn * 0.4 +
            haze * (0.8 + 0.6 * dawn) * (1 - mix('heat')) * (1 - 0.7 * mix('wind')),
        ),
      )
      set(o + MIST, mix('mist'))
      set(o + HEAT, clamp(mix('heat') * smooth(-0.6, 0.2, warm) + dry * noon * 0.45 * (1 - mix('cover'))))
      set(o + WIND, clamp(mix('wind') + edge * 0.4))
    }
  }
  /** The rows are all there: hand them to the graphics chip. */
  private publish() {
    const { cells } = this
    const [a, b, c] = [bytesOf(this.air), bytesOf(this.more), bytesOf(this.falls)]
    for (let n = 0, o = 0; n < N * N * 4; n += 4, o += F) {
      const [rain, snow, hail, chips] = [cells[o + RAIN]!, cells[o + SNOW]!, cells[o + HAIL]!, cells[o + CHIPS]!]
      const all = clamp(rain + snow + hail * 0.6 + chips * 0.5)
      a[n] = cells[o + COVER]! * 255
      a[n + 1] = cells[o + DARK]! * 255
      a[n + 2] = all * 255
      a[n + 3] = cells[o + DUST]! * 255
      b[n] = cells[o + FOG]! * 255
      b[n + 1] = cells[o + MIST]! * 255
      this.white[n / 4] = all > 0.01 ? (snow + hail * 0.5 + chips * 0.35) / (rain + snow + hail + chips) : 0
      b[n + 3] = cells[o + TALL]! * 255
      c[n] = rain * 255
      c[n + 1] = snow * 255
      c[n + 2] = hail * 255
      c[n + 3] = chips * 255
    }
    // High up snow turns into rain over a long way, not along the line where one kind of ground ends.
    const { white } = this
    for (const step of [1, N]) {
      for (let line = 0; line < N; line++) {
        const first = step === 1 ? line * N : line
        const at = (i: number) => white[first + Math.min(N - 1, Math.max(0, i)) * step]!
        for (let i = 0; i < N; i++) {
          this.strip[i] =
            (at(i - 4) + at(i - 3) + at(i - 2) + at(i - 1) + at(i) + at(i + 1) + at(i + 2) + at(i + 3) + at(i + 4)) / 9
        }
        for (let i = 0; i < N; i++) {
          white[first + i * step] = this.strip[i]!
        }
      }
    }
    for (let i = 0; i < N * N; i++) {
      b[i * 4 + 2] = white[i]! * 255
    }
    this.air.needsUpdate = this.more.needsUpdate = this.falls.needsUpdate = true
  }
  /** One row of the ground, `dt` later. */
  private settleRow(j: number, dt: number) {
    if (j >= G) {
      return
    }
    const { lying, soil, cells, ground, box } = this
    const d = bytesOf(this.lay)
    const day = smooth(6.5, 9, this.hour) * (1 - smooth(17, 19, this.hour))
    const temp = this.mean.temp
    // A cold front leaves snow everywhere for a while. After any other it stays only where there is ice all year, and not deep.
    const chill = smooth(-0.3, -0.8, temp)
    const to = (l: number, want: number, up: number, down: number) =>
      l + (want - l) * (1 - Math.exp(-dt / (want > l ? up : down)))
    const v = Math.min(N - 1.001, Math.max(0, (ground.y + (j + 0.5) / G / ground.w - box.y) * box.w * N - 0.5))
    const b = Math.floor(v)
    for (let i = 0; i < G; i++) {
      const n = (i + G * j) * 4
      const u = Math.min(N - 1.001, Math.max(0, (ground.x + (i + 0.5) / G / ground.z - box.x) * box.z * N - 0.5))
      const a = Math.floor(u)
      const o = (a + N * b) * F
      const [p, r] = [u - a, v - b]
      const k11 = p * r
      const k10 = p - k11
      const k01 = r - k11
      const k00 = 1 - p - k01
      const read = (q: number) =>
        cells[o + q]! * k00 + cells[o + F + q]! * k10 + cells[o + N * F + q]! * k01 + cells[o + N * F + F + q]! * k11
      const s = (i + G * j) * C
      const warm = soil[s]! + temp
      const [hail, chips, dust] = [read(HAIL), read(CHIPS), read(DUST)]
      // The air says how much comes down, the ground how much of it stays white.
      const [wet, ice] = [read(RAIN), read(SNOW)]
      const cold = 1 - smooth(-0.5, -0.08, warm)
      const snow = Math.min(wet + ice, ice * (cold + (1 - cold) * 0.25 * chill) + wet * cold * 0.35)
      const rain = wet + ice - snow
      const sun = day * (1 - read(COVER))
      if (dt > 0) {
        const white = lying[n + 1]!
        // It goes slowly where it is cold, and leaves puddles where it is not.
        // Hot wind and sand take it away in no time.
        const melt =
          (dt * (1 + 2.6 * dust + 2 * read(HEAT))) /
          ((34 - 14 * sun - 14 * Math.min(1, Math.max(0, warm))) * 12 ** smooth(0, 0.6, -warm))
        // Where it is half rain it never lies deep, so one place runs into the next.
        const most = Math.max(
          smooth(0.02, 0.5, snow) * (0.45 + 0.55 * chill),
          smooth(0.1, 0.9, hail) * 0.5 * (1 - smooth(0.05, 0.28, soil[s]!)),
        )
        lying[n + 1] =
          white < most
            ? Math.min(most, white + (snow / 26 + (most > 0 ? hail / 48 : 0)) * dt)
            : Math.max(most, white - melt)
        lying[n] = to(
          lying[n]!,
          clamp(rain * 1.7 + read(FOG) * 0.22 + (white > 0.04 && lying[n + 1]! < white ? 0.5 : 0)),
          5,
          30 - 16 * sun,
        )
        // Green places shake most of it off.
        const sand = smooth(0.08, 0.7, dust) * (1 - 0.5 * smooth(0.1, 0.4, soil[s + 1]!))
        lying[n + 2] =
          lying[n + 2]! < sand
            ? Math.min(sand, lying[n + 2]! + (dust / 34) * dt)
            : Math.max(sand, lying[n + 2]! - dt / (rain > 0.1 ? 8 : 60))
        lying[n + 3] = clamp(lying[n + 3]! + (chips / 22) * dt - (chips > 0.05 ? 0 : dt / 40))
      }
      for (let k = 0; k < 4; k++) {
        d[n + k] = lying[n + k]! * 255
      }
    }
  }
  private average() {
    const { cells, box, lying, part, sum } = this
    sum.fill(0)
    let n = 0
    const [i0 = 0, i1 = 0] = [this.min.x, this.max.x].map((x) => Math.floor((x - box.x) * box.z * N))
    const [j0 = 0, j1 = 0] = [this.min.y, this.max.y].map((y) => Math.floor((y - box.y) * box.w * N))
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++, n++) {
        const o = (i + N * j) * F
        for (const [k, q = 0] of [RAIN, SNOW, CHIPS, COVER, DARK, DUST, FOG, WIND, HEAT].entries()) {
          sum[k]! += cells[o + q]!
        }
      }
    }
    let [wet, white] = [0, 0]
    for (let i = 0; i < lying.length; i += 4) {
      wet += lying[i]!
      white += lying[i + 1]!
    }
    const g = G * G
    Object.assign(part, {
      rain: sum[0]! / n,
      snow: sum[1]! / n,
      chips: sum[2]! / n,
      cover: sum[3]! / n,
      dark: sum[4]! / n,
      dust: sum[5]! / n,
      fog: sum[6]! / n,
      wind: sum[7]! / n,
      heat: sum[8]! / n,
      wet: wet / g,
      white: white / g,
    })
    Object.assign(this.mean, this.blend(this.passed))
  }

  private readonly pair: [number, number] = [0, 0]
  /** How much cloud there is over a place and how high it piles up. The same two every time. */
  over(x: number, y: number): readonly [number, number] {
    const { box, cells, pair } = this
    const o =
      (Math.min(N - 1, Math.max(0, Math.floor((x - box.x) * box.z * N))) +
        N * Math.min(N - 1, Math.max(0, Math.floor((y - box.y) * box.w * N)))) *
      F
    pair[0] = cells[o + COVER]!
    pair[1] = cells[o + TALL]!
    return pair
  }

  private readonly out = blankAir()
  /** What the air is like at a place. Cheap: ask as often as you like. Without `out` you get the same object every time, so do not keep it. */
  at(x: number, y: number, out: Air = this.out): Air {
    const { cells, box, ground, lying, gale } = this
    const [u, v] = [
      Math.min(N - 1.001, Math.max(0, (x - box.x) * box.z * N - 0.5)),
      Math.min(N - 1.001, Math.max(0, (y - box.y) * box.w * N - 0.5)),
    ]
    const [i, j] = [Math.floor(u), Math.floor(v)]
    const [f, g] = [u - i, v - j]
    const o = (i + N * j) * F
    const read = (q: number) =>
      (cells[o + q]! * (1 - f) + cells[o + F + q]! * f) * (1 - g) +
      (cells[o + N * F + q]! * (1 - f) + cells[o + N * F + F + q]! * f) * g
    out.rain = read(RAIN)
    out.snow = read(SNOW)
    out.hail = read(HAIL)
    out.chips = read(CHIPS)
    out.dust = read(DUST)
    out.fog = read(FOG)
    out.mist = read(MIST)
    out.cloud = read(COVER)
    out.storm = read(DARK) * (this.mean.bolts > 0.1 ? 1 : 0.5)
    out.heat = read(HEAT)
    out.wind = clamp(read(WIND) * (gale.z / Math.max(0.05, this.part.wind)))
    out.dx = gale.x
    out.dy = gale.y
    const n =
      (Math.min(G - 1, Math.max(0, Math.floor((x - ground.x) * ground.z * G))) +
        G * Math.min(G - 1, Math.max(0, Math.floor((y - ground.y) * ground.w * G)))) *
      4
    out.wet = lying[n]!
    out.white = lying[n + 1]!
    out.sand = lying[n + 2]!
    out.swarf = lying[n + 3]!
    return out
  }
  dispose() {
    for (const t of [this.air, this.more, this.falls, this.lay]) {
      t.dispose()
    }
  }
}
