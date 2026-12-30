import { existsSync, realpathSync } from 'node:fs'
import { readFile, readdir } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { homedir } from 'node:os'
import { join, relative, resolve, sep } from 'node:path'
import babel from '@rolldown/plugin-babel'
import { reactCompilerGuard, reactCompilerOptions } from '@toolpath/dev-config/react-compiler'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { type Plugin, defineConfig, loadEnv } from 'vite'
import { headStart, policy, sharedWorkers, sums, shortShaders } from './server/bundle.ts'
import { toolpath } from './server/toolpath.ts'

const CAD_FILE = /\.(step|stp|iges|igs|brep|stl|glb)$/i

/** Lets the page list and read the CAD files in one local folder. Dev server only, on 127.0.0.1. */
const localParts = (FOLDER: string): Plugin => {
  const answer = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    // /parts/<name>/... are the built-in parts in public/.
    if (url.pathname !== '/') {
      next()
      return
    }
    const file = url.searchParams.get('file')
    if (!existsSync(FOLDER)) {
      res.end(JSON.stringify({ folder: FOLDER, files: [] }))
      return
    }
    const root = realpathSync(FOLDER)
    if (file === null || file === '') {
      const entries = await readdir(root, { recursive: true, withFileTypes: true })
      const files = entries
        .filter((e) => e.isFile() && CAD_FILE.test(e.name))
        .map((e) => relative(root, join(e.parentPath, e.name)))
        .sort((a, b) => a.localeCompare(b))
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ folder: FOLDER, files }))
      return
    }
    const path = join(root, file)
    const real = existsSync(path) ? realpathSync(path) : ''
    if (!real.startsWith(root + sep) || !CAD_FILE.test(real)) {
      res.statusCode = 404
      res.end()
      return
    }
    res.end(await readFile(real))
  }
  return {
    name: 'local-parts',
    configureServer(server) {
      server.middlewares.use('/parts', (req, res, next) => {
        // A page on another site may not ask, and a request that fails must not stop the server.
        const site = req.headers['sec-fetch-site']
        if (site !== undefined && site !== 'same-origin' && site !== 'none') {
          res.statusCode = 403
          res.end()
          return
        }
        answer(req, res, next).catch(() => {
          res.statusCode = 404
          res.end()
        })
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  // Everything in .env.local and the environment. Only variables starting with VITE_ ever reach the page; these do not.
  const env = loadEnv(mode, process.cwd(), '')
  const read = (name: string): string | undefined => env[name]
  const given = read('PARTS_DIR')
    ?.trim()
    .replace(/^~(?=\/)/, homedir())
  const folder = given !== undefined && given !== '' ? given : 'parts'
  const at = process.argv.indexOf('--port')
  const arg = (i: number): string | undefined => process.argv[i]
  const port = (at === -1 ? undefined : arg(at + 1)) ?? process.env.PORT ?? '5330'
  return {
    plugins: [
      sums(),
      sharedWorkers(),
      react(),
      babel({ presets: [reactCompilerPreset(reactCompilerOptions())] }),
      reactCompilerGuard(),
      shortShaders(),
      headStart(),
      policy(),
      localParts(resolve(folder)),
      toolpath({ key: read('TOOLPATH_API_KEY')?.trim() ?? '', root: process.cwd() }),
    ],
    // Each server keeps its libraries for itself: a second one in this folder must not pull them out from under the first.
    cacheDir: `node_modules/.vite-${port}`,
    // No CORS: no other web page may read an answer of this server.
    server: { port: Number(process.env.PORT ?? 5330), strictPort: true, host: '127.0.0.1', cors: false },
    resolve: { dedupe: ['three', 'react', 'react-dom', '@react-three/fiber'] },
    // All of them at the start: one found later reloads the page in the middle of a game.
    optimizeDeps: { entries: ['index.html', 'src/**/*.{ts,tsx}'], include: ['occt-import-js'] },
    worker: { format: 'es' },
    // Relative links, so a build works in any folder of a site. The licenses of the bundled libraries go beside it.
    base: './',
    json: { stringify: true },
    build: {
      license: { fileName: 'licenses.md' },
      target: 'safari16.4',
      rolldownOptions: {
        // Code of libraries that runs when it loads although no game uses what it makes: the camera of @toolpath/viewer.
        treeshake: {
          manualPureFunctions: ['CameraControls.install', 'createContext', 'Vector3', 'Matrix4', 'Object.freeze'],
        },
        output: {
          codeSplitting: {
            groups: [
              { name: 'three-core', test: /three\/build\/three\.core/, priority: 9 },
              { name: 'three', test: /three\/build\//, priority: 8 },
              { name: 'bvh', test: /node_modules\/three-mesh-bvh\//, priority: 8 },
              { name: 'react', test: /node_modules\/(react|react-dom|scheduler)\//, priority: 8 },
              {
                name: 'fiber',
                test: /node_modules\/(@react-three\/fiber|zustand|its-fine|suspend-react|use-sync-external-store|react-use-measure)\//,
                priority: 8,
              },
            ],
          },
        },
      },
    },
  }
})
