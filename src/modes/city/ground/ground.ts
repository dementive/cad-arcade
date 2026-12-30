/** The flat plates of streets, pavements and lawns, and the material they are drawn with. */
import { or } from '../../../core/must'
import type { Steps } from '../plan/pace'
import {
  type Data3DTexture,
  type Vector3,
  BufferAttribute,
  BufferGeometry,
  Color,
  type ColorRepresentation,
  MeshStandardMaterial,
  ShapeUtils,
  Vector2,
} from 'three'
import { type P2, resample, signedArea, simplify, smoothLoop } from '../streets/grid'
import type { Uniforms } from '../render/shaders'
import { NOISE, relight } from '../render/shade'
import { SOIL, type SoilUniforms } from '../biomes/soil'
import { inside } from './skylight'
export { glowMap } from './skylight'

/** What a plate is made of, read off its colour, and the colour it really gets. */
const KNOWN: Record<string, [number, string]> = {
  // Asphalt wherever it lies, for flyovers, car parks and races; the streets are what they are made of there.
  '#56534f': [9, '#46474a'],
  '#bdb5a7': [2, '#aaa69d'],
  '#7f9c50': [3, '#6d8a40'],
  '#cdbb9c': [4, '#bfae8f'],
  '#a08763': [5, '#94795a'],
  '#a9a69d': [6, '#a5a39d'],
  '#8d8272': [7, '#857c70'],
  '#b3aa9a': [6, '#aba69b'],
  '#d6c49a': [8, '#d8c79f'],
  '#b9b0a0': [4, '#b5ad9f'],
  // The planner's own: what each kind of block is laid out with.
  '#4f4d4b': [1, '#46474a'],
  '#c2bbad': [2, '#aaa69d'],
  '#7f9f4c': [3, '#66823f'],
  '#d2c19f': [4, '#bfae8f'],
  '#8dab58': [3, '#728a48'],
  '#5f8140': [3, '#4c6a34'],
  '#94a656': [3, '#83914c'],
  '#aaa291': [10, '#a39c8e'],
  '#d9d0bd': [4, '#beb5a4'],
  '#8e8a82': [6, '#858079'],
  '#b9a488': [4, '#ab9a82'],
  '#b9a489': [11, '#ab9a82'],
  '#aaa396': [6, '#a5a094'],
  '#d2c4a6': [4, '#bdb097'],
  '#93a860': [3, '#7a8f4a'],
  '#a3925c': [5, '#8f8052'],
  '#e0cf9f': [8, '#d8c79f'],
  '#dccb9f': [8, '#d0c096'],
  '#b3aca0': [6, '#aba69b'],
}
const made = (color: ColorRepresentation): [number, Color] => {
  const known = typeof color === 'string' ? KNOWN[color.toLowerCase()] : undefined
  if (known) {
    return [known[0], new Color(known[1])]
  }
  const c = new Color(color)
  const { h, s, l } = c.getHSL({ h: 0, s: 0, l: 0 }, 'srgb')
  return [
    h > 0.17 && h < 0.45 && s > 0.16
      ? 3
      : l < 0.42 && s < 0.16
        ? 1
        : s > 0.3 && l > 0.68
          ? 8
          : s > 0.22
            ? 5
            : l > 0.6
              ? 2
              : 6,
    c,
  ]
}
/** Collects flat plates (with optional edges down) into one vertex-coloured mesh. */
export class Plates {
  pos: Array<number> = []
  nor: Array<number> = []
  col: Array<number> = []
  kind: Array<number> = []
  /** The ends of the strips that were asked to say so: where a ribbon stops, to be told from where the next one starts. */
  ribbons: Array<{ tag: string; at: P2; out: P2; r: P2; l: P2 }> = []
  /** Contour loops to a plate at height `z`, with walls `drop` down. `tidy` smooths off the grid's stairs. */
  add(
    loops: Array<Array<P2>>,
    z: number,
    color: ColorRepresentation,
    drop = 0,
    tidy = 2,
    sideColor?: ColorRepresentation,
  ) {
    const [kind, c] = made(color)
    const sc = new Color(sideColor ?? c)
    const from = this.pos.length
    const clean = loops
      .filter((l) => l.length > (tidy !== 0 ? 5 : 2))
      .map((l) => simplify(tidy !== 0 ? smoothLoop(resample(l, 0.25, true), tidy) : l, 0.012))
      .filter((l) => l.length > 2)
    const outers = clean.filter((l) => signedArea(l) > 0.08)
    const holes = clean.filter((l) => signedArea(l) < -0.04)
    for (const outer of outers) {
      const area = signedArea(outer)
      const mine = holes.filter(
        (h) =>
          -signedArea(h) < area &&
          inside(h[0]!, outer) &&
          !outers.some(
            (o) => o !== outer && signedArea(o) < area && inside(h[0]!, o) && signedArea(o) > -signedArea(h),
          ),
      )
      const v = (l: Array<P2>) => l.map(([x, y]) => new Vector2(x, y))
      const all = [outer, ...mine].flat()
      for (const triangle of ShapeUtils.triangulateShape(v(outer), mine.map(v))) {
        for (const i of triangle) {
          this.pos.push(all[i]![0], all[i]![1], z)
          this.nor.push(0, 0, 1)
          this.col.push(c.r, c.g, c.b)
        }
      }
      if (drop !== 0) {
        for (const l of [outer, ...mine]) {
          for (let i = 0; i < l.length; i++) {
            const [ax, ay] = l[i]!
            const [bx, by] = l[(i + 1) % l.length]!
            const len = or(Math.hypot(bx - ax, by - ay), 1)
            // Ground that is as thin as a carpet is lit like its top all the way down, or its edge would be a dark line.
            const n = drop <= 0.1 && (kind === 3 || kind > 9) ? [0, 0, 1] : [(by - ay) / len, -(bx - ax) / len, 0]
            this.pos.push(ax, ay, z - drop, bx, by, z - drop, bx, by, z, ax, ay, z - drop, bx, by, z, ax, ay, z)
            for (let k = 0; k < 6; k++) {
              this.nor.push(...n)
              this.col.push(sc.r, sc.g, sc.b)
            }
          }
        }
      }
      while (this.kind.length < this.pos.length / 3) {
        this.kind.push(kind)
      }
      if (drop !== 0 && (kind === 2 || kind === 6) && this.pos.length > from) {
        for (const l of [outer, ...mine]) {
          this.kerb(l, z)
        }
      }
    }
  }
  /** A kerbstone just inside the edge of a pavement. */
  private kerb(l: Array<P2>, z: number) {
    const n = l.length
    const inner = l.map(([x, y], i): P2 => {
      const [a, b] = [l[(i + n - 1) % n]!, l[(i + 1) % n]!]
      const d = or(Math.hypot(b[0] - a[0], b[1] - a[1]), 1)
      return [x - ((b[1] - a[1]) / d) * 0.062, y + ((b[0] - a[0]) / d) * 0.062]
    })
    const k = 0.42
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [l[i]!, l[(i + 1) % n]!, inner[(i + 1) % n]!, inner[i]!]
      for (const [x, y] of [a, b, c, a, c, d]) {
        this.pos.push(x, y, z + 0.007)
        this.nor.push(0, 0, 1)
        this.col.push(k * 1.02, k, k * 0.95)
        this.kind.push(6)
      }
    }
  }
  /** A strip along a path, e.g. an elevated road deck, `half` wide each side and `thick` deep. */
  strip(
    path: Array<P2>,
    z: number | ((i: number) => number),
    half: number,
    thick: number,
    color: ColorRepresentation,
    closed = false,
    o: { from?: P2 | undefined; to?: P2 | undefined; tag?: string } = {},
  ) {
    const [kind, c] = made(color)
    const n = path.length
    const at = (i: number) => {
      const a = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)]!
      const b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]!
      const l = or(Math.hypot(b[0] - a[0], b[1] - a[1]), 1)
      let nx = (b[1] - a[1]) / l
      let ny = -(b[0] - a[0]) / l
      let half_ = half
      // A joint with the next ribbon: both cut along the same line, which bisects the bend, so that nothing is left open.
      const t = !closed && i === 0 ? o.from : !closed && i === n - 1 ? o.to : undefined
      if (t) {
        const c = nx * t[1] - ny * t[0]
        half_ = half / Math.max(0.4, c)
        ;[nx, ny] = [t[1], -t[0]]
      }
      const h = typeof z === 'number' ? z : z(i)
      const [x, y] = path[i]!
      return { r: [x + nx * half_, y + ny * half_, h], l: [x - nx * half_, y - ny * half_, h], n: [nx, ny] }
    }
    const quad = (p: Array<Array<number>>, normal: Array<number>) => {
      for (const i of [0, 1, 2, 0, 2, 3]) {
        this.pos.push(...p[i]!)
        this.nor.push(...normal)
        this.col.push(c.r, c.g, c.b)
        this.kind.push(kind)
      }
    }
    const down = (p: Array<number>) => [p[0]!, p[1]!, p[2]! - thick]
    if (o.tag && !closed && n > 1) {
      for (const [i, j] of [
        [0, 1],
        [n - 1, n - 2],
      ] as const) {
        const e = at(i)
        this.ribbons.push({
          tag: o.tag,
          at: path[i]!,
          out: [path[j]![0] - path[i]![0], path[j]![1] - path[i]![1]],
          r: [e.r[0]!, e.r[1]!],
          l: [e.l[0]!, e.l[1]!],
        })
      }
    }
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const p = at(i)
      const q = at((i + 1) % n)
      quad([p.r, q.r, q.l, p.l], [0, 0, 1])
      quad([down(p.r), down(q.r), q.r, p.r], [p.n[0]!, p.n[1]!, 0])
      quad([p.l, q.l, down(q.l), down(p.l)], [-p.n[0]!, -p.n[1]!, 0])
      if (thick > 0.05) {
        quad([down(p.l), down(q.l), down(q.r), down(p.r)], [0, 0, -1])
      }
    }
  }
  *geometry(): Steps<BufferGeometry> {
    const n = this.pos.length / 3
    while (this.kind.length < n) {
      this.kind.push(0)
    }
    // Corners that are the same are worked out once. Compared by the thousandth, in one long table.
    const all = new Int32Array(n * 10)
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        all[i * 10 + k] = Math.round(this.pos[i * 3 + k]! * 1000)
        all[i * 10 + 3 + k] = Math.round(this.nor[i * 3 + k]! * 1000)
        all[i * 10 + 6 + k] = Math.round(this.col[i * 3 + k]! * 1000)
      }
      all[i * 10 + 9] = Math.round(this.kind[i]! * 1000)
      if (i % 9000 === 0) {
        yield
      }
    }
    let size = 1024
    while (size < n * 2) {
      size *= 2
    }
    const table = new Int32Array(size).fill(-1)
    const index = new Uint32Array(n)
    const kept: Array<number> = []
    for (let i = 0; i < n; i++) {
      let h = 17
      for (let k = 0; k < 10; k++) {
        h = Math.imul(h ^ all[i * 10 + k]!, 0x9e3779b1) ^ (h >>> 15)
      }
      for (let at = (h ^ (h >>> 13)) & (size - 1); ; at = (at + 1) & (size - 1)) {
        const o = table[at]!
        if (o < 0) {
          table[at] = kept.length
          index[i] = kept.length
          kept.push(i)
          break
        }
        let same = true
        for (let k = 0; k < 10 && same; k++) {
          same = all[kept[o]! * 10 + k] === all[i * 10 + k]
        }
        if (same) {
          index[i] = o
          break
        }
      }
      if (i % 9000 === 0) {
        yield
      }
    }
    const g = new BufferGeometry()
    for (const [name, from, wide] of [
      ['position', this.pos, 3],
      ['normal', this.nor, 3],
      ['color', this.col, 3],
      ['aKind', this.kind, 1],
    ] as const) {
      const a = new Float32Array(kept.length * wide)
      kept.forEach((i, j) => {
        for (let k = 0; k < wide; k++) {
          a[j * wide + k] = from[i * wide + k]!
        }
      })
      g.setAttribute(name, new BufferAttribute(a, wide))
      yield
    }
    g.setIndex(new BufferAttribute(index, 1))
    return g
  }
}
/** Milled and bored aluminium. The marks fade to a clean average with distance; the passes stay. */
const METAL = /* glsl */ `
  int what = int(vFace.z + .001), tool = what % 4; bool foot = (what & 4) > 0, cove = (what & 8) > 0, sky = (what & 16) > 0, whole = (what & 32) > 0, tight = (what & 64) > 0, narrow = (what & 128) > 0; float luck = fract(vFace.z) / .9;
  float fu = vFace.x, fv = vFace.y, tall = vFace.w;
  // Which way the marks run, in space.
  vec3 gN = normalize(vLN), dpx = dFdx(vL), dpy = dFdy(vL), r1 = cross(dpy, gN), r2 = cross(gN, dpx);
  vec3 gv = normalize((dFdx(fv) * r1 + dFdy(fv) * r2) * sign(dot(dpx, r1)) + 1e-6);
  vec3 gu = cross(gv, gN);
  float n1 = 1. - smoothstep(.04, .2, px), n2 = 1. - smoothstep(.25, 1.2, px);
  float tone = 0., line = 0.;
  if (tool == 0) {
    // Overlapping passes of a face mill: arcs, lane by lane, every other one the other way.
    float wide = mix(15., 24., luck), lane = floor(fv / wide), way = mod(lane, 2.) * 2. - 1.;
    float m = fv - (lane + .5) * wide, r = wide * .62;
    float bend = sqrt(max(r * r - m * m, .5)), arc = fu * way + bend + h21(vec2(lane, 3.)) * 40.;
    float a = vn(vec2(arc * 6., lane * 9.)), b = vn(vec2(arc * 1.1, lane * 5.));
    vec2 d = normalize(vec2(way, -m / bend));
    tilt = (gu * d.x + gv * d.y) * ((vn(vec2(arc * 6. + .5, lane * 9.)) - a) * .24 * n1 + (vn(vec2(arc * 1.1 + .4, lane * 5.)) - b) * .06 * n2);
    tone = (h21(vec2(lane, luck * 90.)) - .5) * .09 + (b - .5) * .1 * n2 + (a - .5) * .1 * n1;
    line = 1. - smoothstep(.04, .1 + px, wide * .5 - abs(m));
    cityTan = normalize(gu * -d.y + gv * d.x);
  } else if (tool == 1) {
    // The side of an end mill, one step down after another.
    float step_ = mix(7., 12.5, luck), k = (tall - fv) / step_, band = floor(k), f = fract(k);
    float a = vn(vec2(fu * 5., band * 7.)), b = vn(vec2(fu * .5, band * 3. + luck * 50.));
    // The cutter leans away a little towards the end of its flutes.
    tilt = gu * (vn(vec2(fu * 5. + .5, band * 7.)) - a) * .2 * n1 + gv * ((f - .5) * .045 + (h21(vec2(band, luck * 70.)) - .5) * .05);
    tone = (h21(vec2(band, luck * 31.)) - .5) * .085 + (b - .5) * .07 + (a - .5) * .1 * n1;
    line = 1. - smoothstep(.05, .12 + px, min(f, 1. - f) * step_);
    cityTan = gu;
  } else {
    // A boring bar or a lathe tool: fine rings, some deeper than others, that go on from one face of a wall to the next.
    // Rings show from nearby. Over a whole shaft they would be stripes.
    float slant = (vL.x + vL.y) * .01, calm = mix(.22, 1., 1. - smoothstep(.05, .16, px));
    float a = vn(vec2(fv * 6. + slant, luck * 9.)), b = vn(vec2(fv * .7, luck * 40.));
    tilt = gv * ((vn(vec2(fv * 6. + .5 + slant, luck * 9.)) - a) * .3 * n1 + (vn(vec2(fv * .7 + .4, luck * 40.)) - b) * .1 * calm);
    tone = (b - .5) * .12 * calm + (a - .5) * .12 * n1;
    cityTan = gu;
  }
  // Handling: soft clouds where it was wiped.
  float worn = vn(fl * .045 + luck * 60.) * .6 + vn(fl * .13 + luck * 20.) * .4;
  diffuseColor.rgb *= .93 + tone + (luck - .45) * .08 + (worn - .5) * .13;
  diffuseColor.rgb *= 1. - .22 * line * (1. - smoothstep(.2, 1.1, px));
  float drift = 0.;
  if (tool > 0) {
    // The edge that somebody broke with a file, and the dust at the foot of the wall.
    float top = tall - fv;
    diffuseColor.rgb *= 1. + .16 * (1. - smoothstep(.1, .16 + px, top)) * step(3., tall) * (1. - smoothstep(.3, 1., px));
    if (gN.z > -.2) diffuseColor.rgb *= 1. - .22 * exp(-fv / 1.6) * (1. - vFree);
    // Whatever lies on the ground has been blown against it: sand, snow, moss.
    if (foot && gN.z > -.2 && fv < 3. && vFree < .99) {
      // Of the ground at its foot, however high up this is.
      soilSet = 0.; vec2 at = vL.xy + vLN.xy * .9; drift = (1. - soilAt(at, 4.).a) * smoothstep(.0, .3, 1. - vFree) * exp(-max(0., fv - .1) / (.14 + .4 * vn(vec2(fl.x * .5, 3.)))) * .9;
      diffuseColor.rgb = mix(diffuseColor.rgb, soilAt(at, 0.).rgb * (soilAt(at, 1.).a > .5 ? .95 : .62), drift);
    }
  }
  // Dirt does not shine.
  cRough = mix(.34 + .12 * worn + .1 * tone, .92, drift); cMetal = .88 * (1. - drift);
  if (sky && gN.z > .3) {
    // Up a round corner lies what lies on the ground before it, and over a round edge what lies behind it: grass while one could stand there, then what a slope is made of, then clean metal
    // along one soft line that goes round the shape. A face that is all of one thing has no such line.
    soilSet = cove ? 0. : -1.;
    float big = tight && !whole ? 0. : 1.;
    // Round a tight edge the corners of the mesh lie anyhow, and a sharp line would jump from one to the next: so there it is a fringe.
    float at = gN.z + (vn3(vL * .11) - .5) * .09 * big + (vn3(vL * .45 + 9.) - .5) * mix(.12, .035, big) + (vn3(vL * 1.9) - .5) * .16 * (1. - big), end = mix(.78, .5, big), soft = mix(.17, .028, big);
    float lies = whole ? 1. : smoothstep(end - soft, end + soft, at);
    if (lies > .01) {
      soilLean = smoothstep(.98, .9, gN.z); soilThin = narrow ? 1. : 0.; Soil g = soil(vL.xy, px, 0.); lean(g, whole ? vec3(gN.xy, max(gN.z, .84)) : gN, px, big);
      diffuseColor.rgb = mix(diffuseColor.rgb, g.col, lies); tilt = mix(tilt, g.tilt, lies); cRough = mix(cRough, g.rough, lies); cMetal = mix(cMetal, g.metal, lies);
    }
  }
  cityFree = vFree;
`
const PAVED = /* glsl */ `
  int kind = int(vKind + .5);
  vec3 col = diffuseColor.rgb;
  // Down the side of something the pattern follows the side.
  bool side = abs(vLN.z) < .5;
  if (side) fl = vec2(dot(vL.xy, normalize(vec2(-vLN.y, vLN.x) + 1e-5)), vL.z);
  float blotch = vn(fl * .45 + 3.), mid = vn(fl * 2.7);
  vec4 near = grainFine(fl), wide = grainWide(fl); vec2 wfl = fwidth(fl);
  // How much of this is the middle of town, where everything has the color it was laid in. Out in the country it is made of what they have there.
  float town = kind == 9 ? 1. : soilAt(vL.xy, 4.).a;
  // What lies under everything: paving in town, plain ground anywhere else.
  if (kind > 9) kind = town < .5 ? 3 : kind == 10 ? 2 : 4;
  skyKind = float(kind);
  if (kind == 2 || kind == 4 || kind == 6) col *= mix(soilAt(vL.xy, 3.).rgb / vec3(.402, .381, .337), vec3(1.), town);
  if (kind == 1 || kind == 9) {
    col = mix(soilAt(vL.xy, 2.).rgb * (.9 + .2 * mid), col, town);
    col *= .84 + .3 * blotch + .12 * (mid - .5);
    // Cracks and grit.
    float crack = abs(vn(fl * 1.35 + 11.) - .5) + abs(vn(fl * 6. + 4.) - .5) * .06;
    col *= 1. - .4 * (1. - smoothstep(.003, .012 + px * 1.4, crack)) * min(1., .014 / (px * 1.4 + .001)) * smoothstep(.4, .5, blotch);
    // Stones in the tar, and stains, and where wheels have been.
    col *= 1. + near.a * .75 + near.r * .2 + wide.r * .4 + wide.b * .2; tilt = vec3(near.a, near.r, 0.) * .12;
    cRough = .84;
  } else if (kind == 2) {
    vec2 c = fl / .23, fc = wfl / .23, id = floor(c); float cells = 1. - smoothstep(.25, .8, max(fc.x, fc.y));
    col *= vec3(.8, .775, .74) * (.94 + .12 * blotch);
    col *= 1. + cells * (h21(id) - .5) * .2;
    col *= 1. - .34 * joints(c, vec2(.05), fc);
    col *= 1. + near.r * .28 + near.a * .12 + wide.r * .42 + wide.b * .15;
  } else if (kind == 3) {
    // Terraces stand on dry stone walls. Everything else is as thin as a carpet and has no side worth a pattern.
    if (side && col.r > col.g * 1.15) {
      vec2 c = fl / vec2(.36, .19); c.y += (vn(vec2(fl.x * .8, 2.)) - .5) * .5; float row = floor(c.y); c.x += h21(vec2(row, 5.)) * 7. + (vn(vec2(c.x * .9, row)) - .5) * .7;
      vec2 id = vec2(floor(c.x), row), f = min(fract(c), 1. - fract(c)) * vec2(.36, .19);
      float near = 1. - smoothstep(.03, .11, px);
      col = soilAt(vL.xy, 4.).rgb * (.72 + .22 * blotch) * (1. + near * ((h21(id) - .5) * .5 + (mid - .5) * .2)) * (1. - near * .62 * (1. - smoothstep(.006, .03 + px, min(f.x, f.y))));
      tilt = vec3((h21(id + 3.) - .5) * .2, 0., (h21(id + 9.) - .5) * .2) * near;
    } else { Soil g = soil(vL.xy, px, 0.); col = g.col; tilt = g.tilt; cRough = g.rough; cMetal = g.metal; }
  } else if (kind == 4) {
    vec2 c = fl / vec2(.105, .075), fc = wfl / vec2(.105, .075); c.x += .5 * mod(floor(c.y), 2.); vec2 id = floor(c); float cells = 1. - smoothstep(.25, .8, max(fc.x, fc.y));
    col *= .9 + .18 * blotch;
    col *= 1. + cells * (h21(id) - .5) * .34;
    col *= 1. - .48 * joints(c, vec2(.085, .12), fc);
    col *= 1. + near.r * .35 + near.a * .2 + wide.r * .5 + wide.a * .2;
  } else if (kind == 5) {
    col = mix(soilAt(vL.xy, 1.).rgb, col, max(town, .3));
    col *= .72 + .3 * blotch + .3 * mid; col *= 1. + near.a * .8 + near.r * .4 + wide.r * .7 + wide.a * .4; tilt = vec3(near.a, near.r, 0.) * .4;
    cRough = .97;
  } else if (kind == 6) {
    col *= .9 + .14 * blotch + .06 * mid;
    col *= 1. - .3 * joints(fl / 1.7, vec2(.008), wfl / 1.7);
    col *= 1. + near.r * .22 + near.a * .14 + wide.r * .34;
  } else if (kind == 7) {
    col *= 1. + near.a * 1.1 + wide.a * .7 + wide.r * .4; tilt = vec3(near.a, near.r, 0.) * .5; cRough = .95;
  } else {
    if (kind == 8) col = mix(soilAt(vL.xy, 5.).rgb, col, town);
    col *= (.92 + .16 * mid) * (1. + near.r * .3 + near.a * .15 + wide.r * .4);
  }
  diffuseColor.rgb = col;
`
/** Streets, pavements and lawns, or the bare part: wear and grain that fade to a clean average with distance, snow, wet sheen, lamplight. */
export const groundMaterial = (u: Uniforms, glow: GroundUniforms, metal = false) => {
  const m = new MeshStandardMaterial(
    metal
      ? { color: '#b3b9c1' }
      : { vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 },
  )
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vWN; varying vec3 vL; varying vec3 vLN; ${metal ? 'varying vec4 vFace; varying float vFree; attribute vec4 aFace; attribute float aFree;' : 'varying float vKind; attribute float aKind;'}`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>\nvWN = mat3(modelMatrix) * normal; vL = transformed; vLN = normal; ${metal ? 'vFace = aFace; vFree = aFree;' : 'vKind = aKind;'}`,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        'void main() {',
        `varying vec3 vWN; varying vec3 vL; varying vec3 vLN; ${metal ? 'varying vec4 vFace; varying float vFree;' : 'varying float vKind;'}
        uniform float ${metal ? '' : 'uNight, '}uSnow, uWet, uTime, uGrow;
        ${NOISE}
        ${SOIL}
        void main() {`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
        float upness = smoothstep(.7, .9, vWN.z);
        float cRough = .92, cMetal = 0.; vec3 tilt = vec3(0.);
        float px = max(length(fwidth(vL)), .0005);
        vec3 fa = abs(vLN);
        // Flat coordinates on whichever way the surface faces.
        vec2 fl = ${metal ? 'fa.z > .6 ? vL.xy : fa.x > fa.y ? vL.yz : vL.xz' : 'vL.xy'};
        ${metal ? METAL : PAVED}
        float snow = uSnow > 0. ? clamp(uSnow * 1.5 - (.5 - .5 * vn(vL.xy * 1.3)) * .5, 0., 1.) * upness : 0.;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .85, .92), snow * .92);
        float puddle = uWet > 0. ? smoothstep(.55, .75, vn(vL.xy * .8 + 7.)) * upness * uWet : 0.;
        diffuseColor.rgb = mix(diffuseColor.rgb * (1. - .3 * uWet), vec3(.10, .26, .21), puddle * .45);
        float roughnessFactor = mix(cRough, .5, snow);
        roughnessFactor = mix(roughnessFactor, .06, puddle);
        roughnessFactor = mix(roughnessFactor, min(roughnessFactor, .35), uWet * upness * .7);`,
      )
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = cMetal * (1. - snow);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + mat3(viewMatrix) * tilt);')
    relight(s, { ...u, ...glow }, 'vec4(transformed, 1.)', { metal })
  }
  m.customProgramCacheKey = () => `ground-${String(metal)}`
  return m
}
export interface GlowUniforms {
  uGlow: { value: Data3DTexture }
  uGlowMin: { value: Vector3 }
  uGlowSize: { value: Vector3 }
}
/** Everything the ground is lit and colored by: the lamps and the sky, and what it is made of. */
export type GroundUniforms = GlowUniforms & SoilUniforms
