// Furniture to skate on, built from simple profiles: blocks, wedges, hoses and the like, placed by the survey and poured into the park with the part.

import {
  BufferAttribute,
  type BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Matrix4,
  Shape,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Shop furniture you can skate: gauge blocks, parallels, wedges, hoses. Poured into the park's distance grid with the part. */
export interface Piece {
  name: string
  look: 'steel' | 'black' | 'orange' | 'brass' | 'wood'
  /** Signed distance in park units, exact outside. */
  sdf: (x: number, y: number, z: number) => number
  /** Height of its top above a point on the plan, or -Infinity beside it. */
  top: (x: number, y: number) => number
  min: Vector3
  max: Vector3
  /** Edges worth grinding. */
  rails: Array<Array<Vector3>>
  geometry: () => BufferGeometry
}

type P2 = [number, number]
export const isPoint = (r: [P2, P2] | P2): r is P2 => typeof r[0] === 'number'

/** Exact distance to a polygon, negative inside. */
const polygon = (v: Array<P2>, x: number, y: number) => {
  let d = Infinity
  let s = 1
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    const ex = v[j]![0] - v[i]![0]
    const ey = v[j]![1] - v[i]![1]
    const wx = x - v[i]![0]
    const wy = y - v[i]![1]
    const t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey)))
    const bx = wx - ex * t
    const by = wy - ey * t
    d = Math.min(d, bx * bx + by * by)
    const a = y >= v[i]![1]
    const b = y < v[j]![1]
    const c = ex * wy > ey * wx
    if ((a && b && c) || (!a && !b && !c)) {
      s = -s
    }
  }
  return s * Math.sqrt(d)
}
const extrude = (flat: number, along: number) =>
  Math.min(Math.max(flat, along), 0) + Math.hypot(Math.max(flat, 0), Math.max(along, 0))

const frame = (at: Vector3, yaw: number) => {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  return {
    local: (x: number, y: number): P2 => [(x - at.x) * c + (y - at.y) * s, -(x - at.x) * s + (y - at.y) * c],
    world: (u: number, v: number, z: number) => new Vector3(at.x + u * c - v * s, at.y + u * s + v * c, at.z + z),
    matrix: new Matrix4().makeRotationZ(yaw).setPosition(at),
  }
}
const box = (points: Array<Vector3>) => ({
  min: points.reduce((t, p) => t.min(p), new Vector3(Infinity, Infinity, Infinity)),
  max: points.reduce((t, p) => t.max(p), new Vector3(-Infinity, -Infinity, -Infinity)),
})

/** A side profile (along, up) pulled out to `width`. */
export const profile = (
  name: string,
  look: Piece['look'],
  at: Vector3,
  yaw: number,
  side: Array<P2>,
  width: number,
  rails: Array<[P2, P2] | P2>,
): Piece => {
  const f = frame(at, yaw)
  const w = width / 2
  const us = side.map((p) => p[0])
  const lo = Math.min(...us)
  const hi = Math.max(...us)
  return {
    name,
    look,
    sdf: (x, y, z) => {
      const [u, v] = f.local(x, y)
      return extrude(polygon(side, u, z - at.z), Math.abs(v) - w)
    },
    top: (x, y) => {
      const [u, v] = f.local(x, y)
      if (Math.abs(v) > w || u < lo || u > hi) {
        return -Infinity
      }
      let z = -Infinity
      for (let i = 0, j = side.length - 1; i < side.length; j = i++) {
        const [a, b] = [side[j]!, side[i]!]
        if (a[0] === b[0] || (u - a[0]) * (u - b[0]) > 0) {
          continue
        }
        z = Math.max(z, a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0]))
      }
      return z + at.z
    },
    ...box(side.flatMap(([u, z]) => [f.world(u, -w, z), f.world(u, w, z)])),
    rails: rails.flatMap((r) =>
      isPoint(r)
        ? // Across the piece at one point of the profile.
          [[f.world(r[0], -w, r[1]), f.world(r[0], w, r[1])]]
        : // Both long edges of a straight run.
          [-w, w].map((v) => r.map(([u, z]) => f.world(u, v, z))),
    ),
    geometry: () => {
      const shape = new Shape(side.map((p) => new Vector2(...p)))
      const g = new ExtrudeGeometry(shape, { depth: width, bevelEnabled: false })
      // Profile plane to u-z, extruded along -v.
      g.applyMatrix4(new Matrix4().makeRotationX(Math.PI / 2)).translate(0, w, 0)
      return g.applyMatrix4(f.matrix)
    },
  }
}

/** A plan outline lying flat, `height` tall, with round holes that are only drawn. */
const slab = (
  name: string,
  look: Piece['look'],
  at: Vector3,
  yaw: number,
  plan: Array<P2>,
  height: number,
  hole = 0,
): Piece => {
  const f = frame(at, yaw)
  return {
    name,
    look,
    sdf: (x, y, z) => extrude(polygon(plan, ...f.local(x, y)), Math.abs(z - at.z - height / 2) - height / 2),
    top: (x, y) => (polygon(plan, ...f.local(x, y)) <= 0 ? at.z + height : -Infinity),
    ...box(plan.flatMap(([u, v]) => [f.world(u, v, 0), f.world(u, v, height)])),
    rails: [[...plan, plan[0]!].map(([u, v]) => f.world(u, v, height))],
    geometry: () => {
      const shape = new Shape(plan.map((p) => new Vector2(...p)))
      // The bore is drawn as a shallow dish: wheels would find a real one.
      const g = new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false })
      if (hole === 0) {
        return g.applyMatrix4(f.matrix)
      }
      const plug = new CylinderGeometry(hole, hole, 0.06, 40)
        .rotateX(Math.PI / 2)
        .translate(0, 0, height + 0.02)
        .toNonIndexed()
      return mergeGeometries([g, plug]).applyMatrix4(f.matrix)
    },
  }
}

/** A round rail on feet, straight or bent. */
export const pipe = (name: string, look: Piece['look'], points: Array<Vector3>, r: number, floor: number): Piece => {
  const seg = points
    .slice(1)
    .map((b, i) => ({ a: points[i]!, d: b.clone().sub(points[i]!), l: b.distanceToSquared(points[i]!) }))
  const dist = (x: number, y: number, z: number) => {
    let best = Infinity
    for (const { a, d, l } of seg) {
      const wx = x - a.x
      const wy = y - a.y
      const wz = z - a.z
      const t = Math.min(1, Math.max(0, (wx * d.x + wy * d.y + wz * d.z) / l))
      best = Math.min(best, (wx - d.x * t) ** 2 + (wy - d.y * t) ** 2 + (wz - d.z * t) ** 2)
    }
    return Math.sqrt(best) - r
  }
  const b = box(points)
  return {
    name,
    look,
    sdf: dist,
    top: () => -Infinity,
    min: b.min.subScalar(r).setZ(floor),
    max: b.max.addScalar(r),
    rails: [points.map((p) => p.clone().setZ(p.z + r))],
    geometry: () => {
      const curve = new CatmullRomCurve3(points, false, 'catmullrom', 0.2)
      const parts: Array<BufferGeometry> = [new TubeGeometry(curve, points.length * 10, r, 14).toNonIndexed()]
      if (name === 'Coolant Hose') {
        // Ball-and-socket segments.
        const n = Math.round(curve.getLength() / 2.6)
        for (let i = 0; i <= n; i++) {
          const g = new CylinderGeometry(r * 1.32, r * 1.05, 1.1, 14).toNonIndexed()
          const t = curve.getTangentAt(i / n)
          g.applyMatrix4(
            new Matrix4()
              .lookAt(new Vector3(), t, new Vector3(0, 0, 1))
              .multiply(new Matrix4().makeRotationX(Math.PI / 2)),
          )
          parts.push(g.translate(...curve.getPointAt(i / n).toArray()))
        }
      }
      const feet = Math.max(2, Math.round(curve.getLength() / 18))
      for (let i = 0; i < feet; i++) {
        const p = curve.getPointAt(0.06 + (0.88 * i) / (feet - 1))
        parts.push(
          new CylinderGeometry(r * 0.6, r * 0.6, p.z - floor, 10)
            .rotateX(Math.PI / 2)
            .translate(p.x, p.y, (p.z + floor) / 2)
            .toNonIndexed(),
        )
        parts.push(
          new CylinderGeometry(r * 2.6, r * 2.6, 0.3, 18)
            .rotateX(Math.PI / 2)
            .translate(p.x, p.y, floor + 0.15)
            .toNonIndexed(),
        )
      }
      return mergeGeometries(parts)
    },
  }
}

const curveUp = (from: number, length: number, height: number, n = 10): Array<P2> =>
  // Slopes like a quarter pipe that stops early.
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    const steep = 1.25
    return [
      from + (length * Math.sin(t * steep)) / Math.sin(steep),
      (height * (1 - Math.cos(t * steep))) / (1 - Math.cos(steep)),
    ] satisfies P2
  })

interface Recipe {
  /** Room it needs along and across, before any run-up. */
  length: number
  width: number
  build: (at: Vector3, yaw: number) => Array<Piece>
}

export const RECIPES: Record<string, Recipe> = {
  funbox: {
    length: 50,
    width: 24,
    build: (at, yaw) => {
      const f = frame(at, yaw)
      return [
        profile(
          'Angle Plate',
          'steel',
          at,
          yaw,
          [
            [-25, 0],
            [25, 0],
            [9, 5.6],
            [-9, 5.6],
          ],
          24,
          [
            [-9, 5.6],
            [9, 5.6],
          ],
        ),
        pipe('Dowel Pin', 'orange', [f.world(-13, 0, 7.6), f.world(13, 0, 7.6)], 0.5, at.z + 5.4),
      ]
    },
  },
  ledge: {
    length: 46,
    width: 7,
    build: (at, yaw) => [
      profile(
        'Parallel',
        'black',
        at,
        yaw,
        [
          [-23, 0],
          [23, 0],
          [23, 2],
          [-23, 2],
        ],
        6,
        [
          [
            [-23, 2],
            [23, 2],
          ],
        ],
      ),
    ],
  },
  rail: {
    length: 44,
    width: 4,
    build: (at, yaw) => {
      const f = frame(at, yaw)
      return [pipe('Drill Rod', 'brass', [f.world(-22, 0, 1.7), f.world(22, 0, 1.7)], 0.4, at.z)]
    },
  },
  hose: {
    length: 60,
    width: 16,
    build: (at, yaw) => {
      const f = frame(at, yaw)
      return [
        pipe(
          'Coolant Hose',
          'orange',
          Array.from({ length: 25 }, (_, i) => {
            const t = i / 24
            return f.world(-30 + 60 * t, Math.sin(t * 6.283) * 7, 1.6 + Math.sin(t * Math.PI) * 1.8)
          }),
          0.6,
          at.z,
        ),
      ]
    },
  },
  spine: {
    length: 30,
    width: 34,
    build: (at, yaw) => {
      const up = curveUp(-9.6, 9, 7.6)
      return [
        profile('Vee Block', 'steel', at, yaw, [...up, ...up.map(([u, z]) => [-u, z] satisfies P2).reverse()], 34, [
          [-0.6, 7.6],
          [0.6, 7.6],
        ]),
      ]
    },
  },
  gap: {
    length: 64,
    width: 18,
    build: (at, yaw) => [
      profile(
        'Sine Bar',
        'steel',
        at,
        yaw,
        [
          [-28, 0],
          [-8, 0],
          [-8, 4.6],
        ],
        18,
        [[-8, 4.6]],
      ),
      profile(
        'Sine Bar',
        'steel',
        at,
        yaw,
        [
          [8, 0],
          [28, 0],
          [8, 4.6],
        ],
        18,
        [[8, 4.6]],
      ),
    ],
  },
  nut: {
    length: 28,
    width: 26,
    build: (at, yaw) => [
      slab(
        'Hex Nut',
        'brass',
        at,
        yaw,
        Array.from(
          { length: 6 },
          (_, i) => [Math.cos((i * Math.PI) / 3) * 14, Math.sin((i * Math.PI) / 3) * 14] satisfies P2,
        ),
        2.2,
        7,
      ),
    ],
  },
  blocks: {
    length: 34,
    width: 22,
    build: (at, yaw) => {
      const f = frame(at, yaw)
      return [
        slab(
          '1-2-3 Block',
          'black',
          at,
          yaw,
          [
            [-17, -11],
            [17, -11],
            [17, 11],
            [-17, 11],
          ],
          2,
        ),
        slab(
          '1-2-3 Block',
          'steel',
          f.world(5, 0, 2),
          yaw,
          [
            [-10, -8],
            [10, -8],
            [10, 8],
            [-10, 8],
          ],
          2,
        ),
      ]
    },
  },
  wall: {
    length: 12,
    width: 40,
    build: (at, yaw) => [
      profile(
        'Gauge Block',
        'steel',
        at,
        yaw,
        [
          [-3.4, 0],
          [3.4, 0],
          [2.2, 12],
          [-2.2, 12],
        ],
        40,
        [
          [-2.2, 12],
          [2.2, 12],
        ],
      ),
    ],
  },
  rollers: {
    length: 60,
    width: 18,
    build: (at, yaw) => [
      profile(
        'Wave Washer',
        'wood',
        at,
        yaw,
        [
          ...Array.from(
            { length: 41 },
            (_, i) => [30 - i * 1.5, 0.05 + 1.7 * (1 - Math.cos((i / 40) * 6.283 * 3))] satisfies P2,
          ),
          [-30, 0],
          [30, 0],
        ],
        18,
        [],
      ),
    ],
  },
}

/** A quarter pipe with its deck against a wall: the lip is at `at`, the floor toward `yaw`. */
export const cove = (at: Vector3, yaw: number, width: number, back: number, high = 7): Piece => {
  const n = 16
  const side: Array<P2> = [[-back, 0]]
  side.push([high + 0.4, 0])
  for (let i = 0; i <= n; i++) {
    const t = ((i / n) * Math.PI) / 2
    side.push([high - high * Math.sin(t), high - high * Math.cos(t) + (i !== 0 ? 0 : 0.04)])
  }
  side.push([-back, high])
  return profile('Cove Cut', 'wood', at, yaw, side, width, [[0, high]])
}

/** A way up the side of something `rise` high: the top edge lands at `at`, facing `yaw`. */
export const wayUp = (at: Vector3, yaw: number, rise: number): Piece => {
  const run = rise * 2
  const n = 8
  const side: Array<P2> = [[0.4, 0]]
  // Gentle toe, straight run, meets the deck.
  for (let i = 0; i <= n; i++) {
    const t = 1 - i / n
    side.push([0.4 - run * (1 - t), (rise * (t < 0.25 ? t * t * 2 : t - 0.125)) / 0.875])
  }
  return profile('Setup Wedge', 'wood', at, yaw, side, 24, [])
}

/** An end mill standing on its shank: helical flutes. */
export const endMill = (r: number, flute: number, shank: number, flutes = 4) => {
  const g = new CylinderGeometry(r, r, flute, 56, 60, false)
  const p = g.getAttribute('position')
  const color = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i))
    const d = Math.hypot(p.getX(i), p.getZ(i))
    const phase = ((((a + (p.getY(i) / r) * 0.8) / ((Math.PI * 2) / flutes)) % 1) + 1) % 1
    const cut = d < r * 0.5 ? 1 : phase < 0.62 ? 1 - Math.sin((phase / 0.62) * Math.PI) * 0.42 : 1
    p.setX(i, p.getX(i) * cut)
    p.setZ(i, p.getZ(i) * cut)
    const s = cut > 0.98 ? 1 : 0.55
    color.set([s, s, s], i * 3)
  }
  g.setAttribute('color', new BufferAttribute(color, 3))
  g.computeVertexNormals()
  g.translate(0, shank + flute / 2, 0)
  const s = new CylinderGeometry(r, r, shank, 40)
  s.setAttribute('color', new BufferAttribute(new Float32Array(s.getAttribute('position').count * 3).fill(0.85), 3))
  s.translate(0, shank / 2, 0)
  return mergeGeometries([g, s]).rotateX(Math.PI / 2)
}
