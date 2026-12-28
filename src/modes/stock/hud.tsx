// The overlay of Bar Stock: gauges, pop-ups, the shop and the state the game loop shares with them.
import { useEffect, useReducer, useRef } from 'react'
import { Icon } from '../../core/icons'
import { useThumbs } from '../../core/thumbs'
import { FINDS } from './finds'
import { GOODS, ITEMS, type ItemKey, LAYERS, layerAt, type Levels, UPGRADES, type UpKey } from './rules'
import { type Picture, PICTURES } from './pictures'
import type { Sim } from './sim'
import { FIND } from './world'
import type { Who } from './words'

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
  radio: Said | null = null
  sign: { id: number; name: string; note: string } | null = null
  banner: { id: number; text: string; sub: string; tone: 'red' | 'gold'; until: number } | null = null
  pops: Array<Pop> = []
  shop: { pick: number; sold: Sold | null; note: string } | null = null
  hint: { keys: Array<string>; text: string } | null = null
  /** Share of the time R has to be held. */
  giving = 0
  paused = false
  end = false
  /** No gauges while people are talking. */
  quiet = false
  /** Stepped back to look at the whole part. */
  away = false
  redUntil = 0
  id = 1
  private listeners = new Set<() => void>()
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
const nameOf = (code: number) => (code >= FIND ? FINDS[code - FIND].name : GOODS[code - 1].name)
const Thing = ({ of }: { of: Picture }) => <img className="thing" src={useThumbs('stock', PICTURES)[of]} alt="" />

/** A line of the price list: six upgrades and three things to put in a pocket. */
export interface Offer {
  key: UpKey | ItemKey
  title: string
  now: string
  note: string
  price: number | null
  level: number
  steps: number
  item: boolean
}
export const offers = (levels: Levels, items: Record<ItemKey, number>): Array<Offer> => [
  ...UPGRADES.map((u) => {
    const next = u.steps[levels[u.key] + 1]
    return {
      key: u.key,
      title: u.name,
      now: next?.name ?? u.steps[levels[u.key]].name,
      note: next?.note ?? 'As good as it gets.',
      price: next?.price ?? null,
      level: levels[u.key],
      steps: u.steps.length - 1,
      item: false,
    }
  }),
  ...ITEMS.map((i) => ({
    key: i.key,
    title: i.name,
    now: i.note,
    note: `Press ${i.cap} to use it.`,
    price: items[i.key] >= i.most ? null : i.price(levels),
    level: items[i.key],
    steps: i.most,
    item: true,
  })),
]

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
  const { shop } = hud
  if (!shop) return null
  const { sold } = shop
  const rows = offers(sim.levels, sim.items)
  return (
    <div className="shop">
      {sold && (
        <div className="slip" data-many={sold.rows.length > 3} key={`${sold.cash}/${sold.fee}/${sim.stats.trips}`}>
          {sold.rows
            .slice(-6)
            .reverse()
            .map((r, i) => (
              <div key={r.code} style={{ animationDelay: `${i * 0.07}s` }}>
                {r.code >= FIND ? (
                  <Icon n="gift" tone="#ff9ad8" size={24} className="on-paper" />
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
          {sold.rows.length > 6 && (
            <div>
              <Icon n="dots-three" size={24} className="on-paper" />
              and more<b>{money(sold.rows.slice(0, -6).reduce((a, r) => a + r.cash, 0))}</b>
            </div>
          )}
          {sold.fuel > 0 && (
            <div className="cost">
              <Icon n="gas-pump" tone="rose" size={24} className="on-paper" />
              Fuel<b>−{money(sold.fuel)}</b>
            </div>
          )}
          {sold.repair > 0 && (
            <div className="cost">
              <Icon n="wrench" size={24} className="on-paper" />
              Dents<b>−{money(sold.repair)}</b>
            </div>
          )}
          {sold.towed && (
            <div className="cost">
              <Icon n="anchor" size={24} className="on-paper" />
              Ron and a winch<b>−{money(sold.fee)}</b>
            </div>
          )}
          {sold.towed && sold.lost > 0 && (
            <div className="cost">
              <Icon n="trash" size={24} className="on-paper" />
              Left down there<b>{money(sold.lost)}</b>
            </div>
          )}
        </div>
      )}
      <div className="till">
        <small>
          <Icon n="cash-register" tone="gold" size={28} />
          Till
        </small>
        <b className="ink">{money(sim.cash)}</b>
      </div>
      <ol>
        {rows.map((o, i) => {
          const can = o.price !== null && o.price <= sim.cash
          return (
            <li
              key={o.key}
              className={`${i === shop.pick ? 'on' : ''} ${can ? 'can' : ''} ${o.price === null ? 'done' : ''} ${i === 6 ? 'gap' : ''}`}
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
                {o.price === null ? o.item ? 'Full' : <Icon n="check-circle" size={24} /> : money(o.price)}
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
      <p>{shop.note || rows[shop.pick].note}</p>
      <footer>
        <span>
          <kbd>↓</kbd>choose
        </span>
        <span>
          <kbd>Enter</kbd>buy
        </span>
        <button onClick={onGo}>
          <kbd>←</kbd>
          <kbd>→</kbd>back to work
        </button>
      </footer>
    </div>
  )
}

/** Where the small live picture of the part goes: the scene draws into this hole. */
export const LIVE = { right: 22, top: 62, w: 246, h: 168 }
export const Where = ({ sim, name }: { sim: Sim; name: string }) => {
  const { world } = sim
  const { copy, text } = world.whereIs(sim.x, sim.y)
  const done = sim.clean.includes(copy)
  const share = done ? 1 : world.share(copy)
  return (
    <div className={`where ${done ? 'done' : ''}`} style={{ right: LIVE.right, top: LIVE.top, width: LIVE.w }}>
      <i style={{ height: LIVE.h }}>
        <kbd>V</kbd>
      </i>
      <div>
        <b>{name}</b>
        <span>
          {world.copies.map((_, i) => (
            <u
              key={i}
              className={`${sim.clean.includes(i) ? 'got' : ''} ${i === copy ? 'on' : ''}`}
              style={{ background: sim.clean.includes(i) ? LAYERS[i].color : undefined }}
            />
          ))}
        </span>
      </div>
      <em>{text}</em>
      <q>
        <s style={{ width: `${share * 100}%` }} />
        <small>{done ? 'Clean' : `${Math.floor(share * 100)}% clean`}</small>
      </q>
    </div>
  )
}

const HOLD_SHOWN = 31
/** The gauges. Drawn ten times a second, except the fuel, which moves with every frame. */
export const Gauges = ({ hud, sim, mm }: { hud: HudState; sim: Sim; mm: number }) => {
  const fuel = useRef<HTMLElement>(null)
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
      if (litres.current) litres.current.textContent = sim.fuel.toFixed(1)
      if (depth.current)
        depth.current.textContent = `Z ${sim.y < 0.5 ? ' 0.00' : `−${((sim.y - 0.66 + 0.34) * mm).toFixed(2)}`}`
      shown.current += (sim.cash - shown.current) * 0.16
      if (Math.abs(sim.cash - shown.current) < 1) shown.current = sim.cash
      if (till.current) till.current.textContent = money(shown.current)
    }
    draw()
    return () => cancelAnimationFrame(id)
  }, [sim, mm])
  const room = sim.room
  const goods = sim.hold.filter((c) => c < FIND)
  const odd = sim.hold.length - goods.length
  const cells = Math.min(room, HOLD_SHOWN)
  const hull = Math.max(0, sim.hull / sim.armour)
  const layer = LAYERS[layerAt(Math.max(0, sim.y))]
  return (
    <>
      <div className="dro">
        <b ref={depth as never} />
        <small>{sim.y < 0.5 ? 'Top of stock' : layer.name}</small>
      </div>
      <b className="cash ink" style={{ opacity: hud.shop ? 0 : 1 }} ref={till as never} />
      <div className={`fuel ${performance.now() < hud.redUntil ? 'shout' : ''}`}>
        <Icon n="gas-pump" tone="gold" size={44} />
        <div>
          <i ref={fuel as never} />
          {Array.from({ length: 9 }, (_, i) => (
            <u key={i} style={{ left: `${(i + 1) * 10}%` }} />
          ))}
        </div>
        <span className="ink">
          <b ref={litres as never} />
          <small>L</small>
        </span>
      </div>
      <div className="left">
        <div className={`hull ${hull < 0.3 ? 'low' : ''}`}>
          <small>
            <Icon n="shield" tone="sky" size={22} />
            Hull
          </small>
          <div>
            <i style={{ width: `${hull * 100}%` }} />
          </div>
        </div>
        <div className={`hold ${goods.length >= room ? 'full' : ''}`}>
          <small>
            <Icon n="package" tone="gold" size={22} />
            {goods.length >= room ? 'Hold full' : `Hold ${goods.length}/${room}`}
            {odd ? <em> +{odd} in the door</em> : null}
          </small>
          <div>
            {Array.from({ length: cells }, (_, i) => {
              const c = goods[Math.floor((i * room) / cells)]
              return <i key={i} style={c ? { background: GOODS[c - 1].color, borderColor: '#fff8' } : undefined} />
            })}
          </div>
        </div>
      </div>
      <div className="items">
        {ITEMS.map((i) =>
          sim.items[i.key] ? (
            <div key={i.key}>
              <Thing of={i.key} />
              <kbd>{i.cap}</kbd>
              <b className="ink">{sim.items[i.key]}</b>
              <small>{i.name}</small>
            </div>
          ) : null,
        )}
      </div>
    </>
  )
}

export const Overlay = ({ hud }: { hud: HudState }) => (
  <>
    {hud.radio && (
      <div
        className={`radio ${hud.radio.who === '???' ? 'odd' : hud.radio.who.toLowerCase()}`}
        key={`r${hud.radio.id}`}
      >
        {hud.radio.who === '???' ? (
          <Icon n="broadcast" tone="violet" move="flash" size={48} always />
        ) : (
          <Thing of={hud.radio.who} />
        )}
        <span>
          <b>{hud.radio.who}</b>
          {hud.radio.text}
        </span>
      </div>
    )}
    {hud.sign && !hud.away && (
      <div className="sign" key={`s${hud.sign.id}`}>
        <b>{hud.sign.name}</b>
        <small>{hud.sign.note}</small>
      </div>
    )}
    {hud.banner && (
      <div className={`banner ${hud.banner.tone}`} key={`b${hud.banner.id}`}>
        <span className="ink">{hud.banner.text}</span>
        <small>{hud.banner.sub}</small>
      </div>
    )}
    {hud.pops.map((p) => (
      <span key={p.id} className={`pop ink ${p.big ? 'big' : ''}`} style={{ left: p.x, top: p.y, color: p.color }}>
        {p.text}
        {p.n > 1 ? ` ×${p.n}` : ''}
      </span>
    ))}
    {hud.giving > 0 && (
      <div className="giving">
        <span className="ink">Calling Ron…</span>
        <i>
          <u style={{ width: `${hud.giving * 100}%` }} />
        </i>
      </div>
    )}
  </>
)
