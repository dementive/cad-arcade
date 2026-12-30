import { Vector3 } from 'three'
import { must } from '../../core/must'

/* The few small helpers that several files of the shop battle need. */

/** A list by id. The list holds every id of `K`. */
export const byId = <K extends string, T extends { id: K }>(list: Array<T>): Record<K, T> =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- fromEntries cannot know the list has every id
  Object.fromEntries(list.map((t) => [t.id, t])) as Record<K, T>

/** The numbers of an attribute of these geometries, which are always 32-bit floats. */
export const floatsOf = (a: { array: ArrayLike<number> }) =>
  must(a.array instanceof Float32Array ? a.array : null, 'float attribute')

export const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
/** Eases in and out between 0 and 1. */
export const ease = (x: number) => x * x * (3 - 2 * x)
