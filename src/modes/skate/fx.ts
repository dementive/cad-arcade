// What the skater leaves behind: wheel marks on the floor, scratches along ground edges and a streak behind the board.

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from 'three'
import type { Sim } from './sim'

const a = new Vector3()
const b = new Vector3()
const side = new Vector3()

/** A strip of quads that keeps its last few thousand. */
class Ribbon {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>
  private at = 0
  private last: [Vector3, Vector3] | null = null
  readonly size: number
  private readonly positions: BufferAttribute
  private readonly colors: BufferAttribute
  constructor(size: number, material: MeshBasicMaterial) {
    this.size = size
    const g = new BufferGeometry()
    this.positions = new BufferAttribute(new Float32Array(size * 18), 3)
    this.colors = new BufferAttribute(new Float32Array(size * 24), 4)
    g.setAttribute('position', this.positions)
    g.setAttribute('color', this.colors)
    this.mesh = new Mesh(g, material)
    this.mesh.frustumCulled = false
  }
  lift() {
    this.last = null
  }
  add(left: Vector3, right: Vector3, color: Color, from: number, to: number) {
    if (this.last) {
      const p = this.positions
      const c = this.colors
      const [l, r] = this.last
      ;[l, r, right, l, right, left].forEach((v, i) => {
        p.setXYZ(this.at * 6 + i, v.x, v.y, v.z)
        c.setXYZW(this.at * 6 + i, color.r, color.g, color.b, i === 2 || i > 3 ? to : from)
      })
      p.clearUpdateRanges()
      c.clearUpdateRanges()
      p.addUpdateRange(this.at * 18, 18)
      c.addUpdateRange(this.at * 24, 24)
      p.needsUpdate = c.needsUpdate = true
      this.at = (this.at + 1) % this.size
    }
    this.last = [left.clone(), right.clone()]
  }
  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

const RUBBER = new Color('#1c1722')
const BRIGHT = new Color('#f4f7fb')

/** What you leave behind: wheel marks on the floor, bright scratches along every edge you have ground. */
export class Marks {
  private readonly paint = () =>
    new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    })
  private readonly wheels = [new Ribbon(2600, this.paint()), new Ribbon(2600, this.paint())]
  private readonly scratch = new Ribbon(900, this.paint())
  readonly meshes = [...this.wheels, this.scratch].map((r) => r.mesh)
  private readonly last = new Vector3(1e9, 0, 0)
  private dark = 0
  update(sim: Sim) {
    const riding = sim.mode === 'ride'
    const grinding = sim.mode === 'grind' && !sim.lip
    if (!riding) {
      for (const w of this.wheels) {
        w.lift()
      }
    }
    if (!grinding) {
      this.scratch.lift()
    }
    if (!riding && !grinding) {
      this.last.setX(1e9)
      return
    }
    const moved = this.last.distanceTo(sim.p)
    if (moved < 0.8) {
      return
    }
    if (moved > 8) {
      for (const w of [...this.wheels, this.scratch]) {
        w.lift()
      }
    }
    const dir = a.copy(sim.v).normalize()
    side.crossVectors(sim.up, dir).normalize()
    if (grinding) {
      const w = 0.05 + Math.random() * 0.07
      this.scratch.add(
        b.copy(sim.p).addScaledVector(side, -w).addScaledVector(sim.up, 0.07).clone(),
        sim.p.clone().addScaledVector(side, w).addScaledVector(sim.up, 0.07),
        BRIGHT,
        0.5,
        0.5,
      )
    } else {
      // Rubber comes off when you turn hard, slide or land.
      const was = this.dark
      const drag = Math.abs(dir.dot(sim.nose))
      this.dark = Math.min(
        0.62,
        0.1 +
          (1 - drag) * 1.4 +
          (sim.modeTime < 0.13 ? 0.32 : 0) +
          sim.revert * 1.5 +
          Math.abs(sim.input.x) * 0.07 +
          (sim.input.y < 0 ? 0.25 : 0),
      )
      this.wheels.forEach((r, i) => {
        const o = i !== 0 ? 0.44 : -0.44
        a.copy(sim.p).addScaledVector(side, o).addScaledVector(sim.normal, 0.08)
        r.add(
          b.copy(a).addScaledVector(side, -0.12).clone(),
          a.addScaledVector(side, 0.12).clone(),
          RUBBER,
          was,
          this.dark,
        )
      })
    }
    this.last.copy(sim.p)
  }
  dispose() {
    for (const r of [...this.wheels, this.scratch]) {
      r.dispose()
    }
  }
}

/** A streak behind the board when it is hot, fast or doing something it should not. */
export class Trail {
  private points: Array<{ p: Vector3; up: Vector3; w: number }> = []
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>
  private readonly color = new Color()
  constructor() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(48 * 18), 3))
    g.setAttribute('color', new BufferAttribute(new Float32Array(48 * 18), 3))
    this.mesh = new Mesh(
      g,
      new MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
      }),
    )
    this.mesh.frustumCulled = false
  }
  update(sim: Sim, board: Vector3) {
    const speed = sim.v.length()
    const w =
      sim.mode === 'bail'
        ? 0
        : sim.act
          ? 1
          : sim.hot > 0
            ? 0.75
            : sim.mode === 'air'
              ? Math.min(0.4, Math.max(0, (speed - 34) / 50))
              : Math.min(0.4, Math.max(0, (speed - 58) / 60))
    if (this.points[0] && this.points[0].p.distanceTo(board) > 9) {
      this.points = []
    }
    side.crossVectors(sim.up, sim.v).normalize()
    this.points.unshift({ p: board.clone(), up: side.clone(), w })
    this.points.length = Math.min(this.points.length, 34)
    this.color.set(sim.act?.id === 'hover' ? '#35e6ff' : sim.act || sim.hot > 0 ? '#9dff1f' : '#ffe2b8')
    const p = this.mesh.geometry.getAttribute('position')
    const c = this.mesh.geometry.getAttribute('color')
    for (let i = 0; i < 48; i++) {
      const from = this.points[Math.min(i, this.points.length - 1)]!
      const to = this.points[Math.min(i + 1, this.points.length - 1)]!
      const put = (k: number, o: typeof from, s: number, n: number) => {
        const fade = (1 - n / this.points.length) ** 2 * o.w
        const r = 0.5 * (0.35 + fade)
        p.setXYZ(i * 6 + k, o.p.x + o.up.x * r * s, o.p.y + o.up.y * r * s, o.p.z + o.up.z * r * s)
        c.setXYZ(i * 6 + k, this.color.r * fade * 0.8, this.color.g * fade * 0.8, this.color.b * fade * 0.8)
      }
      put(0, from, -1, i)
      put(1, from, 1, i)
      put(2, to, 1, i + 1)
      put(3, from, -1, i)
      put(4, to, 1, i + 1)
      put(5, to, -1, i + 1)
    }
    p.needsUpdate = c.needsUpdate = true
  }
  clear() {
    this.points = []
  }
  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
