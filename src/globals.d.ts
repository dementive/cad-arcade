// Debug hooks on `window` that test scripts read.
interface Window {
  /** Whatever the running mode wants scripts/shot.mjs to print. Plain JSON. */
  __arcade?: Record<string, unknown>
}
