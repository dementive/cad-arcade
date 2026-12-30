import { must, or } from '../../../core/must'
import { type Vector3, Vector4 } from 'three'
import { swollen } from './cells'
import { HEAPS, type Lid, type Shape, SLOT } from './heaps'
import type { Kind } from './weather'

/*
 * What there is to see up there. Every weather has a few skies it can come with, and they take turns, so no two days look alike. Each is
 * something a cloud spotter would write down, in the weather it really belongs to.
 */

/** So many can be put up one by one at the same time. */
export const GUESTS = 5

/** One that is put up by itself. */
export interface Guest {
  shape: Shape
  /** Where, seen from the part: degrees from where the sun stands, how far out from its rim, and how high over the foot of the other clouds (both in squares of the sky). */
  from: number
  out: number
  up?: number
  /** 1: as large as the clouds around it. */
  size?: number
  /** What its front points at: the city, the side of it, or where the wind goes. */
  face?: 'city' | 'side' | 'wind'
}
export interface Cast {
  /** For whoever wants to see just this one. */
  id: string
  /** What the paper says about it. */
  news?: string
  guests?: Array<Guest>
  /** High up: mares' tails, mackerel, bars and a veil, 0 to 1 each. And a hole in the mackerel. */
  tails?: number
  scales?: number
  bars?: number
  veil?: number
  hole?: boolean
  /** Which kind of ceiling, where the sky is closed. */
  lid?: Lid
  /** How far the closed sky is torn open, 0 to 1: what stands behind it wants to be seen. */
  open?: number
  /** Which stand about in the squares; whether they stand in lines along the wind; how many more or fewer than usual. */
  slots?: Array<Shape>
  streets?: boolean
  many?: number
  /** None in line with the sun, before the city or behind it: that is where a rainbow is looked at. */
  lane?: boolean
}

const ANVIL: Guest = { shape: 'anvil', from: 180, out: 0.75, size: 1.14, face: 'side' }
const CASTS: Record<Kind, Array<Cast>> = {
  clear: [
    { id: 'hole', news: 'Hole in the clouds, through all. Nobody admits to drilling it', scales: 1, hole: true },
    { id: 'tails', news: 'Mares’ tails up high. Somebody went over the sky with a wire brush', tails: 1, veil: 0.12 },
    { id: 'halo', news: 'Ring around the sun. Concentric, 22 degrees, says inspection. Did not check twice', veil: 1 },
    {
      id: 'horseshoe',
      news: 'Horseshoe cloud over the city. Tolerance on luck not specified',
      veil: 0.1,
      tails: 0.35,
      guests: [{ shape: 'horseshoe', from: 118, out: 0.05, up: 0.05, size: 0.7, face: 'side' }],
    },
    { id: 'mackerel-low', news: 'Mackerel sky. The knurling is fresh', scales: 0.55, tails: 0.5 },
  ],
  fair: [
    {
      id: 'streets',
      news: 'Clouds line up in rows. Linear pattern, says the CAM department',
      streets: true,
      slots: ['street', 'street2'],
      many: 0.75,
      tails: 0.4,
    },
    {
      id: 'pileus',
      news: 'Cloud puts a cap on. Safety officer moved to tears',
      guests: [
        { shape: 'pileus', from: 128, out: 0.4, size: 1.05 },
        { shape: 'tower', from: -105, out: 1.1, size: 0.95 },
      ],
      veil: 0.15,
    },
    {
      id: 'castles',
      news: 'Turrets in the sky. Rain by evening, live tooling by morning',
      guests: [
        { shape: 'castles', from: 140, out: 0.3, up: 0.3, size: 1.1, face: 'side' },
        { shape: 'castles', from: 95, out: 1.2, up: 0.35, size: 1.3, face: 'side' },
      ],
      slots: ['flock', 'flat', 'flock'],
      many: -0.15,
      scales: 0.35,
    },
    {
      id: 'lambs',
      news: 'Tiny clouds everywhere. The big ones were out of stock',
      slots: ['lambs', 'lambs', 'flat', 'lambs', 'round'],
      many: 0.25,
      scales: 0.6,
    },
    { id: 'fair', tails: 0.55 },
    {
      id: 'breakers-fair',
      news: 'Clouds break like surf. That is chatter, says everybody who has ever held an end mill',
      guests: [{ shape: 'breakers', from: 125, out: 0.35, up: 0.32, size: 0.9, face: 'side' }],
      veil: 0.25,
    },
  ],
  overcast: [
    { id: 'swell', news: 'Sky looks like the sea from below. Stepover much too large', lid: 'swell' },
    { id: 'deck', lid: 'deck' },
  ],
  drizzle: [
    {
      id: 'drizzle',
      lid: 'deck',
      guests: [
        { shape: 'scud', from: 60, out: -0.2, up: -0.16, size: 1 },
        { shape: 'scud', from: 200, out: 0.1, up: -0.18, size: 1.2 },
      ],
    },
  ],
  rain: [
    {
      id: 'rain',
      lid: 'deck',
      guests: [
        { shape: 'scud', from: 20, out: 0, up: -0.17, size: 1.2 },
        { shape: 'scud', from: 150, out: -0.2, up: -0.15, size: 1 },
        { shape: 'scud', from: 250, out: 0.1, up: -0.18, size: 1.3 },
      ],
    },
  ],
  thunder: [
    {
      id: 'mother',
      news: 'Storm the size of a county turns slowly over the city. Feed hold, please',
      open: 1,
      many: -0.7,
      guests: [{ shape: 'mother', from: 180, out: 0.35, size: 1.5, face: 'side' }],
    },
    {
      id: 'shelf',
      news: 'Shelf cloud arrives. Please do not put anything on it',
      lid: 'pouches',
      guests: [
        { shape: 'shelf', from: 180, out: 0.05, up: -0.12, size: 1.25, face: 'city' },
        { ...ANVIL, out: 1.3 },
      ],
    },
    {
      id: 'anvil',
      news: 'Anvil sighted, twelve kilometers tall. Blacksmith asks who to call',
      open: 1,
      guests: [ANVIL, { shape: 'tower', from: 128, out: 0.8, size: 0.9 }],
      many: -0.6,
    },
  ],
  hail: [
    { id: 'hail', open: 1, many: -0.7, guests: [ANVIL, { shape: 'scud', from: 90, out: 0, up: -0.16, size: 1.2 }] },
  ],
  fog: [
    { id: 'fog', veil: 0.3 },
    {
      id: 'glory',
      news: 'One roll of cloud from horizon to horizon. Somebody left the bar feeder on',
      bars: 0.3,
      many: -0.5,
      guests: [{ shape: 'roll', from: 90, out: 0.05, up: -0.06, size: 1.25, face: 'city' }],
    },
  ],
  snow: [
    { id: 'snow', lid: 'deck' },
    { id: 'snow-swell', lid: 'swell' },
  ],
  blizzard: [{ id: 'blizzard', lid: 'deck' }],
  gale: [
    {
      id: 'rags',
      news: 'Stacked cloud stands perfectly still in a gale. What a fixture',
      slots: ['scud', 'flock', 'scud', 'flat'],
      tails: 0.9,
      guests: [{ shape: 'lens', from: 150, out: 1, up: 0.55, size: 1.2, face: 'side' }],
    },
    {
      id: 'saucers',
      news: 'Saucers over the city. Turned in one setup, say experts. Aliens, says this paper',
      slots: ['scud', 'flat', 'scud'],
      many: -0.3,
      bars: 0.7,
      guests: [
        { shape: 'lens', from: 122, out: 0.5, up: 0.35, size: 1.1, face: 'side' },
        { shape: 'saucer', from: 158, out: 1.5, up: 0.45, size: 1.1 },
        { shape: 'plates', from: -120, out: 0.9, up: 0.5, size: 1.2, face: 'side' },
        { shape: 'plates', from: 65, out: 1.5, up: 0.4, size: 1.1, face: 'side' },
      ],
    },
    {
      id: 'breakers',
      news: 'Clouds roll over like waves. Chatter marks at 9000 feet',
      slots: ['scud', 'flat', 'scud'],
      many: -0.2,
      bars: 0.4,
      guests: [{ shape: 'breakers', from: 120, out: 0.35, up: 0.3, size: 1.1, face: 'side' }],
    },
  ],
  heat: [
    {
      id: 'towers',
      news: 'Clouds grow all afternoon, like a job nobody quoted',
      guests: [
        { shape: 'pileus', from: 150, out: 0.9, size: 1.1 },
        { shape: 'tower', from: 100, out: 1.7, size: 1.2 },
        { shape: 'tower', from: -140, out: 1.4, size: 1.15 },
      ],
      tails: 0.3,
    },
    {
      id: 'virga',
      news: 'It rains, but nothing ever arrives. Like the tool order',
      guests: [
        { shape: 'virga', from: 120, out: 0.75, up: 0.1, size: 1.15, face: 'side' },
        { shape: 'virga', from: 165, out: 1.6, up: 0.15, size: 1.25, face: 'side' },
      ],
      veil: 0.2,
    },
  ],
  sand: [{ id: 'sand' }],
  rainbow: [{ id: 'rainbow', lane: true, guests: [{ ...ANVIL, from: 134, out: 1.4 }], tails: 0.3 }],
  aurora: [{ id: 'aurora', veil: 0.12 }],
  meteors: [{ id: 'meteors' }],
  chips: [{ id: 'chips', lid: 'deck' }],
  mist: [{ id: 'mist', veil: 0.4 }],
}

const every = Object.values(CASTS).flat()
const NOBODY: Cast = { id: 'nobody' }
const STORMS = new Set<Shape>(['anvil', 'mother'])

/** Puts them up and takes them down again, slowly enough that one has to look twice. */
export class Stage {
  cast: Cast = NOBODY
  /** For the shaders: see march.ts. */
  readonly at = Array.from({ length: GUESTS }, () => new Vector4(0, 0, 1e5, 1))
  readonly who = Array.from({ length: GUESTS }, () => new Vector4(0, 0, 1, 0))
  /** Tails, scales, bars and veil; and the hole: where, how wide, how far open. */
  readonly ice = new Vector4()
  readonly hole = new Vector4(0, 0, 1, 0)
  /** The great one that rains and flashes, if there is one: where, how wide, how far grown. */
  readonly storm = new Vector4()
  /** How many are up, for the shaders. */
  count = 0
  /** How free the way is that `lane` asks for, and which way that is. */
  private free = 0
  private readonly line: [number, number] = [1, 0]
  private readonly seats: Array<{ guest: Guest | null; wide: number; grown: number }> = Array.from(
    { length: GUESTS },
    () => ({
      guest: null,
      wide: 1,
      grown: 0,
    }),
  )
  private readonly turns = new Map<Kind, number>()
  private kind: Kind | null = null
  private fixed: Cast | null = null
  private round = 0
  private age = 0
  private told = true
  /** The town looks up. */
  onShow: (cast: Cast) => void = () => {}
  private next: Cast | null = null
  /** `turn`: the light of one of them has to be done for another direction. `reach`: half as wide as the part is, `cell`: as wide as a square of the sky. */
  private readonly seed: number
  private readonly mid: Vector3
  private readonly reach: number
  private readonly base: number
  private readonly cell: number
  private readonly turn: (slot: number, angle: number) => void
  private readonly ready: (cast: Cast) => boolean
  constructor(
    seed: number,
    mid: Vector3,
    reach: number,
    base: number,
    cell: number,
    turn: (slot: number, angle: number) => void,
    ready: (cast: Cast) => boolean,
  ) {
    this.seed = seed
    this.mid = mid
    this.reach = reach
    this.base = base
    this.cell = cell
    this.turn = turn
    this.ready = ready
  }
  /** Just this one, or null to leave it to the weather. */
  show(id: string | null) {
    this.fixed = every.find((q) => q.id === id) ?? null
    this.kind = null
  }
  private choose(kind: Kind) {
    if (this.fixed) {
      return this.fixed
    }
    const list = CASTS[kind]
    const n = this.turns.get(kind) ?? this.seed % 97
    this.turns.set(kind, n + 1)
    return list[n % list.length]
  }
  private seat(i: number, sun: Vector3, wind: Vector4) {
    const s = this.seats[i]!
    const g = (s.guest = this.cast.guests?.[i] ?? null)
    if (!g) {
      return
    }
    const slot = SLOT[g.shape]
    const form = HEAPS[slot]!
    s.wide = (form.wide / 9.6) * this.cell * (g.size ?? 1)
    const a = Math.atan2(sun.y, sun.x) + (g.from * Math.PI) / 180
    const off = this.reach + s.wide * 0.3 + g.out * this.cell
    this.at[i]!.set(
      this.mid.x + Math.cos(a) * off,
      this.mid.y + Math.sin(a) * off,
      this.base + (g.up ?? 0) * this.cell,
      s.wide,
    )
    // Two of a kind share their light, so they are turned the same way.
    const twin = this.seats.findIndex((q, j) => j < i && q.guest?.shape === g.shape)
    let face =
      g.face === 'city'
        ? a + Math.PI
        : g.face === 'wind'
          ? Math.atan2(wind.y, wind.x)
          : g.face === 'side'
            ? a + Math.PI / 2
            : 0
    if (g.face === 'side' && Math.cos(face) * wind.x + Math.sin(face) * wind.y < 0) {
      face += Math.PI
    }
    if (twin >= 0) {
      face = Math.atan2(this.who[twin]!.w, this.who[twin]!.z)
    }
    this.who[i]!.set(slot, 0, Math.cos(face), Math.sin(face))
    this.turn(slot, face)
  }
  /** `here`: how far the weather has got to where the part is. True when it is another one than before. */
  update(dt: number, kind: Kind, round: number, here: number, sun: Vector3, wind: Vector4, now: boolean) {
    // The same weather for long, or once more: something else to look at.
    this.age += dt
    if ((kind !== this.kind || round !== this.round || this.age > 280) && (now || here > 0.25)) {
      this.kind = kind
      this.round = round
      this.age = 0
      this.next = this.choose(kind) ?? null
    }
    // Some have to be made first.
    const other = !!this.next && this.ready(this.next)
    if (other) {
      this.told = this.cast === this.next
      this.cast = must(this.next, 'next')
      this.next = null
    }
    if (!this.told && this.age > 11) {
      this.told = true
      this.onShow(this.cast)
    }
    const { cast, ice, hole, storm } = this
    const ease = now ? 1 : 1 - Math.exp(-dt * 0.11)
    this.free += ((cast.lane ? 1 : 0) - this.free) * ease
    {
      const flat = or(Math.hypot(sun.x, sun.y), 1)
      this.line[0] = sun.x / flat
      this.line[1] = sun.y / flat
    }
    this.count = 0
    storm.w = 0
    for (const [i, s] of this.seats.entries()) {
      const wants = cast.guests?.[i] ?? null
      if (wants !== s.guest && (now || s.grown < 0.03)) {
        s.grown = 0
        this.seat(i, sun, wind)
      }
      const want = s.guest && s.guest === wants ? 1 : 0
      s.grown += (want - s.grown) * ease
      if (want === 0 && s.grown < 0.012) {
        s.grown = 0
      }
      this.who[i]!.y = s.grown
      // It swells up as a whole.
      this.at[i]!.w = s.wide * swollen(s.grown)
      if (s.grown > 0.02) {
        this.count = i + 1
      }
      if (s.guest && STORMS.has(s.guest.shape) && s.grown > storm.w) {
        storm.set(this.at[i]!.x, this.at[i]!.y, s.wide, s.grown)
      }
    }
    for (const [k, v] of [
      ['x', cast.tails],
      ['y', cast.scales],
      ['z', cast.bars],
      ['w', cast.veil],
    ] as const) {
      ice[k] += ((v ?? 0) - ice[k]) * ease * (now ? 1 : 0.5)
    }
    if (cast.hole && hole.w < 0.01) {
      // Where one sees it from the streets, a little off the sun.
      const a = Math.atan2(sun.y, sun.x) + 1.1
      hole.set(
        this.mid.x + Math.cos(a) * this.cell * 3.6,
        this.mid.y + Math.sin(a) * this.cell * 3.6,
        this.cell * 0.95,
        0.011,
      )
    }
    hole.w += ((cast.hole ? 1 : 0) - hole.w) * ease
    return other
  }
  /** Who is up, or on the way. */
  get slots() {
    return this.seats.flatMap((s) => (s.guest ? [SLOT[s.guest.shape]] : []))
  }
  get lid(): Lid {
    return this.cast.lid ?? 'deck'
  }
  /** Room for those that are put up: none of the others stands inside one, or between it and the city. */
  room(x: number, y: number) {
    let k = 1
    const [u, v] = [x - this.mid.x, y - this.mid.y]
    if (this.free > 0.01) {
      k -=
        this.free *
        Math.min(
          1,
          Math.max(0, (Math.abs(u * this.line[0] + v * this.line[1]) / or(Math.hypot(u, v), 1) - 0.72) / 0.13),
        )
    }
    for (const [i, s] of this.seats.entries()) {
      if (s.grown > 0.01) {
        const [a, b] = [this.at[i]!.x - this.mid.x, this.at[i]!.y - this.mid.y]
        const far = Math.hypot(a, b)
        const along = Math.min(1, Math.max(0, (u * a + v * b) / (far * far)))
        const d = (Math.hypot(u - a * along, v - b * along) - this.cell * 0.4 * (1 - along)) / s.wide
        k *= 1 - s.grown * (1 - Math.min(1, Math.max(0, (d - 0.3) / 0.25)))
      }
    }
    return k
  }
}
