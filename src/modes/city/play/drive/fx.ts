import { isMesh } from '../../../../core/surface'
import {
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  Float32BufferAttribute,
} from 'three'
import type { Motes } from '../../motes/motes'
import { quick } from '../../render/resolve'

/* Dust, sparks, tire marks, words over heads, and the pillar of light over where to go. */

const m_ = new Matrix4()
const q_ = new Quaternion()
const s_ = new Vector3()
const p_ = new Vector3()
const UP = new Vector3(0, 0, 1)

const MARKS = 360
export class Fx {
  readonly group = new Group()
  private readonly marks: InstancedMesh<PlaneGeometry, MeshBasicMaterial>
  private k = 0
  private readonly motes: Motes
  constructor(motes: Motes) {
    this.motes = motes
    this.marks = new InstancedMesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({
        color: '#17181c',
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      MARKS,
    )
    this.marks.frustumCulled = false
    this.marks.count = 0
    this.group.add(this.marks)
  }
  /** `v`: how hard it is thrown. */
  dust(x: number, y: number, z: number, n = 3, c = '#d8d0bf', v = 0.5) {
    if (n === 1) {
      this.motes.burst('tire', x, y, z + 0.03, 1, {
        tint: c,
        wide: 0.6,
      })
    } /* What trails behind must not hide the car. */
    else {
      this.motes.burst('cloud', x, y, z + 0.03, n + 1, { tint: c, wide: 0.6 + v * 0.8, size: 0.7 + v * 0.4 })
    }
  }
  sparks(x: number, y: number, z: number, n = 6) {
    this.motes.burst('spark', x, y, z, n * 2, { size: 0.8, floor: z - 0.1 })
  }
  burst(x: number, y: number, z: number, n = 26) {
    this.motes.burst('pip', x, y, z, n, { wide: 1.3 })
    for (const tint of ['#ffd070', '#ff8f6b', '#c084fc', '#7bd88f', '#6fb7ff']) {
      this.motes.burst('party', x, y, z, Math.ceil(n / 6), { tint, size: 0.7 })
    }
  }
  spray(x: number, y: number, z: number, vx: number, vy: number, n = 3) {
    this.motes.burst('drops', x, y, z, n * 2, { v: [vx, vy, 0.3], wide: 0.7 })
    this.motes.burst('spray', x, y, z + 0.03, Math.ceil(n / 3), { v: [vx, vy, 0.2] })
  }
  /** Rubber that gives up: white, thick, and it hangs about. */
  tire(x: number, y: number, z: number, vx: number, vy: number) {
    this.motes.burst('tire', x, y, z + 0.03, 1, { v: [vx * 0.25, vy * 0.25, 0.05] })
  }
  mark(x: number, y: number, z: number, h: number, l: number, w: number) {
    this.marks.setMatrixAt(
      this.k++ % MARKS,
      m_.compose(p_.set(x, y, z + 0.006), q_.setFromAxisAngle(UP, h), s_.set(l, w, 1)),
    )
    this.marks.count = Math.min(MARKS, this.k)
    this.marks.instanceMatrix.needsUpdate = true
  }
  end() {
    this.marks.geometry.dispose()
    this.marks.dispose()
    this.marks.material.dispose()
  }
}

/** Here. A pillar of light, a ring on the ground, and an arrow that bobs. */
export class Beacon {
  readonly group = new Group()
  private readonly ring: Mesh<RingGeometry, MeshBasicMaterial>
  private readonly beam: Mesh<BufferGeometry, MeshBasicMaterial>
  private readonly tip: Mesh<CylinderGeometry, MeshBasicMaterial>
  private t = 0
  readonly r: number
  constructor(color = '#ffb84d', r = 0.5) {
    this.r = r
    const m = quick(
      new MeshBasicMaterial({ color, transparent: true, opacity: 0.2, depthWrite: false, side: DoubleSide }),
    )
    const g = new CylinderGeometry(r * 0.86, r, 7, 40, 1, true).rotateX(Math.PI / 2).translate(0, 0, 3.5)
    // Fades to nothing at the top.
    const z = g.getAttribute('position')
    const c = new Float32Array(z.count * 4)
    for (let i = 0; i < z.count; i++) {
      c.set([1, 1, 1, (1 - z.getZ(i) / 7) ** 1.6], i * 4)
    }
    g.setAttribute('color', new Float32BufferAttribute(c, 4))
    m.vertexColors = true
    this.beam = new Mesh(g, m)
    this.ring = new Mesh(
      new RingGeometry(r * 0.86, r, 48),
      new MeshBasicMaterial({
        color,
        side: DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    )
    this.ring.position.z = 0.015
    this.tip = new Mesh(new CylinderGeometry(0.17, 0, 0.3, 4, 1).rotateX(Math.PI / 2), new MeshBasicMaterial({ color }))
    this.beam.renderOrder = 6
    this.group.add(this.beam, this.ring, this.tip)
    this.group.visible = false
  }
  put(p: Vector3 | null) {
    this.group.visible = !!p
    if (p) {
      this.group.position.copy(p)
    }
  }
  /** Seen from far off it is taller and wider. */
  step(dt: number, eye: Vector3) {
    this.t += dt
    const d = this.group.position.distanceTo(eye)
    this.tip.position.z = 1.15 + Math.sin(this.t * 3.4) * 0.1
    this.tip.rotation.z = this.t * 1.7
    this.tip.scale.setScalar(Math.max(1, d / 16))
    this.ring.scale.setScalar(1 + Math.sin(this.t * 3.4) * 0.05)
    this.beam.scale.set(1, 1, Math.max(0.7, d / 24))
  }
  end() {
    this.group.traverse((o) => {
      if (isMesh(o)) {
        o.geometry.dispose()
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          m.dispose()
        }
      }
    })
  }
}

/** Little marks on the pavement, from your feet to where you want to go. */
export class Trail {
  readonly group = new Group()
  private readonly mesh: InstancedMesh<ShapeGeometry, MeshBasicMaterial>
  private at: Array<{ p: Vector3; h: number }> = []
  private t = 0
  private all = 0
  readonly n: number
  readonly gap: number
  readonly size: number
  constructor(n = 26, gap = 0.46, size = 1) {
    this.n = n
    this.gap = gap
    this.size = size
    const s = new Shape(
      [
        [-0.07, -0.075],
        [0.0, -0.075],
        [0.075, 0],
        [0.0, 0.075],
        [-0.07, 0.075],
        [0.005, 0],
      ].map(([x, y]) => new Vector2(x, y)),
    )
    this.mesh = new InstancedMesh(
      new ShapeGeometry(s),
      new MeshBasicMaterial({
        color: '#ffb84d',
        side: DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
      n,
    )
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    this.group.add(this.mesh)
  }
  /** A line of points; marks go every so often, the first a little ahead of you. */
  set(line: Array<Vector3> | null) {
    this.at = []
    if (!line) {
      return
    }
    let left = this.gap * 1.63
    for (let i = 1; i < line.length && this.at.length < this.n; i++) {
      const [a, b] = [line[i - 1]!, line[i]!]
      const l = a.distanceTo(b)
      const h = Math.atan2(b.y - a.y, b.x - a.x)
      while (left <= l && this.at.length < this.n) {
        this.at.push({ p: a.clone().lerp(b, left / l), h })
        left += this.gap
      }
      left -= l
    }
  }
  step(dt: number) {
    this.t += dt
    this.all += ((this.at.length !== 0 ? 1 : 0) - this.all) * (1 - Math.exp(-dt * 8))
    this.mesh.count = this.at.length
    this.at.forEach((q, i) => {
      const wave = Math.max(0, Math.cos((this.t * 1.25 - i * 0.13) * Math.PI * 2 * 0.62)) ** 6
      const far = 1 - Math.max(0, i - this.n * 0.45) / (this.n * 0.6)
      this.mesh.setMatrixAt(
        i,
        m_.compose(
          p_.copy(q.p).setZ(q.p.z + 0.02),
          q_.setFromAxisAngle(UP, q.h),
          s_.setScalar(this.size * this.all * far * (0.72 + wave * 0.5)),
        ),
      )
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
  end() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.mesh.dispose()
    this.group.removeFromParent()
  }
}

/** Words over heads. They live in the page, and follow whoever says them. */
export class Bubbles {
  el: HTMLElement | null = null
  private list: Array<{ e: HTMLElement; at: () => Vector3 | null; t: number; up: number; far: number }> = []
  say(text: string, at: () => Vector3 | null, secs = 2.6, o: { up?: number; kind?: string; far?: number } = {}) {
    if (!this.el || this.list.length > 7) {
      return
    }
    const e = document.createElement('div')
    e.className = `drive-bubble ${o.kind ?? ''}`
    e.textContent = text
    e.style.opacity = '0'
    this.el.append(e)
    this.list.push({ e, at, t: secs, up: o.up ?? 0.44, far: o.far ?? 9 })
  }
  step(dt: number, camera: PerspectiveCamera, w: number, h: number) {
    this.list = this.list.filter((b) => {
      b.t -= dt
      const p = b.t > 0 ? b.at() : null
      if (!p || !this.el) {
        b.e.remove()
        return false
      }
      const d = p.distanceTo(camera.position)
      p_.copy(p)
        .setZ(p.z + b.up)
        .project(camera)
      const on = p_.z < 1 && d < b.far && Math.abs(p_.x) < 1.1
      b.e.style.opacity = on ? String(Math.min(1, b.t * 4)) : '0'
      b.e.style.transform = `translate(-50%, -100%) translate(${(((p_.x + 1) / 2) * w).toFixed(1)}px, ${(((1 - p_.y) / 2) * h).toFixed(1)}px) scale(${Math.min(1.1, Math.max(0.88, 2.6 / d)).toFixed(3)})`
      return true
    })
  }
  clear() {
    for (const b of this.list) {
      b.e.remove()
    }
    this.list = []
  }
}
