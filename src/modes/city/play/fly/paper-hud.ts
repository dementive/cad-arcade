/** What the paper-plane game writes on the board and draws in front of the throw. */

import { COIN, HEIGHT, ORDER, RULER, STAND } from './paper-kit'
import type { Paperplane } from './paper'
import { money } from './board'
import { clamp, mix } from './wings'
import type { Gap } from './chart'
import { Vector3 } from 'three'

const v_ = new Vector3()

export const drawHud = (game: Paperplane, dt: number) => {
  const { air, flight: f, kept, plane } = game
  const {
    board,
    stage: { camera },
  } = air
  const flying = game.state === 'fly'
  // In the air: how far, and how high. Nothing else.
  if (flying && (game.altFor -= dt) <= 0) {
    game.altFor = 0.1
    const g = air.solid.ground(plane.p.x, plane.p.y, plane.p.z, 400)
    game.alt = g ? Math.max(0, plane.p.z - g.z) : 0
  }
  board.set(
    'tl',
    flying
      ? `${RULER}<b>${Math.round(f.far)}<small> m</small></b>${f.mult > 1 ? `<em>×${f.mult}</em>` : ''}${HEIGHT}<b>${Math.round(game.alt)}<small> m</small></b>`
      : '',
  )
  board.set('tr', flying || game.state === 'done' || game.state === 'won' ? '' : `${COIN}<b>${money(kept.cash)}</b>`)
  board.set('br', '')
  board.set(
    'bl',
    game.state === 'aim' ? kept.orders.map((o) => `<p>${ORDER}${o.text}<u>${money(o.pay)}</u></p>`).join('') : '',
  )
  board.set(
    'top',
    game.state === 'aim' && game.open.length > 1 && game.charge === 0
      ? `<kbd>Q</kbd> ${game.places[kept.from]!.name} <kbd>E</kbd>`
      : '',
  )
  // The ring that fills while you hold.
  const s = board.sight
  if (game.state === 'aim' && game.charge > 0) {
    s.style.display = ''
    s.className = `fly-sight meter${game.power > 0.86 ? ' sweet' : ''}`
    s.style.setProperty('--k', game.power.toFixed(3))
  } else {
    s.style.display = 'none'
  }
  if (flying || game.state === 'aim') {
    if (!air.pilot.typed && flying && Math.hypot(air.pilot.sx, air.pilot.sy) > 0.1) {
      const h = Math.min(window.innerWidth, window.innerHeight) * 0.4
      board.dot.style.display = ''
      board.dot.style.transform = `translate3d(${window.innerWidth / 2 + clamp(air.pilot.sx, -1.2, 1.2) * h}px, ${window.innerHeight / 2 - clamp(air.pilot.sy, -1, 1) * h}px, 0)`
    } else {
      board.dot.style.display = 'none'
    }
    let [near, far] = [-1, 1e9]
    game.lost.forEach((l, i) => {
      if (game.isOut(l)) {
        const d = l.at.distanceTo(plane.p)
        if (d < far) {
          far = d
          near = i
        }
      }
    })
    game.lost.forEach((l, i) => {
      if (game.isOut(l)) {
        board.mark(`s${i}`, l.at, i === near && far > 14 ? `${Math.round(far)}` : '', 'sheet', camera, {
          edge: i === near,
          far: i === near ? 999 : 80,
          near: 5,
        })
      }
    })
    for (const o of kept.orders) {
      if (o.what === 'gap') {
        const g: Gap | undefined = o.id !== undefined ? air.chart.gaps[o.id] : undefined
        if (g && !f.through.has(g.id)) {
          board.mark(`g${String(o.id)}`, g.at, g.name, 'gap', camera, { edge: true, near: 4 })
        }
      }
    }
    game.targets.forEach((t, i) => {
      const want = kept.orders.some((o) => o.what === 'land' && o.id === i)
      const locked = t.from >= 0 && !kept.open.includes(t.from)
      if (want || locked) {
        board.mark(`t${i}`, v_.copy(t.at).setZ(t.at.z + 2.6), t.name, 'land', camera, {
          edge: want,
          far: want ? 999 : 130,
          near: 5,
        })
      }
    })
    if (game.state === 'aim') {
      for (const q of game.flags) {
        if (q.from === kept.from && q.far > 60) {
          board.mark('best', q.at, `${q.far} m`, 'best', camera, { near: 6 })
        }
      }
    }
    if (game.window && !kept.done) {
      board.mark('w', game.window.at, 'Inspection', 'win', camera, { edge: true, near: 4 })
    }
  } else {
    board.dot.style.display = 'none'
  }
}

/** Before the throw: where it would go, as far as one can tell. */
export const drawDots = (game: Paperplane) => {
  const { air, kept } = game
  const power = game.charge > 0 ? game.power : 0.75
  const key = `${game.aimYaw.toFixed(2)}${game.aimPitch.toFixed(2)}${power.toFixed(1)}${kept.from}`
  if (key !== game.arcAt) {
    game.arcAt = key
    game.arc = game.glide(
      game.places[kept.from]!.at,
      game.aimYaw,
      game.aimPitch,
      (7.6 + kept.arm * 1.7) * mix(0.72, 1, power),
      2.4,
    )
  }
  for (let i = 3; i < game.arc.length; i += 2) {
    const k = 1 - i / game.arc.length
    air.fx.glow(game.arc[i]!, STAND, '#ffffff', 0.1 + 0.1 * (1 - k), 0.05, (game.charge > 0 ? 1.6 : 0.7) * (0.3 + k))
  }
}
