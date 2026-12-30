// The things standing on the bench beside the part and how they are merged into a few meshes.
import {
  BoxGeometry,
  type BufferGeometry,
  BufferAttribute,
  BufferGeometry as Geometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Matrix4,
  Path as Hole,
  Quaternion,
  Shape,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Part } from '../../core/part'
import { fluted } from './models'

/** Things standing on the bench. `at` is where, z being the bench; sizes in mm, at true scale beside a 225 mm part. */
export type Prop =
  | { kind: 'mug'; at: [number, number]; r: number; h: number; turn?: number }
  | { kind: 'jack'; at: [number, number]; h: number; r?: number }
  | { kind: 'block'; at: [number, number]; size: [number, number, number]; turn?: number; z?: number | undefined }
  | { kind: 'pencil'; at: [number, number]; turn: number; long: number }
  | { kind: 'hexkey'; at: [number, number]; turn: number; r: number }
  | { kind: 'ruler'; at: [number, number]; turn: number; long: number }
  | { kind: 'caliper'; at: [number, number]; turn: number }
  | { kind: 'nut'; at: [number, number]; r: number; turn?: number }
  | { kind: 'toolbox'; at: [number, number]; turn: number }
  | { kind: 'holder'; at: [number, number]; r: number; long: number }
  | { kind: 'endmill'; at: [number, number]; r: number; long: number }
  | { kind: 'can'; at: [number, number]; color: string }
  | { kind: 'screw'; at: [number, number]; turn: number; r: number; long: number }

export interface Skin {
  /** Painted things are shiny enamel or wood; the rest is metal. */
  metal: boolean
  geometry: BufferGeometry
}

const tint = (geometry: BufferGeometry, color: string | ((p: Vector3) => string)) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry
  const p = g.getAttribute('position')
  const out = new Float32Array(p.count * 3)
  const c = new Color()
  const v = new Vector3()
  for (let i = 0; i < p.count; i++) {
    if (typeof color === 'string') {
      if (i === 0) {
        c.set(color)
      }
    } else {
      c.set(
        color(
          v.set(
            (p.getX(i - (i % 3)) + p.getX(i - (i % 3) + 1) + p.getX(i - (i % 3) + 2)) / 3,
            (p.getY(i - (i % 3)) + p.getY(i - (i % 3) + 1) + p.getY(i - (i % 3) + 2)) / 3,
            (p.getZ(i - (i % 3)) + p.getZ(i - (i % 3) + 1) + p.getZ(i - (i % 3) + 2)) / 3,
          ),
        ),
      )
    }
    out.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new BufferAttribute(out, 3))
  for (const name of Object.keys(g.attributes)) {
    if (!['position', 'normal', 'color'].includes(name)) {
      g.deleteAttribute(name)
    }
  }
  return g
}
/** A cylinder standing on z. */
const rod = (r0: number, r1: number, h: number, sides = 40) =>
  new CylinderGeometry(r1, r0, h, sides).rotateX(Math.PI / 2).translate(0, 0, h / 2)
const lathe = (points: Array<[number, number]>, sides = 72) =>
  toCreasedNormals(
    new LatheGeometry(
      points.map(([x, y]) => new Vector2(x, y)),
      sides,
    ).rotateX(Math.PI / 2),
    0.6,
  )

const MAKE: {
  [K in Prop['kind']]: (p: Extract<Prop, { kind: K }>) => {
    paint?: Array<BufferGeometry>
    metal?: Array<BufferGeometry>
  }
} = {
  mug: ({ r, h }) => {
    const w = 4.4
    const body = lathe(
      [
        [0, 0],
        [r - 6, 0],
        [r - 3, 1.5],
        [r - 2, 6],
        [r, 14],
        [r, h * 0.42],
        [r, h * 0.421],
        [r, h * 0.62],
        [r, h * 0.621],
        [r, h - 2],
        [r - 0.6, h - 0.5],
        [r - w / 2, h],
        [r - w + 0.6, h - 0.5],
        [r - w, h - 2],
        [r - w, 8],
        [0, 8],
      ],
      96,
    )
    const handle = new TubeGeometry(
      new CatmullRomCurve3(
        [
          [r - 1.5, h - 14],
          [r + 20, h - 16],
          [r + 27, h - 40],
          [r + 18, h - 66],
          [r - 2, h - 72],
        ].map(([x, z]) => new Vector3(x, 0, z)),
      ),
      40,
      6,
      14,
    )
    const coffee = rod(r - w, r - w, 0.4, 72).translate(0, 0, h - 11)
    return {
      paint: [
        tint(body, (p) => (p.z > h * 0.42 && p.z < h * 0.62 && Math.hypot(p.x, p.y) > r - 1 ? '#f2efe6' : '#c8442f')),
        tint(handle, '#c8442f'),
        tint(coffee, '#2b1408'),
      ],
    }
  },
  jack: ({ h, r = 9 }) => {
    const top = rod(r * 0.95, r * 0.8, 3.5, 40).translate(0, 0, h - 3.5)
    const screw = rod(r * 0.5, r * 0.5, h * 0.5, 28).translate(0, 0, h * 0.48)
    const base = lathe(
      [
        [0, 0],
        [r * 1.45, 0],
        [r * 1.45, 4],
        [r * 1.05, h * 0.42],
        [r * 1.05, h * 0.56],
        [0, h * 0.56],
      ],
      40,
    )
    const grips = Array.from({ length: 28 }, (_, i) =>
      rod(0.7, 0.7, h * 0.12, 6).translate(
        Math.cos((i / 28) * 6.283) * r * 1.07,
        Math.sin((i / 28) * 6.283) * r * 1.07,
        h * 0.43,
      ),
    )
    return {
      metal: [
        tint(top, '#d8dbe0'),
        tint(screw, '#a9adb5'),
        tint(base, '#5d6470'),
        ...grips.map((g) => tint(g, '#7b828e')),
      ],
    }
  },
  block: ({ size: [x, y, z] }) => {
    // A 1-2-3 block: holes right through the wide faces.
    const shape = new Shape([
      new Vector2(-x / 2, -z / 2),
      new Vector2(x / 2, -z / 2),
      new Vector2(x / 2, z / 2),
      new Vector2(-x / 2, z / 2),
    ])
    const step = 15
    const [cols, rows] = [Math.max(1, Math.floor(x / step) - 1), Math.max(1, Math.floor(z / step) - 1)]
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        shape.holes.push(
          new Hole().absarc(
            (i - (cols - 1) / 2) * step,
            (j - (rows - 1) / 2) * step,
            (i + j) % 2 !== 0 ? 3 : 4.4,
            0,
            Math.PI * 2,
            true,
          ),
        )
      }
    }
    const g = new ExtrudeGeometry(shape, {
      depth: y - 1,
      bevelEnabled: true,
      bevelSize: 0.5,
      bevelThickness: 0.5,
      bevelOffset: -0.5,
      bevelSegments: 1,
      curveSegments: 20,
    }).translate(0, 0, -(y - 1) / 2)
    return { metal: [tint(g.rotateX(Math.PI / 2).translate(0, 0, z / 2), '#8b919b')] }
  },
  pencil: ({ long }) => {
    const r = 3.9
    const lie = (g: BufferGeometry) => g.rotateY(Math.PI / 2).translate(0, 0, r * 0.87)
    return {
      paint: [
        tint(lie(rod(r, r, long - 34, 6).rotateZ(Math.PI / 6)), '#f2b01e'),
        tint(lie(rod(r * 0.98, 1, 18, 24)).translate(long - 34, 0, 0), '#e3b98a'),
        tint(lie(rod(1, 0.15, 4, 16)).translate(long - 16, 0, 0), '#26262a'),
        tint(lie(rod(r * 0.95, r * 0.95, 8, 24)).translate(-16, 0, 0), '#e0707a'),
      ],
      metal: [tint(lie(rod(r * 1.04, r * 1.04, 9, 28)).translate(-8.5, 0, 0), '#c9b27a')],
    }
  },
  hexkey: ({ r }) => {
    const path = new CatmullRomCurve3(
      [
        [0, 28],
        [0, 12],
        [1.6, 4.4],
        [6, 1.2],
        [14, 0],
        [95, 0],
      ].map(([x, y]) => new Vector3(x, y, 0)),
      false,
      'catmullrom',
      0.2,
    )
    return {
      metal: [tint(toCreasedNormals(new TubeGeometry(path, 60, r, 6), 0.5).translate(0, 0, r * 0.87), '#3c4048')],
    }
  },
  ruler: ({ long }) => {
    const ticks = Array.from({ length: Math.floor(long) - 3 }, (_, i) => i + 2).map((mm) => {
      const l = mm % 10 === 0 ? 7 : mm % 5 === 0 ? 5 : 3
      return new BoxGeometry(0.22, l, 0.06).translate(mm, 10 - l / 2, 1.02)
    })
    return {
      metal: [
        tint(new BoxGeometry(long, 20, 1).translate(long / 2, 0, 0.5), '#c4c9d0'),
        ...ticks.map((g) => tint(g, '#15171b')),
      ],
    }
  },
  caliper: () => {
    const plate = (points: Array<[number, number]>, depth: number, z: number, color: string) =>
      tint(
        new ExtrudeGeometry(new Shape(points.map(([x, y]) => new Vector2(x, y))), {
          depth,
          bevelEnabled: false,
        }).translate(0, 0, z),
        color,
      )
    return {
      metal: [
        plate(
          [
            [0, -8],
            [235, -8],
            [235, 8],
            [0, 8],
          ],
          3.6,
          2.6,
          '#c9ced6',
        ),
        plate(
          [
            [0, 8],
            [14, 8],
            [3, 24],
            [0, 24],
          ],
          3.6,
          2.6,
          '#c9ced6',
        ),
        plate(
          [
            [-16, -8],
            [0, -8],
            [0, -50],
            [-3, -50],
            [-16, -22],
          ],
          3.6,
          2.6,
          '#c9ced6',
        ),
        plate(
          [
            [48, -11],
            [132, -11],
            [132, 11],
            [48, 11],
          ],
          7.6,
          1.2,
          '#aeb4be',
        ),
        plate(
          [
            [48, -11],
            [64, -11],
            [64, -22],
            [51, -50],
            [48, -50],
          ],
          3.6,
          2.6,
          '#aeb4be',
        ),
        plate(
          [
            [48, 11],
            [51, 24],
            [48, 24],
          ],
          3.6,
          2.6,
          '#aeb4be',
        ),
        tint(rod(5, 5, 4, 32).translate(104, -14, 2), '#8d939d'),
      ],
      paint: [
        plate(
          [
            [60, -9],
            [118, -9],
            [118, 9],
            [60, 9],
          ],
          1.4,
          8.8,
          '#22262d',
        ),
        plate(
          [
            [66, -5.5],
            [106, -5.5],
            [106, 5.5],
            [66, 5.5],
          ],
          0.3,
          10.2,
          '#9fb39a',
        ),
      ],
    }
  },
  toolbox: () => {
    const box = (w: number, d: number, h: number, x: number, y: number, z: number) =>
      new BoxGeometry(w, d, h).translate(x, y, z + h / 2)
    const drawers = [
      [0, 34],
      [36, 34],
      [72, 44],
      [118, 60],
    ]
    return {
      paint: [
        tint(box(330, 180, 190, 0, 0, 0), '#a81f24'),
        ...drawers.map(([z = 0, h = 0]) => tint(box(300, 6, h - 3, 0, -92, z + 7), '#c62a2f')),
      ],
      metal: drawers.map(([z = 0, h = 0]) => tint(box(286, 6, 6, 0, -97, z + h - 4), '#d3d7dd')),
    }
  },
  holder: ({ r, long }) => {
    const steps: Array<[number, number, number, string]> = [
      [16, 13, 36, '#b9bfc8'],
      [23, 23, 9, '#6a717c'],
      [20, 20, 5, '#9aa1ab'],
      [23, 23, 9, '#6a717c'],
      [15, 13, 34, '#3a404a'],
      [r, r, long * 0.45, '#c3c8cf'],
    ]
    let z = 0
    const parts = steps.map(([a, b, h, c]) => {
      const g = tint(rod(a, b, h).translate(0, 0, z), c)
      z += h
      return g
    })
    return { metal: [...parts, tint(rod(r, r, long * 0.55, 12).translate(0, 0, z), '#d2a94a')] }
  },
  // Stood on its shank in a block of beech, the way the good ones are kept.
  endmill: ({ r, long }) => {
    const foot = Math.max(r + 7, 15)
    return {
      paint: [tint(rod(foot, foot - 2, 12, 48), '#b98a55')],
      metal: [
        tint(rod(r, r, long * 0.4, 48).translate(0, 0, 12), '#c3c8cf'),
        tint(
          fluted(3, long * 0.6, 2.4, 0.42, () => r)
            .rotateX(Math.PI / 2)
            .translate(0, 0, 12 + long * 0.7),
          '#d2a94a',
        ),
      ],
    }
  },
  can: ({ color }) => ({
    paint: [
      tint(
        lathe([
          [0, 0],
          [32, 0],
          [33, 2],
          [33, 150],
          [30, 158],
          [18, 164],
          [0, 164],
        ]),
        (p) => (p.z > 40 && p.z < 118 ? '#d8d4c4' : color),
      ),
      tint(rod(14, 13, 26, 32).translate(0, 0, 164), '#c1272d'),
    ],
  }),
  nut: ({ r }) => {
    const shape = new Shape(
      Array.from({ length: 6 }, (_, i) => new Vector2(Math.cos((i / 6) * 6.2832) * r, Math.sin((i / 6) * 6.2832) * r)),
    )
    shape.holes.push(new Hole().absarc(0, 0, r * 0.55, 0, Math.PI * 2, true))
    return {
      metal: [
        tint(
          new ExtrudeGeometry(shape, {
            depth: r * 0.8,
            bevelSize: r * 0.06,
            bevelThickness: r * 0.06,
            bevelOffset: -r * 0.06,
            bevelSegments: 2,
            curveSegments: 28,
          }),
          '#b9bfc8',
        ),
      ],
    }
  },
  screw: ({ r, long }) => {
    const lie = (g: BufferGeometry) => g.rotateY(Math.PI / 2).translate(0, 0, r * 1.7)
    const threads = Array.from({ length: Math.floor(long / 1.6) }, (_, i) =>
      lie(rod(r, r * 0.86, 0.8, 24)).translate(i * 1.6, 0, 0),
    )
    return {
      metal: [
        tint(lie(rod(r * 0.88, r * 0.88, long, 24)), '#8f959f'),
        ...threads.map((g) => tint(g, '#a8aeb8')),
        tint(lie(rod(r * 1.7, r * 1.7, r * 1.9, 32)).translate(-r * 1.9, 0, 0), '#4a4f58'),
      ],
    }
  },
}

const make = <K extends Prop['kind']>(kind: K, prop: Extract<Prop, { kind: K }>) => MAKE[kind](prop)

const placed = (prop: Prop, bench: number) => {
  const { paint = [], metal = [] } = make(prop.kind, prop)
  const m = new Matrix4().compose(
    new Vector3(prop.at[0], prop.at[1], 'z' in prop && prop.z !== undefined ? prop.z : bench),
    new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 'turn' in prop ? (prop.turn ?? 0) : 0),
    new Vector3(1, 1, 1),
  )
  return { paint: paint.map((g) => g.applyMatrix4(m)), metal: metal.map((g) => g.applyMatrix4(m)) }
}

/** What stands further back on the bench, whatever the part; nothing stands on the road. */
export const clutter = (part: Part, road: Array<Vector3> = []): Array<Prop> => {
  const { x, y } = part.center
  const room: Partial<Record<Prop['kind'], number>> = { toolbox: 225, can: 62, block: 66 }
  const clear = (p: Prop) => road.every((c) => Math.hypot(c.x - p.at[0], c.y - p.at[1]) > (room[p.kind] ?? 48))
  const all: Array<Prop> = [
    { kind: 'toolbox', at: [x + 60, y + 480], turn: 0.06 },
    { kind: 'holder', at: [x - 190, y + 385], r: 5, long: 70 },
    { kind: 'holder', at: [x - 250, y + 400], r: 8, long: 84 },
    { kind: 'holder', at: [x - 310, y + 380], r: 3, long: 60 },
    { kind: 'holder', at: [x + 330, y + 330], r: 6, long: 76 },
    { kind: 'can', at: [x + 400, y + 390], color: '#1d3f8f' },
    { kind: 'can', at: [x - 410, y + 60], color: '#1d3f8f' },
    { kind: 'holder', at: [x + 420, y - 90], r: 6, long: 80 },
    { kind: 'holder', at: [x + 440, y - 160], r: 4, long: 64 },
    { kind: 'block', at: [x + 380, y - 260], size: [76.2, 25.4, 50.8], turn: 0.7 },
    { kind: 'toolbox', at: [x - 560, y - 330], turn: 1.9 },
    { kind: 'can', at: [x + 250, y - 420], color: '#27745a' },
    { kind: 'holder', at: [x - 160, y - 400], r: 5, long: 70 },
    { kind: 'screw', at: [x - 40, y - 290], turn: 0.8, r: 4, long: 36 },
    { kind: 'nut', at: [x + 60, y - 270], r: 9 },
    { kind: 'nut', at: [x + 84, y - 286], r: 9, turn: 0.4 },
  ]
  for (const p of all) {
    // Further out until it is clear of the road.
    const out = [p.at[0] - x, p.at[1] - y]
    const l = Math.hypot(out[0]!, out[1]!)
    for (let k = 0; k < 24 && !clear(p); k++) {
      p.at = [p.at[0] + (out[0]! / l) * 22, p.at[1] + (out[1]! / l) * 22]
    }
  }
  return all.filter(clear)
}

/** Everything on the bench as at most two meshes. */
export const makeProps = (props: Array<Prop>, bench: number): Array<Skin> => {
  const all = props.map((p) => placed(p, bench))
  const join = (list: Array<BufferGeometry>, metal: boolean): Array<Skin> =>
    list.length !== 0 ? [{ metal, geometry: mergeGeometries(list) }] : []
  return [
    ...join(
      all.flatMap((a) => a.paint),
      false,
    ),
    ...join(
      all.flatMap((a) => a.metal),
      true,
    ),
  ]
}

/** The part with the bench and what stands on it: everything a road can lie on and a camera must stay out of. */
export const makeWorld = (part: Part, skins: Array<Skin>, bench: number): Part => {
  const R = 900
  const top = [
    [-R, -R],
    [R, -R],
    [R, R],
    [-R, -R],
    [R, R],
    [-R, R],
  ].flatMap(([x, y]) => [x, y, bench])
  return withMore(part, [
    ...skins.map((s) => s.geometry),
    new Geometry().setAttribute('position', new BufferAttribute(Float32Array.from(top), 3)),
  ])
}
/** The same part with more things in the way. */
export const withMore = (part: Part, more: Array<BufferGeometry>): Part => {
  const pieces = [part.geometry, ...more].map((g) => g.getAttribute('position').array)
  const all = new Float32Array(pieces.reduce((sum, p) => sum + p.length, 0))
  let at = 0
  for (const p of pieces) {
    all.set(p, at)
    at += p.length
  }
  const geometry = new Geometry()
  geometry.setAttribute('position', new BufferAttribute(all, 3))
  return { ...part, geometry, bvh: new MeshBVH(geometry, { indirect: true }) }
}
