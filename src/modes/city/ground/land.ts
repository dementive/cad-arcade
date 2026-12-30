/*
 * Country: ground with a shape of its own, laid over what the streets left. One sheet of corners per piece. What it is made of comes from the biome (see `biomes/soil.ts`),
 * the same as for the lawns it grows out of; a corner only says how wet it is, how much snow lies there and how much stone shows.
 */
import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial } from 'three'
import { SOIL } from '../biomes/soil'
import type { Field, P2 } from '../streets/grid'
import type { GroundUniforms } from './ground'
import type { Uniforms } from '../render/shaders'
import type { Crops } from './paddies'
import { NOISE, relight } from '../render/shade'
export interface Pond {
  x: number
  y: number
  r: number
  /** How much longer than wide, and which way. */ long: number
  turn: number
  seed: number
  z: number
  kind: 'lake' | 'pond' | 'plunge'
  /** Under a fall it reaches as far as the wall: which way that is, how far, and how wide it still is there, to either side. */ wall?: {
    x: number
    y: number
    far: number
    half: number
  }
}
export interface Stream {
  path: Array<[number, number, number]>
  half: Array<number>
}
export interface Sheet {
  pos: Array<number>
  nor: Array<number>
  /** Wet, snow, stone, and how much stone shows where it is steep. */ mix: Array<number>
  index: Array<number>
  /** Above this it throws a shadow. What lies flat has none, and its edge is as coarse as its corners. */ low: number
}
export type Beast =
  | 'deer'
  | 'goat'
  | 'bear'
  | 'fox'
  | 'rabbit'
  | 'horse'
  | 'sheep'
  | 'camel'
  | 'elephant'
  | 'flamingo'
  | 'duck'
  | 'swan'
  | 'croc'

export class Land {
  /** How high the country is, by the cell. NaN where there is none. */
  readonly top: Float32Array
  sheets: Array<Sheet> = []
  ponds: Array<Pond> = []
  streams: Array<Stream> = []
  /** What stands in the fields. */
  crops: Crops = { pos: [], grown: [], index: [] }
  geysers: Array<{ x: number; y: number; z: number; high: number; every: number }> = []
  /** Pools of something hot: `glow` is lava, the rest is a spring. */
  lava: Array<{ x: number; y: number; z: number; r: number }> = []
  herds: Array<{ kind: Beast; x: number; y: number; r: number; n: number; pond?: Pond }> = []
  steam: Array<{ x: number; y: number; z: number; r: number }> = []
  /** Where the fireflies are. */
  sparks: Array<{ x: number; y: number; z: number; r: number }> = []
  /** Where big birds circle: a peak, a tall tree. */
  roosts: Array<{ x: number; y: number; z: number; r: number }> = []
  readonly f: Field
  constructor(f: Field) {
    this.f = f
    this.top = new Float32Array(f.nx * f.ny).fill(NaN)
  }
  /** The height at a place, between cells too; NaN off the country. */
  at = (x: number, y: number) => {
    const { f, top } = this
    const [u, v] = [(x - f.ox) / f.c - 0.5, (y - f.oy) / f.c - 0.5]
    const [i, j] = [Math.floor(u), Math.floor(v)]
    if (i < 0 || j < 0 || i >= f.nx - 1 || j >= f.ny - 1) {
      return NaN
    }
    const n = i + f.nx * j
    const [a, b] = [u - i, v - j]
    return (top[n]! * (1 - a) + top[n + 1]! * a) * (1 - b) + (top[n + f.nx]! * (1 - a) + top[n + f.nx + 1]! * a) * b
  }
}

/** How far out from the shore: below 0 is water. */
export const shoreOf = (p: Pond, x: number, y: number) => {
  const [dx, dy] = [x - p.x, y - p.y]
  const [c, s] = [Math.cos(p.turn), Math.sin(p.turn)]
  const [u, v] = [(dx * c + dy * s) / p.long, -dx * s + dy * c]
  const d = Math.hypot(u, v)
  const a = Math.atan2(v, u)
  const r =
    p.r *
    (1 +
      0.12 * Math.sin(2 * a + p.seed) +
      0.08 * Math.sin(3 * a + p.seed * 2.3) +
      0.045 * Math.sin(5 * a + p.seed * 4.1))
  // Along the long way one step of `u` is `long` steps of ground.
  const round = (d - r) * (d > 1e-6 ? Math.hypot(u * p.long, v) / d : 1)
  if (!p.wall) {
    return round
  }
  // The way to the wall runs from the middle of the pool to just inside the wall.
  const [on, off] = [dx * p.wall.x + dy * p.wall.y, Math.abs(dy * p.wall.x - dx * p.wall.y) - p.wall.half]
  const past = Math.max(-on, on - p.wall.far - 0.4)
  return Math.min(round, off > 0 && past > 0 ? Math.hypot(off, past) : Math.max(off, past))
}
/** The outline of the water, drawn a little into the bank so that the bank makes the shore. */
export const outline = (p: Pond, over = 0.08, n = 72): Array<P2> => {
  const [c, s] = [Math.cos(p.turn), Math.sin(p.turn)]
  return Array.from({ length: n }, (_, i): P2 => {
    const a = (i / n) * Math.PI * 2
    if (p.wall) {
      // Seen from the middle: where this way leaves the pool, or the way to the wall if that goes further.
      const [x, y] = [Math.cos(a), Math.sin(a)]
      const [on, off] = [x * p.wall.x + y * p.wall.y, Math.abs(y * p.wall.x - x * p.wall.y)]
      const b = a - p.turn
      const q =
        p.r *
          (1 +
            0.12 * Math.sin(2 * b + p.seed) +
            0.08 * Math.sin(3 * b + p.seed * 2.3) +
            0.045 * Math.sin(5 * b + p.seed * 4.1)) +
        over
      const out =
        on > 0 ? Math.min((p.wall.far + 0.12) / on, (p.wall.half + Math.min(over, 0.2)) / Math.max(off, 1e-6)) : 0
      return [p.x + x * Math.max(q, out), p.y + y * Math.max(q, out)]
    }
    const r =
      p.r *
        (1 +
          0.12 * Math.sin(2 * a + p.seed) +
          0.08 * Math.sin(3 * a + p.seed * 2.3) +
          0.045 * Math.sin(5 * a + p.seed * 4.1)) +
      over
    const [u, v] = [Math.cos(a) * r * p.long, Math.sin(a) * r]
    return [p.x + u * c - v * s, p.y + u * s + v * c]
  })
}

/** What of the country throws a shadow: hills, not lawns. By its lowest corner, its highest, and the number of one of them. */
export const casts = (land: Land) => {
  const ends: Array<number> = []
  for (const q of land.sheets) {
    ends.push((ends.at(-1) ?? 0) + q.pos.length / 3)
  }
  return (_low: number, high: number, corner: number) => high > land.sheets[ends.findIndex((e) => corner < e)]!.low
}

/** The country as one mesh. */
export const landMesh = (land: Land, u: Uniforms, glow: GroundUniforms) => {
  const g = new BufferGeometry()
  const count = land.sheets.reduce((n, q) => n + q.pos.length / 3, 0)
  const [pos, nor, mix] = [new Float32Array(count * 3), new Float32Array(count * 3), new Float32Array(count * 4)]
  const index = new Uint32Array(land.sheets.reduce((n, q) => n + q.index.length, 0))
  let [at, to] = [0, 0]
  for (const q of land.sheets) {
    pos.set(q.pos, at * 3)
    nor.set(q.nor, at * 3)
    mix.set(q.mix, at * 4)
    for (const i of q.index) {
      index[to++] = i + at
    }
    at += q.pos.length / 3
  }
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('normal', new BufferAttribute(nor, 3))
  g.setAttribute('aMix', new BufferAttribute(mix, 4))
  g.setIndex(new BufferAttribute(index, 1))
  const m = new MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 aMix; varying vec4 vMix; varying vec3 vWN; varying vec3 vL;',
      )
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvWN = mat3(modelMatrix) * normal; vL = transformed; vMix = aMix;',
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        'void main() {',
        `varying vec4 vMix; varying vec3 vWN; varying vec3 vL; uniform float uSnow, uWet;
        ${NOISE}
        ${SOIL}
        void main() {`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
        // The bank of a field, and how far up it this is: grass that hangs, and is not drawn out along it.
        float turf = vMix.w > 1.5 ? max(0., vMix.w - 2.) : 0., ledge = vMix.w > 1.5 ? 0. : vMix.w;
        vec2 fl = vL.xy + turf * vec2(.83, .56);
        float px = max(length(vMix.w < 0. ? fwidth(vL) : vec3(fwidth(fl), 0.)), .0005);
        soilLean = vMix.w < 0. ? smoothstep(.98, .9, normalize(vWN).z) : 0.;
        Soil here = soil(fl, px, vMix.x);
        vec3 col = here.col, tilt = here.tilt;
        float mid = vn(fl * 2.7), n1 = 1. - smoothstep(.08, .3, px); vec4 near = grainFine(fl), wide = grainWide(fl);
        // Stone shows where it is steep, in beds that dip a little.
        float lump = vn(fl * 1.9 + vL.z * 1.3) * .6 + vn(fl * 6.1 - vL.z * 3.) * .4;
        if (vMix.w > 1.5) { float hang = smoothstep(.86, .4, normalize(vWN).z); col *= 1. - .3 * hang; col = mix(col, soilAt(vL.xy, 5.).rgb * (.8 + .4 * mid), hang * .55 * smoothstep(.5, .78, vn3(vL * vec3(.9, .9, 2.1)) + .12 - turf * .12)); }
        // A hillside is what the part below it is painted with.
        if (vMix.w < 0.) { lean(here, normalize(vWN), px, 1.); col = here.col; tilt = here.tilt; }
        float bare = vMix.w < 0. ? 0. : smoothstep(.4, .58, vMix.z + ledge * smoothstep(.93, .7, vWN.z) + (lump - .5) * .5 * ledge);
        if (bare > .001) {
          float bed = vn(vec2(vL.z * 3.6 + vn(fl * .5) * 1.6 + fl.x * .08, 7.));
          vec3 stone = soilAt(fl, 4.).rgb * (.74 + .4 * bed + .5 * (lump - .5));
          stone *= 1. + near.r * .5 + near.a * .3 + wide.r * .7 + wide.a * .35;
          col = mix(col, stone, bare); tilt = mix(tilt, (vec3(lump - .5, 0., (bed - .5) * .6) * n1 + vec3(near.r, near.b, 0.) * .6 + vec3(wide.r, wide.b, 0.) * .5) * .9, bare);
        }
        float white = smoothstep(.38, .6, vMix.y + (mid - .5) * .35 + (lump - .5) * .3) * smoothstep(.3, .52, vWN.z + (lump - .5) * .2);
        white = max(white, clamp(uSnow * 1.5 - (1. - (.5 + .5 * vn(fl * 1.3))) * .5, 0., 1.) * smoothstep(.6, .85, vWN.z) * .92);
        diffuseColor.rgb = mix(col, vec3(.82, .87, .94), white) * (1. - .25 * uWet * (1. - max(white, here.snow)));
        float roughnessFactor = mix(mix(here.rough, .8, bare), .55, white);`,
      )
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = here.metal * (1. - bare) * (1. - white);')
      .replace(
        '#include <normal_fragment_maps>',
        'normal = normalize(normal + mat3(viewMatrix) * tilt * (1. - .7 * white));',
      )
    relight(s, { ...u, ...glow }, 'vec4(transformed, 1.)')
  }
  m.customProgramCacheKey = () => 'country'
  const mesh = new Mesh(g, m)
  mesh.receiveShadow = true
  mesh.name = 'country'
  return mesh
}

/** Lava: dark plates that drift on something bright. */
export const lavaMesh = (pools: Land['lava'], u: Uniforms) => {
  const pos: Array<number> = []
  for (const p of pools) {
    for (let i = 0; i < 40; i++) {
      const at = (k: number) => {
        const a = (k / 40) * Math.PI * 2
        const r = p.r * (1 + 0.06 * Math.sin(a * 3 + p.x))
        return [p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, p.z]
      }
      pos.push(p.x, p.y, p.z, ...at(i), ...at(i + 1))
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.computeVertexNormals()
  const m = new MeshStandardMaterial({ color: '#1b1412', roughness: 0.9 })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vL;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvL = transformed;')
    s.fragmentShader = s.fragmentShader
      .replace(
        'void main() {',
        `varying vec3 vL; uniform float uTime, uNight;
        ${NOISE}
        void main() {`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `
        vec2 q = vL.xy * 1.5 + vec2(uTime * .06, -uTime * .04);
        q += vec2(vn(q * 1.4 + uTime * .05), vn(q * 1.4 + 9.)) * 1.1;
        float seam = abs(vn(q) - .5) * 2.;
        float hot = pow(1. - smoothstep(.0, .42, seam), 1.6);
        totalEmissiveRadiance += (mix(vec3(.5, .035, .0), vec3(2.6, .85, .12), hot) * (.25 + hot)) * mix(1., .75, uNight);`,
      )
    relight(s, u, 'vec4(transformed, 1.)')
  }
  m.customProgramCacheKey = () => 'lava'
  return new Mesh(g, m)
}
