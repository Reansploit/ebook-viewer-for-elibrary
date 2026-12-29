import { useEffect, useState } from 'react';
import { api } from '../api.js';
import BookCard from '../components/BookCard.jsx';
import NetState from '../components/NetState.jsx';
import { useReaderMarks } from '../readerMarks.js';
import CategoryChips from '../components/CategoryChips.jsx';
import Pagination from '../components/Pagination.jsx';
import SearchBox from '../components/SearchBox.jsx';
import Footer from '../components/Footer.jsx';
import ViewerHeader from '../components/ViewerHeader.jsx';

// Semua buku: saring kategori + kata kunci + paginasi server 20/halaman.
export default function Browse({ params, go }) {
    const { votes, sendVote } = useReaderMarks();
    const kategori = params.get('kategori') || '';
    const q = params.get('q') || '';
    const [page, setPage] = useState(1);
    const [data, setData] = useState(null);
    const [categories, setCategories] = useState([]);
    const [library, setLibrary] = useState('Perpustakaan WBS');
    const [logo, setLogo] = useState(null);
    const [error, setError] = useState(null);
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        setPage(1);
    }, [kategori, q]);

    useEffect(() => {
        setError(null);
        let live = true;
        api
            .all({ q, kategori, page, digital: '0' })
            .then((d) => {
                if (!live) return;
                setData(d);
                if (d.data && categories.length === 0) {
                    api.catalog().then((c) => {
                        setCategories(c.categories || []);
                        if (c.library) setLibrary(c.library);
                        if (c.logo) setLogo(c.logo);
                    }).catch(() => {});
                }
            })
            .catch((e) => {
                if (live) setError(e);
            });
        return () => {
            live = false;
        };
    }, [q, kategori, page, reloadKey]);

    const withParams = (patch) => {
        const p = new URLSearchParams({ q, kategori, ...patch });
        for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
        const s = p.toString();
        return `#/semua${s ? `?${s}` : ''}`;
    };

    return (
        <div className="reader">
            <ViewerHeader library={library} backTo="/katalog" backLabel="Katalog" right="Buku fisik" logo={logo} />
            <main className="page">
                <SearchBox
                    initial={q}
                    placeholder="Ketik judul, pengarang, atau ID buku"
                    onSubmit={(v) => go(`/semua${v ? `?q=${encodeURIComponent(v)}` : ''}`)}
                />
                <CategoryChips
                    categories={categories}
                    activeId={kategori}
                    makeHref={(id) => withParams({ kategori: id })}
                />
                {error && <NetState error={error} onRetry={() => setReloadKey((k) => k + 1)} />}
                {data && data.data.length === 0 && (
                    <div className="reader-state">
                        <p>Tidak ada buku yang cocok.</p>
                        <p className="page-placeholder-sub">Ubah kata kunci atau kategorinya.</p>
                    </div>
                )}
                {data && data.data.length > 0 && (
                    <>
                        <div className="book-grid">
                            {data.data.map((b) => (
                                <BookCard
                                        key={b.id}
                                        book={b}
                                        myVote={votes[b.id] || 0}
                                        onVote={(id, v) =>
                                            sendVote(id, v, (bid, likes, dislikes) =>
                                                setData((d) =>
                                                    d ? { ...d, data: d.data.map((x) => (x.id === bid ? { ...x, likes, dislikes } : x)) } : d,
                                                ),
                                            )
                                        }
                                    />
                            ))}
                        </div>
                        <Pagination page={data.current_page} lastPage={data.last_page} onGo={setPage} />
                    </>
                )}
            </main>
            <Footer />
        </div>
    );
}
