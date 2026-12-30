// Debug hooks on `window` that test scripts read, and CSS custom properties in `style`.
import 'react'

declare global {
  interface Window {
    /** Whatever the running mode wants scripts/shot.mjs to print. Plain JSON. */
    __arcade?: Record<string, unknown>
    /** The same for Interference Fit: its round, world and map. */
    __fit?: Record<string, unknown>
    /** City: where each fixture stands (x, y, z, how far round), and the way to look at it. */
    __fixtures?: Record<string, [number, number, number, number]>
    __turn?: Record<string, number>
    /** City: where each scene stands. */
    __scenes?: Array<{
      id: string
      x: number
      y: number
      z: number
      a: number
      range: number
      floor: number | null
      biome: string
    }>
  }
}

declare module 'react' {
  interface CSSProperties {
    [property: `--${string}`]: string | number | undefined
  }
}
