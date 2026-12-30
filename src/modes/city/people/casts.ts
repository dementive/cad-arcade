import { must } from '../../../core/must'
import type { Look } from './look'
import type { Outfit } from '../biomes/kits/locals'
import { hash } from '../sim/geom'
import type { Agent } from '../sim/sim'
import { isShe, person } from './dress'
import type { Palette, Shape } from './figure'

/*
 * The people of the city. Everybody has a face, hair and colors of their own; what they are made of is one of these few dozen, so that a street full of them is only a few
 * things to draw. Who wears what follows from who they are, what they do today, where they live and the weather.
 */

const he = (cut: number, o: Partial<Look>): Partial<Look> => ({ sort: 'he', cut, old: false, ...o })
const she = (cut: number, o: Partial<Look>): Partial<Look> => ({ sort: 'she', cut, old: false, ...o })
const kid = (cut: number, o: Partial<Look>): Partial<Look> => ({ sort: 'kid', cut, old: false, ...o })
/** `dark`: hair that goes with dark skin, or with light. */
interface Cast {
  tag: string
  dark?: boolean | undefined
  look: Partial<Look>
}
const cast = (tag: string, look: Partial<Look>, dark?: boolean): Cast => ({ tag, look, dark })
const LIST: Array<Cast> = [
  cast('he', he(1, { like: 0, upper: 'shirt', lower: 'jeans', feet: 'sneaker' })),
  cast('he', he(2, { like: 1, upper: 'shirt', lower: 'trousers', feet: 'shoe', over: 'jacket', face: 'stubble' })),
  cast('he', he(11, { like: 2, upper: 'hoodie', lower: 'jeans', feet: 'sneaker', face: 'stubble' }), false),
  cast('he', he(16, { like: 3, upper: 'tee', lower: 'jeans', feet: 'boot', face: 'full' })),
  cast('he', he(10, { like: 3, upper: 'sweater', lower: 'trousers', feet: 'sneaker', glasses: 'round' }), true),
  cast('he', he(14, { like: 3, upper: 'shirt', lower: 'trousers', feet: 'shoe', over: 'cardigan' }), true),
  cast('he', he(7, { like: 0, upper: 'tee', lower: 'jeans', feet: 'sneaker', over: 'gilet' }), false),
  cast('she', she(3, { like: 0, upper: 'blouse', lower: 'jeans', feet: 'flat' }), false),
  cast('she', she(5, { like: 1, upper: 'tee', lower: 'dress', feet: 'flat' })),
  cast('she', she(4, { like: 3, upper: 'turtle', lower: 'skirt', feet: 'boot', glasses: 'square' })),
  cast('she', she(9, { like: 0, upper: 'hoodie', lower: 'slim', feet: 'sneaker' })),
  cast('she', she(6, { like: 2, upper: 'sweater', lower: 'jeans', feet: 'boot' })),
  cast('she', she(10, { like: 2, upper: 'tee', lower: 'trousers', feet: 'sneaker', over: 'cardigan' }), true),
  cast('she', she(12, { like: 4, upper: 'tee', lower: 'jeans', feet: 'boot', over: 'overall' })),
  cast('she', she(5, { like: 2, upper: 'blouse', lower: 'gown', feet: 'flat', hat: 'shawl' })),
  cast('she', she(13, { like: 4, upper: 'shirt', lower: 'trousers', feet: 'sneaker', bag: 'side' })),
  cast(
    'old he',
    he(8, {
      like: 2,
      old: true,
      upper: 'shirt',
      lower: 'trousers',
      feet: 'shoe',
      over: 'cardigan',
      glasses: 'round',
      face: 'stache',
    }),
  ),
  cast('old he', he(15, { like: 1, old: true, upper: 'shirt', lower: 'trousers', feet: 'shoe', over: 'vest' })),
  cast('old she', she(4, { like: 0, old: true, upper: 'blouse', lower: 'skirt', feet: 'flat', over: 'cardigan' })),
  cast(
    'old she',
    she(6, { like: 3, old: true, upper: 'sweater', lower: 'trousers', feet: 'sneaker', glasses: 'round' }),
  ),
  cast('kid he', kid(7, { like: 0, upper: 'tee', lower: 'shorts', feet: 'sneaker' })),
  cast('kid he', kid(6, { like: 1, upper: 'hoodie', lower: 'jeans', feet: 'sneaker' })),
  cast('kid she', kid(9, { like: 0, upper: 'tee', lower: 'dress', feet: 'flat' })),
  cast('kid she', kid(12, { like: 1, upper: 'hoodie', lower: 'jeans', feet: 'sneaker' })),
  cast('pupil he', kid(1, { like: 0, upper: 'shirt', lower: 'shorts', feet: 'sneaker', bag: 'pack' })),
  cast('pupil she', kid(9, { like: 0, upper: 'shirt', lower: 'skirt', feet: 'sneaker', bag: 'pack' })),
  cast(
    'cold he',
    he(1, { like: 1, upper: 'sweater', lower: 'trousers', feet: 'boot', over: 'coat', hat: 'beanie', scarf: '#fff' }),
  ),
  cast('cold he', he(1, { like: 0, upper: 'sweater', lower: 'jeans', feet: 'boot', over: 'puffer', hat: 'beanie' })),
  cast(
    'cold she',
    she(5, { like: 0, upper: 'turtle', lower: 'slim', feet: 'boot', over: 'coat', hat: 'beanie', scarf: '#fff' }),
  ),
  cast('cold she', she(3, { like: 3, upper: 'sweater', lower: 'jeans', feet: 'boot', over: 'puffer', scarf: '#fff' })),
  cast(
    'cold kid',
    kid(3, { like: 0, upper: 'sweater', lower: 'jeans', feet: 'boot', over: 'puffer', hat: 'beanie', scarf: '#fff' }),
  ),
  cast('wet he', he(1, { like: 0, upper: 'sweater', lower: 'jeans', feet: 'boot', over: 'rain', hat: 'bucket' })),
  cast('wet she', she(3, { like: 0, upper: 'sweater', lower: 'jeans', feet: 'boot', over: 'rain', hat: 'bucket' })),
  cast('wet kid', kid(1, { like: 0, upper: 'sweater', lower: 'jeans', feet: 'boot', over: 'rain', hat: 'bucket' })),
  cast('hot he', he(1, { like: 0, upper: 'tee', lower: 'shorts', feet: 'sneaker', hat: 'straw' })),
  cast('hot she', she(5, { like: 1, upper: 'tee', lower: 'dress', feet: 'flat', hat: 'straw' })),
  cast('hot kid', kid(1, { like: 1, upper: 'tee', lower: 'shorts', feet: 'sneaker', hat: 'cap' })),
  cast('suit he', he(2, { like: 1, over: 'suit', tie: '#fff', feet: 'shoe' })),
  cast('suit she', she(4, { like: 1, upper: 'blouse', lower: 'slim', feet: 'flat', over: 'suit' })),
  cast(
    'site he',
    he(1, { like: 4, upper: 'tee', lower: 'jeans', feet: 'boot', over: 'hivis', hat: 'hard', face: 'stubble' }),
  ),
  cast('site she', she(9, { like: 0, upper: 'tee', lower: 'jeans', feet: 'boot', over: 'hivis', hat: 'hard' })),
  cast('shop he', he(2, { like: 2, upper: 'shirt', lower: 'trousers', feet: 'shoe', over: 'apron' })),
  cast('shop she', she(4, { like: 0, upper: 'shirt', lower: 'jeans', feet: 'sneaker', over: 'apron' })),
  cast('cook he', he(1, { like: 4, upper: 'shirt', lower: 'trousers', feet: 'shoe', over: 'apron', hat: 'chef' })),
  cast('sport he', he(1, { like: 0, upper: 'tee', lower: 'shorts', feet: 'sneaker' })),
  cast('sport she', she(9, { like: 0, upper: 'tank', lower: 'slim', feet: 'sneaker' })),
  cast('ride he', he(1, { like: 0, upper: 'shirt', lower: 'jeans', feet: 'sneaker', hat: 'helmet' })),
  cast('ride she', she(3, { like: 0, upper: 'sweater', lower: 'slim', feet: 'sneaker', hat: 'helmet' })),
  // For whatever people wear on their heads where they come from: hair that stays under it.
  cast('hat he', he(1, { hat: 'own', like: 0, upper: 'shirt', lower: 'jeans', feet: 'boot' })),
  cast(
    'hat he',
    he(2, { hat: 'own', like: 4, upper: 'shirt', lower: 'trousers', feet: 'shoe', over: 'vest', face: 'stache' }),
  ),
  cast('hat she', she(5, { hat: 'own', like: 1, upper: 'blouse', lower: 'skirt', feet: 'flat' })),
  cast('hat she', she(3, { hat: 'own', like: 0, upper: 'shirt', lower: 'jeans', feet: 'boot' })),
  cast('hat kid', kid(1, { hat: 'own', like: 0, upper: 'tee', lower: 'shorts', feet: 'sneaker' })),
  // Where the houses are that one builds by hand.
  cast(
    'village he',
    he(1, { like: 0, upper: 'shirt', lower: 'trousers', feet: 'boot', over: 'vest', hat: 'flat', face: 'stache' }),
  ),
  cast(
    'village he',
    he(16, { like: 3, upper: 'shirt', lower: 'jeans', feet: 'boot', over: 'overall', hat: 'straw', face: 'full' }),
  ),
  cast(
    'village he',
    he(2, { like: 1, upper: 'shirt', lower: 'trousers', feet: 'shoe', over: 'apron', face: 'stubble' }),
    false,
  ),
  cast('village he', he(14, { like: 4, upper: 'shirt', lower: 'trousers', feet: 'boot', over: 'vest' }), true),
  cast('village he', he(11, { like: 2, upper: 'sweater', lower: 'trousers', feet: 'boot', face: 'beard' }), false),
  cast('village she', she(4, { like: 0, upper: 'blouse', lower: 'skirt', feet: 'flat', over: 'apron' })),
  cast('village she', she(5, { like: 1, upper: 'tee', lower: 'dress', feet: 'flat', hat: 'straw' })),
  cast('village she', she(12, { like: 4, upper: 'shirt', lower: 'jeans', feet: 'boot', over: 'overall' })),
  cast('village she', she(5, { like: 2, upper: 'blouse', lower: 'gown', feet: 'flat', hat: 'shawl' })),
  cast('village she', she(10, { like: 2, upper: 'blouse', lower: 'dress', feet: 'flat', over: 'cardigan' }), true),
  cast(
    'village old he',
    he(8, {
      like: 2,
      old: true,
      upper: 'shirt',
      lower: 'trousers',
      feet: 'shoe',
      over: 'cardigan',
      hat: 'flat',
      glasses: 'round',
      face: 'stache',
    }),
  ),
  cast(
    'village old she',
    she(4, { like: 3, old: true, upper: 'blouse', lower: 'skirt', feet: 'flat', over: 'cardigan', glasses: 'round' }),
  ),
  cast('village kid he', kid(7, { like: 0, upper: 'shirt', lower: 'shorts', feet: 'boot', over: 'vest', hat: 'flat' })),
  cast(
    'village kid he',
    kid(1, { like: 1, upper: 'tee', lower: 'jeans', feet: 'boot', over: 'overall', hat: 'straw' }),
  ),
  cast('village kid she', kid(12, { like: 0, upper: 'blouse', lower: 'dress', feet: 'flat' })),
  cast('village kid she', kid(9, { like: 1, upper: 'tee', lower: 'jeans', feet: 'boot', over: 'overall' })),
  cast(
    'village work he',
    he(16, { like: 4, upper: 'shirt', lower: 'trousers', feet: 'boot', over: 'apron', hat: 'flat', face: 'full' }),
  ),
  cast(
    'village work he',
    he(1, { like: 1, upper: 'shirt', lower: 'jeans', feet: 'boot', over: 'overall', hat: 'hard', face: 'stubble' }),
  ),
  cast(
    'village work she',
    she(9, { like: 0, upper: 'shirt', lower: 'jeans', feet: 'boot', over: 'overall', hat: 'hard' }),
  ),
  cast('village boss he', he(2, { like: 1, over: 'suit', tie: '#fff', feet: 'shoe', hat: 'top', face: 'stache' })),
  // Bare is a shirt of skin.
  cast('swim he', he(1, { like: 1, upper: 'tank', lower: 'shorts', feet: 'flat' })),
  cast(
    'swim he',
    he(16, { like: 3, upper: 'tank', lower: 'shorts', feet: 'flat', glasses: 'shades', face: 'stubble' }),
  ),
  cast('swim she', she(4, { like: 0, upper: 'tank', lower: 'shorts', feet: 'flat' })),
  cast('swim she', she(13, { like: 4, upper: 'tank', lower: 'shorts', feet: 'flat', glasses: 'shades' })),
  cast(
    'village boss she',
    she(4, { like: 1, upper: 'blouse', lower: 'slim', feet: 'flat', over: 'suit', glasses: 'round' }),
  ),
]
const BLANK = { skin: '#c98d63', hair: '#2a1d16', cut: 0, top: '#ffffff', legs: '#ffffff', shoes: '#4a2f1e' }
export const CASTS: Array<{ tag: string; dark?: boolean | undefined; look: Look; shape: Shape; skirt: boolean }> =
  LIST.map((c) => {
    const look: Look = { ...BLANK, ...c.look }
    const { shape } = person(look)
    delete shape.rings
    return { tag: c.tag, dark: c.dark, look, shape, skirt: ['skirt', 'dress', 'gown'].includes(shape.lower) }
  })
const tagged = new Map<string, Array<number>>()
CASTS.forEach((c, i) => tagged.set(c.tag, [...(tagged.get(c.tag) ?? []), i]))

const SKINS = ['#f1c9a5', '#f1c9a5', '#e8b890', '#e2ab82', '#c98d63', '#b57a50', '#a56b45', '#7c4c30', '#58351f']
const HAIRS = ['#2a1d16', '#4b2f1e', '#7a4a26', '#b57a3a', '#dcb06a', '#a23c1e', '#33241c', '#4b2f1e']
const TOPS = [
  '#b5503f',
  '#3f6d7f',
  '#c9973f',
  '#e4ddce',
  '#4d5f8f',
  '#6d7f4f',
  '#8f5575',
  '#40464f',
  '#b58a62',
  '#35705f',
  '#8d949a',
  '#2f3440',
  '#d9cdb8',
  '#a34a5a',
  '#5f86a8',
  '#c4b49a',
]
const LEGS = ['#2b3a48', '#3d5273', '#4a4238', '#5a6f8c', '#6b5a44', '#38383e', '#7a6a58', '#46554a', '#2f3f5f']
const OVERS = ['#6d4a34', '#33415a', '#55604a', '#7d4a4a', '#3a3a42', '#8a7a5c', '#4a5f6b', '#a37a4a']
const SHOES = ['#2a221c', '#4a2f1e', '#7a5230', '#e8e2d6', '#33383f', '#a33b30']
const WOOL = ['#c8342f', '#e8a02c', '#f0ece2', '#2f6fb0', '#5a4a6a', '#3f8f4a', '#d97a5a']
const APRONS = ['#4a6b5a', '#33415a', '#8a4a3a', '#c9a06a', '#3a3a42']
const EYES = ['#5a7f9c', '#5f8a6a', '#6b4a2c', '#7a5a34', '#4f6f8f', '#4a2c18']
const one = <T>(l: ReadonlyArray<T>, id: number, k: number): T => l[Math.floor(hash(id, k) * l.length)]!
const SHOPS = new Set(['shopkeeper', 'shop assistant', 'barista', 'waiter', 'baker'])
const SMART = new Set(['office worker', 'clerk', 'doctor', 'usher', 'verger', 'museum attendant'])
const HARD = new Set(['engineer', 'machinist', 'caretaker', 'farmer'])

/** One of those with that tag, with a skin that goes with it. */
const drawn = (id: number, tag: string) => {
  const skin = one(SKINS, id, 103)
  const dark = parseInt(skin.slice(3, 5), 16) < 0x70
  let list = must(tagged.get(tag))
  const fits = list.filter((i) => CASTS[i]!.dark === undefined || CASTS[i]!.dark === dark)
  if (fits.length !== 0) {
    list = fits
  }
  return { skin, dark, cast: one(list, id, 107) }
}
/** `bare`: the hat of where they come from is not on their head yet. */
export interface Role {
  cast: number
  ink: Palette
  bare?: boolean | undefined
}
/** What somebody has on. `own`: what they wear where they live; `air`: what they put on for the weather. */
/** What dressing somebody needs to know about them. */
export type Dressee = Pick<Agent, 'id' | 'age' | 'role' | 'title'> & {
  now: Pick<Agent['now'], 'what'>
  trip: { item: Pick<Agent['now'], 'what'> } | null
}
export const roleOf = (
  a: Dressee,
  own: Outfit | null,
  air: Outfit | null,
  how: 'walk' | 'ride' | 'jog' | 'site',
): Role => {
  const { id } = a
  const lady = isShe(id)
  const [x, small] = [lady ? 'she' : 'he', a.age < 13]
  const works = a.now.what === 'work' || a.trip?.item.what === 'work'
  const learns = a.role === 'pupil' && (a.now.what === 'school' || a.trip?.item.what === 'school')
  const hat = air?.hat?.name ?? ''
  // Where it is always winter they have our own woollen things on, not a hat over a shirt.
  const cold =
    (!!air && /Wool/.test(hat)) || (!!air && !air.hat && !own?.hat) || (!air && /Bobble|Fur/.test(own?.hat?.name ?? ''))
  const tag =
    how === 'site'
      ? `site ${x}`
      : how === 'ride'
        ? small
          ? `kid ${x}`
          : `ride ${x}`
        : how === 'jog'
          ? small
            ? `kid ${x}`
            : `sport ${x}`
          : hat === 'Hood'
            ? small
              ? 'wet kid'
              : `wet ${x}`
            : /Sun hat/.test(hat)
              ? small
                ? 'hot kid'
                : `hot ${x}`
              : cold
                ? small
                  ? 'cold kid'
                  : `cold ${x}`
                : (air ?? own)?.hat
                  ? small
                    ? 'hat kid'
                    : `hat ${x}`
                  : learns && a.age < 15
                    ? `pupil ${x}`
                    : small
                      ? `kid ${x}`
                      : works && a.title === 'cook'
                        ? lady
                          ? 'shop she'
                          : 'cook he'
                        : works && SHOPS.has(a.title)
                          ? `shop ${x}`
                          : works && SMART.has(a.title) && hash(id, 101) < 0.6
                            ? `suit ${x}`
                            : works && HARD.has(a.title) && hash(id, 101) < 0.45
                              ? `site ${x}`
                              : a.age > 64
                                ? `old ${x}`
                                : x
  const { skin, dark, cast } = drawn(id, tag)
  const { shape } = CASTS[cast]!
  const o = air ?? own
  const top = learns
    ? '#e4e8f0'
    : works && a.title === 'nurse'
      ? '#8fc3cf'
      : works && a.title === 'doctor'
        ? '#f0ede4'
        : o && !shape.over
          ? o.shirt
          : one(TOPS, id, 31)
  const legs = learns ? '#2c4a86' : works && a.title === 'nurse' ? '#8fc3cf' : one(LEGS, id, 109)
  const over = shape.over
  const one_ =
    over === 'suit'
      ? one(['#2b3350', '#3a3a42', '#4a4238', '#33415a', '#5b6068'], id, 113)
      : over === 'overall'
        ? one(['#4f6a8f', '#6b7f5a', '#8a5a3a'], id, 113)
        : over === 'hivis'
          ? one(['#e8762a', '#d8e23a'], id, 113)
          : over === 'apron'
            ? one(APRONS, id, 113)
            : over === 'rain'
              ? (air?.shirt ?? one(['#e8b92e', '#2f5f9a', '#c8452f'], id, 113))
              : (over === 'coat' || over === 'puffer') && air
                ? air.shirt
                : o && over
                  ? o.shirt
                  : one(OVERS, id, 113)
  const robe = shape.lower === 'dress' || shape.lower === 'gown'
  return {
    cast,
    bare: tag.startsWith('hat '),
    ink: {
      skin,
      hair:
        a.age > 64
          ? one(['#d8d4cc', '#b8b4ae', '#8d8f93'], id, 127)
          : dark
            ? one(['#1c1512', '#1c1c22', '#2a1d16'], id, 127)
            : one(HAIRS, id, 127),
      eyes: one(EYES, id, 131),
      top: over === 'suit' ? one(['#f4f0e8', '#dfe8f0', '#f0e4dc'], id, 137) : top,
      legs: over === 'suit' || over === 'overall' ? one_ : robe ? top : legs,
      shoes: one(SHOES, id, 139),
      over: one_,
      hat:
        shape.hat === 'chef'
          ? '#f4f2ec'
          : shape.hat === 'hard'
            ? one(['#f0c030', '#f4f0e6', '#d8432f'], id, 149)
            : shape.hat === 'straw'
              ? '#e0c078'
              : shape.hat === 'bucket'
                ? one_
                : shape.hat === 'shawl'
                  ? one(['#c9b8a0', '#7a8fa3', '#a3677a', '#3f4a5f', '#8a9a78'], id, 149)
                  : shape.hat === 'beanie'
                    ? ((air ?? own)?.color ?? one(WOOL, id, 149))
                    : one(WOOL, id, 149),
      extra: one(WOOL, id, 151),
      bag: one(['#c8553d', '#2f6fb0', '#3f7d6a', '#7a5236', '#5a4a6a'], id, 157),
    },
  }
}
/** Somebody in the water, and what they have on for it. */
export const bather = (id: number, hue: string): Role => {
  const lady = isShe(id)
  const { skin, dark, cast } = drawn(id, `swim ${lady ? 'she' : 'he'}`)
  return {
    cast,
    ink: {
      skin,
      hair: dark ? '#1c1512' : one(HAIRS, id, 127),
      eyes: one(EYES, id, 131),
      top: lady ? hue : skin,
      legs: hue,
      shoes: skin,
      over: hue,
      hat: hue,
      extra: '#22262b',
      bag: hue,
    },
  }
}
/** Somebody on the ice, warmly dressed, in white boots. */
export const skater = (id: number, hue: string, small: boolean): Role => {
  const { skin, dark, cast } = drawn(id, small ? 'cold kid' : `cold ${isShe(id) ? 'she' : 'he'}`)
  return {
    cast,
    ink: {
      skin,
      hair: dark ? '#1c1512' : one(HAIRS, id, 127),
      eyes: one(EYES, id, 131),
      top: '#e4ddce',
      legs: one(LEGS, id, 109),
      shoes: '#f2efe8',
      over: hue,
      hat: one(WOOL, id, 149),
      extra: one(WOOL, id, 151),
      bag: hue,
    },
  }
}
/** Somebody of a village: `hue` is what one sees of them first. `cold`: where it snows. */
export const villager = (
  id: number,
  kind: 'he' | 'she' | 'worker' | 'boss',
  small: boolean,
  hue: string,
  cold = false,
): Role => {
  const x = kind === 'she' || (kind !== 'he' && hash(id, 163) < 0.35) ? 'she' : 'he'
  const old = !small && (kind === 'he' || kind === 'she') && hash(id, 167) < 0.2
  const { skin, dark, cast } = drawn(
    id,
    cold && kind !== 'boss'
      ? small
        ? 'cold kid'
        : `cold ${x}`
      : `village ${small ? 'kid ' : kind === 'worker' ? 'work ' : kind === 'boss' ? 'boss ' : old ? 'old ' : ''}${x}`,
  )
  const { over, hat, lower } = CASTS[cast]!.shape
  const suit =
    over === 'suit'
      ? one(['#2b3350', '#3a3a42', '#4a3a34', '#2f4a42'], id, 113)
      : over === 'overall'
        ? one(['#4f6a8f', '#5a7f9a', '#6b7f5a', '#8a5a3a'], id, 113)
        : ''
  // An apron is for keeping what is under it clean.
  const plain = one(['#f0ead9', '#e4ddce', '#d9cdb8', '#dfe4e2'], id, 31)
  const top = !over || over === 'apron' || over === 'overall' ? hue : plain
  return {
    cast,
    ink: {
      skin,
      hair: old
        ? one(['#d8d4cc', '#b8b4ae', '#8d8f93'], id, 127)
        : dark
          ? one(['#1c1512', '#1c1c22', '#2a1d16'], id, 127)
          : one(HAIRS, id, 127),
      eyes: one(EYES, id, 131),
      top,
      legs:
        suit ||
        (lower === 'gown' || lower === 'dress'
          ? top
          : one(['#4a4238', '#6b5a44', '#5a4a3c', '#3d4a5a', '#7a6a58', '#46554a'], id, 109)),
      shoes: one(['#2a221c', '#4a2f1e', '#7a5230', '#5a3a26'], id, 139),
      over:
        suit ||
        (over === 'apron' ? (kind === 'worker' ? '#7a5636' : one(['#efe6d2', '#e8dcc0', '#cfd8d6'], id, 113)) : hue),
      hat:
        hat === 'straw'
          ? '#e0c078'
          : hat === 'hard'
            ? '#f0b323'
            : hat === 'top'
              ? '#2a2a30'
              : hat === 'flat'
                ? one(['#5a4a3c', '#6b6a62', '#4a5560', '#7a5a3e'], id, 149)
                : hat === 'shawl'
                  ? one(['#c9b8a0', '#f0ead9', '#a3677a', '#7a8fa3'], id, 149)
                  : one(WOOL, id, 149),
      extra: one(WOOL, id, 151),
      bag: '#7a5236',
    },
  }
}
export const byTag = (tag: string) => must(tagged.get(tag))
