// The models of karts and drivers, and the shapes they are built from (fluted tools, nuts, canvas textures).
import { must } from '../../core/must'
import {
  BufferAttribute,
  type BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Path,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Racer } from './state'

/** One coloured lump of a model. Models face -Z, up is Y, millimetres. */
const lump = (
  geometry: BufferGeometry,
  color: string | ((p: Vector3) => Color),
  at: [number, number, number] = [0, 0, 0],
  turn: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] | number = 1,
) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry
  const colorAt = typeof color === 'string' ? null : color
  const m = new Matrix4().makeRotationFromEuler(new Group().rotation.set(...turn))
  const s = typeof scale === 'number' ? [scale, scale, scale] : scale
  const fixed = typeof color === 'string' ? new Color(color) : null
  const count = g.getAttribute('position').count
  const colors = new Float32Array(count * 3)
  const p = new Vector3()
  for (let i = 0; i < count; i++) {
    const c = fixed ?? must(colorAt, 'colour')(p.fromBufferAttribute(g.getAttribute('position'), i))
    colors.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new BufferAttribute(colors, 3))
  g.scale(s[0]!, s[1]!, s[2]!)
    .applyMatrix4(m)
    .translate(...at)
  for (const name of Object.keys(g.attributes)) {
    if (!['position', 'normal', 'color'].includes(name)) {
      g.deleteAttribute(name)
    }
  }
  return g
}
const weld = (lumps: Array<BufferGeometry>) => mergeGeometries(lumps)

/** A bright edge all round, so a small kart reads against big shiny metal. */
const rimmed = (m: MeshStandardMaterial, power: number) => {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float rimF = pow(1. - max(0., dot(normal, normalize(vViewPosition))), 2.4); outgoingLight += (diffuseColor.rgb * .8 + .35) * rimF * ${power.toFixed(2)};\n#include <opaque_fragment>`,
    )
  }
  m.customProgramCacheKey = () => `rim${power}`
  return m
}
const paint = rimmed(
  new MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.05, envMapIntensity: 1.1 }),
  0.7,
)
const metal = rimmed(
  new MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.95, envMapIntensity: 1.5 }),
  0.4,
)
export const goldMaterial = new MeshStandardMaterial({
  color: '#ffc21a',
  emissive: '#ff9500',
  emissiveIntensity: 0.55,
  roughness: 0.16,
  metalness: 1,
  envMapIntensity: 2,
})

/** A stick with helical flutes: end mills, drills, countersinks. `profile` gives the radius up the height, 0..1. */
export const fluted = (
  flutes: number,
  height: number,
  twist: number,
  depth: number,
  profile: (y: number) => number,
) => {
  const g = new CylinderGeometry(1, 1, height, 48, 26, false)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / height + 0.5
    const r0 = Math.hypot(p.getX(i), p.getZ(i))
    const a = Math.atan2(p.getZ(i), p.getX(i))
    const phase = (((((a + y * twist) * flutes) / (2 * Math.PI)) % 1) + 1) % 1
    // A sharp lip and a scooped gullet.
    const cut = 1 - depth * Math.sin(Math.PI * Math.min(1, phase * 1.35)) ** 1.2
    const r = r0 * profile(y) * cut
    p.setXYZ(i, Math.cos(a) * r, p.getY(i), Math.sin(a) * r)
  }
  g.deleteAttribute('uv')
  return toCreasedNormals(mergeVertices(g), 0.7)
}

export const hexNut = (r = 1, hole = 0.55, thick = 0.8) => {
  const shape = new Shape()
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6
    if (i !== 0) {
      shape.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    } else {
      shape.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    }
  }
  shape.closePath()
  shape.holes.push(new Path().absarc(0, 0, hole, 0, Math.PI * 2, true))
  const b = r * 0.1
  return new ExtrudeGeometry(shape, {
    depth: thick - 2 * b,
    bevelEnabled: true,
    bevelSize: b,
    bevelThickness: b,
    bevelOffset: -b,
    bevelSegments: 2,
    curveSegments: 24,
  }).translate(0, 0, -(thick / 2 - b))
}

const eyes = (y: number, z: number, gap = 0.34, size = 0.3) =>
  [-1, 1].flatMap((side) => [
    lump(new SphereGeometry(size, 16, 12), '#ffffff', [side * gap, y, z]),
    lump(new SphereGeometry(size * 0.55, 12, 10), '#10131f', [side * gap * 0.92, y + size * 0.05, z - size * 0.62]),
    lump(new SphereGeometry(size * 0.17, 8, 6), '#ffffff', [
      side * gap * 0.92 + size * 0.16,
      y + size * 0.28,
      z - size * 1.08,
    ]),
  ])
const gloves = (color: string) =>
  [-1, 1].map((s) => lump(new SphereGeometry(0.24, 12, 10), color, [s * 0.46, 1.62, -0.62]))
const smile = (y: number, z: number) =>
  lump(new TorusGeometry(0.17, 0.045, 8, 14, Math.PI), '#10131f', [0, y, z], [0, 0, Math.PI])

/** [painted, metal] pieces of each driver, sitting at the origin of the kart. */
const DRIVERS: Record<string, (r: Racer) => [Array<BufferGeometry>, Array<BufferGeometry>]> = {
  hex: () => [
    [...eyes(2.55, -0.5), ...gloves('#fff'), smile(1.92, -0.52)],
    [
      lump(hexNut(1.12, 0.5, 0.85), '#ffc43d', [0, 2.35, 0]),
      lump(new TorusGeometry(0.52, 0.05, 6, 24), '#a86a00', [0, 2.35, 0.42]),
      lump(new TorusGeometry(0.52, 0.05, 6, 24), '#a86a00', [0, 2.35, -0.42]),
    ],
  ],
  mill: () => [
    [...eyes(2.2, -0.56), ...gloves('#fff'), smile(1.8, -0.62)],
    [
      lump(new CylinderGeometry(0.62, 0.62, 1.2, 28), '#565b70', [0, 1.95, 0]),
      lump(
        fluted(4, 1.7, 2.4, 0.42, () => 0.66),
        '#ffb829',
        [0, 3.35, 0],
      ),
      lump(new TorusGeometry(0.62, 0.06, 8, 28), '#c9cfdd', [0, 2.55, 0], [Math.PI / 2, 0, 0]),
    ],
  ],
  drill: () => [
    [
      ...eyes(2.15, -0.5, 0.31, 0.28),
      ...gloves('#ffd23f'),
      lump(new CylinderGeometry(0.6, 0.6, 0.22, 24), '#ff3b5c', [0, 2.62, 0]),
    ],
    [
      lump(new CylinderGeometry(0.55, 0.55, 1.2, 28), '#e6eaf2', [0, 1.95, 0]),
      lump(
        fluted(2, 2.1, 5.2, 0.55, (y) => (y > 0.86 ? 0.55 * Math.max(0.02, (1 - y) / 0.14) : 0.55)),
        '#d7dce8',
        [0, 3.7, 0],
      ),
    ],
  ],
  chip: () => {
    const points = Array.from({ length: 90 }, (_, i) => {
      const t = i / 89
      const a = t * Math.PI * 2 * 4.2
      const r = 0.75 - 0.28 * t
      return new Vector3(Math.cos(a) * r, 1.4 + t * 2.1, Math.sin(a) * r)
    })
    const hot = [new Color('#ffd23f'), new Color('#ff5a1f'), new Color('#8b3dff'), new Color('#1d6bff')]
    const tube = new TubeGeometry(new CatmullRomCurve3(points), 200, 0.2, 7)
    return [
      [...eyes(2.75, -0.72), ...gloves('#fff'), smile(2.25, -0.82)],
      [
        lump(tube, (p) => {
          const t = Math.min(0.999, Math.max(0, (3.5 - p.y) / 2.1)) * 3
          return hot[Math.floor(t)]!.clone().lerp(hot[Math.floor(t) + 1]!, t % 1)
        }),
      ],
    ]
  },
  bolt: () => {
    const socket = new Shape().absarc(0, 0, 0.98, 0, Math.PI * 2, false)
    const hex = new Path()
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * Math.PI * 2
      if (i !== 0) {
        hex.lineTo(Math.cos(a) * 0.52, Math.sin(a) * 0.52)
      } else {
        hex.moveTo(0.52, 0)
      }
    }
    socket.holes.push(hex)
    const head = new ExtrudeGeometry(socket, {
      depth: 0.8,
      bevelSize: 0.07,
      bevelThickness: 0.07,
      bevelSegments: 2,
      curveSegments: 36,
    })
    const knurl = Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * Math.PI * 2
      return lump(new CylinderGeometry(0.05, 0.05, 0.8, 5), '#8e96b5', [Math.cos(a) * 1.04, 2.85, Math.sin(a) * 1.04])
    })
    return [
      [
        ...eyes(2.1, -0.52, 0.32, 0.29),
        ...gloves('#ff5fa2'),
        lump(new CapsuleGeometry(0.08, 0.5, 4, 8), '#10131f', [-0.17, 1.78, -0.62], [0, 0, Math.PI / 2 - 0.35]),
        lump(new CapsuleGeometry(0.08, 0.5, 4, 8), '#10131f', [0.17, 1.78, -0.62], [0, 0, -Math.PI / 2 + 0.35]),
      ],
      [
        lump(head, '#5b6382', [0, 2.45, 0], [-Math.PI / 2, 0, 0]),
        lump(new CylinderGeometry(0.4, 0.98, 0.02, 24), '#1a1e30', [0, 2.5, 0]),
        ...knurl,
        lump(new CylinderGeometry(0.6, 0.6, 1.1, 24), '#7d86a8', [0, 1.95, 0]),
      ],
    ]
  },
  sink: () => [
    [
      ...eyes(2.3, -0.68, 0.36, 0.3),
      ...gloves('#fff'),
      smile(1.88, -0.55),
      ...[-1, 0, 1].map((k) =>
        lump(new SphereGeometry(0.13, 10, 8), '#ff3b8d', [
          k * 0.45,
          3.42 + (k !== 0 ? 0 : 0.18),
          -0.62 + Math.abs(k) * 0.14,
        ]),
      ),
    ],
    [
      lump(
        fluted(3, 1.75, 0.5, 0.26, (y) => 0.45 + 0.75 * y),
        '#ffd9f0',
        [0, 2.3, 0],
      ),
      lump(new TorusGeometry(0.75, 0.09, 8, 30), '#ffd23f', [0, 3.22, 0], [Math.PI / 2, 0, 0]),
      ...[-1, 0, 1].map((k) =>
        lump(new ConeGeometry(0.14, 0.5 + (k !== 0 ? 0 : 0.2), 8), '#ffd23f', [
          k * 0.45,
          3.42,
          -0.6 + Math.abs(k) * 0.14,
        ]),
      ),
    ],
  ],
  edge: () => [
    [
      ...eyes(2.05, -0.55, 0.32, 0.29),
      ...gloves('#fff'),
      smile(1.68, -0.66),
      lump(new TorusGeometry(0.66, 0.09, 8, 28), '#2f3e8f', [0, 2.55, 0], [Math.PI / 2, 0, 0]),
    ],
    [
      lump(new CylinderGeometry(0.66, 0.66, 1.3, 28), '#dfe4f0', [0, 1.95, 0]),
      lump(new CylinderGeometry(0.66, 0.66, 0.75, 28), '#c6cde0', [0.22, 3.02, 0]),
      lump(new CylinderGeometry(0.3, 0.3, 0.7, 20), '#eef1f8', [0.22, 3.7, 0]),
      lump(new SphereGeometry(0.3, 16, 12), '#ff3b5c', [0.22, 4.05, 0]),
    ],
  ],
  burr: () => {
    const ico = new IcosahedronGeometry(1, 1).getAttribute('position')
    const seen = new Set<string>()
    const spikes: Array<BufferGeometry> = []
    const up = new Vector3(0, 1, 0)
    for (let i = 0; i < ico.count; i++) {
      const p = new Vector3().fromBufferAttribute(ico, i).normalize()
      const key = p
        .toArray()
        .map((x) => x.toFixed(2))
        .join()
      if (seen.has(key) || p.y < -0.55 || (p.z < -0.62 && p.y < 0.75)) {
        continue
      }
      seen.add(key)
      const cone = new ConeGeometry(0.17, 0.62, 6).translate(0, 0.25, 0)
      cone.applyMatrix4(new Matrix4().makeRotationFromQuaternion(new Group().quaternion.setFromUnitVectors(up, p)))
      spikes.push(lump(cone, '#c7ccd9', [p.x * 0.9, 2.35 + p.y * 0.9, p.z * 0.9]))
    }
    return [
      [
        ...eyes(2.5, -0.78, 0.36, 0.34),
        ...gloves('#b6ff3d'),
        lump(new CapsuleGeometry(0.09, 0.42, 4, 8), '#10131f', [0, 1.95, -0.86], [0, 0, Math.PI / 2]),
      ],
      [lump(new SphereGeometry(0.95, 24, 18), '#9aa2b8', [0, 2.35, 0]), ...spikes],
    ]
  },
}

export interface KartModel {
  /** Placed on the ground; the rest hangs off it. */
  root: Group
  /** Leans, squashes, spins. */
  body: Group
  driver: Group
  wheels: Array<Group>
  steering: Group
  setGold: (on: boolean) => void
  geometries: Array<BufferGeometry>
}

export const makeKart = (racer: Racer): KartModel => {
  const { color, accent } = racer
  const dark = '#1b2033'
  const box = (w: number, h: number, d: number, r = 0.14) => new RoundedBoxGeometry(w, h, d, 3, r)
  const chassis = weld([
    lump(box(1.75, 0.5, 3.5, 0.2), color, [0, 0.78, 0.1]),
    lump(box(1.15, 0.46, 1.5, 0.2), color, [0, 0.82, -1.75], [0.12, 0, 0]),
    lump(box(0.34, 0.1, 1.45, 0.04), accent, [0, 1.08, -1.7], [0.12, 0, 0]),
    lump(box(2.5, 0.16, 0.55, 0.07), accent, [0, 0.5, -2.35]),
    ...[-1, 1].flatMap((s) => [
      lump(box(0.12, 0.42, 0.62, 0.05), color, [s * 1.25, 0.62, -2.33]),
      lump(box(0.62, 0.56, 1.5, 0.2), color, [s * 1.08, 0.82, 0.12]),
      lump(box(0.64, 0.12, 1.1, 0.05), accent, [s * 1.09, 1.1, 0.12]),
      lump(box(0.1, 0.75, 0.3, 0.04), dark, [s * 0.62, 1.55, 2.0]),
      lump(box(0.12, 0.42, 0.75, 0.05), color, [s * 1.18, 1.98, 2.05]),
    ]),
    lump(box(1.35, 0.95, 0.36, 0.16), dark, [0, 1.4, 0.95], [-0.18, 0, 0]),
    lump(box(2.35, 0.13, 0.66, 0.06), accent, [0, 1.96, 2.05], [0.14, 0, 0]),
    lump(new CylinderGeometry(0.33, 0.33, 0.05, 24), '#ffffff', [0, 1.09, -1.55], [0.12, 0, 0]),
  ])
  const engine = weld([
    lump(box(1.15, 0.6, 0.7, 0.1), '#8d95ab', [0, 1.0, 1.75]),
    ...[-1, 1].flatMap((s) => [
      lump(
        new CylinderGeometry(0.17, 0.2, 0.95, 16, 1, true),
        '#dfe4ee',
        [s * 0.42, 1.0, 2.3],
        [Math.PI / 2 - 0.25, 0, 0],
      ),
      lump(new TorusGeometry(0.18, 0.04, 8, 18), '#f4f6fb', [s * 0.42, 1.12, 2.76], [-0.25, 0, 0]),
    ]),
    lump(new CylinderGeometry(0.08, 0.08, 2.5, 8), '#7a8196', [0, 0.72, -1.35], [0, 0, Math.PI / 2]),
    lump(new CylinderGeometry(0.08, 0.08, 2.5, 8), '#7a8196', [0, 0.72, 1.35], [0, 0, Math.PI / 2]),
  ])
  const root = new Group()
  const body = new Group()
  root.add(body)
  const painted: Array<Mesh> = []
  const skins = new Map<Mesh, MeshStandardMaterial>()
  const add = (g: BufferGeometry, m: MeshStandardMaterial, parent: Group) => {
    const mesh = new Mesh(g, m)
    mesh.castShadow = true
    mesh.receiveShadow = true
    skins.set(mesh, m)
    painted.push(mesh)
    parent.add(mesh)
    return g
  }
  const geometries = [add(chassis, paint, body), add(engine, metal, body)]
  const driver = new Group()
  body.add(driver)
  const [soft, hard] = DRIVERS[racer.id]!(racer)
  const hands = soft
  geometries.push(add(weld(hands), paint, driver), add(weld(hard), metal, driver))
  const steering = new Group()
  steering.position.set(0, 1.55, -0.72)
  steering.rotation.x = -0.6
  body.add(steering)
  geometries.push(
    add(
      weld([lump(new TorusGeometry(0.4, 0.07, 8, 22), dark), lump(box(0.7, 0.08, 0.06, 0.03), dark)]),
      paint,
      steering,
    ),
  )

  const tyre = weld([
    lump(
      new LatheGeometry(
        [
          [0.34, -0.33],
          [0.62, -0.33],
          [0.72, -0.22],
          [0.74, 0],
          [0.72, 0.22],
          [0.62, 0.33],
          [0.34, 0.33],
        ].map(([x, y]) => new Vector2(x, y)),
        26,
      ),
      '#20242f',
      [0, 0, 0],
      [0, 0, Math.PI / 2],
    ),
    lump(new CylinderGeometry(0.4, 0.4, 0.5, 20), accent, [0, 0, 0], [0, 0, Math.PI / 2]),
    ...[0, 1, 2, 3, 4].map((i) =>
      lump(
        box(0.7, 0.14, 0.2, 0.03),
        '#ffffff',
        [0, Math.sin((i * Math.PI * 2) / 5) * 0.24, Math.cos((i * Math.PI * 2) / 5) * 0.24],
        [-(i * Math.PI * 2) / 5, 0, 0],
        [0.76, 1, 1],
      ),
    ),
  ])
  geometries.push(tyre)
  const wheels = (
    [
      [-1.3, -1.35],
      [1.3, -1.35],
      [-1.36, 1.35],
      [1.36, 1.35],
    ] as const
  ).map(([x, z], i) => {
    const hub = new Group()
    hub.position.set(x, 0.74, z)
    const mesh = new Mesh(tyre, paint)
    mesh.castShadow = true
    if (i > 1) {
      mesh.scale.set(1.2, 1, 1)
    }
    hub.add(mesh)
    root.add(hub)
    return hub
  })
  const setGold = (on: boolean) => {
    for (const mesh of painted) {
      mesh.material = on ? goldMaterial : must(skins.get(mesh), 'skin')
    }
  }
  return { root, body, driver, wheels, steering, setGold, geometries }
}

export const canvasTexture = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(must(canvas.getContext('2d')))
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 16
  return texture
}

export { lump, weld, paint, metal }
