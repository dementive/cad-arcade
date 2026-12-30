// Everything there is to see in a race. The rules are in `game.ts`; this only shows what they say.
import { must, or } from '../../core/must'
import { regionEdgesGeometry } from '@toolpath/viewer'
import {
  type Vector3,
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  type CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  DynamicDrawUsage,
  EdgesGeometry,
  Euler,
  Group,
  HemisphereLight,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  type PerspectiveCamera,
  PerspectiveCamera as Camera3,
  PlaneGeometry,
  PointLight,
  Quaternion,
  RepeatWrapping,
  RingGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  type WebGLRenderer,
} from 'three'
import { ParticlePool } from '../../core/Particles'
import type { Part } from '../../core/part'
import { raycast } from '../../core/surface'
import { BACKS, backOf, labels, sponsorQuad, sponsorSheet, startArt, tagArt, turnArt, warnArt } from './boards'
import { onRail, type Rail, RIGS } from './camera'
import type { Label } from './features'
import type { Game } from './game'
import type { GameEvent, Kart, Mover, Thing } from './state'
import { drawBench, drawSheet, type Look, makeLook, makeShop, type Open, openAt } from './look'
import { canvasTexture, fluted, hexNut, type KartModel, lump, makeKart, metal, paint, weld } from './models'
import { at, clamp, ease, index, V } from './path'
import { artNumber, artText, type Board, checkBoards, planBoards } from './signs'
import { face, fenceGeometry, legGeometry, roadGeometry, roadShader, slabGeometry, strip } from './road'
import { bananaSkin, loadBanana } from './things'
import { RASTER, type Track } from './track'

/** The models are about 5.4 mm long; the karts are 3. */
const KART = 0.55
/** Seconds of flying over the part before the countdown. */
export const INTRO = 5.6

const ONE = V(1, 1, 1)
const m_ = new Matrix4()
const q_ = new Quaternion()
const r_ = V()
const b_ = V()
const p_ = V()
const v2_ = new Vector2()
const c_ = new Color()
const ITEM_COLORS = { banana: '#ffe14d', nut: '#ff3b5c', coolant: '#3de8ff' }

/** Everything worked out about a course before it can be drawn. */
export interface Ready {
  part: Part
  track: Track
  open: Open
  far: Array<Rail>
  close: Array<Rail>
  labels: Array<Label>
}
type Keep = <X extends { dispose: () => void }>(x: X) => X

export class KartScene {
  readonly scene = new Scene()
  readonly mini = new Scene()
  readonly miniCamera = new Camera3(30, 1, 1, 3000)
  readonly sparks = new ParticlePool(1000)
  models: Array<KartModel> = []
  /** Closer camera. */
  close = false
  camInfo = { hidden: 0, inside: 0, frames: 0 }
  private readonly junk: Array<{ dispose: () => void }> = []
  private readonly look: Look
  private dome!: Mesh
  private readonly lamp = new PointLight('#fff1d6', 0, 60, 1.1)
  private readonly pads: { uTime: { value: number } }
  private boxes!: InstancedMesh
  private boxCores!: InstancedMesh
  private readonly things = new Map<number, Object3D>()
  /** The geometry of each coolant puddle, which is made for it alone. */
  private readonly puddles = new Map<Object3D, BufferGeometry>()
  /** Where each wheel stands on its own kart before the body spins. */
  private readonly homes = new WeakMap<Object3D, [number, number]>()
  /** What the map looks at: the part, pulled towards the rest of the course. */
  private readonly miniAt = V()
  private miniR = 1
  private edges!: BufferGeometry
  private banana: Object3D | null = null
  private nutGeometry!: BufferGeometry
  private readonly flames: Array<Mesh> = []
  private readonly flameMaterial = new MeshBasicMaterial({
    color: '#ffb02e',
    transparent: true,
    opacity: 0.95,
    toneMapped: false,
    blending: AdditiveBlending,
    depthWrite: false,
  })
  private readonly billet = new Group()
  private readonly cut = { value: 0 }
  /** How high the billet stands, as it lies. */
  private tall = 0
  private bulbs: Array<MeshStandardMaterial> = []
  private blobs!: InstancedMesh
  private ring!: Mesh
  private skids!: InstancedMesh
  private skidNext = 0
  private streaks!: InstancedMesh<BufferGeometry, MeshBasicMaterial>
  private readonly streakAt: Array<{ a: number; r: number; z: number; l: number }> = []
  private magnet!: Group
  private readonly movers: Array<{ m: Mover; root: Object3D; spin?: Object3D; stream?: Mesh; last: Vector3 }> = []
  private readonly route: { mesh: Mesh<BufferGeometry, MeshBasicMaterial>; count: number }
  private readonly dots: Array<Mesh> = []
  private readonly offset = V()
  private readonly upNow = V(0, 0, 1)
  private readonly aheadNow = V(1, 0, 0)
  private rigMix = 0
  private fov = 48
  private shake = 0
  private kick = 0
  private started = false
  private time = 0
  private gone = false
  private coolant!: MeshStandardMaterial
  private readonly nutMaterial = new MeshStandardMaterial({
    color: '#ff3b5c',
    emissive: '#ff1238',
    emissiveIntensity: 0.9,
    metalness: 0.8,
    roughness: 0.2,
  })

  readonly gl: WebGLRenderer
  readonly ready: Ready
  readonly game: Game
  constructor(gl: WebGLRenderer, ready: Ready, game: Game) {
    this.gl = gl
    this.ready = ready
    this.game = game
    const keep: Keep = (x) => {
      this.junk.push(x)
      return x
    }
    this.look = makeLook(ready.open)
    this.buildLights(keep, gl)
    this.buildPartAndRoad(keep)
    this.buildWords(keep)
    this.buildStart(keep)
    this.buildPlan(keep)
    this.pads = this.buildPads(keep)
    this.buildLabels(keep)
    this.buildMovers(keep)
    this.buildItems(keep)
    this.buildKarts(keep)
    this.buildEffects(keep)
    this.route = this.buildRoute(keep)
    this.buildMini(keep)
  }

  /** The sky dome, the lights and the one shadow-casting sun. */
  private buildLights(keep: Keep, gl: WebGLRenderer) {
    const { scene } = this
    const { part, track } = this.ready
    const { plan } = track
    const night = plan.night
    const shop = keep(makeShop(gl, night))
    this.dome = shop.dome
    scene.add(shop.dome)
    scene.environment = shop.env
    scene.environmentIntensity = night ? 0.95 : 0.9
    scene.add(new HemisphereLight(night ? '#7d93d8' : '#eaf2ff', night ? '#3a2417' : '#b98c5e', night ? 0.9 : 0.65))
    const sun = new DirectionalLight(night ? '#ffbe78' : '#fff3df', night ? 3.4 : 2.4)
    const reach = part.size.length() * 0.5 + 105
    sun.target.position.copy(part.center)
    sun.position.copy(part.center).addScaledVector((night ? V(0.3, 0.62, 0.95) : V(-0.62, -0.5, 1.15)).normalize(), 420)
    sun.castShadow = true
    sun.shadow.mapSize.set(4096, 4096)
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, bottom: -reach, top: reach, near: 60, far: 900 })
    sun.shadow.bias = -0.0004
    sun.shadow.normalBias = 0.12
    sun.shadow.radius = 2.5
    // Nothing big moves, so the shadows are drawn once.
    sun.shadow.autoUpdate = false
    sun.shadow.needsUpdate = true
    scene.add(sun, sun.target, this.lamp)
  }

  /** The part with its edges, the bench it stands on, the drawing under it and the road. */
  private buildPartAndRoad(keep: Keep) {
    const { scene } = this
    const { part, track } = this.ready
    const { plan } = track
    const night = plan.night
    const { lit } = this.look
    const solid = (g: BufferGeometry, m: MeshStandardMaterial | MeshBasicMaterial, shadow = true) => {
      const mesh = new Mesh(g, m)
      mesh.castShadow = mesh.receiveShadow = shadow
      scene.add(mesh)
      return mesh
    }
    solid(
      part.geometry,
      keep(
        lit(
          {
            color: '#d9dde3',
            metalness: 0.78,
            roughness: 0.36,
            polygonOffset: true,
            polygonOffsetFactor: 1,
            polygonOffsetUnits: 1,
          },
          { marks: 1 },
        ),
      ),
    )
    const edges = keep(regionEdgesGeometry(part.geometry, part.model))
    this.edges = edges
    scene.add(
      new LineSegments(
        edges,
        keep(new LineBasicMaterial({ color: night ? '#0c1020' : '#1d2530', transparent: true, opacity: 0.6 })),
      ),
    )

    // The bench.
    const wood = keep(canvasTexture(2048, 2048, drawBench))
    wood.wrapS = wood.wrapT = RepeatWrapping
    wood.repeat.set(3, 3)
    const bench = solid(
      keep(new PlaneGeometry(2400, 2400)),
      keep(lit({ map: wood, roughness: 0.6, metalness: 0, envMapIntensity: 0.7 })),
    )
    bench.position.set(part.center.x, part.center.y, plan.bench)
    bench.castShadow = false
    for (const skin of track.skins) {
      solid(
        keep(skin.geometry),
        keep(
          lit(
            skin.metal
              ? { vertexColors: true, metalness: 0.88, roughness: 0.33 }
              : { vertexColors: true, metalness: 0, roughness: 0.32 },
          ),
        ),
      )
    }

    // The drawing it is made from, lying under it.
    const sheet = keep(canvasTexture(2048, 1448, drawSheet(part, edges.getAttribute('position').array)))
    const paper = solid(
      keep(new PlaneGeometry(420, 297)),
      keep(
        lit({
          map: sheet,
          color: '#9c9a92',
          roughness: 0.9,
          metalness: 0,
          envMapIntensity: 0.6,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        }),
      ),
    )
    paper.position.set(part.center.x + 18, part.center.y - 26, plan.bench + 0.02)
    paper.rotation.z = -0.07
    paper.castShadow = false

    // The road.
    const line = 'vec3(.93, .95, .97)'
    solid(
      keep(roadGeometry(track.paths)),
      keep(
        lit(
          {
            color: '#ffffff',
            transparent: true,
            roughness: 0.4,
            metalness: 0.4,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
          },
          { key: `road${plan.paint}`, more: roadShader(plan.paint, line) },
        ),
      ),
    ).castShadow = false
    solid(
      keep(slabGeometry(track.paths)),
      keep(lit({ color: '#8e949c', metalness: 0.85, roughness: 0.36, side: DoubleSide })),
    )
    const wire = keep(
      lit({
        color: night ? '#ffd9a0' : '#e9edf2',
        metalness: 0.75,
        roughness: 0.25,
        emissive: night ? '#ff9a3d' : '#000000',
        emissiveIntensity: 0.35,
      }),
    )
    for (const g of [fenceGeometry(track.paths), legGeometry(track.paths, track.world)]) {
      if (g) {
        solid(keep(g), wire)
      }
    }
  }

  /** Item boxes: a glass cube with a question mark. */
  private buildItems(keep: Keep) {
    const { scene, game } = this
    const { lit } = this.look
    const ask = keep(
      canvasTexture(256, 256, (g) => {
        const c = g.createLinearGradient(0, 0, 256, 256)
        c.addColorStop(0, '#29d3ff')
        c.addColorStop(0.5, '#a05bff')
        c.addColorStop(1, '#ff4fa0')
        g.fillStyle = c
        g.fillRect(0, 0, 256, 256)
        g.lineWidth = 22
        g.strokeStyle = '#fff'
        g.strokeRect(11, 11, 234, 234)
        g.fillStyle = '#fff'
        g.font = '900 190px ui-rounded, system-ui'
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillText('?', 128, 140)
      }),
    )
    this.boxes = new InstancedMesh(
      keep(new BoxGeometry(1.45, 1.45, 1.45)),
      keep(
        new MeshStandardMaterial({
          map: ask,
          emissiveMap: ask,
          emissive: '#ffffff',
          emissiveIntensity: 0.75,
          transparent: true,
          opacity: 0.85,
          roughness: 0.1,
          metalness: 0.1,
          side: DoubleSide,
          depthWrite: false,
        }),
      ),
      Math.max(1, game.boxes.length),
    )
    this.boxCores = new InstancedMesh(
      keep(hexNut(0.42, 0.22, 0.3)),
      keep(new MeshStandardMaterial({ color: '#fff', emissive: '#ffd34d', emissiveIntensity: 1.6 })),
      Math.max(1, game.boxes.length),
    )
    for (const m of [this.boxes, this.boxCores]) {
      m.count = game.boxes.length
      m.instanceMatrix.setUsage(DynamicDrawUsage)
      m.frustumCulled = false
      scene.add(keep(m))
    }
    this.nutGeometry = keep(hexNut(0.75, 0.4, 0.55))
    this.coolant = keep(
      lit({
        color: '#27e0c8',
        emissive: '#0bd6e6',
        emissiveIntensity: 0.3,
        roughness: 0.03,
        metalness: 0.15,
        transparent: true,
        opacity: 0.8,
        envMapIntensity: 2.2,
        polygonOffset: true,
        polygonOffsetFactor: -5,
        polygonOffsetUnits: -5,
        side: DoubleSide,
      }),
    )
    this.loadBanana(keep)
  }

  /** Karts, with a soft shadow under each. */
  private buildKarts(keep: Keep) {
    const { scene, game } = this
    const flame = keep(new CylinderGeometry(0.02, 0.24, 1.5, 10, 1, true).translate(0, 0.75, 0).rotateX(Math.PI / 2))
    const hull = keep(new MeshBasicMaterial({ color: '#0b0d18', side: BackSide }))
    for (const kart of game.karts) {
      const model = makeKart(kart.racer)
      model.geometries.forEach(keep)
      model.root.scale.setScalar(KART)
      model.root.traverse((o) => {
        o.castShadow = false
      })
      // A dark line round each, so they stand out against bright metal.
      for (const g of [model.geometries[0]!, model.geometries[2]!]) {
        const fat = keep(g.clone())
        const p = fat.getAttribute('position')
        const n = fat.getAttribute('normal')
        for (let i = 0; i < p.count; i++) {
          p.setXYZ(i, p.getX(i) + n.getX(i) * 0.075, p.getY(i) + n.getY(i) * 0.075, p.getZ(i) + n.getZ(i) * 0.075)
        }
        model.body.add(new Mesh(fat, hull))
      }
      scene.add(model.root)
      this.models.push(model)
      for (const side of [-0.42, 0.42]) {
        const f = new Mesh(flame, this.flameMaterial)
        f.position.set(side, 1.13, 2.75)
        f.visible = false
        model.body.add(f)
        this.flames.push(f)
      }
    }
    const soft = keep(
      canvasTexture(128, 128, (g) => {
        const c = g.createRadialGradient(64, 64, 8, 64, 64, 64)
        c.addColorStop(0, 'rgba(0,0,0,.85)')
        c.addColorStop(0.55, 'rgba(0,0,0,.55)')
        c.addColorStop(1, 'rgba(0,0,0,0)')
        g.fillStyle = c
        g.fillRect(0, 0, 128, 128)
      }),
    )
    const flat = keep(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2))
    this.blobs = new InstancedMesh(
      flat,
      keep(
        new MeshBasicMaterial({
          map: soft,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        }),
      ),
      game.karts.length,
    )
    this.blobs.frustumCulled = false
    scene.add(keep(this.blobs))
    this.ring = new Mesh(
      keep(new RingGeometry(1.8, 1.98, 48).rotateX(-Math.PI / 2)),
      keep(
        new MeshBasicMaterial({
          color: game.player.racer.color,
          transparent: true,
          opacity: 0.9,
          toneMapped: false,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
        }),
      ),
    )
    scene.add(this.ring)
  }

  /** Tyre marks, speed streaks, sparks and the magnet. */
  private buildEffects(keep: Keep) {
    const { scene } = this
    this.skids = new InstancedMesh(
      keep(new PlaneGeometry(0.3, 1).rotateX(-Math.PI / 2)),
      keep(
        new MeshBasicMaterial({
          color: '#06070c',
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        }),
      ),
      2400,
    )
    this.skids.frustumCulled = false
    m_.makeScale(0, 0, 0)
    for (let i = 0; i < this.skids.count; i++) {
      this.skids.setMatrixAt(i, m_)
    }
    scene.add(keep(this.skids))
    this.streaks = new InstancedMesh(
      keep(new BoxGeometry(0.03, 0.03, 1)),
      keep(
        new MeshBasicMaterial({
          color: '#ffffff',
          transparent: true,
          opacity: 0,
          toneMapped: false,
          depthWrite: false,
          depthTest: false,
        }),
      ),
      70,
    )
    this.streaks.frustumCulled = false
    this.streaks.renderOrder = 20
    for (let i = 0; i < 70; i++) {
      this.streakAt.push({
        a: Math.random() * 6.283,
        r: 6 + Math.random() * 6,
        z: -Math.random() * 60,
        l: 4 + Math.random() * 9,
      })
    }
    scene.add(keep(this.streaks))
    this.sparks.mesh.material = keep(new MeshBasicMaterial({ toneMapped: false }))
    keep(this.sparks.mesh)
    scene.add(this.sparks.mesh)

    this.magnet = new Group()
    const horseshoe = keep(
      weld([
        lump(new TorusGeometry(1, 0.35, 12, 24, Math.PI), '#ff2447'),
        ...[-1, 1].flatMap((x) => [
          lump(new CylinderGeometry(0.35, 0.35, 0.8, 16), '#ff2447', [x, -0.35, 0]),
          lump(new CylinderGeometry(0.36, 0.36, 0.4, 16), '#e8edf8', [x, -0.9, 0]),
        ]),
      ]),
    )
    this.magnet.add(new Mesh(horseshoe, paint))
    this.magnet.visible = false
    scene.add(this.magnet)
  }

  /** A glowing line that draws the course in the fly-over. */
  private buildRoute(keep: Keep) {
    const { main } = this.ready.track
    const pts = main.C.filter((_, i) => i % 3 === 0).map((c, i) => c.clone().addScaledVector(main.N[i * 3]!, 1.6))
    const g = keep(new TubeGeometry(new CatmullRomCurve3(pts, true), pts.length * 2, 1.15, 6, true))
    const mesh = new Mesh(
      g,
      keep(
        new MeshBasicMaterial({
          color: new Color(this.ready.track.plan.night ? '#ff9a2e' : '#ff2f55').multiplyScalar(1.5),
          toneMapped: false,
        }),
      ),
    )
    mesh.visible = false
    this.scene.add(mesh)
    return { mesh, count: must(g.index, 'index').count }
  }

  /** Place names painted across the road, and on a tag beside it. */
  private buildWords(keep: Keep) {
    const { track } = this.ready
    const { scene } = this
    const seed = Array.from(track.id).reduce((n, c) => n + c.charCodeAt(0), 0)
    for (const p of track.paths) {
      for (const sign of p.signs) {
        const s = sign.s + (p.id !== 0 ? 9 : 7)
        const i = index(p, s)
        if ([0, 4, 8].some((d) => p.kind[index(p, s + d)] === 2)) {
          continue
        }
        const half = p.half[i]!
        const words = keep(
          canvasTexture(512, 512, (g) => {
            g.fillStyle = '#f2f6fa'
            g.textAlign = 'center'
            g.textBaseline = 'middle'
            const lines = sign.name.toUpperCase().split(' ')
            const rows = lines.length > 2 ? [lines.slice(0, 2).join(' '), lines.slice(2).join(' ')] : lines
            rows.forEach((text, k) => {
              g.font = '900 100px "Arial Narrow", Impact, system-ui'
              const w = g.measureText(text).width
              g.save()
              g.translate(256, (512 * (k + 0.5)) / rows.length)
              g.scale(Math.min(4.6, 490 / w), rows.length > 1 ? 2.4 : 3.4)
              g.fillText(text, 0, 4)
              g.restore()
            })
          }),
        )
        const mesh = new Mesh(
          keep(strip(p, s, s + 8.5, 0, half - 1.1, 0.1)),
          keep(
            new MeshStandardMaterial({
              map: words,
              transparent: true,
              opacity: 0.9,
              roughness: 0.6,
              metalness: 0,
              depthWrite: false,
              polygonOffset: true,
              polygonOffsetFactor: -3,
              polygonOffsetUnits: -3,
            }),
          ),
        )
        scene.add(mesh)
      }
    }
    this.buildBoards(keep, seed)
    const written = labels(this.ready.part, track, seed)
    if (written) {
      for (const x of [written.texture, written.mesh.geometry, written.mesh.material]) {
        keep(x)
      }
      scene.add(written.mesh)
    }
  }

  /** Turn arrows, warnings, sponsors and name tags, each standing on the ground beside the road (see signs.ts). */
  private buildBoards(keep: Keep, seed: number) {
    const { track } = this.ready
    const { scene } = this
    this.boards = planBoards(track)
    const pin = keep(new CylinderGeometry(0.14, 0.14, 1, 8).translate(0, 0.5, 0))
    const backs = BACKS.map((_, i) =>
      keep(new MeshStandardMaterial({ map: keep(backOf(i)), roughness: 0.6, metalness: 0.2 })),
    )
    const lamp = (map: CanvasTexture) =>
      keep(
        new MeshStandardMaterial({
          map: keep(map),
          emissiveMap: map,
          emissive: '#fff',
          emissiveIntensity: 0.4,
          roughness: 0.5,
        }),
      )
    const sheet = keep(sponsorSheet(seed))
    const print = keep(
      new MeshStandardMaterial({
        map: sheet,
        emissiveMap: sheet,
        emissive: '#fff',
        emissiveIntensity: 0.4,
        roughness: 0.5,
      }),
    )
    const made = new Map<string, MeshStandardMaterial>()
    const once = (key: string, make: () => MeshStandardMaterial) =>
      made.get(key) ?? (made.set(key, make()), must(made.get(key)))
    this.boards.forEach((b, n) => {
      const material =
        b.kind === 'sponsor'
          ? print
          : b.kind === 'turn'
            ? once(`t${b.art}`, () => lamp(turnArt(artNumber(b))))
            : b.kind === 'warn'
              ? once(`w${b.art}`, () => lamp(warnArt(artText(b))))
              : b.kind === 'gantry'
                ? once('g', () => lamp(startArt()))
                : (() => {
                    const sign = track.paths[b.path]!.signs[artNumber(b)]!
                    return lamp(tagArt(sign.name, sign.note))
                  })()
      const geometry = b.kind === 'sponsor' ? keep(sponsorQuad(artNumber(b))) : keep(new PlaneGeometry(b.w, b.h))
      const q = new Quaternion().setFromRotationMatrix(
        new Matrix4().makeBasis(V().crossVectors(b.up, b.normal).normalize(), b.up, b.normal),
      )
      const board = new Mesh(geometry, material)
      board.position.copy(b.pos)
      board.quaternion.copy(q)
      scene.add(board)
      const back = new Mesh(keep(new PlaneGeometry(b.w, b.h)), backs[(seed + n) % backs.length])
      back.position.copy(b.pos).addScaledVector(b.normal, -0.06)
      back.quaternion.copy(q).multiply(new Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI))
      scene.add(back)
      for (const foot of b.feet) {
        const post = new Mesh(pin, metal)
        post.position.copy(foot).addScaledVector(b.up, -0.1).addScaledVector(b.normal, -0.3)
        post.quaternion.setFromUnitVectors(V(0, 1, 0), b.up)
        post.scale.y = b.pos.clone().sub(foot).dot(b.up) + 0.1
        scene.add(post)
      }
    })
  }

  /** Where the boards stand, and a count of any that stand wrong (all zero). */
  boards: Array<Board> = []
  boardCheck() {
    return checkBoards(this.ready.track, this.boards)
  }

  private buildStart(keep: Keep) {
    const { main } = this.ready.track
    const half = main.half[0]!
    const check = keep(
      canvasTexture(256, 64, (g) => {
        for (let x = 0; x < 16; x++) {
          for (let y = 0; y < 4; y++) {
            g.fillStyle = (x + y) % 2 !== 0 ? '#fff' : '#0c0e16'
            g.fillRect(x * 16, y * 16, 16, 16)
          }
        }
      }),
    )
    this.scene.add(
      new Mesh(
        keep(strip(main, -1, 1, 0, half - 0.7, 0.1)),
        keep(
          new MeshStandardMaterial({
            map: check,
            roughness: 0.6,
            polygonOffset: true,
            polygonOffsetFactor: -3,
            polygonOffsetUnits: -3,
          }),
        ),
      ),
    )
    // Two dowel pins with a stack light on each: red, red, red, then green.
    const ball = keep(new SphereGeometry(0.62, 18, 12))
    const pole = keep(
      weld([
        lump(new CylinderGeometry(0.42, 0.42, 7, 16), '#d5dae2', [0, 3.5, 0]),
        lump(new CylinderGeometry(0.75, 0.75, 0.7, 6), '#ff2447', [0, 0.35, 0]),
        lump(new CylinderGeometry(0.62, 0.62, 0.3, 16), '#14161f', [0, 7.1, 0]),
      ]),
    )
    for (const n of [0, 1, 2]) {
      this.bulbs[n] = keep(new MeshStandardMaterial({ color: '#331118', emissive: '#ff1f3d', emissiveIntensity: 0 }))
    }
    for (const side of [-1, 1]) {
      const stand = new Group()
      at(main, 0.5, side * (half + 0.5), stand.position)
      stand.quaternion.copy(face(main.T[0]!, main.N[0]!))
      stand.add(new Mesh(pole, paint))
      this.bulbs.forEach((m, n) => {
        const bulb = new Mesh(ball, m)
        bulb.position.y = 7.8 + n * 1.25
        stand.add(bulb)
      })
      this.scene.add(stand)
    }
  }

  /** What the plan leaves lying about: the billet, the cutters' name plates and a bit of toolpath on the road. */
  private buildPlan(keep: Keep) {
    const { part, track } = this.ready
    const { rack, raster, bench } = track.plan
    const billet = part.shop?.billet
    if (billet) {
      const uniforms = { uCut: this.cut }
      m_.makeRotationFromQuaternion(billet.turn)
      this.tall =
        Math.abs(m_.elements[2]) * billet.size.x +
        Math.abs(m_.elements[6]) * billet.size.y +
        Math.abs(m_.elements[10]) * billet.size.z
      const box = keep(new BoxGeometry(billet.size.x, billet.size.y, billet.size.z))
      const vertexShader =
        'varying vec3 vP; varying float vUp; void main() { vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; vUp = abs((modelMatrix * vec4(normal, 0.)).z); gl_Position = projectionMatrix * viewMatrix * p; }'
      const skin = new Mesh(
        box,
        keep(
          new ShaderMaterial({
            uniforms,
            vertexShader,
            transparent: true,
            depthWrite: false,
            side: DoubleSide,
            fragmentShader: `varying vec3 vP; varying float vUp; uniform float uCut; void main() {
          float d = uCut - vP.z;
          if (d < 0.) discard;
          float hot = vUp > .5 ? 0. : exp(-d * .35);
          gl_FragColor = vec4(mix(vec3(.55, .8, 1.), vec3(3., 1.5, .3), hot), .1 + .6 * hot);
        }`,
          }),
        ),
      )
      const lines = new LineSegments(
        keep(new EdgesGeometry(box)),
        keep(
          new ShaderMaterial({
            uniforms,
            vertexShader,
            transparent: true,
            depthWrite: false,
            fragmentShader:
              'varying vec3 vP; uniform float uCut; void main() { if (vP.z > uCut) discard; gl_FragColor = vec4(.8, .95, 1.4, .8); }',
          }),
        ),
      )
      for (const o of [skin, lines]) {
        o.position.copy(billet.center)
        o.quaternion.copy(billet.turn)
        o.renderOrder = 5
        this.billet.add(o)
      }
      this.scene.add(this.billet)
    }
    for (const tool of rack ?? []) {
      const map = keep(
        canvasTexture(512, 230, (g) => {
          g.fillStyle = '#f4f1e6'
          g.fillRect(0, 0, 512, 230)
          g.strokeStyle = '#15171f'
          g.lineWidth = 10
          g.strokeRect(10, 10, 492, 210)
          g.fillStyle = '#15171f'
          g.textAlign = 'center'
          g.textBaseline = 'middle'
          g.font = '900 96px ui-rounded, system-ui'
          g.fillText(tool.text[0], 256, 84, 460)
          g.font = '700 56px ui-monospace, monospace'
          g.fillText(tool.text[1], 256, 170, 460)
        }),
      )
      const w = Math.max(26, Math.min(60, tool.r * 1.6))
      const plate = new Mesh(
        keep(new PlaneGeometry(w, w * 0.45)),
        keep(
          new MeshStandardMaterial({
            map,
            emissiveMap: map,
            emissive: '#fff',
            emissiveIntensity: 0.3,
            roughness: 0.6,
            side: DoubleSide,
          }),
        ),
      )
      // Leaning against the foot, facing the part.
      const out = V(-Math.cos(tool.turn), -Math.sin(tool.turn), 0)
      plate.position
        .set(tool.at[0], tool.at[1], bench + w * 0.225 + 0.3)
        .addScaledVector(out, Math.max(tool.r + 7, 15) + 1.5)
      plate.quaternion.setFromRotationMatrix(m_.makeBasis(V(out.y * -1, out.x, 0), V(0, 0, 1), out))
      this.scene.add(plate)
    }
    if (raster) {
      // One pass, a step over, and back: a thin bright line, as every CAM screen has it.
      const { main } = track
      const legs = [
        [-4, -1],
        [15.5, -1],
        [18.5, 1],
        [30.5, 1],
        [33.5, -1],
        [45.5, -1],
        [48.5, 1],
        [66, 1],
      ]
      const points = legs.slice(1).flatMap(([s = 0, t = 0], k) => {
        const [s1 = 0, t1 = 0] = legs[k]!
        return Array.from({ length: 10 }, (_, i) =>
          at(main, raster.s0 + s1 + ((s - s1) * i) / 10, (t1 + ((t - t1) * i) / 10) * RASTER, V(), p_).addScaledVector(
            p_,
            0.35,
          ),
        )
      })
      const tube = new TubeGeometry(new CatmullRomCurve3(points), 160, 0.12, 5)
      this.scene.add(
        new Mesh(
          keep(tube),
          keep(
            new MeshBasicMaterial({ color: new Color('#39d0ff').multiplyScalar(1.6), transparent: true, opacity: 0.9 }),
          ),
        ),
      )
    }
  }

  private buildPads(keep: Keep) {
    const uniforms = { uTime: { value: 0 } }
    const material = keep(
      new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        vertexShader:
          'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `varying vec2 vUv; uniform float uTime; void main() {
        float x = abs(vUv.x - .5) * 2.;
        float c = fract((vUv.y * 3. - x * .55) - uTime * 2.2);
        float on = smoothstep(.0, .06, c) * (1. - smoothstep(.46, .54, c));
        float edge = max(smoothstep(.84, .92, x), smoothstep(.95, .97, abs(vUv.y - .5) * 2.));
        vec3 col = mix(vec3(.75, .12, .02), vec3(3., 1.6, .25), on);
        gl_FragColor = vec4(mix(col, vec3(3.2, 2.4, .9), edge), .95);
      }`,
      }),
    )
    const { track } = this.ready
    for (const pad of track.pads) {
      this.scene.add(new Mesh(keep(strip(track.paths[pad.path]!, pad.s, pad.s + 5, pad.t, 1.35, 0.11)), material))
    }
    return uniforms
  }

  private buildLabels(keep: Keep) {
    for (const l of this.ready.labels) {
      const w = l.high * l.text.length * 0.68
      const map = keep(
        canvasTexture(Math.min(1024, 60 * l.text.length), 96, (g) => {
          g.fillStyle = '#fff'
          g.font = '700 78px ui-monospace, Menlo, monospace'
          g.textAlign = 'center'
          g.textBaseline = 'middle'
          g.fillText(l.text, g.canvas.width / 2, 52, g.canvas.width - 6)
        }),
      )
      const mesh = new Mesh(
        keep(new PlaneGeometry(w, l.high * 1.1)),
        keep(
          this.look.lit({
            color: '#14161c',
            alphaMap: map,
            transparent: true,
            opacity: 0.82,
            roughness: 0.75,
            metalness: 0.2,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
          }),
        ),
      )
      mesh.position.copy(l.at).addScaledVector(l.normal, 0.02)
      mesh.quaternion.setFromRotationMatrix(m_.makeBasis(l.right, V().crossVectors(l.normal, l.right), l.normal))
      this.scene.add(mesh)
    }
  }

  private buildMovers(keep: Keep) {
    const { track } = this.ready
    const carbide = keep(
      this.look.lit(
        { vertexColors: true, metalness: 0.9, roughness: 0.22 },
        {
          key: 'mill',
          more: (f, v) => [
            f.replace(
              '#include <clipping_planes_fragment>',
              '#include <clipping_planes_fragment>\nif (distance(cameraPosition, vAt) < 26. && mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.) < .5) discard; if (distance(cameraPosition, vAt) < 15.) discard;',
            ),
            v,
          ],
        },
      ),
    )
    for (const m of this.game.movers) {
      const p = track.paths[m.path]!
      const i = index(p, m.s0)
      const root = new Group()
      const item: (typeof this.movers)[number] = { m, root, last: V() }
      if (m.kind === 'mill') {
        const r = m.r
        const tool = new Mesh(
          keep(
            weld([
              lump(
                fluted(3, 15, 5.5, 0.4, () => r),
                '#cdb06a',
                [0, 7.5, 0],
              ),
              lump(new CylinderGeometry(r, r, 16, 32), '#a5abb5', [0, 23, 0]),
              lump(new CylinderGeometry(r * 2.4, r * 1.9, 12, 36), '#2b3038', [0, 36, 0]),
              lump(new CylinderGeometry(r * 3, r * 3, 3, 6), '#8b929d', [0, 43, 0]),
              lump(new CylinderGeometry(r * 3.4, r * 3.4, 70, 40), '#3a414c', [0, 80, 0]),
            ]),
          ),
          carbide,
        )
        root.add(tool)
        item.spin = tool
        // The slot it has already cut.
        const slot = new Mesh(
          keep(strip(p, m.s0 - r, m.s0 + r, 0, p.half[i]! + r * 0.6, 0.09)),
          keep(
            new MeshStandardMaterial({
              color: '#e8ebef',
              metalness: 0.9,
              roughness: 0.2,
              polygonOffset: true,
              polygonOffsetFactor: -2,
              polygonOffsetUnits: -2,
            }),
          ),
        )
        this.scene.add(slot)
      } else if (m.kind === 'ball') {
        const ball = new Mesh(
          keep(new SphereGeometry(1.9, 32, 24)),
          keep(this.look.lit({ color: '#f2f4f7', metalness: 1, roughness: 0.06, envMapIntensity: 1.5 })),
        )
        const mark = new Mesh(
          keep(new TorusGeometry(1.86, 0.09, 8, 40)),
          keep(new MeshStandardMaterial({ color: '#ff2447', emissive: '#ff2447', emissiveIntensity: 0.5 })),
        )
        ball.add(mark)
        ball.position.y = 1.9
        root.add(ball)
        item.spin = ball
      } else {
        // Loc-Line: blue knuckles and an orange nozzle.
        const side = -(m.push ?? 1)
        const h = p.half[i]!
        const pts = [
          V(side * (h + 9), 0.2, 4),
          V(side * (h + 9.5), 7, 2),
          V(side * (h + 7), 11, 0),
          V(side * (h + 3.6), 9, 0),
          V(side * (h + 1.6), 6.4, 0),
        ]
        const curve = new CatmullRomCurve3(pts)
        const lumps = Array.from({ length: 15 }, (_, k) => {
          const f = k / 14
          const q = curve.getPointAt(f)
          const turn = new Euler().setFromQuaternion(q_.setFromUnitVectors(V(0, 1, 0), curve.getTangentAt(f)))
          return lump(
            new CylinderGeometry(k > 12 ? 0.55 : 1.05, k > 12 ? 0.9 : 1.3, 1.5, 18),
            k > 12 ? '#ff7a1f' : '#1f6fe0',
            q.toArray(),
            [turn.x, turn.y, turn.z],
          )
        })
        root.add(new Mesh(keep(weld(lumps)), paint))
        const from = pts[4]!
        const to = V(-side * (h * 0.5), 0.2, 0)
        const stream = new Mesh(
          keep(new CylinderGeometry(0.75, 0.32, from.distanceTo(to), 14, 1, true)),
          keep(
            new MeshBasicMaterial({
              color: '#9ff4ff',
              transparent: true,
              opacity: 0.5,
              depthWrite: false,
              side: DoubleSide,
            }),
          ),
        )
        stream.position.copy(from).add(to).multiplyScalar(0.5)
        stream.quaternion.setFromUnitVectors(V(0, 1, 0), to.clone().sub(from).normalize())
        root.add(stream)
        item.stream = stream
        at(p, m.s, 0, root.position)
        root.quaternion.copy(face(p.T[index(p, m.s)]!, p.N[index(p, m.s)]!))
      }
      this.scene.add(root)
      this.movers.push(item)
    }
  }

  private loadBanana(keep: Keep) {
    void loadBanana().then((g) => {
      if (this.gone) {
        g.dispose()
        return
      }
      this.banana = new Mesh(keep(g), keep(bananaSkin()))
    })
  }

  private buildMini(keep: Keep) {
    const { mini, game } = this
    const { part, track } = this.ready
    const { main } = track
    const all = main.C.reduce((s, c) => s.add(c), V()).divideScalar(main.n)
    this.miniAt.copy(part.center).lerp(all, 0.6)
    const reach = main.C.reduce((r, c) => Math.max(r, c.distanceTo(this.miniAt)), 0)
    this.miniR = Math.min(part.size.length() * 2.5, Math.max(part.size.length() * 1.7, reach * 2.9))
    mini.add(
      new Mesh(
        part.geometry,
        keep(
          new ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
            side: DoubleSide,
            vertexShader:
              'varying vec3 vN; varying vec3 vP; void main() { vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }',
            fragmentShader:
              'varying vec3 vN; varying vec3 vP; void main() { float f = 1. - abs(dot(normalize(vN), normalize(vP))); gl_FragColor = vec4(vec3(.35, .75, 1.) * (.07 + f * f * .4), 1.); }',
          }),
        ),
      ),
    )
    const edges = new LineSegments(
      this.edges,
      keep(new LineBasicMaterial({ color: '#9fd8ff', transparent: true, opacity: 0.42, depthWrite: false })),
    )
    mini.add(edges)
    const tube = (p: typeof main, r: number, color: string, opacity: number, order: number) => {
      const pts = p.C.filter((_, i) => i % 5 === 0).map((c, i) => c.clone().addScaledVector(p.N[i * 5]!, 1.5))
      const m = new Mesh(
        keep(new TubeGeometry(new CatmullRomCurve3(pts, p.closed), pts.length, r, 5, p.closed)),
        keep(new MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false })),
      )
      m.renderOrder = order
      mini.add(m)
    }
    tube(main, 2.6, '#0b1030', 0.6, 1)
    tube(main, 1.35, '#ffffff', 0.92, 2)
    for (const f of track.forks) {
      tube(f.path, 1, '#7dff6b', 0.9, 2)
    }
    const flag = new Mesh(
      keep(new SphereGeometry(3, 12, 8)),
      keep(new MeshBasicMaterial({ color: '#ff2447', depthTest: false, transparent: true })),
    )
    flag.position.copy(main.C[0]!)
    flag.renderOrder = 3
    mini.add(flag)
    const dot = keep(new SphereGeometry(1, 16, 12))
    for (const kart of game.karts) {
      const m = new Mesh(
        dot,
        keep(new MeshBasicMaterial({ color: kart.racer.color, depthTest: false, transparent: true })),
      )
      m.scale.setScalar(kart.human ? 6.5 : 3.8)
      m.renderOrder = kart.human ? 9 : 5
      if (kart.human) {
        const rim = new Mesh(
          dot,
          keep(new MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true })),
        )
        rim.scale.setScalar(1.35)
        rim.renderOrder = 8
        m.add(rim)
      }
      mini.add(m)
      this.dots.push(m)
    }
  }

  private burst(p: Vector3, up: Vector3, colors: Array<string>, count: number, speed: number, size = 0.35, life = 0.7) {
    const g = up.clone().multiplyScalar(-70)
    for (let i = 0; i < count; i++) {
      p_.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
        .normalize()
        .addScaledVector(up, 0.7)
        .multiplyScalar(speed * 0.75 * (0.4 + Math.random() * 0.8))
      this.sparks.emit(p, p_, colors[i % colors.length]!, {
        life: life * (0.6 + Math.random() * 0.7),
        size: size * 0.5 * (0.6 + Math.random() * 0.8),
        gravity: g,
      })
    }
  }

  handle(event: GameEvent) {
    if (event.type === 'box') {
      this.burst(
        event.box.pos.clone().addScaledVector(event.box.up, 1.4),
        event.box.up,
        ['#29d3ff', '#c98bff', '#ff7ac6', '#fff'],
        24,
        26,
        0.36,
      )
      return
    }
    if (event.type === 'pop') {
      this.burst(
        event.thing.pos.clone().addScaledVector(event.thing.up, 0.6),
        event.thing.up,
        [ITEM_COLORS[event.thing.kind], '#fff'],
        14,
        24,
        0.35,
      )
      return
    }
    if (event.type === 'count' || event.type === 'sign') {
      return
    }
    const { kart } = event
    const p = kart.pos.clone().addScaledVector(kart.up, 0.7 + kart.alt)
    const mine = kart.human ? 1 : 0
    if (event.type === 'hit') {
      this.burst(p, kart.up, ['#ffd34d', '#ff5a1f', '#fff'], 28, 34, 0.4)
      this.shake = Math.max(this.shake, mine * 1.1)
    } else if (event.type === 'bump') {
      this.burst(p, kart.up, ['#fff3c4', '#ffd34d'], 5, 18, 0.2, 0.35)
      if (kart.human || event.other.human) {
        this.shake = Math.max(this.shake, 0.25)
      }
    } else if (event.type === 'wall') {
      this.burst(p, kart.up, ['#ffb02e', '#fff'], 14, 24, 0.24, 0.45)
      this.shake = Math.max(this.shake, mine * 0.5)
    } else if (event.type === 'land' || event.type === 'trickLand') {
      this.burst(
        kart.pos,
        kart.up,
        event.type === 'land' ? ['#c9d3ea', '#8f9bbd'] : ['#ffd34d', '#ff3df2', '#2ee6ff'],
        event.type === 'land' ? 6 : 22,
        event.type === 'land' ? 9 : 24,
        0.35,
        0.5,
      )
    } else if (event.type === 'trick') {
      this.burst(p, kart.up, ['#ff3df2', '#2ee6ff', '#ffd34d'], 18, 20, 0.3)
    } else if (event.type === 'jet') {
      this.burst(p, kart.up, ['#bff6ff', '#5ad8ff', '#fff'], 16, 26, 0.36)
    } else if (event.type === 'stall') {
      this.burst(p, kart.up, ['#555b70', '#8a90a5', '#30344a'], 40, 12, 0.8, 1.1)
    } else if (event.type === 'coating') {
      this.burst(p, kart.up, ['#ffc21a', '#fff1b0'], 50, 30, 0.45)
    } else if (event.type === 'use' && event.item === 'chips') {
      this.burst(p, kart.up, ['#4aa3ff', '#ff8a3d', '#dfe6f5'], 60, 46, 0.4, 1)
    } else if (event.type === 'finish' && kart.human) {
      this.burst(p, kart.up, ['#ff3df2', '#2ee6ff', '#ffd34d', '#b6ff3d'], 160, 44, 0.45, 1.6)
    }
    if (kart.human && ['pad', 'miniturbo', 'rocket', 'trickLand'].includes(event.type)) {
      this.kick = 1
    }
    if (kart.human && event.type === 'use' && (event.item === 'feed' || event.item === 'feed3')) {
      this.kick = 1.2
    }
  }

  /** A place in the kart's own frame, in the model's own mm. */
  private around(kart: Kart, x: number, z: number, y = 0.1) {
    return V()
      .copy(kart.pos)
      .addScaledVector(r_.crossVectors(kart.forward, kart.up), x * KART)
      .addScaledVector(kart.forward, -z * KART)
      .addScaledVector(kart.up, y * KART + kart.alt)
  }

  private showKarts(dt: number) {
    const { game } = this
    game.karts.forEach((kart, i) => {
      const model = this.models[i]!
      model.root.position.copy(kart.pos).addScaledVector(kart.up, kart.alt + 0.08)
      face(kart.forward, kart.up, model.root.quaternion)
      const wobble = kart.speed > 3 ? Math.sin(game.time * 38 + i) * 0.012 : Math.sin(game.time * 24 + i) * 0.018
      const jitter = kart.slick > 0 ? Math.sin(game.time * 16) * 0.4 : 0
      model.body.rotation.set(
        (kart.boost > 0 ? 0.06 : 0) + wobble * 0.5 + (kart.falling >= 0 ? kart.falling * 4 : 0),
        -kart.yaw + kart.twirl + jitter + (kart.trick > 0 ? (1 - kart.trick / 0.62) * Math.PI * 2 : 0),
        kart.roll,
      )
      const small = kart.chips > 0 && !kart.human ? 0.82 : 1
      const wide = (1 + (1 - kart.squash) * 0.45) * small
      model.body.scale.set(wide, kart.squash * small, wide)
      model.body.position.y = wobble * 2 + Math.max(0, kart.squash - 1) * 0.6
      model.wheels.forEach((w, k) => {
        w.children[0]!.rotation.x = -kart.wheel
        let home = this.homes.get(w)
        if (home === undefined) {
          home = [w.position.x, w.position.z]
          this.homes.set(w, home)
        }
        const [x, z] = home
        // Wheels stay with the spinning body.
        const a = model.body.rotation.y
        w.position.set(x * Math.cos(a) + z * Math.sin(a), 0.74 * small, -x * Math.sin(a) + z * Math.cos(a))
        w.rotation.y = a + (k < 2 ? -kart.steer * 0.5 : 0)
        w.scale.setScalar(small)
      })
      model.steering.rotation.z = -kart.steer * 0.9
      model.driver.rotation.z = -kart.steer * 0.12 + kart.roll * 0.8
      model.driver.rotation.y = kart.finished !== 0 && kart.human ? Math.sin(game.time * 3) * 0.5 : -kart.steer * 0.3
      model.driver.position.y =
        kart.finished !== 0 ? Math.abs(Math.sin(game.time * 7 + i)) * 0.5 : Math.sin(game.time * 13 + i * 2) * 0.03
      model.setGold(kart.gold > 0 && (kart.gold > 1.2 || Math.floor(kart.gold * 12) % 2 === 0))
      model.root.visible = !(kart.safe > 0 && kart.gold <= 0 && Math.floor(game.time * 20) % 4 === 0)
      for (const f of [this.flames[i * 2]!, this.flames[i * 2 + 1]!]) {
        f.visible = kart.boost > 0
        f.scale.set(1 + Math.random() * 0.5, 1 + Math.random() * 0.5, 0.8 + Math.random() * 1.1)
      }
      const lift =
        clamp(1 - Math.max(0, kart.alt) / 7, 0.25, 1) * (kart.falling >= 0 || kart.carried > 0 || kart.flying ? 0 : 1)
      this.blobs.setMatrixAt(
        i,
        m_.compose(
          p_.copy(kart.pos).addScaledVector(kart.up, 0.1),
          face(kart.forward, kart.up, q_),
          r_.set(2.5 * lift, 1, 3.6 * lift),
        ),
      )
      // Sparks.
      const down = b_.copy(kart.up).multiplyScalar(-80).clone()
      if (kart.drift !== 0 && kart.alt < 0.2 && kart.speed > 12) {
        const hue = [['#dfe8ff'], ['#39b6ff', '#bfe9ff'], ['#ff9a1f', '#ffe28a'], ['#d44dff', '#ff9df5']][kart.level]!
        for (const side of [-1.35, 1.35]) {
          if (Math.random() > (kart.level !== 0 ? 0.95 : 0.3)) {
            continue
          }
          const from = this.around(kart, side - kart.yaw * 1.5, 1.6)
          const v = kart.forward
            .clone()
            .multiplyScalar(kart.speed * 0.45)
            .addScaledVector(r_.crossVectors(kart.forward, kart.up), -kart.drift * 7 + (Math.random() - 0.5) * 12)
            .addScaledVector(kart.up, 5 + Math.random() * 10)
          this.sparks.emit(from, v, hue[Math.random() < 0.5 ? 0 : hue.length - 1]!, {
            life: 0.2 + Math.random() * 0.25,
            size: kart.level !== 0 ? 0.18 : 0.1,
            gravity: down,
          })
        }
      }
      if (kart.boost > 0 && Math.random() < 0.8) {
        this.sparks.emit(
          this.around(kart, (Math.random() - 0.5) * 1.2, 3, 1),
          kart.forward
            .clone()
            .multiplyScalar(kart.speed * 0.2)
            .addScaledVector(kart.up, 3),
          Math.random() < 0.5 ? '#ffd34d' : '#ff6a1f',
          { life: 0.3, size: 0.22, gravity: down.multiplyScalar(0.1) },
        )
      }
      if (kart.gold > 0 && Math.random() < 0.7) {
        this.sparks.emit(
          this.around(kart, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, Math.random() * 3),
          kart.up.clone().multiplyScalar(5),
          '#ffe27a',
          { life: 0.5, size: 0.15, gravity: V() },
        )
      }
      if (kart.human && kart.rough && kart.speed > 12 && Math.random() < 0.6) {
        this.sparks.emit(
          this.around(kart, (Math.random() - 0.5) * 2.5, 1.7),
          kart.up.clone().multiplyScalar(6 + Math.random() * 8),
          Math.random() < 0.5 ? '#aab6d0' : '#e8eefc',
          { life: 0.35, size: 0.15, gravity: down.multiplyScalar(0.5) },
        )
      }
      if (kart.chips > 0 && Math.random() < 0.5) {
        this.sparks.emit(
          this.around(kart, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, 8),
          kart.forward.clone().multiplyScalar(kart.speed).addScaledVector(kart.up, -14),
          ['#4aa3ff', '#ff8a3d', '#dfe6f5'][Math.floor(Math.random() * 3)]!,
          { life: 0.6, size: 0.18, gravity: down.multiplyScalar(0.3) },
        )
      }
      // Rubber on the road.
      if ((kart.drift !== 0 || kart.spin > 0) && kart.alt < 0.1 && kart.speed > 8 && !kart.flying) {
        for (const side of [-1.3, 1.3]) {
          this.skids.setMatrixAt(
            this.skidNext,
            m_.compose(
              this.around(kart, side, 1.3, 0.2),
              face(kart.forward, kart.up, q_),
              p_.set(1, 1, Math.max(0.4, kart.speed * dt * 1.6)),
            ),
          )
          this.skidNext = (this.skidNext + 1) % this.skids.count
        }
        this.skids.instanceMatrix.needsUpdate = true
      }
      this.dots[i]!.position.copy(kart.pos).addScaledVector(kart.up, 4)
    })
    this.blobs.instanceMatrix.needsUpdate = true
    const { player } = game
    this.ring.visible = player.falling < 0 && player.carried <= 0 && player.finished === 0
    this.ring.position.copy(player.pos).addScaledVector(player.up, 0.12)
    face(player.forward, player.up, this.ring.quaternion)
    this.magnet.visible = player.carried > 0
    if (player.carried > 0) {
      this.magnet.position.copy(player.pos).addScaledVector(player.up, player.alt + 3.8)
      face(player.forward, player.up, this.magnet.quaternion)
    }
  }

  private showThings() {
    const { game } = this
    const live = new Set(game.things.map((t) => t.id))
    for (const [id, object] of this.things) {
      if (live.has(id)) {
        continue
      }
      this.scene.remove(object)
      this.puddles.get(object)?.dispose()
      this.puddles.delete(object)
      this.things.delete(id)
    }
    for (const thing of game.things) {
      let object = this.things.get(thing.id)
      if (!object) {
        const made = this.makeThing(thing)
        if (!made) {
          continue
        }
        object = made
        this.scene.add(object)
        this.things.set(thing.id, object)
      }
      if (thing.kind === 'coolant') {
        // Its shape is already in the part's own coordinates.
        object.visible = thing.alt < 0.3
        continue
      }
      object.position.copy(thing.pos).addScaledVector(thing.up, thing.alt + (thing.kind === 'nut' ? 0.8 : 0.35))
      face(thing.forward, thing.up, object.quaternion)
      if (thing.kind === 'nut') {
        object.quaternion.multiply(q_.setFromEuler(new Euler(Math.PI / 2, 0, thing.age * 22)))
        if (Math.random() < 0.9) {
          this.sparks.emit(
            object.position,
            thing.forward.clone().multiplyScalar(-10).addScaledVector(thing.up, 5),
            Math.random() < 0.5 ? '#ff3b5c' : '#ffd34d',
            { life: 0.35, size: 0.22, gravity: V() },
          )
        }
      } else {
        object.quaternion.multiply(q_.setFromAxisAngle(V(0, 1, 0), thing.id * 2.1))
      }
      object.scale.setScalar((object.userData.size ?? 1) * Math.min(1, thing.age * 5))
    }
  }

  /** A puddle that follows the road. */
  private puddle(thing: Thing) {
    const p = this.ready.track.paths[thing.path]!
    const rings = 4
    const around = 44
    const pos: Array<number> = []
    const nor: Array<number> = []
    const list: Array<number> = []
    const c = V()
    const n = V()
    for (let r = 0; r <= rings; r++) {
      for (let k = 0; k <= around; k++) {
        const a = (k / around) * Math.PI * 2
        const w =
          (r / rings) *
          2.1 *
          (1 + 0.13 * Math.sin(a * 3 + thing.id) + 0.09 * Math.sin(a * 5 + 1) + 0.04 * Math.sin(a * 9 + 2))
        const s = thing.s + Math.cos(a) * w
        const h = p.half[index(p, s)]!
        at(p, s, clamp(thing.t + Math.sin(a) * w, -h, h), c, n)
        c.addScaledVector(n, 0.1 + 0.08 * (1 - (r / rings) ** 6))
        pos.push(c.x, c.y, c.z)
        nor.push(n.x, n.y, n.z)
        const i = r * (around + 1) + k
        if (r < rings && k < around) {
          list.push(i, i + around + 1, i + around + 2, i, i + around + 2, i + 1)
        }
      }
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
    g.setIndex(list)
    g.computeVertexNormals()
    return g
  }

  private makeThing(thing: Thing) {
    if (thing.kind === 'banana') {
      if (!this.banana) {
        return null
      }
      const model = this.banana.clone()
      model.userData.size = 2.7
      return model
    }
    const geometry = thing.kind === 'nut' ? this.nutGeometry : this.puddle(thing)
    const mesh = new Mesh(geometry, thing.kind === 'nut' ? this.nutMaterial : this.coolant)
    if (thing.kind === 'coolant') {
      this.puddles.set(mesh, geometry)
    }
    return mesh
  }

  private showMovers(dt: number) {
    const { track } = this.ready
    const near = this.game.player.pos
    for (const { m, root, spin, stream, last } of this.movers) {
      const p = track.paths[m.path]!
      if (m.kind === 'jet') {
        must(stream, 'stream').visible = m.on
        if (m.on && root.position.distanceTo(near) < 90) {
          const i = index(p, m.s)
          for (let k = 0; k < 2; k++) {
            p_.copy(root.position)
              .addScaledVector(p.S[i]!, (Math.random() - 0.5) * p.half[i]! * 1.6)
              .addScaledVector(p.T[i]!, (Math.random() - 0.5) * 4)
              .addScaledVector(p.N[i]!, 0.4)
            this.sparks.emit(
              p_,
              p.S[i]!.clone()
                .multiplyScalar((m.push ?? 1) * 18 * Math.random())
                .addScaledVector(p.N[i]!, 5 + Math.random() * 12),
              Math.random() < 0.5 ? '#c8f7ff' : '#5fd4ff',
              { life: 0.4, size: 0.2, gravity: p.N[i]!.clone().multiplyScalar(-70) },
            )
          }
        }
        continue
      }
      const n = V()
      const f = V()
      const s = V()
      at(p, m.s, m.t, root.position, n, f, s)
      face(f, n, root.quaternion)
      if (m.kind === 'mill') {
        must(spin, 'spin').rotation.y = this.time * 26
        if (last.distanceTo(root.position) > dt * 1.5 && root.position.distanceTo(near) < 90) {
          const way = or(Math.sign(root.position.clone().sub(last).dot(s)), 1)
          for (let k = 0; k < 2; k++) {
            const v = f
              .clone()
              .multiplyScalar((Math.random() - 0.5) * 46)
              .addScaledVector(n, 10 + Math.random() * 24)
              .addScaledVector(s, -way * Math.random() * 22)
            this.sparks.emit(
              root.position
                .clone()
                .addScaledVector(n, 0.6)
                .addScaledVector(s, way * m.r * 0.8),
              v,
              ['#fff4c8', '#ffb545', '#e4e9f2', '#7aa8ff'][Math.floor(Math.random() * 4)]!,
              { life: 0.7, size: 0.28, gravity: n.clone().multiplyScalar(-70) },
            )
          }
        }
      } else {
        const d = root.position.distanceTo(last)
        if (d < 5) {
          must(spin, 'spin').rotateX(-(Math.sign(root.position.clone().sub(last).dot(f)) * d) / 1.9)
        }
      }
      last.copy(root.position)
    }
  }

  /** Which rail a kart's path has, and where the camera wants to be for it. */
  private want(s: number, path: number, t: number, eye: Vector3, up: Vector3, ahead: Vector3) {
    const { far, close, track } = this.ready
    const p = track.paths[path]!
    onRail(far[path]!, s, eye, up, ahead)
    if (this.rigMix > 0.001 && close[path]) {
      const e2 = V()
      const u2 = V()
      const a2 = V()
      onRail(close[path], s, e2, u2, a2)
      eye.lerp(e2, this.rigMix)
      up.lerp(u2, this.rigMix).normalize()
      ahead.lerp(a2, this.rigMix).normalize()
    }
    // It leans after the kart, but not as far.
    at(p, s, t * 0.62, p_)
    eye.add(p_)
  }

  private aim(camera: PerspectiveCamera, dt: number, title: boolean) {
    const { game } = this
    const { part, track } = this.ready
    const { player } = game
    const eye = V()
    const up = V()
    const ahead = V()
    const intro = !title && game.phase === 'grid' && game.clock < -4
    const path0 = title ? 0 : player.path
    this.rigMix += ((this.close && this.ready.close[path0] ? 1 : 0) - this.rigMix) * (1 - Math.exp(-dt * 6))
    const rig = {
      fov: RIGS.far.fov + (RIGS.close.fov - RIGS.far.fov) * this.rigMix,
      ahead: RIGS.far.ahead + (RIGS.close.ahead - RIGS.far.ahead) * this.rigMix,
    }

    const s = title ? this.time * 26 : player.s
    const path = title ? 0 : player.path
    const p = track.paths[path]!
    this.want(s, path, title ? 0 : player.t, eye, up, ahead)
    const kart = title ? at(p, s, 0, V()) : player.pos.clone()
    if (!title && player.falling >= 0) {
      kart.addScaledVector(player.normal, player.sink * 0.6)
    }
    const here = at(p, s, (title ? 0 : player.t) * 0.62, V())
    const offset = eye.sub(here)
    // What to look at: some way on along the road, held near the kart.
    const target = V()
    for (const k of [0.5, 1, 1.6]) {
      target.add(at(p, s + rig.ahead * k, 0, p_))
    }
    target.divideScalar(3).sub(here)
    if (target.length() > rig.ahead * 1.3) {
      target.setLength(rig.ahead * 1.3)
    }
    if (!title && game.phase === 'grid' && !intro) {
      // Round from the front of the grid to behind the kart.
      const f = ease(clamp((game.clock + 4) / 2.4, 0, 1))
      offset.applyAxisAngle(up, (1 - f) * 2.4).multiplyScalar(0.72 + 0.28 * f)
      target.multiplyScalar(f)
    } else if (!title && player.finished !== 0) {
      const t = game.clock - player.finished
      offset.applyAxisAngle(up, Math.min(1, t) * (2.2 + t * 0.3)).multiplyScalar(0.62)
      target.multiplyScalar(Math.max(0, 1 - t))
    }
    this.kick = Math.max(0, this.kick - dt * 1.7)
    const fast = title ? 0 : clamp((player.speed / game.level.speed - 0.9) * 1.6, 0, 1)
    offset.multiplyScalar(1 + this.kick * 0.1)
    const rate = title ? 5 : 11
    if (!this.started || offset.distanceTo(this.offset) > 90) {
      this.offset.copy(offset)
      this.upNow.copy(up)
      this.aheadNow.copy(target)
    }
    this.offset.lerp(offset, 1 - Math.exp(-dt * rate))
    this.upNow.lerp(up, 1 - Math.exp(-dt * rate * 0.8))
    if (this.upNow.lengthSq() < 1e-3) {
      this.upNow.copy(up)
    }
    this.upNow.normalize()
    this.aheadNow.lerp(target, 1 - Math.exp(-dt * rate))
    const base = V()
      .copy(here)
      .addScaledVector(player.up, title ? 0 : Math.max(0, player.alt) * 0.4)
    camera.position.copy(base).add(this.offset)
    if (!title) {
      // The last word: nothing solid may stand between the kart and the lens.
      const head = V()
        .copy(kart)
        .addScaledVector(player.up, Math.max(0, player.alt) + 1.4)
      const sight = V().subVectors(camera.position, head)
      const far = sight.length()
      const wall = raycast(track.world, head, sight.divideScalar(far), far + 0.8)
      this.camInfo.frames++
      if (wall) {
        const room = Math.max(1.6, wall.distance - 1)
        if (room < far * 0.6) {
          this.camInfo.hidden++
        }
        this.offset.addScaledVector(sight, room - far)
        camera.position.copy(head).addScaledVector(sight, room)
      }
    }
    this.shake = Math.max(0, this.shake - dt * 2.6)
    if (this.shake > 0) {
      camera.position.add(
        p_.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(this.shake * 0.6),
      )
    }
    camera.up.copy(this.upNow)
    const gaze = V().copy(base).add(this.aheadNow)
    camera.lookAt(gaze)
    if (!title) {
      // The kart stays in the picture, whatever the road does.
      const f = V(0, 0, -1).applyQuaternion(camera.quaternion)
      const k = V().copy(kart).addScaledVector(player.up, 0.8).sub(camera.position).normalize()
      const most = (this.fov * Math.PI * 0.33) / 180
      const angle = f.angleTo(k)
      if (angle > most) {
        camera.lookAt(p_.copy(camera.position).add(f.lerp(k, 1 - most / angle)))
      }
      if (player.drift !== 0) {
        camera.rotateZ(player.drift * -0.03 * Math.min(1, player.charge))
      }
    }
    let fov = (title ? 52 : rig.fov) + fast * 5 + this.kick * 7
    if (intro) {
      // Once round the whole part while the route draws itself, then down to the grid.
      const f = clamp((game.clock + 4 + INTRO) / INTRO, 0, 1)
      const R = part.size.length()
      const a = -2.5 + ease(Math.min(1, f * 1.15)) * 3.4
      const high = R * (0.95 - 0.5 * f)
      const wide = R * (1.02 - 0.12 * f)
      const e = V(part.center.x + Math.cos(a) * wide, part.center.y + Math.sin(a) * wide * 0.85, part.center.z + high)
      const down = ease(clamp((f - 0.74) / 0.26, 0, 1))
      const q = camera.quaternion.clone()
      const end = camera.position.clone()
      camera.up.set(0, 0, 1)
      camera.position.copy(e)
      camera.lookAt(part.center)
      camera.position.lerp(end, down)
      camera.quaternion.slerp(q, down)
      fov = 44 + (fov - 44) * down
      this.fov = fov
      this.route.mesh.visible = true
      this.route.mesh.geometry.setDrawRange(0, Math.floor((this.route.count / 3) * ease(clamp(f / 0.74, 0, 1))) * 3)
      this.route.mesh.material.transparent = true
      this.route.mesh.material.opacity = 1 - down
    } else {
      this.route.mesh.visible = false
    }
    this.fov += (fov - this.fov) * (1 - Math.exp(-dt * 7))
    if (Math.abs(camera.fov - this.fov) > 0.01 || camera.near !== 0.5) {
      camera.fov = this.fov
      camera.near = 0.5
      camera.far = 4200
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
    this.started = true

    // Headlights come on where the room's light does not reach.
    const dark = 1 - clamp((openAt(this.ready.open, V().copy(kart).addScaledVector(player.up, 4)) - 0.12) / 0.4, 0, 1)
    this.lamp.intensity +=
      ((title ? 0 : (track.plan.night ? 60 : 34) * dark + (track.plan.night ? 14 : 0)) - this.lamp.intensity) *
      (1 - Math.exp(-dt * 4))
    this.lamp.position.copy(kart).addScaledVector(player.up, 5).addScaledVector(player.forward, 5)

    // The minimap looks at the side you are on.
    const R = this.miniR
    const side = V().copy(up).addScaledVector(ahead, -0.45).normalize().multiplyScalar(R)
    if (this.miniCamera.position.lengthSq() === 0) {
      this.miniCamera.position.copy(this.miniAt).add(side)
    }
    this.miniCamera.position
      .sub(this.miniAt)
      .lerp(side, 1 - Math.exp(-dt * 2.5))
      .setLength(R)
      .add(this.miniAt)
    this.miniCamera.up.lerp(ahead, 1 - Math.exp(-dt * 2.5)).normalize()
    this.miniCamera.lookAt(this.miniAt)

    const strength = title ? 0 : clamp(this.kick * 0.8 + (player.boost > 0 ? 0.45 : 0), 0, 0.8)
    const streak = this.streaks.material
    streak.opacity += (strength - streak.opacity) * (1 - Math.exp(-dt * 8))
    this.streaks.visible = streak.opacity > 0.02
    if (this.streaks.visible) {
      this.streakAt.forEach((l, i) => {
        l.z += dt * 190
        if (l.z > 0) {
          l.z = -60 - Math.random() * 25
          l.a = Math.random() * 6.283
        }
        m_.compose(p_.set(Math.cos(l.a) * l.r * 1.5, Math.sin(l.a) * l.r, l.z), q_.identity(), r_.set(1, 1, l.l))
        this.streaks.setMatrixAt(i, m_.premultiply(camera.matrixWorld))
      })
      this.streaks.instanceMatrix.needsUpdate = true
    }
  }

  update(camera: PerspectiveCamera, dt: number, title: boolean) {
    const { game } = this
    this.time += dt
    this.pads.uTime.value = this.time
    const { billet } = this.ready.part.shop ?? {}
    if (billet) {
      // Milled away from the top while the lights count down. On the title page it happens over and over.
      const done = title ? clamp(((this.time % 12) - 5) / 5, 0, 1) : clamp((game.clock + 3.2) / 3.2, 0, 1)
      this.billet.visible = done < 1
      this.cut.value = billet.center.z + (this.tall / 2 + 0.5) - ease(done) * (this.tall + 1)
    }
    this.showKarts(dt)
    this.showThings()
    this.showMovers(dt)
    game.boxes.forEach((box, i) => {
      const size = box.gone > 0.25 ? 0 : 1 - box.gone * 4
      p_.copy(box.pos).addScaledVector(box.up, 1.5 + Math.sin(this.time * 2.4 + i) * 0.15)
      face(box.forward, box.up, q_).multiply(new Quaternion().setFromEuler(new Euler(0.5, this.time * 1.5 + i, 0.35)))
      this.boxes.setMatrixAt(i, m_.compose(p_, q_, V(size, size, size)))
      this.boxCores.setMatrixAt(i, m_.compose(p_, q_, ONE.clone().multiplyScalar(size)))
    })
    this.boxes.instanceMatrix.needsUpdate = this.boxCores.instanceMatrix.needsUpdate = true
    this.bulbs.forEach((m, i) => {
      const go = game.clock >= 0
      m.emissive.set(go ? '#22ff66' : '#ff1f3d')
      m.emissiveIntensity = (go ? game.clock < 6 || game.phase === 'done' : game.clock > -3 + i) ? 3 : 0
    })
    this.sparks.update(dt)
    this.aim(camera, dt, title)
    this.dome.position.copy(camera.position)
  }

  /** Draws the hologram map in a corner; `box` in CSS pixels from the bottom left. */
  drawMini(box: { x: number; y: number; w: number; h: number }) {
    const { gl } = this
    const auto = gl.autoClear
    gl.autoClear = false
    gl.setScissorTest(true)
    gl.setViewport(box.x, box.y, box.w, box.h)
    gl.setScissor(box.x, box.y, box.w, box.h)
    gl.getClearColor(c_)
    const alpha = gl.getClearAlpha()
    gl.setClearColor('#0c1430', 1)
    gl.clear(true, true, false)
    gl.setClearColor(c_, alpha)
    this.miniCamera.aspect = box.w / box.h
    this.miniCamera.updateProjectionMatrix()
    gl.render(this.mini, this.miniCamera)
    gl.setScissorTest(false)
    const size = gl.getDrawingBufferSize(v2_)
    gl.setViewport(0, 0, size.x / gl.getPixelRatio(), size.y / gl.getPixelRatio())
    gl.autoClear = auto
  }

  dispose() {
    this.gone = true
    this.junk.forEach((x) => x.dispose())
    this.flameMaterial.dispose()
    for (const geometry of this.puddles.values()) {
      geometry.dispose()
    }
    this.nutMaterial.dispose()
  }
}
