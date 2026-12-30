import { type BufferGeometry, Group } from 'three'
import {
  at,
  ball,
  bed,
  bench,
  blk,
  cyl,
  ease,
  fuse,
  lantern,
  lathe,
  lectern,
  lit,
  mesh,
  people,
  printed,
  pulled,
  ring,
  rod,
  round,
  settle,
  skin,
  stuff,
  type V3,
  floods,
} from './fix'
import type { Fixture } from './here'
import { near } from './near'

/*
 * The town clock: a dial indicator the size of a house, on a magnetic base and an articulated arm, its plunger on a steel ball. Front +y, the foot of the dais at z = 0.045.
 * The long needle is the hour, the small dial is the minutes, and once an hour the plunger dips.
 */
const STEEL = '#cfd5da'
const BLACK = '#1b1e22'
const BRASS = '#c99a3e'
const FLOOR = 0.06
const CX = 0.4
const CZ = 2.55
const R = 0.78

/** The dial: 60 ticks and 120 hairlines, twelve numerals, a little dial for the minutes, and some small print. */
const face = (c: CanvasRenderingContext2D, W: number) => {
  const m = W / 2
  c.fillStyle = '#f6f2e7'
  c.fillRect(0, 0, W, W)
  const g = c.createRadialGradient(m, m, m * 0.2, m, m, m)
  g.addColorStop(0, 'rgba(255,255,255,0)')
  g.addColorStop(1, 'rgba(120,100,60,.16)')
  c.fillStyle = g
  c.fillRect(0, 0, W, W)
  c.translate(m, m)
  c.strokeStyle = '#15171a'
  c.fillStyle = '#15171a'
  // 120 hairlines, 60 ticks, 12 bars
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2
    const big = i % 10 === 0
    const mid = i % 2 === 0
    c.lineWidth = big ? W * 0.009 : mid ? W * 0.0034 : W * 0.0016
    const [r0, r1] = [big ? 0.82 : mid ? 0.9 : 0.935, 0.965]
    c.beginPath()
    c.moveTo(Math.sin(a) * r0 * m, -Math.cos(a) * r0 * m)
    c.lineTo(Math.sin(a) * r1 * m, -Math.cos(a) * r1 * m)
    c.stroke()
  }
  c.lineWidth = W * 0.004
  c.beginPath()
  c.arc(0, 0, m * 0.972, 0, 6.3)
  c.stroke()
  c.font = `bold ${W * 0.1}px Helvetica, Arial, sans-serif`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (let i = 1; i <= 12; i++) {
    const a = (i / 12) * Math.PI * 2
    c.fillText(String(i), Math.sin(a) * m * 0.67, -Math.cos(a) * m * 0.67)
  }
  c.fillStyle = '#15171a'
  c.font = `bold ${W * 0.036}px Helvetica, Arial, sans-serif`
  c.fillText('TOOLPATH', 0, -m * 0.3)
  c.font = `${W * 0.024}px Helvetica, Arial, sans-serif`
  c.fillText('0.01 hr   SHOCKPROOF   JEWELLED', 0, -m * 0.225)
  c.font = `italic ${W * 0.022}px Georgia, serif`
  c.fillText('zeroed at midnight', 0, m * 0.2)
  // the minutes
  c.translate(0, m * 0.46)
  const s = m * 0.2
  c.fillStyle = '#ffffff'
  c.beginPath()
  c.arc(0, 0, s * 1.12, 0, 6.3)
  c.fill()
  c.strokeStyle = '#15171a'
  c.lineWidth = W * 0.0035
  c.beginPath()
  c.arc(0, 0, s * 1.12, 0, 6.3)
  c.stroke()
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2
    c.lineWidth = i % 5 === 0 ? W * 0.004 : W * 0.0014
    const r0 = i % 5 === 0 ? 0.78 : 0.9
    c.beginPath()
    c.moveTo(Math.sin(a) * r0 * s, -Math.cos(a) * r0 * s)
    c.lineTo(Math.sin(a) * s * 1.02, -Math.cos(a) * s * 1.02)
    c.stroke()
  }
  c.fillStyle = '#15171a'
  c.font = `bold ${W * 0.03}px Helvetica, Arial, sans-serif`
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    c.fillText(String(i * 10), Math.sin(a) * s * 0.56, -Math.cos(a) * s * 0.56)
  }
  c.font = `${W * 0.018}px Helvetica, Arial, sans-serif`
  c.fillText('MIN', 0, s * 0.3)
}

/** A pointer lying in the dial's plane, pointing up (+z), its pivot at the origin, `len` long with a tail. */
const hand = (len: number, tail: number, w: number, thick: number) => {
  const g = pulled(
    [
      [-w * 0.5, -tail],
      [w * 0.5, -tail],
      [w * 0.9, 0],
      [w * 0.3, len * 0.78],
      [0, len],
      [-w * 0.3, len * 0.78],
      [-w * 0.9, 0],
    ],
    thick,
    thick * 0.2,
  )
  return g.rotateX(Math.PI / 2)
}

export const indicator: Fixture = {
  id: 'indicator',
  label: 'Dial clock',
  *raise(h, group: Group) {
    const spot = yield* settle(h, group, 'indicator', 2.3)
    if (!spot) {
      return null
    }
    const u = h.u
    const main = stuff(u)
    const glass = stuff(u, { glass: true, opacity: 0.1 })
    const S: Array<BufferGeometry> = []
    const add = (g: BufferGeometry, color: string, metal = 0, rough = 0.55, glow = 0) => {
      S.push(skin(g, color, metal, rough, glow))
    }

    // ---- the ground: warm paving with the twelve hours inlaid in brass, a granite curb
    add(
      lathe(
        [
          [0, -0.95],
          [2.12, -0.95],
          [2.12, 0.045],
          [0, 0.045],
        ],
        72,
      ),
      '#dccaa6',
      0,
      0.9,
    )
    add(
      lathe(
        [
          [2.12, -0.95],
          [2.26, -0.95],
          [2.26, 0.085],
          [2.19, 0.1],
          [2.12, 0.1],
        ],
        72,
      ),
      '#8b8b87',
      0,
      0.7,
    )
    add(at(ring(1.9, 0.01, 90, 6), 0, 0, 0.046), BRASS, 0.9, 0.3)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      add(
        at(blk(0.04, i % 3 !== 0 ? 0.22 : 0.34, 0.006, 0.002), Math.sin(a) * 1.68, -Math.cos(a) * 1.68, 0.045, a),
        BRASS,
        0.9,
        0.3,
      )
    }
    // ---- the surface plate: polished black granite
    add(at(blk(1.96, 1.32, 0.3, 0.02, 0.03), 0, 0, FLOOR - 0.02), '#25282c', 0.35, 0.16)
    add(at(blk(1.98, 1.34, 0.012, 0.004, 0.03), 0, 0, FLOOR + 0.1), '#7e858b', 0.9, 0.3)
    const T = FLOOR + 0.28
    // the steel ball in its brass seat
    add(
      at(
        lathe(
          [
            [0.17, T - 0.02],
            [0.37, T - 0.02],
            [0.37, T + 0.035],
            [0.3, T + 0.07],
            [0.2, T + 0.07],
            [0.17, T + 0.04],
          ],
          40,
        ),
        CX,
        0,
        0,
      ),
      BRASS,
      0.9,
      0.3,
    )
    yield

    // ---- magnetic base: a ground steel foot, the black block, the on-off knob with its lever
    const [BX, BY] = [-0.64, -0.3]
    add(at(blk(0.74, 0.54, 0.07, 0.01, 0.02), BX, BY, T), STEEL, 1, 0.2)
    add(at(blk(0.64, 0.46, 0.24, 0.016, 0.03), BX, BY, T + 0.07), BLACK, 0.3, 0.5)
    add(at(blk(0.4, 0.012, 0.1, 0.003), BX, BY + 0.235, T + 0.13), BRASS, 0.9, 0.3)
    add(at(cyl(0.1, 0.1, 0.045, 24), BX + 0.14, BY + 0.05, T + 0.31), STEEL, 1, 0.15)
    add(at(blk(0.28, 0.05, 0.035, 0.008, 0.02), BX + 0.14, BY + 0.05, T + 0.355, 0.5), '#d8372a', 0, 0.4)
    const BT = T + 0.31
    // ---- post, collar, two ball joints, arm, the clamp and the lug into the case
    add(at(cyl(0.075, 0.075, 1.35, 24), BX, BY, BT), STEEL, 1, 0.16)
    add(at(cyl(0.1, 0.1, 0.09, 24), BX, BY, BT + 0.55), BRASS, 0.9, 0.28)
    const A: V3 = [BX, BY, 1.98]
    const Bj: V3 = [-0.12, BY - 0.04, 2.32]
    const Cj: V3 = [CX, BY - 0.07, 2.32]
    add(at(ball(0.14, 20), ...A), STEEL, 1, 0.15)
    add(rod(A, Bj, 0.058, 16), STEEL, 1, 0.16)
    add(at(ball(0.12, 20), ...Bj), STEEL, 1, 0.15)
    add(rod(Bj, Cj, 0.056, 16), STEEL, 1, 0.16)
    add(at(blk(0.24, 0.24, 0.24, 0.02, 0.02), Cj[0], Cj[1], Cj[2] - 0.12), BLACK, 0.3, 0.45)
    add(at(cyl(0.07, 0.07, 0.1, 18), Cj[0], Cj[1], Cj[2] + 0.12), STEEL, 1, 0.3)
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      add(
        at(blk(0.012, 0.012, 0.1, 0), Cj[0] + Math.cos(a) * 0.07, Cj[1] + Math.sin(a) * 0.07, Cj[2] + 0.12),
        '#9aa2a9',
        1,
        0.3,
      )
    }
    add(rod([Cj[0], Cj[1], Cj[2]], [CX, -0.14, Cj[2]], 0.05, 14), STEEL, 1, 0.2)
    // ---- the case: satin steel body, polished bezel with a knurled edge, the locking knob
    const turn = (g: BufferGeometry) => at(g, CX, 0, CZ, 0, -Math.PI / 2)
    S.push(
      skin(
        turn(
          lathe(
            [
              [0, -0.18],
              [0.78, -0.18],
              [0.84, -0.14],
              [0.84, 0.11],
              [0.8, 0.12],
            ],
            64,
          ),
        ),
        '#b4bbc1',
        0.9,
        0.34,
      ),
    )
    S.push(
      skin(
        turn(
          lathe(
            [
              [0.77, 0.1],
              [0.77, 0.14],
            ],
            64,
          ),
        ),
        '#0d0f11',
        0,
        0.9,
      ),
    )
    S.push(
      skin(
        turn(
          lathe(
            [
              [0.8, 0.1],
              [0.9, 0.11],
              [0.9, 0.2],
              [0.88, 0.235],
              [0.8, 0.235],
              [0.78, 0.21],
              [0.78, 0.15],
            ],
            64,
          ),
        ),
        '#e3e8ec',
        1,
        0.14,
      ),
    )
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2
      S.push(
        skin(
          rod(
            [CX + Math.cos(a) * 0.905, 0.11, CZ + Math.sin(a) * 0.905],
            [CX + Math.cos(a) * 0.905, 0.2, CZ + Math.sin(a) * 0.905],
            0.012,
            5,
          ).clone(),
          '#aab2b8',
          1,
          0.3,
        ),
      )
    }
    add(at(cyl(0.06, 0.06, 0.12, 16), CX, 0.04, CZ + 0.88), STEEL, 1, 0.25)
    add(at(cyl(0.075, 0.075, 0.03, 16), CX, 0.04, CZ + 0.98), '#aab2b8', 1, 0.3)
    // stem, collar and bushing under it
    add(
      at(
        lathe(
          [
            [0.07, 1.37],
            [0.085, 1.4],
            [0.085, 1.46],
            [0.1, 1.5],
            [0.1, 1.71],
          ],
          24,
        ),
        CX,
        0,
        0,
      ),
      '#b4bbc1',
      0.9,
      0.3,
    )
    add(at(ring(0.1, 0.014, 24, 6), CX, 0, 1.52), BRASS, 0.9, 0.3)
    // ---- the dial: a printed face under a thin crystal, lit from inside at night
    const dial = printed(u, 2 * R, 2 * R, 1024, (c, W) => face(c, W), 0.75)
    dial.mesh.geometry.dispose()
    dial.mesh.geometry = lit(round(R, 96), '#ffffff', 0, 0.5, 0.75)
    dial.mesh.position.set(CX, 0.14, CZ)
    dial.mesh.castShadow = false
    group.add(dial.mesh)
    mesh(
      skin(
        turn(
          lathe(
            [
              [0, 0.222],
              [0.45, 0.218],
              [0.78, 0.205],
            ],
            48,
          ),
        ),
        '#dfeaf0',
        0,
        0.05,
      ),
      glass,
      group,
      false,
    )

    // ---- the hands: the hour on the long one, the minutes on the small, both on brass hubs
    const hourHand = new Group()
    hourHand.position.set(CX, 0.185, CZ)
    mesh(
      fuse([
        skin(hand(0.7, 0.2, 0.05, 0.012), BLACK, 0.5, 0.35),
        skin(ball(0.032, 10).translate(0, 0, -0.2), BLACK, 0.5, 0.35),
        skin(ball(0.06, 16).scale(1, 0.5, 1), BRASS, 1, 0.2),
      ]),
      main,
      hourHand,
    )
    group.add(hourHand)
    const minHand = new Group()
    minHand.position.set(CX, 0.165, CZ - 0.46 * R)
    mesh(
      fuse([
        skin(hand(0.145, 0.05, 0.022, 0.008), '#c9321f', 0.3, 0.4),
        skin(ball(0.022, 10).scale(1, 0.5, 1), BRASS, 1, 0.2),
      ]),
      main,
      minHand,
    )
    group.add(minHand)

    // ---- the plunger on its steel ball: both go down together a little, once an hour
    const dip = new Group()
    mesh(
      fuse([
        skin(at(cyl(0.042, 0.042, 0.56, 16), CX, 0, 0.95), '#e6ebef', 1, 0.12),
        skin(at(ball(0.07, 16), CX, 0, 0.97), '#e6ebef', 1, 0.12),
        skin(at(cyl(0.065, 0.065, 0.02, 14), CX, 0, 1.38), BRASS, 0.9, 0.3),
      ]),
      main,
      dip,
    )
    mesh(skin(at(ball(0.3, 40), CX, 0, T + 0.3), '#e9eef1', 1, 0.08), main, dip)
    group.add(dip)
    yield

    // ---- the square: bench, plaque, flower beds, a lantern, uplights in the paving
    for (const g of bench(1.2)) {
      S.push(at(g, CX, 1.98, 0.045, 0))
    }
    const LP: V3 = [1.62, 0.9, 0]
    for (const g of lantern(1.3)) {
      S.push(at(g, LP[0], LP[1], 0.05))
    }
    for (const [x, y] of [
      [-1.45, 1.5],
      [1.68, 1.72],
    ] satisfies Array<[number, number]>) {
      for (const g of bed(h, x, y, 0.38)) {
        S.push(g)
      }
    }
    const plaque = lectern(u, [
      ['DIAL INDICATOR', 54, 'bold'],
      ['Municipal Time Standard', 36, 'italic'],
      ['Accurate to one hour', 30],
      ['Plunger dips hourly. Do not tap.', 26],
    ])
    for (const g of plaque.place(-0.72, 1.5, 0.045, 0.25)) {
      S.push(g)
    }
    group.add(plaque.node)
    for (const x of [-0.8, 0.8]) {
      add(at(cyl(0.07, 0.07, 0.012, 16), x, 0.86, FLOOR + 0.02), '#ffe2b0', 0, 0.3, 1.6)
    }
    for (const g of floods(
      [
        [1.2, 0.9],
        [-1.2, 0.9],
        [1.2, -0.9],
        [-1.2, -0.9],
      ],
      0.045,
    )) {
      S.push(g)
    }
    mesh(fuse(S), main, group)

    const home = people(h, spot, [
      { x: -0.12, y: 1.2, z: 0.045, to: [CX, 0], does: 'think', who: 'he' },
      { x: -1.2, y: 1.05, z: 0.045, to: [-0.9, 1.1], does: 'talk', who: 'she' },
      { x: -0.9, y: 1.12, z: 0.045, to: [-1.2, 1.05], does: 'talk', who: 'he' },
      { x: CX - 0.28, y: 1.98, z: 0.05, to: [CX - 0.28, 0], does: 'sit', who: 'she' },
      { x: CX + 0.3, y: 1.98, z: 0.05, to: [CX + 0.3, 0], does: 'sit' },
    ])

    // ---- every frame
    const flo = spot.at(0, 0, 0.35)
    const mid = spot.at(CX, 0, 2.0)
    const lamp = spot.at(LP[0], LP[1], 1.5)
    const low = spot.at(0, 0.9, 0.7)
    let last = Math.floor(h.hour)
    let tick = 9
    const clock = (hr: number, flick: number) => {
      hourHand.rotation.y = -(((hr % 12) / 12) * Math.PI * 2 + flick * 0.02)
      minHand.rotation.y = -((hr % 1) * Math.PI * 2)
    }
    clock(h.hour, 0)
    return {
      see: { target: mid.clone(), turn: spot.front, distance: 7.8, up: 0.3 },
      update(dt, _time, eye) {
        home.tick(h.hour)
        const far = eye.distanceTo(mid)
        if (far > 90) {
          return true
        }
        if (far < 60) {
          h.lamp(flo.x, flo.y, flo.z, '#ffbf70', 1.05 * h.night, 5.5 * spot.k)
        }
        const hr = h.hour
        if (Math.floor(hr) !== last) {
          last = Math.floor(hr)
          tick = 0
        }
        tick += dt
        // down in a third of a second, and back up in about a second
        const q = tick < 1.6 ? ease(tick / 0.3) * (1 - ease((tick - 0.5) / 1.1)) : 0
        dip.position.z = -0.05 * q
        clock(hr, q)
        if (far < 70) {
          const night = h.night
          h.lamp(lamp.x, lamp.y, lamp.z, '#ffd49a', 0.8 * night, 4 * spot.k)
          h.lamp(low.x, low.y, low.z, '#ffe2b0', 0.7 * night, 5 * spot.k)
        }
        return true
      },
      pick: (ray, wall) =>
        near(ray, wall, mid, 1.7 * spot.k, {
          icon: 'clock',
          tone: 'steel',
          title: 'Dial Indicator, Municipal',
          sub: 'Zeroed at midnight. Reads true to one hour',
          text: 'The long needle is the hour, the little dial is the minutes. The plunger rests on a steel ball and dips once an hour, which is as much measuring as the town needs.',
          live: () => {
            const t = h.hour
            return `${String(Math.floor(t)).padStart(2, '0')}:${String(Math.floor((t % 1) * 60)).padStart(2, '0')}`
          },
        }),
      end: () => {
        main.dispose()
        glass.dispose()
        dial.material.dispose()
        dial.map.dispose()
        plaque.sign.material.dispose()
        plaque.sign.map.dispose()
        home()
      },
    }
  },
}
