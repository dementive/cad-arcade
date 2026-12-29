import { type PerspectiveCamera, Vector3 } from 'three'
import { iconHtml } from '../../../../core/icons'
import type { Talk } from '../../ui/talk'

/*
 * What stands on the picture while you fly. It is written straight into the page, so that nothing waits for React in the air:
 * a few numbers in the corners, marks for things in the city and short words for what just happened. Sentences go to the game's notice and hint.
 */
const _v = new Vector3()
const _w = new Vector3()
export type Corner = 'tl' | 'tr' | 'bl' | 'br' | 'top'
interface Mark {
  el: HTMLDivElement
  seen: number
  text: string
  x: number
  y: number
  dy: number
  named: boolean
  out: boolean
  dim: boolean
}

const HOME = iconHtml('anchor', 'gold', 26)
const make = (cls: string, to?: HTMLElement) => {
  const e = document.createElement('div')
  e.className = cls
  to?.append(e)
  return e
}

export class Board {
  readonly root = make('fly-hud')
  private corners: Record<Corner, HTMLDivElement>
  private had: Partial<Record<Corner, string>> = {}
  private marks = new Map<string, Mark>()
  private turn = 0
  private pops = make('fly-pops', this.root)
  private hinted = ''
  readonly sight = make('fly-sight', this.root)
  readonly dot = make('fly-dot', this.root)
  constructor(private talk: Talk) {
    this.corners = Object.fromEntries(
      (['tl', 'tr', 'bl', 'br', 'top'] as const).map((k) => [k, make(`fly-corner ${k}`, this.root)]),
    ) as Record<Corner, HTMLDivElement>
  }
  /** `ref` of the element that holds it. */
  mount = (el: HTMLElement | null) => {
    if (el) el.append(this.root)
  }
  set(k: Corner, html: string) {
    if (this.had[k] === html) return
    this.had[k] = html
    this.corners[k].innerHTML = html
  }
  /** The same thing, but it jumps: something was gained. */
  bump(k: Corner) {
    const e = this.corners[k]
    e.classList.remove('bump')
    void e.offsetWidth
    e.classList.add('bump')
  }
  pop(text: string, sub = '', kind = '') {
    if (kind.includes('count')) for (const o of [...this.pops.querySelectorAll('.count')]) o.remove()
    while (this.pops.childElementCount > 2) this.pops.firstElementChild!.remove()
    const e = make(`fly-pop ${kind}`, this.pops)
    const b = document.createElement('b')
    b.textContent = text
    e.append(b)
    if (sub) {
      const i = document.createElement('i')
      i.textContent = sub
      e.append(i)
    }
    setTimeout(() => e.remove(), kind.includes('big') ? 2600 : 1500)
  }
  /** A line of radio: the notice, a few seconds. */
  say(who: string, text: string) {
    this.talk.say(`${who}: ${text}`)
  }
  quiet() {
    this.talk.clear()
  }
  /** How to do it, once. An empty text takes the last one away. */
  hint(text: string) {
    if (text === this.hinted) return
    if (this.hinted) this.talk.done(this.hinted)
    this.hinted = text
    if (text) this.talk.ask(text)
  }

  /** `edge`: at the border of the picture when it is somewhere else. */
  mark(
    id: string,
    p: Vector3,
    text: string,
    kind: string,
    camera: PerspectiveCamera,
    o: { edge?: boolean; far?: number; near?: number } = {},
  ) {
    const d = _w.subVectors(p, camera.position).length()
    if (o.far && d > o.far) return
    if (o.near && d < o.near) return
    _v.copy(p).project(camera)
    const behind = _w.dot(camera.getWorldDirection(_dir)) < 0
    let [x, y] = [_v.x, _v.y]
    if (behind) {
      x = -x
      y = -y
    }
    let out = behind || Math.abs(x) > 0.93 || Math.abs(y) > 0.86
    if (out && !o.edge) return
    let turn = 0
    if (out) {
      // The arrow says which way to steer. Nobody flies over backwards: what is not ahead is to the left or to the right.
      const side = Math.atan2(_dir.x * _w.y - _dir.y * _w.x, _dir.x * _w.x + _dir.y * _w.y)
      const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect)
      if (Math.abs(side) > half * 0.9) {
        const rise = Math.atan2(_w.z, Math.hypot(_w.x, _w.y)) - Math.asin(Math.min(1, Math.max(-1, _dir.z)))
        x = side > 0 ? -0.93 : 0.93
        y = Math.min(0.62, Math.max(-0.62, rise / ((camera.fov * Math.PI) / 360)))
      } else {
        const k = Math.min(0.93 / Math.max(Math.abs(x), 1e-3), 0.86 / Math.max(Math.abs(y), 1e-3))
        x *= Math.min(1, k)
        y *= Math.min(1, k)
      }
      turn = Math.atan2(-y * window.innerHeight, x * window.innerWidth)
      // The corners have things to read: an arrow stands beside them, not on them.
      const [w, h] = [window.innerWidth, window.innerHeight]
      const aside = y < 0 ? ((h * (1 + y)) / 2 < 150 ? (x < 0 ? 300 : 100) : 0) : (h * (1 - y)) / 2 < 90 ? 150 : 0
      if (aside && w > 760) {
        const most = 1 - (2 * aside) / w
        x = Math.min(most, Math.max(-most, x))
      }
    }
    out = out || false
    let m = this.marks.get(id)
    if (!m) {
      const el = make('', this.root)
      this.marks.set(id, (m = { el, seen: 0, text: '', x: 0, y: 0, dy: 0, named: false, out: false, dim: false }))
    }
    m.seen = this.turn
    const html = `${kind}|${out}|${text}`
    if (m.text !== html) {
      m.text = html
      m.el.className = `fly-mark ${kind}${out ? ' out' : ''}`
      m.el.innerHTML = kind === 'home' ? `<i>${HOME}</i>` : `<i></i>${text ? `<span>${text}</span>` : ''}`
    }
    m.el.style.transform = `translate3d(${(((x + 1) / 2) * window.innerWidth).toFixed(1)}px, ${(((1 - y) / 2) * window.innerHeight).toFixed(1)}px, 0)`
    // Two names on one spot: one below the other.
    m.x = ((x + 1) / 2) * window.innerWidth
    m.y = ((1 - y) / 2) * window.innerHeight
    m.named = !!text
    if (text) {
      let dy = 0
      for (const q of this.marks.values())
        if (
          q !== m &&
          q.named &&
          q.seen === this.turn &&
          Math.abs(q.x - m.x) < 105 &&
          Math.abs(q.y + q.dy - m.y - dy) < 22
        )
          dy = q.y + q.dy + 23 - m.y
      if (Math.abs(dy - m.dy) > 0.5) m.el.style.setProperty('--dy', `${dy.toFixed(0)}px`)
      m.dy = dy
    }
    // What has just been won is read first: names step back from it.
    const covers =
      this.pops.childElementCount > 0 &&
      Math.abs(m.x - window.innerWidth / 2) < 210 &&
      m.y > window.innerHeight * 0.17 - 40 &&
      m.y < window.innerHeight * 0.17 + 110
    if (covers !== m.dim) {
      m.dim = covers
      m.el.style.opacity = covers ? '0.12' : ''
    }
    if (out) m.el.style.setProperty('--turn', `${turn.toFixed(2)}rad`)
  }
  update(dt: number) {
    for (const [id, m] of this.marks)
      if (m.seen !== this.turn) {
        m.el.remove()
        this.marks.delete(id)
      }
    this.turn++
  }
  clear() {
    for (const [, m] of this.marks) m.el.remove()
    this.marks.clear()
    for (const k of Object.keys(this.corners) as Array<Corner>) this.set(k, '')
    this.pops.innerHTML = ''
    this.hint('')
    this.sight.style.display = this.dot.style.display = 'none'
  }
}
const _dir = new Vector3()
export const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`
