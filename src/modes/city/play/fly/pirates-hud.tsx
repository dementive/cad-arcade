/** The screen furniture of the pirates game: corners of the board, bars, the shop and the job list. */

import { clamp } from './wings'
import { COIN, GAS, isToy, SHIELD, SPECIALS } from './pirates-kept'
import type { Pirates } from './pirates'
import { money } from './board'
import { iconHtml } from '../../../../core/icons'
import type { Target } from './wing'
import { Vector3 } from 'three'

const u_ = new Vector3()
const v_ = new Vector3()

export const drawHud = (pirates: Pirates) => {
  const { air, me, kept } = pirates
  const {
    board,
    stage: { camera },
  } = air
  if (pirates.hang) {
    for (const k of ['tl', 'tr', 'bl', 'br', 'top'] as const) {
      board.set(k, '')
    }
    board.sight.style.display = board.dot.style.display = 'none'
    return
  }
  const wait = clamp(1 - (pirates.specialAt - air.time) / SPECIALS[kept.special].wait)
  // Money shows when it changes, and stays a few seconds. The hangar has its own.
  if (pirates.cashShown !== kept.cash) {
    if (pirates.cashShown >= 0) {
      pirates.cashAt = air.time
    }
    pirates.cashShown = kept.cash
  }
  board.set('tr', air.time - pirates.cashAt < 4 ? `${COIN}<b>${money(kept.cash)}</b>` : '')
  board.set(
    'bl',
    pirates.seat
      ? ''
      : `<div class="fly-bars">${SHIELD}<i style="--k:${clamp(me.hp / me.max).toFixed(2)}" class="${me.hp < me.max * 0.35 ? 'low' : ''}"></i>${GAS}<i style="--k:${pirates.gas.toFixed(2)}" class="gas"></i></div>`,
  )
  board.set(
    'br',
    pirates.seat
      ? ''
      : `<span class="fly-special" data-on="${String(wait >= 1)}" style="--k:${wait.toFixed(2)}">${iconHtml(SPECIALS[kept.special].icon, SPECIALS[kept.special].tone, 32)}</span>${wait >= 1 ? '<kbd>E</kbd>' : ''}`,
  )
  const time =
    pirates.clock === null
      ? ''
      : `<em data-low="${String(pirates.clock < 10)}">${Math.max(0, Math.ceil(pirates.clock))}</em>`
  board.set('top', pirates.job ? `${pirates.title}${time}` : '')
  // The sight: where the nose points, and what is in front of it.
  const s = board.sight
  const p = pirates.seat ? pirates.gunnerAt : me.p
  const f = pirates.seat
    ? u_.set(
        Math.cos(pirates.seat.yaw) * Math.cos(pirates.seat.pitch),
        Math.sin(pirates.seat.yaw) * Math.cos(pirates.seat.pitch),
        Math.sin(pirates.seat.pitch),
      )
    : me.body.fwd
  v_.copy(p).addScaledVector(f, 30).project(camera)
  const show = pirates.down <= 0 && !me.body.stunt && v_.z < 1
  s.style.display = show ? '' : 'none'
  s.className = `fly-sight cross${pirates.marked ? ' on' : ''}`
  s.style.transform = `translate3d(${((v_.x + 1) / 2) * window.innerWidth}px, ${((1 - v_.y) / 2) * window.innerHeight}px, 0)`
  if (!air.pilot.typed && Math.hypot(air.pilot.sx, air.pilot.sy) > 0.1 && !pirates.seat) {
    const h = Math.min(window.innerWidth, window.innerHeight) * 0.4
    board.dot.style.display = ''
    board.dot.style.transform = `translate3d(${window.innerWidth / 2 + clamp(air.pilot.sx, -1.2, 1.2) * h}px, ${window.innerHeight / 2 - clamp(air.pilot.sy, -1, 1) * h}px, 0)`
  } else {
    board.dot.style.display = 'none'
  }
  if (pirates.aim) {
    board.mark('aim', pirates.aimed, pirates.aim.text, pirates.aim.kind === 'shoot' ? 'foe' : 'goal', camera, {
      edge: true,
      near: pirates.aim.kind === 'fly' ? 5 : 0,
    })
  }
  for (const w of pirates.others) {
    if (w.alive && w.side !== 'pal' && w.p.distanceTo(p) < 120) {
      board.mark(`w${w.id}`, w.p, w.name, w.side === 'foe' ? 'foe' : 'rival', camera, {
        edge: w.side === 'foe' && (w.p.distanceTo(p) < 60 || pirates.others.length < 3),
        near: 3,
      })
    }
  }
  for (const d of pirates.drones) {
    if (d.alive && d.p.distanceTo(p) < 60) {
      board.mark(`d${pirates.drones.indexOf(d)}`, d.p, '', 'foe', camera, { edge: !!pirates.seat })
    }
  }
  for (const v of pirates.ships) {
    if (v.foe && v.alive && v.sinking === 0) {
      v.bits.forEach((b, i) => {
        if (b.alive && (b.kind === 'gun' || v.left('gun').length === 0)) {
          board.mark(`b${i}`, b.p, '', 'part', camera, { far: 70 })
        }
      })
    }
  }
  if (pirates.marked && !(isToy(pirates.marked) && !pirates.marked.job)) {
    board.mark('lock', pirates.marked.p, '', 'lock', camera)
    const q = pirates.marked as Target & { hp?: number; max?: number }
    const [hp, max] = [q.hp ?? 0, q.max ?? 0]
    board.root.style.setProperty('--left', hp !== 0 && max !== 0 ? clamp(hp / max).toFixed(2) : '0')
  }
  if (!pirates.job) {
    for (const [i, o] of pirates.offers.entries()) {
      board.mark(
        `j${o.job.id}`,
        o.at,
        o.at.distanceTo(p) < 70 || i === 0 ? `${o.job.title} · ${money(o.job.pay)}` : o.job.title,
        'job',
        camera,
        { edge: i === 0, near: 4 },
      )
    }
    pirates.zones.forEach((z, i) => {
      if (!kept.zones.includes(z.name)) {
        board.mark(`z${i}`, z.at, z.at.distanceTo(p) < 40 ? `${z.name} · ${z.size}` : '', 'gap', camera, {
          far: 75,
          near: 5,
        })
      }
    })
    board.mark(
      'home',
      v_
        .copy(pirates.home.p)
        .setZ(pirates.home.p.z + 6.4)
        .clone(),
      '',
      'home',
      camera,
      { near: 30 },
    )
  }
}
