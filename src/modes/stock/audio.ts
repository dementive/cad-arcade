// The sound of Bar Stock: drill, thrusters and knocks, and a quiet tune that changes with the metal.
import { must } from '../../core/must'
import { audio, blip, noise, noiseBuffer } from '../../core/sound'
import { layerAt } from './rules'
import type { Sim, SimEvent } from './sim'
import { FIND } from './world'

/** What each metal sounds like under a drill: pitch, how much rasp, where the rasp sits, how much it rings. */
const VOICE = [
  { hz: 72, rasp: 0.05, cut: 620, ring: 0 },
  { hz: 104, rasp: 0.1, cut: 2300, ring: 0.012 },
  { hz: 92, rasp: 0.085, cut: 3400, ring: 0.02 },
  { hz: 64, rasp: 0.13, cut: 1500, ring: 0.028 },
  { hz: 54, rasp: 0.12, cut: 2700, ring: 0.034 },
]
/** Chords and pace of the music, by layer: it gets lower, slower and odder. */
const TUNES = [
  {
    pace: 0.36,
    chords: [
      [45, 57, 60, 64, 67],
      [41, 57, 60, 65, 69],
      [48, 55, 60, 64, 71],
      [43, 55, 59, 62, 69],
    ],
  },
  {
    pace: 0.38,
    chords: [
      [42, 57, 61, 64, 69],
      [38, 57, 61, 66, 69],
      [45, 57, 61, 64, 68],
      [40, 56, 59, 64, 66],
    ],
  },
  {
    pace: 0.4,
    chords: [
      [40, 55, 59, 62, 66],
      [36, 55, 59, 64, 67],
      [38, 54, 57, 62, 66],
      [35, 54, 57, 62, 64],
    ],
  },
  {
    pace: 0.44,
    chords: [
      [38, 53, 57, 60, 64],
      [34, 53, 57, 58, 65],
      [36, 51, 55, 58, 62],
      [33, 52, 55, 57, 61],
    ],
  },
  {
    pace: 0.5,
    chords: [
      [33, 52, 56, 59, 63],
      [32, 51, 56, 59, 62],
      [35, 50, 54, 59, 61],
      [30, 49, 54, 57, 63],
    ],
  },
]

/** Drill, thrusters, everything that knocks, and a quiet tune that changes with the metal. */
export class StockAudio {
  private stops: Array<() => void> = []
  private readonly motor: {
    a: OscillatorNode
    b: OscillatorNode
    ring: OscillatorNode
    gain: GainNode
    ringGain: GainNode
    filter: BiquadFilterNode
  }
  private readonly rasp = noise(1500, 'bandpass')
  private readonly jet = noise(420, 'lowpass')
  private readonly hiss = noise(3200, 'highpass')
  private readonly hum = noise(110, 'lowpass')
  private readonly rustle: AudioBuffer
  private readonly music: GainNode
  private readonly timer: number = 0
  private next = 0
  private beat = 0
  private layer = 0
  private deep = 0
  private gone = false
  private low = 0
  private picks = 0
  private lastPick = 0
  musicOn = localStorage.getItem('arcade.stock.music') !== '0'

  constructor() {
    const { ctx, out } = audio()
    this.rustle = noiseBuffer(ctx, 1)
    const gain = ctx.createGain()
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 500
    gain.gain.value = 0
    const osc = (type: OscillatorType, into: AudioNode, level: number) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = type
      g.gain.value = level
      o.connect(g).connect(into)
      o.start()
      this.stops.push(() => o.stop())
      return o
    }
    const ringGain = ctx.createGain()
    ringGain.gain.value = 0
    ringGain.connect(out)
    this.motor = {
      a: osc('sawtooth', filter, 0.5),
      b: osc('square', filter, 0.22),
      ring: osc('sine', ringGain, 1),
      gain,
      ringGain,
      filter,
    }
    filter.connect(gain).connect(out)
    this.music = ctx.createGain()
    this.music.gain.value = this.musicOn ? 0.5 : 0
    this.music.connect(out)
    this.stops.push(
      this.rasp.stop,
      this.jet.stop,
      this.hiss.stop,
      this.hum.stop,
      () => gain.disconnect(),
      () => ringGain.disconnect(),
      () => this.music.disconnect(),
    )
    this.next = ctx.currentTime + 0.1
    this.timer = window.setInterval(() => this.schedule(), 80)
  }

  toggleMusic() {
    this.musicOn = !this.musicOn
    localStorage.setItem('arcade.stock.music', this.musicOn ? '1' : '0')
    this.music.gain.setTargetAtTime(this.musicOn ? 0.5 : 0, audio().ctx.currentTime, 0.08)
    return this.musicOn
  }

  private note(at: number, midi: number, seconds: number, type: OscillatorType, volume: number, attack = 0.01) {
    const { ctx } = audio()
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.value = 440 * 2 ** ((midi - 69) / 12)
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(volume, at + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
    o.connect(g).connect(this.music)
    o.start(at)
    o.stop(at + seconds + 0.03)
  }

  private schedule() {
    const { ctx } = audio()
    if (ctx.state !== 'running') {
      return
    }
    if (this.next < ctx.currentTime - 0.3) {
      this.next = ctx.currentTime + 0.05
    }
    while (this.next < ctx.currentTime + 0.25) {
      const k = this.beat++
      const { pace, chords } = must(TUNES[this.layer], 'tune')
      const step = k % 16
      const bar = Math.floor(k / 16)
      const chord = must(chords[Math.floor(bar / 2) % 4], 'chord')
      const t = this.next
      // The same dice for the same bar, so it is a tune and not weather.
      const dice = (n: number) => {
        const v = Math.sin((bar % 8) * 31.7 + step * 7.3 + n * 91.1 + this.layer * 13) * 4375.5
        return v - Math.floor(v)
      }
      if (step === 0 && bar % 2 === 0) {
        for (const n of chord.slice(1, 4)) {
          this.note(t, n, pace * 30, 'triangle', 0.028, 1.4)
        }
      }
      if (step === 0 || (step === 10 && dice(1) > 0.4)) {
        this.note(t, chord[0]!, pace * 5, 'triangle', 0.22, 0.03)
      }
      if (step === 6 && dice(5) > 0.5) {
        this.note(t, chord[0]! + 12, pace * 2, 'sine', 0.1, 0.02)
      }
      if (step % 2 === 0 && dice(2) > 0.52 + (bar % 4 === 3 ? 0.2 : 0)) {
        const n = chord[1 + Math.floor(dice(3) * 4)]! + 12
        this.note(t, n, pace * 4, 'sine', 0.055)
        this.note(t + pace * 1.5, n, pace * 3, 'sine', 0.018)
      }
      if (this.deep > 0.5 && step === 12 && dice(4) > 0.72) {
        this.note(t, chord[2]! + 24 + (this.layer > 3 ? 1 : 0), 2.6, 'sine', 0.014, 0.6)
      }
      this.next += pace
    }
  }

  /** `still` when paused or on the title. */
  update(sim: Sim, still: boolean) {
    const now = audio().ctx.currentTime
    const set = (p: AudioParam, v: number, t = 0.04) => p.setTargetAtTime(v, now, t)
    this.layer = sim.y < 0.5 ? 0 : layerAt(sim.y)
    this.deep = Math.min(1, Math.max(0, sim.y / 60))
    const { motor } = this
    const d = still || sim.dead ? null : sim.dig
    const v = VOICE[d ? layerAt(d.y) : this.layer]!
    // Too hard for the drill sounds slow and unhappy; an easy cut sings.
    const ease = d ? Math.max(0, Math.min(1, 1 - (d.time - 0.14) / 1.1)) : 0
    const hz = d ? v.hz * (0.85 + ease * 0.75 + d.p * 0.16) : 40 + Math.abs(sim.vx) * 7
    set(motor.a.frequency, hz)
    set(motor.b.frequency, hz * 2.02)
    set(motor.filter.frequency, d ? 420 + ease * 900 : 210 + Math.abs(sim.vx) * 30)
    set(
      motor.gain.gain,
      still || sim.dead ? 0 : d ? 0.13 : sim.grounded ? 0.022 + Math.abs(sim.vx) * 0.008 : 0.016,
      d ? 0.02 : 0.05,
    )
    set(motor.ring.frequency, hz * (11.3 + (d?.p ?? 0) * 1.2))
    set(motor.ringGain.gain, d ? v.ring * (1 - ease * 0.4) : 0)
    set(this.rasp.gain, d ? v.rasp * (0.8 + Math.random() * 0.4) : 0, 0.02)
    set(this.rasp.filter, v.cut * (0.8 + ease * 0.4 + Math.random() * 0.25))
    const lift = still || sim.dead ? 0 : sim.thrust
    set(this.jet.gain, lift * (0.17 + sim.load * 0.07))
    set(this.jet.filter, 300 + sim.jets * 170 + Math.max(0, -sim.vy) * 42 - sim.load * 70)
    set(this.hiss.gain, lift * 0.018)
    set(this.hum.gain, still ? 0.02 : 0.05 + this.deep * 0.09, 0.4)
    set(this.hum.filter, 150 - this.deep * 70, 0.4)
    // A tank that is nearly dry ticks.
    if (!still && !sim.docked && !sim.dead && sim.fuel < 1.6 && now > this.low) {
      this.low = now + 0.34 + sim.fuel * 0.22
      blip(980, 940, 0.05, 'square', 0.07)
    }
  }

  private chord(notes: Array<number>, gap: number, seconds: number, type: OscillatorType = 'triangle', volume = 0.16) {
    notes.forEach((n, i) => window.setTimeout(() => this.gone || blip(n, n, seconds, type, volume), i * gap * 1000))
  }
  private thud(from: number, volume: number, seconds = 0.16) {
    blip(from, from * 0.35, seconds, 'sine', volume)
  }
  /** A short burst of noise. */
  private crack(volume: number, seconds: number, cut: number, type: BiquadFilterType = 'bandpass') {
    const { ctx, out } = audio()
    const now = ctx.currentTime
    // The same noise every time, from another place in it: making some anew takes a millisecond, and every tile starts with this.
    const source = ctx.createBufferSource()
    source.buffer = this.rustle
    source.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.frequency.value = cut
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(volume, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds)
    source.connect(filter).connect(gain).connect(out)
    source.start(now, Math.random())
    source.stop(now + seconds + 0.03)
  }

  handle(e: SimEvent) {
    switch (e.type) {
      case 'bite':
        this.crack(0.14, 0.07, VOICE[layerAt(e.y)]!.cut)
        {
          this.thud(170, 0.22, 0.08)
          return
        }
      case 'tile': {
        const l = layerAt(e.y)
        if (e.flaked.length !== 0) {
          blip(2400, 3100, 0.12, 'sine', 0.05)
        }
        if (l < 2) {
          this.thud(130 + l * 30, 0.14, 0.09)
        } else {
          blip(420 + l * 60, 180, 0.07, 'triangle', 0.13)
        }
        return
      }
      case 'through':
        this.crack(0.28, 0.24, 900)
        this.thud(120, 0.42, 0.26)
        {
          blip(260, 620, 0.16, 'triangle', 0.1)
          return
        }
      case 'clank': {
        const f = { part: 1870, tap: 1420, hard: 640, tough: 900 }[e.what]
        blip(f, f * 0.985, e.what === 'part' ? 0.55 : 0.22, 'sine', 0.13)
        blip(f * 2.76, f * 2.7, e.what === 'part' ? 0.32 : 0.1, 'sine', 0.06)
        if (e.what === 'tough') {
          blip(2600, 2100, 0.18, 'sawtooth', 0.035)
        }
        this.crack(0.1, 0.05, 3000)
        return
      }
      case 'land':
        this.thud(80 + e.speed * 6, Math.min(0.5, 0.08 + e.speed * 0.03), 0.14)
        {
          if (e.speed > 6) {
            this.crack(0.1, 0.09, 700)
          }
          return
        }
      case 'bump': {
        this.thud(210, Math.min(0.3, e.speed * 0.04), 0.09)
        return
      }
      case 'got': {
        if (e.code >= FIND) {
          this.chord([523, 784, 1047, 1319], 0.07, 0.24, 'triangle', 0.16)
          return
        }
        // Several in a row climb the scale.
        const now = performance.now()
        this.picks = now - this.lastPick < 2600 ? Math.min(9, this.picks + 1) : 0
        this.lastPick = now
        const f = 520 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21][this.picks]! / 12)
        blip(f, f, 0.11, 'triangle', 0.2)
        return void window.setTimeout(() => this.gone || blip(f * 1.5, f * 1.5, 0.16, 'sine', 0.13), 60)
      }
      case 'full': {
        this.chord([392, 330], 0.13, 0.2, 'square', 0.07)
        return
      }
      case 'box': {
        this.chord([523, 659, 784, 1047, 1319, 1568], 0.055, 0.2, 'triangle', 0.18)
        return
      }
      case 'burst':
        this.crack(0.42, 0.9, 1500)
        {
          blip(240, 60, 0.4, 'sine', 0.35)
          return
        }
      case 'hurt':
        if (e.by === 'hot') {
          this.crack(0.13, 0.25, 4200, 'highpass')
          return
        }
        blip(190, 70, 0.22, 'sawtooth', Math.min(0.24, 0.08 + e.amount * 0.008))
        return
      case 'shake': {
        this.crack(0.09, 0.3, 420)
        return
      }
      case 'rock': {
        this.crack(0.12, 0.16, 600)
        return
      }
      case 'crash':
        this.crack(0.34, 0.35, 480)
        {
          this.thud(110, 0.4, 0.25)
          return
        }
      case 'warn': {
        this.chord([880, 660, 880, 660, 880], 0.16, 0.15, 'square', 0.12)
        return
      }
      case 'dock': {
        this.thud(140, 0.3, 0.2)
        const n = Math.min(
          9,
          e.sold.reduce((a, s) => a + s.n, 0),
        )
        if (e.cash !== 0) {
          this.chord([...Array.from({ length: n }, (_, i) => 700 + i * 90), 1568, 2093], 0.055, 0.09, 'triangle', 0.13)
        }
        return
      }
      case 'undock': {
        blip(300, 520, 0.14, 'triangle', 0.12)
        return
      }
      case 'buy':
        this.crack(0.16, 0.18, 2600)
        {
          this.chord([392, 523, 659, 784, 1047], 0.075, 0.26, 'triangle', 0.18)
          return
        }
      case 'item': {
        this.chord([659, 988], 0.07, 0.14, 'triangle', 0.15)
        return
      }
      case 'used':
        if (e.key === 'can') {
          blip(180, 520, 0.5, 'sine', 0.24)
          return
        }
        if (e.key === 'g28') {
          blip(220, 2600, 0.5, 'sawtooth', 0.09)
          return
        }
        {
          blip(1500, 1500, 0.06, 'square', 0.08)
          return
        }
      case 'boom':
        this.crack(0.85, 1.1, 260, 'lowpass')
        this.crack(0.4, 0.4, 1100)
        {
          blip(130, 26, 0.9, 'sine', 0.75)
          return
        }
      case 'dead': {
        if (e.why === 'fuel') {
          this.chord([330, 294, 247, 165], 0.2, 0.3, 'sawtooth', 0.07)
        } else {
          this.crack(0.6, 0.8, 380)
          this.thud(120, 0.6, 0.6)
        }
        return
      }
      case 'towed': {
        this.chord([262, 247, 220, 196], 0.12, 0.2, 'triangle', 0.14)
        return
      }
      case 'bare': {
        const f = 1050 + e.share * 700
        blip(f, f * 1.5, 0.13, 'sine', 0.05 + Math.min(0.05, e.n * 0.012))
        return
      }
      case 'clean':
        this.crack(0.3, 0.9, 700)
        {
          this.chord([392, 523, 659, 784, 1047, 1319], 0.11, 0.5, 'triangle', 0.18)
          return
        }
      case 'shelf': {
        this.chord([1047, 1319, 1568, 2093], 0.09, 0.7, 'sine', 0.12)
        return
      }
      case 'place': {
        this.chord([659, 880], 0.09, 0.22, 'sine', 0.13)
        return
      }
      case 'layer': {
        this.chord(
          [
            [262, 330, 392],
            [294, 370, 440],
            [247, 311, 392],
            [220, 277, 349],
            [185, 233, 311],
          ][e.index]!,
          0.15,
          0.9,
          'triangle',
          0.14,
        )
        return
      }
      case 'back':
        return
      case 'gary':
        if (e.what === 'home') {
          this.chord([523, 523, 523, 659, 784, 659, 784, 1047, 1319, 1568], 0.12, 0.34, 'triangle', 0.2)
        } else if (e.what === 'aboard') {
          this.chord([392, 494, 587, 784], 0.12, 0.3)
        }
        return
    }
  }
  /** The first cut, through the block. */
  saw() {
    this.crack(0.22, 1.1, 2900)
    this.crack(0.16, 1.2, 700)
    blip(170, 340, 1, 'sawtooth', 0.05)
  }
  talk() {
    blip(1250, 1250, 0.035, 'square', 0.035)
    window.setTimeout(() => this.gone || blip(1650, 1650, 0.03, 'square', 0.03), 50)
  }
  tick() {
    blip(1300, 1300, 0.03, 'square', 0.06)
  }
  no() {
    this.chord([196, 185], 0.08, 0.1, 'square', 0.07)
  }

  dispose() {
    this.gone = true
    window.clearInterval(this.timer)
    this.stops.forEach((stop) => stop())
    this.stops = []
  }
}
