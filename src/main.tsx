import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router'
import App from './App'
import { getLock } from './lib/appLock'
import { requestPersistentStorage } from './lib/storage'
import { applyTextSize } from './lib/textSize'
import './index.css'

void requestPersistentStorage()

// With the Face ID lock on, nothing shows before the lock screen does (see components/AppLock).
if (getLock()) document.documentElement.classList.add('is-locked')

// The text size can change in the iPhone settings while the app is in the background.
applyTextSize()
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') applyTextSize()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
)
