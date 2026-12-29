// Server palsu untuk mengecek UI ebook-viewer tanpa backend beneran.
// Jalankan:  node mock-server.mjs
// Lalu jalankan aplikasi Tauri; auto-discover akan menemukan server ini
// di LAN (scan subnet /24 termasuk IP laptop sendiri).
//
// Semua data di memori (hilang saat server dimatikan). Hanya untuk cek
// tampilan/alur, bukan data nyata.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 8000;
const FILES_DIR = path.join(process.cwd(), 'vendor', 'reo-engine', 'examples', 'pdf-url-reader', 'public');
// URL absolut supaya bisa diambil dari mana pun (vite preview / tauri).
const PDF_URL = `http://localhost:${PORT}/files/contoh.pdf`;

const cards = [
    { rfid: '1111', name: 'Santri Satu', memberId: 1, class: 'XII-1', gender: 'L' },
    { rfid: '2222', name: 'Santri Dua', memberId: 2, class: 'XII-2', gender: 'P' },
];

const books = [
    { id: 1, title: 'Kitab Kuning - Pemula', author: 'Ustadz A', kategori: 'Agama', location: 'Rak A-1', file: PDF_URL, stock: 3, remaining: 3, likes: 12, dislikes: 1 },
    { id: 2, title: 'Sejarah Nusantara', author: 'Penulis B', kategori: 'Sejarah', location: 'Rak B-2', file: null, stock: 5, remaining: 5, likes: 7, dislikes: 0 },
    { id: 3, title: 'Puisi Harian', author: 'Penulis C', kategori: 'Sastra', location: 'Rak C-3', file: PDF_URL, stock: 2, remaining: 1, likes: 5, dislikes: 2 },
    { id: 4, title: 'Matematika Dasar', author: 'Penulis D', kategori: 'Pelajaran', location: 'Rak D-4', file: null, stock: 1, remaining: 0, likes: 3, dislikes: 0 },
    { id: 5, title: 'Cerita Rakyat', author: 'Penulis E', kategori: 'Sastra', location: 'Rak E-5', file: PDF_URL, stock: 4, remaining: 4, likes: 9, dislikes: 0 },
];

const progress = [
    { id_buku: 1, status: 'baca', page: 12, book: books[0] },
    { id_buku: 5, status: 'baca', page: 3, book: books[4] },
];
const history = [
    { id: 101, book: books[0], at: new Date().toISOString(), page: 12 },
    { id: 102, book: books[2], at: new Date(Date.now() - 86400000).toISOString(), page: 1 },
];
// Settings akun (wallpaper). PUT harus mengembalikan JSON berisi
// wallpaper terbaru — frontend membaca data.wallpaper, 204 kosong
// membuat UI tidak berubah sama sekali.
let settings = { wallpaper: 'polos' };
// Foto custom terunggah: disimpan di memori, dilayani via /files/.
const uploads = new Map(); // 'wp-<n>.<ext>' -> { data, type }
let nextUpload = 1;

const notes = [];
let nextNoteId = 1;
const lists = [{ id: 'list-1', name: 'Favorit', count: 2 }];
const listItems = { 'list-1': [books[0], books[2]] };
const saves = [books[1]];
const votes = {}; // memberId -> { bookId: 1|-1 }

function json(res, code, body) {
    const b = JSON.stringify(body);
    res.writeHead(code, {
        'Content-Type': 'application/json',
        'Content-Length': String(Buffer.byteLength(b)),
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    });
    res.end(b);
}

function readBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => resolve(Buffer.concat(chunks).toString()));
        req.on('error', reject);
    });
}

const server = http.createServer(async (req, res) => {
    console.log(`${req.method} ${req.url} dari ${req.socket.remoteAddress}`);
    if (req.method === 'OPTIONS') {
        res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        });
        res.end();
        return;
    }
    const url = new URL(req.url, `http://${req.headers.host}`);
    const pathName = url.pathname;
    const search = url.searchParams;

    // ---------- File statis (PDF contoh untuk tes mode baca) ----------
    if (pathName === '/files/contoh.pdf' && req.method === 'GET') {
        const file = path.join(FILES_DIR, 'contoh.pdf');
        if (fs.existsSync(file)) {
            const data = fs.readFileSync(file);
            res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': String(data.length), 'Access-Control-Allow-Origin': '*' });
            res.end(data);
        } else {
            json(res, 404, { error: 'contoh.pdf tidak ditemukan di vendor' });
        }
        return;
    }

    // ---------- Katalog (publik) ----------
    if (pathName === '/api/v1/katalog' && req.method === 'GET') {
        json(res, 200, {
            library: 'Perpustakaan Demo',
            logo: null,
            // Frontend (CategoryChips) harap objek {id, name}, bukan string.
            categories: ['Agama', 'Sejarah', 'Sastra', 'Pelajaran'].map((n) => ({ id: n, name: n })),
            featured: books.slice(0, 3),
            total: books.length,
        });
        return;
    }
    if (pathName === '/api/v1/katalog/semua' && req.method === 'GET') {
        const page = Number(search.get('page')) || 1;
        const perPage = 20;
        const q = (search.get('q') || '').toLowerCase();
        let filtered = books.filter((b) => !q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q));
        if (search.get('kategori')) filtered = filtered.filter((b) => b.kategori === search.get('kategori'));
        if (search.get('digital') === '1') filtered = filtered.filter((b) => b.file);
        const start = (page - 1) * perPage;
        // Shape paginator ala backend asli: Browse.jsx baca data/current_page/last_page.
        json(res, 200, {
            data: filtered.slice(start, start + perPage),
            current_page: page,
            last_page: Math.max(1, Math.ceil(filtered.length / perPage)),
            total: filtered.length,
        });
        return;
    }
    if (pathName === '/api/v1/katalog/cari' && req.method === 'GET') {
        const q = (search.get('q') || '').toLowerCase();
        json(res, 200, { books: books.filter((b) => !q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)) });
        return;
    }

    // ---------- Reader login ----------
    if (pathName === '/api/v1/reader/login' && req.method === 'POST') {
        const body = JSON.parse(await readBody(req) || '{}');
        await new Promise((r) => setTimeout(r, 300)); // rasa jaringan
        const card = cards.find((c) => c.rfid === body.rfid);
        if (!card) {
            res.writeHead(400, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
            res.end(JSON.stringify({ message: 'Kartu tidak dikenal.' }));
            return;
        }
        json(res, 200, {
            token: `demo-token-${card.memberId}`,
            member: { id: card.memberId, name: card.name, rfid: card.rfid, class: card.class, gender: card.gender },
        });
        return;
    }
    if (pathName === '/api/v1/reader/logout' && req.method === 'POST') {
        res.writeHead(204, { 'Access-Control-Allow-Origin': '*' });
        res.end();
        return;
    }

    // ---------- Wallpaper custom (file upload) ----------
    if (/^\/files\/wp-\d+\.\w+$/.test(pathName) && req.method === 'GET') {
        const up = uploads.get(pathName.slice('/files/'.length));
        if (!up) {
            json(res, 404, { error: 'wallpaper tidak ada (demo mock)' });
            return;
        }
        res.writeHead(200, {
            'Content-Type': up.type,
            'Content-Length': String(up.data.length),
            'Access-Control-Allow-Origin': '*',
        });
        res.end(up.data);
        return;
    }

    // ---------- Settings / wallpaper ----------
    if (pathName === '/api/v1/reader/settings' && req.method === 'GET') {
        json(res, 200, { wallpaper: settings.wallpaper });
        return;
    }
    if (pathName === '/api/v1/reader/settings' && req.method === 'PUT') {
        const body = JSON.parse(await readBody(req) || '{}');
        if (typeof body.wallpaper === 'string' && body.wallpaper !== '') settings.wallpaper = body.wallpaper;
        json(res, 200, { wallpaper: settings.wallpaper });
        return;
    }
    if (pathName === '/api/v1/reader/wallpaper' && req.method === 'POST') {
        const raw = Buffer.concat(await (async () => {
            const chunks = [];
            for await (const c of req) chunks.push(c);
            return chunks;
        })());
        // multipart/form-data sederhana: ambil bagian bernama "photo".
        const boundary = `--${(req.headers['content-type'] || '').split('boundary=')[1] || ''}`;
        const match = raw
            .toString('binary')
            .split(boundary)
            .find((p) => /name="photo"/.test(p));
        if (!match) {
            json(res, 400, { message: 'Field photo tidak ada.' });
            return;
        }
        const headerEnd = match.indexOf('\r\n\r\n');
        const fileType = /Content-Type:\s*(\S+)/i.exec(match)?.[1] || 'image/jpeg';
        const data = Buffer.from(match.slice(headerEnd + 4).replace(/\r\n$/, ''), 'binary');
        const name = `wp-${nextUpload++}.${fileType.split('/')[1] || 'jpg'}`;
        uploads.set(name, { data, type: fileType });
        settings.wallpaper = `${PDF_URL.replace(/\/files\/.*$/, '')}/files/${name}`;
        json(res, 200, { wallpaper: settings.wallpaper });
        return;
    }
    if (pathName === '/api/v1/reader/wallpaper' && req.method === 'DELETE') {
        settings.wallpaper = 'polos';
        json(res, 200, { wallpaper: 'polos' });
        return;
    }

    // ---------- History / progress / notes ----------
    if (pathName === '/api/v1/reader/history' && req.method === 'GET') {
        json(res, 200, { history });
        return;
    }
    if (pathName === '/api/v1/reader/history' && req.method === 'POST') {
        const body = JSON.parse(await readBody(req) || '{}');
        const book = books.find((b) => b.id === Number(body.id_buku));
        if (book) history.unshift({ id: Date.now(), book, at: new Date().toISOString(), page: 1 });
        res.writeHead(204, { 'Access-Control-Allow-Origin': '*' });
        res.end();
        return;
    }
    if (pathName === '/api/v1/reader/progress' && req.method === 'GET') {
        json(res, 200, { progress });
        return;
    }
    if (pathName === '/api/v1/reader/progress' && req.method === 'POST') {
        const body = JSON.parse(await readBody(req) || '{}');
        const book = books.find((b) => b.id === Number(body.id_buku));
        const row = progress.find((p) => p.id_buku === Number(body.id_buku));
        if (book) {
            if (row) {
                if (body.page !== undefined) row.page = Number(body.page);
                if (body.status) row.status = body.status;
            } else {
                progress.push({ id_buku: book.id, status: body.status || 'baca', page: Number(body.page) || 1, book });
            }
        }
        res.writeHead(204, { 'Access-Control-Allow-Origin': '*' });
        res.end();
        return;
    }
    if (pathName === '/api/v1/reader/notes' && req.method === 'GET') {
        json(res, 200, { notes });
        return;
    }
    if (pathName === '/api/v1/reader/notes' && req.method === 'POST') {
        const body = JSON.parse(await readBody(req) || '{}');
        const n = { id: nextNoteId++, ...body, createdAt: new Date().toISOString() };
        notes.push(n);
        json(res, 200, n);
        return;
    }
    if (/^\/api\/v1\/reader\/notes\/\d+$/.test(pathName) && req.method === 'DELETE') {
        const id = Number(pathName.split('/').pop());
        const i = notes.findIndex((n) => n.id === id);
        if (i >= 0) notes.splice(i, 1);
        res.writeHead(204, { 'Access-Control-Allow-Origin': '*' });
        res.end();
        return;
    }

    // ---------- Lists / playlist ----------
    if (pathName === '/api/v1/reader/lists' && req.method === 'GET') {
        json(res, 200, { lists });
        return;
    }
    if (pathName === '/api/v1/reader/lists' && req.method === 'POST') {
        const list = { id: `list-${Date.now()}`, name: 'Baru', count: 0 };
        lists.push(list);
        json(res, 200, list);
        return;
    }
    const mList = pathName.match(/^\/api\/v1\/reader\/lists\/([^/]+)$/);
    if (mList && req.method === 'GET') {
        const id = mList[1];
        json(res, 200, { id, items: listItems[id] || [] });
        return;
    }
    if (mList && req.method === 'DELETE') {
        const id = mList[1];
        const i = lists.findIndex((l) => l.id === id);
        if (i >= 0) lists.splice(i, 1);
        delete listItems[id];
        res.writeHead(204, { 'Access-Control-Allow-Origin': '*' });
        res.end();
        return;
    }
    const mItem = pathName.match(/^\/api\/v1\/reader\/lists\/([^/]+)\/items\/([^/]+)$/);
    if (mItem && req.method === 'DELETE') {
        const id = mItem[1];
        const bookId = Number(mItem[2]);
        listItems[id] = (listItems[id] || []).filter((b) => b.id !== bookId);
        res.writeHead(204, { 'Access-Control-Allow-Origin': '*' });
        res.end();
        return;
    }
    const mListItem = pathName.match(/^\/api\/v1\/reader\/lists\/([^/]+)\/items\/([^/]+)$/);
    if (mListItem && req.method === 'POST') {
        const listId = mListItem[1];
        const bookId = Number(mListItem[2]);
        const book = books.find((b) => b.id === bookId);
        if (!book) {
            json(res, 404, { error: 'buku tidak ada (demo mock)' });
            return;
        }
        if (!listItems[listId]) listItems[listId] = [];
        if (!listItems[listId].some((b) => b.id === bookId)) listItems[listId].push(book);
        res.writeHead(201, { 'Access-Control-Allow-Origin': '*' });
        res.end(JSON.stringify({ ok: true }));
        return;
    }

    // ---------- Saves ----------
    if (pathName === '/api/v1/reader/saves' && req.method === 'GET') {
        json(res, 200, { saves });
        return;
    }
    if (pathName === '/api/v1/reader/saves' && req.method === 'POST') {
        const body = JSON.parse(await readBody(req) || '{}');
        const book = books.find((b) => b.id === Number(body.id_buku));
        if (book && !saves.some((b) => b.id === book.id)) saves.push(book);
        json(res, 200, { ok: true });
        return;
    }
    const mSave = pathName.match(/^\/api\/v1\/reader\/saves\/([^/]+)$/);
    if (mSave && req.method === 'DELETE') {
        const bookId = Number(mSave[1]);
        const i = saves.findIndex((b) => b.id === bookId);
        if (i >= 0) saves.splice(i, 1);
        res.writeHead(204, { 'Access-Control-Allow-Origin': '*' });
        res.end();
        return;
    }

    // ---------- Votes ----------
    if (pathName === '/api/v1/reader/votes' && req.method === 'GET') {
        json(res, 200, { votes: votes['1'] || {} });
        return;
    }
    if (pathName === '/api/v1/reader/vote' && req.method === 'POST') {
        const body = JSON.parse(await readBody(req) || '{}');
        const bookId = String(body.id_buku);
        const book = books.find((b) => b.id === Number(bookId));
        if (!book) {
            json(res, 404, { error: 'buku tidak ada (demo mock)' });
            return;
        }
        const mine = votes['1'] || {};
        const prev = mine[bookId];
        mine[bookId] = body.vote === 0 ? undefined : body.vote;
        votes['1'] = mine;
        let likes = 0, dislikes = 0;
        for (const v of Object.values(mine)) { if (v === 1) likes++; else if (v === -1) dislikes++; }
        book.likes = likes; book.dislikes = dislikes;
        json(res, 200, { likes, dislikes });
        return;
    }

    json(res, 404, { error: 'not found (demo mock)' });
});

// Ikat ke 0.0.0.0 (IPv4 semua interface) — auto-discover Tauri scan IPv4,
// dan localhost/127.0.0.1 tetap dilayani server Laravel yang memegan slot itu.
server.listen(PORT, '0.0.0.0', () => {
    console.log(`Mock server berjalan di http://localhost:${PORT}`);
    console.log('Kartu RFID untuk tes: 1111 (Santri Satu), 2222 (Santri Dua).');
    console.log('Jalankan aplikasi Tauri — auto-discover akan menemukan server ini.');
});
