import { Rng } from '../streets/grid'
import { BARK, type BarkName, BARKS, drawBark } from './bark'
import { grow, type Kind, type KindName, KINDS } from './kinds'
import { CELL_NAMES, type CellName, drawTwig, layTwigs, type Leafage, type Twig } from './leaves'
import { type Cell, FLOATS, type Plant } from './sprout'

/* Where plants are raised: leaves, bark and wood, all of it plain numbers, so that it can be done beside the page (nursery.worker.ts) while the town is built. */

/** Squares in one line of the picture that holds all plants. */
export const LINE = 128

export interface Stock {
  /** A few of each kind, and where the squares of each begin. */
  forms: Array<{ name: KindName; at: number; plant: Omit<Plant, 'data'> }>
  plants: Float32Array<ArrayBuffer>
  bark: Uint8Array<ArrayBuffer>
  leaves: Leafage
}

export class Nursery {
  private readonly grown = new Map<KindName, Array<Plant>>()
  private readonly twigs = new Map<CellName, Twig>()
  private readonly rinds = new Set<BarkName>()
  private readonly bark = new Uint8Array(BARK * BARK * 4 * BARKS.length)
  /** Until everything has its place on the sheet, a leaf only knows which one it is: cell 3 lies between 6 and 7. */
  private readonly loose = new Map<CellName, Cell>(CELL_NAMES.map((n, i) => [n, [i * 2, 0, 1, 1]]))

  /** Everything on as few sheets as possible. */
  pack(): Stock {
    const { sheet, cells } = layTwigs(this.twigs)
    const forms: Stock['forms'] = []
    let squares = 0
    for (const [name, some] of this.grown) {
      for (const plant of some) {
        const { data: _, ...rest } = plant
        forms.push({ name, at: squares, plant: rest })
        squares += plant.wood + plant.leaves
      }
    }
    const plants = new Float32Array(Math.max(1, Math.ceil(squares / LINE)) * LINE * FLOATS)
    const place = CELL_NAMES.map((n) => cells.get(n))
    let k = 0
    for (const some of this.grown.values()) {
      for (const plant of some) {
        const { data } = plant
        for (let o = plant.wood * FLOATS + 12; o < data.length; o += 16) {
          const i = Math.min(CELL_NAMES.length - 1, Math.floor(data[o]! / 2 + 1e-4))
          const c = place[i]!
          data[o] = c[0] + c[2] * (data[o]! - i * 2)
          data[o + 1] = c[1] + c[3] * data[o + 1]!
        }
        plants.set(data, forms[k++]!.at * FLOATS)
      }
    }
    return { forms, plants, bark: this.bark, leaves: sheet }
  }

  /** What is not there yet. */
  *raise(kinds: Iterable<KindName>): Generator<undefined, void, void> {
    for (const name of kinds) {
      if (this.grown.has(name)) {
        continue
      }
      const kind = KINDS[name] as Kind
      const some: Array<Plant> = []
      this.grown.set(name, some)
      for (const c of ['solid', ...kind.leaves] satisfies Array<CellName>) {
        if (!this.twigs.has(c)) {
          this.twigs.set(c, drawTwig(c))
          yield
        }
      }
      for (const b of kind.bark ?? []) {
        if (!this.rinds.has(b)) {
          this.rinds.add(b)
          drawBark(this.bark, b)
          yield
        }
      }
      for (let i = 0; i < kind.seeds; i++) {
        some.push(grow(name, i, this.loose, (s) => new Rng(s)))
        yield
      }
    }
  }
}
