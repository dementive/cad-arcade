import { audio } from '../../core/sound'
import type { Event, Sim } from './sim'
import type { AlienId } from './tables'

/** Four chords, two bars each. The lightning keeps to them. */
const CHORDS = [
  [45, 57, 60, 64, 69],
  [41, 57, 60, 65, 69],
  [43, 55, 59, 62, 67],
  [40, 55, 59, 64, 67],
]
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

export class LineAudio {
  musicOn = localStorage.getItem('arcade.line.music') !== '0'
  private readonly music: GainNode
  private readonly fx: GainNode
  private readonly hiss: AudioBuffer
  private readonly last = new Map<string, number>()
  private readonly timer: number = 0
  private next = 0
  private beat = 0
  /** 0 quiet, 1 wave, 2 boss. */
  mood = 0

  constructor() {
    const { ctx, out } = audio()
    this.music = ctx.createGain()
    this.music.gain.value = this.musicOn ? 0.5 : 0
    const press = ctx.createDynamicsCompressor()
    press.threshold.value = -20
    press.ratio.value = 6
    this.fx = ctx.createGain()
    this.fx.gain.value = 0.85
    this.music.connect(out)
    this.fx.connect(press).connect(out)
    this.hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const d = this.hiss.getChannelData(0)
    for (let i = 0; i < d.length; i++) {
      d[i] = Math.random() * 2 - 1
    }
    this.next = ctx.currentTime + 0.1
    this.timer = window.setInterval(() => this.schedule(), 70)
  }

  private tone(
    f: number,
    len: number,
    vol: number,
    {
      type = 'sine',
      to = f,
      at = 0,
      bus = this.fx,
      attack = 0.006,
      cut = 0,
    }: { type?: OscillatorType; to?: number; at?: number; bus?: AudioNode; attack?: number; cut?: number } = {},
  ) {
    const { ctx } = audio()
    const t = Math.max(ctx.currentTime, at !== 0 ? at : ctx.currentTime)
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(Math.max(20, f), t)
    if (to !== f) {
      o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len)
    }
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    if (cut !== 0) {
      const l = ctx.createBiquadFilter()
      l.type = 'lowpass'
      l.frequency.value = cut
      o.connect(l).connect(g)
    } else {
      o.connect(g)
    }
    g.connect(bus)
    o.start(t)
    o.stop(t + len + 0.03)
  }
  private air(
    len: number,
    vol: number,
    from: number,
    to: number,
    {
      type = 'bandpass',
      at = 0,
      bus = this.fx,
      q = 1,
    }: { type?: BiquadFilterType; at?: number; bus?: AudioNode; q?: number } = {},
  ) {
    const { ctx } = audio()
    const t = Math.max(ctx.currentTime, at !== 0 ? at : ctx.currentTime)
    const s = ctx.createBufferSource()
    s.buffer = this.hiss
    s.loop = true
    const f = ctx.createBiquadFilter()
    f.type = type
    f.Q.value = q
    f.frequency.setValueAtTime(from, t)
    f.frequency.exponentialRampToValueAtTime(to, t + len)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.04, len * 0.3))
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    s.connect(f)
      .connect(g)
      .connect(this.fx === bus ? this.fx : bus)
    s.start(t, Math.random())
    s.stop(t + len + 0.03)
  }
  /** The same sound not more often than this. */
  private may(id: string, gap: number) {
    const t = audio().ctx.currentTime
    if (t - (this.last.get(id) ?? -9) < gap) {
      return false
    }
    this.last.set(id, t)
    return true
  }
  private chord() {
    return CHORDS[Math.floor(this.beat / 16) % 4]!
  }

  handle(e: Event, sim: Sim) {
    if (e.type === 'lob') {
      if (this.may('lob', 0.09)) {
        this.tone(620, 0.16, 0.05, { type: 'triangle', to: 1240 })
      }
    } else if (e.type === 'burst') {
      if (!this.may('burst', 0.08)) {
        return
      }
      const low = e.tier >= 4 ? 0.7 : 1
      // Glass, going both ways.
      for (let i = 0; i < 4; i++) {
        this.tone((1500 + Math.random() * 2200) * low, 0.22 + Math.random() * 0.2, 0.028, {
          type: 'triangle',
          at: audio().ctx.currentTime + i * 0.018,
        })
      }
      this.tone(300 * low, 0.5, 0.05, { to: 900 * low, attack: 0.38 })
      this.tone(130 * low, 0.3, 0.2, { to: 48, at: audio().ctx.currentTime + 0.44 })
    } else if (e.type === 'swell') {
      if (!this.may('swell', 0.25)) {
        return
      }
      const big = e.swell.big > 1.4
      this.tone(big ? 42 : 60, big ? 1.6 : 0.9, big ? 0.5 : 0.26, { to: big ? 90 : 120, attack: 0.2 })
      this.air(big ? 1.9 : 1, big ? 0.16 : 0.07, 200, big ? 1400 : 900, { q: 0.7 })
    } else if (e.type === 'project') {
      if (!this.may('project', 0.12)) {
        return
      }
      for (let i = 0; i < 6; i++) {
        this.air(0.025, 0.09, 2600, 2000, { at: audio().ctx.currentTime + i * 0.035 })
      }
      this.tone(520, 0.4, 0.05, { type: 'triangle', to: 260 })
      this.tone(260, 0.4, 0.045, { type: 'triangle', to: 520, at: audio().ctx.currentTime + 0.42 })
    } else if (e.type === 'dot') {
      if (!this.may('dot', 0.2)) {
        return
      }
      this.tone(220, 1.1, 0.16, { to: 55 })
      this.tone(233, 1.1, 0.1, { to: 52, type: 'triangle' })
    } else if (e.type === 'collapse') {
      if (this.may('collapse', 0.15)) {
        this.tone(90, 0.12, 0.2, { to: 700 })
        if (e.dot.eat) {
          this.tone(70, 0.5, 0.3, { type: 'sawtooth', to: 45, cut: 260, at: audio().ctx.currentTime + 0.16 })
        }
      }
    } else if (e.type === 'eat') {
      if (this.may('eat', 0.05)) {
        this.tone(900, 0.2, 0.06, { to: 120 })
      }
    } else if (e.type === 'sing') {
      if (!this.may('sing', 0.12)) {
        return
      }
      const c = this.chord()
      const { ctx } = audio()
      const notes = e.solo ? [c[4]! + 12] : [c[2]!, c[3]!, c[4]!]
      for (const n of notes) {
        this.tone(hz(n), e.solo ? 0.8 : 0.34, e.solo ? 0.07 : 0.035, { type: 'sawtooth', cut: 1300, attack: 0.05 })
        this.tone(hz(n) * 1.006, e.solo ? 0.8 : 0.34, e.solo ? 0.05 : 0.025, {
          type: 'sawtooth',
          cut: 900,
          attack: 0.05,
        })
      }
      this.air(0.12, 0.09, 5200, 1700, { type: 'highpass', at: ctx.currentTime })
    } else if (e.type === 'hop') {
      if (e.n > 0 && this.may('hop', 0.035)) {
        this.tone(hz(this.chord()[1 + (e.n % 4)]! + 24), 0.09, 0.022, { type: 'square' })
      }
    } else if (e.type === 'fold') {
      if (e.tier === 5) {
        if (this.may('stitch', 0.07)) {
          this.air(0.03, 0.09, 1900, 900)
        }
      } else if (this.may('fold', 0.08)) {
        this.air(0.24, 0.13, 900, 4200, { q: 2 })
      }
    } else if (e.type === 'prick') {
      if (e.arm.tier === 5 ? !this.may('prick5', 0.08) : !this.may('prick', 0.06)) {
        return
      }
      this.tone(e.arm.tier === 5 ? 1500 : 2100, 0.08, e.arm.tier === 5 ? 0.02 : 0.05, { type: 'square', to: 300 })
      if (e.arm.tier !== 5) {
        this.tone(170, 0.16, 0.16, { to: 60 })
      }
    } else if (e.type === 'die') {
      if (e.a.k.boss) {
        for (let i = 0; i < 7; i++) {
          this.tone(180 - i * 14, 0.5, 0.2, {
            type: 'sawtooth',
            to: 40,
            cut: 700,
            at: audio().ctx.currentTime + i * 0.13,
          })
        }
        this.air(2, 0.25, 1800, 90)
      } else if (this.may('die', 0.045)) {
        const f: Record<AlienId, number> = {
          grey: 900,
          marine: 420,
          blob: 300,
          bit: 700,
          saucer: 1100,
          cloak: 640,
          tripod: 90,
          mother: 80,
        }
        this.tone(f[e.a.kind] * (0.92 + Math.random() * 0.16), 0.13, 0.055, {
          type: 'triangle',
          to: f[e.a.kind] * 0.35,
        })
        // Cash.
        if (this.may('coin', 0.1)) {
          this.tone(1980, 0.09, 0.012, { type: 'square', to: 2640 })
        }
      }
    } else if (e.type === 'land') {
      if (!this.may('land', e.a.k.boss ? 0 : 0.16)) {
        return
      }
      this.tone(e.a.k.boss ? 52 : 84, e.a.k.boss ? 0.5 : 0.16, e.a.k.boss ? 0.4 : 0.07, { to: 38 })
      this.air(0.08, 0.05, 2600, 900, { q: 2 })
    } else if (e.type === 'leak') {
      this.tone(196, 0.5, 0.2, { type: 'sawtooth', to: 98, cut: 1200 })
      this.tone(185, 0.5, 0.2, { type: 'sawtooth', to: 92, cut: 1200, at: audio().ctx.currentTime + 0.16 })
    } else if (e.type === 'stomp') {
      this.tone(70, 0.6, 0.5, { to: 28 })
      this.air(0.4, 0.2, 500, 80)
    } else if (e.type === 'wave') {
      const boss = sim.wave % 10 === 0
      const notes = boss ? [40, 40, 41, 40] : [57, 64, 69]
      notes.forEach((n, i) =>
        this.tone(hz(n), boss ? 0.45 : 0.2, boss ? 0.16 : 0.07, {
          type: 'sawtooth',
          cut: boss ? 700 : 1800,
          at: audio().ctx.currentTime + i * (boss ? 0.3 : 0.1),
        }),
      )
    } else if (e.type === 'clear') {
      ;[69, 72, 76, 81].forEach((n, i) =>
        this.tone(hz(n), 0.24, 0.06, { type: 'triangle', at: audio().ctx.currentTime + i * 0.08 }),
      )
    } else if (e.type === 'build') {
      this.tone(150, 0.16, 0.25, { to: 70 })
      // The clank of metal on metal when it lands.
      for (const [f, g] of [
        [1830, 0.045],
        [2760, 0.03],
        [3420, 0.02],
      ] as const) {
        this.tone(f, 0.16, g, { type: 'square', to: f * 0.96, at: audio().ctx.currentTime + 0.16 })
      }
      this.tone(90, 0.2, 0.3, { to: 45, at: audio().ctx.currentTime + 0.16 })
      this.air(0.1, 0.1, 2400, 1200)
      this.tone(hz(76), 0.3, 0.05, { type: 'triangle', at: audio().ctx.currentTime + 0.09 })
    } else if (e.type === 'upgrade') {
      ;(e.arm.tier > 3 ? [57, 64, 69, 73, 76, 81] : [64, 69, 73, 76]).forEach((n, i) =>
        this.tone(hz(n), 0.32, 0.055, { type: 'triangle', at: audio().ctx.currentTime + i * 0.055 }),
      )
    } else if (e.type === 'sell') {
      ;[76, 72, 65].forEach((n, i) =>
        this.tone(hz(n), 0.18, 0.06, { type: 'triangle', at: audio().ctx.currentTime + i * 0.09 }),
      )
    } else if (e.type === 'gift') {
      ;[72, 76, 79, 84].forEach((n, i) => this.tone(hz(n), 0.3, 0.05, { at: audio().ctx.currentTime + i * 0.1 }))
    } else if (e.type === 'yesterday') {
      this.air(1.3, 0.2, 4000, 200)
      this.tone(1200, 1.3, 0.1, { to: 90 })
    } else if (e.type === 'over') {
      ;(e.won ? [69, 73, 76, 81, 85, 88] : [57, 53, 50, 45]).forEach((n, i) =>
        this.tone(hz(n), e.won ? 0.6 : 0.9, 0.1, {
          type: e.won ? 'triangle' : 'sawtooth',
          cut: 1500,
          at: audio().ctx.currentTime + i * (e.won ? 0.12 : 0.28),
        }),
      )
    }
  }
  tick = () => this.tone(1250, 0.035, 0.03, { type: 'square' })
  no = () => {
    if (this.may('no', 0.15)) {
      this.tone(170, 0.14, 0.08, { type: 'square', to: 130, cut: 900 })
    }
  }
  /** His voice: a used one. */
  mumble(syllables: number) {
    const { ctx } = audio()
    if (!this.may('mumble', 0.6)) {
      return
    }
    for (let i = 0; i < Math.min(9, syllables); i++) {
      this.tone(108 + Math.random() * 60, 0.085, 0.04, {
        type: 'sawtooth',
        to: 92 + Math.random() * 60,
        cut: 640 + Math.random() * 500,
        at: ctx.currentTime + i * 0.095,
        attack: 0.02,
      })
    }
  }

  toggleMusic() {
    this.musicOn = !this.musicOn
    try {
      localStorage.setItem('arcade.line.music', this.musicOn ? '1' : '0')
    } catch {
      // Not kept, then.
    }
    this.music.gain.setTargetAtTime(this.musicOn ? 0.5 : 0, audio().ctx.currentTime, 0.05)
    return this.musicOn
  }

  /** Eighths at 120, a little ahead of time. Sparse between waves. */
  private schedule() {
    const { ctx } = audio()
    if (ctx.state !== 'running') {
      return
    }
    if (this.next < ctx.currentTime - 0.4) {
      this.next = ctx.currentTime + 0.05
    }
    while (this.next < ctx.currentTime + 0.2) {
      const k = this.beat
      const c = this.chord()
      const at = this.next
      const bus = this.music
      const s = k % 8
      if (k % 16 === 0) {
        for (const n of c.slice(1, 4)) {
          this.tone(hz(n), 4.2, 0.03, { type: 'sawtooth', cut: 420, at, bus, attack: 0.9 })
        }
      }
      if (this.mood > 0) {
        if (s === 0 || s === 3 || s === 6) {
          this.tone(hz(c[0]!), 0.24, 0.2, { type: 'triangle', at, bus })
        }
        if (s % 4 === 0) {
          this.tone(118, 0.15, 0.26, { to: 40, at, bus })
        }
        if (s % 2 === 1) {
          this.air(0.035, 0.028, 8000, 6500, { type: 'highpass', at, bus })
        }
        const arp = [1, 3, 2, 4, 3, 2, 4, 1][s]!
        if (this.mood > 1 || k % 32 < 24) {
          this.tone(hz(c[arp]! + 12), 0.16, 0.024, { type: 'square', cut: 1500, at, bus })
        }
        if (this.mood > 1 && s % 2 === 0) {
          this.tone(hz(c[0]! + (s === 6 ? 1 : 0)), 0.2, 0.08, { type: 'sawtooth', cut: 380, at, bus })
        }
      } else if (s === 0 || s === 5) {
        this.tone(hz(c[1 + ((k >> 3) % 4)]! + 12), 0.9, 0.028, { type: 'triangle', at, bus })
      }
      this.next += 0.25
      this.beat++
    }
  }
  dispose() {
    window.clearInterval(this.timer)
    this.music.disconnect()
    this.fx.disconnect()
  }
}
