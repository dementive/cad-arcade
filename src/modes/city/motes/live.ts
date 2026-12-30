import { type InstancedMesh, Matrix4, Vector3 } from 'three'
import { inSight } from '../world/sight'
import type { World } from '../world/world'
import type { Biome } from '../biomes/biome'
import type { Name } from './kinds'
import { Show } from './show'

/* What moves and leaves something behind: cars, trains, racers, people. Only near you, and a few of them each frame. And now and then something nobody asked for. */
const m_ = new Matrix4()
const p_ = new Vector3()
const NEAR = 46
/** Kinds, and how many of them there are next to the others. */
const AROUND: Record<Biome, ReadonlyArray<readonly [Name, number]>> = {
  downtown: [
    ['pollen', 0.6],
    ['pollen', 0.6],
    ['green', 0.12],
    ['seed', 0.12],
  ],
  alps: [
    ['frost', 1],
    ['diamond', 0.8],
    ['frost', 1],
  ],
  tundra: [
    ['frost', 1],
    ['diamond', 1],
    ['spindrift', 0.1],
  ],
  desert: [
    ['grain', 1],
    ['grain', 1],
    ['sand', 0.16],
  ],
  savanna: [
    ['pollen', 0.7],
    ['grain', 0.6],
    ['seed', 0.2],
  ],
  jungle: [
    ['pollen', 0.8],
    ['firefly', 0.5],
    ['green', 0.3],
  ],
  swamp: [
    ['firefly', 0.6],
    ['pollen', 0.5],
    ['dragonfly', 0.1],
  ],
  coast: [
    ['pollen', 0.4],
    ['seed', 0.15],
  ],
  blossom: [
    ['petal', 1],
    ['petal', 1],
    ['pollen', 0.5],
  ],
  autumn: [
    ['leaf', 0.7],
    ['leaf', 0.7],
    ['pollen', 0.3],
    ['firefly', 0.3],
  ],
  volcano: [
    ['ash', 1],
    ['ember', 0.25],
    ['ash', 1],
  ],
  glow: [['spore', 0.7]],
  swarf: [
    ['chip', 0.6],
    ['glint', 1],
    ['glint', 1],
  ],
  redwood: [
    ['pollen', 1],
    ['firefly', 0.4],
    ['green', 0.2],
  ],
  rice: [
    ['pollen', 0.6],
    ['firefly', 0.4],
    ['dragonfly', 0.12],
    ['seed', 0.1],
  ],
  highland: [
    ['seed', 0.35],
    ['pollen', 0.6],
  ],
}
const pick = <T>(l: ReadonlyArray<T>) => l[Math.floor(Math.random() * l.length)]!

export class Live {
  readonly show: Show
  private car = 0
  private walker = 0
  private next = 6
  private air: ReturnType<World['air']['at']> | undefined
  private readonly racers: { mesh: InstancedMesh; was: Array<[number, number, number]> } | null = null
  private readonly bend: Array<{ x: number; y: number; turn: number }> = []
  /** Where something is being put up again, and who welds there. */
  private mends: Array<{ t: number; at: Array<[number, number, number, number]> }> = []
  mend(x: number, y: number, z: number, r: number) {
    if (this.mends.length > 9) {
      return
    }
    const at = Array.from({ length: Math.min(6, 2 + Math.round(r / 2)) }, (): [number, number, number, number] => {
      const [a, d] = [Math.random() * 6.283, Math.sqrt(Math.random()) * r * 0.8]
      return [x + Math.cos(a) * d, y + Math.sin(a) * d, z + 0.15 + Math.random() * 0.9, Math.random() * 9]
    })
    this.mends.push({ t: -7, at })
  }
  private weld(dt: number) {
    const { motes } = this.w
    this.mends = this.mends.filter((m) => (m.t += dt) < 24)
    for (const m of this.mends) {
      if (m.t > 0) {
        for (const [x, y, z, k] of m.at) {
          // On for a while, off for a while, each at a time of its own.
          if (Math.sin(m.t * 1.7 + k * 3) < 0.1) {
            continue
          }
          if (Math.random() < dt * 34) {
            motes.burst('arc', x, y, z, 1)
          }
          motes.burst('weld', x, y, z, Math.floor(dt * 34 + Math.random()), { floor: z - 0.5 })
          if (Math.random() < dt * 3) {
            motes.burst('fume', x, y, z + 0.1, 1, { size: 1.6 })
          }
        }
      }
    }
  }
  private readonly w: World
  constructor(w: World, racers: InstancedMesh | null) {
    this.w = w
    this.show = new Show(w.motes)
    if (racers) {
      this.racers = { mesh: racers, was: [] }
    }
  }
  update(dt: number, eye: Vector3, focus: Vector3) {
    const { w } = this
    this.show.update(dt)
    if (dt === 0 || w.plan.bare) {
      return
    }
    const { motes } = w
    const air = (this.air = w.air.at(focus.x, focus.y, this.air))
    const wet = Math.max(air.rain, 0)
    const close = eye.distanceTo(focus) < 60
    // A dozen cars a frame, one after the other: each comes up often enough.
    if (close) {
      const lists = [...w.towns.map((t) => t.sim.cars.list), w.high.cars.list]
      const all = lists.reduce((n, l) => n + l.length, 0)
      const share = Math.min(1, all / (120 * Math.max(dt, 1 / 120)) / 12)
      for (let k = 0; k < Math.min(120, all); k++) {
        let i = (this.car = (this.car + 1) % Math.max(1, all))
        const list = lists.find((l) => (i < l.length ? true : ((i -= l.length), false)))
        const v = list?.[i]
        if (!v || v.state === 'off' || v.state === 'parked' || v.z < -900) {
          continue
        }
        const off = Math.hypot(v.x - eye.x, v.y - eye.y, v.z - eye.z)
        if (off > NEAR || !inSight(v.x, v.y, v.z)) {
          continue
        }
        const [c, s] = [Math.cos(v.h), Math.sin(v.h)]
        const back = v.len * 0.52
        const big = v.kind === 'lorry' || v.kind === 'bus'
        const [x, y] = [v.x - c * back + s * v.wid * 0.3, v.y - s * back - c * v.wid * 0.3]
        // Pulling away it works, rolling along it hardly breathes.
        const often = share * dt * 60 * (0.1 + Math.min(0.5, Math.max(0, v.a) * 0.3))
        if (Math.random() < often * (big ? 1 : 0.5)) {
          motes.burst(big ? 'soot' : 'exhaust', x, y, v.z + (big ? 0.12 : 0.05), 1, {
            v: [-c * 0.25 + c * v.v * 0.35, -s * 0.25 + s * v.v * 0.35, 0.03],
          })
        }
        if (v.v > 0.7 && wet > 0.12 && Math.random() < share * dt * 40 * wet) {
          motes.burst('spray', v.x - c * back, v.y - s * back, v.z + 0.04, 2, {
            v: [c * v.v * 0.4, s * v.v * 0.4, 0.1],
          })
        }
        if (v.v > 0.7 && air.white > 0.25 && Math.random() < share * dt * 24) {
          motes.burst('powder', v.x - c * back, v.y - s * back, v.z + 0.03, 1, {
            v: [c * v.v * 0.4, s * v.v * 0.4, 0.1],
            size: 0.7,
          })
        }
      }
      // People, too: breath in the cold, hearts now and then.
      const crowd = w.sim.feet.list
      for (let k = 0; k < 24 && crowd.length !== 0; k++) {
        const q = crowd[(this.walker = (this.walker + 1) % crowd.length)]!
        if (Math.hypot(q.x - eye.x, q.y - eye.y, q.z - eye.z) > 20) {
          continue
        }
        if (air.snow > 0.05 || air.white > 0.3) {
          if (Math.random() < 0.3) {
            motes.burst('breath', q.x + Math.cos(q.h) * 0.05, q.y + Math.sin(q.h) * 0.05, q.z + 0.32, 1, {
              v: [Math.cos(q.h) * 0.14, Math.sin(q.h) * 0.14, 0.03],
            })
          }
        } else if (wet > 0.25 && q.v > 0.1 && Math.random() < 0.2) {
          motes.burst('splash', q.x, q.y, q.z + 0.02, 3, { wide: 0.4, floor: q.z })
        } else if (q.lead && q.lead.v < 0.05 && q.v < 0.05 && Math.random() < 0.004) {
          motes.burst('heart', (q.x + q.lead.x) / 2, (q.y + q.lead.y) / 2, q.z + 0.42, 4, { over: 1.4 })
        }
      }
    }
    this.look.copy(focus)
    this.weld(dt)
    this.shifts(dt)
    this.around(dt, eye, focus)
    this.rails(dt, eye)
    this.race(dt, eye)
    if ((this.next -= dt) < 0) {
      this.next = (7 + Math.random() * 9) * (1 - w.sky.far * 0.55)
      this.event(focus)
    }
  }
  private readonly look = new Vector3()
  /** One of the cells under water, rather one where you are looking. */
  wet(cells: ArrayLike<number>, z: number): [number, number, number] | null {
    const f = this.w.top.field
    let [best, near]: [[number, number, number] | null, number] = [null, Infinity]
    for (let k = 0; k < 7; k++) {
      const n = cells[Math.floor(Math.random() * cells.length)]
      if (n === undefined) {
        return null
      }
      const [x, y] = [f.px(n % f.nx) + Math.random() - 0.5, f.py(Math.floor(n / f.nx)) + Math.random() - 0.5]
      const d = Math.hypot(x - this.look.x, y - this.look.y)
      if (d < near) {
        near = d
        best = [x, y, z + 0.05]
      }
    }
    return best
  }
  /** What hangs in the air wherever you happen to be, by the country it is. */
  private around(dt: number, eye: Vector3, focus: Vector3) {
    const { w } = this
    const off = eye.distanceTo(focus)
    if (off > 75) {
      return
    }
    const { field, land, biomes } = w.top
    const reach = Math.min(26, Math.max(5, off * 0.95))
    // Looking along the street there is more in front of you than where you look.
    for (let i = Math.floor(dt * 60 + Math.random()); i > 0; i--) {
      const [a, d, k] = [Math.random() * 6.283, Math.sqrt(Math.random()) * reach, 0.25 + Math.random() * 0.9]
      const [x, y] = [eye.x + (focus.x - eye.x) * k + Math.cos(a) * d, eye.y + (focus.y - eye.y) * k + Math.sin(a) * d]
      const high = land.at(x, y)
      const z = !Number.isNaN(high) ? high : field.heightAt(x, y)
      if (!Number.isFinite(z) || Math.abs(z - focus.z) > 14 || biomes.zones.length === 0) {
        continue
      }
      const [kind, share] = pick(AROUND[biomes.at(x, y, z)])
      if (Math.random() > share) {
        continue
      }
      w.motes.burst(kind, x, y, z + (kind === 'frost' ? 0.03 : 0.1), 1, {
        wide: 0.5,
        floor: z + 0.02,
        size: Math.min(2.2, Math.max(1, off / 11)),
      })
    }
  }
  private change = 20
  private shift = 0
  private mix = 0
  /** Smoke comes from only half the chimneys at a time: the other half is cold, and now and then they swap. */
  private shifts(dt: number) {
    if ((this.change -= dt) < 0) {
      this.change = 35 + Math.random() * 25
      this.shift = 1 - this.shift
    }
    const was = this.mix
    this.mix += (this.shift - this.mix) * Math.min(1, dt / 9)
    if (Math.abs(this.mix - was) < 0.0005 && was !== 0) {
      return
    }
    this.w.motes.turn('smoke 0', 1 - this.mix)
    this.w.motes.turn('smoke 1', this.mix)
  }
  /** Wheels on a tight bend. */
  private rails(dt: number, eye: Vector3) {
    const { w } = this
    w.trains?.calls.forEach((t, i) => {
      const was = (this.bend[i] ??= { x: t.dir.x, y: t.dir.y, turn: 0 })
      const turn = Math.abs(was.x * t.dir.y - was.y * t.dir.x) / dt
      was.x = t.dir.x
      was.y = t.dir.y
      if (turn < 2) {
        was.turn += (turn - was.turn) * Math.min(1, dt * 4)
      }
      if (was.turn < 0.16 || t.pos.z < -900 || t.pos.distanceTo(eye) > 130 || Math.random() > was.turn * dt * 70) {
        return
      }
      const side = was.x * t.dir.y - was.y * t.dir.x > 0 ? -1 : 1
      w.motes.burst('spark', t.pos.x - t.dir.y * 0.16 * side, t.pos.y + t.dir.x * 0.16 * side, t.pos.z - 0.26, 5, {
        v: [-t.dir.x * 1.6, -t.dir.y * 1.6, 0.2],
        wide: 0.7,
        floor: t.pos.z - 0.3,
      })
    })
  }
  private race(dt: number, eye: Vector3) {
    const r = this.racers
    if (!r || dt <= 0) {
      return
    }
    for (let i = 0; i < r.mesh.count; i++) {
      r.mesh.getMatrixAt(i, m_)
      p_.setFromMatrixPosition(m_)
      const h = Math.atan2(m_.elements[1], m_.elements[0])
      const was = (r.was[i] ??= [p_.x, p_.y, h])
      const turn = Math.abs(Math.atan2(Math.sin(h - was[2]), Math.cos(h - was[2]))) / dt
      const v = Math.hypot(p_.x - was[0], p_.y - was[1]) / dt
      r.was[i] = [p_.x, p_.y, h]
      if (v > 20 || p_.distanceTo(eye) > 80) {
        continue
      }
      if (turn > 1.1 && Math.random() < dt * 26) {
        this.w.motes.burst('tire', p_.x - Math.cos(h) * 0.3, p_.y - Math.sin(h) * 0.3, p_.z + 0.03, 1, {
          v: [Math.cos(h) * v * 0.3, Math.sin(h) * v * 0.3, 0.05],
          size: 0.8,
        })
      }
      if (turn > 1.6 && Math.random() < dt * 3) {
        this.w.motes.burst('spark', p_.x, p_.y, p_.z + 0.02, 5, {
          v: [Math.cos(h) * v * 0.6, Math.sin(h) * v * 0.6, 0.3],
          wide: 0.4,
          floor: p_.z,
          size: 0.7,
        })
      }
    }
  }
  /** Something small to look at, somewhere in the picture. */
  private event(focus: Vector3) {
    const { w, show } = this
    const l = w.top
    const night = w.u.uNight.value
    const any = <T extends { x: number; y: number; z: number }>(list: Array<T>, far = 60): T | null => {
      const near = list
        .filter((q) => inSight(q.x, q.y, q.z))
        .sort((a, b) => Math.hypot(a.x - focus.x, a.y - focus.y) - Math.hypot(b.x - focus.x, b.y - focus.y))
      const n = Math.min(near.length, 9)
      const q = near[Math.floor(Math.random() * n)]
      return q && Math.hypot(q.x - focus.x, q.y - focus.y) < Math.max(far, w.sky.far * 999) ? q : null
    }
    const doors = (use: string) =>
      l.map.buildings.filter((b) => b.use === use).map((b) => ({ x: b.door.x, y: b.door.y, z: b.door.z }))
    const stage = () => any(l.stages, 90)
    const what = Math.random()
    const calm = w.air.part.rain < 0.1 && w.air.part.wind < 0.8
    if (what < 0.3 && calm && night < 0.6) {
      const q = any([...doors('fun'), ...doors('school'), ...doors('shop')], 90)
      if (q) {
        show.balloons(q.x, q.y, q.z + 0.4, 3 + Math.floor(Math.random() * 9))
      }
    } else if (what < 0.55) {
      const q = any(
        l.chimneys.map(([x, y, z]) => ({ x, y, z })),
        90,
      )
      if (q) {
        show.puffRing(q.x, q.y, q.z + 0.1, 0.7 + w.sky.far * 1.6)
      }
    } else if (what < 0.8 && calm) {
      const q = stage()
      if (q) {
        for (let i = 0; i < 4; i++) {
          show.confetti(q.x + Math.cos(i * 1.57) * 1.6, q.y + Math.sin(i * 1.57) * 1.6, q.z + 0.3, 60, 1, q.z)
        }
      }
    } else if (night > 0.7 && calm) {
      const q = stage() ?? any(doors('fun'), 90)
      if (q) {
        for (let i = 0; i < 3; i++) {
          show.rocket(q.x, q.y, q.z + 0.5, Math.max(w.part.max.z, q.z) + 12 + Math.random() * 10, i * 0.9)
        }
      }
    }
  }
}
