import { type BufferGeometry, Group } from 'three'
import { standing } from '../people/still'
import {
  at,
  ball,
  bed,
  blk,
  canvas,
  cyl,
  figure,
  fuse,
  lantern,
  lathe,
  lectern,
  lit,
  mesh,
  people,
  pulled,
  rod,
  settle,
  skin,
  stuff,
  type V3,
  floods,
} from './fix'
import type { Fixture } from './here'
import { near } from './near'

/*
 * A giant micrometer lying on a stone plinth: its red lacquered frame stands over the gap like a gate, a man lies in the gap with his feet on the anvil, and the thimble
 * (with its fifty divisions) turns a little, as he breathes. The long wall in front of it is a bench. Front +y; the axis runs along x at z = 0.29.
 */
const RED = '#1d3f6b'
const STEEL = '#d8dde1'
const BLACK = '#1b1d1f'
const BRASS = '#c99a3e'
const ZA = 0.34
const PL = 0.155
const X0 = -0.35 // where the barrel starts, at the outer face of the right leg
const BL = 0.95
const THIM = 0.55
const TL = 0.8

/** The sleeve: a datum line along it, a tick for every millimetre above and every half below, a numeral every five. 0 is by the thimble. */
const sleeve = (c: CanvasRenderingContext2D, W: number, H: number) => {
  const g = c.createLinearGradient(0, 0, W, 0)
  g.addColorStop(0, '#aeb5bb')
  g.addColorStop(0.5, '#eef1f3')
  g.addColorStop(1, '#aeb5bb')
  c.fillStyle = g
  c.fillRect(0, 0, W, H)
  const x = (mm: number) => H * (1 - (THIM - mm * (0.9 / 25) - X0) / BL) // canvas y of mm
  c.strokeStyle = '#111'
  c.fillStyle = '#111'
  c.lineWidth = 4
  c.beginPath()
  c.moveTo(W / 2, 0)
  c.lineTo(W / 2, H)
  c.stroke()
  for (let i = 0; i <= 25; i++) {
    const y = x(i)
    c.lineWidth = i % 5 === 0 ? 4 : 2.5
    c.beginPath()
    c.moveTo(W / 2 - (i % 5 === 0 ? 54 : 36), y)
    c.lineTo(W / 2, y)
    c.stroke()
    if (i < 25) {
      const yh = x(i + 0.5)
      c.lineWidth = 2.5
      c.beginPath()
      c.moveTo(W / 2, yh)
      c.lineTo(W / 2 + 28, yh)
      c.stroke()
    }
    if (i % 5 === 0) {
      c.save()
      c.translate(W / 2 - 100, y)
      c.rotate(Math.PI / 2)
      c.font = 'bold 50px Helvetica, Arial, sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(String(i), 0, 0)
      c.restore()
    }
  }
  c.save()
  c.translate(W / 2 + 140, H * 0.5)
  c.rotate(Math.PI / 2)
  c.font = '38px Helvetica, Arial, sans-serif'
  c.textAlign = 'center'
  c.fillText('0-25 mm   0.01 mm', 0, 0)
  c.restore()
}
/** The thimble: fifty divisions round the bevelled edge, with 31 in front, and fine knurling on the rest. */
const thimble = (c: CanvasRenderingContext2D, W: number, H: number) => {
  c.fillStyle = '#b9c0c6'
  c.fillRect(0, 0, W, H)
  for (let i = 0; i < 150; i++) {
    c.fillStyle = i % 2 !== 0 ? '#d9dee2' : '#9aa2a9'
    c.fillRect((i / 150) * W, 0, W / 300, H * 0.84)
  }
  c.fillStyle = '#e5e9ec'
  c.fillRect(0, H * 0.84, W, H * 0.16)
  c.strokeStyle = '#111'
  c.fillStyle = '#111'
  for (let i = 0; i < 50; i++) {
    const u = (0.5 + (i - 31) / 50 + 1) % 1
    const x = u * W
    c.lineWidth = i % 5 === 0 ? 4 : 2.5
    c.beginPath()
    c.moveTo(x, H * (i % 5 === 0 ? 0.8 : 0.83))
    c.lineTo(x, H)
    c.stroke()
    if (i % 5 === 0) {
      c.save()
      c.translate(x, H * 0.8 - 36)
      c.rotate(Math.PI / 2)
      c.font = 'bold 44px Helvetica, Arial, sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(String(i), 0, 0)
      c.restore()
    }
  }
}

export const micrometer: Fixture = {
  id: 'micrometer',
  label: 'Micrometer',
  *raise(h, group: Group) {
    const spot = yield* settle(h, group, 'micrometer', 2.4)
    if (!spot) {
      return null
    }
    const u = h.u
    const main = stuff(u)
    const sleeveMap = canvas(1024, 1024, (c) => sleeve(c, 1024, 1024))
    const thimbleMap = canvas(1280, 800, (c) => thimble(c, 1280, 800))
    const sleeveMat = stuff(u, { map: sleeveMap })
    const thimbleMat = stuff(u, { map: thimbleMap })
    const S: Array<BufferGeometry> = []
    const add = (g: BufferGeometry, color: string, metal = 0, rough = 0.55, glow = 0) => {
      S.push(skin(g, color, metal, rough, glow))
    }

    // ---- the ground, a plinth for the instrument, the long wall that is its bench
    add(at(blk(4.8, 2.5, 0.995, 0.02, 1.2), 0, 0, -0.95), '#aaa79b', 0, 0.9)
    add(at(blk(4.15, 1.0, 0.11, 0.015, 0.03), 0, -0.05, 0.045), '#c4beb0', 0, 0.75)
    add(at(blk(4.2, 1.04, 0.02, 0.006, 0.03), 0, -0.05, 0.155), '#8f8c84', 0.05, 0.6)
    add(at(blk(3.4, 0.32, 0.1, 0.012, 0.03), 0, 1.02, 0.045), '#b8b2a3', 0, 0.7)
    for (const x of [-1.2, 0, 1.2]) {
      add(at(blk(0.5, 0.34, 0.02, 0.004, 0.03), x, 1.02, 0.145), '#a39d8e', 0, 0.7)
    }
    // ---- the frame: a red lacquered arch, 0.36 deep, two black heat pads and a brass plate
    // the profile as one outline: out along the outside, back along the inside
    const [LEG, TOPB] = [0.95, 0.85]
    const prof: Array<[number, number]> = [
      [-1.85, 0],
      [-1.85, LEG],
    ]
    for (let i = 0; i <= 32; i++) {
      const a = Math.PI - (i / 32) * Math.PI
      prof.push([-1.1 + Math.cos(a) * 0.75, LEG + Math.sin(a) * TOPB])
    }
    prof.push([-0.35, 0], [-0.65, 0], [-0.65, LEG])
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI
      prof.push([-1.1 + Math.cos(a) * 0.45, LEG + Math.sin(a) * (TOPB - 0.3)])
    }
    prof.push([-1.55, LEG], [-1.55, 0])
    const D = 0.36
    S.push(
      skin(
        pulled(prof, D, 0.035)
          .translate(0, 0, -D / 2)
          .rotateX(Math.PI / 2)
          .translate(0, D / 2, PL),
        RED,
        0.1,
        0.12,
      ),
    )
    // insulating plates, one each side of the left leg (where the hand holds it), and a brass plate on the right
    for (const s of [-1, 1]) {
      add(at(blk(0.25, 0.026, 0.46, 0.01, 0.02), -1.7, s * (D / 2 + 0.008), PL + 0.28), '#16181a', 0, 0.5)
      for (const z of [0.32, 0.68]) {
        add(
          at(cyl(0.014, 0.014, 0.008, 8), -1.7, s * (D / 2 + 0.021), PL + z, 0, (s * Math.PI) / 2),
          '#b5893a',
          0.9,
          0.3,
        )
      }
    }
    add(at(blk(0.2, 0.012, 0.09, 0.003), -0.5, D / 2 + 0.006, PL + 0.5), BRASS, 0.9, 0.3)
    // ---- anvil and spindle: faces of ground carbide, set in steel
    add(at(cyl(0.13, 0.13, 0.34, 28), 0, 0, 0, 0, 0, Math.PI / 2).translate(-1.55, 0, ZA), STEEL, 1, 0.14)
    add(at(cyl(0.11, 0.11, 0.03, 24), 0, 0, 0, 0, 0, Math.PI / 2).translate(-1.3, 0, ZA), '#2a2d31', 0.6, 0.1)
    add(at(cyl(0.13, 0.13, 0.2, 28), 0, 0, 0, 0, 0, -Math.PI / 2).translate(-0.62, 0, ZA), STEEL, 1, 0.14)
    add(at(cyl(0.11, 0.11, 0.03, 24), 0, 0, 0, 0, 0, -Math.PI / 2).translate(-0.82, 0, ZA), '#2a2d31', 0.6, 0.1)
    // the lock lever, and a ring where the barrel enters the frame
    add(rod([-0.15, 0, ZA + 0.18], [-0.15, 0.0, ZA + 0.4], 0.03, 10), BLACK, 0.2, 0.5)
    add(rod([-0.15, 0, ZA + 0.36], [0.02, 0.0, ZA + 0.4], 0.028, 10), BLACK, 0.2, 0.5)
    add(ball(0.04, 10).translate(0.02, 0, ZA + 0.44), BLACK, 0.2, 0.5)
    add(at(cyl(0.2, 0.2, 0.05, 28), 0, 0, 0, 0, 0, Math.PI / 2).translate(-0.34, 0, ZA), STEEL, 1, 0.2)
    // ---- cradles under the barrel
    for (const x of [0.1, 1.2]) {
      add(at(blk(0.3, 0.5, 0.12, 0.012, 0.03), x, 0, PL - 0.005), '#9d988b', 0, 0.7)
    }
    // ---- the ratchet, with fine ribs
    add(at(cyl(0.07, 0.07, 0.2, 18), 0, 0, 0, 0, 0, Math.PI / 2).translate(1.35, 0, ZA), STEEL, 1, 0.2)
    add(
      at(
        lathe(
          [
            [0.05, 0],
            [0.2, 0.03],
            [0.21, 0.2],
            [0.17, 0.24],
            [0.0, 0.25],
          ],
          36,
        ),
        0,
        0,
        0,
        0,
        0,
        Math.PI / 2,
      ).translate(1.5, 0, ZA),
      '#2a2d31',
      0.2,
      0.45,
    )
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2
      add(
        rod(
          [1.55, Math.cos(a) * 0.208, ZA + Math.sin(a) * 0.208],
          [1.7, Math.cos(a) * 0.208, ZA + Math.sin(a) * 0.208],
          0.01,
          4,
        ),
        '#454a50',
        0.3,
        0.5,
      )
    }
    yield

    // ---- the lit parts: barrel with its scale, the thimble (turns), the man
    const turn = (g: BufferGeometry) => g.rotateY(Math.PI / 2)
    const tilt = 0.7
    const bar = lit(
      turn(
        lathe(
          [
            [0.18, 0],
            [0.18, BL],
          ],
          64,
        ),
      ),
      '#ffffff',
      0.85,
      0.28,
    )
    const barrel = mesh(bar, sleeveMat, group)
    barrel.position.set(X0, 0, ZA)
    barrel.rotation.x = tilt
    const thim = lit(
      turn(
        lathe(
          [
            [0.18, 0],
            [0.23, 0.06],
            [0.25, 0.12],
            [0.25, TL - 0.03],
            [0.24, TL],
          ],
          64,
        ),
      ),
      '#ffffff',
      0.7,
      0.35,
    )
    const spin = new Group()
    spin.position.set(THIM, 0, ZA)
    spin.rotation.x = tilt
    mesh(thim, thimbleMat, spin)
    group.add(spin)
    // the man: on his back, head toward the spindle, feet on the anvil
    const lie = figure(
      standing('#e8b23a', 2)
        .rotateY(-Math.PI / 2)
        .rotateZ(Math.PI),
    )
    add(at(blk(0.62, 0.34, 0.07, 0.01, 0.03), -1.06, 0, PL), '#8a8f94', 0.1, 0.5)
    lie.scale(1.3, 1.3, 1.3).translate(-1.3 + 0.04, 0, PL + 0.1)
    const man = mesh(lie, main, group)
    // ---- a sign for the reading, bench, beds, a lantern
    const tag = lectern(
      u,
      [
        ['MICROMETER, OUTSIDE', 42, 'bold'],
        ['Reading: 0.31', 46, 'italic'],
        ['Man, supine. Not for sale', 28],
        ['Press ratchet gently', 26],
      ],
      0.7,
      0.3,
    )
    for (const g of tag.place(-1.35, 1.05, 0.045, 0)) {
      S.push(g)
    }
    group.add(tag.node)
    for (const [x, y] of [
      [-1.95, 0.95],
      [1.9, 1.0],
    ] satisfies Array<[number, number]>) {
      for (const g of bed(h, x, y, 0.28)) {
        S.push(g)
      }
    }
    const LP: V3 = [1.9, -0.8, 0]
    for (const g of lantern(1.3)) {
      S.push(at(g, LP[0], LP[1], 0.045))
    }
    for (const g of floods(
      [
        [-1.1, 0.4],
        [-1.1, -0.4],
        [0.5, 0.42],
      ],
      0.155,
    )) {
      S.push(g)
    }
    mesh(fuse(S), main, group)

    const home = people(h, spot, [
      { x: -0.3, y: 1.0, z: 0.145 - 0.155, to: [-0.3, 0], does: 'sit', who: 'she' },
      { x: 0.25, y: 1.0, z: 0.145 - 0.155, to: [0.25, 0], does: 'sit' },
      { x: 0.9, y: 1.5, z: 0.045, to: [0.9, 0.2], does: 'stand', who: 'she' },
      { x: -0.95, y: 0.68, z: 0.045, to: [-1.05, 0], does: 'think', who: 'he' },
      { x: 1.55, y: 0.75, z: 0.045, to: [1.5, 0], does: 'phone', who: 'she' },
    ])

    // ---- every frame
    const flo = spot.at(0, 0, 0.35)
    const mid = spot.at(0, 0, 0.9)
    const lamp = spot.at(LP[0], LP[1], 1.4)
    const low = spot.at(0, 0.7, 0.6)
    let t = 0
    return {
      see: { target: mid.clone(), turn: spot.front, distance: 7.2, up: 0.35 },
      update(dt, _time, eye) {
        home.tick(h.hour)
        const far = eye.distanceTo(mid)
        if (far > 90) {
          return true
        }
        if (far < 60) {
          h.lamp(flo.x, flo.y, flo.z, '#ffbf70', 1.05 * h.night, 5.5 * spot.k)
        }
        t += dt
        // He breathes in about five seconds; the thimble goes with him, a division or three, and he swells a little.
        const b = Math.sin(t * 1.25)
        spin.rotation.x = tilt + b * 0.065
        man.scale.set(1, 1, 1 + 0.03 * b)
        if (far < 70) {
          h.lamp(lamp.x, lamp.y, lamp.z, '#ffd49a', 0.75 * h.night, 4 * spot.k)
          h.lamp(low.x, low.y, low.z, '#ffe6bf', 0.55 * h.night, 4.5 * spot.k)
        }
        return true
      },
      pick: (ray, wall) =>
        near(ray, wall, mid, 1.9 * spot.k, {
          icon: 'ruler',
          tone: 'orange',
          title: 'Micrometer, Outside',
          sub: 'Reading 0.31. Man, supine',
          text: 'He asked to be measured, and once he was in he could not get the frame to go any further. Read it by the ratchet only: more force and he becomes 0.30.',
          live: () => `Reading 0.${(31 + Math.round(Math.sin(t * 1.25) * 3)).toString().padStart(2, '0')}`,
        }),
      end: () => {
        main.dispose()
        sleeveMat.dispose()
        thimbleMat.dispose()
        sleeveMap.dispose()
        thimbleMap.dispose()
        tag.sign.material.dispose()
        tag.sign.map.dispose()
        home()
      },
    }
  },
}
