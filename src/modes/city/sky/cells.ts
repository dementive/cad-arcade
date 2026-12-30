import { type Vector4, DataTexture, FloatType, NearestFilter, RGBAFormat, type Vector3 } from 'three'

/*
 * Where the clouds stand: the sky is cut into squares that drift with the wind, and each may hold one. Which one, how large and
 * where in its square never changes; how far it has grown follows the weather it is in, so clouds swell up and melt away
 * where they are and never pop in.
 */

/** Squares each way before the table starts over. That is far beyond what one can see. */
export const MANY = 32
const hash = (a: number, b: number, c: number) => {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2147483629)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h = Math.imul(h ^ (h >>> 16), 1911520717)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}
/** Every row starts a bit further along, or one would see the squares. The shader knows this one too. */
const shift = (j: number) => {
  const v = (((j % MANY) + MANY) % MANY) * 0.618034
  return v - Math.floor(v)
}

/** How wide one is that has grown so far. */
export const swollen = (grown: number) => 0.88 + 0.12 * grown

export interface Layer {
  /** Foot of the clouds, how wide a square is, how many units a kilometer of the sheet takes, and how closed the sheet is. */
  k: Vector4
  go: Vector3
  /** Which clouds may stand here, small ones first. */
  slots: Array<number>
  /** How many of the squares are taken under so much cloud, and how high they pile up. */
  many: (cover: number) => number
  tall: (tall: number) => number
  /** How far above the foot of the layer the highest of them float. */
  lift: number
  /** In lines from square to square, so each fills its own. */
  streets?: boolean | undefined
  /** More of them than there should be, or fewer. */
  more?: number | undefined
}
export class Cells {
  /** Two for each square: grown, which, how wide, how high; and where in the square, how far up, and a number of its own. */
  readonly map: DataTexture
  private readonly data: Float32Array<ArrayBuffer>
  private readonly who: Int32Array
  private readonly wide: Float32Array
  private readonly grown: Float32Array
  private turn = 0
  readonly layers: Array<Layer>
  constructor(layers: Array<Layer>) {
    this.layers = layers
    this.data = new Float32Array(MANY * 2 * MANY * layers.length * 4)
    this.who = new Int32Array(MANY * MANY * layers.length * 2).fill(1 << 30)
    this.wide = new Float32Array(MANY * MANY * layers.length)
    this.grown = new Float32Array(MANY * MANY * layers.length)
    this.old = new Int32Array(MANY * MANY * layers.length)
    this.map = new DataTexture(this.data, MANY * 2, MANY * layers.length, RGBAFormat, FloatType)
    this.map.minFilter = this.map.magFilter = NearestFilter
    this.map.needsUpdate = true
  }
  /** One layer a turn. `air`: how much cloud there is at a place and how high it piles up. `now`: do not wait for them to grow; `all`: every layer. */
  /** Others may stand here from now on: those that are there melt away first. */
  recast(n: number) {
    this.age[n]!++
  }
  private readonly age = [0, 0]
  private old: Int32Array
  update(
    dt: number,
    x: number,
    y: number,
    air: (x: number, y: number) => readonly [number, number],
    clear: (n: number, x: number, y: number, wide: number, lift: number) => number,
    now = false,
    all = now,
  ) {
    const { layers, data, who, wide: most, grown } = this
    for (const [n, l] of layers.entries()) {
      if (!all && n !== this.turn % layers.length) {
        continue
      }
      const size = l.k.y
      const j0 = Math.floor((y - l.go.y) / size) - MANY / 2
      for (let b = 0; b < MANY; b++) {
        const j = j0 + b
        const by = shift(j)
        const i0 = Math.floor((x - l.go.x) / size - by) - MANY / 2
        for (let a = 0; a < MANY; a++) {
          const i = i0 + a
          const [u, v] = [((i % MANY) + MANY) % MANY, ((j % MANY) + MANY) % MANY]
          const o = (u * 2 + MANY * 2 * (v + MANY * n)) * 4
          const id = (u + MANY * (v + MANY * n)) * 2
          const gone = who[id] === i && who[id + 1] === j && this.old[id / 2] !== this.age[n]
          const fresh = who[id] !== i || who[id + 1] !== j || (gone && (now || grown[id / 2]! < 0.03))
          if (fresh) {
            who[id] = i
            who[id + 1] = j
            this.old[id / 2] = this.age[n]!
            const wide = l.streets ? 0.97 + 0.03 * hash(i, j, 3 + n) : 0.66 + 0.34 * hash(i, j, 3 + n)
            data[o + 1] =
              l.slots[
                Math.min(
                  l.slots.length - 1,
                  Math.floor(hash(i, j, 5 + n) * 0.55 * l.slots.length + hash(i, j, 1 + n) * 0.5 * l.slots.length),
                )
              ]!
            most[id / 2] = wide * size
            data[o + 4] = (0.5 + (hash(i, j, 7 + n) - 0.5) * (1 - wide)) * size
            data[o + 5] = (0.5 + (hash(i, j, 9 + n) - 0.5) * (1 - wide)) * size
            data[o + 6] = hash(i, j, 11 + n) ** 1.6 * l.lift
            data[o + 7] = hash(i, j, 13 + n)
          }
          const [cx, cy] = [(i + by) * size + data[o + 4]! + l.go.x, j * size + data[o + 5]! + l.go.y]
          const [cover, tall] = air(cx, cy)
          const want =
            gone && !fresh ? 0 : Math.min(1, Math.max(0, (l.many(cover) + (l.more ?? 0) - hash(i, j, 1 + n)) / 0.2))
          const high = l.tall(tall) * (0.85 + 0.3 * data[o + 7]!)
          const ease = fresh || now ? 1 : 1 - Math.exp(-dt * layers.length * 0.11)
          grown[id / 2]! += (want - grown[id / 2]!) * ease
          data[o] = grown[id / 2]! * clear(n, cx, cy, most[id / 2]!, data[o + 6]!)
          data[o + 3]! += (high - data[o + 3]!) * ease
          // It gets thicker and thinner where it stands, and hardly larger or smaller.
          data[o + 2] = most[id / 2]! * swollen(data[o])
        }
      }
      this.map.needsUpdate = true
    }
    this.turn++
  }
}
