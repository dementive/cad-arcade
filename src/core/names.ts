// What the start page needs to know about parts before it can open one: the built-in ones, the files in the parts folder and what they are called.
import { isRecord, must } from './must'
import type { Part } from './part'
import { readJson } from './saved'

/** The parts that come with the arcade, each with a saved Toolpath API result in public/parts/<id>. */
export const BUILT_IN = [
  { id: 'lego', name: 'Lego' },
  { id: 'simple-cube', name: 'Simple Cube' },
]
/** The part asked for, or the default one when none is. */
export const idOf = (file: string | null) => (file !== null && file !== '' ? file : DEFAULT_PART)

/** What opens when no part is asked for. */
export const DEFAULT_PART = BUILT_IN[0]!.id

/** What a part is called while it loads: its name if it is built in, else its file. */
export const partLabel = (file: string | null) => {
  const id = idOf(file)
  return BUILT_IN.find((p) => p.id === id)?.name ?? must(id.split('/').pop())
}

/** Files in the parts folder (PARTS_DIR, or ./parts), which the dev server lists. Empty in a static build. */
export const listLocal = (): Promise<{ folder: string; files: Array<string> }> =>
  import.meta.env.DEV
    ? fetch('/parts')
        .then(readJson)
        .then((list) =>
          isRecord(list) && typeof list['folder'] === 'string' && Array.isArray(list['files'])
            ? { folder: list['folder'], files: list['files'].filter((f): f is string => typeof f === 'string') }
            : { folder: '', files: [] },
        )
        .catch(() => ({ folder: '', files: [] }))
    : Promise.resolve({ folder: '', files: [] })

/** The id of a part's file or built-in, the same whichever way up it is turned. */
export const baseId = (part: Part) => part.id.replace(/@[^@]*$/, '')
