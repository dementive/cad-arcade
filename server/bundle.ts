// What the build does beyond the usual, so that games start sooner. The dev server only does `sums`.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { Plugin } from 'vite'

/** Workers become part of the same build, so a library that a worker and the page both use is downloaded once. */
export const sharedWorkers = (): Plugin => ({
  name: 'shared-workers',
  apply: 'build',
  enforce: 'pre',
  transform: {
    filter: { id: /\/src\/.*\.tsx?$/, code: 'new Worker(' },
    handler(code, id) {
      return code.replace(/new URL\('(\.[^']+)', import\.meta\.url\)/g, (_, file: string) => {
        const ref = this.emitFile({ type: 'chunk', id: resolve(dirname(id), file) })
        return `import.meta.ROLLUP_FILE_URL_${ref}`
      })
    },
  },
})

interface Text {
  type: string
  start: number
  end: number
}
const isNode = (v: unknown): v is Text => typeof v === 'object' && v !== null && 'type' in v && 'start' in v

const GLSL = /\b(void main|gl_FragColor|gl_Position|uniform \w+ |varying \w+ |(vec[234]|float|mat[34]|int) \w+ ?(=|\())/

/** Shaders without their comments. The rest stays as it is, indents too: other code looks for some of its lines to replace them. */
export const shortShaders = (): Plugin => ({
  name: 'short-shaders',
  apply: 'build',
  transform: {
    filter: { id: /\/src\/.*\.tsx?$/, code: GLSL },
    handler(code) {
      const cuts: Array<[number, number, string]> = []
      const walk = (node: Text) => {
        if (node.type === 'TemplateLiteral') {
          const text = code.slice(node.start, node.end)
          if (GLSL.test(text) && text.includes(';')) {
            for (const q of Object.values(node).flat()) {
              if (isNode(q) && q.type === 'TemplateElement') {
                const from = code.slice(q.start, q.end)
                // A comment with a value in it goes on in the next piece: that one stays.
                const whole = from.lastIndexOf('/*') <= from.lastIndexOf('*/')
                const open = /\/\/[^\n]*$/.test(from)
                if (whole && !open && !/^[^\n]*\*\//.test(from.replace(/\/\*[^]*?\*\//g, ''))) {
                  const to = from
                    .replace(/\/\*[^]*?\*\//g, ' ')
                    .replace(/[ \t]*\/\/[^\n]*/g, '')
                    .replace(/\n(\s*\n)+/g, '\n')
                  cuts.push([q.start, q.end, to])
                }
              }
            }
          }
        }
        for (const v of Object.values(node).flat()) {
          if (isNode(v)) {
            walk(v)
          }
        }
      }
      const tree: unknown = this.parse(code)
      if (isNode(tree)) {
        walk(tree)
      }
      let out = code
      for (const [from, to, text] of cuts.sort((a, b) => b[0] - a[0])) {
        out = out.slice(0, from) + text + out.slice(to)
      }
      return { code: out, map: null }
    },
  },
})

/** The files of the page that each game needs, by `?mode=`; those of a mode inside the city by `?play=`; '' is the start page. */
type Needs = Record<string, Array<string>>

/** In the page's head, before anything else runs. Files are named once and then by number, to keep it short. */
const START = (needs: Needs, workers: Needs) => {
  const files = [...new Set([needs, workers].flatMap((list) => Object.values(list).flat()))]
  const short = (list: Needs) =>
    Object.fromEntries(Object.entries(list).map(([id, own]) => [id, own.map((f) => files.indexOf(f))]))
  return `
const files = ${JSON.stringify(files)}.map((f) => './' + f), of = (list) => Object.fromEntries(Object.entries(list).map(([id, at]) => [id, at.map((i) => files[i])]))
const needs = of(${JSON.stringify(short(needs))}), workers = of(${JSON.stringify(short(workers))})
const q = new URLSearchParams(location.search), mode = q.get('mode') ?? '', part = q.get('part') || 'lego', seen = new Set()
const hint = (href, rel, more) => {
  if (seen.has(href)) return
  seen.add(href)
  document.head.append(Object.assign(document.createElement('link'), { rel, href, ...more }))
}
const now = (id) => {
  for (const f of needs[id] ?? []) hint(f, 'modulepreload')
  for (const f of workers[id] ?? []) hint(f, ...(f.endsWith('.css') ? ['preload', { as: 'style', crossOrigin: '' }] : ['prefetch']))
}
now('')
now(mode)
now(q.get('play') ?? '')
if (window.parent === window && ['lego', 'simple-cube'].includes(part))
  for (const f of ['analysis.json', 'plan.json', 'mesh.glb']) hint('./parts/' + part + '/' + f, 'preload', { as: 'fetch', crossOrigin: 'anonymous' })
// Once all is quiet on the start page, the games come too, so that each opens from the browser's own store.
if (!mode && !navigator.connection?.saveData)
  addEventListener('load', () => setTimeout(() => {
    for (const id in needs) for (const f of [...needs[id], ...(workers[id] ?? [])]) hint(f, 'prefetch')
  }, 2500))
`
}

/** Asks for everything the address calls for at once, instead of one file after the other; the page's own style comes inside it. */
/** `import sum from './file?sum'`: a short word that changes whenever the file does. */
export const sums = (): Plugin => ({
  name: 'sums',
  enforce: 'pre',
  load(id) {
    if (!id.endsWith('?sum')) {
      return null
    }
    const file = id.slice(0, -'?sum'.length)
    this.addWatchFile(file)
    return `export default '${createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 8)}'`
  },
})

export const headStart = (): Plugin => ({
  name: 'head-start',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle = {} }) {
      const chunks = Object.values(bundle).filter((f) => f.type === 'chunk')
      const byName = new Map(chunks.map((c) => [c.fileName, c]))
      const entry = chunks.find((c) => c.isEntry && html.includes(c.fileName))
      const follow = (file: string, into: Set<string>) => {
        const chunk = byName.get(file)
        if (!chunk || into.has(file)) {
          return into
        }
        into.add(file)
        chunk.imports.forEach((f) => follow(f, into))
        return into
      }
      const first = follow(entry?.fileName ?? '', new Set())
      const needs: Needs = {}
      const workers: Needs = {}
      const add = (id: string, file: string) => {
        const files = follow(file, new Set())
        const css = [...files].flatMap((f) => [...(byName.get(f)?.viteMetadata?.importedCss ?? [])])
        needs[id] = [...(needs[id] ?? []), ...[...files].filter((f) => !first.has(f))]
        workers[id] = [
          ...(workers[id] ?? []),
          ...css.filter((f) => !html.includes(f)),
          ...[...files].flatMap((f) =>
            [...(byName.get(f)?.code.matchAll(/["'`]([\w.-]+\.js)["'`],\s*import\.meta\.url/g) ?? [])]
              .map((m) => `assets/${m[1]!}`)
              .filter((w) => byName.has(w) && !/step\.worker/.test(w)),
          ),
        ]
      }
      for (const c of chunks) {
        const from = c.facadeModuleId?.replaceAll('\\', '/') ?? ''
        const game = /\/src\/modes\/(\w+)\/index\.tsx$/.exec(from)?.[1]
        const play = /\/src\/modes\/city\/play\/(\w+)\/(?:index|\1)\.tsx?$/.exec(from)?.[1]
        if (/\/src\/(core\/library\.ts|Preview\.tsx)$/.test(from)) {
          add('', c.fileName)
        } else if (/\/src\/modes\/city\/shows\/index\.ts$/.test(from)) {
          workers['city'] = [...(workers['city'] ?? []), c.fileName]
        } else if (/\/src\/core\/icons\/games\.ts$/.test(from)) {
          add('icons', c.fileName)
        } else if (game ?? play) {
          add(game ?? play ?? '', c.fileName)
        }
      }
      for (const id in needs) {
        if (id !== '' && id !== 'icons') {
          needs[id]?.push(...(needs['icons'] ?? []))
        }
      }
      delete needs['icons']
      // Each file once, where it is wanted first.
      for (const list of [needs, workers]) {
        for (const id in list) {
          list[id] = [...new Set(list[id])].filter((f) => id === '' || !list['']?.includes(f))
        }
      }
      let out = html
      for (const sheet of Object.values(bundle)) {
        const link = new RegExp(`\\s*<link rel="stylesheet"[^>]*href="\\./${sheet.fileName}"[^>]*>`)
        if (sheet.type === 'asset' && link.test(out)) {
          out = out.replace(link, () => `\n    <style>${String(sheet.source)}</style>`)
        }
      }
      return out.replace('</title>', () => `</title>\n    <script>{${START(needs, workers)}}</script>`)
    },
  },
})

/**
 * What the public page may do, in the page itself, since GitHub Pages sends no headers of ours: run and load only its own files,
 * and talk to no other site. Its two inline scripts are named by their sums. Comes last, when the page is complete.
 */
export const policy = (): Plugin => ({
  name: 'policy',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html) {
      const own = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
        (m) => `'sha256-${createHash('sha256').update(m[1]!).digest('base64')}'`,
      )
      const rules = [
        "default-src 'self'",
        `script-src 'self' 'wasm-unsafe-eval' ${own.join(' ')}`,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "connect-src 'self' data: blob:",
        "worker-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'none'",
      ]
      return html.replace(
        '<meta charset="utf-8" />',
        (tag) => `${tag}\n    <meta http-equiv="Content-Security-Policy" content="${rules.join('; ')}" />`,
      )
    },
  },
})
