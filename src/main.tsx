import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { startAccount } from './lib/account'
import { setupNative } from './lib/native'
import { registerServiceWorker } from './lib/pwa'

registerServiceWorker()
setupNative()
void startAccount()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
