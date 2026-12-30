// The page's side of the optional Toolpath API analysis. It talks only to the dev server (server/toolpath.ts), which holds
// the API key; the page never sees it. In a static build none of this runs and nothing is requested.

/** Sent on every request: the dev server refuses a request without it, and a page on another site cannot add it. */
import { isRecord, must } from './must'
import { type SavedAnalysis, type SavedPlan, isAnalysis, isPlan, readJson } from './saved'
const HEADERS = { 'x-cad-arcade': '1' }

const ask = (path: string, init?: RequestInit) => fetch(`/toolpath/${path}`, { ...init, headers: HEADERS })

/** The file's SHA-256, which names its saved result. Null where the browser cannot compute one. */
export const fingerprint = async (bytes: ArrayBuffer): Promise<string | null> => {
  if (!import.meta.env.DEV || !('subtle' in crypto)) {
    return null
  }
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

let keyIsSet: Promise<boolean> | null = null
/** Whether the dev server has an API key. It never says what the key is. */
export const toolpathKeyIsSet = (): Promise<boolean> =>
  (keyIsSet ??= import.meta.env.DEV
    ? ask('status')
        .then(readJson)
        .then((status) => isRecord(status) && status['key'] === true)
        .catch(() => false)
    : Promise.resolve(false))

export interface SavedResult {
  analysis: SavedAnalysis
  plan: SavedPlan | null
  glb: ArrayBuffer
}

/** The result kept for a file with this fingerprint, or null. */
export const savedResult = async (hash: string): Promise<SavedResult | null> => {
  try {
    const found = await readJson(await ask(`result?hash=${hash}`))
    if (!isRecord(found) || found['found'] !== true || !isAnalysis(found['analysis']) || !isPlan(found['plan'])) {
      return null
    }
    const glb = await (await ask(`mesh?hash=${hash}`)).arrayBuffer()
    return { analysis: found['analysis'], plan: found['plan'], glb }
  } catch {
    return null
  }
}

/** Sends a STEP file to be analyzed and saved. Says each step as it happens; rejects with one plain sentence. */
export const analyzeWithToolpath = async (
  bytes: ArrayBuffer,
  name: string,
  say: (step: string) => void,
  signal: AbortSignal,
): Promise<void> => {
  const response = await ask(`analyze?name=${encodeURIComponent(name)}`, { method: 'POST', body: bytes, signal }).catch(
    (cause: unknown) => {
      if (signal.aborted) {
        throw cause
      }
      throw new Error('Could not reach the dev server.')
    },
  )
  if (!response.ok || !response.body) {
    const body = await readJson(response).catch(() => null)
    throw new Error(
      isRecord(body) && typeof body['error'] === 'string'
        ? body['error']
        : 'The dev server could not start the analysis.',
    )
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }
    pending += value
    const lines = pending.split('\n')
    pending = must(lines.pop())
    for (const line of lines) {
      const message: unknown = JSON.parse(line)
      if (!isRecord(message)) {
        continue
      }
      if (typeof message['error'] === 'string' && message['error'] !== '') {
        throw new Error(message['error'])
      }
      if (message['done'] === true) {
        return
      }
      if (typeof message['step'] === 'string') {
        say(message['step'])
      }
    }
  }
  throw new Error('Lost the connection to the dev server.')
}
