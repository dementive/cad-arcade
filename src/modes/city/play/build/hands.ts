import { must } from '../../../../core/must'
import { Mesh, type MeshStandardMaterial, Vector3, Vector4 } from 'three'
import { quick } from '../../render/resolve'
import type { Spot } from './ground'
import type { Build } from './index'
import { global, type Item, local, type Way } from './item'
import { Clay, Mason } from './mason'
import { clock, matter } from './matter'
import { KINDS } from './pieces'
import { type Aim, aim, hung, settle, sidestep, snap, wallNear } from './place'
import { footing } from './grounds'
import { fitHole, RULES, seek } from './rules'
import { sounds } from './sound'
import { lookFor } from './style'

/** The hands: what the pointer does to the town. Left builds; right, two fingers or the space bar with the left turn and move the picture. */

const LINES = ['path', 'wall', 'fence', 'hedge'] as const
const isLine = (t: string): t is (typeof LINES)[number] => (LINES as ReadonlyArray<string>).includes(t)
export interface Knob {
  id: 'l0' | 'l1' | 'd0' | 'd1' | 'h' | 't'
  at: Vector3
  sx: number
  sy: number
  on: boolean
}

type Doing =
  | { what: 'none' }
  | { what: 'turn' | 'pan'; x: number; y: number; moved: number; button: number }
  | { what: 'grow'; id: number; x: number; y: number; from: number; base: number; bays: number; good: Item; up: number }
  | { what: 'line'; id: number; pts: Array<number>; len: number; way: Way }
  | {
      what: 'body'
      id: number
      dx: number
      dy: number
      dz: number
      x: number
      y: number
      moved: boolean
      good: Item
      fresh?: boolean
      spin: boolean
    }
  | { what: 'knob'; id: number; knob: Knob['id']; start: Item; good: Item; x: number; y: number; n: number }
  | { what: 'erase'; n: number }

const _v = new Vector3()
/** A finger covers about this much: what is put down is shown this far above it. */
export const LIFT = 72

const _lead = new Vector3()
export class Hands {
  /** Where the pointer is, in the picture. */
  px = -1
  py = -1
  over = false
  private doing: Doing = { what: 'none' }
  aimed: Aim | null = null
  /** What would be put down now. */
  ghost: Item | null = null
  why = ''
  private mesh: Mesh | null = null
  private made = ''
  private readonly tint = { value: new Vector4() }
  readonly pale: MeshStandardMaterial
  private pull = { x: 0, y: 0, t: 0, key: '' }
  /** Turned by hand: no longer by what is round it. */
  spin: number | null = null
  floors = 0
  /** Under the pointer, with knobs. */
  focus: number | null = null
  /** Clicked: with its little menu. */
  chosen: number | null = null
  knobs: Array<Knob> = []
  private wheel = 0
  private swipe = { t: -1e9, mouse: false, busy: false, side: false }
  private touches = new Map<number, { x: number; y: number }>()
  private pinch = 0
  private twist = 0
  /** A finger, not a mouse: what it points at is shown above it, because the finger covers the spot. */
  coarse = false
  /** How far above the finger it aims, in pixels. */
  lift = 0
  /** The finger is down and has put nothing yet: it is put down when it lifts. */
  private aiming = false
  straight = false
  loose = false
  private stop: Array<() => void> = []
  readonly g: Build
  constructor(g: Build) {
    this.g = g
    const { el } = g.stage
    this.pale = quick(matter(g.stage.world.u, this.tint)) as MeshStandardMaterial
    this.pale.transparent = true
    this.pale.opacity = 0.72
    const on = <K extends keyof HTMLElementEventMap>(
      t: HTMLElement | Window,
      type: K,
      f: (e: HTMLElementEventMap[K]) => void,
      o?: AddEventListenerOptions,
    ) => {
      t.addEventListener(type, f as EventListener, o)
      this.stop.push(() => t.removeEventListener(type, f as EventListener, o))
    }
    on(el, 'pointerdown', this.down)
    on(el, 'pointermove', this.move)
    on(el, 'pointerup', this.up)
    on(el, 'pointercancel', this.up)
    on(el, 'pointerleave', () => {
      this.over = false
    })
    on(el, 'contextmenu', (e) => e.preventDefault())
    on(el, 'wheel', this.roll, { passive: false })
  }
  end() {
    for (const f of this.stop) f()
    this.mesh?.geometry.dispose()
    this.pale.dispose()
  }
  get busy() {
    return this.doing.what !== 'none' && this.doing.what !== 'turn' && this.doing.what !== 'pan'
  }
  /** The one that is being pulled out right now. */
  get growing() {
    return this.doing.what === 'grow' ? this.doing.id : 0
  }
  /** What the one in hand rests on: the place under it, or the wall behind it. */
  rest: Aim | null = null
  private step: { x: number; y: number; t: number } | null = null
  /** Put down here: until the hand moves on, one sees what one has built and not the next. */
  private admire: { x: number; y: number } | null = null
  /** What holds it up where there is no ground: seen before it is put down. */
  private legs: Mesh | null = null
  private legsOf = ''
  private spots: Spot[] = []
  /** How far it has stepped aside to fit. */
  private aside = { x: 0, y: 0 }
  private spotsAt = ''
  private spotsX = 0
  private spotsY = 0
  get moving() {
    return this.doing.what === 'turn' || this.doing.what === 'pan'
  }

  private ndc(): [number, number] {
    const r = this.g.stage.el.getBoundingClientRect()
    return [((this.px - r.left) / r.width) * 2 - 1, 1 - ((this.py - this.lift - r.top) / r.height) * 2]
  }
  /** Where a place in the world is in the picture. */
  screen(v: Vector3): [number, number, boolean] {
    const r = this.g.stage.el.getBoundingClientRect()
    _v.copy(v).project(this.g.stage.camera)
    return [r.left + ((_v.x + 1) / 2) * r.width, r.top + ((1 - _v.y) / 2) * r.height, _v.z < 1]
  }
  private look(items: boolean) {
    const [x, y] = this.ndc()
    return aim(this.g.town, this.g.stage.camera, x, y, items)
  }
  /** Along the ray to a level. */
  private level(z: number): [number, number] | null {
    const [x, y] = this.ndc()
    const c = this.g.stage.camera
    const o = new Vector3().setFromMatrixPosition(c.matrixWorld)
    const d = _v.set(x, y, 0.5).unproject(c).sub(o).normalize()
    const t = (z - o.z) / d.z
    return t > 0 && t < 900 ? [o.x + d.x * t, o.y + d.y * t] : null
  }

  // ---------------------------------------------------------------- the pointer
  private down = (e: PointerEvent) => {
    const { g } = this
    g.stage.el.setPointerCapture(e.pointerId)
    g.awake()
    this.px = e.clientX
    this.py = e.clientY
    this.over = true
    this.coarse = e.pointerType === 'touch'
    this.lift = 0
    if (e.pointerType === 'touch') {
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (this.touches.size === 2) {
        this.aiming = false
        this.drop(true)
        const two = [...this.touches.values()]
        const [a, b] = [must(two[0], 'touch'), must(two[1], 'touch')]
        this.pinch = Math.hypot(a.x - b.x, a.y - b.y)
        this.twist = Math.atan2(b.y - a.y, b.x - a.x)
        this.doing = { what: 'pan', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, moved: 0, button: 0 }
        g.eye.grab(...this.ndc(), null)
        return
      }
    }
    if (this.busy) return
    this.straight = e.shiftKey
    this.loose = e.altKey
    const space = g.stage.keys.down('Space')
    if (e.button === 1 || (e.button === 0 && space) || (e.button === 2 && e.shiftKey)) {
      this.doing = { what: 'pan', x: e.clientX, y: e.clientY, moved: 0, button: e.button }
      g.eye.grab(...this.ndc(), this.look(true))
      return
    }
    if (e.button === 2 || (e.button === 0 && e.ctrlKey)) {
      this.doing = { what: 'turn', x: e.clientX, y: e.clientY, moved: 0, button: e.button }
      g.eye.hold()
      return
    }
    if (e.button) return
    this.sight()
    if (this.coarse) {
      // A knob of the house that is chosen, or a house: under the finger. Anything to be put down: above it, until the finger lifts.
      if (this.chosen === null) {
        this.focus = null
        this.knobs = []
      } else {
        this.knobbing()
      }
      if (!this.knobs.some((k) => k.on) && !this.aimed?.item && g.tool && g.tool !== 'erase' && !isLine(g.tool)) {
        this.lift = window.innerHeight < 500 ? LIFT - 16 : LIFT
        this.chosen = null
        this.aiming = true
        this.sight()
        return
      }
    }
    // Exactly where the hand is now, not where it was a picture ago.
    if (this.ghost) this.haunt(1)
    this.press()
  }
  private press() {
    const { g } = this
    const knob = this.knobs.find((k) => k.on)
    if (knob && this.focus !== null) {
      const i = g.town.items.get(this.focus)
      if (i) {
        g.learn('knob')
        this.doing = { what: 'knob', id: i.id, knob: knob.id, start: i, good: i, x: this.px, y: this.py, n: 0 }
        g.town.hot = i.id
        sounds.pick()
      }
      return
    }
    if (g.tool === 'erase') {
      this.doing = { what: 'erase', n: 0 }
      this.rub()
      return
    }
    const hit = this.aimed
    if (hit?.item && !isLine(g.tool) && !(this.ghost && !this.why)) {
      const i = hit.item
      const p = this.level(hit.z) ?? [hit.x, hit.y]
      this.doing = {
        what: 'body',
        id: i.id,
        dx: i.x - p[0],
        dy: i.y - p[1],
        dz: hit.z,
        x: this.px,
        y: this.py,
        moved: false,
        good: i,
        spin: false,
      }
      return
    }
    this.chosen = null
    g.tell()
    if (!g.tool) {
      this.doing = { what: 'turn', x: this.px, y: this.py, moved: 0, button: 0 }
      g.eye.hold()
      return
    }
    if (isLine(g.tool)) {
      if (!hit) return
      if (!g.mayLine(g.tool)) {
        sounds.no()
        return
      }
      const [x, y] = this.join(hit.x, hit.y)
      const way: Way = {
        id: g.town.next++,
        kind: g.tool,
        pts: [x, y],
        w: g.tool === 'path' ? g.wide : 0.4,
        h: g.wallHigh,
        look: lookFor(g.land.biome(x, y), g.next()),
        seed: g.next(),
      }
      this.doing = { what: 'line', id: way.id, pts: [x, y], len: 0, way }
      return
    }
    // Something out of the hand.
    const i = this.ghost
    if (!i) return
    if (this.why) {
      sounds.no()
      g.flash(this.why, i)
      return
    }
    const k = KINDS[i.kind]
    const id = g.town.next++
    const born: Item = { ...i, id }
    if (!g.take(born)) {
      sounds.no()
      return
    }
    g.town.hot = id
    g.town.put(born)
    this.doing = { what: 'grow', id, x: born.x, y: born.y, from: born.turn, base: born.h, bays: 1, good: born, up: 0 }
    sounds.knock(2)
    g.dust.ring(born.x, born.y, born.z, born.l, born.d, born.turn, 0.5)
    void k
  }
  private move = (e: PointerEvent) => {
    const { g } = this
    const [dx, dy] = [e.clientX - this.px, e.clientY - this.py]
    this.px = e.clientX
    this.py = e.clientY
    this.over = true
    this.straight = e.shiftKey
    this.loose = e.altKey
    if (e.pointerType === 'touch') {
      const t = this.touches.get(e.pointerId)
      if (t) {
        t.x = e.clientX
        t.y = e.clientY
      }
      if (this.touches.size === 2 && this.doing.what === 'pan') {
        const two = [...this.touches.values()]
        const [a, b] = [must(two[0], 'touch'), must(two[1], 'touch')]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        const [mx, my] = [(a.x + b.x) / 2, (a.y + b.y) / 2]
        const h = g.stage.el.clientHeight
        g.eye.pan((mx - this.doing.x) / h, (my - this.doing.y) / h)
        if (this.pinch) g.eye.zoom(Math.log(this.pinch / d))
        this.pinch = d
        // Two fingers turning round each other turn the picture.
        const to = Math.atan2(b.y - a.y, b.x - a.x)
        g.eye.turn(Math.atan2(Math.sin(this.twist - to), Math.cos(this.twist - to)), 0)
        this.twist = to
        this.doing.x = mx
        this.doing.y = my
        return
      }
    }
    const d = this.doing
    if (d.what === 'turn' || d.what === 'pan') {
      const h = g.stage.el.clientHeight
      d.moved += Math.abs(dx) + Math.abs(dy)
      if (d.what === 'turn') {
        if (d.moved > 60) g.learn('turn')
        g.eye.turn((dx / h) * 3.3, (dy / h) * 2.6)
      } else if (!g.eye.haul(...this.ndc())) g.eye.pan(dx / h, dy / h)
    }
  }
  private up = (e: PointerEvent) => {
    this.touches.delete(e.pointerId)
    if (this.touches.size) return
    if (e.type === 'pointerup') {
      this.px = e.clientX
      this.py = e.clientY
    }
    if (this.aiming) {
      this.aiming = false
      if (e.type === 'pointerup' && this.doing.what === 'none') {
        this.sight()
        if (this.ghost) this.haunt(1)
        this.press()
        this.drop()
      }
      this.lift = 0
      return
    }
    this.lift = 0
    const d = this.doing
    if ((d.what === 'turn' || d.what === 'pan') && d.button === e.button) {
      this.doing = { what: 'none' }
      this.g.eye.free()
      if (d.button === 2 && d.moved < 5) this.g.putAway()
      return
    }
    if (e.button === 0 || e.type === 'pointercancel') this.drop(e.type === 'pointercancel')
  }
  /** Lets go of whatever is in hand. */
  drop(cancel = false) {
    const { g } = this
    const d = this.doing
    // A quick flick may be over before the picture has caught up: it ends where the hand let go.
    if (!cancel) {
      if (d.what === 'grow') this.grow(d, 1)
      else if (d.what === 'body') this.carry(d, 1)
      else if (d.what === 'knob') this.pullKnob(d)
      else if (d.what === 'line') this.stroke(d)
    }
    if (d.what === 'pan' || d.what === 'turn') g.eye.free()
    this.doing = { what: 'none' }
    g.town.hot = null
    if (d.what === 'grow') {
      const i = g.town.items.get(d.id)
      if (!i) return
      if (cancel || i.id !== d.id) {
        g.town.remove(d.id)
        g.back1()
        return
      }
      const size = i.l * i.d * Math.sqrt(i.h)
      sounds.thud(size)
      g.dust.ring(i.x, i.y, i.z, i.l, i.d, i.turn, 1)
      g.shake(Math.min(0.05, size * 0.002))
      g.placed(i)
      this.spin = this.easy = null
      this.admire = { x: this.px, y: this.py }
    } else if (d.what === 'line') {
      const w = g.town.ways.get(d.id)
      if (!w) return
      if (cancel || d.len < 0.7) {
        g.town.remove(d.id)
        g.commit()
        return
      }
      if (d.way.kind === 'path') sounds.thud(1)
      else sounds.thud(3)
      g.drawn(w)
    } else if (d.what === 'body') {
      if (!d.moved) {
        this.chosen = this.chosen === d.id ? null : d.id
        sounds.pick()
        g.tell()
        return
      }
      const i = g.town.items.get(d.id)!
      if (cancel || (i !== d.good && this.why)) {
        g.town.put(d.good)
        sounds.no()
      } else {
        sounds.thud(i.l * i.d * 0.6)
        g.dust.ring(i.x, i.y, i.z, i.l, i.d, i.turn, 0.8)
      }
      g.commit()
    } else if (d.what === 'knob') {
      const i = g.town.items.get(d.id)!
      if (cancel || this.why) {
        g.town.put(d.good)
        if (this.why) sounds.no()
      } else if (i !== d.start) {
        sounds.thud(i.l * i.d * 0.5)
        g.dust.ring(i.x, i.y, i.z, i.l, i.d, i.turn, 0.5)
      }
      g.commit()
    } else if (d.what === 'erase') g.commit()
    this.why = ''
  }
  private roll = (e: WheelEvent) => {
    e.preventDefault()
    const { g } = this
    g.awake()
    this.px = e.clientX
    this.py = e.clientY
    this.over = true
    const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1
    const [dx, dy] = [e.deltaX * unit, e.deltaY * unit]
    // Two fingers or a wheel? The first of a row tells: a wheel comes in notches, straight up and down.
    const now = performance.now()
    if (now - this.swipe.t > 160) {
      const notch = (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY ?? 0
      this.swipe = {
        t: now,
        mouse:
          e.deltaMode !== 0 ||
          (!dx && (Math.abs(dy) >= 60 || (notch !== 0 && notch % 120 === 0 && Math.abs(notch) !== Math.abs(dy) * 3))),
        busy: this.busy,
        side: Math.abs(dx) > Math.abs(dy) * 1.5,
      }
    }
    this.swipe.t = now
    const { mouse } = this.swipe
    if (this.busy || (e.shiftKey && !e.ctrlKey)) {
      // What is left of a swipe that began before is not meant for the house.
      if (this.busy && !this.swipe.busy && !mouse) return
      this.wheel += Math.abs(dy) > Math.abs(dx) ? dy : dx
      // A notch of a mouse is one floor, whatever the browser makes of it.
      if (Math.abs(dy) >= 60) {
        this.wheel = 0
        this.taller(-Math.sign(dy))
        return
      }
      while (Math.abs(this.wheel) >= 46) {
        const s = Math.sign(this.wheel)
        this.wheel -= s * 46
        this.taller(-s)
      }
      return
    }
    const h = g.stage.el.clientHeight || 900
    // As when one only looks: two fingers, a pinch or a wheel go nearer to what the pointer is on, and away again. Two fingers from side to side turn it.
    if (!e.ctrlKey && !mouse) {
      if (e.altKey || this.swipe.side) {
        g.eye.turn((-dx / h) * 1.8, e.altKey ? (-dy / h) * 1.5 : 0)
        g.learn('turn')
        return
      }
    }
    const a = this.look(true)
    g.eye.zoom(
      Math.max(-0.5, Math.min(0.5, dy * (e.ctrlKey ? 0.011 : mouse ? (Math.abs(dy) > 80 ? 0.0018 : 0.0034) : 0.0042))),
      a ?? undefined,
    )
  }
  /** One floor more or less: of what is in hand, or of what is about to be. */
  taller(by: number) {
    const { g } = this
    const d = this.doing
    if (d.what === 'line' && d.way.kind === 'wall') {
      d.way.h = g.wallHigh = Math.max(0.6, Math.min(3, d.way.h + by * 0.25))
      sounds.stone(Math.round(d.way.h * 4))
      this.stroke(d, true)
      return
    }
    if (d.what === 'grow' || d.what === 'body' || d.what === 'knob') {
      const i = g.town.items.get(d.id)
      if (!i) return
      const [, lo, hi] = KINDS[i.kind]!.h
      if (lo < hi) g.learn('floors')
      const h = Math.max(lo, Math.min(hi, i.h + by))
      if (h === i.h) {
        sounds.no()
        return
      }
      if (d.what === 'grow') d.up += h - i.h
      const j = { ...i, h }
      if (d.what !== 'grow') d.good = { ...d.good, h }
      else d.good = j
      g.town.put(j)
      sounds.knock(4 + h * 2)
      return
    }
    if (this.focus !== null && !this.g.scored) {
      const i = g.town.items.get(this.focus)
      if (i) {
        const [, lo, hi] = KINDS[i.kind]!.h
        const h = Math.max(lo, Math.min(hi, i.h + by))
        if (h !== i.h) {
          g.town.put({ ...i, h })
          sounds.knock(4 + h * 2)
          g.commit()
        }
      }
      return
    }
    const k = KINDS[g.tool]
    if (k) {
      this.floors = Math.max(k.h[1], Math.min(k.h[2], (this.floors || k.h[0]) + by))
      sounds.knock(4 + this.floors * 2)
    }
  }
  /** A turn by hand of what is about to be put down, or of what is pointed at. */
  rotate(by: number) {
    const { g } = this
    const d = this.doing
    if (d.what === 'body') {
      const i = g.town.items.get(d.id)!
      d.spin = true
      g.town.put({ ...i, turn: i.turn + by })
      sounds.turn(3)
      return
    }
    if (d.what === 'grow') return
    if (this.focus !== null && !this.ghost && !g.scored) {
      const i = g.town.items.get(this.focus)
      if (i) {
        g.town.put({ ...i, turn: i.turn + by })
        sounds.turn(3)
        g.commit()
      }
      return
    }
    this.spin = (this.spin ?? this.ghost?.turn ?? 0) + by
    sounds.turn(Math.round(this.spin * 8))
  }

  // ---------------------------------------------------------------- lines
  /** The end of a line takes hold of another line's, or of a door. */
  private join(x: number, y: number, not = -1): [number, number] {
    if (this.loose) return [x, y]
    let best: [number, number] = [x, y]
    let near = 0.55
    for (const w of this.g.town.waysNear(x, y, 1)) {
      if (w.id === not || w.kind === 'stream') continue
      const c = this.g.town.course(w.id)
      if (!c) continue
      for (const [n, s] of c.steps.entries()) {
        const d = Math.hypot(s.x - x, s.y - y) * (n === 0 || n === c.steps.length - 1 ? 0.6 : 1)
        if (d < near) {
          near = d
          best = [s.x, s.y]
        }
      }
    }
    return best
  }
  private stroke(d: Extract<Doing, { what: 'line' }>, again = false) {
    const { g } = this
    const hit = again ? null : this.look(false)
    if (!again && !hit) return
    if (hit) {
      const n = d.pts.length
      const [lx, ly] = [d.pts[n - 2]!, d.pts[n - 1]!]
      const gap = Math.hypot(hit.x - lx, hit.y - ly)
      if (this.straight) {
        const [x, y] = this.join(hit.x, hit.y, d.id)
        d.pts = [d.pts[0]!, d.pts[1]!, x, y]
      } else if (gap > 0.34) {
        // Not across the picture in one go: the pointer went over the horizon.
        if (gap > 14) return
        // The hand trembles, the path does not.
        const k = gap > 2 ? 1 : 0.62
        d.pts.push(lx + (hit.x - lx) * k, ly + (hit.y - ly) * k)
      } else return
      let len = 0
      for (let i = 2; i < d.pts.length; i += 2)
        len += Math.hypot(d.pts[i]! - d.pts[i - 2]!, d.pts[i + 1]! - d.pts[i - 1]!)
      const steps = Math.floor(len / 0.5)
      if (steps !== Math.floor(d.len / 0.5)) {
        if (d.way.kind === 'path') sounds.gravel(steps)
        else sounds.stone(steps)
        g.dust.puff(hit.x, hit.y, hit.z + 0.05, 0.2, '#cbbb98')
      }
      d.len = len
    }
    if (d.len < 0.3) return
    // Enough points to keep its shape, not every one.
    const pts = this.straight ? d.pts : thin(d.pts, 0.055)
    if (!this.straight && hit) {
      const [x, y] = this.join(hit.x, hit.y, d.id)
      if (x !== hit.x || y !== hit.y) pts.push(x, y)
      else pts.push(hit.x, hit.y)
    }
    d.way = { ...d.way, pts }
    g.town.hot = d.id
    g.town.draw(d.way)
  }
  /** Whatever the eraser is on goes. */
  private rub() {
    const { g } = this
    const d = this.doing
    if (d.what !== 'erase') return
    const id = this.under()
    if (id === null) return
    const i = g.town.items.get(id)
    if (i && g.scored) return
    if (i) g.dust.ring(i.x, i.y, i.z, i.l, i.d, i.turn, 1)
    g.town.remove(id)
    sounds.puff()
    d.n++
  }
  /** The building or the line under the pointer. */
  under(): number | null {
    const hit = this.look(true)
    if (!hit) return null
    if (hit.item) return hit.item.id
    let [best, near] = [null as number | null, 0.5]
    for (const w of this.g.town.waysNear(hit.x, hit.y, 1))
      for (const s of this.g.town.course(w.id)?.steps ?? []) {
        const q = Math.hypot(s.x - hit.x, s.y - hit.y) - w.w * 0.3
        if (q < near && Math.abs(s.z - hit.z) < 2.5) {
          near = q
          best = w.id
        }
      }
    return best
  }

  // ---------------------------------------------------------------- every frame
  /** What is under the pointer now. */
  private sight() {
    const { g } = this
    if (!this.over || this.moving) return
    this.aimed = isLine(g.tool) ? this.look(false) : this.look(true)
  }
  frame(dt: number) {
    const { g } = this
    const { chalk, town } = g
    const d = this.doing
    chalk.begin()
    this.sight()
    this.knobbing()
    if (d.what === 'grow') this.grow(d, dt)
    else if (d.what === 'body') this.carry(d, dt)
    else if (d.what === 'knob') this.pullKnob(d)
    else if (d.what === 'line') this.stroke(d)
    else if (d.what === 'erase') this.rub()
    this.haunt(dt)
    // From afar the lines get wider, in steps.
    const fat = Math.max(1, Math.round((g.eye.far / 13) * 2) / 2)
    // How far it looks for neighbors.
    const mine = g.scored ? (this.ghost ?? (d.what === 'grow' ? town.items.get(d.id) : null)) : null
    if (mine && RULES[mine.kind]) {
      const r = RULES[mine.kind]!.reach - 1 + Math.max(mine.l, mine.d) * 0.4
      chalk.line(
        'reach',
        Array.from({ length: 73 }, (_, n): [number, number] => [
          mine.x + Math.cos((n / 72) * 6.2832) * r,
          mine.y + Math.sin((n / 72) * 6.2832) * r,
        ]),
        '#ffffff',
        0.3,
        0.03 * fat,
        0.42 * fat,
      )
    }
    // What the part has for it: bores, bosses, threads.
    const wants =
      this.busy && d.what !== 'grow' ? undefined : (RULES[g.tool]?.site as Record<string, number> | undefined)
    if (wants && (wants.hole || wants.boss || wants.thread)) {
      if (this.spotsAt !== g.tool || Math.hypot(this.spotsX - g.eye.at.x, this.spotsY - g.eye.at.y) > 4) {
        this.spotsAt = g.tool
        this.spotsX = g.eye.at.x
        this.spotsY = g.eye.at.y
        this.spots = g.land.spots
          .filter((q) => (wants[q.kind] || (q.thread && wants.thread)) && q.r < 14)
          .sort(
            (a, b) =>
              Math.hypot(a.x - this.spotsX, a.y - this.spotsY) - Math.hypot(b.x - this.spotsX, b.y - this.spotsY),
          )
          .slice(0, 10)
      }
      for (const [n, q] of this.spots.entries()) {
        const r = q.r + (q.kind === 'boss' ? -0.12 : 0.22)
        chalk.line(
          `spot${n}`,
          Array.from({ length: 49 }, (_, e): [number, number, number] => [
            q.x + Math.cos((e / 48) * 6.2832) * r,
            q.y + Math.sin((e / 48) * 6.2832) * r,
            Math.max(
              q.z,
              g.land.at(q.x + Math.cos((e / 48) * 6.2832) * r, q.y + Math.sin((e / 48) * 6.2832) * r) < q.z + 2
                ? g.land.at(q.x + Math.cos((e / 48) * 6.2832) * r, q.y + Math.sin((e / 48) * 6.2832) * r)
                : q.z,
            ),
          ]),
          '#ffb56b',
          0.62 + 0.2 * Math.sin(clock.value * 3),
          0.05 * fat,
          0.3 * fat,
        )
      }
    }
    this.guide(dt)
    // The outline of what is pointed at.
    const id = d.what === 'none' ? (g.tool === 'erase' && this.over ? this.under() : this.focus) : null
    const show = id !== null ? town.items.get(id) : undefined
    if (show && !g.bare)
      this.outline('focus', show, g.tool === 'erase' ? '#ff5a3c' : '#ffffff', g.tool === 'erase' ? 0.9 : 0.5)
    const way = id !== null && !show ? town.course(id) : null
    if (way)
      chalk.line(
        'fway',
        way.steps.map((s, n): [number, number, number] => [s.x, s.y, way.walk[n]!]),
        '#ff5a3c',
        0.9,
        0.12,
      )
    const c = this.chosen !== null ? town.items.get(this.chosen) : undefined
    if (c && d.what === 'none') this.outline('chosen', c, '#ff9a55', 0.95)
    else if (this.chosen !== null && !c) {
      this.chosen = null
      g.tell()
    }
    chalk.finish()
  }
  /** Pointing at the wrong ground for a while: where the right kind is, chalked in, as far as one can see. */
  private leads: Array<Item> = []
  private away: Item | null = null
  /** The nearest place that is out of sight: which way it is, for an arrow at the edge. */
  get toward(): [number, number] | null {
    if (!this.away || this.leads.length || this.lead.shown < 0.3 || this.lead.tries < 90) return null
    const { at, yaw } = this.g.eye
    const [x, y] = [this.away.x - at.x, this.away.y - at.y]
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
    const l = Math.hypot(x, y) || 1
    return [(x * c + y * s) / l, -(-x * s + y * c) / l]
  }
  private lead = { of: '', x: 0, y: 0, tries: 0, lost: 0, shown: 0 }
  private guide(dt: number) {
    const { g, lead } = this
    const kind = KINDS[g.tool]
    const wants =
      kind &&
      (kind.on === 'cliff' || kind.on === 'shore' || kind.on === 'flat') &&
      this.over &&
      this.doing.what === 'none'
    lead.lost = !wants || (this.ghost && !this.why) ? 0 : lead.lost + dt
    lead.shown += ((lead.lost > 0.5 ? 1 : 0) - lead.shown) * (1 - Math.exp(-dt * 7))
    if (!wants) {
      lead.shown = 0
      return
    }
    const { at, far } = g.eye
    if (lead.of !== `${g.tool}${g.town.version}` || Math.hypot(lead.x - at.x, lead.y - at.y) > 5) {
      Object.assign(lead, { of: `${g.tool}${g.town.version}`, x: at.x, y: at.y, tries: 0 })
      this.leads = []
      this.away = null
    }
    if (lead.lost > 0.2 && this.leads.length < 4 && lead.tries < 260) {
      lead.tries++
      const s = seek(g.town, g.tool, 3, Math.random, false, 0, {
        x: at.x,
        y: at.y,
        r: lead.tries < 90 ? Math.min(45, Math.max(9, far * 0.8)) : 40 + lead.tries * 0.5,
      })?.i
      if (s && !this.leads.some((o) => Math.hypot(o.x - s.x, o.y - s.y) < 4.5)) {
        const [x, y, ok] = this.screen(_lead.set(s.x, s.y, s.z + 0.5))
        const w = window
        if (ok && x > 60 && x < w.innerWidth - 60 && y > 90 && y < w.innerHeight - 190) this.leads.push(s)
        else if (!this.away || Math.hypot(s.x - at.x, s.y - at.y) < Math.hypot(this.away.x - at.x, this.away.y - at.y))
          this.away = s
      }
    }
    if (lead.shown < 0.02) return
    const pulse = 0.62 + 0.3 * Math.sin(clock.value * 4)
    for (const [n, i] of this.leads.entries())
      this.outline(`lead${n}`, i, '#ffd9a8', lead.shown * pulse, 0.1, kind.on === 'cliff' ? i.z : undefined)
  }
  outline(id: string, i: Item, color: string, alpha: number, o = 0.1, z?: number) {
    const k = KINDS[i.kind]!
    const pts: Array<[number, number]> = []
    if (k.round)
      for (let n = 0; n <= 40; n++) {
        const a = (n / 40) * 6.2832
        pts.push(global(i, Math.cos(a) * (i.l / 2 + o), Math.sin(a) * (i.l / 2 + o)))
      }
    else {
      const [a, b] = [i.l / 2 + o, i.d / 2 + o]
      const c: Array<[number, number]> = [
        [-a, -b],
        [a, -b],
        [a, b],
        [-a, b],
        [-a, -b],
      ]
      for (let n = 0; n < 4; n++)
        for (let q = 0; q < 6; q++)
          pts.push(
            global(i, c[n]![0] + ((c[n + 1]![0] - c[n]![0]) * q) / 6, c[n]![1] + ((c[n + 1]![1] - c[n]![1]) * q) / 6),
          )
      pts.push(pts[0]!)
    }
    this.g.chalk.line(
      id,
      z === undefined ? pts : pts.map(([x, y]): [number, number, number] => [x, y, z]),
      color,
      alpha,
      0.045,
    )
  }

  private grow(d: Extract<Doing, { what: 'grow' }>, dt: number) {
    const { g } = this
    const i = g.town.items.get(d.id)
    if (!i) {
      this.doing = { what: 'none' }
      return
    }
    const k = KINDS[i.kind]!
    if (k.on === 'cliff') {
      this.growAlong(d, i, dt)
      return
    }
    const p = this.level(i.z + 0.1)
    if (!p) return
    const [vx, vy] = [p[0] - d.x, p[1] - d.y]
    const far = Math.hypot(vx, vy)
    if (far < 0.5 && d.bays === 1 && i.l <= k.l[0] + 0.01) return
    const pull = k.l[2] > k.l[1] + 0.3
    // From the place it was put down to the hand: that is how long it gets, and which way it runs.
    let turn = Math.atan2(vy, vx)
    if (far < 0.5) turn = i.turn
    let next: Item = { ...i, turn }
    if (!this.loose) {
      const s = snap(g.town, { ...i, turn, x: d.x + vx / 2, y: d.y + vy / 2 }, false, 'end')
      const by = Math.atan2(Math.sin(s.turn - turn), Math.cos(s.turn - turn))
      if (Math.abs(by) < 0.2) turn += by
    }
    if (!pull) {
      // Too small to be pulled: it turns to the hand.
      if (far > 0.7) next = { ...i, turn: turn + Math.PI / 2 }
      else return
    } else {
      const start = k.l[0]
      const l = Math.max(Math.min(start, k.l[1] + 0.6), Math.min(k.l[2], far + start / 2))
      const [c, s] = [Math.cos(turn), Math.sin(turn)]
      const mid = l / 2 - start / 2
      const h = Math.max(k.h[1], Math.min(k.h[2], (this.floors || k.tall?.(l) || d.base) + d.up))
      next = { ...i, turn, l, h, x: d.x + c * mid, y: d.y + s * mid }
    }
    const smooth = 1 - Math.exp(-dt * 34)
    const turned = Math.atan2(Math.sin(next.turn - i.turn), Math.cos(next.turn - i.turn))
    next.turn = i.turn + turned * smooth
    if (pull) {
      next.l = i.l + (next.l - i.l) * smooth
      const [c, s] = [Math.cos(next.turn), Math.sin(next.turn)]
      const mid = next.l / 2 - k.l[0] / 2
      next.x = d.x + c * mid
      next.y = d.y + s * mid
    }
    const seat = settle(g.town, next, !g.scored, this.aimed)
    this.why = ''
    if (!seat.ok) {
      this.outline('bad', next, '#ff5a3c', 0.9)
      return
    }
    next.z = i.z + (seat.z - i.z) * smooth
    if (Math.abs(next.l - i.l) < 0.004 && Math.abs(turned) < 0.003 && next.h === i.h && Math.abs(next.z - i.z) < 0.003)
      return
    const bays = Math.max(1, Math.round(next.l / 0.95))
    if (bays !== d.bays || next.h !== i.h) {
      sounds.knock(bays + next.h * 2)
      const [ex, ey] = global(next, next.l / 2, 0)
      g.dust.puff(ex, ey, next.z + 0.1, 0.35, '#d9c9a8')
      d.bays = bays
    }
    d.good = next
    g.town.put(next)
  }

  /** On a wall it gets longer along it, to either side. */
  private growAlong(d: Extract<Doing, { what: 'grow' }>, i: Item, dt: number) {
    const { g } = this
    const k = KINDS[i.kind]!
    const [c, s] = [Math.cos(i.turn), Math.sin(i.turn)]
    const [x, y] = this.ndc()
    const cam = g.stage.camera
    const o = new Vector3().setFromMatrixPosition(cam.matrixWorld)
    const v = _v.set(x, y, 0.5).unproject(cam).sub(o)
    const t = ((d.x - o.x) * -s + (d.y - o.y) * c) / (v.x * -s + v.y * c)
    if (!(t > 0)) return
    const far = (o.x + v.x * t - d.x) * c + (o.y + v.y * t - d.y) * s
    if (Math.abs(far) < 0.5 && d.bays === 1 && i.l <= k.l[0] + 0.01) return
    const want = Math.max(k.l[0], Math.min(k.l[2], Math.abs(far) + k.l[0] / 2))
    const l = i.l + (want - i.l) * (1 - Math.exp(-dt * 34))
    const mid = (l / 2 - k.l[0] / 2) * Math.sign(far)
    const h = Math.max(k.h[1], Math.min(k.h[2], (this.floors || d.base) + d.up))
    const next = { ...i, l, h, x: d.x + c * mid, y: d.y + s * mid }
    const seat = settle(g.town, next, !g.scored, this.rest)
    if (!seat.ok) return
    if (Math.abs(l - i.l) < 0.004 && h === i.h) return
    const bays = Math.max(1, Math.round(l / 0.95))
    if (bays !== d.bays || h !== i.h) {
      sounds.knock(bays + h * 2)
      d.bays = bays
    }
    d.good = next
    g.town.put(next)
  }

  private carry(d: Extract<Doing, { what: 'body' }>, dt: number) {
    const { g } = this
    if (!d.moved) {
      if (Math.hypot(this.px - d.x, this.py - d.y) < 6) return
      if (g.scored) {
        return
      }
      d.moved = true
      g.town.hot = d.id
      sounds.pick()
      this.chosen = null
      g.tell()
    }
    const i = g.town.items.get(d.id)!
    const k = KINDS[i.kind]!
    // Over the ground under the hand, wherever that is.
    const on = this.look(false)
    const p = on ? this.level(on.z + Math.max(0, d.dz - d.good.z) * 0.6) : null
    if (!on || !p) return
    let next: Item = { ...i, x: p[0] + d.dx, y: p[1] + d.dy }
    if (k.on === 'cliff' && on.cliff) {
      const q = i.d / 2
      next.x = on.x + on.cliff.nx * q
      next.y = on.y + on.cliff.ny * q
      next.turn = Math.atan2(on.cliff.ny, on.cliff.nx) + Math.PI / 2
    } else if (!this.loose) next = this.ease(next, !d.spin && false, dt)
    const seat = settle(g.town, next, !g.scored, on)
    next.z = i.z + (seat.z - i.z) * (1 - Math.exp(-dt * 26))
    this.why = seat.ok ? '' : seat.why
    if (seat.ok) d.good = { ...next, z: seat.z }
    this.outline('carry', next, seat.ok ? '#ffb27a' : '#ff5a3c', 0.9)
    if (Math.hypot(next.x - i.x, next.y - i.y) > 0.002 || Math.abs(next.z - i.z) > 0.002 || next.turn !== i.turn)
      g.town.put(next)
  }

  /** Into the good place next to where the hand is, softly. */
  private ease(i: Item, turnToo: boolean, dt: number): Item {
    let s = snap(this.g.town, i, turnToo)
    // A good place that is taken is no good place.
    if (s.key && !settle(this.g.town, { ...i, x: s.x, y: s.y, turn: s.turn }, !this.g.scored).ok) {
      const t = { ...i, turn: s.turn }
      s = settle(this.g.town, t, !this.g.scored).ok
        ? { ...s, x: i.x, y: i.y, key: '', lines: [] }
        : { x: i.x, y: i.y, turn: i.turn, key: '', lines: [] }
    }
    const k = 1 - Math.exp(-dt * 26)
    const t = Math.atan2(Math.sin(s.turn - i.turn), Math.cos(s.turn - i.turn))
    this.pull.x += (s.x - i.x - this.pull.x) * k
    this.pull.y += (s.y - i.y - this.pull.y) * k
    this.pull.t += Math.atan2(Math.sin(t - this.pull.t), Math.cos(t - this.pull.t)) * k
    if (s.key !== this.pull.key) {
      if (s.key.replace(/^[npbwsh]\d*/, '')) sounds.snap()
      this.pull.key = s.key
    }
    for (const [n, [a, b]] of s.lines.entries())
      this.g.chalk.line(
        `snap${n}`,
        Array.from({ length: 14 }, (_, q): [number, number] => [
          a[0] + ((b[0] - a[0]) * q) / 13,
          a[1] + ((b[1] - a[1]) * q) / 13,
        ]),
        '#ffd9a8',
        0.8,
        0.028,
        0.5,
      )
    return { ...i, x: i.x + this.pull.x, y: i.y + this.pull.y, turn: i.turn + this.pull.t }
  }

  /** What is about to be put down stands under the pointer already, as pale as a plan. */
  private haunt(dt: number) {
    const { g } = this
    const { land } = g.town
    let kind = KINDS[g.tool]!
    let hit = this.aimed
    // In a round what stands, stands: over a house one means the place beside it.
    if (hit?.item && g.scored) hit = { x: hit.x, y: hit.y, z: land.over(hit.x, hit.y), item: null, cliff: null }
    if (this.admire && Math.hypot(this.px - this.admire.x, this.py - this.admire.y) > 16) this.admire = null
    const show =
      kind &&
      this.over &&
      hit &&
      !hit.item &&
      !this.admire &&
      !this.busy &&
      !this.moving &&
      !this.knobs.some((k) => k.on)
    if (!show || !hit) {
      this.ghost = this.step = null
      if (!this.busy) this.rest = null
      if (this.mesh) this.mesh.visible = false
      if (this.legs) this.legs.visible = false
      if (!this.busy) this.why = ''
      g.ghosted(null)
      return
    }
    const was = this.ghost
    let name = g.tool
    const { cliff } = hit
    // Held against a wall, halfway up: it hangs there.
    if (
      name === 'house' &&
      cliff &&
      cliff.top - cliff.foot > 3.6 &&
      hit.z < cliff.top - 1.1 &&
      hit.z > cliff.foot + 1.3
    ) {
      name = 'ledge'
      kind = must(KINDS.ledge, 'ledge')
    }
    if (kind.on === 'cliff' && !cliff) hit = wallNear(land, hit.x, hit.y) ?? hit
    this.rest = hit
    const biome = land.biome(hit.x, hit.y)
    const look = g.lookOf(biome)
    let i: Item = {
      id: 0,
      kind: name,
      x: hit.x,
      y: hit.y,
      z: hit.z,
      turn: this.spin ?? this.easy ?? g.eye.yaw,
      l: kind.l[0],
      d: kind.d[0],
      h: this.floors || kind.tall?.(kind.l[0]) || kind.h[0],
      look,
      seed: g.seed,
    }
    i = fitHole(land, i)
    if (i.l !== kind.l[0]) {
      /* It sits on a bore. */
    } else if (kind.on === 'cliff') {
      i = hung(i, hit)
      this.pull.x = this.pull.y = this.pull.t = 0
    } else {
      // At the foot of a wall it stands before it, at the top it stands on it, and a little over the edge.
      if (cliff) {
        const o = hit.z < (cliff.top + cliff.foot) / 2 ? i.d / 2 + 0.12 : -0.35
        i.x += cliff.nx * o
        i.y += cliff.ny * o
      }
      if (!this.loose) i = this.ease(i, this.spin === null, dt)
    }
    let seat = settle(g.town, i, !g.scored, hit)
    let [ax, ay] = [0, 0]
    if (!seat.ok && !this.loose && kind.on !== 'cliff') {
      const e = sidestep(g.town, i, !g.scored, hit, this.spin === null, this.step)
      if (e) {
        seat = e.seat
        i.x += ax = e.x
        i.y += ay = e.y
        i.turn += e.t
        if (e.t) this.easy = i.turn
        this.step = { x: ax, y: ay, t: 0 }
      } else this.step = null
    } else this.step = null
    const kk = 1 - Math.exp(-dt * 20)
    this.aside.x += (ax - this.aside.x) * kk
    this.aside.y += (ay - this.aside.y) * kk
    i.z =
      was && dt < 0.9 && Math.hypot(was.x - i.x, was.y - i.y) < 3
        ? was.z + (seat.z - was.z) * (1 - Math.exp(-dt * 30))
        : seat.z
    const no = g.refuse(i)
    this.why = seat.ok ? no : seat.why
    this.ghost = i
    const key = `${i.kind}${JSON.stringify(look)}${i.l}${i.d}${i.h}${i.seed}${biome}`
    if (key !== this.made) {
      this.made = key
      const clay = new Clay()
      const k = new Mason(clay, new Map(), clock.value, -1)
      kind.build(
        k,
        { ...i, x: 0, y: 0, z: 0, turn: 0 },
        {
          ground: () => 0,
          water: () => NaN,
          solid: () => false,
          taken: () => false,
          over: () => -Infinity,
          doors: [],
          arches: [],
          biome,
          alone: true,
        },
      )
      k.close()
      if (this.mesh) {
        this.mesh.geometry.dispose()
        this.mesh.geometry = clay.geometry(true)
      } else {
        this.mesh = new Mesh(clay.geometry(true), this.pale)
        this.mesh.castShadow = true
        this.mesh.renderOrder = 7
        g.stage.world.root.add(this.mesh)
      }
    }
    const m = this.mesh!
    m.visible = true
    m.position.set(i.x - ax + this.aside.x, i.y - ay + this.aside.y, i.z + 0.06 + 0.03 * Math.sin(clock.value * 3.4))
    m.rotation.z = i.turn
    this.stilts(i, seat, m.position)
    this.tint.value.set(
      ...((this.why ? [0.9, 0.16, 0.08, 0.85] : [1, 0.82, 0.6, 0.18]) as [number, number, number, number]),
    )
    this.outline('ghost', i, this.why ? '#ff5a3c' : '#ffb27a', 0.85)
    if (this.why && seat.by) this.outline('block', seat.by, '#ff5a3c', 0.95)
    g.ghosted(i)
  }
  /** Out over an edge or in the water: what would hold it there. */
  private stilts(i: Item, seat: { ok: boolean; hang: number; wet: number }, at: Vector3) {
    const { g } = this
    const k = KINDS[i.kind]!
    const need = seat.ok && !k.round && !k.thin && k.on !== 'cliff' && (seat.hang > 0.03 || seat.wet > 0.05)
    if (!need) {
      if (this.legs) this.legs.visible = false
      return
    }
    const key = `${i.kind}${(i.x * 4).toFixed(0)},${(i.y * 4).toFixed(0)},${(i.turn * 8).toFixed(0)},${i.z.toFixed(1)}`
    if (key !== this.legsOf || !this.legs) {
      this.legsOf = key
      const clay = new Clay()
      const w = new Mason(clay, new Map(), clock.value, -1)
      w.base = { x: 0, y: 0, z: 0, c: 1, s: 0 }
      const { land } = g.town
      footing(
        w,
        i,
        {
          ground: (x, y) => land.at(x, y),
          water: (x, y) => land.water(x, y),
          solid: () => false,
          taken: () => false,
          over: () => -Infinity,
          doors: [],
          arches: [],
          biome: land.biome(i.x, i.y),
        },
        { beam: '#5a4230', trim: '#efe6d2' },
        '#5a4230',
      )
      w.close()
      if (this.legs) {
        this.legs.geometry.dispose()
        this.legs.geometry = clay.geometry(true)
      } else {
        this.legs = new Mesh(clay.geometry(true), this.pale)
        this.legs.castShadow = true
        this.legs.renderOrder = 7
        g.stage.world.root.add(this.legs)
      }
    }
    this.legs.visible = true
    this.legs.position.copy(at)
    this.legs.rotation.z = i.turn
  }
  /** How the last one was turned, until something says otherwise. */
  easy: number | null = null
  gone() {
    for (const m of [this.mesh, this.legs])
      if (m) {
        this.g.stage.world.root.remove(m)
        m.geometry.dispose()
      }
    this.mesh = this.legs = null
  }

  // ---------------------------------------------------------------- knobs
  private knobbing() {
    const { g } = this
    const d = this.doing
    if (d.what === 'knob') {
      const i = g.town.items.get(d.id)
      if (i) this.place(i)
      return
    }
    const kept = this.coarse && this.chosen !== null && !this.over
    if (this.busy || this.moving || g.scored || isLine(g.tool) || g.tool === 'erase' || (!this.over && !kept)) {
      if (!this.moving) {
        this.focus = null
        this.knobs = []
      }
      return
    }
    const hit = kept ? null : (this.aimed?.item ?? null)
    if (kept) this.focus = this.chosen
    if (hit) this.focus = hit.id
    const i = this.focus !== null ? g.town.items.get(this.focus) : undefined
    if (!i) {
      this.focus = null
      this.knobs = []
      return
    }
    this.place(i)
    let best: Knob | null = null
    let near = this.coarse ? 30 : 17
    for (const k of this.knobs) {
      const q = Math.hypot(k.sx - this.px, k.sy - this.py)
      if (q < near) {
        near = q
        best = k
      }
    }
    if (best) best.on = true
    // Off the house and off its knobs: let go of it.
    if (!hit && !best) {
      const [cx, cy] = [
        this.knobs.reduce((s, k) => s + k.sx, 0) / this.knobs.length,
        this.knobs.reduce((s, k) => s + k.sy, 0) / this.knobs.length,
      ]
      const r = Math.max(...this.knobs.map((k) => Math.hypot(k.sx - cx, k.sy - cy))) + 26
      if (Math.hypot(this.px - cx, this.py - cy) > r) {
        this.focus = null
        this.knobs = []
      }
    }
  }
  private place(i: Item) {
    const k = KINDS[i.kind]!
    const list: Array<[Knob['id'], number, number, number]> = []
    const o = 0.42
    if (k.l[2] > k.l[1] + 0.2) list.push(['l0', -i.l / 2 - o, 0, 0.35], ['l1', i.l / 2 + o, 0, 0.35])
    if (k.d[2] > k.d[1] + 0.2 && !k.round) list.push(['d0', 0, -i.d / 2 - o, 0.35], ['d1', 0, i.d / 2 + o, 0.35])
    if (k.h[2] > k.h[1]) list.push(['h', 0, 0, (k.top ? k.top(i, 0, 0) : g0(i)) + 0.5])
    if (k.on !== 'cliff') list.push(['t', i.l / 2 + o, -i.d / 2 - o, 0.1])
    this.knobs = list.map(([id, u, v, z]) => {
      const [x, y] = global(i, u, v)
      const at = new Vector3(x, y, i.z + z)
      const [sx, sy] = this.screen(at)
      return { id, at, sx, sy, on: this.doing.what === 'knob' && this.doing.knob === id }
    })
  }
  private pullKnob(d: Extract<Doing, { what: 'knob' }>) {
    const { g } = this
    const i = g.town.items.get(d.id)
    if (!i) {
      this.doing = { what: 'none' }
      return
    }
    const k = KINDS[i.kind]!
    let next: Item = { ...i }
    if (d.knob === 'h') {
      // So many pixels are one floor here.
      const [, y0] = this.screen(_v.set(i.x, i.y, i.z).clone())
      const [, y1] = this.screen(_v.set(i.x, i.y, i.z + 1).clone())
      const by = Math.round((d.y - this.py) / Math.max(18, Math.abs(y0 - y1)))
      next.h = Math.max(k.h[1], Math.min(k.h[2], d.start.h + by))
    } else {
      const p = this.level(i.z + 0.35)
      if (!p) return
      if (d.knob === 't') {
        const was = Math.atan2(-d.start.d / 2 - 0.4, d.start.l / 2 + 0.4)
        let t = Math.atan2(p[1] - i.y, p[0] - i.x) - was
        if (!this.loose) {
          const s = snap(g.town, { ...i, turn: t }, false)
          const by = Math.atan2(Math.sin(s.turn - t), Math.cos(s.turn - t))
          if (Math.abs(by) < 0.12) t += by
        }
        next.turn = i.turn + Math.atan2(Math.sin(t - i.turn), Math.cos(t - i.turn)) * 0.5
        const n = Math.round(next.turn / 0.13)
        if (n !== d.n) {
          d.n = n
          sounds.turn(Math.abs(n))
        }
      } else {
        const long = d.knob[0] === 'l'
        const dir = d.knob[1] === '1' ? 1 : -1
        const s = d.start
        // The other end stays where it is.
        const [ax, ay] = long ? global(s, (-dir * s.l) / 2, 0) : global(s, 0, (-dir * s.d) / 2)
        const [c, n] = [Math.cos(s.turn), Math.sin(s.turn)]
        const [ex, ey] = long ? [c * dir, n * dir] : [-n * dir, c * dir]
        let size = (p[0] - ax) * ex + (p[1] - ay) * ey - 0.42
        const lim = long ? k.l : k.d
        size = Math.max(lim[1], Math.min(lim[2], size))
        if (!this.loose) size = this.meet(i, ax, ay, ex, ey, size)
        const now = long ? i.l : i.d
        size = now + (size - now) * 0.55
        if (long) next.l = size
        else next.d = size
        if (k.round) next.d = next.l
        next.x = ax + (ex * size) / 2
        next.y = ay + (ey * size) / 2
        const m = Math.round(size / 0.95)
        if (m !== d.n) {
          if (d.n) sounds.knock(m + i.h)
          d.n = m
        }
      }
    }
    const seat = settle(g.town, next, true, this.aimed)
    this.why = seat.ok ? '' : seat.why
    this.outline('knob', next, seat.ok ? '#ffb27a' : '#ff5a3c', 0.9)
    if (!seat.ok) return
    next.z = i.z + (seat.z - i.z) * 0.4
    if (next.h !== i.h) sounds.knock(4 + next.h * 2)
    if (
      Math.abs(next.l - i.l) +
        Math.abs(next.d - i.d) +
        Math.abs(next.turn - i.turn) +
        Math.abs(next.h - i.h) +
        Math.abs(next.z - i.z) <
      0.002
    )
      return
    d.good = next
    g.town.put(next)
  }
  /** Pulled toward somebody's wall it stops there. */
  private meet(i: Item, ax: number, ay: number, ex: number, ey: number, size: number) {
    for (let q = -0.4; q < 0.45; q += 0.06) {
      const [x, y] = [ax + ex * (size + q), ay + ey * (size + q)]
      const o = this.g.town.inside(x, y, 0, i.id)
      if (o && q > -0.38) {
        const [u, v] = local(o, x, y)
        if (Math.abs(u) < o.l / 2 && Math.abs(v) < o.d / 2) return size + q
      }
    }
    return size
  }
}
const g0 = (i: Item) => i.h * 0.98 + i.d * 0.45
/** Drops the points a line can do without. */
const thin = (p: Array<number>, off: number): Array<number> => {
  const keep = new Uint8Array(p.length / 2)
  keep[0] = keep[keep.length - 1] = 1
  const go = (a: number, b: number) => {
    let [m, far] = [-1, off]
    const [dx, dy] = [p[b * 2]! - p[a * 2]!, p[b * 2 + 1]! - p[a * 2 + 1]!]
    const l = Math.hypot(dx, dy) || 1e-6
    for (let i = a + 1; i < b; i++) {
      const q = Math.abs((p[i * 2]! - p[a * 2]!) * dy - (p[i * 2 + 1]! - p[a * 2 + 1]!) * dx) / l
      if (q > far) {
        far = q
        m = i
      }
    }
    if (m > 0) {
      keep[m] = 1
      go(a, m)
      go(m, b)
    }
  }
  go(0, keep.length - 1)
  return p.filter((_, i) => keep[i >> 1])
}
