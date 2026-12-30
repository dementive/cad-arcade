// The feel lab: a flat slab with ramps, rails, stairs and gaps in fixed places, used to tune and measure how skating feels.

import { BoxGeometry, Matrix4, Vector3 } from 'three'
import { buildSource } from '../../core/import'
import type { Part } from '../../core/part'
import { isPoint, type Piece, pipe, profile } from './kit'
import { type Built, buildPark, type Station } from './park'
import { M } from './tune'

type P2 = [number, number]

/** The slab, in metres. Its top is the ground, its middle is the origin. */
export const LAB = { x: 110, y: 70, thick: 2 }
const GROUND = LAB.thick * M

/** A round transition from the ground up: `r` is its radius, `h` where it stops. The lip is at u = 0, the ground at +u. */
const curve = (h: number, r: number, n = 40): Array<P2> => {
  const most = Math.acos(Math.max(-1, 1 - h / r))
  const lip = r * Math.sin(most)
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = (most * i) / n
    return [lip - r * Math.sin(a), r * (1 - Math.cos(a))] satisfies P2
  })
}

interface Spot {
  name: string
  piece: (at: (x: number, y: number, z?: number) => Vector3) => Array<Piece>
  /** Where to start for it, in metres, and which way it is. */
  from: [number, number]
  way: number
}

/**
 * The feel lab, in metres: one of everything, square to the axes, with room to run at it. It goes through the same
 * grid and the same concrete as a real part, so what you feel here is what you get there.
 */
const spots: Array<Spot> = [
  { name: 'Flat', piece: () => [], from: [-52, -29], way: 0 },
  {
    name: 'Kerb',
    from: [-54, -20.2],
    way: 0,
    piece: (at) => [box('Kerb', 'steel', at(-38, -17), 10, 4, 0.15)],
  },
  {
    name: 'Ledge',
    from: [-31, -14.9],
    way: 0,
    piece: (at) => [box('Ledge', 'black', at(-18, -16), 8, 1.2, 0.45)],
  },
  {
    name: 'Rail',
    from: [-13, -15.5],
    way: 0,
    piece: (at) => [pipe('Rail', 'orange', [at(-2, -16, 0.6), at(6, -16, 0.6)], 0.1 * M, GROUND)],
  },
  {
    name: 'Funbox',
    from: [7, -16],
    way: 0,
    piece: (at) => [
      side(
        'Funbox',
        'steel',
        at(18, -16),
        0,
        [
          [-5, 0],
          [5, 0],
          [1.5, 1],
          [-1.5, 1],
        ],
        5,
        [
          [
            [-1.5, 1],
            [1.5, 1],
          ],
        ],
      ),
    ],
  },
  {
    name: 'Gap',
    from: [21, -8],
    way: 0,
    piece: (at) => [
      side('Take-off', 'steel', at(36, -8), 0, [[-4.6, 0], [0, 0], [0, 1.2], ...kick(4.6, 1.2)], 5, [[0, 1.2]]),
      side(
        'Landing',
        'steel',
        at(41, -8),
        0,
        [
          [0, 0],
          [5, 0],
          [0, 1.2],
        ],
        5,
        [[0, 1.2]],
      ),
    ],
  },
  {
    name: 'Wall',
    from: [30, -29],
    way: 0,
    piece: (at) => [
      side(
        'Wall',
        'steel',
        at(50, -29),
        Math.PI,
        [
          [-0.6, 0],
          [0, 0],
          [0, 4],
          [-0.6, 4],
        ],
        12,
        [[0, 4]],
      ),
    ],
  },
  {
    name: '3 m quarter',
    from: [-33, 4],
    way: Math.PI,
    piece: (at) => [quarter('Quarter 3 m', at(-50, 4), 0, 3, 3, 12)],
  },
  {
    name: '2 m quarter',
    from: [-46, 4],
    way: 0,
    piece: (at) => [quarter('Quarter 2 m', at(-28, 4), Math.PI, 2, 2, 12)],
  },
  {
    name: 'Half pipe',
    from: [-8, 4],
    way: 0,
    piece: (at) => {
      const up = curve(3, 3).map(([u, z]) => [u - 5, z] satisfies P2)
      return [
        side(
          'Half pipe',
          'wood',
          at(-8, 4),
          0,
          [[-7.5, 0], [7.5, 0], [7.5, 3], ...up.map(([u, z]) => [-u, z] satisfies P2).reverse(), ...up, [-7.5, 3]],
          14,
          [
            [-5, 3],
            [5, 3],
          ],
        ),
      ]
    },
  },
  {
    name: 'Spine',
    from: [4, 4],
    way: 0,
    piece: (at) => {
      const up = curve(2, 2.6).map(([u, z]) => [u + 0.05, z] satisfies P2)
      return [
        side('Spine', 'wood', at(18, 4), 0, [...up, ...up.map(([u, z]) => [-u, z] satisfies P2).reverse()], 12, [
          [-0.05, 2],
          [0.05, 2],
        ]),
        quarter('Quarter 2 m', at(36, 4), Math.PI, 2, 2, 12),
      ]
    },
  },
  {
    name: 'Bank',
    from: [-53, 24],
    way: 0,
    piece: (at) => [
      side(
        'Bank',
        'wood',
        at(-36, 24),
        Math.PI,
        [
          [-4, 0],
          [2 * Math.sqrt(3), 0],
          [0, 2],
          [-4, 2],
        ],
        10,
        [[0, 2]],
      ),
    ],
  },
  {
    name: 'Stairs',
    from: [-27, 24],
    way: 0,
    piece: (at) => {
      const steps = Array.from({ length: 5 }, (_, i): Array<P2> => [
        [(4 - i) * 0.3 + 0.3, 0.17 * i],
        [(4 - i) * 0.3 + 0.3, 0.17 * (i + 1)],
      ]).flat()
      return [
        side('Stairs', 'steel', at(-6, 24), 0, [[-12, 0], ...steps, [0, 0.85], [-8, 0.85]], 6, []),
        pipe('Handrail', 'orange', [at(-6.4, 24, 1.45), at(-4.1, 24, 0.6)], 0.08 * M, GROUND),
      ]
    },
  },
]

const kick = (length: number, h: number): Array<P2> => {
  // A shallow round kicker, from its lip back down to the ground.
  const r = (length * length + h * h) / (2 * h)
  return Array.from({ length: 12 }, (_, i) => {
    const u = -length * ((i + 1) / 13)
    return [u, r - Math.sqrt(r * r - (length + u) ** 2)] satisfies P2
  })
}
/** A side profile in metres. */
const side = (
  name: string,
  look: Piece['look'],
  at: Vector3,
  yaw: number,
  points: Array<P2>,
  width: number,
  rails: Array<[P2, P2] | P2>,
) => {
  const up = ([u, z]: P2): P2 => [u * M, z * M]
  return profile(
    name,
    look,
    at,
    yaw,
    points.map(up),
    width * M,
    rails.map((r): [P2, P2] | P2 => (isPoint(r) ? up(r) : [up(r[0]), up(r[1])])),
  )
}
const box = (name: string, look: Piece['look'], at: Vector3, length: number, width: number, h: number) => {
  const l = length / 2
  return side(
    name,
    look,
    at,
    0,
    [
      [-l, 0],
      [l, 0],
      [l, h],
      [-l, h],
    ],
    width,
    [
      [
        [-l, h],
        [l, h],
      ],
    ],
  )
}
/** A quarter pipe: lip at `at`, ground toward `yaw`, a deck behind it. */
const quarter = (name: string, at: Vector3, yaw: number, h: number, r: number, width: number) =>
  side(name, 'wood', at, yaw, [[-2.5, 0], ...curve(h, r), [-2.5, h]], width, [[0, h]])

/** A slab with no features of its own. */
const slab = () => {
  const g = new BoxGeometry(LAB.x * M, LAB.y * M, LAB.thick * M).toNonIndexed()
  const faces = {
    position: new Float32Array(g.getAttribute('position').array),
    normal: new Float32Array(g.getAttribute('normal').array),
    ends: [2, 4, 6, 8, 10, 12],
  }
  return buildSource({ id: 'lab', name: 'Feel lab', faces, turn: new Matrix4() })
}

let part: Part | null = null
/** Made once; it never changes. */
export const labPart = () => (part ??= slab())
export const buildLab = async (
  progress: (t: number, label: string) => void = () => {},
  part = labPart(),
  trowel?: Parameters<typeof buildPark>[3],
): Promise<Built> => {
  const k = (LAB.x * M) / part.size.x
  const at = (x: number, y: number, z = 0) => new Vector3(x * M, y * M, GROUND + z * M)
  const pieces = spots.flatMap((s) => s.piece(at))
  const park = await buildPark(part, progress, { k, arena: false, groundZ: 0, pieces }, trowel)
  const stations: Array<Station> = spots.map((s) => ({
    name: s.name,
    p: at(...s.from),
    direction: new Vector3(Math.cos(s.way), Math.sin(s.way), 0),
  }))
  return {
    ...park,
    stations,
    spawn: stations[0]!.p,
    spawnDirection: stations[0]!.direction,
    floorZ: GROUND,
    enclosed: false,
    letters: [],
    secret: new Vector3(0, 0, -1e4),
    gaps: [],
    walls: [],
    spots: { jets: [], chips: [], ball: at(0, 0), mill: null },
  }
}
