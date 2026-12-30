/** Visitors from outside the town: a giant mug and a probe, and the stage they appear on. */
import { must } from '../../../core/must'
import {
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  type Ray,
  RingGeometry,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three'
import type { Show } from '../motes/show'
import type { Uniforms } from '../render/shaders'
import { hasGeometry, materialsOf } from './drawn'
import type { Picked } from './world'

export interface Stage {
  root: Group
  u: Uniforms
  at: Vector3
  say: (text: string) => void
  hit: (p: Vector3, r: number) => void
  debris: (p: Vector3, n: number) => void
  shake: (v: number) => void
  boom: (v: number) => void
  beep: () => void
  panic: (v: number) => void
  homes: Array<{ p: Vector3; name: string }>
  mm: number
  show: Show
}
/** Something enormous that comes, does its thing and goes. */
export interface Visit {
  /** False when it is over and cleaned up. */
  update: (dt: number, time: number) => boolean
  pick: (ray: Ray, wall: number) => Picked | null
  end: () => void
}

const clear = (g: Object3D) => {
  g.removeFromParent()
  g.traverse((o) => {
    if (!hasGeometry(o)) {
      return
    }
    if (!(o instanceof Sprite)) {
      o.geometry.dispose()
    }
    for (const q of materialsOf(o)) {
      if (q instanceof MeshStandardMaterial) {
        q.map?.dispose()
      }
      q.dispose()
    }
  })
}

const label = (text: string, w = 512, h = 128, draw?: (c: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = must(c.getContext('2d'))
  if (draw) {
    draw(x)
  } else {
    x.font = '700 64px ui-monospace, Menlo, monospace'
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    const l = x.measureText(text).width + 44
    x.fillStyle = 'rgba(16,20,28,.86)'
    x.beginPath()
    x.roundRect(w / 2 - l / 2, 18, l, h - 36, 20)
    x.fill()
    x.fillStyle = text.includes('OUT') ? '#ff9a8a' : '#a8ffc0'
    x.fillText(text, w / 2, h / 2 + 3)
  }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Somebody puts their coffee down. */
export class Mug implements Visit {
  private readonly g = new Group()
  private readonly stain: Mesh<RingGeometry, MeshBasicMaterial>
  private readonly china: MeshStandardMaterial
  private t = 0
  private down = false
  private left = false
  readonly r = 6.6
  private readonly s: Stage
  constructor(s: Stage) {
    this.s = s
    const { r, g } = this
    const china = (this.china = new MeshStandardMaterial({
      color: '#f3efe6',
      roughness: 0.22,
      side: DoubleSide,
      emissive: '#ff9a50',
      emissiveIntensity: 0,
    }))
    const h = 14
    const shell = [
      [0, 0.5],
      [r * 0.86, 0.5],
      [r * 0.9, 0],
      [r * 0.99, 0.2],
      [r, 0.9],
      [r, h - 0.4],
      [r * 0.985, h],
      [r * 0.93, h],
      [r * 0.91, h - 0.4],
      [r * 0.91, 1.2],
      [0, 1],
    ].map(([x, y]) => new Vector2(x, y))
    const cup = new Mesh(new LatheGeometry(shell, 72).rotateX(Math.PI / 2), china)
    const handle = new Mesh(
      new TorusGeometry(3.7, 0.86, 18, 40, Math.PI * 1.12)
        .rotateZ(-Math.PI * 0.56)
        .rotateX(Math.PI / 2)
        .translate(r - 0.5, 0, h * 0.5),
      china,
    )
    const coffee = new Mesh(
      new CylinderGeometry(r * 0.905, r * 0.905, 0.05, 56).rotateX(Math.PI / 2).translate(0, 0, h - 1.9),
      new MeshStandardMaterial({ color: '#3a1d0c', roughness: 0.08, metalness: 0.1 }),
    )
    const print = label('', 1024, 512, (c) => {
      c.textAlign = 'center'
      c.fillStyle = '#23262e'
      c.font = '800 104px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif'
      c.fillText('WORLD’S', 512, 140)
      c.fillStyle = '#d1492e'
      c.fillText('OKAYEST', 512, 262)
      c.fillStyle = '#23262e'
      c.fillText('MACHINIST', 512, 384)
      c.font = '600 40px system-ui, sans-serif'
      c.fillText('± a bit', 512, 456)
    })
    const words = new Mesh(
      new CylinderGeometry(r * 1.004, r * 1.004, 7.4, 48, 1, true, Math.PI * 0.62, Math.PI * 0.76)
        .rotateX(Math.PI / 2)
        .translate(0, 0, h * 0.5),
      new MeshStandardMaterial({
        map: print,
        transparent: true,
        roughness: 0.3,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    )
    words.rotation.z = Math.PI * 0.75
    for (const m of [cup, handle, coffee, words]) {
      m.castShadow = m !== words
      m.receiveShadow = true
      g.add(m)
    }
    g.rotation.z = -0.5
    s.root.add(g)
    this.stain = new Mesh(
      new RingGeometry(r * 0.84, r * 1.03, 96, 1),
      new MeshBasicMaterial({
        color: '#4a2610',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -10,
        map: label('', 512, 512, (c) => {
          c.clearRect(0, 0, 512, 512)
          for (let i = 0; i < 900; i++) {
            const a = Math.random() * 6.283
            const q = 218 + Math.random() * 34
            c.fillStyle = `rgba(255,255,255,${0.12 + 0.2 * Math.abs(Math.sin(a * 1.5))})`
            c.beginPath()
            c.arc(256 + Math.cos(a) * q, 256 + Math.sin(a) * q, 4 + Math.random() * 12, 0, 7)
            c.fill()
          }
        }),
      }),
    )
    this.stain.position.copy(s.at).setZ(s.at.z + 0.22)
    this.stain.renderOrder = 2
    this.stain.visible = false
    s.root.add(this.stain)
    s.say('Large round shadow over the city. It smells of coffee.')
    this.place()
  }
  private place() {
    const { t, s } = this
    const fall = 1.9
    const rise = Math.max(0, t - 15)
    const h = t < fall ? 150 * (1 - t / fall) ** 1.7 : rise * rise * 9
    const bump = this.down ? Math.exp(-(t - fall) * 7) * Math.abs(Math.sin((t - fall) * 22)) * 0.8 : 0
    this.g.position.set(s.at.x, s.at.y, s.at.z + 0.1 + h + bump)
  }
  update(dt: number) {
    this.t += dt
    const { t, s } = this
    this.place()
    this.china.emissiveIntensity = 0.1 * s.u.uNight.value
    if (t < 1.9) {
      s.panic(0.7)
    }
    if (t < 17) {
      s.show.aroma(this.g.position.x, this.g.position.y, this.g.position.z + 12.4)
    }
    if (!this.down && t >= 1.9) {
      this.down = true
      s.hit(s.at, this.r + 1.4)
      s.shake(1)
      s.boom(1.1)
      s.show.thud(s.at.x, s.at.y, s.at.z, this.r)
      s.show.ring('coffee', s.at.x, s.at.y, s.at.z + 13, 70, this.r * 0.8, 5, 9, { floor: s.at.z })
      s.panic(1)
      for (let i = 0; i < 10; i++) {
        s.debris(s.at.clone().add(new Vector3(Math.cos(i * 0.628) * this.r, Math.sin(i * 0.628) * this.r, 0.6)), 12)
      }
      s.say('SOMEBODY HAS PUT THEIR COFFEE DOWN ON THE CITY. No coaster.')
    }
    if (!this.left && t > 15) {
      this.left = true
      this.stain.visible = true
      s.say('Mug lifted. Brown ring road opens to traffic.')
    }
    const m = this.stain.material
    if (this.left) {
      m.opacity = Math.min(0.85, (t - 15) * 2) * Math.min(1, Math.max(0, (52 - t) / 10))
    }
    this.g.visible = t < 21
    if (t < 52) {
      return true
    }
    this.end()
    return false
  }
  pick(ray: Ray, wall: number): Picked | null {
    if (!this.g.visible) {
      return null
    }
    const c = this.g.position.clone().setZ(this.g.position.z + 7)
    const d = c.clone().sub(ray.origin).dot(ray.direction)
    if (d - 7 > wall || ray.distanceSqToPoint(c) > 60) {
      return null
    }
    return {
      card: {
        icon: 'coffee',
        title: 'A mug',
        sub: 'Black, no sugar, no coaster',
        text: 'Four streets are inside the handle. They say the smell is wonderful and the noise was not.',
      },
      at: c,
    }
  }
  end() {
    clear(this.g)
    clear(this.stain)
  }
}

/** The big inspection: a ruby on a stick, tapping one house after another. */
export class Probe implements Visit {
  private readonly g = new Group()
  private i = 0
  private from: Vector3
  private readonly stops: Array<{ p: Vector3; name: string }>
  private readonly tags: Array<{ s: Sprite; t: number }> = []
  private tapped = false
  private phase = 0
  private readonly ring: Mesh<RingGeometry, MeshBasicMaterial>
  private readonly s: Stage
  constructor(s: Stage) {
    this.s = s
    const steel = new MeshStandardMaterial({ color: '#dfe3e6', metalness: 0.7, roughness: 0.25 })
    const dark = new MeshStandardMaterial({ color: '#33373e', metalness: 0.5, roughness: 0.45 })
    const ruby = new Mesh(
      new SphereGeometry(1.15, 32, 20),
      new MeshStandardMaterial({
        color: '#ff1f3d',
        roughness: 0.06,
        metalness: 0.1,
        emissive: '#ff0a2a',
        emissiveIntensity: 0.55,
      }),
    )
    const { g } = this
    const cyl = (r0: number, r1: number, l: number, z: number, m: MeshStandardMaterial, n = 28) => {
      const c = new Mesh(new CylinderGeometry(r1, r0, l, n).rotateX(Math.PI / 2).translate(0, 0, z + l / 2), m)
      c.castShadow = true
      g.add(c)
    }
    ruby.castShadow = true
    g.add(ruby)
    cyl(0.36, 0.42, 17, 0.9, steel)
    cyl(1.1, 1.9, 2.4, 17.5, steel)
    cyl(4.2, 4.2, 5, 19.8, dark)
    cyl(
      4.5,
      4.5,
      0.7,
      21.4,
      new MeshStandardMaterial({ color: '#7dffb0', emissive: '#3dff9a', emissiveIntensity: 1.6 }),
    )
    cyl(3.2, 3.2, 90, 24.8, steel)
    const l = s.homes.sort(() => Math.random() - 0.5).slice(0, 6)
    this.stops =
      l.length > 2
        ? l
        : [0, 1, 2, 3].map((i) => ({
            p: s.at.clone().add(new Vector3(Math.cos(i * 1.6) * 3, Math.sin(i * 1.6) * 3, 0.2)),
            name: ['A lamp post', 'A tree', 'Keith', 'Bare metal'][i]!,
          }))
    this.from = s.at.clone().add(new Vector3(0, 0, 90))
    this.ring = new Mesh(
      new RingGeometry(0.9, 1, 48),
      new MeshBasicMaterial({ color: new Color(1.5, 3, 2), transparent: true, depthWrite: false, side: DoubleSide }),
    )
    this.ring.visible = false
    s.root.add(g, this.ring)
    g.position.copy(this.from)
    s.say('INSPECTION DAY. Everybody stand still and breathe in.')
  }
  update(dt: number) {
    const { s, g } = this
    this.phase += dt
    const stop = this.stops[this.i]
    if (stop) {
      const top = stop.p.clone().add(new Vector3(0, 0, 1.15))
      const over = top.clone().setZ(s.at.z + 11)
      const go = this.i !== 0 ? 1.05 : 2.2
      const p = this.phase
      if (p < go) {
        const e = p / go
        g.position.lerpVectors(this.from, over, e * e * (3 - 2 * e))
      } else if (p < go + 0.5) {
        g.position.lerpVectors(over, top, ((p - go) / 0.5) ** 2)
      } else {
        if (!this.tapped) {
          this.tapped = true
          // Gary's own tolerance: nothing is ever quite right.
          const off = (Math.random() - 0.35) * 0.05
          const bad = Math.abs(off) > 0.02
          const tag = new Sprite(
            new SpriteMaterial({
              map: label(`${off < 0 ? '−' : '+'}${Math.abs(off).toFixed(3)}${bad ? ' OUT' : ' OK'}`),
              depthTest: false,
              transparent: true,
            }),
          )
          tag.position.copy(top).add(new Vector3(0, 0, 3))
          tag.scale.set(8, 2, 1)
          tag.renderOrder = 20
          s.root.add(tag)
          this.tags.push({ s: tag, t: 0 })
          s.beep()
          s.show.verdict(stop.p.x, stop.p.y, stop.p.z, !bad)
          this.ring.position.copy(stop.p)
          this.ring.visible = true
          this.ring.scale.setScalar(1)
          s.say(
            bad
              ? `${stop.name}: out by ${Math.abs(off).toFixed(3)}. ${['Owner in tears.', 'Gary has gone very quiet.', 'Demanding a recount.', 'Blames the previous owner.'][this.i % 4]!}`
              : `${stop.name}: in tolerance. ${['Street party announced.', 'Gary almost smiled.', 'House price up 40 percent.', 'Neighbors furious.'][this.i % 4]!}`,
          )
        }
        const q = p - go - 0.5
        g.position.lerpVectors(top, over, Math.min(1, (q / 0.7) ** 1.4))
        if (q > 0.7) {
          this.from = over
          this.phase = 0
          this.tapped = false
          this.i++
          if (this.i === this.stops.length) {
            s.say('Inspection over. City passes, with a note about “attitude”.')
          }
        }
      }
    } else {
      g.position.z += dt * (6 + this.phase * 40)
    }
    if (this.ring.visible) {
      const r = this.ring.scale.x + dt * 9
      this.ring.scale.setScalar(r)
      this.ring.material.opacity = Math.max(0, 1 - r / 8)
      if (r > 8) {
        this.ring.visible = false
      }
    }
    for (const t of this.tags) {
      t.t += dt
      t.s.position.z += dt * 0.8
      t.s.material.opacity = Math.min(1, t.t * 6) * Math.max(0, 1 - Math.max(0, t.t - 3.2))
    }
    if (stop || this.phase < 4.5) {
      return true
    }
    this.end()
    return false
  }
  pick(ray: Ray, wall: number): Picked | null {
    const c = this.g.position.clone()
    for (const [z, r] of [
      [0, 1.8],
      [8, 2],
      [20, 5],
    ] as const) {
      const q = c.clone().setZ(c.z + z)
      const d = q.clone().sub(ray.origin).dot(ray.direction)
      if (d > 0 && d - r < wall && ray.distanceSqToPoint(q) < r * r) {
        return {
          card: {
            icon: 'circle',
            tone: 'rose',
            title: 'The Ruby of Truth',
            sub: 'Gary’s boss',
            text: 'It touches your roof once, very gently, and then everybody knows.',
          },
          at: q,
        }
      }
    }
    return null
  }
  end() {
    clear(this.g)
    clear(this.ring)
    for (const t of this.tags) {
      clear(t.s)
    }
  }
}
