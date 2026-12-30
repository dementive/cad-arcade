import {
  type Vector3,
  type BufferGeometry,
  Color,
  Group,
  type Material,
  Mesh,
  Object3D,
  ShaderMaterial,
  PlaneGeometry,
  type Texture,
  AdditiveBlending,
} from 'three'
import { ball, box, clock, cone, hoop, lathe, lump, MAT, pill, rod, TAU, V, weld, wire, type XYZ } from '../kit'
import type { ArmId, Tier } from '../tables'

/* What every weapon model is built from: the palette, small shape helpers and the Bolts that collect metal, paint and glow. */

export const HUE: Record<ArmId, string> = {
  regret: '#ff5bd1',
  tide: '#2ff0cf',
  tuesday: '#ffc861',
  shy: '#9a6bff',
  choir: '#6db3ff',
  needle: '#ff5638',
}

export interface Mood {
  /** Seconds since it last did its thing. */
  since: number
  /** Where the target is, in the model's own directions. */
  aim: Vector3
  dt: number
  jam: boolean
  /** Seconds until it fires again, when it has something to fire at. */
  until?: number
}
export interface Model {
  root: Group
  /** Turns to the target. */
  head: Object3D
  /** Where things come out of it. */
  muzzle: Object3D
  live: (m: Mood) => void
  dispose: () => void
}

export class Kit {
  readonly root = new Group()
  readonly head = new Group()
  readonly muzzle = new Object3D()
  readonly geometry: Array<BufferGeometry> = []
  readonly own: Array<Material | Texture> = []
  readonly moves: Array<(m: Mood) => void> = []
  readonly hue: string
  readonly tier: Tier
  constructor(hue: string, tier: Tier) {
    this.hue = hue
    this.tier = tier
    this.root.add(this.head)
    this.head.add(this.muzzle)
    // A turned foot that goes a little into the metal, so it sits on round faces too.
    const pips = tier > 3 ? 4 : tier
    this.mesh(
      [
        lump(
          lathe(
            [
              [0.02, -0.25],
              [0.5, -0.25],
              [0.5, 0.08],
              [0.44, 0.14],
              [0.02, 0.14],
            ],
            36,
          ),
          '#2b3150',
        ),
        lump(hoop(0.47, 0.028, 40), '#c9d2ea', [0, 0, 0.1]),
      ],
      MAT.metal,
      this.root,
    )
    // Hazard stripes round the foot, and bolts on its shoulder.
    this.mesh(
      [
        ...Array.from({ length: 24 }, (_, i) =>
          lump(
            box(0.075, 0.03, 0.09),
            i % 2 !== 0 ? '#ffc21a' : '#1a1d2e',
            [Math.cos((i / 24) * TAU) * 0.505, Math.sin((i / 24) * TAU) * 0.505, -0.1],
            [0, 0, (i / 24) * TAU + Math.PI / 2],
          ),
        ),
        ...Array.from({ length: 8 }, (_, i) =>
          lump(rod(0.022, 0.035, undefined, 6), '#9aa3bf', [
            Math.cos((i / 8 + 0.06) * TAU) * 0.43,
            Math.sin((i / 8 + 0.06) * TAU) * 0.43,
            0.15,
          ]),
        ),
      ],
      MAT.paint,
      this.root,
    )
    // A soft pool of its colour on the metal, which brightens when it fires.
    const glow = { value: 0.3 }
    const pool = new ShaderMaterial({
      uniforms: { uK: glow, uC: { value: new Color(hue) } },
      vertexShader:
        'varying vec2 vU; void main(){ vU = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader:
        'uniform float uK; uniform vec3 uC; varying vec2 vU; void main(){ float r = length(vU); gl_FragColor = vec4(uC * (smoothstep(1., .45, r) * .5) * uK, 1.); }',
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    })
    this.adopt(pool)
    const disc = new Mesh(new PlaneGeometry(1.7, 1.7), pool)
    this.geometry.push(disc.geometry)
    disc.position.z = -0.02
    disc.renderOrder = 4
    this.root.add(disc)
    this.moves.push((m) => {
      glow.value = 0.27 + 0.06 * Math.sin(clock.value * 2 + hue.length) + 0.8 * Math.exp(-m.since * 4.5)
    })
    // A slewing ring under the head, with teeth and lights in its colour: it turns as the head tracks.
    this.mesh(
      [
        lump(hoop(0.3, 0.035, 32), '#8d97b8', [0, 0, 0.2]),
        lump(hoop(0.3, 0.012, 32), '#1a1f38', [0, 0, 0.24]),
        ...Array.from({ length: 18 }, (_, i) =>
          lump(
            box(0.045, 0.03, 0.03),
            '#c3cbe0',
            [Math.cos((i / 18) * TAU) * 0.33, Math.sin((i / 18) * TAU) * 0.33, 0.2],
            [0, 0, (i / 18) * TAU],
          ),
        ),
        ...Array.from({ length: 6 }, (_, i) =>
          lump(
            box(0.03, 0.07, 0.025, 0.01),
            '#2a3052',
            [Math.cos((i / 6) * TAU) * 0.3, Math.sin((i / 6) * TAU) * 0.3, 0.255],
            [0, 0, (i / 6) * TAU + Math.PI / 2],
          ),
        ),
      ],
      MAT.metal,
      this.head,
    )
    this.mesh(
      Array.from({ length: 6 }, (_, i) =>
        lump(
          box(0.02, 0.05, 0.016),
          hue,
          [Math.cos((i / 6) * TAU) * 0.3, Math.sin((i / 6) * TAU) * 0.3, 0.273],
          [0, 0, (i / 6) * TAU + Math.PI / 2],
        ),
      ),
      MAT.glow,
      this.head,
    )
    // Panel seams and coloured bands round the foot.
    this.mesh(
      [
        ...Array.from({ length: 12 }, (_, i) =>
          lump(
            box(0.2, 0.008, 0.012),
            '#0e1226',
            [Math.cos((i / 12) * TAU) * 0.36, Math.sin((i / 12) * TAU) * 0.36, 0.135],
            [0, 0, (i / 12) * TAU],
          ),
        ),
        lump(hoop(0.5, 0.012, 40), '#0e1226', [0, 0, -0.03]),
      ],
      MAT.paint,
      this.root,
    )
    this.mesh(
      [
        lump(hoop(0.4, tier > 3 ? 0.035 : 0.022, 40), hue, [0, 0, 0.15]),
        ...Array.from({ length: pips }, (_, i) =>
          lump(ball(0.05, 10), tier > 3 ? '#fff3b0' : '#ffffff', [
            Math.cos((i - (pips - 1) / 2) * 0.42) * 0.5,
            Math.sin((i - (pips - 1) / 2) * 0.42) * 0.5,
            0.11,
          ]),
        ),
      ],
      MAT.glow,
      this.root,
    )
  }
  mesh(parts: Array<BufferGeometry>, material: Material, to: Object3D = this.head, at: XYZ = [0, 0, 0]) {
    const g = parts.length > 1 ? weld(parts) : parts[0]!
    this.geometry.push(g)
    const m = new Mesh(g, material)
    m.position.set(...at)
    m.castShadow = material !== MAT.glow && !(material instanceof ShaderMaterial)
    if (material instanceof ShaderMaterial && material.transparent) {
      m.renderOrder = 6
    }
    to.add(m)
    return m
  }
  group(at: XYZ = [0, 0, 0], to: Object3D = this.head) {
    const g = new Group()
    g.position.set(...at)
    to.add(g)
    return g
  }
  adopt<T extends Material | Texture>(m: T) {
    this.own.push(m)
    return m
  }
  spin(o: Object3D, x: number, y: number, z: number) {
    this.moves.push(({ dt }) => {
      o.rotation.x += x * dt
      o.rotation.y += y * dt
      o.rotation.z += z * dt
    })
  }
  done(): Model {
    const look = V()
    let yaw = 0
    return {
      root: this.root,
      head: this.head,
      muzzle: this.muzzle,
      live: (m) => {
        look.copy(m.aim)
        const to = Math.atan2(look.y, look.x)
        let d = ((((to - yaw + Math.PI) % TAU) + TAU) % TAU) - Math.PI
        if (look.lengthSq() < 1e-6) {
          d = 0
        }
        yaw += d * (1 - Math.exp(-m.dt * 9))
        this.head.rotation.z = yaw
        // Stomped on.
        this.head.rotation.x += ((m.jam ? 0.35 : 0) - this.head.rotation.x) * Math.min(1, m.dt * 8)
        // It breathes when idle, shivers as it winds up, and kicks back when it fires.
        const wind = m.until !== undefined && m.until > 0 && m.until < 0.3 && m.since < 30 ? 1 - m.until / 0.3 : 0
        const kick = Math.exp(-m.since * 13)
        this.head.position.set(
          -0.05 * kick + 0.012 * wind,
          Math.sin(clock.value * 71) * 0.005 * wind,
          Math.sin(clock.value * 1.4 + this.hue.length * 2) * 0.007 + Math.sin(clock.value * 53) * 0.004 * wind,
        )
        this.head.rotation.y = 0.07 * kick - 0.035 * wind
        for (const f of this.moves) {
          f(m)
        }
      },
      dispose: () => {
        this.geometry.forEach((g) => g.dispose())
        this.own.forEach((x) => x.dispose())
      },
    }
  }
}
export const BRASS = '#ffc24d'
export const STEEL = '#c3cbe0'
export const DARK = '#22273f'
export const GUN = '#4a5378'
export const FROST = '#d9f4ff'
export const RED = '#ff3b30'
export const CYAN = '#7fe9ff'

/** Lies along x. */
export const LIE: XYZ = [0, Math.PI / 2, 0]
/** Lies along y. */
export const SIDE: XYZ = [Math.PI / 2, 0, 0]
export const bar = (r: number, len: number, color: string, [x, y, z]: XYZ, n = 18, top = r) =>
  lump(rod(r, len, top, n), color, [x + len / 2, y, z], LIE)
export const ringAt = (r: number, t: number, color: string, at: XYZ, n = 24) => lump(hoop(r, t, n), color, at, LIE)
export const round = (n: number, r: number, turn = 0) =>
  Array.from({ length: n }, (_, i) => [Math.cos((i / n) * TAU + turn) * r, Math.sin((i / n) * TAU + turn) * r] as const)

/** What every one of them can have bolted on. Each takes the metal, the paint and what glows. */
export class Bolts {
  metal: Array<BufferGeometry> = []
  paint: Array<BufferGeometry> = []
  glow: Array<BufferGeometry> = []
  readonly k: Kit
  constructor(k: Kit) {
    this.k = k
  }
  /** A sight on a rail, with this many lenses, looking ahead. */
  scope([x, y, z]: XYZ, len: number, r = 0.075, light = CYAN) {
    this.metal.push(
      bar(r, len, DARK, [x, y, z]),
      bar(r * 1.35, len * 0.24, GUN, [x + len * 0.8, y, z]),
      bar(r * 1.2, len * 0.16, GUN, [x - len * 0.04, y, z]),
      lump(rod(r * 0.3, r * 1.1), STEEL, [x + len * 0.3, y, z + r * 1.3]),
      lump(box(0.05, 0.05, 0.14), STEEL, [x + len * 0.25, y, z - r - 0.05]),
      lump(box(0.05, 0.05, 0.14), STEEL, [x + len * 0.72, y, z - r - 0.05]),
    )
    this.glow.push(
      lump(rod(r * 1.12, 0.012), light, [x + len * 1.045, y, z], LIE),
      lump(rod(r * 0.8, 0.012), RED, [x - len * 0.13, y, z], LIE),
    )
  }
  /** A box of ammunition and the belt that comes out of it. */
  belt(at: XYZ, to: XYZ, light: string, over = 0.25) {
    const [x, y, z] = at
    this.paint.push(lump(box(0.3, 0.17, 0.26, 0.03), GUN, at), lump(box(0.31, 0.18, 0.05), BRASS, [x, y, z + 0.04]))
    const n = 9
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const p: XYZ = [
        x + (to[0] - x) * t,
        y + (to[1] - y) * t,
        z + 0.13 + (to[2] - z - 0.13) * t + Math.sin(t * Math.PI) * over,
      ]
      this.metal.push(lump(box(0.13, 0.035, 0.035), BRASS, p))
      this.glow.push(lump(cone(0.02, 0.07, 6), light, [p[0] + 0.095, p[1], p[2]], LIE))
    }
  }
  /** Cold: a tank with frost on it and a line to where it is needed. */
  tank([x, y, z]: XYZ, to: XYZ, len = 0.34, r = 0.075) {
    this.paint.push(
      lump(pill(r, len), FROST, [x, y, z], LIE),
      lump(
        wire(
          [
            [x, y, z],
            [x * 0.6, y * 0.5, z - 0.02],
            [-0.02, 0, Math.min(z, 0.5)],
          ],
          0.035,
          8,
        ),
        DARK,
      ),
    )
    this.metal.push(
      ringAt(r * 1.1, 0.016, STEEL, [x - len * 0.35, y, z]),
      ringAt(r * 1.1, 0.016, STEEL, [x + len * 0.35, y, z]),
      lump(
        wire(
          [
            [x + len * 0.5, y, z + r],
            [x + len * 0.62, y * 0.9, z + 0.16],
            [to[0], y * 0.6 + to[1] * 0.4, to[2] + 0.12],
            to,
          ],
          0.017,
          18,
        ),
        STEEL,
      ),
    )
  }
  /** Feet out to the sides, on hydraulics. */
  legs(n: number, r: number, turn = Math.PI / n) {
    for (const [x, y] of round(n, 1, turn)) {
      this.metal.push(
        lump(
          wire(
            [
              [x * 0.2, y * 0.2, 0.42],
              [x * r * 0.7, y * r * 0.7, 0.36],
              [x * r, y * r, 0.06],
            ],
            0.032,
            14,
          ),
          STEEL,
        ),
        lump(
          wire(
            [
              [x * 0.3, y * 0.3, 0.2],
              [x * r * 0.92, y * r * 0.92, 0.2],
            ],
            0.022,
            6,
          ),
          BRASS,
        ),
        lump(rod(0.09, 0.05, 0.07), GUN, [x * r, y * r, 0.02]),
      )
    }
  }
  /** Where the finger goes. */
  trigger([x, y, z]: XYZ) {
    this.paint.push(lump(box(0.09, 0.07, 0.2, 0.02), DARK, [x, y, z], [0, 0.3, 0]))
    this.metal.push(lump(hoop(0.05, 0.012, 16), STEEL, [x + 0.09, y, z + 0.06], SIDE))
    this.glow.push(lump(box(0.015, 0.03, 0.07), RED, [x + 0.085, y, z + 0.05]))
  }
  /** A dish on a mast that turns. */
  radar([x, y, z]: XYZ, r: number, mast: number, speed = 2.2) {
    const { k } = this
    this.metal.push(lump(rod(0.025, mast), STEEL, [x, y, z - mast / 2]))
    const g = k.group([x, y, z])
    k.mesh(
      [
        lump(
          lathe(
            [
              [0.02, 0],
              [r * 0.6, r * 0.14],
              [r, r * 0.42],
              [r * 0.95, r * 0.42],
              [r * 0.55, r * 0.18],
              [0.02, 0.03],
            ],
            28,
          ),
          '#e8eefc',
          [0, 0, 0],
          [0, 1.15, 0],
        ),
        lump(rod(0.01, r * 0.7), DARK, [r * 0.32, 0, r * 0.14], [0, 1.15, 0]),
      ],
      MAT.metal,
      g,
    )
    k.mesh([lump(ball(0.03, 8), RED, [r * 0.64, 0, r * 0.29])], MAT.glow, g)
    k.spin(g, 0, 0, speed)
  }
  done() {
    const { k } = this
    if (this.metal.length !== 0) {
      k.mesh(this.metal, MAT.metal)
    }
    if (this.paint.length !== 0) {
      k.mesh(this.paint, MAT.paint)
    }
    if (this.glow.length !== 0) {
      k.mesh(this.glow, MAT.glow)
    }
    return k.done()
  }
}
