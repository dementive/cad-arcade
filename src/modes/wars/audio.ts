import { audio, noise } from '../../core/sound'
import type { Event, Sim } from './sim'

/**
 * A fight is a lot of small noises. Each kind has a floor of silence after it, and they get quieter the further they
 * are from what you look at, so forty people hitting each other sounds like a fight and not like static.
 */
export class WarAudio {
  private readonly last = new Map<string, number>()
  private readonly hiss: AudioBuffer
  private readonly music: GainNode
  private readonly bus: GainNode
  private readonly crowd = noise(420, 'bandpass')
  private readonly timer: number = 0
  private next = 0
  private beat = 0
  private heat = 0
  private age = 0
  on = localStorage.getItem('arcade.wars.music') !== '0'

  constructor() {
    const { ctx, out } = audio()
    this.bus = ctx.createGain()
    this.bus.gain.value = 0.8
    const squash = ctx.createDynamicsCompressor()
    squash.threshold.value = -20
    squash.ratio.value = 5
    this.bus.connect(squash).connect(out)
    this.music = ctx.createGain()
    this.music.gain.value = this.on ? 0.34 : 0
    this.music.connect(out)
    this.hiss = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate)
    const d = this.hiss.getChannelData(0)
    for (let i = 0; i < d.length; i++) {
      d[i] = Math.random() * 2 - 1
    }
    this.next = ctx.currentTime + 0.1
    this.timer = window.setInterval(() => this.schedule(), 60)
  }
  toggle() {
    this.on = !this.on
    localStorage.setItem('arcade.wars.music', this.on ? '1' : '0')
    this.music.gain.setTargetAtTime(this.on ? 0.34 : 0, audio().ctx.currentTime, 0.05)
    return this.on
  }
  private ready(name: string, gap: number) {
    const now = audio().ctx.currentTime
    if (now - (this.last.get(name) ?? -9) < gap) {
      return false
    }
    this.last.set(name, now)
    return true
  }
  private tone(
    from: number,
    to: number,
    seconds: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
    out: AudioNode = this.bus,
  ) {
    const { ctx } = audio()
    const t = ctx.currentTime + delay
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(from, t)
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + seconds)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), t + 0.006)
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
    o.connect(g).connect(out)
    o.start(t)
    o.stop(t + seconds + 0.02)
  }
  private wash(
    cut: number,
    seconds: number,
    volume: number,
    type: BiquadFilterType = 'lowpass',
    delay = 0,
    to = cut,
    out: AudioNode = this.bus,
  ) {
    const { ctx } = audio()
    const t = ctx.currentTime + delay
    const s = ctx.createBufferSource()
    s.buffer = this.hiss
    s.loop = seconds > 0.55
    s.playbackRate.value = 0.85 + Math.random() * 0.3
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.setValueAtTime(cut, t)
    f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + seconds)
    const g = ctx.createGain()
    g.gain.setValueAtTime(Math.max(0.0002, volume), t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
    s.connect(f).connect(g).connect(out)
    s.start(t)
    s.stop(t + seconds)
  }
  /** Steel on steel: a few partials that do not belong together. */
  private clang(base: number, seconds: number, volume: number, delay = 0) {
    for (const [r, v] of [
      [1, 1],
      [2.76, 0.55],
      [5.4, 0.3],
      [8.9, 0.14],
    ] as const) {
      this.tone(base * r, base * r * 0.995, seconds / (0.6 + r * 0.25), 'sine', volume * v, delay)
    }
  }

  click(ok = true) {
    if (ok) {
      this.tone(620, 880, 0.07, 'triangle', 0.22)
    } else {
      this.tone(210, 150, 0.09, 'square', 0.07)
      this.tone(150, 110, 0.1, 'square', 0.07, 0.08)
    }
  }
  order(which: string) {
    // A whistle: up for go, flat for stay, down for home.
    const [a, b] = which === 'attack' ? [1500, 2300] : which === 'hold' ? [1800, 1800] : [2200, 1350]
    this.tone(a, b, 0.2, 'triangle', 0.13)
    this.tone(a * 1.02, b * 1.02, 0.2, 'sine', 0.1)
    if (which === 'hold') {
      this.tone(1800, 1800, 0.16, 'triangle', 0.13, 0.24)
    }
  }

  hear(events: Array<Event>, _sim: Sim, focus: number) {
    for (const e of events) {
      const at = 's' in e ? e.s : 'u' in e ? e.u.s : 'shot' in e ? e.shot.to.s : focus
      const v = Math.max(0.16, 1 - Math.abs(at - focus) / 120)
      const j = 0.92 + Math.random() * 0.16
      if (e.is === 'hire') {
        if (this.ready('hire', 0.1)) {
          this.wash(700, 0.12, 0.14 * v)
          this.tone(e.u.team !== 0 ? 300 : 440, e.u.team !== 0 ? 260 : 660, 0.12, 'triangle', 0.13 * v)
          if (e.u.k.role === 'heavy') {
            this.tone(90, 55, 0.35, 'triangle', 0.4 * v, 0.1)
          }
        }
      } else if (e.is === 'swing') {
        if (e.u.k.role === 'heavy' && this.ready('whoosh', 0.15)) {
          this.wash(300, 0.4, 0.09 * v, 'bandpass', 0.1, 1100)
        }
      } else if (e.is === 'contact') {
        if (e.big !== 0 && this.ready('slam', 0.09)) {
          if (e.u.k.id === 'programmer') {
            this.tone(1900 * j, 240, 0.3, 'sawtooth', 0.09 * v)
            this.tone(120, 45, 0.3, 'sine', 0.4 * v)
          } else {
            this.tone(130 * j, 42, 0.3, 'sine', 0.62 * v)
            this.wash(900, 0.2, 0.26 * v)
            this.clang(260 * j, 0.5, 0.07 * v)
          }
        }
      } else if (e.is === 'hurt') {
        if (e.by === 'coolant') {
          if (this.ready('wet', 0.12)) {
            this.wash(2600, 0.12, 0.06 * v, 'bandpass')
          }
        } else if (this.ready('hit', 0.055)) {
          const metal = e.u.k.robot === true || (e.u.k.role === 'heavy' && e.u.k.id !== 'oldhand')
          if (metal) {
            this.clang(560 * j, 0.16, 0.06 * v)
          } else {
            this.tone(230 * j, 90, 0.09, 'triangle', 0.24 * v)
            this.wash(1700, 0.05, 0.13 * v)
          }
          if (e.edge && this.ready('edge', 0.2)) {
            this.tone(1300 * j, 900, 0.06, 'square', 0.035 * v)
          }
        }
      } else if (e.is === 'shoot') {
        const { kind } = e.shot
        if (kind === 'punch' && this.ready('throw', 0.08)) {
          this.wash(1500, 0.13, 0.08 * v, 'bandpass', 0, 3200)
        } else if (kind === 'oilcan' && this.ready('oil', 0.09)) {
          this.tone(340 * j, 720, 0.09, 'sine', 0.17 * v)
        } else if ((kind === 'coolant' || kind === 'jet') && this.ready('jet', 0.13)) {
          this.wash(3400, 0.16, 0.055 * v, 'highpass')
        } else if (kind === 'probe' && this.ready('probe', 0.1)) {
          this.tone(2500, 1900, 0.05, 'square', 0.06 * v)
          this.wash(5000, 0.22, 0.12 * v, 'highpass', 0.01)
          this.tone(170, 60, 0.16, 'sine', 0.3 * v)
        } else if (kind === 'drone' && this.ready('drop', 0.12)) {
          this.tone(900 * j, 330, 0.3, 'sine', 0.06 * v)
        } else if (kind === 'rivet' && this.ready('rivet', 0.09)) {
          this.tone(420 * j, 160, 0.05, 'square', 0.05 * v)
          this.wash(3200, 0.05, 0.1 * v, 'bandpass')
        } else if (kind === 'screw' && this.ready('screw', 0.07)) {
          this.tone(1500 * j, 2300, 0.05, 'square', 0.022 * v)
        } else if (kind === 'grease' && this.ready('grease', 0.09)) {
          this.tone(210 * j, 420, 0.08, 'sine', 0.16 * v)
        } else if (kind === 'bucket' || kind === 'pallet') {
          this.tone(150, 420, 0.18, 'triangle', 0.18 * v)
          this.wash(900, 0.22, 0.14 * v, 'bandpass', 0.02, 2200)
        } else if (kind === 'drill') {
          this.tone(520 * j, 240, 0.16, 'triangle', 0.18 * v)
          this.wash(2600, 0.14, 0.08 * v, 'bandpass', 0, 900)
        } else if (kind === 'tailstock' || kind === 'bar') {
          this.tone(150 * j, 38, 0.32, 'sine', 0.6 * v)
          this.wash(1300, 0.24, 0.24 * v)
          if (kind === 'bar') {
            this.clang(700, 0.35, 0.05 * v)
          }
        }
      } else if (e.is === 'land') {
        if (e.shot.kind === 'drone' && this.ready('crate', 0.1)) {
          this.wash(1100, 0.16, 0.26 * v)
          this.tone(170 * j, 70, 0.14, 'triangle', 0.3 * v)
        } else if (e.shot.kind === 'pallet' && this.ready('pallet', 0.08)) {
          this.wash(900, 0.18, 0.28 * v)
          this.tone(210 * j, 80, 0.16, 'triangle', 0.32 * v)
        } else if (e.shot.kind === 'bucket') {
          for (let i = 0; i < 4; i++) {
            this.clang((1700 + Math.random() * 1200) * j, 0.12, 0.05 * v, i * 0.035)
          }
        }
      } else if (e.is === 'zap') {
        if (e.id === 'setter') {
          if (this.ready('setter', 0.09)) {
            this.tone(2300 * j, 1700, 0.04, 'square', 0.022 * v)
          }
        } else if (e.id === 'edm') {
          for (let i = 0; i < 5; i++) {
            this.wash(4200, 0.05, 0.2 * v, 'highpass', i * 0.045)
          }
          this.tone(95, 60, 0.35, 'sawtooth', 0.13 * v)
        } else if (e.id === 'waterjet') {
          this.wash(5200, 0.4, 0.2 * v, 'highpass', 0, 2600)
        } else {
          this.tone(1250, 210, 0.42, 'sawtooth', 0.075 * v)
          this.tone(90, 40, 0.35, 'sine', 0.4 * v)
        }
      } else if (e.is === 'down') {
        if (this.ready('down', 0.09)) {
          if (e.u.k.role === 'heavy') {
            this.tone(110, 32, 0.6, 'sine', 0.6 * v)
            this.wash(700, 0.5, 0.3 * v)
            this.clang(190, 0.8, 0.1 * v, 0.05)
          } else if (e.u.k.robot) {
            this.tone(900, 90, 0.4, 'square', 0.06 * v)
          } else {
            this.tone(330 * j, 130, 0.17, 'triangle', 0.15 * v)
            this.tone(120, 60, 0.12, 'sine', 0.3 * v, 0.16)
          }
        }
        // A coin for every one of theirs.
        if (e.u.team === 1 && this.ready('coin', 0.07)) {
          this.tone(1320, 1320, 0.05, 'square', 0.03)
          this.tone(1980, 1980, 0.09, 'square', 0.03, 0.05)
        }
      } else if (e.is === 'wall') {
        if (this.ready(`wall${e.team}`, 0.13)) {
          this.tone(e.team !== 0 ? 190 : 120, 50, 0.2, 'triangle', (e.team !== 0 ? 0.24 : 0.42) * (0.5 + v * 0.5))
          this.wash(600, 0.12, 0.16 * v)
        }
      } else if (e.is === 'tap') {
        if (this.ready('tap', 0.05)) {
          this.clang((1500 + Math.random() * 900) * j, 0.18, 0.06 * v)
          this.wash(1600, 0.06, 0.13 * v)
        }
      } else if (e.is === 'crash') {
        this.tone(140, 30, 0.5, 'sine', 0.8 * v)
        this.wash(1200, 0.35, 0.4 * v)
        this.clang(230, 1, 0.14 * v)
      } else if (e.is === 'vise') {
        this.tone(1500, 500, 0.6, 'sine', 0.05 * v)
      } else if (e.is === 'air') {
        this.wash(900, 0.55, 0.34 * v, 'bandpass', 0, 2600)
      } else if (e.is === 'slot' || e.is === 'turret') {
        if (e.team !== 0) {
          continue
        }
        if (e.is === 'turret' && !e.id) {
          this.tone(1320, 1980, 0.09, 'square', 0.04)
          this.wash(700, 0.16, 0.14)
          continue
        }
        this.clang(e.is === 'slot' ? 420 : 610, 0.4, 0.12)
        for (let i = 0; i < 4; i++) {
          this.wash(2200, 0.05, 0.12, 'bandpass', 0.1 + i * 0.07)
        }
      } else if (e.is === 'age') {
        const up = e.team === 0
        this.tone(70, 32, 0.9, 'sine', up ? 0.8 : 0.5, 0.75)
        this.wash(500, 0.9, up ? 0.45 : 0.28, 'lowpass', 0.45)
        const notes = up ? [523, 659, 784, 1047, 1319] : [392, 370, 349, 330]
        notes.forEach((f, i) => {
          this.tone(f, f, up ? 0.5 : 0.3, 'triangle', up ? 0.17 : 0.09, 0.12 + i * 0.11)
          if (up) {
            this.tone(f * 2, f * 2, 0.35, 'square', 0.022, 0.12 + i * 0.11)
          }
        })
      } else if (e.is === 'special') {
        if (e.id === 'key') {
          for (let i = 0; i < 9; i++) {
            this.wash(500, 0.13, 0.22, 'bandpass', 0.35 + i * 0.14, 1500)
          }
          this.clang(310, 1.3, 0.16, 0.3)
        } else if (e.id === 'rapid') {
          this.tone(180, 2100, 0.6, 'sawtooth', 0.09)
          this.tone(2100, 1750, 2.1, 'sawtooth', 0.055, 0.6)
          this.wash(3000, 2.1, 0.2, 'bandpass', 0.6)
        } else if (e.id === 'simul') {
          ;[523, 784, 1047, 1568].forEach((f, i) => this.tone(f, f * 1.5, 0.2, 'sawtooth', 0.06, i * 0.07))
        } else if (e.id === 'dark') {
          this.clang(90, 1.6, 0.4)
          this.tone(220, 36, 1.9, 'sawtooth', 0.12)
        } else {
          this.tone(2600, 500, 0.7, 'sine', 0.09)
        }
      } else if (e.is === 'lookout') {
        this.tone(e.team !== 0 ? 440 : 660, e.team !== 0 ? 330 : 990, 0.25, 'triangle', 0.13)
      } else if (e.is === 'late') {
        for (let i = 0; i < 3; i++) {
          this.tone(480, 480, 0.35, 'sawtooth', 0.08, i * 0.5)
        }
      } else if (e.is === 'claim') {
        this.tone(110, 28, 1.1, 'sine', 0.9)
        this.wash(700, 1, 0.5, 'lowpass', 0, 140)
        for (let i = 0; i < 6; i++) {
          this.tone(i % 2 !== 0 ? 620 : 830, i % 2 !== 0 ? 620 : 830, 0.16, 'square', 0.05, 0.25 + i * 0.17)
        }
      } else if (e.is === 'over') {
        this.tone(100, 26, 1.8, 'sine', 0.9)
        this.wash(900, 1.8, 0.5, 'lowpass', 0, 120)
        const won = e.winner === 0
        ;(won ? [523, 659, 784, 1047, 784, 1047, 1319] : [392, 349, 311, 233]).forEach((f, i) =>
          this.tone(f, f, won ? 0.32 : 0.6, 'triangle', 0.18, 0.7 + i * (won ? 0.13 : 0.28)),
        )
      }
    }
  }
  /** How much of a fight there is right now. */
  mood(sim: Sim) {
    const busy = sim.units.filter((u) => u.state === 'wind' || u.state === 'rest').length
    this.heat += (Math.min(1, busy / 14) - this.heat) * 0.03
    this.age = sim.sides[0].age
    this.crowd.gain.setTargetAtTime(0.018 + this.heat * 0.055, audio().ctx.currentTime, 0.2)
  }

  /** A work song: anvil, bass and a tune that picks up when the fight does. */
  private schedule() {
    const { ctx } = audio()
    if (ctx.state !== 'running') {
      return
    }
    if (this.next < ctx.currentTime - 0.3) {
      this.next = ctx.currentTime + 0.05
    }
    const roots = [38, 38, 41, 36, 38, 38, 43, 45]
    const tune = '62 . 65 . 69 . 67 65 . . 62 . 60 . 62 . 65 . 69 . 72 . 70 69 . . 67 . 65 . 67 .'.split(' ')
    const f = (m: number) => 440 * 2 ** ((m - 69) / 12)
    while (this.next < ctx.currentTime + 0.16) {
      const k = this.beat
      const d = Math.max(0, this.next - ctx.currentTime)
      const step = k % 16
      const root = roots[Math.floor(k / 16) % 8]!
      const hot = this.heat
      if (step % 8 === 0) {
        this.tone(95, 38, 0.17, 'sine', 0.6, d, this.music)
      }
      if (step % 8 === 4) {
        this.wash(1500, 0.1, 0.1 + hot * 0.12, 'highpass', d, 1500, this.music)
      }
      if (step === 6 || step === 14) {
        for (const r of [1, 2.7]) {
          this.tone(1180 * r, 1170 * r, 0.16, 'sine', 0.07 / r, d, this.music)
        }
      }
      if (hot > 0.25 && step % 2 === 0) {
        this.wash(7000, 0.03, 0.05, 'highpass', d, 7000, this.music)
      }
      if (step % 4 === 0 || step === 6 || step === 11) {
        this.tone(
          f(root),
          f(root),
          0.2,
          this.age > 2 ? 'sawtooth' : 'triangle',
          this.age > 2 ? 0.12 : 0.34,
          d,
          this.music,
        )
      }
      const n = tune[Math.floor(k / 2) % 32]!
      if (k % 2 === 0 && n !== '.' && Math.floor(k / 64) % 3 !== 2) {
        this.tone(
          f(+n),
          f(+n),
          0.22,
          this.age > 1 ? 'square' : 'triangle',
          this.age > 1 ? 0.03 + hot * 0.02 : 0.1 + hot * 0.04,
          d,
          this.music,
        )
      }
      this.next += 60 / (104 + this.age * 5 + hot * 10) / 4
      this.beat++
    }
  }
  /** Quiet while paused or in a menu. */
  hush(on: boolean) {
    this.crowd.gain.setTargetAtTime(0, audio().ctx.currentTime, 0.1)
    this.music.gain.setTargetAtTime(this.on ? (on ? 0.14 : 0.34) : 0, audio().ctx.currentTime, 0.15)
  }
  dispose() {
    clearInterval(this.timer)
    this.crowd.stop()
    this.music.disconnect()
    this.bus.disconnect()
  }
}
