/** Everything that can be put down: the table of pieces, by the name the Build game uses. */

import { house } from './house'
import { manor, cabin, farm, field, terrace, hanging, ledge, garden, orchard } from './pieces/homes'
import { tower, observatory, monument, oak } from './pieces/landmarks'
import { harbor, fisher, lighthouse, pond } from './pieces/shore'
import { well, market, inn, hall, chapel, bath } from './pieces/square'
import { mill, sawmill, smithy, tannery, bakery, brewery } from './pieces/works'
import type { Kind } from './pieces/kit'
export type { Kind } from './pieces/kit'

export const KINDS: Record<string, Kind> = {
  house: {
    name: 'House',
    build: (k, i, s) => house(k, i, s),
    l: [2.7, 1.7, 9],
    d: [2.3, 1.6, 4.4],
    h: [1, 1, 6],
    tall: (l) => (l > 5.2 ? 3 : l > 3.3 ? 2 : 1),
  },
  manor,
  cabin,
  farm,
  field,
  terrace,
  mill,
  sawmill,
  smithy,
  tannery,
  harbor,
  fisher,
  lighthouse,
  well,
  market,
  bakery,
  inn,
  hall,
  chapel,
  tower,
  hanging,
  ledge,
  bath,
  garden,
  orchard,
  observatory,
  brewery,
  monument,
  oak,
  pond,
}
