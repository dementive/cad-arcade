/* Turns a bridge kind and its span into a built bridge, and puts every bridge of the city in the scene. */
import { must } from '../../../core/must'
import { BufferGeometry, Group, InstancedMesh, Matrix4 } from 'three'
import type { Kit, Materials } from '../render/kit'
import type { Steps } from '../plan/pace'
import type { Shades } from '../render/shadows'
import { meshOf, Model, type V3 } from './model'
import type { Bridge, Foot, Kind, Move, Span, Works } from './span'

export interface Made {
  still: Model
  moving: Array<{ model: Model; moves: Array<Move> }>
  legs: Array<Foot>
  lights: Array<{ x: number; y: number; z: number; wide: number }>
  leaves: Array<[number, number, number, number, string]>
}

/** Draws one bridge, in its own measure. */
export const make = (kind: Kind, span: Span, at: Array<number>, z: (x: number) => number): Made => {
  const out: Made = { still: new Model(), moving: [], legs: [], lights: [], leaves: [] }
  const works: Works = {
    still: out.still,
    at,
    part: (...moves) => {
      const model = new Model()
      out.moving.push({ model, moves })
      return model
    },
    light: (x, y, h, wide = 1.4) => out.lights.push({ x, y, z: h, wide }),
    leaf: (x, y, h, r, color = '#5f8a44') =>
      out.leaves.push([x, y, z(Math.min(span.long, Math.max(0, x))) + h, r, color]),
    leg: (x, y, h, on, wide) => out.legs.push({ x, y, z: h, on, wide }),
  }
  kind.draw(works, span, z)
  out.still.trim(span.long)
  return out
}

/** Light on the ground and leaves, which the kit has a way with already. */
export const dress = (k: Kit, made: Made, x: number, y: number, z: number, angle: number) => {
  k.at(x, y, z, angle, 0.45)
  for (const q of made.lights) {
    k.put('pool', q.x, q.y, q.z + 0.045, q.wide * 1.5, q.wide * 1.5, 1, '#ff9d45', [0.5, 0, 0, 0])
  }
  for (const [u, v, h, r, color] of made.leaves) {
    k.put('leaf', u, v, h - r * 0.5, r * 2, r * 2, r * 1.5, color)
  }
}

const m_ = new Matrix4()
const r_ = new Matrix4()
/** Where a part is when it has moved as far as `t`, 0 to 1. */
export const moved = (place: Matrix4, { how, at, far, round }: Move, t: number, out: Matrix4) => {
  const a = far * t
  if (how === 'tip') {
    r_.makeRotationY(a)
  } else if (how === 'turn') {
    r_.makeRotationZ(a)
  } else if (how === 'slide') {
    r_.makeTranslation(a, 0, 0)
  }
  // A bar is drawn as it lies across the way. It is up until somebody has to wait.
  else {
    r_.makeRotationX(how === 'gate' ? far - a : a)
  }
  out.copy(place).multiply(m_.makeTranslation(...at))
  if (round !== undefined && round !== 0) {
    out.multiply(m_.makeRotationZ(round))
  }
  out.multiply(r_)
  return how === 'sway' ? out.multiply(m_.makeTranslation(-at[0], -at[1], -at[2])) : out
}

/** Every bridge as something to look at. What stands still casts its shadow with the houses, what moves with the cars. */
export function* raise(
  bridges: Array<Bridge>,
  materials: Materials,
  shades: Shades | null,
): Steps<{ group: Group; moving: Array<Array<InstancedMesh>> }> {
  const group = new Group()
  group.name = 'bridges'
  const moving: Array<Array<InstancedMesh>> = []
  for (const b of bridges) {
    yield
    const base: V3 = [(b.a[0] + b.b[0]) / 2, (b.a[1] + b.b[1]) / 2, b.a[2] - Math.min(b.deep, 2)]
    if (b.still.corners !== 0) {
      const mesh = meshOf(b.still, materials, [b.place], base, b.kind)
      group.add(mesh)
      if (shades) {
        // The sun sees all of it, however far off you are.
        const whole = new BufferGeometry()
        for (const [name, a] of Object.entries(mesh.geometry.attributes)) {
          whole.setAttribute(name, a)
        }
        const twin = new InstancedMesh(whole, materials.cast, 1)
        twin.instanceMatrix = mesh.instanceMatrix
        shades.add(
          twin,
          must(mesh.boundingSphere, 'boundingSphere').center.clone(),
          must(mesh.boundingSphere, 'boundingSphere').radius,
          2,
        )
      }
    }
    moving.push(
      b.moving.map(({ model, moves }) => {
        const mesh = meshOf(
          model,
          materials,
          moves.map((q) => moved(b.place, q, 0, new Matrix4())),
          base,
          b.kind,
        )
        mesh.castShadow = true
        group.add(mesh)
        return mesh
      }),
    )
  }
  return { group, moving }
}
