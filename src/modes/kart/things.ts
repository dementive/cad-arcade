// The models of the items and the banana, for the road and for their pictures.
import { isMesh } from '../../core/surface'
import { must } from '../../core/must'
import { BANANA_MODEL_URL } from '@toolpath/viewer'
import {
  BufferAttribute,
  type BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { ItemId } from './state'
import { fluted, goldMaterial, hexNut, lump, metal, paint, weld } from './models'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

/** The viewer's own banana, 1 long and lying down. The file is bare geometry, so it gets its skin here. */
export const loadBanana = async () => {
  const gltf = await new GLTFLoader().loadAsync(BANANA_MODEL_URL)
  const found: Array<BufferGeometry> = []
  gltf.scene.traverse((o) => {
    if (isMesh(o)) {
      found.push(o.geometry)
    }
  })
  const raw = found[0]
  if (raw === undefined) {
    throw new Error('no banana')
  }
  const g = raw.clone()
  g.computeVertexNormals()
  g.center()
  g.computeBoundingBox()
  const dims = must(g.boundingBox, 'boundingBox').getSize(new Vector3()).toArray()
  const long = Math.max(...dims)
  const axis = dims.indexOf(long)
  const thin = dims.indexOf(Math.min(...dims))
  const p = g.getAttribute('position')
  const skin = [new Color('#ffd21f'), new Color('#c9d13a'), new Color('#4a2c12')]
  const colors = new Float32Array(p.count * 3)
  const c = new Color()
  for (let i = 0; i < p.count; i++) {
    const t = Math.abs(p.getComponent(i, axis) / long) * 2
    c.copy(skin[0]!)
      .lerp(skin[1]!, MathUtils.clamp((t - 0.72) * 4, 0, 0.8))
      .lerp(skin[2]!, MathUtils.clamp((t - 0.93) * 18, 0, 1))
    colors.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new BufferAttribute(colors, 3))
  // Lying down, whichever way the file has it.
  if (thin === 0) {
    g.rotateZ(Math.PI / 2)
  }
  if (thin === 2) {
    g.rotateX(Math.PI / 2)
  }
  return g.scale(1 / long, 1 / long, 1 / long)
}
export const bananaSkin = () =>
  new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: '#6b4a00', emissiveIntensity: 0.6 })

const of = (...list: Array<Mesh>) => new Group().add(...list)
const glow = (color: string, emissive: string, k = 0.35) =>
  new MeshStandardMaterial({ color, emissive, emissiveIntensity: k, roughness: 0.18, metalness: 0.15 })
const turned = <T extends { rotation: { set: (x: number, y: number, z: number) => unknown } }>(
  o: T,
  x: number,
  y: number,
  z: number,
) => {
  o.rotation.set(x, y, z)
  return o
}

const bolt = () => {
  const s = new Shape(
    [
      [0.18, 1.1],
      [-0.62, -0.12],
      [-0.06, -0.12],
      [-0.3, -1.1],
      [0.62, 0.24],
      [0.06, 0.24],
      [0.42, 1.1],
    ].map(([x, y]) => new Vector2(x, y)),
  )
  return new Mesh(
    new ExtrudeGeometry(s, { depth: 0.3, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 3 }).translate(
      0,
      0,
      -0.15,
    ),
    glow('#ffcf2e', '#ff8a00', 0.45),
  )
}
const drop = (r: number, at: [number, number, number]) => {
  const g = new LatheGeometry(
    Array.from({ length: 22 }, (_, i) => {
      const a = (i / 21) * Math.PI
      return new Vector2(
        Math.sin(a) *
          (1 - 0.42 * (1 - Math.cos(a)) * 0.5) *
          (a > 2 ? Math.max(0, (Math.PI - a) / 1.14) ** 0.55 * 1.02 : 1),
        -Math.cos(a) * (a > 1.57 ? 1.65 : 1),
      )
    }),
    36,
  )
  g.computeVertexNormals()
  const m = new Mesh(g.scale(r, r, r), glow('#27e0c8', '#0bb6d6', 0.35))
  m.position.set(...at)
  return m
}
/** A curl of swarf, blue where it got hot. */
const curl = (turns: number, r: number, at: [number, number, number], turn: [number, number, number]) => {
  const pts = Array.from({ length: 90 }, (_, i) => {
    const a = (i / 89) * turns * Math.PI * 2
    const k = r * (0.72 + 0.28 * (i / 89))
    return new Vector3(Math.cos(a) * k, (i / 89 - 0.5) * turns * 0.42, Math.sin(a) * k)
  })
  const g = new TubeGeometry(new CatmullRomCurve3(pts), 200, 0.13, 8)
  const ramp = ['#ffd15c', '#ff8a3d', '#a24bd8', '#3f8cff', '#8fd8ff'].map((c) => new Color(c))
  const c = new Color()
  return lump(
    g,
    (p) => {
      const t = MathUtils.clamp(p.y / (turns * 0.42) + 0.5, 0, 0.999) * 4
      const i = Math.floor(t)
      return c
        .copy(ramp[i]!)
        .lerp(ramp[i + 1]!, t - i)
        .clone()
    },
    at,
    turn,
  )
}

/** What is in the box, for its picture. The first three are what lies on the road. */
export const THINGS: Record<ItemId, () => Group | Promise<Group>> = {
  banana: async () => of(turned(new Mesh(await loadBanana(), bananaSkin()), 1.1, 0.5, 0.5)),
  nut: () =>
    of(
      turned(
        new Mesh(
          hexNut(0.75, 0.4, 0.55),
          new MeshStandardMaterial({
            color: '#ff3b5c',
            emissive: '#ff1238',
            emissiveIntensity: 0.25,
            metalness: 0.6,
            roughness: 0.22,
          }),
        ),
        -0.5,
        -0.25,
        0.2,
      ),
    ),
  coolant: () => of(drop(1, [0, 0, 0]), drop(0.42, [1.25, -0.5, 0.2]), drop(0.3, [-1.05, 0.9, 0])),
  feed: () => of(turned(bolt(), 0.1, -0.3, -0.12)),
  feed3: () => {
    const g = new Group()
    ;[-1, 0, 1].forEach((i) => {
      const b = turned(bolt(), 0.1, -0.3, -0.12 - i * 0.2)
      b.position.set(i * 0.82, i !== 0 ? -0.12 : 0.12, i !== 0 ? -0.4 : 0.3)
      b.scale.setScalar(i !== 0 ? 0.86 : 1)
      g.add(b)
    })
    return g
  },
  chips: () =>
    of(
      new Mesh(
        weld([
          curl(3.4, 0.62, [0, 0, 0], [0.3, 0, -0.9]),
          curl(2, 0.4, [0.75, -0.75, 0.3], [0.2, 0.4, 0.5]),
          curl(1.8, 0.36, [-0.8, 0.75, 0], [0.4, 0, 0.3]),
        ]),
        metal,
      ),
    ),
  coating: () => {
    const g = of(
      new Mesh(
        fluted(4, 1.9, 2.6, 0.3, (y) => (y < 0.05 ? 0.9 : 1))
          .scale(0.52, 1, 0.52)
          .translate(0, -0.5, 0),
        goldMaterial,
      ),
      new Mesh(new CylinderGeometry(0.52, 0.52, 1.1, 40).translate(0, 1, 0), goldMaterial),
    )
    return turned(g, 0.2, 0, -0.7)
  },
  estop: () =>
    of(
      new Mesh(
        weld([
          lump(new RoundedBoxGeometry(2, 0.7, 2, 4, 0.18), '#ffc91f', [0, -0.5, 0]),
          lump(new CylinderGeometry(0.62, 0.68, 0.24, 40), '#20242f', [0, -0.08, 0]),
        ]),
        paint,
      ),
      new Mesh(
        weld([
          lump(new CylinderGeometry(0.42, 0.42, 0.3, 32), '#c40f2b', [0, 0.1, 0]),
          lump(
            new SphereGeometry(0.86, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2),
            '#ff2140',
            [0, 0.26, 0],
            [0, 0, 0],
            [1, 0.52, 1],
          ),
          lump(new TorusGeometry(0.8, 0.07, 12, 48), '#ff2140', [0, 0.27, 0], [Math.PI / 2, 0, 0]),
        ]),
        paint,
      ),
    ),
}
