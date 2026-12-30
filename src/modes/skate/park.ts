// Builds a park from a part: pours the field, finds floors, spawn point and gaps, and returns what the sim, the camera and the scene all read.

import { type BufferGeometry, Vector3 } from 'three'
import type { Part } from '../../core/part'
import { concreteGeometry } from './concrete'
import { breathe, buildField, type Field } from './field'
import type { Piece } from './kit'
import { findGaps, findHomes, findLetters, findSecret, findWalls, nameFloors } from './landmarks'
import { aboveGround, type Bore, findLips, findRails, findRound, railOf } from './rails'
import { survey } from './survey'

export const UP = new Vector3(0, 0, 1)

/** An outside edge you can grind: a polyline in park units. */
export interface Rail {
  id: number
  points: Array<Vector3>
  /** Distance along the rail at each point. */
  at: Array<number>
  length: number
  closed: boolean
  z: number
  name: string
  /** Not an edge of the drawing: traced along a lip. */
  traced?: boolean
}

/** A stretch of level ground. */
export interface Floor {
  name: string
  z: number
  cells: ArrayLike<number>
  enclosure: number
}
export type Ground = Floor & { cells: Array<number> }

/** Something with a name to jump over or between. The list is the same every time a part loads. */
export interface Gap {
  id: string
  name: string
  base: number
  /** Over a spot on the plan... */
  over?: { center: Vector3; radius: number }
  /** ...or from one floor, or rail, to another, either way. */
  floors?: [number, number]
  rails?: [number, number]
}

interface Pickup {
  char: string
  position: Vector3
  /** Where that is, if it is anywhere special. */
  says?: string
}

/** Somewhere in the lab to try something. */
export interface Station {
  name: string
  /** Where to stand, and which way to face. */
  p: Vector3
  direction: Vector3
}

export interface Park {
  part: Part
  /** Part millimetres to park units. */
  k: number
  field: Field
  concrete: BufferGeometry
  rails: Array<Rail>
  rim: Rail | null
  bores: Array<Bore>
  /** Round things that stand up. */
  posts: Array<Bore>
  gaps: Array<Gap>
  floors: Array<Floor>
  /** The real part, as W × D × H. */
  size: string
  /** Park units as millimetres of the real part. */
  mm: (units: number) => string
  /** Which floor each column of the grid belongs to, or -1. */
  floorOf: Int32Array
  /** The same for a point close to that floor. */
  floorAt: (p: Vector3) => number
  pieces: Array<Pick<Piece, 'name' | 'look'>>
  /** Where the moving things live. */
  spots: { jets: Array<Vector3>; chips: Array<Vector3>; ball: Vector3; mill: { a: Vector3; b: Vector3 } | null }
  spawn: Vector3
  spawnDirection: Vector3
  floorZ: number
  groundZ: number
  /** No walls of its own, so a bowl was poured round it and the table is the floor. */
  arena: boolean
  /** Walls all round: leaving means falling out of the world. */
  enclosed: boolean
  letters: Array<Pickup>
  secret: Vector3
  /** Plenty of open floor points, for letters, the bot and decals. */
  floor: Array<Vector3>
  bounds: { min: Vector3; max: Vector3 }
  /** Walls worth painting, and which way they face. */
  walls: Array<{ point: Vector3; normal: Vector3 }>
  /** Only in the feel lab: places to start from, by name. */
  stations?: Array<Station>
}

/** Fresh from the pour: its furniture still knows its shape. */
export type Built = Omit<Park, 'pieces'> & { pieces: Array<Piece> }

/** Park units as millimetres of the real part, in words. */
export const realSize = (k: number, scale: number) => (units: number) => {
  const mm = units / k / scale
  return mm >= 10 ? mm.toFixed(0) : mm.toFixed(1)
}
export const floorFinder =
  ({ nx, cell, origin }: Field, floorOf: Int32Array, floors: Array<Pick<Floor, 'z'>>) =>
  (p: Vector3) => {
    const f = floorOf[Math.round((p.x - origin.x) / cell) + nx * Math.round((p.y - origin.y) / cell)] ?? -1
    return f >= 0 && Math.abs(floors[f]!.z - p.z) < 3 ? f : -1
  }

/** `plan` is where the furniture goes; without one the part decides. `trowel` makes something to look at of the pour. */
export const buildPark = async (
  part: Part,
  progress: (t: number, label: string) => void,
  plan = survey(part, 255 / part.size.length()),
  trowel: (field: Field) => Promise<BufferGeometry> | BufferGeometry = concreteGeometry,
): Promise<Built> => {
  progress(0, 'Reading the drawing')
  const { k, arena, groundZ, pieces } = plan
  const { field, heights, toDrop, lip } = await buildField(part, plan, 6, (t) =>
    progress(t * 0.9, t < 0.5 ? 'Probing the walls' : t < 0.7 ? 'Mixing concrete' : 'Pouring transitions'),
  )
  const { nx, ny, cell, origin } = field
  const plane = nx * ny
  const smooth = trowel(field)

  // The biggest walled-in floor is the park.
  const label = new Int32Array(plane).fill(-1)
  const floors: Array<Ground & { score: number }> = []
  const px = (i: number) => origin.x + (i % nx) * cell
  const py = (i: number) => origin.y + ((i / nx) | 0) * cell
  // Ramps join the bench to the deck on open parts, and are neither.
  const step = arena ? 0.22 : 0.8
  for (let i = 0; i < plane; i++) {
    if (label[i]! >= 0 || (heights[i]! <= groundZ + 0.5 && !arena) || toDrop[i]! < 5) {
      continue
    }
    const cells = [i]
    label[i] = floors.length
    for (let q = 0; q < cells.length; q++) {
      const c = cells[q]!
      for (const o of [1, -1, nx, -nx]) {
        const j = c + o
        if (j < 0 || j >= plane || label[j]! >= 0 || toDrop[j]! < 5 || Math.abs(heights[j]! - heights[c]!) > step) {
          continue
        }
        label[j] = floors.length
        cells.push(j)
      }
    }
    let walled = 0
    let rays = 0
    for (let q = 0; q < cells.length; q += Math.ceil(cells.length / 40)) {
      for (let a = 0; a < 8; a++) {
        rays++
        for (let r = 2; r < 260; r += 2) {
          if (
            field.xyz(
              px(cells[q]!) + Math.cos(a * 0.785) * r,
              py(cells[q]!) + Math.sin(a * 0.785) * r,
              heights[cells[q]!]! + 5,
            ) < 0
          ) {
            walled++
            break
          }
        }
      }
    }
    const enclosure = walled / rays
    floors.push({ name: '', cells, z: heights[i]!, enclosure, score: cells.length * (0.12 + enclosure ** 2) })
  }
  const ids = floors.map((f) => f)
  // The ground outside the poured bowl is nowhere to be.
  if (arena) {
    const edge = (c: number) => c < nx * 3 || c >= plane - nx * 3 || c % nx < 3 || c % nx > nx - 4
    const inside = floors.filter((f) => !f.cells.some(edge))
    floors.splice(0, floors.length, ...inside)
  }
  floors.sort((a, b) => b.score - a.score)
  const spare: Ground = { name: '', cells: [((plane / 2) | 0) + (nx >> 1)], z: part.max.z * k, enclosure: 0 }
  // Stand on the part, not beside it, if it has a deck to stand on.
  const deck = arena
    ? floors
        .filter((f) => f.z > groundZ + 3 && f.cells.length * cell * cell > 1600)
        .sort((a, b) => b.cells.length - a.cells.length)[0]
    : undefined
  const main: Ground = deck ?? floors[0] ?? spare
  const enclosed = !arena && main.enclosure > 0.6
  const floorZ = main.z

  // Start with the longest clear run ahead.
  const spawn = new Vector3()
  const spawnDirection = new Vector3(1, 0, 0)
  const floor: Array<Vector3> = []
  let longest = 0
  const grounds = arena
    ? [main, ...floors.filter((f) => f !== main && f.cells.length * cell * cell > 900).slice(0, 5)]
    : [main]
  const total = grounds.reduce((t, g) => t + g.cells.length, 0)
  const run = (x: number, y: number, z: number, angle: number, most = 150) => {
    let r = 0
    while (
      r < most &&
      field.xyz(x + Math.cos(angle) * r, y + Math.sin(angle) * r, z + 5) > 2.5 &&
      Math.abs(field.xyz(x + Math.cos(angle) * r, y + Math.sin(angle) * r, z)) < 1.4
    ) {
      r += 2
    }
    return r
  }
  for (const g of grounds) {
    for (let q = 0; q < g.cells.length; q += Math.max(1, Math.floor(total / 700))) {
      const c = g.cells[q]!
      const x = px(c)
      const y = py(c)
      if (field.xyz(x, y, g.z + 5) < 4.5 || Math.abs(field.xyz(x, y, g.z)) > 0.5) {
        continue
      }
      floor.push(new Vector3(x, y, g.z))
      if (g !== main) {
        continue
      }
      for (let a = 0; a < 16; a++) {
        const r = run(x, y, g.z, a * 0.3927)
        if (r > longest) {
          longest = r
          spawn.set(x, y, floorZ)
          spawnDirection.set(Math.cos(a * 0.3927), Math.sin(a * 0.3927), 0)
        }
      }
    }
  }
  if (floor.length === 0) {
    spawn.set(part.center.x * k, part.center.y * k, part.max.z * k)
    floor.push(spawn.clone())
  }
  if (longest === 0) {
    spawn.copy(floor[0]!)
  }

  progress(0.9, 'Waxing the edges')
  await breathe()
  const rails = findRails(part, k, field)
  for (const r of findLips(field, heights, [...rails, ...pieces.flatMap((p) => p.rails.map(railOf))], floorZ)) {
    rails.push({ ...r, id: rails.length })
  }
  if (lip) {
    const at = [0]
    for (let i = 1; i < lip.length; i++) {
      at.push(at[i - 1]! + lip[i]!.distanceTo(lip[i - 1]!))
    }
    rails.push({ id: rails.length, points: lip, at, length: at[at.length - 1]!, closed: true, z: lip[0]!.z, name: '' })
  }
  const poured = rails[rails.length - 1]!
  for (const piece of pieces) {
    for (const edge of piece.rails) {
      const points = aboveGround(field, edge)
      if (points.length < 2) {
        continue
      }
      const at = [0]
      for (let i = 1; i < points.length; i++) {
        at.push(at[i - 1]! + points[i]!.distanceTo(points[i - 1]!))
      }
      rails.push({
        id: rails.length,
        points,
        at,
        length: at[at.length - 1]!,
        closed: points[0]!.distanceTo(points[points.length - 1]!) < 0.01,
        z: points[0]!.z,
        name: `the ${piece.name}`,
      })
    }
  }
  const loops = rails.filter((r) => r.length > 60).sort((a, b) => (b.z - a.z !== 0 ? b.z - a.z : b.length - a.length))
  let rim: Rail | null =
    loops.filter((r) => r.z > (loops[0]?.z ?? 0) - 3).sort((a, b) => b.length - a.length)[0] ?? null
  if (lip) {
    rim = poured
  }
  for (const r of rails) {
    if (r.name) {
      continue
    }
    r.name =
      rim && Math.abs(r.z - rim.z) < 3
        ? 'the Rim'
        : r.z > floorZ + 12
          ? 'the Ledge'
          : r.z > floorZ + 1
            ? 'the Block'
            : 'the Curb'
  }
  const round = findRound(part, k, field)
  const bores = round.bores
    .filter((b) => b.radius >= 2.6 && b.center.z < floorZ + 14 && b.center.z > floorZ - 10)
    .slice(0, 12)
  const posts = round.posts.filter((b) => b.center.z > groundZ + 2).slice(0, 12)

  const letters = findLetters({ arena, floor, field, main, heights, floorZ, px, py, rails, part, spawn, k })
  const secret = findSecret({ floors, floor, main, spawn, field, part, arena, px, py })
  const walls = findWalls(field, floor)
  const named = nameFloors({ floors, main, field, arena, groundZ, floorZ, px, py })
  const index = ids.map((f) => floors.indexOf(f))
  const floorOf = label.map((f) => index[f] ?? -1)

  const real = realSize(k, part.scale)
  const gaps = findGaps({ part, k, bores, posts, floorZ, pieces, named, floors, rails, px, py, real })
  const { jets, ball, mill, chips } = findHomes({ floor, field, spawn, arena, run })

  progress(0.94, 'Troweling')
  await breathe()
  const concrete = await smooth
  progress(1, 'Drop in')
  return {
    part,
    k,
    field,
    concrete,
    rails,
    rim,
    bores,
    posts,
    gaps,
    floors,
    floorOf,
    floorAt: floorFinder(field, floorOf, floors),
    mm: real,
    size: `${[part.size.x, part.size.y, part.size.z].map((d) => real(d * k)).join(' × ')} mm`,
    pieces,
    spots: { jets, chips, ball, mill },
    spawn,
    spawnDirection,
    floorZ,
    groundZ,
    arena,
    enclosed,
    letters,
    secret,
    floor,
    bounds: { min: part.min.clone().multiplyScalar(k), max: part.max.clone().multiplyScalar(k) },
    walls,
  }
}
