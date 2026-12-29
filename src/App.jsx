import { useEffect, useRef, useState } from 'react';
import Controls from './components/Controls.jsx';
import Header from './components/Header.jsx';
import Viewport from './components/Viewport.jsx';
import { useEngine } from './engine/engine.jsx';
import { readerApi } from './api.js';
import { useHashRoute } from './router.jsx';
import { SessionProvider, useSession } from './session.jsx';
import { detectTone } from './wp.js';
import { clearWallpaperCache, fetchWallpaperBlob, getWallpaperBlob } from './wpCache.js';
import { useTheme } from './theme.jsx';
import Browse from './pages/Browse.jsx';
import Catalog from './pages/Catalog.jsx';
import Wallpaper from './pages/Wallpaper.jsx';
import Gate from './pages/Gate.jsx';
import TextShimmer from './components/TextShimmer.jsx';
import Continue from './pages/Continue.jsx';
import History from './pages/History.jsx';
import Menu from './pages/Menu.jsx';
import Notes from './pages/Notes.jsx';
import Playlists from './pages/Playlists.jsx';
import Profile from './pages/Profile.jsx';
import Search from './pages/Search.jsx';
import './index.css';

// Portal viewer: #/ gerbang/menu, #/katalog, #/semua, #/cari, #/baca,
// #/playlist, #/riwayat, #/profil, #/wallpaper, #/tema.
// Design Read: portal baca santri, tenang mengikuti elibrary.
// Dial ENERGY 1 / RHYTHM 1 / MOTION 1.
const demoSource = { title: 'Contoh Kitab', pageCount: 24 };

function Reader({ source, bookId, startPage }) {
    const { token } = useSession();
    const engine = useEngine(source, startPage);
    // Mata = layar hangat saja. Penuh = fullscreen browser beneran.
    // Dua mode terpisah sesuai permintaan.
    const [warm, setWarm] = useState(false);
    const readerRef = useRef(null);
    const [noteOpen, setNoteOpen] = useState(false);
    const [note, setNote] = useState('');
    const [noteSaved, setNoteSaved] = useState(false);

    // Buka buku = catat riwayat + simpan progres (hanya saat masuk akun).
    useEffect(() => {
        if (!token || !bookId) return;
        readerApi(token, 'POST', '/api/v1/reader/history', { id_buku: bookId }).catch(() => {});
        readerApi(token, 'POST', '/api/v1/reader/progress', {
            id_buku: bookId,
            page: startPage || 1,
            status: 'baca',
        }).catch(() => {});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, bookId]);

    // Pindah halaman = simpan halaman terakhir (hanya saat masuk akun).
    useEffect(() => {
        if (!token || !bookId) return;
        const send = () => readerApi(token, 'POST', '/api/v1/reader/progress', {
            id_buku: bookId,
            page: engine.page,
            status: 'baca',
        }).catch(() => {});
        const timer = setTimeout(send, 1500);
        return () => {
            clearTimeout(timer);
            // Flush terakhir saat cleanup (unmount / pindah halaman):
            // progress <1,5 detik sebelum keluar tidak hilang.
            send();
        };
    }, [token, bookId, engine.page]);

    useEffect(() => {
        document.body.style.background = warm ? '#F4ECD8' : '';
        return () => {
            document.body.style.background = '';
        };
    }, [warm]);


    const saveNote = (e) => {
        e.preventDefault();
        const text = note.trim();
        if (!text || !token || !bookId) return;
        readerApi(token, 'POST', '/api/v1/reader/notes', {
            id_buku: bookId,
            page: engine.page,
            catatan: text,
        })
            .then(() => {
                setNote('');
                setNoteSaved(true);
                setTimeout(() => setNoteSaved(false), 2500);
            })
            .catch(() => {});
    };

    if (engine.status === 'loading') {
        return (
            <div className="reader">
                <Header title={engine.title} page={engine.page} pageCount={engine.pageCount} warm={warm} onWarm={() => setWarm((w) => !w)} />
                <main className="reader-viewport">
                    <p className="reader-state">
                        Menyiapkan dokumen{engine.progress !== null && engine.progress !== undefined ? `... ${engine.progress}%` : '...'}
                    </p>
                </main>
            </div>
        );
    }

    if (engine.status === 'error') {
        return (
            <div className="reader">
                <Header title={engine.title} page={engine.page} pageCount={engine.pageCount} warm={warm} onWarm={() => setWarm((w) => !w)} />
                <main className="reader-viewport">
                    <div className="reader-state">
                        <p>Dokumen gagal dibuka{engine.error ? `: ${engine.error}` : '.'}</p>
                        <p className="page-placeholder-sub">Periksa berkasnya lalu muat ulang halaman ini.</p>
                    </div>
                </main>
            </div>
        );
    }

    return (
        <div ref={readerRef} className={warm ? 'reader reading-warm' : 'reader'}>
            <Header
                title={engine.title}
                page={engine.page}
                pageCount={engine.pageCount}
                warm={warm}
                onWarm={() => setWarm((w) => !w)}
            />
            <Viewport page={engine.page} pageCount={engine.pageCount} renderPage={engine.renderPage} onPrev={engine.prev} onNext={engine.next} />
            <Controls
                page={engine.page}
                pageCount={engine.pageCount}
                onPrev={engine.prev}
                onNext={engine.next}
                onGoTo={engine.goTo}
            />
            <div className="note-bar">
                {token && bookId && !noteOpen && (
                    <button type="button" className="btn-outline" onClick={() => setNoteOpen(true)}>
                        Catat halaman ini
                    </button>
                )}
            </div>
            {token && bookId && noteOpen && (
                <div className="note-bar">
                    <form className="note-form" onSubmit={saveNote}>
                        <label className="reader-jump-label" htmlFor="note-text">
                            Catatan halaman {engine.page}
                        </label>
                        <input
                            id="note-text"
                            className="search-input"
                            type="text"
                            placeholder={`Catatan halaman ${engine.page}`}
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                        />
                        <button type="submit" className="btn-solid">
                            Simpan
                        </button>
                    </form>
                    {noteSaved && <p className="reader-state">Noted bro.</p>}
                </div>
            )}
            <footer className="watermark">Copyright © {new Date().getFullYear()} Studio-Alpaca</footer>
        </div>
    );
}

function Shell() {
    const { idleDeadline, stay } = useSession();
    const [idleLeft, setIdleLeft] = useState(0);

    // Hitung mundur banner peringatan (logout jalan di session).
    useEffect(() => {
        if (!idleDeadline) {
            setIdleLeft(0);
            return undefined;
        }
        const tick = () => setIdleLeft(Math.max(0, idleDeadline - Date.now()));
        tick();
        const t = setInterval(tick, 1000);
        return () => clearInterval(t);
    }, [idleDeadline]);    const { path, params, go } = useHashRoute();
    const { token, authed, logout } = useSession();
    const { setTheme } = useTheme();
    // Status masuk bertahan lewat refresh (tokennya pun begitu).
    // Keluar benar = tombol Keluar di Profil (logout menghapus ini).
    const [entered, setEntered] = useState(() => {
        try {
            return sessionStorage.getItem('reader_entered') === '1';
        } catch {
            return false;
        }
    });
    // Masuk = layar shimmer sampai menu benar-benar siap (bukan timer
    // buta): minimal 10 detik + wallpaper sudah termuat. Jadi tidak ada
    // kedip wallpaper bawaan setelah masuk.
    const [entering, setEntering] = useState(false);
    const [booted, setBooted] = useState(false);
    const [settingsDone, setSettingsDone] = useState(false);
    const [imgDone, setImgDone] = useState(true);
    const wpReady = settingsDone && imgDone;

    useEffect(() => {
        if (wpReady) setBooted(true);
    }, [wpReady]);

    const enter = () => {
        if (entered || entering) return;
        setEntering(true);
        setTimeout(() => {
            setEntering(false);
            setEntered(true);
        }, 10000);
        // Pengaman: API/halaman lambat pun maksimal 25 detik.
        setTimeout(() => setBooted(true), 25000);
        try {
            sessionStorage.setItem('reader_entered', '1');
        } catch {
            // abaikan
        }
    };
    // Wallpaper milik akun: 'polos' atau URL foto. Polos = latar putih.
    // Cache lokal agar refresh langsung melukis wallpaper terakhir,
    // bukan putih/polos dulu. Dibersihkan saat keluar (kios bersama).
    const [wallpaper, setWallpaperState] = useState(() => {
        try {
            const c = localStorage.getItem('wallpaper_cache');
            return typeof c === 'string' && c !== '' ? c : 'polos';
        } catch {
            return 'polos';
        }
    });
    // Aset milik viewer (mac.jpg, base.jpg, wallpapers/*) tidak pernah
    // absolut ke elibrary: normalkan URL basi dari sesi lama.
    const setWallpaper = (v) => {
        if (typeof v === 'string') {
            const path = v.includes('://') ? new URL(v).pathname : v;
            if (path === '/mac.jpg' || path === '/base.jpg' || path.startsWith('/wallpapers/')) {
                v = path;
            }
        }
        setWallpaperState(v);
        try {
            localStorage.setItem('wallpaper_cache', v);
        } catch {
            // abaikan
        }
    };
    // Buku yang dibuka: bertahan lewat refresh (kalau tidak, jatuh ke demo).
    const [reading, setReading] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem('reading_book') || 'null');
        } catch {
            return null;
        }
    });

    // Keluar = kembali ke gerbang.
    // Token berganti (kartu lain discan) = ulangi dari konfirmasi,
    // jangan pakai status masuk basi dari sesi sebelumnya.
    const prevToken = useRef(token);
    useEffect(() => {
        if (prevToken.current !== token) {
            prevToken.current = token;
            try {
                // Baca terakhir milik user sebelumnya tidak boleh
                // mengikuti user baru (kios bersama).
                localStorage.removeItem('reading_book');
                setReading(null);
            } catch {
                // abaikan
            }
            if (token) {
                setEntered(false);
                setEntering(false);
                try {
                    sessionStorage.removeItem('reader_entered');
                } catch {
                    // abaikan
                }
            }
        }
    }, [token]);
    useEffect(() => {
        if (!authed) {
            setEntered(false);
            try {
                sessionStorage.removeItem('reader_entered');
            } catch {
                // abaikan
            }
            // Bocoran data antar pengguna kios: bersihkan baca terakhir
            // milik user sebelumnya.
            try {
                localStorage.removeItem('reading_book');
                setReading(null);
            } catch {
                // abaikan
            }
        }
    }, [authed]);

    // Wallpaper akun dimuat saat masuk; tema mengikuti terang-gelapnya.
    // Tanpa toggle manual: foto gelap = mode gelap, foto terang/polos = terang.
    // Booted = pengaturan + gambar wallpaper sudah di tangan.
    useEffect(() => {
        setBooted(false);
        if (!token) {
            setWallpaperState('polos');
            try {
                localStorage.removeItem('wallpaper_cache');
            } catch {
                // abaikan
            }
            clearWallpaperCache();
            setTheme('light');
            setSettingsDone(true);
            return;
        }
        setSettingsDone(false);
        readerApi(token, 'GET', '/api/v1/reader/settings')
            .then((s) => {
                const wp = typeof s.wallpaper === 'string' && s.wallpaper !== '' ? s.wallpaper : 'polos';
                setWallpaper(wp);
                if (wp === 'polos') {
                    setTheme('light');
                } else {
                    detectTone(wp).then((t) => setTheme(t));
                }
                setSettingsDone(true);
            })
            .catch((e) => {
                setSettingsDone(true);
                if (e.unauthorized) logout();
            });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token]);

    // Sumber tampil wallpaper: URL objek dari cache disk bila ada,
    // kalau tidak URL aslinya. Logika (perbandingan, PUT) tetap pakai URL.
    const [wpSrc, setWpSrc] = useState(wallpaper);
    useEffect(() => {
        if (wallpaper === 'polos') {
            setWpSrc('polos');
            return;
        }
        let live = true;
        let obj = null;
        getWallpaperBlob(wallpaper)
            .then(async (blob) => {
                if (!live) return;
                if (blob) {
                    obj = URL.createObjectURL(blob);
                    setWpSrc(obj);
                }
                const fresh = await fetchWallpaperBlob(wallpaper);
                if (!live) return;
                if (!fresh) {
                    if (!blob) setWpSrc(wallpaper);
                    return;
                }
                if (obj) URL.revokeObjectURL(obj);
                obj = URL.createObjectURL(fresh);
                setWpSrc(obj);
            })
            .catch(() => {
                if (live) setWpSrc(wallpaper);
            });
        return () => {
            live = false;
            if (obj) URL.revokeObjectURL(obj);
        };
    }, [wallpaper]);
    const fallbackWp = () => {
        setWallpaperState('/mac.jpg');
        setTheme('dark');
        try {
            localStorage.setItem('wallpaper_cache', '/mac.jpg');
        } catch {
            // abaikan
        }
        setImgDone(true);
    };
    useEffect(() => {
        if (wpSrc === 'polos') {
            setImgDone(true);
            return;
        }
        let live = true;
        setImgDone(false);
        const img = new Image();
        img.onload = () => {
            if (!live) return;
            if (img.naturalWidth > 0) setImgDone(true);
            else fallbackWp();
        };
        img.onerror = () => {
            if (live) fallbackWp();
        };
        img.src = wpSrc;
        return () => {
            live = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [wpSrc]);

    // Pengaman refresh: tanpa enter(), boot tetap dibatasi 25 detik.
    useEffect(() => {
        const t = setTimeout(() => setBooted(true), 25000);
        return () => clearTimeout(t);
    }, []);

    const openBook = (book, startPage) => {
        const next = { id: book.id, title: book.title, file: book.file || null, startPage: startPage || 1 };
        setReading(next);
        try {
            localStorage.setItem('reading_book', JSON.stringify(next));
        } catch {
            // abaikan
        }
        go('/baca');
    };

    const authedRoute = (el) => {
        if (!authed || !entered) return null;
        return el;
    };
    // Guard dulu di render, redirect ke rute aman setelah render
    // (mutasi hash tidak boleh terjadi di fase render). Hanya rute
    // terlindungi; tamu tetap boleh membuka katalog/semua/cari.
    useEffect(() => {
        const protectedPath = ['/playlist', '/lanjutkan', '/riwayat', '/profil', '/catatan', '/wallpaper', '/baca'];
        if ((!authed || !entered) && protectedPath.includes(path)) go('/');
    }, [authed, entered, path, go]);

    let page = null;
    if (path === '/katalog') page = <Catalog go={go} />;
    else if (path === '/semua') page = <Browse params={params} go={go} />;
    else if (path === '/cari') page = <Search onRead={openBook} />;
    else if (path === '/baca') {
        const source = reading
            ? { ...demoSource, title: reading.title, fileUrl: reading.file }
            : demoSource;
        page = authedRoute(
            <Reader
                key={reading?.id || 'demo'}
                source={source}
                bookId={reading?.id || null}
                startPage={reading?.startPage || 1}
            />,
        );
    } else if (path === '/playlist')
        page = authedRoute(<Playlists onRead={openBook} />);
    else if (path === '/lanjutkan')
        page = authedRoute(<Continue onRead={openBook} />);
    else if (path === '/riwayat')
        page = authedRoute(<History onRead={openBook} />);
    else if (path === '/profil') page = authedRoute(<Profile />);
    else if (path === '/catatan') page = authedRoute(<Notes />);
    else if (path === '/wallpaper')
        page = authedRoute(
            <Wallpaper wallpaper={wallpaper} wpSrc={wpSrc} setWallpaper={setWallpaper} />,
        );
    else if (!authed) page = <Gate onEnter={enter} />;
    else if (!entered && !entering) page = <Gate onEnter={enter} />;
    else if (entering || !booted)
        page = (
            <div className="reader entering-black">
                <main className="portal">
                    <TextShimmer>Preparing...</TextShimmer>
                </main>
            </div>
        );
    else page = (
        <Menu
            onRead={openBook}
            wallpaper={wallpaper}
            wpSrc={wpSrc}
            setWallpaper={setWallpaper}
            route={path}
            onLock={() => {
                try {
                    sessionStorage.removeItem('reader_entered');
                } catch {
                    // abaikan
                }
                try {
                    localStorage.removeItem('reading_book');
                } catch {
                    // abaikan
                }
                setReading(null);
                setEntered(false);
                go('/');
            }}
        />
    );

    const idleM = Math.floor(idleLeft / 60000);
    const idleS = Math.floor((idleLeft % 60000) / 1000);

    return (
        <>
            {page}
            {idleDeadline > 0 && (
                <div className="idle-banner" role="alert">
                    <span>
                        Masih di sana? Keluar otomatis dalam {idleM}:{String(idleS).padStart(2, '0')}.
                    </span>
                    <button type="button" className="idle-stay" onClick={stay}>
                        Tetap masuk
                    </button>
                </div>
            )}
        </>
    );
}

export default function App() {
    return (
        <SessionProvider>
            <Shell />
        </SessionProvider>
    );
}
