// Finds the parts to play on and opens one as a `Part`: a built-in part, a file from the parts folder, a dropped file or a Toolpath API result.
import { isRecord, must } from './must'
import { Matrix4 } from 'three'
import { asset } from './asset'
import { type Handed, analysisOf, planOf } from './host'
import { isAnalysis, isPlan, readJson } from './saved'
import { CAN_OPEN, type Source, buildSource, readApiResult, readSource } from './import'
import type { Part } from './part'
import { analyzeWithToolpath, fingerprint, savedResult } from './toolpath'

/** The parts that come with the arcade, each with a saved Toolpath API result in public/parts/<id>. */
export const BUILT_IN = [
  { id: 'lego', name: 'Lego' },
  { id: 'simple-cube', name: 'Simple Cube' },
]
/** The part asked for, or the default one when none is. */
const idOf = (file: string | null) => (file !== null && file !== '' ? file : DEFAULT_PART)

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

const sources = new Map<string, Source>()
const turns = new Map<string, Matrix4>()
/** The STEP files read here, with what it takes to send one to Toolpath: its fingerprint and a way to read it again. */
const originals = new Map<string, { name: string; hash: string; bytes: () => Promise<ArrayBuffer> }>()

/** The id of a part's file or built-in, the same whichever way up it is turned. */
export const baseId = (part: Part) => part.id.replace(/@[^@]*$/, '')

const open = (source: Source): Part => {
  sources.set(source.id, source)
  const turn = turns.get(source.id) ?? source.turn
  turns.set(source.id, turn)
  const part = buildSource({ ...source, turn })
  return { ...part, id: `${source.id}@${turn.elements.map(Math.round).join('')}` }
}

const readBuiltIn = async ({ id, name }: (typeof BUILT_IN)[number]): Promise<Source> => {
  const [analysis, plan, glb] = await Promise.all([
    fetch(asset(`parts/${id}/analysis.json`)).then(readJson),
    fetch(asset(`parts/${id}/plan.json`)).then(readJson),
    fetch(asset(`parts/${id}/mesh.glb`)).then((r) => r.arrayBuffer()),
  ])
  if (!isAnalysis(analysis) || !isPlan(plan)) {
    throw new Error(`The saved result of ${name} does not open.`)
  }
  return readApiResult(name, id, analysis, plan, glb)
}

/** A file read here: its saved Toolpath API result if it has one, else the file itself. `again` reads the bytes anew. */
const readFile = async (name: string, id: string, bytes: ArrayBuffer, again: () => Promise<ArrayBuffer>) => {
  const hash = /\.(step|stp)$/i.test(name) ? await fingerprint(bytes) : null
  if (hash) {
    originals.set(id, { name, hash, bytes: again })
    const saved = await savedResult(hash)
    if (saved) {
      try {
        return await readApiResult(name, id, saved.analysis, saved.plan, saved.glb)
      } catch (cause) {
        console.warn(`The saved Toolpath API result for ${name} does not open, reading the file itself.`, cause)
      }
    }
  }
  return readSource(name, id, bytes)
}

/** `file` is a path inside the parts folder, the id of a built-in part, or null for the default part. */
export const openLocal = async (file: string | null): Promise<Part> => {
  const id = idOf(file)
  const known = sources.get(id)
  if (known) {
    return open(known)
  }
  const built = BUILT_IN.find((p) => p.id === id)
  if (built) {
    return open(await readBuiltIn(built))
  }
  const read = async () => {
    const response = await fetch(`/parts?file=${encodeURIComponent(id)}`)
    if (!response.ok) {
      throw new Error(`${id} is not in the parts folder.`)
    }
    return response.arrayBuffer()
  }
  return open(await readFile(must(id.split('/').pop()), id, await read(), read))
}

/** One CAD or mesh file. */
export const openDropped = async (files: Array<File>): Promise<Part> => {
  const cad = files.find((f) => CAN_OPEN.test(f.name))
  if (!cad) {
    throw new Error('Drop a STEP, IGES, BREP, STL or GLB file.')
  }
  const id = `dropped:${cad.name}:${cad.size}:${cad.lastModified}`
  return open(await readFile(cad.name, id, await cad.arrayBuffer(), () => cad.arrayBuffer()))
}

/** A part handed over by the page around the arcade: with its Toolpath result, or its shape alone while there is none. */
export const openHanded = async (handed: Handed): Promise<Part> => {
  const id = `handed:${handed.id}`
  if (!handed.report) {
    const source = await readSource('part.glb', `${id}:shape`, handed.mesh)
    return open({ ...source, name: handed.name })
  }
  const source = await readApiResult(
    handed.name,
    id,
    analysisOf(handed.report, handed.sheets),
    planOf(handed),
    handed.mesh,
  )
  // It stays the way up it was put while only its shape was here.
  const turn = turns.get(`${id}:shape`)
  if (turn && !turns.has(id)) {
    turns.set(id, turn.clone())
  }
  return open(source)
}

/** A STEP file read here that has no Toolpath API result yet, so it could be sent for one. */
export const canAnalyze = (part: Part) => !part.shop && originals.has(baseId(part))

/** Sends the part's file to Toolpath through the dev server and opens the part again with the result. */
export const analyzePart = async (part: Part, say: (step: string) => void, signal: AbortSignal): Promise<Part> => {
  const id = baseId(part)
  const original = must(originals.get(id))
  await analyzeWithToolpath(await original.bytes(), original.name, say, signal)
  const saved = await savedResult(original.hash)
  if (!saved) {
    throw new Error('The result could not be read back.')
  }
  return open(await readApiResult(original.name, id, saved.analysis, saved.plan, saved.glb))
}

export const canTurn = (part: Part) => sources.has(baseId(part))

/** Tips the part a quarter turn about X or Y, to choose which side is up. */
export const turnPart = (part: Part, axis: 'x' | 'y'): Part => {
  const id = baseId(part)
  const quarter = axis === 'x' ? new Matrix4().makeRotationX(Math.PI / 2) : new Matrix4().makeRotationY(Math.PI / 2)
  turns.set(id, quarter.multiply(must(turns.get(id))))
  return open(must(sources.get(id)))
}
