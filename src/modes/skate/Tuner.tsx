// The side panel with a slider for every knob in the tune, shown while you skate.

import { useState, useSyncExternalStore } from 'react'
import { GROUPS, type Group, inUse, KNOBS, type KnobName } from './tune'
import {
  changed,
  dropMine,
  keepMine,
  pickPreset,
  presets,
  resetKnob,
  resetTune,
  setKnob,
  tuneJson,
  tuning,
  watchTuning,
} from './tuning'

const show = (x: number, step: number) => x.toFixed(step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3)
/** About two hundred stops on a slider, on round numbers. */
const stepOf = ({ min, max, unit }: { min: number; max: number; unit: string }) =>
  unit === 'on/off' || unit === 'count' ? 1 : 10 ** Math.floor(Math.log10((max - min) / 60))
/** Keys belong to the skater again as soon as the mouse is done. */
const release = (e: { currentTarget: HTMLElement }) => e.currentTarget.blur()
const words = (name: string) => name.replace(/([A-Z])/g, ' $1').toLowerCase()

/** Every knob there is, at the side of the screen, while you skate. */
export const Tuner = ({ close }: { close: () => void }) => {
  const now = useSyncExternalStore(watchTuning, tuning)
  const [group, setGroup] = useState<Group>(
    () => GROUPS.find((g) => g === sessionStorage.getItem('skate-tune-tab')) ?? 'speed',
  )
  const [copied, setCopied] = useState(false)
  const moved = new Set(changed())
  const names = inUse(now.tune)
  const row = (name: KnobName) => {
    const knob = KNOBS[name]
    const value = now.tune[name]
    const step = stepOf(knob)
    return (
      <label key={name} title={knob.note} data-moved={moved.has(name)}>
        <span>{words(name)}</span>
        <b onDoubleClick={() => resetKnob(name)} title="Double-click to put it back">
          {knob.unit === 'on/off' ? (value !== 0 ? 'on' : 'off') : show(value, step)}{' '}
          <i>{knob.unit === 'on/off' || knob.unit === 'count' ? '' : knob.unit === 'slope' ? 'deg' : knob.unit}</i>
        </b>
        <input
          type="range"
          min={knob.min}
          max={knob.max}
          step={step}
          value={value}
          onChange={(e) => setKnob(name, +e.target.value)}
          onPointerUp={release}
        />
      </label>
    )
  }
  return (
    <aside className="sk-tune sk-plain">
      <header>
        <select value={now.from} onChange={(e) => pickPreset(e.target.value)} onInput={release} aria-label="Preset">
          {Object.keys(presets()).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <button type="button" onClick={resetTune} disabled={moved.size === 0}>
          Reset{moved.size !== 0 ? ` ${moved.size}` : ''}
        </button>
        <button type="button" onClick={keepMine} disabled={moved.size === 0}>
          Keep
        </button>
        {now.from in now.mine && (
          <button type="button" onClick={() => dropMine(now.from)}>
            Drop
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(tuneJson()).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 1200)
            })
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
        <button type="button" onClick={close} aria-label="Close">
          ×
        </button>
      </header>
      <nav>
        {GROUPS.map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={g === group}
            data-moved={names.some((n) => KNOBS[n].group === g && moved.has(n))}
            onClick={(e) => {
              release(e)
              setGroup(g)
              sessionStorage.setItem('skate-tune-tab', g)
            }}
          >
            {g}
          </button>
        ))}
      </nav>
      <div className="rows">{names.filter((n) => KNOBS[n].group === group).map(row)}</div>
    </aside>
  )
}
