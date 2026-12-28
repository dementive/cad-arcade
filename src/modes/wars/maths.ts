import { Vector3 } from 'three'

/* The few small helpers that several files of the shop battle need. */

export const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
/** Eases in and out between 0 and 1. */
export const ease = (x: number) => x * x * (3 - 2 * x)
