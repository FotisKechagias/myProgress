import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router'
import App from './App'
import { getLock } from './lib/appLock'
import { requestPersistentStorage } from './lib/storage'
import { hapticSwitches } from './lib/haptics'
import { applyTextSize } from './lib/textSize'
import { takeGoogleAnswer } from './sync/google'
import { finishGoogleSignIn } from './sync/session'
import './index.css'

void requestPersistentStorage()

// With the Face ID lock on, nothing shows before the lock screen does (see components/AppLock).
if (getLock()) document.documentElement.classList.add('is-locked')

// The text size can change in the iPhone settings while the app is in the background.
applyTextSize()
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') applyTextSize()
})

// Switches tick under the finger, as in the iPhone's Settings.
hapticSwitches()

// Back from Google's sign-in page: its answer is after "#", where the router expects a page.
const googleAnswer = takeGoogleAnswer()
if (googleAnswer) void finishGoogleSignIn(googleAnswer)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
)
