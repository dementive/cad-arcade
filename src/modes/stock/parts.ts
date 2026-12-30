// The cut copies of the part as things to look at (the shelf and the live view) and the five metals.
import { isMesh } from '../../core/surface'
import { must } from '../../core/must'
import {
  BackSide,
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  EdgesGeometry,
  FrontSide,
  Group,
  HalfFloatType,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import type { Part } from '../../core/part'
import { DEEP, type Look } from './look'
import { canvas, isLine, melt, sign } from './models'
import { LAYERS, N, W } from './rules'
import { type Copy, FW, JAW, SKY, type World } from './world'

/** The five metals, finished. */
const METAL = [
  { color: '#2fb79c', roughness: 0.42, metalness: 0 },
  { color: '#e2e8f0', roughness: 0.2, metalness: 1 },
  { color: '#f2bd48', roughness: 0.18, metalness: 1 },
  { color: '#7f90b2', roughness: 0.24, metalness: 1 },
  { color: '#b48bd6', roughness: 0.22, metalness: 1 },
]
/** How far back to stand to see all of a box from there. `w` and `h`: how much of the picture it may fill. */
export const fitBox = (box: Box3, yaw: number, pitch: number, tan: number, aspect: number, w: number, h: number) => {
  const mid = box.getCenter(new Vector3())
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)]
  let far = 0
  for (const x of [box.min.x - mid.x, box.max.x - mid.x]) {
    for (const y of [box.min.y - mid.y, box.max.y - mid.y]) {
      for (const z of [box.min.z - mid.z, box.max.z - mid.z]) {
        const deep = x * sy * cp + y * sp + z * cy * cp
        far = Math.max(
          far,
          deep +
            Math.max(
              Math.abs(x * cy - z * sy) / (tan * aspect * w),
              Math.abs(y * cp - x * sy * sp - z * cy * sp) / (tan * h),
            ),
        )
      }
    }
  }
  return { mid, far }
}

/** On the shelf the finished ones lean toward whoever looks: a plate on edge is only a line. */
const LEAN = new Matrix4().makeRotationX(0.62)
const TILT = { x: Math.sin(0.62), y: Math.cos(0.62) }
export const nameOfPart = (part: Part) =>
  part.name
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+v\d+$/i, '')

/** Middle of a copy, in the world: x right, y up. */
const middle = ({ slice, x, y }: Copy) => new Vector3(x + slice.w / 2, -(y + slice.h / 2), 0)

interface Text {
  text: string
  x: number
  y: number
  w: number
  h: number
  big: boolean
}
/** Where there is bare metal to write on: the part's name in the biggest place, and each hollow's name beside it. */
const lettering = (world: World, name: string) => {
  const list: Array<Text> = []
  for (const copy of world.copies) {
    const { slice, x: x0, y: y0 } = copy
    // Half tiles, with a margin to the edge.
    const [w, h] = [slice.w * 2, slice.h * 2]
    const ok = new Uint8Array(w * h)
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        ok[i + j * w] =
          world.part[Math.floor((x0 + (i + 0.5) / 2) * N) + Math.floor((y0 + SKY + (j + 0.5) / 2) * N) * FW]! < -0.22
            ? 1
            : 0
      }
    }
    const spot = (ratio: number, least: number, most: number, near?: { x: number; y: number }) => {
      let best: Text | null = null
      let score = 0
      const up = new Int16Array(w)
      for (let j = 0; j < h; j++) {
        for (let i = 0; i < w; i++) {
          up[i] = (ok[i + j * w] ?? 0) !== 0 ? up[i]! + 1 : 0
        }
        for (let i = 0; i < w; i++) {
          let high = up[i]!
          for (let k = i; k < w && high > 0; k++) {
            high = Math.min(high, up[k]!)
            const wide = k - i + 1
            const size = Math.min(most * 2, high, wide / ratio)
            if (size < least * 2) {
              continue
            }
            const [cx, cy] = [(i + wide / 2) / 2, (j + 1 - high / 2) / 2]
            const s = near ? size / (4 + Math.hypot(cx - near.x, cy - near.y) ** 2) : size
            if (s > score) {
              score = s
              best = { text: '', x: x0 + cx, y: y0 + cy, w: (size * ratio) / 2, h: size / 2, big: !near }
            }
          }
        }
      }
      if (best) {
        for (let j = Math.floor((best.y - y0 - best.h / 2) * 2); j <= (best.y - y0 + best.h / 2) * 2; j++) {
          for (let i = Math.floor((best.x - x0 - best.w / 2) * 2) - 1; i <= (best.x - x0 + best.w / 2) * 2 + 1; i++) {
            if (i >= 0 && j >= 0 && i < w && j < h) {
              ok[i + j * w] = 0
            }
          }
        }
      }
      return best
    }
    const title = spot(Math.max(2.2, name.length * 0.62), 0.55, 2.3)
    if (title) {
      list.push({ ...title, text: name.toUpperCase() })
    }
    const places = world.places
      .filter(
        (p) =>
          p.inPart &&
          p.size > 9 &&
          (world.copyOf[p.tiles[0]!] ?? 0) !== 0 &&
          world.copies[world.copyOf[p.tiles[0]!]! - 1] === copy,
      )
      .map((p) => ({ text: p.name, x: p.x - x0, y: p.y - y0 }))
    // Holes nobody can get into are still on the drawing.
    const holes = slice.labels
      .filter((l) => l.hole && !places.some((p) => Math.hypot(p.x - l.x, p.y - l.y) < 4))
      .map((l) => ({ text: l.fact, x: l.x, y: l.y }))
    for (const o of [...places.slice(0, 8), ...holes.slice(0, 4)]) {
      const at = spot(o.text.length * 0.6 + 1, 0.46, 0.85, o)
      if (at && Math.hypot(at.x - x0 - o.x, at.y - y0 - o.y) < 14) {
        // Which way it is from here.
        const [dx, dy] = [o.x + x0 - at.x, o.y + y0 - at.y]
        const t = o.text.toUpperCase()
        list.push({
          ...at,
          text: Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? `← ${t}` : `${t} →`) : `${dy < 0 ? '↑' : '↓'} ${t}`,
        })
      }
    }
  }
  return list
}

/** Everything written on the parts, as one small picture and one mesh. */
export const etch = (world: World, name: string) => {
  const list = lettering(world, name)
  // The same words once: the name across the top, the rest in two columns under it.
  const [BIG, SMALL] = [128, 46]
  const spots = new Map<string, { x: number; y: number; w: number; h: number }>()
  let n = 0
  for (const t of list) {
    const key = `${String(t.big)}${t.text}`
    if (!spots.has(key)) {
      spots.set(
        key,
        t.big ? { x: 0, y: 0, w: 1024, h: BIG } : { x: (n % 2) * 512, y: BIG + (n++ >> 1) * SMALL, w: 512, h: SMALL },
      )
    }
  }
  const high = BIG + Math.ceil(n / 2) * SMALL
  const map = canvas(1024, high, (g) => {
    g.textBaseline = 'middle'
    g.textAlign = 'center'
    for (const [key, r] of spots) {
      const text = key.replace(/^(true|false)/, '')
      const font = (size: number) => `900 ${size}px ui-rounded, 'SF Pro Rounded', 'Avenir Next', system-ui, sans-serif`
      g.font = font(100)
      const size = Math.min(r.h * 0.78, (100 * r.w * 0.95) / g.measureText(text).width)
      g.font = font(size)
      // Cut into the metal: dark, with light on the lower edge.
      const [x, y] = [r.x + r.w / 2, r.y + r.h / 2 + size * 0.04]
      const lip = Math.max(1.5, size * 0.035)
      g.fillStyle = '#ffffff'
      g.fillText(text, x + lip * 0.5, y + lip)
      g.fillStyle = r.h === BIG ? '#18223a' : '#0b1222'
      g.fillText(text, x, y)
    }
  })
  const [pos, uv, index]: [Array<number>, Array<number>, Array<number>] = [[], [], []]
  list.forEach((t, i) => {
    const r = must(spots.get(`${String(t.big)}${t.text}`))
    const width = Math.min(t.w, (t.h * r.w) / r.h)
    const height = (width * r.h) / r.w
    const [u0, u1, v1, v0] = [r.x / 1024, (r.x + r.w) / 1024, 1 - r.y / high, 1 - (r.y + r.h) / high]
    pos.push(
      t.x - width / 2,
      -t.y - height / 2,
      0.012,
      t.x + width / 2,
      -t.y - height / 2,
      0.012,
      t.x + width / 2,
      -t.y + height / 2,
      0.012,
      t.x - width / 2,
      -t.y + height / 2,
      0.012,
    )
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1)
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(Float32Array.from(pos), 3))
  g.setAttribute('uv', new BufferAttribute(Float32Array.from(uv), 2))
  g.setIndex(index)
  const mesh = new Mesh(g, new MeshBasicMaterial({ map, transparent: true, opacity: 0.9, depthWrite: false }))
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  return mesh
}

/** The real part, five times over: what is behind each cut, what was sawn off in front, what is written on it, and the shelf. */
export class Parts {
  private readonly bodies: Array<Group> = []
  /** The half that was sawn off. Seen only from a step back. */
  readonly front: Mesh<BufferGeometry, MeshStandardMaterial>
  /** The wax round that half, before the first cut. */
  readonly block = new Group()
  private readonly wax: Array<{ value: number }> = []
  private readonly frontLines: LineSegments<BufferGeometry, LineBasicMaterial>
  private readonly blockRim: LineSegments<EdgesGeometry, LineBasicMaterial>
  private readonly blade: Mesh
  readonly depth: number
  readonly shelf = new Group()
  private readonly stands: Array<{ raw: Mesh; done: Mesh; pop: number; base: Matrix4; at: Vector3 }> = []
  readonly name: string

  readonly part: Part
  readonly world: World
  readonly lines: BufferGeometry
  constructor(scene: Scene, part: Part, look: Look, world: World, lines: BufferGeometry) {
    this.part = part
    this.world = world
    this.lines = lines
    this.name = nameOfPart(part)
    const behind = [new Plane(new Vector3(0, 0, -1), -DEEP)]
    const metal = look.lit(
      {
        color: '#dfe6ee',
        roughness: 0.34,
        metalness: 0.75,
        side: DoubleSide,
        clippingPlanes: behind,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      },
      { part: true },
    )
    const edge = new LineBasicMaterial({ color: '#0b111d', transparent: true, opacity: 0.7, clippingPlanes: behind })
    for (const copy of world.copies) {
      const { slice, x, y } = copy
      const body = new Group()
      body.add(new Mesh(part.geometry, metal), new LineSegments(this.lines, edge))
      body.matrix.fromArray(slice.matrix).premultiply(new Matrix4().makeTranslation(x, -(y + slice.h), -DEEP + 0.002))
      const back = new Mesh(new PlaneGeometry(W + 8, slice.h + 16), look.back)
      back.position.copy(middle(copy)).setZ(-DEEP - Math.min(15, slice.behind + 1))
      // Last, so that only what shows through the part is worked out.
      back.renderOrder = 1
      for (const o of [body, ...body.children]) {
        o.matrixAutoUpdate = false
        o.frustumCulled = false
      }
      body.matrixWorldNeedsUpdate = true
      const all = new Group()
      all.add(body, back)
      this.bodies.push(all)
      scene.add(all)
    }

    this.front = new Mesh(
      part.geometry,
      look.lit(
        {
          color: '#eef2f7',
          roughness: 0.36,
          metalness: 0.45,
          side: DoubleSide,
          transparent: true,
          forceSinglePass: true,
          clippingPlanes: [new Plane(new Vector3(0, 0, 1), 0)],
        },
        { own: 1.15 },
      ),
    )
    this.front.matrixAutoUpdate = false
    this.front.frustumCulled = false
    this.frontLines = new LineSegments(
      this.lines,
      new LineBasicMaterial({
        color: '#0b111d',
        transparent: true,
        opacity: 0.55,
        clippingPlanes: this.front.material.clippingPlanes,
      }),
    )
    this.front.add(this.frontLines)
    this.frontLines.frustumCulled = false
    this.depth = Math.max(7, world.copies[0]!.slice.ahead + 3)
    const [wide, high] = [W - JAW * 2, LAYERS[1]!.top - 3]
    const box = new BoxGeometry(wide, high, this.depth).translate(W / 2, -high / 2, this.depth / 2 + 0.03)
    for (const side of [BackSide, FrontSide]) {
      const uOn = { value: 1 }
      const m = new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side,
        uniforms: { uOn },
        vertexShader:
          'varying vec3 vN, vV; varying vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = position; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform float uOn; varying vec3 vN, vV, vP; void main() { float f = 1. - abs(dot(normalize(vN), normalize(vV))); vec3 c = mix(vec3(.03, .30, .26), vec3(.30, .85, .68), pow(f, 2.) * .8 + .12 * smoothstep(-34., 0., vP.y)); gl_FragColor = vec4(c, uOn * ${side === BackSide ? '.5' : '(.16 + .5 * pow(f, 2.5))'}); }`,
      })
      this.wax.push(uOn)
      const mesh = new Mesh(box, m)
      mesh.renderOrder = side === BackSide ? -2 : 3
      this.block.add(mesh)
    }
    this.blockRim = new LineSegments(
      new EdgesGeometry(box),
      new LineBasicMaterial({ color: '#c9fff0', transparent: true }),
    )
    this.blockRim.renderOrder = 4
    this.block.add(this.blockRim)
    this.blade = new Mesh(
      new BoxGeometry(W + 14, 0.7, 0.08),
      new MeshBasicMaterial({ color: new Color('#eaf6ff').multiplyScalar(1.5), toneMapped: false }),
    )
    this.blade.position.set(W / 2, 0, 0.06)
    scene.add(this.front, this.block, this.blade)
    this.bench(scene, look)
    this.pose(0, 0, 0, 0)
  }

  private bench(scene: Scene, look: Look) {
    const { shelf, part } = this
    const o = { own: 0.1 }
    const wood = look.lit({ color: '#9a6a3f', roughness: 0.75 }, o)
    const steel = look.lit({ color: '#48525f', roughness: 0.5, metalness: 0.7 }, o)
    shelf.position.set(W / 2 - 11, 0, -DEEP - 0.95)
    const top = new Mesh(new BoxGeometry(8, 0.14, 1.5), wood)
    top.position.set(3.4, 0.82, 0)
    shelf.add(top)
    for (const x of [-0.45, 3.4, 7.25]) {
      for (const z of [-0.6, 0.6]) {
        const leg = new Mesh(new BoxGeometry(0.12, 0.76, 0.12), steel)
        leg.position.set(x, 0.38, z)
        shelf.add(leg)
      }
    }
    const board = new Mesh(
      new PlaneGeometry(4.4, 0.5),
      look.lit({ map: sign(4.4, 0.5, [['FINISHED PARTS', 1]], '#1f6b4a', '#fff'), roughness: 0.6 }, { own: 0.5 }),
    )
    board.position.set(3.4, 0.42, 0.78)
    shelf.add(board)
    const size = Math.max(part.size.x, part.size.y, part.size.z * 1.1)
    // Room to turn next to its neighbors.
    const k = Math.min(1.6 / size, 1.62 / Math.hypot(part.size.x, part.size.y))
    // Something dark behind them, and a lamp over them: the wax one is the color of everything else up here.
    const high = Math.max(1.15, (part.size.z * TILT.y + part.size.y * TILT.x) * k + 0.45)
    const back = new Mesh(
      new BoxGeometry(8.6, high, 0.08),
      look.lit({ color: '#1c2542', roughness: 0.8 }, { own: 0.16 }),
    )
    back.position.set(3.4, 0.9 + high / 2, -1)
    const tube = new Mesh(new BoxGeometry(7.6, 0.07, 0.16), look.lit({ color: '#fff6dc', roughness: 1 }, { own: 2.4 }))
    tube.position.set(3.4, 0.9 + high, -0.86)
    shelf.add(back, tube)
    const raw = new BoxGeometry(part.size.x * k * 1.06, part.size.z * k * 1.06, part.size.y * k * 1.06)
    const turn = new Matrix4()
      .makeRotationX(-Math.PI / 2)
      .scale(new Vector3(k, k, k))
      .multiply(new Matrix4().makeTranslation(-part.center.x, -part.center.y, -part.center.z))
    METAL.forEach((m, i) => {
      const lift = 1.02 + (part.size.z * k) / 2
      const block = new Mesh(
        raw,
        look.lit({ color: LAYERS[i]!.color, roughness: 0.7, metalness: i !== 0 ? 0.4 : 0 }, { own: 0.12 }),
      )
      block.position.set(i * 1.7, lift, 0)
      block.rotation.y = 0.5
      const done = new Mesh(part.geometry, look.lit({ ...m, side: DoubleSide }, { own: i !== 0 ? 0.4 : 0.75 }))
      done.matrixAutoUpdate = false
      const at = new Vector3(i * 1.7, 1.02 + ((part.size.z * TILT.y + part.size.y * TILT.x) * k) / 2, 0.1)
      const foot = new Mesh(new CylinderGeometry(0.5, 0.58, 0.1, 32), steel)
      foot.position.set(i * 1.7, 0.94, 0)
      shelf.add(block, done, foot)
      this.stands.push({ raw: block, done, pop: 0, base: turn, at })
    })
    melt(
      shelf,
      this.stands.flatMap((s) => [s.raw, s.done]),
    )
    scene.add(shelf)
  }
  /** Which ones are on the shelf. `pop` when it has only just been put there. */
  stock(clean: Array<number>, pop = false) {
    this.stands.forEach((s, i) => {
      const on = clean.includes(i)
      if (on && !s.done.visible && pop) {
        s.pop = 1
      }
      s.done.visible = on
      s.raw.visible = !on
    })
  }

  /** The sawn-off half of copy `c`: how solid it is, and in the title how far the first cut has got and how far that half has slid away. */
  pose(c: number, solid: number, saw: number, slide: number, closed = 0) {
    const { slice, x, y } = must(this.world.copies[c], 'copy')
    const e = slide * slide
    this.front.matrix
      .fromArray(slice.matrix)
      .premultiply(new Matrix4().makeTranslation(x + e * 46, -(y + slice.h) - e * 6, e * 34))
    this.front.matrixWorldNeedsUpdate = true
    this.frontLines.matrixWorldNeedsUpdate = true
    this.front.visible = solid > 0.01
    this.front.material.opacity = solid
    this.front.material.depthWrite = true
    this.frontLines.material.opacity = solid * 0.55
    must(this.front.material.clippingPlanes, 'clippingPlanes')[0]!.constant = -e * 34
    this.block.visible = closed > 0.01
    this.block.position.set(e * 46, -e * 6, e * 34)
    for (const m of this.wax) {
      m.value = closed
    }
    this.blockRim.material.opacity = closed * 0.8
    this.blade.visible = saw > 0 && saw < 1
    this.blade.position.y = 1.5 - saw * (LAYERS[1]!.top + 2)
  }

  /** `y` and `high`: what the camera shows. No use drawing what nobody can see. */
  update(dt: number, time: number, y: number, high: number) {
    this.world.copies.forEach((c, i) => {
      this.bodies[i]!.visible = y + high * 0.8 > c.y && y - high * 0.8 < c.y + c.slice.h
    })
    this.shelf.visible = y - high < 4
    if (this.shelf.visible) {
      this.stands.forEach((s, i) => {
        if (!s.done.visible) {
          return
        }
        s.pop = Math.max(0, s.pop - dt * 1.1)
        const k = 1 + Math.sin(s.pop * Math.PI) * 0.7
        s.done.matrix
          .copy(s.base)
          .premultiply(new Matrix4().makeRotationY(time * 0.6 + i))
          .premultiply(LEAN)
          .premultiply(new Matrix4().makeScale(k, k, k))
          .setPosition(0, 0, 0)
        // The turn is about the part's own middle.
        const { at } = s
        const c = this.part.center.clone().applyMatrix4(s.done.matrix)
        s.done.matrix.setPosition(at.x - c.x, at.y - c.y + s.pop * 1.4, at.z - c.z)
        s.done.matrixWorldNeedsUpdate = true
      })
    }
  }
  dispose() {
    this.lines.dispose()
  }
}

/** The small live picture of the part you are at, with the stock you have left on it and you. */
export class Live {
  scene = new Scene()
  camera = new PerspectiveCamera(26, 1.3, 1, 900)
  private readonly root = new Group()
  private readonly body: Mesh
  private readonly edges: LineSegments
  /** The lines of the half that was cut off. */
  private readonly front: LineSegments
  private readonly face: Mesh<PlaneGeometry, ShaderMaterial>
  private readonly box = { value: new Vector4() }
  private readonly ringTime = { value: 0 }
  private readonly crate: Mesh
  private readonly rim: LineSegments
  private readonly dot = new Group()
  private readonly ring: Mesh
  private at = -1
  private readonly color = new Color()
  private readonly kept = new Color()
  private readonly size = new Vector2()
  /** The picture itself: drawn anew every third frame, and shown in every one. */
  private readonly shot = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 })
  private readonly sheet = new Scene()
  private readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 2)
  private frame = 0

  readonly part: Part
  readonly world: World
  constructor(part: Part, look: Look, world: World, env: Texture, lines: BufferGeometry) {
    this.part = part
    this.world = world
    const { scene, root } = this
    scene.environment = env
    scene.environmentIntensity = 1.5
    scene.add(root)
    const planes = [new Plane(new Vector3(0, 0, -1), 0)]
    this.body = new Mesh(
      part.geometry,
      new MeshStandardMaterial({
        color: '#dbe3ec',
        roughness: 0.35,
        metalness: 0.6,
        side: DoubleSide,
        clippingPlanes: planes,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      }),
    )
    this.edges = new LineSegments(
      lines,
      new LineBasicMaterial({ color: '#111a2c', transparent: true, opacity: 0.65, clippingPlanes: planes }),
    )
    this.front = new LineSegments(
      lines,
      new LineBasicMaterial({
        color: '#bfe4ff',
        transparent: true,
        opacity: 0.34,
        clippingPlanes: [new Plane(new Vector3(0, 0, 1), -0.05)],
        depthTest: false,
      }),
    )
    this.front.renderOrder = 5
    for (const o of [this.body, this.edges, this.front]) {
      o.matrixAutoUpdate = false
      o.frustumCulled = false
      root.add(o)
    }
    // The same ground the game is drawn from.
    this.face = new Mesh(
      new PlaneGeometry(1, 1),
      new ShaderMaterial({
        transparent: true,
        side: DoubleSide,
        uniforms: {
          uField: look.uniforms.uField,
          uCoat: look.uniforms.uCoat,
          uBox: this.box,
          uStock: { value: this.color },
        },
        vertexShader: `uniform vec4 uBox; varying vec2 vT; void main() { vT = vec2(uBox.x + uv.x * uBox.z, uBox.y + (1. - uv.y) * uBox.w); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `precision highp float; uniform sampler2D uField, uCoat; uniform vec3 uStock; varying vec2 vT;
        void main() {
          vec2 f = texture(uField, vec2(vT.x / 64., (vT.y + 2.) / 264.)).rg; float k = smoothstep(.25, .75, texture(uCoat, vec2(vT.x / 64., vT.y / 262.)).r);
          float aa = fwidth(vT.x) * .8; float metal = smoothstep(aa, -aa, f.g), open = smoothstep(-aa, aa, f.r);
          vec3 c = mix(mix(uStock * .55, uStock * .8, smoothstep(1.1, .2, f.g)), mix(vec3(.30, .34, .42), vec3(.86, .90, .96), k), metal);
          c = mix(c, mix(vec3(1., .62, .2), vec3(.95, 1., 1.), k), metal * smoothstep(-.55 - aa, -.1, f.g));
          float a = max(metal, (1. - open) * .9); if (a < .02) discard; gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
      }),
    )
    root.add(this.face)
    this.crate = new Mesh(
      new BoxGeometry(1, 1, 1),
      new MeshBasicMaterial({ color: this.color, side: BackSide, transparent: true, opacity: 0.35, depthWrite: false }),
    )
    this.crate.renderOrder = -1
    this.rim = new LineSegments(
      new EdgesGeometry(this.crate.geometry),
      new LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35 }),
    )
    root.add(this.crate, this.rim)
    const yellow = new MeshBasicMaterial({ color: '#ffd021', depthTest: false })
    this.dot.add(
      new Mesh(new SphereGeometry(1, 16, 12), new MeshBasicMaterial({ color: '#11142c', depthTest: false })),
      new Mesh(new SphereGeometry(0.74, 16, 12), yellow),
    )
    this.ring = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        transparent: true,
        depthTest: false,
        uniforms: { uT: this.ringTime },
        vertexShader:
          'varying vec2 vU; void main() { vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader:
          'uniform float uT; varying vec2 vU; void main() { float d = length(vU); float a = smoothstep(.12, .0, abs(d - uT)) * (1. - uT); if (a < .02) discard; gl_FragColor = vec4(1., .82, .13, a); }',
      }),
    )
    this.dot.add(this.ring)
    this.dot.children.forEach((m, i) => {
      m.renderOrder = 10 + i
    })
    root.add(this.dot)
    const quad = new Mesh(
      new PlaneGeometry(2, 2),
      new MeshBasicMaterial({ map: this.shot.texture, depthTest: false, depthWrite: false, toneMapped: false }),
    )
    quad.position.z = -1
    this.sheet.add(quad)
  }
  /** Shaders for both: the picture, and the sheet it is shown on. */
  compile(gl: WebGLRenderer) {
    gl.setRenderTarget(this.shot)
    const picture = gl.compileAsync(this.scene, this.camera)
    gl.setRenderTarget(null)
    return Promise.all([picture, gl.compileAsync(this.sheet, this.flat)])
  }
  private show(c: number) {
    if (this.at === c) {
      return
    }
    this.at = c
    const { slice, x, y } = must(this.world.copies[c], 'copy')
    for (const o of [this.body, this.edges, this.front]) {
      o.matrix.fromArray(slice.matrix).premultiply(new Matrix4().makeTranslation(-slice.w / 2, -slice.h / 2, 0))
      o.matrixWorldNeedsUpdate = true
    }
    // On a plate they show what is on it. On a deep part they are a tangle.
    this.front.visible = slice.ahead < slice.w * 0.25
    this.face.scale.set(slice.w, slice.h, 1)
    this.face.position.z = 0.05
    this.box.value.set(x, y, slice.w, slice.h)
    this.color.set(LAYERS[c]!.color)
    const deep = Math.max(3, slice.behind + 1.5)
    for (const o of [this.crate, this.rim]) {
      o.scale.set(slice.w, slice.h, deep)
      o.position.z = -deep / 2
    }
  }
  draw(
    gl: WebGLRenderer,
    c: number,
    x: number,
    y: number,
    time: number,
    box: { x: number; y: number; w: number; h: number },
  ) {
    const ratio = gl.getPixelRatio()
    const [w, h] = [Math.round(box.w * ratio), Math.round(box.h * ratio)]
    const auto = gl.autoClear
    gl.autoClear = false
    if (this.frame++ % 3 === 0 || this.at !== c || this.shot.width !== w || this.shot.height !== h) {
      this.shot.setSize(w, h)
      this.aim(c, x, y, time, box.w / box.h)
      const was = gl.getClearColor(this.kept)
      const alpha = gl.getClearAlpha()
      gl.setRenderTarget(this.shot)
      gl.setClearColor('#0b1026', 1)
      gl.clear(true, true, false)
      gl.setClearColor(was, alpha)
      gl.render(this.scene, this.camera)
      gl.setRenderTarget(null)
    }
    gl.setScissorTest(true)
    gl.setViewport(box.x, box.y, box.w, box.h)
    gl.setScissor(box.x, box.y, box.w, box.h)
    gl.render(this.sheet, this.flat)
    gl.setScissorTest(false)
    gl.getSize(this.size)
    gl.setViewport(0, 0, this.size.x, this.size.y)
    gl.autoClear = auto
  }
  private aim(c: number, x: number, y: number, time: number, aspect: number) {
    this.show(c)
    const { slice, x: x0, y: y0 } = must(this.world.copies[c], 'copy')
    const { camera, dot } = this
    camera.aspect = aspect
    const tan = Math.tan((camera.fov * Math.PI) / 360)
    const [yaw, pitch] = [-0.42 + Math.sin(time * 0.5) * 0.1, 0.3]
    // Most of it: right at the back there is little to see, and the cut is what matters.
    const { mid, far } = fitBox(
      new Box3(
        new Vector3(-slice.w / 2 - 1, -slice.h / 2 - 1, -Math.min(slice.behind, Math.max(slice.w, slice.h) * 0.8)),
        new Vector3(slice.w / 2 + 1, slice.h / 2 + 1, 0),
      ),
      yaw,
      pitch,
      tan,
      camera.aspect,
      1,
      1,
    )
    camera.position
      .set(Math.sin(yaw) * Math.cos(pitch) * far, Math.sin(pitch) * far, Math.cos(yaw) * Math.cos(pitch) * far)
      .add(mid)
    camera.lookAt(mid)
    camera.updateProjectionMatrix()
    dot.position.set(
      Math.max(-slice.w / 2 - 2, Math.min(slice.w / 2 + 2, x - x0 - slice.w / 2)),
      Math.max(-slice.h / 2 - 2, Math.min(slice.h / 2 + 2, slice.h / 2 - (y - y0))),
      0.6,
    )
    dot.scale.setScalar(far * 0.0135)
    this.ringTime.value = (time * 0.7) % 1
    this.ring.scale.setScalar(3.4)
  }
  dispose() {
    this.shot.dispose()
    this.face.geometry.dispose()
    this.crate.geometry.dispose()
    this.rim.geometry.dispose()
    this.scene.traverse((o) => {
      if (isMesh(o) || isLine(o)) {
        for (const k of Array.isArray(o.material) ? o.material : [o.material]) {
          k.dispose()
        }
      }
    })
  }
}

/** A box round the whole of a copy, for cameras. */
export const boundsOf = ({ slice, x, y }: Copy) =>
  new Box3(new Vector3(x, -(y + slice.h), -slice.behind), new Vector3(x + slice.w, -y, slice.ahead))
