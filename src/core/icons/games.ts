// The icons of the games. The start page has its own few in `menu.json`, so it does not wait for these; every game loads them first (see modes/index.ts).
import phosphor from './phosphor.json'
import { addIcons } from '.'

addIcons(phosphor)
