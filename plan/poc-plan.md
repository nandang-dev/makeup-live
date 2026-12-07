# Makeup Live — POC Plan

> **Status:** DISETUJUI (7 Des 2026). Turunan dari [`overview.md`](overview.md) (D1–D10). P1–P6 diterima.
>
> **Target POC:** web app untuk **pengguna akhir**. Buka link, izinkan kamera, pilih **kategori → brand → shade**, efek langsung terpasang di wajah/rambut secara real-time. Tanpa backend, tanpa login, katalog dari JSON statis, brand fiktif.
>
> Setiap fase punya **kriteria E2E**. Fase dianggap selesai bila lolos diuji di HP asli, bukan sekadar kode jadi.

---

## Scope

**Masuk POC**
- 4 kategori: Lipstik, Blush On, Eyeliner, Cat Rambut
- 3–4 brand fiktif, masing-masing 1–3 produk, 4–8 shade per produk
- Efek ditumpuk (satu shade aktif per kategori), tombol hapus per kategori
- Slider/tahan-tombol before/after
- Snapshot → unduh / share sheet
- Nama shade, harga dummy, tombol "Beli" (link dummy)
- Ganti katalog lewat query `?catalog=<nama>` untuk demo per prospek
- Responsive, mobile-first (portrait). Desktop: kamera di tengah, panel di samping

**Tidak masuk POC**
- Backend, login, dashboard brand, statistik server
- Eyeshadow, alis, foundation, softlens
- Upload foto (mode foto statis); bisa jadi fallback setelah POC
- Capacitor/iOS (menunggu Phase 7 builder). APK TWA masuk di Fase 6

---

## Struktur proyek (usulan)

```
project/makeup-live/
  makeup-live-web/              # satu repo, monorepo ringan
    packages/engine/            # @makeup-live/engine — tanpa React, tanpa brand
      src/camera.ts             # getUserMedia, mirror, resolusi adaptif
      src/tracking/             # face landmarker, hair segmenter, smoothing
      src/masks/                # bibir, pipi, kelopak, rambut
      src/effects/              # lipstick, blush, eyeliner, hair (shader WebGL)
      src/renderer.ts           # urutan layer, compositing, snapshot
      src/types.ts              # EffectParams { hex, opacity, finish, ... }
    apps/web/                   # React + TS (Vite)
      src/store/                # Zustand: pilihan kategori/brand/shade
      src/components/           # CameraView, CategoryTabs, BrandChips, ShadePicker, BeforeAfter
      public/catalogs/          # demo.json, <prospek>.json (yang privat tidak di-commit ke publik)
      public/models/            # file model MediaPipe (di-host sendiri, bukan CDN pihak ketiga)
```

Model MediaPipe di-host sendiri agar tidak bergantung pada CDN luar dan versinya terkunci.

---

## Fase 0 — Spike teknis (gerbang)

Tujuan: membuktikan bagian paling berisiko sebelum membangun UI.

> **Status 7 Des 2026 — kode spike selesai, menunggu uji di HP.** Repo `project/makeup-live/makeup-live-web` (npm workspaces: `packages/engine` + `apps/web`). Typecheck, 16 unit test, dan build lolos; layar loading bertahap sudah ada; checkpoint commit `6272f0c`. Belum diuji di perangkat. Cara uji + tabel gerbang: README repo.

- [x] Install paket (izin diberikan 7 Des 2026), versi dikunci: `@mediapipe/tasks-vision` 1.2.2 (sama dengan VideoKit), `react` 19.3.1, `zustand` 5.0.16, `vite` 8.4.1, `@vitejs/plugin-react` 6.3.1, `typescript` 5.9.3, `vitest` 4.1.12.
- [x] Halaman spike: kamera depan + Face Landmarker + titik landmark (toggle) + badge fps/delegate.
- [x] Lipstik matte via shader WebGL: mask luar − rongga mulut, tepi di-blur sesuai ukuran bibir, recolor mempertahankan rasio luminans. Smoothing One Euro sudah ikut.
- [x] Segmentasi rambut (`hair_segmenter.tflite`, dimuat hanya saat rambut aktif) + recolor 5 warna gelap–medium, opsi segmentasi tiap 1/2/3 frame.
- [x] Model di-host sendiri, SHA-256 dikunci (`scripts/vendor-mediapipe.mjs`). `npm run dev:https` untuk uji dari HP di LAN.
- [ ] Ukur fps di: 1 Android menengah, 1 Android low-end, 1 iPhone (Safari).

**E2E (gerbang):**
1. Lipstik ≥ 24 fps di Android menengah dan iPhone, tidak bergetar saat kepala bergerak pelan.
2. Rambut + lipstik bersamaan ≥ 18 fps di Android menengah.
3. Berjalan di Safari iOS via HTTPS.
4. Bila gagal: catat penyebab, putuskan (turunkan resolusi, segmentasi tiap 2 frame, atau rambut dikeluarkan dari POC).

---

## Fase 1 — Engine efek wajah

- [ ] Smoothing landmark (One Euro filter) + sembunyikan efek saat confidence rendah.
- [ ] Mask bibir (luar − dalam, agar gigi tidak terwarnai), pipi, garis kelopak atas.
- [ ] Estimasi cahaya dari luminance area kulit → modulasi intensitas.
- [ ] Efek **lipstik**: finish matte, satin, glossy, shimmer.
- [ ] Efek **blush**: gradasi radial mengikuti tulang pipi, intensitas dari `opacity`.
- [ ] Efek **eyeliner**: garis mengikuti kelopak atas + wing opsional (param `wing: boolean`).
- [ ] Penumpukan layer dengan urutan tetap: rambut → blush → eyeliner → lipstik.
- [ ] API engine: `engine.setEffect(category, params | null)`, `engine.snapshot(): Blob`, `engine.setCompare(on)`.
- [ ] Unit test untuk fungsi murni (konversi hex → linear RGB, builder mask dari landmark, smoothing).

**E2E:** di HP, ganti 4 finish lipstik + blush + eyeliner sekaligus, gerak kepala kiri-kanan dan bicara. Efek tetap menempel dan tidak bocor ke gigi/kulit.

---

## Fase 2 — Engine cat rambut

- [ ] Image Segmenter (kelas rambut) jalan hanya bila kategori rambut aktif.
- [ ] Haluskan tepi mask (feather) agar batas rambut tidak kasar.
- [ ] Recolor yang mempertahankan tekstur: ubah hue/saturation, jaga detail luminance.
- [ ] Batasi palet POC ke warna gelap–medium (burgundy, coklat tua, ash brown, dark blue). Warna terang diberi label "eksperimen".

**E2E:** pada rambut hitam lurus dan bergelombang, warna burgundy dan coklat tua dinilai "masuk akal" oleh 3 orang. Tidak ada kedip mask yang mengganggu.

---

## Fase 3 — Aplikasi web

- [ ] Loader katalog JSON (skema di [`overview.md` §4](overview.md)) + validasi. Katalog rusak → pesan jelas, bukan layar kosong.
- [ ] Layar izin kamera + pernyataan privasi singkat ("video tidak dikirim ke mana pun").
- [ ] Layout mobile: kamera fullscreen, panel bawah (tab kategori, chip brand, swatch shade geser horizontal).
- [ ] Layout desktop/tablet: kamera di tengah, panel di samping.
- [ ] Info shade: nama, produk, harga, tombol "Beli".
- [ ] Before/after (tahan tombol atau slider).
- [ ] Snapshot: canvas → PNG dengan watermark kecil nama app → `navigator.share` (fallback unduh).
- [ ] Tema dari katalog (`theme.primary_color`, logo).
- [ ] `?catalog=<nama>` untuk memilih file katalog. Halaman katalog privat diberi `noindex`.
- [ ] Penanganan error: kamera ditolak, tidak ada kamera, browser tidak mendukung WebGL2.

**E2E:** pengguna baru di HP membuka link → izinkan kamera → pilih Lipstik → brand → shade → efek langsung tampil → tambah blush dan rambut → bandingkan before/after → snapshot dibagikan ke WhatsApp. Semua tanpa penjelasan dari kita.

---

## Fase 4 — Konten demo & uji realisme

- [ ] 3–4 brand fiktif (nama, logo sederhana), shade realistis per kategori.
- [ ] Kalibrasi warna shade dengan foto swatch referensi di cahaya siang dan lampu ruangan.
- [ ] Uji pada ≥ 5 orang dengan warna kulit berbeda (terang, kuning langsat, sawo matang, gelap) dan rambut berbeda.
- [ ] Catat temuan di `project/makeup-live/makeup-live-web/HASIL-POC.md`.
- [ ] Panduan "demo untuk prospek baru": langkah menyalin katalog, mengganti logo/warna/shade, deploy. Ukur waktunya.

**E2E:** kriteria keberhasilan di [`overview.md` §8](overview.md) terpenuhi, termasuk demo brand baru ≤ 60 menit.

---

## Fase 5 — Hosting demo

- [ ] Build statis → hosting statis/CDN (mis. R2 + domain). Tanpa server aplikasi.
- [ ] HTTPS wajib (syarat kamera).
- [ ] Header cache: model dan aset lama di-cache, katalog JSON cache pendek.
- [ ] Domain `makeup-live.bagdja.com` (DNS diatur user). **Deploy dengan konfirmasi.**
- [ ] Tautan dari bagdja.com bagian "Aplikasi Custom" (menyusul setelah POC dinilai layak).

**E2E:** link publik dibuka dari HP orang lain di jaringan seluler dan berjalan seperti di lokal.

---

## Fase 6 — APK via builder Bagdja (TWA)

Rincian di [`overview.md` §5.1](overview.md).

- [ ] Web app memenuhi syarat installable: `manifest.webmanifest`, ikon 192/512, service worker minimal.
- [ ] `/.well-known/assetlinks.json` di `makeup-live.bagdja.com` berisi fingerprint SHA-256 keystore build release.
- [ ] Payload build: `app_name`, `package_id` (usul `com.bagdja.makeuplive`), ikon, warna tema, URL `https://makeup-live.bagdja.com`.
- [ ] Picu build release lewat `bagdja-twa-builder` (manual: Swagger/skrip, karena belum ada backend).
- [ ] Catat kebutuhan Makeup Live ke plan builder: izin kamera di payload shell Capacitor (Android `CAMERA`, iOS `NSCameraUsageDescription`), model ML ikut di bundle.

**E2E:** APK terpasang di HP Android → buka tanpa address bar Chrome → izin kamera muncul → try-on berjalan sama seperti di web, fps setara.

---

## Perkiraan waktu

| Fase | Perkiraan |
|---|---|
| 0 — Spike | 2–3 hari |
| 1 — Efek wajah | 4–5 hari |
| 2 — Rambut | 2–3 hari |
| 3 — Aplikasi web | 3–4 hari |
| 4 — Konten & uji | 2–3 hari |
| 5 — Hosting | ½ hari |
| 6 — APK (TWA) | 1 hari |
| **Total** | **±3 minggu** kerja fokus |

Bila waktu terbatas, urutan potong: rambut (Fase 2) → eyeliner. Lipstik + blush sudah cukup untuk pitch pertama.

---

## Keputusan khusus POC

| ID | Keputusan | Status |
|---|---|---|
| P1 | Monorepo ringan: `packages/engine` + `apps/web` dalam satu repo | ✅ 7 Des 2026 |
| P2 | Model MediaPipe di-host sendiri, versi dikunci | ✅ 7 Des 2026 |
| P3 | Komponen UI: standar org memakai Kendo React, tapi UI POC ini sangat sedikit kontrol dan butuh bundle ringan untuk HP. Usul: komponen ringan buatan sendiri untuk panel kamera, Kendo React dipakai di dashboard brand Tahap 1 | ✅ 7 Des 2026 |
| P4 | Snapshot diberi watermark kecil nama app | ✅ 7 Des 2026 |
| P5 | Rambut boleh dikeluarkan dari POC bila gerbang Fase 0 gagal | ✅ 7 Des 2026 |
| P6 | Lokasi repo `project/makeup-live/makeup-live-web` + remote GitHub baru (mengingat insiden serangan GitHub: aktifkan branch protection sejak awal) | ✅ 7 Des 2026 |
