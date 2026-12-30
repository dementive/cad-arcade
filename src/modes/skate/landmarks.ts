// What a park offers to find and play with, placed once its floors are known: letters, the secret, wall patches
// for paint, names for places, the gaps to jump, and homes for the things that move.

import { must } from '../../core/must'
import { Vector3 } from 'three'
import type { Part } from '../../core/part'
import type { Field } from './field'
import type { Piece } from './kit'
import { above, hiding, reachable, roundName } from './orders'
import type { Gap, Ground, Park, Rail } from './park'
import type { Bore } from './rails'
import { railPoint } from './rails'
import { seeded } from './random'

/** The letters to collect, in order. */
export const WORD = 'SPINDLE'

type Floors = Array<Ground & { score: number }>
/** A cell of the field as a position. */
type Cell = (i: number) => number

/** Some on the floor, some above lips, some along rails, as far apart as they go. */
export const findLetters = ({
  arena,
  floor,
  field,
  main,
  heights,
  floorZ,
  px,
  py,
  rails,
  part,
  spawn,
  k,
}: {
  arena: boolean
  floor: Array<Vector3>
  field: Field
  main: Ground
  heights: Float32Array
  floorZ: number
  px: Cell
  py: Cell
  rails: Array<Rail>
  part: Part
  spawn: Vector3
  k: number
}) => {
  const { nx } = field
  const inPark = (p: Vector3) => arena || floor.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < 14)
  const spots: Array<Array<Vector3>> = [
    floor.filter((p) => field.xyz(p.x, p.y, p.z + 6) > 5).map((p) => p.clone().add(new Vector3(0, 0, 3.4))),
    [],
    [],
  ]
  for (const c of main.cells) {
    for (const o of [1, -1, nx, -nx]) {
      let wall = 0
      for (let s = 1; s < 8 && wall === 0; s++) {
        if (heights[c + o * s]! > floorZ + 9) {
          wall = s
        }
      }
      if (wall === 0 || c % 5 !== 0) {
        continue
      }
      const lip = heights[c + o * (wall + 1)]!
      const p = new Vector3(px(c + o * (wall - 1)), py(c + o * (wall - 1)), lip + 5.5)
      if (lip < floorZ + 32 && field.at(p) > 1.5) {
        spots[1]!.push(p)
      }
    }
  }
  for (const r of rails) {
    for (let d = 6; d < r.length - 4; d += 12) {
      if (r.name === 'the Coolant Hose' || (part.shop && !arena && !reachable({ floor }, r))) {
        break
      }
      const p = railPoint(r, d).add(new Vector3(0, 0, 3.6))
      if (inPark(p) && field.at(p) > 2) {
        spots[2]!.push(p)
      }
    }
  }
  const random = seeded(7)
  const letters: Park['letters'] = []
  for (const [i, char] of Array.from(WORD).entries()) {
    const pool = spots[[0, 1, 2, 1, 0, 2, 1][i]!]!
    const options = pool.length !== 0 ? pool : must(spots.find((s) => s.length !== 0))
    let best = options[0]!
    let far = -1
    for (let t = 0; t < 400; t++) {
      const p = options[(random() * options.length) | 0]!
      const d = Math.min(p.distanceTo(spawn) * 1.3, ...letters.map((l) => l.position.distanceTo(p)))
      if (d > far) {
        far = d
        best = p
      }
    }
    letters.push({ char, position: best.clone() })
  }

  // Two of them go where the cutter had it worst.
  const kept = letters.filter((_, i) => i !== 0 && i !== 4)
  const free = (p: Vector3) =>
    field.xyz(p.x, p.y, p.z + 6) > 4 && p.distanceTo(spawn) > 14 && kept.every((l) => l.position.distanceTo(p) > 12)
  for (const [i, h] of hiding(part, k, floor, free).entries()) {
    letters[i * 4] = { ...letters[i * 4]!, position: h.at.clone().add(new Vector3(0, 0, 3.4)), says: h.says }
  }
  return letters
}

/** The secret sits on some other level, as far from the start as it gets. */
export const findSecret = ({
  floors,
  floor,
  main,
  spawn,
  field,
  part,
  arena,
  px,
  py,
}: {
  floors: Floors
  floor: Array<Vector3>
  main: Ground
  spawn: Vector3
  field: Field
  part: Part
  arena: boolean
  px: Cell
  py: Cell
}) => {
  const others = floors.slice(1).filter((f) => f.cells.length > 60 && f.enclosure > 0.55)
  let secret = floor[floor.length - 1]!.clone()
  let away = 0
  for (const f of others.length !== 0 ? others : [main]) {
    for (let q = 0; q < f.cells.length; q += 9) {
      const p = new Vector3(px(f.cells[q]!), py(f.cells[q]!), f.z)
      if (field.xyz(p.x, p.y, p.z + 4) < 2.5 || (part.shop && !arena && above({ floor }, p) > 11)) {
        continue
      }
      const d = p.distanceTo(spawn)
      if (d > away) {
        away = d
        secret = p
      }
    }
  }
  secret.z += 2.6
  return secret
}

/** Clear patches of wall for the paint. */
export const findWalls = (field: Field, floor: Array<Vector3>) => {
  const walls: Park['walls'] = []
  const ray = new Vector3()
  for (const f of floor) {
    for (let a = 0; a < 12; a++) {
      ray.set(Math.cos(a * 0.5236), Math.sin(a * 0.5236), 0)
      const from = new Vector3(f.x, f.y, f.z + 13)
      if (field.at(from) < 3) {
        continue
      }
      let r = 0
      while (r < 90) {
        const d = field.xyz(from.x + ray.x * r, from.y + ray.y * r, from.z)
        if (d < 0.05) {
          break
        }
        r += Math.max(0.1, d)
      }
      if (r > 60) {
        continue
      }
      const p = from.addScaledVector(ray, r)
      walls.push({ point: p, normal: field.normal(p, new Vector3()) })
    }
  }
  return walls
}

/** Names for places, by where they are. Returns the ones that got one. */
export const nameFloors = ({
  floors,
  main,
  field,
  arena,
  groundZ,
  floorZ,
  px,
  py,
}: {
  floors: Floors
  main: Ground
  field: Field
  arena: boolean
  groundZ: number
  floorZ: number
  px: Cell
  py: Cell
}) => {
  const { nx, ny, cell } = field
  const middle = field.origin.clone().add(new Vector3(nx, ny, 0).multiplyScalar(cell / 2))
  const named = floors.filter((f) => f.cells.length * cell * cell > 170).slice(0, 14)
  const usedNames = new Map<string, number>()
  for (const f of named) {
    const x = f.cells.reduce((t, c) => t + px(c), 0) / f.cells.length - middle.x
    const y = f.cells.reduce((t, c) => t + py(c), 0) / f.cells.length - middle.y
    const where =
      Math.hypot(x, y) < 14
        ? 'Center'
        : Math.abs(x) > Math.abs(y)
          ? x > 0
            ? 'East'
            : 'West'
          : y > 0
            ? 'North'
            : 'South'
    const what = f.enclosure > 0.6 ? 'Pocket' : f.z > floorZ + 3 ? 'Shelf' : f.z < floorZ - 3 ? 'Basement' : 'Plaza'
    let name =
      f === main
        ? arena
          ? 'the Deck'
          : 'the Main Pocket'
        : arena && Math.abs(f.z - groundZ) < 1
          ? 'the Bench'
          : `${where} ${what}`
    const n = (usedNames.get(name) ?? 0) + 1
    usedNames.set(name, n)
    if (n > 1) {
      name += ` ${n}`
    }
    f.name = name
  }
  return named
}

/** The jumps worth a bonus: over bores and bosses, over certain pieces, between floors and between rails. */
export const findGaps = ({
  part,
  k,
  bores,
  posts,
  floorZ,
  pieces,
  named,
  floors,
  rails,
  px,
  py,
  real,
}: {
  part: Part
  k: number
  bores: Array<Bore>
  posts: Array<Bore>
  floorZ: number
  pieces: Array<Piece>
  named: Floors
  floors: Floors
  rails: Array<Rail>
  px: Cell
  py: Cell
  real: (units: number) => string
}) => {
  const gaps: Array<Gap> = []
  bores.forEach((b, i) =>
    gaps.push({
      id: `bore${i}`,
      name:
        (b.face === undefined ? undefined : roundName(part, b.face, false, (b.radius * 2) / k / part.scale)) ??
        `Ø${real(b.radius * 2)} Bore Gap`,
      base: 500 + b.radius * 30,
      over: b,
    }),
  )
  posts
    .filter((b) => b.radius < 14 && b.center.z < floorZ + 26)
    .slice(0, 5)
    .forEach((b, i) =>
      gaps.push({
        id: `post${i}`,
        name:
          (b.face === undefined ? undefined : roundName(part, b.face, true, (b.radius * 2) / k / part.scale)) ??
          `Ø${real(b.radius * 2)} Boss Hop`,
        base: 600,
        over: b,
      }),
    )
  for (const [i, p] of pieces.entries()) {
    const center = p.min.clone().add(p.max).multiplyScalar(0.5).setZ(p.max.z)
    if (p.name === 'Vee Block') {
      gaps.push({ id: `spine${i}`, name: 'Vee Block Spine', base: 800, over: { center, radius: 5 } })
    }
    if (p.name === 'Hex Nut') {
      gaps.push({ id: `nut${i}`, name: 'Hex Nut Hop', base: 450, over: { center, radius: 5 } })
    }
    if (p.name === 'Gauge Block') {
      gaps.push({ id: `wall${i}`, name: 'Gauge Block Gap', base: 1500, over: { center, radius: 6 } })
    }
    if (p.name === 'Sine Bar' && pieces[i + 1]?.name === 'Sine Bar') {
      const other = pieces[i + 1]!
      gaps.push({
        id: `sine${i}`,
        name: 'Sine Bar Gap',
        base: 700,
        over: {
          center: center
            .add(other.min.clone().add(other.max).multiplyScalar(0.5))
            .multiplyScalar(0.5)
            .setZ(p.max.z - 3),
          radius: 7,
        },
      })
    }
  }
  // Which floors, and which rails, are a jump apart?
  const near = (a: Array<Vector3>, b: Array<Vector3>) => {
    let best = Infinity
    for (const p of a) {
      for (const q of b) {
        best = Math.min(best, Math.hypot(p.x - q.x, p.y - q.y))
      }
    }
    return best
  }
  const some = named.map((f) =>
    f.cells.filter((_, i) => i % Math.ceil(f.cells.length / 160) === 0).map((c) => new Vector3(px(c), py(c), f.z)),
  )
  const jumps: Array<Gap & { d: number }> = []
  named.forEach((f, i) => {
    for (let j = i + 1; j < named.length; j++) {
      const d = near(some[i]!, some[j]!)
      const dz = Math.abs(f.z - named[j]!.z)
      if (d > 30 || dz > 30 || dz < 2) {
        continue
      }
      jumps.push({
        id: `floor${i}-${j}`,
        name: `${f.name.replace('the ', '')} to ${named[j]!.name.replace('the ', '')}`,
        base: 400 + dz * 20 + d * 10,
        floors: [floors.indexOf(f), floors.indexOf(named[j]!)],
        d: d + dz,
      })
    }
  })
  gaps.push(...jumps.sort((a, b) => b.d - a.d).slice(0, 8))
  const hops: Array<Gap & { d: number }> = []
  const beads = rails.map((r) => Array.from({ length: Math.ceil(r.length / 5) }, (_, i) => railPoint(r, i * 5)))
  rails.forEach((r, i) => {
    for (let j = i + 1; j < rails.length; j++) {
      if (r.length < 14 || rails[j]!.length < 14 || Math.abs(r.z - rails[j]!.z) > 14 || r.name === rails[j]!.name) {
        continue
      }
      const d = near(beads[i]!, beads[j]!)
      if (d < 5 || d > 24 || hops.some((h) => h.name === `${r.name} to ${rails[j]!.name}`)) {
        continue
      }
      hops.push({ id: `rail${i}-${j}`, name: `${r.name} to ${rails[j]!.name}`, base: 600 + d * 25, rails: [i, j], d })
    }
  })
  gaps.push(
    ...hops
      .sort((a, b) => a.d - b.d)
      .slice(0, 5)
      .map((g) => ({ ...g, name: g.name.replaceAll('the ', '') })),
  )
  return gaps
}

/** Homes for the things that move: jets, the ball, the mill and the chips. */
export const findHomes = ({
  floor,
  field,
  spawn,
  arena,
  run,
}: {
  floor: Array<Vector3>
  field: Field
  spawn: Vector3
  arena: boolean
  run: (x: number, y: number, z: number, angle: number, most?: number) => number
}) => {
  const lottery = seeded(77)
  const homes: Array<Vector3> = [spawn]
  const home = (clear: number, height: number, apart: number) => {
    let best: Vector3 | null = null
    let far = apart
    for (let t = 0; t < 500; t++) {
      const p = floor[(lottery() * floor.length) | 0]!
      if (field.xyz(p.x, p.y, p.z + clear) < clear * 0.97 || field.xyz(p.x, p.y, p.z + height) < 4) {
        continue
      }
      const d = Math.min(70, ...homes.map((h) => h.distanceTo(p)))
      if (d > far) {
        far = d
        best = p
      }
    }
    if (best) {
      homes.push(best)
    }
    return best?.clone()
  }
  const list = (n: number, make: () => Vector3 | undefined) => Array.from({ length: n }, make).filter((p) => !!p)
  const jets = list(arena ? 3 : 2, () => home(6, 24, 26))
  const ball = home(6, 10, 14) ?? spawn.clone()
  let mill: Park['spots']['mill'] = null
  let reach = arena ? 44 : 75
  for (let t = 0; t < 500; t++) {
    const p = floor[(lottery() * floor.length) | 0]!
    const angle = ((lottery() * 8) | 0) * 0.7854
    const d = run(p.x, p.y, p.z, angle, 130)
    if (d > reach && p.distanceTo(spawn) > 30) {
      reach = d
      const along = new Vector3(Math.cos(angle), Math.sin(angle), 0)
      mill = {
        a: p
          .clone()
          .addScaledVector(along, 6)
          .setZ(p.z + 5),
        b: p
          .clone()
          .addScaledVector(along, d - 6)
          .setZ(p.z + 5),
      }
    }
  }
  const chips = list(7, () => home(4, 6, 12))
  return { jets, ball, mill, chips }
}
