// The sounds of Interference Fit.
import { audio, blip } from '../../core/sound'
import type { Happening } from './sim'
import { YOU } from './sim'

const tone = (f: number, at: number, len: number, vol: number, type: OscillatorType = 'sine', to = f) => {
  const { ctx, out } = audio()
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  const t = ctx.currentTime + at
  o.type = type
  o.frequency.setValueAtTime(f, t)
  o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + len)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.012, len / 4))
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.connect(g).connect(out)
  o.start(t)
  o.stop(t + len + 0.03)
}
/** A step up every time you take something soon after the last. */
const LADDER = [392, 440, 494, 587, 659, 784, 880, 988, 1175]

export class Sounds {
  private run = 0
  private last = 0
  private readonly quiet = new Map<string, number>()
  /** No more than one of a kind in so many milliseconds. */
  private may(what: string, ms: number) {
    const now = performance.now()
    if (now - (this.quiet.get(what) ?? 0) < ms) {
      return false
    }
    this.quiet.set(what, now)
    return true
  }
  ui(what: 'grab' | 'snap' | 'cancel' | 'flip' | 'pause' | 'resume' | 'start' | 'share', n = 0) {
    if (what === 'share') {
      blip(420 + n * 130, 480 + n * 150, 0.05, 'triangle', 0.14)
    }
    if (what === 'grab') {
      blip(300, 380, 0.05, 'triangle', 0.14)
    }
    if (what === 'snap' && this.may('snap', 45)) {
      blip(1500, 1250, 0.028, 'triangle', 0.13)
    }
    if (what === 'cancel') {
      blip(210, 150, 0.09, 'triangle', 0.16)
    }
    if (what === 'flip') {
      tone(240, 0, 0.32, 0.09, 'triangle', 620)
      tone(1900, 0.3, 0.05, 0.05, 'triangle', 1500)
    }
    if (what === 'pause') {
      tone(520, 0, 0.09, 0.12, 'triangle')
      tone(390, 0.09, 0.14, 0.12, 'triangle')
    }
    if (what === 'resume') {
      tone(390, 0, 0.09, 0.12, 'triangle')
      tone(520, 0.09, 0.14, 0.12, 'triangle')
    }
    if (what === 'start') {
      ;[392, 494, 587, 784].forEach((f, i) => tone(f, i * 0.075, 0.2, 0.13, 'triangle'))
    }
  }
  handle(e: Happening, seen: (cell: number) => boolean) {
    if (e.type === 'push') {
      if (e.push.who === YOU) {
        // Boots: more of them for more people.
        const n = Math.min(9, 2 + Math.floor(Math.sqrt(e.n) / 2))
        for (let i = 0; i < n; i++) {
          tone(170 + (i % 2) * 50 + Math.random() * 25, i * 0.055, 0.045, 0.1, 'triangle', 80)
        }
      } else if (e.push.target === YOU && e.push.age === 0 && this.may('alarm', 4000)) {
        tone(660, 0, 0.09, 0.1, 'triangle', 640)
        tone(520, 0.1, 0.12, 0.1, 'triangle', 500)
      }
      return
    }
    if (e.type === 'take') {
      if (e.who === YOU) {
        if (!this.may('take', 70)) {
          return
        }
        // Up the ladder while it goes well, and no louder for being fast.
        const now = performance.now()
        this.run = now - this.last < 1600 ? (this.run + 1) % LADDER.length : 0
        const soft = now - this.last < 400 ? 0.5 : 1
        this.last = now
        tone(120, 0, 0.13, 0.2 * soft, 'sine', 55)
        tone(LADDER[this.run]!, 0.02, 0.13, 0.09 * soft, 'triangle')
        if (e.before >= 0) {
          tone(LADDER[this.run]! * 1.5, 0.07, 0.2, 0.07 * soft, 'triangle')
        }
      } else if (e.before === YOU) {
        if (!this.may('lose', 180)) {
          return
        }
        tone(300, 0, 0.26, 0.13, 'triangle', 110)
        tone(150, 0.05, 0.3, 0.12, 'sine', 60)
      } else if (seen(e.cell) && this.may('far', 420)) {
        tone(190, 0, 0.09, 0.022, 'sine', 100)
      }
    }
    if (e.type === 'group' && e.who === YOU) {
      ;[523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12 + i * 0.07, 0.24, 0.11, 'triangle'))
    }
    if (e.type === 'broken' && e.who === YOU) {
      ;[440, 349].forEach((f, i) => tone(f, i * 0.12, 0.2, 0.09, 'triangle'))
    }
    if (e.type === 'cut' && e.by === YOU) {
      ;[784, 988, 1175].forEach((f, i) => tone(f, i * 0.05, 0.16, 0.09, 'triangle'))
    }
    if (e.type === 'out' && e.who !== YOU) {
      if (e.by === YOU) {
        ;[330, 440, 554, 659].forEach((f, i) => tone(f, 0.05 + i * 0.09, 0.24, 0.12, 'triangle'))
      } else if (this.may('out', 1500)) {
        ;[330, 262].forEach((f, i) => tone(f, i * 0.13, 0.18, 0.03, 'triangle'))
      }
    }
    if (e.type === 'end') {
      ;(e.who === YOU ? [523, 659, 784, 1047, 784, 1047, 1319] : [392, 370, 349, 262]).forEach((f, i) =>
        tone(f, 0.2 + i * 0.12, 0.34, 0.15, 'triangle'),
      )
    }
  }
}
