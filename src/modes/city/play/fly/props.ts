/** Shapes the flying games put in the air: nuts, parachutes, drums, rings and the other things to fly through or collect. */

import { must } from '../../../../core/must'
import {
  type BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  InstancedMesh,
  Matrix4,
  Path,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Shape,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from 'three'
import { paint, type Uniforms } from '../../render/kit'
import { box, merge, slab } from '../../render/models'
import { quick } from '../../render/resolve'
import type { World } from '../../world/world'
import type { Solid } from '../solid'
import type { Steps } from '../../plan/pace'
import { beside, clerk, jumper } from './flyer'
import { WHITE } from './hangar-parts'

const hexShape = (r: number, hole: number) => {
  const s = new Shape()
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    if (i !== 0) {
      s.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    } else {
      s.moveTo(r, 0)
    }
  }
  const h = new Path()
  h.absarc(0, 0, hole, 0, Math.PI * 2, true)
  s.holes.push(h)
  return s
}
/** Small change: a hex nut of gold, facing x. */
export const nut = () =>
  paint(
    new ExtrudeGeometry(hexShape(0.21, 0.115), {
      depth: 0.12,
      bevelEnabled: true,
      bevelSize: 0.02,
      bevelThickness: 0.02,
      bevelSegments: 1,
      curveSegments: 10,
    })
      .translate(0, 0, -0.06)
      .rotateY(Math.PI / 2),
    '#ffb81f',
    1.1,
  )
/** The big one, to fly through. Hangs from two balloons. `r` is the clear hole. */
export const bigNut = (r: number, color = '#c9d0d6') =>
  merge([
    paint(
      new ExtrudeGeometry(hexShape(r * 1.75, r), {
        depth: 1.5,
        bevelEnabled: true,
        bevelSize: 0.12,
        bevelThickness: 0.12,
        bevelSegments: 1,
        curveSegments: 28,
      })
        .translate(0, 0, -0.75)
        .rotateY(Math.PI / 2)
        .rotateX(Math.PI / 6),
      color,
    ),
    ...[-0.5, 0, 0.5].map((x) =>
      paint(new RingGeometry(r * 0.965, r * 1.001, 40).rotateY(Math.PI / 2).translate(x, 0, 0), '#8d949a'),
    ),
    paint(new RingGeometry(r * 1.02, r * 1.09, 40).rotateY(Math.PI / 2).translate(0.89, 0, 0), '#ff8a2a', 2.2),
    paint(new RingGeometry(r * 1.02, r * 1.09, 40).rotateY(-Math.PI / 2).translate(-0.89, 0, 0), '#ff8a2a', 2.2),
  ])
/** What pilots come down with, and the pilot. */
export const chute = () => {
  const wedge = (i: number, inside: number) =>
    paint(
      new SphereGeometry(1, 3, 6, (i / 10) * Math.PI * 2, Math.PI / 5, 0, 1.2)
        .rotateX(Math.PI / 2)
        .scale(inside, 0.98, 0.72)
        .translate(0, 0, 0.4),
      i % 2 !== 0 ? '#f3efe4' : '#e8622c',
    )
  const bar = (a: [number, number, number], b: [number, number, number], r: number, color: string) => {
    const [from, to] = [new Vector3(...a), new Vector3(...b)]
    const d = to.clone().sub(from)
    return paint(
      new CylinderGeometry(r, r, d.length(), 4)
        .applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()))
        .translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2),
      color,
    )
  }
  /** From the hands up to the edge, five on a side. */
  const line = (s: number, i: number) => {
    const a = s * (0.32 + i * 0.63)
    return bar([0.024, s * 0.084, -0.625], [Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0.66], 0.006, '#e8e2d2')
  }
  return beside(
    merge([
      ...Array.from({ length: 10 }, (_, i) => wedge(i, 0.98)),
      ...Array.from({ length: 10 }, (_, i) => wedge(i, -0.97)),
      ...[-1, 1].flatMap((s) => [0, 1, 2, 3, 4].map((i) => line(s, i))),
    ]),
    jumper(-0.8, 0.36),
  )
}
/** A drum in which chips burn that should not. */
export const drum = () =>
  merge([
    paint(new CylinderGeometry(0.24, 0.24, 0.62, 14).rotateX(Math.PI / 2).translate(0, 0, 0.31), '#3d5a80'),
    ...[0.12, 0.31, 0.5].map((z) =>
      paint(new CylinderGeometry(0.252, 0.252, 0.03, 14).rotateX(Math.PI / 2).translate(0, 0, z), '#2c4260'),
    ),
    paint(new CircleGeometry(0.22, 14).translate(0, 0, 0.625), '#ff7a1a', 3.4),
    slab(0.42, 0.1, 0, 0.3, 0.3, 0.24, 0.24, 0.14, '#8d949a'),
  ])
/** Shop air: a ring of nozzles that blows whoever comes through it on their way. Blows along x. */
export const blower = () =>
  merge([
    paint(new TorusGeometry(1, 0.055, 8, 40).rotateY(Math.PI / 2), '#e9f4ff', 1.2),
    paint(new TorusGeometry(1.07, 0.09, 8, 40).rotateY(Math.PI / 2).translate(-0.1, 0, 0), '#3f7fb5'),
    ...Array.from({ length: 8 }, (_, i) =>
      paint(
        new CylinderGeometry(0.035, 0.085, 0.34, 8)
          .rotateZ(-Math.PI / 2 + 0.2)
          .translate(0.06, 1, 0)
          .rotateX((i / 8) * Math.PI * 2),
        i % 2 !== 0 ? '#e8622c' : '#c9d0d6',
      ),
    ),
  ])
/** How far somebody got. */
export const flag = (color: string) =>
  merge([
    box(0, 0, 0, 0.05, 0.05, 1.7, '#e8e2d2'),
    slab(0, 0.42, 1.18, 0.03, 0.8, 0.03, 0.3, 0.5, color),
    paint(new SphereGeometry(0.06, 8, 6).translate(0, 0, 1.73), '#e8e2d2'),
  ])
/** Where to come down: rings, a hole and a flag. */
export const bull = (r: number) =>
  merge(
    [1, 0.8, 0.6, 0.4, 0.2]
      .map((k, i) =>
        paint(new CircleGeometry(r * k, 36).translate(0, 0, 0.03 + i * 0.006), i % 2 !== 0 ? WHITE : '#e8622c'),
      )
      .concat([
        box(r + 0.1, 0, 0, 0.05, 0.05, 2.2, '#e8e2d2'),
        slab(r + 0.1, 0.42, 1.75, 0.03, 0.8, 0.03, 0.5, 0.42, '#e8622c'),
      ]),
  )
export const rope = (long: number) =>
  paint(new CylinderGeometry(0.025, 0.025, long, 5).rotateX(Math.PI / 2).translate(0, 0, long / 2), '#d8c8a0')
/** For what comes by air. */
export const mailbox = () =>
  merge([
    box(0, 0, 0, 0.12, 0.12, 0.95, '#6e4a30'),
    box(0, 0, 0.95, 0.42, 0.86, 0.34, '#3f7fb5'),
    slab(0, 0, 1.29, 0.42, 0.86, 0.17, 0.2, 0.86, '#3f7fb5'),
    box(0, 0.435, 0.99, 0.34, 0.02, 0.3, '#1d2430'),
    box(0.24, -0.1, 1.1, 0.04, 0.06, 0.42, '#e8622c'),
    box(0.24, 0.02, 1.4, 0.04, 0.26, 0.14, '#e8622c'),
  ])
/** The window where drawings are handed in. Faces x; the opening is 3 wide and 2 high, its middle at z 2.4. */
export const window_ = () =>
  beside(
    clerk(-0.98, 0.72, 1.45, 1.36),
    merge([
      // A desk, and what came in before.
      box(-0.6, 0.72, 1.35, 0.34, 1.3, 0.24, '#8a6242'),
      box(-0.6, 0.72, 1.59, 0.42, 1.38, 0.03, '#6e4a30'),
      box(-0.58, 0.3, 1.62, 0.24, 0.3, 0.05, '#f3e7cf'),
      box(-0.56, 1.12, 1.62, 0.12, 0.12, 0.11, '#e8622c'),
      box(-0.9, 0, 0, 2, 5, 1.35, '#e9e1cf'),
      box(-0.9, 0, 3.45, 2, 5, 0.9, '#e9e1cf'),
      box(-0.9, 2, 1.35, 2, 1, 2.1, '#e9e1cf'),
      box(-0.9, -2, 1.35, 2, 1, 2.1, '#e9e1cf'),
      box(-1.85, 0, 1.35, 0.1, 3, 2.1, '#2c4260'),
      box(0.3, 0, 1.25, 0.7, 3.4, 0.12, '#6e4a30'),
      slab(-0.7, 0, 4.35, 2.8, 5.6, 1.6, 4.6, 0.7, '#c4502c'),
      ...[1.5, -1.5].map((y) => box(0.12, y, 1.35, 0.06, 0.1, 2.1, '#6e4a30')),
      box(0.12, 0, 3.4, 0.06, 3.1, 0.1, '#6e4a30'),
      box(0.14, 0, 3.62, 0.05, 3.6, 0.5, '#ffcf87', 2.05),
      box(0.13, 0, 3.55, 0.03, 3.8, 0.64, '#2b2f36'),
    ]),
  )

/** Warm air, to be seen: faint streaks that climb. One mesh for all of them. */
export class Columns {
  readonly mesh: InstancedMesh<BufferGeometry, ShaderMaterial>
  readonly u: Uniforms
  readonly list: Array<{ x: number; y: number; z: number; r: number; high: number }>
  constructor(
    u: Uniforms,
    list: Array<{ x: number; y: number; z: number; r: number; high: number }>,
    color: [number, number, number] = [1, 0.86, 0.6],
    far = 1,
  ) {
    this.u = u
    this.list = list
    const g = new CylinderGeometry(1, 1, 1, 28, 10, true).rotateX(Math.PI / 2).translate(0, 0, 0.5)
    const m = quick(
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        uniforms: { uTime: u.uTime, light: { value: new Vector3(...color) }, sun: u.uSunCol, far: { value: far } },
        vertexShader: `varying vec2 vU; varying float vF, vN, vH, vD; uniform float uTime; void main(){ vU = uv; vec3 p = position; float w = 1. + .18 * p.z + .05 * sin(p.z * 9. - uTime * 2.4 + instanceMatrix[3].x); p.xy *= w; vH = length(instanceMatrix[2].xyz); vN = fract(instanceMatrix[3].x * .37 + instanceMatrix[3].y * .11);
        vec4 q = modelMatrix * instanceMatrix * vec4(p, 1.); vec3 n = normalize(vec3(position.xy, 0.)); vec3 v = normalize(cameraPosition - q.xyz); vF = abs(dot(n, v)); vD = distance(cameraPosition.xy, instanceMatrix[3].xy); gl_Position = projectionMatrix * viewMatrix * q; }`,
        fragmentShader: `varying vec2 vU; varying float vF, vN, vH, vD; uniform float uTime, far; uniform vec3 light; uniform vec3 sun;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        void main(){ float z = vU.y * vH, a = vU.x * 22., c = floor(a), s = h(vec2(c, vN * 90.)), t = fract(z * (.05 + .05 * s) - uTime * (.3 + .35 * s) + s * 7.);
          float line = smoothstep(.5, .1, abs(fract(a) - .5)) * smoothstep(0., .12, t) * smoothstep(.62, .2, t) * step(.35, s);
          float o = line * .5 * smoothstep(0., .06, vU.y) * smoothstep(1., .45, vU.y) * (.35 + .65 * vF) * mix(1., far, smoothstep(30., 95., vD)) * mix(.3, 1., smoothstep(3., 14., vD)); if (o < .01) discard; gl_FragColor = vec4(light * (.5 + sun * .55), o); }`,
      }),
    )
    this.mesh = new InstancedMesh(g, m, Math.max(1, list.length))
    const m_ = new Matrix4()
    list.forEach((c, i) =>
      this.mesh.setMatrixAt(i, m_.compose(new Vector3(c.x, c.y, c.z), new Quaternion(), new Vector3(c.r, c.r, c.high))),
    )
    this.mesh.count = list.length
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 6
  }
  /** One of them gets thinner. */
  thin(i: number, k: number) {
    const c = this.list[i]
    if (!c) {
      return
    }
    this.mesh.setMatrixAt(
      i,
      new Matrix4().compose(
        new Vector3(c.x, c.y, c.z),
        new Quaternion(),
        new Vector3(c.r * (0.15 + 0.85 * k), c.r * (0.15 + 0.85 * k), Math.max(0.01, c.high * k)),
      ),
    )
    this.mesh.instanceMatrix.needsUpdate = true
  }
  end() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
/** Words on a board. */
export const board = (text: string, w = 512, h = 72, back = '#ffcf87', ink = '#2b2f36') => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
  const g = must(c.getContext('2d'))
  g.fillStyle = back
  g.fillRect(0, 0, w, h)
  g.fillStyle = ink
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = '800 46px "Helvetica Neue", Arial, sans-serif'
  g.fillText(text, w / 2, h / 2 + 3, w - 30)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  return t
}
export const flatBoard = (w: number, h: number) => new PlaneGeometry(w, h).rotateX(Math.PI / 2).rotateZ(Math.PI / 2)

// ---------------------------------------------------------------- where things may stand

export interface Site {
  x: number
  y: number
  z: number
  what: string
  /** How even it is there, for that far round. */ flat: boolean
}
const DOWN = new Vector3(0, 0, -1)
/** What the sky sees, all over the part: points to stand things on. */
export function* survey(world: World, solid: Solid, out: Array<Site>): Steps {
  const { min, max } = world.part
  const step = Math.max(max.x - min.x, max.y - min.y) / 46
  const p = new Vector3()
  const down = (x: number, y: number) => solid.ray(p.set(x, y, max.z + 90), DOWN, 400, 0.1)
  let n = 0
  for (let x = min.x + step * 0.6; x < max.x; x += step) {
    for (let y = min.y + step * 0.6; y < max.y; y += step) {
      if (++n % 24 === 0) {
        yield
      }
      const h = down(x, y)
      if (!h) {
        continue
      }
      const w = solid.water(x, y)
      const s: Site = { x, y, z: h.z, what: h.what, flat: h.nz > 0.97 }
      if (w > h.z) {
        s.z = w
        s.what = 'water'
      }
      if (s.flat) {
        for (const [a, b] of [
          [1.1, 0],
          [-1.1, 0],
          [0, 1.1],
          [0, -1.1],
        ] as const) {
          const q = down(x + a, y + b)
          if (!q || Math.abs(q.z - h.z) > 0.2) {
            s.flat = false
            break
          }
        }
      }
      out.push(s)
    }
  }
}
