import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DataTexture,
  DoubleSide,
  FrontSide,
  GreaterDepth,
  type InterleavedBufferAttribute,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  OneMinusSrcAlphaFactor,
  Quaternion,
  Ray,
  RedFormat,
  ShaderMaterial,
  SrcAlphaFactor,
  UnsignedByteType,
  Vector3,
  Vector4,
} from 'three'
import type { Part } from '../../core/part'
import { firstHit } from './base'
import type { Look } from '../kart/look'
import { clamp, clock, SPECTRUM } from './kit'
import { DECK, INSIDE, METAL as ON_METAL, WALL } from './lay'
import { BALL, HALF, type Route, STEP } from './route'
import { ROAD_COLOR, ROAD_COMMON, ROAD_EMISSIVE, ROAD_NORMAL, ROAD_ROUGH } from './roadshader'

/** What parts are made of in here: dark enough for everything that glows. */
export const METAL = { color: '#76829d', metalness: 0.3, roughness: 0.5 }
const DECKS = { color: '#39435a', metalness: 0.3, roughness: 0.6 }
const STEEL = { color: '#e0a02a', metalness: 0.2, roughness: 0.55 }
const SWELLS = 6
/** How wide the ground swells, either side of the middle. */
const WIDE = 2.1

/** What the metal and a road tell the graphics chip. The metal stays when another map comes, so the maps of a part share it. */
export const roadUniforms = () => ({
  uSw: { value: Array.from({ length: SWELLS }, () => new Vector4(-99, 0, 1, 0)) },
  uU: { value: 1 },
  uLen: { value: 1 },
  uReach: { value: null as DataTexture | null },
  uReachOn: { value: 0 },
  uAlarm: { value: 0 },
  uRing: { value: new Vector4(0, 0, 0, 0) },
  uRingOn: { value: 0 },
  /** What happens on the road, along it: heat, frost, steps and slime in one row, the jump and the char in the next. See living.ts. */
  uLive: { value: null as DataTexture | null },
  uPhase: { value: 0 },
  uMood: { value: 0 },
  uDanger: { value: 0 },
  uVeinA: { value: new Color('#14d8c4') },
  uVeinB: { value: new Color('#2aa6f0') },
  /** Waves of light running along the road: where the front is, how strong, and which way it goes. */
  uShock: { value: Array.from({ length: 3 }, () => new Vector4(-99, 0, 0, 1)) },
  uShockC: { value: Array.from({ length: 3 }, () => new Vector3()) },
  clockK: clock,
})

/** The road on the metal, and the metal under it, which can rise. */
export class Road {
  readonly meshes: Array<Mesh> = []
  private reach: Uint8Array
  private readonly tex: DataTexture
  private readonly junk: Array<{ dispose: () => void }> = []
  private readonly rim: BufferAttribute | InterleavedBufferAttribute

  readonly part: Part
  readonly route: Route
  readonly uniforms: ReturnType<typeof roadUniforms>
  constructor(part: Part, route: Route, look: Look, uniforms: ReturnType<typeof roadUniforms>) {
    this.part = part
    this.route = route
    this.uniforms = uniforms
    this.reach = new Uint8Array(route.count)
    const tex = (this.tex = new DataTexture(this.reach, route.count, 1, RedFormat, UnsignedByteType))
    tex.minFilter = tex.magFilter = LinearFilter
    tex.unpackAlignment = 1
    tex.needsUpdate = true

    const top = this.strip(
      [-1, -0.93, -0.7, -0.35, 0, 0.35, 0.7, 0.93, 1].map((x) => x * HALF),
      0.045,
      true,
    )
    // Only the side that faces us is drawn, or the road on the far side shows as crumbs along the edge.
    const facing = new Vector3().crossVectors(route.b[0]!, route.t[0]!).dot(route.n[0]!) > 0 ? FrontSide : BackSide
    const road = look.lit(
      {
        color: '#ffffff',
        roughness: 0.5,
        metalness: 0,
        envMapIntensity: 0.7,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        side: facing,
      },
      { key: 'line-road', more: (f, v) => [this.roadFragment(f), this.lift(v, true)] },
    )
    this.rim = top.getAttribute('position')
    this.add(top, road, 1)
    // Through the metal it is a dotted line.
    const ghost = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: `attribute vec3 aAt; uniform float uU; varying float vS, vX; void main(){ vS = aAt.x; vX = aAt.y / ${HALF}; vec4 q = modelViewMatrix * vec4(position, 1.); q.xyz *= 1. - 1.1 * uU / length(q.xyz); gl_Position = projectionMatrix * q; }`,
      fragmentShader: `uniform float uLen, clockK; varying float vS, vX; void main(){ if (abs(vX) > .34 || fract((vS - clockK * .8) / 1.1) > .5) discard; vec3 c = mix(vec3(.1, .75, 1.), vec3(1., .32, .16), smoothstep(.5, 1., vS / uLen)); gl_FragColor = vec4(c, .34); }`,
      blending: CustomBlending,
      blendSrc: SrcAlphaFactor,
      blendDst: OneMinusSrcAlphaFactor,
      depthWrite: false,
      depthFunc: GreaterDepth,
      side: DoubleSide,
    })
    const under = this.add(top, ghost, 2)
    under.castShadow = under.receiveShadow = false

    // The ground beside it, only there while it is higher than it should be.
    const bed = this.strip(
      [-1, -0.86, -0.7, -0.55, -0.4, -0.26, -0.12, 0, 0.12, 0.26, 0.4, 0.55, 0.7, 0.86, 1].map((x) => x * WIDE),
      -0.02,
      false,
    )
    const metal = look.lit(
      { color: METAL.color, metalness: METAL.metalness, roughness: METAL.roughness, side: DoubleSide },
      {
        marks: 1,
        key: 'line-bed',
        more: (f, v) => [
          f
            .replace(
              '#include <clipping_planes_fragment>',
              '#include <clipping_planes_fragment>\nif (vUp < .035) discard;',
            )
            .replace('#include <common>', `#include <common>\nvarying float vUp, vS, vX, vAir;\n${SPECTRUM}`)
            .replace(
              '#include <color_fragment>',
              `#include <color_fragment>\nif (vAir > .02) discard;\ndiffuseColor.rgb *= mix(vec3(1.), .55 + .8 * spectrum(vUp * .8 + vX * .18 + vS * .1), smoothstep(.1, .55, vUp));`,
            )
            .replace(
              '#include <emissivemap_fragment>',
              '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.55, .9, 1.) * smoothstep(.62, .95, vUp) * .5;',
            ),
          this.lift(v),
        ],
      },
    )
    this.add(bed, metal, 1)
    this.build(look)
  }

  /** Decks where there is no metal, what holds them, and the mouths of tunnels. A deck rises with the road on it. */
  private build(look: Look) {
    const { solid, decks, at, holes } = this.route.works
    const shape = (pos: Float32Array) => {
      const g = new BufferGeometry().setAttribute('position', new BufferAttribute(pos, 3))
      g.computeVertexNormals()
      return g
    }
    if (decks !== 0) {
      const g = shape(solid.subarray(0, decks * 3))
      const along = new Float32Array(decks * 3)
      at.forEach((s, i) => (along[i * 3] = s))
      g.setAttribute('aAt', new BufferAttribute(along, 3))
      g.setAttribute('aTan', new BufferAttribute(new Float32Array(decks * 3), 3))
      this.add(
        g,
        look.lit({ ...DECKS, side: DoubleSide }, { key: 'line-deck', more: (f, v) => [f, this.lift(v)] }),
        1,
      ).castShadow = true
    }
    if (solid.length > decks * 3) {
      this.add(
        shape(solid.subarray(decks * 3)),
        look.lit({ ...STEEL, side: DoubleSide }, { key: 'line-steel' }),
        1,
      ).castShadow = true
    }
    if (holes.length !== 0) {
      this.add(shape(holes), new MeshBasicMaterial({ color: '#05070f', side: DoubleSide }), 1).receiveShadow = false
    }
  }

  /** From now on this is the road that is drawn. */
  take() {
    const { uU, uLen, uReach, uReachOn, uAlarm, uRingOn, uSw } = this.uniforms
    uU.value = this.route.u
    uLen.value = this.route.length
    uReach.value = this.tex
    uReachOn.value = uAlarm.value = uRingOn.value = 0
    for (const w of uSw.value) {
      w.set(-99, 0, 1, 0)
    }
  }

  private add(g: BufferGeometry, m: MeshStandardMaterial | MeshBasicMaterial | ShaderMaterial, order: number) {
    if (!(m instanceof ShaderMaterial || m instanceof MeshBasicMaterial)) {
      const base = m.onBeforeCompile.bind(m)
      m.onBeforeCompile = (s, r) => {
        Object.assign(s.uniforms, this.uniforms)
        base(s, r)
      }
    }
    const mesh = new Mesh(g, m)
    // Straight after the part, before anything that stands on it.
    mesh.renderOrder = order - 9
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    this.meshes.push(mesh)
    this.junk.push(g, m)
    return mesh
  }

  /** A strip along the road: the road itself, `painted` on whatever it lies on, or the ground beside it. aAt is (along, across, how far off the metal). */
  private strip(across: Array<number>, lift: number, painted: boolean) {
    const { route, part } = this
    const { u, count } = route
    const r = BALL * u
    const w = across.length
    const pos = new Float32Array(count * w * 3)
    const nor = new Float32Array(count * w * 3)
    const tan = new Float32Array(count * w * 3)
    const at = new Float32Array(count * w * 3)
    const ray = new Ray()
    const q = new Vector3()
    const p = new Vector3()
    const near = { point: new Vector3(), distance: 0, faceIndex: 0 }
    for (let i = 0; i < count; i++) {
      const n = route.n[i]!
      const on = route.bed[i]
      const edge = route.bed.subarray(Math.max(0, i - 4), i + 5).includes(WALL)
      across.forEach((x, k) => {
        const o = (i * w + k) * 3
        if (painted) {
          q.copy(route.p[i]!).addScaledVector(route.b[i]!, x * u)
          p.copy(q)
          if (edge && on !== DECK) {
            // The nearest metal: over an edge the road bends, it never cuts the corner.
            if (part.bvh.closestPointToPoint(q.addScaledVector(n, 0.5 * u), near, 0, u)) {
              p.copy(near.point)
            }
          } else if (on === ON_METAL) {
            ray.origin.copy(q).addScaledVector(n, 0.3 * u)
            ray.direction.copy(n).negate()
            const hit = firstHit(part.bvh, ray, DoubleSide, 0, 0.6 * u)
            if (hit) {
              p.copy(hit.point)
            }
          }
          p.addScaledVector(n, lift * u).toArray(pos, o)
          n.toArray(nor, o)
          route.t[i]!.toArray(tan, o)
          at.set([i * STEP, x, 0], o)
          return
        }
        q.copy(route.c[i]!).addScaledVector(route.b[i]!, x * u)
        let air = on === DECK || on === INSIDE ? 1 : 0
        // A wall beside the road.
        if (air === 0 && Math.abs(x) > 0.2) {
          ray.origin.copy(route.c[i]!)
          ray.direction.copy(route.b[i]!).multiplyScalar(Math.sign(x))
          if (firstHit(part.bvh, ray, DoubleSide, 0, Math.abs(x) * u) !== null) {
            air = 1
          }
        }
        ray.origin.copy(q)
        ray.direction.copy(n).negate()
        const hit = firstHit(part.bvh, ray, DoubleSide, 0, r * 2)
        const deep = hit ? hit.distance : 1e9
        if (hit && deep < r * 1.45) {
          p.copy(hit.point)
        } else {
          p.copy(q).addScaledVector(n, -r)
          if (deep > r * 1.45 && Math.abs(x) > HALF) {
            air = 1
          }
        }
        p.addScaledVector(n, lift * u)
        p.toArray(pos, o)
        n.toArray(nor, o)
        route.t[i]!.toArray(tan, o)
        at.set([i * STEP, x, air], o)
      })
    }
    const index: Array<number> = []
    for (let i = 0; i + 1 < count; i++) {
      for (let k = 0; k + 1 < w; k++) {
        const a = i * w + k
        index.push(a, a + 1, a + w, a + w, a + 1, a + w + 1)
      }
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(pos, 3))
    g.setAttribute('normal', new BufferAttribute(nor, 3))
    g.setAttribute('aTan', new BufferAttribute(tan, 3))
    g.setAttribute('aAt', new BufferAttribute(at, 3))
    g.setIndex(index)
    return g
  }

  /** Vertex side of the swell: up along the normal, and the light turns with the slope. Where the road jumps under a big one, `bumpy`. */
  private lift(v: string, bumpy = false) {
    return v
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 aAt, aTan; uniform vec4 uSw[${SWELLS}]; uniform float uU, uLen; varying float vS, vX, vUp, vAir;
        ${bumpy ? 'uniform sampler2D uLive;' : ''}
        float swellAt(float s){ float h = 0.; for (int i = 0; i < ${SWELLS}; i++) { float d = (s - uSw[i].x) / uSw[i].z; d *= d > 0. ? .55 : 1.25; h += uSw[i].y * exp(-d * d); } return h; }`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        float fall = 1. - smoothstep(.35, 1., abs(aAt.y) / ${WIDE.toFixed(2)});
        float hh = swellAt(aAt.x) * fall;
        float slope = (swellAt(aAt.x + .06) - swellAt(aAt.x - .06)) / .12 * fall;
        objectNormal = normalize(objectNormal - aTan * slope);
        vS = aAt.x; vX = aAt.y / ${HALF}; vUp = hh; vAir = aAt.z;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${bumpy ? 'hh += texture2D(uLive, vec2((aAt.x * 4. + .5) / (uLen * 4.), .75)).r * .06;' : ''}
        transformed += normal * hh * uU;`,
      )
  }

  private roadFragment(f: string) {
    return f
      .replace('#include <common>', `#include <common>\n${ROAD_COMMON}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${ROAD_COLOR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${ROAD_ROUGH}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${ROAD_NORMAL}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${ROAD_EMISSIVE}`)
  }

  /** Where the edge of the road is at a sample, on the metal: `side` is -1 or 1, `k` how far in from the edge, 0 to 3. */
  edge(i: number, side: number, out: Vector3, k = 1) {
    return out.fromBufferAttribute(this.rim, i * 9 + (side < 0 ? k : 8 - k))
  }

  /** Which part of the road a place covers, or null for none. */
  show(reach: ((i: number) => boolean) | null) {
    this.uniforms.uReachOn.value = reach ? 1 : 0
    if (!reach) {
      return
    }
    for (let i = 0; i < this.reach.length; i++) {
      this.reach[i] = reach(i) ? 255 : 0
    }
    this.tex.needsUpdate = true
  }

  /** How high the ground stands here right now, in u. */
  swell(s: number) {
    let h = 0
    for (const w of this.uniforms.uSw.value) {
      if (w.y < 0.01) {
        continue
      }
      let d = (s - w.x) / w.z
      d *= d > 0 ? 0.55 : 1.25
      h += w.y * Math.exp(-d * d)
    }
    return h
  }

  dispose() {
    this.tex.dispose()
    for (const j of this.junk) {
      j.dispose()
    }
  }
}

/** Where something on the road is: feet, up and ahead. */
export class Spot {
  p = new Vector3()
  n = new Vector3()
  t = new Vector3()
  b = new Vector3()
  q = new Quaternion()
}
export const along = (route: Route, s: number, side: number, out: Spot) => {
  const f = clamp(s / STEP, 0, route.count - 1.001)
  const i = Math.floor(f)
  const k = f - i
  out.n.lerpVectors(route.n[i]!, route.n[i + 1]!, k).normalize()
  out.t.lerpVectors(route.t[i]!, route.t[i + 1]!, k).normalize()
  out.b.crossVectors(out.t, out.n).normalize()
  out.p
    .lerpVectors(route.p[i]!, route.p[i + 1]!, k)
    .addScaledVector(out.b, side * route.u)
    .addScaledVector(out.n, 0.05 * route.u)
  return out
}
