import { audio } from '../../../../core/sound'

/** What building sounds like: wood on wood, stones set down, a bell when it counts. All made on the spot. */

let hiss: AudioBuffer | null = null
let last = 0
const go = () => {
  const { ctx, out } = audio()
  if (!hiss) {
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const d = hiss.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  return { ctx, out, t: ctx.currentTime }
}
const tone = (f0: number, f1: number, s: number, vol: number, type: OscillatorType = 'sine', at = 0) => {
  const { ctx, out, t } = go()
  const [o, g] = [ctx.createOscillator(), ctx.createGain()]
  o.type = type
  o.frequency.setValueAtTime(f0, t + at)
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + at + s)
  g.gain.setValueAtTime(0.0001, t + at)
  g.gain.exponentialRampToValueAtTime(vol, t + at + 0.004)
  g.gain.exponentialRampToValueAtTime(0.0001, t + at + s)
  o.connect(g).connect(out)
  o.start(t + at)
  o.stop(t + at + s + 0.02)
}
const rush = (
  freq: number,
  q: number,
  s: number,
  vol: number,
  at = 0,
  type: BiquadFilterType = 'bandpass',
  to = freq,
) => {
  const { ctx, out, t } = go()
  const [b, f, g] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()]
  b.buffer = hiss
  f.type = type
  f.Q.value = q
  f.frequency.setValueAtTime(freq, t + at)
  f.frequency.exponentialRampToValueAtTime(to, t + at + s)
  g.gain.setValueAtTime(vol, t + at)
  g.gain.exponentialRampToValueAtTime(0.0001, t + at + s)
  b.connect(f).connect(g).connect(out)
  b.start(t + at, Math.random() * 0.5, s + 0.05)
}
/** Not more often than an ear can tell apart. */
const often = (gap: number) => {
  const n = performance.now()
  if (n - last < gap) return true
  last = n
  return false
}
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28]
const note = (n: number, base = 330) => base * 2 ** (SCALE[Math.max(0, Math.min(SCALE.length - 1, n))]! / 12)

export const sounds = {
  /** Something clicks into a good place. */
  snap: () => {
    if (often(45)) return
    tone(1500, 1150, 0.03, 0.05, 'triangle')
    rush(3600, 3, 0.018, 0.05)
  },
  /** One more bay, one more floor: a mallet on wood, higher every time. */
  knock: (n: number) => {
    if (often(28)) return
    const f = note(n, 210)
    tone(f, f * 0.93, 0.1, 0.16, 'triangle')
    tone(f * 2.76, f * 2.6, 0.045, 0.05)
    rush(1500, 2, 0.03, 0.1)
  },
  /** It stands. The bigger the deeper. */
  thud: (size: number) => {
    const f = 150 - Math.min(80, size * 7)
    tone(f, f * 0.42, 0.24 + size * 0.012, 0.36)
    rush(420, 0.8, 0.16, 0.2, 0, 'lowpass', 120)
    for (let i = 0; i < Math.min(5, 1 + size / 3); i++) {
      const k = note(3 + ((i * 2) % 5), 200)
      tone(k, k * 0.95, 0.08, 0.06, 'triangle', 0.05 + i * 0.055 + Math.random() * 0.012)
      rush(1700, 2, 0.025, 0.05, 0.05 + i * 0.055)
    }
  },
  /** Gone. */
  puff: () => {
    rush(1300, 0.6, 0.2, 0.14, 0, 'bandpass', 380)
    tone(300, 130, 0.13, 0.12, 'triangle')
  },
  /** Gravel under the hand while a path is drawn. */
  gravel: (n: number) => {
    if (often(42)) return
    rush(2400 + Math.random() * 1500, 1.5, 0.05, 0.075)
    if (n % 3 === 0) tone(note(Math.floor(n / 3) % 9, 160), 90, 0.05, 0.04, 'triangle')
  },
  stone: (n: number) => {
    if (often(50)) return
    rush(800 + Math.random() * 500, 2.5, 0.06, 0.13)
    tone(170 + (n % 5) * 14, 90, 0.07, 0.11, 'triangle')
  },
  splash: () => {
    rush(900, 0.8, 0.35, 0.14, 0, 'bandpass', 2600)
    tone(420, 900, 0.08, 0.05, 'sine', 0.03)
    tone(520, 1200, 0.07, 0.04, 'sine', 0.1)
  },
  no: () => {
    if (often(120)) return
    tone(170, 130, 0.09, 0.14, 'triangle')
    tone(150, 105, 0.12, 0.12, 'triangle', 0.09)
  },
  /** Points, one after another, each a step up. */
  bell: (n: number, at = 0, vol = 0.09) => {
    const f = note(n, 523)
    tone(f, f, 0.5, vol, 'sine', at)
    tone(f * 2.01, f * 2, 0.24, vol * 0.35, 'sine', at)
    tone(f * 4.1, f * 4.1, 0.07, vol * 0.2, 'sine', at)
  },
  /** The sum of it: a chord, the higher the better it was. */
  sum: (n: number, at = 0) => {
    const k = Math.min(6, Math.floor(n / 3))
    for (const [i, q] of [0, 2, 4].entries()) sounds.bell(k + q, at + i * 0.018, 0.07)
    if (n > 9) {
      for (const [i, q] of [k + 5, k + 7, k + 9].entries()) sounds.bell(q, at + 0.1 + i * 0.07, 0.05)
      rush(6000, 0.7, 0.7, 0.025, at + 0.08, 'highpass')
    }
  },
  /** A few of them are glad about it. */
  cheer: (at = 0) => {
    for (let i = 0; i < 6; i++) {
      const f = 210 + Math.random() * 210
      const t = at + Math.random() * 0.16
      tone(f, f * 1.42, 0.17 + Math.random() * 0.1, 0.016, 'triangle', t)
      tone(f * 1.42, f * 1.2, 0.2, 0.012, 'triangle', t + 0.17)
      rush(1100 + Math.random() * 700, 3, 0.22, 0.014, t)
    }
  },
  sour: (at = 0) => {
    tone(233, 220, 0.22, 0.08, 'triangle', at)
    tone(247, 233, 0.22, 0.06, 'triangle', at)
  },
  pack: () => {
    for (const [i, n] of [0, 2, 4, 7].entries()) sounds.bell(n, i * 0.075, 0.1)
    rush(5200, 0.7, 0.5, 0.03, 0.05, 'highpass')
  },
  goal: () => {
    for (const [i, n] of [0, 2, 4, 5, 7, 9, 10].entries()) sounds.bell(n, i * 0.085, 0.12)
    for (const n of [0, 4, 7]) sounds.bell(n, 0.75, 0.1)
  },
  over: () => {
    for (const [i, f] of [392, 330, 294, 262].entries()) tone(f, f * 0.99, 0.5, 0.11, 'triangle', i * 0.16)
  },
  pick: () => {
    if (often(30)) return
    tone(620, 760, 0.045, 0.07, 'triangle')
  },
  paper: () => rush(3000, 0.7, 0.13, 0.07, 0, 'bandpass', 5200),
  turn: (n: number) => {
    if (often(36)) return
    tone(note(n % 8, 300), note(n % 8, 280), 0.035, 0.05, 'triangle')
  },
  // ---- the place itself, all of it quiet
  anvil: (v: number) => {
    for (const [i, at] of [0, 0.34, 0.5].entries()) {
      tone(1870 - i * 60, 1840, 0.4, 0.022 * v, 'sine', at)
      tone(2960, 2900, 0.16, 0.012 * v, 'triangle', at)
    }
  },
  creak: (v: number) => {
    tone(148, 176, 0.5, 0.016 * v, 'sawtooth')
    tone(171, 140, 0.4, 0.012 * v, 'sawtooth', 0.55)
  },
  sawing: (v: number) => {
    rush(3300, 5, 1.1, 0.03 * v, 0, 'bandpass', 2300)
    tone(410, 330, 1.0, 0.008 * v, 'sawtooth')
  },
  wash: (v: number) => rush(700, 0.7, 1.5, 0.035 * v, 0, 'bandpass', 1300),
  cluck: (v: number) => {
    for (let i = 0; i < 3; i++)
      tone(520 + Math.random() * 90, 380, 0.05, 0.022 * v, 'triangle', i * 0.15 + Math.random() * 0.05)
    if (Math.random() < 0.4) tone(610, 900, 0.16, 0.024 * v, 'triangle', 0.5)
  },
  chirp: (v: number) => {
    const f = 2600 + Math.random() * 1500
    for (let i = 0; i < 2 + Math.random() * 4; i++)
      tone(f, f * (1.12 + Math.random() * 0.2), 0.055, 0.013 * v, 'sine', i * 0.1)
  },
  /** Words one cannot make out. */
  chat: (v: number) => {
    const f = 170 + Math.random() * 190
    let t = 0
    for (let i = 0; i < 4 + Math.random() * 5; i++) {
      const n = f * (0.88 + Math.random() * 0.3)
      const d = 0.07 + Math.random() * 0.08
      tone(n, n * (0.9 + Math.random() * 0.2), d, 0.013 * v, 'triangle', t)
      rush(900 + Math.random() * 900, 4, d, 0.011 * v, t)
      t += d + 0.015
    }
  },
  bark: (v: number) => {
    tone(320, 210, 0.07, 0.03 * v, 'square')
    tone(330, 200, 0.08, 0.03 * v, 'square', 0.17)
  },
}
