// Records a run frame by frame, keeps the best stretch as a clip and a ghost to race next time, and picks camera shots for the replay.

import { MathUtils, type PerspectiveCamera, Vector3 } from 'three'
import type { Park } from './park'
import type { Event, Sim } from './sim'
import { FRAME, type Skater } from './skater'

const FPS = 30
const GHOST_FPS = 12
const { clamp, lerp } = MathUtils
const a = new Vector3()
const b = new Vector3()

interface Clip {
  from: number
  to: number
  points: number
  text: string
}

/** Films the whole run, and remembers where the good part was. */
export class Recorder {
  private readonly data = new Float32Array(FRAME * FPS * 200)
  count = 0
  private clock = 0
  private comboFrom = -1
  best: Clip | null = null

  reset() {
    this.count = 0
    this.clock = 0
    this.comboFrom = -1
    this.best = null
  }
  push(sim: Sim, skater: Skater, dt: number) {
    this.clock += dt
    if (sim.tricks.length !== 0 && this.comboFrom < 0) {
      this.comboFrom = this.count
    }
    if (sim.tricks.length === 0) {
      this.comboFrom = -1
    }
    while (this.clock >= 1 / FPS) {
      this.clock -= 1 / FPS
      if ((this.count + 1) * FRAME > this.data.length) {
        // Free skating goes on for ever: forget the first half.
        const half = this.count >> 1
        this.data.copyWithin(0, half * FRAME, this.count * FRAME)
        this.count -= half
        this.comboFrom = Math.max(this.comboFrom < 0 ? -1 : 0, this.comboFrom - half)
        if (this.best) {
          this.best =
            this.best.from > half ? { ...this.best, from: this.best.from - half, to: this.best.to - half } : null
        }
      }
      skater.capture(this.data, this.count * FRAME)
      this.count++
    }
  }
  /** Call with every event before the frame is pushed. */
  event(e: Event) {
    if (e.type !== 'bank' || (this.best && e.points <= this.best.points) || this.comboFrom < 0) {
      return
    }
    const from = Math.max(0, this.comboFrom - FPS)
    // A long combo gets its last eleven seconds.
    this.best = {
      from: Math.max(from, this.count - FPS * 11),
      to: this.count + FPS * 0.7,
      points: e.points,
      text: e.text,
    }
  }
  at(frame: number) {
    return clamp(Math.floor(frame), 0, Math.max(0, this.count - 1)) * FRAME
  }
  show(skater: Skater, frame: number, dt: number) {
    skater.show(this.data, this.at(frame), frame % 1, frame / FPS, dt)
  }
  /** The hips, which is where a camera should look. */
  spot(frame: number, to: Vector3) {
    return to.fromArray(this.data, this.at(frame))
  }

  /** The run, small enough for localStorage: a place, then offsets from it. */
  pack() {
    const step = FPS / GHOST_FPS
    const n = Math.floor(this.count / step)
    const out = new Int16Array(n * FRAME)
    for (let i = 0; i < n; i++) {
      const o = this.at(i * step)
      for (let j = 0; j < FRAME; j++) {
        out[i * FRAME + j] = Math.round(this.data[o + j]! * (j < 42 ? 60 : 8000))
      }
    }
    // Consecutive moments are alike, so differences are nearly all one byte.
    const bytes: Array<number> = []
    for (let j = 0; j < FRAME; j++) {
      let was = 0
      for (let i = 0; i < n; i++) {
        const v = out[i * FRAME + j]! >> (j < 42 ? 0 : 7)
        const d = v - was
        was = v
        if (d > -127 && d < 127) {
          bytes.push(d + 127)
        } else {
          bytes.push(255, (v >> 8) & 255, v & 255)
        }
      }
    }
    let text = ''
    for (let i = 0; i < bytes.length; i += 8192) {
      text += String.fromCharCode(...bytes.slice(i, i + 8192))
    }
    return `${n}:${btoa(text)}`
  }
}

/** Your best run, riding along. */
export class Ghost {
  private readonly data: Float32Array
  constructor(packed: string) {
    const [count, body = ''] = packed.split(':')
    const n = Number(count)
    const text = atob(body)
    this.data = new Float32Array(n * FRAME)
    let at = 0
    for (let j = 0; j < FRAME; j++) {
      let v = 0
      for (let i = 0; i < n; i++) {
        const c = text.charCodeAt(at++)
        if (c === 255) {
          v = (text.charCodeAt(at) << 8) | text.charCodeAt(at + 1)
          if (v > 32767) {
            v -= 65536
          }
          at += 2
        } else {
          v += c - 127
        }
        this.data[i * FRAME + j] = j < 42 ? v / 60 : (v * 128) / 8000
      }
    }
  }
  show(skater: Skater, time: number, dt: number) {
    const f = time * GHOST_FPS
    skater.group.visible = (f + 1) * FRAME < this.data.length
    if (skater.group.visible) {
      skater.show(this.data, Math.floor(f) * FRAME, f % 1, time, dt)
    }
  }
}

/** Somebody stood in the right place with a long lens. */
export class Director {
  frame = 0
  private readonly eye = new Vector3()
  private readonly look = new Vector3()
  private cutAt = -1
  private fov = 40
  slow = 1
  readonly park: Park
  readonly film: Recorder
  constructor(park: Park, film: Recorder) {
    this.park = park
    this.film = film
  }
  restart() {
    this.frame = this.film.best?.from ?? 0
    this.cutAt = -1
  }
  private sees(from: Vector3, to: Vector3) {
    a.subVectors(to, from)
    const d = a.length()
    a.divideScalar(d)
    for (let t = 0.5; t < d - 2.5;) {
      const gap = this.park.field.xyz(from.x + a.x * t, from.y + a.y * t, from.z + a.z * t)
      if (gap < 0.35) {
        return false
      }
      t += Math.max(0.5, gap)
    }
    return true
  }
  private cut() {
    const { film, park } = this
    const span = FPS * 2.4
    const marks = [0, 0.25, 0.5, 0.75, 1].map((t) => film.spot(this.frame + span * t, new Vector3()))
    const mid = marks[2]!
    let best = -1e9
    for (let i = 0; i < 70; i++) {
      const angle = Math.random() * Math.PI * 2
      const r = 9 + Math.random() * 22
      b.set(mid.x + Math.cos(angle) * r, mid.y + Math.sin(angle) * r, mid.z - 4 + Math.random() * 18)
      if (park.field.at(b) < 1.6) {
        continue
      }
      const seen = marks.filter((p) => this.sees(b, p)).length
      const near = Math.min(...marks.map((p) => p.distanceTo(b)))
      const score =
        seen * 12 - Math.max(0, 7 - near) * 6 - Math.abs(near - 11) - Math.max(0, b.z - mid.z - 5) + Math.random() * 3
      if (score > best) {
        best = score
        this.eye.copy(b)
      }
    }
    if (best < -1e8) {
      this.eye.copy(mid).add(a.set(8, -8, 10))
    }
    this.cutAt = this.frame + span
    film.spot(this.frame, this.look)
  }
  /** Returns true on each new loop. */
  update(skater: Skater, camera: PerspectiveCamera, dt: number) {
    const { film } = this
    const clip = film.best
    if (!clip) {
      return
    }
    const end = Math.min(clip.to, film.count - 1)
    // High and slow at the top.
    film.spot(this.frame, a)
    film.spot(this.frame + 5, b)
    const vz = (b.z - a.z) * (FPS / 5)
    const open = this.park.field.at(a)
    this.slow = lerp(this.slow, open > 7 && Math.abs(vz) < 12 ? 0.35 : 1, 1 - Math.exp(-dt * 8))
    this.frame += dt * FPS * this.slow
    if (this.frame >= end) {
      this.restart()
    }
    if (this.frame > this.cutAt || !this.sees(this.eye, a)) {
      if (this.frame > this.cutAt || this.cutAt - this.frame < FPS * 1.7) {
        this.cut()
      }
    }
    film.show(skater, this.frame, dt * this.slow)
    film.spot(this.frame + 2, a)
    if (a.distanceTo(this.look) > 30) {
      this.look.copy(a)
    }
    this.look.lerp(a, 1 - Math.exp(-dt * 9))
    camera.position.copy(this.eye)
    camera.up.set(0, 0, 1)
    camera.lookAt(this.look)
    const want = clamp((2 * Math.atan(5.6 / Math.max(4, this.eye.distanceTo(this.look))) * 180) / Math.PI, 22, 68)
    this.fov = this.cutAt - this.frame > FPS * 2.35 ? want : lerp(this.fov, want, 1 - Math.exp(-dt * 4))
    camera.fov = this.fov
    camera.near = 0.15
    camera.far = 1500
    camera.updateProjectionMatrix()
  }
}
