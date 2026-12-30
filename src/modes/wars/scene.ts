import { reached } from '../../core/chip'
import { must } from '../../core/must'
import {
  type Vector3,
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  type CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  type PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  RingGeometry,
  Scene,
  SphereGeometry,
  Texture,
  type WebGLRenderer,
} from 'three'
import { breathe } from '../../core/Loading'
import type { Part } from '../../core/part'
import { drawBench, drawSheet, makeLook, makeShop, type Open, openAt } from '../kart/look'
import { canvasTexture, fluted } from '../kart/models'
import { clutter, makeProps } from '../kart/props'
import { Bits } from './bits'
import { lookOf, Pose } from './crew'
import { GOING } from './crowd'
import { Doll } from './doll'
import { edgesOf } from './edges'
import { buildGround, drawFloor } from './ground'
import { compiled } from './lens'
import { deckOf, HOOK, modelOf, SPOT, type Stance } from './guns'
import { BONES, Kit, Puppet, solve } from './puppet'
import { KINDS } from './roster'
import { type Arena, heading, PAD, place } from './route'
import { type Building, buildingOf } from './shops'
import { type Act, type Event, type Gun, type Shot, Sim, STEP, type Unit } from './sim'
import { reachOf, type TurretId, turret, TURRETS } from './turrets'
import { V, clamp } from './maths'

/* The picture of a battle: the road and the shops built on it, the workers, the machines and what flies about. */

export interface Ready {
  part: Part
  arena: Arena
  open: Open
  note: string
}
export interface Team {
  name: string
  color: string
  dark: string
}

const m_ = new Matrix4()
const m2_ = new Matrix4()
const m3_ = new Matrix4()
const q_ = new Quaternion()
const q2_ = new Quaternion()
const p_ = V()
const p2_ = V()
const p3_ = V()
const d_ = V()
const s_ = V()
const c_ = new Color()
const UP = V(0, 0, 1)
const EAST = V(1, 0, 0)
const NORTH = V(0, 1, 0)
const TILT = V(1, 1, 0).normalize()
const WHITE = new Color('#ffffff')
const ZERO = V()
const BLACK = new Color('#0b0d18')
const GREEN = new Color('#54e08a')
const YELLOW = new Color('#ffe45c')
const rnd = (r = 1) => (Math.random() - 0.5) * 2 * r
const back = (x: number) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2
const matrices = () => Array.from({ length: BONES }, () => new Matrix4())

/** Lets the page draw once enough has been done since the last time it could. */
export const inPieces = (slice = 11) => {
  let last = performance.now()
  return async () => {
    if (performance.now() - last < slice) {
      return
    }
    await breathe()
    last = performance.now()
  }
}

/** Drops in, lands, stays, leaves. */
interface Fallen {
  at: Vector3
  tilt: Quaternion
  born: number
}
/** One slot of a shop as it is drawn. */
interface Slot {
  since: number
  joints: Array<Matrix4>
  gun: Gun | null
  gunSince: number
  gunJoints: Array<Matrix4>
  yaw: number
  pitch: number
  out: number
  tip: Vector3
  at: Vector3
  stance: Stance
}
interface Site {
  age: number
  shown: number
  since: number
  hit: number
  door: number
  joints: Array<Matrix4>
  root: Matrix4
  inverse: Matrix4
  pose: Pose
  slots: Array<Slot>
  ruin: number
  smoke: number
}
interface Streak {
  a: Vector3
  b: Vector3
  born: number
  life: number
  color: Color
  wide: number
}

export class WarScene {
  readonly scene = new Scene()
  readonly sparks: Bits
  readonly puffs: Bits
  shake = 0
  /** Where the camera should look when it follows. */
  readonly focus = V()
  dark = 0
  time = 0
  /** For the sounds: what happened this frame. */
  heard: Array<Event> = []
  /** A turret somebody is thinking of buying: how far it would reach is painted on the road. */
  wish: TurretId | null = null
  sim!: Sim
  teams!: [Team, Team]
  private readonly junk: Array<{ dispose: () => void }> = []
  private lights!: { sun: DirectionalLight; sky: HemisphereLight; env: number }
  private dome!: Mesh
  private readonly crew = new Map<string, Puppet>()
  private readonly halls: Array<Puppet> = []
  private readonly guns = new Map<TurretId, Puppet>()
  private readonly decks = new Map<string, Puppet>()
  private readonly dolls = new Map<number, Doll>()
  private rings!: InstancedMesh
  private bars!: InstancedMesh
  private rods!: InstancedMesh
  private blobs!: InstancedMesh
  private lines!: InstancedMesh
  private crates!: InstancedMesh
  private oil!: InstancedMesh
  private taps!: InstancedMesh
  private waves!: InstancedMesh
  private band!: { group: Group; strip: Mesh<BufferGeometry, MeshBasicMaterial>; edge: Mesh; shown: number }
  private waveList: Array<{ at: Vector3; born: number; size: number; life: number; color: Color }> = []
  private tapList: Array<Fallen> = []
  private streaks: Array<Streak> = []
  private key!: Mesh
  private spindle!: Group
  private flag!: { cloth: Mesh<BufferGeometry, MeshStandardMaterial>; now: number }
  private sites!: [Site, Site]
  private readonly colors = [0, 1].map(() => ({ team: new Color(), dark: new Color() }))
  private readonly signs: Array<{ mesh: Mesh; map: CanvasTexture; name: string }> = []
  private floor!: { map: CanvasTexture; name: string }
  private steel!: { color: BufferAttribute; theirs: Uint32Array }
  private readonly opens = new Map<number, number>()
  private cheers: [number, number] = [0, 0]
  /** Pictures the graphics chip has not seen yet. Sent one at a time, so that no frame waits for all of them. */
  private readonly maps: Array<Texture> = []
  /** Part of a step since the last one, 0..1. */
  private f = 1
  private lag = 0

  readonly gl: WebGLRenderer
  readonly ready: Ready
  private constructor(gl: WebGLRenderer, ready: Ready) {
    this.gl = gl
    this.ready = ready
    this.sparks = new Bits(
      this.keep(new IcosahedronGeometry(1, 0)),
      this.keep(new MeshBasicMaterial({ toneMapped: false })),
      1000,
    )
    this.puffs = new Bits(
      this.keep(new IcosahedronGeometry(1, 1)),
      this.keep(
        new MeshStandardMaterial({ roughness: 1, metalness: 0, transparent: true, opacity: 0.72, depthWrite: false }),
      ),
      420,
    )
    this.keep(this.sparks.mesh)
    this.keep(this.puffs.mesh)
  }
  private keep<X extends { dispose: () => void }>(x: X) {
    this.junk.push(x)
    return x
  }

  /**
   * Builds everything there will ever be in here, for every battle on this part, in steps short enough that the page
   * keeps moving. `tell` hears how far it is, 0..1. Null if nobody is waiting any more.
   */
  static async make(
    gl: WebGLRenderer,
    ready: Ready,
    teams: [Team, Team],
    tell: (done: number) => void,
    gone: () => boolean,
  ) {
    const view = new WarScene(gl, ready)
    const pause = inPieces()
    // The hall that lights everything needs these two, and asks for them all at once.
    const hall = new Scene()
    const walls = [{ map: view.keep(new Texture()), depthWrite: false, fog: false }, {}].map((o) =>
      view.keep(new MeshBasicMaterial({ ...o, side: BackSide })),
    )
    hall.add(...walls.map((m) => new Mesh(view.keep(new BoxGeometry()), m)))
    const lit = await compiled(gl, hall)
    const steps = [...view.steps(teams)]
    for (const [i, step] of steps.entries()) {
      if (gone()) {
        view.dispose()
        return null
      }
      step()
      if (i === 0) {
        lit()
      }
      tell((i + 1) / steps.length)
      await pause()
    }
    return view
  }

  private *steps(teams: [Team, Team]): Generator<() => void> {
    const { scene } = this
    const keep = <X extends { dispose: () => void }>(x: X) => this.keep(x)
    const { part, arena, open } = this.ready
    const { lit } = makeLook(open)
    const solid = (g: BufferGeometry, m: MeshStandardMaterial | MeshBasicMaterial, shadow = true) => {
      const mesh = new Mesh(g, m)
      mesh.castShadow = mesh.receiveShadow = shadow
      scene.add(mesh)
      return mesh
    }
    const show = (t: CanvasTexture) => {
      this.maps.push(t)
      return keep(t)
    }
    yield () => {
      const shop = keep(makeShop(this.gl, false))
      this.dome = shop.dome
      scene.add(shop.dome)
      scene.environment = shop.env
      scene.environmentIntensity = 0.62
      const sky = new HemisphereLight('#eaf2ff', '#b98c5e', 0.7)
      const sun = keep(new DirectionalLight('#fff0d8', 3.1))
      sun.castShadow = true
      const mid = place(arena, arena.L / 2, 0)
      // Over the left shoulder of whoever is watching, so faces are lit and shadows fall away and to the right.
      const n = arena.N[arena.n >> 1]!
      const t = arena.T[arena.n >> 1]!
      sun.target.position.copy(mid)
      sun.position
        .copy(mid)
        .addScaledVector(V(-t.x * 0.55 - n.x * 0.55, -t.y * 0.55 - n.y * 0.55, 1.15).normalize(), 420)
      // The picture of the shadows lies along the road and is no wider than what is looked at.
      const { camera } = sun.shadow
      camera.up.set(t.x, t.y, 0)
      m_.lookAt(sun.position, mid, camera.up).setPosition(sun.position).invert()
      const box = { left: 1e9, right: -1e9, bottom: 1e9, top: -1e9, near: 60, far: 900 }
      for (let s = -PAD - 4; s <= arena.L + PAD + 4; s += 8) {
        for (const [across, h] of [
          [-62, 0],
          [62, 0],
          [-20, 40],
          [20, 40],
        ] as const) {
          this.locate(s, across, h, p_).applyMatrix4(m_)
          box.left = Math.min(box.left, p_.x)
          box.right = Math.max(box.right, p_.x)
          box.bottom = Math.min(box.bottom, p_.y)
          box.top = Math.max(box.top, p_.y)
        }
      }
      Object.assign(camera, box)
      sun.shadow.mapSize.set(
        Math.min(3072, Math.ceil((3072 * (box.right - box.left)) / (box.top - box.bottom) / 128) * 128),
        3072,
      )
      sun.shadow.bias = -0.0004
      sun.shadow.normalBias = 0.1
      sun.shadow.radius = 2
      scene.add(sky, sun, sun.target)
      this.lights = { sun, sky, env: scene.environmentIntensity }
    }
    let edges!: BufferGeometry
    yield () => {
      solid(
        part.geometry,
        keep(
          lit(
            {
              color: '#c6ccd4',
              metalness: 0.72,
              roughness: 0.42,
              polygonOffset: true,
              polygonOffsetFactor: 1,
              polygonOffsetUnits: 1,
            },
            { marks: 1 },
          ),
        ),
      )
      edges = keep(edgesOf(part.geometry, part.model))
      scene.add(
        new LineSegments(edges, keep(new LineBasicMaterial({ color: '#1d2530', transparent: true, opacity: 0.55 }))),
      )
    }
    yield () => {
      // Half the size will do: it is never in focus.
      const wood = show(
        canvasTexture(1024, 1024, (g) => {
          g.scale(0.5, 0.5)
          drawBench(g)
        }),
      )
      wood.wrapS = wood.wrapT = RepeatWrapping
      wood.repeat.set(3, 3)
      const bench = solid(
        keep(new PlaneGeometry(2400, 2400)),
        keep(lit({ map: wood, roughness: 0.6, metalness: 0, envMapIntensity: 0.7 })),
      )
      bench.position.set(part.center.x, part.center.y, arena.bench - 0.05)
      bench.castShadow = false
    }
    yield () => {
      const sheet = show(
        canvasTexture(2048, 1448, (g) => {
          drawSheet(part, edges.getAttribute('position').array)(g)
          g.fillStyle = '#f1efe6'
          g.fillRect(2048 - 750, 1448 - 98, 690, 46)
          g.fillStyle = '#1d2a4a'
          g.font = '34px ui-monospace, Menlo, monospace'
          g.fillText('DO NOT FIGHT ON PART', 2048 - 740, 1448 - 64)
        }),
      )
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
      paper.position.set(part.center.x + 18, part.center.y - 26, arena.bench)
      paper.rotation.z = -0.07
      paper.castShadow = false
    }
    const skin = (s: { geometry: BufferGeometry; metal: boolean }) =>
      solid(
        keep(s.geometry),
        keep(
          lit(
            s.metal
              ? { vertexColors: true, metalness: 0.88, roughness: 0.33 }
              : { vertexColors: true, metalness: 0, roughness: 0.32 },
          ),
        ),
      )
    yield () => {
      const ground = buildGround(part, arena, [teams[0].color, MARK])
      const map = show(canvasTexture(4096, 640, () => {}))
      map.anisotropy = 8
      this.floor = { map, name: '' }
      solid(keep(ground.floor), keep(lit({ map, roughness: 0.48, metalness: 0.05, side: DoubleSide }))).castShadow =
        false
      solid(keep(ground.steel), keep(lit({ vertexColors: true, roughness: 0.42, metalness: 0.3, side: DoubleSide })))
      // Which corners are painted in the color of the other shop: that changes, the rest never does.
      const painted = ground.steel.getAttribute('color')
      const color = must(painted instanceof BufferAttribute ? painted : null, 'color')
      const theirs: Array<number> = []
      c_.set(MARK)
      for (let i = 0; i < color.count; i++) {
        if (Math.abs(color.getX(i) - c_.r) + Math.abs(color.getY(i) - c_.g) + Math.abs(color.getZ(i) - c_.b) < 1e-3) {
          theirs.push(i)
        }
      }
      this.steel = { color, theirs: Uint32Array.from(theirs) }
      for (const s of ground.skins) {
        skin(s)
      }
    }
    yield () => {
      for (const s of makeProps(clutter(part), arena.bench)) {
        skin(s)
      }
    }

    // Everybody.
    for (const k of KINDS) {
      yield () => this.crew.set(k.id, this.puppet(lookOf(k.id).geometry, 60))
    }
    for (let age = 0; age < 5; age++) {
      yield () => {
        this.halls.push(this.puppet(buildingOf(age).geometry, 2, { outline: 0.13, rough: 0.6 }))
        for (const slot of [0, 2]) {
          this.decks.set(
            `${age}${String(slot === 2)}`,
            this.puppet(deckOf(age, slot).geometry, 6, { outline: 0.1, rough: 0.6 }),
          )
        }
      }
    }
    for (const t of TURRETS) {
      yield () => this.guns.set(t.id, this.puppet(modelOf(t.id).geometry, 6, { outline: 0.1 }))
    }
    this.sites = [this.site(0), this.site(1)]

    const flat = (m: MeshBasicMaterial | MeshStandardMaterial, g: BufferGeometry, n: number, shadow = false) => {
      const mesh = new InstancedMesh(keep(g), keep(m), n)
      mesh.frustumCulled = false
      mesh.count = 0
      mesh.castShadow = shadow
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.setColorAt(0, WHITE)
      scene.add(keep(mesh))
      return mesh
    }
    const decal = {
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }
    yield () => {
      this.rings = flat(new MeshBasicMaterial({ ...decal, opacity: 0.85 }), new RingGeometry(0.8, 1, 28), 70)
      this.bars = flat(
        new MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: true, toneMapped: false }),
        new PlaneGeometry(1, 1),
        140,
      )
      this.bars.renderOrder = 12
      this.oil = flat(
        new MeshStandardMaterial({ ...decal, color: '#1a1408', roughness: 0.05, metalness: 0.4, opacity: 0.82 }),
        new CylinderGeometry(1, 1, 0.02, 20).rotateX(Math.PI / 2),
        16,
      )
      const rod = new Kit()
        .rod(0.2, 0.2, 1.5, '#c9ced6', [-0.8, 0, 0], { axis: 'x', sides: 8 })
        .rod(0.2, 0.02, 0.6, '#ffffff', [0.7, 0, 0], { axis: 'x', sides: 8 })
        .done()
      this.rods = flat(new MeshStandardMaterial({ vertexColors: true, metalness: 0.9, roughness: 0.25 }), rod, 90, true)
      this.blobs = flat(
        new MeshStandardMaterial({ roughness: 0.08, metalness: 0.1, emissive: '#ffffff', emissiveIntensity: 0.12 }),
        new SphereGeometry(1, 10, 8),
        220,
      )
      this.lines = flat(
        new MeshBasicMaterial({
          transparent: true,
          opacity: 0.9,
          blending: AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
        new CylinderGeometry(1, 1, 1, 6).rotateZ(-Math.PI / 2).translate(0.5, 0, 0),
        110,
      )
      const crate = new Kit()
        .box([2.6, 2.2, 0.3], '#c99a5b', [0, 0, 0], { r: 0.03 })
        .box([1.9, 1.7, 1.3], '#a87840', [0, 0, 0.8], { r: 0.08 })
        .box([2, 0.3, 1.4], '#e9edf2', [0, 0, 0.8], { r: 0.02 })
        .done()
      this.crates = flat(new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), crate, 40, true)
      // A tap, broken where they all break.
      const tap = new Kit()
        .add(
          fluted(4, 4.4, 1.2, 0.4, (y) => (y < 0.12 ? 0.35 + y * 4 : 0.85)).rotateX(Math.PI / 2),
          '#d7ab4a',
          [0, 0, 2.2],
        )
        .rod(0.85, 0.75, 0.7, '#8a7a55', [0, 0, 4.4])
        .done()
      this.taps = flat(
        new MeshStandardMaterial({ vertexColors: true, metalness: 0.95, roughness: 0.25 }),
        tap,
        60,
        true,
      )
      this.waves = flat(
        new MeshBasicMaterial({ ...decal, opacity: 0.8, toneMapped: false, blending: AdditiveBlending }),
        new RingGeometry(0.86, 1, 40),
        24,
      )
      scene.add(this.sparks.mesh, this.puffs.mesh)
      this.reach()
    }
    yield () => {
      // The chuck key, forty times life size.
      const key = new Kit()
        .rod(1.2, 1.2, 15, '#aeb6bf', [0, 0, -9], { metal: 1 })
        .box([2, 2, 3], '#c9ced6', [0, 0, -10], { metal: 1, r: 0.15 })
        .rod(1.9, 1.9, 4.2, '#7f8791', [0, 0, 5], { metal: 1 })
        .rod(0.75, 0.75, 17, '#c9ced6', [0, -8.5, 7.2], { axis: 'y', metal: 1 })
        .ball(1.3, '#e8493a', [0, -8.7, 7.2])
        .ball(1.3, '#e8493a', [0, 8.7, 7.2])
        .done()
      const shiny = keep(new MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.28 }))
      this.key = new Mesh(keep(key), shiny)
      this.key.castShadow = true
      this.key.visible = false
      this.key.frustumCulled = false
      const mill = new Kit()
        .rod(9, 9, 24, '#eceff1', [0, 0, 24])
        .rod(6.4, 7.6, 5, '#aeb6bf', [0, 0, 19])
        .rod(4, 5.6, 6, '#3a4048', [0, 0, 13])
        .rod(3, 3, 5, '#8b929c', [0, 0, 9])
        .rod(6.6, 6.2, 5, '#4a5059', [0, 0, 4])
      for (let i = 0; i < 8; i++) {
        mill.box([2.3, 1, 2.6], '#f2c23c', [Math.cos(i * 0.785) * 6.2, Math.sin(i * 0.785) * 6.2, 3.2], {
          turn: [0, 0, i * 0.785],
          r: 0.1,
          metal: 1,
        })
      }
      this.spindle = new Group()
      this.spindle.add(new Mesh(keep(mill.done()), shiny))
      this.spindle.children[0]!.castShadow = true
      this.spindle.visible = false
      scene.add(this.key, this.spindle)

      // The flag in the middle belongs to whoever got there last.
      const group = new Group()
      const at = place(arena, arena.L / 2, 13.8)
      group.position.copy(at)
      group.rotation.z = heading(arena, arena.L / 2).turn
      const pole = new Mesh(
        keep(
          new Kit()
            .rod(0.3, 0.22, 17, '#d5dae2', [0, 0, 0], { metal: 0.6 })
            .ball(0.5, '#e6b43c', [0, 0, 17.2])
            .rod(1.3, 1, 1.2, '#3a4048', [0, 0, 0])
            .done(),
        ),
        shiny,
      )
      pole.castShadow = true
      const cloth = new Mesh(
        keep(new PlaneGeometry(9, 5, 14, 3).rotateX(Math.PI / 2).translate(4.6, 0, 13.9)),
        keep(new MeshStandardMaterial({ color: '#dfe3e8', side: DoubleSide, roughness: 0.8 })),
      )
      cloth.castShadow = true
      group.add(pole, cloth)
      scene.add(group)
      this.flag = { cloth, now: -1 }
    }
    for (const team of [0, 1] as const) {
      yield () => this.sign(team)
    }
    yield () => this.paint(teams)
    for (const [i] of [0, 1, 2, 3, 4].entries()) {
      yield () => {
        const t = this.maps[i]
        if (t) {
          this.gl.initTexture(t)
        }
      }
    }
  }
  private puppet(g: BufferGeometry, room: number, o?: { outline?: number; rough?: number }) {
    const p = this.keep(new Puppet(g, room, o))
    this.scene.add(...p.root)
    return p
  }

  private site(team: 0 | 1): Site {
    const { arena } = this.ready
    const s = team !== 0 ? arena.L : 0
    const root = new Matrix4()
      .makeRotationZ(heading(arena, s).turn + (team !== 0 ? Math.PI : 0))
      .setPosition(place(arena, s, 0))
    return {
      age: 0,
      shown: 0,
      since: 9,
      hit: 0,
      door: 0,
      joints: matrices(),
      root,
      inverse: root.clone().invert(),
      pose: new Pose(5),
      slots: [],
      ruin: 0,
      smoke: 0,
    }
  }
  /** The name over each shop, facing whoever is watching. */
  private sign(team: 0 | 1) {
    const { arena } = this.ready
    const map = this.keep(canvasTexture(1024, 220, () => {}))
    this.maps.push(map)
    const mesh = new Mesh(
      this.keep(new PlaneGeometry(15.6, 3.36).rotateX(Math.PI / 2)),
      this.keep(
        new MeshStandardMaterial({
          map,
          emissiveMap: map,
          emissive: '#ffffff',
          emissiveIntensity: 0.4,
          roughness: 0.5,
          transparent: true,
          alphaTest: 0.5,
        }),
      ),
    )
    const s = team !== 0 ? arena.L + 12.4 : -12.4
    mesh.position.copy(place(arena, s, -10.5))
    mesh.rotation.z = heading(arena, s).turn
    mesh.castShadow = true
    this.signs.push({ mesh, map, name: '' })
    this.scene.add(mesh)
  }
  /** Names and colors of whoever is fighting, on the signs, the floor and the kerbs. Nothing to do if they are up already. */
  private paint(teams: [Team, Team]) {
    const { arena, note } = this.ready
    for (const team of [0, 1] as const) {
      const { name, color, dark } = teams[team]
      this.colors[team]!.team.set(color)
      this.colors[team]!.dark.set(dark)
      const sign = this.signs[team]!
      if (sign.name === name) {
        continue
      }
      sign.name = name
      const g = must(sign.map.image.getContext('2d'))
      g.clearRect(0, 0, 1024, 220)
      g.fillStyle = color
      g.beginPath()
      g.roundRect(6, 6, 1012, 208, 46)
      g.fill()
      g.lineWidth = 12
      g.strokeStyle = '#ffffff'
      g.beginPath()
      g.roundRect(20, 20, 984, 180, 36)
      g.stroke()
      g.fillStyle = '#ffffff'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = '900 118px ui-rounded, "SF Pro Rounded", "Avenir Next", system-ui'
      g.fillText(name, 512, 116, 920)
      sign.map.needsUpdate = true
    }
    if (this.floor.name === teams[1].name) {
      return
    }
    this.floor.name = teams[1].name
    const canvas = this.floor.map.image
    drawFloor(
      arena,
      [teams[0].color, teams[1].color],
      [teams[0].name, teams[1].name],
      note,
    )(must(canvas.getContext('2d')))
    this.floor.map.needsUpdate = true
    const { color, theirs } = this.steel
    const { r, g, b } = this.colors[1]!.team
    for (const i of theirs) {
      color.setXYZ(i, r, g, b)
    }
    color.needsUpdate = true
  }
  /** Another battle in the same place. */
  begin(sim: Sim, teams: [Team, Team]) {
    this.sim = sim
    this.teams = teams
    this.paint(teams)
    this.dolls.clear()
    this.opens.clear()
    this.sparks.clear()
    this.puffs.clear()
    this.key.visible = this.spindle.visible = this.band.group.visible = false
    this.waveList = []
    this.tapList = []
    this.streaks = []
    this.cheers = [0, 0]
    this.shake = this.dark = 0
    this.wish = null
    this.sites.forEach((x, team) =>
      Object.assign(x, {
        age: 0,
        shown: sim.sides[team]!.age,
        since: 9,
        hit: 0,
        door: 0,
        slots: [],
        ruin: 0,
        smoke: 0,
      }),
    )
  }

  /** The strip of road a turret covers. */
  private reach() {
    const { arena } = this.ready
    const n = Math.floor(arena.L / BAND)
    const pos = new Float32Array((n + 1) * 6)
    const index: Array<number> = []
    for (let i = 0; i <= n; i++) {
      const w = arena.lane.half(i * BAND)
      pos.set([...place(arena, i * BAND, -w).toArray(), ...place(arena, i * BAND, w).toArray()], i * 6)
      if (i < n) {
        index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3)
      }
    }
    const g = this.keep(new BufferGeometry().setAttribute('position', new BufferAttribute(pos, 3)).setIndex(index))
    const paint = { transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false }
    const strip = new Mesh(g, this.keep(new MeshBasicMaterial({ ...paint, color: '#8df2a0', opacity: 0.2 })))
    const edge = new Mesh(
      this.keep(new PlaneGeometry(0.9, arena.lane.half(20) * 2)),
      this.keep(new MeshBasicMaterial({ ...paint, color: '#d9ffe0', opacity: 0.95 })),
    )
    strip.position.z = 0.22
    strip.frustumCulled = edge.frustumCulled = false
    const group = new Group()
    group.add(strip, edge)
    group.visible = false
    this.scene.add(group)
    this.band = { group, strip, edge, shown: 0 }
  }

  /** From lane to world. */
  locate(s: number, t: number, h: number, out = V()) {
    place(this.ready.arena, s, t, out)
    out.z += h
    return out
  }
  /** Over somebody's head, where it is drawn right now. */
  over(u: Unit, more: number, out: Vector3) {
    const d = this.dolls.get(u.id)
    return d ? this.locate(d.s, d.t, d.h + more, out) : this.locate(u.s, u.t, u.h + more, out)
  }
  /** Where a slot of ours is in the picture, for a click or a label. */
  slotAt(slot: number, out: Vector3) {
    const x = this.sites[0]
    const [a, b, c] = SPOT[x.shown]![slot]!
    return out.set(a, b, c + 3).applyMatrix4(x.root)
  }

  private spark(
    p: Vector3,
    color: string,
    n: number,
    speed: number,
    o: { size?: number; life?: number; dir?: Vector3; up?: number } = {},
  ) {
    for (let i = 0; i < n; i++) {
      const k = o.dir ? speed * (0.4 + Math.random()) : 0
      this.sparks.emit(
        p,
        rnd(speed) + (o.dir?.x ?? 0) * k,
        rnd(speed) + (o.dir?.y ?? 0) * k,
        Math.abs(rnd(speed)) * 0.8 + (o.up ?? speed * 0.3) + (o.dir?.z ?? 0) * k,
        color,
        (o.size ?? 0.26) * (0.6 + Math.random() * 0.8),
        (o.life ?? 0.42) * (0.6 + Math.random() * 0.8),
        -95,
      )
    }
  }
  private puff(p: Vector3, n: number, size: number, speed: number, color = '#d9d5cc', life = 0.7) {
    for (let i = 0; i < n; i++) {
      this.puffs.emit(
        p3_.set(p.x + rnd(size), p.y + rnd(size), p.z + Math.random() * size * 0.5),
        rnd(speed),
        rnd(speed),
        Math.random() * speed * 0.7,
        color,
        size * (0.6 + Math.random() * 0.7),
        life * (0.6 + Math.random() * 0.8),
        3,
      )
    }
  }
  private wave(at: Vector3, size: number, life: number, color: string) {
    this.waveList.push({ at: at.clone(), born: this.time, size, life, color: new Color(color) })
    if (this.waveList.length > 24) {
      this.waveList.shift()
    }
  }
  private kick(amount: number, at?: Vector3) {
    this.shake = Math.min(
      1.6,
      Math.max(this.shake, amount * (at ? clamp(1.3 - at.distanceTo(this.focus) / 130, 0.15, 1) : 1)),
    )
  }
  private streak(a: Vector3, b: Vector3, color: string, wide: number, life = 0.28) {
    this.streaks.push({ a: a.clone(), b: b.clone(), born: this.time, life, color: new Color(color), wide })
  }
  /** Lightning: never the same way twice. */
  private bolt(a: Vector3, b: Vector3, color: string, wide: number) {
    let from = a.clone()
    const n = 7
    for (let i = 1; i <= n; i++) {
      const to = a.clone().lerp(b, i / n)
      if (i < n) {
        to.add(p3_.set(rnd(2.2), rnd(2.2), rnd(2.2)))
      }
      this.streak(from, to, color, wide, 0.2)
      if (i > 1 && Math.random() < 0.45) {
        this.streak(from, from.clone().add(p3_.set(rnd(6), rnd(6), rnd(5))), color, wide * 0.5, 0.14)
      }
      from = to
    }
  }

  private react(e: Event) {
    const { arena } = this.ready
    if (e.is === 'hurt') {
      const { u } = e
      const p = this.locate(u.s, u.t, u.h + (u.k.fly ? 1 : u.k.r * 1.5 + 1))
      const d = heading(arena, u.s).turn
      const dir = V(Math.cos(d) * e.dir, Math.sin(d) * e.dir, 0.3)
      const big = clamp(e.dmg / u.max, 0.1, 1)
      const doll = this.dolls.get(u.id)
      if (doll && e.dmg / u.max > 0.07) {
        doll.flash = 0.11
      }
      const metal = u.k.robot === true || (u.k.role === 'heavy' && u.k.id !== 'oldhand')
      if (e.by === 'coolant') {
        this.spark(p, '#8ff3ff', 4, 12, { dir, size: 0.32 })
      } else if (e.by === 'oilcan') {
        this.spark(p, '#e0a030', 6, 11, { dir, size: 0.34 })
      } else {
        this.spark(p, metal ? '#ffd166' : '#fff2c4', 3 + Math.round(big * 9), 17 + big * 16, {
          dir,
          size: 0.24 + big * 0.16,
        })
      }
      if (e.edge) {
        this.spark(p, '#ffffff', 3, 26, { dir, size: 0.3, life: 0.22 })
      }
      if (big > 0.45) {
        this.kick(0.14 * big, p)
      }
    } else if (e.is === 'contact') {
      if (e.big === 0) {
        return
      }
      const p = this.locate(e.s, e.t, 0.4)
      if (e.u.k.id === 'programmer') {
        // The programme, in the flesh: a cutter from above, and the path it leaves.
        this.streak(this.locate(e.s, e.t, 34), p, '#63e6ff', 1.5)
        this.wave(p, 9, 0.45, '#63e6ff')
        this.spark(p, '#9af3ff', 18, 34, { size: 0.3 })
        this.kick(0.22, p)
      } else {
        this.wave(p, e.u.k.round ? 13 : 9, 0.38, '#fff0cc')
        this.puff(p, 7, 1.3, 13)
        this.spark(p, '#ffd166', 12, 26)
        this.kick(0.34, p)
      }
    } else if (e.is === 'down') {
      const p = this.locate(e.u.s, e.u.t, 1.5)
      this.puff(p, e.u.k.role === 'heavy' ? 12 : 4, e.u.k.r * 0.55, 10)
      if (e.u.k.role === 'heavy') {
        this.spark(p, '#ff9d3c', 26, 34, { size: 0.4, life: 0.7 })
        this.wave(p, 11, 0.5, '#ffb35c')
        this.kick(0.45, p)
      }
    } else if (e.is === 'again') {
      this.wave(this.locate(e.u.s, e.u.t, 0.3), 6, 0.6, '#ffe27a')
      this.spark(this.locate(e.u.s, e.u.t, 5), '#ffe27a', 14, 16)
    } else if (e.is === 'shoot') {
      const { shot } = e
      const d = V()
        .copy(this.locate(shot.to.s, shot.to.t, shot.to.h))
        .sub(this.locate(shot.from.s, shot.from.t, shot.from.h))
        .normalize()
      const p = this.muzzle(shot)
      if (shot.kind === 'probe') {
        this.streak(p, this.locate(shot.to.s, shot.to.t, shot.to.h), '#ff4a5e', 0.32)
        this.spark(p, '#ff6b7a', 8, 14, { dir: d, size: 0.3, life: 0.2 })
        this.wave(this.locate(shot.from.s, shot.from.t, 0.2), 4, 0.3, '#ff9aa4')
      } else if (shot.kind === 'coolant' || shot.kind === 'jet') {
        this.spark(p, '#c9fbff', 3, 9, { dir: d, size: 0.24, life: 0.2 })
      } else if (shot.kind === 'rivet' || shot.kind === 'screw') {
        this.spark(p, '#ffd98a', 3, 12, { dir: d, size: 0.24, life: 0.16 })
      } else if (shot.kind === 'tailstock' || shot.kind === 'bar' || shot.kind === 'drill') {
        this.puff(p, shot.kind === 'drill' ? 2 : 5, 0.7, 8, '#e6e1d6', 0.4)
        this.spark(p, '#ffd166', 6, 18, { dir: d, size: 0.3, life: 0.25 })
      }
    } else if (e.is === 'land') {
      const p = this.locate(e.s, e.t, 0.5)
      if (e.shot.kind === 'drone') {
        this.puff(p, 6, 1.1, 12)
        this.spark(p, '#c99a5b', 12, 24, { size: 0.4 })
        this.wave(p, 6, 0.35, '#ffe0a8')
        this.kick(0.16, p)
      } else if (e.shot.kind === 'bucket' || e.shot.kind === 'pallet') {
        const wood = e.shot.kind === 'pallet'
        this.puff(p, 7, 1.2, 14)
        this.spark(p, wood ? '#c99a5b' : '#e8edf4', 14, 28, { size: 0.42 })
        this.wave(p, turret[e.shot.kind].splash, 0.35, '#ffe0a8')
        this.kick(0.18, p)
      } else if (e.shot.kind === 'tailstock' || e.shot.kind === 'bar') {
        this.kick(0.12, p)
      }
    } else if (e.is === 'zap') {
      const a = this.sites[e.team].slots[e.slot]?.tip
      if (!a) {
        return
      }
      const b = this.locate(e.s, e.t, e.h)
      if (e.id === 'setter') {
        this.streak(a, b, '#ff4a5e', 0.24, 0.12)
        this.spark(b, '#ff8a96', 2, 12, { size: 0.26, life: 0.2 })
      } else if (e.id === 'edm') {
        this.bolt(a, b, '#8fd0ff', 0.32)
        this.bolt(a, b, '#ffffff', 0.16)
        this.wave(this.locate(e.s, e.t, 0.3), turret.edm.splash, 0.35, '#8fd0ff')
        this.spark(b, '#bfe8ff', 26, 34, { size: 0.36, life: 0.5 })
        this.kick(0.14, b)
      } else if (e.id === 'waterjet') {
        this.streak(a, b, '#bfeaff', 0.42, 0.34)
        this.streak(a, b, '#ffffff', 0.18, 0.34)
        this.spark(b, '#dff6ff', 18, 26, { size: 0.34, life: 0.4 })
        this.puff(b, 4, 0.9, 9, '#eef6fb', 0.4)
      } else {
        // On through whoever is behind.
        const on = b.clone().sub(a).setZ(0).normalize().multiplyScalar(16).add(b).setZ(b.z)
        this.streak(a, on, '#ff5a2a', 0.62, 0.36)
        this.streak(a, on, '#fff0c4', 0.24, 0.36)
        this.spark(b, '#ff9d3c', 22, 30, { size: 0.4, life: 0.6 })
        this.wave(this.locate(e.s, e.t, 0.3), 6, 0.3, '#ff7a3c')
        this.kick(0.12, b)
      }
    } else if (e.is === 'slot') {
      const p = this.slotOf(e.team, e.slot)
      this.puff(p, 10, 1.6, 14)
      this.spark(p, '#ffd34d', 24, 26, { size: 0.36, life: 0.7 })
      this.wave(p, 7, 0.5, '#ffe27a')
    } else if (e.is === 'turret') {
      const p = this.slotOf(e.team, e.slot)
      this.puff(p, e.id ? 9 : 14, 1.5, 12)
      if (e.id) {
        this.spark(p, '#ffffff', 22, 24, { size: 0.36, life: 0.6 })
      }
      this.wave(p, 8, 0.5, e.id ? this.teams[e.team].color : '#ffd34d')
    } else if (e.is === 'wall') {
      const x = this.sites[e.team]
      x.hit = Math.min(1, x.hit + (e.heavy ? 0.7 : 0.25))
      const p = this.locate(e.s + (e.team !== 0 ? 0.5 : -0.5), e.t, 4)
      this.spark(p, '#ffd166', e.heavy ? 14 : 5, 24)
      if (e.heavy) {
        this.puff(p, 5, 1.2, 10)
      }
      this.kick(e.heavy ? 0.25 : 0.06, p)
    } else if (e.is === 'age') {
      this.sites[e.team].since = 0
      this.cheers[e.team] = 1.6
    } else if (e.is === 'tap') {
      const p = this.locate(e.s, e.t, 0)
      this.tapList.push({
        at: p,
        tilt: new Quaternion().setFromAxisAngle(V(rnd(), rnd(), 0).normalize(), Math.random() * 0.42),
        born: this.time,
      })
      if (this.tapList.length > 58) {
        this.tapList.shift()
      }
      this.spark(p, '#ffd98a', 7, 25)
      this.puff(p, 2, 0.7, 7)
      this.kick(0.17, p)
    } else if (e.is === 'crash') {
      const p = this.locate(e.s, e.t, 0)
      this.puff(p, 14, 1.8, 20)
      this.wave(p, 13, 0.5, '#fff0cc')
      this.spark(p, '#ffd166', 24, 36)
      this.kick(0.6, p)
    } else if (e.is === 'air') {
      const s = e.team !== 0 ? arena.L : 0
      const d = heading(arena, s).turn + (e.team !== 0 ? Math.PI : 0)
      const a = this.sites[e.team].slots[e.slot]?.tip ?? this.locate(s, 0, 12)
      for (let i = 0; i < 40; i++) {
        const k = 55 + Math.random() * 60
        this.puffs.emit(
          p_.copy(a).add(p3_.set(rnd(1.5), rnd(1.5), rnd(1))),
          Math.cos(d) * k + rnd(16),
          Math.sin(d) * k + rnd(16),
          -34 + rnd(12),
          '#eef6fb',
          0.9 + Math.random(),
          0.5,
          40,
        )
      }
      this.wave(this.locate(e.team !== 0 ? arena.L - 14 : 14, 0, 0.3), 24, 0.45, '#dff3ff')
      this.kick(0.25)
    } else if (e.is === 'lookout') {
      this.wave(this.locate(arena.L / 2, 0, 0.3), 15, 0.8, this.teams[e.team === 1 ? 1 : 0].color)
      if (e.team === 0) {
        this.spark(this.locate(arena.L / 2, 13.8, 14), '#ffffff', 20, 18)
      }
    } else if (e.is === 'special') {
      if (e.id === 'simul') {
        for (const u of this.sim.of(e.team)) {
          this.wave(this.locate(u.s, u.t, 0.3), 6, 0.6, '#ffe45c')
        }
      }
      this.kick(0.3)
    } else if (e.is === 'claim') {
      // Everything that was under the roof comes out through the door.
      const s = e.team !== 0 ? arena.L : 0
      const d = heading(arena, s).turn + (e.team !== 0 ? Math.PI : 0)
      for (let i = 0; i < 60; i++) {
        this.puffs.emit(
          this.locate(s, rnd(11), 1 + Math.random() * 10, p_),
          Math.cos(d) * (50 + Math.random() * 110) + rnd(14),
          Math.sin(d) * (50 + Math.random() * 110) + rnd(14),
          rnd(12),
          i % 3 !== 0 ? '#e6e1d6' : '#ffb35c',
          1.6 + Math.random() * 1.6,
          0.8,
          4,
        )
      }
      this.spark(this.locate(s, 0, 8), '#ff9d3c', 70, 60, {
        size: 0.6,
        life: 1.1,
        dir: V(Math.cos(d), Math.sin(d), 0.4),
      })
      this.wave(this.locate(s, 0, 0.3), 52, 0.8, '#ffb35c')
      this.sites[e.team].hit = 1
      this.kick(1.2)
    } else if (e.is === 'over') {
      this.cheers[e.winner] = 99
      this.sites[e.winner !== 0 ? 0 : 1].ruin = 0.001
      this.kick(1.4)
    }
  }
  private slotOf(team: 0 | 1, slot: number) {
    const x = this.sites[team]
    const [a, b, c] = SPOT[x.shown]![slot]!
    return V(a, team !== 0 ? -b : b, c).applyMatrix4(x.root)
  }
  private muzzle(shot: Shot, out = V()) {
    if (shot.slot >= 0) {
      const tip = this.sites[shot.team].slots[shot.slot]?.tip
      if (tip) {
        return out.copy(tip)
      }
    }
    const u = shot.shooter
    if (!u || shot.at > 0) {
      return this.locate(shot.from.s, shot.from.t, shot.from.h, out)
    }
    const d = heading(this.ready.arena, u.s).turn + u.face
    const far = { punch: 2.5, oilcan: 5, coolant: 5.6, probe: 7.6, drone: 0 }[u.k.id as string] ?? 2
    this.locate(u.s, u.t, u.k.fly ? u.h - 1.2 : u.k.id === 'probe' ? 3.2 : u.k.id === 'punch' ? 7.5 : 4.4, out)
    out.x += Math.cos(d) * far + Math.sin(d) * 1.5
    out.y += Math.sin(d) * far - Math.cos(d) * 1.5
    return out
  }

  /** Draws the battle as it stands. `dt` is battle time, `real` is time for whoever is watching, `f` how far it is from the last step to the next, 0..1. */
  update(dt: number, real: number, camera: PerspectiveCamera, f: number) {
    const { sim } = this
    this.time += dt
    this.f = f
    this.lag = (1 - f) * STEP
    this.heard = sim.events.splice(0)
    for (const e of this.heard) {
      this.react(e)
    }
    const lift = 1 - Math.exp(-real * 5)
    const dark = Math.max(sim.sides[0].dark, sim.sides[1].dark) > 0 && sim.over === null ? 1 : 0
    this.dark += (dark - this.dark) * lift
    const bright = 1 - this.dark
    this.lights.sun.intensity = 3.1 * (0.02 + 0.98 * bright)
    this.lights.sky.intensity = 0.7 * (0.12 + 0.88 * bright)
    this.scene.environmentIntensity = this.lights.env * (0.08 + 0.92 * bright)
    const { material } = this.dome
    if (material instanceof MeshBasicMaterial) {
      material.color.setScalar(0.05 + 0.95 * bright)
    }
    this.shake = Math.max(0, this.shake - real * 2.6)

    this.people(dt, camera)
    this.buildings(dt)
    this.missiles()
    this.acts(dt)
    this.middle()
    this.wished(real)
    this.sparks.update(dt)
    this.puffs.update(dt)
  }

  private people(dt: number, camera: PerspectiveCamera) {
    const { sim } = this
    const { arena, open } = this.ready
    for (const p of this.crew.values()) {
      p.start()
    }
    let rings = 0
    let bars = 0
    for (const t of [0, 1] as const) {
      this.cheers[t] = Math.max(0, this.cheers[t] - dt)
    }
    const right = d_.set(1, 0, 0).applyQuaternion(camera.quaternion)
    for (const u of sim.units) {
      let doll = this.dolls.get(u.id)
      if (!doll) {
        this.dolls.set(u.id, (doll = new Doll(u, sim.prog(u.team, u.s) > 4)))
      }
      doll.place(this.f)
      const { look, s } = doll
      const out = sim.prog(u.team, s) > -0.5
      const p = this.locate(s, doll.t, doll.h, p_)
      const { turn } = heading(arena, s)
      const left = u.state === 'down' ? clamp((u.timer + this.lag) / GOING) : 1
      const cheer =
        this.cheers[u.team] > 0 && u.alive && u.state === 'walk' && (sim.over !== null || u.senior > 0) ? 1 : 0
      if (cheer !== 0) {
        p.z += Math.abs(Math.sin(this.time * 8 + u.id)) * 1.6
      }
      const size =
        look.size *
        (doll.pops ? 0.4 + 0.6 * back(clamp((sim.time - u.born) * 3 + 0.3)) : 1) *
        (0.15 + 0.85 * left) *
        (1 + Math.min(2, u.senior) * 0.07)
      q_.setFromAxisAngle(UP, turn + doll.face)
      m_.compose(p, q_, s_.setScalar(size))
      doll.cheer = cheer
      doll.flash = Math.max(0, doll.flash - dt)
      const joints = doll.pose(m_, this.time, dt * (sim.sides[u.team].simul > 0 ? 1.6 : 1), this.f, this.lag)
      if (!this.opens.has(u.id) || (u.id + Math.floor(this.time * 10)) % 10 === 0) {
        this.opens.set(u.id, 0.3 + 0.7 * clamp(openAt(open, p2_.copy(p).setZ(p.z + 5)) * 1.6))
      }
      const mine = this.colors[u.team]!
      const seeing = u.k.robot && sim.sides[u.team].dark > 0
      must(this.crew.get(u.k.id)).put(
        joints,
        look.bones.length,
        mine.team,
        mine.dark,
        doll.flash * 4.2,
        must(this.opens.get(u.id)) * (1 - this.dark * 0.75),
        this.dark * (seeing ? 1 : 0.15) + (sim.sides[u.team].simul > 0 ? 0.5 : 0),
        u.alive ? 1 : 0.6,
      )
      if (!u.alive || !out) {
        continue
      }
      const fast = sim.sides[u.team].simul > 0
      q_.setFromAxisAngle(UP, turn)
      this.rings.setMatrixAt(
        rings,
        m2_.compose(
          this.locate(s, doll.t, 0.12, p2_),
          q_,
          s_.setScalar(u.k.r * (fast ? 1.35 + 0.15 * Math.sin(this.time * 20) : 1.12)),
        ),
      )
      this.rings.setColorAt(rings++, fast ? YELLOW : mine.team)
      if (u.hp >= u.max - 0.5) {
        continue
      }
      const wide = u.k.role === 'heavy' ? 7 : 4.2
      const top = this.locate(
        s,
        doll.t,
        doll.h + (u.k.fly ? 5 : u.k.id === 'oldhand' ? 12.5 : u.k.role === 'heavy' ? 11.5 : 9.6),
        p2_,
      )
      const f = clamp(u.hp / u.max)
      this.bars.setMatrixAt(bars, m2_.compose(top, camera.quaternion, s_.set(wide + 0.4, 0.95, 1)))
      this.bars.setColorAt(bars++, BLACK)
      top.addScaledVector(right, (-wide * (1 - f)) / 2)
      this.bars.setMatrixAt(bars, m2_.compose(top, camera.quaternion, s_.set(Math.max(0.01, wide * f), 0.55, 1)))
      this.bars.setColorAt(bars++, u.team !== 0 ? c_.copy(mine.team).lerp(WHITE, 0.15) : GREEN)
    }
    if (this.dolls.size > sim.units.length) {
      for (const [id, d] of this.dolls) {
        if (d.u.state === 'gone') {
          this.dolls.delete(id)
          this.opens.delete(id)
        }
      }
    }
    for (const p of this.crew.values()) {
      p.finish()
    }
    this.done(this.rings, rings)
    this.done(this.bars, bars)
  }
  private done(m: InstancedMesh, n: number) {
    m.count = n
    m.visible = n > 0
    if (n === 0) {
      return
    }
    for (const a of [m.instanceMatrix, m.instanceColor]) {
      if (a) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, n * a.itemSize)
        a.needsUpdate = true
      }
    }
  }

  private missiles() {
    let [rods, blobs, crates, lines] = [0, 0, 0, 0]
    const a = p_
    const d = d_
    const p = p2_
    const along = (f: number, lob: number) => {
      p.copy(a).addScaledVector(d, f)
      p.z += Math.sin(f * Math.PI) * lob
      return p
    }
    const rod = (size: number, long: number, color: Color) => {
      if (rods >= 90) {
        return
      }
      this.rods.setMatrixAt(rods, m2_.compose(p, q_, s_.set(size * long, size, size)))
      this.rods.setColorAt(rods++, color)
    }
    const drops = (n: number, gap: number, size: number, less: number, lob: number, f: number, color: string) => {
      for (let i = 0; i < n && blobs < 220; i++) {
        this.blobs.setMatrixAt(
          blobs,
          m2_.compose(along(clamp(f - i * gap), lob), q_.identity(), s_.setScalar(size - i * less)),
        )
        this.blobs.setColorAt(blobs++, c_.set(color))
      }
    }
    for (const m of this.sim.shots) {
      const f = clamp(m.at - this.lag / m.time)
      if (m.slot >= 0) {
        this.muzzle(m, a)
      } else {
        this.locate(m.from.s, m.from.t, m.from.h + (m.kind === 'punch' ? 2.5 : m.kind === 'oilcan' ? 0.3 : 0), a)
      }
      const doll = m.target?.alive ? this.dolls.get(m.target.id) : undefined
      d.subVectors(doll ? this.locate(doll.s, doll.t, m.to.h, p3_) : this.locate(m.to.s, m.to.t, m.to.h, p3_), a)
      const { kind } = m
      if (kind === 'punch') {
        along(f, m.lob)
        q_.setFromUnitVectors(EAST, p3_.copy(d).normalize()).multiply(q2_.setFromAxisAngle(NORTH, f * 13))
        rod(1.35, 1, WHITE)
      } else if (kind === 'rivet' || kind === 'screw' || kind === 'tailstock' || kind === 'bar' || kind === 'drill') {
        along(f, 0)
        q_.setFromUnitVectors(EAST, p3_.copy(d).normalize())
        if (kind === 'rivet' || kind === 'screw') {
          rod(1.1, 1.5, WHITE)
        } else if (kind === 'drill') {
          rod(2, 2.4, c_.set('#e6b43c'))
        } else if (kind === 'bar') {
          rod(2, 4, WHITE)
        } else {
          rod(4.2, 0.85, WHITE)
        }
      } else if ((kind === 'drone' || kind === 'pallet') && crates < 40) {
        along(f, m.lob)
        q_.setFromAxisAngle(TILT, f * (kind === 'pallet' ? 6 : 3))
        this.crates.setMatrixAt(crates, m2_.compose(p, q_, s_.setScalar(kind === 'pallet' ? 1.3 : 1.1)))
        this.crates.setColorAt(crates++, WHITE)
      } else if (kind === 'bucket') {
        // A bucketful, which does not stay together.
        for (let i = 0; i < 9 && rods < 90; i++) {
          along(clamp(f - (i % 3) * 0.02), m.lob)
          p.x += Math.sin(i * 2.4) * (0.5 + f * 1.8)
          p.y += Math.cos(i * 2.4) * (0.5 + f * 1.8)
          p.z += Math.sin(i * 5.1) * 0.7
          q_.setFromAxisAngle(TILT, f * 11 + i)
          rod(1.4, 0.9, i % 3 !== 0 ? WHITE : c_.set('#e6b43c'))
        }
      } else if (kind === 'oilcan') {
        drops(3, 0.045, 0.62, 0.16, m.lob, f, '#c98612')
      } else if (kind === 'grease') {
        drops(4, 0.05, 0.85, 0.14, 1, f, '#d9862a')
      } else if (kind === 'coolant' || kind === 'jet') {
        drops(6, 0.05, kind === 'jet' ? 0.62 : 0.5, 0.05, 1.2, f, '#6fe9f5')
      }
    }
    this.streaks = this.streaks.filter((q) => this.time - q.born < q.life)
    for (const q of this.streaks) {
      if (lines < 110) {
        const f = 1 - (this.time - q.born) / q.life
        d_.subVectors(q.b, q.a)
        const l = d_.length()
        q_.setFromUnitVectors(EAST, d_.normalize())
        this.lines.setMatrixAt(lines, m2_.compose(q.a, q_, s_.set(l, q.wide * f, q.wide * f)))
        this.lines.setColorAt(lines++, c_.copy(q.color).multiplyScalar(1.6 * f + 0.3))
      }
    }
    this.done(this.rods, rods)
    this.done(this.blobs, blobs)
    this.done(this.crates, crates)
    this.done(this.lines, lines)
    let oil = 0
    for (const q of this.sim.puddles) {
      const f = Math.min(1, q.left / 0.8, (6 - q.left) * 5)
      const h = heading(this.ready.arena, q.s)
      q_.setFromAxisAngle(UP, h.turn).multiply(q2_.setFromAxisAngle(NORTH, -Math.atan(h.rise)))
      this.oil.setMatrixAt(oil++, m2_.compose(this.locate(q.s, q.t, 0.06, p_), q_, s_.set(q.r * f, q.r * 0.86 * f, 1)))
    }
    this.done(this.oil, Math.min(16, oil))
  }

  private acts(dt: number) {
    const { sim } = this
    const { arena } = this.ready
    let key: Act | null = null
    let mill: Act | null = null
    for (const a of sim.acts) {
      if (a.id === 'key') {
        key = a
      }
      if (a.id === 'rapid') {
        mill = a
      }
    }
    this.key.visible = !!key
    if (key) {
      const p = (key.time - this.lag - 0.5) * Sim.KEY
      const s = clamp(sim.at(key.team, p), -26, arena.L + 26)
      this.locate(s, 0, 7.5 + Math.abs(Math.sin(key.time * 7)) * 2.5, this.key.position)
      this.key.rotation.set(0, 0, 0)
      this.key.quaternion
        .setFromAxisAngle(UP, heading(arena, s).turn)
        .multiply(q2_.setFromAxisAngle(NORTH, (key.time - this.lag) * 15 * (key.team !== 0 ? -1 : 1)))
      this.key.visible = key.time > 0.35 && p < arena.L + 14
      if (this.key.visible) {
        this.puff(this.locate(s, rnd(9), 0.5), 2, 1.2, 12)
        this.spark(this.locate(s, rnd(8), 0.6), '#ffd166', 3, 28)
        this.shake = Math.max(this.shake, 0.32)
      }
    }
    this.spindle.visible = !!mill && mill.time > 0.1
    if (mill) {
      const half = arena.lane.half(mill.s)
      const now = mill.time - this.lag
      const at = Sim.rapid(mill, Math.max(0, now - 0.6), half)
      const first = Sim.rapid(mill, 0, half)
      const [s, t] = at.on ? [at.s, at.t] : [at.s, at.t + (now - 2.7) * 120 * (at.pass % 2 !== 0 ? -1 : 1)]
      const drop = clamp(now / 0.55)
      const go = at.on && now < 0.6 ? first : { s, t }
      this.locate(
        go.s,
        go.t,
        (1 - drop * drop) * 60 + (at.on ? 0.1 : clamp((now - 2.7) * 3) * 50),
        this.spindle.position,
      )
      this.spindle.rotation.z = now * 46
      if (at.on && mill.time > 0.6) {
        const p = this.locate(at.s, at.t, 0.6)
        if (Math.abs(at.t) < half + 2) {
          for (let i = 0; i < 5; i++) {
            this.sparks.emit(
              p,
              rnd(60),
              rnd(60),
              20 + Math.random() * 45,
              i % 2 !== 0 ? '#e8edf4' : '#ffce5c',
              0.42,
              0.8,
              -110,
            )
          }
          this.puff(p, 1, 1.4, 8, '#dfe4ea')
          this.shake = Math.max(this.shake, 0.38)
        }
      }
    }
    // Taps come down in a tenth of a second, stand there, and go.
    let taps = 0
    this.tapList = this.tapList.filter((q) => this.time - q.born < 2.6)
    for (const q of this.tapList) {
      const age = this.time - q.born
      const down = clamp(age / 0.09)
      p_.copy(q.at)
      p_.z += (1 - down) * 46 - 0.7
      this.taps.setMatrixAt(taps++, m2_.compose(p_, q.tilt, s_.setScalar(1.25 * (1 - clamp((age - 2.2) / 0.4)))))
    }
    // The rest of the rain, on its way.
    for (const a of sim.acts) {
      if (a.id === 'taps' && a.time < 2.9) {
        for (let i = 0; i < 9 && taps < 60; i++) {
          const f = (a.time * 2.1 + i * 0.37) % 1
          this.locate(
            a.s + Math.sin(i * 9.1 + Math.floor(a.time * 2.1 + i * 0.37) * 5) * 17,
            Math.sin(i * 4.7 + Math.floor(a.time * 2.1 + i * 0.37)) * 12,
            120 - f * 96,
            p_,
          )
          this.taps.setMatrixAt(
            taps++,
            m2_.compose(p_, q_.setFromAxisAngle(V(1, 0, 0), i + a.time * 3), s_.setScalar(1.2)),
          )
        }
      }
    }
    this.done(this.taps, Math.min(60, taps))
    // Rings on the floor.
    let waves = 0
    this.waveList = this.waveList.filter((w) => this.time - w.born < w.life)
    for (const w of this.waveList) {
      const f = (this.time - w.born) / w.life
      const size = w.size * (1 - (1 - f) ** 3)
      this.waves.setMatrixAt(
        waves,
        m2_.compose(p_.copy(w.at).setZ(w.at.z + 0.15), q_.identity(), s_.set(size, size, 1)),
      )
      this.waves.setColorAt(waves++, c_.copy(w.color).multiplyScalar((1 - f) * 1.2))
    }
    this.done(this.waves, waves)
    // Everybody at double speed leaves sparks.
    for (const u of sim.units) {
      if (u.alive && sim.sides[u.team].simul > 0 && Math.random() < dt * 14) {
        this.sparks.emit(this.locate(u.s, u.t, 1, p_), rnd(6), rnd(6), 14, '#ffe45c', 0.3, 0.4)
      }
    }
  }

  private buildings(dt: number) {
    const { sim } = this
    const { arena, open } = this.ready
    for (const p of this.halls) {
      p.start()
    }
    for (const p of this.guns.values()) {
      p.start()
    }
    for (const p of this.decks.values()) {
      p.start()
    }
    for (const team of [0, 1] as const) {
      const x = this.sites[team]
      const side = sim.sides[team]
      const colors = this.colors[team]!
      x.since += dt
      x.hit = Math.max(0, x.hit - dt * 3.2)
      // Down with the old one, a cloud, and the new one lands in it.
      let [tall, wide, lift, tilt] = [1, 1, 0, 0]
      if (x.shown !== side.age) {
        const f = clamp(x.since / 0.45)
        tall = 1 - f * f * 0.8
        wide = 1 + f * f * 0.18
        tilt = Math.sin(x.since * 60) * 0.02
        if (Math.random() < dt * 60) {
          this.puff(this.locate(team !== 0 ? arena.L + 8 : -8, rnd(14), 1), 2, 2.4, 22)
        }
        if (x.since > 0.45) {
          x.shown = side.age
          x.since = 1
          const p = this.locate(team !== 0 ? arena.L + 8 : -8, 0, 4)
          this.puff(p, 46, 4.2, 44, '#e6e1d6', 1.1)
          this.wave(this.locate(team !== 0 ? arena.L : 0, 0, 0.4), 40, 0.9, this.teams[team].color)
          for (let i = 0; i < 90; i++) {
            this.sparks.emit(
              p3_.set(p.x + rnd(12), p.y + rnd(12), p.z + Math.random() * 14),
              rnd(38),
              rnd(38),
              30 + Math.random() * 62,
              ['#ffd34d', '#ffffff', this.teams[team].color, '#7df9ff'][i % 4]!,
              0.5,
              1.5,
              -60,
            )
          }
          this.kick(1.1, p)
        }
      } else if (x.since < 2.2) {
        const f = clamp((x.since - 1) / 0.32)
        lift = (1 - f * f) * 46
        const b = clamp((x.since - 1.32) / 0.7)
        if (f >= 1) {
          const wob = Math.sin(b * 15) * (1 - b) * 0.16
          tall = 1 - wob
          wide = 1 + wob * 0.6
          if (x.since - dt < 1.32) {
            this.puff(this.locate(team !== 0 ? arena.L + 6 : -6, 0, 1), 30, 3.4, 40, '#e6e1d6', 0.9)
            this.kick(1.5, this.locate(team !== 0 ? arena.L : 0, 0, 0))
            this.wave(this.locate(team !== 0 ? arena.L : 0, 0, 0.4), 34, 0.6, '#fff0cc')
          }
        }
      }
      if (x.ruin > 0) {
        // Goes the way of every shop: slowly, then all at once.
        x.ruin += dt
        const f = clamp((x.ruin - 0.5) / 1.6)
        tilt = Math.sin(this.time * 50) * 0.015 * (1 - f) + f * f * 0.24
        tall = 1 - f * f * 0.72
        if (x.ruin < 3.4 && Math.random() < dt * 40) {
          const p = this.locate(team !== 0 ? arena.L + 8 : -8, rnd(13), 3 + Math.random() * 10)
          this.puff(p, 5, 2.8, 20, Math.random() < 0.5 ? '#bdb7ab' : '#6a655e', 1.1)
          this.spark(p, '#ff9d3c', 12, 40, { size: 0.5, life: 0.9 })
          this.kick(0.5)
        }
      }
      const share = side.walls / side.wallsMax
      x.smoke -= dt
      if (share < 0.6 && x.smoke < 0) {
        x.smoke = 0.09 + share * 0.3
        const p = this.locate((team !== 0 ? arena.L : 0) + (team !== 0 ? 1 : -1) * (5 + rnd(5)), rnd(9), 16 * tall)
        this.puffs.emit(
          p,
          rnd(2),
          rnd(2),
          9 + rnd(3),
          share < 0.3 ? '#3a3734' : '#8d8982',
          1.5 + Math.random() * 1.6,
          1.7,
          2,
          1.5,
        )
        if (share < 0.3) {
          this.sparks.emit(p, rnd(6), rnd(6), 16, '#ff8a3c', 0.35, 0.8)
        }
      }
      const near = sim.units.some((u) => u.team === team && u.alive && sim.prog(team, u.s) < 2.5)
      x.door += ((near ? 1 : 0) - x.door) * (1 - Math.exp(-dt * 13))
      const hall = buildingOf(x.shown)
      const pose = x.pose
      pose.clear()
      hall.pose(pose, this.time, x.door)
      const buzz = x.hit * 0.5
      q_.setFromAxisAngle(NORTH, -tilt)
      m_.compose(p_.set(rnd(buzz) * 0.6 - buzz * 0.4, rnd(buzz) * 0.5, lift - 0.1), q_, s_.set(wide, wide, tall))
      const whole = m3_.multiplyMatrices(x.root, m_)
      solve(hall.bones, this.fitTo(pose, hall), whole, x.joints)
      const see = 0.35 + 0.65 * clamp(openAt(open, p_.setFromMatrixPosition(x.root).setZ(p_.z + 12)) * 1.6)
      this.halls[x.shown]!.put(
        x.joints,
        hall.bones.length,
        colors.team,
        colors.dark,
        x.hit > 0.55 ? 0.3 : 0,
        see * (1 - this.dark * 0.6),
        this.dark + 0.25,
        1,
      )
      const sign = this.signs[team]!.mesh
      place(arena, team !== 0 ? arena.L + 12.4 : -12.4, -11.5, sign.position)
      sign.position.z += (hall.roof + 1.5) * tall + lift
      sign.visible = x.ruin < 1.2
      this.fittings(team, x, dt, see, whole)
    }
    for (const p of this.halls) {
      p.finish()
    }
    for (const p of this.guns.values()) {
      p.finish()
    }
    for (const p of this.decks.values()) {
      p.finish()
    }
  }
  private readonly slim = new Map<number, Float32Array>()
  /** Buildings have different numbers of joints; the pose has room for the most. */
  private fitTo(p: Pose, { bones }: Pick<Building, 'bones'>) {
    const n = bones.length
    if (n === p.n) {
      return p.a
    }
    let out = this.slim.get(n)
    if (!out) {
      this.slim.set(n, (out = new Float32Array(n * 6)))
    }
    out.set(p.a.subarray(0, n * 3), 0)
    out.set(p.a.subarray(p.n * 3, p.n * 3 + n * 3), n * 3)
    return out
  }

  /** The platforms and what stands on them. `whole` is the building, wherever it is shaken to. */
  private fittings(team: 0 | 1, x: Site, dt: number, see: number, whole: Matrix4) {
    const { sim } = this
    const colors = this.colors[team]!
    const far = team !== 0 ? -1 : 1
    const light = see * (1 - this.dark * 0.6)
    sim.sides[team].slots.forEach((gun, i) => {
      const slot = (x.slots[i] ??= {
        since: 0,
        joints: matrices(),
        gun: null,
        gunSince: 0,
        gunJoints: matrices(),
        yaw: 0,
        pitch: 0,
        out: 9,
        tip: V(),
        at: V(),
        stance: { yaw: 0, pitch: 0, kick: 0, load: 1, time: 0, since: 9, shots: 0, live: false },
      })
      slot.since += dt
      const [sx, sy, sz] = SPOT[x.shown]![i]!
      const { bones } = deckOf(x.shown, i)
      // Pushed up through the roof.
      const up = back(clamp(slot.since * 2))
      m_.makeTranslation(sx, sy * far, sz - (1 - up) * 9).premultiply(whole)
      solve(bones, STILL.fill(0).subarray(0, bones.length * 6), m_, slot.joints)
      must(this.decks.get(`${x.shown}${String(i === 2)}`)).put(
        slot.joints,
        bones.length,
        colors.team,
        colors.dark,
        0,
        light,
        this.dark + 0.25,
        1,
      )
      if (gun !== slot.gun) {
        slot.gun = gun
        slot.gunSince = 0
        slot.yaw = slot.pitch = 0
      }
      if (!gun) {
        return
      }
      slot.gunSince += dt
      const model = modelOf(gun.k.id)
      const pop = clamp(slot.gunSince * 2.4)
      m2_
        .compose(p_.set(0, 0, (1 - pop) * 12), q_.identity(), s_.setScalar(Math.max(0.01, back(pop)) * 1.12))
        .premultiply(slot.joints[0]!)
      const { stance } = slot
      const { every, id } = gun.k
      const since = gun.since - this.lag
      stance.live = !!gun.target?.alive && sim.over === null
      stance.since = since
      stance.shots = gun.shots
      stance.time = this.time
      stance.load = clamp(1 - (gun.cool + this.lag) / every)
      stance.kick = clamp(1 - since / Math.min(0.24, every * 0.5)) ** 2
      const foe = gun.target?.alive ? this.dolls.get(gun.target.id) : undefined
      let [yaw, pitch] = [Math.sin(this.time * 0.35 + i * 2) * 0.35, 0.08]
      if (foe) {
        const to = this.locate(
          foe.s,
          foe.t,
          foe.h + (must(gun.target, 'target').k.fly ? 0 : must(gun.target, 'target').k.r),
          p2_,
        ).applyMatrix4(x.inverse)
        const [px, py] = [to.x - sx, to.y - sy * far]
        yaw = Math.atan2(py, px)
        pitch = Math.atan2(sz + 4 - to.z, Math.hypot(px, py))
      }
      const k = Math.min(1, dt * (foe ? 11 : 2))
      slot.yaw += (yaw - slot.yaw) * k
      slot.pitch += (pitch - slot.pitch) * k
      stance.yaw = slot.yaw
      stance.pitch = slot.pitch
      const n = model.bones.length
      const pose = POSES[n]!
      pose.clear()
      if (id === 'hoist') {
        this.crane(team, x, slot, pose, dt, sx, sy * far, sz)
      } else {
        model.pose(pose, stance)
      }
      solve(model.bones, pose.a, m2_, slot.gunJoints)
      if (id === 'hoist') {
        // The chain is as long as it needs to be.
        const down = -pose.a[(n + 4) * 3 + 2]!
        slot.gunJoints[3]!.multiply(m_.makeTranslation(0, 0, HOOK.high))
          .multiply(m_.makeScale(1, 1, 1 + down / 5))
          .multiply(m_.makeTranslation(0, 0, -HOOK.high))
      }
      slot.tip.fromArray(model.tip).applyMatrix4(slot.gunJoints[model.on]!)
      must(this.guns.get(id)).put(
        slot.gunJoints,
        n,
        colors.team,
        colors.dark,
        0,
        light,
        this.dark + (stance.live ? 0.35 : 0),
        1,
      )
    })
  }
  /** Swings over, lets go, winds it back up. */
  private crane(team: 0 | 1, x: Site, slot: Slot, pose: Pose, dt: number, sx: number, sy: number, sz: number) {
    const act = this.sim.acts.find(
      (q) => q.id === 'vise' && q.team === team && q.slot !== undefined && x.slots[q.slot] === slot,
    )
    let [yaw, out, drop] = [slot.yaw + 0, 9, 0]
    const aim = act
      ? this.locate(act.s, act.t, 0, p2_)
      : slot.gun?.target?.alive
        ? this.locate(slot.gun.target.s, slot.gun.target.t, 0, p2_)
        : null
    if (aim) {
      aim.applyMatrix4(x.inverse)
      yaw = Math.atan2(aim.y - sy, aim.x - sx)
      out = clamp(Math.hypot(aim.x - sx, aim.y - sy) / 1.12, 5, HOOK.reach)
      if (act) {
        const f = act.time - this.lag
        const all = (sz - aim.z) / 1.12 + HOOK.high - 8.6
        drop =
          f < 0.5 ? 0 : f < 0.75 ? ((f - 0.5) / 0.25) ** 2 * all : f < 1.15 ? all : (1 - clamp((f - 1.15) / 0.8)) * all
      }
    }
    slot.yaw += (yaw - slot.yaw) * Math.min(1, dt * 9)
    slot.out += (out - slot.out) * Math.min(1, dt * 9)
    pose.turn(1, 0, 0, slot.yaw).slide(2, slot.out).slide(4, 0, 0, -drop)
  }

  /** How far the turret in question would reach, painted on the road. */
  private wished(real: number) {
    const { band } = this
    const want = this.wish ? reachOf(turret[this.wish], this.ready.arena.L) : 0
    band.shown += (want - band.shown) * (1 - Math.exp(-real * 14))
    band.group.visible = band.shown > 1
    if (!band.group.visible) {
      return
    }
    band.strip.geometry.setDrawRange(0, Math.floor(band.shown / BAND) * 6)
    this.locate(band.shown, 0, 0.26, band.edge.position)
    const h = heading(this.ready.arena, band.shown)
    band.edge.quaternion.setFromAxisAngle(UP, h.turn).multiply(q_.setFromAxisAngle(NORTH, -Math.atan(h.rise)))
    band.strip.material.opacity = 0.18 + 0.05 * Math.sin(this.time * 5)
  }

  private middle() {
    const { flag, sim } = this
    if (flag.now !== sim.lookout) {
      flag.now = sim.lookout
      flag.cloth.material.color.set(sim.lookout === -1 ? '#dfe3e8' : this.teams[sim.lookout].color)
    }
    const p = flag.cloth.geometry.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) - 0.1
      p.setY(i, Math.sin(this.time * 5 - x * 0.75) * 0.075 * x)
    }
    p.needsUpdate = true
  }

  /**
   * One of everything in front of the camera, a few new things at a time, so that every shader is ready and every
   * picture is on the graphics chip before anybody needs it. `begin` puts it all away again.
   */
  async *warm(draw: () => void) {
    const joints = matrices()
    const stand = this.locate(this.ready.arena.L / 2, 0, 2)
    for (const j of joints) {
      j.makeScale(0.02, 0.02, 0.02).setPosition(stand)
    }
    const hide = (x: Object3D) => () => {
      x.visible = false
    }
    // Each shows itself and hands back how to put it away: one new thing a picture, and nothing else in it.
    const show: Array<() => () => void> = [
      ...[this.rings, this.bars, this.oil, this.rods, this.blobs, this.lines, this.crates, this.taps, this.waves].map(
        (m) => () => {
          m.setMatrixAt(0, joints[0]!)
          m.setColorAt(0, WHITE)
          this.done(m, 1)
          return () => this.done(m, 0)
        },
      ),
      ...[this.key, this.spindle, this.band.group].map((x) => () => {
        x.position.copy(x === this.band.group ? ZERO : stand)
        x.visible = true
        return hide(x)
      }),
      ...[this.sparks, this.puffs].map((b) => () => {
        b.emit(stand, 0, 0, 0, '#ffffff', 0.02, 9)
        b.update(0.001)
        return () => b.clear()
      }),
      ...[...this.crew.values(), ...this.halls, ...this.guns.values(), ...this.decks.values()].map((p) => () => {
        p.start()
        p.put(joints, BONES, this.colors[0]!.team, this.colors[0]!.dark)
        p.finish()
        return () => {
          p.start()
          p.finish()
        }
      }),
    ]
    // Everything that is there from the start.
    const all = this.scene.children.filter((x) => x.visible && !('isLight' in x))
    for (const x of all) {
      x.visible = false
    }
    const jobs = [
      ...all.map((x) => () => {
        x.visible = true
        return hide(x)
      }),
      ...show,
    ]
    let last = performance.now()
    for (const [i, job] of jobs.entries()) {
      const away = job()
      draw()
      away()
      yield i / jobs.length
      if (performance.now() - last < 7) {
        continue
      }
      await reached(this.gl)
      await breathe()
      last = performance.now()
    }
    for (const x of all) {
      x.visible = true
    }
  }

  dispose() {
    for (const j of this.junk) {
      j.dispose()
    }
  }
}
/** A color no shop has: the kerb by the other shop is built in it, to find it again. */
const MARK = '#010203'
/** Length of one piece of the painted reach. */
const BAND = 0.5
const STILL = new Float32Array(BONES * 6)
const POSES = Array.from({ length: BONES + 1 }, (_, n) => new Pose(n))
