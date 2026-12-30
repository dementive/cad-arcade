/*
 * Horns, bells and beasts, from recordings (public/sounds, see LICENSES.md there). Each is fetched when it is first wanted. Measured from the recordings, the numbers below give:
 * for what can be held, where its middle begins and ends and where its end begins (0: it only fades); for the rest, the pieces in it.
 */
import { must } from '../../../core/must'
import { type Camera, Vector3 } from 'three'
import { asset } from '../../../core/asset'
import { audio } from '../../../core/sound'
const HELD = {
  car: [0.23, 0.75172, 0.75572],
  small: [0.247, 0.83294, 0.83694],
  sport: [0.209, 0.82447, 0.82847],
  taxi: [0.257, 0.83575, 0.83975],
  bus: [0.304, 1.02634, 1.03034],
  single: [0.22, 0.76906, 0.77306],
  truck: [0.293, 1.333, 1.337],
  boat: [0.7, 2.26669, 2.27069],
  train: [0.378, 1.76666, 1.77066],
  hilo: [0.03, 1.03, 0],
  tune: [0.03, 7.47, 0],
} as const
const PIECES = {
  bell: [[0, 1.42]],
  bark: [
    [0, 0.47],
    [0.485, 0.965],
    [0.98, 1.51],
  ],
  gasp: [
    [0, 0.42],
    [0.435, 0.835],
    [0.85, 1.3],
    [1.315, 1.715],
    [1.73, 2.13],
    [2.145, 2.545],
  ],
  bronze: [[0, 2.7]],
  moo: [[0, 1.7]],
} as const
type Hold = keyof typeof HELD
type Piece = keyof typeof PIECES
export interface Spot {
  x: number
  y: number
  z: number
}

const buffers = new Map<string, Promise<AudioBuffer>>()
export const load = (name: Hold | Piece) => {
  let b = buffers.get(name)
  if (!b) {
    b = fetch(asset(`sounds/${name}.flac`))
      .then((r) => r.arrayBuffer())
      .then((a) => audio().ctx.decodeAudioData(a))
    // Another time, perhaps.
    b.catch(() => buffers.delete(name))
    buffers.set(name, b)
  }
  return b
}

const ear = { on: false, p: new Vector3(), right: new Vector3() }
/** Where one listens from, once a frame. */
export const hear = (c: Camera) => {
  ear.on = true
  ear.p.setFromMatrixPosition(c.matrixWorld)
  ear.right.setFromMatrixColumn(c.matrixWorld, 0).normalize()
}

/** The street: a short, dull echo everybody shares. */
let street: ConvolverNode | null = null
const echo = () => {
  if (street) {
    return street
  }
  const { ctx, out } = audio()
  const n = Math.round(ctx.sampleRate * 0.9)
  const b = ctx.createBuffer(2, n, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c)
    let y = 0
    for (let i = 0; i < n; i++) {
      const t = i / ctx.sampleRate
      y += (Math.random() * 2 - 1 - y) * (0.5 - 0.35 * Math.min(1, t / 0.4))
      d[i] = t < 0.012 ? 0 : y * Math.exp(-t / 0.17)
    }
  }
  street = ctx.createConvolver()
  street.buffer = b
  street.connect(out)
  return street
}
/** From somewhere to the ears: quieter, duller and more echo the farther away. */
const place = (vol: number) => {
  const { ctx, out } = audio()
  const g = ctx.createGain()
  const air = ctx.createBiquadFilter()
  const pan = ctx.createStereoPanner()
  const wet = ctx.createGain()
  air.type = 'lowpass'
  air.Q.value = 0.5
  g.gain.value = 0
  g.connect(air).connect(pan).connect(out)
  pan.connect(wet).connect(echo())
  const put = (at?: Spot, soon = 0) => {
    const d = at && ear.on ? Math.hypot(at.x - ear.p.x, at.y - ear.p.y, at.z - ear.p.z) : 0
    const side =
      d > 0.01
        ? ((must(at, 'at').x - ear.p.x) * ear.right.x +
            (must(at, 'at').y - ear.p.y) * ear.right.y +
            (must(at, 'at').z - ear.p.z) * ear.right.z) /
          Math.max(1.5, d)
        : 0
    const t = ctx.currentTime
    const to = (p: AudioParam, v: number) => {
      if (soon !== 0) {
        p.setTargetAtTime(v, t, soon)
      } else {
        p.setValueAtTime(v, t)
      }
    }
    to(air.frequency, Math.max(1100, 15000 / (1 + (d / 7) ** 2)))
    to(pan.pan, Math.max(-0.8, Math.min(0.8, side * 0.85)))
    to(wet.gain, 0.1 + Math.min(0.3, d * 0.014))
    return vol / (1 + (d / 6.5) ** 2)
  }
  return {
    ctx,
    g,
    put,
    end: () => {
      g.disconnect()
      air.disconnect()
      pan.disconnect()
      wet.disconnect()
    },
  }
}

let busy = 0
/** One piece of a recording, once. */
export const once = async (
  name: Piece,
  {
    vol = 0.4,
    rate = 1,
    at,
    i,
    late = 0,
  }: {
    vol?: number | undefined
    rate?: number | undefined
    at?: Spot | undefined
    i?: number | undefined
    late?: number | undefined
  } = {},
) => {
  const from = at && { x: at.x, y: at.y, z: at.z }
  const was = performance.now()
  const b = await load(name)
  if (performance.now() - was > 500 || busy > 7) {
    return
  }
  busy++
  const { ctx, g, put, end } = place(vol)
  const list = PIECES[name]
  const [a, z] = list[i ?? Math.floor(Math.random() * list.length)]!
  const s = ctx.createBufferSource()
  s.buffer = b
  s.playbackRate.value = rate
  g.gain.value = put(from)
  s.connect(g)
  s.start(ctx.currentTime + late, a, z - a)
  s.onended = () => {
    busy--
    end()
  }
}

interface Long {
  vol?: number | undefined
  rate?: number | undefined
  at?: Spot | undefined
  /** Not shorter than this, in seconds. */ least?: number | undefined
  /** A siren that has to be wound up: the pitch it starts from. */ wind?: number | undefined
}
/** Something that sounds until it is told to stop, or until nobody has said `keep` for half a second (a paused game is a quiet one). */
export class Tone {
  over = false
  private s: AudioBufferSourceNode | null = null
  private body: GainNode | null = null
  private way: ReturnType<typeof place> | null = null
  private t0 = 0
  private readonly born = performance.now()
  private at?: Spot | undefined
  readonly name: Hold
  private readonly o: Long
  constructor(name: Hold, o: Long = {}) {
    this.name = name
    this.o = o
    this.at = o.at
    void load(name).then(
      (b) => this.start(b),
      () => {
        this.over = true
      },
    )
  }
  /** How high it is right now, for the next one to go on from. */
  get rate() {
    return this.s?.playbackRate.value ?? 0
  }
  private start(b: AudioBuffer) {
    // Nobody wants a horn that comes late.
    if (performance.now() - this.born > 500) {
      this.over = true
      return
    }
    const { rate = 1, wind } = this.o
    const way = (this.way = place(this.o.vol ?? 0.4))
    const { ctx } = way
    const s = (this.s = ctx.createBufferSource())
    const body = (this.body = ctx.createGain())
    s.buffer = b
    s.loop = true
    ;[s.loopStart, s.loopEnd] = HELD[this.name]
    s.playbackRate.value = wind ?? rate
    if ((wind ?? 0) !== 0) {
      s.playbackRate.setTargetAtTime(rate, ctx.currentTime, 0.8)
    }
    s.connect(body).connect(way.g)
    this.t0 = ctx.currentTime
    way.g.gain.setValueAtTime(way.put(this.at), this.t0)
    s.start(this.t0)
    s.onended = () => way.end()
    if (this.over) {
      this.finish()
    }
  }
  /** Once a frame while it lasts. */
  keep(at = this.at) {
    this.at = at
    if (!this.way || this.over) {
      return
    }
    const { ctx, g, put } = this.way
    const t = ctx.currentTime
    const v = put(at, 0.06)
    g.gain.cancelScheduledValues(t)
    g.gain.setTargetAtTime(v, t, 0.06)
    g.gain.setTargetAtTime(0, t + 0.5, 0.06)
  }
  stop() {
    if (this.over) {
      return
    }
    this.over = true
    if (this.s) {
      this.finish()
    }
  }
  /** At once, because the next one is here. */
  cut() {
    this.over = true
    if (!this.way || !this.s) {
      return
    }
    const { ctx, g } = this.way
    g.gain.cancelScheduledValues(ctx.currentTime)
    g.gain.setTargetAtTime(0, ctx.currentTime, 0.015)
  }
  private finish() {
    const { ctx, g, put } = must(this.way, 'way')
    const [s, body] = [must(this.s, 's'), must(this.body, 'body')]
    const { rate = 1, wind, least = 0.13 } = this.o
    const t = Math.max(ctx.currentTime + 0.005, this.t0 + least)
    const v = put(this.at)
    g.gain.cancelScheduledValues(ctx.currentTime)
    g.gain.setTargetAtTime(v, ctx.currentTime, 0.03)
    body.gain.setValueAtTime(1, t)
    const tail = HELD[this.name][2]
    if (tail !== 0) {
      body.gain.linearRampToValueAtTime(0, t + 0.035)
      s.stop(t + 0.05)
      const e = ctx.createBufferSource()
      const up = ctx.createGain()
      e.buffer = s.buffer
      e.playbackRate.value = rate
      up.gain.setValueAtTime(0, t)
      up.gain.linearRampToValueAtTime(1, t + 0.03)
      e.connect(up).connect(g)
      e.start(t, tail)
      s.onended = null
      e.onended = () => must(this.way, 'way').end()
    } else {
      const slow = (wind ?? 0) !== 0 ? 0.75 : 0.11
      if (wind !== undefined && wind !== 0) {
        s.playbackRate.cancelScheduledValues(t)
        s.playbackRate.setTargetAtTime(wind * 0.8, t, 0.9)
      }
      body.gain.setTargetAtTime(0, t + ((wind ?? 0) !== 0 ? 0.2 : 0), slow)
      s.stop(t + slow * 7)
    }
  }
}
/** A horn pressed for `sec` seconds, by somebody else. */
export const beep = (name: Hold, o: Long & { sec?: number | undefined }) => {
  const t = new Tone(name, { ...o, least: o.sec ?? 0.2 })
  t.stop()
  return t
}
