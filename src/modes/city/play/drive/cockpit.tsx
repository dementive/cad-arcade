import { must } from '../../../../core/must'
import { type FC, useEffect, useRef } from 'react'
import { Icon } from '../../../../core/icons'
import type { Drive } from './drive'
import { M } from './eye'

/** What a driver looks at: how fast, how much rapid is left, what the last trick was worth. Read straight from the drive, a few times a second. */
export const Cockpit: FC<{ drive: Drive; best?: number; quiet?: boolean }> = ({ drive, best, quiet }) => {
  const el = useRef<HTMLDivElement>(null)
  const top = best ?? 0
  const high = useRef(top)
  useEffect(() => {
    high.current = top
  }, [top])
  useEffect(() => {
    let id = 0
    /** The words of tricks, until they fade. */
    const shown: Array<{ p: HTMLElement; until: number }> = []
    let n = -1
    const q = (s: string) => el.current?.querySelector<HTMLElement>(s)
    const tick = () => {
      id = requestAnimationFrame(tick)
      const now = performance.now()
      while (shown[0] !== undefined && shown[0].until <= now) {
        shown.shift()?.p.remove()
      }
      const r = drive.rig
      if (!r || !el.current) {
        return
      }
      const v = r.speed
      must(q('.v')).textContent = `F${Math.round((v / M) * 60)}`
      must(q('.fuel i')).style.transform = `scaleX(${drive.fuel.toFixed(3)})`
      must(q('.arc')).style.setProperty('--v', String(Math.min(1, v / (r.spec.top * 1.35))))
      const c = drive.chain
      const e = must(q('.chain'))
      e.style.opacity = c.pts !== 0 ? '1' : '0'
      if (c.pts !== 0) {
        must(q('.chain b')).textContent = String(c.pts)
        must(q('.chain span')).textContent = `× ${c.mult}`
        must(q('.chain i')).style.transform = `scaleX(${Math.max(0, Math.min(1, c.t / 2.4)).toFixed(3)})`
      }
      const s = q('.score')
      if (s) {
        s.textContent = drive.score.toLocaleString('en')
        must(s.parentElement, 'parentElement').style.opacity = drive.score !== 0 || high.current !== 0 ? '1' : '0'
      }
      const last = drive.pops[drive.pops.length - 1]
      if (last && last.n !== n) {
        n = last.n
        const p = document.createElement('div')
        p.className = last.pts < 0 ? 'bad' : ''
        p.textContent = last.pts < 0 ? last.text : `${last.text}  +${last.pts}`
        must(q('.tricks')).append(p)
        shown.push({ p, until: now + 1500 })
      }
      const z = must(q('.chase'))
      const f = drive.after
      z.style.display = f ? '' : 'none'
      if (f) {
        z.dataset.bad = String(f.got > 0.02)
        must(q('.chase b')).textContent = f.got > 0.02 ? 'Go!' : f.lost > 0.02 ? 'Losing them' : 'Lose them'
        must(q('.chase .far')).textContent = `${Math.round(f.far / M)} m`
        must(q('.chase i')).style.transform = `scaleX(${(f.got > 0.02 ? f.got : f.lost).toFixed(3)})`
      }
      const u = drive.run
      const k = must(q('.run'))
      k.style.display = u && !u.over ? '' : 'none'
      if (u && !u.over) {
        must(q('.run b')).textContent = `${u.i} of ${u.stops.length}`
        k.dataset.lap = String(u.what === 'lap')
        must(q('.run .far')).textContent =
          u.what === 'lap' ? `${u.t.toFixed(1)} s` : `${Math.max(0, u.far / M).toFixed(0)} m`
        must(q('.run i')).style.transform = `scaleX(${Math.max(0, 1 - u.t / (u.par * 1.6)).toFixed(3)})`
        k.dataset.late = String(u.t > u.par)
      }
    }
    tick()
    return () => cancelAnimationFrame(id)
  }, [drive])
  return (
    <div className="drive-cockpit" ref={el} data-quiet={quiet}>
      <div className="dial">
        <div className="arc" />
        <b className="v" />
        <small>m/min</small>
        <div className="fuel" title="Rapid: slides and jumps fill it, Shift burns it">
          <i />
        </div>
      </div>
      {!quiet && (
        <div className="points">
          <Icon n="trophy" size={24} />
          <b className="score">0</b>
          {top !== 0 ? <small>best {top.toLocaleString('en')}</small> : null}
        </div>
      )}
      <div className="chain">
        <b />
        <span />
        <div>
          <i />
        </div>
      </div>
      <div className="tricks" />
      <div className="jobs">
        <div className="status run">
          <Icon n="package" tone="gold" size={24} always className="parcel" />
          <Icon n="flag-checkered" tone="sky" size={24} always className="lap" />
          <b />
          <span className="far" />
          <div>
            <i />
          </div>
        </div>
        <div className="status chase" style={{ display: 'none' }}>
          <Icon n="siren" tone="rose" size={24} always />
          <b />
          <span className="far" />
          <div>
            <i />
          </div>
        </div>
      </div>
    </div>
  )
}
