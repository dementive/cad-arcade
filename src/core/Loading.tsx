import { useEffect } from 'react'
import { doing } from './trace'
// The loading screen shown while a game gets ready, and a helper that lets the page draw between heavy steps.
import { Icon, type IconName, type Move } from './icons'

/** What you see while a game gets ready. It moves by CSS alone, so it keeps moving while the page is busy. */
export const Loading = ({
  title,
  icon,
  move,
  color = '#38bdf8',
  line,
  done,
}: {
  title: string
  icon?: IconName | undefined
  move?: Move | undefined
  color?: `#${string}`
  line?: string | undefined
  done?: number | undefined
}) => {
  useEffect(() => {
    doing(`${title}, ${done === undefined ? 'loading' : `${Math.min(99, Math.round(done * 100))}% loaded`}`)
  }, [title, done])
  useEffect(() => () => doing(`${title}, just opened or playing`), [title])
  return (
    <div className="getting" style={{ '--c': color }} role="status">
      {icon !== undefined && (
        <div className="tile">
          <Icon n={icon} move={move} tone={color} size={92} always />
        </div>
      )}
      <b>{title}</b>
      <i data-known={done !== undefined}>
        <u style={done === undefined ? undefined : { transform: `scaleX(${Math.max(0.03, Math.min(1, done))})` }} />
      </i>
      <small>{line ?? 'Loading…'}</small>
    </div>
  )
}

/** Lets the page draw and answer before the next piece of heavy work. Put one between steps of 50 ms or less. */
export const breathe = () => new Promise<void>((go) => requestAnimationFrame(() => setTimeout(go)))
