// Loads the code of one game in plain Node, without a browser or a graphics card, for the bots and checks.
//   const { load, close } = await modeCode('skate'); const { PRESETS } = await load('tune.ts')
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

export const root = fileURLToPath(new URL('../..', import.meta.url))

// The viewer needs a browser. The games only ask it for CAD edges and the like, and the bots have no model to give it.
const noViewer = {
  name: 'no-viewer',
  enforce: 'pre',
  resolveId: (id) => (id.startsWith('@toolpath/viewer') ? '\0viewer' : undefined),
  load: (id) =>
    id === '\0viewer'
      ? `export const surfaceCreases = () => ({ count: 0, positions: [], concave: [], angles: [] })
         export const buildRegionIndex = () => ({})
         export const normalizePartReport = () => ({})
         export const parsePartGeometry = () => ({})
         export const regionEdgesGeometry = () => ({})`
      : undefined,
}

export const modeCode = async (mode) => {
  globalThis.localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  const server = await createServer({
    root,
    configFile: false,
    appType: 'custom',
    logLevel: 'warn',
    plugins: [noViewer],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    ssr: { noExternal: [/@toolpath\/viewer/] },
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  return { load: (file) => server.ssrLoadModule(`/src/modes/${mode}/${file}`), close: () => server.close() }
}
