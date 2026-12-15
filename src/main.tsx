import { createRoot } from 'react-dom/client'
import '@fontsource-variable/grandstander'
import '@fontsource-variable/figtree'
import './style.css'
import { App } from './App'
import { registerWorker } from './push'
import { applyNight } from './store'

applyNight()
registerWorker()
createRoot(document.getElementById('root')!).render(<App />)
