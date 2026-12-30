// Entry point: puts the app on the page.
import { must } from './core/must'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './style.css'

const root = must(document.getElementById('root'))
createRoot(root, {
  // Instead of an empty page: what went wrong, to read out to somebody.
  onUncaughtError: (cause) => {
    console.error(cause)
    const words = document.createElement('p')
    words.className = 'error'
    words.textContent = `This stopped working: ${cause instanceof Error ? cause.message : String(cause)}`
    document.body.append(words)
  },
}).render(<App />)
