// The sound of a race: engines, tyres, effects and a small chiptune.
import { audio, blip, noise, noiseBuffer } from '../../core/sound'
import type { Game } from './game'
import type { GameEvent } from './state'

/** Engine, tyres, effects and a small chiptune, all through the shared output. */
export class KartAudio {
  private stops: Array<() => void> = []
  private motor: { osc: Array<OscillatorNode>; gain: GainNode; filter: BiquadFilterNode }
  private tyres = noise(2600, 'bandpass')
  private wind = noise(500, 'lowpass')
  private music: GainNode
  private timer = 0
  private next = 0
  private beat = 0
  private tempo = 148
  private hat: AudioBuffer
  musicOn = localStorage.getItem('kart-music') !== '0'

  constructor() {
    const { ctx, out } = audio()
    const gain = ctx.createGain()
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 500
    gain.gain.value = 0
    const osc = (['sawtooth', 'square', 'triangle'] as const).map((type, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = type
      g.gain.value = [0.5, 0.22, 0.8][i]
      o.connect(g).connect(filter)
      o.start()
      return o
    })
    filter.connect(gain).connect(out)
    this.motor = { osc, gain, filter }
    this.music = ctx.createGain()
    this.music.gain.value = this.musicOn ? 0.5 : 0
    this.music.connect(out)
    this.hat = noiseBuffer(ctx, 0.2)
    this.stops.push(
      () => osc.forEach((o) => o.stop()),
      this.tyres.stop,
      this.wind.stop,
      () => this.music.disconnect(),
      () => gain.disconnect(),
    )
  }

  toggleMusic() {
    this.musicOn = !this.musicOn
    localStorage.setItem('kart-music', this.musicOn ? '1' : '0')
    this.music.gain.setTargetAtTime(this.musicOn ? 0.5 : 0, audio().ctx.currentTime, 0.05)
    return this.musicOn
  }

  startMusic() {
    if (this.timer) return
    this.next = audio().ctx.currentTime + 0.05
    this.timer = window.setInterval(() => this.schedule(), 60)
  }

  private note(at: number, midi: number, seconds: number, type: OscillatorType, volume: number, slide = 0) {
    const { ctx } = audio()
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    const f = 440 * 2 ** ((midi - 69) / 12)
    o.type = type
    o.frequency.setValueAtTime(f, at)
    if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, at + seconds)
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(volume, at + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
    o.connect(g).connect(this.music)
    o.start(at)
    o.stop(at + seconds + 0.02)
  }

  private tap(at: number, seconds: number, volume: number, cut: number) {
    const { ctx } = audio()
    const s = ctx.createBufferSource()
    s.buffer = this.hat
    const f = ctx.createBiquadFilter()
    f.type = 'highpass'
    f.frequency.value = cut
    const g = ctx.createGain()
    g.gain.setValueAtTime(volume, at)
    g.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
    s.connect(f).connect(g).connect(this.music)
    s.start(at)
    s.stop(at + seconds)
  }

  /** Sixteenths, a little ahead of time. Four chords, an eight-bar tune. */
  private schedule() {
    const { ctx } = audio()
    if (ctx.state !== 'running') return
    if (this.next < ctx.currentTime - 0.3) this.next = ctx.currentTime + 0.05
    const chords = [
      [45, 60, 64, 69],
      [41, 60, 65, 69],
      [48, 60, 64, 67],
      [43, 59, 62, 67],
    ]
    const tune =
      '76 . . 74 76 . 79 . 81 . 79 . 76 . . . 77 . . 76 77 . 81 . 84 . 81 . 77 . . . 76 . 76 . 79 . 76 . 72 . 74 . 76 . . . 74 . . 71 74 . 79 . 83 . 81 . 79 . 74 .'.split(
        ' ',
      )
    const reply =
      '. . 81 . . 81 . 79 . . 76 . 79 . 81 . . . 84 . . 84 . 81 . . 77 . 81 . 84 . . . 79 . . 79 . 76 . . 72 . 76 . 79 . 83 . 81 . 79 . 74 . 71 . 74 . 79 . . .'.split(
        ' ',
      )
    while (this.next < ctx.currentTime + 0.18) {
      const k = this.beat
      const t = this.next
      const step = k % 16
      const chord = chords[Math.floor(k / 16) % 4]
      const verse = Math.floor(k / 64) % 4
      if (step % 4 === 0) this.note(t, 38, 0.13, 'sine', 0.55, 0.35)
      if (step % 8 === 4) this.tap(t, 0.13, 0.22, 1400)
      this.tap(t, step % 4 === 2 ? 0.08 : 0.03, step % 2 ? 0.035 : 0.075, 7500)
      if (step % 4 !== 1) this.note(t, chord[0] - (step % 8 === 6 ? -12 : 0), 0.13, 'triangle', 0.42)
      if (step % 2 === 0) this.note(t, chord[1 + ((step / 2) % 3)] + (verse === 3 ? 12 : 0), 0.09, 'square', 0.035)
      const line = verse % 2 ? reply : tune
      const n = line[k % 64]
      if (n !== '.' && verse !== 3) this.note(t, Number(n) - 12, 0.17, 'square', 0.075)
      this.next += 60 / this.tempo / 4
      this.beat++
    }
  }

  update(game: Game | null, title: boolean) {
    const { ctx } = audio()
    const now = ctx.currentTime
    const set = (p: AudioParam, v: number, t = 0.05) => p.setTargetAtTime(v, now, t)
    if (!game || title) {
      set(this.motor.gain.gain, 0)
      set(this.tyres.gain, 0)
      set(this.wind.gain, 0)
      return
    }
    const k = game.player
    const v = Math.abs(k.speed) / game.level.speed
    // Three gears, so the pitch keeps climbing.
    const gear = v < 0.4 ? v / 0.4 : v < 0.72 ? 0.45 + ((v - 0.4) / 0.32) * 0.5 : 0.62 + (v - 0.72) * 0.9
    const revs = game.phase === 'grid' ? 0.25 + Math.random() * 0.04 : gear
    const f = 46 + revs * 92 + (k.boost > 0 ? 26 : 0)
    set(this.motor.osc[0].frequency, f)
    set(this.motor.osc[1].frequency, f * 1.503)
    set(this.motor.osc[2].frequency, f * 0.5)
    set(this.motor.filter.frequency, 260 + revs * 900 + (k.boost > 0 ? 700 : 0))
    set(this.motor.gain.gain, k.finished ? 0.03 : 0.085 + revs * 0.05)
    set(this.tyres.gain, k.drift && k.alt < 0.1 ? 0.07 + k.level * 0.02 : k.spin > 0 ? 0.1 : 0)
    set(this.tyres.filter, 2100 + k.level * 500 + Math.random() * 300)
    set(this.wind.gain, Math.max(0, v - 0.6) * 0.16)
    set(this.wind.filter, 300 + v * 700)
    this.tempo = k.lap >= game.track.laps - 1 && !k.finished ? 172 : 148
  }

  private chord(notes: Array<number>, gap: number, seconds: number, type: OscillatorType = 'square', volume = 0.12) {
    notes.forEach(
      (n, i) =>
        this.stops.length &&
        window.setTimeout(() => this.stops.length && blip(n, n, seconds, type, volume), i * gap * 1000),
    )
  }

  handle(e: GameEvent, game: Game) {
    if (e.type === 'count') return e.n ? blip(440, 440, 0.22, 'square', 0.22) : blip(880, 880, 0.6, 'square', 0.26)
    if (e.type === 'pop') return
    const mine = e.kart.human || (e.type === 'bump' && e.other.human)
    const d = e.kart.pos.distanceTo(game.player.pos)
    const v = mine ? 1 : Math.max(0, 1 - d / 60) * 0.45
    if (v < 0.03) return
    switch (e.type) {
      case 'hop':
        return blip(260, 520, 0.1, 'triangle', 0.25 * v)
      case 'land':
        return blip(150, 70, 0.08, 'triangle', 0.3 * v)
      case 'driftLevel':
        return blip(500 + 260 * (e.level ?? 1), 900 + 420 * (e.level ?? 1), 0.12, 'square', 0.13 * v)
      case 'miniturbo':
      case 'pad':
      case 'rocket':
      case 'trickLand':
        blip(180, 1300, 0.38, 'sawtooth', 0.16 * v)
        return blip(90, 420, 0.45, 'square', 0.1 * v)
      case 'leap':
        return blip(300, 900, 0.5, 'triangle', 0.2 * v)
      case 'fall':
        return blip(900, 90, 0.7, 'sine', 0.3 * v)
      case 'jet':
        return blip(2600, 700, 0.35, 'sine', 0.16 * v)
      case 'clack':
        blip(2200, 1700, 0.05, 'square', 0.16 * v)
        return blip(900, 700, 0.09, 'triangle', 0.3 * v)
      case 'sign':
        return mine ? this.chord([1319, 1760], 0.07, 0.09, 'triangle', 0.1) : undefined
      case 'trick':
        return mine ? this.chord([660, 880, 1320], 0.06, 0.12) : undefined
      case 'hit':
        blip(700, 60, 0.55, 'sawtooth', 0.22 * v)
        return blip(1100, 200, 0.4, 'square', 0.12 * v)
      case 'slip':
        return blip(900, 300, 0.6, 'sine', 0.3 * v)
      case 'wall':
        return blip(120, 50, 0.14, 'square', 0.25 * v)
      case 'bump':
        return blip(320, 150, 0.09, 'triangle', 0.35 * v)
      case 'box':
        return blip(1200, 2400, 0.14, 'triangle', 0.22 * v)
      case 'roulette':
        return mine
          ? this.chord(
              Array.from({ length: 13 }, (_, i) => 520 + ((i * 5) % 7) * 90),
              0.105,
              0.06,
              'square',
              0.07,
            )
          : undefined
      case 'gotItem':
        return mine ? this.chord([784, 1047, 1568], 0.07, 0.14) : undefined
      case 'use':
        if (e.item === 'estop') return this.chord([220, 180, 220, 180, 220, 180], 0.16, 0.16, 'sawtooth', 0.16)
        if (e.item === 'chips') return blip(3000, 400, 0.6, 'sawtooth', 0.12 * Math.max(v, 0.4))
        if (e.item === 'feed' || e.item === 'feed3') return blip(200, 1600, 0.45, 'sawtooth', 0.18 * v)
        return blip(900, 380, 0.16, 'square', 0.14 * v)
      case 'coating':
        return this.chord([523, 659, 784, 1047, 784, 1047, 1319], 0.075, 0.13, 'square', 0.12 * Math.max(v, 0.2))
      case 'lap':
        return mine
          ? this.chord(
              e.kart.lap === game.track.laps - 1 ? [880, 880, 1175, 880, 1175, 1568] : [784, 988, 1175],
              0.09,
              0.16,
            )
          : undefined
      case 'finish':
        return mine
          ? this.chord(
              e.kart.place <= 3 ? [523, 659, 784, 1047, 784, 1047, 1319, 1568] : [392, 370, 349, 330, 262],
              0.13,
              0.3,
              'square',
              0.15,
            )
          : undefined
      case 'stall':
        return blip(110, 35, 0.8, 'sawtooth', 0.25)
      case 'carry':
        return blip(300, 900, 1.3, 'sine', 0.2)
      case 'shortcut':
        return this.chord([988, 1319, 1976], 0.06, 0.14)
    }
  }

  dispose() {
    window.clearInterval(this.timer)
    this.stops.forEach((stop) => stop())
    this.stops = []
  }
}
