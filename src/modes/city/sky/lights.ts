import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three'
import { shine } from '../render/resolve'
import type { Uniforms } from '../render/kit'
import type { Volume } from './volume'
import type { Weather } from './weather'

/** Lightning and falling stars, and how bright the rainbow and the northern lights are (see bow.ts and glow.ts). */
const FORKS = 260
const STARS = 14

export class Lights {
  group = new Group()
  /** Heard later than seen: how long, how loud. */
  onThunder: (after: number, near: number) => void = () => {}
  /** Something was struck. */
  onStrike: (at: Vector3) => void = () => {}
  private readonly bolt: Mesh
  private readonly boltOn = { value: 0 }
  private readonly spot: BufferAttribute
  private readonly next: BufferAttribute
  private readonly wide: BufferAttribute
  private flash = 9
  private wait = 3
  private readonly stars: Mesh
  private fly: Array<{ p: Vector3; v: Vector3; t: number; life: number; size: number }> = []
  private readonly starAt: InstancedBufferAttribute
  private readonly starTo: InstancedBufferAttribute
  private nextStar = 6
  readonly u: Uniforms
  readonly weather: Weather
  readonly volume: Volume
  readonly min: Vector3
  readonly max: Vector3
  readonly top: (x: number, y: number) => number
  constructor(
    u: Uniforms,
    weather: Weather,
    volume: Volume,
    min: Vector3,
    max: Vector3,
    top: (x: number, y: number) => number,
  ) {
    this.u = u
    this.weather = weather
    this.volume = volume
    this.min = min
    this.max = max
    this.top = top
    // One bolt at a time, its forks written into the same room each time it strikes.
    const g = new BufferGeometry()
    this.spot = new BufferAttribute(new Float32Array(FORKS * 4 * 3), 3).setUsage(DynamicDrawUsage)
    this.next = new BufferAttribute(new Float32Array(FORKS * 4 * 3), 3).setUsage(DynamicDrawUsage)
    this.wide = new BufferAttribute(new Float32Array(FORKS * 4 * 2), 2).setUsage(DynamicDrawUsage)
    g.setAttribute('position', this.spot)
    g.setAttribute('aTo', this.next)
    g.setAttribute('aWide', this.wide)
    g.setIndex(
      Array.from({ length: FORKS }, (_, i) => [i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3]).flat(),
    )
    this.bolt = new Mesh(
      g,
      shine(
        new ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: DoubleSide,
          uniforms: { on: this.boltOn, uPixel: u.uPixel },
          vertexShader: `attribute vec3 aTo; attribute vec2 aWide; varying float vS, vK; uniform float uPixel;
        void main(){ vec4 a = viewMatrix * vec4(position, 1.), b = viewMatrix * vec4(aTo, 1.); vec2 d = normalize(b.xy - a.xy + 1e-5); vS = sign(aWide.x); vK = abs(aWide.y);
          float w = max(abs(aWide.x), uPixel * -a.z * 1.6 * vK); a.xy += vec2(-d.y, d.x) * w * vS; gl_Position = projectionMatrix * a; }`,
          fragmentShader:
            'varying float vS, vK; uniform float on; void main(){ float c = 1. - abs(vS); gl_FragColor = vec4(mix(vec3(.5, .6, 1.4), vec3(7., 8., 11.), smoothstep(.3, .9, c)) * on * c * vK, 1.); }',
        }),
      ),
    )
    this.bolt.frustumCulled = false
    this.bolt.renderOrder = 7
    this.bolt.visible = false

    const s = new InstancedBufferGeometry()
    const card = new PlaneGeometry(1, 1)
    s.index = card.index
    for (const k of ['position', 'uv']) {
      s.setAttribute(k, card.getAttribute(k))
    }
    this.starAt = new InstancedBufferAttribute(new Float32Array(STARS * 4), 4).setUsage(DynamicDrawUsage)
    this.starTo = new InstancedBufferAttribute(new Float32Array(STARS * 4), 4).setUsage(DynamicDrawUsage)
    s.setAttribute('aAt', this.starAt)
    s.setAttribute('aTo', this.starTo)
    s.instanceCount = STARS
    this.stars = new Mesh(
      s,
      shine(
        new ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: DoubleSide,
          uniforms: { uPixel: u.uPixel },
          vertexShader: `attribute vec4 aAt, aTo; varying vec2 vU; varying float vA; uniform float uPixel;
        void main(){ vU = uv; vA = aAt.w; vec4 a = viewMatrix * vec4(aAt.xyz, 1.), b = viewMatrix * vec4(aTo.xyz, 1.); vec2 d = normalize(a.xy - b.xy + 1e-5); vec4 p = mix(b, a, uv.y);
          p.xy += vec2(-d.y, d.x) * (uv.x - .5) * uPixel * -p.z * aTo.w; gl_Position = vA > 0. ? projectionMatrix * p : vec4(2., 2., 2., 1.); }`,
          fragmentShader:
            'varying vec2 vU; varying float vA; void main(){ float x = max(0., 1. - abs(vU.x - .5) * 2.), h = vU.y; float a = x * (pow(max(h, 0.), 2.5) * .7 + smoothstep(.95, 1., h) * 2.) * vA; gl_FragColor = vec4(mix(vec3(.4, .9, 1.), vec3(1.6, 1.5, 1.3), h * h) * a * 1.8, 1.); }',
        }),
      ),
    )
    this.stars.frustumCulled = false
    this.stars.renderOrder = 11
    this.stars.visible = false
    this.group.add(this.bolt, this.stars)
  }

  /** One that never leaves its cloud. */
  private glimmer(x: number, y: number) {
    const { volume } = this
    const { storm } = volume
    if (storm.w > 0.5 && Math.random() < 0.6) {
      ;[x, y] = [storm.x + (Math.random() - 0.5) * storm.z * 0.3, storm.y + (Math.random() - 0.5) * storm.z * 0.3]
    }
    this.bolt.geometry.setDrawRange(0, 0)
    this.flash = 0
    volume.bolt.set(x, y, volume.base + volume.thick * (0.3 + Math.random() * 1.4), 0)
    this.u.uBolt.value.set(x, y, volume.base + 20, 0)
    this.onThunder(Math.hypot(this.u.uEye.value.x - x, this.u.uEye.value.y - y) / 62, 0.12 + Math.random() * 0.2)
  }
  /** From the bottom of a cloud to the highest thing near where it comes down. */
  strike(x: number, y: number) {
    const { volume, top, spot, next, wide } = this
    let best = { x, y, z: top(x, y) }
    for (let i = 0; i < 60; i++) {
      const [a, r] = [i * 2.4, Math.sqrt(i / 60) * 14]
      const [u, v] = [x + Math.cos(a) * r, y + Math.sin(a) * r]
      const z = top(u, v)
      if (z > best.z + r * 0.4 || !Number.isFinite(best.z)) {
        best = { x: u, y: v, z }
      }
    }
    if (!Number.isFinite(best.z)) {
      best.z = this.min.z - 30
    }
    const from = new Vector3(best.x + (Math.random() - 0.5) * 26, best.y + (Math.random() - 0.5) * 26, volume.base + 4)
    const to = new Vector3(best.x, best.y, best.z)
    let n = 0
    const line = (a: Vector3, b: Vector3, w: number, k: number, forks: number) => {
      // Halve it again and again, each middle a bit off.
      let pts = [a, b]
      for (let round = 0, off = a.distanceTo(b) * 0.13; round < (forks !== 0 ? 5 : 3); round++, off *= 0.52) {
        pts = pts.flatMap((p, i) =>
          i < pts.length - 1
            ? [
                p,
                p
                  .clone()
                  .lerp(pts[i + 1]!, 0.5)
                  .add(
                    new Vector3(Math.random() - 0.5, Math.random() - 0.5, (Math.random() - 0.5) * 0.5).multiplyScalar(
                      off * 2,
                    ),
                  ),
              ]
            : [p],
        )
      }
      for (let i = 0; i < pts.length - 1 && n < FORKS; i++, n++) {
        const t = i / pts.length
        const at = w * (1 - t * (forks !== 0 ? 0.3 : 0.85))
        const corners: Array<[Vector3, number]> = [
          [pts[i]!, -1],
          [pts[i]!, 1],
          [pts[i + 1]!, -1],
          [pts[i + 1]!, 1],
        ]
        corners.forEach(([q, s], c) => {
          const r = c < 2 ? pts[i + 1]! : pts[i + 1]!.clone().multiplyScalar(2).sub(pts[i]!)
          spot.setXYZ(n * 4 + c, q.x, q.y, q.z)
          next.setXYZ(n * 4 + c, r.x, r.y, r.z)
          wide.setXY(n * 4 + c, at * s, k)
        })
        if (forks !== 0 && i > 3 && Math.random() < 0.22 && forks-- > 0) {
          line(
            pts[i]!,
            pts[i]!.clone().add(
              new Vector3((Math.random() - 0.5) * 34, (Math.random() - 0.5) * 34, -(8 + Math.random() * 20)),
            ),
            w * 0.5,
            k * 0.5,
            0,
          )
        }
      }
    }
    line(from, to, 0.26, 1, 6)
    this.bolt.geometry.setDrawRange(0, n * 6)
    spot.needsUpdate = next.needsUpdate = wide.needsUpdate = true
    this.flash = 0
    volume.bolt.set(from.x, from.y, from.z + 3, 0)
    this.u.uBolt.value.set((from.x + to.x) / 2, (from.y + to.y) / 2, from.z * 0.6 + to.z * 0.4, 0)
    const far = this.u.uEye.value.distanceTo(to)
    this.onThunder(far / 62, Math.max(0.12, 1 - far / 420))
    if (Number.isFinite(top(to.x, to.y))) {
      this.onStrike(to)
    }
  }

  update(dt: number, eye: Vector3, night: number) {
    const { weather: w, u, min, max, volume } = this
    // Lightning, where it is darkest.
    this.wait -= dt
    if (w.mean.bolts > 0.15 && this.wait < 0) {
      this.wait = (2.4 + Math.random() * 6.5) / w.mean.bolts
      for (let i = 0; i < 12; i++) {
        const [x, y] = [
          min.x + (Math.random() * 1.3 - 0.15) * (max.x - min.x),
          min.y + (Math.random() * 1.3 - 0.15) * (max.y - min.y),
        ]
        if (w.at(x, y).storm < 0.7) {
          continue
        }
        // Most of it stays in the clouds and only shows as a light in them.
        if (Math.random() < 0.45) {
          this.glimmer(x, y)
        } else {
          this.strike(x, y)
        }
        break
      }
    }
    this.flash += dt
    const t = this.flash
    // Two or three strokes down the same way, each one gone again softly.
    const on =
      t < 1
        ? Math.max(
            Math.exp(-t * 9),
            t > 0.16 ? 0.8 * Math.exp(-(t - 0.16) * 7) : 0,
            t > 0.42 ? 0.45 * Math.exp(-(t - 0.42) * 6) : 0,
          ) * Math.min(1, (1 - t) * 6)
        : 0
    this.bolt.visible = on > 0.02
    this.boltOn.value = on
    volume.bolt.w = on
    u.uBolt.value.w = on * 1.7

    // Northern lights swell and sink; everything under them takes on some of it.
    const glow = w.mean.aurora * night
    volume.glow.out.uGlow.value.x =
      glow * (0.8 + 0.2 * Math.sin(u.uTime.value * 0.21) * Math.sin(u.uTime.value * 0.083 + 1))

    // A rainbow comes and goes with its weather, needs the day, and is palest at noon. How much of it is to be seen from here: see Volume.
    const sun = u.uDomeSun.value
    volume.arch(
      sun,
      (1 - night) *
        Math.min(1, u.uSunCol.value.r / 1.6) *
        w.mean.bow ** 1.5 *
        (1 - 0.4 * Math.min(1, Math.max(0, (sun.z - 0.6) / 0.3))),
    )
    volume.out.uBowLight.value.setFromColor(u.uSunCol.value).multiplyScalar(0.3)

    // One now and then on any clear night, and then there is the shower.
    const clear = night * (1 - w.part.cover)
    this.nextStar -= dt * (1 + w.mean.meteors * 90)
    if (this.nextStar < 0 && clear > 0.4 && this.fly.length < STARS) {
      this.nextStar = 12 + Math.random() * 26
      this.star(eye)
    }
    this.stars.visible = this.fly.length > 0
    if (this.fly.length !== 0 || this.starAt.getW(0) > 0) {
      for (let i = 0; i < STARS; i++) {
        const s = this.fly[i]
        if (!s) {
          this.starAt.setW(i, 0)
          continue
        }
        s.t += dt
        s.p.addScaledVector(s.v, dt)
        const k = Math.min(1, s.t * 6) * Math.min(1, (s.life - s.t) * 3) * clear
        this.starAt.setXYZW(i, s.p.x, s.p.y, s.p.z, Math.max(0.001, k))
        const tail = Math.min(s.t, 0.32)
        this.starTo.setXYZW(i, s.p.x - s.v.x * tail, s.p.y - s.v.y * tail, s.p.z - s.v.z * tail, s.size)
      }
      this.fly = this.fly.filter((s) => s.t < s.life)
      this.starAt.needsUpdate = this.starTo.needsUpdate = true
    }
  }
  private readonly way = Math.random() * 6
  /** Behind the part, from where you stand, and all from about the same corner of the sky. */
  private star(eye: Vector3) {
    const mid = this.min.clone().add(this.max).multiplyScalar(0.5)
    const look = mid.sub(eye)
    const far = Math.max(420, look.length() + 260)
    look.normalize()
    const side = new Vector3(-look.y, look.x, 0).normalize()
    const up = new Vector3().crossVectors(side, look).multiplyScalar(-1)
    if (up.z < 0) {
      up.negate()
    }
    const p = eye
      .clone()
      .addScaledVector(look, far)
      .addScaledVector(side, (Math.random() - 0.5) * far * 1.2)
      .addScaledVector(up, (Math.random() * 0.34 + 0.02) * far)
    const lean = Math.sin(this.way) * 0.7 + (Math.random() - 0.5) * 0.3
    const v = side
      .multiplyScalar(lean)
      .addScaledVector(up, -0.75)
      .addScaledVector(look, 0.2)
      .normalize()
      .multiplyScalar(far * (0.55 + Math.random() * 0.4))
    this.fly.push({ p, v, t: 0, life: 0.5 + Math.random() * 0.7, size: 2.4 + Math.random() ** 4 * 6 })
  }
}
