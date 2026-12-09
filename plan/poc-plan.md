# Makeup Live — POC Plan

> **Status:** DISETUJUI (7 Des 2026), **direvisi 9 Des 2026** setelah tanggapan klien. Turunan dari [`overview.md`](overview.md) (D1–D12). P1–P6 diterima.
>
> **Konteks revisi:** demo ini bersaing dengan kandidat lain untuk klien marketplace kosmetik multi-brand. Klien menilai: wajah tampil, lalu coba produk di **bibir, pipi, mata (eyeshadow), dan rambut**. Pesaing sudah memasang 5 produk Wardah dan fitur hairstyle.
>
> **Target POC:** web app untuk **pengguna akhir**. Buka link, izinkan kamera, pilih **kategori → brand → shade**, efek langsung terpasang di wajah/rambut secara real-time. Tanpa backend, tanpa login, katalog dari JSON statis, produk brand lokal nyata berlabel "Demo / Showcase".
>
> Setiap fase punya **kriteria E2E**. Fase dianggap selesai bila lolos diuji di HP asli, bukan sekadar kode jadi.

---

## Scope

**Masuk POC**
- 4 kategori efek: Lipstik, Blush On, Eyeshadow, Cat Rambut
- Hairstyle: deteksi bentuk wajah → rekomendasi gaya rambut (overlay 2D bila sempat)
- 3–4 brand lokal nyata (mis. Wardah, Make Over, Emina), ≥ 5 produk per kategori wajah, 4–8 shade per produk
- Label "Demo / Showcase" di judul, header, dan footer + disclaimer tidak berafiliasi
- Efek ditumpuk (satu shade aktif per kategori), tombol hapus per kategori
- Slider/tahan-tombol before/after
- Snapshot → unduh / share sheet
- Nama shade, harga dummy, tombol "Beli" (link dummy)
- Ganti katalog lewat query `?catalog=<nama>` untuk demo per prospek
- Responsive, mobile-first (portrait). Desktop: kamera di tengah, panel di samping

**Tidak masuk POC**
- Backend, login, dashboard brand, statistik server
- Eyeliner, alis, foundation, softlens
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
      src/effects/              # lipstick, blush, eyeshadow, hair (shader WebGL)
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

> **Status 9 Des 2026 — kode selesai, menunggu uji di HP.** Mask wajah satu tekstur 3 kanal (R bibir, G eyeshadow, B celah mata) + satu pass blur; blush dihitung analitik di shader (tanpa pass tambahan). Shader lolos compile/link di Chrome headless; typecheck, 22 unit test, dan build lolos. Halaman uji punya kontrol blush, eyeshadow, dan finish.

- [x] Smoothing landmark (One Euro filter); efek disembunyikan saat wajah tidak terdeteksi. (Fade-in saat wajah muncul kembali: menyusul bila terlihat "meletup".)
- [x] Mask bibir (luar − dalam, agar gigi tidak terwarnai), pipi, kelopak mata (area antara bulu mata dan alis, bola mata dikecualikan).
- [x] Estimasi cahaya dari luminance area kulit (apel pipi) → acuan recolor blush & eyeshadow.
- [x] Efek **lipstik**: finish matte, satin, glossy, shimmer.
- [x] Efek **blush**: elips Gaussian di tulang pipi, miring ke pelipis, ikut kemiringan kepala; pipi yang menjauh menyempit saat menoleh.
- [x] Efek **eyeshadow**: gradasi dari garis bulu mata memudar ke arah alis, finish matte/shimmer, tidak ikut bergerak saat berkedip.
- [x] Penumpukan layer dengan urutan tetap: rambut → blush → eyeshadow → lipstik.
- [x] API engine: `engine.setEffect(category, params | null)`, `engine.snapshot(): Blob`. `engine.setCompare(on)` dipindah ke Fase 3 (before/after).
- [x] Unit test untuk fungsi murni (konversi hex → linear RGB, mask bibir, geometri pipi & kelopak, smoothing).

**E2E:** di HP, ganti 4 finish lipstik + blush + eyeshadow sekaligus, gerak kepala kiri-kanan dan bicara. Efek tetap menempel dan tidak bocor ke gigi/kulit.

---

## Fase 2 — Engine cat rambut

- [ ] Image Segmenter (kelas rambut) jalan hanya bila kategori rambut aktif.
- [ ] Haluskan tepi mask (feather) agar batas rambut tidak kasar.
- [ ] Recolor yang mempertahankan tekstur: ubah hue/saturation, jaga detail luminance.
- [ ] Batasi palet POC ke warna gelap–medium (burgundy, coklat tua, ash brown, dark blue). Warna terang diberi label "eksperimen".

**E2E:** pada rambut hitam lurus dan bergelombang, warna burgundy dan coklat tua dinilai "masuk akal" oleh 3 orang. Tidak ada kedip mask yang mengganggu.

---

## Fase 2b — Bentuk wajah & hairstyle (D11)

> **Status 9 Des 2026 — klasifikasi + rekomendasi selesai, menunggu uji/kalibrasi di HP.** Ambang di `FACE_SHAPE_RULES` (`packages/engine/src/faceShape.ts`) masih tebakan awal; kartu hasil menampilkan metrik mentah untuk kalibrasi. Rekomendasi gaya hijab sempat ditambahkan lalu **dicabut** (9 Des 2026, dinilai salah arah); fokus ke gaya rambut.

- [x] Hitung rasio dari landmark (lebar dahi, tulang pipi, rahang; panjang wajah; sudut dagu) → klasifikasi oval / bulat / kotak / hati / panjang. Fungsi murni + unit test.
- [x] Stabilkan hasil (median 45 frame yang menghadap depan; frame menoleh diabaikan, kepala miring tetap dihitung).
- [x] Kartu hasil: "Bentuk wajah Anda: Oval" + 4 rekomendasi gaya rambut beserta alasannya, plus yang perlu dihindari.
- [ ] Kalibrasi ambang dari ≥ 5 orang yang bentuk wajahnya sudah diketahui (catat metrik di kartu hasil).
- [x] Overlay 2D: mesin overlay (affine 4 titik jangkar). (9 Des 2026)
- [x] **Coba gaya rambut**: daftar dari `public/overlays/hair/manifest.json`, penanda ★ Cocok, tombol "Coba" di kartu rekomendasi bila ada aset dengan tag sama. Alat ekstraksi `?tool=hair` (foto → PNG rambut transparan + jangkar, di browser). Panduan di [`overlay-aset.md`](overlay-aset.md). (9 Des 2026)
- [ ] Aset dari dataset Kaggle berlisensi aman (CC0/CC BY), minimal 1 per tag rekomendasi.

**E2E:** 5 orang mencoba, bentuk wajah konsisten di beberapa kali percobaan; overlay (bila ada) tidak melayang saat kepala bergerak.

---

## Fase 3 — Aplikasi web

> **Status 9 Des 2026 — selesai di kode, menunggu uji di HP.** Alur intro → kamera → kategori → brand → shade → info/Beli → bandingkan → foto sudah diuji di Chrome headless dengan kamera palsu (HP 390×844 dan desktop 1280×800), tanpa error. Katalog `demo.json` berisi brand lokal nyata sejak Fase 4 (fiktif lama → `fiktif.json`). Alat uji lama pindah ke `?debug=1`.

- [x] Loader katalog JSON + validasi (`apps/web/src/catalog/`). Katalog rusak → daftar masalah per path, bukan layar kosong. URL `buy_url`/logo hanya http(s) atau path situs (menolak `javascript:`). Test memastikan semua file di `public/catalogs/` valid.
- [x] Layar intro + pernyataan privasi; cek HTTPS, dukungan kamera, dan WebGL2 sebelum kamera diminta.
- [x] Layout mobile: kamera di atas, panel bawah tinggi tetap (tab kategori geser, chip brand, swatch dikelompokkan per produk).
- [x] Layout desktop/tablet: kamera di tengah, panel 380px di samping.
- [x] Info shade: nama, brand, produk, finish, harga (Rp), tombol "Beli" (disembunyikan bila `buy_url` kosong).
- [x] Before/after: tombol "Tahan: bandingkan" (`engine.setCompare`).
- [x] Snapshot: dicerminkan seperti tampilan, watermark "{app_name} · Demo", `navigator.share` (fallback unduh).
- [x] Tema dari katalog: `--accent` = `theme.primary_color`, logo, `theme-color`.
- [x] Label "Demo / Showcase" di `<title>`, intro, top bar, dan panel + disclaimer tidak berafiliasi.
- [x] `?catalog=<nama>` (hanya `[a-z0-9-]`); katalog selain `demo` diberi `noindex`.
- [x] Penanganan error: kamera ditolak, tidak ada kamera, kamera dipakai app lain, WebGL2 tidak didukung, katalog gagal dimuat.
- [x] Tab "Bentuk Wajah" (Fase 2b) masuk panel; hasil tetap tersimpan saat pindah tab.

**E2E:** pengguna baru di HP membuka link → izinkan kamera → pilih Lipstik → brand → shade → efek langsung tampil → tambah blush dan rambut → bandingkan before/after → snapshot dibagikan ke WhatsApp. Semua tanpa penjelasan dari kita.

---

## Fase 4 — Konten demo & uji realisme

> **Status 9 Des 2026 — katalog versi pertama selesai.** Rincian, sumber, dan batasan di [`katalog-demo.md`](katalog-demo.md). Nama produk/shade nyata; hex masih perkiraan; harga hanya bila ada sumber. Katalog fiktif lama disimpan sebagai `fiktif.json` (template prospek).

- [x] Katalog 3–4 brand lokal nyata dari listing publik (Watsons, Female Daily, toko resmi): nama produk, shade, harga; warna hex diambil dari foto swatch. ≥ 5 produk per kategori wajah (D12).
- [x] Palet cat rambut dari produk cat rambut lokal yang dijual di Indonesia (Miranda, 5 warna gelap–medium).
- [ ] Kalibrasi warna shade dengan foto swatch referensi di cahaya siang dan lampu ruangan.
- [ ] Uji pada ≥ 5 orang dengan warna kulit berbeda (terang, kuning langsat, sawo matang, gelap) dan rambut berbeda.
- [ ] Catat temuan di `project/makeup-live/makeup-live-web/HASIL-POC.md`.
- [x] Panduan "demo untuk prospek baru" (di `katalog-demo.md`; waktu belum diukur): langkah menyalin katalog, mengganti logo/warna/shade, deploy. Ukur waktunya.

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
| 2b — Bentuk wajah & hairstyle | 1–2 hari (+1–2 hari overlay) |
| 3 — Aplikasi web | 3–4 hari |
| 4 — Konten & uji | 2–3 hari |
| 5 — Hosting | ½ hari |
| 6 — APK (TWA) | 1 hari |
| **Total** | **±3 minggu** kerja fokus |

Bila waktu terbatas, urutan potong (revisi 9 Des 2026): overlay hairstyle → finish lipstik selain matte → kalibrasi warna. Empat area (bibir, pipi, mata, rambut) **tidak boleh dipotong** karena itu syarat klien.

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
