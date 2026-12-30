import { or } from '../../../core/must'
import {
  type BufferGeometry,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  Group,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three'
import { smooth } from './bits'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { paint } from '../render/kit'
import { box, merge } from '../render/models'
import type { Move } from '../people/bake'
import { byTag, CASTS } from '../people/casts'
import type { Palette } from '../people/figure'
import type { Event, Here } from './here'
import { near } from './near'
import { board, cloth } from './parade'

/*
 * A wedding: in front of the church if the part has one, else on a clearing. An arch of flowers with doves on it, white chairs and guests, a couple, a table with a cake, and a small car
 * with cans on strings that comes for them. All of it is built in a frame of its own (`rig`): x runs from the chairs to the arch, y is across, z up, a metre is 0.2.
 */
const CHURCH = /church|chapel|cathedral|temple|minster|abbey/i
const { sin, cos, PI, hypot, atan2, abs } = Math
const m_ = new Matrix4()
const n_ = new Matrix4()
const t_ = new Matrix4()
const q_ = new Quaternion()
const r_ = new Quaternion()
const v_ = new Vector3()
const s_ = new Vector3()
const o_ = new Vector3(1, 0, 0)
const HINGE = new Matrix4().makeTranslation(0, 0, 0.034)
const Z = new Vector3(0, 0, 1)
const Y = new Vector3(0, 1, 0)
const c_ = new Color()
const BLOOM = ['#ffffff', '#fbd8e0', '#f5a9bd', '#ffe8d4', '#fffaf0', '#f7c6a8']
const LEAF = ['#7fae5c', '#5f9a52', '#8cbd6a']
const PASTEL = ['#f6b9c8', '#b9d4f6', '#cde8c1', '#f9e3a3', '#d9c4f0', '#f4c9a8']
const DARK = ['#2b3445', '#3a3f4a', '#4a3a3a', '#1f2a3a', '#556070']
const GOWN = CASTS.findIndex((c) => c.shape.lower === 'gown' && c.tag === 'she')
const SKIRTS = CASTS.map((c, i) =>
  c.skirt && c.shape.sort === 'she' && !c.tag.startsWith('village') && !c.tag.startsWith('pupil') ? i : -1,
).filter((i) => i >= 0)
const SUIT_HE = byTag('suit he')[0]!
const SUIT_SHE = byTag('suit she')[0]
const TOP = 0.6

const ball = (r: number, x: number, y: number, z: number, color: string, sy = 1) =>
  paint(new SphereGeometry(r, 8, 6).scale(1, 1, sy).translate(x, y, z), color)
const rod = (r: number, x: number, y: number, z0: number, z1: number, color: string) =>
  paint(new CylinderGeometry(r, r, z1 - z0, 8).rotateX(PI / 2).translate(x, y, (z0 + z1) / 2), color)

/** An arch: two posts and a curve over them, grown over with flowers. */
const arch = (h: Here, x: number, foot: [number, number]) => {
  const R = 0.28
  const bend = new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0))
  const parts: Array<BufferGeometry> = [
    rod(0.014, x, -R, foot[0], TOP, '#f4efe6'),
    rod(0.014, x, R, foot[1], TOP, '#f4efe6'),
    paint(new TorusGeometry(R, 0.014, 6, 24, PI).applyMatrix4(bend).translate(x, 0, TOP), '#f4efe6'),
  ]
  for (let i = 0; i < 190; i++) {
    const u = i / 189
    // Up the left post, over the top, down the right post; thicker at the feet and at the crown.
    const s = u * (2 * TOP + PI * R)
    let y: number, z: number
    if (s < TOP) {
      y = -R
      z = s
    } else if (s < TOP + PI * R) {
      const a = PI - (s - TOP) / R
      y = R * cos(a)
      z = TOP + R * sin(a)
    } else {
      y = R
      z = TOP - (s - TOP - PI * R)
    }
    const j = h.rng.next()
    const k = 0.7 + 0.6 * smooth(0.35, 0.5, 1 - abs(u - 0.5) * 2) + (z < 0.22 ? 0.5 : 0)
    parts.push(
      ball(
        0.009 + 0.011 * h.rng.next() * k,
        x + (h.rng.next() - 0.5) * 0.045,
        y + (h.rng.next() - 0.5) * 0.045,
        z + (h.rng.next() - 0.5) * 0.03,
        j < 0.3 ? LEAF[i % 3]! : BLOOM[i % 6]!,
        j < 0.3 ? 0.55 : 1,
      ),
    )
  }
  // A drape of a lighter flower down one side.
  for (let i = 0; i < 6; i++) {
    parts.push(ball(0.015, x + 0.01, R + 0.025, TOP - 0.05 - i * 0.045, BLOOM[(i + 2) % 6]!))
  }
  return merge(parts)
}

/** A bunch of flowers on a stand, for the end of a row. */
const bunch = (x: number, y: number, h: Here) => {
  const parts: Array<BufferGeometry> = [
    rod(0.008, x, y, 0, 0.17, '#f4efe6'),
    paint(new CylinderGeometry(0.03, 0.035, 0.012, 10).rotateX(PI / 2).translate(x, y, 0.006), '#f4efe6'),
  ]
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 2 * PI
    parts.push(
      ball(
        0.02,
        x + cos(a) * 0.025 * (i % 2 !== 0 ? 1 : 0.4),
        y + sin(a) * 0.025 * (i % 2 !== 0 ? 1 : 0.4),
        0.185 + 0.02 * (i % 3) + h.rng.next() * 0.01,
        i % 4 === 3 ? LEAF[i % 3]! : BLOOM[i % 6]!,
      ),
    )
  }
  return merge(parts)
}

/** A white folding chair, seat facing +x. */
const chair = () =>
  merge([
    box(0, 0, 0.09, 0.11, 0.11, 0.012, '#ffffff'),
    box(-0.052, 0, 0.1, 0.012, 0.11, 0.09, '#ffffff'),
    ...(
      [
        [0.045, 0.045],
        [0.045, -0.045],
        [-0.045, 0.045],
        [-0.045, -0.045],
      ] as const
    ).map(([x, y]) => box(x, y, 0, 0.01, 0.01, 0.09, '#ffffff')),
  ])

/** A dove, nose on +x, wings flat. */
const dove = () =>
  merge([
    paint(new SphereGeometry(0.028, 8, 6).scale(1.5, 0.6, 0.6).translate(0, 0, 0.018), '#ffffff', 0.35),
    paint(new SphereGeometry(0.014, 8, 6).translate(0.04, 0, 0.034), '#ffffff', 0.35),
    paint(new CylinderGeometry(0.002, 0.007, 0.012, 5).rotateZ(-PI / 2).translate(0.056, 0, 0.032), '#f2a65a'),
    box(-0.054, 0, 0.014, 0.034, 0.022, 0.003, '#ffffff', 0.35),
  ])
const wing = (side: number) => box(0.002, side * 0.0275, 0, 0.03, 0.055, 0.003, '#ffffff', 0.35)

/** The little car, nose on +x: a white convertible with round wings, two pink seats and a ribbon across the bonnet. Cans come separately. */
const car = () => {
  const round = (l: number, w: number, hh: number, x: number, z: number, color: string, r: number) =>
    paint(new RoundedBoxGeometry(l, w, hh, 4, r).translate(x, 0, z + hh / 2), color)
  const WHITE = '#fbf8f0'
  const parts: Array<BufferGeometry> = [
    round(0.84, 0.3, 0.12, 0, 0.06, WHITE, 0.055),
    round(0.34, 0.34, 0.075, 0.25, 0.1, WHITE, 0.035),
    round(0.24, 0.34, 0.075, -0.3, 0.1, WHITE, 0.035),
    round(0.3, 0.29, 0.03, -0.02, 0.17, '#ead9cf', 0.012),
    // Wings and running boards.
    ...[1, -1].flatMap((s) => [
      round(0.26, 0.07, 0.09, 0.27, 0.06, WHITE, 0.03).translate(0, s * 0.165, 0),
      round(0.26, 0.07, 0.09, -0.29, 0.06, WHITE, 0.03).translate(0, s * 0.165, 0),
    ]),
    // Seats and a windscreen.
    ...[-1, 1].flatMap((s) => [
      round(0.07, 0.11, 0.07, -0.15, 0.17, '#f2b8c6', 0.025).translate(0, s * 0.07, 0),
      round(0.04, 0.11, 0.1, -0.2, 0.2, '#f2b8c6', 0.02).translate(0, s * 0.07, 0),
    ]),
    paint(new RoundedBoxGeometry(0.014, 0.28, 0.1, 2, 0.006).rotateY(-0.35).translate(0.1, 0, 0.255), '#bfe3f0'),
    paint(new RoundedBoxGeometry(0.02, 0.3, 0.012, 2, 0.005).rotateY(-0.35).translate(0.115, 0, 0.3), '#d8d8d8'),
    ...(
      [
        [0.27, 0.16],
        [0.27, -0.16],
        [-0.27, 0.16],
        [-0.27, -0.16],
      ] as const
    ).flatMap(([x, y]) => [
      paint(new CylinderGeometry(0.065, 0.065, 0.045, 16).rotateX(PI / 2).translate(x, y, 0.065), '#22252b'),
      paint(new CylinderGeometry(0.044, 0.044, 0.048, 14).rotateX(PI / 2).translate(x, y, 0.065), '#fbf8f0'),
      paint(new CylinderGeometry(0.02, 0.02, 0.05, 8).rotateX(PI / 2).translate(x, y, 0.065), '#c8ccd2'),
    ]),
    ball(0.032, 0.42, 0.1, 0.15, '#fff3c2', 0.8),
    ball(0.032, 0.42, -0.1, 0.15, '#fff3c2', 0.8),
    // The ribbon, with a bow.
    round(0.06, 0.34, 0.012, 0.28, 0.175, '#f2a1ba', 0.005),
    round(0.3, 0.05, 0.012, 0.2, 0.18, '#f2a1ba', 0.005),
    ball(0.03, 0.28, 0.03, 0.2, '#f2a1ba', 0.7),
    ball(0.03, 0.28, -0.03, 0.2, '#f2a1ba', 0.7),
    ball(0.016, 0.28, 0, 0.2, '#e8809f'),
    round(0.014, 0.3, 0.02, -0.42, 0.08, '#c9ccd2', 0.005),
  ]
  return merge(parts)
}

interface Dove {
  i: number
  x: number
  y: number
  z: number
  face: number
  delay: number
  to: number
  ring: number
  ang: number
}

export const wedding: Event = {
  id: 'wedding',
  label: 'Wedding',
  icon: 'church',
  tone: '#ffb3c7',
  hours: [11, 18],
  at: 15,
  weight: 1,
  room: 2.2,
  *open(h, group: Group) {
    // ------------------------------------------------------------ where
    const church = h.top.spots
      .filter((s) => s.kind === 'landmark' && s.name !== undefined && CHURCH.test(s.name))
      .sort((a, b) => b.r - a.r)[0]
    let spots = h.clearings(2.7, 24, 0, true)
    if (spots.length === 0) {
      spots = h.clearings(2.2, 24, 0, true)
    }
    if (spots.length === 0) {
      return null
    }
    if (church) {
      spots.sort((a, b) => hypot(a.x - church.x, a.y - church.y) - hypot(b.x - church.x, b.y - church.y))
    }
    const q = spots[0]!
    // A small place gets fewer rows and a nearer table.
    const small = q.r < 2.6
    const rows = small ? 4 : 6
    yield
    const free = h.hold(q)
    // The arch stands towards the church, so that the church is behind them in the picture.
    const turn = church ? atan2(church.y - q.y, church.x - q.x) : h.rng.next() * 2 * PI
    const [fx, fy] = [cos(turn), sin(turn)]
    const [rx, ry] = [-fy, fx]
    // The middle of the layout is a little towards the arch, so the whole of it lies within the clearing.
    const OFF = 0.7
    const at = (a: number, b: number, o: Vector3 = new Vector3()) =>
      o.set(q.x + fx * (a + OFF) + rx * b, q.y + fy * (a + OFF) + ry * b, q.z)
    /** How far below the top of the clearing the ground is, at a place in the layout. */
    const sink = (a: number, b: number) =>
      Math.min(0, (h.ground(q.x + fx * (a + OFF) + rx * b, q.y + fy * (a + OFF) + ry * b) ?? q.z) - q.z)
    const floor = (a: number, b: number) => q.z + sink(a, b)
    const rig = new Group()
    rig.position.set(q.x + fx * OFF, q.y + fy * OFF, q.z)
    rig.rotation.z = turn
    rig.scale.setScalar(0.001)
    group.add(rig)
    const put = (g: BufferGeometry) => {
      const m = h.thing(g)
      rig.add(m)
      return m
    }
    const spread = (
      g: BufferGeometry,
      list: Array<[number, number, number, number]>,
      color: (i: number) => string,
      scale = 1,
    ) => {
      const m = h.many(g, list.length)
      list.forEach(([x, y, z, a], i) => {
        m_.compose(v_.set(x, y, z), q_.setFromAxisAngle(Z, a), s_.setScalar(scale))
        m.setMatrixAt(i, m_)
        m.setColorAt(i, c_.set(color(i)))
      })
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) {
        m.instanceColor.needsUpdate = true
      }
      rig.add(m)
      return m
    }
    yield

    // ------------------------------------------------------------ scenery
    const X = 1.25
    put(arch(h, X, [sink(X, -0.28), sink(X, 0.28)]))
    const seats: Array<{ x: number; y: number }> = []
    for (let row = 0; row < rows; row++) {
      for (const side of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          seats.push({ x: -0.05 - row * 0.27, y: side * (0.24 + k * 0.17) })
        }
      }
    }
    spread(
      chair(),
      seats.map((s) => [s.x, s.y, sink(s.x, s.y), 0]),
      (i) => (i % 5 === 0 ? '#f1ece0' : '#fbf9f3'),
    )
    yield
    // Aisle: a runner, petals on it, bunches at the ends of the first rows.
    const [a0, a1] = [small ? -1.05 : -1.65, 0.85]
    const bits = Math.ceil((a1 - a0) / 0.09)
    /** The highest ground across the runner: cloth lies on the bumps, not in them. */
    const laid = (a: number) =>
      Math.max(...[-0.05, 0, 0.05].flatMap((da) => [-0.1, 0, 0.1].map((b) => sink(a + da, b)))) + 0.012
    put(
      merge(
        Array.from({ length: bits }, (_, i) => {
          const a = a0 + ((i + 0.5) / bits) * (a1 - a0)
          const z = laid(a)
          return merge([
            box(a, 0, z - 0.06, (a1 - a0) / bits + 0.004, 0.2, 0.06, '#f3ebe0'),
            box(a, 0, z - 0.02, (a1 - a0) / bits + 0.004, 0.015, 0.022, '#e8c6cf'),
          ])
        }),
      ),
    )
    yield
    const petals = Array.from({ length: 150 }, () => {
      const on = h.rng.next() < 0.7
      const [a, b] = [
        a0 + 0.05 + h.rng.next() * (a1 - a0 - 0.1),
        on ? (h.rng.next() - 0.5) * 0.3 : (h.rng.next() < 0.5 ? -1 : 1) * (0.14 + h.rng.next() * 0.1),
      ]
      return [a, b, (Math.abs(b) < 0.1 ? laid(a) : sink(a, b)) + 0.006, h.rng.next() * 6.3] satisfies [
        number,
        number,
        number,
        number,
      ]
    })
    spread(paint(new SphereGeometry(0.012, 5, 3).scale(1, 0.7, 0.18), '#ffffff'), petals, (i) =>
      i % 3 !== 0 ? '#fbd0dc' : '#fff6f8',
    )
    const stand = (m: Mesh, a: number, b: number) => {
      m.position.z = sink(a, b)
      return m
    }
    for (const row of [0, 2, 4]) {
      if (row < rows) {
        for (const side of [-1, 1]) {
          yield
          stand(put(bunch(-0.05 - row * 0.27 + 0.02, side * 0.155, h)), -0.05 - row * 0.27 + 0.02, side * 0.155)
        }
      }
    }
    yield
    stand(put(bunch(X - 0.05, -0.43, h)), X - 0.05, -0.43)
    stand(put(bunch(X - 0.05, 0.43, h)), X - 0.05, 0.43)
    yield
    // A table with a cake.
    const T = { x: 0.1, y: small ? 1.4 : 1.78 }
    const tiers = [
      [0.052, 0.04, '#fff7ee'],
      [0.04, 0.036, '#f7d5df'],
      [0.028, 0.032, '#fff7ee'],
    ] as const
    let hz = 0.162
    const cake: Array<BufferGeometry> = [
      paint(new CylinderGeometry(0.07, 0.06, 0.012, 14).rotateX(PI / 2).translate(T.x, T.y, 0.162), '#e9e4da'),
    ]
    for (const [r, t, c] of tiers) {
      cake.push(paint(new CylinderGeometry(r, r, t, 16).rotateX(PI / 2).translate(T.x, T.y, hz + 0.006 + t / 2), c))
      hz += t
    }
    cake.push(ball(0.011, T.x, T.y, hz + 0.018, '#d6283f'), ball(0.01, T.x + 0.018, T.y, hz + 0.004, '#e8e0cf', 0.4))
    for (let i = 0; i < 12; i++) {
      cake.push(
        ball(0.008, T.x + cos((i / 12) * 2 * PI) * 0.05, T.y + sin((i / 12) * 2 * PI) * 0.05, 0.19, BLOOM[i % 6]!),
      )
    }
    const table = put(
      merge([
        box(T.x, T.y, 0.1, 1.1, 0.26, 0.06, '#fffdf8'),
        box(T.x, T.y, 0.15, 1.1, 0.26, 0.012, '#fffdf8'),
        box(T.x, T.y, 0, 1.06, 0.24, 0.1, '#f1ece2'),
        ...[-0.42, 0.42].flatMap((d) => [
          rod(0.016, T.x + d, T.y, 0.162, 0.2, '#cfe3ee'),
          ball(0.022, T.x + d, T.y, 0.215, BLOOM[d > 0 ? 2 : 1]!),
          ball(0.016, T.x + d + 0.02, T.y + 0.01, 0.225, LEAF[0]!),
          ball(0.016, T.x + d - 0.02, T.y - 0.01, 0.222, BLOOM[0]!),
        ]),
        ...[-0.3, -0.18, 0.18, 0.3].flatMap((d, i) => [
          paint(
            new CylinderGeometry(0.012, 0.01, 0.026, 8)
              .rotateX(PI / 2)
              .translate(T.x + d, T.y + (i % 2 !== 0 ? 0.07 : -0.07), 0.175),
            '#e7f0f4',
          ),
        ]),
        ...cake,
      ]),
    )
    table.position.z = Math.min(sink(T.x - 0.55, T.y), sink(T.x + 0.55, T.y), sink(T.x, T.y))
    yield
    // A sign on legs, for those arriving.
    const sign = cloth(
      h,
      board(
        ['6 H7  +  6 m6', 'FIT FOR EACH OTHER'],
        1024,
        640,
        '#fbf7ef',
        '#4a3a3a',
        '#d9a7b5',
        '700 #px Georgia, serif',
      ),
      false,
    )
    const sheet = new Mesh(new PlaneGeometry(0.3, 0.19).rotateX(PI / 2).rotateZ(-PI / 2), sign)
    const [sx, sy] = small ? [-0.75, -0.8] : [-1.28, -0.86]
    const sz = sink(sx, sy)
    sheet.position.set(sx, sy, 0.22 + sz)
    sheet.rotation.z = 0.5
    sheet.castShadow = true
    rig.add(sheet)
    put(
      merge([
        box(sx - 0.045, sy + 0.085, sz, 0.012, 0.012, 0.2, '#7a5a3c'),
        box(sx + 0.045, sy - 0.085, sz, 0.012, 0.012, 0.2, '#7a5a3c'),
      ]),
    )
    yield* h.ready(sheet)

    // ------------------------------------------------------------ doves
    const [bodies, wingsR, wingsL] = [h.many(dove(), 14), h.many(wing(1), 14), h.many(wing(-1), 14)]
    for (const m of [bodies, wingsR, wingsL]) {
      m.instanceMatrix.setUsage(DynamicDrawUsage)
      rig.add(m)
    }
    const doves: Array<Dove> = Array.from({ length: 14 }, (_, i) => {
      const u = 0.12 + (i / 13) * 0.76
      const a = PI * (1 - u)
      const to = h.rng.next() * 2 * PI
      return {
        i,
        x: X,
        y: 0.29 * cos(a),
        z: TOP + 0.29 * sin(a) + 0.002,
        face: i % 2 !== 0 ? 0 : PI,
        delay: h.rng.next() * 0.9,
        to,
        ring: 0.2 + h.rng.next() * 0.35,
        ang: h.rng.next() * 2 * PI,
      }
    })
    const bird = (d: Dove, a: number, o: Vector3) => {
      if (a < 0) {
        return o.set(d.x, d.y, d.z)
      }
      const away = Math.pow(Math.max(0, a - 1.6), 1.25) * 0.28
      const R = d.ring * smooth(0, 3, a)
      return o.set(
        X + cos(d.ang + a * 1.1) * R + cos(d.to) * away,
        d.y * (1 - smooth(0, 1.5, a)) + sin(d.ang + a * 1.1) * R + sin(d.to) * away,
        d.z + 0.05 * a + 0.12 * a * smooth(0, 4, a) + away * 0.1,
      )
    }
    const a_ = new Vector3()
    const b_ = new Vector3()
    yield

    // ------------------------------------------------------------ people
    const world = h.w.towns[0]!
    interface Pose {
      x: number
      y: number
      face: number
      does: Move
      who?: string | undefined
      cast?: number | undefined
      ink?: Partial<Palette> | undefined
      tall?: number | undefined
    }
    const list: Array<Pose> = []
    const face = (a: number) => turn + a
    const pastel = () => PASTEL[Math.floor(h.rng.next() * PASTEL.length)]!
    const dress = (): Pose['ink'] => {
      const c = pastel()
      return { top: c, legs: c }
    }
    const suit = (): Pose['ink'] => {
      const c = DARK[Math.floor(h.rng.next() * DARK.length)]!
      return { over: c, legs: c }
    }
    // The couple, face to face, and who marries them.
    list.push({
      x: X - 0.45,
      y: -0.1,
      face: face(PI / 2),
      does: 'stand',
      cast: SUIT_HE,
      ink: { over: '#1d2129', legs: '#1d2129', top: '#fafafa', shoes: '#15171b' },
      tall: 1.03,
    })
    list.push({
      x: X - 0.45,
      y: 0.1,
      face: face(-PI / 2),
      does: 'stand',
      cast: GOWN >= 0 ? GOWN : undefined,
      ink: { top: '#ffffff', legs: '#ffffff', hat: '#ffffff', shoes: '#ffffff', skin: '#e6b48d', hair: '#4a2a18' },
      tall: 0.98,
    })
    list.push({
      x: X - 0.1,
      y: 0,
      face: face(PI),
      does: 'talk',
      cast: SUIT_HE,
      ink: { over: '#efe6d2', legs: '#efe6d2', top: '#efe6d2' },
      tall: 1.0,
    })
    // Guests who sit; the first rows are full.
    const order = seats.map((s, i) => ({ s, k: (i < 12 ? -1 : 0) + h.rng.next() * 0.9 })).sort((a, b) => a.k - b.k)
    const sat = order.slice(0, 26).map((o) => o.s)
    for (const s of sat) {
      const m = h.rng.next()
      const kid = m < 0.1
      list.push({
        x: s.x,
        y: s.y,
        face: face(0),
        does: 'sit',
        ...(kid
          ? { who: h.rng.next() < 0.5 ? 'kid he' : 'kid she', tall: 0.92 }
          : m < 0.4
            ? { cast: SUIT_HE, ink: suit() }
            : m < 0.62
              ? { cast: SUIT_SHE, ink: dress() }
              : m < 0.8 && GOWN >= 0
                ? { cast: GOWN, ink: dress() }
                : SKIRTS.length !== 0
                  ? { cast: SKIRTS[Math.floor(h.rng.next() * SKIRTS.length)], ink: dress() }
                  : {}),
      })
    }
    // Standing guests at the table and by the aisle.
    for (let i = 0; i < 6; i++) {
      list.push({
        x: T.x - 0.5 + i * 0.2 + (i % 2) * 0.03,
        y: T.y + 0.3 + (i % 2) * 0.05,
        face: face(-PI / 2),
        does: i % 3 !== 0 ? 'talk' : 'stand',
        ...(i % 2 !== 0 ? { cast: SUIT_HE, ink: suit() } : { cast: SUIT_SHE, ink: dress() }),
      })
    }
    list.push({
      x: X - 0.75,
      y: 0.32,
      face: face(PI + 0.4),
      does: 'stand',
      who: 'kid she',
      ink: { top: '#fbe1e8', legs: '#fbe1e8' },
      tall: 0.95,
    })
    yield
    const { list: people, home } = world.march(
      list.map((p) => ({
        x: at(p.x, p.y).x,
        y: at(p.x, p.y).y,
        z: floor(p.x, p.y) - (p.does === 'sit' ? 0.02 : 0),
        h: p.face,
        does: p.does,
        who: p.who,
        cast: p.cast,
        ink: p.ink,
        tall: p.tall ?? 0.96 + 0.08 * h.rng.next(),
      })),
    )
    const [groom, bride] = [people[0]!, people[1]!]
    const guests = people.map((e, i) => ({
      e,
      bx: e.x,
      by: e.y,
      on: 0.3 + h.rng.next() * 3.2,
      off: 83 + h.rng.next() * 8,
      cheer: 40.5 + h.rng.next() * 1.8,
      stand: h.rng.next() < 0.4,
      wave: (h.rng.next() < 0.5 ? 'cheer' : 'wave') as Move,
      seated: list[i]!.does === 'sit',
    }))
    for (const g of guests) {
      g.e.who.grown = 0
    }
    yield

    // ------------------------------------------------------------ the car
    const lanes = h.w.sim.net.lanes.filter((l) => !l.turn)
    const park = at(small ? -2.0 : -2.7, 0)
    const out = at(small ? -3.2 : -3.9, 0)
    park.z = h.ground(park.x, park.y) ?? q.z
    out.z = h.ground(out.x, out.y) ?? q.z
    let street: Vector3 | null = null
    let gap = 28
    for (const l of lanes) {
      for (const p of l.lane.path.pts) {
        const d = hypot(p[0] - out.x, p[1] - out.y)
        if (d > 2.6 && d < gap) {
          gap = d
          street = new Vector3(p[0], p[1], p[2])
        }
      }
    }
    yield
    const wheels = street ? car() : null
    yield
    const rear = new Mesh()
    const auto = wheels ? h.thing(wheels) : null
    const tag = wheels
      ? cloth(h, board(['JUST MARRIED'], 1024, 200, '#fffaf0', '#c2185b', '#f2a1ba', '700 #px Georgia, serif'), false)
      : null
    const flag = tag ? new Mesh(new PlaneGeometry(0.2, 0.04).rotateX(PI / 2).rotateZ(PI / 2), tag) : null
    const cans = wheels
      ? h.many(paint(new CylinderGeometry(0.014, 0.014, 0.03, 8).rotateX(PI / 2), '#ffffff'), 7)
      : null
    const strings = wheels ? h.many(box(0.5, 0, 0, 1, 0.002, 0.002, '#e9e9e9'), 7) : null
    const vehicle = auto && flag && cans && strings ? { auto, flag, cans, strings } : null
    if (vehicle) {
      rear.add(vehicle.auto, vehicle.flag)
      vehicle.flag.position.set(-0.43, 0, 0.17)
      vehicle.flag.castShadow = true
      for (let i = 0; i < 7; i++) {
        vehicle.cans.setColorAt(
          i,
          c_.set(['#cfd6df', '#e7b8c4', '#f6e3a3', '#b9d4f6', '#cde8c1', '#d9c4f0', '#f4c9a8'][i]!),
        )
      }
      for (const m of [vehicle.cans, vehicle.strings]) {
        m.instanceMatrix.setUsage(DynamicDrawUsage)
      }
      rear.scale.setScalar(0)
      group.add(rear, vehicle.cans, vehicle.strings)
      yield* h.ready(rear)
    }
    // Path in: street to the gate, then the last leg along the aisle. Path out: round in a half turn, then back along the same street.
    interface Run {
      pts: Array<[number, number, number]>
      len: Array<number>
    }
    const run = (pts: Array<[number, number, number]>): Run => {
      const len = [0]
      for (let i = 1; i < pts.length; i++) {
        len.push(len[i - 1]! + hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]))
      }
      return { pts, len }
    }
    const into = street
      ? run([
          [street.x, street.y, street.z],
          [out.x, out.y, out.z],
          [park.x, park.y, park.z],
        ])
      : null
    const away = (() => {
      if (!street) {
        return null
      }
      const pts: Array<[number, number, number]> = []
      // Half a turn to the right round the parking place, so that the nose points back out.
      const [R, qx, qy] = [0.32, fy, -fx]
      const [cx, cy] = [park.x + qx * R, park.y + qy * R]
      for (let k = 0; k <= 10; k++) {
        const p = (k / 10) * PI
        pts.push([cx + R * (-qx * cos(p) + fx * sin(p)), cy + R * (-qy * cos(p) + fy * sin(p)), park.z])
      }
      pts.push([street.x, street.y, street.z])
      return run(pts)
    })()
    yield
    h.say('Wedding in the clearing. Please stay off the chairs, they are on a tight fit')

    // ------------------------------------------------------------ the show
    let t = 0
    let kissed = false
    const heart = at(X, 0).setZ(floor(X, 0) + 0.35)
    const GO = 46
    const MOVE = 0.26
    const from = at(X - 0.45, 0)
    const to = at(small ? -1.9 : -2.6, 0.25)
    const walkLen = hypot(to.x - from.x, to.y - from.y)
    const walkH = atan2(to.y - from.y, to.x - from.x)
    const [arrive, wait] = [2.5, 57]
    const inLen = into ? into.len[into.len.length - 1]! : 0
    const inTime = Math.min(20, Math.max(8, inLen / 0.55))
    const outLen = away ? away.len[away.len.length - 1]! : 0
    const pose = (r: Run, s: number, grow: number) => {
      let i = 1
      while (i < r.pts.length - 1 && r.len[i]! < s) {
        i++
      }
      const [a, b] = [r.pts[i - 1]!, r.pts[i]!]
      const u = Math.min(
        1,
        Math.max(0, (s - r.len[i - 1]!) / (r.len[i]! - r.len[i - 1]! !== 0 ? r.len[i]! - r.len[i - 1]! : 1)),
      )
      rear.position.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u)
      rear.rotation.z = atan2(b[1] - a[1], b[0] - a[0])
      rear.scale.setScalar(Math.max(0.001, grow))
    }
    return {
      see: { target: at(0.2, 0).setZ(floor(0.2, 0) + 0.3), distance: 5.6, up: 0.4 },
      update(dt) {
        t += dt
        rig.scale.setScalar(Math.max(0.001, smooth(0, 3.2, t) * (1 - smooth(91, 97, t))))
        for (let i = 0; i < guests.length; i++) {
          const o = guests[i]!
          if (i < 2 && t > GO) {
            continue
          }
          o.e.who.grown = smooth(o.on, o.on + 1.3, t) * (1 - smooth(o.off, o.off + 3, t))
          // Seated guests who stand up to cheer step out between the rows first.
          if (o.seated && o.stand) {
            const up = smooth(o.cheer, o.cheer + 0.9, t) * (1 - smooth(66, 67, t))
            o.e.x = o.bx + fx * 0.11 * up
            o.e.y = o.by + fy * 0.11 * up
            o.e.does = up > 0.5 ? o.wave : 'sit'
          }
        }
        if (!kissed && t > 40) {
          kissed = true
          for (const tint of ['#ffffff', '#fbd0dc', '#f5a9bd', '#ffe8d4']) {
            h.motes.burst('confetti', heart.x, heart.y, heart.z + 0.2, 14, {
              tint,
              wide: 1.2,
              size: 1.2,
              floor: floor(X, 0),
            })
          }
          h.motes.burst('petal', heart.x, heart.y, heart.z + 0.5, 30, { wide: 1.3, floor: floor(X, 0) })
        }
        if (t > 41 && t < 56 && dt > 0 && h.rng.next() < dt * 5) {
          const o = guests[2 + Math.floor(h.rng.next() * Math.min(guests.length - 2, 30))]!
          h.motes.burst('petal', o.e.x, o.e.y, o.e.z + 0.45, 2, { v: [0, 0, 0.5], wide: 0.4, floor: o.e.z })
        }
        // The couple walk down the aisle to the car and get in.
        const s = Math.min(walkLen, Math.max(0, (t - GO) * MOVE))
        const moving = t > GO && s < walkLen - 0.001
        for (const [w, side = 0] of [
          [groom, -0.1],
          [bride, 0.1],
        ] as const) {
          const u = s / walkLen
          w.x = from.x + (to.x - from.x) * u + rx * side
          w.y = from.y + (to.y - from.y) * u + ry * side
          w.z = h.ground(w.x, w.y) ?? w.z
          if (t > GO) {
            w.h = walkH
          }
          w.v = moving ? MOVE : 0
          w.step = (w.step ?? 0) + (moving ? MOVE * dt : 0)
          w.walk = 'walk'
          if (t > GO && !moving) {
            w.who.grown = Math.max(0, w.who.grown - dt * 1.6)
          }
        }
        // Doves, from the arch.
        const age = t - 41
        for (const d of doves) {
          const a = age - d.delay
          bird(d, a, a_)
          bird(d, a + 0.06, b_)
          const flying = smooth(-0.1, 0.15, a)
          const yaw = a < 0 ? d.face : atan2(b_.y - a_.y, b_.x - a_.x)
          const pitch = a < 0 ? 0 : atan2(b_.z - a_.z, hypot(b_.x - a_.x, b_.y - a_.y))
          q_.setFromAxisAngle(Z, yaw)
          r_.setFromAxisAngle(Y, -pitch)
          q_.multiply(r_)
          m_.compose(a_, q_, s_.setScalar(1.6 * (1 - smooth(13, 19, a))))
          bodies.setMatrixAt(d.i, m_)
          const flap = flying * sin(a * 16 + d.i) * 0.75 + 0.18 * (1 - flying)
          for (const [m, sd] of [
            [wingsR, 1],
            [wingsL, -1],
          ] as const) {
            t_.makeRotationX(sd * flap).scale(s_.set(1, 0.42 + 0.58 * flying, 1))
            n_.copy(m_).multiply(HINGE).multiply(t_)
            m.setMatrixAt(d.i, n_)
          }
        }
        for (const m of [bodies, wingsR, wingsL]) {
          m.instanceMatrix.needsUpdate = true
        }
        // The car comes, waits, and leaves with cans.
        if (vehicle && into && away) {
          let going = false
          if (t > arrive && t < wait) {
            const u = Math.min(1, (t - arrive) / inTime)
            pose(into, inLen * (1 - Math.pow(1 - u, 1.7)), smooth(0, 1.4, t - arrive))
            going = u < 1
          } else if (t >= wait) {
            const e = t - wait
            const s2 = Math.min(outLen, e * (0.3 + 0.03 * e))
            pose(away, s2, 1 - smooth(outLen - 1.2, outLen, s2))
            going = s2 < outLen
          }
          const sc = rear.scale.x
          const sw = going ? 1 : 0
          const [ch, sh] = [cos(rear.rotation.z), sin(rear.rotation.z)]
          for (let i = 0; i < 7; i++) {
            const back = (0.48 + i * 0.055) * sc
            const side = sin(t * 5 + i * 1.7) * 0.03 * sw * sc
            const lift = abs(sin(t * 9 + i * 2.3)) * 0.02 * sw
            v_.set(
              rear.position.x - ch * back - sh * side,
              rear.position.y - sh * back + ch * side,
              rear.position.z + (0.012 + lift) * sc,
            )
            q_.setFromAxisAngle(Z, rear.rotation.z + t * 3 * sw + i)
            m_.compose(v_, q_, s_.setScalar(sc))
            vehicle.cans.setMatrixAt(i, m_)
            // A string from the bumper to the can.
            a_.set(rear.position.x - ch * 0.42 * sc, rear.position.y - sh * 0.42 * sc, rear.position.z + 0.07 * sc)
            b_.copy(v_).sub(a_)
            const long = or(b_.length(), 0.001)
            q_.setFromUnitVectors(o_, b_.multiplyScalar(1 / long))
            m_.compose(a_, q_, s_.set(long, sc, sc))
            vehicle.strings.setMatrixAt(i, m_)
          }
          vehicle.cans.instanceMatrix.needsUpdate = true
          vehicle.strings.instanceMatrix.needsUpdate = true
        }
        return t < 98
      },
      pick: (ray, wall) =>
        near(ray, wall, heart, 0.7, {
          icon: 'heart',
          tone: 'rose',
          title: 'Wedding',
          sub: '6 H7 weds 6 m6',
          text: '"Interference fit, till press do us part."',
        }),
      end() {
        home()
        free()
        sign.map?.dispose()
        sign.dispose()
        tag?.map?.dispose()
        tag?.dispose()
      },
    }
  },
}
