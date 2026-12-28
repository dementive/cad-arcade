// The names and numbers drawn on each player's land.
import { iconHtml } from '../../core/icons'
import { Vector3 } from 'three'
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
  /** Letters this high fit, and are used: only a clear change makes them another size. */
  fits: number
  size: number
  long: number
  people: number
  on: boolean
}
interface Marker {
  el: HTMLElement
  cell: number
  until: number
}
const _v = new Vector3()
const _n = new Vector3()

export const count = (n: number) =>
  n < 1000
    ? String(Math.floor(n))
    : n < 10000
      ? `${(Math.floor(n / 100) / 10).toFixed(1)}k`
      : `${Math.floor(n / 1000)}k`
const LEAST = 13

/** Everybody's name and number on their own land, as big as the land allows, and gone when it cannot be seen. */
export class Labels {
  private names: Array<Name> = []
  private markers: Array<Marker> = []
  private turn = 0
  private next = 0
  /** Cells between here and somebody else's land. */
  readonly depth: Int16Array
  private w = 1
  private h = 1
  constructor(
    private play: Play,
    private layer: HTMLElement,
  ) {
    this.depth = new Int16Array(play.map.cells.length)
  }
  reset() {
    for (const m of this.markers) m.el.remove()
    for (const n of this.names) n.el.remove()
    this.markers = []
    this.names = this.play.cast.map((s, i) => {
      const el = document.createElement('div')
      el.className = i === YOU ? 'name you' : 'name'
      const name = document.createElement('b')
      const num = document.createElement('i')
      name.textContent = i === YOU ? 'You' : s.name
      if (i === YOU) name.insertAdjacentHTML('afterbegin', iconHtml('star', 'gold'))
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
        size: 0,
        long: (name.textContent ?? '').length + (i === YOU ? 2 : 0),
        people: -1,
        on: false,
      }
    })
    this.measure()
  }
  /** How deep inside its owner's land every cell is. */
  private measure() {
    const { board, game } = this.play
    const { depth } = this
    const queue: Array<number> = []
    for (let c = 0; c < depth.length; c++) {
      const out = game.owner[c] < 0 || board.cells[c].ways.some((w) => game.owner[w.to] !== game.owner[c])
      depth[c] = out ? 0 : -1
      if (out) queue.push(c)
    }
    for (const c of queue)
      for (const w of board.cells[c].ways)
        if (depth[w.to] < 0) {
          depth[w.to] = depth[c] + 1
          queue.push(w.to)
        }
  }
  /** The middle of somebody's land; with `seen` only of what can be seen from here. */
  middle(side: number, seen = false) {
    const { game, map, camera } = this.play
    let best = -1
    let top = -Infinity
    for (let c = 0; c < this.depth.length; c++) {
      if (game.owner[c] !== side || (seen && game.hidden[c])) continue
      const cell = map.cells[c]
      let v = Math.min(12, this.depth[c]) + Math.min(1.4, cell.size) * 0.5
      if (seen)
        v +=
          _n.subVectors(camera.position, cell.p).normalize().dot(cell.n) * 1.6 +
          (this.names[side]?.cell === c ? 0.9 : 0)
      if (v > top) {
        top = v
        best = c
      }
    }
    return best
  }
  /** Something happened to the player out of sight. */
  alarm(cell: number) {
    if (!this.play.game.hidden[cell] && this.inside(cell)) return
    const old = this.markers[0]
    if (old) {
      old.until = performance.now() + 5000
      old.cell = cell
      return
    }
    const el = document.createElement('button')
    el.className = 'marker'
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
    _v.copy(p).project(this.play.camera)
    return [(_v.x * 0.5 + 0.5) * this.w, (0.5 - _v.y * 0.5) * this.h, _v.z]
  }
  private inside(cell: number) {
    const [x, y] = this.spot(this.play.map.cells[cell].p)
    return x > 20 && y > 20 && x < this.w - 20 && y < this.h - 20
  }
  /** Where a cell is on the screen, or null while it is out of sight. */
  place(cell: number): [number, number] | null {
    if (this.play.game.hidden[cell]) return null
    const [x, y] = this.spot(this.play.map.cells[cell].p)
    return [x, y]
  }
  private look(c: number) {
    const { play } = this
    const cell = play.map.cells[c]
    const eye = play.camera.position
    const facing = _n.subVectors(eye, cell.p).normalize().dot(cell.n)
    play.game.hidden[c] =
      facing > 0.06 && play.world.sees(eye, _v.copy(cell.p).addScaledVector(cell.n, 1).clone()) ? 0 : 1
  }
  update(dt: number, w: number, h: number) {
    const { play, names } = this
    const { game, camera, map } = play
    this.w = w
    this.h = h
    // A few cells at a time: a new look at each about six times a second.
    const all = map.cells.length
    for (let k = Math.ceil(all * Math.min(1, dt * 6)); k > 0; k--) this.look((this.turn = (this.turn + 1) % all))
    // Once in a while: who stands where, how big, and who has to wait for a better moment.
    if ((this.next -= dt) < 0) {
      this.next = 0.16
      this.measure()
      const tall = h / (2 * Math.tan((camera.fov * Math.PI) / 360))
      names.forEach((t, s) => {
        let cell = game.out[s] ? -1 : this.middle(s, true)
        // You always know where you are, even behind a wall or on the other side.
        const behind = s === YOU && cell < 0 && !game.out[s]
        if (behind) cell = this.middle(s)
        if (s === YOU && t.el.classList.contains('behind') !== behind) t.el.classList.toggle('behind', behind)
        if (cell >= 0 && t.cell < 0) t.at.copy(map.cells[cell].p).addScaledVector(map.cells[cell].n, 1.5)
        t.cell = cell
        if (cell < 0) return
        const c = map.cells[cell]
        const far = _n.subVectors(camera.position, c.p).length()
        const flat = Math.max(0.35, _n.normalize().dot(c.n))
        const room = (this.depth[cell] + 0.55) * map.wide * 2 * (tall / far) * (0.4 + flat * 0.6)
        t.fits = Math.min(s === YOU ? 40 : 34, room / (0.56 * Math.max(4, t.long)))
        if (s === YOU) t.fits = Math.max(15, t.fits)
        if (Math.abs(t.fits / (t.size || 1) - 1) > 0.14) {
          t.size = Math.max(LEAST, t.fits)
          t.el.style.fontSize = `${t.size.toFixed(1)}px`
          t.w = t.size * 0.56 * t.long + 4
          t.h = t.size * 1.95
        }
        const n = Math.floor(game.people[s])
        if (n !== t.people) {
          t.people = n
          t.num.textContent = count(n)
        }
      })
      const taken: Array<Name> = []
      const order = names
        .map((t, s) => ({ t, s }))
        .sort((a, b) => (a.s === YOU ? -1 : b.s === YOU ? 1 : b.t.fits - a.t.fits))
      for (const { t } of order) {
        const [x, y, z] = t.cell < 0 ? [0, 0, 2] : this.spot(t.at)
        const ok =
          t.cell >= 0 &&
          z < 1 &&
          t.fits > (t.on ? 7 : 8) &&
          taken.every((o) => Math.abs(o.x - x) > (o.w + t.w) / 2 || Math.abs(o.y - y) > (o.h + t.h) / 2)
        if (ok) {
          t.x = x
          t.y = y
          taken.push(t)
        }
        if (ok !== t.on) {
          t.on = ok
          t.el.style.opacity = ok ? '1' : '0'
        }
      }
    }
    const k = Math.min(1, dt * 5)
    names.forEach((t) => {
      if (t.cell < 0) return
      const c = map.cells[t.cell]
      t.at.lerp(_v.copy(c.p).addScaledVector(c.n, 1.5), k)
      if (!t.on) return
      const [x, y] = this.spot(t.at)
      t.x = x
      t.y = y
      if (Math.abs(x - t.shown[0]) + Math.abs(y - t.shown[1]) < 0.4) return
      t.shown = [x, y]
      t.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`
    })

    const now = performance.now()
    for (const m of [...this.markers]) {
      const seen = !game.hidden[m.cell]
      if (now > m.until || (seen && this.inside(m.cell))) {
        this.drop(m)
        continue
      }
      // Which way to turn to get to see it.
      _v.copy(map.cells[m.cell].p).sub(map.part.center).transformDirection(camera.matrixWorldInverse)
      const l = Math.hypot(_v.x, _v.y) || 1
      const [x, y] = [_v.x / l, -_v.y / l]
      const f = Math.min((w / 2 - 46) / Math.max(1e-3, Math.abs(x)), (h / 2 - 110) / Math.max(1e-3, Math.abs(y)))
      let left = w / 2 + x * f
      const top = h / 2 + y * f
      // Next to a name, not on it.
      const under = names.find((t) => t.on && Math.abs(t.x - left) < t.w / 2 + 26 && Math.abs(t.y - top) < t.h / 2 + 26)
      if (under) left = under.x + (left < under.x ? -1 : 1) * (under.w / 2 + 34)
      m.el.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0) translate(-50%, -50%)`
      m.el.style.setProperty('--a', `${Math.atan2(y, x)}rad`)
    }
  }
  dispose() {
    this.layer.replaceChildren()
  }
}
