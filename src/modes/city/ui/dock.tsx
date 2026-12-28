/*
 * The frame of the city and of everything one can do in it: what to do on top in the middle, one dock at the bottom, and what a button of the dock opens right above it.
 * Nothing else is on the edges for good. Measures and colors are in city.css.
 */
import type { CSSProperties, FC, MouseEvent, ReactNode } from 'react'
/** A press takes no keys away from a game: Space stays the handbrake. */
const still = (e: MouseEvent) => {
  if (!(e.target instanceof HTMLInputElement)) e.preventDefault()
}
export const Dock: FC<{ children: ReactNode; label?: string }> = ({ children, label }) => (
  <div className="dock" role="toolbar" aria-label={label} onMouseDown={still}>
    {children}
  </div>
)
export const Gap: FC = () => <i className="dock-gap" />
/** A button of the dock: a picture with a word under it. `badge` sits on its shoulder. */
export const DockButton: FC<{
  icon: ReactNode
  label: ReactNode
  on?: boolean
  open?: boolean
  badge?: ReactNode
  hot?: string
  title?: string
  disabled?: boolean
  onClick: () => void
}> = ({ icon, label, on, open, badge, hot, title, disabled, onClick }) => (
  <button className="dock-b" data-on={!!on} aria-expanded={open} title={title} disabled={disabled} onClick={onClick}>
    {icon}
    <b>{label}</b>
    {badge !== undefined && <i>{badge}</i>}
    {hot && <kbd>{hot}</kbd>}
  </button>
)
export const Tray: FC<{ children: ReactNode; title?: ReactNode; wide?: number; name: string }> = ({
  children,
  title,
  wide,
  name,
}) => (
  <section className="tray" key={name} aria-label={name} onMouseDown={still}>
    {title && <header>{title}</header>}
    <div className={wide ? 'tiles rows' : 'tiles'} style={wide ? ({ '--wide': wide } as CSSProperties) : undefined}>
      {children}
    </div>
  </section>
)
export const Tile: FC<{
  icon: ReactNode
  label: ReactNode
  note?: ReactNode
  on?: boolean
  now?: boolean
  title?: string
  onClick?: () => void
}> = ({ icon, label, note, on, now, title, onClick }) => (
  <button
    className="tile"
    data-on={!!on}
    data-now={now || undefined}
    aria-pressed={!!on}
    title={title}
    onClick={onClick}
  >
    {icon}
    <b>{label}</b>
    {note !== undefined && <i>{note}</i>}
  </button>
)
/** One of a few, side by side. */
export const Choice = <T extends string | number>({
  of,
  now,
  pick,
  label,
}: {
  of: Array<[T, string]>
  now: T | null
  pick: (v: T) => void
  label: string
}) => (
  <div className="choice" role="group" aria-label={label}>
    {of.map(([v, name]) => (
      <button key={v} data-on={now === v} aria-pressed={now === v} onClick={() => pick(v)}>
        {name}
      </button>
    ))}
  </div>
)
