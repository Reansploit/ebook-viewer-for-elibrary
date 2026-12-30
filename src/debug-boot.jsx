// Debug-only entry: memuat patch fetch + jalankan discover_server, lalu
// meletakkan panel debug di body. Dipanggil hanya dari main.jsx bila MODE=debug.
import './debug-net.js'
import { createRoot } from 'react-dom/client'
import { DebugPanel } from './components/DebugPanel.jsx'

const host = document.createElement('div')
host.id = 'debug-host'
document.body.appendChild(host)
createRoot(host).render(<DebugPanel />)
