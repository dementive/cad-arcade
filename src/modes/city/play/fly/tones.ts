import { must } from '../../../../core/must'
import { audio } from '../../../../core/sound'

/* All that is heard while you fly, made here. Everything goes through one gain, so that leaving is silence. */
let hiss: AudioBuffer | null = null
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36]
const note = (n: number, base = 392) => base * 2 ** (SCALE[Math.min(SCALE.length - 1, Math.max(0, n))]! / 12)

interface Voice {
  gain: GainNode
  filter: BiquadFilterNode
  source: AudioScheduledSourceNode
  osc?: OscillatorNode
}

export class Tones {
  private readonly out: GainNode
  private readonly ctx: AudioContext
  private readonly on: Array<Voice> = []
  private wind?: Voice
  private rush?: Voice
  private motor?: { a: Voice; b: Voice; air: Voice; beat: OscillatorNode; depth: GainNode }
  private gunAt = 0
  constructor() {
    const { ctx, out } = audio()
    this.ctx = ctx
    this.out = ctx.createGain()
    this.out.gain.value = 0.9
    this.out.connect(out)
    if (!hiss) {
      hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const d = hiss.getChannelData(0)
      for (let i = 0; i < d.length; i++) {
        d[i] = Math.random() * 2 - 1
      }
    }
  }
  private noise(type: BiquadFilterType, f: number, q = 0.8): Voice {
    const { ctx } = this
    const source = ctx.createBufferSource()
    source.buffer = hiss
    source.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.frequency.value = f
    filter.Q.value = q
    const gain = ctx.createGain()
    gain.gain.value = 0
    source.connect(filter).connect(gain).connect(this.out)
    source.start(0, Math.random() * 2)
    const v = { gain, filter, source }
    this.on.push(v)
    return v
  }
  private hum(type: OscillatorType, f: number, cut: number, to: AudioNode = this.out): Voice {
    const { ctx } = this
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.value = f
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = cut
    const gain = ctx.createGain()
    gain.gain.value = 0
    osc.connect(filter).connect(gain).connect(to)
    osc.start()
    const v = { gain, filter, source: osc, osc }
    this.on.push(v)
    return v
  }
  private to(p: AudioParam, v: number, t = 0.08) {
    p.setTargetAtTime(v, this.ctx.currentTime, t)
  }

  /** Air going by. `speed` 0 to 1 and more, `close` 0 to 1 how near a wall is. */
  air(speed: number, close: number, paper = false) {
    this.wind ??= this.noise('bandpass', 500, 0.7)
    this.rush ??= this.noise('bandpass', 1800, 1.2)
    this.to(this.wind.gain.gain, (paper ? 0.055 : 0.05) * speed ** 1.6 + (paper ? 0.012 : 0))
    this.to(this.wind.filter.frequency, 320 + 900 * speed)
    this.to(this.rush.gain.gain, (0.02 + 0.13 * close) * speed ** 1.3 * (close > 0.02 ? 1 : 0.4), 0.05)
    this.to(this.rush.filter.frequency, 1100 + 2100 * close + 900 * speed)
  }
  /** The engine. `power` 0 to 1, `kind`: how many cylinders it sounds like, or a jet. */
  engine(power: number, strain: number, kind: 'light' | 'heavy' | 'jet', volume = 1) {
    if (!this.motor) {
      const a = this.hum('sawtooth', 80, 700)
      const b = this.hum('square', 40, 420)
      const air = this.noise('lowpass', 900)
      const beat = this.ctx.createOscillator()
      const depth = this.ctx.createGain()
      beat.frequency.value = 26
      depth.gain.value = 0
      beat.connect(depth).connect(a.gain.gain)
      beat.start()
      this.motor = { a, b, air, beat, depth }
    }
    const { a, b, air, beat, depth } = this.motor
    const jet = kind === 'jet'
    const f = (kind === 'heavy' ? 58 : 78) * (0.82 + 0.75 * power) * (1 - strain * 0.12)
    this.to(must(a.osc, 'osc').frequency, jet ? 210 + 260 * power : f)
    this.to(must(b.osc, 'osc').frequency, jet ? 105 + 60 * power : f / 2)
    this.to(a.filter.frequency, jet ? 900 : 380 + 900 * power)
    this.to(a.gain.gain, (jet ? 0.008 : 0.034 + 0.03 * power) * volume)
    this.to(b.gain.gain, (jet ? 0.004 : 0.03) * volume)
    this.to(depth.gain, jet ? 0 : 0.016 * volume)
    this.to(beat.frequency, 20 + 26 * power)
    this.to(air.gain.gain, (jet ? 0.06 + 0.16 * power * power : 0.012 + 0.03 * power) * volume)
    this.to(air.filter.frequency, jet ? 500 + 1500 * power : 700)
  }
  /** Everything that hums stops humming. */
  hush() {
    for (const v of this.on) {
      this.to(v.gain.gain, 0, 0.12)
    }
    if (this.motor) {
      this.to(this.motor.depth.gain, 0, 0.1)
    }
  }

  private tone(f: number, at: number, len: number, vol: number, type: OscillatorType = 'sine', to = f) {
    if (vol < 0.0005) {
      return
    }
    const { ctx } = this
    const [o, g] = [ctx.createOscillator(), ctx.createGain()]
    const t = ctx.currentTime + at
    o.type = type
    o.frequency.setValueAtTime(f, t)
    o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + len)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.012, len / 4))
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    o.connect(g).connect(this.out)
    o.start(t)
    o.stop(t + len + 0.05)
  }
  private burst(type: BiquadFilterType, f: number, at: number, len: number, vol: number, to = f, q = 0.8) {
    if (vol < 0.0005) {
      return
    }
    const { ctx } = this
    const s = ctx.createBufferSource()
    s.buffer = hiss
    const [l, g] = [ctx.createBiquadFilter(), ctx.createGain()]
    const t = ctx.currentTime + at
    l.type = type
    l.Q.value = q
    l.frequency.setValueAtTime(f, t)
    l.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, len / 5))
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    s.connect(l).connect(g).connect(this.out)
    s.start(t, Math.random() * 1.5, len + 0.1)
  }
  /** One after the other up the scale. */
  star(n: number) {
    const f = note(n % 16, 523)
    this.tone(f, 0, 0.32, 0.075, 'triangle')
    this.tone(f * 2, 0.01, 0.2, 0.03, 'sine')
  }
  coin() {
    this.tone(988, 0, 0.09, 0.06, 'square')
    this.tone(1319, 0.08, 0.28, 0.06, 'square')
  }
  /** Slipping through something. `tight` 0 to 1. */
  slip(tight: number) {
    this.burst('bandpass', 500, 0, 0.42, 0.2 + 0.25 * tight, 3200, 1.4)
    this.tone(note(4 + Math.round(tight * 5)), 0.1, 0.35, 0.06, 'triangle')
    this.tone(note(7 + Math.round(tight * 5)), 0.2, 0.5, 0.06, 'triangle')
  }
  fanfare(big = false) {
    for (const [i, n] of (big ? [0, 2, 3, 5, 7, 8, 10] : [2, 3, 5]).entries()) {
      this.tone(note(n, 330), i * 0.1, big ? 0.7 : 0.4, 0.06, 'sawtooth')
      this.tone(note(n, 330) * 1.5, i * 0.1, 0.5, 0.035, 'triangle')
    }
  }
  sad() {
    for (const [i, f] of [392, 370, 349, 262].entries()) {
      this.tone(f, i * 0.16, 0.3, 0.05, 'triangle', f * 0.97)
    }
  }
  throwIt(power: number) {
    this.burst('bandpass', 500, 0, 0.35, 0.16 + 0.2 * power, 2400, 1)
  }
  charge(k: number) {
    this.burst('highpass', 3000 + 2000 * k, 0, 0.05, 0.03)
  }
  rustle(vol = 0.05) {
    this.burst('highpass', 3600, 0, 0.09, vol, 5200)
  }
  crumple() {
    for (let i = 0; i < 7; i++) {
      this.burst('highpass', 1800 + Math.random() * 3000, i * 0.045 + Math.random() * 0.03, 0.06, 0.16 * (1 - i * 0.1))
    }
  }
  land() {
    this.burst('lowpass', 420, 0, 0.16, 0.2, 120)
    this.burst('highpass', 3000, 0.02, 0.24, 0.06, 1500)
  }
  splash() {
    this.burst('bandpass', 900, 0, 0.5, 0.25, 300)
    this.burst('highpass', 3000, 0.05, 0.4, 0.1, 5000)
  }
  lift() {
    this.burst('bandpass', 300, 0, 0.8, 0.09, 1300, 0.9)
  }
  snap() {
    this.burst('highpass', 4200, 0, 0.03, 0.3)
    this.burst('bandpass', 2400, 0.06, 0.05, 0.22)
    this.tone(2100, 0.0, 0.03, 0.03, 'square')
  }
  stamp() {
    this.tone(110, 0, 0.18, 0.4, 'sine', 46)
    this.burst('lowpass', 900, 0, 0.1, 0.3, 200)
  }
  gun(heavy = false) {
    const t = this.ctx.currentTime
    if (t < this.gunAt) {
      return
    }
    this.gunAt = t + 0.03
    this.burst('bandpass', heavy ? 700 : 1300, 0, 0.07, heavy ? 0.2 : 0.13, heavy ? 240 : 420)
    this.tone(heavy ? 150 : 230, 0, 0.055, 0.07, 'square', 70)
  }
  /** Far away, or near. */
  tick(vol = 1) {
    this.tone(1700 + Math.random() * 500, 0, 0.045, 0.05 * vol, 'square', 900)
  }
  clank(vol = 1) {
    this.tone(420 + Math.random() * 120, 0, 0.16, 0.08 * vol, 'triangle', 260)
    this.burst('bandpass', 2600, 0, 0.09, 0.16 * vol, 900)
  }
  scrape(vol: number) {
    this.burst('bandpass', 2300 + Math.random() * 900, 0, 0.09, 0.12 * vol, 1500, 2)
  }
  boom(vol = 1) {
    this.tone(110, 0, 0.7, 0.45 * vol, 'sine', 28)
    this.burst('lowpass', 1500, 0, 0.75, 0.42 * vol, 90)
    this.burst('bandpass', 700, 0.04, 0.4, 0.14 * vol, 200)
  }
  whizz(vol = 1) {
    this.burst('bandpass', 2600, 0, 0.24, 0.12 * vol, 700, 3)
  }
  boost() {
    this.burst('bandpass', 300, 0, 0.7, 0.24, 1800, 0.7)
    this.tone(90, 0, 0.5, 0.1, 'sawtooth', 190)
  }
  rocket() {
    this.burst('bandpass', 700, 0, 0.8, 0.26, 2600, 0.8)
    this.tone(160, 0, 0.4, 0.08, 'sawtooth', 420)
  }
  zap() {
    for (let i = 0; i < 6; i++) {
      this.tone(900 + Math.random() * 2400, i * 0.035, 0.05, 0.07, 'sawtooth', 300 + Math.random() * 900)
    }
  }
  magnet(on: boolean) {
    this.tone(on ? 130 : 190, 0, 0.3, 0.14, 'sawtooth', on ? 200 : 90)
  }
  beep(n = 0) {
    this.tone(n !== 0 ? 1320 : 880, 0, n !== 0 ? 0.4 : 0.13, 0.08, 'square')
  }
  alarm() {
    this.tone(520, 0, 0.22, 0.06, 'sawtooth', 700)
    this.tone(520, 0.3, 0.22, 0.06, 'sawtooth', 700)
  }
  cheer(vol = 1) {
    for (let i = 0; i < 5; i++) {
      this.burst('bandpass', 900 + Math.random() * 900, i * 0.07, 0.7, 0.05 * vol, 1200 + Math.random() * 700, 2.2)
    }
  }
  click() {
    this.tone(660, 0, 0.05, 0.05, 'square', 880)
  }
  no() {
    this.tone(200, 0, 0.12, 0.06, 'square', 150)
  }
  end() {
    this.to(this.out.gain, 0, 0.1)
    const { on, motor } = this
    setTimeout(() => {
      for (const v of on) {
        v.source.stop()
      }
      motor?.beat.stop()
      this.out.disconnect()
    }, 600)
  }
}
