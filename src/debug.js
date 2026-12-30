// Debug-only logger: mencatat setiap interaksi jaringan + hasil discover_server,
// untuk ditampilkan di panel dalam aplikasi (DebugPanel). Bukan bagian produksi.
// File ini ada di branch `debug` saja, jangan dicampur ke main.
const MAX = 300;
const buf = [];
let seq = 0;

export function log(kind, message, detail = '') {
    buf.push({ id: ++seq, ts: Date.now(), kind, message, detail });
    if (buf.length > MAX) buf.splice(0, buf.length - MAX);
}

export function entries() {
    return buf;
}

export function clear() {
    buf.length = 0;
}
