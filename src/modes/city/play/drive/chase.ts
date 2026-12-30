import { must, or } from '../../../../core/must'
import { type Object3D, Vector3 } from 'three'
import { Tone } from '../../ui/horns'
import { Bag, drop } from './bits'
import type { Drive } from './drive'
import { Rig } from './rig'
import { clamp } from './eye'
import type { Look } from '../../people/look'

/*
 * Inspection, behind you. One car with a lamp on the roof, which knows the roads and has read the manual. It is a little slower than you with a clear road and a little faster than you with a wall in front:
 * get out of its sight for a few seconds and it goes back to its coffee. Stand still next to it and it has you.
 */
const SAYS = [
  'Pull over. When convenient',
  'Hold still for measuring!',
  'You are out of tolerance',
  'We only want a word. And a reading',
  'Stop! In the name of the drawing!',
  'We have a form for this',
  'Is that a chamfer on your bumper?',
  'You missed a sign. All of them',
  'Feed hold! FEED HOLD!',
  'This will go in the log',
]
const FACE: Look = {
  skin: '#c98d63',
  hair: '#2a1d16',
  cut: 1,
  top: '#2b3f8f',
  legs: '#22305f',
  shoes: '#1c1c22',
  hat: 'police',
  hatColor: '#22305f',
}

export class Chase {
  readonly rig: Rig
  /** 0 to 1: how nearly they have lost you, and how nearly they have you. */
  lost = 0
  got = 0
  far = 0
  over: 'lost' | 'got' | null = null
  private t = 0
  private look = 0
  private line: Array<Vector3> | null = null
  private i = 0
  private jam = 0
  private back = 0
  /** Where it last got anywhere, and since when it has not. */
  private readonly spot = new Vector3()
  private stay = 0
  private side = 0
  private talk = 1.2
  private siren: Tone | null = null
  private readonly lamps: Array<Object3D> = []
  /** No road, no Inspection. */
  static can(d: Drive) {
    return !!d.rig && !!Chase.spot(d)
  }
  readonly drive: Drive
  constructor(drive: Drive) {
    this.drive = drive
    const r = (this.rig = new Rig('car', FACE, drive, '#28408c'))
    const b = new Bag()
    b.box(-0.35, 0, 1.45, 0.3, 1.0, 0.1, '#e8ecf2', 'gloss', { r: 0.03 })
    for (const s of [-1, 1]) {
      b.box(0.2, s * 0.862, 0.62, 2.3, 0.012, 0.16, '#f4f6fa', 'gloss', { r: 0 })
    }
    r.m.body.add(b.done(true, 1))
    for (const s of [-1, 1]) {
      const l = new Bag()
        .box(-0.35, s * 0.3, 1.55, 0.26, 0.36, 0.17, s > 0 ? '#ff4030' : '#3a80ff', 'glow', { r: 0.04, k: 2.2 })
        .done(false, 1)
      r.m.body.add(l)
      this.lamps.push(l)
    }
    drive.root.add(r.m.group)
    this.start()
  }
  /** Behind you, on a road, not on top of you. */
  private static spot(d: Drive) {
    const me = must(d.rig, 'rig')
    const { net } = d.near(me.p).sim
    const o = { x: 0, y: 0, z: 0, dx: 1, dy: 0 }
    let best = { k: Infinity, p: me.p.clone(), h: me.h }
    for (const l of net.lanes) {
      if (!l.turn && !net.dark(l)) {
        for (let s = 0.5; s < l.t.length - 0.5; s += 0.9) {
          l.t.at(s, o)
          const [dx, dy] = [o.x - me.p.x, o.y - me.p.y]
          const far = Math.hypot(dx, dy)
          if (far < 4.5 || far > 22 || Math.abs(o.z - me.p.z) > 2) {
            continue
          }
          const ahead = (dx * Math.cos(me.h) + dy * Math.sin(me.h)) / far
          const k = Math.abs(far - 7) + (ahead > -0.2 ? 5 : 0)
          if (k < best.k && d.clear(o.x, o.y, o.z)) {
            best = { k, p: new Vector3(o.x, o.y, o.z), h: Math.atan2(-dy, -dx) }
          }
        }
      }
    }
    return best.k === Infinity ? null : best
  }
  private start() {
    const best = Chase.spot(this.drive)
    if (!best) {
      this.over = 'lost'
      return
    }
    this.rig.put(best.p, this.drive.along(best.p, best.h))
    this.line = null
    this.look = 0
  }
  step(dt: number) {
    const me = this.drive.rig
    const r = this.rig
    if (this.over || !me || dt <= 0) {
      return
    }
    this.t += dt
    const [dx, dy] = [me.p.x - r.p.x, me.p.y - r.p.y]
    const d = (this.far = Math.hypot(dx, dy))
    const away = Math.abs(me.p.z - r.p.z) > 1.3
    // Which way.
    if ((this.look -= dt) < 0) {
      this.look = 0.35
      this.line = d < 3.2 && !away ? null : this.drive.roadsAt(r.p).line(r.p, me.p)
      this.i = 0
    }
    let to = me.p
    if (this.line) {
      let low = Infinity
      for (let k = this.i; k < Math.min(this.line.length, this.i + 25); k++) {
        const e = Math.hypot(this.line[k]!.x - r.p.x, this.line[k]!.y - r.p.y)
        if (e < low) {
          low = e
          this.i = k
        }
      }
      to = this.line[Math.min(this.line.length - 1, this.i + Math.round((0.9 + r.speed * 0.26) / 0.4))]!
    }
    const turn = Math.atan2(to.y - r.p.y, to.x - r.p.x) - r.h
    let a = Math.atan2(Math.sin(turn), Math.cos(turn))
    // Around whoever is in the way.
    const [c, s] = [Math.cos(r.h), Math.sin(r.h)]
    let near = 1.3 + r.speed * 0.4
    let dodge = 0
    if (d > 2) {
      for (const t of this.drive.world.towns) {
        for (const o of t.sim.cars.list) {
          if (o.state === 'off' || o.taken || Math.abs(o.z - r.p.z) > 0.4) {
            continue
          }
          const [ox, oy] = [o.x - r.p.x, o.y - r.p.y]
          const along = ox * c + oy * s
          const across = -ox * s + oy * c
          if (along < 0.2 || along > near + o.len / 2 || Math.abs(across) > 0.46) {
            continue
          }
          near = along
          this.side = this.side !== 0 ? this.side : across > 0.08 ? -1 : 1
          dodge = this.side * 0.75
        }
      }
    }
    if (dodge !== 0) {
      a = clamp(a, -0.3, 0.3) + dodge
    } else {
      this.side = 0
    }
    // Quick enough for what you drive, but not when it is close: it would like to talk, not to push.
    r.force = clamp(me.spec.top / r.spec.top, 0.55, 1.5) * (d > 9 ? 1.32 : d > 4 ? 1.06 : 0.9)
    if (this.back > 0) {
      this.back -= dt
      r.step(dt, { x: Math.sign(a), y: -1, hand: false, hop: false, boost: false, up: 0 })
    } else {
      const slow = d < 1.5 && me.speed < 1.2
      r.step(dt, {
        x: clamp(-a * 2.4, -1, 1),
        y: slow ? (r.f > 0.6 ? -1 : 0) : Math.abs(a) > 0.9 && r.f > 1.7 ? 0 : 1,
        hand: Math.abs(a) > 1.1 && r.f > 2.4,
        hop: false,
        boost: false,
        up: 0,
      })
      this.jam = r.speed < 0.3 && !slow ? this.jam + dt : 0
      if (this.jam > 0.7) {
        this.jam = 0
        this.back = 0.7
        this.side = Math.random() < 0.5 ? 1 : -1
      }
    }
    // To and fro on one spot is no chase: it comes from somewhere else.
    if (this.spot.distanceTo(r.p) > 1.4 || d < 1.8) {
      this.spot.copy(r.p)
      this.stay = 0
    } else if ((this.stay += dt) > 2.4) {
      this.stay = 0
      if (d > 3.2) {
        this.start()
      }
    }
    this.push(me)
    // Lost, or had.
    const seen =
      d < 8.5 ||
      (d < 14 &&
        !this.drive.solid.ray(a_.set(r.p.x, r.p.y, r.p.z + 0.3), b_.set(dx, dy, me.p.z - r.p.z).normalize(), d, 0.02))
    this.lost = clamp(this.lost + (seen ? -dt / 2.4 : dt / 3.3), 0, 1)
    this.got = clamp(this.got + (d < 1.6 && me.speed < 1.1 && !away && this.t > 4.5 ? dt / 1.5 : -dt / 1.6), 0, 1)
    if (this.lost >= 1 || this.t > 60) {
      this.over = 'lost'
    } else if (this.got >= 1) {
      this.over = 'got'
    }
    // A lamp, a horn, and a remark.
    const on = (this.t * 2.6) % 1 < 0.5
    this.lamps[0]!.visible = on
    this.lamps[1]!.visible = !on
    if (!this.siren || this.siren.over) {
      this.siren = new Tone('hilo', { vol: 0.36, rate: 0.94, at: r.p })
    }
    this.siren.keep(r.p)
    if ((this.talk -= dt) < 0) {
      this.talk = 4.5 + Math.random() * 3
      if (d < 12) {
        this.drive.says.say(
          SAYS[Math.floor(Math.random() * SAYS.length)]!,
          () => (this.over ? null : c_.copy(r.p).setZ(r.p.z + 0.5)),
          2.2,
        )
      }
    }
  }
  /** Bumper to bumper. It minds more than you do. */
  private push(me: Rig) {
    const r = this.rig
    if (Math.abs(me.p.z - r.p.z) > 0.5) {
      return
    }
    for (const u of me.balls) {
      for (const w of r.balls) {
        const [ax, ay] = [me.p.x + Math.cos(me.h) * u, me.p.y + Math.sin(me.h) * u]
        const [bx, by] = [r.p.x + Math.cos(r.h) * w, r.p.y + Math.sin(r.h) * w]
        let [ex, ey] = [bx - ax, by - ay]
        const l = or(Math.hypot(ex, ey), 1e-3)
        const over = me.r + r.r - l
        if (over <= 0) {
          continue
        }
        ex /= l
        ey /= l
        r.p.x += ex * over * 0.8
        r.p.y += ey * over * 0.8
        me.p.x -= ex * over * 0.2
        me.p.y -= ey * over * 0.2
        const into = (r.v.x - me.v.x) * ex + (r.v.y - me.v.y) * ey
        if (into < 0) {
          r.v.x -= ex * into * 1.1
          r.v.y -= ey * into * 1.1
          me.v.x += ex * into * 0.25
          me.v.y += ey * into * 0.25
          if (-into > 0.8) {
            this.drive.hit(me, -into * 0.6, ax + ex * me.r, ay + ey * me.r)
          }
        }
      }
    }
  }
  end() {
    this.siren?.stop()
    for (const l of this.lamps) {
      drop(l)
    }
    this.rig.end()
  }
}
const a_ = new Vector3()
const b_ = new Vector3()
const c_ = new Vector3()
