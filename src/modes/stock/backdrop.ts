// The shop around the bar: the room the metal reflects, the out-of-focus backdrop, the machined-face texture and a wait for the graphics card.
import { must } from '../../core/must'
import {
  BackSide,
  BoxGeometry,
  Color,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  SphereGeometry,
  type WebGLRenderer,
} from 'three'
import { breathe } from '../../core/Loading'
import { canvas } from './models'

/** A dark room with a few lamps, rendered once into the reflections the metal shines with. */
export const makeEnv = (gl: WebGLRenderer) => {
  const s = new Scene()
  s.add(new Mesh(new SphereGeometry(20, 24, 16), new MeshBasicMaterial({ color: '#39414f', side: BackSide })))
  const lamp = (x: number, y: number, z: number, w: number, h: number, color: string, k: number) => {
    const m = new Mesh(new BoxGeometry(w, h, 0.2), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(k) }))
    m.position.set(x, y, z)
    m.lookAt(0, 0, 0)
    s.add(m)
  }
  lamp(0, 12, 6, 16, 3, '#fff6e6', 9)
  lamp(-11, 7, 8, 3, 9, '#cfe4ff', 5)
  lamp(12, 4, 9, 2, 10, '#ffe3b8', 5)
  lamp(0, -9, 10, 14, 2, '#7f8ea8', 2)
  lamp(4, 9, -12, 18, 2, '#dfeaff', 4)
  const pm = new PMREMGenerator(gl)
  const { texture } = pm.fromScene(s, 0.03)
  pm.dispose()
  return texture
}

/** The shop the block is clamped in, out of focus. */
export const backdrop = () =>
  canvas(1024, 512, (g) => {
    g.scale(0.5, 0.5)
    // The top of the block is at 828; what shows is from about 440 down.
    const sky = g.createLinearGradient(0, 380, 0, 830)
    sky.addColorStop(0, '#26304a')
    sky.addColorStop(0.6, '#56607c')
    sky.addColorStop(1, '#8d8a92')
    g.fillStyle = sky
    g.fillRect(0, 0, 2048, 1024)
    let s = 7
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647
    g.filter = 'blur(2.5px)'
    for (let i = 0; i < 9; i++) {
      // High windows with evening in them.
      const x = 40 + i * 226
      const w = g.createLinearGradient(0, 450, 0, 610)
      w.addColorStop(0, '#7fb0ea')
      w.addColorStop(1, '#ffc48c')
      g.fillStyle = w
      g.fillRect(x, 455, 158, 150)
      g.fillStyle = '#333e58'
      for (const k of [38, 76, 114]) {
        g.fillRect(x + k, 455, 6, 150)
      }
      g.fillRect(x, 526, 158, 6)
    }
    g.fillStyle = '#39435c'
    g.fillRect(0, 418, 2048, 15)
    g.filter = 'blur(3px)'
    for (let i = 0; i < 15; i++) {
      const x = i * 142 - 30 + r() * 30
      const h = 130 + r() * 85
      g.fillStyle = ['#d8dde2', '#4e7fae', '#e3dccb', '#c25a43', '#5d9a8e'][(i * 2) % 5]!
      g.fillRect(x, 838 - h, 118, h + 190)
      g.fillStyle = '#2a3242'
      g.fillRect(x + 14, 852 - h, 62, h * 0.5)
      g.fillStyle = '#9fd6ff'
      g.fillRect(x + 84, 854 - h, 24, 24)
      g.fillStyle = ['#48f08c', '#ffcf4d', '#ff5a48'][i % 3]!
      g.fillRect(x + 56, 822 - h, 10, 17)
    }
    g.filter = 'blur(4.5px)'
    for (let i = 0; i < 13; i++) {
      g.fillStyle = 'rgba(255, 238, 205, 0.85)'
      g.fillRect(i * 165 + 20, 432 + (i % 2) * 9, 92, 9)
    }
    g.filter = 'blur(13px)'
    for (let i = 0; i < 13; i++) {
      g.fillStyle = 'rgba(255, 226, 170, 0.32)'
      g.beginPath()
      g.arc(i * 165 + 66, 446, 46, 0, 7)
      g.fill()
    }
  })

/** Arcs cut by a face mill, as a texture. */
export const facing = () => {
  const t = canvas(512, 512, (g) => {
    g.fillStyle = '#c4cbd3'
    g.fillRect(0, 0, 512, 512)
    for (let i = -20; i < 80; i++) {
      g.strokeStyle = i % 2 !== 0 ? '#ffffff30' : '#5a647030'
      g.lineWidth = 3
      g.beginPath()
      g.arc(i * 12 - 220, 256, 300, -1.1, 1.1)
      g.stroke()
    }
  })
  t.wrapS = t.wrapT = RepeatWrapping
  return t
}

/** Until the graphics card has done all it was asked so far. The page is free meanwhile. */
export const settled = async (gl: WebGLRenderer) => {
  const context = gl.getContext()
  const c = must(context instanceof WebGL2RenderingContext ? context : null, 'WebGL 2 context')
  const done = c.fenceSync(c.SYNC_GPU_COMMANDS_COMPLETE, 0)
  c.flush()
  for (const end = performance.now() + 12_000; done && performance.now() < end;) {
    await breathe()
    if (c.clientWaitSync(done, 0, 0) !== c.TIMEOUT_EXPIRED) {
      break
    }
  }
  c.deleteSync(done)
}
