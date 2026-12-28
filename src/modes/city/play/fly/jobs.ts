/*
 * A dozen jobs for a crew of sky deburrers. Each is a small script that is taken one step further every frame, so that it reads from top to bottom like the story it is.
 * Where things happen comes from the part: the narrow places, the roofs, and the open sky over it.
 */

import { type IconName, type Tone } from '../../../../core/icons'
import { type Bounty } from './bounty'
import { gunner, escort, duel, steal, courier, cruiser, claims, stack } from './jobs-fights'
import { Z, DOWN } from './jobs-kit'
import { shake, race, hot, crates } from './jobs-training'
import { type Pirates } from './pirates'

export interface Job {
  id: string
  title: string
  icon: IconName
  tone?: Tone
  pay: number
  needs: Array<string>
  /** What the paper makes of it. */
  news?: string
  run: (p: Pirates) => Generator<void, boolean>
  after?: (p: Pirates) => void
  /** From the board: it comes back harder and pays more. */
  bounty?: Bounty
  /** What it says on the poster. */
  note?: string
}

export const JOBS: Array<Job> = [
  {
    id: 'shake',
    title: 'Shakedown',
    icon: 'nut',
    pay: 300,
    needs: [],
    run: shake,
    news: 'Loud orange plane over town. Owner says it is "within limits"',
  },
  {
    id: 'race',
    title: 'Tool Room Derby',
    icon: 'flag-checkered',
    pay: 550,
    needs: ['shake'],
    run: race,
    news: 'Derby: newcomer leaves Dull Dave behind. So did everybody',
  },
  {
    id: 'hot',
    title: 'Hot Air',
    icon: 'balloon',
    tone: 'rose',
    pay: 600,
    needs: ['shake'],
    run: hot,
    news: 'Inspector rescued from raiders, files complaint about noise',
  },
  {
    id: 'crates',
    title: 'Parts Bin',
    icon: 'package',
    pay: 700,
    needs: ['shake'],
    run: crates,
    news: 'Crates leave rooftops by themselves. Magnet suspected',
  },
  {
    id: 'gunner',
    title: 'Tea and Bullets',
    icon: 'target',
    pay: 850,
    needs: ['hot'],
    run: gunner,
    news: 'Airship Good Enough still up. Name confirmed',
  },
  {
    id: 'escort',
    title: 'Slow Freight',
    icon: 'spiral',
    tone: 'green',
    pay: 1000,
    needs: ['crates'],
    run: escort,
    news: 'Freighter arrives on time. Harbor unprepared',
  },
  {
    id: 'duel',
    title: 'Baron von Backlash',
    icon: 'goggles',
    pay: 1200,
    needs: ['race'],
    run: duel,
    news: 'Baron lands in hedge. Hedge within tolerance',
  },
  {
    id: 'steal',
    title: 'Borrowed',
    icon: 'key',
    pay: 1000,
    needs: ['gunner'],
    run: steal,
    news: 'Pirates report theft. Police ask them to repeat that',
    after: (p) => {
      if (!p.kept.own.includes('sink')) p.kept.own.push('sink')
      p.kept.plane = 'sink'
    },
  },
  {
    id: 'courier',
    title: 'Paper Trail',
    icon: 'magnet',
    pay: 1300,
    needs: ['duel'],
    run: courier,
    news: 'Secret drawing recovered. It was on the drawing',
  },
  {
    id: 'cruiser',
    title: 'The Rework',
    icon: 'boat',
    pay: 2200,
    needs: ['escort'],
    run: cruiser,
    news: 'Pirate cruiser returned to sender in small pieces',
  },
  {
    id: 'claims',
    title: 'Lady Runout',
    icon: 'crown',
    pay: 1900,
    needs: ['steal', 'courier'],
    run: claims,
    news: 'Lady Runout loses by a hair. Hair measured',
  },
  {
    id: 'stack',
    title: 'Tolerance Stack',
    icon: 'skull',
    pay: 6000,
    needs: ['cruiser', 'claims'],
    run: stack,
    news: 'TOLERANCE STACK COMES DOWN. Sky declared deburred',
    after: (p) => {
      if (!p.kept.own.includes('rapid')) p.kept.own.push('rapid')
      p.kept.plane = 'rapid'
    },
  },
]
void Z
void DOWN
