import { must, or } from '../../../../core/must'
import { type BufferGeometry, Color } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { faces, merge } from '../../render/models'
import { S } from '../../people/rig'
import { carved } from '../../people/still'
import type { Look } from '../../people/look'

/* Whoever sits in a plane, hangs from a parachute or takes drawings at a window: real people, in the paint of the planes and part of the same mesh. */

type P3 = [number, number, number]
type Geo = BufferGeometry
const { cos, sin, PI } = Math
const LEATHER = '#5b3a26'
const DARK = '#15171a'
const GLASS = '#0a1426'

const leather = {
  over: 'jacket',
  upper: 'turtle',
  lower: 'trousers',
  feet: 'boot',
  hat: 'flyer',
  cut: 0,
  shoes: '#2b1c14',
  legs: '#5a5444',
  top: '#e9dfc8',
  scarf: '#ffffff',
  hair: '#5b3b28',
} as const
/** You are the first. The others keep their goggles down, and not all of them shave. */
export const FLYERS: Array<Look> = [
  {
    ...leather,
    sort: 'he',
    like: 0,
    skin: '#e8b890',
    eyes: '#4f7f9c',
    overColor: '#7a4a2a',
    hatColor: '#6b4027',
    glasses: 'perched',
  },
  {
    ...leather,
    sort: 'he',
    like: 2,
    skin: '#c98d63',
    eyes: '#3a2214',
    overColor: '#3f3a36',
    hatColor: '#33291f',
    glasses: 'goggles',
    face: 'stache',
    hair: '#2a1d16',
  },
  {
    ...leather,
    sort: 'she',
    like: 1,
    skin: '#a56b45',
    eyes: '#4a2c18',
    overColor: '#5a3426',
    hatColor: '#4a2f20',
    glasses: 'goggles',
    hair: '#1c1512',
  },
  {
    ...leather,
    sort: 'he',
    like: 4,
    skin: '#dfa27a',
    eyes: '#5f8a6a',
    overColor: '#4c4a35',
    hatColor: '#54351f',
    glasses: 'goggles',
    face: 'full',
    hair: '#a23c1e',
  },
]
/** Puts something with an index beside something with an index, which costs nothing. */
export const beside = (...l: Array<Geo>) => mergeGeometries(l)

/** A strip of cloth in the wind, from `at` back: how long, how wide, and which wave it is on. */
const streamer = (at: P3, long: number, wide: number, wave: number, color: string) => {
  const [v, f]: [Array<P3>, Array<Array<number>>] = [[], []]
  const n = 9
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const [x, y, z] = [
      at[0] - long * t,
      at[1] + 0.13 * long * t * sin(wave + t * 5.4),
      at[2] + long * (0.12 * sin(wave * 1.7 + t * 6.6) * t + 0.3 * t * (1.4 - t)),
    ]
    const w = wide * (0.62 + 0.38 * t)
    const tilt = 0.5 * sin(wave + t * 4)
    for (const [e, q] of [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ] as const) {
      v.push([x, y + e * w * 0.5 * cos(tilt) + q * 0.0035 * sin(tilt), z + e * w * 0.5 * sin(tilt) + q * 0.0035])
    }
    if (i !== 0) {
      for (let k = 0; k < 4; k++) {
        const [a, b] = [(i - 1) * 4 + k, (i - 1) * 4 + ((k + 1) % 4)]
        f.push([a, b, b + 4, a + 4])
      }
    }
  }
  f.push([n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3])
  return faces(v, f, color)
}

/** What is out of sight in there: legs, shoes. */
const BELOW = /\|(legs|shoes|shins|teeth)/
/** At the stick, seen from the belt up. `z` is where the shoulders are. */
export const pilot = (who: number, x: number, z: number, size: number, scarf: string): Geo => {
  const look = { ...must(FLYERS[who], 'flyer'), scarf }
  const g = carved(look, size, 'drive', {
    not: BELOW,
    face: who !== 0 ? 2 : 1,
    how: (rig, s) => {
      rig.reach(s, 0, [0.29, 0.03, 0.83], [-0.7, 0.7, -1])
      rig.reach(s, 1, [0.285, -0.03, 0.76], [-0.7, -0.7, -1])
    },
  })
    .clone()
    .translate(x, 0, z - 0.9 * size)
  const neck = z + 0.04 * size
  return beside(
    g,
    merge([
      streamer([x - 0.11 * size, 0.03 * size, neck], 0.95 * size, 0.13 * size, 0.6, scarf),
      streamer(
        [x - 0.11 * size, -0.02 * size, neck - 0.02 * size],
        0.72 * size,
        0.12 * size,
        2.7,
        `#${new Color(scarf).multiplyScalar(0.8).getHexString()}`,
      ),
    ]),
  )
}

/** Down by parachute, the shoulders at `z`: both hands on the lines, legs dangling. */
export const jumper = (z: number, size: number): Geo => {
  const g = carved(
    {
      ...must(FLYERS[3], 'flyer'),
      legs: '#4a5a6e',
      overColor: '#6b4630',
      scarf: '#f0b429',
      bag: 'pack',
      bagColor: '#8a9a62',
    },
    size,
    'stand',
    {
      how: (rig, s) => {
        s[S.up] = s[S.up + 1] = 0.3
        s[S.pelvis + 1] = -0.1
        s[S.head + 1] = 0.14
        s[S.open] = 0.2
        for (const i of [0, 1]) {
          rig.reach(s, i, [0.06, i !== 0 ? -0.235 : 0.235, 1.69], [-0.5, i !== 0 ? -1 : 1, -0.4])
          s[S.curl + i] = 1.2
          s[S.thumb + i] = 0.9
        }
        rig.plant(s, 0, 0.1, 0.1, 0.07, 0.75, 0.2, 0.3)
        rig.plant(s, 1, -0.12, 0.1, 0.02, 1, 0.1, 0.3)
      },
    },
  )
  return g.clone().translate(0, 0, z - 1.29 * size)
}
/** Everybody who may turn up in the air, cut while nobody looks: the first of each takes long. */
export const CREW: Array<() => Geo> = [
  ...FLYERS.map((_, i) => () => pilot(i, 0, 0, 0.3, '#ffffff')),
  () => jumper(0, 0.36),
]
/** Behind the counter where drawings are handed in, and glad of every one of them. */
export const clerk = (x: number, y: number, size: number, counter: number): Geo =>
  carved(
    {
      sort: 'she',
      like: 3,
      cut: 4,
      skin: '#c98d63',
      hair: '#3a2214',
      eyes: '#4a2c18',
      upper: 'shirt',
      top: '#f2eee2',
      over: 'cardigan',
      overColor: '#3f7d8f',
      legs: '#2b3a48',
      shoes: '#2b1c14',
      hat: 'visor',
      hatColor: '#4f9d58',
      glasses: 'round',
    },
    size,
    'wave',
    { not: BELOW, face: 1 },
  )
    .clone()
    .translate(x, y, counter - 0.95 * size)

/** Where they sit: a tub with a padded sill, a pane in front, and what one leans against. `z` is the sill; `l`, `w`: half of it; `h`: how high the pane is. */
export const cockpit = (
  x: number,
  z: number,
  [l, w, h]: P3,
  color: string,
  o: { back?: string; tail?: number; deep?: number } = {},
): Array<Geo> => {
  const N = 22
  const out: Array<Geo> = []
  const ring = (k: number, z1: number, a: number): P3 => [x + l * k * cos(a), w * k * sin(a), z1]
  /** Strips between rings, each as many corners. */
  const strips = (rings: Array<Array<P3>>, c: string, close = true) => {
    const n = rings[0]!.length
    const f: Array<Array<number>> = []
    for (let j = 0; j + 1 < rings.length; j++) {
      for (let i = 0; i < (close ? n : n - 1); i++) {
        const [a, b] = [j * n + i, j * n + ((i + 1) % n)]
        f.push([a, b, b + n, a + n])
      }
    }
    return soft(faces(rings.flat(), f, c))
  }
  const round = (k: number, z1: number) => Array.from({ length: N }, (_, i) => ring(k, z1, (i / N) * 2 * PI))
  const deep = o.deep ?? 0.07
  out.push(
    strips([round(1.34, z - deep), round(1.17, z - deep * 0.5), round(1.07, z - deep * 0.18), round(1.03, z)], color),
  )
  // The sill: leather, padded.
  const r = 0.0095
  out.push(
    strips(
      Array.from({ length: 7 }, (_, j) => {
        const b = (j / 6) * 2 * PI
        return round(1.03 + (cos(b) * r) / w, z + 0.002 + sin(b) * r)
      }),
      LEATHER,
    ),
  )
  out.push(faces(round(1.02, z - 0.003), [Array.from({ length: N }, (_, i) => i)], DARK))
  /** A piece of an egg over the sill, from angle to angle as seen from the front. */
  const egg = (from: number, to: number, long: number, high: number, c: string, n = 6) => {
    const M = 12
    return strips(
      Array.from({ length: n + 1 }, (_, j) => {
        const a = from + ((to - from) * j) / n
        return Array.from({ length: M + 1 }, (_, i): P3 => {
          const e = (i / M) * PI
          return [
            x + (cos(a) > 0 ? l : long) * cos(a) * 1.02,
            w * 1.02 * sin(a) * cos(e),
            z + 0.004 + high * sin(a) * sin(e),
          ]
        })
      }),
      c,
      false,
    )
  }
  const arch = (a: number, long: number, high: number, c: string) => {
    const M = 14
    return strips(
      Array.from({ length: M + 1 }, (_, i) => {
        const e = (i / M) * PI
        const [cx, cy, cz] = [
          x + (cos(a) > 0 ? l : long) * cos(a) * 1.02,
          w * 1.02 * sin(a) * cos(e),
          z + 0.004 + high * sin(a) * sin(e),
        ]
        return Array.from({ length: 6 }, (_, k): P3 => {
          const b = (k / 6) * 2 * PI
          return [cx + cos(b) * 0.0085, cy + sin(b) * 0.0085 * cos(e), cz + sin(b) * 0.0085 * sin(e)]
        })
      }),
      c,
    )
  }
  const front = 0.98
  out.push(egg(0.02, front, l, h, GLASS), arch(front, l, h, color))
  const [behind, tail] = [2.2, o.tail ?? l]
  out.push(egg(behind, PI - 0.02, tail, h, o.back ?? GLASS), arch(behind, tail, h, color))
  // The bulkhead, and a pad for the head.
  const wall = Array.from({ length: 13 }, (_, i): P3 => {
    const e = (i / 12) * PI
    return [x + tail * cos(behind) * 1.02, w * 1.02 * sin(behind) * cos(e), z + 0.004 + h * sin(behind) * sin(e)]
  })
  out.push(faces(wall, [wall.map((_, i) => i)], '#2b2f36'))
  return out
}
/** Faces that belong to one round thing share their light. */
const soft = (g: Geo) => {
  const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')]
  const sum = new Map<string, P3>()
  const key = (i: number) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`
  for (let i = 0; i < p.count; i++) {
    const k = key(i)
    const s = sum.get(k) ?? [0, 0, 0]
    s[0] += n.getX(i)
    s[1] += n.getY(i)
    s[2] += n.getZ(i)
    sum.set(k, s)
  }
  for (let i = 0; i < p.count; i++) {
    const s = must(sum.get(key(i)))
    const l = or(Math.hypot(...s), 1)
    n.setXYZ(i, s[0] / l, s[1] / l, s[2] / l)
  }
  return g
}
