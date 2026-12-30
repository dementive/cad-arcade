/** The sound of the city from where you stand: traffic, birds, crickets and weather, made with the Web Audio API. */
import { audio } from '../../../core/sound'
import { beep } from './horns'
import type { Steps } from '../plan/pace'
import type { Air } from '../sky/weather'

/** Two seconds of hiss, once for everybody who needs some. */
let hiss: AudioBuffer | null = null
const voice = (frequency: number, type: BiquadFilterType) => {
  const { ctx, out } = audio()
  if (!hiss) {
    hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    hiss.copyToChannel(
      Float32Array.from({ length: hiss.length }, () => Math.random() * 2 - 1),
      0,
    )
  }
  const source = ctx.createBufferSource()
  source.buffer = hiss
  source.loop = true
  const filter = ctx.createBiquadFilter()
  filter.type = type
  filter.frequency.value = frequency
  const gain = ctx.createGain()
  gain.gain.value = 0
  source.connect(filter).connect(gain).connect(out)
  // Each starts somewhere else in it, so no two of them say the same thing at once.
  source.start(0, Math.random() * 2)
  return { gain: gain.gain, filter: filter.frequency, stop: () => source.stop() }
}

const tone = (f: number, at: number, len: number, vol: number, type: OscillatorType = 'sine', to = f) => {
  const { ctx, out } = audio()
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  const t = ctx.currentTime + at
  o.type = type
  o.frequency.setValueAtTime(f, t)
  o.frequency.exponentialRampToValueAtTime(to, t + len)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, len / 3))
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.connect(g).connect(out)
  o.start(t)
  o.stop(t + len + 0.05)
}

/** The city from where you stand: traffic, birds, crickets, weather. */
export class Ambience {
  private hum!: ReturnType<typeof voice>
  private air!: ReturnType<typeof voice>
  private rain!: ReturnType<typeof voice>
  private roar!: ReturnType<typeof voice>
  private wind!: ReturnType<typeof voice>
  private drum!: ReturnType<typeof voice>
  private ready = false
  private gust = 0
  private horn = 6
  private tick = 0
  private next = 1
  roarLevel = 0
  /** No traffic here. */
  calm = false
  /** `close` is 1 at street level and 0 from far away. */
  update(dt: number, close: number, night: number, air: Air) {
    const ease = (p: AudioParam, v: number) => void (p.value += (v - p.value) * Math.min(1, dt * 3))
    ease(this.air.gain, 0.012 + 0.02 * (1 - close))
    // Rain hisses from far away and drums on the roofs from near by. Snow takes the sound away.
    const { rain, snow, hail, wind, dust, chips, fog } = air
    const hush = 1 - 0.45 * Math.min(1, snow + fog * 0.6)
    ease(this.hum.gain, this.calm ? 0 : (0.05 + 0.2 * close * (1 - night * 0.45)) * hush)
    ease(this.rain.gain, rain * 0.05 + dust * 0.018)
    ease(this.drum.gain, (rain * 0.035 + hail * 0.08) * (0.3 + 0.7 * close))
    // The wind sings higher as it blows harder, and never on one note.
    this.gust += dt * (0.5 + wind * 1.4)
    const sing = 0.6 + 0.4 * Math.sin(this.gust * 1.3) * Math.sin(this.gust * 0.47 + 1)
    ease(this.wind.gain, Math.max(0, wind - 0.18) ** 1.4 * 0.3 * sing)
    this.wind.filter.value = 260 + 520 * wind * sing
    this.horn -= dt
    if (fog > 0.5 && this.horn < 0) {
      this.horn = 17 + Math.random() * 14
      beep('boat', { rate: 0.55, vol: 0.13, sec: 2.2 })
    }
    this.tick -= dt
    if (this.tick < 0 && hail + chips > 0.1) {
      this.tick = 0.03 + Math.random() * (0.16 / (hail + chips))
      // Ice knocks; aluminum rings.
      if (hail > chips) {
        tone(900 + Math.random() * 1500, 0, 0.03, 0.02 * hail * (0.3 + close), 'triangle', 500)
      } else {
        tone(3200 + Math.random() * 3800, 0, 0.12 + Math.random() * 0.2, 0.007 * chips * (0.4 + close), 'sine')
      }
    }
    ease(this.roar.gain, this.roarLevel)
    this.next -= dt
    if (this.next > 0) {
      return
    }
    // Birds and crickets sit it out.
    if (rain + snow + hail + dust + chips > 0.25 || wind > 0.7) {
      this.next = 1 + Math.random()
    } else if (night < 0.5) {
      const n = 2 + Math.floor(Math.random() * 4)
      const f = 2300 + Math.random() * 1900
      for (let i = 0; i < n; i++) {
        tone(
          f * (1 + Math.random() * 0.12),
          i * 0.11,
          0.08,
          0.012 + 0.02 * close,
          'sine',
          f * (1.15 + Math.random() * 0.3),
        )
      }
      this.next = 0.7 + Math.random() * 2.6
      if (!this.calm && Math.random() < 0.12 * close) {
        this.honk()
      }
    } else {
      for (let i = 0; i < 4; i++) {
        tone(4300 + Math.random() * 60, i * 0.055, 0.04, 0.006 + 0.01 * close, 'triangle')
      }
      this.next = 0.45 + Math.random() * 0.5
    }
  }
  /** Turning the sound on takes the browser a moment, so it gets one to itself. */
  *open(): Steps {
    yield 'Tuning the traffic…'
    audio()
    yield 'Tuning the birds…'
    this.hum = voice(170, 'lowpass')
    this.air = voice(620, 'bandpass')
    yield
    this.rain = voice(3800, 'highpass')
    this.roar = voice(260, 'lowpass')
    this.wind = voice(420, 'bandpass')
    this.drum = voice(900, 'bandpass')
    this.ready = true
    yield
  }
  honk() {
    tone(430, 0, 0.13, 0.018, 'square')
    tone(430, 0.2, 0.2, 0.018, 'square')
  }
  train = () => {
    for (const f of [311, 370, 466]) {
      tone(f, 0, 0.55, 0.03, 'sawtooth')
      tone(f, 0.75, 1.3, 0.03, 'sawtooth', f * 0.985)
    }
  }
  siren(seconds = 6) {
    for (let i = 0; i < seconds; i++) {
      tone(420, i, 0.5, 0.05, 'triangle', 760)
      tone(760, i + 0.5, 0.5, 0.05, 'triangle', 420)
    }
  }
  boom(size = 1) {
    tone(95, 0, 1.1 * size, 0.7, 'sine', 24)
    tone(160, 0, 0.35, 0.3, 'triangle', 40)
  }
  bell = () => {
    for (const [i, f] of [392, 330, 294, 220].entries()) {
      tone(f, i * 0.55, 1.6, 0.05, 'triangle', f * 0.995)
    }
  }
  pop() {
    tone(180 + Math.random() * 240, 0, 0.5, 0.12, 'triangle', 40)
  }
  /** `after` seconds, because light is faster; far away it is only a long low roll. */
  thunder(after: number, near: number) {
    const { ctx } = audio()
    const t = ctx.currentTime + after
    const long = 2.2 + (1 - near) * 3
    const n = voice(near > 0.6 ? 900 : 180, 'lowpass')
    n.gain.setValueAtTime(0.0001, t)
    n.gain.exponentialRampToValueAtTime(0.12 + 0.75 * near * near, t + 0.02 + 0.5 * (1 - near))
    // It comes back from every wall.
    for (let i = 1; i < 6; i++) {
      n.gain.exponentialRampToValueAtTime(
        (0.05 + 0.3 * near) * (1 - i / 7) * (0.4 + Math.random() * 0.9),
        t + (long * i) / 6,
      )
    }
    n.gain.exponentialRampToValueAtTime(0.0001, t + long)
    n.filter.setValueAtTime(near > 0.6 ? 1600 : 220, t)
    n.filter.exponentialRampToValueAtTime(70, t + long)
    setTimeout(() => n.stop(), (after + long) * 1000 + 300)
  }
  wobble() {
    for (let i = 0; i < 10; i++) {
      tone(520 + 180 * Math.sin(i), i * 0.16, 0.2, 0.03, 'sine', 700 + 200 * Math.sin(i * 1.7))
    }
  }
  stop() {
    if (this.ready) {
      for (const n of [this.hum, this.air, this.rain, this.roar, this.wind, this.drum]) {
        n.gain.value = 0
        n.stop()
      }
    }
  }
}
