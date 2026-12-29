import { createReadStream, existsSync, realpathSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, relative, resolve, sep } from 'node:path'
import react from '@vitejs/plugin-react'
import { type Plugin, defineConfig, loadEnv } from 'vite'
import { toolpath } from './server/toolpath.ts'

/** Lets the page list and read the CAD files in one local folder. Dev server only, on 127.0.0.1. */
const localParts = (FOLDER: string): Plugin => ({
  name: 'local-parts',
  configureServer(server) {
    server.middlewares.use('/parts', async (req, res, next) => {
      const url = new URL(req.url ?? '/', 'http://localhost')
      // /parts/<name>/... are the built-in parts in public/.
      if (url.pathname !== '/') return next()
      const file = url.searchParams.get('file')
      if (!existsSync(FOLDER)) return void res.end(JSON.stringify({ folder: FOLDER, files: [] }))
      const root = realpathSync(FOLDER)
      if (!file) {
        const entries = await readdir(root, { recursive: true, withFileTypes: true })
        const files = entries
          .filter((e) => e.isFile() && /\.(step|stp|iges|igs|brep|stl|glb)$/i.test(e.name))
          .map((e) => relative(root, join(e.parentPath, e.name)))
          .sort((a, b) => a.localeCompare(b))
        res.setHeader('content-type', 'application/json')
        return void res.end(JSON.stringify({ folder: FOLDER, files }))
      }
      const path = join(root, file)
      if (!existsSync(path) || !realpathSync(path).startsWith(root + sep)) {
        res.statusCode = 404
        return void res.end()
      }
      createReadStream(path).pipe(res)
    })
  },
})

export default defineConfig(({ mode }) => {
  // Everything in .env.local and the environment. Only variables starting with VITE_ ever reach the page; these do not.
  const env = loadEnv(mode, process.cwd(), '')
  const folder = env.PARTS_DIR?.trim().replace(/^~(?=\/)/, homedir()) || 'parts'
  return {
    plugins: [
      react(),
      localParts(resolve(folder)),
      toolpath({ key: env.TOOLPATH_API_KEY?.trim() ?? '', root: process.cwd() }),
    ],
    // Each server keeps its libraries for itself: a second one in this folder must not pull them out from under the first.
    cacheDir: `node_modules/.vite-${process.argv[process.argv.indexOf('--port') + 1 || process.argv.length] ?? process.env.PORT ?? 5330}`,
    // No CORS: no other web page may read an answer of this server.
    server: { port: Number(process.env.PORT ?? 5330), strictPort: true, host: '127.0.0.1', cors: false },
    resolve: { dedupe: ['three', 'react', 'react-dom', '@react-three/fiber'] },
    // All of them at the start: one found later reloads the page in the middle of a game.
    optimizeDeps: { entries: ['index.html', 'src/**/*.{ts,tsx}'], include: ['occt-import-js'] },
    worker: { format: 'es' },
    // Relative links, so a build works in any folder of a site. The licenses of the bundled libraries go beside it.
    base: './',
    build: { license: { fileName: 'licenses.md' } },
  }
})
