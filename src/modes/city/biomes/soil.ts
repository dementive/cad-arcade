import { once } from '../../../core/phone'
import { Color, DataArrayTexture, LinearFilter, RGBAFormat, UnsignedByteType, Vector2, Vector4 } from 'three'
import { fromKeys, keysOf } from '../../../core/must'
import type { Steps } from '../plan/pace'
import type { Biome } from './biome'
import type { P2 } from '../streets/grid'
import { GRAIN } from './grain'
import type { World } from './map'

/*
 * What the ground is made of, biome by biome, and the picture of it that lies over the whole part. Everything flat reads its colors from that picture: lawns, hills,
 * streets, pavements, the water and the foot of the walls. So a lawn and the hill behind it are the same ground, and no line shows where one ends and the other begins.
 */

export interface Look {
  /** Two sorts of ground that lie in patches, the stone below, and what lies at the water's edge. */
  a: string
  b: string
  rock: string
  shore: string
  road: string
  pave: string
  water: string
  /** What the ground is, out of one; what is left is grass. */
  sand?: number
  snow?: number
  chips?: number
  bare?: number
  /** How white the water is at its edge. */
  foam?: number
  /** How much of the water is under ice. */
  ice?: number
  /** Roads that were never paved. */
  dirt?: true
}

export const LOOK: Record<Biome, Look> = {
  downtown: {
    a: '#66823f',
    b: '#7d9148',
    rock: '#8a867c',
    shore: '#cdb98a',
    road: '#46474a',
    pave: '#aaa69d',
    water: '#235f6e',
  },
  alps: {
    a: '#edf2f8',
    b: '#d3deea',
    rock: '#737a86',
    shore: '#b9bfc4',
    road: '#5b616b',
    pave: '#d3dae2',
    water: '#2c8ea6',
    snow: 0.95,
  },
  desert: {
    a: '#d08a4c',
    b: '#bd6438',
    rock: '#a34e30',
    shore: '#7f9447',
    road: '#b07848',
    pave: '#cf9d68',
    water: '#2a8f92',
    sand: 1,
    dirt: true,
  },
  savanna: {
    a: '#b99b58',
    b: '#98894a',
    rock: '#a2714a',
    shore: '#8f7a44',
    road: '#a3603a',
    pave: '#c49a62',
    water: '#4f7a62',
    dirt: true,
  },
  jungle: {
    a: '#2c6b2a',
    b: '#1f5224',
    rock: '#5a6650',
    shore: '#4a4a2c',
    road: '#7c4a30',
    pave: '#7f8d6a',
    water: '#1b7564',
    dirt: true,
  },
  swamp: {
    a: '#8f9a3e',
    b: '#6b7a34',
    rock: '#5d573f',
    shore: '#4a4026',
    road: '#7d6844',
    pave: '#8d7e58',
    water: '#34431d',
    foam: 0,
    dirt: true,
  },
  coast: {
    a: '#e2cb98',
    b: '#93a45a',
    rock: '#d6d0be',
    shore: '#f0dfb6',
    road: '#b9ab8c',
    pave: '#e0d2b2',
    water: '#12a5b8',
    sand: 0.9,
    foam: 1,
  },
  blossom: {
    a: '#84a858',
    b: '#6f9a47',
    rock: '#8b8c84',
    shore: '#a9ab93',
    road: '#a59b95',
    pave: '#cfc0b8',
    water: '#38897c',
  },
  autumn: {
    a: '#a2642e',
    b: '#8c8036',
    rock: '#7b7266',
    shore: '#7a5a34',
    road: '#5f5048',
    pave: '#a18266',
    water: '#33586a',
  },
  tundra: {
    a: '#b3d4e2',
    b: '#9dbfd0',
    rock: '#66788a',
    shore: '#dcecf4',
    road: '#7f8d99',
    pave: '#b4c8d4',
    water: '#17506e',
    foam: 0,
    snow: 0.9,
    ice: 1,
  },
  redwood: {
    a: '#5d6b34',
    b: '#6e4f35',
    rock: '#6d6a60',
    shore: '#5a4a34',
    road: '#6b5a48',
    pave: '#8f7f68',
    water: '#24504a',
    dirt: true,
  },
  rice: {
    a: '#668a3c',
    b: '#7f8b45',
    rock: '#8a7a60',
    shore: '#7a6242',
    road: '#a58a64',
    pave: '#bca580',
    water: '#5a8f86',
    dirt: true,
  },
  highland: {
    a: '#566b36',
    b: '#75684a',
    rock: '#74767a',
    shore: '#4b3a28',
    road: '#6a6560',
    pave: '#98948a',
    water: '#1d3b48',
  },
  volcano: {
    a: '#2c2829',
    b: '#4b3630',
    rock: '#37302f',
    shore: '#8a6a3a',
    road: '#373233',
    pave: '#5c514c',
    water: '#3a8c86',
    foam: 0.2,
    sand: 0.55,
    bare: 0.45,
    dirt: true,
  },
  glow: {
    a: '#2b3b52',
    b: '#40305e',
    rock: '#3a3f52',
    shore: '#3f7f86',
    road: '#3a3c4c',
    pave: '#565a70',
    water: '#1fa394',
    foam: 0,
    bare: 0.5,
  },
  swarf: {
    a: '#7b838c',
    b: '#8c7142',
    rock: '#6f7780',
    shore: '#7fae9a',
    road: '#535a62',
    pave: '#838b94',
    water: '#35b48a',
    foam: 0.1,
    chips: 1,
  },
}

/** For the lower of two grounds, once more for the upper one, then where the one ends and the other begins, and what has fallen on the lower and on the upper one. */
const LAYERS = 7
const ALL = LAYERS * 2 + 3
const FINE = 0.5

export interface SoilUniforms {
  uSoil: { value: DataArrayTexture }
  uSoilBox: { value: Vector4 }
  uSoilZ: { value: Vector2 }
}

/** What a tree drops, and in which color. It lies below that tree and nowhere else. Not petals: the ground is never pink. */
const SHEDS: Array<[RegExp, string]> = [
  [/red maple/i, '#a5301c'],
  [/maple/i, '#bf5a22'],
  [/birch|larch/i, '#cc9f3a'],
  [/beech|oak/i, '#9c6330'],
]
export const shed = (name: string) => SHEDS.find(([of]) => of.test(name))?.[1]
export interface Fallen {
  x: number
  y: number
  z: number
  r: number
  color: string
}

const linear = fromKeys(keysOf(LOOK), (k): Array<number> => {
  const v = LOOK[k]
  const of = (hex: string) => {
    const c = new Color(hex)
    return [c.r, c.g, c.b]
  }
  return [
    [...of(v.a), v.sand ?? 0],
    [...of(v.b), v.snow ?? 0],
    [...of(v.road), v.chips ?? 0],
    [...of(v.pave), v.bare ?? 0],
    [...of(v.rock), k === 'downtown' ? 1 : 0],
    [...of(v.shore), v.foam ?? 0.6],
    [...of(v.water), v.ice ?? 0],
  ].flat()
})

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}
/** Soft chance over the ground, 0 to 1. */
export const noise = (x: number, y: number) => {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const a = x - i
  const b = y - j
  const u = a * a * (3 - 2 * a)
  const v = b * b * (3 - 2 * b)
  const p = hash(i, j)
  const q = hash(i, j + 1)
  const low = p + (hash(i + 1, j) - p) * u
  return low + (q + (hash(i + 1, j + 1) - q) * u - low) * v
}
/** The same at three sizes. */
export const rough = (x: number, y: number) =>
  noise(x, y) * 0.55 + noise(x * 2.1 + 9, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 5) * 0.15

/** Where two countries meet on open ground: one soft band, which wanders a little, and never a patch of the one in the other. The list is changed in place. */
const banded = (s: Float32Array, n: number, x: number, y: number) => {
  let all = 0
  let one = true
  for (let k = 0; k < n; k++) {
    if (s[k]! > 0.001 && s[k]! < 0.999) {
      one = false
    }
  }
  if (one) {
    return s
  }
  for (let k = 0; k < n; k++) {
    if (s[k]! > 0.001) {
      s[k] = (s[k]! * Math.exp(noise(x * 0.06 + k * 13.7, y * 0.06 + k * 5.1) - 0.5)) ** 6
    }
    all += s[k]!
  }
  for (let k = 0; k < n; k++) {
    s[k]! /= all !== 0 ? all : 1
  }
  return s
}

/**
 * The picture of the ground, one layer per question: see `SOIL`. Seen from above a wall is a line, and a picture is never as sharp as that: so along every wall
 * there is one for the ground on top and one for the ground at its foot, each going on a little way under the other.
 */
export function* soilMap(
  world: World,
  runway?: { a: P2; b: P2; z: number } | null,
  fallen: Array<Fallen> = [],
): Steps<SoilUniforms> {
  const { f, zones } = world
  const [w0, h0] = [f.nx * f.c, f.ny * f.c]
  const c = Math.max(FINE, Math.max(w0, h0) / 1000)
  const [w, h] = [Math.ceil(w0 / c), Math.ceil(h0 / c)]
  const data = new Uint8Array(w * h * 4 * ALL)
  const sum = new Float32Array(4 * LAYERS)
  const page = w * h * 4
  const pure = zones.map((z) => bytes(linear[z.biome]))
  /** Into the picture of the lower ground, or of the upper one. */
  const draw = (x: number, y: number, z: number, at: number) => {
    const s = banded(world.shares(x, y, z, false), zones.length, x, y)
    // Most of it is all one country.
    const one = s.findIndex((v) => v > 0.999)
    if (one >= 0) {
      const l = pure[one]!
      for (let q = 0; q < l.length; q++) {
        data[(q >> 2) * page + at + (q & 3)] = l[q]!
      }
      return
    }
    sum.fill(0)
    for (let k = 0; k < zones.length; k++) {
      if (s[k]! > 0.001) {
        const l = linear[zones[k]!.biome]
        for (let q = 0; q < sum.length; q++) {
          sum[q]! += l[q]! * s[k]!
        }
      }
    }
    const mix = bytes(sum)
    for (let q = 0; q < mix.length; q++) {
      data[(q >> 2) * page + at + (q & 3)] = mix[q]!
    }
  }
  // The lowest and the highest ground within an arm's length of everywhere.
  const [low, high] = [new Float32Array(w * h), new Float32Array(w * h)]
  let [z0, z1] = [Infinity, -Infinity]
  {
    const here = Float32Array.from(low, (_, n) =>
      f.heightAt(f.ox + ((n % w) + 0.5) * c, f.oy + (Math.floor(n / w) + 0.5) * c),
    )
    for (const v of here) {
      if (Number.isFinite(v)) {
        z0 = Math.min(z0, v)
        z1 = Math.max(z1, v)
      }
    }
    yield
    const r = Math.ceil(1.2 / c)
    const [l, m] = [new Float32Array(w * h), new Float32Array(w * h)]
    for (const [step, many, from, to] of [
      [1, w, [here, here], [l, m]],
      [w, h, [l, m], [low, high]],
    ] satisfies Array<[number, number, [Float32Array, Float32Array], [Float32Array, Float32Array]]>) {
      for (let n = 0; n < w * h; n++) {
        const p = step === 1 ? n % w : Math.floor(n / w)
        let [a, b] = [Infinity, -Infinity]
        for (let q = -Math.min(r, p); q <= Math.min(r, many - 1 - p); q++) {
          const [u, v] = [from[0][n + q * step]!, from[1][n + q * step]!]
          if (Number.isFinite(u) && u < a) {
            a = u
          }
          if (Number.isFinite(v) && v > b) {
            b = v
          }
        }
        to[0][n] = a
        to[1][n] = b
      }
      yield
    }
  }
  const levels = 2 * LAYERS * page
  for (let j = 0; j < h; j++) {
    if (j % 4 === 0) {
      yield
    }
    for (let i = 0; i < w; i++) {
      const n = i + w * j
      if (!Number.isFinite(low[n])) {
        continue
      }
      const [x, y] = [f.ox + (i + 0.5) * c, f.oy + (j + 0.5) * c]
      draw(x, y, low[n]!, n * 4)
      if (high[n]! - low[n]! > 2.2) {
        draw(x, y, high[n]!, n * 4 + LAYERS * page)
        data[levels + n * 4] = (255 * (low[n]! + 1.6 - z0)) / (z1 - z0 !== 0 ? z1 - z0 : 1)
      } else {
        data[levels + n * 4] = 255
        for (let q = 0; q < LAYERS; q++) {
          for (let e = 0; e < 4; e++) {
            data[(LAYERS + q) * page + n * 4 + e] = data[q * page + n * 4 + e]!
          }
        }
      }
    }
  }
  // Whoever looks sideways for the color, as `SOIL` does, has to know the level a little earlier than the two pictures differ.
  {
    const r = Math.ceil(0.9 / c)
    let from = Uint8Array.from({ length: w * h }, (_, n) => (Number.isFinite(low[n]) ? data[levels + n * 4]! : 255))
    const known = from
    for (const [step, many] of [
      [1, w],
      [w, h],
    ] as const) {
      const to = new Uint8Array(w * h)
      for (let n = 0; n < w * h; n++) {
        const p = step === 1 ? n % w : Math.floor(n / w)
        let a = 255
        for (let q = -Math.min(r, p); q <= Math.min(r, many - 1 - p); q++) {
          if (from[n + q * step]! < a) {
            a = from[n + q * step]!
          }
        }
        to[n] = a
      }
      from = to
      yield
    }
    for (let n = 0; n < w * h; n++) {
      if (known[n] === 255) {
        data[levels + n * 4] = from[n]!
      }
    }
  }
  // They sweep beside a runway: one sort of ground only.
  if (runway) {
    const { a, b, z } = runway
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
    const long = Math.hypot(dx, dy)
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const [x, y] = [f.ox + (i + 0.5) * c - a[0], f.oy + (j + 0.5) * c - a[1]]
        const [u, v] = [(x * dx + y * dy) / long, Math.abs(x * dy - y * dx) / long]
        const bare = smooth(13, 9, v) * smooth(-11, -7, u) * smooth(long + 11, long + 7, u)
        if (bare === 0) {
          continue
        }
        for (const [level, set] of [
          [low, 0],
          [high, LAYERS * page],
        ] as const) {
          if (Math.abs(level[i + w * j]! - z) > 3) {
            continue
          }
          const at = (i + w * j) * 4 + set
          for (let q = 0; q < 3; q++) {
            data[page + at + q]! += (data[at + q]! - data[page + at + q]!) * bare
          }
        }
      }
    }
    yield
  }
  // Leaves and petals, on the ground the tree stands on and not on what lies below it: thick round the trunk, thin where the crown ends, and between two trees a little of both.
  {
    const color = new Color()
    let i = 0
    /** No step in the ground from the trunk to there. */
    const falls = (q: Fallen, x: number, y: number) => {
      const many = Math.ceil(Math.hypot(x - q.x, y - q.y) / 0.3)
      let was = f.heightAt(q.x, q.y)
      for (let k = 1; k <= many; k++) {
        const z = f.heightAt(q.x + ((x - q.x) * k) / many, q.y + ((y - q.y) * k) / many)
        if (!(Math.abs(z - was) < 0.4)) {
          return false
        }
        was = z
      }
      return true
    }
    for (const q of fallen) {
      if (i++ % 200 === 0) {
        yield
      }
      color.set(q.color)
      const [px, py, r] = [(q.x - f.ox) / c - 0.5, (q.y - f.oy) / c - 0.5, q.r / c]
      for (let y = Math.max(0, Math.ceil(py - r)); y <= Math.min(h - 1, py + r); y++) {
        for (let x = Math.max(0, Math.ceil(px - r)); x <= Math.min(w - 1, px + r); x++) {
          const n = x + w * y
          const much = smooth(1, 0.35, Math.hypot(x - px, y - py) / r)
          if (much < 0.02 || !falls(q, f.ox + (x + 0.5) * c, f.oy + (y + 0.5) * c)) {
            continue
          }
          const here = f.heightAt(f.ox + (x + 0.5) * c, f.oy + (y + 0.5) * c)
          for (const [level, k] of [
            [low, 1],
            [high, 2],
          ] as const) {
            // Next to a wall only one of the two is the ground it stands on.
            if (high[n]! - low[n]! > 1.9 && Math.abs(level[n]! - here) > (high[n]! - low[n]!) / 2) {
              continue
            }
            const at = levels + page * k + n * 4
            const was = data[at + 3]! / 255
            const part = much / (was + much)
            for (const [e, v] of [color.r, color.g, color.b].entries()) {
              data[at + e]! += (Math.sqrt(v) * 255 - data[at + e]!) * part
            }
            data[at + 3] = 255 * (was + much - was * much)
          }
        }
      }
    }
  }
  yield
  // And how low the lower one is: nothing falls on what is below that, under an overhang.
  for (let n = 0; n < w * h; n++) {
    data[levels + n * 4 + 1] = Number.isFinite(low[n])
      ? Math.max(0, (255 * (low[n]! - z0)) / (z1 - z0 !== 0 ? z1 - z0 : 1))
      : 0
  }
  const t = once(new DataArrayTexture(data, w, h, ALL))
  t.format = RGBAFormat
  t.type = UnsignedByteType
  t.minFilter = t.magFilter = LinearFilter
  t.unpackAlignment = 1
  t.needsUpdate = true
  return {
    uSoil: { value: t },
    uSoilBox: { value: new Vector4(f.ox, f.oy, w * c, h * c) },
    uSoilZ: { value: new Vector2(z0, z1 - z0 !== 0 ? z1 - z0 : 1) },
  }
}

/** As it is stored: colors as their square roots, so that the dark ones keep their steps. */
function bytes(v: ArrayLike<number>) {
  return Uint8Array.from(v, (x, q) => 255 * ((q & 3) < 3 ? Math.sqrt(x) : x) + 0.5)
}

/** Reading that picture, for the ground that is at `vL`. Layers: 0 and 1 the ground, 2 roads, 3 pavements, 4 stone, 5 shore and how it foams, 6 water. */
export const SOIL_MAP = /* glsl */ `
uniform highp sampler2DArray uSoil; uniform vec4 uSoilBox; uniform vec2 uSoilZ;
// 0 for the lower of two grounds, 7 for the upper one.
float soilSet = -1.;
vec4 soilAt(vec2 p, float k){
  if (soilSet < 0.) soilSet = vL.z > uSoilZ.x + uSoilZ.y * textureLod(uSoil, vec3((vL.xy - uSoilBox.xy) / uSoilBox.zw, 14.), 0.).r ? 7. : 0.;
  vec4 t = textureLod(uSoil, vec3((p - uSoilBox.xy) / uSoilBox.zw, k + soilSet), 0.); return vec4(t.rgb * t.rgb, t.a); }
// What has fallen there. After soilAt, which finds out on which of the two grounds this is.
vec4 fallenAt(vec2 p){
  if (vL.z < uSoilZ.x + uSoilZ.y * (textureLod(uSoil, vec3((p - uSoilBox.xy) / uSoilBox.zw, 14.), 0.).g - .002) - .5) return vec4(0.);
  vec4 t = textureLod(uSoil, vec3((p - uSoilBox.xy) / uSoilBox.zw, soilSet > 1. ? 16. : 15.), 0.); return vec4(t.rgb * t.rgb, t.a); }
`

/**
 * The ground itself, the same for lawns and for hills. Everything that is finer than the pixels has faded to its average before it could flicker.
 * `own`: what the lawn would be in the middle of town.
 */
export const SOIL = /* glsl */ `
${SOIL_MAP}
${GRAIN}
struct Soil { vec3 col; vec3 tilt; float rough; float metal; float snow; };
// The grain on a wall or a slope, from both sides at once.
vec4 cutNear, cutWide;
// A cut through that ground, at \`vL\` on a wall that looks along \`n\`: earth in layers, and stones in it.
vec3 cutAt(vec3 n, float px){
  vec4 b = soilAt(vL.xy, 1.); vec3 raw = mix(soilAt(vL.xy, 0.).rgb, b.rgb, .5);
  vec3 earth = mix(mix(vec3(.15, .1, .06), raw, .32), raw * vec3(.74, .82, .92), b.a * .7);
  float n0 = 1. - smoothstep(.06, .2, px), w = n.x * n.x / max(1e-4, dot(n.xy, n.xy)), u = smoothstep(.2, .8, w);
  cutNear = mix(grainFine(vL.xz), grainFine(vL.yz + 4.), u); cutWide = mix(grainWide(vL.xz), grainWide(vL.yz + 9.), u);
  float bed = vL.z * 3.4 + vn(vL.xy * .5) * 2.2, band = vn(vec2(bed, 3.)) * .6 + vn(vec2(bed * 2.7, 9.)) * .4;
  return earth * (1. + (band - .5) * .5 * n0 + cutWide.r * .7 + cutWide.a * .5 + cutNear.a * .7 + cutNear.r * .25);
}
// The town has one green, on its lawns and on whatever rises out of them, so that no edge shows where the one goes into the other.
const vec3 LAWN = vec3(.133, .223, .05);
/** 1 on a slope: chips that slid down one are all mixed up, and of one color. */
float soilLean = 0.;
/** 1 on a rib or a tooth: too narrow for patches, so it is one color from end to end. */
float soilThin = 0.;
Soil soil(vec2 fl, float px, float wet){
  // The edge of a patch is never as straight as the picture is coarse.
  vec2 p = fl + (vec2(vn(fl * .9), vn(fl * .9 + 31.)) - .5) * 1.1;
  vec4 A = soilAt(p, 0.), B = soilAt(p, 1.);
  float chips = soilAt(p, 2.).a, gravel = soilAt(p, 3.).a, town = soilAt(p, 4.).a;
  float n0 = 1. - smoothstep(.09, .24, px), n1 = 1. - smoothstep(.03, .09, px);
  // The grain has every size in it and loses the finest by itself: nothing here comes or goes with the distance.
  vec4 near = grainFine(fl), wide = grainWide(fl);
  float blotch = vn(fl * .45 + 3.), mid = n0 > 0. ? mix(.5, vn(fl * 2.7), n0) : .5;
  float lay = vn(fl * .13 + 7.), sand = A.a, snow = B.a;
  // Chips are swept into drifts, each of one metal. Snow only changes its shade.
  float g = mix(smoothstep(.4, .62, lay * .62 + blotch * .3 + mid * .08), smoothstep(.05 + px * .06, -.05 - px * .06, abs(lay * .8 + blotch * .2 - .56) - .13) * (1. - .85 * soilLean), chips);
  g = mix(g, smoothstep(.2, .8, lay * .7 + blotch * .3), snow);
  g = mix(g, .3 + .4 * blotch * mid + .2 * mid, soilThin);
  vec3 a = mix(A.rgb, LAWN, town), b = mix(B.rgb, LAWN, town);
  vec3 raw = mix(a, b, g);
  Soil s; s.metal = 0.; s.snow = snow;
  // Grass.
  vec3 col = mix(raw, vec3(dot(raw, vec3(.3, .6, .1))), .14) * vec3(.86, .86, .78);
  col = mix(col, col * vec3(1.2, 1.04, .88), smoothstep(.35, .8, blotch) * .5) * (.82 + .34 * mid);
  // Blades, tufts of them, and patches of tufts; the dry ones are paler.
  col *= max(.25, 1. + near.g * 1.35 + wide.r * .75 + near.r * .2);
  col = mix(col, col * vec3(1.22, 1.06, .8), clamp(.5 + wide.b * 2.2 + near.b * .8, 0., 1.) * .55 - .2);
  s.tilt = vec3(near.r + wide.r * .5, near.b + wide.b * .5, 0.) * .42;
  s.rough = .94;
  // Sand lies in ripples.
  if (sand > .01) {
    float wave = sin(dot(fl, vec2(8.6, 5.1)) + vn(fl * 1.1) * 9.);
    // And finer ones between those, where the wind has had its way.
    float small = n1 > 0. ? sin(dot(fl, vec2(34., 25.)) + vn(fl * 3.1 + 5.) * 11.) * n1 * smoothstep(-.1, .2, wide.r + .02) : 0.;
    vec3 dune = raw * (.88 + .16 * blotch + .1 * mid) * (1. + n0 * .06 * wave + .035 * small + near.r * .42 + near.a * .3 + wide.r * .55);
    dune = mix(dune, dune * vec3(1.04, .96, .86), clamp(.5 + wide.b * 2., 0., 1.) * .6);
    col = mix(col, dune, sand); s.tilt = mix(s.tilt, vec3(.55, .32, 0.) * (wave * .16 * n0 + small * .09) + vec3(wide.r, wide.b, 0.) * .3 + vec3(near.r, near.b, 0.) * .22, sand);
  }
  if (gravel > .01) {
    col = mix(col, raw * (.74 + .3 * blotch + .24 * mid) * (1. + near.a * .95 + wide.a * .55 + wide.r * .5), gravel);
    s.tilt = mix(s.tilt, vec3(near.a, near.r, 0.) * .5 + vec3(wide.r, wide.b, 0.) * .3, gravel);
  }
  // Leaves and petals, each of its own shade. From further off they are a soft patch of the same color.
  vec4 fall = fallenAt(fl);
  if (fall.a > .02) {
    float thick = clamp(fall.a * 1.15 + (blotch - .5) * .5 + (mid - .5) * .4, 0., 1.), seen = 1. - smoothstep(.016, .05, px), on = clamp(thick * (.62 + wide.r * 1.4 + near.r * .8), 0., 1.); vec3 leaf = fall.rgb * (1. + wide.b * .8);
    if (seen > .01) {
      float hit = 0.; vec3 best = leaf;
      for (float k = 0.; k < 2.; k++) {
        vec2 q = fl * (17. + k * 6.) + k * 9.4, id = floor(q), r = fract(q) - .5; float h = h21(id + k * 31.), t = h21(id + 5.) * 6.28;
        r += (vec2(h21(id + 13.), h21(id + 29.)) - .5) * .4; r = vec2(r.x * cos(t) + r.y * sin(t), r.y * cos(t) - r.x * sin(t));
        float e = px * 17., d = smoothstep(.3 + e, .3 - e, length(r * vec2(1., 1.7))) * step(h, thick * .95);
        if (d > hit) { hit = d; best = leaf * (.66 + .62 * h21(id + 41.)); }
      }
      on = mix(on, hit * .95, seen); leaf = mix(leaf, best, seen);
    }
    col = mix(col, leaf, on); s.rough = mix(s.rough, .8, on);
  }
  // Chips, long curls and short ones, and each lies its own way. Every size goes before it is as fine as the pixels; in the end there is just the drift.
  if (chips > .01) {
    vec3 bit = raw * (.86 + .2 * blotch + .14 * mid) * (1. + wide.a * .7 + wide.r * .4 + near.a * .5), lie = vec3(wide.r, wide.b, 0.) * .5;
    for (float k = 0.; k < 3.; k++) {
      float size = k < .5 ? 1.5 : k < 1.5 ? 3.4 : 5.6, seen = 1. - smoothstep(.05, .17, px * size);
      if (seen < .01) break;
      vec2 q = mat2(cos(k * 2.1), sin(k * 2.1), -sin(k * 2.1), cos(k * 2.1)) * fl * size + k * 17.3, id = floor(q), r = fract(q) - .5;
      float u = h21(id + k * 7.), v = h21(id + 31.), w = h21(id + 77.), e = px * size;
      r += (vec2(w, h21(id + 53.)) - .5) * .34; float t = u * 6.2832; r = vec2(r.x * cos(t) + r.y * sin(t), r.y * cos(t) - r.x * sin(t));
      // Curled a little, like everything that comes off a tool.
      r.y += (w - .5) * r.x * r.x * 2.8;
      float on = smoothstep(.1 + e, .1 - e, abs(r.y)) * smoothstep(.36 + e, .36 - e, abs(r.x)) * seen * step(.35, v);
      // A shadow under it, and light along its back.
      bit = mix(bit * (1. - .22 * seen * smoothstep(.2 + e, .1, length(vec2(max(0., abs(r.x) - .3), r.y + .07)))), raw * (.9 + .5 * w + .5 * smoothstep(-.1, .1, r.y)), on);
      lie = mix(lie, vec3(v - .5, w - .5, 0.) * .7, on);
    }
    col = mix(col, bit, chips); s.tilt = mix(s.tilt, lie, chips);
    s.rough = mix(s.rough, .5, chips); s.metal = .5 * chips;
  }
  if (snow > .01) {
    float lie = smoothstep(.25, .5, snow);
    // Crust and drifts: snow has next to no color, it is all in how the light falls on it.
    col = mix(col, raw * (.96 + .05 * mid + .03 * blotch + wide.r * .09 + near.r * .09), lie); s.tilt = mix(s.tilt, vec3(mid - .5, blotch - .5, 0.) * .12 * n0 + vec3(wide.r, wide.b, 0.) * .34 + vec3(near.r, near.b, 0.) * .2, lie); s.rough = mix(s.rough, .6, lie);
    s.snow = lie;
  }
  // Wet at the edge of the water, and whatever lies there.
  if (wet > .01) { col = mix(col, soilAt(p, 5.).rgb * (.86 + .2 * mid) * (1. + near.a * .45 + near.r * .25 + wide.r * .45), wet * .9); s.metal *= 1. - wet; float damp = smoothstep(.82, 1., wet + (mid - .5) * .16); col *= 1. - .42 * damp; s.rough = mix(s.rough, .52, damp); }
  s.col = col;
  return s;
}
/**
 * What lies on a slope that looks along \`n\`: the ground itself while one could stand on it, further down tufts of it between loose stones, and then the rock below. \`big\`: 1 on a hillside,
 * 0 round the edge of something, where all of that is a hand wide and there is only earth. How far it has gone from the one to the other is where the ground looks, and a little chance that
 * goes on round the shape, so it is one soft line and never a pattern.
 */
void lean(inout Soil s, vec3 n, float px, float big){
  if (n.z > .9) return;
  float n0 = 1. - smoothstep(.09, .3, px), n1 = 1. - smoothstep(.04, .11, px);
  float near = n0 > 0. ? mix(.5, vn3(vL * 1.7), n0) : .5;
  float t = n.z + (vn3(vL * .16) - .5) * .17 * big + (near - .5) * .2;
  float loose = smoothstep(.83, .69, t), rock = smoothstep(.68, .6, t - (near - .5) * .1);
  if (t > .92) return;
  vec3 earth = cutAt(n, px);
  if (big > .01) {
    vec4 b = soilAt(vL.xy, 4.); vec3 stone = b.rgb * mix(1., .82, b.a);
    // Broken stone: first one here and there in the grass, then more of them than of anything else. Each has a shade of its own, and a side that is up.
    float w = n.x * n.x / max(1e-4, dot(n.xy, n.xy)), side = w + (near - .5) * .5 < .5 ? vL.x : vL.y, down = vL.z * 1.25, many = smoothstep(.9, .67, t), lies = many * .85, luck = .5; vec3 way = vec3(0.);
    if (n0 > 0.) {
      vec2 q = vec2(side, down) * 3.1; q += (vec2(vn(q * .6), vn(q * .6 + 9.)) - .5) * .9;
      vec2 id = floor(q), r = fract(q); float hit = 0.;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec2 e = id + vec2(float(i), float(j)); float h = h21(e), g = h21(e + 17.), size = .2 + .34 * h21(e + 41.);
        if (g > many * 1.05 - .05 - (.5 - near) * .8) continue;
        vec2 d = r - vec2(float(i), float(j)) - .5 - (vec2(h, fract(h * 13.)) - .5) * .6; float a = h * 6.28; d = vec2(d.x * cos(a) + d.y * sin(a), (d.y * cos(a) - d.x * sin(a)) * 1.4);
        // Not round: stones have flat sides.
        float far = max(abs(d.x) * .8 + abs(d.y) * .62, abs(d.y)) / size, on = smoothstep(1., .82 - px * .6, far);
        if (on > hit) { hit = on; luck = h; way = vec3(d / size, 0.) * smoothstep(.35, 1., far); }
      }
      lies = mix(lies, hit, n0);
    }
    vec3 scree = mix(earth * .84, stone * mix(.86, .56 + .6 * luck, n0) * (1. + .5 * n0 * way.y) * (1. + cutNear.r * .5 + cutWide.r * .4), lies);
    // The rock below: beds that dip a little, one harder than the other, broken off here and there.
    float bed = vL.z * 1.3 + side * .12 + vn(vec2(side * .22, 3.)) * 1.8 + (near - .5) * .5, lay = vn(vec2(bed, 5.)) * .6 + vn(vec2(bed * 3.1, 11.)) * .4;
    float joint = vn(vec2(side * 1.1 + floor(bed * 1.6) * 7.3, 2.)), rough = vn3(vL * 3.7), grain = n1 > 0. ? vn3(vL * 13.) - .5 : 0.;
    vec3 cliff = stone * (.68 + .36 * lay + (joint - .5) * .22 + n0 * (rough - .5) * .34 + n1 * grain * .25) * (1. + cutWide.r * .75 + cutWide.a * .35 + cutNear.r * .5 + cutNear.a * .3);
    vec3 low = mix(scree, cliff, rock);
    s.tilt = mix(s.tilt, mix(way * .9, vec3(joint - .5, rough - .5, (lay - .5) * 1.4) * .7, rock) * n0, max(loose, lies) * big);
    earth = mix(earth, low, big); loose = max(loose, lies * big * step(.01, n0));
  }
  s.col = mix(s.col, earth, loose); s.rough = mix(s.rough, .92, loose); s.metal *= 1. - loose; s.snow *= 1. - loose;
}
`
