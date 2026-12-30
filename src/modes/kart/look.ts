// How the bench and the part are lit and dressed: shade in pockets, the wooden bench, the drawing under the part and the shop reflections.
import {
  BackSide,
  Color,
  Data3DTexture,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  type MeshStandardMaterialParameters,
  MeshStandardMaterial as Standard,
  BoxGeometry,
  PMREMGenerator,
  RedFormat,
  Scene,
  SphereGeometry,
  Vector3,
  type WebGLRenderer,
} from 'three'
import { drawingNotes } from '../../core/adverts'
import type { Part } from '../../core/part'
import { voxelize } from '../../core/voxels'
import { canvasTexture } from './models'

/** How much of the room each place can see, 0..1: soft shade in pockets, holes and under the part. */
export interface Open {
  texture: Data3DTexture
  /** What the texture holds, one byte for each cell. */
  data: Uint8Array
  o: Vector3
  size: Vector3
}

export const makeOpen = async (part: Part, bench: number, pause: () => Promise<void>): Promise<Open> => {
  const vox = voxelize(part, Math.max(2.4, part.size.length() / 100))
  await pause()
  const cell = 5
  const pad = 26
  const o = new Vector3(part.min.x - pad, part.min.y - pad, bench - 2)
  const size = new Vector3(part.size.x + pad * 2, part.size.y + pad * 2, part.max.z + 16 - o.z)
  const [nx = 0, ny = 0, nz = 0] = size.toArray().map((x) => Math.ceil(x / cell))
  size.set(nx, ny, nz).multiplyScalar(cell)
  const dirs = Array.from({ length: 24 }, (_, i) => {
    const z = 1 - (2 * i + 1) / 24
    const a = i * 2.39996
    const r = Math.sqrt(1 - z * z)
    return new Vector3(Math.cos(a) * r, Math.sin(a) * r, z)
  })
  const total = dirs.reduce((sum, d) => sum + (d.z > -0.05 ? 1 : 0.4), 0)
  const data = new Uint8Array(nx * ny * nz)
  const { solid, origin } = vox
  const c = vox.cell
  const inside = (x: number, y: number, z: number) => {
    const i = Math.floor((x - origin.x) / c)
    const j = Math.floor((y - origin.y) / c)
    const k = Math.floor((z - origin.z) / c)
    if (i < 0 || j < 0 || k < 0 || i >= vox.nx || j >= vox.ny || k >= vox.nz) {
      return -1
    }
    return solid[i + vox.nx * (j + vox.ny * k)]!
  }
  const mid = part.center
  for (let k = 0; k < nz; k++) {
    if (k % 4 === 3) {
      await pause()
    }
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const [x, y, z] = [o.x + (i + 0.5) * cell, o.y + (j + 0.5) * cell, o.z + (k + 0.5) * cell]
        let sum = 0
        for (const d of dirs) {
          let free = 1
          for (let s = c * 0.7; s < 150; s += s < 24 ? c : c * 1.8) {
            const [px, py, pz] = [x + d.x * s, y + d.y * s, z + d.z * s]
            const q = inside(px, py, pz)
            if (q === 1) {
              free = 0
              break
            }
            if (q < 0 && (px - mid.x) * d.x + (py - mid.y) * d.y + (pz - mid.z) * d.z > 0) {
              break
            }
          }
          sum += free * (d.z > -0.05 ? 1 : 0.4)
        }
        data[i + nx * (j + ny * k)] = Math.round((255 * sum) / total)
      }
    }
  }
  const texture = new Data3DTexture(data, nx, ny, nz)
  texture.format = RedFormat
  texture.minFilter = texture.magFilter = LinearFilter
  texture.unpackAlignment = 1
  texture.needsUpdate = true
  return { texture, data, o, size }
}

/** Reads the same thing for one place, for the headlights. */
export const openAt = (open: Open, p: Vector3) => {
  const { data } = open
  const { width, height, depth } = open.texture.image
  const i = Math.floor(((p.x - open.o.x) / open.size.x) * width)
  const j = Math.floor(((p.y - open.o.y) / open.size.y) * height)
  const k = Math.floor(((p.z - open.o.z) / open.size.z) * depth)
  if (i < 0 || j < 0 || k < 0 || i >= width || j >= height || k >= depth) {
    return 1
  }
  return data[i + width * (j + height * k)]! / 255
}

const HEAD = /* glsl */ `#include <common>
varying vec3 vAt; varying vec3 vFace;`
const PLACE = /* glsl */ `#include <begin_vertex>
vec4 at4 = vec4(transformed, 1.); vec3 fc = objectNormal;
#ifdef USE_INSTANCING
at4 = instanceMatrix * at4; fc = mat3(instanceMatrix) * fc;
#endif
vAt = (modelMatrix * at4).xyz; vFace = normalize(mat3(modelMatrix) * fc);`
const NOISE = /* glsl */ `
float h31(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n31(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }`
/** Arcs left by a cutter, worked out from the position so any part gets them. Sets `mk`. */
const MARKS = /* glsl */ `
vec3 an = abs(vFace);
vec2 uvm = an.z > .7 ? vAt.xy : an.x > an.y ? vAt.yz : vAt.xz;
float lane = floor(uvm.y / 8.);
vec2 mq = vec2(uvm.x + lane * 2.7, mod(uvm.y, 8.) - 4.);
float rr = mq.x - sqrt(max(0., 27. - mq.y * mq.y));
float wr = fwidth(rr);
float mk = sin(rr * 9.) * (1. - smoothstep(.06, .32, wr)) * .4 + sin(rr * 23.) * (1. - smoothstep(.02, .13, wr)) * .6;
float stripe = mod(lane, 2.) - .5;`

export interface Look {
  uniforms: Record<string, { value: unknown }>
  /** A standard material that sits in the soft shade; `marks` adds cutter marks, `more` replaces bits of the shader. */
  lit: (
    p: MeshStandardMaterialParameters,
    o?: { marks?: number; rim?: number; key?: string; more?: (fragment: string, vertex: string) => [string, string] },
  ) => MeshStandardMaterial
}

export const makeLook = (open: Open): Look => {
  const uniforms = {
    uOpen: { value: open.texture },
    uO: { value: open.o },
    uS: { value: open.size },
    uTime: { value: 0 },
  }
  return {
    uniforms,
    lit: (p, { marks = 0, rim = 0, key = '', more } = {}) => {
      const m = new Standard(p)
      m.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms)
        let v = shader.vertexShader.replace('#include <common>', HEAD).replace('#include <begin_vertex>', PLACE)
        let f = shader.fragmentShader
          .replace(
            '#include <common>',
            `${HEAD}\nuniform highp sampler3D uOpen; uniform vec3 uO, uS; uniform float uTime;${NOISE}`,
          )
          .replace(
            '#include <aomap_fragment>',
            `#include <aomap_fragment>
          vec3 oc = (vAt + vFace * 3. - uO) / uS;
          float inBox = step(0., min(min(oc.x, oc.y), oc.z)) * step(max(max(oc.x, oc.y), oc.z), 1.);
          float opn = mix(1., smoothstep(.0, .55, texture(uOpen, oc).r), inBox);
          reflectedLight.indirectDiffuse *= mix(.13, 1., opn);
          reflectedLight.indirectSpecular *= mix(.07, 1., opn * opn);
          ${rim !== 0 ? `float rimF = pow(1. - max(0., dot(normal, normalize(vViewPosition))), 2.6); reflectedLight.indirectDiffuse += vec3(${rim.toFixed(2)}) * rimF;` : ''}`,
          )
        // Bright faces keep their cutter marks instead of burning out.
        f = f.replace(
          '#include <opaque_fragment>',
          `float lumi = dot(outgoingLight, vec3(.3, .6, .1)); outgoingLight *= (lumi > .5 ? (.5 + (lumi - .5) / (1. + (lumi - .5) * 1.5)) / lumi : 1.) ${marks !== 0 ? ' * (1. + mk * .05 + stripe * .03)' : ''};\n#include <opaque_fragment>`,
        )
        if (marks !== 0) {
          f = f.replace(
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>
          ${MARKS}
          float smudge = n31(vAt * .13) * .6 + n31(vAt * .6) * .4;
          roughnessFactor = clamp(roughnessFactor + mk * .1 * ${marks.toFixed(2)} + (smudge - .5) * .12, .08, 1.);
          diffuseColor.rgb *= 1. + (mk * .045 + stripe * .04) * ${marks.toFixed(2)} + (smudge - .5) * .07;`,
          )
        }
        if (more) {
          ;[f, v] = more(f, v)
        }
        shader.vertexShader = v
        shader.fragmentShader = f
      }
      m.customProgramCacheKey = () => `kart${marks}|${rim}|${key}`
      return m
    },
  }
}

/** A machine shop out of focus. */
const drawShop = (night: boolean) => (g: CanvasRenderingContext2D) => {
  const [W, H] = [1024, 512]
  let seed = 5
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const wall = g.createLinearGradient(0, 0, 0, H)
  const stops = night
    ? ['#10172a', '#1c2540', '#2b3350', '#2c2a30', '#1b191c']
    : ['#75818d', '#a3adb5', '#bcc2c5', '#a29c93', '#6d665f']
  ;[0, 0.32, 0.5, 0.56, 1].forEach((x, i) => wall.addColorStop(x, stops[i]!))
  g.fillStyle = wall
  g.fillRect(0, 0, W, H)
  g.filter = 'blur(5px)'
  // Machines and shelves along the walls, two rows deep.
  const paints = night
    ? ['#24365a', '#323c52', '#4a372c', '#26504e', '#3d4260', '#51303a']
    : ['#4b7fa6', '#d9d7cf', '#b8674a', '#56636f', '#6f9a89', '#cdb87a', '#8b949d', '#e6e8e8', '#7d8ea0']
  for (const [count, tall, shade] of [
    [70, 74, 0.45],
    [54, 46, 0],
  ] as const) {
    for (let i = 0; i < count; i++) {
      const x = (i / count) * W * 1.02 - 10
      const w = 9 + r() * 17
      const h = tall * (0.45 + r() * 0.75)
      g.fillStyle = paints[Math.floor(r() * paints.length)]!
      g.fillRect(x, H * 0.525 - h, w, h)
      g.fillStyle = night ? `rgba(12,17,29,${0.6 + shade * 0.4})` : `rgba(58,67,76,${0.45 + shade * 0.4})`
      g.fillRect(x + w * 0.2, H * 0.525 - h * 0.8, w * 0.5, h * 0.42)
      if (r() < 0.5) {
        g.fillStyle = ['#7dff8a', '#ffcf4a', '#ff5a4a'][Math.floor(r() * 3)]!
        g.fillRect(x + w * 0.4, H * 0.525 - h - 5, 3, 5)
      }
    }
  }
  g.filter = 'blur(3px)'
  // Windows and strip lights.
  g.fillStyle = night ? '#26345c' : '#f4fbff'
  for (let i = 0; i < 9; i++) {
    g.fillRect(60 + i * 44, 118, 34, 62)
  }
  g.fillStyle = night ? '#3b4a70' : '#ffffff'
  for (let i = 0; i < 16; i++) {
    g.fillRect(i * 64 + 12, 60 + (i % 2) * 22, 40, 4)
  }
  if (night) {
    g.filter = 'blur(26px)'
    g.fillStyle = '#ffb765'
    g.fillRect(560, 60, 120, 60)
    g.filter = 'none'
    // Lamps and screens far away.
    for (let i = 0; i < 90; i++) {
      const a = 3 + r() * 9
      g.fillStyle = `${['#ffcf8a', '#8fd0ff', '#ff8a5a', '#a0ffc4'][Math.floor(r() * 4)]!}66`
      g.beginPath()
      g.arc(r() * W, 190 + r() * 80, a * 0.6, 0, 7)
      g.fill()
    }
  }
  g.filter = 'none'
}

export const makeShop = (gl: WebGLRenderer, night: boolean) => {
  const map = canvasTexture(1024, 512, drawShop(night))
  const geometry = new SphereGeometry(2000, 48, 32).rotateX(Math.PI / 2)
  const material = new MeshBasicMaterial({ map, side: BackSide, depthWrite: false, fog: false })
  material.color.setScalar(night ? 0.8 : 1)
  const dome = new Mesh(geometry, material)
  dome.renderOrder = -10
  dome.frustumCulled = false
  // The light it throws on metal: the same room, with proper lamps in it.
  const room = new Scene()
  room.add(new Mesh(geometry, material))
  const box = new BoxGeometry(1, 1, 1)
  const lamps: Array<MeshBasicMaterial> = []
  const lamp = (at: [number, number, number], size: [number, number, number], color: string, power: number) => {
    const m = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side: BackSide })
    lamps.push(m)
    const mesh = new Mesh(box, m)
    mesh.position.set(...at)
    mesh.scale.set(...size)
    room.add(mesh)
  }
  if (night) {
    lamp([260, -240, 420], [230, 230, 30], '#ffc27a', 20)
    lamp([-900, 300, 260], [30, 700, 260], '#4a78ff', 3.2)
    lamp([500, 900, 200], [600, 30, 120], '#36c4c0', 1.6)
  } else {
    for (const x of [-520, -170, 180, 530]) {
      lamp([x, 0, 820], [70, 1300, 12], '#f4f8ff', 11)
    }
    lamp([-1000, -150, 420], [20, 900, 520], '#e6f3ff', 5)
    lamp([900, 500, 200], [20, 700, 300], '#ffd9a8', 1.5)
  }
  const pmrem = new PMREMGenerator(gl)
  const env = pmrem.fromScene(room, 0.012, 1, 4000)
  pmrem.dispose()
  lamps.forEach((m) => m.dispose())
  box.dispose()
  return {
    dome,
    env: env.texture,
    dispose: () => {
      map.dispose()
      geometry.dispose()
      material.dispose()
      env.dispose()
    },
  }
}

/** A bench top of scuffed maple, 900 mm across the texture. */
export const drawBench = (g: CanvasRenderingContext2D) => {
  const S = 2048
  const planks = 14
  for (let i = 0; i < planks; i++) {
    const y = (i * S) / planks
    const l = 50 + ((i * 37) % 9)
    g.fillStyle = `hsl(${29 + ((i * 13) % 5)}, 42%, ${l}%)`
    g.fillRect(0, y, S, S / planks + 1)
    for (let k = 0; k < 90; k++) {
      g.strokeStyle = `hsla(${24 + Math.random() * 8}, 50%, ${22 + Math.random() * 22}%, ${0.05 + Math.random() * 0.14})`
      g.lineWidth = 0.6 + Math.random() * 2.2
      const at = y + Math.random() * (S / planks)
      g.beginPath()
      g.moveTo(0, at)
      for (let x = 0; x <= S; x += 128) {
        g.lineTo(x, Math.min(y + S / planks - 2, Math.max(y + 1, at + Math.sin(x * 0.004 + k) * 5)))
      }
      g.stroke()
    }
    g.fillStyle = 'rgba(40,20,8,.55)'
    g.fillRect(0, y, S, 2)
  }
  for (let i = 0; i < 260; i++) {
    g.strokeStyle = Math.random() < 0.5 ? 'rgba(255,235,205,.22)' : 'rgba(40,22,10,.28)'
    g.lineWidth = 0.8 + Math.random() * 1.6
    const [x, y, a, l] = [Math.random() * S, Math.random() * S, Math.random() * 7, 10 + Math.random() * 90]
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
    g.stroke()
  }
  for (let i = 0; i < 12; i++) {
    const [x, y, r] = [Math.random() * S, Math.random() * S, 26 + Math.random() * 60]
    const c = g.createRadialGradient(x, y, 0, x, y, r)
    c.addColorStop(0, 'rgba(25,14,8,.35)')
    c.addColorStop(1, 'rgba(25,14,8,0)')
    g.fillStyle = c
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
}

/** An engineering drawing of the part: three views, sizes and a title block. */
export const drawSheet = (part: Part, edges: ArrayLike<number>) => (g: CanvasRenderingContext2D) => {
  const [W, H] = [2048, 1448]
  g.fillStyle = '#f1efe6'
  g.fillRect(0, 0, W, H)
  g.strokeStyle = g.fillStyle = '#1d2a4a'
  g.lineWidth = 5
  g.strokeRect(46, 46, W - 92, H - 92)
  g.strokeRect(W - 760, H - 330, 714, 284)
  g.lineWidth = 2
  for (const y of [90, 170, 225]) {
    g.beginPath()
    g.moveTo(W - 760, H - 330 + y)
    g.lineTo(W - 46, H - 330 + y)
    g.stroke()
  }
  g.font = '700 54px "Arial Narrow", system-ui'
  g.fillText(part.name.slice(0, 26), W - 740, H - 262)
  g.font = '34px ui-monospace, Menlo, monospace'
  g.fillText('MATL 6061-T6   SCALE 1:1', W - 740, H - 188)
  g.fillText('TOL ±0.05 U.O.S.  REV C', W - 740, H - 122)
  g.fillText('DO NOT RACE ON PART', W - 740, H - 64)
  // The edges between faces, seen from three sides.
  const { min, size } = part
  const k = Math.min(1000 / Math.max(size.x, 1), 520 / Math.max(size.y, 1), 520 / Math.max(size.z, 1)) * 0.9
  g.lineWidth = 1.6
  g.globalAlpha = 0.85
  const views: Array<[number, number, (p: ArrayLike<number>, i: number) => [number, number], number, number]> = [
    [150, 760, (p, i) => [p[i]! - min.x, -(p[i + 1]! - min.y)], size.x, size.y],
    [150, 1290, (p, i) => [p[i]! - min.x, -(p[i + 2]! - min.z)], size.x, size.z],
    [1300, 760, (p, i) => [p[i + 1]! - min.y, -(p[i + 2]! - min.z)], size.y, size.z],
  ]
  for (const [x, y, to, w, h] of views) {
    g.beginPath()
    for (let i = 0; i < edges.length; i += 6) {
      const a = to(edges, i)
      const b = to(edges, i + 3)
      g.moveTo(x + a[0] * k, y + a[1] * k)
      g.lineTo(x + b[0] * k, y + b[1] * k)
    }
    g.stroke()
    g.beginPath()
    g.moveTo(x, y + 44)
    g.lineTo(x + w * k, y + 44)
    g.moveTo(x - 44, y)
    g.lineTo(x - 44, y - h * k)
    g.stroke()
    g.textAlign = 'center'
    g.fillText((w / part.scale).toFixed(1), x + (w * k) / 2, y + 36)
    g.save()
    g.translate(x - 52, y - (h * k) / 2)
    g.rotate(-Math.PI / 2)
    g.fillText((h / part.scale).toFixed(1), 0, 0)
    g.restore()
  }
  g.globalAlpha = 1
  g.textAlign = 'left'
  g.font = '30px ui-monospace, Menlo, monospace'
  drawingNotes(part.name.length).forEach((text, i) => g.fillText(text, 1300, 900 + i * 46, 690))
  // Somebody put a cup down on it.
  g.strokeStyle = 'rgba(112,66,24,.3)'
  g.lineWidth = 15
  g.beginPath()
  g.arc(1560, 330, 190, 0.4, 5.9)
  g.stroke()
}
