/*
 * Rice terraces. A slope is cut into bands, each as wide as the slope lets it be, so they follow the curve of whatever is below: round the end of a shaft, along a chamfer, about a hill. Every band
 * is level, held up by a bank on its lower side, and little banks across make fields of it. A field is under water and mirrors the sky, or green, or ripe; the ones that ripen together lie together.
 */
import { or } from '../../../core/must'
import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, ShapeUtils, Vector2 } from 'three'
import { smooth } from '../biomes/relief'
import { noise } from '../biomes/soil'
import type { Mayor } from '../plan/build'
import { contours, edt, type P2, type Plateau, resample, signedArea, smoothLoop } from '../streets/grid'
import type { GroundUniforms } from './ground'
import type { Uniforms } from '../render/shaders'
import type { Sheet } from './land'
import type { Steps } from '../plan/pace'
import { NOISE, relight } from '../render/shade'
/** Ground that slopes: how high it is by the cell (NaN: none), which cells are free, and where the first of them is in the field. `foot`: what a bank at the edge of it stands on. */
export interface Slope {
  w: number
  h: number
  bx: number
  by: number
  z: Float32Array
  free: Uint8Array
  foot: (x: number, y: number) => number
}
/** A field of rice: a flat piece of ground, five times one above the other. */
export interface Crops {
  pos: Array<number>
  /** How far up the plants that is, how ripe they are, how thick they stand, and which way the rows run. */ grown: Array<number>
  index: Array<number>
}

/** How wide a band wants to be, how high the steps between two may be, and how long a field gets. */
const [WIDE, LOW, HIGH, LONG] = [3.3, 0.3, 1.7, 7.5]
/** Too steep for anything level. */
const STEEP = 0.98
/** From the brink of a terrace to the path along it, and to the fields. */
const [PATH, FIELD] = [0.13, 0.34]

/** Lays them out. Which cells they took, or null where there was no room for any. */
export function* paddies(m: Mayor, s: Slope): Steps<Uint8Array | null> {
  const { f, level, rng } = m
  const { biomes, land } = level
  const { w, h, bx, by } = s
  const { c } = f
  const rice = biomes.zones.findIndex((z) => z.biome === 'rice')
  if (rice < 0) {
    return null
  }
  const [px, py] = [(i: number) => f.px(i + bx), (j: number) => f.py(j + by)]
  // ---- where: in the country of rice, and not in its groves
  const free = new Uint8Array(w * h)
  let any = 0
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const n = i + w * j
      if ((s.free[n] ?? 0) === 0 || Number.isNaN(s.z[n])) {
        continue
      }
      const [x, y] = [px(i), py(j)]
      if (
        noise(x * 0.085 + m.luck, y * 0.085 + 3) * 0.75 + noise(x * 0.24, y * 0.24 + m.luck) * 0.25 > 0.73 ||
        biomes.shares(x, y, s.z[n]!)[rice]! < 0.62
      ) {
        continue
      }
      free[n] = 1
      any++
    }
  }
  if (any * c * c < 12) {
    return null
  }
  yield
  // ---- the slope without the corners of its facets
  let z: Float32Array = s.z.slice()
  for (let pass = 0; pass < 3; pass++) {
    for (const [d, len] of [
      [1, w],
      [w, h],
    ] as const) {
      const next = z.slice()
      for (let n = 0; n < z.length; n++) {
        if (Number.isNaN(z[n])) {
          continue
        }
        const q = d === 1 ? n % w : Math.floor(n / w)
        let [sum, many] = [0, 0]
        for (let e = -3; e <= 3; e++) {
          if (q + e >= 0 && q + e < len) {
            const v = z[n + e * d]!
            if (!Number.isNaN(v) && Math.abs(v - z[n]!) < 0.9) {
              sum += v
              many++
            }
          }
        }
        next[n] = sum / many
      }
      z = next
      yield
    }
  }
  const lean = new Float32Array(w * h)
  const slope = (n: number, d: number) => {
    const [a, b] = [z[n + 2 * d]!, z[n - 2 * d]!]
    return !Number.isNaN(a) && !Number.isNaN(b)
      ? (a - b) / (4 * c)
      : !Number.isNaN(a)
        ? (a - z[n]!) / (2 * c)
        : !Number.isNaN(b)
          ? (z[n]! - b) / (2 * c)
          : 0
  }
  for (let j = 2; j < h - 2; j++) {
    for (let i = 2; i < w - 2; i++) {
      const n = i + w * j
      if ((free[n] ?? 0) !== 0) {
        lean[n] = Math.hypot(slope(n, 1), slope(n, w))
        if (lean[n] > STEEP) {
          free[n] = 0
        }
      }
    }
  }
  for (let n = 0; n < free.length; n++) {
    const i = n % w
    const j = (n - i) / w
    if (i < 2 || j < 2 || i >= w - 2 || j >= h - 2) {
      free[n] = 0
    }
  }
  const inside = edt(free, w, h)
  yield
  // ---- one piece of ground after the other, from the top down
  const taken = new Uint8Array(w * h)
  const seen = new Uint8Array(w * h)
  const sheet: Sheet = { pos: [], nor: [], mix: [], index: [], low: Infinity }
  const { crops } = land
  const all: Array<{ loops: Array<Array<P2>>; z: number }> = []
  const tops: Array<{ loop: Array<P2>; top: number }> = []
  const wet: Array<Array<Array<P2>>> = []
  for (let first = 0; first < free.length; first++) {
    if ((free[first] ?? 0) === 0 || (seen[first] ?? 0) !== 0) {
      continue
    }
    const cells = [first]
    seen[first] = 1
    for (let i_cells = 0; i_cells < cells.length; i_cells++) {
      const n = cells[i_cells]!
      for (const q of [n - 1, n + 1, n - w, n + w]) {
        if ((free[q] ?? 0) !== 0 && (seen[q] ?? 0) === 0 && Math.abs(z[q]! - z[n]!) < 0.5) {
          seen[q] = 1
          cells.push(q)
        }
      }
    }
    if (cells.length * c * c < 26) {
      continue
    }
    yield
    cells.sort((a, b) => z[b]! - z[a]!)
    // Where one band ends and the next begins.
    const steps = [z[cells[0]!]! + 0.02]
    for (let i = 0; i < cells.length;) {
      let [sum, many] = [0, 0]
      const top = steps[steps.length - 1]!
      for (let q = i; q < cells.length && (z[cells[q]!]! > top - 0.5 || many < 40); q++) {
        sum += lean[cells[q]!]!
        many++
      }
      const to = top - Math.min(HIGH, Math.max(LOW, (sum / many) * WIDE))
      steps.push(to)
      while (i < cells.length && z[cells[i]!]! >= to) {
        i++
      }
    }
    for (let b = 0; b + 1 < steps.length; b++) {
      const [high, low] = [steps[b]!, steps[b + 1]!]
      const last = b + 2 === steps.length
      const band = cells.filter((n) => z[n]! < high && z[n]! >= low)
      if (band.length * c * c < 4) {
        continue
      }
      yield
      const top = high + 0.1
      const around = (list: Array<number>): Pick<Plateau, 'x0' | 'y0' | 'x1' | 'y1'> => {
        let [i0, i1, j0, j1] = [w, 0, h, 0]
        for (const n of list) {
          const i = n % w
          const j = (n - i) / w
          i0 = Math.min(i0, i)
          i1 = Math.max(i1, i)
          j0 = Math.min(j0, j)
          j1 = Math.max(j1, j)
        }
        return { x0: i0 + bx - 2, x1: i1 + bx + 2, y0: j0 + by - 2, y1: j1 + by + 2 }
      }
      /** How far it is from here to whatever ends the band: the next step up or down, or the ground nobody cut. */
      const room = (n: number) => {
        const [i, j] = [(n % f.nx) - bx, Math.floor(n / f.nx) - by]
        const q = i + w * j
        if (i < 1 || j < 1 || i >= w - 1 || j >= h - 1 || Number.isNaN(z[q])) {
          return -1
        }
        const steep = Math.max(lean[q]!, 0.06)
        const v = Math.min(inside[q]! * c - 0.3, (high - z[q]!) / steep)
        return Math.max(-1, last ? v : Math.min(v, (z[q]! - low) / steep))
      }
      const lines = contours(f, room, b !== 0 ? 0.09 : 0.02, around(band))
        .filter((l) => l.length > 9 && Math.abs(signedArea(l)) > 0.8)
        .map((l) => smoothLoop(resample(l, 0.3, true), 2))
      yield
      // Fields along it: every cell to the nearest of some places a good way apart.
      const spots: Array<P2> = []
      for (let t = 0; t < band.length; t += 5) {
        const n = band[Math.floor(rng.next() * band.length)]!
        const at: P2 = [px(n % w), py(Math.floor(n / w))]
        if (spots.every((q) => Math.hypot(q[0] - at[0], q[1] - at[1]) > LONG)) {
          spots.push(at)
        }
      }
      const lists: Array<Array<number>> = spots.map(() => [])
      for (const n of band) {
        const [x, y] = [px(n % w), py(Math.floor(n / w))]
        let [best, d] = [0, Infinity]
        spots.forEach((q, i) => {
          const e = (q[0] - x) ** 2 + (q[1] - y) ** 2
          if (e < d) {
            d = e
            best = i
          }
        })
        lists[best]!.push(n)
      }
      const plots: Array<{ loops: Array<Array<P2>>; at: P2 }> = []
      for (const [id, spot] of spots.entries()) {
        if (lists[id]!.length * c * c < 1.5) {
          continue
        }
        yield
        const near = spots.filter((q) => q !== spot && Math.hypot(q[0] - spot[0], q[1] - spot[1]) < LONG * 3.4)
        const own = (n: number) => {
          let v = room(n) - FIELD
          const [x, y] = [f.px(n % f.nx), f.py(Math.floor(n / f.nx))]
          const mine = (x - spot[0]) ** 2 + (y - spot[1]) ** 2
          for (const o of near) {
            v = Math.min(
              v,
              ((o[0] - x) ** 2 + (o[1] - y) ** 2 - mine) / (2 * Math.hypot(o[0] - spot[0], o[1] - spot[1])) - 0.13,
            )
          }
          return Math.max(-1, v)
        }
        const mine = contours(f, own, 0, around(lists[id]!))
          .filter((l) => l.length > 7 && Math.abs(signedArea(l)) > 0.5)
          .map((l) => smoothLoop(resample(l, 0.26, true), 1))
        for (const l of mine) {
          if (signedArea(l) > 0.7) {
            plots.push({ loops: [l, ...mine.filter((q) => signedArea(q) < 0 && within(q[0]!, l))], at: spot })
          }
        }
      }
      for (const outer of lines.filter((l) => signedArea(l) > 6)) {
        const mine = plots.filter((q) => within(q.loops[0]![0]!, outer))
        // A terrace with nothing on it is a step in the grass.
        if (mine.length === 0) {
          continue
        }
        yield
        const loops = [outer, ...lines.filter((l) => signedArea(l) < 0 && within(l[0]!, outer))]
        const rim = bank(sheet, loops, top, s.foot)
        cover(sheet, [...rim, ...mine.flatMap((q) => q.loops)], top + 0.09, 0)
        for (const {
          loops,
          at: [x, y],
        } of mine) {
          // What is ripe together lies together; a third of it is only water.
          const luck = noise(x / 17 + 31, y / 17 + m.luck)
          const state = luck < 0.52 ? 'water' : luck < 0.68 ? 'green' : 'ripe'
          const deep = state === 'ripe' ? 0.05 : 0.16
          const { water, floor } = edge(sheet, loops, top, deep)
          cover(sheet, floor, top - deep, 1)
          if (state === 'water') {
            all.push({ loops: water, z: top })
          }
          if (state !== 'water' || rng.chance(0.4)) {
            sow(
              crops,
              water,
              top - (state === 'ripe' ? 0.05 : 0.02),
              state === 'ripe' ? 1 : state === 'green' ? 0.35 + 0.3 * rng.next() : 0,
              state === 'water' ? 0.34 : 1,
              rng.range(0, 3.1),
            )
          }
          if (state === 'water') {
            wet.push(loops)
          }
        }
        tops.push({ loop: outer, top })
      }
      for (const n of band) {
        const q = (n % w) + bx + f.nx * (Math.floor(n / w) + by)
        const at: P2 = [px(n % w), py(Math.floor(n / w))]
        if (room(q) < 0.05 || !tops.some((t) => within(at, t.loop))) {
          continue
        }
        taken[n] = 1
        land.top[q] = top
        if (wet.some(([l]) => l !== undefined && within(at, l))) {
          m.wet[q] = 1
        }
      }
      tops.length = wet.length = 0
    }
  }
  if (sheet.index.length !== 0) {
    land.sheets.push(sheet)
  }
  // Of one height, one water: the fields of a band do not know of each other.
  const heights = new Map<number, Array<Array<P2>>>()
  for (const q of all) {
    heights.set(q.z, [...(heights.get(q.z) ?? []), ...q.loops])
  }
  for (const [z_, loops] of heights) {
    level.moats.push({ loops, z: z_, shallow: true })
  }
  // Banks are wider than the line they are drawn along.
  const out = taken.slice()
  for (let n = w; n < out.length - w; n++) {
    if (
      (out[n] ?? 0) === 0 &&
      ((taken[n - 1] ?? 0) !== 0 || (taken[n + 1] ?? 0) !== 0 || (taken[n - w] ?? 0) !== 0 || (taken[n + w] ?? 0) !== 0)
    ) {
      out[n] = 1
    }
  }
  return sheet.index.length !== 0 ? out : null
}

const within = ([x, y]: P2, loop: Array<P2>) => {
  let on = false
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [[ax, ay], [bx, by]] = [loop[i]!, loop[j]!]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
      on = !on
    }
  }
  return on
}

/** A strip along a line, out of points that are each so far to the inside of it, so high, and so wet. Loops run round what is theirs on their left. `turf`: how it counts as a bank. */
const strip = (
  s: Sheet,
  l: Array<P2>,
  line: (i: number, at: (d: number) => P2) => Array<[number, number, number]>,
  turf: (z: number, line: Array<[number, number, number]>) => number,
) => {
  const n = l.length
  const to = l.map((_, i): P2 => {
    const [a, b] = [l[(i + n - 1) % n]!, l[(i + 1) % n]!]
    const d = or(Math.hypot(b[0] - a[0], b[1] - a[1]), 1)
    return [-(b[1] - a[1]) / d, (b[0] - a[0]) / d]
  })
  const at = (i: number, d: number): P2 => [l[i]![0] + to[i]![0] * d, l[i]![1] + to[i]![1] * d]
  const start = s.pos.length / 3
  let many = 0
  for (let i = 0; i < n; i++) {
    const rows = line(i, (d) => at(i, d))
    many = rows.length
    rows.forEach(([d, v, wet], k) => {
      const [p, q] = [rows[Math.max(0, k - 1)]!, rows[Math.min(many - 1, k + 1)]!]
      const [u, e] = [q[0] - p[0], q[1] - p[1]]
      const long = or(Math.hypot(u, e), 1)
      s.pos.push(...at(i, d), v)
      s.nor.push((-e / long) * to[i]![0], (-e / long) * to[i]![1], u / long)
      s.mix.push(wet, 0, 0, turf(v, rows))
    })
  }
  for (let i = 0; i < n; i++) {
    for (let k = 0; k + 1 < many; k++) {
      const [own, next] = [start + i * many + k, start + ((i + 1) % n) * many + k]
      s.index.push(own, next, next + 1, own, next + 1, own + 1)
    }
  }
  return (d: number) => l.map((_, i) => at(i, d))
}
/** The bank that holds a terrace up: from its foot on the slope to the path along the top. */
const bank = (s: Sheet, loops: Array<Array<P2>>, z: number, foot: (x: number, y: number) => number) =>
  loops.map((l) => {
    const n = l.length
    const to = strip(
      { pos: [], nor: [], mix: [], index: [], low: 0 },
      l,
      () => [[0, 0, 0]],
      () => 0,
    )
    // At the edge of the part it is a wall, and stands on the last bit of ground there is.
    const here = l.map(([x, y]) => {
      const g = foot(x, y)
      return !Number.isNaN(g) ? g : z - 0.6
    })
    let spread: Array<number> = to(-0.8).map(([x, y], i) => {
      const g = foot(x, y)
      return g > here[i]! - 1.2 ? 1 : 0
    })
    let down = to(-0.36).map(([x, y], i) => {
      const g = foot(x, y)
      return Math.min(z + 0.04, Math.max(z - 2.6, g > here[i]! - 0.6 ? g : here[i]!))
    })
    // Smoothed along the way, or a bank on rough ground has teeth.
    for (let pass = 0; pass < 3; pass++) {
      for (const list of ['down', 'spread'] as const) {
        const was = list === 'down' ? down : spread
        const next = was.map((v, i) => Math.min(v, (was[(i + n - 1) % n]! + 2 * v + was[(i + 1) % n]!) / 4))
        if (list === 'down') {
          down = next
        } else {
          spread = next
        }
      }
    }
    return strip(
      s,
      l,
      (i) => {
        const drop = Math.max(0, z - down[i]!)
        const wide = drop * spread[i]!
        return [
          [-0.03 - 0.07 * spread[i]! - 0.34 * wide, down[i]! - 0.08, 0],
          [-0.03 - 0.02 * spread[i]! - 0.12 * wide, z - 0.42 * drop, 0],
          [-0.02, z + 0.02, 0],
          [0.04, z + 0.075, 0],
          [PATH, z + 0.09, 0],
        ]
      },
      (v, rows) => 2 + Math.max(0, v - rows[0]![1]),
    )(PATH)
  })
/** From the path down into a field, `deep` below its water. */
const edge = (s: Sheet, loops: Array<Array<P2>>, z: number, deep: number) => {
  const water: Array<Array<P2>> = []
  const floor: Array<Array<P2>> = []
  for (const l of loops) {
    const to = strip(
      s,
      l,
      () => [
        [0, z + 0.09, 0],
        [0.05, z + 0.075, 0.15],
        [0.12, z - 0.01, 0.85],
        [0.24, z - deep, 1],
      ],
      () => 0,
    )
    water.push(to(0.115))
    floor.push(to(0.24))
  }
  return { water, floor }
}
const flat = (loops: Array<Array<P2>>) =>
  ShapeUtils.triangulateShape(
    loops[0]!.map((p) => new Vector2(...p)),
    loops.slice(1).map((l) => l.map((p) => new Vector2(...p))),
  )
/** A level piece of ground: the path between the fields, or the mud at the bottom of one. */
const cover = (s: Sheet, loops: Array<Array<P2>>, z: number, wet: number) => {
  const start = s.pos.length / 3
  for (const [x, y] of loops.flat()) {
    s.pos.push(x, y, z)
    s.nor.push(0, 0, 1)
    s.mix.push(wet, 0, 0, 0)
  }
  for (const t of flat(loops)) {
    for (const i of t) {
      s.index.push(start + i)
    }
  }
}
const LAYERS = 6
/** Rice on it. */
const sow = (s: Crops, loops: Array<Array<P2>>, z: number, ripe: number, thick: number, way: number) => {
  const high = 0.09 + 0.15 * smooth(0, 0.6, ripe)
  const faces = flat(loops)
  for (let k = 1; k <= LAYERS; k++) {
    const start = s.pos.length / 3
    for (const [x, y] of loops.flat()) {
      s.pos.push(x, y, z + (high * k) / LAYERS)
      s.grown.push(k / LAYERS, ripe, thick, way)
    }
    for (const t of faces) {
      for (const i of t) {
        s.index.push(start + i)
      }
    }
  }
}

/** All the rice there is. Plants of leaves, cut across six times: from above and from the side that is a field with rows in it, and from far off it is a color that the wind goes over. */
export const cropMesh = (crops: Crops, u: Uniforms, glow: GroundUniforms) => {
  const g = new BufferGeometry()
  const n = crops.pos.length / 3
  g.setAttribute('position', new BufferAttribute(new Float32Array(crops.pos), 3))
  g.setAttribute(
    'normal',
    new BufferAttribute(
      Float32Array.from({ length: n * 3 }, (_, i) => (i % 3 === 2 ? 1 : 0)),
      3,
    ),
  )
  g.setAttribute('aGrown', new BufferAttribute(new Float32Array(crops.grown), 4))
  g.setIndex(crops.index)
  const m = new MeshStandardMaterial({ roughness: 0.82 })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aGrown; varying vec4 vGrown; varying vec3 vL;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvL = transformed; vGrown = aGrown;')
    s.fragmentShader = s.fragmentShader
      .replace(
        'void main() {',
        `varying vec4 vGrown; varying vec3 vL; uniform float uTime, uSnow;
        ${NOISE}
        void main() {`,
      )
      .replace(
        '#include <color_fragment>',
        `
        float up = vGrown.x, ripe = vGrown.y, thick = vGrown.z;
        float px = max(length(fwidth(vL.xy)), .0005), seen = 1. - smoothstep(.035, .11, px);
        // Gusts go over it, and the tips go with them.
        vec2 p = vL.xy; float gust = vn(p * .34 - vec2(uTime * .5, uTime * .22));
        p -= vec2(.09, .04) * (gust - .3) * up * up + vec2(.016) * sin(uTime * 3.1 + p.x * 4. + p.y * 3.) * up;
        float c = cos(vGrown.w), s_ = sin(vGrown.w); vec2 q = mat2(c, -s_, s_, c) * p * vec2(5.6);
        vec2 id = floor(q), r = fract(q) - .5 - (vec2(h21(id), h21(id + 19.)) - .5) * .26;
        float some = h21(id + 7.), a = atan(r.y, r.x) + some * 6.28, d = length(r) * (.86 + .4 * h21(id + 3.));
        // A tuft: narrow at the foot, open at the top, and nine leaves to it.
        float open = mix(.13, .5, smoothstep(0., .8, up)), leaf = abs(fract(a * 1.432) - .5) * 2., slim = mix(.1, .62, smoothstep(.1, 1., up * (d / open)));
        float on = smoothstep(open + .02, open - .03, d) * smoothstep(slim - .12, slim + .12, leaf + (1. - smoothstep(.0, .16, d)) * .7);
        if (thick < .9) on *= step(some, .82);
        // From far off a thin one is water, and a thick one is all leaves. On the way there it closes up, or thins out, a dot at a time.
        float all = thick > .9 ? 1. : 0.;
        if (mix(all, on, seen) < mix(cityDoor(gl_FragCoord.xy), .5, smoothstep(.94, 1., seen))) discard;
        vec3 young = vec3(.36, .56, .09), green = vec3(.17, .36, .05), gold = vec3(.6, .4, .1);
        vec3 col = mix(mix(young, green, smoothstep(0., .4, ripe)), gold, smoothstep(.55, .95, ripe + (some - .5) * .2 + (vn(vL.xy * .8) - .5) * .25));
        // Dark down between the leaves; the heads of ripe rice are paler than its straw.
        float light = mix(.72 + .1 * (vn(q * .9) - .5), mix(.34, 1.12, up) * (.86 + .3 * h21(id + 11.)), seen);
        col = mix(col, vec3(.74, .55, .2), seen * step(.8, up) * smoothstep(.6, .95, ripe) * step(.45, h21(floor(q * 3.))));
        diffuseColor.rgb = mix(col * light * (.86 + .3 * gust), vec3(.82, .87, .94), clamp(uSnow * 1.4 - .3, 0., .9) * up);`,
      )
    relight(s, { ...u, ...glow }, 'vec4(transformed, 1.)')
  }
  m.customProgramCacheKey = () => 'rice'
  const mesh = new Mesh(g, m)
  mesh.receiveShadow = true
  mesh.name = 'rice'
  return mesh
}
