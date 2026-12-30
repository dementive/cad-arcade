import { audio, blip } from '../../../../core/sound'

/* What you hear while you drive, made on the spot. Horns, bells and beasts are recordings: ../../horns. */

/** A struck note that rings: bells, coins, metal. */
const ring = (
  f: number,
  sec = 0.5,
  vol = 0.14,
  parts: Array<[number, number]> = [
    [1, 1],
    [2.76, 0.4],
    [5.4, 0.2],
  ],
  late = 0,
) => {
  const { ctx, out } = audio()
  for (const [k, v] of parts) {
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = 'sine'
    o.frequency.value = f * k
    const t = ctx.currentTime + late
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol * v, t + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0001, t + sec / Math.sqrt(k))
    o.connect(g).connect(out)
    o.start(t)
    o.stop(t + sec)
  }
}
/** A puff of noise: steps, thuds, whooshes, crashes. */
export const puff = (f: number, sec = 0.1, vol = 0.2, type: BiquadFilterType = 'bandpass', to = f, late = 0, q = 1) => {
  const { ctx, out } = audio()
  const n = Math.ceil(ctx.sampleRate * sec)
  const b = ctx.createBuffer(1, n, ctx.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < n; i++) {
    d[i] = Math.random() * 2 - 1
  }
  const s = ctx.createBufferSource()
  s.buffer = b
  const w = ctx.createBiquadFilter()
  w.type = type
  w.Q.value = q
  const t = ctx.currentTime + late
  w.frequency.setValueAtTime(f, t)
  w.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + sec)
  const g = ctx.createGain()
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + sec)
  s.connect(w).connect(g).connect(out)
  s.start(t)
}
const later = (ms: number, f: () => void) => void setTimeout(f, ms)

export const sfx = {
  click: () => blip(520, 760, 0.05, 'triangle', 0.1),
  no: () => {
    blip(190, 150, 0.09, 'triangle', 0.14)
    later(80, () => blip(150, 120, 0.12, 'triangle', 0.14))
  },
  coin: (n = 1) => {
    for (let i = 0; i < Math.min(5, n); i++) {
      ring(
        1560 + i * 90,
        0.35,
        0.08,
        [
          [1, 1],
          [1.5, 0.5],
        ],
        i * 0.055,
      )
      ring(2093 + i * 90, 0.5, 0.06, [[1, 1]], i * 0.055 + 0.05)
    }
  },
  good: () => {
    ring(660, 0.35, 0.08, [
      [1, 1],
      [2, 0.3],
    ])
    ring(
      990,
      0.5,
      0.08,
      [
        [1, 1],
        [2, 0.3],
      ],
      0.08,
    )
  },
  bad: () => {
    blip(330, 240, 0.16, 'triangle', 0.12)
    later(130, () => blip(250, 150, 0.3, 'triangle', 0.12))
  },
  up: () =>
    [523, 659, 784, 1047].forEach((f, i) =>
      ring(
        f,
        0.5,
        0.09,
        [
          [1, 1],
          [2, 0.35],
          [3, 0.12],
        ],
        i * 0.09,
      ),
    ),
  win: () => {
    ;[392, 523, 659, 784, 659, 784, 1047].forEach((f, i) =>
      ring(
        f,
        0.9,
        0.11,
        [
          [1, 1],
          [2, 0.4],
          [3, 0.2],
        ],
        i * 0.13,
      ),
    )
    ;[262, 330, 392].forEach((f) =>
      ring(
        f,
        2.4,
        0.08,
        [
          [1, 1],
          [2, 0.4],
        ],
        0.95,
      ),
    )
  },
  jump: () => {
    puff(260, 0.1, 0.22, 'lowpass', 620)
    ring(168, 0.16, 0.07, [
      [1, 1],
      [2.7, 0.25],
    ])
  },
  land: (v: number) => {
    puff(300, 0.12, Math.min(0.4, 0.1 + v * 0.06), 'lowpass', 90)
  },
  splash: () => {
    puff(900, 0.5, 0.25, 'bandpass', 260, 0, 0.5)
    puff(2600, 0.3, 0.08)
  },
  whoosh: () => puff(300, 0.45, 0.2, 'bandpass', 1500, 0, 0.7),
  thud: (v = 1) => {
    blip(130, 48, 0.16, 'sine', 0.4 * v)
    puff(500, 0.08, 0.2 * v, 'lowpass', 120)
  },
  crunch: () => {
    puff(1800, 0.35, 0.4, 'bandpass', 240, 0, 0.6)
    blip(180, 40, 0.35, 'sawtooth', 0.2)
    ring(230, 0.6, 0.16, [
      [1, 1],
      [2.4, 0.8],
      [5.1, 0.6],
    ])
  },
  perfect: (n: number) =>
    ring(784 * 2 ** (Math.min(n, 12) / 12), 0.5, 0.11, [
      [1, 1],
      [2, 0.5],
      [3, 0.2],
    ]),
  tick: (v = 1) => puff(4200, 0.018, 0.1 * v, 'bandpass', 3000, 0, 3),
  /** A snail making way. */
  squish: () => {
    puff(420, 0.24, 1.1, 'lowpass', 150, 0, 4)
    puff(1100, 0.13, 0.5, 'bandpass', 480, 0.07, 2.5)
    puff(280, 0.2, 1.1, 'lowpass', 620, 0.17, 4)
  },
}
