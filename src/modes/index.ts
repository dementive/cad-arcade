// The list of games, with the title, picture and colors each has on the menu.
import type { ComponentType } from 'react'
import type { IconName, Move } from '../core/icons'
import type { Part } from '../core/part'

export interface ModeProps {
  part: Part
}

export interface Mode {
  id: string
  title: string
  blurb: string
  icon: IconName
  move?: Move | undefined
  color: `#${string}`
  /** Not on the menu yet; `?mode=` still opens it. */
  soon?: boolean
  /** Gets the game, once: ask for it early and it is there when it is opened. */
  open: () => Promise<ComponentType<ModeProps>>
}

const game = (load: () => Promise<{ default: ComponentType<ModeProps> }>) => ({
  open: async () => {
    const [it] = await Promise.all([load(), import('../core/icons/games')])
    return it.default
  },
})

/** The picture of each on the menu is `public/cards/<id>.webp`, taken by `scripts/cards.mjs`. */
export const MODES: Array<Mode> = [
  {
    id: 'kart',
    title: 'Part Kart',
    blurb: 'Race around, over and under the part.',
    icon: 'race-car',
    color: '#f43f5e',
    ...game(() => import('./kart')),
  },
  {
    id: 'skate',
    title: 'Skate the Part',
    blurb: 'Fillets are ramps. Edges are rails.',
    icon: 'skateboard',
    color: '#a3e635',
    ...game(() => import('./skate')),
  },
  {
    id: 'city',
    title: 'Tiny City',
    blurb: 'Somebody lives on your part.',
    icon: 'buildings',
    color: '#c084fc',
    ...game(() => import('./city')),
  },
  {
    id: 'fit',
    title: 'Interference Fit',
    blurb: 'Take over the part, one face at a time.',
    icon: 'flag-banner',
    color: '#38bdf8',
    ...game(() => import('./fit')),
  },
  {
    id: 'wars',
    title: 'Shop Wars',
    blurb: 'Two shops. One part. No refunds.',
    icon: 'hammer',
    color: '#f97316',
    ...game(() => import('./wars')),
  },
  {
    id: 'stock',
    title: 'Bar Stock',
    blurb: 'Dig deep. Get home before the fuel is out.',
    icon: 'drill-bit',
    color: '#eab308',
    ...game(() => import('./stock')),
  },
  {
    id: 'line',
    title: 'Last Line',
    blurb: 'Aliens want your part. Arm yourself.',
    icon: 'alien',
    move: 'hop',
    color: '#22d3ee',
    ...game(() => import('./line')),
  },
]
