import { linked } from '../../../../core/chip'
import { lull } from '../../../../core/spare'
import { isMesh } from '../../../../core/surface'
import { must } from '../../../../core/must'
import {
  Box3,
  BufferAttribute,
  type Camera,
  Color,
  DataUtils,
  DirectionalLight,
  Group,
  HalfFloatType,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PerspectiveCamera,
  Scene,
  WebGLRenderTarget,
  Vector3,
  type WebGLRenderer,
} from 'three'
import type { World } from '../../world/world'
import { PLANES, type PlaneId } from './hangar-planes'
import { Folded } from './sheet'

/*
 * The pictures on the two cards: the real planes, taken once with the renderer that is there anyway, in front of a painted sky.
 * The paper one is folded from the drawing of the part on the table, so the card is another one for every part.
 */
const [WIDE, TALL] = [660, 420]
const [W, HIGH] = [WIDE, TALL]

/** The picture cut down to what is in it, and set into a frame of its own size with `pad` all round: the thing fills its box, whatever shape it has. */
export const tight = (c: HTMLCanvasElement, W: number, H: number, pad = 0.07) => {
  const out = Object.assign(document.createElement('canvas'), { width: W, height: H })
  if (c.dataset.blank) {
    out.dataset.blank = '1'
    return out
  }
  const d = must(c.getContext('2d')).getImageData(0, 0, c.width, c.height).data
  let [x0, y0, x1, y1] = [c.width, c.height, 0, 0]
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if (d[(y * c.width + x) * 4 + 3]! > 6) {
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
    }
  }
  const [w, h] = [x1 - x0 + 1, y1 - y0 + 1]
  const k = Math.min((W * (1 - 2 * pad)) / w, (H * (1 - 2 * pad)) / h)
  const g = must(out.getContext('2d'))
  g.imageSmoothingQuality = 'high'
  g.drawImage(c, x0, y0, w, h, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k)
  return out
}

/** The camera goes back along `dir` until all of `box` is inside the picture with room to spare. */
const room = (cam: PerspectiveCamera, box: Box3, mid: Vector3, dir: Vector3, at: number) => {
  const v = new Vector3()
  for (let i = 0; i < 8; i++) {
    cam.position.copy(mid).addScaledVector(dir, at)
    cam.lookAt(mid)
    cam.updateMatrixWorld()
    let m = 0
    for (let k = 0; k < 8; k++) {
      v.set(
        (k & 1) !== 0 ? box.max.x : box.min.x,
        (k & 2) !== 0 ? box.max.y : box.min.y,
        (k & 4) !== 0 ? box.max.z : box.min.z,
      ).project(cam)
      m = Math.max(m, Math.abs(v.x), Math.abs(v.y))
    }
    if (m < 0.92) {
      return
    }
    at *= m / 0.86
  }
}

/** What the models look like from here, drawn into `rt` with nothing behind it. */
const expose = (gl: WebGLRenderer, scene: Scene, cam: Camera, rt: WebGLRenderTarget) => {
  const before = gl.getRenderTarget()
  const clear = gl.getClearColor(new Color())
  const alpha = gl.getClearAlpha()
  const auto = gl.autoClear
  gl.autoClear = true
  gl.setClearColor(0, 0)
  gl.setRenderTarget(rt)
  gl.clear()
  gl.render(scene, cam)
  gl.setRenderTarget(before)
  gl.setClearColor(clear, alpha)
  gl.autoClear = auto
}
const lit = (thing: Object3D, warm: string, sky: string) => {
  const scene = new Scene()
  const sun = new DirectionalLight(warm, 3.6)
  sun.position.set(2, -3, 5)
  const back = new DirectionalLight('#ffffff', 1.6)
  back.position.set(-4, 4, 2)
  return scene.add(thing, sun, back, new HemisphereLight(sky, '#8a6a58', 1.9))
}
const film = (W: number, HIGH: number) => new WebGLRenderTarget(W, HIGH, { samples: 4, type: HalfFloatType })
const print = (raw: Uint16Array, W: number, HIGH: number) => {
  const out = new ImageData(W, HIGH)
  for (let y = 0; y < HIGH; y++) {
    for (let x = 0; x < W; x++) {
      const i = ((HIGH - 1 - y) * W + x) * 4
      const o = (y * W + x) * 4
      const a = DataUtils.fromHalfFloat(raw[i + 3]!)
      if (a <= 0) {
        continue
      }
      for (let k = 0; k < 3; k++) {
        const v = Math.max(0, DataUtils.fromHalfFloat(raw[i + k]!) / a)
        const t = v / (1 + v * 0.22)
        out.data[o + k] = 255 * Math.min(1, t <= 0.0031308 ? t * 12.92 : 1.055 * t ** (1 / 2.4) - 0.055)
      }
      out.data[o + 3] = 255 * Math.min(1, a)
    }
  }
  const c = Object.assign(document.createElement('canvas'), { width: W, height: HIGH })
  must(c.getContext('2d')).putImageData(out, 0, 0)
  // Now and then a frame gives nothing back: whoever asked asks again.
  if (!out.data.some((v, i) => i % 4 === 3 && v)) {
    c.dataset.blank = '1'
  }
  return c
}
/** What the models look like from here, as a picture with nothing behind it. */
export const shoot = (
  gl: WebGLRenderer,
  thing: Object3D,
  cam: Camera,
  warm: string,
  sky: string,
  W = WIDE,
  HIGH = TALL,
) => {
  const rt = film(W, HIGH)
  expose(gl, lit(thing, warm, sky), cam, rt)
  const raw = new Uint16Array(W * HIGH * 4)
  gl.readRenderTargetPixels(rt, 0, 0, W, HIGH, raw)
  rt.dispose()
  return print(raw, W, HIGH)
}
/** The same while a game goes on: a little between two frames, again and again. */
export const shootQuietly = async (
  gl: WebGLRenderer,
  thing: Object3D,
  cam: Camera,
  warm: string,
  sky: string,
  W: number,
  HIGH: number,
) => {
  const rt = film(W, HIGH)
  const scene = lit(thing, warm, sky)
  const before = gl.getRenderTarget()
  gl.setRenderTarget(rt)
  gl.compile(scene, cam)
  gl.setRenderTarget(before)
  await linked(gl)
  await lull()
  expose(gl, scene, cam, rt)
  const raw = new Uint16Array(W * HIGH * 4)
  // Left in the middle of it: the picture stays blank.
  await gl.readRenderTargetPixelsAsync(rt, 0, 0, W, HIGH, raw).catch(() => {})
  rt.dispose()
  await lull(7)
  return print(raw, W, HIGH)
}

const coat = () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.05 })
const craft = (id: PlaneId, a: string, b: string, paint: MeshStandardMaterial) => {
  const m = PLANES[id](a, b)
  const g = new Group()
  for (const q of [m.body, ...(m.props ? [m.props.geo] : [])]) {
    const p = q.getAttribute('paint')
    const c = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      c[i * 3] = p.getX(i)
      c[i * 3 + 1] = p.getY(i)
      c[i * 3 + 2] = p.getZ(i)
    }
    q.setAttribute('color', new BufferAttribute(c, 3))
  }
  g.add(new Mesh(m.body, paint))
  for (const at of m.props?.at ?? []) {
    const s = new Mesh(must(m.props, 'props').geo, paint)
    s.position.set(...at)
    s.rotation.x = 0.7
    g.add(s)
  }
  return g
}

/** Each plane by itself, for the hangar: from the front, a little from above. */
const taken = new Map<PlaneId, string>()
export const planePicture = (gl: WebGLRenderer, id: PlaneId, a: string, b: string) => {
  const had = taken.get(id)
  if (had) {
    return had
  }
  const paint = coat()
  const g = craft(id, a, b, paint)
  g.rotation.set(-0.12, -0.1, -0.85, 'ZYX')
  g.updateMatrixWorld(true)
  const box = new Box3().setFromObject(g)
  const mid = box.getCenter(new Vector3())
  const cam = new PerspectiveCamera(22, 2, 0.1, 80)
  cam.up.set(0, 0, 1)
  room(
    cam,
    box,
    mid,
    new Vector3(0, -1, 0.34).normalize(),
    Math.max(box.max.x - box.min.x, (box.max.z - box.min.z) * 2) * 1.5,
  )
  const c = tight(shoot(gl, g, cam, '#ffe9c8', '#c4d4ff', 880, 440), 440, 220)
  g.traverse((o) => {
    if (isMesh(o)) {
      o.geometry.dispose()
    }
  })
  paint.dispose()
  if (c.dataset.blank) {
    return undefined
  }
  const url = c.toDataURL()
  taken.set(id, url)
  return url
}

const cloud = (g: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, under: string) => {
  for (const [c, dy] of [
    [under, s * 0.1],
    [color, 0],
  ] as const) {
    g.fillStyle = c
    g.beginPath()
    for (const [dx, dz, r] of [
      [-0.9, 0.12, 0.34],
      [-0.45, -0.12, 0.46],
      [0.1, -0.28, 0.58],
      [0.62, -0.04, 0.44],
      [1.02, 0.14, 0.3],
    ] as const) {
      g.moveTo(x + (dx + r) * s, y + dz * s + dy)
      g.arc(x + dx * s, y + dz * s + dy, r * s, 0, 7)
    }
    g.fill()
  }
}

export const portraits = (gl: WebGLRenderer, world: World) => {
  const cam = new PerspectiveCamera(30, W / HIGH, 0.1, 60)
  cam.up.set(0, 0, 1)
  const page = (paint: (g: CanvasRenderingContext2D) => void) => {
    const c = Object.assign(document.createElement('canvas'), { width: W, height: HIGH })
    paint(must(c.getContext('2d')))
    return c.toDataURL('image/jpeg', 0.9)
  }
  const sky = (g: CanvasRenderingContext2D, top: string, low: string) => {
    const f = g.createLinearGradient(0, 0, 0, HIGH)
    f.addColorStop(0, top)
    f.addColorStop(1, low)
    g.fillStyle = f
    g.fillRect(0, 0, W, HIGH)
  }

  // Paper: a calm blue morning, one long loop behind it.
  const plane = new Folded(world)
  const own = new MeshStandardMaterial({ map: plane.material.map, side: 2, roughness: 0.9 })
  const mark = new MeshStandardMaterial({ color: '#ff5a1f', side: 2, roughness: 0.9 })
  plane.group.traverse((o) => {
    if (o instanceof Mesh) {
      o.material = o.material === plane.material ? own : mark
    }
  })
  plane.bend(0.45, 0, 0)
  const a = new Group()
  a.add(plane.group)
  plane.group.rotation.set(-0.5, -0.24, 0.5, 'ZYX')
  cam.position.set(-0.4, -3.7, 1.9)
  cam.lookAt(0.02, 0, -0.03)
  cam.updateMatrixWorld()
  const one = shoot(gl, a, cam, '#fff2dc', '#cfe4ff')
  own.dispose()
  mark.dispose()
  plane.end()
  const paper = page((g) => {
    sky(g, '#4f9fe0', '#cdeaf6')
    cloud(g, 90, 330, 92, '#ffffff', '#d3e6f3')
    cloud(g, 560, 96, 58, '#f4fbff', '#c9e1f2')
    cloud(g, 520, 402, 130, '#ffffff', '#d3e6f3')
    g.strokeStyle = '#ffffffd8'
    g.lineWidth = 4.5
    g.lineCap = 'round'
    g.setLineDash([3, 15])
    g.beginPath()
    g.moveTo(-10, 120)
    g.bezierCurveTo(90, 60, 235, 60, 225, 150)
    g.bezierCurveTo(215, 232, 110, 205, 142, 132)
    g.bezierCurveTo(165, 82, 235, 120, 292, 205)
    g.stroke()
    g.setLineDash([])
    g.drawImage(one, 0, 0)
  })

  // Pirates: evening, two of them, one close behind the other.
  const paint = coat()
  const fly = (id: PlaneId, a: string, b: string) => craft(id, a, b, paint)
  const b = new Group()
  const me = fly('burr', '#f08a3c', '#fff6e6')
  me.rotation.set(-0.62, -0.16, -2.35, 'ZYX')
  const foe = fly('chamfer', '#26262e', '#d8432f')
  foe.position.set(-2.9, 4.6, 1.75)
  foe.rotation.set(0.5, -0.05, -2.2, 'ZYX')
  b.add(me, foe)
  cam.position.set(-0.9, -5.6, 0.75)
  cam.lookAt(-0.35, 0, 0.22)
  cam.updateMatrixWorld()
  const two = shoot(gl, b, cam, '#ffd9a0', '#b9c4ff')
  b.traverse((o) => {
    if (isMesh(o)) {
      o.geometry.dispose()
    }
  })
  paint.dispose()
  const pirates = page((g) => {
    sky(g, '#3a4a8c', '#ffb36b')
    const s = g.createRadialGradient(500, 330, 10, 500, 330, 260)
    s.addColorStop(0, '#fff0c4')
    s.addColorStop(0.16, '#ffdf96')
    s.addColorStop(1, '#ffb36b00')
    g.fillStyle = s
    g.fillRect(0, 0, W, HIGH)
    cloud(g, 600, 372, 120, '#f59a72', '#c96f70')
    cloud(g, 60, 398, 140, '#e88a78', '#a85f7c')
    cloud(g, 410, 70, 46, '#8f86b8', '#6d6aa3')
    g.drawImage(two, 0, 0)
  })
  return { paper, pirates }
}
