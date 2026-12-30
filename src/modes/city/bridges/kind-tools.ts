/* Small helpers the bridge kinds share: curves, spacing and the paint of steel and stone. */
import { STONE } from './shapes'
import type { Biome } from '../biomes/biome'
import type { Span } from './span'

export const TAU = Math.PI * 2
export const sin2 = (h: number) => (t: number) => h * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 2
export const bow = (h: number) => (t: number) => 4 * h * t * (1 - t)
export const smooth = (t: number) => {
  const v = Math.min(1, Math.max(0, t))
  return v * v * (3 - 2 * v)
}
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const evenly = (n: number) => Array.from({ length: n }, (_, i) => (i + 1) / (n + 1))
/** Piers at even steps, no more than `far` apart. If one of them has nowhere to stand, a pattern with other steps may do. */
export const steps = (s: Span, far: number, more = 3) => {
  const n = Math.ceil(s.long / far)
  return Array.from({ length: more }, (_, i) => evenly(n - 1 + i).map((t) => t * s.long)).concat(
    [0.06, -0.06]
      .map((d) => evenly(n - 1).map((t) => (t + d) * s.long))
      .filter((l) => l.every((x) => x > 0.4 && x < s.long - 0.4)),
  )
}
/** Room over the road for a bus, or for somebody with a hat. */
export const over = (s: Span) => (s.load === 'feet' ? 0.72 : 1.12)
const PAINTS: Partial<Record<string, string>> = {
  downtown: '#4d7a93',
  alps: '#7a4038',
  desert: '#a5663c',
  savanna: '#8a7a3a',
  jungle: '#4b6b48',
  swamp: '#55654f',
  coast: '#dfe3e0',
  blossom: '#b2453c',
  autumn: '#7a3f2c',
  tundra: '#54748c',
  volcano: '#4a4244',
  glow: '#4b4a86',
  swarf: '#8b959d',
  redwood: '#5b4a34',
  rice: '#8f4034',
  highland: '#5f7a4c',
}
export const steel = (s: Span) => PAINTS[s.biome] ?? '#5d6f78'
const STONES: Partial<Record<Biome, string>> = {
  desert: '#c79b68',
  savanna: '#bb9a70',
  volcano: '#625c5a',
  alps: '#9aa0a2',
  tundra: '#9ba4aa',
  jungle: '#8c917c',
  swamp: '#868a72',
  coast: '#cfc4ac',
  blossom: '#aaa498',
}
export const stone = (s: Span) => STONES[s.biome] ?? STONE
