import { isMesh } from '../../../../core/surface'
import { type BufferGeometry, Group, InstancedMesh, Matrix4, Color, type Object3D } from 'three'
import { moverMaterial } from '../../render/kit'
import { noseGeometry, wagonGeometry } from '../../render/models'
import type { World } from '../../world/world'
import { Bag } from './bits'
import { Doll } from './doll'
import type { Look } from '../../people/look'
import type { IconName, Tone } from '../../../../core/icons'

/*
 * What you can sit on, stand on or steer, built to be looked at from right behind. Metres, x forward, wheels on z = 0.
 */

export type Kind =
  | 'bike'
  | 'car'
  | 'van'
  | 'snow'
  | 'boat'
  | 'sport'
  | 'bus'
  | 'heli'
  | 'train'
  | 'taxi'
  | 'lorry'
  | 'ambulance'
  | 'tuk'
  | 'digger'
/** A local one, with a shape of its own. */
export interface Own {
  name: string
  near: () => BufferGeometry
}
/** A local one may have three wheels where others have four. */
export const kindOf = (kind: Kind | 'boat' | 'train', own?: Own): Kind =>
  own && /tuk|three-wheel/i.test(own.name) ? 'tuk' : kind
export interface Spec {
  name: string
  icon: IconName
  tone?: Tone
  len: number
  wid: number
  /** City units a second, and a second squared. */
  top: number
  acc: number
  turn: number
  grip: number
  /** Grip with the handbrake on. */
  slide: number
  /** How far the camera stays back and how high it looks. */
  far: number
  lift: number
  hop?: number
  /** Off the road: part of `top`. */
  rough: number
  says: string
}
export const SPECS: Record<Kind, Spec> = {
  bike: {
    name: 'Bicycle',
    icon: 'bicycle',
    len: 1.8,
    wid: 0.6,
    top: 4.3,
    acc: 3.2,
    turn: 3.0,
    grip: 10,
    slide: 2.6,
    far: 1.95,
    lift: 0.34,
    hop: 1.35,
    rough: 0.8,
    says: 'Space hops. Knees are extra',
  },
  snow: {
    name: 'Snowmobile',
    icon: 'snowflake',
    len: 2.9,
    wid: 1.1,
    top: 6.3,
    acc: 5.2,
    turn: 2.5,
    grip: 3.6,
    slide: 1.3,
    far: 2.5,
    lift: 0.34,
    rough: 1.12,
    says: 'Best where there is no road',
  },
  car: {
    name: 'Hatchback',
    icon: 'car',
    len: 3.9,
    wid: 1.72,
    top: 5.6,
    acc: 4.3,
    turn: 2.5,
    grip: 8,
    slide: 1.5,
    far: 2.65,
    lift: 0.36,
    rough: 0.72,
    says: 'Third set of inserts. First set of brakes',
  },
  taxi: {
    name: 'Taxi',
    icon: 'taxi',
    len: 3.9,
    wid: 1.72,
    top: 5.9,
    acc: 4.6,
    turn: 2.6,
    grip: 7.4,
    slide: 1.4,
    far: 2.65,
    lift: 0.36,
    rough: 0.72,
    says: 'The meter is a caliper',
  },
  van: {
    name: 'Delivery van',
    icon: 'van',
    len: 5,
    wid: 1.95,
    top: 4.9,
    acc: 3.6,
    turn: 2.2,
    grip: 6.4,
    slide: 1.4,
    far: 3.1,
    lift: 0.46,
    rough: 0.7,
    says: 'Fragile means thrown underhand',
  },
  lorry: {
    name: 'Truck',
    icon: 'truck',
    len: 7,
    wid: 2.3,
    top: 4.5,
    acc: 2.7,
    turn: 1.8,
    grip: 7,
    slide: 1.7,
    far: 3.9,
    lift: 0.6,
    rough: 0.7,
    says: 'Wide load. Wide turns. Wide smile',
  },
  ambulance: {
    name: 'Ambulance',
    icon: 'ambulance',
    len: 5.2,
    wid: 2,
    top: 6.1,
    acc: 4.4,
    turn: 2.35,
    grip: 7,
    slide: 1.5,
    far: 3.2,
    lift: 0.48,
    rough: 0.72,
    says: 'Somebody measured with their thumb',
  },
  bus: {
    name: 'Bus',
    icon: 'bus',
    len: 10,
    wid: 2.5,
    top: 4.5,
    acc: 2.5,
    turn: 1.6,
    grip: 7,
    slide: 1.3,
    far: 4.9,
    lift: 0.7,
    rough: 0.6,
    says: 'Number 0. Nobody knows where it used to go',
  },
  sport: {
    name: 'Boreghini',
    icon: 'car-profile',
    len: 4.3,
    wid: 1.9,
    top: 8.4,
    acc: 7.2,
    turn: 2.6,
    grip: 8.4,
    slide: 1.35,
    far: 2.7,
    lift: 0.32,
    rough: 0.6,
    says: '0 to 60 before you have read the speed limit',
  },
  tuk: {
    name: 'Tuk-tuk',
    icon: 'moped',
    len: 2.9,
    wid: 1.45,
    top: 4.4,
    acc: 4.8,
    turn: 3.5,
    grip: 5,
    slide: 1.1,
    far: 2.2,
    lift: 0.36,
    rough: 0.66,
    says: 'Three wheels. Two of them at a time',
  },
  digger: {
    name: 'Digger',
    icon: 'tractor',
    len: 4.4,
    wid: 2.3,
    top: 2.3,
    acc: 3.4,
    turn: 1.7,
    grip: 16,
    slide: 16,
    far: 3.3,
    lift: 0.6,
    rough: 1,
    says: 'Stand still and hold Space: it digs',
  },
  boat: {
    name: 'Speedboat',
    icon: 'boat',
    len: 4.6,
    wid: 1.8,
    top: 6.6,
    acc: 4,
    turn: 2.0,
    grip: 2.4,
    slide: 1,
    far: 3.1,
    lift: 0.4,
    rough: 0.16,
    says: 'Also goes on land. Not so you would notice',
  },
  heli: {
    name: 'Helicopter',
    icon: 'drone',
    len: 6,
    wid: 2.2,
    top: 9,
    acc: 5.4,
    turn: 2.1,
    grip: 1.5,
    slide: 1.5,
    far: 4.3,
    lift: 0.5,
    rough: 1,
    says: 'Space up, C down. Z is just another axis',
  },
  train: {
    name: 'The Rim Express',
    icon: 'train',
    len: 18,
    wid: 3,
    top: 12,
    acc: 2.4,
    turn: 0,
    grip: 9,
    slide: 9,
    far: 7,
    lift: 0.9,
    rough: 1,
    says: 'Steering is included in the rail',
  },
}

/** What pulls it, what it says when asked to make way, and how it goes. For the locals: nobody expects a hatchback from an ox. */
type Voice = 'moo' | 'woof' | 'squish' | 'bell' | 'siren' | 'tune' | 'deep'
interface Manner {
  voice?: Voice
  /** Nothing that burns. */ quiet?: boolean
  spec?: Partial<Spec>
}
const MANNERS: Array<[RegExp, Manner]> = [
  [/ox cart|buffalo/i, { voice: 'moo', quiet: true, spec: { top: 2.4, acc: 2, turn: 2, grip: 9, rough: 0.95 } }],
  [
    /dog sled/i,
    { voice: 'woof', quiet: true, spec: { top: 6, acc: 5, turn: 2.7, grip: 3.2, slide: 1.1, rough: 1.15 } },
  ],
  [/snail/i, { voice: 'squish', quiet: true, spec: { top: 1.5, acc: 1.1, turn: 1.5, grip: 20, slide: 20, rough: 1 } }],
  [
    /rickshaw|gem cart|rollaway|hot dog|cargo|kilt/i,
    { voice: 'bell', quiet: true, spec: { top: 3.6, turn: 3, grip: 6, slide: 1.8 } },
  ],
  [/fire engine/i, { voice: 'siren', spec: { top: 5.8, acc: 3.9, turn: 2.1 } }],
  [/patrol/i, { voice: 'siren', spec: { top: 6.6, acc: 5.6 } }],
  [/ice cream|jingle/i, { voice: 'tune' }],
  [/tractor|traction|forklift|drill|plow/i, { voice: 'deep', spec: { top: 2.9, acc: 3, turn: 2.6, rough: 0.95 } }],
  [/snowcat|crawler|snowmobile/i, { spec: { grip: 3.8, slide: 1.4, rough: 1.12 } }],
  [/buggy|kart|jeep|safari|mud/i, { spec: { acc: 5.6, turn: 2.8, grip: 6.4, slide: 1.2, rough: 0.98 } }],
]
export const manner = (own?: Own): Manner =>
  (own !== undefined ? MANNERS.find(([k]) => k.test(own.name))?.[1] : undefined) ?? {}
export interface Model {
  group: Group
  /** Leans and dips; the wheels stay down. */
  body: Object3D
  /** Turn as they roll; the front ones steer too. */
  rolls: Array<{ o: Object3D; r: number; front: boolean }>
  spins: Array<{ o: Object3D; v: number }>
  doll: Doll | null
  /** The brake lights. */
  stop: Object3D | null
  end: () => void
}
const DARK = '#1b2330'
const TIRE = '#23252a'
const STEEL = '#c4cad2'
/** A side view, pulled out to a width. */
const side = (
  b: Bag,
  p: Array<[number, number]>,
  w: number,
  color: string,
  s: 'matte' | 'gloss' | 'metal' | 'glass' = 'gloss',
  bevel = 0.05,
) => b.cut(p, -bevel, w, color, s, { rx: Math.PI / 2, y: w / 2 - bevel, bevel })
const wheel = (r: number, w: number, rim = STEEL) => {
  const b = new Bag()
  b.tin(0, 0, -w / 2, r, w, TIRE, 'matte', { rx: 0, n: 26 }).tin(
    0,
    0,
    -w / 2 - 0.006,
    r * 0.62,
    w + 0.012,
    rim,
    'metal',
    { n: 18 },
  )
  for (let i = 0; i < 5; i++) {
    b.box(
      Math.cos(i * 1.257) * r * 0.3,
      Math.sin(i * 1.257) * r * 0.3,
      -w / 2 - 0.016,
      r * 0.5,
      r * 0.13,
      w + 0.032,
      '#eef1f5',
      'metal',
      { rz: 0, r: 0 },
    )
  }
  const g = b.done(true, 1)
  for (const c of g.children) {
    if (isMesh(c)) {
      c.geometry.rotateX(Math.PI / 2)
    }
  }
  return g
}

export const model = (kind: Kind, look: Look, world: World, color?: string, own?: Own): Model => {
  const group = new Group()
  const body = new Group()
  group.add(body)
  const m: Model = { group, body, rolls: [], spins: [], doll: null, stop: null, end: () => m.doll?.end() }
  if (own) {
    // Made for the streets of this city, and in city measure already.
    const mat = moverMaterial(world.u)
    const w = new InstancedMesh(own.near(), mat, 1)
    w.setMatrixAt(0, new Matrix4())
    w.setColorAt(0, new Color(color ?? '#5a4a9c'))
    w.castShadow = w.receiveShadow = true
    w.frustumCulled = false
    w.scale.setScalar(1 / 0.2)
    body.add(w)
    m.end = () => {
      w.geometry.dispose()
      w.dispose()
      mat.dispose()
    }
    return m
  }
  const b = new Bag()
  const wheels = (r: number, w: number, xs: Array<number>, y: number, rim?: string) => {
    for (const [i, x] of xs.entries()) {
      for (const s of [-1, 1]) {
        const o = new Group()
        const q = wheel(r, w, rim)
        o.add(q)
        o.position.set(x, s * y, r)
        group.add(o)
        m.rolls.push({ o: q, r, front: i === 0 })
      }
    }
  }
  const lights = (x0: number, x1: number, y: number, z: number, w = 0.3, h = 0.12) => {
    for (const s of [-1, 1]) {
      b.box(x0, s * y, z, 0.04, w, h, '#fff3cf', 'glow', { r: 0.01, k: 1.5 }).box(
        x1,
        s * y,
        z + 0.04,
        0.04,
        w,
        h,
        '#7a1512',
        'glow',
        { r: 0.01, k: 1 },
      )
    }
    const q = new Bag()
    for (const s of [-1, 1]) {
      q.box(x1 - 0.012, s * y, z + 0.03, 0.05, w + 0.02, h + 0.02, '#ff3322', 'glow', { r: 0.01, k: 2.6 })
    }
    m.stop = q.done(false, 1)
    m.stop.visible = false
    body.add(m.stop)
  }
  const rider = (x: number, z: number, pose: Doll['pose']) => {
    const d = (m.doll = new Doll({ ...look, tall: Math.min(look.tall ?? 1, 1.15) }, 1))
    d.pose = pose
    d.group.position.set(x, 0, z)
    body.add(d.group)
    return d
  }

  if (kind === 'car' || kind === 'taxi') {
    const c = kind === 'taxi' ? '#f0b323' : (color ?? '#4f8f7a')
    side(
      b,
      [
        [-1.9, 0.3],
        [-1.93, 0.75],
        [-1.82, 0.93],
        [0.72, 0.9],
        [1.62, 0.74],
        [1.92, 0.6],
        [1.92, 0.34],
        [1.8, 0.24],
        [-1.8, 0.24],
      ],
      1.68,
      c,
      'gloss',
      0.07,
    )
    side(
      b,
      [
        [-1.76, 0.88],
        [-1.55, 1.4],
        [-0.1, 1.44],
        [0.82, 0.88],
      ],
      1.48,
      DARK,
      'gloss',
      0.05,
    )
    side(
      b,
      [
        [-1.6, 1.36],
        [-1.5, 1.47],
        [-0.1, 1.5],
        [0.02, 1.42],
      ],
      1.44,
      c,
      'gloss',
      0.03,
    )
    for (const s of [-1, 1]) {
      b.box(-0.42, s * 0.735, 0.9, 0.08, 0.03, 0.52, c, 'gloss', { r: 0.005 }).box(
        0.55,
        s * 0.93,
        0.92,
        0.16,
        0.12,
        0.1,
        c,
        'gloss',
      )
      b.box(-0.15, s * 0.845, 0.72, 0.16, 0.02, 0.03, STEEL, 'metal', { r: 0 })
      for (const x of [-1.2, 1.22]) {
        b.tin(x, s * 0.78, 0, 0.4, 0.13, '#14161b', 'matte', { rx: Math.PI / 2 })
      }
    }
    b.box(1.93, 0, 0.32, 0.05, 1.5, 0.14, '#2a2d33')
      .box(-1.95, 0, 0.32, 0.05, 1.5, 0.14, '#2a2d33')
      .box(-1.99, 0, 0.5, 0.02, 0.42, 0.12, '#f6f2e4', 'matte', { r: 0 })
      .box(1.97, 0, 0.45, 0.02, 0.42, 0.1, '#f6f2e4', 'matte', { r: 0 })
    if (kind === 'taxi') {
      b.box(-0.6, 0, 1.5, 0.22, 0.6, 0.16, '#fff0a8', 'glow')
      for (let i = 0; i < 12; i++) {
        for (const s of [-1, 1]) {
          b.box(-1.1 + i * 0.2, s * 0.851, 0.62 + (i % 2) * 0.09, 0.1, 0.01, 0.09, '#1b1b1f', 'matte', { r: 0 })
        }
      }
    } else {
      b.box(-0.7, 0.3, 1.5, 0.9, 0.5, 0.05, '#c9a06a').box(-0.7, 0.3, 1.55, 0.34, 0.3, 0.24, '#d8b684')
    }
    lights(1.86, -1.93, 0.6, 0.6, 0.34, 0.13)
    wheels(0.33, 0.2, [1.22, -1.2], 0.76)
  } else if (kind === 'tuk') {
    const c = color ?? '#2f8f6a'
    side(
      b,
      [
        [-1.35, 0.32],
        [-1.36, 0.8],
        [-1.2, 0.86],
        [-0.1, 0.8],
        [0.0, 0.46],
        [0.62, 0.46],
        [0.74, 0.98],
        [1.12, 0.92],
        [1.34, 0.5],
        [1.26, 0.3],
      ],
      1.26,
      c,
      'gloss',
      0.05,
    )
    b.box(-0.2, 0, 1.96, 2.1, 1.4, 0.07, '#f0b429', 'gloss', { r: 0.03 })
      .box(-0.2, 0, 1.9, 2.14, 1.44, 0.06, '#c8342a', 'matte', { r: 0.01 })
      .box(-0.85, 0, 0.84, 0.6, 1.14, 0.12, '#c8342a', 'matte', { r: 0.03 })
      .box(-1.18, 0, 0.92, 0.1, 1.14, 0.46, '#c8342a', 'matte', { r: 0.03 })
    b.box(0.86, 0, 1.02, 0.03, 1.1, 0.86, '#bfe0f2', 'glass', { ry: -0.22 }).tin(
      0.62,
      0,
      1.0,
      0.018,
      0.62,
      '#2a2d33',
      'metal',
      { rx: Math.PI / 2 },
    )
    for (const s of [-1, 1]) {
      b.tin(-1.2, s * 0.62, 0.8, 0.028, 1.12, '#23262b', 'metal')
        .tin(0.0, s * 0.62, 0.7, 0.022, 1.22, '#23262b', 'metal')
        .tin(0.72, s * 0.56, 0.95, 0.024, 0.98, '#23262b', 'metal')
      for (let i = 0; i < 7; i++) {
        b.box(-1.05 + i * 0.29, s * 0.715, 1.76, 0.13, 0.012, 0.13, i % 2 !== 0 ? '#f6f2e4' : '#e07a3f', 'matte', {
          r: 0,
          rx: s * 0.1,
        })
      }
    }
    b.box(-1.37, 0, 0.42, 0.02, 0.4, 0.14, '#f6f2e4', 'matte', { r: 0 }).tin(
      1.34,
      0,
      0.62,
      0.11,
      0.06,
      '#fff3cf',
      'glow',
      { ry: Math.PI / 2, k: 1.6 },
    )
    lights(1.16, -1.36, 0.5, 0.52, 0.16, 0.1)
    wheels(0.27, 0.14, [-0.95], 0.58)
    const o = new Group()
    const q = wheel(0.27, 0.13)
    o.add(q)
    o.position.set(1.0, 0, 0.27)
    group.add(o)
    m.rolls.push({ o: q, r: 0.27, front: true })
    for (const w of m.rolls.slice(0, 2)) {
      w.front = false
    }
    rider(0.22, 0, 'sit')
  } else if (kind === 'digger') {
    const c = color ?? '#f0b429'
    for (const s of [-1, 1]) {
      b.cut(
        [
          [-1.5, 0.3],
          [-1.3, 0.06],
          [1.3, 0.06],
          [1.5, 0.3],
          [1.3, 0.56],
          [-1.3, 0.56],
        ],
        -0.03,
        0.46,
        '#23252a',
        'matte',
        { rx: Math.PI / 2, y: s * 0.86 + 0.2, bevel: 0.04 },
      )
      for (let i = 0; i < 6; i++) {
        b.tin(-1.2 + i * 0.48, s * 0.86, 0.31 - 0.265, 0.17, 0.53, '#4a4f58', 'metal', { rx: Math.PI / 2 })
      }
      for (let i = 0; i < 11; i++) {
        b.box(-1.25 + i * 0.25, s * 0.86, 0.56, 0.07, 0.48, 0.04, '#33363d', 'matte', { r: 0 })
      }
    }
    b.box(-0.1, 0, 0.5, 1.7, 1.3, 0.22, '#33363d')
      .box(-0.55, 0, 0.72, 1.5, 1.9, 0.72, c, 'gloss', { r: 0.12 })
      .box(-1.28, 0, 0.74, 0.24, 1.94, 0.62, '#33363d', 'matte', { r: 0.06 })
      .tin(-0.9, -0.6, 1.44, 0.06, 0.36, STEEL, 'metal')
    b.box(0.3, 0.45, 0.76, 1.1, 0.92, 0.5, c, 'gloss', { r: 0.06 })
      .box(0.3, 0.45, 1.26, 1.0, 0.86, 0.98, '#9fc6d8', 'glass', { r: 0.04 })
      .box(0.26, 0.45, 2.22, 1.14, 0.96, 0.09, c, 'gloss', { r: 0.03 })
    for (const x of [-0.18, 0.78]) {
      for (const y of [0.04, 0.86]) {
        b.box(x, y, 1.24, 0.06, 0.06, 1.0, '#33363d', 'matte', { r: 0 })
      }
    }
    b.box(0.72, 0.45, 2.32, 0.08, 0.6, 0.1, '#fff3cf', 'glow', { r: 0.01, k: 1.5 }).tin(
      -0.1,
      0.45,
      2.31,
      0.08,
      0.14,
      '#ff8f1f',
      'glow',
      { k: 2 },
    )
    lights(1.0, -1.42, 0.5, 0.86, 0.24, 0.1)
    const arm = new Group()
    arm.name = 'boom'
    arm.position.set(0.55, -0.35, 1.0)
    const a1 = new Bag()
      .cut(
        [
          [0, -0.14],
          [0.9, 0.62],
          [1.75, 0.55],
          [1.8, 0.76],
          [0.8, 0.92],
          [-0.1, 0.14],
        ],
        -0.13,
        0.26,
        c,
        'gloss',
        { rx: Math.PI / 2, y: 0.13, bevel: 0.03 },
      )
      .tin(0.35, 0, 0.12, 0.05, 0.8, STEEL, 'metal', { ry: 0.9 })
      .done(true, 1)
    const stick = new Group()
    stick.name = 'stick'
    stick.position.set(1.75, 0, 0.66)
    const a2 = new Bag()
      .box(0, 0, -1.3, 0.2, 0.2, 1.45, c, 'gloss', { r: 0.03 })
      .tin(0.16, 0, -0.9, 0.04, 0.8, STEEL, 'metal')
      .done(true, 1)
    const cup = new Group()
    cup.name = 'bucket'
    cup.position.set(0, 0, -1.3)
    const a3 = new Bag().cut(
      [
        [0.12, 0.05],
        [0.12, -0.3],
        [-0.12, -0.5],
        [-0.46, -0.42],
        [-0.5, -0.32],
        [-0.2, -0.32],
        [-0.06, 0.02],
      ],
      -0.32,
      0.64,
      '#4a4f58',
      'metal',
      { rx: Math.PI / 2, y: 0.32, bevel: 0.02 },
    )
    for (let i = -2; i <= 2; i++) {
      a3.box(-0.54, i * 0.13, -0.42, 0.14, 0.05, 0.05, STEEL, 'metal', { r: 0.004 })
    }
    cup.add(a3.done(true, 1))
    stick.add(a2, cup)
    arm.add(a1, stick)
    body.add(arm)
    const d = rider(0.24, 0.62, 'sit')
    d.group.position.y = 0.45
    d.group.scale.multiplyScalar(0.84)
  } else if (kind === 'sport') {
    const c = color ?? '#e8452c'
    side(
      b,
      [
        [-2.1, 0.34],
        [-2.16, 0.78],
        [-1.9, 0.9],
        [-0.9, 0.86],
        [0.4, 0.74],
        [1.9, 0.46],
        [2.12, 0.3],
        [2.05, 0.17],
        [-1.95, 0.17],
      ],
      1.86,
      c,
      'gloss',
      0.06,
    )
    side(
      b,
      [
        [-1.55, 0.84],
        [-0.85, 1.12],
        [-0.1, 1.13],
        [0.92, 0.66],
      ],
      1.36,
      '#10141c',
      'gloss',
      0.07,
    )
    b.box(-0.45, 0, 1.13, 0.75, 0.9, 0.035, c, 'gloss')
    for (const s of [-1, 1]) {
      b.box(-1.0, s * 0.9, 0.42, 0.7, 0.08, 0.26, '#14161b')
        .box(0.35, s * 0.96, 0.76, 0.14, 0.14, 0.09, c, 'gloss')
        .box(-1.95, s * 0.72, 0.88, 0.1, 0.05, 0.3, '#14161b')
      b.tin(-2.17, s * 0.3, 0.34, 0.07, 0.1, STEEL, 'metal', { ry: Math.PI / 2 })
      for (const x of [-1.28, 1.3]) {
        b.tin(x, s * 0.88, 0.0, 0.4, 0.12, '#0f1116', 'matte', { rx: Math.PI / 2 })
      }
    }
    b.box(-1.98, 0, 1.17, 0.36, 1.86, 0.04, c, 'gloss', { ry: -0.12 })
      .box(0.9, 0, 0.6, 1.4, 0.24, 0.02, '#fff4e4', 'gloss', { r: 0, ry: 0.19 })
      .box(2.1, 0, 0.17, 0.2, 1.7, 0.04, '#14161b')
    lights(1.93, -2.15, 0.64, 0.42, 0.4, 0.07)
    wheels(0.35, 0.28, [1.3, -1.28], 0.86, '#ffd36a')
  } else if (kind === 'van' || kind === 'ambulance') {
    const c = kind === 'van' ? (color ?? '#ece7da') : '#f7f4ec'
    side(
      b,
      [
        [-2.4, 0.3],
        [-2.42, 2.0],
        [-2.3, 2.14],
        [0.9, 2.14],
        [1.3, 1.98],
        [1.95, 1.2],
        [2.4, 1.02],
        [2.46, 0.4],
        [2.35, 0.27],
      ],
      1.86,
      c,
      'gloss',
      0.07,
    )
    side(
      b,
      [
        [0.98, 1.26],
        [1.28, 1.92],
        [1.36, 1.9],
        [1.93, 1.24],
      ],
      1.9,
      DARK,
      'gloss',
      0.02,
    )
    b.box(1.66, 0, 1.24, 0.03, 1.56, 0.86, DARK, 'gloss', { ry: -0.69, r: 0.01 })
    if (kind === 'van') {
      for (const s of [-1, 1]) {
        b.box(-0.75, s * 0.936, 0.95, 2.6, 0.02, 0.62, '#e07a3f', 'matte', { r: 0 })
          .box(-0.75, s * 0.95, 1.2, 1.9, 0.012, 0.12, '#fff4dc', 'matte', { r: 0 })
          .box(-1.4, s * 0.95, 1.02, 0.5, 0.012, 0.1, '#fff4dc', 'matte', { r: 0 })
      }
      b.box(-0.6, 0, 2.14, 2.6, 1.4, 0.05, '#8d9199', 'metal')
        .box(-1.1, 0.2, 2.19, 0.8, 0.7, 0.44, '#c89a62')
        .box(-0.2, -0.2, 2.19, 0.6, 0.6, 0.34, '#d8b684')
    } else {
      for (const s of [-1, 1]) {
        b.box(-0.4, s * 0.936, 0.9, 3.9, 0.02, 0.26, '#e2392c', 'matte', { r: 0 })
          .box(-1.2, s * 0.94, 1.32, 0.16, 0.02, 0.56, '#e2392c', 'matte', { r: 0 })
          .box(-1.2, s * 0.94, 1.52, 0.56, 0.02, 0.16, '#e2392c', 'matte', { r: 0 })
      }
      const q = new Bag()
      q.box(0.5, 0.4, 2.14, 0.24, 0.5, 0.16, '#3f8bff', 'glow', { k: 2.2 })
      const w = new Bag()
      w.box(0.5, -0.4, 2.14, 0.24, 0.5, 0.16, '#3f8bff', 'glow', { k: 2.2 })
      for (const [i, o] of [q, w].entries()) {
        const g = o.done(false, 1)
        g.name = `flash${i}`
        body.add(g)
      }
    }
    for (const s of [-1, 1]) {
      b.box(1.55, s * 1.04, 1.3, 0.1, 0.16, 0.26, '#22252b')
      for (const x of [-1.45, 1.52]) {
        b.tin(x, s * 0.88, 0, 0.44, 0.12, '#14161b', 'matte', { rx: Math.PI / 2 })
      }
    }
    b.box(-2.44, 0, 0.34, 0.03, 0.03, 1.7, '#8d9199', 'matte', { r: 0 })
      .box(2.46, 0, 0.3, 0.06, 1.7, 0.18, '#2a2d33')
      .box(-2.46, 0, 0.26, 0.08, 1.8, 0.14, '#2a2d33')
    lights(2.42, -2.43, 0.7, 0.62, 0.32, 0.18)
    wheels(0.36, 0.22, [1.52, -1.45], 0.84)
  } else if (kind === 'lorry') {
    const c = color ?? '#3f78b8'
    side(
      b,
      [
        [1.5, 0.5],
        [1.5, 2.45],
        [1.65, 2.56],
        [2.7, 2.5],
        [3.36, 1.55],
        [3.45, 0.5],
      ],
      2.14,
      c,
      'gloss',
      0.08,
    )
    b.box(3.08, 0, 1.55, 0.03, 1.86, 1.06, DARK, 'gloss', { ry: -0.61, r: 0.01 })
      .box(-1.0, 0, 0.86, 4.7, 2.3, 2.2, '#f1ede2', 'gloss', { r: 0.05 })
      .box(-1.0, 0, 0.66, 4.8, 1.0, 0.2, '#3a3d44')
    for (const s of [-1, 1]) {
      b.box(-1.0, s * 1.156, 1.5, 3.7, 0.02, 0.9, c, 'matte', { r: 0 })
        .box(2.4, s * 1.08, 1.6, 0.8, 0.02, 0.64, DARK, 'gloss', { r: 0 })
        .box(2.75, s * 1.24, 1.6, 0.1, 0.18, 0.5, '#22252b')
      b.tin(1.36, s * 0.96, 0.7, 0.07, 2.2, STEEL, 'metal')
    }
    b.box(3.48, 0, 0.4, 0.1, 2.1, 0.26, STEEL, 'metal')
    lights(3.47, -3.38, 0.82, 0.74, 0.34, 0.2)
    wheels(0.46, 0.3, [2.5, -1.7, -2.75], 0.98)
  } else if (kind === 'bus') {
    const c = color ?? '#d8533c'
    b.box(0, 0, 0.34, 9.9, 2.44, 2.6, c, 'gloss', { r: 0.16 })
      .box(0.05, 0, 1.4, 9.94, 2.48, 0.92, DARK, 'gloss', { r: 0.1 })
      .box(0, 0, 0.75, 9.93, 2.47, 0.12, '#fff4dc', 'gloss', { r: 0 })
      .box(-1, 0, 2.94, 3, 1.4, 0.24, '#c4c8cf', 'matte')
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        b.box(-3.9 + i * 1.5, s * 1.235, 1.38, 0.1, 0.03, 0.96, c, 'gloss', { r: 0 })
      }
    }
    b.box(4.98, 0, 2.42, 0.03, 1.7, 0.34, '#ffb648', 'glow', { r: 0, k: 1.3 }).box(
      -4.98,
      0,
      2.42,
      0.03,
      0.6,
      0.3,
      '#ffb648',
      'glow',
      { r: 0, k: 1.3 },
    )
    for (const s of [-1, 1]) {
      b.box(4.75, s * 1.4, 1.7, 0.1, 0.16, 0.5, '#22252b')
      for (const x of [-2.9, 3.0]) {
        b.tin(x, s * 1.14, 0, 0.56, 0.12, '#14161b', 'matte', { rx: Math.PI / 2 })
      }
    }
    lights(4.95, -4.96, 0.86, 0.6, 0.36, 0.2)
    wheels(0.48, 0.3, [3.0, -2.9], 1.06)
  } else if (kind === 'bike') {
    const c = color ?? '#2f9e8f'
    const bar = (x0: number, z0: number, x1: number, z1: number, r = 0.022, q = c) => {
      const l = Math.hypot(x1 - x0, z1 - z0)
      b.tin((x0 + x1) / 2, 0, (z0 + z1) / 2 - l / 2, r, l, q, 'gloss', { ry: Math.atan2(x1 - x0, z1 - z0), n: 10 })
    }
    bar(-0.12, 0.3, 0.38, 0.78)
    bar(-0.12, 0.3, -0.26, 0.82)
    bar(-0.22, 0.74, 0.36, 0.8)
    bar(-0.55, 0.34, -0.12, 0.3)
    bar(-0.55, 0.34, -0.24, 0.76)
    bar(0.55, 0.34, 0.36, 0.86)
    bar(0.36, 0.86, 0.31, 1.0, 0.018, STEEL)
    b.box(-0.3, 0, 0.84, 0.26, 0.15, 0.06, '#5a3a26')
      .tin(0.31, 0, 0.98, 0.016, 0.52, STEEL, 'metal', { rx: Math.PI / 2 })
      .box(-0.62, 0, 0.72, 0.4, 0.2, 0.02, STEEL, 'metal')
      .box(-0.62, 0, 0.74, 0.34, 0.3, 0.24, '#d8b684')
    for (const [x, front] of [
      [0.55, true],
      [-0.55, false],
    ] as const) {
      const q = new Bag()
      q.ring(0, 0, 0, 0.32, 0.024, TIRE, 'matte', { rx: Math.PI / 2, n: 36 }).tin(
        0,
        0,
        -0.03,
        0.03,
        0.06,
        STEEL,
        'metal',
        { rx: Math.PI / 2 },
      )
      for (let i = 0; i < 6; i++) {
        q.tin(0, 0, -0.31, 0.004, 0.62, '#dfe3e8', 'metal', { ry: (i * Math.PI) / 6, n: 5 })
      }
      const o = new Group()
      const w = q.done(true, 1)
      o.add(w)
      o.position.set(x, 0, 0.34)
      body.add(o)
      m.rolls.push({ o: w, r: 0.34, front })
    }
    b.box(0.42, 0, 0.8, 0.05, 0.06, 0.06, '#fff3cf', 'glow', { k: 1.5 })
    rider(-0.3, 0.02, 'ride')
  } else if (kind === 'snow') {
    const c = color ?? '#3a67c8'
    side(
      b,
      [
        [-1.35, 0.34],
        [-1.3, 0.62],
        [-0.2, 0.66],
        [0.25, 0.92],
        [0.75, 0.86],
        [1.3, 0.5],
        [1.32, 0.34],
        [0.9, 0.24],
        [-1.1, 0.24],
      ],
      0.62,
      c,
      'gloss',
      0.07,
    )
    b.box(-0.65, 0, 0.62, 1.15, 0.36, 0.16, '#24262c', 'matte', { r: 0.06 })
      .box(-0.45, 0, 0.0, 1.7, 0.42, 0.26, '#1c1e23', 'matte', { r: 0.12 })
      .tin(0.3, 0, 0.96, 0.018, 0.7, '#2a2d33', 'metal', { rx: Math.PI / 2 })
      .box(0.58, 0, 0.86, 0.03, 0.5, 0.34, '#bfe0f2', 'glass', { ry: -0.6 })
    for (const s of [-1, 1]) {
      b.box(1.02, s * 0.46, 0.0, 1.1, 0.15, 0.035, '#e8452c', 'gloss', { r: 0.015 })
        .box(1.6, s * 0.46, 0.06, 0.26, 0.15, 0.03, '#e8452c', 'gloss', { ry: -0.6, r: 0.01 })
        .tin(1.0, s * 0.36, 0.03, 0.025, 0.42, STEEL, 'metal', { rx: s * 0.5 })
    }
    lights(1.25, -1.36, 0.2, 0.5, 0.16, 0.08)
    rider(-0.42, 0.06, 'ride')
  } else if (kind === 'boat') {
    const c = color ?? '#f4f0e4'
    const hull = (k: number): Array<[number, number]> => [
      [2.35 * k, 0],
      [1.7 * k, 0.5 * k],
      [0.8 * k, 0.78 * k],
      [-2.1, 0.8 * k],
      [-2.1, -0.8 * k],
      [0.8 * k, -0.78 * k],
      [1.7 * k, -0.5 * k],
    ]
    b.cut(hull(0.92), -0.16, 0.34, '#c8452f', 'gloss', { bevel: 0.05 })
      .cut(hull(1), 0.14, 0.42, c, 'gloss', { bevel: 0.05 })
      .cut(
        hull(0.86).map(([x, y]) => [Math.min(x, 0.5), y] satisfies [number, number]),
        0.5,
        0.09,
        '#a8703f',
        'matte',
      )
    b.box(0.62, 0, 0.56, 0.05, 1.24, 0.42, '#bfe0f2', 'glass', { ry: -0.5 })
      .box(-0.5, 0, 0.56, 0.5, 1.1, 0.24, '#e07a3f', 'matte', { r: 0.06 })
      .box(-0.74, 0, 0.78, 0.14, 1.1, 0.3, '#e07a3f', 'matte', { r: 0.05 })
      .box(-1.6, 0, 0.56, 0.5, 1.2, 0.2, '#e07a3f', 'matte', { r: 0.06 })
      .box(-2.2, 0, 0.34, 0.34, 0.36, 0.62, '#23262b', 'gloss', { r: 0.08 })
      .box(-2.24, 0, -0.3, 0.12, 0.1, 0.7, STEEL, 'metal')
    b.ring(1.5, 0, 0.72, 0.18, 0.02, STEEL, 'metal')
    const d = rider(-0.5, 0.42, 'sit')
    d.group.position.y = 0
  } else if (kind === 'heli') {
    const c = color ?? '#e8a92c'
    b.ball(0.7, 0, 1.45, 0.98, '#16202c', 'gloss', { sx: 1.25, sy: 0.92 })
      .ball(0.1, 0, 1.5, 0.98, c, 'gloss', { sx: 1.35, sy: 0.96 })
      .box(0.0, 0, 0.62, 1.8, 1.3, 0.24, c, 'gloss', { r: 0.1 })
    b.tin(-2.35, 0, 1.75 - 1.45, 0.24, 2.9, c, 'gloss', { ry: -Math.PI / 2, top: 0.1 })
      .box(-3.75, 0, 1.6, 0.5, 0.06, 0.95, c, 'gloss', { ry: 0.25 })
      .box(-3.4, 0, 1.72, 0.3, 1.1, 0.05, c, 'gloss')
      .box(-0.1, 0, 2.35, 0.9, 0.5, 0.26, '#3a3d44')
      .tin(0, 0, 2.55, 0.06, 0.42, STEEL, 'metal')
    for (const s of [-1, 1]) {
      b.tin(0.1, s * 0.86, 0.08 - 1.4, 0.045, 2.8, '#2a2d33', 'metal', { ry: Math.PI / 2 })
      for (const x of [-0.6, 0.7]) {
        b.tin(x, s * 0.7, 0.08, 0.03, 0.72, '#2a2d33', 'metal', { rx: s * 0.42 })
      }
    }
    b.box(1.75, 0, 0.9, 0.1, 0.2, 0.12, '#fff3cf', 'glow', { k: 1.6 }).box(
      -4.0,
      0,
      2.5,
      0.08,
      0.08,
      0.08,
      '#ff3322',
      'glow',
      { k: 2.4 },
    )
    const r = new Bag()
    for (let i = 0; i < 4; i++) {
      r.box(
        Math.cos((i * Math.PI) / 2) * 1.75,
        Math.sin((i * Math.PI) / 2) * 1.75,
        0,
        i % 2 !== 0 ? 0.2 : 3.4,
        i % 2 !== 0 ? 3.4 : 0.2,
        0.03,
        '#2a2d33',
        'matte',
        { r: 0 },
      )
    }
    r.tin(0, 0, -0.06, 0.16, 0.14, STEEL, 'metal')
    const top = r.done(true, 1)
    top.position.set(0, 0, 2.98)
    body.add(top)
    const t = new Bag()
    t.box(0, 0, -0.55, 0.12, 0.03, 1.1, '#2a2d33', 'matte', { r: 0 }).box(
      0,
      0,
      -0.06,
      1.1,
      0.03,
      0.12,
      '#2a2d33',
      'matte',
      { r: 0 },
    )
    const tail = t.done(false, 1)
    tail.position.set(-3.9, 0.14, 2.0)
    body.add(tail)
    m.spins.push({ o: top, v: 24 }, { o: tail, v: 30 })
  } else {
    // The train is made of the same wagons as all trains here. They are in city measure already; see `Rig`.
    const n = 5
    const mat = moverMaterial(world.u)
    const w = new InstancedMesh(wagonGeometry(), mat, n)
    for (let i = 0; i < n; i++) {
      w.setMatrixAt(i, new Matrix4())
      w.setColorAt(i, new Color(color ?? '#5a4a9c'))
    }
    w.castShadow = w.receiveShadow = true
    w.frustumCulled = false
    w.name = 'wagons'
    const nose = new InstancedMesh(noseGeometry(), mat, 1)
    nose.castShadow = true
    nose.frustumCulled = false
    nose.name = 'nose'
    nose.setMatrixAt(0, new Matrix4())
    group.add(w, nose)
    m.end = () => {
      w.geometry.dispose()
      nose.geometry.dispose()
      mat.dispose()
    }
    return m
  }
  body.add(b.done(true, 1))
  return m
}
