import { must } from '../../../../core/must'
import { audio } from '../../../../core/sound'
import type { Kind } from './rides'

/*
 * Engines, one bang at a time: every cylinder fires a little differently, rings in its exhaust and hisses. Two such loops, a slow one and a fast one, are played faster and slower;
 * so the bangs come quicker with the revs, and the exhaust stays as long as it is.
 */
interface Make {
  /** Bangs a second at rest and at the top. */
  idle: number
  top: number
  gears: number
  /** What each cylinder makes of it. */
  cyl: Array<number>
  /** How unevenly they come. */
  limp: number
  /** The exhaust, in Hz, and how long it rings, in seconds. */
  pipe: Array<[hz: number, sec: number, vol: number]>
  hiss: number
  /** What gets out: Hz at rest and at the top. */
  open: [number, number]
  vol: number
}
const FOUR = [1, 0.82, 0.93, 0.78]
const CAR: Make = {
  idle: 27,
  top: 128,
  gears: 4,
  cyl: FOUR,
  limp: 0.02,
  pipe: [
    [88, 0.009, 0.45],
    [236, 0.007, 0.75],
    [520, 0.004, 0.8],
  ],
  hiss: 0.16,
  open: [620, 1900],
  vol: 0.9,
}
const DIESEL: Make = {
  idle: 24,
  top: 92,
  gears: 4,
  cyl: [1, 0.74, 0.95, 0.68, 0.9, 0.8],
  limp: 0.03,
  pipe: [
    [62, 0.012, 0.45],
    [155, 0.01, 0.7],
    [410, 0.005, 0.9],
    [980, 0.002, 0.5],
  ],
  hiss: 0.24,
  open: [600, 1500],
  vol: 1,
}
const MAKES: Partial<Record<Kind, Make>> = {
  van: { ...DIESEL, idle: 26, top: 112, cyl: FOUR, vol: 0.9 },
  sport: {
    idle: 38,
    top: 235,
    gears: 4,
    cyl: [1, 0.72, 0.9, 0.8, 0.95, 0.7],
    limp: 0.015,
    pipe: [
      [104, 0.01, 0.6],
      [290, 0.009, 1.06],
      [690, 0.004, 0.7],
    ],
    hiss: 0.14,
    open: [700, 2500],
    vol: 1,
  },
  bus: DIESEL,
  lorry: { ...DIESEL, idle: 22, top: 84, vol: 1.1 },
  ambulance: { ...DIESEL, idle: 26, top: 118, cyl: FOUR, vol: 0.9 },
  tuk: {
    idle: 20,
    top: 92,
    gears: 3,
    cyl: [1, 0.94, 0.7],
    limp: 0.05,
    pipe: [
      [132, 0.006, 0.6],
      [330, 0.006, 0.88],
      [760, 0.003, 0.6],
    ],
    hiss: 0.25,
    open: [700, 1700],
    vol: 0.8,
  },
  digger: { ...DIESEL, idle: 21, top: 58, gears: 1, limp: 0.045, hiss: 0.3, vol: 1.1 },
  snow: {
    idle: 36,
    top: 190,
    gears: 1,
    cyl: [1, 0.86],
    limp: 0.03,
    pipe: [
      [150, 0.007, 0.6],
      [370, 0.006, 1.2],
      [820, 0.003, 0.8],
    ],
    hiss: 0.22,
    open: [560, 1700],
    vol: 0.85,
  },
  boat: {
    idle: 26,
    top: 122,
    gears: 1,
    cyl: [1, 0.66, 0.92, 0.72, 0.84, 0.97, 0.6, 0.88],
    limp: 0.03,
    pipe: [
      [74, 0.012, 0.45],
      [190, 0.008, 0.75],
      [450, 0.005, 0.9],
    ],
    hiss: 0.34,
    open: [560, 1600],
    vol: 1,
  },
  train: {
    idle: 17,
    top: 48,
    gears: 1,
    cyl: [1, 0.9, 0.96, 0.84],
    limp: 0.02,
    pipe: [
      [58, 0.014, 0.45],
      [140, 0.012, 0.7],
      [330, 0.007, 0.9],
      [700, 0.003, 0.5],
    ],
    hiss: 0.4,
    open: [480, 1200],
    vol: 1.1,
  },
  // The blades, not the turbine.
  heli: {
    idle: 9,
    top: 13.5,
    gears: 1,
    cyl: [1, 0.88],
    limp: 0.01,
    pipe: [
      [64, 0.02, 0.6],
      [150, 0.016, 0.9],
      [310, 0.012, 0.9],
    ],
    hiss: 1.1,
    open: [600, 1100],
    vol: 1.2,
  },
}
const made = new Map<string, AudioBuffer>()
/** A second or two of bangs, `f` of them a second, that ends where it begins. */
const loop = (m: Make, f: number) => {
  const key = JSON.stringify([m, f])
  let b = made.get(key)
  if (b) {
    return b
  }
  const { ctx } = audio()
  const sr = ctx.sampleRate
  const bangs = m.cyl.length * Math.ceil((f * 1.3) / m.cyl.length)
  const n = Math.round((bangs / f) * sr)
  b = ctx.createBuffer(1, n, sr)
  const d = b.getChannelData(0)
  for (let q = 0; q < bangs; q++) {
    const at = Math.round(((q + (Math.random() - 0.5) * 2 * m.limp + bangs) / f) * sr) % n
    const v = m.cyl[q % m.cyl.length]! * (0.92 + Math.random() * 0.16)
    for (const [hz, sec, a] of m.pipe) {
      const w = (2 * Math.PI * hz * (0.99 + Math.random() * 0.02)) / sr
      for (let i = 0; i < sec * 6 * sr; i++) {
        d[(at + i) % n]! += Math.sin(w * i) * a * v * Math.exp(-i / (sec * sr)) * Math.min(1, i / (0.0006 * sr))
      }
    }
    let y = 0
    const long = m.hiss > 1 ? 0.045 : 0.007
    for (let i = 0; i < long * 5 * sr; i++) {
      y += (Math.random() * 2 - 1 - y) * 0.3
      d[(at + i) % n]! += y * m.hiss * v * Math.exp(-i / (long * sr)) * Math.min(1, i / (0.001 * sr))
    }
  }
  let [mean, s] = [0, 0]
  for (const x of d) {
    mean += x / n
  }
  for (let i = 0; i < n; i++) {
    d[i]! -= mean
    s += d[i]! ** 2
  }
  const k = 0.2 / Math.sqrt(s / n)
  // Bangs, not cracks.
  for (let i = 0; i < n; i++) {
    d[i] = 0.6 * Math.tanh((d[i]! * k) / 0.6)
  }
  made.set(key, b)
  return b
}
/** Rubber or wood on the road, for what has no engine. */
const roll = () => {
  let b = made.get('roll')
  if (b) {
    return b
  }
  const { ctx } = audio()
  const n = ctx.sampleRate * 3
  b = ctx.createBuffer(1, n, ctx.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < n; i++) {
    d[i] = Math.random() * 2 - 1
  }
  made.set('roll', b)
  return b
}

export class Engine {
  private readonly g: GainNode
  private readonly f: BiquadFilterNode
  private readonly s: Array<{ s: AudioBufferSourceNode; g: GainNode; f: number }> = []
  private readonly m: Make | null
  private rev = 0
  private t = 0
  readonly kind: Kind | 'cart'
  constructor(kind: Kind | 'cart') {
    this.kind = kind
    const { ctx, out } = audio()
    this.m = kind === 'bike' || kind === 'cart' ? null : (MAKES[kind] ?? CAR)
    this.g = ctx.createGain()
    this.g.gain.value = 0
    this.f = ctx.createBiquadFilter()
    this.f.type = this.m ? 'lowpass' : 'bandpass'
    this.f.Q.value = this.m ? 0.6 : 0.7
    this.f.frequency.value = 300
    this.f.connect(this.g).connect(out)
    const { m } = this
    for (const f of m ? [m.idle * 1.25, m.top * 0.8] : [1]) {
      const s = ctx.createBufferSource()
      const g = ctx.createGain()
      s.buffer = m ? loop(m, f) : roll()
      s.loop = true
      g.gain.value = m ? 0 : 1
      s.connect(g).connect(this.f)
      s.start(0, Math.random() * s.buffer.duration)
      this.s.push({ s, g, f })
    }
  }
  /** `v` 0 to 1, `push` how hard. */
  set(v: number, push: number, air: boolean) {
    const { ctx } = audio()
    const t = ctx.currentTime
    const { m } = this
    let vol: number
    if (!m) {
      this.f.frequency.setTargetAtTime(this.kind === 'cart' ? 190 + v * 160 : 520 + v * 780, t, 0.08)
      vol = air ? 0 : Math.min(1, v) * (this.kind === 'cart' ? 0.075 : 0.034)
    } else {
      // Each gear from low to high.
      const q = Math.min(0.999, v) * m.gears
      const want =
        m.gears === 1
          ? 0.04 + Math.min(1, v) * 0.96
          : v < 0.02
            ? 0.03 * push
            : 0.12 + (q % 1) * 0.6 + Math.floor(q) * 0.08
      // A crankshaft has some weight.
      this.rev +=
        (Math.min(1.1, want * (air ? 1.2 : 1) + push * 0.04) - this.rev) *
        (1 - Math.exp(-Math.min(0.1, t - this.t) * 10))
      this.t = t
      const f = m.idle + (m.top - m.idle) * this.rev
      const [a, b] = [must(this.s[0], 'engine layer'), must(this.s[1], 'engine layer')]
      const k = Math.min(1, Math.max(0, Math.log(f / a.f) / Math.log(b.f / a.f)))
      for (const x of this.s) {
        x.s.playbackRate.setTargetAtTime(f / x.f, t, 0.03)
      }
      a.g.gain.setTargetAtTime(Math.cos((k * Math.PI) / 2), t, 0.05)
      b.g.gain.setTargetAtTime(Math.sin((k * Math.PI) / 2), t, 0.05)
      this.f.frequency.setTargetAtTime((m.open[0] + (m.open[1] - m.open[0]) * this.rev) * (0.75 + push * 0.4), t, 0.07)
      vol = m.vol * (0.1 + push * 0.08 + Math.min(1, v) * 0.07)
    }
    // A game that stands still has nothing running.
    this.g.gain.cancelScheduledValues(t)
    this.g.gain.setTargetAtTime(vol, t, 0.08)
    this.g.gain.setTargetAtTime(0, t + 0.6, 0.12)
  }
  stop() {
    const { ctx } = audio()
    this.g.gain.cancelScheduledValues(ctx.currentTime)
    this.g.gain.setTargetAtTime(0, ctx.currentTime, 0.06)
    for (const { s } of this.s) {
      s.stop(ctx.currentTime + 0.5)
    }
    this.s[0]!.s.onended = () => {
      this.f.disconnect()
      this.g.disconnect()
    }
  }
}
