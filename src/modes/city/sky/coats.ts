/* The hats and umbrellas people on the ground wear in the weather they are in. */
import type { Outfit } from '../biomes/kits/locals'
import { can, hoop, orb, WHITE } from '../biomes/kits/rolling'
import { merge } from '../render/models'
import { hash } from '../sim/geom'
import type { Air } from './weather'

type Hat = NonNullable<Outfit['hat']>
const hat = (name: string, model: Hat['model']): Hat => ({ name, share: 1, colors: [], model })
const CAP = hat('Wool hat', () =>
  merge([
    orb(-0.004, 0, 0.368, 0.09, 0.09, 0.08, WHITE),
    hoop(0, 0, 0.352, 0.043, 0.011, WHITE),
    orb(-0.004, 0, 0.414, 0.03, 0.03, 0.03, WHITE),
  ]),
)
const HOOD = hat('Hood', () =>
  merge([orb(-0.012, 0, 0.352, 0.104, 0.1, 0.112, WHITE), hoop(0, 0, 0.29, 0.036, 0.013, WHITE)]),
)
const STRAW = hat('Sun hat in a heat wave', () =>
  merge([
    can(0, 0, 0.368, 0.1, 0.008, 'z', WHITE, 14, 0, 0.09),
    orb(0, 0, 0.375, 0.094, 0.094, 0.075, WHITE),
    can(0, 0, 0.379, 0.05, 0.014, 'z', '#5b6b7c', 12),
  ]),
)
const WARM = ['#7a2f35', '#2f4a6b', '#3f5a45', '#c06a2c', '#4a4552', '#8a6a4a', '#27303d', '#a33c3c', '#5b7f95']
const WOOL = ['#c8342f', '#e8a02c', '#f0ece2', '#2f6fb0', '#5a4a6a', '#3f8f4a']
const RAINY = ['#e8b92e', '#e8b92e', '#2f5f9a', '#c8452f', '#3f7d6a', '#e4dcc8']
const LIGHT = ['#f4f0e6', '#cfe0ea', '#f3dcb8', '#f0c9bd', '#d9e6cb', '#ffffff']
const one = (l: Array<string>, id: number, k: number) => l[Math.floor(hash(id, k) * l.length)]!

/** Who owns an umbrella. */
export const brolly = (id: number) => (id * 0.618034) % 1 < 0.72
/** What somebody puts on before they go out into this, over what they wear anyway. Null: that will do. */
export const coat = (a: Air, id: number, own: Outfit | null, afoot: boolean): Outfit | null => {
  if (a.snow > 0.15 || a.white > 0.35) {
    return {
      shirt: one(WARM, id, 61),
      hat: own?.hat ?? (hash(id, 67) < 0.75 ? CAP : null),
      color: own?.hat ? own.color : one(WOOL, id, 71),
    }
  }
  if (a.rain > 0.2) {
    // Under an umbrella most of them stay as they are.
    const under = afoot && brolly(id) && a.wind < 0.82
    if (hash(id, 73) > (under ? 0.3 : 0.8)) {
      return null
    }
    const c = one(RAINY, id, 79)
    return { shirt: c, hat: under ? (own?.hat ?? null) : HOOD, color: under ? (own?.color ?? c) : c }
  }
  if (a.heat > 0.4) {
    return {
      shirt: one(LIGHT, id, 83),
      hat: own?.hat ?? (hash(id, 89) < 0.45 ? STRAW : null),
      color: own?.hat ? own.color : hash(id, 97) < 0.6 ? '#ecd08a' : '#fbf0d0',
    }
  }
  return null
}
