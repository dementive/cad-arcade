/*
 * The streets as ground: one clean sheet of asphalt, one ring of pavement round every block, and only the paint that
 * a street like this would have.
 */
import { must } from '../../../core/must'
import type { Mayor } from '../plan/build'
import { type P2, signedArea } from './grid'
import { CIRCLE, CROSSING, curve, armAt, armDir, beside, type Mapper, WAIT } from './mapper'
import { heightOn, lineSample } from './roads'
import { LOOK } from '../biomes/soil'
import { BLOCKS, GREENS, lamp } from '../render/kit'
import { type Arm, HEAD, lineOf, PAVED, ROAD, type SEdge, type SNode, WIDTH } from './streetplan'
import { TAU } from '../sim/geom'
export interface Face {
  /** The kerb, and the back of the pavement. Anticlockwise round a block, clockwise round the whole town. */
  kerb: Array<P2>
  line: Array<P2>
  arms: Array<Arm>
  outer: boolean
}

/** Every block of a piece of town, by walking round it with the block on the left. */
export const facesOf = (map: Mapper, region: number): Array<Face> => {
  const { net } = map
  const seen = new Set<Arm>()
  const out: Array<Face> = []
  const where = new Map<Arm, SNode>()
  for (const n of net.nodes) {
    for (const a of n.arms) {
      where.set(a, n)
    }
  }
  const other = (a: Arm) => map.ends(a.e)[a.out ? 1 : 0]
  const corner = (n: SNode, b: Arm, c: Arm, line: boolean): Array<P2> => {
    const wide = (a: Arm) => (line ? lineOf(a.e.cls) : WIDTH[a.e.cls].half)
    const [hb, hc] = [wide(b), wide(c)]
    if (n.kind === 'mouth') {
      return [armAt(b, 0, -hb), armAt(b, 0, hb)]
    }
    if (n.kind === 'head') {
      const lane = b.e.cls === 'lane'
      const rad = lane ? hb + 0.25 : HEAD + (line ? WIDTH[b.e.cls].pave : 0)
      const back = Math.atan2(armDir(b, 0.2)[1], armDir(b, 0.2)[0])
      const from = lane ? 0.9 : Math.asin(Math.min(1, hb / rad)) + (line ? 0.18 : 0.42)
      const ring = Array.from({ length: 29 }, (_, i): P2 => {
        const g = back - from - ((TAU - 2 * from) * i) / 28
        return [n.x + Math.cos(g) * rad, n.y + Math.sin(g) * rad]
      })
      const t = Math.max(b.t, 0.6)
      const d = armDir(b, t)
      const tan = (g: number): P2 => [Math.sin(g), -Math.cos(g)]
      return [
        ...curve(armAt(b, t, -hb), [-d[0], -d[1]], ring[0]!, tan(back - from)),
        ...ring.slice(1),
        ...curve(ring[28]!, tan(back + from), armAt(b, t, hb), d).slice(1),
      ]
    }
    if (n.kind === 'round') {
      const rad = CIRCLE.kerb + (line ? 0.55 : 0)
      const [gb, gc] = [Math.asin(Math.min(0.9, hb / rad)) + 0.22, Math.asin(Math.min(0.9, hc / rad)) + 0.22]
      const open = (((b.angle - c.angle) % TAU) + TAU) % TAU !== 0 ? (((b.angle - c.angle) % TAU) + TAU) % TAU : TAU
      // Two streets close together share one bit of kerb between them.
      const s = Math.max(0, open - gb - gc)
      const g0 = s !== 0 ? b.angle - gb : b.angle - (open * gb) / (gb + gc)
      const m = Math.max(2, Math.ceil((s * rad) / 0.25))
      const ring = Array.from({ length: m + 1 }, (_, i): P2 => {
        const g = g0 - (s * i) / m
        return [n.x + Math.cos(g) * rad, n.y + Math.sin(g) * rad]
      })
      const [db, dc] = [armDir(b, b.t), armDir(c, c.t)]
      const tan = (g: number): P2 => [Math.sin(g), -Math.cos(g)]
      return [
        ...curve(armAt(b, b.t, -hb), [-db[0], -db[1]], ring[0]!, tan(g0)),
        ...ring.slice(1),
        ...curve(ring[m]!, tan(g0 - s), armAt(c, c.t, hc), dc).slice(1),
      ]
    }
    let [tb, tc] = [b.t, c.t]
    if (line) {
      // The gardens come closer to the corner than the kerb does.
      const turn = b === c ? TAU : (b.angle - c.angle + TAU) % TAU !== 0 ? (b.angle - c.angle + TAU) % TAU : TAU
      if (turn < 2.7) {
        const [co, si] = [Math.cos(turn), Math.sin(turn)]
        const back = 0.35 * Math.tan((Math.PI - turn) / 2)
        ;[tb, tc] = [(hc + hb * co) / si + back, (hb + hc * co) / si + back]
      }
    }
    const [db, dc] = [armDir(b, tb), armDir(c, tc)]
    return curve(armAt(b, tb, -hb), [-db[0], -db[1]], armAt(c, tc, hc), dc, 0.2)
  }
  const reach = (n: SNode, a: Arm, side: number, line: boolean) => {
    if (!line || n.kind !== 'junction') {
      return a.t
    }
    const i = n.arms.indexOf(a)
    const b = n.arms[(i + side + n.arms.length) % n.arms.length]!
    const turn =
      b === a
        ? TAU
        : side > 0
          ? (b.angle - a.angle + TAU) % TAU !== 0
            ? (b.angle - a.angle + TAU) % TAU
            : TAU
          : (a.angle - b.angle + TAU) % TAU !== 0
            ? (a.angle - b.angle + TAU) % TAU
            : TAU
    if (turn >= 2.7) {
      return a.t
    }
    return (lineOf(b.e.cls) + lineOf(a.e.cls) * Math.cos(turn)) / Math.sin(turn) + 0.35 * Math.tan((Math.PI - turn) / 2)
  }
  for (const n of net.nodes) {
    for (const start of n.arms) {
      if (seen.has(start) || start.e.tunnel || start.e.region !== region) {
        continue
      }
      const kerb: Array<P2> = []
      const line: Array<P2> = []
      const arms: Array<Arm> = []
      let a = start
      do {
        seen.add(a)
        arms.push(a)
        const b = other(a)
        const at = must(where.get(b))
        const len = a.e.len
        const span = a.e.bridge
        if (span) {
          // As far as the water, across, and back down the other side. The bridge is a thing of its own.
          const stop = a.out ? span[0] : len - span[1]
          const here = must(where.get(a))
          for (const [loop, wide] of [
            [kerb, false],
            [line, true],
          ] as const) {
            const w = wide ? lineOf(a.e.cls) : WIDTH[a.e.cls].half
            for (const side of [1, -1]) {
              const s0 = reach(here, a, side, wide)
              const m = Math.max(1, Math.ceil((stop - s0) / 0.4))
              for (let i = 1; i <= m; i++) {
                const q = side > 0 ? i : m + 1 - i
                loop.push(armAt(a, s0 + ((stop - s0) * q) / m, side * w))
              }
            }
          }
          const list = here.arms.filter((q) => !q.e.tunnel)
          const c = list[(list.indexOf(a) + list.length - 1) % list.length]!
          kerb.push(...corner(here, a, c, false))
          line.push(...corner(here, a, c, true))
          a = c
          continue
        }
        for (const [loop, wide] of [
          [kerb, false],
          [line, true],
        ] as const) {
          const [s0, s1] = [reach(must(where.get(a)), a, 1, wide), len - reach(at, b, -1, wide)]
          const m = Math.max(1, Math.ceil((s1 - s0) / 0.4))
          for (let i = 1; i < m; i++) {
            const s = s0 + ((s1 - s0) * i) / m
            loop.push(armAt(a, s, wide ? lineOf(a.e.cls) : map.kerb(a.e, a.out ? s : len - s)))
          }
        }
        const list = at.arms.filter((q) => !q.e.tunnel)
        const c = list[(list.indexOf(b) + list.length - 1) % list.length]!
        kerb.push(...corner(at, b, c, false))
        line.push(...corner(at, b, c, true))
        a = c
      } while (a !== start && arms.length < 4000)
      out.push({ kerb, line, arms, outer: signedArea(kerb) < 0 })
    }
  }
  return out
}

const WHITE: Array<number> = [0.03, 0, 0.7, 0]
const PAINT = '#e4e0d2'

/** Lay the streets of one region down. */
export const pave = (m: Mayor, map: Mapper, faces: Array<Face>, z: number, region: number) => {
  const { level, rng } = m
  const { plates, kit: k } = level
  /** Along the avenues: planted once it is settled which country each street is in. */
  const trees: Array<[number, number, number]> = []
  const mine = map.net.edges.filter((e) => e.region === region && !e.tunnel)
  const walk = mine.every((e) => e.cls === 'lane')
  const flip = (l: Array<P2>) => [...l].reverse()
  const outer = faces.filter((q) => q.outer)
  const inner = faces.filter((q) => !q.outer)
  plates.add(
    [...outer, ...inner].map((q) => flip(q.kerb)),
    z + (walk ? PAVED : ROAD),
    walk ? '#b9a488' : '#4f4d4b',
    0.02,
    0,
  )
  if (walk) {
    return () => {}
  }
  // A pavement is a ring: inside it is somebody's land.
  for (const q of inner) {
    plates.add([q.kerb, flip(q.line)], z + PAVED, '#c2bbad', 0.03, 0, '#8f897e')
  }
  for (const q of outer) {
    plates.add([flip(q.line), q.kerb], z + PAVED, '#c2bbad', 0.03, 0, '#8f897e')
  }

  const dash = (e: SEdge, s: number, side: number, len: number, wide: number) => {
    if (e.over?.gap && s > must(e.bridge, 'bridge')[0] - 0.4 && s < must(e.bridge, 'bridge')[1] + 0.4) {
      return
    }
    const [x, y] = beside(e, s, side)
    // Nobody paints lines on dirt.
    if (LOOK[m.level.biomes.at(x, y, z)].dirt) {
      return
    }
    lineSample(e.path, e.at, s, o)
    k.at(x, y, heightOn(e.zs, e.at, s) + ROAD + 0.004, Math.atan2(o.dy, o.dx), 0.5).put(
      'box',
      0,
      0,
      0,
      len,
      wide,
      0.005,
      PAINT,
      WHITE,
    )
  }
  const o = { x: 0, y: 0, dx: 0, dy: 0 }
  for (const e of mine) {
    const w = WIDTH[e.cls]
    const [a, b] = map.ends(e)
    const from = (n: number, arm: Arm) => {
      const at = map.net.nodes[n]!
      return at.kind === 'mouth' ? 0.2 : at.kind === 'head' ? arm.t + 0.4 : arm.t + 0.38 + WAIT + 0.25
    }
    const [s0, s1] = [from(e.a, a), e.len - from(e.b, b)]
    if (w.median !== 0) {
      // A green strip with trees, ending well before the crossings.
      const [m0, m1] = [s0 + 0.2, s1 - 0.2]
      if (m1 - m0 > 2 && !e.bridge) {
        const n = Math.ceil((m1 - m0) / 0.5)
        const side = (q: number) =>
          Array.from({ length: n + 1 }, (_, i) => beside(e, m0 + ((m1 - m0) * i) / n, q * (w.median - 0.06)))
        const cap = (s: number, d: number): Array<P2> => [
          beside(e, s + d * 0.12, 0.12 * -d),
          beside(e, s + d * 0.12, 0.12 * d),
        ]
        const [r, l] = [side(-1), flip(side(1))]
        const loop: Array<P2> = [...r, ...cap(m1, 1), ...l, ...cap(m0, -1)]
        plates.add([loop], z + PAVED, '#a9a69d', 0.03, 0)
        plates.strip(
          Array.from({ length: n + 1 }, (_, i) => beside(e, m0 + 0.2 + ((m1 - m0 - 0.4) * i) / n, 0)),
          z + PAVED + 0.016,
          w.median - 0.13,
          0,
          '#7f9f4c',
        )
        for (let s = m0 + 0.9; s < m1 - 0.6; s += 1.9) {
          const [x, y] = beside(e, s, 0)
          trees.push([x, y, z + PAVED])
        }
      } else {
        for (let s = s0; s < s1; s += 1.5) {
          dash(e, s + 0.3, 0, 0.7, 0.03)
        }
      }
    } else if (s1 - s0 > 1.6) {
      const n = Math.max(1, Math.floor((s1 - s0 + 0.9) / 1.5))
      const start = (s0 + s1 - (n * 1.5 - 0.9)) / 2
      for (let i = 0; i < n; i++) {
        dash(e, start + i * 1.5 + 0.3, 0, 0.6, 0.03)
      }
    }
  }
  // The green in the middle of a roundabout.
  for (const n of map.net.nodes) {
    if (n.kind === 'round' && n.region === region) {
      const ring = (r: number, d = 1) =>
        Array.from({ length: 40 }, (_, i): P2 => [
          n.x + Math.cos((d * i * TAU) / 40) * r,
          n.y + Math.sin((d * i * TAU) / 40) * r,
        ])
      plates.add([ring(CIRCLE.isle + 0.2)], z + ROAD + 0.014, '#b9b0a0', 0.014, 0)
      plates.add([ring(CIRCLE.isle)], z + PAVED + 0.02, '#a9a69d', 0.05, 0)
      plates.add([ring(CIRCLE.isle - 0.09)], z + PAVED + 0.04, '#7f9f4c', 0, 0)
      k.at(n.x, n.y, z + PAVED + 0.03, 0, 0.5)
      for (let i = 0; i < 12; i++) {
        k.put(
          'leaf',
          Math.cos((i * TAU) / 12) * 0.8,
          Math.sin((i * TAU) / 12) * 0.8,
          0,
          0.36,
          0.36,
          0.22,
          i % 2 !== 0 ? '#b8504a' : '#d2a348',
        )
      }
      k.put('tube', 0, 0, 0, 0.9, 0.9, 0.16, '#b9b0a0', BLOCKS)
        .put('tube', 0, 0, 0.16, 0.6, 0.6, 0.14, '#b9b0a0', BLOCKS)
        .put('cyl', 0, 0, 0.3, 0.16, 0.16, 1.3, '#c08a3e', [0.3, 0, 0.3, 0.9])
        .put('cone', 0, 0, 1.6, 0.17, 0.17, 0.2, '#c08a3e', [0.3, 0, 0.3, 0.9])
      k.put('tube', 0, 0, 0, 1.7, 1.7, 0.08, '#58733a', GREENS)
    }
  }
  // The road and the pavements over the bridges. The deck under them, and one that opens, is somebody else's: see `bridges/`.
  for (const e of mine) {
    if (e.bridge && !e.over?.gap) {
      const [s0, s1] = e.bridge
      const n = Math.max(4, Math.ceil((s1 - s0) / 0.45))
      const at = (i: number) => s0 + ((s1 - s0) * i) / n
      const pts = (off: number) => Array.from({ length: n + 1 }, (_, i) => beside(e, at(i), off))
      const zs = (i: number) => heightOn(e.zs, e.at, at(i))
      const [half, wide] = [WIDTH[e.cls].half, lineOf(e.cls)]
      // Every bridge here is a street's: a place of lanes alone has returned above.
      plates.strip(pts(0), (i) => zs(i) + ROAD, half, 0, '#4f4d4b')
      for (const side of [-1, 1]) {
        plates.strip(pts((side * (half + wide)) / 2), (i) => zs(i) + PAVED, (wide - half) / 2, 0.03, '#c2bbad')
      }
    }
  }
  return () => {
    for (const [x, y, z] of trees) {
      m.nursery.tree(x, y, z, rng.range(0.85, 1.05))
    }
  }
}

/** Stop lines and crossings, by how busy it is. Once everybody knows where the school is. */
export const marks = (m: Mayor, map: Mapper, region: number, z: number) => {
  const k = m.level.kit
  const mine = map.net.edges.filter((e) => e.region === region && !e.tunnel)
  const o = { x: 0, y: 0, dx: 0, dy: 0 }
  // Stop lines and crossings, by how busy it is.
  for (const c of map.crossings) {
    if (!mine.includes(c.e)) {
      continue
    }
    const n = map.net.nodes[c.node]!
    if (n.kind === 'mouth') {
      continue
    }
    const w = WIDTH[c.e.cls]
    const dir = c.e.a === c.node ? 1 : -1
    if (c.e.a === c.e.b) {
      continue
    }
    lineSample(c.e.path, c.e.at, c.s, o)
    const turn = Math.atan2(o.dy, o.dx)
    const [x, y] = beside(c.e, c.s, 0)
    k.at(x, y, z + ROAD + 0.004, turn, 0.5)
    if (c.kind === 'zebra') {
      const bars = Math.round((2 * w.half) / 0.2)
      for (let i = 0; i < bars; i += 2) {
        k.put('box', 0, (i + 0.5 - bars / 2) * ((2 * w.half) / bars) + 0.1, 0, CROSSING, 0.1, 0.005, PAINT, WHITE)
      }
      // Beacons.
      for (const s of [-1, 1]) {
        k.put('cyl', 0.34, s * (w.half + 0.12), 0.02, 0.03, 0.03, 0.42, '#e8e4d8').put(
          'ball',
          0.34,
          s * (w.half + 0.12),
          0.43,
          0.1,
          0.1,
          0.1,
          '#ffae3b',
          lamp(5, 0.5),
        )
      }
    } else if (c.kind === 'signals') {
      for (const s of [-1, 1]) {
        for (let i = 0; i < Math.round((2 * w.half) / 0.2); i++) {
          k.put('box', (s * CROSSING) / 2, (i + 0.5) * 0.2 - w.half, 0, 0.03, 0.1, 0.005, PAINT, WHITE)
        }
      }
    }
    const j = map.junctionOf.get(c.node)
    const control = j === undefined ? 'open' : map.level(j)
    const major = c.e.cls === 'avenue' || c.e.cls === 'collector'
    // A line across the lane that arrives, on its own half.
    const [half, median] = [w.half, w.median]
    const side = dir > 0 ? 1 : -1
    if (control === 'signals' || c.kind === 'zebra') {
      k.put(
        'box',
        dir * WAIT,
        side * (median + (half - median) / 2),
        0,
        0.07,
        half - median - 0.06,
        0.005,
        PAINT,
        WHITE,
      )
    } else if ((control === 'give-way' && !major) || control === 'roundabout') {
      for (let i = 0; i < 4; i++) {
        k.put(
          'box',
          dir * WAIT,
          side * (median + ((i + 0.5) * (half - median)) / 4),
          0,
          0.07,
          0.09,
          0.005,
          PAINT,
          WHITE,
        )
      }
    }
  }
}
