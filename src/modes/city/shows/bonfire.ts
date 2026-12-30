import { CylinderGeometry, type Group, IcosahedronGeometry, Quaternion, Vector3 } from 'three'
import { paint } from '../render/kit'
import { merge } from '../render/models'
import { fire } from './fire'
import type { Event } from './here'
import { near } from './near'

/** A log from one end to the other. */
const log = (a: Vector3, b: Vector3, r: number, color: string) => {
  const d = b.clone().sub(a)
  const g = new CylinderGeometry(r * 0.92, r, d.length(), 9)
    .applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.clone().normalize()))
    .translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  return paint(g, color)
}
const BARK = ['#5a4030', '#6b4a35', '#4a3528', '#75563e']

/** Pallets and offcuts, a circle of people, and the one who brought a guitar. */
export const bonfire: Event = {
  id: 'bonfire',
  label: 'Bonfire',
  icon: 'campfire',
  tone: '#ff9a4d',
  hours: [19.5, 3],
  at: 21.5,
  weight: 1,
  room: 1.7,
  *open(h, group: Group) {
    const [q] = h.clearings(1.7, 1, 0, true)
    if (!q) {
      return null
    }
    const free = h.hold(q)
    // Everything stands on the ground where it is, which may slope.
    const gr = (x: number, y: number) => h.ground(x, y) ?? q.z
    const V = (x: number, y: number, z: number) => new Vector3(q.x + x, q.y + y, gr(q.x + x, q.y + y) + z)
    const g0 = gr(q.x, q.y)
    const logs = Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * 6.283
      const r = 0.42 + (i % 3) * 0.05
      return log(
        V(Math.cos(a) * r, Math.sin(a) * r, 0),
        V(-Math.cos(a) * 0.06, -Math.sin(a) * 0.06, 0.78 + (i % 4) * 0.06),
        0.045,
        BARK[i % 4]!,
      )
    })
    const stones = Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * 6.283
      return paint(
        new CylinderGeometry(0.05, 0.075, 0.08, 6)
          .rotateX(Math.PI / 2)
          .rotateZ(i)
          .translate(
            q.x + Math.cos(a) * 0.62,
            q.y + Math.sin(a) * 0.62,
            gr(q.x + Math.cos(a) * 0.62, q.y + Math.sin(a) * 0.62) + 0.03,
          ),
        i % 2 !== 0 ? '#8b8782' : '#77736f',
      )
    })
    const seats = Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * 6.283 + 0.3
      const [c, s] = [Math.cos(a), Math.sin(a)]
      return log(
        V(c * 1.2 - s * 0.36, s * 1.2 + c * 0.36, 0.06),
        V(c * 1.2 + s * 0.36, s * 1.2 - c * 0.36, 0.06),
        0.075,
        BARK[(i + 1) % 4]!,
      )
    })
    // A bed of coals under the pile.
    const coals = Array.from({ length: 12 }, (_, i) => {
      const a = i * 2.4
      const r = 0.1 + (i % 4) * 0.07
      return paint(
        new IcosahedronGeometry(0.08 + (i % 3) * 0.02, 0)
          .scale(1, 1, 0.55)
          .rotateZ(i)
          .translate(q.x + Math.cos(a) * r, q.y + Math.sin(a) * r, g0 + 0.05),
        i % 2 !== 0 ? '#c4400c' : '#8f2606',
        1.6,
      )
    })
    group.add(h.thing(merge([...logs, ...stones, ...seats, ...coals])))
    yield
    const home = h.gather(
      Array.from({ length: 16 }, (_, i) => {
        const sits = i < 9
        const a = sits ? (Math.floor(i / 1.5) / 6) * 6.283 + 0.3 + ((i % 3) - 1) * 0.12 : h.rng.next() * 6.283
        const r = sits ? 1.26 : 1.62 + h.rng.next() * 0.3
        return {
          x: q.x + Math.cos(a) * r,
          y: q.y + Math.sin(a) * r,
          z: gr(q.x + Math.cos(a) * r, q.y + Math.sin(a) * r) + (sits ? 0.135 : 0),
          h: a + Math.PI,
          does: sits ? ('sit' as const) : (['cheer', 'talk', 'stand', 'wave'] as const)[i % 4]!,
        }
      }),
    )
    const flames = [
      fire(h, q.x, q.y, g0 + 0.25, 1.7),
      fire(h, q.x + 0.12, q.y - 0.08, g0 + 0.2, 1.25),
      fire(h, q.x - 0.1, q.y + 0.1, g0 + 0.2, 1.05),
      fire(h, q.x, q.y, g0 + 0.12, 0.7),
    ]
    for (const f of flames) {
      group.add(f.mesh)
      yield* h.ready(f.mesh)
    }
    h.say('Bonfire tonight. Bring your own scrap, no magnesium')
    let t = 0
    const at = new Vector3(q.x, q.y, g0 + 0.5)
    return {
      see: { target: at, distance: 4.6, up: 0.38 },
      update(dt, time, eye) {
        t += dt
        const on = Math.min(1, t / 4, (110 - t) / 12)
        if (dt > 0 && on > 0) {
          h.motes.burst('ember', q.x, q.y, g0 + 0.9, dt * 9 * on, { v: [0, 0, 1.2] })
          h.motes.burst('chimney', q.x, q.y, g0 + 1.5, dt * 2.5 * on, { v: [0, 0, 0.8] })
        }
        flames.forEach((f, i) => f.tick(time, on * (0.9 + 0.1 * Math.sin(time * 3 + i * 2)), eye))
        // It never burns the same for two moments, but it does not blink either.
        const k = 0.84 + 0.1 * Math.sin(time * 9.1) + 0.06 * Math.sin(time * 23.7 + 1)
        h.lamp(q.x, q.y, g0 + 1, '#ff9a48', 1.5 * k * on * (0.15 + 0.85 * h.night), 9)
        return t < 110
      },
      pick: (ray, wall) =>
        near(ray, wall, at, 0.8, {
          icon: 'campfire',
          tone: 'orange',
          title: 'Bonfire',
          sub: 'Pallets, offcuts, one old drawing board',
          text: 'Someone threw in the revision history. It burned for an hour.',
        }),
      end: () => {
        home()
        free()
        for (const f of flames) {
          f.dispose()
        }
      },
    }
  },
}
