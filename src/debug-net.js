// Debug-only: patch window.fetch untuk mencatat URL, method, status, durasi,
// dan error setiap request. Juga panggil discover_server (via Tauri invoke)
// agar hasil + durasinya terlihat, dan panggil debug_local_ip supaya IP lokal
// terdeteksi (di WebView2 RTCPeerConnection tidak tersedia).
// Hanya dimuat saat build debug (main.jsx memuatnya via import.meta.env.MODE).
import { log } from './debug.js';

// Default BASE (duplikasi dari api.js, hanya untuk dicatat).
log('base', 'BASE awal', (import.meta.env.VITE_API_URL || 'http://192.168.4.236:8000').replace(/\/+$/, ''));

// --- Patch fetch -----------------------------------------------------------
const origFetch = window.fetch.bind(window);
window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const method = (init && init.method) || 'GET';
    const t0 = performance.now();
    log('fetch', `→ ${method} ${url}`, 'request dimulai');
    return origFetch(input, init).then(
        (res) => {
            const dt = (performance.now() - t0).toFixed(1);
            log('fetch', `← ${url} status=${res.status}`, `respon selesai, ${dt}ms`);
            return res;
        },
        (err) => {
            const dt = (performance.now() - t0).toFixed(1);
            log('fetch', `✗ ${url}`, `${err && err.message ? err.message : err} (${dt}ms)`);
            throw err;
        },
    );
};

// --- Panggil debug_local_ip -------------------------------------------------
async function probeLocalIp() {
    try {
        const { invoke } = await import('@tauri-apps/api/core');
        const ip = await invoke('debug_local_ip');
        log('ip', ip ? `IP lokal: ${ip}` : 'IP lokal: tidak ada', 'dari debug_local_ip');
    } catch (e) {
        log('ip', 'error', e && e.message ? e.message : String(e));
    }
}

// --- Panggil discover_server ------------------------------------------------
async function probeDiscover() {
    try {
        const { invoke } = await import('@tauri-apps/api/core');
        log('discover', 'memanggil discover_server', 'menunggu...');
        const t0 = performance.now();
        const found = await invoke('discover_server');
        const dt = (performance.now() - t0).toFixed(0);
        log('discover', `hasil: ${found ? found : 'null (tidak ditemukan)'}`, `${dt}ms`);
    } catch (e) {
        log('discover', 'error', e && e.message ? e.message : String(e));
    }
}

probeDiscover();
probeLocalIp();
