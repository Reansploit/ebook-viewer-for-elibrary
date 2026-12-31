// Cangkang Tauri: memuat web viewer dari server (lihat frontendDist di
// tauri.conf.json), jadi update web ikut otomatis tanpa rebuild aplikasi.
// Titik masuk desktop ada di main.rs.
//
// Mode kios: jendela tidak bisa ditutup seperti biasa (Alt+F4, tombol tutup,
// klik kanan taskbar) karena CloseRequested selalu diblokir. Satu-satunya
// jalan keluar adalah chord Ctrl+Shift+Alt+Q lalu H (dalam 3 detik).
//
// CATATAN jujur: yang dikunci di sini hanya lapisan aplikasi. Shortcut
// kernel Windows (Ctrl+Shift+Del, Alt+Tab, Win+Tab) tidak bisa dicek dari
// aplikasi; untuk itu lihat docs/KIOSK.md (Windows Assigned Access).
use std::io::{Read, Write};
use std::net::{TcpStream, UdpSocket};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use tauri::{Emitter, Manager, WindowEvent};
use tauri_plugin_global_shortcut::{Code, Modifiers, ShortcutState};

/// Benar setelah chord pembuka ditekan, jadi listener keluar boleh lewat.
static CLOSE_UNLOCKED: AtomicBool = AtomicBool::new(false);

/// Jeda maksimum antara Q dan H pada chord pembuka.
const CHORD_WINDOW: Duration = Duration::from_millis(3000);

/// Shortcut yang ditelan supaya tidak membuka apa pun. F11 ikut ditelan
/// supaya jendela kios tidak bisa keluar dari mode layar penuh.
const BLOCKED: [&str; 7] = ["ctrl+shift+esc", "f12", "ctrl+shift+i", "ctrl+shift+j", "ctrl+r", "f5", "f11"];

// ---------------------------------------------------------------------------
// Auto-discover server elibrary di LAN (satu lokal connection).
// ---------------------------------------------------------------------------

/// Kumpulan IP lokal (via UDP ke beberapa target eksternal), supaya dev PC
/// yang pakai lebih dari satu adapter LAN tetap ketemu subnet-nya semua.
fn local_ips() -> Vec<String> {
    let targets = ["8.8.8.8:80", "1.1.1.1:80"];
    let mut ips = Vec::new();
    for t in targets {
        if let Ok(sock) = UdpSocket::bind("0.0.0.0:0") {
            if sock.connect(t).is_ok() {
                if let Ok(a) = sock.local_addr() {
                    let ip = a.ip().to_string();
                    if !ips.contains(&ip) {
                        ips.push(ip);
                    }
                }
            }
        }
    }
    ips
}

/// IP lokal tunggal (digunakan perintah debug debug_local_ip).
fn local_ipv4() -> Option<String> {
    local_ips().into_iter().next()
}

/// Ambil basis subnet /24 dari IP lokal, mis. "192.168.4.".
fn subnet_base(ip: &str) -> Option<String> {
    let parts: Vec<&str> = ip.split('.').collect();
    if parts.len() != 4 {
        return None;
    }
    Some(format!("{}.{}.{}.", parts[0], parts[1], parts[2]))
}

/// Server elibrary valid kalau port 8000 terbuka DAN GET /api/v1/katalog
/// merespons JSON berisi kata "library".
fn server_ok(ip: &str) -> bool {
    let Ok(addr) = format!("{ip}:8000").parse::<std::net::SocketAddr>() else {
        return false;
    };
    let Ok(mut stream) = TcpStream::connect_timeout(&addr, Duration::from_millis(350)) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(500)));
    let req = format!("GET /api/v1/katalog HTTP/1.1\r\nHost: {ip}\r\nConnection: close\r\n\r\n");
    if stream.write_all(req.as_bytes()).is_err() {
        return false;
    }
    let mut buf = [0u8; 1024];
    let Ok(n) = stream.read(&mut buf) else {
        return false;
    };
    String::from_utf8_lossy(&buf[..n]).contains("library")
}

/// Temukan alamat server elibrary di jaringan lokal.
/// Urut pencarian: IP default server admin `192.168.2.51` dan cadangan
/// `192.168.4.236`, baru subnet /24 dari **semua** adapter LAN supaya
/// PC multi-NIC tetap menemukan server di jaringan lain.
/// Mengembalikan `http://{ip}:8000` atau `None` kalau tidak ada yang bertahan.
/// Tidak akan menunggu selamanya: bila tidak ada server yang bertahan dalam
/// beberapa detik, mengembalikan `None` agar frontend tetap bisa fallback.
#[tauri::command]
fn discover_server() -> Option<String> {
    let mut ips: Vec<String> = vec!["192.168.2.51".to_string(), "192.168.4.236".to_string()];
    for lip in local_ips() {
        if let Some(base) = subnet_base(&lip) {
            for i in 1u8..=254 {
                ips.push(format!("{base}{i}"));
            }
        }
    }
    let (tx, rx) = std::sync::mpsc::channel();
    for ip in ips {
        let tx = tx.clone();
        std::thread::spawn(move || {
            if server_ok(&ip) {
                let _ = tx.send(format!("http://{ip}:8000"));
            }
        });
    }
    drop(tx);
    rx.recv_timeout(Duration::from_secs(8)).ok()
}

/// IP lokal (untuk mode debug: panel debug mencatat IP yang dipindai).
#[tauri::command]
fn debug_local_ip() -> Option<String> {
    local_ipv4()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![discover_server, debug_local_ip])
        .setup(|app| {
            use tauri_plugin_global_shortcut::GlobalShortcutExt;

            let handle = app.handle().clone();

            // Selalu paling atas: kalau ada aplikasi lain yang terbuka,
            // viewer tetap menutupinya. Diuliangi saat jendela kembali
            // difokuskan supaya tidak tergeser aplikasi topmost lain.
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_always_on_top(true);
            }

            // Update cangkang dicek diam-diam, dipasang untuk dipakai
            // pada peluncuran berikutnya. Handle dicampur terpisah karena
            // dipinjam ulang oleh shortcut di bawah.
            let updater_handle = handle.clone();
            tauri::async_runtime::spawn(async move {
                use tauri_plugin_updater::UpdaterExt;
                let Ok(updater) = updater_handle.updater() else {
                    return;
                };
                let Ok(Some(update)) = updater.check().await else {
                    return;
                };
                let _ = update.download_and_install(|_, _| {}, || {}).await;
            });

            // Chord pembuka: Q menandai waktu, H dalam 3 detik = keluar.
            let chord_at: Arc<Mutex<Option<Instant>>> = Arc::new(Mutex::new(None));
            let chord_state = Arc::clone(&chord_at);
            let unlock_mods = Modifiers::CONTROL | Modifiers::SHIFT | Modifiers::ALT;

            handle.plugin(
                tauri_plugin_global_shortcut::Builder::new()
                    .with_handler(move |app, shortcut, event| {
                        if !matches!(event.state(), ShortcutState::Pressed) {
                            return;
                        }
                        if shortcut.matches(unlock_mods, Code::KeyQ) {
                            if let Ok(mut guard) = chord_state.lock() {
                                *guard = Some(Instant::now());
                            }
                        } else if shortcut.matches(unlock_mods, Code::KeyH) {
                            let fresh = chord_state
                                .lock()
                                .ok()
                                .and_then(|mut guard| guard.take())
                                .map(|start| start.elapsed() <= CHORD_WINDOW)
                                .unwrap_or(false);
                            if fresh {
                                CLOSE_UNLOCKED.store(true, Ordering::SeqCst);
                                app.exit(0);
                            }
                        } else if shortcut.matches(Modifiers::CONTROL, Code::KeyD) {
                            let _ = app.emit("debug-toggle", ());
                        }
                    })
                    .build(),
            )?;

            // Pendaftaran satu per satu: kegagalan satu hotkey tidak boleh
            // menggagalkan start aplikasi.
            for accel in BLOCKED {
                if let Ok(sc) = accel.parse::<tauri_plugin_global_shortcut::Shortcut>() {
                    let _ = handle.global_shortcut().register(sc);
                }
            }
            for code in [Code::KeyQ, Code::KeyH, Code::KeyD] {
                let mods = if code == Code::KeyD { Some(Modifiers::CONTROL) } else { Some(unlock_mods) };
                let sc = tauri_plugin_global_shortcut::Shortcut::new(mods, code);
                let _ = handle.global_shortcut().register(sc);
            }

            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::Focused(true) => {
                let _ = window.set_always_on_top(true);
            }
            WindowEvent::CloseRequested { api, .. } => {
                if !CLOSE_UNLOCKED.load(Ordering::SeqCst) {
                    api.prevent_close();
                }
            }
            _ => {}
        })
        .run(tauri::generate_context!())
        .expect("gagal menjalankan Ebook Viewer");
}