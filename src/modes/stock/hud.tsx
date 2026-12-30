// The overlay of Bar Stock: gauges, pop-ups, the shop and the state the game loop shares with them.
import { must, or } from '../../core/must'
import { useEffect, useReducer, useRef, useState } from 'react'
import { Icon } from '../../core/icons'
import type { Notice, useNotice } from '../../core/notice'
import { useThumbs } from '../../core/thumbs'
import { TOUCH, tap } from '../../core/Touch'
import { FINDS } from './finds'
import { GOODS, ITEMS, type ItemKey, LAYERS, layerAt, type Levels, UPGRADES, type UpKey } from './rules'
import { type Picture, PICTURES } from './pictures'
import type { Sim } from './sim'
import { FIND } from './world'
import { TIPS, type Who } from './words'

/** What the screen shows besides the block. Changed by the game loop, read by the pieces below; the canvas never renders for it. */
export interface Said {
  id: number
  who: Who
  text: string
}
export interface Pop {
  id: number
  x: number
  y: number
  text: string
  color: string
  big?: boolean
  n: number
}
/** A name painted over a place in the metal, following the camera. */
export interface Tag {
  id: number
  name: string
  fact: string
  /** Where it hangs, in the world, and where that is on the screen right now. */
  x: number
  y: number
  sx: number
  sy: number
  until: number
}
export interface Sold {
  rows: Array<{ code: number; n: number; cash: number }>
  cash: number
  fuel: number
  repair: number
  fee: number
  lost: number
  towed: boolean
}
export class HudState {
  /** Only Gary and the people at the end speak here. Everything else goes through the notice. */
  radio: Said | null = null
  tag: Tag | null = null
  pops: Array<Pop> = []
  /** `order` is what the list shows, top down: what can be bought now first, fixed while the shop is open. */
  shop: { pick: number; order: Array<number>; sold: Sold | null; note: string } | null = null
  /** The screen hands these over: one notice, one hint. */
  say: ReturnType<typeof useNotice>['say'] = () => {}
  clear: () => void = () => {}
  ask: (id: string) => void = () => {}
  learned: (id: string) => void = () => {}
  /** Share of the time R has to be held. */
  giving = 0
  paused = false
  /** The pause button was pressed. */
  toggled = false
  end = false
  /** No gauges while people are talking. */
  quiet = false
  /** Stepped back to look at the whole part. */
  away = false
  /** Holding V, or a part that has just come clean. */
  look = false
  id = 1
  private readonly listeners = new Set<() => void>()
  changed = () => this.listeners.forEach((l) => l())
  listen = (l: () => void) => {
    this.listeners.add(l)
    return () => void this.listeners.delete(l)
  }
}
export const useHud = (hud: HudState) => {
  const [, again] = useReducer((n: number) => n + 1, 0)
  useEffect(() => hud.listen(again), [hud])
}

export const money = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`
const nameOf = (code: number) => (code >= FIND ? FINDS[code - FIND]!.name : GOODS[code - 1]!.name)
const Thing = ({ of }: { of: Picture }) => <img className="thing" src={useThumbs('stock', PICTURES)[of]} alt="" />

/** A line of the price list: six upgrades and three things to put in a pocket. */
interface OfferBase {
  title: string
  now: string
  note: string
  price: number | null
  level: number
  steps: number
}
export type Offer = (OfferBase & { key: UpKey; item: false }) | (OfferBase & { key: ItemKey; item: true })
export const offers = (levels: Levels, items: Record<ItemKey, number>): Array<Offer> => [
  ...UPGRADES.map((u) => {
    const next = u.steps[levels[u.key] + 1]
    return {
      key: u.key,
      title: u.name,
      now: next?.name ?? u.steps[levels[u.key]]!.name,
      note: next?.note ?? 'As good as it gets.',
      price: next?.price ?? null,
      level: levels[u.key],
      steps: u.steps.length - 1,
      item: false as const,
    }
  }),
  ...ITEMS.map((i) => ({
    key: i.key,
    title: i.name,
    now: i.note,
    note: TOUCH ? 'Tap its button to use it.' : `Press ${i.cap} to use it.`,
    price: items[i.key] >= i.most ? null : i.price(levels),
    level: items[i.key],
    steps: i.most,
    item: true as const,
  })),
]

/** What the list shows, top down: what can be bought now first, then the rest by price, what is done last. */
export const shopOrder = (rows: Array<Offer>, cash: number) => {
  const rank = (o: Offer) => (o.price === null ? 2 : o.price <= cash ? 0 : 1)
  return rows
    .map((o, i) => ({ o, i }))
    .sort((a, b) =>
      or(rank(a.o) - rank(b.o), rank(a.o) === 1 ? must(a.o.price, 'price') - must(b.o.price, 'price') : a.i - b.i),
    )
    .map(({ i }) => i)
}

export const Shop = ({
  hud,
  sim,
  onBuy,
  onPick,
  onGo,
}: {
  hud: HudState
  sim: Sim
  onBuy: (i: number) => void
  onPick: (i: number) => void
  onGo: () => void
}) => {
  'use no memo' // reads the live game while drawing
  const { shop } = hud
  if (!shop) {
    return null
  }
  const { sold } = shop
  const all = offers(sim.levels, sim.items)
  const rows = shop.order.map((i) => all[i]!)
  const best = [...(sold?.rows ?? [])].sort((a, b) => b.cash - a.cash)
  const more = best.slice(4).reduce((a, r) => a + r.cash, 0)
  return (
    <div className="shop">
      <div className="till">
        <small>
          <Icon n="cash-register" tone="gold" size={26} />
          Till
        </small>
        <b className="ink">{money(sim.cash)}</b>
      </div>
      {sold && (sold.rows.length > 0 || sold.fuel > 0 || sold.repair > 0 || sold.towed) && (
        <div className="slip" key={`${sold.cash}/${sold.fee}/${sim.stats.trips}`}>
          {best.length > 0 && (
            <div className="lines">
              {best.slice(0, 4).map((r, i) => (
                <div key={r.code} style={{ animationDelay: `${i * 0.07}s` }}>
                  {r.code >= FIND ? (
                    <Icon n="gift" tone="#ff9ad8" size={22} className="on-paper" />
                  ) : (
                    <Thing of={`good${r.code - 1}`} />
                  )}
                  <span>
                    {r.n > 1 ? `${r.n} × ` : ''}
                    {nameOf(r.code)}
                  </span>
                  <b>{money(r.cash)}</b>
                </div>
              ))}
              {more > 0 && (
                <div style={{ animationDelay: '0.28s' }}>
                  <Icon n="dots-three" size={22} className="on-paper" />
                  <span>and more</span>
                  <b>{money(more)}</b>
                </div>
              )}
            </div>
          )}
          {(sold.fuel > 0 || sold.repair > 0 || sold.towed) && (
            <div className="costs">
              {sold.fuel > 0 && (
                <span>
                  <Icon n="gas-pump" tone="rose" size={22} className="on-paper" />−{money(sold.fuel)}
                </span>
              )}
              {sold.repair > 0 && (
                <span>
                  <Icon n="wrench" size={22} className="on-paper" />−{money(sold.repair)}
                </span>
              )}
              {sold.towed && (
                <span>
                  <Icon n="anchor" size={22} className="on-paper" />
                  Winch −{money(sold.fee)}
                </span>
              )}
              {sold.towed && sold.lost > 0 && (
                <span>
                  <Icon n="trash" size={22} className="on-paper" />
                  Left down there {money(sold.lost)}
                </span>
              )}
            </div>
          )}
        </div>
      )}
      <ol>
        {rows.map((o, i) => {
          const can = o.price !== null && o.price <= sim.cash
          return (
            // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- the shop is played with the keys (digits, arrows, Enter), handled by the game loop; this is the pointer's way in
            <li
              key={o.key}
              className={`${i === shop.pick ? 'on' : ''} ${can ? 'can' : ''} ${o.price === null ? 'done' : ''}`}
              onPointerEnter={() => onPick(i)}
              onClick={() => onBuy(i)}
            >
              <kbd>{i + 1}</kbd>
              <Thing of={o.key} />
              <div>
                <b>{o.title}</b>
                <em>{o.now}</em>
              </div>
              <div className="cost">
                {o.price === null ? o.item ? 'Full' : <Icon n="check-circle" size={22} /> : money(o.price)}
                <u>
                  {Array.from({ length: o.steps }, (_, k) => (
                    <s key={k} className={k < o.level ? 'got' : ''} />
                  ))}
                </u>
              </div>
              {!can && o.price !== null && <q style={{ width: `${Math.min(100, (sim.cash / o.price) * 100)}%` }} />}
            </li>
          )
        })}
      </ol>
      <p>{shop.note || rows[shop.pick]!.note}</p>
      <footer>
        <span>
          <kbd>↓</kbd>choose
        </span>
        <span>
          <kbd>Enter</kbd>buy
        </span>
        <button type="button" onClick={onGo}>
          <kbd>←</kbd>
          <kbd>→</kbd>back to work
        </button>
      </footer>
    </div>
  )
}

/** Where the small live picture of the part goes: the scene draws into this hole. */
export const LIVE = { right: 16, top: 58, w: 190, h: 128 }
/** How far the machine is from the nearest part, in tiles, and which way it lies: the arrow shows when it is far. */
const toward = (sim: Sim, copy: number) => {
  const c = sim.world.copies[copy]!
  const gap = Math.max(c.y - sim.y, sim.y - c.y - c.slice.h, c.x - sim.x, sim.x - c.x - c.slice.w, 0)
  return { gap, angle: Math.atan2(c.y + c.slice.h / 2 - sim.y, c.x + c.slice.w / 2 - sim.x) }
}
export const Where = ({ sim }: { sim: Sim }) => {
  'use no memo' // reads the live game while drawing
  const { world } = sim
  const { copy } = world.whereIs(sim.x, sim.y)
  const done = sim.clean.includes(copy)
  const share = done ? 1 : world.share(copy)
  const { gap, angle } = toward(sim, copy)
  return (
    // On a phone the style sheet places and sizes it, for the way the phone is held.
    <div
      className={`where ${done ? 'done' : ''}`}
      style={TOUCH ? undefined : { right: LIVE.right, top: LIVE.top, width: LIVE.w }}
    >
      <i style={TOUCH ? undefined : { height: LIVE.h }}>
        <kbd>V</kbd>
      </i>
      <q>
        <s style={{ width: `${share * 100}%` }} />
        <small>{done ? 'Clean' : `${Math.floor(share * 100)}% clean`}</small>
        {gap > 6 && !done && <Icon n="arrow-right" size={22} className="way" style={{ rotate: `${angle}rad` }} />}
      </q>
    </div>
  )
}

/** Holding V: the whole part, with its name, which of the five are clean and where the machine is. */
export const Look = ({ sim, name }: { sim: Sim; name: string }) => {
  'use no memo' // reads the live game while drawing
  const { copy, text } = sim.world.whereIs(sim.x, sim.y)
  return (
    <div className="look">
      <b>{name}</b>
      <span>
        {sim.world.copies.map((_, i) => (
          <u
            key={i}
            className={`${sim.clean.includes(i) ? 'got' : ''} ${i === copy ? 'on' : ''}`}
            style={{ background: sim.clean.includes(i) ? LAYERS[i]!.color : undefined }}
          />
        ))}
      </span>
      <em>{text}</em>
    </div>
  )
}

const HOLD_SHOWN = 16
/** The gauges. Drawn ten times a second, except the fuel, which moves with every frame. */
export const Gauges = ({ hud, sim, mm }: { hud: HudState; sim: Sim; mm: number }) => {
  'use no memo' // reads the live game while drawing
  const fuel = useRef<HTMLElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const litres = useRef<HTMLElement>(null)
  const depth = useRef<HTMLElement>(null)
  const till = useRef<HTMLElement>(null)
  const shown = useRef(sim.cash)
  useEffect(() => {
    let id = 0
    const draw = () => {
      id = requestAnimationFrame(draw)
      const k = Math.max(0, sim.fuel / sim.tank)
      if (fuel.current) {
        fuel.current.style.transform = `scaleX(${k})`
        fuel.current.className = k < 0.2 ? 'low' : k < 0.45 ? 'half' : ''
      }
      // Enough for the way home and no more, or, when the way is not known, nearly empty.
      if (bar.current) {
        bar.current.dataset.alert = String(!sim.dead && (sim.warned || k < 0.12))
      }
      if (litres.current) {
        litres.current.textContent = sim.fuel.toFixed(1)
      }
      if (depth.current) {
        depth.current.textContent = `Z ${sim.y < 0.5 ? ' 0.00' : `−${((sim.y - 0.66 + 0.34) * mm).toFixed(2)}`}`
      }
      shown.current += (sim.cash - shown.current) * 0.16
      if (Math.abs(sim.cash - shown.current) < 1) {
        shown.current = sim.cash
      }
      if (till.current) {
        till.current.textContent = money(shown.current)
      }
    }
    draw()
    return () => cancelAnimationFrame(id)
  }, [sim, mm])
  const room = sim.room
  const goods = sim.hold.filter((c) => c < FIND)
  const odd = sim.hold.length - goods.length
  const cells = Math.min(room, HOLD_SHOWN)
  const hull = Math.max(0, sim.hull / sim.armour)
  const layer = LAYERS[layerAt(Math.max(0, sim.y))]!
  const full = goods.length >= room
  return (
    <>
      <div className="top pan">
        <div className="dro">
          <b ref={depth} />
          <small>{sim.y < 0.5 ? 'Top of stock' : layer.name}</small>
        </div>
        <b className="cash ink" style={{ opacity: hud.shop ? 0 : 1 }} ref={till} />
      </div>
      <div className="machine pan">
        <div className="fuel" ref={bar} data-alert="false">
          <Icon n="gas-pump" tone="gold" size={32} />
          <div>
            <i ref={fuel} />
            {Array.from({ length: 9 }, (_, i) => (
              <u key={i} style={{ left: `${(i + 1) * 10}%` }} />
            ))}
          </div>
          <span className="ink">
            <b ref={litres} />
            <small>L</small>
          </span>
        </div>
        <div className={`hull ${hull < 0.3 ? 'low' : hull > 0.97 ? 'full' : ''}`}>
          <Icon n="shield" tone="sky" size={22} />
          <div>
            <i style={{ width: `${hull * 100}%` }} />
          </div>
        </div>
        <div className={`hold ${full ? 'full' : ''}`}>
          <Icon n="package" tone="gold" size={22} />
          <div>
            {Array.from({ length: cells }, (_, i) => {
              const c = goods[Math.floor((i * room) / cells)] ?? 0
              return (
                <i key={i} style={c !== 0 ? { background: GOODS[c - 1]!.color, borderColor: '#fff8' } : undefined} />
              )
            })}
          </div>
          <b>
            {goods.length}/{room}
            {odd > 0 && <em>+{odd}</em>}
          </b>
        </div>
      </div>
      <div className="items">
        {ITEMS.map((i) =>
          sim.items[i.key] !== 0 ? (
            <div key={i.key} title={i.name} onPointerDown={TOUCH ? () => tap(i.code) : undefined}>
              <Thing of={i.key} />
              <kbd>{i.cap}</kbd>
              <b className="ink">{sim.items[i.key]}</b>
            </div>
          ) : null,
        )}
      </div>
    </>
  )
}

/** One line at the top: it comes in, stays, and goes out by itself. */
export const Toast = ({ notice }: { notice: Notice | null }) => {
  const [kept, setKept] = useState<Notice | null>(null)
  if (notice && notice !== kept) {
    setKept(notice)
  }
  useEffect(() => {
    if (notice || !kept) {
      return
    }
    const t = window.setTimeout(() => setKept(null), 200)
    return () => window.clearTimeout(t)
  }, [notice, kept])
  if (!kept) {
    return null
  }
  return (
    <div className={`notice ${kept.tone} ${notice ? '' : 'out'}`} key={kept.id}>
      {kept.text}
    </div>
  )
}

/** One action, once, just above the bottom edge. */
export const Tip = ({ id }: { id: string | null }) => {
  const tip = id ? TIPS[id] : null
  if (!tip) {
    return null
  }
  return (
    <div className="hint" key={id}>
      {tip.keys.map((k) => (
        <kbd key={k}>{k}</kbd>
      ))}
      {tip.text}
    </div>
  )
}

/** A name over a place in the metal. It follows the world, not the screen. */
const Label = ({ hud, tag }: { hud: HudState; tag: Tag }) => {
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let id = 0
    const move = () => {
      id = requestAnimationFrame(move)
      const t = hud.tag
      if (el.current && t) {
        el.current.style.transform = `translate(${t.sx}px, ${t.sy}px) translate(-50%, -100%)`
      }
    }
    move()
    return () => cancelAnimationFrame(id)
  }, [hud])
  return (
    <div className="tag" ref={el} key={`t${tag.id}`}>
      <b>{tag.name}</b>
      <small>{tag.fact}</small>
    </div>
  )
}

export const Overlay = ({ hud }: { hud: HudState }) => {
  'use no memo' // reads the live game while drawing
  return (
    <>
      {hud.radio && (
        <div
          className={`radio ${hud.radio.who === '???' ? 'odd' : hud.radio.who.toLowerCase()}`}
          key={`r${hud.radio.id}`}
        >
          {hud.radio.who === '???' ? (
            <Icon n="broadcast" tone="violet" move="flash" size={40} always />
          ) : (
            <Thing of={hud.radio.who} />
          )}
          <span>
            <b>{hud.radio.who}</b>
            {hud.radio.text}
          </span>
        </div>
      )}
      {hud.tag && !hud.away && !hud.shop && <Label hud={hud} tag={hud.tag} />}
      {hud.pops.map((p) => (
        <span key={p.id} className={`pop ink ${p.big ? 'big' : ''}`} style={{ left: p.x, top: p.y, color: p.color }}>
          {p.text}
          {p.n > 1 ? ` ×${p.n}` : ''}
        </span>
      ))}
      {hud.giving > 0 && (
        <div className="giving">
          <span>Calling Ron</span>
          <i>
            <u style={{ width: `${hud.giving * 100}%` }} />
          </i>
        </div>
      )}
    </>
  )
}
