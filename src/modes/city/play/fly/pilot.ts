import type { Keys } from '../../../../core/input'

/*
 * What the hands do. The plane goes where the pointer is, seen from the middle of the picture; arrows and WASD do the same by themselves. Whichever moved last counts.
 * On a trackpad nobody has to hold anything down, and a hand that is taken away leaves the plane flying straight.
 */
const soft = (v: number) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.05) ** 1.25 * 1.06
const clamp = (v: number, a = -1, b = 1) => Math.min(b, Math.max(a, v))
/** On a phone: how far a thumb drags for full stick, in dots. */
const THUMB = 64

export class Pilot {
  /** Right and up, -1 to 1: smoothed, as the plane feels it. */
  x = 0
  y = 0
  /** Where the pointer is, in shares of the way to full stick. For the sight on the screen. */
  px = 0
  py = 0
  /** Where the pointer was when the plane was handed over: that counts as the middle, until the hand has moved as far. Nobody is thrown off course by where a card was clicked. */
  private zx = 0
  private zy = 0
  /** What the pointer says, from that middle. */
  get sx() {
    return this.px - this.zx
  }
  get sy() {
    return this.py - this.zy
  }
  /** How far the hand went since the last picture, in dots: to look round with before a throw. */
  dx = 0
  dy = 0
  /** At the rim of the picture, where a pointer can go no further. */
  rim = 0
  /** Keys have it, not the pointer. */
  typed = true
  private stray = 0
  private keyFor = 0
  /** The button on the picture is down. */
  held = false
  /** A thumb steers: where it landed counts as the middle, and a short drag is the whole way. */
  private thumb: { id: number; x: number; y: number } | null = null
  private clicked = false
  /** Pulled out of the hands, by a bot. */
  bot: { x: number; y: number; /** Wants the help that people get. */ soft?: boolean } | null = null
  flip = localStorage.getItem('fly.flip') === '1'
  locked = false
  private readonly off: Array<() => void> = []
  readonly el: HTMLCanvasElement
  readonly keys: Keys
  constructor(el: HTMLCanvasElement, keys: Keys) {
    this.el = el
    this.keys = keys
    const on = (where: EventTarget, what: string, f: () => void) => {
      where.addEventListener(what, f)
      this.off.push(() => where.removeEventListener(what, f))
    }
    const onPointer = (
      where: EventTarget,
      what: 'pointermove' | 'pointerdown' | 'pointerup' | 'pointercancel',
      f: (e: PointerEvent) => void,
    ) => {
      const g = (e: Event) => {
        if (e instanceof PointerEvent) {
          f(e)
        }
      }
      where.addEventListener(what, g)
      this.off.push(() => where.removeEventListener(what, g))
    }
    onPointer(window, 'pointermove', (e) => {
      if (e.pointerType === 'touch') {
        const t = this.thumb
        if (t?.id === e.pointerId) {
          this.dx += e.clientX - t.x - this.px * THUMB
          this.dy += t.y - e.clientY - this.py * THUMB
          this.px = clamp((e.clientX - t.x) / THUMB)
          this.py = clamp((t.y - e.clientY) / THUMB)
          this.typed = false
        }
        return
      }
      const h = this.span
      if (this.locked) {
        this.px = clamp(this.px + e.movementX / h)
        this.py = clamp(this.py - e.movementY / h)
        this.dx += e.movementX
        this.dy += e.movementY
        this.typed = false
        return
      }
      const [x, y] = [(e.clientX - window.innerWidth / 2) / h, -(e.clientY - window.innerHeight / 2) / h]
      const by = Math.hypot(x - this.px, y - this.py)
      this.dx += (x - this.px) * h
      this.dy += (this.py - y) * h
      this.rim = e.clientX < 26 ? -1 : e.clientX > window.innerWidth - 26 ? 1 : 0
      this.px = x
      this.py = y
      const z = Math.hypot(this.zx, this.zy)
      if (z !== 0) {
        const k = Math.max(0, 1 - (by * 0.9) / z)
        this.zx *= k
        this.zy *= k
      }
      // Whoever flies with keys may touch the trackpad: only a real move takes over, and from where it is.
      if (this.typed && (this.stray += by) > 0.16) {
        this.typed = false
        this.settle()
      }
    })
    on(document.documentElement, 'pointerleave', () => {
      if (!this.locked) {
        this.px = this.py = this.zx = this.zy = this.rim = 0
      }
    })
    onPointer(this.el, 'pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        if (!this.thumb) {
          this.thumb = { id: e.pointerId, x: e.clientX, y: e.clientY }
          this.px = this.py = this.zx = this.zy = 0
        }
        return
      }
      if (e.button !== 0) {
        return
      }
      this.held = this.clicked = true
    })
    onPointer(window, 'pointerup', (e) => {
      this.held = false
      this.letGo(e)
    })
    onPointer(window, 'pointercancel', (e) => this.letGo(e))
    on(window, 'blur', () => {
      this.held = false
    })
    on(document, 'pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.el
      this.px = this.py = 0
    })
  }
  /** The thumb that steers is lifted: the plane levels out. */
  private letGo(e: PointerEvent) {
    if (this.thumb?.id === e.pointerId) {
      this.thumb = null
      this.px = this.py = 0
    }
  }
  /** Dots of the pointer that are all of the stick. */
  get span() {
    return this.thumb ? THUMB : Math.min(window.innerWidth, window.innerHeight) * 0.4
  }
  /** From here on the hand is in the middle, wherever that is. */
  settle() {
    this.zx = this.px
    this.zy = this.py
  }
  /** The city keeps its pointer; in the air there is only the little ring. */
  hide(on: boolean) {
    const c = on ? 'none' : ''
    if (this.el.style.cursor !== c) {
      this.el.style.cursor = c
    }
  }
  /** Once per click on the picture. */
  click() {
    const c = this.clicked
    this.clicked = false
    return c
  }
  lock() {
    if (this.locked) {
      document.exitPointerLock()
    } else {
      // Older browsers answer nothing at all.
      const asked: unknown = this.el.requestPointerLock()
      if (asked instanceof Promise) {
        void asked.catch(() => {})
      }
    }
  }
  turnOver() {
    this.flip = !this.flip
    localStorage.setItem('fly.flip', this.flip ? '1' : '0')
  }
  /** `quick`: how fast keys come up to full stick. */
  update(dt: number, quick = 7) {
    const [kx, ky] = [this.keys.x(), this.keys.y()]
    if (kx !== 0 || ky !== 0) {
      this.typed = true
      this.stray = 0
      this.keyFor += dt
    } else {
      this.keyFor = 0
    }
    this.stray = Math.max(0, this.stray - dt * 0.3)
    let x: number
    let y: number
    // A tap is a small correction, a key held down is all of it.
    const far = 0.6 + 0.4 * Math.min(1, this.keyFor / 0.4)
    if (this.bot) {
      x = this.bot.x
      y = this.bot.y
    } else if (this.typed) {
      x = kx * far
      y = ky * far
    } else {
      const l = Math.hypot(this.sx, this.sy)
      const k = l > 1 ? 1 / l : 1
      x = soft(this.sx * k)
      y = soft(this.sy * k)
      // The virtual stick of a locked pointer comes back to the middle by itself.
      if (this.locked) {
        const s = Math.exp(-dt * 0.9)
        this.px *= s
        this.py *= s
      }
    }
    if (this.flip && !this.bot) {
      y = -y
    }
    const k = 1 - Math.exp(-dt * (this.typed && !this.bot ? quick : 16))
    this.x += (clamp(x) - this.x) * k
    this.y += (clamp(y) - this.y) * k
  }
  end() {
    this.hide(false)
    for (const f of this.off) {
      f()
    }
    if (this.locked) {
      document.exitPointerLock()
    }
  }
}
