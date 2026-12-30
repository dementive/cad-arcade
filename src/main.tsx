// Entry point: puts the app on the page.
import { must } from './core/must'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './style.css'

createRoot(must(document.getElementById('root'))).render(<App />)
