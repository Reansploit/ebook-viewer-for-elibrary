// Debug-only entry: mode debug diaktifkan/dimatikan dengan pintasan Ctrl+D.
// Dipanggil hanya dari main.jsx bila MODE=debug; build produksi tidak terpengaruh.
import { createRoot } from 'react-dom/client'
import { DebugPanel } from './components/DebugPanel.jsx'

const host = document.createElement('div')
host.id = 'debug-host'
host.style.display = 'none'
document.body.appendChild(host)
const root = createRoot(host)
root.render(<DebugPanel />)

let patched = false

const activate = () => {
    host.style.display = ''
    if (!patched) {
        patched = true
        // Pasang patch fetch + panggil discover_server + debug_local_ip
        // baru saat mode debug pertama kali diaktifkan.
        import('./debug-net.js')
    }
}

const deactivate = () => {
    host.style.display = 'none'
}

window.addEventListener(
    'keydown',
    (e) => {
        const k = (e.key || '').toLowerCase()
        if (e.ctrlKey && k === 'd') {
            e.preventDefault()
            e.stopPropagation()
            if (host.style.display === 'none') activate()
            else deactivate()
        }
    },
    true,
)
