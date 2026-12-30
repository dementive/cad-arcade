/** The whale event: a humpback that crosses the sky over the town. Its body and skin are in whale-body.ts. */

import { must } from '../../../core/must'
import { floats, smooth } from './bits'
import type { Event, Here } from './here'
import { near } from './near'
import { rest, skin, glider, type Beat, bentAt, carry, U0 } from './whale-body'
import { type BufferGeometry, type Group, InstancedMesh, InstancedBufferAttribute, Vector3, Matrix4 } from 'three'

export const whale: Event = {
  id: 'whale',
  label: 'Sky whale',
  icon: 'fish',
  tone: 'sky',
  hours: [6, 20],
  at: 17.6,
  weight: 1,
  *open(h: Here, group: Group) {
    const { part } = h
    const L = 46 + h.rng.next() * 12
    const calfL = L / 3
    const built = yield* rest()
    yield
    // The same animal, of which only its own attribute differs.
    const calf = { geo: built.geo.clone() }
    yield
    // Its own material for each, since each is bent by its own spine. It casts no shadow: that would be the unbent one.
    const mesh = (g: BufferGeometry, size: number) => {
      const k = skin(h.u, size)
      const q = new InstancedMesh(g, k.m, 1)
      q.receiveShadow = true
      q.frustumCulled = false
      return { q, bend: k.bend }
    }
    const [{ q: adult, bend: bendA }, { q: young, bend: bendC }] = [mesh(built.geo, L), mesh(calf.geo, calfL)]
    const fades = [
      new InstancedBufferAttribute(new Float32Array([0.001]), 1),
      new InstancedBufferAttribute(new Float32Array([0.001]), 1),
    ]
    adult.geometry.setAttribute('aFade', fades[0]!)
    young.geometry.setAttribute('aFade', fades[1]!)
    // Gliders that ride its lift.
    const gl = h.many(glider(), 5)
    group.add(adult, young, gl)
    yield* h.ready(group)

    // The track: along the sunny side of the part, at rim height or a little above.
    const [cx, cy] = [part.center.x, part.center.y]
    const flip = -1
    const out = 29 + h.rng.next() * 6
    const along = new Vector3(1, 0, 0)
    const way = h.rng.next() < 0.5 ? 1 : -1
    const sideY = flip * (part.size.y / 2 + out)
    const travel = part.size.x / 2 + 30 + L * 0.6
    const base = new Vector3(cx, cy + sideY, part.max.z + 3 + h.rng.next() * 6)
    const T = 88
    const heading = new Vector3()
    const M = new Matrix4()
    const bx = new Vector3(),
      by = new Vector3(),
      bz = new Vector3()
    const Z = new Vector3(0, 0, 1)
    const beat: Beat = {
      amp: 0.3,
      wl: 1.15,
      omega: 6.2832 / 5.8,
      ph: 0,
      sway: 0.07,
      turn: 0.18 * flip * way,
      flap: 0.5,
    }
    const beatCalf: Beat = {
      amp: 0.42,
      wl: 1.0,
      omega: 6.2832 / 3.4,
      ph: 1.7,
      sway: 0.1,
      turn: 0.18 * flip * way,
      flap: 0.7,
    }
    let t = 0
    let blow = 24
    let free = 0
    const blowAt = new Vector3()
    // The camera comes to where it is when it has arrived, from the far side of it, so that the part is behind it.
    const see = new Vector3(base.x + ((14 / T) * 2 - 1) * travel * way, base.y, base.z)
    // Then it swims along with it.
    const spot = { p: see.clone(), dir: new Vector3(0, -flip, 0) }
    const beside = () => {
      if (t > T - 12) {
        return null
      }
      if (t > 0) {
        spot.p.copy(mum)
      }
      return spot
    }
    const sees = { target: see, distance: L * 1.45, up: 0.14, along: beside }
    h.say("Whale sighted at flight level 2. Air traffic control: 'He was here first'")
    const place = (mesh: InstancedMesh, p: Vector3, d: Vector3, roll: number, size: number) => {
      bx.copy(d).normalize()
      by.crossVectors(Z, bx).normalize()
      bz.crossVectors(bx, by)
      const [c, s] = [Math.cos(roll), Math.sin(roll)]
      const y2 = by.clone().multiplyScalar(c).addScaledVector(bz, s)
      const z2 = bz.clone().multiplyScalar(c).addScaledVector(by, -s)
      M.makeBasis(bx, y2, z2)
        .scale(new Vector3(size, size, size))
        .setPosition(p)
      mesh.setMatrixAt(0, M)
      mesh.instanceMatrix.needsUpdate = true
    }
    // Water runs off it for the first while, in thin streams from the belly, the flippers and the flukes.
    const runoff = (geo: BufferGeometry, q: InstancedMesh, size: number, bend: ReturnType<typeof skin>['bend']) => {
      const sk = must(floats(geo.getAttribute('aSkin')), 'aSkin')
      const pa = must(floats(geo.getAttribute('position')), 'position')
      const fa = must(floats(geo.getAttribute('aFin')), 'aFin')
      const pts: Array<number> = []
      for (let k = 0; k < 6000 && pts.length < 26; k++) {
        const v = Math.floor(h.rng.next() * (sk.length / 4))
        if (sk[v * 4 + 2]! < 2.5 && (sk[v * 4]! > 0.9 || sk[v * 4 + 2]! > 0.5)) {
          pts.push(v)
        }
      }
      const m = new Matrix4(),
        at = new Vector3()
      return (dt: number, rate: number) => {
        q.getMatrixAt(0, m)
        for (const v of pts) {
          bentAt(pa, v, fa[v]!, bend.spine.value, bend.fin.value, at).applyMatrix4(m)
          h.motes.burst('drops', at.x, at.y, at.z, dt * rate, { v: [0, 0, -1.5], size: size * 0.16, wide: 0.15 })
        }
      }
    }
    const drip = [runoff(built.geo, adult, L, bendA), runoff(calf.geo, young, calfL, bendC)]
    const mum = new Vector3(),
      kid = new Vector3(),
      dir2 = new Vector3(),
      gp = new Vector3(),
      spin = new Matrix4()
    return {
      see: sees,
      update(dt, _time, _eye) {
        t += dt
        const s = t / T
        // Along the track, steady; a slow wander in height and away from it.
        const px = (s * 2 - 1) * travel * way
        mum.set(base.x + px, base.y + 4 * Math.sin(t * 0.09) * flip, base.z + 3 * Math.sin(t * 0.13 + 1))
        // Where it points: along the track, a little in toward the part and up or down.
        heading.set(way * along.x, -flip * 0.05 + 0.03 * Math.cos(t * 0.11), (0.05 * Math.cos(t * 0.13 + 1) * 3) / 3)
        carry(bendA.spine.value, beat, t)
        bendA.fin.value.x = beat.flap
        bendA.fin.value.y = t * 0.55 + beat.ph
        place(adult, mum, heading, 0.12 * Math.sin(t * 0.21) - 0.06 * flip, L)
        // The calf swims under the mother's flank, a little behind the flipper.
        dir2.copy(heading)
        kid.set(mum.x - way * L * 0.2, mum.y - flip * L * 0.19, mum.z - L * 0.14 + Math.sin(t * 0.4) * 1.2)
        carry(bendC.spine.value, beatCalf, t)
        bendC.fin.value.x = beatCalf.flap
        bendC.fin.value.y = t * 0.55 + beatCalf.ph
        place(
          young,
          kid,
          dir2.set(heading.x, heading.y + 0.04 * Math.sin(t * 0.3), 0.05 * Math.sin(t * 0.5)),
          0.2 * Math.sin(t * 0.33),
          calfL,
        )
        // Out of the haze, back into it.
        const f = Math.min(smooth(0, 13, t), smooth(0, 13, T - t))
        fades[0]!.setX(0, f >= 0.985 ? 0 : Math.max(0.001, f))
        fades[0]!.needsUpdate = true
        const f2 = Math.min(smooth(1, 14, t), smooth(0, 13, T - t - 1))
        fades[1]!.setX(0, f2 >= 0.985 ? 0 : Math.max(0.001, f2))
        fades[1]!.needsUpdate = true
        if (dt > 0 && t > 3 && t < 30) {
          const w = Math.exp(-(t - 3) / 8) * smooth(3, 9, t)
          drip[0]!(dt, 6 * w)
          drip[1]!(dt, 5 * w * smooth(4, 10, t))
        }
        // Gliders weave about the head and back of it.
        for (let i = 0; i < 5; i++) {
          const a = t * (0.28 + i * 0.04) + i * 1.9
          const g = gp
          g.set(
            mum.x + way * L * (0.12 - 0.07 * i + 0.1 * Math.sin(a * 0.7)),
            mum.y - flip * L * (0.12 + 0.07 * Math.cos(a)) + 0,
            mum.z + L * (0.1 + 0.05 * Math.sin(a * 1.3 + i)),
          )
          const ahead = Math.cos(a * 0.7) * 0.07 * way
          M.makeBasis(
            bx.set(way, -flip * Math.sin(a) * 0.5, 0).normalize(),
            by.set(flip * Math.sin(a) * 0.5, way, 0).normalize(),
            bz.set(0, 0, 1),
          ).setPosition(g)
          M.multiply(spin.makeRotationX(Math.sin(a) * 0.4 + ahead))
          gl.setMatrixAt(i, M)
        }
        gl.instanceMatrix.needsUpdate = true
        // It blows now and then, high, in the sun.
        if (dt > 0 && t > blow && f > 0.9) {
          blow = t + 20 + Math.random() * 10
          free = 1.8
        }
        if (free > 0 && dt > 0) {
          free -= dt
          // Over the blowhole: a little behind the eyes, on top.
          blowAt.set(mum.x + way * L * (U0 - 0.2), mum.y, mum.z + L * 0.085)
          for (const k of [0, 1]) {
            h.motes.burst(
              'spray',
              blowAt.x + (Math.random() - 0.5) * 0.6,
              blowAt.y + (Math.random() - 0.5) * 0.6,
              blowAt.z + L * 0.02,
              dt * 22,
              { v: [way * 0.7, -flip * 0.2, 7.5 + k * 2.5], size: 5.5, wide: 1.3 },
            )
          }
          h.motes.burst('mist', blowAt.x, blowAt.y, blowAt.z + 2, dt * 4, {
            v: [way * 0.5, 0, 2.5],
            size: 2,
            wide: 1.2,
          })
        }
        // Cloud where it comes out and where it goes in.
        if (dt > 0) {
          const pad = (x: number, n: number) =>
            h.motes.burst(
              'trail',
              x + (Math.random() - 0.5) * L * 0.8,
              mum.y + (Math.random() - 0.5) * L * 0.6,
              mum.z + (Math.random() - 0.5) * L * 0.4,
              n,
              { size: 3.5 + Math.random() * 3, wide: 2.2, v: [0, 0, 0.3] },
            )
          const [x0, x1] = [base.x - travel * way + way * L * 0.4, base.x + travel * way - way * L * 0.4]
          if (t < 20) {
            pad(x0 + way * t * (travel / T) * 2, dt * 5 * (1 - t / 20))
          }
          if (T - t < 20) {
            pad(x1 - way * (T - t) * (travel / T) * 2, dt * 5 * (1 - (T - t) / 20))
          }
        }
        return t < T
      },
      pick: (ray, wall) =>
        near(ray, wall, mum, L * 0.3, {
          icon: 'fish',
          tone: 'sky',
          title: 'Humpback',
          sub: 'Megaptera aeronautica',
          text: 'Not on the manifest. Right of way anyway.',
        }),
      end: () => {
        built.geo.dispose()
        calf.geo.dispose()
      },
    }
  },
}
