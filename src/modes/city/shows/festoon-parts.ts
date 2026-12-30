/** What the festival lights hang on and from: wires and posts, paper lanterns, animals made of lights, and boats with candles. */

import { paint } from '../render/kit'
import { faces, merge } from '../render/models'
import { Color, Vector3, BufferGeometry, BufferAttribute, CylinderGeometry } from 'three'

export const BULBS = ['#ffd9a0', '#ffd9a0', '#ffd9a0', '#ffc070', '#ff9a78', '#ffe8c4', '#9ae6ff']
export const WIRE = '#2a2623'
export const WOOD = '#4a3a2c'

/** Thin square wire between points, and posts: collected, then made into one shape. */
export class Wires {
  pos: Array<number> = []
  idx: Array<number> = []
  col: Array<number> = []
  private readonly c = new Color()
  seg(a: Vector3, b: Vector3, r: number, color: string, rb = r) {
    const d = b.clone().sub(a)
    if (d.lengthSq() < 1e-8) {
      return
    }
    d.normalize()
    const s = Math.abs(d.z) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1)
    const u = new Vector3().crossVectors(d, s).normalize()
    const v = new Vector3().crossVectors(d, u)
    this.c.set(color)
    const base = this.pos.length / 3
    for (const [p, q] of [
      [a, r],
      [b, rb],
    ] satisfies Array<[Vector3, number]>) {
      for (const [x, y] of [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
      ] as const) {
        this.pos.push(p.x + (u.x * x + v.x * y) * q, p.y + (u.y * x + v.y * y) * q, p.z + (u.z * x + v.z * y) * q)
        this.col.push(this.c.r, this.c.g, this.c.b)
      }
    }
    for (let i = 0; i < 4; i++) {
      const [p, q] = [base + i, base + ((i + 1) % 4)]
      this.idx.push(p, q, q + 4, p, q + 4, p + 4)
    }
    this.idx.push(
      base,
      base + 2,
      base + 1,
      base,
      base + 3,
      base + 2,
      base + 4,
      base + 5,
      base + 6,
      base + 4,
      base + 6,
      base + 7,
    )
  }
  geometry() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3))
    g.setIndex(this.idx)
    g.computeVertexNormals()
    const n = this.pos.length / 3
    const a = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      a.set([this.col[i * 3]!, this.col[i * 3 + 1]!, this.col[i * 3 + 2]!, 0], i * 4)
    }
    g.setAttribute('paint', new BufferAttribute(a, 4))
    return g
  }
}

/** Paper lanterns: one body of triangles, each either paper or the painted part, on a few spines. */
class Lantern {
  pos: Array<number> = []
  idx: [Array<number>, Array<number>] = [[], []]
  dark: Wires = new Wires()
  /** Rings of points, joined; `cls` says which of the two papers a piece is. */
  loft(sections: Array<Array<Vector3>>, cls: (k: number, i: number) => 0 | 1 = () => 0, close = true) {
    const n = sections[0]!.length
    const base = this.pos.length / 3
    for (const s of sections) {
      for (const p of s) {
        this.pos.push(p.x, p.y, p.z)
      }
    }
    for (let k = 0; k + 1 < sections.length; k++) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        if (!close && j === 0) {
          continue
        }
        const [a, b, c, d] = [base + k * n + i, base + k * n + j, base + (k + 1) * n + j, base + (k + 1) * n + i]
        this.idx[cls(k, i)].push(a, b, c, a, c, d)
      }
    }
  }
  /** A tube along points, round, with this radius along it. */
  tube(pts: Array<Vector3>, radius: (t: number) => number, sides = 12, cls: (k: number, i: number) => 0 | 1 = () => 0) {
    const secs: Array<Array<Vector3>> = []
    let up = new Vector3(0, 0, 1)
    pts.forEach((p, k) => {
      const t = k / (pts.length - 1)
      const d = pts[Math.min(pts.length - 1, k + 1)]!.clone()
        .sub(pts[Math.max(0, k - 1)]!)
        .normalize()
      let side = new Vector3().crossVectors(d, up)
      if (side.lengthSq() < 1e-4) {
        side = new Vector3(1, 0, 0)
      }
      side.normalize()
      up = new Vector3().crossVectors(side, d).normalize()
      const r = radius(t)
      secs.push(
        Array.from({ length: sides }, (_, i) => {
          const a = (i / sides) * 6.2832
          return p
            .clone()
            .addScaledVector(side, Math.cos(a) * r)
            .addScaledVector(up, Math.sin(a) * r)
        }),
      )
    })
    this.loft(secs, cls)
    // Paper ribs: thin dark rings every few panels.
    for (let k = 2; k < pts.length - 1; k += 2) {
      const t = k / (pts.length - 1)
      const r = radius(t)
      if (r < 0.05) {
        continue
      }
      for (let i = 0; i < sides; i++) {
        this.dark.seg(
          secs[k]![i]!.clone().sub(pts[k]!).multiplyScalar(1.025).add(pts[k]!),
          secs[k]![(i + 1) % sides]!.clone().sub(pts[k]!).multiplyScalar(1.025).add(pts[k]!),
          0.007,
          WIRE,
        )
      }
    }
  }
  ball(c: Vector3, rx: number, ry: number, rz: number, n = 9, cls: 0 | 1 = 0, tilt = 0) {
    const secs: Array<Array<Vector3>> = []
    for (let a = 0; a <= n; a++) {
      const th = (a / n) * Math.PI
      secs.push(
        Array.from({ length: n * 2 }, (_, b) => {
          const ph = (b / (n * 2)) * 6.2832
          const p = new Vector3(rx * Math.cos(th), ry * Math.sin(th) * Math.cos(ph), rz * Math.sin(th) * Math.sin(ph))
          if (tilt !== 0) {
            p.applyAxisAngle(new Vector3(0, 1, 0), tilt)
          }
          return p.add(c)
        }),
      )
    }
    this.loft(secs, () => cls)
  }
  /** A flat piece from a loop of points, with a middle. */
  flat(loop: Array<Vector3>, cls: 0 | 1 = 0, thick = 0.012, across: 'z' | 'y' = 'z') {
    const m = loop.reduce((s, p) => s.add(p), new Vector3()).multiplyScalar(1 / loop.length)
    const n = loop.length
    const base = this.pos.length / 3
    const d = across === 'z' ? V(0, 0, thick) : V(0, thick, 0)
    for (const p of loop) {
      this.pos.push(p.x + d.x, p.y + d.y, p.z + d.z)
    }
    for (const p of loop) {
      this.pos.push(p.x - d.x, p.y - d.y, p.z - d.z)
    }
    this.pos.push(m.x + d.x, m.y + d.y, m.z + d.z, m.x - d.x, m.y - d.y, m.z - d.z)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      this.idx[cls].push(
        base + i,
        base + j,
        base + 2 * n,
        base + n + j,
        base + n + i,
        base + 2 * n + 1,
        base + i,
        base + n + i,
        base + n + j,
        base + i,
        base + n + j,
        base + j,
      )
    }
  }
  /** Paper, accent, and what is painted. */
  make(): [BufferGeometry, BufferGeometry, BufferGeometry] {
    const n = this.pos.length / 3
    const all = new BufferGeometry()
    all.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3))
    all.setIndex([...this.idx[0], ...this.idx[1]])
    all.computeVertexNormals()
    const a = new Float32Array(n * 4)
    // The flame sits low inside: brighter at the bottom, paler toward the top.
    for (let i = 0; i < n; i++) {
      const k = 1 - 0.34 * Math.min(1, Math.max(0, this.pos[i * 3 + 2]! / 2.3))
      a.set([k, k, k, 2.1], i * 4)
    }
    const shared = [all.getAttribute('position'), all.getAttribute('normal'), new BufferAttribute(a, 4)]
    const part = (ix: Array<number>) => {
      const g = new BufferGeometry()
      g.setAttribute('position', shared[0]!)
      g.setAttribute('normal', shared[1]!)
      g.setAttribute('paint', shared[2]!)
      g.setIndex(ix)
      return g
    }
    return [part(this.idx[0]), part(this.idx[1]), this.dark.geometry()]
  }
}

const V = (x: number, y: number, z: number) => new Vector3(x, y, z)
/** A path through these points, smooth (Catmull-Rom) and n points on it. */
const curve = (pts: Array<Vector3>, n: number) =>
  Array.from({ length: n }, (_, k) => {
    const f = (k / (n - 1)) * (pts.length - 1)
    const i = Math.min(pts.length - 2, Math.floor(f)),
      t = f - i
    const [p0, p1, p2, p3] = [pts[Math.max(0, i - 1)]!, pts[i]!, pts[i + 1]!, pts[Math.min(pts.length - 1, i + 2)]!]
    const q = new Vector3()
    for (const c of ['x', 'y', 'z'] as const) {
      q[c] =
        0.5 *
        (2 * p1[c] +
          (-p0[c] + p2[c]) * t +
          (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t +
          (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t ** 3)
    }
    return q
  })

/** The four animals, each 1.5 to 2.5 tall, facing +x, standing on z = 0. */
export const ANIMALS = {
  koi: () => {
    const L = new Lantern()
    // A leaping carp: head up and forward, tail down behind, a deep body that narrows to the tail.
    const spine = curve(
      [V(0.85, 0, 1.95), V(0.5, 0, 1.5), V(0, 0, 1.08), V(-0.55, 0, 0.78), V(-1.05, 0, 0.58), V(-1.3, 0, 0.5)],
      40,
    )
    L.tube(
      spine,
      (t) => (t < 0.8 ? 0.46 * Math.sin(Math.PI * (t * 0.9 + 0.1)) ** 0.8 : 0.08) + 0.02,
      16,
      (k, i) => (Math.sin(k * 0.5 + i * 0.45) + Math.sin(k * 0.19 - i * 0.7) > 0.6 ? 1 : 0),
    )
    // A forked tail standing on edge, a dorsal fin along the back, wide pectoral fins and two barbels.
    const tail = spine[spine.length - 1]!
    L.flat(
      [
        tail.clone().add(V(0.05, 0, 0)),
        V(tail.x - 0.55, 0, tail.z + 0.78),
        V(tail.x - 0.85, 0, tail.z + 0.5),
        V(tail.x - 0.55, 0, tail.z),
        V(tail.x - 0.85, 0, tail.z - 0.5),
        V(tail.x - 0.55, 0, tail.z - 0.78),
      ],
      1,
      0.008,
      'y',
    )
    L.flat(
      [
        spine[11]!.clone().add(V(0, 0, 0.4)),
        spine[30]!.clone().add(V(0, 0, 0.14)),
        spine[25]!.clone().add(V(-0.1, 0, 0.62)),
        spine[19]!.clone().add(V(-0.1, 0, 0.8)),
        spine[14]!.clone().add(V(0, 0, 0.7)),
      ],
      1,
      0.008,
      'y',
    )
    for (const s of [1, -1]) {
      const p = spine[10]!
      L.flat(
        [
          V(p.x, s * 0.28, p.z - 0.2),
          V(p.x - 0.1, s * 0.85, p.z - 0.5),
          V(p.x - 0.5, s * 0.8, p.z - 0.62),
          V(p.x - 0.35, s * 0.34, p.z - 0.3),
        ],
        1,
        0.008,
      )
    }
    // Eyes and whiskers are painted.
    const head = spine[1]!
    for (const s of [1, -1]) {
      L.dark.seg(V(head.x + 0.12, s * 0.3, head.z + 0.14), V(head.x + 0.18, s * 0.32, head.z + 0.16), 0.05, '#15181c')
    }
    for (const s of [1, -1]) {
      L.dark.seg(
        spine[0]!.clone().add(V(0.12, s * 0.14, -0.05)),
        spine[0]!.clone().add(V(0.5, s * 0.42, -0.3)),
        0.006,
        '#15181c',
      )
    }
    return { L, paper: '#ffe2b0', accent: '#ff7a35' }
  },
  swan: () => {
    const L = new Lantern()
    L.ball(V(0, 0, 0.72), 0.85, 0.48, 0.42, 10, 0)
    // The neck: out of the chest, an S up to the head.
    const neck = curve([V(0.6, 0, 0.8), V(0.95, 0, 1.1), V(0.95, 0, 1.55), V(0.72, 0, 1.95), V(0.9, 0, 2.15)], 26)
    L.tube(neck, (t) => 0.15 - 0.075 * t + 0.01, 10)
    L.ball(neck[neck.length - 1]!, 0.17, 0.12, 0.12, 7, 0)
    const bk = neck[neck.length - 1]!
    L.tube(
      [bk.clone().add(V(0.12, 0, -0.01)), bk.clone().add(V(0.4, 0, -0.07))],
      (t) => 0.06 * (1 - t) + 0.01,
      7,
      () => 1,
    )
    // Wings, raised, and a tail.
    for (const s of [1, -1]) {
      L.flat(
        [
          V(0.2, s * 0.36, 0.85),
          V(-0.55, s * 0.55, 1.5),
          V(-0.95, s * 0.5, 1.25),
          V(-0.9, s * 0.4, 0.95),
          V(-0.4, s * 0.4, 0.75),
        ],
        0,
        0.01,
      )
    }
    L.flat([V(-0.7, 0.1, 0.8), V(-1.35, 0, 1.05), V(-0.7, -0.1, 0.8)], 0, 0.01)
    L.dark.seg(bk.clone().add(V(0.05, 0.1, 0.03)), bk.clone().add(V(0.07, 0.11, 0.035)), 0.03, '#15181c')
    L.dark.seg(bk.clone().add(V(0.05, -0.1, 0.03)), bk.clone().add(V(0.07, -0.11, 0.035)), 0.03, '#15181c')
    return { L, paper: '#fff4e6', accent: '#ffa24a' }
  },
  crane: () => {
    const L = new Lantern()
    L.ball(V(0, 0, 1.15), 0.7, 0.3, 0.32, 10, 0, 0.18)
    const neck = curve([V(0.5, 0, 1.3), V(0.8, 0, 1.75), V(0.7, 0, 2.15), V(0.98, 0, 2.38), V(1.08, 0, 2.42)], 26)
    L.tube(neck, (t) => 0.085 - 0.04 * t + 0.01, 9)
    const hd = neck[neck.length - 1]!
    L.ball(hd, 0.11, 0.07, 0.07, 6, 1)
    L.tube(
      [hd.clone().add(V(0.08, 0, 0)), hd.clone().add(V(0.5, 0, -0.08))],
      (t) => 0.03 * (1 - t) + 0.006,
      6,
      () => 1,
    )
    // Legs: slim paper tubes.
    for (const s of [1, -1]) {
      L.tube([V(0.05, s * 0.12, 0.95), V(0.1, s * 0.12, 0.45), V(0.0, s * 0.12, 0.02)], () => 0.022, 6)
    }
    // Wings spread, with feather points; a plume at the tail.
    for (const s of [1, -1]) {
      L.flat(
        [
          V(0.3, s * 0.2, 1.35),
          V(0.1, s * 0.85, 1.95),
          V(-0.25, s * 1.45, 2.05),
          V(-0.55, s * 1.2, 1.7),
          V(-0.75, s * 0.95, 1.4),
          V(-0.5, s * 0.6, 1.3),
          V(-0.3, s * 0.3, 1.25),
        ],
        0,
        0.008,
      )
      L.flat([V(-0.2, s * 1.25, 1.9), V(-0.8, s * 1.55, 2.0), V(-0.55, s * 1.1, 1.7)], 1, 0.008)
    }
    L.flat([V(-0.55, 0.12, 1.1), V(-1.2, 0, 0.95), V(-0.55, -0.12, 1.1)], 1, 0.008)
    L.dark.seg(hd.clone().add(V(0.03, 0.065, 0.02)), hd.clone().add(V(0.05, 0.07, 0.025)), 0.02, '#15181c')
    L.dark.seg(hd.clone().add(V(0.03, -0.065, 0.02)), hd.clone().add(V(0.05, -0.07, 0.025)), 0.02, '#15181c')
    return { L, paper: '#fffaf0', accent: '#e8344a' }
  },
  rabbit: () => {
    const L = new Lantern()
    // Sitting, with a round moon behind it.
    L.ball(V(0, 0, 0.62), 0.55, 0.45, 0.62, 10, 0)
    L.ball(V(0.42, 0, 1.28), 0.33, 0.28, 0.3, 9, 0)
    for (const s of [1, -1]) {
      L.tube(
        curve([V(0.38, s * 0.12, 1.52), V(0.28, s * 0.2, 1.95), V(0.18, s * 0.3, 2.35)], 14),
        (t) => 0.1 * Math.sin(t * 3.0 + 0.4) + 0.02,
        8,
        () => 1,
      )
    }
    L.ball(V(-0.5, 0, 0.35), 0.2, 0.2, 0.2, 7, 1)
    for (const s of [1, -1]) {
      L.ball(V(0.5, s * 0.17, 0.2), 0.2, 0.09, 0.07, 6, 0)
    }
    const moon = Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * 6.2832
      return V(-0.95, Math.cos(a) * 1.05, 1.35 + Math.sin(a) * 1.05)
    })
    L.flat(moon, 1, 0.02)
    for (const s of [1, -1]) {
      L.dark.seg(V(0.62, s * 0.14, 1.34), V(0.65, s * 0.15, 1.35), 0.03, '#15181c')
    }
    return { L, paper: '#fff6dc', accent: '#ffe27a' }
  },
}
export type AnimalName = keyof typeof ANIMALS
export const yieldEvery = (i: number, n: number) => i % n === 0

type P3 = [number, number, number]
/** A paper boat: pointed at both ends, flat underneath, with a candle in it. */
export const boatHull = () => {
  const [A, B, C, D, E, F]: [P3, P3, P3, P3, P3, P3] = [
    [-0.15, 0, 0.1],
    [-0.05, 0.055, 0.065],
    [0.05, 0.055, 0.065],
    [0.15, 0, 0.1],
    [0.05, -0.055, 0.065],
    [-0.05, -0.055, 0.065],
  ]
  const [G, H, I, J]: [P3, P3, P3, P3] = [
    [-0.08, 0.025, 0],
    [0.08, 0.025, 0],
    [0.08, -0.025, 0],
    [-0.08, -0.025, 0],
  ]
  const hull = faces(
    [A, B, C, D, E, F, G, H, I, J],
    [
      [1, 2, 7, 6],
      [5, 9, 8, 4],
      [6, 7, 8, 9],
      [0, 1, 6],
      [0, 6, 9, 5],
      [3, 2, 7],
      [3, 7, 8, 4],
      [0, 5, 1],
      [3, 4, 2],
    ],
    '#ffffff',
  )
  const candle = paint(
    new CylinderGeometry(0.011, 0.011, 0.05, 6).rotateX(Math.PI / 2).translate(0, 0, 0.085),
    '#f1e8d2',
  )
  return merge([hull, candle])
}
