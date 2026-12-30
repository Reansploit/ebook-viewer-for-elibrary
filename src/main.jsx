import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { lockKiosk } from './kiosk.js'

lockKiosk()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Build debug (MODE=debug) meletakkan panel debug; build produksi tidak terpengaruh.
if (import.meta.env.MODE === 'debug') {
  import('./debug-boot.jsx')
}
