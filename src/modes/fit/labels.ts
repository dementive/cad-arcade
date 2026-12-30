// The names and numbers drawn on each player's land.
import { or } from '../../core/must'
import { iconHtml } from '../../core/icons'
import { Raycaster, Vector2, Vector3 } from 'three'
import type { Play } from './play'
import { YOU } from './sim'

interface Name {
  el: HTMLElement
  name: HTMLElement
  num: HTMLElement
  /** The cell it stands on, and where it is now: it walks over when that changes. */
  cell: number
  at: Vector3
  x: number
  y: number
  /** Where the page has it: only a real move is worth telling the page. */
  shown: [number, number]
  w: number
  h: number
  /** Letters this high fit the name and number, or the number alone. */
  fits: number
  fitsNum: number
  size: number
  /** How wide the name is, in letters of this height. */
  long: number
  digits: number
  people: number
  /** What is shown: the name and number, the number alone, or nothing. */
  mode: Mode
  /** What the next pass will show, if nothing is in the way. */
  asks: Array<Shape>
  on: boolean
}
type Mode = '' | 'full' | 'num'
interface Shape {
  mode: Exclude<Mode, ''>
  size: number
  w: number
  h: number
}
interface Bubble {
  el: HTMLElement
  side: number
  until: number
  w: number
  h: number
}
interface Marker {
  el: HTMLElement
  cell: number
  until: number
}
const v_ = new Vector3()
const n_ = new Vector3()
const p_ = new Vector2()
const HOLD = 13
const GAP = 4
type Box = [number, number, number, number]
/** What the HUD covers at this size: the bars on top, the list, the buttons, the panel and the other side. */
const hud = (w: number, h: number): Array<Box> => [
  [w / 2 - 330, 0, 660, 104],
  [0, 0, 230, 200],
  [w - 70, 0, 70, 120],
  [w / 2 - 250, h - 190, 500, 190],
  [w - 290, h - 210, 290, 210],
]
const apart = (a: Box, b: Box) =>
  a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1]

export const count = (n: number) =>
  n < 1000
    ? String(Math.floor(n))
    : n < 10000
      ? `${(Math.floor(n / 100) / 10).toFixed(1)}k`
      : `${Math.floor(n / 1000)}k`

/**
 * Everybody's name and number on their own land, as big as the land allows. Where the name does not fit, the number
 * alone; where that does not fit either, nothing until the mouse is over it. Never across a neighbor, the edge of the part
 * or another label.
 */
export class Labels {
  private names: Array<Name> = []
  private bubbles: Array<Bubble> = []
  private readonly caster = new Raycaster()
  private markers: Array<Marker> = []
  private turn = 0
  private next = 0
  /** Cells between here and somebody else's land. */
  readonly depth: Int16Array
  private w = 1
  private h = 1
  private readonly play: Play
  private readonly layer: HTMLElement
  constructor(play: Play, layer: HTMLElement) {
    this.play = play
    this.layer = layer
    this.depth = new Int16Array(play.map.cells.length)
  }
  reset() {
    for (const b of this.bubbles) {
      b.el.remove()
    }
    this.bubbles = []
    for (const m of this.markers) {
      m.el.remove()
    }
    for (const n of this.names) {
      n.el.remove()
    }
    this.markers = []
    this.names = this.play.cast.map((s, i) => {
      const el = document.createElement('div')
      el.className = i === YOU ? 'name you' : 'name'
      const name = document.createElement('b')
      const num = document.createElement('i')
      if (i === YOU) {
        // oxlint-disable-next-line unicorn-js/no-unsafe-dom-html -- icon markup from our own icon set, with no text of anybody's in it
        name.insertAdjacentHTML('afterbegin', iconHtml('star', 'gold'))
      } else {
        name.textContent = s.name
      }
      el.append(name, num)
      this.layer.append(el)
      return {
        el,
        name,
        num,
        cell: -1,
        at: new Vector3(),
        x: 0,
        y: 0,
        shown: [-1e4, 0],
        w: 0,
        h: 0,
        fits: 0,
        fitsNum: 0,
        size: 0,
        long: i === YOU ? 3 : 0,
        digits: 2,
        people: -1,
        mode: '',
        asks: [],
        on: false,
      }
    })
    // The width of each name as it is set, at a size where it can be measured.
    for (const n of this.names) {
      n.el.style.fontSize = '100px'
      if (n.long === 0) {
        n.long = n.name.offsetWidth / 56
      }
      n.el.style.fontSize = ''
    }
    this.measure()
  }
  /** How deep inside its owner's land every cell is. */
  private measure() {
    const { board, game } = this.play
    const { depth } = this
    const queue: Array<number> = []
    for (let c = 0; c < depth.length; c++) {
      const out = game.owner[c]! < 0 || board.cells[c]!.ways.some((w) => game.owner[w.to] !== game.owner[c])
      depth[c] = out ? 0 : -1
      if (out) {
        queue.push(c)
      }
    }
    for (let q = 0; q < queue.length; q++) {
      const c = queue[q]!
      for (const w of board.cells[c]!.ways) {
        if (depth[w.to]! < 0) {
          depth[w.to] = depth[c]! + 1
          queue.push(w.to)
        }
      }
    }
  }
  /** The middle of somebody's land; with `seen` only of what can be seen from here. */
  middle(side: number, seen = false) {
    const { game, map, camera } = this.play
    let best = -1
    let top = -Infinity
    for (let c = 0; c < this.depth.length; c++) {
      if (game.owner[c] !== side || (seen && (game.hidden[c] ?? 0) !== 0)) {
        continue
      }
      const cell = map.cells[c]!
      let v = Math.min(12, this.depth[c]!) + Math.min(1.4, cell.size) * 0.5
      if (seen) {
        v +=
          n_.subVectors(camera.position, cell.p).normalize().dot(cell.n) * 1.6 +
          (this.names[side]?.cell === c ? 0.9 : 0)
      }
      if (v > top) {
        top = v
        best = c
      }
    }
    return best
  }
  /** Something happened to the player out of sight. */
  alarm(cell: number) {
    if ((this.play.game.hidden[cell] ?? 0) === 0 && this.inside(cell)) {
      return
    }
    const old = this.markers[0]
    if (old) {
      old.until = performance.now() + 5000
      old.cell = cell
      return
    }
    const el = document.createElement('button')
    el.className = 'marker'
    // oxlint-disable-next-line unicorn-js/no-unsafe-dom-html -- icon markup from our own icon set, with no text of anybody's in it
    el.innerHTML = `<u></u>${iconHtml('warning', '#ffd257', 28)}`
    el.dataset.live = ''
    const marker = { el, cell, until: performance.now() + 5000 }
    el.onclick = () => {
      this.play.goTo(marker.cell)
      this.drop(marker)
    }
    this.layer.append(el)
    this.markers.push(marker)
  }
  private drop(marker: Marker) {
    marker.el.remove()
    this.markers = this.markers.filter((m) => m !== marker)
  }
  private spot(p: Vector3): [number, number, number] {
    v_.copy(p).project(this.play.camera)
    return [(v_.x * 0.5 + 0.5) * this.w, (0.5 - v_.y * 0.5) * this.h, v_.z]
  }
  private inside(cell: number) {
    const [x, y] = this.spot(this.play.map.cells[cell]!.p)
    return x > 20 && y > 20 && x < this.w - 20 && y < this.h - 20
  }
  /** Where a cell is on the screen, or null while it is out of sight. */
  place(cell: number): [number, number] | null {
    if ((this.play.game.hidden[cell] ?? 0) !== 0) {
      return null
    }
    const [x, y] = this.spot(this.play.map.cells[cell]!.p)
    return [x, y]
  }
  private look(c: number) {
    const { play } = this
    const cell = play.map.cells[c]!
    const eye = play.camera.position
    const facing = n_.subVectors(eye, cell.p).normalize().dot(cell.n)
    play.game.hidden[c] =
      facing > 0.06 && play.world.sees(eye, v_.copy(cell.p).addScaledVector(cell.n, 1).clone()) ? 0 : 1
  }
  /** Is a label of this size, centered here, all on the part, and all on this side's land? */
  private holds(side: number, x: number, y: number, w: number, h: number, anywhere: boolean) {
    const { game, camera, world } = this.play
    if (x - w / 2 < 0 || y - h / 2 < 0 || x + w / 2 > this.w || y + h / 2 > this.h) {
      return false
    }
    for (const [i, j] of [
      [-1, -1],
      [0, -1],
      [1, -1],
      [-1, 0],
      [1, 0],
      [-1, 1],
      [0, 1],
      [1, 1],
    ] as const) {
      p_.set(((x + (i * w) / 2) / this.w) * 2 - 1, 1 - ((y + (j * h) / 2) / this.h) * 2)
      this.caster.setFromCamera(p_, camera)
      const hit = world.cast(this.caster.ray)
      if (!hit || (!anywhere && game.owner[hit.cell] !== side)) {
        return false
      }
    }
    return true
  }
  /** Where a speech bubble for this one's label goes: above it, or below at the top of the screen. Null where it would be on something. */
  private perch(b: Bubble) {
    const t = this.names[b.side]!
    const x = Math.max(b.w / 2 + 8, Math.min(this.w - b.w / 2 - 8, t.x))
    let y = t.y - t.h / 2 - 12 - b.h
    const below = y < 8
    if (below) {
      y = t.y + t.h / 2 + 12
    }
    const box: Box = [x - b.w / 2, y, b.w, b.h]
    const free =
      hud(this.w, this.h).every((o) => apart(box, o)) &&
      this.names.every(
        (o) => o === t || !o.on || apart(box, [o.x - o.w / 2 - GAP, o.y - o.h / 2 - GAP, o.w + 2 * GAP, o.h + 2 * GAP]),
      )
    b.el.style.opacity = free ? '1' : '0'
    b.el.dataset.below = String(below)
    b.el.style.setProperty('--t', `${(t.x - x + b.w / 2).toFixed(0)}px`)
    b.el.style.transform = `translate3d(${box[0].toFixed(1)}px, ${y.toFixed(1)}px, 0)`
    return free
  }
  /** A shop speaks, on its own land, if its label is up and the bubble has room. False when it cannot. */
  bubble(side: number, text: string, ms: number) {
    const t = this.names[side]
    if (!t?.on || this.bubbles.length !== 0) {
      return false
    }
    const cast = this.play.cast[side]!
    const el = document.createElement('div')
    el.className = 'bubble'
    el.style.setProperty('--c', cast.color)
    el.textContent = text
    el.style.opacity = '0'
    this.layer.append(el)
    const b = { el, side, until: performance.now() + ms, w: el.offsetWidth, h: el.offsetHeight }
    if (!this.perch(b)) {
      el.remove()
      return false
    }
    this.bubbles.push(b)
    return true
  }
  /** Is this one's label standing in for land that is out of sight? Only yours does. */
  behind(side: number) {
    return this.names[side]?.el.classList.contains('behind') ?? false
  }
  private silence(b: Bubble) {
    b.el.remove()
    this.bubbles = this.bubbles.filter((o) => o !== b)
  }
  update(dt: number, w: number, h: number) {
    const { play, names } = this
    const { game, camera, map } = play
    this.w = w
    this.h = h
    // A few cells at a time: a new look at each about six times a second.
    const all = map.cells.length
    for (let k = Math.ceil(all * Math.min(1, dt * 6)); k > 0; k--) {
      this.look((this.turn = (this.turn + 1) % all))
    }
    // Once in a while: who stands where, how big, and who has to wait for a better moment.
    if ((this.next -= dt) < 0) {
      this.next = 0.16
      this.measure()
      const tall = h / (2 * Math.tan((camera.fov * Math.PI) / 360))
      const hover = play.over >= 0 ? game.owner[play.over] : -1
      names.forEach((t, s) => {
        let cell = game.out[s] ? -1 : this.middle(s, true)
        // You always know where you are, even behind a wall or on the other side.
        const behind = s === YOU && cell < 0 && !game.out[s]
        if (behind) {
          cell = this.middle(s)
        }
        if (s === YOU && t.el.classList.contains('behind') !== behind) {
          t.el.classList.toggle('behind', behind)
        }
        if (cell >= 0 && t.cell < 0) {
          t.at.copy(map.cells[cell]!.p).addScaledVector(map.cells[cell]!.n, 1.5)
        }
        t.cell = cell
        t.asks = []
        if (cell < 0) {
          return
        }
        const n = Math.floor(game.people[s]!)
        if (n !== t.people) {
          t.people = n
          t.num.textContent = count(n)
          t.digits = t.num.textContent.length
        }
        const c = map.cells[cell]!
        const far = n_.subVectors(camera.position, c.p).length()
        const flat = Math.max(0.35, n_.normalize().dot(c.n))
        const room = (this.depth[cell]! + 0.55) * map.wide * 2 * (tall / far) * (0.4 + flat * 0.6)
        if (s === YOU) {
          // The star and the number: a little more than the land allows, so that you find yourself.
          t.fits = Math.min(40, Math.max(15, room / (0.56 * (t.digits + 2.2))))
          t.asks = [{ mode: 'full', size: t.fits, w: t.fits * (0.56 * t.digits + 1.4), h: t.fits * 1.3 }]
          return
        }
        t.fits = Math.min(34, room / (0.56 * Math.max(4, t.long)))
        t.fitsNum = Math.min(26, room / (0.62 * Math.max(2.4, t.digits)))
        const easy = (m: Mode) => (t.mode === m ? 0.92 : 1)
        const shapes: Array<Shape> = []
        if (t.fits * easy('full') >= HOLD) {
          const size = Math.max(HOLD, t.fits)
          shapes.push({ mode: 'full', size, w: size * 0.56 * t.long + 4, h: size * 2 + 2 })
        }
        if (t.fitsNum * easy('num') >= HOLD) {
          const size = Math.max(HOLD, t.fitsNum)
          shapes.push({ mode: 'num', size, w: size * 0.62 * t.digits + 6, h: size + 4 })
        }
        // Under the mouse, a name shows even on land too small for it: the mouse is asking.
        if (s === hover && shapes.length === 0) {
          const size = HOLD
          shapes.push({ mode: 'full', size, w: size * 0.56 * t.long + 4, h: size * 2 + 2 })
        }
        const lone = s === hover && t.fits < HOLD
        // Each only if all of it is on the part: and, unless somebody asks, on its own land.
        const [x, y] = this.spot(t.at)
        t.asks = shapes.filter((k) => this.holds(s, x, y, k.w * easy(k.mode), k.h * easy(k.mode), lone))
      })
      const taken: Array<Box> = []
      const order = names
        .map((t, s) => ({ t, s }))
        .sort((a, b) => (a.s === YOU ? -1 : b.s === YOU ? 1 : b.t.fits - a.t.fits))
      for (const { t } of order) {
        const [x, y, z] = t.cell < 0 ? [0, 0, 2] : this.spot(t.at)
        let chosen: Shape | undefined
        if (z < 1) {
          chosen = t.asks.find((k) =>
            taken.every((o) => apart([x - k.w / 2 - GAP, y - k.h / 2 - GAP, k.w + 2 * GAP, k.h + 2 * GAP], o)),
          )
        }
        if (chosen) {
          t.x = x
          t.y = y
          t.w = chosen.w
          t.h = chosen.h
          taken.push([x - chosen.w / 2, y - chosen.h / 2, chosen.w, chosen.h])
          if (Math.abs(chosen.size / (t.size !== 0 ? t.size : 1) - 1) > 0.1) {
            t.size = chosen.size
            t.el.style.fontSize = `${t.size.toFixed(1)}px`
          }
        }
        const mode: Mode = chosen?.mode ?? ''
        if (mode !== t.mode) {
          t.mode = mode
          t.el.dataset.mode = mode
          t.on = mode !== ''
          t.el.style.opacity = t.on ? '1' : '0'
        }
      }
    }
    const k = Math.min(1, dt * 5)
    names.forEach((t) => {
      if (t.cell < 0) {
        return
      }
      const c = map.cells[t.cell]!
      t.at.lerp(v_.copy(c.p).addScaledVector(c.n, 1.5), k)
      if (!t.on) {
        return
      }
      const [x, y] = this.spot(t.at)
      t.x = x
      t.y = y
      if (Math.abs(x - t.shown[0]) + Math.abs(y - t.shown[1]) < 0.4) {
        return
      }
      t.shown = [x, y]
      t.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`
    })
    for (const b of this.bubbles.slice()) {
      const t = names[b.side]!
      if (performance.now() > b.until || !t.on) {
        this.silence(b)
        continue
      }
      this.perch(b)
    }

    const now = performance.now()
    for (const m of this.markers.slice()) {
      const seen = (game.hidden[m.cell] ?? 0) === 0
      if (now > m.until || (seen && this.inside(m.cell))) {
        this.drop(m)
        continue
      }
      // Which way to turn to get to see it.
      v_.copy(map.cells[m.cell]!.p).sub(map.part.center).transformDirection(camera.matrixWorldInverse)
      const l = or(Math.hypot(v_.x, v_.y), 1)
      const [x, y] = [v_.x / l, -v_.y / l]
      const f = Math.min((w / 2 - 46) / Math.max(1e-3, Math.abs(x)), (h / 2 - 110) / Math.max(1e-3, Math.abs(y)))
      let left = w / 2 + x * f
      const top = h / 2 + y * f
      // Next to a name, not on it.
      const under = names.find((t) => t.on && Math.abs(t.x - left) < t.w / 2 + 26 && Math.abs(t.y - top) < t.h / 2 + 26)
      if (under) {
        left = under.x + (left < under.x ? -1 : 1) * (under.w / 2 + 34)
      }
      m.el.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0) translate(-50%, -50%)`
      m.el.style.setProperty('--a', `${Math.atan2(y, x)}rad`)
    }
  }
  dispose() {
    this.layer.replaceChildren()
  }
}
