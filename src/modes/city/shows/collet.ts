import { BufferAttribute, BufferGeometry, Group, Vector3 } from 'three'
import {
  at,
  blk,
  cyl,
  fluted,
  fuse,
  lantern,
  lathe,
  lectern,
  mesh,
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
 * A sculpture garden: six tools and holders, grown to the size of people, on stone plinths inside a round hedge with gravel walks. Front +y. Three of them turn, slowly.
 */
const STEEL = '#d3d9de'
const OXIDE = '#272a2e'
const GOLD = '#dcb44e'
const BRASS = '#c99a3e'
const SPOKES = [0, 120, 240].map((d) => (d * Math.PI) / 180)

/** BT40: V-flange with its groove and drive slots, the 7:24 taper in black oxide, and the pull stud. */
const holder = () => {
  const g: Array<BufferGeometry> = []
  g.push(
    skin(
      lathe(
        [
          [0, 0],
          [0.31, 0],
          [0.31, 0.05],
          [0.27, 0.085],
          [0.31, 0.12],
          [0.31, 0.17],
          [0.28, 0.19],
          [0.27, 0.2],
        ],
        48,
      ),
      STEEL,
      1,
      0.16,
    ),
  )
  for (const s of [-1, 1]) {
    g.push(skin(blk(0.07, 0.1, 0.05, 0.004).translate(s * 0.29, 0, 0.14), '#0b0c0d', 0, 0.7))
  }
  g.push(
    skin(
      lathe(
        [
          [0.27, 0.2],
          [0.27, 0.23],
          [0.26, 0.235],
          [0.255, 0.3],
          [0.14, 1.0],
        ],
        48,
      ),
      OXIDE,
      0.55,
      0.3,
    ),
  )
  g.push(skin(ring(0.262, 0.008, 48, 6).translate(0, 0, 0.26), BRASS, 0.9, 0.3))
  g.push(
    skin(
      lathe(
        [
          [0.14, 1.0],
          [0.14, 1.04],
          [0.09, 1.06],
          [0.055, 1.07],
          [0.055, 1.14],
          [0.095, 1.15],
          [0.1, 1.2],
          [0.055, 1.27],
          [0, 1.28],
        ],
        36,
      ),
      STEEL,
      1,
      0.14,
    ),
  )
  return g
}
/** An ER collet: nose up, bore dark, the eight-degree back, the groove for the nut, slits from either end. */
const collet = () => {
  const g: Array<BufferGeometry> = []
  const R = (z: number) => (z < 0.36 ? 0.24 + (0.1 * z) / 0.36 : 0.34)
  g.push(
    skin(
      lathe(
        [
          [0, 0],
          [0.24, 0],
          [0.34, 0.36],
          [0.34, 0.4],
          [0.3, 0.42],
          [0.3, 0.47],
          [0.34, 0.49],
          [0.34, 0.98],
          [0.32, 1.0],
          [0.21, 1.0],
          [0.2, 0.99],
        ],
        56,
      ),
      '#cfd5da',
      1,
      0.2,
    ),
  )
  g.push(
    skin(
      lathe(
        [
          [0.2, 0.99],
          [0.19, 0.9],
          [0.19, 0.2],
          [0, 0.2],
        ],
        32,
      ),
      '#0a0b0d',
      0,
      0.8,
    ),
  )
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    const [c, s] = [Math.cos(a), Math.sin(a)]
    // a slit follows the surface, a hair proud of it
    const pts: Array<number> = i % 2 !== 0 ? [0.26, 0.36, 1.0] : [0, 0.36, 0.76]
    for (let k = 1; k < pts.length; k++) {
      g.push(
        skin(
          rod(
            [c * (R(pts[k - 1]!) + 0.002), s * (R(pts[k - 1]!) + 0.002), pts[k - 1]!],
            [c * (R(pts[k]!) + 0.002), s * (R(pts[k]!) + 0.002), pts[k]!],
            0.0085,
            5,
          ),
          '#050506',
          0,
          0.9,
        ),
      )
    }
  }
  return g
}
/** A face mill, a wheel on its edge: its axis runs along y and its cutting face looks to +y. */
const faceMill = () => {
  const g: Array<BufferGeometry> = []
  const R = 0.56
  g.push(
    skin(
      at(
        lathe(
          [
            [0.17, 0],
            [0.3, 0],
            [0.32, -0.03],
            [0.5, -0.03],
            [R, 0.0],
            [R, 0.1],
            [0.5, 0.14],
            [0.32, 0.16],
            [0.3, 0.2],
            [0.17, 0.2],
          ],
          64,
        ),
        0,
        -0.1,
        0,
        0,
        -Math.PI / 2,
      ),
      '#667b8f',
      0.85,
      0.3,
    ),
  )
  g.push(
    skin(
      at(
        lathe(
          [
            [0.17, 0.2],
            [0.17, 0.0],
          ],
          32,
        ),
        0,
        -0.1,
        0,
        0,
        -Math.PI / 2,
      ),
      '#0a0b0d',
      0,
      0.8,
    ),
  )
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    const [c, s] = [Math.cos(a), Math.sin(a)]
    // a gullet in the rim, an insert in its pocket, and the screw that holds it
    g.push(
      skin(
        at(blk(0.13, 0.12, 0.1, 0.004).translate(0, 0.0, 0), c * (R - 0.02), 0.02, s * (R - 0.02), 0, 0, -a + 0.2),
        '#111214',
        0,
        0.8,
      ),
    )
    g.push(
      skin(
        at(blk(0.14, 0.04, 0.095, 0.006).translate(0, 0, 0), c * (R - 0.03), 0.095, s * (R - 0.03), 0, 0, -a + 0.2),
        GOLD,
        0.95,
        0.22,
      ),
    )
    g.push(
      skin(
        at(cyl(0.014, 0.014, 0.012, 8), c * (R - 0.03), 0.1, s * (R - 0.03), 0, -Math.PI / 2, 0),
        '#0a0b0d',
        0.5,
        0.5,
      ),
    )
  }
  return g
}

/** A clipped hedge along an arc, with leaves enough to be uneven and round ends. */
const hedge = (a: number, b: number) => {
  const outline: Array<[number, number]> = [
    [2.37, 0],
    [2.36, 0.2],
    [2.365, 0.38],
    [2.4, 0.47],
    [2.47, 0.51],
    [2.54, 0.51],
    [2.6, 0.47],
    [2.635, 0.38],
    [2.64, 0.2],
    [2.63, 0],
  ]
  const [m, n] = [outline.length, Math.max(8, Math.round((b - a) * 34))]
  const pos: Array<number> = []
  const idx: Array<number> = []
  for (let i = 0; i <= n; i++) {
    const t = a + ((b - a) * i) / n
    // The last hand's breadth at each end is rounded off.
    const end = Math.min(1, ((Math.min(i, n - i) / n) * (b - a) * 2.5) / 0.16)
    const k = 0.35 + 0.65 * Math.sqrt(1 - (1 - end) ** 2)
    outline.forEach(([r, z], j) => {
      const bump = (Math.sin(t * 61 + j * 2.3) * Math.sin(t * 37 - j * 1.7) + 0.6 * Math.sin(t * 143 + j * 4.1)) * 0.013
      const q = 2.5 + (r - 2.5) * k + bump * Math.sign(r - 2.5)
      pos.push(Math.cos(t) * q, Math.sin(t) * q, z * (0.8 + 0.2 * k) + (z > 0.3 ? bump : 0))
    })
    if (i < n) {
      for (let j = 0; j < m - 1; j++) {
        const [p, o] = [i * m + j, (i + 1) * m + j]
        idx.push(p, p + 1, o, p + 1, o + 1, o)
      }
    }
  }
  for (const [at, turn] of [
    [0, 1],
    [n * m, 0],
  ] as const) {
    for (let j = 1; j < m - 1; j++) {
      if (turn !== 0) {
        idx.push(at, at + j + 1, at + j)
      } else {
        idx.push(at, at + j, at + j + 1)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export const collets: Fixture = {
  id: 'collets',
  label: 'Toolholder garden',
  *raise(h, group: Group) {
    const spot = yield* settle(h, group, 'collets', 2.8, [1, 0.86, 0.72, 0.6, 0.5])
    if (!spot) {
      return null
    }
    const u = h.u
    const main = stuff(u)
    const S: Array<BufferGeometry> = []
    const add = (g: BufferGeometry, color: string, metal = 0, rough = 0.55, glow = 0) => {
      S.push(skin(g, color, metal, rough, glow))
    }

    // ---- gravel: a ring walk, three ways in, a round at the middle with a brass compass
    add(
      lathe(
        [
          [0, -0.95],
          [2.66, -0.95],
          [2.66, 0.03],
          [0, 0.03],
        ],
        72,
      ),
      '#6f9a52',
      0,
      0.95,
    )
    add(
      lathe(
        [
          [2.66, -0.95],
          [2.76, -0.95],
          [2.76, 0.05],
          [2.72, 0.065],
          [2.66, 0.065],
        ],
        72,
      ),
      '#a8a294',
      0,
      0.8,
    )
    add(
      lathe(
        [
          [1.8, 0.0],
          [2.32, 0.0],
          [2.32, 0.04],
          [1.8, 0.04],
        ],
        72,
      ),
      '#cfc2a2',
      0,
      0.95,
    )
    add(
      lathe(
        [
          [0, 0.0],
          [0.95, 0.0],
          [0.95, 0.042],
          [0, 0.042],
        ],
        56,
      ),
      '#d3c7a9',
      0,
      0.95,
    )
    for (const a of SPOKES) {
      add(at(blk(0.46, 2.4, 0.04, 0), Math.cos(a) * 1.25, Math.sin(a) * 1.25, 0, a - Math.PI / 2), '#cfc2a2', 0, 0.95)
    }
    add(at(ring(0.8, 0.012, 64, 6), 0, 0, 0.046), BRASS, 0.9, 0.3)
    add(at(ring(0.52, 0.007, 64, 6), 0, 0, 0.046), BRASS, 0.9, 0.3)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      add(
        at(
          blk(0.025, i % 2 !== 0 ? 0.26 : 0.4, 0.008, 0.002),
          Math.cos(a) * 0.65,
          Math.sin(a) * 0.65,
          0.046,
          a + Math.PI / 2,
        ),
        BRASS,
        0.9,
        0.3,
      )
    }
    // ---- the hedge: a round wall with three gaps, each piece a little different
    const gapAt = (a: number) => SPOKES.some((s) => Math.abs(Math.atan2(Math.sin(a - s), Math.cos(a - s))) < 0.19)
    const steps = 720
    let from = -1
    for (let i = 0; i <= steps * 2; i++) {
      const gap = gapAt((i / steps) * Math.PI * 2)
      if (gap && from >= 0) {
        S.push(skin(hedge((from / steps) * Math.PI * 2, (i / steps) * Math.PI * 2), '#3f7139', 0, 0.95))
        from = -1
        if (i >= steps) {
          break
        }
      }
      // Begin after a gap, so that no piece is cut in two at the start of the circle.
      else if (!gap && from < 0 && i < steps && i > 0 && gapAt(((i - 1) / steps) * Math.PI * 2)) {
        from = i
      }
    }
    yield

    // ---- six plinths round the middle, the tools on them
    const tones = ['#cfc9bb', '#3b3e42', '#d1b88f', '#cfc9bb', '#3b3e42', '#d1b88f']
    const heights = [0.62, 0.5, 0.7, 0.45, 0.78, 0.55]
    const placed: Array<{ x: number; y: number; z: number }> = []
    const turning: Array<{ node: Group; w: number; axis: 'x' | 'y' | 'z' }> = []
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i / 6) * Math.PI * 2
      const [x, y, hh] = [Math.cos(a) * 1.38, Math.sin(a) * 1.38, heights[i]!]
      add(at(blk(0.84, 0.84, 0.05, 0.01, 0.02), x, y, 0.03), tones[i]!, 0, 0.7)
      add(at(blk(0.7, 0.7, hh, 0.012, 0.02), x, y, 0.08), tones[i]!, 0.05, 0.55)
      add(at(blk(0.78, 0.78, 0.05, 0.01, 0.02), x, y, 0.08 + hh), tones[i]!, 0.05, 0.5)
      add(
        at(
          blk(0.22, 0.008, 0.08, 0.002),
          x + Math.cos(a) * 0.358,
          y + Math.sin(a) * 0.358,
          0.08 + hh * 0.45,
          a - Math.PI / 2,
        ),
        BRASS,
        0.9,
        0.3,
      )
      add(at(cyl(0.05, 0.05, 0.012, 14), x - Math.cos(a) * 0.62, y - Math.sin(a) * 0.62, 0.03), '#ffe3b0', 0, 0.3, 1.5)
      placed.push({ x, y, z: 0.13 + hh })
    }
    const face = (i: number) => Math.PI / 6 + (i / 6) * Math.PI * 2 - Math.PI / 2
    const sculpt = (i: number, geos: Array<BufferGeometry>) => {
      const p = placed[i]!
      for (const g of geos) {
        S.push(at(g, p.x, p.y, p.z, face(i)))
      }
    }
    // the ones that turn get a node of their own, `lift` high, and spin about their own axis
    const mover = (i: number, geos: Array<BufferGeometry>, w: number, axis: 'x' | 'y' | 'z', lift = 0) => {
      const p = placed[i]!
      const outer = new Group()
      outer.position.set(p.x, p.y, p.z)
      outer.rotation.z = face(i)
      const node = new Group()
      node.position.z = lift
      mesh(fuse(geos), main, node)
      outer.add(node)
      group.add(outer)
      turning.push({ node, w, axis })
    }
    sculpt(0, holder())
    sculpt(1, collet())
    // the face mill stands on a steel cradle, on its edge
    const cradle: Array<BufferGeometry> = [
      skin(blk(0.34, 0.5, 0.06, 0.01), '#2b2e33', 0.5, 0.4),
      skin(blk(0.06, 0.2, 0.3, 0.008).translate(0, 0, 0.06), '#2b2e33', 0.5, 0.4),
    ]
    sculpt(2, cradle)
    mover(2, faceMill(), 0.5, 'y', 0.62)
    // the ball end mill, tip up, with its true helix: two flutes, the shank below
    const ballG = (len: number, r: number) =>
      fluted(
        (z) => (z < r ? Math.sqrt(Math.max(0, r * r - (r - z) * (r - z))) : r),
        len,
        2,
        (len * Math.tan((32 * Math.PI) / 180)) / r,
        0.5,
        90,
        64,
      )
    const [bl, br] = [1.0, 0.16]
    mover(
      3,
      [
        skin(cyl(br, br, 0.55, 28), STEEL, 1, 0.16),
        skin(cyl(br * 0.92, br * 0.92, 0.04, 28).translate(0, 0, 0.55), '#9aa3aa', 1, 0.3),
        skin(
          ballG(bl, br)
            .rotateX(Math.PI)
            .translate(0, 0, 0.59 + bl),
          GOLD,
          0.9,
          0.24,
        ),
      ],
      0.6,
      'z',
    )
    // the tap: square tang, a threaded body with three straight flutes, a chamfered lead
    const tapG = fluted(
      (z) => (z < 0.12 ? 0.1 + z * 0.55 : 0.165),
      0.95,
      3,
      0,
      0.45,
      150,
      72,
      (z, a) => 0.86 + 0.14 * Math.abs(((((z / 0.075 - a / (Math.PI * 2)) % 1) + 1) % 1) * 2 - 1),
    )
    mover(
      4,
      [
        skin(blk(0.15, 0.15, 0.2, 0.01), STEEL, 1, 0.2),
        skin(cyl(0.1, 0.1, 0.5, 20).translate(0, 0, 0.2), STEEL, 1, 0.18),
        skin(cyl(0.14, 0.14, 0.05, 20).translate(0, 0, 0.7), '#9aa3aa', 1, 0.3),
        skin(tapG.rotateX(Math.PI).translate(0, 0, 0.75 + 0.95), '#4a4f55', 0.75, 0.3),
      ],
      0.5,
      'z',
    )
    // the countersink, its cone on the plinth: three cutting edges and a flat on the shank
    const cs: Array<BufferGeometry> = [
      skin(
        lathe(
          [
            [0, 0],
            [0.43, 0],
            [0.43, 0.02],
            [0.12, 0.33],
            [0.12, 0.4],
          ],
          48,
        ),
        '#cfd6dc',
        1,
        0.2,
      ),
      skin(cyl(0.12, 0.12, 0.9, 24).translate(0, 0, 0.4), '#d9dfe3', 1, 0.16),
    ]
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2
      const [c, s] = [Math.cos(a), Math.sin(a)]
      const [c2, s2] = [Math.cos(a + 0.3), Math.sin(a + 0.3)]
      cs.push(skin(rod([c * 0.14, s * 0.14, 0.33], [c2 * 0.45, s2 * 0.45, 0.015], 0.02, 5), '#0b0c0d', 0, 0.8))
      cs.push(skin(rod([c * 0.125, s * 0.125, 0.34], [c2 * 0.43, s2 * 0.43, 0.025], 0.008, 5), '#ffffff', 1, 0.1))
    }
    cs.push(skin(blk(0.06, 0.1, 0.5, 0.005).translate(0.115, 0, 0.62), '#14161a', 0.2, 0.6))
    sculpt(5, cs)
    // ---- a lantern in the middle, a lectern at one way in
    const LP: V3 = [0, 0, 0]
    for (const g of lantern(1.5)) {
      S.push(at(g, LP[0], LP[1], 0.045))
    }
    const plaque = lectern(
      u,
      [
        ['TOOLHOLDER GARDEN', 44, 'bold'],
        ['BT40, ER32, face mill, ball nose, tap, countersink', 22, 'italic'],
        ['Please do not climb the sculptures', 26],
        ['Or spin them', 24],
      ],
      0.74,
      0.3,
    )
    const way = SPOKES[0]! + 0.0
    const PL: [number, number] = [
      Math.cos(way) * 2.15 + Math.cos(way + Math.PI / 2) * 0.5,
      Math.sin(way) * 2.15 + Math.sin(way + Math.PI / 2) * 0.5,
    ]
    for (const g of plaque.place(PL[0], PL[1], 0.03, way - Math.PI / 2)) {
      S.push(g)
    }
    group.add(plaque.node)
    for (const g of floods(
      [
        [0.4, 0.4],
        [-0.4, 0.4],
        [0.4, -0.4],
        [-0.4, -0.4],
      ],
      0.046,
    )) {
      S.push(g)
    }
    mesh(fuse(S), main, group)

    const look = (i: number) => {
      const p = placed[i]!
      return [p.x, p.y] satisfies [number, number]
    }
    const at2 = (r: number, a: number, i: number, does: 'stand' | 'think' | 'phone' | 'talk', who?: 'he' | 'she') => ({
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      z: 0.04,
      to: look(i),
      does,
      who,
    })
    const home = people(h, spot, [
      at2(2.05, 1.05, 0, 'think', 'he'),
      at2(2.05, 2.6, 2, 'stand', 'she'),
      at2(2.05, 3.75, 3, 'phone', 'he'),
      at2(2.05, 5.2, 5, 'stand', 'she'),
      at2(1.95, 4.4, 4, 'talk', 'he'),
      at2(2.02, 4.65, 4, 'talk', 'she'),
    ])

    // ---- every frame
    const flo = spot.at(0, 0, 0.35)
    const mid = spot.at(0, 0, 0.9)
    const lamp = spot.at(0, 0, 1.7)
    const a_ = new Vector3()
    let seen = 0
    return {
      see: { target: mid.clone(), turn: spot.front, distance: 8, up: 0.16 },
      update(dt, time, eye) {
        home.tick(h.hour)
        const far = eye.distanceTo(mid)
        if (far > 90) {
          return true
        }
        if (far < 60) {
          h.lamp(flo.x, flo.y, flo.z, '#ffbf70', 1.05 * h.night, 5.5 * spot.k)
        }
        for (const q of turning) {
          q.node.rotation[q.axis] += dt * q.w
        }
        // a glint on the gold now and then
        if (dt > 0 && far < 50 && Math.floor(time * 1.2) !== seen) {
          seen = Math.floor(time * 1.2)
          const p = placed[[2, 3, 4][seen % 3]!]!
          const q = spot.at(p.x, p.y, p.z + 0.7 + Math.random() * 0.5, a_)
          h.motes.burst('glint', q.x, q.y, q.z, 1, { size: 0.5 })
        }
        if (far < 70) {
          h.lamp(lamp.x, lamp.y, lamp.z, '#ffd49a', 0.85 * h.night, 5.5 * spot.k)
        }
        return true
      },
      pick: (ray, wall) =>
        near(ray, wall, mid, 1.8 * spot.k, {
          icon: 'wrench',
          tone: 'gold',
          title: 'Toolholder Garden',
          sub: 'Six tools, grown to the size of people',
          text: 'A BT40 holder, an ER32 collet, a face mill, a ball nose mill, a tap and a countersink. Nobody has been allowed to put a drill in. It would have been a pointless exhibit, and a pointed one.',
        }),
      end: () => {
        main.dispose()
        plaque.sign.material.dispose()
        plaque.sign.map.dispose()
        home()
      },
    }
  },
}
