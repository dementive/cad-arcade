// The skate mode's debug hook, which test scripts read and write.
import type { Sim } from './sim'

declare global {
  interface Window {
    __skate?: {
      sim: Sim
      show: { again: boolean }
      /** Set by a script to look at something from here. */
      cam?: { eye: [number, number, number]; at: [number, number, number]; fov: number }
    }
  }
}
