import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import { isMobile } from './ui/hooks'
import { Landing } from './ui/Landing'

createRoot(document.getElementById('root')!).render(isMobile ? <App /> : <Landing />)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => { /* The app still works online. */ }) })
}
