// Plays a round from the player's side: phases, orders, the camera and clicks.
import { MOUSE, type PerspectiveCamera, Raycaster, Spherical, Vector2, Vector3, type WebGLRenderer } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { TOUCH } from '../../core/Touch'
import { Bot, LEVELS, rivalsFor } from './bots'
import { count, Labels } from './labels'
import type { FitMap } from './map'
import type { World } from './scene'
import { castFor, paintCast, type Side } from './sides'
import { type Board, dice, Game, type Happening, NOBODY, startsFor, YOU } from './sim'

export type Phase = 'title' | 'pick' | 'play' | 'over'
/** What the keys 1 to 5 send. */
export const SHARES = [0.1, 0.25, 0.5, 0.75, 1]

/** What a click would do right now. */
export interface Aim {
  cell: number
  side: number
  /** How many would go, and the cells they would take. None when it cannot be done, and `why` says why. */
  n: number
  cells: Array<number>
  why: string
}
/** From this far off the edge of the screen a held arrow turns the part. */
const EDGE = 74
/** A press that moves less than this is a tap: a finger shakes more than a mouse. */
const STILL = TOUCH ? 14 : 7
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
const TURN: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
}

/** One player at one part: camera, hand, names and the round itself. */
export class Play {
  game!: Game
  cast: Array<Side> = []
  bots: Array<Bot> = []
  phase: Phase = 'title'
  paused = false
  level = 1
  /** Which of SHARES goes with the next order. */
  share = 2
  aim: Aim | null = null
  /** Under the mouse. */
  over = -1
  readonly controls: OrbitControls
  readonly labels: Labels
  onHappening: (e: Happening) => void = () => {}
  onSound: (what: 'grab' | 'snap' | 'cancel' | 'flip' | 'pause' | 'resume' | 'share', n?: number) => void = () => {}
  /** Orders the player has given this round: the first minute's lesson goes by it. */
  given = 0
  /** Times that they turned the part by hand. */
  spun = 0
  /** Share of everybody every two seconds, for the report. */
  history: Array<Float32Array> = []
  /** Milliseconds that the rules and the bots took, smoothed. */
  cost = 0
  private fly: { t: number; time: number; a: Spherical; b: Spherical; from: Vector3; to: Vector3 } | null = null
  private readonly mouse = new Vector2(-1, -1)
  private readonly caster = new Raycaster()
  /** The cell that a held arrow comes from. */
  private hand: { id: number; from: number } | null = null
  private pressed: Vector2 | null = null
  /** Fingers on the glass, and whether a second one came down since the first: that is a pinch, never a tap. */
  private readonly fingers = new Set<number>()
  private pinched = false
  private readonly keys = new Set<string>()
  private readonly away: Array<() => void> = []
  private look = 0
  /** 1 for every cell that can be seen from the usual side. */
  private plain?: Uint8Array
  private readonly size = new Vector2(1, 1)
  private readonly note: HTMLElement
  readonly gl: WebGLRenderer
  readonly camera: PerspectiveCamera
  readonly world: World
  readonly map: FitMap
  readonly board: Board
  constructor(
    gl: WebGLRenderer,
    camera: PerspectiveCamera,
    world: World,
    map: FitMap,
    board: Board,
    layer: HTMLElement,
  ) {
    this.gl = gl
    this.camera = camera
    this.world = world
    this.map = map
    this.board = board
    const el = gl.domElement
    this.controls = new OrbitControls(camera, el)
    Object.assign(this.controls, {
      enableDamping: true,
      dampingFactor: 0.09,
      zoomToCursor: true,
      minDistance: 26,
      maxDistance: 900,
      rotateSpeed: 0.6,
      panSpeed: 0.9,
      zoomSpeed: 0.9,
    })
    this.labels = new Labels(this, layer)
    this.note = document.createElement('div')
    this.note.className = 'note'
    this.note.append(document.createElement('b'), document.createElement('small'))
    layer.append(this.note)
    camera.up.set(0, 0, 1)
    this.home(true)
    const onEl = <K extends keyof HTMLElementEventMap>(
      type: K,
      f: (e: HTMLElementEventMap[K]) => void,
      capture = false,
    ) => {
      el.addEventListener(type, f, capture)
      this.away.push(() => el.removeEventListener(type, f, capture))
    }
    const onWin = <K extends keyof WindowEventMap>(type: K, f: (e: WindowEventMap[K]) => void) => {
      window.addEventListener(type, f)
      this.away.push(() => window.removeEventListener(type, f))
    }
    // Before the orbit controls hear of it: an arrow must never move the camera.
    onEl('pointerdown', (e) => this.down(e), true)
    onWin('pointermove', (e) => {
      if (e.pointerType === 'touch') {
        return
      }
      this.mouse.set(e.clientX, e.clientY)
      if (this.look > 0.02) {
        this.look = 0.02
      }
    })
    onWin('pointerup', (e) => this.up(e))
    onWin('pointercancel', () => {
      this.fingers.clear()
      this.pinched = false
      this.pressed = null
      this.mouse.set(-1, -1)
      this.drop()
    })
    onWin('blur', () => {
      this.drop()
      this.keys.clear()
    })
    onWin('keydown', (e) => {
      if (e.code in TURN && !e.metaKey && !e.ctrlKey) {
        if (!e.repeat) {
          this.spun++
        }
        this.keys.add(e.code)
        e.preventDefault()
      }
    })
    onWin('keyup', (e) => this.keys.delete(e.code))
    onEl('dblclick', (e) => this.double(e))
    onEl('wheel', () => (this.fly = null))
    onEl('contextmenu', (e) => e.preventDefault())
  }

  /** A new round. Without a level it is only something to look at behind the menu. */
  begin(level: number | null, crowd: number, seed = Math.floor(Math.random() * 1e9)) {
    const random = dice(seed)
    const sides = rivalsFor(this.board, crowd) + 1
    const cast = castFor(sides, random)
    // The place it proposes to you can be seen from where the camera is when a round begins, and so can the land around it.
    const plain = (this.plain ??= this.seenFromHome())
    const starts = startsFor(this.board, sides, random, (c) => {
      const { ways } = this.board.cells[c]!
      return plain[c]! * 4 + ways.reduce((a, w) => a + plain[w.to]!, 0) / ways.length
    })
    paintCast(
      cast,
      starts.map((c) => this.board.cells[c]!.at),
    )
    this.level = level ?? this.level
    const l = LEVELS[level ?? 1]!
    this.cast = cast
    this.game = new Game(
      this.board,
      sides,
      starts,
      cast.map((s, i) => (i === YOU ? 1 : l.vigor[s.grade])),
    )
    this.bots = cast.slice(level === null ? 0 : 1).map((s, i) => new Bot(s, level === null ? i : i + 1, l, random))
    this.world.reset(this.game, cast)
    this.labels.reset()
    this.phase = level === null ? 'title' : 'pick'
    this.paused = false
    this.given = this.spun = 0
    this.history = []
    this.drop()
    if (level !== null) {
      this.goTo(starts[YOU]!, 1.4, true)
    }
  }
  /** For checks: somebody sensible plays your side. */
  lend() {
    this.bots.push(new Bot(this.cast[YOU]!, YOU, LEVELS[1]!, Math.random))
  }
  /** The round starts, wherever your flag is now. */
  start() {
    if (this.phase !== 'pick') {
      return
    }
    this.phase = 'play'
    this.onSound('grab')
  }

  // Camera.
  private spot() {
    return this.map.part.center.clone()
  }
  /** How far off the whole part fits between the bars at the top and the bottom, seen from there. */
  distance(theta: number, phi: number) {
    const {
      cells,
      part: { center },
    } = this.map
    const eye = new Vector3(Math.sin(phi) * -Math.sin(theta), -Math.sin(phi) * Math.cos(theta), Math.cos(phi))
    const right = new Vector3().crossVectors(new Vector3(0, 0, 1), eye).normalize()
    const up = new Vector3().crossVectors(eye, right)
    const k = Math.tan((this.camera.fov * Math.PI) / 360)
    const [w, h] = [this.size.x > 1 ? this.size.x : 1440, this.size.y > 1 ? this.size.y : 860]
    const tall = k * Math.max(0.3, 1 - 190 / h)
    const wide = k * (w / h) * Math.max(0.3, 1 - 400 / w)
    let d = 120
    const p = new Vector3()
    for (const c of cells) {
      p.subVectors(c.p, center)
      const near = p.dot(eye)
      d = Math.max(d, near + Math.abs(p.dot(up)) / tall, near + Math.abs(p.dot(right)) / wide)
    }
    return d
  }
  private seenFromHome() {
    const eye = new Vector3(Math.sin(0.95) * -Math.sin(0.42), -Math.sin(0.95) * Math.cos(0.42), Math.cos(0.95))
      .multiplyScalar(this.distance(0.42, 0.95))
      .add(this.spot())
    const to = new Vector3()
    return Uint8Array.from(this.map.cells, (c) =>
      to.subVectors(eye, c.p).normalize().dot(c.n) > 0.2 && this.world.sees(eye, to.copy(c.p).addScaledVector(c.n, 1))
        ? 1
        : 0,
    )
  }
  home(now = false) {
    const to = new Spherical(this.distance(0.42, 0.95), 0.95, 0.42)
    if (now) {
      this.controls.target.copy(this.spot())
      this.place(to, this.spot())
    } else {
      this.glide(to, this.spot(), 1.1)
    }
  }
  /** Spherical with Z up: `theta` goes round, 0 is the front. */
  private place(s: Spherical, target: Vector3) {
    this.camera.position
      .set(Math.sin(s.phi) * -Math.sin(s.theta), -Math.sin(s.phi) * Math.cos(s.theta), Math.cos(s.phi))
      .multiplyScalar(s.radius)
      .add(target)
    this.camera.lookAt(target)
  }
  private here() {
    const v = this.camera.position.clone().sub(this.controls.target)
    const r = v.length()
    return new Spherical(r, Math.acos(Math.max(-1, Math.min(1, v.z / r))), Math.atan2(-v.x, -v.y))
  }
  private glide(to: Spherical, target: Vector3, time: number) {
    const a = this.here()
    // The short way round.
    while (to.theta - a.theta > Math.PI) {
      to.theta -= Math.PI * 2
    }
    while (to.theta - a.theta < -Math.PI) {
      to.theta += Math.PI * 2
    }
    this.fly = { t: 0, time, a, b: to, from: this.controls.target.clone(), to: target }
  }
  /** Where F goes: the other side of what you look at, round the middle of the part when it is seen whole. */
  private otherSide() {
    const a = this.fly?.b ?? this.here()
    const to = new Spherical(a.radius, Math.PI - a.phi, a.theta + Math.PI)
    // Seen whole, it stays whole. Closer in, the middle of the part is still the thing to turn round.
    const [was, is] = [this.distance(a.theta, a.phi), this.distance(to.theta, to.phi)]
    to.radius = a.radius > was * 0.85 ? Math.max(a.radius * (is / was), is) : a.radius
    return { to, target: a.radius > was * 0.6 ? this.spot() : (this.fly?.to ?? this.controls.target.clone()) }
  }
  /** Everything that could not be seen, and nothing that could. */
  flip() {
    this.onSound('flip')
    const { to, target } = this.otherSide()
    this.glide(to, target, 0.75)
  }
  goTo(cell: number, time = 0.9, wide = false) {
    const { n, p } = this.map.cells[cell]!
    const center = this.spot()
    const v = n
      .clone()
      .multiplyScalar(1)
      .add(new Vector3(0, -0.25, n.z < -0.5 ? -0.1 : 0.35))
      .normalize()
    const now = this.here()
    const flat = Math.hypot(v.x, v.y)
    const to = new Spherical(
      1,
      Math.min(2.35, Math.max(0.8, Math.acos(v.z))),
      flat > 0.3 ? Math.atan2(-v.x, -v.y) : now.theta,
    )
    const d = this.distance(to.theta, to.phi)
    to.radius = wide ? d : Math.min(now.radius, d * 0.85)
    // Half way between the middle of the part and the place itself: the neighbours stay in view.
    this.glide(to, center.lerp(p, wide ? 0 : 0.35), time)
  }
  /** Steps back and aside, so that the report does not lie on the part. */
  private aside() {
    const to = this.here()
    to.radius = this.distance(to.theta, to.phi) * 1.18
    const right = new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0)
    this.glide(to, this.spot().addScaledVector(right, to.radius * 0.11), 1.6)
  }
  private double(e: MouseEvent) {
    // Two quick orders are two orders. Only beside your own business does it fly there.
    if (this.phase === 'title' || this.phase === 'pick') {
      return
    }
    const hit = this.ray(e.clientX, e.clientY)
    if (!hit || this.game.owner[hit.cell] !== YOU) {
      return
    }
    const now = this.here()
    now.radius = Math.max(90, now.radius * 0.55)
    this.glide(now, hit.p, 0.7)
  }

  // The hand.
  private ray(x: number, y: number) {
    const r = this.gl.domElement.getBoundingClientRect()
    this.caster.setFromCamera(
      new Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2),
      this.camera,
    )
    return this.world.cast(this.caster.ray)
  }
  private down(e: PointerEvent) {
    this.fly = null
    if (this.hand) {
      return
    }
    this.controls.enabled = true
    // Shift turns the part wherever you press. The controls slide with Shift, unless told the opposite.
    this.controls.mouseButtons.LEFT = e.shiftKey ? MOUSE.PAN : MOUSE.ROTATE
    if (e.pointerType === 'touch') {
      // A finger turns the part from anywhere, two pinch it: an arrow is pulled only with a mouse.
      this.fingers.add(e.pointerId)
      this.pinched ||= this.fingers.size > 1
      this.pressed = this.pinched ? null : new Vector2(e.clientX, e.clientY)
      return
    }
    this.mouse.set(e.clientX, e.clientY)
    this.pressed = e.button === 0 && !e.shiftKey ? this.mouse.clone() : null
    if (this.phase !== 'play' || !this.pressed) {
      return
    }
    const cell = this.ray(e.clientX, e.clientY)?.cell ?? -1
    if (cell < 0 || this.game.owner[cell] !== YOU) {
      return
    }
    // From your own land you pull an arrow, as on any map in any war room.
    this.controls.enabled = false
    this.hand = { id: e.pointerId, from: cell }
    this.onSound('grab')
  }
  private up(e: PointerEvent) {
    this.release(e)
    this.lift()
  }
  private release(e: PointerEvent) {
    const { pressed, hand } = this
    this.pressed = null
    if (hand && e.pointerId !== hand.id) {
      return
    }
    if (e.pointerType === 'touch') {
      this.fingers.delete(e.pointerId)
      if (this.pinched) {
        this.pinched = this.fingers.size > 0
        this.spun++
        return
      }
    }
    this.mouse.set(e.clientX, e.clientY)
    const still = pressed !== null && pressed.distanceTo(this.mouse) < STILL
    if (hand) {
      this.point()
      this.drop()
      if (!still) {
        this.go()
      }
      return
    }
    if (!still) {
      this.spun++
      return
    }
    if (e.target !== this.gl.domElement) {
      return
    }
    const cell = this.ray(e.clientX, e.clientY)?.cell ?? -1
    if (cell < 0) {
      return
    }
    if (this.phase === 'pick') {
      if (cell === this.game.owner.indexOf(YOU) || this.game.settle(YOU, cell)) {
        this.start()
      } else {
        this.onSound('cancel')
      }
      return
    }
    if (this.phase !== 'play') {
      return
    }
    this.point()
    this.go()
  }
  /** A finger leaves nothing behind: no mark where it was, no preview under it. */
  private lift() {
    if (TOUCH) {
      this.mouse.set(-1, -1)
      this.over = -1
      this.aim = null
    }
  }
  /** Gives the order that the mouse is on. */
  private go() {
    const { aim } = this
    if (!aim || aim.side === YOU) {
      return
    }
    if (aim.cells.length === 0 || !this.game.order(YOU, aim.side, SHARES[this.share]!, aim.cell)) {
      this.onSound('cancel')
      this.refuse()
      return
    }
    this.given++
    this.look = 0
  }
  private refuse() {
    this.note.classList.remove('no')
    // oxlint-disable-next-line no-unused-expressions -- reading the width makes the browser start the animation again
    this.note.offsetWidth
    this.note.classList.add('no')
  }
  private drop() {
    this.hand = null
    this.controls.enabled = true
    this.world.arrow.hide()
  }
  setShare(k: number) {
    this.share = Math.max(0, Math.min(SHARES.length - 1, k))
    this.look = 0
    this.onSound('share', this.share)
  }

  /** Where somebody's people stand at your border: what they are taking, or else the place nearest to them. */
  front(who: number) {
    const { game, board } = this
    const c = game.owner.findIndex((o, i) => o === YOU && game.taker[i] === who)
    return c >= 0
      ? c
      : game.owner.findIndex((o, i) => o === YOU && board.cells[i]!.ways.some((w) => game.owner[w.to] === who))
  }
  /** An arrow is being pulled. */
  get pulling() {
    return this.hand !== null
  }

  /** Works out what a click would do where the mouse is. */
  private point() {
    const { game } = this
    const inside = this.mouse.x >= 0 && document.elementFromPoint(this.mouse.x, this.mouse.y) === this.gl.domElement
    const cell = inside ? (this.ray(this.mouse.x, this.mouse.y)?.cell ?? -1) : -1
    this.over = cell
    const before = this.aim
    this.aim = null
    if (cell < 0 || this.phase !== 'play' || game.out[YOU]) {
      return
    }
    const side = game.owner[cell]!
    const aim: Aim = { cell, side, n: Math.floor(game.people[YOU]! * SHARES[this.share]!), cells: [], why: '' }
    this.aim = aim
    if (side === YOU) {
      return
    }
    if (!game.touches(YOU, side)) {
      aim.why = side === NOBODY ? 'No way there yet' : 'No border with them yet'
      return
    }
    const out = game.pushes.find((p) => p.who === YOU && p.target === side)
    const back = side === NOBODY ? undefined : game.pushes.find((p) => p.who === side && p.target === YOU)
    aim.cells = game.preview(YOU, side, Math.max(0, aim.n + (out?.n ?? 0) - (back?.n ?? 0)), cell)
    if (aim.cells.length === 0) {
      aim.why = back ? `Not enough: ${count(back.n)} are coming the other way` : 'Not enough for one place'
    }
    if (before?.side !== side && this.hand) {
      this.onSound('snap')
    }
  }
  /** The arrow, from the land it was pulled out of to what it is on now. */
  private pull() {
    const { hand, aim, map, world, game } = this
    if (!hand) {
      return
    }
    if (game.owner[hand.from] !== YOU) {
      this.drop()
      return
    }
    if (!aim || aim.side === YOU || (this.pressed && this.pressed.distanceTo(this.mouse) < 11)) {
      world.arrow.hide()
      return
    }
    // The shortest way over the cells.
    const back = new Map<number, number>([[hand.from, -1]])
    const queue = [hand.from]
    for (let q = 0; q < queue.length; q++) {
      const c = queue[q]!
      if (c === aim.cell) {
        break
      }
      for (const l of map.cells[c]!.links) {
        const o = l.a === c ? l.b : l.a
        if (!back.has(o)) {
          back.set(o, c)
          queue.push(o)
        }
      }
    }
    const path = [aim.cell]
    for (let c = back.get(aim.cell) ?? -1; c >= 0; c = back.get(c) ?? -1) {
      path.unshift(c)
    }
    if (path.length < 2) {
      world.arrow.hide()
      return
    }
    world.arrow.show(
      path.slice(1).map((c, i) => world.roads.get(path[i]!, c)),
      world.colors[YOU]!,
      aim.cells.length > 0,
      path.join(),
    )
  }

  toggle(paused = !this.paused) {
    if (this.phase !== 'play' || paused === this.paused) {
      return
    }
    this.paused = paused
    this.onSound(paused ? 'pause' : 'resume')
  }

  frame(delta: number, width: number, height: number) {
    const dt = Math.min(delta, 0.05)
    this.size.set(width, height)
    const { controls, camera, game, world } = this
    if (this.fly) {
      const f = this.fly
      f.t = Math.min(1, f.t + dt / f.time)
      const e = ease(f.t)
      controls.target.lerpVectors(f.from, f.to, e)
      const s = new Spherical(
        f.a.radius + (f.b.radius - f.a.radius) * e,
        f.a.phi + (f.b.phi - f.a.phi) * e,
        f.a.theta + (f.b.theta - f.a.theta) * e,
      )
      this.place(s, controls.target)
      if (f.t >= 1) {
        this.fly = null
      }
    } else if (this.phase === 'title' || this.phase === 'over') {
      const s = this.here()
      s.theta += dt * 0.09
      this.place(s, controls.target)
    }
    let [px, py] = [0, 0]
    for (const k of this.keys) {
      px += TURN[k]![0]
      py += TURN[k]![1]
    }
    if (this.hand && !this.fly) {
      // Held near the edge, the arrow turns the part towards what lies that way.
      const push = (v: number, most: number) =>
        v < EDGE ? -(1 - Math.max(0, v) / EDGE) : v > most - EDGE ? 1 - Math.max(0, most - v) / EDGE : 0
      px += push(this.mouse.x, width)
      py += push(this.mouse.y, height)
    }
    if ((px !== 0 || py !== 0) && !this.fly) {
      const s = this.here()
      s.theta -= px * dt * 1.6
      s.phi = Math.min(3, Math.max(0.12, s.phi + py * dt * 1.3))
      this.place(s, controls.target)
    }
    controls.update()
    const distance = camera.position.distanceTo(controls.target)
    const near = Math.max(1, distance * 0.05)
    if (Math.abs(camera.near - near) > near * 0.1) {
      camera.near = near
      camera.far = 5200
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()

    const running = !this.paused && (this.phase === 'play' || this.phase === 'title')
    const t0 = performance.now()
    if (running) {
      for (const b of this.bots) {
        b.update(game, dt)
      }
      const n = Math.max(1, Math.ceil(dt / 0.034))
      for (let i = 0; i < n; i++) {
        game.step(dt / n)
      }
      if (game.time >= this.history.length * 2) {
        this.history.push(Float32Array.from({ length: game.sides }, (_, s) => game.share(s)))
      }
    }
    this.cost += (performance.now() - t0 - this.cost) * 0.05
    for (const e of game.events) {
      world.handle(e)
      this.onHappening(e)
      if (e.type === 'end') {
        if (this.phase === 'play') {
          this.phase = 'over'
          this.drop()
          this.aside()
        }
      }
    }
    game.events.length = 0
    this.light(dt)
    this.pull()
    world.update(dt, camera, running, (s) => this.labels.middle(s))
    this.labels.update(dt, width, height)
    this.say(width)
  }
  /** Where the camera would be after F, for the picture in the corner: the same place, seen from the other side. */
  opposite(eye: Vector3, target: Vector3) {
    if (this.farTick++ % 3 !== 0) {
      return
    }
    const { to, target: at } = this.otherSide()
    target.copy(at)
    eye
      .set(Math.sin(to.phi) * -Math.sin(to.theta), -Math.sin(to.phi) * Math.cos(to.theta), Math.cos(to.phi))
      .multiplyScalar(to.radius * 0.86)
      .add(at)
  }
  private farTick = 0

  /** Lights up what is under the mouse, what a click would take, and where somebody is taking something of yours. */
  private light(dt: number) {
    const {
      game,
      world: { mood },
      board,
    } = this
    if ((this.look -= dt) < 0) {
      this.look = 0.12
      this.point()
      const { aim } = this
      this.gl.domElement.style.cursor = this.hand
        ? 'grabbing'
        : this.phase === 'pick'
          ? this.over >= 0 && game.owner[this.over]! <= NOBODY
            ? 'pointer'
            : 'grab'
          : aim && aim.side !== YOU && aim.cells.length !== 0
            ? 'pointer'
            : 'grab'
    }
    const { aim, over } = this
    const plan = new Set(aim?.cells)
    const group = this.phase === 'play' && !this.hand && aim?.side === YOU ? board.cells[aim.cell]!.group : -1
    const k = Math.min(1, dt * 14)
    const live = this.phase === 'play'
    for (let i = 0; i < board.cells.length; i++) {
      const lit = i === over && (live || this.phase === 'pick') ? (plan.has(i) ? 0.2 : 0.4) : 0
      mood.lit[i]! += (lit - mood.lit[i]!) * k
      mood.plan[i]! += ((plan.has(i) ? 1 : 0) - mood.plan[i]!) * k
      mood.group[i]! += ((board.cells[i]!.group === group ? 1 : 0) - mood.group[i]!) * k
      mood.trouble[i]! += ((live && game.owner[i] === YOU && game.taker[i]! > YOU ? 1 : 0) - mood.trouble[i]!) * k
    }
  }
  /** What a click would do, in words next to the mouse. */
  private say(width: number) {
    const { note, aim, game } = this
    const [big, small] = [note.children[0]!, note.children[1]!]
    let [text, more, kind] = ['', '', '']
    if (aim && aim.side !== YOU) {
      const n = aim.cells.length
      text = aim.why || `${count(aim.n)} go, ${n === 1 ? '1 place' : `${n} places`}`
      kind = aim.why ? 'bad' : 'good'
      if (aim.side >= 0) {
        more = `${this.cast[aim.side]!.name} has ${count(game.people[aim.side]!)}`
      }
    } else if (this.phase === 'pick' && this.over >= 0) {
      const o = game.owner[this.over]!
      text = o === NOBODY ? 'Start here' : o === YOU ? 'Your flag. Start here' : `Taken: ${this.cast[o]!.name}`
      kind = o > YOU ? 'bad' : 'good'
    }
    if (big.textContent !== text) {
      big.textContent = text
    }
    if (small.textContent !== more) {
      small.textContent = more
    }
    if (note.dataset.kind !== kind) {
      note.dataset.kind = kind
    }
    if (text) {
      note.style.transform = `translate3d(${Math.max(110, Math.min(width - 110, this.mouse.x)).toFixed(0)}px, ${Math.max(40, this.mouse.y - 46).toFixed(0)}px, 0) translate(-50%, -50%)`
    }
  }
  dispose() {
    this.away.forEach((f) => f())
    this.controls.dispose()
    this.labels.dispose()
  }
}
