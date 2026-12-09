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
| `npm run hair3d -- <koleksi.glb>` | Pecah koleksi rambut 3D jadi GLB per gaya + manifest di `apps/web/public/models/hair3d/` |
| `npm run hair3d:thumbs` | Render pratinjau kotak tiap gaya (CPU, tanpa browser) ke `.../hair3d/thumbs/` + isi `thumb` di manifest; jalankan setelah `hair3d` |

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

## Bahasa (i18n)

- Indonesia, English, العربية (RTL). Urutan: `?lang=id|en|ar` → pilihan tersimpan (localStorage) → bahasa browser → Indonesia. Pemilih bahasa di layar awal dan top bar.
- Kamus di `apps/web/src/i18n/messages/` (`id.ts` = sumber; `en.ts`/`ar.ts` wajib punya kunci yang sama, dicek TypeScript + test). Plural via `Intl.PluralRules`; angka Arab memakai digit Latin.
- Katalog: `categories[].name` dan `products[].description` boleh teks biasa (dianggap Indonesia) atau objek `{ "id": "...", "en": "...", "ar": "..." }`. Tanpa terjemahan, nama kategori memakai terjemahan bawaan aplikasi dan deskripsi memakai ringkasan otomatis.
- CSS memakai properti logis (`inset-inline-*`, `margin-inline-*`, `text-align: start`) supaya tata letak ikut terbalik di RTL.

## Pemilihan produk

- Tiap tab kategori: kotak cari (menempel bersama tab) → kartu produk (foto/ilustrasi, harga, titik warna) → detail produk (deskripsi + pilihan warna).
- Field opsional produk di katalog: `description` (null = ringkasan otomatis dari data) dan `image_url` (http(s) atau path situs; null = ilustrasi kemasan diwarnai shade).
- Detail produk punya slider **Intensitas** (20–150%, pengali opacity shade, maks 1) dan **Area** (50–150%) per kategori: blush = ukuran pipi, eyeshadow = tinggi gradasi, lipstik = garis bibir ±8%, alis = ketebalan; Cat Rambut hanya intensitas. Engine: `EffectParams.area`.
- Kategori `eyebrow` (Pensil Alis): area antara tepi atas & bawah alis dari landmark, pigmen hanya menggelapkan sehingga rambut alis asli tetap terlihat.

## Latar belakang

- Tombol ikon di atas tombol foto: latar asli, buram, atau gradasi prosedural (`apps/web/src/data/backgrounds.ts`, tanpa berkas gambar).
- Model `selfie_segmenter.tflite` (±250 KB, SHA-256 dikunci di `scripts/vendor-mediapipe.mjs`) diunduh saat latar pertama dipilih.
- Mask orang dihaluskan (rata-rata 3×3 + rata-rata dengan frame sebelumnya) lalu dibatasi ke area kepala & badan dari landmark wajah; rambut di luar elips kepala dipertahankan lewat mask rambut. Benda lain (sandaran kursi, dll.) ikut diganti latar.

## Rambut 3D

- Tab **Gaya Rambut → Coba gaya rambut 3D** memakai `apps/web/public/models/hair3d/manifest.json`. Bila manifest ini ada, panel 2D (`?tool=hair`) tidak ditampilkan.
- Model rambut ditempel ke kepala lewat matriks pose Face Landmarker (`outputFacialTransformationMatrixes`) dan dirender three.js di kanvas kedua di atas video. three.js dimuat dinamis, hanya saat gaya 3D pertama dipilih (±160 KB gzip).
- Warna rambut 3D mengikuti shade **Cat Rambut** yang dipilih (default hitam alami); panel gaya rambut tidak punya pilihan warna sendiri.
- Kepala penghalang (dari kepala dasar koleksi) hanya menulis depth, sehingga rambut di belakang kepala tertutup. Rambut di belakang leher/punggung, pipi, dan leher memudar lewat alpha (alphaToCoverage) dari siluet wajah yang diburamkan + bidang potong bertransisi, bukan dipotong keras.
- "Botak": bekas rambut diisi rata-rata warna sekitar (push-pull) + salinan cermin tekstur latar di seberang tepi rambut; mask rambut diredam antar frame supaya tidak berkedip.
- Aset saat ini: "FREE 21 Realtime man Hairstyles collection" oleh Vincent Page, **CC BY 4.0**. Atribusi wajib tampil di panel (diambil dari manifest).
- Skrip `scripts/hair3d-extract.mjs` disesuaikan dengan tata letak koleksi itu (kepala berjajar di grid, satuan meter). Koleksi lain perlu menyesuaikan konstanta `GRID_*`, `NOSE_*`.
- Model meleset untuk satu gaya: isi `offset` (cm, `[x, y, z]`) atau `scale` pada entri gaya di manifest.
- Mode debug → **Landmark** juga menampilkan kepala penghalang sebagai kerangka hijau, untuk mengecek kecocokan pose.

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
