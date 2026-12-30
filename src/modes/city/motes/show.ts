import type { Vector3 } from 'three'
import type { Motes } from './motes'

/* What comes off when something big happens to the city. Everything is thrown from here; what it does then is in `kinds.ts`. */

type Kind = 'peony' | 'willow' | 'ring' | 'crackle' | 'heart' | 'nut' | 'palm' | 'double'
const BURSTS: Array<Kind> = ['peony', 'willow', 'ring', 'crackle', 'heart', 'nut', 'palm', 'double', 'peony', 'willow']
const HUES = ['#ff5a5a', '#ffb13d', '#ffe36b', '#6bff9a', '#59d8ff', '#7b8cff', '#d47bff', '#ff7bc4', '#ffffff']
const pick = <T>(l: ReadonlyArray<T>) => l[Math.floor(Math.random() * l.length)]!
const TAU = Math.PI * 2

export class Show {
  private shells: Array<{ t: number; x: number; y: number; z: number; kind: Kind; big: number }> = []
  /** A shell has gone off. */
  onPop: () => void = () => {}
  private readonly m: Motes
  constructor(m: Motes) {
    this.m = m
  }
  /** So many a second, whatever the pictures do. */
  private dt = 0
  private some(rate: number) {
    return Math.floor(rate * this.dt + Math.random())
  }

  /** Puffs that run away from a place on all sides. */
  ring(
    kind: Parameters<Motes['burst']>[0],
    x: number,
    y: number,
    z: number,
    n: number,
    r: number,
    speed: number,
    up = 0.5,
    o: Parameters<Motes['burst']>[5] = {},
  ) {
    for (let i = 0; i < n; i++) {
      const a = ((i + Math.random() * 0.8) / n) * TAU
      const [c, s, v] = [Math.cos(a), Math.sin(a), speed * (0.72 + Math.random() * 0.5)]
      this.m.burst(kind, x + c * r, y + s * r, z, 1, { ...o, v: [c * v, s * v, up * Math.random()] })
    }
  }

  // ---------------------------------------------------------------- fireworks
  /** One goes up from (x, y, low) and opens at `high`. */
  rocket(x: number, y: number, low: number, high: number, after = 0, kind: Kind = pick(BURSTS), big = 1) {
    const [k, g, long] = [0.9, 2, 1.05]
    const run = (a: number) => (1 - Math.exp(-k * a)) / k
    const v = (high - low + (g * (long - run(long))) / k) / run(long)
    const [sx, sy] = [(Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3]
    this.m.burst('rise', x, y, low, 1, { v: [sx, sy, v], size: big, after, floor: -9999 })
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * long
      this.m.burst('crumb', x + sx * run(a), y + sy * run(a), low + v * run(a) - (g * (a - run(a))) / k, 1, {
        after: after + a,
        size: big,
        floor: -9999,
      })
    }
    this.shells.push({ t: after + long, x: x + sx * run(long), y: y + sy * run(long), z: high, kind, big })
  }
  /** The whole evening, about 40 seconds: a row to begin with, pairs, everything at once, and gold to end with. `low`: what they go up from. */
  display(
    mid: { x: number; y: number },
    size: { x: number; y: number },
    top: number,
    low: (x: number, y: number) => number,
  ) {
    const wide = size.x > size.y
    const go = (u: number, v: number, up: number, after: number, kind?: Kind, big = 1.8) => {
      const [x, y] = wide
        ? [mid.x + u * size.x * 0.46, mid.y + v * size.y * 0.4]
        : [mid.x + v * size.x * 0.4, mid.y + u * size.y * 0.46]
      this.rocket(x, y, low(x, y), top + up, after, kind, big)
    }
    const any = () => Math.random() * 2 - 1
    for (let i = 0; i < 7; i++) {
      go(i / 3 - 1, 0.3, 24 + 9 * Math.sin((i / 6) * Math.PI), i * 0.22, 'willow', 1.7)
    }
    for (let i = 0; i < 9; i++) {
      const k = BURSTS[(i * 3) % BURSTS.length]
      const [u, h] = [0.25 + 0.75 * Math.random(), 20 + Math.random() * 26]
      for (const s of [-1, 1]) {
        go(s * u, any(), h, 4.5 + i * 0.95, k)
      }
    }
    for (let i = 0; i < 16; i++) {
      go(any(), any(), 18 + Math.random() * 34, 13.6 + i * 0.5 + Math.random() * 0.2)
    }
    for (let i = 0; i < 3; i++) {
      go(i * 0.7 - 0.7, 0, 34, 23, i === 1 ? 'nut' : 'heart', 2.2)
    }
    for (let i = 0; i < 22; i++) {
      go(any(), any(), 16 + Math.random() * 30, 26.5 + i * 0.19, i % 3 !== 0 ? 'peony' : 'crackle', 1.6)
    }
    for (let i = 0; i < 5; i++) {
      go(i / 2 - 1, 0, 40 + (i % 2) * 8, 31.6 + Math.abs(i - 2) * 0.12, 'willow', 3)
    }
  }
  private open({ x, y, z, kind, big }: { x: number; y: number; z: number; kind: Kind; big: number }) {
    // The same shell, only larger: further apart, faster and thicker.
    const grow = <O extends NonNullable<Parameters<Motes['burst']>[5]>>(o: O): O => ({
      ...o,
      size: (o.size ?? 1) * (0.5 + big * 0.5),
      wide: (o.wide ?? 1) * big,
      v: o.v && [o.v[0] * big, o.v[1] * big, o.v[2] * big],
    })
    const m = {
      u: this.m.u,
      burst: (
        k: Parameters<Motes['burst']>[0],
        x: number,
        y: number,
        z: number,
        n: number,
        o: Parameters<Motes['burst']>[5] = {},
      ) => this.m.burst(k, x, y, z, n, grow(o)),
      train: (
        k: Parameters<Motes['burst']>[0],
        x: number,
        y: number,
        z: number,
        n: number,
        o: Parameters<Motes['train']>[5],
      ) => this.m.train(k, x, y, z, n, grow(o)),
    }
    const [a, b] = [pick(HUES), pick(HUES)]
    const o = { floor: -9999, tint: a }
    m.burst('bang', x, y, z, 1, {
      size: 1 / (0.5 + big * 0.5),
      tint: kind === 'willow' || kind === 'palm' ? '#ffcf8a' : a,
    })
    this.m.light(
      x,
      y,
      z,
      kind === 'willow' || kind === 'palm' ? '#ffb765' : kind === 'heart' ? '#ff4d74' : a,
      0.15 + 1.25 * m.u.uNight.value * (0.6 + 0.4 * big),
      46 + 14 * big,
      kind === 'willow' ? 2.4 : 1.7,
    )
    m.burst('haze', x, y, z, 7, { after: 0.25 })
    // Where it is drawn as a picture it hangs upright and turned to nobody in particular.
    const way = Math.random() * TAU
    const draw = (u: number, w: number, speed: number, tint: string) =>
      m.burst('shape', x, y, z, 1, {
        v: [Math.cos(way) * u * speed, Math.sin(way) * u * speed, w * speed],
        tint,
        floor: -9999,
      })
    if (kind === 'peony') {
      m.burst('peony', x, y, z, 110, o)
      m.burst('peony', x, y, z, 46, { ...o, tint: b, wide: 0.55 })
    }
    if (kind === 'double') {
      m.burst('peony', x, y, z, 80, { ...o, wide: 0.7 })
      m.burst('peony', x, y, z, 90, { ...o, tint: b, after: 0.32, wide: 1.1 })
      this.shells.push({ t: 0.32, x, y, z, kind: 'crackle', big })
    }
    if (kind === 'willow') {
      for (let i = 0; i < 62; i++) {
        m.train('willow', x, y, z, 3, { floor: -9999, lag: 0.17 })
      }
    }
    if (kind === 'palm') {
      for (let i = 0; i < 13; i++) {
        const q = (i / 13) * TAU
        m.train('willow', x, y, z, 11, {
          floor: -9999,
          lag: 0.07,
          size: 1.9,
          wide: 0.12,
          v: [Math.cos(q) * 10, Math.sin(q) * 10, 5 + Math.random() * 4],
          tint: a,
        })
      }
    }
    if (kind === 'crackle') {
      m.burst('peony', x, y, z, 60, { ...o, wide: 0.8, tint: '#ffe2a0' })
      m.burst('crackle', x, y, z - 1, 80, { after: 0.85, over: 1.1 })
    }
    if (kind === 'ring') {
      const tip = Math.random() * 0.9
      for (let i = 0; i < 64; i++) {
        const q = (i / 64) * TAU
        const [u, w] = [Math.cos(q), Math.sin(q)]
        m.burst('shape', x, y, z, 1, {
          floor: -9999,
          tint: b,
          v: [u * 19, w * 19 * Math.cos(tip), w * 19 * Math.sin(tip)],
        })
      }
      m.burst('peony', x, y, z, 60, { ...o, wide: 0.5 })
    }
    if (kind === 'heart') {
      for (let i = 0; i < 84; i++) {
        const q = (i / 84) * TAU
        draw(
          (16 * Math.sin(q) ** 3) / 16,
          (13 * Math.cos(q) - 5 * Math.cos(2 * q) - 2 * Math.cos(3 * q) - Math.cos(4 * q)) / 16 + 0.1,
          17,
          '#ff4d74',
        )
      }
    }
    if (kind === 'nut') {
      for (let i = 0; i < 90; i++) {
        const q = (i / 90) * TAU
        const r = Math.cos(Math.PI / 6) / Math.cos(((q + Math.PI / 6) % (Math.PI / 3)) - Math.PI / 6)
        draw(Math.cos(q) * r, Math.sin(q) * r, 19, '#ffc45a')
      }
      for (let i = 0; i < 44; i++) {
        const q = (i / 44) * TAU
        draw(Math.cos(q) * 0.52, Math.sin(q) * 0.52, 19, '#bfe6ff')
      }
    }
  }

  // ---------------------------------------------------------------- one tool, very big
  /** While it cuts, at the foot of it. `r`: how thick it is. */
  cut(x: number, y: number, z: number, r: number, first: boolean) {
    const { m } = this
    if (first) {
      this.ring('roll', x, y, z + 0.4, 46, r, 11, 1.2)
      m.burst('billow', x, y, z + 1, 16)
    }
    // It turns to the left, and everything leaves along the edge.
    const off = (kind: Parameters<Motes['burst']>[0], n: number, speed: number, up: number, size = 1) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU
        const [c, s] = [Math.cos(a), Math.sin(a)]
        const v = speed * (0.4 + Math.random() * 0.8)
        m.burst(kind, x + c * r * 0.95, y + s * r * 0.95, z + Math.random() * 1.4, 1, {
          v: [(-s * 0.9 + c * 0.45) * v, (c * 0.9 + s * 0.45) * v, up * (0.4 + Math.random() * 0.8)],
          wide: 0.35,
          floor: z,
          size,
        })
      }
    }
    off('hot', this.some(130), 11, 15)
    off('shower', this.some(210), 15, 11)
    off('bead', this.some(120), 9, 8)
    off('jet', this.some(46), 6, 5)
    if (this.some(13) !== 0) {
      this.ring('billow', x, y, z + 0.5, 1, r + 0.5, 3, 2)
    }
  }
  /** Something has come down flat. `r`: how wide it is. */
  thud(x: number, y: number, z: number, r: number) {
    this.ring('roll', x, y, z + 0.5, 54, r * 0.7, 9 + r * 0.6, 1)
    this.ring('roll', x, y, z + 0.4, 26, r * 0.4, 15 + r * 0.5, 0.4, { size: 0.7, after: 0.05 })
    this.m.burst('billow', x, y, z + 1, 14, { wide: 0.8 })
    this.m.burst('grit', x, y, z + 0.4, 50, { size: 6, wide: 9, floor: z })
  }
  /** `at`: a wet place now and then. */
  flood(at: () => [number, number, number] | null, rising: number) {
    const { m } = this
    for (let i = this.some(40 + 60 * rising); i > 0; i--) {
      const p = at()
      if (p) {
        m.burst('foam', ...p, 1, { size: 0.7 + Math.random() * 0.8 })
      }
    }
    for (let i = this.some(26); i > 0; i--) {
      const p = at()
      if (p) {
        m.burst('suds', ...p, 2)
      }
    }
    for (let i = this.some(16 * rising); i > 0; i--) {
      const p = at()
      if (p) {
        m.burst('mist', ...p, 2, { size: 0.9 })
        m.burst('bead', ...p, 9, { wide: 0.7, floor: p[2] - 0.2 })
      }
    }
  }
  aroma(x: number, y: number, z: number) {
    this.m.burst('aroma', x, y, z, this.some(5))
  }
  /** Touched, and found good or not. */
  verdict(x: number, y: number, z: number, good: boolean) {
    const { m } = this
    m.burst('gleam', x, y, z + 0.3, good ? 16 : 8, { tint: good ? '#b8ffd2' : '#ff8a7a' })
    if (good) {
      m.burst('pass', x, y, z + 0.8, 5, { wide: 4 })
      m.burst('confetti', x, y, z + 0.5, 46, { tint: '#7ce0a8', size: 1.6, floor: z - 1 })
      m.burst('confetti', x, y, z + 0.5, 30, { size: 1.6, floor: z - 1 })
    } else {
      this.ring('dust', x, y, z, 18, 0.4, 3, 0.4, { size: 2.4 })
    }
  }
  beam(x: number, y: number, z: number, high: number, wide: number) {
    this.m.burst('mote', x, y, z + 0.1, this.some(26 + wide * 9), {
      wide: wide * 0.85,
      size: Math.sqrt(wide),
      v: [0, 0, high * 0.16],
    })
    if (this.some(6) !== 0) {
      this.ring('dust', x, y, z + 0.05, 2, wide * 0.8, 1, 0.3, { size: 1.6 })
    }
  }
  /** Under a rocket. `pad`: the ground there. */
  lift(p: Vector3, pad: number, x: number, y: number) {
    const { m } = this
    const high = p.z - pad
    for (let i = this.some(110); i > 0; i--) {
      m.burst('flame', p.x, p.y, p.z - Math.random() * 0.4, 1, { v: [0, 0, -7 - Math.random() * 5] })
    }
    m.burst('shower', p.x, p.y, p.z - 0.4, this.some(70), { v: [0, 0, -9], wide: 0.25, floor: pad, size: 0.6 })
    if (high < 13) {
      for (let i = this.some(44 * (1 - high / 15)); i > 0; i--) {
        this.ring('pad', x, y, pad + 0.4, 1, 1 + Math.random() * 1.4, 7.5, 1.4)
      }
    }
    m.burst('trail', p.x, p.y, p.z - 1.2, this.some(Math.min(60, 24 + high)), {
      v: [0, 0, -2.5],
      size: Math.min(1.5, 0.75 + high / 60),
    })
    m.lamp(p.x, p.y, p.z - 2, '#ffb060', (1.2 + 5 * m.u.uNight.value) * (0.9 + Math.random() * 0.2), 55)
  }

  // ---------------------------------------------------------------- small joys
  /** A ring out of a chimney. */
  puffRing(x: number, y: number, z: number, size = 1) {
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * TAU
      this.m.burst('ring', x + Math.cos(a) * 0.3 * size, y + Math.sin(a) * 0.3 * size, z, 1, {
        v: [Math.cos(a) * 0.42 * size, Math.sin(a) * 0.42 * size, 1.9 * size],
        size,
      })
    }
  }
  balloons(x: number, y: number, z: number, n: number) {
    for (let i = 0; i < n; i++) {
      this.m.burst('balloon', x, y, z, 1, {
        tint: pick(['#ef4e4e', '#f7b733', '#3fa7e0', '#58c26b', '#b56be0', '#ff86b0']),
        after: i * 0.12 * Math.random(),
      })
    }
  }
  confetti(x: number, y: number, z: number, n: number, size = 1, floor = z - 0.6) {
    for (const tint of ['#ff5d6c', '#ffc93c', '#3fc1f0', '#6ddf7b', '#c27bff', '#ffffff']) {
      this.m.burst('confetti', x, y, z, Math.ceil(n / 7), { tint, size, floor })
    }
    for (const tint of ['#ffcf4a', '#ff7bb0']) {
      this.m.burst('streamer', x, y, z, Math.ceil(n / 24), { tint, size })
    }
  }

  update(dt: number) {
    this.dt = dt
    if (this.shells.length === 0) {
      return
    }
    const now: typeof this.shells = []
    this.shells = this.shells.filter((s) => (s.t -= dt) > 0 || (now.push(s), false))
    for (const s of now) {
      this.open(s)
      this.onPop()
    }
  }
}
