# Aplikasi Tauri (Ebook Viewer)

Cangkang desktop untuk viewer. Web **dibundel ke dalam installer**
(`frontendDist` berupa path lokal `../dist`), jadi frontend berjalan
lokal di setiap PC reviewer — tidak perlu menyediakan server frontend
di LAN, dan tidak perlu port 3005. Karena web ikut di-embed, setiap
perubahan frontend harus di-build ulang dan dikirim sebagai update
cangkang melalui updater.

## Arsitektur

- `src-tauri/tauri.conf.json` → `build.frontendDist` = `../dist` (lokal,
  dibundel ke installer NSIS).
- API viewer → `src/api.js`; `VITE_API_URL` default
  `http://192.168.4.236:8000` (backend elibrary di PC admin). Ini yang
  dilewati ke jaringan, bukan frontend.
- Update cangkang: plugin updater, dicek diam-diam tiap start,
  dipasang dan berlaku pada peluncuran berikutnya.
- Target: Windows (NSIS). Build lewat GitHub Actions, bukan PC dev.

## Ganti URL API viewer

Bawaan di `src/api.js`: `http://192.168.4.236:8000` (PC admin tempat
library elibrary + panel jalan).

- Cara cepat: isi repo variable `VITE_API_URL` di GitHub
  (Settings → Secrets and variables → Actions → Variables). Workflow
  menambahkan ke `.env` waktu `npm ci` + `npm run build` agar Vite
  membakannya ke hasil build.
- Cara manual: buat `.env` dari `.env.example`, ubah `VITE_API_URL`,
  lalu `npm run build` + `npm run tauri:build`.
- Jika IP server admin berubah, ubah `VITE_API_URL` + build ulang +
  kirim update cangkang via updater.

## Kunci updater (sekali saja)

Jalankan di PC yang ada Node (boleh PC dev):

```bash
npx tauri signer generate -w $HOME/.tauri-ebook-viewer.key
```

Isi password saat diminta, lalu:

1. Salin **public key** ke `plugins.updater.pubkey`
   di `src-tauri/tauri.conf.json` (ganti `ISI_DENGAN_PUBLIC_KEY`).
2. Simpan **isi file `.key`** ke GitHub secret `TAURI_PRIVATE_KEY`,
   passwordnya ke `TAURI_PRIVATE_KEY_PASSWORD`.
3. Commit config, push. Jangan commit file `.key` (sudah di gitignore).

Tanpa kunci ini build tetap jalan, tapi artefak updater tidak
ditandatangani dan auto-update cangkang tidak aktif.

## Rilis cangkang baru

```bash
git tag tauri-v0.2.0
git push origin tauri-v0.2.0
```

Workflow `Tauri Release` membangun installer + `latest.json`,
menyimpannya sebagai **draft release** di GitHub. Periksa,
lalu Publish. Klien mengambil update dari:

```
https://github.com/Reansploit/ebook-viewer-for-elibrary/releases/latest/download/latest.json
```

Versi config + Cargo disamakan otomatis dari nama tag.

## Build lokal (di PC lain / server)

1. Install Rust stable (rustup) + Node 24.
2. `npm ci`
3. `npm run tauri:build` (butuh kunci hanya untuk updater bertanda).
4. Installer: `src-tauri/target/release/bundle/nsis/`.

WebView2 sudah bawaan Windows 10/11, tidak perlu install.

## Dev lokal

`npm run tauri:dev` (perlu Rust). Jendela memuat `devUrl`
(Vite dev server), bukan URL server.

## Troubleshooting

- Jendela putih/kosong: URL viewer salah atau server mati.
  Cek URL itu di browser biasa dulu.
- Fullscreen: `app.windows[0].fullscreen` di `tauri.conf.json`.
- Mode kios (kunci Alt+F4, Task Manager, chord keluar): `docs/KIOSK.md`.
- Updater wajib HTTPS untuk endpoint: GitHub Releases sudah HTTPS,
  jadi aman walau konten viewer-nya HTTP LAN.
