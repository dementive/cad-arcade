import { or } from '../../../core/must'
import { BufferAttribute, BufferGeometry, Group, Vector3 } from 'three'
import {
  at,
  ball,
  blk,
  canvas,
  cyl,
  ease,
  fluted,
  fuse,
  lathe,
  lit,
  mesh,
  people,
  printed,
  repaint,
  ring,
  rod,
  settle,
  skin,
  stuff,
  type V3,
  floods,
} from './fix'
import type { Fixture } from './here'
import { near } from './near'

/*
 * A vertical machining center as a public exhibit: front +y, the machine's floor at z = 0.13 and its roof at 2.7. The table carries a vise and a block that is being pocketed on a real
 * repeating toolpath; the head comes down and goes up, the spindle turns, the carousel indexes, chips fall on a belt into a bin.
 */
const CAST = '#2f5560'
const CAST2 = '#3b6a76'
const WHITE = '#e9e7e0'
const GRAPH = '#2b2e33'
const STEEL = '#cdd3d8'
const DARK = '#59626b'
const BRASS = '#c99a3e'
const ORANGE = '#ee8a2b'
const GOLD = '#dcb85c'
const Z0 = 0.13
const TOP = 0.69

/** Rounded rectangle, counter-clockwise from the middle of its lower side. */
const contour = (hx: number, hy: number, c: number): Array<[number, number]> => {
  const out: Array<[number, number]> = [[0, -hy]]
  const arc = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i <= 6; i++) {
      const a = a0 + (i / 6) * (Math.PI / 2)
      out.push([cx + Math.cos(a) * c, cy + Math.sin(a) * c])
    }
  }
  arc(hx - c, -hy + c, -Math.PI / 2)
  arc(hx - c, hy - c, 0)
  arc(-hx + c, hy - c, Math.PI / 2)
  arc(-hx + c, -hy + c, Math.PI)
  out.push([0, -hy])
  return out
}
/** The tool's way over the block: three passes, each inside the last. */
const PATH: Array<[number, number]> = [-0, 1, 2].flatMap((i) =>
  contour(0.108 - i * 0.03, 0.072 - i * 0.03, 0.04 - i * 0.012),
)
const LENGTH = PATH.reduce(
  (s, p, i) => s + (i !== 0 ? Math.hypot(p[0] - PATH[i - 1]![0], p[1] - PATH[i - 1]![1]) : 0),
  0,
)
const CUM = PATH.map((_, i) =>
  PATH.slice(1, i + 1).reduce((s, p, j) => s + Math.hypot(p[0] - PATH[j]![0], p[1] - PATH[j]![1]), 0),
)
const CYCLE = 27
const HOME: [number, number] = [0.16, 0.06]
const NOSE_UP = 1.85
const NOSE_CUT = 1.5

/** The groove the tool leaves, a flat strip along the path, `w` wide, six vertices to a piece. */
const ribbon = (w: number) => {
  const pos: Array<number> = []
  for (let i = 1; i < PATH.length; i++) {
    const [a, b] = [PATH[i - 1]!, PATH[i]!]
    const d = or(Math.hypot(b[0] - a[0], b[1] - a[1]), 1)
    const [tx, ty] = [(b[0] - a[0]) / d, (b[1] - a[1]) / d]
    const [nx, ny] = [(-ty * w) / 2, (tx * w) / 2]
    // Each piece reaches a little over its ends, so that the corners have no gaps.
    const [p, q] = [
      [a[0] - tx * w * 0.3, a[1] - ty * w * 0.3],
      [b[0] + tx * w * 0.3, b[1] + ty * w * 0.3],
    ]
    pos.push(
      p[0]! - nx,
      p[1]! - ny,
      0,
      q[0]! - nx,
      q[1]! - ny,
      0,
      q[0]! + nx,
      q[1]! + ny,
      0,
      p[0]! - nx,
      p[1]! - ny,
      0,
      q[0]! + nx,
      q[1]! + ny,
      0,
      p[0]! + nx,
      p[1]! + ny,
      0,
    )
  }
  const n = pos.length / 3
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute(
    'normal',
    new BufferAttribute(
      Float32Array.from({ length: n * 3 }, (_, i) => (i % 3 === 2 ? 1 : 0)),
      3,
    ),
  )
  g.setAttribute(
    'color',
    new BufferAttribute(
      Float32Array.from({ length: n * 3 }, (_, i) => [0.2, 0.23, 0.27][i % 3]!),
      3,
    ),
  )
  g.setAttribute(
    'aMat',
    new BufferAttribute(
      Float32Array.from({ length: n * 3 }, (_, i) => [0.9, 0.38, 0][i % 3]!),
      3,
    ),
  )
  return g
}

/** A flame-cut cast iron look: the mill. */
export const minimill: Fixture = {
  id: 'minimill',
  label: 'Machining center',
  *raise(h, group: Group) {
    const spot = yield* settle(h, group, 'minimill', 2.45)
    if (!spot) {
      return null
    }
    const u = h.u
    const main = stuff(u)
    const glass = stuff(u, { glass: true, opacity: 0.11 })
    const S: Array<BufferGeometry> = []
    const add = (g: BufferGeometry, color: string, metal = 0, rough = 0.55, glow = 0) => {
      S.push(skin(g, color, metal, rough, glow))
    }
    const G: Array<BufferGeometry> = []

    // ---- the ground: a paved round with a granite curb
    add(
      lathe(
        [
          [0, -0.95],
          [2.1, -0.95],
          [2.1, 0.045],
          [0, 0.045],
        ],
        72,
      ),
      '#d9d3c5',
      0,
      0.9,
    )
    add(
      lathe(
        [
          [2.1, -0.95],
          [2.24, -0.95],
          [2.24, 0.085],
          [2.17, 0.1],
          [2.1, 0.1],
        ],
        72,
      ),
      '#8b8b87',
      0,
      0.7,
    )
    add(at(ring(1.62, 0.011, 90, 6), 0, 0, 0.046), BRASS, 0.9, 0.3)
    for (const r of [1.0, 1.9]) {
      add(at(ring(r, 0.005, 90, 4), 0, 0, 0.046), '#b3ab9b', 0, 0.9)
    }
    add(at(blk(1.84, 1.66, 0.085, 0.012, 0.07), 0, 0, 0.045), '#91948f', 0, 0.8)
    yield

    // ---- cast base, painted; orange stripe; a brass plate
    add(at(blk(1.62, 1.42, 0.06, 0.01, 0.05), 0, 0, Z0), GRAPH, 0.2, 0.6)
    add(at(blk(1.74, 1.54, 0.5, 0.025, 0.07), 0, 0, Z0 + 0.06), CAST, 0, 0.45)
    add(at(blk(1.755, 1.555, 0.022, 0.004, 0.07), 0, 0, Z0 + 0.2), ORANGE, 0, 0.5)
    add(at(blk(0.5, 0.012, 0.075, 0.003), 0, 0.775, Z0 + 0.3), BRASS, 0.9, 0.3)
    for (const x of [-0.7, 0.7]) {
      for (const y of [-0.62, 0.62]) {
        add(at(cyl(0.05, 0.05, 0.02, 12), x, y, Z0 - 0.0), ORANGE, 0.1, 0.5)
      }
    }
    // the working floor of stainless sheet, with a trough that runs to the right
    add(at(blk(1.6, 1.44, 0.012, 0, 0.05), 0, 0, TOP - 0.004), '#b9c0c6', 0.9, 0.34)
    add(at(blk(0.5, 0.42, 0.01, 0), 0.78, -0.55, TOP + 0.006), DARK, 0.8, 0.4)

    // ---- column with rails, screw cover and ribs
    add(at(blk(1.12, 0.5, 1.92, 0.03, 0.06), 0, -0.58, TOP), CAST, 0, 0.45)
    add(at(blk(1.17, 0.55, 0.06, 0.02, 0.06), 0, -0.58, 2.61), CAST2, 0, 0.45)
    add(at(blk(0.9, 0.012, 1.55, 0.004), 0, -0.333, 0.95), CAST2, 0, 0.5)
    for (const x of [-0.34, 0.34]) {
      add(at(blk(0.05, 0.022, 1.45, 0.004), x, -0.343, 0.9), STEEL, 0.95, 0.22)
    }
    add(at(cyl(0.032, 0.032, 1.3, 14), 0, -0.346, 0.95), DARK, 0.8, 0.35)

    // ---- enclosure: posts, roof, rear wall, side walls with windows, apron
    for (const [x, y] of [
      [-0.875, 0.77],
      [0.875, 0.77],
      [-0.875, -0.88],
      [0.875, -0.88],
    ]) {
      add(at(blk(0.07, 0.07, 1.97, 0.01), x, y, TOP), GRAPH, 0.3, 0.45)
    }
    // the roof is a frame of white beams under glass
    for (const y of [-0.9, 0.78]) {
      add(at(blk(1.96, 0.09, 0.08, 0.012), 0, y, 2.66), WHITE, 0, 0.4)
      add(at(blk(1.98, 0.092, 0.016, 0.004), 0, y, 2.72), ORANGE, 0, 0.5)
    }
    for (const x of [-0.9, 0.9]) {
      add(at(blk(0.09, 1.74, 0.08, 0.012), x, -0.06, 2.66), WHITE, 0, 0.4)
      add(at(blk(0.092, 1.74, 0.016, 0.004), x, -0.06, 2.72), ORANGE, 0, 0.5)
    }
    for (const y of [-0.3, 0.55]) {
      add(at(blk(1.8, 0.06, 0.07, 0.008), 0, y, 2.665), WHITE, 0, 0.4)
    }
    G.push(skin(at(blk(1.84, 1.7, 0.012, 0), 0, -0.06, 2.7), '#c4dde6', 0, 0.08))
    add(at(blk(1.78, 0.04, 0.4, 0.004), 0, -0.9, TOP), WHITE, 0, 0.45)
    G.push(skin(at(blk(1.78, 0.014, 1.5, 0), 0, -0.9, 1.09), '#b8d6e0', 0, 0.08))
    add(at(blk(0.04, 1.62, 0.4, 0.004), 0.88, -0.06, TOP), WHITE, 0, 0.45)
    add(at(blk(0.04, 1.02, 0.4, 0.004), -0.88, 0.25, TOP), WHITE, 0, 0.45)
    add(at(blk(0.045, 1.62, 0.07, 0.004), 0.88, -0.06, 2.59), WHITE, 0, 0.45)
    add(at(blk(0.045, 1.02, 0.07, 0.004), -0.88, 0.25, 2.59), WHITE, 0, 0.45)
    add(at(blk(1.72, 0.04, 0.28, 0.006), 0, 0.78, TOP), WHITE, 0, 0.45)
    add(at(blk(1.73, 0.042, 0.02, 0.003), 0, 0.78, TOP + 0.28), ORANGE, 0, 0.5)
    G.push(skin(at(blk(0.014, 1.56, 1.5, 0), 0.88, -0.06, 1.09), '#b8d6e0', 0, 0.08))
    G.push(skin(at(blk(0.014, 0.96, 1.5, 0), -0.88, 0.25, 1.09), '#b8d6e0', 0, 0.08))
    // exhaust duct and the light bar under the roof
    add(at(cyl(0.13, 0.11, 0.12, 24), -0.5, -0.9, 2.74), GRAPH, 0.4, 0.5)
    add(at(cyl(0.08, 0.08, 0.02, 20), -0.5, -0.9, 2.86), DARK, 0.7, 0.4)
    add(at(blk(1.3, 0.05, 0.025, 0.004), 0, 0.55, 2.64), '#fff3dc', 0, 0.3, 1.8)
    add(at(blk(1.0, 0.05, 0.025, 0.004), 0, -0.3, 2.64), '#fff3dc', 0, 0.3, 1.4)
    yield

    // ---- the open doors: frame, glass, handle, hinge
    for (const s of [-1, 1]) {
      const [hx, hy, a] = [s * 0.86, 0.77, s * -0.17]
      const leaf: Array<BufferGeometry> = []
      const fr = (g: BufferGeometry) => leaf.push(skin(at(g, 0, 0, 0, 0), GRAPH, 0.3, 0.45))
      fr(at(blk(0.045, 0.85, 0.07, 0.006), 0, 0.425, 2.52))
      fr(at(blk(0.045, 0.85, 0.07, 0.006), 0, 0.425, 0.97))
      fr(at(blk(0.045, 0.07, 1.62, 0.006), 0, 0.035, 0.97))
      fr(at(blk(0.045, 0.07, 1.62, 0.006), 0, 0.815, 0.97))
      leaf.push(skin(at(blk(0.03, 0.8, 0.012, 0), 0, 0.425, 1.7), ORANGE, 0, 0.5))
      leaf.push(skin(rod([-s * 0.04, 0.78, 1.52], [-s * 0.04, 0.78, 1.95], 0.012), STEEL, 1, 0.25))
      for (const z of [1.55, 1.9]) {
        leaf.push(skin(rod([-s * 0.02, 0.78, z], [-s * 0.04, 0.78, z], 0.008), STEEL, 1, 0.25))
      }
      const mv = (g: BufferGeometry) => at(g, hx, hy, 0, a)
      for (const g of leaf) {
        S.push(mv(g))
      }
      G.push(mv(skin(at(blk(0.012, 0.76, 1.48, 0), 0, 0.425, 1.04), '#b8d6e0', 0, 0.08)))
      add(at(cyl(0.022, 0.022, 1.62, 12), hx, hy, 0.97), STEEL, 1, 0.25)
    }
    yield

    // ---- the control pendant on its arm
    const px: V3 = [1.22, 1.02, 1.3]
    add(rod([0.9, 0.78, 2.1], [px[0], px[1], 2.1], 0.026), GRAPH, 0.3, 0.5)
    add(at(cyl(0.03, 0.03, 0.8, 12), px[0], px[1], 1.74 + 0.0), GRAPH, 0.3, 0.5)
    add(at(ball(0.04, 12), 0.9, 0.78, 2.1), STEEL, 1, 0.3)
    const body: Array<BufferGeometry> = []
    const pb = (g: BufferGeometry, c: string, m = 0, r = 0.5, glow = 0) => body.push(skin(g, c, m, r, glow))
    pb(blk(0.56, 0.2, 0.48, 0.02, 0.04), WHITE, 0, 0.4)
    pb(at(blk(0.58, 0.215, 0.04, 0.008, 0.04), 0, 0, 0.02), GRAPH, 0.2, 0.5)
    pb(at(blk(0.5, 0.06, 0.03, 0.01), 0, 0.12, 0.44), GRAPH, 0, 0.5)
    // keys: five rows of nine, in a few colors
    const keyColor = ['#d7d9dc', '#d7d9dc', '#9aa1a8', '#d7d9dc', '#4a8fd4']
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 9; c++) {
        pb(
          at(blk(0.03, 0.012, 0.022, 0.004), -0.2 + c * 0.05, 0.106, 0.03 + r * 0.033),
          r === 4 && c > 5 ? (c === 6 ? '#2fb26a' : c === 7 ? '#e8a82a' : '#d8362a') : keyColor[(r + c) % 5]!,
          0,
          0.5,
        )
      }
    }
    // e-stop: a red mushroom on a yellow collar, and a handwheel
    pb(at(cyl(0.036, 0.036, 0.014, 20), 0.235, 0.1, 0.3, 0, -Math.PI / 2), '#f0c020', 0, 0.5)
    pb(at(cyl(0.03, 0.025, 0.03, 20), 0.235, 0.112, 0.3, 0, -Math.PI / 2), '#d8261a', 0, 0.3)
    pb(at(ring(0.033, 0.007, 28, 6), -0.235, 0.115, 0.3, 0, Math.PI / 2), '#2b2e33', 0, 0.5)
    pb(at(cyl(0.01, 0.01, 0.03, 10), -0.235, 0.105, 0.322, 0, -Math.PI / 2), STEEL, 1, 0.3)
    const pendant = new Group()
    pendant.position.set(px[0], px[1], px[2])
    pendant.rotation.z = 0.5
    mesh(fuse(body), main, pendant)
    const screen = printed(u, 0.36, 0.225, 400, () => {}, 2.2)
    screen.mesh.position.set(0, 0.1035, 0.31)
    screen.mesh.castShadow = false
    pendant.add(screen.mesh)
    group.add(pendant)

    // ---- stack light, three lenses, one of them lit at a time
    const SL: V3 = [0.7, -0.9, 2.74]
    const pole = new Group()
    pole.position.set(...SL)
    add(at(cyl(0.05, 0.05, 0.03, 16), SL[0], SL[1], SL[2]), GRAPH, 0.3, 0.5)
    add(at(cyl(0.05, 0.05, 0.02, 16), SL[0], SL[1], SL[2] + 0.08 + 3 * 0.11), GRAPH, 0.3, 0.5)
    const lamps = (['#2fd070', '#ffb21f', '#ff3a2b'] as const).map((c, i) => {
      const pulse = { value: 0.08 }
      const m = stuff(u, { pulse })
      mesh(
        skin(
          lathe(
            [
              [0.062, 0],
              [0.062, 0.008],
              [0.056, 0.1],
              [0.04, 0.115],
              [0, 0.12],
            ],
            18,
          ),
          c,
          0,
          0.25,
          2.2,
        ),
        m,
        pole,
      ).position.z = 0.03 + i * 0.11
      return { pulse, m }
    })
    group.add(pole)
    yield

    // ---- the table: saddle (y) with the table on it (x), vise, block
    const saddle = new Group()
    const table = new Group()
    saddle.add(table)
    mesh(
      fuse([
        skin(blk(1.34, 0.64, 0.08, 0.012, 0.03).translate(0, 0, TOP + 0.01), CAST, 0, 0.45),
        skin(blk(1.37, 0.66, 0.012, 0.003, 0.03).translate(0, 0, TOP + 0.03), ORANGE, 0, 0.5),
      ]),
      main,
      saddle,
    )
    const tab: Array<BufferGeometry> = [
      skin(blk(1.12, 0.52, 0.075, 0.008, 0.02).translate(0, 0, TOP + 0.09), '#b7bec5', 0.9, 0.3),
    ]
    for (const y of [-0.17, -0.085, 0, 0.085, 0.17]) {
      tab.push(skin(blk(1.1, 0.02, 0.004, 0).translate(0, y, TOP + 0.163), '#1d2024', 0.2, 0.5))
    }
    for (const s of [-1, 1]) {
      tab.push(skin(blk(0.04, 0.5, 0.08, 0.006).translate(s * 0.58, 0, TOP + 0.09), DARK, 0.8, 0.4))
    }
    const TT = TOP + 0.168
    // vise: body, fixed and moving jaw, screw and handle; the block sits on orange parallels
    tab.push(skin(blk(0.64, 0.22, 0.09, 0.01, 0.01).translate(0, 0, TT), '#33414a', 0.4, 0.4))
    tab.push(skin(blk(0.04, 0.22, 0.075, 0.005).translate(-0.18, 0, TT + 0.09), STEEL, 1, 0.22))
    tab.push(skin(blk(0.05, 0.22, 0.075, 0.005).translate(0.16, 0, TT + 0.09), STEEL, 1, 0.22))
    tab.push(skin(rod([0.32, 0, TT + 0.045], [0.47, 0, TT + 0.045], 0.022), DARK, 0.9, 0.3))
    tab.push(skin(rod([0.47, -0.08, TT + 0.045], [0.47, 0.08, TT + 0.045], 0.0095), STEEL, 1, 0.22))
    for (const y of [-0.08, 0.08]) {
      tab.push(skin(ball(0.02, 10).translate(0.47, y, TT + 0.045), STEEL, 1, 0.22))
    }
    tab.push(skin(blk(0.285, 0.2, 0.012, 0).translate(-0.01, 0, TT + 0.09), ORANGE, 0, 0.5))
    tab.push(skin(blk(0.285, 0.2, 0.13, 0.004, 0.01).translate(-0.01, 0, TT + 0.102), '#d6dbe0', 0.95, 0.26))
    mesh(fuse(tab), main, table)
    const BLOCK = TT + 0.102 + 0.13 + 0.0015
    // the groove the tool leaves: it grows along the path, then fades away
    const groove = stuff(u, { opacity: 1 })
    groove.polygonOffset = true
    groove.polygonOffsetFactor = -2
    groove.polygonOffsetUnits = -4
    const cut = mesh(ribbon(0.042), groove, table, false)
    cut.position.set(-0.01, 0, BLOCK)
    cut.geometry.setDrawRange(0, 0)
    group.add(saddle)

    // ---- the head: housing, motor, nose, nozzles; the spindle turns inside
    const head = new Group()
    const hd: Array<BufferGeometry> = []
    const hs = (g: BufferGeometry, c: string, m = 0, r = 0.5, glow = 0) => hd.push(skin(g, c, m, r, glow))
    hs(at(blk(0.88, 0.44, 0.46, 0.025, 0.07), 0, -0.09, 0.06), CAST, 0, 0.45)
    hs(at(blk(0.6, 0.014, 0.34, 0.004), 0, 0.136, 0.12), WHITE, 0, 0.4)
    hs(at(blk(0.5, 0.016, 0.02, 0.004), 0, 0.142, 0.16), ORANGE, 0, 0.5)
    hs(at(cyl(0.19, 0.19, 0.2, 32), 0, -0.04, 0.52), CAST2, 0, 0.45)
    hs(at(cyl(0.2, 0.2, 0.035, 32), 0, -0.04, 0.72), GRAPH, 0.3, 0.5)
    hs(
      lathe(
        [
          [0.15, 0],
          [0.15, 0.012],
          [0.12, 0.016],
          [0.12, 0.07],
          [0.15, 0.075],
          [0.15, 0.1],
        ],
        32,
      ),
      DARK,
      0.85,
      0.35,
    )
    hs(at(ring(0.135, 0.009, 36, 6), 0, 0, 0.004), '#fff6e0', 0, 0.3, 1.9)
    for (const x of [-0.34, 0.34]) {
      hs(at(blk(0.12, 0.06, 0.4, 0.008), x, -0.33, 0.1), STEEL, 0.9, 0.3)
    }
    // coolant hoses with ball joints, to a nozzle each side
    const noz = [-1, 1].map((s) => ({
      end: [s * 0.088, 0.071, -0.33] satisfies V3,
      hose: [
        [s * 0.17, 0, 0.01],
        [s * 0.2, 0.05, -0.06],
        [s * 0.16, 0.1, -0.16],
        [s * 0.11, 0.09, -0.28],
      ] satisfies Array<V3>,
    }))
    for (const n of noz) {
      for (let j = 1; j < n.hose.length; j++) {
        hs(rod(n.hose[j - 1]!, n.hose[j]!, 0.01), '#1c3b6a', 0, 0.45)
      }
      for (const p of n.hose.slice(0, 3)) {
        hs(ball(0.014, 8).translate(...p), '#2c6bc4', 0, 0.4)
      }
      hs(rod(n.hose[3]!, n.end, 0.006, 8, 0.004), STEEL, 1, 0.25)
    }
    mesh(fuse(hd), main, head)
    const spin = new Group()
    const sp: Array<BufferGeometry> = []
    const ss = (g: BufferGeometry, c: string, m = 0, r = 0.5) => sp.push(skin(g, c, m, r))
    // BT40 holder: flange with two drive slots, taper body, collet nut with grip ribs, collet
    ss(
      lathe(
        [
          [0.04, 0.0],
          [0.1, 0.0],
          [0.1, -0.034],
          [0.095, -0.04],
          [0.07, -0.042],
          [0.065, -0.2],
          [0.055, -0.205],
        ],
        28,
      ),
      '#3f464d',
      0.9,
      0.3,
    )
    for (const s of [-1, 1]) {
      ss(at(blk(0.026, 0.02, 0.012, 0), s * 0.1, 0, -0.03), '#14161a', 0, 0.6)
    }
    ss(
      lathe(
        [
          [0.058, -0.2],
          [0.058, -0.27],
          [0.05, -0.278],
          [0.036, -0.285],
        ],
        24,
      ),
      '#d0d6db',
      1,
      0.22,
    )
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2
      ss(at(blk(0.008, 0.008, 0.06, 0), Math.cos(a) * 0.058, Math.sin(a) * 0.058, -0.272, a), '#9aa2a9', 1, 0.3)
    }
    ss(at(cyl(0.024, 0.024, 0.02, 14), 0, 0, -0.298), '#d0d6db', 1, 0.25)
    mesh(fuse(sp), main, spin)
    // the end mill: four helical flutes, gold coated
    mesh(
      skin(
        fluted((z) => (z < 0.012 ? 0.016 + z * 0.4 : 0.021), 0.15, 4, 4.4, 0.4).translate(0, 0, -0.43),
        GOLD,
        0.9,
        0.28,
      ),
      main,
      spin,
    )
    head.add(spin)
    group.add(head)
    yield

    // ---- the tool carousel on the left, in a glass shroud; twelve tools hang from its rim
    const disc = new Group()
    const C: V3 = [-0.98, -0.52, 1.78]
    const dg: Array<BufferGeometry> = [
      skin(
        lathe(
          [
            [0, 0],
            [0.3, 0],
            [0.3, 0.022],
            [0.26, 0.03],
            [0, 0.03],
          ],
          36,
        ),
        '#40484f',
        0.7,
        0.4,
      ),
      skin(at(ring(0.286, 0.006, 40, 6), 0, 0, 0.026), ORANGE, 0, 0.5),
    ]
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      const [x, y] = [Math.cos(a) * 0.245, Math.sin(a) * 0.245]
      dg.push(
        skin(
          at(
            lathe(
              [
                [0.034, 0],
                [0.034, -0.01],
                [0.03, -0.04],
                [0.022, -0.11],
                [0.02, -0.12],
              ],
              14,
            ),
            x,
            y,
            0,
          ),
          i % 3 === 0 ? '#5a636c' : '#3f464d',
          0.9,
          0.3,
        ),
      )
      dg.push(
        skin(
          at(cyl(0.011, 0.011, 0.07 + (i % 4) * 0.02, 8), x, y, -0.2 - (i % 4) * 0.02),
          i % 2 !== 0 ? GOLD : '#c5ccd2',
          0.9,
          0.3,
        ),
      )
      dg.push(skin(at(cyl(0.026, 0.02, 0.03, 12), x, y, -0.15), '#aab1b8', 1, 0.25))
    }
    mesh(fuse(dg), main, disc)
    disc.position.set(...C)
    group.add(disc)
    add(at(cyl(0.05, 0.05, 0.1, 18), C[0], C[1], C[2] + 0.03), DARK, 0.8, 0.4)
    add(at(blk(0.7, 0.14, 0.05, 0.01), -0.7, C[1], C[2] + 0.12), CAST, 0, 0.5)
    add(
      at(
        lathe(
          [
            [0.345, 0],
            [0.345, 0.028],
            [0.3, 0.036],
            [0, 0.036],
          ],
          36,
        ),
        C[0],
        C[1],
        C[2] + 0.2,
      ),
      WHITE,
      0,
      0.4,
    )
    G.push(
      skin(
        at(
          lathe(
            [
              [0.34, -0.42],
              [0.34, 0.2],
            ],
            36,
          ),
          C[0],
          C[1],
          C[2],
        ),
        '#b8d6e0',
        0,
        0.08,
      ),
    )

    // ---- the chip conveyor: a belt up the right wall into a bin full of chips
    const [b0, b1]: [V3, V3] = [
      [0.82, -0.56, 0.76],
      [1.5, -0.56, 1.02],
    ]
    const bl = Math.hypot(b1[0] - b0[0], b1[2] - b0[2])
    const beltMap = canvas(
      64,
      64,
      (c) => {
        c.fillStyle = '#6a727a'
        c.fillRect(0, 0, 64, 64)
        c.fillStyle = '#c9d0d6'
        c.fillRect(0, 6, 64, 52)
        c.fillStyle = '#e6ebef'
        c.fillRect(0, 6, 64, 10)
        c.fillStyle = '#4e565e'
        c.fillRect(0, 0, 64, 5)
      },
      true,
    )
    const beltMat = stuff(u, { map: beltMap })
    const bg = lit(blk(bl, 0.2, 0.012, 0).translate(bl / 2, 0, 0), '#ffffff', 0.7, 0.45)
    const [bp, buv] = [bg.getAttribute('position'), bg.getAttribute('uv')]
    for (let i = 0; i < buv.count; i++) {
      buv.setXY(i, bp.getY(i) / 0.2 + 0.5, bp.getX(i) / 0.048)
    }
    const beltGroup = new Group()
    mesh(bg, beltMat, beltGroup)
    beltGroup.position.set(b0[0], b0[1], b0[2] + 0.006)
    beltGroup.rotation.y = -Math.atan2(b1[2] - b0[2], b1[0] - b0[0])
    group.add(beltGroup)
    for (const s of [-1, 1]) {
      add(
        rod([b0[0], b0[1] + s * 0.11, b0[2] + 0.03], [b1[0], b1[1] + s * 0.11, b1[2] + 0.03], 0.016),
        '#9fa7ae',
        0.9,
        0.3,
      )
    }
    add(rod([b0[0] + 0.1, b0[1], b0[2] - 0.02], [b0[0] + 0.1, b0[1], Z0], 0.025), DARK, 0.5, 0.5)
    add(rod([b1[0] - 0.12, b1[1], b1[2] - 0.02], [b1[0] - 0.12, b1[1], Z0], 0.025), DARK, 0.5, 0.5)
    add(at(ball(0.05, 10), b1[0] + 0.02, b1[1], b1[2] + 0.02), '#9fa7ae', 0.9, 0.3)
    // bin: orange sheet steel, a heap of silver and gold chips
    const BX = 1.6
    add(at(blk(0.5, 0.46, 0.42, 0.01), BX, -0.56, 0.085), '#c9582b', 0, 0.45)
    add(at(blk(0.52, 0.48, 0.03, 0.008), BX, -0.56, 0.5), '#a8481f', 0, 0.45)
    add(at(blk(0.36, 0.3, 0.02, 0), BX, -0.56, 0.53), '#3a3d42', 0.3, 0.6)
    for (let i = 0; i < 46; i++) {
      const [a, r] = [h.rng.next() * 6.283, Math.sqrt(h.rng.next()) * 0.17]
      add(
        at(
          ring(0.018 + h.rng.next() * 0.012, 0.005, 8, 4),
          BX + Math.cos(a) * r,
          -0.56 + Math.sin(a) * r * 0.8,
          0.55 + h.rng.next() * 0.03 * (1 - r / 0.2),
          h.rng.next() * 6,
          h.rng.next() * 3,
          h.rng.next() * 3,
        ),
        h.rng.next() < 0.3 ? GOLD : '#cfd5da',
        1,
        0.3,
      )
    }
    yield

    // ---- life round it: bench, lamp post, plaque, flower beds
    const wood = '#a7733f'
    for (let i = 0; i < 4; i++) {
      add(at(blk(1.15, 0.065, 0.025, 0.006), 0, 1.84 + i * 0.07, 0.135), wood, 0, 0.6)
    }
    for (let i = 0; i < 3; i++) {
      add(at(blk(1.15, 0.022, 0.07, 0.005), 0, 2.1, 0.23 + i * 0.085), wood, 0, 0.6)
    }
    for (const x of [-0.5, 0.5]) {
      add(at(blk(0.04, 0.4, 0.14, 0.008), x, 1.97, 0.045), GRAPH, 0.4, 0.5)
      add(at(blk(0.04, 0.03, 0.38, 0.008), x, 2.1, 0.045), GRAPH, 0.4, 0.5)
    }
    const LP: V3 = [-1.52, 1.42, 0]
    add(at(cyl(0.035, 0.022, 1.28, 12), LP[0], LP[1], 0.05), GRAPH, 0.4, 0.5)
    add(at(cyl(0.06, 0.06, 0.05, 14), LP[0], LP[1], 0.05), GRAPH, 0.4, 0.5)
    add(
      at(
        lathe(
          [
            [0.07, 0],
            [0.09, 0.02],
            [0.1, 0.16],
            [0.07, 0.2],
            [0, 0.21],
          ],
          14,
        ),
        LP[0],
        LP[1],
        1.3,
      ),
      '#ffe2ae',
      0,
      0.3,
      1.2,
    )
    add(
      at(
        lathe(
          [
            [0.115, 0],
            [0.04, 0.07],
            [0, 0.075],
          ],
          14,
        ),
        LP[0],
        LP[1],
        1.5,
      ),
      GRAPH,
      0.4,
      0.5,
    )
    add(at(ring(0.1, 0.008, 18, 6), LP[0], LP[1], 1.3), GRAPH, 0.4, 0.5)
    for (const [fx, fy] of [
      [-1.56, 0.95],
      [1.68, 1.36],
    ] satisfies Array<[number, number]>) {
      add(
        at(
          lathe(
            [
              [0, 0],
              [0.4, 0],
              [0.4, 0.16],
              [0.36, 0.17],
              [0.36, 0.1],
              [0, 0.1],
            ],
            28,
          ),
          fx,
          fy,
          0.04,
        ),
        '#a39c8e',
        0,
        0.8,
      )
      add(
        at(
          lathe(
            [
              [0, 0.1],
              [0.36, 0.1],
              [0.36, 0.13],
              [0, 0.13],
            ],
            20,
          ),
          fx,
          fy,
          0.04,
        ),
        '#3a2a20',
        0,
        0.95,
      )
      const tones = ['#e04a5a', '#f2c230', '#f4eee2', '#8d5bd1', '#f08a3a']
      for (let i = 0; i < 54; i++) {
        const [a, r] = [h.rng.next() * 6.283, Math.sqrt(h.rng.next()) * 0.32]
        const [x, y] = [fx + Math.cos(a) * r, fy + Math.sin(a) * r]
        add(at(ball(0.05, 7), x, y, 0.19 + 0.04 * (1 - r / 0.32) + h.rng.next() * 0.03), '#4e8f3e', 0, 0.9)
        add(
          at(ball(0.026, 6), x, y, 0.24 + 0.04 * (1 - r / 0.32) + h.rng.next() * 0.03),
          tones[i % tones.length]!,
          0,
          0.8,
        )
      }
    }
    // a brass plaque on a stone lectern
    const sign = printed(u, 0.62, 0.3, 620, (c, w, hh) => {
      c.fillStyle = '#b5893a'
      c.fillRect(0, 0, w, hh)
      const g = c.createLinearGradient(0, 0, w, hh)
      g.addColorStop(0, 'rgba(255,240,190,.45)')
      g.addColorStop(0.5, 'rgba(255,240,190,0)')
      g.addColorStop(1, 'rgba(70,40,0,.35)')
      c.fillStyle = g
      c.fillRect(0, 0, w, hh)
      c.strokeStyle = '#5a3d0e'
      c.lineWidth = 4
      c.strokeRect(10, 10, w - 20, hh - 20)
      c.fillStyle = '#3a2606'
      c.textAlign = 'center'
      c.font = 'bold 50px Georgia, serif'
      c.fillText("WORLD'S SMALLEST", w / 2, 78)
      c.fillText('MACHINING CENTER', w / 2, 132)
      c.font = 'italic 34px Georgia, serif'
      c.fillText('(at this scale: largest)', w / 2, 190)
      c.font = '26px Georgia, serif'
      c.fillText('Tolerance: plus or minus one townsperson', w / 2, 240)
    })
    const [lx, ly] = [0.1, 1.5]
    add(at(blk(0.7, 0.32, 0.26, 0.012, 0.02), lx, ly, 0.045), '#8d8f8c', 0, 0.8)
    add(at(blk(0.7, 0.05, 0.36, 0.01).translate(0, 0, -0.18), lx, ly, 0.445, 0, 0.5), '#7a7c79', 0, 0.8)
    sign.mesh.position.set(lx, ly + 0.03 * Math.cos(0.5), 0.445 + 0.03 * Math.sin(0.5))
    sign.mesh.rotation.x = 0.5
    group.add(sign.mesh)

    for (const g of floods(
      [
        [1.5, 0.8],
        [-1.5, 0.8],
        [1.5, -0.8],
        [-1.5, -0.8],
      ],
      0.045,
    )) {
      S.push(g)
    }
    mesh(fuse(S), main, group)
    mesh(fuse(G), glass, group, false)
    const home = people(h, spot, [
      { x: -0.35, y: 1.18, z: 0.045, to: [0, 0.2], does: 'talk', who: 'she' },
      { x: 0.2, y: 1.0, z: 0.045, to: [0, 0.2], does: 'stand' },
      { x: 0.62, y: 1.1, z: 0.045, to: [0, 0.2], does: 'cheer' },
      { x: -0.85, y: 1.3, z: 0.045, to: [0, 0.2], does: 'phone' },
      { x: -0.22, y: 1.97, z: 0.005, to: [-0.22, 0.3], does: 'sit' },
      { x: 0.28, y: 1.97, z: 0.005, to: [0.28, 0.3], does: 'sit', who: 'she' },
    ])

    // ---- every frame
    let clock = 3
    let turns = 0
    let seen = -1
    let state = 'Ready'
    const [a_, b_, d_] = [new Vector3(), new Vector3(), new Vector3()]
    const flo = spot.at(0, 0, 0.35)
    const mid = spot.at(0, 0, 1.4)
    const lampIn = spot.at(0, 0.15, 1.9)
    const lampPost = spot.at(LP[0], LP[1], 1.35)
    const draw = (c: CanvasRenderingContext2D, s: number) => {
      c.fillStyle = '#071318'
      c.fillRect(0, 0, 400, 250)
      c.fillStyle = '#10333c'
      c.fillRect(0, 0, 400, 30)
      c.fillStyle = '#7fe3d0'
      c.font = 'bold 20px monospace'
      c.fillText('TP-5 VMC   AUTO', 10, 22)
      c.fillStyle = state === 'Cutting' ? '#3be08a' : '#ffb21f'
      c.fillText(state.toUpperCase(), 255, 22)
      const px = ((-table.position.x + 0.01) * 1000).toFixed(1).padStart(8)
      const py = (-saddle.position.y * 1000).toFixed(1).padStart(8)
      const pz = ((head.position.z - NOSE_CUT) * 1000 - 12).toFixed(1).padStart(8)
      c.font = '20px monospace'
      ;['X', 'Y', 'Z'].forEach((l, i) => {
        c.fillStyle = '#6aa9b8'
        c.fillText(l, 12, 62 + i * 28)
        c.fillStyle = '#e8fff8'
        c.fillText([px, py, pz][i]!, 36, 62 + i * 28)
      })
      const code = [
        'O0042 (POCKET 3 PASS)',
        'G90 G54 G17',
        'T5 M6',
        'S9000 M3',
        'G0 X-.0 Y-.0',
        'G1 Z-3. F800',
        'G1 X30. F2400',
        'G3 X32. Y2. R2.',
        'G1 Y18.',
        'G1 X-30.',
        'M5 M30',
      ]
      c.font = '15px monospace'
      const line = Math.min(code.length - 1, Math.floor(s * 7) + 3)
      code.forEach((l, i) => {
        c.fillStyle = i === line ? '#fff6a0' : '#4f8a90'
        c.fillText(l, 12, 150 + (i - line) * 17 + 20)
      })
      c.fillStyle = '#4f8a90'
      c.fillText('FEED 2400   SPINDLE 9000', 12, 240)
      // the path, with a dot where the tool is
      const [ox, oy, k] = [310, 135, 280]
      c.strokeStyle = '#2f6f78'
      c.lineWidth = 1.5
      c.beginPath()
      PATH.forEach((p, i) =>
        i !== 0 ? c.lineTo(ox + p[0] * k, oy - p[1] * k) : c.moveTo(ox + p[0] * k, oy - p[1] * k),
      )
      c.stroke()
      const here = Math.min(PATH.length - 1, Math.floor(s * (PATH.length - 1)))
      c.strokeStyle = '#ffd24a'
      c.beginPath()
      for (let i = 0; i <= here; i++) {
        if (i !== 0) {
          c.lineTo(ox + PATH[i]![0] * k, oy - PATH[i]![1] * k)
        } else {
          c.moveTo(ox + PATH[0]![0] * k, oy - PATH[0]![1] * k)
        }
      }
      c.stroke()
      c.fillStyle = '#fff'
      c.beginPath()
      c.arc(ox + PATH[here]![0] * k, oy - PATH[here]![1] * k, 4, 0, 6.3)
      c.fill()
    }
    repaint(screen.map, (c) => draw(c, 0))

    return {
      see: { target: mid.clone(), turn: spot.front, distance: 6.2, up: 0.42 },
      update(dt, time, eye) {
        home.tick(h.hour)
        const far = eye.distanceTo(mid)
        if (far > 90) {
          return true
        }
        if (far < 60) {
          h.lamp(flo.x, flo.y, flo.z, '#ffbf70', 1.05 * h.night, 5.5 * spot.k)
        }
        const night = h.night
        const prev = clock
        const t = (clock = (clock + dt) % CYCLE)
        if (t < prev) {
          turns++
        }
        // ---- what the machine is doing at this moment
        let [tx, ty] = HOME
        let nose = NOSE_UP
        let on = 0
        let [lg, la, lr] = [0, 0, 0]
        let s = 0
        let belt = 0
        let hot = false
        const [ex, ey] = [-PATH[PATH.length - 1]![0] + 0.01, -PATH[PATH.length - 1]![1]]
        const [sx, sy] = [-PATH[0]![0] + 0.01, -PATH[0]![1]]
        state = 'Ready'
        if (t < 1.4) {
          const q = ease(t / 1.4)
          tx = HOME[0] + (sx - HOME[0]) * q
          ty = HOME[1] + (sy - HOME[1]) * q
          la = 1
          state = 'Rapid'
        } else if (t < 2.6) {
          tx = sx
          ty = sy
          nose = NOSE_UP + (NOSE_CUT - NOSE_UP) * ease((t - 1.4) / 1.2)
          on = 1
          lg = 1
          state = 'Plunge'
        } else if (t < 20.6) {
          const u1 = (t - 2.6) / 18
          s = u1
          const d = s * LENGTH
          let i = 1
          while (i < CUM.length - 1 && CUM[i]! < d) {
            i++
          }
          const q = (d - CUM[i - 1]!) / Math.max(1e-6, CUM[i]! - CUM[i - 1]!)
          tx = -(PATH[i - 1]![0] + (PATH[i]![0] - PATH[i - 1]![0]) * q) + 0.01
          ty = -(PATH[i - 1]![1] + (PATH[i]![1] - PATH[i - 1]![1]) * q)
          nose = NOSE_CUT
          on = 1
          lg = 1
          belt = 1
          hot = true
          state = 'Cutting'
        } else if (t < 21.8) {
          s = 1
          tx = ex
          ty = ey
          nose = NOSE_CUT + (NOSE_UP - NOSE_CUT) * ease((t - 20.6) / 1.2)
          on = 1 - ease((t - 21) / 0.8)
          lr = Math.sin(t * 9) > -0.2 ? 1 : 0
          belt = 1
          state = 'Done'
        } else if (t < 25.6) {
          s = 1
          const q = ease((t - 21.8) / 1.3)
          tx = ex + (HOME[0] - ex) * q
          ty = ey + (HOME[1] - ey) * q
          la = 1
          belt = t < 23.5 ? 1 : 0
          state = 'Tool change'
        }
        // ---- move it
        saddle.position.y = ty
        table.position.x = tx
        head.position.z = nose
        spin.rotation.z -= dt * on * 11
        cut.geometry.setDrawRange(0, (t < 2.6 ? 0 : t < 20.6 ? Math.floor(s * (PATH.length - 1)) : PATH.length - 1) * 6)
        groove.opacity = t < 21.8 ? 1 : 1 - ease((t - 21.8) / 1.2)
        cut.visible = t > 2.6 && t < 23.1
        disc.rotation.z = (turns + ease((t - 23.4) / 1.8)) * (Math.PI / 6)
        beltMap.offset.y -= dt * belt * 0.9
        lamps[0]!.pulse.value = lg !== 0 ? 1 : 0.07
        lamps[1]!.pulse.value = la !== 0 ? 0.55 + 0.45 * Math.sin(time * 7) : 0.07
        lamps[2]!.pulse.value = lr !== 0 ? 1 : 0.07
        if (far < 45 && Math.floor(time * 4) !== seen) {
          seen = Math.floor(time * 4)
          repaint(screen.map, (c) => draw(c, s))
        }
        // ---- life in the air: coolant, chips, a few sparks when it bites
        if (dt > 0 && far < 60) {
          const tip = spot.at(0, 0, nose - 0.43, a_)
          if (hot || (t < 2.6 && t > 2.3)) {
            for (const n of noz) {
              const o = spot.at(n.end[0], n.end[1], nose + n.end[2], b_)
              const d = d_
                .copy(tip)
                .sub(o)
                .multiplyScalar(11)
                .add(spot.dir(0, 0, 0.18))
              h.motes.burst('coolant', o.x, o.y, o.z, dt * 80, { v: [d.x, d.y, d.z], size: 1.1, wide: 0.18 })
            }
          }
          if (hot) {
            h.motes.burst('curl', tip.x, tip.y, tip.z + 0.03 * spot.k, dt * 16, {
              size: 0.5,
              wide: 0.3,
              v: [0, 0, 0.8],
            })
          }
          if (t > 2.45 && t < 2.65) {
            h.motes.burst('spark', tip.x, tip.y, tip.z, dt * 60, { size: 0.8, wide: 0.12 })
          }
          if (belt !== 0) {
            const e = spot.at(b1[0] + 0.03, b1[1], b1[2], b_)
            h.motes.burst('curl', e.x, e.y, e.z, dt * 9, { size: 0.42, wide: 0.1, v: [0.3 * spot.k, 0, -0.2] })
            h.motes.burst('chip', e.x, e.y, e.z - 0.05 * spot.k, dt * 3, { size: 0.5, wide: 0.1 })
          }
        }
        // ---- light: the work light inside at night, and the lamp post
        if (far < 70) {
          h.lamp(lampIn.x, lampIn.y, lampIn.z, '#fff0d8', 0.95 * night, 5 * spot.k)
          h.lamp(lampPost.x, lampPost.y, lampPost.z, '#ffd49a', 0.8 * night, 4 * spot.k)
        }
        return true
      },
      pick: (ray, wall) =>
        near(ray, wall, mid, 1.5 * spot.k, {
          icon: 'gear',
          tone: 'steel',
          title: 'Machining Center, Public',
          sub: "World's smallest (at this scale: largest)",
          text: 'Cuts the same pocket every 27 seconds and has never asked for a raise. Visitors are asked not to touch the part. They touch the part.',
          live: () => state,
        }),
      end: () => {
        main.dispose()
        glass.dispose()
        groove.dispose()
        beltMat.dispose()
        beltMap.dispose()
        sign.material.dispose()
        sign.map.dispose()
        screen.material.dispose()
        screen.map.dispose()
        for (const l of lamps) {
          l.m.dispose()
        }
        home()
      },
    }
  },
}
