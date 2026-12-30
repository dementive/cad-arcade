// Keyboard and gamepad input: turns presses into the sim's `Input`, remembers which device was last used and names buttons for the HUD.

import { keysOf, or } from '../../core/must'
import { TOUCH } from '../../core/Touch'
import { Timeline } from './clock'
import { type Input, noInput } from './sim'
import type { Feel } from './tune'

/** Not every browser has a vibration actuator, or all of its methods, whatever its types say. */
const rumbleOf = (actuator: Partial<GamepadHapticActuator> | undefined, effect: GamepadEffectParameters) =>
  actuator?.playEffect?.('dual-rumble', effect).catch(() => {})

type Device = 'keys' | 'xbox' | 'ps'

const LEFT = ['KeyA', 'ArrowLeft']
const RIGHT = ['KeyD', 'ArrowRight']
const UP = ['KeyW', 'ArrowUp']
const DOWN = ['KeyS', 'ArrowDown']

/** The standard layout: A or cross at the bottom, X or square left, B or circle right, Y or triangle on top. */
const PAD = {
  south: 0,
  east: 1,
  west: 2,
  north: 3,
  l1: 4,
  r1: 5,
  l2: 6,
  r2: 7,
  back: 8,
  start: 9,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
} as const
/** What a pad press means to a menu; read with `hit`. */
const MENU: Array<[number, string]> = [
  [PAD.south, 'pad:ok'],
  [PAD.east, 'pad:back'],
  [PAD.start, 'pad:start'],
  [PAD.back, 'pad:select'],
]

/**
 * Keyboard and pads, whichever moved last. Every change goes on the timeline with the time it happened, so the sim can
 * give it to the right step; pads have no events, so while one is plugged in it is read every four milliseconds.
 */
export class Controls {
  readonly line = new Timeline()
  device: Device = 'keys'
  /** Set while Escape is ours; otherwise it leaves the mode. */
  catchEscape = false
  /** A pad was unplugged. */
  onLost = () => {}
  /** Held keys, oldest first: of two opposite directions the newest wins. */
  private held: Array<string> = []
  private readonly hits = new Set<string>()
  private pad = { x: 0, y: 0, on: new Array<boolean>(), menu: '' }
  private polling = 0
  private stop = new AbortController()
  private stamp = 0
  private sent = noInput()
  private buzzing = 0
  private readonly listeners = new Set<() => void>()

  readonly k: Feel
  constructor(k: Feel) {
    this.k = k
  }

  attach() {
    this.stop = new AbortController()
    const { signal } = this.stop
    window.addEventListener('keydown', this.keyDown, { signal, capture: true })
    window.addEventListener('keyup', this.keyUp, { signal, capture: true })
    window.addEventListener('blur', this.letGo, { signal })
    window.addEventListener('gamepadconnected', this.watch, { signal })
    window.addEventListener(
      'gamepaddisconnected',
      () => {
        this.poll()
        if (this.pads().length !== 0) {
          return
        }
        clearInterval(this.polling)
        this.polling = 0
        if (this.device === 'keys') {
          return
        }
        this.setDevice('keys')
        this.onLost()
      },
      { signal },
    )
    this.watch()
    return () => {
      this.stop.abort()
      clearInterval(this.polling)
      this.polling = 0
    }
  }

  // ---- For the page

  down = (...codes: Array<string>) => codes.some((c) => this.held.includes(c))
  /** True once per press; reading it clears it. */
  hit = (code: string) => this.hits.delete(code)
  /** A press from the screen, as if the key had been hit. */
  tap = (code: string) => void this.hits.add(code)
  /** Anything at all being pressed, to skip something. */
  get busy() {
    return this.held.length > 0 || this.pad.on.some(Boolean)
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
  getDevice = () => this.device
  /** Start afresh: nothing pressed before now counts. */
  clear() {
    this.hits.clear()
    this.line.clear(this.state())
  }
  /** Presses nobody asked about this frame. */
  sweep() {
    this.hits.clear()
  }

  // ---- Keyboard

  private readonly keyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey) {
      return
    }
    if (
      e.target instanceof HTMLSelectElement ||
      (e.target instanceof HTMLInputElement && e.target.type !== 'range') ||
      e.target instanceof HTMLTextAreaElement
    ) {
      return
    }
    if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Tab') {
      e.preventDefault()
    }
    if (e.code === 'Escape' && this.catchEscape) {
      e.stopPropagation()
    }
    if (e.repeat) {
      return
    }
    this.hits.add(e.code)
    this.held = [...this.held.filter((c) => c !== e.code), e.code]
    this.setDevice('keys')
    this.send(e.timeStamp)
  }
  private readonly keyUp = (e: KeyboardEvent) => {
    // macOS never says a key was let go while Command was down.
    this.held = e.key === 'Meta' ? [] : this.held.filter((c) => c !== e.code)
    this.send(e.timeStamp)
  }
  private readonly letGo = () => {
    this.held = []
    this.send(performance.now())
  }

  // ---- Pads

  private readonly pads = () =>
    navigator.getGamepads().filter((p): p is Gamepad => !!p?.connected && p.buttons.length >= 10)
  private readonly watch = () => {
    if (this.polling !== 0 || this.pads().length === 0) {
      return
    }
    this.polling = window.setInterval(this.poll, 4)
  }
  /** Also call it right before the frame's steps. */
  poll = () => {
    const pads = this.pads()
    if (pads.length === 0 && this.pad.on.length === 0) {
      return
    }
    // The one touched last.
    const p = pads.reduce<Gamepad | null>((a, b) => (a && a.timestamp >= b.timestamp ? a : b), null)
    const on = p ? p.buttons.map((b) => b.pressed || b.value > 0.35) : []
    let x = p?.axes[0] ?? 0
    let y = -(p?.axes[1] ?? 0)
    const far = Math.hypot(x, y)
    const { deadZone, fullZone } = this.k
    // Round dead zone, then all the rest of the travel is used.
    const use = Math.min(1, Math.max(0, (far - deadZone) / (fullZone - deadZone))) / (far !== 0 ? far : 1)
    x = on[PAD.left] ? -1 : on[PAD.right] ? 1 : Math.round(x * use * 100) / 100
    y = on[PAD.up] ? 1 : on[PAD.down] ? -1 : Math.round(y * use * 100) / 100
    const was = this.pad
    const menu = y > 0.6 ? 'pad:up' : y < -0.6 ? 'pad:down' : x < -0.6 ? 'pad:left' : x > 0.6 ? 'pad:right' : ''
    if (menu && menu !== was.menu) {
      this.hits.add(menu)
    }
    for (const [i, name] of MENU) {
      if (on[i] && !was.on[i]) {
        this.hits.add(name)
      }
    }
    const moved = on.some((b, i) => b && !was.on[i]) || (Math.hypot(x, y) > 0.3 && Math.hypot(was.x, was.y) <= 0.3)
    this.pad = { x, y, on, menu }
    this.flick(p?.axes[2] ?? 0, -(p?.axes[3] ?? 0))
    if (p && moved) {
      this.setDevice(/dualsense|dualshock|054c|playstation|^wireless controller/i.test(p.id) ? 'ps' : 'xbox')
    }
    // The pad knows when it last changed; trust it if it makes sense.
    const now = performance.now()
    const at = p && p.timestamp > this.stamp && now - p.timestamp < 20 && p.timestamp <= now ? p.timestamp : now
    this.stamp = p?.timestamp ?? 0
    this.send(at)
  }

  /**
   * The other way to pop, with the right stick: pull it down to crouch, flick it up to ollie, up and aside to flip, or
   * straight aside to shove. In the air any flick is a flip. It only ever presses the same buttons.
   */
  private readonly stick = { low: false, out: false, until: 0, lowAt: 0, x: 0, y: 0 }
  private flick(x: number, y: number) {
    const s = this.stick
    const now = performance.now()
    if (this.k.flick === 0) {
      if (s.low) {
        s.low = false
      }
      return
    }
    const far = Math.hypot(x, y)
    if (far > 0.65 && y < -0.5 * far) {
      s.low = true
      s.out = true
      s.lowAt = now
      return
    }
    if (far > 0.65 && !s.out) {
      s.out = true
      s.x = Math.abs(x) > 0.35 * far ? Math.sign(x) : 0
      s.y = y < 0.35 * far ? -1 : 0
      // Straight up is an ollie and nothing else, unless there is no crouch to let go of.
      s.until = s.x !== 0 || !s.low ? now + 70 : 0
      s.low = false
    } else if (far <= 0.65) {
      s.out = false
      // Let go without a flick: an ollie all the same.
      if (s.low && now - s.lowAt > 130) {
        s.low = false
      }
    } else if (s.low && y > -0.2 * far) {
      s.out = false
    }
  }

  /** `heavy` is the slow motor, `light` the fast one, both 0 to 1. */
  buzz(heavy: number, light: number, ms: number) {
    const power = this.k.rumble
    if (power === 0 || this.device === 'keys') {
      return
    }
    const now = performance.now()
    // A grind hums along under everything else.
    if (heavy + light < 0.6 && now < this.buzzing) {
      return
    }
    this.buzzing = now + ms * 0.8
    for (const p of this.pads()) {
      void rumbleOf(p.vibrationActuator, {
        duration: ms,
        strongMagnitude: Math.min(1, heavy) * power,
        weakMagnitude: Math.min(1, light) * power,
      })
    }
  }

  // ---- Both

  private setDevice(device: Device) {
    if (device === this.device) {
      return
    }
    this.device = device
    for (const l of this.listeners) {
      l()
    }
  }
  private axis(less: Array<string>, more: Array<string>) {
    for (let i = this.held.length - 1; i >= 0; i--) {
      if (less.includes(this.held[i]!)) {
        return -1
      }
      if (more.includes(this.held[i]!)) {
        return 1
      }
    }
    return 0
  }
  /** Everything held right now. */
  state(): Input {
    const { on, x, y } = this.pad
    const flicked = performance.now() < this.stick.until
    const shift = this.down('ShiftLeft', 'ShiftRight', 'KeyI') || !!on[PAD.r2]
    return {
      x: or(this.axis(LEFT, RIGHT), flicked ? this.stick.x : x),
      y: or(this.axis(DOWN, UP), flicked ? this.stick.y : y),
      spin: or(this.axis(['KeyQ'], ['KeyE']), (on[PAD.r1] ? 1 : 0) - (on[PAD.l1] ? 1 : 0)),
      jump: this.down('Space') || !!on[PAD.south] || this.stick.low,
      flip: this.down('KeyJ', 'KeyZ') || !!on[PAD.west] || flicked,
      grab: this.down('KeyK', 'KeyX') || !!on[PAD.east],
      grind: this.down('KeyL', 'KeyC') || !!on[PAD.north],
      manual: shift,
      revert: shift,
      nollie: !!on[PAD.l2],
    }
  }
  private send(ms: number) {
    const next = this.state()
    if (keysOf(next).every((key) => next[key] === this.sent[key])) {
      return
    }
    this.sent = next
    this.line.push(ms / 1000, next)
  }
}

/** Move the pad's cursor round whatever buttons are on screen, and press them. */
export const steerMenu = (root: ParentNode, c: Controls) => {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')].filter(
    (b) => b.offsetParent && getComputedStyle(b).visibility !== 'hidden',
  )
  let now = buttons.find((b) => b.classList.contains('sk-cursor'))
  const move = (to?: HTMLButtonElement) => {
    if (!to) {
      return
    }
    now?.classList.remove('sk-cursor')
    now = to
    to.classList.add('sk-cursor')
    to.scrollIntoView({ block: 'nearest' })
  }
  if (c.device === 'keys') {
    return now?.classList.remove('sk-cursor')
  }
  if (!now) {
    move(buttons.find((b) => b.classList.contains('sk-go')) ?? buttons[0])
  }
  for (const [name, dx, dy] of [
    ['pad:left', -1, 0],
    ['pad:right', 1, 0],
    ['pad:up', 0, -1],
    ['pad:down', 0, 1],
  ] as const) {
    if (!c.hit(name) || !now) {
      continue
    }
    const from = now.getBoundingClientRect()
    let best: HTMLButtonElement | undefined
    let near = Infinity
    for (const b of buttons) {
      const r = b.getBoundingClientRect()
      const x = r.x + r.width / 2 - from.x - from.width / 2
      const y = r.y + r.height / 2 - from.y - from.height / 2
      const along = x * dx + y * dy
      const score = along + 2.5 * Math.abs(x * dy + y * dx)
      if (b === now || along < 4 || score >= near) {
        continue
      }
      near = score
      best = b
    }
    move(best)
  }
  if (c.hit('pad:ok')) {
    now?.click()
  }
}

const GLYPHS: Record<Exclude<Device, 'keys'>, Record<string, string>> = {
  xbox: {
    Space: 'A',
    J: 'X',
    K: 'B',
    L: 'Y',
    Q: 'LB',
    E: 'RB',
    Shift: 'RT',
    Tab: 'View',
    Esc: 'Menu',
    A: '←',
    D: '→',
    W: '↑',
    S: '↓',
  },
  ps: {
    Space: '✕',
    J: '□',
    K: '○',
    L: '△',
    Q: 'L1',
    E: 'R1',
    Shift: 'R2',
    Tab: 'Create',
    Esc: 'Options',
    A: '←',
    D: '→',
    W: '↑',
    S: '↓',
  },
}
/** On a phone the keys are buttons on the screen. */
const BUTTONS: Record<string, string> = {
  Space: 'Ollie',
  J: 'Flip',
  K: 'Grab',
  L: 'Grind',
  Shift: 'Manual',
  Q: '←',
  E: '→',
  Tab: 'Pause',
  Esc: 'Pause',
  A: '←',
  D: '→',
  W: '↑',
  S: '↓',
}
/** Text that names keys, for the device in use. Keys are written as single capitals, Space, Shift, Tab and Esc. */
export const say = (text: string, device: Device) =>
  device === 'keys' && !TOUCH
    ? text
    : text.replace(/(?<![\w'])(Space|Shift|Tab|Esc|[JKLQEASDW])(?![\w'])/g, (key, _, at: number) =>
        // "A direction" is not about the A key.
        key === 'A' && /^ (?!or |to |with )[a-z]/.test(text.slice(at + 1))
          ? key
          : ((device === 'keys' ? BUTTONS : GLYPHS[device])[key] ?? key),
      )
