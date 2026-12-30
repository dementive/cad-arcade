// Everything there is to see in a round. The rules are in `sim.ts`; this only shows what they say.
import { must } from '../../core/must'
import {
  type Ray,
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  DynamicDrawUsage,
  FloatType,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  RGBAFormat,
  RingGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TubeGeometry,
  CatmullRomCurve3,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { MeshBVH } from 'three-mesh-bvh'
import { breathe } from '../../core/Loading'
import { raycast } from '../../core/surface'
import { drawBench, makeShop } from '../kart/look'
import type { FitMap } from './map'
import { first, indirect } from './spread'
import { along, archOf, Roads } from './paths'
import { MOST_SIDES, type Side } from './sides'
import { type Game, type Happening, NOBODY, YOU } from './sim'
import { HEAD_V, PLACE_V, HEAD_F, personShape, makeLight } from './shading'
import { Arrow } from './arrow'

const GAP = 34
const m_ = new Matrix4()
const q_ = new Quaternion()
const s_ = new Vector3()
const p_ = new Vector3()
const u_ = new Vector3()
const o_ = new Vector3()
const r_ = new Vector3()
const v2_ = new Vector2()
const TILT = new Quaternion()
const FORE = new Vector3(0, 1, 0)
const c_ = new Color()
const ZERO = new Matrix4().makeScale(0, 0, 0)

interface Bit {
  p: Vector3
  v: Vector3
  g: Vector3
  life: number
  max: number
  size: number
}
const FIGURES = 700
const BITS = 420

/** Everything you see. The rules are in `sim.ts`; this only shows what they say. */
export class World {
  readonly scene = new Scene()
  readonly roads: Roads
  tris!: MeshBVH
  private readonly keep: Array<{ dispose: () => void }> = []
  private readonly cells: Float32Array
  private readonly cellsMap: DataTexture
  private readonly paint = new Float32Array((MOST_SIDES + 1) * 4)
  private readonly paintMap: DataTexture
  readonly colors: Array<Color> = []
  /** Lit up, in trouble, feature, would be taken: what `play.ts` wants shown, by cell. */
  readonly mood: { lit: Float32Array; trouble: Float32Array; group: Float32Array; plan: Float32Array }
  /** How far the paint has to run from each side of a cell to cover all of it. */
  private reach: Float32Array
  private readonly time = { value: 0 }
  private people!: InstancedMesh
  private poles!: InstancedMesh
  private cloth!: InstancedMesh
  private flagAt = new Int16Array(MOST_SIDES).fill(-1)
  private raise = new Float32Array(MOST_SIDES)
  private bits: Array<Bit | null> = Array.from({ length: BITS }, () => null)
  private bitMesh!: InstancedMesh
  private nextBit = 0
  private bench!: Group
  private fill!: DirectionalLight
  private rings: InstancedMesh | null = null
  /** For each ring, the cell at the other end of its hole. */
  private readonly ringsOther: Array<number> = []
  arrow!: Arrow
  readonly floor: number
  game: Game | null = null
  /** The other side of the part, in a corner of the screen. */
  private readonly far: WebGLRenderTarget
  private readonly farCamera = new PerspectiveCamera(34, 1.4, 5, 5200)
  private readonly farScene = new Scene()
  private readonly farView = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private beat = 0

  readonly gl: WebGLRenderer
  readonly map: FitMap
  private constructor(gl: WebGLRenderer, map: FitMap) {
    this.gl = gl
    this.map = map
    const n = map.cells.length
    this.roads = new Roads(map)
    this.floor = map.part.min.z - GAP
    this.cells = new Float32Array(n * 3 * 4)
    this.cellsMap = new DataTexture(this.cells, n, 3, RGBAFormat, FloatType)
    this.paintMap = new DataTexture(this.paint, MOST_SIDES + 1, 1, RGBAFormat, FloatType)
    const floats = () => new Float32Array(n)
    this.mood = { lit: floats(), trouble: floats(), group: floats(), plan: floats() }
    this.reach = Float32Array.from(map.cells, () => 1)
    this.far = new WebGLRenderTarget(520, 372, { samples: 4, minFilter: LinearFilter, magFilter: LinearFilter })
    this.keep.push(this.cellsMap, this.paintMap, this.far)
  }
  /** Everything that takes long, in small bites, so that the page never stands still. */
  static async make(
    gl: WebGLRenderer,
    camera: PerspectiveCamera,
    map: FitMap,
    step: (what: string, done: number) => void,
    gone: () => boolean,
  ): Promise<World | null> {
    const w = new World(gl, map)
    const jobs: Array<[string, () => unknown]> = [
      ['Sweeping the bench', () => w.makeRoom()],
      ['Sweeping the bench', () => w.makeLamps()],
      ['Clamping the part', () => w.makePart()],
      [
        'Clamping the part',
        () => {
          w.bench = w.makeBench()
          w.scene.add(w.bench)
        },
      ],
      ['Handing out flags', () => w.makeThings()],
      ['Handing out flags', () => w.makeFar()],
      ['Warming up the spindle', () => w.compile(camera)],
      ['Warming up the spindle', () => w.warm(0)],
      ['Warming up the spindle', () => w.warm(1)],
      ['Warming up the spindle', () => w.warm(2)],
    ]
    for (const [k, [what, job]] of jobs.entries()) {
      step(what, k / jobs.length)
      await breathe()
      if (gone()) {
        w.dispose()
        return null
      }
      await job()
    }
    return w
  }
  private own<T extends { dispose: () => void }>(x: T) {
    this.keep.push(x)
    return x
  }
  private makeRoom() {
    const shop = this.own(makeShop(this.gl, true))
    shop.dome.material.color.setScalar(0.5)
    shop.dome.position.copy(this.map.part.center)
    this.scene.add(shop.dome)
  }
  private makeLamps() {
    const { part } = this.map
    this.scene.environment = this.own(makeLight(this.gl)).texture
    const sun = new DirectionalLight('#ffe2bd', 2.6)
    const r = part.size.length() * 0.62
    sun.position.copy(part.center).add(new Vector3(-0.55, -0.62, 1).multiplyScalar(400))
    sun.target.position.copy(part.center)
    Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 50, far: 1000 })
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.bias = -0.0006
    sun.shadow.normalBias = 0.6
    sun.shadow.radius = 4
    this.fill = new DirectionalLight('#cfe0ff', 0.9)
    this.scene.add(sun, sun.target, this.fill, this.fill.target, new AmbientLight('#b8c6e8', 0.5))
  }
  private makePart() {
    const { map } = this
    const g = this.own(new BufferGeometry())
    g.setAttribute('position', new BufferAttribute(map.position, 3))
    g.setAttribute('normal', new BufferAttribute(map.normal, 4, true))
    g.setAttribute('aNear', new BufferAttribute(map.near, 4))
    const n = map.owner.length
    const side = new Uint16Array(n * 12)
    const who = new Uint16Array(n * 6)
    for (let i = 0; i < n * 3; i++) {
      const t = (i / 3) | 0
      for (let k = 0; k < 4; k++) {
        side[i * 4 + k] = map.side[t * 4 + k]!
      }
      who[i * 2] = map.owner[t]!
      who[i * 2 + 1] = map.shade[i]!
    }
    g.setAttribute('aSide', new BufferAttribute(side, 4))
    g.setAttribute('aWho', new BufferAttribute(who, 2))
    this.tris = map.tree
      ? MeshBVH.deserialize(map.tree, g, { setIndex: false })
      : new MeshBVH(g, indirect({ maxLeafTris: 12 }))
    const body = new Mesh(g, this.own(this.metal()))
    body.castShadow = body.receiveShadow = true
    // Behind the cut one, so that no light ever shines through a seam.
    const back = new Mesh(
      map.part.geometry,
      this.own(
        new MeshBasicMaterial({ color: '#20242c', polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 }),
      ),
    )
    back.renderOrder = 1
    const lines = this.own(new BufferGeometry())
    lines.setAttribute('position', new BufferAttribute(map.creases, 3))
    this.scene.add(
      body,
      back,
      new LineSegments(lines, this.own(new LineBasicMaterial({ color: '#0d1118', transparent: true, opacity: 0.45 }))),
    )
  }
  private metal() {
    const m = new MeshStandardMaterial({ color: '#c3cad6', metalness: 0.82, roughness: 0.32 })
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, {
        uCells: { value: this.cellsMap },
        uPaint: { value: this.paintMap },
        uTime: this.time,
        uYou: { value: new Color('#2489ff') },
      })
      s.vertexShader = s.vertexShader.replace('#include <common>', HEAD_V).replace('#include <begin_vertex>', PLACE_V)
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', HEAD_F)
        .replace(
          '#include <roughnessmap_fragment>',
          `
          float px = max(length(dFdx(vAt)), length(dFdy(vAt))) + 1e-4;
          // Paint runs in from where they crossed the border, with a wavy front.
          vec4 coat = vNow; vec4 edge = vEdge; float mine = vMine.x;
          float front = 0., fline = 0.;
          if (vFrom.w > 0.) {
            float wave = (n31(vAt * .3) - .5) * 5. + (n31(vAt * .85) - .5) * 1.8;
            float run = vFrom.w - distance(vAt, vFrom.xyz) + wave;
            float in1 = clamp(run / (px * 1.4) + .5, 0., 1.);
            coat = mix(vNow, vNew, in1); edge = mix(vEdge, vEdge2, in1); mine = mix(vMine.x, vMine.y, in1);
            front = in1 * exp(-max(0., run) / 2.6);
            fline = 1. - smoothstep(0., .45 + px * 1.3, abs(run));
          }
          // Cutter marks on the bare metal.
          vec3 an = abs(vFace);
          vec2 q = an.z > .7 ? vAt.xy : an.x > an.y ? vAt.yz : vAt.xz;
          float lane = floor(q.y / 9.);
          vec2 mq = vec2(q.x + lane * 2.7, mod(q.y, 9.) - 4.5);
          float rr = mq.x - sqrt(max(0., 32. - mq.y * mq.y));
          float wr = fwidth(rr);
          float mk = sin(rr * 7.) * (1. - smoothstep(.04, .13, wr)) * .6 + sin(rr * 17.) * (1. - smoothstep(.02, .06, wr)) * .4;
          float smudge = n31(vAt * .11) - .5;
          diffuseColor.rgb *= 1. + mk * .1 + (mod(lane, 2.) - .5) * .05 + smudge * .1;
          float roughnessFactor = roughness + mk * .07 + smudge * .1;
          // The scribed line between two cells is thin; the border between two sides is not to be missed, yours least of all.
          float hair = 1. - smoothstep(max(.16, px * .5), max(.16, px * .5) + px, min(min(vNear.x, vNear.y), min(vNear.z, vNear.w)));
          hair *= 1. - smoothstep(.45, 1.1, px);
          float w = mix(max(.34, px * .8), max(.7, px * 1.7), mine);
          vec4 ls = edge * (1. - smoothstep(vec4(w), vec4(w + px * 1.2), vNear));
          float line = max(max(ls.x, ls.y), max(ls.z, ls.w));
          // At the rim of a thin triangle vNear can come out far below zero, and exp of that is infinite: one such pixel blackens the picture.
          vec4 bs = edge * exp(-max(vNear, 0.) / 2.4);
          float band = max(max(bs.x, bs.y), max(bs.z, bs.w));
          vec3 bare = diffuseColor.rgb;
          diffuseColor.rgb = mix(bare, coat.rgb * (.86 + mk * .05), coat.a * .97);
          diffuseColor.rgb *= 1. - hair * mix(.5, .26, coat.a);
          vec3 ink = mix(coat.a > .5 ? coat.rgb * .16 : vec3(.03, .035, .05), vec3(1.), mine);
          diffuseColor.rgb = mix(diffuseColor.rgb, ink, line * .92);
          roughnessFactor = mix(roughnessFactor, .5 + mk * .05, coat.a);`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          'float metalnessFactor = metalness * (1. - coat.a * .7) * (1. - line * .8);',
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          float rimB = band * (1. - line);
          totalEmissiveRadiance += coat.rgb * coat.a * (.1 + rimB * .55 + mine * (.07 + rimB * .7)) * (1. - line) + bare * (1. - coat.a) * (.1 + .09 * smoothstep(.0, .8, vShade)) * (1. - line);
          totalEmissiveRadiance += vec3(1.) * line * mine * .75;
          totalEmissiveRadiance += (vNew.rgb * front * 1.1 + mix(vNew.rgb, vec3(1.), .6) * fline * 1.3) * vNew.a;
          float beat = .5 + .5 * sin(uTime * 9.);
          vec3 lamp = mix(vec3(1.), coat.rgb, coat.a * .35);
          totalEmissiveRadiance += lamp * vMine.z * (.12 + band * .6);
          totalEmissiveRadiance += lamp * vMood.y * .16;
          // Where your people would go.
          float bars = smoothstep(.35, .5, abs(fract((vAt.x + vAt.y * .8 + vAt.z * .9) * .16 - uTime * .7) - .5) * 2.);
          totalEmissiveRadiance = mix(totalEmissiveRadiance, uYou * (.35 + .75 * bars), vMood.z * .62);
          totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(1.5, .12, .03), vMood.x * (.25 + .6 * beat) * band);`,
        )
        .replace(
          '#include <aomap_fragment>',
          `#include <aomap_fragment>
          float open = smoothstep(.0, .8, vShade);
          reflectedLight.indirectDiffuse *= mix(.3, 1., open);
          reflectedLight.indirectSpecular *= mix(.22, 1., open) * mix(1., .3, coat.a);
          reflectedLight.directSpecular *= mix(1., .45, coat.a);
          // Lit from above paint would go pale: it stays the colour it is.
          reflectedLight.directDiffuse *= mix(1., .62, coat.a);`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
          float lumi = dot(outgoingLight, vec3(.3, .6, .1)); outgoingLight *= lumi > .75 ? (.75 + (lumi - .75) / (1. + (lumi - .75) * 1.6)) / lumi : 1.;
          #include <opaque_fragment>`,
        )
    }
    return m
  }
  private makeBench() {
    const { part } = this.map
    const group = new Group()
    const c = document.createElement('canvas')
    c.width = c.height = 2048
    drawBench(must(c.getContext('2d')))
    const wood = new CanvasTexture(c)
    wood.colorSpace = SRGBColorSpace
    wood.wrapS = wood.wrapT = RepeatWrapping
    wood.repeat.set(2.4, 2.4)
    wood.anisotropy = 8
    const top = new MeshStandardMaterial({
      map: wood,
      roughness: 0.62,
      metalness: 0,
      envMapIntensity: 0.25,
      color: '#6f6a72',
    })
    const plane = new PlaneGeometry(2600, 2600)
    const bench = new Mesh(plane, top)
    bench.position.set(part.center.x, part.center.y, this.floor)
    bench.receiveShadow = true
    group.add(bench)
    this.keep.push(wood, top, plane)
    // It stands on jacks, wherever something is there to stand on.
    const steel = new MeshStandardMaterial({ color: '#8d96a5', metalness: 0.9, roughness: 0.35 })
    this.keep.push(steel)
    const { min, max, center, size } = part
    const feet: Array<Vector3> = []
    const tries = [0.36, 0.28, 0.2, 0.1, 0]
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      for (const k of tries) {
        const from = new Vector3(center.x + sx * size.x * k, center.y + sy * size.y * k, min.z - 5)
        const hit = raycast(part, from, new Vector3(0, 0, 1), size.z + 20)
        if (!hit || hit.normal.z > -0.6 || hit.point.z > max.z - 1) {
          continue
        }
        if (feet.every((f) => Math.hypot(f.x - hit.point.x, f.y - hit.point.y) > 14)) {
          feet.push(hit.point)
        }
        break
      }
    }
    for (const f of feet) {
      const h = f.z - this.floor
      const shape = mergeGeometries([
        new CylinderGeometry(3, 3, h - 6, 20).rotateX(Math.PI / 2).translate(0, 0, (h - 6) / 2 + 3),
        new CylinderGeometry(9, 10.5, 5, 28).rotateX(Math.PI / 2).translate(0, 0, 2.5),
        new CylinderGeometry(4.6, 4.6, 5, 6).rotateX(Math.PI / 2).translate(0, 0, Math.min(h * 0.45, 16)),
        new ConeGeometry(3, 3.4, 20).rotateX(Math.PI / 2).translate(0, 0, h - 1.5),
      ])
      const jack = new Mesh(shape, steel)
      jack.position.set(f.x, f.y, this.floor)
      jack.castShadow = jack.receiveShadow = true
      group.add(jack)
      this.keep.push(shape)
    }
    return group
  }

  private makeThings() {
    const { map } = this
    // Both ends of a through hole glow in the colour of whoever sits at the other end.
    const ends = map.holes.filter((h) => h.depth > 5)
    if (ends.length !== 0) {
      const mat = this.own(
        new MeshBasicMaterial({
          transparent: true,
          opacity: 0.85,
          toneMapped: false,
          side: DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -8,
          depthWrite: false,
        }),
      )
      this.rings = this.own(new InstancedMesh(this.own(new RingGeometry(1.03, 1.26, 36)), mat, ends.length * 2))
      this.rings.instanceColor = new InstancedBufferAttribute(new Float32Array(ends.length * 6).fill(1), 3)
      ends.forEach((h, i) =>
        h.ends.forEach((e, k) => {
          q_.setFromUnitVectors(u_.set(0, 0, 1), e.n)
          must(this.rings, 'rings').setMatrixAt(
            i * 2 + k,
            m_.compose(p_.copy(e.p).addScaledVector(e.n, 0.12), q_, s_.setScalar(h.r)),
          )
        }),
      )
      this.rings.frustumCulled = false
      this.ringsOther.push(...ends.flatMap((h) => [h.ends[1].cell, h.ends[0].cell]))
      this.scene.add(this.rings)
    }
    const straps = map.links
      .filter((l) => l.bridge)
      .map((l) => {
        const [p, q] = must(l.bridge, 'bridge')
        const arch = archOf(p, q, map.cells[l.a]!.n, map.cells[l.b]!.n)
        return new TubeGeometry(
          new CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => arch.point(i / 12).addScaledVector(arch.up, -0.9))),
          28,
          1.5,
          8,
        )
      })
    if (straps.length !== 0) {
      const strap = new Mesh(
        this.own(mergeGeometries(straps)),
        this.own(new MeshStandardMaterial({ color: '#f0b429', metalness: 0.2, roughness: 0.5, emissive: '#7a4b00' })),
      )
      strap.castShadow = true
      this.scene.add(strap)
      straps.forEach((s) => s.dispose())
    }
    const skin = this.own(new MeshStandardMaterial({ roughness: 0.55, metalness: 0, envMapIntensity: 0.8 }))
    skin.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aTint; varying float vTint;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = aTint;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vTint;')
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\nvec3 side = diffuseColor.rgb; diffuseColor.rgb = mix(vec3(.93,.72,.55), side, vTint);',
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance += side * vTint * .35;',
        )
    }
    this.people = new InstancedMesh(this.own(personShape()), skin, FIGURES)
    this.people.instanceColor = new InstancedBufferAttribute(new Float32Array(FIGURES * 3), 3)
    // One flag for each side, where it started, for as long as it lasts.
    const pole = this.own(
      mergeGeometries([
        new CylinderGeometry(0.32, 0.32, 15, 7).rotateX(Math.PI / 2).translate(0, 0, 7.5),
        new SphereGeometry(0.62, 8, 6).translate(0, 0, 15.2),
        new CylinderGeometry(1.5, 1.8, 0.7, 14).rotateX(Math.PI / 2).translate(0, 0, 0.35),
      ]),
    )
    this.poles = new InstancedMesh(
      pole,
      this.own(new MeshStandardMaterial({ color: '#d5dbe6', metalness: 0.9, roughness: 0.25 })),
      MOST_SIDES,
    )
    const flag = this.own(new PlaneGeometry(9.6, 6.6, 12, 4).rotateX(Math.PI / 2).translate(5, 0, 11.3))
    const cloth = this.own(
      new MeshStandardMaterial({ side: DoubleSide, roughness: 0.75, metalness: 0, envMapIntensity: 0.7 }),
    )
    cloth.onBeforeCompile = (s) => {
      s.uniforms.uTime = this.time
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime; varying vec2 vFlag;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vFlag = uv;
          float fx = position.x * .1; float ph = uTime * 5.5 + instanceMatrix[3].x * .3 + instanceMatrix[3].y * .23;
          transformed.y += sin(position.x * .75 - ph) * 1.05 * fx; transformed.z += sin(position.x * .5 - ph * .8) * .35 * fx - fx * fx * .7;`,
        )
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFlag;')
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), step(.42, vFlag.y) * step(vFlag.y, .58) * .85);',
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * .28;',
        )
    }
    this.cloth = new InstancedMesh(flag, cloth, MOST_SIDES)
    this.cloth.instanceColor = new InstancedBufferAttribute(new Float32Array(MOST_SIDES * 3).fill(1), 3)
    this.bitMesh = new InstancedMesh(
      this.own(new IcosahedronGeometry(1, 0)),
      this.own(new MeshBasicMaterial({ toneMapped: false })),
      BITS,
    )
    this.bitMesh.instanceColor = new InstancedBufferAttribute(new Float32Array(BITS * 3).fill(1), 3)
    for (const x of [this.people, this.poles, this.cloth, this.bitMesh]) {
      x.instanceMatrix.setUsage(DynamicDrawUsage)
      x.frustumCulled = false
      for (let i = 0; i < x.count; i++) {
        x.setMatrixAt(i, ZERO)
      }
      this.own(x)
      this.scene.add(x)
    }
    this.arrow = this.own(new Arrow())
    this.scene.add(this.arrow.group)
  }
  /** The picture in the corner: the other side of the part seen through it, so left is left and up is up as on the main screen. */
  private makeFar() {
    const sheet = this.own(
      new ShaderMaterial({
        uniforms: { uMap: { value: this.far.texture } },
        vertexShader: 'varying vec2 vUv2; void main(){ vUv2 = uv; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: `varying vec2 vUv2; uniform sampler2D uMap;
        void main(){
          vec3 c = texture2D(uMap, vec2(1. - vUv2.x, vUv2.y)).rgb; c = c * 1.05 / (1. + c * .32);
          c = mix(c * 12.92, 1.055 * pow(max(c, 1e-4), vec3(1. / 2.4)) - .055, step(.0031308, c));
          gl_FragColor = vec4(c, 1.); }`,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    )
    const quad = new Mesh(this.own(new PlaneGeometry(2, 2)), sheet)
    quad.frustumCulled = false
    this.farScene.add(quad)
  }
  /** Hands the shaders to the graphics chip and lets it get on with them: whoever asks for one too early stands and waits. */
  private async compile(camera: PerspectiveCamera) {
    const { gl } = this
    const was = gl.getRenderTarget()
    // As they are drawn later: into a picture, without the last step for the screen.
    gl.setRenderTarget(this.far)
    const ready = gl.compileAsync(this.scene, camera)
    gl.setRenderTarget(was)
    gl.getContext().flush()
    await ready
    await new Promise((go) => setTimeout(go, 250))
  }
  /** Draws everything once where nobody sees it, a few things at a time, so that nothing is made for the first time during play. */
  private warm(step: number) {
    const { gl, scene } = this
    this.farCamera.position.copy(this.map.part.center).add(p_.set(0, -400, 200))
    this.farCamera.lookAt(this.map.part.center)
    const things = scene.children.filter((c) => c instanceof Mesh || c instanceof Group)
    const seen = things.map((c) => c.visible)
    // First the shadows, then what stands around, then the part itself and the arrow.
    const last = (c: (typeof things)[number]) =>
      c === this.arrow.group ||
      (c instanceof Mesh && c.geometry instanceof BufferGeometry && 'aNear' in c.geometry.attributes)
    things.forEach((c) => {
      c.visible = step === 0 ? c.castShadow && !last(c) : step === 1 ? !last(c) : true
    })
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = step !== 1
    const was = gl.getRenderTarget()
    gl.setRenderTarget(this.far)
    gl.render(scene, this.farCamera)
    if (step > 1) {
      gl.render(this.farScene, this.farView)
    }
    gl.setRenderTarget(was)
    things.forEach((c, i) => {
      c.visible = seen[i]!
    })
    this.arrow.group.visible = false
  }
  /** Now and then a new picture of the far side; drawn into the corner of every frame. */
  drawFar(box: { x: number; y: number; w: number; h: number }, eye: Vector3, target: Vector3) {
    const { gl } = this
    if (this.beat % 9 === 0) {
      this.farCamera.aspect = box.w / box.h
      this.farCamera.updateProjectionMatrix()
      this.farCamera.position.copy(eye)
      this.farCamera.up.set(0, 0, 1)
      this.farCamera.lookAt(target)
      const [bench, people] = [this.bench.visible, this.people.visible]
      this.bench.visible = eye.z > this.floor + 1
      this.people.visible = false
      this.fill.position.copy(eye)
      const clear = gl.autoClear
      gl.autoClear = true
      gl.setRenderTarget(this.far)
      gl.render(this.scene, this.farCamera)
      gl.setRenderTarget(null)
      gl.autoClear = clear
      this.bench.visible = bench
      this.people.visible = people
    }
    const auto = gl.autoClear
    gl.autoClear = false
    gl.setScissorTest(true)
    gl.setViewport(box.x, box.y, box.w, box.h)
    gl.setScissor(box.x, box.y, box.w, box.h)
    gl.render(this.farScene, this.farView)
    gl.setScissorTest(false)
    const size = gl.getDrawingBufferSize(v2_)
    gl.setViewport(0, 0, size.x / gl.getPixelRatio(), size.y / gl.getPixelRatio())
    gl.autoClear = auto
  }

  /** A new round on the same part. */
  reset(game: Game, cast: Array<Side>) {
    this.game = game
    this.bits.fill(null)
    this.colors.length = 0
    this.paint.set([0.6, 0.62, 0.66, 0])
    cast.forEach((s, i) => {
      const c = new Color(s.color)
      this.colors.push(c)
      this.paint.set([c.r, c.g, c.b, 1], (i + 1) * 4)
      this.cloth.setColorAt(i, c)
    })
    must(this.cloth.instanceColor, 'instanceColor').needsUpdate = true
    this.paintMap.needsUpdate = true
    this.flagAt.fill(-1)
    this.raise.fill(0)
    for (const m of Object.values(this.mood)) {
      m.fill(0)
    }
  }

  private burst(p: Vector3, n: Vector3, color: Color, count: number, speed: number, size = 0.7, life = 0.7) {
    for (let i = 0; i < count; i++) {
      const v = new Vector3()
        .randomDirection()
        .addScaledVector(n, 0.9)
        .multiplyScalar(speed * (0.4 + Math.random() * 0.8))
      this.bits[this.nextBit] = {
        p: p.clone().addScaledVector(n, 1),
        v,
        g: n.clone().multiplyScalar(-90),
        life: life * (0.5 + Math.random() * 0.7),
        max: life,
        size: size * (0.5 + Math.random()),
      }
      this.bitMesh.setColorAt(this.nextBit, c_.copy(color).multiplyScalar(1.3))
      this.nextBit = (this.nextBit + 1) % BITS
    }
    must(this.bitMesh.instanceColor, 'instanceColor').needsUpdate = true
  }
  handle(e: Happening) {
    const { cells } = this.map
    if (
      e.type === 'take' &&
      (e.who === YOU || e.before === YOU) &&
      (must(this.game, 'game').hidden[e.cell] ?? 0) === 0
    ) {
      this.burst(cells[e.cell]!.p, cells[e.cell]!.n, this.colors[e.who]!, 7, 30)
    }
    // Somebody is gone: that is worth a little more, whoever did it.
    if (
      e.type === 'out' &&
      this.flagAt[e.who]! >= 0 &&
      (must(this.game, 'game').hidden[this.flagAt[e.who]!] ?? 0) === 0
    ) {
      const c = cells[this.flagAt[e.who]!]!
      this.burst(c.p, c.n, this.colors[e.who]!, 34, 52, 1, 1)
    }
  }

  /** The cell at a point of the screen, by the ray through it. */
  cast(ray: Ray): { cell: number; p: Vector3 } | null {
    const hit = first(this.tris, ray)
    return hit ? { cell: this.map.owner[must(hit.faceIndex, 'faceIndex')]!, p: hit.point } : null
  }
  /** Is there metal between here and the camera? */
  sees(eye: Vector3, p: Vector3) {
    const d = o_.subVectors(p, eye)
    const l = d.length()
    return !raycast(this.map.part, eye, d.divideScalar(l), l - 0.8)
  }

  update(dt: number, camera: PerspectiveCamera, running: boolean, place: (side: number) => number) {
    const { game, map, cells, mood } = this
    if (!game) {
      return
    }
    this.beat++
    this.time.value += dt
    const under = camera.position.z < this.floor + 1
    this.bench.visible = !under
    this.fill.position.copy(camera.position)
    this.fill.target.position.copy(map.part.center)
    this.fill.intensity = under ? 2.1 : 0.8

    // Paint.
    const n = map.cells.length
    const [row1, row2] = [n * 4, n * 8]
    for (let i = 0; i < n; i++) {
      const o = i * 4
      const done = game.done[i]!
      const taker = game.taker[i]!
      cells[o] = game.owner[i]! + 1
      cells[o + 3] = mood.lit[i]!
      if (taker >= 0 && done > 0) {
        if (cells[o + 1] !== taker + 1 || (cells[o + 2] ?? 0) === 0) {
          const link = map.cells[i]!.links.find((l) => l.a === game.via[i] || l.b === game.via[i])
          const from = link
            ? link.bridge
              ? link.a === i
                ? link.bridge[0]
                : link.bridge[1]
              : link.gate
            : map.cells[i]!.p
          cells[row1 + o] = from.x
          cells[row1 + o + 1] = from.y
          cells[row1 + o + 2] = from.z
          this.reach[i] = from.distanceTo(map.cells[i]!.center) + map.cells[i]!.radius + 3.4
        }
        cells[o + 1] = taker + 1
        cells[o + 2] = Math.max(0.01, done * this.reach[i]!)
      } else {
        cells[o + 1] = cells[o + 2] = 0
      }
      cells[row1 + o + 3] = done
      cells[row2 + o] = mood.trouble[i]!
      cells[row2 + o + 1] = mood.group[i]!
      cells[row2 + o + 2] = mood.plan[i]!
    }
    this.cellsMap.needsUpdate = true

    // Flags stand where somebody started, and move house when that is lost.
    for (let s = 0; s < MOST_SIDES; s++) {
      if (s >= game.sides || game.out[s] || (game.count[s] ?? 0) === 0) {
        this.poles.setMatrixAt(s, ZERO)
        this.cloth.setMatrixAt(s, ZERO)
        this.flagAt[s] = -1
        continue
      }
      if (this.flagAt[s]! < 0 || game.owner[this.flagAt[s]!] !== s) {
        this.flagAt[s] = place(s)
        this.raise[s] = 0
      }
      const at = map.cells[Math.max(0, this.flagAt[s]!)]!
      this.raise[s] = Math.min(1, this.raise[s]! + dt * 1.8)
      const r = this.raise[s]!
      const e = r < 0.1 ? 0.001 : 1 + 0.35 * Math.sin((r - 0.1) * 9) * (1 - r) - (1 - (r - 0.1) / 0.9) ** 3
      const big = (s === YOU ? 1.05 : 0.62) + Math.min(0.9, Math.sqrt(game.share(s)) * 1.5)
      this.stand(at.p, at.n, camera)
      m_.compose(at.p, q_, s_.set(big, big, Math.max(0.01, e * big)))
      this.poles.setMatrixAt(s, m_)
      m_.compose(at.p, q_, s_.set(Math.min(1, e) * big, big, Math.max(0.01, e * big)))
      this.cloth.setMatrixAt(s, m_)
    }
    this.poles.instanceMatrix.needsUpdate = this.cloth.instanceMatrix.needsUpdate = true

    // People run up to the front, for as long as there is one.
    let k = 0
    const height = Math.min(6, map.wide * 0.42)
    for (let i = 0; i < n && k < FIGURES - 6; i++) {
      const who = game.taker[i]!
      if (who < 0 || game.done[i]! <= 0 || (game.hidden[i] ?? 0) !== 0 || game.via[i]! < 0) {
        continue
      }
      const road = this.roads.get(game.via[i]!, i)
      const till = road.gate + (1 - road.gate) * Math.min(1, game.done[i]! * 1.05)
      const crowd = who === YOU ? 6 : 4
      const start = road.gate * 0.35
      for (let j = 0; j < crowd; j++) {
        const turn = (((this.time.value * 21) / road.length + j / crowd + ((i * 0.37) % 1)) % 1) * (till - start)
        const s = start + turn
        along(road, s, p_, u_, o_)
        r_.crossVectors(o_, u_)
        const step = this.time.value * 13 + j * 1.7 + i
        p_.addScaledVector(r_, Math.sin(i + j * 2.4) * map.wide * 0.17).addScaledVector(
          u_,
          Math.abs(Math.sin(step)) * 0.8,
        )
        const grow = Math.min(1, turn * 7, (till - s) * 9 + 0.35)
        q_.setFromRotationMatrix(m_.makeBasis(r_, o_, u_)).multiply(TILT.setFromAxisAngle(FORE, Math.sin(step) * 0.14))
        m_.compose(p_, q_, s_.setScalar(height * Math.max(0.05, grow)))
        this.people.setMatrixAt(k, m_)
        this.people.setColorAt(k, this.colors[who]!)
        k++
      }
      if (running && game.owner[i] !== NOBODY && Math.random() < dt * 1.6) {
        along(road, till, p_, u_, o_)
        this.burst(p_.clone(), u_.clone(), c_.set('#fff2c0').clone(), 3, 26, 0.45, 0.45)
      }
    }
    this.people.count = Math.max(1, k)
    if (k === 0) {
      this.people.setMatrixAt(0, ZERO)
    }
    this.people.instanceMatrix.needsUpdate = true
    must(this.people.instanceColor, 'instanceColor').needsUpdate = true

    const step = running ? dt : dt * 0.6
    let any = false
    for (let i = 0; i < BITS; i++) {
      const b = this.bits[i]
      if (!b) {
        continue
      }
      any = true
      b.life -= step
      b.v.addScaledVector(b.g, step)
      b.p.addScaledVector(b.v, step)
      this.bitMesh.setMatrixAt(
        i,
        b.life <= 0 ? ZERO : m_.compose(b.p, q_.identity(), s_.setScalar((b.life / b.max) * b.size)),
      )
      if (b.life <= 0) {
        this.bits[i] = null
      }
    }
    if (any) {
      this.bitMesh.instanceMatrix.needsUpdate = true
    }

    if (this.rings && this.beat % 6 === 0) {
      this.ringsOther.forEach((c, i) => {
        const who = game.owner[c]!
        if (who === NOBODY) {
          c_.setRGB(0.4, 0.44, 0.5)
        } else {
          c_.copy(this.colors[who]!).multiplyScalar(1.4)
        }
        must(this.rings, 'rings').setColorAt(i, c_)
      })
      must(this.rings.instanceColor, 'instanceColor').needsUpdate = true
    }
    this.arrow.update(this.time.value)
  }
  /** Upright on the metal, with the cloth across the view. */
  private stand(p: Vector3, up: Vector3, camera: PerspectiveCamera) {
    r_.setFromMatrixColumn(camera.matrixWorld, 0)
    r_.addScaledVector(up, -r_.dot(up))
    if (r_.lengthSq() < 0.02) {
      r_.crossVectors(up, o_.subVectors(camera.position, p))
    }
    r_.normalize()
    o_.crossVectors(up, r_)
    m_.makeBasis(r_, o_, up)
    q_.setFromRotationMatrix(m_)
  }
  dispose() {
    this.scene.environment = null
    this.gl.shadowMap.autoUpdate = true
    this.keep.forEach((x) => x.dispose())
  }
}
