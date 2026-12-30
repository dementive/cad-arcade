/** The value, when it is certain to be there. Throws at once, and by name, when it is not. */
export const must = <T>(value: T, what = 'something'): NonNullable<T> => {
  if (value === undefined || value === null) {
    throw new Error(`${what} is missing`)
  }
  return value
}

/** `value`, or `other` for 0 and NaN. */
export const or = (value: number | null | undefined, other: number): number =>
  value === undefined || value === null || value === 0 || Number.isNaN(value) ? other : value

/** The keys of a record, typed as the names they are (`Object.keys` only says `string`). */
export const keysOf = <T extends object>(record: T): Array<Extract<keyof T, string>> => {
  const keys: Array<Extract<keyof T, string>> = []
  for (const key in record) {
    keys.push(key)
  }
  return keys
}

/** The entries of a record, typed by its key and value types. A partial record has the ones it has. */
export const entriesOf = <K extends string, V>(record: Readonly<Partial<Record<K, V>>>): Array<[K, V]> =>
  keysOf(record).flatMap((k): Array<[K, V]> => {
    const value = record[k]
    return value === undefined ? [] : [[k, value]]
  })

/** Something with keys: not null, not a list, not a number or text. */
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** A record with one value for each of `keys`. */
export function fromKeys<K extends string, V>(keys: ReadonlyArray<K>, value: (key: K, index: number) => V): Record<K, V>
export function fromKeys(
  keys: ReadonlyArray<string>,
  value: (key: string, index: number) => unknown,
): Record<string, unknown> {
  return Object.fromEntries(keys.map((key, i) => [key, value(key, i)]))
}

/** The record with each value made from the one it had: the same keys, in the same order. */
export function mapRecord<K extends string, A, B>(from: Record<K, A>, make: (value: A, key: K) => B): Record<K, B>
export function mapRecord(
  from: Record<string, unknown>,
  make: (value: unknown, key: string) => unknown,
): Record<string, unknown> {
  return Object.fromEntries(Object.entries(from).map(([k, v]) => [k, make(v, k)]))
}
