import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router'
import App from './App'
import { requestPersistentStorage } from './lib/storage'
import { applyTextSize } from './lib/textSize'
import './index.css'

void requestPersistentStorage()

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
