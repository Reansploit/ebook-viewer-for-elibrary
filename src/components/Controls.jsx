import { useEffect, useState } from 'react';

// Kontrol pindah halaman, selalu terlihat di bawah viewport karena dipakai
// terus-menerus. Tombol mati di ujung (halaman 1 / terakhir).
export default function Controls({ page, pageCount, onPrev, onNext, onGoTo }) {
    const [draft, setDraft] = useState(String(page));
    // Input "Ke halaman" selalu ikut halaman sekarang (Maju/Mundur/swipe).
    useEffect(() => setDraft(String(page)), [page]);

    const submit = (e) => {
        e.preventDefault();
        onGoTo(draft);
        setDraft(String(Math.min(pageCount, Math.max(1, Number(draft) || 1))));
    };

    return (
        <nav className="reader-controls" aria-label="Navigasi halaman">
            <button type="button" onClick={onPrev} disabled={page <= 1} aria-label="Halaman sebelumnya">
                Mundur
            </button>
            <form className="reader-jump" onSubmit={submit}>
                <label className="reader-jump-label" htmlFor="page-input">
                    Ke halaman
                </label>
                <input
                    id="page-input"
                    className="reader-jump-input"
                    type="number"
                    min={1}
                    max={pageCount}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                />
                <span className="reader-jump-total">dari {pageCount}</span>
            </form>
            <button
                type="button"
                onClick={onNext}
                disabled={page >= pageCount}
                aria-label="Halaman berikutnya"
            >
                Maju
            </button>
        </nav>
    );
}
