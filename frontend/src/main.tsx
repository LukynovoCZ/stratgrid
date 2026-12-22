import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import App from './pages/App'
import './styles.css'

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // Let the first screen load before warming offline routes and world geography.
  window.addEventListener('load', () => {
    const register = () => { void navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => undefined) }
    if (navigator.serviceWorker.controller) register()
    else window.setTimeout(register, 4_000)
  })
}
