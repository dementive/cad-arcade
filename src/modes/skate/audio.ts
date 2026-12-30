// Sound for the game: wheels, grinds, pops, landings and a looping three-chord garage band, all made from the core sound tools.

import { audio, blip, noise } from '../../core/sound'
import type { Event, Sim } from './sim'

const note = (n: number) => 440 * 2 ** ((n - 69) / 12)

/** Wheels, grinds, pops and a three-chord garage band. */
export class SkateAudio {
  private readonly roll = noise(700, 'bandpass')
  private readonly rumble = noise(160, 'lowpass')
  private readonly grind = noise(3600, 'bandpass')
  private readonly wind = noise(500, 'bandpass')
  private readonly ring: OscillatorNode
  private readonly ringGain: GainNode
  private readonly music: GainNode
  private readonly timer: number = 0
  private nextBeat = 0
  private step = 0
  private readonly hiss: AudioBuffer
  private readonly drive: WaveShaperNode
  playing = localStorage.getItem('skate-music') !== '0'

  constructor() {
    const { ctx, out } = audio()
    this.ring = ctx.createOscillator()
    this.ring.type = 'sawtooth'
    this.ringGain = ctx.createGain()
    this.ringGain.gain.value = 0
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 1900
    band.Q.value = 5
    this.ring.connect(band).connect(this.ringGain).connect(out)
    this.ring.start()

    this.music = ctx.createGain()
    this.music.gain.value = 0.26
    this.music.connect(out)
    this.drive = ctx.createWaveShaper()
    const curve = new Float32Array(257)
    for (let i = 0; i < 257; i++) {
      curve[i] = Math.tanh((i / 128 - 1) * 7)
    }
    this.drive.curve = curve
    const cab = ctx.createBiquadFilter()
    cab.type = 'lowpass'
    cab.frequency.value = 2600
    const level = ctx.createGain()
    level.gain.value = 0.2
    this.drive.connect(cab).connect(level).connect(this.music)
    this.hiss = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate)
    const data = this.hiss.getChannelData(0)
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1
    }
    this.timer = window.setInterval(this.schedule, 60)
  }

  toggleMusic() {
    this.playing = !this.playing
    localStorage.setItem('skate-music', this.playing ? '1' : '0')
    return this.playing
  }

  private tone(freq: number, at: number, length: number, type: OscillatorType, volume: number, to: AudioNode) {
    const { ctx } = audio()
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.value = freq
    g.gain.setValueAtTime(volume, at)
    g.gain.setValueAtTime(volume, at + length * 0.7)
    g.gain.linearRampToValueAtTime(0, at + length)
    o.connect(g).connect(to)
    o.start(at)
    o.stop(at + length)
    return o
  }
  private hit(at: number, length: number, freq: number, type: BiquadFilterType, volume: number) {
    const { ctx } = audio()
    const s = ctx.createBufferSource()
    s.buffer = this.hiss
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    const g = ctx.createGain()
    g.gain.setValueAtTime(volume, at)
    g.gain.exponentialRampToValueAtTime(0.001, at + length)
    s.connect(f).connect(g).connect(this.music)
    s.start(at)
    s.stop(at + length)
  }

  private readonly schedule = () => {
    const { ctx } = audio()
    if (ctx.state !== 'running') {
      return
    }
    if (this.nextBeat < ctx.currentTime) {
      this.nextBeat = ctx.currentTime + 0.08
    }
    const eighth = 60 / 172 / 2
    while (this.nextBeat < ctx.currentTime + 0.25) {
      if (this.playing) {
        this.beat(this.step, this.nextBeat, eighth)
      }
      this.step = (this.step + 1) % 256
      this.nextBeat += eighth
    }
  }

  private beat(step: number, at: number, eighth: number) {
    const bar = (step / 8) | 0
    const i = step % 8
    const section = (bar / 8) | 0 // 0 verse, 1 chorus, 2 verse with riff, 3 breakdown
    const roots = section === 1 ? [45, 41, 48, 43] : section === 3 ? [40, 40, 43, 45] : [40, 43, 45, 45]
    const root = roots[bar % 4]!
    // Drums: a two-beat skank, with a fill at the turn.
    const fill = bar % 8 === 7 && i > 3
    const half = section === 3
    if (fill) {
      this.hit(at, 0.12, 900 - i * 80, 'bandpass', 0.9)
    } else {
      if (half ? i === 0 || i === 3 : i % 4 === 0 || i === 5) {
        const k = this.tone(130, at, 0.13, 'sine', 0.95, this.music)
        k.frequency.exponentialRampToValueAtTime(42, at + 0.11)
      }
      if (half ? i === 4 : i % 4 === 2) {
        this.hit(at, 0.13, 1900, 'bandpass', 1.1)
        this.hit(at, 0.06, 5200, 'highpass', 0.3)
      }
    }
    this.hit(at, i % 2 !== 0 ? 0.03 : 0.05, 8200, 'highpass', section === 1 ? 0.24 : 0.15)
    if (step % 64 === 0) {
      this.hit(at, 0.48, 5000, 'highpass', 0.45)
    }
    // Bass
    this.tone(note(root - 12), at, eighth * 0.95, 'triangle', 0.55, this.music)
    // Power chords: chugged in the verse, open in the chorus.
    const ringing = section === 1 ? i === 0 || i === 3 || i === 6 : section === 3 ? i === 0 : true
    if (ringing) {
      const length =
        section === 1
          ? eighth * (i === 6 ? 1.9 : 2.8)
          : section === 3
            ? eighth * 6
            : eighth * (i % 4 === 0 ? 0.95 : 0.45)
      for (const n of [0, 7, 12]) {
        this.tone(note(root + n) * (1 + n * 0.0002), at, length, 'sawtooth', 0.17, this.drive)
      }
    }
    // A dumb little riff.
    if (section === 2 || (section === 1 && bar % 4 > 1)) {
      const riff = [76, 0, 79, 76, 74, 0, 71, 74, 76, 0, 81, 79, 76, 74, 71, 0][(step % 16) | 0]
      if (riff !== undefined && riff !== 0) {
        this.tone(note(riff), at, eighth * 0.9, 'square', 0.07, this.music)
      }
    }
  }

  update(sim: Sim, quiet: boolean) {
    const { ctx } = audio()
    const at = ctx.currentTime
    const speed = sim.v.length()
    const rolling = !quiet && sim.mode === 'ride'
    const grinding = !quiet && sim.mode === 'grind' && !sim.lip
    const walling = !quiet && sim.wallriding
    const set = (p: AudioParam, value: number, t = 0.03) => p.setTargetAtTime(value, at, t)
    set(this.roll.gain, rolling ? Math.min(0.32, speed * 0.0052) : 0)
    set(this.roll.filter, 420 + speed * 17)
    set(this.rumble.gain, rolling ? Math.min(0.75, speed * 0.012) : 0)
    set(
      this.grind.gain,
      grinding ? 0.42 + Math.sin(sim.time * 37) * 0.09 : walling ? 0.2 + Math.sin(sim.time * 29) * 0.06 : 0,
      0.015,
    )
    set(this.grind.filter, (walling ? 1500 : 2700) + speed * 30 + Math.sin(sim.time * 23) * 500)
    set(this.ringGain.gain, grinding ? 0.13 : 0, 0.02)
    set(this.ring.frequency, 170 + speed * 3.5 + Math.sin(sim.time * 61) * 9)
    // Always in the air, and on the ground from about 13 m/s.
    set(
      this.wind.gain,
      quiet
        ? 0
        : sim.mode === 'air'
          ? Math.min(0.16, speed * 0.0025)
          : sim.mode === 'ride'
            ? Math.min(0.13, Math.max(0, speed - 32) * 0.006)
            : 0,
      0.1,
    )
    set(this.wind.filter, 400 + speed * 12)
    // Duck the band a touch so the skating stays in front.
    set(this.music.gain, quiet ? 0.17 : sim.mode === 'bail' ? 0.09 : 0.24, 0.15)
  }

  private thump(freq: number, length: number, volume: number, type: BiquadFilterType = 'bandpass') {
    const { ctx, out } = audio()
    const s = ctx.createBufferSource()
    s.buffer = this.hiss
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    const g = ctx.createGain()
    g.gain.setValueAtTime(volume, ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + length)
    s.connect(f).connect(g).connect(out)
    s.start()
    s.stop(ctx.currentTime + length)
  }

  event(e: Event) {
    if (e.type === 'pop') {
      this.thump(1500, 0.07, 1.5)
      blip(240, 90, 0.07, 'triangle', 0.5)
    } else if (e.type === 'land') {
      this.thump(420, 0.12, 0.9 + e.impact)
      this.thump(2100, 0.05, 0.7)
      blip(110, 45, 0.12, 'sine', 0.4 + e.impact * 0.4)
    } else if (e.type === 'flip') {
      this.thump(2600, 0.16, 0.35, 'highpass')
    } else if (e.type === 'catch') {
      this.thump(1900, 0.05, 0.9)
      blip(330, 210, 0.05, 'triangle', 0.22)
    } else if (e.type === 'push') {
      this.thump(500, 0.13, 0.28)
    } else if (e.type === 'bonk') {
      this.thump(340, 0.14, 0.7 + e.hard)
      blip(150, 70, 0.1, 'sine', 0.3)
    } else if (e.type === 'stumble') {
      this.thump(900, 0.2, 0.9)
      this.thump(260, 0.1, 0.8)
    } else if (e.type === 'grind' && e.on) {
      this.thump(3200, 0.12, 1.3)
      blip(1240, 900, 0.18, 'square', 0.1)
      blip(2230, 2100, 0.3, 'sine', 0.14)
    } else if (e.type === 'wall') {
      this.thump(700, 0.15, 0.8)
    } else if (e.type === 'plant') {
      // The push off: a thump and a spring, brighter when it was clean.
      this.thump(420, 0.14, 1.1)
      blip(220, 640, 0.18, 'triangle', 0.26)
      if (e.perfect) {
        blip(990, 1480, 0.16, 'sine', 0.2)
        setTimeout(() => blip(1480, 1980, 0.14, 'sine', 0.14), 70)
      }
    } else if (e.type === 'bail') {
      this.thump(260, 0.3, 2)
      blip(420, 70, 0.4, 'sawtooth', 0.25)
      setTimeout(() => blip(900, 700, 0.12, 'triangle', 0.18), 260)
      setTimeout(() => blip(760, 600, 0.1, 'triangle', 0.12), 420)
    } else if (e.type === 'bank') {
      const n = Math.min(6, 1 + Math.floor(e.points / 1500))
      for (let i = 0; i < n; i++) {
        setTimeout(() => blip(note(76 + [0, 4, 7, 12, 16, 19][i]!), undefined, 0.11, 'square', 0.12), i * 55)
      }
    } else if (e.type === 'letter') {
      for (let i = 0; i < 3; i++) {
        setTimeout(() => blip(note(72 + e.got * 2 + i * 5), undefined, 0.16, 'square', 0.17), i * 75)
      }
    } else if (e.type === 'secret' || e.type === 'special') {
      this.jingle(true)
    } else if (e.type === 'out') {
      blip(700, 60, 0.7, 'sawtooth', 0.22)
    } else if (e.type === 'lip' && e.on) {
      this.thump(900, 0.1, 1.2)
      blip(620, 560, 0.2, 'triangle', 0.18)
    } else if (e.type === 'switch') {
      this.thump(2800, 0.07, 1)
      blip(1500, 1100, 0.08, 'square', 0.07)
    } else if (e.type === 'revert') {
      this.thump(1300, 0.3, 1.1)
      this.thump(3400, 0.22, 0.5, 'highpass')
    } else if (e.type === 'quality') {
      if (e.good) {
        ;[0, 7].forEach((n, i) => setTimeout(() => blip(note(84 + n), undefined, 0.1, 'triangle', 0.22), i * 60))
      } else {
        blip(330, 240, 0.22, 'sawtooth', 0.1)
      }
    } else if (e.type === 'gap') {
      ;[0, 5, 9].forEach((n, i) => setTimeout(() => blip(note(72 + n), undefined, 0.14, 'square', 0.13), i * 70))
    } else if (e.type === 'blast') {
      this.thump(1100, 0.7, 1.6, 'lowpass')
      this.thump(4200, 0.5, 0.6, 'highpass')
    } else if (e.type === 'bounce') {
      blip(180, 640, 0.25, 'sine', 0.45)
    } else if (e.type === 'shove') {
      this.thump(300, 0.15, 1.6)
      blip(1900, 1850, 0.5, 'sine', 0.14)
    } else if (e.type === 'chips') {
      for (let i = 0; i < 5; i++) {
        setTimeout(() => blip(2400 + Math.random() * 2600, undefined, 0.05, 'triangle', 0.1), i * 45)
      }
    } else if (e.type === 'act') {
      blip(e.id === 'rpm' || e.id === 'facemill' || e.id === 'tooling' ? 120 : 260, 1500, 0.7, 'sawtooth', 0.17)
      this.thump(600, 0.4, 1.4, 'lowpass')
    }
  }

  jingle(good: boolean) {
    ;(good ? [0, 4, 7, 12, 7, 12] : [7, 6, 5, 0]).forEach((n, i) =>
      setTimeout(
        () => blip(note((good ? 67 : 55) + n), undefined, good ? 0.17 : 0.24, 'sawtooth', 0.14),
        i * (good ? 85 : 170),
      ),
    )
  }

  dispose() {
    clearInterval(this.timer)
    for (const n of [this.roll, this.rumble, this.grind, this.wind]) {
      n.gain.cancelScheduledValues(0)
      n.gain.value = 0
      n.stop()
    }
    this.ring.stop()
    this.ringGain.disconnect()
    this.music.disconnect()
  }
}
