import { must } from '../../../../core/must'
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
} from 'three'
import type { Uniforms } from '../../render/kit'
import { relight } from '../../render/shade'
import type { World } from '../../world/world'

/* The drawing of this very part, and the plane that is folded out of it. */

const INK = '#1c3f73'
/** Front view from above, frame, title block and a few dimensions, on whatever stock was bought. */
export const drawing = (world: World, page = 0, w = 1024, h = 724) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
  const g = must(c.getContext('2d'))
  g.fillStyle = '#fbf8ef'
  g.fillRect(0, 0, w, h)
  g.strokeStyle = g.fillStyle = INK
  g.lineWidth = 6
  g.strokeRect(22, 22, w - 44, h - 44)
  g.lineWidth = 1.5
  g.strokeRect(34, 34, w - 68, h - 68)
  const { field: f } = world.top
  const { part } = world
  const s = Math.min((w - 340) / (f.nx * f.c), (h - 190) / (f.ny * f.c))
  const [ox, oy] = [w * 0.4 - (f.nx * f.c * s) / 2, h * 0.47 + (f.ny * f.c * s) / 2]
  // Wherever the height jumps there is an edge.
  const step = Math.max(1, Math.round(1.2 / (f.c * s)))
  const at = (i: number, j: number) => {
    const z = f.height[i + f.nx * j]!
    return z > -Infinity ? z : -1e4
  }
  const px = Math.max(3.2, step * f.c * s * 1.5)
  for (let j = 0; j < f.ny - step; j += step) {
    for (let i = 0; i < f.nx - step; i += step) {
      const z = at(i, j)
      const d = Math.max(Math.abs(z - at(i + step, j)), Math.abs(z - at(i, j + step)))
      if (d < 0.35 + step * f.c) {
        continue
      }
      g.globalAlpha = d > 3 ? 1 : 0.6
      g.fillRect(ox + i * f.c * s, oy - j * f.c * s, px, px)
    }
  }
  g.globalAlpha = 1
  const text = (t: string, x: number, y: number, size = 15, bold = false) => {
    g.font = `${bold ? '700 ' : ''}${size}px "Helvetica Neue", Arial, sans-serif`
    g.fillText(t, x, y)
  }
  // Two dimensions, with arrows.
  const [bw, bh] = [f.nx * f.c * s, f.ny * f.c * s]
  const mm = (v: number) => (v / part.scale).toFixed(v / part.scale < 20 ? 2 : 1)
  g.lineWidth = 1.4
  const line = (...p: Array<number>) => {
    g.beginPath()
    g.moveTo(p[0]!, p[1]!)
    for (let i = 2; i < p.length; i += 2) {
      g.lineTo(p[i]!, p[i + 1]!)
    }
    g.stroke()
  }
  const y0 = oy + 28
  line(ox, oy + 6, ox, y0 + 8)
  line(ox + bw, oy + 6, ox + bw, y0 + 8)
  line(ox, y0, ox + bw, y0)
  line(ox + 12, y0 - 4, ox, y0, ox + 12, y0 + 4)
  line(ox + bw - 12, y0 - 4, ox + bw, y0, ox + bw - 12, y0 + 4)
  g.clearRect(0, 0, 0, 0)
  text(`${mm(part.size.x)} ±0.05`, ox + bw / 2 - 40, y0 - 7, 17)
  const x0 = ox + bw + 26
  line(ox + bw + 6, oy, x0 + 8, oy)
  line(ox + bw + 6, oy - bh, x0 + 8, oy - bh)
  line(x0, oy, x0, oy - bh)
  text(mm(part.size.y), x0 + 8, oy - bh / 2, 17)
  // The title block.
  const [tx, ty, tw, th] = [w - 330, h - 166, 296, 132]
  g.lineWidth = 2
  g.strokeRect(tx, ty, tw, th)
  g.lineWidth = 1.2
  line(tx, ty + 34, tx + tw, ty + 34)
  line(tx, ty + 78, tx + tw, ty + 78)
  line(tx, ty + 104, tx + tw, ty + 104)
  line(tx + 150, ty + 78, tx + 150, ty + th)
  text('TINY CITY DRAWING OFFICE', tx + 10, ty + 23, 15, true)
  text(
    part.name
      .replace(/\.[^.]+$/, '')
      .slice(0, 24)
      .toUpperCase(),
    tx + 10,
    ty + 63,
    21,
    true,
  )
  text('SCALE  see banana', tx + 10, ty + 96, 13)
  text(`SHEET  ${page + 1}`, tx + 160, ty + 96, 13)
  text('REV D (for draft)', tx + 10, ty + 122, 13)
  text('DO NOT FOLD', tx + 160, ty + 122, 13, true)
  text('BREAK ALL SHARP EDGES', 50, h - 70, 15)
  text('UNLESS OTHERWISE SPECIFIED: SPECIFY', 50, h - 50, 13)
  g.fillStyle = '#c8412d'
  if (page === 0) {
    g.save()
    g.translate(w - 250, 120)
    g.rotate(-0.14)
    g.globalAlpha = 0.75
    g.strokeStyle = '#c8412d'
    g.lineWidth = 4
    g.strokeRect(-14, -34, 190, 48)
    text('UNCHECKED', 0, 0, 29, true)
    g.restore()
  }
  return c
}

/** How it is folded: half the span, how far back the widest point is, how deep the keel, winglets. */
export interface Shape {
  span: number
  long: number
  sweep: number
  keel: number
  tips: number
}
export const SHAPES: Array<Shape> = [
  { span: 0.3, long: 0.86, sweep: 1, keel: 0.13, tips: 0 },
  { span: 0.36, long: 0.86, sweep: 0.94, keel: 0.12, tips: 0.05 },
  { span: 0.43, long: 0.84, sweep: 0.84, keel: 0.11, tips: 0.07 },
  { span: 0.52, long: 0.8, sweep: 0.7, keel: 0.1, tips: 0.08 },
  { span: 0.62, long: 0.78, sweep: 0.55, keel: 0.09, tips: 0.1 },
]
/** Copy paper, card, foil, titanium: color, rough, metal. */
const STOCK: Array<[string, number, number]> = [
  ['#ffffff', 0.85, 0],
  ['#f0dcae', 0.8, 0],
  ['#e4e9ef', 0.32, 0.55],
  ['#b9b4c9', 0.38, 0.7],
]

const flat = (tris: Array<Array<[number, number, number]>>) => {
  const g = new BufferGeometry()
  const p = tris.flat()
  g.setAttribute('position', new BufferAttribute(new Float32Array(p.flat()), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(p.flatMap(([x, y]) => [0.5 + x * 0.98, 0.5 + y * 1.3])), 2))
  g.computeVertexNormals()
  return g
}

export class Folded {
  readonly group = new Group()
  private readonly wings: [Mesh, Mesh]
  private readonly keel: Mesh
  private readonly clip: Mesh
  /** Two bands of marker near the tips: white paper over white snow has to be seen. */
  private readonly bands: [Mesh, Mesh]
  private readonly marker: MeshStandardMaterial
  readonly material: MeshStandardMaterial
  private shape = SHAPES[0]!
  constructor(world: World) {
    const map = new CanvasTexture(drawing(world))
    map.colorSpace = SRGBColorSpace
    map.anisotropy = 4
    this.material = paper(world.u, map)
    const mesh = () => {
      const m = new Mesh(new BufferGeometry(), this.material)
      m.castShadow = m.receiveShadow = true
      this.group.add(m)
      return m
    }
    this.wings = [mesh(), mesh()]
    this.keel = mesh()
    this.clip = mesh()
    this.marker = paper(world.u, null)
    this.marker.color.set('#ff5a1f')
    const band = (i: number) => {
      const m = new Mesh(new BufferGeometry(), this.marker)
      m.castShadow = true
      this.wings[i]!.add(m)
      return m
    }
    this.bands = [band(0), band(1)]
    this.fold(0, 0, false)
  }
  fold(shape: number, stock: number, clip: boolean) {
    const s = (this.shape = SHAPES[Math.min(SHAPES.length - 1, shape)]!)
    const [nose, tail] = [s.long * 0.52, -s.long * 0.48]
    const w = s.span
    const back = tail + (1 - s.sweep) * 0.3
    const shoulder: [number, number, number] = [nose - s.long * s.sweep * 0.86, w * 0.98, 0]
    for (const [i, side] of [1, -1].entries()) {
      const p = (x: number, y: number, z = 0): [number, number, number] => [x, side * y, z]
      const tris = [
        [p(nose, 0.004), p(shoulder[0], shoulder[1], 0.03), p(tail, 0.012)],
        [p(shoulder[0], shoulder[1], 0.03), p(back, w, 0.035), p(tail, 0.012)],
        // The paper is folded over in front: a second layer.
        [
          p(nose - 0.02, 0.008, 0.008),
          p(nose - s.long * 0.52, w * 0.52 * s.sweep, 0.024),
          p(nose - s.long * 0.6, 0.014, 0.01),
        ],
      ]
      if (s.tips !== 0) {
        tris.push([p(shoulder[0], w * 0.98, 0.03), p(back, w, 0.035), p(back - 0.02, w * 1.01, 0.035 + s.tips)])
      }
      this.set(this.wings[i]!, flat(tris))
      // From the front edge to the back one, at two thirds and four fifths of the wing.
      const at = (y: number, t: number, z: number): [number, number, number] => {
        const k = y / shoulder[1]
        const front = nose + (shoulder[0] - nose) * k
        const rear = tail + (back - tail) * (y / w)
        return [front + (rear - front) * t, side * y, 0.006 + 0.03 * k + z]
      }
      this.set(
        this.bands[i]!,
        flat(
          [0.012, -0.012].flatMap((z) => [
            [at(w * 0.7, 0, z), at(w * 0.84, 0, z), at(w * 0.84, 1, z)],
            [at(w * 0.7, 0, z), at(w * 0.84, 1, z), at(w * 0.7, 1, z)],
          ]),
        ),
      )
    }
    this.set(
      this.keel,
      flat([
        [
          [nose, 0.002, 0],
          [tail, 0.012, 0],
          [tail + 0.05, 0, -s.keel],
        ],
        [
          [nose, -0.002, 0],
          [tail, -0.012, 0],
          [tail + 0.05, 0, -s.keel],
        ],
      ]),
    )
    // A paper clip on the nose.
    const c = 0.012
    this.set(
      this.clip,
      flat(
        clip
          ? [0, 1, 2, 3].flatMap((k) => {
              const [x, z, l] = [nose - 0.17 + (k % 2) * 0.02, -0.03 - k * 0.012, 0.13]
              return [
                [
                  [x, 0.012, z],
                  [x + l, 0.012, z],
                  [x + l, 0.012, z + c],
                ],
                [
                  [x, 0.012, z],
                  [x + l, 0.012, z + c],
                  [x, 0.012, z + c],
                ],
              ] satisfies Array<Array<[number, number, number]>>
            })
          : [],
      ),
    )
    const [color, rough, metal] = STOCK[Math.min(STOCK.length - 1, stock)]!
    this.material.color.set(color)
    this.material.roughness = rough
    this.material.metalness = metal
  }
  private set(m: Mesh, g: BufferGeometry) {
    m.geometry.dispose()
    m.geometry = g
    m.visible = g.getAttribute('position').count > 0
  }
  /** Wings bend up with the load and shiver. */
  bend(load: number, shiver: number, time: number) {
    for (const [i, side] of [1, -1].entries()) {
      this.wings[i]!.rotation.x =
        side * (0.16 + load * 0.3 + Math.sin(time * 31 + i * 1.3) * 0.07 * shiver + Math.sin(time * 9 + i) * 0.03)
    }
  }
  /** What is left after a wall. */
  crush(k: number) {
    this.group.scale.set(1 - 0.55 * k, 1 - 0.35 * k, 1 + 1.3 * k)
    for (const [i, side] of [1, -1].entries()) {
      if (k !== 0) {
        this.wings[i]!.rotation.set(side * k * 0.9, k * 0.3 * side, side * k * 0.4)
      } else {
        this.wings[i]!.rotation.set(0, 0, 0)
      }
    }
  }
  get span() {
    return this.shape.span
  }
  end() {
    this.marker.dispose()
    for (const m of [...this.wings, ...this.bands, this.keel, this.clip]) {
      m.geometry.dispose()
    }
    this.material.map?.dispose()
    this.material.dispose()
  }
}

/** Paper in the light of the city. */
export const paper = (u: Uniforms, map: CanvasTexture | null) => {
  const m = new MeshStandardMaterial({ map, side: DoubleSide, roughness: 0.85 })
  m.onBeforeCompile = (s) => {
    relight(s, u)
    // Thin enough for the sun to come through.
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      'outgoingLight += diffuseColor.rgb * uSunCol * .1;\n#include <opaque_fragment>',
    )
  }
  m.customProgramCacheKey = () => 'paper'
  return m
}
