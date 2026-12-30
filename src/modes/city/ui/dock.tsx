/*
 * The frame of the city and of everything one can do in it: what to do on top in the middle, one dock at the bottom, and what a button of the dock opens right above it.
 * Nothing else is on the edges for good. Measures and colors are in city.css.
 */
import type { FC, MouseEvent, ReactNode } from 'react'
/** A press takes no keys away from a game: Space stays the handbrake. */
const still = (e: MouseEvent) => {
  if (!(e.target instanceof HTMLInputElement)) {
    e.preventDefault()
  }
}
export const Dock: FC<{ children: ReactNode; label?: string | undefined }> = ({ children, label }) => (
  <div className="dock" role="toolbar" aria-label={label} tabIndex={-1} onMouseDown={still}>
    {children}
  </div>
)
export const Gap: FC = () => <i className="dock-gap" />
/** A button of the dock: a picture with a word under it. `badge` sits on its shoulder. */
export const DockButton: FC<{
  icon: ReactNode
  label: ReactNode
  on?: boolean | undefined
  open?: boolean | undefined
  badge?: ReactNode | undefined
  hot?: string | undefined
  title?: string | undefined
  disabled?: boolean | undefined
  onClick: () => void
}> = ({ icon, label, on, open, badge, hot, title, disabled, onClick }) => (
  <button
    type="button"
    className="dock-b"
    data-on={!!on}
    aria-expanded={open}
    title={title}
    disabled={disabled}
    onClick={onClick}
  >
    {icon}
    <b>{label}</b>
    {badge !== undefined && <i>{badge}</i>}
    {hot && <kbd>{hot}</kbd>}
  </button>
)
export const Tray: FC<{
  children: ReactNode
  title?: ReactNode | undefined
  wide?: number | undefined
  name: string
}> = ({ children, title, wide, name }) => (
  // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the press only keeps the focus where it is, so a game keeps its keys; there is nothing to operate
  <section className="tray" key={name} aria-label={name} onMouseDown={still}>
    {title !== undefined && title !== null && title !== false && title !== '' && <header>{title}</header>}
    <div
      className={(wide ?? 0) !== 0 ? 'tiles rows' : 'tiles'}
      style={(wide ?? 0) !== 0 ? { '--wide': wide } : undefined}
    >
      {children}
    </div>
  </section>
)
export const Tile: FC<{
  icon: ReactNode
  label: ReactNode
  note?: ReactNode | undefined
  on?: boolean | undefined
  now?: boolean | undefined
  title?: string | undefined
  onClick?: (() => void) | undefined
}> = ({ icon, label, note, on, now, title, onClick }) => (
  <button
    type="button"
    className="tile"
    data-on={!!on}
    data-now={now === true ? true : undefined}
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
      <button type="button" key={v} data-on={now === v} aria-pressed={now === v} onClick={() => pick(v)}>
        {name}
      </button>
    ))}
  </div>
)
