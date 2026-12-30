/** The geometry of every shape the kit can place, at full detail, with fewer corners and as a dot, and from how far each simpler version will do. */
import { must } from '../../../core/must'
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  OctahedronGeometry,
  PlaneGeometry,
  SphereGeometry,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import * as B from '../biomes/kits/shapes'

export const up = (g: BufferGeometry) => g.rotateX(Math.PI / 2)
const prism = () => {
  // A gable roof: ridge along x, footprint 1 x 1, height 1.
  const v = [
    [-0.5, -0.5, 0],
    [0.5, -0.5, 0],
    [0.5, 0.5, 0],
    [-0.5, 0.5, 0],
    [-0.5, 0, 1],
    [0.5, 0, 1],
  ]
  const f = [
    [0, 1, 5],
    [0, 5, 4],
    [2, 3, 4],
    [2, 4, 5],
    [1, 2, 5],
    [3, 0, 4],
  ]
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(f.flat().flatMap((i) => must(v[i], 'corner'))), 3))
  g.computeVertexNormals()
  return g
}
/** A solid from corner points and faces, flat shaded. */
const solid = (v: Array<[number, number, number]>, f: Array<Array<number>>) => {
  const g = new BufferGeometry()
  g.setAttribute(
    'position',
    new BufferAttribute(
      new Float32Array(
        f
          .flatMap((q) => (q.length > 3 ? [q[0]!, q[1]!, q[2]!, q[0]!, q[2]!, q[3]!] : q))
          .flatMap((i) => must(v[i], 'corner')),
      ),
      3,
    ),
  )
  g.computeVertexNormals()
  return g
}
const lid = (base: number, top: [number, number], open = false) => {
  const [a, b] = [base / 2, base / 2]
  const [x, y] = [top[0] / 2, top[1] / 2]
  const v: Array<[number, number, number]> = [
    [-a, -b, 0],
    [a, -b, 0],
    [a, b, 0],
    [-a, b, 0],
    [-x, -y, 1],
    [x, -y, 1],
    [x, y, 1],
    [-x, y, 1],
  ]
  return solid(v, [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], ...(open ? [] : [[4, 5, 6, 7]])])
}
const gambrel = () => {
  const y = [-0.5, -0.36, 0, 0.36, 0.5]
  const z = [0, 0.62, 1, 0.62, 0]
  const v: Array<[number, number, number]> = [-0.5, 0.5].flatMap((x) =>
    y.map((q, i): [number, number, number] => [x, q, z[i]!]),
  )
  return solid(v, [
    ...[0, 1, 2, 3].map((i) => [i, i + 5, i + 6, i + 1]),
    [0, 1, 2],
    [0, 2, 3],
    [0, 3, 4],
    [5, 7, 6],
    [5, 8, 7],
    [5, 9, 8],
  ])
}
/** No underside: nobody ever sees it. */
export const box = () => {
  const g = new BoxGeometry(1, 1, 1).translate(0, 0, 0.5)
  g.setIndex(Array.from(must(g.index, 'index').array).filter((_, i) => i < 30))
  g.clearGroups()
  return g
}
const vault = (n: number) =>
  mergeGeometries([
    new CylinderGeometry(0.5, 0.5, 1, n, 1, true, -Math.PI / 2, Math.PI)
      .rotateZ(Math.PI / 2)
      .scale(1, 1, 2)
      .toNonIndexed(),
    ...[-1, 1].map((s) => {
      const v: Array<[number, number, number]> = [[s / 2, 0, 0]]
      for (let i = 0; i <= n; i++) {
        v.push([s / 2, Math.cos((i / n) * Math.PI) * 0.5, Math.sin((i / n) * Math.PI)])
      }
      const g = solid(
        v,
        Array.from({ length: n }, (_, i) => (s > 0 ? [0, i + 2, i + 1] : [0, i + 1, i + 2]).reverse()),
      )
      g.setAttribute('uv', new BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2))
      return g
    }),
  ])
const drum = (n: number) => () => {
  const g = up(new CylinderGeometry(0.5, 0.5, 1, n, 1)).translate(0, 0, 0.5)
  g.setIndex(Array.from(must(g.index, 'index').array).slice(0, n * 9))
  g.clearGroups()
  return g
}
/** A boulder: lumpy, flat underneath, with edges. */
const boulder = (detail: number) => {
  const g = new IcosahedronGeometry(1, detail)
  const p = g.getAttribute('position')
  const v = new Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    const k = 0.86 + 0.15 * Math.sin(v.x * 3.7 + 1) * Math.sin(v.y * 4.3 + 2) + 0.12 * Math.sin(v.z * 5.1 + v.x * 2.3)
    p.setXYZ(i, v.x * k * 0.52, v.y * k * 0.52, Math.max(0, 0.5 + v.z * k * 0.55))
  }
  g.deleteAttribute('uv')
  g.computeVertexNormals()
  return g
}
/** Heads of flowers over a round patch, each a small cup that looks up. */
const petals = (n: number) => {
  const pos: Array<number> = []
  for (let i = 0; i < n; i++) {
    const [r, a, z, s] = [0.44 * Math.sqrt((i + 0.5) / n), i * 2.4, 0.55 + 0.4 * ((i * 0.618) % 1), 0.075]
    const [x, y] = [Math.cos(a) * r, Math.sin(a) * r]
    for (let k = 0; k < 4; k++) {
      const [b, d] = [k * 1.571 + i, (k + 1) * 1.571 + i]
      pos.push(x + Math.cos(b) * s, y + Math.sin(b) * s, z, x + Math.cos(d) * s, y + Math.sin(d) * s, z, x, y, z - 0.16)
      pos.push(x + Math.cos(d) * s, y + Math.sin(d) * s, z, x + Math.cos(b) * s, y + Math.sin(b) * s, z, x, y, z + 0.05)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.computeVertexNormals()
  return g
}
export const SHAPES = {
  /** Facade boxes and cylinders: windows are drawn by the shader. */
  house: box,
  drum: drum(28),
  box,
  /** A box with an underside, for what can be seen from below. */
  block: () => new BoxGeometry(1, 1, 1).translate(0, 0, 0.5),
  cyl: drum(10),
  tube: drum(32),
  cone: () => up(new ConeGeometry(0.5, 1, 12, 1)).translate(0, 0, 0.5),
  /** Round, and a tenth thinner at the top: towers, buckets, big trunks. */
  stub: () => up(new CylinderGeometry(0.45, 0.5, 1, 24, 1)).translate(0, 0, 0.5),
  spire: () =>
    up(new ConeGeometry(0.7071, 1, 4, 1))
      .rotateZ(Math.PI / 4)
      .translate(0, 0, 0.5),
  roof: prism,
  /** Four slopes with a short ridge along x. */
  hip: () => lid(1, [0.45, 0.001], true),
  /** A box that narrows to the top: mansards, plinths, crowns. */
  taper: () => lid(1, [0.72, 0.72]),
  /** A barn: two pitches a side. */
  barn: gambrel,
  /** Lower at the front (-y): awnings, lean-tos, sawtooth roofs. */
  wedge: () =>
    solid(
      [
        [-0.5, -0.5, 0],
        [0.5, -0.5, 0],
        [0.5, 0.5, 0],
        [-0.5, 0.5, 0],
        [-0.5, 0.5, 1],
        [0.5, 0.5, 1],
      ],
      [
        [0, 1, 5, 4],
        [2, 3, 4, 5],
        [1, 2, 5],
        [3, 0, 4],
        [3, 2, 1, 0],
      ],
    ),
  /** Half a barrel, along x. */
  vault: () => vault(14),
  dome: () => up(new SphereGeometry(0.5, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2)),
  ball: () => new IcosahedronGeometry(0.5, 2),
  /** What a big ball is drawn as. */
  globe: () => new IcosahedronGeometry(0.5, 3),
  rock: () => boulder(1),
  bloom: () => petals(11),
  pool: () => new PlaneGeometry(1, 1),
  // What the biomes brought along: see `biomes/kits/shapes.ts`.
  ring: () => B.ring(16, 5),
  hex: B.hex,
  tri: B.tri,
  rhomb: B.rhomb,
  nut: () => B.nut(18),
  gem: B.gem,
  shard: B.shard,
  horn: () => B.horn(6, 5),
  bough: () => B.bough(true),
  curl: () => B.curl(2.5, 12),
  flute: () => B.flute(10, 4.4, true),
  gear: () => B.gear(12),
  thatch: () => B.thatch(14, true),
  eaves: () => B.eaves(6),
  pot: () => B.pot(12, true),
  cap: () => B.cap(14, true),
  onion: () => B.onion(12, true),
  pumpkin: () => B.pumpkin(16, true),
  arch: () => B.arch(8),
  hull: () => B.hull(true),
  sail: () => B.sail(4),
  sag: () => B.sag(4),
  heap: () => B.heap(14, true),
  posy: () => B.posy(40),
  lumps: () => B.lumps(1),
  mill: () => B.mill(16, 8),
  saw: () => B.saw(28),
  bole: () => B.bole(28, true),
  gate: () => B.gate(true),
  cobble: () => B.cobble(3),
  menhir: () => B.menhir(9, 5),
  dyke: () => B.dyke(true),
  ruin: () => B.ruin(true),
  shell: () => B.shell(20),
  still: () => B.still(20, true),
  loaf: () => B.loaf(24, true),
  saddle: () => B.saddle(12),
  bonnet: () => B.bonnet(true),
  hood: B.hood,
  wheel: () => B.wheel(36, 8),
  // Whatever grows, by its box alone: see `plant` below and trees/.
  leaf: box,
  oak: box,
  poplar: box,
  fir: box,
  palm: box,
  tuft: box,
  agave: box,
  banana: box,
  weep: box,
  plant: box,
}
export type ShapeName = keyof typeof SHAPES
/** The same shapes with fewer corners, for when they are a few pixels wide. */
export const FAR: Partial<Record<ShapeName, () => BufferGeometry>> = {
  drum: drum(12),
  cyl: drum(5),
  tube: drum(16),
  stub: () => up(new CylinderGeometry(0.45, 0.5, 1, 12, 1)).translate(0, 0, 0.5),
  cone: () => up(new ConeGeometry(0.5, 1, 6, 1)).translate(0, 0, 0.5),
  ball: () => new IcosahedronGeometry(0.5, 0),
  globe: () => new IcosahedronGeometry(0.5, 1),
  rock: () => boulder(0),
  bloom: () => petals(5),
  dome: () => up(new SphereGeometry(0.5, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2)),
  vault: () => vault(6),
  ring: () => B.ring(9, 3),
  wheel: () => B.wheel(12, 4),
  nut: () => B.nut(6),
  horn: () => B.horn(3, 3),
  bough: () => B.bough(false),
  curl: () => B.curl(1.5, 7),
  flute: () => B.flute(5, 4.4, false),
  gear: () => B.gear(6),
  thatch: () => B.thatch(7, false),
  eaves: () => B.eaves(2),
  pot: () => B.pot(6, false),
  cap: () => B.cap(7, false),
  onion: () => B.onion(7, false),
  pumpkin: () => B.pumpkin(7, false),
  arch: () => B.arch(4),
  hull: () => B.hull(false),
  sail: () => B.sail(1),
  sag: () => B.sag(2),
  heap: () => B.heap(7, false),
  posy: () => B.posy(10),
  lumps: () => B.lumps(0),
  mill: () => B.mill(8, 4),
  saw: () => B.saw(8),
  bole: () => B.bole(12, false),
  gate: () => B.gate(false),
  cobble: () => B.cobble(2, 4.5),
  menhir: () => B.menhir(6, 2),
  dyke: () => B.dyke(false),
  ruin: () => B.ruin(false),
  shell: () => B.shell(10),
  still: () => B.still(9, false),
  loaf: () => B.loaf(10, false),
  saddle: () => B.saddle(4),
  bonnet: () => B.bonnet(false),
}
/** And when they are barely a pixel or two. */
export const DOTS: Partial<Record<ShapeName, () => BufferGeometry>> = {
  ball: () => new OctahedronGeometry(0.54, 0),
  cyl: drum(3),
  cone: () => up(new ConeGeometry(0.5, 1, 3, 1, true)).translate(0, 0, 0.5),
}
/** From how far the simpler shape will do. */
export const SWAP: Partial<Record<ShapeName, number>> = {
  dome: 36,
  tube: 60,
  stub: 60,
  drum: 70,
  vault: 60,
  cyl: 12,
  ball: 7,
  globe: 40,
  cone: 16,
  rock: 22,
  bloom: 9,
  posy: 10,
  ring: 12,
  nut: 26,
  horn: 14,
  bough: 16,
  curl: 14,
  flute: 26,
  gear: 26,
  thatch: 32,
  eaves: 40,
  pot: 12,
  cap: 18,
  onion: 26,
  pumpkin: 14,
  arch: 40,
  hull: 26,
  sail: 26,
  sag: 20,
  heap: 24,
  lumps: 14,
  mill: 30,
  wheel: 24,
  saw: 24,
  bole: 40,
  gate: 60,
  cobble: 13,
  menhir: 22,
  dyke: 14,
  ruin: 40,
  shell: 50,
  still: 34,
  loaf: 40,
  saddle: 40,
  bonnet: 40,
}
export const LEAFY = new Set<ShapeName>([
  'leaf',
  'oak',
  'poplar',
  'fir',
  'palm',
  'tuft',
  'agave',
  'banana',
  'weep',
  'plant',
])
/** Shapes with many corners come in smaller tiles, so only the nearest few get all of them. */
export const TILE: Partial<Record<ShapeName, number>> = {
  bloom: 28,
  rock: 34,
  ball: 30,
  globe: 60,
  cyl: 42,
  cone: 42,
  dome: 60,
  tube: 70,
  stub: 70,
  drum: 80,
  vault: 70,
  posy: 28,
  ring: 42,
  horn: 42,
  bough: 34,
  curl: 34,
  flute: 60,
  thatch: 60,
  eaves: 70,
  pot: 42,
  cap: 42,
  onion: 60,
  pumpkin: 34,
  hull: 60,
  heap: 50,
  lumps: 34,
  mill: 70,
  wheel: 60,
  saw: 70,
  bole: 60,
  gate: 80,
  cobble: 34,
  menhir: 50,
  dyke: 40,
  ruin: 70,
  shell: 80,
  still: 60,
  loaf: 60,
  saddle: 60,
  bonnet: 60,
}
/** How small things may get before they are left out: second-largest side, how far away it goes, and how big its tiles are. */
export const SIZES: Array<{ side: number; away: number; tile: number }> = [
  { side: 0.06, away: 75, tile: 34 },
  { side: 0.15, away: 165, tile: 56 },
  { side: 0.42, away: 480, tile: 110 },
  { side: Infinity, away: Infinity, tile: 130 },
]
