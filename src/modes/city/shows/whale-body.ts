/** The body of the whale: the spine, the cross-sections round it, and the skin that follows the bending spine. */

import { or } from '../../../core/must'
import { smooth } from './bits'
import { paint, moverMaterial } from '../render/kit'
import { slab, merge, box } from '../render/models'
import type { Here } from './here'
import { Color, Vector3, BufferGeometry, BufferAttribute, LatheGeometry, Vector2 } from 'three'

export /*
 * A humpback in the air. The body is a stack of cross-sections along a spine; every frame the spine is bent (a wave that runs from the head to the flukes, a little yaw) and
 * each vertex is carried by the frame of the spine where it sits, so fins and flukes follow the body for free. In the rest pose x is forward, z up, the anchor at the origin.
 * Lengths are in body lengths: 1 is the whale.
 */
const U0 = 0.35
const DU = 0.012
const NF = 106
/** The spine goes to the vertex shader as NS points, one in every STRIDE of the NF it is made of. */
const STRIDE = 4
const NS = Math.ceil((NF - 1.001) / STRIDE) + 2
const RINGS = 89
const AROUND = 160

const CTRL = {
  u: [0, 0.015, 0.05, 0.12, 0.22, 0.32, 0.42, 0.52, 0.62, 0.72, 0.82, 0.92, 1.0, 1.03, 1.056],
  w: [0, 0.026, 0.056, 0.092, 0.116, 0.122, 0.115, 0.098, 0.078, 0.058, 0.04, 0.026, 0.015, 0.007, 0],
  hu: [0, 0.009, 0.02, 0.032, 0.054, 0.078, 0.083, 0.076, 0.07, 0.05, 0.034, 0.025, 0.023, 0.012, 0],
  hl: [0, 0.014, 0.036, 0.058, 0.082, 0.095, 0.09, 0.078, 0.06, 0.044, 0.03, 0.022, 0.018, 0.009, 0],
}
/** Smooth through the control values (cubic Hermite, slopes from the neighbours). */
const spline = (ys: Array<number>, u: number) => {
  const xs = CTRL.u
  let i = 0
  while (i < xs.length - 2 && u > xs[i + 1]!) {
    i++
  }
  const slope = (k: number) => {
    const [a, b] = [Math.max(0, k - 1), Math.min(xs.length - 1, k + 1)]
    return (ys[b]! - ys[a]!) / (xs[b]! - xs[a]!)
  }
  const [x0, x1] = [xs[i]!, xs[i + 1]!]
  const d = x1 - x0
  const t = Math.min(1, Math.max(0, (u - x0) / d))
  const [t2, t3] = [t * t, t * t * t]
  return (
    (2 * t3 - 3 * t2 + 1) * ys[i]! +
    (t3 - 2 * t2 + t) * d * slope(i) +
    (-2 * t3 + 3 * t2) * ys[i + 1]! +
    (t3 - t2) * d * slope(i + 1)
  )
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const hash = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return s - Math.floor(s)
}
/** Soft noise in space. */
const noise = (x: number, y: number, z: number) => {
  const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  const [fx = 0, fy = 0, fz = 0] = [x - ix, y - iy, z - iz].map((t) => t * t * (3 - 2 * t))
  let s = 0
  for (let k = 0; k < 8; k++) {
    const [a, b, c] = [k & 1, (k >> 1) & 1, (k >> 2) & 1]
    s += hash(ix + a, iy + b, iz + c) * (a !== 0 ? fx : 1 - fx) * (b !== 0 ? fy : 1 - fy) * (c !== 0 ? fz : 1 - fz)
  }
  return s
}
const SLATE = new Color('#1a2027'),
  FLANK = new Color('#343e4a'),
  CREAM = new Color('#cfc6ad'),
  LIP = new Color('#141b24')

/** What there is to carry: positions, paint, which fin, all in the rest pose. */
class Body {
  pos: Array<number> = []
  col: Array<number> = []
  fin: Array<number> = []
  /** Per vertex for the skin shader: how much of it is belly (0 back, 1 belly, the border is made in the shader), how dark the pleat is, which part it is (0 body, 1 flipper, 2 fluke, 3 barnacle). */
  skin: Array<number> = []
  idx: Array<number> = []
  add(x: number, y: number, z: number, c: Color, fin = 0, belly = 0, groove = 0, part = 0) {
    this.pos.push(x, y, z)
    this.col.push(c.r, c.g, c.b)
    this.fin.push(fin)
    this.skin.push(belly, groove, part, 0)
    return this.pos.length / 3 - 1
  }
  /** Sections of equal length, joined; `wrap`: each loop closes on itself. Faces out of the middle of the first section. */
  loft(
    sections: Array<Array<number>>,
    colors: Array<Array<Color>>,
    fins: Array<Array<number>> = [],
    skins: Array<Array<[number, number]>> = [],
    part = 0,
  ) {
    const n = sections[0]!.length / 3
    const base = this.pos.length / 3
    sections.forEach((s, k) => {
      for (let i = 0; i < n; i++) {
        this.add(
          s[i * 3]!,
          s[i * 3 + 1]!,
          s[i * 3 + 2]!,
          colors[k]![i]!,
          fins[k]?.[i] ?? 0,
          skins[k]?.[i]?.[0] ?? 0,
          skins[k]?.[i]?.[1] ?? 0,
          part,
        )
      }
    })
    const tri: Array<number> = []
    for (let k = 0; k + 1 < sections.length; k++) {
      for (let i = 0; i < n; i++) {
        const [a, b, c, d] = [
          base + k * n + i,
          base + k * n + ((i + 1) % n),
          base + (k + 1) * n + ((i + 1) % n),
          base + (k + 1) * n + i,
        ]
        tri.push(a, b, c, a, c, d)
      }
    }
    // Turn them if they look inward.
    let s = 0
    const mid = sections.map((q) => {
      let [x, y, z] = [0, 0, 0]
      for (let i = 0; i < n; i++) {
        x += q[i * 3]!
        y += q[i * 3 + 1]!
        z += q[i * 3 + 2]!
      }
      return [x / n, y / n, z / n]
    })
    for (let t = 0; t < tri.length; t += 3) {
      const [a, b, c] = [tri[t]! * 3, tri[t + 1]! * 3, tri[t + 2]! * 3]
      const P = this.pos
      const [ux, uy, uz] = [P[b]! - P[a]!, P[b + 1]! - P[a + 1]!, P[b + 2]! - P[a + 2]!]
      const [vx, vy, vz] = [P[c]! - P[a]!, P[c + 1]! - P[a + 1]!, P[c + 2]! - P[a + 2]!]
      const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
      const k = Math.min(sections.length - 1, Math.floor((tri[t]! - base) / n))
      const [cx, cy, cz] = [
        (P[a]! + P[b]! + P[c]!) / 3 - mid[k]![0]!,
        (P[a + 1]! + P[b + 1]! + P[c + 1]!) / 3 - mid[k]![1]!,
        (P[a + 2]! + P[b + 2]! + P[c + 2]!) / 3 - mid[k]![2]!,
      ]
      s += nx * cx + ny * cy + nz * cz
    }
    if (s < 0) {
      for (let t = 0; t < tri.length; t += 3) {
        const q = tri[t + 1]!
        tri[t + 1] = tri[t + 2]!
        tri[t + 2] = q
      }
    }
    this.idx.push(...tri)
  }
  /** A squashed ball. */
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, c: Color, n = 7) {
    const sections: Array<Array<number>> = []
    const colors: Array<Array<Color>> = []
    for (let a = 0; a <= n; a++) {
      const th = (a / n) * Math.PI
      const loop: Array<number> = []
      for (let b = 0; b < n * 2; b++) {
        const ph = (b / (n * 2)) * 6.2832
        loop.push(x + rx * Math.cos(th), y + ry * Math.sin(th) * Math.cos(ph), z + rz * Math.sin(th) * Math.sin(ph))
      }
      sections.push(loop)
      colors.push(Array.from({ length: n * 2 }, () => c))
    }
    this.loft(sections, colors, [], [], 3)
  }
  /** A few barnacles crowded together around a point. */
  cluster(x: number, y: number, z: number, n: number, spread: number, r: number, seed: number) {
    for (let i = 0; i < n; i++) {
      const rr = r * (0.55 + hash(seed, i, 1) * 0.7)
      this.ball(
        x + (hash(seed, i, 2) - 0.5) * spread,
        y + (hash(seed, i, 3) - 0.5) * spread,
        z + (hash(seed, i, 4) - 0.5) * spread * 0.7,
        rr,
        rr,
        rr * 0.8,
        CREAM,
        4,
      )
    }
  }
}

/** The whole humpback, in body lengths. */
function* build(): Generator<undefined, Body> {
  const B = new Body()
  const c3 = new Color()
  // The body.
  const rings: Array<Array<number>> = []
  const colors: Array<Array<Color>> = []
  const skins: Array<Array<[number, number]>> = []
  for (let i = 0; i < RINGS; i++) {
    if (i % 16 === 15) {
      yield
    }
    const u = i * DU
    const [w, hu0, hl] = [spline(CTRL.w, u), spline(CTRL.hu, u), spline(CTRL.hl, u)]
    // The dorsal hump, and a bump at the blowhole.
    const hu = hu0 + 0.016 * Math.exp(-(((u - 0.64) / 0.045) ** 2)) + 0.006 * Math.exp(-(((u - 0.2) / 0.03) ** 2))
    const x = U0 - u
    const loop: Array<number> = []
    const cs: Array<Color> = []
    const sk: Array<[number, number]> = []
    const pleat = 0.0042 * smooth(0.04, 0.1, u) * (1 - smooth(0.4, 0.5, u))
    for (let j = 0; j < AROUND; j++) {
      const th = (j / AROUND) * 6.2832
      const [sn, cs_] = [Math.sin(th), Math.cos(th)]
      const e = 2 / 2.4
      let y = w * Math.sign(sn) * Math.abs(sn) ** e
      let z = (cs_ > 0 ? hu : hl) * Math.sign(cs_) * Math.abs(cs_) ** e
      // Pleats along the throat and belly.
      const belly = smooth(0.25, 0.7, -cs_)
      const groove = 0.5 + 0.5 * Math.cos((th - Math.PI) * 54)
      const k = 1 - (pleat * groove * belly) / Math.max(0.02, Math.hypot(y, z))
      y *= k
      z *= k
      // A keel along the belly of the tail.
      if (cs_ < 0) {
        z -= 0.006 * smooth(0.6, 0.95, u) * Math.exp(-((sn / 0.25) ** 2))
      }
      loop.push(x, y, z)
      // Paint: dark above, lighter on the flank, white below, with a mottled edge and the lip line.
      const n1 = noise(x * 14, y * 14, z * 14),
        n2 = noise(x * 40 + 5, y * 40, z * 40)
      // The back and flank; the white belly and its broken border are made in the shader from this mask.
      c3.copy(SLATE).lerp(FLANK, smooth(-0.05, 0.55, -Math.abs(cs_) + 0.25 + (n1 - 0.5) * 0.4))
      const bm = (0.5 + 0.5 * Math.max(-1, Math.min(1, (-cs_ - 0.64) / 0.45))) * smooth(0.0, 0.03, u + 0.02)
      sk.push([bm, belly > 0.2 ? (1 - groove) * smooth(0.02, 0.2, u) * (1 - smooth(0.45, 0.6, u)) : 0])
      const n3 = noise(x * 5 + 9, y * 5, z * 5),
        m = 0.9 + (n1 - 0.5) * 0.3 + (n2 - 0.5) * 0.14 + (n3 - 0.5) * 0.3
      c3.multiplyScalar(m)
      // The mouth, from the snout back and up to the eye.
      const mouth = Math.PI / 2 + 0.2 - 0.34 * smooth(0.05, 0.3, u)
      const dm = Math.min(Math.abs(th - mouth), Math.abs(th - (6.2832 - mouth)))
      if (u < 0.31 && dm < 0.05) {
        c3.lerp(LIP, 0.85 * (1 - dm / 0.05) * smooth(0.0, 0.03, u))
      }
      cs.push(c3.clone())
    }
    rings.push(loop)
    colors.push(cs)
    skins.push(sk)
  }
  B.loft(rings, colors, [], skins)

  yield
  // Knobs on the head, in rows.
  const knob = new Color('#344252')
  for (let i = 0; i < 14; i++) {
    const u = 0.025 + i * 0.014 + (i % 2) * 0.005
    for (const y of [0, 0.35, -0.35, 0.7, -0.7]) {
      if ((i + (y > 0 ? 1 : 0)) % 2 !== 0 && y !== 0) {
        continue
      }
      const w = spline(CTRL.w, u),
        hu = spline(CTRL.hu, u)
      const yy = w * y
      const z = hu * Math.sqrt(Math.max(0, 1 - (y * 0.88) ** 2)) * 0.98
      B.ball(U0 - u, yy, z, 0.0042, 0.0042, 0.0034, knob, 5)
    }
  }
  yield
  // The eye, behind the corner of the mouth.
  for (const s of [1, -1]) {
    const u = 0.285
    const w = spline(CTRL.w, u)
    B.ball(U0 - u, s * w * 0.965, -0.004, 0.0095, 0.006, 0.0095, new Color('#0b0f14'), 7)
    B.ball(U0 - u + 0.003, s * w * 0.995, 0.0005, 0.0028, 0.0016, 0.0028, new Color('#c8d2da'), 4)
  }
  // Barnacles on the chin: a few singles and some crowded clusters.
  const chin = (u: number, th: number, r: number, k: number) => {
    const [w, hl] = [spline(CTRL.w, u), spline(CTRL.hl, u)]
    B.cluster(U0 - u, w * Math.sin(th) * 0.97, hl * Math.cos(th) * 0.97, k, r * 2.4, r, Math.floor(u * 1000 + th * 77))
  }
  for (let i = 0; i < 16; i++) {
    chin(
      0.02 + hash(i, 1, 2) * 0.12,
      Math.PI + (hash(i, 3, 4) < 0.5 ? -1 : 1) * (0.25 + hash(i, 5, 6) * 0.55),
      0.0032,
      1,
    )
  }
  for (let i = 0; i < 9; i++) {
    chin(0.03 + hash(i, 7, 8) * 0.1, Math.PI + (i % 2 !== 0 ? -1 : 1) * (0.3 + hash(i, 9, 1) * 0.4), 0.0026, 6)
  }
  yield
  // The dorsal fin: a small hook on the hump.
  {
    const secs: Array<Array<number>> = []
    const cols: Array<Array<Color>> = []
    for (let k = 0; k <= 8; k++) {
      const t = k / 8
      const u = 0.62 + 0.026 * t
      const chord = 0.062 * (1 - t * 0.85)
      const z0 = spline(CTRL.hu, 0.64) + 0.016 - 0.004 + 0.044 * t
      const loop: Array<number> = []
      for (let j = 0; j < 8; j++) {
        const a = (j / 8) * 6.2832
        loop.push(U0 - (u + chord * 0.5 * (1 + Math.cos(a)) * 0.5), 0.0045 * (1 - t * 0.7) * Math.sin(a), z0)
      }
      secs.push(loop)
      cols.push(loop.filter((_, i) => i % 3 === 0).map(() => SLATE))
    }
    B.loft(secs, cols)
  }

  // Flippers: long, tapering, curved back and up at the tip, scalloped on the front edge, white beneath.
  for (const side of [1, -1]) {
    yield
    const root = new Vector3(U0 - 0.3, side * spline(CTRL.w, 0.3) * 0.78, -0.034)
    const axis = new Vector3(-0.5, side * 0.8, -0.34).normalize()
    const nrm = new Vector3().crossVectors(axis, new Vector3(1, 0, 0)).normalize()
    if (nrm.z < 0) {
      nrm.negate()
    }
    const chord = new Vector3().crossVectors(nrm, axis).normalize()
    if (chord.x > 0) {
      chord.negate()
    }
    const secs: Array<Array<number>> = []
    const cols: Array<Array<Color>> = []
    const fins: Array<Array<number>> = []
    const sks: Array<Array<[number, number]>> = []
    const K = 30,
      M = 12
    const at = (t: number) =>
      root
        .clone()
        .addScaledVector(axis, 0.42 * t)
        .addScaledVector(chord, -0.085 * t * t)
        .addScaledVector(nrm, 0.03 * t ** 2.4)
    for (let k = 0; k <= K; k++) {
      const t = k / K
      const c = (0.036 + 0.034 * smooth(0, 0.22, t)) * (1 - 0.8 * t ** 1.35) * (1 - 0.85 * smooth(0.9, 1, t))
      const th = (0.0115 * (1 - 0.62 * t) + 0.0012) * (1 - 0.85 * smooth(0.9, 1, t))
      const knobby = 0.0095 * Math.max(0, Math.sin(t * Math.PI * 9.5)) ** 0.7 * (1 - t * 0.45) * smooth(0.06, 0.16, t)
      const p = at(t)
      const loop: Array<number> = []
      const cl: Array<Color> = []
      const sk: Array<[number, number]> = []
      for (let j = 0; j < M; j++) {
        const a = (j / M) * 6.2832
        // Along the chord from the front edge (cos = 1, toward the head) to the back edge.
        const f = Math.cos(a),
          g = Math.sin(a)
        const lead = f > 0 ? knobby * f ** 3 : 0
        const q = p
          .clone()
          .addScaledVector(chord, -f * c * 0.5 + (f > 0 ? -lead : 0))
          .addScaledVector(nrm, g * th)
        loop.push(q.x, q.y, q.z)
        cl.push(
          c3
            .copy(SLATE)
            .lerp(FLANK, 0.25)
            .multiplyScalar(0.94 + (noise(q.x * 20, q.y * 20, q.z * 20) - 0.5) * 0.14)
            .clone(),
        )
        // White beneath, dark along the front edge and the tip.
        sk.push([g < 0 ? 1 - 0.8 * smooth(0.45, 0.95, f) - 0.5 * smooth(0.88, 1, t) : 0, 0])
      }
      secs.push(loop)
      cols.push(cl)
      fins.push(loop.filter((_, i) => i % 3 === 0).map(() => side * t))
      sks.push(sk)
    }
    B.loft(secs, cols, fins, sks, 1)
    // Barnacles along the front edge, in clusters.
    for (let i = 0; i < 6; i++) {
      const t = 0.1 + hash(i, side, 9) * 0.62
      const p = at(t).addScaledVector(chord, 0.012 + 0.03 * (1 - t))
      const n0 = B.pos.length / 3
      B.cluster(p.x, p.y, p.z, 5, 0.012, 0.0026, i * 7 + (side > 0 ? 1 : 2))
      for (let v = n0; v < B.pos.length / 3; v++) {
        B.fin[v] = side * t
      }
    }
  }

  yield
  // Flukes: one broad blade that grows out of the tail stock, swept back, with a shallow notch behind, serrated, white beneath with a dark edge.
  {
    const secs: Array<Array<number>> = []
    const cols: Array<Array<Color>> = []
    const sks: Array<Array<[number, number]>> = []
    const K = 80,
      Nc = 9
    const span = 0.185
    const lead = (av: number) => 0.968 + 0.09 * av ** 1.3
    for (let k = 0; k <= K; k++) {
      const v = (k / K) * 2 - 1
      const av = Math.abs(v)
      const cr =
        0.122 *
        (1 - av ** 1.7 * 0.84) *
        (1 - 0.3 * Math.exp(-((v / 0.05) ** 2))) *
        (1 + 0.04 * Math.cos(av * 44) * smooth(0.25, 0.5, av))
      // Thick where it joins the stock, thin out at the tips.
      const T = 0.0068 * (1 - 0.72 * av) + 0.001 + 0.03 * Math.exp(-((v / 0.07) ** 2))
      const loop: Array<number> = []
      const cl: Array<Color> = []
      const sk: Array<[number, number]> = []
      for (let j = 0; j < Nc * 2; j++) {
        const top = j < Nc
        const c = top ? j / Nc : 1 - (j - Nc) / Nc
        const zz = (top ? 1 : -1) * T * 4 * c * (1 - c) ** 1.2 + 0.016 * av ** 2.2
        loop.push(U0 - (lead(av) + c * cr), v * span, zz)
        const mark = noise(v * 5, c * 3, top ? 0 : 7)
        cl.push(
          c3
            .copy(SLATE)
            .multiplyScalar(0.94 + (mark - 0.5) * 0.1)
            .clone(),
        )
        sk.push([top ? 0 : 1 - smooth(0.45, 0.8, c * (1 + av * 0.4) + (mark - 0.5) * 0.5), 0])
      }
      secs.push(loop)
      cols.push(cl)
      sks.push(sk)
    }
    B.loft(secs, cols, [], sks, 2)
    // Barnacles along the front edge of each lobe.
    for (const side of [1, -1]) {
      for (let i = 0; i < 4; i++) {
        const av = 0.25 + hash(i, side, 5) * 0.6
        B.cluster(
          U0 - (lead(av) - 0.004),
          side * av * span,
          0.016 * av ** 2.2,
          5,
          0.012,
          0.0024,
          i * 11 + (side > 0 ? 3 : 4),
        )
      }
    }
  }
  return B
}

/** The body in its rest pose, which never changes: the vertex shader bends it. `aFin`: how far out along a flipper a vertex is (signed by side), 0 elsewhere. */
export function* rest(): Generator<undefined, { geo: BufferGeometry }> {
  const B = yield* build()
  yield
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(new Float32Array(B.pos), 3))
  geo.setIndex(B.idx)
  yield
  geo.computeVertexNormals()
  yield
  const n = B.pos.length / 3
  const paintA = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    paintA.set([B.col[i * 3]!, B.col[i * 3 + 1]!, B.col[i * 3 + 2]!, 0], i * 4)
  }
  geo.setAttribute('paint', new BufferAttribute(paintA, 4))
  geo.setAttribute('aSkin', new BufferAttribute(new Float32Array(B.skin), 4))
  geo.setAttribute('aFin', new BufferAttribute(new Float32Array(B.fin), 1))
  return { geo }
}
export interface Beat {
  amp: number
  wl: number
  omega: number
  ph: number
  sway: number
  turn: number
  flap: number
}
const fp = new Float32Array(NF * 3)
/** Bends the spine for this moment and packs it for the vertex shader: every STRIDE-th point of it, as positions, then the sideways, the up and the forward axes of its frames. */
export const carry = (sp: Float32Array, b: Beat, t: number) => {
  const m = Math.round(U0 / DU)
  const dir = new Float32Array(NF * 3)
  for (let i = 0; i < NF; i++) {
    const u = i * DU
    const env = 0.06 + 0.94 * Math.max(0, (u - 0.2) / 0.95) ** 1.5
    const phi = b.amp * env * Math.sin(6.2832 * (u / b.wl) - b.omega * t + b.ph) + 0.03 * Math.sin(t * 0.3 + b.ph)
    const psi = b.sway * env * Math.sin(6.2832 * (u / (b.wl * 1.3)) - b.omega * 0.6 * t + b.ph * 2) + b.turn * (u - U0)
    dir.set([Math.cos(phi) * Math.cos(psi), Math.cos(phi) * Math.sin(psi), Math.sin(phi)], i * 3)
  }
  // Positions: out from the anchor, toward the tail and toward the head.
  fp.fill(0)
  for (let i = m + 1; i < NF; i++) {
    for (let k = 0; k < 3; k++) {
      fp[i * 3 + k] = fp[(i - 1) * 3 + k]! - 0.5 * (dir[i * 3 + k]! + dir[(i - 1) * 3 + k]!) * DU
    }
  }
  for (let i = m - 1; i >= 0; i--) {
    for (let k = 0; k < 3; k++) {
      fp[i * 3 + k] = fp[(i + 1) * 3 + k]! + 0.5 * (dir[i * 3 + k]! + dir[(i + 1) * 3 + k]!) * DU
    }
  }
  // Frames, relative to the one at the anchor.
  const frame = (i: number, o: Array<number>) => {
    const [fx, fy, fz] = [dir[i * 3]!, dir[i * 3 + 1]!, dir[i * 3 + 2]!]
    const l = or(Math.hypot(fx, fy), 1)
    const [lx, ly] = [-fy / l, fx / l]
    // up = f x l
    o[0] = fx
    o[1] = fy
    o[2] = fz
    o[3] = lx
    o[4] = ly
    o[5] = 0
    o[6] = -fz * ly
    o[7] = fz * lx
    o[8] = fx * ly - fy * lx
  }
  const a = new Array<number>(9).fill(0),
    q = new Array<number>(9).fill(0)
  frame(m, a)
  const [cx, cy, cz] = [fp[m * 3]!, fp[m * 3 + 1]!, fp[m * 3 + 2]!]
  for (let n = 0; n < NS; n++) {
    const i = Math.min(NF - 1, n * STRIDE)
    frame(i, q)
    const [dx, dy, dz] = [fp[i * 3]! - cx, fp[i * 3 + 1]! - cy, fp[i * 3 + 2]! - cz]
    for (let k = 0; k < 3; k++) {
      sp[n * 3 + k] = a[k * 3]! * dx + a[k * 3 + 1]! * dy + a[k * 3 + 2]! * dz
      // The axes of this frame, as seen from the anchor's: the sideways (1), up (2) and forward (3) ones.
      sp[(NS + n) * 3 + k] = a[k * 3]! * q[3]! + a[k * 3 + 1]! * q[4]! + a[k * 3 + 2]! * q[5]!
      sp[(2 * NS + n) * 3 + k] = a[k * 3]! * q[6]! + a[k * 3 + 1]! * q[7]! + a[k * 3 + 2]! * q[8]!
      sp[(3 * NS + n) * 3 + k] = a[k * 3]! * q[0]! + a[k * 3 + 1]! * q[1]! + a[k * 3 + 2]! * q[2]!
    }
  }
}

/** Where one vertex of the rest pose is now, the way the vertex shader bends it. */
export const bentAt = (rp: Float32Array, v: number, fin: number, sp: Float32Array, fx: Vector3, out: Vector3) => {
  const sf = Math.min(NF - 1.001, Math.max(0, (U0 - rp[v * 3]!) / DU)) / STRIDE
  const [si, sw] = [Math.floor(sf), sf - Math.floor(sf)]
  let [y, z] = [rp[v * 3 + 1]!, rp[v * 3 + 2]!]
  if (fin !== 0) {
    const sd = Math.sign(fin),
      af = Math.abs(fin)
    const ang = fx.x * sd * af ** 1.25 * Math.sin(fx.y - 1.5 * af - 0.9),
      [c, sn] = [Math.cos(ang), Math.sin(ang)]
    const py = sd * fx.z,
      dy = y - py,
      dz = z + 0.034
    y = py + dy * c - dz * sn
    z = -0.034 + dy * sn + dz * c
  }
  const at = (part: number, k: number) => lerp(sp[(part * NS + si) * 3 + k]!, sp[(part * NS + si + 1) * 3 + k]!, sw)
  out.set(
    at(0, 0) + at(1, 0) * y + at(2, 0) * z,
    at(0, 1) + at(1, 1) * y + at(2, 1) * z,
    at(0, 2) + at(1, 2) * y + at(2, 2) * z,
  )
  return out
}

/** A small glider with long wings. Points along x, z up. */
export const glider = () => {
  const white = '#f3f1ea'
  const sail = '#e2562f'
  const wing = (s: number) =>
    slab(0.02, 0, 0, 0.3, 0.03, 0.12, 0.016, 1.25, white)
      .rotateX((-Math.PI / 2) * s)
      .translate(0, 0, 0.05)
  const fuse = paint(
    new LatheGeometry(
      [
        [0, -0.45],
        [0.05, -0.35],
        [0.09, -0.05],
        [0.085, 0.2],
        [0.05, 0.5],
        [0.0, 0.58],
      ].map(([r, x]) => new Vector2(r, x)),
      10,
    ).rotateZ(-Math.PI / 2),
    white,
  )
  const canopy = paint(
    new LatheGeometry(
      [
        [0, -0.1],
        [0.06, 0],
        [0.065, 0.12],
        [0, 0.22],
      ].map(([r, x]) => new Vector2(r, x)),
      8,
    )
      .rotateZ(-Math.PI / 2)
      .scale(1, 0.8, 0.9)
      .translate(0.02, 0, 0.065),
    '#121a28',
  )
  return merge([
    fuse,
    canopy,
    paint(wing(1), white),
    paint(wing(-1), white),
    box(-0.4, 0, 0.06, 0.1, 0.34, 0.012, white),
    box(-0.42, 0, 0.06, 0.1, 0.012, 0.15, sail),
    box(0.0, 0.9, 0.05, 0.3, 0.2, 0.02, sail),
    box(0.0, -0.9, 0.05, 0.3, 0.2, 0.02, sail),
  ])
}

/** The skin: the city's paint, made matte, with fine wrinkles, mottling, scars, a broken edge to the white belly and a soft rim of sky light. `L`: how long the whale is, for the depth of the wrinkles. */
export const skin = (u: Here['u'], L: number) => {
  const m = moverMaterial(u)
  const was = m.onBeforeCompile.bind(m)
  // What the shader bends it by: the spine, and the stroke of the flippers (strength, phase, where they join the body).
  const bend = {
    spine: { value: new Float32Array(NS * 4 * 3) },
    fin: { value: new Vector3(0, 0, spline(CTRL.w, 0.3) * 0.78) },
  }
  m.onBeforeCompile = (s, r) => {
    was(s, r)
    s.uniforms.uSkinL = { value: L }
    s.uniforms.uSpine = bend.spine
    s.uniforms.uFin = bend.fin
    const swap = (from: string, to: string) => {
      if (!s.fragmentShader.includes(from)) {
        throw new Error(`skin: ${from}`)
      }
      s.fragmentShader = s.fragmentShader.replace(from, to)
    }
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aSkin; varying vec4 vSkin; varying vec3 vSkinP; attribute float aFin; uniform vec3 uSpine[${NS * 4}]; uniform vec3 uFin; vec3 skinAt;`,
      )
      // The body is bent here: the point on the spine where a vertex lies, and its place beside it in that point's frame. The normal turns with the frame.
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        {
          float sf = clamp((${U0.toFixed(3)} - position.x) / ${DU.toFixed(4)}, 0., ${(NF - 1.001).toFixed(3)}) / ${STRIDE}.;
          int si = int(sf); float sw = sf - float(si);
          float sy = position.y, sz = position.z, ny = normal.y, nz = normal.z;
          if (aFin != 0.) {
            float sd = sign(aFin), af = abs(aFin);
            float ang = uFin.x * sd * pow(af, 1.25) * sin(uFin.y - 1.5 * af - .9), cs = cos(ang), sn = sin(ang);
            float py = sd * uFin.z, dy = sy - py, dz = sz + .034;
            sy = py + dy * cs - dz * sn; sz = -.034 + dy * sn + dz * cs;
            float ay = ny, az = nz; ny = ay * cs - az * sn; nz = ay * sn + az * cs;
          }
          vec3 sl = mix(uSpine[${NS} + si], uSpine[${NS} + si + 1], sw), su = mix(uSpine[${2 * NS} + si], uSpine[${2 * NS} + si + 1], sw), sfw = mix(uSpine[${3 * NS} + si], uSpine[${3 * NS} + si + 1], sw);
          skinAt = mix(uSpine[si], uSpine[si + 1], sw) + sl * sy + su * sz;
          objectNormal = sfw * normal.x + sl * ny + su * nz;
        }`,
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n        transformed = skinAt;')
      .replace('vPaint = paint; vFade = aFade;', 'vPaint = paint; vFade = aFade; vSkin = aSkin; vSkinP = position;')
    swap(
      '#include <common>',
      `#include <common>
varying vec4 vSkin; varying vec3 vSkinP; uniform float uSkinL;
float skH(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float skN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(skH(i), skH(i + vec3(1, 0, 0)), f.x), mix(skH(i + vec3(0, 1, 0)), skH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(skH(i + vec3(0, 0, 1)), skH(i + vec3(1, 0, 1)), f.x), mix(skH(i + vec3(0, 1, 1)), skH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float skLine(float v){ return 1. - smoothstep(0., max(fwidth(v) * 1.2, .005), abs(v - .5)); }
float skFold(vec3 p){ return (1. - abs(skN(p * vec3(70., 70., 70.)) * 2. - 1.)) * .55 + (1. - abs(skN(p * 190. + 9.) * 2. - 1.)) * .3 + skN(p * 520.) * .15; }`,
    )
    swap(
      'diffuseColor.rgb = own;',
      `
        vec3 sp = vSkinP;
        float m1 = skN(sp * 12.), m2 = skN(sp * 45. + 3.), m3 = skN(sp * 160. + 7.), m4 = skN(sp * 4. + 11.);
        float part = vSkin.z;
        // The white belly ends in blotches and islands, not in a line.
        float bl = vSkin.x + (m4 - .5) * .8 + (skN(sp * 38. + 5.) - .5) * .55 + (m2 - .5) * .25;
        float bel = part > 2.5 ? 0. : smoothstep(.44, .56, bl);
        vec3 bc = vec3(.78, .81, .84) * (.88 + .24 * m2 + .08 * m3);
        bc = mix(bc, vec3(.40, .46, .53), vSkin.y * .5);
        vec3 back = own * (.8 + .34 * m1 + .1 * (m3 - .5)) * (.9 + .2 * skN(sp * 1.7));
        // Pale marbling on the back.
        back = mix(back, back * 1.7 + .02, smoothstep(.5, .9, skN(sp * 9. + 20.)) * .4 * (part > 2.5 ? 0. : 1.));
        own = mix(back, bc, bel);
        // Healed scars, and scratches that run along the body in sets.
        float more = part > .5 && part < 2.5 ? 1.2 : 1.;
        float sc = skLine(skN(sp * 22. + 31.)) * smoothstep(.76, .86, skN(sp * 13. + 41.) * more);
        float rk = skLine(skN(sp * vec3(6., 80., 80.) + 17.)) * smoothstep(.76, .86, skN(sp * vec3(5., 18., 18.) + 71.) * more);
        own = mix(own, mix(vec3(.5, .54, .6), own * 1.4, bel), clamp((sc * .55 + rk * .45) * (part > 2.5 ? 0. : 1.), 0., .6));
        diffuseColor.rgb = own;`,
    )
    swap(
      'float cityRough = mix(.38, .06, glassy);',
      'float cityRough = clamp(.74 + (m2 - .5) * .24 - sc * .12, .5, .95);',
    )
    swap('cityF0 = mix(.045, .12, glassy);', 'cityF0 = .03;')
    // Wrinkles: a bump made out of the folds, felt in the light.
    swap(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
        {
          float hh = skFold(vSkinP) * (part > 2.5 ? 1.6 : 1.) * uSkinL * .0022;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1) * faceDirection;
          vec3 grad = sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2);
          normal = normalize(abs(det) * normal - grad);
        }`,
    )
    // A rim of light from the sky.
    swap(
      'float glow = max(vPaint.a, 0.);',
      `float glow = max(vPaint.a, 0.);
        {
          vec3 nv = normalize(normal);
          float rim = pow(1. - clamp(dot(nv, normalize(vViewPosition)), 0., 1.), 2.4);
          float sky = .5 + .5 * dot(nv, normalize((viewMatrix * vec4(0., 0., 1., 0.)).xyz));
          totalEmissiveRadiance += vec3(.46, .6, .8) * rim * (.1 + .3 * sky) * (1. - uNight * .85);
        }`,
    )
  }
  m.customProgramCacheKey = () => 'whale-skin'
  return { m, bend }
}
