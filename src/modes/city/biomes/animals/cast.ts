/* How an animal is posed and drawn: the pose it holds, the frame of its body, and the `Cast` that draws every kind in the pose. */
import { must } from '../../../../core/must'
import {
  BufferGeometry,
  DynamicDrawUsage,
  Group,
  type InstancedBufferAttribute,
  InstancedInterleavedBuffer,
  InstancedMesh,
  InterleavedBufferAttribute,
  type Material,
} from 'three'
import { type Bones, Clay, WING } from './clay'
import type { Kind } from './kind'

/** How one of them holds itself just now. Angles in radians, lengths as in the model. */
export interface Pose {
  /** Tipped up on the back legs, and how much lower than standing. */
  up: number
  drop: number
  arms: number
  neck: number
  yaw: number
  nod: number
  bend: number
  /** Waves of the body, or beat of the wings. */
  wave: number
  tail: number
  /** Tail up, or wings folded. */
  fold: number
  hang: number
  roll: number
  /** Off the ground. */
  hop: number
  /** Legs pulled in, in the air. */
  tuck: number
  /** What it stands on is as steep as itself, 0 or 1: a trunk. */
  wall: number
}
export const still = (): Pose => ({
  up: 0,
  drop: 0,
  arms: 0,
  neck: 0,
  yaw: 0,
  nod: 0,
  bend: 0,
  wave: 0,
  tail: 0,
  fold: 0,
  hang: 0,
  roll: 0,
  hop: 0,
  tuck: 0,
  wall: 0,
})

/** What follows from a kind's shape: how it lies, sits and reaches the ground. */
export interface Frame {
  kind: Kind
  near: BufferGeometry
  far: BufferGeometry
  bones: Bones
  /** Length, width and height, standing. */
  long: number
  wide: number
  tall: number
  /** Middle of the body from its own origin. */
  mid: number
  size: number
  wings: boolean
  lie: number
  sit: { up: number; drop: number }
  eat: { neck: number; nod: number; up: number }
  /** The first of a group, where that one looks different. */
  first?: Frame
}

/** Neck and nose angles that bring the nose to the ground. */
const reach = (b: Bones, z: number): Frame['eat'] => {
  const [nx, nz] = b.neck
  const [dx, dz] = [b.skull[0] - nx, b.skull[1] - nz]
  const [ex, ez] = [b.nose[0] - b.skull[0], b.nose[1] - b.skull[1]]
  const at = (neck: number, nod: number, up: number) => {
    const turn = (a: number, x: number, y: number): [number, number] => [
      x * Math.cos(a) + y * Math.sin(a),
      y * Math.cos(a) - x * Math.sin(a),
    ]
    const [q, r] = [turn(neck, dx, dz), turn(neck + nod, ex, ez)]
    const [x, y] = [nx + q[0] + r[0] - b.hind, nz + q[1] + r[1] - b.hip]
    return b.hip + x * Math.sin(up) + y * Math.cos(up)
  }
  const rest = Math.atan2(-ez, ex)
  for (const up of [0, -0.12, -0.24, -0.36, -0.48]) {
    for (let neck = 0; neck < 2.3; neck += 0.03) {
      // The face ends up looking down and a little ahead, whatever the neck does.
      const nod = Math.min(0.5, Math.max(-1.5, 1.05 - rest - neck))
      if (at(neck, nod, up) < z) {
        return { neck, nod, up }
      }
    }
  }
  return { neck: 1.9, nod: -0.8, up: -0.48 }
}

export const frame = (kind: Kind): Frame => {
  const f = cut(kind)
  if (kind.first) {
    const { first: shape, ...rest } = kind
    f.first = cut({ ...rest, id: `${kind.id}!`, shape })
  }
  return f
}
const cut = (kind: Kind): Frame => {
  const [c, f] = [new Clay(), new Clay(true)]
  kind.shape(c)
  kind.shape(f)
  const near = c.geometry()
  const far = f.geometry()
  near.computeBoundingBox()
  const { min, max } = must(near.boundingBox, 'boundingBox')
  const b = c.bones
  const lie = Math.max(0, b.belly * 0.94)
  const size = kind.size ?? 1
  const span = b.fore - b.hind
  return {
    kind,
    near,
    far,
    bones: b,
    size,
    lie,
    long: (max.x - min.x) * size,
    wide: Math.min(max.y - min.y, (max.x - min.x) * 0.6) * size,
    tall: max.z * size,
    mid: (max.x + min.x) / 2,
    wings: near.getAttribute('aPart').array.some((v, i) => i % 3 === 0 && v === WING),
    sit: span > 0.01 ? { up: Math.asin(Math.min(0.72, (lie * 0.94) / span)), drop: lie * 0.94 } : { up: 0, drop: lie },
    eat: kind.eat ? { neck: kind.eat[0], nod: kind.eat[1], up: 0 } : reach(b, 0.012),
  }
}

/** What the graphics chip is told about each of them: where it is, its coat, and the sixteen numbers of hide.ts. One long list for all kinds, sent once a frame. */
const [ROW, COAT, MOVES, FADE] = [37, 16, 20, 36]
interface Lot {
  mesh: InstancedMesh
  from: number
  n: number
  most: number
}

/** Draws them: every kind twice, with every detail for those close by and without for the rest. */
export class Cast {
  group = new Group()
  private readonly lots = new Map<string, [Lot, Lot]>()
  private readonly rows: InstancedInterleavedBuffer
  private readonly data: Float32Array
  private any = false
  constructor(frames: ReadonlyMap<string, Frame>, material: Material, count: (id: string) => number) {
    const most = new Map([...frames.keys()].map((id) => [id, Math.max(1, count(id))]))
    this.data = new Float32Array([...most.values()].reduce((a, b) => a + b, 0) * 2 * ROW)
    const rows = new InstancedInterleavedBuffer(this.data, ROW)
    rows.setUsage(DynamicDrawUsage)
    this.rows = rows
    let from = 0
    for (const [id, f] of frames) {
      const n = must(most.get(id))
      const lot = (shape: BufferGeometry, name: string): Lot => {
        // The same corners for every side of the part, but animals of its own.
        const g = new BufferGeometry()
        g.setIndex(shape.index)
        for (const [k, a] of Object.entries(shape.attributes)) {
          g.setAttribute(k, a)
        }
        const at = (size: number, k: number) => new InterleavedBufferAttribute(rows, size, from * ROW + k)
        for (const [i, k] of ['aGait', 'aPose', 'aHead', 'aMore'].entries()) {
          g.setAttribute(k, at(4, MOVES + i * 4))
        }
        g.setAttribute('aFade', at(1, FADE))
        const mesh = new InstancedMesh(g, material, 1)
        // The interleaved views stand in for the instance attributes; three only reads their array, count and itemSize, and frees them (the shared buffer is freed with the cast).
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- views of one shared buffer, not real instanced attributes
        mesh.instanceMatrix = Object.assign(at(16, 0), { dispose: () => {} }) as unknown as InstancedBufferAttribute
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- same
        mesh.instanceColor = Object.assign(at(3, COAT), { dispose: () => {} }) as unknown as InstancedBufferAttribute
        mesh.name = name
        mesh.frustumCulled = false
        mesh.receiveShadow = true
        mesh.castShadow = true
        mesh.count = 0
        mesh.visible = false
        this.group.add(mesh)
        const lot = { mesh, from, n: 0, most: n }
        from += n
        return lot
      }
      this.lots.set(id, [lot(f.near, `${id}*`), lot(f.far, `${id}~`)])
    }
  }
  begin() {
    for (const l of this.lots.values()) {
      l[0].n = l[1].n = 0
    }
  }
  /**
   * One of them at a place, looking along `a`. `zf` and `zh` are the ground under its front and back feet;
   * in the air both are where it flies. `coat`: three numbers. `near`: how much of it is the near shape, 0 to 1, and the rest the simpler one. `there`: how much of it can still be seen.
   */
  put(
    f: Frame,
    near: number,
    x: number,
    y: number,
    a: number,
    zf: number,
    zh: number,
    size: number,
    coat: ArrayLike<number>,
    gait: readonly [number, number, number, number],
    p: Pose,
    lean = 0,
    there = 1,
  ) {
    if (there <= 0) {
      return
    }
    const pair = must(this.lots.get(f.kind.id))
    const l = pair[near > 0 ? 0 : 1]
    if (l.n >= l.most) {
      return
    }
    const o = (l.from + l.n++) * ROW
    const m = this.data
    const { fore, hind, hip } = f.bones
    const s = size
    const total = (fore > hind ? Math.atan2(zf - zh, (fore - hind) * s) : lean) + p.up
    const [ct, st, ca, sa, cr, sr] = [
      Math.cos(total),
      Math.sin(total),
      Math.cos(a),
      Math.sin(a),
      Math.cos(p.roll),
      Math.sin(p.roll),
    ]
    // The back hips stay over the back feet; everything else follows. Up a trunk they are beside them.
    const ahead = p.wall !== 0 ? 0 : (hind - (ct * hind - st * hip)) * s
    const base = p.wall !== 0 ? zh : zh + (hip - p.drop + p.hop - (st * hind + ct * hip)) * s
    const [ux, uy, uz] = [-ca * st, -sa * st, ct]
    m[o] = ca * ct * s
    m[o + 1] = sa * ct * s
    m[o + 2] = st * s
    m[o + 3] = 0
    m[o + 4] = (-sa * cr + ux * sr) * s
    m[o + 5] = (ca * cr + uy * sr) * s
    m[o + 6] = uz * sr * s
    m[o + 7] = 0
    m[o + 8] = (ux * cr + sa * sr) * s
    m[o + 9] = (uy * cr - ca * sr) * s
    m[o + 10] = uz * cr * s
    m[o + 11] = 0
    m[o + 12] = x + ca * ahead
    m[o + 13] = y + sa * ahead
    m[o + 14] = base
    m[o + 15] = 1
    const front = base + (st * fore + ct * hip) * s - zf
    m[o + COAT] = coat[0]!
    m[o + COAT + 1] = coat[1]!
    m[o + COAT + 2] = coat[2]!
    const k = o + MOVES
    m[k] = gait[0]
    m[k + 1] = gait[1] / s
    m[k + 2] = gait[2]
    m[k + 3] = gait[3]
    m[k + 4] = p.wall !== 0 ? p.tuck : hip !== 0 ? Math.max(-0.3, p.tuck !== 0 ? p.tuck : 1 - front / (hip * s)) : 0
    m[k + 5] = p.wall !== 0 ? p.tuck : hip !== 0 ? (p.tuck !== 0 ? p.tuck : Math.max(-0.3, p.drop / hip)) : 0
    m[k + 6] = p.wall !== 0 ? 0 : total
    m[k + 7] = p.arms
    m[k + 8] = p.neck
    m[k + 9] = p.yaw
    m[k + 10] = p.nod
    m[k + 11] = p.bend * s
    m[k + 12] = p.wave
    m[k + 13] = p.tail
    m[k + 14] = p.fold
    m[k + 15] = p.hang
    m[o + FADE] = near > 0 && near < 1 ? near : there < 1 ? there : 0
    const q = pair[1]
    if (near <= 0 || near >= 1 || q.n >= q.most) {
      return
    }
    const to = (q.from + q.n++) * ROW
    m.copyWithin(to, o, o + ROW)
    m[to + FADE] = near - 1
  }
  end() {
    let any = false
    for (const pair of this.lots.values()) {
      for (const l of pair) {
        l.mesh.count = l.n
        l.mesh.visible = l.n > 0
        any ||= l.n > 0
      }
    }
    if (any || this.any) {
      this.rows.needsUpdate = true
    }
    this.any = any
  }
}
