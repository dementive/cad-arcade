// The dev server's one door to the Toolpath API. The key (TOOLPATH_API_KEY, read from .env.local) lives only in this file's
// closure: the page asks this server to analyze a STEP file, and the server uploads it, waits for the result and saves it
// in .toolpath/<sha-256 of the file>/. The same bytes again are answered from that folder, without a request to the API.
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import {
  FetchError,
  JobFailedError,
  ResponseError,
  createToolpathClient,
  uploadToPresignedUrl,
  waitForJob,
} from '@toolpath/api'
import type { Plugin } from 'vite'
import { type RawPlan, type RawSheet, isRawPlan, isRawReport, isRawSheet, plainGlb, trimResult } from './results.ts'

/** The page sends this on every request. A browser cannot add it to a request from another site without asking this server first, and it never agrees. */
const HEADER = 'x-cad-arcade'
const MAX_BYTES = 100 * 1024 * 1024
const HASH = /^[0-9a-f]{64}$/
const LOCAL_HOST = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/
/** Datasheets are asked for this many features at a time, so a long list stays within a URL. */
const PAGE = 40

class Cancelled extends Error {}
class Refused extends Error {}

/** One plain sentence for what went wrong. Nothing of the original error (which could hold a header) is passed on. */
const sentence = (error: unknown): string => {
  if (error instanceof Refused) {
    return error.message
  }
  if (error instanceof ResponseError) {
    const status = error.response.status
    if (status === 401) {
      return 'Toolpath did not accept the API key. Check TOOLPATH_API_KEY in .env.local.'
    }
    if (status === 403) {
      return 'This API key has no access to analyze parts.'
    }
    if (status === 402) {
      return 'The Toolpath allowance for this key is used up.'
    }
    if (status === 429) {
      return 'Toolpath says there were too many requests. Try again in a minute.'
    }
    if (status === 413) {
      return 'Toolpath says this file is too large.'
    }
    if (status >= 500) {
      return 'Toolpath is not answering right now. Try again later.'
    }
    return 'Toolpath did not accept this file.'
  }
  if (error instanceof JobFailedError) {
    return 'Toolpath could not analyze this file.'
  }
  const message = error instanceof Error ? error.message : ''
  if (error instanceof FetchError || message === 'fetch failed' || message.startsWith('Could not upload the part')) {
    return 'Could not reach Toolpath. Check the connection.'
  }
  return 'The analysis did not finish.'
}

/** The value as plain JSON: what it would be if it had been saved and read back. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value))

const download = async (url: string, signal: AbortSignal): Promise<Buffer> => {
  if (new URL(url).protocol !== 'https:') {
    throw new Refused('Toolpath sent a file link that is not secure.')
  }
  const response = await fetch(url, { signal })
  if (!response.ok) {
    throw new Refused('Toolpath did not hand over the mesh.')
  }
  return Buffer.from(await response.arrayBuffer())
}

const analyze = async (key: string, bytes: Buffer, name: string, signal: AbortSignal, say: (step: string) => void) => {
  const client = createToolpathClient({ apiKey: key })
  const wait = (jobId: string) => waitForJob(client, jobId, { signal, reconnect: { giveUpAfterMs: 5 * 60_000 } })

  say('Uploading the file to Toolpath')
  const made = await client.parts.createPart({ filename: name }, { signal })
  await uploadToPresignedUrl(made.uploadUrl, new Uint8Array(bytes))
  signal.throwIfAborted()

  say('Toolpath is analyzing the part')
  const queued = await client.parts.updatePart({ id: made.partId, featureDetails: 'true' }, { signal })
  await wait(queued.jobId)

  say('Reading the result')
  const report = asJson(await client.parts.getPart({ id: made.partId, jobId: queued.jobId }, { signal }))
  if (!isRawReport(report) || report.meshGlbUrl === null) {
    throw new Refused('Toolpath did not hand over the mesh.')
  }
  const glb = await download(report.meshGlbUrl, signal)
  const datasheets: Record<string, RawSheet> = {}
  const ids = report.features.map((f) => f.featureId)
  for (let i = 0; i < ids.length; i += PAGE) {
    const page = await client.features.getPartFeatures(
      { id: made.partId, ids: ids.slice(i, i + PAGE).join(',') },
      { signal },
    )
    for (const { featureId, datasheet } of page.datasheets) {
      const sheet = datasheet ? asJson(datasheet) : undefined
      if (isRawSheet(sheet)) {
        datasheets[featureId] = sheet
      }
    }
  }

  // The plan is a bonus: without one (no access, or it fails) the part still plays with its features.
  let plan: RawPlan | null = null
  try {
    say('Planning the machining')
    const planned = await client.plans.createPlan({ id: made.partId }, { signal })
    await wait(planned.jobId)
    const got = asJson(await client.plans.getPlan({ planId: planned.planId }, { signal }))
    plan = isRawPlan(got) ? got : null
  } catch {
    signal.throwIfAborted()
  }
  return { ...trimResult(report, datasheets, plan), glb: plainGlb(glb) }
}

const readBody = (req: IncomingMessage): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const chunks: Array<Buffer> = []
    let size = 0
    const stop = (error: Error) => {
      // What still arrives is thrown away, not kept.
      req.removeAllListeners('data')
      req.resume()
      reject(error)
    }
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BYTES) {
        stop(new Refused('This file is too large to send.'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', stop)
    req.on('close', () => req.complete || stop(new Cancelled()))
  })

const send = (res: ServerResponse, status: number, body: unknown) => {
  // A refused upload is still arriving: close the connection rather than reuse it.
  res.writeHead(status, {
    'content-type': 'application/json',
    'cache-control': 'no-store',
    ...(status === 413 && { connection: 'close' }),
  })
  res.end(JSON.stringify(body))
}

/** Only this page, on this machine: the right host, the custom header, and no request from another site. */
const fromThisPage = (req: IncomingMessage) => {
  const host = req.headers.host ?? ''
  const origin = req.headers.origin
  const site = req.headers['sec-fetch-site']
  return (
    LOCAL_HOST.test(host) &&
    req.headers[HEADER] === '1' &&
    (origin === undefined ? req.method === 'GET' : origin === `http://${host}`) &&
    (site === undefined || site === 'same-origin')
  )
}

export interface ToolpathOptions {
  /** The API key, or empty for none. */
  key: string
  /** Where saved results go: `<root>/.toolpath`. */
  root: string
}

/** Dev server only: `/toolpath/status`, `/toolpath/result`, `/toolpath/mesh` and `/toolpath/analyze`. */
export const toolpath = ({ key, root }: ToolpathOptions): Plugin => {
  const folder = join(root, '.toolpath')
  let busy = false

  const handle = async (req: IncomingMessage, res: ServerResponse, url: URL) => {
    const hash = url.searchParams.get('hash') ?? ''
    if (req.method === 'GET' && url.pathname === '/status') {
      send(res, 200, { key: key !== '' })
      return
    }
    if (req.method === 'GET' && url.pathname === '/result') {
      const dir = join(folder, hash)
      if (!HASH.test(hash) || !existsSync(join(dir, 'analysis.json'))) {
        send(res, 200, { found: false })
        return
      }
      const saved = async (file: string): Promise<unknown> => JSON.parse(await readFile(join(dir, file), 'utf8'))
      const plan = existsSync(join(dir, 'plan.json')) ? await saved('plan.json') : null
      send(res, 200, { found: true, analysis: await saved('analysis.json'), plan })
      return
    }
    if (req.method === 'GET' && url.pathname === '/mesh') {
      if (!HASH.test(hash) || !existsSync(join(folder, hash, 'mesh.glb'))) {
        send(res, 404, { error: 'No such result.' })
        return
      }
      res.writeHead(200, { 'content-type': 'model/gltf-binary', 'cache-control': 'no-store' })
      return void res.end(await readFile(join(folder, hash, 'mesh.glb')))
    }
    if (req.method === 'POST' && url.pathname === '/analyze') {
      return analyzeRequest(req, res, url)
    }
    send(res, 404, { error: 'Not found.' })
  }

  const analyzeRequest = async (req: IncomingMessage, res: ServerResponse, url: URL) => {
    if (!key) {
      send(res, 400, { error: 'No API key is set. Put TOOLPATH_API_KEY in .env.local.' })
      return
    }
    if (busy) {
      send(res, 409, { error: 'Another analysis is still running.' })
      return
    }
    const name = (url.searchParams.get('name') ?? '').split(/[\\/]/).pop() ?? ''
    if (!/\.(step|stp)$/i.test(name)) {
      send(res, 400, { error: 'Only STEP files can be analyzed.' })
      return
    }
    if (Number(req.headers['content-length']) > MAX_BYTES) {
      send(res, 413, { error: 'This file is too large to send.' })
      return
    }
    busy = true
    const abort = new AbortController()
    // The page cancelling closes the connection before the answer is finished.
    res.on('close', () => res.writableFinished || abort.abort(new Cancelled()))
    try {
      const bytes = await readBody(req)
      const hash = createHash('sha256').update(bytes).digest('hex')
      const dir = join(folder, hash)
      res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' })
      const say = (step: string) => void res.write(`${JSON.stringify({ step })}\n`)
      if (!existsSync(join(dir, 'analysis.json'))) {
        const { analysis, plan, glb } = await analyze(key, bytes, name, abort.signal, say)
        const part = `${dir}.part`
        await rm(part, { recursive: true, force: true })
        await mkdir(part, { recursive: true })
        await writeFile(join(part, 'analysis.json'), JSON.stringify(analysis))
        if (plan) {
          await writeFile(join(part, 'plan.json'), JSON.stringify(plan))
        }
        await writeFile(join(part, 'mesh.glb'), glb)
        await rm(dir, { recursive: true, force: true })
        await rename(part, dir)
      }
      res.end(`${JSON.stringify({ done: true })}\n`)
    } catch (error) {
      if (abort.signal.aborted) {
        return void res.end()
      }
      const message = sentence(error)
      if (res.headersSent) {
        res.end(`${JSON.stringify({ error: message })}\n`)
      } else {
        send(res, error instanceof Refused ? 413 : 502, { error: message })
      }
    } finally {
      busy = false
    }
  }

  return {
    name: 'toolpath-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/toolpath', (req, res) => {
        if (!fromThisPage(req)) {
          send(res, 403, { error: 'Not allowed.' })
          return
        }
        const run = async () => handle(req, res, new URL(req.url ?? '/', 'http://localhost'))
        run().catch(() => {
          if (!res.headersSent) {
            send(res, 500, { error: 'The dev server could not do that.' })
          } else {
            res.end()
          }
        })
      })
    },
  }
}
