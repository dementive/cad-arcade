// The shared audio output with a mute switch, and two small sound makers: a sliding beep and filtered noise.
import { must } from './must'
let context: AudioContext | null = null
let master: GainNode | null = null
let muted = localStorage.getItem('muted') === '1'

/** The shared audio output, made on first use. Connect everything to `out`, so mute works. */
export const audio = () => {
  if (!context) {
    context = new AudioContext()
    master = context.createGain()
    master.gain.value = muted ? 0 : 0.5
    master.connect(context.destination)
  }
  if (context.state === 'suspended') {
    void context.resume()
  }
  return { ctx: context, out: must(master, 'master') }
}

// A phone only lets a page be heard after a finger was lifted, and takes the sound away while something else has it.
for (const lifted of ['touchend', 'click']) {
  window.addEventListener(
    lifted,
    () => {
      if (context && context.state !== 'running') {
        void context.resume()
      }
    },
    true,
  )
}

export const isMuted = () => muted
export const setMuted = (next: boolean) => {
  muted = next
  localStorage.setItem('muted', next ? '1' : '0')
  if (master) {
    master.gain.value = next ? 0 : 0.5
  }
}

/** A beep that slides from `from` to `to` Hz. */
export const blip = (from: number, to = from, seconds = 0.12, type: OscillatorType = 'square', volume = 0.2) => {
  const { ctx, out } = audio()
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(from, ctx.currentTime)
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), ctx.currentTime + seconds)
  gain.gain.setValueAtTime(volume, ctx.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds)
  osc.connect(gain).connect(out)
  osc.start()
  osc.stop(ctx.currentTime + seconds)
}

/** `seconds` of white noise in a one-channel buffer. */
export const noiseBuffer = (ctx: AudioContext, seconds: number) => {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) {
    data[i] = Math.random() * 2 - 1
  }
  return buffer
}

/** Looping white noise through a filter; set `gain`/`filter` live, call `stop` when done. */
export const noise = (frequency = 800, type: BiquadFilterType = 'bandpass') => {
  const { ctx, out } = audio()
  const source = ctx.createBufferSource()
  source.buffer = noiseBuffer(ctx, 2)
  source.loop = true
  const filter = ctx.createBiquadFilter()
  filter.type = type
  filter.frequency.value = frequency
  const gain = ctx.createGain()
  gain.gain.value = 0
  source.connect(filter).connect(gain).connect(out)
  source.start()
  return { gain: gain.gain, filter: filter.frequency, stop: () => source.stop() }
}
