// Small pictures for the shop and the radio: upgrades, items, goods and the people on the radio.
import {
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  type MeshStandardMaterialParameters,
  type Object3D,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Look } from './look'
import { drillGeometry, goodShapes, person } from './models'
import { GOODS, type ItemKey, type UpKey } from './rules'
import type { Who } from './words'

// The models of the game under the light of a studio: down here they are lit by the lamps of the tunnel.
const lit = (o: MeshStandardMaterialParameters) => new MeshStandardMaterial(o)
const studio = { lit: (o: MeshStandardMaterialParameters) => lit({ ...o, envMapIntensity: 0.45 }) } as unknown as Look
const steel = () => lit({ color: '#cdd6e0', roughness: 0.24, metalness: 0.9 })
const red = () => lit({ color: '#e23a30', roughness: 0.32, metalness: 0.1 })
const dark = () => lit({ color: '#39404d', roughness: 0.5, metalness: 0.3 })
const yellow = () => lit({ color: '#ffb612', roughness: 0.32, metalness: 0.1 })
const shine = (color: string, k = 1) => lit({ color, emissive: color, emissiveIntensity: k, roughness: 0.3 })
const box = (x: number, y: number, z: number, r = 0.03) => new RoundedBoxGeometry(x, y, z, 3, r)
const cyl = (a: number, h: number, b = a, n = 40) => new CylinderGeometry(a, b, h, n)
type At = [number, number, number]
const m = (
  g: ConstructorParameters<typeof Mesh>[0],
  k: MeshStandardMaterial,
  at: At = [0, 0, 0],
  turn: At = [0, 0, 0],
) => {
  const o = new Mesh(g, k)
  o.position.set(...at)
  o.rotation.set(...turn)
  return o
}
const of = (list: Array<Object3D>, turn: At = [0, 0, 0]) => {
  const g = new Group().add(...list)
  g.rotation.set(...turn)
  return g
}
const lump = (color: string, r: number, at: At) =>
  m(new SphereGeometry(r, 7, 5), lit({ color, roughness: 0.3, metalness: 0.7, flatShading: true }), at)

/** Somebody from the waist up. */
const bust = (o: Parameters<typeof person>[1]) => () => {
  const { root } = person(studio, o)
  const g = new Group().add(root)
  // The picture is measured by the head: the rest may be cut off.
  root.traverse((x) => {
    x.userData.loose = true
  })
  const frame = m(box(0.26, 0.28, 0.2), lit({ transparent: true, opacity: 0, depthWrite: false }), [0, 0.52, 0])
  g.add(frame)
  // Looking up at whoever takes the picture: the brim would hide the eyes.
  g.rotation.set(-0.42, -0.3, 0, 'YXZ')
  return g
}

export type Picture = UpKey | ItemKey | Exclude<Who, '???'> | `good${number}`
export const PICTURES: Record<Picture, () => Object3D> = {
  drill: () =>
    of(
      [
        m(drillGeometry(0.2, 1.1, 1.7), lit({ color: '#e0b04a', roughness: 0.22, metalness: 0.95 })),
        m(cyl(0.24, 0.3), dark(), [-0.1, 0, 0], [0, 0, Math.PI / 2]),
        m(cyl(0.15, 0.4), steel(), [-0.4, 0, 0], [0, 0, Math.PI / 2]),
      ],
      [0, 0.4, -0.8],
    ),
  tank: () =>
    of(
      [
        m(cyl(0.4, 1.1), red()),
        ...[-0.42, -0.14, 0.14, 0.42].map((y) =>
          m(new TorusGeometry(0.4, 0.03, 10, 40), red(), [0, y, 0], [Math.PI / 2, 0, 0]),
        ),
        m(cyl(0.35, 0.04), dark(), [0, 0.55, 0]),
        m(cyl(0.09, 0.1), yellow(), [0.16, 0.6, 0.06]),
      ],
      [0, 0.3, 0.12],
    ),
  hold: () =>
    of([
      m(box(1.3, 0.06, 0.9), dark(), [0, -0.3, 0]),
      ...[-1, 1].flatMap((s) => [
        m(box(1.3, 0.6, 0.07), dark(), [0, 0, s * 0.45]),
        m(box(0.07, 0.6, 0.9), dark(), [s * 0.65, 0, 0]),
        m(box(1.4, 0.09, 0.13), yellow(), [0, 0.32, s * 0.45]),
        m(box(0.13, 0.09, 1), yellow(), [s * 0.65, 0.32, 0]),
      ]),
      lump('#e8794a', 0.27, [-0.34, 0.3, 0.12]),
      lump('#dfe7ef', 0.3, [0.05, 0.36, -0.12]),
      lump('#ffc845', 0.26, [0.38, 0.3, 0.14]),
      lump('#6ff0ff', 0.19, [0.02, 0.42, 0.24]),
    ]),
  jets: () =>
    of(
      [
        m(cyl(0.22, 0.42), dark(), [0, 0.5, 0]),
        m(
          new LatheGeometry(
            [
              [0.2, 0.32],
              [0.17, 0.2],
              [0.24, 0.02],
              [0.36, -0.16],
              [0.33, -0.16],
              [0.2, 0.02],
            ].map(([x, y]) => new Vector2(x, y)),
            40,
          ),
          steel(),
        ),
        m(new TorusGeometry(0.21, 0.04, 10, 40), yellow(), [0, 0.32, 0], [Math.PI / 2, 0, 0]),
        m(new SphereGeometry(0.27, 24, 18).scale(1, 2.1, 1), shine('#ff8a1f', 0.8), [0, -0.52, 0]),
        m(new SphereGeometry(0.17, 24, 18).scale(1, 2, 1), shine('#ffe27a', 1), [0, -0.42, 0.16]),
      ],
      [0, 0, -0.5],
    ),
  armour: () => {
    const s = new Shape()
    s.moveTo(0, 0.75)
    s.quadraticCurveTo(0.35, 0.55, 0.62, 0.55)
    s.quadraticCurveTo(0.68, -0.3, 0, -0.75)
    s.quadraticCurveTo(-0.68, -0.3, -0.62, 0.55)
    s.quadraticCurveTo(-0.35, 0.55, 0, 0.75)
    const plate = (k: number, d: number) =>
      new ExtrudeGeometry(s, {
        depth: d,
        bevelSize: 0.04,
        bevelThickness: 0.04,
        bevelSegments: 3,
        curveSegments: 20,
      }).scale(k, k, 1)
    return of(
      [
        m(plate(1, 0.14), yellow()),
        m(plate(0.8, 0.12), steel(), [0, 0, 0.12]),
        ...(
          [
            [-0.36, 0.34],
            [0.36, 0.34],
            [0, -0.42],
          ] as const
        ).map(([x, y]) => m(new SphereGeometry(0.06, 14, 10), dark(), [x, y, 0.3])),
      ],
      [0, 0.15, 0],
    )
  },
  lights: () =>
    of(
      [
        m(cyl(0.5, 0.5, 0.26), dark(), [0, 0, -0.1], [Math.PI / 2, 0, 0]),
        m(new TorusGeometry(0.5, 0.06, 12, 48), yellow(), [0, 0, 0.15]),
        m(cyl(0.45, 0.04), shine('#fff0b8', 1.1), [0, 0, 0.15], [Math.PI / 2, 0, 0]),
        m(box(0.12, 0.4, 0.12), dark(), [0, -0.62, -0.1]),
        m(box(0.5, 0.1, 0.3), dark(), [0, -0.82, -0.1]),
      ],
      [-0.1, 0.35, 0],
    ),
  can: () =>
    of(
      [
        m(box(0.9, 1.05, 0.42, 0.09), red()),
        m(box(0.62, 0.07, 0.46, 0.03), lit({ color: '#b52a22', roughness: 0.4 }), [0, -0.06, 0], [0, 0, 0.85]),
        m(box(0.62, 0.07, 0.46, 0.03), lit({ color: '#b52a22', roughness: 0.4 }), [0, -0.06, 0], [0, 0, -0.85]),
        m(box(0.42, 0.07, 0.09), red(), [-0.08, 0.68, 0]),
        m(box(0.07, 0.2, 0.09), red(), [-0.26, 0.6, 0]),
        m(box(0.07, 0.2, 0.09), red(), [0.1, 0.6, 0]),
        m(cyl(0.1, 0.22), yellow(), [0.34, 0.6, 0], [0, 0, -0.5]),
      ],
      [0, 0.35, 0],
    ),
  charge: () =>
    of(
      [
        ...(
          [
            [-0.24, 0],
            [0.24, 0],
            [0, 0.3],
          ] as const
        ).flatMap(([x, z]) => [
          m(cyl(0.22, 1.2), red(), [x, 0, z]),
          m(cyl(0.2, 0.03), lit({ color: '#ffd9a8', roughness: 0.8 }), [x, 0.61, z]),
        ]),
        m(box(0.98, 0.18, 0.8, 0.08), dark(), [0, 0, 0.1]),
        m(box(0.42, 0.34, 0.1), lit({ color: '#20242c', roughness: 0.4 }), [0, 0, 0.54]),
        m(box(0.32, 0.16, 0.04), shine('#ff5a3c', 1), [0, 0.04, 0.6]),
        m(new TorusGeometry(0.2, 0.025, 8, 24, 2.6), lit({ color: '#f5f1e4' }), [0.16, 0.66, 0.3]),
        m(new SphereGeometry(0.07, 12, 10), shine('#ffd34d', 1.2), [-0.02, 0.78, 0.3]),
      ],
      [0, 0.3, -0.18],
    ),
  g28: () => {
    const roof = new Shape([new Vector2(-0.8, 0), new Vector2(0, 0.56), new Vector2(0.8, 0)])
    return of([
      m(box(1.2, 0.8, 0.9), lit({ color: '#3f86c8', roughness: 0.5 }), [0, -0.2, 0]),
      m(
        new ExtrudeGeometry(roof, { depth: 1.05, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }).translate(
          0,
          0.18,
          -0.52,
        ),
        yellow(),
      ),
      m(box(0.36, 0.56, 0.06), dark(), [-0.22, -0.32, 0.45]),
      m(box(0.3, 0.28, 0.06), shine('#fff0b8', 0.9), [0.3, -0.12, 0.45]),
      m(box(1.7, 0.08, 1.4), dark(), [0, -0.62, 0]),
    ])
  },
  Deb: bust({ shirt: '#2f6fb3', hat: '#f2f2f2' }),
  Ron: bust({ shirt: '#b5532c', hat: '#ff8a4d' }),
  QA: bust({ shirt: '#f1f4fa', hat: '#8fb4ff' }),
  Sales: bust({ shirt: '#1f7a50', hat: '#6fe0a0' }),
  Gary: bust({ shirt: '#7a5a3a', hat: '#e8a020', beard: '#e9e6de' }),
  ...Object.fromEntries(
    GOODS.map((g, i) => [
      `good${i}`,
      () =>
        of(
          [
            m(
              goodShapes()[i],
              lit({ color: g.color, roughness: 0.24, metalness: i < 8 ? 0.75 : 0.2, flatShading: i === 9 }),
            ),
          ],
          [0.5, 0.5, 0],
        ),
    ]),
  ),
} as Record<Picture, () => Object3D>
