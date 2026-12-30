/** Small effects in Build: dust and chips thrown up as things are put down, and the chalk lines that show reach and what is in hand. */

import { BufferGeometry, Color, Group, BufferAttribute, Mesh, ShaderMaterial } from 'three'
import type { Motes } from '../../motes/motes'
import { quick } from '../../render/resolve'
import type { Ground } from './ground'
import { clock } from './matter'

const PAPER = ['#ff9a4c', '#f4d35e', '#e2554a', '#7fc4b8', '#f3f0ea', '#d86fa4']
/** Dust, chips, leaves and stars. */
export class Dust {
  private motes: Motes
  constructor(motes: Motes) {
    this.motes = motes
  }
  /** A single one, where a tool touches. */
  puff(x: number, y: number, z: number, size: number, color: string) {
    this.motes.burst('cloud', x, y, z, 2, { tint: color, size: size * 3, wide: 0.6 })
  }
  /** All round something that has just come down. */
  ring(x: number, y: number, z: number, l: number, d: number, turn: number, much = 1, color = '#d9c9a8') {
    const n = Math.min(54, Math.round((l + d) * 3 * much) + 8)
    const [c, s] = [Math.cos(turn), Math.sin(turn)]
    for (let i = 0; i < n; i++) {
      const t = Math.random() * (l + d) * 2
      const [u, v, a, b] =
        t < l
          ? [t - l / 2, -d / 2, 0, -1]
          : t < l + d
            ? [l / 2, t - l - d / 2, 1, 0]
            : t < 2 * l + d
              ? [t - l - d - l / 2, d / 2, 0, 1]
              : [-l / 2, t - 2 * l - d - d / 2, -1, 0]
      const p = 1.1 + Math.random() * 2
      this.motes.burst('cloud', x + u * c - v * s, y + u * s + v * c, z + 0.08, 1, {
        v: [(a * c - b * s) * p, (a * s + b * c) * p, 0.25],
        tint: color,
        size: 1.3 + Math.random(),
      })
    }
    if (much > 0.7)
      this.motes.burst('pip', x, y, z + 0.5, 5, { wide: Math.max(l, d) * 1.6, size: 0.8, after: 0.12, over: 0.3 })
  }
  leaves(x: number, y: number, z: number, r: number, colors = ['#6f8f3c', '#8aa64a', '#567a34']) {
    for (const tint of colors)
      this.motes.burst('foliage', x, y, z + 0.2, 6, { tint, wide: Math.max(0.8, r * 1.5), floor: z })
  }
  /** Petals and paper, thrown up over a roof. */
  petals(x: number, y: number, z: number, n: number) {
    for (const tint of PAPER) this.motes.burst('party', x, y, z, Math.ceil(n / PAPER.length), { tint })
  }
  chips(x: number, y: number, z: number, n: number, color: string) {
    this.motes.burst('bit', x, y, z, n, { tint: color, floor: z - 0.3 })
  }
  stars(x: number, y: number, z: number, n: number) {
    this.motes.burst('pip', x, y, z, n * 2, { wide: 1.2 })
  }
}

/** What the shader of a line reads, kept here to be changed without looking it up. */
interface Lit {
  uC: { value: Color }
  uA: { value: number }
  uDash: { value: number }
}

/** Lines of light that lie on the ground: how far something reaches, what clicked where, what is in hand. */
export class Chalk {
  readonly group = new Group()
  private lines = new Map<string, { mesh: Mesh<BufferGeometry, ShaderMaterial>; key: string; seen: boolean; u: Lit }>()
  readonly land: Ground
  constructor(land: Ground) {
    this.land = land
  }
  begin() {
    for (const l of this.lines.values()) l.seen = false
  }
  /** `pts`: x, y pairs, or x, y, z with `solid`. */
  line(
    id: string,
    pts: Array<[number, number] | [number, number, number]>,
    color: string,
    alpha: number,
    w = 0.05,
    dash = 0,
    up = 0.1,
  ) {
    const key = `${pts.length}:${pts[0]?.map((v) => v.toFixed(2))}:${pts[Math.floor(pts.length / 2)]?.map((v) => v.toFixed(2))}:${pts[pts.length - 1]?.map((v) => v.toFixed(2))}:${w}:${dash}`
    let l = this.lines.get(id)
    if (!l) {
      const u: Lit = { uC: { value: new Color() }, uA: { value: 0 }, uDash: { value: 0 } }
      const m = quick(
        new ShaderMaterial({
          transparent: true,
          depthWrite: false,
          depthTest: true,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -6,
          uniforms: { ...u, uClock: clock },
          vertexShader:
            'attribute vec2 aS; varying vec2 vS; void main(){ vS = aS; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
          fragmentShader:
            'uniform vec3 uC; uniform float uA, uDash, uClock; varying vec2 vS; void main(){ float a = uA * smoothstep(1., .55, abs(vS.y)); if (uDash > 0.) a *= smoothstep(.0, .12, abs(fract(vS.x / uDash - uClock * .25) - .5) - .18); gl_FragColor = vec4(uC * 1.6, a); }',
        }),
      )
      l = { mesh: new Mesh(new BufferGeometry(), m), key: '', seen: true, u }
      l.mesh.frustumCulled = false
      l.mesh.renderOrder = 8
      this.lines.set(id, l)
      this.group.add(l.mesh)
    }
    l.seen = true
    l.u.uC.value.set(color)
    l.u.uA.value += (alpha - l.u.uA.value) * 0.35
    l.u.uDash.value = dash
    if (l.key === key) return
    l.key = key
    const n = pts.length
    const [pos, s] = [new Float32Array(n * 6), new Float32Array(n * 4)]
    const index: Array<number> = []
    let run = 0
    for (let i = 0; i < n; i++) {
      const [a, b] = [pts[Math.max(0, i - 1)]!, pts[Math.min(n - 1, i + 1)]!]
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
      const d = Math.hypot(dx, dy) || 1
      if (i) run += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1])
      for (const e of [0, 1]) {
        const q = e ? 1 : -1
        const [x, y] = [pts[i]![0] - (dy / d) * w * q, pts[i]![1] + (dx / d) * w * q]
        const o = (i * 2 + e) * 3
        const h = pts[i]!.length > 2 ? (pts[i] as [number, number, number])[2] : this.land.over(x, y)
        pos[o] = x
        pos[o + 1] = y
        pos[o + 2] = (h > -Infinity ? h : this.land.over(pts[Math.max(0, i - 1)]![0], pts[Math.max(0, i - 1)]![1])) + up
        if (!(pos[o + 2]! > -1e6)) pos[o + 2] = i ? pos[o - 4]! : 0
        s[(i * 2 + e) * 2] = run
        s[(i * 2 + e) * 2 + 1] = q
      }
      // Where the ground breaks off the line does not go down the wall.
      if (
        i &&
        Math.max(pos[i * 6 + 2]!, pos[i * 6 + 5]!, pos[i * 6 - 4]!, pos[i * 6 - 1]!) -
          Math.min(pos[i * 6 + 2]!, pos[i * 6 + 5]!, pos[i * 6 - 4]!, pos[i * 6 - 1]!) <
          1.2
      )
        index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2)
    }
    l.mesh.geometry.dispose()
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(pos, 3))
    g.setAttribute('aS', new BufferAttribute(s, 2))
    g.setIndex(index)
    l.mesh.geometry = g
    l.mesh.material.side = 2
  }
  finish() {
    for (const [id, l] of this.lines) {
      if (l.seen) continue
      l.u.uA.value *= 0.7
      if (l.u.uA.value < 0.01) {
        this.group.remove(l.mesh)
        l.mesh.geometry.dispose()
        l.mesh.material.dispose()
        this.lines.delete(id)
      }
    }
  }
}
