// The chase camera (`Rig`) and the flyover shown while a part loads, driven by the sim's state.

import { or } from '../../core/must'
import { MathUtils, type PerspectiveCamera, Vector3 } from 'three'
import type { Sim } from './sim'
import { M } from './tune'

const { clamp, lerp } = MathUtils
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const dir = new Vector3()
const eye = new Vector3()
const head = new Vector3()

/**
 * The chase camera: a yaw and a pitch behind the skater, never rolled. Up a wall it looks up at them, over the top
 * it swings to the side and looks down, and on the floor it falls in behind again. The distance grid keeps it in the open.
 */
export class Rig {
  yaw = 0
  pitch = -0.3
  private yawV = 0
  private distance = 15
  private lift = 0
  private veer = 0
  private readonly look = new Vector3()
  private fov = 62
  private side = 1
  shake = 0
  private takeOff = 0
  /** A quick push in on something good. */
  punch = 0
  private back = 0
  started = false
  minGap = Infinity

  aim(d: Vector3, yaw: number, pitch: number) {
    const c = Math.cos(pitch)
    return d.set(Math.cos(yaw) * c, Math.sin(yaw) * c, Math.sin(pitch))
  }

  /** How far back the camera can sit from `head` along `-dir` before it meets something. */
  private clear(sim: Sim, from: Vector3, d: Vector3, want: number) {
    const f = sim.park.field
    let t = 1.2
    while (t < want) {
      const gap = f.xyz(from.x - d.x * t, from.y - d.y * t, from.z - d.z * t) - 0.75
      if (gap < 0.05) {
        return Math.max(1.2, t - 0.1)
      }
      t += Math.max(0.25, gap)
    }
    return want
  }

  /** `moved` is how much time passed for the skater, which is less in slow motion. */
  update(sim: Sim, camera: PerspectiveCamera, dt: number, moved = dt) {
    const { v, normal: n, park, k } = sim
    // Somewhere else entirely: cut, do not swoop.
    if (this.started && this.look.distanceTo(sim.p) > 30) {
      this.started = false
    }
    const speed = v.length()
    const steep = sim.vert || (sim.mode === 'ride' && n.z < 0.6)
    const wall = sim.vert ? sim.wall : n
    let yaw = this.yaw
    let pitch = -k.camPitch
    let rate = k.camTurn
    if (sim.mode === 'bail') {
      rate = 1.5
      pitch = -0.5
    } else if (steep && k.classic === 0) {
      const into = Math.atan2(-wall.y, -wall.x)
      const flatness = Math.hypot(v.x, v.y) / (speed + 1)
      // Along the wall more than up it: stay behind.
      const drift = wrap(Math.atan2(v.y, v.x) - into)
      if (sim.vert) {
        // Over the top of them, looking down the wall at where they land.
        const up = clamp(v.z / (8 * M), -1, 1)
        yaw = into + clamp(drift, -0.7, 0.7) * clamp(flatness * 1.6, 0, 1)
        pitch = lerp(-k.camPitchDown, k.camPitchUp * 0.35, clamp(up, 0, 1) ** 2)
        rate = k.camTurnUp
      } else if (v.z > 0) {
        yaw = into + (flatness > 0.45 ? clamp(drift, -1.3, 1.3) : 0)
        pitch = lerp(-k.camPitch, k.camPitchUp, clamp(v.z / (14 * M), 0, 1))
        rate = k.camTurnUp
      } else {
        // On the way out: come round behind.
        yaw = Math.hypot(v.x, v.y) > 1 ? Math.atan2(v.y, v.x) : into + Math.PI
        pitch = -k.camPitchDown * 0.75
        rate = k.camTurnDown
      }
    } else if (steep) {
      const into = Math.atan2(-wall.y, -wall.x)
      const flatness = Math.hypot(v.x, v.y) / (speed + 1)
      if (v.z > 2) {
        yaw = into
        // Carving along a wall rather than up it: stay behind.
        if (flatness > 0.6) {
          yaw = into + clamp(wrap(Math.atan2(v.y, v.x) - into), -1.1, 1.1)
        }
        pitch = lerp(-0.1, k.camPitchUp, clamp(v.z / 40, 0, 1))
        this.side = or(Math.sign(wrap(this.yaw - into)), this.side)
        rate = k.camTurnUp
      } else {
        // Coming down: off to the side it is already on, looking down the wall.
        const drift = v.x * -wall.y + v.y * wall.x
        if (Math.abs(drift) > 8) {
          this.side = Math.sign(-drift)
        }
        yaw = into + this.side * -k.camSideDown
        if (Math.abs(wrap(yaw - this.yaw)) > Math.abs(wrap(into + this.side * k.camSideDown - this.yaw))) {
          yaw = into + this.side * k.camSideDown
        }
        pitch = -k.camPitchDown
        rate = k.camTurnDown
      }
    } else if (Math.hypot(v.x, v.y) > 5) {
      yaw = Math.atan2(v.y, v.x)
      if (sim.mode === 'air' && k.classic === 0) {
        rate = k.camTurnAir
      }
      // Kicked off a wall, facing the other way: swing round, do not whip.
      if (sim.time - sim.plantDone < 0.7) {
        rate = Math.min(rate, 1.1)
      }
      pitch =
        sim.mode === 'air'
          ? clamp(-k.camPitchAir + v.z * 0.003, -k.camPitchAir - 0.18, -k.camPitchAir + 0.17)
          : -k.camPitch + clamp(v.z / 120, -0.2, 0.3)
      if (sim.mode === 'grind') {
        pitch = -k.camPitchGrind
        yaw += k.camSideGrind * (this.side !== 0 ? this.side : 1)
      }
    }
    if (!this.started) {
      this.yaw = yaw
      this.pitch = pitch
    }
    // A spring on yaw with a speed limit, so a turnaround is a swing and not a cut.
    const error = wrap(yaw - this.yaw)
    this.yawV = lerp(this.yawV, clamp(error * rate, -k.camTurnMost, k.camTurnMost), 1 - Math.exp(-dt * k.camTurnEase))
    this.yaw = wrap(this.yaw + this.yawV * dt)
    this.pitch = lerp(this.pitch, pitch, 1 - Math.exp(-dt * k.camTilt))

    head.copy(sim.p).addScaledVector(sim.up, sim.mode === 'bail' ? 0.8 : 1.6)
    head.z += k.camHead
    if (sim.mode === 'air' && !sim.vert && k.classic === 0) {
      // The view goes from take-off to landing and leaves the jump itself to the skater.
      const u = clamp(sim.modeTime / (sim.modeTime + sim.toLand), 0, 1)
      const level = lerp(
        this.takeOff,
        sim.landZ > this.takeOff - 3 * M ? sim.landZ : Math.min(this.takeOff, sim.p.z),
        u * u,
      )
      head.z += (level - sim.p.z) * (1 - k.camArc)
    } else if (sim.mode !== 'air') {
      this.takeOff = sim.p.z
    }
    if (sim.vert || steep) {
      head.z += clamp(v.z * 0.03, -1.5, 1.5)
    }
    const gap = park.field.at(head)
    if (gap < 1) {
      head.addScaledVector(park.field.normal(head, eye), 1 - gap)
    }
    if (!this.started) {
      this.look.copy(head)
    } else {
      this.look.addScaledVector(v, moved)
      this.look.lerp(head, 1 - Math.exp(-dt * k.camFollow))
      if (this.look.distanceTo(head) > 6) {
        this.look.sub(head).setLength(6).add(head)
      }
    }
    // Look point must be in the open for the march to start.
    const lookGap = park.field.at(this.look)
    if (lookGap < 0.9) {
      this.look.addScaledVector(park.field.normal(this.look, eye), 0.9 - lookGap)
    }

    // Blocked behind? Go over the top.
    // Far enough back to see where you are; much further on a big one.
    const height = sim.mode === 'air' ? Math.max(0, sim.p.z - sim.airFrom) : 0
    this.back = lerp(this.back, clamp((height - k.camHighFrom) / k.camHighFull, 0, 1), 1 - Math.exp(-dt * 3))
    const want =
      (sim.mode === 'grind' ? k.camBackGrind : sim.vert ? k.camBackVert : k.camBack) + this.back * k.camBackHigh
    let lift = 0
    let room = 0
    for (const l of [0, -0.25, -0.5, -0.75, -1]) {
      const p = Math.max(-1.35, this.pitch + l)
      const r = this.clear(sim, this.look, this.aim(dir, this.yaw, p), want)
      if (r > room + 1.5) {
        room = r
        lift = p - this.pitch
      }
      if (room > want * 0.8) {
        break
      }
    }
    // Still cramped? Lean round to whichever side has more room.
    let veer = 0
    if (room < want * 0.72) {
      for (const side of [0.55, -0.55, 1.1, -1.1]) {
        for (const l of [-0.1, -0.5]) {
          const p = Math.max(-1.35, this.pitch + l)
          const r = this.clear(sim, this.look, this.aim(dir, this.yaw + side, p), want) - Math.abs(side - this.veer)
          if (r > room + 1.5) {
            room = r
            veer = side
            lift = p - this.pitch
          }
        }
      }
    }
    // A wall close behind: get over it now rather than climb into the skater's hood.
    const tight =
      this.clear(sim, this.look, this.aim(dir, this.yaw + this.veer, clamp(this.pitch + this.lift, -1.4, 1.2)), want) <
      7
    this.veer = lerp(this.veer, veer, 1 - Math.exp(-dt * (tight ? 26 : veer !== 0 ? 7 : 2.5)))
    this.lift = lerp(this.lift, lift, 1 - Math.exp(-dt * (tight ? 30 : this.distance < 7 ? 11 : 4)))
    this.aim(dir, this.yaw + this.veer, clamp(this.pitch + this.lift, -1.4, 1.2))
    const free = this.clear(sim, this.look, dir, want)
    this.distance = !this.started
      ? free
      : Math.min(free, lerp(this.distance, free, 1 - Math.exp(-dt * (this.distance < 7 ? 16 : 7))))
    eye.copy(this.look).addScaledVector(dir, -this.distance)
    const g = park.field.at(eye)
    if (g < 0.6) {
      eye.addScaledVector(park.field.normal(eye, head), 0.6 - g)
    }
    this.minGap = Math.min(this.minGap, park.field.at(eye))

    this.shake *= Math.exp(-dt * 7)
    const s = this.shake * k.camShake
    const T = sim.time * 60
    camera.position.copy(eye)
    camera.up.set(0, 0, 1)
    head.copy(this.look).addScaledVector(dir, 4)
    head.x += Math.sin(T * 1.1) * s
    head.y += Math.sin(T * 1.7 + 1) * s
    head.z += Math.sin(T * 1.3 + 2) * s
    camera.lookAt(head)
    // Never lose them: tip the view just enough to keep head and board in the picture.
    if (k.classic === 0) {
      const most = MathUtils.DEG2RAD * camera.fov * 0.5 * 0.72
      camera.updateMatrixWorld()
      const angle = (up: number) => {
        eye.copy(sim.p).addScaledVector(sim.up, up)
        camera.worldToLocal(eye)
        return Math.atan2(eye.y, -eye.z)
      }
      const [a, b] = [angle(0), angle(2 * M)]
      const [low, high] = [Math.min(a, b), Math.max(a, b)]
      if (high - low < most * 2) {
        camera.rotateX(high > most ? high - most : low < -most ? low + most : 0)
      }
    }
    // Lean a little into fast turns.
    camera.rotateZ(clamp(this.yawV * k.camRoll, -0.07, 0.07))
    const fov = (k.camFov + clamp((speed - k.camFovFrom) / k.camFovFull, 0, 1) * k.camFovFast) * MathUtils.RAD2DEG
    this.fov = lerp(this.fov, fov, 1 - Math.exp(-dt * 3))
    this.punch *= Math.exp(-dt * 5)
    camera.fov = this.fov - this.punch * 13
    camera.near = 0.15
    camera.far = 1500
    camera.updateProjectionMatrix()
    this.started = true
  }
}

const home = new Vector3()
const mid = new Vector3()

/** The opening shot: once round the part from high up, then down behind the skater. `t` runs 0 to 1. */
export const flyover = (sim: Sim, rig: Rig, camera: PerspectiveCamera, t: number) => {
  const { park } = sim
  rig.started = false
  rig.update(sim, camera, 1 / 60)
  home.copy(camera.position)
  dir.copy(sim.p).addScaledVector(sim.up, 3)
  const { min, max } = park.bounds
  mid.addVectors(min, max).multiplyScalar(0.5)
  const size = Math.hypot(max.x - min.x, max.y - min.y)
  const e = t * t * (3 - 2 * t)
  const turn = rig.yaw + Math.PI + (1 - e) * 1.9
  const r = size * (0.72 - 0.2 * e)
  eye.set(mid.x + Math.cos(turn) * r, mid.y + Math.sin(turn) * r, max.z + size * (0.42 - 0.12 * e))
  const down = clamp((t - 0.55) / 0.45, 0, 1)
  const k = down * down * (3 - 2 * down)
  camera.position.lerpVectors(eye, home, k)
  head.copy(mid).setZ(park.floorZ).lerp(dir, k)
  camera.up.set(0, 0, 1)
  camera.lookAt(head)
  camera.fov = lerp(50, sim.k.camFov * MathUtils.RAD2DEG, k)
  camera.updateProjectionMatrix()
  // Land exactly where the chase begins.
  rig.started = t >= 1
}
