import { type Group, InstancedMesh, type Material, Matrix4, Quaternion, Vector3 } from 'three'
import type { Look } from './look'
import { order } from './closet'
import { person } from './dress'
import { S } from './rig'
import { carved } from './still'

/* Whoever hangs on the walls of the part. They have been up there since Tuesday. */

const LOOKS: Array<Look> = [
  {
    sort: 'he',
    like: 1,
    skin: '#c98d63',
    hair: '#2a1d16',
    eyes: '#4a2c18',
    cut: 1,
    upper: 'tee',
    top: '#b04a3a',
    lower: 'trousers',
    legs: '#3a4250',
    feet: 'sneaker',
    shoes: '#d8c23a',
    hat: 'helmet',
    hatColor: '#e9e5da',
  },
  {
    sort: 'she',
    like: 0,
    skin: '#e8b890',
    hair: '#7a4a26',
    eyes: '#5f8a6a',
    cut: 9,
    upper: 'tank',
    top: '#2f7d86',
    lower: 'slim',
    legs: '#43404a',
    feet: 'sneaker',
    shoes: '#c8503a',
    hat: 'helmet',
    hatColor: '#e8a02c',
  },
  {
    sort: 'he',
    like: 3,
    skin: '#7c4c30',
    hair: '#1c1512',
    eyes: '#3a2214',
    cut: 1,
    upper: 'tee',
    top: '#c99a3a',
    lower: 'jeans',
    legs: '#4a5f7a',
    feet: 'sneaker',
    shoes: '#33383f',
    hat: 'helmet',
    hatColor: '#b8504a',
  },
]
const SIZE = 0.225
/** How far the chest is from the wall, in meters. */
const OFF = 0.27
const Z = new Vector3(0, 0, 1)

/** They turn up as soon as they are cut, which happens elsewhere. */
export const climbers = (
  list: Array<{ x: number; y: number; z: number; nx: number; ny: number }>,
  material: Material,
  group: Group,
) => {
  LOOKS.forEach((look, i) => {
    const mine = list.filter((_, k) => k % LOOKS.length === i)
    if (mine.length === 0) {
      return
    }
    order(person(look).shape, 2, 0.4, () => {
      const g = carved(look, SIZE, 'stand', {
        how: (rig, s) => {
          s[S.pelvis + 1] = 0.12
          s[S.head + 1] = -0.42
          s[S.up] = 0.35
          s[S.lid] = 0
          // One hand high, the other at the shoulder, one knee up.
          rig.plant(s, i % 2, OFF - 0.1, 0.17, 0.42, 0.5, 0.5, 0.2)
          rig.plant(s, 1 - (i % 2), OFF - 0.13, 0.12, 0.02, 0.55, 0.35, 0.25)
          rig.reach(s, i % 2, [OFF, (i % 2 !== 0 ? -1 : 1) * 0.24, 1.42], [-0.4, i % 2 !== 0 ? -1 : 1, -0.9])
          rig.reach(s, 1 - (i % 2), [OFF, (i % 2 !== 0 ? 1 : -1) * 0.16, 1.98], [-0.5, i % 2 !== 0 ? 1 : -1, -0.3])
          s[S.curl] = s[S.curl + 1] = 1
        },
      })
      const m = new InstancedMesh(g, material, mine.length)
      mine.forEach((p, k) =>
        m.setMatrixAt(
          k,
          new Matrix4().compose(
            new Vector3(p.x + p.nx * OFF * SIZE, p.y + p.ny * OFF * SIZE, p.z),
            new Quaternion().setFromAxisAngle(Z, Math.atan2(-p.ny, -p.nx)),
            new Vector3(1, 1, 1),
          ),
        ),
      )
      m.castShadow = m.receiveShadow = true
      m.computeBoundingSphere()
      group.add(m)
    })
  })
}
