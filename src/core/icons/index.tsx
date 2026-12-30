import type { CSSProperties, FC } from 'react'
import { asset } from '../asset'
import { must } from '../must'
import type phosphor from './phosphor.json'
import menu from './menu.json'
import './icons.css'
import { OWN } from './own'

type All = typeof phosphor & typeof menu & typeof OWN
/** Those of the games come with the first game, before it draws anything: see `games.ts`. */
const all: Record<string, string> = { ...menu, ...OWN }
export const addIcons = (more: Record<string, string>) => {
  Object.assign(all, more)
}

/*
 * The pictures of every game. No emojis anywhere: they look different on every machine and like nothing we made.
 *   <Icon n="train" />                       colored and moving the way MOVES and TONES say
 *   <Icon n="train" tone="sky" move="bob" size={32} />
 *   <Sky n="rain" />                         weather, always moving
 *   iconHtml('coin')                         where there is no React: bubbles, labels
 * An icon moves while the button around it (or anything with `data-live`) is under the pointer or has the focus, once when it is chosen (`data-on`, `aria-pressed`,
 * `aria-expanded`), and all the time with `always`. `menu.json` (start page) and `phosphor.json` (games) have the paths of the ones in use, from https://phosphoricons.com (duotone; the pale part has class "t"); MIT, see LICENSE-phosphor. Ours are in `own.ts`.
 *   iconUrl('star', 'gold')                  a picture for `<img>` or a canvas
 */
export type IconName = keyof All
export type Tone = 'orange' | 'gold' | 'green' | 'sky' | 'violet' | 'rose' | 'steel' | 'white' | 'glass' | 'none'
export type Move =
  | 'bob'
  | 'spin'
  | 'turn'
  | 'swing'
  | 'ring'
  | 'beat'
  | 'pop'
  | 'ride'
  | 'fly'
  | 'launch'
  | 'steer'
  | 'blink'
  | 'flicker'
  | 'drop'
  | 'look'
  | 'wave'
  | 'sway'
  | 'shake'
  | 'flash'
  | 'rock'
  | 'hop'
  | 'none'

const TONES: Record<Tone, string> = {
  orange: '#ff9a4d',
  gold: '#ffd257',
  green: '#8be08b',
  sky: '#6fc3ff',
  violet: '#c79bff',
  rose: '#ff7f8e',
  steel: '#a9b8d6',
  white: '#ffffff',
  glass: '#ffffff40',
  none: '#0000',
}

/** What moves how, by a word in its name: the first that fits. */
const MOVES: Array<[RegExp, Move]> = [
  [/^eye|eyes/, 'blink'],
  [/hammer|axe|gavel|pickaxe|shovel|sword|broom|paint-brush/, 'swing'],
  [/^airplane-(tilt|taking|in)|paper-plane|bird|butterfly/, 'fly'],
  [/rocket/, 'launch'],
  [/steering|compass|clock|^timer/, 'steer'],
  [/map-pin|parachute|anchor|download/, 'drop'],
  [/binocular|magnifying|detective|camera/, 'look'],
  [/fire|flame|lightning|lightbulb|lamp/, 'flicker'],
  [/bell|siren|alarm|horn|megaphone/, 'ring'],
  [/gear|^nut$|^sun|snowflake|fan|disc|wheel|saw|spiral|tornado|hurricane|asterisk/, 'spin'],
  [/arrow-(counter|clockwise)|arrows-clock|repeat|shuffle|dice/, 'turn'],
  [/skateboard|drill-bit/, 'rock'],
  [/explosion/, 'pop'],
  [/car|truck|van|bus|taxi|jeep|train|tram|subway|tractor|bicycle|motorcycle|scooter|ambulance|moped/, 'ride'],
  [/boat|sail|wave|drop|fish|shrimp|cloud|balloon|swim/, 'rock'],
  [/tree|flower|plant|leaf|flag|cactus|potted|grain|clover/, 'sway'],
  [/heart|drum|activity|pulse/, 'beat'],
  [/coin|trophy|medal|star|crown|sparkle|confetti|gift|package|cube|diamond/, 'pop'],
  [/bomb|warning|skull|bug|mask|ghost|alien/, 'shake'],
  [/hand|waving/, 'wave'],
  [/person|cat|dog|cow|horse|rabbit|paw|baby/, 'hop'],
]
const HUES: Array<[RegExp, Tone]> = [
  [/^eye|hammer|fire|steering|siren|carrot|wrench|orange|nut$/, 'orange'],
  [/coin|trophy|star|crown|lightning|sun|taxi|medal|lightbulb|bell|crane|warning|key$|cheese/, 'gold'],
  [/tree|leaf|plant|cactus|check|clover|tractor|bug|recycle|park|money|frog/, 'green'],
  [/airplane|bird|wave|drop|fish|boat|cloud|snow|magnif|bus|anchor|compass|binocular|paper-plane|swim/, 'sky'],
  [/moon|sparkle|dice|music|speaker|ghost|alien|planet|city|buildings|mask|butterfly|rocket|camera/, 'violet'],
  [/heart|map-pin|x$|skull|flower|car|house|gift|bomb|coffee|target|crosshair|trash/, 'rose'],
  [/gear|clock|timer|arrow|caret|pause|play|stop|list|cube|train|package|person|lock|ruler|table|keyboard/, 'steel'],
]
const kept = new Map<string, [Move, Tone]>()
const usual = (n: string): [Move, Tone] => {
  let k = kept.get(n)
  if (!k) {
    kept.set(n, (k = [MOVES.find(([r]) => r.test(n))?.[1] ?? 'bob', HUES.find(([r]) => r.test(n))?.[1] ?? 'orange']))
  }
  return k
}
export interface IconProps {
  n: IconName
  tone?: Tone | `#${string}` | undefined
  move?: Move | undefined
  size?: number | undefined
  always?: boolean | undefined
  className?: string | undefined
  style?: CSSProperties | undefined
}
const TONE_BY_NAME: Record<string, string | undefined> = TONES
const colorOf = (t: string) => TONE_BY_NAME[t] ?? t
/** Only lines: a colored shape behind them would be a box. The line itself takes the color. */
const PLAIN =
  /^(x|plus|minus|check|checks|shuffle|repeat|list|equals|(arrow|arrows|caret)-(?!fat|circle|square)[a-z-]+)$/
const ink = (n: string, c: string) => (PLAIN.test(n) ? { '--tone': 'transparent', '--line': c } : { '--tone': c })

export const Icon: FC<IconProps> = ({ n, tone, move, size, always, className, style }) => {
  const [m, t] = usual(n)
  return (
    <span
      className={`ico${className !== undefined && className !== '' ? ` ${className}` : ''}`}
      data-move={move ?? m}
      data-always={always === true ? true : undefined}
      aria-hidden
      style={{
        ...ink(n, colorOf(tone ?? t)),
        ...(size !== undefined && size !== 0 ? { '--ico': `${size}px` } : null),
        ...style,
      }}
    >
      {/* oxlint-disable-next-line react/no-danger -- the paths are our own bundled icon files, never user input */}
      <svg viewBox="0 0 256 256" dangerouslySetInnerHTML={{ __html: must(all[n], n) }} />
    </span>
  )
}
export const iconHtml = (n: IconName, tone?: IconProps['tone'], size?: number, move?: Move) => {
  const [m, t] = usual(n)
  return `<span class="ico" data-move="${move ?? m}" aria-hidden="true" style="${Object.entries(
    ink(n, colorOf(tone ?? t)),
  )
    .map(([k, v]) => `${k}:${v}`)
    .join(
      ';',
    )}${size !== undefined && size !== 0 ? `;--ico:${size}px` : ''}"><svg viewBox="0 0 256 256">${must(all[n], n)}</svg></span>`
}

/** Weather that moves by itself: public/weather/<n>.svg. Not more than a panel of them at a time. */
export const Sky: FC<{ n: string; size?: number; className?: string }> = ({ n, size = 40, className }) => (
  <img
    className={`sky-ico${className ? ` ${className}` : ''}`}
    src={asset(`weather/${n}.svg`)}
    width={size}
    height={size}
    alt=""
    draggable={false}
  />
)
