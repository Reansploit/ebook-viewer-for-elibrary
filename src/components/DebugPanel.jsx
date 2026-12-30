// Debug-only panel: menampilkan log jaringan + input IP server manual.
// Inline style supaya index.css (produksi) tidak berubah.
import { useEffect, useState } from 'react';
import { entries } from '../debug.js';
import { setBase } from '../api.js';
import { log } from '../debug.js';

export function DebugPanel() {
    const [, setTick] = useState(0);
    const [ipValue, setIpValue] = useState('');
    const [setStatus, setSetStatus] = useState('');
    useEffect(() => {
        const t = setInterval(() => setTick((x) => x + 1), 500);
        return () => clearInterval(t);
    }, []);
    const items = entries();

    const handleSet = () => {
        const url = ipValue.trim();
        if (!url) return;
        setBase(url);
        log('base', `BASE di-set manual: ${url}`);
        setSetStatus(`sudah pakai ${url}`);
        setTimeout(() => setSetStatus(''), 4000);
    };

    return (
        <div id="debug-panel" style={{
            position: 'fixed',
            top: 8,
            right: 8,
            width: 420,
            maxHeight: 360,
            overflow: 'auto',
            background: 'rgba(0,0,0,0.85)',
            color: '#fff',
            fontFamily: 'monospace',
            fontSize: 11,
            padding: 8,
            borderRadius: 6,
            zIndex: 9999,
            boxShadow: '0 0 12px rgba(0,0,0,0.5)',
        }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span>DEBUG NETWORK</span>
                <button
                    onClick={() => {
                        const host = document.getElementById('debug-host');
                        if (host) host.remove();
                    }}
                    style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}
                >
                    ✕
                </button>
            </div>
            <div style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 10, opacity: 0.8 }}>IP / URL server</div>
                <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
                    <input
                        id="debug-ip-input"
                        value={ipValue}
                        onChange={(e) => setIpValue(e.target.value)}
                        placeholder="contoh 192.168.4.236:8000"
                        style={{
                            flex: 1,
                            background: '#111',
                            border: '1px solid #444',
                            color: '#fff',
                            padding: 4,
                            borderRadius: 3,
                            fontSize: 11,
                        }}
                    />
                    <button
                        onClick={handleSet}
                        style={{
                            background: '#3b82f6',
                            border: 'none',
                            color: '#fff',
                            padding: '0 10px',
                            borderRadius: 3,
                            cursor: 'pointer',
                            fontSize: 11,
                        }}
                    >
                        Pakai
                    </button>
                </div>
                {setStatus && <div style={{ marginTop: 2, fontSize: 10, color: '#86e8ff' }}>{setStatus}</div>}
            </div>
            {items.length === 0 && <div>menunggu event...</div>}
            {items.map((e) => (
                <div key={e.id} style={{ marginBottom: 2 }}>
                    <div>[{new Date(e.ts).toLocaleTimeString()}] {e.kind}: {e.message}</div>
                    {e.detail && <div style={{ color: '#9cf' }}>{e.detail}</div>}
                </div>
            ))}
        </div>
    );
}
