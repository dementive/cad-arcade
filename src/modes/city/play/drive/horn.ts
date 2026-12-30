import { must } from '../../../../core/must'
import { beep, load, once, type Spot, Tone } from '../../ui/horns'
import { sfx } from './sfx'
import { type Kind, manner, type Own } from './rides'

/* Who sounds like what when somebody presses the horn. */

interface Held {
  hold: Tone['name']
  rate?: number
  vol?: number
  least?: number
  wind?: number
  bell?: boolean
}
type Horn = Held | { hit: 'bell' | 'bark' | 'moo' | 'squish'; every: number; rate?: number; vol?: number } | null
const PLAIN: Record<Kind, Horn> = {
  bike: { hit: 'bell', every: 0.75 },
  car: { hold: 'small' },
  van: { hold: 'car', rate: 0.96 },
  sport: { hold: 'sport' },
  taxi: { hold: 'taxi' },
  bus: { hold: 'bus' },
  lorry: { hold: 'truck', vol: 0.62 },
  ambulance: { hold: 'hilo', least: 1 },
  tuk: { hold: 'small', rate: 1.24, vol: 0.44 },
  digger: { hold: 'single', rate: 0.72 },
  snow: { hold: 'single', rate: 1.24, vol: 0.44 },
  boat: { hold: 'boat' },
  train: { hold: 'train', vol: 0.62, least: 0.3, bell: true },
  heli: null,
}
const isKind = (k: string): k is Kind => Object.hasOwn(PLAIN, k)
const hornOf = (kind: Kind, own?: Own): Horn => {
  switch (manner(own).voice) {
    case 'moo':
      return { hit: 'moo', every: 2.3, vol: 0.55 }
    case 'woof':
      return { hit: 'bark', every: 0.55 }
    case 'squish':
      return { hit: 'squish', every: 0.6 }
    case 'bell':
      return PLAIN.bike
    case 'siren':
      return /fire/i.test(must(own, 'own').name)
        ? { hold: 'single', wind: 0.5, rate: 1.38, least: 0.9 }
        : { hold: 'hilo', rate: 0.94, least: 1.05 }
    case 'tune':
      return { hold: 'tune', vol: 0.42, least: 1.86 }
    case 'deep':
      return PLAIN.digger
    case undefined:
      break
  }
  // A local that is no small car has no small car's horn.
  return kind === 'car' && own && !/hatchback|wee|kart/i.test(own.name) ? PLAIN.van : PLAIN[kind]
}

/** The one under your thumb: as long as it is pressed. */
export class Thumb {
  private who: unknown
  private horn: Horn = null
  private rate = 1
  private now: Tone | null = null
  private wait = 0
  private bells = 0
  private down = false
  step(dt: number, down: boolean, kind: Kind, rig: { own?: Own | undefined; p: Spot }) {
    if (rig !== this.who) {
      this.stop()
      this.who = rig
      const h = (this.horn = hornOf(kind, rig.own))
      // No two of them left the factory quite alike.
      this.rate = 0.97 + Math.random() * 0.06
      if (h && 'hold' in h) {
        void load(h.hold).catch(() => {})
        if (h.bell) {
          void load('bronze').catch(() => {})
        }
      } else if (h && h.hit !== 'squish') {
        void load(h.hit).catch(() => {})
      }
    }
    const h = this.horn
    this.wait -= dt
    if (h && 'hold' in h) {
      const rate = this.rate * (h.rate ?? 1)
      if (down && (!this.down || this.now?.over)) {
        const was = this.now
        this.now = new Tone(h.hold, {
          vol: h.vol ?? 0.5,
          rate,
          least: h.least,
          wind: h.wind !== undefined ? Math.max(h.wind, was?.rate ?? 0) : undefined,
        })
        was?.cut()
        if (h.bell) {
          this.bells = 5
        }
      }
      if (down) {
        this.now?.keep()
      } else {
        this.now?.stop()
      }
      if (h.bell && this.bells > 0 && this.wait <= 0) {
        if (!down) {
          this.bells--
        }
        this.wait = 0.62
        void once('bronze', { vol: 0.2 })
      }
    } else if (h && down && this.wait <= 0) {
      this.wait = h.every
      if (h.hit === 'squish') {
        sfx.squish()
      } else {
        void once(h.hit, { vol: h.vol ?? 0.42, rate: this.rate * (0.985 + Math.random() * 0.03) })
      }
    }
    this.down = down
  }
  stop() {
    this.now?.stop()
    this.now = null
    this.bells = 0
    this.down = false
  }
}

/** Somebody else's, from where they stand: short, twice, or as long as they are cross. */
export const honk = (o: Spot & { kind: string; id: number }) => {
  const h = (isKind(o.kind) ? PLAIN[o.kind] : undefined) ?? PLAIN.car
  if (h && 'hit' in h) {
    return void once('bell', { vol: 0.3, at: o })
  }
  const pick: Held =
    o.kind === 'car' && o.id % 3 !== 0 ? { hold: o.id % 3 > 1 ? 'car' : 'taxi' } : (h ?? { hold: 'car' })
  const at = { x: o.x, y: o.y, z: o.z }
  const rate = (pick.rate ?? 1) * (0.94 + ((o.id * 7) % 13) * 0.01)
  const vol = (pick.vol ?? 0.5) * 0.62
  const mood = Math.random()
  if (o.kind === 'ambulance') {
    return void beep('car', { at, vol, rate, sec: 0.4 })
  }
  beep(pick.hold, { at, vol, rate, sec: mood < 0.4 ? 0.14 : mood < 0.75 ? 0.32 : 0.7 })
  if (mood < 0.4) {
    setTimeout(() => beep(pick.hold, { at, vol, rate, sec: 0.24 }), 260)
  }
}
