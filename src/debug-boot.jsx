// Debug-only entry: mode debug diaktifkan/dimatikan dengan pintasan Ctrl+D.
// Jalur utama: global-shortcut Tauri (lib.rs) mengirim event `debug-toggle`
// (WebView2 bisa menelan Ctrl+D di sisi browser). Fallback: keydown langsung.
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
let lastToggle = 0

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

const toggle = () => {
    const now = Date.now()
    if (now - lastToggle < 250) return // event native + keydown bisa dobel
    lastToggle = now
    if (host.style.display === 'none') activate()
    else deactivate()
}

// Jalur native (global-shortcut Ctrl+D dari Rust).
import('@tauri-apps/api/event')
    .then(({ listen }) => listen('debug-toggle', toggle))
    .then(() => console.log('[debug] listener debug-toggle aktif'))
    .catch((e) => console.log('[debug] listen error:', e && e.message));

// Fallback bila event native tidak terpasang (mis. preview di browser).
window.addEventListener(
    'keydown',
    (e) => {
        const k = (e.key || '').toLowerCase()
        if (e.ctrlKey && k === 'd') {
            e.preventDefault()
            e.stopPropagation()
            toggle()
        }
    },
    true,
)
