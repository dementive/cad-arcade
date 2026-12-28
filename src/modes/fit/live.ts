// The map and the round in progress, kept outside React.
import type { Group } from './board'
import type { FitMap } from './map'
import type { Play } from './play'
import type { Board } from './sim'

/** The map and the round. Kept out of React: hundreds of places and dozens of companies are nothing to compare on every beat. */
export const live: { map: FitMap | null; board: Board | null; groups: Array<Group>; play: Play | null } = {
  map: null,
  board: null,
  groups: [],
  play: null,
}
