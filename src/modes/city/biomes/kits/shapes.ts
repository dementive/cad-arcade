import { BufferAttribute, BufferGeometry, IcosahedronGeometry, TorusGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/*
 * The shapes the biomes brought with them, next to the boxes and barrels in `kit.ts`. All of them stand on z = 0, are 1 high and fit a square of 1 by 1,
 * so a model says how big. Each takes how fine it should be, for its simpler self further off. Nothing here is made until something in the city uses it.
 */

type P3 = [number, number, number]
const TAU = Math.PI * 2

/** Triangles from corner points and faces. `both`: with a back as well, for what is as thin as a leaf. */
const mesh = (v: Array<P3>, f: Array<Array<number>>, both = false) => {
  const tri = f.flatMap((q) =>
    Array.from({ length: q.length - 2 }, (_, i): [number, number, number] => [q[0]!, q[i + 1]!, q[i + 2]!]),
  )
  const all = both ? [...tri, ...tri.map(([a, b, c]): [number, number, number] => [a, c, b])] : tri
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(all.flat().flatMap((i) => v[i]!)), 3))
  g.computeVertexNormals()
  return g
}
/** Soft across its corners: normals of neighbors that nearly agree become one. */
const soft = (g: BufferGeometry, cos = 0.5) => {
  const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')]
  const at = new Map<string, Array<number>>()
  for (let i = 0; i < p.count; i++) {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map((q) => Math.round(q * 2000)).join()
    const l = at.get(k)
    if (l) {
      l.push(i)
    } else {
      at.set(k, [i])
    }
  }
  const [own, sum, o] = [
    Array.from({ length: p.count }, (_, i) => new Vector3().fromBufferAttribute(n, i)),
    new Vector3(),
    new Vector3(),
  ]
  for (const l of at.values()) {
    for (const i of l) {
      sum.set(0, 0, 0)
      for (const j of l) {
        if (own[i]!.dot(own[j]!) > cos) {
          sum.add(own[j]!)
        }
      }
      o.copy(sum).normalize()
      n.setXYZ(i, o.x, o.y, o.z)
    }
  }
  return g
}
/** A profile of (radius, height) turned round the middle. */
const turned = (
  profile: Array<[number, number]>,
  n: number,
  cos = 0.6,
  how: (a: number, r: number, z: number) => number = (_, r) => r,
) => {
  const v = profile.flatMap(([r, z]) =>
    Array.from({ length: n }, (_, i): P3 => {
      const a = (i / n) * TAU
      const q = how(a, r, z)
      return [Math.cos(a) * q, Math.sin(a) * q, z]
    }),
  )
  const f: Array<Array<number>> = []
  for (let j = 0; j + 1 < profile.length; j++) {
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [j * n + i, j * n + ((i + 1) % n), (j + 1) * n + ((i + 1) % n), (j + 1) * n + i]
      if (profile[j]![0] < 1e-6) {
        f.push([a, c, d])
      } else if (profile[j + 1]![0] < 1e-6) {
        f.push([a, b, d])
      } else {
        f.push([a, b, c, d])
      }
    }
  }
  return soft(mesh(v, f), cos)
}
/** A flat outline pulled straight up, with a lid. `top` shrinks the lid. */
const prism = (pts: Array<[number, number]>, top = 1) => {
  const n = pts.length
  const v = [...pts.map(([x, y]): P3 => [x, y, 0]), ...pts.map(([x, y]): P3 => [x * top, y * top, 1])]
  return mesh(v, [
    ...pts.map((_, i) => [i, (i + 1) % n, n + ((i + 1) % n), n + i]),
    Array.from({ length: n }, (_, i) => n + i),
  ])
}
const round = (n: number, r = 0.5, from = 0): Array<[number, number]> =>
  Array.from({ length: n }, (_, i) => [Math.cos((i / n) * TAU + from) * r, Math.sin((i / n) * TAU + from) * r])
/** A round bar along a way, thick at `r0` and thin at `r1`. */
const tube = (way: Array<P3>, r0: number, r1: number, n: number, cos = 0.3) => {
  const [t, u, w] = [new Vector3(), new Vector3(), new Vector3()]
  const v: Array<P3> = []
  way.forEach((p, i) => {
    const [a, b] = [way[Math.max(0, i - 1)]!, way[Math.min(way.length - 1, i + 1)]!]
    t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    u.set(Math.abs(t.z) > 0.9 ? 1 : 0, 0, Math.abs(t.z) > 0.9 ? 0 : 1)
      .cross(t)
      .normalize()
    w.crossVectors(t, u)
    const r = r0 + (r1 - r0) * (i / (way.length - 1))
    for (let k = 0; k < n; k++) {
      const [c, s] = [Math.cos((k / n) * TAU) * r, Math.sin((k / n) * TAU) * r]
      v.push([p[0] + u.x * c + w.x * s, p[1] + u.y * c + w.y * s, p[2] + u.z * c + w.z * s])
    }
  })
  const f: Array<Array<number>> = []
  for (let i = 0; i + 1 < way.length; i++) {
    for (let k = 0; k < n; k++) {
      f.push([i * n + k, i * n + ((k + 1) % n), (i + 1) * n + ((k + 1) % n), (i + 1) * n + k])
    }
  }
  if (r1 > 0.01) {
    f.push(Array.from({ length: n }, (_, k) => (way.length - 1) * n + k))
  }
  return soft(mesh(v, f), cos)
}
const bare = (g: BufferGeometry) => {
  g.deleteAttribute('uv')
  return g.index ? g.toNonIndexed() : g
}

// ---------------------------------------------------------------- one by one

/** A ring that lies flat: tires, life belts, bracelets, the coils of a spring. */
export const ring = (n: number, k: number) =>
  bare(new TorusGeometry(0.4, 0.1, k, n).scale(1, 1, 5).translate(0, 0, 0.5))
/** Six sides: basalt, bolts, honey. */
export const hex = () => prism(round(6))
/** Three sides: a carbide insert, a wedge of cheese. */
export const tri = () => prism(round(3, 0.5, Math.PI / 2))
/** Four sides, leaning: the other insert. */
export const rhomb = () =>
  prism([
    [-0.5, 0],
    [0, -0.38],
    [0.5, 0],
    [0, 0.38],
  ])
/** A nut: six sides and a hole all the way through. */
export const nut = (n: number) => {
  const [o, h] = [
    Array.from({ length: n }, (_, i): [number, number] => {
      const a = (i / n) * TAU
      const q = ((a % (TAU / 6)) + TAU / 6) % (TAU / 6)
      const r = (0.5 * Math.cos(TAU / 12)) / Math.cos(q - TAU / 12)
      return [Math.cos(a) * r, Math.sin(a) * r]
    }),
    round(n, 0.29),
  ]
  const v: Array<P3> = [
    ...o.map(([x, y]): P3 => [x, y, 0]),
    ...o.map(([x, y]): P3 => [x, y, 1]),
    ...h.map(([x, y]): P3 => [x, y, 0]),
    ...h.map(([x, y]): P3 => [x, y, 1]),
  ]
  const f: Array<Array<number>> = []
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    f.push([i, j, n + j, n + i], [n + i, n + j, 3 * n + j, 3 * n + i], [2 * n + j, 2 * n + i, 3 * n + i, 3 * n + j])
  }
  return mesh(v, f)
}
/** A crystal: six sides and a point that sits a little off the middle. */
export const gem = () => {
  const [a, b] = [round(6, 0.42), round(6, 0.5, 0.1)]
  const v: Array<P3> = [
    ...a.map(([x, y]): P3 => [x, y, 0]),
    ...b.map(([x, y], i): P3 => [x, y, 0.62 + 0.07 * Math.sin(i * 2.1)]),
    [0.08, -0.05, 1],
  ]
  return mesh(
    v,
    Array.from({ length: 6 }, (_, i) => i).flatMap((i) => [
      [i, (i + 1) % 6, 6 + ((i + 1) % 6), 6 + i],
      [6 + i, 6 + ((i + 1) % 6), 12],
    ]),
  )
}
/** Broken off somewhere: ice, slate, a slab of concrete. */
export const shard = () => {
  const [a, b] = [
    [
      [-0.5, -0.2],
      [-0.12, -0.5],
      [0.42, -0.34],
      [0.5, 0.18],
      [0.1, 0.5],
      [-0.38, 0.34],
    ] satisfies Array<[number, number]>,
    [0.78, 0.6, 0.52, 0.72, 1, 0.94],
  ]
  const v: Array<P3> = [
    ...a.map(([x, y]): P3 => [x, y, 0]),
    ...a.map(([x, y], i): P3 => [x * 0.68 + 0.05, y * 0.66 + 0.04, b[i]!]),
    [0.02, 0.06, 0.9],
  ]
  return mesh(
    v,
    a
      .map((_, i) => i)
      .flatMap((i) => [
        [i, (i + 1) % 6, 6 + ((i + 1) % 6)],
        [i, 6 + ((i + 1) % 6), 6 + i],
        [6 + i, 6 + ((i + 1) % 6), 12],
      ]),
  )
}
/** A tapering bar that leans over to +x: tusks, claws, roots, tentacles, stalks. */
export const horn = (seg: number, n: number) =>
  tube(
    Array.from({ length: seg + 1 }, (_, i): P3 => {
      const a = (i / seg) * 1.45
      return [-0.4 + 0.84 * (1 - Math.cos(a)) * 1.1, 0, Math.sin(a)]
    }),
    0.1,
    0.012,
    n,
  )
/** A bare tree: a trunk, four limbs and what grows out of those. Also coral, antlers, and lightning. */
export const bough = (fine: boolean) => {
  const parts: Array<BufferGeometry> = [
    tube(
      [
        [0, 0, 0],
        [0.02, 0.01, 0.24],
        [-0.01, 0, 0.46],
      ],
      0.05,
      0.034,
      fine ? 5 : 3,
    ),
  ]
  const limb = (a: number, z: number, out: number, up: number, r: number, twigs: number) => {
    const at = (t: number): P3 => [Math.cos(a) * out * t ** 0.8, Math.sin(a) * out * t ** 0.8, z + up * t ** 1.25]
    parts.push(tube(fine ? [at(0), at(0.45), at(1)] : [at(0), at(1)], r, r * 0.3, fine ? 4 : 3))
    for (let i = 0; i < twigs; i++) {
      const [q, b] = [at(0.42 + i * 0.26), a + (i % 2 !== 0 ? -1 : 1) * 0.75]
      const l = out * (0.42 - i * 0.08)
      parts.push(tube([q, [q[0] + Math.cos(b) * l, q[1] + Math.sin(b) * l, q[2] + up * 0.42]], r * 0.45, r * 0.12, 3))
    }
  }
  limb(0.3, 0.3, 0.46, 0.4, 0.028, fine ? 3 : 1)
  limb(2.3, 0.36, 0.44, 0.42, 0.027, fine ? 3 : 1)
  limb(4.3, 0.4, 0.42, 0.44, 0.026, fine ? 3 : 1)
  limb(1.2, 0.44, 0.2, 0.54, 0.026, fine ? 2 : 0)
  limb(5.4, 0.45, 0.26, 0.48, 0.022, fine ? 2 : 0)
  return mergeGeometries(parts)
}
/** A curl of swarf standing on its end: a ribbon wound two and a half times, blue where it got hot. */
export const curl = (turns: number, per: number) => {
  const n = Math.round(turns * per)
  const v: Array<P3> = []
  for (let i = 0; i <= n; i++) {
    const [t, a] = [i / n, (i / per) * TAU]
    const r = 0.5 - 0.12 * t
    const wide = (0.62 / turns) * (1 - 0.35 * t)
    const z = t * (1 - 0.62 / turns)
    v.push([Math.cos(a) * r, Math.sin(a) * r, z], [Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86, z + wide])
  }
  return soft(
    mesh(
      v,
      Array.from({ length: n }, (_, i) => [i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1]),
      true,
    ),
    0.5,
  )
}
/** Four flutes and a twist: every drill, tap and end mill there ever was. */
export const flute = (steps: number, twist: number, fine: boolean) => {
  const out: Array<[number, number]> = fine
    ? [
        [0.5, 0],
        [0.47, 0.32],
        [0.24, 0.62],
      ]
    : [
        [0.5, 0],
        [0.27, 0.8],
      ]
  const pts = [0, 1, 2, 3].flatMap((q) => out.map(([r, a]): [number, number] => [r, q * (TAU / 4) + a]))
  const n = pts.length
  const v = Array.from({ length: steps + 1 }, (_, j) =>
    pts.map(([r, a]): P3 => {
      const b = a + (j / steps) * twist
      return [Math.cos(b) * r, Math.sin(b) * r, j / steps]
    }),
  ).flat()
  const f: Array<Array<number>> = [Array.from({ length: n }, (_, i) => steps * n + i)]
  for (let j = 0; j < steps; j++) {
    for (let i = 0; i < n; i++) {
      f.push([j * n + i, j * n + ((i + 1) % n), (j + 1) * n + ((i + 1) % n), (j + 1) * n + i])
    }
  }
  return soft(mesh(v, f), 0.8)
}
/** A gear on its side. */
export const gear = (teeth: number) =>
  prism(
    Array.from({ length: teeth * 4 }, (_, i): [number, number] => {
      const a = ((i + [0, 0.1, 0, -0.1][i % 4]!) / (teeth * 4)) * TAU
      const r = i % 4 === 1 || i % 4 === 2 ? 0.5 : 0.41
      return [Math.cos(a) * r, Math.sin(a) * r]
    }),
  )
/** Straw roof: fat, a little shaggy at the hem, and dry inside. */
export const thatch = (n: number, fine: boolean) =>
  turned(
    fine
      ? [
          [0.001, 0.12],
          [0.43, 0.05],
          [0.5, 0],
          [0.47, 0.13],
          [0.33, 0.44],
          [0.17, 0.76],
          [0.06, 0.94],
          [0, 1],
        ]
      : [
          [0.5, 0],
          [0.33, 0.45],
          [0, 1],
        ],
    n,
    0.55,
    (a, r, z) => r * (z < 0.02 ? 1 - 0.05 * ((Math.sin(a * 7) + 1) / 2) : 1),
  )
/** The roof of a tea house: hollow slopes, and corners that turn up. Ridge along x. */
export const eaves = (seg: number) => {
  const v: Array<P3> = []
  const f: Array<Array<number>> = []
  const rows = 3
  for (let side = 0; side < 4; side++) {
    const long = side % 2 === 0
    const [c = 0, s = 0] = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ][side]!
    const o = v.length
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= seg; i++) {
        const [t, u] = [j / rows, (i / seg) * 2 - 1]
        const z = 0.06 + 0.94 * t ** 1.7 + 0.2 * Math.abs(u) ** 3.5 * (1 - t) ** 2.4
        // Seen from outside this side: along it, and in towards the ridge.
        const along = u * (0.5 - (long ? 0.2 : 0.5) * t)
        const inn = 0.5 - (long ? 0.5 : 0.2) * t
        v.push([c * along + s * inn, s * along - c * inn, z])
        if (i !== 0 && j !== 0) {
          f.push([
            o + (j - 1) * (seg + 1) + i - 1,
            o + (j - 1) * (seg + 1) + i,
            o + j * (seg + 1) + i,
            o + j * (seg + 1) + i - 1,
          ])
        }
      }
    }
    // What you see from the garden.
    const m = v.length
    v.push([0, 0, 0.1])
    for (let i = 0; i < seg; i++) {
      f.push([m, o + i + 1, o + i])
    }
  }
  return mesh(v, f)
}
/** Fat in the middle, with a lip: jars, urns, lanterns, vases. */
export const pot = (n: number, fine: boolean) =>
  turned(
    fine
      ? [
          [0.24, 0],
          [0.42, 0.2],
          [0.5, 0.44],
          [0.42, 0.68],
          [0.24, 0.84],
          [0.26, 0.93],
          [0.34, 1],
          [0.25, 0.99],
          [0.0, 0.8],
        ]
      : [
          [0.24, 0],
          [0.5, 0.44],
          [0.26, 0.86],
          [0.32, 1],
          [0, 0.9],
        ],
    n,
    0.5,
  )
/** The hat of a toadstool, with its underside. */
export const cap = (n: number, fine: boolean) =>
  turned(
    fine
      ? [
          [0.09, 0.3],
          [0.36, 0.14],
          [0.47, 0.02],
          [0.5, 0.1],
          [0.44, 0.42],
          [0.3, 0.76],
          [0.14, 0.95],
          [0, 1],
        ]
      : [
          [0.09, 0.28],
          [0.5, 0.04],
          [0.4, 0.55],
          [0, 1],
        ],
    n,
    0.35,
  )
/** Onion on a tower. */
export const onion = (n: number, fine: boolean) =>
  turned(
    fine
      ? [
          [0.34, 0],
          [0.47, 0.14],
          [0.5, 0.27],
          [0.42, 0.44],
          [0.24, 0.62],
          [0.1, 0.76],
          [0.04, 0.88],
          [0, 1],
        ]
      : [
          [0.34, 0],
          [0.5, 0.25],
          [0.2, 0.65],
          [0, 1],
        ],
    n,
    0.5,
  )
/** Ribs and a dent on top. */
export const pumpkin = (n: number, fine: boolean) =>
  turned(
    fine
      ? [
          [0.2, 0],
          [0.42, 0.16],
          [0.5, 0.48],
          [0.42, 0.82],
          [0.2, 0.99],
          [0, 0.86],
        ]
      : [
          [0.2, 0],
          [0.5, 0.48],
          [0.22, 0.98],
          [0, 0.9],
        ],
    n,
    0.55,
    (a, r, z) => r * (fine ? 0.93 + 0.07 * Math.abs(Math.cos(a * (n / 4))) * (z > 0.02 ? 1 : 0) : 0.97),
  )
/** A wall with a round opening in it: gates, bridges, ruins. The opening is 0.62 wide and 0.72 high, and goes through along y. */
export const arch = (n: number) => {
  const [r, h] = [0.31, 0.41]
  const inn = [
    [r, 0] satisfies [number, number],
    ...Array.from({ length: n + 1 }, (_, i): [number, number] => [
      Math.cos((i / n) * Math.PI) * r,
      h + Math.sin((i / n) * Math.PI) * r,
    ]),
    [-r, 0] satisfies [number, number],
  ]
  // Each point of the opening looks straight out to the edge of the wall, and the ones nearest to its corners take the corners.
  const out = inn.map(([x, z]): [number, number] => {
    if (z === 0) {
      return [Math.sign(x) * 0.5, 0]
    }
    const [c, s] = [x / r, (z - h) / r]
    const t = Math.min(0.5 / Math.max(1e-6, Math.abs(c)), (1 - h) / Math.max(1e-6, s))
    const [u, w] = [c * t, h + s * t]
    return Math.hypot(Math.abs(u) - 0.5, w - 1) < 0.2 ? [Math.sign(u) * 0.5, 1] : [u, w]
  })
  const m = inn.length
  const v = [-0.5, 0.5].flatMap((y) => [...inn, ...out].map(([x, z]): P3 => [x, y, z]))
  const f: Array<Array<number>> = []
  for (let i = 0; i + 1 < m; i++) {
    f.push([i, m + i, m + i + 1, i + 1], [2 * m + i + 1, 3 * m + i + 1, 3 * m + i, 2 * m + i])
    f.push([i, i + 1, 2 * m + i + 1, 2 * m + i], [m + i + 1, m + i, 3 * m + i, 3 * m + i + 1])
  }
  return mesh(v, f)
}
/** An open boat, pointed at +x, square behind. Also a trough, a cradle, half a coconut. */
export const hull = (fine: boolean) => {
  const ribs: Array<[number, number, number, number]> = fine
    ? [
        [-0.5, 0.36, 0.82, 0.1],
        [-0.2, 0.5, 0.76, 0],
        [0.14, 0.46, 0.78, 0],
        [0.36, 0.24, 0.88, 0.12],
        [0.5, 0.01, 1, 0.4],
      ]
    : [
        [-0.5, 0.38, 0.8, 0.06],
        [0.1, 0.48, 0.77, 0],
        [0.5, 0.01, 1, 0.36],
      ]
  const skin = (k: number, up: number) =>
    ribs.flatMap(([x, w, top, low]): Array<P3> => [
      [x * k, -w * k, top],
      [x * k, -w * 0.6 * k, low + up],
      [x * k, w * 0.6 * k, low + up],
      [x * k, w * k, top],
    ])
  const v = [...skin(1, 0), ...skin(0.9, 0.12)]
  const [q, f] = [ribs.length * 4, [[0, 3, 2, 1]] satisfies Array<Array<number>>]
  f.push([q, q + 1, q + 2, q + 3], [0, q, q + 3, 3])
  for (let r = 0; r + 1 < ribs.length; r++) {
    for (let i = 0; i < 3; i++) {
      f.push(
        [r * 4 + i, r * 4 + i + 1, r * 4 + 5 + i, r * 4 + 4 + i],
        [q + r * 4 + i, q + r * 4 + 4 + i, q + r * 4 + 5 + i, q + r * 4 + i + 1],
      )
    }
    f.push([r * 4, r * 4 + 4, q + r * 4 + 4, q + r * 4], [r * 4 + 3, q + r * 4 + 3, q + r * 4 + 7, r * 4 + 7])
  }
  return mesh(v, f)
}
/** A three-cornered sail in the wind: mast at x = -0.5, foot along x, belly towards -y. */
export const sail = (seg: number) => {
  const v: Array<P3> = []
  const f: Array<Array<number>> = []
  for (let j = 0; j <= seg; j++) {
    for (let i = 0; i <= seg; i++) {
      const [z, u] = [j / seg, i / seg]
      v.push([
        -0.5 + u * (1 - z),
        -0.5 * Math.sin(u * Math.PI) * Math.sin(Math.min(1, z + 0.12) * Math.PI) * (1 - z),
        z,
      ])
      if (i !== 0 && j !== 0) {
        f.push([(j - 1) * (seg + 1) + i - 1, (j - 1) * (seg + 1) + i, j * (seg + 1) + i, j * (seg + 1) + i - 1])
      }
    }
  }
  return soft(mesh(v, f, true), 0.3)
}
/** Cloth held up at its four corners, low in the middle: hammocks, shades, nets. */
export const sag = (seg: number) => {
  const v: Array<P3> = []
  const f: Array<Array<number>> = []
  for (let j = 0; j <= seg; j++) {
    for (let i = 0; i <= seg; i++) {
      const [x, y] = [(i / seg) * 2 - 1, (j / seg) * 2 - 1]
      // The hems are pulled in between the corners.
      v.push([x * 0.5 * (1 - 0.14 * (1 - y * y)), y * 0.5 * (1 - 0.14 * (1 - x * x)), 0.5 * (x * x + y * y)])
      if (i !== 0 && j !== 0) {
        f.push([(j - 1) * (seg + 1) + i - 1, (j - 1) * (seg + 1) + i, j * (seg + 1) + i, j * (seg + 1) + i - 1])
      }
    }
  }
  return soft(mesh(v, f, true), 0.3)
}
/** A heap: sand, snow, chips, hay. Low and soft, with a thin edge that goes into the ground. */
export const heap = (n: number, fine: boolean) =>
  turned(
    fine
      ? [
          [0.5, 0],
          [0.4, 0.2],
          [0.27, 0.55],
          [0.13, 0.88],
          [0, 1],
        ]
      : [
          [0.5, 0],
          [0.24, 0.6],
          [0, 1],
        ],
    n,
    0.2,
    (a, r) => r * (0.9 + 0.1 * Math.sin(a * 3 + 1) * Math.sin(a * 2)),
  )
/** Lumps that have run together, for clouds of cotton, foam, snow on a branch. */
const LOBES: Array<[number, number, number, number]> = [
  [0, 0, 0.36, 0.36],
  [0.24, 0.1, 0.28, 0.26],
  [-0.22, -0.12, 0.26, 0.26],
  [-0.08, 0.22, 0.3, 0.24],
  [0.06, -0.04, 0.62, 0.3],
]
export const lumps = (detail: number) =>
  mergeGeometries(LOBES.map(([x, y, z, r]) => bare(new IcosahedronGeometry(r, detail).translate(x, y, z))))
/** Flowers, or fruit, or snowflakes, all over `lumps` of the same size and place. */
export const posy = (n: number) => {
  const size = 0.19 / Math.sqrt(n / 10)
  const v: Array<P3> = []
  const f: Array<Array<number>> = []
  const [o, a, b, p] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]
  for (let i = 0, put = 0; i < n * 9 && put < n; i++) {
    const [x, y, z, r] = LOBES[i % 5]!
    // Its own even spread on every lobe.
    const j = Math.floor(i / 5)
    const [h, t] = [-0.15 + 1.1 * ((j * 0.618034 + (i % 5) * 0.3) % 1), j * 2.4 + i]
    if (h > 1) {
      continue
    }
    const q = Math.sqrt(1 - h * h)
    o.set(Math.cos(t) * q, Math.sin(t) * q, h)
    p.set(x + o.x * r * 0.97, y + o.y * r * 0.97, z + o.z * r * 0.97)
    if (LOBES.some(([u, w, s, e], j) => j !== i % 5 && Math.hypot(p.x - u, p.y - w, p.z - s) < e * 0.98)) {
      continue
    }
    put++
    a.set(-Math.sin(t), Math.cos(t), 0)
    b.crossVectors(o, a)
    const s = size * (0.75 + 0.5 * ((i * 0.382) % 1)) * 0.5
    const k = v.length
    const at = (u: number, w: number, out: number): P3 => [
      p.x + (a.x * u + b.x * w) * s + o.x * out,
      p.y + (a.y * u + b.y * w) * s + o.y * out,
      p.z + (a.z * u + b.z * w) * s + o.z * out,
    ]
    v.push(at(1, 0, 0), at(0.2, 0.95, 0), at(-0.95, 0.4, 0), at(-0.8, -0.7, 0), at(0.3, -0.95, 0), at(0, 0, 0.035))
    for (let j = 0; j < 5; j++) {
      f.push([k + j, k + ((j + 1) % 5), k + 5])
    }
  }
  return mesh(v, f)
}

// ---------------------------------------------------------------- redwoods, rice terraces, highlands

/** Chance, the same every time. */
const luck = (i: number) => {
  const h = Math.sin(i * 127.1 + 31.7) * 43758.5453
  return h - Math.floor(h)
}
/** A flat ring with a thickness, about z. */
const hoop = (r: number, thick: number, z0: number, z1: number, n: number) => {
  const v: Array<P3> = (
    [
      [r, z0],
      [r, z1],
      [r - thick, z1],
      [r - thick, z0],
    ] as const
  ).flatMap(([q, z]) => round(n, q).map(([x, y]): P3 => [x, y, z]))
  return mesh(
    v,
    [0, 1, 2, 3].flatMap((j) =>
      Array.from({ length: n }, (_, i) => {
        const m = (i + 1) % n
        const o = ((j + 1) % 4) * n
        return [j * n + i, j * n + m, o + m, o + i]
      }),
    ),
  )
}
/** A box somewhere, turned about z: for putting together bigger things out of. */
const brick = (x: number, y: number, z: number, l: number, w: number, h: number, a = 0, lean = 0) => {
  const [c, s] = [Math.cos(a), Math.sin(a)]
  const v = [0, 1].flatMap((k) =>
    (
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const
    ).map(([p, q]): P3 => {
      const [u, t] = [(p * l) / 2, (q * w) / 2 + k * lean]
      return [x + u * c - t * s, y + u * s + t * c, z + k * h]
    }),
  )
  return mesh(v, [
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
    [4, 5, 6, 7],
    [3, 2, 1, 0],
  ])
}
/** A water wheel lying down: two rims, spokes, and boards that catch the water. It turns about its own up. */
export const mill = (n: number, spokes: number) =>
  mergeGeometries([
    ...[0.02, 0.86].flatMap((z) => [
      hoop(0.47, 0.055, z, z + 0.12, n * 2),
      ...Array.from({ length: spokes / 2 }, (_, i) => brick(0, 0, z + 0.02, 0.9, 0.045, 0.08, (i / spokes) * TAU)),
    ]),
    ...Array.from({ length: n }, (_, i) => {
      const a = (i / n) * TAU
      return brick(Math.cos(a) * 0.435, Math.sin(a) * 0.435, 0.04, 0.13, 0.018, 0.92, a + 0.35)
    }),
    prism(round(8, 0.075)),
  ])
/** A cart wheel or a flywheel, lying down: rim, spokes, hub. */
export const wheel = (n: number, spokes: number) =>
  mergeGeometries([
    hoop(0.455, 0.09, 0, 1, n),
    ...Array.from({ length: spokes / 2 }, (_, i) => brick(0, 0, 0.25, 0.9, 0.05, 0.5, (i / spokes) * TAU)),
    prism(round(10, 0.09)),
  ])
/** A saw blade: every tooth leans the way it cuts. */
export const saw = (teeth: number) =>
  prism(
    Array.from({ length: teeth * 2 }, (_, i): [number, number] => {
      const a = ((i + (i % 2 !== 0 ? 0.75 : 0)) / (teeth * 2)) * TAU
      const r = i % 2 !== 0 ? 0.5 : 0.435
      return [Math.cos(a) * r, Math.sin(a) * r]
    }),
  )
/** How the foot of a great tree spreads: buttresses that run up into flutes. */
const fluted = (a: number, r: number, z: number) =>
  r *
  (1 +
    (0.055 + 0.13 * Math.max(0, 1 - z * 4.5)) * Math.sin(a * 7 + 1.3 * Math.sin(a * 2)) +
    0.03 * Math.sin(a * 13 + z * 5))
/** The trunk of a tree that was here before the Romans. Cut it short for a stump: the top is flat. */
export const bole = (n: number, fine: boolean) => {
  const profile: Array<[number, number]> = fine
    ? [
        [0.5, 0],
        [0.4, 0.05],
        [0.34, 0.13],
        [0.3, 0.28],
        [0.275, 0.6],
        [0.25, 1],
      ]
    : [
        [0.5, 0],
        [0.34, 0.12],
        [0.25, 1],
      ]
  const g = turned(profile, n, 0.2, fluted)
  return mergeGeometries([
    g,
    mesh(
      Array.from({ length: n }, (_, i): P3 => {
        const a = (i / n) * TAU
        const r = fluted(a, 0.25, 1)
        return [Math.cos(a) * r, Math.sin(a) * r, 1]
      }),
      [Array.from({ length: n }, (_, i) => i)],
    ),
  ])
}
/** The same with a road through it, along y: the way in is 0.36 wide and 0.24 high. */
export const gate = (fine: boolean) => {
  const [rows, m] = [fine ? 9 : 4, fine ? 12 : 6]
  const top = 0.24
  const [v, f]: [Array<P3>, Array<Array<number>>] = [[], []]
  const wide = (z: number) =>
    z >= top ? 0 : z < top * 0.55 ? 0.18 : 0.18 * Math.sqrt(Math.max(0, 1 - ((z - top * 0.55) / (top * 0.45)) ** 2))
  const girth = (z: number) => 0.34 + 0.16 * Math.max(0, 1 - z * 5) ** 2 - 0.05 * z
  for (const s of [-1, 1]) {
    const o = v.length
    for (let j = 0; j <= rows + 1; j++) {
      const z = j > rows ? 1 : (j / rows) * top
      const [r, w] = [girth(z), wide(z)]
      // Round the outside from the front to the back, then straight home through the opening.
      const half = Math.acos(Math.min(1, w / r))
      for (let i = 0; i <= m; i++) {
        const a = -half + (2 * half * i) / m
        const q = fluted(s > 0 ? a : Math.PI - a, r, z)
        v.push([s * Math.max(w, Math.cos(a) * q), Math.sin(a) * q, z])
      }
      if (j !== 0) {
        for (let i = 0; i <= m; i++) {
          const [a, b] = [o + (j - 1) * (m + 1) + i, o + (j - 1) * (m + 1) + ((i + 1) % (m + 1))]
          const q = [a, b, b + m + 1, a + m + 1]
          f.push(s > 0 ? q : q.reverse())
        }
      }
    }
    const last = Array.from({ length: m + 1 }, (_, i) => o + (rows + 1) * (m + 1) + i)
    f.push(s > 0 ? last : last.reverse())
  }
  return soft(mesh(v, f), 0.3)
}
/** A stone that has lain in a river, or a block that lost its corners: round, but still a block. */
export const cobble = (n: number, p = 4.5) => {
  const v: Array<P3> = []
  const f: Array<Array<number>> = []
  for (const [a, b, c] of [
    [0, 1, 2],
    [1, 2, 0],
    [2, 0, 1],
  ] as const) {
    for (const s of [-1, 1]) {
      const o = v.length
      for (let j = 0; j <= n; j++) {
        for (let i = 0; i <= n; i++) {
          const q: P3 = [0, 0, 0]
          ;[q[a], q[b], q[c]] = [
            Math.tan(((i / n) * 2 - 1) * 0.7) / 0.8423,
            (Math.tan(((j / n) * 2 - 1) * 0.7) / 0.8423) * s,
            s,
          ]
          const l = q.reduce((t, u) => t + Math.abs(u) ** p, 0) ** (1 / p)
          v.push([(q[0] / l) * 0.5, (q[1] / l) * 0.5, (q[2] / l) * 0.5 + 0.5])
          if (i !== 0 && j !== 0) {
            f.push([
              o + (j - 1) * (n + 1) + i - 1,
              o + (j - 1) * (n + 1) + i,
              o + j * (n + 1) + i,
              o + j * (n + 1) + i - 1,
            ])
          }
        }
      }
    }
  }
  return soft(mesh(v, f), 0.2)
}
/** A stone somebody stood on end and walked away from. */
export const menhir = (n: number, rows: number) => {
  const v: Array<P3> = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i < n; i++) {
      const [t, a] = [j / rows, (i / n) * TAU]
      const r = (0.5 - 0.13 * t - 0.14 * t ** 5) * (0.9 + 0.13 * Math.sin(a * 2 + 0.6) + 0.07 * Math.sin(a * 3 + t * 4))
      // It is broken off at a slant.
      v.push([
        Math.cos(a) * r + 0.05 * Math.sin(t * 2.4),
        Math.sin(a) * r * 0.86,
        t * (0.93 + 0.1 * Math.sin(a + 0.8) * t),
      ])
    }
  }
  const o = v.push([0.05, 0, 1]) - 1
  return soft(
    mesh(v, [
      ...Array.from({ length: rows * n }, (_, q) => {
        const [j, i] = [Math.floor(q / n), q % n]
        const m = (i + 1) % n
        return [j * n + i, j * n + m, j * n + n + m, j * n + n + i]
      }),
      ...Array.from({ length: n }, (_, i) => [rows * n + i, rows * n + ((i + 1) % n), o]),
    ]),
    0.55,
  )
}
/** Field stones in three courses, and a row of them on edge along the top. As long as it is, so is the wall. */
export const dyke = (fine: boolean) => {
  if (!fine) {
    return mergeGeometries([brick(0, 0, 0, 1, 0.94, 0.76), brick(0, 0, 0.74, 0.98, 0.62, 0.24)])
  }
  const stone = cobble(1, 3.4)
  const parts: Array<BufferGeometry> = []
  const lay = (x: number, y: number, z: number, l: number, w: number, h: number, i: number) =>
    parts.push(
      stone
        .clone()
        .rotateZ((luck(i) - 0.5) * 0.12)
        .scale(l, w, h)
        .translate(x, y, z),
    )
  ;(
    [
      [0, 5, 1],
      [0.27, 6, 0.92],
      [0.53, 5, 0.84],
    ] as const
  ).forEach(([z, n, w], j) => {
    let x = -0.5
    const all = Array.from({ length: n }, (_, i) => 0.7 + luck(i + j * 9) * 0.6)
    const sum = all.reduce((a, b) => a + b, 0)
    all.forEach((q, i) => {
      const l = q / sum
      lay(x + l / 2, (luck(i + j * 5) - 0.5) * 0.08, z - 0.02, l * 1.1, w, 0.31 + 0.03 * luck(i + 3), i + j * 11)
      x += l
    })
  })
  for (let i = 0; i < 9; i++) {
    lay((i + 0.5) / 9 - 0.5, 0, 0.74, 0.1, 0.72 + 0.14 * luck(i), 0.2 + 0.08 * luck(i + 40), i + 50)
  }
  return mergeGeometries(parts)
}
/** What is left of a wall along x: high at one end, and a way in for the rain. */
export const ruin = (fine: boolean) => {
  const top: Array<[number, number]> = fine
    ? [
        [0.5, 0.2],
        [0.42, 0.26],
        [0.4, 0.38],
        [0.27, 0.36],
        [0.24, 0.5],
        [0.1, 0.47],
        [0.06, 0.62],
        [-0.02, 0.6],
        [-0.06, 0.83],
        [-0.19, 0.8],
        [-0.22, 0.94],
        [-0.33, 0.9],
        [-0.36, 1],
        [-0.5, 0.97],
      ]
    : [
        [0.5, 0.2],
        [0.24, 0.48],
        [0, 0.62],
        [-0.2, 0.9],
        [-0.5, 0.97],
      ]
  const n = top.length
  const v = [-0.5, 0.5].flatMap((y) => [...top.map(([x, z]): P3 => [x, y, z]), ...top.map(([x]): P3 => [x, y, 0])])
  const f: Array<Array<number>> = [
    [0, n, 3 * n, 2 * n],
    [n - 1, 3 * n - 1, 4 * n - 1, 2 * n - 1],
  ]
  for (let i = 0; i + 1 < n; i++) {
    f.push(
      [i, i + 1, n + i + 1, n + i],
      [2 * n + i, 3 * n + i, 3 * n + i + 1, 2 * n + i + 1],
      [i, 2 * n + i, 2 * n + i + 1, i + 1],
    )
  }
  return mesh(v, f)
}
/** What is left of a round tower: a shell, open to the sky, half of it gone. */
export const shell = (n: number) => {
  const tall = (i: number) => {
    const a = ((i % n) / n) * TAU
    return Math.min(1, 0.72 + 0.42 * Math.cos(a - 0.7) + 0.1 * (luck(i % n) - 0.5))
  }
  const v: Array<P3> = []
  const f: Array<Array<number>> = []
  for (let i = 0; i < n; i++) {
    const [a, b, h, o] = [(i / n) * TAU, ((i + 1) / n) * TAU, tall(i), v.length]
    // Every stretch has its own height, so the edge goes in steps the way masonry breaks.
    for (const q of [a, b]) {
      for (const r of [0.5, 0.39]) {
        for (const z of [0, h]) {
          v.push([Math.cos(q) * r, Math.sin(q) * r, z])
        }
      }
    }
    f.push([o, o + 4, o + 5, o + 1], [o + 2, o + 3, o + 7, o + 6], [o + 1, o + 5, o + 7, o + 3])
    const next = tall(i + 1)
    if (h > next) {
      f.push([o + 4, o + 6, o + 7, o + 5])
    }
    if (tall(i + n - 1) < h) {
      f.push([o, o + 1, o + 3, o + 2])
    }
  }
  return soft(mesh(v, f), 0.8)
}
/** A still: a fat pot with a long neck. */
export const still = (n: number, fine: boolean) =>
  turned(
    fine
      ? [
          [0.4, 0],
          [0.47, 0.03],
          [0.5, 0.14],
          [0.49, 0.27],
          [0.42, 0.38],
          [0.27, 0.46],
          [0.19, 0.53],
          [0.2, 0.58],
          [0.16, 0.64],
          [0.11, 0.8],
          [0.085, 0.97],
          [0, 1],
        ]
      : [
          [0.42, 0],
          [0.5, 0.18],
          [0.24, 0.47],
          [0.1, 0.8],
          [0, 1],
        ],
    n,
    0.35,
  )
/** A thatched roof that nobody can find a corner on: ridge along x, fat all the way round. */
export const loaf = (n: number, fine: boolean) => {
  const rows: Array<[number, number, number]> = fine
    ? [
        [0.43, 0.42, 0.06],
        [0.495, 0.49, 0],
        [0.5, 0.5, 0.1],
        [0.45, 0.4, 0.36],
        [0.38, 0.27, 0.65],
        [0.31, 0.13, 0.88],
        [0.27, 0.04, 0.98],
      ]
    : [
        [0.5, 0.5, 0],
        [0.44, 0.38, 0.4],
        [0.28, 0.06, 1],
      ]
  const at = (a: number, e = 0.55): [number, number] => {
    const [c, s] = [Math.cos(a), Math.sin(a)]
    return [Math.sign(c) * Math.abs(c) ** e, Math.sign(s) * Math.abs(s) ** e]
  }
  const v = rows.flatMap(([l, w, z]) =>
    Array.from({ length: n }, (_, i): P3 => {
      const [c, s] = at((i / n) * TAU)
      return [c * l, s * w, z]
    }),
  )
  const o = v.push([0, 0, 1]) - 1
  const last = (rows.length - 1) * n
  return soft(
    mesh(v, [
      ...Array.from({ length: last }, (_, q) => {
        const [j, i] = [Math.floor(q / n), q % n]
        const m = (i + 1) % n
        return [j * n + i, j * n + m, j * n + n + m, j * n + n + i]
      }),
      ...Array.from({ length: n }, (_, i) => [last + i, last + ((i + 1) % n), o]),
    ]),
    0.45,
  )
}
/** Two slopes with a thickness, along x, and nothing in between: what stands under it is another piece. */
export const hood = () => {
  const line: Array<[number, number]> = [
    [-0.5, -0.1],
    [-0.5, 0],
    [0, 1],
    [0.5, 0],
    [0.5, -0.1],
    [0, 0.88],
  ]
  const v = [-0.5, 0.5].flatMap((x) => line.map(([y, z]): P3 => [x, y, z]))
  return mesh(v, [
    ...line.map((_, i) => [i, 6 + i, 6 + ((i + 1) % 6), (i + 1) % 6]),
    [0, 1, 2, 5],
    [2, 3, 4, 5],
    [8, 7, 6, 11],
    [11, 10, 9, 8],
  ])
}
/** A roof like a boat: the ridge along x sweeps up to both ends and out over them. */
export const saddle = (seg: number) => {
  const v: Array<P3> = []
  const f: Array<Array<number>> = []
  for (let i = 0; i <= seg; i++) {
    const u = (i / seg) * 2 - 1
    const [lift, w] = [Math.abs(u) ** 2.2, 0.5 * (1 - 0.42 * Math.abs(u) ** 2.4)]
    const x = u * 0.5
    // Ridge, the hollow of each slope, the eaves, and the same from below.
    v.push(
      [x * 0.84, -w, 0.3 * lift],
      [x * 0.93, -w * 0.5, 0.26 + 0.36 * lift],
      [x, 0, 0.6 + 0.4 * lift],
      [x * 0.93, w * 0.5, 0.26 + 0.36 * lift],
      [x * 0.84, w, 0.3 * lift],
      [x * 0.8, w * 0.92, 0.3 * lift - 0.02],
      [x * 0.94, 0, 0.5 + 0.4 * lift],
      [x * 0.8, -w * 0.92, 0.3 * lift - 0.02],
    )
    if (i !== 0) {
      for (let j = 0; j < 8; j++) {
        f.push([(i - 1) * 8 + j, (i - 1) * 8 + ((j + 1) % 8), i * 8 + ((j + 1) % 8), i * 8 + j].reverse())
      }
    }
  }
  f.push(
    [7, 6, 2, 1, 0].reverse(),
    [6, 5, 4, 3, 2].reverse(),
    [0, 1, 2, 6, 7].map((j) => seg * 8 + j).reverse(),
    [2, 3, 4, 5, 6].map((j) => seg * 8 + j).reverse(),
  )
  return soft(mesh(v, f), 0.75)
}
/** The hood of a rice barn: a gable that swells out like a bell. Ridge along x. */
export const bonnet = (fine: boolean) => {
  const side: Array<[number, number]> = fine
    ? [
        [0.5, 0],
        [0.47, 0.1],
        [0.47, 0.24],
        [0.43, 0.42],
        [0.33, 0.6],
        [0.2, 0.76],
        [0.08, 0.89],
      ]
    : [
        [0.5, 0],
        [0.47, 0.24],
        [0.33, 0.6],
      ]
  const line = [...side.map(([y, z]) => [-y, z]), [0, 1], ...[...side].reverse()]
  const n = line.length
  const v = [-0.5, 0.5].flatMap((x) => line.map(([y = 0, z = 0]): P3 => [x * (1 + 0.1 * z), y, z]))
  return soft(
    mesh(v, [
      ...Array.from({ length: n - 1 }, (_, i) => [i, n + i, n + i + 1, i + 1]),
      ...[0, n].map((o) => {
        const top = (n - 1) / 2
        const l = Array.from({ length: n }, (_, i) => o + ((top + i) % n))
        return o !== 0 ? l.reverse() : l
      }),
    ]),
    0.6,
  )
}
