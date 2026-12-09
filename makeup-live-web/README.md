# Makeup Live — web

Virtual try-on kosmetik berbasis kamera. Semua proses (kamera, MediaPipe, WebGL) berjalan di browser; video tidak dikirim ke server.

Plan: `../plan/overview.md` dan `../plan/poc-plan.md` (folder `project/makeup-live/plan/`). Masih POC, di luar arsitektur Bagdja; diintegrasikan ke infra Bagdja di fase berikutnya.

## Struktur

```
packages/engine/   @makeup-live/engine — kamera → MediaPipe → WebGL; tidak mengenal brand/katalog
apps/web/          aplikasi React + Vite; katalog di apps/web/public/catalogs/*.json (?catalog=<nama>)
scripts/           vendor-mediapipe.mjs (wasm + model, SHA-256 dikunci), dev-https.mjs (uji dari HP)
```

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm install` | Pasang dependensi (versi dikunci) |
| `npm run vendor` | Salin wasm MediaPipe + unduh model ke `apps/web/public/vendor/mediapipe/` (otomatis sebelum dev/build) |
| `npm run dev` | Dev server lokal (`http://localhost:5173`, kamera jalan di localhost) |
| `npm run dev:https` | Dev server HTTPS untuk uji dari HP di LAN (butuh `mkcert`) |
| `npm run typecheck` | Cek tipe engine + web |
| `npm test` | Unit test (Vitest) |
| `npm run build` | Build statis ke `apps/web/dist/` |

## Uji Fase 0 di HP

1. Mac dan HP di Wi-Fi yang sama. Pasang mkcert sekali: `brew install mkcert && mkcert -install`.
2. `npm run dev:https` → catat URL `https://<ip-lan>:5443/` yang dicetak.
3. Pasang CA mkcert di HP (berkas `rootCA.pem` dari `mkcert -CAROOT`):
   - **iPhone:** kirim berkas ke HP → install profil → *Settings › General › About › Certificate Trust Settings* → aktifkan.
   - **Android:** *Settings › Security › Encryption & credentials › Install a certificate › CA certificate*.
4. Buka URL di HP → **Mulai kamera** → izinkan kamera.
5. Badge kiri atas menampilkan fps, waktu deteksi wajah/rambut, dan delegate (GPU/CPU).

### Gerbang Fase 0 (catat hasil per HP)

| Uji | Target |
|---|---|
| Lipstik saja | ≥ 24 fps di Android menengah & iPhone, tidak bergetar saat kepala bergerak pelan |
| Lipstik + rambut | ≥ 18 fps di Android menengah (coba juga "Rambut tiap 2/3 frame") |
| Safari iOS via HTTPS | Jalan |
| Kesan realisme | Lipstik tidak "menempel seperti stiker"; gigi tidak ikut terwarnai saat bicara/tersenyum |

### Uji Fase 1 (blush, eyeshadow, finish)

| Uji | Target |
|---|---|
| Lipstik + blush + eyeshadow sekaligus | fps tidak turun jauh dari lipstik saja (≥ 24 fps di Android menengah) |
| Gerak kepala kiri-kanan, miring, bicara | Efek tetap menempel; blush tidak "melayang" saat menoleh |
| Eyeshadow saat berkedip & melirik | Bola mata tidak ikut berwarna; eyeshadow tidak naik ke alis |
| Finish lipstik matte/satin/glossy/shimmer | Bisa dibedakan dengan mata telanjang |
| Blush & eyeshadow di kulit terang dan gelap | Terlihat seperti makeup, bukan stiker |

Bila ada yang aneh, screenshot dengan **Titik wajah** dinyalakan sangat membantu kalibrasi.

### Uji Fase 2b (bentuk wajah)

Tekan **Analisis bentuk wajah**, lihat lurus ke kamera ±2 detik.

| Uji | Target |
|---|---|
| Ulangi 3× pada orang yang sama | Hasil bentuk wajah sama |
| Menoleh saat dipindai | Progres berhenti (frame menoleh diabaikan), lanjut saat lurus lagi |
| 5 orang dengan bentuk wajah berbeda | Hasil masuk akal menurut penilaian manusia |

Catat baris metrik kecil di bawah kartu (P/L, dahi, rahang, dagu) per orang beserta bentuk wajah yang "seharusnya". Data ini dipakai menyetel ambang `FACE_SHAPE_RULES`.

Catat: model HP, browser, fps (lipstik / lipstik+rambut), delegate, catatan visual.

## Mode debug

Tambahkan `?debug=1` di URL untuk menampilkan fps, waktu deteksi, toggle **Titik wajah**, dan frekuensi segmentasi rambut. Semua tabel uji di atas memakai mode ini. Bisa digabung: `?catalog=demo&debug=1`.

### Uji Fase 3 (aplikasi)

| Uji | Target |
|---|---|
| Pengguna baru tanpa penjelasan | Buka link → izinkan kamera → Lipstik → brand → shade → tambah blush & rambut → bandingkan → foto dibagikan ke WhatsApp |
| Tahan "bandingkan" | Makeup hilang selama ditahan, kembali saat dilepas |
| Ambil foto | Hasil tidak terbalik (sama seperti di layar), ada watermark kecil |
| Tolak izin kamera | Pesan jelas + tombol coba lagi |
| Desktop / tablet | Panel di samping, semua tab terlihat |
