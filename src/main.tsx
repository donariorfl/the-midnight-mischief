import { createRoot } from 'react-dom/client'
import App from './App'
import { startLoading } from './lib/loadState'
import { readDebug } from './lib/stage'
import './styles.css'

// Downloads start before the first render, so the bar tracks the real wait.
// The main flow also waits for the rooftop; the standalone previews (?scene=2, ?scene=rhythm) do not use it.
const debug = readDebug(window.location.search)
startLoading({ rooftop: !debug.scene2 && !debug.rhythm })

createRoot(document.getElementById('root')!).render(<App />)
