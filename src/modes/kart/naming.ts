// Names for the stretches of a made-up course, picked from what each stretch runs over.
import type { Vector3 } from 'three'
import type { Part } from '../../core/part'
import type { Round } from '../../core/rounds'
import type { Field } from './field'

export const TOPS = ['Face Mill Flats', 'High Plains', 'Datum Drive', 'Sunny Side', 'Upper Deck', 'Skim Cut']
export const UNDERS = ['Underworld', 'Dark Side', 'Upside Down Under', 'Op 2']
export const WALLS = ['Wall Ride', 'North Face', 'Side Mill', 'Sheer Cut', 'Edge Case', 'Vertical Limit']
export const INSIDES = ['Pocket Dive', 'Deep Pocket', 'Inside Job', 'The Cavity']
export const EDGES = ['Over the Edge', 'Broken Edge', 'Chamfer Roll', 'The Drop', 'Deburr Bend']

/** Names for the stretches on the part, from what is there. */
export const nameSurface = (
  part: Part,
  solid: Field,
  rounds: Array<Round>,
  C: Array<Vector3>,
  N: Array<Vector3>,
  free: Array<boolean>,
  random: () => number,
) => {
  const mm = (x: number) => (x / part.scale).toFixed(x / part.scale < 20 ? 1 : 0)
  const pools = [TOPS, UNDERS, WALLS, INSIDES, EDGES].map((l) => [...l].sort(() => random() - 0.5))
  const signs: Array<{ at: number; name: string; note: string }> = []
  const used = new Set<Round>()
  const step = 1.5
  let last = -999
  let kind = -1
  let runs = 0
  for (let i = 0; i < C.length; i++) {
    const deep = [30, 60].every((d) => solid.read(C[i]!.clone().addScaledVector(N[i]!, d)) < d * 0.45)
    const now = free[i] ? 5 : N[i]!.z > 0.6 ? (deep ? 3 : 0) : N[i]!.z < -0.6 ? 1 : 2
    const round = rounds.find((r) => !used.has(r) && r.r > 2.2 && r.mouth.distanceTo(C[i]!) < r.r + 9)
    const spaced = (i - last) * step > 105
    runs = now === kind ? runs + 1 : 0
    if (now === 5 && kind !== 5) {
      signs.push({
        at: i,
        name: signs.some((s) => s.name === 'Ruler Bridge') ? 'Second Ruler' : 'Ruler Bridge',
        note: 'MIND THE GAP',
      })
      last = i
    } else if (round && (i - last) * step > 70) {
      used.add(round)
      const what = round.hole ? (round.r > 8 ? 'Bore' : 'Hole') : 'Boss'
      const name = [`${what} Ø${mm(round.r * 2)}`, `Past the ${what}`, `${what} Bend`, `${what} Corner`].find(
        (x) => !signs.some((s) => s.name === x),
      )
      if (name) {
        signs.push({
          at: i,
          name,
          note: round.hole
            ? `Ø${mm(round.r * 2)} ${round.through ? 'THRU' : `x ${mm(round.depth)}`}`
            : `Ø${mm(round.r * 2)} h6`,
        })
      }
      last = i
    } else if (spaced && runs === 5 && now < 4) {
      const name = pools[now]!.pop() ?? pools[4]!.pop()
      if (name) {
        signs.push({
          at: i,
          name,
          note: [
            'LOOK, NO HANDS',
            'GRAVITY OPTIONAL',
            `${mm(Math.max(part.size.x, part.size.y))} LONG`,
            `${mm(part.size.z)} HIGH`,
            'Ra 0.8',
            'NO BURRS PLEASE',
            '±0.05',
          ][Math.floor(random() * 7)]!,
        })
        last = i
      }
    }
    kind = now
  }
  return signs
}
