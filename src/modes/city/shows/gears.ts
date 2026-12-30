import { type BufferGeometry, ExtrudeGeometry, Group, Path, Shape, Vector2, Vector3 } from 'three'
import {
  at,
  ball,
  bed,
  bench,
  blk,
  canvas,
  cyl,
  fuse,
  lantern,
  lathe,
  lectern,
  lit,
  mesh,
  panel,
  people,
  ring,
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
 * A kinetic sculpture fountain: a planetary gear set stands on its edge, the sun (18 teeth) turning four times and a bit for each turn of the carrier, three planets (24) that
 * roll round inside the fixed ring (66). 18 + 66 is a multiple of three, so the planets are spaced evenly and all of them are cut the same. Water runs over the front into a round basin.
 */
const [ZS, ZP, ZR] = [18, 24, 66]
const M = 0.0333
const PHI = (20 * Math.PI) / 180
const BRASS = '#d6a94c'
const STEEL = '#d5dce1'
const DSTEEL = '#8e99a3'
const GY = -0.8
const GZ = 1.8
const RC = ((ZS + ZP) * M) / 2
const inv = (a: number) => Math.tan(a) - a

/** The outline of a spur gear (or the inside of a ring) cut with 20 degree involute flanks, tooth 0 pointing along +x. */
const outline = (z: number, internal: boolean) => {
  const rp = (z * M) / 2
  const [rb, ra, rf] = [rp * Math.cos(PHI), rp + M, rp - 1.25 * M]
  const pitch = (Math.PI * 2) / z
  const half = (r: number) => Math.PI / (2 * z) + inv(PHI) - inv(Math.acos(Math.min(1, rb / r)))
  const pts: Array<Vector2> = []
  const put = (r: number, a: number) => {
    const q = internal ? 2 * rp - r : r
    pts.push(new Vector2(Math.cos(a) * q, Math.sin(a) * q))
  }
  const rs = Math.max(rb, rf)
  for (let i = 0; i < z; i++) {
    const c = i * pitch
    const t0 = half(rs)
    put(rf, c - pitch / 2 + 0.0001)
    put(rf, c - (pitch / 2 + t0) / 2)
    put(rf, c - t0)
    if (rf < rb) {
      put(rb, c - t0)
    }
    for (let k = 1; k <= 6; k++) {
      const r = rs + ((ra - rs) * k) / 6
      put(r, c - half(r))
    }
    put(ra, c)
    for (let k = 6; k >= 1; k--) {
      const r = rs + ((ra - rs) * k) / 6
      put(r, c + half(r))
    }
    if (rf < rb) {
      put(rb, c + t0)
    }
    put(rf, c + t0)
    put(rf, c + (pitch / 2 + t0) / 2)
  }
  return pts
}
const hole = (x: number, y: number, r: number) => new Path().absarc(x, y, r, 0, Math.PI * 2, true)
/** A gear body, `d` thick, standing so that its axis runs along y and the front face looks to +y. */
const body = (shape: Shape, d: number) =>
  new ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 1,
    curveSegments: 10,
  })
    .translate(0, 0, -d / 2)
    .rotateX(Math.PI / 2)
const spur = (z: number, d: number, holes: Array<Path>) => {
  const s = new Shape(outline(z, false))
  s.holes.push(...holes)
  return body(s, d)
}
/** Along y, from `y0` to `y1`. */
const shaft = (r: number, y0: number, y1: number, x = 0, zz = 0, seg = 20) =>
  at(cyl(r, r, y1 - y0, seg), x, y0, zz, 0, -Math.PI / 2)

export const gears: Fixture = {
  id: 'gears',
  label: 'Gear fountain',
  *raise(h, group: Group) {
    const spot = yield* settle(h, group, 'gears', 2.3)
    if (!spot) {
      return null
    }
    const u = h.u
    const main = stuff(u)
    const water = stuff(u, { water: true, opacity: 0.72 })
    const sheetMap = canvas(
      128,
      256,
      (c) => {
        c.clearRect(0, 0, 128, 256)
        for (let i = 0; i < 46; i++) {
          const x = Math.random() * 128
          const y0 = Math.random() * 256
          const l = 30 + Math.random() * 120
          c.strokeStyle = `rgba(235,248,255,${0.25 + Math.random() * 0.5})`
          c.lineWidth = 1 + Math.random() * 2.2
          for (const o of [0, -256]) {
            c.beginPath()
            c.moveTo(x, y0 + o)
            c.lineTo(x + (Math.random() - 0.5) * 3, y0 + l + o)
            c.stroke()
          }
        }
      },
      true,
    )
    const sheetMat = stuff(u, { glass: true, map: sheetMap, opacity: 0.9 })
    const S: Array<BufferGeometry> = []
    const add = (g: BufferGeometry, color: string, metal = 0, rough = 0.55, glow = 0) => {
      S.push(skin(g, color, metal, rough, glow))
    }

    // ---- paving, curb
    add(
      lathe(
        [
          [0, -0.95],
          [2.15, -0.95],
          [2.15, 0.045],
          [0, 0.045],
        ],
        72,
      ),
      '#b9bdb8',
      0,
      0.9,
    )
    add(
      lathe(
        [
          [2.15, -0.95],
          [2.29, -0.95],
          [2.29, 0.085],
          [2.22, 0.1],
          [2.15, 0.1],
        ],
        72,
      ),
      '#7d807d',
      0,
      0.7,
    )
    for (const r of [1.75, 1.95]) {
      add(at(ring(r, 0.006, 90, 4), 0, 0, 0.046), '#8c908c', 0, 0.9)
    }
    add(at(ring(1.62, 0.011, 90, 6), 0, 0.15, 0.046), BRASS, 0.9, 0.3)
    // ---- the basin: a granite coping, tiled floor, brass lamps under the water
    const B: [number, number] = [0, 0.15]
    add(
      at(
        lathe(
          [
            [1.28, 0.03],
            [1.45, 0.03],
            [1.45, 0.19],
            [1.4, 0.215],
            [1.33, 0.215],
            [1.28, 0.19],
          ],
          56,
        ),
        B[0],
        B[1],
        0,
      ),
      '#8e918e',
      0.1,
      0.35,
    )
    add(
      at(
        lathe(
          [
            [0, 0.035],
            [1.3, 0.035],
            [1.3, 0.05],
            [0, 0.05],
          ],
          48,
        ),
        B[0],
        B[1],
        0,
      ),
      '#3d8794',
      0.2,
      0.4,
    )
    for (const r of [0.45, 0.9, 1.2]) {
      add(at(ring(r, 0.006, 70, 4), B[0], B[1], 0.052), '#8fd0d8', 0.2, 0.4)
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      add(
        at(cyl(0.05, 0.05, 0.01, 12), B[0] + Math.cos(a) * 1.05, B[1] + Math.sin(a) * 1.05, 0.05),
        '#d8f6ff',
        0,
        0.3,
        1.5,
      )
    }
    for (let i = 0; i < 48; i++) {
      const [a, r] = [h.rng.next() * 6.283, Math.sqrt(h.rng.next()) * 1.15]
      add(
        at(
          cyl(0.024, 0.024, 0.005, 12),
          B[0] + Math.cos(a) * r,
          B[1] + Math.sin(a) * r,
          0.052,
          0,
          (h.rng.next() - 0.5) * 0.25,
        ),
        h.rng.next() < 0.5 ? '#e4c15a' : h.rng.next() < 0.5 ? '#cfd5da' : '#c27b4a',
        0.9,
        0.3,
      )
    }
    yield

    // ---- the pedestal, with a brass plate, and a back plate that the ring is bolted to
    add(at(blk(1.7, 0.5, 0.455, 0.015, 0.02), 0, GY - 0.1, 0.045), '#8c8f8d', 0, 0.75)
    add(at(blk(1.72, 0.52, 0.02, 0.004, 0.02), 0, GY - 0.1, 0.5), '#6f7370', 0, 0.7)
    add(at(blk(0.5, 0.01, 0.1, 0.003), 0, GY + 0.153, 0.2), BRASS, 0.9, 0.3)
    add(shaft(1.3, GY - 0.34, GY - 0.22, 0, GZ, 64), '#22313d', 0.5, 0.4)
    add(at(ring(1.27, 0.014, 80, 6), 0, GY - 0.2, GZ, 0, Math.PI / 2), BRASS, 0.9, 0.28)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      add(shaft(0.03, GY + 0.1, GY + 0.125, Math.cos(a) * 1.2, GZ + Math.sin(a) * 1.2, 6), BRASS, 0.9, 0.3)
    }
    // the ring gear, fixed: outer rim, teeth inside
    const ringShape = new Shape().absarc(0, 0, 1.28, 0, Math.PI * 2, false)
    ringShape.holes.push(new Path(outline(ZR, true)))
    add(at(body(ringShape, 0.2), 0, GY, GZ), DSTEEL, 1, 0.22)
    add(at(ring(1.285, 0.012, 80, 6), 0, GY + 0.1, GZ, 0, Math.PI / 2), BRASS, 0.9, 0.28)
    // a spout: the water comes over the top
    add(at(blk(0.34, 0.1, 0.035, 0.008), 0, GY + 0.12, GZ + 1.29), BRASS, 0.9, 0.3)
    add(at(blk(0.34, 0.012, 0.18, 0.004), 0, GY + 0.168, GZ + 1.12), '#b4d6e0', 0.2, 0.2)

    // ---- the moving gears. Each is its own mesh in its own group so that it can turn about its own axis
    const rig = new Group()
    rig.position.set(0, GY, GZ)
    group.add(rig)
    const sunG = new Group()
    mesh(
      fuse([
        skin(spur(ZS, 0.2, [hole(0, 0, 0.07)]), BRASS, 0.95, 0.2),
        skin(shaft(0.055, -0.3, 0.13, 0, 0, 16), STEEL, 1, 0.2),
        skin(at(ball(0.075, 16).scale(1, 0.55, 1), 0, 0.13, 0), STEEL, 1, 0.15),
      ]),
      main,
      sunG,
    )
    rig.add(sunG)
    const carrier = new Group()
    rig.add(carrier)
    const arms: Array<BufferGeometry> = [skin(shaft(0.1, -0.16, -0.12, 0, 0, 20), BRASS, 0.9, 0.3)]
    const lightening = Array.from({ length: 5 }, (_, i) =>
      hole(Math.cos((i / 5) * 6.283) * 0.22, Math.sin((i / 5) * 6.283) * 0.22, 0.06),
    )
    const planets = [0, 1, 2].map((k) => {
      const a = (k / 3) * Math.PI * 2
      const [px, pz] = [Math.cos(a) * RC, Math.sin(a) * RC]
      arms.push(
        skin(rod([0, -0.14, 0], [px, -0.14, pz], 0.04, 12), BRASS, 0.9, 0.3),
        skin(shaft(0.035, -0.16, 0.12, px, pz, 12), STEEL, 1, 0.2),
        skin(at(ball(0.055, 14).scale(1, 0.55, 1), px, 0.12, pz), BRASS, 0.95, 0.2),
      )
      const g = new Group()
      g.position.set(px, 0, pz)
      mesh(skin(spur(ZP, 0.17, [hole(0, 0, 0.05), ...lightening]), STEEL, 1, 0.16), main, g)
      carrier.add(g)
      return g
    })
    mesh(fuse(arms), main, carrier)
    yield

    // ---- water: a thin sheet down the stone, the basin's surface and the sheet's falling
    const surface = mesh(
      skin(at(cyl(1.3, 1.3, 0.001, 56), B[0], B[1], 0.15), '#175a6c', 0.32, 0.04),
      water,
      group,
      false,
    )
    surface.castShadow = false
    const sheetG = lit(panel(1.0, 0.46), '#cfeaf4', 0, 0.1)
    const sheet = mesh(sheetG, sheetMat, group, false)
    sheet.position.set(0, GY + 0.17, 0.4)

    // ---- the square: benches, beds, a lantern, the plaque
    for (const [x, y, a] of [
      [-1.1, 1.65, 0.45],
      [1.1, 1.65, -0.45],
    ] satisfies Array<[number, number, number]>) {
      for (const g of bench(1.05)) {
        S.push(at(g, x, y, 0.045, a))
      }
    }
    for (const [x, y] of [
      [-1.78, 0.2],
      [1.8, 0.4],
    ] satisfies Array<[number, number]>) {
      for (const g of bed(h, x, y, 0.34)) {
        S.push(g)
      }
    }
    const LP: V3 = [-1.55, -0.9, 0]
    for (const g of lantern(1.3)) {
      S.push(at(g, LP[0], LP[1], 0.05))
    }
    const plaque = lectern(
      u,
      [
        ['FOUNTAIN OF EPICYCLES', 38, 'bold'],
        ['18 / 24 / 66 teeth, no backlash', 30, 'italic'],
        ['Coins go to the tool crib', 28],
        ['Wishes are ground to size', 26],
      ],
      0.7,
      0.3,
    )
    for (const g of plaque.place(0, 1.95, 0.045, 0)) {
      S.push(g)
    }
    group.add(plaque.node)
    for (const g of floods(
      [
        [1.9, 0.7],
        [-1.9, 0.7],
        [1.9, -0.7],
        [-1.9, -0.7],
      ],
      0.045,
    )) {
      S.push(g)
    }
    mesh(fuse(S), main, group)

    const home = people(h, spot, [
      { x: -0.62, y: 1.38, z: 0.045, to: [0, 0.2], does: 'sit', who: 'she' },
      { x: 0.55, y: 1.42, z: 0.045, to: [0, 0.2], does: 'sit' },
      { x: -1.1, y: 1.6, z: 0.05, to: [0, 0.2], does: 'sit', who: 'he' },
      { x: 0.2, y: 1.85, z: 0.045, to: [0, -0.4], does: 'phone', who: 'he' },
      { x: 1.15, y: 1.3, z: 0.045, to: [0, 0.4], does: 'think', who: 'she' },
      { x: -1.45, y: 1.0, z: 0.045, to: [0, 0.2], does: 'cheer', who: 'she' },
    ])
    // ---- every frame
    const flo = spot.at(0, 0, 0.35)
    const mid = spot.at(0, GY, 1.7)
    const pool = spot.at(0, 0.15, 0.4)
    const lampP = spot.at(LP[0], LP[1], 1.45)
    const a_ = new Vector3()
    let t = 0
    let seen = 0
    const drive = (th: number) => {
      sunG.rotation.y = -(((ZS + ZR) / ZS) * th)
      carrier.rotation.y = -th
      for (const g of planets) {
        g.rotation.y = -(Math.PI / ZP - (ZR / ZP) * th)
      }
    }
    drive(0)
    return {
      see: { target: mid.clone(), turn: spot.front, distance: 6.5, up: 0.35 },
      update(dt, time, eye) {
        home.tick(h.hour)
        const far = eye.distanceTo(mid)
        if (far > 90) {
          return true
        }
        if (far < 60) {
          h.lamp(flo.x, flo.y, flo.z, '#ffbf70', 1.05 * h.night, 5.5 * spot.k)
        }
        t += dt * 0.2
        drive(t)
        sheetMap.offset.y += dt * 1.15
        if (dt > 0 && far < 55 && Math.floor(time * 30) !== seen) {
          seen = Math.floor(time * 30)
          const k = spot.k
          // three threads over the top, a curtain from the lower edge, splashes where it lands
          for (const x of [-0.22, 0, 0.22]) {
            const p = spot.at(x, GY + 0.17, GZ + 1.3, a_)
            h.motes.burst('fountain', p.x, p.y, p.z, 0.45, { size: 1.3, wide: 0.25 })
          }
          const p = spot.at((Math.random() - 0.5) * 0.9, GY + 0.19, 0.52, a_)
          h.motes.burst('fountain', p.x, p.y, p.z, 1.6, { size: 1.5, wide: 0.3, floor: spot.z + 0.15 * k })
          const q = spot.at((Math.random() - 0.5) * 0.9, GY + 0.22, 0.17, a_)
          h.motes.burst('splash', q.x, q.y, q.z, 1.3, { size: 1.3, wide: 0.3 })
          if (Math.random() < 0.3) {
            h.motes.burst('spray', q.x, q.y, q.z, 1, { size: 0.5 })
          }
        }
        if (far < 70) {
          const night = h.night
          h.lamp(pool.x, pool.y, pool.z, '#8fe6ff', 0.75 * night, 5 * spot.k)
          h.lamp(lampP.x, lampP.y, lampP.z, '#ffd49a', 0.7 * night, 4 * spot.k)
          const up = spot.at(0, GY + 0.5, 1.2, a_)
          h.lamp(up.x, up.y, up.z, '#ffe0b0', 0.55 * night, 4.5 * spot.k)
        }
        return true
      },
      pick: (ray, wall) =>
        near(ray, wall, mid, 1.6 * spot.k, {
          icon: 'gear',
          tone: 'sky',
          title: 'Fountain of Epicycles',
          sub: 'Planetary gear set, ring fixed, water by the town',
          text: 'The sun gear turns four and two thirds times for every turn of the carrier. It will explain this to anyone who stands still. Please do not throw in anything that is not a coin or a tooth.',
          live: () => `Carrier ${((t / (Math.PI * 2)) % 1).toFixed(2)} turns`,
        }),
      end: () => {
        main.dispose()
        water.dispose()
        sheetMat.dispose()
        sheetMap.dispose()
        plaque.sign.material.dispose()
        plaque.sign.map.dispose()
        home()
      },
    }
  },
}
