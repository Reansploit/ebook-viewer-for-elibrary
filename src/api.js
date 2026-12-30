// Akses API katalog elibrary. Basis URL dari env build (VITE_API_URL),
// default server admin (PC tempat elibrary + panel jalan). Semua endpoint
// publik + throttle di sisi elibrary.
let BASE = (import.meta.env.VITE_API_URL || 'http://192.168.4.236:8000').replace(/\/+$/, '');

// Saat berjalan di aplikasi Tauri (bukan dev mode), cari server elibrary di LAN
// sendiri (command Rust `discover_server`) dan pakai alamat yang ditemukan.
// Pencarian jalan di belakang dan TIDAK memblokir fetch: request pertama langsung
// pakai BASE default, BASE diperbarui begitu server ditemukan (atau lewat
// rediscover() setelah fetch gagal). Batas waktu 8 detik per pencarian.
const discoverTimeout = (ms) =>
    new Promise((_, rej) => setTimeout(() => rej(new Error('discover timeout')), ms));

let discovered = false;

async function discover() {
    if (discovered) return;
    try {
        const { invoke } = await import('@tauri-apps/api/core');
        const found = await Promise.race([
            invoke('discover_server'),
            discoverTimeout(8000),
        ]);
        if (found) {
            BASE = found.replace(/\/+$/, '');
            discovered = true;
        }
    } catch {
        // Bukan aplikasi Tauri / tidak ada server di LAN: pakai default.
    }
}

// Pencarian pertama langsung dijalankan di belakang.
void discover();

// Coba ulang pemindaian server (digunakan setelah gagal fetch, agar server yang baru
// nyala setelah aplikasi dibuka tetap terdeteksi tanpa perlu restart aplikasi).
const rediscover = discover;

// Debug-only: set BASE manual (dipakai oleh panel debug bila discover
// gagal). Kalau `discover()` sudah menemukan server, BASE otomatis berganti;
// set manual hanya berlaku jika discovery belum/ gagal.
export function setBase(url) {
    BASE = String(url || '').trim().replace(/\/+$/, '');
}

async function get(path, params = {}) {
    // Tidak nunggu ready (discover): fetch langsung pakai BASE saat ini.
    // Kalau gagal, coba rediscover lalu retry.
    const buildUrl = () => {
        const url = new URL(BASE + path);
        for (const [k, v] of Object.entries(params)) {
            if (v !== '' && v !== null && v !== undefined) url.searchParams.set(k, v);
        }
        return url;
    };
    const doFetch = async () => {
        const res = await fetch(buildUrl().toString(), { headers: { Accept: 'application/json' } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
    };
    try {
        return await doFetch();
    } catch {
        // Server mungkin belum terdeteksi saat pertama kali: coba discover ulang,
        // lalu coba fetch sekali lagi dengan BASE yang mungkin sudah berubah.
        await rediscover();
        try {
            return await doFetch();
        } catch (err2) {
            throw netError(err2);
        }
    }
}

// Gagal jaringan (fetch melempar TypeError) dibedakan dari galat server
// agar halaman bisa menulis "tidak ada koneksi" dengan jujur.
export function netError(err) {
    if (err instanceof TypeError) {
        const offline = new Error('Tidak ada koneksi ke server.');
        offline.offline = true;
        offline.cause = err;
        return offline;
    }
    return err;
}

export const api = {
    catalog: () => get('/api/v1/katalog'),
    all: ({ q = '', kategori = '', page = 1, digital = '' } = {}) => get('/api/v1/katalog/semua', { q, kategori, page, digital }),
    search: (q, digital = '') => get('/api/v1/katalog/cari', { q, digital }),

    readerLogin: async (rfid, signal) => {
        // Tidak nunggu ready (discover): fetch langsung pakai BASE saat ini.
        // Kalau gagal, coba rediscover lalu retry.
        let res;
        try {
            res = await fetch(BASE + '/api/v1/reader/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({ rfid }),
                signal,
            });
        } catch {
            await rediscover();
            try {
                res = await fetch(BASE + '/api/v1/reader/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                    body: JSON.stringify({ rfid }),
                    signal,
                });
            } catch (err2) {
                throw netError(err2);
            }
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
        return data;
    },
    logout: async (token) => {
        return fetch(BASE + '/api/v1/reader/logout', {
            method: 'POST',
            headers: { ...authHeader(token), Accept: 'application/json' },
        }).catch(() => {});
    },
};

function authHeader(token) {
    return { Authorization: `Bearer ${token}` };
}

export async function uploadWallpaper(token, file) {
    const form = new FormData();
    form.append('photo', file);
    const res = await fetch(BASE + '/api/v1/reader/wallpaper', {
        method: 'POST',
        headers: { ...authHeader(token), Accept: 'application/json' },
        body: form,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
    return data;
}

export async function deleteWallpaper(token) {
    const res = await fetch(BASE + '/api/v1/reader/wallpaper', {
        method: 'DELETE',
        headers: { ...authHeader(token), Accept: 'application/json' },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
    return data;
}

// Panggilan akun (butuh token). GET/POST/PUT/DELETE sederhana.
// Tidak nunggu ready (discover): fetch langsung pakai BASE saat ini;
// kalau gagal, coba rediscover lalu retry.
export async function readerApi(token, method, path, body) {
    let res;
    try {
        res = await fetch(BASE + path, {
            method,
            headers: {
                ...authHeader(token),
                Accept: 'application/json',
                ...(body ? { 'Content-Type': 'application/json' } : {}),
            },
            ...(body ? { body: JSON.stringify(body) } : {}),
        });
    } catch {
        await rediscover();
        try {
            res = await fetch(BASE + path, {
                method,
                headers: {
                    ...authHeader(token),
                    Accept: 'application/json',
                    ...(body ? { 'Content-Type': 'application/json' } : {}),
                },
                ...(body ? { body: JSON.stringify(body) } : {}),
            });
        } catch (err2) {
            throw netError(err2);
        }
    }
    if (res.status === 401) {
        const err = new Error('Sesi berakhir, masuk lagi.');
        err.unauthorized = true;
        throw err;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
    return data;
}
